// Regras da estrada sem tela: faixa pela visão, trânsito e sinistro.
//   node scripts/dev/estrada-sim.mjs faixa|transito|sinistro [cidades,separadas]
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(mkdtempSync(join(tmpdir(), 'estrada-')), 'sim.mjs');
await build({ stdin: { contents: `export * from './src/ouro-app/brasil'; export * from './src/3d/road/faixa'; export * from './src/3d/road/traffic'; export * from './src/3d/road/choque'; ${process.env.VELHO ? "export { Traffic as Velho } from './src/3d/road/_velho';" : ''} export { Rig } from './src/3d/vehicle/rig'; export { Feel } from './src/3d/vehicle/feel'; export { Solids } from './src/3d/road/solids'; export { lotAt } from './src/games/ouro/company/market'; export { useTowns } from './src/games/ouro/freight'; export { mapa } from './src/ouro-app/brasil/mapa'; export * as THREE from 'three';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', define: { 'import.meta.env.DEV': 'false', 'import.meta.env': '{}', 'import.meta.glob': 'Object' }, loader: { '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl', '.woff2': 'dataurl', '.ogg': 'dataurl', '.mp3': 'dataurl' } });
const mudo = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'measureText' ? () => ({ width: 100 }) : mudo), apply: () => mudo, set: () => true });
globalThis.document ??= { createElement: () => ({ getContext: () => mudo, style: {}, addEventListener() {} }), createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, documentElement: { style: {} } };
globalThis.window ??= globalThis; globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {}; globalThis.Image ??= class {}; globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const M = await import(pathToFileURL(out).href);
const MODE = process.argv[2] ?? 'faixa';
const IDS = (process.argv[3] ?? 'livramento,rosario,santamaria,poa').split(',');
let bad = 0;
const check = (n, c, x = '') => { console.log(`${c ? 'ok  ' : 'ERRO'} ${n} ${x}`); if (!c) bad++; };
const t0 = performance.now();
const { road, rota, lugares } = M.viagem(IDS, 20, 0, 7);
console.log(`estrada de ${(road.L / 1000).toFixed(1)} km montada em ${(performance.now() - t0).toFixed(0)} ms`);

if (MODE === 'faixa') {
  const n = [0, 0, 0, 0]; let errada = 0, curta = 0, run = 0; const F = road.faixas; const lens = [];
  for (let s = 0; s < road.L; s += 10) {
    n[F.tinta(s)]++;
    for (const w of [1, -1]) if (F.pode(s, w)) for (let d = 20; d <= 220; d += 20) if (!M.enxerga(road, s, s + d * w, 1.25, 1.25, 12)) { errada++; break; }
    if (F.pode(s, 1)) run += 10; else { if (run) { lens.push(run); if (run < 150) curta++; } run = 0; }
  }
  const T = n.reduce((a, b) => a + b); const pc = (k) => Math.round((n[k] / T) * 100) + '%';
  console.log(`só pontilhada ${pc(0)} · contínua nossa ${pc(1)} · dupla ${pc(2)} · contínua deles ${pc(3)} · maior trecho livre ${Math.max(...lens)} m`);
  check('toda pontilhada tem visão de 220 m', !errada, `${errada}`);
  check('nenhuma pontilhada menor que 150 m', !curta, `${curta}`);
  check('há os quatro desenhos', n.every((q) => q > 0), n.join());
  const pl = lugares.sinais.filter((q) => q.a === 'naoPassa');
  check('placa de proibido só onde a faixa fecha', pl.length > 3 && pl.every((q) => !F.pode(q.s, 1)), `${pl.length} placas`);
  // o desenho não depende de por onde se começou a olhar
  const b = M.viagem(IDS, 20, 9000, 7).road; let dif = 0;
  for (let s = road.L; s > 0; s -= 10) if (b.faixas.tinta(s) !== F.tinta(s)) dif++;
  check('mesma faixa em outro aparelho que abre a viagem no meio', !dif, `${dif}`);
}
if (MODE === 'corpos') await (await import('./estrada-sim-corpos.mjs')).default({ M, road, check }); else if (MODE !== 'faixa') await (await import('./estrada-sim-regras.mjs')).default({ M, road, rota, check, MODE });
console.log(bad ? `${bad} ERRO(S)` : 'tudo certo'); process.exit(bad ? 1 : 0);
