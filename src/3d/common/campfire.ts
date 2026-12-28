/* ============================================================
 *  FOGUEIRA — a base (sem as chamas): toras com casca, ponta cortada e o lado do fogo queimado,
 *  brasas e cinza no meio, pedras arredondadas com fuligem, chão queimado que some no terreno e
 *  assentos de tronco em volta. 4 chamadas de desenho.
 *    const c = new Campfire({ level: 1, seats: 3 });  scene.add(c.group);
 *    c.rebuild({ level: 3, ring: true });             // cresce
 *    c.update(tempo, força 0..1);                     // brasa pulsa; 0 = apagada (só cinza)
 * ============================================================ */
import * as THREE from 'three';
import { mergeColored, rockGeometry } from '../gfx/procgeo';
import { grainMat } from './grain';
import { barkLog } from './log';

export interface CampfireO {
  /** 1..5: mais toras e raio maior */
  level?: number;
  /** pedras claras e encostadas (anel caprichado) */
  ring?: boolean;
  big?: boolean;
  /** troncos para sentar em volta (0 = nenhum) */
  seats?: number;
  /** raio dos assentos (m) */
  seatR?: number;
  /** detalhe das pedras: 1 longe/fraco, 2 perto */
  detail?: number;
}
const rnd = (seed: number) => {
  let s = seed * 9301 + 49297;
  return () => ((s = (s * 9301 + 49297) % 233280) / 233280);
};
/** lugares dos troncos de sentar (para a colisão do jogo) */
export function seatSpots(n: number, R: number): { x: number; z: number; a: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + 0.55;
    return { x: Math.cos(a) * R, z: Math.sin(a) * R, a };
  });
}

let groundT: THREE.CanvasTexture | null = null;
/** chão queimado: preto no meio, cinza salpicada, beirada irregular que some */
function groundTex(): THREE.CanvasTexture {
  if (groundT) return groundT;
  const N = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const c = cv.getContext('2d')!;
  const im = c.createImageData(N, N);
  const r = rnd(7);
  const G = 24;
  const g = Array.from({ length: (G + 1) * (G + 1) }, r);
  const noise = (x: number, y: number) => {
    const xi = Math.floor(x) % G;
    const yi = Math.floor(y) % G;
    const fx = x - Math.floor(x);
    const fy = y - Math.floor(y);
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const a = g[yi * (G + 1) + xi];
    const b = g[yi * (G + 1) + xi + 1];
    const d = g[(yi + 1) * (G + 1) + xi];
    const e = g[(yi + 1) * (G + 1) + xi + 1];
    return a + (b - a) * u + (d - a) * v + (a - b - d + e) * u * v;
  };
  const sm = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const dx = (x / N - 0.5) * 2;
      const dy = (y / N - 0.5) * 2;
      const n = noise((x / N) * 9, (y / N) * 9) * 0.6 + noise((x / N) * 22, (y / N) * 22) * 0.4;
      const d = Math.hypot(dx, dy) + (n - 0.5) * 0.34;
      const ash = sm(0.4, 0.05, d) * sm(0.35, 0.75, n);
      const i = (y * N + x) * 4;
      const base = 20 + n * 26;
      im.data[i] = base + ash * 150;
      im.data[i + 1] = base * 0.86 + ash * 146;
      im.data[i + 2] = base * 0.74 + ash * 142;
      im.data[i + 3] = 255 * sm(0.92, 0.42, d) * (0.86 + n * 0.14);
    }
  c.putImageData(im, 0, 0);
  groundT = new THREE.CanvasTexture(cv);
  groundT.colorSpace = THREE.SRGBColorSpace;
  return groundT;
}

export class Campfire {
  readonly group = new THREE.Group();
  /** raio do miolo onde a chama nasce (m) */
  core = 0.4;
  private wood = new THREE.Mesh(new THREE.BufferGeometry(), grainMat('wood', { scale: 1.7, k: 0.6, uv: true }));
  private rocks = new THREE.Mesh(new THREE.BufferGeometry(), grainMat('rock', { scale: 1.1, k: 0.2 }));
  private ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: groundTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  private coal = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true }));
  private o: Required<CampfireO>;

  constructor(o: CampfireO = {}) {
    this.o = { level: 1, ring: false, big: false, seats: 3, seatR: 2.7, detail: 2, ...o };
    this.ground.renderOrder = -1;
    this.ground.position.y = 0.02;
    this.group.add(this.ground, this.wood, this.rocks, this.coal);
    this.build();
  }
  rebuild(o: CampfireO): void {
    this.o = { ...this.o, ...o };
    this.build();
  }
  private build(): void {
    const { level, ring, big, seats, seatR, detail } = this.o;
    const r = rnd(11);
    const R = (big ? 1.3 : 1.0) + Math.min(level, 5) * 0.04;
    this.core = R * 0.42;
    // toras em pé, encostadas em cima (tenda), e duas deitadas por baixo
    const W: THREE.BufferGeometry[] = [];
    const n = 5 + Math.min(3, level);
    const top = 0.52 + level * 0.05 + (big ? 0.15 : 0);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.35;
      const b = R * (0.6 + r() * 0.08);
      const lean = 0.05 + r() * 0.07;
      W.push(barkLog(new THREE.Vector3(Math.cos(a) * b, 0.05, Math.sin(a) * b), new THREE.Vector3(-Math.cos(a) * lean + (r() - 0.5) * 0.06, top + r() * 0.12, -Math.sin(a) * lean), 0.075 + r() * 0.022, { seed: i + 1, char: [0.34, 1] }));
    }
    for (const [a, l] of [[0.5, 0.62], [2.3, 0.56], [3.9, 0.5]] as const) W.push(barkLog(new THREE.Vector3(Math.cos(a) * R * l * 1.25, 0.09, Math.sin(a) * R * l * 1.25), new THREE.Vector3(-Math.cos(a + 0.3) * R * 0.2, 0.1, -Math.sin(a + 0.3) * R * 0.2), 0.09, { seed: a * 9, char: [0.4, 1] }));
    for (const s of seatSpots(seats, seatR)) {
      const h = 0.72 + r() * 0.12;
      const tx = -Math.sin(s.a) * h;
      const tz = Math.cos(s.a) * h;
      W.push(barkLog(new THREE.Vector3(s.x - tx, 0.2, s.z - tz), new THREE.Vector3(s.x + tx, 0.2, s.z + tz), 0.225, { seed: s.a * 7, radial: 14, flat: 0.8 }));
    }
    this.swap(this.wood, mergeColored(W.map((geo) => ({ geo }))));
    // pedras: fuligem do lado do fogo
    const P: { geo: THREE.BufferGeometry; color: string; matrix: THREE.Matrix4 }[] = [];
    const m = ring ? Math.round(R * 14) : Math.round(R * 12);
    for (let i = 0; i < m; i++) {
      const a = (i / m) * Math.PI * 2 + (ring ? 0 : (r() - 0.5) * 0.18);
      const s = ((Math.PI * R) / m) * (ring ? 1.02 : 0.8 + r() * 0.36);
      const g = rockGeometry({ radius: s, detail, seed: 20 + i, roughness: ring ? 0.3 : 0.5, squash: [1.0, 0.72, 0.95], flat: 0.22 });
      const d = R + (r() - 0.5) * (ring ? 0.02 : 0.1);
      const mt = new THREE.Matrix4().makeRotationY(-a + (ring ? 0 : r() * 0.7)).setPosition(Math.cos(a) * d, s * 0.34, Math.sin(a) * d);
      P.push({ geo: g, color: ['#8c8f92', '#9c958b', '#7d8288', '#a09c94'][(i * 7) % 4], matrix: mt });
    }
    const rg = mergeColored(P);
    const p = rg.getAttribute('position');
    const nr = rg.getAttribute('normal');
    const c = rg.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const l = Math.hypot(x, z) || 1;
      const face = Math.max(0, -(nr.getX(i) * x + nr.getZ(i) * z) / l);
      const near = Math.min(1, Math.max(0, (R + 0.12 - l) / 0.28));
      const k = 1 - 0.8 * Math.min(1, near * 0.75 + face * 0.45) * (0.55 + 0.45 * Math.min(1, near * 1.6));
      c.setXYZ(i, c.getX(i) * k, c.getY(i) * k * 0.985, c.getZ(i) * k * 0.96);
    }
    this.swap(this.rocks, rg);
    // miolo: carvões e brasas
    const C: { geo: THREE.BufferGeometry; matrix: THREE.Matrix4; color: string }[] = [];
    const q = 22 + level * 4;
    for (let i = 0; i < q; i++) {
      const a = i * 2.4;
      const d = Math.sqrt((i + 0.5) / q) * R * 0.62;
      const s = 0.055 + r() * 0.05;
      C.push({ geo: new THREE.IcosahedronGeometry(s, 0), color: r() < 0.62 - (d / R) * 0.5 ? '#ffffff' : '#26211f', matrix: new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(r() * 3, r() * 3, 0)).setPosition(Math.cos(a) * d, 0.035 + (1 - d / R) * 0.06, Math.sin(a) * d) });
    }
    const cg = mergeColored(C);
    this.heat = new Float32Array(cg.getAttribute('position').count);
    const cc = cg.getAttribute('color') as THREE.BufferAttribute;
    const cp = cg.getAttribute('position');
    for (let i = 0; i < this.heat.length; i++) this.heat[i] = cc.getX(i) > 0.5 ? 0.45 + 0.55 * Math.abs(Math.sin(cp.getX(i) * 37 + cp.getY(i) * 51 + cp.getZ(i) * 43)) : 0.06;
    this.swap(this.coal, cg);
    this.lastK = -1;
    this.ground.scale.setScalar(R * 3.7);
  }
  private heat = new Float32Array(0);
  private lastK = -1;
  private swap(m: THREE.Mesh, g: THREE.BufferGeometry): void {
    m.geometry.dispose();
    m.geometry = g;
  }
  /** `k` 0 = apagada, 1 = forte */
  update(time: number, k: number): void {
    const b = k <= 0 ? 0 : (0.55 + 0.45 * Math.min(1, k)) * (0.88 + 0.12 * Math.sin(time * 2.3) * Math.sin(time * 5.1));
    const q = Math.round(b * 24);
    if (q === this.lastK) return;
    this.lastK = q;
    const c = this.coal.geometry.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < this.heat.length; i++) {
      const h = this.heat[i] * (q / 24);
      c.setXYZ(i, 0.02 + h * 1.25, 0.016 + h * h * 0.5, 0.014 + h * h * h * 0.12);
    }
    c.needsUpdate = true;
  }
  dispose(): void {
    for (const m of [this.wood, this.rocks, this.ground, this.coal]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.group.removeFromParent();
  }
}
