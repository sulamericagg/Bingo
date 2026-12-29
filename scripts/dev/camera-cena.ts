// Cena de teste da câmera comum: chão irregular com barranco, muro, corredor estreito, túnel, árvores, poste, casa e
// caminhão com carreta. Os números daqui viram sólidos da câmera, desenho (camera.ts) e conferência independente (camera-prova.mjs).
import { CamWorld, setBox, type OrbitSubject } from '../../src/3d/orbit/core';

const ss = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** ondas e, em x > 58, um barranco de 7 m (até ~60°) */
export const height = (x: number, z: number): number => Math.sin(x * 0.11) * Math.cos(z * 0.09) * 1.1 + Math.sin(x * 0.31 + z * 0.2) * 0.35 + ss(58, 65, x) * 7;

export type Shape =
  | { t: 'box'; x: number; y: number; z: number; hx: number; hy: number; hz: number; yaw: number; cor: number }
  | { t: 'cyl'; x: number; z: number; r: number; y0: number; y1: number; cor: number }
  | { t: 'ball'; x: number; y: number; z: number; r: number; cor: number };
export interface Spot {
  nome: string;
  x: number;
  z: number;
  /** onde a pessoa fica, em volta do obstáculo (m) */
  perto: [number, number][];
}
export const shapes: Shape[] = [];
export const spots: Spot[] = [];
const box = (x: number, z: number, hx: number, hy: number, hz: number, yaw: number, cor: number, y = height(x, z) + hy - 0.6) => shapes.push({ t: 'box', x, y, z, hx, hy, hz, yaw, cor });
const cyl = (x: number, z: number, r: number, h: number, cor: number) => shapes.push({ t: 'cyl', x, z, r, y0: height(x, z) - 0.5, y1: height(x, z) + h, cor });

box(-30, 0, 9, 2.8, 0.2, 0.3, 0xb8a58c);
spots.push({ nome: 'muro', x: -30, z: 0, perto: [[0, 0.75], [0, -0.75], [2, 2.5], [9.6, 0.5], [-9.7, 0]] });
box(-1.05, 30, 0.2, 2.2, 7, 0, 0x9c8f86);
box(1.05, 30, 0.2, 2.2, 7, 0, 0x9c8f86);
spots.push({ nome: 'corredor', x: 0, z: 30, perto: [[0, 0], [0.4, 3], [0, 6.6], [0, 8.5], [-0.35, -5]] });
box(28, 30, 0.2, 1.8, 6, 0, 0x7c8a94);
box(31, 30, 0.2, 1.8, 6, 0, 0x7c8a94);
box(29.5, 30, 1.9, 0.15, 6, 0, 0x5c6a74, height(29.5, 30) + 3);
spots.push({ nome: 'túnel', x: 29.5, z: 30, perto: [[0, 0], [0.9, 2], [0, 5.5], [0, 8]] });
const tree = (x: number, z: number, r: number, h: number, c: number) => {
  cyl(x, z, r, h, 0x6e4d30);
  shapes.push({ t: 'ball', x, y: height(x, z) + h + c * 0.6, z, r: c, cor: 0x3f8f4a });
};
tree(-24, -30, 0.28, 3.4, 2.1);
tree(-19.5, -28, 0.34, 4.2, 2.4);
tree(-22, -25.5, 0.75, 4.6, 2.6);
spots.push({ nome: 'árvores', x: -22, z: -28, perto: [[0, 0], [-1.3, -2], [1.4, 0.2], [0, 1.4], [3.8, 0.6]] });
cyl(0, -30, 0.07, 6, 0xd8d8dc);
cyl(3.2, -30, 0.09, 6, 0xd8d8dc);
spots.push({ nome: 'poste', x: 0, z: -30, perto: [[0.6, 0], [2.4, 0.4], [4.8, 0], [0, -4.6], [1.6, 0]] });
box(28, -28, 4, 2.6, 3, 0.5, 0xe0c090);
spots.push({ nome: 'casa', x: 28, z: -28, perto: [[-5.2, 0], [0, 4.4], [6.4, 0.5], [-4, -3.5]] });
spots.push({ nome: 'barranco', x: 57, z: 0, perto: [[0, 0], [2.5, 3], [5, 0], [8, -4], [9.5, 0]] });

/** conjunto de 17 m: cavalo e carreta que dobram na 5ª roda. x,z = eixo de trás do cavalo */
export class Truck {
  spine = new Float32Array(9);
  sub: OrbitSubject = { x: 0, y: 0, z: 0, yaw: 0, v: 0, ax: 0, ay: 0, spine: this.spine };
  parts: { x: number; y: number; z: number; yaw: number; pitch: number; hx: number; hy: number; hz: number }[] = [
    { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, hx: 1.25, hy: 1.75, hz: 2.9 },
    { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, hx: 1.3, hy: 1.6, hz: 6 },
  ];
  private vy = 0;
  constructor(private w: CamWorld | null) {
    w?.rig(2);
  }
  pose(x: number, z: number, yaw: number, art = 0, v = 0, ax = 0, ay = 0): void {
    const ty = yaw + art;
    const s = this.spine;
    const put = (i: number, k: number, a: number, ox: number, oz: number, up: number) => {
      s[i * 3] = ox + Math.sin(a) * k;
      s[i * 3 + 2] = oz + Math.cos(a) * k;
      s[i * 3 + 1] = height(s[i * 3], s[i * 3 + 2]) * 0.5 + height(x, z) * 0.5 + up;
    };
    put(0, 5.2, yaw, x, z, 2.6);
    put(1, 0.3, yaw, x, z, 2.6);
    put(2, -11.4, ty, s[3], s[5], 2.6);
    const [a, b] = this.parts;
    a.x = x + Math.sin(yaw) * 2.4;
    a.z = z + Math.cos(yaw) * 2.4;
    a.yaw = yaw;
    a.y = height(x, z) + 2.1;
    b.x = s[3] - Math.sin(ty) * 5.5;
    b.z = s[5] - Math.cos(ty) * 5.5;
    b.yaw = ty;
    b.y = height(b.x, b.z) + 2.4;
    b.pitch = 0;
    if (this.w) this.parts.forEach((p, i) => setBox(this.w!.own[i], p.x, p.y, p.z, p.hx, p.hy, p.hz, p.yaw, p.pitch));
    Object.assign(this.sub, { x: s[0], y: s[1], z: s[2], yaw, v, ax, ay });
    void this.vy;
  }
}

export function world(parked = true): CamWorld {
  const w = new CamWorld();
  w.ground = height;
  for (const s of shapes) {
    if (s.t === 'box') w.box(s.x, s.y, s.z, s.hx, s.hy, s.hz, s.yaw);
    else if (s.t === 'cyl') w.cyl(s.x, s.z, s.r, s.y0, s.y1);
    else w.leaf(s.x, s.y, s.z, s.r);
  }
  if (parked) for (const p of parkedTruck.parts) w.box(p.x, p.y, p.z, p.hx, p.hy, p.hz, p.yaw, p.pitch);
  return w;
}
/** o mesmo caminhão, estacionado: obstáculo de quem está a pé */
export const parkedTruck = new Truck(null);
parkedTruck.pose(0, 64, 1.2, 0.35);
spots.push({ nome: 'caminhão', x: 0, z: 64, perto: [[-3, 2.6], [2, -2.4], [6.8, 3], [-12.5, -1], [1.5, 3.2]] });

/** conferência independente: o ponto está dentro de alguma coisa? (contas próprias, não as da câmera) */
export function inside(x: number, y: number, z: number, parts?: Truck['parts']): string {
  if (y <= height(x, z)) return 'chão';
  const inBox = (b: { x: number; y: number; z: number; hx: number; hy: number; hz: number; yaw: number }) => {
    const dx = x - b.x;
    const dz = z - b.z;
    // frente = (sin, cos); lado = (cos, −sin)
    return Math.abs(dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw)) < b.hz && Math.abs(dx * Math.cos(b.yaw) - dz * Math.sin(b.yaw)) < b.hx && Math.abs(y - b.y) < b.hy;
  };
  for (const s of shapes) if (s.t === 'box' && inBox(s)) return 'caixa';
  if (parts) for (const p of parts) if (inBox(p)) return 'caminhão';
  // tronco, poste e copa não seguram a câmera: ficam pontilhados (véu)
  for (const s of shapes) {
    if (s.t === 'cyl' && y > s.y0 && y < s.y1 && (x - s.x) ** 2 + (z - s.z) ** 2 < s.r ** 2) return 'fino';
    if (s.t === 'ball' && (x - s.x) ** 2 + (y - s.y) ** 2 + (z - s.z) ** 2 < s.r ** 2) return 'fino';
  }
  return '';
}
