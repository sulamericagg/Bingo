// Fotos do Mundo sempre nas MESMAS posições (antes × depois) e medida de quadros.
//   URL=http://127.0.0.1:5405/ node scripts/dev/mundo-fotos.mjs <pasta> <prefixo> [nível=3] [cenas,...]
//   FPS=1 … mede quadros por segundo (10 s por cena) em vez de fotografar; rode com SO=1 pesado.sh
import { chromium } from '../qa/lib.mjs';
const [out = '.', pre = 'a', tier = '3', only] = process.argv.slice(2);
const base = process.env.URL ?? 'http://127.0.0.1:5405/';
// nome: [hora 0..1, yaw, pitch, altura extra, onde]
const S = {
  bosque: [0.42, 0.5, -0.12, 0, 'inicio'], // foto 1ba6d137: campo com árvores, olho na altura do jogador
  chao: [0.42, 0.5, -1.15, 0, 'inicio'], // foto d8834eff: olhando para o chão
  ceu: [0.42, 2.4, 0.45, 0, 'inicio'],
  alto: [0.42, 0.5, -0.35, 26, 'inicio'],
  lago: [0.42, 0, -0.16, 0, 'agua'],
  lagotarde: [0.735, 0, -0.08, 0, 'agua'],
  tarde: [0.735, 1.57, 0.05, 0, 'inicio'],
  noite: [0.95, 0.5, 0.1, 0, 'inicio'],
  fundo: [0.42, 0, -0.1, -2.2, 'dentro'],
};
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: process.env.FPS ? 1 : 1.5, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('ERRO', e.message.slice(0, 300)));
page.on('console', (m) => m.type() === 'error' && !/Failed to load|net::/.test(m.text()) && console.log('console', m.text().slice(0, 400)));
await page.goto(`${base}scripts/dev/mundo.html?debug&mode=criativo&tier=${tier}&x=0&z=14&seed=20261110`);
await page.waitForFunction(() => window.game?.time > 0.5, null, { timeout: 90000 });
await page.evaluate(() => {
  const g = window.game, gen = g.world.gen;
  // margem: primeira água larga em volta do começo, olhando da praia para o meio dela
  let best = null;
  for (let r = 40; r < 1500 && !best; r += 12) for (let a = 0; a < 40 && !best; a++) {
    const x = Math.cos((a / 40) * 6.283) * r, z = 14 + Math.sin((a / 40) * 6.283) * r;
    if (gen.height(x, z) > -3) continue;
    let ok = true;
    for (let k = 0; k < 8 && ok; k++) ok = gen.height(x + Math.cos(k * 0.785) * 14, z + Math.sin(k * 0.785) * 14) < -1;
    if (!ok) continue;
    for (let k = 0; k < 16 && !best; k++) for (let d = 14; d < 70; d++) {
      const px = x + Math.cos(k * 0.3927) * d, pz = z + Math.sin(k * 0.3927) * d;
      const h = gen.height(px, pz);
      if (h > 1.2 && h < 3) { best = { px, pz, x, z }; break; }
      if (h > 3) break;
    }
  }
  window.__w = best;
});
console.log('água', JSON.stringify(await page.evaluate(() => window.__w)));
for (const [n, [day, yaw, pitch, up, where]] of Object.entries(S)) {
  if (only && !only.split(',').includes(n)) continue;
  await page.evaluate(([day, yaw, pitch, up, where]) => {
    const g = window.game, w = window.__w;
    clearInterval(window.__iv);
    let x = 0, z = 14, y0 = yaw;
    if (where === 'agua') { x = w.px; z = w.pz; y0 = Math.atan2(-(w.x - w.px), -(w.z - w.pz)); }
    if (where === 'dentro') { x = w.x; z = w.z; y0 = Math.atan2(-(w.px - w.x), -(w.pz - w.z)); }
    g.teleport(x, z);
    const y = where === 'dentro' ? up - 1.6 + 1.4 : g.world.heightAt(x, z) + up;
    if (up > 0) g.fly?.start?.(g.fp);
    window.__iv = setInterval(() => { g.sb.dayT = day; g.tYaw = g.yaw = y0; g.tPitch = pitch; g.px = x; g.pz = z; if (up) { g.py = y; g.vy = 0; } }, 15);
    g.sb.dayT = day;
  }, [day, yaw, pitch, up, where]);
  const t0 = Date.now();
  await page.waitForTimeout(2500);
  // espera o terreno em volta terminar de montar
  await page.waitForFunction(() => { const g = window.game; const q = g.sb.blocks; const s = JSON.stringify([g.world.cub.stats.chunks, q.stats?.pending ?? 0]); const same = s === window.__s; window.__s = s; window.__k = same ? (window.__k ?? 0) + 1 : 0; return window.__k > 5; }, null, { timeout: 60000, polling: 500 }).catch(() => {});
  if (process.env.FPS) {
    const r = await page.evaluate(async () => {
      const g = window.game; let n = 0, w = 0; const o = g.onSample; g.onSample = (a, b) => { n++; w += b; };
      const t = performance.now(); await new Promise((r) => setTimeout(r, 10000)); const el = performance.now() - t; g.onSample = o;
      const s = g.atmos?.env?.stats?.(); const i = g.renderer.info.render;
      return { fps: +((n * 1000) / el).toFixed(1), cpu: +(w / n).toFixed(1), calls: s?.calls ?? i.calls, tri: s?.triangles ?? i.triangles, passes: s?.passes ?? 1, tex: g.renderer.info.memory.textures };
    });
    console.log(`nível ${tier} ${n}:`, JSON.stringify(r));
  } else {
    await page.screenshot({ path: `${out}/${pre}-${tier}-${n}.png` });
    console.log(n, Date.now() - t0, 'ms');
  }
}
await b.close();
