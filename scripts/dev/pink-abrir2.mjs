/* Os outros usos da caixa que anima: jogar fora, móvel novo que chega encaixotado e lacrar o pedido na Fábrica.
   uso: node scripts/dev/pink-abrir2.mjs <pasta> [LxA] */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2];
const [W, H] = (process.argv[3] ?? '915x412').split('x').map(Number);
const url = process.env.PINK_URL ?? 'http://127.0.0.1:5414/scripts/dev/pink.html';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0;
const ok = (c, m) => (c ? console.log('  ok  ', m) : (bad++, console.log('  FALHA', m)));
const abre = async (modo) => {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => ok(false, 'erro: ' + e.message));
  await page.goto(`${url}?debug&intro=0&pktier=2`);
  await page.waitForFunction(() => window.__pinkGame, null, { timeout: 90000 });
  await page.evaluate((m) => window.__pinkGame.start(m, 1, true), modo);
  await page.waitForFunction(() => window.__pink || window.__pinkF, null, { timeout: 90000 });
  await page.waitForTimeout(2500);
  return page;
};
const p = await abre('shop');
await p.evaluate(() => { window.__pink.s.tut = 9; });
const bin = await p.evaluate(() => { const S = window.__pink.shop; const l = S.e.spawnBox(window.__pinkCat[0].id, 0, 0, 1, -3); S.e.pickUp(l); const q = S.binPos; const s = Math.sign(q.x) || 1; window.__pink.tp(q.x - s * 0.9, q.y + 1.1, Math.atan2(-s * 0.9, 1.1), -0.6); return [q.x, q.y]; });
await p.waitForTimeout(900);
await p.screenshot({ path: `${out}/ab-lixo-0-${W}.png` });
const u = await p.evaluate(() => { const q = document.querySelector('[data-a=use]').getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2, document.querySelector('[data-a=use]').innerText]; });
console.log('  lixeira', bin, 'botão', u[2]);
await p.touchscreen.tap(u[0], u[1]);
for (const i of [1, 2, 3]) { await p.waitForTimeout(120); await p.screenshot({ path: `${out}/ab-lixo-${i}-${W}.png` }); }
await p.waitForTimeout(1500);
console.log('  na mão depois:', await p.evaluate(() => !!window.__pink.shop.e.carry));
// móvel
const f = await p.evaluate(() => { const S = window.__pink.shop; const f = window.__pink.place('shelf', 0, -3.2, 0); window.__pink.tp(f.sv.x + (f.sv.x > 0 ? -1.6 : 1.6), f.sv.z + 1.4, Math.atan2(f.sv.x > 0 ? -1.6 : 1.6, 1.4), -0.25); const a = S.e.animBox.bind(S.e); S.e.animBox = (...x) => (window.__an = a(...x)); S.unboxFurn(f); return f.sv.k; });
for (const [i, k] of [0.05, 0.6, 1.1].entries()) { await p.waitForFunction((k) => window.__an.at >= k || window.__an.done, k, { timeout: 60000 }); await p.screenshot({ path: `${out}/ab-movel-${i}-${W}.png` }); }
await p.waitForTimeout(3000);
ok(await p.evaluate(() => window.__pink.shop.furn.every((q) => q.g.visible)), `móvel ${f} aparece no fim`);
await p.screenshot({ path: `${out}/ab-movel-3-${W}.png` });
await p.close();
// fábrica
const q = await abre('factory');
const r = await q.evaluate(() => {
  const D = window.__pinkF;
  const F = D.shop ?? D.fac ?? D.f ?? D.g ?? D;
  if (!F?.pack) return Object.keys(D).join();
  const p = F.pack;
  p.stage = 'filled';
  p.items = [];
  F.refreshPackMesh();
  const m = p.mesh;
  const v = m.getWorldPosition(m.position.clone());
  window.__m = [v.x, v.y, v.z];
  D.tp?.(v.x, v.z + 1.1, 0, -0.55);
  window.__go = () => { p.stage = 'taped'; window.__an = F.e.animBox(m, 'close', () => F.refreshPackMesh()); };
  return 'ok ' + window.__m.map((x) => x.toFixed(1));
});
console.log('  fábrica', r);
await q.waitForTimeout(800);
await q.screenshot({ path: `${out}/ab-fab-0-${W}.png` });
await q.evaluate(() => window.__go?.());
for (const [i, k] of [0.45, 0.8].entries()) { await q.waitForFunction((k) => !window.__an || window.__an.at <= 1.34 - k || window.__an.done, k, { timeout: 60000 }); await q.screenshot({ path: `${out}/ab-fab-${i + 1}-${W}.png` }); }
await q.waitForTimeout(2500);
await q.screenshot({ path: `${out}/ab-fab-3-${W}.png` });
// pega o pacote por toque: a caixa vem para as mãos
await q.evaluate(() => { const F = window.__pinkF.f; F.pack.ticket = F.tickets[0]; });
const g = await q.evaluate(() => { const r = document.querySelector('[data-a=use]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
await q.touchscreen.tap(g[0], g[1]);
await q.waitForTimeout(1500);
ok(await q.evaluate(() => window.__pinkF.f.e.carry?.kind === 'parcel'), 'pacote da Fábrica nas mãos, por toque');
await q.screenshot({ path: `${out}/ab-fab-4-${W}.png` });
console.log(bad ? `${bad} falha(s)` : 'tudo ok');
await b.close();
process.exit(bad ? 1 : 0);
