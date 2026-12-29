// Loja cheia COM clientes: caixa, banco, assalto, segurança, provador de perfume e unhas, HUD do jogo.
// Uso: node scripts/dev/pink-gente.mjs <pasta> [nível 0..3] [cenas,separadas]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { loja } from './pink-cenas.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir, tier = '3', only = ''] = process.argv;
mkdirSync(dir, { recursive: true });
const W = +(process.env.W || 1170), H = +(process.env.H || 540);
/** cada cena: modo, preparação (roda na página) e de onde olhar [x, z, olha x, olha y, olha z] */
const CENAS = {
  movimento: { m: 'shop', f: () => { crowd(9, 26); }, look: [0.3, -1.3, -0.6, 0.9, -8] },
  caixa: { m: 'shop', f: () => { crowd(5, 10); queue('cash'); }, act: () => { const p = window.__pink; p.serveNow(); const el = document.querySelector('.pk-ck'); while (el.querySelector('.item.next')) el.querySelector('.item.next').click(); let rest = p.shop.ck.change; const D = [2000, 1000, 500, 200, 100, 50, 25, 10]; for (const d of D) while (rest >= d && p.s.till[d] > 1 && rest - d >= 10) { el.querySelector(`[data-m="${d}"]`).click(); rest -= d; } } },
  caixaPassa: { m: 'shop', f: () => { crowd(4, 8); queue('card'); }, act: () => { const p = window.__pink; p.serveNow(); p.sim(0.8); document.querySelector('.pk-ck .item.next')?.click(); p.sim(0.1); } },
  caixaCartao: { m: 'shop', f: () => { crowd(4, 8); queue('card'); }, act: () => { const p = window.__pink; p.serveNow(); const el = document.querySelector('.pk-ck'); while (el.querySelector('.item.next')) el.querySelector('.item.next').click(); p.sim(1.2); } },
  caixaPix: { m: 'shop', f: () => { crowd(4, 8); queue('pix'); }, act: () => { window.__pink.serveNow(); const el = document.querySelector('.pk-ck'); while (el.querySelector('.item.next')) el.querySelector('.item.next').click(); } },
  perfume3d: { m: 'shop', f: () => { crowd(4, 6); tester('testPerfume'); }, look: [1.35, -2.75, 0, 0.95, -4.2] },
  perfume: { m: 'shop', f: () => { crowd(3, 6); tester('testPerfume'); }, look: [0.4, -2.9, 0, 0.9, -4.4], act: () => { const s = window.__pink.shop; const c = s.custs.find((x) => x.tester); c.help = { fam: 2, color: '#e8336f' }; s.playerTest(c.tester, c); document.querySelectorAll('.bt')[1].click(); document.querySelectorAll('.bt')[2].click(); } },
  unhas: { m: 'shop', f: () => { crowd(3, 6); tester('testNails'); }, look: [1.5, -9.6, 0.4, 0.8, -11.2], act: () => { const s = window.__pink.shop; const c = s.custs.find((x) => x.tester); c.help = { fam: 2, color: '#b48cff' }; s.playerTest(c.tester, c); document.querySelector('.bot[data-c="#b48cff"]').click(); [...document.querySelectorAll('.nail')].slice(0, 3).forEach((e) => e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))); } },
  unhas3d: { m: 'shop', f: () => { crowd(3, 6); tester('testNails'); }, look: [1.7, -9.7, 0.4, 0.8, -11.2] },
  banco: { m: 'shop', f: () => { crowd(3, 4); const s = window.__pink.shop; window.__pink.s.till[5000] = 4; s.closeTill(); }, look: [1.2, 6.8, 0, 1.6, 14] },
  bancoTela: { m: 'shop', f: () => { const s = window.__pink.shop; window.__pink.s.till[5000] = 4; if (!s.e.carry) s.closeTill(); }, look: [0.4, 9, 0, 1.6, 14], act: () => window.__pink.shop.openBank() },
  assalto: { m: 'shop', f: () => { crowd(4, 6); robber(); }, keep: true },
  seguranca: { m: 'shop', f: () => { crowd(4, 6); const p = window.__pink; p.shop.hire('guard'); p.sim(14); const s = p.shop; const c = s.custs[0]; c.thief = true; const l = s.furn.flatMap((f) => f.sv.s).filter(Boolean)[0]; s.sec.startSneak(c, s.findProduct ? c.wants[0] ?? c.basket[0] : l); for (let i = 0; i < 40 && c.st !== 'caught'; i++) p.sim(0.25); }, look: [0.6, -4.6, -0.6, 0.9, -1.2] },
  mercadoGente: { m: 'grocery', f: () => { crowd(9, 24); }, look: [0.5, -1.1, -0.8, 0.9, -8] },
  mercadoCaixa: { m: 'grocery', f: () => { crowd(5, 8); queue('cash'); }, act: () => { window.__pink.serveNow(); document.querySelector('.pk-ck .item.next')?.click(); } },
};
const helpers = () => {
  const P = () => window.__pink;
  window.crowd = (n, sec) => {
    const s = P().shop; s.hud.closePanel(); s.ck?.cancel(); s.custs.splice(0).forEach((c) => { s.vivos.forget(c.w); c.w.dispose(); }); s.furn.forEach((f) => (f.queue.length = 0));
    s.phase = 'open'; P().tp(0, -20); s.spawnT = 999; P().fill();
    for (let i = 0; i < n; i++) { P().cust(1); const c = s.custs[s.custs.length - 1]; c.thief = false; c.patience = 999; c.w.x = (i % 2 ? 1 : -1) * (0.5 + i * 0.35); c.w.z = 1.6; c.w.path = []; P().sim(sec / n); s.spawnT = 999; }
  };
  window.queue = (pay) => { const s = P().shop; for (let i = 0; i < 30 && !s.furn.some((f) => f.queue[0]?.w.arrived && f.queue[0].st === 'queue'); i++) { P().sim(2); s.spawnT = 999; } const c = s.furn.find((f) => f.queue[0])?.queue[0]; if (c) { c.pay = pay; while (c.basket.length < 3) c.basket.push(c.basket[0]); } };
  window.tester = (k) => { const s = P().shop; const f = s.furn.find((x) => x.sv.k === k); const c = s.custs[0]; if (c.ck) { c.ck.queue.splice(c.ck.queue.indexOf(c), 1); c.ck = null; } c.st = 'tester'; c.tried = true; c.tester = f; c.said.clear(); const [x, z] = s.frontOf(f, 0.75); c.w.go(s.nav, x, z); for (let i = 0; i < 60 && c.st !== 'testing'; i++) P().sim(0.25); P().sim(0.25); };
  window.robber = () => { const s = P().shop; s.staff.splice(0).forEach((g) => g.w.dispose()); s.sec.spawnRobber(); for (let i = 0; i < 60 && s.sec.robber?.st === 'in'; i++) { const w = s.sec.robber.w; P().tp(w.x - 1.7, w.z + 0.4); P().sim(0.4); } };
};
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  let page = null, cur = '';
  for (const [id, c] of Object.entries(CENAS)) {
    if (only && !only.split(',').includes(id)) continue;
    if (cur !== c.m) { await page?.close(); page = await loja(b, c.m, tier, { W, H }); await page.evaluate(helpers); cur = c.m; }
    try {
      await page.evaluate(c.f);
      if (c.look) await page.evaluate(([x, z, a, y, d]) => { const p = window.__pink, e = p.shop.e; e.fp.place(x, z); e.fpc.lookAt(x, 1.5, z, a, y, d); }, c.look);
      if (c.act) await page.evaluate(c.act);
      const st = await page.evaluate(() => { const p = window.__pink, e = p.shop.e; if (!p.shop.sec.robber) p.shop.tool = 0; p.sim(0.12); p.shop.updateHudStatic(); e.draw(0); e.draw(0); const i = e.env.stats(); return { t: i.triangles, c: i.calls, custs: p.shop.custs.length }; });
      await page.waitForTimeout(350);
      await page.evaluate(() => window.__pink.shop.e.draw(0));
      await page.screenshot({ path: `${dir}/${id}-q${tier}.png` });
      console.log(`${id} q${tier}: ${(st.t / 1000).toFixed(0)}k tri · ${st.c} calls · ${st.custs} clientes`);
    } catch (e) { console.log('FALHA', id, e.message.slice(0, 300)); }
  }
} finally { await b.close(); }
