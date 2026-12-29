/* OURO TRUCK — BARRO NA CARRETA, só no box de lavagem: três faces (esquerda, direita, trás) numa imagem pequena dizem
 * quanto ainda está sujo e molhado; o material de cada peça ganha a camada por cima da própria cor e da própria luz.
 * A borda entre sujo e limpo é sempre gradual e irregular (o ruído decide onde o barro solta primeiro). */
import * as THREE from 'three';

const W = 256, H = 160;
const FAC = { l: [0, 0, 256, 64], r: [0, 64, 256, 64], b: [0, 128, 64, 32] } as const;
type F = keyof typeof FAC;
const _v = new THREE.Vector3();
const _ray = new THREE.Ray();
export interface Toque {
  p: THREE.Vector3;
  n: THREE.Vector3;
  d: number;
}
export class Barro {
  readonly tex: THREE.DataTexture;
  private px = new Uint8Array(W * H * 4);
  private tem = new Uint8Array(W * H);
  private total = 1;
  private resta = 0;
  private z0 = 0;
  private z1 = 1;
  private topo = 3;
  readonly caixa = new THREE.Box3();
  private velhos: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
  private novos = new Map<THREE.Material, THREE.Material>();
  private u: Record<string, THREE.IUniform>;
  private gotas: { x: number; y: number; f: F; v: number }[] = [];
  private seca = 0;
  constructor(private root: THREE.Object3D, readonly sujo: number, topo: number) {
    root.updateWorldMatrix(true, true);
    const inv = root.matrixWorld.clone().invert();
    const l: [THREE.Mesh, THREE.Matrix4][] = [];
    root.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry.attributes.position || (m.material as THREE.Material).transparent) return;
      const K = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
      l.push([m, K]);
      m.geometry.computeBoundingBox();
      this.caixa.union(m.geometry.boundingBox!.clone().applyMatrix4(K));
    });
    const c = this.caixa;
    this.topo = Math.min(topo, c.max.y);
    this.z0 = c.min.z;
    this.z1 = c.max.z;
    c.max.y = this.topo;
    c.min.y = 0.12;
    c.min.x = Math.max(-1.32, c.min.x);
    c.max.x = Math.min(1.32, c.max.x);
    for (const [m, K] of l) {
      const p = m.geometry.attributes.position;
      for (let i = 0; i < p.count; i += 2) {
        _v.fromBufferAttribute(p, i).applyMatrix4(K);
        if (_v.y > this.topo || _v.y < 0.2) continue;
        for (const f of ['l', 'r', 'b'] as F[]) {
          if (f === 'b' ? _v.z > this.z0 + 0.6 : (f === 'l' ? _v.x : -_v.x) < 0.8) continue;
          const [x, y] = this.uv(f, _v);
          for (let a = -3; a <= 3; a++) for (let b = -2; b <= 2; b++) this.marca(f, Math.round(x) + a, Math.round(y) + b);
        }
      }
    }
    this.total = this.tem.reduce((a, b) => a + b, 0) || 1;
    for (let i = 0; i < W * H; i++) this.px[i * 4] = 255;
    this.resta = this.total * 255;
    this.tex = new THREE.DataTexture(this.px, W, H);
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter;
    this.tex.needsUpdate = true;
    this.u = { uBm: { value: this.tex }, uBi: { value: inv }, uBd: { value: sujo }, uBz: { value: new THREE.Vector3(this.z0, this.z1, this.topo) } };
    for (const [m] of l) {
      const was = m.material;
      this.velhos.push([m, was]);
      m.material = Array.isArray(was) ? was.map((q) => this.veste(q)) : this.veste(was);
    }
  }
  private marca(f: F, x: number, y: number): void {
    const r = FAC[f];
    if (x >= 0 && y >= 0 && x < r[2] && y < r[3]) this.tem[(r[1] + y) * W + r[0] + x] = 1;
  }
  private uv(f: F, p: THREE.Vector3): [number, number] {
    const r = FAC[f];
    return [(f === 'b' ? p.x / 2.8 + 0.5 : (p.z - this.z0) / (this.z1 - this.z0)) * r[2], (p.y / this.topo) * r[3]];
  }
  private veste(m: THREE.Material): THREE.Material {
    let k = this.novos.get(m);
    if (k) return k;
    k = m.clone();
    const { u } = this;
    k.onBeforeCompile = (s, r) => {
      m.onBeforeCompile(s, r);
      if (!s.fragmentShader.includes('#include <opaque_fragment>') || !s.fragmentShader.includes('reflectedLight')) return;
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('void main() {', 'uniform mat4 uBi; varying vec3 vBp; varying vec3 vBn;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\n vec4 bW = modelMatrix * vec4(transformed, 1.0); vBp = (uBi * bW).xyz; vBn = mat3(uBi) * (mat3(modelMatrix) * normal);');
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', `uniform sampler2D uBm; uniform float uBd; uniform vec3 uBz; varying vec3 vBp; varying vec3 vBn;
float bH(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(bH(i), bH(i + vec3(1,0,0)), f.x), mix(bH(i + vec3(0,1,0)), bH(i + vec3(1,1,0)), f.x), f.y), mix(mix(bH(i + vec3(0,0,1)), bH(i + vec3(1,0,1)), f.x), mix(bH(i + vec3(0,1,1)), bH(i + vec3(1)), f.x), f.y), f.z); }
void main() {`)
        .replace('#include <opaque_fragment>', `{
  vec3 n = abs(normalize(vBn)); float yy = clamp(vBp.y / uBz.z, 0.01, 0.985); float zz = clamp((vBp.z - uBz.x) / (uBz.y - uBz.x), 0.004, 0.996);
  float g = bN(vBp * 3.1) * 0.5 + bN(vBp * 11.0) * 0.32 + bN(vBp * 37.0) * 0.18;
  vec2 j = (vec2(bN(vBp * 7.0), bN(vBp * 7.0 + 31.0)) - 0.5) * vec2(0.012, 0.05);
  vec2 a = clamp(vec2(zz, yy) + j, 0.006, 0.985) * vec2(1.0, 0.4) + vec2(0.0, vBp.x > 0.0 ? 0.0 : 0.4); vec2 b = vec2(clamp(vBp.x / 2.8 + 0.5, 0.01, 0.99) * 0.25, 0.8 + yy * 0.2);
  vec2 q = n.z > 0.8 && vBp.z < uBz.x + 0.7 ? texture2D(uBm, b).xy : texture2D(uBm, a).xy;
  float lo = smoothstep(uBz.z, 0.2, vBp.y);
  // o que é ralo solta antes: a beirada desmancha em manchas, nunca numa linha
  float left = smoothstep(0.55 * (1.0 - g), 0.55 * (1.0 - g) + 0.5, q.x) * mix(0.5, 1.0, q.x);
  float md = clamp((0.42 + 0.34 * lo + (g - 0.45) * 1.3) * uBd * left, 0.0, 0.93);
  float al = max(dot(diffuseColor.rgb, vec3(0.33)), 0.05); float ir = clamp(dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.33)) / al, 0.25, 2.4);
  float wt = q.y * (0.6 + 0.4 * g);
  outgoingLight = mix(outgoingLight * (1.0 - 0.16 * wt), vec3(0.25, 0.16, 0.095) * (0.6 + 0.8 * g) * ir * (1.0 - 0.45 * wt), md);
}
#include <opaque_fragment>`);
    };
    const key = `${m.customProgramCacheKey()}-barro`;
    k.customProgramCacheKey = () => key;
    this.novos.set(m, k);
    return k;
  }
  /** raio do mundo → ponto na caixa da carreta */
  hit(o: THREE.Vector3, d: THREE.Vector3): Toque | null {
    const inv = this.u.uBi.value as THREE.Matrix4;
    _ray.origin.copy(o).applyMatrix4(inv);
    _ray.direction.copy(d).transformDirection(inv);
    const p = _ray.intersectBox(this.caixa, new THREE.Vector3());
    if (!p) return null;
    const c = this.caixa, e = 0.002;
    const n = new THREE.Vector3(p.x > c.max.x - e ? 1 : p.x < c.min.x + e ? -1 : 0, 0, p.z < c.min.z + e ? -1 : p.z > c.max.z - e ? 1 : 0);
    if (!n.lengthSq()) n.y = 1;
    const t = p.distanceTo(_ray.origin);
    n.normalize().transformDirection(this.root.matrixWorld);
    return { p: p.applyMatrix4(this.root.matrixWorld), n, d: t };
  }
  spray(h: Toque, dt: number): void {
    const inv = this.u.uBi.value as THREE.Matrix4;
    const p = h.p.clone().applyMatrix4(inv);
    const n = h.n.clone().transformDirection(inv);
    const f: F = n.z < -0.6 ? 'b' : p.x > 0 ? 'l' : 'r';
    const q = FAC[f];
    const [cx, cy] = this.uv(f, p);
    const r = 0.46, k = 1500 * dt;
    const rx = (r / (f === 'b' ? 2.8 : this.z1 - this.z0)) * q[2], ry = (r / this.topo) * q[3];
    for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(q[3] - 1, cy + ry); y++)
      for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(q[2] - 1, cx + rx); x++) {
        const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
        if (d < 1) this.tira(q[0] + x, q[1] + y, k * (1 - d * d) ** 2);
      }
    if (Math.random() < dt * 24 && this.gotas.length < 40) this.gotas.push({ f, x: cx + (Math.random() - 0.5) * 8, y: cy, v: 12 + Math.random() * 16 });
    this.tex.needsUpdate = true;
  }
  private tira(x: number, y: number, k: number): void {
    const i = y * W + x, was = this.px[i * 4], now = Math.max(0, was - k);
    this.px[i * 4] = now;
    this.px[i * 4 + 1] = Math.min(255, this.px[i * 4 + 1] + k * 2);
    if (this.tem[i]) this.resta -= was - this.px[i * 4];
  }
  /** água escorrendo e, devagar, secando */
  passo(dt: number): void {
    this.seca += dt;
    if (this.seca > 0.25) {
      this.seca = 0;
      for (let i = 1; i < W * H * 4; i += 4) if (this.px[i]) this.px[i]--;
      this.tex.needsUpdate = true;
    }
    for (const g of this.gotas) {
      const q = FAC[g.f];
      const y1 = g.y - g.v * dt;
      for (let y = Math.max(0, Math.floor(y1)); y <= g.y && y < q[3]; y++)
        for (let a = -1; a < 2; a++) {
          const x = Math.round(g.x) + a;
          if (x >= 0 && x < q[2]) this.tira(q[0] + x, q[1] + y, a ? 18 : 55);
        }
      g.y = y1;
    }
    this.gotas = this.gotas.filter((g) => g.y > 0);
  }
  /** lavagem automática: da frente para trás, k de 0 a 1 */
  varre(k: number): void {
    const x0 = (1 - k) * W;
    for (const f of ['l', 'r'] as F[])
      for (let y = 0; y < 64; y++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, x0 + 40); x++) this.tira(x, FAC[f][1] + y, 9 + 26 * Math.min(1, (x - x0) / 30));
    if (k > 0.85) for (let y = 0; y < 32; y++) for (let x = 0; x < 64; x++) this.tira(x, 128 + y, 12);
    this.tex.needsUpdate = true;
  }
  get limpo(): number {
    return 1 - Math.max(0, this.resta) / (this.total * 255);
  }
  /** último restinho some aos poucos */
  some(dt: number): void {
    for (let i = 0; i < W * H; i++) this.px[i * 4] = Math.max(0, this.px[i * 4] - 260 * dt);
    this.resta = 0;
    this.tex.needsUpdate = true;
  }
  dispose(): void {
    for (const [m, q] of this.velhos) m.material = q;
    for (const k of this.novos.values()) k.dispose();
    this.tex.dispose();
  }
}
