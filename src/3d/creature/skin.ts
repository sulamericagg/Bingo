/* ============================================================
 *  BICHOS — PELE: um material para o bicho inteiro (pele, olho, dente, metal na mesma malha).
 *   - pelo: fios desenhados na direção em que o pelo corre (não há UV: projeção pelos três lados
 *     na pose de repouso, então o fio não escorrega quando o bicho anda), relevo e contorno macio;
 *   - camadas de pelo de verdade por cima (níveis Médio/Alto): casca repetida, furada fio a fio;
 *   - casca (caranguejo), couro molhado (tubarão, polvo): granulado, brilho e reflexo do céu;
 *   - olho: íris raiada, pupila, anel escuro e brilho úmido saem da conta, sem textura.
 *  aF = (aspereza, tipo 0 pele / 0,5 duro / 1 olho, sombra das dobras, metal) · cor.a = pelo
 * ============================================================ */
import * as THREE from 'three';
import { skyEnv } from '../model/mats';

export type SkinKind = 'fur' | 'shell' | 'wet';
export interface SkinO {
  kind: SkinKind;
  /** repetições do desenho por metro */
  scale: number;
  /** altura do pelo mais comprido (m) */
  furLen?: number;
  /** brilho próprio na base (polvo, bicho encantado) */
  glow?: number;
}

let texT: THREE.DataTexture | null = null;
/** R fios deitados (correm em u) · G ponta de fio (pontinhos) · B manchas · A granulado de casca */
function detail(): THREE.DataTexture {
  if (texT) return texT;
  const n = 256;
  let s = 77;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const lay = [new Float32Array(n * n).fill(0.32), new Float32Array(n * n), new Float32Array(n * n), new Float32Array(n * n).fill(0.35)];
  // fios: risco comprido, afina na ponta, um por cima do outro
  for (let i = 0; i < 2600; i++) {
    let x = rnd() * n;
    let y = rnd() * n;
    const l = 26 + rnd() * 54;
    const b = 0.18 + rnd() * 0.82;
    let a = (rnd() - 0.5) * 0.34;
    const da = (rnd() - 0.5) * 0.012;
    const w = 0.7 + rnd() * 1.3;
    for (let t = 0; t < l; t++) {
      x += Math.cos(a);
      y += Math.sin(a);
      a += da;
      const f = t / l;
      const wd = w * Math.min(1, f * 5) * (1 - f * f);
      for (let q = -2; q <= 2; q++) {
        const o = Math.max(0, 1 - Math.abs(y + q - Math.round(y + q) + q * 0.99) / (wd + 0.35));
        if (o <= 0) continue;
        const id = (((Math.round(y + q) % n) + n) % n) * n + (((Math.round(x) % n) + n) % n);
        const v = b * (0.55 + 0.45 * f);
        lay[0][id] += (v - lay[0][id]) * Math.min(1, o * 0.9);
      }
    }
  }
  // pontas: um montinho por fio
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * n;
    const y = rnd() * n;
    const h = 0.35 + rnd() * 0.65;
    for (let q = -2; q <= 2; q++)
      for (let p = -2; p <= 2; p++) {
        const d = Math.hypot(Math.round(x) + p - x, Math.round(y) + q - y);
        const id = (((Math.round(y) + q + n) % n) * n + ((Math.round(x) + p + n) % n)) | 0;
        lay[1][id] = Math.max(lay[1][id], h * Math.max(0, 1 - d / 1.9));
      }
  }
  // manchas
  const lat = (per: number) => {
    const g = Array.from({ length: per * per }, rnd);
    return (x: number, y: number) => {
      const u = (x / n) * per;
      const v = (y / n) * per;
      const i = Math.floor(u);
      const j = Math.floor(v);
      const a = (u - i) ** 2 * (3 - 2 * (u - i));
      const b = (v - j) ** 2 * (3 - 2 * (v - j));
      const G = (p: number, q: number) => g[(q % per) * per + (p % per)];
      return (G(i, j) * (1 - a) + G(i + 1, j) * a) * (1 - b) + (G(i, j + 1) * (1 - a) + G(i + 1, j + 1) * a) * b;
    };
  };
  const o = [lat(4), lat(9), lat(21), lat(52)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) lay[2][y * n + x] = (o[0](x, y) * 0.4 + o[1](x, y) * 0.3 + o[2](x, y) * 0.2 + o[3](x, y) * 0.1 - 0.5) * 1.7 + 0.5;
  // granulado: calombos redondos de vários tamanhos
  for (let i = 0; i < 1500; i++) {
    const x = rnd() * n;
    const y = rnd() * n;
    const r = 1.6 + rnd() ** 3 * 7;
    for (let q = -9; q <= 9; q++)
      for (let p = -9; p <= 9; p++) {
        const d = Math.hypot(p, q) / r;
        if (d >= 1) continue;
        const id = (((Math.round(y) + q + n * 2) % n) * n + ((Math.round(x) + p + n * 2) % n)) | 0;
        lay[3][id] = Math.max(lay[3][id], 0.35 + 0.65 * Math.sqrt(1 - d * d) * Math.min(1, r / 5 + 0.35));
      }
  }
  const d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) for (let c = 0; c < 4; c++) d[i * 4 + c] = Math.max(0, Math.min(255, lay[c][i] * 255));
  texT = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  texT.wrapS = texT.wrapT = THREE.RepeatWrapping;
  texT.magFilter = THREE.LinearFilter;
  texT.minFilter = THREE.LinearMipmapLinearFilter;
  texT.generateMipmaps = true;
  texT.anisotropy = 4;
  texT.needsUpdate = true;
  return texT;
}

const V_PARS = /* glsl */ `
attribute vec4 aF;
attribute vec4 aFlow;
varying vec3 vCP;
varying vec3 vCN;
varying vec4 vCF;
varying vec4 vCL;
`;
const V_BEGIN = (shell: boolean) => /* glsl */ `
#include <begin_vertex>
vCP = position; vCN = normal; vCF = aF; vCL = aFlow;
${
  shell
    ? `{ float h = aFlow.w; float L = color.a * uFur;
  transformed += normal * (L * h * 0.8) + (aFlow.xyz * 0.9 + vec3(0.0, -0.25, 0.0)) * (L * h * h); }`
    : ''
}
`;
const F_PARS = /* glsl */ `
varying vec3 vCP;
varying vec3 vCN;
varying vec4 vCF;
varying vec4 vCL;
uniform sampler2D uTex;
uniform float uScl;
uniform float uHurt;
uniform float uGlowK;
float cR; float cMe; float cH; float cEye; float cRim;
vec3 cSky() {
#if NUM_HEMI_LIGHTS > 0
  return hemisphereLights[0].skyColor * 0.5;
#else
  return ambientLightColor * 0.35 + 0.02;
#endif
}
/* amostra pelos três lados, com o desenho virado para onde o pelo corre */
vec4 lay(vec2 uv, vec2 f, vec2 dx, vec2 dy) {
  float m = smoothstep(0.38, 0.62, abs(f.y) / (abs(f.x) + abs(f.y) + 1e-4));
  vec4 a = textureGrad(uTex, uv, dx, dy);
#ifdef FINE
  vec4 b = textureGrad(uTex, uv.yx + 0.37, dx.yx, dy.yx);
  return mix(a, b, m);
#else
  return m > 0.5 ? textureGrad(uTex, uv.yx + 0.37, dx.yx, dy.yx) : a;
#endif
}
vec4 tri(float s) {
  vec3 p = vCP * s; vec3 dx = dFdx(p); vec3 dy = dFdy(p);
  vec3 w = abs(normalize(vCN)); vec3 f = vCL.xyz;
#ifdef FINE
  w = pow(w, vec3(5.0)); w /= w.x + w.y + w.z;
  vec4 r = vec4(0.0);
  if (w.x > 0.04) r += w.x * lay(p.zy, f.zy, dx.zy, dy.zy);
  if (w.y > 0.04) r += w.y * lay(p.zx, f.zx, dx.zx, dy.zx);
  if (w.z > 0.04) r += w.z * lay(p.yx, f.yx, dx.yx, dy.yx);
  return r;
#else
  if (w.x >= w.y && w.x >= w.z) return lay(p.zy, f.zy, dx.zy, dy.zy);
  if (w.y >= w.z) return lay(p.zx, f.zx, dx.zx, dy.zx);
  return lay(p.yx, f.yx, dx.yx, dy.yx);
#endif
}
`;
const EYE = /* glsl */ `
  float ea = acos(clamp(dot(normalize(vCN), normalize(vCL.xyz)), -1.0, 1.0));
  float ir = ea / (vCF.x * 0.95 + 0.05);
  vec3 eT = normalize(cross(vCL.xyz, vec3(0.0, 1.0, 0.01)));
  vec3 eB = cross(eT, vCL.xyz);
  float an = atan(dot(vCN, eB), dot(vCN, eT));
  float ray = 0.75 + 0.25 * sin(an * 23.0 + sin(an * 7.0) * 2.0) * smoothstep(0.35, 0.7, ir);
  vec3 iris = vColor.rgb * ray * mix(1.45, 0.75, smoothstep(0.45, 0.95, ir));
  iris = mix(vec3(0.008), iris, smoothstep(0.42, 0.5, ir));
  iris = mix(iris, vColor.rgb * 0.12, smoothstep(0.84, 0.97, ir));
  vec3 white = mix(vec3(0.74, 0.7, 0.64) * (1.0 - 0.45 * smoothstep(1.4, 2.4, ir)), vec3(0.05, 0.035, 0.03), step(0.7, vCF.x));
  col = mix(iris, white, smoothstep(0.97, 1.05, ir));
`;
const COLOR = (kind: SkinKind, shell: boolean) => /* glsl */ `
#include <color_fragment>
{
  cEye = step(0.9, vCF.y); float hard = step(0.25, vCF.y) * (1.0 - cEye);
  float skin = 1.0 - cEye - hard;
  vec3 col = vColor.rgb; float fur = vColor.a;
  cR = vCF.x; cMe = hard * vCF.w; cH = 0.0; cRim = 0.0;
  vec4 d = tri(uScl);
  ${kind === 'fur' ? 'float bl = d.b;' : 'float bl = tri(uScl * 0.23).b;'}
  if (cEye > 0.5) { ${EYE} cR = 0.07; }
  else {
    col *= mix(1.0, 0.8 + 0.4 * bl, skin);
    ${
      kind === 'fur'
        ? /* glsl */ `
    float st = mix(d.b * 0.5 + 0.25, d.r, clamp(fur * 6.0, 0.0, 1.0));
    col *= mix(1.0, 0.5 + 0.85 * st, skin * clamp(0.35 + fur * 3.0, 0.0, 1.0));
    cH = st * 0.0045 * skin * clamp(fur * 5.0, 0.12, 1.0);
    cR = mix(cR, 0.78 - 0.2 * st, skin * clamp(fur * 5.0, 0.0, 1.0));
    cRim = skin * clamp(fur * 4.0, 0.0, 1.0);`
        : kind === 'shell'
          ? /* glsl */ `
    float gr = d.a;
    col *= mix(1.0, 0.62 + 0.55 * gr, skin * vCF.x);
    col = mix(col, col * 1.35 + 0.05, skin * smoothstep(0.7, 0.98, gr) * vCF.x);
    cH = gr * 0.0055 * skin * vCF.x;
    cR = mix(cR, clamp(0.24 + 0.3 * vCF.x + 0.22 * (1.0 - gr) + 0.12 * bl, 0.05, 1.0), skin);`
          : /* glsl */ `
    float gr = d.a * 0.6 + d.b * 0.4;
    col *= mix(1.0, 0.84 + 0.3 * gr, skin);
    cH = gr * 0.0022 * skin * vCF.x;
    cR = mix(cR, clamp(0.2 + 0.35 * vCF.x + 0.12 * (gr - 0.5), 0.05, 1.0), skin);`
    }
    ${
      shell
        ? /* glsl */ `
    float h = vCL.w;
    float tip = tri(uScl * 1.9).g;
    if (fur < 0.05 || tip < 0.1 + h * 0.8) discard;
    col *= 0.62 + 0.62 * h;`
        : kind === 'fur'
          ? 'col *= mix(1.0, UNDER, clamp(fur * 5.0, 0.0, 1.0) * skin);'
          : ''
    }
  }
  col *= mix(1.0, vCF.z, 0.8);
  col = mix(col, vec3(0.95, 0.2, 0.14), uHurt * 0.55);
  diffuseColor.rgb = col * diffuse;
}
`;
const BUMP = /* glsl */ `
#include <normal_fragment_maps>
{
  vec3 sx = dFdx(-vViewPosition); vec3 sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal); vec3 r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  normal = normalize(abs(det) * normal - sign(det) * (dFdx(cH) * r1 + dFdy(cH) * r2));
}
`;
/** contorno de pelo contra a luz, brilho úmido do olho, brilho próprio */
const EMI = /* glsl */ `
#include <emissivemap_fragment>
{
  vec3 V = normalize(vViewPosition);
  float nv = clamp(dot(V, normal), 0.0, 1.0);
  totalEmissiveRadiance += diffuseColor.rgb * cSky() * cRim * pow(1.0 - nv, 2.6) * 1.1;
  if (cEye > 0.5) {
    vec3 R = reflect(-V, normal);
    float g1 = smoothstep(0.955, 0.975, dot(R, normalize(vec3(0.35, 0.72, 0.6))));
    float g2 = smoothstep(0.97, 0.99, dot(R, normalize(vec3(-0.5, -0.25, 0.8)))) * 0.25;
    totalEmissiveRadiance += (cSky() * 1.5 + 0.1) * (g1 + g2);
  }
  totalEmissiveRadiance += diffuseColor.rgb * uGlowK;
}
`;
const IBL = /* glsl */ `
#include <lights_fragment_maps>
#if defined( RE_IndirectSpecular )
  radiance *= cSky();
  iblIrradiance *= 0.0;
#endif
`;

/** blocos da pele leve (Phong, uma amostra) para quem tem shader de movimento próprio: bichos em lote do Mundo.
 *  O brilho próprio de cada vértice vem no 4º valor de aFlow. */
export function skinChunks(kind: SkinKind, scale: number, sh: { uniforms: Record<string, THREE.IUniform>; fragmentShader: string }): string {
  sh.uniforms.uTex = { value: detail() };
  sh.uniforms.uScl = { value: scale };
  sh.uniforms.uHurt = { value: 0 };
  sh.uniforms.uGlowK = { value: 0 };
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <lights_phong_pars_fragment>', '#include <lights_phong_pars_fragment>\n#define UNDER 1.0\n' + F_PARS)
    .replace('#include <color_fragment>', COLOR(kind, false))
    .replace('#include <specularmap_fragment>', 'float specularStrength = (1.0 - cR) * (1.0 - cR) * 0.6;')
    .replace('#include <emissivemap_fragment>', EMI + '\ntotalEmissiveRadiance += diffuseColor.rgb * max(0.0, vCL.w) * 1.2;');
  return V_PARS;
}

export interface SkinMat {
  mat: THREE.Material;
  shell: THREE.Material | null;
  hurt: { value: number };
  dispose(): void;
}
/** `q`: 0 Mínimo/Baixo (Phong, uma amostra) · 1 Médio/Alto */
export function skinMat(o: SkinO, q: 0 | 1): SkinMat {
  const hurt = { value: 0 };
  const uni = (sh: { uniforms: Record<string, THREE.IUniform> }) => {
    sh.uniforms.uTex = { value: detail() };
    sh.uniforms.uScl = { value: o.scale };
    sh.uniforms.uHurt = hurt;
    sh.uniforms.uFur = { value: o.furLen ?? 0 };
    sh.uniforms.uGlowK = { value: o.glow ?? 0 };
  };
  const mk = (shell: boolean): THREE.Material => {
    if (q === 0) {
      const m = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 30, specular: 0xffffff });
      m.onBeforeCompile = (sh) => {
        uni(sh);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + V_PARS).replace('#include <begin_vertex>', V_BEGIN(false));
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <lights_phong_pars_fragment>', '#include <lights_phong_pars_fragment>\n#define UNDER 1.0\n' + F_PARS)
          .replace('#include <color_fragment>', COLOR(o.kind, false))
          .replace('#include <specularmap_fragment>', 'float specularStrength = (1.0 - cR) * (1.0 - cR) * 0.6;')
          .replace('#include <emissivemap_fragment>', EMI);
      };
      m.customProgramCacheKey = () => 'bicho-lo-' + o.kind;
      return m;
    }
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMap: skyEnv() });
    m.onBeforeCompile = (sh) => {
      uni(sh);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + V_PARS + 'uniform float uFur;\n').replace('#include <begin_vertex>', V_BEGIN(shell));
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n#define FINE\n#define UNDER ${o.furLen ? '0.8' : '1.0'}\n` + F_PARS)
        .replace('#include <color_fragment>', COLOR(o.kind, shell))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = cR;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = cMe;')
        .replace('#include <normal_fragment_maps>', BUMP)
        .replace('#include <emissivemap_fragment>', EMI)
        .replace('#include <lights_fragment_maps>', IBL);
    };
    m.customProgramCacheKey = () => 'bicho-hi-' + o.kind + (shell ? '-pelo' : '') + (o.furLen ? 1 : 0);
    return m;
  };
  const mat = mk(false);
  const shell = q === 1 && o.kind === 'fur' && o.furLen ? mk(true) : null;
  return {
    mat,
    shell,
    hurt,
    dispose() {
      mat.dispose();
      shell?.dispose();
    },
  };
}
