/* ============================================================
 *  MODELAGEM — MATERIAIS das máquinas e construções (único lugar que cria material).
 *
 *  Um material "sólido" serve pintura, aço, cromado, borracha, plástico, madeira e terra: o que muda
 *  vai em atributos por vértice — cor (RGB) + brilho próprio (A) e aM = (rugosidade, metal, desgaste,
 *  barro). Assim cada peça rígida inteira é UMA chamada de desenho.
 *   - desgaste: lasca a tinta (aparece o aço) seguindo um ruído, mais forte nas quinas;
 *   - barro: sobe da parte de baixo com borda irregular, tira o brilho;
 *   - terra (rugosidade 1): relevo granulado.
 *  Níveis Médio/Alto: MeshStandard + reflexo de um céu equiretangular (PMREM automático do three).
 *  Mínimo/Baixo: MeshPhong com o mesmo desenho de barro/desgaste e reflexo de céu por conta (sem textura
 *  de ambiente). A força do reflexo segue a luz hemisférica da cena: de noite nada fica aceso.
 *  Para trocar pelo src/3d/gfx basta trocar as fábricas deste arquivo.
 * ============================================================ */
import * as THREE from 'three';
import { lod } from './level';

/** [rugosidade, metal, desgaste, barro] */
export type Surf = readonly [number, number, number, number];
export const S = {
  paint: [0.29, 0, 0.05, 0],
  paintMatte: [0.55, 0, 0.12, 0],
  steel: [0.42, 0.85, 0.1, 0],
  iron: [0.62, 0.55, 0.22, 0],
  worn: [0.34, 0.9, 0, 0],
  chrome: [0.12, 1, 0, 0],
  rubber: [0.86, 0, 0, 0],
  plastic: [0.58, 0, 0, 0],
  leather: [0.7, 0, 0, 0],
  wood: [0.8, 0, 0.1, 0],
  concrete: [0.94, 0, 0, 0],
  soil: [1, 0, 0, 0],
  /** faixa refletiva: devolve o farol para quem ilumina (road/retro.ts) */
  refl: [0.02, 0, 0, 0],
} satisfies Record<string, Surf>;

/** ruídos repetíveis: R manchas · G lascas finas · B grão · A riscos verticais */
let detT: THREE.DataTexture | null = null;
function detail(): THREE.DataTexture {
  if (detT) return detT;
  const n = 256;
  const lat = (per: number, seed: number) => {
    const g = new Float32Array(per * per);
    let s = seed;
    for (let i = 0; i < g.length; i++) g[i] = (s = (s * 16807) % 2147483647) / 2147483647;
    return (u: number, v: number) => {
      const x = u * per;
      const y = v * per;
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      let fx = x - xi;
      let fy = y - yi;
      fx = fx * fx * (3 - 2 * fx);
      fy = fy * fy * (3 - 2 * fy);
      const x0 = xi % per;
      const x1 = (xi + 1) % per;
      const y0 = (yi % per) * per;
      const y1 = ((yi + 1) % per) * per;
      const a = g[y0 + x0] + (g[y0 + x1] - g[y0 + x0]) * fx;
      const b = g[y1 + x0] + (g[y1 + x1] - g[y1 + x0]) * fx;
      return a + (b - a) * fy;
    };
  };
  const o = [lat(5, 11), lat(11, 23), lat(23, 37), lat(47, 53), lat(97, 71), lat(128, 97)];
  const st = lat(128, 131);
  const d = new Uint8Array(n * n * 4);
  const u8 = (v: number) => Math.max(0, Math.min(255, v * 255));
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const v = y / n;
      const blot = o[0](u, v) * 0.42 + o[1](u, v) * 0.28 + o[2](u, v) * 0.18 + o[3](u, v) * 0.12;
      const chip = o[2](u, v) * 0.4 + o[3](u, v) * 0.34 + o[4](u, v) * 0.26;
      const i = (y * n + x) * 4;
      d[i] = u8((blot - 0.5) * 1.7 + 0.5);
      d[i + 1] = u8((chip - 0.5) * 1.9 + 0.5);
      d[i + 2] = u8(o[5](u, v) * 0.6 + o[4](u, v) * 0.4);
      d[i + 3] = u8(st(u, v * 0.047) * 0.7 + o[4](u, v) * 0.3);
    }
  detT = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  detT.wrapS = detT.wrapT = THREE.RepeatWrapping;
  detT.magFilter = THREE.LinearFilter;
  detT.minFilter = THREE.LinearMipmapLinearFilter;
  detT.generateMipmaps = true;
  detT.anisotropy = 2;
  detT.needsUpdate = true;
  return detT;
}

/** céu, nuvens, mata no horizonte e chão de terra: o que o cromo, o vidro e a pintura refletem */
let envT: THREE.CanvasTexture | null = null;
export function skyEnv(): THREE.Texture {
  if (envT) return envT;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const x = c.getContext('2d')!;
  let g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#5f9bd8');
  g.addColorStop(0.6, '#a9d0ee');
  g.addColorStop(1, '#f2f3ea');
  x.fillStyle = g;
  x.fillRect(0, 0, 512, 128);
  g = x.createLinearGradient(0, 128, 0, 256);
  g.addColorStop(0, '#8b7a58');
  g.addColorStop(0.35, '#6b553c');
  g.addColorStop(1, '#43352a');
  x.fillStyle = g;
  x.fillRect(0, 128, 512, 128);
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) {
    const cx = rnd() * 512;
    const cy = 28 + rnd() * 70;
    const w = 26 + rnd() * 50;
    for (let q = 0; q < 6; q++) {
      const px = cx + (rnd() - 0.5) * w;
      const py = cy + (rnd() - 0.5) * 8;
      const r = 6 + rnd() * 13;
      for (const o of [-512, 0, 512]) {
        const h = x.createRadialGradient(px + o, py, 0, px + o, py, r);
        h.addColorStop(0, 'rgba(255,255,255,.55)');
        h.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = h;
        x.fillRect(px + o - r, py - r, r * 2, r * 2);
      }
    }
  }
  // linha da mata
  for (let i = 0; i < 170; i++) {
    const h = 2 + rnd() * 6;
    const px = (i / 170) * 512;
    x.fillStyle = rnd() < 0.5 ? '#6d7a5e' : '#58664c';
    x.beginPath();
    x.ellipse(px, 129, 4 + rnd() * 4, h, 0, 0, Math.PI * 2);
    x.fill();
  }
  envT = new THREE.CanvasTexture(c);
  envT.colorSpace = THREE.SRGBColorSpace;
  envT.mapping = THREE.EquirectangularReflectionMapping;
  return envT;
}

const VERT_PARS = /* glsl */ `
attribute vec4 aM;
// sujeira do veículo inteiro (suja.ts): barro, poeira, até onde o barro sobe (m), 1 = roda, 2 = piche (quem trabalha com asfalto). Quem não tem o atributo lê 0
attribute vec4 aSujo;
varying vec3 vGS;
varying vec4 vGM;
varying vec3 vGP;
varying vec3 vGN;
`;
const FRAG_PARS = /* glsl */ `
varying vec3 vGS;
varying vec4 vGM;
varying vec3 vGP;
varying vec3 vGN;
uniform sampler2D uDet;
uniform vec3 uMud;
vec4 gbDet(float s) {
  vec3 a = abs(vGN);
  vec3 dx = dFdx(vGP) * s;
  vec3 dy = dFdy(vGP) * s;
  vec3 p = vGP * s;
  if (a.y >= a.x && a.y >= a.z) return textureGrad(uDet, p.xz, dx.xz, dy.xz);
  if (a.x >= a.z) return textureGrad(uDet, p.zy, dx.zy, dy.zy);
  return textureGrad(uDet, p.xy, dx.xy, dy.xy);
}
float gbR; float gbMe; float gbH; float gbGlow;
vec3 gbSky() {
#if NUM_HEMI_LIGHTS > 0
  return hemisphereLights[0].skyColor * 0.5;
#else
  return ambientLightColor * 0.35 + 0.02;
#endif
}
`;
/** cor/rugosidade/metal finais (roda logo depois da cor por vértice) */
const SURF = (low: boolean) => /* glsl */ `
#include <color_fragment>
{
  vec4 dA = gbDet(0.83);
  ${low ? 'vec4 dB = dA.grba;' : 'vec4 dB = gbDet(0.19);'}
  gbR = vGM.x; gbMe = vGM.y; gbGlow = vColor.a;
  float soil = step(0.985, vGM.x);
  vec3 col = vColor.rgb;
  // tom que varia de leve (nada de plástico liso) e aço escovado
  col *= mix(0.93 + 0.14 * dB.r, 0.78 + 0.44 * dA.a, gbMe * 0.5);
  col = mix(col, col * (0.42 + 0.75 * dA.r + 0.42 * dA.b), soil);
  // desgaste: tinta afina (mancha com transição), lasca miúda nas quinas e risco fino comprido
  float wn = mix(dA.g, dA.b, 0.5);
  float wd = vGM.z - (0.14 + 0.95 * wn);
  float big = smoothstep(0.35, 0.75, vGM.z);
  float w = smoothstep(mix(0.0, -0.24, big), mix(0.07, 0.2, big), wd);
  float sc = smoothstep(0.7, 0.86, ${low ? 'dA.a' : 'gbDet(2.1).a'}) * smoothstep(0.12, 0.5, vGM.z) * (1.0 - gbMe);
  vec3 bare = mix(vec3(0.17, 0.155, 0.14), vec3(0.4, 0.385, 0.36), max(gbMe, big));
  // borda da lasca: tinta mais escura e fosca antes de abrir
  float halo = smoothstep(-0.34, 0.0, wd) * (1.0 - w) * big;
  col *= 1.0 - 0.3 * halo;
  w = max(w * (0.86 + 0.14 * dA.a), sc * 0.62);
  col = mix(col, bare * (0.8 + 0.4 * dA.a), w * 0.92);
  gbR = mix(gbR + halo * 0.2, 0.46, w);
  gbMe = mix(gbMe, 0.6, w);
  // poeira de estrada: véu desigual, mais grosso embaixo
  float po = vGS.y * (0.3 + 0.75 * dB.r) * (0.7 + 0.5 * dA.b);
  float pic = step(1.5, vGS.z);
  vec3 lama = mix(uMud, vec3(0.021, 0.02, 0.019), pic);
  col = mix(col, mix(uMud * 1.12, vec3(0.2, 0.196, 0.19), pic), clamp(po, 0.0, 0.82));
  gbR = mix(gbR, 0.9, clamp(po * 1.5, 0.0, 1.0));
  gbMe *= 1.0 - clamp(po, 0.0, 1.0) * 0.8;
  // barro seco: borda irregular, tira o brilho
  float m = smoothstep(0.42, 0.78, vGM.w * 1.12 + (dB.r - 0.5) * 0.75 + (dA.r - 0.5) * 0.45) * min(1.0, vGM.w * 5.0);
  m = max(m, smoothstep(0.34, 0.66, vGS.x * 1.1 + (dB.r - 0.5) * 0.85 + (dA.r - 0.5) * 0.6) * min(1.0, vGS.x * 5.0));
  // piche: além da crosta de baixo, respingo preto miúdo por toda a peça, brilhando um pouco
  m = max(m, pic * smoothstep(0.66, 0.74, dA.b * 0.55 + dA.g * 0.5 + vGS.x * 0.12) * 0.9);
  col = mix(col, lama * (0.72 + 0.6 * dA.b), m * mix(0.88, 0.95, pic));
  gbR = mix(clamp(gbR + (dA.b - 0.5) * 0.16 * (1.0 - soil), 0.05, 1.0), mix(0.95, 0.42, pic), m);
  gbMe *= 1.0 - m;
  gbH = dA.r * 0.6 + dA.b * 0.5;
  gbH *= 0.012 * (soil + m * 0.35) + 0.0012 * gbMe;
  diffuseColor.rgb = col * (1.0 - gbGlow);
}
`;
const BUMP = /* glsl */ `
#include <normal_fragment_maps>
{
  vec3 sx = dFdx(-vViewPosition);
  vec3 sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal);
  vec3 r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  vec3 gr = sign(det) * (dFdx(gbH) * r1 + dFdy(gbH) * r2);
  normal = normalize(abs(det) * normal - gr);
}
`;
/** luz própria (faróis, lanternas): discreta de dia, forte de noite */
const GLOW = /* glsl */ `
#include <emissivemap_fragment>
totalEmissiveRadiance += vColor.rgb * gbGlow * mix(1.35, 0.8, clamp(gbSky().g, 0.0, 1.0));
`;
/** reflexo do ambiente na força do céu da cena; a luz difusa do ambiente já é a hemisférica do jogo */
const IBL = /* glsl */ `
#include <lights_fragment_maps>
#if defined( RE_IndirectSpecular )
  radiance *= gbSky();
  iblIrradiance *= 0.0;
#endif
`;

function patchVert(sh: { vertexShader: string }): void {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <begin_vertex>', '#include <begin_vertex>\nvGM = aM; vGP = position; vGN = normal; float deRoda = aSujo.w > 0.5 && aSujo.w < 1.5 ? 1.0 : 0.0; vGS = vec3(aSujo.x * mix(1.0 - smoothstep(aSujo.z * 0.35, aSujo.z, position.y), 0.8, deRoda), aSujo.y * mix(1.0 - 0.55 * smoothstep(0.8, 3.2, position.y), 1.0, deRoda), aSujo.w);');
}
const MUD = new THREE.Color(0x80604a);

let hi: THREE.MeshStandardMaterial | null = null;
let loM: THREE.MeshPhongMaterial | null = null;
/** material de tudo que é opaco */
export function solidMat(): THREE.Material {
  if (lod() === 0) {
    if (hi) return hi;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMap: skyEnv(), envMapIntensity: 1 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uDet = { value: detail() };
      sh.uniforms.uMud = { value: MUD };
      patchVert(sh);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + FRAG_PARS)
        .replace('#include <color_fragment>', SURF(false))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gbR;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gbMe;')
        .replace('#include <normal_fragment_maps>', BUMP)
        .replace('#include <emissivemap_fragment>', GLOW)
        .replace('#include <lights_fragment_maps>', IBL);
    };
    m.customProgramCacheKey = () => 'gb-solid-hi';
    return (hi = m);
  }
  if (loM) return loM;
  const m = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 40, specular: 0xffffff });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uDet = { value: detail() };
    sh.uniforms.uMud = { value: MUD };
    patchVert(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <lights_phong_pars_fragment>', '#include <lights_phong_pars_fragment>\n' + FRAG_PARS)
      .replace('#include <color_fragment>', SURF(true) + '\nvec3 gbAlb = diffuseColor.rgb; diffuseColor.rgb *= 1.0 - gbMe * 0.62;')
      .replace('#include <specularmap_fragment>', 'float specularStrength = (1.0 - gbR) * (1.0 - gbR) * 0.55;')
      .replace('#include <emissivemap_fragment>', GLOW)
      .replace('#include <envmap_fragment>', SKYREF('outgoingLight', '1.0 - gbR'));
  };
  m.customProgramCacheKey = () => 'gb-solid-lo';
  return (loM = m);
}
/** reflexo de céu sem textura (níveis baixos): chão → horizonte claro → céu azul */
function SKYREF(out: string, gloss: string): string {
  return /* glsl */ `
{
  vec3 vd = normalize(vViewPosition);
  vec3 rf = inverseTransformDirection(reflect(-vd, normal), viewMatrix);
  float g = ${gloss};
  vec3 sk = mix(vec3(0.16, 0.12, 0.08), vec3(0.86, 0.9, 0.88), smoothstep(-0.12 - 0.5 * (1.0 - g), 0.08 + 0.5 * (1.0 - g), rf.y));
  sk = mix(sk, vec3(0.24, 0.45, 0.75), smoothstep(0.1, 0.95, rf.y) * 0.85);
  float fr = pow(1.0 - clamp(dot(vd, normal), 0.0, 1.0), 4.0);
  ${out} += sk * gbSky() * (gbAlb * gbMe * 0.9 + (0.03 + 0.4 * fr) * g * (1.0 - gbMe) * (1.0 - gbGlow));
}
`;
}

let glassHi: THREE.MeshStandardMaterial | null = null;
let glassLo: THREE.MeshPhongMaterial | null = null;
/** vidro: dá para ver o interior; reflete o céu mais forte de lado */
export function glassMat(): THREE.Material {
  if (lod() === 0) {
    if (glassHi) return glassHi;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.04, metalness: 0, envMap: skyEnv(), transparent: true, opacity: 1, depthWrite: false });
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\nvec3 gbSky(){\n#if NUM_HEMI_LIGHTS > 0\nreturn hemisphereLights[0].skyColor * 0.5;\n#else\nreturn vec3(0.2);\n#endif\n}')
        .replace('#include <lights_fragment_maps>', IBL)
        .replace('#include <opaque_fragment>', 'float gfr = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0);\noutgoingLight += radiance * (0.05 + 0.5 * gfr);\ndiffuseColor.a = clamp(vColor.a + 0.55 * gfr, 0.0, 0.92);\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'gb-glass-hi';
    return (glassHi = m);
  }
  if (glassLo) return glassLo;
  const m = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 120, specular: 0x999999, transparent: true, depthWrite: false });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <lights_phong_pars_fragment>', '#include <lights_phong_pars_fragment>\nvec3 gbSky(){\n#if NUM_HEMI_LIGHTS > 0\nreturn hemisphereLights[0].skyColor * 0.5;\n#else\nreturn vec3(0.2);\n#endif\n}')
      .replace('#include <envmap_fragment>', '{ float gbMe = 0.0; float gbGlow = 0.0; vec3 gbAlb = vec3(0.0);' + SKYREF('outgoingLight', '1.0') + '}\ndiffuseColor.a = clamp(vColor.a + 0.5 * pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0), 0.0, 0.92);');
  };
  m.customProgramCacheKey = () => 'gb-glass-lo';
  return (glassLo = m);
}
