/* ============================================================
 *  gfx/surface — PISO que não repete e que MOLHA (asfalto, calçada, terra batida, pedra), e RETRORREFLETOR.
 *
 *  groundSurface(material, sky, opções): remenda qualquer material do three (Standard ou Lambert):
 *    · sem padrão: variação larga no mundo (todo nível) e amostragem sem ladrilho (nível ≥ 1: a textura é
 *      lida duas vezes com deslocamentos diferentes e misturada por um ruído largo, então a repetição some)
 *    · molhado 0..1: escurece, alisa, e nas partes baixas forma POÇA que espelha o céu de verdade (a tabela
 *      do céu do gfx: azul de dia, laranja no pôr do sol, cinza na chuva) com reflexo rasante e sol
 *    · chuva 0..1: anéis de pingo nas poças
 *  `env.ground` (wet, rain) sobe sozinho com a chuva do clima e seca devagar; um jogo pode escrever nele.
 *
 *  retro(material, máscara): placa, faixa, tacha e colete devolvem a luz do farol para quem ilumina
 *  (até 4 faróis na cena, um conjunto de uniforms). Sem luz do three: custa um punhado de contas por pixel.
 *
 *  Custo: nível 0 = nenhuma leitura de textura a mais; níveis 1–3 = +1 leitura por mapa (cor; no Standard
 *  também normal e rugosidade) e 1 leitura da tabela do céu só onde há poça.
 * ============================================================ */
import * as THREE from 'three';
import type { GfxQ } from './quality';
import { SKY_LUT_GLSL, type Sky } from './sky';

/** estado de chão molhado compartilhado (um por ambiente): escreva `wet.value` / `rain.value` */
export interface GroundState {
  wet: { value: number };
  rain: { value: number };
  time: { value: number };
}
export function groundState(): GroundState {
  return { wet: { value: 0 }, rain: { value: 0 }, time: { value: 0 } };
}
/** por quadro: molha com a chuva (cheio em ~25 s) e seca devagar (~2 min); `env.update` já chama */
export function tickGround(g: GroundState, dt: number, rain: number): void {
  g.time.value += dt;
  g.rain.value = rain;
  const w = g.wet.value;
  g.wet.value = rain > 0.05 ? Math.min(1, w + dt * rain * 0.04) : Math.max(0, w - dt / 120);
}

export interface GroundSurfaceOptions {
  /** de quanto em quanto metro a variação larga muda (padrão 9) */
  patch?: number;
  /** força da variação larga de claro/escuro, 0..1 (padrão 0,16) */
  vary?: number;
  /** leitura sem ladrilho (padrão: ligada do nível 1 para cima) */
  noTile?: boolean;
  /** quanto o molhado escurece (asfalto 0,45; concreto 0,3; terra 0,5) */
  darken?: number;
  /** fração do piso que vira poça quando encharcado, 0..1 (padrão 0,28; 0 = só brilho molhado) */
  puddles?: number;
  /** tamanho das poças em metros (padrão 3,2) */
  puddleSize?: number;
  /** trecho GLSL 0..1 que diz onde o remendo vale (ex.: só no asfalto de um terreno misturado) */
  mask?: string;
}

const NOISE_GLSL = /* glsl */ `
float gsH(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float gsN(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gsH(i), gsH(i + vec2(1.0, 0.0)), f.x), mix(gsH(i + vec2(0.0, 1.0)), gsH(i + vec2(1.0, 1.0)), f.x), f.y); }
`;
/**
 * Leitura de textura sem repetição visível (duas amostras com deslocamento por "bairro", misturadas pelo
 * próprio ruído): `gfxNoTile(sampler, uv, k)` onde k = gsN(mundo.xz / tamanho) em 0..1.
 */
export const NOTILE_GLSL = /* glsl */ `
vec4 gfxNoTile(sampler2D t, vec2 uv, float k){
  float l = k * 8.0; float i = floor(l); float f = fract(l);
  vec2 oa = sin(vec2(3.0, 7.0) * (i + 0.0)); vec2 ob = sin(vec2(3.0, 7.0) * (i + 1.0));
  vec2 dx = dFdx(uv); vec2 dy = dFdy(uv);
  vec4 a = textureGrad(t, uv + oa, dx, dy); vec4 b = textureGrad(t, uv + ob, dx, dy);
  return mix(a, b, smoothstep(0.2, 0.8, f - 0.1 * dot(a.rgb - b.rgb, vec3(1.0))));
}
`;

/**
 * Remenda um material de piso: sem repetição + molhado/poça com o céu de verdade.
 * `sky` pode ser null (sem tabela do céu: a poça usa a cor do ambiente da cena).
 */
export function groundSurface<T extends THREE.Material>(mat: T, q: GfxQ, sky: Sky | null, state: GroundState, o: GroundSurfaceOptions = {}): T {
  const prev = mat.onBeforeCompile;
  const patch = o.patch ?? 9;
  const vary = o.vary ?? 0.16;
  const noTile = (o.noTile ?? true) && q.tier >= 1;
  const dk = o.darken ?? 0.45;
  const pud = o.puddles ?? 0.28;
  const psz = o.puddleSize ?? 3.2;
  const mask = o.mask ?? '1.0';
  const std = (mat as unknown as THREE.MeshStandardMaterial).isMeshStandardMaterial === true;
  const useSky = !!sky;
  const f = (v: number): string => v.toFixed(4);
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uGsWet = state.wet;
    sh.uniforms.uGsRain = state.rain;
    sh.uniforms.uGsT = state.time;
    if (sky) {
      for (const n of ['uLut', 'uSunAz', 'uExposure', 'uNightZen', 'uNightHor', 'uNight'] as const) sh.uniforms[n] = sky.uniforms[n];
      sh.uniforms.uGsSun = sky.uniforms.uSunDir;
      sh.uniforms.uGsSunC = sky.uniforms.uSunGlow;
    }
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vGsW;\nvoid main() {').replace(
      '#include <project_vertex>',
      `#include <project_vertex>
  {
    vec4 gsP = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
    gsP = instanceMatrix * gsP;
    #endif
    vGsW = (modelMatrix * gsP).xyz;
  }`,
    );
    let fs = sh.fragmentShader.replace(
      'void main() {',
      `${useSky ? SKY_LUT_GLSL + '\nuniform vec3 uGsSun; uniform vec3 uGsSunC;' : ''}
${NOISE_GLSL}${NOTILE_GLSL}
uniform float uGsWet; uniform float uGsRain; uniform float uGsT; varying vec3 vGsW;
float gGsK = 0.0; float gGsWet = 0.0; float gGsPud = 0.0; float gGsM = 1.0;
void main() {
  gGsK = gsN(vGsW.xz / ${f(patch)});`,
    );
    if (noTile) {
      // as leituras de cor, normal e rugosidade passam a ser sem ladrilho
      const sw = (chunk: string, from: string, to: string): void => {
        const src = (THREE.ShaderChunk as Record<string, string>)[chunk];
        if (src && src.includes(from)) fs = fs.replace(`#include <${chunk}>`, src.split(from).join(to));
      };
      sw('map_fragment', 'texture2D( map, vMapUv )', 'gfxNoTile( map, vMapUv, gGsK )');
      if (std) {
        sw('normal_fragment_maps', 'texture2D( normalMap, vNormalMapUv )', 'gfxNoTile( normalMap, vNormalMapUv, gGsK )');
        sw('roughnessmap_fragment', 'texture2D( roughnessMap, vRoughnessMapUv )', 'gfxNoTile( roughnessMap, vRoughnessMapUv, gGsK )');
      }
    }
    fs = fs
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  {
    gGsM = clamp(${mask}, 0.0, 1.0);
    // variação larga em duas escalas: mata o "tapete" de longe sem custar textura
    float gv = gGsK * 0.6 + gsN(vGsW.zx / ${f(patch * 4.3)} + 7.3) * 0.4;
    diffuseColor.rgb *= 1.0 + (gv - 0.5) * ${f(vary * 2)} * gGsM;
    gGsWet = uGsWet * gGsM;
    if (gGsWet > 0.002) {
      // poça: onde o ruído largo é "baixo"; cresce com o molhado e nunca tem borda reta
      float pn = gsN(vGsW.xz / ${f(psz)} + 3.1) * 0.65 + gsN(vGsW.xz / ${f(psz * 0.31)} + 9.7) * 0.35;
      gGsPud = smoothstep(${f(1 - pud)}, ${f(1 - pud + 0.11)}, pn + (gGsWet - 1.0) * 0.5) * step(0.25, gGsWet);
      diffuseColor.rgb *= 1.0 - ${f(dk)} * gGsWet * (1.0 + 0.25 * gGsPud);
    }
  }`,
      )
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize(mix(normal, nonPerturbedNormal, gGsPud * 0.94));')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.07, gGsPud) * (1.0 - 0.5 * gGsWet * (1.0 - gGsPud));')
      .replace(
        '#include <opaque_fragment>',
        `if (gGsWet > 0.002) {
    vec3 gsNrm = normalize(normal);
    vec3 gsV = normalize(vViewPosition);
    float gsFr = pow(1.0 - clamp(dot(gsV, gsNrm), 0.0, 1.0), 5.0);
    // direção do reflexo no MUNDO (poça é plana: normal para cima, com os anéis de chuva)
    vec3 gsVw = normalize(cameraPosition - vGsW);
    vec2 gsRp = vec2(0.0);
    if (uGsRain > 0.02 && gGsPud > 0.01) {
      for (int gi = 0; gi < 2; gi++) {
        vec2 gc = vGsW.xz * (gi == 0 ? 2.3 : 3.7) + float(gi) * 5.1;
        vec2 gid = floor(gc); vec2 gf = fract(gc) - 0.5;
        float gt = fract(uGsT * (0.9 + gsH(gid) * 0.5) + gsH(gid + 3.7));
        float gr = length(gf);
        float ring = sin((gr - gt * 0.5) * 42.0) * smoothstep(0.06, 0.0, abs(gr - gt * 0.5)) * (1.0 - gt) * step(gsH(gid + 1.3), uGsRain);
        gsRp += gf / max(gr, 1e-3) * ring;
      }
    }
    vec3 gsUp = normalize(vec3(gsRp.x * 0.22, 1.0, gsRp.y * 0.22));
    vec3 gsR = reflect(-gsVw, gsUp);
    gsR.y = abs(gsR.y);
    ${
      useSky
        ? `vec3 gsSky = skyLut(normalize(vec3(gsR.x, max(gsR.y, 0.03), gsR.z)));
    gsSky += uGsSunC * pow(max(dot(gsR, normalize(uGsSun)), 0.0), 420.0) * 2.5;`
        : 'vec3 gsSky = ambientLightColor * 1.4 + vec3(0.02);'
    }
    // poça: espelho com reflexo rasante forte; fora dela, só o brilho de piso molhado
    float gsK = gGsPud * (0.06 + 0.94 * gsFr) + (1.0 - gGsPud) * gGsWet * gsFr * 0.35;
    outgoingLight = mix(outgoingLight, gsSky, clamp(gsK, 0.0, 0.92));
  }
#include <opaque_fragment>`,
      );
    sh.fragmentShader = fs;
  };
  const key = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => key() + `gs|${patch}|${vary}|${noTile}|${dk}|${pud}|${psz}|${mask}|${useSky}`;
  mat.needsUpdate = true;
  return mat;
}

/* ------------------------------ retrorrefletor ------------------------------ */
const RETRO_N = 4;
/** faróis que acendem os retrorrefletores: posição no mundo + força em w (0 = apagado), e direção do facho */
export const retroLights = {
  uRetP: { value: Array.from({ length: RETRO_N }, () => new THREE.Vector4()) },
  uRetD: { value: Array.from({ length: RETRO_N }, () => new THREE.Vector3(0, 0, 1)) },
};
/** liga/atualiza o farol `i` (0..3); `power` 0 apaga. O seu veículo é o 0; os outros são o trânsito mais perto. */
export function setRetroLight(i: number, pos: THREE.Vector3, dir: THREE.Vector3, power: number): void {
  if (i < 0 || i >= RETRO_N) return;
  retroLights.uRetP.value[i].set(pos.x, pos.y, pos.z, power);
  retroLights.uRetD.value[i].copy(dir).normalize();
}
export const RETRO_GLSL = /* glsl */ `
uniform vec4 uRetP[${RETRO_N}]; uniform vec3 uRetD[${RETRO_N}];
float gfxRetro(vec3 p) {
  vec3 V = normalize(cameraPosition - p);
  float k = 0.0;
  for (int i = 0; i < ${RETRO_N}; i++) {
    if (uRetP[i].w < 0.01) continue;
    vec3 L = uRetP[i].xyz - p; float d = length(L); L /= d;
    // devolve para a fonte: só brilha para quem olha de perto do farol
    float back = exp(-(1.0 - max(dot(L, V), 0.0)) * 55.0);
    float cone = smoothstep(0.8, 0.965, dot(-L, uRetD[i]));
    k += back * cone * uRetP[i].w * 3.2 / (1.0 + d * d / 2600.0);
  }
  return k;
}`;
/** acrescenta o brilho de retrorrefletor a um material com luz; `mask` = trecho GLSL 0..1 (padrão: tudo) */
export function retro<T extends THREE.Material>(mat: T, mask = '1.0'): T {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    Object.assign(sh.uniforms, retroLights);
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vRetW;\nvoid main() {').replace(
      '#include <project_vertex>',
      `#include <project_vertex>
  {
    vec4 rtP = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
    rtP = instanceMatrix * rtP;
    #endif
    vRetW = (modelMatrix * rtP).xyz;
  }`,
    );
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${RETRO_GLSL}\nvarying vec3 vRetW;\nvoid main() {`)
      .replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * gfxRetro(vRetW) * (${mask});\n#include <opaque_fragment>`);
  };
  const key = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => key() + '|retro|' + mask;
  mat.needsUpdate = true;
  return mat;
}
