/* ============================================================
 *  GFX — NUVENS VOLUMÉTRICAS (níveis Médio/Alto).
 *  Raymarch de uma camada de nuvens (ruído 3D perlin-worley gerado NA GPU,
 *  uma vez) num alvo de BAIXA resolução (1/4 ou 1/3 da tela), com tremor
 *  por quadro e REPROJEÇÃO temporal (o quadro anterior é reaproveitado: cada
 *  quadro só paga ~1/6 das amostras que a imagem final tem).
 *  O céu (sky.ts) lê esse alvo e compõe: nuvens ficam atrás de toda a cena.
 *  Nos níveis baixos (ou sem alvo float/3D) nada disto roda: o céu usa a
 *  camada 2D de ruído, com as mesmas cores e a mesma cobertura.
 *
 *    const clouds = new Clouds(renderer, sky, gfxQ(tier));
 *    clouds.resize(w, h);            // tamanho do alvo da cena em pixels
 *    clouds.render(camera);          // por quadro, ANTES de desenhar a cena
 *
 *  Custo por quadro: 1 passe de tela cheia a (escala × tela)², 14–22 passos
 *  × (1 + 2–3 de luz) leituras de textura 3D só onde há nuvem.
 * ============================================================ */
import * as THREE from 'three';
import { cloudNoise2D, jitterTex } from './noise';
import { gfxCaps, type GfxQ } from './quality';
import { SKY_LUT_GLSL, type Sky } from './sky';

const FS_VS = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/* ---- gerador do ruído 3D (uma fatia por chamada) ---- */
const NOISE_FS = /* glsl */ `
precision highp float;
varying vec2 vUv; uniform float uZ;
vec3 hash33(vec3 p){
  p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
float worley(vec3 uvw, float f){
  vec3 p = uvw * f; vec3 id = floor(p); vec3 fr = fract(p);
  float m = 1.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 o = vec3(float(x), float(y), float(z));
    vec3 h = hash33(mod(id + o, f));
    vec3 d = o + h - fr;
    m = min(m, dot(d, d));
  }
  return 1.0 - min(1.0, sqrt(m));
}
float vnoise(vec3 uvw, float f){
  vec3 p = uvw * f; vec3 i = floor(p); vec3 w = fract(p); w = w * w * w * (w * (w * 6.0 - 15.0) + 10.0);
  float a = hash33(mod(i, f)).x, b = hash33(mod(i + vec3(1,0,0), f)).x, c = hash33(mod(i + vec3(0,1,0), f)).x, d = hash33(mod(i + vec3(1,1,0), f)).x;
  float e = hash33(mod(i + vec3(0,0,1), f)).x, g = hash33(mod(i + vec3(1,0,1), f)).x, h = hash33(mod(i + vec3(0,1,1), f)).x, k = hash33(mod(i + vec3(1,1,1), f)).x;
  return mix(mix(mix(a, b, w.x), mix(c, d, w.x), w.y), mix(mix(e, g, w.x), mix(h, k, w.x), w.y), w.z);
}
void main(){
  vec3 p = vec3(vUv, uZ);
  float pf = vnoise(p, 4.0) * 0.5 + vnoise(p, 8.0) * 0.25 + vnoise(p, 16.0) * 0.15 + vnoise(p, 32.0) * 0.1;
  float w1 = worley(p, 4.0), w2 = worley(p, 8.0), w3 = worley(p, 16.0);
  float wf = w1 * 0.625 + w2 * 0.25 + w3 * 0.125;
  // perlin-worley: o fbm dá a massa, o Worley recorta as "couves-flores"
  float pw = clamp((pf * 1.25 - (1.0 - wf) * 0.55) / 0.72, 0.0, 1.0);
  float det = w2 * 0.55 + w3 * 0.3 + worley(p, 32.0) * 0.15;
  gl_FragColor = vec4(pw, det, wf, 1.0);
}`;

const MARCH_FS = /* glsl */ `
precision highp float;
precision highp sampler3D;
${SKY_LUT_GLSL}
uniform mat4 uProjInv; uniform mat4 uCamWorld; uniform mat4 uPrevVP;
uniform sampler3D uNoise3; uniform sampler2D uNoise; uniform sampler2D uJitter; uniform sampler2D uHistory;
uniform vec3 uCamKm; uniform vec3 uLightDir; uniform vec3 uCloudLit; uniform vec3 uCloudShade; uniform vec3 uSunGlow;
uniform float uCover; uniform float uCloudDensity; uniform float uStorm; uniform vec2 uWindOff; uniform float uFrame; uniform float uBlend; uniform vec2 uRes; uniform float uEncode;
varying vec2 vUv;
const float RC = 420.0;   // raio "de mentira" (km): curva a camada até o horizonte
float H0, H1;
float hgt(vec3 o, vec3 d, float t){ return o.y + d.y * t + t * t / (2.0 * RC); }
float density(vec3 p, float h, bool detail){
  float hf = (h - H0) / (H1 - H0);
  if (hf <= 0.0 || hf >= 1.0) return 0.0;
  // mesma velocidade angular da camada 2D (lá o vento soma direto na coordenada de ruído de uma camada a ~1,5 km)
  vec2 w = uWindOff * 1.6;
  // a altura entra 2,5x mais rápido no ruído: a nuvem muda de forma ao subir (sem isso ela é um
  // desenho 2D "extrudado" e vira riscos radiais olhando para cima)
  vec2 c2 = vec2(p.x * 0.085 + w.x, p.z * 0.085 + w.y);
  vec3 q = vec3(c2.x * 2.1, h * 0.36, c2.y * 2.1);
  // cobertura em duas escalas largas (2D): junta os cúmulos em grupos com céu aberto entre eles
  float cov = uCover + (texture2D(uNoise, c2 * 0.115 + 0.37).a - 0.5) * 0.5 + (texture2D(uNoise, c2 * 0.9 + 0.11).r - 0.5) * 0.36;
  float base = texture(uNoise3, q).r;
  // cúmulo: base chata, topo redondo e mais estreito que a base; tempestade é mais alta e maciça
  float prof = smoothstep(0.0, 0.06, hf) * (1.0 - smoothstep(mix(0.4, 0.65, uStorm), 1.0, hf));
  float th = mix(0.86, 0.3, clamp(cov, 0.0, 1.0)) + hf * mix(0.2, 0.06, uStorm);
  float d = (base - th) / (1.0 - th) * prof;
  if (d <= 0.0) return 0.0;
  if (detail) {
    // erosão: o ruído fino come só a beirada (o miolo fica cheio) → couve-flor
    float e = texture(uNoise3, q * 3.1 + vec3(w.x * 0.5, 0.0, 0.0)).g;
    d -= (1.0 - e) * 0.3 * (1.0 - smoothstep(0.0, 0.45, d));
    if (d <= 0.0) return 0.0;
  }
  // silhueta definida: a densidade chega ao máximo logo depois da borda
  return smoothstep(0.0, 0.2, d) * uCloudDensity;
}
void main(){
  vec2 ndc = vUv * 2.0 - 1.0;
  vec4 v4 = uProjInv * vec4(ndc, 1.0, 1.0);
  vec3 d = normalize(mat3(uCamWorld) * (v4.xyz / v4.w));
  H0 = mix(1.5, 0.9, uStorm);
  H1 = H0 + mix(1.5, 3.2, uStorm);
  vec3 o = uCamKm;
  // entrada/saída na camada curva (fórmula fechada)
  float t0, t1;
  if (o.y < H0) {
    float s0 = d.y * d.y + 2.0 * (H0 - o.y) / RC;
    float s1 = d.y * d.y + 2.0 * (H1 - o.y) / RC;
    t0 = RC * (-d.y + sqrt(s0)); t1 = RC * (-d.y + sqrt(s1));
  } else if (o.y < H1) {
    t0 = 0.0;
    float sd0 = d.y * d.y - 2.0 * (o.y - H0) / RC;
    if (d.y < 0.0 && sd0 > 0.0) t1 = RC * (-d.y - sqrt(sd0));
    else t1 = RC * (-d.y + sqrt(d.y * d.y + 2.0 * (H1 - o.y) / RC));
  } else {
    float sd1 = d.y * d.y - 2.0 * (o.y - H1) / RC;
    if (d.y >= 0.0 || sd1 <= 0.0) { t0 = 0.0; t1 = -1.0; }
    else {
      t0 = RC * (-d.y - sqrt(sd1));
      float sd0 = d.y * d.y - 2.0 * (o.y - H0) / RC;
      t1 = sd0 > 0.0 ? RC * (-d.y - sqrt(sd0)) : RC * (-d.y + sqrt(sd1));
    }
  }
  const float MAXD = 60.0;
  t1 = min(t1, MAXD);
  vec3 col = vec3(0.0); float T = 1.0; float tAvg = 0.0; float wAvg = 0.0;
  if (t1 > t0) {
    float seg = min(t1 - t0, 14.0);
    float dt = seg / float(STEPS);
    float jit = fract(texture2D(uJitter, gl_FragCoord.xy / 64.0).r + uFrame * 0.61803398875);
    float t = t0 + dt * jit;
    float cosT = dot(d, uLightDir);
    // fase de duas lobos (pra frente forte + pra trás fraco)
    float g1 = 0.72, g2 = -0.25;
    float ph = mix((1.0 - g2 * g2) / pow(1.0 + g2 * g2 - 2.0 * g2 * cosT, 1.5), (1.0 - g1 * g1) / pow(1.0 + g1 * g1 - 2.0 * g1 * cosT, 1.5), 0.55) * 0.5 + 0.35;
    // sombra própria curta e vinda de cima: com o sol baixo a marcha comprida atravessava várias
    // nuvens e riscava o céu inteiro a partir do sol; assim ela só modela o volume (topo claro, base escura)
    vec3 Ld = normalize(vec3(uLightDir.x, max(uLightDir.y, 0.45), uLightDir.z));
    float lstep = 0.11;
    for (int i = 0; i < STEPS; i++) {
      vec3 p = o + d * t;
      float h = hgt(o, d, t);
      float dn = density(p, h, true);
      if (dn > 0.002) {
        // luz: poucos passos crescentes em direção ao sol
        float od = 0.0; float ls = lstep;
        vec3 lp = p; float lh = h;
        for (int j = 0; j < LSTEPS; j++) {
          lp += Ld * ls; lh += Ld.y * ls;
          od += density(lp, lh, false) * ls;
          ls *= 1.7;
        }
        float sig = dn * 7.0;
        // extinção em direção ao sol + piso de espalhamento múltiplo (o miolo não fica preto)
        float Tl = max(exp(-od * 14.0), exp(-od * 3.5) * 0.22);
        // "pó de açúcar": bordas viradas para o sol mais escuras, miolo claro
        float powder = 1.0 - exp(-od * 18.0 - dn * 2.0);
        float hf = clamp((h - H0) / (H1 - H0), 0.0, 1.0);
        // base cinzenta, topo claro: é o que dá volume olhando de baixo
        vec3 amb = mix(uCloudShade * 0.34, uCloudShade * 1.1 + uCloudLit * 0.12, hf * hf * (3.0 - 2.0 * hf));
        vec3 S = (uCloudLit * Tl * mix(0.55, 1.0, powder) * ph * 1.25 + amb);
        S += uSunGlow * pow(max(cosT, 0.0), 8.0) * Tl * 0.35;
        float Ts = exp(-sig * dt);
        col += T * S * (1.0 - Ts);
        tAvg += t * T * (1.0 - Ts); wAvg += T * (1.0 - Ts);
        T *= Ts;
        if (T < 0.02) { T = 0.0; break; }
      }
      t += dt;
    }
  }
  // perspectiva aérea: nuvem longe se dissolve na cor do céu daquela direção
  if (wAvg > 1e-4) {
    float dist = tAvg / wAvg;
    float far = 1.0 - exp(-dist * dist * 0.0011);
    far = max(far, smoothstep(MAXD * 0.6, MAXD, dist));
    vec3 skyC = skyLut(d) * (1.0 - T);
    col = mix(col, skyC, clamp(far, 0.0, 1.0));
    // e bem longe ela some de verdade (fica o céu limpo): sem isto a soma de nuvens miúdas no
    // horizonte virava uma faixa cinza larga entre as nuvens e o mar
    float gone = smoothstep(0.5, 0.97, far);
    col *= 1.0 - gone; T = mix(T, 1.0, gone);
    // some suave na linha do horizonte
    // (largo: vistas de lado, rente ao horizonte, as nuvens se empilham numa faixa cinza)
    float hz = smoothstep(0.0, 0.12, d.y + (o.y > H0 ? 1.0 : 0.0));
    col *= hz; T = mix(1.0, T, hz);
  }
  vec4 cur = vec4(col * uEncode, T);
  // reprojeção: as nuvens estão "no infinito", só a rotação da câmera importa
  vec4 pc = uPrevVP * vec4(d, 0.0);
  vec2 puv = pc.xy / pc.w * 0.5 + 0.5;
  float ok = pc.w > 0.0 && puv.x > 0.0 && puv.x < 1.0 && puv.y > 0.0 && puv.y < 1.0 ? 1.0 : 0.0;
  vec4 hist = texture2D(uHistory, puv);
  gl_FragColor = mix(cur, hist, ok * (1.0 - uBlend));
}`;

const _m = new THREE.Matrix4();
const _v = new THREE.Matrix4();

export class Clouds {
  /** true se o caminho volumétrico está ativo (senão o céu segue com a camada 2D) */
  readonly enabled: boolean;
  /** escala mundo → km de nuvem (paralaxe ao andar). Padrão 1 m de cena = 1 m. Voo pode usar valores maiores. */
  worldScale = 0.001;
  /** altitude extra da câmera em km (ex.: avião entre as nuvens) */
  altitudeKm = 0;
  private noise3: THREE.WebGL3DRenderTarget | null = null;
  private rt: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] | null = null;
  private cur = 0;
  private mat: THREE.ShaderMaterial | null = null;
  private quad: THREE.Mesh | null = null;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private prevVP = new THREE.Matrix4();
  private frame = 0;
  private reset = true;
  private w = 0;
  private h = 0;
  /** passes e pixels do último quadro (telemetria) */
  readonly stats = { passes: 0, width: 0, height: 0 };

  constructor(
    private renderer: THREE.WebGLRenderer,
    private sky: Sky,
    private q: GfxQ,
  ) {
    const caps = gfxCaps(renderer);
    let ok = q.clouds === 'volume' && caps.tex3d;
    if (ok) {
      try {
        this.noise3 = this.buildNoise(q.cloudNoise);
      } catch {
        ok = false;
      }
      if (!this.noise3) ok = false;
    }
    this.enabled = ok;
    if (!ok) return;
    const su = sky.uniforms;
    this.mat = new THREE.ShaderMaterial({
      name: 'gfx-clouds',
      defines: { STEPS: q.cloudSteps, LSTEPS: q.cloudLightSteps },
      uniforms: {
        uLut: su.uLut,
        uSunAz: su.uSunAz,
        uExposure: su.uExposure,
        uNightZen: su.uNightZen,
        uNightHor: su.uNightHor,
        uNight: su.uNight,
        uProjInv: { value: new THREE.Matrix4() },
        uCamWorld: { value: new THREE.Matrix4() },
        uPrevVP: { value: this.prevVP },
        uNoise3: { value: this.noise3!.texture },
        uNoise: { value: cloudNoise2D(256) },
        uJitter: { value: jitterTex() },
        uHistory: { value: null },
        uCamKm: { value: new THREE.Vector3() },
        uLightDir: { value: sky.light.dir },
        uCloudLit: su.uCloudLit,
        uCloudShade: su.uCloudShade,
        uSunGlow: su.uSunGlow,
        uCover: su.uCover,
        uCloudDensity: su.uCloudDensity,
        uStorm: su.uStorm,
        uWindOff: su.uWindOff,
        uFrame: { value: 0 },
        uBlend: { value: 1 },
        uRes: { value: new THREE.Vector2(1, 1) },
        uEncode: { value: caps.halfFloat ? 1 : 0.5 }, // sem float: guarda metade (0..2 em 8 bits), o céu devolve
      },
      vertexShader: FS_VS,
      fragmentShader: MARCH_FS,
      depthTest: false,
      depthWrite: false,
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(g, this.mat);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  /** gera o ruído 3D na GPU, fatia por fatia (uma vez) */
  private buildNoise(n: number): THREE.WebGL3DRenderTarget | null {
    const r = this.renderer;
    const rt = new THREE.WebGL3DRenderTarget(n, n, n, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: false });
    rt.texture.wrapS = rt.texture.wrapT = rt.texture.wrapR = THREE.RepeatWrapping;
    rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter;
    rt.texture.generateMipmaps = false;
    const mat = new THREE.ShaderMaterial({ uniforms: { uZ: { value: 0 } }, vertexShader: FS_VS, fragmentShader: NOISE_FS, depthTest: false, depthWrite: false });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    const sc = new THREE.Scene();
    sc.add(m);
    const prev = r.getRenderTarget();
    const prevAuto = r.autoClear;
    const xr = r.xr.enabled;
    r.xr.enabled = false;
    r.autoClear = true;
    let ok = true;
    for (let z = 0; z < n; z++) {
      mat.uniforms.uZ.value = (z + 0.5) / n;
      r.setRenderTarget(rt, z);
      if (z === 0) {
        const gl = r.getContext();
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          ok = false;
          break;
        }
      }
      r.render(sc, this.cam);
    }
    r.setRenderTarget(prev);
    r.autoClear = prevAuto;
    r.xr.enabled = xr;
    g.dispose();
    mat.dispose();
    if (!ok) {
      rt.dispose();
      return null;
    }
    return rt;
  }

  /** `w`,`h` = tamanho em pixels do alvo onde a cena é desenhada */
  resize(w: number, h: number): void {
    this.sky.setResolution(w, h);
    if (!this.enabled) return;
    const cw = Math.max(8, Math.round(w * this.q.cloudScale));
    const ch = Math.max(8, Math.round(h * this.q.cloudScale));
    if (cw === this.w && ch === this.h) return;
    this.w = cw;
    this.h = ch;
    const half = gfxCaps(this.renderer).halfFloat;
    const mk = () => {
      const t = new THREE.WebGLRenderTarget(cw, ch, { type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false });
      t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter;
      t.texture.generateMipmaps = false;
      return t;
    };
    this.rt?.[0].dispose();
    this.rt?.[1].dispose();
    this.rt = [mk(), mk()];
    this.mat!.uniforms.uRes.value.set(cw, ch);
    this.reset = true;
    this.stats.width = cw;
    this.stats.height = ch;
  }

  /** quanto a origem do desenho já andou (m): sem isto a nuvem pularia quando o mundo é puxado de volta */
  readonly org = new THREE.Vector2();

  /** Raymarch do quadro. Chame antes de desenhar a cena (o céu lê o resultado). */
  render(camera: THREE.Camera): void {
    this.stats.passes = 0;
    if (!this.enabled || !this.rt || !this.mat) {
      this.sky.setCloudTarget(null);
      return;
    }
    // céu limpo de verdade: nem roda
    if (this.sky.weather.cover < 0.02) {
      this.sky.setCloudTarget(null);
      this.reset = true;
      return;
    }
    const r = this.renderer;
    const u = this.mat.uniforms;
    camera.updateMatrixWorld();
    u.uProjInv.value.copy(camera.projectionMatrixInverse);
    u.uCamWorld.value.copy(camera.matrixWorld);
    const e = camera.matrixWorld.elements;
    (u.uCamKm.value as THREE.Vector3).set((e[12] + this.org.x) * this.worldScale, Math.max(0, e[13] * this.worldScale + this.altitudeKm), (e[14] + this.org.y) * this.worldScale);
    u.uFrame.value = this.frame++ % 64;
    u.uBlend.value = this.reset ? 1 : this.q.tier >= 3 ? 0.12 : 0.1;
    const dst = this.rt[this.cur];
    const src = this.rt[1 - this.cur];
    u.uHistory.value = src.texture;
    const prev = r.getRenderTarget();
    const prevAuto = r.autoClear;
    const xr = r.xr.enabled;
    r.xr.enabled = false;
    r.autoClear = false;
    r.setRenderTarget(dst);
    r.render(this.scene, this.cam);
    r.setRenderTarget(prev);
    r.autoClear = prevAuto;
    r.xr.enabled = xr;
    this.stats.passes = 1;
    // VP só de rotação do quadro atual → "anterior" do próximo
    _v.copy(camera.matrixWorldInverse);
    _v.elements[12] = _v.elements[13] = _v.elements[14] = 0;
    this.prevVP.copy(_m.multiplyMatrices(camera.projectionMatrix, _v));
    this.sky.setCloudTarget(dst.texture);
    this.sky.uniforms.uCloudGain.value = 1 / (u.uEncode.value as number);
    this.cur = 1 - this.cur;
    this.reset = false;
  }
  /** força descartar o histórico (corte de câmera/teleporte de rotação) */
  invalidate(): void {
    this.reset = true;
  }

  dispose(): void {
    this.sky.setCloudTarget(null);
    this.noise3?.dispose();
    this.rt?.[0].dispose();
    this.rt?.[1].dispose();
    this.mat?.dispose();
    this.quad?.geometry.dispose();
    this.noise3 = null;
    this.rt = null;
  }
}
