// Mede um jogo em andamento: chamadas de desenho e triângulos por quadro (contados no WebGL, passe de sombra
// incluído), parte da sombra e uma captura. Serve para comparar duas versões servidas em portas diferentes.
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
      const G = (window.__gl = { d: 0, t: 0, sd: 0, st: 0, f: 0, skip: false, sq: false });
      const P = WebGL2RenderingContext.prototype;
      const tri = (mode, n) => (mode === 4 ? n / 3 : mode === 5 || mode === 6 ? n - 2 : 0);
      for (const [k, f] of [['drawElements', (a) => tri(a[0], a[1])], ['drawArrays', (a) => tri(a[0], a[2])], ['drawElementsInstanced', (a) => tri(a[0], a[1]) * a[4]], ['drawArraysInstanced', (a) => tri(a[0], a[2]) * a[3]]]) {
        const o = P[k];
        P[k] = function (...a) { const n = f(a); G.d++; G.t += n; if (G.sq) { G.sd++; G.st += n; } if (!G.skip) return o.apply(this, a); };
      }
      // passe de sombra = alvo quadrado de 512 px ou mais
      const vp = P.viewport;
      P.viewport = function (x, y, w, h) { G.sq = w === h && w >= 512; return vp.call(this, x, y, w, h); };
      G.log = [];
      let ld = 0, lt = 0;
      const loop = () => { if (G.d !== ld && G.log.length < 4000) G.log.push([G.d - ld, Math.round(G.t - lt)]); ld = G.d; lt = G.t; G.f++; requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }, [MODE[+t]]);
    await page.reload();
    await q.waitHub(page);
    // mesmo sorteio em todas as versões: o mapa sai igual e a comparação vale
    await page.evaluate(() => { let a = 12345; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; const r0 = performance.now(); Date.now = () => 1750000000000 + Math.round(performance.now() - r0); });
    await page.evaluate((i) => void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === i)), id);
    await page.waitForTimeout(4500);
    await page.evaluate(() => void (window.__gl.log.length = 0));
    for (let k = 0; k < 5; k++) {
      const b = await page.evaluateHandle(([s, a]) => [...document.querySelectorAll('#game-host button, #game-host [role=button]')].find((x) => { const r = x.getBoundingClientRect(); const n = (x.textContent || x.getAttribute('aria-label') || '').trim(); return r.width > 20 && r.height > 12 && getComputedStyle(x).visibility !== 'hidden' && new RegExp(s, 'i').test(n) && !new RegExp(a, 'i').test(n); }) || null, [START.source, AVOID.source]);
      if (!(await b.evaluate((x) => !!x))) break;
      await b.evaluate((x) => x.click());
      await page.waitForTimeout(2200);
    }
    // aquece: conta sem desenhar (o navegador sem placa de vídeo faria 1 quadro por segundo) até o capim e os cartazes
    // estarem prontos; só então mede. Menos de 200 quadros de aquecimento = medida não confiável.
    const m = await page.evaluate(async () => {
      const G = window.__gl;
      const until = async (n, ms) => { const f0 = G.f; const t0 = performance.now(); while (G.f - f0 < n && performance.now() - t0 < ms) await new Promise((r) => setTimeout(r, 50)); return G.f - f0; };
      await until(12, 15000);
      G.skip = true;
      const warm = await until(400, 50000);
      const a = { ...G };
      const f = await until(60, 15000);
      const r = { draws: Math.round((G.d - a.d) / f), tris: Math.round((G.t - a.t) / f), sombraDraws: Math.round((G.sd - a.sd) / f), sombraTris: Math.round((G.st - a.st) / f), quadros: f, aquecimento: warm };
      G.skip = false;
      await until(3, 12000);
      return r;
    });
    console.log(id, 'nível', t, JSON.stringify(m), errs.slice(0, 3).join(' | '));
    if (process.env.QUADROS) {
      // do começo da partida em diante, quadro a quadro (o primeiro grande é a montagem: fotos dos cartazes)
      const log = await page.evaluate(() => window.__gl.log);
      const peak = log.slice(0, 200).reduce((b, x, i) => (x[1] > log[b][1] ? i : b), 0);
      console.log('  primeiros 24 (desenhos/mil tri):', log.slice(0, 24).map((x) => x[0] + '/' + Math.round(x[1] / 1000)).join(' '), '| maior:', peak, JSON.stringify(log[peak]));
    }
    if (out) await page.screenshot({ path: `${out}/${id}-${t}.png` });
    await ctx.close();
  }
await q.closeBrowser();
