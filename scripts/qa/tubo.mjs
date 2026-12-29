// QUEDA GIRATÓRIA — prints dentro da partida e medição de quadros.
//   QA_URL=http://127.0.0.1:5428/ node scripts/qa/tubo.mjs prints [nível 0..3]
//   QA_URL=... SO=1 pesado.sh node scripts/qa/tubo.mjs medir [nível] [segundos]
import * as q from './lib.mjs';
import { mkdirSync } from 'node:fs';

const [modo = 'prints', nivel = '3', seg = '60'] = process.argv.slice(2);
const DIR = process.env.TUBO_DIR || q.SHOTS;
mkdirSync(DIR, { recursive: true });
(async () => {
  await q.ensureBaseState();
  const { page, ctx, errs } = await q.open(process.env.PERFIL || 'land915');
  await page.evaluate((n) => { localStorage.setItem('bo-quality', n); localStorage.setItem('bloop-intro-tubo', '1'); }, nivel);
  await page.reload();
  await q.waitHub(page);
  await page.evaluate(() => void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === 'tubo')));
  await page.waitForFunction(() => window.__tuboGame?.pronta && !document.querySelector('.i3-root'), null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const foto = async (n) => { await page.screenshot({ path: `${DIR}/${n}.png` }); console.log(`${DIR}/${n}.png`); };
  if (modo === 'prints') {
    await foto(`n${nivel}-0-menu`);
    await page.evaluate(() => { const b = [...document.querySelectorAll('#game-host button')].find((b) => /^jogar/i.test((b.textContent || '').trim())); b.click(); });
    await page.waitForTimeout(1200);
    // leva a partida a pontos escolhidos no relógio da simulação (o navegador daqui é lento) e fotografa parada
    const ate = (cond, max = 60) => page.evaluate(([c, max]) => {
      const g = window.__tuboGame; const f = new Function('g', 'return ' + c); g.piloto = true; g.mode = 'play'; g.shield = true;
      let n = 0; while (!f(g) && n++ < max * 120) { for (const k of ['s', 'a', 'rola', 'tomba', 'vira', 'amassa', 'salto']) g.ant[k] = g.cur[k]; g.anda(); g.criaAneis(); g.cena.esteira.leva(g.cur.s - 9); }
      return { d: g.depth, s: Math.round(g.cur.s), modo: g.mode };
    }, [cond, max]);
    const cenas = (process.env.CENAS || 'inicio:g.cur.s>60;arco:g.depth>=2&&g.aneis.find(k=>!k.passou).s-g.cur.s<9;parede:g.depth>=6&&g.aneis.find(k=>!k.passou).s-g.cur.s<15;perto:g.depth>=9&&g.aneis.find(k=>!k.passou).s-g.cur.s<5;zona2:g.depth>=15&&g.aneis.find(k=>!k.passou).s-g.cur.s<13;zona3:g.depth>=29&&g.aneis.find(k=>!k.passou).s-g.cur.s<13;zona4:g.depth>=41&&g.aneis.find(k=>!k.passou).s-g.cur.s<14;zona5:g.depth>=54&&g.aneis.find(k=>!k.passou).s-g.cur.s<14').split(';');
    if (process.env.BIOMAS) {
      // robô: desce de verdade pelos 10 biomas (sem escudo), fotografa cada um e conta batidas
      const nomes = [];
      for (let b = 0; b < 10; b++) {
        const r = await page.evaluate((b) => {
          const g = window.__tuboGame; g.piloto = true; if (!g.__rb) { g.__rb = 1; g.shield = false; g.mode = 'play'; } let n = 0;
          const fim = () => g.depth >= b * 8 + (window.__alvo ?? 3) && g.aneis.find((k) => !k.passou).s - g.cur.s < 17;
          while (!fim() && g.mode === 'play' && n++ < 120 * 90) { for (const k of ['s', 'a', 'rola', 'tomba', 'vira', 'amassa', 'salto']) g.ant[k] = g.cur[k]; g.anda(); g.criaAneis(); g.cena.esteira.leva(g.cur.s - 9); }
          g.anda = () => {};
          return { bioma: g.biomaEm(g.cur.s), nome: g.hud.zone.textContent, anel: g.depth, vel: +g.vel.toFixed(1), modo: g.mode, quebradas: g.shatters, s: Math.round(g.tempo) };
        }, b);
        await page.waitForTimeout(2200);
        await foto(`n${nivel}-b${b}`);
        await page.evaluate(() => { delete window.__tuboGame.anda; });
        nomes.push(r); console.log(JSON.stringify(r));
      }
      const ok = new Set(nomes.map((n) => n.bioma)).size === 10 && nomes.every((n) => n.modo === 'play');
      console.log(ok ? 'robô passou pelos 10 biomas' : 'ROBÔ FALHOU');
    } else for (const c of cenas) {
      const [nome, cond] = c.split(/:(.*)/s);
      const r = await ate(cond, 200);
      await page.evaluate(() => { const g = window.__tuboGame; g.prevMode = 'play'; g.__lp = g.anda; g.anda = () => {}; });
      await page.waitForTimeout(2500);
      await foto(`n${nivel}-${nome}`);
      await page.evaluate(() => { const g = window.__tuboGame; delete g.anda; });
      console.log(nome, JSON.stringify(r));
    }
  } else {
    await page.evaluate(() => { const g = window.__tuboGame; g.piloto = true; const b = [...document.querySelectorAll('#game-host button')].find((b) => /^jogar/i.test((b.textContent || '').trim())); b.click(); });
    await page.waitForTimeout(1500);
    await page.evaluate(() => { const g = window.__tuboGame; g.quality.sample = () => {}; g.medida = { quadro: [], trabalho: [] }; });
    await page.waitForTimeout(Number(seg) * 1000);
    const r = await page.evaluate(() => { const g = window.__tuboGame; return { ...g.medida, depth: g.depth, modo: g.mode, info: { chamadas: g.cena.r.info.render.calls, tri: g.cena.r.info.render.triangles } }; });
    const est = (l) => { const o = [...l].sort((a, b) => a - b); const p = (k) => +o[Math.min(o.length - 1, Math.floor(o.length * k))].toFixed(1); return { n: o.length, media: +(o.reduce((a, b) => a + b, 0) / o.length).toFixed(1), p95: p(0.95), p99: p(0.99), pior: p(1) }; };
    console.log(`nível ${nivel}, ${seg} s, modo ${r.modo}, anel ${r.depth}`, '\n quadro (ms)  ', JSON.stringify(est(r.quadro)), '\n CPU do jogo (ms)', JSON.stringify(est(r.trabalho)), '\n', JSON.stringify(r.info));
  }
  if (errs.length) console.log('ERROS', errs.slice(0, 5));
  await ctx.close();
  await q.closeBrowser();
})().catch(async (e) => { console.error(e); await q.closeBrowser(); process.exit(2); });
