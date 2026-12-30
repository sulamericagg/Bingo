/* ============================================================
 *  GFX — CÉU com dispersão atmosférica, sol, lua, estrelas, nuvens 2D
 *  baratas (níveis baixos) e composição das nuvens volumétricas (níveis altos),
 *  hora do dia CONTÍNUA e clima com transição suave (nada muda de repente).
 *  Dele saem a luz direcional, a hemisférica e a névoa da cena (coerentes).
 *
 *    const sky = new Sky({ quality: gfxQ(tier), hour: 10, weather: 'fair' });
 *    scene.add(sky.mesh);
 *    sky.setWeather('storm', 8);          // 8 s de transição
 *    sky.setTime(18.5, 20);               // anda até o pôr do sol em 20 s
 *    sky.update(dt, camera); sky.applyLights({ sun, hemi, fog });
 *
 *  Custo: 1 chamada de desenho (triângulo de tela cheia, só onde não há cena),
 *  1 leitura da tabela de atmosfera + 2–4 leituras de ruído (nuvens 2D).
 * ============================================================ */
import * as THREE from 'three';
import { Atmosphere, LUT_H, LUT_W, moonDirection, sunDirection } from './atmosphere';
import { cloudNoise2D } from './noise';
import type { GfxQ } from './quality';

/* ------------------------------ clima ------------------------------ */
export interface WeatherState {
  /** 0..1 fração do céu coberta */
  cover: number;
  /** espessura óptica das nuvens (0,5 fiapos … 2 paredão) */
  density: number;
  /** 0..1 nuvens de tempestade (base escura, céu fechado) */
  storm: number;
  /** aerossol: 1 limpo … 10 cerração */
  haze: number;
  /** 0..1 névoa no chão (soma na densidade da névoa da cena) */
  fog: number;
  rain: number;
  snow: number;
  /** poeira/areia/cinzas no ar (tinge a névoa com `tint`) */
  dust: number;
  /** vento em m/s (move nuvens, chuva, folhas) */
  wind: number;
  /** cor da poeira/cinza */
  tint: THREE.Color;
}
export type WeatherName = 'clear' | 'fair' | 'cloudy' | 'overcast' | 'rain' | 'storm' | 'snow' | 'fog' | 'sandstorm' | 'ash';
const W = (cover: number, density: number, storm: number, haze: number, fog: number, rain: number, snow: number, dust: number, wind: number, tint = '#c8b89a'): WeatherState => ({ cover, density, storm, haze, fog, rain, snow, dust, wind, tint: new THREE.Color(tint) });
/** Climas prontos. Um jogo pode passar um estado parcial em `setWeather` para algo no meio. */
export const WEATHER: Record<WeatherName, WeatherState> = {
  clear: W(0.1, 0.8, 0, 1, 0, 0, 0, 0, 2),
  fair: W(0.38, 0.9, 0, 1.2, 0, 0, 0, 0, 3),
  cloudy: W(0.62, 1.0, 0.08, 1.8, 0.03, 0, 0, 0, 4),
  overcast: W(0.9, 1.2, 0.3, 3, 0.1, 0, 0, 0, 5),
  rain: W(0.93, 1.3, 0.5, 4, 0.22, 0.7, 0, 0, 7),
  storm: W(1.0, 1.7, 0.9, 5, 0.3, 1, 0, 0, 15),
  snow: W(0.88, 1.1, 0.1, 3, 0.16, 0, 1, 0, 4),
  fog: W(0.7, 1.0, 0.1, 9, 1, 0, 0, 0, 1),
  sandstorm: W(0.3, 0.8, 0.1, 10, 0.75, 0, 0, 1, 16, '#d8a868'),
  ash: W(0.85, 1.5, 0.75, 7, 0.45, 0, 0, 0.8, 5, '#5a4a44'),
};
function copyWeather(a: WeatherState, o: WeatherState): WeatherState {
  o.cover = a.cover;
  o.density = a.density;
  o.storm = a.storm;
  o.haze = a.haze;
  o.fog = a.fog;
  o.rain = a.rain;
  o.snow = a.snow;
  o.dust = a.dust;
  o.wind = a.wind;
  o.tint.copy(a.tint);
  return o;
}
const NUM: (keyof WeatherState)[] = ['cover', 'density', 'storm', 'haze', 'fog', 'rain', 'snow', 'dust', 'wind'];

/* ------------------------------ luz derivada ------------------------------ */
export interface SkyLight {
  /** direção DA luz principal (sol de dia, lua à noite), unitária */
  dir: THREE.Vector3;
  /** direção do sol e da lua (podem estar abaixo do horizonte) */
  sunDir: THREE.Vector3;
  moonDir: THREE.Vector3;
  /** cor/intensidade para THREE.DirectionalLight */
  sunColor: THREE.Color;
  sunIntensity: number;
  /** cor/intensidade para THREE.HemisphereLight */
  skyColor: THREE.Color;
  groundColor: THREE.Color;
  hemiIntensity: number;
  /** névoa (FogExp2) */
  fogColor: THREE.Color;
  fogDensity: number;
  /** cores médias (linear, já com exposição) para reflexos baratos */
  zenith: THREE.Color;
  horizon: THREE.Color;
  /** 0 dia … 1 noite fechada */
  night: number;
  /** 0..1 quanto do sol passa pelas nuvens */
  sunVis: number;
}

export interface SkyOptions {
  quality: GfxQ;
  /** hora inicial (0–24) */
  hour?: number;
  weather?: WeatherName | Partial<WeatherState>;
  /** latitude em graus (negativa = sul) e rotação do norte em graus */
  latitude?: number;
  north?: number;
  /** cor média do chão (rebate na luz ambiente e pinta abaixo do horizonte) */
  ground?: THREE.ColorRepresentation;
  /** densidade base da névoa da cena com tempo limpo (FogExp2) */
  fogBase?: number;
  /** multiplicadores artísticos das luzes derivadas */
  sunScale?: number;
  ambientScale?: number;
  /** exposição do céu (1 = calibrado para ACES com exposição 1) */
  exposure?: number;
  /** altitude da câmera em metros de atmosfera por unidade de cena (voo): 0 = sempre no chão */
  altitudeScale?: number;
}

const SKY_VS = /* glsl */ `
uniform mat4 uProjInv; uniform mat4 uCamWorld;
varying vec3 vDir;
void main(){
  gl_Position = vec4(position.xy, 1.0, 1.0);
  vec4 v = uProjInv * vec4(position.xy, 1.0, 1.0);
  vDir = mat3(uCamWorld) * (v.xyz / v.w);
}`;

/** trecho GLSL compartilhado: leitura da tabela de atmosfera (também usado pelas nuvens e pela água) */
export const SKY_LUT_GLSL = /* glsl */ `
uniform sampler2D uLut; uniform vec2 uSunAz; uniform float uExposure; uniform vec3 uNightZen; uniform vec3 uNightHor; uniform float uNight;
vec3 skyLut(vec3 d){
  float mu = clamp(d.y, 0.0, 1.0);
  float hl = length(d.xz);
  float cphi = hl > 1e-4 ? dot(d.xz / hl, uSunAz) : 1.0;
  float u = sqrt(clamp(0.5 - 0.5 * cphi, 0.0, 1.0));
  float v = sqrt(mu);
  vec3 c = texture2D(uLut, vec2((0.5 + u * ${(LUT_W - 1).toFixed(1)}) / ${LUT_W.toFixed(1)}, (0.5 + v * ${(LUT_H - 1).toFixed(1)}) / ${LUT_H.toFixed(1)})).rgb * uExposure;
  c += mix(uNightHor, uNightZen, v) * uNight;
  return c;
}`;

const SKY_FS = /* glsl */ `
${SKY_LUT_GLSL}
uniform vec3 uSunDir; uniform vec3 uMoonDir; uniform vec3 uSunDisc; uniform vec3 uSunGlow; uniform vec3 uGround;
uniform float uTime; uniform float uFlash; uniform float uStarK;
uniform sampler2D uNoise; uniform vec2 uWindOff; uniform float uCover; uniform float uCloudDensity; uniform vec3 uCloudLit; uniform vec3 uCloudShade; uniform float uStorm;
uniform sampler2D uCloudRT; uniform vec2 uInvRes; uniform float uCloudGain;
varying vec3 vDir;
float h31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
#if CLOUDS == 1
// camada 2D: rgb = cor já multiplicada pela opacidade, a = transmitância
vec4 flatClouds(vec3 d, vec3 skyC, float sd){
  float y = d.y;
  if (y < 0.004) return vec4(0.0, 0.0, 0.0, 1.0);
  vec2 cu = d.xz / (y + 0.07);
  vec2 p = cu * 0.085 + uWindOff;
  float n = texture2D(uNoise, p).r;
  #if OCT >= 3
  float wide = texture2D(uNoise, p * 0.21 + vec2(0.31, 0.17) + uWindOff * 0.3).a;
  n = n * 0.72 + wide * 0.36 - 0.04;
  #endif
  #if OCT >= 4
  n -= (1.0 - texture2D(uNoise, p * 3.1 - uWindOff * 1.7).g) * 0.14 - 0.05;
  #endif
  float th = mix(0.78, 0.12, uCover);
  #if OCT < 4
  // só onde há nuvem: rói a borda com uma oitava fina, senão a ponta fica um borrão
  if (n > th) n -= (1.0 - texture2D(uNoise, p * 3.7 - uWindOff * 1.4).g) * 0.2 * (1.0 - smoothstep(th + 0.05, th + 0.34, n));
  float dens = smoothstep(th, th + 0.15, n);
  #else
  float dens = smoothstep(th, th + 0.26, n);
  #endif
  if (dens < 0.002) return vec4(0.0, 0.0, 0.0, 1.0);
  // sombra própria: uma amostra em direção ao sol
  vec2 su = uSunDir.xz / (max(uSunDir.y, 0.0) + 0.07);
  // perto do ponto onde o sol fura a camada a direção gira 360° em poucos pixels (ponto de aperto):
  // ali o deslocamento encolhe até zero em vez de ser normalizado
  vec2 ld = su - cu; ld /= max(length(ld), 1.6);
  float n2 = texture2D(uNoise, p + ld * 0.022).r;
  float shade = clamp(0.62 + (n - n2) * 3.2, 0.0, 1.0);
  float thick = smoothstep(th, th + 0.5, n);
  shade *= mix(1.0, 0.4, thick * (0.55 + 0.45 * uStorm));
  vec3 col = mix(uCloudShade, uCloudLit, shade) * (1.0 - 0.5 * uStorm * (0.4 + 0.6 * thick));
  // borda prateada contra o sol
  col += uSunGlow * pow(max(sd, 0.0), 10.0) * (1.0 - thick) * 0.35;
  col += vec3(0.75, 0.8, 1.0) * uFlash * (0.4 + 0.6 * n);
  // perspectiva aérea: ao longe a nuvem some no céu
  float far = exp(-y * 7.0);
  col = mix(col, skyC, far * 0.8);
  float a = dens * clamp(uCloudDensity, 0.0, 1.0) * smoothstep(0.004, 0.09, y);
  a = clamp(a * mix(0.92, 1.0, uStorm), 0.0, 1.0);
  return vec4(col * a, 1.0 - a);
}
#endif
void main(){
  vec3 d = normalize(vDir);
  vec3 col = skyLut(d);
  float sd = dot(d, uSunDir);
  float up = smoothstep(-0.03, 0.02, d.y);
  // auréola do sol (pico de Mie que a tabela não resolve) e disco com borda escurecida
  float s1 = max(sd, 0.0);
  vec3 sun = uSunGlow * (pow(s1, 800.0) * 1.4 + pow(s1, 120.0) * 0.22 + pow(s1, 14.0) * 0.035);
  float disc = smoothstep(0.99990, 0.99996, sd);
  sun += uSunDisc * disc * (0.75 + 0.25 * smoothstep(0.99990, 0.99999, sd));
  // lua: disco com terminador suave e halo
  float md = dot(d, uMoonDir);
  // lua grande de desenho (~2,4° de raio), com "mares" suaves e halo
  float mdisc = smoothstep(0.99905, 0.99925, md);
  float mare = 0.82 + 0.18 * smoothstep(0.3, 0.7, h21(floor((d.xy + d.zx) * 260.0) * 0.5) * 0.5 + 0.5 * sin(dot(d.xz, vec2(190.0, 131.0))));
  vec3 moon = vec3(1.0, 0.98, 0.9) * mdisc * mare * (0.3 + 1.5 * uNight);
  moon += vec3(0.4, 0.5, 0.85) * (pow(max(md, 0.0), 900.0) * 0.5 + pow(max(md, 0.0), 60.0) * 0.1) * uNight;
  vec3 extra = (sun + moon) * up;
  #if STARS == 1
  if (uStarK > 0.01 && d.y > 0.0) {
    vec3 q = d * 120.0;
    vec3 id = floor(q);
    float h = h31(id);
    if (h > 0.972) {
      vec3 f = fract(q) - 0.5 - (vec3(h31(id + 7.0), h31(id + 13.0), h31(id + 19.0)) - 0.5) * 0.6;
      float tw = 0.7 + 0.3 * sin(uTime * (1.5 + h * 3.0) + h * 80.0);
      float b = (h - 0.972) / 0.028;
      vec3 sc = mix(vec3(1.0, 0.85, 0.7), vec3(0.75, 0.85, 1.0), h31(id + 3.0));
      extra += sc * smoothstep(0.4, 0.03, length(f)) * (0.35 + b * b * 2.6) * tw * uStarK * smoothstep(0.0, 0.2, d.y);
    }
  }
  #endif
  #if CLOUDS == 1
  vec4 cl = flatClouds(d, col, sd);
  col = (col + extra * cl.a * cl.a) * cl.a + cl.rgb;
  #elif CLOUDS == 2
  // 4 amostras em volta (o alvo das nuvens é de baixa resolução): some o granulado do jitter
  vec2 cuv = gl_FragCoord.xy * uInvRes;
  vec2 co = uInvRes * 1.6;
  vec4 cl = 0.25 * (texture2D(uCloudRT, cuv + vec2(co.x, co.y * 0.4)) + texture2D(uCloudRT, cuv + vec2(-co.x * 0.4, co.y)) + texture2D(uCloudRT, cuv - vec2(co.x, co.y * 0.4)) + texture2D(uCloudRT, cuv + vec2(co.x * 0.4, -co.y)));
  cl.rgb = cl.rgb * uCloudGain + vec3(0.75, 0.8, 1.0) * uFlash * (1.0 - cl.a) * 0.8;
  col = (col + extra * cl.a * cl.a) * cl.a + cl.rgb;
  #else
  col += extra;
  #endif
  // abaixo do horizonte: bruma que escurece até a cor do chão
  if (d.y < 0.0) col = mix(col, uGround, smoothstep(0.0, -0.22, d.y) * 0.85);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (h21(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 255.0;
}`;

const _c = new THREE.Color();
const _v = new THREE.Vector3();
/** ACES do three (ajuste de Stephen Hill) na CPU, exposição 1 */
function acesColor(c: THREE.Color, out: THREE.Color): THREE.Color {
  const r0 = c.r / 0.6;
  const g0 = c.g / 0.6;
  const b0 = c.b / 0.6;
  const r = 0.59719 * r0 + 0.35458 * g0 + 0.04823 * b0;
  const g = 0.076 * r0 + 0.90834 * g0 + 0.01566 * b0;
  const b = 0.0284 * r0 + 0.13383 * g0 + 0.83777 * b0;
  const f = (v: number) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
  const fr = f(r);
  const fg = f(g);
  const fb = f(b);
  const cl = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
  return out.setRGB(cl(1.60475 * fr - 0.53108 * fg - 0.07367 * fb), cl(-0.10208 * fr + 1.10813 * fg - 0.00605 * fb), cl(-0.00327 * fr - 0.07276 * fg + 1.07602 * fb));
}
const lum = (c: THREE.Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;

export class Sky {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  readonly uniforms: Record<string, THREE.IUniform>;
  readonly atmo = new Atmosphere();
  readonly light: SkyLight;
  /** clima atual (interpolado). Leia; para mudar use setWeather. */
  readonly weather: WeatherState = copyWeather(WEATHER.fair, W(0, 0, 0, 0, 0, 0, 0, 0, 0));
  /**
   * true (padrão): a cena é desenhada direto na tela com tone mapping ACES do renderer.
   * O `env` põe false quando há cadeia de pós (lá o tom é aplicado no fim, à névoa também).
   */
  fogToneMapped = true;
  /** hora atual 0–24 */
  hour = 10;
  /** horas de jogo por segundo real (0 = parado) */
  timeScale = 0;
  /** clarão de raio 0..1 (decai sozinho) */
  flashK = 0;
  /** tempo acumulado (anima nuvens/estrelas) */
  time = 0;
  /** deslocamento acumulado das nuvens pelo vento (compartilhado com as volumétricas) */
  readonly windOff = new THREE.Vector2();
  /** direção do vento no plano (unitária) */
  readonly windDir = new THREE.Vector2(1, 0.35).normalize();
  private q: GfxQ;
  private dtS = 0;
  private transS = new THREE.Color();
  private irrS = new THREE.Color();
  private horS = new THREE.Color();
  private zenS = new THREE.Color();
  private fogS = new THREE.Color();
  private lat: number;
  private north: number;
  private ground = new THREE.Color('#5a6a48');
  private fogBase: number;
  private sunScale: number;
  /**
   * Fração da luz direta que sobra com o céu todo fechado (0,12 = nublado de verdade, quase sem sombra).
   * Jogo que precisa ler volume debaixo de tempestade (casas, árvores) sobe para ~0,4.
   */
  minSun = 0.12;
  /** 0 = noite de jogo (dá para ver tudo) … 1 = breu de verdade: sem lampião nem lua que clareie, só o que tem luz própria */
  breu = 0;
  private ambScale: number;
  private exposure: number;
  private altScale: number;
  private wFrom = copyWeather(WEATHER.fair, W(0, 0, 0, 0, 0, 0, 0, 0, 0));
  private wTo = copyWeather(WEATHER.fair, W(0, 0, 0, 0, 0, 0, 0, 0, 0));
  private wT = 1;
  private wDur = 1;
  private hTo: number | null = null;
  private hRate = 0;
  private lutClock = 0;
  private captureMat: THREE.ShaderMaterial | null = null;
  private fwd = new THREE.Vector3(0, 0, -1);
  private camY = 0;

  constructor(o: SkyOptions) {
    this.q = o.quality;
    this.hour = o.hour ?? 10;
    this.lat = ((o.latitude ?? -12) * Math.PI) / 180;
    this.north = ((o.north ?? 0) * Math.PI) / 180;
    if (o.ground !== undefined) this.ground.set(o.ground);
    this.fogBase = o.fogBase ?? 0.0035;
    this.sunScale = o.sunScale ?? 1;
    this.ambScale = o.ambientScale ?? 1;
    this.exposure = o.exposure ?? 1;
    this.altScale = o.altitudeScale ?? 0;
    if (o.weather) {
      const w = typeof o.weather === 'string' ? WEATHER[o.weather] : { ...WEATHER.fair, ...o.weather };
      copyWeather(w as WeatherState, this.weather);
      copyWeather(this.weather, this.wTo);
      copyWeather(this.weather, this.wFrom);
    }
    this.light = {
      dir: new THREE.Vector3(0.3, 0.8, 0.2).normalize(),
      sunDir: new THREE.Vector3(),
      moonDir: new THREE.Vector3(),
      sunColor: new THREE.Color(1, 1, 1),
      sunIntensity: 1.6,
      skyColor: new THREE.Color(0.7, 0.85, 1),
      groundColor: new THREE.Color(0.4, 0.4, 0.3),
      hemiIntensity: 1,
      fogColor: new THREE.Color(0.7, 0.85, 1),
      fogDensity: this.fogBase,
      zenith: new THREE.Color(),
      horizon: new THREE.Color(),
      night: 0,
      sunVis: 1,
    };
    this.uniforms = {
      uProjInv: { value: new THREE.Matrix4() },
      uCamWorld: { value: new THREE.Matrix4() },
      uLut: { value: this.atmo.texture },
      uSunAz: { value: new THREE.Vector2(1, 0) },
      uExposure: { value: this.exposure },
      uNightZen: { value: new THREE.Color(0.012, 0.026, 0.075) },
      uNightHor: { value: new THREE.Color(0.04, 0.07, 0.15) },
      uNight: { value: 0 },
      uSunDir: { value: this.light.sunDir },
      uMoonDir: { value: this.light.moonDir },
      uSunDisc: { value: new THREE.Color() },
      uSunGlow: { value: new THREE.Color() },
      uGround: { value: new THREE.Color() },
      uTime: { value: 0 },
      uFlash: { value: 0 },
      uStarK: { value: 0 },
      uNoise: { value: cloudNoise2D(this.q.tier >= 2 ? 256 : 128) },
      uWindOff: { value: this.windOff },
      uCover: { value: 0.4 },
      uCloudDensity: { value: 1 },
      uCloudLit: { value: new THREE.Color(1, 1, 1) },
      uCloudShade: { value: new THREE.Color(0.5, 0.55, 0.65) },
      uStorm: { value: 0 },
      uCloudRT: { value: null },
      uInvRes: { value: new THREE.Vector2(1, 1) },
      uCloudGain: { value: 1 },
    };
    this.material = this.makeMaterial(1, this.q.cloudOctaves, this.q.stars);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.name = 'gfx-sky';
    this.mesh.frustumCulled = false;
    // por último entre os opacos: só pinta onde a cena não desenhou
    this.mesh.renderOrder = 9000;
    this.mesh.onBeforeRender = (_r, _s, cam, _g, mat) => {
      const u = (mat as THREE.ShaderMaterial).uniforms;
      u.uProjInv.value.copy(cam.projectionMatrixInverse);
      u.uCamWorld.value.copy(cam.matrixWorld);
      (mat as THREE.ShaderMaterial).uniformsNeedUpdate = true;
    };
    this.refresh(true);
  }

  private makeMaterial(clouds: 0 | 1 | 2, oct: number, stars: boolean): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      name: 'gfx-sky',
      defines: { CLOUDS: clouds, OCT: oct, STARS: stars ? 1 : 0 },
      uniforms: this.uniforms,
      vertexShader: SKY_VS,
      fragmentShader: SKY_FS,
      depthWrite: false,
      depthTest: true,
      fog: false,
    });
  }

  /** As nuvens volumétricas entregam o alvo delas aqui (null volta para a camada 2D). */
  setCloudTarget(tex: THREE.Texture | null): void {
    const want = tex ? 2 : 1;
    this.uniforms.uCloudRT.value = tex;
    if (this.material.defines.CLOUDS !== want) {
      this.material.defines.CLOUDS = want;
      this.material.needsUpdate = true;
    }
  }
  /** tamanho do alvo em que a cena é desenhada (pixels), para ler o alvo das nuvens */
  setResolution(w: number, h: number): void {
    this.uniforms.uInvRes.value.set(1 / Math.max(1, w), 1 / Math.max(1, h));
  }
  /** material para capturar o céu num cubo (reflexos/PMREM): mesmas uniforms, nuvens 2D, sem estrelas */
  captureMaterial(): THREE.ShaderMaterial {
    if (!this.captureMat) this.captureMat = this.makeMaterial(1, 3, false);
    return this.captureMat;
  }

  /** Vai para a hora `hour` (0–24). `seconds` > 0 anima pelo caminho mais curto para a frente. */
  setTime(hour: number, seconds = 0): void {
    hour = ((hour % 24) + 24) % 24;
    if (seconds <= 0) {
      this.hour = hour;
      this.hTo = null;
      this.refresh(true);
      return;
    }
    let d = hour - this.hour;
    if (d < 0) d += 24;
    this.hTo = hour;
    this.hRate = d / seconds;
  }
  /** Troca o clima em `seconds` (padrão 6 s; 0 = na hora). */
  setWeather(w: WeatherName | Partial<WeatherState>, seconds = 6): void {
    const to = typeof w === 'string' ? WEATHER[w] : w;
    copyWeather(this.weather, this.wFrom);
    for (const k of NUM) if (to[k] !== undefined) (this.wTo[k] as number) = to[k] as number;
    if (to.tint) this.wTo.tint.copy(to.tint);
    if (seconds <= 0) {
      copyWeather(this.wTo, this.weather);
      this.wT = 1;
      this.refresh(true);
    } else {
      this.wT = 0;
      this.wDur = seconds;
    }
  }
  /** clarão de raio (ilumina nuvens e ambiente por um instante) */
  flash(k = 1): void {
    this.flashK = Math.max(this.flashK, k);
  }
  setGround(c: THREE.ColorRepresentation): void {
    this.ground.set(c);
    this.refresh(true);
  }

  /** Por quadro. `camera` é opcional (névoa do lado para onde se olha; altitude). */
  update(dt: number, camera?: THREE.Camera): void {
    if (!(dt > 0)) dt = 0;
    this.time += dt;
    this.dtS = dt;
    if (this.hTo !== null) {
      let d = this.hTo - this.hour;
      if (d < 0) d += 24;
      const step = this.hRate * dt;
      if (step >= d) {
        this.hour = this.hTo;
        this.hTo = null;
      } else this.hour = (this.hour + step) % 24;
    } else if (this.timeScale !== 0) this.hour = (((this.hour + this.timeScale * dt) % 24) + 24) % 24;
    if (this.wT < 1) {
      this.wT = Math.min(1, this.wT + dt / this.wDur);
      const k = this.wT * this.wT * (3 - 2 * this.wT);
      for (const key of NUM) (this.weather[key] as number) = (this.wFrom[key] as number) + ((this.wTo[key] as number) - (this.wFrom[key] as number)) * k;
      this.weather.tint.copy(this.wFrom.tint).lerp(this.wTo.tint, k);
    }
    if (this.flashK > 0) this.flashK = Math.max(0, this.flashK - dt * 4);
    const w = this.weather;
    const sp = 0.0012 * (0.5 + w.wind * 0.22);
    this.windOff.x += this.windDir.x * sp * dt;
    this.windOff.y += this.windDir.y * sp * dt;
    if (camera) {
      camera.getWorldDirection(this.fwd);
      this.camY = camera.matrixWorld.elements[13];
    }
    this.lutClock += dt;
    this.refresh(false);
  }

  /** recalcula sol/lua, tabela (se preciso) e as luzes derivadas */
  private refresh(force: boolean): void {
    const L = this.light;
    const w = this.weather;
    const u = this.uniforms;
    sunDirection(this.hour, L.sunDir, this.lat, 0.16, this.north);
    moonDirection(this.hour, L.moonDir, this.lat, this.north);
    const sy = L.sunDir.y;
    const overcast = Math.min(1, Math.max(0, (w.cover - 0.5) / 0.42)) * Math.min(1, w.density);
    // a tabela custa CPU: no máximo ~15 vezes por segundo (8 no Mínimo), e só se algo mudou
    const gap = this.q.tier <= 0 ? 0.12 : 0.066;
    if (force || this.lutClock >= gap) {
      this.lutClock = 0;
      this.atmo.update({ sun: L.sunDir, haze: w.haze + w.dust * 4, rayleigh: 1, overcast: overcast * (0.8 + w.storm * 0.9), ground: this.ground, altitude: Math.min(8000, Math.max(0, this.camY * this.altScale)) }, force);
    }
    // a tabela anda em degraus; o que vira luz/névoa é suavizado quadro a quadro (nada pisca)
    const sm = force ? 1 : 1 - Math.exp(-this.dtS / 0.2);
    this.transS.lerp(this.atmo.sunTrans, sm);
    this.irrS.lerp(this.atmo.skyIrr, sm);
    this.horS.lerp(this.atmo.horizon, sm);
    this.zenS.lerp(this.atmo.zenith, sm);
    const hl = Math.hypot(L.sunDir.x, L.sunDir.z) || 1;
    u.uSunAz.value.set(L.sunDir.x / hl, L.sunDir.z / hl);
    const noite = THREE.MathUtils.smoothstep(-sy, -0.02, 0.2);
    L.night = noite;
    const night = noite * (1 - 0.94 * this.breu);
    u.uNight.value = night * (1 - overcast * 0.6);
    u.uStarK.value = noite * (1 - Math.min(1, w.cover * 1.1)) * (1 - Math.min(1, w.fog + w.dust));
    u.uTime.value = this.time;
    u.uFlash.value = this.flashK;
    u.uExposure.value = this.exposure;
    // quanto do sol passa
    const sunVis = 1 - Math.min(0.97, Math.max(0, (w.cover - 0.25) / 0.7) * Math.min(1.2, w.density) * 0.85 + w.storm * 0.2);
    L.sunVis = sunVis;
    const T = this.transS;
    const dayK = THREE.MathUtils.smoothstep(sy, -0.06, 0.02);
    (u.uSunDisc.value as THREE.Color).copy(T).multiplyScalar(60 * this.exposure * dayK);
    (u.uSunGlow.value as THREE.Color).copy(T).multiplyScalar(2.2 * this.exposure * dayK * (0.25 + 0.75 * sunVis) * Math.min(2.2, 0.6 + w.haze * 0.4));
    // luz direta: sol de dia, lua de noite (as duas passam por ~0 na troca: sem salto)
    const sunI = lum(T) * 1.95 * dayK * (this.minSun + (1 - this.minSun) * sunVis) * this.sunScale;
    const moonUp = THREE.MathUtils.smoothstep(L.moonDir.y, -0.05, 0.15);
    const moonI = THREE.MathUtils.smoothstep(-sy, 0.04, 0.14) * (0.42 + 0.5 * moonUp) * (1 - overcast * 0.5) * this.sunScale * (1 - 0.95 * this.breu);
    if (sy > -0.05) {
      L.dir.copy(L.sunDir);
      if (L.dir.y < 0.06) {
        L.dir.y = 0.06;
        L.dir.normalize();
      }
      const m = Math.max(T.r, T.g, T.b, 1e-4);
      L.sunColor.setRGB(T.r / m, T.g / m, T.b / m).lerp(_c.setRGB(1, 1, 1), 0.12 + (1 - sunVis) * 0.5);
      L.sunIntensity = sunI;
    } else {
      if (L.moonDir.y > 0.12) L.dir.copy(L.moonDir);
      else L.dir.set(L.moonDir.x, 0.35, L.moonDir.z).normalize();
      L.sunColor.setRGB(0.6, 0.72, 1.0);
      L.sunIntensity = moonI;
    }
    // ambiente: irradiância do céu + piso de noite (criança precisa enxergar)
    const irr = this.irrS;
    _c.copy(irr).multiplyScalar(this.exposure * 4.2);
    const piso = 1 - 0.85 * this.breu * noite;
    _c.r += 0.19 * night + 0.02 * piso;
    _c.g += 0.27 * night + 0.02 * piso;
    _c.b += 0.46 * night + 0.025 * piso;
    // tempestade: ambiente mais frio e escuro; raio clareia
    _c.multiplyScalar(1 - w.storm * 0.3);
    const mA = Math.max(_c.r, _c.g, _c.b, 1e-4);
    L.skyColor.setRGB(_c.r / mA, _c.g / mA, _c.b / mA);
    // dessatura um pouco (céu azul puro deixa a sombra azul demais)
    const lg = lum(L.skyColor);
    L.skyColor.lerp(_c.setRGB(lg, lg, lg), 0.35);
    L.hemiIntensity = (Math.min(2.1, mA * 1.25) + this.flashK * 1.5) * this.ambScale;
    L.groundColor.copy(this.ground).multiplyScalar(0.45 + 0.5 * dayK * sunVis).lerp(L.skyColor, 0.25);
    // névoa: céu no horizonte do lado para onde a câmera olha
    _v.set(this.fwd.x, 0.045, this.fwd.z);
    if (_v.lengthSq() < 0.01) _v.set(1, 0.045, 0);
    _v.normalize();
    this.atmo.sample(_v, u.uSunAz.value.x, u.uSunAz.value.y, _c);
    this.fogS.lerp(_c, sm);
    L.fogColor.copy(this.fogS).lerp(this.horS, 0.45).multiplyScalar(this.exposure);
    L.fogColor.r += (u.uNightHor.value as THREE.Color).r * u.uNight.value;
    L.fogColor.g += (u.uNightHor.value as THREE.Color).g * u.uNight.value;
    L.fogColor.b += (u.uNightHor.value as THREE.Color).b * u.uNight.value;
    if (w.dust > 0.001) {
      const lf = Math.max(0.05, lum(L.fogColor));
      L.fogColor.lerp(_c.copy(w.tint).multiplyScalar(lf * 1.6), Math.min(0.9, w.dust));
    }
    L.fogColor.r += this.flashK * 0.25;
    L.fogColor.g += this.flashK * 0.28;
    L.fogColor.b += this.flashK * 0.35;
    L.fogDensity = this.fogBase * (1 + (w.haze - 1) * 0.22) + w.fog * 0.03 + w.rain * 0.004 + w.snow * 0.004 + w.dust * 0.02;
    L.zenith.copy(this.zenS).multiplyScalar(this.exposure).add(_c.copy(u.uNightZen.value as THREE.Color).multiplyScalar(u.uNight.value));
    L.horizon.copy(this.horS).multiplyScalar(this.exposure).add(_c.copy(u.uNightHor.value as THREE.Color).multiplyScalar(u.uNight.value));
    (u.uGround.value as THREE.Color).copy(L.fogColor).lerp(_c.copy(this.ground).multiplyScalar(0.25 + 0.6 * dayK), 0.5);
    // nuvens: cor iluminada e cor de sombra
    u.uCover.value = w.cover;
    u.uCloudDensity.value = w.density;
    u.uStorm.value = w.storm;
    const lit = u.uCloudLit.value as THREE.Color;
    const sh = u.uCloudShade.value as THREE.Color;
    const amb = _c.copy(irr).multiplyScalar(this.exposure * 3.1);
    amb.r += 0.012 * night + 0.01;
    amb.g += 0.018 * night + 0.01;
    amb.b += 0.035 * night + 0.012;
    lit.copy(T).multiplyScalar(1.45 * this.exposure * dayK).add(amb);
    // luar nas nuvens
    lit.r += 0.035 * night * moonUp;
    lit.g += 0.045 * night * moonUp;
    lit.b += 0.075 * night * moonUp;
    sh.copy(amb).multiplyScalar(0.62 - w.storm * 0.34);
    lit.lerp(sh, w.storm * 0.55);
  }

  /** Copia a luz derivada para as luzes/névoa da cena. `dist` = distância da luz ao alvo. */
  applyLights(o: { sun?: THREE.DirectionalLight; hemi?: THREE.HemisphereLight; fog?: THREE.FogExp2 | THREE.Fog | null; target?: THREE.Vector3; dist?: number }): void {
    const L = this.light;
    if (o.sun) {
      const d = o.dist ?? 60;
      const t = o.target ?? o.sun.target.position;
      o.sun.position.set(t.x + L.dir.x * d, t.y + L.dir.y * d, t.z + L.dir.z * d);
      o.sun.color.copy(L.sunColor);
      o.sun.intensity = L.sunIntensity + this.flashK * 2;
    }
    if (o.hemi) {
      o.hemi.color.copy(L.skyColor);
      o.hemi.groundColor.copy(L.groundColor);
      o.hemi.intensity = L.hemiIntensity;
    }
    if (o.fog) {
      // sem pós, o three mistura a névoa DEPOIS do tom (a cor não passa pelo ACES): entrega a cor já
      // com o tom aplicado, senão a névoa fica mais clara que o céu no horizonte
      if (this.fogToneMapped) acesColor(L.fogColor, o.fog.color);
      else o.fog.color.copy(L.fogColor);
      if ((o.fog as THREE.FogExp2).isFogExp2) (o.fog as THREE.FogExp2).density = L.fogDensity;
    }
  }

  dispose(): void {
    this.mesh.parent?.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.captureMat?.dispose();
    this.atmo.dispose();
  }
}
