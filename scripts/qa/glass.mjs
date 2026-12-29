// QA do vidro molhado (src/3d/gfx/glass.ts) pela página dev-glass.html.
//   npx vite --port 5401 --strictPort
//   QA_URL=http://127.0.0.1:5401/ node scripts/qa/glass.mjs [níveis=3,0]
// Em cada nível tira os 6 estados (seco, chuva, limpador, embaçado, vidro meio aberto, depois de subir),
// confere erros de console/shader e imprime desenhos, tamanho do mapa de água e custo relativo.
import * as q from './lib.mjs';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const tiers = (process.argv[2] || '3,0').split(',').map(Number);
mkdirSync(q.SHOTS, { recursive: true });
const BASE = q.URL.replace(/\/?$/, '/') + 'dev-glass.html';
let bad = 0;
for (const t of tiers) {
  const b = await q.getBrowser();
  const ctx = await b.newContext({ ...q.PROFILES.land844, viewport: { width: 915, height: 412 }, deviceScaleFactor: 1, locale: 'pt-BR' });
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 500)); });
  page.on('pageerror', (e) => errs.push('PAGEERROR ' + String(e.stack || e.message).slice(0, 500)));
  await page.goto(`${BASE}?ui=0&tier=${t}`, { waitUntil: 'commit', timeout: 120000 });
  await page.waitForFunction(() => window.__glass && window.__glass.ready, null, { timeout: 240000 });
  await page.evaluate(() => window.__glass.freeze(true));
  const shot = async (name, set, sec) => {
    const st = await page.evaluate(([set, sec]) => { const g = window.__glass; g.set(set); g.advance(sec); return g.stats(); }, [set, sec]);
    await page.screenshot({ path: join(q.SHOTS, `glass-t${t}-${name}.png`), timeout: 150000 });
    console.log(`  t${t} ${name}: ${st.calls} desenhos, ${st.triangles} tri, mapa ${st.map.join('x')}, espelho ${st.mirrors}`);
  };
  await shot('1-seco', { hour: 15, weather: 'fair', rain: 0, view: 'front' }, 0.6);
  await shot('2-chuva', { weather: 'rain', rain: 0.85 }, 9);
  await shot('3-limpador', { wiperOn: true, speed: 14 }, 3.35);
  await shot('4-embacado', { wiperOn: false, speed: 0, fog: 1, ac: 0 }, 16);
  await page.evaluate(() => { window.__glass.set({ ac: 1 }); window.__glass.advance(4.5); });
  await page.screenshot({ path: join(q.SHOTS, `glass-t${t}-4b-ar.png`), timeout: 150000 });
  await shot('5-vidro-meio', { view: 'door', fog: 0, ac: 1, window: 0.55 }, 5);
  await shot('6-subiu', { window: 0 }, 1.6);
  const cost = await page.evaluate(() => window.__glass.cost(30));
  console.log(`  t${t} custo (ms por quadro nesta máquina, sem vidro → com 3 vidros + espelho): ${cost.off} → ${cost.on}`);
  if (errs.length) { bad++; console.log(`  t${t} ERROS:`, errs.slice(0, 4)); }
  await ctx.close();
}
await q.closeBrowser();
console.log(bad ? 'VIDRO: com erros' : 'VIDRO: sem erros');
process.exit(bad ? 1 : 0);
