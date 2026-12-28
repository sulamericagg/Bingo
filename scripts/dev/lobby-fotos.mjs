// fotos do lobby deitado: QA_URL=... node scripts/dev/lobby-fotos.mjs <pasta> [largura×altura] [anúncio px]
import * as q from '../qa/lib.mjs';
const [out, size = '915x412', ad = '0'] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
await q.ensureBaseState();
const { page, ctx } = await q.open('land915');
page.on('pageerror', (e) => console.log('ERRO', String(e).slice(0, 200)));
await page.setViewportSize({ width, height });
await page.goto(q.URL + '?debug' + (+ad ? '&fakebanner=' + ad : ''));
await q.waitHub(page);
// aviso do passe: fotografa e fecha
await page.waitForSelector('.pa-later', { timeout: 14000 }).then(async () => { await page.waitForTimeout(500); await page.screenshot({ path: `${out}/lobby-${size}-aviso.png` }); await page.evaluate(() => document.querySelector('.pa-later').click()); }).catch(() => console.log('sem aviso do passe'));
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}/lobby-${size}-1.png` });
await page.evaluate(() => document.querySelector('.lb-more')?.click());
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/lobby-${size}-2.png` });
await page.evaluate(() => document.querySelector('.lb-card[data-game=noites]')?.click());
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/lobby-${size}-3.png` });
console.log(JSON.stringify(await page.evaluate(() => ({ lb: document.querySelector('#menu').className, sel: document.querySelector('.hub-card.active')?.dataset.game, top: document.querySelector('#menu').scrollTop }))));
await ctx.close();
await q.closeBrowser();
