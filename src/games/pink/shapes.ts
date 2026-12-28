/* ============================================================
 *  BLOOP PINK — geometrias: caixas arredondadas, UV em metros (projeção por eixo),
 *  "Builder" que junta peças por material (poucas chamadas de desenho), e as
 *  peças de cada forma de produto (frascos em torno/lathe, tampas, rótulos).
 * ============================================================ */
import * as THREE from 'three';
import { boxGeo } from './geo';

/** caixa com cantos arredondados (seg baixo = barato) */
export const rbox = boxGeo;

/** UV em metros por projeção no eixo dominante da normal (texturas contínuas entre peças) */
export function uvMeters(g: THREE.BufferGeometry, scale = 1, ox = 0, oy = 0, oz = 0): THREE.BufferGeometry {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  let n = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!n) {
    g.computeVertexNormals();
    n = g.getAttribute('normal') as THREE.BufferAttribute;
  }
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + ox;
    const y = p.getY(i) + oy;
    const z = p.getZ(i) + oz;
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));
    const az = Math.abs(n.getZ(i));
    let u: number;
    let v: number;
    if (ay >= ax && ay >= az) {
      u = x;
      v = z;
    } else if (ax >= az) {
      u = z;
      v = y;
    } else {
      u = x;
      v = y;
    }
    uv[i * 2] = u * scale;
    uv[i * 2 + 1] = v * scale;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

/** receita de cor de um material liso: o Builder junta todos numa malha só (cor por vértice) */
export interface Bake {
  color: THREE.Color;
  rough: number;
  metal: number;
  env: number;
  mat: () => THREE.Material;
}
interface Part {
  g: THREE.BufferGeometry;
  bake?: Bake;
  /** já veio com cor por vértice */
  vm?: THREE.Material;
}
/** cola geometrias indexadas (posição, normal, uv ou cor+brilho) numa só */
function weld(parts: Part[], baked: boolean): THREE.BufferGeometry {
  let nv = 0;
  let ni = 0;
  for (const { g } of parts) {
    nv += g.getAttribute('position').count;
    ni += g.index ? g.index.count : g.getAttribute('position').count;
  }
  const pos = new Float32Array(nv * 3);
  const nor = new Float32Array(nv * 3);
  const uv = baked ? null : new Float32Array(nv * 2);
  const col = baked ? new Float32Array(nv * 3) : null;
  const am = baked ? new Float32Array(nv * 3) : null;
  const idx = nv > 65000 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0;
  let q = 0;
  for (const { g, bake } of parts) {
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    const n = g.getAttribute('normal') as THREE.BufferAttribute;
    pos.set((p.array as Float32Array).subarray(0, p.count * 3), v * 3);
    nor.set((n.array as Float32Array).subarray(0, p.count * 3), v * 3);
    if (uv) uv.set((g.getAttribute('uv').array as Float32Array).subarray(0, p.count * 2), v * 2);
    if (col && am && bake)
      for (let i = v; i < v + p.count; i++) {
        col[i * 3] = bake.color.r;
        col[i * 3 + 1] = bake.color.g;
        col[i * 3 + 2] = bake.color.b;
        am[i * 3] = bake.rough;
        am[i * 3 + 1] = bake.metal;
        am[i * 3 + 2] = bake.env;
      }
    else if (col && am) {
      col.set((g.getAttribute('color').array as Float32Array).subarray(0, p.count * 3), v * 3);
      am.set((g.getAttribute('aM').array as Float32Array).subarray(0, p.count * 3), v * 3);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[q++] = g.index.getX(i) + v;
    else for (let i = 0; i < p.count; i++) idx[q++] = i + v;
    v += p.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (uv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col && am) {
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setAttribute('aM', new THREE.BufferAttribute(am, 3));
  }
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

/** junta peças por material → um Mesh por material com textura + UM só para todos os lisos */
export class Builder {
  private parts = new Map<THREE.Material, Part[]>();
  private put(gg: THREE.BufferGeometry, mat: THREE.Material, bake?: Bake): void {
    const key = bake ? BAKED : mat;
    let l = this.parts.get(key);
    if (!l) this.parts.set(key, (l = []));
    l.push({ g: gg, bake });
  }
  add(g: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): this {
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    g.applyMatrix4(_m);
    const bake = mat.userData.bake as Bake | undefined;
    if (!bake) {
      const map = (mat as THREE.MeshStandardMaterial).map;
      // textura repetida (madeira, mármore, tecido): UV em metros, contínuo; arte (logo, tela): UV original
      if (!g.getAttribute('uv') || (map && map.repeat.x !== 1)) uvMeters(g);
    }
    this.put(g, mat, bake);
    return this;
  }
  /** adiciona com UV em metros calculado DEPOIS de posicionar (texturas contínuas no mundo) */
  addW(g: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, ry = 0, ox = 0, oz = 0): this {
    _e.set(0, ry, 0);
    _q.setFromEuler(_e);
    _m.compose(_p.set(x, y, z), _q, _s.set(1, 1, 1));
    g.applyMatrix4(_m);
    const bake = mat.userData.bake as Bake | undefined;
    if (!bake) uvMeters(g, 1, ox, 0, oz);
    this.put(g, mat, bake);
    return this;
  }
  /** peça já posicionada, vinda de outro Builder (mantém as cores por vértice) */
  raw(g: THREE.BufferGeometry, mat: THREE.Material): void {
    const key = g.getAttribute('aM') ? BAKED : mat;
    let l = this.parts.get(key);
    if (!l) this.parts.set(key, (l = []));
    l.push({ g, vm: mat });
  }
  build(o: { shadow?: boolean; receive?: boolean } = {}): THREE.Group {
    const grp = new THREE.Group();
    for (const [mat, list] of this.parts) {
      const baked = mat === BAKED;
      const g = weld(list, baked);
      const m = baked ? (list[0].vm ?? list[0].bake!.mat()) : mat;
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = !!o.shadow && !(m as THREE.MeshStandardMaterial).transparent;
      mesh.receiveShadow = o.receive !== false;
      grp.add(mesh);
    }
    this.parts.clear();
    return grp;
  }
  get empty(): boolean {
    return this.parts.size === 0;
  }
}
const BAKED = new THREE.Material();
