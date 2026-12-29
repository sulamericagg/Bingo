/* OURO TRUCK — o que o clima desenha: a luz do farol que bate na névoa e volta (alto = parede branca, baixo e
 * milha = tapete rente ao chão), o raio ao longe e a água que a roda dos outros levanta. */
import * as THREE from 'three';
import type { Emitter, GpuParticles } from '../../3d/gfx/particles';
import type { One } from '../../3d/road/traffic';

let mancha: THREE.DataTexture | null = null;
function macia(): THREE.DataTexture {
  if (mancha) return mancha;
  const n = 64;
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const r = Math.min(1, Math.hypot((x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5) * 2);
      const i = (y * n + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = 255 * (1 - r * r) ** 2;
      d[i + 3] = 255;
    }
  mancha = new THREE.DataTexture(d, n, n);
  mancha.magFilter = mancha.minFilter = THREE.LinearFilter;
  mancha.needsUpdate = true;
  return mancha;
}
/** distância, largura e altura de cada folha de luz na frente do caminhão */
const FOLHAS: [number, number, number][] = [[7, 15, 7.5], [15, 28, 13], [28, 46, 21]];
export class Veu {
  readonly g = new THREE.Group();
  private f: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[];
  private raio: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private raioT = 9;
  private agua: Emitter[] = [];
  constructor(private cena: THREE.Object3D, private fx: GpuParticles | null) {
    this.f = FOLHAS.map(() => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: macia(), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      m.renderOrder = 4;
      this.g.add(m);
      return m;
    });
    this.raio = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xcfdcff, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.raio.visible = false;
    this.raio.frustumCulled = false;
    cena.add(this.g, this.raio);
  }
  /** x, y, z = para-choque; yaw = rumo; n = névoa 0..1; as três luzes já com a força da noite */
  luz(x: number, y: number, z: number, yaw: number, n: number, baixa: number, alta: number, milha: number): void {
    const k = Math.min(1, n * 1.25);
    this.g.visible = k > 0.02 && baixa + alta + milha > 0.02;
    if (!this.g.visible) return;
    this.g.position.set(x, y, z);
    this.g.rotation.y = yaw;
    this.f.forEach((m, i) => {
      const [d, w, h] = FOLHAS[i];
      // a alta enche a altura do olho; a baixa e a de milha ficam deitadas no chão
      const s = baixa + alta + milha;
      const up = alta / s;
      m.position.set(0, 0.35 + up * 1.9 + i * 0.12 * up, d);
      m.scale.set(w * (1 + 0.35 * (milha / s)), h * (0.3 + 0.7 * up), 1);
      m.material.color.setRGB(1, 0.955, 0.86).multiplyScalar(k * (alta * 0.36 + baixa * 0.055 + milha * 0.05));
    });
  }
  /** risca o céu ao longe; a = rumo no mundo, d = distância de verdade (o desenho fica no horizonte) */
  cai(cam: THREE.Vector3, a: number, d: number): void {
    const p: number[] = [];
    const longe = Math.min(620, 300 + d * 0.12);
    const w = 1.5 * (longe / 400);
    let sem = Math.floor(d * 7919) % 2147483647 || 1;
    const R = () => (sem = (sem * 48271) % 2147483647) / 2147483647 - 0.5;
    const ramo = (x: number, y: number, y1: number, g: number, tomba: number) => {
      while (y > y1) {
        const nx = x + (R() + tomba) * 26;
        const ny = y - 14 - (R() + 0.5) * 14;
        p.push(x - g, y, 0, x + g, y, 0, nx + g, ny, 0, x - g, y, 0, nx + g, ny, 0, nx - g, ny, 0);
        if (g > w * 0.6 && R() > 0.28) ramo(nx, ny, ny - 60, g * 0.4, R() > 0 ? 0.6 : -0.6);
        x = nx;
        y = ny;
      }
    };
    ramo(0, 250, -20, w, 0);
    this.raio.geometry.dispose();
    this.raio.geometry = new THREE.BufferGeometry();
    this.raio.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    this.raio.position.set(cam.x + Math.sin(a) * longe, cam.y, cam.z + Math.cos(a) * longe);
    this.raio.rotation.y = a + Math.PI;
    this.raioT = 0;
  }
  /** acende depressa e apaga devagar, uma vez só */
  passa(dt: number): void {
    this.raioT += dt;
    const k = Math.min(1, this.raioT / 0.06) * Math.max(0, 1 - this.raioT / 0.55) ** 1.5;
    this.raio.visible = k > 0.01;
    this.raio.material.opacity = k * 0.9;
  }
  /** água das rodas: os três mais perto, e a deste caminhão quando passa na lâmina */
  roda(carros: readonly One[], s: number, molhado: number, eu: { x: number; y: number; z: number; v: number; yaw: number; mm: number }): void {
    if (!this.fx || (molhado < 0.12 && !this.agua.length)) return;
    while (this.agua.length < 4) this.agua.push(this.fx.emitter('steam', { rate: 0, size: 2.1, life: 0.8, radius: 0.9, color: 0xc6ced4 }));
    const l = molhado < 0.12 ? [] : carros.filter((c) => c.v > 9 && c.s > s - 25 && c.s < s + 130 && c.car.root.visible).sort((a, b) => Math.abs(a.s - s) - Math.abs(b.s - s)).slice(0, 3);
    for (let i = 0; i < 3; i++) {
      const c = l[i];
      const e = this.agua[i];
      e.on = !!c;
      if (!c) continue;
      const q = c.car.root;
      const t = c.len / 2 - 0.4;
      e.pos.set(q.position.x - Math.sin(q.rotation.y) * t, q.position.y + 0.7, q.position.z - Math.cos(q.rotation.y) * t);
      e.rate = (c.car.pesado ? 34 : 16) * molhado * Math.min(1, c.v / 22);
    }
    const e = this.agua[3];
    e.on = eu.mm > 2.4 && eu.v > 9;
    e.pos.set(eu.x + Math.sin(eu.yaw) * 4, eu.y + 0.4, eu.z + Math.cos(eu.yaw) * 4);
    e.rate = Math.min(60, eu.mm * 9);
  }
  dispose(): void {
    for (const e of this.agua) e.remove();
    for (const m of [...this.f, this.raio]) (m.geometry.dispose(), m.material.dispose());
    this.cena.remove(this.g, this.raio);
  }
}
