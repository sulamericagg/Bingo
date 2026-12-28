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
export function clearModels(): void {
  for (const m of cache.values()) for (const l of m.lod) for (const k of KINDS) l[k]?.dispose();
  cache = new Map();
}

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
      col *= 0.93 + 0.13 * hs;
      col *= 1.0 - 0.26 * ln * fd * (1.0 - step(0.7, an.y) * step(0.0, vGN.y));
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
export class KitMats {
  m: Record<Kind, THREE.Material>;
  constructor(readonly tier: Tier) {
    setLod(tier <= 1 ? 1 : 0);
    clearModels();
    const wrap = (base: THREE.Material, solid: boolean) => {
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
#else
  vDmg = 0.0;
#endif`,
        );
        // a cor por peça guarda o dano (1 = inteira), não uma tinta
        sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_COLOR_ALPHA\n  vColor = color;\n#endif').replace('#include <common>', '#include <common>\nvarying float vDmg;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + CRACK).replace('diffuseColor.rgb = col * (1.0 - gbGlow);', PAT + '\n  diffuseColor.rgb = col * (1.0 - gbGlow);');
      };
      m.customProgramCacheKey = () => base.customProgramCacheKey() + '-kit3';
      return m;
    };
    this.m = { solid: wrap(solidMat(), true), glass: wrap(glassMat(), false) };
  }
  dispose(): void {
    this.m.solid.dispose();
    this.m.glass.dispose();
  }
}
export { S };
