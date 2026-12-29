/* ============================================================
 *  ACABAMENTO DE INTERIOR — um material só para a cabine inteira: couro, tecido, fibra, madeira, metal
 *  escovado, borracha… em camadas de uma textura (relevo de verdade, sem depender de UV) e uma PALETA:
 *  cada peça aponta para uma cor com nome (banco, costura, painel…), então trocar a cor da costura é
 *  mudar um número, na hora, sem refazer malha.
 *    b.use(tr('couro', 'banco'), 0xffffff)…      // na modelagem: textura + cor da paleta × tom
 *    const m = trimMat(); m.pal.costura.set('#ff8800'); m.lay('friso', 'fibra');
 *  Também escurece os cantos (oclusão calculada uma vez, bakeAO).
 * ============================================================ */
import * as THREE from 'three';
import { detectInitialTier } from '../../../core/quality';
import { lod } from '../../model/level';
import type { Surf } from '../../model/mats';
import { roadEnv } from './env';
import { type FinishKind, FLIP_GLSL } from './paint';

export const LAYERS = ['liso', 'couro', 'plastico', 'tecido', 'fibra', 'madeira', 'escovado', 'tapete', 'furado', 'feltro', 'grade', 'camurca'] as const;
export type Layer = (typeof LAYERS)[number];
export const SLOTS = ['direto', 'banco', 'miolo', 'costura', 'painel', 'painel2', 'friso', 'vivo', 'forro', 'piso', 'volante', 'led', 'cortina', 'porta', 'raio', 'tapete'] as const;
export type Slot = (typeof SLOTS)[number];
/** tamanho de um ladrilho (m), força do relevo, aspereza e metal de fábrica */
const DEF: Record<Layer, [number, number, number, number]> = {
  liso: [1, 0, 0.45, 0],
  couro: [0.075, 1, 0.5, 0],
  plastico: [0.05, 0.8, 0.62, 0],
  tecido: [0.036, 1.1, 0.92, 0],
  fibra: [0.034, 0.35, 0.3, 0.1],
  madeira: [0.42, 0.25, 0.27, 0],
  escovado: [0.12, 0.35, 0.34, 1],
  tapete: [0.13, 1.6, 0.85, 0],
  furado: [0.07, 1.2, 0.55, 0],
  feltro: [0.09, 0.7, 0.98, 0],
  grade: [0.045, 1.4, 0.6, 0],
  camurca: [0.1, 0.6, 1, 0],
};
/** superfície para `Mb.use`: camada + cor da paleta (o último número da cor é só tom) */
export function tr(layer: Layer, slot: Slot = 'direto', rough?: number, metal?: number): Surf {
  const d = DEF[layer];
  return [rough ?? d[2], metal ?? d[3], LAYERS.indexOf(layer) / 16, SLOTS.indexOf(slot) / 16];
}

/* ------------------------------ camadas ------------------------------ */
const fr = (x: number): number => x - Math.floor(x);
const h2 = (x: number, y: number, s: number): number => fr(Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453);
const mod = (a: number, n: number): number => ((a % n) + n) % n;
const ss = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** ruído que se repete a cada n */
function vn(x: number, y: number, n: number, m: number, s: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = ss(0, 1, x - i);
  const v = ss(0, 1, y - j);
  const g = (a: number, b: number) => h2(mod(a, n), mod(b, m), s);
  return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v;
}
/** distância às duas células mais próximas (células repetem a cada n) */
function cells(x: number, y: number, n: number, s: number, j = 0.85): [number, number, number] {
  const i = Math.floor(x);
  const k = Math.floor(y);
  let a = 9;
  let b = 9;
  let id = 0;
  for (let q = -1; q <= 1; q++)
    for (let w = -1; w <= 1; w++) {
      const cx = mod(i + q, n);
      const cy = mod(k + w, n);
      const d = Math.hypot(i + q + 0.5 + (h2(cx, cy, s) - 0.5) * j - x, k + w + 0.5 + (h2(cx, cy, s + 9) - 0.5) * j - y);
      if (d < a) {
        b = a;
        a = d;
        id = h2(cx, cy, s + 4);
      } else if (d < b) b = d;
    }
  return [a, b, id];
}
type Px = [h: number, tone: number, rough: number];
const leather = (u: number, v: number): Px => {
  const wx = u * 30 + (vn(u * 7, v * 7, 7, 7, 2) - 0.5) * 0.9;
  const wy = v * 30 + (vn(u * 7, v * 7, 7, 7, 5) - 0.5) * 0.9;
  const [a, b, id] = cells(wx, wy, 30, 3);
  const [c, d] = cells(u * 70, v * 70, 70, 8);
  const h = ss(0.0, 0.34, b - a) * (0.75 + 0.25 * id) + 0.13 * ss(0, 0.3, d - c);
  return [h, 0.86 + 0.14 * h + 0.05 * (id - 0.5), 0.5 + 0.3 * (1 - h)];
};
const GEN: Record<Layer, (u: number, v: number) => Px> = {
  liso: () => [0.5, 1, 0.5],
  couro: leather,
  plastico: (u, v) => {
    const [a, b, id] = cells(u * 40, v * 40, 40, 6, 1);
    const h = ss(0, 0.5, b - a) * (0.6 + 0.4 * id);
    return [h * 0.7, 0.94 + 0.06 * h, 0.5 + 0.12 * (0.5 - h)];
  },
  tecido: (u, v) => {
    const n = 14;
    const x = u * n;
    const y = v * n;
    const over = (Math.floor(x) + Math.floor(y)) % 2 ? 1 : 0;
    const wp = Math.sin(fr(x) * Math.PI);
    const wf = Math.sin(fr(y) * Math.PI);
    const warp = wp * (over ? 0.55 + 0.45 * wf : 0.35 * (1 - wf));
    const weft = wf * (over ? 0.35 * (1 - wp) : 0.55 + 0.45 * wp);
    const f = vn(u * 120, v * 120, 120, 120, 3);
    const h = Math.max(warp, weft);
    return [h * 0.9 + f * 0.12, 0.62 + 0.4 * h + 0.14 * (f - 0.5) + 0.08 * (h2(Math.floor(x), Math.floor(y) % n, 2) - 0.5), 0.6];
  },
  fibra: (u, v) => {
    const n = 8;
    const x = u * n;
    const y = v * n;
    const i = Math.floor(x);
    const j = Math.floor(y);
    const up = mod(i + j, 4) < 2;
    const run = up ? fr(y) : fr(x);
    const across = up ? fr(x) : fr(y);
    const thread = 0.5 + 0.5 * Math.sin(across * Math.PI * 14);
    const crown = Math.sin(across * Math.PI);
    return [0.35 * crown + 0.05 * thread, (up ? 0.62 : 1.15) * (0.75 + 0.25 * crown) * (0.86 + 0.14 * thread) + 0.05 * (run - 0.5), 0.5];
  },
  madeira: (u, v) => {
    const w = v + (vn(u * 2, v * 4, 2, 4, 3) - 0.5) * 0.16 + (vn(u * 5, v * 9, 5, 9, 4) - 0.5) * 0.03;
    const ring = 0.5 + 0.5 * Math.sin((w * 7 + 0.25 * vn(u * 3, v * 7, 3, 7, 9)) * Math.PI * 2);
    const g = vn(u * 6, v * 150, 6, 150, 7);
    const po = vn(u * 22, v * 210, 22, 210, 12);
    const pore = ss(0.74, 0.9, po);
    return [0.5 - pore * 0.5, 0.55 + 0.42 * ring ** 1.6 + 0.24 * (g - 0.5) - pore * 0.22, 0.5 + pore * 0.2];
  },
  escovado: (u, v) => {
    const l = vn(u * 3, v * 230, 3, 230, 3) * 0.6 + vn(u * 9, v * 256, 9, 256, 5) * 0.4;
    return [l * 0.5, 0.86 + 0.26 * (l - 0.3), 0.36 + 0.28 * l];
  },
  tapete: (u, v) => {
    const x = fr((u + v) * 4) - 0.5;
    const y = fr((u - v) * 4 + 0.5) - 0.5;
    const pad = ss(0.45, 0.36, Math.max(Math.abs(x), Math.abs(y)));
    const [a, b] = cells(u * 60, v * 60, 60, 3, 1);
    const g = ss(0, 0.5, b - a);
    return [pad * 0.85 + g * 0.09, 0.72 + 0.3 * pad + 0.04 * g, 0.55 - 0.1 * pad];
  },
  furado: (u, v) => {
    const l = leather(u, v);
    const n = 10;
    const oy = Math.floor(v * n);
    const x = fr(u * n + (oy % 2) * 0.5) - 0.5;
    const y = fr(v * n) - 0.5;
    const d = Math.hypot(x, y);
    const k = ss(0.14, 0.22, d);
    return [l[0] * k * (0.4 + 0.6 * ss(0.2, 0.34, d)), l[1] * (0.12 + 0.88 * k), l[2]];
  },
  feltro: (u, v) => {
    const a = vn(u * 60, v * 18, 60, 18, 3);
    const b = vn(u * 24, v * 80, 24, 80, 4);
    const c = vn(u * 128, v * 128, 128, 128, 5);
    const h = a * 0.35 + b * 0.35 + c * 0.3;
    return [h, 0.86 + 0.28 * (h - 0.4), 0.6];
  },
  grade: (u, v) => {
    const n = 6;
    const oy = Math.floor(v * n);
    const d = Math.hypot(fr(u * n + (oy % 2) * 0.5) - 0.5, (fr(v * n) - 0.5) * 0.9);
    const k = ss(0.26, 0.36, d);
    return [k, 0.06 + 0.94 * k, 0.5];
  },
  camurca: (u, v) => {
    const a = vn(u * 9, v * 9, 9, 9, 3) * 0.5 + vn(u * 21, v * 21, 21, 21, 6) * 0.3;
    const c = vn(u * 128, v * 100, 128, 100, 5);
    return [c * 0.6 + a * 0.2, 0.74 + 0.36 * a + 0.12 * (c - 0.5), 0.6];
  },
};
let arr: THREE.DataArrayTexture | null = null;
/** R,G = inclinação; B = tom; A = aspereza */
function layerTex(): THREE.DataArrayTexture {
  if (arr) return arr;
  const n = detectInitialTier() >= 3 ? 512 : 256;
  const L = LAYERS.length;
  const d = new Uint8Array(n * n * 4 * L);
  const h = new Float32Array(n * n);
  LAYERS.forEach((name, q) => {
    const f = GEN[name];
    const o = q * n * n * 4;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const p = f((x + 0.5) / n, (y + 0.5) / n);
        h[y * n + x] = p[0];
        const i = o + (y * n + x) * 4;
        d[i + 2] = Math.max(0, Math.min(255, p[1] * 200));
        d[i + 3] = Math.max(0, Math.min(255, p[2] * 255));
      }
    const k = (n / 256) * 127 * 1.6;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = o + (y * n + x) * 4;
        const gx = h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)];
        const gy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x];
        d[i] = Math.max(0, Math.min(255, 127.5 + gx * k));
        d[i + 1] = Math.max(0, Math.min(255, 127.5 + gy * k));
      }
  });
  arr = new THREE.DataArrayTexture(d, n, n, L);
  arr.wrapS = arr.wrapT = THREE.RepeatWrapping;
  arr.magFilter = THREE.LinearFilter;
  arr.minFilter = THREE.LinearMipmapLinearFilter;
  arr.generateMipmaps = true;
  arr.anisotropy = detectInitialTier() >= 2 ? 8 : 2;
  arr.needsUpdate = true;
  return arr;
}

/* ------------------------------ material ------------------------------ */
export type InFinish = FinishKind | 'natural';
/** [metal, aspereza] dos acabamentos por dentro */
const IN_FIN: Record<FinishKind, [number, number]> = { brilho: [0, 0.2], metalica: [0.62, 0.34], perola: [0.3, 0.24], fosca: [0, 0.95], espelho: [1, 0.07] };
export interface TrimMat {
  mat: THREE.MeshStandardMaterial;
  pal: Record<Slot, THREE.Color>;
  /** troca o acabamento de tudo que usa aquela cor (friso de madeira → fibra) */
  lay(slot: Slot, layer: Layer | null): void;
  /** acabamento por cima da textura (couro metálico, painel perolado…) e segunda cor no reflexo */
  fin(slot: Slot, kind: InFinish, flip?: string, k?: number): void;
  /** luz de ambiente por dentro 0..1 (cor em pal.led) */
  led: { value: number };
  dispose(): void;
}
export function trimMat(): TrimMat {
  const pal = Object.fromEntries(SLOTS.map((s) => [s, new THREE.Color(1, 1, 1)])) as Record<Slot, THREE.Color>;
  const ov = SLOTS.map(() => new THREE.Vector4(-1, 0, 0, 0));
  while (ov.length < 16) ov.push(new THREE.Vector4(-1, 0, 0, 0));
  const fx = ov.map(() => new THREE.Vector4(0, 0, 0, 0));
  const fl = ov.map(() => new THREE.Color(1, 1, 1));
  const cols = SLOTS.map((s) => pal[s]);
  while (cols.length < 16) cols.push(new THREE.Color(1, 1, 1));
  const led = { value: 0 };
  const hi = lod() === 0;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, envMap: roadEnv(), envMapIntensity: 1 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uLy: { value: layerTex() },
      uPal: { value: cols },
      uOv: { value: ov },
      uFx: { value: fx },
      uFl: { value: fl },
      uLed: led,
      uTile: { value: LAYERS.map((l) => 1 / DEF[l][0]) },
      uRel: { value: LAYERS.map((l) => DEF[l][1]) },
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aM; attribute float aO; varying vec4 vGM; varying vec3 vGP; varying vec3 vGN; varying float vAO; varying mat3 vNM;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGM = aM; vGP = position; vGN = normal; vAO = aO; vNM = normalMatrix;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
precision highp sampler2DArray;
varying vec4 vGM; varying vec3 vGP; varying vec3 vGN; varying float vAO; varying mat3 vNM;
uniform sampler2DArray uLy; uniform vec3 uPal[16]; uniform vec4 uOv[16]; uniform vec4 uFx[16]; uniform vec3 uFl[16];
${FLIP_GLSL}
 uniform float uLed; uniform float uTile[${LAYERS.length}]; uniform float uRel[${LAYERS.length}];
float tR; float tM; float tGlow; vec3 tN; float tSlot;`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
{
  int sl = int(vGM.w * 16.0 + 0.5); int ly = int(vGM.z * 16.0 + 0.5); vec4 ov = uOv[sl];
  tR = vGM.x; tM = vGM.y; tSlot = float(sl);
  if (ov.x >= 0.0) { ly = int(ov.x + 0.5); tR = ov.y; tM = ov.z; }
  vec3 N = normalize(vGN); vec3 g = vec3(0.0); float tone = 1.0; float ro = 0.5;
  if (ly > 0) {
    float s = uTile[ly]; vec3 p = vGP * s; vec3 dx = dFdx(p); vec3 dy = dFdy(p);
    vec3 a = abs(N); vec4 q = vec4(0.0); vec2 k;
    ${hi ? 'vec3 w = a * a; w = w * w; w *= w;' : 'vec3 w = step(a.yzx, a) * step(a.zxy, a) + 1e-4;'}
    w /= w.x + w.y + w.z;
    if (w.x > 0.03) { vec4 t = textureGrad(uLy, vec3(p.zy, ly), dx.zy, dy.zy); q += t * w.x; k = (t.rg - 0.498) * w.x; g.z += k.x; g.y += k.y; }
    if (w.y > 0.03) { vec4 t = textureGrad(uLy, vec3(p.xz, ly), dx.xz, dy.xz); q += t * w.y; k = (t.rg - 0.498) * w.y; g.x += k.x; g.z += k.y; }
    if (w.z > 0.03) { vec4 t = textureGrad(uLy, vec3(p.xy, ly), dx.xy, dy.xy); q += t * w.z; k = (t.rg - 0.498) * w.z; g.x += k.x; g.y += k.y; }
    tone = q.b * 1.275; ro = q.a; g *= uRel[ly] * 1.7;
  }
  tN = normalize(vNM * normalize(N - (g - N * dot(g, N))));
  tR = clamp(tR + (ro - 0.5) * 0.45, 0.04, 1.0);
  tGlow = vColor.a;
  vec3 c = vColor.rgb * uPal[sl];
  if (uFx[sl].x > 0.5) { tM = uFx[sl].y; tR = clamp(uFx[sl].z + (ro - 0.5) * 0.25, 0.04, 1.0); }
  if (uFx[sl].w > 0.0) c = mix(c, uFl[sl], uFx[sl].w * flipF(tN, vViewPosition));
  diffuseColor.rgb = c * tone * (1.0 - tGlow);
}`,
      )
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
vec3 tSky() {
#if NUM_HEMI_LIGHTS > 0
  return hemisphereLights[0].skyColor * 0.5;
#else
  return vec3(0.3);
#endif
}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tR;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = tM;')
      .replace('#include <normal_fragment_maps>', 'normal = tN * faceDirection;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
  totalEmissiveRadiance += vColor.rgb * uPal[int(tSlot + 0.5)] * tGlow * (tSlot > 10.5 && tSlot < 11.5 ? 0.25 + 1.6 * uLed : 1.1);`,
      )
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectSpecular )\n // por dentro o metal reflete a cabine: quase neutro, só um resto da cor do céu\n { vec3 e = radiance * tSky(); radiance = mix(vec3(dot(e, vec3(0.3, 0.59, 0.11))) * vec3(1.02, 1.0, 0.97), e, 0.18) * (1.0 + 0.5 * metalnessFactor); } iblIrradiance *= 0.0;\n#endif')
      .replace(
        '#include <aomap_fragment>',
        /* glsl */ `
{
  float ao = smoothstep(0.0, 0.8, vAO);
  // canto fechado: pouca luz, e a que chega vem rebatida e quente
  reflectedLight.indirectDiffuse *= mix(vec3(0.42, 0.37, 0.32), vec3(1.75, 1.64, 1.5), ao);
  reflectedLight.indirectSpecular *= mix(0.12, 1.0, ao);
  reflectedLight.directDiffuse *= smoothstep(0.02, 0.35, vAO);
  // fio de luz do painel lava o que está perto dele
  float d = abs(vGP.y - 1.98);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * uPal[11] * uLed * 0.3 * exp(-d * 5.0) * smoothstep(3.6, 5.2, vGP.z);
  // luz fraca dos mostradores no aro (peça de origem própria, z perto de zero) e no console
  float gl = vGP.z < 1.0 ? 1.5 : 0.8 * exp(-1.5 * length(vGP - vec3(0.35, 2.2, 5.05)));
  reflectedLight.indirectDiffuse += (diffuseColor.rgb + 0.05) * vec3(1.0, 0.8, 0.58) * uLed * gl * 0.2;
}`,
      );
  };
  mat.customProgramCacheKey = () => 'trim-' + (hi ? 'hi' : 'lo');
  return {
    mat,
    pal,
    led,
    lay(slot, layer) {
      const v = ov[SLOTS.indexOf(slot)];
      if (!layer) v.set(-1, 0, 0, 0);
      else v.set(LAYERS.indexOf(layer), DEF[layer][2], DEF[layer][3], 0);
    },
    fin(slot, kind, flip, k = 0) {
      const i = SLOTS.indexOf(slot);
      const f = kind === 'natural' ? null : IN_FIN[kind];
      fx[i].set(f ? 1 : 0, f?.[0] ?? 0, f?.[1] ?? 0, flip ? k : 0);
      if (flip) fl[i].set(flip);
    },
    dispose: () => mat.dispose(),
  };
}

/* ------------------------------ oclusão ------------------------------ */
const DIRS: THREE.Vector3[] = [];
for (let i = 0; i < 18; i++) {
  const z = Math.sqrt(1 - (i + 0.5) / 18);
  const a = i * 2.39996;
  const r = Math.sqrt(1 - z * z);
  DIRS.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, z));
}
/** quanto de céu/ar cada vértice enxerga (0..1), gravado no atributo aO. `solid` = o que faz sombra, `on` = quem recebe */
export function bakeAO(root: THREE.Object3D, on: THREE.Mesh[], solid: THREE.Mesh[], cell = 0.04): void {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const box = new THREE.Box3();
  const m = new THREE.Matrix4();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (const q of on) {
    q.geometry.computeBoundingBox();
    box.union(q.geometry.boundingBox!.clone().applyMatrix4(m.multiplyMatrices(inv, q.matrixWorld)));
  }
  box.expandByScalar(0.25);
  const n = [0, 1, 2].map((k) => Math.ceil((box.max.getComponent(k) - box.min.getComponent(k)) / cell));
  const occ = new Uint8Array(n[0] * n[1] * n[2]);
  const at = (x: number, y: number, z: number): number => {
    const i = Math.floor((x - box.min.x) / cell);
    const j = Math.floor((y - box.min.y) / cell);
    const k = Math.floor((z - box.min.z) / cell);
    return i < 0 || j < 0 || k < 0 || i >= n[0] || j >= n[1] || k >= n[2] ? -1 : (k * n[1] + j) * n[0] + i;
  };
  for (const q of new Set([...on, ...solid])) {
    m.multiplyMatrices(inv, q.matrixWorld);
    const p = q.geometry.attributes.position;
    const ix = q.geometry.index!.array;
    for (let t = 0; t < ix.length; t += 3) {
      a.fromBufferAttribute(p, ix[t]).applyMatrix4(m);
      b.fromBufferAttribute(p, ix[t + 1]).applyMatrix4(m);
      c.fromBufferAttribute(p, ix[t + 2]).applyMatrix4(m);
      const L = Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c));
      const s = Math.max(1, Math.ceil(L / (cell * 0.9)));
      for (let i = 0; i <= s; i++)
        for (let j = 0; j <= s - i; j++) {
          const u = i / s;
          const v = j / s;
          const w = 1 - u - v;
          const k = at(a.x * w + b.x * u + c.x * v, a.y * w + b.y * u + c.y * v, a.z * w + b.z * u + c.z * v);
          if (k >= 0) occ[k] = 1;
        }
    }
  }
  const T = new THREE.Vector3();
  const U = new THREE.Vector3();
  const N = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  const ST = [0.02, 0.06, 0.11, 0.18, 0.28, 0.42, 0.62, 0.9];
  for (const q of on) {
    m.multiplyMatrices(inv, q.matrixWorld);
    nm.getNormalMatrix(m);
    const p = q.geometry.attributes.position;
    const no = q.geometry.attributes.normal;
    const out = new Uint8Array(p.count);
    for (let i = 0; i < p.count; i++) {
      a.fromBufferAttribute(p, i).applyMatrix4(m);
      N.fromBufferAttribute(no, i).applyMatrix3(nm).normalize();
      U.set(Math.abs(N.y) > 0.9 ? 1 : 0, Math.abs(N.y) > 0.9 ? 0 : 1, 0);
      T.crossVectors(U, N).normalize();
      U.crossVectors(N, T);
      a.addScaledVector(N, cell * 1.3);
      let open = 0;
      for (const d of DIRS) {
        const x = T.x * d.x + U.x * d.y + N.x * d.z;
        const y = T.y * d.x + U.y * d.y + N.y * d.z;
        const z = T.z * d.x + U.z * d.y + N.z * d.z;
        let v = 1;
        for (const s of ST) {
          const k = at(a.x + x * s, a.y + y * s, a.z + z * s);
          if (k < 0) break;
          if (occ[k]) {
            v = Math.min(0.75, s * 0.95);
            break;
          }
        }
        open += v;
      }
      out[i] = Math.min(255, (open / DIRS.length) * 1.25 * 255);
    }
    q.geometry.setAttribute('aO', new THREE.BufferAttribute(out, 1, true));
  }
}
