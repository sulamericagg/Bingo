/* ============================================================
 *  OURO TRUCK — CONCESSIONÁRIA (3D): salão de dois andares, vidro, piso polido que reflete, portão, escada, sala de
 *  espera, balcão, refletores no chão e o caminhão no tablado com os faróis acesos. O caminhão é o próprio Hauler do jogo.
 *    const h = new Hall(renderer, truck, tier);  h.enter();  h.render(W, H, dt);  h.leave(cena);  h.dispose();
 *  Reflexo do piso: níveis 2 e 3 espelham a cena; 0 e 1 usam conta simples no próprio piso (luzes do teto e vidraça).
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../../../core/quality';
import { t } from '../../../../i18n';
import { FloorMirror } from '../../../../3d/gfx/mirror';
import { S, type Surf } from '../../../../3d/model/mats';
import { type Mb, part } from '../../../../3d/model/mb';
import type { Hauler } from '../../../../3d/vehicle/custom/hauler';
import { beamU } from '../../../garimpo/rp/sky';

/* salão: x −15..15, z −13..17, pé-direito 8,4. Tablado no centro do caminhão */
const CZ = 2.1;
const X = 15;
const Z0 = -13;
const Z1 = 17;
const TOP = 8.4;
/** mezanino: altura do piso e até onde vai (esquerda inteira, direita só no fundo) */
const MY = 3.7;
const ML = -9.2;
const MR = 9.6;
const MRZ = -3.4;
/** altura do tablado */
const DECK = 0.2;
const DW = 2.75;
const DL = 5.6;
/** fileiras de luz do teto: x e z do centro, meia-largura e meio-comprimento */
const LX = [-6, 0, 6];
const LZ = [-8, -2, 4, 10];
const WHITE = 0xe9ebec;
const TAN = 0xb4622a;
const SOFT: Surf = [0.85, 0, 0, 0];

const FLOOR_V = /* glsl */ `
uniform mat4 textureMatrix; varying vec4 vU; varying vec3 vW;
void main() { vU = textureMatrix * vec4(position, 1.0); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FLOOR_F = /* glsl */ `
uniform sampler2D tDiffuse; uniform float uDay; varying vec4 vU; varying vec3 vW;
float h2(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float ln(float d, float w) { float a = fwidth(d) + 1e-4; return smoothstep(w + a, w - a, abs(d)); }
float bx(vec2 p, vec2 c, vec2 s) { vec2 q = max(abs(p - c) - s, 0.0); return dot(q, q); }
float ao(vec2 p, vec2 c, vec2 s, float k) { return exp(-sqrt(bx(p, c, s)) * k); }
void main() {
  vec2 p = vW.xz; float n = ns(p * 0.35) * 0.5 + ns(p * 1.3 + 9.0) * 0.32 + ns(p * 6.0) * 0.18;
  // placas grandes de porcelanato com veio leve
  vec2 id = floor(p / 1.5); vec2 j = abs(fract(p / 1.5) - 0.5) * 1.5 - 0.75;
  float vein = smoothstep(0.05, 0.0, abs(ns(p * 0.9 + h2(id) * 9.0) - 0.5)) * 0.05;
  vec3 c = mix(vec3(0.47, 0.475, 0.48), vec3(0.6, 0.6, 0.595), n) * (0.965 + 0.05 * h2(id + 3.0)) - vein;
  c *= 1.0 - 0.3 * max(ln(j.x, 0.004), ln(j.y, 0.004));
  // tapete da sala de espera
  vec2 k = abs(p - vec2(12.2, 4.9)) - vec2(2.6, 5.4); float rug = step(max(k.x, k.y), 0.0);
  vec3 rc = mix(vec3(0.02, 0.035, 0.075), vec3(0.035, 0.055, 0.11), h2(floor(p * 60.0)) * 0.6 + ns(p * 3.0) * 0.4);
  c = mix(c, rc, rug); c = mix(c, vec3(0.78, 0.5, 0.12), ln(max(k.x, k.y) + 0.12, 0.022));
  // sombras de contato: paredes, tablado, vidraça de baixo, balcão, sofás
  float a = 0.62 * ao(p, vec2(0.0, 2.1), vec2(2.75, 5.6), 3.2) + 0.45 * exp(-(p.x + 9.2) * 2.4) + 0.4 * exp(-(15.0 - p.x) * 1.6) + 0.45 * exp(-(p.y + 13.0) * 1.8)
    + 0.6 * ao(p, vec2(6.6, -8.6), vec2(1.6, 0.4), 4.0) + 0.7 * ao(p, vec2(14.0, 4.9), vec2(0.45, 1.8), 4.0) + 0.7 * ao(p, vec2(11.4, 8.8), vec2(1.3, 0.45), 4.0) + 0.6 * ao(p, vec2(12.0, 5.0), vec2(0.5, 0.9), 5.0);
  c *= 1.0 - min(0.82, a);
  // luz: teto, refletores alaranjados na beira do tablado, faróis e a claridade da vidraça da frente
  float lit = 0.0;
  for (int i = 0; i < 3; i++) for (int q = 0; q < 4; q++) lit += exp(-dot(p - vec2(float(i) * 6.0 - 6.0, float(q) * 6.0 - 8.0), p - vec2(float(i) * 6.0 - 6.0, float(q) * 6.0 - 8.0)) * 0.1);
  vec3 L = vec3(0.56) + vec3(0.42, 0.41, 0.39) * lit;
  L += vec3(0.5, 0.62, 0.75) * uDay * 0.5 * smoothstep(4.0, 17.0, p.y);
  c *= mix(vec3(0.84, 0.88, 0.95), vec3(1.0), uDay) * L;
  float side = abs(p.x) - 2.75; float inz = smoothstep(6.4, 4.6, abs(p.y - 2.1));
  c += vec3(1.0, 0.44, 0.14) * 0.42 * exp(-side * 1.15) * step(0.0, side) * inz * (0.55 + 0.45 * ns(p * 0.8));
  for (int s = -1; s < 2; s += 2) { vec2 b = p - vec2(float(s) * 0.95, 8.2); b.x /= 0.75 + max(b.y, 0.0) * 0.28; c += vec3(1.0, 0.95, 0.85) * 0.3 * exp(-b.x * b.x * 1.5) * smoothstep(-1.4, 1.0, b.y) * exp(-max(b.y, 0.0) * 0.34); }
  // reflexo
  vec3 V = normalize(cameraPosition - vW); float fr = 0.055 + 0.72 * pow(1.0 - clamp(V.y, 0.0, 1.0), 3.4);
  vec3 r;
#ifdef MIRROR
  vec2 u = vU.xy / vU.w; u += (vec2(ns(p * 9.0), ns(p * 9.0 + 7.0)) - 0.5) * 0.0025; float s = 0.003;
  r = texture2D(tDiffuse, u).rgb * 0.36 + (texture2D(tDiffuse, u + vec2(0.0, s)).rgb + texture2D(tDiffuse, u - vec2(0.0, s)).rgb) * 0.2 + (texture2D(tDiffuse, u + vec2(s * 0.7, 0.0)).rgb + texture2D(tDiffuse, u - vec2(s * 0.7, 0.0)).rgb) * 0.12;
#else
  // simples: raio refletido até o teto (luzes no lugar certo) ou até a parede
  vec3 R = vec3(-V.x, max(V.y, 0.02), -V.z); float tc = 8.2 / R.y; vec2 h = p + R.xz * tc;
  vec2 g = abs(vec2(mod(h.x + 9.0, 6.0) - 3.0, mod(h.y + 11.0, 6.0) - 3.0)); vec2 so = vec2(0.02 + tc * 0.004) + 0.03;
  float lamp = smoothstep(0.55 + so.x, 0.55 - so.x, g.x) * smoothstep(1.7 + so.y, 1.7 - so.y, g.y) * step(abs(h.x), 9.0);
  float in1 = step(abs(h.x), 15.0) * step(-13.0, h.y) * step(h.y, 17.0);
  r = mix(vec3(0.42, 0.43, 0.44), vec3(0.3) + 1.5 * lamp, in1);
  // caminhão: mancha escura no reflexo, na direção certa
  float tk = clamp(dot(vec2(0.0, 2.1) - p, normalize(R.xz)) / length(R.xz), 0.0, 60.0); vec3 q = vec3(p.x, 0.0, p.y) + R * tk;
  r = mix(r, vec3(0.09, 0.08, 0.075), 0.8 * exp(-bx(q.xz, vec2(0.0, 2.1), vec2(1.1, 3.0)) * 1.4) * smoothstep(3.9, 3.0, q.y));
#endif
  c = mix(c, r, clamp(fr, 0.0, 0.8) * (1.0 - 0.96 * rug));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/* ------------------------------ peças ------------------------------ */
function sofa(b: Mb, x: number, z: number, ry: number, w = 2.1): void {
  b.at(x, 0, z, () => {
    b.use(S.leather, TAN).box(w, 0.26, 0.86, 0, 0.27, 0, 0.06).box(w, 0.5, 0.24, 0, 0.6, -0.33, 0.09);
    const n = w > 1.6 ? 2 : 1;
    for (let i = 0; i < n; i++) b.box((w - 0.46) / n - 0.02, 0.16, 0.66, (i - (n - 1) / 2) * ((w - 0.46) / n), 0.46, 0.07, 0.06);
    for (const s of [1, -1]) b.box(0.23, 0.42, 0.86, s * (w / 2 - 0.115), 0.45, 0, 0.08);
    b.use(S.steel, 0x3a3f45);
    for (const s of [1, -1]) for (const q of [0.34, -0.34]) b.cyl(0.03, 0.14, 'y', s * (w / 2 - 0.16), 0.07, q, 8, 0);
  }, 0, ry);
}
function plant(b: Mb, x: number, y: number, z: number, k = 1): void {
  b.use(S.paint, 0xf4f4f2).cyl(0.2 * k, 0.42 * k, 'y', x, y + 0.21 * k, z, 18, 0.03, 0.26 * k);
  b.use(S.soil, 0x3a2a1c).cyl(0.22 * k, 0.02, 'y', x, y + 0.41 * k, z, 14, 0);
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4;
    const l = (0.75 + ((i * 7) % 5) * 0.09) * k;
    const lean = 0.25 + ((i * 3) % 7) * 0.1;
    b.use(SOFT, i % 3 ? 0x2f7d3c : 0x4d9a48).at(x, y + 0.42 * k, z, () => b.surf((u, v) => {
      const s = Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.7 * 0.085 * k * (v - 0.5) * 2;
      const th = lean * (0.4 + 1.5 * u);
      return [s, Math.cos(th) * l * u, Math.sin(th) * l * u + Math.abs(s) * 0.4];
    }, 7, 2, { two: 0.006 }), 0, a);
  }
}
/** mesa de vendas: tampo, gaveteiro, tela, papéis e cadeira */
function table(b: Mb, x: number, y: number, z: number, ry: number): void {
  b.at(x, y, z, () => {
    b.use(S.wood, 0xa8764a).box(1.7, 0.05, 0.78, 0, 0.74, 0, 0.012).box(0.05, 0.72, 0.74, -0.8, 0.36, 0, 0.01);
    b.use(S.paintMatte, 0xf0f1f2).box(0.44, 0.7, 0.7, 0.6, 0.36, 0, 0.012);
    b.use(S.steel, 0x9aa1a8);
    for (const q of [0.2, 0.42, 0.62]) b.box(0.14, 0.02, 0.02, 0.6, q, -0.36, 0.004);
    b.use(S.plastic, 0x1d2126).box(0.62, 0.38, 0.03, 0.05, 1.06, 0.12, 0.012).box(0.05, 0.16, 0.04, 0.05, 0.84, 0.13, 0.006).box(0.24, 0.015, 0.18, 0.05, 0.775, 0.13, 0.005).box(0.42, 0.02, 0.14, 0.05, 0.78, -0.14, 0.005);
    b.light(0x9fd0f0, 0.55).box(0.58, 0.34, 0.004, 0.05, 1.06, 0.103, 0);
    b.use(SOFT, 0xffffff).box(0.21, 0.012, 0.3, -0.5, 0.772, -0.05, 0, 0, 0.2);
    // cadeira de escritório
    b.use(S.plastic, 0x24282d).box(0.48, 0.09, 0.48, 0.05, 0.48, -0.72, 0.04).box(0.44, 0.56, 0.07, 0.05, 0.86, -0.96, 0.035);
    b.use(S.steel, 0x8b9197).cyl(0.03, 0.36, 'y', 0.05, 0.27, -0.72, 10, 0);
    for (let i = 0; i < 5; i++) b.at(0.05, 0.07, -0.72, () => b.box(0.28, 0.035, 0.04, 0.14, 0, 0, 0.01), 0, i * 1.2566);
  }, 0, ry);
}
/** estante de pastas coloridas */
function shelf(b: Mb, x: number, y: number, z: number, w: number): void {
  b.at(x, y, z, () => {
    b.use(S.paintMatte, 0xf2f3f4).box(0.4, 0.82, w, 0, 0.41, 0, 0.012);
    b.use(S.steel, 0x8f979e);
    const n = Math.round(w / 0.6);
    for (let i = 0; i < n; i++) b.box(0.02, 0.12, 0.02, 0.21, 0.6, -w / 2 + (i + 0.5) * (w / n) + 0.2, 0.004);
    const c = [0xc8321e, 0xe8a01c, 0x2360b8, 0x2c8f47, 0x3a3f45];
    b.fine(() => {
      for (let i = 0; i < w / 0.075 - 2; i++) if ((i * 7) % 11 > 1) b.use(S.plastic, c[(i * 5 + (i >> 2)) % 5]).box(0.24, 0.3, 0.06, 0, 0.98, -w / 2 + 0.1 + i * 0.075, 0.006);
    });
  });
}
/** armação de vidro: montantes brancos e travessas; `len` ao longo de z */
function frames(b: Mb, x: number, z0: number, z1: number, y0: number, y1: number, step: number, rows: number[]): void {
  const n = Math.round((z1 - z0) / step);
  b.use(S.paint, 0xfafbfc);
  for (let i = 0; i <= n; i++) b.box(0.075, y1 - y0, 0.06, x, (y0 + y1) / 2, z0 + (i / n) * (z1 - z0), 0.008);
  for (const y of rows) b.box(0.06, 0.05, z1 - z0, x, y, (z0 + z1) / 2, 0.006);
  b.glass(0xb9d3da, 0.09).box(0.012, y1 - y0, z1 - z0, x, (y0 + y1) / 2, (z0 + z1) / 2, 0);
}
/** guarda-corpo de vidro ao longo de z (ou de x, com `turn`) */
function rail(b: Mb, x: number, z: number, len: number, turn = false): void {
  b.at(x, MY, z, () => {
    b.glass(0xc4dde2, 0.12).box(0.012, 0.86, len, 0, 0.5, 0, 0);
    b.use(S.chrome, 0xdfe4e8).box(0.06, 0.045, len + 0.06, 0, 0.98, 0, 0.015);
    const n = Math.max(1, Math.round(len / 2));
    for (let i = 0; i <= n; i++) b.use(S.steel, 0xd3d8dc).box(0.045, 0.96, 0.045, 0, 0.48, -len / 2 + (i / n) * len, 0.008);
  }, 0, turn ? Math.PI / 2 : 0);
}
function shell(b: Mb): void {
  b.edge = 0;
  const zc = (Z0 + Z1) / 2;
  const len = Z1 - Z0;
  // paredes de placa clara com friso
  b.use(S.paintMatte, WHITE).box(0.2, TOP, len, -X - 0.1, TOP / 2, zc, 0).box(0.2, TOP, len, X + 0.1, TOP / 2, zc, 0).box(X * 2, TOP, 0.2, 0, TOP / 2, Z0 - 0.1, 0);
  b.use(S.paintMatte, 0xc6cacd);
  for (let z = Z0 + 2.5; z < Z1; z += 2.5) b.box(0.02, TOP, 0.02, X - 0.01, TOP / 2, z, 0);
  for (const y of [1.6, 3.2, 4.8, 6.4]) b.box(0.02, 0.02, len, X - 0.01, y, zc, 0);
  b.use(S.paintMatte, 0x2a2f35).box(X * 2, 0.16, 0.05, 0, 0.08, Z0 + 0.03, 0).box(0.05, 0.16, len, X - 0.03, 0.08, zc, 0);
  // teto escuro com vigas e fileiras de luz
  b.use(S.paintMatte, 0x565d65).box(X * 2, 0.12, len, 0, TOP + 0.5, zc, 0);
  for (let z = Z0 + 3; z < Z1; z += 6) b.use(S.paintMatte, 0x7b838b).box(X * 2, 0.34, 0.16, 0, TOP + 0.25, z - 1, 0);
  for (const x of LX)
    for (const z of LZ) {
      b.use(S.paintMatte, 0x33383e).box(1.24, 0.1, 3.54, x, TOP - 0.13, z, 0.02);
      b.light(0xfffaf0, 1).box(1.1, 0.03, 3.4, x, TOP - 0.19, z, 0);
    }
  // vidraça da frente: montantes, travessas e vidro inteiro
  b.use(S.paint, 0x3a4148);
  for (let x = -X; x <= X; x += 3) b.box(0.12, TOP, 0.16, x, TOP / 2, Z1, 0.01);
  for (const y of [0.08, 3.1, 6]) b.box(X * 2, 0.1, 0.14, 0, y, Z1, 0.01);
  b.glass(0xa9cbd6, 0.07).box(X * 2, TOP, 0.012, 0, TOP / 2, Z1, 0);

  /* ---- esquerda: escritórios de vidro embaixo, mezanino em cima ---- */
  const lw = ML + X;
  b.use(S.paintMatte, 0xf3f4f5).box(lw, 0.3, len, -X + lw / 2, MY - 0.15, zc, 0.01);
  b.use(S.steel, 0xb9c0c6).box(0.05, 0.34, len, ML, MY - 0.15, zc, 0.01);
  b.use(S.wood, 0xb98d5e).box(lw - 0.1, 0.02, len, -X + lw / 2, MY + 0.01, zc, 0);
  b.use(S.steel, 0x6d747b).box(0.16, 0.16, len, ML - 0.02, 0.08, zc, 0.01);
  frames(b, ML - 0.04, Z0, Z1, 0.16, MY - 0.32, 2.5, [0.9, 1.75, 2.6]);
  rail(b, ML - 0.12, zc, len);
  b.use(S.paintMatte, 0xd9dde0).box(lw, MY, 0.1, -X + lw / 2, MY / 2, -5.4, 0).box(lw, MY, 0.1, -X + lw / 2, MY / 2, 5.8, 0);
  b.use(S.wood, 0xa98257).box(lw - 0.1, 0.02, len, -X + lw / 2, 0.012, zc, 0);
  for (const z of [-9, 0.2, 11]) {
    table(b, -12.2, 0, z, -Math.PI / 2);
    shelf(b, -14.7, 0, z - 2, 2.4);
    b.light(0xfff4e0, 0.95).box(1, 0.03, 2.6, -12, MY - 0.32, z, 0);
    // cortina recolhida
    for (let i = 0; i < 9; i++) b.use(SOFT, 0x9ea5a6).cyl(0.075, 3, 'y', ML - 0.2, 1.7, z + 2.6 + i * 0.12, 8, 0);
  }
  for (const z of [-9.5, -3.5]) table(b, -12.6, MY, z, -Math.PI / 2);
  shelf(b, -14.7, MY, -6, 6);
  sofa(b, -14.2, 4, Math.PI / 2);
  b.at(0, MY, 0, () => {
    sofa(b, -14.2, 4.2, Math.PI / 2);
    sofa(b, -11.2, 4.2, -Math.PI / 2);
    b.use(S.wood, 0xa8764a).box(0.7, 0.05, 1.3, -12.7, 0.42, 4.2, 0.012).box(0.5, 0.38, 0.08, -12.7, 0.2, 3.8, 0.01).box(0.5, 0.38, 0.08, -12.7, 0.2, 4.6, 0.01);
  });
  plant(b, -9.9, MY, 1.6, 1.25);
  plant(b, -9.9, MY, 7.6, 1.25);
  plant(b, -9.9, MY, -11.8, 1.25);

  /* ---- direita: mezanino no fundo, escada e sala de espera ---- */
  const rw = X - MR;
  b.use(S.paintMatte, 0xf3f4f5).box(rw, 0.3, MRZ - Z0, X - rw / 2, MY - 0.15, (Z0 + MRZ) / 2, 0.01);
  b.use(S.wood, 0xb98d5e).box(rw - 0.1, 0.02, MRZ - Z0, X - rw / 2, MY + 0.01, (Z0 + MRZ) / 2, 0);
  b.use(S.steel, 0xb9c0c6).box(0.05, 0.34, MRZ - Z0, MR, MY - 0.15, (Z0 + MRZ) / 2, 0.01).box(rw, 0.34, 0.05, X - rw / 2, MY - 0.15, MRZ, 0.01);
  rail(b, MR + 0.08, (Z0 + MRZ) / 2, MRZ - Z0 - 0.1);
  rail(b, MR + (rw - 1.5) / 2, MRZ - 0.08, rw - 1.5, true);
  b.use(S.steel, 0xd3d8dc).cyl(0.13, MY - 0.3, 'y', MR + 0.4, (MY - 0.3) / 2, MRZ - 0.4, 18, 0.01);
  b.at(0, MY, 0, () => {
    sofa(b, 12.6, -11.6, 0);
    b.use(S.wood, 0xa8764a).box(1.3, 0.05, 0.7, 12.6, 0.42, -10.1, 0.012).box(0.08, 0.38, 0.5, 12.2, 0.2, -10.1, 0.01).box(0.08, 0.38, 0.5, 13, 0.2, -10.1, 0.01);
  });
  plant(b, 10.4, MY, -12.2, 1.35);
  plant(b, 10.4, MY, -4.6, 1.2);
  // escada encostada na parede: degraus de madeira soltos, vigas de aço e corrimão
  const steps = 15;
  const run = 5;
  for (let i = 0; i < steps; i++) b.use(S.wood, 0xa56f42).box(1.36, 0.055, 0.36, X - 0.78, ((i + 1) / (steps + 1)) * MY, MRZ + run - (i + 0.5) * (run / steps), 0.01);
  const slope = Math.atan2(MY, run);
  for (const x of [X - 0.12, X - 1.44]) b.use(S.steel, 0x4a5159).box(0.05, 0.24, Math.hypot(MY, run), x, MY / 2 - 0.14, MRZ + run / 2, 0.01, slope);
  b.use(S.chrome, 0xdfe4e8).bar([X - 1.44, 0.95, MRZ + run], [X - 1.44, MY + 0.95, MRZ], 0.028, 10);
  for (let i = 0; i <= 5; i++) b.use(S.steel, 0xd3d8dc).box(0.035, 0.95, 0.035, X - 1.44, (i / 5) * MY + 0.45, MRZ + run - (i / 5) * run, 0.006);
  // espera: sofás, mesa de centro com xícaras e revista
  sofa(b, 14.1, 4.9, -Math.PI / 2, 3);
  sofa(b, 11.4, 8.9, Math.PI);
  sofa(b, 10.6, 3, 0.35, 1.1);
  b.use(S.wood, 0x8a5a34).box(0.9, 0.05, 1.7, 12.1, 0.4, 5.2, 0.015).box(0.7, 0.36, 0.07, 12.1, 0.19, 4.6, 0.01).box(0.7, 0.36, 0.07, 12.1, 0.19, 5.8, 0.01);
  for (const [x, z] of [[11.95, 4.8], [12.3, 5.5]]) b.use(S.paint, 0xffffff).cyl(0.075, 0.012, 'y', x, 0.432, z, 16, 0).cyl(0.034, 0.075, 'y', x, 0.475, z, 14, 0.004, 0.044);
  b.use(SOFT, 0xc8321e).box(0.21, 0.01, 0.29, 12.25, 0.43, 5.1, 0, 0, 0.4);
  plant(b, 14.4, 0, 9.6, 1.7);
  plant(b, 9.9, 0, -0.4, 1.5);

  /* ---- fundo: portão de enrolar, balcão ---- */
  b.use(S.paintMatte, 0x8d959c).box(7.4, 5.1, 0.16, -1.2, 2.55, Z0 + 0.06, 0.02);
  for (let i = 0; i < 20; i++) b.use(S.paint, i % 2 ? 0xf5f6f7 : 0xe4e7e9).box(7, 0.235, 0.07, -1.2, 0.46 + i * 0.235, Z0 + 0.16, 0.012);
  for (let i = 0; i < 20; i++) b.use(S.paint, i % 2 ? 0xf0b41c : 0x22262a).plate([[-0.175, 0], [0.175, 0], [0.175, 0.34], [-0.175, 0.34]], 0.09, -4.525 + i * 0.35, 0.01, Z0 + 0.12, 0);
  // balcão de atendimento
  b.at(6.6, 0, -8.6, () => {
    b.use(S.paint, 0xf6f7f8).box(3.2, 1.06, 0.72, 0, 0.53, 0, 0.04);
    b.use(S.wood, 0x9c6a3e).box(3.34, 0.06, 0.86, 0, 1.09, 0, 0.02).box(2.2, 0.62, 0.05, 0, 0.58, 0.37, 0.012);
    b.light(0xffb648, 0.9).box(3.1, 0.03, 0.02, 0, 0.05, 0.37, 0);
    b.use(S.plastic, 0x1d2126).box(0.6, 0.36, 0.03, 0.8, 1.42, -0.1, 0.012).box(0.05, 0.16, 0.05, 0.8, 1.2, -0.1, 0.006).box(0.24, 0.015, 0.16, 0.8, 1.13, -0.1, 0.004);
  });
  // extintor
  b.use(S.paint, 0xc8281c).cyl(0.075, 0.42, 'y', X - 0.16, 1.15, 1.9, 16, 0.03);
  b.use(S.plastic, 0x1c1e20).cyl(0.03, 0.1, 'y', X - 0.16, 1.41, 1.9, 10, 0.005).tube([[X - 0.16, 1.42, 1.9], [X - 0.2, 1.42, 2.04], [X - 0.2, 1.2, 2.06]], 0.013, 6);
}
/** tablado com borda de aço, faixa acesa e quatro refletores no chão */
function deck(b: Mb): void {
  b.edge = 0;
  b.use(S.rubber, 0x33373c).box(DW * 2 - 0.2, DECK, DL * 2 - 0.2, 0, DECK / 2, CZ, 0.01);
  b.use(S.chrome, 0xdde2e6);
  for (const s of [1, -1]) b.cyl(0.13, DL * 2, 'z', s * DW, 0.13, CZ, 18, 0.02).cyl(0.13, DW * 2, 'x', 0, 0.13, CZ + s * DL, 18, 0.02);
  for (const x of [1, -1]) for (const z of [1, -1]) b.ball(0.15, x * DW, 0.13, CZ + z * DL, 16);
  b.use(SOFT, 0x2b2e32);
  b.fine(() => {
    for (let i = 0; i < 14; i++) b.box(DW * 2 - 0.5, 0.008, 0.05, 0, DECK + 0.003, CZ - DL + 0.8 + i * 0.77, 0);
  });
  for (const x of [1, -1]) for (const z of [1, -1]) {
    b.at(x * (DW + 0.75), 0, CZ + z * 4.3, () => {
      b.use(S.plastic, 0x1c1f23).cyl(0.17, 0.05, 'y', 0, 0.025, 0, 20, 0.01).box(0.03, 0.2, 0.05, 0.14, 0.14, 0, 0.005).box(0.03, 0.2, 0.05, -0.14, 0.14, 0, 0.005);
      b.at(0, 0.24, 0, () => {
        b.use(S.plastic, 0x1c1f23).cyl(0.12, 0.26, 'z', 0, 0, 0, 20, 0.015, 0.09);
        b.light(0xffd9a0, 1).cyl(0.1, 0.01, 'z', 0, 0, 0.136, 20, 0);
      }, -0.75);
    }, 0, Math.atan2(-x, -z * 0.35));
  }
}

/* ------------------------------ quadros e faixas ------------------------------ */
/** cartaz nosso: pôr do sol, serra, estrada e nome */
function poster(x: CanvasRenderingContext2D, X0: number, Y0: number, w: number, h: number, sky: [string, string, string], big: string, small: string): void {
  x.save();
  x.beginPath();
  x.rect(X0, Y0, w, h);
  x.clip();
  x.translate(X0, Y0);
  const g = x.createLinearGradient(0, 0, 0, h * 0.72);
  sky.forEach((c, i) => g.addColorStop(i / 2, c));
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  const y = h * 0.66;
  x.fillStyle = 'rgba(255,240,200,.95)';
  x.beginPath();
  x.arc(w * 0.62, y - w * 0.06, w * 0.17, 0, 7);
  x.fill();
  const hill = (k: number, a: number, c: string) => {
    x.fillStyle = c;
    x.beginPath();
    x.moveTo(0, h);
    for (let i = 0; i <= 24; i++) x.lineTo((i / 24) * w, y - a * w * (0.5 + 0.5 * Math.sin(i * 0.55 * k + k * 3) * Math.cos(i * 0.21 + k)));
    x.lineTo(w, h);
    x.fill();
  };
  hill(1, 0.3, 'rgba(60,34,60,.55)');
  hill(1.7, 0.16, 'rgba(38,24,38,.85)');
  x.fillStyle = '#1b1c22';
  x.fillRect(0, y, w, h - y);
  x.fillStyle = '#34363d';
  x.beginPath();
  x.moveTo(w * 0.6, y);
  x.lineTo(w * 0.64, y);
  x.lineTo(w * 1.02, h);
  x.lineTo(w * 0.1, h);
  x.fill();
  x.fillStyle = '#ffc93f';
  for (let i = 0; i < 6; i++) {
    const a = 1 - 0.8 ** (i * 1.5 + 0.6);
    const b = 1 - 0.8 ** (i * 1.5 + 1.3);
    const px = (q: number) => w * (0.62 - 0.06 * q);
    const py = (q: number) => y + (h - y) * q;
    x.beginPath();
    x.moveTo(px(a) - w * 0.012 * a, py(a));
    x.lineTo(px(a) + w * 0.012 * a, py(a));
    x.lineTo(px(b) + w * 0.012 * b, py(b));
    x.lineTo(px(b) - w * 0.012 * b, py(b));
    x.fill();
  }
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const put = (s: string, py: number, px: number, c: string) => {
    x.font = `800 ${px}px 'Barlow SC',Fredoka,system-ui,sans-serif`;
    const m = x.measureText(s).width;
    if (m > w * 0.88) x.font = `800 ${(px * w * 0.88) / m}px 'Barlow SC',Fredoka,system-ui,sans-serif`;
    x.fillStyle = c;
    x.fillText(s, w / 2, py);
  };
  put(big, h * 0.13, Math.min(w * 0.24, h * 0.16), '#ffffff');
  if (small) put(small, h * 0.24, Math.min(w * 0.11, h * 0.09), '#ffe3a0');
  x.restore();
}
function art(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const x = c.getContext('2d')!;
  poster(x, 0, 0, 320, 768, ['#20386e', '#c9563c', '#ffb648'], 'OURO', 'TRUCK');
  poster(x, 340, 0, 320, 768, ['#0f4a58', '#e0902c', '#ffe08a'], 'CORONEL', '680');
  poster(x, 680, 0, 344, 230, ['#31204e', '#b8405a', '#ffb060'], 'TROVÃO 600', '');
  poster(x, 680, 250, 344, 230, ['#1c5a8a', '#7fb8d0', '#ffe9b0'], 'COMETA 520', '');
  poster(x, 680, 500, 344, 230, ['#4a1c18', '#d0502c', '#ffd070'], 'BICUDO 480', '');
  // letreiro redondo
  const r = 120;
  x.translate(150, 900);
  x.fillStyle = '#1a1d22';
  x.beginPath();
  x.arc(0, 0, r, 0, 7);
  x.fill();
  x.lineWidth = 12;
  x.strokeStyle = '#f0a81f';
  x.beginPath();
  x.arc(0, 0, r - 7, 0, 7);
  x.stroke();
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillStyle = '#ffc93f';
  x.font = "800 76px 'Barlow SC',Fredoka,system-ui,sans-serif";
  x.fillText('OURO', 0, -18);
  x.fillStyle = '#fff';
  x.font = "800 44px 'Barlow SC',Fredoka,system-ui,sans-serif";
  x.fillText('TRUCK', 0, 38);
  x.setTransform(1, 0, 0, 1, 0, 0);
  // tela do balcão
  x.fillStyle = '#0c2233';
  x.fillRect(300, 780, 420, 232);
  x.fillStyle = '#ffc93f';
  x.fillRect(300, 1000, 420, 12);
  const hi = t('ouro.dl.hi', 'Bem-vindo');
  let s = 74;
  x.font = `800 ${s}px 'Barlow SC',Fredoka,system-ui,sans-serif`;
  s = Math.min(s, (s * 370) / x.measureText(hi).width);
  x.font = `800 ${s}px 'Barlow SC',Fredoka,system-ui,sans-serif`;
  x.fillStyle = '#fff';
  x.fillText(hi, 510, 890);
  const m = new THREE.CanvasTexture(c);
  m.colorSpace = THREE.SRGBColorSpace;
  m.anisotropy = 4;
  return m;
}
/** quadros numa malha só: [x, y, z, largura, altura, giro, região do atlas em px] */
function pictures(): THREE.BufferGeometry {
  const A: [number, number, number, number, number, number, [number, number, number, number]][] = [
    [-6.3, 3.5, Z0 + 0.08, 1.6, 3.84, 0, [0, 0, 320, 768]],
    [3.9, 3.5, Z0 + 0.08, 1.6, 3.84, 0, [340, 0, 320, 768]],
    [-1.2, 6.7, Z0 + 0.1, 2.3, 2.3, 0, [30, 780, 240, 240]],
    [6.6, 0.62, -8.2, 0, 0, 0, [300, 780, 420, 232]],
    [6.6, 2.9, Z0 + 0.06, 2.5, 1.38, 0, [300, 780, 420, 232]],
    [-X + 0.03, MY + 2.4, -8.4, 2.4, 1.6, Math.PI / 2, [680, 0, 344, 230]],
    [-X + 0.03, MY + 2.4, -3.2, 2.4, 1.6, Math.PI / 2, [680, 250, 344, 230]],
    [-X + 0.03, MY + 2.4, 4.2, 2.4, 1.6, Math.PI / 2, [680, 500, 344, 230]],
    [X - 0.03, 2.2, 6, 2.7, 1.8, -Math.PI / 2, [680, 0, 344, 230]],
    [12.6, MY + 2.2, Z0 + 0.03, 2.7, 1.8, 0, [680, 250, 344, 230]],
  ];
  const p: number[] = [];
  const uv: number[] = [];
  const ix: number[] = [];
  for (const [x, y, z, w, h, a, r] of A) {
    if (!w) continue;
    const k = p.length / 3;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      p.push(x + ((i * w) / 2) * Math.cos(a), y + (j * h) / 2, z - ((i * w) / 2) * Math.sin(a));
      uv.push((r[0] + ((i + 1) / 2) * r[2]) / 1024, 1 - (r[1] + ((1 - j) / 2) * r[3]) / 1024);
    }
    ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  return g;
}
/** rua do lado de fora da vidraça */
function outside(night: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, 256);
  for (const [k, q] of (night ? [[0, '#0d1a33'], [0.6, '#24406a'], [0.72, '#4a5f7c']] : [[0, '#5fa6dc'], [0.5, '#a9d3ec'], [0.72, '#e6f1ee']]) as [number, string][]) g.addColorStop(k, q);
  x.fillStyle = g;
  x.fillRect(0, 0, 1024, 256);
  const band = (y: number, a: number, f: number, col: string) => {
    x.fillStyle = col;
    x.beginPath();
    x.moveTo(0, 256);
    for (let i = 0; i <= 256; i++) x.lineTo(i * 4, y - a * (0.5 + 0.3 * Math.sin(i * f) + 0.2 * Math.sin(i * f * 2.7 + 2)));
    x.lineTo(1024, 256);
    x.fill();
  };
  band(182, 34, 0.05, night ? '#1c3049' : '#8fb3ae');
  band(190, 26, 0.21, night ? '#142519' : '#4f7f45');
  x.fillStyle = night ? '#20242a' : '#8b9094';
  x.fillRect(0, 196, 1024, 60);
  x.fillStyle = night ? '#8a7434' : '#f0c43c';
  for (let i = 0; i < 16; i++) x.fillRect(i * 64 + 10, 224, 34, 4);
  x.fillStyle = night ? '#2c3036' : '#c9ccca';
  x.fillRect(0, 190, 1024, 8);
  if (night) {
    x.fillStyle = '#ffe9b0';
    for (let i = 0; i < 40; i++) x.fillRect((i * 397) % 1024, 160 + ((i * 53) % 24), 4, 4);
  }
  const m = new THREE.CanvasTexture(c);
  m.colorSpace = THREE.SRGBColorSpace;
  return m;
}
/** o que a lataria reflete: paredes claras, fileiras de luz e a vidraça da frente */
function hallEnv(night: boolean): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, 512);
  for (const [k, q] of [[0, '#565c63'], [0.26, '#7d858c'], [0.32, '#c3c7ca'], [0.5, '#d4d7d8'], [0.53, '#8d9091'], [1, '#6a6b6c']] as [number, string][]) g.addColorStop(k, q);
  x.fillStyle = g;
  x.fillRect(0, 0, 1024, 512);
  // vidraça da frente (+z fica em u = 0,25 da equiretangular)
  x.fillStyle = night ? '#1d3252' : '#dcecf6';
  x.fillRect(120, 150, 272, 116);
  x.fillStyle = '#4b5259';
  for (let i = 0; i <= 8; i++) x.fillRect(120 + i * 34 - 2, 150, 4, 116);
  x.fillStyle = '#4d6a78';
  x.fillRect(430, 176, 190, 74);
  x.shadowColor = x.fillStyle = '#fff';
  x.shadowBlur = 12;
  for (let i = 0; i < 4; i++) x.fillRect(i * 256 + 40, 84, 176, 22);
  for (let i = 0; i < 8; i++) x.fillRect(i * 128 + 20, 132, 88, 8);
  const m = new THREE.CanvasTexture(c);
  m.colorSpace = THREE.SRGBColorSpace;
  m.mapping = THREE.EquirectangularReflectionMapping;
  return m;
}
/** facho dos refletores: cone que some para cima */
const BEAM = {
  vertexShader: 'varying float vK; varying vec3 vN; varying vec3 vP; void main() { vK = uv.y; vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * p; }',
  fragmentShader: 'varying float vK; varying vec3 vN; varying vec3 vP; void main() { float f = abs(dot(normalize(vN), normalize(-vP))); gl_FragColor = vec4(vec3(1.0, 0.72, 0.4) * 0.55 * pow(f, 1.6) * (1.0 - vK) * (1.0 - vK), 1.0); }',
};
const GLASS = { zenith: new THREE.Color(0x767e86), horizon: new THREE.Color(0xaab1b6), sunColor: new THREE.Color(0xffffff) };

export class Hall {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.2, 90);
  private floor: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private mirror: FloorMirror | null = null;
  private sun = new THREE.DirectionalLight(0xfff8ee, 1.7);
  private bin: { dispose(): void }[] = [];
  private env: THREE.Texture;
  private wasEnv: THREE.Texture | null = null;
  private yaw = 0.62;
  private pitch = 0.16;
  private dist = 12;
  private zoom = 1;
  private to = { yaw: 0.62, pitch: 0.13 };
  private fresh = true;
  /** girando sozinho em volta do caminhão */
  spin = true;
  /** área livre da tela para o caminhão: [esquerda, topo, direita, baixo] em pontos */
  readonly free = [0, 0, 0, 0];

  constructor(
    private r: THREE.WebGLRenderer,
    private truck: Hauler,
    readonly tier: Tier,
  ) {
    const hour = new Date().getHours();
    const night = hour < 6 || hour >= 18;
    const { scene, sun } = this;
    scene.background = new THREE.Color(0x565d65);
    sun.position.set(5, 10, 9);
    sun.target.position.set(0, 1, CZ);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(tier >= 2 ? 2048 : 1024);
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 26 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.014;
    const back = new THREE.DirectionalLight(0xdfe9ff, 0.9);
    back.position.set(-7, 6, -5);
    scene.add(sun, sun.target, back, new THREE.HemisphereLight(0xf6f8fb, 0x8b8680, tier >= 2 ? 3 : 1.5));
    for (const f of [shell, deck]) scene.add(part(f, 90, 0.05));
    scene.traverse((o) => ((o as THREE.Mesh).receiveShadow = true));
    const keep = <T extends { dispose(): void }>(o: T): T => (this.bin.push(o), o);
    const add = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const q = new THREE.Mesh(keep(g), keep(m));
      scene.add(q);
      return q;
    };
    add(pictures(), new THREE.MeshBasicMaterial({ map: keep(art()), color: 0xd8d8d8 }));
    const street = add(new THREE.PlaneGeometry(64, 16), new THREE.MeshBasicMaterial({ map: keep(outside(night)), side: THREE.BackSide }));
    street.position.set(0, 4.4, Z1 + 7);
    // fachos dos refletores
    const beam = keep(new THREE.CylinderGeometry(1, 0.09, 3.4, 20, 1, true).translate(0, 1.7, 0));
    const bm = keep(new THREE.ShaderMaterial({ ...BEAM, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    for (const x of [1, -1]) for (const z of [1, -1]) {
      const q = new THREE.Mesh(beam, bm);
      q.position.set(x * (DW + 0.75), 0.26, CZ + z * 4.3);
      q.rotation.set(0, Math.atan2(-x, -z * 0.35), 0, 'YXZ');
      q.rotateX(Math.PI / 2 - 0.75);
      q.renderOrder = 5;
      scene.add(q);
    }
    // níveis 2 e 3 espelham; 0 e 1 fazem a conta no próprio piso
    if (tier >= 2) this.mirror = new FloorMirror(tier === 3 ? 1024 : 640, 4);
    this.floor = new THREE.Mesh(
      new THREE.PlaneGeometry(X * 2, Z1 - Z0),
      new THREE.ShaderMaterial({
        defines: this.mirror ? { MIRROR: 1 } : {},
        uniforms: { tDiffuse: { value: this.mirror?.texture ?? null }, textureMatrix: { value: this.mirror?.matrix ?? new THREE.Matrix4() }, uDay: { value: night ? 0 : 1 } },
        vertexShader: FLOOR_V,
        fragmentShader: FLOOR_F,
      }),
    );
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.set(0, 0, (Z0 + Z1) / 2);
    keep(this.floor.geometry);
    keep(this.floor.material);
    scene.add(this.floor);
    this.env = keep(hallEnv(night));
  }
  enter(): void {
    const { truck } = this;
    this.scene.add(truck.root);
    for (const o of [truck.root, truck.body, truck.cab]) {
      o.position.set(0, 0, 0);
      o.rotation.set(0, 0, 0);
    }
    truck.root.position.y = DECK;
    const m = truck.paint.mat as THREE.MeshStandardMaterial;
    if (m.envMap) {
      this.wasEnv = m.envMap;
      m.envMap = this.env;
    }
    this.r.shadowMap.autoUpdate = false;
    this.dirty();
  }
  leave(to: THREE.Object3D): void {
    const { truck } = this;
    truck.kit().night(0);
    truck.root.position.y = 0;
    if (this.wasEnv) (truck.paint.mat as THREE.MeshStandardMaterial).envMap = this.wasEnv;
    this.wasEnv = null;
    this.r.shadowMap.autoUpdate = true;
    to.add(truck.root);
  }
  /** trocou de caminhão: rodas no lugar, faróis acesos e sombra nova */
  dirty(): void {
    const { truck } = this;
    const k = truck.kit();
    k.wheels.forEach((w, i) => {
      w.o.position.set((w.o.userData.s as number) * (w.steer ? k.def.xf : k.def.xr), k.def.r, [k.def.front, ...k.def.rear][i >> 1]);
      w.o.rotation.set(0, w.steer ? 0.3 : 0, 0);
    });
    truck.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      // facho do farol, brilho e vidro não fazem sombra
      m.castShadow = !(m.material as THREE.Material).transparent;
      m.receiveShadow = true;
    });
    truck.cockpit.show(false);
    k.night(0.85);
    this.fresh = true;
  }
  drag(dx: number, dy: number): void {
    this.spin = false;
    this.to.yaw -= dx * 0.008;
    this.to.pitch = Math.max(0.03, Math.min(0.5, this.to.pitch + dy * 0.004));
  }
  pinch(k: number): void {
    this.zoom = Math.max(0.62, Math.min(1.15, this.zoom * k));
  }
  render(W: number, H: number, dt: number): void {
    const { camera: cam, to, truck, r } = this;
    if (this.spin) to.yaw += dt * 0.16;
    const k = 1 - Math.exp(-dt * 6);
    this.yaw += (to.yaw - this.yaw) * k;
    this.pitch += (to.pitch - this.pitch) * k;
    this.dist += (12 * this.zoom - this.dist) * k;
    beamU.uK.value = 0;
    truck.glass.update(dt, 0, 0, { ...GLASS, dir: this.sun.position });
    const [l, tp, ri, b] = this.free;
    const w = Math.max(80, W - l - ri);
    const h = Math.max(80, H - tp - b);
    const cp = Math.cos(this.pitch);
    const y = 1.85;
    cam.position.set(Math.sin(this.yaw) * cp * this.dist, y + Math.sin(this.pitch) * this.dist, CZ + Math.cos(this.yaw) * cp * this.dist);
    // encosta no vidro do escritório e nas paredes sem atravessar; a abertura compensa a distância que faltou
    cam.position.x = Math.max(ML + 0.5, Math.min(X - 0.7, cam.position.x));
    cam.position.z = Math.max(Z0 + 0.8, Math.min(Z1 - 0.8, cam.position.z));
    const lost = this.dist / Math.max(4, Math.hypot(cam.position.x, cam.position.y - y, cam.position.z - CZ));
    const base = 2 * Math.tan((16 * Math.PI) / 180);
    cam.fov = (2 * Math.atan(Math.min(1.5, base * Math.max(H / h, (H / w) * 1.7) * 0.5 * lost)) * 180) / Math.PI;
    cam.aspect = W / H;
    cam.lookAt(0, y, CZ);
    cam.setViewOffset(W, H, (ri - l) / 2, (b - tp) / 2, W, H);
    cam.updateProjectionMatrix();
    if (this.fresh) {
      this.fresh = false;
      r.shadowMap.needsUpdate = true;
    }
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1;
    r.setRenderTarget(null);
    this.mirror?.render(r, this.scene, cam, this.floor, [...truck.inside, truck.glass.mesh]);
    r.render(this.scene, cam);
  }
  dispose(): void {
    for (const o of this.bin) o.dispose();
    this.mirror?.dispose();
    this.sun.shadow.map?.dispose();
    // o material é da casa (mats.ts); só as malhas do salão saem
    this.scene.traverse((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.dispose());
  }
}
