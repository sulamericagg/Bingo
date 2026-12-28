/* ============================================================
 *  GFX — FOGO.
 *  Labaredas que sobem, se dividem e se soltam (ruído animado com borda
 *  suave), base azulada, leito de brasa pulsando, clarão no chão, faíscas,
 *  fumaça fina, luz que oscila e, no Alto, ar tremendo (passe final do pós).
 *
 *  Uma fogueira = 2 chamadas de desenho (chamas + brasa/clarão) em TODOS os
 *  níveis; faíscas no próprio shader (não dependem do pool de partículas).
 *  Não há geometria de chama: são placas viradas para a câmera cujo contorno
 *  é o ruído, então nunca aparece triângulo, cone ou degrau de cor.
 *
 *    const fogo = new Fire(env.quality, { scale: 1, size: 0.6, particles: env.particles, post: env.post });
 *    fogo.object.position.set(x, yDoChao, z);
 *    scene.add(fogo.object);
 *    // por quadro:
 *    fogo.size = lenha;                 // 0 brasa … 1 fogueirão
 *    fogo.wind.set(ventoX, ventoZ);     // m/s
 *    fogo.rain = chuva;                 // 0..1
 *    fogo.update(dt, camera);
 *
 *  Receitas: tocha `{ scale: 0.28, embers: false }`; fogão a gás `{ scale: 0.12, blue: 1, embers: false,
 *  smoke: 0 }`; incêndio de casa `{ scale: 2.2, width: 3, billboard: false }` (uma placa por parede/janela);
 *  jangada: fogueira normal filha do convés (a chama sobe sempre no eixo do mundo).
 * ============================================================ */
import * as THREE from 'three';
import { cloudNoise2D, rng } from './noise';
import type { GfxQ } from './quality';
import type { Emitter, GpuParticles } from './particles';
import type { Post } from './post';
import { gfxTime } from './pbr';

export interface FireOptions {
  /** tamanho em metros: a chama de uma fogueira média (size 0,5) tem ~1,1 × scale de altura */
  scale?: number;
  /** 0 = só brasa … 1 = fogueirão */
  size?: number;
  /** 0 = lenha (laranja com base azul) … 1 = gás (chama azul de fogão) */
  blue?: number;
  /** largura da frente de fogo em múltiplos da largura normal (1 = fogueira; 3+ = parede em chamas) */
  width?: number;
  /** true (padrão): as placas viram para a câmera; false: ficam no plano XY do objeto (parede, janela) */
  billboard?: boolean;
  /** leito de brasa e clarão no chão (padrão true; tocha e fogão: false) */
  embers?: boolean;
  /** luz pontual que oscila (padrão: do Baixo para cima; o clarão no chão existe em todos os níveis) */
  light?: boolean;
  /** pool de partículas do ambiente: fumaça fina e brasas soltas (opcional) */
  particles?: GpuParticles | null;
  /** pós do ambiente: ar tremendo sobre o fogo (só faz efeito no Alto) */
  post?: Post | null;
  /** 0..1 quanta fumaça (padrão 1) */
  smoke?: number;
  seed?: number;
}

const FLAME_VS = /* glsl */ `
attribute vec3 aC;
uniform vec3 uDim; uniform vec3 uLean;
varying vec2 vUv; varying float vL;
void main() {
  vUv = aC.xy; vL = aC.z;
  vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 up = vec3(0.0, 1.0, 0.0);
  vec3 right; vec3 upB = up; vec3 fwd;
  if (uDim.z > 0.5) {
    vec3 tc = normalize(cameraPosition - c);
    vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    // de cima a placa deita para a câmera (senão o fogo some de perfil)
    float top = smoothstep(0.62, 0.96, abs(tc.y));
    right = normalize(mix(normalize(cross(up, tc) + camR * 1e-3), camR, top));
    upB = normalize(mix(up, camU, top));
    fwd = tc;
  } else {
    right = normalize((modelMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
    fwd = normalize((modelMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
  }
  float k = aC.z * 0.5;
  float w = uDim.x * mix(1.18, 0.66, k);
  float h = uDim.y * mix(1.08, 0.7, k);
  vec3 p = c + right * aC.x * w * 0.5 + upB * (aC.y - 0.03) * h + fwd * (aC.z * 0.04 * uDim.x);
  // o vento deita a chama (mais no alto)
  p += uLean * (aC.y * aC.y) * h;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const FLAME_FS = /* glsl */ `
precision highp float;
uniform sampler2D uN;
uniform float uTime; uniform float uBlue; uniform float uWide; uniform float uSeed; uniform float uGain; uniform float uAmt; uniform float uTurb;
varying vec2 vUv; varying float vL;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  // interpolação pode dar −0,0000001 na borda: pow de negativo vira NaN e o bloom espalha pela tela
  float y = clamp(vUv.y, 0.0, 1.0);
  float x = vUv.x;
  float t = uTime * (1.0 + 0.22 * vL);
  float asp = max(1.0, uWide);
  // ruído que sobe: formas grandes que rolam + línguas finas mais rápidas
  vec2 q = vec2(x * 0.3 * asp + uSeed + vL * 0.37, y * 0.4 - t * 0.5);
  vec4 a = texture2D(uN, q);
  vec4 b = texture2D(uN, q * 2.2 + vec2(0.31, -t * 0.42));
  float n = a.r * 0.62 + b.g * 0.38;
  // a chama inteira serpenteia (mais no alto e com vento)
  float sway = (texture2D(uN, vec2(uSeed + vL * 0.2, y * 0.22 - t * 0.21)).a - 0.5) * (0.9 + uTurb);
  x += sway * y * 1.1 / asp + (b.b - 0.5) * 0.22 * y;
  // envelope: fogueira = base larga que fecha em ponta; frente larga = cortina com línguas
  float tongue = texture2D(uN, vec2(x * 0.16 * asp + uSeed * 3.0, t * 0.07)).a;
  float point = 1.0 - abs(x) * (1.2 + 1.9 * y);
  float wall = smoothstep(1.0, 0.82, abs(x)) * (0.55 + 0.9 * tongue);
  float env = mix(point, wall, smoothstep(1.0, 2.0, uWide)) - pow(y, 1.5) * 1.25;
  // o ruído come mais no alto: as línguas se dividem e pedaços se soltam e somem subindo
  float d = env + (n - 0.5) * (0.5 + 1.7 * y) + 0.16;
  float al = smoothstep(0.0, 0.2, d);
  float core = smoothstep(0.3, 0.85, d);
  // cor pela "temperatura": vermelho escuro na borda, laranja, amarelo, miolo quase branco
  vec3 c = mix(vec3(0.85, 0.13, 0.015), vec3(1.0, 0.5, 0.06), smoothstep(0.04, 0.34, d));
  c = mix(c, vec3(1.0, 0.82, 0.3), smoothstep(0.3, 0.62, d));
  c = mix(c, vec3(1.0, 0.96, 0.78), core * (1.0 - 0.55 * y));
  // topo mais frio (vira fumaça)
  c *= mix(vec3(1.0), vec3(0.8, 0.5, 0.42), smoothstep(0.45, 1.0, y));
  // base azulada (combustão limpa junto da lenha) e chama de gás
  vec3 gas = mix(vec3(0.08, 0.26, 1.0), vec3(0.6, 0.84, 1.0), core);
  float bl = max(uBlue, (1.0 - smoothstep(0.02, 0.2, y)) * 0.7 * (1.0 - core));
  c = mix(c, gas, bl);
  // camada de trás mais escura e vermelha, miolo da frente mais claro
  c *= mix(vec3(0.8, 0.62, 0.55), vec3(1.0), min(vL, 1.0)) * (1.0 + 0.2 * max(vL - 1.0, 0.0));
  // nada encosta na borda da placa
  al *= smoothstep(0.0, 0.05, y) * (1.0 - smoothstep(0.84, 1.0, y)) * smoothstep(1.0, 0.84, abs(vUv.x));
  al *= uAmt;
  float op = mix(0.42, 0.8, core) * mix(0.7, 1.0, min(vL, 1.0));
  vec3 col = c * al * uGain;
  float alpha = al * op;
  // faíscas que sobem e apagam (só na camada do meio)
  if (vL > 0.5 && vL < 1.5) {
    vec2 g = vec2(vUv.x * 7.0 * asp + sway * 2.0 * y, y * 5.0 - uTime * 1.25);
    vec2 cell = floor(g);
    float hs = h21(cell + uSeed * 31.0);
    vec2 o = vec2(hs, h21(cell + 7.1)) - 0.5;
    o.x += sin(uTime * 3.0 + hs * 30.0) * 0.18;
    float sd = length((fract(g) - 0.5 - o * 0.6) * vec2(1.0, 0.55));
    float sk = smoothstep(0.075, 0.0, sd) * step(0.72, hs) * smoothstep(0.12, 0.3, y) * (1.0 - smoothstep(0.55, 0.98, y)) * smoothstep(1.0, 0.7, abs(vUv.x));
    col += vec3(1.0, 0.62, 0.2) * sk * 1.6 * uGain * uAmt * (1.0 - uBlue);
    alpha = max(alpha, sk * 0.5 * uAmt * (1.0 - uBlue));
  }
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const BED_VS = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const BED_FS = /* glsl */ `
precision highp float;
uniform sampler2D uN;
uniform float uTime; uniform float uSeed; uniform float uEr; uniform float uHeat; uniform float uGlow; uniform float uGain; uniform float uBlue;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  vec2 np = p / uEr * 0.3 + uSeed;
  vec4 n = texture2D(uN, np);
  vec4 n2 = texture2D(uN, np * 2.6 + 0.21);
  // leito de carvão: borda irregular, pedaços (couve-flor do ruído) e cinza na beirada
  float rr = r / uEr + (n.a - 0.5) * 0.55 + (n2.b - 0.5) * 0.25;
  float bed = smoothstep(1.0, 0.72, rr);
  float lump = n2.g;
  // brasa: brilha nas frestas entre os pedaços e pulsa devagar, cada canto no seu tempo
  float pulse = 0.62 + 0.38 * sin(uTime * 1.6 + n.r * 14.0 + n2.b * 5.0);
  float heat = clamp((1.0 - lump) * 1.7 - 0.25 + (1.0 - rr) * 0.45, 0.0, 1.0) * pulse * uHeat;
  vec3 ec = mix(vec3(0.035, 0.03, 0.028), vec3(0.14, 0.13, 0.125), smoothstep(0.55, 1.0, rr) * n2.b);
  ec = mix(ec, vec3(0.55, 0.05, 0.0), smoothstep(0.08, 0.4, heat));
  ec = mix(ec, vec3(1.0, 0.36, 0.04), smoothstep(0.35, 0.7, heat));
  ec = mix(ec, vec3(1.0, 0.8, 0.32), smoothstep(0.7, 1.0, heat));
  ec *= 1.0 + heat * (uGain - 1.0);
  // clarão no chão: cai com a distância e treme junto com a chama
  float gl = exp(-r * r * 4.2) * smoothstep(1.0, 0.72, r) * uGlow;
  vec3 gc = mix(vec3(1.0, 0.46, 0.12), vec3(0.3, 0.5, 1.0), uBlue) * gl;
  gl_FragColor = vec4(ec * bed + gc * (1.0 - bed * 0.6), bed * 0.94);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const _v = new THREE.Vector3();

export class Fire {
  /** ponha na cena (ou como filho do que carrega o fogo) e posicione no chão/na ponta da tocha */
  readonly object = new THREE.Group();
  /** 0 = só brasa … 1 = fogueirão (pode mexer todo quadro) */
  size: number;
  /** vento em m/s (x, z do mundo): deita a chama e leva fumaça e faíscas */
  readonly wind = new THREE.Vector2();
  /** chuva 0..1: abafa a chama, mais fumaça e vapor */
  rain = 0;
  blue: number;
  /** 0..1 força da luz e do clarão no chão (de dia o sol ganha: use ~0,3) */
  dim = 1;
  /** luz pontual (null no Mínimo ou com `light: false`); fica sempre na cena, só a intensidade muda */
  readonly light: THREE.PointLight | null;
  /** brilho atual 0..~1,2 já com a oscilação (para som, ou para clarear o que você quiser) */
  glow = 0;
  /** quanto o fogo está aceso de fato (size depois de vento/chuva, suavizado) */
  level = 0;
  readonly scale: number;
  private flames: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private bed: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null = null;
  private fx: GpuParticles | null;
  private post: Post | null;
  private smokeE: Emitter | null = null;
  private emberE: Emitter | null = null;
  private smokeK: number;
  private wide: number;
  private t: number;
  private hdr: boolean;

  constructor(q: GfxQ, o: FireOptions = {}) {
    this.scale = o.scale ?? 1;
    this.size = o.size ?? 0.5;
    this.blue = o.blue ?? 0;
    this.wide = Math.max(1, o.width ?? 1);
    this.smokeK = o.smoke ?? 1;
    this.fx = o.particles ?? null;
    this.post = o.post ?? null;
    this.hdr = q.post;
    const seed = o.seed ?? Math.floor(Math.random() * 997);
    const r = rng(seed + 3);
    this.t = r() * 40;
    this.level = this.size;
    const noise = cloudNoise2D();
    // chamas: 2 placas (Mínimo/Baixo) ou 3, numa geometria só
    const layers = q.tier <= 1 ? [0, 1] : [0, 1, 2];
    const aC: number[] = [];
    const ix: number[] = [];
    layers.forEach((l, i) => {
      aC.push(-1, 0, l, 1, 0, l, 1, 1, l, -1, 1, l);
      ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('aC', new THREE.Float32BufferAttribute(aC, 3));
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(layers.length * 12), 3));
    g.setIndex(ix);
    const fm = new THREE.ShaderMaterial({
      vertexShader: FLAME_VS,
      fragmentShader: FLAME_FS,
      uniforms: {
        uN: { value: noise },
        uTime: { value: 0 },
        uDim: { value: new THREE.Vector3(1, 1, o.billboard === false ? 0 : 1) },
        uLean: { value: new THREE.Vector3() },
        uBlue: { value: this.blue },
        uWide: { value: this.wide },
        uSeed: { value: r() },
        uGain: { value: 1 },
        uAmt: { value: 1 },
        uTurb: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      fog: false,
    });
    this.flames = new THREE.Mesh(g, fm);
    this.flames.frustumCulled = false;
    this.flames.renderOrder = 8;
    this.object.add(this.flames);
    if (o.embers !== false) {
      const bm = new THREE.ShaderMaterial({
        vertexShader: BED_VS,
        fragmentShader: BED_FS,
        uniforms: {
          uN: { value: noise },
          uTime: { value: 0 },
          uSeed: { value: r() },
          uEr: { value: 0.2 },
          uHeat: { value: 1 },
          uGlow: { value: 1 },
          uGain: { value: 1 },
          uBlue: { value: this.blue },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.OneFactor,
        blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        fog: false,
      });
      const pg = new THREE.PlaneGeometry(2, 2);
      pg.rotateX(-Math.PI / 2);
      this.bed = new THREE.Mesh(pg, bm);
      this.bed.position.y = 0.02 * this.scale;
      this.bed.renderOrder = 3;
      this.object.add(this.bed);
    }
    if (o.light ?? q.tier >= 1) {
      this.light = new THREE.PointLight(0xff8a3c, 0, 8 * this.scale, 1.6);
      this.light.position.y = 0.55 * this.scale;
      this.object.add(this.light);
    } else this.light = null;
    if (this.fx) {
      if (this.smokeK > 0) this.smokeE = this.fx.emitter('smoke', { rate: 0, size: 0.55 * this.scale, speed: 0.9, life: 0.9, radius: 0.12 * this.scale, dir: { x: 0, y: 1, z: 0 }, dirK: 0.75 });
      this.emberE = this.fx.emitter('ember', { rate: 0, size: 0.9, speed: 1.3, life: 0.6, radius: 0.2 * this.scale, dir: { x: 0, y: 1, z: 0 }, dirK: 0.7 });
    }
  }

  update(dt: number, camera: THREE.Camera): void {
    this.t += dt;
    const t = this.t;
    const S = this.scale;
    const windV = this.wind.length();
    // chuva abafa; vento forte achata e agita (e sopra brasa, que brilha mais)
    const want = Math.min(1, Math.max(0, this.size)) * (1 - 0.55 * Math.min(1, this.rain));
    this.level += (want - this.level) * Math.min(1, dt * 2.5);
    const lv = this.level;
    // oscilação: duas ondas lentas + tremor rápido (a mesma para chama, clarão e luz)
    const fl = 0.84 + 0.1 * Math.sin(t * 7.3) + 0.06 * Math.sin(t * 13.1 + 1.7) + 0.05 * Math.sin(t * 23.7 + 0.4);
    const amt = Math.min(1, Math.max(0, (lv - 0.04) / 0.14));
    const fu = this.flames.material.uniforms;
    const h = S * (0.32 + 1.55 * lv) * (1 - 0.22 * Math.min(1, windV / 9));
    const w = S * (0.5 + 0.55 * lv) * this.wide;
    (fu.uDim.value as THREE.Vector3).setX(w).setY(h);
    const lean = Math.min(0.85, windV * 0.075);
    if (windV > 1e-3) (fu.uLean.value as THREE.Vector3).set((this.wind.x / windV) * lean, -lean * 0.25, (this.wind.y / windV) * lean);
    else (fu.uLean.value as THREE.Vector3).set(0, 0, 0);
    fu.uTime.value = t * (1 + 0.5 * lv + windV * 0.05);
    fu.uBlue.value = this.blue;
    fu.uAmt.value = amt;
    fu.uTurb.value = Math.min(1.2, windV * 0.12);
    fu.uGain.value = (this.hdr ? 1.9 : 1.12) * (0.9 + 0.2 * fl);
    this.flames.visible = amt > 0.01;
    this.glow = (0.18 + 0.95 * lv) * fl * (1 + 0.15 * Math.min(1, windV / 6));
    if (this.bed) {
      const bu = this.bed.material.uniforms;
      const R = S * (1.5 + 2.6 * lv);
      this.bed.scale.set(R, 1, R);
      bu.uEr.value = (S * (0.36 + 0.16 * lv)) / R;
      bu.uTime.value = t;
      // brasa: mesmo sem chama continua acesa; vento atiça, chuva apaga aos poucos
      bu.uHeat.value = Math.min(1.25, (0.55 + 0.6 * lv + 0.25 * Math.min(1, windV / 6)) * (1 - 0.5 * this.rain));
      bu.uGlow.value = this.glow * this.dim * (this.hdr ? 0.55 : 0.4);
      bu.uGain.value = this.hdr ? 2.2 : 1.15;
      bu.uBlue.value = this.blue;
    }
    if (this.light) {
      this.light.intensity = this.glow * this.dim * S * S * 16;
      this.light.distance = S * (5 + 9 * lv);
      this.light.color.setRGB(1, 0.5 + 0.08 * fl, 0.2).lerp(_c.setRGB(0.35, 0.55, 1), this.blue);
      // a luz dança um pouco: as sombras mexem
      this.light.position.set(Math.sin(t * 5.1) * 0.06 * S, S * (0.45 + 0.35 * lv), Math.cos(t * 4.3) * 0.06 * S);
    }
    this.object.getWorldPosition(_v);
    if (this.smokeE) {
      const e = this.smokeE;
      e.on = lv > 0.02;
      e.pos.set(_v.x + this.wind.x * 0.05 * h, _v.y + h * 0.8, _v.z + this.wind.y * 0.05 * h);
      // fumaça fina; chuva e fogo morrendo fumegam mais
      e.rate = this.smokeK * (1.2 + 2.6 * lv + 5 * this.rain * lv + (this.size < 0.2 ? 1.5 : 0)) * Math.min(2, S + 0.3);
      e.opts.size = (0.4 + 0.35 * lv) * S;
    }
    if (this.emberE) {
      const e = this.emberE;
      e.on = lv > 0.12 && this.blue < 0.5;
      e.pos.set(_v.x, _v.y + h * 0.35, _v.z);
      e.rate = (0.8 + 3.2 * lv) * (1 + Math.min(2, windV * 0.2)) * Math.min(2, S);
    }
    // ar tremendo (o pós só aplica no Alto)
    if (this.post && lv > 0.08) this.post.heat(_v.x, _v.y + h * 0.9, _v.z, Math.max(w, S * 0.5) * 0.7, 0.5 + 0.6 * lv);
    void camera;
  }

  dispose(): void {
    this.object.removeFromParent();
    this.flames.geometry.dispose();
    this.flames.material.dispose();
    if (this.bed) {
      this.bed.geometry.dispose();
      this.bed.material.dispose();
    }
    this.smokeE?.remove();
    this.emberE?.remove();
    this.smokeE = this.emberE = null;
  }
}
const _c = new THREE.Color();

/* ------------------------------ lenha ------------------------------ */

/**
 * Lenha de fogueira numa malha só (1 chamada): toras apoiadas em cone, casca rachada, pontas e miolo
 * em brasa que pulsa. `heat` (0..1) no objeto devolvido controla o quanto a lenha está em brasa.
 */
export function fireLogs(q: GfxQ, o: { scale?: number; count?: number; seed?: number } = {}): { mesh: THREE.Mesh; heat: { value: number }; dispose(): void } {
  const S = o.scale ?? 1;
  const n = o.count ?? 5;
  const r = rng(o.seed ?? 7);
  const seg = q.tier <= 0 ? 7 : 10;
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const M = new THREE.Matrix4();
  const E = new THREE.Euler();
  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const Qr = new THREE.Quaternion();
  for (let i = 0; i < n; i++) {
    const len = S * (0.75 + r() * 0.25);
    const rad = S * (0.065 + r() * 0.03);
    const ang = (i / n) * Math.PI * 2 + r() * 0.5;
    // tora deitada, apoiada no meio da fogueira (ponta de dentro mais alta)
    const tilt = 0.32 + r() * 0.22;
    E.set(0, -ang, tilt, 'YXZ');
    Qr.setFromEuler(E);
    P.set(Math.cos(ang) * len * 0.3, rad + Math.sin(tilt) * len * 0.18, Math.sin(ang) * len * 0.3);
    M.compose(P, Qr, one);
    const base = pos.length / 3;
    const rings = 5;
    for (let k = 0; k <= rings; k++) {
      const u = k / rings;
      const x = (u - 0.5) * len;
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * Math.PI * 2;
        const wob = 1 + 0.12 * Math.sin(a * 3 + i * 2 + u * 5) + 0.06 * Math.sin(a * 7 + u * 11);
        const rr = rad * wob * (k === 0 || k === rings ? 0.9 : 1);
        _v.set(x, Math.cos(a) * rr, Math.sin(a) * rr).applyMatrix4(M);
        N.set(0, Math.cos(a), Math.sin(a)).applyQuaternion(Qr);
        pos.push(_v.x, _v.y, _v.z);
        nor.push(N.x, N.y, N.z);
        // R = casca (claro) … carvão (escuro); G = quanto esse ponto fica em brasa (dentro e embaixo)
        const inner = 1 - u;
        const bark = 0.5 + 0.5 * Math.sin(a * 5 + u * 9 + i);
        const ember = Math.min(1, Math.max(0, inner * 1.5 - 0.25 + (N.y < 0 ? 0.25 : -0.1)));
        col.push(0.35 + 0.65 * (1 - inner) * (0.6 + 0.4 * bark), ember, r());
      }
    }
    for (let k = 0; k < rings; k++)
      for (let s = 0; s < seg; s++) {
        const a0 = base + k * (seg + 1) + s;
        const b0 = a0 + seg + 1;
        idx.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0);
      }
    // tampas (topo da tora: anéis de corte; a de dentro em brasa)
    for (const end of [0, 1]) {
      const c0 = pos.length / 3;
      const x = (end - 0.5) * len;
      _v.set(x, 0, 0).applyMatrix4(M);
      N.set(end ? 1 : -1, 0, 0).applyQuaternion(Qr);
      pos.push(_v.x, _v.y, _v.z);
      nor.push(N.x, N.y, N.z);
      col.push(end ? 0.9 : 0.3, end ? 0 : 0.9, 0.5);
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * Math.PI * 2;
        _v.set(x, Math.cos(a) * rad * 0.9, Math.sin(a) * rad * 0.9).applyMatrix4(M);
        pos.push(_v.x, _v.y, _v.z);
        nor.push(N.x, N.y, N.z);
        col.push(end ? 0.75 : 0.25, end ? 0 : 0.7, 0.5);
      }
      for (let s = 0; s < seg; s++) {
        if (end) idx.push(c0, c0 + 1 + s, c0 + 2 + s);
        else idx.push(c0, c0 + 2 + s, c0 + 1 + s);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  const heat = { value: 1 };
  const time = gfxTime;
  const m = q.pbr ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }) : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFireHeat = heat;
    sh.uniforms.uFireTime = time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFireP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFireP = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uFireHeat; uniform float uFireTime; varying vec3 vFireP;
float fireH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fireN(vec3 p) { vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fireH(i), fireH(i + vec3(1,0,0)), f.x), mix(fireH(i + vec3(0,1,0)), fireH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(fireH(i + vec3(0,0,1)), fireH(i + vec3(1,0,1)), f.x), mix(fireH(i + vec3(0,1,1)), fireH(i + vec3(1,1,1)), f.x), f.y), f.z); }`,
      )
      .replace(
        '#include <color_fragment>',
        `float fbark = vColor.r; float fem = vColor.g;
  float fn1 = fireN(vFireP * ${(34 / S).toFixed(2)});
  float fn2 = fireN(vFireP * ${(90 / S).toFixed(2)} + 3.7);
  // casca: marrom com veios; onde queimou, carvão rachado
  vec3 fwood = mix(vec3(0.2, 0.13, 0.08), vec3(0.46, 0.31, 0.19), fbark * (0.6 + 0.4 * fn2));
  float fchar = smoothstep(0.15, 0.6, fem + (fn1 - 0.5) * 0.5);
  diffuseColor.rgb = mix(fwood, vec3(0.045, 0.04, 0.038) * (0.6 + 0.8 * fn2), fchar);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
  // brasa nas rachaduras do carvão: pulsa devagar, cada pedaço no seu tempo
  float fcr = smoothstep(0.42, 0.62, fn1) * (1.0 - smoothstep(0.62, 0.8, fn1));
  float fglow = fchar * (0.25 + 0.75 * fcr) * (0.6 + 0.4 * sin(uFireTime * 1.7 + fn1 * 16.0 + vFireP.x * 9.0)) * uFireHeat;
  totalEmissiveRadiance += mix(vec3(0.75, 0.07, 0.0), vec3(1.0, 0.5, 0.08), smoothstep(0.3, 0.8, fglow)) * fglow * ${q.post ? '2.4' : '1.25'};`,
      );
  };
  m.customProgramCacheKey = () => 'gfxFireLogs' + S.toFixed(2) + (q.post ? 'h' : 'l');
  const mesh = new THREE.Mesh(g, m);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return {
    mesh,
    heat,
    dispose() {
      mesh.removeFromParent();
      g.dispose();
      m.dispose();
    },
  };
}
