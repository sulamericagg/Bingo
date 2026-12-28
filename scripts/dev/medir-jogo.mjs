// Mede um jogo em andamento: chamadas de desenho e triângulos por quadro (contados no WebGL, passe de sombra
// incluído), quadros por segundo e uma captura. Serve para comparar duas versões servidas em portas diferentes.
//   QA_URL=http://127.0.0.1:5416/ node scripts/dev/medir-jogo.mjs <id,id> <nível,nível> <pasta>
import * as q from '../qa/lib.mjs';

const [ids, tiers, out] = process.argv.slice(2);
const MODE = ['0', '1', '2', '3'];
const START = /^(jogar|começar|iniciar|bora|novo jogo|nova partida|continuar|sozinho|solo|pular|entrar|ok)/i;
const AVOID = /online|amigo|sair|voltar|menu|loja|código|convidar|apagar/i;
await q.ensureBaseState();
for (const id of ids.split(','))
  for (const t of tiers.split(',')) {
    const { page, errs, ctx } = await q.open('land844', { gl: false });
    // soma o que cada quadro manda desenhar
    await ctx.addInitScript(([m]) => {
      localStorage.setItem('bo-quality', m);
      const G = (window.__gl = { d: 0, t: 0, f: 0 });
      const P = WebGL2RenderingContext.prototype;
      const tri = (mode, n) => (mode === 4 ? n / 3 : mode === 5 || mode === 6 ? n - 2 : 0);
      for (const [k, f] of [['drawElements', (a) => tri(a[0], a[1])], ['drawArrays', (a) => tri(a[0], a[2])], ['drawElementsInstanced', (a) => tri(a[0], a[1]) * a[4]], ['drawArraysInstanced', (a) => tri(a[0], a[2]) * a[3]]]) {
        const o = P[k];
        P[k] = function (...a) { G.d++; G.t += f(a); return o.apply(this, a); };
      }
      const loop = () => { G.f++; requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }, [MODE[+t]]);
    await page.reload();
    await q.waitHub(page);
    // mesmo sorteio em todas as versões: o mapa sai igual e a comparação vale
    await page.evaluate(() => { let a = 12345; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; const r0 = performance.now(); Date.now = () => 1750000000000 + Math.round(performance.now() - r0); });
    await page.evaluate((i) => void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === i)), id);
    await page.waitForTimeout(4500);
    for (let k = 0; k < 5; k++) {
      const b = await page.evaluateHandle(([s, a]) => [...document.querySelectorAll('#game-host button, #game-host [role=button]')].find((x) => { const r = x.getBoundingClientRect(); const n = (x.textContent || x.getAttribute('aria-label') || '').trim(); return r.width > 20 && r.height > 12 && getComputedStyle(x).visibility !== 'hidden' && new RegExp(s, 'i').test(n) && !new RegExp(a, 'i').test(n); }) || null, [START.source, AVOID.source]);
      if (!(await b.evaluate((x) => !!x))) break;
      await b.evaluate((x) => x.click());
      await page.waitForTimeout(2200);
    }
    await page.waitForTimeout(3000);
    const m = await page.evaluate(async () => { const G = window.__gl; const a = { ...G }; const t0 = performance.now(); await new Promise((r) => setTimeout(r, 5000)); const f = Math.max(1, G.f - a.f); return { draws: Math.round((G.d - a.d) / f), tris: Math.round((G.t - a.t) / f), fps: +((f * 1000) / (performance.now() - t0)).toFixed(1) }; });
    console.log(id, 'nível', t, JSON.stringify(m), errs.slice(0, 3).join(' | '));
    if (out) await page.screenshot({ path: `${out}/${id}-${t}.png` });
    await ctx.close();
  }
await q.closeBrowser();
