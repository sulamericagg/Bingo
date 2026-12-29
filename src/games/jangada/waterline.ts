/* ============================================================
 *  JANGADA BLOOP — LINHA D'ÁGUA na câmera (nadando, onda passando na cara).
 *
 *  O mar corta o plano de perto da câmera numa linha; abaixo dela a tela está
 *  "dentro d'água": cor do fundo, imagem torcida (níveis ≥ 1: cópia da tela) e
 *  faixas de luz; na linha, o menisco (fio claro + sombra, curvo). Ao sair da
 *  água ficam gotas escorrendo na lente por uns 2 s.
 *
 *  Um desenho de tela cheia por cima do quadro, SÓ quando a linha cruza a tela
 *  ou a lente está molhada. No Mínimo não copia a tela (cor + faixas + gotas).
 * ============================================================ */
import * as THREE from 'three';

const VS = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
const FS = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec3 uLine;      // y(x) = a + b x + c x²  (x, y em −1…1)
uniform vec3 uCol;       // cor de dentro d'água (sRGB)
uniform vec3 uGlint;     // cor do brilho (sol/céu)
uniform float uTime, uWet, uOn, uAspect, uDeep, uFull;
uniform vec3 uDir;       // inclinação do raio de visão: y = uDir.x + p.y * uDir.y + p.x * uDir.z
#ifdef COPY
uniform sampler2D tScene;
#endif
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// gotas na lente: células com uma gota cada, escorrendo; devolve (dx, dy, cobertura)
vec3 drops(vec2 uv, float t) {
  vec3 acc = vec3(0.0);
  for (int L = 0; L < 2; L++) {
    float sc = L == 0 ? 5.0 : 9.0;
    vec2 g = vec2(uv.x * uAspect, uv.y) * sc;
    float col = floor(g.x);
    float sp = 0.05 + hash(vec2(col, float(L))) * 0.22;
    g.y += t * sp * sc * (0.3 + 0.7 * hash(vec2(col, 7.0)));
    vec2 id = floor(g);
    float h = hash(id + float(L) * 17.0);
    if (h > uWet * 0.3) continue;
    vec2 c = vec2(0.28 + 0.44 * hash(id + 3.1), 0.3 + 0.4 * hash(id + 9.7));
    vec2 d = (fract(g) - c) * vec2(1.0, 0.66);
    float r = (0.06 + 0.09 * hash(id + 5.3)) * (L == 0 ? 1.0 : 0.8);
    float k = 1.0 - smoothstep(r * 0.55, r, length(d));
    acc += vec3(d / r, 1.0) * k;
  }
  return acc;
}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  if (uFull > 0.5) {
    // mergulhado: azul com PROFUNDIDADE — olhando para baixo escurece, para cima clareia (a luz vem da superfície)
    float dy = uDir.x + p.y * uDir.y + p.x * uDir.z;
    float down = smoothstep(0.0, 0.9, -dy) * 0.6;
    float up = smoothstep(0.0, 0.8, dy) * 0.16;
    gl_FragColor = dy < 0.0 ? vec4(uCol * 0.16, down) : vec4(uCol * 1.5 + uGlint * 0.25, up);
    return;
  }
  float wob = sin(p.x * 9.0 + uTime * 2.3) * 0.006 + sin(p.x * 23.0 - uTime * 3.7) * 0.003;
  float yl = uLine.x + uLine.y * p.x + uLine.z * p.x * p.x + wob;
  float d = yl - p.y;                       // > 0: dentro d'água
  float under = smoothstep(-0.004, 0.004, d) * uOn;
  float depth = clamp(d * 1.4, 0.0, 1.0);
  vec3 col = vec3(0.0);
  float a = 0.0;
  // dentro d'água
  vec2 warp = vec2(sin(p.y * 17.0 + uTime * 2.1) + sin(p.x * 11.0 - uTime * 1.6), cos(p.x * 14.0 + uTime * 1.8)) * 0.006 * (0.4 + depth);
  float band = sin((p.x + p.y * 0.4) * 9.0 + uTime * 1.4 + sin(p.y * 6.0 - uTime) * 1.5);
  float tint = 0.72 + 0.2 * depth + 0.04 * uDeep;
  // mais claro logo abaixo da linha, mais fundo e escuro para baixo; fachos de luz descendo da superfície
  vec3 wcol = mix(uCol * 1.35 + uGlint * 0.06, uCol * 0.62, smoothstep(0.0, 1.0, depth));
  // fachos finos que nascem na linha, afinam e somem para baixo (nada de mancha oval)
  float sx = p.x + (yl - p.y) * 0.22;
  float sh = sin(sx * 15.0 + uTime * 0.3 + sin(sx * 4.3 - uTime * 0.17) * 1.7) * 0.5 + 0.5;
  float shaft = pow(sh, 16.0) * smoothstep(0.0, 0.05, d) * pow(1.0 - depth, 2.2) * 0.14 + max(band, 0.0) * 0.025 * (1.0 - depth);
  #ifdef COPY
  vec3 sc = texture2D(tScene, clamp(vUv + warp * under, 0.001, 0.999)).rgb;
  col = mix(sc, wcol, tint) + uGlint * shaft; a = under;
  #else
  col = wcol + uGlint * shaft; a = under * tint;
  #endif
  // menisco: fio claro logo acima da linha, sombra logo abaixo (some quando a linha sai da tela)
  float th = 0.012 + 0.006 * sin(p.x * 5.0 + uTime);
  float edge = (1.0 - smoothstep(0.0, th, abs(d + th * 0.6))) * uOn;
  float shade = (1.0 - smoothstep(0.0, th * 2.2, abs(d - th * 1.6))) * uOn * 0.35;
  col = mix(col, col * 0.55, shade * a);
  col = mix(col, uGlint, edge * 0.85);
  a = max(a, edge * 0.9);
  // gotas na lente (só na parte fora d'água)
  if (uWet > 0.01) {
    vec3 dr = drops(vUv, uTime);
    float k = clamp(dr.z, 0.0, 1.0) * (1.0 - under) * smoothstep(0.0, 0.25, uWet);
    #ifdef COPY
    vec3 seen = texture2D(tScene, clamp(vUv - dr.xy * 0.035, 0.001, 0.999)).rgb;
    vec3 dc = seen * 0.92 + uGlint * 0.35 * smoothstep(0.2, 0.9, -dr.y + dr.x * 0.4);
    col = mix(col, dc, k); a = max(a, k);
    #else
    float hl = smoothstep(0.25, 0.9, -dr.y + dr.x * 0.4);
    col = mix(col, mix(uCol * 1.5 + 0.25, uGlint, hl), k);
    a = max(a, k * (0.22 + 0.6 * hl));
    #endif
  }
  if (a < 0.004) discard;
  gl_FragColor = vec4(col, a);
}
`;

const _f = new THREE.Vector3();
const _r = new THREE.Vector3();
const _u = new THREE.Vector3();

export class Waterline {
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mat: THREE.ShaderMaterial;
  private copy: THREE.FramebufferTexture | null = null;
  private useCopy: boolean;
  private size = new THREE.Vector2();
  /** lente molhada (0…1): enche debaixo d'água, seca ao sair */
  wet = 0;
  /** a janela de perto da câmera está INTEIRA dentro d'água? (o jogo troca névoa/céu só aí) */
  full = false;
  /** fração da tela dentro d'água (0…1) */
  cover = 0;
  constructor(tier: number) {
    this.useCopy = tier >= 1;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: FS,
      defines: this.useCopy ? { COPY: 1 } : {},
      uniforms: {
        uLine: { value: new THREE.Vector3(-2, 0, 0) },
        uCol: { value: new THREE.Color('#1c6f9c') },
        uGlint: { value: new THREE.Color('#ffffff') },
        uTime: { value: 0 },
        uWet: { value: 0 },
        uOn: { value: 0 },
        uAspect: { value: 1.8 },
        uDeep: { value: 0 },
        uFull: { value: 0 },
        uDir: { value: new THREE.Vector3() },
        tScene: { value: null },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }
  /**
   * Mede onde o mar corta o plano de perto da câmera. Chame ANTES de desenhar o quadro
   * (o jogo usa `full` para decidir névoa/céu) e `draw()` depois.
   */
  measure(cam: THREE.PerspectiveCamera, heightAt: (x: number, z: number) => number, dt: number): void {
    const e = cam.matrixWorld.elements;
    _r.set(e[0], e[1], e[2]);
    _u.set(e[4], e[5], e[6]);
    _f.set(-e[8], -e[9], -e[10]);
    const d = cam.near * 1.02;
    const ty = Math.tan((cam.fov * Math.PI) / 360);
    const tx = ty * cam.aspect;
    const C = cam.position;
    const ys: number[] = [];
    for (const x of [-1, 0, 1]) {
      // ponto do meio da coluna no plano de perto; a altura do mar ali
      const px = C.x + d * (_f.x + x * tx * _r.x);
      const pz = C.z + d * (_f.z + x * tx * _r.z);
      const h = heightAt(px, pz);
      const base = C.y + d * (_f.y + x * tx * _r.y);
      const k = d * ty * _u.y;
      // câmera olhando reto para cima/baixo: a linha não cruza a tela
      const y = Math.abs(k) < 1e-5 ? (base < h ? 9 : -9) : (h - base) / k;
      ys.push(y);
    }
    // de cabeça para baixo (não acontece no jogo) cairia aqui; tratamos como reto
    const y0 = Math.max(-9, Math.min(9, ys[1]));
    const ym = Math.max(-9, Math.min(9, ys[0]));
    const yp = Math.max(-9, Math.min(9, ys[2]));
    const u = this.mat.uniforms;
    // parábola pelos 3 pontos + barriga do menisco (a água "sobe" na lente pelas bordas)
    (u.uLine.value as THREE.Vector3).set(y0 - 0.03, (yp - ym) / 2, (yp + ym) / 2 - y0 + 0.07);
    const top = Math.min(ym, y0, yp);
    const bot = Math.max(ym, y0, yp);
    this.full = top > 1.06;
    this.cover = Math.max(0, Math.min(1, ((ym + y0 + yp) / 3 + 1) / 2));
    const crossing = bot > -1.12 && !this.full;
    u.uOn.value = crossing ? 1 : 0;
    // molha quando a água cobre boa parte da lente; seca em ~2,5 s
    if (this.full || this.cover > 0.55) this.wet = 1;
    else this.wet = Math.max(0, this.wet - dt / 1.8);
    u.uWet.value = this.full ? 0 : this.wet;
    u.uFull.value = this.full ? 1 : 0;
    (u.uDir.value as THREE.Vector3).set(_f.y, ty * _u.y, tx * _r.y);
  }
  get active(): boolean {
    return this.full || this.mat.uniforms.uOn.value > 0 || this.mat.uniforms.uWet.value > 0.01;
  }
  /** desenha por cima do quadro pronto (depois do `render()` do ambiente) */
  draw(renderer: THREE.WebGLRenderer, time: number, under: THREE.Color, glint: THREE.Color, aspect: number, deep: number): void {
    if (!this.active) return;
    const u = this.mat.uniforms;
    u.uTime.value = time;
    // cores de trabalho (lineares) → cor de tela
    (u.uCol.value as THREE.Color).copy(under).convertLinearToSRGB();
    (u.uGlint.value as THREE.Color).copy(glint).convertLinearToSRGB();
    u.uAspect.value = aspect;
    u.uDeep.value = deep;
    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(null);
    if (this.useCopy && !this.full) {
      renderer.getDrawingBufferSize(this.size);
      const w = Math.max(2, Math.floor(this.size.x));
      const h = Math.max(2, Math.floor(this.size.y));
      if (!this.copy || this.copy.image.width !== w || this.copy.image.height !== h) {
        this.copy?.dispose();
        this.copy = new THREE.FramebufferTexture(w, h);
        this.copy.minFilter = THREE.LinearFilter;
        this.copy.magFilter = THREE.LinearFilter;
        this.copy.generateMipmaps = false;
      }
      renderer.copyFramebufferToTexture(this.copy);
      u.tScene.value = this.copy;
    }
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(this.scene, this.cam);
    renderer.autoClear = auto;
    renderer.setRenderTarget(prevTarget);
  }
  dispose(): void {
    this.copy?.dispose();
    this.mat.dispose();
  }
}
