/* ============================================================
 *  PONTE VELHA E RIO QUE CORRE
 *  - `pontVelha()`: o mesmo concreto da biblioteca, envelhecido por pixel: escorrido das juntas e dos drenos, limo e
 *    marca d'água no pé, mancha, remendo de outro tom e ferrugem no cano. Muda de ponte para ponte pela semente.
 *  - `marcaPonte()`: diz a cada vértice onde ele está na ponte (altura da pista, lado, distância, semente).
 *  - `correnteza()`: o que a água faz na ponte: onda na frente do pilar, esteira atrás, espuma e folha descendo.
 *  - `rabiscos()`: apelido pintado à mão na mureta, só em algumas.
 * ============================================================ */
import * as THREE from 'three';
import { solidMat } from '../model/mats';
import foto from './concreto.webp';
import { type Bridge, HALF, RIVER_Y, type Road } from './road';

const O = [0, 0, 0, 0, 0];
const h1 = (n: number) => {
  const x = Math.sin(n * 127.1 + 3.7) * 43758.5453;
  return x - Math.floor(x);
};
/** número da ponte (1 a 96): decide idade, manchas e rabisco */
export const semente = (road: Road, br: Bridge): number => 1 + Math.floor(h1(Math.round(br.s0) * 0.37 + (road.seed % 977)) * 96);

/** [altura em relação à pista, lado, distância, semente] por vértice; semente 0 = peça que não é de ponte */
export function marcaPonte(road: Road, g: THREE.BufferGeometry, sA: number, sB: number): void {
  const P = g.attributes.position as THREE.BufferAttribute;
  const A = new Float32Array(P.count * 4);
  for (const br of road.bridges) {
    if (br.feitio || br.s1 < sA - 20 || br.s0 > sB + 20) continue;
    const sd = semente(road, br);
    // a ponte pode fazer curva: um quadro a cada 12 m
    const q: number[][] = [];
    for (let s = br.s0 - 8; s <= br.s1 + 8; s += 12) {
      road.sample(s, O);
      q.push([O[0], O[1], O[2], Math.sin(O[3]), Math.cos(O[3]), s]);
    }
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i);
      const z = P.getZ(i);
      let b = q[0];
      let d = 1e18;
      for (const k of q) {
        const e = (k[0] - x) ** 2 + (k[2] - z) ** 2;
        if (e < d) {
          d = e;
          b = k;
        }
      }
      if (d > 400) continue;
      const u = (x - b[0]) * b[3] + (z - b[2]) * b[4];
      const l = (x - b[0]) * b[4] - (z - b[2]) * b[3];
      const s = b[5] + u;
      if (s < br.s0 - 7 || s > br.s1 + 7 || Math.abs(l) > HALF + 1.6) continue;
      A.set([P.getY(i) - road.yAt(s), l, s - br.s0, sd], i * 4);
    }
  }
  g.setAttribute('aPonte', new THREE.BufferAttribute(A, 4));
}

/** concreto de verdade, fotografado (Poly Haven, CC0): R = tom, GB = relevo. Repete a cada 2,6 m */
let concreto: THREE.Texture | null = null;
const uConcreto: { value: THREE.Texture | null } = { value: null };
function pegaConcreto(): void {
  if (concreto) return;
  concreto = new THREE.TextureLoader().load(foto);
  concreto.wrapS = concreto.wrapT = THREE.RepeatWrapping;
  concreto.anisotropy = 4;
  uConcreto.value = concreto;
}
const SUJA = `
  if (vPo.w > 0.5) {
    float sd = vPo.w;
    float idade = 0.55 + 0.45 * ph(vec2(sd, 3.0));
    float y = vPo.x;
    // anda com a distância e com o lado: serve para viga, mureta e pilar
    vec2 q = vec2(vPo.z + vPo.y * 0.9 + sd * 7.0, y);
    float gr = pn(q * vec2(0.5, 0.8)) * 0.6 + pn(q * vec2(2.1, 3.3)) * 0.4;
    float cano = smoothstep(0.93, 0.98, y);
    // escorrido: fino, comprido, mais forte debaixo do dreno (um a cada 8 m)
    float dr = abs(fract(vPo.z / 8.0 + 0.5) - 0.5) * 8.0;
    float fio = pn(vec2(q.x * 3.4, y * 0.22 + sd)) * 0.55 + pn(vec2(q.x * 9.5, y * 0.5)) * 0.45;
    float topo = smoothstep(0.86, 0.5, y) * smoothstep(-3.4, 0.2, y);
    float esc = smoothstep(0.5, 0.78, fio + 0.3 * smoothstep(1.0, 0.0, dr)) * topo;
    vec3 c = diffuseColor.rgb;
    // duas leituras em tamanhos diferentes: a repetição não aparece
    vec2 uv = q / 2.6;
    vec3 f1 = texture2D(uConcreto, uv).rgb;
    vec3 f2 = texture2D(uConcreto, uv.yx * 0.37 + 0.31).rgb;
    float tom = (f1.r - 0.5) * 1.15 + (f2.r - 0.5) * 0.7;
    c = mix(c * vec3(0.86, 0.85, 0.83), vec3(0.40, 0.385, 0.355), 0.35);
    c *= mix(1.0, (0.84 + 0.28 * gr) * (1.0 + tom), 1.0 - cano);
    // escorrido fino, quebrado pela textura: mancha, não risco pintado
    esc *= smoothstep(-0.32, 0.22, 0.12 - tom) * (0.35 + 0.65 * smoothstep(0.35, 0.75, pn(vec2(q.x * 0.23 + sd, 4.0))));
    c = mix(c, c * vec3(0.5, 0.48, 0.45), esc * 0.7 * idade * (1.0 - cano));
    // remendo: cimento mais claro, com a beira gasta
    vec2 ce = vec2(floor(q.x / 3.7), floor((y + 0.3) / 0.8));
    vec2 fr = vec2(fract(q.x / 3.7) * 3.7, fract((y + 0.3) / 0.8) * 0.8);
    float rem = step(0.86, ph(ce + sd)) * smoothstep(0.0, 0.1, fr.x - 0.5 + (gr - 0.5) * 0.2) * smoothstep(0.0, 0.1, 2.0 - fr.x) * smoothstep(0.0, 0.06, fr.y - 0.12) * smoothstep(0.0, 0.06, 0.66 - fr.y);
    c = mix(c, vec3(0.46, 0.45, 0.42) * (0.85 + 0.3 * gr), rem * 0.55 * (1.0 - cano) * step(-1.9, y));
    // ferrugem no cano, escorrendo do pé dele pela mureta
    float fe = smoothstep(0.42, 0.68, pn(vec2(q.x * 1.3, y * 5.0)) * 0.6 + gr * 0.5);
    c = mix(c, vec3(0.23, 0.085, 0.032) * (0.7 + 0.7 * gr), fe * cano * (0.45 + 0.5 * idade));
    float pe = abs(fract(vPo.z / 4.0 + 0.5) - 0.5) * 4.0;
    c = mix(c, vec3(0.3, 0.13, 0.055), smoothstep(0.16, 0.02, pe) * smoothstep(0.2, 0.86, y) * (1.0 - cano) * 0.6 * step(0.3, ph(vec2(floor(vPo.z / 4.0 + 0.5), sd))));
    // pé na água: limo até onde a cheia chegou, crosta clara e a faixa molhada escura
    float w = y + ${RIVER_Y.toFixed(2)};
    float onda = (gr - 0.5) * 0.7;
    c = mix(c, vec3(0.105, 0.115, 0.05) * (0.7 + 0.8 * gr), smoothstep(2.1, 0.5, w + onda) * 0.72);
    c = mix(c, vec3(0.36, 0.33, 0.26), smoothstep(0.16, 0.0, abs(w - 1.5 + onda * 0.5)) * 0.35);
    c *= 1.0 - 0.62 * smoothstep(0.5, 0.12, w + onda * 0.35);
    diffuseColor.rgb = c;
    // relevo da foto: o eixo do comprimento sai da própria tela
    vec2 rel = (f1.gb - 0.5) * 1.5 * (1.0 - cano);
    vec3 e1 = dFdx(vPo.xyz);
    vec3 e2 = dFdy(vPo.xyz);
    vec3 v1 = dFdx(-vViewPosition);
    vec3 v2 = dFdy(-vViewPosition);
    vec2 u1 = vec2(e1.z + e1.y * 0.9, e1.x);
    vec2 u2 = vec2(e2.z + e2.y * 0.9, e2.x);
    float dt = u1.x * u2.y - u2.x * u1.y;
    if (abs(dt) > 1e-9) {
      vec3 tx = normalize((v1 * u2.y - v2 * u1.y) * sign(dt));
      vec3 ty = normalize((v2 * u1.x - v1 * u2.x) * sign(dt));
      normal = normalize(normal + tx * rel.x + ty * rel.y);
    }
  }
`;
let velha: { base: THREE.Material; m: THREE.Material } | null = null;
/** material das peças fixas da estrada: igual ao da biblioteca, e envelhecido onde é ponte */
export function pontVelha(): THREE.Material {
  const base = solidMat();
  if (velha?.base === base) return velha.m;
  const m = base.clone();
  pegaConcreto();
  m.onBeforeCompile = (sh, r) => {
    base.onBeforeCompile.call(m, sh, r);
    sh.uniforms.uConcreto = uConcreto;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aPonte; varying vec4 vPo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPo = aPonte;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uConcreto;
varying vec4 vPo;
float ph(vec2 p) { vec3 k = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); k += dot(k, k.yzx + 33.33); return fract((k.x + k.y) * k.z); }
float pn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(ph(i), ph(i + vec2(1.0, 0.0)), f.x), mix(ph(i + vec2(0.0, 1.0)), ph(i + vec2(1.0, 1.0)), f.x), f.y); }`);
    // logo antes de a cor virar luz
    for (const k of ['#include <lights_physical_fragment>', '#include <lights_lambert_fragment>', '#include <lights_phong_fragment>'])
      sh.fragmentShader = sh.fragmentShader.replace(k, SUJA + k);
  };
  m.customProgramCacheKey = () => base.customProgramCacheKey() + '_pontVelha2';
  velha = { base, m };
  return m;
}

/* ------------------------------ correnteza ------------------------------ */
/** tempo e luz de todas as pontes */
export const uCorre = { uT: { value: 0 }, uLuz: { value: new THREE.Color(1, 1, 1) }, uAgua: { value: new THREE.Color(0.2, 0.2, 0.15) } };
let corMat: THREE.ShaderMaterial | null = null;
function matCorrente(): THREE.ShaderMaterial {
  corMat ??= new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    side: THREE.DoubleSide,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...uCorre },
    vertexShader: `
#include <common>
#include <fog_pars_vertex>
attribute vec4 aQ; varying vec4 vQ; varying vec2 vU; uniform float uT;
void main() {
  vQ = aQ; vU = uv;
  vec3 p = position;
  // folha, galho e espuma solta: descem o rio e recomeçam lá em cima, já apagados
  if (aQ.x > 1.5 && aQ.x < 2.5) { float k = fract(uT * aQ.w + aQ.y); p += normal * (k - 0.5) * 84.0; vQ.z = smoothstep(0.0, 0.16, k) * smoothstep(1.0, 0.84, k); }
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: `
#include <common>
#include <fog_pars_fragment>
varying vec4 vQ; varying vec2 vU; uniform float uT; uniform vec3 uLuz; uniform vec3 uAgua;
float h(vec2 p) { vec3 k = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); k += dot(k, k.yzx + 33.33); return fract((k.x + k.y) * k.z); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  vec3 col = uLuz;
  float a = 0.0;
  if (vQ.x < 0.5) {
    // pilar: x = lado, y = rio abaixo (m); raio 0,63
    vec2 p = vU;
    float r = length(p);
    float t1 = n(vec2(p.x * 2.6, p.y * 0.8 - uT * 1.5) + vQ.y);
    float t2 = n(vec2(p.x * 6.5, p.y * 2.0 - uT * 2.6) - vQ.y);
    float t = t1 * 0.6 + t2 * 0.4;
    // almofada de água na frente e colar em volta
    float frente = smoothstep(1.25, 0.66, r) * smoothstep(0.35, -0.55, p.y);
    float colar = smoothstep(1.15, 0.68, r + (t - 0.5) * 0.5);
    // esteira: duas linhas em V que abrem, e o miolo revolto que se desfaz
    float d = max(0.0, p.y);
    float v = abs(abs(p.x) - 0.6 - d * 0.16);
    float asa = smoothstep(0.5 + d * 0.06, 0.0, v) * step(0.0, p.y) * smoothstep(13.0, 1.0, d);
    float meio = smoothstep(0.75 + d * 0.1, 0.1, abs(p.x)) * smoothstep(8.5, 0.4, d) * step(0.0, p.y);
    a = max(max(frente * (0.55 + 0.5 * t2), colar * smoothstep(0.15, 0.5, t)), max(asa * smoothstep(0.3, 0.6, t), meio * smoothstep(0.36, 0.68, t)));
    a = min(a, 1.0);
    // água funda na esteira, para a espuma não boiar sozinha
    float al = max(a, (meio * 0.35 + smoothstep(1.5, 0.7, r) * 0.3) * (1.0 - a));
    col = mix(uAgua * 0.35, col, a / max(al, 1e-3));
    a = al * smoothstep(3.0, 2.3, abs(p.x)) * smoothstep(-2.0, -1.4, p.y) * smoothstep(14.0, 10.0, p.y);
  } else if (vQ.x < 1.5) {
    // fio de corrente: ondulação comprida que desce com o rio, com espuma rala
    vec2 z = vU + (vec2(n(vU * 0.16 - vec2(0.0, uT * 0.1)), n(vU * 0.13 + 9.0)) - 0.5) * vec2(5.0, 7.0);
    float m = n(vU * vec2(0.09, 0.045) + 7.0);
    float f = n(vec2(z.x * 0.75, z.y * 0.2 - uT * 0.55));
    float g = n(vec2(z.x * 2.3, z.y * 0.62 - uT * 1.25));
    float s = f * 0.55 + g * 0.5;
    float cr = smoothstep(0.62, 0.9, s) * 0.42;
    float va = smoothstep(0.4, 0.16, s) * 0.2;
    a = max(cr, va) * smoothstep(0.35, 0.62, m) * vQ.z;
    col = mix(uAgua * 0.45, mix(uAgua * 1.6, col, 0.5), step(va, cr));
  } else if (vQ.x < 2.5) {
    vec2 p = vU * 2.0 - 1.0;
    float e = 1.0 - smoothstep(0.55, 0.95, length(p) + (n(p * 3.0 + vQ.y * 40.0) - 0.5) * 0.7);
    float folha = step(fract(vQ.y * 17.0), 0.5);
    col = mix(col, uLuz * mix(vec3(0.16, 0.12, 0.04), vec3(0.13, 0.2, 0.05), fract(vQ.y * 31.0)), folha);
    a = e * vQ.z * mix(0.5, 0.95, folha);
  } else {
    // reflexo do tabuleiro: mancha escura que treme na água
    float w = (n(vec2(vU.y * 1.3, vU.x * 0.12 + uT * 0.5)) - 0.5) * 1.6;
    a = smoothstep(1.0, 0.72, abs(vU.x + w * 0.1)) * 0.42 * vQ.z;
    col = uAgua * 0.3 + uLuz * 0.05;
  }
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
  });
  return corMat;
}
export interface Pe {
  s: number;
  lat: number;
}
/** lados e distâncias (m) dos pilares de uma ponte de concreto */
export function pilares(br: Bridge): Pe[] {
  const n = Math.max(1, Math.round((br.s1 - br.s0) / 24) - 1);
  const l: Pe[] = [];
  for (let i = 1; i <= n; i++) for (const lat of [-3.4, 3.4]) l.push({ s: br.s0 + ((br.s1 - br.s0) * i) / (n + 1), lat });
  return l;
}
/** tudo que corre na água de uma ponte, numa malha só (o rio desce para +lat) */
export function correnteza(road: Road, br: Bridge, pes: Pe[], tier: number): THREE.Mesh {
  const m = (br.s0 + br.s1) / 2;
  const w = (br.s1 - br.s0) / 2;
  const wy = road.yAt(m) - (br.agua ?? RIVER_Y);
  const P: number[] = [];
  const N: number[] = [];
  const U: number[] = [];
  const Q: number[] = [];
  const I: number[] = [];
  /** v = [s, lat, u, v] de cada canto */
  const quad = (v: number[][], y: number, q: number[], dir: number[] = [0, 1, 0]) => {
    const a = P.length / 3;
    for (const [s, lat, u, t] of v) {
      road.sample(s, O);
      P.push(O[0] + Math.cos(O[3]) * lat, wy + y, O[2] - Math.sin(O[3]) * lat);
      N.push(...dir);
      U.push(u, t);
      Q.push(...q);
    }
    I.push(a, a + 1, a + 2, a, a + 2, a + 3);
  };
  const curva = (lat: number) => m + road.riverBend(br, lat);
  const seco = (s: number, lat: number) => {
    road.sample(s, O);
    return road.terrain(s, lat, O[1]) > wy - 0.12;
  };
  // reflexo da ponte
  const T = HALF + 1;
  for (let s = m - w * 0.62; s < m + w * 0.62; s += 6) if (!seco(s + 3, 0)) quad([[s, -T, -1, s], [s, T, 1, s], [s + 6, T, 1, s + 6], [s + 6, -T, -1, s + 6]], 0.012, [3, 0, 1, 0]);
  // correnteza pelo leito, acompanhando a curva do rio
  const LT = tier > 0 ? 100 : 70;
  const half = Math.min(w * 0.55 + 10, 34);
  for (let lat = -LT; lat < LT; lat += 10)
    for (const [d0, d1] of [[-half, 0], [0, half]]) {
      if (seco(curva(lat + 5) + (d0 + d1) / 2, lat + 5)) continue;
      const k = Math.min(1, (LT - Math.abs(lat + 5)) / 30);
      quad([[d0, lat], [d0, lat + 10], [d1, lat + 10], [d1, lat]].map(([d, l]) => [curva(l) + d, l, d + 50, l]), 0.02, [1, 0, k, 0]);
    }
  for (const [i, p] of pes.entries()) {
    if (seco(p.s, p.lat)) continue;
    const c0 = curva(p.lat);
    quad([[-3, -2], [3, -2], [3, 14], [-3, 14]].map(([a, d]) => [p.s + a + (d > 0 ? curva(p.lat + d) - c0 : 0), p.lat + d, a, d]), 0.035 + (i % 2) * 0.004, [0, h1(i + br.s0) * 30, 1, 0]);
  }
  // folha, galho e espuma descendo
  for (let i = 0; i < [10, 18, 28, 36][tier]; i++) {
    const s = m + (h1(i * 3.1 + br.s0) - 0.5) * half * 1.3;
    if (seco(s, 0) || pes.some((q) => Math.abs(q.s - s) < 1.1)) continue;
    const e = 0.12 + h1(i + 40) * (h1(i + 60) > 0.7 ? 0.5 : 0.16);
    const a = h1(i + 80) * 6.3;
    const c = Math.cos(a) * e;
    const k = Math.sin(a) * e;
    road.sample(s, O);
    const dir = [Math.cos(O[3]), 0, -Math.sin(O[3])];
    quad([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [s + x * c - z * k * 0.6, x * k + z * c * 0.6, (x + 1) / 2, (z + 1) / 2]), 0.045, [2, h1(i + 7), 1, 0.011 + h1(i + 100) * 0.006], dir);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('aQ', new THREE.Float32BufferAttribute(Q, 4));
  g.setIndex(I);
  const q = new THREE.Mesh(g, matCorrente());
  q.renderOrder = 4;
  q.frustumCulled = false;
  q.userData.own = true;
  return q;
}

/* ------------------------------ rabisco ------------------------------ */
const NOMES = ['TUCO', 'Lilo', 'PIPOKA', 'bira & lú', 'KAÊ', 'Zézo', 'NICO 7', 'juju', 'TATU', 'mel', 'BETO', 'Dudu'];
const pint = new Map<number, THREE.MeshLambertMaterial>();
function tinta(i: number): THREE.MeshLambertMaterial {
  let m = pint.get(i);
  if (m) return m;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 80;
  const x = c.getContext('2d')!;
  const cor = ['#1d2a5e', '#7d1f1f', '#20201f', '#1f5a34'][i % 4];
  x.translate(128, 42);
  x.rotate((h1(i) - 0.5) * 0.1);
  x.font = `italic 700 ${NOMES[i].length > 7 ? 38 : 54}px "Comic Sans MS", "Segoe Print", Fredoka, cursive`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.globalAlpha = 0.72;
  x.fillStyle = x.strokeStyle = cor;
  x.fillText(NOMES[i], 0, 0);
  x.lineWidth = 3;
  x.beginPath();
  x.moveTo(-88, 28);
  x.quadraticCurveTo(0, 18 + h1(i + 5) * 16, 92, 25);
  x.stroke();
  // gasto pelo tempo
  x.globalCompositeOperation = 'destination-out';
  for (let k = 0; k < 240; k++) {
    x.globalAlpha = 0.25 + h1(k + i * 9) * 0.5;
    x.fillRect((h1(k * 1.3 + i) - 0.5) * 256, (h1(k * 2.9 + i) - 0.5) * 80, 1 + h1(k) * 5, 1 + h1(k + 3) * 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  m = new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  pint.set(i, m);
  return m;
}
/** um ou dois apelidos na mureta, do lado de dentro; metade das pontes não tem */
export function rabiscos(road: Road, br: Bridge): THREE.Mesh[] {
  const sd = semente(road, br);
  const out: THREE.Mesh[] = [];
  for (let i = 0; i < [0, 1, 0, 2, 1, 0][sd % 6]; i++) {
    const sg = h1(sd + i * 3) < 0.6 ? -1 : 1;
    const s = br.s0 + (0.15 + h1(sd * 2 + i) * 0.7) * (br.s1 - br.s0);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.53), tinta((sd + i * 5) % NOMES.length));
    const lat = sg * (HALF + 0.5);
    road.sample(s, O);
    p.position.set(O[0] + Math.cos(O[3]) * lat, O[1] + 0.57, O[2] - Math.sin(O[3]) * lat);
    p.rotation.set(-0.12, O[3] - (sg * Math.PI) / 2, 0, 'YXZ');
    p.userData.own = true;
    out.push(p);
  }
  return out;
}
