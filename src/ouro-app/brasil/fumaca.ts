/* ============================================================
 *  FUMAÇA E CHAMA DE PAISAGEM — nuvem de fumaça, vapor, poeira e cortina de água num desenho só: rolos com volume
 *  (cada um traz a própria curva pintada, então o sol acende um lado e o fogo tinge por baixo), soltos por conta
 *  daqui e ordenados de longe para perto. As chamas são outro desenho, línguas que nascem do ruído.
 *  Feitos para ver de 20 m a vários quilômetros: além do alcance da câmera o conjunto encolhe junto com a distância
 *  e ocupa na tela o mesmo lugar.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { cloudNoise2D, fbm2 } from '../../3d/gfx/noise';
import type { SkyLight } from '../../3d/gfx/sky';

const LADO = 96;
let rolos: THREE.DataTexture | null = null;
/** quatro rolos: R e G = para onde a superfície olha, B = fundo das dobras, A = quanto tapa */
function atlas(): THREE.DataTexture {
  if (rolos) return rolos;
  const n = LADO * 2;
  const d = new Uint8Array(n * n * 4);
  const h = new Float32Array(LADO * LADO);
  for (let t = 0; t < 4; t++) {
    const alt = (x: number, y: number): number => {
      const u = (x / LADO) * 2 - 1;
      const v = (y / LADO) * 2 - 1;
      // couve-flor: gomos redondos em duas escalas por cima de uma bola
      const g = 1 - Math.abs(fbm2(u * 1.7 + t * 9.1, v * 1.7 + 3, 3, 0, 5 + t) * 2 - 1);
      const f = 1 - Math.abs(fbm2(u * 4.2 + t * 5.3, v * 4.2 + 7, 3, 0, 31 + t) * 2 - 1);
      const r = Math.hypot(u, v);
      return Math.max(0, 1 - r * r * 1.35) ** 0.6 * 0.8 + (g - 0.62) * 0.62 * (1 - r * 0.5) + (f - 0.7) * 0.2;
    };
    for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) h[y * LADO + x] = alt(x, y);
    for (let y = 0; y < LADO; y++)
      for (let x = 0; x < LADO; x++) {
        const at = (i: number, j: number) => h[Math.max(0, Math.min(LADO - 1, j)) * LADO + Math.max(0, Math.min(LADO - 1, i))];
        const c = at(x, y);
        const k = LADO * 0.16;
        let nx = (at(x - 1, y) - at(x + 1, y)) * k;
        let ny = (at(x, y - 1) - at(x, y + 1)) * k;
        const l = Math.hypot(nx, ny, 1);
        nx /= l;
        ny /= l;
        const r = Math.hypot((x / LADO) * 2 - 1, (y / LADO) * 2 - 1);
        const vizinho = (at(x - 5, y) + at(x + 5, y) + at(x, y - 5) + at(x, y + 5)) / 4;
        const i = ((Math.floor(t / 2) * LADO + y) * n + (t % 2) * LADO + x) * 4;
        d[i] = 127.5 + nx * 127;
        d[i + 1] = 127.5 + ny * 127;
        d[i + 2] = 255 * Math.max(0, Math.min(1, 0.5 + (c - vizinho) * 4.5));
        d[i + 3] = 255 * Math.max(0, Math.min(1, c * 1.5)) * Math.max(0, Math.min(1, (0.98 - r) * 5));
      }
  }
  rolos = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  rolos.magFilter = THREE.LinearFilter;
  rolos.minFilter = THREE.LinearMipmapLinearFilter;
  rolos.generateMipmaps = true;
  rolos.needsUpdate = true;
  return rolos;
}
/** o que as duas malhas sabem do mundo */
const PERTO = /* glsl */ `
uniform float uAlcance; uniform vec3 uFoco;
// além do alcance da câmera: aproxima encolhendo, e na tela fica igual
vec3 traz(vec3 w, out float k){
  float d = distance(uFoco, cameraPosition);
  k = min(1.0, uAlcance / max(d, 1.0));
  return cameraPosition + (w - cameraPosition) * k;
}`;
const TOM = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;
const luz = () => ({ uSol: { value: new THREE.Color(1, 1, 1) }, uCeu: { value: new THREE.Color(0.5, 0.6, 0.7) }, uDir: { value: new THREE.Vector3(0, 1, 0) }, uNev: { value: new THREE.Color(0.7, 0.8, 0.9) }, uNevD: { value: 0.002 }, uAlcance: { value: 1250 }, uFoco: { value: new THREE.Vector3() } });

export interface Rolo {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** segundos que dura */
  dura: number;
  /** tamanho no começo e no fim (m) */
  de: number;
  ate: number;
  cor: number;
  /** opacidade máxima */
  a: number;
  /** peso: + cai, − sobe */
  g?: number;
  /** quanto o ar segura (1/s) */
  freio?: number;
  /** quanto o vento leva */
  vento?: number;
  /** cor de brasa por baixo (0..1), que some com a altura */
  brasa?: number;
  /** começa já com esta idade (s) */
  idade?: number;
  /** some mais desmanchado (1) ou inteiro (0) */
  desmancha?: number;
  /** altura do chão, para a borda de baixo sumir macia */
  chao?: number;
}
interface Vivo extends Required<Rolo> {
  t: number;
  giro: number;
  gv: number;
  qual: number;
  r: number;
  gg: number;
  b: number;
  d: number;
}
const _c = new THREE.Color();
export class Rolos {
  readonly mesh: THREE.Mesh;
  readonly max: number;
  readonly vento = new THREE.Vector3(4, 0, 1);
  /** 0..1: o conjunto aparece e some de longe aos poucos */
  opaco = 1;
  private l: Vivo[] = [];
  private a: THREE.InstancedBufferAttribute[];
  private u: ReturnType<typeof luz> & Record<string, THREE.IUniform>;
  private geo = new THREE.InstancedBufferGeometry();
  private mat: THREE.ShaderMaterial;
  constructor(pai: THREE.Object3D, tier: Tier) {
    const n = (this.max = [96, 130, 170, 210][tier]);
    const g = this.geo;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (nome: string) => {
      const b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
      b.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(nome, b);
      return b;
    };
    this.a = [at('aP'), at('aC'), at('aE')];
    this.u = { ...luz(), uTex: { value: atlas() } };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 aP; attribute vec4 aC; attribute vec4 aE;
varying vec2 vUv; varying vec4 vC; varying vec4 vE; varying vec2 vG; varying vec3 vL; varying vec2 vZ;
uniform vec3 uDir;${PERTO}
void main(){
  vec3 w = (modelMatrix * vec4(aP.xyz, 1.0)).xyz; float k; w = traz(w, k);
  vec4 mv = viewMatrix * vec4(w, 1.0);
  float an = aE.x; float cs = cos(an), sn = sin(an);
  vec2 c = position.xy; vec2 o = vec2(c.x * cs - c.y * sn, c.x * sn + c.y * cs);
  mv.xy += o * aP.w * k;
  gl_Position = projectionMatrix * mv;
  float t = floor(aE.w); vec2 q = vec2(mod(t, 2.0), floor(t * 0.5));
  vUv = (c + 0.5 + q) * 0.5; vG = vec2(cs, sn); vC = aC; vE = aE;
  vL = normalize((viewMatrix * vec4(uDir, 0.0)).xyz);
  // altura deste canto sobre o chão, em metros
  vZ = vec2(-mv.z, (fract(aE.w) * 1000.0 - 500.0) + o.y * aP.w);
}`,
      fragmentShader: `uniform sampler2D uTex; uniform vec3 uSol; uniform vec3 uCeu; uniform vec3 uNev; uniform float uNevD;
varying vec2 vUv; varying vec4 vC; varying vec4 vE; varying vec2 vG; varying vec3 vL; varying vec2 vZ;
void main(){
  vec4 t = texture2D(uTex, vUv);
  float corte = vE.z * 0.55;
  float a = smoothstep(corte, corte + 0.42, t.a) * vC.a * smoothstep(3.0, 14.0, vZ.x) * smoothstep(-2.0, 7.0, vZ.y);
  if (a < 0.004) discard;
  vec2 m = t.rg * 2.0 - 1.0; m = vec2(m.x * vG.x - m.y * vG.y, m.x * vG.y + m.y * vG.x);
  vec3 N = vec3(m, sqrt(max(0.05, 1.0 - dot(m, m))));
  float ndl = dot(N, vL);
  // a luz entra na fumaça: a volta é macia, e contra o sol a borda fina acende
  float lado = smoothstep(-0.75, 1.0, ndl);
  float borda = (1.0 - t.a) * pow(max(0.0, -vL.z), 3.0);
  vec3 col = vC.rgb * (uCeu * (0.62 + 0.38 * N.y) * mix(0.55, 1.0, t.b) + uSol * (lado * mix(0.6, 1.0, t.b) + borda * 1.6));
  col += vec3(2.6, 0.72, 0.12) * vE.y * (0.35 + 0.65 * max(0.0, -N.y)) * mix(1.15, 0.55, t.b);
  // de longe a névoa não engole a coluna inteira: é ela que se vê de quilômetros
  float f = vZ.x * uNevD; col = mix(col, uNev, min(0.5, 1.0 - exp(-f * f)));
  gl_FragColor = vec4(col, 1.0);${TOM}
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
    pai.add(this.mesh);
  }
  get n(): number {
    return this.l.length;
  }
  solta(o: Rolo): void {
    // cheio: sai o mais apagado (nunca um que ainda se vê forte)
    if (this.l.length >= this.max) {
      let k = -1;
      let v = 0.05;
      this.l.forEach((q, i) => {
        const a = this.alfa(q);
        if (a < v) (v = a), (k = i);
      });
      if (k < 0) return;
      this.l.splice(k, 1);
    }
    _c.set(o.cor);
    const R = Math.random;
    this.l.push({ g: 0, freio: 0.6, vento: 1, brasa: 0, idade: 0, desmancha: 0.8, chao: -400, ...o, t: o.idade ?? 0, giro: R() * 6.28, gv: (R() - 0.5) * 0.24, qual: Math.floor(R() * 4), r: _c.r, gg: _c.g, b: _c.b, d: 0 });
  }
  /** apaga aos poucos tudo o que está no ar */
  esvai(): void {
    for (const q of this.l) q.dura = Math.min(q.dura, q.t + 6);
  }
  private alfa(q: Vivo): number {
    const t = q.t / q.dura;
    return q.a * Math.min(1, t * 9) * (1 - Math.max(0, (t - 0.45) / 0.55) ** 1.4);
  }
  passo(dt: number): void {
    const V = this.vento;
    for (let i = this.l.length - 1; i >= 0; i--) {
      const q = this.l[i];
      if ((q.t += dt) >= q.dura) {
        this.l.splice(i, 1);
        continue;
      }
      const f = 1 - Math.exp(-q.freio * dt);
      // o vento cresce com a altura: junto ao chão a coluna sobe reta, no alto deita
      const h = q.vento * Math.min(1.5, 0.35 + Math.max(0, q.y - Math.max(q.chao, -400)) / 210);
      q.vx += (V.x * h - q.vx) * f;
      q.vz += (V.z * h - q.vz) * f;
      q.vy += (-q.g - q.vy) * f;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z += q.vz * dt;
      q.giro += q.gv * dt;
    }
  }
  desenha(cam: THREE.Vector3, L: SkyLight, foco: THREE.Vector3): void {
    const { l, u } = this;
    this.mesh.visible = l.length > 0 && this.opaco > 0.01;
    if (!this.mesh.visible) return;
    const o = this.mesh.parent!.position;
    const cx = cam.x - o.x;
    const cy = cam.y - o.y;
    const cz = cam.z - o.z;
    for (const q of l) q.d = (q.x - cx) ** 2 + (q.y - cy) ** 2 + (q.z - cz) ** 2;
    // quase sempre já está em ordem: inserção é mais barata que ordenar do zero
    for (let i = 1; i < l.length; i++) {
      const q = l[i];
      let k = i - 1;
      while (k >= 0 && l[k].d < q.d) (l[k + 1] = l[k]), k--;
      l[k + 1] = q;
    }
    const [P, C, E] = this.a.map((q) => q.array as Float32Array);
    l.forEach((q, i) => {
      const t = q.t / q.dura;
      const s = q.de + (q.ate - q.de) * (1 - (1 - t) ** 1.7);
      P[i * 4] = q.x;
      P[i * 4 + 1] = q.y;
      P[i * 4 + 2] = q.z;
      P[i * 4 + 3] = s;
      C[i * 4] = q.r;
      C[i * 4 + 1] = q.gg;
      C[i * 4 + 2] = q.b;
      C[i * 4 + 3] = this.alfa(q) * this.opaco;
      E[i * 4] = q.giro;
      E[i * 4 + 1] = q.brasa * Math.max(0, 1 - t * 2.4);
      E[i * 4 + 2] = q.desmancha * t;
      E[i * 4 + 3] = q.qual + Math.max(0, Math.min(0.999, (q.y - q.chao + 500) / 1000));
    });
    for (const q of this.a) {
      q.clearUpdateRanges();
      q.addUpdateRange(0, l.length * 4);
      q.needsUpdate = true;
    }
    this.geo.instanceCount = l.length;
    acerta(u, L, foco);
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
function acerta(u: ReturnType<typeof luz>, L: SkyLight, foco: THREE.Vector3): void {
  u.uSol.value.copy(L.sunColor).multiplyScalar(L.sunIntensity * 0.3);
  u.uCeu.value.copy(L.skyColor).multiplyScalar(L.hemiIntensity * 0.3);
  u.uDir.value.copy(L.dir);
  u.uNev.value.copy(L.fogColor);
  u.uNevD.value = L.fogDensity;
  u.uFoco.value.copy(foco);
}

/** língua de fogo: pé em (x, y, z), largura, altura e força 0..1 */
export interface Lingua {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  k: number;
  /** clarão redondo em volta (não é chama) */
  clarao?: boolean;
}
export class Chamas {
  readonly mesh: THREE.Mesh;
  readonly l: Lingua[] = [];
  private geo = new THREE.InstancedBufferGeometry();
  private a: THREE.InstancedBufferAttribute[];
  private u: ReturnType<typeof luz> & Record<string, THREE.IUniform>;
  private mat: THREE.ShaderMaterial;
  constructor(pai: THREE.Object3D, readonly max: number) {
    const g = this.geo;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (nome: string) => {
      const b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
      b.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(nome, b);
      return b;
    };
    this.a = [at('aP'), at('aD')];
    this.u = { ...luz(), uT: { value: 0 }, uTex: { value: cloudNoise2D(128) }, uNoite: { value: 0 } };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 aP; attribute vec4 aD; varying vec2 vUv; varying vec4 vD; varying float vZ;${PERTO}
void main(){
  vec3 w = (modelMatrix * vec4(aP.xyz, 1.0)).xyz; float k; w = traz(w, k);
  vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - w));
  vec2 p = position.xy; vUv = vec2(p.x + 0.5, p.y); vD = aD;
  if (aD.w > 0.5) { vec4 mv = viewMatrix * vec4(w, 1.0); mv.xy += vec2(p.x, p.y - 0.5) * vec2(aP.w, aD.x) * k; vZ = -mv.z; gl_Position = projectionMatrix * mv; return; }
  w += (r * p.x * aP.w + vec3(0.0, p.y * aD.x, 0.0)) * k;
  vec4 mv = viewMatrix * vec4(w, 1.0); vZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: `uniform sampler2D uTex; uniform float uT; uniform float uNoite; uniform vec3 uNev; uniform float uNevD; varying vec2 vUv; varying vec4 vD; varying float vZ;
void main(){
  float f = vZ * uNevD; f = min(0.45, 1.0 - exp(-f * f));
  float perto = smoothstep(1.5, 6.0, vZ);
  if (vD.w > 0.5) {
    float r = length((vUv - vec2(0.5, 0.5)) * 2.0); float g = max(0.0, 1.0 - r); g = g * g * vD.y * perto * (0.9 + 0.1 * sin(uT * 7.0 + vD.z * 9.0));
    if (g < 0.003) discard;
    gl_FragColor = vec4(vec3(1.5, 0.42, 0.07) * (1.0 - f), 1.0);${TOM}
    gl_FragColor = vec4(gl_FragColor.rgb * g, 0.0); return;
  }
  float s = vD.z * 7.31; float y = vUv.y; float x = vUv.x - 0.5;
  // línguas que sobem, afinam e se soltam
  float n1 = texture2D(uTex, vec2(vUv.x * 0.42 + s, y * 0.26 - uT * 0.23 - s)).r;
  float n2 = texture2D(uTex, vec2(vUv.x * 0.95 - s, y * 0.62 - uT * 0.47 + s * 0.7)).b;
  x += (n1 - 0.5) * 0.5 * y;
  float pe = smoothstep(0.5, 0.27, abs(x));
  float corpo = pe * (1.12 - y * 1.05) + (n1 * 0.95 + n2 * 0.55 - 0.86) * (0.35 + y * 1.25);
  corpo -= (1.0 - vD.y) * 0.8;
  float a = smoothstep(0.2, 0.44, corpo) * smoothstep(0.0, 0.05, y + n2 * 0.08) * smoothstep(1.0, 0.8, y) * smoothstep(0.5, 0.4, abs(vUv.x - 0.5)) * perto;
  if (a < 0.01) discard;
  float q = clamp((corpo - 0.2) * 1.5 - y * 0.25, 0.0, 1.0);
  vec3 col = mix(vec3(0.95, 0.13, 0.015), vec3(2.3, 0.72, 0.09), smoothstep(0.0, 0.45, q));
  col = mix(col, vec3(3.1, 1.75, 0.5), smoothstep(0.45, 1.0, q));
  gl_FragColor = vec4(mix(col, uNev, f * 0.45), 1.0);${TOM}
  // de dia a chama tapa o que está atrás; à noite soma
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * mix(0.86, 0.4, uNoite));
}`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
    pai.add(this.mesh);
  }
  desenha(t: number, L: SkyLight, foco: THREE.Vector3): void {
    const l = this.l;
    const [P, D] = this.a.map((q) => q.array as Float32Array);
    let n = 0;
    l.forEach((q, i) => {
      if (q.k <= 0.02 || n >= this.max) return;
      P.set([q.x, q.y, q.z, q.w], n * 4);
      D.set([q.h, q.k, (i * 0.618) % 1, q.clarao ? 1 : 0], n * 4);
      n++;
    });
    this.mesh.visible = n > 0;
    this.geo.instanceCount = n;
    for (const q of this.a) q.needsUpdate = true;
    this.u.uT.value = t % 1000;
    this.u.uNoite.value = L.night;
    acerta(this.u, L, foco);
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
