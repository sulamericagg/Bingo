// Prova do chão suave: cava, empilha e tapa com o chão em volta; confere vão, altura e retorno ao natural.
//   URL=http://127.0.0.1:5405/ node scripts/dev/mundo-cavar.mjs <pasta> [nível=3]
import { chromium } from '../qa/lib.mjs';
const [out = '.', tier = '3'] = process.argv.slice(2);
const base = process.env.URL ?? 'http://127.0.0.1:5405/';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await b.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true })).newPage();
page.on('pageerror', (e) => console.log('ERRO', e.message.slice(0, 300)));
await page.goto(`${base}scripts/dev/mundo.html?debug&mode=criativo&tier=${tier}&x=0&z=14&seed=20261110`);
await page.waitForFunction(() => window.game?.time > 0.5, null, { timeout: 90000 });
const look = (pitch) => page.evaluate((p) => { const g = window.game; clearInterval(window.__iv); window.__iv = setInterval(() => { g.sb.dayT = 0.42; g.tYaw = g.yaw = 0; g.tPitch = g.pitch = p; g.px = 0.5; g.pz = 14.5; }, 15); }, pitch);
const shot = async (n) => { await page.waitForTimeout(2500); await page.screenshot({ path: `${out}/cavar-${tier}-${n}.png` }); };
await look(-0.55);
const r = await page.evaluate(() => {
  const g = window.game, c = g.world.cub, B = g.sb.blocks; const o = {};
  const S = (x, z) => c.genTop(x, z);
  // buraco 1×1, vala 2×4 de 3 m, torre de 3 e degrau solto
  B.setBlock(-2, S(-2, 11) - 1, 11, 0);
  for (let z = 7; z < 11; z++) for (let x = 0; x < 2; x++) for (let k = 1; k <= 3; k++) B.setBlock(x, S(x, z) - k, z, 0);
  for (let k = 0; k < 3; k++) B.setBlock(3, S(3, 10) + k, 10, 'tijolo');
  B.setBlock(-4, S(-4, 10), 10, 'pedra');
  o.furo = [c.natural(-2, 11), c.ground(-1.5, 11.5) - S(-2, 11)];
  o.torre = c.ground(3.5, 10.5) - S(3, 10);
  // continuidade: nenhuma célula natural vizinha mais baixa que o topo do seu próprio bloco junto ao buraco
  let gap = 0;
  for (let z = 5; z < 14; z++) for (let x = -6; x < 6; x++) if (c.natural(x, z)) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!c.natural(x + dx, z + dz)) for (const t of [0, 1]) { const vx = dx ? x + (dx > 0 ? 1 : 0) : x + t, vz = dz ? z + (dz > 0 ? 1 : 0) : z + t; gap = Math.min(gap, c.groundV(vx, vz) - S(x, z)); }
  o.vao = gap;
  return o;
});
console.log(JSON.stringify(r));
await shot('aberto');
await look(-1.0);
await shot('perto');
// anda por cima de tudo sem cair do mundo: percorre em linha e mede salto de altura do chão natural
console.log(JSON.stringify(await page.evaluate(() => {
  const w = window.game.world, c = w.cub; let mx = 0, n = 0, bad = 0;
  for (let a = 0; a < 40; a++) { let x = 0, z = 14, last = w.heightAt(x, z); for (let d = 0; d < 60; d += 0.1) { x += Math.cos(a / 40 * 6.283) * 0.1; z += Math.sin(a / 40 * 6.283) * 0.1; const h = w.heightAt(x, z); if (c.natural(x, z) && !c.nearMod(Math.floor(x), Math.floor(z))) { n++; mx = Math.max(mx, Math.abs(h - last)); if (Math.abs(w.floorAt(x, h + 1.1, z) - h) > 0.02) bad++; } last = h; } }
  return { passos: n, maiorDegrau: +mx.toFixed(2), chaoDiferente: bad };
})));
await page.evaluate(() => { const g = window.game, c = g.world.cub, B = g.sb.blocks; const S = (x, z) => c.genTop(x, z); B.setBlock(-2, S(-2, 11) - 1, 11, 'grama'); for (let k = 0; k < 3; k++) B.setBlock(3, S(3, 10) + k, 10, 0); B.setBlock(-4, S(-4, 10), 10, 0); });
await look(-0.55);
await shot('tapado');
console.log(JSON.stringify(await page.evaluate(() => { const c = window.game.world.cub; return { voltou: [c.natural(-2, 11), c.natural(3, 10), c.natural(-4, 10)] }; })));
await b.close();
