// Tela de montar no dedo de verdade (toque sintético do navegador): abre, monta peça por peça, tira, desfaz e fotografa.
//   PORT=5461 node scripts/dev/montar-tela.mjs <pasta> [passos,separados] [larguraxaltura]
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
let pw;
try { pw = req('playwright'); } catch { pw = req(process.env.PW ?? '/opt/node22/lib/node_modules/playwright'); }
const [out = '.', want = 'all', size = '844x390'] = process.argv.slice(2);
const [W, H] = size.split('x').map(Number);
const B = await pw.chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const ctx = await B.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('ERRO', e.message));
p.on('console', (m) => (m.type() === 'error' || m.text().startsWith('pronto')) && console.log('CONSOLE', m.text()));
const cdp = await ctx.newCDPSession(p);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q[0], y: q[1], id: i + 1, radiusX: 6, radiusY: 6 })) });
const wait = (ms) => p.waitForTimeout(ms);
const tap = async (x, y) => { await touch('touchStart', [[x, y]]); await wait(60); await touch('touchEnd', []); await wait(160); };
const tapSel = async (s) => { const b = await (await p.$(s)).boundingBox(); await tap(b.x + b.width / 2, b.y + b.height / 2); };
const shot = async (n) => { await p.screenshot({ path: `${out}/${n}-${size}.png` }); console.log('foto', `${out}/${n}-${size}.png`); };
const has = (k) => want === 'all' || want.split(',').includes(k);
const n = () => p.evaluate(() => window.__ed.design.parts.length);
await p.goto(`http://127.0.0.1:${process.env.PORT ?? 5461}/scripts/dev/montar.html?v=editor`, { waitUntil: 'load' });
await p.waitForFunction(() => document.title === 'ready', null, { timeout: 120000 });
await p.waitForFunction(() => window.__ed.thumbs.length === 0, null, { timeout: 60000 });
if (has('abre')) await shot('m1-abre');
if (has('auto')) {
  await tapSel('.mt-card.wide:nth-of-type(3)');
  await wait(700);
  await shot('m2-voando');
  await p.waitForFunction(() => !window.__ed.auto, null, { timeout: 60000 });
  await wait(1200);
  await shot('m3-pronto');
}
if (has('mao')) {
  // do zero, no dedo: base, base, rodas, banco, motor
  await p.evaluate(() => { const e = window.__ed; e.design.parts = []; e.sync(false); });
  await tapSel('[data-k=base]'); await wait(200);
  const card = async (id) => { const i = await p.evaluate((id) => window.__parts.findIndex((q) => q.id === id), id); await p.evaluate((i) => document.querySelector(`.mt-card[data-k="${i}"]`).scrollIntoView({ inline: 'center' }), i); await wait(120); await tapSel(`.mt-card[data-k="${i}"]`); };
  const face = async (i, d) => { await wait(700); const [x, y] = await p.evaluate(([i, d]) => window.__ed.screenOf(i, d), [i, d]); await tap(x, y); };
  await card('baseg'); await tap(W / 2, H / 2); console.log('base', await n());
  await face(0, 4); console.log('segunda base', await n());
  await tapSel('[data-k=roda]'); await card('rodam');
  await face(1, 2); console.log('rodas da frente', await n());
  await shot('m4-rodas');
  await face(0, 2); console.log('rodas de trás', await n());
  await tapSel('[data-k=cabine]'); await card('banco'); await face(0, 0); console.log('banco', await n());
  await tapSel('[data-k=motor]'); await card('gasolina'); await face(1, 0); console.log('motor', await n());
  await wait(900);
  await shot('m5-na-mao');
  // arrastar da bandeja
  await tapSel('[data-k=util]'); await wait(300);
  const c = await (await p.$('.mt-card[data-k]')).boundingBox();
  const to = await p.evaluate(() => window.__ed.screenOf(0, 5));
  await touch('touchStart', [[c.x + 30, c.y + 30]]); await wait(60);
  for (let i = 1; i <= 8; i++) { await touch('touchMove', [[c.x + 30 + ((W / 2 - c.x - 30) * i) / 8, c.y + 30 - ((c.y - H * 0.55) * i) / 8]]); await wait(40); }
  await wait(300); await shot('m6-arrasta'); await touch('touchEnd', []); await wait(400); console.log('arrastou caçamba', await n(), to.map(Math.round).join());
  await tapSel('.mt-ok'); await wait(300);
}
if (has('guia')) {
  await p.evaluate(() => { window.__ed.setTool('put'); window.__ed.choose(-1); window.__ed.setTab('ready'); });
  await wait(200);
  await tapSel('.mt-mode button:nth-child(2)'); await wait(200);
  await tapSel('.mt-card.wide:nth-of-type(1)'); await wait(900);
  for (let i = 0; i < 3; i++) { await tap(W / 2, H * 0.45); await wait(500); }
  await shot('m7-guia'); console.log('guia', await n());
}
if (has('fio')) {
  await p.evaluate(() => { const e = window.__ed; e.guide = null; e.design = window.__ready('guindaste'); e.sync(false); e.setTool('link'); });
  await wait(1200); await shot('m8-fios');
  await p.evaluate(() => window.__ed.setTool('paint')); await wait(400); await shot('m9-tinta');
}
console.log(JSON.stringify(await p.evaluate(() => window.__info)));
await B.close();
