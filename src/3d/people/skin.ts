/* ============================================================
 *  GENTE — MATERIAL: um só para pele, olho, dente, pano e couro (o tipo vem em cada vértice) e um para os fios.
 *   - pele: a luz passa por baixo da borda da sombra (vermelho entra mais que o azul), poro no relevo, óleo leve;
 *   - olho: bola molhada, sombra da pálpebra em cima, brilho nítido;
 *   - fio: brilho atravessado na mecha, grisalho fio a fio.
 *  aK = (tipo ÷ 4, aspereza, sombra das dobras, extra)
 * ============================================================ */
import * as THREE from 'three';
import { skyEnv } from '../model/mats';
import { RETRO_GLSL, retroU } from '../road/retro';

const VP = /* glsl */ `
attribute vec4 aK;
varying vec4 vK;
varying vec3 vRest;
#ifdef GENTE_KIT
varying vec3 vRetP;
#endif
`;
const VB = /* glsl */ `
#include <begin_vertex>
vK = aK; vRest = position;
`;
const KP = /* glsl */ `
#ifdef GENTE_KIT
varying vec3 vRetP; float gFaixa;
${RETRO_GLSL}
#endif
`;
const FP = /* glsl */ `
varying vec4 vK;
varying vec3 vRest;
float gSkin; float gEye; float gHair; float gCloth; vec3 gSoft; vec3 gTan;
vec3 gSky() {
#if NUM_HEMI_LIGHTS > 0
  return hemisphereLights[0].skyColor * 0.5;
#else
  return ambientLightColor * 0.35 + 0.02;
#endif
}
`;
/** luz que entra na pele */
const DIRECT = /* glsl */ `
void RE_Direct_Gente( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
  vec3 irradiance = dotNL * directLight.color;
  reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material ) * ( 1.0 - gHair );
  // fio: brilho largo e fosco, atravessado na mecha, com a cor dela
  if ( gHair > 0.5 ) {
    vec3 hh = normalize( directLight.direction + geometryViewDir );
    float th = dot( gTan, hh ), sn = sqrt( max( 0.0, 1.0 - th * th ) );
    float lit = saturate( dot( gSoft, directLight.direction ) + 0.25 );
    reflectedLight.directSpecular += directLight.color * lit * ( pow( sn, 16.0 ) * 0.022 + pow( sn, 5.0 ) * 0.15 * material.diffuseColor );
  }
  // vermelho espalha longe (usa a forma lisa), azul fica na superfície (usa o poro)
  float s = dot( gSoft, directLight.direction );
  vec3 nl = vec3( mix( s, dotNL, 0.25 ), mix( s, dotNL, 0.6 ), dotNL );
  vec3 w = vec3( 0.30, 0.13, 0.07 );
  vec3 sss = clamp( ( nl + w ) / ( ( 1.0 + w ) * ( 1.0 + w ) ), 0.0, 1.0 );
  float hw = saturate( ( s + 0.45 ) / 2.1 );
  vec3 k = mix( vec3( dotNL ), sss, gSkin );
  k = mix( k, vec3( hw ), gHair );
  k = mix( k, vec3( mix( dotNL, saturate( ( s + 0.35 ) / 1.82 ), 0.6 ) ), gEye );
  reflectedLight.directDiffuse += k * directLight.color * BRDF_Lambert( material.diffuseColor );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Gente
`;
const COLOR = /* glsl */ `
#include <color_fragment>
#ifdef GENTE_KIT
// a transparência do desenho diz: 0 recortado · perto de 0,67 faixa refletiva · 1 pano
if (diffuseColor.a < 0.3) discard;
gFaixa = 1.0 - smoothstep(0.08, 0.2, abs(diffuseColor.a - 0.667));
#endif
{
  float t = vK.x * 4.0;
  gSkin = 1.0 - step(0.25, abs(t - 1.0)); gEye = 1.0 - step(0.25, abs(t - 2.0)); gCloth = 1.0 - step(0.25, abs(t));
  gHair = 0.0;
  diffuseColor.rgb *= mix(1.0, vK.z, 0.9);
  // branco do olho nunca é branco de papel
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.74, 0.71, 0.69), gEye * smoothstep(0.3, 0.55, dot(diffuseColor.rgb, vec3(0.333))));
}
`;
const HCOLOR = /* glsl */ `
#include <color_fragment>
{
  gSkin = 0.0; gEye = 0.0; gCloth = 0.0; gHair = 1.0;
  float L = texture2D(map, vMapUv).r;
  L = mix(L, L * 0.62 + 0.2, vK.w);
  // vK.w: grisalho; os fios claros da foto viram brancos primeiro
  vec3 base = vColor.rgb * (0.35 + 1.5 * L);
  vec3 g = vec3(0.56, 0.545, 0.52) * (0.32 + 1.25 * L);
  L = clamp(L, 0.0, 1.0);
  diffuseColor.rgb = mix(base, g, vK.w * smoothstep(0.12, 0.4, L + (vK.w - 0.5) * 0.35)) * mix(1.0, vK.z, 0.85);
}
`;
const NORMAL = /* glsl */ `
vec3 gN0 = normal;
#include <normal_fragment_maps>
gSoft = gN0;
#ifdef GENTE_FIO
{ // para onde corre o fio, tirado do desenho
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec2 ux = dFdx(vMapUv), uy = dFdy(vMapUv);
  vec3 tt = (py * ux.x - px * uy.x) * sign(ux.x * uy.y - uy.x * ux.y);
  gTan = dot(tt, tt) > 1e-16 ? normalize(tt + gN0 * length(tt) * (diffuseColor.g - 0.2) * 0.35) : vec3(0.0, 1.0, 0.0);
}
#else
gTan = vec3(0.0, 1.0, 0.0);
#endif
normal = normalize(mix(normal, gN0, 0.42 * gSkin));
if (gEye > 0.5) normal = gN0;
`;
const IBL = /* glsl */ `
#include <lights_fragment_maps>
#if defined( RE_IndirectSpecular )
  radiance *= gSky() * mix(1.0, 0.75, gSkin) * mix(1.0, 0.12, gHair) * vK.z;
  iblIrradiance *= 0.0;
#endif
`;
/** sombra da pálpebra e do cílio no alto do olho */
const EYE = /* glsl */ `
#include <roughnessmap_fragment>
roughnessFactor = vK.y;
#ifdef GENTE_KIT
roughnessFactor = mix(roughnessFactor, 0.42, gFaixa);
#endif
`;
const EMI = /* glsl */ `
#include <emissivemap_fragment>
{
  vec3 V = normalize(vViewPosition);
  float nv = saturate(dot(V, normal));
  // o ponto de luz do céu no olho molhado, mesmo na sombra do boné; e um pouco de luz por dentro da íris
  vec3 eN = dot(V, gN0) < 0.0 ? -gN0 : gN0;
  float gl = dot(reflect(-V, eN), normalize(vec3(-0.3, 0.16, 0.94)));
  float ir = 1.0 - smoothstep(0.18, 0.42, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)));
  totalEmissiveRadiance += gEye * gSky() * (smoothstep(0.9865, 0.9915, gl) * 2.4 + diffuseColor.rgb * 0.45 * ir);
  // penugem do rosto contra a luz
  totalEmissiveRadiance += diffuseColor.rgb * gSky() * pow(1.0 - nv, 3.0) * 0.35 * (gSkin + gCloth * 0.6 + gHair * 0.5) * vK.z;
}
`;
/** balanço do cabelo comprido: xyz = quanto as pontas saíram do lugar (m, no eixo da cabeça); medidas = altura onde começa, comprimento, meio do corpo */
export interface Balanco {
  uBal: { value: THREE.Vector3 };
  uFio: { value: THREE.Vector3 };
}
const BALANCO = /* glsl */ `
#include <morphtarget_vertex>
if (uFio.y > 0.0) {
  float kF = clamp((uFio.x - position.y) / uFio.y, 0.0, 1.0);
  kF = kF * sqrt(kF) * (1.0 - smoothstep(uFio.z + 0.07, uFio.z + 0.1, position.z) * step(uFio.x - 0.09, position.y));
  vec3 oF = uBal;
  // nunca para dentro do corpo: só para fora ou de lado, e a roupa fica livre
  vec2 dF = position.xz - vec2(0.0, uFio.z);
  dF /= max(length(dF), 0.001);
  oF.xz -= dF * min(0.0, dot(oF.xz, dF));
  transformed += oF * kF;
}
`;
function hook(m: THREE.MeshStandardMaterial, hair: boolean, key: string, bal?: Balanco): void {
  m.onBeforeCompile = (sh) => {
    if (bal) {
      Object.assign(sh.uniforms, bal);
      sh.vertexShader = 'uniform vec3 uBal;\nuniform vec3 uFio;\n' + sh.vertexShader.replace('#include <morphtarget_vertex>', BALANCO);
    }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VP).replace('#include <begin_vertex>', VB)
      .replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef GENTE_KIT\nvRetP = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
    if (m.defines?.GENTE_KIT !== undefined) Object.assign(sh.uniforms, retroU);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + KP)
      .replace('#include <opaque_fragment>', '#ifdef GENTE_KIT\noutgoingLight += diffuseColor.rgb * retroK(vRetP) * gFaixa;\n#endif\n#include <opaque_fragment>')
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + FP + DIRECT)
      .replace('#include <color_fragment>', hair ? HCOLOR : COLOR)
      .replace('#include <roughnessmap_fragment>', EYE)
      .replace('#include <normal_fragment_maps>', NORMAL)
      .replace('#include <emissivemap_fragment>', EMI)
      .replace('#include <lights_fragment_maps>', IBL);
  };
  m.customProgramCacheKey = () => 'gente-' + key;
}
export interface PeopleMats {
  solid: THREE.MeshStandardMaterial;
  /** fios: miolo cheio */
  hair: THREE.MeshStandardMaterial;
  /** pontas macias por cima (só perto) */
  soft: THREE.MeshStandardMaterial;
  bal: Balanco;
}
export function mats(map: THREE.Texture, nrm: THREE.Texture | null, hair: THREE.Texture, kit = false): PeopleMats {
  const solid = new THREE.MeshStandardMaterial({ map, normalMap: nrm, side: THREE.DoubleSide, shadowSide: THREE.FrontSide, envMap: skyEnv(), metalness: 0 });
  solid.normalScale.set(0.8, -0.8);
  if (kit) solid.defines = { ...solid.defines, GENTE_KIT: '' };
  hook(solid, false, 'cheio' + (nrm ? 1 : 0) + (kit ? 'k' : ''));
  const h = new THREE.MeshStandardMaterial({ map: hair, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, envMap: skyEnv(), metalness: 0, roughness: 0.5 });
  h.defines = { ...h.defines, GENTE_FIO: '' };
  const bal: Balanco = { uBal: { value: new THREE.Vector3() }, uFio: { value: new THREE.Vector3() } };
  hook(h, true, 'fio', bal);
  const soft = new THREE.MeshStandardMaterial({ map: hair, vertexColors: true, transparent: true, depthWrite: false, alphaTest: 0.02, side: THREE.DoubleSide, envMap: skyEnv(), metalness: 0, roughness: 0.5 });
  soft.defines = { ...soft.defines, GENTE_FIO: '' };
  hook(soft, true, 'ponta', bal);
  return { solid, hair: h, soft, bal };
}
