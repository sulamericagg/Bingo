// OURO TRUCK: batidas. Carro na contramão, lateral e prédio: lataria amassa, carro sai da pista, dano pesado chama o guincho.
//   node scripts/dev/ouro-batida.mjs <pasta> [url]
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir, url = 'http://127.0.0.1:5398/'] = process.argv;
mkdirSync(dir, { recursive: true });
const [W, H] = (process.env.VISTA ?? '915x412').split('x').map(Number);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let nok = 0;
const ok = (n, v, d = '') => { if (!v) nok++; console.log(`${v ? '✓' : '✗'} ${n}${d ? ' — ' + d : ''}`); };
try {
  const p = await b.newPage({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true, locale: 'pt-BR' });
  await p.addInitScript((VER) => {
    localStorage.setItem('bo-quality-detect', JSON.stringify({ v: VER, tier: 2, at: Date.now() }));
    addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.ads-dbg,.ob-root,.bo-intro,.gfxc{display:none!important}'; document.head.appendChild(s); });
    window.WebSocket = class extends EventTarget { send() {} close() {} };
  }, JSON.parse(readFileSync('package.json')).version);
  p.on('pageerror', (e) => (nok++, console.log('erro', e.message.slice(0, 300))));
  await p.goto(url + '?debug&intro=0');
  await p.waitForFunction(() => window.__bloop, null, { timeout: 90000 });
  await p.evaluate(() => { document.querySelectorAll('.ob-root').forEach((e) => e.remove()); void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === 'ouro')); });
  await p.waitForFunction(() => window.__ouro && document.querySelector('.ot-root .sm-play'), null, { timeout: 60000 });
  await p.evaluate(() => document.querySelector('.ot-root .sm-play').click());
  await p.waitForFunction(() => window.__ouro.stage === 'patio' && document.querySelector('.ot-take'), null, { timeout: 200000 });
  await p.evaluate(() => { document.querySelectorAll('.ot-job')[0].click(); document.querySelector('.ot-take').click(); });
  await p.waitForFunction(() => ['carga', 'dirigir'].includes(window.__ouro.stage), null, { timeout: 200000 });
  await p.waitForTimeout(900);
  await p.evaluate(() => {
    const o = window.__ouro; o.hold = true;
    window.__run = (n, f) => { for (let i = 0; i < n; i++) { if (f?.()) return i; o.step(1 / 60); if (i % 3 === 0) o.drive.pose(1 / 20); } return n; };
    window.__shot = (view, yaw = 0) => { o.drive.view = view; for (let i = 0; i < 4; i++) (o.drive.land.stream(o.drive.rig.s, o.drive.rig.tr.x, o.drive.rig.tr.z), (o.drive.look.yaw = yaw), (o.drive.look.t = 0), o.drive.pose(0.001, true)); o.paint(0.001); };
    // câmera de perto, fora do jogo: ângulo e distância em volta de um objeto
    window.__near = (q, a, r, h) => { window.__shot('fora', 0); const d = o.drive, P = q.position, y = q.rotation.y + a; d.camera.position.set(P.x + Math.sin(y) * r, P.y + h, P.z + Math.cos(y) * r); d.camera.lookAt(P.x + Math.sin(q.rotation.y) * (q === d.truck.root ? 4 : 0), P.y + 1.3, P.z + Math.cos(q.rotation.y) * (q === d.truck.root ? 4 : 0)); d.camera.updateMatrixWorld(true); d.render(o.wrap.clientWidth, o.wrap.clientHeight, 0.001); };
    window.__run(600, () => o.stage === 'dirigir');
  });
  const T = (f, a) => p.evaluate(f, a);
  const shot = async (n, v, y) => { await T(([v, y]) => window.__shot(v, y), [v, y]); await p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 92 }); };
  // de frente com um carro da mão contrária, a uns 50 km/h
  const r1 = await T(() => { const o = window.__ouro, d = o.drive, g = d.rig; g.placeAt(900, 1.9); d.feel.snap(); g.v = 14; const c = d.traffic.cars.find((q) => q.way < 0 && q.len < 6); d.traffic.cars.forEach((q) => q !== c && (q.s = 5000 + q.s)); c.s = c.s0 = 960; c.v = 12; const n = window.__run(240, () => g.dmg > 0); window.__run(20); return { n, dmg: +g.dmg.toFixed(1), hurt: c.hurt, v: +g.v.toFixed(1) }; });
  ok('de frente: dano e carro fora de combate', r1.dmg > 8 && r1.hurt, JSON.stringify(r1));
  await shot('1-frente', 'fora', Math.PI * 0.8);
  await T(() => window.__near(window.__ouro.drive.truck.root, 0.45, 11, 2.2)); await p.screenshot({ path: `${dir}/1b-caminhao.jpg`, type: 'jpeg', quality: 92 });
  await T(() => window.__run(150));
  await T(() => window.__near(window.__ouro.drive.traffic.cars.find((q) => q.hurt).car.root, 0.5, 6, 1.9)); await p.screenshot({ path: `${dir}/2b-carro.jpg`, type: 'jpeg', quality: 92 });
  const c1 = await T(() => { const o = window.__ouro; const c = o.drive.traffic.cars.find((q) => q.hurt); return { off: +c.off.toFixed(1), giro: +c.skew.toFixed(2), v: +c.v.toFixed(2) }; });
  ok('o carro vai parar fora da faixa', Math.abs(c1.off) > 1.8 && Math.abs(c1.v) < 1, JSON.stringify(c1));
  await shot('2-carro', 'fora', Math.PI * 0.35);
  // prédio: bate de frente no fundo do galpão da saída
  const r2 = await T(() => { const o = window.__ouro, d = o.drive, g = d.rig; const st = d.road.stops.find((q) => q.kind === 'station'); g.placeAt(st.s - 40, -(5.6 + 14.5)); d.feel.snap(); g.v = 20; const s0 = g.s; window.__run(300, () => d.broken); const at = g.s - s0; window.__run(60); return { andou: +at.toFixed(1), depois: +(g.s - s0).toFixed(1), dmg: +g.dmg.toFixed(0), quebrou: d.broken, v: +g.v.toFixed(2) }; });
  ok('ilha do posto é sólida e a batida forte quebra o caminhão', r2.quebrou && r2.depois < 40, JSON.stringify(r2));
  await shot('3-posto', 'fora', Math.PI * 0.75);
  await T(() => window.__run(200));
  await p.waitForTimeout(300);
  ok('aparece o guincho', await T(() => !!document.querySelector('[data-tow]')));
  await T(() => { const o = window.__ouro; for (let i = 0; i < 60; i++) o.drive.wreck.step(1 / 20, 0); o.paint(0.001); });
  await p.screenshot({ path: `${dir}/4-guincho.jpg`, type: 'jpeg', quality: 92 });
  const m = await T(() => { const o = window.__ouro, m = o.sv.money; document.querySelector('[data-tow]').click(); return m; });
  await p.waitForTimeout(1700);
  const r3 = await T((m) => { const o = window.__ouro; window.__run(5); return { pagou: m - o.sv.money, dmg: o.drive.rig.dmg, lat: +o.drive.rig.lat.toFixed(1), quebrado: o.drive.broken, stage: o.stage }; }, m);
  ok('guincho cobra, conserta o motor e devolve à pista', r3.pagou > 0 && !r3.quebrado && Math.abs(r3.lat + 1.9) < 0.2 && r3.stage === 'dirigir', JSON.stringify(r3));
  await T(() => window.__near(window.__ouro.drive.truck.root, 0.45, 9.5, 2.2)); await p.screenshot({ path: `${dir}/5-caminhao.jpg`, type: 'jpeg', quality: 92 });
  await T(() => { window.__shot('cabine'); const d = window.__ouro.drive; d.truck.nav.draw(9, d.map); window.__ouro.paint(0.001); }); await p.screenshot({ path: `${dir}/6-cabine.jpg`, type: 'jpeg', quality: 92 });
  console.log(nok ? `FALHOU ${nok}` : 'BATIDA OK');
} finally {
  await b.close();
}
