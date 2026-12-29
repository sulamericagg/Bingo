/* ============================================================
 *  GFX — ÁGUA COMPARTILHADA (generalização da água da Jangada, que o dono
 *  aprovou; src/games/jangada/ocean.ts continua intacto).
 *
 *   Water.ocean(q, sky)                 oceano sem fim (malha polar que segue a câmera)
 *   Water.lake(q, sky, { radius })      lago/piscina (disco, ondinhas, espuma na margem)
 *   Water.river(q, sky, caminho, larg.) rio (fita que segue o caminho, corrente e espuma nas margens)
 *   fluidMaterial(q, sky, { look })     o MESMO shader para uma malha do jogo (enchente, tsunami,
 *                                       lama, gosma, lava...) com espuma/fade pela cor do vértice
 *
 *  O que tem (por nível): ondas de Gerstner (3–8, as mesmas na CPU em `heightAt`
 *  para coisas boiarem), 1–4 normal maps rolando, Fresnel de Schlick refletindo
 *  o céu de verdade (tabela de atmosfera + sol + nuvens), brilho do sol, cor por
 *  profundidade e ESPUMA NA BORDA por mapa de profundidade assado
 *  (`setDepth`), espuma nas cristas, esteiras, e a vista de baixo d'água.
 * ============================================================ */
import * as THREE from 'three';
import { cloudNoise2D, rng } from './noise';
import { gfxTime, LAVA_GLSL, lavaUniforms } from './pbr';
import type { GfxQ } from './quality';
import { SKY_LUT_GLSL, type Sky } from './sky';

/** dir (rad), comprimento (m), altura (m), "pontuda" (Q) — as ondas da Jangada */
const WAVES: [number, number, number, number][] = [
  [0.35, 27, 0.24, 0.42],
  [1.45, 15.5, 0.14, 0.5],
  [-0.75, 9.3, 0.08, 0.55],
  [2.4, 5.7, 0.045, 0.6],
  [0.95, 3.6, 0.026, 0.55],
  [-1.9, 2.5, 0.016, 0.5],
  [2.95, 1.75, 0.0095, 0.45],
  [-0.25, 1.25, 0.006, 0.4],
];
const WK = WAVES.map(([d, L, A, Q]) => {
  const k = (Math.PI * 2) / L;
  return { dx: Math.cos(d), dz: Math.sin(d), k, A, Q, L, w: Math.sqrt(9.8 * k) * 0.85 };
});

/* ---- a onda em CPU: a MESMA soma do vertex shader (empuxo, flutuação, rede) ---- */
/** ondas usadas pela física: as 3 maiores, que todo nível desenha → mesma altura em qualquer aparelho */
export const PHYS_WAVES = 3;
export interface WaveParams {
  /** relógio da água (`water.time`; no online, o relógio compartilhado da sala) */
  time: number;
  amplitude?: number;
  /** deslocamento do padrão (`water.offset`) e nível de repouso (`water.mesh.position.y`) */
  offsetX?: number;
  offsetZ?: number;
  level?: number;
  /** quantas ondas somar (padrão PHYS_WAVES) */
  waves?: number;
  /** água mansa: [x, z, raio calmo, raio onde as ondas voltam] (`water.setCalm`) */
  calm?: [number, number, number, number] | null;
  /** só no modo exato (igual ao que ESTA tela desenha): posição da câmera e nº de ondas do shader */
  camX?: number;
  camZ?: number;
  shaderWaves?: number;
}
export interface WaveSample {
  /** altura da superfície no ponto do mundo pedido */
  y: number;
  /** normal da superfície */
  nx: number;
  ny: number;
  nz: number;
  /** velocidade da água na superfície (m/s): empurra e balança o que boia */
  vx: number;
  vy: number;
  vz: number;
  /** >0,3 crista quebrando (mesmo termo da espuma do shader) */
  foam: number;
}
const _ws = { dx: 0, dy: 0, dz: 0, nx: 0, ny: 1, nz: 0, vx: 0, vy: 0, vz: 0, j: 0 };
function waveSum(rx: number, rz: number, p: WaveParams): void {
  const amp = p.amplitude ?? 1;
  const n = Math.min(WK.length, p.waves ?? PHYS_WAVES);
  const qn = p.shaderWaves ?? 8;
  const px = rx + (p.offsetX ?? 0);
  const pz = rz + (p.offsetZ ?? 0);
  let calm = 1;
  if (p.calm && p.calm[3] > 0) {
    const t = Math.min(1, Math.max(0, (Math.hypot(rx - p.calm[0], rz - p.calm[1]) - p.calm[2]) / (p.calm[3] - p.calm[2])));
    calm = t * t * (3 - 2 * t) * 0.9 + 0.1;
  }
  const dist = p.camX === undefined ? 0 : Math.hypot(rx - p.camX, rz - (p.camZ ?? 0));
  let dx = 0, dy = 0, dz = 0, nx = 0, ny = 1, nz = 0, vx = 0, vy = 0, vz = 0, j = 0;
  for (let i = 0; i < n; i++) {
    const v = WK[i];
    let fade = calm;
    if (dist > v.L * 6) {
      const t = Math.min(1, (dist - v.L * 6) / (v.L * 10));
      fade *= 1 - t * t * (3 - 2 * t);
    }
    const A = v.A * amp * fade;
    const Q = Math.min(v.Q, 0.9 / (v.k * Math.max(A, 1e-4) * qn));
    const th = v.k * (v.dx * px + v.dz * pz) - v.w * p.time;
    const c = Math.cos(th);
    const sn = Math.sin(th);
    dx += Q * A * v.dx * c;
    dz += Q * A * v.dz * c;
    dy += A * sn;
    nx -= v.dx * v.k * A * c;
    nz -= v.dz * v.k * A * c;
    ny -= Q * v.k * A * sn;
    vx += Q * A * v.dx * v.w * sn;
    vz += Q * A * v.dz * v.w * sn;
    vy -= A * v.w * c;
    j += Q * v.k * A * sn;
  }
  _ws.dx = dx; _ws.dy = dy; _ws.dz = dz; _ws.nx = nx; _ws.ny = ny; _ws.nz = nz; _ws.vx = vx; _ws.vy = vy; _ws.vz = vz; _ws.j = j;
}
/**
 * Superfície da água no ponto (x, z) do MUNDO: a mesma soma de ondas de Gerstner do shader, já desfeito
 * o deslocamento horizontal (3 passos de ponto fixo; erro < 1 cm). Função pura: serve sem instância
 * (servidor, outro jogador), desde que todos usem o mesmo `time`.
 */
export function waveSample(x: number, z: number, p: WaveParams, out: WaveSample = { y: 0, nx: 0, ny: 1, nz: 0, vx: 0, vy: 0, vz: 0, foam: 0 }): WaveSample {
  let rx = x;
  let rz = z;
  for (let i = 0; i < 3; i++) {
    waveSum(rx, rz, p);
    rx = x - _ws.dx;
    rz = z - _ws.dz;
  }
  waveSum(rx, rz, p);
  const l = Math.hypot(_ws.nx, _ws.ny, _ws.nz) || 1;
  out.y = (p.level ?? 0) + _ws.dy;
  out.nx = _ws.nx / l;
  out.ny = _ws.ny / l;
  out.nz = _ws.nz / l;
  out.vx = _ws.vx;
  out.vy = _ws.vy;
  out.vz = _ws.vz;
  out.foam = _ws.j;
  return out;
}

/* ---- normal map do mar (RGB) + ruído de espuma (A), periódicos ---- */
const nrmCache = new Map<number, THREE.DataTexture>();
export function waterNormalTex(N: number): THREE.DataTexture {
  const got = nrmCache.get(N);
  if (got) return got;
  const r = rng(77);
  const comps: { kx: number; ky: number; a: number; ph: number }[] = [];
  for (let i = 0; i < 46; i++) {
    let kx = 0;
    let ky = 0;
    while (kx === 0 && ky === 0) {
      kx = Math.round((r() * 2 - 1) * 14);
      ky = Math.round((r() * 2 - 1) * 14);
    }
    comps.push({ kx, ky, a: 1 / Math.pow(Math.hypot(kx, ky), 1.55), ph: r() * Math.PI * 2 });
  }
  // espuma: ruído de valor periódico em 3 oitavas
  const foam = new Float32Array(N * N);
  [8, 16, 32].forEach((c, oi) => {
    const lat = new Float32Array(c * c).map(() => r());
    const wt = [0.55, 0.3, 0.15][oi];
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * c;
        const fy = (y / N) * c;
        const ix = Math.floor(fx);
        const iy = Math.floor(fy);
        let tx = fx - ix;
        let ty = fy - iy;
        tx = tx * tx * (3 - 2 * tx);
        ty = ty * ty * (3 - 2 * ty);
        const g = (i: number, j: number) => lat[((j + c) % c) * c + ((i + c) % c)];
        foam[y * N + x] += ((g(ix, iy) * (1 - tx) + g(ix + 1, iy) * tx) * (1 - ty) + (g(ix, iy + 1) * (1 - tx) + g(ix + 1, iy + 1) * tx) * ty) * wt;
      }
  });
  const d = new Uint8Array(N * N * 4);
  const TAU = Math.PI * 2;
  let maxG = 0;
  const gx = new Float32Array(N * N);
  const gy = new Float32Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let dx = 0;
      let dy = 0;
      for (const c of comps) {
        const co = Math.cos(TAU * (c.kx * (x / N) + c.ky * (y / N)) + c.ph) * c.a;
        dx += co * c.kx;
        dy += co * c.ky;
      }
      gx[y * N + x] = dx;
      gy[y * N + x] = dy;
      maxG = Math.max(maxG, Math.abs(dx), Math.abs(dy));
    }
  for (let i = 0; i < N * N; i++) {
    const nx = -gx[i] / maxG;
    const ny = -gy[i] / maxG;
    const l = Math.hypot(nx, ny, 1.2);
    d[i * 4] = Math.round(((nx / l) * 0.5 + 0.5) * 255);
    d[i * 4 + 1] = Math.round(((ny / l) * 0.5 + 0.5) * 255);
    d[i * 4 + 2] = Math.round(((1.2 / l) * 0.5 + 0.5) * 255);
    d[i * 4 + 3] = Math.round(Math.min(1, Math.max(0, (foam[i] - 0.5) * 1.8 + 0.5)) * 255);
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 2;
  t.needsUpdate = true;
  nrmCache.set(N, t);
  return t;
}

/* ------------------------------ aparência dos fluidos ------------------------------ */
export interface FluidLook {
  deep: THREE.ColorRepresentation;
  shallow: THREE.ColorRepresentation;
  /** opacidade base (1 = opaco) */
  opacity: number;
  /** brilho próprio (gosma, gelatina) */
  emissive: number;
  /** força do brilho do sol */
  spec: number;
  /** velocidade do rolar das normais */
  flow: number;
  /** 0 = água (reflete o céu), 1 = fosco (lama, neve, chocolate), 2 = lava */
  kind: 0 | 1 | 2;
}
export const FLUIDS: Record<string, FluidLook> = {
  water: { deep: '#0b4c84', shallow: '#18b6c6', opacity: 0.74, emissive: 0, spec: 1, flow: 1, kind: 0 },
  sea: { deep: '#0a4f88', shallow: '#13bccb', opacity: 0.8, emissive: 0, spec: 1, flow: 1, kind: 0 },
  flood: { deep: '#3a4a3a', shallow: '#7a8a62', opacity: 0.86, emissive: 0, spec: 0.8, flow: 1.3, kind: 0 },
  jelly: { deep: '#c82a8a', shallow: '#ff8ad0', opacity: 0.82, emissive: 0.12, spec: 1.2, flow: 0.6, kind: 0 },
  goo: { deep: '#2a8a2a', shallow: '#9af04a', opacity: 0.92, emissive: 0.25, spec: 0.9, flow: 0.5, kind: 0 },
  bubble: { deep: '#a8d8f8', shallow: '#ffffff', opacity: 0.9, emissive: 0.15, spec: 0.8, flow: 0.4, kind: 1 },
  choco: { deep: '#3a1808', shallow: '#8a4e26', opacity: 1, emissive: 0.04, spec: 2.2, flow: 0.35, kind: 1 },
  snow: { deep: '#c8d8f0', shallow: '#ffffff', opacity: 1, emissive: 0.05, spec: 0.2, flow: 0, kind: 1 },
  mud: { deep: '#4a2e16', shallow: '#8a6440', opacity: 1, emissive: 0, spec: 0.3, flow: 0.3, kind: 1 },
  lava: { deep: '#3a0a04', shallow: '#ff7a1a', opacity: 1, emissive: 0.9, spec: 0, flow: 0.25, kind: 2 },
};

/**
 * As ondas em GLSL (a mesma soma de `waveSample`). Para outro shader acompanhar o mar (casco, espuma, boia):
 * defina `NW` e passe os uniforms uTime/uAmp/uOff/uCalm/uW/uW2 de `water.material.uniforms`.
 *   vec3 d = gfxWaves(restXZ, distDaCamera, normal, espuma);   // some `d` à posição de repouso
 */
export const WATER_WAVES_GLSL = /* glsl */ `
uniform float uTime; uniform float uAmp; uniform vec2 uOff; uniform vec4 uCalm;
#if NW > 0
uniform vec4 uW[NW]; uniform vec4 uW2[NW];
vec3 gfxWaves(vec2 xz, float dist, out vec3 n, out float j){
  vec2 p = xz + uOff;
  float calm = uCalm.w > 0.0 ? smoothstep(uCalm.z, uCalm.w, length(xz - uCalm.xy)) * 0.9 + 0.1 : 1.0;
  vec3 d = vec3(0.0); n = vec3(0.0, 1.0, 0.0); j = 0.0;
  for (int i = 0; i < NW; i++) {
    vec4 a = uW[i]; vec4 b = uW2[i];
    float fade = (1.0 - smoothstep(b.z * 6.0, b.z * 16.0, dist)) * calm;
    float A = b.x * uAmp * fade; float k = a.z;
    float Q = min(b.y, 0.9 / (k * max(A, 1e-4) * float(NW)));
    float th = k * dot(a.xy, p) - a.w * uTime;
    float c = cos(th); float s = sin(th);
    d.x += Q * A * a.x * c; d.z += Q * A * a.y * c; d.y += A * s;
    n.x -= a.x * k * A * c; n.z -= a.y * k * A * c; n.y -= Q * k * A * s;
    j += Q * k * A * s;
  }
  return d;
}
#endif
`;

/**
 * Máscaras de volume seco, iguais no vértice e no fragmento:
 *   casco analítico (superelipse afilada) e convés em grade (campo de distância numa textura pequena).
 * `gfxHullD`/`gfxDeckD` devolvem a distância em metros até a borda da planta (< 0 = dentro).
 */
const WATER_MASK_GLSL = /* glsl */ `
#if HULLS > 0
uniform int uHullN; uniform mat4 uHullM[HULLS]; uniform vec4 uHullE[HULLS]; uniform vec4 uHullT[HULLS];
float gfxHullD(int i, vec3 hq){
  vec4 he = uHullE[i];
  vec2 ha = abs(hq.xz) / he.xz;
  float htz = hq.z / he.z;
  ha.x /= max(0.06, 1.0 - (htz > 0.0 ? uHullT[i].x : uHullT[i].y) * smoothstep(0.25, 1.0, abs(htz)));
  float hr = pow(pow(ha.x, he.w) + pow(ha.y, he.w), 1.0 / he.w);
  return (hr - 1.0) * min(he.x, he.z);
}
#endif
#if DECKS > 0
uniform int uDeckN; uniform mat4 uDeckM[DECKS]; uniform vec4 uDeckR[DECKS]; uniform vec4 uDeckY[DECKS]; uniform vec2 uDeckS[DECKS];
uniform sampler2D uDeck0;
#if DECKS > 1
uniform sampler2D uDeck1;
#endif
float gfxDeckD(int i, vec2 lxz){
  vec2 uv = (lxz - uDeckR[i].xy) * uDeckR[i].zw;
  if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) return 99.0;
  #if DECKS > 1
  float s = i == 0 ? texture2D(uDeck0, uv).r : texture2D(uDeck1, uv).r;
  #else
  float s = texture2D(uDeck0, uv).r;
  #endif
  return (s * 2.0 - 1.0) * uDeckS[i].x;
}
#endif
`;
/**
 * Leitura da lâmina d'água que escoa (`ShallowWater`, shallow.ts) em QUALQUER shader: grama que some debaixo
 * d'água, chão que escurece molhado. Passe os uniforms de `shallow.uniforms` (uShA, uShB, uShRect, uShY).
 *   gfxShallow(xz) → x = profundidade (m, < 0 = seco), y = molhado 0..1 (fica um tempo depois que a água sai)
 */
export const SHALLOW_GLSL = /* glsl */ `
uniform sampler2D uShA; uniform sampler2D uShB; uniform vec4 uShRect; uniform vec4 uShY;
vec2 gfxShallow(vec2 xz){
  vec2 uv = (xz - uShRect.xy) * uShRect.zw;
  if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) return vec2(-1.0, 0.0);
  vec4 a = texture2D(uShA, uv); vec4 b = texture2D(uShB, uv);
  return vec2(((a.r - b.r) * 65280.0 + (a.g - b.g) * 255.0) / 65535.0 * uShY.y, b.b);
}
`;
/**
 * Espraiamento na praia: o nível d'água sobe e desce na beira, com fase diferente ao longo da praia.
 * `gfxSwash(xz, t)` = quanto o nível subiu (0..uSwash.x m). A areia usa a mesma conta (`beachWet`).
 */
export const SWASH_GLSL = /* glsl */ `
uniform vec3 uSwash;
float gfxSwashPh(vec2 xz, float t){ return t * uSwash.y + sin(xz.x * 0.045 + xz.y * 0.031) * 2.4 + sin(xz.x * 0.021 - xz.y * 0.037) * 1.9; }
float gfxSwash(vec2 xz, float t){ return uSwash.x * (0.5 - 0.5 * cos(gfxSwashPh(xz, t))); }
`;
const WATER_VS = /* glsl */ `
${WATER_WAVES_GLSL}
${WATER_MASK_GLSL}
#if DEPTHMAP == 1
${SWASH_GLSL}
uniform sampler2D uDepth; uniform vec4 uDepthRect; uniform float uDepthMax; uniform float uDepthAdd; uniform float uDepthLand;
#endif
varying float vRise;
#if SHALLOW == 1
${SHALLOW_GLSL}
uniform vec2 uShTexel;
varying vec2 vShUv;
float gfxShEta(vec2 uv){ vec4 a = texture2D(uShA, uv); return uShY.x + (a.r * 65280.0 + a.g * 255.0) / 65535.0 * uShY.y; }
#endif
#if FLOW == 1
attribute vec3 aFlow;
varying vec3 vFlow;
#endif
#if VCOL == 1
varying vec3 vC;
#endif
varying vec3 vW; varying vec3 vN; varying float vFoam; varying float vH;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec3 n = normalize(mat3(modelMatrix) * normal);
  float j = 0.0; float hh = 0.0;
  // beira: no raso a onda morre (a linha d'água fica lisa em vez de serrilhar e piscar na areia)
  float dep0 = 1e3; float shK = 1.0;
  #if DEPTHMAP == 1
  {
    vec2 du = (wp.xz - uDepthRect.xy) * uDepthRect.zw;
    if (du.x > 0.0 && du.x < 1.0 && du.y > 0.0 && du.y < 1.0) {
      dep0 = texture2D(uDepth, du).r * (uDepthMax + uDepthLand) - uDepthLand + uDepthAdd;
      shK = 0.06 + 0.94 * smoothstep(0.0, 2.2, dep0);
    }
  }
  #endif
  #if NW > 0
  float dist = length(wp.xz - cameraPosition.xz);
  vec3 d = gfxWaves(wp.xz, dist, n, j);
  float far = smoothstep(300.0, 560.0, dist);
  d *= shK;
  wp.xyz += d * (1.0 - far);
  n = normalize(mix(vec3(0.0, 1.0, 0.0), n, shK * (1.0 - far))); j *= (1.0 - far) * shK; hh = d.y;
  #endif
  // praia: perto da beira o nível sobe e desce devagar (a onda sobe na areia, molha e volta)
  vRise = 0.0;
  #if DEPTHMAP == 1
  if (uSwash.x > 0.0 && dep0 < 100.0) {
    vRise = gfxSwash(wp.xz, uTime) * (1.0 - smoothstep(uSwash.x * 2.0, uSwash.x * 16.0, dep0));
    wp.y += vRise;
  }
  #endif
  // casco pesa na água: perto dele a superfície desce até a linha de afundar (não lava o convés nem entra pela borda)
  float press = 0.0;
  #if HULLS > 0
  for (int i = 0; i < HULLS; i++) {
    if (i >= uHullN) break;
    if (uHullT[i].z > 900.0) continue;
    vec3 hq = (uHullM[i] * vec4(wp.xyz, 1.0)).xyz;
    float over = hq.y - uHullT[i].z;
    if (over <= 0.0) continue;
    float w = 1.0 - smoothstep(0.3, 0.3 + uHullT[i].w, gfxHullD(i, hq));
    wp.y -= over * w; press = max(press, w * min(1.0, over * 3.0));
  }
  #endif
  #if DECKS > 0
  for (int i = 0; i < DECKS; i++) {
    if (i >= uDeckN) break;
    if (uDeckY[i].z > 900.0) continue;
    vec3 dq = (uDeckM[i] * vec4(wp.xyz, 1.0)).xyz;
    float over = dq.y - uDeckY[i].z;
    if (over <= 0.0) continue;
    float w = 1.0 - smoothstep(0.3, 0.3 + uDeckY[i].w, gfxDeckD(i, dq.xz));
    wp.y -= over * w; press = max(press, w * min(1.0, over * 3.0));
  }
  #endif
  if (press > 0.0) { n = normalize(mix(n, vec3(0.0, 1.0, 0.0), press * 0.85)); j *= 1.0 - press; hh -= hh * press; }
  #if FLOW == 1
  vFlow = aFlow;
  #endif
  #if VCOL == 1
  vC = color;
  #endif
  #if SHALLOW == 1
  // lâmina que escoa: a altura vem da simulação (nível d'água já estendido para dentro do barranco, então a
  // margem é o encontro do plano d'água com o chão de verdade — nunca o quadrado da célula)
  vShUv = (wp.xz - uShRect.xy) * uShRect.zw;
  wp.y = gfxShEta(vShUv);
  float eL = gfxShEta(vShUv - vec2(uShTexel.x, 0.0)); float eR = gfxShEta(vShUv + vec2(uShTexel.x, 0.0));
  float eD = gfxShEta(vShUv - vec2(0.0, uShTexel.y)); float eU = gfxShEta(vShUv + vec2(0.0, uShTexel.y));
  n = normalize(vec3(eL - eR, 2.0 / (uShRect.z / uShTexel.x), eD - eU));
  #endif
  vW = wp.xyz; vN = n; vFoam = j; vH = hh;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const WATER_FS = /* glsl */ `
${SKY_LUT_GLSL}
${LAVA_GLSL}
uniform float uTime; uniform float uAmp; uniform vec2 uOff;
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmbCol; uniform vec3 uSunGlow; uniform vec3 uTrueSun;
uniform vec3 uDeep; uniform vec3 uShallow; uniform float uOpacity; uniform float uEmis; uniform float uSpec; uniform float uFlowK; uniform float uKind;
uniform vec3 uFog; uniform float uFogD; uniform float uStorm; uniform float uCover; uniform vec2 uWindOff;
uniform sampler2D uNrm; uniform sampler2D uCloud; uniform sampler2D uDepth; uniform vec4 uDepthRect; uniform float uDepthMax; uniform float uDepthAdd; uniform float uDepthLand; uniform float uShore;
uniform vec4 uWake[8]; uniform vec4 uRing[8]; uniform float uSilt; uniform vec3 uSiltCol; uniform vec3 uDrift;
#if SHALLOW == 1
${SHALLOW_GLSL}
varying vec2 vShUv;
#endif
${WATER_MASK_GLSL}
varying vec3 vW; varying vec3 vN; varying float vFoam; varying float vH; varying float vRise;
#if FLOW == 1
varying vec3 vFlow;
#endif
#if VCOL == 1
varying vec3 vC;
#endif
vec3 skyRefl(vec3 d){
  vec3 c = skyLut(d);
  float sd = max(dot(d, uTrueSun), 0.0);
  c += uSunGlow * (pow(sd, 120.0) * 0.22 + pow(sd, 14.0) * 0.035);
  #if DETAIL >= 1
  // nuvens refletidas (mesma camada 2D do céu barato)
  float y = max(d.y, 0.0);
  vec2 cu = d.xz / (y + 0.07) * 0.085 + uWindOff;
  float cn = texture2D(uCloud, cu).r;
  float th = mix(0.78, 0.12, uCover);
  float cc = smoothstep(th, th + 0.26, cn) * smoothstep(0.004, 0.09, y);
  c = mix(c, uAmbCol * 0.55 + uSunCol * 0.42, cc * 0.5 * (1.0 - exp(-y * 7.0) * 0.85));
  #endif
  return c;
}
void main(){
  // máscara de casco: dentro do vão do barco não existe mar (teste no PONTO da água, não na tela:
  // vale de cima, de dentro do porão e pela escotilha); logo fora da borda, espuma colada no casco
  float hullEdge = 0.0;
  #if HULLS > 0
  for (int i = 0; i < HULLS; i++) {
    if (i >= uHullN) break;
    vec3 hq = (uHullM[i] * vec4(vW, 1.0)).xyz;
    float hd = gfxHullD(i, hq);
    if (hd < 0.0 && abs(hq.y) < uHullE[i].y) discard;
    hullEdge = max(hullEdge, (1.0 - smoothstep(0.0, 0.45, hd)) * step(abs(hq.y), uHullE[i].y + 0.4));
  }
  #endif
  #if DECKS > 0
  for (int i = 0; i < DECKS; i++) {
    if (i >= uDeckN) break;
    vec3 dq = (uDeckM[i] * vec4(vW, 1.0)).xyz;
    float dd = gfxDeckD(i, dq.xz);
    if (dd < 0.0 && dq.y > uDeckY[i].x && dq.y < uDeckY[i].y) discard;
    hullEdge = max(hullEdge, (1.0 - smoothstep(0.0, 0.4, dd)) * step(uDeckY[i].x - 0.4, dq.y) * step(dq.y, uDeckY[i].y + 0.4) * uDeckS[i].y);
  }
  #endif
  vec3 toCam = cameraPosition - vW;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  vec3 Ng = normalize(vN);
  vec2 p = vW.xz + uOff;
  float t = uTime * uFlowK;
  float dk = 1.0 - smoothstep(30.0, 260.0, dist);
  float farK = smoothstep(35.0, 170.0, dist);
  const mat2 ROT = mat2(0.8, 0.6, -0.6, 0.8);
  #if SHALLOW == 1
  vec4 shA = texture2D(uShA, vShUv); vec4 shB = texture2D(uShB, vShUv);
  float shD = ((shA.r - shB.r) * 65280.0 + (shA.g - shB.g) * 255.0) / 65535.0 * uShY.y;
  vec2 shV = (shA.ba * 2.0 - 1.0) * uShY.w;
  float shSp = length(shV);
  #endif
  #if FLOW == 1 || SHALLOW == 1
  // rio: as normais correm no sentido da corrente (duas fases para não "esticar")
  #if SHALLOW == 1
  vec2 fl = shV * 0.4; p += t * vec2(0.05, 0.03);
  #else
  vec2 fl = vFlow.xy;
  #endif
  float ph = fract(t * 0.25);
  vec4 t1 = texture2D(uNrm, p * 0.11 - fl * ph * 1.6);
  vec4 tb = texture2D(uNrm, p * 0.11 + 0.37 - fl * fract(ph + 0.5) * 1.6);
  t1 = mix(t1, tb, abs(ph * 2.0 - 1.0));
  vec4 t2 = texture2D(uNrm, p * 0.33 - fl * t * 0.35);
  vec3 n1 = t1.xyz * 2.0 - 1.0; vec3 n2 = t2.xyz * 2.0 - 1.0;
  vec2 nd = n1.xy * 0.55 + n2.xy * 0.45;
  #else
  vec4 t1 = texture2D(uNrm, p * 0.085 + t * vec2(0.028, 0.017));
  #if DETAIL >= 1
  // longe: a mesma textura 4,6x maior e girada no lugar do detalhe (o ladrilho de 12 m deixa de
  // aparecer em xadrez no horizonte); de perto, o detalhe fino
  vec4 tf = texture2D(uNrm, ROT * p * 0.0185 + t * vec2(0.011, -0.007));
  t1 = mix(t1, tf, farK);
  #endif
  vec3 n1 = t1.xyz * 2.0 - 1.0;
  #if DETAIL >= 1
  vec4 t2 = texture2D(uNrm, ROT * p * 0.29 + t * vec2(-0.043, 0.034));
  vec3 n2 = t2.xyz * 2.0 - 1.0;
  vec2 nd = n1.xy * 0.5 + n2.xy * 0.5;
  #else
  vec4 t2 = t1;
  vec2 nd = n1.xy;
  #endif
  #if DETAIL >= 2
  vec3 n3 = texture2D(uNrm, p * 0.012 - t * vec2(0.004, 0.006)).xyz * 2.0 - 1.0;
  vec3 n4 = texture2D(uNrm, p * 0.93 + t * vec2(0.07, -0.055)).xyz * 2.0 - 1.0;
  nd = nd * (0.75 + n3.z * 0.4) + n3.xy * 0.3 + n4.xy * 0.45 * dk;
  #endif
  #endif
  float ns = (0.07 + 0.39 * dk) * (1.0 + uStorm * 0.7) * uRough;
  #if SHALLOW == 1
  // poça parada é espelho; correnteza enruga
  ns *= 0.22 + 0.78 * smoothstep(0.05, 1.6, shSp);
  #endif
  // base tangente simples em volta da normal geométrica (funciona em ondas inclinadas e paredes d'água)
  vec3 T1 = normalize(cross(Ng, vec3(0.0, 0.0, 1.0) + Ng.yzx * 0.001));
  vec3 T2 = cross(Ng, T1);
  vec3 N = normalize(Ng + (T1 * nd.x + T2 * nd.y) * ns);
  vec3 L = normalize(uSunDir);
  float fn = t1.a * 0.6 + t2.a * 0.4;
  float foamV = 0.0; float fadeV = 0.0;
  #if SHALLOW == 1
  // margem: onde o plano d'água encontra o chão (com um grão de ruído para não sair régua)
  float shE = shD + (fn - 0.5) * 0.004;
  if (shE < 0.002) discard;
  fadeV = 1.0 - smoothstep(0.002, 0.03, shE);
  // espuma só na correnteza funda o bastante para ter volume; filme fino é só chão molhado
  foamV = (shB.a * 0.5 + smoothstep(1.6, 3.6, shSp) * 0.3) * smoothstep(0.02, 0.08, shD);
  #endif
  #if VCOL == 1
  foamV = clamp(vC.r, 0.0, 1.0); fadeV = clamp(vC.g, 0.0, 1.0);
  #endif
  // ---------- lava ----------
  if (uKind > 1.5) {
    float crust;
    // longe da frente (vermelho do vértice = 0) a lava já fez crosta: placas escuras com rachas em brasa
    gLavaCool = fadeV * 0.9 + 0.5 * (1.0 - smoothstep(0.0, 0.4, foamV));
    // a altura entra enviesada nas duas coordenadas: parede e barriga da frente não esticam a textura
    vec4 lv = lavaColor(vW.xz + vW.y * vec2(0.72, 0.55), crust);
    // vermelho do vértice = calor extra (frente do rio de lava): a crosta fica em brasa, sem virar poça amarela
    vec3 col = lv.rgb + vec3(0.85, 0.16, 0.015) * foamV * (0.25 + 0.5 * crust);
    // a crosta pega um pouco da luz do céu (não fica preto chapado)
    col += crust * (uAmbCol * 0.035 + uSunCol * 0.03 * max(dot(N, L), 0.0));
    float fd = dist * uFogD; float fog = 1.0 - exp(-fd * fd);
    col = mix(col, uFog, clamp(fog, 0.0, 1.0) * 0.7);
    gl_FragColor = vec4(col, 1.0 - fadeV);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }
  #if UNDER == 1
  if (!gl_FrontFacing) {
    // ---------- de baixo: janela de Snell ----------
    vec3 Nu = -N;
    float c = max(dot(Nu, V), 0.0);
    float win = smoothstep(0.6, 0.74, c);
    vec3 uw = uDeep * (uAmbCol * 0.5 + uSunCol * 0.2);
    vec3 sky = skyLut(vec3(0.0, 0.8, 0.6)) + vec3(0.1, 0.16, 0.18) * uAmbCol;
    float sunUp = pow(max(dot(-V, L), 0.0), 40.0);
    vec3 col = mix(uw * 1.25, sky + uSunCol * sunUp * 1.2, win);
    col += vec3(0.6, 0.9, 1.0) * uAmbCol * smoothstep(0.55, 0.62, c) * (1.0 - smoothstep(0.62, 0.75, c)) * 0.2;
    col = mix(col, uw, clamp(1.0 - exp(-dist * max(0.055, uFogD)), 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }
  #endif
  float ndv = max(dot(N, V), 0.0);
  float ndvG = max(dot(Ng, V), 0.05);
  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  vec3 light = uAmbCol * 0.62 + uSunCol * (0.2 + 0.42 * max(dot(N, L), 0.0));
  // profundidade: mapa assado (margens/ilhas) ou fundo fixo
  float dep = uDepthMax;
  // beira: a água some antes de encostar no chão (sem faixa de reflexo em cima da areia e sem briga de
  // profundidade piscando onde as duas superfícies se cruzam)
  float edgeK = 1.0;
  #if DEPTHMAP == 1
  vec2 du = (vW.xz - uDepthRect.xy) * uDepthRect.zw;
  if (du.x > 0.0 && du.x < 1.0 && du.y > 0.0 && du.y < 1.0) {
    float depS = texture2D(uDepth, du).r * (uDepthMax + uDepthLand) - uDepthLand + uDepthAdd + vRise;
    dep = max(depS, 0.0);
    edgeK = smoothstep(0.0, 0.07, depS + (fn - 0.5) * 0.03);
  }
  #endif
  #if SHALLOW == 1
  dep = max(shD, 0.0);
  #endif
  #if FLOW == 1
  // rio: a margem é rasa (vFlow.z = 0 no meio … 1 na margem)
  dep = min(dep, mix(uDepthMax, 0.0, smoothstep(0.55, 1.0, vFlow.z)));
  #endif
  vec3 col; float alpha;
  if (uKind > 0.5) {
    // ---------- fosco (lama, neve, chocolate, espuma) ----------
    vec3 body = mix(uDeep, uShallow, 0.45 + 0.35 * n1.z + nd.x * 0.25);
    col = body * light * 1.05 + vec3(1.0) * foamV * 0.4 * light;
    vec3 H = normalize(L + V);
    col += uSunCol * pow(max(dot(N, H), 0.0), 60.0) * min(uSpec, 1.0) * 0.5;
    if (uSpec > 1.5) {
      float F = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
      col = mix(col, skyRefl(R) * body * 2.2, F * 0.45);
      col += uSunCol * pow(max(dot(N, H), 0.0), 260.0) * uSpec;
    }
    alpha = clamp(uOpacity + foamV * 0.5, 0.0, 1.0);
  } else {
    // ---------- água ----------
    // Fresnel contido: no ângulo rasante o mar ainda mostra a cor da água (senão vira espelho do
    // horizonte branco e o mar inteiro fica leitoso); e o reflexo olha um pouco acima do horizonte
    float F = 0.02 + 0.66 * pow(1.0 - ndv, 5.0);
    F = mix(F, 0.6, uStorm * 0.15);
    R = normalize(vec3(R.x, max(R.y, 0.14), R.z));
    vec3 refl = skyRefl(R);
    float shal = exp(-dep * 0.16);
    vec3 body = mix(uDeep, uShallow * 1.08, shal * 0.85) * light;
    // espalhamento nas cristas contra o sol
    vec2 Lh = normalize(L.xz + 1e-4);
    float back = pow(max(dot(-V.xz / max(length(V.xz), 1e-3), Lh), 0.0), 3.0);
    float crestH = clamp(vH / (0.32 * uAmp + 0.01) * 0.5 + 0.5, 0.0, 1.0);
    body += uShallow * uSunCol * back * crestH * crestH * (0.4 + 0.6 * (1.0 - ndvG)) * 0.3;
    // água barrenta (depois da onda, enchente): lodo em suspensão, opaca fora do raso
    body = mix(body, uSiltCol * light * (0.8 + 0.4 * fn), uSilt);
    float path = dep / ndvG;
    float absorb = 1.0 - exp(-path * (0.42 + 1.6 * uSilt));
    absorb = mix(absorb, 1.0, smoothstep(5.0, 12.0, dep));
    absorb = max(absorb, uOpacity * smoothstep(0.0, 0.6, dep));
    // sol: brilho físico pelo meio-vetor
    vec3 H = normalize(L + V);
    float ndh = max(dot(N, H), 0.0);
    float Fs = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
    // brilho do sol em faíscas (o lóbulo largo, inteiro, virava uma placa branca) e com teto: o bloom não pode
    // transformar o reflexo num clarão
    float glit = 0.22 + 0.78 * smoothstep(0.34, 0.66, t2.a);
    float spec = (pow(ndh, 1100.0) * 60.0 + pow(ndh, 160.0) * 0.9) * (0.25 + Fs * 3.0) * glit;
    spec = min(spec, 1.7);
    #if SHALLOW == 1
    spec *= smoothstep(0.004, 0.05, shD);
    #endif
    #if DETAIL >= 1
    spec += pow(ndh, 300.0) * step(0.42, t2.a * t1.a) * 14.0 * dk;
    #endif
    // espuma: cristas + margem (faixas que vão e voltam) + esteiras + cor do vértice
    // a crista diz ONDE há espuma; o ruído diz a FORMA (renda de fios e bolhas). Sem isso a crista inteira
    // vira uma mancha branca lisa, que com o brilho estoura num borrão
    float crest = smoothstep(0.62, 1.3, vFoam / (0.3 + 0.22 * uAmp) + uStorm * 0.15);
    float lace = smoothstep(0.8 - 0.5 * crest, 1.0 - 0.42 * crest, fn + (t2.a - 0.5) * 0.35);
    float foam = mix(lace, crest * 0.45, farK * 0.8) * smoothstep(0.0, 0.2, crest) * 0.82 * (1.0 - farK * 0.5);
    if (dep < 3.0 * uShore) {
      float ds = dep / uShore;
      float band = sin(ds * 3.4 - uTime * 1.7 + fn * 3.0) * 0.5 + 0.5;
      foam += (1.0 - smoothstep(0.0, 1.7, ds)) * smoothstep(0.62, 0.98, band + (fn - 0.5) * 0.9) * 0.75 * edgeK;
      // renda fina na linha d'água: parada no lugar (a que piscava era esta, ligada no relógio)
      foam += smoothstep(0.3, 0.0, ds) * smoothstep(0.42, 0.8, fn) * 0.6 * edgeK;
    }
    #if WAKES == 1
    float wk = 0.0;
    for (int i = 0; i < 8; i++) {
      vec4 w = uWake[i];
      if (w.w <= 0.0) continue;
      wk += w.w * (1.0 - smoothstep(w.z * 0.35, w.z, length(vW.xz - w.xy)));
    }
    foam += clamp(wk, 0.0, 1.2) * smoothstep(0.25, 0.75, fn + 0.15);
    // anéis de ondulação (queda, casco, hélice): faixa de espuma que corre para fora e some
    float rg = 0.0;
    for (int i = 0; i < 8; i++) {
      vec4 r = uRing[i];
      if (r.w <= 0.0) continue;
      float dr = length(vW.xz - r.xy) - r.z;
      rg += r.w * exp(-dr * dr * (2.2 + 6.0 / (1.0 + r.z)));
    }
    foam += clamp(rg, 0.0, 1.0) * smoothstep(0.2, 0.7, fn + 0.25) * 0.85;
    spec += clamp(rg, 0.0, 1.0) * 0.6;
    #endif
    #if VCOL == 1 || SHALLOW == 1
    foam += foamV * smoothstep(0.15, 0.7, fn + foamV * 0.6);
    #endif
    // correnteza: fios de espuma e sujeira esticados que correm no sentido do fluxo
    if (uDrift.z > 0.001) {
      vec2 dp = vec2(dot(vW.xz, uDrift.xy), dot(vW.xz, vec2(-uDrift.y, uDrift.x)));
      float s1 = texture2D(uNrm, vec2(dp.x * 0.034 - uTime * 0.2, dp.y * 0.26)).a;
      float s2 = texture2D(uNrm, vec2(dp.x * 0.071 - uTime * 0.33 + 0.5, dp.y * 0.11)).a;
      foam += uDrift.z * smoothstep(0.6, 0.88, s1 * 0.62 + s2 * 0.5) * 0.8;
      body *= 1.0 - uDrift.z * 0.3 * smoothstep(0.55, 0.3, s2);
    }
    col = refl * F + body * (1.0 - F);
    #if VCOL == 1
    // parede d'água (frente de onda): azul do vértice = altura na face, 0 no pé … 1 na crista
    float wallV = clamp(vC.b, 0.0, 1.0);
    if (wallV > 0.002) {
      // luz pela forma: a face côncava fica em sombra, o dorso e o lábio pegam o céu
      vec3 wl = uAmbCol * (0.4 + 0.3 * max(Ng.y, 0.0)) + uSunCol * (0.12 + 0.34 * max(dot(Ng, L), 0.0));
      // dois ruídos subindo a face (a água sendo puxada para a crista), sem esticar em cortina
      vec2 wu = vec2(vW.z, vW.y * 1.2 + vW.x * 0.45);
      float w1 = texture2D(uNrm, wu * 0.043 + vec2(0.0, -uTime * 0.1)).a;
      float w2 = texture2D(uNrm, wu * 0.12 + vec2(0.37, -uTime * 0.2)).a;
      // corpo turvo e grosso: lodo no pé, verde-garrafa no meio, verde-água na crista fina
      vec3 wb = mix(uDeep * vec3(0.46, 0.6, 0.56), uShallow * vec3(0.8, 1.0, 0.94), smoothstep(0.4, 1.0, wallV + (w1 - 0.5) * 0.35));
      wb = mix(wb, vec3(0.36, 0.3, 0.19), (1.0 - smoothstep(0.0, 0.6, wallV)) * (0.5 + 0.45 * w1));
      wb *= wl * (0.72 + 0.56 * w1);
      // luz atravessando a crista fina
      wb += uShallow * (uAmbCol * 0.4 + uSunCol * 0.25) * smoothstep(0.74, 1.0, wallV) * 0.55;
      col = mix(col, wb + refl * F * 0.35, min(1.0, wallV * 4.0));
      // espuma em teia (veias onde os ruídos se cruzam) + a do vértice (lábio, pé)
      float web = smoothstep(0.62, 0.96, 1.0 - abs(w1 - w2) * 3.4) * smoothstep(0.08, 0.45, wallV);
      foam = max(foam, max(web * (0.25 + 0.5 * w2), smoothstep(0.5, 0.9, foamV * 0.85 + w2 * 0.4)));
    }
    #endif
    foam += hullEdge * smoothstep(0.38, 0.85, fn + 0.22 * sin(uTime * 1.7 + dot(vW.xz, vec2(2.1, 1.7)))) * 0.8;
    foam = clamp(foam, 0.0, 1.0);
    col += uSunCol * spec * uSpec * (1.0 - uStorm * 0.85);
    vec3 foamCol = uAmbCol * 0.6 + uSunCol * 0.5 * max(L.y, 0.15) + vec3(0.03);
    // teto: espuma é branca, não é fonte de luz (acima disso o bloom faz dela um clarão)
    foamCol *= min(1.0, 0.92 / max(max(foamCol.r, foamCol.g), max(foamCol.b, 1e-3)));
    // volume: bolhas claras e vales em sombra azulada (branco puro sobre céu claro some)
    float fsh = smoothstep(0.25, 0.8, t2.a * 0.6 + t1.a * 0.4);
    foamCol *= mix(vec3(0.5, 0.62, 0.74), vec3(1.0), fsh);
    #if VCOL == 1
    // espuma grossa das frentes: bolhas (grão fino) e branco que não some contra céu de tempestade
    float bub = texture2D(uNrm, (vW.xz + vW.y * vec2(0.7, 0.5)) * 0.55 + uTime * vec2(0.06, 0.03)).a;
    foamCol *= (0.8 + 0.4 * bub) * (1.0 + 0.55 * foamV);
    #endif
    col = mix(col, foamCol, foam);
    alpha = max(1.0 - (1.0 - F) * (1.0 - absorb), foam);
    #if VCOL == 1
    alpha = max(alpha, min(1.0, wallV * 4.0) * 0.95);
    #endif
  }
  col += uShallow * uEmis;
  float fd = dist * uFogD;
  float fog = 1.0 - exp(-fd * fd);
  col = mix(col, uFog, clamp(fog, 0.0, 1.0));
  alpha = mix(alpha, 1.0, clamp(fog * 1.5, 0.0, 1.0)) * (1.0 - fadeV) * edgeK;
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export interface WaterOptions {
  /** aparência: nome em FLUIDS ou objeto */
  look?: keyof typeof FLUIDS | FluidLook;
  /** ondas de Gerstner (padrão: as do nível; 0 = malha parada, só normais) */
  waves?: number;
  /** multiplicador da altura das ondas */
  amplitude?: number;
  /** a malha tem cor por vértice: R = espuma (lava: calor), G = sumir (borda), B = parede d'água (0 pé … 1 crista; 0 = superfície comum) */
  vertexColors?: boolean;
  /** desenha também visto de baixo (janela de Snell) */
  underwater?: boolean;
  /** esteiras (até 8 círculos de espuma) */
  wakes?: boolean;
  /** quantos cascos podem recortar esta água ao mesmo tempo (máscara de casco; `Water` usa 6, material avulso 0) */
  hulls?: number;
  /** quantos convéses em grade (`addDeckMask`) ao mesmo tempo: 0 a 2 (`Water` usa 2, material avulso 0) */
  decks?: number;
  /** lâmina que escoa: a malha lê altura, fundo e velocidade das texturas da simulação (uso interno de `ShallowWater`) */
  shallow?: boolean;
  /** rio: usa o atributo aFlow (direção da corrente xz, z = 0 meio … 1 margem) */
  flow?: boolean;
  /** rugosidade das ondinhas (1 = mar, 0,4 = lago calmo) */
  rough?: number;
  /** profundidade "de mar aberto" em metros (cor e opacidade) */
  depth?: number;
  /** largura da faixa de espuma da margem (1 = ~2 m) */
  shore?: number;
}

const _c = new THREE.Color();
const _hm = new THREE.Matrix4();
const _hv = new THREE.Vector3();
const _hs: WaveSample = { y: 0, nx: 0, ny: 1, nz: 0, vx: 0, vy: 0, vz: 0, foam: 0 };
/** o que `splash`/`rotorWash` precisam das partículas (`env.particles` serve) */
export interface SplashFx {
  burst(kind: 'splash' | 'foam' | 'steam', pos: { x: number; y: number; z: number }, o?: object): void;
}
/** volume que recorta o mar dentro de um casco (ver `Water.addHullMask`) */
export interface HullMask {
  /** casco → mundo */
  matrix: THREE.Matrix4;
  /** centro do vão no espaço do casco */
  offset: THREE.Vector3;
  /** meia-largura (x), meia-altura (y) e meio-comprimento (z) */
  half: THREE.Vector3;
  power: number;
  /** 0..1: quanto a largura fecha na proa (+z) e na popa (−z); 0 = reta, 1 = bico */
  taper: THREE.Vector2;
  /**
   * Altura (no espaço do casco) até onde a água em volta pode subir: acima disso ela é empurrada para baixo,
   * dentro da planta e até `reach` m por fora. `null` = não afunda, só recorta.
   */
  sink: number | null;
  reach: number;
  enabled: boolean;
  remove(): void;
}
/** planta seca em grade (jangada, balsa, píer flutuante, abrigo): ver `Water.addDeckMask` */
export interface DeckMask {
  /** convés → mundo (copie o `matrixWorld` da jangada a cada quadro) */
  matrix: THREE.Matrix4;
  /** faixa de altura (espaço do convés) em que a superfície NÃO é desenhada dentro da planta */
  bottom: number;
  top: number;
  /** a água em volta desce até esta altura (espaço do convés); `null` = só recorta */
  sink: number | null;
  /** até quantos metros da borda a água é puxada para baixo */
  reach: number;
  /** espuma colada na borda (0 = nenhuma, 1 = padrão) */
  foam: number;
  enabled: boolean;
  /** refaz a planta: `on(col, row)` diz se a célula tem piso. Chame só quando a jangada muda. */
  setCells(on: (col: number, row: number) => boolean): void;
  /** o ponto (mundo) está dentro do volume seco? */
  contains(x: number, y: number, z: number): boolean;
  remove(): void;
}

function makeMaterial(q: GfxQ, sky: Sky | null, o: WaterOptions, nw: number): THREE.ShaderMaterial {
  const look = typeof o.look === 'object' ? o.look : FLUIDS[o.look ?? 'water'];
  const su = sky?.uniforms;
  const fallbackLut = { value: null as THREE.Texture | null };
  const uniforms: Record<string, THREE.IUniform> = {
    uLut: su?.uLut ?? fallbackLut,
    uSunAz: su?.uSunAz ?? { value: new THREE.Vector2(1, 0) },
    uExposure: su?.uExposure ?? { value: 1 },
    uNightZen: su?.uNightZen ?? { value: new THREE.Color(0, 0, 0) },
    uNightHor: su?.uNightHor ?? { value: new THREE.Color(0, 0, 0) },
    uNight: su?.uNight ?? { value: 0 },
    uSunGlow: su?.uSunGlow ?? { value: new THREE.Color(1, 1, 1) },
    uTrueSun: su?.uSunDir ?? { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
    uCover: su?.uCover ?? { value: 0.3 },
    uWindOff: su?.uWindOff ?? { value: new THREE.Vector2() },
    uStorm: su?.uStorm ?? { value: 0 },
    uTime: { value: 0 },
    uAmp: { value: o.amplitude ?? 1 },
    uOff: { value: new THREE.Vector2() },
    uCalm: { value: new THREE.Vector4(0, 0, 0, 0) },
    uW: { value: WK.slice(0, Math.max(1, nw)).map((v) => new THREE.Vector4(v.dx, v.dz, v.k, v.w)) },
    uW2: { value: WK.slice(0, Math.max(1, nw)).map((v) => new THREE.Vector4(v.A, v.Q, v.L, 0)) },
    uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
    uSunCol: { value: new THREE.Color(1.6, 1.5, 1.3) },
    uAmbCol: { value: new THREE.Color(0.8, 0.9, 1.1) },
    uDeep: { value: new THREE.Color(look.deep) },
    uShallow: { value: new THREE.Color(look.shallow) },
    uOpacity: { value: look.opacity },
    uEmis: { value: look.emissive },
    uSpec: { value: look.spec },
    uFlowK: { value: look.flow },
    uKind: { value: look.kind },
    uRough: { value: o.rough ?? 1 },
    uFog: { value: new THREE.Color(0.7, 0.85, 1) },
    uFogD: { value: 0.004 },
    uNrm: { value: waterNormalTex(q.tier <= 1 ? 128 : 256) },
    uCloud: { value: cloudNoise2D(q.tier >= 2 ? 256 : 128) },
    uDepth: { value: null },
    uDepthRect: { value: new THREE.Vector4(0, 0, 1, 1) },
    uDepthMax: { value: o.depth ?? 12 },
    uDepthLand: { value: 0 },
    uDepthAdd: { value: 0 },
    uShore: { value: o.shore ?? 0.6 },
    uWake: { value: [0, 1, 2, 3, 4, 5, 6, 7].map(() => new THREE.Vector4()) },
    uRing: { value: [0, 1, 2, 3, 4, 5, 6, 7].map(() => new THREE.Vector4()) },
    uSilt: { value: 0 },
    uSiltCol: { value: new THREE.Color(0.4, 0.33, 0.2) },
    uDrift: { value: new THREE.Vector3(1, 0, 0) },
    uHullT: { value: Array.from({ length: Math.max(1, Math.min(8, o.hulls ?? 0)) }, () => new THREE.Vector4(0, 0, 1e3, 1)) },
    uDeckN: { value: 0 },
    uDeckM: { value: [new THREE.Matrix4(), new THREE.Matrix4()].slice(0, Math.max(1, Math.min(2, o.decks ?? 0))) },
    uDeckR: { value: [new THREE.Vector4(0, 0, 1, 1), new THREE.Vector4(0, 0, 1, 1)].slice(0, Math.max(1, Math.min(2, o.decks ?? 0))) },
    uDeckY: { value: [new THREE.Vector4(0, 0, 1e3, 1), new THREE.Vector4(0, 0, 1e3, 1)].slice(0, Math.max(1, Math.min(2, o.decks ?? 0))) },
    uDeckS: { value: [new THREE.Vector2(1, 1), new THREE.Vector2(1, 1)].slice(0, Math.max(1, Math.min(2, o.decks ?? 0))) },
    uSwash: { value: new THREE.Vector3(0, 0.9, 0) },
    uShA: { value: null },
    uShB: { value: null },
    uShRect: { value: new THREE.Vector4(0, 0, 1, 1) },
    uShY: { value: new THREE.Vector4(0, 1, 4, 4) },
    uShTexel: { value: new THREE.Vector2(1, 1) },
    uDeck0: { value: null },
    uDeck1: { value: null },
    uHullN: { value: 0 },
    uHullM: { value: Array.from({ length: Math.max(1, Math.min(8, o.hulls ?? 0)) }, () => new THREE.Matrix4()) },
    uHullE: { value: Array.from({ length: Math.max(1, Math.min(8, o.hulls ?? 0)) }, () => new THREE.Vector4(1, 1, 1, 4)) },
    ...lavaUniforms(0.12),
  };
  const m = new THREE.ShaderMaterial({
    name: 'gfx-water',
    defines: { NW: nw, DETAIL: q.waterDetail, DEPTHMAP: 0, FLOW: o.flow ? 1 : 0, VCOL: o.vertexColors ? 1 : 0, UNDER: o.underwater ? 1 : 0, WAKES: o.wakes ? 1 : 0, HULLS: Math.max(0, Math.min(8, o.hulls ?? 0)), DECKS: Math.max(0, Math.min(2, o.decks ?? 0)), SHALLOW: o.shallow ? 1 : 0 },
    uniforms,
    vertexShader: WATER_VS,
    fragmentShader: 'uniform float uRough;\n' + WATER_FS,
    vertexColors: !!o.vertexColors,
    side: o.underwater || o.vertexColors ? THREE.DoubleSide : THREE.FrontSide,
    transparent: true,
    depthWrite: true,
  });
  return m;
}

/** Copia sol/ambiente/névoa do céu para um material de água/fluido (chame por quadro). */
export function syncWater(mat: THREE.ShaderMaterial, sky: Sky | null, time: number, fogDensity?: number): void {
  const u = mat.uniforms;
  u.uTime.value = time;
  if (!sky) return;
  const L = sky.light;
  (u.uSunDir.value as THREE.Vector3).copy(L.dir);
  (u.uSunCol.value as THREE.Color).copy(L.sunColor).multiplyScalar(L.sunIntensity);
  (u.uAmbCol.value as THREE.Color).copy(L.skyColor).multiplyScalar(L.hemiIntensity);
  (u.uFog.value as THREE.Color).copy(L.fogColor);
  u.uFogD.value = fogDensity ?? L.fogDensity;
}

const SKY_UNIFORMS: [string, string][] = [['uLut', 'uLut'], ['uSunAz', 'uSunAz'], ['uExposure', 'uExposure'], ['uNightZen', 'uNightZen'], ['uNightHor', 'uNightHor'], ['uNight', 'uNight'], ['uSunGlow', 'uSunGlow'], ['uTrueSun', 'uSunDir'], ['uCover', 'uCover'], ['uWindOff', 'uWindOff'], ['uStorm', 'uStorm']];
/**
 * Aponta um material de água/fluido para OUTRO céu (o jogo trocou de nível gráfico e refez o
 * ambiente). Sem isto o material continuaria lendo a tabela do céu que foi descartado.
 */
export function rebindWaterSky(mat: THREE.ShaderMaterial, sky: Sky): void {
  for (const [mine, theirs] of SKY_UNIFORMS) mat.uniforms[mine] = sky.uniforms[theirs];
  mat.uniformsNeedUpdate = true;
}

/**
 * Material de fluido para uma malha DO JOGO (superfície de simulação, plano de enchente...).
 * Cor por vértice opcional: R = espuma, G = transparência da borda. Chame `syncWater` por quadro.
 */
export function fluidMaterial(q: GfxQ, sky: Sky | null, o: WaterOptions = {}): THREE.ShaderMaterial {
  return makeMaterial(q, sky, { vertexColors: true, ...o }, o.waves ?? 0);
}
/** Troca a aparência de um material de fluido (água → lava → lama) sem recompilar. */
export function setFluidLook(mat: THREE.ShaderMaterial, look: keyof typeof FLUIDS | FluidLook, minOpacity = 0): void {
  const L = typeof look === 'object' ? look : (FLUIDS[look] ?? FLUIDS.water);
  const u = mat.uniforms;
  (u.uDeep.value as THREE.Color).set(L.deep);
  (u.uShallow.value as THREE.Color).set(L.shallow);
  u.uOpacity.value = Math.max(minOpacity, L.opacity);
  u.uEmis.value = L.emissive;
  u.uSpec.value = L.spec;
  u.uFlowK.value = L.flow;
  u.uKind.value = L.kind;
}

/** alcance (m) guardado no campo de distância do convés: 8 bits em ±DECK_RANGE ≈ 2 cm por passo */
const DECK_RANGE = 2.4;
/** texels por célula: a borda reta sai exata (a distância é medida até o retângulo, não até o texel) */
const DECK_SUB = 4;
class DeckImpl implements DeckMask {
  readonly matrix = new THREE.Matrix4();
  readonly inv = new THREE.Matrix4();
  bottom: number;
  top: number;
  sink: number | null;
  reach: number;
  foam: number;
  enabled = true;
  readonly tex: THREE.DataTexture;
  /** canto e tamanho (m) da área coberta pela textura, no espaço do convés */
  readonly x0: number;
  readonly z0: number;
  readonly sx: number;
  readonly sz: number;
  private readonly cols: number;
  private readonly rows: number;
  private readonly cell: number;
  private readonly ox: number;
  private readonly oz: number;
  private readonly pad: number;
  private readonly w: number;
  private readonly h: number;
  private readonly occ: Uint8Array;
  private readonly data: Uint8Array<ArrayBuffer>;
  constructor(
    o: { cols: number; rows: number; cell: number; origin?: [number, number]; bottom?: number; top?: number; sink?: number | null; reach?: number; foam?: number },
    readonly remove: () => void,
  ) {
    this.cols = Math.max(1, o.cols | 0);
    this.rows = Math.max(1, o.rows | 0);
    this.cell = o.cell;
    this.ox = o.origin?.[0] ?? (-this.cols * o.cell) / 2;
    this.oz = o.origin?.[1] ?? (-this.rows * o.cell) / 2;
    this.bottom = o.bottom ?? -1;
    this.top = o.top ?? 1.3;
    this.sink = o.sink === undefined ? -0.1 : o.sink;
    this.reach = o.reach ?? 1.2;
    this.foam = o.foam ?? 1;
    this.pad = Math.ceil(DECK_RANGE / o.cell) + 1;
    this.w = (this.cols + 2 * this.pad) * DECK_SUB;
    this.h = (this.rows + 2 * this.pad) * DECK_SUB;
    this.x0 = this.ox - this.pad * o.cell;
    this.z0 = this.oz - this.pad * o.cell;
    this.sx = (this.cols + 2 * this.pad) * o.cell;
    this.sz = (this.rows + 2 * this.pad) * o.cell;
    this.occ = new Uint8Array(this.cols * this.rows);
    this.data = new Uint8Array(new ArrayBuffer(this.w * this.h)).fill(255);
    const t = new THREE.DataTexture(this.data, this.w, this.h, THREE.RedFormat, THREE.UnsignedByteType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    this.tex = t;
  }
  private on(c: number, r: number): boolean {
    return c >= 0 && r >= 0 && c < this.cols && r < this.rows && this.occ[r * this.cols + c] === 1;
  }
  setCells(on: (col: number, row: number) => boolean): void {
    const { cols, rows, cell, pad, w, h, occ, data } = this;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) occ[r * cols + c] = on(c, r) ? 1 : 0;
    const K = Math.ceil(DECK_RANGE / cell);
    const tx = cell / DECK_SUB;
    for (let j = 0; j < h; j++) {
      // centro do texel em unidades de célula (0 = canto da célula 0)
      const pz = ((j + 0.5) * tx) / cell - pad;
      const cr = Math.floor(pz);
      for (let i = 0; i < w; i++) {
        const px = ((i + 0.5) * tx) / cell - pad;
        const cc = Math.floor(px);
        const inside = this.on(cc, cr);
        // distância até a célula mais próxima do OUTRO tipo (retângulo exato), em células
        let best = K + 1;
        for (let dr = -K; dr <= K; dr++) {
          const r = cr + dr;
          const dz = dr === 0 ? 0 : dr > 0 ? r - pz : pz - (r + 1);
          if (dz >= best) continue;
          for (let dc = -K; dc <= K; dc++) {
            const c = cc + dc;
            if (this.on(c, r) === inside) continue;
            const dx = dc === 0 ? 0 : dc > 0 ? c - px : px - (c + 1);
            const d = Math.hypot(dx, dz);
            if (d < best) best = d;
          }
        }
        const m = Math.min(DECK_RANGE, best * cell) * (inside ? -1 : 1);
        data[j * w + i] = Math.round((m / DECK_RANGE) * 127.5 + 127.5);
      }
    }
    this.tex.needsUpdate = true;
  }
  contains(x: number, y: number, z: number): boolean {
    _hm.copy(this.matrix).invert();
    _hv.set(x, y, z).applyMatrix4(_hm);
    if (_hv.y <= this.bottom || _hv.y >= this.top) return false;
    return this.on(Math.floor((_hv.x - this.ox) / this.cell), Math.floor((_hv.z - this.oz) / this.cell));
  }
}

export class Water {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  /** altura das ondas (1 = mar calmo da Jangada; tempestade ~1,8) */
  amplitude: number;
  /** quanto a água subiu (+) ou desceu (−) desde que o mapa de profundidade foi assado (maré, enchente): soma na profundidade */
  depthOffset = 0;
  /** deslocamento do padrão (o mundo "anda" sob o barco) */
  readonly offset = new THREE.Vector2();
  time = 0;
  private follow: boolean;
  private nw: number;
  private depthTex: THREE.DataTexture | null = null;
  private constructor(
    geo: THREE.BufferGeometry,
    private q: GfxQ,
    private sky: Sky | null,
    o: WaterOptions,
    nw: number,
    follow: boolean,
  ) {
    this.nw = nw;
    this.follow = follow;
    this.amplitude = o.amplitude ?? 1;
    this.material = makeMaterial(q, sky, { hulls: 6, decks: 2, wakes: true, ...o }, nw);
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.name = 'gfx-water';
    this.mesh.frustumCulled = !follow && nw === 0;
    // primeiro entre os transparentes
    this.mesh.renderOrder = -1;
  }

  /** Oceano sem fim: malha polar densa perto da câmera, segue a câmera. */
  static ocean(q: GfxQ, sky: Sky | null, o: WaterOptions = {}): Water {
    const R = q.waterRings;
    const S = q.waterSectors;
    const maxR = 700;
    const pos: number[] = [0, 0, 0];
    for (let i = 1; i <= R; i++) {
      const r = maxR * Math.pow(i / R, 2.5) + i * 0.06;
      for (let s = 0; s < S; s++) {
        const a = (s / S) * Math.PI * 2 + (i % 2 ? Math.PI / S : 0);
        pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
      }
    }
    const idx: number[] = [];
    for (let s = 0; s < S; s++) idx.push(0, 1 + ((s + 1) % S), 1 + s);
    for (let i = 1; i < R; i++) {
      const a0 = 1 + (i - 1) * S;
      const b0 = 1 + i * S;
      for (let s = 0; s < S; s++) {
        const s1 = (s + 1) % S;
        if (i % 2 === 1) idx.push(a0 + s, a0 + s1, b0 + s, a0 + s1, b0 + s1, b0 + s);
        else idx.push(a0 + s, b0 + s1, b0 + s, a0 + s, a0 + s1, b0 + s1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(idx);
    return new Water(g, q, sky, { look: 'sea', underwater: true, wakes: true, ...o }, o.waves ?? q.waterWaves, true);
  }

  /** Lago/piscina: disco de raio `radius` (ou retângulo `size`) com ondinhas e espuma na margem. */
  static lake(q: GfxQ, sky: Sky | null, o: WaterOptions & { radius?: number; size?: [number, number]; segments?: number } = {}): Water {
    const seg = o.segments ?? Math.round(24 * q.geoDetail);
    const g = o.size ? new THREE.PlaneGeometry(o.size[0], o.size[1], seg, seg) : new THREE.CircleGeometry(o.radius ?? 10, Math.max(16, seg * 2), 0, Math.PI * 2);
    g.rotateX(-Math.PI / 2);
    if (!o.size) {
      // anéis internos: o disco do three é um leque; subdivide para as ondinhas
      const ring = new THREE.RingGeometry(0.001, o.radius ?? 10, Math.max(16, seg * 2), Math.max(2, Math.round(seg / 3)));
      ring.rotateX(-Math.PI / 2);
      g.dispose();
      return new Water(ring, q, sky, { look: 'water', rough: 0.45, amplitude: 0.12, depth: 4, shore: 0.22, ...o }, o.waves ?? Math.min(3, q.waterWaves), false);
    }
    return new Water(g, q, sky, { look: 'water', rough: 0.45, amplitude: 0.12, depth: 4, shore: 0.22, ...o }, o.waves ?? Math.min(3, q.waterWaves), false);
  }

  /** Rio: fita de largura `width` seguindo `path` (y de cada ponto = nível da água ali). */
  static river(q: GfxQ, sky: Sky | null, path: THREE.Vector3[], width: number | ((t: number) => number), o: WaterOptions & { steps?: number; across?: number } = {}): Water {
    const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal');
    const steps = o.steps ?? Math.round(path.length * 8 * q.geoDetail);
    const across = Math.max(2, o.across ?? 4);
    const pos: number[] = [];
    const nor: number[] = [];
    const flow: number[] = [];
    const P = new THREE.Vector3();
    const T = new THREE.Vector3();
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      curve.getPointAt(t, P);
      curve.getTangentAt(t, T);
      const tl = Math.hypot(T.x, T.z) || 1;
      const tx = T.x / tl;
      const tz = T.z / tl;
      const w = typeof width === 'number' ? width : width(t);
      for (let i = 0; i <= across; i++) {
        const s = (i / across) * 2 - 1;
        pos.push(P.x - tz * s * w * 0.5, P.y, P.z + tx * s * w * 0.5);
        nor.push(0, 1, 0);
        flow.push(tx, tz, Math.abs(s));
      }
    }
    const idx: number[] = [];
    for (let k = 0; k < steps; k++)
      for (let i = 0; i < across; i++) {
        const a = k * (across + 1) + i;
        const b = a + 1;
        const c = a + across + 1;
        const d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 3));
    g.setIndex(idx);
    // confere o sentido (normal para cima)
    {
      const a = new THREE.Vector3(pos[0], pos[1], pos[2]);
      const b = new THREE.Vector3(pos[3], pos[4], pos[5]);
      const c = new THREE.Vector3(pos[(across + 1) * 3], pos[(across + 1) * 3 + 1], pos[(across + 1) * 3 + 2]);
      if (b.sub(a).cross(c.sub(a)).y < 0) {
        for (let i = 0; i < idx.length; i += 3) {
          const t = idx[i + 1];
          idx[i + 1] = idx[i + 2];
          idx[i + 2] = t;
        }
        g.setIndex(idx);
      }
    }
    return new Water(g, q, sky, { look: 'water', flow: true, rough: 0.7, depth: 2.5, shore: 0.6, ...o }, 0, false);
  }

  /**
   * Mapa de profundidade assado (margens, ilhas, praia): `depthAt(x, z)` em metros
   * (≤ 0 = terra). Dá a cor do raso, a transparência e a ESPUMA NA BORDA.
   */
  /**
   * `land` (m): guarda também quanto o chão fica ACIMA da água (profundidade negativa até −land). Use quando
   * a água sobe (`depthOffset`: maré, enchente): o raso e a espuma acompanham a nova beira, inclusive em
   * volta de casas se `depthAt` devolver a altura delas.
   */
  setDepth(depthAt: (x: number, z: number) => number, rect: { x0: number; z0: number; x1: number; z1: number }, res = 128, land = 0): void {
    // guarda também acima da água (`land` m): o contorno da praia sai da interpolação de valores com sinal.
    // Cortar em zero fazia a linha d'água andar em degraus do tamanho do texel (a "borda em quadradinhos").
    if (land <= 0) land = 2;
    const max = this.material.uniforms.uDepthMax.value as number;
    const d = new Uint16Array(res * res);
    const f = new Float32Array(res * res);
    for (let j = 0; j < res; j++)
      for (let i = 0; i < res; i++) {
        const x = rect.x0 + ((i + 0.5) / res) * (rect.x1 - rect.x0);
        const z = rect.z0 + ((j + 0.5) / res) * (rect.z1 - rect.z0);
        const dep = depthAt(x, z);
        f[j * res + i] = dep;
        d[j * res + i] = THREE.DataUtils.toHalfFloat(Math.min(1, Math.max(0, (dep + land) / (max + land))));
      }
    this.depthTex?.dispose();
    const t = new THREE.DataTexture(d, res, res, THREE.RedFormat, THREE.HalfFloatType);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.needsUpdate = true;
    this.depthTex = t;
    this.depthCpu = { f, res, x0: rect.x0, z0: rect.z0, ix: res / (rect.x1 - rect.x0), iz: res / (rect.z1 - rect.z0) };
    const u = this.material.uniforms;
    u.uDepth.value = t;
    u.uDepthLand.value = land;
    (u.uDepthRect.value as THREE.Vector4).set(rect.x0, rect.z0, 1 / (rect.x1 - rect.x0), 1 / (rect.z1 - rect.z0));
    if (this.material.defines.DEPTHMAP !== 1) {
      this.material.defines.DEPTHMAP = 1;
      this.material.needsUpdate = true;
    }
  }
  private depthCpu: { f: Float32Array; res: number; x0: number; z0: number; ix: number; iz: number } | null = null;
  /** quanto da onda sobra em (x, z): 1 no fundo … 0,06 na beira (o mesmo fator do shader) */
  private shoreK(x: number, z: number): number {
    const c = this.depthCpu;
    if (!c) return 1;
    const fx = (x - c.x0) * c.ix - 0.5;
    const fz = (z - c.z0) * c.iz - 0.5;
    if (fx < 0 || fz < 0 || fx > c.res - 1 || fz > c.res - 1) return 1;
    const i = Math.min(c.res - 2, Math.floor(fx));
    const j = Math.min(c.res - 2, Math.floor(fz));
    const a = fx - i;
    const b = fz - j;
    const k = j * c.res + i;
    const dep = (c.f[k] * (1 - a) + c.f[k + 1] * a) * (1 - b) + (c.f[k + c.res] * (1 - a) + c.f[k + c.res + 1] * a) * b + (this.material.uniforms.uDepthAdd.value as number);
    const t = Math.min(1, Math.max(0, dep / 2.2));
    return 0.06 + 0.94 * t * t * (3 - 2 * t);
  }
  /**
   * Praia: perto da beira o nível sobe `rise` m e volta a cada `period` s, com fase diferente ao longo da
   * praia (precisa de `setDepth`). Em rampa de 1:12, 0,25 m de subida = a água avança 3 m na areia.
   * A areia molhada e o brilho de recém-molhada vêm de `beachWet(materialDaAreia, agua)`.
   */
  setBeach(rise: number, period = 7): void {
    (this.material.uniforms.uSwash.value as THREE.Vector3).set(rise, (Math.PI * 2) / period, 0);
  }
  /** água mansa perto de um ponto (ilha/cais): centro, raio calmo, raio onde as ondas voltam */
  setCalm(x: number, z: number, r0: number, r1: number): void {
    (this.material.uniforms.uCalm.value as THREE.Vector4).set(x, z, r0, r1);
  }
  /** esteiras: [x, z, raio, força] (até 8) */
  setWakes(list: [number, number, number, number][]): void {
    const W = this.material.uniforms.uWake.value as THREE.Vector4[];
    for (let i = 0; i < 8; i++) {
      const w = list[i];
      if (w) W[i].set(w[0], w[1], w[2], w[3]);
      else W[i].w = 0;
    }
  }
  setLook(look: keyof typeof FLUIDS | FluidLook): void {
    setFluidLook(this.material, look);
  }
  /** troca o céu de onde a água lê luz e reflexo (o ambiente foi refeito) */
  setSky(sky: Sky): void {
    this.sky = sky;
    rebindWaterSky(this.material, sky);
  }
  private wp: WaveParams = { time: 0 };
  /**
   * Parâmetros da onda desta água para `waveSample` (função pura). `exact` = igual ao que ESTA tela desenha
   * (todas as ondas do nível, com o sumiço por distância da câmera); sem ele, as PHYS_WAVES maiores,
   * iguais em qualquer aparelho — é o que a física e a rede devem usar.
   */
  waveParams(exact = false): WaveParams {
    const c = this.material.uniforms.uCalm.value as THREE.Vector4;
    const p = this.wp;
    p.time = this.time;
    p.amplitude = this.amplitude;
    p.offsetX = this.offset.x;
    p.offsetZ = this.offset.y;
    p.level = this.mesh.position.y;
    p.calm = c.w > 0 ? [c.x, c.y, c.z, c.w] : null;
    p.waves = exact ? this.nw : Math.min(PHYS_WAVES, this.nw);
    p.shaderWaves = exact ? Math.max(1, this.nw) : 8;
    p.camX = exact ? this.camX : undefined;
    p.camZ = exact ? this.camZ : undefined;
    return p;
  }
  /** superfície em (x, z) do mundo: altura, normal, velocidade da água e crista — a mesma onda do shader */
  sampleAt(x: number, z: number, out?: WaveSample, exact = false): WaveSample {
    const o = waveSample(x, z, this.waveParams(exact), out);
    const k = this.shoreK(x, z);
    if (k < 1) {
      // no raso a onda morre (igual ao shader): altura, inclinação e corrente encolhem juntas
      const lv = this.mesh.position.y;
      o.y = lv + (o.y - lv) * k;
      o.nx *= k; o.nz *= k;
      const l = Math.hypot(o.nx, o.ny, o.nz) || 1;
      o.nx /= l; o.ny /= l; o.nz /= l;
      o.vx *= k; o.vy *= k; o.vz *= k;
      o.foam *= k;
    }
    return o;
  }
  /** altura da superfície em (x, z) do mundo, para boiar coisas (ondas da física: iguais em todo aparelho) */
  heightAt(x: number, z: number): number {
    const lv = this.mesh.position.y;
    return lv + (waveSample(x, z, this.waveParams(false), _hs).y - lv) * this.shoreK(x, z);
  }

  /* ---- água que reage ---- */
  private rings: { x: number; z: number; r: number; r1: number; f: number; v: number }[] = [];
  /**
   * Mexe na água em (x, z): um anel de ondulação nasce com `radius` e corre para fora, sumindo. `force` 0..1.
   * Quem chama: objeto caindo, casco (proa/esteira), nadador, tiro, hélice. Até 8 anéis vivos (o mais fraco
   * dá lugar). É a versão desenhada (vale em todos os níveis); não muda a altura usada no empuxo.
   */
  disturb(x: number, z: number, radius = 0.6, force = 0.7): void {
    const ring = { x, z, r: radius, r1: radius * 3 + 4 * force + 1.5, f: Math.min(1.2, force), v: 1.6 + 2.2 * Math.sqrt(Math.max(0.05, radius)) };
    if (this.rings.length >= 8) {
      let w = 0;
      for (let i = 1; i < this.rings.length; i++) if (this.rings[i].f < this.rings[w].f) w = i;
      this.rings[w] = ring;
    } else this.rings.push(ring);
  }
  /**
   * Queda na água ("pleft"), pela massa (kg) e velocidade (m/s): coroa, coluna que sobe, gotas, espuma que
   * fica e anel. Devolve o tamanho 0,3..4 (use para o volume/tom do som e para balançar quem está perto).
   */
  splash(fx: SplashFx | null, x: number, z: number, mass = 40, speed = 6): number {
    const k = Math.min(4, Math.max(0.3, Math.cbrt(mass / 50) * (0.45 + speed / 9)));
    const y = this.heightAt(x, z);
    if (fx) {
      const p = { x, y: y + 0.05, z };
      const up = { x: 0, y: 1, z: 0 };
      fx.burst('splash', p, { count: Math.round(12 * k), radius: 0.28 * k, speed: 0.7 + 0.16 * speed, size: 0.9 + 0.5 * k, dir: up, dirK: 0.45 });
      if (k > 0.7) fx.burst('splash', p, { count: Math.round(7 * k), radius: 0.1 * k, speed: 1.1 + 0.3 * speed, size: 1.2 + 0.7 * k, dir: up, dirK: 0.95 });
      fx.burst('foam', p, { count: Math.round(5 * k), radius: 0.45 * k, size: 0.9 * k, life: 1.4 });
      if (k > 1.6) fx.burst('steam', p, { count: Math.round(3 * k), radius: 0.6 * k, size: 1.6 * k, life: 0.8 });
    }
    this.disturb(x, z, 0.35 * k, Math.min(1, 0.4 + 0.3 * k));
    if (k > 1.2) this.disturb(x, z, 0.12 * k, 0.5);
    return k;
  }
  private washT = 0;
  /**
   * Vento de hélice sobre a água: disco de anéis correndo para fora, névoa e espuma; cresce conforme desce.
   * `height` = altura do rotor sobre a água (some acima de ~14 m), `power` 0..1. Chame todo quadro.
   */
  rotorWash(fx: SplashFx | null, x: number, z: number, height: number, power: number, dt: number): number {
    const k = Math.max(0, 1 - height / 14) * power;
    if (k <= 0.02) return 0;
    this.washT += dt * (2.2 + 4 * k);
    while (this.washT >= 1) {
      this.washT -= 1;
      this.disturb(x, z, 1.2 + height * 0.25, 0.35 + 0.6 * k);
      if (fx) {
        const a = Math.random() * Math.PI * 2;
        const r = 1.5 + height * 0.3 + Math.random() * 2;
        const p = { x: x + Math.cos(a) * r, y: this.heightAt(x, z) + 0.15, z: z + Math.sin(a) * r };
        const out = { x: Math.cos(a), y: 0.25, z: Math.sin(a) };
        fx.burst('steam', p, { count: Math.round(1 + 2 * k), size: 0.7 + 0.5 * k, speed: 2 + 4 * k, dir: out, dirK: 0.85, life: 0.6 });
        fx.burst('splash', p, { count: Math.round(3 + 6 * k), speed: 0.6 + k, dir: out, dirK: 0.7 });
      }
    }
    return k;
  }
  private syncRings(dt: number): void {
    const R = this.material.uniforms.uRing.value as THREE.Vector4[];
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const g = this.rings[i];
      g.r += g.v * dt;
      if (g.r >= g.r1) this.rings.splice(i, 1);
    }
    for (let i = 0; i < 8; i++) {
      const g = this.rings[i];
      if (g) {
        const life = 1 - g.r / g.r1;
        R[i].set(g.x, g.z, g.r, g.f * life * life);
      } else R[i].w = 0;
    }
  }

  /* ---- máscara de casco ---- */
  /** nível do mar em repouso para os materiais de areia (`beachWet`) */
  readonly beachLevels: { value: number }[] = [];
  private hulls: HullMask[] = [];
  /**
   * Recorta o mar dentro de um casco: volume centrado em `matrix` (copie o `matrixWorld` do casco a cada
   * quadro, ou use `offset` para o centro do vão), meia-largura/altura/comprimento `half` no espaço do
   * casco, planta em superelipse (`power` 2 = elipse, 3 = bote, 8+ ≈ caixa), `taper` [proa, popa] afina as
   * pontas. `half[1]` é o limite de cima: onda que passa da borda aparece entrando. A água some DENTRO do volume
   * e ganha espuma colada por fora. Compartimento encheu até o nível de fora → `enabled = false`.
   * Vale de cima, de dentro do porão e pela escotilha (o teste é no ponto da água, não na tela).
   */
  addHullMask(o: { half: [number, number, number]; power?: number; offset?: [number, number, number]; taper?: [number, number]; sink?: number | null; reach?: number }): HullMask {
    const m: HullMask = {
      matrix: new THREE.Matrix4(),
      half: new THREE.Vector3(o.half[0], o.half[1], o.half[2]),
      offset: new THREE.Vector3(o.offset?.[0] ?? 0, o.offset?.[1] ?? 0, o.offset?.[2] ?? 0),
      power: o.power ?? 3,
      taper: new THREE.Vector2(o.taper?.[0] ?? 0, o.taper?.[1] ?? 0),
      sink: o.sink ?? null,
      reach: o.reach ?? 1.2,
      enabled: true,
      remove: () => {
        const i = this.hulls.indexOf(m);
        if (i >= 0) this.hulls.splice(i, 1);
      },
    };
    this.hulls.push(m);
    return m;
  }
  /**
   * Máscara de casco pronta para QUALQUER barco: mede as malhas de `obj` (só a parte de baixo, o casco) e
   * ajusta sozinha a planta: largura, comprimento, bico da proa e da popa e quão quadrado é. Chame `update()`
   * a cada quadro para ela seguir o barco e `remove()` quando ele sair. `top` = altura da borda no espaço do
   * objeto (padrão: medida); `inset` = quanto a planta entra na tábua (padrão 4 cm), para a água encostar no
   * casco por fora sem aparecer por dentro.
   */
  addHullMaskFor(obj: THREE.Object3D, o: { top?: number; inset?: number; hullHeight?: number; sink?: number | null; reach?: number } = {}): HullMask & { update(): void } {
    obj.updateWorldMatrix(true, true);
    const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert();
    const pts: number[] = [];
    const v = new THREE.Vector3();
    const meshes: { pos: THREE.BufferAttribute; idx: THREE.BufferAttribute | null; m: THREE.Matrix4 }[] = [];
    const box = new THREE.Box3();
    obj.traverse((c) => {
      const mesh = c as THREE.Mesh;
      const pos = mesh.isMesh ? (mesh.geometry?.attributes.position as THREE.BufferAttribute | undefined) : undefined;
      if (!pos || (mesh as unknown as THREE.InstancedMesh).isInstancedMesh) return;
      const mm = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
      meshes.push({ pos, idx: mesh.geometry.index, m: mm });
      const step = Math.max(1, Math.floor(pos.count / 2000));
      for (let i = 0; i < pos.count; i += step) box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(mm));
    });
    // pontos espalhados pelas FACES (só os vértices deixam o meio de uma tábua comprida sem medida)
    const gap = Math.max(0.03, Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 44);
    const pa = new THREE.Vector3();
    const pb = new THREE.Vector3();
    const pc = new THREE.Vector3();
    for (const g of meshes) {
      const nt = (g.idx ? g.idx.count : g.pos.count) / 3;
      const step = Math.max(1, Math.ceil(nt / 5000));
      for (let t = 0; t < nt; t += step) {
        const i0 = g.idx ? g.idx.getX(t * 3) : t * 3;
        const i1 = g.idx ? g.idx.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = g.idx ? g.idx.getX(t * 3 + 2) : t * 3 + 2;
        pa.fromBufferAttribute(g.pos, i0).applyMatrix4(g.m);
        pb.fromBufferAttribute(g.pos, i1).applyMatrix4(g.m);
        pc.fromBufferAttribute(g.pos, i2).applyMatrix4(g.m);
        const n = Math.min(24, Math.max(1, Math.ceil(Math.max(pa.distanceTo(pb), pb.distanceTo(pc), pc.distanceTo(pa)) / gap)));
        for (let a = 0; a <= n; a++)
          for (let b = 0; a + b <= n; b++) {
            const ka = a / n, kb = b / n, kc = 1 - ka - kb;
            pts.push(pa.x * ka + pb.x * kb + pc.x * kc, pa.y * ka + pb.y * kb + pc.y * kc, pa.z * ka + pb.z * kb + pc.z * kc);
          }
      }
    }
    let y0 = Infinity, y1 = -Infinity, ax0 = Infinity, ax1 = -Infinity, az0 = Infinity, az1 = -Infinity;
    for (let i = 0; i < pts.length; i += 3) {
      ax0 = Math.min(ax0, pts[i]); ax1 = Math.max(ax1, pts[i]);
      y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]);
      az0 = Math.min(az0, pts[i + 2]); az1 = Math.max(az1, pts[i + 2]);
    }
    if (!pts.length) { y0 = -0.5; y1 = 0.5; ax0 = az0 = -1; ax1 = az1 = 1; }
    // casco = a fatia de baixo (mastro, vela e cabine não entram na planta)
    const hullH = Math.min(y1 - y0, o.hullHeight ?? Math.max(0.3, Math.min(ax1 - ax0, az1 - az0) * 0.6));
    const yCut = y0 + hullH;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < pts.length; i += 3) {
      if (pts[i + 1] > yCut) continue;
      x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]);
      z0 = Math.min(z0, pts[i + 2]); z1 = Math.max(z1, pts[i + 2]);
    }
    if (!(x1 > x0)) { x0 = ax0; x1 = ax1; z0 = az0; z1 = az1; }
    // comprimento ao longo de z do casco; barco modelado ao longo de x ganha uma troca de eixos
    const alongX = x1 - x0 > z1 - z0;
    const B = new THREE.Matrix4();
    if (alongX) B.set(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1);
    const cu = alongX ? (z0 + z1) / 2 : (x0 + x1) / 2;
    const cv = alongX ? (x0 + x1) / 2 : (z0 + z1) / 2;
    const b = Math.max(0.2, (alongX ? x1 - x0 : z1 - z0) / 2);
    // perfil: meia-largura em 14 fatias do comprimento
    const NB = 14;
    const prof = new Float32Array(NB);
    for (let i = 0; i < pts.length; i += 3) {
      if (pts[i + 1] > yCut) continue;
      const u = (alongX ? pts[i + 2] : pts[i]) - cu;
      const t = ((alongX ? pts[i] : pts[i + 2]) - cv) / b;
      const k = Math.min(NB - 1, Math.max(0, Math.floor((t * 0.5 + 0.5) * NB)));
      prof[k] = Math.max(prof[k], Math.abs(u));
    }
    let a = 0.1;
    for (let k = 0; k < NB; k++) a = Math.max(a, prof[k]);
    const shape = (t: number, p: number, tp: number): number => {
      const at = Math.abs(t);
      const st = Math.min(1, Math.max(0, (at - 0.25) / 0.75));
      return Math.max(0.06, 1 - tp * st * st * (3 - 2 * st)) * Math.pow(Math.max(0, 1 - Math.pow(at, p)), 1 / p);
    };
    let best = Infinity, bp = 3, bb = 0, bs = 0;
    // 16 e 24 = casco de caixa (balsa, chata): com menos que isso o canto arredondado deixa água entrar
    for (const p of [2, 2.5, 3, 4, 6, 10, 16, 24])
      for (let tb = 0; tb <= 0.9; tb += 0.15)
        for (let ts = 0; ts <= 0.9; ts += 0.15) {
          let e = 0;
          for (let k = 0; k < NB; k++) {
            const t = ((k + 0.5) / NB) * 2 - 1;
            const d = shape(t, p, t > 0 ? tb : ts) - prof[k] / a;
            // planta maior que o casco abre buraco no mar do lado de fora: pesa mais que planta menor
            e += d > 0 ? d * d * 3 : d * d;
          }
          if (e < best) { best = e; bp = p; bb = tb; bs = ts; }
        }
    const inset = o.inset ?? 0.04;
    const top = o.top ?? yCut;
    const bot = y0 - 0.3;
    const mask = this.addHullMask({
      half: [Math.max(0.05, a - inset), (top - bot) / 2, Math.max(0.1, b - inset)],
      power: bp,
      taper: [bb, bs],
      offset: [cu, (top + bot) / 2, cv],
      // por padrão a água em volta não passa da borda (onda alta não despeja mar dentro do casco)
      // (a máscara mede a altura a partir do centro do vão; `o.sink` vem no espaço do objeto)
      sink: o.sink === undefined ? (top - bot) / 2 - 0.12 : o.sink === null ? null : o.sink - (top + bot) / 2,
      reach: o.reach,
    }) as HullMask & { update(): void };
    mask.update = () => {
      obj.updateWorldMatrix(true, false);
      mask.matrix.multiplyMatrices(obj.matrixWorld, B);
    };
    mask.update();
    return mask;
  }
  private camX = 0;
  private camZ = 0;
  private syncHulls(): void {
    const u = this.material.uniforms;
    const M = u.uHullM.value as THREE.Matrix4[];
    const E = u.uHullE.value as THREE.Vector4[];
    const max = (this.material.defines.HULLS as number) | 0;
    let n = 0;
    if (this.hulls.length && max > 0) {
      // os mais perto da câmera primeiro
      const list = this.hulls.filter((h) => h.enabled);
      if (list.length > max) {
        const d = (h: HullMask): number => (h.matrix.elements[12] - this.camX) ** 2 + (h.matrix.elements[14] - this.camZ) ** 2;
        list.sort((a, b) => d(a) - d(b));
      }
      for (const h of list) {
        if (n >= max) break;
        _hm.makeTranslation(h.offset.x, h.offset.y, h.offset.z).premultiply(h.matrix);
        M[n].copy(_hm).invert();
        E[n].set(h.half.x, h.half.y, h.half.z, h.power);
        (u.uHullT.value as THREE.Vector4[])[n].set(h.taper.x, h.taper.y, h.sink ?? 1e3, Math.max(0.05, h.reach));
        n++;
      }
    }
    u.uHullN.value = n;
    // convéses em grade
    const dmax = (this.material.defines.DECKS as number) | 0;
    let dn = 0;
    if (this.decks.length && dmax > 0) {
      const list = this.decks.filter((d) => d.enabled);
      if (list.length > dmax) {
        const d = (k: DeckImpl): number => (k.matrix.elements[12] - this.camX) ** 2 + (k.matrix.elements[14] - this.camZ) ** 2;
        list.sort((a, b) => d(a) - d(b));
      }
      for (const k of list) {
        if (dn >= dmax) break;
        k.inv.copy(k.matrix).invert();
        (u.uDeckM.value as THREE.Matrix4[])[dn].copy(k.inv);
        (u.uDeckR.value as THREE.Vector4[])[dn].set(k.x0, k.z0, 1 / k.sx, 1 / k.sz);
        (u.uDeckY.value as THREE.Vector4[])[dn].set(k.bottom, k.top, k.sink ?? 1e3, Math.max(0.05, Math.min(k.reach, DECK_RANGE - 0.4)));
        (u.uDeckS.value as THREE.Vector2[])[dn].set(DECK_RANGE, k.foam);
        u[dn === 0 ? 'uDeck0' : 'uDeck1'].value = k.tex;
        dn++;
      }
    }
    u.uDeckN.value = dn;
  }
  private decks: DeckImpl[] = [];
  /**
   * Planta seca de QUALQUER formato, em grade: jangada montada peça a peça, balsa, píer flutuante, abrigo.
   * `cols`×`rows` células de `cell` m; `origin` = canto da célula (0, 0) no espaço do convés (x, z).
   * Dentro da planta a superfície não é desenhada entre `bottom` e `top` (alturas no espaço do convés) e,
   * com `sink`, a água em volta desce até essa altura: a onda não lava o piso nem aparece dentro.
   * Depois de montar ou tirar uma peça chame `setCells`. Até 2 por água (as mais perto da câmera).
   */
  addDeckMask(o: { cols: number; rows: number; cell: number; origin?: [number, number]; bottom?: number; top?: number; sink?: number | null; reach?: number; foam?: number }): DeckMask {
    const k = new DeckImpl(o, () => {
      const i = this.decks.indexOf(k);
      if (i >= 0) this.decks.splice(i, 1);
      k.tex.dispose();
    });
    this.decks.push(k);
    return k;
  }
  /**
   * O ponto (mundo) está num volume seco (dentro de um casco ou convés mascarado)? Use para NÃO ligar o efeito
   * de dentro d'água nem o som abafado quando a câmera está no porão, no submarino ou no abrigo.
   */
  dryAt(x: number, y: number, z: number): boolean {
    for (const h of this.hulls) {
      if (!h.enabled) continue;
      _hm.makeTranslation(h.offset.x, h.offset.y, h.offset.z).premultiply(h.matrix).invert();
      _hv.set(x, y, z).applyMatrix4(_hm);
      if (Math.abs(_hv.y) >= h.half.y) continue;
      const tz = _hv.z / h.half.z;
      const at = Math.abs(tz);
      const st = Math.min(1, Math.max(0, (at - 0.25) / 0.75));
      const tp = Math.max(0.06, 1 - (tz > 0 ? h.taper.x : h.taper.y) * st * st * (3 - 2 * st));
      const ax = Math.abs(_hv.x) / h.half.x / tp;
      if (Math.pow(ax, h.power) + Math.pow(at, h.power) < 1) return true;
    }
    for (const d of this.decks) if (d.enabled && d.contains(x, y, z)) return true;
    return false;
  }
  /** Por quadro. Lê sol/ambiente/névoa do céu. */
  update(dt: number, camera: THREE.Camera, fogDensity?: number): void {
    this.time += dt;
    const u = this.material.uniforms;
    u.uAmp.value = this.amplitude;
    u.uDepthAdd.value = this.depthOffset;
    (u.uOff.value as THREE.Vector2).copy(this.offset);
    const e = camera.matrixWorld.elements;
    this.camX = e[12];
    this.camZ = e[14];
    if (this.follow) {
      this.mesh.position.x = e[12];
      this.mesh.position.z = e[14];
    }
    for (const b of this.beachLevels) b.value = this.mesh.position.y + this.depthOffset;
    this.syncHulls();
    this.syncRings(dt);
    syncWater(this.material, this.sky, this.time, fogDensity);
    void _c;
    void this.q;
  }
  dispose(): void {
    this.mesh.parent?.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.depthTex?.dispose();
    for (const d of this.decks) d.tex.dispose();
    this.decks.length = 0;
  }
}
/** solta os mapas de normal em cache (ao fechar o último jogo que usa água) */
export function disposeWater(): void {
  for (const t of nrmCache.values()) t.dispose();
  nrmCache.clear();
}
/** avança o relógio compartilhado dos fluidos animados (lava) quando não há `env` */
export function tickFluids(dt: number): void {
  gfxTime.value += dt;
}

/**
 * Areia da praia que reage ao espraiamento de `water.setBeach`: úmida (escura) até onde a água chega e
 * espelhada logo atrás da lâmina que recua, secando até a próxima onda. Serve em qualquer material do three.
 */
export function beachWet<T extends THREE.Material>(mat: T, water: Water, o: { darken?: number } = {}): T {
  const prev = mat.onBeforeCompile;
  const dk = o.darken ?? 0.4;
  const level = { value: 0 };
  water.beachLevels.push(level);
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uSwash = water.material.uniforms.uSwash;
    sh.uniforms.uBeachT = water.material.uniforms.uTime;
    sh.uniforms.uBeachY = level;
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vBeachW;\nvoid main() {').replace(
      '#include <project_vertex>',
      `#include <project_vertex>
  {
    vec4 bwP = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
    bwP = instanceMatrix * bwP;
    #endif
    vBeachW = (modelMatrix * bwP).xyz;
  }`,
    );
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${SWASH_GLSL}\nuniform float uBeachT; uniform float uBeachY; varying vec3 vBeachW;\nfloat gBeachWet = 0.0; float gBeachFresh = 0.0;\nvoid main() {`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  if (uSwash.x > 0.0) {
    float by = vBeachW.y - uBeachY;
    if (by < uSwash.x + 0.12) {
      float bn = sin(vBeachW.x * 1.7 + vBeachW.z * 2.3) * 0.5 + sin(vBeachW.x * 4.1 - vBeachW.z * 3.3) * 0.5;
      float bph = gfxSwashPh(vBeachW.xz, uBeachT);
      float bs = clamp(by / uSwash.x, 0.0, 1.0);
      // há quanto tempo (em fase) a lâmina que recua passou por aqui
      float bel = mod(bph - (6.2832 - acos(1.0 - 2.0 * bs)), 6.2832);
      gBeachFresh = exp(-bel * 0.8) * step(0.0, by) * (1.0 - smoothstep(uSwash.x * 0.92, uSwash.x * 1.02, by));
      gBeachWet = max(gBeachFresh, 0.62 * (1.0 - smoothstep(uSwash.x - 0.02, uSwash.x + 0.07, by + bn * 0.025)));
      if (by < 0.0) gBeachWet = 1.0;
      diffuseColor.rgb *= 1.0 - ${dk.toFixed(3)} * gBeachWet;
    }
  }`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor *= 1.0 - 0.5 * gBeachWet - 0.38 * gBeachFresh;');
  };
  const key = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => key() + `beach${dk}`;
  mat.needsUpdate = true;
  return mat;
}
