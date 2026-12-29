#!/usr/bin/env node
/** Adesivos entre dois jogadores no servidor de verdade (`wrangler dev --local`, dados temporários): o desenho chega
 *  inteiro, e texto proibido é tirado pelo SERVIDOR mesmo que o aplicativo de quem manda esteja mexido.
 *    node scripts/test-adesivos-rede.mjs        BASE=http://127.0.0.1:8787 node scripts/test-adesivos-rede.mjs */
import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tmp = mkdtempSync(join(tmpdir(), 'adesivos-rede-'));
await build({ entryPoints: ['src/3d/vehicle/skin/data.ts'], bundle: true, format: 'esm', platform: 'node', outfile: join(tmp, 'd.mjs'), logLevel: 'error' });
const { layer, writeSkin, readSkin } = await import(join(tmp, 'd.mjs'));
let bad = 0;
const ok = (n, c, x = '') => { if (!c) bad++; console.log(`${c ? '✓' : '✗'} ${n}${x ? ' — ' + x : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let BASE = process.env.BASE;
let child;
const stop = () => { if (child) try { process.kill(-child.pid); } catch {} };
if (!BASE) {
  mkdirSync(join(tmp, 'web'));
  writeFileSync(join(tmp, 'web/index.html'), '<!doctype html>');
  const port = 8800 + Math.floor(Math.random() * 90);
  child = spawn('npx', ['wrangler', 'dev', '--local', '--port', String(port), '--ip', '127.0.0.1', '--assets', join(tmp, 'web'), '--persist-to', join(tmp, 'kv'), '--show-interactive-dev-session=false'], { stdio: ['ignore', 'pipe', 'pipe'], detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  let log = '';
  child.stdout.on('data', (d) => (log += d));
  child.stderr.on('data', (d) => (log += d));
  BASE = `http://127.0.0.1:${port}`;
  let up = false;
  for (let i = 0; i < 100 && !up; i++) (up = await fetch(BASE + '/api/challenges').then((r) => r.ok, () => false)) || (await sleep(500));
  if (!up) { console.error(log.slice(-2500)); stop(); process.exit(1); }
}
const CODE = 'QATST';
class P {
  constructor(id) { this.id = id; this.got = []; }
  async open(q) {
    this.ws = new WebSocket(`${BASE.replace('http', 'ws')}/api/ouro/room/${CODE}?id=${this.id}&name=Piloto&skin=mint&${q}`);
    this.ws.onmessage = (e) => this.got.push(JSON.parse(e.data));
    ok(`${this.id} entra`, !!(await this.next((m) => m.t === 'welcome')));
    return this;
  }
  say(m) { this.ws.send(JSON.stringify(m)); }
  async next(f, ms = 4000) { for (let i = 0; i < ms / 25; i++) { const k = this.got.findIndex(f); if (k >= 0) return this.got.splice(k, 1)[0]; await sleep(25); } return null; }
}
try {
  const a = await new P('teste-ades-1').open('create=1');
  const b = await new P('teste-ades-2').open('');
  const txt = (t, o = {}) => layer('txt', { t, x: 512, y: 512, s: 60, ...o });
  const send = async (from, to, look) => { from.say({ t: 'hi', look }); return (await to.next((m) => m.t === 'hi'))?.look; };
  const good = writeSkin({ flap: 1, s: { barro: [layer('emo', { i: 3 }), txt('FUI!')], bauE: [layer('adv', { i: 5 }), txt('NA ESTRADA')] } });
  ok('desenho bom chega igual (dono → convidado)', (await send(a, b, { chassis: 'cometa', skin: good }))?.skin === good);
  ok('desenho bom chega igual (convidado → dono)', (await send(b, a, { chassis: 'cometa', skin: good }))?.skin === good);
  for (const [n, L] of [['palavrão', [txt('PORRA')]], ['telefone', [txt('11 98765-4321')]], ['link', [txt('WWW.ABC.COM')]], ['palavra repartida', [txt('POR', { x: 300 }), txt('RA', { x: 700 })]]]) {
    const raw = writeSkin({ flap: 0, s: { barro: [layer('emo', { i: 3 }), ...L] } });
    const r = readSkin((await send(b, a, { chassis: 'cometa', skin: raw }))?.skin);
    ok(`${n}: o servidor tira as letras e deixa o desenho`, r.s.barro?.length === 1 && r.s.barro[0].k === 'emo');
  }
  const l = await send(a, b, { chassis: 'cometa', skin: 'lixo!!', plate: 'PORRA', sign: 'BOA_VIAGEM' });
  ok('código estragado, placa ruim e letreiro bom', l && l.skin === '' && l.plate === '' && l.sign === 'BOA_VIAGEM', JSON.stringify(l));
  for (let i = 0; i < 30; i++) b.say({ t: 'hi', look: { chassis: 'cometa', skin: writeSkin({ flap: 0, s: { barro: [layer('emo', { i, x: 100 + i })] } }) } });
  await sleep(800);
  const n = a.got.filter((m) => m.t === 'hi').length;
  ok('enxurrada de trocas é segurada', n >= 3 && n <= 10, `${n} de 30`);
  a.say({ t: 'p', k: 1, a: [1, 2, 3, 4, 5, 6], f: 0, j: 0 });
  ok('posição continua passando', !!(await b.next((m) => m.t === 'p')));
} finally {
  stop();
  await sleep(300);
  rmSync(tmp, { recursive: true, force: true });
}
console.log(bad ? `${bad} falha(s)` : 'tudo certo');
process.exit(bad ? 1 : 0);
