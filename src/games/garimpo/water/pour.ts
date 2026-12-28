/* ============================================================
 *  GARIMPO BRUTO — jorro: a água que sai da mão, do balde ou da boca do carrinho até o ponto da mira.
 *  Um tubo só, que segue a queda de verdade, afina e se quebra em gomos no fim. Malha alocada uma vez.
 * ============================================================ */
import * as THREE from 'three';

export interface PourArc {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** tempo de queda (s) e raio na saída (m) */
  T: number;
  r: number;
}
const SEG = 20;
const RAD = 9;

export class PourStream {
  readonly mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute;
  private col: THREE.BufferAttribute;
  /** ponta (s de queda já percorridos) e cauda */
  private head = 0;
  private tail = 0;
  private t = 0;
  private a: PourArc = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, T: 0.4, r: 0.04 };
  constructor() {
    const g = new THREE.BufferGeometry();
    const n = (SEG + 1) * (RAD + 1);
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.col = new THREE.BufferAttribute(new Float32Array(n * 4), 4);
    this.pos.setUsage(THREE.DynamicDrawUsage);
    this.col.setUsage(THREE.DynamicDrawUsage);
    const ix: number[] = [];
    for (let i = 0; i < SEG; i++)
      for (let j = 0; j < RAD; j++) {
        const a = i * (RAD + 1) + j;
        const b = a + RAD + 1;
        ix.push(a, a + 1, b, a + 1, b + 1, b);
      }
    g.setIndex(ix);
    g.setAttribute('position', this.pos);
    g.setAttribute('color', this.col);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.FrontSide,
        vertexShader: `attribute vec4 color; varying vec3 vN; varying vec3 vV; varying vec4 vC;
void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; vC = color; gl_Position = projectionMatrix * p; }`,
        // miolo quase transparente, borda com o reflexo do céu, risco de brilho que corre com a água
        fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec4 vC;
void main(){ vec3 n = normalize(vN); vec3 v = normalize(vV); float c = clamp(abs(dot(n, v)), 0.0, 1.0);
 float f = pow(1.0 - c, 2.4); float g = smoothstep(0.86, 0.97, dot(n, normalize(v + vec3(0.25, 0.8, 0.1))));
 vec3 col = mix(vec3(0.10, 0.24, 0.29), vec3(0.62, 0.80, 0.90), f) * (0.75 + vC.g) + g * 0.8;
 gl_FragColor = vec4(col, clamp(vC.a + f * 0.6 + g * 0.6, 0.0, 0.92));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`,
      }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 3;
  }
  update(dt: number, on: PourArc | null): void {
    this.t += dt;
    if (on) {
      Object.assign(this.a, on);
      if (this.tail > 0) this.head = 0;
      this.tail = 0;
      this.head = Math.min(this.a.T, this.head + dt);
    } else if (this.head > 0) {
      // parou de derramar: a cauda cai atrás da ponta
      this.tail += dt;
      this.head = Math.min(this.a.T, this.head + dt);
      if (this.tail >= this.a.T) this.head = this.tail = 0;
    }
    const vis = this.head > this.tail + 0.01;
    this.mesh.visible = vis;
    if (!vis) return;
    const A = this.a;
    const P = this.pos.array as Float32Array;
    const C = this.col.array as Float32Array;
    const hl = Math.hypot(A.vx, A.vz) || 1;
    const sx = A.vz / hl;
    const sz = -A.vx / hl;
    for (let i = 0; i <= SEG; i++) {
      const s = this.tail + ((this.head - this.tail) * i) / SEG;
      const x = A.x + A.vx * s;
      const y = A.y + A.vy * s - 4.9 * s * s;
      const z = A.z + A.vz * s;
      const vy = A.vy - 9.8 * s;
      const vl = Math.hypot(hl, vy) || 1;
      // plano da seção: lado (sx, sz) e "cima" perpendicular à queda
      const ux = (-vy / vl) * (A.vx / hl);
      const uy = hl / vl;
      const uz = (-vy / vl) * (A.vz / hl);
      const k = s / A.T;
      // conserva a vazão: mais rápido = mais fino; gomos andam com a água
      const w = this.t * 17 - s * 46;
      const n = 1 + (Math.sin(w) * 0.24 + Math.sin(w * 0.53 + 2) * 0.3) * (0.25 + k);
      const end = Math.min(1, i / 2) * Math.min(1, (SEG - i) / 1.5 + 0.25);
      const r = A.r * (1.05 - 0.35 * k) * n * (0.35 + 0.65 * end);
      for (let j = 0; j <= RAD; j++) {
        const a = (j / RAD) * Math.PI * 2;
        const c = Math.cos(a) * r * 1.5 * (1 + 0.2 * Math.sin(w * 0.7 + a * 2));
        const u = Math.sin(a) * r * (1 + 0.2 * Math.sin(w * 0.9 + a * 3));
        const o = i * (RAD + 1) + j;
        P[o * 3] = x + sx * c + ux * u;
        P[o * 3 + 1] = y + uy * u;
        P[o * 3 + 2] = z + sz * c + uz * u;
        const b = 0.66 + 0.2 * Math.sin(w * 1.3 + a) + k * 0.12;
        C[o * 4] = 0.42 * b;
        C[o * 4 + 1] = 0.62 * b;
        C[o * 4 + 2] = 0.72 * b;
        C[o * 4 + 3] = (0.2 + 0.1 * k) * end;
      }
    }
    this.pos.needsUpdate = this.col.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
