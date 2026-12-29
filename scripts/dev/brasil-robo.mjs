// Monta e roda o robô da estrada (brasil-robo.ts) no Node.  CEU=rain para chuva · TONS=34 para carga pesada · JUNTO=3 processos
import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const args = process.argv.slice(2);
if (args[0] === '--um') {
  globalThis.document ??= { createElement: () => ({ getContext: () => new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === 'createImageData' || k === 'getImageData' ? (w, h) => ({ data: new Uint8ClampedArray(4 * (w || 1) * (h || 1)) }) : () => ({ addColorStop() {} })) }), style: {} }), createElementNS: () => ({ style: {} }), documentElement: { lang: 'pt-BR' } };
  globalThis.location ??= { search: '' };
  const M = await import(pathToFileURL(args[1]).href);
  const id = (q) => M.CIDADES_ABERTAS.indexOf(q);
  if (args[2] === 'cadeia') console.log(JSON.stringify(M.cadeia(+(process.env.CADEIA ?? 12)).map(([a, b]) => `${M.CIDADES_ABERTAS[a]}-${M.CIDADES_ABERTAS[b]}`)));
  else if (args[2] === 'lista') console.log(JSON.stringify(M.ligacoes().map(([a, b]) => `${M.CIDADES_ABERTAS[a]}-${M.CIDADES_ABERTAS[b]}`)));
  else for (const q of args.slice(2)) { const [a, b] = q.split('-'); console.log(JSON.stringify(M.dirige(id(a), id(b), process.env.CEU ?? 'clear', +(process.env.TONS ?? 24)))); }
  process.exit(0);
}
const dir = mkdtempSync(join(tmpdir(), 'robo-'));
await build({ entryPoints: ['scripts/dev/brasil-robo.ts'], bundle: true, format: 'esm', platform: 'node', outfile: join(dir, 'robo.mjs'), define: { 'import.meta.env.DEV': 'false', 'import.meta.env': '{}' }, loader: { '.css': 'empty', '.webp': 'empty', '.png': 'empty', '.json': 'json' }, logLevel: 'error' });
const um = (l) => new Promise((ok) => { let s = ''; const p = spawn(process.execPath, [process.argv[1], '--um', join(dir, 'robo.mjs'), ...l]); p.stdout.on('data', (d) => (s += d)); p.stderr.on('data', (d) => process.stderr.write(d)); p.on('close', () => ok(s)); });
// CADEIA=12: fretes encadeados, só ida, conferindo que o pátio de chegada é o de saída do seguinte
const cad = process.env.CADEIA ? JSON.parse(await um(['cadeia'])) : null;
const L = cad ?? (args.length ? args : JSON.parse(await um(['lista'])));
const todos = cad ?? L.flatMap((q) => (process.env.IDA ? [q] : [q, q.split('-').reverse().join('-')]));
const feitos = new Map();
let mal = 0; let km = 0; let dir1 = 0;
const fila = [...todos];
await Promise.all(Array.from({ length: +(process.env.JUNTO ?? 3) }, async () => {
  while (fila.length) {
    const nome = fila.shift();
    const s = (await um([nome])).trim();
    if (!s) { mal++; continue; }
    const r = JSON.parse(s);
    feitos.set(nome, r);
    if (!r.ok) mal++;
    km += r.km; dir1 += r.dirige;
    console.log(`${r.ok ? '✓' : '✗'} ${r.de} → ${r.para}: ${r.km} km de placa, ${r.dirige} km dirigidos em ${r.min} min${r.terra ? `, ${r.terra}% terra` : ''}, ${r.pontes} pontes${r.madeira ? ` (${r.madeira} de madeira)` : ''}${r.balsas ? `, ${r.balsas} balsa` : ''}, rampa ${r.rampa}%${r.ok ? '' : ' — ' + r.erros.join('; ')}`);
  }
}));
console.log(`${todos.length} viagens, ${mal} com erro; ${Math.round(km)} km de placa, ${Math.round(dir1)} km dirigidos`);

// o mesmo pátio nas duas pontas (até 45 m de diferença: na pista dupla ele é visto do outro lado do canteiro)
const pat = {};
for (const r of feitos.values()) for (const k of [r.sai, r.chega]) { const [id] = k.split(' '); (pat[id] ??= new Set()).add(k); }
for (const [id, q] of Object.entries(pat)) { const l = [...q].map((k) => k.split(' ')); const d = Math.max(0, ...l.flatMap((a) => l.map((b) => (id === 'simples' ? 0 : Math.hypot(a[1] - b[1], a[2] - b[2]) + (a[3] === b[3] ? 0 : 1000))))); console.log(d > 45 ? 'PÁTIO DIFERENTE' : 'pátio igual', id, Math.round(d) + ' m', id === 'simples' ? [...q].join(', ') : ''); }
process.exit(mal ? 1 : 0);
