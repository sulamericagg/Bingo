// Molde leve do elenco para a gente de beira de estrada: src/ouro-app/brasil/molde.bin
// Uso, com o vite aberto:  QA_URL=http://localhost:5377/ node scripts/people/molde.mjs
import { writeFileSync } from 'node:fs';
import { chromium, URL as BASE } from '../qa/lib.mjs';
const raiz = new URL('../../', import.meta.url);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage();
p.on('pageerror', (e) => console.log('[erro]', e.message));
p.on('console', (m) => /\dv \d/.test(m.text()) && console.log(m.text()));
await p.goto(BASE + 'dev-gente.html', { waitUntil: 'commit' });
await p.setContent('<body></body>');
await p.addScriptTag({ type: 'module', url: `${BASE}@fs${raiz.pathname}src/3d/people/molde-dev.ts` });
await p.waitForFunction(() => window.MD, null, { timeout: 60000 });
const d = Buffer.from(await p.evaluate(() => window.MD.tudo()), 'base64');
writeFileSync(new URL('src/ouro-app/brasil/molde.bin', raiz), d);
console.log('molde.bin', d.length);
await b.close();
