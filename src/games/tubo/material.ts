/* ============================================================
 *  MATERIAL DO TUBO — fibra de vidro brilhante de toboágua, com janelas de verdade para o céu.
 *  Tudo sai de (ângulo, metro): faixas em espiral (é por elas que o olho sente o giro e a velocidade), água correndo no
 *  fundo, janelas com a espessura da parede (paralaxe) e o sol que entra por elas e desenha a mancha de luz no lado oposto.
 *  As setas verdes do caminho e a sombra do Bloop também são desenhadas aqui: ficam coladas na superfície, sem piscar.
 *  Níveis: Mínimo/Baixo = luz simples, sem relevo; Médio/Alto = relevo, espessura da janela, reflexo do ambiente.
 * ============================================================ */
import * as THREE from 'three';
import { dataTex, fbm2, vnoise2 } from '../../3d/gfx/noise';
import type { Tier } from '../../core/quality';
import { RAIO } from './regras';

/** período (m) de todos os desenhos: o shader conta os metros a partir de um múltiplo dele (sem perder precisão longe) */
export const PERIODO = 96;

/** relevo (rg), manchas (b) e riscos (a), repetindo sem emenda */
function ruido(n: number): THREE.DataTexture {
  const h = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = fbm2((x / n) * 8, (y / n) * 8, 4, 8, 5);
  const d = new Uint8Array(n * n * 4);
  const at = (x: number, y: number) => h[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      const k = n * 0.05;
      d[i] = 128 + Math.max(-1, Math.min(1, (at(x - 1, y) - at(x + 1, y)) * k)) * 127;
      d[i + 1] = 128 + Math.max(-1, Math.min(1, (at(x, y - 1) - at(x, y + 1)) * k)) * 127;
      d[i + 2] = at(x, y) * 255;
      d[i + 3] = vnoise2((x / n) * 32, (y / n) * 4, 0, 9) * 255;
    }
  // os riscos (canal a) fecham na borda por mistura dos dois lados
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const fx = x / n;
      const fy = y / n;
      const r = (px: number, py: number) => vnoise2(px * 32, py * 4, 0, 9);
      const v = (r(fx, fy) * (1 - fx) + r(fx - 1, fy) * fx) * (1 - fy) + (r(fx, fy - 1) * (1 - fx) + r(fx - 1, fy - 1) * fx) * fy;
      d[(y * n + x) * 4 + 3] = v * 255;
    }
  const t = dataTex(d, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

const VS_P = /* glsl */ `
attribute float aA; attribute float aS; attribute vec3 aT; attribute vec3 cA; attribute vec3 cB;
uniform float uS0;
varying highp vec2 vAS; varying vec3 vTg; varying vec3 vCA; varying vec3 vCB; varying highp vec3 vWP;
#include <common>`;
const VS_M = /* glsl */ `
#include <begin_vertex>
vAS = vec2(aA, aS - uS0); vTg = normalMatrix * aT; vCA = cA; vCB = cB; vWP = position;`;

const FS_P = /* glsl */ `
varying highp vec2 vAS; varying vec3 vTg; varying vec3 vCA; varying vec3 vCB; varying highp vec3 vWP;
uniform sampler2D uN; uniform highp float uT; uniform vec3 uSolL; uniform vec3 uSolW; uniform vec3 uSolC;
uniform vec3 uAlto; uniform vec3 uHor; uniform vec3 uMar; uniform highp vec4 uG[3]; uniform highp vec4 uH; uniform vec3 uRef;
#define RT ${RAIO.toFixed(3)}
#define PIX 3.14159265
float volta(float a){ return mod(a + PIX, 2.0 * PIX) - PIX; }
float caixa(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
/* distância (m) até a borda da janela mais perto: negativa = vidro */
float janela(vec2 p){
  float a = volta(p.x);
  float s1 = mod(p.y, 16.0) - 8.0;
  float d = caixa(vec2((PIX - abs(a)) * RT, s1), vec2(2.5, 5.2), 1.7);
  float s2 = mod(p.y + 8.0, 16.0) - 8.0;
  return min(d, length(vec2((abs(a) - 1.72) * RT, s2)) - 1.15);
}
vec3 ceu(vec3 d){
  float y = max(d.y, 0.0);
  vec3 c = mix(uHor, uAlto, pow(min(1.0, y * 1.7), 0.5));
  float sd = max(dot(d, uSolW), 0.0);
  vec2 cu = d.xz / (y + 0.2) * 0.1 + vec2(uT * 0.0015, 0.0);
  float n = texture2D(uN, cu).b * 0.62 + texture2D(uN, cu * 2.7 + 0.3).b * 0.38;
  float nu = smoothstep(0.53, 0.68, n) * smoothstep(0.03, 0.2, d.y);
  c = mix(c, mix(uAlto * 0.35 + uHor * 0.42, vec3(0.86), smoothstep(0.55, 0.74, n)), nu * 0.9);
  c += uSolC * (pow(sd, 900.0) * 5.0 + pow(sd, 40.0) * 0.16);
  /* mar com faixas de vento e ilhas no horizonte */
  float fd = clamp(-d.y * 4.0, 0.0, 1.0);
  vec2 mu = d.xz / (0.06 - min(d.y, 0.0)) * 0.11;
  vec3 m = mix(mix(uMar, uHor, 0.45), uMar * 0.62, sqrt(fd));
  m += uHor * 0.2 * smoothstep(0.56, 0.7, texture2D(uN, mu + uT * 0.004).b) * smoothstep(0.03, 0.2, fd);
  c = mix(m, c, smoothstep(-0.006, 0.006, d.y));
  float az = atan(d.x, -d.z);
  float ih = 0.2 * smoothstep(0.42, 0.72, texture2D(uN, vec2(az * 0.29, 0.31)).b) + 0.018 * texture2D(uN, vec2(az * 1.7, 0.6)).b - 0.02;
  float il = smoothstep(0.004, -0.004, d.y - ih) * smoothstep(-0.012, -0.006, d.y);
  vec3 ic = mix(vec3(0.05, 0.22, 0.12), vec3(0.16, 0.36, 0.14), texture2D(uN, vec2(az * 2.3, d.y * 5.0)).b);
  ic = mix(vec3(0.75, 0.62, 0.38), ic, smoothstep(0.0, 0.014, d.y));
  return mix(c, mix(ic, uHor, 0.22), il);
}
#include <common>`;

const FS_COR = /* glsl */ `
#include <color_fragment>
highp float fA = vAS.x; highp float fS = vAS.y;
vec3 tN = normalize(vNormal); vec3 tS = normalize(vTg); vec3 tA = normalize(cross(tS, tN));
vec3 brilho = vec3(0.0);
float molhado = 0.0, liso = 0.24;
/* faixas em espiral, com filete claro entre elas */
float hx = fA / (2.0 * PIX) * 2.0 + fS / 24.0;
float hf = fwidth(hx) * 1.5 + 0.002;
float tri = abs(fract(hx) - 0.5) * 2.0;
vec3 base = mix(vCA, vCB, smoothstep(0.5 - hf, 0.5 + hf, tri));
base = mix(base, vec3(0.88), 0.8 * (1.0 - smoothstep(0.03, 0.03 + hf * 2.0, abs(tri - 0.5))));
vec4 nz = texture2D(uN, vec2(fA / (2.0 * PIX) * 6.0, fS / 4.0));
base *= 0.93 + nz.b * 0.14;
/* água correndo no fundo */
vec4 ag = texture2D(uN, vec2(fA / (2.0 * PIX) * 5.0, fS / 12.0 - uT * 0.75));
vec4 ag2 = texture2D(uN, vec2(fA / (2.0 * PIX) * 9.0 + 0.37, fS / 8.0 - uT * 1.1));
float beira = abs(fA) - 0.62 - (ag.b - 0.5) * 0.34;
molhado = 1.0 - smoothstep(-0.03, 0.03, beira);
float espuma = molhado * (smoothstep(-0.13, 0.0, beira) * smoothstep(0.52, 0.85, ag2.a + 0.08) * 0.95 + smoothstep(0.8, 0.95, ag.a * 0.6 + ag2.b * 0.5) * 0.5);
base = mix(base, mix(base * vec3(0.25, 0.66, 0.85), vec3(0.0, 0.2, 0.42), 0.72) * (0.8 + 0.4 * ag2.b), molhado * 0.96);
base = mix(base, vec3(0.72, 0.86, 0.92), clamp(espuma, 0.0, 1.0) * 0.6);
brilho += vec3(0.0, 0.055, 0.12) * molhado * (1.0 - espuma * 0.6);
liso = mix(liso, 0.07 + espuma * 0.4, molhado);
/* anéis à frente: encontro da parede com o tubo e setas verdes até o caminho livre */
float oc = 1.0;
for (int i = 0; i < 3; i++) {
  highp vec4 g = uG[i];
  float q = g.x - fS;
  oc *= 1.0 - 0.42 * g.w * (1.0 - smoothstep(0.35, 1.5, abs(q)));
  float da = abs(volta(fA - g.y));
  float dentro = 1.0 - smoothstep(g.z * 0.82, g.z * 0.86, da);
  float fase = fract((q - da * RT * 0.55) / 3.2 + uT * 1.5);
  float ff = clamp(fwidth(q) * 0.35, 0.01, 0.3);
  float seta = smoothstep(0.16 - ff, 0.16 + ff, fase) * (1.0 - smoothstep(0.56 - ff, 0.56 + ff, fase));
  float vis = g.w * dentro * smoothstep(0.8, 2.0, q) * (1.0 - smoothstep(15.0, 19.0, q));
  base = mix(base, vec3(0.0, 0.26, 0.05), seta * vis);
  brilho += vec3(0.0, 0.15, 0.025) * seta * vis;
  base = mix(base, vec3(0.85), vis * smoothstep(0.62, 0.66, fase) * (1.0 - smoothstep(0.72, 0.76, fase)) * 0.7);
}
/* luz do sol que entrou pela janela e bateu deste lado */
vec2 pr = vec2(sin(fA), -cos(fA)) * RT;
float lk = max(dot(uSolL.xy, uSolL.xy), 0.02);
float lt = -2.0 * dot(pr, uSolL.xy) / lk;
vec2 pq = pr + lt * uSolL.xy;
float mancha = lt > 0.0 ? 1.0 - smoothstep(-0.3, 0.16, janela(vec2(atan(pq.x, -pq.y), fS + lt * uSolL.z))) : 0.0;
float ndl = max(-dot(pr / RT, uSolL.xy), 0.0);
/* janela: borracha da moldura, espessura da parede e o céu lá fora */
float jd = janela(vec2(fA, fS));
float jf = fwidth(jd) + 0.002;
float moldura = 1.0 - smoothstep(0.3 - jf, 0.3 + jf, jd);
float vidro = 1.0 - smoothstep(-jf, jf, jd);
base = mix(base, vec3(0.8, 0.84, 0.88), moldura);
liso = mix(liso, 0.3, moldura);
oc *= 1.0 - 0.35 * (1.0 - vidro) * (1.0 - smoothstep(0.3, 0.62, jd)) * smoothstep(0.24, 0.32, jd);
if (vidro > 0.003) {
  vec3 dirW = normalize(vWP - cameraPosition);
  vec3 fora = ceu(dirW);
  float bv = vidro;
  #if RICO == 1
  vec3 rd = -normalize(vViewPosition);
  vec2 des = vec2(dot(rd, tA) / RT, dot(rd, tS)) * 0.42 / max(-dot(rd, tN), 0.14);
  float jd2 = janela(vec2(fA, fS) + des);
  float v2 = 1.0 - smoothstep(-jf * 1.5, jf * 1.5, jd2);
  vec3 lado = vec3(0.86, 0.9, 0.94) * (0.35 + 0.5 * smoothstep(0.5, 0.0, jd2));
  fora = mix(lado * mix(uHor, vec3(1.0), 0.5), fora, v2);
  /* reflexo inclinado do vidro */
  float rf = smoothstep(0.52, 0.56, fract((fA * RT + fS) / 7.0)) * (1.0 - smoothstep(0.7, 0.74, fract((fA * RT + fS) / 7.0)));
  fora += vec3(0.035) * rf * v2;
  #endif
  brilho = mix(brilho, fora, bv);
  base *= 1.0 - bv;
  liso = mix(liso, 0.06, bv);
  mancha *= 1.0 - bv;
}
/* sombra de contato do Bloop */
{ vec2 h = vec2(volta(fA - uH.x) * RT, (fS - uH.y) * 0.9); float so = 1.0 - uH.z * (1.0 - smoothstep(0.55, 1.55, length(h))); base *= so; brilho *= so; }
diffuseColor.rgb = base;`;

const FS_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
#if RICO == 1
{
  vec2 r1 = (nz.rg - 0.5) * 0.05 * (1.0 - molhado) + (ag.rg + ag2.rg - 1.0) * 0.42 * molhado;
  /* degrau arredondado da moldura */
  if (jd > -0.05 && jd < 0.4) {
    float e = 0.05;
    vec2 gr = vec2(janela(vec2(fA + e / RT, fS)) - jd, janela(vec2(fA, fS + e)) - jd) / e;
    r1 = gr * (smoothstep(0.18, 0.32, jd) - (1.0 - smoothstep(0.0, 0.12, jd))) * 0.8;
  }
  normal = normalize(normal + (tA * r1.x + tS * r1.y) * (1.0 - vidro));
}
#endif`;

const FS_LUZ = /* glsl */ `
#include <lights_fragment_end>
/* a luz direta só existe onde o sol passou por uma janela */
reflectedLight.directDiffuse = uSolC * (ndl * mancha * 0.42) * material.diffuseColor;
reflectedLight.directSpecular *= 0.0;
/* visto de raspão o plástico viraria espelho branco: o reflexo fica só como um lustro */
reflectedLight.indirectSpecular *= 0.22 + 0.3 * vidro;
reflectedLight.indirectDiffuse *= oc;
/* claridade das janelas e da cor do tubo rebatida */
reflectedLight.indirectDiffuse += material.diffuseColor * uRef * (0.55 + 0.45 * smoothstep(9.0, 0.0, jd)) * oc;`;

export interface TuboUniforms {
  uS0: THREE.IUniform<number>;
  uN: THREE.IUniform<THREE.Texture>;
  uT: THREE.IUniform<number>;
  uSolL: THREE.IUniform<THREE.Vector3>;
  uSolW: THREE.IUniform<THREE.Vector3>;
  uSolC: THREE.IUniform<THREE.Color>;
  uAlto: THREE.IUniform<THREE.Color>;
  uHor: THREE.IUniform<THREE.Color>;
  uMar: THREE.IUniform<THREE.Color>;
  uRef: THREE.IUniform<THREE.Color>;
  uG: THREE.IUniform<THREE.Vector4[]>;
  uH: THREE.IUniform<THREE.Vector4>;
}

export function materialDoTubo(tier: Tier): { mat: THREE.Material; u: TuboUniforms } {
  const rico = tier >= 2;
  const u: TuboUniforms = {
    uS0: { value: 0 },
    uN: { value: ruido(rico ? 256 : 128) },
    uT: { value: 0 },
    uSolL: { value: new THREE.Vector3(0.4, 0.8, 0.3) },
    uSolW: { value: new THREE.Vector3(0.4, 0.8, -0.3).normalize() },
    uSolC: { value: new THREE.Color('#fff') },
    uAlto: { value: new THREE.Color() },
    uHor: { value: new THREE.Color() },
    uMar: { value: new THREE.Color() },
    uRef: { value: new THREE.Color() },
    uG: { value: [0, 1, 2].map(() => new THREE.Vector4(1e4, 0, 1, 0)) },
    uH: { value: new THREE.Vector4() },
  };
  u.uN.value.anisotropy = [1, 2, 4, 8][tier];
  const mat = rico ? new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0, envMapIntensity: 0.34 }) : new THREE.MeshLambertMaterial();
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.defines = { ...(sh.defines ?? {}), RICO: rico ? 1 : 0 };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VS_P).replace('#include <begin_vertex>', VS_M);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', FS_P)
      .replace('#include <color_fragment>', FS_COR)
      .replace('#include <normal_fragment_maps>', FS_NORMAL)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = liso;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += brilho;')
      .replace('#include <lights_fragment_end>', FS_LUZ);
  };
  mat.customProgramCacheKey = () => 'tubo-' + (rico ? 1 : 0);
  return { mat, u };
}
