#!/usr/bin/env node
/** Ouro Truck — conversa do comboio no servidor de verdade: rádio, frases, filtro, bloqueio, denúncia, castigo do painel,
 *  sala do mural sem voz, e as salas do Bloop World sem mudança.   node scripts/test-ouro-conversa.mjs */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const tmp = mkdtempSync(join(tmpdir(), 'ouro-conv-'));
mkdirSync(join(tmp, 'web'));
writeFileSync(join(tmp, 'web/index.html'), '<!doctype html>');
const port = 8700 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${port}`;
const SENHA = 'teste-' + Math.random().toString(36).slice(2);
const child = spawn('npx', ['wrangler', 'dev', '--local', '--port', String(port), '--ip', '127.0.0.1', '--assets', join(tmp, 'web'), '--persist-to', join(tmp, 'kv'), '--var', `ADMIN_PASSWORD:${SENHA}`, '--show-interactive-dev-session=false'], { stdio: 'ignore', detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const ok = (n, c, x = '') => { if (!c) bad++; console.log(`${c ? '✓' : '✗'} ${n}${x ? ' — ' + x : ''}`); };
const DEV = (n) => String(n).repeat(32).slice(0, 32);
const entra = (n, code, { ns = 'rota', q = '' } = {}) => new Promise((done) => {
  const p = { id: `visita-${code}-${n}`, got: [], fim: '' };
  p.ws = new WebSocket(`${BASE.replace('http', 'ws')}/api/ouro/${ns}/${code}?id=${p.id}&name=Piloto${n}&skin=ouro&dev=${DEV(n)}${q}`);
  p.ws.onmessage = (e) => { const m = JSON.parse(e.data); p.got.push(m); if (m.t === 'welcome' || m.t === 'reject') done(p); };
  p.ws.onclose = (e) => (p.fim = e.reason || 'fechou');
  p.say = (m) => p.ws.send(JSON.stringify(m));
  p.tem = async (f, ms = 1500) => { for (let i = 0; i < ms / 25; i++) { const m = p.got.find(f); if (m) return m; await sleep(25); } return null; };
  p.limpa = () => (p.got.length = 0);
});
const VOZ = 'A'.repeat(1070);
try {
  for (let i = 0; i < 160 && !(await fetch(BASE + '/api/ouro/config').then((r) => r.ok, () => false)); i++) await sleep(500);
  const a = await entra(1, 'ABCDE', { q: '&auto=1&own=1' }), b = await entra(2, 'ABCDE'), c = await entra(3, 'ABCDE');
  ok('três na mesma sala', c.got[0].peers?.length === 2);
  a.say({ t: 'px', d: VOZ });
  ok('rádio desligado não fala', !(await b.tem((m) => m.t === 'px', 400)));
  a.say({ t: 'ouve', on: true }); b.say({ t: 'ouve', on: true });
  a.say({ t: 'px', d: VOZ });
  ok('voz chega a quem ligou o rádio', (await b.tem((m) => m.t === 'px' && m.d === VOZ))?.from === a.id);
  ok('e não chega a quem está com ele desligado', !c.got.some((m) => m.t === 'px'));
  b.say({ t: 'px', d: VOZ });
  ok('um fala por vez', (await b.tem((m) => m.t === 'nao'))?.why === 'busy' && !a.got.some((m) => m.t === 'px'));
  a.say({ t: 'px', fim: 1 });
  await b.tem((m) => m.t === 'px' && m.fim); b.say({ t: 'px', d: VOZ });
  ok('soltou: o outro fala', !!(await a.tem((m) => m.t === 'px' && m.from === b.id)));
  b.say({ t: 'px', fim: 1 }); b.limpa();
  for (let i = 0; i < 30; i++) a.say({ t: 'px', d: VOZ });
  await sleep(500);
  ok('enxurrada de voz é cortada', b.got.filter((m) => m.t === 'px').length <= 9);
  a.say({ t: 'px', fim: 1 });
  a.say({ t: 'px', d: '<script>' });
  a.say({ t: 'fr', n: 1 });
  ok('frase pronta chega a todos', !!(await b.tem((m) => m.t === 'fr' && m.n === 1)) && !!(await c.tem((m) => m.t === 'fr' && m.n === 1)));
  a.say({ t: 'tx', x: 'bora parar no posto' });
  ok('texto bom passa', (await c.tem((m) => m.t === 'tx'))?.x === 'bora parar no posto');
  a.say({ t: 'tx', x: 'me liga 51 99999 8888' });
  ok('telefone é barrado, e só quem escreveu sabe', (await a.tem((m) => m.t === 'nao'))?.why === 'pii');
  a.limpa(); a.say({ t: 'tx', x: 'seu merda' }); await sleep(400);
  ok('palavrão não chega', !b.got.some((m) => String(m.x).includes('merda')) && !c.got.some((m) => String(m.x).includes('merda')));
  // bloqueio: b bloqueia c (os dois lados deixam de se ouvir), c continua com a
  b.say({ t: 'blk', id: c.id });
  ok('bloqueio confirmado', (await b.tem((m) => m.t === 'blks' && m.n === 1))?.ids[0] === c.id);
  b.limpa(); a.limpa(); c.say({ t: 'fr', n: 2 });
  ok('bloqueado: um não recebe do outro, o resto da sala recebe', !!(await a.tem((m) => m.t === 'fr' && m.from === c.id)) && !b.got.some((m) => m.t === 'fr'));
  // denúncia no painel
  a.say({ t: 'rep', id: b.id, why: 'voz' }); await a.tem((m) => m.t === 'rok');
  c.say({ t: 'rep', id: a.id, why: 'texto' });
  ok('denúncia recebida', !!(await c.tem((m) => m.t === 'rok')));
  const login = await fetch(BASE + '/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: SENHA }) });
  const j = await login.json().catch(() => ({}));
  const H = { cookie: (login.headers.get('set-cookie') ?? '').split(';')[0], ...(j.token ? { authorization: 'Bearer ' + j.token } : {}) };
  const rep = await fetch(BASE + '/api/admin/social/reports', { headers: H }).then((r) => r.json());
  const den = rep.items?.find((r) => r.reason === 'texto');
  ok('denúncia aparece no painel, com o que foi escrito e o número do aparelho', den?.room === 'ouro' && den.pid === DEV(1) && den.text.includes('bora parar'), JSON.stringify(den));
  const cfg = await fetch(BASE + '/api/admin/ouro/config', { method: 'PUT', headers: { ...H, 'content-type': 'application/json', origin: BASE }, body: JSON.stringify({ frete: 1.5, transito: 9 }) }).then((r) => r.json());
  const lido = await fetch(BASE + '/api/ouro/config').then((r) => r.json());
  ok('ajuste à distância gravado pelo painel e lido pelo aplicativo, dentro dos limites', cfg.frete === 1.5 && lido.frete === 1.5 && lido.transito === 1.5, JSON.stringify(lido));
  ok('sem senha ninguém grava', (await fetch(BASE + '/api/admin/ouro/config', { method: 'PUT', body: '{}' })).status >= 401);
  // o dono da sala bloqueia: sai e não volta
  a.say({ t: 'blk', id: c.id });
  for (let i = 0; i < 40 && !c.fim; i++) await sleep(25);
  const volta = await entra(3, 'ABCDE');
  ok('quem criou a sala bloqueou: a pessoa sai e não volta', c.fim === 'blocked' && volta.got[0].reason === 'blocked', c.fim);
  // sala do mural
  const d = await entra(4, 'XBCDE', { q: '&auto=1&own=1' }), e = await entra(5, 'XBCDE');
  d.say({ t: 'ouve', on: true }); e.say({ t: 'ouve', on: true }); d.say({ t: 'px', d: VOZ }); d.say({ t: 'tx', x: 'oi' }); d.say({ t: 'fr', n: 0 });
  await e.tem((m) => m.t === 'fr');
  ok('sala do mural (desconhecidos): só frase pronta', e.got.some((m) => m.t === 'fr') && !e.got.some((m) => m.t === 'px' || m.t === 'tx'));
  // o relé do Bloop World 1.3.12 continua igual: repassa tudo, sem conversa no meio
  const f = await entra(6, 'BCDEF', { ns: 'room', q: '&create=1' }), g = await entra(7, 'BCDEF', { ns: 'room' });
  f.say({ t: 'p', k: 1, a: [1, 2, 3, 4, 5, 6] }); f.say({ t: 'tx', x: 'antigo' });
  ok('sala do Bloop World: relé de sempre', !!(await g.tem((m) => m.t === 'p' && m.a.length === 6)) && !!(await g.tem((m) => m.t === 'tx' && m.x === 'antigo')) && !f.got.some((m) => m.t === 'blks'));
} catch (e) {
  ok('roteiro até o fim', false, e.stack?.slice(0, 500));
}
try { process.kill(-child.pid); } catch { /* já fechou */ }
console.log(bad ? `${bad} falha(s)` : 'tudo certo');
process.exit(bad ? 1 : 0);
