/* ============================================================
 *  CAMINHÃO BATIDO — o estrago aparece aos poucos com o dano: para-choque torto (25), farol quebrado, grade afundada,
 *  para-brisa trincado e fumaça (50), para-choque pendurado e o outro farol (75).
 *    const w = new Wreck(caminhao.body, cena, vidro);  w.set(dano);  w.step(dt, velocidade);  w.reset();
 * ============================================================ */
import * as THREE from 'three';
import { Dents } from './dent';

const _p = new THREE.Vector3();
const _d = new THREE.Vector3();
const cv = (w: number, h: number, f: (x: CanvasRenderingContext2D) => void): THREE.CanvasTexture => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  f(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
/** estrela de vidro trincado em (cx, cy): raios tortos e teias em volta */
function star(x: CanvasRenderingContext2D, cx: number, cy: number, R: number, seed: number): void {
  let s = seed;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const n = 15;
  const ray = Array.from({ length: n }, (_, i) => {
    const a = ((i + r() * 0.7) / n) * 6.283;
    const len = R * (0.45 + r() * 0.6);
    let b = a;
    return Array.from({ length: 8 }, (_, k) => {
      b += (r() - 0.5) * 0.16;
      const q = (len * (k + 1)) / 8;
      return [cx + Math.cos(b) * q, cy + Math.sin(b) * q];
    });
  });
  x.lineCap = 'round';
  for (const p of ray) {
    p.forEach(([a, b], k) => {
      const f = k ? p[k - 1] : [cx, cy];
      x.strokeStyle = `rgba(240,248,252,${0.95 - k * 0.08})`;
      x.lineWidth = 3 - k * 0.28;
      x.beginPath();
      x.moveTo(f[0], f[1]);
      x.lineTo(a, b);
      x.stroke();
    });
  }
  for (const k of [0, 1, 3]) {
    x.strokeStyle = `rgba(235,245,250,${0.75 - k * 0.12})`;
    x.lineWidth = 1.7;
    for (let i = 0; i < n; i++) {
      if (r() < 0.2) continue;
      const a = ray[i][k];
      const b = ray[(i + 1) % n][k];
      x.beginPath();
      x.moveTo(a[0], a[1]);
      x.lineTo(b[0], b[1]);
      x.stroke();
    }
  }
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, R * 0.22);
  g.addColorStop(0, 'rgba(245,250,252,.85)');
  g.addColorStop(1, 'rgba(245,250,252,0)');
  x.fillStyle = g;
  x.fillRect(cx - R, cy - R, R * 2, R * 2);
}
export interface WreckGlass {
  hw: number;
  y0: number;
  y1: number;
  z: (x: number, y: number) => number;
}
export class Wreck {
  readonly dents: Dents;
  /** farol inteiro de cada lado (+x, −x) */
  readonly lamp = [true, true];
  private stage = 0;
  private dmg = 0;
  private crack: THREE.Mesh[] = [];
  private dark: THREE.Mesh[] = [];
  private puff: { o: THREE.Sprite; t: number; vx: number; vz: number }[] = [];
  private wait = 0;
  constructor(
    private body: THREE.Object3D,
    cab: THREE.Object3D,
    scene: THREE.Object3D,
    glass: WreckGlass,
    skip: (o: THREE.Object3D) => boolean,
  ) {
    // vidro trincado: segue a curva do para-brisa
    for (const [i, x0, y0] of [[0, 0.62, 0.42], [1, 0.27, 0.6]] as const) {
      const g = new THREE.PlaneGeometry(1, 1, 16, 6);
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < p.count; k++) {
        const x = p.getX(k) * 2 * glass.hw;
        const y = glass.y0 + (p.getY(k) + 0.5) * (glass.y1 - glass.y0);
        p.setXYZ(k, x, y, glass.z(x, y) + 0.012 + i * 0.004);
      }
      g.computeVertexNormals();
      const map = cv(1024, 460, (x) => star(x, x0 * 1024, y0 * 460, i ? 330 : 420, 77 + i * 991));
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: 0xc4ced2 }));
      m.renderOrder = 6;
      m.visible = false;
      m.name = 'trinca';
      cab.add(m);
      this.crack.push(m);
    }
    // farol quebrado: fundo escuro com cacos
    const map = cv(256, 144, (x) => {
      x.fillStyle = '#0a0b0c';
      x.fillRect(0, 0, 256, 144);
      star(x, 110, 70, 150, 4242);
      x.fillStyle = '#0a0b0c';
      for (const [a, b, c] of [[60, 60, 34], [120, 84, 40], [190, 62, 30]]) {
        x.beginPath();
        for (let i = 0; i < 7; i++) x.lineTo(a + Math.cos(i * 0.9) * c * (0.6 + ((i * 37) % 10) / 20), b + Math.sin(i * 0.9) * c * (0.6 + ((i * 53) % 10) / 20));
        x.fill();
      }
    });
    for (const s of [1, -1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.25, 4, 3), new THREE.MeshLambertMaterial({ map, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
      m.position.set(s * 0.875, 0.88, 6.055 - 0.2 * (0.86 / 1.25) ** 3 + 0.075);
      m.rotation.y = s * 0.3;
      m.visible = false;
      cab.add(m);
      this.dark.push(m);
    }
    this.dents = new Dents(body, (o) => o.name === 'trinca' || skip(o));
    const soft = cv(64, 64, (x) => {
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,.9)');
      g.addColorStop(0.5, 'rgba(255,255,255,.42)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, 64, 64);
    });
    for (let i = 0; i < 12; i++) {
      const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false, color: 0x55585b, rotation: i * 1.7 }));
      o.visible = false;
      scene.add(o);
      this.puff.push({ o, t: 9, vx: 0, vz: 0 });
    }
  }
  /** pancada na frente do caminhão, em coordenadas dele */
  private punch(x: number, y: number, k: number, wide = 1): void {
    this.body.updateWorldMatrix(true, false);
    _p.set(x, y, 6.05).applyMatrix4(this.body.matrixWorld);
    _d.set(-x * 0.2, -0.08, -1).transformDirection(this.body.matrixWorld);
    this.dents.hit(_p, _d, k, wide);
  }
  set(dmg: number): void {
    this.dmg = dmg;
    const n = dmg >= 75 ? 3 : dmg >= 50 ? 2 : dmg >= 25 ? 1 : 0;
    while (this.stage < n) {
      this.stage++;
      const drop = [0.1, 0.05, 0.2][this.stage - 1];
      // para-choque: uma ponta cai e abre para a frente, com ondas
      this.dents.bend((p) => {
        if (p.z < 5.15 || p.y > 1.22 || p.y < 0.3) return false;
        const u = Math.max(0, Math.min(1, (1.25 - p.x) / 2.5));
        const top = 1 - Math.max(0, (p.y - 1.05) / 0.17);
        p.y -= drop * u * u * top;
        p.z += (drop * 0.75 * u + Math.sin(p.x * 5.1 + this.stage) * 0.03) * top;
        p.x -= drop * 0.2 * u;
        return true;
      });
      if (this.stage === 1) this.crash(1);
      if (this.stage === 2) {
        this.crack[0].visible = true;
        this.punch(0.15, 1.55, 0.7, 1.15);
        this.punch(-0.75, 1.35, 0.5);
      }
      if (this.stage === 3) {
        this.crash(0);
        this.crack[1].visible = true;
        this.punch(0.7, 1.75, 0.75);
        this.punch(-0.45, 1.15, 0.8, 1.2);
      }
    }
  }
  private crash(i: number): void {
    this.lamp[i] = false;
    this.dark[i].visible = true;
  }
  step(dt: number, v: number): void {
    this.wait -= dt;
    if (this.dmg > 50 && this.wait <= 0) {
      const q = this.puff.find((a) => a.t > 2.4);
      if (q) {
        this.wait = this.dmg > 75 ? 0.2 : 0.36;
        this.body.updateWorldMatrix(true, false);
        _p.set((Math.random() - 0.5) * 1.1, 2.0, 6.0).applyMatrix4(this.body.matrixWorld);
        _d.set(0, 0, 1).transformDirection(this.body.matrixWorld);
        q.o.position.copy(_p);
        q.vx = _d.x * v * 0.35 + 0.25;
        q.vz = _d.z * v * 0.35 + 0.15;
        q.t = 0;
        q.o.visible = true;
      }
    }
    for (const q of this.puff) {
      if (!q.o.visible) continue;
      q.t += dt;
      const k = q.t / 2.4;
      if (k >= 1) {
        q.o.visible = false;
        continue;
      }
      q.o.position.x += q.vx * dt;
      q.o.position.z += q.vz * dt;
      q.o.position.y += (1.5 - k * 0.6) * dt;
      q.o.scale.setScalar(0.5 + k * 2.1);
      q.o.material.opacity = Math.min(1, k * 6) * (1 - k) * (this.dmg > 75 ? 0.75 : 0.5);
    }
  }
  reset(): void {
    this.stage = this.dmg = 0;
    this.lamp[0] = this.lamp[1] = true;
    for (const m of [...this.crack, ...this.dark]) m.visible = false;
    for (const q of this.puff) q.o.visible = false;
    this.dents.reset();
  }
}
