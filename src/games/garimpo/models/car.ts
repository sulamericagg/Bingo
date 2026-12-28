/* ============================================================
 *  GARIMPO — carro do trânsito: sedã compacto (frente em +z, origem no chão, 4,2 m).
 *  Lataria em arco (capô, para-choques), laterais com caixa de roda, vidros com moldura,
 *  faróis e lanternas acesos, calotas. Três níveis de detalhe.
 * ============================================================ */
import * as THREE from 'three';
import { hull } from '../../../3d/model/hull';
import { S } from '../../../3d/model/mats';
import { type Mb, part, type P2, type P3, rpoly } from '../../../3d/model/mb';
import { K, lamp, mirror, seam, tailLamp, wheelMesh } from '../../../3d/model/parts';

const ZF = 1.3;
const ZR = -1.28;
const R = 0.325;
/** recuo da ponta conforme se afasta do meio (frente e traseira em arco) */
const bow = (x: number) => 0.2 * (Math.abs(x) / 0.86) ** 2.6;

/** peça atravessada: o mesmo perfil [z, y] repetido na largura, com a ponta em arco */
function across(b: Mb, prof: P2[], hw: number, tip: 1 | -1, from: number): void {
  const n = b.lo ? 4 : 12;
  const sec: P3[][] = [];
  for (let i = 0; i <= n; i++) {
    const x = (i / n - 0.5) * 2 * hw;
    sec.push(prof.map(([z, y]) => [x, y, z - tip * bow(x) * Math.max(0, Math.min(1, (z * tip - from) / 0.35))] as P3));
  }
  b.loft(sec, 34);
}
function arch(z: number, r: number, y: number): P2[] {
  const p: P2[] = [[z - r, y]];
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI - (i / 10) * Math.PI;
    p.push([z + Math.cos(a) * r, R + Math.sin(a) * r]);
  }
  p.push([z + r, y]);
  return p;
}
const WIN: P2[][] = [rpoly([[-0.02, 0.91], [0.68, 0.91], [0.16, 1.255], [-0.02, 1.27]], 0.03, 3), rpoly([[-1.1, 0.93], [-0.14, 0.91], [-0.14, 1.27], [-0.68, 1.27]], 0.04, 3)];
function shell(b: Mb, color: number): void {
  b.mud = { y0: 0.2, y1: 0.75, k: 0.45 };
  b.use(S.paint, color);
  // laterais com caixas de roda
  const taper = (v: THREE.Vector3) => {
    const t = Math.max(0, Math.abs(v.z) - 1.45) / 0.65;
    v.x *= (1 - 0.13 * t * t) * (1 - 0.05 * Math.max(0, v.y - 0.62)) * (1 - 0.03 * Math.max(0, 0.45 - v.y));
  };
  b.warp = taper;
  const side: P2[] = [[-1.86, 0.34], [-1.72, 0.27], ...arch(ZR, 0.385, 0.25), ...arch(ZF, 0.385, 0.25), [1.72, 0.27], [1.84, 0.34], [1.84, 0.62], [1.76, 0.74], [0.9, 0.86], [-1.6, 0.9], [-1.84, 0.88]];
  for (const s of [1, -1]) b.plate(side, 0.13, s * 0.795, 0, 0, 0.045);
  b.warp = null;
  // capô, tampa do porta-malas
  across(b, rpoly([[0.55, 0.6], [2.04, 0.6], [2.03, 0.7, 0.05], [1.9, 0.77, 0.12], [0.55, 0.92]], 0.03, b.lo ? 2 : 5), 0.79, 1, 1.5);
  across(b, rpoly([[-1.2, 0.6], [-1.2, 0.93], [-1.98, 0.93, 0.09], [-2.08, 0.8, 0.08], [-2.04, 0.6]], 0.03, b.lo ? 2 : 5), 0.79, -1, 1.6);
  // para-choques
  across(b, rpoly([[1.66, 0.27], [2.0, 0.27, 0.05], [2.13, 0.36, 0.07], [2.12, 0.55, 0.05], [2.04, 0.63], [1.66, 0.63]], 0.03, b.lo ? 2 : 4), 0.83, 1, 1.6);
  across(b, rpoly([[-1.66, 0.3], [-1.66, 0.64], [-2.05, 0.64], [-2.14, 0.58, 0.05], [-2.14, 0.38, 0.07], [-2.02, 0.3, 0.05]], 0.03, b.lo ? 2 : 4), 0.83, -1, 1.6);
  // assoalho escuro
  b.mud = null;
  b.use(S.plastic, 0x141517).box(1.28, 0.36, 3.5, 0, 0.42, 0, 0.02);
  // grade, tomada de ar, faróis, placa
  b.use(S.plastic, 0x101214).box(0.8, 0.1, 0.06, 0, 0.665, 2.02, 0.02).box(0.9, 0.13, 0.06, 0, 0.4, 2.105, 0.03);
  b.use(S.chrome, K.chrome).box(0.82, 0.018, 0.02, 0, 0.72, 2.045, 0.006);
  b.both(() => {
    lamp(b, 0.6, 0.675, 1.95, 0.062, { sq: 1.75, ry: 0.3 });
    b.light(K.amber, 0.35).box(0.05, 0.06, 0.05, 0.77, 0.675, 1.86, 0.01, 0, 0.9);
    tailLamp(b, 0.58, 0.77, -1.985, 0.28, 0.13, K.red);
    b.fine(() => {
      seam(b, 0.862, 1, [[0.86, 0.3], [0.84, 0.84], [-0.06, 0.86], [-0.06, 0.3]]);
      seam(b, 0.862, 1, [[-0.08, 0.3], [-0.08, 0.86], [-0.92, 0.86], [-0.84, 0.62]]);
      b.use(S.chrome, K.chrome).box(0.02, 0.025, 0.14, 0.866, 0.77, 0.08, 0.008).box(0.02, 0.025, 0.14, 0.866, 0.78, -0.72, 0.008);
    });
    b.use(S.plastic, 0x17191b).box(0.02, 0.05, 1.8, 0.868, 0.5, 0.0, 0.008);
    mirror(b, [0.76, 0.93, 0.72], [0.13, 0.04, 0.0], 0.15, 0.1);
  });
  b.use(S.plastic, 0xe9ecee).box(0.4, 0.12, 0.012, 0, 0.5, 2.135, 0.004).box(0.4, 0.12, 0.012, 0, 0.72, -2.085, 0.004);
  // cabine
  hull(b, {
    sil: rpoly([[-1.52, 0.86, 0.02], [1.0, 0.84, 0.02], [0.22, 1.36, 0.22], [-0.8, 1.38, 0.24], [-1.5, 0.94, 0.05]], 0.1, b.lo ? 3 : 7),
    hw: 0.7,
    r: 0.09,
    t: 0.04,
    color,
    inner: 0x5a564f,
    cz: -0.25,
    left: WIN,
    right: WIN,
    open: [
      { by: 'y', a: 0.9, b: 1.3, side: 'f', hx: 0.6 },
      { by: 'y', a: 0.98, b: 1.31, side: 'b', hx: 0.56 },
    ],
    glass: 0x5f7f8c,
    glassA: 0.42,
  });
  b.fine(() => {
    // bancos e volante aparecem pelo vidro
    b.use(S.plastic, 0x2b2d31);
    for (const s of [1, -1]) b.box(0.44, 0.5, 0.12, s * 0.33, 0.98, -0.32, 0.05, -0.15).box(0.24, 0.14, 0.09, s * 0.33, 1.2, -0.36, 0.04);
    b.box(1.2, 0.42, 0.14, 0, 0.94, -1.0, 0.05, -0.2);
    b.tube(Array.from({ length: 13 }, (_, i) => [0.33 + Math.cos(i * 0.5236) * 0.17, 0.98 + Math.sin(i * 0.5236) * 0.15, 0.34 - Math.sin(i * 0.5236) * 0.07] as P3), 0.014, 6, 2, false);
    b.use(S.chrome, 0x9ba0a4).cyl(0.03, 0.14, 'z', 0.5, 0.29, -2.1, 12, 0.006);
  });
}
export function buildCar(color: number): THREE.Group {
  const g = part((b) => shell(b, color), 26);
  for (const x of [0.77, -0.77])
    for (const z of [ZF, ZR]) {
      const w = wheelMesh(R, 0.2, 0xb4b9bd, 'car', 22);
      w.position.set(x, R, z);
      if (x < 0) w.rotation.y = Math.PI;
      w.name = 'wheel';
      g.add(w);
    }
  return g;
}
