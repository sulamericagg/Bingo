// Prova da textura girada: tapetes de blocos naturais (e tábua/tijolo, que não giram) vistos de cima e na altura dos olhos.
//   URL=http://127.0.0.1:5405/ node scripts/dev/mundo-textura.mjs <pasta> <prefixo> [níveis=3] · FPS=1 mede
import { chromium } from '../qa/lib.mjs';
const [out = '.', pre = 'a', tiers = '3'] = process.argv.slice(2);
const base = process.env.URL ?? 'http://127.0.0.1:5405/';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const tier of tiers.split(',')) {
  const page = await (await b.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: process.env.FPS ? 1 : 1.5, hasTouch: true, isMobile: true })).newPage();
  page.on('pageerror', (e) => console.log('ERRO', e.message.slice(0, 300)));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load|net::/.test(m.text()) && console.log('console', m.text().slice(0, 600)));
  await page.goto(`${base}scripts/dev/mundo.html?debug&mode=criativo&tier=${tier}&x=0&z=14&seed=20261110`);
  await page.waitForFunction(() => window.game?.time > 0.5, null, { timeout: 90000 });
  await page.evaluate(() => {
    const g = window.game, B = g.sb.blocks;
    const Y = (window.__Y = Math.ceil(Math.max(...[...Array(40)].map((_, i) => g.world.heightAt(-14 + (i % 8) * 4, -14 + ((i / 8) | 0) * 6)))) + 8);
    ['grama', 'terra', 'areia', 'neve', 'cascalho', 'pedra', 'folhas_carvalho', 'tabuas_carvalho', 'tijolo'].forEach((n, k) => {
      for (let x = 0; x < 4; x++) { for (let z = 0; z < 22; z++) B.setBlock(-18 + k * 4 + x, Y, 10 - z, n); for (let y = 1; y < 5; y++) B.setBlock(-18 + k * 4 + x, Y + y, -12, n); }
    });
  });
  for (const [n, x, up, z, pitch] of [['cima', 0, 13, -1, -1.5], ['olhos', -8, 1, 9, -0.22], ['perto', -4, 1, 2, -0.9]]) {
    await page.evaluate(([x, up, z, pitch]) => { const g = window.game; clearInterval(window.__iv); g.fly?.start?.(g.fp); window.__iv = setInterval(() => { g.sb.dayT = 0.42; g.tYaw = g.yaw = 0; g.tPitch = g.pitch = pitch; g.px = x; g.pz = z; g.py = window.__Y + up; g.vy = 0; }, 15); }, [x, up, z, pitch]);
    await page.waitForTimeout(4000);
    if (process.env.FPS) console.log(`nível ${tier} ${n}`, JSON.stringify(await page.evaluate(async () => { const g = window.game; let k = 0; const o = g.onSample; g.onSample = () => k++; const t = performance.now(); await new Promise((r) => setTimeout(r, 8000)); const ms = (performance.now() - t) / k; g.onSample = o; return { msQuadro: +ms.toFixed(1) }; })));
    else await page.screenshot({ path: `${out}/${pre}-${tier}-${n}.png` });
  }
  await page.close();
}
await b.close();
