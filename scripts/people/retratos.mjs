// Fotos de perfil dos 50 motoristas: um atlas só, src/3d/people/retratos/elenco.webp (10 por linha, na ordem do elenco).
// Uso, com o vite aberto (qualquer APP):  QA_URL=http://127.0.0.1:5377/ node scripts/people/retratos.mjs [--so=0,3] [--corpos=2,8] [--pasta=/tmp/x]
//   --so      fotografa só estes e grava PNG solto na pasta, sem mexer no atlas
//   --corpos  corpo inteiro destes, lado a lado, em corpos.png na pasta
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, URL as BASE } from '../qa/lib.mjs';
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];
const lista = (k) => arg(k)?.split(',').map(Number);
const pasta = arg('pasta') ?? '/tmp/retratos';
mkdirSync(pasta, { recursive: true });
const raiz = new URL('../../', import.meta.url);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage();
p.on('pageerror', (e) => console.log('[erro]', e.message));
await p.goto(BASE, { waitUntil: 'commit' });
await p.setContent('<body></body>');
await p.addScriptTag({ type: 'module', url: `${BASE}@fs${raiz.pathname}src/3d/people/foto-elenco.ts` });
await p.waitForFunction(() => window.F, null, { timeout: 90000 });
const grava = (f, s) => { const d = Buffer.from(s.split(',')[1], 'base64'); writeFileSync(f, d); console.log(String(f), d.length); };
const corpos = lista('corpos'), so = lista('so');
if (corpos) grava(`${pasta}/corpos.png`, await p.evaluate((l) => window.F.corpos(l), corpos));
if (so) for (const n of so) grava(`${pasta}/${n}.png`, await p.evaluate((n) => window.F.um(n), n));
if (!so && !corpos) {
  const n = await p.evaluate(() => window.F.total);
  for (let i = 0; i < n; i++) await p.evaluate((i) => window.F.poe(i), i).catch((e) => console.log('falhou', i, e.message));
  grava(`${pasta}/folha.jpg`, await p.evaluate(() => window.F.folha()));
  grava(new URL('src/3d/people/retratos/elenco.webp', raiz), await p.evaluate(() => window.F.atlas(480000)));
}
await b.close();
