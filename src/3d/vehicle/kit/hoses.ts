/* ============================================================
 *  MANGUEIRAS ESPIRAIS atrás da cabine (freio, emergência, elétrica): uma malha só, refeita no lugar.
 *   sem carreta: penduradas em U no suporte da cabine, cada ponta no seu encaixe
 *   com carreta: da cabine ao painel da frente dela, com barriga, e balançam com o caminhão
 *    kit.hoses?.pull(carreta, painel, dt, ax, ay, v);   kit.hoses?.park();
 * ============================================================ */
import * as THREE from 'three';
import { lod } from '../../model/level';
import type { Mb, P3 } from '../../model/mb';
import { S } from '../../model/mats';

const COL = [0xc9241a, 0x2a2c30, 0x1f5fc4];
/** encaixes na cabine: a ponta viva de cada uma e a de descanso */
const XA = [0.34, 0.24, 0.14];
/** no painel da carreta */
const XB = [0.2, 0, -0.2];
const R = 0.046;
const r0 = 0.0125;
const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
const _m = new THREE.Matrix4();
const _b = new THREE.Vector3();

/** chapa com os encaixes, na parede de trás da cabine: vivos de um lado, de descanso do outro */
export function hosePanel(b: Mb, at: P3): void {
  const [x0, y, z] = at;
  b.use([0.42, 0.7, 0.1, 0.1], 0x6d7277).box(0.86, 0.13, 0.03, x0, y, z - 0.005, 0.008);
  b.use(S.iron, 0x2b2e32).box(0.7, 0.05, 0.05, x0, y + 0.075, z + 0.02, 0.008);
  XA.forEach((x, i) => {
    b.use(S.paint, COL[i]).cyl(0.036, 0.05, 'z', x0 + x, y, z - 0.04, b.lo ? 8 : 14, 0.006);
    b.use(S.iron, 0x3a3d41).cyl(0.034, 0.05, 'z', x0 - x, y, z - 0.04, b.lo ? 8 : 14, 0.006);
  });
}
/** entre um reboque e o outro: engates juntos no meio, para a mangueira não raspar no canto da caixa em curva fechada */
const XR = [0.12, 0, -0.12];
/** suporte de mangueira que nasce no quadro: pé na travessa, duas hastes com mão francesa, chapa e mãos de amigo.
 *  `at` = engates; `foot` = [altura, z] de onde sai do quadro; dir = lado para onde os engates olham */
export function hoseStand(b: Mb, at: P3, foot: [number, number], dir: 1 | -1, plugs: 'tail' | 'front'): void {
  const [x0, y, z] = at;
  const [fy, fz] = foot;
  const zp = z - dir * 0.03;
  const zs = zp - dir * 0.03;
  b.use(S.paintMatte, 0x2a2d31);
  b.box(0.5, 0.07, 0.07, x0, fy, fz, 0.008);
  for (const s of [1, -1]) {
    const x = x0 + s * 0.2;
    if (Math.abs(zs - fz) > 0.03) b.box(0.05, 0.05, Math.abs(zs - fz) + 0.05, x, fy, (zs + fz) / 2, 0.006);
    b.box(0.05, y + 0.07 - fy + 0.025, 0.035, x, (y + 0.07 + fy - 0.025) / 2, zs, 0.005);
    const k = Math.min(0.16, Math.abs(zs - fz));
    if (k > 0.05) b.bar([x, fy + k * 1.1, zs], [x, fy, zs - Math.sign(zs - fz) * k], 0.014, 6);
  }
  b.use([0.42, 0.7, 0.1, 0.1], 0x6d7277).box(plugs === 'tail' ? 0.46 : 0.58, 0.14, 0.03, x0, y, zp, 0.008);
  (plugs === 'tail' ? XR : XB).forEach((x, i) => {
    const px = x0 + x;
    if (i === 1) {
      // tomada elétrica: corpo redondo com tampa
      b.use(S.plastic, COL[1]).cyl(0.036, 0.06, 'z', px, y, z + dir * 0.012, b.lo ? 8 : 14, 0.006);
      b.fine(() => b.use(S.plastic, 0x3a3d41).box(0.07, 0.012, 0.05, px, y + 0.043, z + dir * 0.02, 0.004));
      return;
    }
    // mão de amigo: corpo de ferro, disco da cor da linha e a orelha da trava
    b.use(S.iron, 0x4a4d51).cyl(0.024, 0.05, 'z', px, y, z, b.lo ? 8 : 12, 0.004);
    b.use(S.paint, COL[i]).cyl(0.038, 0.034, 'z', px, y, z + dir * 0.024, b.lo ? 8 : 16, 0.006);
    b.fine(() => b.use(S.iron, 0x4a4d51).box(0.03, 0.062, 0.016, px, y + 0.042, z + dir * 0.012, 0.005).box(0.05, 0.016, 0.03, px, y + 0.07, z + dir * 0.018, 0.004));
  });
}
/** painel da frente da carreta */
export function cartPanel(b: Mb, at: P3): void {
  const [x0, y, z] = at;
  b.use([0.42, 0.7, 0.1, 0.1], 0x6d7277).box(0.58, 0.14, 0.03, x0, y, z - 0.03, 0.008);
  XB.forEach((x, i) => b.use(S.paint, COL[i]).cyl(0.036, 0.05, 'z', x0 + x, y, z, b.lo ? 8 : 14, 0.006));
}

export class Hoses {
  readonly mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute;
  private nor: THREE.BufferAttribute;
  private n: number;
  private m: number;
  private turns: number;
  /** linha do meio de uma mangueira */
  private c: Float32Array;
  parked = false;
  /** balanço: lado e comprimento, com velocidade */
  private q = [0, 0, 0, 0];
  private time = 0;
  /** `between` = entre dois reboques: engates juntos e a barriga nunca abaixo de `floor` (mesa, para-lama e cambão ficam embaixo) */
  constructor(
    private at: P3,
    private between: { floor: number } | null = null,
  ) {
    if (between) this.parked = true;
    const hi = lod() === 0;
    this.turns = hi ? 21 : 16;
    this.n = this.turns * (hi ? 8 : 6) + 1;
    this.m = hi ? 4 : 3;
    const { n, m } = this;
    this.c = new Float32Array(n * 3);
    const N = 3 * n * m;
    const col = new Float32Array(N * 3);
    const ix: number[] = [];
    const k = new THREE.Color();
    for (let h = 0; h < 3; h++) {
      k.set(COL[h]);
      for (let i = 0; i < n * m; i++) k.toArray(col, (h * n * m + i) * 3);
      for (let i = 0; i < n - 1; i++)
        for (let j = 0; j < m; j++) {
          const a = h * n * m + i * m + j;
          const b = h * n * m + i * m + ((j + 1) % m);
          ix.push(a, b, a + m, b, b + m, a + m);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', (this.pos = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage)));
    g.setAttribute('normal', (this.nor = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage)));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(ix);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(at[0], at[1] - 0.2, at[2] - 1.2), 2.6);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.name = 'mangueiras';
    this.park();
  }
  /** recolhidas no suporte da cabine */
  park(): void {
    if (this.parked) return;
    this.parked = true;
    this.q.fill(0);
    const { c, n, at } = this;
    for (let h = 0; h < 3; h++) {
      const x = XA[h];
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        // sai reto da parede e pende em U, uma por dentro da outra
        const out = Math.min(1, Math.min(t, 1 - t) / 0.07);
        c[i * 3] = at[0] + x * Math.cos(Math.PI * t) * (1 + 0.12 * Math.sin(Math.PI * t));
        c[i * 3 + 1] = at[1] - (0.2 + x * 1.15) * Math.sin(Math.PI * t) ** 0.72;
        c[i * 3 + 2] = at[2] - 0.06 - 0.055 * out;
      }
      this.coil(h);
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
  /** esticadas até o painel `p` (referencial de `cart`); ax, ay, v = movimento do caminhão */
  pull(cart: THREE.Object3D, p: P3, dt: number, ax: number, ay: number, v: number): void {
    const { mesh, c, n, at, q, between } = this;
    if (!mesh.visible) return;
    this.parked = false;
    mesh.updateWorldMatrix(true, false);
    cart.updateWorldMatrix(true, false);
    _m.copy(mesh.matrixWorld).invert().multiply(cart.matrixWorld);
    // mola: a barriga fica para trás de cada movimento
    const h0 = Math.min(0.05, Math.max(0, dt));
    this.time += h0;
    for (let k = 0; k < 2; k++) {
      const to = k ? -ax * 0.022 : -ay * 0.03;
      for (let s = 0; s < 2; s++) {
        q[k + 2] += ((to - q[k]) * 60 - q[k + 2] * 3.2) * h0 * 0.5;
        q[k] = Math.max(-0.16, Math.min(0.16, q[k] + q[k + 2] * h0 * 0.5));
      }
    }
    const buzz = Math.min(1, Math.abs(v) / 22) * 0.014;
    for (let h = 0; h < 3; h++) {
      _b.set(p[0] + XB[h], p[1], p[2] + 0.03).applyMatrix4(_m);
      const x0 = at[0] + (between ? XR : XA)[h];
      const y0 = at[1];
      const z0 = at[2] - 0.06;
      const dx = _b.x - x0;
      const dy = _b.y - y0;
      const dz = _b.z - z0;
      const d = Math.hypot(dx, dy, dz);
      let sag = 0.1 + 0.42 * Math.max(0, Math.min(1, (3 - d) / 2)) + h * 0.03;
      if (between) sag = Math.max(0.05, Math.min(0.12 + 0.12 * d, y0 + dy / 2 - between.floor));
      const lx = q[0] * (between ? 0.3 : 1) + buzz * Math.sin(this.time * 8.3 + h * 1.9);
      const lz = q[1] * (between ? 0.3 : 1);
      const ly = (between ? 0.4 : 1) * buzz * Math.sin(this.time * 11.7 + h * 2.3);
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const w = 4 * t * (1 - t);
        c[i * 3] = x0 + dx * t + lx * w;
        c[i * 3 + 1] = y0 + dy * t - (sag + ly) * w;
        c[i * 3 + 2] = z0 + dz * t + lz * w;
      }
      this.coil(h);
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
  /** enrola a mangueira h em volta da linha do meio */
  private coil(h: number): void {
    const { c, n, m, turns } = this;
    const P = this.pos.array as Float32Array;
    const N = this.nor.array as Float32Array;
    let len = 0;
    for (let i = 3; i < n * 3; i += 3) len += Math.hypot(c[i] - c[i - 3], c[i + 1] - c[i - 2], c[i + 2] - c[i - 1]);
    const rise = len / (turns * Math.PI * 2);
    let o = h * n * m * 3;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1) * 3;
      const b = Math.min(n - 1, i + 1) * 3;
      let tx = c[b] - c[a];
      let ty = c[b + 1] - c[a + 1];
      let tz = c[b + 2] - c[a + 2];
      let l = Math.hypot(tx, ty, tz) || 1;
      tx /= l;
      ty /= l;
      tz /= l;
      // base que não vira: a linha anda no plano da parede (U) ou para trás; o eixo de apoio é o mais torto a ela
      const zz = Math.abs(tz) < 0.72;
      let ux = zz ? ty : -tz;
      let uy = zz ? -tx : 0;
      let uz = zz ? 0 : tx;
      l = Math.hypot(ux, uy, uz) || 1;
      ux /= l;
      uy /= l;
      uz /= l;
      const vx = uy * tz - uz * ty;
      const vy = uz * tx - ux * tz;
      const vz = ux * ty - uy * tx;
      const t = i / (n - 1);
      const e = Math.min(1, Math.min(t, 1 - t) / 0.1);
      const k = R * e * e * (3 - 2 * e);
      const f = t * turns * Math.PI * 2;
      const cf = Math.cos(f);
      const sf = Math.sin(f);
      const nx = ux * cf + vx * sf;
      const ny = uy * cf + vy * sf;
      const nz = uz * cf + vz * sf;
      // rumo da própria mangueira: avança um pouco e gira
      let gx = tx * rise + (vx * cf - ux * sf) * k;
      let gy = ty * rise + (vy * cf - uy * sf) * k;
      let gz = tz * rise + (vz * cf - uz * sf) * k;
      l = Math.hypot(gx, gy, gz) || 1;
      gx /= l;
      gy /= l;
      gz /= l;
      const bx = gy * nz - gz * ny;
      const by = gz * nx - gx * nz;
      const bz = gx * ny - gy * nx;
      // engate mais grosso nas pontas
      const r = t < 0.025 || t > 0.975 ? r0 * 1.9 : r0;
      const X = c[i * 3] + nx * k;
      const Y = c[i * 3 + 1] + ny * k;
      const Z = c[i * 3 + 2] + nz * k;
      for (let j = 0; j < m; j++) {
        const q = (j / m) * Math.PI * 2;
        const cq = Math.cos(q);
        const sq = Math.sin(q);
        N[o] = nx * cq + bx * sq;
        N[o + 1] = ny * cq + by * sq;
        N[o + 2] = nz * cq + bz * sq;
        P[o] = X + N[o] * r;
        P[o + 1] = Y + N[o + 1] * r;
        P[o + 2] = Z + N[o + 2] * r;
        o += 3;
      }
    }
  }
  dispose(): void {
    this.mesh.geometry.dispose();
  }
}
