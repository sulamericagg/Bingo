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
import { ZONES } from './zones';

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
uniform vec3 uAlto[2]; uniform vec3 uHor[2]; uniform vec3 uMar[2]; uniform vec4 uAg[2]; uniform vec2 uBT; uniform highp float uBS; uniform highp float uAnd; uniform highp vec4 uG[3]; uniform highp vec4 uH; uniform vec3 uRef;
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
  /* perto do portal o tubo é fechado: a troca de bioma fica escondida atrás do anel */
  return max(min(d, length(vec2((abs(a) - 1.72) * RT, s2)) - 1.15), 2.0 - abs(p.y - uBS));
}
highp float h21(highp vec2 p){ highp vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
/* traço de meia largura w, com borda macia f */
float traco(float d, float w, float f){ return 1.0 - smoothstep(w - f, w + f, abs(d)); }
/* cores do bioma deste lado do portal */
vec3 gAlto; vec3 gHor; vec3 gMar;
/* coluna do horizonte: x = posição dentro da coluna (rad), y = sorteio, z = número */
vec3 col(highp float u, float n){ highp float x = u * n; highp float i = mod(floor(x), n); return vec3((fract(x) - 0.5) * 6.28318 / n, h21(vec2(i, n)), i); }
/* o lado de fora de cada bioma; u anda devagar com a descida: o que está perto corre mais que o que está longe */
vec3 ceu(vec3 d, float t){
  float y = max(d.y, 0.0);
  float dy = d.y;
  highp float az = atan(d.x, -d.z);
  highp float u = az / 6.2831853 + 0.5;
  float e = 0.004;
  vec3 c = mix(gHor, gAlto, pow(min(1.0, y * 1.7), 0.5));
  float sd = max(dot(d, uSolW), 0.0);
  vec2 cu = d.xz / (y + 0.2) * 0.1 + vec2(uT * 0.0015, 0.0);
  float n = texture2D(uN, cu).b * 0.62 + texture2D(uN, cu * 2.7 + 0.3).b * 0.38;
  float rel = texture2D(uN, vec2(az * 0.29, 0.31)).b;
  float fino = texture2D(uN, vec2(az * 1.7, dy * 3.0 + 0.6)).b;
  if (t < 4.5) {
    float nu = smoothstep(0.53, 0.68, n) * smoothstep(0.03, 0.2, dy);
    c = mix(c, mix(gAlto * 0.35 + gHor * 0.42, t > 2.5 && t < 3.5 ? vec3(0.95, 0.7, 0.86) : vec3(0.86), smoothstep(0.55, 0.74, n)), nu * 0.9);
    c += uSolC * (pow(sd, 900.0) * 5.0 + pow(sd, 40.0) * 0.16);
  } else if (t < 5.5 || t > 8.5) {
    /* estrelas e nebulosa */
    highp vec2 g = vec2(u * 110.0, dy * 26.0);
    float h = h21(floor(g));
    vec2 k = fract(g) - 0.5;
    c += vec3(0.9, 0.95, 1.0) * step(0.86, h) * smoothstep(0.2, 0.0, length(k * vec2(1.0, 1.5))) * (0.5 + 0.5 * sin(uT * 2.0 + h * 90.0)) * smoothstep(0.05, 0.2, dy + (t > 8.5 ? 1.0 : 0.0));
    if (t > 8.5) c += mix(vec3(0.35, 0.08, 0.5), vec3(0.05, 0.3, 0.6), fino) * smoothstep(0.45, 0.8, n) * 0.7;
  }
  if (t < 1.5) {
    /* mar com faixas de vento; ilhas (Caramelo) e palmeiras (Lagoa) */
    float fd = clamp(-dy * 4.0, 0.0, 1.0);
    vec2 mu = d.xz / (0.06 - min(dy, 0.0)) * 0.11;
    vec3 m = mix(mix(gMar, gHor, 0.45), gMar * 0.62, sqrt(fd));
    m += gHor * 0.2 * smoothstep(0.56, 0.7, texture2D(uN, mu + uT * 0.004).b) * smoothstep(0.03, 0.2, fd);
    c = mix(m, c, smoothstep(-0.006, 0.006, dy));
    float ih = 0.2 * smoothstep(0.42, 0.72, rel) + 0.018 * fino - 0.02;
    float il = smoothstep(e, -e, dy - ih) * smoothstep(-0.012, -0.006, dy);
    vec3 ic = mix(vec3(0.05, 0.22, 0.12), vec3(0.16, 0.36, 0.14), texture2D(uN, vec2(az * 2.3, dy * 5.0)).b);
    ic = mix(vec3(0.75, 0.62, 0.38), ic, smoothstep(0.0, 0.014, dy));
    c = mix(c, mix(ic, gHor, 0.22), il);
    if (t > 0.5) {
      vec3 k = col(u + uAnd, 13.0);
      float H = 0.22 + k.y * 0.26;
      float x = k.x + (k.y - 0.5) * 0.12 - (k.y - 0.5) * 1.6 * y * y;
      float tr = traco(x, 0.011, e) * step(dy, H) * step(-0.02, dy);
      vec2 p = vec2(x, dy - H);
      float a = atan(p.x, p.y);
      float fo = smoothstep(e, -e, length(p) - (0.05 + 0.13 * pow(abs(cos(a * 3.5)), 0.7)) * (1.0 - 0.35 * step(1.9, abs(a))));
      c = mix(c, vec3(0.24, 0.15, 0.08), tr);
      c = mix(c, mix(vec3(0.03, 0.2, 0.13), vec3(0.1, 0.36, 0.2), clamp(p.y * 6.0 + 0.5, 0.0, 1.0)), fo);
    }
    return c;
  }
  c = mix(gMar, c, smoothstep(-0.05, 0.02, dy));
  if (t < 2.5) {
    /* Selva: duas filas de troncos na bruma, copa e mato */
    for (int i = 0; i < 2; i++) {
      float q = float(i);
      vec3 k = col(u + uAnd * (0.5 + q * 0.8) + q * 0.37, 17.0 - q * 6.0);
      float tr = traco(k.x + sin(dy * 7.0 + k.y * 9.0) * 0.02, 0.022 + 0.03 * k.y + q * 0.014, e * 2.0);
      float co = smoothstep(-0.02, 0.02, dy - 0.5 + q * 0.06 + (fino - 0.5) * 0.7 + (rel - 0.5) * 0.4) + smoothstep(0.02, -0.02, dy - 0.02 - (fino - 0.4) * 0.3);
      vec3 cc = mix(vec3(0.24, 0.32, 0.2), vec3(0.035, 0.085, 0.05), q);
      c = mix(c, mix(cc, vec3(0.2, 0.15, 0.09) * (1.2 - q * 0.6), 0.6), tr);
      c = mix(c, cc * (0.7 + fino * 0.7), clamp(co, 0.0, 1.0) * 0.96);
    }
  } else if (t < 3.5) {
    /* Doces: morros de sorvete e pirulitos */
    float H = 0.12 + 0.07 * sin(az * 5.0) + 0.04 * sin(az * 13.0 + 1.0);
    vec3 k = col(u + uAnd, 12.0);
    float P = 0.26 + 0.2 * k.y;
    vec2 p = vec2(k.x, dy - P);
    float r = length(p);
    float R = 0.085 + 0.04 * k.y;
    vec3 pc = mix(vec3(0.3, 0.5, 1.0), vec3(1.0, 0.72, 0.15), step(0.5, k.y));
    c = mix(c, vec3(0.95), traco(k.x, 0.008, e) * step(dy, P));
    c = mix(c, mix(pc, vec3(1.0, 0.96, 0.9), smoothstep(-0.2, 0.2, sin(atan(p.x, p.y) * 3.0 + r * 70.0))), smoothstep(e, -e, r - R));
    vec3 mo = mix(vec3(0.72, 0.5, 0.95), vec3(1.0, 0.86, 0.93), smoothstep(-0.04, 0.0, dy - H + (rel - 0.5) * 0.12));
    c = mix(c, mo, smoothstep(e, -e, dy - H));
  } else if (t < 4.5) {
    /* Gelo: aurora e montanhas com neve */
    float au = sin(az * 4.0 + sin(az * 9.0 + uT * 0.3) * 0.7);
    c += mix(vec3(0.05, 0.4, 0.5), vec3(0.35, 0.15, 0.6), clamp(dy * 1.5, 0.0, 1.0)) * traco(dy - 0.52 - au * 0.09, 0.05, 0.05) * 0.8;
    for (int i = 0; i < 2; i++) {
      float q = float(i);
      vec3 k = col(u + uAnd * (0.3 + q * 0.4) + q * 0.43, 9.0 + q * 4.0);
      float H = (0.5 - q * 0.16) * (0.55 + 0.45 * k.y) * (1.0 - abs(k.x) / 6.28318 * (9.0 + q * 4.0) * 1.6) + (fino - 0.5) * 0.05;
      vec3 mc = mix(vec3(0.16, 0.28, 0.5), vec3(0.88, 0.94, 1.0), smoothstep(-0.02, 0.02, dy - H * 0.55 + (fino - 0.5) * 0.12)) * (k.x > 0.0 ? 0.72 : 1.0);
      c = mix(c, mix(mc, gHor, 0.35 - q * 0.25), smoothstep(e, -e, dy - H));
    }
  } else if (t < 5.5) {
    /* Cidade: prédios com janelas acesas */
    for (int i = 0; i < 2; i++) {
      float q = float(i);
      float N = 46.0 - q * 20.0;
      vec3 k = col(u + uAnd * (0.4 + q * 0.6), N);
      float H = 0.1 + (0.5 - q * 0.12) * k.y * k.y;
      float L = 3.14159 / N * (0.7 + 0.28 * fract(k.y * 7.0));
      vec2 g = vec2(k.x * 70.0, dy * 62.0);
      float ac = step(0.52, h21(floor(g) + k.z * 7.0 + q * 91.0)) * step(0.25, fract(g.x)) * step(0.35, fract(g.y));
      vec3 lz = mix(vec3(1.0, 0.72, 0.28), vec3(0.4, 0.8, 1.0), step(0.8, k.y));
      c = mix(c, mix(vec3(0.07, 0.08, 0.2), vec3(0.02, 0.025, 0.07), q) + lz * ac * (0.45 + q * 0.4), smoothstep(e, -e, dy - H) * traco(k.x, L, e));
    }
  } else if (t < 6.5) {
    /* Fundo do Mar: raios de luz, peixes e algas */
    c += vec3(0.25, 0.6, 0.65) * smoothstep(0.45, 0.8, texture2D(uN, vec2(az * 0.7 + dy * 0.2 + uT * 0.004, 0.2)).b) * y * 0.8;
    for (int i = 0; i < 2; i++) {
      float q = float(i);
      vec3 k = col(u + uAnd * 0.5 + uT * (0.006 + q * 0.005) + q * 0.3, 13.0 - q * 5.0);
      vec2 p = vec2(k.x, dy - 0.12 - 0.5 * k.y) / (0.06 + 0.045 * q);
      float co = length(p * vec2(1.0, 2.0)) - 1.0;
      float ca = max(abs(p.y) - (p.x - 0.75) * 0.75, abs(p.x - 1.1) - 0.34);
      vec3 pc = mix(vec3(1.0, 0.62, 0.1), vec3(0.85, 0.9, 1.0), step(0.5, fract(k.y * 5.0)));
      pc = mix(pc, vec3(0.05, 0.08, 0.2), step(length(p - vec2(-0.6, 0.08)), 0.1));
      pc = mix(pc, vec3(1.0), traco(p.x + 0.15, 0.09, 0.02) * 0.8);
      c = mix(c, mix(pc, gAlto, 0.4 - q * 0.25), smoothstep(0.05, -0.05, min(co, ca)));
    }
    vec3 k = col(u + uAnd * 1.2, 34.0);
    c = mix(c, vec3(0.03, 0.2, 0.26), traco(k.x + sin(dy * 16.0 + uT + k.z) * 0.018, 0.02 * (1.0 - dy / (0.12 + 0.4 * k.y)), e) * step(dy, 0.1 + 0.4 * k.y));
  } else if (t < 7.5) {
    /* Vulcão: fumaça e cones com rio de lava */
    c = mix(c, vec3(0.06, 0.03, 0.04), smoothstep(0.42, 0.7, n) * 0.8);
    for (int i = 0; i < 2; i++) {
      float q = float(i);
      float N = 8.0 - q * 3.0;
      vec3 k = col(u + uAnd * (0.2 + q * 0.4) + q * 0.29, N);
      float f = abs(k.x) * N / 6.28318;
      float A = 0.34 + 0.18 * k.y;
      float H = min(A, A * 1.35 * (1.0 - f * 1.9)) + (fino - 0.5) * 0.03;
      c += vec3(1.0, 0.4, 0.06) * exp(-length(vec2(k.x, max(dy - A, 0.0) * 0.6)) * 14.0) * step(H, dy) * 0.9;
      float ri = traco(k.x + sin(dy * 24.0 + k.y * 9.0) * 0.022, 0.012 + (A - dy) * 0.03, 0.006) * step(0.35, k.y + q);
      vec3 mc = mix(vec3(0.16, 0.07, 0.06), vec3(0.05, 0.028, 0.03), q) * (0.7 + fino * 0.7);
      c = mix(c, mix(mc, vec3(1.0, 0.5, 0.06), ri), smoothstep(e, -e, dy - H));
    }
  } else if (t < 8.5) {
    /* Cristais: caverna escura com cristais gigantes de cima e de baixo */
    for (int i = 0; i < 3; i++) {
      float q = float(i);
      float N = 21.0 - q * 5.0;
      vec3 k = col(u + uAnd * (0.3 + q * 0.3) + q * 0.31, N);
      float yy = i == 1 ? 0.72 - dy : dy;
      float A = 0.16 + 0.36 * k.y;
      float x = k.x + (k.y - 0.5) * yy * 0.5;
      float L = 1.6 / N * smoothstep(A, A * 0.7, yy);
      vec3 kc = mix(vec3(0.35, 0.16, 0.95), vec3(0.1, 0.72, 0.95), step(0.55, fract(k.y * 9.0)));
      kc *= (x > L * 0.25 ? 0.35 : x > -L * 0.45 ? 0.95 : 0.6) * (0.4 + 0.7 * yy / A);
      c = mix(c, mix(kc, gHor, 0.3 - q * 0.12), traco(x, L, e) * step(yy, A) * step(0.004, L));
    }
  } else {
    /* Espaço: planetas com faixas e anel */
    vec3 k = col(u + uAnd * 0.35, 3.0);
    vec2 p = vec2(k.x, dy - 0.34 - 0.12 * k.y);
    float R = 0.16 + 0.12 * k.y;
    float r = length(p) / R;
    vec3 pc = k.z < 0.5 ? vec3(0.95, 0.6, 0.25) : k.z < 1.5 ? vec3(0.25, 0.65, 0.9) : vec3(0.75, 0.45, 0.9);
    pc *= 0.75 + 0.35 * sin((p.y + p.x * 0.25) / R * 11.0 + rel * 5.0);
    pc *= 0.18 + 0.95 * smoothstep(-0.7, 0.6, dot(p / R, vec2(-0.6, 0.6)));
    vec2 an = vec2(p.x + p.y * 0.3, (p.y - p.x * 0.3) * 3.6) / R;
    float ar = length(an);
    float av = smoothstep(1.35, 1.4, ar) * smoothstep(2.05, 2.0, ar) * (0.6 + 0.4 * sin(ar * 40.0));
    c = mix(c, vec3(0.85, 0.8, 0.95) * 0.8, av * step(0.0, an.y));
    c = mix(c, pc, smoothstep(1.0, 0.97, r));
    c = mix(c, vec3(0.85, 0.8, 0.95) * 0.8, av * step(an.y, 0.0));
    vec3 m = col(u + uT * 0.05, 5.0);
    float my = dy - 0.65 + k.x * 0.0 + m.x * 0.45 - 0.2 * m.y;
    c += vec3(0.7, 0.85, 1.0) * traco(my, 0.004, 0.003) * smoothstep(-0.25, 0.1, m.x) * step(m.x, 0.1);
  }
  return c;
}
/* a parede de cada bioma: A = ângulo, S = metro; pa/ps = tamanho de um pixel; todos os desenhos fecham em 96 m e em uma volta */
void parede(float t, highp float A, highp float S, float pa, float ps, vec4 nz, vec4 nb, vec3 ca, vec3 cb, inout vec3 base, inout vec3 br, inout float li){
  highp float v = A / 6.2831853;
  if (t < 0.5) {
    /* Caramelo: faixas em espiral com filete claro e calda escorrendo do teto */
    highp float hx = v * 2.0 + S / 24.0;
    float hf = (pa / 3.14159 + ps / 24.0) * 1.5 + 0.002;
    float tri = abs(fract(hx) - 0.5) * 2.0;
    base = mix(ca, cb, smoothstep(0.5 - hf, 0.5 + hf, tri));
    base = mix(base, vec3(0.88), 0.8 * traco(tri - 0.5, 0.03 + hf, hf));
    float dr = abs(A) - 2.35 + 0.42 * pow(abs(sin(S * 1.0471976 + sin(S * 0.3926991))), 3.0) + (nb.b - 0.5) * 0.9;
    float ds = smoothstep(-0.02, 0.02, dr);
    base = mix(base, vec3(0.36, 0.115, 0.012) * (0.8 + nz.b * 0.5), ds);
    base += vec3(0.5, 0.26, 0.08) * traco(dr - 0.06, 0.018, 0.02);
    li = mix(li, 0.1, ds);
  } else if (t < 1.5) {
    /* Lagoa: pastilhas e luz tremida da água */
    highp vec2 g = vec2(v * 52.0, S * 2.0);
    float h = h21(mod(floor(g), vec2(52.0, 192.0)));
    base = mix(ca, cb, smoothstep(0.15, 0.85, h * 0.6 + 0.4 * (0.5 + 0.5 * sin(S * 0.7853982 + sin(A * 3.0) * 1.5))));
    vec2 b = abs(fract(g) - 0.5);
    float fd = clamp(1.0 - max(pa * 8.3, ps * 2.0) * 1.6, 0.0, 1.0);
    base = mix(base, vec3(0.74, 0.88, 0.86), smoothstep(0.42, 0.46, max(b.x, b.y)) * fd * 0.8);
    base = mix(base, vec3(1.0, 0.76, 0.25), step(0.965, h) * fd * step(max(b.x, b.y), 0.42));
    float w = texture2D(uN, vec2(v * 5.0 + uT * 0.02, S / 12.0 - uT * 0.03)).b + nb.b;
    br += vec3(0.12, 0.34, 0.32) * pow(max(0.0, 1.0 - abs(w - 1.0) * 7.0), 3.0);
  } else if (t < 2.5) {
    /* Selva: bambus amarrados, com musgo */
    highp float x = v * 26.0;
    float i = mod(floor(x), 26.0);
    float f = fract(x) - 0.5;
    float h = h21(vec2(i, 3.0));
    highp float s2 = S / 4.0 + floor(h * 8.0) / 8.0;
    float no = fract(s2) - 0.5;
    base = mix(ca, cb, h * 0.6 + 0.4 * h21(vec2(i, mod(floor(s2), 24.0)))) * (0.35 + 0.75 * sqrt(max(0.0, 1.0 - f * f * 3.8)));
    base *= (1.0 - 0.55 * traco(no, 0.012 + ps * 0.1, 0.01)) * (1.0 + 0.3 * traco(no - 0.03, 0.012, 0.01)) * (0.8 + 0.4 * nz.a);
    base = mix(base, vec3(0.13, 0.17, 0.055) * (0.6 + nz.b), smoothstep(0.55, 0.68, nb.b + nz.b * 0.12) * 0.92);
    float co = mod(S, 8.0) - 1.6;
    base = mix(base, vec3(0.5, 0.36, 0.17) * (0.6 + 0.5 * abs(sin((S * 5.0 + v * 60.0)))), traco(co, 0.2, ps + 0.01));
    li = 0.6;
  } else if (t < 3.5) {
    /* Doces: zigue-zague de cobertura com granulado */
    highp float z = S / 6.0 + abs(fract(v * 7.0) - 0.5) * 0.9;
    float q = fract(z) * 3.0;
    float f = ps * 0.6 + pa * 4.0 + 0.01;
    base = mix(ca, cb, smoothstep(1.0 - f, 1.0 + f, q));
    base = mix(base, vec3(0.42, 0.72, 0.96), smoothstep(2.0 - f, 2.0 + f, q));
    base = mix(base, ca, smoothstep(3.0 - f, 3.0, q));
    highp vec2 g = vec2(v * 34.0, S * 1.5);
    highp vec2 id = mod(floor(g), vec2(34.0, 144.0));
    float h = h21(id);
    vec2 p = fract(g) - 0.5 - (vec2(h, fract(h * 17.0)) - 0.5) * 0.4;
    float a = h * 40.0;
    p = mat2(cos(a), sin(a), -sin(a), cos(a)) * p;
    float d = length(vec2(max(abs(p.x) - 0.15, 0.0), p.y)) - 0.065;
    float fd = clamp(1.0 - ps * 1.8, 0.0, 1.0);
    vec3 cg = h < 0.33 ? vec3(1.0, 0.78, 0.1) : h < 0.66 ? vec3(0.2, 0.4, 1.0) : vec3(1.0, 1.0, 1.0);
    base = mix(base, cg, smoothstep(0.02, -0.02, d) * fd);
    li = 0.2;
  } else if (t < 4.5) {
    /* Gelo: placas azuis, trincas e neve acumulada embaixo */
    base = mix(ca, cb, smoothstep(0.36, 0.66, nb.b));
    base *= 0.86 + 0.24 * nz.b;
    base = mix(base, vec3(0.95, 0.98, 1.0), 0.85 * traco(nb.b - 0.5, 0.008, 0.008) + 0.5 * traco(nz.b - 0.52, 0.02, 0.02));
    float ne = smoothstep(0.04, -0.04, abs(A) - 1.25 - (nb.b - 0.5) * 1.6 - (nz.b - 0.5) * 0.3) + smoothstep(-0.05, 0.05, abs(A) - 2.75 + (nb.b - 0.5) * 1.6);
    base = mix(base, vec3(0.84, 0.9, 0.96) * (0.9 + 0.14 * nz.b), min(ne, 1.0));
    li = mix(0.09, 0.8, min(ne, 1.0));
  } else if (t < 5.5) {
    /* Cidade: placas escuras com anéis e trilhos de néon */
    highp vec2 g = vec2(v * 12.0, S / 2.0);
    float h = h21(mod(floor(g), vec2(12.0, 48.0)));
    vec2 b = 0.5 - abs(fract(g) - 0.5);
    base = mix(ca, cb, h) * (0.45 + 0.55 * smoothstep(0.0, 0.03, min(b.x, b.y)));
    highp float i = floor(S / 8.0);
    float q = mod(S, 8.0) - 1.0;
    float m = mod(i, 3.0);
    vec3 nc = m < 0.5 ? vec3(0.08, 0.75, 1.0) : m < 1.5 ? vec3(0.62, 0.25, 1.0) : vec3(1.0, 0.72, 0.1);
    float pu = 0.65 + 0.35 * sin(uT * 5.0 - i * 1.3);
    br += nc * pu * (traco(q, 0.07, 0.02 + ps) * 1.1 + exp(-abs(q) * 1.6) * 0.16);
    float tr = (abs(A) - 1.02) * RT;
    br += vec3(1.0, 0.72, 0.12) * traco(tr, 0.05, 0.015 + pa * RT) * step(0.4, fract(S / 3.0 - uT * 0.8)) * 0.9;
    float jl = step(0.7, h21(mod(floor(vec2(v * 72.0, S * 1.5)), vec2(72.0, 144.0)))) * step(0.3, fract(v * 72.0)) * step(0.4, fract(S * 1.5));
    br += vec3(0.9, 0.62, 0.25) * jl * step(1.35, abs(A)) * step(0.45, h) * 0.32 * clamp(1.0 - ps, 0.0, 1.0);
  } else if (t < 6.5) {
    /* Fundo do Mar: escamas e rede de luz */
    highp float r = floor(S * 0.75);
    highp vec2 g = vec2(v * 24.0 + 0.5 * mod(r, 2.0), S * 0.75);
    vec2 p = vec2(fract(g.x) - 0.5, fract(g.y));
    float de = 1.0 - smoothstep(0.47, 0.5, length(p * vec2(1.0, 0.5)));
    float h = h21(vec2(mod(floor(g.x), 24.0), mod(r, 72.0)));
    base = mix(ca * 0.7, mix(ca, cb, 0.25 + h * 0.75) * (0.62 + 0.5 * p.y), de);
    base = mix(base, vec3(0.6, 0.86, 0.9), 0.5 * traco(length(p * vec2(1.0, 0.5)) - 0.45, 0.014, 0.012) * clamp(1.0 - ps, 0.0, 1.0));
    base = mix(base, vec3(0.8, 0.66, 0.4) * (0.75 + nz.b * 0.4), smoothstep(0.05, -0.05, abs(A) - 0.95 - (nb.b - 0.5) * 0.7));
    float w = texture2D(uN, vec2(v * 4.0 + uT * 0.025, S / 16.0 - uT * 0.02)).b + nb.b;
    br += vec3(0.1, 0.4, 0.5) * pow(max(0.0, 1.0 - abs(w - 1.0) * 6.0), 3.0);
  } else if (t < 7.5) {
    /* Vulcão: basalto com veias de lava que pulsam */
    base = mix(ca, cb, nz.b) * (0.55 + 0.9 * nz.a * nz.b);
    float d = abs(nb.b - 0.5) - 0.006 + (nz.b - 0.5) * 0.02;
    float ve = 1.0 - smoothstep(0.008, 0.026, d);
    float pu = 0.75 + 0.25 * sin(uT * 2.2 + S * 0.3926991);
    br += mix(vec3(1.0, 0.3, 0.02), vec3(1.0, 0.78, 0.22), smoothstep(0.012, -0.004, d)) * ve * pu + vec3(0.5, 0.13, 0.01) * (1.0 - smoothstep(0.0, 0.11, d)) * 0.4 * pu;
    li = 0.75;
  } else if (t < 8.5) {
    /* Cristais: rocha em facetas, algumas acesas */
    highp vec2 g = vec2(v * 18.0, S * 0.75);
    highp vec2 id = mod(floor(g), vec2(18.0, 72.0));
    vec2 f = fract(g);
    float tr = step(1.0, f.x + f.y);
    float h = h21(id + tr * 97.0);
    base = mix(ca, cb, h) * (0.45 + 0.85 * fract(h * 7.0)) * (0.85 + nz.b * 0.3);
    float bo = min(abs(f.x + f.y - 1.0), min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
    base = mix(base, vec3(0.66, 0.6, 1.0), traco(bo, 0.02, 0.02) * 0.45 * clamp(1.0 - ps, 0.0, 1.0));
    float ac = step(0.86, h) * (0.55 + 0.45 * sin(uT * 1.7 + h * 200.0));
    br += (fract(h * 31.0) > 0.5 ? vec3(0.1, 0.6, 0.85) : vec3(0.5, 0.2, 0.95)) * ac * smoothstep(0.0, 0.16, bo) * 0.85;
    li = 0.16;
  } else {
    /* Espaço: chapas da nave, rebites, costelas e luzinhas */
    highp vec2 g = vec2(v * 14.0, S / 2.0);
    highp vec2 id = mod(floor(g), vec2(14.0, 48.0));
    float h = h21(id);
    vec2 m = vec2((0.5 - abs(fract(g.x) - 0.5)) * 6.2831853 / 14.0 * RT, (0.5 - abs(fract(g.y) - 0.5)) * 2.0);
    base = mix(ca, cb, h) * (0.88 + 0.16 * nz.a);
    base *= 0.35 + 0.65 * smoothstep(0.012, 0.03 + ps * 0.6, min(m.x, m.y));
    base *= 1.0 - 0.45 * (1.0 - smoothstep(0.03, 0.05, length(m - 0.16))) * clamp(1.0 - ps, 0.0, 1.0);
    float q = mod(S, 16.0) - 1.2;
    base = mix(base, vec3(0.1, 0.13, 0.3), traco(q, 0.55, 0.02 + ps));
    br += vec3(0.25, 0.6, 1.0) * traco(q, 0.07, 0.02 + ps) * 0.9;
    vec2 c = (fract(g) - 0.5) * vec2(6.2831853 / 14.0 * RT, 2.0);
    float lz = step(0.8, h) * smoothstep(0.03, 0.0, max(abs(c.x) - 0.32, abs(c.y) - 0.07));
    br += (fract(h * 43.0) > 0.5 ? vec3(0.2, 0.75, 1.0) : vec3(1.0, 0.7, 0.15)) * lz * (0.5 + 0.5 * sin(uT * 3.0 + h * 300.0));
    li = 0.32;
  }
}
#include <common>`;

const FS_COR = /* glsl */ `
#include <color_fragment>
highp float fA = vAS.x; highp float fS = vAS.y;
vec3 tN = normalize(vNormal); vec3 tS = normalize(vTg); vec3 tA = normalize(cross(tS, tN));
vec3 brilho = vec3(0.0);
float molhado = 0.0, liso = 0.24;
/* bioma deste lado do portal */
float lb = step(uBS, fS);
float tp = mix(uBT.x, uBT.y, lb);
gAlto = mix(uAlto[0], uAlto[1], lb); gHor = mix(uHor[0], uHor[1], lb); gMar = mix(uMar[0], uMar[1], lb);
vec4 agC = mix(uAg[0], uAg[1], lb);
float pA = fwidth(fA), pS = fwidth(fS);
vec4 nz = texture2D(uN, vec2(fA / (2.0 * PIX) * 6.0, fS / 4.0));
vec4 nb = texture2D(uN, vec2(fA / (2.0 * PIX) * 2.0, fS / 12.0));
vec3 base = vCA;
parede(tp, fA, fS, pA, pS, nz, nb, vCA, vCB, base, brilho, liso);
/* água correndo no fundo */
vec4 ag = texture2D(uN, vec2(fA / (2.0 * PIX) * 5.0, fS / 12.0 - uT * 0.75));
vec4 ag2 = texture2D(uN, vec2(fA / (2.0 * PIX) * 9.0 + 0.37, fS / 8.0 - uT * 1.1));
float beira = abs(fA) - 0.62 - (ag.b - 0.5) * 0.34;
molhado = 1.0 - smoothstep(-0.03, 0.03, beira);
float espuma = molhado * (smoothstep(-0.13, 0.0, beira) * smoothstep(0.52, 0.85, ag2.a + 0.08) * 0.95 + smoothstep(0.8, 0.95, ag.a * 0.6 + ag2.b * 0.5) * 0.5);
base = mix(base, mix(base * 0.5, agC.rgb, 0.8) * (0.75 + 0.5 * ag2.b), molhado * 0.96);
base = mix(base, mix(vec3(0.72, 0.86, 0.92), agC.rgb + 0.12, step(0.6, agC.a) + step(agC.a, 0.05)), clamp(espuma, 0.0, 1.0) * 0.6);
brilho *= 1.0 - molhado;
brilho += agC.rgb * agC.a * (0.7 + 0.7 * ag2.b) * molhado * (1.0 - espuma * 0.6);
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
  vec3 fora = ceu(dirW, tp);
  float bv = vidro;
  #if RICO == 1
  vec3 rd = -normalize(vViewPosition);
  vec2 des = vec2(dot(rd, tA) / RT, dot(rd, tS)) * 0.42 / max(-dot(rd, tN), 0.14);
  float jd2 = janela(vec2(fA, fS) + des);
  float v2 = 1.0 - smoothstep(-jf * 1.5, jf * 1.5, jd2);
  vec3 lado = vec3(0.86, 0.9, 0.94) * (0.35 + 0.5 * smoothstep(0.5, 0.0, jd2));
  fora = mix(lado * mix(gHor, vec3(1.0), 0.35), fora, v2);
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
  /** [0] = bioma antes do portal, [1] = depois dele */
  uAlto: THREE.IUniform<THREE.Color[]>;
  uHor: THREE.IUniform<THREE.Color[]>;
  uMar: THREE.IUniform<THREE.Color[]>;
  /** água do fundo: cor e brilho próprio */
  uAg: THREE.IUniform<THREE.Vector4[]>;
  /** desenho (posição em ZONES) antes e depois do portal, e onde ele está */
  uBT: THREE.IUniform<THREE.Vector2>;
  uBS: THREE.IUniform<number>;
  /** quanto a paisagem já andou (voltas) */
  uAnd: THREE.IUniform<number>;
  uRef: THREE.IUniform<THREE.Color>;
  uG: THREE.IUniform<THREE.Vector4[]>;
  uH: THREE.IUniform<THREE.Vector4>;
}

/** põe as cores de um bioma num dos lados do portal */
export function poeBioma(u: TuboUniforms, lado: 0 | 1, i: number): void {
  const z = ZONES[i];
  if (lado) u.uBT.value.y = i;
  else u.uBT.value.x = i;
  u.uAlto.value[lado].set(z.alto);
  u.uHor.value[lado].set(z.hor);
  u.uMar.value[lado].set(z.mar);
  const c = _cor.set(z.agua);
  u.uAg.value[lado].set(c.r, c.g, c.b, z.ab);
}
const _cor = new THREE.Color();

export function materialDoTubo(tier: Tier): { mat: THREE.Material; u: TuboUniforms } {
  const rico = tier >= 2;
  const u: TuboUniforms = {
    uS0: { value: 0 },
    uN: { value: ruido(rico ? 256 : 128) },
    uT: { value: 0 },
    uSolL: { value: new THREE.Vector3(0.4, 0.8, 0.3) },
    uSolW: { value: new THREE.Vector3(0.4, 0.8, -0.3).normalize() },
    uSolC: { value: new THREE.Color('#fff') },
    uAlto: { value: [new THREE.Color(), new THREE.Color()] },
    uHor: { value: [new THREE.Color(), new THREE.Color()] },
    uMar: { value: [new THREE.Color(), new THREE.Color()] },
    uAg: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    uBT: { value: new THREE.Vector2() },
    uBS: { value: 1e4 },
    uAnd: { value: 0 },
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
