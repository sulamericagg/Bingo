/* ============================================================
 *  PARA-BRISA COM CHUVA — gotas no vidro (caem, juntam, escorrem), limpador que limpa de verdade
 *  (cada ponto do vidro sabe há quanto tempo a palheta passou ali) e vidro que embaça por dentro.
 *    const w = new Windshield(spec, limpadores);  cabine.add(w.mesh);
 *    w.wipe = 0 | 1 | 2 | 3;                      // desligado, de vez em quando, normal, rápido
 *    w.defrost = 0..1;                            // força do ar: o embaçado some de baixo para cima
 *    w.update(dt, chuva 0..1, velocidade, luz);
 * ============================================================ */
import * as THREE from 'three';

export interface GlassSpec {
  hw: number;
  y0: number;
  y1: number;
  z: (x: number, y: number) => number;
  /** pivôs, comprimento da palheta de/até, ângulos (rad, 0 = para −x) */
  arms: { x: number; y: number; r0: number; r1: number; a0: number; a1: number }[];
}
const TAU = Math.PI * 2;
const VS = /* glsl */ `
varying vec2 vP; varying vec3 vW; varying vec3 vNw;
void main() { vP = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vNw = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const FS = /* glsl */ `
precision highp float;
uniform float uT; uniform float uWet; uniform float uRun; uniform float uPhi; uniform float uPer; uniform float uIdle; uniform float uFog; uniform float uSujo; uniform float uLuz;
uniform vec4 uArm[2]; uniform vec2 uAng[2]; uniform vec3 uBox;
uniform vec3 uSky; uniform vec3 uHor; uniform vec3 uGnd; uniform vec3 uSunC; uniform vec3 uSunD;
varying vec2 vP; varying vec3 vW; varying vec3 vNw;
float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h2(vec2 p) { float n = h1(p); return vec2(n, h1(p + n + 7.1)); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
// segundos desde que a palheta passou neste ponto
float since(vec2 p) {
  float t = 30.0;
  for (int i = 0; i < 2; i++) {
    vec2 d = p - uArm[i].xy; float r = length(d);
    if (r < uArm[i].z || r > uArm[i].w) continue;
    float q = (atan(d.y, -d.x) - uAng[i].x) / (uAng[i].y - uAng[i].x);
    if (q < 0.0 || q > 1.0) continue;
    float c = acos(clamp(1.0 - 2.0 * q, -1.0, 1.0));
    float k = min(mod(uPhi - c, 6.28318), mod(uPhi + c, 6.28318)) / 6.28318 * uPer + uIdle;
    // beirada da varrida deixa um fio de água
    float e = smoothstep(0.0, 0.012, r - uArm[i].z) * smoothstep(0.0, 0.008, uArm[i].w - r);
    t = min(t, mix(30.0, k, e));
  }
  return t;
}
// gotas paradas: xy inclinação da gota, z quanto cobre
vec3 drops(vec2 p, float s, float rate, float seed, float age) {
  vec2 g = p / s; vec2 id = floor(g);
  vec2 r = h2(id + seed); float cyc = 5.0 + 9.0 * h1(id + seed + 3.3);
  float ph = uT / cyc + r.x * 7.0; vec2 q = h2(id + seed + floor(ph) * 1.7); float life = fract(ph);
  if (q.x > rate) return vec3(0.0);
  float up = min(life * cyc, age - q.y * 1.6 / max(rate, 0.05));
  float k = smoothstep(0.0, 0.25, up) * (1.0 - smoothstep(0.93, 1.0, life));
  float R = (0.16 + 0.27 * q.y * q.y) * k;
  vec2 d = fract(g) - (0.5 + (q - 0.5) * 0.15); d.y *= 0.86; d.x += sin(d.y * 9.0 + q.x * 20.0) * 0.025;
  float l = length(d) / max(R, 1e-3);
  if (l > 1.0 || k <= 0.0) return vec3(0.0);
  return vec3(d / max(R, 1e-3) * (0.35 + 0.65 * l), smoothstep(1.0, 0.82, l));
}
// gota que escorre deixando rastro; com velocidade o vento empurra para cima
vec3 run(vec2 p, float w, float seed, float age) {
  float col = floor(p.x / w); float r = h1(vec2(col, seed)); if (r > uWet * 0.75 || age < 0.5 + r) return vec3(0.0);
  float sg = uRun > 0.45 ? -1.0 : 1.0;
  float y = p.y * sg + uT * (0.05 + 0.13 * h1(vec2(col, seed + 2.0))) + r * 9.0;
  float per = 1.3; float cell = floor(y / per); float f = fract(y / per) * per;
  float x = (r - 0.5) * 0.5 * w + sin(p.y * 17.0 + r * 40.0) * w * 0.1 + sin(p.y * 41.0 + cell) * w * 0.05;
  float dx = fract(p.x / w) * w - w * 0.5 - x; float R = 0.0065 + 0.004 * h1(vec2(cell, col));
  float dy = f - 0.1; vec2 d = vec2(dx, dy * 0.75) / R; float l = length(d);
  if (l < 1.0) return vec3(d * (0.35 + 0.65 * l) * vec2(1.0, sg), smoothstep(1.0, 0.8, l));
  float tl = smoothstep(0.75, 0.0, dy) * step(0.0, dy); float tw = R * 0.55 * tl;
  float bead = smoothstep(0.25, 0.7, h1(vec2(col, floor(p.y / 0.011) + cell)));
  return vec3(dx / max(tw, 1e-4) * 0.7, 0.0, smoothstep(tw, tw * 0.5, abs(dx)) * tl * bead * 0.8);
}
vec3 env(vec3 d) {
  vec3 c = mix(uHor, uSky, smoothstep(0.0, 0.55, d.y));
  c = mix(uGnd, c, smoothstep(-0.1, 0.06, d.y));
  return c + uSunC * pow(max(dot(d, uSunD), 0.0), 60.0);
}
void main() {
  float age = since(vP); vec3 n = vec3(0.0);
  if (uWet > 0.01) {
    vec3 r = run(vP, 0.075, 3.0, age);
    vec3 a = drops(vP, 0.034, uWet * 0.8, 1.0, age);
    vec3 b = drops(vP + 0.37, 0.019, uWet * 0.95, 5.0, age);
    n = r.z > 0.02 ? r : a.z > 0.02 ? a : b.z > 0.02 ? b : drops(vP + 0.11, 0.0105, uWet, 9.0, age);
  }
  float cov = n.z;
  float film = uWet * 0.03; // igual no vidro todo: diferença entre dentro e fora do leque virava um arco no meio da vista
  vec3 V = normalize(vW - cameraPosition);
  // a gota é uma lente: mostra a rua de cabeça para baixo
  vec3 N = normalize(vNw); vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N)); vec3 B = cross(N, T);
  vec3 col = env(normalize(V + (T * n.x - B * n.y) * 1.25)) * (1.07 - 0.25 * length(n.xy));
  float rim = smoothstep(0.55, 1.0, length(n.xy));
  col *= 1.0 - 0.45 * rim;
  col += (uHor * 0.6 + uSunC * 0.25) * smoothstep(0.32, 0.0, length(n.xy - vec2(-0.35, 0.45))) * 0.9;
  float al = max(cov * (0.62 + 0.3 * rim), film);
  col = mix(uHor * 0.9, col, step(0.01, cov));
  // embaçado por dentro: some primeiro em cima da saída de ar, em duas bocas
  float h = (vP.y - uBox.y) / uBox.z; float bx = abs(abs(vP.x) - uBox.x * 0.42) / uBox.x;
  float edge = h * 0.55 + bx * bx * 1.1 + 0.18 * ns(vP * 7.0) + 0.05 * ns(vP * 31.0);
  float fg = smoothstep(0.0, 0.3, edge - (1.0 - uFog) * 1.75 + 0.12) * step(0.004, uFog) * (0.72 + 0.12 * ns(vP * 60.0));
  col = mix(col, uHor * 0.72 + uSky * 0.14, fg * (1.0 - cov * 0.5)); al = max(al, fg);
  // de noite a gota não tem céu para mostrar: some em vez de virar pinta preta
  al *= mix(1.0, uLuz, 1.0 - fg);
  // sujeira: só um véu que nasce na borracha da moldura e morre antes do campo de visão. Sem marca de palheta no vidro
  if (uSujo > 0.01) {
    vec2 m = vec2(uBox.x - abs(vP.x), min(vP.y - uBox.y, uBox.y + uBox.z - vP.y));
    float mold = max(1.0 - smoothstep(0.0, 0.2, m.x), 1.0 - smoothstep(0.0, 0.13, m.y));
    float sj = uSujo * 0.34 * mold * mold * (0.6 + 0.4 * ns(vP * 11.0));
    vec3 cs = vec3(0.42, 0.35, 0.26) * (uHor * 0.75 + uSunC * 0.12 + 0.004);
    col = mix(col, cs, sj / max(sj + al * (1.0 - sj), 1e-3)); al = al * (1.0 - sj) + sj;
  }
  // mosquinhas: batem com o tempo de estrada, miúdas e espalhadas; só a lavagem tira
  if (uSujo > 0.03) {
    vec2 g = vP / 0.1; vec2 id = floor(g); vec2 q = h2(id + 31.7);
    if (h1(id + 9.1) < uSujo * 0.17) {
      vec2 d = (fract(g) - 0.25 - q * 0.5) * 0.1; float R = 0.0022 + 0.0034 * q.x * q.x;
      d = vec2(d.x + d.y * (q.y - 0.5), d.y * 0.7);
      float l = length(d) / R + (ns(d * 900.0 + id) - 0.5) * 0.9;
      float halo = (1.0 - smoothstep(0.7, 2.1, l)) * 0.4; float miolo = 1.0 - smoothstep(0.35, 0.8, l);
      float mo = max(halo, miolo * 0.8);
      vec3 cm = mix(vec3(0.6, 0.56, 0.32), vec3(0.07, 0.05, 0.03), miolo) * (uHor * 0.8 + 0.004);
      col = mix(col, cm, mo / max(mo + al * (1.0 - mo), 1e-3)); al = al * (1.0 - mo) + mo;
    }
  }
  if (al < 0.01) discard;
  gl_FragColor = vec4(col, al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export interface GlassLight {
  zenith: THREE.Color;
  horizon: THREE.Color;
  sunColor: THREE.Color;
  dir: THREE.Vector3;
}

export class Windshield {
  readonly mesh: THREE.Mesh;
  /** 0 desligado · 1 de vez em quando · 2 normal · 3 rápido */
  wipe = 0;
  /** água no vidro 0..1 */
  wet = 0;
  /** embaçado 0..1 */
  fog = 0;
  /** poeira e barro no vidro 0..1: só na beirada, junto da moldura */
  sujo = 0;
  /** ar no vidro: 0 desligado; 1 desembaça em ~20 s; 3 em ~7 s */
  defrost = 0;
  private mat: THREE.ShaderMaterial;
  private phi = 0;
  private wait = 0;
  private idle = 30;
  private leque = 1;
  /** meio de cada passada (som) */
  onPass: (() => void) | null = null;

  constructor(
    private s: GlassSpec,
    private arms: THREE.Object3D[] = [],
  ) {
    const nx = 26;
    const ny = 10;
    const P: number[] = [];
    const U: number[] = [];
    const I: number[] = [];
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const x = ((i / nx) * 2 - 1) * s.hw;
        const y = s.y0 + (j / ny) * (s.y1 - s.y0);
        P.push(x, y, s.z(x, y));
        U.push(x, y);
        if (i < nx && j < ny) {
          const a = j * (nx + 1) + i;
          I.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(I);
    g.computeVertexNormals();
    const A = [s.arms[0], s.arms[1] ?? s.arms[0]];
    const col = () => ({ value: new THREE.Color() });
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: FS,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uT: { value: 0 }, uWet: { value: 0 }, uRun: { value: 0 }, uPhi: { value: 0 }, uPer: { value: 1.4 }, uIdle: { value: 30 }, uFog: { value: 0 }, uSujo: { value: 0 }, uLuz: { value: 1 },
        uBox: { value: new THREE.Vector3(s.hw, s.y0, s.y1 - s.y0) },
        uArm: { value: A.map((a) => new THREE.Vector4(a.x, a.y, a.r0, a.r1)) },
        uAng: { value: A.map((a) => new THREE.Vector2(a.a0, a.a1)) },
        uSky: col(), uHor: col(), uGnd: col(), uSunC: col(), uSunD: { value: new THREE.Vector3(0, 1, 0) },
      },
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
  }
  /** v em m/s */
  update(dt: number, rain: number, v: number, L: GlassLight): void {
    const u = this.mat.uniforms;
    this.wet += (Math.min(1, rain * 1.25) - this.wet) * Math.min(1, dt * (rain * 1.25 > this.wet ? 0.6 : 0.09 + Math.abs(v) * 0.014));
    // chuva lá fora embaça por dentro; o ar ligado vence
    const f = this.defrost > 0 ? -0.05 * this.defrost : this.wet > 0.2 ? 0.014 * this.wet : -0.008;
    this.fog = Math.max(0, Math.min(1, this.fog + f * dt));
    const per = this.wipe >= 3 ? 0.85 : 1.35;
    if (this.phi > 0 || (this.wipe > 0 && this.wait <= 0)) {
      const was = this.phi;
      this.phi += (dt / per) * TAU;
      if (was < Math.PI && this.phi >= Math.PI) {
        this.onPass?.();
        // sem chuva caindo, a palheta leva a água embora de vez
        if (rain < 0.05) this.wet *= 0.35;
      }
      this.idle = 0;
      if (this.phi >= TAU) {
        this.wait = this.wipe === 1 ? 3.2 : 0;
        this.phi = this.wipe > 1 ? this.phi - TAU + 1e-4 : 0;
      }
    } else {
      this.wait -= dt;
      this.idle = Math.min(30, this.idle + dt);
    }
    const k = (1 - Math.cos(this.phi)) / 2;
    this.arms.forEach((a, i) => {
      const q = this.s.arms[i];
      a.rotation.z = -(q.a0 + (q.a1 - q.a0) * k);
    });
    this.mesh.visible = this.wet > 0.015 || this.fog > 0.004 || this.sujo > 0.02;
    if (!this.mesh.visible) return;
    u.uT.value += dt;
    u.uWet.value = this.wet;
    u.uFog.value = this.fog;
    // o leque só existe depois da primeira passada
    if (this.wipe > 0 || this.phi > 0) this.leque = 1;
    u.uSujo.value = this.sujo * this.leque;
    u.uLuz.value = Math.min(1, 0.1 + 3 * (L.horizon.r + L.horizon.g + L.horizon.b + L.zenith.b));
    u.uRun.value += (Math.min(1, Math.abs(v) / 24) - u.uRun.value) * Math.min(1, dt * 0.8);
    u.uPhi.value = this.phi;
    u.uPer.value = per;
    u.uIdle.value = this.idle;
    u.uSky.value.copy(L.zenith);
    u.uHor.value.copy(L.horizon);
    u.uGnd.value.copy(L.horizon).multiplyScalar(0.28);
    u.uSunC.value.copy(L.sunColor);
    u.uSunD.value.copy(L.dir);
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
