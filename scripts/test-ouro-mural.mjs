#!/usr/bin/env node
/** Ouro Truck — mural vivo e sala de espera no servidor de verdade (`wrangler dev --local`, dados temporários).
 *    node scripts/test-ouro-mural.mjs          (sobe o servidor sozinho)
 *    BASE=http://127.0.0.1:8787 node scripts/test-ouro-mural.mjs */
import { build } from 'esbuild';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tmp = mkdtempSync(join(tmpdir(), 'ouro-mural-'));
await build({ entryPoints: ['src/games/ouro/company/market.ts'], bundle: true, format: 'esm', platform: 'node', outfile: join(tmp, 'm.mjs'), logLevel: 'error' });
const M = await import(join(tmp, 'm.mjs'));
let bad = 0;
const ok = (n, c, x = '') => { if (!c) bad++; console.log(`${c ? '✓' : '✗'} ${n}${x ? ' — ' + x : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let BASE = process.env.BASE;
let child;
if (!BASE) {
  // não precisa do jogo compilado: uma pasta de páginas quase vazia basta
  mkdirSync(join(tmp, 'web'));
  writeFileSync(join(tmp, 'web/index.html'), '<!doctype html>');
  const port = 8900 + Math.floor(Math.random() * 90);
  child = spawn('npx', ['wrangler', 'dev', '--local', '--port', String(port), '--ip', '127.0.0.1', '--assets', join(tmp, 'web'), '--persist-to', join(tmp, 'kv'), '--show-interactive-dev-session=false'], { stdio: ['ignore', 'pipe', 'pipe'], detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  let log = '';
  child.stdout.on('data', (d) => (log += d));
  child.stderr.on('data', (d) => (log += d));
  BASE = `http://127.0.0.1:${port}`;
  let up = false;
  for (let i = 0; i < 120 && !up; i++) {
    up = await fetch(BASE + '/api/challenges').then((r) => r.ok, () => false);
    if (!up) await sleep(500);
  }
  if (!up) { console.error(log.slice(-3000)); try { process.kill(-child.pid); } catch {} process.exit(1); }
}
// o mapa do aplicativo próprio: a tabela do servidor é a do jogo, e o mural de lá não mexe no da demonstração
const cid = spawnSync('node', ['scripts/ouro-app/cidades.mjs', '--check'], { encoding: 'utf8' });
ok('tabela das cidades do Brasil igual ao mapa do jogo', cid.status === 0, cid.stdout.trim());
{
  await build({ stdin: { contents: `export * from './src/games/ouro/company/market'; export { useTowns } from './src/games/ouro/freight'; export { mapa } from './src/ouro-app/brasil/mapa';`, resolveDir: process.cwd() }, bundle: true, format: 'esm', platform: 'node', outfile: join(tmp, 'b.mjs'), logLevel: 'error', loader: { '.webp': 'empty', '.css': 'empty' }, define: { 'import.meta.env.DEV': 'false' } });
  globalThis.location ??= { search: '' };
  globalThis.localStorage ??= { getItem: () => null, setItem() {} };
  const B = await import(join(tmp, 'b.mjs'));
  B.useTowns(B.mapa);
  const n = B.mapa.cidades.length;
  const abre = (town, id) => new Promise((done) => {
    const p = { id, got: [], took: {} };
    p.ws = new WebSocket(`${BASE.replace('http', 'ws')}/api/ouro/mural/br${n}/${town}?id=${id}&name=Piloto&skin=ouro&firm=1&truck=cometa`);
    p.ws.onmessage = (e) => { const m = JSON.parse(e.data); p.got.push(m); if (m.t === 'mural') { p.skew = m.now - Date.now() / 1000; for (const [k, t] of m.took) p.took[k] = t; done(p); } if (m.t === 'took') p.took[m.k] = m.at; };
    p.ws.onerror = () => done(null);
    p.now = () => Date.now() / 1000 + p.skew;
    p.say = (m) => p.ws.send(JSON.stringify(m));
    p.wait = async (f) => { for (let i = 0; i < 160; i++) { const m = p.got.find(f); if (m) return m; await sleep(25); } return null; };
  });
  // as 31 cidades: o frete e o leilão que o aparelho calcula são aceitos pelo servidor (ele só aceita se a conta bater)
  let pegos = 0, lances = 0; const falhas = [];
  for (let c = 0; c < n; c++) {
    const p = await abre(c, 'teste-br-' + String(c).padStart(3, '0'));
    if (!p) { falhas.push(c + ' não abriu'); continue; }
    let l = null;
    for (let w = 0; w < 80 && !l; w++) { l = [1, 2, 3].map((q) => B.lotAt(c, q, p.now(), (k) => p.took[k])).find((q) => q && q.to - p.now() > 4) ?? null; if (!l) await sleep(100); }
    if (l) { p.say({ t: 'take', k: l.key }); const r = await p.wait((m) => m.k === l.key && (m.t === 'took' || m.t === 'no')); r?.t === 'took' ? pegos++ : falhas.push(`${c} frete ${JSON.stringify(r)}`); if (l.job.from !== c || l.job.to >= n || !(l.job.paper > 0)) falhas.push(c + ' destino'); }
    for (let i = 0; i < B.LIVE; i++) {
      const t = B.turnOf(c, i, p.now()), a = new B.Auc(c, i, t).to(p.now(), []);
      if (a.done || a.end - p.now() < 6) continue;
      // o menor lance aceito depende do preço do frete: se o mapa do servidor fosse outro, seria recusado
      p.say({ t: 'bid', a: a.key, n: a.next + a.step * 2 });
      const r = await p.wait((m) => m.a === a.key && (m.t === 'bid' || m.t === 'no'));
      r?.t === 'bid' ? lances++ : falhas.push(`${c} lance ${JSON.stringify(r)}`);
      break;
    }
    p.ws.close();
  }
  ok(`mural das ${n} cidades: servidor e aparelho fazem a mesma conta`, !falhas.length && pegos === n && lances >= n - 4, `${pegos} fretes, ${lances} lances ${falhas.slice(0, 3).join('; ')}`);
  ok('cidade que não existe é recusada', (await fetch(`${BASE}/api/ouro/mural/br${n}/${n}`, { headers: { upgrade: 'websocket' } }).then((r) => r.status, () => 0)) !== 200);
  // demonstração e Brasil ao mesmo tempo, trocando a cada mensagem
  const [x, y] = [await abre(7, 'teste-br-misto-1'), await abre(7, 'teste-br-misto-2')];
  const cr = [0, 4].map((q) => B.lotAt(7, q, x.now(), (k) => x.took[k])).find((q) => q?.job.crew);
  if (cr) {
    x.say({ t: 'sit', k: cr.key }); y.say({ t: 'sit', k: cr.key });
    const s = await x.wait((m) => m.t === 'crew' && m.r?.who.length === 2);
    ok('sala de espera do Brasil junta dois', !!s);
    globalThis.salaBr = { x, k: cr.key };
  }
}
const TOWN = 7;
class P {
  constructor(n) { this.id = `teste-mural-${n}`; this.n = n; this.got = []; this.took = {}; this.bids = {}; this.crew = {}; this.skew = 0; }
  async open(town = TOWN) {
    this.ws = new WebSocket(`${BASE.replace('http', 'ws')}/api/ouro/mural/${town}?id=${this.id}&name=Piloto${this.n}&skin=mint&firm=1&truck=cometa`);
    this.ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      this.got.push(m);
      if (m.t === 'mural') { this.skew = m.now - Date.now() / 1000; for (const [k, t] of m.took) this.took[k] = t; this.bids = m.bids; this.crew = m.crew; }
      if (m.t === 'took') this.took[m.k] = m.at;
      if (m.t === 'bid') (this.bids[m.a] ??= []).push(m.b);
      if (m.t === 'crew') m.r ? (this.crew[m.k] = m.r) : delete this.crew[m.k];
    };
    await this.wait((m) => m.t === 'mural');
    return this;
  }
  now() { return Date.now() / 1000 + this.skew; }
  say(m) { this.ws.send(JSON.stringify(m)); }
  async wait(f, ms = 4000) { for (let i = 0; i < ms / 25; i++) { const m = this.got.find(f); if (m) return m; await sleep(25); } return null; }
  lot(s) { return M.lotAt(TOWN, s, this.now(), (k) => this.took[k]); }
}
try {
  const [a, b] = await Promise.all([new P(1).open(), new P(2).open()]);
  ok('entra e recebe a hora do servidor', Math.abs(a.skew) < 1 && Math.abs(b.skew - a.skew) < 0.2);
  let s = 0;
  for (let w = 0; w < 200 && !s; w++) { s = [1, 2, 3].find((q) => a.lot(q) && a.lot(q).to - a.now() > 12) ?? 0; if (!s) await sleep(250); }
  const l = a.lot(s);
  ok('os dois veem o mesmo frete', l.key === b.lot(s).key && l.job.seed === b.lot(s).job.seed, l.key);
  a.say({ t: 'take', k: l.key });
  b.say({ t: 'take', k: l.key });
  const t = await a.wait((m) => m.t === 'took' && m.k === l.key);
  const no = await (t?.id === a.id ? b : a).wait((m) => m.t === 'no' && m.k === l.key);
  ok('dois pegam ao mesmo tempo: só um leva, o outro é avisado', !!t && no?.why === 'took');
  await sleep(200);
  ok('sumiu para os dois', a.lot(s)?.key !== l.key && b.lot(s)?.key !== l.key);
  a.say({ t: 'take', k: '4.123.0' });
  ok('frete inventado é recusado', (await a.wait((m) => m.t === 'no' && m.k === '4.123.0'))?.why === 'gone');
  // leilão
  let i = 0, n = 0, auc = null;
  for (let w = 0; w < 400; w++) {
    for (i = 0; i < M.LIVE; i++) { n = M.turnOf(TOWN, i, a.now()); auc = new M.Auc(TOWN, i, n).to(a.now(), a.bids[`${i}.${n}`] ?? []); if (!auc.done && auc.end - a.now() > 25) break; }
    if (i < M.LIVE) break;
    await sleep(250);
  }
  const k = auc.key;
  a.say({ t: 'bid', a: k, n: auc.next + auc.step * 3 });
  const b1 = await b.wait((m) => m.t === 'bid' && m.a === k);
  ok('lance aparece para o outro na hora', b1?.b.id === a.id && b1.b.name === 'Piloto1');
  b.say({ t: 'bid', a: k, n: 50 });
  ok('lance baixo é recusado', (await b.wait((m) => m.t === 'no' && m.a === k))?.why === 'low');
  const v = (p) => { const q = new M.Auc(TOWN, i, n).to(p.now(), p.bids[k] ?? []); return q; };
  await sleep(600);
  b.say({ t: 'bid', a: k, n: v(b).next + auc.step * 4 });
  await a.wait((m) => m.t === 'bid' && m.a === k && m.b.id === b.id);
  const F = v(a).t0 + M.TURN;
  ok('os dois calculam o mesmo líder', JSON.stringify(new M.Auc(TOWN, i, n).to(F, a.bids[k]).lead) === JSON.stringify(new M.Auc(TOWN, i, n).to(F, b.bids[k]).lead));
  // sala de espera
  let c = a.lot(0) ?? a.lot(4);
  a.say({ t: 'sit', k: c.key });
  await a.wait((m) => m.t === 'crew' && m.r);
  b.say({ t: 'sit', k: c.key });
  const r2 = await a.wait((m) => m.t === 'crew' && m.r?.who.length === 2);
  ok('sala: o segundo jogador aparece para o primeiro', r2?.r.who[1].id === b.id && r2.r.who[1].truck === 'cometa');
  b.say({ t: 'up' });
  await sleep(250);
  ok('cancelou: sai da sala, a sala continua', a.crew[c.key]?.who.length === 1);
  const more = await Promise.all([3, 4, 5, 6].map((q) => new P(q).open()));
  b.say({ t: 'sit', k: c.key });
  for (const p of more) p.say({ t: 'sit', k: c.key });
  const go = await Promise.all([a, b, ...more].map((p) => p.wait((m) => m.t === 'go' && m.k === c.key)));
  ok('encheu com 6: começa na hora, com o mesmo código para todos', go.every((g) => g && g.code === go[0].code && g.who.length === 6) && /^[A-HJ-NP-Z2-9]{5}$/.test(go[0].code));
  await sleep(200);
  ok('o frete do comboio saiu do mural', [a, b].every((p) => (p.lot(0) ?? {}).key !== c.key && (p.lot(4) ?? {}).key !== c.key));
  // 45 s
  if (globalThis.salaBr) {
    const { x, k } = globalThis.salaBr;
    for (let i = 0; i < 1900 && !x.got.some((m) => m.t === 'go' && m.k === k); i++) await sleep(25);
    ok('comboio do mural do Brasil sai com código de sala pública (X)', /^X[A-HJ-NP-Z2-9]{4}$/.test(x.got.find((m) => m.t === 'go' && m.k === k)?.code ?? ''));
  }
  let d = null;
  for (let w = 0; w < 700 && !d; w++) { d = [a.lot(0), a.lot(4)].find((q) => q && q.to - a.now() > 1); if (!d) await sleep(250); }
  a.say({ t: 'sit', k: d.key });
  await a.wait((m) => m.t === 'crew' && m.k === d.key && m.r);
  const t0 = Date.now();
  b.say({ t: 'sit', k: d.key });
  more[0].ws.close();
  const g2 = await a.wait((m) => m.t === 'go' && m.k === d.key, 60000);
  ok('não encheu: começa no fim dos 45 s com quem está', g2?.who.length === 2 && Math.abs(Date.now() - t0 - 45000) < 2500, `${((Date.now() - t0) / 1000).toFixed(1)} s`);
  for (const p of [a, b, ...more]) p.ws.close();
} catch (e) {
  bad++;
  console.log('✗ erro', e);
} finally {
  if (child) process.kill(-child.pid);
  rmSync(tmp, { recursive: true, force: true });
}
console.log(bad ? `\n${bad} falha(s)` : '\ntudo certo');
process.exit(bad ? 1 : 0);
