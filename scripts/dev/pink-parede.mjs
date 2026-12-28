// Prova da máscara contínua (src/3d/surface) no Bloop Pink: 6 quadros limpando a parede através do canto
// e da emenda entre peças, mais prints a 1 m do canto, da fachada (sujo ao lado de limpo) e do chão.
// Uso: node scripts/dev/pink-parede.mjs <pasta> [tier] [shop|grocery]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir, tier = '3', modo = 'shop'] = process.argv;
mkdirSync(dir, { recursive: true });
const BASE = process.env.PINK_URL || 'http://127.0.0.1:5414/scripts/dev/pink.html';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await page.routeWebSocket(/./, () => {}); // sem recarregar quando um arquivo muda no meio
  page.on('pageerror', (e) => console.log('ERRO', e.message.slice(0, 400)));
  page.on('console', (m) => m.type() === 'error' && !/404|Failed to load/.test(m.text()) && console.log('console', m.text().slice(0, 900)));
  await page.goto(`${BASE}?debug&intro=0&pktier=${tier}`);
  await page.waitForFunction(() => window.__pinkGame, null, { timeout: 90000 });
  await page.evaluate((m) => window.__pinkGame.start(m, 0, true), modo);
  await page.waitForFunction(() => window.__pink, null, { timeout: 60000 });
  await page.evaluate(() => {
    const p = window.__pink, e = p.shop.e;
    p.s.lvl = 40; p.s.tut = 9;
    for (const t of [...p.shop.trashL]) e.removeLoose(t);
    p.shop.trashL.length = 0;
    p.renov({ walls: false, window: true, door: true, floor: 'tile', sign: 'simple', light: 2, sz: 4, op: 4, hits: 0 });
    p.hour(11); p.sim(0.3); e.paused = true;
    document.querySelectorAll('.pk-hud,.tc-root,.joy').forEach((n) => (n.style.display = 'none'));
    window.__shot = (x, z, yaw, pitch) => {
      p.tp(x, z, yaw, pitch); e.fpc.apply(e.camera, 0.016, e.fp, e.col);
      p.shop.store.update(0.5, 1, false, 0); p.shop.skyAt(p.shop.hour); e.env.setTime(p.shop.hour, 0); e.env.setWeather({}, 0);
      p.shop.store.pele.mask.flush(); e.draw(0); e.draw(0);
      return e.cv.toDataURL('image/jpeg', 0.92);
    };
  });
  const shot = async (n, ...c) => { writeFileSync(`${dir}/${n}.jpg`, Buffer.from((await page.evaluate((a) => window.__shot(...a), c)).split(',')[1], 'base64')); };
  const V3 = 'const V = window.__pink.shop.e.camera.position.constructor;';
  /** passa a mão por uma linha de pontos [x,y,z] */
  const wipe = (pts, secs = 0.16) => page.evaluate(({ pts, secs, V3 }) => {
    const V = new Function(V3 + 'return V')();
    const P = window.__pink.shop.store.pele;
    let n = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = new V(...pts[i]), c = new V(...pts[i + 1]);
      const k = Math.max(2, Math.ceil(a.distanceTo(c) / 0.1));
      for (let j = 0; j < k; j++) { n += P.scrub(a.clone().lerp(c, j / k), null, secs); P.update(secs * 0.35); }
    }
    return n;
  }, { pts, secs, V3 });
  const cam = [-2.5, -9.5, 0.79, 0.02];
  const X = -4.98, Z = -11.99;
  await shot('p1', ...cam);
  await wipe([[X, 1.9, -10.6], [X, 2.0, -11.3], [X, 1.9, Z], [-4.3, 2.0, Z]]);
  await shot('p2', ...cam);
  await wipe([[-3.6, 1.7, Z], [-4.4, 1.45, Z], [X, 1.5, Z], [X, 1.4, -11.0], [X, 1.45, -10.4]]);
  await shot('p3', ...cam);
  await wipe([[X, 1.0, -10.3], [X, 0.95, -11.4], [X, 1, Z], [-4.2, 1, Z], [-3.4, 1.05, Z], [-3.3, 0.5, Z], [-4.3, 0.5, Z], [X, 0.5, Z], [X, 0.5, -10.4]]);
  await shot('p4', ...cam);
  await shot('canto1m', -4.2, -11.2, 0.79, -0.05);
  await page.evaluate(() => { const P = window.__pink.shop.store.pele; for (let i = 0; i < 60; i++) P.update(0.2); });
  await shot('seco', ...cam);
  await page.evaluate(() => { const p = window.__pink; p.tp(-2.5, -9.5, 0.79, 0); p.shop.store.waveFrom.set(-3, 1.4, -10); p.shop.e.paused = true; p.renov({ walls: true, paint: 'blush' }); for (let i = 0; i < 9; i++) p.shop.store.pele.update(0.05); });
  await shot('p5', ...cam);
  await page.evaluate(() => { const P = window.__pink.shop.store.pele; for (let i = 0; i < 60; i++) P.update(0.1); window.__pink.shop.e.paused = false; });
  await shot('p6', ...cam);
  await shot('fachada', 4.6, 6.2, 0.05, 0.12);
  await shot('fachada1m', 5.4, 1.5, 0.1, 0.1);
  await page.evaluate(() => { const e = window.__pink.shop.e; e.addDirt(1.2, -4, 'dirt', 1); e.addDirt(2.1, -4.3, 'mud', 1); e.addDirt(0.3, -4.6, 'spill', 1); });
  await page.evaluate(() => { const p = window.__pink; p.renov({ paint: 'mint' }); });
  await page.evaluate(() => { const P = window.__pink.shop.store.pele; for (let i = 0; i < 24; i++) P.update(0.05); });
  await shot('tinta', ...cam);
  await shot('chao1', 1.2, -2.4, 0, -0.75);
  await page.evaluate(() => { const e = window.__pink.shop.e; for (let i = 0; i < 5; i++) e.cleanAt(1.0 + i * 0.12, -3.9, 0.12); });
  await shot('chao2', 1.2, -2.4, 0, -0.75);
  const q = await b.newPage({ viewport: { width: 1920, height: 720 } });
  const { readFileSync } = await import('node:fs');
  await q.setContent('<style>body{margin:0;background:#111;display:grid;grid-template-columns:repeat(3,1fr)}img{width:100%;display:block}</style>' + ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].map((n) => `<img src="data:image/jpeg;base64,${readFileSync(`${dir}/${n}.jpg`).toString('base64')}">`).join(''));
  await q.waitForTimeout(300);
  await q.screenshot({ path: `${dir}/seis.png`, fullPage: true });
} finally { await b.close(); }
