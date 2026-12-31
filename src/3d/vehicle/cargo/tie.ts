/* ============================================================
 *  CARGAS — amarração comum: cinta com catraca, corrente com tensionador, calço de madeira, bandeirola
 *  e placa zebrada de carga larga. Referencial da carga: y = 0 no piso, x = 0 no meio, frente em +z.
 *  As argolas da prancha ficam em x = ±RING[0], y = RING[1].
 * ============================================================ */
import * as THREE from 'three';
import type { Mb, P2, P3 } from '../../model/mb';
import { S } from '../../model/mats';
import { K } from '../../model/parts';

export const RING: P2 = [1.385, -0.11];
const CLOTH = [0.92, 0, 0, 0.05] as const;

/** cintas e correntes ficam numa peça à parte: a carga sobe sem elas. Enquanto `guarda` existe, elas só entram na lista do nível */
type Refaz = (b: Mb) => void;
export const amarras: { guarda: Refaz[][] | null } = { guarda: null };
function adia(b: Mb, fn: Refaz): boolean {
  const l = amarras.guarda;
  if (!l) return false;
  const q = b as unknown as { neg: boolean; N: THREE.Matrix3 };
  const M = b.M.clone();
  const neg = q.neg;
  l[b.far ? 2 : b.lo ? 1 : 0].push((c) => {
    const w = c as unknown as { neg: boolean; N: THREE.Matrix3 };
    c.M.copy(M);
    w.neg = neg;
    w.N.getNormalMatrix(M);
    fn(c);
  });
  return true;
}
/** divide a perna comprida da cinta: frouxa, ela faz barriga */
function parte(p: P2[]): P2[] {
  const o: P2[] = [p[0]];
  for (let i = 1; i < p.length; i++) {
    const [a, c] = [p[i - 1], p[i]];
    const n = Math.abs(c[1] - a[1]) > 0.35 ? 5 : 1;
    for (let k = 1; k <= n; k++) o.push([a[0] + ((c[0] - a[0]) * k) / n, a[1] + ((c[1] - a[1]) * k) / n]);
  }
  return o;
}
/** cinta por cima da carga: caminho [x, y][] da argola −x à +x, na altura z; catraca do lado +x */
export function strap(b: Mb, z: number, over: P2[], color = 0xf07a1c, w = 0.075): void {
  if (adia(b, (q) => strap(q, z, over, color, w))) return;
  const reta: P2[] = [[-RING[0], RING[1]], ...over, RING];
  const p = b.far ? reta : parte(reta);
  b.use(CLOTH, color);
  const seg = (z0: number, z1: number, up: number) => {
    const pos: number[] = [];
    const idx: number[] = [];
    p.forEach(([x, y], i) => {
      const a = p[Math.max(0, i - 1)];
      const c = p[Math.min(p.length - 1, i + 1)];
      const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      const nx = (-(c[1] - a[1]) / l) * up;
      const ny = ((c[0] - a[0]) / l) * up;
      pos.push(x + nx, y + ny, z0, x + nx, y + ny, z1, x, y, z0, x, y, z1);
      if (!i) return;
      const q = i * 4;
      const o = q - 4;
      idx.push(o, o + 1, q + 1, o, q + 1, q, o + 2, q + 3, o + 3, o + 2, q + 2, q + 3);
    });
    b.raw(pos, idx, 60);
  };
  seg(z - w / 2, z + w / 2, 0.009);
  if (!b.lo) {
    b.use(CLOTH, 0x2a2c30);
    for (const d of [-0.018, 0.018]) seg(z + d - 0.004, z + d + 0.004, 0.0115);
  }
  if (b.far) return;
  // catraca e ganchos
  const [x1, y1] = reta[reta.length - 1];
  const [x0, y0] = reta[reta.length - 2];
  const l = Math.hypot(x0 - x1, y0 - y1);
  const t = Math.min(0.45, l * 0.5) / l;
  const a = Math.atan2(x0 - x1, y0 - y1);
  b.at(x1 + (x0 - x1) * t, y1 + (y0 - y1) * t, z, () => {
    b.use(S.steel, 0xb9bdc1).box(0.05, 0.2, 0.012, 0.02, 0, 0.05, 0.003).box(0.05, 0.2, 0.012, 0.02, 0, -0.05, 0.003).cyl(0.026, 0.13, 'z', 0.025, 0, 0, b.lo ? 6 : 12, 0.003);
    b.use(S.plastic, 0x1c1d1f).box(0.035, 0.13, 0.1, 0.05, 0.1, 0, 0.012);
  }, 0, 0, -a);
  b.both(() => b.use(S.iron, 0x3a3d41).bar([RING[0], RING[1] - 0.03, z], [RING[0] + (x0 - x1) * 0.12 / l, RING[1] + (y0 - y1) * 0.12 / l, z], 0.012, 5));
}

const A = new THREE.Vector3();
const D = new THREE.Vector3();
const U = new THREE.Vector3();
const W = new THREE.Vector3();
/** corrente esticada com tensionador vermelho no meio */
export function chain(b: Mb, a: P3, c: P3, binder = true): void {
  if (adia(b, (q) => chain(q, a, c, binder))) return;
  A.fromArray(a);
  D.fromArray(c).sub(A);
  const len = D.length();
  D.divideScalar(len);
  if (b.far) return void b.use(S.iron, 0x4a4d51).bar(a, c, 0.018, 3);
  U.set(0, 1, 0).addScaledVector(D, -D.y).normalize();
  W.crossVectors(D, U);
  b.use([0.42, 0.75, 0.1, 0.15], 0x8d9196);
  const pt = b.lo ? 0.125 : 0.082;
  const n = Math.max(2, Math.round(len / pt));
  const R = b.lo ? 6 : 8;
  const T = b.lo ? 3 : 4;
  for (let i = 0; i < n; i++) {
    const m = ((i + 0.5) / n) * len;
    if (binder && Math.abs(m - len / 2) < 0.16) continue;
    const s = i % 2 ? U : W;
    const o = i % 2 ? W : U;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j < R; j++) {
      const q = ((j + 0.5) / R) * Math.PI * 2;
      const cl = Math.cos(q);
      const sl = Math.sin(q);
      for (let k = 0; k < T; k++) {
        const e = (k / T) * Math.PI * 2;
        const r = 0.024 + Math.cos(e) * 0.0105;
        const h = Math.sin(e) * 0.0105;
        const f = m + cl * r + Math.sign(cl) * (pt * 0.6 - 0.024);
        pos.push(A.x + D.x * f + s.x * sl * r + o.x * h, A.y + D.y * f + s.y * sl * r + o.y * h, A.z + D.z * f + s.z * sl * r + o.z * h);
        const j1 = ((j + 1) % R) * T;
        const k1 = (k + 1) % T;
        idx.push(j * T + k, j * T + k1, j1 + k1, j * T + k, j1 + k1, j1 + k);
      }
    }
    b.raw(pos, idx, 80, true);
  }
  if (!binder) return;
  const at = (k: number): P3 => [A.x + D.x * k, A.y + D.y * k, A.z + D.z * k];
  b.use(S.paint, 0xc3281c).bar(at(len / 2 - 0.13), at(len / 2 + 0.13), 0.026, b.lo ? 6 : 10);
  b.use(S.steel, 0xb9bdc1).bar(at(len / 2 - 0.19), at(len / 2 + 0.19), 0.013, 6);
  const h = at(len / 2);
  b.use(S.paint, 0xc3281c).bar(h, [h[0] + U.x * 0.03 + D.x * 0.2, h[1] + U.y * 0.03 + D.y * 0.2 + 0.03, h[2] + U.z * 0.03 + D.z * 0.2], 0.013, 6);
}
/** calço de madeira encostado em +z (dir 1) ou −z (dir −1) */
export function wedge(b: Mb, x: number, z: number, dir: 1 | -1, w = 0.6, h = 0.2): void {
  b.use([0.86, 0, 0.12, 0.2], 0xb58a52);
  b.plate([[0, 0], [-dir * h * 1.7, 0], [-dir * h * 1.7, h * 0.12], [0, h]], w, x, 0, z, 0.008);
}
/** dormente de madeira atravessado */
export function sleeper(b: Mb, z: number, w: number, h = 0.16, x = 0, d = 0.2): void {
  b.use([0.88, 0, 0.14, 0.25], 0x94683c).box(w, h, d, x, h / 2, z, 0.012);
}
/** aviso de largura nas quatro quinas: plaquinha zebrada com lanterna e bandeirola vermelha */
export function wide(b: Mb, hw: number, y: number, z0: number, z1: number): void {
  for (const [z, s] of [[z1, 1], [z0, -1]] as const)
    b.both(() => {
      const xp = RING[0] - 0.13;
      // placa e bandeirola marcam a largura por dentro: nada passa de `hw`
      const c = hw - 0.17;
      b.use(S.steel, K.steel).bar([xp, 0, z], [xp, y + 0.02, z], 0.022, 6).bar([xp, y, z], [c, y, z], 0.018, 6).box(0.12, 0.02, 0.12, xp, 0.01, z, 0.004);
      b.use(S.paint, 0xf3efe6).box(0.3, 0.3, 0.02, c, y, z, 0.006);
      b.light(s > 0 ? 0xffa21a : K.red, 0.45).cyl(0.04, 0.04, 'z', c, y + 0.2, z + s * 0.01, 10, 0.008);
      b.use(CLOTH, 0xd8261c).surf((u, v) => [c - 0.14 + u * 0.28, y - 0.15 - v * 0.17, z + Math.sin(u * 5) * 0.03 * v], b.lo ? 3 : 6, 2, { two: 0.004 });
    });
  if (!b.far) for (const [z, s] of [[z1, 1], [z0, -1]] as const) for (const x of [1, -1]) b.decal('hazard', 0.28, 0.13, x * (hw - 0.17), y + 0.065, z + s * 0.0115, s > 0 ? 0 : Math.PI).decal('hazard', 0.28, 0.13, x * (hw - 0.17), y - 0.075, z + s * 0.0115, s > 0 ? 0 : Math.PI);
}
