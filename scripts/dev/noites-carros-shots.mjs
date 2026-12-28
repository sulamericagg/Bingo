// Noites — carros no jogo de verdade, no dedo: garagem pelos ícones, montar, entrar, dirigir, comandos.
//   PORT=5461 node scripts/dev/noites-carros-shots.mjs <pasta> [passos] [LxA]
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
p.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 300)));
const cdp = await ctx.newCDPSession(p);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q[0], y: q[1], id: q[2] ?? i + 1, radiusX: 6, radiusY: 6 })) });
const wait = (ms) => p.waitForTimeout(ms);
const tap = async (x, y) => { await touch('touchStart', [[x, y]]); await wait(80); await touch('touchEnd', []); await wait(200); };
const tapSel = async (s) => { const e = await p.$(s); if (!e) return console.log('sem', s); const b = await e.boundingBox(); if (!b) return console.log('escondido', s); await tap(b.x + b.width / 2, b.y + b.height / 2); };
const shot = async (n) => { await p.screenshot({ path: `${out}/${n}-${size}.png` }); console.log('foto', `${out}/${n}-${size}.png`); };
const has = (k) => want === 'all' || want.split(',').includes(k);
const ev = (f, a) => p.evaluate(f, a);
await p.addInitScript(() => { try { localStorage.setItem('noites-save', JSON.stringify({ best: 3, hat: 'leaf', bots: 1, runs: 5, cam: 'fp', tut: { chop: true, feed: true, craft: true } })); localStorage.setItem('bloop-voice', '0'); } catch {} });
await p.goto(`http://127.0.0.1:${process.env.PORT ?? 5461}/scripts/dev/noites.html?debug`, { waitUntil: 'load' });
await p.waitForSelector('.sm-play', { timeout: 60000 });
await p.click('.sm-play');
await p.waitForFunction(() => window.__noites?.sim && window.__noites.me, null, { timeout: 60000 });
await wait(1500);
await ev(() => { const s = window.__noites.sim; for (const k of ['wood', 'scrap', 'stone', 'fiber', 'spark', 'sap', 'fuel', 'coal', 'battery']) s.stash[k] = 300; s.bench = 3; s.fire.fuel = 90; window.__clk = 40; setInterval(() => { s.clock = window.__clk; }, 40); });
const st = () => ev(() => { const g = window.__noites; const v = g.sim.vehView.find((q) => q.id === g.me.seat); return { seat: g.me.seat, alvo: g.target?.k, sub: g.target?.sub, x: +g.me.x.toFixed(1), z: +g.me.z.toFixed(1), v: v && +v.speed.toFixed(1), logs: v?.logs, on: v?.on, calls: g.view.renderer.info.render.calls, tris: g.view.renderer.info.render.triangles, carros: g.view.vv.stats() }; });
const face = (x, z, d = 2.6) => ev(([x, z, d]) => { const g = window.__noites; const l = Math.hypot(x, z) || 1; const out = d < 0 ? -1 : 1; d = Math.abs(d); g.me.x = x - (x / l) * d * out; g.me.z = z - (z / l) * d * out; g.me.yaw = g.view.camYaw = Math.atan2(x - g.me.x, z - g.me.z); g.view.fpPitch = -0.25; }, [x, z, d]);
// o navegador de teste desenha a poucos quadros por segundo: adianta o jogo sem desenhar
const fast = (sec) => ev((sec) => { const g = window.__noites; for (let t = 0; t < sec; t += 1 / 30) g.step(1 / 30); }, sec);
// dirigir: um dedo no pedal, outro no volante (dx = quanto gira)
const drive = async (dx, sec) => { const g = await (await p.$('.nc-gas')).boundingBox(); const x = W * 0.14, y = H - 90; const P = [g.x + g.width / 2, g.y + g.height / 2, 1]; await touch('touchStart', [P]); await wait(60); await touch('touchStart', [P, [x, y, 2]]); await wait(60); await touch('touchMove', [P, [x + dx, y, 2]]); await wait(150); await fast(sec); await wait(500); };
if (has('kart')) {
  // carrinho que já vem no acampamento
  const k = await ev(() => { const v = window.__noites.sim.vehView[0]; return v && [v.x, v.z]; });
  console.log('presente', k); await face(k[0], k[1], 3); await wait(900); await shot('n1-kart'); console.log(JSON.stringify(await st()));
  await tapSel('[data-b=use]'); await wait(700); console.log(JSON.stringify(await st()));
  await drive(0, 2.6); await shot('n2-dirigindo'); console.log(JSON.stringify(await st())); await touch('touchEnd', []);
  await tapSel('.nc-dexit'); await wait(500); console.log('desceu', JSON.stringify(await st()));
}
if (has('garagem')) {
  await ev(() => { const s = window.__noites.sim; s.structs.push({ id: s.nextId++, k: 'garage', x: -7, z: 6, r: -2.28, hp: 9, burn: 0, a: 0, b: 0, t: 0 }); s.verStruct++; });
  await face(-7, 6, 3.4); await wait(900); await shot('n3-garagem'); console.log(JSON.stringify(await st()));
  await tapSel('[data-b=use]'); await wait(1500);
  await p.waitForFunction(() => window.__noites.garage?.ed.thumbs.length === 0, null, { timeout: 40000 });
  await shot('n4-tela'); 
  const n = process.env.CARRO ?? 'guindaste';
  const i = await ev((n) => { const b = [...document.querySelectorAll('.mt-card.wide')]; const ids = ['kart', 'buggy', 'picape', 'trator', 'carregadao', 'guindaste', 'lenhador', 'foguete']; b[ids.indexOf(n)].scrollIntoView({ inline: 'center' }); return ids.indexOf(n); }, n);
  await wait(200); await tapSel(`.mt-card.wide:nth-of-type(${i + 1})`);
  await p.waitForFunction(() => window.__noites.garage && !window.__noites.garage.ed.auto, null, { timeout: 40000 });
  await wait(900); await shot('n5-montado'); await tapSel('.mt-ok'); await wait(1200);
  console.log('carros', await ev(() => window.__noites.sim.vehView.map((v) => [v.id, +v.x.toFixed(1), +v.z.toFixed(1)])));
  const v = await ev(() => { const v = window.__noites.sim.vehView.at(-1); return [v.x, v.z]; });
  await face(v[0], v[1], -3.4); await wait(700); await shot('n6-carro'); console.log(JSON.stringify(await st()));
  for (let k = 0; k < 4 && (await ev(() => window.__noites.me.seat)) < 0; k++) { await tapSel('[data-b=use]'); await wait(900); } // 1º toque abastece
  console.log(JSON.stringify(await st()));
  await drive(34, 2); await shot('n7-volante'); console.log(JSON.stringify(await st())); await touch('touchEnd', []);
  const acts = await p.$$('[data-act-id]'); console.log('comandos', acts.length);
  for (const a of acts) { const b = await a.boundingBox(); await tap(b.x + b.width / 2, b.y + b.height / 2); await wait(300); }
  await wait(1500); await shot('n8-comandos'); console.log(JSON.stringify(await st()));
}
if (has('mata')) {
  await ev(() => { const g = window.__noites; const v = g.sim.veh.list.at(-1); const s = g.sim; const [x, z] = s.veh.freeSpot(36, 22, 3); v.m.place(x, z, 0.9, s.veh.T); if (g.me.seat < 0) { s.step(0.02); g.me.x = v.x + 2; g.me.z = v.z; s.act(g.myId, { a: 'venter', v: v.id }); } s.veh.addLogs(v, 20); });
  await wait(900); await drive(0, 1.5); await shot('n9-mata'); console.log(JSON.stringify(await st())); await touch('touchEnd', []);
  await ev(() => { const s = window.__noites.sim; s.phase = 'night'; window.__clk = 30; }); await wait(2500); await shot('n10-noite'); console.log(JSON.stringify(await st()));
}
await B.close();
