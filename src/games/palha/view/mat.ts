/* ============================================================
 *  PALHEIRO MALUCO — luz e materiais.
 *
 *  O sol entra pelas frestas SEM mapa de sombra: cada pixel solta uma reta até o sol e vê se ela sai pela porta,
 *  por uma telha de vidro ou por uma fresta entre as tábuas (palSun). O mesmo cálculo acende a poeira no ar.
 *  Também mora aqui o pontilhado da troca de nível de detalhe (aFade, ver pool.ts).
 * ============================================================ */
import * as THREE from 'three';
import { solidMat } from '../../garimpo/models/mats';

/** telhado: y = RIDGE − SLOPE·|z| (cumeeira ao longo de x) */
export const RIDGE = 8.2;
export const SLOPE = 0.4;
export const EAVE = 4.6;
/** vão da porta grande (parede sul): meia largura e altura */
export const DOOR = { hw: 2.5, h: 4.1 };
/** telhas de vidro: [x, z, meia largura, meia profundidade] em planta */
export const SKY: [number, number, number, number][] = [
  [-2.6, 2.6, 0.85, 0.75],
  [-0.4, 3.2, 0.6, 0.55],
  [7.4, 6.6, 0.75, 0.6],
  [4.4, 1.7, 0.5, 0.6],
];
export const SUN = new THREE.Vector3(0.26, 0.78, 0.57).normalize();

export const U = {
  uSunD: { value: SUN },
  uTime: { value: 0 },
  uCam: { value: new THREE.Vector3() },
};

const f = (v: number) => v.toFixed(4);
/** 0..1: quanto sol chega em p (metros do mundo) */
export const SUN_GLSL = /* glsl */ `
uniform vec3 uSunD;
float pHash(float n) { return fract(sin(n * 127.1 + 3.7) * 43758.5453); }
float pBox(vec2 p, vec2 c, vec2 h, float b) { vec2 d = abs(p - c) - h; return smoothstep(b, -b, d.x) * smoothstep(b, -b, d.y); }
float pSlit(float x, float b, float sd) {
  float i = floor(x / 0.44 + 0.5);
  float g = pHash(i + sd);
  float hw = 0.036 * max(0.0, g - 0.42) * 1.7;
  return smoothstep(hw + b, hw - b, abs(x - i * 0.44)) * min(1.0, hw * 1.5 / b);
}
float palSun(vec3 p) {
  if (p.z > 9.08 || abs(p.x) > 12.1) return 1.0;
  float t = (9.0 - p.z) / uSunD.z;
  vec3 q = p + uSunD * t;
  if (q.y < ${f(EAVE)}) {
    float b = 0.012 + 0.0045 * t;
    float m = pBox(q.xy, vec2(0.0, ${f(DOOR.h / 2)}), vec2(${f(DOOR.hw)}, ${f(DOOR.h / 2)}), b * 2.0);
    float beam = 1.0 - pBox(q.xy, vec2(0.0, 2.3), vec2(30.0, 0.11), b);
    return max(m, pSlit(q.x, b, 9.0) * beam);
  }
  t = (${f(RIDGE)} - ${f(SLOPE)} * p.z - p.y) / (uSunD.y + ${f(SLOPE)} * uSunD.z);
  q = p + uSunD * t;
  if (q.z < 0.0) {
    t = (${f(RIDGE)} + ${f(SLOPE)} * p.z - p.y) / (uSunD.y - ${f(SLOPE)} * uSunD.z);
    q = p + uSunD * t;
  }
  float b = 0.016 + 0.005 * max(0.0, t);
  float m = pSlit(q.x, b, q.z < 0.0 ? 40.0 : 70.0) * (0.35 + 0.65 * smoothstep(0.2, 0.7, pHash(floor(q.x / 0.44 + 0.5) * 3.1 + floor(q.z / 2.3) * 7.7)));
  ${SKY.map((s) => `m = max(m, pBox(q.xz, vec2(${f(s[0])}, ${f(s[1])}), vec2(${f(s[2])}, ${f(s[3])}), b * 1.6));`).join('\n  ')}
  return m;
}
`;
/** pontilhado: 0 = inteiro · f>0 aparece até f · f<0 some até |f| (os dois níveis se completam) */
const DITHER_V = '\nattribute float aFade;\nvarying float vFade;\nvarying vec3 vPW;\n';
const DITHER_F = '\nvarying float vFade;\nvarying vec3 vPW;\nfloat pIgn(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }\n';

const LFB = () =>
  THREE.ShaderChunk.lights_fragment_begin.replace(
    'getDirectionalLightInfo( directionalLight, directLight );',
    'getDirectionalLightInfo( directionalLight, directLight );\n#if UNROLLED_LOOP_INDEX == 0\ndirectLight.color *= pSunM;\n#endif',
  );

type Sh = Parameters<THREE.Material['onBeforeCompile']>[0];
/** põe o sol das frestas e o pontilhado em qualquer material iluminado do three */
export function patchSun(sh: Sh, worldFrom = ''): void {
  sh.uniforms.uSunD = U.uSunD;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>' + DITHER_V)
    .replace(
      '#include <project_vertex>',
      worldFrom ||
        `#include <project_vertex>
{
  vec4 pw = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  pw = instanceMatrix * pw;
  vFade = aFade;
#else
  vFade = 0.0;
#endif
  vPW = (modelMatrix * pw).xyz;
}`,
    );
  // o laço de luzes do three troca a variável i pelo número: a 0 é o sol
  const lf = LFB().replace('#if UNROLLED_LOOP_INDEX == 0\ndirectLight.color *= pSunM;\n#endif', 'directLight.color *= ( UNROLLED_LOOP_INDEX == 0 ) ? pSunM : 1.0;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>' + DITHER_F + SUN_GLSL)
    .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vFade != 0.0) { float ig = pIgn(gl_FragCoord.xy); if (vFade > 0.0 ? ig > vFade : ig < -vFade) discard; }')
    .replace('#include <lights_fragment_begin>', 'float pSunM = palSun(vPW);\n' + lf);
}
/** cópia de um material com o sol do celeiro */
export function sunny<T extends THREE.Material>(base: T, key: string, more?: (sh: Sh) => void): T {
  const m = base.clone() as T;
  const old = base.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    old.call(base, sh, r);
    patchSun(sh);
    more?.(sh);
  };
  m.customProgramCacheKey = () => 'palha-' + key;
  return m;
}
let solids = new Map<THREE.Material, THREE.Material>();
/** material das máquinas/objetos (o mesmo do Garimpo: pintura, aço, borracha, barro), com o sol do celeiro */
export function palSolid(): THREE.Material {
  return sunOf(solidMat());
}
export function sunOf(m: THREE.Material): THREE.Material {
  let v = solids.get(m);
  if (!v) solids.set(m, (v = sunny(m, 'solid' + m.type)));
  return v;
}
/** troca o material de uma peça pronta (Mb/part) pelo do celeiro */
export function relight<T extends THREE.Object3D>(o: T): T {
  o.traverse((q) => {
    const m = q as THREE.Mesh;
    if (m.isMesh && m.material && !Array.isArray(m.material) && !m.material.transparent) m.material = sunOf(m.material);
  });
  return o;
}
export function disposeMats(): void {
  for (const m of solids.values()) m.dispose();
  solids = new Map();
}

/** mancha de sombra macia no chão (contato), sem mapa de sombra */
let blobT: THREE.CanvasTexture | null = null;
export function blobMat(): THREE.MeshBasicMaterial {
  if (!blobT) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!;
    const g = x.createRadialGradient(32, 32, 4, 32, 32, 32);
    g.addColorStop(0, 'rgba(0,0,0,.62)');
    g.addColorStop(0.55, 'rgba(0,0,0,.34)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    blobT = new THREE.CanvasTexture(c);
  }
  return new THREE.MeshBasicMaterial({ map: blobT, color: 0x1a0f06, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}
