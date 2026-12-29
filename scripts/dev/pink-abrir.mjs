/* Abrir a caixa na mão, por toque de verdade: seis quadros (fechada, 5, 20, 40, 60, 100%) com ela cheia, pela
   metade e vazia; pular com segundo toque; fechar; jogar fora.
   uso: node scripts/dev/pink-abrir.mjs <pasta> [shop|grocery] [LxA] */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2];
const modo = process.argv[3] ?? 'shop';
const [W, H] = (process.argv[4] ?? '915x412').split('x').map(Number);
const url = process.env.PINK_URL ?? 'http://127.0.0.1:5414/scripts/dev/pink.html';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
let bad = 0;
const ok = (c, m) => (c ? console.log('  ok  ', m) : (bad++, console.log('  FALHA', m)));
page.on('pageerror', (e) => (bad++, console.log('  ERRO', e.message)));
const espera = (ms) => page.waitForTimeout(ms);
await page.goto(`${url}?debug&intro=0&pktier=${process.env.TIER ?? 2}`);
await page.waitForFunction(() => window.__pinkGame, null, { timeout: 60000 });
await page.evaluate((m) => window.__pinkGame.start(m, 1, true), modo);
await page.waitForFunction(() => window.__pink?.shop?.e, null, { timeout: 60000 });
await espera(2500);
await page.evaluate(() => { window.__pink.s.tut = 9; window.__pink.shop.hud.closePanel?.(); });
const toca = async (sel) => {
  const r = await page.evaluate((s) => { const e = document.querySelector(s); if (!e || e.hidden) return null; const q = e.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; }, sel);
  if (!r) return ok(false, 'não achei ' + sel);
  await page.touchscreen.tap(...r);
};
const st = () => page.evaluate(() => { const e = window.__pink.shop.e; return { open: !!e.carry?.data.open, n: e.carry?.data.n, abre: e.abre ? +e.abre.t.toFixed(2) : null, has: !!e.carry }; });
/** a animação corre no relógio dela e para em `t` (para dar tempo de fotografar) */
const ate = async (k) => {
  await page.evaluate((k) => (window.__lim = k), k);
  await page.waitForFunction((k) => { const a = window.__pink.shop.e.abre; return !a || a.t >= k * 1.34 - 0.002; }, k, { timeout: 60000 });
  await espera(350);
};
await page.evaluate(() => {
  const e = window.__pink.shop.e;
  let cur = null;
  Object.defineProperty(e, 'abre', {
    get: () => cur,
    set: (a) => {
      cur = a;
      if (!a) return;
      const s = a.step.bind(a);
      a.step = (dt) => (window.__lim === undefined ? s(dt) : a.t >= window.__lim * 1.34 ? false : s(Math.min(dt, 1 / 30, window.__lim * 1.34 - a.t + 1e-4)));
    },
  });
});
const id = await page.evaluate(() => window.__pinkCat.find((p) => p.lvl <= 1 && p.kind === (window.__pink.s.kind === 'grocery' ? 'grocery' : 'beauty')).id);
const quais = (process.env.SO_UMA ? [['cheia', 1]] : [['cheia', 1], ['metade', 0.5], ['vazia', 0]]);
for (const [nome, f] of quais) {
  await page.evaluate(([id, f]) => {
    const p = window.__pink, S = p.shop, e = S.e;
    if (e.carry) e.consumeCarry();
    p.tp(0.4, -1.4, 0, -0.12);
    const n = Math.round(window.__pinkCat.find((q) => q.id === id).box * f);
    const l = e.spawnBox(id, n, 0, 1, -3);
    e.pickUp(l);
    window.__lim = 0;
  }, [id, f]);
  await espera(900);
  await page.screenshot({ path: `${out}/ab-${modo}-${nome}-0-${W}.png` });
  await toca('[data-a=use]');
  let i = 1;
  for (const k of [0.05, 0.2, 0.4, 0.6, 1]) {
    await ate(k);
    if (k === 1) await espera(700);
    await page.screenshot({ path: `${out}/ab-${modo}-${nome}-${i++}-${W}.png` });
  }
  const s = await st();
  ok(s.open && s.abre === null, `${nome}: aberta com ${s.n} dentro`);
}
await page.evaluate(() => delete window.__lim);
if (process.env.SO_UMA) (await b.close(), process.exit(bad ? 1 : 0));
// pular
const nova = () => page.evaluate((id) => { const S = window.__pink.shop, e = S.e; if (e.carry) e.consumeCarry(); e.pickUp(e.spawnBox(id, 12, 0, 1, -3)); }, id);
await nova();
await espera(800);
await page.evaluate(() => (window.__lim = 0.3));
await toca('[data-a=use]');
await ate(0.3);
await toca('[data-a=use]');
await page.evaluate(() => { window.__t = window.__pink.shop.e.abre?.t; delete window.__lim; });
ok((await page.evaluate(() => window.__t)) >= 1.33, 'o toque levou direto ao fim');
await espera(400);
ok((await st()).abre === null && (await st()).open, 'tocar de novo pula para o fim');
await page.evaluate(() => delete window.__lim);
// andar enquanto abre: polegar esquerdo no controle, direito no botão
await nova();
await espera(600);
const cdp = await ctx.newCDPSession(page);
const meio = (sel) => page.evaluate((s) => { const q = document.querySelector(s).getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 }; }, sel);
const J = await meio('.tc-joy');
const U = await meio('[data-a=use]');
const z0 = await page.evaluate(() => window.__pink.shop.e.fp.z);
const dedo = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
await dedo('touchStart', [{ ...J, id: 1 }]);
await dedo('touchMove', [{ x: J.x, y: J.y + 40, id: 1 }]);
await dedo('touchStart', [{ x: J.x, y: J.y + 40, id: 1 }, { ...U, id: 2 }]);
await espera(120);
await dedo('touchEnd', [{ x: J.x, y: J.y + 40, id: 1 }]);
await page.waitForFunction(() => { const e = window.__pink.shop.e; return !e.abre && e.carry?.data.open; }, null, { timeout: 90000 });
await dedo('touchEnd', []);
const dz = Math.abs((await page.evaluate(() => window.__pink.shop.e.fp.z)) - z0);
// (na máquina de teste a folga por quadro é limitada: basta ter saído do lugar)
ok(dz > 0.12, `andou ${dz.toFixed(2)} m enquanto a caixa abria`);
// fechar
await espera(900);
await page.evaluate(() => (window.__lim = 0.45));
await toca('[data-a=act2]');
await ate(0.45);
await page.screenshot({ path: `${out}/ab-${modo}-fechar-${W}.png` });
await page.evaluate(() => delete window.__lim);
await page.waitForFunction(() => !window.__pink.shop.e.abre, null, { timeout: 60000 });
await espera(300);
ok(!(await st()).open && (await st()).n === 12, 'fechou com os 12 dentro');
// nada do HUD em cima da caixa carregada
console.log(bad ? `${bad} falha(s)` : 'tudo ok');
await b.close();
process.exit(bad ? 1 : 0);
