/* ============================================================
 * GFX · wet — marca de molhado e de lama deixada pela água
 * ------------------------------------------------------------
 *  A água sobe, encosta na parede e vai embora: fica a parede escura e lisa até onde ela chegou,
 *  com uma faixa de lama na linha d'água e borda irregular (nunca uma régua). `wetMark(mat, estado)`
 *  acrescenta isso a qualquer material embutido do three (Standard, Lambert, Phong), com ou sem
 *  instâncias. O estado é compartilhado: um só por cena, vários materiais.
 *
 *    const molhado = wetState();
 *    wetMark(paredeMat, molhado); wetMark(chaoMat, molhado);
 *    // por quadro, quem conhece a água:
 *    molhado.level(nivelDaAgua);                       // enchente: vale para a cena toda
 *    molhado.front(nivelAtrasDaFrente, xDaFrente, dir) // onda que avança em x (dir = ±1)
 *    molhado.dry(dt, 0.012);                           // sem água: seca devagar
 * ============================================================ */
import * as THREE from 'three';

export interface WetState {
  /** x = altura molhada atrás da frente, y = x da frente, z = sentido (0 = sem frente), w = altura molhada na cena toda */
  readonly uniform: { value: THREE.Vector4 };
  /** 0 seco … 1 encharcado */
  readonly amount: { value: number };
  /** enchente parada: tudo abaixo de `y` fica molhado (a marca só sobe) */
  level(y: number): void;
  /** frente que avança em x: atrás dela molha até `y`. Uma frente nova herda a marca da anterior. */
  front(y: number, frontX: number, dir: number): void;
  /** sem água: a marca fica e seca aos poucos (`rate` por segundo) */
  dry(dt: number, rate?: number): void;
  reset(): void;
}

export function wetState(): WetState {
  const uniform = { value: new THREE.Vector4(-99, 0, 0, -99) };
  const amount = { value: 0 };
  let lastFront = 0;
  return {
    uniform,
    amount,
    level(y) {
      const W = uniform.value;
      W.z = 0;
      W.w = Math.max(W.w, y);
      amount.value = 1;
    },
    front(y, frontX, dir) {
      const W = uniform.value;
      // a frente voltou para o começo (onda nova): o que a anterior molhou passa a valer para tudo
      if (W.z !== 0 && (frontX - lastFront) * dir < -6) {
        W.w = Math.max(W.w, W.x);
        W.x = -99;
      }
      lastFront = frontX;
      W.y = frontX;
      W.z = dir;
      W.x = Math.max(W.x, y);
      amount.value = 1;
    },
    dry(dt, rate = 0.012) {
      const W = uniform.value;
      if (amount.value <= 0) return;
      W.w = Math.max(W.w, W.x);
      W.z = 0;
      amount.value = Math.max(0, amount.value - dt * rate);
      if (amount.value === 0) W.set(-99, 0, 0, -99);
    },
    reset() {
      uniform.value.set(-99, 0, 0, -99);
      amount.value = 0;
      lastFront = 0;
    },
  };
}

/** `mud` = cor da lama da linha d'água; `darken` = quanto o molhado escurece (0..1) */
export function wetMark<T extends THREE.Material>(mat: T, state: WetState, o: { mud?: THREE.ColorRepresentation; darken?: number } = {}): T {
  const prev = mat.onBeforeCompile;
  const mud = new THREE.Color(o.mud ?? '#6b5a3c');
  const dk = o.darken ?? 0.42;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uWet = state.uniform;
    sh.uniforms.uWetK = state.amount;
    sh.uniforms.uWetMud = { value: mud };
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'varying vec3 vWetW;\nvoid main() {')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
  {
    vec4 wetP = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
    wetP = instanceMatrix * wetP;
    #endif
    vWetW = (modelMatrix * wetP).xyz;
  }`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        'void main() {',
        /* glsl */ `uniform vec4 uWet; uniform float uWetK; uniform vec3 uWetMud; varying vec3 vWetW;
float wetH(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float wetN(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wetH(i), wetH(i + vec2(1.0, 0.0)), f.x), mix(wetH(i + vec2(0.0, 1.0)), wetH(i + vec2(1.0, 1.0)), f.x), f.y); }
float gWet = 0.0;
void main() {`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
  if (uWetK > 0.001) {
    // até onde a água chegou aqui: atrás da frente vale a onda; no resto, o que ficou de antes
    float wetY = uWet.w;
    if (uWet.z != 0.0 && (vWetW.x - uWet.y) * uWet.z < 0.0) wetY = max(wetY, uWet.x);
    vec2 wq = vec2(vWetW.x + vWetW.z, vWetW.y);
    float wn = wetN(wq * vec2(1.3, 0.5)) * 0.6 + wetN(wq * vec2(5.0, 2.2)) * 0.4;
    // borda irregular, com escorridos
    float wetEdge = wetY - 0.35 * wn;
    gWet = (1.0 - smoothstep(wetEdge - 0.12, wetEdge + 0.04, vWetW.y)) * uWetK;
    diffuseColor.rgb *= 1.0 - ${dk.toFixed(3)} * gWet;
    // lama: faixa na linha d'água e respingo que sobe do chão
    float wetLine = smoothstep(wetEdge - 0.4, wetEdge - 0.08, vWetW.y) * gWet;
    diffuseColor.rgb = mix(diffuseColor.rgb, uWetMud * (0.7 + 0.5 * wn), (wetLine * 0.55 + gWet * 0.14) * (0.6 + 0.4 * wn));
  }`,
      )
      // molhado brilha: menos rugosidade (só existe no Standard)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor *= 1.0 - 0.6 * gWet;');
  };
  const key = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => key() + `wet${dk}`;
  mat.needsUpdate = true;
  return mat;
}
