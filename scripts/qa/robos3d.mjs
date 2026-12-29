// Robôs do "Desastres" 3D: joga rodadas inteiras sem desenhar e mede quantos robôs sobrevivem por mapa, desastre e dificuldade.
//   PORT=5423 node scripts/qa/robos3d.mjs cidade,vila terremoto,tsunami 1,3 2
import { chromium } from './lib.mjs';
const [maps, dis, difs, seeds] = [process.argv[2] || 'cidade', process.argv[3] || 'terremoto,tsunami,meteoros,tornado,enchente', process.argv[4] || '1,3', Number(process.argv[5] || 2)];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 320, height: 180 } })).newPage();
await page.addInitScript(() => {
  localStorage.setItem('bo-quality', '0');
  localStorage.setItem('bo-disaster3d', JSON.stringify({ next: 1, best: 0, played: 99 }));
});
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('ERRO', m.text().slice(0, 300)));
await page.goto(`http://127.0.0.1:${process.env.PORT || 5423}/scripts/dev/disaster.html?d3=1&tier=0`);
await page.waitForFunction(() => document.title === 'ready' && !!window.dz3, null, { timeout: 90000 });
for (const map of maps.split(','))
  for (const d of dis.split(','))
    for (const dif of difs.split(',').map(Number)) {
      const o = { map, d, dif, vivos: 0, robos: 0, parado: 0, alto: 0, quedas: 0, ms: 0, pior: 0 };
      for (let s = 1; s <= seeds; s++) {
        const r = await page.evaluate(
          ({ map, d, dif, s }) => {
            const g = window.dz3;
            g.paused = true;
            g.bench = true;
            g.forceRound(map, [d], s * 101, dif);
            const t0 = performance.now();
            let pior = 0;
            let alto = 0;
            let n = 0;
            while (g.phase !== 'end' && n < 6000) {
              const a = performance.now();
              g.update(1 / 30);
              pior = Math.max(pior, performance.now() - a);
              if (++n % 30 === 0) alto = Math.max(alto, g.players.filter((p) => p.bot && p.alive && p.pos.y > 2.5).length);
            }
            const b = g.players.filter((p) => p.bot);
            return { v: b.filter((p) => p.alive).length, n: b.length, me: g.me.alive ? 1 : 0, alto, q: g.kit ? g.kit.collapses : -1, ms: (performance.now() - t0) / n, pior, fase: g.phase, passos: n };
          },
          { map, d, dif, s },
        );
        o.vivos += r.v;
        o.robos += r.n;
        o.parado += r.me;
        o.alto += r.alto;
        o.quedas += r.q;
        o.ms = Math.max(o.ms, +r.ms.toFixed(1));
        o.pior = Math.max(o.pior, Math.round(r.pior));
        if (r.fase !== 'end') o.preso = r.fase;
      }
      o.taxa = Math.round((100 * o.vivos) / o.robos) + '%';
      console.log(JSON.stringify(o));
    }
await browser.close();
