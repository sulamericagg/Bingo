/* ============================================================
 *  RETRORREFLETOR — placa, faixa e tacha devolvem a luz do farol para quem ilumina: o brilho vem do caminho
 *  farol → ponto → olho (não é luz por peça). Um uniforme só para a cena toda.
 *    const m = retro(new THREE.MeshLambertMaterial({ map }));  retroU.uRHead.value.set(x, y, z, força)
 * ============================================================ */
import * as THREE from 'three';

export const retroU = {
  /** farol no mundo e força (0 = apagado) */
  uRHead: { value: new THREE.Vector4() },
  uRDir: { value: new THREE.Vector3(0, 0, 1) },
};
export const RETRO_GLSL = /* glsl */ `
uniform vec4 uRHead; uniform vec3 uRDir;
float retroK(vec3 p) {
  if (uRHead.w < 0.01) return 0.0;
  vec3 L = uRHead.xyz - p; float d = length(L); L /= d;
  vec3 V = normalize(cameraPosition - p);
  float back = exp(-(1.0 - max(dot(L, V), 0.0)) * 55.0);
  float cone = smoothstep(0.8, 0.965, dot(-L, uRDir));
  return back * cone * uRHead.w * 3.2 / (1.0 + d * d / 2600.0);
}`;
/** acrescenta o brilho a um material com luz; `mask` = trecho GLSL 0..1 (padrão: tudo) */
export function retro<T extends THREE.Material>(m: T, mask = '1.0'): T {
  const base = m.onBeforeCompile;
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => {
    base.call(m, sh, r);
    Object.assign(sh.uniforms, retroU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRetP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRetP = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRetP;' + RETRO_GLSL).replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * retroK(vRetP) * (${mask});\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => key + '_retro' + mask;
  return m;
}
