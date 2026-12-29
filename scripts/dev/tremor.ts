/* Quanto o caminhão treme na estrada de terra, sem desenhar: corpo, carga, cabine, câmera de fora e de dentro, e quanto as rodas trabalham.
 * A mesma estrada a 20, 40 e 60 km/h com quadros de 60, 30 e 18 por segundo; depois, uma lombada só.
 *   npx esbuild scripts/dev/tremor.ts --bundle --platform=node --format=esm --loader:.webp=empty --loader:.woff2=empty --loader:.css=empty --define:import.meta.env='{}' --outfile=/tmp/t.mjs && node /tmp/t.mjs */
import './semtela';
import * as THREE from 'three';
import { Feel, STEP } from '../../src/3d/vehicle/feel';
import { CHASSIS } from '../../src/3d/vehicle/kit/chassis';
import { rideOf } from '../../src/3d/vehicle/ride';
import { Rig } from '../../src/3d/vehicle/rig';

/** a terra de hoje (estrada.ts); `lisa` = só para a lombada */
const terra = (s: number, lat: number) => 0.022 * Math.sin(s * 1.05 + lat * 1.9) + 0.03 * Math.sin(s * 0.41 - lat * 0.8) + 0.018 * Math.sin(s * 2.7 + lat) - 0.02;
const lomba = (s: number) => { const x = (s - 60) / 1.8; return Math.abs(x) < 1 ? 0.14 * (0.5 + 0.5 * Math.cos(Math.PI * x)) : 0; };
const via = (g: (s: number, l: number) => number) => ({ half: 5.6, project: (x: number, z: number, _g: number, o: { s: number; lat: number }) => ((o.s = z), (o.lat = x)), sample: (s: number, o: number[] | Float32Array) => ((o[0] = o[1] = o[3] = o[4] = 0), (o[2] = s)), grade: () => 0, ground: (s: number, l: number) => g(s, l) });
const V = new THREE.Vector3(), E = new THREE.Euler(), Q = new THREE.Quaternion();
function corre(g: (s: number, l: number) => number, kmh: number, fps: number, seg: number, carga = 28) {
  const road = via(g) as never;
  const rig = new Rig(road, 1, 10.5);
  rig.free = rig.coupled = true;
  rig.loadT = carga;
  rig.placeAt(20, -1.9);
  const v = (rig.v = kmh / 3.6);
  const def = CHASSIS.avancado;
  const rodas = [1.3, 0, -1.3].flatMap((z) => [1, -1].map((x) => { const o = new THREE.Object3D(); o.position.set(x * 0.95, 0.5, z); return o; }));
  const feel = new Feel(rig, road, { front: 4.3, rear: [0.65, -0.65], bogie: [1.3, 0, -1.3], ride: rideOf({ chassis: 'avancado', susF: '0', susR: '0', bed: 'nada' }, def, [{ kind: 'graneleira', len: 10.5, wheels: rodas }]) } as never);
  const no = (p?: THREE.Object3D) => { const o = new THREE.Object3D(); p?.add(o); return o; };
  const root = no(), body = no(root), cab = no(body), croot = no(), cbody = no(croot);
  rodas.forEach((r) => croot.add(r));
  const cav = [4.3, 0.65, -0.65].flatMap((z) => [1, -1].map((x) => { const o = no(root); o.position.set(x, 0.52, z); return { o, steer: z > 3 }; }));
  const S: Record<string, number[]> = { corpo: [], nariz: [], lado: [], carga: [], cargaLado: [], cabine: [], olho: [], olhoGiro: [], fora: [] };
  const curso = [...cav, ...rodas].map(() => [9, -9]);
  let cy = 0;
  const dt = 1 / fps;
  for (let i = 0; i < seg * fps; i++) {
    feel.advance(dt, () => { rig.v = v; rig.step(STEP, { steer: 0, gas: 0, brake: 0, simple: false, cruise: 0, sel: 1 }); rig.v = v; rig.ax = rig.ay = 0; rig.tr.yaw = 0; rig.tr.x = -1.9; });
    feel.apply({ root, body, cab, wheels: cav } as never, [{ root: croot, body: cbody, wheels: rodas }]);
    root.updateMatrixWorld(true); croot.updateMatrixWorld(true);
    // a mira da câmera de fora é a altura do caminhão; ela mesma tem mola
    const ty = (feel as { calmo?: number }).calmo ?? feel.at(-1, 1);
    cy = i ? cy + (ty - cy) * Math.min(1, dt * 5) : ty;
    if (i < fps) continue;
    const giro = (o: THREE.Object3D, k: 'x' | 'z') => (E.setFromQuaternion(o.getWorldQuaternion(Q), 'YXZ')[k] * 180) / Math.PI;
    S.corpo.push(body.localToWorld(V.set(0, 1, 2)).y);
    S.nariz.push(giro(body, 'x')); S.lado.push(giro(body, 'z'));
    S.carga.push(cbody.localToWorld(V.set(0, 2, 5)).y); S.cargaLado.push(giro(cbody, 'z'));
    S.cabine.push(cab.localToWorld(V.set(0, 2, 4)).y);
    S.olho.push(cab.localToWorld(V.set(0.5, 2.3, 4)).y + feel.extra(3) * 0.5);
    S.olhoGiro.push(giro(cab, 'x') + (feel.extra(4) * 0.5 * 180) / Math.PI);
    S.fora.push(ty - (ty - cy) * 0.0);
    [...cav.map((q) => [q.o, body] as const), ...rodas.map((q) => [q, cbody] as const)].forEach(([o, b], k) => { const y = b.worldToLocal(o.getWorldPosition(V)).y; curso[k][0] = Math.min(curso[k][0], y); curso[k][1] = Math.max(curso[k][1], y); });
  }
  return { S, curso: curso.map((c) => (c[1] - c[0]) * 100), dt };
}
/** só o que treme acima de `f0` (Hz): valor médio (rms) do deslocamento e da aceleração */
function treme(x: number[], dt: number, f0 = 3): [number, number] {
  const n = x.length, m = x.reduce((a, b) => a + b, 0) / n;
  let d = 0, a = 0;
  for (let k = Math.ceil(f0 * n * dt); k < Math.min(n / 2, 9 * n * dt + (dt < 0.04 ? 1e9 : 0)); k++) {
    let re = 0, im = 0;
    for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n), t = (2 * Math.PI * k * i) / n; re += (x[i] - m) * w * Math.cos(t); im += (x[i] - m) * w * Math.sin(t); }
    const p = ((re * re + im * im) * 2) / (n * n * 0.375), w = (2 * Math.PI * k) / (n * dt);
    d += p; a += p * w ** 4;
  }
  return [Math.sqrt(d), Math.sqrt(a)];
}
const total = (x: number[]) => Math.max(...x) - Math.min(...x);
const f = (v: number, d = 2) => v.toFixed(d);
console.log('km/h fps | corpo>3Hz mm, m/s² | nariz>3Hz ° lado>3Hz ° | carga>3Hz mm, lado ° | cabine mm | olho mm, giro ° | camera fora mm | balanço total corpo cm, lado ° | curso das rodas cm (cavalo; carreta)');
for (const kmh of [20, 40, 60]) for (const fps of [60, 30, 18]) {
  const { S, curso, dt } = corre(terra, kmh, fps, 13);
  const t = (k: string) => treme(S[k], dt);
  console.log(`${kmh} ${fps} | ${f(t('corpo')[0] * 1000)} ${f(t('corpo')[1])} | ${f(t('nariz')[0], 3)} ${f(t('lado')[0], 3)} | ${f(t('carga')[0] * 1000)} ${f(t('cargaLado')[0], 3)} | ${f(t('cabine')[0] * 1000)} | ${f(t('olho')[0] * 1000)} ${f(t('olhoGiro')[0], 3)} | ${f(t('fora')[0] * 1000)} | ${f(total(S.corpo) * 100, 1)} ${f(total(S.lado), 2)} | ${[0, 2, 4].map((i) => f(curso[i], 1)).join(' ')}; ${[6, 8, 10].map((i) => f(curso[i], 1)).join(' ')}`);
}
// lombada: quantas vezes o corpo passa do repouso com mais de 1 cm
for (const kmh of [10, 20, 40]) {
  const { S, dt } = corre((s) => lomba(s), kmh, 60, 60 / (kmh / 3.6) + 4);
  const x = S.cabine, fim = x[x.length - 1];
  let idas = 0, sg = 0, pico = 0, vale = 0;
  for (const y of x) { const e = y - fim; pico = Math.max(pico, e); vale = Math.min(vale, e); if (Math.abs(e) > 0.01 && Math.sign(e) !== sg) (sg = Math.sign(e)), idas++; }
  console.log(`lombada de 14 cm a ${kmh}: sobe ${f(pico * 100, 1)} cm, afunda ${f(-vale * 100, 1)} cm, ${idas} idas`, dt < 1 ? '' : '');
}
