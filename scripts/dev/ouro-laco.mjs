// OURO TRUCK do começo ao fim pela tela: lobby → menu → pátio → carrega → estrada → descarrega → recebe.
//   node scripts/dev/ouro-laco.mjs <pasta> [url]    VISTA=915x412 · FRETE=0..5 · CORRE=8 (passos por quadro na estrada)
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir, url = 'http://127.0.0.1:5398/'] = process.argv;
mkdirSync(dir, { recursive: true });
const E = process.env;
const [W, H] = (E.VISTA ?? '915x412').split('x').map(Number);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const bad = [];
try {
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: Number(E.DPR ?? 1), hasTouch: true, isMobile: true, locale: E.LINGUA ?? 'pt-BR' });
  await p.addInitScript((VER) => {
    localStorage.setItem('bo-quality-detect', JSON.stringify({ v: VER, tier: 2, at: Date.now() }));
    addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.ads-dbg,.ob-root,.bo-intro,.gfxc{display:none!important}'; document.head.appendChild(s); });
    window.WebSocket = class extends EventTarget { send() {} close() {} };
  }, JSON.parse(readFileSync('package.json')).version);
  p.on('pageerror', (e) => (bad.push(e.message), console.log('erro', e.message.slice(0, 500))));
  p.on('console', (m) => m.type() === 'error' && !/WebSocket|Failed to load|net::|ERR_/.test(m.text()) && (bad.push(m.text()), console.log('console', m.text().slice(0, 900))));
  const snap = (n) => p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 90 });
  await p.goto(url + '?debug&intro=0');
  await p.waitForTimeout(3000);
  await p.waitForFunction(() => window.__bloop, null, { timeout: 90000 });
  await p.evaluate(() => { document.querySelectorAll('.ob-root').forEach((e) => e.remove()); void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === 'ouro')); });
  await p.waitForFunction(() => window.__ouro, null, { timeout: 60000 });
  await p.waitForTimeout(1500);
  await snap('1-menu');
  await p.evaluate(() => document.querySelector('.ot-root .sm-play').click());
  await p.waitForFunction(() => window.__ouro.stage === 'patio', null, { timeout: 240000 });
  await p.waitForTimeout(6000);
  await snap('2-patio');
  await p.evaluate(async (i) => { [...document.querySelectorAll('.oe-row:not(.auc)')].filter((e) => !/\d\/6/.test(e.textContent))[i].querySelector('.oe-take').click(); await new Promise((r) => setTimeout(r, 700)); document.querySelector('.oe-go').click(); }, Number(E.FRETE ?? 0));
  await p.waitForFunction(() => window.__ouro.stage === 'carga', null, { timeout: 240000 });
  await p.waitForFunction(() => window.__ouro.drive.load > 0.5, null, { timeout: 120000 });
  await snap('3-carga');
  await p.waitForFunction(() => window.__ouro.stage === 'dirigir', null, { timeout: 120000 });
  const money0 = await p.evaluate(() => window.__ouro.sv.money);
  // motorista de teste: usa os pedais do HUD, respeita o limite e freia na doca
  await p.evaluate((n) => {
    const o = window.__ouro;
    o.speedup = n;
    window.__max = 0;
    const h = o.hud.held;
    window.__drv = setInterval(() => {
      if (o.stage !== 'dirigir') return;
      const d = o.drive, room = d.road.L + 5 - d.rig.s, gap = Math.min(999, ...d.traffic.cars.filter((c) => c.way > 0 && c.s > d.rig.s).map((c) => c.s - d.rig.s - 14)), want = Math.min(d.limit / 3.6, Math.sqrt(Math.max(0, room) * 2 * 1.1), Math.max(0, gap) * 0.45);
      h.gas = d.rig.v < want - 0.5 && room > 2;
      h.brake = d.rig.v > want + 1 || room < 2;
      if (h.brake && d.rig.v < 0.4) h.brake = false;
      window.__max = Math.max(window.__max, d.kmh);
    }, 15);
  }, Number(E.CORRE ?? 6));
  const at = async (k, view, name, js) => {
    await p.waitForFunction((k) => { const d = window.__ouro.drive; return d.rig.s > d.road.L * k || window.__ouro.stage !== 'dirigir'; }, k, { timeout: 500000 });
    await p.evaluate(([v, js]) => { const o = window.__ouro; o.speedup = 1; o.drive.view = v; o.drive.pose(1, true); if (js) new Function('o', js)(o); }, [view, js]);
    await p.waitForTimeout(2500);
    await snap(name);
    console.log(name, JSON.stringify(await p.evaluate((n) => { const o = window.__ouro, d = o.drive; o.speedup = n; return { s: Math.round(d.rig.s), L: d.road.L, kmh: Math.round(d.kmh), lat: +d.rig.lat.toFixed(2), marcha: d.engine.gear, dano: Math.round(d.rig.dmg), chuva: +d.rain.toFixed(2), sec: Math.round(o.sec), calls: d.renderer.info.render.calls, tris: d.renderer.info.render.triangles }; }, Number(E.CORRE ?? 6))));
  };
  await at(0.02, 'fora', '4-saida');
  await at(0.09, 'cabine', '5-cabine');
  await at(0.35, 'fora', '6-estrada');
  await at(0.6, 'cabine', '7-cabine2');
  await at(0.75, 'longe', '8-longe');
  await p.waitForFunction(() => window.__ouro.arrived || window.__ouro.stage !== 'dirigir', null, { timeout: 900000 });
  await p.evaluate(() => { const o = window.__ouro; o.speedup = 1; o.drive.view = 'fora'; o.drive.pose(1, true); });
  await p.waitForTimeout(2500);
  await snap('9-chegada');
  await p.evaluate(() => { clearInterval(window.__drv); document.querySelector('.ot-go').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 5, isPrimary: true })); window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 5 })); });
  await p.waitForFunction(() => window.__ouro.stage === 'conta', null, { timeout: 120000 });
  await p.waitForTimeout(800);
  await snap('10-conta');
  console.log('dinheiro', money0, '→', await p.evaluate(() => window.__ouro.sv.money), 'máx', await p.evaluate(() => Math.round(window.__max)), 'km/h');
  await p.evaluate(() => document.querySelector('[data-ok]').click());
  await p.waitForFunction(() => window.__ouro.stage === 'patio', null, { timeout: 240000 });
  await p.waitForTimeout(3000);
  await snap('11-patio');
  console.log(bad.length ? `ERROS: ${bad.length}` : 'LAÇO OK, sem erros');
} finally {
  await b.close();
}
