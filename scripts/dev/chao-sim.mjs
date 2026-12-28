// Chão vivo × veículo, sem tela: atoleiro prende o caminhão carregado e cada conserto solta.
//   node scripts/dev/chao-sim.mjs [v]      (v = mostra cada corrida)
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(mkdtempSync(join(tmpdir(), 'chao-')), 'sim.mjs');
await build({ stdin: { contents: `export * from './src/3d/ground'; export * from './src/3d/vehicle'; export * as SP from './src/games/garimpo/viagem/specs'; export * as THREE from 'three';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
const { GroundField, GroundNet, FILL, Vehicle, LiveDrive, Train, SP, THREE } = await import(pathToFileURL(out).href);
const V = process.argv.includes('v');
const DT = 1 / 60;
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** pista reta em z com atoleiro de `len` m a partir de z = 40; inclina para x (a vala escoa para lá) */
const track = (wet, len = 14, soft = 0.62) => ({
  w: 64, d: 128,
  height: (x, z) => 10 - 0.35 * ss(0, 3, z - 38) * ss(0, 3, 42 + len - z) - Math.max(0, x - 38) * 0.12,
  soil(x, z, o) {
    const k = ss(0, 1.5, z - 40) * ss(0, 1.5, 40 + len - z) * ss(0, 1.5, x - 24) * ss(0, 1.5, 40 - x);
    o.soft = soft * k; o.wet = 0.18 + (wet - 0.18) * Math.min(1, k * 2); o.firm = 0.85 - 0.7 * Math.min(1, k * 2);
    o.sand = 0.05; o.grav = 0.05; o.veg = x < 26 || x > 38 ? 1 : 0;
  },
});
function rig(kind, g) {
  const T = new LiveDrive(g);
  if (kind === '6x4') {
    const v = new Vehicle(SP.TIPPER_SPEC); v.setLoad(12500); v.place(32, 24, 0, T);
    return { T, v, head: v, step: (c) => v.step(DT, T, c) };
  }
  const v = new Vehicle(SP.SEMI_SPEC); const t = new Vehicle(SP.LOW_SPEC); t.setLoad(19000);
  const tr = new Train(v);
  tr.attach(t, new THREE.Vector3(0, SP.FIFTH.y - SP.SEMI_COM.y, SP.FIFTH.z - SP.SEMI_COM.z), new THREE.Vector3(0, SP.FIFTH.y - SP.LOW_COM.y, SP.LOW_LEN - SP.LOW_COM.z));
  v.place(32, 26, 0, T); tr.align(T);
  return { T, v, head: v, tr, step: (c) => tr.step(DT, T, c) };
}
/** acelera reto até passar de `goal` ou ficar `stuckT` s sem sair do lugar */
function run(kind, g, o = {}) {
  const r = rig(kind, g);
  const v = r.v;
  v.input.tyre = o.tyre ?? 1; v.input.pressure = o.pressure ?? 1; v.input.diff = true; v.input.mode4 = o.mode4 ?? 2;
  for (let i = 0; i < 90; i++) r.step(true);
  let last = v.pos.z, lt = 0, t = 0, sunk = 0, bend = 0;
  const goal = 40 + (o.len ?? 14) + (kind === '6x4' ? 8 : 18);
  for (; t < 60; t += DT) {
    v.input.gas = 1; v.input.steer = Math.max(-1, Math.min(1, (v.pos.x - 32) * 0.25 + Math.sin(v.yaw()) * 1.8));
    r.step(true); g.step(DT, [v.pos.x, v.pos.z]);
    sunk = Math.max(sunk, v.sunk); if (r.tr) bend = Math.max(bend, Math.abs(r.tr.bend()));
    if (v.pos.z > goal) break;
    if (v.pos.z > last + 0.35) { last = v.pos.z; lt = t; }
    if (t - lt > (o.stuckT ?? 9)) break;
  }
  const ok = v.pos.z > goal;
  if (V) console.log(`   ${kind} ${ok ? 'passou' : 'PRESO'} z=${v.pos.z.toFixed(1)} t=${t.toFixed(1)}s afundou=${sunk.toFixed(2)} dobra=${bend.toFixed(2)} y=${v.pos.y.toFixed(2)} v=${v.speed.toFixed(2)} up=${new THREE.Vector3(0, 1, 0).applyQuaternion(v.q).y.toFixed(2)}`);
  return { ok, t, z: v.pos.z, sunk, r };
}
let bad = 0;
const check = (n, c, x = '') => { console.log(`${c ? 'ok  ' : 'ERRO'} ${n} ${x}`); if (!c) bad++; };
const fresh = (wet, len, soft) => { const g = new GroundField(track(wet, len, soft)); g.sun = 0; return g; };
const area = (f, len = 14) => { for (let z = 39.5; z <= 41 + len; z += 0.6) for (let x = 29.6; x <= 34.4; x += 0.6) f(x, z); };
const N = Math.ceil((1.5 + 14) / 0.6 + 0.01) * 9;

for (const kind of ['6x4', 'prancha']) {
  console.log(`\n== ${kind}`);
  const wets = [0.2, 0.4, 0.5, 0.6, 0.7, 0.8, 0.95].map((w) => [w, run(kind, fresh(w)).ok]);
  console.log('   umidade:', wets.map(([w, ok]) => `${w}${ok ? '✓' : '✗'}`).join(' '));
  check('seco passa', wets[0][1]); check('encharcado (0,95) prende', !wets.at(-1)[1]);
  check('sem voltar atrás (mais úmido nunca é mais fácil)', wets.every(([, ok], i) => !i || wets[i - 1][1] || !ok));
  const fix = {
    'brita misturada': (g) => { area((x, z) => g.pour(x, z, 0.09, 0.8, FILL.gravel)); area((x, z) => g.stir(x, z, 0.7, 0.8)); return N * 0.09; },
    'areia misturada': (g) => { area((x, z) => g.pour(x, z, 0.16, 0.8, FILL.sand)); area((x, z) => g.stir(x, z, 0.7, 0.8)); return N * 0.16; },
    'tirar o barro e pôr terra seca': (g) => { let v = 0; for (let k = 0; k < 4; k++) area((x, z) => (v += g.dig(x, 9.1, z, 0.7, 1))); area((x, z) => g.pour(x, z, 0.14, 0.8, FILL.earth)); area((x, z) => g.tamp(x, z, 0.8, 0.8)); return v; },
    'esteira de toras': (g) => { for (let z = 39.6; z < 51; z += 0.42) g.layLog(29.4, z, 34.6, z, 0.18); return 0; },
    'vala que escoa (3 min)': (g) => { for (let k = 0; k < 3; k++) for (const vx of [28.6, 32, 35.4]) for (let z = 39; z <= 51; z += 0.4) g.dig(vx, 8.85, z, 0.32, 1); for (let k = 0; k < 3; k++) for (const vz of [41, 45, 49]) for (let x = 28.4; x <= 48; x += 0.35) g.dig(x, 8.8 - Math.max(0, x - 34) * 0.13, vz, 0.32, 1); for (let t = 0; t < 180; t += 0.1) g.step(0.1, [34, 45]); for (const vx of [28.6, 32, 35.4]) for (let z = 39; z <= 51; z += 0.4) g.pour(vx, z, 0.1, 0.45, FILL.earth); for (const vz of [41, 45, 49]) for (let x = 28.4; x <= 40; x += 0.35) g.pour(x, vz, 0.09, 0.4, FILL.earth); area((x, z) => g.tamp(x, z, 0.8, 0.8)); return 0; },
    'esperar secar (1 sol forte)': (g) => { g.sun = 1; g.skip(g.drySecs * 0.75); return 0; },
  };
  for (const [n, f] of Object.entries(fix)) {
    const g = fresh(0.95); const vol = f(g); const r = run(kind, g);
    check(n + ' solta', r.ok, `(${r.t.toFixed(0)} s, afundou ${r.sunk.toFixed(2)} m${vol ? `, ${vol.toFixed(1)} m³` : ''})`);
  }
  // aterro jogado por cima, sem misturar, ajuda menos que misturado
  const p = (mix) => { const g = fresh(0.95); area((x, z) => g.pour(x, z, 0.07, 0.8, FILL.gravel)); if (mix) area((x, z) => g.stir(x, z, 0.7, 0.8)); return g.pass(32, 45); };
  check('misturar vale mais que só jogar', p(true) > p(false), `${p(false).toFixed(2)} → ${p(true).toFixed(2)}`);
}
// esteira passa onde o pneu prende
{
  const g = fresh(0.95); const T = new LiveDrive(g); const v = new Vehicle(SP.EXC_SPEC); v.place(32, 36, 0, T); let t = 0;
  for (; t < 60 && v.pos.z < 55; t += DT) { v.input.gas = 1; v.input.steer = (v.pos.x - 32) * 0.4 + Math.sin(v.yaw()); v.step(DT, T, true); g.step(DT, [v.pos.x, v.pos.z]); }
  check('escavadeira atravessa o atoleiro', v.pos.z >= 55, `(${t.toFixed(0)} s, afundou ${v.sunk.toFixed(2)})`);
}
// chuva encharca, volume se conserva, save e rede reproduzem o chão
{
  const g = fresh(0.4); g.rain = 1; g.skip(200); const s = {}; g.soilAt(32, 45, s); check('chuva encharca', s.wet > 0.75, s.wet.toFixed(2));
  const a = fresh(0.8); const vol = a.dig(32, 9.2, 45, 1, 9); const m = (x) => { let q = 0; for (const b of x.live) for (let i = 0; i < 1024; i++) q += b.h[i]; return q / 16; }; const m0 = m(a); a.pour(32, 45, vol, 1, a.out); check('cavar e devolver conserva o volume', Math.abs(m(a) - m0 - vol) < 1e-3, `${vol.toFixed(2)} m³`);
  const b = fresh(0.95); const nb = new GroundNet(b); const c = fresh(0.95); const nc = new GroundNet(c); run('6x4', b); let bytes = 0, n = 0; for (let k = 0; k < 400; k++) { const p = nb.pack(); if (!p) break; bytes += p.length; n++; nc.apply(p); }
  let e = 0; for (let z = 30; z < 55; z += 0.5) for (let x = 28; x < 36; x += 0.5) e = Math.max(e, Math.abs(b.heightAt(x, z) - c.heightAt(x, z))); check('rede reproduz', e < 0.05, `erro ${(e * 100).toFixed(1)} cm, ${(bytes / 1024).toFixed(0)} KB em ${n} pacotes`);
  const sv = b.save(); const d = fresh(0.95); d.load(sv); e = 0; for (let z = 30; z < 55; z += 1) for (let x = 28; x < 36; x += 1) e = Math.max(e, Math.abs(b.heightAt(x, z) - d.heightAt(x, z))); check('save reproduz', e < 0.25, `erro ${(e * 100).toFixed(0)} cm, ${(sv.length / 1024).toFixed(0)} KB`);
}
// custo
{
  const g = fresh(0.95); const r = rig('prancha', g); r.v.input.gas = 0.5; const t0 = performance.now(); let n = 0;
  for (; n < 1800; n++) { r.step(true); g.step(DT, [r.v.pos.x, r.v.pos.z]); }
  console.log(`\ncusto: ${((performance.now() - t0) / n).toFixed(3)} ms por passo (cavalo + prancha + chão), ${g.live.length} blocos vivos`);
}
console.log(bad ? `\n${bad} erro(s)` : '\ntudo certo'); process.exit(bad ? 1 : 0);
