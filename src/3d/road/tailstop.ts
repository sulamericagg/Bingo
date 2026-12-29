/* ============================================================
 *  FIM DE TRÁS — a viagem é só para a frente: uma obra com cavaletes e placas de PARE fecha a pista cerca de
 *  1 km atrás de quem dirige. Só anda para a frente e só se mexe longe da vista; quem segue viagem nunca a vê.
 *  É de cada jogador (não vai para a rede). Batida macia, sem estrago.
 *    const t = new TailStop(road, scene);  t.update(s, dt);  t.hold(rig)
 * ============================================================ */
import * as THREE from 'three';
import { solidMat, S } from '../model/mats';
import { geom, type Mb } from '../model/mb';
import type { Rig } from '../vehicle/rig';
import { retro } from './retro';
import { HALF, type Road } from './road';

/** distância que ela mantém, e a partir de quando pode ser desenhada (sempre bem menor) */
export const TAIL = 1000;
const SHOW = 560;
const O = [0, 0, 0, 0, 0];
const P = { s: 0, lat: 0 };

let face: THREE.MeshLambertMaterial | null = null;
/** faixa inclinada laranja e branca (esquerda) e placa de PARE (direita) */
function faceMat(): THREE.MeshLambertMaterial {
  if (face) return face;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = '#f3f0e8';
  x.fillRect(0, 0, 512, 512);
  x.fillStyle = '#e8590c';
  for (let i = -8; i < 12; i++) {
    x.beginPath();
    x.moveTo(i * 128, 512);
    x.lineTo(i * 128 + 64, 512);
    x.lineTo(i * 128 + 64 + 512, 0);
    x.lineTo(i * 128 + 512, 0);
    x.fill();
  }
  // malha do refletivo e marcas de uso
  x.globalAlpha = 0.07;
  x.strokeStyle = '#000';
  for (let i = 0; i < 512; i += 12) {
    x.beginPath();
    x.moveTo(i, 0);
    x.lineTo(i, 512);
    x.moveTo(0, i);
    x.lineTo(512, i);
    x.stroke();
  }
  x.globalAlpha = 1;
  x.save();
  x.translate(768, 256);
  const oct = (r: number, col: string) => {
    x.fillStyle = col;
    x.beginPath();
    for (let i = 0; i < 8; i++) x.lineTo(Math.cos(((i + 0.5) / 8) * Math.PI * 2) * r, Math.sin(((i + 0.5) / 8) * Math.PI * 2) * r);
    x.fill();
  };
  oct(256, '#f4f1ea');
  oct(240, '#c21f1a');
  x.fillStyle = '#f7f4ee';
  x.font = '800 142px system-ui, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('PARE', 0, 8);
  x.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = THREE.ClampToEdgeWrapping;
  return (face = retro(new THREE.MeshLambertMaterial({ map: t })));
}
/** cavalete: dois pés em A, travessa, sacos de areia e pisca */
function horse(b: Mb): void {
  for (const s of [1, -1]) {
    b.use(S.paintMatte, 0xd9dcdc);
    b.bar([s * 0.92, 0, 0.3], [s * 0.92, 1.12, 0.03], 0.022, 8).bar([s * 0.92, 0, -0.3], [s * 0.92, 1.12, -0.03], 0.022, 8);
    b.bar([s * 0.92, 0.2, 0.25], [s * 0.92, 0.2, -0.25], 0.014, 6);
    b.use(S.rubber, 0x1b1c1e).box(0.08, 0.02, 0.1, s * 0.92, 0.01, 0.3, 0.008).box(0.08, 0.02, 0.1, s * 0.92, 0.01, -0.3, 0.008);
    // saco de areia largado em cima da travessa de baixo
    b.use(S.leather, 0xa58d5e).surf((u, v) => {
      const a = u * Math.PI * 2;
      const e = Math.sin(v * Math.PI) ** 0.45;
      return [s * 0.92 + (v - 0.5) * 0.2, 0.24 + Math.sin(a) * 0.075 * e - Math.abs(Math.cos(a)) * 0.05, Math.cos(a) * 0.23 * e];
    }, 18, 8, { crease: 70 });
  }
  b.use(S.paintMatte, 0xc9cccc).box(2.1, 0.03, 0.035, 0, 1.13, 0, 0.006);
  b.use(S.plastic, 0x2a2c2f).box(0.12, 0.09, 0.09, -0.78, 1.19, 0, 0.02);
  b.use([0.25, 0, 0.12, 0], 0xffa51e, 0.5).lathe([[0.075, -0.03], [0.08, 0], [0.075, 0.03], [0, 0.036]], 'z', -0.78, 1.32, 0, 20);
}
function cone(b: Mb): void {
  b.use(S.rubber, 0x1b1c1e).box(0.36, 0.035, 0.36, 0, 0.018, 0, 0.02);
  b.use([0.55, 0, 0.12, 0.1], 0xe8590c).lathe([[0.135, 0.035], [0.092, 0.27]], 'y', 0, 0, 0, 24);
  b.use([0.4, 0, 0.12, 0.1], 0xf4f1ea).lathe([[0.0925, 0.27], [0.066, 0.42]], 'y', 0, 0, 0, 24);
  b.use([0.55, 0, 0.12, 0.1], 0xe8590c).lathe([[0.066, 0.42], [0.032, 0.7], [0.022, 0.72], [0, 0.72]], 'y', 0, 0, 0, 24);
}
/** retângulo com a imagem: [x0,y0,x1,y1] no plano z, u0..u1 da folha; `cut` = octógono */
function board(pos: number[], nor: number[], uv: number[], x: number, y: number, z: number, w: number, h: number, u0: number, u1: number, v0: number, v1: number, cut = false): void {
  const N = cut ? 8 : 4;
  const p: [number, number][] = [];
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * Math.PI * 2;
    const k = cut ? 0.5 / Math.cos(Math.PI / 8) / 1.0 : Math.SQRT1_2;
    p.push([Math.cos(a) * k, Math.sin(a) * k]);
  }
  for (const f of [1, -1])
    for (let i = 1; i < N - 1; i++)
      for (const q of f > 0 ? [0, i, i + 1] : [0, i + 1, i]) {
        const [a, b] = p[q];
        pos.push(x + a * w, y + b * h, z + f * 0.019);
        nor.push(0, 0, f);
        uv.push(u0 + (u1 - u0) * (f > 0 ? a + 0.5 : 0.5 - a), v0 + (v1 - v0) * (b + 0.5));
      }
}

export class TailStop {
  readonly root = new THREE.Group();
  /** onde está fechada (só cresce) */
  s: number;
  private items: { g: THREE.Group; tilt: number; vel: number }[] = [];
  private at = -1e9;
  private rear = 0;
  /** encostou agora: 0..1 */
  touch = 0;
  constructor(
    private road: Road,
    scene: THREE.Object3D,
    /** começo da estrada: antes dele quem fecha é o lugar de partida */
    start = 0,
  ) {
    this.s = start;
    const steel = geom((b) => {
      horse(b);
    }, 0);
    const sign = geom((b) => {
      b.use([0.45, 0.7, 0.14, 0.1], 0xa9aeb0).cyl(0.034, 2.5, 'y', 0, 1.25, -0.045, 14, 0.004);
      b.use(S.paintMatte, 0x9ba0a2).box(0.5, 0.045, 0.045, 0, 1.98, -0.02, 0.006).box(0.9, 0.05, 0.09, 0, 0.03, -0.045, 0.01).box(0.09, 0.05, 0.9, 0, 0.03, -0.045, 0.01);
      b.use(S.leather, 0xa58d5e).lathe([[0.2, 0.05], [0.24, 0.1], [0.19, 0.19], [0.05, 0.2]], 'y', 0, 0, -0.045, 18);
      b.use([0.4, 0.6, 0.1, 0], 0x8d9295).lathe([[0.465, -0.017], [0.47, 0], [0.465, 0.017], [0, 0.0171]], 'z', 0, 1.98, 0, 8);
    }, 0);
    const cg = geom(cone, 0);
    const mk = (parts: [THREE.BufferGeometry, THREE.Material][], s: number, lat: number, turn = 0) => {
      const g = new THREE.Group();
      for (const [q, m] of parts) g.add(new THREE.Mesh(q, m));
      g.userData = { s, lat, turn };
      this.root.add(g);
      this.items.push({ g, tilt: 0, vel: 0 });
    };
    const flat = (fn: (p: number[], n: number[], u: number[]) => void) => {
      const p: number[] = [];
      const n: number[] = [];
      const u: number[] = [];
      fn(p, n, u);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      return g;
    };
    const bars = flat((p, n, u) => {
      board(p, n, u, 0, 0.94, 0.0, 2.1, 0.24, 0, 0.5, 0.1, 0.214);
      board(p, n, u, 0, 0.56, 0.0, 2.1, 0.2, 0, 0.5, 0.5, 0.596);
    });
    const stop = flat((p, n, u) => board(p, n, u, 0, 1.98, 0, 0.92, 0.92, 0.5, 1, 0, 1, true));
    const W = HALF + 1.6;
    for (let i = 0; i < 6; i++) mk([[steel, solidMat()], [bars, faceMat()]], (i % 2) * 0.5, -W + 1.15 + i * 2.36, (i % 3) * 0.04 - 0.04);
    for (const lat of [-3.4, 3.4]) mk([[sign, solidMat()], [stop, faceMat()]], 1.7, lat, lat * 0.02);
    for (let i = 0; i < 7; i++) mk([[cg, solidMat()]], 4.6 + Math.abs(i - 3) * 1.1, (i - 3) * 1.9, i);
    this.root.visible = false;
    scene.add(this.root);
  }
  /** s = onde está o jogador. Anda só para a frente e só longe da vista */
  update(s: number, dt: number): void {
    if (s - TAIL > this.s) this.s = s - TAIL;
    const near = s - this.s < SHOW;
    this.root.visible = near;
    this.touch = Math.max(0, this.touch - dt * 2);
    if (!near) return;
    if (this.at !== this.s) {
      this.at = this.s;
      for (const { g } of this.items) {
        const q = g.userData as { s: number; lat: number; turn: number };
        this.road.sample(this.s + q.s, O);
        g.position.set(O[0] + Math.cos(O[3]) * q.lat, this.road.ground(this.s + q.s, q.lat, O[1]), O[2] - Math.sin(O[3]) * q.lat);
        g.rotation.set(0, O[3] + q.turn, 0, 'YXZ');
      }
    }
    // encostado: a fila cede e volta, como mola
    for (const it of this.items) {
      const want = -this.touch * 0.16;
      it.vel += ((want - it.tilt) * 60 - it.vel * 5) * dt;
      it.tilt += it.vel * dt;
      it.g.rotation.x = it.tilt;
    }
  }
  /** a origem do desenho andou: assenta de novo no próximo quadro (ver RoadWorld.shift) */
  shift(_dx: number, _dz: number): void {
    this.at = -1e9;
  }
  /** segura quem volta: freia macio nos últimos metros e para, sem estrago */
  hold(rig: Rig, dt: number): void {
    if (rig.v >= 0 && rig.s - this.s > 60) return;
    let m = 1e9;
    for (let i = -1; i < rig.tl.length; i++) {
      const u = i < 0 ? rig.tr : rig.tl[i];
      const back = i < 0 ? 2 : 3.4;
      const front = i < 0 ? 6 : 0;
      this.road.project(u.x - Math.sin(u.yaw) * back, u.z - Math.cos(u.yaw) * back, rig.s, P);
      m = Math.min(m, P.s);
      if (front) {
        this.road.project(u.x + Math.sin(u.yaw) * front, u.z + Math.cos(u.yaw) * front, rig.s, P);
        m = Math.min(m, P.s);
      }
    }
    const gap = m - this.s - 6.2;
    // para que lado da pista a frente aponta: andar rumo à barreira é s diminuindo
    const vs = rig.v * Math.cos(rig.relYaw());
    if (gap > 5 || vs >= 0) {
      this.rear = 0;
      return;
    }
    const lim = Math.max(0, gap) * 0.9;
    if (-vs > lim) {
      rig.v *= Math.max(0, 1 - dt * (gap < 0.3 ? 14 : 5));
      if (gap <= 0.05) rig.v = 0;
    }
    if (gap < 0.6 && !this.rear) {
      this.rear = 1;
      this.touch = Math.min(1, 0.35 + -vs * 0.5);
    }
  }
}
