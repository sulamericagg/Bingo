/* ============================================================
 *  PINTURA DE CAMINHÃO — tinta com verniz, metálica com purpurina, fosca ou espelhada, e desenhos na
 *  lataria (onda, chama, faixas, lapidado). Quem modela marca a cor com um código (PAINT.*); o resto são
 *  números que mudam na hora, em todos os níveis de detalhe.
 * ============================================================ */
import * as THREE from 'three';
import { lod } from '../../model/level';
import { solidMat } from '../../model/mats';
import { DIRT_GLSL, DIRT_PARS, DROPS_GLSL } from './dirt';
import { roadEnv } from './env';

/** cores-código que a modelagem usa no lugar da cor final */
export const PAINT = { corpo: 0xff00ff, detalhe: 0xff0080, roda: 0xff00bc } as const;
export const LIVERIES = ['liso', 'onda', 'chama', 'faixas', 'lapidado', 'nobre'] as const;
export type Livery = (typeof LIVERIES)[number];
/** [metal, aspereza, purpurina, verniz] */
export const FINISH = {
  brilho: [0, 0.32, 0, 1],
  metalica: [0.55, 0.36, 1, 1],
  perola: [0.3, 0.3, 0.6, 1],
  fosca: [0.1, 0.62, 0, 0.08],
  espelho: [1, 0.15, 0, 0.6],
} as const;
export type FinishKind = keyof typeof FINISH;
/** força da segunda cor */
export const FLIPS = { nada: 0, leve: 0.55, forte: 1 } as const;
export type FlipKind = keyof typeof FLIPS;
/** quanto da segunda cor aparece: nada de frente, tudo de lado */
export const FLIP_GLSL = 'float flipF(vec3 n, vec3 v) { return smoothstep(0.1, 0.72, 1.0 - abs(dot(normalize(n), normalize(v)))); }';

export interface PaintMat {
  mat: THREE.Material;
  body: THREE.Color;
  trim: THREE.Color;
  rim: THREE.Color;
  /** flip = segunda cor, que aparece no reflexo conforme o ângulo; flipK 0..1 */
  set(o: { finish: FinishKind; livery: Livery; rimFinish: FinishKind; trimFinish?: FinishKind; flip?: string; flipK?: number }): void;
  /** sujeira 0..1 e molhado 0..1 da lataria inteira; `map` = mapa da lavagem (dirt.ts), só com o caminhão parado na origem */
  grime(dirt: number, wet?: number, map?: THREE.Texture | null): void;
  /** pintura de fábrica 0 … 1 queimada de sol e enferrujada */
  age(k: number): void;
  /** visto da cabine: a lataria por dentro não tem barro */
  inside(on: boolean): void;
}
export function paintMat(): PaintMat {
  let idade = 0;
  let dentro = false;
  const base = solidMat();
  const hi = lod() === 0;
  const body = new THREE.Color(0xc2261c);
  const trim = new THREE.Color(0xf3ead6);
  const rim = new THREE.Color(0xcfd3d6);
  const fin = { value: new THREE.Vector4(0, 0.3, 0, 1) };
  const rf = { value: new THREE.Vector4(1, 0.2, 0, 0) };
  const tf = { value: new THREE.Vector4(0, 0.3, 0, 1) };
  const flip = { value: new THREE.Color(1, 1, 1) };
  const flipK = { value: 0 };
  const liv = { value: 0 };
  const dirt = { value: new THREE.Vector4(0, 0, 0, 0) };
  const wash = { value: null as THREE.Texture | null };
  let mat: THREE.Material;
  if (hi) {
    mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, envMap: roadEnv(), envMapIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.05 });
  } else mat = base.clone();
  mat.onBeforeCompile = (sh, r) => {
    base.onBeforeCompile(sh, r);
    Object.assign(sh.uniforms, { uP1: { value: body }, uP2: { value: trim }, uP3: { value: rim }, uPF: fin, uPR: rf, uPT: tf, uFlip: flip, uFlipK: flipK, uLiv: liv, uDirt: dirt, uWash: wash });
    sh.vertexShader = sh.vertexShader.replace('varying vec4 vGM;', 'varying vec4 vGM; varying vec3 vDW; varying vec3 vDN;').replace('vGN = normal;', 'vGN = normal; vDW = (modelMatrix * vec4(position, 1.0)).xyz; vDN = mat3(modelMatrix) * normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        'float gbR; float gbMe;',
        /* glsl */ `${DIRT_PARS}uniform vec3 uP1; uniform vec3 uP2; uniform vec3 uP3; uniform vec4 uPF; uniform vec4 uPR; uniform float uLiv; uniform vec4 uPT; uniform vec3 uFlip; uniform float uFlipK;
${FLIP_GLSL}
float gbCoat = 0.0;
float pLine(float d, float w) { float a = fwidth(d) + 1e-5; return smoothstep(w + a, w - a, abs(d)); }
float pStep(float d) { float a = fwidth(d) + 1e-5; return smoothstep(-a, a, d); }
float pH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
// x = cor de detalhe, y = filete claro
vec2 gbLivery(vec3 p) {
  float z = p.z; float y = p.y; float ax = abs(p.x);
  // na frente o desenho segue pela largura em vez de seguir pelo fundo
  float t = z < 5.55 ? 5.55 - z : -(1.2 - ax) * 0.8;
  if (uLiv < 0.5) return vec2(0.0);
  if (uLiv < 1.5) {
    float e = 1.62 + 0.30 * smoothstep(-0.8, 2.2, t) + 0.10 * sin(t * 2.6 + 0.6);
    float d = e - y;
    return vec2(pStep(d), max(pLine(d + 0.06, 0.016), pLine(d + 0.115, 0.006)));
  }
  if (uLiv < 2.5) {
    float u = (t + 0.9) * 0.62;
    float f = 1.55 + 0.33 * sin(y * 0.0 + u * 9.0) * exp(-u * 0.5) ;
    float tongue = 0.0;
    float d = -9.0;
    for (int i = 0; i < 5; i++) {
      float fi = float(i); float yc = 1.36 + fi * 0.33; float len = 1.25 + 0.75 * fract(fi * 0.618 + 0.3);
      float k = clamp((t + 1.0) / (len + 1.0), 0.0, 1.2);
      float w = 0.21 * (1.0 - k) * (1.0 + 0.35 * sin(k * 7.0)) - 0.02 * step(1.0, k);
      float c = yc + 0.09 * sin(k * 6.0 + fi * 2.0) + 0.16 * k;
      d = max(d, w - abs(y - c));
    }
    return vec2(pStep(d), pLine(d + 0.022, 0.0075));
  }
  if (uLiv < 3.5) {
    float s = y - 1.42 - 0.34 * smoothstep(0.0, 2.1, t) - 0.05 * t;
    float a = pStep(0.13 - abs(s - 0.13)); float b = pStep(0.045 - abs(s - 0.36)); float c = pStep(0.02 - abs(s - 0.46));
    return vec2(max(a, b), c);
  }
  if (uLiv < 4.5) {
    vec2 q = vec2(t * 1.5 + ax * 0.6, y * 1.5); vec2 g = floor(q); vec2 f = fract(q);
    float s = mod(g.x + g.y, 2.0) < 1.0 ? f.x - f.y : f.x + f.y - 1.0;
    float id = pH(vec3(g, s > 0.0 ? 1.0 : 5.0));
    float k = smoothstep(2.9, 1.3, y + 0.35 * sin(t * 1.4));
    return vec2(step(id, k) * (0.35 + 0.65 * fract(id * 7.3)), pLine(s, 0.012) * step(id, k + 0.1) * 0.5);
  }
  // nobre: saia escura com volutas finas
  float e = 1.56 + 0.16 * smoothstep(0.2, 2.0, t); float d = e - y;
  float sc = 0.0;
  for (int i = 0; i < 3; i++) {
    // caracol de duas voltas que nasce do filete
    vec2 c = vec2(0.42 + float(i) * 0.62, 0.0); c.y = 1.56 + 0.16 * smoothstep(0.2, 2.0, c.x) + 0.182; vec2 q = vec2(t, y) - c; q.x *= mod(float(i), 2.0) < 0.5 ? 1.0 : -1.0;
    float r = length(q); float a = atan(q.x, -q.y); float n = floor(r / 0.075 - a / 6.28319 + 0.5); float th = a + 6.28319 * n;
    float hw = 0.0018 + 0.00042 * th; float aw = fwidth(r) + 1e-5;
    sc = max(sc, smoothstep(hw + aw, hw - aw, abs(r - 0.011937 * th)) * step(0.9, th) * step(th, 12.6));
    sc = max(sc, smoothstep(0.011 + aw, 0.011 - aw, r));
    sc = max(sc, pLine(q.y + 0.115 - 0.05 * cos((q.x - 0.31) * 9.0), 0.0045 * smoothstep(0.2, 0.03, abs(q.x - 0.31))) * step(abs(q.x - 0.31), 0.17));
  }
  return vec2(pStep(d), max(max(pLine(d + 0.035, 0.0085), pLine(d + 0.062, 0.003)), sc));
}
float gbR; float gbMe;`,
      )
      .replace(
        'vec3 col = vColor.rgb;',
        /* glsl */ `vec3 col = vColor.rgb;
  if (col.r > 0.995 && col.g < 0.004 && col.b > 0.12) {
    if (col.b > 0.9) {
      vec2 lv = gbLivery(vGP);
      vec4 f = uPF; col = mix(uP1, uP2, lv.x);
      // filete: claro sobre tinta escura, dourado quando a tinta é clara
      vec3 pin = mix(vec3(0.95, 0.93, 0.86), vec3(0.75, 0.42, 0.08), step(0.45, dot(uP1, vec3(0.33))));
      if (uLiv > 4.5) pin = mix(uP1, uP2, step(e_y(vGP), 0.0));
      col = mix(col, pin, lv.y);
      f = mix(f, uPT, lv.x); gbR = f.y; gbMe = f.x * (1.0 - lv.y); gbCoat = f.w;
      // purpurina: grãos que piscam conforme o ângulo; somem de longe
      float px = length(fwidth(vGP)); float nr = 1.0 - smoothstep(0.0008, 0.004, px);
      if (f.z > 0.0 && nr > 0.0) { float h = pH(floor(vGP * 520.0) + 3.0); vec3 V = normalize(vViewPosition); float s = pow(fract(h * 13.7 + dot(V, vec3(3.1, 5.3, 1.7)) * 2.0), 14.0); col *= 1.0 + nr * f.z * ((h - 0.5) * 0.3 + s * 1.6); }
    } else if (col.b < 0.35) { col = uP2; gbR = uPT.y; gbMe = uPT.x; gbCoat = uPT.w; }
    else { col = uP3; gbR = uPR.y; gbMe = uPR.x; gbCoat = uPR.w; }
    if (uFlipK > 0.0) col = mix(col, uFlip, uFlipK * flipF(vNormal, vViewPosition));
  }`,
      )
      .replace('if (uLiv > 4.5) pin = mix(uP1, uP2, step(e_y(vGP), 0.0));', 'if (uLiv > 4.5) pin = uP2;')
      .replace('gbH = dA.r * 0.6', DIRT_GLSL + '\n  gbH = dA.r * 0.6')
      .replace('diffuseColor.rgb = col * (1.0 - gbGlow);', DROPS_GLSL + '\n  diffuseColor.rgb = col * (1.0 - gbGlow);')
      // metal liso: o grão do relevo comum viraria quadradinho de perto
      .replace('+ 0.0012 * gbMe;', ';')
      .replace('(dA.b - 0.5) * 0.16 * (1.0 - soil)', '(dA.r - 0.5) * 0.12 * (1.0 - soil) * (1.0 - gbCoat)')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
  material.clearcoat *= gbCoat * (1.0 - smoothstep(0.35, 0.8, gbR));
#endif`)
      .replace('radiance *= gbSky();', 'radiance *= gbSky();\n#ifdef USE_CLEARCOAT\n clearcoatRadiance *= gbSky();\n#endif');
  };
  mat.customProgramCacheKey = () => 'gb-paint3-' + (hi ? 'hi' : 'lo');
  return {
    mat,
    body,
    trim,
    rim,
    set(o) {
      fin.value.fromArray(FINISH[o.finish]);
      rf.value.fromArray(FINISH[o.rimFinish]);
      tf.value.fromArray(FINISH[o.trimFinish ?? 'brilho']);
      if (o.flip) flip.value.set(o.flip);
      flipK.value = o.flip ? (o.flipK ?? 0) : 0;
      liv.value = LIVERIES.indexOf(o.livery);
    },
    grime(d, wet = 0, map = null) {
      dirt.value.set(d, wet, map ? 1 : 0, dirt.value.w);
      wash.value = map;
    },
    age(k) {
      idade = k;
      dirt.value.w = dentro ? -1 - idade : idade;
    },
    inside(on) {
      dentro = on;
      dirt.value.w = dentro ? -1 - idade : idade;
    },
  };
}
