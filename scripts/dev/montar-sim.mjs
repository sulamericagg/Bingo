// Montar máquinas, sem tela: regras de encaixe, formato salvo e 2 minutos de volante por projeto pronto.
//   node scripts/dev/montar-sim.mjs [id] [v]
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(mkdtempSync(join(tmpdir(), 'montar-')), 'sim.mjs');
await build({ stdin: { contents: `export * from './src/3d/builder/index'; export * as GR from './src/3d/builder/grid'; export * as THREE from 'three';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', loader: { '.css': 'empty' } });
const B = await import(pathToFileURL(out).href);
const { READY, ready, Machine, analyze, pack, unpack, toWire, fromWire, place, removeAt, newDesign, kind, snap, check, Grid, mirrorPart, link, GR, THREE, PARTS, bill, cloneDesign, canDrive } = B;
const V = process.argv.includes('v');
const only = process.argv.slice(2).find((a) => a !== 'v');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('  FALHOU', m); } else if (V) console.log('  ok', m); };

/* ---------- grade ---------- */
const keys = new Set(GR.ROT.map((m) => m.join()));
ok(keys.size === 24, '24 giros diferentes');
for (let r = 0; r < 24; r++) {
  const q = new THREE.Quaternion(...GR.quat(r));
  const v = new THREE.Vector3(1, 2, 3).applyQuaternion(q);
  const w = GR.apply(r, [1, 2, 3]);
  ok(Math.hypot(v.x - w[0], v.y - w[1], v.z - w[2]) < 1e-6, 'quaternion do giro ' + r);
  ok(GR.mirrorRot(GR.mirrorRot(r, false), false) === r, 'espelho do espelho ' + r);
}
{
  const d = newDesign('t');
  const e = { e: null };
  ok(place(d, snap(kind('roda'), 0, 4, 0, 2, 0), false, e) === 0, 'roda não pode ser a primeira');
  ok(place(d, { k: kind('base'), x: -1, y: 4, z: 0, r: 0, c: 0, m: 0, ch: 0, b: 0 }, true) === 1, 'peça do meio não duplica');
  ok(place(d, snap(kind('roda'), 0, 4, 1, 2, 0), true) === 2, 'roda entra com o par');
  ok(place(d, snap(kind('roda'), 0, 4, 1, 0, 0), true, e) === 0 && e.e, 'roda em cima não gruda: ' + e.e);
  ok(place(d, snap(kind('bloco'), 0, 4, 3, 4, 0), false) === 1, 'bloco na frente');
  ok(place(d, snap(kind('bloco'), 0, 9, 3, 4, 0), false, e) === 0 && e.e === 'loose', 'bloco solto não entra');
  ok(place(d, snap(kind('bloco'), 0, 4, 3, 4, 0), false, e) === 0 && e.e === 'busy', 'lugar ocupado');
  // junta em cada face: o que vai em cima dela é outro corpo
  for (const dir of [0, 2, 3, 4, 5]) {
    const c = newDesign('j');
    place(c, { k: kind('bloco'), x: 0, y: 5, z: 0, r: 0, c: 0, m: 0, ch: 0, b: 0 }, false);
    const j = snap(kind('rolamento'), 0, 5, 0, dir, 0);
    ok(place(c, j, false) === 1, 'rolamento na face ' + dir);
    const v = GR.DIRS[dir];
    ok(place(c, snap(kind('bloco'), v[0], 5 + v[1], v[2], dir, 0), false) === 1 && c.parts[2].b === 1, 'corpo novo na face ' + dir);
    ok(place(c, snap(kind('bloco'), v[0], 5 + v[1], v[2], dir === 0 ? 2 : 0, 0), false, e) === 0, 'lado da junta não gruda');
    const n = removeAt(c, 1, false);
    ok(n.length === 2 && c.parts.length === 1, 'tirar a junta leva o que estava nela');
  }
}
/* ---------- projetos prontos ---------- */
const hill = (x, z) => 1.1 * Math.sin(x * 0.045) * Math.cos(z * 0.05) + 0.5 * Math.sin(x * 0.13 + 1) * Math.sin(z * 0.11);
const T = {
  heightAt: hill,
  normalAt(x, z, o) { const e = 0.3; return o.set(hill(x - e, z) - hill(x + e, z), 2 * e, hill(x, z - e) - hill(x, z + e)).normalize(); },
  touch(v, i, x, z, o) { o.mu = 0.95; o.wet = 0; o.sink = 0; },
};
// mata: uma árvore a cada ~7 m, sorteio repetível
const trees = [];
{ let s = 77; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 2600; i++) { const x = (rnd() - 0.5) * 380; const z = (rnd() - 0.5) * 380; if (Math.hypot(x, z) > 12) trees.push([x, z, 0.3]); } }
const CEL = 8; const tg = new Map();
trees.forEach((t, i) => { const k = Math.floor(t[0] / CEL) + ',' + Math.floor(t[1] / CEL); tg.set(k, [...(tg.get(k) ?? []), i]); });
const solids = { near(x, z, r, f) { for (let a = Math.floor((x - r) / CEL); a <= Math.floor((x + r) / CEL); a++) for (let b = Math.floor((z - r) / CEL); b <= Math.floor((z + r) / CEL); b++) for (const i of tg.get(a + ',' + b) ?? []) { const t = trees[i]; if (Math.hypot(t[0] - x, t[1] - z) < r + t[2]) f(t[0], t[1], t[2], 99, i); } } };

for (const R of READY) {
  if (only && R.id !== only) continue;
  let d;
  try { d = ready(R.id); } catch (e) { ok(false, String(e.message)); continue; }
  // peça por peça: cada passo é aceito pela regra e o resultado é idêntico
  const h = newDesign(R.id);
  for (const p of d.parts) { const e = { e: null }; if (!place(h, { ...p, b: 0 }, false, e, p.b)) { ok(false, `${R.id} passo ${h.parts.length}: ${PARTS[p.k].id} ${e.e}`); break; } }
  ok(h.parts.length === d.parts.length, R.id + ' montado peça por peça');
  ok(unpack(pack(d)).every((q, i) => Object.keys(q).every((k) => q[k] === d.parts[i][k])), R.id + ' ida e volta do formato curto');
  const w = fromWire(JSON.parse(JSON.stringify(toWire(d))));
  ok(w && w.parts.length === d.parts.length, R.id + ' passa na conferência da rede');
  const s = analyze(d);
  console.log(`${R.id.padEnd(11)} ${String(d.parts.length).padStart(2)} peças · ${String(Math.round(s.mass)).padStart(4)} kg · ${s.wheels.length} rodas · ${s.bodies.length} corpos · carga ${s.cap} · ${pack(d).length} letras · avisos [${s.warn}] · ações [${s.actions.map((a) => a.fn + ':' + a.id)}]`);
  ok(canDrive(s) && !s.warn.length, R.id + ' sem avisos: ' + s.warn);
  // robô: 2 min, com voltas, ré quando prende, comandos ligando e desligando
  const m = new Machine(d);
  m.place(0, 0, 0, T);
  const DT = 1 / 60;
  let dist = 0, top = 0, stuck = 0, maxStuck = 0, low = 99, high = 0, tip = 0, hits = 0, sep = 0, rev = 0, air = 0, maxAir = 0;
  let px = 0, pz = 0, t0 = performance.now(), bas = 0;
  let wp = 0; const way = [[0, 60], [55, 90], [100, 30], [70, -50], [0, -90], [-80, -40], [-90, 50], [-20, 40]];
  const f = new THREE.Vector3(); const a = new THREE.Vector3(); const b = new THREE.Vector3();
  for (let i = 0; i < 120 * 60; i++) {
    const v = m.main;
    const [gx, gz] = way[wp % way.length];
    const dx = gx - v.pos.x; const dz = gz - v.pos.z;
    if (Math.hypot(dx, dz) < 9) wp++;
    f.set(0, 0, 1).applyQuaternion(v.q);
    let err = Math.atan2(dx, dz) - Math.atan2(f.x, f.z);
    err = Math.atan2(Math.sin(err), Math.cos(err));
    // desvia: olha 3 raios à frente
    let best = 0, bs = -1e9;
    const y0 = Math.atan2(f.x, f.z); const look = 5 + Math.abs(v.speed) * 0.9; const hw = Math.max(-m.spec.min[0], m.spec.max[0]) + 0.5;
    for (let k = -5; k <= 5; k++) { const a = k * 0.2; const sx = Math.sin(y0 + a), sz = Math.cos(y0 + a); let free = look;
      solids.near(v.pos.x + sx * look / 2, v.pos.z + sz * look / 2, look / 2 + 2, (x, z, r) => { const rx = x - v.pos.x, rz = z - v.pos.z; const al = rx * sx + rz * sz; if (al > 0 && al < free && Math.abs(rx * sz - rz * sx) < hw + r) free = al; });
      const sc = free - Math.abs(a - err) * 2.2 - Math.abs(a) * 0.5; if (sc > bs) { bs = sc; best = a; } }
    err = best;
    if (rev > 0) { rev -= DT; m.input.gas = 0; m.input.brake = 1; m.input.steer = Math.max(-1, Math.min(1, err * 2)); }
    else { m.input.gas = Math.abs(err) > 0.5 && v.speed > 6 ? 0.2 : 1; m.input.brake = 0; m.input.steer = Math.max(-1, Math.min(1, -err * 2)); }
    if (i % 420 === 300) for (const q of m.spec.actions) m.on.has(q.id) ? m.on.delete(q.id) : m.on.add(q.id);
    const t1 = performance.now();
    m.step(DT, T, true, solids);
    bas += performance.now() - t1;
    if (m.hit > 1) hits++;
    dist += Math.hypot(v.pos.x - px, v.pos.z - pz); px = v.pos.x; pz = v.pos.z;
    top = Math.max(top, v.speed);
    if (Math.abs(v.speed) < 0.4) { stuck += DT; if (stuck > 1.6 && rev <= 0) { rev = 1.7; stuck = 0; } } else stuck = 0;
    maxStuck = Math.max(maxStuck, stuck);
    if (![v.pos.x, v.pos.y, v.q.w].every(Number.isFinite)) { ok(false, R.id + ' virou NaN em ' + (i * DT).toFixed(1)); break; }
    const h0 = hill(v.pos.x, v.pos.z);
    low = Math.min(low, v.pos.y - h0); high = Math.max(high, v.pos.y - h0);
    if (m.bodies[0].wheels.some((_, n) => v.contact[n])) air = 0; else { air += DT; maxAir = Math.max(maxAir, air); }
    f.set(0, 1, 0).applyQuaternion(v.q); if (f.y < 0.5) tip += DT;
    if (m.flipped()) { const y = v.yaw(); m.place(v.pos.x, v.pos.z, y, T); }
    for (const j of m.joints) { j.A.v.toWorld(j.a, a); j.B.v.toWorld(j.b, b); if (j.s.type === 'piston') a.addScaledVector(f.copy(j.ax).applyQuaternion(j.A.v.q), j.pos); sep = Math.max(sep, a.distanceTo(b)); }
  }
  console.log(`   ${Math.round(dist)} m · topo ${top.toFixed(1)} m/s · ${wp} pontos · batidas ${hits} · altura ${low.toFixed(2)}..${high.toFixed(2)} · no ar ${maxAir.toFixed(1)} s · tombado ${tip.toFixed(1)} s · folga da junta ${sep.toFixed(2)} m · ${(bas / 7200).toFixed(3)} ms/passo`);
  ok(low > 0.02, R.id + ' atravessou o chão'); ok(maxAir < 1.6, R.id + ' voou'); ok(dist > 280, R.id + ' andou pouco'); ok(sep < 0.35, R.id + ' junta abriu'); ok(tip < 6, R.id + ' tombou');
}
console.log(bad ? bad + ' falha(s)' : 'tudo certo');
process.exit(bad ? 1 : 0);
