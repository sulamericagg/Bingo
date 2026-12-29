// Bichos dentro do Mundo de verdade: chama um grupo na frente do jogador, fotografa e conta triângulos/chamadas.
//   URL=http://127.0.0.1:PORTA/ node scripts/dev/mundo-bichos.mjs <pasta> [nível=2] [ids,...]
import { chromium } from '../qa/lib.mjs';
const [out = '.', tier = '2', ids = 'malhada,porquinho_bolota,ovelhuvem,coelhopa,pipoco,cervolume,raposakura,malhada,ursoneca,bicoverde,burricote,pinguinho'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('ERRO', e.message.slice(0, 300)));
page.on('console', (m) => m.type() === 'error' && !/Failed to load|net::/.test(m.text()) && console.log('console', m.text().slice(0, 600)));
await page.goto(`${process.env.URL ?? 'http://127.0.0.1:5735/'}scripts/dev/mundo.html?debug&mode=criativo&tier=${tier}&x=0&z=14&seed=20261110`);
await page.waitForFunction(() => window.game?.time > 0.5, null, { timeout: 90000 });
await page.waitForTimeout(4000);
for (const [n, day] of [['dia', 0.42], ['noite', 0.95]]) {
  await page.evaluate(([ids, day]) => {
    const g = window.game, mm = g.sb.mm;
    clearInterval(window.__iv);
    window.__iv = setInterval(() => { g.sb.dayT = day; }, 15);
    g.tYaw = g.yaw = 0.5; g.tPitch = -0.12;
    const f = [-Math.sin(g.yaw), -Math.cos(g.yaw)];
    if (!window.__ms) window.__ms = ids.split(',').map((id, i) => {
      const d = 4 + Math.floor(i / 4) * 3.2, s = ((i % 4) - 1.5) * (1.7 + d * 0.16);
      return mm.spawn(id, g.px + f[0] * d - f[1] * s, g.pz + f[1] * d + f[0] * s, { persistent: true, tamed: true });
    });
    window.__ms.forEach((m, i) => { m.yaw = Math.atan2(-f[0], -f[1]) + (((i * 7) % 5) - 2) * 0.35; });
  }, [ids, day]);
  await page.waitForFunction(() => !window.game.sb.mm.render.busy, null, { timeout: 60000 }).catch(() => console.log('esculpir demorou'));
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${out}/mundo-bichos-${tier}-${n}.png` });
  console.log(n, JSON.stringify(await page.evaluate(() => window.game.sb.mm.render.stats)));
}
await b.close();
