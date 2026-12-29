/* ============================================================
 *  SUJEIRA E ÁGUA em cima de um modelo inteiro (caminhão, carreta, máquina): uma máscara contínua no
 *  espaço do próprio modelo (textura 3D pequena), então a sujeira passa de uma chapa para a outra sem
 *  emenda e o jato limpa exatamente onde bate.
 *    const g = new Grime(root, { skip: [interior] });   // troca o material sólido do modelo
 *    g.fill(0.8);                                       // 0 limpo … 1 imundo (mais embaixo e atrás das rodas)
 *    const h = g.ray(origem, direção);                  // onde o jato encosta (sem percorrer triângulos)
 *    if (h) g.spray(h.p, 0.34, dt * 4);                 // lava e molha
 *    g.update(dt);  g.pct                               // seca, manda para a placa; 0..1 limpo
 *  R = sujeira, G = molhado.
 * ============================================================ */
import * as THREE from 'three';
import { solidMat } from '../model/mats';

export interface GrimeOpts {
  /** tamanho do cubinho (m) */
  cell?: number;
  /** partes que não sujam (interior) */
  skip?: THREE.Object3D[];
  color?: number;
  /** material das peças (pintura especial); sem isto, o sólido comum */
  mat?: THREE.Material;
}
export interface Finish {
  /** 0 pintura comum … 1 metálica (dourado, cromado) */
  metal: number;
  /** tinta gasta de caminhão velho 0..1 */
  age: number;
  /** aspereza da tinta */
  rough: number;
}
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _i = new THREE.Matrix4();
const hash = (x: number, y: number, z: number): number => {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
};
/** ruído suave 3D 0..1 */
function noise(x: number, y: number, z: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const k = Math.floor(z);
  let u = x - i;
  let v = y - j;
  let w = z - k;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  w = w * w * (3 - 2 * w);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(l(l(hash(i, j, k), hash(i + 1, j, k), u), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w);
}

export class Grime {
  readonly tex: THREE.Data3DTexture;
  readonly min = new THREE.Vector3();
  readonly size = new THREE.Vector3();
  readonly cell: number;
  /** multiplica a sujeira desenhada (0..1): a estrada suja aos poucos sem refazer a máscara */
  readonly level = { value: 1 };
  readonly finish = { value: new THREE.Vector3(0, 0, 0.29) };
  private n: [number, number, number];
  private d: Uint8Array<ArrayBuffer>;
  /** 1 = tem peça ali */
  private occ: Uint8Array;
  /** 1 = por dentro (não suja) */
  private inside: Uint8Array;
  /** cubinhos que o jato alcança de fora: valem para a porcentagem */
  private seen: Uint32Array;
  private mat = { value: new THREE.Color() };
  private inv: { root: THREE.Object3D; u: { value: THREE.Matrix4 } }[] = [];
  private mats: THREE.Material[] = [];
  private base: THREE.Material;
  private dirty = true;
  private wetN = 0;
  private upT = 0;
  private pctV = 1;
  private stale = true;

  constructor(
    readonly root: THREE.Object3D,
    o: GrimeOpts = {},
  ) {
    this.cell = o.cell ?? 0.085;
    this.mat.value.setHex(o.color ?? 0x5f4a38);
    this.base = o.mat ?? solidMat();
    const skip = new Set(o.skip ?? []);
    root.updateMatrixWorld(true);
    _i.copy(root.matrixWorld).invert();
    // só o nível de detalhe mais completo entra na conta
    const list: { g: THREE.BufferGeometry; m: THREE.Matrix4 }[] = [];
    const walk = (q: THREE.Object3D) => {
      if (skip.has(q) || !q.visible) return;
      const ms = q as THREE.Mesh;
      if (ms.isMesh && ms.geometry.index) list.push({ g: ms.geometry, m: new THREE.Matrix4().multiplyMatrices(_i, ms.matrixWorld) });
      if ((q as THREE.LOD).isLOD) walk((q as THREE.LOD).levels[0].object);
      else q.children.forEach(walk);
    };
    walk(root);
    const box = new THREE.Box3();
    for (const { g, m } of list) {
      if (!g.boundingBox) g.computeBoundingBox();
      box.union(_box.copy(g.boundingBox!).applyMatrix4(m));
    }
    box.expandByScalar(this.cell * 2.5);
    this.min.copy(box.min);
    box.getSize(this.size);
    const n = (this.n = [0, 0, 0].map((_, q) => Math.max(4, Math.ceil(this.size.getComponent(q) / this.cell))) as [number, number, number]);
    this.size.set(n[0], n[1], n[2]).multiplyScalar(this.cell);
    const N = n[0] * n[1] * n[2];
    this.d = new Uint8Array(N * 2);
    this.occ = new Uint8Array(N);
    this.inside = new Uint8Array(N);
    for (const { g, m } of list) this.voxel(g, m);
    this.flood();
    this.seen = this.reach();
    this.tex = new THREE.Data3DTexture(this.d, n[0], n[1], n[2]);
    this.tex.format = THREE.RGFormat;
    this.tex.type = THREE.UnsignedByteType;
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter;
    this.tex.unpackAlignment = 1;
    this.tex.needsUpdate = true;
    this.dress(root, skip);
  }
  private at(x: number, y: number, z: number): number {
    return (z * this.n[1] + y) * this.n[0] + x;
  }
  private voxel(g: THREE.BufferGeometry, m: THREE.Matrix4): void {
    const p = g.attributes.position;
    const ix = g.index!.array;
    const c = this.cell;
    const [nx, ny, nz] = this.n;
    const put = (x: number, y: number, z: number) => {
      const i = Math.floor((x - this.min.x) / c);
      const j = Math.floor((y - this.min.y) / c);
      const k = Math.floor((z - this.min.z) / c);
      if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) this.occ[this.at(i, j, k)] = 1;
    };
    for (let t = 0; t < ix.length; t += 3) {
      _a.fromBufferAttribute(p, ix[t]).applyMatrix4(m);
      _b.fromBufferAttribute(p, ix[t + 1]).applyMatrix4(m);
      _c.fromBufferAttribute(p, ix[t + 2]).applyMatrix4(m);
      const L = Math.max(_a.distanceTo(_b), _a.distanceTo(_c), _b.distanceTo(_c));
      const q = Math.max(1, Math.ceil(L / (c * 0.8)));
      for (let i = 0; i <= q; i++)
        for (let j = 0; j <= q - i; j++) {
          const u = i / q;
          const v = j / q;
          const w = 1 - u - v;
          put(_a.x * w + _b.x * u + _c.x * v, _a.y * w + _b.y * u + _c.y * v, _a.z * w + _b.z * u + _c.z * v);
        }
    }
  }
  /** o que o ar de fora não alcança é interior */
  private flood(): void {
    const [nx, ny, nz] = this.n;
    const air = this.inside.fill(1);
    const st: number[] = [0];
    air[0] = 0;
    while (st.length) {
      const i = st.pop()!;
      const x = i % nx;
      const y = Math.floor(i / nx) % ny;
      const z = Math.floor(i / (nx * ny));
      const go = (ok: boolean, k: number) => {
        if (ok && air[k] && !this.occ[k]) {
          air[k] = 0;
          st.push(k);
        }
      };
      go(x > 0, i - 1);
      go(x < nx - 1, i + 1);
      go(y > 0, i - nx);
      go(y < ny - 1, i + nx);
      go(z > 0, i - nx * ny);
      go(z < nz - 1, i + nx * ny);
    }
    for (let i = 0; i < air.length; i++) if (this.occ[i]) air[i] = 0;
  }
  private reach(): Uint32Array {
    const hit = new Set<number>();
    const o = new THREE.Vector3();
    const d = new THREE.Vector3();
    const mid = this.size.z / 2 + this.min.z;
    for (let a = 0; a < 40; a++) {
      const f = (a / 40) * Math.PI * 2;
      // alguém em pé dando a volta
      o.set(Math.sin(f) * 4.2, a % 2 ? 1.6 : 2.4, mid + Math.cos(f) * (this.size.z / 2 + 2.6));
      for (let i = 0; i < 260; i++) {
        d.set(this.min.x + hash(i, a, 1) * this.size.x, this.min.y + 0.3 + hash(i, a, 2) * (this.size.y - 0.3), this.min.z + hash(i, a, 3) * this.size.z).sub(o).normalize();
        const k = this.march(o, d, 40);
        if (k >= 0) hit.add(k);
      }
    }
    return Uint32Array.from(hit);
  }
  /** anda pelos cubinhos; devolve o primeiro ocupado (ou −1). Origem e direção no modelo */
  private march(o: THREE.Vector3, d: THREE.Vector3, far: number): number {
    const c = this.cell;
    const [nx, ny, nz] = this.n;
    let t0 = 0;
    let t1 = far;
    for (const q of ['x', 'y', 'z'] as const) {
      const iv = 1 / (d[q] || 1e-9);
      const a = (this.min[q] - o[q]) * iv;
      const b = (this.min[q] + this.size[q] - o[q]) * iv;
      t0 = Math.max(t0, Math.min(a, b));
      t1 = Math.min(t1, Math.max(a, b));
    }
    this.hitT = -1;
    if (t0 >= t1) return -1;
    for (let t = t0 + 1e-3; t < t1; t += c * 0.45) {
      const x = Math.floor((o.x + d.x * t - this.min.x) / c);
      const y = Math.floor((o.y + d.y * t - this.min.y) / c);
      const z = Math.floor((o.z + d.z * t - this.min.z) / c);
      if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue;
      const k = this.at(x, y, z);
      if (this.occ[k]) {
        this.hitT = t;
        return k;
      }
    }
    return -1;
  }
  private hitT = -1;
  /** raio no mundo → ponto no mundo onde encosta */
  ray(o: THREE.Vector3, d: THREE.Vector3, far = 14): { p: THREE.Vector3; t: number } | null {
    this.root.updateWorldMatrix(true, false);
    _m.copy(this.root.matrixWorld).invert();
    _a.copy(o).applyMatrix4(_m);
    _b.copy(d).transformDirection(_m);
    if (this.march(_a, _b, far) < 0) return null;
    return { p: o.clone().addScaledVector(d, this.hitT), t: this.hitT };
  }

  /** troca o material sólido pelo que lê a máscara. `mirror` = cópia espelhada (piso que reflete) */
  dress(obj: THREE.Object3D, skip: Set<THREE.Object3D> = new Set()): void {
    const base = this.base;
    const u = { value: new THREE.Matrix4() };
    this.inv.push({ root: obj, u });
    const m = base.clone();
    m.onBeforeCompile = (sh, r) => {
      base.onBeforeCompile(sh, r);
      sh.uniforms.uGI = u;
      sh.uniforms.uGT = { value: this.tex };
      sh.uniforms.uGA = { value: this.min };
      sh.uniforms.uGS = { value: this.size };
      sh.uniforms.uGC = this.mat;
      sh.uniforms.uGF = this.finish;
      sh.uniforms.uGK = this.level;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 uGI; varying vec3 vDP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nmat4 gI = uGI * modelMatrix; vDP = (gI * vec4(position, 1.0)).xyz + normalize(mat3(gI) * normal) * 0.1;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nprecision highp sampler3D;\nuniform sampler3D uGT; uniform vec3 uGA; uniform vec3 uGS; uniform vec3 uGC; uniform vec3 uGF; uniform float uGK; varying vec3 vDP; float gWet = 0.0; float gDirt = 0.0;')
        .replace('gbR = vGM.x; gbMe = vGM.y; gbGlow = vColor.a;', `gbR = vGM.x; gbMe = vGM.y; gbGlow = vColor.a;
  vec2 gq = texture(uGT, (vDP - uGA) / uGS).rg; gDirt = gq.r * uGK; gWet = gq.g;
  // tinta (não peças cinza nem plástico): acabamento do caminhão
  float pnt = 1.0 - smoothstep(0.012, 0.03, abs(vGM.x - 0.29) + vGM.y);
  gbMe = mix(gbMe, uGF.x, pnt); gbR = mix(gbR, uGF.z, pnt);`)
        .replace('float wd = vGM.z -', 'float wd = vGM.z + uGF.y * (0.35 + 0.65 * pnt) -')
        .replace('float m = smoothstep(0.42, 0.78, vGM.w * 1.12', `// poeira: véu fosco com borda macia; barro: crosta por cima, onde tem mais
  float gn = dA.r * 0.45 + dA.b * 0.3 + dB.r * 0.25;
  float film = smoothstep(0.02, 0.75, gDirt * (0.72 + 0.6 * gn));
  col = mix(col, uGC * (0.62 + 0.75 * gn), film * 0.8);
  gbR = mix(gbR, 0.9, film); gbMe *= 1.0 - film * 0.92;
  float m = smoothstep(0.42, 0.78, max(gDirt * 1.02 - 0.12, vGM.w * step(0.5, gDirt * 4.0)) * 1.12`)
        // água por cima de tudo: escurece o que é fosco e dá brilho
        .replace('gbH = dA.r * 0.6 + dA.b * 0.5;', `gbH = dA.r * 0.6 + dA.b * 0.5;
  float gw = smoothstep(0.05, 0.6, gWet);
  col *= 1.0 - gw * 0.3 * smoothstep(0.25, 0.9, gbR);
  gbR = mix(gbR, 0.07 + 0.1 * dA.a, gw * 0.85);
  gbH = mix(gbH, gbH * 0.3, gw);`);
    };
    m.customProgramCacheKey = () => base.customProgramCacheKey() + '_grime';
    this.mats.push(m);
    const walk = (q: THREE.Object3D) => {
      if (skip.has(q)) return;
      const ms = q as THREE.Mesh;
      if (ms.isMesh && (ms.material === base || ms.material === solidMat())) ms.material = m;
      q.children.forEach(walk);
    };
    walk(obj);
  }

  /** suja o modelo inteiro de uma vez (0..1): mais embaixo, na traseira e atrás das rodas */
  fill(k: number, seed = 1): void {
    const [nx, ny, nz] = this.n;
    const c = this.cell;
    const H = this.size.y;
    for (let z = 0; z < nz; z++)
      for (let y = 0; y < ny; y++) {
        const h = (y * c + this.min.y) / H;
        for (let x = 0; x < nx; x++) {
          const i = this.at(x, y, z);
          if (this.inside[i]) continue;
          const px = x * c;
          const py = y * c;
          const pz = z * c;
          const n = noise(px * 1.3 + seed * 7, py * 1.7, pz * 1.1) * 0.6 + noise(px * 4.1, py * 4.7 + seed, pz * 3.9) * 0.4;
          // barro que a roda joga, e escorrido vindo de cima
          const low = Math.max(0, 1 - h / 0.42);
          const run = noise(px * 6, py * 0.5, pz * 6 + seed) ** 2 * 0.35;
          const v = k * (0.28 + low * 0.75 + run + (n - 0.45) * 0.95);
          this.d[i * 2] = Math.max(0, Math.min(255, v * 255));
          this.d[i * 2 + 1] = 0;
        }
      }
    this.dirty = this.stale = true;
    this.upT = 0;
  }
  /** jato: limpa e molha em volta do ponto (mundo); devolve quanto saiu */
  spray(p: THREE.Vector3, r: number, amt: number): number {
    this.root.updateWorldMatrix(true, false);
    _a.copy(p).applyMatrix4(_m.copy(this.root.matrixWorld).invert()).sub(this.min).divideScalar(this.cell);
    const R = r / this.cell;
    const [nx, ny, nz] = this.n;
    let out = 0;
    for (let z = Math.max(0, Math.floor(_a.z - R)); z <= Math.min(nz - 1, _a.z + R); z++)
      for (let y = Math.max(0, Math.floor(_a.y - R * 1.5)); y <= Math.min(ny - 1, _a.y + R); y++)
        for (let x = Math.max(0, Math.floor(_a.x - R)); x <= Math.min(nx - 1, _a.x + R); x++) {
          const dy = y + 0.5 - _a.y;
          // escorre: molha mais para baixo do que para cima
          const q = Math.hypot(x + 0.5 - _a.x, dy < 0 ? dy * 0.66 : dy, z + 0.5 - _a.z) / R;
          if (q >= 1) continue;
          const i = this.at(x, y, z) * 2;
          const w = (1 - q * q) * (0.75 + 0.5 * hash(x, y, z));
          const a = Math.min(this.d[i], amt * w * 255);
          this.d[i] -= a;
          if (this.occ[i / 2]) out += a / 255;
          this.d[i + 1] = Math.max(this.d[i + 1], Math.min(255, w * 330));
        }
    this.wetN = 6;
    this.dirty = this.stale = true;
    return out;
  }
  /** molha tudo por igual (chuva) */
  rain(k: number): void {
    const v = Math.min(255, k * 255);
    for (let i = 1; i < this.d.length; i += 2) if (this.d[i] < v) this.d[i] = Math.min(v, this.d[i] + 12);
    this.wetN = 6;
    this.dirty = true;
  }
  /** tira o que sobrou (quase tudo limpo: o resto some junto) */
  finishOff(k: number): void {
    for (let i = 0; i < this.d.length; i += 2) this.d[i] = Math.max(0, this.d[i] - k * 255);
    this.dirty = this.stale = true;
  }
  /** 0..1 do que dá para alcançar já limpo */
  get pct(): number {
    if (!this.stale) return this.pctV;
    let s = 0;
    for (const i of this.seen) s += Math.min(1, (this.d[i * 2] * this.level.value) / 90);
    this.stale = false;
    return (this.pctV = 1 - s / Math.max(1, this.seen.length));
  }
  private dryT = 0;
  update(dt: number): void {
    for (const q of this.inv) {
      q.root.updateWorldMatrix(true, false);
      q.u.value.copy(q.root.matrixWorld).invert();
    }
    if (this.wetN > 0) {
      this.dryT += dt;
      if (this.dryT > 0.5) {
        this.dryT = 0;
        let any = false;
        for (let i = 1; i < this.d.length; i += 2)
          if (this.d[i]) {
            this.d[i] = Math.max(0, this.d[i] - 7);
            any = true;
          }
        if (!any) this.wetN = 0;
        this.dirty = true;
      }
    }
    this.upT -= dt;
    if (this.dirty && this.upT <= 0) {
      this.upT = 0.05;
      this.dirty = false;
      this.tex.needsUpdate = true;
    }
  }
  dispose(): void {
    this.tex.dispose();
    for (const m of this.mats) m.dispose();
  }
}
const _box = new THREE.Box3();
