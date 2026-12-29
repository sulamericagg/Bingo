// Compara a estrada do Garimpo e da demonstração entre duas pastas do projeto (antes e depois).
//   node scripts/dev/neutro.mjs <raiz> <pasta de saída>     (rode uma vez por raiz e compare soma e fotos)
import { build } from 'esbuild';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , raiz, out] = process.argv;
mkdirSync(out, { recursive: true });
const dir = mkdtempSync(join(tmpdir(), 'neutro-'));
const du = Object.fromEntries(['.png', '.svg', '.woff2', '.woff', '.ogg', '.mp3', '.webp'].map((k) => [k, 'dataurl']));
await build({ entryPoints: [new URL('./neutro.ts', import.meta.url).pathname], bundle: true, format: 'esm', outdir: dir, alias: { jogo: resolve(raiz, 'src') }, define: { 'import.meta.env.DEV': 'true', 'import.meta.env.BASE_URL': '"/"', 'import.meta.env': '{}' }, loader: du, logLevel: 'error', external: ['/fonts/*'] });
writeFileSync(join(dir, 'index.html'), '<!doctype html><meta charset=utf-8><style>body{margin:0}</style><body><script type=module src=neutro.js></script>');
const sv = createServer((q, r) => { const f = q.url === '/' ? 'index.html' : q.url === '/neutro.js' ? 'neutro.js' : null; if (!f) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': f.endsWith('js') ? 'text/javascript' : 'text/html' }); r.end(readFileSync(join(dir, f))); });
await new Promise((ok) => sv.listen(0, '127.0.0.1', ok));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const p = await b.newPage({ viewport: { width: 915, height: 412 } });
  p.setDefaultTimeout(200000);
  p.on('pageerror', (e) => console.log('erro', e.message.slice(0, 300)));
  // relógio e sorteio parados: a mesma foto duas vezes
  await p.addInitScript(() => { let s = 1; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647); let t = 1e6; performance.now = () => (t += 0.05); Date.now = () => 1.7e12; });
  await p.goto(`http://127.0.0.1:${sv.address().port}/`);
  await p.waitForFunction(() => window.__n);
  const casos = [['garimpo', 12345, 6, 900, 2], ['garimpo', 777, 6, 2600, 1], ['demo', 4242, 21, 700, 2], ['demo', 99, 34, 5200, 2]];
  for (const c of casos) {
    const q = await p.evaluate((a) => window.__n(...a), c);
    console.log(JSON.stringify(q));
    await p.screenshot({ path: `${out}/${c[0]}-${c[1]}.png` });
  }
} finally { await b.close(); sv.close(); }
