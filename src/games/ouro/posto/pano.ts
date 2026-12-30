/* ============================================================
 *  OURO TRUCK — FATIA MOLE. Uma grade de 7 × 7 pontos com peso e molas, só na fatia que está se mexendo:
 *    const p = new Pano(fatia, giro);  p.passo(dt, mao, apoio)  → p.solto = true larga;  p.parado diz que assentou
 *  Deitada em dois dedos (`MAO`), pendura na frente e dos dois lados; solta, cai e se molda ao que está embaixo.
 *  Parou, `grade` vira a forma da fatia (chapa.ts) e a conta acaba. A rigidez é um número por ingrediente.
 * ============================================================ */
import * as THREE from 'three';

export const N = 7;
/** o que o pano precisa saber da fatia */
export interface Mole {
  mesh: THREE.Object3D;
  /** meia largura */
  meia: number;
  /** 0 pano … 1 tábua */
  rigidez: number;
}
/** onde a mão apoia, a partir do centro da fatia: os dedos vêm de +x e acabam em `x0`; meia largura `z` */
export const MAO = { x0: -0.0225, z: 0.036 };
const G = 9.8, PASSO = 1 / 120, VOLTAS = 8;
export class Pano {
  /** pontos no mundo, por fileira de z e depois de x: a face de baixo da fatia */
  readonly P = new Float32Array(N * N * 3);
  private A: Float32Array;
  private liga: [number, number, number][] = [];
  private resto = 0;
  solto = false;
  parado = false;
  /** tempo desde que largou */
  t = 0;
  constructor(readonly f: Mole, readonly giro = 0) {
    const { P } = this, m = f.meia, c = Math.cos(giro), s = Math.sin(giro), o = f.mesh.position, e = (2 * m) / (N - 1);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i * e - m, z = j * e - m, n = j * N + i;
      P.set([o.x + x * c + z * s, o.y, o.z - x * s + z * c], n * 3);
      if (i) this.liga.push([n, n - 1, e]);
      if (j) this.liga.push([n, n - N, e]);
      if (i && j) this.liga.push([n, n - N - 1, e * Math.SQRT2], [n - 1, n - N, e * Math.SQRT2]);
    }
    this.A = P.slice();
  }
  passo(dt: number, mao: THREE.Vector3, apoio: (x: number, z: number) => number): void {
    if (this.parado) return;
    if (this.solto) this.t += dt;
    this.resto = Math.min(this.resto + dt, 0.05);
    let v = 0;
    while (this.resto >= PASSO) {
      this.resto -= PASSO;
      v = this.conta(mao, apoio);
    }
    if (this.solto && ((this.t > 0.22 && v < 0.02) || this.t > 0.75)) this.parado = true;
  }
  /** um passinho; devolve a maior velocidade */
  private conta(mao: THREE.Vector3, apoio: (x: number, z: number) => number): number {
    const { P, A, f } = this, m = f.meia, e = (2 * m) / (N - 1), n3 = P.length, ar = this.solto ? 0.95 : 0.985;
    for (let k = 0; k < n3; k += 3) {
      const x = P[k], y = P[k + 1], z = P[k + 2];
      P[k] += (x - A[k]) * ar;
      P[k + 1] += (y - A[k + 1]) * ar - G * PASSO * PASSO;
      P[k + 2] += (z - A[k + 2]) * ar;
      A[k] = x;
      A[k + 1] = y;
      A[k + 2] = z;
    }
    const dobra = f.rigidez;
    for (let q = 0; q < VOLTAS; q++) {
      for (const [a, b, l] of this.liga) {
        const i = a * 3, j = b * 3, dx = P[j] - P[i], dy = P[j + 1] - P[i + 1], dz = P[j + 2] - P[i + 2], d = Math.hypot(dx, dy, dz) || 1e-6, k = ((d - l) / d) * 0.5;
        P[i] += dx * k;
        P[i + 1] += dy * k;
        P[i + 2] += dz * k;
        P[j] -= dx * k;
        P[j + 1] -= dy * k;
        P[j + 2] -= dz * k;
      }
      // dobrar custa: o do meio puxa para a reta entre os vizinhos
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (const p of [1, N]) {
        const u = p === 1 ? i : j;
        if (u < 1 || u > N - 2) continue;
        const b = (j * N + i) * 3, a = b - p * 3, c = b + p * 3;
        for (let w = 0; w < 3; w++) {
          const d = ((P[a + w] + P[c + w]) * 0.5 - P[b + w]) * dobra * 0.5;
          P[b + w] += d;
          P[a + w] -= d * 0.5;
          P[c + w] -= d * 0.5;
        }
      }
      if (!this.solto) for (let j = 2; j < N - 2; j++) for (let i = 2; i < N; i++) {
        const k = (j * N + i) * 3;
        P[k] = mao.x + i * e - m;
        P[k + 1] = mao.y;
        P[k + 2] = mao.z + j * e - m;
      }
      // o que pendura não entra na mão pelo lado
      if (!this.solto) for (let k = 0; k < n3; k += 3) {
        const x = P[k] - mao.x - MAO.x0, z = P[k + 2] - mao.z, dz = MAO.z - Math.abs(z);
        if (P[k + 1] > mao.y - 0.0001 || x < 0 || dz < 0) continue;
        if (x < dz) P[k] -= x;
        else P[k + 2] += z < 0 ? -dz : dz;
      }
      for (let k = 0; k < n3; k += 3) {
        const h = apoio(P[k], P[k + 2]) + 0.0003;
        if (P[k + 1] < h) {
          P[k + 1] = h;
          // encostou: gruda no lugar
          A[k] += (P[k] - A[k]) * 0.5;
          A[k + 2] += (P[k + 2] - A[k + 2]) * 0.5;
        }
      }
    }
    let v = 0;
    for (let k = 0; k < n3; k += 3) v = Math.max(v, Math.hypot(P[k] - A[k], P[k + 1] - A[k + 1], P[k + 2] - A[k + 2]));
    return v / PASSO;
  }
  /** a forma vista de um ponto (o lugar da fatia) */
  de(o: THREE.Vector3, out: Float32Array): Float32Array {
    for (let k = 0; k < out.length; k += 3) {
      out[k] = this.P[k] - o.x;
      out[k + 1] = this.P[k + 1] - o.y;
      out[k + 2] = this.P[k + 2] - o.z;
    }
    return out;
  }
}
/* ---------------- a malha fina segue a grade ---------------- */
const M = 25;
const T = new Float32Array(M * M * 9);
const cr = (t: number, d: boolean): [number, number, number, number] => {
  const a = t * t, b = a * t;
  return d ? [(-3 * a + 4 * t - 1) / 2, (9 * a - 10 * t) / 2, (-9 * a + 8 * t + 1) / 2, (3 * a - 2 * t) / 2] : [(-b + 2 * a - t) / 2, (3 * b - 5 * a + 2) / 2, (-3 * b + 4 * a + t) / 2, (b - a) / 2];
};
/** entorta `p0`/`n0` (a fatia reta) pela grade: curva macia numa tabela de 25 × 25, e cada ponto da malha lê dela */
export function entorta(g: Float32Array, meia: number, p0: Float32Array, n0: Float32Array, pos: Float32Array, nor: Float32Array, limite?: (x: number, z: number, y: number, reto: number) => number): void {
  const at = (i: number, j: number, c: number): number => {
    // fora da borda continua na mesma direção
    const a = Math.max(0, Math.min(N - 1, i)), b = Math.max(0, Math.min(N - 1, j)), v = g[(b * N + a) * 3 + c];
    let r = v;
    if (i !== a) r += v - g[(b * N + (a ? a - 1 : 1)) * 3 + c];
    if (j !== b) r += v - g[((b ? b - 1 : 1) * N + a) * 3 + c];
    return r;
  };
  const e = (2 * meia) / (N - 1);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const u = (i / (M - 1)) * (N - 1), v = (j / (M - 1)) * (N - 1), a = Math.min(N - 2, Math.floor(u)), b = Math.min(N - 2, Math.floor(v));
    const U = cr(u - a, false), V = cr(v - b, false), Ud = cr(u - a, true), Vd = cr(v - b, true), k = (j * M + i) * 9;
    for (let c = 0; c < 3; c++) {
      let p = 0, x = 0, z = 0;
      for (let q = 0; q < 4; q++) for (let w = 0; w < 4; w++) {
        const h = at(a + w - 1, b + q - 1, c);
        p += h * U[w] * V[q];
        x += h * Ud[w] * V[q];
        z += h * U[w] * Vd[q];
      }
      T[k + c] = p;
      T[k + 3 + c] = x / e;
      T[k + 6 + c] = z / e;
    }
  }
  const L = new Float32Array(9);
  for (let k = 0; k < p0.length; k += 3) {
    const x = p0[k], y = p0[k + 1], z = p0[k + 2], cx = Math.max(-meia, Math.min(meia, x)), cz = Math.max(-meia, Math.min(meia, z));
    const u = ((cx + meia) / (2 * meia)) * (M - 1), v = ((cz + meia) / (2 * meia)) * (M - 1), a = Math.min(M - 2, Math.floor(u)), b = Math.min(M - 2, Math.floor(v)), fu = u - a, fv = v - b, o = (b * M + a) * 9;
    for (let c = 0; c < 9; c++) L[c] = (T[o + c] * (1 - fu) + T[o + 9 + c] * fu) * (1 - fv) + (T[o + M * 9 + c] * (1 - fu) + T[o + M * 9 + 9 + c] * fu) * fv;
    let nx = L[7] * L[5] - L[8] * L[4], ny = L[8] * L[3] - L[6] * L[5], nz = L[6] * L[4] - L[7] * L[3];
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    const dx = x - cx, dz = z - cz, a0 = n0[k], b0 = n0[k + 1], c0 = n0[k + 2];
    pos[k] = L[0] + L[3] * dx + L[6] * dz + nx * y;
    const alto = L[1] + L[4] * dx + L[7] * dz + ny * y;
    pos[k + 1] = limite ? limite(x, z, alto, y) : alto;
    pos[k + 2] = L[2] + L[5] * dx + L[8] * dz + nz * y;
    const X = L[3] * a0 + nx * b0 + L[6] * c0, Y = L[4] * a0 + ny * b0 + L[7] * c0, Z = L[5] * a0 + nz * b0 + L[8] * c0, m = Math.hypot(X, Y, Z) || 1;
    nor[k] = X / m;
    nor[k + 1] = Y / m;
    nor[k + 2] = Z / m;
  }
}
