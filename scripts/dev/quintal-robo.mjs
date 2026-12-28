// Equilíbrio do Cadê o Quintal?: um robô joga a regra pura (sem tela) e mostra a linha do tempo de compras.
//   node scripts/dev/quintal-robo.mjs [minutos] [habilidade 0..1] [lotes: casa,flora,campo]
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [min = '40', skill = '0.7', lots = 'casa'] = process.argv.slice(2);
const r = await build({ stdin: { contents: `export * from './sim'; export * from './robo'; export * from './data'; export * from './field';`, resolveDir: 'src/games/quintal/sim', loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
const f = join(mkdtempSync(join(tmpdir(), 'qt-')), 'q.mjs');
writeFileSync(f, r.outputFiles[0].text);
const m = await import(pathToFileURL(f).href);
const mmss = (t) => `${String(Math.floor(t / 60)).padStart(2)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const s = m.newSave();
let base = 0;
let last = 0;
const gaps = [];
for (const id of lots.split(',')) {
  const sim = new m.Sim(s);
  if (s.lot !== id) sim.travel(id);
  let end = 0;
  m.runRobo(sim, {
    max: +min * 60 - base, skill: +skill,
    log: ({ t, what }) => {
      end = t;
      const T = base + t;
      if (what.startsWith('comprou')) { gaps.push(T - last); last = T; }
      console.log(`${mmss(T)}  ${what.padEnd(34)} $${Math.floor(s.money)}  ${(sim.f.cleanAll() * 100).toFixed(0)}%`);
    },
  });
  base += end;
  const d = sim.deliver();
  const js = JSON.stringify(sim.store());
  console.log(`-- ${id}: ${mmss(end)} min, entrega ${JSON.stringify(d)}, save ${(js.length / 1024).toFixed(1)} KB, ganho total ${Math.floor(s.earned)}`);
  // conferência: salvar e abrir dá o mesmo mapa
  const all = (x) => Array.from({ length: x.f.bver.length }, (_, b) => x.f.hash(b)).join();
  const h0 = all(sim);
  if (h0 !== all(new m.Sim(m.cleanSave(JSON.parse(js))))) console.log('!! save não bate');
}
gaps.sort((a, b) => a - b);
console.log(`compras ${gaps.length} · intervalo mediano ${mmss(gaps[gaps.length >> 1] || 0)} · p90 ${mmss(gaps[Math.floor(gaps.length * 0.9)] || 0)} · maior ${mmss(gaps.at(-1) || 0)}`);
