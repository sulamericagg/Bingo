/* ============================================================
 *  QUEBRAR — modelos e material das peças que racham e caem. A malha sai do construtor comum (src/3d/model: Mb + build.ts);
 *  aqui entram só (1) a variação do material para BatchedMesh, com tijolo e fôrma de concreto desenhados no
 *  próprio referencial da peça (acompanham a queda) e (2) o cache de modelos em três níveis de detalhe.
 * ============================================================ */
import * as THREE from 'three';
import { setLod } from '../model/level';
import { glassMat, S, solidMat, type Surf } from '../model/mats';
import { Mb } from '../model/mb';
import type { Tier } from '../../core/quality';

/** superfícies com desenho próprio: a rugosidade serve de código (244/255 e 248/255) */
export const KS = {
  concrete: [244 / 255, 0, 0.04, 0.08] as Surf,
  brick: [248 / 255, 0, 0, 0.06] as Surf,
  /** vidraça com cômodo atrás desenhado em perspectiva: `lit` 0..1, `cort` cortina 0..1, tipo 0 casa · 0.5 escritório · 1 loja */
  room: (lit: number, cort: number, tipo: number) => [236 / 255, lit, cort, tipo] as Surf,
  asphalt: [233 / 255, 0, 0, 0] as Surf,
  /** piso de garagem: cimento alisado com junta serrada, marca de pneu e óleo */
  cement: [233 / 255, 0, 1, 0] as Surf,
  /** pano de móvel: trama miúda, sem mancha grande (manchado de terra parecia pedra) */
  cloth: [240 / 255, 0, 0, 0] as Surf,
  /** calçada: 0 = placas de concreto · 0.5 = piso tátil · 1 = pedra portuguesa em ondas */
  paving: (k = 0) => [228 / 255, 0, k, 0] as Surf,
  /** tinta de rua gasta (some em manchas e deixa ver o asfalto) */
  road: [225 / 255, 0, 0, 0] as Surf,
  /** fachada distante desenhada no material: 0 janelas soltas · 0.5 faixas · 1 vidro */
  far: (k: number) => [221 / 255, 0, k, 0] as Surf,
};
export type Kind = 'solid' | 'glass';
export const KINDS: Kind[] = ['solid', 'glass'];
export interface Model {
  key: string;
  lod: Partial<Record<Kind, THREE.BufferGeometry>>[];
  box: THREE.Box3;
}
let cache = new Map<string, Model>();
const flat = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
  // normal intercalada → comum (o BatchedMesh copia por blocos)
  const n = g.getAttribute('normal') as THREE.InterleavedBufferAttribute;
  if (n.isInterleavedBufferAttribute) g.setAttribute('normal', new THREE.BufferAttribute(n.data.array as Int8Array, 4, true));
  if (g.index!.array instanceof Uint32Array === false) g.setIndex(new THREE.BufferAttribute(new Uint32Array(g.index!.array), 1));
  return g;
};
export function model(key: string, fn: (b: Mb) => void): Model {
  const o = cache.get(key);
  if (o) return o;
  const m: Model = { key, lod: [], box: new THREE.Box3() };
  for (const l of [0, 1, 2] as const) {
    const b = new Mb(l, 0.13);
    b.edge = 0.22;
    fn(b);
    const e: Model['lod'][number] = {};
    for (const x of b.build()) {
      const q = x as THREE.Mesh;
      if (q.material !== solidMat() && q.material !== glassMat()) continue;
      e[q.material === glassMat() ? 'glass' : 'solid'] = flat(q.geometry);
      if (l === 0) {
        q.geometry.computeBoundingBox();
        m.box.union(q.geometry.boundingBox!);
      }
    }
    m.lod.push(e);
  }
  cache.set(key, m);
  return m;
}
/**
 * AMASSAR: cópia do modelo com cada ponto empurrado por `f` (no referencial da peça); a normal acompanha a
 * deformação. `noGlass` = o vidro estourou.
 */
export function bend(md: Model, key: string, f: (v: THREE.Vector3) => void, noGlass = true): Model {
  const k0 = md.key + '~' + key;
  const o = cache.get(k0);
  if (o) return o;
  const m: Model = { key: k0, lod: [], box: new THREE.Box3() };
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const a = new THREE.Vector3();
  const c = new THREE.Vector3();
  const q = new THREE.Vector3();
  for (const l of md.lod) {
    const e: Model['lod'][number] = {};
    for (const k of KINDS) {
      const g0 = l[k];
      if (!g0 || (noGlass && k === 'glass')) continue;
      const g = g0.clone();
      const P = g.getAttribute('position') as THREE.BufferAttribute;
      const N = g.getAttribute('normal') as THREE.BufferAttribute;
      for (let i = 0; i < P.count; i++) {
        p.fromBufferAttribute(P, i);
        n.fromBufferAttribute(N, i).normalize();
        if (Math.abs(n.x) < 0.7) a.set(0, n.z, -n.y).normalize();
        else a.set(n.z, 0, -n.x).normalize();
        c.crossVectors(n, a);
        const h = 0.012;
        a.multiplyScalar(h).add(p);
        c.multiplyScalar(h).add(p);
        q.copy(p);
        f(q);
        f(a);
        f(c);
        n.crossVectors(a.sub(q), c.sub(q)).normalize();
        P.setXYZ(i, q.x, q.y, q.z);
        N.setXYZ(i, n.x, n.y, n.z);
      }
      g.computeBoundingBox();
      if (m.lod.length === 0) m.box.union(g.boundingBox!);
      e[k] = g;
    }
    m.lod.push(e);
  }
  cache.set(k0, m);
  return m;
}
/** solta os modelos guardados; `fica` = os que valem para a próxima fase (carros: metade do tempo de montagem) */
export function clearModels(fica?: RegExp): void {
  for (const [key, m] of cache) {
    if (fica?.test(key)) continue;
    for (const l of m.lod) for (const k of KINDS) l[k]?.dispose();
    cache.delete(key);
  }
}
let cacheTier = -1;

const CRACK = /* glsl */ `
varying float vDmg;
// trinca: beirada de células irregulares; quanto mais dano, mais trincas abertas e mais larga cada uma
vec2 ckH(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float crack(vec2 p) {
  vec2 n = floor(p);
  vec2 f = fract(p);
  float a = 9.0;
  float b = 9.0;
  for (int j = -1; j <= 1; j++)
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      float d = length(g + ckH(n + g) - f);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
  return b - a;
}
`;
const CITY = /* glsl */ `
varying vec3 vRay;
varying vec3 vLP;
varying float vBH;
vec3 gbEm = vec3(0.0);
float h21(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 43758.5453); }
bool isK(float v, float k) { return abs(v * 255.0 - k) < 0.55; }
// cômodo atrás do vidro: raio contra a caixa do cômodo (3 × 3 m), com móveis, cortina e luminária
vec3 roomAt(vec2 uv, vec3 rd, vec3 tint, float kind, float cort, float litK, out float lamp) {
  uv.x += 1.5;
  vec2 c = floor(uv / 3.0);
  vec2 q = uv - c * 3.0;
  // (o número da casa chega interpolado: arredonda, senão o sorteio muda de um pixel para o outro e chuvisca)
  float s = floor(vBH * 64.0) * 1.37 + c.x * 7.13 + c.y * 3.77;
  float h1 = h21(vec2(s, 1.7));
  float h2 = h21(vec2(s, 5.3));
  float h3 = h21(vec2(s, 9.1));
  float lit = step(1.0 - litK, h2);
  float D = kind > 0.75 ? 4.6 : 3.3;
  q.y = clamp(q.y, 0.02, 2.72);
  vec3 iv = 1.0 / (abs(rd) + 1e-4);
  float tx = (rd.x > 0.0 ? 3.0 - q.x : q.x) * iv.x;
  float ty = (rd.y > 0.0 ? 2.74 - q.y : q.y) * iv.y;
  float tz = D * iv.z;
  float t = min(tx, min(ty, tz));
  vec3 h = vec3(q, 0.0) + rd * t;
  vec3 wall = mix(vec3(0.62, 0.55, 0.45), vec3(0.45, 0.55, 0.6), h1);
  wall = mix(wall, vec3(0.68, 0.5, 0.42), step(0.75, h3) * 0.6);
  wall = mix(wall, tint, 0.45);
  vec3 col;
  if (tz <= tx && tz <= ty) {
    col = wall;
    if (kind > 0.75) {
      // prateleiras de loja cheias
      vec2 g = vec2(h.x / 0.17, h.y / 0.46);
      vec2 f = fract(g);
      float hh = h21(floor(g) + s);
      vec3 pr = 0.5 + 0.42 * cos(6.283 * (hh + vec3(0.0, 0.33, 0.67)));
      float item = step(f.x, 0.86) * step(f.y, 0.45 + 0.4 * hh) * step(0.12, hh);
      col = mix(vec3(0.24, 0.17, 0.12), mix(pr, tint, 0.25), item);
      col = mix(col, vec3(0.52, 0.38, 0.25), step(0.9, f.y));
    } else {
      // quadro, porta e móvel encostado
      vec2 p = h.xy - vec2(0.7 + 1.5 * h1, 1.55);
      float fr = step(abs(p.x), 0.34) * step(abs(p.y), 0.25);
      col = mix(col, 0.35 + 0.35 * cos(6.283 * (h3 + vec3(0.1, 0.4, 0.7)) + p.y * 5.0), fr);
      col = mix(col, vec3(0.1), fr * step(0.215, max(abs(p.x) - 0.09, abs(p.y))));
      float dx = abs(h.x - 0.55 - 1.9 * h3);
      col = mix(col, vec3(0.32, 0.21, 0.13), step(dx, 0.42) * step(h.y, 2.05) * step(0.5, h1));
      float so = step(abs(h.x - 1.2 - 0.6 * h2), 0.85) * step(h.y, 0.78);
      col = mix(col, 0.4 + 0.25 * cos(6.283 * (h2 + vec3(0.0, 0.25, 0.5))), so);
    }
  } else if (ty <= tx) {
    if (rd.y > 0.0) {
      col = vec3(0.78);
      vec2 l = abs(vec2(h.x - 1.5, fract(h.z / 1.6) * 1.6 - 0.8));
      col = mix(col, vec3(2.4, 2.1, 1.6), lit * step(l.x, kind > 0.3 ? 0.9 : 0.22) * step(l.y, 0.12));
    } else {
      float bd = fract(h.x / 0.2);
      col = mix(vec3(0.34, 0.22, 0.13), vec3(0.46, 0.45, 0.43), step(0.3, kind)) * (0.86 + 0.14 * step(0.06, bd));
    }
  } else col = wall * 0.82;
  float dz = clamp(h.z / D, 0.0, 1.0);
  // luz do dia entra pela janela e morre no fundo; lâmpada acesa clareia por igual
  lamp = lit;
  col *= mix(1.0 - 0.72 * dz, 1.15, lit * 0.85);
  // cortina: pano com pregas logo atrás do vidro
  if (cort > 0.02) {
    float x = uv.x - c.x * 3.0 + rd.x / max(rd.z, 0.15) * 0.1;
    float w = cort * (0.35 + 0.75 * h3);
    float e = abs(x - 1.5);
    float in1 = smoothstep(1.02 - w - 0.02, 1.02 - w, e);
    float pl = 0.72 + 0.28 * sin(x * 62.0 + sin(q.y * 1.7) * 1.2) * (1.0 - smoothstep(0.02, 0.05, fwidth(uv.x)));
    col = mix(col, mix(vec3(0.86, 0.8, 0.7), tint, 0.35 * h1) * pl * (0.62 + 0.3 * lit), in1);
  }
  return col;
}
`;
const PAT_CITY = /* glsl */ `
{
  vec3 an = abs(vGN);
  if (isK(vGM.x, 236.0)) {
    bool zz = an.z > an.x;
    vec3 rd = normalize(vRay);
    float sg = zz ? sign(vGN.z) : sign(vGN.x);
    vec2 uv = zz ? vLP.xy : vLP.zy;
    vec3 d = zz ? vec3(rd.x, rd.y, -rd.z * sg) : vec3(rd.z, rd.y, -rd.x * sg);
    float lp;
    vec3 c = roomAt(uv, vec3(d.xy, max(d.z, 0.04)), vColor.rgb, vGM.w, vGM.z, vGM.y, lp);
    vec3 sky = gbSky();
    float day = clamp(sky.g * 1.4, 0.0, 1.0);
    gbEm = c * (sky * 0.55 + lp * vec3(0.5, 0.4, 0.27) * mix(1.6, 0.55, day));
    col = vec3(0.012);
    gbR = 0.06;
    gbMe = 0.0;
    gbH = 0.0;
  } else if (isK(vGM.x, 221.0)) {
    bool zz = an.z > an.x;
    vec2 p = zz ? vLP.xy : vLP.zy;
    vec2 g = p / vec2(vGM.z > 0.75 ? 1.5 : 2.4, 3.1);
    vec2 f = fract(g);
    vec2 id = floor(g);
    float px = max(fwidth(g.x), fwidth(g.y));
    vec2 lo = vGM.z > 0.75 ? vec2(0.05, 0.08) : vGM.z > 0.3 ? vec2(0.03, 0.34) : vec2(0.24, 0.26);
    vec2 hi = vGM.z > 0.75 ? vec2(0.95, 0.97) : vGM.z > 0.3 ? vec2(0.97, 0.84) : vec2(0.76, 0.84);
    vec2 a1 = smoothstep(lo - px, lo + px, f) * (1.0 - smoothstep(hi - px, hi + px, f));
    float wn = a1.x * a1.y;
    wn = mix(wn, (hi.x - lo.x) * (hi.y - lo.y), smoothstep(0.35, 0.9, px)) * step(an.y, 0.5);
    float hh = h21(id + floor(p.x * 0.01));
    vec3 gl = mix(vec3(0.07, 0.1, 0.13), vec3(0.28, 0.4, 0.5), hh * hh * 0.7);
    gl = mix(gl, vec3(0.55, 0.52, 0.44), step(0.8, hh) * step(vGM.z, 0.75) * 0.6);
    float sill = smoothstep(0.03, 0.0, abs(f.y - lo.y + 0.03)) * (1.0 - smoothstep(0.1, 0.3, px));
    col *= 1.0 - 0.16 * smoothstep(0.02, 0.0, abs(f.y - 0.98)) * (1.0 - smoothstep(0.05, 0.2, px)) + 0.12 * sill;
    col = mix(col, gl, wn);
    gbR = mix(0.92, 0.16, wn);
    gbMe = wn * (vGM.z > 0.75 ? 0.45 : 0.1);
    gbEm = vec3(1.0, 0.78, 0.45) * wn * step(0.62, hh) * (1.0 - clamp(gbSky().g * 2.2, 0.0, 1.0)) * 0.7;
  } else if (isK(vGM.x, 233.0) && vGM.z > 0.5) {
    vec2 p = vGP.xz;
    float px = max(fwidth(p.x), fwidth(p.y));
    vec4 a = textureGrad(uDet, p * 1.9, dFdx(p) * 1.9, dFdy(p) * 1.9);
    vec2 r = vec2(p.x * 0.83 - p.y * 0.56, p.x * 0.56 + p.y * 0.83) * 0.19;
    vec4 b = textureGrad(uDet, r, dFdx(r), dFdy(r));
    // alisado em nuvens largas, nada de quadradinho
    col = vColor.rgb * (0.95 + 0.1 * a.b) * (0.8 + 0.4 * (b.r * 0.6 + b.g * 0.4));
    vec2 e = abs(fract(p / 3.2) - 0.5) * 3.2;
    float jt = 1.0 - smoothstep(0.004, 0.008 + px, 1.6 - max(e.x, e.y));
    col *= 1.0 - 0.4 * jt * (1.0 - smoothstep(0.02, 0.08, px));
    gbR = 0.62 + 0.2 * b.g;
    gbH = -jt * 0.003;
  } else if (isK(vGM.x, 233.0)) {
    vec2 p = vLP.xz;
    // brita aparente, manchas de óleo e trincas finas
    float px = max(fwidth(p.x), fwidth(p.y));
    vec4 a = textureGrad(uDet, p * 2.7, dFdx(p) * 2.7, dFdy(p) * 2.7);
    vec4 b = textureGrad(uDet, p * 0.071, dFdx(p) * 0.071, dFdy(p) * 0.071);
    vec2 r = vec2(p.x * 0.79 - p.y * 0.61, p.x * 0.61 + p.y * 0.79);
    vec4 e = textureGrad(uDet, r * 0.23 + 0.37, dFdx(r) * 0.23, dFdy(r) * 0.23);
    // outra leitura, bem larga e girada: onde uma repete a outra já mudou
    vec4 w = textureGrad(uDet, r.yx * 0.0173, dFdx(r.yx) * 0.0173, dFdy(r.yx) * 0.0173);
    col = vColor.rgb * (0.66 + 0.5 * a.b) * (0.86 + 0.18 * b.r + 0.14 * w.g);
    col += vec3(0.1, 0.098, 0.092) * smoothstep(0.7, 0.82, a.b) * (1.0 - smoothstep(0.004, 0.02, px));
    float oil = smoothstep(0.7, 0.9, e.r * 0.6 + b.g * 0.5) * smoothstep(0.5, 0.68, w.r);
    col *= 1.0 - 0.2 * oil;
    #ifndef CITY_LOW
    float ck = crack(p * 0.42 + (e.rg - 0.5) * 0.5);
    float cw = (1.0 - smoothstep(0.004 + px * 0.2, 0.016 + px, ck)) * smoothstep(0.46, 0.62, b.b * 0.5 + e.g * 0.5);
    col *= 1.0 - 0.6 * cw;
    #else
    float cw = 0.0;
    #endif
    gbR = 0.93 - 0.42 * oil;
    gbH = a.b * 0.0035 - cw * 0.006;
  } else if (isK(vGM.x, 228.0)) {
    vec2 p = vLP.xz;
    float px = max(fwidth(p.x), fwidth(p.y));
    vec4 b = textureGrad(uDet, p * 0.093, dFdx(p) * 0.093, dFdy(p) * 0.093);
    if (vGM.z > 0.75) {
      // pedra portuguesa: pedrinhas em ondas claras e escuras
      vec2 g = p / 0.075;
      g += 0.22 * sin(g.yx * 1.7);
      vec2 f = fract(g) - 0.5;
      float hh = h21(floor(g));
      float ds = 1.0 - smoothstep(0.012, 0.05, px);
      float jt = smoothstep(0.34, 0.47, max(abs(f.x), abs(f.y))) * ds;
      float on = sin(p.y * 2.1 + 1.35 * sin(p.x * 1.05));
      float bw = smoothstep(-0.12 - px * 2.0, 0.12 + px * 2.0, on + (hh - 0.5) * 0.16 * ds);
      col = mix(vec3(0.62, 0.59, 0.52), vec3(0.13, 0.13, 0.14), bw) * (0.86 + 0.26 * hh * ds) * (0.85 + 0.3 * b.r);
      col = mix(col, vec3(0.3, 0.27, 0.23), jt * 0.75);
      gbR = 0.72;
      gbH = -jt * 0.003;
    } else {
      float sz = vGM.z > 0.3 ? 0.25 : 0.5;
      vec2 g = p / sz;
      vec2 f = fract(g);
      vec2 e = min(f, 1.0 - f) * sz;
      float hh = h21(floor(g));
      float ds = 1.0 - smoothstep(0.03, 0.14, px);
      float jt = (1.0 - smoothstep(0.004 + px * 0.3, 0.009 + px, min(e.x, e.y))) * ds;
      col = vColor.rgb * (1.0 + (0.2 * hh - 0.1) * ds) * (0.78 + 0.42 * b.r);
      if (vGM.z > 0.3) {
        vec2 bt = (fract(p / 0.0625) - 0.5) * 0.0625;
        float bo = 1.0 - smoothstep(0.012, 0.02, length(bt));
        gbH = bo * 0.006 * ds;
        col *= 1.0 - 0.18 * (1.0 - bo) * ds;
      }
      // chiclete, folha pisada e limo na junta
      col *= 1.0 - 0.3 * smoothstep(0.8, 0.9, dA.g) * ds;
      col = mix(col, vec3(0.16, 0.16, 0.12), jt * 0.72);
      gbR = 0.9;
      gbH -= jt * 0.005;
    }
  } else if (isK(vGM.x, 240.0)) {
    vec4 a = gbDet(6.5);
    vec4 b = gbDet(1.7);
    col = vColor.rgb * (0.84 + 0.22 * a.r + 0.1 * b.g);
    gbR = 0.94;
    gbH = a.r * 0.0012;
  } else if (isK(vGM.x, 225.0)) {
    vec2 p = vLP.xz;
    vec4 a = textureGrad(uDet, p * 1.3, dFdx(p) * 1.3, dFdy(p) * 1.3);
    vec4 b = textureGrad(uDet, p * 0.17, dFdx(p) * 0.17, dFdy(p) * 0.17);
    if (a.b * 0.45 + a.g * 0.35 + b.r * 0.42 > 0.8) discard;
    col = vColor.rgb * (0.72 + 0.32 * a.b) * (0.86 + 0.2 * b.g);
    gbR = 0.7;
  }
}
`;
const PAT = /* glsl */ `
if (vDmg > 0.02) {
  vec3 an = abs(vGN);
  vec2 p = an.y > 0.7 ? vGP.xz : an.x > 0.7 ? vGP.zy : vGP.xy;
  p += (vec2(dA.r, dB.g) - 0.5) * 0.22;
  float w = 0.05 * vDmg;
  float c = 1.0 - smoothstep(w * 0.35, w, crack(p * 1.15));
  c *= smoothstep(0.75 - vDmg * 1.1, 0.95 - vDmg * 0.9, dA.r * 0.6 + dB.b * 0.6);
  float c2 = (1.0 - smoothstep(w * 0.3, w * 0.9, crack(p * 3.4 + 7.0))) * smoothstep(0.35, 0.8, vDmg);
  c = max(c, c2 * 0.7);
  col = mix(col, vec3(0.045, 0.038, 0.032), c * 0.92);
  col *= 1.0 - 0.16 * vDmg;
  gbH -= 0.01 * c;
  gbR = mix(gbR, 0.95, c);
}
{
  float isB = step(0.9645, vGM.x) * step(vGM.x, 0.9805);
  float isC = step(0.949, vGM.x) * step(vGM.x, 0.9645);
  if (isB + isC > 0.5) {
    vec3 an = abs(vGN);
    vec2 p = an.y > 0.7 ? vGP.xz : an.x > 0.7 ? vGP.zy : vGP.xy;
    float px = max(fwidth(p.x), fwidth(p.y));
    if (isB > 0.5) {
      float row = floor(p.y / 0.08);
      vec2 q = vec2(p.x / 0.24 + 0.5 * mod(row, 2.0), p.y / 0.08);
      vec2 f = fract(q);
      vec2 e = min(f, 1.0 - f) * vec2(0.24, 0.08);
      float mo = 1.0 - smoothstep(0.005 - px * 0.5, 0.008 + px, min(e.x, e.y));
      float fd = 1.0 - smoothstep(0.02, 0.07, px);
      float hs = fract(sin(dot(floor(q), vec2(12.99, 78.23))) * 43758.5);
      col *= mix(1.0, 0.72 + 0.52 * hs, fd);
      col = mix(col, vec3(0.47, 0.44, 0.39) * (0.85 + 0.3 * dA.b), mix(0.2, mo, fd) * (1.0 - m));
      gbH += -mo * fd * 0.006;
    } else {
      // marca da fôrma: chapas de 1,2 × 0,6, furos do travamento e bolhas
      vec2 g = p / vec2(1.2, 0.6);
      vec2 e = min(fract(g), 1.0 - fract(g)) * vec2(1.2, 0.6);
      float ln = 1.0 - smoothstep(0.003, 0.008 + px, min(e.x, e.y));
      float fd = 1.0 - smoothstep(0.01, 0.06, px);
      float hs = fract(sin(dot(floor(g), vec2(41.3, 17.7))) * 9341.7);
      float cima = step(0.7, an.y) * step(0.0, vGN.y); // por cima é desempenado: sem marca de chapa
      col *= mix(0.93 + 0.13 * hs, 1.0, cima);
      col *= 1.0 - 0.26 * ln * fd * (1.0 - cima);
      vec2 t = (fract(p / vec2(0.6, 0.6)) - 0.5) * 0.6;
      float ho = (1.0 - smoothstep(0.012, 0.018 + px, length(t))) * fd * step(an.y, 0.7);
      col *= 1.0 - 0.5 * ho;
      float bb = smoothstep(0.74, 0.8, dA.b) * fd;
      col *= 1.0 - 0.22 * bb;
      gbH -= 0.004 * (ho + bb * 0.4);
    }
  }
}
`;
/** buracos do chão: contorno irregular (o mesmo cálculo no JS e no material) */
export const HOLES = 8;
/** fendas abertas ao mesmo tempo */
export const FISS = 3;
export function holeEdge(a: number, seed: number): number {
  return 1 + 0.13 * Math.sin(a * 3 + seed) + 0.09 * Math.sin(a * 5 + seed * 2.3) + 0.055 * Math.sin(a * 11 + seed * 4.1) + 0.03 * Math.sin(a * 23 + seed * 7.7);
}
const HOLE_GLSL = /* glsl */ `
uniform vec4 uHole[${HOLES}];
float holeEdge(float a, float s) { return 1.0 + 0.13 * sin(a * 3.0 + s) + 0.09 * sin(a * 5.0 + s * 2.3) + 0.055 * sin(a * 11.0 + s * 4.1) + 0.03 * sin(a * 23.0 + s * 7.7); }
uniform vec4 uFiss[${FISS}];
uniform vec4 uFissB[${FISS}];
`;
const CUT = /* glsl */ `
for (int i = 0; i < ${HOLES}; i++) {
  vec4 h = uHole[i];
  if (h.z <= 0.0) continue;
  vec2 d = vLP.xz - h.xy;
  float l = length(d);
  if (l < h.z * 1.35 && l < h.z * holeEdge(atan(d.y, d.x), h.w)) discard;
}
for (int i = 0; i < ${FISS}; i++) {
  vec4 h = uFiss[i];
  if (h.w <= 0.0) continue;
  vec4 g = uFissB[i];
  vec2 d = vLP.xz - h.xy;
  float cs = cos(h.z);
  float sn = sin(h.z);
  float u = d.x * cs + d.y * sn;
  float q = 2.0 * u / h.w;
  if (q * q >= 1.0) continue;
  float v = -d.x * sn + d.y * cs;
  float c = g.x * (1.5 * sin(u * 0.55 + g.y) + 0.8 * sin(u * 1.7 + g.y * 2.1) + 0.3 * sin(u * 4.9 + g.y * 3.7));
  float w = (g.x * sqrt(1.0 - q * q) * (0.78 + 0.22 * sin(u * 1.3 + g.y)) + 0.05 * sin(u * 11.0 + g.y) * (1.0 - q * q)) * g.z;
  if (abs(v - c) < w) discard;
}
`;
export class KitMats {
  /** chão da cidade: o mesmo desenho, mas furável (`holes`: x, z, raio, semente) */
  ground: THREE.Material;
  holes = { value: Array.from({ length: HOLES }, () => new THREE.Vector4(0, 0, 0, 0)) };
  /** fendas: (x, z, ângulo, comprimento) e (meia-largura, semente, abertura) */
  fiss = { value: Array.from({ length: FISS }, () => new THREE.Vector4(0, 0, 0, 0)) };
  fissB = { value: Array.from({ length: FISS }, () => new THREE.Vector4(0, 0, 0, 0)) };
  m: Record<Kind, THREE.Material>;
  constructor(readonly tier: Tier) {
    setLod(tier <= 1 ? 1 : 0);
    clearModels(tier === cacheTier ? /^carro/ : undefined);
    cacheTier = tier;
    const wrap = (base: THREE.Material, solid: boolean, ground = false) => {
      const m = base.clone();
      m.onBeforeCompile = (sh, r) => {
        base.onBeforeCompile(sh, r);
        if (!solid) return;
        // peças iguais lado a lado não repetem a mesma mancha: desloca o ruído em passos que casam com os desenhos
        sh.vertexShader = sh.vertexShader.replace(
          'vGP = position;',
          `vGP = position;
#ifdef USE_BATCHING
  float bh = fract(sin(getIndirectIndex(gl_DrawID) * 12.9898) * 43758.5453);
  vGP += vec3(1.2 * floor(bh * 17.0), 2.4 * floor(fract(bh * 7.3) * 9.0), 1.2 * floor(fract(bh * 13.7) * 17.0));
  vDmg = 1.0 - getBatchingColor(getIndirectIndex(gl_DrawID)).r;
  vBH = (floor(bh * 64.0) + 0.5) / 64.0;
  mat4 lm = modelMatrix * getBatchingMatrix(getIndirectIndex(gl_DrawID));
#else
  vDmg = 0.0;
  vBH = 0.3828125;
  mat4 lm = modelMatrix;
#endif
  vLP = position;
  vRay = position - transpose(mat3(lm)) * (cameraPosition - lm[3].xyz);`,
        );
        // a cor por peça guarda o dano (1 = inteira), não uma tinta
        sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_COLOR_ALPHA\n  vColor = color;\n#endif').replace('#include <common>', '#include <common>\nvarying float vDmg;\nvarying vec3 vRay;\nvarying vec3 vLP;\nvarying float vBH;');
        if (ground) Object.assign(sh.uniforms, { uHole: this.holes, uFiss: this.fiss, uFissB: this.fissB });
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\n' + (tier <= 1 ? '#define CITY_LOW\n' : '') + CRACK + CITY)
          .replace('#include <color_fragment>', (ground ? CUT : '') + '#include <color_fragment>')
          .replace('diffuseColor.rgb = col * (1.0 - gbGlow);', PAT_CITY + PAT + '\n  diffuseColor.rgb = col * (1.0 - gbGlow);')
          .replace('totalEmissiveRadiance += vColor.rgb', 'totalEmissiveRadiance += gbEm;\ntotalEmissiveRadiance += vColor.rgb');
        if (ground) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + HOLE_GLSL);
      };
      m.customProgramCacheKey = () => base.customProgramCacheKey() + '-kit7' + (ground ? 'g' : '') + (tier <= 1 ? 'l' : '');
      return m;
    };
    this.m = { solid: wrap(solidMat(), true), glass: wrap(glassMat(), false) };
    this.ground = wrap(solidMat(), true, true);
  }
  /** faz qualquer material de chão (terreno, grama, piso) recortar os mesmos buracos */
  cut<T extends THREE.Material>(mat: T): T {
    const prev = mat.onBeforeCompile;
    const key = mat.customProgramCacheKey.bind(mat);
    mat.onBeforeCompile = (sh, r) => {
      prev.call(mat, sh, r);
      Object.assign(sh.uniforms, { uHole: this.holes, uFiss: this.fiss, uFissB: this.fissB });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCutP;').replace(
        '#include <project_vertex>',
        `vec4 cutP = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  cutP = instanceMatrix * cutP;
#endif
  vCutP = (modelMatrix * cutP).xyz;
#include <project_vertex>`,
      );
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCutP;\n' + HOLE_GLSL).replace('#include <clipping_planes_fragment>', CUT.replace(/vLP/g, 'vCutP') + '#include <clipping_planes_fragment>');
    };
    mat.customProgramCacheKey = () => key() + '-furo';
    mat.needsUpdate = true;
    return mat;
  }
  dispose(): void {
    this.ground.dispose();
    this.m.solid.dispose();
    this.m.glass.dispose();
  }
}
export { S };
