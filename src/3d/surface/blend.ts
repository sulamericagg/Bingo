/* ============================================================
 *  SURFACE — mistura de duas camadas no material (MeshStandard/Lambert), pela máscara ou por um
 *  atributo do vértice (terreno). A troca é "por altura": o grão da textura decide quem aparece
 *  primeiro, então a borda fica recortada como tinta e reboco de verdade, e não uma faixa borrada.
 * ============================================================ */
import * as THREE from 'three';
import type { Ch, SurfaceMask } from './mask';

export interface Layer {
  map: THREE.Texture;
  /** quantas vezes repete em relação ao UV do material (UV em metros: 1 / metros por repetição) */
  repeat: number;
  normal?: THREE.Texture | null;
  color?: THREE.ColorRepresentation;
  rough?: number;
  /** quanto a camada tapa a de baixo (1 = tudo; poeira e pó ficam em ~0,7) */
  cover?: number;
}
export interface BlendOpts {
  mask: SurfaceMask;
  /** canal que mostra a camada de cima (sujeira, neve, lama…) */
  ch: Ch;
  over: Layer;
  /** largura da transição (0,05 seco … 0,5 bem suave) */
  soft?: number;
  /** quanto o grão recorta a borda (0..1) */
  grain?: number;
  /** canal de molhado: escurece e dá brilho */
  wet?: Ch;
  /** canal de "cor antiga": onde vale 1 mostra `oldColor` no lugar da cor do material (pintura nova em onda) */
  old?: Ch;
  oldColor?: THREE.ColorRepresentation;
  /** canal de mancha colorida por cima de tudo (poça) */
  stain?: Ch;
  stainColor?: THREE.ColorRepresentation;
  /** buracos da camada de cima (reboco caído) só somem com a reforma: seguem o canal `old` */
  keepHoles?: boolean;
}
/** trechos de GLSL para quem monta o próprio shader (terreno, água) */
export const SURFACE_GLSL = /* glsl */ `
float sfHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sfNoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(sfHash(i), sfHash(i + vec2(1., 0.)), f.x), mix(sfHash(i + vec2(0., 1.)), sfHash(i + vec2(1., 1.)), f.x), f.y); }
/* peso da camada b: w = quanto se quer (0..1), ha/hb = altura de cada textura naquele ponto */
float sfHeight(float w, float ha, float hb, float soft){
  float a = (1. - w) + ha * .5; float b = w + hb * .5; float m = max(a, b) - soft;
  float ka = max(a - m, 0.); float kb = max(b - m, 0.); return w <= 0. ? 0. : w >= 1. ? 1. : kb / max(ka + kb, 1e-4); }
`;
export interface BlendHandle {
  /** cor nova do material + cor antiga guardada (use com `mask.settle(old, 0, …)`) */
  recolor(to: THREE.ColorRepresentation): void;
  oldColor: THREE.Color;
  /** 1 = buracos do reboco aparecem onde a cor é antiga; 0 = parede já consertada */
  holes(k: number): void;
  /** troca a máscara (ambiente refeito) sem recompilar o shader */
  setMask(m: SurfaceMask): void;
}
/** mistura uma segunda camada num material já pronto. As malhas precisam de `mask.bind(mesh)`. */
export function layerBlend(mat: THREE.MeshStandardMaterial, o: BlendOpts): BlendHandle {
  const old = new THREE.Color(o.oldColor ?? mat.color);
  const u: Record<string, THREE.IUniform> = {
    sfMask: { value: o.mask.tex },
    sfMap: { value: o.over.map },
    sfRep: { value: o.over.repeat },
    sfCol: { value: new THREE.Color(o.over.color ?? '#ffffff') },
    sfOld: { value: old },
    sfStain: { value: new THREE.Color(o.stainColor ?? '#ff8fc0') },
    sfHole: { value: 1 },
    sfCov: { value: o.over.cover ?? 1 },
    sfP: { value: new THREE.Vector3(o.soft ?? 0.22, o.grain ?? 0.55, o.over.rough ?? 0.95) },
  };
  const nrm = !!(mat.normalMap && o.over.normal);
  if (nrm) u.sfNor = { value: o.over.normal };
  const C = 'rgba';
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aMask; varying vec2 vMask; varying vec2 vSfUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMask = aMask; vSfUv = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D sfMask, sfMap; uniform float sfRep, sfCov, sfHole; uniform vec3 sfCol, sfOld, sfStain, sfP;
${nrm ? 'uniform sampler2D sfNor;' : ''}
varying vec2 vMask; varying vec2 vSfUv;
${SURFACE_GLSL}
float sfK = 0.; float sfW = 0.; float sfS = 0.;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{
  vec4 mk = vMask.x < 0. ? vec4(0.) : texture2D(sfMask, vMask);
  vec3 ov = texture2D(sfMap, vSfUv * sfRep).rgb;
  float gr = sfNoise(vSfUv * 23.) * .6 + sfNoise(vSfUv * 61.) * .4;
  float w = mk.${C[o.ch]};
  ${o.old !== undefined ? `float od = mk.${C[o.old]}; od = smoothstep(.5 - .22, .5 + .22, od + (gr - .5) * .4);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb / max(diffuse, vec3(.02)) * sfOld, od);` : 'float od = 0.;'}
  sfK = sfHeight(w, gr * sfP.y, (1. - dot(ov, vec3(.333))) * sfP.y * 1.6, sfP.x + .08) * sfCov;
  ${o.keepHoles ? 'vec3 lo = texture2D(sfMap, vSfUv * sfRep, 3.5).rgb; float ho = smoothstep(.13, .2, lo.r - lo.b); sfK = max(sfK, ho * od * sfHole);' : ''}
  diffuseColor.rgb = mix(diffuseColor.rgb, ov * sfCol, sfK);
  ${o.stain !== undefined ? `sfS = smoothstep(.34, .5, mk.${C[o.stain]} + (gr - .5) * .12);
  diffuseColor.rgb = mix(diffuseColor.rgb, sfStain * (.82 + .18 * dot(diffuseColor.rgb, vec3(.333))), sfS * .82);` : ''}
  ${o.wet !== undefined ? `sfW = smoothstep(.08, .7, mk.${C[o.wet]});
  diffuseColor.rgb *= 1. - .34 * sfW;` : ''}
}`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, sfP.z, sfK), .07, max(sfW * .8, sfS));');
    if (nrm)
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        THREE.ShaderChunk.normal_fragment_maps.replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', 'vec3 mapN = mix(texture2D( normalMap, vNormalMapUv ).xyz, texture2D( sfNor, vSfUv * sfRep ).xyz, sfK) * 2.0 - 1.0; mapN.xy *= 1. - max(sfW * .6, sfS);'),
      );
  };
  mat.customProgramCacheKey = () => `sf${o.ch}${o.wet ?? 'x'}${o.old ?? 'x'}${o.stain ?? 'x'}${o.keepHoles ? 1 : 0}${nrm ? 1 : 0}`;
  mat.needsUpdate = true;
  return {
    oldColor: old,
    holes(k) {
      u.sfHole.value = k;
    },
    setMask(m) {
      u.sfMask.value = m.tex;
    },
    recolor(to) {
      old.copy(mat.color);
      mat.color.set(to);
    },
  };
}
/**
 * Terreno: mistura até 4 texturas pelo atributo `aSplat` (vec4 por vértice, soma livre), por altura.
 * Devolve o GLSL que calcula `vec3 sfTerrain` para colar depois de `#include <map_fragment>`.
 */
export function terrainBlend(mat: THREE.Material, layers: { map: THREE.Texture; repeat: number; color?: THREE.ColorRepresentation }[], soft = 0.18): void {
  const n = Math.min(4, layers.length);
  mat.onBeforeCompile = (sh) => {
    let decl = 'attribute vec4 aSplat; varying vec4 vSplat; varying vec2 vSfW;';
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + decl).replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = aSplat; vSfW = (modelMatrix * vec4(position, 1.)).xz;');
    decl = 'varying vec4 vSplat; varying vec2 vSfW;';
    let body = 'vec4 sfw = vSplat; float sfG = sfNoise(vSfW * 1.7) * .6 + sfNoise(vSfW * 6.3) * .4; vec3 sfT[4]; float sfH[4]; float sfMx = 0.;';
    for (let i = 0; i < n; i++) {
      sh.uniforms['sfL' + i] = { value: layers[i].map };
      sh.uniforms['sfC' + i] = { value: new THREE.Color(layers[i].color ?? '#ffffff') };
      decl += `uniform sampler2D sfL${i}; uniform vec3 sfC${i};`;
      body += `sfT[${i}] = texture2D(sfL${i}, vSfW * ${layers[i].repeat.toFixed(5)}).rgb * sfC${i};
sfH[${i}] = sfw[${i}] <= 0. ? 0. : sfw[${i}] + (dot(sfT[${i}], vec3(.333)) - .5) * .5 * min(1., sfw[${i}] * 4.) + (sfG - .5) * .5 * (1. - abs(sfw[${i}] * 2. - 1.)); sfMx = max(sfMx, sfH[${i}]);`;
    }
    body += `vec3 sfSum = vec3(0.); float sfD = 0.;`;
    for (let i = 0; i < n; i++) body += `{ float k = max(sfH[${i}] - sfMx + ${soft.toFixed(3)}, 0.); sfSum += sfT[${i}] * k; sfD += k; }`;
    body += 'diffuseColor.rgb *= sfSum / max(sfD, 1e-4);';
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + decl + SURFACE_GLSL).replace('#include <map_fragment>', '#include <map_fragment>\n{' + body + '}');
  };
  mat.customProgramCacheKey = () => 'sfT' + n + soft + layers.map((l) => l.repeat).join();
  mat.needsUpdate = true;
}
