/* OURO TRUCK — LAVADORA DE ALTA PRESSÃO: pistola redonda (corpo, punho, gatilho, arco de proteção, engate e mangueira), a
 * forma dela para os dedos encostarem (dedos.ts) e onde cada mão pega. Espaço: cano para +z, punho para baixo, +x esquerda. */
import * as THREE from 'three';
import { S } from '../../../3d/model/mats';
import type { Mb } from '../../../3d/model/mb';
import { cabo, presa, type Sdf } from '../../../3d/people/dedos';
import type { HandP, V3 } from '../../../3d/people/pose';

const EIXO = 0.07;
/** ponto do punho: 0 em cima, 1 embaixo */
const P = (k: number): V3 => [0, 0.05 - 0.15 * k, -0.012 - 0.038 * k];
const PUNHO = 0.0172;
const CANO = 0.0205;
const GAT: V3[] = [[0, 0.05, 0.03], [0, 0.03, 0.0235], [0, 0.012, 0.0205], [0, -0.004, 0.0245]];
const ARCO: V3[] = [[0, 0.054, 0.09], [0, 0.02, 0.088], [0, -0.03, 0.074], [0, -0.075, 0.034], [0, -0.096, -0.03], [0, -0.1, -0.05]];
export const BICO = new THREE.Vector3(0, EIXO, 0.765);
export function pistola(b: Mb): void {
  b.edge = 0;
  // corpo torneado, com a junta das duas metades e parafusos
  b.use(S.plastic, 0x26292d).lathe([[0, -0.062], [0.012, -0.061], [0.0185, -0.054], [0.0225, -0.038], [0.0235, 0.0], [0.0228, 0.05], [0.0205, 0.085], [0.0165, 0.108], [0.0135, 0.118], [0, 0.118]], 'z', 0, EIXO, 0.02, 32);
  b.fine(() => {
    b.use(S.plastic, 0x3f6f86).lathe([[0.0226, 0.046], [0.0236, 0.049], [0.0232, 0.06], [0.0219, 0.066]], 'z', 0, EIXO, 0.02, 32);
    for (const x of [1, -1]) for (const z of [-0.012, 0.045]) b.use(S.steel, 0x9aa1a6).cyl(0.0032, 0.0025, 'x', x * 0.0232, EIXO, z, 12, 0.0008);
  });
  // punho: tubo com barriga, anéis de borracha e base
  b.use(S.rubber, 0x1c1e21).tube([[0, 0.066, -0.01], P(0), P(0.35), P(0.7), P(1)], PUNHO, 24, 5);
  b.fine(() => { for (let i = 0; i < 9; i++) b.use(S.rubber, 0x17191b).tube([P(0.2 + i * 0.075), P(0.224 + i * 0.075)], PUNHO + 0.0006, 22, 1); });
  b.use(S.plastic, 0x26292d).tube([P(0.95), P(1.06)], PUNHO + 0.0018, 24, 2);
  b.use(S.plastic, 0xb5322a).tube(GAT, 0.0046, 14, 6);
  b.use(S.plastic, 0x26292d).tube(ARCO, 0.0042, 14, 7);
  b.use(S.steel, 0xb4babf).cyl(0.0125, 0.05, 'z', 0, EIXO, 0.15, 22, 0.003);
  b.use(S.rubber, 0x1b1d20).cyl(0.0195, 0.2, 'z', 0, EIXO, 0.25, 28, 0.006);
  b.fine(() => { for (let i = 0; i < 12; i++) b.cyl(CANO, 0.008, 'z', 0, EIXO, 0.167 + i * 0.015, 28, 0.0012); });
  b.use(S.chrome, 0xd5dade).cyl(0.0098, 0.36, 'z', 0, EIXO, 0.52, 22, 0.002);
  b.use(S.worn, 0xb9a05a).cyl(0.015, 0.04, 'z', 0, EIXO, 0.705, 6, 0.003);
  b.use(S.plastic, 0x1b1d20).cyl(0.019, 0.045, 'z', 0, EIXO, 0.74, 22, 0.005, 0.0145);
  // engate de latão e mangueira saindo do punho
  const e = P(1.06);
  b.use(S.steel, 0xb9a15a).tube([e, [0, e[1] - 0.018, e[2] - 0.005]], 0.0125, 6, 1).tube([[0, e[1] - 0.016, e[2] - 0.004], [0, e[1] - 0.036, e[2] - 0.01]], 0.0105, 20, 1);
  b.use(S.rubber, 0x17191c).tube([[0, -0.142, -0.063], [0, -0.21, -0.08], [-0.02, -0.34, -0.12], [-0.1, -0.6, -0.2], [-0.3, -0.9, -0.35]], 0.0092, 16, 9);
}
const seg = (a: V3, b: V3, r: number): Sdf => {
  const m = a.map((v, i) => (v + b[i]) / 2) as V3, d = b.map((v, i) => v - a[i]) as V3;
  return cabo(m, d, r, Math.hypot(...d) / 2);
};
const PARTES: Sdf[] = [
  seg([0, EIXO, -0.018], [0, EIXO, 0.105], 0.0236),
  seg([0, 0.062, -0.011], P(1.06), PUNHO + 0.0008),
  ...GAT.slice(1).map((q, i) => seg(GAT[i], q, 0.0046)),
  ...ARCO.slice(1).map((q, i) => seg(ARCO[i], q, 0.0042)),
  (x, y, z) => { const r = Math.hypot(x, y - EIXO) - CANO, k = Math.abs(z - 0.25) - 0.1; return Math.min(Math.max(r, k), 0) + Math.hypot(Math.max(r, 0), Math.max(k, 0)); },
  seg([0, EIXO, 0.3], [0, EIXO, 0.74], 0.0105),
];
export const forma: Sdf = (x, y, z) => {
  let d = 9;
  for (const f of PARTES) d = Math.min(d, f(x, y, z));
  return d;
};
/** as duas mãos na pistola parada em `g` com a base `m` (colunas esquerda, cima, cano) */
export function pega(g: THREE.Vector3, m: THREE.Matrix4): { L: HandP; R: HandP } {
  const M = m.clone().setPosition(g);
  const em = (p: V3): V3 => new THREE.Vector3(...p).applyMatrix4(M).toArray();
  const dir = (p: V3): V3 => new THREE.Vector3(...p).transformDirection(M).toArray();
  const f = presa(M.clone().invert(), forma);
  const cR = em([0, -0.021, -0.03]), cL = em([0, EIXO, 0.25]);
  return {
    R: { at: cR, dir: dir([0.25, -0.1, 0.95]), palm: dir([0.95, 0.05, -0.2]), elbow: [-0.5, -0.75, -0.5], curl: [0.35, 0.5, 0.75, 0.8, 0.82], fan: 0, hold: 1, bar: { c: cR, t: dir([0, 0.969, 0.246]), rim: PUNHO + 0.0008 }, forma: f },
    L: { at: cL, dir: dir([-0.85, 0.1, 0.4]), palm: dir([0.05, 0.97, 0.1]), elbow: [0.75, -0.8, 0.05], curl: [0.35, 0.55, 0.6, 0.62, 0.64], fan: 0, hold: 1, bar: { c: cL, t: dir([0, 0, 1]), rim: CANO }, forma: f },
  };
}
