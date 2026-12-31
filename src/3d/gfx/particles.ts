/* ============================================================
 *  GFX — PARTÍCULAS DE GPU.
 *  A simulação inteira roda no VERTEX SHADER (posição = função fechada do
 *  tempo: velocidade inicial, gravidade, arrasto, vento e turbulência), em
 *  quads instanciados. A CPU só escreve os dados de NASCIMENTO de cada
 *  partícula num anel (uma vez); não existe laço por partícula por quadro.
 *
 *  Dois tipos de sistema, 1 chamada de desenho cada:
 *   - POOL de eventos: fumaça, fogo, faíscas, brasas, poeira, respingos,
 *     folhas, detritos, vapor (aditivo e alfa na MESMA chamada, alfa pré-multiplicado);
 *   - CAMPOS de clima: chuva, neve, poeira no ar e folhas ao vento num volume
 *     que acompanha a câmera (as partículas "dão a volta" no shader: custo de CPU zero).
 *
 *  Partículas suaves (somem perto da geometria) quando desenhadas na
 *  `post.softScene` (nível Alto): meia resolução, sem recorte duro no chão.
 *
 *    const fx = new GpuParticles(gfxQ(tier));
 *    scene.add(fx.object);
 *    fx.burst('debris', pos, { count: 24, color: 0x8a6a4a });
 *    const chamine = fx.emitter('smoke', { rate: 14 }); chamine.pos.set(x, y, z);
 *    fx.setWeather({ rain: 1, wind: vento });
 *    fx.update(dt, camera);
 * ============================================================ */
import * as THREE from 'three';
import { fbm2, rng } from './noise';
import type { GfxQ } from './quality';

export type ParticleKind = 'smoke' | 'fire' | 'sparks' | 'ember' | 'dust' | 'splash' | 'foam' | 'leaves' | 'debris' | 'steam' | 'snowpuff' | 'flash';

/** receita de um tipo de partícula (intervalos [mín, máx]) */
export interface ParticleDef {
  /** ladrilhos do atlas (sorteia um) */
  tiles: number[];
  life: [number, number];
  /** tamanho inicial (m) e multiplicador final */
  size: [number, number];
  grow: number;
  speed: [number, number];
  /** 0 = esfera, 1 = só para cima (cone fechado) */
  up: number;
  gravity: number;
  drag: number;
  turb: number;
  rot: number;
  /** cor inicial/final (linear, pode passar de 1 para estourar no bloom) e alfa */
  c0: [number, number, number, number];
  c1: [number, number, number, number];
  additive: number;
  /** estica na direção da velocidade (faíscas, gotas) */
  stretch: number;
  /** 0..1 recebe a luz do ambiente (fumaça escurece à noite) */
  lit: number;
  /** quanto o vento carrega */
  wind: number;
  /** raio do nascimento */
  radius: number;
  count: number;
}

const T = { puff: 0, puff2: 1, flame: 2, spark: 3, streak: 4, flake: 5, leaf: 6, chunk: 7, ring: 8, drop: 9, mote: 10, ember: 11, flare: 12 };
export const PARTICLE_DEFS: Record<ParticleKind, ParticleDef> = {
  smoke: { tiles: [T.puff, T.puff2], life: [2.2, 3.8], size: [0.45, 0.7], grow: 3.4, speed: [0.4, 1.1], up: 0.8, gravity: -0.55, drag: 0.7, turb: 0.28, rot: 0.5, c0: [0.2, 0.19, 0.185, 0.62], c1: [0.42, 0.42, 0.43, 0], additive: 0, stretch: 0, lit: 1, wind: 1, radius: 0.15, count: 6 },
  fire: { tiles: [T.flame], life: [0.45, 0.95], size: [0.45, 0.7], grow: 0.3, speed: [1.0, 2.2], up: 0.92, gravity: -2.6, drag: 1.1, turb: 0.16, rot: 1.2, c0: [3.4, 1.7, 0.42, 0.9], c1: [1.5, 0.22, 0.02, 0], additive: 0.9, stretch: 0, lit: 0, wind: 0.5, radius: 0.18, count: 8 },
  sparks: { tiles: [T.spark], life: [0.5, 1.2], size: [0.05, 0.08], grow: 0.4, speed: [3, 7.5], up: 0.35, gravity: 9, drag: 0.7, turb: 0, rot: 0, c0: [4, 2.6, 0.9, 1], c1: [2.2, 0.45, 0.05, 0], additive: 1, stretch: 0.07, lit: 0, wind: 0.2, radius: 0.05, count: 14 },
  ember: { tiles: [T.ember], life: [2.2, 4.5], size: [0.05, 0.09], grow: 0.6, speed: [0.3, 1.1], up: 0.7, gravity: -0.7, drag: 0.5, turb: 0.7, rot: 0, c0: [3.4, 1.4, 0.3, 1], c1: [1.6, 0.25, 0.03, 0], additive: 1, stretch: 0, lit: 0, wind: 1, radius: 0.4, count: 4 },
  dust: { tiles: [T.mote, T.puff2], life: [1.2, 2.4], size: [0.35, 0.6], grow: 3.2, speed: [0.5, 1.7], up: 0.15, gravity: -0.12, drag: 1.6, turb: 0.2, rot: 0.6, c0: [0.62, 0.54, 0.42, 0.42], c1: [0.7, 0.64, 0.54, 0], additive: 0, stretch: 0, lit: 1, wind: 1, radius: 0.2, count: 8 },
  splash: { tiles: [T.drop], life: [0.5, 0.95], size: [0.06, 0.11], grow: 0.7, speed: [2, 4.8], up: 0.7, gravity: 9.8, drag: 0.3, turb: 0, rot: 0, c0: [0.86, 0.93, 1, 0.85], c1: [0.9, 0.96, 1, 0], additive: 0.15, stretch: 0.045, lit: 0.8, wind: 0.2, radius: 0.12, count: 12 },
  foam: { tiles: [T.puff, T.mote], life: [0.8, 1.6], size: [0.25, 0.45], grow: 2.2, speed: [0.4, 1.6], up: 0.5, gravity: 1.2, drag: 1.4, turb: 0.1, rot: 0.6, c0: [0.84, 0.9, 0.96, 0.9], c1: [0.97, 0.99, 1, 0], additive: 0, stretch: 0, lit: 1, wind: 0.5, radius: 0.25, count: 8 },
  leaves: { tiles: [T.leaf], life: [2.6, 4.8], size: [0.11, 0.17], grow: 1, speed: [0.8, 2.2], up: 0.4, gravity: 1.3, drag: 1.7, turb: 0.9, rot: 4.5, c0: [0.32, 0.62, 0.2, 1], c1: [0.46, 0.5, 0.14, 0], additive: 0, stretch: 0, lit: 1, wind: 1, radius: 0.5, count: 8 },
  debris: { tiles: [T.chunk], life: [1.3, 2.4], size: [0.08, 0.2], grow: 1, speed: [3, 7], up: 0.55, gravity: 13, drag: 0.25, turb: 0, rot: 9, c0: [0.5, 0.4, 0.3, 1], c1: [0.42, 0.34, 0.27, 0], additive: 0, stretch: 0, lit: 1, wind: 0.1, radius: 0.2, count: 12 },
  steam: { tiles: [T.puff, T.mote], life: [1.0, 1.9], size: [0.3, 0.5], grow: 3, speed: [0.6, 1.4], up: 0.9, gravity: -0.9, drag: 0.9, turb: 0.2, rot: 0.5, c0: [0.92, 0.94, 0.97, 0.4], c1: [1, 1, 1, 0], additive: 0, stretch: 0, lit: 0.9, wind: 1, radius: 0.12, count: 6 },
  snowpuff: { tiles: [T.mote, T.flake], life: [0.9, 1.8], size: [0.2, 0.4], grow: 2.4, speed: [0.8, 2.4], up: 0.4, gravity: 1.5, drag: 1.8, turb: 0.2, rot: 0.8, c0: [0.95, 0.97, 1, 0.8], c1: [1, 1, 1, 0], additive: 0, stretch: 0, lit: 1, wind: 0.7, radius: 0.2, count: 10 },
  flash: { tiles: [T.flare], life: [0.12, 0.22], size: [1.2, 1.8], grow: 2.2, speed: [0, 0], up: 0, gravity: 0, drag: 0, turb: 0, rot: 0, c0: [5, 3.6, 1.6, 1], c1: [3, 1, 0.2, 0], additive: 1, stretch: 0, lit: 0, wind: 0, radius: 0, count: 1 },
};

export interface EmitOpts {
  count?: number;
  /** direção preferida (unitária) e quanto ela pesa (0 = receita, 1 = só nela) */
  dir?: { x: number; y: number; z: number };
  dirK?: number;
  /** multiplicadores */
  speed?: number;
  size?: number;
  life?: number;
  /** tinge a cor (multiplica c0/c1) */
  color?: THREE.ColorRepresentation;
  /** raio do nascimento (m) */
  radius?: number;
  /** velocidade herdada (objeto em movimento) */
  vel?: { x: number; y: number; z: number };
}

export interface Emitter {
  kind: ParticleKind;
  pos: THREE.Vector3;
  /** partículas por segundo (já multiplicadas pelo orçamento do nível) */
  rate: number;
  on: boolean;
  opts: EmitOpts;
  remove(): void;
  /** interno */
  acc: number;
}

/* ------------------------------ atlas 4×4 ------------------------------ */
let atlasTex: THREE.CanvasTexture | null = null;
function atlas(): THREE.CanvasTexture {
  if (atlasTex) return atlasTex;
  const S = 64;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S * 4;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  const cell = (i: number, draw: (x: CanvasRenderingContext2D) => void) => {
    c.save();
    c.translate((i % 4) * S + S / 2, Math.floor(i / 4) * S + S / 2);
    c.beginPath();
    c.rect(-S / 2, -S / 2, S, S);
    c.clip();
    draw(c);
    c.restore();
  };
  // nuvem de ruído (fumaça): alfa = bolha macia × fbm
  const puff = (i: number, seed: number, hard: number) => {
    const img = c.createImageData(S, S);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const dx = (x + 0.5) / S - 0.5;
        const dy = (y + 0.5) / S - 0.5;
        const r = Math.hypot(dx, dy) * 2;
        const n = fbm2(x / S * 5 + seed, y / S * 5 + seed * 1.7, 4, 0, seed);
        const n2 = fbm2(x / S * 11 + seed, y / S * 11, 2, 0, seed + 9);
        let a = Math.max(0, 1 - r * (1.0 + (0.5 - n) * hard));
        a = a * a * (3 - 2 * a) * (0.55 + n * 0.75);
        // zera antes da beirada do ladrilho: onde o ruído esticava a bolha, a fumaça saía com um corte reto
        const b = Math.max(0, Math.min(1, (0.94 - r) / 0.34));
        a *= b * b * (3 - 2 * b);
        const sh = 0.72 + n2 * 0.38 - dy * 0.45;
        const o = (y * S + x) * 4;
        img.data[o] = img.data[o + 1] = img.data[o + 2] = Math.min(255, 255 * sh);
        img.data[o + 3] = Math.min(255, a * 255);
      }
    c.putImageData(img, (i % 4) * S, Math.floor(i / 4) * S);
  };
  puff(T.puff, 3, 1.5);
  puff(T.puff2, 11, 2.1);
  // chama: gota de ruído apontando para cima
  {
    const img = c.createImageData(S, S);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const u = (x + 0.5) / S - 0.5;
        const v = 1 - (y + 0.5) / S;
        const w = 0.34 * Math.pow(Math.max(0, 1 - v), 0.7) * (0.35 + Math.min(1, v * 3.5) * 0.65);
        const n = fbm2(x / S * 4, y / S * 6, 3, 0, 21);
        let a = Math.max(0, 1 - Math.abs(u + (n - 0.5) * 0.18 * v) / Math.max(0.02, w));
        a = Math.pow(a, 0.8) * Math.min(1, (1 - v) * 3) * (0.6 + n * 0.6);
        const o = (y * S + x) * 4;
        const hot = Math.min(1, a * 1.4);
        img.data[o] = 255;
        img.data[o + 1] = 190 + 65 * hot;
        img.data[o + 2] = 120 + 135 * hot * hot;
        img.data[o + 3] = Math.min(255, a * 255);
      }
    c.putImageData(img, (T.flame % 4) * S, Math.floor(T.flame / 4) * S);
  }
  const glow = (i: number, core: number, pow: number) =>
    cell(i, (x) => {
      const g = x.createRadialGradient(0, 0, 0, 0, 0, S / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(core, 'rgba(255,255,255,' + pow + ')');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.fillRect(-S / 2, -S / 2, S, S);
    });
  glow(T.spark, 0.18, 0.55);
  glow(T.mote, 0.0, 0.5);
  glow(T.ember, 0.3, 0.4);
  glow(T.flake, 0.45, 0.85);
  // risco de chuva
  cell(T.streak, (x) => {
    const g = x.createLinearGradient(0, -S / 2, 0, S / 2);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.75)');
    g.addColorStop(0.9, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.beginPath();
    x.ellipse(0, 0, S * 0.36, S / 2 - 1, 0, 0, 7);
    x.fill();
  });
  // folha
  cell(T.leaf, (x) => {
    x.rotate(0.5);
    x.fillStyle = '#fff';
    x.beginPath();
    x.moveTo(0, -26);
    x.bezierCurveTo(20, -14, 20, 14, 0, 27);
    x.bezierCurveTo(-20, 14, -20, -14, 0, -26);
    x.fill();
    x.strokeStyle = 'rgba(150,150,150,1)';
    x.lineWidth = 2.5;
    x.beginPath();
    x.moveTo(0, -24);
    x.lineTo(0, 26);
    x.stroke();
  });
  // pedaço anguloso com face clara/escura
  cell(T.chunk, (x) => {
    x.fillStyle = '#fff';
    x.beginPath();
    x.moveTo(-18, -22);
    x.lineTo(20, -16);
    x.lineTo(24, 12);
    x.lineTo(2, 25);
    x.lineTo(-23, 9);
    x.closePath();
    x.fill();
    x.fillStyle = 'rgba(120,120,120,1)';
    x.beginPath();
    x.moveTo(-23, 9);
    x.lineTo(0, 2);
    x.lineTo(24, 12);
    x.lineTo(2, 25);
    x.closePath();
    x.fill();
  });
  cell(T.ring, (x) => {
    x.strokeStyle = 'rgba(255,255,255,0.9)';
    x.lineWidth = 5;
    x.beginPath();
    x.arc(0, 0, 23, 0, 7);
    x.stroke();
  });
  cell(T.drop, (x) => {
    const g = x.createRadialGradient(-4, -6, 1, 0, 0, 20);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.7, 'rgba(235,245,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.beginPath();
    x.arc(0, 0, 20, 0, 7);
    x.fill();
  });
  // clarão: brilho + cruz
  cell(T.flare, (x) => {
    const g = x.createRadialGradient(0, 0, 0, 0, 0, S / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(-S / 2, -S / 2, S, S);
  });
  atlasTex = new THREE.CanvasTexture(cv);
  atlasTex.colorSpace = THREE.NoColorSpace;
  atlasTex.generateMipmaps = true;
  atlasTex.minFilter = THREE.LinearMipmapLinearFilter;
  return atlasTex;
}

/* ------------------------------ shaders ------------------------------ */
const COMMON_FS = /* glsl */ `
uniform sampler2D uAtlas;
#if SOFT == 1
uniform sampler2D uSceneDepth; uniform vec2 uSoftInvRes; uniform vec2 uSoftNearFar;
#endif
varying vec2 vUv; varying vec4 vCol; varying float vAdd; varying float vViewZ;
void main(){
  vec4 tx = texture2D(uAtlas, vUv);
  float a = tx.a * vCol.a;
  #if SOFT == 1
  float z = texture2D(uSceneDepth, gl_FragCoord.xy * uSoftInvRes).r;
  float sz = uSoftNearFar.x * uSoftNearFar.y / (uSoftNearFar.y - z * (uSoftNearFar.y - uSoftNearFar.x));
  float dd = sz - vViewZ;
  if (dd <= 0.0) discard;
  a *= clamp(dd / SOFTNESS, 0.0, 1.0);
  #endif
  if (a < 0.004) discard;
  // tom e sRGB na cor "reta"; só depois multiplica pela opacidade (senão a borda translúcida estoura no caminho sem pós)
  gl_FragColor = vec4(vCol.rgb * tx.rgb, 1.0);
  #ifdef TONE_MAPPING
  // direto na tela (sem pós): a cor HDR do fogo estouraria canal a canal e viraria amarelo-esverdeado;
  // comprime o brilho mantendo o matiz antes do tom
  float gfxM = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));
  // (o ACES também dessatura laranja forte: o expoente devolve a saturação)
  if (gfxM > 1.0) gl_FragColor.rgb = pow(gl_FragColor.rgb / gfxM, vec3(1.0 + 0.75 * min(gfxM - 1.0, 1.0))) * (1.0 + 0.3 * log(gfxM));
  // e a soma de várias chamas acontece em espaço de tela (satura rápido para amarelo-claro):
  // aqui as partículas aditivas cobrem mais do que somam
  float gfxAdd = vAdd * 0.3;
  #else
  float gfxAdd = vAdd;
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - gfxAdd));
}`;

const POOL_VS = /* glsl */ `
attribute vec4 aSpawn; attribute vec4 aVel; attribute vec4 aParm; attribute vec4 aLook; attribute vec4 aMisc; attribute vec4 aCol0; attribute vec4 aCol1;
uniform float uTime; uniform vec3 uWind; uniform vec3 uLight; uniform vec3 uFogColor; uniform float uFogDensity; uniform float uFloorY;
varying vec2 vUv; varying vec4 vCol; varying float vAdd; varying float vViewZ;
void main(){
  float age = uTime - aSpawn.w;
  float life = aVel.w;
  float t = age / max(life, 1e-3);
  if (age < 0.0 || t >= 1.0 || life <= 0.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); vUv = vec2(0.0); vCol = vec4(0.0); vAdd = 0.0; vViewZ = 0.0; return; }
  float k = max(aParm.w, 0.001);
  float e = exp(-k * age);
  float f1 = (1.0 - e) / k;
  float f2 = (age - f1) / k;
  vec3 g = vec3(0.0, -aParm.z, 0.0);
  vec3 p = aSpawn.xyz + aVel.xyz * f1 + g * f2 + uWind * aMisc.w * (age - f1);
  vec3 vel = aVel.xyz * e + g * f1 + uWind * aMisc.w * (1.0 - e);
  float sd = aLook.y;
  float tb = aLook.z * min(age, 1.6);
  p += vec3(sin(age * 1.7 + sd * 40.0), sin(age * 1.3 + sd * 71.0) * 0.5, cos(age * 1.9 + sd * 23.0)) * tb;
  float size = aParm.x * mix(1.0, aParm.y, 1.0 - (1.0 - t) * (1.0 - t));
  if (aParm.z > 0.0) p.y = max(p.y, uFloorY + size * 0.4);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vec2 c = position.xy;
  vec2 off;
  if (aMisc.y > 0.0) {
    vec3 vv = mat3(viewMatrix) * vel;
    float sp = length(vv.xy);
    vec2 d = sp > 1e-4 ? vv.xy / sp : vec2(0.0, 1.0);
    float len = size * (1.0 + length(vel) * aMisc.y / max(size, 1e-3));
    off = d * c.y * len + vec2(d.y, -d.x) * c.x * size; // (perp, d) com a mesma orientação de (x, y): senão o quad vira de costas e é descartado
  } else {
    float an = sd * 6.2831 + aLook.w * age * (sd - 0.5) * 2.0;
    float cs = cos(an), sn = sin(an);
    off = vec2(c.x * cs - c.y * sn, c.x * sn + c.y * cs) * size;
  }
  mv.xy += off;
  gl_Position = projectionMatrix * mv;
  vViewZ = -mv.z;
  float tile = aLook.x;
  vUv = (c + 0.5 + vec2(mod(tile, 4.0), floor(tile / 4.0))) * 0.25;
  vUv.y = 1.0 - vUv.y;
  vec4 col = mix(aCol0, aCol1, t);
  col.a = aCol0.a * smoothstep(0.0, 0.1, t) * (1.0 - smoothstep(0.5, 1.0, t));
  col.rgb *= mix(vec3(1.0), uLight, aMisc.z);
  float fd = vViewZ * uFogDensity;
  float fog = 1.0 - exp(-fd * fd);
  col.rgb = mix(col.rgb, uFogColor, fog * (1.0 - aMisc.x));
  col.a *= 1.0 - fog * aMisc.x;
  vCol = col; vAdd = aMisc.x;
}`;

const FIELD_VS = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime; uniform vec3 uBox; uniform vec3 uCenter; uniform vec3 uOff; uniform vec3 uVel; uniform vec4 uShape; uniform vec4 uColor; uniform float uTile; uniform float uAddK; uniform float uFloorY;
uniform vec3 uLight; uniform vec3 uFogColor; uniform float uFogDensity; uniform float uPx;
varying vec2 vUv; varying vec4 vCol; varying float vAdd; varying float vViewZ;
void main(){
  vec3 w = aSeed.xyz * uBox + uOff * (0.75 + 0.5 * aSeed.w);
  vec3 p = uCenter + mod(w - uCenter, uBox) - 0.5 * uBox;
  float sw = uShape.z;
  p.xz += vec2(sin(uTime * 1.3 + aSeed.w * 50.0), cos(uTime * 1.1 + aSeed.w * 31.0)) * sw;
  p.y += sin(uTime * 0.9 + aSeed.w * 17.0) * sw * 0.4;
  vec3 r = (p - uCenter) / (0.5 * uBox);
  float edge = (1.0 - smoothstep(0.7, 1.0, abs(r.x))) * (1.0 - smoothstep(0.7, 1.0, abs(r.z))) * (1.0 - smoothstep(0.75, 1.0, abs(r.y)));
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float size = uShape.x * (0.7 + 0.6 * fract(aSeed.w * 7.31));
  // nunca mais fino que ~1 pixel (risco de chuva some em tela pequena)
  size = max(size, -mv.z * uPx / projectionMatrix[1][1]);
  vec2 c = position.xy;
  vec2 off;
  if (uShape.y > 0.0) {
    vec3 vv = mat3(viewMatrix) * uVel;
    float sp = length(vv.xy);
    vec2 d = sp > 1e-4 ? vv.xy / sp : vec2(0.0, 1.0);
    float len = size + length(uVel) * uShape.y;
    off = d * c.y * len + vec2(d.y, -d.x) * c.x * size; // (perp, d) com a mesma orientação de (x, y): senão o quad vira de costas e é descartado
  } else {
    float an = aSeed.w * 6.2831 + uShape.w * uTime * (fract(aSeed.w * 3.7) - 0.3);
    float cs = cos(an), sn = sin(an);
    // folhas "tombam": o quad achata num eixo
    float flip = uShape.w > 0.0 ? 0.25 + 0.75 * abs(cos(uTime * uShape.w * 0.6 + aSeed.w * 20.0)) : 1.0;
    off = vec2(c.x * flip * cs - c.y * sn, c.x * flip * sn + c.y * cs) * size;
  }
  mv.xy += off;
  gl_Position = projectionMatrix * mv;
  vViewZ = -mv.z;
  float tile = uTile;
  vUv = (c + 0.5 + vec2(mod(tile, 4.0), floor(tile / 4.0))) * 0.25;
  vUv.y = 1.0 - vUv.y;
  vec4 col = uColor;
  if (uShape.w > 0.5) col.rgb *= mix(vec3(0.75, 0.92, 0.6), vec3(1.3, 1.02, 0.7), fract(aSeed.w * 13.7));
  col.rgb *= uLight;
  // riscos (chuva) somem mais longe da câmera: colados na lente viram uma barra grossa
  float nearK = uShape.y > 0.0 ? smoothstep(2.0, 5.0, vViewZ) : smoothstep(0.3, 1.2, vViewZ);
  col.a *= edge * nearK * step(uFloorY, p.y);
  float fd = vViewZ * uFogDensity;
  float fog = 1.0 - exp(-fd * fd);
  col.rgb = mix(col.rgb, uFogColor, fog * 0.7);
  vCol = col; vAdd = uAddK;
}`;

const STRIDE = 28;
const _c = new THREE.Color();

interface Field {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  geo: THREE.InstancedBufferGeometry;
  max: number;
  off: THREE.Vector3;
  vel: THREE.Vector3;
  k: number;
}

export interface ParticleWeather {
  rain?: number;
  snow?: number;
  /** poeira/areia no ar */
  dust?: number;
  /** folhas ao vento */
  leaves?: number;
  /** brasas subindo (vulcão, incêndio) */
  embers?: number;
  /** vento (m/s) */
  wind?: { x: number; y?: number; z: number };
}

export interface ParticleOptions {
  /** uniforms de profundidade do Post (partículas suaves). Sem isto: teste de profundidade normal. */
  soft?: { uSceneDepth: THREE.IUniform; uSoftInvRes: THREE.IUniform; uSoftNearFar: THREE.IUniform } | null;
  /** distância (m) em que a partícula some ao encostar na geometria */
  softness?: number;
  /** teto do pool (padrão: orçamento do nível) */
  max?: number;
}

export class GpuParticles {
  /** grupo com todas as malhas (ponha na cena, ou na `post.softScene` se usar partículas suaves) */
  readonly object = new THREE.Group();
  /** chuva/neve/poeira/folhas/brasas do clima: sempre na cena principal (riscos finos não sobrevivem à meia resolução) */
  readonly weatherObject = new THREE.Group();
  /** altura do alvo de desenho em pixels (o `env` atualiza): garante risco de chuva com pelo menos ~1 px */
  set viewportHeight(h: number) {
    this.shared.uPx.value = 2.2 / Math.max(120, h);
  }
  /** 0..1 fração das contagens pedidas (orçamento do nível) */
  budget: number;
  private sizeK = 1;
  /** vento do pool (m/s) */
  readonly wind = new THREE.Vector3();
  /** luz ambiente+sol (linear) que tinge as partículas "iluminadas" */
  readonly light = new THREE.Color(1, 1, 1);
  readonly fogColor = new THREE.Color(0.7, 0.8, 0.9);
  fogDensity = 0;
  /** chão: detritos e gotas param aqui; chuva some abaixo */
  floorY = -1e5;
  readonly max: number;
  private time = 0;
  private buf: THREE.InstancedInterleavedBuffer;
  private data: Float32Array;
  private head = 0;
  private used = 0;
  private dirty0 = -1;
  private dirty1 = -1;
  private wrapped = false;
  private geo: THREE.InstancedBufferGeometry;
  private mat: THREE.ShaderMaterial;
  private mesh: THREE.Mesh;
  private emitters: Emitter[] = [];
  private fields: Partial<Record<'rain' | 'snow' | 'dust' | 'leaves' | 'embers', Field>> = {};
  private shared: Record<string, THREE.IUniform>;
  private rnd = rng(9173);
  private soft: ParticleOptions['soft'];
  private softness: number;
  private center = new THREE.Vector3();
  private fwd = new THREE.Vector3();

  constructor(
    private q: GfxQ,
    o: ParticleOptions = {},
  ) {
    this.max = o.max ?? q.particles;
    this.budget = [0.4, 0.65, 0.85, 1][q.tier];
    // menos partículas nos níveis baixos → cada uma um pouco maior (o efeito mantém o volume)
    this.sizeK = [1.4, 1.2, 1.06, 1][q.tier];
    this.soft = o.soft ?? null;
    this.softness = o.softness ?? 0.6;
    this.object.name = 'gfx-particles';
    this.weatherObject.name = 'gfx-weather';
    this.shared = {
      uAtlas: { value: atlas() },
      uTime: { value: 0 },
      uLight: { value: this.light },
      uFogColor: { value: this.fogColor },
      uFogDensity: { value: 0 },
      uFloorY: { value: this.floorY },
      uPx: { value: 2.2 / 720 },
      ...(this.soft ?? {}),
    };
    this.data = new Float32Array(this.max * STRIDE);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const names = ['aSpawn', 'aVel', 'aParm', 'aLook', 'aMisc', 'aCol0', 'aCol1'];
    names.forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    g.instanceCount = 0;
    this.geo = g;
    this.mat = this.material(POOL_VS, { uWind: { value: this.wind } });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    this.object.add(this.mesh);
  }

  private material(vs: string, extra: Record<string, THREE.IUniform>, soft = !!this.soft): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      name: 'gfx-particles',
      defines: { SOFT: soft ? 1 : 0, SOFTNESS: this.softness.toFixed(3) },
      uniforms: { ...this.shared, ...extra },
      vertexShader: vs,
      fragmentShader: COMMON_FS,
      transparent: true,
      depthWrite: false,
      depthTest: !soft,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      fog: false,
    });
  }

  /** partículas vivas no pool (estimativa: nascidas e ainda dentro da vida máxima) */
  get poolUsed(): number {
    return this.used;
  }
  /** chamadas de desenho ativas (pool + campos de clima visíveis) */
  get drawCalls(): number {
    let n = this.used > 0 ? 1 : 0;
    for (const f of Object.values(this.fields)) if (f && f.mesh.visible) n++;
    return n;
  }

  /** Solta `count` partículas de um tipo em `pos`. Custo: só a escrita dos dados de nascimento. */
  burst(kind: ParticleKind | ParticleDef, pos: { x: number; y: number; z: number }, o: EmitOpts = {}): void {
    const d = typeof kind === 'string' ? PARTICLE_DEFS[kind] : kind;
    const want = (o.count ?? d.count) * this.budget;
    let n = Math.floor(want);
    if (this.rnd() < want - n) n++;
    if (n <= 0) return;
    const r = this.rnd;
    const a = this.data;
    let tr = 1;
    let tg = 1;
    let tb = 1;
    if (o.color !== undefined) {
      _c.set(o.color);
      tr = _c.r;
      tg = _c.g;
      tb = _c.b;
    }
    const rad = o.radius ?? d.radius;
    const sK = o.speed ?? 1;
    const zK = o.size ?? 1;
    const lK = o.life ?? 1;
    const dk = o.dir ? (o.dirK ?? 0.7) : 0;
    for (let i = 0; i < n; i++) {
      const idx = this.head;
      this.head = (this.head + 1) % this.max;
      if (this.head === 0) this.wrapped = true;
      if (this.used < this.max) this.used++;
      if (this.dirty0 < 0) this.dirty0 = this.dirty1 = idx;
      else if (idx < this.dirty0 || idx > this.dirty1) {
        // anel deu a volta: marca tudo (acontece raramente)
        if (idx < this.dirty0) this.dirty0 = idx;
        if (idx > this.dirty1) this.dirty1 = idx;
      }
      const b = idx * STRIDE;
      // direção: esfera uniforme puxada para cima por `up`
      const u = r() * 2 - 1;
      const ph = r() * 6.2832;
      const s = Math.sqrt(1 - u * u);
      let dx = s * Math.cos(ph);
      let dy = u;
      let dz = s * Math.sin(ph);
      dy = dy * (1 - d.up) + d.up;
      dx *= 1 - d.up * 0.75;
      dz *= 1 - d.up * 0.75;
      if (dk > 0 && o.dir) {
        dx = dx * (1 - dk) + o.dir.x * dk;
        dy = dy * (1 - dk) + o.dir.y * dk;
        dz = dz * (1 - dk) + o.dir.z * dk;
      }
      const l = Math.hypot(dx, dy, dz) || 1;
      const sp = (d.speed[0] + (d.speed[1] - d.speed[0]) * r()) * sK;
      const rr = rad * Math.cbrt(r());
      a[b] = pos.x + (r() * 2 - 1) * rr;
      a[b + 1] = pos.y + (r() * 2 - 1) * rr * 0.5;
      a[b + 2] = pos.z + (r() * 2 - 1) * rr;
      a[b + 3] = this.time - r() * 0.03;
      a[b + 4] = (dx / l) * sp + (o.vel?.x ?? 0);
      a[b + 5] = (dy / l) * sp + (o.vel?.y ?? 0);
      a[b + 6] = (dz / l) * sp + (o.vel?.z ?? 0);
      a[b + 7] = (d.life[0] + (d.life[1] - d.life[0]) * r()) * lK;
      a[b + 8] = (d.size[0] + (d.size[1] - d.size[0]) * r()) * zK * this.sizeK;
      a[b + 9] = d.grow;
      a[b + 10] = d.gravity;
      a[b + 11] = d.drag;
      a[b + 12] = d.tiles[Math.floor(r() * d.tiles.length)];
      a[b + 13] = r();
      a[b + 14] = d.turb;
      a[b + 15] = d.rot;
      a[b + 16] = d.additive;
      a[b + 17] = d.stretch;
      a[b + 18] = d.lit;
      a[b + 19] = d.wind;
      const v = 0.85 + r() * 0.3;
      a[b + 20] = d.c0[0] * tr * v;
      a[b + 21] = d.c0[1] * tg * v;
      a[b + 22] = d.c0[2] * tb * v;
      a[b + 23] = d.c0[3];
      a[b + 24] = d.c1[0] * tr * v;
      a[b + 25] = d.c1[1] * tg * v;
      a[b + 26] = d.c1[2] * tb * v;
      a[b + 27] = d.c1[3];
    }
  }

  /** Emissor contínuo (chaminé, tocha, cachoeira). Mexa em `pos`/`rate`/`on`; `remove()` tira. */
  emitter(kind: ParticleKind, o: EmitOpts & { rate?: number; pos?: { x: number; y: number; z: number } } = {}): Emitter {
    const e: Emitter = {
      kind,
      pos: new THREE.Vector3(o.pos?.x ?? 0, o.pos?.y ?? 0, o.pos?.z ?? 0),
      rate: o.rate ?? 10,
      on: true,
      opts: o,
      acc: 0,
      remove: () => {
        const i = this.emitters.indexOf(e);
        if (i >= 0) this.emitters.splice(i, 1);
      },
    };
    this.emitters.push(e);
    return e;
  }

  private field(kind: 'rain' | 'snow' | 'dust' | 'leaves' | 'embers'): Field {
    let f = this.fields[kind];
    if (f) return f;
    const W = this.q.weatherParticles;
    const cfg = {
      rain: { n: W, box: [26, 18, 26], tile: T.streak, shape: [0.014, 0.055, 0.0, 0], color: [0.8, 0.88, 1.0, 0.42], add: 0.25 },
      snow: { n: Math.round(W * 0.8), box: [26, 16, 26], tile: T.flake, shape: [0.075, 0, 0.35, 0], color: [1, 1, 1, 0.9], add: 0 },
      dust: { n: Math.round(W * 0.5), box: [28, 12, 28], tile: T.mote, shape: [0.16, 0.012, 0.25, 0], color: [0.85, 0.72, 0.52, 0.42], add: 0 },
      leaves: { n: Math.round(W * 0.12), box: [30, 12, 30], tile: T.leaf, shape: [0.15, 0, 0.5, 5], color: [0.4, 0.62, 0.22, 1], add: 0 },
      embers: { n: Math.round(W * 0.2), box: [26, 14, 26], tile: T.ember, shape: [0.07, 0, 0.5, 0], color: [3.2, 1.3, 0.3, 1], add: 1 },
    }[kind];
    const n = Math.max(8, cfg.n);
    const seeds = new Float32Array(n * 4);
    const r = rng(kind.length * 977 + 5);
    for (let i = 0; i < seeds.length; i++) seeds[i] = r();
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    g.instanceCount = 0;
    const off = new THREE.Vector3();
    const vel = new THREE.Vector3();
    const mat = this.material(FIELD_VS, {
      uBox: { value: new THREE.Vector3(cfg.box[0], cfg.box[1], cfg.box[2]) },
      uCenter: { value: this.center },
      uOff: { value: off },
      uVel: { value: vel },
      uShape: { value: new THREE.Vector4(cfg.shape[0], cfg.shape[1], cfg.shape[2], cfg.shape[3]) },
      uColor: { value: new THREE.Vector4(cfg.color[0], cfg.color[1], cfg.color[2], cfg.color[3]) },
      uTile: { value: cfg.tile },
      uAddK: { value: cfg.add },
    }, false);
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 21;
    mesh.visible = false;
    this.weatherObject.add(mesh);
    f = { mesh, mat, geo: g, max: n, off, vel, k: 0 };
    this.fields[kind] = f;
    return f;
  }

  /** Clima: intensidades 0..1 (as malhas só existem depois de usadas; 0 = invisível, custo zero). */
  setWeather(w: ParticleWeather): void {
    if (w.wind) this.wind.set(w.wind.x, w.wind.y ?? 0, w.wind.z);
    const set = (kind: 'rain' | 'snow' | 'dust' | 'leaves' | 'embers', k: number | undefined) => {
      if (k === undefined) return;
      if (k <= 0.003 && !this.fields[kind]) return;
      const f = this.field(kind);
      f.k = Math.min(1, Math.max(0, k));
      f.mesh.visible = f.k > 0.003;
      f.geo.instanceCount = Math.round(f.max * f.k);
    };
    set('rain', w.rain);
    set('snow', w.snow);
    set('dust', w.dust);
    set('leaves', w.leaves);
    set('embers', w.embers);
  }

  /** Por quadro: avança o relógio, emissores e o volume do clima. Nenhum laço por partícula. */
  update(dt: number, camera?: THREE.Camera): void {
    this.time += dt;
    const sh = this.shared;
    sh.uTime.value = this.time;
    sh.uFogDensity.value = this.fogDensity;
    sh.uFloorY.value = this.floorY;
    for (const e of this.emitters) {
      if (!e.on || e.rate <= 0) continue;
      e.acc += e.rate * dt;
      const n = Math.floor(e.acc);
      if (n > 0) {
        e.acc -= n;
        // burst aplica o orçamento do nível
        this.burst(e.kind, e.pos, { ...e.opts, count: n });
      }
    }
    if (this.dirty0 >= 0) {
      this.buf.clearUpdateRanges();
      this.buf.addUpdateRange(this.dirty0 * STRIDE, (this.dirty1 - this.dirty0 + 1) * STRIDE);
      this.buf.needsUpdate = true;
      this.dirty0 = this.dirty1 = -1;
    }
    this.geo.instanceCount = this.wrapped ? this.max : this.head;
    if (camera) {
      camera.getWorldDirection(this.fwd);
      const e = camera.matrixWorld.elements;
      // volume do clima: centrado um pouco à frente da câmera
      this.center.set(e[12] + this.fwd.x * 7, e[13] + 2.5, e[14] + this.fwd.z * 7);
    }
    const W = this.wind;
    const F = this.fields;
    const adv = (f: Field | undefined, vx: number, vy: number, vz: number) => {
      if (!f || !f.mesh.visible) return;
      f.vel.set(vx, vy, vz);
      f.off.x += vx * dt;
      f.off.y += vy * dt;
      f.off.z += vz * dt;
    };
    adv(F.rain, W.x * 0.9, -19, W.z * 0.9);
    adv(F.snow, W.x * 0.8, -1.5, W.z * 0.8);
    adv(F.dust, W.x * 1.1 + 0.25, 0.08, W.z * 1.1 + 0.1);
    adv(F.leaves, W.x * 0.9 + 0.4, -0.9, W.z * 0.9 + 0.2);
    adv(F.embers, W.x * 0.6, 1.7, W.z * 0.6);
  }

  /** apaga tudo que está no ar (troca de fase/cenário) */
  clear(): void {
    this.data.fill(0);
    this.head = 0;
    this.used = 0;
    this.wrapped = false;
    this.buf.clearUpdateRanges();
    this.buf.needsUpdate = true;
    this.dirty0 = this.dirty1 = -1;
    this.geo.instanceCount = 0;
  }

  dispose(): void {
    this.object.parent?.remove(this.object);
    this.weatherObject.parent?.remove(this.weatherObject);
    this.geo.dispose();
    this.mat.dispose();
    for (const f of Object.values(this.fields)) {
      f?.geo.dispose();
      f?.mat.dispose();
    }
    this.fields = {};
    this.emitters.length = 0;
  }
}
/** libera o atlas compartilhado (fim do app/troca de contexto) */
const _wash = { t: 0 };
/**
 * Vento de hélice no chão: poeira (e folhas) correndo para fora em disco; cresce conforme desce.
 * `height` = altura do rotor sobre o chão (some acima de ~12 m), `power` 0..1. Chame todo quadro; devolve a
 * força 0..1 (para deitar o capim e balançar a câmera). Na água use `water.rotorWash`.
 */
export function rotorWashLand(fx: GpuParticles, x: number, y: number, z: number, height: number, power: number, dt: number, o: { color?: THREE.ColorRepresentation; leaves?: boolean } = {}): number {
  const k = Math.max(0, 1 - height / 12) * power;
  if (k <= 0.02) return 0;
  _wash.t += dt * (6 + 14 * k);
  while (_wash.t >= 1) {
    _wash.t -= 1;
    const a = Math.random() * Math.PI * 2;
    const r = 1.2 + height * 0.35 + Math.random() * 2.5;
    const p = { x: x + Math.cos(a) * r, y: y + 0.12, z: z + Math.sin(a) * r };
    const out = { x: Math.cos(a), y: 0.12, z: Math.sin(a) };
    fx.burst('dust', p, { count: 2, size: 1.2 + k, speed: 2.5 + 5 * k, dir: out, dirK: 0.9, life: 0.8, color: o.color });
    if (o.leaves && Math.random() < 0.3) fx.burst('leaves', p, { count: 2, speed: 2 + 4 * k, dir: out, dirK: 0.7 });
  }
  return k;
}
export function disposeParticleAtlas(): void {
  atlasTex?.dispose();
  atlasTex = null;
}
