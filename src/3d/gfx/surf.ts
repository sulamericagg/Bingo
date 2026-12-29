/* ============================================================
 *  GFX · surf — praia vista da estrada (Copacabana): onda que quebra, espuma que sobe na areia e recua,
 *  faixa de areia molhada que acompanha, mar raso turquesa e, se pedir, o calçadão de pedra portuguesa em onda.
 *
 *  Uma malha só, uma chamada de desenho, opaca. Tudo é medido NA PRAIA: `c` = metros para o lado do mar a partir
 *  da linha d'água média (negativo = areia), `a` = metros ao longo da orla. Nada preso no mundo: a origem pode andar.
 *
 *    const surf = createSurf(q, env.sky, { line: [[x, z], ...], y: nivelDoMar, seaPoint: [x, z] });
 *    scene.add(surf.mesh);
 *    surf.update(dt);                       // por quadro
 *    surf.waterline(a)                      // c da beira d'água agora (para som, respingo, pegada)
 *
 *  Trechos vizinhos emendam sozinhos se `a0` do segundo for o comprimento do primeiro.
 *  Custo: 1 desenho; triângulos ≈ (comprimento / 5 m) × ~90 colunas × 2 (metade disso no Mínimo); sem textura.
 * ============================================================ */
import * as THREE from 'three';
import type { GfxQ } from './quality';
import { SKY_LUT_GLSL, type Sky } from './sky';

export interface SurfOptions {
  /** linha d'água média, pontos [x, z] em ordem ao longo da orla */
  line: [number, number][];
  /** nível do mar (y) */
  y: number;
  /** um ponto qualquer dentro do mar (diz para que lado ele fica) */
  seaPoint: [number, number];
  /** distância ao longo da orla do primeiro ponto (m), para emendar trechos */
  a0?: number;
  /** largura de mar desenhada (m, padrão 160) e de areia (m, padrão 40) */
  sea?: number;
  beach?: number;
  /** largura do calçadão de pedra portuguesa atrás da areia (m, padrão 0 = sem) */
  promenade?: number;
  /** subida da areia (m por m, padrão 0,03) */
  slope?: number;
  /** altura da onda na arrebentação (m, padrão 0,7), período (s, padrão 7) e até onde a espuma sobe na areia (m, padrão 6) */
  height?: number;
  period?: number;
  runup?: number;
  /** cor da areia seca e da água funda */
  sand?: THREE.ColorRepresentation;
  deep?: THREE.ColorRepresentation;
}
export interface Surf {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.Material;
  update(dt: number): void;
  /** `c` aproximado da beira d'água neste instante no ponto `a` da orla (negativo = subiu na areia) */
  waterline(a: number): number;
  dispose(): void;
}

const LAMBDA = 19; // comprimento da onda no raso (m)
const CB = 15; // onde arrebenta (m da beira)

const hash = (x: number, y: number): number => {
  let a = (x * 0.1031) % 1;
  let b = (y * 0.1031) % 1;
  let c = a;
  if (a < 0) a += 1;
  if (b < 0) b += 1;
  if (c < 0) c += 1;
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d;
  b += d;
  c += d;
  return (((a + b) * c) % 1 + 1) % 1;
};
const noise = (x: number, y: number): number => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let fx = x - ix;
  let fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
};

export function createSurf(q: GfxQ, sky: Sky | null, o: SurfOptions): Surf {
  const sea = o.sea ?? 160;
  const beach = o.beach ?? 40;
  const prom = o.promenade ?? 0;
  const slope = o.slope ?? 0.03;
  const H = o.height ?? 0.7;
  const T = o.period ?? 7;
  const RUN = o.runup ?? 6;
  const K = (Math.PI * 2) / LAMBDA;
  const W = (Math.PI * 2) / T;
  const cSand = new THREE.Color(o.sand ?? '#e3d2a8');
  const cDeep = new THREE.Color(o.deep ?? '#0d4f73');
  const f = (v: number): string => (Number.isInteger(v) ? v.toFixed(1) : String(+v.toFixed(6)));
  const v3 = (c: THREE.Color): string => `vec3(${f(c.r)}, ${f(c.g)}, ${f(c.b)})`;

  /* ---- malha: fileiras ao longo da orla, colunas finas onde a onda e a espuma acontecem ---- */
  const lo = q.tier === 0;
  const pts: [number, number][] = [];
  const stepA = lo ? 8 : 5;
  for (let i = 0; i < o.line.length - 1; i++) {
    const [x0, z0] = o.line[i];
    const [x1, z1] = o.line[i + 1];
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / stepA));
    for (let k = 0; k < n; k++) pts.push([x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n]);
  }
  pts.push(o.line[o.line.length - 1]);
  const cols: { c: number; y: number }[] = [];
  const yProm = beach * slope + 0.18;
  if (prom > 0) {
    cols.push({ c: -beach - prom, y: yProm }, { c: -beach - prom / 2, y: yProm }, { c: -beach, y: yProm });
  }
  const push = (c: number): void => {
    cols.push({ c, y: c < 0 ? -c * slope : 0 });
  };
  for (let c = -beach; c < -RUN * 1.6; c += lo ? 8 : 4) push(c);
  for (let c = -RUN * 1.6; c < 2; c += lo ? 1.2 : 0.6) push(c);
  for (let c = 2; c < CB + 22; c += lo ? 2.2 : 1.1) push(c);
  for (let c = CB + 22; c < 70; c += lo ? 5 : 2.6) push(c);
  for (let c = 70; c < sea; c += 14) push(c);
  push(sea);
  const NC = cols.length;
  const NR = pts.length;
  const pos = new Float32Array(NC * NR * 3);
  const att = new Float32Array(NC * NR * 2);
  const idx: number[] = [];
  let a = o.a0 ?? 0;
  let sgn = 0;
  for (let r = 0; r < NR; r++) {
    const p = pts[r];
    const pa = pts[Math.max(0, r - 1)];
    const pb = pts[Math.min(NR - 1, r + 1)];
    let tx = pb[0] - pa[0];
    let tz = pb[1] - pa[1];
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    // normal para o mar
    let nx = tz;
    let nz = -tx;
    if (sgn === 0) sgn = nx * (o.seaPoint[0] - p[0]) + nz * (o.seaPoint[1] - p[1]) >= 0 ? 1 : -1;
    nx *= sgn;
    nz *= sgn;
    if (r > 0) a += Math.hypot(p[0] - pts[r - 1][0], p[1] - pts[r - 1][1]);
    for (let k = 0; k < NC; k++) {
      const i = r * NC + k;
      pos[i * 3] = p[0] + nx * cols[k].c;
      pos[i * 3 + 1] = o.y + cols[k].y;
      pos[i * 3 + 2] = p[1] + nz * cols[k].c;
      att[i * 2] = cols[k].c;
      att[i * 2 + 1] = a;
      if (r < NR - 1 && k < NC - 1) {
        if (sgn < 0) idx.push(i, i + 1, i + NC, i + 1, i + NC + 1, i + NC);
        else idx.push(i, i + NC, i + 1, i + 1, i + NC, i + NC + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSurf', new THREE.BufferAttribute(att, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  /* ---- a onda: mesma conta no vértice e no fragmento ---- */
  const WAVE = /* glsl */ `
uniform float uSfT;
float sfH(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float sfN(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sfH(i), sfH(i + vec2(1.0, 0.0)), f.x), mix(sfH(i + vec2(0.0, 1.0)), sfH(i + vec2(1.0, 1.0)), f.x), f.y); }
// fase: a crista anda para a areia; ao longo da orla ela chega um pouco torta
float sfPh(float c, float a){ return ${f(K)} * c + ${f(W)} * uSfT + 0.9 * sin(a * 0.031) + 0.5 * sin(a * 0.083 + 1.7); }
// x = altura (m), y = crista 0..1 (afiada), z = quanto já está na zona de arrebentação
vec3 sfWave(float c, float a){
  float x = max(c, 0.0);
  float brk = 1.0 - smoothstep(${f(CB)}, ${f(CB + 16)}, x);
  float th = sfPh(c, a);
  th += 0.55 * brk * cos(th);
  float s = 0.5 + 0.5 * sin(th);
  float amp = ${f(H)} * smoothstep(0.5, ${f(CB)}, x) * (0.28 + 0.72 * exp(-pow((x - ${f(CB)}) / 20.0, 2.0)));
  amp *= 0.75 + 0.5 * sfN(vec2(a * 0.045, floor((th - 1.5708) / 6.2832) * 3.1));
  return vec3(amp * (pow(s, 2.6) - 0.22), pow(s, 7.0), brk);
}
`;
  const std = q.pbr;
  const mat: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial = std ? new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 }) : new THREE.MeshLambertMaterial({ color: 0xffffff });
  const uT = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSfT = uT;
    if (sky) {
      for (const n of ['uLut', 'uSunAz', 'uExposure', 'uNightZen', 'uNightHor', 'uNight'] as const) sh.uniforms[n] = sky.uniforms[n];
      sh.uniforms.uSfSun = sky.uniforms.uSunDir;
      sh.uniforms.uSfSunC = sky.uniforms.uSunGlow;
      sh.uniforms.uSfCloud = sky.uniforms.uNoise;
      sh.uniforms.uSfWind = sky.uniforms.uWindOff;
      sh.uniforms.uSfCover = sky.uniforms.uCover;
      sh.uniforms.uSfCLit = sky.uniforms.uCloudLit;
      sh.uniforms.uSfCShade = sky.uniforms.uCloudShade;
    }
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', `attribute vec2 aSurf; varying vec2 vSf; varying vec3 vSfW;\n${WAVE}\nvoid main() {`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  vSf = aSurf;
  if (aSurf.x > 0.0) transformed.y += sfWave(aSurf.x, aSurf.y).x;`,
      )
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vSfW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        'void main() {',
        `${sky ? SKY_LUT_GLSL + '\nuniform vec3 uSfSun; uniform vec3 uSfSunC; uniform sampler2D uSfCloud; uniform vec2 uSfWind; uniform float uSfCover; uniform vec3 uSfCLit; uniform vec3 uSfCShade;' : ''}
varying vec2 vSf; varying vec3 vSfW;
${WAVE}
vec3 sfBump(vec3 N, float h){
  vec3 p = -vViewPosition; vec3 dpx = dFdx(p); vec3 dpy = dFdy(p);
  float hx = dFdx(h); float hy = dFdy(h);
  vec3 r1 = cross(dpy, N); vec3 r2 = cross(N, dpx);
  float det = dot(dpx, r1);
  return normalize(abs(det) * N - sign(det) * (hx * r1 + hy * r2));
}
float gSfWater = 0.0; float gSfFoam = 0.0; float gSfSheen = 0.0; float gSfH = 0.0; float gSfWet = 0.0;
void main() {`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  {
    float c = vSf.x; float a = vSf.y;
    vec2 sp = vec2(a, c);
    float px = length(fwidth(sp));
    float fine = 1.0 - smoothstep(0.02, 0.07, px);
    vec3 col;
    ${
      prom > 0
        ? `if (c < ${f(-beach)}) {
      // calçadão de pedra portuguesa: faixas pretas e brancas em onda, pedrinhas de ~6 cm
      float cp = -c - ${f(beach)};
      float aa = clamp(px * 3.3, 0.02, 1.0);
      float blk = smoothstep(-aa, aa, sin((cp + 0.72 * sin(a * 1.31)) * ${f((Math.PI * 2) / 1.9)}));
      vec2 st = sp / 0.062; vec2 sf = abs(fract(st) - 0.5);
      float joint = smoothstep(0.38, 0.48, max(sf.x, sf.y)) * fine;
      float tone = 0.9 + 0.2 * sfH(floor(st)) * fine;
      col = mix(vec3(0.78, 0.76, 0.7), vec3(0.11, 0.11, 0.12), clamp(blk, 0.0, 1.0)) * tone * (1.0 - 0.3 * joint);
      gSfH = -joint * 0.004;
    } else `
        : ''
    }{
      // ---- areia ----
      float g1 = sfN(sp * 0.9); float g2 = sfN(sp * 5.0 + 3.0); float g3 = sfN(sp * 43.0);
      vec3 sand = ${v3(cSand)} * (0.9 + 0.1 * g1 + 0.07 * g2 * (1.0 - smoothstep(0.1, 0.3, px)) + 0.1 * (g3 - 0.5) * fine);
      float dimple = (g2 - 0.5) * 0.02 * smoothstep(-2.0, -8.0, c);
      // ---- espraiamento: a onda que chega em c = 0 sobe rápido e volta devagar; cada onda sobe até um ponto diferente ----
      float u0 = (sfPh(0.0, a) - 1.5708) / 6.2832;
      float tau = fract(u0); float id = floor(u0);
      float reach = ${f(RUN)} * (0.5 + 0.65 * sfN(vec2(a / 11.0, id * 7.31)));
      float reachP = ${f(RUN)} * (0.5 + 0.65 * sfN(vec2(a / 11.0, (id - 1.0) * 7.31)));
      float up = tau < 0.26 ? sin(tau / 0.26 * 1.5708) : pow(cos((tau - 0.26) / 0.74 * 1.5708), 1.25);
      // a lâmina da onda anterior ainda está descendo quando a nova chega
      float cw = -max(reach * up, 0.0);
      float lace = sfN(sp * vec2(0.55, 1.3) + vec2(0.0, uSfT * 0.3)) * 0.6 + sfN(sp * 2.9 - vec2(uSfT * 0.2, 0.0)) * 0.4;
      float e = c - cw - (lace - 0.5) * 0.7;
      float sheet = smoothstep(0.0, 0.12, e);
      // areia molhada: até onde esta onda (ou a anterior) chegou; brilha logo atrás da lâmina e vai perdendo o espelho
      float top = -max(reach * (tau < 0.26 ? up : 1.0), reachP * step(tau, 0.6));
      gSfWet = smoothstep(top - 0.9, top + 0.2, c + (lace - 0.5) * 0.8);
      float damp = smoothstep(${f(-RUN * 1.9)}, ${f(-RUN * 0.9)}, c) * 0.45;
      float wetK = max(gSfWet, damp);
      sand *= mix(vec3(1.0), vec3(0.56, 0.52, 0.47), wetK);
      gSfSheen = gSfWet * (1.0 - sheet) * exp(-max(cw - c, 0.0) / (1.2 + 3.0 * (1.0 - tau))) * (0.35 + 0.65 * smoothstep(0.26, 0.4, tau));
      // ---- mar ----
      vec3 wv = sfWave(c, a);
      float depth = max(c, 0.0) * 0.045 + sheet * 0.02;
      vec3 trans = exp(-depth * vec3(2.6, 0.62, 0.45));
      vec3 sea = mix(${v3(cDeep)}, sand * vec3(0.8, 0.98, 0.96), trans);
      // crista mais clara e esverdeada (a luz atravessa a onda fina)
      sea += vec3(0.02, 0.1, 0.09) * wv.y * wv.z * smoothstep(2.0, ${f(CB)}, c);
      float water = sheet * smoothstep(-0.1, 0.25, e);
      // ---- espuma ----
      // rolo branco na crista que quebra, rastro rendado atrás dela dentro da arrebentação
      float thq = sfPh(c, a); thq += 0.55 * wv.z * cos(thq);
      float behind = fract((thq - 1.5708) / 6.2832);
      float inSurf = (1.0 - smoothstep(${f(CB - 3)}, ${f(CB + 4)}, c)) * smoothstep(-0.5, 1.5, c);
      float roller = smoothstep(0.35, 0.8, wv.y) * (1.0 - smoothstep(${f(CB - 1)}, ${f(CB + 7)}, c)) * smoothstep(1.0, 5.0, c);
      float trail = exp(-behind * 3.2) * inSurf;
      float foam = max(roller, smoothstep(1.0 - trail * 0.95, 1.15 - trail * 0.75, lace + 0.12));
      // na areia: borda grossa de espuma na subida, renda fina que fica e some na descida
      float edge = (1.0 - smoothstep(0.05, 0.55 + 0.5 * lace, e)) * sheet * (tau < 0.3 ? 1.0 : max(0.0, 1.0 - (tau - 0.3) * 2.2));
      float film = smoothstep(0.62, 0.8, lace) * sheet * (1.0 - smoothstep(-0.5, 2.5, c)) * (1.0 - tau) * 0.8;
      foam = clamp(max(foam, max(edge, film)), 0.0, 1.0);
      col = mix(sand, sea, water);
      col = mix(col, vec3(0.96, 0.97, 0.97), foam);
      gSfFoam = foam;
      gSfWater = water * (1.0 - foam);
      // relevo: onda + marola miúda na água; covinhas na areia seca
      float rip = (sfN(sp * 1.9 + vec2(uSfT * 0.5, uSfT * 0.35)) + sfN(sp * 4.3 - vec2(uSfT * 0.4, 0.0)) * 0.5 - 0.75) * 0.035 * (1.0 - smoothstep(0.15, 0.6, px));
      gSfH = mix(dimple * (1.0 - wetK), (c > 0.0 ? wv.x : 0.0) + rip + foam * 0.03, water + foam * (1.0 - water));
    }
    diffuseColor.rgb = col;
  }`,
      )
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = sfBump(normal, gSfH);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(mix(roughnessFactor, 0.3, gSfWet), 0.09, gSfWater);')
      .replace(
        '#include <opaque_fragment>',
        `{
    vec3 sfNv = normalize(normal);
    vec3 sfV = normalize(vViewPosition);
    float sfFr = pow(1.0 - clamp(dot(sfV, sfNv), 0.0, 1.0), 5.0);
    vec3 sfNw = inverseTransformDirection(sfNv, viewMatrix);
    vec3 sfR = reflect(-normalize(cameraPosition - vSfW), normalize(mix(sfNw, vec3(0.0, 1.0, 0.0), 0.35 + 0.6 * gSfSheen)));
    sfR.y = abs(sfR.y);
    ${
      sky
        ? `vec3 sfRs = normalize(vec3(sfR.x, max(sfR.y, 0.03), sfR.z));
    vec3 sfSky = skyLut(sfRs);
    {
      float cy = sfRs.y;
      float cn = texture2D(uSfCloud, sfRs.xz / (cy + 0.07) * 0.085 + uSfWind).r;
      float cth = mix(0.78, 0.12, uSfCover);
      vec3 cc = mix(mix(uSfCShade, uSfCLit, 0.62), sfSky, exp(-cy * 7.0) * 0.8);
      sfSky = mix(sfSky, cc, smoothstep(cth, cth + 0.26, cn) * smoothstep(0.004, 0.09, cy));
    }
    float sfSd = max(dot(sfR, normalize(uSfSun)), 0.0);
    sfSky += uSfSunC * (pow(sfSd, 260.0) * 1.6 + pow(sfSd, 24.0) * 0.12) * (gSfWater + gSfSheen);`
        : 'vec3 sfSky = ambientLightColor * 1.4 + vec3(0.02);'
    }
    float sfK = gSfWater * (0.03 + 0.97 * sfFr) + gSfSheen * (1.0 - gSfWater) * (0.1 + 0.75 * pow(sfFr, 0.6));
    outgoingLight = mix(outgoingLight, sfSky, clamp(sfK, 0.0, 0.95));
  }
#include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => 'surf|' + JSON.stringify([sea, beach, prom, slope, H, T, RUN, cSand.getHex(), cDeep.getHex(), !!sky, std]);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.frustumCulled = true;
  geo.computeBoundingSphere();
  if (geo.boundingSphere) geo.boundingSphere.radius += H + 1;

  const ph0 = (a: number): number => W * uT.value + 0.9 * Math.sin(a * 0.031) + 0.5 * Math.sin(a * 0.083 + 1.7);
  return {
    mesh,
    material: mat,
    update: (dt) => {
      uT.value += dt;
    },
    waterline: (a) => {
      const u0 = (ph0(a) - Math.PI / 2) / (Math.PI * 2);
      const id = Math.floor(u0);
      const tau = u0 - id;
      const reach = RUN * (0.5 + 0.65 * noise(a / 11, id * 7.31));
      const up = tau < 0.26 ? Math.sin((tau / 0.26) * Math.PI * 0.5) : Math.pow(Math.cos(((tau - 0.26) / 0.74) * Math.PI * 0.5), 1.25);
      return -reach * up;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
