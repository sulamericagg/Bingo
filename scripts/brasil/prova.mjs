// Percorre a rede de rodovias inteira pelas regras do jogo e diz a porcentagem de amostras sem defeito.
//   node scripts/brasil/prova.mjs 20 | 5 | pares
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const modo = process.argv[2] ?? '20';
const dir = mkdtempSync(join(tmpdir(), 'prova-'));
await build({ entryPoints: [new URL('./prova.ts', import.meta.url).pathname], bundle: true, format: 'esm', platform: 'node', outfile: join(dir, 'prova.mjs'), define: { 'import.meta.env.DEV': 'true', 'import.meta.env.BASE_URL': '"/"', 'import.meta.env': '{}' }, loader: Object.fromEntries(['.png', '.svg', '.woff2', '.woff', '.ogg', '.mp3', '.webp', '.css'].map((k) => [k, 'empty'])), logLevel: 'error' });
globalThis.window ??= globalThis;
// a prova só faz conta: o que pede tela recebe um faz de conta
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4) : nada), apply: () => nada, set: () => true });
globalThis.document ??= { createElement: () => ({ style: {}, width: 1, height: 1, getContext: () => nada }), createElementNS: () => ({ style: {} }), addEventListener() {}, documentElement: { style: {}, dataset: {} } };
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.addEventListener ??= () => {};
globalThis.location ??= { search: '', href: 'http://localhost/' };
const { prova } = await import(pathToFileURL(join(dir, 'prova.mjs')).href);
const t = Date.now();
const { contas, erros } = prova(modo);
const a = contas.reduce((s, c) => s + c.amostras, 0);
const b = contas.reduce((s, c) => s + c.boas, 0);
const por = {};
for (const e of erros) (por[e.que] ??= []).push(`${e.onde} s=${e.s} (${e.v})`);
for (const [k, l] of Object.entries(por).sort((x, y) => y[1].length - x[1].length)) console.log(`✗ ${k}: ${l.length} viagens — ${l.slice(0, 4).join(' · ')}`);
for (const c of contas.filter((c) => c.boas < c.amostras).sort((x, y) => x.boas / x.amostras - y.boas / y.amostras).slice(0, 8)) console.log(`  ${c.nome}: ${((100 * c.boas) / c.amostras).toFixed(1)}%`);
console.log(`${modo}: ${contas.length} viagens, ${Math.round(contas.reduce((s, c) => s + c.L, 0) / 1000)} km dirigidos, ${a} amostras, ${b} boas = ${((100 * b) / a).toFixed(2)}%  (${Math.round((Date.now() - t) / 1000)} s)`);
process.exit(b === a && !erros.length ? 0 : 1);
