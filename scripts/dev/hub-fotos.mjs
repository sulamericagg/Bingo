// fotos do menu principal (com e sem anúncio falso), em pé e deitado: node scripts/dev/hub-fotos.mjs <pasta>
import * as q from '../qa/lib.mjs';
const out = process.argv[2];
await q.ensureBaseState();
for (const [n, prof, ad] of [['pe', 'pixel', 0], ['pe-ad', 'pixel', 60], ['deitado', 'land915', 0], ['deitado-ad', 'land915', 60]]) {
  const { page, ctx } = await q.open(prof);
  await page.goto(q.URL + '?debug' + (ad ? '&fakebanner=' + ad : ''));
  await q.waitHub(page);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/hub-${n}.png` });
  await ctx.close();
}
await q.closeBrowser();
