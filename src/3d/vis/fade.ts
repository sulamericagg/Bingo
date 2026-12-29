/* ============================================================
 *  VISIBILIDADE — troca pontilhada entre níveis de detalhe.
 *  aFade por instância: 0 ou ausente = inteiro; +f = entrando (mostra a
 *  fração f dos pixels); −f = saindo (esconde a mesma fração): os dois níveis
 *  se completam, sem transparência e sem "pulo".
 * ============================================================ */
import * as THREE from 'three';

export const FADE_PARS_V = 'attribute float aFade;\nvarying float vFade;';
export const FADE_V = 'vFade = aFade;';
export const FADE_PARS_F = 'varying float vFade;';
export const FADE_F = `if (vFade != 0.0) {
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (vFade > 0.0 ? ign >= vFade : ign < -vFade) discard;
}`;

const done = new WeakSet<THREE.Material>();
/** liga a troca pontilhada num material qualquer do three (soma ao onBeforeCompile que já existir) */
export function fadeMaterial<T extends THREE.Material>(mat: T): T {
  if (done.has(mat)) return mat;
  done.add(mat);
  const prev = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    // cópia de um material que já tinha a troca: não liga duas vezes
    if (sh.vertexShader.includes(FADE_V)) return;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + FADE_PARS_V).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + FADE_V);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FADE_PARS_F).replace(/void main\(\)\s*\{/, (m) => m + '\n' + FADE_F);
  };
  mat.customProgramCacheKey = () => key() + '|fade';
  return mat;
}
