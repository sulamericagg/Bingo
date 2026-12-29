/* Quadros da abertura da Fábrica, tocada de verdade, e o jogo logo depois.
   uso: node scripts/dev/pink-abertura.mjs <pasta> [LxA] [t1,t2,…] */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2];
const [W, H] = (process.argv[3] ?? '915x412').split('x').map(Number);
const ts = (process.argv[4] ?? '1,3.4,6.8,9,10.6,12,14.6,17.4,18.8,22,24').split(',').map(Number);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true });
const p = await ctx.newPage();
let bad = 0;
p.on('pageerror', (e) => (bad++, console.log('  ERRO', e.message)));
p.on('console', (m) => /\[pink\]/.test(m.text()) && (bad++, console.log('  AVISO', m.text())));
await p.goto(`${process.env.PINK_URL ?? 'http://127.0.0.1:5414/scripts/dev/pink.html'}?debug&intro=1&pktier=2`);
await p.waitForFunction(() => window.__pinkGame, null, { timeout: 90000 });
await p.evaluate(() => void window.__pinkGame.start('factory', 0, true));
for (const [i, s] of ts.entries()) {
  await p.waitForFunction((s) => window.__cine?.time >= s, s, { timeout: 120000, polling: 50 });
  await p.screenshot({ path: `${out}/film-${String(i).padStart(2, '0')}-${W}.png` });
}
await p.waitForFunction(() => window.__pinkF && !document.querySelector('.cine-root'), null, { timeout: 90000 });
await p.waitForTimeout(3000);
const n = await p.evaluate(() => document.querySelectorAll('.pk-hud').length);
if (n !== 1) bad++, console.log('  FALHA interfaces na tela:', n);
await p.screenshot({ path: `${out}/film-jogo-${W}.png` });
console.log(bad ? `${bad} falha(s)` : 'tudo ok');
await b.close();
process.exit(bad ? 1 : 0);
