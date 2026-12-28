/* ============================================================
 * GFX · fade — some com o que fica colado na câmera
 * ------------------------------------------------------------
 *  Folha de árvore, toldo ou galho encostado na lente tapa a tela inteira com uma cor chapada.
 *  `nearFade(mat)` descarta o material em pontilhado entre `far` e `near` metros da câmera
 *  (sem transparência: não muda a ordem de desenho nem custa mistura). Vale para qualquer
 *  material embutido do three (Lambert, Standard, Basic...). Não se aplica à sombra projetada.
 * ============================================================ */
import type * as THREE from 'three';

export function nearFade<T extends THREE.Material>(mat: T, near = 1.4, far = 3.6): T {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uNearFade = { value: [near, Math.max(near + 0.01, far)] };
    sh.fragmentShader = sh.fragmentShader.replace(
      'void main() {',
      /* glsl */ `uniform vec2 uNearFade;
void main() {
  {
    // 1/gl_FragCoord.w = distância na direção da câmera (perspectiva)
    float nfK = (1.0 / gl_FragCoord.w - uNearFade.x) / (uNearFade.y - uNearFade.x);
    if (nfK < 1.0) {
      float nfD = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
      if (nfK < nfD) discard;
    }
  }`,
    );
  };
  const key = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => key() + `nf${near}_${far}`;
  mat.needsUpdate = true;
  return mat;
}
