// todas as telas do menu deitadas (915×412), numa folha: QA_URL=... node scripts/dev/paineis-fotos.mjs <pasta> [parte 0|1]
import * as q from '../qa/lib.mjs';
const [out, part = '0'] = process.argv.slice(2);
await q.ensureBaseState();
const { page, ctx } = await q.open('land915');
await page.goto(q.URL + '?debug');
await q.waitHub(page);
await page.waitForSelector('.pa-later', { timeout: 12000 }).then(() => page.evaluate(() => document.querySelector('.pa-later').click())).catch(() => {});
const list = (await page.evaluate(() => ['open:settings', 'open:daily', 'open:missions', 'open:inbox', 'open:redeem', 'sel:.pl-add', 'sel:.bl-btn', 'sel:#hub-profile', ...window.__bloop.listPanels().map((p) => 'panel:' + p.id)])).filter((_, i) => i % 2 === +part);
for (const it of list) {
  const [k, id] = it.split(/:(.*)/);
  try {
    await page.evaluate(([k, id]) => {
      if (k === 'panel') window.__bloop.listPanels().find((p) => p.id === id).open();
      else document.querySelector(k === 'open' ? `#menu [data-open="${id}"]` : id)?.click();
    }, [k, id]);
    for (let n = 0; n < 12 && (await page.$('.i3-root')); n++) { if (n === 3) await page.touchscreen.tap(30, 30).catch(() => {}); await page.waitForTimeout(400); }
    await page.waitForTimeout(1300);
    await page.screenshot({ path: `${out}/p-${id.replace(/\W/g, '')}.jpg`, type: 'jpeg', quality: 80 });
    // rolagem horizontal ou coisa cortada à direita
    const o = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    console.log(o > 0 ? '✗ passa da largura' : '✓', id);
    for (let n = 0; n < 4; n++) await page.evaluate(() => { try { window.__bloop.ui.back(); } catch { /* ok */ } });
  } catch (e) { console.log('✗', id, String(e).slice(0, 120)); }
  await page.waitForTimeout(400);
}
await ctx.close();
await q.closeBrowser();
