// Ouro Truck — dois aparelhos de verdade no mesmo mural e na mesma sala (servidor local + jogo). node scripts/dev/ouro-sala.mjs <pasta>
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = process.argv[2];
mkdirSync(dir, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'ouro-sala-'));
mkdirSync(join(tmp, 'web'));
writeFileSync(join(tmp, 'web/index.html'), '<!doctype html>');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const API = 8990, WEB = 5431;
const kids = [];
const run = (args, env = {}) => { const c = spawn('npx', args, { stdio: 'ignore', detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', ...env } }); kids.push(c); };
let bad = 0;
const ok = (n, c, x = '') => { if (!c) bad++; console.log(`${c ? '✓' : '✗'} ${n}${x ? ' — ' + x : ''}`); };
let b;
try {
  run(['wrangler', 'dev', '--local', '--port', String(API), '--ip', '127.0.0.1', '--assets', join(tmp, 'web'), '--persist-to', join(tmp, 'kv'), '--show-interactive-dev-session=false']);
  run(['vite', '--port', String(WEB), '--host', '127.0.0.1', '--strictPort'], { BLOOP_API: `http://127.0.0.1:${API}` });
  for (const u of [`http://127.0.0.1:${API}/api/challenges`, `http://127.0.0.1:${WEB}/`]) for (let i = 0; i < 160 && !(await fetch(u).then((r) => r.ok, () => false)); i++) await sleep(500);
  b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const open = async (W, H, nome) => {
    const c = await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true, locale: 'pt-BR' });
    const p = await c.newPage();
    await p.addInitScript(() => {
      localStorage.setItem('bo-quality', '1');
      addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.ads-dbg,.ob-root,.bo-intro,.gfxc{display:none!important}'; document.head.appendChild(s); });
    });
    p.on('pageerror', (e) => (bad++, console.log(nome, 'erro', e.stack?.slice(0, 500))));
    await p.goto(`http://127.0.0.1:${WEB}/?debug&intro=0`);
    await p.waitForFunction(() => window.__bloop, null, { timeout: 120000 });
    await p.waitForTimeout(1500);
    await p.evaluate(() => { document.querySelectorAll('.ob-root').forEach((e) => e.remove()); void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === 'ouro')); });
    await p.waitForSelector('.ot-root .sm-play', { timeout: 240000 });
    await p.waitForTimeout(800);
    await p.evaluate(() => document.querySelector('.ot-root .sm-play').click());
    await p.waitForFunction(() => window.__ouro?.stage === 'patio', null, { timeout: 240000 });
    await p.evaluate(() => { const o = window.__ouro; o.gov.sample = () => {}; o.sv.money = 400000; o.office.sync(); });
    p.nome = nome;
    return p;
  };
  const A = await open(915, 412, 'A');
  const B = await open(1280, 800, 'B');
  const shot = (p, n) => p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 92 });
  const keys = (p) => p.evaluate(() => window.__ouro.office.freights.rows.map((r) => r.key));
  const both = async (f, ms = 15000, arg) => { for (const p of [A, B]) await p.waitForFunction(f, arg, { timeout: ms }); };
  await both(() => window.__ouro.office.freights.feed.online, 40000);
  ok('os dois ligados no mural do servidor', true);
  let same = false;
  for (let i = 0; i < 20 && !same; i++) { const [x, y] = await Promise.all([keys(A), keys(B)]); same = x.join() === y.join() && x.filter(Boolean).length >= 4; if (!same) await sleep(500); }
  ok('os dois mostram os mesmos fretes nos mesmos lugares', same, (await keys(A)).join(' '));
  // A dá um lance; B vê o nome de A na linha
  const a = await A.evaluate(async () => { const f = window.__ouro.office.freights; for (let i = 0; i < 90; i++) { const q = f.aucs.find((q) => q && !q.done && q.end - f.feed.now() > 14 && q.lead?.id !== f.feed.me.id); if (q) { document.querySelector(`.oe-bid[data-v="${q.key}"]`).click(); return [q.key, f.feed.me.id]; } await new Promise((r) => setTimeout(r, 500)); } });
  await B.waitForFunction(([k, id]) => window.__ouro.office.freights.feed.bids.get(k)?.some((q) => q.id === id), a, { timeout: 8000 });
  ok('lance de A aparece em B', true, a[0]);
  for (const p of [A, B]) await p.evaluate(() => document.querySelector('.oe-list').scrollTo(0, 9999));
  await sleep(700);
  await shot(A, 'leilao-915');
  await shot(B, 'leilao-1280');
  // B pega um frete direto: some para A
  const k = await B.evaluate(() => { const f = window.__ouro.office.freights; const r = f.rows.find((r, i) => i > 0 && i < 4 && r.key && !r.el.classList.contains('out')); void f.feed.take(r.key); return r.key; });
  await A.waitForFunction((k) => window.__ouro.office.freights.rows.some((r) => r.el.classList.contains('out')) || !window.__ouro.office.freights.rows.some((r) => r.key === k), k, { timeout: 8000 });
  await A.evaluate(() => document.querySelector('.oe-list').scrollTo(0, 0));
  await shot(A, 'pegou-915');
  await sleep(2500);
  ok('B pegou: o frete saiu do mural de A', !(await keys(A)).includes(k), k);
  // sala
  for (const p of [A, B]) await p.evaluate(() => document.querySelector('.oe-list').scrollTo(0, 0));
  const lot = await A.evaluate(async () => { const f = window.__ouro.office.freights; for (let i = 0; i < 400; i++) { const r = [f.rows[0], f.rows[4]].find((r) => r.key && !r.el.classList.contains('out')); if (r) { r.el.querySelector('.oe-take').click(); return r.key; } await new Promise((q) => setTimeout(q, 250)); } });
  await A.waitForSelector('.oe-rm', { timeout: 8000 });
  await sleep(500);
  await shot(A, 'sala1-915');
  await B.waitForFunction((k) => document.querySelector(`.oe-take[data-v="${k}"]`) && window.__ouro.office.freights.feed.crew.has(k), lot, { timeout: 8000 });
  await shot(B, 'mural-sala-1280');
  await B.evaluate((k) => document.querySelector(`.oe-take[data-v="${k}"]`).click(), lot);
  await both(() => document.querySelectorAll('.oe-rm').length === 2);
  ok('dois na mesma sala', true, lot);
  const bots = [];
  const bot = (i) => new Promise((done) => { const w = new WebSocket(`ws://127.0.0.1:${API}/api/ouro/mural/0?id=piloto-de-teste-${i}&name=${['Nando', 'Bia Rocha', 'Seu Juca', 'Lola'][i]}&skin=${['capy', 'kitty', 'pirate', 'bee'][i]}&firm=${1 + (i % 3)}&truck=${['bicudo', 'cometa', 'trovao', 'coronel'][i]}`); w.onmessage = () => { w.onmessage = null; w.send(JSON.stringify({ t: 'sit', k: lot })); done(); }; bots.push(w); });
  await bot(0); await sleep(600); await bot(1); await sleep(600); await bot(2);
  await both(() => document.querySelectorAll('.oe-rm').length === 5);
  await sleep(900);
  await shot(A, 'sala5-915');
  await shot(B, 'sala5-1280');
  const t = await A.evaluate(() => Number(document.querySelector('.oe-rt i').textContent));
  await bot(3);
  await both(() => !document.querySelector('.oe-rt button') || document.querySelector('.oe-rt button').disabled);
  await shot(A, 'sala6-915');
  ok('encheu com 6: parte na hora', t > 3, `faltavam ${t} s`);
  await both(() => window.__ouro.stage !== 'patio', 60000);
  const j = await Promise.all([A, B].map((p) => p.evaluate(() => window.__ouro.job && [window.__ouro.job.seed, !!window.__ouro.net].join())));
  ok('os dois vão para a mesma estrada', j[0] && j[0] === j[1], j.join(' | '));
  for (const w of bots) w.close();
} catch (e) {
  bad++;
  console.log('✗', e.message);
} finally {
  await b?.close();
  for (const c of kids) try { process.kill(-c.pid); } catch { /* já saiu */ }
}
console.log(bad ? `${bad} falha(s)` : 'tudo certo');
process.exit(bad ? 1 : 0);
