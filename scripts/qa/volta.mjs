// VOLTAR PARA O MESMO LUGAR: entra numa partida, manda o app para o fundo, mata (recarrega) e confere que o jogo reabre dentro da partida.
//   QA_URL=... node scripts/qa/volta.mjs [id,id]
import * as q from './lib.mjs';
const ids = (process.argv[2] || 'garimpo,jangada').split(',');
(async () => {
  await q.ensureBaseState();
  let bad = 0;
  for (const id of ids) {
    const { page, ctx } = await q.open('land915');
    await q.waitHub(page);
    await page.evaluate((id) => { localStorage.setItem('bloop-intro-' + id, '1'); void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === id)); }, id);
    for (let k = 0; k < 9; k++) { await page.waitForTimeout(1500); if (k === 1) await page.touchscreen.tap(30, 30).catch(() => {}); await page.evaluate(() => { const b = [...document.querySelectorAll('#game-host button, #game-host [role=button]')].find((b) => b.getBoundingClientRect().width > 4 && /^(jogar|novo jogo|começar|pular|continuar)/i.test((b.textContent || '').trim())); b?.click(); }); }
    const in1 = await page.evaluate(() => !document.querySelector('#game-host .sm-root, .cine-root') && !!document.querySelector('#game-host canvas'));
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    const mark = await page.evaluate(() => localStorage.getItem('bw-volta'));
    await page.reload(); await q.waitHub(page).catch(() => {});
    let in2 = false;
    for (let k = 0; k < 40 && !in2; k++) { await page.waitForTimeout(500); in2 = await page.evaluate(() => !!document.querySelector('#game-host.on canvas') && !document.querySelector('#game-host .sm-root, .cine-root, .i3-root, .gh-loading')); }
    await page.waitForTimeout(1500);
    await q.shot(page, `volta-${id}`);
    const ok = in1 && !!mark && in2; if (!ok) bad++;
    console.log(`${ok ? '✓' : '✗'} ${id}: entrou=${in1} marcou=${mark} voltou=${in2}`);
    await ctx.close();
  }
  await q.closeBrowser(); process.exitCode = bad ? 1 : 0;
})().catch(async (e) => { console.error(e); await q.closeBrowser(); process.exit(2); });
