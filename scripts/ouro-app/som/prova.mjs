// Prova do som do Ouro Truck, sem tela.  node scripts/ouro-app/som/prova.mjs <pasta> [motores|batidas|passagem|custo|todos]
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from '../../qa/lib.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const [pasta = '/tmp/som', oque = 'todos'] = process.argv.slice(2);
mkdirSync(pasta, { recursive: true });
const js = (await build({ entryPoints: [join(AQUI, 'prova.ts')], bundle: true, write: false, format: 'iife', minify: true, target: 'es2020', define: { __TESTE__: 'false', 'import.meta.url': '"http://127.0.0.1/"' }, loader: { '.mp3': 'empty' } })).outputFiles[0].text;
const sv = createServer((q, r) => (r.setHeader('Content-Type', q.url === '/p.js' ? 'text/javascript' : 'text/html'), r.end(q.url === '/p.js' ? js : '<script src="/p.js"></script>'))).listen(0, '127.0.0.1');
await new Promise((q) => sv.once('listening', q));
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage();
p.on('console', (m) => console.log('[pagina]', m.text()));
p.on('pageerror', (e) => console.log('[erro]', e.message));
await p.goto(`http://127.0.0.1:${sv.address().port}/`);
const grava = async (nome, f, ...a) => {
  const t0 = Date.now();
  const x = await p.evaluate(([f, a]) => window[f](...a), [f, a]);
  writeFileSync(join(pasta, nome), Buffer.from(x, 'base64'));
  console.log('gravou', nome, ((Date.now() - t0) / 1000).toFixed(1) + ' s');
};
const quer = (k) => oque === 'todos' || oque === k;
if (quer('motores')) {
  await grava('motores.wav', 'motores', ['carcara', 'cometa', 'bicudo', 'coronel']);
  await grava('motores2.wav', 'motores', ['toco', 'trovao']);
  for (const k of ['celular', 'seco']) await grava(`trovao-${k}.wav`, 'motores', ['trovao'], k);
}
if (quer('batidas')) await grava('batidas.wav', 'batidas');
if (quer('passagem')) await grava('passagem.wav', 'passagem');
if (quer('custo')) console.log('custo, % de um núcleo:', JSON.stringify(await p.evaluate(() => window.custo())));
await b.close();
sv.close();
