/* ============================================================
 *  GRÃO — material barato (Lambert, cor por vértice) com veio de madeira, poro de pedra ou metal escovado.
 *  Não precisa de UV: escolhe o plano pela normal, no espaço do objeto (o desenho acompanha a peça).
 *  Uma textura por tipo, compartilhada por todos. grainMat('wood') no lugar de um MeshLambertMaterial liso.
 * ============================================================ */
import * as THREE from 'three';
import { pbrLowTexture, type PbrKind } from '../gfx/pbr';

const TEX = new Map<PbrKind, THREE.DataTexture>();
/** textura do tipo em cinza, com média 0,5 (só o desenho, sem a cor) */
function neutral(kind: PbrKind): THREE.DataTexture {
  let t = TEX.get(kind);
  if (t) return t;
  const src = pbrLowTexture(kind, 128);
  const d = src.image.data as Uint8Array;
  const n = src.image.width * src.image.height;
  const ch = d.length / n;
  const L = new Float32Array(n);
  let m = 0;
  for (let i = 0; i < n; i++) m += L[i] = d[i * ch] * 0.3 + d[i * ch + 1] * 0.59 + d[i * ch + 2] * 0.11;
  m /= n;
  let sd = 0;
  for (let i = 0; i < n; i++) sd += (L[i] - m) ** 2;
  sd = Math.sqrt(sd / n) || 1;
  const o = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) o.fill(Math.max(0, Math.min(255, 128 + ((L[i] - m) / sd) * 34)), i * 4, i * 4 + 4);
  t = new THREE.DataTexture(o, src.image.width, src.image.height);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 2;
  t.needsUpdate = true;
  TEX.set(kind, t);
  return t;
}
export interface GrainO {
  /** repetições por metro */
  scale?: number;
  /** força do desenho 0..1 */
  k?: number;
  side?: THREE.Side;
  /** usa o UV da malha (em metros, u = sentido do veio) em vez do plano da normal */
  uv?: boolean;
}
export function grainMat(kind: PbrKind = 'wood', o: GrainO = {}): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: o.side ?? THREE.FrontSide });
  const sc = (o.scale ?? 0.9).toFixed(3);
  const k = (o.k ?? 0.55).toFixed(3);
  const all = kind === 'wood' || kind === 'planks' ? 'smoothstep( 0.075, 0.12, gB ) * ( 1.0 - smoothstep( 0.55, 0.7, gB ) )' : '1.0';
  const tex = { value: neutral(kind) };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGrain = tex;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGp;\nvarying vec3 vGn;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.uv ? 'vGp = vec3( uv, 0.0 );\nvGn = vec3( 0.0, 0.0, 1.0 );' : 'vGp = position;\nvGn = normal;'));
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGp;\nvarying vec3 vGn;\nuniform sampler2D uGrain;').replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  { vec3 gA = abs( vGn ); vec2 gU = gA.y > max( gA.x, gA.z ) ? vGp.xz : ( gA.x > gA.z ? vGp.yz : vGp.xy );
    float gT = texture2D( uGrain, gU * ${sc} ).r - 0.5 + ( texture2D( uGrain, gU * ${sc} * 0.23 + 0.37 ).r - 0.5 ) * 0.6;
    // o veio só pega em cor de madeira/pedra; lata, pano e plástico pintado ficam quase lisos
    float gB = vColor.b / max( vColor.r, 0.001 );
    float gW = ${all};
    diffuseColor.rgb *= 1.0 + gT * 2.0 * ${k} * mix( 0.16, 1.0, gW ); }`,
    );
  };
  m.customProgramCacheKey = () => `grain-${sc}-${k}-${all.length}-${!!o.uv}`;
  return m;
}
