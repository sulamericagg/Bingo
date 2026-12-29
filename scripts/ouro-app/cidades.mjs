/* TABELA DE CIDADES DO SERVIDOR (server/ouro-br<N>.json), tirada do mapa do jogo.
 *   node scripts/ouro-app/cidades.mjs          escreve a tabela do mapa de agora
 *   node scripts/ouro-app/cidades.mjs --check  só confere (test-ouro-mural.mjs também confere) */
import { build } from 'esbuild';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const out = join(mkdtempSync(join(tmpdir(), 'ouro-cid-')), 'm.mjs');
await build({ entryPoints: ['src/ouro-app/brasil/mapa.ts'], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', loader: { '.webp': 'empty', '.css': 'empty', '.png': 'empty', '.woff2': 'empty' }, define: { 'import.meta.env.DEV': 'false', 'import.meta.env.BASE_URL': '"/"' } });
globalThis.location ??= { search: '' };
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { mapa } = await import(out);
const n = mapa.cidades.length;
const km = mapa.cidades.map((_, a) => mapa.cidades.map((_, b) => (a === b ? 0 : (mapa.km(a, b) || 0))));
const t = { cidades: mapa.cidades.map((c) => c.nome), regiao: mapa.cidades.map((_, i) => mapa.regiao(i)), km };
const txt = `{"cidades":${JSON.stringify(t.cidades)},\n"regiao":${JSON.stringify(t.regiao)},\n"km":[\n${km.map((l) => JSON.stringify(l)).join(',\n')}]}\n`;
const f = `server/ouro-br${n}.json`;
const igual = existsSync(f) && readFileSync(f, 'utf8') === txt && [0, 13, 107, 489, 3000].every((k) => mapa.dirige(k) === Math.round((k / 20 + 0.7) * 10) / 10);
if (process.argv.includes('--check')) {
  console.log(igual ? `✓ ${f} igual ao mapa do jogo` : `✗ ${f} diferente do mapa do jogo: rode node scripts/ouro-app/cidades.mjs`);
  process.exit(igual ? 0 : 1);
}
writeFileSync(f, txt);
console.log(f, n, 'cidades,', txt.length, 'bytes, regiões', [...new Set(t.regiao)].join('/'), '— 0 km entre regiões:', km[0][22]);
