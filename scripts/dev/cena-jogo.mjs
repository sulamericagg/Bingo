// Print de uma página de desenvolvimento, depois de N ms. node scripts/dev/cena-jogo.mjs <lista.json> <pasta>
// lista: [{ "n": "mundo", "u": "scripts/dev/mundo.html?tier=3", "w": 844, "h": 390, "ms": 9000, "js": "código opcional" }]
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , list, dir] = process.argv;
mkdirSync(dir, { recursive: true });
const base = process.env.QA_URL ?? 'http://127.0.0.1:5397/';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const s of JSON.parse(readFileSync(list, 'utf8'))) {
  const p = await b.newPage({ viewport: { width: s.w ?? 844, height: s.h ?? 390 }, hasTouch: true });
  const seen = new Set();
  p.on('pageerror', (e) => seen.has(e.message) || (seen.add(e.message), console.log(s.n, 'erro', (e.stack ?? e.message).slice(0, 700))));
  await p.goto(base + s.u, { waitUntil: 'load', timeout: 120000 });
  await p.waitForTimeout(s.ms ?? 9000);
  for (const [i, j] of [].concat(s.js ?? []).entries()) {
    const r = await p.evaluate(j).catch((e) => 'ERRO ' + e.message.slice(0, 300));
    if (r !== undefined && r !== null) console.log(s.n, i, JSON.stringify(r));
    await p.waitForTimeout(s.gap ?? 2500);
    if ([].concat(s.js).length > 1) await p.screenshot({ path: `${dir}/${s.n}-${i}.png`, timeout: 90000 });
  }
  await p.screenshot({ path: `${dir}/${s.n}.png`, timeout: 90000 });
  console.log(s.n, 'ok');
  await p.close();
}
await b.close();
