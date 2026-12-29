/* ============================================================
 *  JANGADA BLOOP — barco de montar, peça por peça.
 *  Casco trincado de verdade: quilha, roda de proa, espelho de popa,
 *  cavernas, tábuas sobrepostas (cada uma com a sua cor e espessura),
 *  borda, bancos, paneiro, remos. Depois: flutuadores, leme, mastro e
 *  vela, motor de popa com tanque, hélice de girocóptero.
 *  Frente = +z; a borda fica em y≈0 no meio do barco (como os outros).
 *  Bits: 32 cavernas, 64 tábuas (casco fechado), 128 bancos e remos,
 *        1 flutuadores, 2 vela, 4 leme, 8 motor, 16 hélice.
 * ============================================================ */
import * as THREE from 'three';
import { MAT, box, clean, cyl, initMats, merge, sph } from './models';
import type { BoatModel } from './models2';

export const KIT_L = 4.6;
export const KIT_W = 1.5;
const D = 0.6;

const C = new THREE.Color();
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
function geo(pos: number[], col: number[], idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return clean(g);
}
/** tubo ao longo de pontos (raio pode variar) */
function tube(pts: THREE.Vector3[], r: number | ((u: number) => number), seg: number, col: string, tone = 0.1): THREE.BufferGeometry {
  const pos: number[] = [];
  const cl: number[] = [];
  const idx: number[] = [];
  const up = V(0, 1, 0);
  const t = V(0, 0, 0);
  const a = V(0, 0, 0);
  const b = V(0, 0, 0);
  for (let i = 0; i < pts.length; i++) {
    t.copy(pts[Math.min(pts.length - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
    a.crossVectors(t, Math.abs(t.y) > 0.92 ? V(1, 0, 0) : up).normalize();
    b.crossVectors(t, a).normalize();
    const u = i / (pts.length - 1);
    const rr = typeof r === 'number' ? r : r(u);
    for (let s = 0; s < seg; s++) {
      const an = (s / seg) * Math.PI * 2 + Math.PI / seg;
      const cx = Math.cos(an) * rr;
      const sy = Math.sin(an) * rr;
      pos.push(pts[i].x + a.x * cx + b.x * sy, pts[i].y + a.y * cx + b.y * sy, pts[i].z + a.z * cx + b.z * sy);
      C.set(col).multiplyScalar(1 - tone + ((i * 7 + s * 3) % 5) * tone * 0.4);
      cl.push(C.r, C.g, C.b);
    }
  }
  for (let i = 0; i < pts.length - 1; i++)
    for (let s = 0; s < seg; s++) {
      const p = i * seg + s;
      const q = i * seg + ((s + 1) % seg);
      idx.push(p, q, p + seg, q, q + seg, p + seg);
    }
  // tampas
  for (const [i, flip] of [[0, false], [pts.length - 1, true]] as const) {
    const c0 = pos.length / 3;
    pos.push(pts[i].x, pts[i].y, pts[i].z);
    C.set(col).multiplyScalar(0.8);
    cl.push(C.r, C.g, C.b);
    for (let s = 0; s < seg; s++) {
      const p = i * seg + s;
      const q = i * seg + ((s + 1) % seg);
      if (flip) idx.push(c0, p, q);
      else idx.push(c0, q, p);
    }
  }
  return geo(pos, cl, idx);
}

/* ------------------------------ forma do casco ------------------------------ */
/** meia boca na borda: popa de espelho (larga), proa fina */
function beam(t: number): number {
  const k = t < 0.45 ? 0.66 + 0.34 * Math.sin((t / 0.45) * Math.PI * 0.5) : Math.pow(Math.max(0, Math.cos(((t - 0.45) / 0.55) * Math.PI * 0.5)), 0.62);
  return (KIT_W / 2) * k;
}
/** quanto a quilha sobe (proa levantada, popa um pouco) */
function lift(t: number): number {
  return D * 0.62 * Math.pow(Math.max(0, (t - 0.58) / 0.42), 2.3) + D * 0.14 * Math.pow(Math.max(0, (0.28 - t) / 0.28), 2);
}
/** ponto do casco: t 0 popa … 1 proa; s 0 quilha … 1 borda; lado ±1; off = para fora (+) ou para dentro (−) */
function hull(t: number, s: number, side: number, off = 0, out = V(0, 0, 0)): THREE.Vector3 {
  const a = s * Math.PI * 0.5;
  const B = beam(t);
  const dep = D * (0.8 + 0.2 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5)) - lift(t) * 0.55;
  const sheer = 0.2 * D * (2 * t - 1) * (2 * t - 1) + (t > 0.7 ? (t - 0.7) * 0.5 : 0);
  const x = B * Math.pow(Math.sin(a), 0.72);
  const y = -dep * Math.pow(Math.cos(a), 1.25) + lift(t) * (1 - s * 0.45) + sheer * s;
  // normal aproximada da seção (para a espessura das tábuas)
  const nx = Math.sin(a) * 0.85 + 0.15;
  const ny = -Math.cos(a);
  const nl = Math.hypot(nx, ny) || 1;
  return out.set(side * (x + (nx / nl) * off), y + (ny / nl) * off, (t - 0.5) * KIT_L);
}

const WOODS = ['#c08a52', '#b47c46', '#cc9a62', '#a8703c', '#bd8850'];
/** tábuas do costado: NS por lado, cada uma por cima da de baixo (trincado), com espessura */
function strakes(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const NS = 5;
  const NT = 20;
  const T0 = 0.0;
  const T1 = 0.985;
  const p = V(0, 0, 0);
  for (const side of [-1, 1])
    for (let k = 0; k < NS; k++) {
      const s0 = Math.max(0.02, k / NS - 0.03);
      const s1 = (k + 1) / NS;
      const base = pos.length / 3;
      const wood = WOODS[(k + (side > 0 ? 2 : 0)) % WOODS.length];
      // 4 fileiras por anel: fora-baixo, fora-cima, dentro-cima, dentro-baixo
      for (let i = 0; i <= NT; i++) {
        const t = T0 + (i / NT) * (T1 - T0);
        // emenda de tábua: cada trecho com um tom (as tábuas não têm o comprimento do barco inteiro)
        const seg = Math.floor((i + k * 3) / 7);
        const tone = 0.86 + (((seg * 5 + k * 3) % 7) / 7) * 0.24;
        const rows: [number, number, number][] = [
          [s0, 0.03, 0.72],
          [s1, 0.008, 1],
          [s1, -0.024, 0.9],
          [s0, -0.006, 0.8],
        ];
        for (const [s, off, sh] of rows) {
          hull(t, s, side, off, p);
          pos.push(p.x, p.y, p.z);
          C.set(wood).multiplyScalar(tone * sh);
          col.push(C.r, C.g, C.b);
        }
      }
      for (let i = 0; i < NT; i++)
        for (let r = 0; r < 4; r++) {
          const a = base + i * 4 + r;
          const b = base + i * 4 + ((r + 1) % 4);
          const c = a + 4;
          const d = b + 4;
          if (side > 0) idx.push(a, c, b, b, c, d);
          else idx.push(a, b, c, b, d, c);
        }
    }
  return geo(pos, col, idx);
}
/** espelho de popa: tábua grossa fechando a traseira */
function transom(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const N = 8;
  const p = V(0, 0, 0);
  for (const [dz, flip] of [[-0.03, false], [0.035, true]] as const) {
    const base = pos.length / 3;
    hull(0, 1, 1, 0, p);
    const top = p.y;
    pos.push(0, top, p.z + dz);
    C.set('#8a5a30');
    col.push(C.r, C.g, C.b);
    for (let i = 0; i <= N * 2; i++) {
      const side = i <= N ? -1 : 1;
      const s = i <= N ? 1 - i / N : (i - N) / N;
      hull(0, s, side, 0.01, p);
      pos.push(p.x, p.y, p.z + dz);
      C.set(i % 2 ? '#94622f' : '#7e5229');
      col.push(C.r, C.g, C.b);
    }
    for (let i = 1; i <= N * 2; i++) {
      if (flip) idx.push(base, base + i + 1, base + i);
      else idx.push(base, base + i, base + i + 1);
    }
  }
  return geo(pos, col, idx);
}
function keelPts(y0: number): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const p = hull(t, 0, 1, 0);
    pts.push(V(0, p.y + y0, p.z));
  }
  return pts;
}
function rib(t: number): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 14; i++) {
    const u = i / 14;
    const side = u < 0.5 ? -1 : 1;
    const s = Math.abs(u - 0.5) * 2;
    pts.push(hull(t, Math.max(0.02, s * 0.98), side, -0.055).clone());
  }
  return tube(pts, 0.032, 5, '#7a5230');
}
function rail(side: number, r: number, col: string, s = 1, off = 0.03, dy = 0.02): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 18; i++) {
    const p = hull((i / 18) * 0.985, s, side, off).clone();
    p.y += dy;
    pts.push(p);
  }
  return tube(pts, r, 5, col);
}
function oar(): THREE.BufferGeometry {
  return merge([cyl(0.028, 0.034, 1.9, '#d0a068', 0, 0, 0), box(0.2, 0.55, 0.03, '#b27a40', 0, -1.2, 0), box(0.1, 0.12, 0.05, '#8a5a30', 0, 0.9, 0), cyl(0.05, 0.05, 0.1, '#4a3a2a', 0, -0.1, 0)]);
}
/** tambor de plástico lacrado (flutuador / berço) deitado ao longo de z */
function drum(len: number, r: number, col: string): THREE.BufferGeometry {
  const L: THREE.BufferGeometry[] = [cyl(r, r, len, col, 0, 0, 0, Math.PI / 2, 0, 0, 10)];
  for (const z of [-len * 0.32, 0, len * 0.32]) L.push(cyl(r * 1.06, r * 1.06, 0.05, col, 0, 0, z, Math.PI / 2, 0, 0, 10));
  for (const z of [-len / 2, len / 2]) L.push(sph(r * 0.98, col, 0, 0, z, 1, 1, 0.35, 8));
  L.push(cyl(0.05, 0.05, 0.05, '#2a2a33', 0, r * 0.75, len / 2 - 0.06, 0, 0, 0, 6));
  return merge(L);
}
/** amarração de corda em volta de (x, y, z) */
function lash(x: number, y: number, z: number, r: number, alongZ = true): THREE.BufferGeometry {
  const L: THREE.BufferGeometry[] = [];
  for (let i = -1; i <= 1; i++) L.push(cyl(r, r, 0.035, '#d8c8a0', x + (alongZ ? 0 : i * 0.045), y, z + (alongZ ? i * 0.045 : 0), alongZ ? Math.PI / 2 : 0, 0, alongZ ? 0 : Math.PI / 2, 8));
  return merge(L);
}
/** vela latina com barriga e costuras (malha) */
function sailGeo(h: number, foot: number, col: string, stripe: string): THREE.BufferGeometry {
  const pos: number[] = [];
  const cl: number[] = [];
  const idx: number[] = [];
  const N = 8;
  for (let i = 0; i <= N; i++)
    for (let j = 0; j <= N; j++) {
      const v = i / N;
      const u = (j / N) * (1 - v);
      const belly = Math.sin(v * Math.PI) * Math.sin((u / Math.max(0.001, 1 - v)) * Math.PI) * 0.16;
      pos.push(belly, 0.1 + v * h, -u * foot);
      C.set(i % 3 === 1 ? stripe : col).multiplyScalar(0.92 + ((i + j) % 2) * 0.08);
      cl.push(C.r, C.g, C.b);
    }
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const a = i * (N + 1) + j;
      idx.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return clean(g);
}

/** casco fechado? (tábuas montadas) */
export const kitClosed = (parts: number) => !!(parts & 64);

export function customBoatModel(parts: number): BoatModel {
  initMats();
  const root = new THREE.Group();
  const L: THREE.BufferGeometry[] = [];
  let sail: THREE.Object3D | null = null;
  let prop: THREE.Object3D | null = null;
  let paddle: THREE.Object3D | null = null;
  let rotor: THREE.Object3D | null = null;
  const sternZ = -KIT_L / 2;
  // quilha, roda de proa e cadaste (sempre: é o começo do barco)
  L.push(tube(keelPts(-0.05), 0.055, 4, '#6e4a2a'));
  const stem: THREE.Vector3[] = [];
  for (let i = 0; i <= 8; i++) {
    const s = i / 8;
    const p = hull(0.985, s, 1, 0);
    stem.push(V(0, p.y + (s > 0.9 ? 0.14 * (s - 0.9) * 10 : 0), p.z + 0.03));
  }
  L.push(tube(stem, 0.06, 4, '#6e4a2a'));
  L.push(box(0.1, 0.5, 0.08, '#6e4a2a', 0, hull(0, 0.5, 1).y, sternZ, 0, 0, 0));
  const closed = kitClosed(parts);
  if (!closed) {
    // berço flutuante: enquanto o casco não fecha, a quilha fica apoiada em dois tambores
    for (const z of [-1.2, 1.1]) {
      const g = drum(1.5, 0.24, z < 0 ? '#3f8fd0' : '#e0863a');
      g.rotateY(Math.PI / 2);
      g.translate(0, -D - 0.12, z);
      L.push(g, box(0.12, 0.3, 0.12, '#8a5a30', 0.25, -D + 0.12, z), box(0.12, 0.3, 0.12, '#8a5a30', -0.25, -D + 0.12, z));
    }
    for (const x of [-0.6, 0.6]) L.push(box(0.09, 0.09, 3.0, '#a87440', x, -D + 0.1, 0));
  }
  if (parts & 32) {
    for (const t of [0.1, 0.22, 0.34, 0.46, 0.58, 0.7, 0.82]) L.push(rib(t));
    // longarina por dentro, ligando as cavernas
    for (const side of [-1, 1]) L.push(rail(side, 0.025, '#8a5a30', 0.55, -0.07, 0));
  }
  if (closed) {
    L.push(strakes(), transom());
    for (const side of [-1, 1]) L.push(rail(side, 0.045, '#6e4a2a'), rail(side, 0.022, '#4e3420', 0.8, 0.045, 0));
    // capa de proa com argola e cabo enrolado
    const b = hull(0.9, 1, 1);
    L.push(box(b.x * 1.6, 0.04, 0.42, '#8a5a30', 0, b.y + 0.02, b.z + 0.05), cyl(0.06, 0.06, 0.02, '#9aa4b0', 0, b.y + 0.07, b.z + 0.16, 0, 0, 0, 8));
    for (let i = 0; i < 3; i++) L.push(cyl(0.13 - i * 0.03, 0.13 - i * 0.03, 0.035, '#d8c8a0', 0, b.y + 0.06 + i * 0.03, b.z - 0.06, 0, 0, 0, 9));
  }
  if (parts & 128) {
    // bancos atravessados, paneiro (tábuas do fundo), toleteiras e remos
    for (const t of [0.3, 0.56]) {
      const p = hull(t, 0.86, 1, -0.05);
      L.push(box(p.x * 2, 0.045, 0.26, '#c89a62', 0, p.y, p.z), box(0.06, 0.2, 0.2, '#8a5a30', p.x - 0.05, p.y - 0.1, p.z), box(0.06, 0.2, 0.2, '#8a5a30', -p.x + 0.05, p.y - 0.1, p.z));
    }
    for (let i = -1; i <= 1; i++) L.push(box(0.2, 0.03, 2.5, i ? '#b88a54' : '#c89a62', i * 0.23, hull(0.4, 0.12, 1).y + 0.06, -0.15));
    for (const side of [-1, 1]) {
      const p = hull(0.44, 1, side, 0.03);
      L.push(box(0.04, 0.12, 0.04, '#3a3a44', p.x, p.y + 0.09, p.z - 0.05), box(0.04, 0.12, 0.04, '#3a3a44', p.x, p.y + 0.09, p.z + 0.05));
    }
    // um remo descansa dentro; o outro é o que mexe quando rema
    const rest = oar();
    rest.rotateX(Math.PI / 2 - 0.06);
    rest.translate(-0.3, -0.2, 0.2);
    L.push(rest);
    if (!(parts & 8) && !(parts & 2)) {
      const pg = new THREE.Group();
      pg.add(new THREE.Mesh(oar(), MAT.vc));
      pg.position.set(0.62, 0.42, -0.2);
      root.add(pg);
      paddle = pg;
    }
  }
  if (parts & 1) {
    // flutuadores: de cada lado, dois tambores em linha amarrados a duas varas de bambu curvadas
    for (const side of [-1, 1]) {
      for (const z of [-0.78, 0.78]) {
        const g = drum(1.45, 0.2, side > 0 ? '#3f8fd0' : '#e85a8a');
        g.translate(side * 1.45, -0.2, z);
        L.push(g);
      }
      L.push(box(0.08, 0.06, 3.0, '#b88a54', side * 1.45, 0.0, 0));
      for (const z of [-0.85, 0.85]) {
        const g0 = hull(z > 0 ? 0.68 : 0.32, 1, side, 0.02);
        L.push(tube([V(0, g0.y + 0.07, z), V(side * 0.7, g0.y + 0.13, z), V(side * 1.2, 0.1, z), V(side * 1.45, 0.02, z)], 0.04, 6, '#c8b060'));
        L.push(lash(side * 1.45, 0.02, z, 0.075, false), lash(side * (g0.x + 0.02), g0.y + 0.08, z, 0.06, false));
      }
    }
  }
  if (parts & 4) {
    // leme: porta com ferragens no cadaste e cana para dentro do barco
    const y0 = hull(0, 0.4, 1).y;
    L.push(box(0.05, 0.95, 0.42, '#3a6ad8', 0, y0 - 0.12, sternZ - 0.27, 0.06, 0, 0), box(0.07, 1.25, 0.08, '#2a4aa8', 0, y0 + 0.05, sternZ - 0.07, 0.06, 0, 0));
    for (const dy of [-0.3, 0.2]) L.push(box(0.1, 0.05, 0.2, '#9aa4b0', 0, y0 + dy, sternZ - 0.08));
    L.push(tube([V(0, y0 + 0.66, sternZ - 0.05), V(0, y0 + 0.7, sternZ + 0.5), V(0, y0 + 0.66, sternZ + 0.95)], 0.028, 5, '#8a5a30'), sph(0.05, '#ffd34a', 0, y0 + 0.66, sternZ + 0.97));
  }
  if (parts & 8) {
    // motor de popa: grampo no espelho, capô, coluna, placa, quilha e hélice; tanque vermelho com mangueira
    const mx = parts & 4 ? 0.42 : 0;
    const ty = hull(0, 1, 1).y;
    L.push(box(0.3, 0.3, 0.14, '#3a3a44', mx, ty - 0.05, sternZ - 0.02));
    L.push(sph(0.19, '#2e3440', mx, ty + 0.26, sternZ - 0.2, 0.9, 0.85, 1.3, 9), box(0.28, 0.05, 0.42, '#e8443a', mx, ty + 0.16, sternZ - 0.2), box(0.14, 0.04, 0.16, '#c8d0e0', mx, ty + 0.42, sternZ - 0.2));
    L.push(box(0.11, 0.95, 0.15, '#4a505c', mx, ty - 0.4, sternZ - 0.22), box(0.28, 0.03, 0.34, '#4a505c', mx, ty - 0.72, sternZ - 0.26), box(0.04, 0.3, 0.26, '#3a3a44', mx, ty - 0.95, sternZ - 0.22, 0.2, 0, 0));
    L.push(tube([V(mx, ty + 0.32, sternZ + 0.02), V(mx - 0.1, ty + 0.36, sternZ + 0.45)], 0.025, 5, '#3a3a44'), sph(0.045, '#e8443a', mx - 0.1, ty + 0.36, sternZ + 0.47));
    const fy = hull(0.2, 0.12, 1).y;
    L.push(box(0.42, 0.24, 0.3, '#e8443a', -0.25, fy + 0.2, sternZ + 0.75, 0, 0, 0, 0.05), cyl(0.05, 0.05, 0.05, '#2a2a33', -0.25, fy + 0.34, sternZ + 0.68, 0, 0, 0, 6));
    L.push(tube([V(-0.25, fy + 0.3, sternZ + 0.62), V(-0.1, fy + 0.2, sternZ + 0.35), V(mx, ty + 0.05, sternZ + 0.02)], 0.016, 4, '#22252c'));
    const pg = new THREE.Group();
    const blades: THREE.BufferGeometry[] = [cyl(0.05, 0.035, 0.14, '#c8d0e0', 0, 0, 0, Math.PI / 2, 0, 0, 6)];
    for (let i = 0; i < 3; i++) {
      const g = box(0.2, 0.1, 0.018, '#d8dde8', 0.12, 0, 0, 0.5, 0, 0);
      g.rotateZ((i / 3) * Math.PI * 2);
      blades.push(g);
    }
    pg.add(new THREE.Mesh(merge(blades), MAT.vc));
    pg.position.set(mx, ty - 0.82, sternZ - 0.36);
    root.add(pg);
    prop = pg;
  }
  if (parts & 2) {
    // mastro passando pelo banco, retranca, vela com barriga e três cabos
    const mz = 0.55;
    const base = hull(0.62, 0.1, 1).y;
    const H = 3.7;
    L.push(tube([V(0, base, mz), V(0, base + H * 0.5, mz), V(0, base + H, mz - 0.05)], (u) => 0.062 - u * 0.022, 7, '#a8783a'), box(0.26, 0.07, 0.26, '#6e4a2a', 0, base + 0.04, mz));
    L.push(tube([V(0, 0.42, mz - 0.05), V(0, 0.4, mz - 2.05)], 0.034, 6, '#a8783a'), lash(0, 0.42, mz - 0.07, 0.075), cyl(0.04, 0.04, 0.03, '#ffd34a', 0, base + H + 0.02, mz - 0.05, 0, 0, 0, 6));
    for (const side of [-1, 1]) {
      const g0 = hull(0.52, 1, side, 0.03);
      L.push(tube([V(0, base + H - 0.15, mz - 0.03), V(g0.x, g0.y + 0.03, g0.z)], 0.011, 3, '#d8c8a0'));
    }
    L.push(tube([V(0, base + H - 0.15, mz - 0.03), V(0, stem[8].y, stem[8].z)], 0.011, 3, '#d8c8a0'));
    const s = new THREE.Mesh(sailGeo(H - 0.75, 1.95, '#fff3d8', '#ffb84a'), MAT.cloth);
    s.position.set(0, 0.42, mz - 0.08);
    root.add(s);
    sail = s;
  }
  if (parts & 16) {
    // girocóptero: pórtico de tubos nas bordas, cabeçote e duas pás afiladas; estabilizador na popa
    const h = parts & 2 ? 4.3 : 2.7;
    const rz = -0.85;
    for (const side of [-1, 1]) {
      const g0 = hull(0.2, 1, side, 0.02);
      const g1 = hull(0.42, 1, side, 0.02);
      L.push(tube([V(g0.x, g0.y, g0.z), V(0, h, rz)], 0.035, 5, '#7a808c'), tube([V(g1.x, g1.y, g1.z), V(0, h, rz)], 0.035, 5, '#7a808c'));
    }
    L.push(cyl(0.11, 0.13, 0.22, '#3a3a44', 0, h + 0.05, rz, 0, 0, 0, 8));
    L.push(box(0.04, 0.6, 0.55, '#ffb84a', 0, hull(0, 1, 1).y + 0.45, sternZ + 0.2), box(0.9, 0.04, 0.3, '#ffb84a', 0, hull(0, 1, 1).y + 0.72, sternZ + 0.2));
    const rg = new THREE.Group();
    const bl: THREE.BufferGeometry[] = [cyl(0.09, 0.09, 0.1, '#c8d0e0', 0, 0, 0, 0, 0, 0, 8), box(0.9, 0.03, 0.05, '#7a808c', 0, 0.09, 0, 0, Math.PI / 2, 0)];
    for (const side of [-1, 1]) {
      bl.push(box(1.5, 0.035, 0.3, '#ffd34a', side * 0.85, 0, 0, 0.06 * side, 0, 0), box(0.95, 0.03, 0.2, '#ffd34a', side * 2.05, 0, 0.02 * side, 0.06 * side, 0, 0), box(0.2, 0.032, 0.21, '#e8443a', side * 2.6, 0, 0.02 * side, 0.06 * side, 0, 0));
    }
    rg.add(new THREE.Mesh(merge(bl), MAT.vc));
    rg.position.set(0, h + 0.2, rz);
    root.add(rg);
    rotor = rg;
  }
  const body = new THREE.Mesh(merge(L), MAT.vc);
  body.castShadow = true;
  root.add(body);
  // só o casco (sem flutuadores, leme nem motor): é por ele que a água comum mede o vão seco
  let dry: THREE.Object3D | null = null;
  if (closed) {
    const hm = new THREE.Mesh(merge([strakes(), transom()]), MAT.vc);
    hm.visible = false;
    dry = new THREE.Group();
    dry.add(hm);
    root.add(dry);
  }
  return { root, sail, prop, paddle, rotor, hull: dry };
}
