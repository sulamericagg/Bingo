/* ============================================================
 *  GFX — GEOMETRIA PROCEDURAL DE QUALIDADE (o fim do "modelado com caixas").
 *  Tudo devolve BufferGeometry indexada com normais SUAVES corretas, UV em
 *  metros (texturas PBR repetem na escala certa) e, quando faz sentido, cor
 *  por vértice com oclusão assada.
 *
 *   rockGeometry / cliffGeometry   rochas e penhascos por ruído 3D
 *   bevelBox                       caixa CHANFRADA (44 triângulos, sombreia como arredondada)
 *   lathe                          torno (panelas, torres, bicos, chaminés) com quinas vivas onde pedir
 *   sweep / tube                   varredura de um perfil por um caminho (canos, trilhos, corrimãos, cabos)
 *   fuselage                       casco por seções (avião, barco, carro, foguete)
 *   extrudeShape                   extrusão de contorno 2D com chanfro (asas, placas, letreiros)
 *   makeLOD                        LOD simples (THREE.LOD) a partir de uma função de detalhe
 *   smoothNormals / bakeAO / mergeColored  utilidades
 * ============================================================ */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm3, ridged3, rng, vnoise3 } from './noise';

const V = THREE.Vector3;

/* ------------------------------ utilidades ------------------------------ */
/** UV sem emenda por projeção enviesada (bom para ruído/rocha em malhas suaves) */
function skewUV(g: THREE.BufferGeometry, scale: number): void {
  const p = g.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    uv[i * 2] = (x + z * 0.41 + y * 0.13) * scale;
    uv[i * 2 + 1] = (y + z * 0.27 - x * 0.11) * scale;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
/** Solda vértices e recalcula normais; `creaseDeg` > 0 mantém quinas acima do ângulo. */
export function smoothNormals(g: THREE.BufferGeometry, creaseDeg = 0): THREE.BufferGeometry {
  if (creaseDeg > 0) return toCreasedNormals(g, (creaseDeg * Math.PI) / 180);
  const c = g.clone();
  c.deleteAttribute('normal');
  c.deleteAttribute('uv');
  const m = mergeVertices(c, 1e-4);
  m.computeVertexNormals();
  return m;
}
/**
 * Oclusão assada na cor do vértice: escurece perto do chão (`y0`..`y0+height`),
 * faces viradas para baixo e (se houver) multiplica a cor existente.
 */
export function bakeAO(g: THREE.BufferGeometry, o: { y0?: number; height?: number; strength?: number; color?: THREE.ColorRepresentation } = {}): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const y0 = o.y0 ?? 0;
  const hh = o.height ?? 0.5;
  const st = o.strength ?? 0.35;
  const base = new THREE.Color(o.color ?? 0xffffff);
  const old = g.getAttribute('color') as THREE.BufferAttribute | undefined;
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    let k = 1 - st * (1 - Math.min(1, Math.max(0, (p.getY(i) - y0) / hh)));
    if (n && n.getY(i) < -0.3) k *= 1 - st * 0.6;
    c[i * 3] = (old ? old.getX(i) : base.r) * k;
    c[i * 3 + 1] = (old ? old.getY(i) : base.g) * k;
    c[i * 3 + 2] = (old ? old.getZ(i) : base.b) * k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
/** Junta peças numa malha só (1 chamada de desenho) pintando cada uma com cor por vértice. */
export function mergeColored(parts: { geo: THREE.BufferGeometry; color?: THREE.ColorRepresentation; matrix?: THREE.Matrix4 }[], dispose = true): THREE.BufferGeometry {
  const col = new THREE.Color();
  const list = parts.map((p) => {
    let g = p.matrix ? p.geo.clone().applyMatrix4(p.matrix) : p.geo;
    if (!g.index) g = mergeVertices(g);
    if (!g.getAttribute('uv')) skewUV(g, 1);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const n = g.getAttribute('position').count;
    const old = g.getAttribute('color') as THREE.BufferAttribute | undefined;
    col.set(p.color ?? 0xffffff);
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      c[i * 3] = col.r * (old ? old.getX(i) : 1);
      c[i * 3 + 1] = col.g * (old ? old.getY(i) : 1);
      c[i * 3 + 2] = col.b * (old ? old.getZ(i) : 1);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', g.getAttribute('position'));
    out.setAttribute('normal', g.getAttribute('normal'));
    out.setAttribute('uv', g.getAttribute('uv'));
    out.setAttribute('color', new THREE.BufferAttribute(c, 3));
    out.setIndex(g.index);
    return out;
  });
  const m = mergeGeometries(list, false)!;
  if (dispose) for (const p of parts) p.geo.dispose();
  return m;
}

/* ------------------------------ rochas ------------------------------ */
export interface RockOptions {
  radius?: number;
  /** subdivisões do icosaedro (0 = 20 faces … 3 = 1280). Padrão 2 (320 triângulos). */
  detail?: number;
  seed?: number;
  /** 0 = seixo liso … 1 = pedra bem quebrada */
  roughness?: number;
  /** achatamento por eixo */
  squash?: [number, number, number];
  /** fração de baixo cortada reta (assenta no chão) */
  flat?: number;
  /** escala do UV (repetições por metro) */
  uvScale?: number;
}
/** Rocha por ruído 3D: forma grande (fbm) + arestas (cristas) + lascas; normais suaves; oclusão na cor. */
export function rockGeometry(o: RockOptions = {}): THREE.BufferGeometry {
  const R = o.radius ?? 1;
  const seed = o.seed ?? 1;
  const rough = o.roughness ?? 0.5;
  const sq = o.squash ?? [1, 0.78, 1];
  const ico = new THREE.IcosahedronGeometry(1, Math.max(0, Math.min(4, Math.round(o.detail ?? 2))));
  ico.deleteAttribute('normal');
  ico.deleteAttribute('uv');
  const g = mergeVertices(ico, 1e-4);
  ico.dispose();
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  const r = rng(seed * 7919);
  const ox = r() * 50;
  const oy = r() * 50;
  const oz = r() * 50;
  // planos de corte: facetas grandes como pedra quebrada
  const cuts: [number, number, number, number][] = [];
  const nc = Math.round(2 + rough * 5);
  for (let i = 0; i < nc; i++) {
    const u = r() * 2 - 1;
    const a = r() * 6.2832;
    const s = Math.sqrt(1 - u * u);
    cuts.push([s * Math.cos(a), u * 0.7, s * Math.sin(a), 0.72 + r() * 0.22]);
  }
  const flat = o.flat ?? 0.22;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const big = fbm3(x * 1.1 + ox, y * 1.1 + oy, z * 1.1 + oz, 3, seed) - 0.5;
    const rd = ridged3(x * 2.2 + ox, y * 2.2 + oy, z * 2.2 + oz, 3, seed + 3) - 0.45;
    const fine = vnoise3(x * 7 + ox, y * 7 + oy, z * 7 + oz, seed + 9) - 0.5;
    let d = 1 + big * (0.35 + rough * 0.45) + rd * rough * 0.3 + fine * rough * 0.07;
    for (const c of cuts) {
      const t = x * c[0] + y * c[1] + z * c[2];
      if (t * d > c[3]) d = c[3] / Math.max(t, 1e-3);
    }
    let py = y * d * sq[1];
    const cut = -sq[1] * (1 - flat);
    let ao = 0.78 + big * 0.5 + rd * 0.2;
    if (py < cut) {
      py = cut;
      ao *= 0.6;
    }
    ao *= 0.72 + 0.28 * Math.min(1, (py - cut) / (sq[1] * 0.6));
    p.setXYZ(i, x * d * sq[0] * R, (py - cut) * R, z * d * sq[2] * R);
    const k = Math.min(1.1, Math.max(0.45, ao));
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  skewUV(g, o.uvScale ?? 0.5);
  g.computeBoundingSphere();
  return g;
}

export interface CliffOptions {
  width?: number;
  height?: number;
  /** quanto o paredão avança/recua (m) */
  depth?: number;
  /** vértices por metro */
  density?: number;
  seed?: number;
  /** número de camadas de estrato (degraus horizontais) */
  strata?: number;
  uvScale?: number;
}
/** Penhasco: parede em XY (frente para +Z) com estratos, fendas verticais e topo arredondado. */
export function cliffGeometry(o: CliffOptions = {}): THREE.BufferGeometry {
  const W = o.width ?? 20;
  const H = o.height ?? 8;
  const D = o.depth ?? 1.6;
  const den = o.density ?? 1.2;
  const seed = o.seed ?? 1;
  const nx = Math.max(4, Math.round(W * den));
  const ny = Math.max(4, Math.round(H * den));
  const st = o.strata ?? 5;
  const pos = new Float32Array((nx + 1) * (ny + 1) * 3);
  const col = new Float32Array((nx + 1) * (ny + 1) * 3);
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const u = i / nx;
      const v = j / ny;
      const x = (u - 0.5) * W;
      const y = v * H;
      const big = fbm3(x * 0.12, y * 0.1, seed, 4, seed) - 0.5;
      const lay = v * st + (fbm3(x * 0.08, y * 0.3, 3.1, 2, seed + 1) - 0.5) * 0.8;
      const step = Math.pow(Math.abs(((lay % 1) + 1) % 1 - 0.5) * 2, 0.6);
      const crack = ridged3(x * 0.55, y * 0.12, seed * 1.7, 3, seed + 2);
      const fine = vnoise3(x * 1.7, y * 1.7, seed, seed + 3) - 0.5;
      const top = Math.pow(v, 6);
      const z = big * D * 1.6 + (step - 0.5) * D * 0.35 - Math.pow(crack, 3) * D * 0.9 + fine * D * 0.18 - top * D * 1.4 + (1 - v) * D * 0.5;
      const k = (j * (nx + 1) + i) * 3;
      pos[k] = x + (vnoise3(x * 0.4, y * 0.4, 9, seed) - 0.5) * 0.4;
      pos[k + 1] = y;
      pos[k + 2] = z;
      const ao = Math.min(1.08, Math.max(0.42, 0.9 + big * 0.5 - Math.pow(crack, 3) * 0.55 + (step - 0.5) * 0.18 - (1 - Math.min(1, v * 5)) * 0.2));
      col[k] = col[k + 1] = col[k + 2] = ao;
    }
  const idx: number[] = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const b = a + 1;
      const c = a + nx + 1;
      const d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  skewUV(g, o.uvScale ?? 0.35);
  return g;
}

/* ------------------------------ caixa chanfrada ------------------------------ */
/**
 * Caixa com chanfro: 24 vértices, 44 triângulos. Os vértices guardam a normal
 * da face principal, então o chanfro interpola a luz e PARECE arredondado.
 * (x,y,z) do centro em 0; `bevel` em metros.
 */
export function bevelBox(w: number, h: number, d: number, bevel = 0.04, uvScale = 1): THREE.BufferGeometry {
  const b = Math.min(bevel, w * 0.45, h * 0.45, d * 0.45);
  const hx = w / 2;
  const hy = h / 2;
  const hz = d / 2;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  // índice do vértice: face (0..5: +x −x +y −y +z −z) × canto (4)
  const vi = new Map<string, number>();
  const H = [hx, hy, hz];
  const add = (axis: number, sign: number, s1: number, s2: number): number => {
    const key = axis + ':' + sign + ':' + s1 + ':' + s2;
    const got = vi.get(key);
    if (got !== undefined) return got;
    const a1 = (axis + 1) % 3;
    const a2 = (axis + 2) % 3;
    const p = [0, 0, 0];
    p[axis] = sign * H[axis];
    p[a1] = s1 * (H[a1] - b);
    p[a2] = s2 * (H[a2] - b);
    const n = [0, 0, 0];
    n[axis] = sign;
    const i = pos.length / 3;
    pos.push(p[0], p[1], p[2]);
    nor.push(n[0], n[1], n[2]);
    // UV em metros no plano da face
    uv.push((axis === 0 ? p[2] * -sign : p[0] * (axis === 2 ? sign : 1)) * uvScale, (axis === 1 ? p[2] * -sign : p[1]) * uvScale);
    vi.set(key, i);
    return i;
  };
  const tri = (a: number, b2: number, c: number) => {
    // garante sentido anti-horário visto de fora (normal média aponta para fora)
    const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
    const ux = pos[b2 * 3] - ax, uy = pos[b2 * 3 + 1] - ay, uz = pos[b2 * 3 + 2] - az;
    const vx = pos[c * 3] - ax, vy = pos[c * 3 + 1] - ay, vz = pos[c * 3 + 2] - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const cx = ax + (ux + vx) / 3, cy = ay + (uy + vy) / 3, cz = az + (uz + vz) / 3;
    if (nx * cx + ny * cy + nz * cz >= 0) idx.push(a, b2, c);
    else idx.push(a, c, b2);
  };
  // 6 faces
  for (let axis = 0; axis < 3; axis++)
    for (const sign of [1, -1]) {
      const a = add(axis, sign, -1, -1);
      const b2 = add(axis, sign, 1, -1);
      const c = add(axis, sign, 1, 1);
      const e = add(axis, sign, -1, 1);
      tri(a, b2, c);
      tri(a, c, e);
    }
  // 12 arestas: entre a face `axis` (sinal s) e a face `a1` (sinal t), ao longo de a2
  for (let axis = 0; axis < 3; axis++) {
    const a1 = (axis + 1) % 3;
    for (const s of [1, -1])
      for (const t of [1, -1]) {
        // na face `axis`: s1 = t (lado de a1), s2 = ±1 ; na face `a1`: (a1+1)%3 = a2 → s1 = ±1, (a1+2)%3 = axis → s2 = s
        const p0 = add(axis, s, t, -1);
        const p1 = add(axis, s, t, 1);
        const q0 = add(a1, t, -1, s);
        const q1 = add(a1, t, 1, s);
        tri(p0, p1, q1);
        tri(p0, q1, q0);
      }
  }
  // 8 cantos
  for (const sx of [1, -1])
    for (const sy of [1, -1])
      for (const sz of [1, -1]) {
        const s = [sx, sy, sz];
        const c0 = add(0, sx, sy, sz);
        const c1 = add(1, sy, sz, sx);
        const c2 = add(2, sz, sx, sy);
        void s;
        tri(c0, c1, c2);
      }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/* ------------------------------ loft (base do torno/varredura/casco) ------------------------------ */
interface LoftOpts {
  closed: boolean;
  capStart?: boolean;
  capEnd?: boolean;
  uvScale?: number;
  /** v (ao longo do caminho) acumulado em metros */
  vLen?: number[];
}
/** `rings[k]` = n pontos (x,y,z) da seção k. Normais suaves; costura corrigida; tampas com quina viva. */
function loft(rings: Float32Array[], n: number, o: LoftOpts): THREE.BufferGeometry {
  const m = rings.length;
  const cols = o.closed ? n + 1 : n;
  const us = o.uvScale ?? 1;
  const pos = new Float32Array(m * cols * 3);
  const uv = new Float32Array(m * cols * 2);
  // comprimento ao longo do caminho (centroide a centroide)
  const vLen = o.vLen ?? [];
  const cen = rings.map((r) => {
    let x = 0;
    let y = 0;
    let z = 0;
    for (let i = 0; i < n; i++) {
      x += r[i * 3];
      y += r[i * 3 + 1];
      z += r[i * 3 + 2];
    }
    return new V(x / n, y / n, z / n);
  });
  if (!o.vLen) {
    let acc = 0;
    for (let k = 0; k < m; k++) {
      if (k) acc += cen[k].distanceTo(cen[k - 1]);
      vLen.push(acc);
    }
  }
  for (let k = 0; k < m; k++) {
    const r = rings[k];
    let per = 0;
    for (let i = 0; i < cols; i++) {
      const s = i % n;
      const b = (k * cols + i) * 3;
      pos[b] = r[s * 3];
      pos[b + 1] = r[s * 3 + 1];
      pos[b + 2] = r[s * 3 + 2];
      if (i) {
        const q = (i - 1) % n;
        per += Math.hypot(r[s * 3] - r[q * 3], r[s * 3 + 1] - r[q * 3 + 1], r[s * 3 + 2] - r[q * 3 + 2]);
      }
      uv[(k * cols + i) * 2] = per * us;
      uv[(k * cols + i) * 2 + 1] = vLen[k] * us;
    }
  }
  const idx: number[] = [];
  for (let k = 0; k < m - 1; k++)
    for (let i = 0; i < cols - 1; i++) {
      const a = k * cols + i;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const nor = g.getAttribute('normal') as THREE.BufferAttribute;
  if (o.closed) {
    // costura: a 1ª e a última coluna são o mesmo ponto → média das normais
    for (let k = 0; k < m; k++) {
      const a = k * cols;
      const b = a + cols - 1;
      const x = nor.getX(a) + nor.getX(b);
      const y = nor.getY(a) + nor.getY(b);
      const z = nor.getZ(a) + nor.getZ(b);
      const l = Math.hypot(x, y, z) || 1;
      nor.setXYZ(a, x / l, y / l, z / l);
      nor.setXYZ(b, x / l, y / l, z / l);
    }
  }
  // pontas colapsadas (bico): todas as cópias do ponto recebem a mesma normal (eixo)
  for (const k of [0, m - 1]) {
    const r = rings[k];
    let rad = 0;
    for (let i = 0; i < n; i++) rad = Math.max(rad, Math.hypot(r[i * 3] - cen[k].x, r[i * 3 + 1] - cen[k].y, r[i * 3 + 2] - cen[k].z));
    if (rad < 1e-5 && m > 1) {
      const ax = new V().subVectors(cen[k], cen[k === 0 ? 1 : m - 2]).normalize();
      for (let i = 0; i < cols; i++) nor.setXYZ(k * cols + i, ax.x, ax.y, ax.z);
    }
  }
  const parts: THREE.BufferGeometry[] = [g];
  const cap = (k: number, flip: boolean) => {
    const r = rings[k];
    const c = cen[k];
    const ax = new V().subVectors(cen[k], cen[k === 0 ? Math.min(1, m - 1) : m - 2]).normalize();
    const p = new Float32Array((n + 1) * 3);
    const nn = new Float32Array((n + 1) * 3);
    const u2 = new Float32Array((n + 1) * 2);
    p.set([c.x, c.y, c.z], 0);
    for (let i = 0; i < n; i++) p.set([r[i * 3], r[i * 3 + 1], r[i * 3 + 2]], (i + 1) * 3);
    for (let i = 0; i <= n; i++) {
      nn.set([ax.x, ax.y, ax.z], i * 3);
      u2[i * 2] = (p[i * 3] - c.x + (p[i * 3 + 2] - c.z)) * us;
      u2[i * 2 + 1] = (p[i * 3 + 1] - c.y) * us;
    }
    const ix: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = 1 + i;
      const b = 1 + ((i + 1) % n);
      if (flip) ix.push(0, b, a);
      else ix.push(0, a, b);
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.BufferAttribute(p, 3));
    cg.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
    cg.setAttribute('uv', new THREE.BufferAttribute(u2, 2));
    cg.setIndex(ix);
    // confere o sentido contra o eixo
    const A = new V(p[3] - c.x, p[4] - c.y, p[5] - c.z);
    const B = new V(p[6] - c.x, p[7] - c.y, p[8] - c.z);
    const fn = flip ? B.clone().cross(A) : A.clone().cross(B);
    if (fn.dot(ax) < 0) {
      const id = cg.index!.array as Uint16Array | Uint32Array;
      for (let i = 0; i < id.length; i += 3) {
        const t = id[i + 1];
        id[i + 1] = id[i + 2];
        id[i + 2] = t;
      }
    }
    parts.push(cg);
  };
  if (o.capStart) cap(0, true);
  if (o.capEnd) cap(m - 1, false);
  if (parts.length === 1) return g;
  const out = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return out;
}
/** garante que as faces do loft apontam para fora (inverte os índices se preciso) */
function faceOut(g: THREE.BufferGeometry, inside: THREE.Vector3): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  let s = 0;
  const step = Math.max(1, Math.floor(p.count / 64));
  for (let i = 0; i < p.count; i += step) s += (p.getX(i) - inside.x) * n.getX(i) + (p.getY(i) - inside.y) * n.getY(i) + (p.getZ(i) - inside.z) * n.getZ(i);
  if (s < 0) {
    const id = g.index!.array as Uint16Array | Uint32Array;
    for (let i = 0; i < id.length; i += 3) {
      const t = id[i + 1];
      id[i + 1] = id[i + 2];
      id[i + 2] = t;
    }
    for (let i = 0; i < n.count; i++) (n as THREE.BufferAttribute).setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    g.index!.needsUpdate = true;
  }
  return g;
}

/* ------------------------------ torno ------------------------------ */
export interface LatheOptions {
  /** setores em volta (padrão 20) */
  segments?: number;
  /** quinas do perfil com ângulo maior que isto (graus) ficam vivas (padrão 40) */
  crease?: number;
  capTop?: boolean;
  capBottom?: boolean;
  uvScale?: number;
}
/** Torno: gira o perfil [raio, altura][] em volta de Y. Quinas vivas automáticas pelo ângulo. */
export function lathe(profile: [number, number][], o: LatheOptions = {}): THREE.BufferGeometry {
  const seg = Math.max(3, Math.round(o.segments ?? 20));
  const crease = ((o.crease ?? 40) * Math.PI) / 180;
  // duplica pontos onde o perfil dobra forte: cada trecho vira um loft suave separado
  const runs: [number, number][][] = [[profile[0]]];
  for (let i = 1; i < profile.length; i++) {
    runs[runs.length - 1].push(profile[i]);
    if (i < profile.length - 1) {
      const a = Math.atan2(profile[i][1] - profile[i - 1][1], profile[i][0] - profile[i - 1][0]);
      const b = Math.atan2(profile[i + 1][1] - profile[i][1], profile[i + 1][0] - profile[i][0]);
      let d = Math.abs(a - b);
      if (d > Math.PI) d = Math.PI * 2 - d;
      if (d > crease) runs.push([profile[i]]);
    }
  }
  const parts: THREE.BufferGeometry[] = [];
  let acc = 0;
  for (const run of runs) {
    const rings: Float32Array[] = [];
    const vLen: number[] = [];
    run.forEach((pt, k) => {
      if (k) acc += Math.hypot(pt[0] - run[k - 1][0], pt[1] - run[k - 1][1]);
      vLen.push(acc);
      const r = new Float32Array(seg * 3);
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        r[i * 3] = Math.cos(a) * pt[0];
        r[i * 3 + 1] = pt[1];
        r[i * 3 + 2] = Math.sin(a) * pt[0];
      }
      rings.push(r);
    });
    if (rings.length > 1) parts.push(loft(rings, seg, { closed: true, uvScale: o.uvScale, vLen }));
  }
  const first = profile[0];
  const last = profile[profile.length - 1];
  const disc = (pt: [number, number], up: boolean) => {
    const c = new THREE.CircleGeometry(pt[0], seg);
    c.rotateX(up ? -Math.PI / 2 : Math.PI / 2);
    c.translate(0, pt[1], 0);
    parts.push(c);
  };
  const upward = last[1] >= first[1];
  if (o.capBottom && (upward ? first : last)[0] > 1e-4) disc(upward ? first : last, false);
  if (o.capTop && (upward ? last : first)[0] > 1e-4) disc(upward ? last : first, true);
  const yMid = (first[1] + last[1]) / 2;
  const fixed = parts.map((g, i) => (i < runs.length ? faceOutAxis(g, yMid) : g));
  const out = fixed.length === 1 ? fixed[0] : mergeGeometries(fixed, false)!;
  if (fixed.length > 1) for (const p of fixed) p.dispose();
  return out;
}
/** torno: "para fora" = para longe do eixo Y (perfil dado de baixo para cima ou ao contrário) */
function faceOutAxis(g: THREE.BufferGeometry, _yMid: number): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  let s = 0;
  for (let i = 0; i < p.count; i++) s += p.getX(i) * n.getX(i) + p.getZ(i) * n.getZ(i);
  if (s < 0) {
    const id = g.index!.array as Uint16Array | Uint32Array;
    for (let i = 0; i < id.length; i += 3) {
      const t = id[i + 1];
      id[i + 1] = id[i + 2];
      id[i + 2] = t;
    }
    for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  }
  return g;
}

/* ------------------------------ varredura ------------------------------ */
export interface SweepOptions {
  /** amostras ao longo do caminho (padrão: 6 por ponto de controle) */
  steps?: number;
  /** escala do perfil ao longo do caminho: t ∈ [0,1] → número ou [sx, sy] */
  scale?: (t: number) => number | [number, number];
  /** torção total em radianos */
  twist?: number;
  capStart?: boolean;
  capEnd?: boolean;
  /** caminho fechado (anel) */
  closedPath?: boolean;
  /** perfil aberto (fita/trilho sem fechar) */
  openShape?: boolean;
  uvScale?: number;
  /** "para cima" de referência do perfil (padrão Y; use outro eixo para caminhos verticais) */
  up?: THREE.Vector3;
}
/**
 * Varre um perfil 2D (x = lado, y = cima) por um caminho 3D com quadros de
 * transporte paralelo (não torce em curvas). Canos, trilhos, cercas, mangueiras, pistas.
 */
export function sweep(path: THREE.Vector3[] | THREE.Curve<THREE.Vector3>, shape: [number, number][], o: SweepOptions = {}): THREE.BufferGeometry {
  const curve = Array.isArray(path) ? (path.length === 2 ? new THREE.LineCurve3(path[0], path[1]) : new THREE.CatmullRomCurve3(path, !!o.closedPath, 'centripetal')) : path;
  const steps = Math.max(1, Math.round(o.steps ?? (Array.isArray(path) ? (path.length === 2 ? 1 : path.length * 6) : 24)));
  const n = shape.length;
  const up0 = o.up ?? new V(0, 1, 0);
  const rings: Float32Array[] = [];
  const vLen: number[] = [];
  const T = new V();
  const N = new V();
  const B = new V();
  const prevT = new V();
  const P = new V();
  const prevP = new V();
  const q = new THREE.Quaternion();
  let acc = 0;
  const count = o.closedPath ? steps : steps + 1;
  for (let k = 0; k < count; k++) {
    const t = k / steps;
    curve.getPointAt(Math.min(1, t), P);
    curve.getTangentAt(Math.min(1, t), T).normalize();
    if (k === 0) {
      // quadro inicial: lado = cima × tangente
      N.crossVectors(up0, T);
      if (N.lengthSq() < 1e-6) N.crossVectors(new V(1, 0, 0), T);
      N.normalize();
    } else {
      // transporte paralelo: gira o quadro pela rotação entre tangentes
      q.setFromUnitVectors(prevT, T);
      N.applyQuaternion(q).normalize();
      acc += P.distanceTo(prevP);
    }
    B.crossVectors(T, N).normalize();
    prevT.copy(T);
    prevP.copy(P);
    vLen.push(acc);
    const sc = o.scale ? o.scale(t) : 1;
    const sx = typeof sc === 'number' ? sc : sc[0];
    const sy = typeof sc === 'number' ? sc : sc[1];
    const tw = (o.twist ?? 0) * t;
    const ct = Math.cos(tw);
    const st = Math.sin(tw);
    const r = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const x = shape[i][0] * sx;
      const y = shape[i][1] * sy;
      const rx = x * ct - y * st;
      const ry = x * st + y * ct;
      r[i * 3] = P.x + N.x * rx + B.x * ry;
      r[i * 3 + 1] = P.y + N.y * rx + B.y * ry;
      r[i * 3 + 2] = P.z + N.z * rx + B.z * ry;
    }
    rings.push(r);
  }
  if (o.closedPath) {
    rings.push(rings[0]);
    vLen.push(acc + curve.getPointAt(0, P).distanceTo(prevP));
  }
  const g = loft(rings, n, { closed: !o.openShape, capStart: o.capStart && !o.closedPath, capEnd: o.capEnd && !o.closedPath, uvScale: o.uvScale, vLen });
  if (!o.openShape) {
    // referência "dentro": o centro da 1ª seção empurrado ao longo do caminho
    const c = new V();
    const mid = rings[Math.floor(rings.length / 2)];
    for (let i = 0; i < n; i++) c.add(new V(mid[i * 3], mid[i * 3 + 1], mid[i * 3 + 2]));
    c.multiplyScalar(1 / n);
    faceOutLocal(g, rings, n, !o.openShape);
  }
  return g;
}
/** orienta as faces do corpo do loft para fora de cada seção (robusto para caminhos curvos) */
function faceOutLocal(g: THREE.BufferGeometry, rings: Float32Array[], n: number, closed: boolean): void {
  const cols = closed ? n + 1 : n;
  const p = g.getAttribute('position');
  const nor = g.getAttribute('normal') as THREE.BufferAttribute;
  const m = rings.length;
  let s = 0;
  for (let k = 0; k < m; k++) {
    const r = rings[k];
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let i = 0; i < n; i++) {
      cx += r[i * 3];
      cy += r[i * 3 + 1];
      cz += r[i * 3 + 2];
    }
    cx /= n;
    cy /= n;
    cz /= n;
    for (let i = 0; i < n; i++) {
      const v = k * cols + i;
      s += (p.getX(v) - cx) * nor.getX(v) + (p.getY(v) - cy) * nor.getY(v) + (p.getZ(v) - cz) * nor.getZ(v);
    }
  }
  if (s < 0) {
    const body = (m - 1) * (cols - 1) * 6;
    const id = g.index!.array as Uint16Array | Uint32Array;
    for (let i = 0; i < body; i += 3) {
      const t = id[i + 1];
      id[i + 1] = id[i + 2];
      id[i + 2] = t;
    }
    for (let v = 0; v < m * cols; v++) nor.setXYZ(v, -nor.getX(v), -nor.getY(v), -nor.getZ(v));
    g.index!.needsUpdate = true;
  }
}
/** perfil circular (ou elíptico) para `sweep` */
export function circleShape(radius: number, segments = 10, ry = radius): [number, number][] {
  const s: [number, number][] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    s.push([Math.cos(a) * radius, Math.sin(a) * ry]);
  }
  return s;
}
/** Cano/mangueira/tronco: raio fixo ou função de t. */
export function tube(path: THREE.Vector3[] | THREE.Curve<THREE.Vector3>, radius: number | ((t: number) => number), o: SweepOptions & { radial?: number } = {}): THREE.BufferGeometry {
  const rf = typeof radius === 'function' ? radius : null;
  return sweep(path, circleShape(rf ? 1 : (radius as number), o.radial ?? 10), { capStart: true, capEnd: true, ...o, scale: rf ? (t) => rf(t) : o.scale });
}

/* ------------------------------ casco por seções ------------------------------ */
export interface Station {
  /** posição ao longo do eixo Z (frente = −Z por convenção do three) */
  z: number;
  /** meia-largura e meia-altura da seção */
  w: number;
  h: number;
  /** centro vertical da seção */
  y?: number;
  /** expoente da superelipse: 2 = elipse, 4+ = "caixa de cantos redondos" */
  n?: number;
  /** achata a parte de baixo (0..1): quilha/barriga reta */
  belly?: number;
}
export interface FuselageOptions {
  /** pontos em volta da seção (padrão 16) */
  radial?: number;
  /** seções interpoladas entre estações (padrão 4) */
  between?: number;
  capStart?: boolean;
  capEnd?: boolean;
  uvScale?: number;
}
/**
 * Casco por seções (loft de superelipses com interpolação suave entre estações):
 * fuselagem de avião, casco de barco, carroceria, foguete, peixe. Largura/altura 0 fecha em bico.
 */
export function fuselage(st: Station[], o: FuselageOptions = {}): THREE.BufferGeometry {
  const radial = Math.max(6, Math.round(o.radial ?? 16));
  const between = Math.max(1, Math.round(o.between ?? 4));
  const cr = (a: number, b: number, c: number, d: number, t: number) => {
    // Catmull-Rom com limite monotônico simples (sem estufar além dos vizinhos)
    const v = 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
    return Math.max(Math.min(b, c) - Math.abs(c - b) * 0.08, Math.min(Math.max(b, c) + Math.abs(c - b) * 0.08, v));
  };
  const rings: Float32Array[] = [];
  const zs: number[] = [];
  const get = (i: number) => st[Math.max(0, Math.min(st.length - 1, i))];
  for (let s = 0; s < st.length - 1; s++) {
    const a = get(s - 1);
    const b = get(s);
    const c = get(s + 1);
    const d = get(s + 2);
    const steps = s === st.length - 2 ? between + 1 : between;
    for (let k = 0; k < steps; k++) {
      const t = k / between;
      const z = b.z + (c.z - b.z) * t;
      const w = Math.max(0, cr(a.w, b.w, c.w, d.w, t));
      const h = Math.max(0, cr(a.h, b.h, c.h, d.h, t));
      const y = cr(a.y ?? 0, b.y ?? 0, c.y ?? 0, d.y ?? 0, t);
      const ex = (b.n ?? 2) + ((c.n ?? 2) - (b.n ?? 2)) * t;
      const belly = (b.belly ?? 0) + ((c.belly ?? 0) - (b.belly ?? 0)) * t;
      const r = new Float32Array(radial * 3);
      for (let i = 0; i < radial; i++) {
        const an = (i / radial) * Math.PI * 2;
        const ca = Math.cos(an);
        const sa = Math.sin(an);
        const px = Math.sign(ca) * Math.pow(Math.abs(ca), 2 / ex) * w;
        let py = Math.sign(sa) * Math.pow(Math.abs(sa), 2 / ex) * h;
        if (py < 0) py *= 1 - belly;
        r[i * 3] = px;
        r[i * 3 + 1] = y + py;
        r[i * 3 + 2] = z;
      }
      rings.push(r);
      zs.push(z);
    }
  }
  const g = loft(rings, radial, { closed: true, capStart: o.capStart, capEnd: o.capEnd, uvScale: o.uvScale });
  faceOutLocal(g, rings, radial, true);
  return g;
}

/* ------------------------------ extrusão ------------------------------ */
/**
 * Extrusão de um contorno 2D (sentido anti-horário) ao longo de Z com chanfro.
 * Asas, lemes, placas, letreiros, telhas. `crease` mantém as quinas do contorno vivas.
 */
export function extrudeShape(outline: [number, number][], depth: number, o: { bevel?: number; bevelSegments?: number; holes?: [number, number][][]; crease?: number; curveSegments?: number } = {}): THREE.BufferGeometry {
  const sh = new THREE.Shape(outline.map((p) => new THREE.Vector2(p[0], p[1])));
  for (const h of o.holes ?? []) sh.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1]))));
  const b = o.bevel ?? 0;
  const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(1e-4, depth - b * 2), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: o.bevelSegments ?? 1, curveSegments: o.curveSegments ?? 8, steps: 1 });
  g.translate(0, 0, -depth / 2 + b);
  const c = toCreasedNormals(g, ((o.crease ?? 35) * Math.PI) / 180);
  g.dispose();
  return c;
}

/* ------------------------------ vulcão ------------------------------ */
export interface VolcanoOptions {
  /** raio da base e altura da borda da cratera */
  radius?: number;
  height?: number;
  /** raio da cratera (fração do raio da base) e profundidade (fração da altura) */
  crater?: number;
  craterDepth?: number;
  /** ângulo (rad, plano XZ) do lado por onde a lava escorre: a borda tem um rasgo ali */
  spill?: number;
  /** quantos rios de lava descem a encosta (o primeiro pelo rasgo) */
  streams?: number;
  seed?: number;
  /** 0,5 (nível baixo) … 1,5 */
  detail?: number;
  /** cor do chão em volta: o pé do vulcão puxa para ela */
  ground?: THREE.ColorRepresentation;
}
export interface VolcanoParts {
  /** encosta + cratera, com cor por vértice (rocha escura, cinza claro nas cristas, borda queimada) */
  rock: THREE.BufferGeometry;
  /** lago da cratera + rios na encosta, com UV (use `lavaMaterial({ edge: 0.35 })`) */
  lava: THREE.BufferGeometry;
  /** centro do lago de lava (para luz, brilho e fumaça) */
  craterY: number;
  craterR: number;
}
/**
 * Vulcão: encosta côncava com barrancos radiais, borda irregular com um rasgo, cratera funda,
 * lago de lava e rios descendo. Base em y = 0, eixo em Y.
 */
export function volcanoGeometry(o: VolcanoOptions = {}): VolcanoParts {
  const R = o.radius ?? 12;
  const H = o.height ?? 15;
  const cr = (o.crater ?? 0.26) * R;
  const cd = (o.craterDepth ?? 0.2) * H;
  const spill = o.spill ?? Math.PI;
  const seed = o.seed ?? 3;
  const dt = o.detail ?? 1;
  const NS = Math.max(14, Math.round(44 * dt));
  const NC = Math.max(2, Math.round(4 * dt));
  const NO = Math.max(6, Math.round(18 * dt));
  const NR = NC + NO;
  const angD = (a: number): number => Math.abs(((a - spill + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
  // altura e raio de um ponto (a = ângulo, u = 0 centro da cratera … 1 base)
  const P = (a: number, i: number): [number, number, number, number] => {
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const notch = Math.exp(-((angD(a) / 0.34) ** 2));
    // borda quebrada: dentes largos + lascas
    const rimN = fbm3(ca * 1.7 + 5, sa * 1.7, seed * 0.37, 3, seed) * 0.7 + fbm3(ca * 5.3, sa * 5.3, seed * 0.11 + 3, 2, seed + 5) * 0.3;
    const rim = H * (0.86 + 0.3 * rimN) - notch * cd * 0.75;
    if (i <= NC) {
      const k = i / NC;
      const r = cr * k * (0.92 + 0.16 * rimN);
      return [ca * r, rim - cd * (1 - k * k) * (1 - notch * 0.6), sa * r, -1 + k];
    }
    const s = (i - NC) / NO;
    // perfil côncavo (íngreme no topo, espraia na base) + barrancos que nascem na borda
    const prof = (Math.exp(-2.6 * s) - Math.exp(-2.6)) / (1 - Math.exp(-2.6));
    const gul = ridged3(ca * 3.1, sa * 3.1, s * 0.6 + seed, 3, seed + 11);
    const lump = fbm3(ca * (1.5 + s * 3), sa * (1.5 + s * 3), s * 2.2, 3, seed + 23) - 0.5;
    const env = Math.sin(Math.min(1, s * 1.15) * Math.PI);
    let r = cr * (0.92 + 0.16 * rimN) + (R - cr) * s * (1 + 0.16 * (gul - 0.5) * env + 0.12 * lump * s);
    let y = rim * prof + H * (0.13 * (gul - 0.55) + 0.07 * lump) * env;
    // camadas de derrame: degraus baixos em volta do cone
    const band = s * 11 + lump * 2.2;
    y += H * 0.014 * (Math.min(1, (band - Math.floor(band)) * 5) - 0.5) * env;
    // pé: pedra solta e entulho, espraiando até encontrar o chão
    const talus = Math.max(0, s - 0.72) / 0.28;
    y += H * 0.05 * talus * (1 - talus) * 4 * (vnoise3(ca * 9 * (1 + s), sa * 9 * (1 + s), s * 14, seed + 41) - 0.35);
    r *= 1 + 0.1 * talus * talus;
    // canal do rasgo: a lava cavou um sulco encosta abaixo
    y -= notch * H * 0.035 * env;
    if (i === NR) { y = -0.4; r *= 1.04; }
    return [ca * r, y, sa * r, s];
  };
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  const rockLo = new THREE.Color('#5a4c48');
  const rockHi = new THREE.Color('#a39388');
  const burnt = new THREE.Color('#3a2a27');
  const ember = new THREE.Color('#d2481c');
  const ash = new THREE.Color('#b9b2ac');
  const glow = new THREE.Color('#8a3414');
  const soil = new THREE.Color(o.ground ?? '#6f6048');
  for (let i = 0; i <= NR; i++) {
    for (let j = 0; j <= NS; j++) {
      const a = (j / NS) * Math.PI * 2;
      const [x, y, z, s] = P(a, i);
      pos.push(x, y, z);
      const n = fbm3(x * 0.35, y * 0.35, z * 0.35, 3, seed + 31);
      const gul = s > 0 ? ridged3(Math.cos(a) * 3.1, Math.sin(a) * 3.1, s * 0.6 + seed, 3, seed + 11) : 0.5;
      c.copy(rockLo).lerp(rockHi, Math.min(1, Math.max(0, (gul - 0.4) * 2.4 + (n - 0.5) * 1.2)));
      // topo queimado; dentro da cratera a rocha fica em brasa perto do lago
      const top = s < 0 ? 1 : Math.exp(-s * 5.5);
      c.lerp(burnt, top * 0.75);
      if (s < 0) c.lerp(ember, Math.min(1, -s * 1.1) * 0.85);
      if (s > 0) {
        // camadas (faixas claras/escuras), cinza solta no terço de cima, brilho da lava no lado do rasgo
        const lay = Math.sin((s * 11 + n * 2.2) * Math.PI * 2);
        c.multiplyScalar(1 + 0.09 * lay);
        c.lerp(ash, Math.max(0, 0.55 - s) * Math.max(0, gul - 0.45) * 1.6);
        c.lerp(glow, Math.exp(-((angD(a) / 0.42) ** 2)) * (0.5 - 0.3 * s));
        // pé: terra e pedra que emendam no chão
        c.lerp(soil, Math.min(1, Math.max(0, (s - 0.78) / 0.2)) * 0.75);
      }
      c.multiplyScalar(0.86 + 0.28 * n);
      col.push(c.r, c.g, c.b);
    }
  }
  const W = NS + 1;
  for (let i = 0; i < NR; i++) {
    for (let j = 0; j < NS; j++) {
      const a = i * W + j;
      const b = a + W;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const rock = new THREE.BufferGeometry();
  rock.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  rock.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  rock.setIndex(idx);
  rock.computeVertexNormals();

  // ponto da malha pronta em (ângulo, anel) fracionários
  const onMesh = (a: number, i: number): [number, number, number] => {
    const jf = ((((a / (Math.PI * 2)) % 1) + 1) % 1) * NS;
    const j0 = Math.floor(jf);
    const fj = jf - j0;
    const i0 = Math.min(NR - 1, Math.floor(i));
    const fi = Math.min(1, i - i0);
    const at = (ii: number, jj: number, c: number): number => pos[(ii * W + jj) * 3 + c];
    const out: [number, number, number] = [0, 0, 0];
    for (let c = 0; c < 3; c++) {
      const p0 = at(i0, j0, c) + (at(i0, j0 + 1, c) - at(i0, j0, c)) * fj;
      const p1 = at(i0 + 1, j0, c) + (at(i0 + 1, j0 + 1, c) - at(i0 + 1, j0, c)) * fj;
      out[c] = p0 + (p1 - p0) * fi;
    }
    return out;
  };
  // ---- lava: lago + rios ----
  const lp: number[] = [];
  const lu: number[] = [];
  const li: number[] = [];
  const lakeY = H * 0.9 - cd * 0.62;
  const lakeR = cr * 0.78;
  const LS = Math.max(8, Math.round(16 * dt));
  lp.push(0, lakeY, 0);
  lu.push(0.5, 0.5);
  for (let j = 0; j <= LS; j++) {
    const a = (j / LS) * Math.PI * 2;
    lp.push(Math.cos(a) * lakeR, lakeY, Math.sin(a) * lakeR);
    lu.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
    if (j < LS) li.push(0, j + 2, j + 1);
  }
  const rs = rng(seed * 131 + 7);
  const nStreams = o.streams ?? 3;
  const ST = Math.max(6, Math.round(14 * dt));
  for (let k = 0; k < nStreams; k++) {
    // 0 = rio principal pelo rasgo; 1 e 2 = braços que saem dele encosta abaixo; os outros, soltos
    const branch = k === 1 || k === 2;
    const a0 = k === 0 || branch ? spill : spill + (rs() - 0.5) * 4.6;
    const start = k === 1 ? 0.3 : k === 2 ? 0.52 : 0;
    const drift = k === 1 ? 0.55 : k === 2 ? -0.5 : 0;
    const len = k === 0 ? 1 : branch ? 1 - start : 0.35 + rs() * 0.4;
    const w0 = (k === 0 ? 0.07 : 0.04) * R;
    const base = lp.length / 3;
    for (let t = 0; t <= ST; t++) {
      const f = t / ST;
      const g = start + f * len;
      const i = NC + g * NO * 0.98;
      const a = a0 + Math.sin(g * 5) * 0.11 * g + drift * f * (0.6 + 0.4 * f);
      const w = w0 * (0.75 + 0.5 * f) * (1 - 0.25 * Math.sin(f * 9 + k));
      // os três pontos da fita seguem a MALHA da encosta (não a fórmula): nunca afundam num barranco
      const c0 = onMesh(a, i);
      const rr = Math.max(0.5, Math.hypot(c0[0], c0[2]));
      for (let e = -1; e <= 1; e++) {
        const m = onMesh(a + (e * w) / rr, i);
        lp.push(m[0], m[1] + 0.16 + 0.1 * f + (e === 0 ? w * 0.2 : 0), m[2]);
      }
      // v fecha a crosta só na ponta de baixo
      const v = 0.5 + Math.max(0, f - 0.75) * 2;
      lu.push(0, v, 0.5, v, 1, v);
      if (t < ST) {
        const q = base + t * 3;
        li.push(q, q + 3, q + 1, q + 1, q + 3, q + 4, q + 1, q + 4, q + 2, q + 2, q + 4, q + 5);
      }
    }
  }
  const lava = new THREE.BufferGeometry();
  lava.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  lava.setAttribute('uv', new THREE.Float32BufferAttribute(lu, 2));
  lava.setIndex(li);
  lava.computeVertexNormals();
  return { rock, lava, craterY: lakeY, craterR: lakeR };
}

/* ------------------------------ LOD ------------------------------ */
/**
 * LOD simples: `build(detalhe)` é chamado uma vez por nível (detalhe 1 = cheio).
 *   makeLOD((d) => rockGeometry({ detail: Math.round(3 * d) }), mat, [[1, 0], [0.5, 25], [0.2, 70]])
 */
export function makeLOD(build: (detail: number) => THREE.BufferGeometry, material: THREE.Material | THREE.Material[], levels: [detail: number, distance: number][], o: { castShadow?: boolean; receiveShadow?: boolean } = {}): THREE.LOD {
  const lod = new THREE.LOD();
  levels.forEach(([detail, dist], i) => {
    const m = new THREE.Mesh(build(detail), material);
    // só o nível de perto projeta sombra: os de longe quase não mudam a silhueta
    m.castShadow = !!o.castShadow && i === 0;
    m.receiveShadow = !!o.receiveShadow;
    lod.addLevel(m, dist);
  });
  return lod;
}
/** libera as geometrias de um LOD criado por makeLOD */
export function disposeLOD(lod: THREE.LOD): void {
  for (const l of lod.levels) (l.object as THREE.Mesh).geometry?.dispose();
}
export { faceOut as orientOutward };
