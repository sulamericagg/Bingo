// Fotografa o elenco fixo e guarda em src/3d/people/retratos/<id>.webp. Uso, com o vite aberto numa porta livre:
//   QA_URL=http://127.0.0.1:5377/ node scripts/people/retratos.mjs [ids...]
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, URL as BASE } from '../qa/lib.mjs';
const ids = process.argv.slice(2);
const out = new URL('../../src/3d/people/retratos/', import.meta.url);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage();
p.on('pageerror', (e) => console.log('[erro]', e.message));
await p.goto(BASE + 'dev-gente.html');
await p.waitForFunction(() => window.G, null, { timeout: 40000 });
const all = await p.evaluate(() => window.G.DRIVERS.map((d) => d.id));
let tot = 0;
for (const id of ids.length ? ids : all) {
  const s = await p.evaluate(async (id) => {
    const a = new Uint8Array(await (await window.G.shoot(window.G.DRIVERS.find((d) => d.id === id).look)).arrayBuffer());
    let t = '';
    for (const v of a) t += String.fromCharCode(v);
    return btoa(t);
  }, id);
  const f = Buffer.from(s, 'base64');
  writeFileSync(new URL(id + '.webp', out), f);
  tot += f.length;
  console.log(id, f.length);
}
console.log('total', tot);
await b.close();
