// Loja cheia do Bloop Pink / Mercadinho: prints e medição (triângulos, draw calls).
// Uso: node scripts/dev/pink-loja.mjs <saida.png|-> <cenas,separadas> [tier 0..3] [cols]
// SOLO=<pasta> grava cada cena num arquivo próprio, em tamanho cheio (é assim que se revisa).
// cenas: ver CENAS (loja, mercado, …). Precisa de `npx vite --port 5414` no ar (PINK_URL troca).
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , out = '-', want = 'loja,mercado', tier = '3', cols = '2'] = process.argv;
const BASE = process.env.PINK_URL || 'http://127.0.0.1:5414/scripts/dev/pink.html';
const W = +(process.env.W || 960), H = +(process.env.H || 540);
const HUD = !!process.env.HUD;

/** montagem de uma loja cheia no salão 10×12 (op 4) */
export const FULL = {
  shop: [
    ...[-2.6, -3.9, -5.2, -6.5, -7.8, -9.1].flatMap((z) => [['shelfLux', -4.72, z, 1], ['shelf', 4.72, z, 3]]),
    ['gondola', -1.9, -5, 1], ['gondola', -1.9, -7.4, 1], ['gondola', 1.9, -5, 1], ['gondola', 1.9, -7.4, 1],
    ['tableRound', -2.5, -2.3, 0], ['table', 2.4, -2.6, 0], ['testPerfume', 0, -4.4, 0], ['testMakeup', -1.6, -11.5, 0], ['testNails', 0.4, -11.3, 0], ['checkout2', 2.9, -10.4, 2], ['plant', -4.4, -0.8, 0], ['flowers', 4.4, -0.8, 0],
  ],
  grocery: [
    ...[-2.6, -3.9, -5.2].map((z) => ['fridge', 4.6, z, 3]), ['shelf', 4.72, -6.6, 3], ['shelf', 4.72, -7.9, 3],
    ...[-5.2, -6.5, -7.8, -9.1].map((z) => ['shelf', -4.72, z, 1]),
    ['crate', -4.4, -1.9, 1], ['crate', -4.4, -3.5, 1], ['crate', -2.0, -2.2, 0], ['freezer', 0.2, -5, 1], ['freezer', 0.2, -7, 1],
    ['gondola', -2.3, -6, 1], ['gondola', -2.3, -8.2, 1], ['gondola', 2.5, -6, 1], ['butcher', -2.6, -11.3, 0], ['butcher', -0.6, -11.3, 0], ['checkout2', 2.2, -2.2, 2],
  ],
};
const eye = (x, z, yaw, pitch = -0.08) => ({ x, z, yaw, pitch });
const CENAS = {
  loja: { m: 'shop', cam: eye(0.2, -0.9, 0.12) },
  loja2: { m: 'shop', cam: eye(3.2, -8.6, 0.9, -0.05) },
  mercado: { m: 'grocery', cam: eye(0.4, -0.9, 0.15) },
  mercado2: { m: 'grocery', cam: eye(3.2, -4.2, -1.2, -0.05) },
  acougue: { m: 'grocery', cam: eye(-1.2, -9.4, 0.1, -0.2) },
  horti: { m: 'grocery', cam: eye(-2.7, -0.75, 0.75, -0.35) },
  fachada: { m: 'shop', cam: eye(1.6, 7.4, 0.15, 0.12) },
  fachadaG: { m: 'grocery', cam: eye(1.6, 7.4, 0.15, 0.12) },
  freezer: { m: 'grocery', cam: eye(1.5, -5.2, 1.1, -0.5) },
  caixa: { m: 'grocery', cam: eye(0.9, -0.9, -0.75, -0.35) },
  fundos: { m: 'grocery', cam: eye(3.4, -9.8, 0.75, -0.12) },
  rua: { m: 'shop', cam: eye(-4, 6.5, 0.95, 0.06) },
  rua2: { m: 'shop', cam: eye(3, 2.2, -2.3, 0.08) },
  banco: { m: 'shop', cam: eye(1.5, 6.4, 3.0, 0.1) },
  beco: { m: 'shop', cam: eye(2, -19, 2.7, 0) },
  predio: { m: 'shop', cam: eye(8.4, 6.6, -0.45, 0.1) },
  perf: { m: 'shop', cam: eye(-0.55, -3.0, -0.38, -0.3) },
  unha: { m: 'shop', cam: eye(0.75, -9.9, 0.2, -0.42) },
  maqui: { m: 'shop', cam: eye(-1.7, -10.2, -0.05, -0.18) },
  carro: { m: 'shop', cam: eye(-15.6, 7.4, -2.25, -0.12) },
  carroT: { m: 'shop', cam: eye(9.6, 8.2, -2.35, -0.12) },
  ruaE: { m: 'shop', cam: eye(-1.5, 6.6, 1.5, 0.05) },
  ruaD: { m: 'shop', cam: eye(1.5, 9.2, -1.62, 0.05) },
  praca: { m: 'shop', cam: eye(-14.6, 7.6, 1.57, 0.06) },
  avenida: { m: 'shop', cam: eye(14.6, 7.8, -1.57, 0.06) },
  provador: { m: 'shop', cam: eye(0, -3.1, 0, -0.32) },
};
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ims = [];
try {
  let page = null, cur = '';
  for (const id of want.split(',')) {
    const c = CENAS[id];
    if (!c) { console.log('cena?', id); continue; }
    if (cur !== c.m) {
      await page?.close();
      page = await b.newPage({ viewport: { width: W, height: H } });
      await page.routeWebSocket(/./, () => {}); // sem recarregar quando um arquivo muda no meio
      page.on('pageerror', (e) => console.log('ERRO', e.message.slice(0, 300)));
      page.on('console', (m) => m.type() === 'error' && !/404|Failed to load/.test(m.text()) && console.log('console', m.text().slice(0, 300)));
      await page.goto(`${BASE}?debug&intro=0&pktier=${tier}`);
      await page.waitForFunction(() => window.__pinkGame, null, { timeout: 90000 });
      await page.evaluate((m) => window.__pinkGame.start(m, 0, true), c.m);
      await page.waitForFunction(() => window.__pink, null, { timeout: 60000 });
      await page.evaluate((list) => {
        const p = window.__pink;
        p.s.lvl = 40; p.s.tut = 9; p.s.money = 9999;
        p.s.lic = ['face', 'skin', 'hair', 'supl', 'acc', 'gift', 'dairy', 'bakery', 'meat', 'clean', 'frozen'];
        for (const t of [...p.shop.trashL]) p.shop.e.removeLoose(t); p.shop.trashL.length = 0;
        for (const d of [...p.shop.e.dirt]) p.shop.e.cleanAt(d.x, d.z, 9);
        p.renov({ walls: true, window: true, door: true, floor: 'tile', sign: 'box', light: 2, sz: 4, op: 4, hits: 0 });
        for (let i = 0; i < 90; i++) p.shop.store.pele.update(0.1);
        for (const [k, x, z, r] of list) p.place(k, x, z, r);
        (p.fillGood ?? p.fill)();
        p.hour(11);
        p.sim(0.5);
        window.__pink.shop.e.paused = true;
      }, FULL[c.m]);
      cur = c.m;
    }
    const st = await page.evaluate(({ x, z, yaw, pitch, hud }) => {
      const p = window.__pink, e = p.shop.e;
      p.tp(x, z, yaw, pitch);
      e.fpc.apply(e.camera, 0.016, e.fp, e.col);
      p.shop.store.update(0.5, 1, false, 0);
      p.shop.skyAt(p.shop.hour);
      e.env.setTime(p.shop.hour, 0); e.env.setWeather({}, 0);
      p.shop.rebuildField(); p.shop.lookRooms(); p.shop.field.update(e.camera);
      e.draw(0); e.draw(0);
      const i = e.env.stats();
      if (!hud) document.querySelectorAll('.pk-hud,.tc-root,.joy').forEach((n) => (n.style.display = 'none'));
      return { calls: i.calls, tris: i.triangles, ms: i.passes };
    }, { ...c.cam, hud: HUD });
    console.log(`${id} tier ${tier}: ${(st.tris / 1000).toFixed(1)}k triângulos · ${st.calls} draw calls`);
    if (out !== '-') {
      const url = await page.evaluate(() => { const e = window.__pink.shop.e; e.draw(0); return e.cv.toDataURL('image/jpeg', 0.9); });
      const one = HUD ? 'data:image/png;base64,' + (await page.screenshot()).toString('base64') : url;
      if (process.env.SOLO) writeFileSync(`${process.env.SOLO}/${id}-q${tier}.${HUD ? 'png' : 'jpg'}`, Buffer.from(one.split(',')[1], 'base64'));
      ims.push([`${id} · q${tier} · ${(st.tris / 1000).toFixed(0)}k tri · ${st.calls} calls`, one]);
    }
  }
  if (out !== '-') {
    const q = await b.newPage({ viewport: { width: Math.min(1920, W * +cols), height: 400 } });
    await q.setContent(`<style>body{margin:0;background:#111;display:grid;grid-template-columns:repeat(${cols},1fr);font:600 16px sans-serif;color:#fff}div{position:relative}img{width:100%;display:block}b{position:absolute;left:8px;top:6px;text-shadow:0 1px 3px #000}</style>` + ims.map(([n, u]) => `<div><img src="${u}"><b>${n}</b></div>`).join(''));
    await q.waitForTimeout(300);
    await q.screenshot({ path: out, fullPage: true });
  }
} finally { await b.close(); }
