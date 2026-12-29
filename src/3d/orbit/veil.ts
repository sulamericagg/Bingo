/* ============================================================
 *  CÂMERA COMUM — véu: o que é fino (tronco, poste, galho, copa, carro passando) não puxa a câmera; enquanto estiver
 *  entre ela e quem ela segue, ou colado na lente, some em pontilhado. `veil(material)` uma vez; quem move é a OrbitCam.
 *  Sem transparência: não muda a ordem de desenho. Não se aplica à sombra projetada.
 * ============================================================ */
import type * as THREE from 'three';

/** alvo no espaço da câmera (x, y, z) e meia-largura do vão aberto na altura dele (m; 0 = desligado) */
export const veilU = { value: { x: 0, y: 0, z: -1, w: 0 } };

const VERT = '#include <project_vertex>';

export function veil<T extends THREE.Material>(mat: T): T {
  if (mat.userData.veil) return mat;
  mat.userData.veil = true;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    if (!sh.vertexShader.includes(VERT)) return;
    sh.uniforms.uVeil = veilU;
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vVeil;\nvoid main() {').replace(VERT, `${VERT}\n  vVeil = mvPosition.xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace(
      'void main() {',
      /* glsl */ `uniform vec4 uVeil;
varying vec3 vVeil;
void main() {
  if (uVeil.w > 0.0) {
    // colado na lente some de vez; no vão até o alvo fica um pontilhado ralo
    float vz = -vVeil.z;
    float vk = smoothstep(0.7, 2.2, vz);
    float vt = dot(vVeil, uVeil.xyz) / dot(uVeil.xyz, uVeil.xyz);
    if (vt < 0.97) {
      float vd = length(vVeil - uVeil.xyz * vt) / (uVeil.w * (0.35 + 0.65 * max(vt, 0.0)));
      vk = min(vk, 0.22 + 0.78 * max(smoothstep(0.75, 1.15, vd), smoothstep(0.9, 0.97, vt)));
    }
    if (vk < 0.999 && vk < fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))))) discard;
  }`,
    );
  };
  const key = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => key() + 'veu';
  mat.needsUpdate = true;
  return mat;
}
/** véu em todos os materiais de uma peça */
export function veilAll(o: THREE.Object3D): void {
  o.traverse((c) => {
    const m = (c as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!m) return;
    if (Array.isArray(m)) m.forEach(veil);
    else veil(m);
  });
}
