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

const WATER_VS = /* glsl */ `
uniform float uTime; uniform float uAmp; uniform vec2 uOff; uniform vec4 uCalm;
#if NW > 0
uniform vec4 uW[NW]; uniform vec4 uW2[NW];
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
  #if NW > 0
  vec2 p = wp.xz + uOff;
  float dist = length(wp.xz - cameraPosition.xz);
  float calm = uCalm.w > 0.0 ? smoothstep(uCalm.z, uCalm.w, length(wp.xz - uCalm.xy)) * 0.9 + 0.1 : 1.0;
  vec3 d = vec3(0.0); n = vec3(0.0, 1.0, 0.0);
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
  float far = smoothstep(300.0, 560.0, dist);
  wp.xyz += d * (1.0 - far);
  n = normalize(mix(n, vec3(0.0, 1.0, 0.0), far)); j *= 1.0 - far; hh = d.y;
  #endif
  #if FLOW == 1
  vFlow = aFlow;
  #endif
  #if VCOL == 1
  vC = color;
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
uniform sampler2D uNrm; uniform sampler2D uCloud; uniform sampler2D uDepth; uniform vec4 uDepthRect; uniform float uDepthMax; uniform float uDepthAdd; uniform float uShore;
uniform vec4 uWake[8];
varying vec3 vW; varying vec3 vN; varying float vFoam; varying float vH;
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
  vec3 toCam = cameraPosition - vW;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  vec3 Ng = normalize(vN);
  vec2 p = vW.xz + uOff;
  float t = uTime * uFlowK;
  float dk = 1.0 - smoothstep(30.0, 260.0, dist);
  float farK = smoothstep(35.0, 170.0, dist);
  const mat2 ROT = mat2(0.8, 0.6, -0.6, 0.8);
  #if FLOW == 1
  // rio: as normais correm no sentido da corrente (duas fases para não "esticar")
  vec2 fl = vFlow.xy;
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
  // base tangente simples em volta da normal geométrica (funciona em ondas inclinadas e paredes d'água)
  vec3 T1 = normalize(cross(Ng, vec3(0.0, 0.0, 1.0) + Ng.yzx * 0.001));
  vec3 T2 = cross(Ng, T1);
  vec3 N = normalize(Ng + (T1 * nd.x + T2 * nd.y) * ns);
  vec3 L = normalize(uSunDir);
  float fn = t1.a * 0.6 + t2.a * 0.4;
  float foamV = 0.0; float fadeV = 0.0;
  #if VCOL == 1
  foamV = clamp(vC.r, 0.0, 1.0); fadeV = clamp(vC.g, 0.0, 1.0);
  #endif
  // ---------- lava ----------
  if (uKind > 1.5) {
    float crust;
    // longe da frente (vermelho do vértice = 0) a lava já fez crosta: placas escuras com rachas em brasa
    gLavaCool = fadeV * 0.9 + 0.34 * (1.0 - smoothstep(0.0, 0.4, foamV));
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
  #if DEPTHMAP == 1
  vec2 du = (vW.xz - uDepthRect.xy) * uDepthRect.zw;
  if (du.x > 0.0 && du.x < 1.0 && du.y > 0.0 && du.y < 1.0) dep = max(texture2D(uDepth, du).r * uDepthMax + uDepthAdd, 0.0);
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
    float path = dep / ndvG;
    float absorb = 1.0 - exp(-path * 0.42);
    absorb = mix(absorb, 1.0, smoothstep(5.0, 12.0, dep));
    absorb = max(absorb, uOpacity * smoothstep(0.0, 0.6, dep));
    // sol: brilho físico pelo meio-vetor
    vec3 H = normalize(L + V);
    float ndh = max(dot(N, H), 0.0);
    float Fs = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
    float spec = (pow(ndh, 1100.0) * 60.0 + pow(ndh, 160.0) * 1.6) * (0.25 + Fs * 3.0);
    #if DETAIL >= 1
    spec += pow(ndh, 300.0) * step(0.42, t2.a * t1.a) * 14.0 * dk;
    #endif
    // espuma: cristas + margem (faixas que vão e voltam) + esteiras + cor do vértice
    float foam = smoothstep(0.6, 1.05, vFoam / (0.3 + 0.22 * uAmp) + (fn - 0.5) * 0.9 * (1.0 - farK * 0.6) + uStorm * 0.15) * 0.95 * (1.0 - farK * 0.55);
    if (dep < 3.0 * uShore) {
      float ds = dep / uShore;
      float band = sin(ds * 3.4 - uTime * 1.7 + fn * 3.0) * 0.5 + 0.5;
      foam += (1.0 - smoothstep(0.0, 1.7, ds)) * smoothstep(0.62, 0.98, band + (fn - 0.5) * 0.9) * 0.75;
      foam += smoothstep(0.22, 0.0, ds) * smoothstep(0.3, 0.75, fn + 0.25 * sin(uTime * 1.3 + ds * 9.0)) * 0.85;
    }
    #if WAKES == 1
    float wk = 0.0;
    for (int i = 0; i < 8; i++) {
      vec4 w = uWake[i];
      if (w.w <= 0.0) continue;
      wk += w.w * (1.0 - smoothstep(w.z * 0.35, w.z, length(vW.xz - w.xy)));
    }
    foam += clamp(wk, 0.0, 1.2) * smoothstep(0.25, 0.75, fn + 0.15);
    #endif
    foam += foamV * smoothstep(0.15, 0.7, fn + foamV * 0.6);
    col = refl * F + body * (1.0 - F);
    #if VCOL == 1
    // parede d'água (frente de onda): azul do vértice = altura na face, 0 no pé … 1 na crista
    float wallV = clamp(vC.b, 0.0, 1.0);
    if (wallV > 0.002) {
      vec3 wl = uAmbCol * 0.55 + uSunCol * (0.16 + 0.3 * max(dot(Ng, L), 0.0));
      vec3 wb = mix(uDeep * 0.7, uShallow, smoothstep(0.1, 0.95, wallV)) * wl;
      // luz atravessando a crista fina
      wb += uShallow * (uAmbCol * 0.35 + uSunCol * 0.2) * smoothstep(0.6, 1.0, wallV) * 0.55;
      // faixas que sobem a face (a água sendo puxada para a crista)
      float band = texture2D(uNrm, vec2(vW.z * 0.07, vW.y * 0.05 - uTime * 0.16)).a;
      wb *= 0.8 + 0.4 * band;
      col = mix(col, wb + refl * F * 0.3, min(1.0, wallV * 4.0));
      float st = texture2D(uNrm, vec2(vW.z * 0.19 + 0.3, vW.y * 0.06 - uTime * 0.3)).a;
      foam = max(foam, smoothstep(0.6, 0.86, st * 0.7 + foamV * 0.55));
    }
    #endif
    foam = clamp(foam, 0.0, 1.0);
    col += uSunCol * spec * uSpec * (1.0 - uStorm * 0.85);
    vec3 foamCol = uAmbCol * 0.6 + uSunCol * 0.5 * max(L.y, 0.15) + vec3(0.03);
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
  alpha = mix(alpha, 1.0, clamp(fog * 1.5, 0.0, 1.0)) * (1.0 - fadeV);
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
    uDepthAdd: { value: 0 },
    uShore: { value: o.shore ?? 0.6 },
    uWake: { value: [0, 1, 2, 3, 4, 5, 6, 7].map(() => new THREE.Vector4()) },
    ...lavaUniforms(0.12),
  };
  const m = new THREE.ShaderMaterial({
    name: 'gfx-water',
    defines: { NW: nw, DETAIL: q.waterDetail, DEPTHMAP: 0, FLOW: o.flow ? 1 : 0, VCOL: o.vertexColors ? 1 : 0, UNDER: o.underwater ? 1 : 0, WAKES: o.wakes ? 1 : 0 },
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
    this.material = makeMaterial(q, sky, o, nw);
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
  setDepth(depthAt: (x: number, z: number) => number, rect: { x0: number; z0: number; x1: number; z1: number }, res = 128): void {
    const d = new Uint8Array(res * res * 4);
    const max = this.material.uniforms.uDepthMax.value as number;
    for (let j = 0; j < res; j++)
      for (let i = 0; i < res; i++) {
        const x = rect.x0 + ((i + 0.5) / res) * (rect.x1 - rect.x0);
        const z = rect.z0 + ((j + 0.5) / res) * (rect.z1 - rect.z0);
        const v = Math.min(1, Math.max(0, depthAt(x, z) / max));
        const k = (j * res + i) * 4;
        d[k] = d[k + 1] = d[k + 2] = Math.round(v * 255);
        d[k + 3] = 255;
      }
    this.depthTex?.dispose();
    const t = new THREE.DataTexture(d, res, res, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.needsUpdate = true;
    this.depthTex = t;
    const u = this.material.uniforms;
    u.uDepth.value = t;
    (u.uDepthRect.value as THREE.Vector4).set(rect.x0, rect.z0, 1 / (rect.x1 - rect.x0), 1 / (rect.z1 - rect.z0));
    if (this.material.defines.DEPTHMAP !== 1) {
      this.material.defines.DEPTHMAP = 1;
      this.material.needsUpdate = true;
    }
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
  /** altura da superfície em (x, z) — a mesma conta do shader (ondas compridas), para boiar coisas */
  heightAt(x: number, z: number): number {
    let y = 0;
    const px = x + this.offset.x;
    const pz = z + this.offset.y;
    const n = Math.min(5, this.nw);
    for (let i = 0; i < n; i++) {
      const v = WK[i];
      y += v.A * this.amplitude * Math.sin(v.k * (v.dx * px + v.dz * pz) - v.w * this.time);
    }
    return this.mesh.position.y + y;
  }
  /** Por quadro. Lê sol/ambiente/névoa do céu. */
  update(dt: number, camera: THREE.Camera, fogDensity?: number): void {
    this.time += dt;
    const u = this.material.uniforms;
    u.uAmp.value = this.amplitude;
    u.uDepthAdd.value = this.depthOffset;
    (u.uOff.value as THREE.Vector2).copy(this.offset);
    if (this.follow) {
      const e = camera.matrixWorld.elements;
      this.mesh.position.x = e[12];
      this.mesh.position.z = e[14];
    }
    syncWater(this.material, this.sky, this.time, fogDensity);
    void _c;
    void this.q;
  }
  dispose(): void {
    this.mesh.parent?.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.depthTex?.dispose();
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
