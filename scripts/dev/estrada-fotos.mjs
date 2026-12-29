// Faixa, trânsito e sinistro dentro do Ouro Truck pronto (dist-ouro), numa folha de fotos.
//   APP=ouro npx vite build && node scripts/dev/estrada-fotos.mjs <pasta> [cena ...]     NIVEL=0..3
import '../ouro-app/aviao.mjs';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir, ...quais] = process.argv;
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const N = process.env.NIVEL ?? '2';
const p = await b.newPage({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'pt-BR' });
p.setDefaultTimeout(200000);
p.on('pageerror', (e) => console.log('erro', (e.stack ?? e.message).slice(0, 500)));
p.on('console', (m) => m.type() === 'error' && !/net::/.test(m.text()) && console.log('console', m.text().slice(0, 700)));
await p.addInitScript((n) => { localStorage.setItem('bo-quality', n); localStorage.setItem('bo-quality-detect', JSON.stringify({ v: '0.1.0', tier: +n, at: Date.now() })); }, N);
await p.goto('http://ouro.local/?debug');
await p.waitForFunction(() => document.querySelector('.oa-menu .sm-play') && !document.querySelector('.oa-abre'), null, { timeout: 60000 }).catch(async () => { await p.screenshot({ path: `${dir}/travou.jpg`, type: 'jpeg', timeout: 60000 }); console.log('menu não abriu', await p.evaluate(() => [!!window.__ouro, document.body.innerText.slice(0, 300), document.body.innerHTML.slice(0, 600)])); process.exit(1); });
await p.evaluate(() => document.querySelector('.oa-menu .sm-play').click());
for (let i = 0; ; i++) {
  const e = await p.evaluate(() => [window.__ouro?.stage, !!document.querySelector('.oe-row .oe-take'), document.body.innerText.replace(/\s+/g, ' ').slice(0, 160)]);
  if (e[0] === 'patio' && e[1]) break;
  if (i > 40) { console.log('não chegou ao pátio', e); await p.screenshot({ path: `${dir}/travou.jpg`, type: 'jpeg', timeout: 90000 }); await b.close(); process.exit(1); }
  // empresa nova: aceita o que vem escolhido em cada passo
  await p.evaluate(() => { const n = document.querySelector('[data-next]'); if (!n) return; const c = document.querySelector('[data-dice]'); if (c) c.click(); n.click(); });
  if (i % 8 === 7) console.log('esperando', e);
  await p.waitForTimeout(2500);
}
await p.screenshot({ path: `${dir}/mural.jpg`, type: 'jpeg', quality: 92, timeout: 90000 });
await p.evaluate(() => { const f = window.__ouro.office.freights; f.take(f.rows.find((r) => r.key && !r.el.classList.contains('out')).key); });
await p.waitForSelector('.oe-go');
await p.evaluate(() => document.querySelector('.oe-go').click());
await p.waitForFunction(() => ['carga', 'dirigir'].includes(window.__ouro.stage));
await p.waitForTimeout(1500);
await p.evaluate(() => {
  const o = window.__ouro; o.hold = true; const d = o.drive;
  let rel = 100; let clock = performance.now(); performance.now = () => clock;
  const real = Date.now(); Date.now = () => real + rel * 1000;
  const O = [0, 0, 0, 0, 0];
  const X = (window.__X = { d, o,
    /** caminhão em s, na faixa, com o mundo montado */
    vai(s, v = 0, lat = -1.9) { o.stage = 'dirigir'; d.view = 'fora'; if (!d.rig.coupled) { d.rig.coupled = true; } d.setLoad?.(1); d.via.anda(s); d.rig.placeAt(s, lat); d.rig.v = v; d.feel.snap?.(); d.land.stream(s, d.rig.tr.x, d.rig.tr.z, true, 1); },
    /** roda `seg` segundos; preso = o caminhão não sai do lugar */
    roda(seg, v = 0, f) { for (let i = 0; i < seg * 60; i++) { rel += 1 / 60; clock += 1000 / 60; if (v) { d.rig.v = v; d.rig.tr.yaw = (d.road.sample(d.rig.s, O), O[3]) + Math.max(-0.05, Math.min(0.05, (-1.9 - d.rig.lat) * 0.03)); } else { d.rig.v = 0; d.hand = true; } f?.(i); o.step(1 / 60); if (i % 6 === 0) X.quadro(1 / 10); } if (!v) d.hand = false; },
    quadro(dt) { d.pose(dt); d.via.quadro(d.camera, dt, d.rig.s, d.time); },
    ceu(n = 24) { for (let i = 0; i < n; i++) d.atmos.render(0.24); },
    cam(s, lat, y, s2, lat2, y2) { const c = d.camera; const at = (q, l, h) => { d.road.sample(q, O); return [O[0] + Math.cos(O[3]) * l, d.road.ground(q, l, O[1]) + h, O[2] - Math.sin(O[3]) * l]; }; const A = at(s, lat, y), B = at(s2, lat2, y2); d.pose(1 / 60); c.position.set(...A); c.lookAt(...B); c.updateMatrixWorld(); d.traffic.draw(1, d.rig.s - 560, d.rig.s + d.land.ahead + 60, c.position, 0.1); for (let i = 0; i < 25; i++) d.land.update(c, 0.05, d.rig.s, d.rain); d.atmos.render(1 / 60); },
    hud(v = 'fora') { d.view = v; o.fit?.(); for (let i = 0; i < 4; i++) d.pose(1 / 20, i === 0); X.ceu(); d.pose(1 / 60); o.paint(1 / 60); },
  });
});
console.log('estrada', await p.evaluate(() => { const { d } = window.__X; return JSON.stringify({ L: d.road.L, n: d.traffic.cars.length, sin: d.road.faixas ? 'faixas' : '' }); }));
const NEV = (modo) => `() => { const { d } = X; const c = d.clima; X.n0 ??= c.nevoa.bind(c); c.nevoa = () => 0.62; d.nevoa = 0.62; d.hour = 4.5; d.rain = d.molhado = d.storm = 0; d.truck.look.milha = '${modo === 'milha' ? 'a' : 'nada'}'; d.auto = false; d.lamp = true; d.alto = ${modo === 'alta'}; d.milha = ${modo === 'milha'}; X.vai(X.qb - 900); d.traffic.cars.forEach((c, i) => { c.s = c.s0 = X.qb - 900 + (i ? 400 + i * 60 : 62); c.way = i ? -1 : 1; c.passa = null; c.off = c.vo = c.skew = c.cede = 0; }); X.roda(0.2); X.hud('cabine'); return [d.nevoa, d.temMilha].join(); }`;
const TEMP = (fora) => `() => { const { d } = X; const c = d.clima; c.nevoa = () => 0; d.nevoa = 0; d.hour = 15; d.lamp = true; d.alto = d.milha = false; c.tempestade = { a: 100, b: 1e6, fim: 1e9 }; const q = c.pocas.filter((p) => !d.road.bridgeAt(p.s)).sort((a, b) => b.k - a.k)[0]; X.vai(q.s - 60, 18); d.rain = d.storm = d.molhado = 1; X.roda(1.4, 18); d.traffic.cars.forEach((c, i) => { c.s = c.s0 = d.rig.s + 34 + i * 38; c.way = i % 2 ? -1 : 1; c.v = 18; c.passa = null; c.off = c.vo = c.skew = c.cede = 0; }); d.truck.glass.wipe = 3; X.roda(1.2, 18); d.veu.cai(d.camera.position, d.rig.tr.yaw + 0.35, 1500); d.veu.passa(0.07); ${fora ? "X.cam(d.rig.s + 4, 6.5, 2.6, d.rig.s + 40, -2, 0.8);" : "X.hud('cabine');"} return JSON.stringify({ s: d.rig.s, poca: q, mm: +d.mm.toFixed(1), boia: d.boia, kmh: d.kmh, storm: d.storm }); }`;
const CENAS = {
  baixa: NEV('baixa'),
  alta: NEV('alta'),
  milha: NEV('milha'),
  temporal: TEMP(false),
  temporal2: TEMP(true),
  mural: () => 0,
  bau: () => { const { d } = X; d.hour = 9; X.vai(X.sin + 1500, 14); X.roda(3, 14); const s = d.rig.s; let k = 0; for (const c of d.traffic.cars) { if (c.car.bau) { c.s = c.s0 = s + 30 + k * 26; c.way = 1; c.marca = X.m = [2, 0][k++]; c.car.paint([0x3a8f43, 0xe0558f][k - 1]); } else { c.s = c.s0 = s + 300 + 30 * k; } c.passa = null; c.off = c.vo = c.skew = c.cede = c.seta = c.lampejo = 0; } X.cam(s + 14, 9, 3, s + 36, -1.9, 1.9); return k; },
  bau2: () => { const { d } = X; const s = d.rig.s; let k = 0; for (const c of d.traffic.cars) if (c.car.bau) { c.s = c.s0 = s + 30 + k * 26; c.way = -1; c.marca = [1, 3][k++]; c.car.paint([0x2f6fc0, 0x5b33a8][k - 1]); } X.cam(s + 20, -8.5, 2.6, s + 42, 1.9, 1.9); return k; },
  outdoor: () => { const { d } = X; const q = X.out.find((o) => o.lado < 0) ?? X.out[0]; X.vai(q.s - 46); X.roda(0.5); X.hud(); return JSON.stringify(X.out); },
  outdoor2: () => { const { d } = X; const q = X.out.find((o) => o.lado > 0) ?? X.out[1]; X.vai(q.s - 60); X.roda(0.5); X.cam(q.s - 24, q.lado * 3, 2.6, q.s, q.lado * 13, 3.6); return JSON.stringify(q); },
  faixa: () => { const { d } = X; const F = d.road.faixas; let s = 700; for (let q = 700; q < d.road.L - 800; q += 10) if (F.tinta(q) === 1 && F.tinta(q + 40) === 1 && !d.road.bridges.some((b) => Math.abs(b.s0 - q) < 200)) { s = q; break; } X.vai(s - 20); X.roda(1); X.cam(s - 8, 0.4, 5.5, s + 45, -0.8, 0); return `tinta ${F.tinta(s)} em ${s}`; },
  placa: () => { const { d } = X; const F = d.road.faixas; let s = 900; for (let q = 900; q < d.road.L - 800; q += 10) if (F.pode(q - 10, 1) && !F.pode(q, 1) && !F.pode(q + 60, -1) && F.pode(q - 60, 1)) { s = q; break; } X.vai(s - 40); X.roda(1); X.cam(s - 26, -2.5, 2.6, s + 14, -4.5, 1.4); return s; },
  transito: () => { const { d } = X; X.vai(1500, 14); X.roda(25, 14); const s = d.rig.s; d.traffic.cars.forEach((c, i) => { c.s = c.s0 = s + 16 + (i >> 1) * 21; c.way = i & 1 ? -1 : 1; c.passa = null; c.cede = 0; c.off = 0; c.vo = c.skew = 0; c.lampejo = 0; c.seta = 0; }); const c = d.traffic.cars[2]; c.passa = { fase: 'indo', t: 1, ate: c.s + 30, de: c.s, vl: 10, mau: false, aperta: 0 }; c.off = 3.2; c.seta = 1; X.cam(s + 2, 9.5, 4.2, s + 46, -1, 0.6); return d.traffic.cars.map((q) => q.len).join(); },
  noite: () => { const { d } = X; d.hour = 22; X.vai(X.qb - 700, 16); d.auto = true; X.roda(6, 16); d.lamp = true; d.alto = true; d.traffic.cars.forEach((c, i) => { c.s = c.s0 = d.rig.s + 50 + i * 40; c.way = i % 3 ? -1 : 1; c.passa = null; c.off = c.vo = c.skew = c.cede = 0; }); X.roda(0.5, 16); X.hud(); return JSON.stringify(d.traffic.cars.slice(0, 5).map((c) => [c.way, c.alto, +c.lampejo.toFixed(1)])); },
  sinistro: () => { const { d } = X; d.hour = 10; d.lamp = d.alto = false; X.vida.pos.clear(); const a = X.vida; const s = X.sin; X.vai(s - 700, 18); X.roda(34, 18, () => { if (d.rig.s > s - 95) d.rig.v = 0; }); X.vai(s - 82, 0); X.roda(20); X.cam(s - 34, 11, 7, s + 6, -2.5, 0.6); return JSON.stringify({ s, eu: d.rig.s, vivos: a.agora, seg: d.traffic.segura, n: d.traffic.cars.length, al: d.alert }); },
  fila: () => { const { d } = X; X.cam(X.sin + 38, -8, 5.2, X.sin + 105, 2.5, 0.4); return d.traffic.cars.filter((c) => c.extra).length; },
  chegada: () => { const { d } = X; d.wait = 0; X.roda(0.4); X.hud(); return JSON.stringify(d.alert); },
  quebrado: () => { const { d } = X; const s = X.qb; X.vai(s - 45, 0, -5); const a = X.vida; for (const _ of a.monta('quebrado', s, 5)) void _; for (let k = 5; a.vivos.at(-1).tipo === 'quebrado' && k < 5; k++) void _; X.roda(2); X.hud(); return JSON.stringify([a.agora, d.pedido, document.querySelector('.ot-go')?.innerText]); },
  guincho: () => { const { d } = X; const g = X.qb; document.querySelector('.ot-go'); d.comunica(); X.roda(95); X.cam(g - 9, 6.5, 2.8, g + 8, -5, 1); return JSON.stringify(X.vida.agora); },
};
// o objeto dos acontecimentos fica guardado na viagem: pega pelo primeiro quadro
await p.evaluate(() => { const X = window.__X; const via = X.d.via; X.vida = via.vida?.(); X.out = via.outdoors?.() ?? []; const l = []; const r = X.d.road; for (let s = 1700; s < r.L - 1200; s += 60) { const v = X.vida; if (v.livre(s, 230, true)) l.push(s); } X.sin = l[Math.floor(l.length / 3)]; X.qb = l[Math.floor((l.length * 3) / 4)]; X.vida.sinistros.length = 0; X.vida.sinistros.push({ s: X.sin, tipo: 'tombo', lado: -1, fechada: false, t0: 0 }); });
for (const n of quais.length ? quais : Object.keys(CENAS).sort((a, b) => ['baixa', 'alta', 'milha', 'temporal', 'temporal2'].indexOf(a) - ['baixa', 'alta', 'milha', 'temporal', 'temporal2'].indexOf(b))) {
  if (n === 'mural') continue;
  const r = await p.evaluate(`(() => { const X = window.__X; return (${CENAS[n].toString()})(); })()`).catch((e) => 'ERRO ' + e.message.slice(0, 500));
  console.log(n, r);
  await p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 92, timeout: 180000 });
}
await b.close();
