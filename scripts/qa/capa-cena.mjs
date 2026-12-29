// Cena de verdade de um jogo, sem botões, para servir de capa enquanto não há arte.
//   node scripts/qa/capa-cena.mjs id,id pasta
import * as q from './lib.mjs';
const ids = process.argv[2].split(','), out = process.argv[3];
await q.ensureBaseState();
const { page, cdp } = await q.open('pixel', {});
await page.setViewportSize({ width: 1280, height: 720 });
if (!(await q.waitHub(page))) throw new Error('hub não abriu');
const RE = /^(jogar|começar|comecar|iniciar|play|bora|novo jogo|nova|sozinho|solo|vamos|ok|pronto|3d|criar|fase|nível|1|pular|entendi|próximo)\b/i;
for (const id of ids) {
  await page.evaluate((id) => void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === id)), id);
  await page.waitForTimeout(5000);
  for (let k = 0; k < 6; k++) {
    await page.screenshot({ path: `${out}/${id}-${k}.png` });
    if (process.env.LIMPO) { await page.addStyleTag({ content: '.qa-limpo *{visibility:hidden!important}.qa-limpo canvas{visibility:visible!important}' }); await page.evaluate(() => document.documentElement.classList.add('qa-limpo')); await page.screenshot({ path: `${out}/${id}-c${k}.png` }); await page.evaluate(() => document.documentElement.classList.remove('qa-limpo')); }
    const l = await page.evaluate((s) => { const R = new RegExp(s, 'i'); const b = [...document.querySelectorAll('#game-host button,#game-host [role=button]')].filter((x) => x.offsetParent && R.test((x.textContent || '').trim()))[0]; b?.click(); return b?.textContent.trim().slice(0, 24) ?? null; }, RE.source);
    console.log(id, k, l);
    if (!l) await q.drag(cdp, [300, 420], [760, 300], 10, 30, 3);
    await page.waitForTimeout(2200);
  }
  await page.addStyleTag({ content: '.qa-limpo #game-host *:not(:has(canvas)):not(canvas){visibility:hidden!important}' });
  await page.evaluate(() => document.documentElement.classList.add('qa-limpo'));
  await page.screenshot({ path: `${out}/${id}-limpo.png` });
  await page.evaluate(() => { document.documentElement.classList.remove('qa-limpo'); window.__bloop.closeHost(); });
  await page.waitForTimeout(1200);
}
process.exit(0);
