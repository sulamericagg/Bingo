/* ============================================================
 *  GARIMPO — chão da estrada: UMA malha contínua (asfalto, acostamento, valeta, barranco e morro)
 *  e um material só. Não há emenda para aparecer: o asfalto é pintado por pixel em cima do terreno
 *  (src/3d/nature), com borda esfarelada, trilha de pneu, remendo de contorno torto, rachadura e
 *  faixa gasta. Também: a serra ao longe (malha de vértices fixos no mundo) e o rio com margem.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { fbm2, lerpSplat, NL, setSplat, splatAttributes, terrainMaterial, TL, vnoise2 } from '../nature';
import { fluidMaterial, type Sky, type GfxQ } from '../gfx';
import { type RoadLook, type Soil, SOIL } from './look';
import asfaltoUrl from './asfalto.webp';
import soloUrl from './solo.webp';
import { DS, HALF, RIVER_Y, type Bridge, type Road, YARD } from './road';

export const EDGE = 128;
const COLS = [3, HALF, 6.7, 7.9, 9.3, 11, 13.2, 16, 20, 25, 31, 38, 46, 56, 68, 82, 100, EDGE];
const COLS0 = [HALF, 7, 9.2, 11.6, 16, 22, 30, 41, 56, 76, 100, EDGE];
const O = [0, 0, 0, 0, 0];
const ss = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** foto de verdade (Poly Haven, CC0): R = tom, GB = relevo */
const fotos = new Map<string, THREE.Texture>();
function foto(url: string): THREE.Texture {
  let t = fotos.get(url);
  if (!t) {
    t = new THREE.TextureLoader().load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    fotos.set(url, t);
  }
  return t;
}
/* ------------------------------ textura de ruído do asfalto ------------------------------ */
let nT: THREE.DataTexture | null = null;
/** ladrilho: R brita miúda · G manchas médias · B rachaduras (malha irregular) · A manchas grandes */
export function roadNoise(): THREE.DataTexture {
  if (nT) return nT;
  const N = 256;
  let s = 90210;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const oct = (per: number) => {
    const g = new Float32Array(per * per).map(rnd);
    return (x: number, y: number) => {
      const fx = (x / N) * per;
      const fy = (y / N) * per;
      const i = Math.floor(fx);
      const j = Math.floor(fy);
      let u = fx - i;
      let v = fy - j;
      u = u * u * (3 - 2 * u);
      v = v * v * (3 - 2 * v);
      const q = (a: number, b: number) => g[(((b % per) + per) % per) * per + (((a % per) + per) % per)];
      return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v;
    };
  };
  const a = [oct(128), oct(80), oct(32), oct(16), oct(8), oct(4), oct(9), oct(11)];
  // células tortas para as rachaduras
  const C = 9;
  const px = new Float32Array(C * C).map(rnd);
  const py = new Float32Array(C * C).map(rnd);
  const d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const wx = x + (a[2](x, y) - 0.5) * 20 + (a[3](y, x) - 0.5) * 14;
      const wy = y + (a[2](x + 77, y + 31) - 0.5) * 20 + (a[3](x + 40, y) - 0.5) * 14;
      const fx = (wx / N) * C;
      const fy = (wy / N) * C;
      let f1 = 9;
      let f2 = 9;
      for (let j = Math.floor(fy) - 1; j <= Math.floor(fy) + 1; j++)
        for (let i = Math.floor(fx) - 1; i <= Math.floor(fx) + 1; i++) {
          const k = (((j % C) + C) % C) * C + (((i % C) + C) % C);
          const r = Math.hypot(i + px[k] - fx, j + py[k] - fy);
          if (r < f1) {
            f2 = f1;
            f1 = r;
          } else if (r < f2) f2 = r;
        }
      const o = (y * N + x) * 4;
      d[o] = 255 * Math.min(1, Math.max(0, rnd() * 0.45 + a[0](x, y) * 0.55));
      d[o + 1] = 255 * (a[1](x, y) * 0.2 + a[2](x, y) * 0.35 + a[3](x, y) * 0.45);
      d[o + 2] = 255 * Math.max(0, 1 - (f2 - f1) / 0.05);
      d[o + 3] = 255 * Math.min(1, Math.max(0, (a[3](x, y) * 0.2 + a[4](x, y) * 0.35 + a[5](x, y) * 0.45 - 0.2) * 1.65));
    }
  nT = new THREE.DataTexture(d, N, N);
  nT.wrapS = nT.wrapT = THREE.RepeatWrapping;
  nT.minFilter = THREE.LinearMipmapLinearFilter;
  nT.magFilter = THREE.LinearFilter;
  nT.generateMipmaps = true;
  nT.anisotropy = 4;
  nT.needsUpdate = true;
  return nT;
}

/* ------------------------------ material ------------------------------ */
export interface RoadU {
  /** 0 seco … 1 encharcado */
  uWet: { value: number };
  /** cor do céu que a pista molhada devolve */
  uSkyC: { value: THREE.Color };
  /** farol sem luz do three: ponto no mundo e força (0 = desligado) */
  uHead: { value: THREE.Vector4 };
  uAlto: { value: number };
  /** farol inteiro de cada lado (1/0): +x, −x */
  uFar: { value: THREE.Vector2 };
  /** outros veículos: xyz do farol, força / rumo x, z e meia-distância entre os faróis */
  uOut: { value: THREE.Vector4[] };
  uOutD: { value: THREE.Vector3[] };
  /** farol de milha: leque largo e curto, até a beira */
  uMilha: { value: number };
  /** lâmina de água 0..1 e as quatro poças mais perto (x, z, raio, força) */
  uAgua: { value: number };
  uPoca: { value: THREE.Vector4[] };
  uHeadD: { value: THREE.Vector3 };
  /** quanto a origem andou: a textura do chão não escorrega */
  uOrg: { value: THREE.Vector2 };
  /** estrada de terra: 0 seca com poeira … 1 barral */
  uLama: { value: number };
}
/** terreno + asfalto. A malha tem aSplat0..2, cor e aRoad (lado, s no pedaço, piso de pátio, faixa amarela: faixa.ts) */
/** o que muda no pixel quando a estrada tem `look`: remendo raro, menor e mais claro, que não se repete; pasto com tom que varia de coxilha a coxilha */
const SOLTO: [string, string][] = [
  // encosta: a textura vem do lado certo já a partir de ~35 graus, com a troca desfeita por ruído (sem esticar nem riscar)
  ['vec2 uv = an.y > 0.6 ? vTW.xz', 'vec2 uv = an.y + (texture2D(uRdN, vTW.xz * 0.11 + vTW.y * 0.07).g - 0.5) * 0.12 > 0.82 ? vTW.xz'],
  [
    'float pt = texture2D(uRdN, vec2(la * 0.06 + 0.7, rs * 0.025 + 0.55)).a + (nA.g - 0.5) * 0.16;',
    `float pw = (vTW.x + vTW.z) * 0.0004; float pr = rs * 0.031 + floor(pw * 7.0) * 0.37; float pc = floor(pr); float ph = fract(sin(pc * 91.7 + floor(vTW.x * 0.004) * 13.1 + floor(vTW.z * 0.004) * 7.7) * 43758.5);
      float pf = pr - pc; float pt = texture2D(uRdN, vec2(la * 0.085 + 0.7 + ph * 5.3, rs * 0.06 + ph * 3.1)).a + (nA.g - 0.5) * 0.2;
      pt = (pt - 0.085) * smoothstep(0.0, 0.2, pf) * smoothstep(1.0, 0.8, pf) * step(0.62, ph);`,
  ],
  ['as = mix(as, vec3(0.062, 0.061, 0.066) * (0.9 + nA.g * 0.3), pm * 0.8);', 'as = mix(as, vec3(0.1, 0.098, 0.099) * (0.9 + nA.g * 0.3), pm * 0.5);'],
  ['as *= 1.0 - 0.45 * smoothstep(0.715, 0.735, pt) * (1.0 - pm);', 'as *= 1.0 - 0.16 * smoothstep(0.715, 0.735, pt) * (1.0 - pm);'],
  ['as *= 1.0 - 0.42 * smoothstep(0.3, 0.9, nA.b) * old;', 'as *= 1.0 - 0.2 * smoothstep(0.3, 0.9, nA.b) * old;'],
  ['smoothstep(0.3, 0.75, nA.g * 0.55 + nB.a * 0.6) * 0.6;', 'smoothstep(0.3, 0.75, nA.g * 0.55 + nB.a * 0.6) * 0.34;'],
  [
    'col *= 0.62 + 0.24 * g1.g + 0.12 * g1.r + 0.4 * (0.55 * g2.a + 0.45 * g2.g);',
    `vec4 g3 = texture2D(uRdN, vTW.xz * 0.0043 + 0.11); vec4 g4 = texture2D(uRdN, vTW.zx * 0.0125 + 0.63);
  col *= 0.6 + 0.2 * g1.g + 0.1 * g1.r + 0.3 * (0.55 * g2.a + 0.45 * g2.g) + 0.26 * g3.a;
  // pasto seco no alto, verde na baixada: tom quente e frio em manchas grandes, só onde é capim
  float gq = clamp((col.g - max(col.r * 0.92, col.b * 1.6)) * 6.0, 0.0, 1.0); float gt = g3.a * 0.62 + g4.a * 0.38 - 0.42;
  col = mix(col, col * vec3(1.0 + gt * 0.85, 1.0 + gt * 0.3, 1.0 - gt * 0.35), gq);`,
  ],
];
export function roadMaterial(tier: Tier, solto = false): THREE.MeshLambertMaterial & { u: RoadU } {
  const m = terrainMaterial({ tier: Math.max(1, tier) }) as THREE.MeshLambertMaterial & { u: RoadU };
  const base = m.onBeforeCompile;
  const u: RoadU = { uAlto: { value: 0 }, uFar: { value: new THREE.Vector2(1, 1) }, uOut: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uOutD: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0, 1, 0.7)) }, uLama: { value: 0.2 }, uMilha: { value: 0 }, uAgua: { value: 0 }, uPoca: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 1, 0)) }, uWet: { value: 0 }, uSkyC: { value: new THREE.Color(0.5, 0.6, 0.7) }, uHead: { value: new THREE.Vector4(0, 0, 0, 0) }, uHeadD: { value: new THREE.Vector3(0, 0, 1) }, uOrg: { value: new THREE.Vector2() } };
  m.u = u;
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => {
    base.call(m, sh, r);
    sh.uniforms.uRdN = { value: roadNoise() };
    sh.uniforms.uAsf = { value: foto(asfaltoUrl) };
    sh.uniforms.uSol = { value: foto(soloUrl) };
    sh.uniforms.uWet = u.uWet;
    sh.uniforms.uSkyC = u.uSkyC;
    sh.uniforms.uHead = u.uHead;
    sh.uniforms.uHeadD = u.uHeadD;
    sh.uniforms.uAlto = u.uAlto;
    sh.uniforms.uFar = u.uFar;
    sh.uniforms.uOut = u.uOut;
    sh.uniforms.uOutD = u.uOutD;
    sh.uniforms.uMilha = u.uMilha;
    sh.uniforms.uAgua = u.uAgua;
    sh.uniforms.uPoca = u.uPoca;
    sh.uniforms.uOrg = u.uOrg;
    sh.uniforms.uLama = u.uLama;
    sh.vertexShader = sh.vertexShader.replace('vTW = (modelMatrix * vec4(transformed, 1.0)).xyz;', 'vTW = (modelMatrix * vec4(transformed, 1.0)).xyz + vec3(uOrg.x, 0.0, uOrg.y);').replace('#include <common>', '#include <common>\nuniform vec2 uOrg; attribute vec4 aRoad; varying vec4 vRd;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRd = aRoad;');
    sh.fragmentShader = sh.fragmentShader
      // três camadas no mesmo ponto: desconta a terceira, senão a troca da segunda risca uma linha no chão
      .replace('float f = b2 / max(b1 + b2, 1e-4);', `float b3 = 0.0; for (int i = 0; i < ${NL}; i++) if (i != i1 && i != i2) b3 = max(b3, w[i]);
  float f = (b2 - b3) / max(b1 + b2 - 2.0 * b3, 1e-3);`)
      .replace('#include <common>', '#include <common>\nuniform sampler2D uAsf; uniform sampler2D uSol; vec2 gRel = vec2(0.0); uniform sampler2D uRdN; uniform vec2 uOrg; uniform float uWet; uniform vec3 uSkyC; uniform vec4 uHead; uniform vec3 uHeadD; uniform float uAlto; uniform vec2 uFar; uniform vec4 uOut[4]; uniform vec3 uOutD[4]; float gBarro = 0.0; float gAtol = 0.0; float gLus = 0.0; float gPudB = 0.0; uniform float uLama; uniform float uMilha; uniform float uAgua; uniform vec4 uPoca[4]; float gAgua = 0.0; varying vec4 vRd; float gRoad = 0.0; float gPud = 0.0;')
      .replace(
        'diffuseColor.rgb *= col;',
        /* glsl */ `
  // mancha e grão no mundo, em duas escalas: o pasto não vira tapete liso (nem no Mínimo)
  vec4 g1 = texture2D(uRdN, vTW.xz * 0.21);
  vec4 g2 = texture2D(uRdN, vTW.zx * 0.027 + 0.37);
  col *= 0.62 + 0.24 * g1.g + 0.12 * g1.r + 0.4 * (0.55 * g2.a + 0.45 * g2.g);
  // relevo e grão de foto: pedrisco no asfalto, torrão na terra; de longe a própria textura alisa
  vec3 fA = texture2D(uAsf, vTW.xz * 0.5).rgb;
  vec3 fS = texture2D(uSol, vTW.xz * 0.4).rgb;
  col *= 1.0 + (fS.r - 0.5) * 0.5;
  float la = vRd.x; float al = abs(la); float rs = vRd.y;
  if (al < 7.8 || vRd.z > 0.02) {
    vec4 nA = texture2D(uRdN, vec2(la, rs) * 0.1);
    vec4 nB = texture2D(uRdN, vec2(la * 0.0375 + 0.31, rs * 0.0125 + 0.17));
    vec4 nC = texture2D(uRdN, vec2(la * 0.5, rs * 0.5) + 0.43);
    // borda esfarelada: o asfalto acaba em dentes, não numa régua
    float edge = ${HALF.toFixed(2)} + (nA.g - 0.5) * 0.75 + (nB.a - 0.5) * 0.5 + (nC.r - 0.5) * 0.12;
    // estrada de terra: a beira entra e sai do mato, sem régua
    // onde o asfalto acaba: a terra entra em línguas pela pista, primeiro nas beiras
    float bq0 = clamp(vRd.w * -0.05, 0.0, 1.0);
    gAtol = clamp(vRd.w * -0.05 - 1.0, 0.0, 1.0);
    float bar = smoothstep(0.4, 0.62, bq0 + ((nA.g - 0.5) * 0.7 + (nB.a - 0.5) * 1.1 + (nC.r - 0.5) * 0.3 + al * 0.05 - 0.13) * 4.0 * bq0 * (1.0 - bq0));
    edge += bar * ((nA.g - 0.5) * 1.5 + (nB.a - 0.5) * 1.3 - 0.1);
    float aa = max(fwidth(al), 0.02);
    float rd = (1.0 - smoothstep(edge - 0.05 - aa, edge + 0.05 + aa, al)) * step(-0.5, vRd.z);
    float pn = vRd.z + (nA.g - 0.5) * 0.5 + (nC.r - 0.5) * 0.1;
    float pad = smoothstep(0.46, 0.56, pn);
    gRoad = max(rd, pad);
    if (gRoad > 0.001) {
      float grit = 0.72 + 0.56 * nC.r;
      vec3 as = mix(vec3(0.105, 0.104, 0.108), vec3(0.185, 0.18, 0.175), clamp(nB.a * 0.75 + nA.g * 0.4 - 0.1, 0.0, 1.0));
      // pista: trilha de pneu lisa e escura, meio da faixa com pingo de óleo
      float ln = abs(al - 1.9);
      float tr = exp(-pow((ln - 0.95) / 0.34, 2.0));
      float oil = exp(-pow(ln / 0.3, 2.0));
      float on = 1.0 - smoothstep(4.0, 4.4, al);
      as *= 1.0 - (tr * 0.2 + oil * 0.13) * on * (0.55 + nB.g * 0.9);
      // remendo: mancha torta e comprida de asfalto novo, com a borda de piche
      float pt = texture2D(uRdN, vec2(la * 0.06 + 0.7, rs * 0.025 + 0.55)).a + (nA.g - 0.5) * 0.16;
      float pm = smoothstep(0.74, 0.755, pt);
      as = mix(as, vec3(0.062, 0.061, 0.066) * (0.9 + nA.g * 0.3), pm * 0.8);
      as *= 1.0 - 0.45 * smoothstep(0.715, 0.735, pt) * (1.0 - pm);
      // rachadura só onde o asfalto está velho
      float old = smoothstep(0.42, 0.8, nB.g * 0.45 + nB.a * 0.65) * (1.0 - pm);
      as *= 1.0 - 0.42 * smoothstep(0.3, 0.9, nA.b) * old;
      as *= grit * (1.0 + (fA.r - 0.5) * 0.75);
      // acostamento: mais claro e com terra que a roda joga
      float sh = smoothstep(3.95, 4.3, al) * rd;
      as = mix(as, as * 1.22 + vec3(0.012, 0.008, 0.004), sh * 0.8);
      vec3 dust = col * vec3(1.0, 0.92, 0.85);
      float dk = smoothstep(3.2, 5.7, al) * smoothstep(0.3, 0.75, nA.g * 0.55 + nB.a * 0.6) * 0.6;
      // pátio: piso claro de cimento gasto com terra trazida
      float py = pad * smoothstep(5.4, 6.2, al);
      vec3 cc = mix(vec3(0.3, 0.285, 0.262), vec3(0.42, 0.4, 0.37), nB.a) * (0.82 + 0.36 * nC.r);
      cc *= 1.0 - 0.3 * smoothstep(0.5, 0.9, nA.b) * smoothstep(0.45, 0.6, nB.g);
      // placas de concreto com junta de dilatação e mancha de óleo leve
      vec2 jp = abs(fract(vec2(la * 0.2, rs * 0.2)) - 0.5); vec2 jw = fwidth(vec2(la, rs) * 0.2);
      cc *= 1.0 - 0.38 * max(smoothstep(0.492 - jw.x, 0.496, jp.x), smoothstep(0.492 - jw.y, 0.496, jp.y)) * (1.0 - smoothstep(0.05, 0.2, max(jw.x, jw.y)));
      cc = mix(cc, vec3(0.16, 0.15, 0.142), smoothstep(0.66, 0.86, nB.g * 0.6 + nA.g * 0.5) * 0.4);
      // bloquete do posto: blocos em fileiras desencontradas, junta escura, cada um com seu tom
      float bq = smoothstep(1.25, 1.45, vRd.z);
      if (bq > 0.0) {
        vec2 bp = vec2(la, rs) * vec2(5.0, 10.0); float ro = floor(bp.y); bp.x += 0.5 * mod(ro, 2.0);
        vec2 bf = abs(fract(bp) - 0.5); vec2 bw = fwidth(bp);
        float jn = max(smoothstep(0.44 - bw.x, 0.47 + bw.x, bf.x), smoothstep(0.39 - bw.y, 0.43 + bw.y, bf.y)) * (1.0 - smoothstep(0.35, 1.1, max(bw.x, bw.y)));
        float tn = fract(sin(dot(vec2(floor(bp.x), ro), vec2(12.98, 78.23))) * 43758.5);
        vec3 bl = mix(vec3(0.36, 0.35, 0.335), vec3(0.45, 0.4, 0.36), tn * 0.6 + nB.a * 0.4) * (0.86 + 0.28 * nC.r);
        bl *= 1.0 - 0.5 * jn; bl = mix(bl, bl * 0.6, smoothstep(0.68, 0.88, nB.g * 0.6 + nA.g * 0.5) * 0.4);
        cc = mix(cc, bl, bq);
      }
      as = mix(as, cc, py);
      dk = max(dk * (1.0 - py), py * smoothstep(0.72, 1.0, nB.a * 0.7 + nA.g * 0.45) * 0.3);
      as = mix(as, dust, dk);
      // pintura gasta: some primeiro no grão mais alto
      float wear = smoothstep(0.1, 0.42, nA.g * 0.5 + nB.g * 0.35 + nC.r * 0.35 - tr * 0.1 - pm * 0.5);
      float nl = 1.0 - pad * smoothstep(3.0, 3.4, al);
      float lw = (1.0 - smoothstep(0.06, 0.06 + aa, abs(al - 3.85))) * nl;
      // meio, pela visão (faixa.ts): 0 pontilhada só, 1 contínua do lado de quem vai, 2 dupla contínua, 3 contínua do lado de quem vem
      float dash = (1.0 - smoothstep(0.055, 0.055 + aa, al)) * smoothstep(0.0, 0.01, 0.19 - abs(fract(rs / 16.0) - 0.5));
      float dbl = 1.0 - smoothstep(0.05, 0.05 + aa, abs(al - 0.12));
      float fy = floor(vRd.w + 0.5);
      float vai = la < 0.0 ? 1.0 : 3.0;
      float traco = smoothstep(0.0, 0.01, 0.19 - abs(fract(rs / 16.0) - 0.5));
      dbl *= max(1.0 - step(0.5, abs(fy - 2.0)) * step(0.5, abs(fy - vai)), traco);
      // −1 = sem linha no meio (rotatória, alça, rua)
      float ly = mix(dash, dbl, step(0.5, fy)) * step(-0.5, vRd.w);
      as = mix(as, vec3(0.62, 0.61, 0.57) * (0.85 + nC.r * 0.25), lw * wear * 0.92);
      as = mix(as, vec3(0.72, 0.42, 0.045) * (0.85 + nC.r * 0.25), ly * wear * 0.94);
      if (bar > 0.001) {
        // terra vermelha: seca com poeira → atoleiro. Duas trilhas por mão, água no fundo delas, crista solta no meio
        float bog = 0.5 + 0.5 * sin(rs * 0.03835 + 1.3) * sin(rs * 0.0115 + 0.4);
        float wl = clamp(max(uLama, gAtol) * (0.75 + 0.6 * bog), 0.0, 1.0);
        float lt = abs(al - 1.9 + 0.22 * sin(rs * 0.0729 + 0.7) + 0.1 * sin(rs * 0.19 + 1.9) + (nA.r - 0.5) * 0.16) - 0.95;
        float tq = exp(-lt * lt * 9.0);
        float bm = exp(-pow(abs(lt) - 0.52, 2.0) * 22.0);
        vec3 seco = mix(vec3(0.4, 0.165, 0.075), vec3(0.54, 0.26, 0.13), nB.a * 0.75 + nA.g * 0.3) * (0.76 + 0.48 * nC.r);
        seco *= 1.0 + 0.14 * tq - 0.12 * bm * (1.0 - tq);
        // pedrisco e costela de vaca
        seco *= 1.0 - 0.1 * smoothstep(0.2, 1.0, sin(rs * 9.2 + nA.g * 5.0)) * (1.0 - tq) * step(0.55, nB.g);
        vec3 mole = mix(vec3(0.13, 0.05, 0.024), vec3(0.23, 0.095, 0.045), nA.g) * (0.72 + 0.5 * nC.r);
        // buraqueira: a mesma conta da roda (src/ouro-app/brasil/barral.ts), fundo escuro e beira clara do lado do sol
        float bz0 = clamp((sin(rs * 0.0153398 + 2.0) * 0.6 + sin(rs * 0.0368155) * 0.5 - 0.05) * 3.0, 0.0, 1.0) * (1.0 - gAtol);
        if (bz0 > 0.0) {
          float hc = floor(rs / 3.0); float hu = fract(hc * 0.618034); float hv = fract(hc * 0.7548777);
          vec2 hq = vec2((rs - (hc + 0.5) * 3.0 - (hv - 0.5) * 1.2) / 0.68, (la + 2.85 - 1.9 * floor(hu * 4.0) - (hv - 0.5) * 0.4) / 0.42);
          float hr = length(hq) + (nA.g - 0.5) * 0.35 + (nC.r - 0.5) * 0.12;
          seco *= 1.0 - bz0 * (0.5 * (1.0 - smoothstep(0.35, 0.95, hr)) - 0.16 * exp(-pow((hr - 1.08) / 0.13, 2.0)));
        }
        float um = smoothstep(0.12, 0.58, wl + (nA.g - 0.5) * 0.45 + (nB.a - 0.5) * 0.35 + tq * 0.2 * smoothstep(0.03, 0.2, wl));
        vec3 te = mix(seco, mole * (1.0 + 0.5 * bm), um);
        te *= 1.0 - 0.22 * tq * um;
        float ag = smoothstep(0.62, 0.7, wl * 0.72 + tq * 0.3 + (nB.a - 0.5) * 0.5 + (nA.g - 0.5) * 0.22) * smoothstep(0.24, 0.4, wl);
        te = mix(te, vec3(0.27, 0.145, 0.075) * (0.85 + 0.2 * nA.g), ag * 0.85);
        as = mix(as, te, bar);
        gBarro = bar * gRoad;
        gPudB = ag * gBarro;
        gLus = um * gBarro;
      }
      col = mix(col, as, gRoad);
      gPud = mix(smoothstep(0.42, 0.66, nB.a * 0.6 + nA.g * 0.45) * gRoad, gPudB, gBarro);
      if (uAgua > 0.01) {
        // a água junta primeiro na trilha de pneu e no fundo da baixada e cresce dali, sempre em rampa
        float pz = 0.0;
        for (int i = 0; i < 4; i++) pz = max(pz, uPoca[i].w * (1.0 - smoothstep(0.3, 1.0, distance(vTW.xz - uOrg, uPoca[i].xy) / uPoca[i].z)));
        float fundo = pz * 0.95 + tr * on * 0.22 + (nB.a * 0.6 + nA.g * 0.4 - 0.5) * 0.5 - 0.12 * smoothstep(3.6, 5.2, al);
        gAgua = smoothstep(0.12, 0.85, fundo * (0.35 + 0.95 * uAgua)) * uAgua * rd * (1.0 - gBarro);
        col *= 1.0 - 0.3 * gAgua;
        gPud = max(gPud, gAgua);
      }
    }
    // brita: faixa firme depois do asfalto e pedra solta espalhada por cima do acostamento
    float bz = smoothstep(4.7, 5.7, al + (nA.g - 0.5) * 0.7) * (1.0 - smoothstep(6.9, 7.7, al + (nB.g - 0.5) * 0.9)) * step(-0.5, vRd.z) * (1.0 - smoothstep(0.1, 0.4, vRd.z)) * (1.0 - bq0);
    float solta = mix(smoothstep(0.52, 0.66, nC.r) * 0.75, 0.86, smoothstep(5.3, 5.9, al));
    col = mix(col, mix(vec3(0.2, 0.185, 0.165), vec3(0.5, 0.475, 0.435), nC.r) * (0.8 + nB.g * 0.4), bz * solta);
  }
  col *= 1.0 - uWet * (0.36 + 0.16 * gRoad) * (1.0 - 0.75 * gBarro);
  // na água o fundo some; na trilha do pneu o asfalto é mais liso
  float lisa = 1.0 - 0.45 * exp(-pow((abs(al - 1.9) - 0.95) / 0.34, 2.0));
  gRel = mix((fS.gb - 0.5) * 1.5, (fA.gb - 0.5) * 1.35 * lisa, gRoad * (1.0 - gBarro)) * (1.0 - 0.85 * max(gPud, gAgua));
  diffuseColor.rgb *= col;`,
      )
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize(normal + (viewMatrix * vec4(gRel.x, 0.0, -gRel.y, 0.0)).xyz);')
      .replace(
        '#include <opaque_fragment>',
        `if (uHead.w > 0.01) {
  // um facho saindo de cada farol, na distância certa entre eles; perto são dois, longe se juntam
  vec3 hv = vTW - vec3(uOrg.x, 0.0, uOrg.y) - uHead.xyz; float hl = dot(hv.xz, uHeadD.xz); float hs = dot(hv.xz, vec2(uHeadD.z, -uHeadD.x));
  float w = 0.42 + max(hl, 0.0) * mix(0.25, 0.19, uAlto); float ab = 0.875 + max(hl, 0.0) * 0.022;
  float e1 = (hs - ab) / w; float e2 = (hs + ab) / w;
  // miolo forte e beira macia em cada um
  float f1 = exp(-e1 * e1 * 2.0) + 0.55 * exp(-e1 * e1 * 7.0); float f2 = exp(-e2 * e2 * 2.0) + 0.55 * exp(-e2 * e2 * 7.0);
  float hp = (f1 * uFar.x + f2 * uFar.y) * smoothstep(0.15, 3.2, hl) * exp(-max(hl, 0.0) * mix(0.042, 0.015, uAlto)) * (1.0 + 0.45 * uAlto); // atrás do farol a conta estourava (infinito × 0) e o chão longe ficava preto
  outgoingLight += diffuseColor.rgb * vec3(1.0, 0.92, 0.74) * hp * uHead.w;
  if (uMilha > 0.01) { float mw = 3.6 + max(hl, 0.0) * 0.62; outgoingLight += diffuseColor.rgb * vec3(1.0, 0.86, 0.56) * exp(-(hs * hs) / (mw * mw)) * smoothstep(-1.0, 4.0, hl) * exp(-max(hl, 0.0) * 0.055) * uMilha; }
}
// farol dos outros: os quatro veículos acesos mais perto também clareiam a pista na frente deles
for (int i = 0; i < 4; i++) {
  if (uOut[i].w < 0.01) continue;
  vec3 ov = vTW - vec3(uOrg.x, 0.0, uOrg.y) - uOut[i].xyz; float ol = dot(ov.xz, uOutD[i].xy);
  if (ol < 0.1 || ol > 75.0) continue;
  float os = dot(ov.xz, vec2(uOutD[i].y, -uOutD[i].x)); float ow = 0.4 + ol * 0.26;
  float o1 = (os - uOutD[i].z) / ow; float o2 = (os + uOutD[i].z) / ow;
  outgoingLight += diffuseColor.rgb * vec3(1.0, 0.93, 0.78) * (exp(-o1 * o1 * 2.0) + exp(-o2 * o2 * 2.0)) * smoothstep(0.1, 3.0, ol) * exp(-ol * 0.05) * (1.0 - smoothstep(55.0, 75.0, ol)) * uOut[i].w;
}
if (uWet > 0.01 && gRoad > 0.01) {
  float fr = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 4.0);
  outgoingLight += uSkyC * uWet * gRoad * (1.0 - gBarro) * fr * (0.12 + 0.5 * gPud + 0.45 * gAgua) + uSkyC * gAgua * 0.07;
}
if (gLus > 0.01) {
  // lama molhada: um véu do céu no rasante, mesmo fora da poça
  float fl = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
  outgoingLight = mix(outgoingLight, uSkyC * 0.8, gLus * (0.03 + 0.3 * fl));
}
if (gPudB > 0.01) {
  float fb = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
  outgoingLight = mix(outgoingLight, uSkyC * 0.92, gPudB * (0.08 + 0.72 * fb));
}
#include <opaque_fragment>`,
      );
    if (solto) {
      // capim fino: na escala de sempre a lâmina fica do tamanho de um braço
      const e = [...(sh.uniforms.uScl.value as number[])];
      e[TL.grass] = 0.92;
      e[TL.dryGrass] = 0.86;
      sh.uniforms.uScl = { value: e };
    }
    if (solto)
      for (const [a, b] of SOLTO) {
        if (!sh.fragmentShader.includes(a)) console.error('estrada: trecho do material mudou', a.slice(0, 40));
        sh.fragmentShader = sh.fragmentShader.replace(a, b);
      }
  };
  m.customProgramCacheKey = () => key + (solto ? '_road9s' : '_road9');
  return m;
}

/* ------------------------------ cor e camadas ------------------------------ */
const W = new Float32Array(NL);
const col = [0, 0, 0];
const mixc = (r: number, g: number, b: number, k: number) => {
  col[0] += (r - col[0]) * k;
  col[1] += (g - col[1]) * k;
  col[2] += (b - col[2]) * k;
};
/** quanto de mata tem ali (0 pasto … 1 mata fechada): mancha contínua no mundo */
export function woodsAt(road: Road, x: number, z: number, s: number): number {
  const L = road.plan?.look;
  return L ? L.woods(x + road.ox, z + road.oz, s) : woods(x, z, road.seed);
}
export function woods(x: number, z: number, seed: number): number {
  return ss(0.36, 0.55, fbm2(x / 120, z / 120, (seed % 991) + 5, 3));
}
/** pinta o vértice: camadas e tom por distância, inclinação, água e mancha de mata, sempre em rampa */
function paint(x: number, z: number, y: number, a: number, up: number, seed: number, water: number, flat: number, so: Soil = SOIL, look: RoadLook | null = null, s = 0): void {
  const n1 = vnoise2(x / 7.3, z / 7.3, 3);
  const n2 = vnoise2(x / 23, z / 23, 4);
  const n3 = fbm2(x / 70, z / 70, 6, 2);
  const wd = (look ? look.woods(x, z, s) : woods(x, z, seed)) * ss(12, 24, a);
  W.fill(0);
  // capim, com manchas de capim seco e tons que variam no tamanho do pasto
  W[TL.grass] = 1;
  col[0] = so.grass[0] + n3 * 0.1;
  col[1] = so.grass[1] + n3 * 0.08;
  col[2] = so.grass[2] + n2 * 0.03;
  const dry = ss(0.4, 0.8, n1 * 0.22 + n2 * 0.42 + n3 * 0.5);
  const dk = so.dryK / 0.7;
  lerpSplat(W, TL.dryGrass, Math.min(1, dry * 0.85 * (so.palha ?? dk)));
  mixc(so.dry[0], so.dry[1], so.dry[2], Math.min(1, dry * so.dryK));
  if (look) {
    // baixada mais verde, alto mais seco: a coxilha ganha volume mesmo de longe
    const n4 = fbm2(x / 210, z / 210, 12, 2);
    mixc(so.dry[0] * 0.92, so.dry[1] * 0.96, so.dry[2] * 0.9, ss(0.46, 0.72, n4) * 0.42);
    mixc(so.grass[0] * 0.68, so.grass[1] * 0.82, so.grass[2] * 0.8, ss(0.42, 0.2, n4) * 0.55);
  }
  // falhas de terra batida no pasto
  const bald = ss(0.7, 0.86, vnoise2(x / 15, z / 15, 8) * 0.75 + n1 * 0.3) * so.bald;
  const [e0, e1, e2] = so.dirt;
  lerpSplat(W, TL.dirt, bald * 0.7);
  mixc(e0 * 0.81, e1 * 1.1, e2 * 1.2, bald * 0.6);
  // mata: serrapilheira embaixo das copas
  lerpSplat(W, TL.forestFloor, wd * 0.8);
  mixc(so.litter[0], so.litter[1], so.litter[2], wd * 0.72);
  const terra = so.parda ? TL.dirt : TL.redDirt;
  // beira da pista: brita → terra vermelha → capim, com fronteira torta
  const j = (n1 - 0.5) * 3.2 + (n2 - 0.5) * 2.4;
  const red = 1 - ss(8.4, so.beira === undefined ? 13.5 : 8.4 + 5.1 * so.beira, a + j);
  lerpSplat(W, terra, red);
  mixc(e0, e1, e2, red);
  const gr = (1 - ss(6.6, 9, a + j * 0.45)) * (so.brita ?? 1);
  lerpSplat(W, TL.gravel, gr * 0.85);
  mixc(0.25 + e0 * 0.4, 0.28 + e1 * 0.4, 0.25 + e2 * 0.4, gr * 0.8);
  // terreiro das paradas
  if (flat > 0.01) {
    const f = flat * ss(0.3, 0.6, flat * 0.7 + (n1 - 0.5) * 0.7);
    lerpSplat(W, terra, f * 0.85);
    mixc(e0 * 0.97, e1 * 1.2, e2 * 1.33, f * 0.85);
  }
  // barranco: terra exposta, e pedra no mais íngreme
  const st = ss(0.9, 0.74, up + (n1 - 0.5) * 0.1);
  lerpSplat(W, terra, st);
  mixc(e0 * 0.935, e1 * 0.9, e2 * 0.87, st);
  const rk = ss(0.72, 0.55, up + (n2 - 0.5) * 0.12);
  lerpSplat(W, TL.stone, rk);
  mixc(0.42, 0.36, 0.31, rk);
  // margem do rio: areia, lama molhada, leito
  if (water > -900) {
    const h = y - water + (n1 - 0.5) * 0.9;
    const sd = 1 - ss(0.5, 2.3, h);
    if (so.brita === 0) {
      // rio de estrada de terra: barranco vermelho até a água, não praia
      lerpSplat(W, terra, sd * 0.95);
      mixc(e0 * 0.9, e1 * 0.92, e2 * 0.95, sd * 0.95);
    } else {
      lerpSplat(W, TL.sand, sd * 0.95);
      mixc(0.66, 0.52, 0.34, sd * 0.95);
    }
    const wt = 1 - ss(0.02, 0.6, h);
    lerpSplat(W, TL.mud, wt * 0.75);
    mixc(0.27, 0.19, 0.115, wt * 0.85);
  }
}

/** a mesma tinta do chão num ponto solto (peça que se emenda no pasto): camadas em `w`, cor em `c` */
export function tinta(road: Road, x: number, z: number, y: number, a: number, s: number, w: Float32Array, c: number[]): void {
  const look = road.plan?.look ?? null;
  paint(x + road.ox, z + road.oz, y, a, 1, road.seed, -999, 0, look ? look.soil(s) : SOIL, look, s);
  w.set(W);
  for (let i = 0; i < 3; i++) c[i] = col[i];
}

/* ------------------------------ pedaço de chão ------------------------------ */
export function cols(tier: Tier): number[] {
  const c = tier === 0 ? COLS0 : COLS;
  return [...c.slice().reverse().map((v) => -v), 0, ...c];
}

/** altura do terreno visível (sem tabuleiro), a mesma das rodas fora da ponte */
export function chunkGeo(road: Road, sA: number, len: number, tier: Tier): THREE.BufferGeometry {
  const g = chunkSteps(road, sA, len, tier);
  for (;;) {
    const q = g.next();
    if (q.done) return q.value;
  }
}
let SX = new Float32Array(0);
let SY = SX;
let SZ = SX;
/** o mesmo, em fatias: quem carrega à frente dá um pouco de tempo por quadro. `reuse` = malha de um pedaço
 *  que ficou para trás, regravada no lugar (nada novo na memória nem na placa) */
export function* chunkSteps(road: Road, sA: number, len: number, tier: Tier, reuse?: THREE.BufferGeometry): Generator<void, THREE.BufferGeometry> {
  const step = tier >= 2 ? DS : DS * 2;
  const rows = len / step + 1;
  const C = cols(tier);
  const nc = C.length;
  // uma linha e uma coluna a mais em cada ponta: a normal de um pedaço continua no outro
  const R = rows + 2;
  const Q = nc + 2;
  if (SX.length < R * Q) {
    SX = new Float32Array(R * Q);
    SY = new Float32Array(R * Q);
    SZ = new Float32Array(R * Q);
  }
  const X = SX;
  const Y = SY;
  const Z = SZ;
  const K = new Float32Array(R);
  // no atoleiro quem aparece é a malha dele (malhaBarral): o chão de baixo sai do caminho
  const atola = road.plan?.look?.barral;
  for (let r = 0; r < R; r++) {
    if (r & 1) yield;
    const s = sA + (r - 1) * step;
    road.sample(s, O);
    const cx = Math.cos(O[3]);
    const sz = -Math.sin(O[3]);
    K[r] = O[4];
    const fundo = atola?.call(road.plan!.look, s) ? (tier ? 0.45 : 0.6) : 0;
    for (let c = 0; c < Q; c++) {
      const lat = c === 0 ? C[0] - 12 : c === Q - 1 ? C[nc - 1] + 12 : C[c - 1];
      const i = r * Q + c;
      X[i] = O[0] + cx * lat;
      Z[i] = O[2] + sz * lat;
      const ra = road.rampAt(s, lat);
      Y[i] = ra >= 0 ? O[1] - 0.12 + ra : road.terrain(s, lat, O[1]) - (Math.abs(lat) < 4 ? fundo : 0);
    }
  }
  const look = road.plan?.look ?? null;
  // na terra o sulco não pode recomeçar a cada pedaço
  const al0 = look?.piso ? ((sA % 8192) + 8192) % 8192 : 0;
  const n = rows * nc;
  const g = reuse ?? new THREE.BufferGeometry();
  const buf = (k: string, d: number) => (reuse ? (g.attributes[k].array as Float32Array) : new Float32Array(n * d));
  const P = buf('position', 3);
  const N = buf('normal', 3);
  const CC = buf('color', 3);
  const A = buf('aRoad', 4);
  const sp = reuse ? [0, 1, 2].map((k) => g.attributes['aSplat' + k].array as Uint8Array) : splatAttributes(g, n);
  for (let r = 0; r < rows; r++) {
    if (r & 1) yield;
    const s = sA + r * step;
    const so = look ? look.soil(s) : SOIL;
    const barro = look?.piso ? troca(look, s) : 0;
    const br = nearRiver(road, s);
    const water = br ? road.yAt((br.s0 + br.s1) / 2) - (br.agua ?? RIVER_Y) : -999;
    const tinta = road.faixas.tinta(s);
    for (let c = 0; c < nc; c++) {
      const i = (r + 1) * Q + c + 1;
      const v = r * nc + c;
      const lat = C[c];
      const a = Math.abs(lat);
      const e = i + 1;
      const w = i - 1;
      const f = i + Q;
      const b = i - Q;
      // produto vetorial das diferenças centrais
      const ax = X[e] - X[w];
      const ay = Y[e] - Y[w];
      const az = Z[e] - Z[w];
      const bx = X[f] - X[b];
      const by = Y[f] - Y[b];
      const bz = Z[f] - Z[b];
      let nx = by * az - bz * ay;
      let ny = bz * ax - bx * az;
      let nz = bx * ay - by * ax;
      const l = Math.hypot(nx, ny, nz) || 1;
      const sg = ny < 0 ? -1 : 1;
      nx = (nx / l) * sg;
      ny = (ny / l) * sg;
      nz = (nz / l) * sg;
      P[v * 3] = X[i];
      P[v * 3 + 1] = Y[i] + (a < 0.01 ? 0.05 : a < 3.1 ? 0.03 : 0);
      P[v * 3 + 2] = Z[i];
      N[v * 3] = nx;
      N[v * 3 + 1] = ny;
      N[v * 3 + 2] = nz;
      const fl = road.flatAt(s, a);
      paint(X[i] + road.ox, Z[i] + road.oz, Y[i], a, ny, road.seed, water, fl * ss(HALF, 9, a) * (1 - 0.8 * ss(20, 38, a)) * yardSide(road, s, lat), so, look, s);
      if (road.rampAt(s, lat) >= 0) {
        W.fill(0);
        W[TL.gravel] = 1;
        col[0] = 0.66;
        col[1] = 0.55;
        col[2] = 0.42;
      }
      // fundo da valeta e pé de barranco mais escuros (a luz do céu entra menos)
      const cav = (Y[e] + Y[w] + Y[f] + Y[b]) * 0.25 - Y[i];
      const ao = 1 - Math.min(0.3, Math.max(0, cav) * 0.5);
      CC[v * 3] = col[0] * ao;
      CC[v * 3 + 1] = col[1] * ao;
      CC[v * 3 + 2] = col[2] * ao;
      setSplat(sp, v, W);
      A[v * 4] = lat;
      A[v * 4 + 1] = al0 + r * step;
      // no vão da ponte o chão de baixo não tem pista (o asfalto está no tabuleiro)
      A[v * 4 + 2] = br && s > br.s0 - 0.5 && s < br.s1 + 0.5 ? -9 : padAt(road, s, lat);
      A[v * 4 + 3] = barro > 0 ? -20 * (barro + (barro > 0.99 ? (look?.barral?.(s) ?? 0) : 0)) : tinta;
    }
  }
  yield;
  const idx = reuse ? (g.index!.array as Uint16Array) : new Uint16Array((rows - 1) * (nc - 1) * 6);
  let q = 0;
  const tri = (a: number, b: number, c: number) => {
    idx[q++] = a;
    idx[q++] = b;
    idx[q++] = c;
  };
  for (let r = 0; r < rows - 1; r++)
    for (let c = 0; c < nc - 1; c++) {
      const a = r * nc + c;
      const b = a + 1;
      const d = a + nc;
      const e = d + 1;
      // diagonal pelo lado mais plano: sem dente de serra no barranco
      if (Math.abs(P[a * 3 + 1] - P[e * 3 + 1]) < Math.abs(P[b * 3 + 1] - P[d * 3 + 1])) {
        tri(a, d, e);
        tri(a, e, b);
      } else {
        tri(a, d, b);
        tri(b, d, e);
      }
    }
  yield;
  if (reuse) {
    for (const k in g.attributes) (g.attributes[k] as THREE.BufferAttribute).needsUpdate = true;
    g.index!.needsUpdate = true;
  } else {
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setAttribute('color', new THREE.BufferAttribute(CC, 3));
    g.setAttribute('aRoad', new THREE.BufferAttribute(A, 4));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  g.computeBoundingSphere();
  return g;
}

export function nearRiver(road: Road, s: number): Bridge | null {
  for (const b of road.bridges) if (Math.abs(s - (b.s0 + b.s1) / 2) < Math.max(170, (b.s1 - b.s0) / 2 + 70)) return b;
  return null;
}
/** asfalto ↔ terra: a troca leva uns 36 m (só no desenho; a roda segue o piso do lugar) */
function troca(look: RoadLook, s: number): number {
  let k = 0;
  for (let i = -4; i <= 4; i++) k += look.piso!(s + i * 4);
  return k / 9;
}
/** piso firme do pátio e das paradas (o pixel entorta a borda) */
function padAt(road: Road, s: number, lat: number): number {
  let p = 0;
  if (s < 8 && !road.plan) p = (1 - ss(17, 23, Math.abs(lat))) * ss(-YARD - 10, -YARD + 6, s) * (1 - ss(-14, 2, s));
  const k = road.padK(s, lat);
  // o posto é de bloquete: valor até 2 no mesmo canal
  if (k > 0 && road.plan && road.stopAt(s, 80)?.kind === 'station') return k * 2;
  return Math.max(p, k);
}
function yardSide(road: Road, s: number, lat: number): number {
  const st = road.stopAt(s, 120);
  if (st?.kind === 'trevo') return 0;
  return !st || st.kind === 'town' || lat * st.side > 0 ? 1 : 0.35;
}
/** tabuleiro da ponte (mesmo material, asfalto de ponta a ponta) */
export function deckGeo(road: Road, br: Bridge, sA: number, sB: number, chunkS: number): THREE.BufferGeometry | null {
  const a = Math.max(sA, br.s0 - 5);
  const b = Math.min(sB, br.s1 + 5);
  if (b - a < 0.5) return null;
  const rows = Math.ceil((b - a) / 4) + 1;
  const C = [-HALF - 0.35, -3, 0, 3, HALF + 0.35];
  const n = rows * C.length;
  const g = new THREE.BufferGeometry();
  const P = new Float32Array(n * 3);
  const N = new Float32Array(n * 3);
  const CC = new Float32Array(n * 3).fill(0.4);
  const A = new Float32Array(n * 4);
  const sp = splatAttributes(g, n);
  W.fill(0);
  W[TL.gravel] = 1;
  const idx: number[] = [];
  for (let r = 0; r < rows; r++) {
    const s = Math.min(b, a + r * 4);
    road.sample(s, O);
    const gr = road.grade(s);
    C.forEach((lat, c) => {
      const v = r * C.length + c;
      P.set([O[0] + Math.cos(O[3]) * lat, O[1] + (c === 2 ? 0.05 : c === 1 || c === 3 ? 0.03 : 0) + 0.012, O[2] - Math.sin(O[3]) * lat], v * 3);
      const l = Math.hypot(1, gr);
      N.set([(-Math.sin(O[3]) * gr) / l, 1 / l, (-Math.cos(O[3]) * gr) / l], v * 3);
      setSplat(sp, v, W);
      A.set([lat, s - chunkS, 0, 2], v * 4);
      if (r < rows - 1 && c < C.length - 1) idx.push(v, v + C.length, v + 1, v + 1, v + C.length, v + C.length + 1);
    });
  }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.BufferAttribute(CC, 3));
  g.setAttribute('aRoad', new THREE.BufferAttribute(A, 4));
  g.setIndex(idx);
  return g;
}

/* ------------------------------ rio ------------------------------ */
export function riverMaterial(q: GfxQ, sky: Sky, barrenta = false): THREE.ShaderMaterial {
  const m = fluidMaterial(q, sky, { look: barrenta ? { deep: '#3f2812', shallow: '#6e4a28', opacity: 0.94, emissive: 0, spec: 0.35, flow: 1, kind: 0 } : { deep: '#2c3d2c', shallow: '#7d7a4e', opacity: 0.8, emissive: 0, spec: 0.9, flow: 1, kind: 0 }, waves: 0, flow: true, vertexColors: true, rough: 0.75, depth: 2.6, shore: 0.55 });
  // água grossa de barro espelha pouco céu e a espuma dela é encardida
  if (barrenta) m.fragmentShader = m.fragmentShader.replace('col = refl * F + body * (1.0 - F);', 'col = refl * F * 0.3 + body * (1.0 - F * 0.3); foam *= 0.35;');
  return m;
}
/** lâmina d'água que segue o leito; a margem rasa, a espuma e o sumiço vêm da profundidade de verdade */
export function riverGeo(road: Road, br: Bridge): THREE.BufferGeometry {
  const m = (br.s0 + br.s1) / 2;
  const w = (br.s1 - br.s0) / 2;
  const half = w * 0.55 + 16;
  const L: number[] = [];
  for (let l = -EDGE; l <= EDGE; l += 5) L.push(l);
  const nw = 16;
  const n = L.length * (nw + 1);
  const P = new Float32Array(n * 3);
  const N = new Float32Array(n * 3);
  const C = new Float32Array(n * 3);
  const F = new Float32Array(n * 3);
  const idx: number[] = [];
  const wy = road.yAt(m) - (br.agua ?? RIVER_Y);
  L.forEach((lat, i) => {
    const c = m + road.riverBend(br, lat);
    const c2 = m + road.riverBend(br, lat + 1);
    for (let k = 0; k <= nw; k++) {
      const s = c + ((k / nw) * 2 - 1) * half;
      road.sample(s, O);
      const v = i * (nw + 1) + k;
      const cx = Math.cos(O[3]);
      const sz = -Math.sin(O[3]);
      P.set([O[0] + cx * lat, wy, O[2] + sz * lat], v * 3);
      N[v * 3 + 1] = 1;
      const bed = road.terrain(s, lat, O[1]);
      const d = wy - bed;
      const end = ss(EDGE - 22, EDGE - 2, Math.abs(lat));
      // corrente ao longo do leito
      const tx = cx + Math.sin(O[3]) * (c2 - c);
      const tz = sz + Math.cos(O[3]) * (c2 - c);
      const tl = Math.hypot(tx, tz);
      F.set([(tx / tl) * 0.8, (tz / tl) * 0.8, 1 - Math.max(0, Math.min(1, d / 1.5)) * 0.62], v * 3);
      C.set([ss(0.42, 0.05, d) * 0.45, Math.max(ss(0.1, -0.05, d), end), 0], v * 3);
      if (i < L.length - 1 && k < nw) {
        const a = v;
        const b = v + nw + 1;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setAttribute('aFlow', new THREE.BufferAttribute(F, 3));
  g.setIndex(idx);
  return g;
}

/* ------------------------------ serra ao longe ------------------------------ */
const CELL = 48;
/** malha de longe com vértices presos no mundo (não "nada" quando o caminhão anda) */
export class FarLand {
  readonly mesh: THREE.Mesh;
  private n: number;
  private cache = new Map<number, Float32Array>();
  private ox = 1e9;
  private oz = 1e9;
  private sp: Uint8Array[];
  private geo = new THREE.BufferGeometry();

  constructor(
    private road: Road,
    mat: THREE.Material,
    tier: Tier,
  ) {
    const n = (this.n = [30, 38, 46, 54][tier]);
    const V = (n + 1) * (n + 1);
    const g = this.geo;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(V * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(V * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(V * 3), 3));
    const r = new Float32Array(V * 4);
    for (let i = 0; i < V; i++) r[i * 4] = 999;
    g.setAttribute('aRoad', new THREE.BufferAttribute(r, 4));
    this.sp = splatAttributes(g, V);
    const idx: number[] = [];
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const a = j * (n + 1) + i;
        idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
      }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
  }
  /** altura, distância da pista e s mais perto */
  private at(i: number, j: number, s0: number): Float32Array {
    const k = (i + 8192) * 16384 + (j + 8192);
    let c = this.cache.get(k);
    // estrada comprida: o que foi medido quando a pista dali ainda estava fora da janela não vale mais (o chão
    // "a 400 m da estrada" virava morro em cima do asfalto)
    const G = !!this.road.plan;
    if (c && !(G && Math.abs(c[3] - s0) > 1500)) return c;
    const x = i * CELL;
    const z = j * CELL;
    const R = this.road;
    let best = 1e18;
    let bi = 0;
    let wy = 0;
    let ws = 0;
    const a = Math.max(0, Math.floor((s0 - (G ? 4500 : 1700) - R.s0) / DS));
    const b = Math.min(R.n - 1, Math.ceil((s0 + (G ? 7000 : 2400) - R.s0) / DS));
    for (let q = a; q <= b; q += 10) {
      const dx = x - R.X[q];
      const dz = z - R.Z[q];
      const d = dx * dx + dz * dz;
      if (d < best) {
        best = d;
        bi = q;
      }
      const w = 1 / (d * d + 1e6);
      ws += w;
      wy += w * R.Y[q];
    }
    const d = Math.sqrt(best);
    const y0 = R.Y[bi] + (wy / ws - R.Y[bi]) * ss(140, 340, d);
    const rel = R.relief(x, z, d, bi * DS + R.s0);
    c = new Float32Array([y0 + rel, d, bi * DS + R.s0, s0]);
    this.cache.set(k, c);
    if (this.cache.size > 24000) this.cache.clear();
    return c;
  }
  /** [altura, distância da pista] num ponto qualquer */
  height(x: number, z: number, s: number): [number, number, number] {
    const fx = x / CELL;
    const fz = z / CELL;
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const u = fx - i;
    const v = fz - j;
    const a = this.at(i, j, s);
    const b = this.at(i + 1, j, s);
    const c = this.at(i, j + 1, s);
    const d = this.at(i + 1, j + 1, s);
    const m = (k: number) => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (c[k] * (1 - u) + d[k] * u) * v;
    return [m(0), m(1), a[2]];
  }
  /** s0..s1 = trecho com a malha de perto montada (ali a de longe se esconde embaixo) */
  update(x: number, z: number, s: number, s0: number, s1: number, force = false): void {
    const g = this.steps(x, z, s, s0, s1, force);
    while (!g.next().done);
  }
  /** o mesmo, em fatias (a malha na tela só troca no fim) */
  *steps(x: number, z: number, s: number, s0: number, s1: number, force = false): Generator<void, void> {
    const n = this.n;
    const ox = Math.round(x / CELL) - (n >> 1);
    const oz = Math.round(z / CELL) - (n >> 1);
    if (!force && Math.abs(ox - this.ox) < 2 && Math.abs(oz - this.oz) < 2) return;
    this.ox = ox;
    this.oz = oz;
    const P = this.geo.attributes.position.array as Float32Array;
    const N = this.geo.attributes.normal.array as Float32Array;
    const C = this.geo.attributes.color.array as Float32Array;
    const R = this.road;
    const seed = R.seed;
    const look = R.plan?.look ?? null;
    for (let j = 0; j <= n; j++) {
      yield;
      for (let i = 0; i <= n; i++) {
        const gi = ox + i;
        const gj = oz + j;
        const c = this.at(gi, gj, s);
        const v = (j * (n + 1) + i) * 3;
        const wx = gi * CELL;
        const wz = gj * CELL;
        const inR = ss(s0 - 60, s0 + 30, c[2]) * (1 - ss(s1 - 30, s1 + 60, c[2]));
        P[v] = wx;
        P[v + 1] = c[0] - inR * (3 + (1 - ss(95, 185, c[1])) * 40);
        P[v + 2] = wz;
        const e = this.at(gi + 1, gj, s)[0] - this.at(gi - 1, gj, s)[0];
        const f = this.at(gi, gj + 1, s)[0] - this.at(gi, gj - 1, s)[0];
        const l = Math.hypot(e, 2 * CELL, f);
        N[v] = -e / l;
        N[v + 1] = (2 * CELL) / l;
        N[v + 2] = -f / l;
        const so = look ? look.soil(c[2]) : SOIL;
        paint(wx + R.ox, wz + R.oz, c[0], Math.max(40, c[1]), N[v + 1], seed, -999, 0, so, look, c[2]);
        // copa vista de longe: mais verde e manchada
        const t = 0.72 + 0.4 * vnoise2((wx + R.ox) / 90, (wz + R.oz) / 90, 9);
        const k = ss(110, 260, c[1]) * so.farK * (look ? 0.25 + 0.75 * look.woods(wx + R.ox, wz + R.oz, c[2]) : 1);
        mixc(so.far[0] * t, so.far[1] * t, so.far[2] * t, k);
        lerpSplat(W, TL.forestFloor, k * 0.6);
        C[v] = col[0];
        C[v + 1] = col[1];
        C[v + 2] = col[2];
        setSplat(this.sp, v / 3, W);
      }
    }
    this.mesh.position.set(0, 0, 0);
    for (const k of ['position', 'normal', 'color', 'aSplat0', 'aSplat1', 'aSplat2']) this.geo.attributes[k].needsUpdate = true;
  }
  /** a origem do desenho andou (múltiplo de 48 m): os mesmos pontos do mundo, com outro número */
  shift(dx: number, dz: number): void {
    this.cache.clear();
    this.ox = this.oz = 1e9;
    this.mesh.position.x -= dx;
    this.mesh.position.z -= dz;
  }
  dispose(): void {
    this.geo.dispose();
  }
}
