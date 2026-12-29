/* ============================================================
 *  gfx/glass — VIDRO MOLHADO de verdade (para-brisa, vidro de porta, retrovisor) e ESPELHO RETROVISOR.
 *
 *  Cada vidro tem um MAPA DE ÁGUA pequeno (128 a 256 px, simulado na GPU a 20 Hz, RGBA8):
 *    R = água grossa (gota): a chuva carimba gotas, a gota que passa do que o vidro segura ESCORRE na
 *        direção de gravidade + vento da velocidade, engole as que encontra e deixa um rastro de contas;
 *    G = umidade fina (garoa/orvalho): cresce com a chuva, some onde a gota passa (risco limpo).
 *  Limpador: varre o setor entre o ângulo anterior e o atual (arco real da palheta), deixa filete na
 *  borda de fora e uma linha de água onde a palheta para e volta. Vidro de porta: a parte que entrou na
 *  porta perde as gotas grossas (borracha) e fica só com umidade fina em degradê; a chuva pinga de novo.
 *  Embaçado é por dentro: sobe com chuva/frio e o ar limpa de baixo para cima.
 *
 *  Desenho por nível:
 *    Mínimo/Baixo: gota desenhada como lente (céu embaixo, chão em cima, brilho), sem ler a tela;
 *    Médio/Alto: refração por deslocamento da imagem do quadro anterior (`glassCapture` depois do render).
 *  Espelho: o mesmo vidro com `back` = textura do retrovisor (`Mirrors`), em todos os níveis.
 *
 *  Custo por vidro: 1 passe de simulação do tamanho do mapa a cada 1/20 s (16 a 65 mil pixels) + 1 desenho;
 *  o material lê o mapa 5 vezes por pixel (3 no Mínimo) e a tela 1 vez (só Médio/Alto).
 * ============================================================ */
import * as THREE from 'three';
import type { GfxQ } from './quality';
import type { Sky } from './sky';

const HASH = /* glsl */ `
float gh(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;
const QUAD_VS = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const SIM_FS = /* glsl */ `
precision highp float;
${HASH}
uniform sampler2D tPrev; uniform vec2 uTexel; uniform float uTick; uniform float uRain; uniform vec2 uFlow; uniform float uAspect;
uniform vec4 uWipP[2]; uniform vec4 uWipA[2]; uniform vec2 uWin; uniform float uDry; uniform float uPx; uniform float uDrop;
varying vec2 vUv;
// o vidro segura a gota até este tanto (varia de ponto a ponto); passou disso ela corre
float stick(vec2 t){ return 0.34 + 0.3 * gh(t * 0.37 + 11.0); }
// o que a gota que corre deixa para trás: um filme fino e, de vez em quando, uma conta
float leave(vec2 t){ return gh(t + 5.3) > 0.84 ? 0.3 : 0.05; }
// 0 = desce reto, ±1 = desvia (o caminho serpenteia em trechos)
float lateral(vec2 t){ float h = gh(floor(t * 0.5) + floor(uTick / 5.0) * 7.0); return h < 0.2 ? -1.0 : (h > 0.8 ? 1.0 : 0.0); }
// quanto sai desta célula neste passo (faixas ao longo do fluxo andam juntas: a gota não se desfaz)
float outflow(vec2 t, float w, vec2 perp, float pr){
  if (w <= stick(t)) return 0.0;
  return max(w - leave(t), 0.0) * step(gh(vec2(floor(dot(t, perp) / 5.0), uTick * 1.7)), pr);
}
void main(){
  vec2 t = floor(vUv / uTexel);
  vec2 size = floor(1.0 / uTexel + 0.5);
  vec4 c = texture2D(tPrev, vUv);
  float w = c.r; float m = c.g;
  float fl = length(uFlow);
  float moved = 0.0;
  if (fl > 0.02) {
    vec2 dir = uFlow / fl; vec2 perp = vec2(-dir.y, dir.x);
    float pr = clamp(fl * 1.6, 0.0, 1.0);
    float o = outflow(t, w, perp, pr);
    w -= o; moved += o;
    for (int k = -1; k <= 1; k++) {
      vec2 off = floor(dir + perp * float(k) * 0.9 + 0.5);
      if (off == vec2(0.0)) continue;
      vec2 s = t - off;
      if (s.x < 0.0 || s.y < 0.0 || s.x >= size.x || s.y >= size.y) continue;
      if (lateral(s) != float(k)) continue;
      float ws = texture2D(tPrev, (s + 0.5) * uTexel).r;
      float i = outflow(s, ws, perp, pr);
      w += i; moved += i;
    }
  }
  // chuva: gotas carimbadas, com tamanho em METROS (uPx = texels por metro): grade de 6 cm, uma gota por
  // célula com probabilidade ~chuva; raio de 8 a 28 mm (maior que a de verdade, para ler no celular; as
  // grandes já nascem correndo)
  if (uRain > 0.001) {
    float cs = max(4.0, 0.06 * uPx);
    vec2 cell = floor(t / cs);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 cc = cell + vec2(float(i), float(j));
      float h = gh(cc + uTick * 3.1);
      if (h > uRain * 0.011) continue;
      vec2 ctr = (cc + vec2(gh(cc + uTick), gh(cc.yx + uTick + 5.0))) * cs;
      float sz = pow(gh(cc - uTick), 2.0);
      float r = max(1.0, (0.008 + 0.02 * sz) * uDrop * uPx);
      w += (0.5 + 0.5 * sz) * smoothstep(r, r * 0.35, length(t + 0.5 - ctr));
    }
    m += uRain * 0.01;
  }
  // a gota que passa limpa a umidade fina (risco limpo no vidro orvalhado)
  m *= 1.0 - min(1.0, moved * 6.0) * 0.7;
  // limpador: varre o setor entre o ângulo anterior e o atual
  vec2 q = vUv * vec2(uAspect, 1.0);
  for (int i = 0; i < 2; i++) {
    vec4 P = uWipP[i]; vec4 A = uWipA[i];
    if (P.w <= 0.0) continue;
    vec2 d = q - P.xy * vec2(uAspect, 1.0);
    float r = length(d); float a = atan(d.y, d.x);
    if (r < P.z || r > P.w) continue;
    float a0 = min(A.x, A.y); float a1 = max(A.x, A.y);
    if (a1 - a0 > 1e-4 && a >= a0 - 0.02 && a <= a1 + 0.02) {
      w = 0.0; m = min(m, 0.03);
      // filete na borda de fora do arco
      if (P.w - r < uTexel.y * 1.6) w = 0.2 + 0.3 * gh(t + 3.0);
    }
    // onde a palheta para e volta fica a linha de água que ela vinha empurrando
    if (A.z > 0.5 && abs(a - A.y) * r < uTexel.y * 1.1) w = max(w, 0.24 + 0.4 * gh(t + 9.0));
  }
  // vidro de porta: o que entrou na porta passa pela borracha (sai a gota grossa, fica umidade fina em degradê)
  if (vUv.y < uWin.y) {
    w = 0.0;
    m = min(m, (0.1 + 0.32 * smoothstep(0.0, max(uWin.y, 0.01), vUv.y)) * (0.75 + 0.5 * gh(t * 0.71)));
  }
  w -= uDry; m -= uDry * 0.6;
  // 8 bits: arredonda sorteando, para mudança pequena (secar, garoa) não sumir no arredondamento
  float rnd = gh(t + uTick * 0.37) * 0.996 + 0.002;
  w = floor(clamp(w, 0.0, 1.0) * 255.0 + rnd) / 255.0;
  m = floor(clamp(m, 0.0, 1.0) * 255.0 + rnd) / 255.0;
  gl_FragColor = vec4(w, m, 0.0, 1.0);
}`;

const GLASS_VS = /* glsl */ `
varying vec2 vUv; varying vec3 vWp; varying vec3 vWn;
void main(){
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWp = wp.xyz; vWn = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const GLASS_FS = /* glsl */ `
${HASH}
uniform sampler2D tWater; uniform vec2 uTexel; uniform float uAspect; uniform vec2 uFog; uniform float uTime;
uniform vec3 uSkyC; uniform vec3 uGndC; uniform vec3 uSunC; uniform float uTint; uniform float uLens;
#if REFRACT == 1
uniform sampler2D tScene; uniform vec2 uRes;
#endif
#if BACK == 1
uniform sampler2D tBack; uniform float uBackK;
#endif
varying vec2 vUv; varying vec3 vWp; varying vec3 vWn;
void main(){
  vec4 c = texture2D(tWater, vUv);
  #if TAPS == 5
  float gx = texture2D(tWater, vUv + vec2(uTexel.x, 0.0)).r - texture2D(tWater, vUv - vec2(uTexel.x, 0.0)).r;
  float gy = texture2D(tWater, vUv + vec2(0.0, uTexel.y)).r - texture2D(tWater, vUv - vec2(0.0, uTexel.y)).r;
  #else
  float gx = (texture2D(tWater, vUv + vec2(uTexel.x, 0.0)).r - c.r) * 2.0;
  float gy = (texture2D(tWater, vUv + vec2(0.0, uTexel.y)).r - c.r) * 2.0;
  #endif
  // gota grossa: borda nítida a partir do mapa suave; a inclinação da lente é o gradiente
  float drop = smoothstep(0.17, 0.27, c.r);
  vec2 lens = -vec2(gx, gy) * uLens;
  #if TAPS == 5
  // contas miúdas (umidade fina): célula com uma gota cada, aparecem conforme G
  vec2 mc = vUv * vec2(uAspect, 1.0) * 46.0;
  vec2 mi = floor(mc); vec2 mf = fract(mc) - 0.5;
  float mh = gh(mi);
  vec2 mo = (vec2(gh(mi + 3.0), gh(mi + 7.0)) - 0.5) * 0.5;
  float mr = 0.1 + 0.22 * gh(mi + 13.0);
  float md = length(mf - mo);
  float micro = smoothstep(mr, mr * 0.55, md) * step(1.0 - c.g * 0.92, mh) * (1.0 - drop);
  #else
  // Mínimo: sem as contas miúdas (conta por pixel no vidro inteiro); a umidade fina é só o véu
  float micro = 0.0; vec2 mf = vec2(0.0); vec2 mo = vec2(0.0); float mr = 1.0;
  #endif
  float wet = drop;
  vec3 V = normalize(cameraPosition - vWp);
  vec3 N = normalize(vWn); if (dot(N, V) < 0.0) N = -N;
  float fr = pow(1.0 - max(dot(N, V), 0.0), 4.0);
  // vidro seco: quase invisível, com o céu no ângulo rasante
  vec3 col = uSkyC * (0.5 + 0.5 * fr);
  float a = uTint + 0.3 * fr;
  #if BACK == 1
  vec2 bu = vec2(1.0 - vUv.x, vUv.y) + lens * 0.05 * wet;
  // espelho desligado (Mínimo): céu em cima e chão embaixo, no lugar da imagem
  vec3 bk = mix(mix(uGndC, uSkyC * 0.85, smoothstep(0.3, 0.55, vUv.y)), texture2D(tBack, bu).rgb, uBackK);
  col = bk * (0.9 - 0.25 * c.g) + uSkyC * 0.04; a = 1.0;
  #endif
  // umidade fina: véu leve e contas miúdas CLARAS (pontinho de luz, não sujeira escura)
  col = mix(col, uSkyC * 0.8, c.g * 0.22 * (1.0 - wet)); a = max(a, c.g * 0.1);
  float bead = micro * (0.55 + 0.45 * clamp((mf.y - mo.y) / mr, -1.0, 1.0));
  col += uSkyC * 0.3 * bead; a = max(a, bead * 0.3);
  if (wet > 0.01) {
    float ly = clamp(0.5 + lens.y * 0.9, 0.0, 1.0);
    #if BACK == 1
    vec3 dc = col;
    #elif REFRACT == 1
    // refração: a gota mostra a cena de cabeça para baixo (imagem do quadro anterior, já em sRGB)
    vec2 suv = gl_FragCoord.xy / uRes - lens * 0.06;
    vec3 dc = mix(mix(uSkyC * 1.05, uGndC, smoothstep(0.3, 0.7, ly)), pow(texture2D(tScene, clamp(suv, 0.002, 0.998)).rgb, vec3(2.2)) * 1.15, 0.55);
    #else
    // sem ler a tela: a gota é uma lente (o chão aparece em cima, o céu embaixo)
    // (o chão entra só de leve: de perto, uma gota escura parecia sujeira voando no céu)
    vec3 dc = mix(uSkyC * 1.05, mix(uSkyC, uGndC, 0.35), smoothstep(0.3, 0.7, ly));
    #endif
    // borda de cima escura e fina, meia-lua clara embaixo (a luz do céu que a gota junta) e um ponto de brilho
    float ll = length(lens);
    dc *= 1.0 - 0.3 * smoothstep(0.55, 1.1, ll) * smoothstep(-0.2, 0.5, lens.y);
    dc += uSkyC * 0.4 * smoothstep(0.25, 0.9, -lens.y);
    dc += (uSkyC * 0.4 + uSunC * 0.7) * smoothstep(0.75, 1.0, lens.y * 0.8 + lens.x * 0.6) * (1.0 - smoothstep(1.0, 1.4, ll));
    col = mix(col, dc, wet);
    #if REFRACT == 1 || BACK == 1
    a = mix(a, 1.0, wet);
    #else
    a = mix(a, 0.5, wet);
    #endif
  }
  // embaçado por dentro: o ar limpa de baixo para cima (frente irregular, mais alta no meio)
  if (uFog.x > 0.003) {
    float n = gh(floor(vUv * vec2(uAspect, 1.0) * 9.0)) * 0.08 + sin(vUv.x * 17.0 + uTime * 0.3) * 0.03;
    float clear = smoothstep(-0.1, 0.1, uFog.y * 1.45 - 0.2 - vUv.y - abs(vUv.x - 0.5) * 0.35 + n);
    float fa = uFog.x * (1.0 - clear) * 0.9;
    col = mix(col, uSkyC * 0.75 + vec3(0.12), fa); a = max(a, fa);
  }
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/* ------------------------------ cópia da tela (refração) ------------------------------ */
let frameTex: THREE.FramebufferTexture | null = null;
const _sz = new THREE.Vector2();
const _cc = new THREE.Color();
/**
 * Médio/Alto: chame UMA vez por quadro, depois de desenhar (`env.render()`), se houver vidro molhado na
 * cena. Guarda a imagem pronta para as gotas refratarem no quadro seguinte. Nos outros níveis não faz nada.
 */
export function glassCapture(renderer: THREE.WebGLRenderer, q: GfxQ): void {
  if (q.tier < 2) return;
  renderer.getDrawingBufferSize(_sz);
  if (!frameTex || frameTex.image.width !== _sz.x || frameTex.image.height !== _sz.y) {
    frameTex?.dispose();
    frameTex = new THREE.FramebufferTexture(_sz.x, _sz.y);
    frameTex.minFilter = frameTex.magFilter = THREE.LinearFilter;
    sceneU.value = frameTex;
  }
  const rt = renderer.getRenderTarget();
  if (rt) renderer.setRenderTarget(null);
  renderer.copyFramebufferToTexture(frameTex);
  if (rt) renderer.setRenderTarget(rt);
}
const sceneU: { value: THREE.Texture | null } = { value: null };
/** solta a cópia da tela (ao fechar o jogo) */
export function disposeGlass(): void {
  frameTex?.dispose();
  frameTex = null;
  sceneU.value = null;
  quad?.geometry.dispose();
  quad = null;
}

let quad: THREE.Mesh | null = null;
const simCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

export interface WetGlassOptions {
  quality: GfxQ;
  /** céu do ambiente (cor do reflexo e da lente); sem ele usa um cinza-azulado */
  sky?: Sky | null;
  /** largura e altura do vidro em metros (gota redonda e arco do limpador certos). Padrão [1, 1]. */
  size?: [number, number];
  /** para onde o vento da velocidade empurra a água, em UV (para-brisa: [0, 1] sobe; porta esquerda: [-1, 0]) */
  wind?: [number, number];
  /** limpadores (até 2): pivô em UV, raio de dentro e de fora em fração da ALTURA do vidro */
  wipers?: { pivot: [number, number]; r0: number; r1: number }[];
  /** espelho: textura mostrada atrás da água (ex.: `mirrors.texture(i)`) */
  back?: THREE.Texture;
  /** opacidade do vidro seco (padrão 0,05) */
  tint?: number;
  /** tamanho das gotas (1 = 8 a 28 mm de raio, para vidro longe do olho) */
  drop?: number;
  /** lado do mapa (padrão: 128 / 128 / 192 / 256 por nível) */
  res?: number;
}
export interface WetGlass {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  /** mapa de água atual (R gota, G umidade) */
  readonly texture: THREE.Texture;
  /** chuva batendo neste vidro, 0..1 */
  rain: number;
  /** velocidade do veículo em m/s (empurra a água na direção `wind`) */
  speed: number;
  /** quanto quer embaçar por dentro, 0..1 (chuva + frio + gente respirando) */
  fog: number;
  /** ar-condicionado/desembaçador, 0..1 */
  ac: number;
  /** seca tudo mais rápido (sol, vento): 0..1 */
  dry: number;
  /** ângulo atual da palheta `i` em radianos, medido no plano do vidro a partir de +u, anti-horário */
  wiper(angle: number, i?: number): void;
  /** vidro de porta: 0 = fechado (em cima) … 1 = todo dentro da porta */
  window(open: number): void;
  /** zera a água (lavou, trocou de veículo) */
  reset(): void;
  update(dt: number, renderer: THREE.WebGLRenderer): void;
  dispose(): void;
}

/** Transforma a malha de um vidro (UV 0..1 no painel, v para cima) em vidro que molha. */
export function createWetGlass(mesh: THREE.Mesh, o: WetGlassOptions): WetGlass {
  const q = o.quality;
  const res = o.res ?? [128, 128, 192, 256][q.tier] ?? 128;
  const aspect = (o.size?.[0] ?? 1) / (o.size?.[1] ?? 1);
  const W = Math.round(res * Math.min(2, Math.max(0.5, aspect)));
  const H = res;
  const mk = (): THREE.WebGLRenderTarget => {
    const t = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false });
    t.texture.wrapS = t.texture.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  };
  let a = mk();
  let b = mk();
  let cleared = false;
  const texel = new THREE.Vector2(1 / W, 1 / H);
  const wip = o.wipers ?? [];
  const sim = new THREE.ShaderMaterial({
    vertexShader: QUAD_VS,
    fragmentShader: SIM_FS,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tPrev: { value: null },
      uTexel: { value: texel },
      uTick: { value: 0 },
      uRain: { value: 0 },
      uFlow: { value: new THREE.Vector2(0, -0.5) },
      uAspect: { value: aspect },
      uWipP: { value: [0, 1].map((i) => (wip[i] ? new THREE.Vector4(wip[i].pivot[0], wip[i].pivot[1], wip[i].r0, wip[i].r1) : new THREE.Vector4(0, 0, 0, 0))) },
      uWipA: { value: [new THREE.Vector4(), new THREE.Vector4()] },
      uWin: { value: new THREE.Vector2(0, 0) },
      uDry: { value: 0 },
      uPx: { value: H / (o.size?.[1] ?? 1) },
      uDrop: { value: o.drop ?? 1 },
    },
  });
  const refract = q.tier >= 2 && !o.back;
  const sky = o.sky ?? null;
  const material = new THREE.ShaderMaterial({
    name: 'gfx-glass',
    vertexShader: GLASS_VS,
    fragmentShader: GLASS_FS,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    defines: { REFRACT: refract ? 1 : 0, BACK: o.back ? 1 : 0, TAPS: q.tier >= 1 ? 5 : 3 },
    uniforms: {
      tWater: { value: a.texture },
      uTexel: { value: texel },
      uAspect: { value: aspect },
      uFog: { value: new THREE.Vector2(0, 0) },
      uTime: { value: 0 },
      uSkyC: { value: new THREE.Color(0.6, 0.7, 0.8) },
      uGndC: { value: new THREE.Color(0.16, 0.17, 0.15) },
      uSunC: { value: new THREE.Color(1, 0.95, 0.85) },
      uTint: { value: o.tint ?? 0.05 },
      // inclinação da lente independente da resolução do mapa (135 texels por metro = 1)
      uLens: { value: (1.5 * (H / (o.size?.[1] ?? 1))) / 135 },
      tScene: sceneU,
      uRes: { value: new THREE.Vector2(1, 1) },
      tBack: { value: o.back ?? null },
      uBackK: { value: 1 },
    },
  });
  const old = mesh.material;
  mesh.material = material;
  // por último entre os transparentes; o tamanho do alvo em que está sendo desenhado vai para a refração
  mesh.renderOrder = Math.max(mesh.renderOrder, 5);
  const prevBefore = mesh.onBeforeRender;
  mesh.onBeforeRender = function (r, s, c, g, m, grp) {
    const rt = r.getRenderTarget();
    if (rt) (material.uniforms.uRes.value as THREE.Vector2).set(rt.width, rt.height);
    else r.getDrawingBufferSize(material.uniforms.uRes.value as THREE.Vector2);
    prevBefore.call(this, r, s, c, g, m, grp);
  };
  const wAng = [0, 0];
  const wPrev = [0, 0];
  const wDir = [0, 0];
  const wSet = [false, false];
  let open = 0;
  let openMax = 0;
  let acc = 0;
  let tick = 0;
  let time = 0;
  let fogLevel = 0;
  let front = 0;
  const wind = new THREE.Vector2(o.wind?.[0] ?? 0, o.wind?.[1] ?? 0);
  const g: WetGlass = {
    mesh,
    material,
    get texture() {
      return a.texture;
    },
    rain: 0,
    speed: 0,
    fog: 0,
    ac: 0,
    dry: 0,
    wiper(angle, i = 0) {
      if (i < 0 || i > 1) return;
      if (!wSet[i]) wPrev[i] = angle;
      wAng[i] = angle;
      wSet[i] = true;
    },
    window(v) {
      open = Math.min(1, Math.max(0, v));
      if (open > openMax) openMax = open;
    },
    reset() {
      cleared = false;
      fogLevel = front = 0;
    },
    update(dt, renderer) {
      time += dt;
      // embaçado: sobe devagar; o ar abre uma frente limpa de baixo para cima e depois seca o resto
      if (g.ac > 0.01) {
        front = Math.min(1, front + (dt * g.ac) / 9);
        if (front >= 1) fogLevel = Math.max(0, fogLevel - (dt * g.ac) / 3);
      } else {
        fogLevel += (g.fog - fogLevel) * Math.min(1, dt / 12);
        front = Math.max(0, front - dt / 5);
        if (fogLevel < 0.01) front = 0;
      }
      const u = material.uniforms;
      (u.uFog.value as THREE.Vector2).set(fogLevel, front);
      u.uTime.value = time;
      if (o.back) u.uBackK.value = o.back.userData.live === false ? 0 : 1;
      if (sky) {
        const L = sky.light;
        (u.uSkyC.value as THREE.Color).copy(L.horizon).lerp(L.zenith, 0.35).multiplyScalar(1 - 0.75 * L.night);
        (u.uGndC.value as THREE.Color).copy(L.groundColor).multiplyScalar(0.5 * L.hemiIntensity * 0.5);
        (u.uSunC.value as THREE.Color).copy(L.sunColor).multiplyScalar(Math.min(1, L.sunIntensity * 0.5));
      }
      acc = Math.min(acc + dt, 0.1);
      const prevRT = renderer.getRenderTarget();
      const prevAuto = renderer.autoClear;
      let ran = false;
      while (acc >= 0.05 || !cleared) {
        if (!quad) quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
        if (!cleared) {
          const ca = renderer.getClearAlpha();
          renderer.getClearColor(_cc);
          renderer.setClearColor(0x000000, 1);
          renderer.setRenderTarget(a);
          renderer.clear();
          renderer.setRenderTarget(b);
          renderer.clear();
          renderer.setClearColor(_cc, ca);
          cleared = true;
          if (acc < 0.05) break;
        }
        acc -= 0.05;
        tick++;
        const su = sim.uniforms;
        su.tPrev.value = a.texture;
        su.uTick.value = tick % 4096;
        su.uRain.value = g.rain;
        const k = Math.min(1.3, g.speed / 22);
        (su.uFlow.value as THREE.Vector2).set(wind.x * k, -0.55 + wind.y * k);
        su.uDry.value = 0.0005 + g.dry * 0.01;
        for (let i = 0; i < 2; i++) {
          const d = wAng[i] - wPrev[i];
          const dir = Math.abs(d) < 1e-4 ? 0 : Math.sign(d);
          // parou ou inverteu: larga a linha de água que vinha empurrando
          const bead = wDir[i] !== 0 && dir !== wDir[i] ? 1 : 0;
          (su.uWipA.value as THREE.Vector4[])[i].set(wPrev[i], wAng[i], bead, 0);
          wDir[i] = dir;
          wPrev[i] = wAng[i];
        }
        (su.uWin.value as THREE.Vector2).set(open, openMax);
        openMax = open;
        quad.material = sim;
        renderer.autoClear = false;
        renderer.setRenderTarget(b);
        renderer.render(quad, simCam);
        const t = a;
        a = b;
        b = t;
        ran = true;
      }
      if (ran) u.tWater.value = a.texture;
      renderer.setRenderTarget(prevRT);
      renderer.autoClear = prevAuto;
    },
    dispose() {
      a.dispose();
      b.dispose();
      sim.dispose();
      material.dispose();
      mesh.material = old;
      mesh.onBeforeRender = prevBefore;
    },
  };
  return g;
}

/* ------------------------------ espelho retrovisor ------------------------------ */
export interface MirrorOptions {
  /** campo de visão vertical do espelho em graus (padrão 38) */
  fov?: number;
  /** objetos que não aparecem no espelho (a cabine por dentro, o próprio espelho) */
  hide?: THREE.Object3D[];
}
/**
 * Retrovisores de verdade, baratos: cada espelho tem uma textura pequena (256×128; 384×192 no Alto) e só
 * UM é redesenhado por quadro, alternando. No Mínimo não redesenha nada (use `enabled = false` e o espelho
 * mostra o céu). A imagem é a cena vista do espelho na direção do reflexo de quem olha.
 */
export class Mirrors {
  enabled: boolean;
  private list: { mesh: THREE.Mesh; rt: THREE.WebGLRenderTarget; cam: THREE.PerspectiveCamera; hide: THREE.Object3D[] }[] = [];
  private next = 0;
  private w: number;
  private h: number;
  constructor(private q: GfxQ) {
    this.enabled = q.tier >= 1;
    this.w = q.tier >= 3 ? 384 : 256;
    this.h = this.w / 2;
  }
  /** `mesh` = a face do espelho (normal para fora). Devolve o índice; a textura é `texture(i)`. */
  add(mesh: THREE.Mesh, o: MirrorOptions = {}): number {
    const rt = new THREE.WebGLRenderTarget(this.w, this.h, { depthBuffer: true, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: this.q.tier >= 2 ? THREE.HalfFloatType : THREE.UnsignedByteType });
    const cam = new THREE.PerspectiveCamera(o.fov ?? 38, this.w / this.h, 0.3, 400);
    rt.texture.userData.live = this.enabled;
    this.list.push({ mesh, rt, cam, hide: [mesh, ...(o.hide ?? [])] });
    return this.list.length - 1;
  }
  texture(i: number): THREE.Texture {
    return this.list[i].rt.texture;
  }
  /** Antes do render principal: redesenha um espelho (o próximo da vez). */
  update(renderer: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.Camera): void {
    for (const k of this.list) k.rt.texture.userData.live = this.enabled;
    if (!this.enabled || !this.list.length) return;
    const m = this.list[this.next++ % this.list.length];
    m.mesh.updateWorldMatrix(true, false);
    const p = _mp.setFromMatrixPosition(m.mesh.matrixWorld);
    const n = _mn.set(0, 0, 1).transformDirection(m.mesh.matrixWorld);
    const e = _me.setFromMatrixPosition(eye.matrixWorld);
    // direção do reflexo: de quem olha → espelho, refletida na face
    const d = _md.copy(p).sub(e).normalize();
    if (d.dot(n) > 0) n.negate();
    d.reflect(n);
    m.cam.position.copy(p).addScaledVector(n, 0.05);
    m.cam.up.set(0, 1, 0);
    m.cam.lookAt(_mt.copy(m.cam.position).add(d));
    m.cam.updateMatrixWorld();
    const vis = m.hide.map((h) => h.visible);
    for (const h of m.hide) h.visible = false;
    const rt = renderer.getRenderTarget();
    renderer.setRenderTarget(m.rt);
    renderer.clear();
    renderer.render(scene, m.cam);
    renderer.setRenderTarget(rt);
    m.hide.forEach((h, i) => (h.visible = vis[i]));
  }
  dispose(): void {
    for (const m of this.list) m.rt.dispose();
    this.list.length = 0;
  }
}
const _mp = new THREE.Vector3();
const _mn = new THREE.Vector3();
const _me = new THREE.Vector3();
const _md = new THREE.Vector3();
const _mt = new THREE.Vector3();
