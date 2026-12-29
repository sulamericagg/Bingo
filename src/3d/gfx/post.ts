/* ============================================================
 *  GFX — CADEIA DE PÓS-PROCESSO (níveis Médio/Alto; nos baixos `render`
 *  desenha direto na tela, custo ZERO).
 *
 *   cena ──► alvo HDR (meio-float + profundidade)
 *        ├─► [Alto] partículas suaves em alvo de meia resolução (softScene)
 *        ├─► [Alto, chave nos Ajustes] motion blur de câmera por reprojeção de profundidade
 *        ├─► bloom barato (pré-filtro + pirâmide de 3–4 níveis, filtro duplo)
 *        └─► passe final: FXAA + bloom + brilho do sol na névoa + ACES + vinheta + dither → tela
 *
 *  Resolução dinâmica: o alvo da cena encolhe em passos de 12,5% quando o
 *  quadro passa do orçamento e volta quando sobra folga (nunca abaixo de
 *  `minScale` do nível). A tela continua na resolução cheia (HUD nítido).
 *
 *  Sem alvo float (WebView antigo): cai para RGBA8 linear (bloom com limiar
 *  mais baixo); nada quebra.
 *
 *    const post = new Post(renderer, gfxQ(tier));
 *    post.setSize(w, h, pixelRatio);
 *    post.render(scene, camera, dt);     // no lugar de renderer.render
 * ============================================================ */
import * as THREE from 'three';
import { gfxCaps, motionBlurPref, onMotionBlurPref, type GfxQ } from './quality';

const VS = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FOG_HDR = /* glsl */ `
#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	vec3 gfxFogA = sqrt( max( gl_FragColor.rgb, vec3( 0.0 ) ) );
	gfxFogA = mix( gfxFogA, sqrt( fogColor ), fogFactor );
	gl_FragColor.rgb = gfxFogA * gfxFogA;
#endif
`;

const PREFILTER_FS = /* glsl */ `
precision highp float;
uniform sampler2D tScene; uniform sampler2D tPart; uniform vec2 uTexel; uniform float uThreshold; uniform float uKnee; uniform float uGain;
varying vec2 vUv;
vec3 tap(vec2 uv){
  vec3 c = texture2D(tScene, uv).rgb * uGain;
  #if SOFT == 1
  vec4 p = texture2D(tPart, uv); c = c * (1.0 - p.a) + p.rgb * uGain;
  #endif
  return min(c, vec3(24.0));
}
void main(){
  vec3 a = tap(vUv + uTexel * vec2(-1.0, -1.0)), b = tap(vUv + uTexel * vec2(1.0, -1.0)), c = tap(vUv + uTexel * vec2(-1.0, 1.0)), d = tap(vUv + uTexel * vec2(1.0, 1.0));
  // média de Karis: um pixel estourado não vira "vaga-lume" piscando
  float wa = 1.0 / (1.0 + max(a.r, max(a.g, a.b))), wb = 1.0 / (1.0 + max(b.r, max(b.g, b.b))), wc = 1.0 / (1.0 + max(c.r, max(c.g, c.b))), wd = 1.0 / (1.0 + max(d.r, max(d.g, d.b)));
  vec3 col = (a * wa + b * wb + c * wc + d * wd) / (wa + wb + wc + wd);
  float br = max(col.r, max(col.g, col.b));
  float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = soft * soft / (4.0 * uKnee + 1e-4);
  float k = max(soft, br - uThreshold) / max(br, 1e-4);
  gl_FragColor = vec4(col * k, 1.0);
}`;
const DOWN_FS = /* glsl */ `
precision highp float;
uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
  c += texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  gl_FragColor = vec4(c * 0.125, 1.0);
}`;
const UP_FS = /* glsl */ `
precision highp float;
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uWeight; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  gl_FragColor = vec4(c * 0.25 * uWeight, 1.0);
}`;
const MB_FS = /* glsl */ `
precision highp float;
uniform sampler2D tScene; uniform sampler2D tDepth; uniform mat4 uInvVP; uniform mat4 uPrevVP; uniform float uStrength; uniform float uMax; uniform float uSeed;
uniform float uStill; uniform float uNear; uniform float uFar;
varying vec2 vUv;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// 0 = anda com a câmera (mão, ferramenta, painel, banco), 1 = mundo lá fora
float outside(float d){ return smoothstep(uStill * 0.85, uStill * 1.15 + 1e-4, uNear * uFar / (uFar - d * (uFar - uNear))); }
void main(){
  float z = texture2D(tDepth, vUv).r;
  vec4 wp = uInvVP * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
  wp /= wp.w;
  vec4 pc = uPrevVP * wp;
  vec2 vel = (vUv - (pc.xy / pc.w * 0.5 + 0.5)) * uStrength;
  if (pc.w <= 0.0) vel = vec2(0.0);
  vel *= outside(z);
  float l = length(vel);
  vec3 col = texture2D(tScene, vUv).rgb;
  if (l > 0.0008) {
    vel *= min(1.0, uMax / l);
    float j = ign(gl_FragCoord.xy + uSeed) - 0.5;
    float wsum = 1.0;
    for (int i = 0; i < TAPS; i++) {
      float t = (float(i) + 0.5 + j) / float(TAPS) - 0.5;
      vec2 q = vUv + vel * t;
      float w = outside(texture2D(tDepth, q).r); // a borda do painel não escorre para a paisagem
      col += texture2D(tScene, q).rgb * w;
      wsum += w;
    }
    col /= wsum;
  }
  gl_FragColor = vec4(col, 1.0);
}`;
const FINAL_FS = /* glsl */ `
precision highp float;
uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tPart; uniform sampler2D tDepth;
uniform vec2 uTexel; uniform float uBloom; uniform float uExposure; uniform float uVignette; uniform float uTime; uniform float uGain;
uniform mat4 uProjInv; uniform mat4 uCamWorld; uniform vec3 uSunDir; uniform vec3 uSunFog; uniform float uFogD; uniform float uNear; uniform float uFar;
#if HEAT == 1
uniform vec4 uHeat[4]; uniform float uMirage;
#endif
varying vec2 vUv;
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 squash(vec3 c){ return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 unsquash(vec3 c){ return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.004); }
float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 fetch(vec2 uv){ return squash(texture2D(tScene, uv).rgb * uGain); }
// ACES (ajuste de Stephen Hill, o mesmo do three)
vec3 RRTAndODTFit(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
vec3 aces(vec3 color){
  const mat3 I = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 O = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  color *= uExposure / 0.6;
  color = I * color; color = RRTAndODTFit(color); color = O * color;
  return clamp(color, 0.0, 1.0);
}
void main(){
  vec2 sUv = vUv;
  #if HEAT == 1
  // ar tremendo sobre fontes de calor (fogo, lava): desloca a leitura da cena numa coluna acima da fonte
  float asp = uTexel.y / uTexel.x;
  for (int i = 0; i < 4; i++) {
    vec4 hs = uHeat[i];
    if (hs.w <= 0.0) continue;
    vec2 dq = (vUv - hs.xy) * vec2(asp, 1.0) / hs.z;
    float m = exp(-dq.x * dq.x) * smoothstep(-0.6, 0.3, dq.y) * exp(-max(dq.y, 0.0) / 3.2);
    float ph = dq.y * 9.0 - uTime * 7.0 + sin(dq.x * 5.0 + uTime * 3.1) * 1.6;
    sUv += vec2(sin(ph), 0.35 * cos(ph * 1.3 + 1.0)) * m * hs.w * hs.z * 0.03 * vec2(1.0 / asp, 1.0);
  }
  // miragem (deserto, asfalto quente): o que está longe e rente ao chão treme em ondas que sobem
  if (uMirage > 0.001) {
    float mz = texture2D(tDepth, vUv).r;
    float mvz = uNear * uFar / (uFar - mz * (uFar - uNear));
    vec4 m4 = uProjInv * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec3 mvd = normalize(m4.xyz / m4.w);
    float mdist = mvz / max(-mvd.z, 0.05);
    float mwy = (mat3(uCamWorld) * mvd).y;
    float mk = smoothstep(20.0, 85.0, mdist) * (1.0 - smoothstep(0.0, 0.075, abs(mwy + 0.012))) * uMirage;
    float mph = vUv.y * 230.0 - uTime * 5.0 + sin(vUv.x * 37.0 + uTime * 1.7) * 2.0;
    sUv += vec2(sin(mph) * 0.002, cos(mph * 0.7) * 0.0045) * mk;
  }
  #endif
  #if FXAA == 1
  vec3 cM = fetch(sUv);
  float lM = luma(cM);
  float lNW = luma(fetch(sUv + uTexel * vec2(-1.0, -1.0))), lNE = luma(fetch(sUv + uTexel * vec2(1.0, -1.0)));
  float lSW = luma(fetch(sUv + uTexel * vec2(-1.0, 1.0))), lSE = luma(fetch(sUv + uTexel * vec2(1.0, 1.0)));
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE))), lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  vec3 col = cM;
  if (lMax - lMin > max(0.03, lMax * 0.11)) {
    vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
    float red = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);
    dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + red), -8.0, 8.0) * uTexel;
    vec3 a = 0.5 * (fetch(sUv + dir * (1.0 / 3.0 - 0.5)) + fetch(sUv + dir * (2.0 / 3.0 - 0.5)));
    vec3 b = a * 0.5 + 0.25 * (fetch(sUv - dir * 0.5) + fetch(sUv + dir * 0.5));
    float lB = luma(b);
    col = (lB < lMin || lB > lMax) ? a : b;
  }
  col = unsquash(col);
  #else
  vec3 col = texture2D(tScene, sUv).rgb * uGain;
  #endif
  #if AERIAL == 1
  // perspectiva aérea direcional: névoa mais clara/quente olhando para o sol
  float z = texture2D(tDepth, vUv).r;
  if (z < 0.99999) {
    float vz = uNear * uFar / (uFar - z * (uFar - uNear));
    vec4 v4 = uProjInv * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec3 vd = normalize(v4.xyz / v4.w);
    float dist = vz / max(-vd.z, 0.05);
    vec3 wd = mat3(uCamWorld) * vd;
    float fd = dist * uFogD;
    float f = 1.0 - exp(-fd * fd);
    float s = max(dot(wd, uSunDir), 0.0);
    col += uSunFog * f * (pow(s, 8.0) * 0.55 + pow(s, 64.0) * 0.6);
  }
  #endif
  #if SOFT == 1
  vec4 p = texture2D(tPart, sUv);
  col = col * (1.0 - p.a) + p.rgb * uGain;
  #endif
  #if BLOOM == 1
  col += texture2D(tBloom, vUv).rgb * uBloom;
  #endif
  col = aces(col);
  // vinheta suave
  vec2 q = vUv - 0.5;
  col *= 1.0 - uVignette * smoothstep(0.25, 0.95, dot(q, q) * 2.2);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (h21(gl_FragCoord.xy + fract(uTime) * 37.0) - 0.5) / 255.0;
}`;

export interface PostOptions {
  /** força do bloom (0–1,5; padrão 0,55) */
  bloom?: number;
  /** limiar do bloom em radiância linear (padrão 1,0: só o que estoura brilha) */
  bloomThreshold?: number;
  /** 0–1 (padrão 0,28) */
  vignette?: number;
  /** força do motion blur (fração do movimento do quadro, padrão 0,55) */
  motionBlur?: number;
  /** resolução dinâmica automática (padrão ligada) */
  dynamic?: boolean;
}

export interface PostStats {
  enabled: boolean;
  passes: number;
  scale: number;
  hdr: boolean;
  motionBlur: boolean;
  soft: boolean;
  /** alvos alocados: nome, tamanho, bytes aproximados */
  targets: { name: string; w: number; h: number; bytes: number }[];
}

const _vp = new THREE.Matrix4();

const _hv = new THREE.Vector3();

export class Post {
  /** false = sem cadeia: `render` desenha direto (níveis Mínimo/Baixo) */
  readonly enabled: boolean;
  /** cena das partículas suaves (meia resolução, some perto da geometria). null se o nível não tem. */
  readonly softScene: THREE.Scene | null;
  /** uniforms que os materiais de partícula suave leem (profundidade da cena) */
  readonly softUniforms = { uSceneDepth: { value: null as THREE.Texture | null }, uSoftInvRes: { value: new THREE.Vector2(1, 1) }, uSoftNearFar: { value: new THREE.Vector2(0.1, 500) }, uSoftOn: { value: 0 } };
  /**
   * Metros à frente da câmera que NÃO borram no motion blur, porque andam junto com ela: mão e ferramenta (1,2 m).
   * Dentro de cabine, ponha até onde vai o painel e a porta (uns 3 m). Por fora do veículo que a câmera segue,
   * use `motionBlur = 0`: ele fica na mesma distância da pista e borraria junto.
   */
  still = 1.2;
  /** força do bloom / vinheta / motion blur (pode mexer em tempo real) */
  bloom: number;
  vignette: number;
  motionBlur: number;
  /** escala atual do alvo da cena (resolução dinâmica) */
  scale = 1;
  dynamic: boolean;
  /** brilho do sol na névoa: direção, cor (linear) e densidade da névoa da cena */
  readonly sunDir = new THREE.Vector3(0, 1, 0);
  readonly sunFog = new THREE.Color(0, 0, 0);
  fogDensity = 0;
  private hdr: boolean;
  private w = 1;
  private h = 1;
  private pr = 1;
  private rtScene: THREE.WebGLRenderTarget | null = null;
  private rtPart: THREE.WebGLRenderTarget | null = null;
  private rtMB: THREE.WebGLRenderTarget | null = null;
  private mips: THREE.WebGLRenderTarget[] = [];
  private quad: THREE.Mesh;
  private qScene = new THREE.Scene();
  private qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mPre: THREE.ShaderMaterial;
  private mDown: THREE.ShaderMaterial;
  private mUp: THREE.ShaderMaterial;
  private mMB: THREE.ShaderMaterial | null = null;
  private mFinal: THREE.ShaderMaterial;
  private heatOn = false;
  /**
   * Miragem de calor, 0..1: o que está longe (mais de ~20 m) e rente ao chão treme de leve. Para deserto e
   * asfalto quente de dia. Só no Médio e no Alto; nos níveis sem pós não faz nada.
   */
  mirage = 0;
  private heatSrc: number[] = [];
  private prevVP = new THREE.Matrix4();
  private hasPrev = false;
  private mbPref = motionBlurPref();
  private offPref: () => void;
  private time = 0;
  private ema = 16;
  private holdT = 0;
  private passes = 0;
  private bloomThreshold: number;
  private clearCol = new THREE.Color();
  private lastCam = new THREE.Vector3();

  constructor(
    private renderer: THREE.WebGLRenderer,
    private q: GfxQ,
    o: PostOptions = {},
  ) {
    const caps = gfxCaps(renderer);
    this.enabled = q.post;
    this.hdr = caps.halfFloat;
    this.bloom = o.bloom ?? 0.55;
    this.vignette = o.vignette ?? 0.28;
    this.motionBlur = o.motionBlur ?? 0.55;
    this.dynamic = o.dynamic ?? true;
    this.bloomThreshold = o.bloomThreshold ?? 2.0;
    this.heatOn = this.enabled && q.tier >= 2;
    this.softScene = this.enabled && q.softParticles ? new THREE.Scene() : null;
    const soft = this.softScene ? 1 : 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const mk = (fs: string, uniforms: Record<string, THREE.IUniform>, defines: Record<string, number> = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false });
    // sem float o alvo é RGBA8 linear (satura em 1): o bloom usa um limiar mais baixo
    const gain = 1;
    this.mPre = mk(PREFILTER_FS, { tScene: { value: null }, tPart: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: this.bloomThreshold }, uKnee: { value: 0.5 }, uGain: { value: gain } }, { SOFT: soft });
    this.mDown = mk(DOWN_FS, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.mUp = mk(UP_FS, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uWeight: { value: 1 } });
    this.mUp.blending = THREE.AdditiveBlending;
    this.mUp.transparent = true;
    if (q.motionBlurTaps > 0) this.mMB = mk(MB_FS, { tScene: { value: null }, tDepth: { value: null }, uInvVP: { value: new THREE.Matrix4() }, uPrevVP: { value: this.prevVP }, uStrength: { value: 0.5 }, uMax: { value: 0.028 }, uSeed: { value: 0 }, uStill: { value: 1.2 }, uNear: { value: 0.1 }, uFar: { value: 500 } }, { TAPS: q.motionBlurTaps });
    this.mFinal = mk(
      FINAL_FS,
      {
        tScene: { value: null },
        tBloom: { value: null },
        tPart: { value: null },
        tDepth: { value: null },
        uTexel: { value: new THREE.Vector2() },
        uBloom: { value: this.bloom },
        uExposure: { value: 1 },
        uVignette: { value: this.vignette },
        uTime: { value: 0 },
        uGain: { value: gain },
        uProjInv: { value: new THREE.Matrix4() },
        uCamWorld: { value: new THREE.Matrix4() },
        uSunDir: { value: this.sunDir },
        uSunFog: { value: this.sunFog },
        uFogD: { value: 0 },
        uNear: { value: 0.1 },
        uFar: { value: 500 },
        uHeat: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
        uMirage: { value: 0 },
      },
      { FXAA: q.fxaa ? 1 : 0, BLOOM: q.bloom ? 1 : 0, SOFT: soft, AERIAL: q.aerial ? 1 : 0, HEAT: this.heatOn ? 1 : 0 },
    );
    this.quad = new THREE.Mesh(g, this.mFinal);
    this.quad.frustumCulled = false;
    this.qScene.add(this.quad);
    this.offPref = onMotionBlurPref((on) => (this.mbPref = on));
  }

  /** motion blur efetivo neste quadro (nível tem + chave dos Ajustes ligada + força > 0) */
  get motionBlurActive(): boolean {
    return this.enabled && !!this.mMB && this.mbPref && this.motionBlur > 0.01;
  }

  /** tamanho CSS do canvas e pixel ratio do renderer */
  setSize(w: number, h: number, pixelRatio: number): void {
    this.w = Math.max(1, Math.round(w));
    this.h = Math.max(1, Math.round(h));
    this.pr = pixelRatio;
    if (this.enabled) this.alloc();
  }
  /** largura/altura em pixels do alvo onde a cena é desenhada (as nuvens precisam) */
  sceneSize(out: THREE.Vector2): THREE.Vector2 {
    if (!this.enabled || !this.rtScene) return out.set(Math.round(this.w * this.pr), Math.round(this.h * this.pr));
    return out.set(this.rtScene.width, this.rtScene.height);
  }

  private alloc(): void {
    const W = Math.max(8, Math.round(this.w * this.pr * this.scale));
    const H = Math.max(8, Math.round(this.h * this.pr * this.scale));
    if (this.rtScene && this.rtScene.width === W && this.rtScene.height === H) return;
    this.free();
    const type = this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const mk = (w: number, h: number, depth = false) => {
      const t = new THREE.WebGLRenderTarget(w, h, { type, format: THREE.RGBAFormat, depthBuffer: depth, stencilBuffer: false });
      t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter;
      t.texture.generateMipmaps = false;
      return t;
    };
    this.rtScene = mk(W, H, true);
    const dt = new THREE.DepthTexture(W, H);
    dt.type = THREE.UnsignedIntType;
    dt.minFilter = dt.magFilter = THREE.NearestFilter;
    this.rtScene.depthTexture = dt;
    if (this.softScene) this.rtPart = mk(Math.max(4, W >> 1), Math.max(4, H >> 1));
    if (this.mMB) this.rtMB = mk(W, H);
    if (this.q.bloom) {
      let w = W >> 1;
      let h = H >> 1;
      for (let i = 0; i < this.q.bloomMips; i++) {
        this.mips.push(mk(Math.max(2, w), Math.max(2, h)));
        w >>= 1;
        h >>= 1;
      }
    }
    this.softUniforms.uSceneDepth.value = dt;
    if (this.rtPart) this.softUniforms.uSoftInvRes.value.set(1 / this.rtPart.width, 1 / this.rtPart.height);
    this.hasPrev = false;
  }
  private free(): void {
    this.rtScene?.depthTexture?.dispose();
    this.rtScene?.dispose();
    this.rtPart?.dispose();
    this.rtMB?.dispose();
    for (const m of this.mips) m.dispose();
    this.rtScene = this.rtPart = this.rtMB = null;
    this.mips = [];
  }

  /** corte de câmera/teleporte: não borra este quadro */
  resetMotion(): void {
    this.hasPrev = false;
  }

  private pass(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.qScene, this.qCam);
    this.passes++;
  }

  /** Desenha o quadro. `dt` em segundos (resolução dinâmica e animação do dither). */
  /**
   * Ar tremendo sobre uma fonte de calor neste quadro (fogo, lava, escapamento): ponto do mundo, raio (m) e
   * força 0..1. Chame todo quadro; valem as 4 fontes mais perto. Só no Médio e no Alto (nos outros é de graça).
   */
  heat(x: number, y: number, z: number, radius: number, strength = 1): void {
    if (this.heatOn && this.heatSrc.length < 80) this.heatSrc.push(x, y, z, radius, strength);
  }

  private syncHeat(camera: THREE.Camera): void {
    const U = this.mFinal.uniforms.uHeat.value as THREE.Vector4[];
    const src = this.heatSrc;
    const cam = camera as THREE.PerspectiveCamera;
    const tan = Math.tan((((cam.fov ?? 60) * Math.PI) / 180) * 0.5);
    const best: [number, number, number, number, number][] = [];
    for (let i = 0; i < src.length; i += 5) {
      _hv.set(src[i], src[i + 1], src[i + 2]);
      const dist = _hv.distanceTo(camera.position);
      _hv.project(camera);
      if (_hv.z > 1 || _hv.z < -1 || Math.abs(_hv.x) > 1.4 || Math.abs(_hv.y) > 1.6) continue;
      // raio na tela (fração da altura); some com a distância
      const rad = src[i + 3] / Math.max(0.3, dist * tan * 2);
      const k = src[i + 4] * Math.min(1, Math.max(0, 1.3 - dist / 45));
      if (k > 0.01) best.push([dist, _hv.x * 0.5 + 0.5, _hv.y * 0.5 + 0.5, Math.min(0.5, rad), k]);
    }
    best.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < 4; i++) {
      const b = best[i];
      if (b) U[i].set(b[1], b[2], b[3], b[4]);
      else U[i].set(0, 0, 1, 0);
    }
    src.length = 0;
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera | THREE.Camera, dt = 1 / 60): void {
    const r = this.renderer;
    if (!this.enabled) {
      r.render(scene, camera);
      this.passes = 0;
      return;
    }
    if (!this.rtScene) this.alloc();
    this.time += dt;
    this.passes = 0;
    if (this.dynamic && this.q.minScale < 1) this.autoScale(dt);
    const rtS = this.rtScene!;
    const prevRT = r.getRenderTarget();
    const prevAuto = r.autoClear;
    const cam = camera as THREE.PerspectiveCamera;
    // 1) cena → alvo HDR
    r.autoClear = true;
    r.setRenderTarget(rtS);
    // Névoa: na tela o three mistura a névoa depois do tom e do sRGB (espaço de exibição). No alvo
    // HDR ela seria misturada em linear, que clareia muito mais as superfícies escuras (véu leitoso)
    // e deixaria o nível com pós diferente do sem pós. Os programas compilados para este alvo usam
    // um trecho de névoa que mistura em espaço ~gama (raiz quadrada): mesma aparência, custo desprezível.
    const fogChunk = THREE.ShaderChunk.fog_fragment;
    THREE.ShaderChunk.fog_fragment = FOG_HDR;
    try {
      r.render(scene, camera);
    } finally {
      THREE.ShaderChunk.fog_fragment = fogChunk;
    }
    this.passes++;
    r.autoClear = false;
    // 2) partículas suaves (meia resolução, teste de profundidade no shader)
    const soft = !!(this.softScene && this.rtPart && this.softScene.children.length);
    if (this.softScene && this.rtPart) {
      r.getClearColor(this.clearCol);
      const ca = r.getClearAlpha();
      r.setClearColor(0x000000, 0);
      r.setRenderTarget(this.rtPart);
      r.clear(true, false, false);
      if (soft) {
        this.softUniforms.uSoftNearFar.value.set(cam.near ?? 0.1, cam.far ?? 500);
        this.softUniforms.uSoftOn.value = 1;
        r.render(this.softScene, camera);
        this.passes++;
      }
      r.setClearColor(this.clearCol, ca);
    }
    // 3) motion blur de câmera
    let src: THREE.WebGLRenderTarget = rtS;
    _vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const e = camera.matrixWorld.elements;
    const jump = this.lastCam.distanceToSquared(new THREE.Vector3(e[12], e[13], e[14])) > 25;
    this.lastCam.set(e[12], e[13], e[14]);
    if (this.motionBlurActive && this.rtMB && this.mMB && this.hasPrev && !jump) {
      const u = this.mMB.uniforms;
      u.tScene.value = rtS.texture;
      u.tDepth.value = rtS.depthTexture;
      (u.uInvVP.value as THREE.Matrix4).copy(_vp).invert();
      // mais lento que 60 fps: o movimento por quadro cresce, a força encolhe junto (borrão constante)
      u.uStrength.value = this.motionBlur * Math.min(1, 0.0167 / Math.max(dt, 0.004));
      u.uSeed.value = (this.time * 60) % 64;
      const pc = camera as THREE.PerspectiveCamera;
      u.uStill.value = this.still;
      u.uNear.value = pc.near;
      u.uFar.value = pc.far;
      this.pass(this.mMB, this.rtMB);
      src = this.rtMB;
    }
    this.prevVP.copy(_vp);
    this.hasPrev = true;
    // 4) bloom
    if (this.q.bloom && this.mips.length) {
      const up = this.mPre.uniforms;
      up.tScene.value = src.texture;
      up.tPart.value = this.rtPart?.texture ?? null;
      up.uTexel.value.set(0.5 / src.width, 0.5 / src.height);
      up.uThreshold.value = this.hdr ? this.bloomThreshold : Math.min(this.bloomThreshold, 0.82);
      this.pass(this.mPre, this.mips[0]);
      for (let i = 1; i < this.mips.length; i++) {
        this.mDown.uniforms.tSrc.value = this.mips[i - 1].texture;
        this.mDown.uniforms.uTexel.value.set(1 / this.mips[i - 1].width, 1 / this.mips[i - 1].height);
        this.pass(this.mDown, this.mips[i]);
      }
      for (let i = this.mips.length - 1; i > 0; i--) {
        this.mUp.uniforms.tSrc.value = this.mips[i].texture;
        this.mUp.uniforms.uTexel.value.set(0.5 / this.mips[i].width, 0.5 / this.mips[i].height);
        this.mUp.uniforms.uWeight.value = 1;
        this.pass(this.mUp, this.mips[i - 1]);
      }
    }
    // 5) final → tela
    if (this.heatOn) this.syncHeat(camera);
    const f = this.mFinal.uniforms;
    f.uMirage.value = this.heatOn ? this.mirage : 0;
    f.tScene.value = src.texture;
    f.tBloom.value = this.mips[0]?.texture ?? null;
    f.tPart.value = this.rtPart?.texture ?? null;
    f.tDepth.value = rtS.depthTexture;
    f.uTexel.value.set(1 / src.width, 1 / src.height);
    f.uBloom.value = this.bloom / Math.max(1, this.mips.length * 0.75);
    f.uExposure.value = r.toneMappingExposure;
    f.uVignette.value = this.vignette;
    f.uTime.value = this.time;
    (f.uProjInv.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);
    (f.uCamWorld.value as THREE.Matrix4).copy(camera.matrixWorld);
    f.uFogD.value = this.fogDensity;
    f.uNear.value = cam.near ?? 0.1;
    f.uFar.value = cam.far ?? 500;
    this.pass(this.mFinal, prevRT);
    r.setRenderTarget(prevRT);
    r.autoClear = prevAuto;
  }

  private autoScale(dt: number): void {
    const ms = Math.min(100, dt * 1000);
    this.ema += (ms - this.ema) * 0.08;
    this.holdT += dt;
    if (this.holdT < 1.2) return;
    let s = this.scale;
    if (this.ema > 21 && s > this.q.minScale) s = Math.max(this.q.minScale, s - 0.125);
    else if (this.ema < 14.5 && s < 1 && this.holdT > 4) s = Math.min(1, s + 0.125);
    if (s !== this.scale) {
      this.scale = s;
      this.holdT = 0;
      this.alloc();
    }
  }
  /** fixa a escala (desliga a automática) */
  setScale(s: number): void {
    this.dynamic = false;
    this.scale = Math.min(1, Math.max(0.4, s));
    if (this.enabled) this.alloc();
  }

  stats(): PostStats {
    const bpp = this.hdr ? 8 : 4;
    const t: PostStats['targets'] = [];
    const add = (name: string, rt: THREE.WebGLRenderTarget | null, extra = 0) => rt && t.push({ name, w: rt.width, h: rt.height, bytes: rt.width * rt.height * (bpp + extra) });
    add('cena HDR + profundidade', this.rtScene, 4);
    add('partículas (1/2)', this.rtPart);
    add('motion blur', this.rtMB);
    this.mips.forEach((m, i) => add('bloom 1/' + (2 << i), m));
    return { enabled: this.enabled, passes: this.passes, scale: this.scale, hdr: this.hdr, motionBlur: this.motionBlurActive, soft: !!this.softScene, targets: t };
  }

  dispose(): void {
    this.offPref();
    this.free();
    this.quad.geometry.dispose();
    this.mPre.dispose();
    this.mDown.dispose();
    this.mUp.dispose();
    this.mMB?.dispose();
    this.mFinal.dispose();
    this.softUniforms.uSceneDepth.value = null;
  }
}
