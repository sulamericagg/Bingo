/* ============================================================
 *  MONTAR MÁQUINAS — giros da grade (24 posições de um bloco), sem three.
 *  r = para onde aponta o "cima" da peça (0..5) × 4 + volta em torno dele (0..3).
 * ============================================================ */
export type V3 = [number, number, number];
/** matriz 3×3 inteira por linhas */
export type M3 = readonly number[];

const mul = (a: M3, b: M3): number[] => {
  const o: number[] = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]);
  return o.map((v) => v + 0);
};
const I: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const RY: M3 = [0, 0, 1, 0, 1, 0, -1, 0, 0];
/** leva +y para: +y, −y, +x, −x, +z, −z */
const UP: M3[] = [I, [-1, 0, 0, 0, -1, 0, 0, 0, 1], [0, 1, 0, -1, 0, 0, 0, 0, 1], [0, -1, 0, 1, 0, 0, 0, 0, 1], [1, 0, 0, 0, 0, -1, 0, 1, 0], [1, 0, 0, 0, 0, 1, 0, -1, 0]];
export const DIRS: readonly V3[] = [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];

export const ROT: M3[] = [];
for (let u = 0; u < 6; u++) {
  let y: M3 = I;
  for (let s = 0; s < 4; s++) {
    ROT.push(mul(UP[u], y));
    y = mul(RY, y);
  }
}
const KEY = new Map(ROT.map((m, i) => [m.map((v) => v + 1).join(''), i]));
const find = (m: M3): number => KEY.get(m.map((v) => v + 1).join('')) ?? 0;

export const apply = (r: number, v: V3 | readonly number[]): V3 => {
  const m = ROT[r];
  return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2] + 0, m[3] * v[0] + m[4] * v[1] + m[5] * v[2] + 0, m[6] * v[0] + m[7] * v[1] + m[8] * v[2] + 0];
};
/** tamanho da caixa depois do giro */
export const rotSize = (r: number, s: readonly number[]): V3 => {
  const o = apply(r, s);
  return [Math.abs(o[0]), Math.abs(o[1]), Math.abs(o[2])];
};
/** direção (índice de DIRS) → índice */
export const dirOf = (v: V3): number => DIRS.findIndex((d) => d[0] === v[0] && d[1] === v[1] && d[2] === v[2]);
export const opp = (d: number): number => d ^ 1;

/** gira 90° em torno do eixo vertical do projeto */
export const turnY = (r: number): number => find(mul(RY, ROT[r]));
/** tomba 90° para a frente (em torno de x do projeto) */
export const turnX = (r: number): number => find(mul([1, 0, 0, 0, 0, -1, 0, 1, 0], ROT[r]));
/** gira em torno do próprio "cima" */
export const spin = (r: number): number => (r & ~3) | ((r + 1) & 3);
/** mesma volta, com o "cima" apontando para a direção d */
export const aimUp = (r: number, d: number): number => d * 4 + (r & 3);

const MX: M3 = [-1, 0, 0, 0, 1, 0, 0, 0, 1];
const MZ: M3 = [1, 0, 0, 0, 1, 0, 0, 0, -1];
/** reflexo no plano x = 0. wheel: a roda é simétrica na frente/trás; as outras, nos lados */
export const mirrorRot = (r: number, wheel: boolean): number => find(mul(mul(MX, ROT[r]), wheel ? MZ : MX));

/** quaternion do giro [x,y,z,w] */
export const quat = (r: number): [number, number, number, number] => {
  const m = ROT[r];
  const tr = m[0] + m[4] + m[8];
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2;
    return [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4];
  }
  if (m[0] >= m[4] && m[0] >= m[8]) {
    const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2;
    return [s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s];
  }
  if (m[4] >= m[8]) {
    const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2;
    return [(m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[2] - m[6]) / s];
  }
  const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2;
  return [(m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4, (m[3] - m[1]) / s];
};
