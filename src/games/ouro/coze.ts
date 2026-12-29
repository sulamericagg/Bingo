/* ============================================================
 *  COZER — junta um modelo montado em dezenas de malhas numa malha só por tipo (lataria, vidro, adesivo de máquina),
 *  para o caminhão dos outros custar poucas chamadas de desenho. A roda gira no próprio material (atributo aR), então
 *  também entra na malha. `roda()` ensina isso a um material; `coze()` junta.
 * ============================================================ */
import * as THREE from 'three';
import { decalMat } from '../../3d/model/decals';
import { glassMat, solidMat } from '../../3d/model/mats';

/** gira a roda em volta do próprio eixo: aR = centro (mm) e tipo (0 = parado, 1 = gira, 2 = gira e esterça); `giro` = [ângulo, volante] */
export function roda(sh: { vertexShader: string }, giro: string, pars: string): void {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>
attribute vec4 aR; ${pars}
vec3 rdV(vec3 v, vec2 g) {
  float c = cos(g.x), s = sin(g.x); v = vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z);
  if (aR.w < 1.5) return v;
  c = cos(g.y); s = sin(g.y); return vec3(c * v.x + s * v.z, v.y, c * v.z - s * v.x);
}`)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
  if (aR.w > 0.5) objectNormal = rdV(objectNormal, ${giro});`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
  if (aR.w > 0.5) transformed = rdV(position - aR.xyz * 0.001, ${giro}) + aR.xyz * 0.001;`);
}

export interface Cozido {
  lata: THREE.BufferGeometry | null;
  vidro: THREE.BufferGeometry | null;
  selo: THREE.BufferGeometry | null;
}
const _n = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _i = new THREE.Matrix4();
const _N = new THREE.Matrix3();
const _w = new THREE.Vector3();
const _c = new THREE.Color();
interface Pega {
  g: THREE.BufferGeometry;
  m: THREE.Matrix4;
  /** cor que multiplica a do vértice, ou cor cheia de material sem cor por vértice */
  k: THREE.Color | null;
  mat: THREE.Material;
  r: [number, number, number, number];
}
/** `nivel` = qual malha de cada peça com distância (1 = a primeira, 2 = a última). `tira` = as malhas juntadas saem do modelo */
export function coze(root: THREE.Object3D, nivel: 1 | 2, pintura: THREE.Material | null, rodas: Map<THREE.Object3D, 1 | 2>, tira: boolean): Cozido {
  root.updateMatrixWorld(true);
  _i.copy(root.matrixWorld).invert();
  const L: Pega[] = [];
  const V: Pega[] = [];
  const D: Pega[] = [];
  const sai: THREE.Object3D[] = [];
  const lisa = solidMat();
  const anda = (o: THREE.Object3D, r: Pega['r']): void => {
    if (!o.visible) return;
    const t = rodas.get(o);
    if (t) {
      _w.setFromMatrixPosition(o.matrixWorld).applyMatrix4(_i);
      r = [Math.round(_w.x * 1000), Math.round(_w.y * 1000), Math.round(_w.z * 1000), t];
    }
    const lod = o as THREE.LOD;
    if (lod.isLOD) return void anda(lod.levels[nivel === 2 ? lod.levels.length - 1 : 0].object, r);
    const h = o as THREE.Mesh;
    if (h.isMesh && !(h as unknown as THREE.InstancedMesh).isInstancedMesh && !Array.isArray(h.material)) {
      const mat = h.material as THREE.MeshLambertMaterial;
      const g = h.geometry;
      const base = { g, m: new THREE.Matrix4().multiplyMatrices(_i, h.matrixWorld), k: null as THREE.Color | null, mat, r };
      let foi = true;
      if (mat === (glassMat() as THREE.Material)) V.push(base);
      else if (mat === (decalMat() as THREE.Material)) D.push(base);
      else if (g.attributes.aM && (mat === (lisa as THREE.Material) || mat === pintura)) L.push(base);
      else if (g.attributes.aM && h.userData.own) L.push({ ...base, k: mat.color.clone() });
      else if (nivel === 2 && !mat.transparent && !mat.map && mat.color && g.attributes.normal && !(mat as unknown as THREE.ShaderMaterial).isShaderMaterial) L.push({ ...base, k: mat.color.clone() });
      else foi = false;
      if (foi) sai.push(h);
    }
    for (const c of o.children) anda(c, r);
  };
  anda(root, [0, 0, 0, 0]);
  if (tira)
    for (const o of sai) {
      let p: THREE.Object3D | null = o;
      // some junto o suporte que ficou vazio (menos o próprio modelo e o que o jogo ainda mexe)
      while (p && p !== root && !p.children.some((c) => c !== o) && !rodas.has(p) && !p.name) {
        const up: THREE.Object3D | null = p.parent;
        if (up && (up as THREE.LOD).isLOD) (up as THREE.LOD).levels = [];
        p.removeFromParent();
        p = up;
        if (p && p.children.length) break;
      }
      o.removeFromParent();
    }
  return { lata: une(L, 'lata'), vidro: une(V, 'vidro'), selo: une(D, 'selo') };
}
function une(L: Pega[], tipo: 'lata' | 'vidro' | 'selo'): THREE.BufferGeometry | null {
  let nv = 0;
  let ni = 0;
  for (const { g } of L) {
    nv += g.attributes.position.count;
    ni += g.index ? g.index.count : g.attributes.position.count;
  }
  if (!nv) return null;
  const P = new Float32Array(nv * 3);
  const N = new Int8Array(nv * 4);
  const lata = tipo === 'lata';
  const C = tipo === 'selo' ? null : new Uint16Array(nv * 4);
  const M = lata ? new Uint8Array(nv * 4) : null;
  const R = lata ? new Int16Array(nv * 4) : null;
  const U = tipo === 'selo' ? new Float32Array(nv * 2) : null;
  const I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0;
  let i = 0;
  const u16 = (x: number) => Math.round(Math.max(0, Math.min(1, x)) * 65535);
  for (const { g, m, k, mat, r } of L) {
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const c = g.attributes.color as THREE.BufferAttribute | undefined;
    const a = g.attributes.aM as THREE.BufferAttribute | undefined;
    const uv = g.attributes.uv;
    _m.copy(m);
    _N.getNormalMatrix(_m);
    const e = _m.elements;
    const q = p.count;
    for (let j = 0; j < q; j++) {
      const x = p.getX(j);
      const y = p.getY(j);
      const z = p.getZ(j);
      const o = (v + j) * 3;
      P[o] = e[0] * x + e[4] * y + e[8] * z + e[12];
      P[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      P[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      _n.set(n.getX(j), n.getY(j), n.getZ(j)).applyMatrix3(_N).normalize();
      const w = (v + j) * 4;
      N[w] = _n.x * 127;
      N[w + 1] = _n.y * 127;
      N[w + 2] = _n.z * 127;
      if (C) {
        if (c) _c.setRGB(c.getX(j), c.getY(j), c.getZ(j));
        else _c.setRGB(1, 1, 1);
        if (k) _c.multiply(k);
        C[w] = u16(_c.r);
        C[w + 1] = u16(_c.g);
        C[w + 2] = u16(_c.b);
        C[w + 3] = c && c.itemSize > 3 ? u16(c.getW(j)) : 0;
      }
      if (M) {
        const s = mat as unknown as { roughness?: number; metalness?: number };
        M[w] = Math.round((a ? a.getX(j) : (s.roughness ?? 0.75)) * 255);
        M[w + 1] = Math.round((a ? a.getY(j) : (s.metalness ?? 0)) * 255);
        M[w + 2] = a ? Math.round(a.getZ(j) * 255) : 0;
        M[w + 3] = a ? Math.round(a.getW(j) * 255) : 0;
      }
      if (R) R.set(r, w);
      if (U && uv) (U[(v + j) * 2] = uv.getX(j)), (U[(v + j) * 2 + 1] = uv.getY(j));
    }
    const ix = g.index;
    const t = ix ? ix.count : q;
    // peça espelhada: a ordem dos cantos vira junto
    const vira = _m.determinant() < 0;
    for (let j = 0; j < t; j++) {
      const s = vira ? j - (j % 3) + (2 - (j % 3)) : j;
      I[i + j] = v + (ix ? ix.getX(s) : s);
    }
    v += q;
    i += t;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(N, 4), 3, 0, true));
  if (C) g.setAttribute('color', new THREE.BufferAttribute(C, 4, true));
  if (M) g.setAttribute('aM', new THREE.BufferAttribute(M, 4, true));
  if (R) g.setAttribute('aR', new THREE.BufferAttribute(R, 4));
  if (U) g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  g.setIndex(new THREE.BufferAttribute(I, 1));
  g.computeBoundingSphere();
  return g;
}
