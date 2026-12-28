/* ============================================================
 *  DESASTRES 3 — materiais das construções: os do src/3d/gfx com sujeira CONTÍNUA no espaço do mundo.
 *  Mancha larga, escorrido, pé sujo de terra, linha de molhado da enchente e fuligem do fogo são lidos
 *  pela posição no mundo: peças vizinhas mostram a mesma mancha e a emenda some (PADRAO-VISUAL §7).
 * ============================================================ */
import * as THREE from 'three';
import { gfxQ, pbrMaterial, type Tier } from '../../../../3d/gfx';
import { MK, MKS, type Mk } from './geo';

/** altura até onde a água já molhou (m) e quanto o fogo já subiu */
export interface GrimeU {
  uWet: { value: number };
  uTime: { value: number };
}
const GLSL = /* glsl */ `
varying vec3 vKW;
uniform float uWet;
float kH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float kN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(kH(i), kH(i+vec2(1,0)), f.x), mix(kH(i+vec2(0,1)), kH(i+vec2(1,1)), f.x), f.y); }
`;

function grime(m: THREE.Material, u: GrimeU, k: number, tier: Tier, stucco: boolean): void {
  const prev = m.onBeforeCompile;
  const key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.uWet = u.uWet;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKW;').replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vec4 kwp = vec4( transformed, 1.0 );
      #ifdef USE_BATCHING
        kwp = batchingMatrix * kwp;
      #endif
      vKW = ( modelMatrix * kwp ).xyz;`,
    );
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL).replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      {
        float hz = vKW.x + vKW.z;
        float big = kN(vec2(hz * 0.33, vKW.y * 0.27) + vKW.zx * 0.11);
        ${tier >= 1 ? 'float drip = kN(vec2(hz * 3.1, vKW.y * 0.35)) * kN(vec2(hz * 9.0, vKW.y * 0.8 + 7.0));' : 'float drip = 0.3;'}
        float g = 1.0 - ${k.toFixed(2)} * (0.26 * big + 0.34 * drip);
        ${stucco && tier >= 1 ? 'g *= 0.94 + 0.12 * kN(vec2(hz, vKW.y) * 26.0);' : ''}
        // pé sujo de terra, com borda irregular
        float foot = 1.0 - smoothstep(0.05, 0.55 + 0.5 * big, vKW.y);
        diffuseColor.rgb = mix(diffuseColor.rgb * g, diffuseColor.rgb * vec3(0.52, 0.43, 0.33), foot * ${(0.55 * k).toFixed(2)});
        // molhado até onde a água chegou
        float wet = 1.0 - smoothstep(-0.12, 0.14 + 0.22 * drip, vKW.y - uWet);
        diffuseColor.rgb *= 1.0 - 0.42 * wet;
      }`,
    );
  };
  m.customProgramCacheKey = () => key() + '|dzk' + k + (tier >= 1 ? 'd' : '') + (stucco ? 's' : '');
}

export class KitMats {
  u: GrimeU = { uWet: { value: -9 }, uTime: { value: 0 } };
  m = {} as Record<Mk, THREE.Material>;
  /** lâmpadas e janelas acesas (sobe de noite) */
  lit!: THREE.MeshStandardMaterial;
  constructor(tier: Tier) {
    const q = gfxQ(tier);
    const GR: Partial<Record<Mk, number>> = { plaster: 1, brick: 0.8, concrete: 1, planks: 0.7, wood: 0.5, paint: 0.6, steel: 0.6, rust: 0.6, floor: 0.35, fabric: 0.4, roof: 0.9 };
    for (const k of MKS) {
      let m: THREE.Material;
      if (k === 'glass') {
        m = new THREE.MeshStandardMaterial({ color: 0xa9cfe0, roughness: 0.07, metalness: 0.1, transparent: true, opacity: 0.36, vertexColors: true, depthWrite: false, side: THREE.DoubleSide });
      } else if (k === 'lit') {
        m = this.lit = new THREE.MeshStandardMaterial({ color: 0xfff0cc, emissive: 0xffdc98, emissiveIntensity: 0.25, roughness: 0.5, vertexColors: true });
      } else if (k === 'roof' || k === 'plaster') m = pbrMaterial('paint', q, { vertexColors: true, roughness: k === 'roof' ? 2 : 2.4, normalScale: k === 'roof' ? 1.2 : 1.8, sheen: 0.15, envMapIntensity: 0.3 });
      else m = pbrMaterial(MK[k].pbr, q, { vertexColors: true, metalness: k === 'steel' ? 0.55 : k === 'rust' ? 0.5 : 1, side: k === 'fabric' ? THREE.DoubleSide : THREE.FrontSide });
      if (GR[k]) grime(m, this.u, GR[k]!, tier, k === 'plaster');
      this.m[k] = m;
    }
  }
  /** 0 = dia, 1 = noite */
  night(k: number): void {
    this.lit.emissiveIntensity = 0.25 + 1.6 * k;
  }
  dispose(): void {
    for (const k of MKS) this.m[k].dispose();
  }
}
