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
import type { GpuParticles } from './particles';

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

/** luzes que riscam o piso molhado (farol de quem vem, poste, letreiro): até 4, as mais próximas da câmera */
const GLIGHT_N = 4;
export const groundLights = {
  uGlP: { value: Array.from({ length: GLIGHT_N }, () => new THREE.Vector4()) },
  uGlC: { value: Array.from({ length: GLIGHT_N }, () => new THREE.Color(1, 0.93, 0.8)) },
};
/** luz `i` (0..3) em `pos` do mundo; `power` 0 apaga. O farol do PRÓPRIO veículo não risca o chão para quem dirige: não registre. */
export function setGroundLight(i: number, pos: { x: number; y: number; z: number }, color: THREE.ColorRepresentation, power: number): void {
  if (i < 0 || i >= GLIGHT_N) return;
  groundLights.uGlP.value[i].set(pos.x, pos.y, pos.z, power);
  groundLights.uGlC.value[i].set(color);
}

export interface TrackOptions {
  /** expressão GLSL (fragmento) da distância lateral ao eixo da pista em metros, ex.: 'vGsW.x - 70.0' ou o varying da sua pista */
  lat: string;
  /** distância ao longo da pista em metros (padrão: 'vGsW.z') */
  along?: string;
  /** as mesmas duas no vértice, se forem diferentes (só para `mud.displace`) */
  latV?: string;
  alongV?: string;
  /** onde as rodas passam, em metros a partir do eixo (até 4) */
  at: number[];
  /** largura da trilha em metros (padrão 0,7 no asfalto e 0,62 no barro) */
  width?: number;
}
export interface MudOptions {
  /** fundo do sulco quando encharcado, em metros (padrão 0,16) */
  rut?: number;
  /** terra seca, barro molhado e água barrenta */
  color?: THREE.ColorRepresentation;
  wetColor?: THREE.ColorRepresentation;
  water?: THREE.ColorRepresentation;
  /** desloca os vértices de verdade (a malha precisa de vértices no sulco: veja `mudLateral`; y local = para cima) */
  displace?: boolean;
}
export interface GroundSurfaceOptions {
  /** de quanto em quanto metro a variação larga muda (padrão 9) */
  patch?: number;
  /** força da variação larga de claro/escuro, 0..1 (padrão 0,16) */
  vary?: number;
  /** leitura sem ladrilho (padrão: ligada do nível 1 para cima) */
  noTile?: boolean;
  /** quanto o molhado escurece (asfalto 0,45; concreto 0,3) */
  darken?: number;
  /** fração do piso que vira poça quando encharcado, 0..1 (padrão 0,28; 0 = só brilho molhado) */
  puddles?: number;
  /** tamanho das poças em metros (padrão 3,2) */
  puddleSize?: number;
  /** trecho GLSL 0..1 que diz onde o remendo vale (ex.: só no asfalto de um terreno misturado) */
  mask?: string;
  /** Trilhas de pneu: no asfalto ficam mais lisas e escuras e juntam água primeiro; no barro viram sulco. */
  tracks?: TrackOptions;
  /**
   * Estrada de terra que vai do seco com poeira ao barral conforme `state.wet`: escurece em manchas, o sulco
   * afunda, a água enche o sulco de baixo para cima e a lama brilha. A cor vem daqui (a textura do material
   * não entra): use um material liso (`mudMaterial`). Precisa de `tracks`. Mesma conta na CPU: `mudProfile`.
   */
  mud?: MudOptions;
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
/** relevo a partir de uma altura em metros calculada no fragmento (derivadas de tela) */
const BUMP_GLSL = /* glsl */ `
vec3 gsBump(vec3 N, float h){
  vec3 p = -vViewPosition; vec3 dpx = dFdx(p); vec3 dpy = dFdy(p);
  float hx = dFdx(h); float hy = dFdy(h);
  vec3 r1 = cross(dpy, N); vec3 r2 = cross(N, dpx);
  float det = dot(dpx, r1);
  return normalize(abs(det) * N - sign(det) * (hx * r1 + hy * r2));
}
`;

/* ---- forma larga do barro: só senos e exponenciais, para a CPU (física da roda) dar o MESMO número da GPU ---- */
const MUD_BERM = 1.55;
const mudPhase = (i: number): [number, number] => [i * 2.3 + 0.7, i * 4.1 + 1.9];
const glf = (v: number): string => (Number.isInteger(v) ? v.toFixed(1) : String(+v.toFixed(5)));
function mudGlsl(at: number[], hw: number, rut: number): string {
  const tr = at
    .slice(0, 4)
    .map((c, i) => {
      const [p, q] = mudPhase(i);
      return `{ float d = (lat - (${glf(c)}) - 0.3 * sin(al * 0.071 + ${glf(p)}) - 0.16 * sin(al * 0.193 + ${glf(q)})) / ${glf(hw)}; tr = max(tr, exp(-d * d * 2.2)); float b = abs(d) - ${glf(MUD_BERM)}; berm = max(berm, exp(-b * b * 4.5)); }`;
    })
    .join('\n  ');
  return /* glsl */ `
// x = altura do barro (m), y = lâmina d'água por cima (m), z = trilha 0..1, w = umidade local 0..1
vec4 gsMud(float lat, float al, float wet){
  float bog = 0.5 + 0.5 * sin(al * 0.037 + 1.3) * sin(al * 0.0113 + 0.4);
  float wl = clamp(wet * (0.75 + 0.6 * bog), 0.0, 1.0);
  float D = ${glf(rut)} * (0.22 + 0.78 * wl) * (0.6 + 0.4 * bog);
  float tr = 0.0; float berm = 0.0;
  ${tr}
  float pot = max(0.0, sin(al * 0.31 + lat * 0.7) * sin(al * 0.13 - lat * 1.9) - 0.6) * 2.5;
  float h = D * (-tr + 0.3 * berm * (1.0 - tr)) - 0.07 * wl * pot * (1.0 - tr);
  float level = -D * (1.0 - 0.8 * smoothstep(0.4, 1.0, wl));
  return vec4(h, max(0.0, level - h), tr, wl);
}
`;
}
export interface MudSample {
  /** altura do barro em relação à pista seca e plana (m, negativa no sulco) */
  h: number;
  /** lâmina d'água por cima do barro (m) */
  water: number;
  /** 0..1: quanto o ponto está dentro de uma trilha */
  track: number;
  /** umidade local 0..1 (atoleiro = trechos onde passa de 0,8) */
  wet: number;
}
/**
 * A mesma forma do barro na CPU, para a física (quanto a roda afunda, onde tem água, onde atola).
 * `lat`/`along` em metros como nas `tracks`; `wet` = `state.wet.value`.
 */
export function mudProfile(lat: number, along: number, wet: number, o: { at: number[]; width?: number; rut?: number }, out: MudSample = { h: 0, water: 0, track: 0, wet: 0 }): MudSample {
  const hw = (o.width ?? 0.62) / 2;
  const rut = o.rut ?? 0.16;
  const bog = 0.5 + 0.5 * Math.sin(along * 0.037 + 1.3) * Math.sin(along * 0.0113 + 0.4);
  const wl = Math.min(1, Math.max(0, wet * (0.75 + 0.6 * bog)));
  const D = rut * (0.22 + 0.78 * wl) * (0.6 + 0.4 * bog);
  let tr = 0;
  let berm = 0;
  for (let i = 0; i < o.at.length && i < 4; i++) {
    const [p, q] = mudPhase(i);
    const d = (lat - o.at[i] - 0.3 * Math.sin(along * 0.071 + p) - 0.16 * Math.sin(along * 0.193 + q)) / hw;
    tr = Math.max(tr, Math.exp(-d * d * 2.2));
    const b = Math.abs(d) - MUD_BERM;
    berm = Math.max(berm, Math.exp(-b * b * 4.5));
  }
  const pot = Math.max(0, Math.sin(along * 0.31 + lat * 0.7) * Math.sin(along * 0.13 - lat * 1.9) - 0.6) * 2.5;
  const h = D * (-tr + 0.3 * berm * (1 - tr)) - 0.07 * wl * pot * (1 - tr);
  const t = Math.min(1, Math.max(0, (wl - 0.4) / 0.6));
  const level = -D * (1 - 0.8 * t * t * (3 - 2 * t));
  out.h = h;
  out.water = Math.max(0, level - h);
  out.track = tr;
  out.wet = wl;
  return out;
}
/**
 * Posições laterais (m) para cortar a malha de uma estrada de terra de modo que o sulco tenha vértices:
 * bordas em ±half, uma coluna a cada ~`step` fora das trilhas e a cada ~10 cm dentro delas (com folga para a trilha serpentear).
 */
export function mudLateral(half: number, at: number[], width = 0.62, step = 0.6): number[] {
  const out: number[] = [];
  const near = (x: number): boolean => at.some((c) => Math.abs(x - c) < width * 1.15 + 0.5);
  let x = -half;
  while (x < half) {
    out.push(x);
    x += near(x) ? 0.1 : Math.min(step, Math.max(0.1, Math.min(...at.map((c) => Math.abs(x - c))) - width * 1.15 - 0.5 + 0.1));
  }
  out.push(half);
  return out;
}
/** material liso certo para o barro em cada nível (a cor e o relevo vêm do `groundSurface({ mud })`) */
export function mudMaterial(q: GfxQ): THREE.MeshStandardMaterial | THREE.MeshLambertMaterial {
  return q.pbr ? new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 }) : new THREE.MeshLambertMaterial({ color: 0xffffff });
}

/**
 * Remenda um material de piso: sem repetição + molhado/poça com o céu de verdade (+ trilha de pneu e barro).
 * `sky` pode ser null (sem tabela do céu: a poça usa a cor do ambiente da cena).
 */
export function groundSurface<T extends THREE.Material>(mat: T, q: GfxQ, sky: Sky | null, state: GroundState, o: GroundSurfaceOptions = {}): T {
  const prev = mat.onBeforeCompile;
  const patch = o.patch ?? 9;
  const vary = o.vary ?? 0.16;
  const mud = o.mud ?? null;
  const noTile = (o.noTile ?? true) && q.tier >= 1 && !mud;
  const dk = o.darken ?? 0.45;
  const pud = o.puddles ?? 0.28;
  const psz = o.puddleSize ?? 3.2;
  const mask = o.mask ?? '1.0';
  const std = (mat as unknown as THREE.MeshStandardMaterial).isMeshStandardMaterial === true;
  const useSky = !!sky;
  const shade = useSky && q.tier >= 2;
  const tr = o.tracks ?? null;
  const at = (tr?.at ?? []).slice(0, 4);
  const hw = (tr?.width ?? (mud ? 0.62 : 0.7)) / 2;
  const rut = mud?.rut ?? 0.16;
  const cDry = new THREE.Color(mud?.color ?? '#b47c52');
  const cWet = new THREE.Color(mud?.wetColor ?? '#4a2a1b');
  const cWat = new THREE.Color(mud?.water ?? '#8d6340');
  const v3 = (c: THREE.Color): string => `vec3(${glf(c.r)}, ${glf(c.g)}, ${glf(c.b)})`;
  const f = glf;
  const trCode = at.map((c, i) => `{ float d = (gsLat - (${f(c)}) - 0.05 * sin(gsAl * 0.05 + ${f(i * 1.9)})) / ${f(hw)}; gsTr = max(gsTr, exp(-d * d * 2.2)); }`).join('\n    ');
  const key0 = JSON.stringify([patch, vary, noTile, dk, pud, psz, mask, useSky, shade, tr, mud, hw]);
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uGsWet = state.wet;
    sh.uniforms.uGsRain = state.rain;
    sh.uniforms.uGsT = state.time;
    sh.uniforms.uGlP = groundLights.uGlP;
    sh.uniforms.uGlC = groundLights.uGlC;
    if (sky) {
      for (const n of ['uLut', 'uSunAz', 'uExposure', 'uNightZen', 'uNightHor', 'uNight'] as const) sh.uniforms[n] = sky.uniforms[n];
      sh.uniforms.uGsSun = sky.uniforms.uSunDir;
      sh.uniforms.uGsSunC = sky.uniforms.uSunGlow;
      sh.uniforms.uGsCloud = sky.uniforms.uNoise;
      sh.uniforms.uGsWind = sky.uniforms.uWindOff;
      sh.uniforms.uGsCover = sky.uniforms.uCover;
      sh.uniforms.uGsCDens = sky.uniforms.uCloudDensity;
      sh.uniforms.uGsStorm = sky.uniforms.uStorm;
      sh.uniforms.uGsCLit = sky.uniforms.uCloudLit;
      sh.uniforms.uGsCShade = sky.uniforms.uCloudShade;
    }
    const disp = !!mud?.displace && !!tr;
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', `varying vec3 vGsW;\n${disp ? 'uniform float uGsWet;\n' + mudGlsl(at, hw, rut) : ''}\nvoid main() {`)
      .replace(
        '#include <begin_vertex>',
        disp
          ? `#include <begin_vertex>
  {
    vGsW = (modelMatrix * vec4(transformed, 1.0)).xyz;
    vec4 gm = gsMud(${tr!.latV ?? tr!.lat}, ${tr!.alongV ?? tr!.along ?? 'vGsW.z'}, uGsWet);
    transformed.y += gm.x + gm.y;
  }`
          : '#include <begin_vertex>',
      )
      .replace(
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
      `${useSky ? SKY_LUT_GLSL + '\nuniform vec3 uGsSun; uniform vec3 uGsSunC; uniform sampler2D uGsCloud; uniform vec2 uGsWind; uniform float uGsCover; uniform float uGsCDens; uniform float uGsStorm; uniform vec3 uGsCLit; uniform vec3 uGsCShade;' : ''}
${NOISE_GLSL}${NOTILE_GLSL}${mud ? BUMP_GLSL + mudGlsl(at, hw, rut) : ''}
uniform float uGsWet; uniform float uGsRain; uniform float uGsT; uniform vec4 uGlP[${GLIGHT_N}]; uniform vec3 uGlC[${GLIGHT_N}]; varying vec3 vGsW;
float gGsK = 0.0; float gGsWet = 0.0; float gGsPud = 0.0; float gGsM = 1.0; float gGsTr = 0.0; float gGsH = 0.0; float gGsGloss = 0.0;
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
    const surface = mud
      ? `
    // ---- estrada de terra: seca com poeira → barral ----
    vec4 gm = gsMud(gsLat, gsAl, uGsWet);
    float wl = gm.w;
    gGsTr = gm.z * gGsM;
    float n1 = gsN(vGsW.xz * 1.7); float n2 = gsN(vGsW.xz * 6.5 + 3.0); float n3 = gsN(vGsW.xz * 23.0 + 7.0);
    // torrão: grosso e mole quando molha, miúdo quando seca; a trilha é compactada (mais lisa)
    float clod = (n1 - 0.5) * 0.045 + (n2 - 0.5) * 0.026 * (0.4 + 0.9 * wl) + (n3 - 0.5) * 0.007;
    // marca do pneu no barro mole (some no seco e debaixo d'água)
    float tread = sin(gsAl * 21.0 + sin(gsLat * 11.0) * 1.2) * gm.z * 0.011 * smoothstep(0.1, 0.4, wl);
    float micro = clod * (1.0 - 0.65 * gm.z) + tread;
    // água parada: o relevo miúdo fura a lâmina na beira (ilhotas de barro), o meio é liso
    float wd = gm.y - micro;
    gGsPud = smoothstep(0.0, 0.012, wd) * gGsM;
    gGsH = (gm.x + micro + max(wd, 0.0)) * gGsM;
    // umidade em manchas: o sulco é o primeiro a molhar e o último a secar
    float damp = smoothstep(0.1, 0.62, wl + (n1 - 0.5) * 0.4 * smoothstep(0.02, 0.3, wl) + gm.z * 0.22 * smoothstep(0.03, 0.2, wl));
    vec3 dryC = ${v3(cDry)} * (0.92 + 0.2 * (n1 - 0.5) + 0.14 * (n3 - 0.5) + 0.1 * (gGsK - 0.5));
    // seco: trilha batida mais clara e lisa, poeira solta amontoada fora dela
    dryC *= 1.0 + 0.13 * gm.z;
    vec3 wetC = ${v3(cWet)} * (0.8 + 0.4 * n2);
    vec3 mudC = mix(dryC, wetC, damp);
    mudC *= 1.0 - 0.3 * gm.z * damp;
    // água barrenta: rasa deixa ver o fundo, funda é café com leite
    mudC = mix(mudC, ${v3(cWat)} * (0.62 + 0.2 * n1), gGsPud * (0.3 + 0.7 * smoothstep(0.0, 0.05, wd)));
    diffuseColor.rgb = mix(diffuseColor.rgb, mudC, gGsM);
    gGsGloss = damp * (0.55 + 0.45 * n2) * (1.0 - gGsPud) * gGsM;`
      : `
    // ---- piso duro (asfalto, calçada): trilha polida, molhado, poça ----
    diffuseColor.rgb *= 1.0 - 0.2 * gGsTr;
    if (gGsWet > 0.002) {
      // poça: onde o ruído largo é "baixo" e primeiro na trilha do pneu; cresce com o molhado, borda irregular
      float pn = gsN(vGsW.xz / ${f(psz)} + 3.1) * 0.6 + gsN(vGsW.xz / ${f(psz * 0.31)} + 9.7) * 0.3 + gsN(vGsW.xz * 2.3 + 1.3) * 0.1;
      gGsPud = smoothstep(${f(1 - pud)}, ${f(1 - pud + 0.2)}, pn + gGsTr * 0.2 + (gGsWet - 1.0) * 0.5) * step(0.25, gGsWet);
      diffuseColor.rgb *= 1.0 - ${f(dk)} * gGsWet * (1.0 + 0.25 * gGsPud);
    }
    gGsGloss = gGsWet * 0.7 * (1.0 - gGsPud);`;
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
    float gsLat = ${tr ? tr.lat : '0.0'}; float gsAl = ${tr?.along ?? 'vGsW.z'}; float gsTr = 0.0;
    ${mud ? '' : trCode}
    gGsTr = gsTr * gGsM;${surface}
  }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
  ${mud ? 'normal = gsBump(normal, gGsH);' : '// filme d\'água e trilha polida tiram parte do relevo miúdo; poça é plana\n  normal = normalize(mix(normal, nonPerturbedNormal, max(gGsPud * 0.95, min(0.85, gGsWet * 0.45 + gGsTr * 0.5))));'}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        mud
          ? '#include <roughnessmap_fragment>\n  roughnessFactor = mix(mix(roughnessFactor, 0.26, gGsGloss), 0.05, gGsPud);'
          : '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor * (1.0 - 0.3 * gGsTr) * (1.0 - 0.3 * gGsWet), 0.06, gGsPud);',
      )
      .replace(
        '#include <opaque_fragment>',
        `if (gGsWet > 0.002) {
    vec3 gsNrm = normalize(normal);
    vec3 gsV = normalize(vViewPosition);
    // Fresnel: o do filme d'água (liso por cima) e o do relevo miúdo
    float gsFrF = pow(1.0 - clamp(dot(gsV, normalize(nonPerturbedNormal)), 0.0, 1.0), 5.0);
    float gsFrN = pow(1.0 - clamp(dot(gsV, gsNrm), 0.0, 1.0), 5.0);
    float gsFr = mix(gsFrF, gsFrN, ${mud ? '0.7' : '0.2'});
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
    vec3 gsNw = inverseTransformDirection(gsNrm, viewMatrix);
    vec3 gsUp = normalize(mix(gsNw, vec3(0.0, 1.0, 0.0), max(gGsPud, ${mud ? '0.25' : '0.75'})) + vec3(gsRp.x * 0.22, 0.0, gsRp.y * 0.22));
    vec3 gsR = reflect(-gsVw, gsUp);
    gsR.y = abs(gsR.y);
    ${
      useSky
        ? `vec3 gsRs = normalize(vec3(gsR.x, max(gsR.y, 0.03), gsR.z));
    vec3 gsSky = skyLut(gsRs);
    { // nuvens no reflexo: a mesma camada 2D do céu barato
      float cy = gsRs.y;
      vec2 cu = gsRs.xz / (cy + 0.07);
      vec2 cp = cu * 0.085 + uGsWind;
      float cn = texture2D(uGsCloud, cp).r;
      float cth = mix(0.78, 0.12, uGsCover);
      float cd = smoothstep(cth, cth + 0.26, cn);
      ${
        shade
          ? `vec2 csu = uGsSun.xz / (max(uGsSun.y, 0.0) + 0.07); vec2 cl = csu - cu; cl /= max(length(cl), 1.6);
      float csh = clamp(0.62 + (cn - texture2D(uGsCloud, cp + cl * 0.022).r) * 3.2, 0.0, 1.0);`
          : 'float csh = 0.62;'
      }
      float cthick = smoothstep(cth, cth + 0.5, cn);
      csh *= mix(1.0, 0.4, cthick * (0.55 + 0.45 * uGsStorm));
      vec3 cc = mix(uGsCShade, uGsCLit, csh) * (1.0 - 0.5 * uGsStorm * (0.4 + 0.6 * cthick));
      cc = mix(cc, gsSky, exp(-cy * 7.0) * 0.8);
      gsSky = mix(gsSky, cc, cd * clamp(uGsCDens, 0.0, 1.0) * smoothstep(0.004, 0.09, cy));
    }
    float gsSd = max(dot(gsR, normalize(uGsSun)), 0.0);
    // sol: disco na poça, clarão largo no piso só molhado (pista contra o sol baixo ofusca)
    gsSky += uGsSunC * (pow(gsSd, 420.0) * 2.5 * gGsPud + pow(gsSd, 28.0) * (0.25 + 1.4 * gsFr) * gGsGloss);`
        : 'vec3 gsSky = ambientLightColor * 1.4 + vec3(0.02);'
    }
    // luzes registradas em setGroundLight: risco comprido no molhado (estreito de lado, longo na direção de quem olha)
    vec3 gsLi = vec3(0.0);
    for (int li = 0; li < ${GLIGHT_N}; li++) {
      if (uGlP[li].w < 0.01) continue;
      vec3 lv = uGlP[li].xyz - vGsW; float ld = length(lv); vec3 ln = lv / ld;
      float daz = 1.0 - dot(normalize(gsR.xz), normalize(ln.xz));
      float del = gsR.y - ln.y;
      float ls = exp(-daz / mix(0.006, 0.0012, gGsPud)) * exp(-del * del / mix(0.16, 0.004, gGsPud));
      gsLi += uGlC[li] * ls * uGlP[li].w / (1.0 + ld * ld / 900.0);
    }
    // meio da poça: espelho (no rasante reflete quase tudo); borda da poça e piso só molhado: brilho fraco
    float gsMir = gGsPud * gGsPud;
    float gsK = gsMir * (0.1 + 0.9 * pow(gsFrF, 0.7)) + (1.0 - gsMir) * (gGsGloss + 0.5 * gGsPud) * (0.03 + 0.55 * gsFr);
    outgoingLight = mix(outgoingLight, gsSky, clamp(gsK, 0.0, 0.94));
    outgoingLight += gsLi * (gsMir * (1.5 + 2.5 * gsFrF) + (1.0 - gsMir) * (gGsGloss + 0.5 * gGsPud) * (0.6 + 1.2 * gsFr));
  }
#include <opaque_fragment>`,
      );
    sh.fragmentShader = fs;
  };
  const key = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => key() + 'gs|' + key0;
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

/* ------------------------------ roda na terra ------------------------------ */
const _spray = new WeakMap<object, number>();
/**
 * O que a roda levanta numa estrada de terra, por roda e por quadro: poeira clara quando seca (cresce com a
 * velocidade e fica no ar), torrão e respingo de lama quando molhada. `key` = qualquer objeto da roda (guarda o
 * acumulador); `dir` = para onde o veículo anda; `slip` 0..1 = patinando (joga mais barro para trás).
 */
export function wheelSpray(fx: GpuParticles, key: object, p: { x: number; y: number; z: number }, dir: { x: number; z: number }, speed: number, wet: number, dt: number, o: { slip?: number; dust?: THREE.ColorRepresentation; mud?: THREE.ColorRepresentation } = {}): void {
  const slip = o.slip ?? 0;
  const dry = Math.max(0, 1 - wet * 2.2);
  const v = Math.abs(speed);
  const rate = dry * Math.min(v, 25) * 0.9 + (1 - dry) * (Math.min(v, 14) * 0.35 + slip * 9) * Math.min(1, wet * 1.6);
  let t = (_spray.get(key) ?? 0) + rate * dt;
  const back = { x: -dir.x, y: 0.5, z: -dir.z };
  while (t >= 1) {
    t -= 1;
    if (dry > 0.05 && Math.random() < dry) fx.burst('dust', { x: p.x, y: p.y + 0.15, z: p.z }, { count: 2, size: 1.1 + v * 0.07, speed: 0.6 + v * 0.12, dir: back, dirK: 0.5, life: 1.6 + v * 0.05, color: o.dust ?? '#c9a17c' });
    else fx.burst('debris', { x: p.x, y: p.y + 0.1, z: p.z }, { count: 2 + Math.round(slip * 4), size: 0.09 + 0.08 * Math.random(), speed: 1.5 + v * 0.25 + slip * 4, dir: back, dirK: 0.75, life: 0.7, color: o.mud ?? '#4a3323' });
  }
  _spray.set(key, t);
}
