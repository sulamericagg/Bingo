/* ============================================================
 *  GARIMPO — BEIRA DE ESTRADA: carro de passeio, posto com cobertura, casas e lojas de alvenaria
 *  com telha, galpão e refinaria; e o trânsito (mão contrária e a mesma mão, com distância segura).
 *  Tudo pelo kit das máquinas (src/3d/model): material PBR, sujeira na barra e malha de longe.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../../core/quality';
import { archTrim, keys, side, well, type SideOpts } from '../../../3d/model/auto';
import { hull } from '../../../3d/model/hull';
import { clamp, mix, Mb, part, rpoly, type P2, type P3 } from '../../../3d/model/mb';
import { S } from '../../../3d/model/mats';
import { K, lamp, seat, tailLamp, wheelMesh } from '../../../3d/model/parts';
import { buildPickup, PICK } from '../models/pickup';
import { buildBoxTruck, buildTankTruck } from '../models/trailers';
import type { Road } from './road';

/* ------------------------------ carro de passeio ------------------------------ */
const ARF: [number, number, number] = [1.27, 0.31, 0.375];
const ARR: [number, number, number] = [-1.25, 0.31, 0.375];
const ZF = 1.94;
const ZR = -1.86;
const SILL = 0.2;
const hi = (z: number) => keys([[ZR, 0.9], [-1.3, 0.94], [0, 0.92], [0.85, 0.88], [1.5, 0.78], [ZF, 0.62]], z)[1];
const X = (z: number) => keys([[ZR, 0.72], [-1.5, 0.81], [-0.6, 0.845], [0.6, 0.85], [1.3, 0.825], [1.75, 0.75], [ZF, 0.66]], z)[1];
const RS = 0.09;
const xAt = (z: number, y: number): number => {
  const h = hi(z);
  let x = X(z);
  x -= 0.07 * clamp((0.42 - y) / 0.24, 0, 1) ** 2;
  const c = h - 0.17;
  if (y > c) x -= 0.02 + (y - c) * 0.1;
  else x -= 0.02 * clamp((y - (c - 0.035)) / 0.035, 0, 1);
  const t = clamp((y - (h - RS)) / RS, 0, 1);
  return x - RS * (1 - Math.sqrt(1 - t * t * 0.998));
};
const BODY: SideOpts = { z0: ZR, z1: ZF, lo: () => SILL, hi, x: xAt, arches: [ARF, ARR], nz: 30, ny: 12 };
const nose = (x: number) => ZF + 0.16 * (1 - Math.pow(Math.min(1, Math.abs(x) / 0.66), 2.6));
const tail = (x: number) => ZR - 0.1 * (1 - Math.pow(Math.min(1, Math.abs(x) / 0.72), 3));

export function buildHatch(color: number): THREE.Group {
  return part((b) => {
    b.mud = { y0: 0.16, y1: 0.55, k: 0.5 };
    b.use(S.paint, color);
    b.both(() => side(b, BODY));
    const nv = b.lo ? 8 : 20;
    // capô
    b.surf(
      (u, v) => {
        const s = v * 2 - 1;
        const z0 = 0.86;
        const zz = mix(z0, ZF, u);
        const w = xAt(zz, hi(zz)) - 0.001;
        return [s * w, hi(zz) + 0.05 * (1 - s * s) * (1 - u * 0.5) + 0.014 * (1 - clamp((Math.abs(s) - 0.5) / 0.12, 0, 1)) * (1 - u), mix(z0, nose(s * 0.66), u)];
      },
      b.lo ? 5 : 14,
      nv,
      { crease: 32 },
    );
    // frente e traseira em arco
    const wall = (y0: number, y1: number, f: (x: number) => number, dz: number, w: number, n: number, back: boolean, bulge = 0.02) =>
      b.surf(
        (u, v) => {
          const y = mix(y1, y0, u);
          const zz = back ? ZR : ZF;
          const hw = w || xAt(zz, Math.min(y, hi(zz)));
          const x = (v * 2 - 1) * hw * (back ? -1 : 1);
          const q = f(w ? x : (x / hw) * (back ? 0.72 : 0.66));
          return [x, y, q + (dz + bulge * Math.sin(u * Math.PI)) * (back ? -1 : 1)];
        },
        n,
        nv,
        { crease: 40 },
      );
    wall(SILL, 0.63, nose, 0, 0, b.lo ? 3 : 8, false, 0.03);
    wall(SILL, 0.91, tail, 0, 0, b.lo ? 3 : 8, true, 0.03);
    // grade, entrada de ar, para-choque preto embaixo
    b.use(S.plastic, 0x121416);
    wall(0.23, 0.36, nose, 0.035, 0.5, 2, false, 0);
    wall(0.49, 0.565, nose, 0.026, 0.36, 2, false, 0);
    wall(0.21, 0.34, tail, 0.035, 0.6, 2, true, 0);
    b.fine(() => {
      b.use(S.chrome, K.chrome).tube(Array.from({ length: 7 }, (_, i) => [-0.36 + i * 0.12, 0.528, nose(-0.36 + i * 0.12) + 0.034] as P3), 0.007, 5, 2);
      b.lathe([[0, 0], [0.036, 0], [0.036, 0.012], [0.026, 0.016], [0, 0.016]], 'z', 0, 0.53, nose(0) + 0.03, 14);
    });
    b.decal('plate', 0.4, 0.13, 0, 0.42, nose(0) + 0.045);
    b.decal('plate', 0.4, 0.13, 0, 0.52, tail(0) - 0.036, Math.PI);
    b.both(() => {
      // farol amendoado, lanterna em pé, farol de neblina
      lamp(b, 0.53, 0.545, nose(0.53) + 0.014, 0.058, { sq: 1.9, ry: 0.42 });
      b.light(K.amber, 0.3).box(0.07, 0.05, 0.03, 0.665, 0.55, ZF - 0.05, 0.012, 0, 1.0);
      tailLamp(b, 0.64, 0.74, ZR - 0.02, 0.13, 0.2);
      b.fine(() => lamp(b, 0.46, 0.3, nose(0.46) + 0.04, 0.035));
      // caixas de roda
      for (const a of [ARF, ARR]) {
        well(b, X(a[0]) - 0.012, 0.46, a, SILL);
        b.mud = null;
        archTrim(b, X(a[0]) - 0.02, [a[0], a[1], a[2] - 0.004], SILL, 0.03, 0.028, [0.6, 0, 0, 0.12], 0x24262a);
        b.mud = { y0: 0.16, y1: 0.55, k: 0.5 };
      }
      b.use(S.plastic, 0x17191b).box(0.05, 0.05, 1.7, 0.78, SILL, 0, 0.015);
    });
    b.use(S.rubber, 0x141516).box(1.5, 0.04, 3.5, 0, SILL + 0.02, 0, 0);
    // cabine com vidro de verdade
    b.warp = (v) => {
      const k = Math.min(1, Math.abs(v.x) / 0.76);
      if (v.z > 0) v.z -= 0.12 * k ** 2.6 * clamp(v.z / 0.3, 0, 1);
      if (v.z < -1) v.z += 0.09 * k ** 3;
      if (v.y > 1.2) v.y -= 0.045 * k * k * clamp((v.y - 1.2) / 0.15, 0, 1);
      if (v.y > 0.92) v.x *= 1 - 0.3 * (v.y - 0.92);
    };
    const wf: P2[] = rpoly([[-0.3, 0.965, 0.03], [0.8, 0.965, 0.03], [0.17, 1.36, 0.07], [-0.3, 1.385, 0.03]], 0.05, 4);
    const wr: P2[] = rpoly([[-1.42, 0.985, 0.06], [-0.38, 0.965, 0.03], [-0.38, 1.385, 0.03], [-1.08, 1.36, 0.08]], 0.05, 4);
    hull(b, {
      sil: rpoly([[-1.8, 0.84, 0.02], [1.0, 0.84, 0.02], [0.97, 0.9, 0.04], [0.2, 1.42, 0.16], [-1.05, 1.455, 0.2], [-1.72, 1.03, 0.1]], 0.1, b.lo ? 3 : 7),
      hw: 0.79,
      r: 0.07,
      t: 0.035,
      color,
      inner: 0x3a3c40,
      cz: -0.4,
      left: [wf, wr],
      right: [wf, wr],
      glass: 0x55666c,
      glassA: 0.46,
      open: [
        { by: 'y', a: 0.93, b: 1.36, side: 'f', hx: 0.7 },
        { by: 'y', a: 1.04, b: 1.37, side: 'b', hx: 0.58 },
        { by: 'z', a: -1.6, b: 0.9, side: 'd', hx: 0.7, bare: true },
      ],
    });
    b.warp = null;
    b.use(S.paint, color);
    b.both(() => b.box(0.09, 0.03, 2.5, 0.765, 0.905, -0.35, 0.01));
    // bancos, volante, gente dirigindo de longe some no vidro fumê
    b.fine(() => {
      b.use(S.plastic, 0x1c1e21).box(1.4, 0.2, 0.34, 0, 0.84, 0.72, 0.05);
      seat(b, 0.36, 0.42, -0.12, { color: 0x2c2f35, w: 0.46, base: 0.2 });
      seat(b, -0.36, 0.42, -0.12, { color: 0x2c2f35, w: 0.46, base: 0.2 });
      b.use(S.plastic, 0x2c2f35).box(1.2, 0.5, 0.14, 0, 0.85, -1.05, 0.05);
    });
    b.both(() => {
      // retrovisor, maçaneta, emendas das portas
      b.use(S.paint, color).box(0.17, 0.11, 0.09, 0.93, 0.99, 0.62, 0.035);
      b.use([0.05, 1, 0, 0], 0xbfd4e2).box(0.13, 0.08, 0.006, 0.93, 0.99, 0.572, 0);
      b.fine(() => {
        b.use(S.rubber, 0x101112);
        const line = (p: P2[]) => b.tube(p.map(([z, y]) => [xAt(z, y) + 0.0005, y, z] as P3), 0.005, 5, 3, false);
        line([[-0.34, 0.9], [-0.34, 0.6], [-0.33, 0.3]]);
        line([[0.8, 0.88], [0.82, 0.6], [0.72, 0.3], [-0.33, 0.28], [-0.8, 0.29]]);
        line([[-1.32, 0.92], [-1.2, 0.72], [-0.92, 0.66]]);
        b.use(S.chrome, K.chrome);
        for (const z of [-0.18, -1.1]) b.box(0.022, 0.026, 0.14, xAt(z, 0.79) + 0.014, 0.79, z, 0.01);
        b.use(S.rubber, K.black).bar([0.1, 0.925, 0.99], [0.5, 1.0, 0.84], 0.006, 5);
      });
    });
    b.use(S.steel, 0x8d9195).cyl(0.025, 0.12, 'z', -0.5, 0.24, ZR - 0.08, 10, 0.004);
  }, 30, 0.12);
}

/* ------------------------------ letreiro ------------------------------ */
function nameTag(text: string, w: number, h: number, bg: number, fg = '#fffaf0'): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const x = c.getContext('2d')!;
  x.fillStyle = '#' + new THREE.Color(bg).getHexString();
  x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = 'rgba(255,255,255,.75)';
  x.lineWidth = c.height * 0.045;
  x.strokeRect(c.height * 0.09, c.height * 0.09, c.width - c.height * 0.18, c.height * 0.82);
  x.fillStyle = fg;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  let s = c.height * 0.56;
  x.font = `800 ${s}px system-ui, sans-serif`;
  const m = x.measureText(text).width;
  if (m > c.width * 0.86) x.font = `800 ${(s *= (c.width * 0.86) / m)}px system-ui, sans-serif`;
  x.fillText(text, c.width / 2, c.height * 0.53);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t }));
}

/* ------------------------------ casa, loja, galpão ------------------------------ */
export interface ShopO {
  wall: number;
  sign: number;
  kind: 'store' | 'house' | 'diner' | 'shed' | 'plant';
  name: string;
}
const rect = (x0: number, y0: number, x1: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** telhado ondulado: água de z0 (cumeeira, y0) até z1 (beiral, y1) */
function tiles(b: Mb, hw: number, z0: number, y0: number, z1: number, y1: number, color: number, pitch: number, amp: number): void {
  b.use(S.concrete, color);
  const n = Math.round((hw * 2) / pitch) * 4;
  const f = z1 > z0;
  b.surf((u, v) => [mix(-hw, hw, u), mix(y0, y1, v) + (b.lo ? 0 : Math.abs(Math.sin((u * n * Math.PI) / 4)) * amp), mix(z0, z1, v)], b.lo ? 8 : n, b.lo ? 1 : 3, { two: 0.05, crease: 50, flip: !f });
}

/** janela de esquadria com vidro, peitoril e grade */
function window(b: Mb, x: number, y: number, z: number, w: number, h: number, frame: number): void {
  b.use(S.plastic, 0x14181b).box(w, h, 0.02, x, y, z - 0.14, 0);
  b.use(S.paint, frame);
  for (const s of [1, -1]) {
    b.box(0.06, h, 0.07, x + (s * (w - 0.06)) / 2, y, z - 0.07, 0.008);
    b.box(w, 0.06, 0.07, x, y + (s * (h - 0.06)) / 2, z - 0.07, 0.008);
  }
  b.box(0.045, h, 0.05, x, y, z - 0.07, 0.006);
  b.use(S.concrete, 0xc9c2b4).box(w + 0.16, 0.07, 0.16, x, y - h / 2 - 0.035, z + 0.03, 0.012);
  b.use([0.08, 0.7, 0, 0], 0x5d7480).box(w - 0.1, h - 0.1, 0.012, x, y, z - 0.1, 0);
}
function door(b: Mb, x: number, z: number, w: number, h: number, color: number): void {
  b.use(S.wood, 0x3d2c1e).box(w + 0.02, h, 0.05, x, h / 2, z - 0.14, 0);
  b.use(S.wood, color).box(w - 0.1, h - 0.06, 0.05, x, h / 2, z - 0.1, 0.01);
  b.fine(() => {
    for (const [y, q] of [[h * 0.27, h * 0.34], [h * 0.7, h * 0.36]]) b.box(w - 0.34, q, 0.03, x, y, z - 0.07, 0.014);
    b.use(S.steel, K.steel).ball(0.035, x + w * 0.36, h * 0.48, z - 0.05, 10);
  });
}

export function buildShop(o: ShopO): THREE.Group {
  const g = new THREE.Group();
  const big = o.kind === 'shed' || o.kind === 'plant';
  const W = o.kind === 'plant' ? 11 : big ? 8 : o.kind === 'diner' ? 6.4 : o.kind === 'store' ? 5 : 4.3;
  const D = big ? 6 : 3.6;
  const H = o.kind === 'plant' ? 7.2 : big ? 5.2 : o.kind === 'house' ? 3 : 3.9;
  const F = D;
  g.add(
    part((b) => {
      b.mud = { y0: -0.1, y1: 0.75, k: 0.5 };
      // calçada
      b.use(S.concrete, 0xaea698).box(W * 2 + 1.6, 0.34, D * 2 + 2.4, 0, -0.03, 0.4, 0.03);
      if (big) {
        // galpão: pilares, telha metálica ondulada, portão
        const n = b.lo ? 12 : Math.round(W * 2 * 5);
        const wav = (hw: number, z: number, y0: number, y1: number, ry: number, color: number) =>
          b.at(0, 0, 0, () => {
            b.use([0.5, 0.35, 0.3, 0.2], color);
            b.surf((u, v) => [mix(-hw, hw, u), mix(y0, y1, v), z + (b.lo ? 0 : Math.sin(u * n * Math.PI) * 0.03)], n * 2, 1, { crease: 60 });
          }, 0, ry, 0);
        b.use(S.concrete, 0xb0a99b).box(W * 2, 1.1, 0.24, 0, 0.6, -F + 0.02, 0.02);
        b.both(() => b.box(0.24, 1.1, F * 2, W - 0.02, 0.6, 0, 0.02).box((W * 2 - 6.4) / 2, 1.1, 0.24, W - (W * 2 - 6.4) / 4, 0.6, F - 0.02, 0.02));
        wav(W, F, 4.4, H, 0, o.wall);
        b.at(0, 0, 0, () => {
          for (const s of [1, -1]) {
            b.use([0.5, 0.35, 0.3, 0.2], o.wall);
            const x0 = 3.2;
            b.surf((u, v) => [s > 0 ? mix(x0, W, u) : mix(-W, -x0, u), mix(1.1, 4.4, v), F + (b.lo ? 0 : Math.sin(u * n * Math.PI * 0.6) * 0.03)], Math.round(n * 0.6), 1, { crease: 60 });
          }
        });
        wav(W, F, 1.1, H, Math.PI, o.wall);
        wav(F, W, 1.1, H, Math.PI / 2, o.wall);
        wav(F, W, 1.1, H, -Math.PI / 2, o.wall);
        // portão de correr, trilho, faixa zebrada
        b.use(S.plastic, 0x15181a).box(6.4, 4.3, 0.05, 0, 2.2, F - 0.5, 0);
        b.use([0.5, 0.35, 0.3, 0.3], 0x4d5a62).box(3.1, 4.2, 0.08, -4.55, 2.2, F + 0.12, 0.01);
        b.fine(() => {
          b.use([0.45, 0.4, 0.3, 0.2], 0x65737c);
          for (let i = 0; i < 9; i++) b.box(0.06, 4.1, 0.04, -5.95 + i * 0.35, 2.2, F + 0.17, 0.01);
        });
        b.use(S.iron, 0x3c4043).box(10.4, 0.12, 0.14, -1.5, 4.42, F + 0.13, 0.01);
        b.use(S.iron, 0x5a6066);
        b.both(() => {
          for (const z of [F, 0, -F]) b.box(0.22, H, 0.22, W + 0.05, H / 2, z, 0.02);
          b.box(0.2, 4.4, 0.24, 3.25, 2.2, F + 0.02, 0.02);
        });
        tiles(b, W + 0.4, 0, H + 1.7, F + 0.7, H - 0.05, 0x9aa1a4, 0.36, 0.05);
        tiles(b, W + 0.4, 0, H + 1.7, -F - 0.7, H - 0.05, 0x9aa1a4, 0.36, 0.05);
        b.use([0.5, 0.35, 0.3, 0.2], o.wall);
        b.both(() => b.plate([[-F, H - 0.02], [F, H - 0.02], [0, H + 1.62]], 0.06, W - 0.02, 0, 0, 0));
        b.use(S.steel, 0x8f979c).cyl(0.13, W * 2 + 0.9, 'x', 0, H + 1.72, 0, 8, 0.01);
        if (o.kind === 'plant') {
          // silos, chaminé e correia da refinaria
          for (const [x, r, h] of [[W + 3.2, 1.9, 9.5], [W + 7.2, 1.9, 9.5]]) {
            b.use([0.38, 0.75, 0.2, 0.25], 0xaab0b4).lathe([[r, 1.4], [r, h], [r * 0.5, h + 0.9], [0.3, h + 1.0], [0, h + 1]], 'y', x, 0, -1, 26).lathe([[0.25, 0.4], [r, 1.45]], 'y', x, 0, -1, 26);
            b.use(S.iron, 0x5a6066);
            for (let i = 0; i < 4; i++) b.box(0.18, 1.6, 0.18, x + Math.cos(0.8 + i * 1.571) * r * 0.86, 0.8, -1 + Math.sin(0.8 + i * 1.571) * r * 0.86, 0.02);
            b.fine(() => {
              for (let i = 0; i < 6; i++) b.lathe([[r, 2.2 + i * 1.3], [r + 0.035, 2.24 + i * 1.3], [r, 2.28 + i * 1.3]], 'y', x, 0, -1, 26);
            });
          }
          b.use(S.concrete, 0xb7aea0).lathe([[0.95, 0], [0.62, 13], [0.7, 13.1], [0.7, 13.5], [0.5, 13.5]], 'y', -W - 2.6, 0, -2.5, 20);
          b.use([0.45, 0, 0.2, 0.1], 0xc0392b).lathe([[0.672, 11.2], [0.685, 11.2], [0.655, 12.2], [0.64, 12.2]], 'y', -W - 2.6, 0, -2.5, 20);
          b.use(S.iron, 0xd19a17).at(W - 1, H + 1.2, 2, () => b.box(9.5, 0.7, 0.9, 4, 1.2, -3, 0.04), 0, 0, 0.12);
        }
      } else {
        // alvenaria com vão de verdade na frente
        const holes: P2[][] = [];
        const wins: [number, number, number, number][] = [];
        let dx = 0;
        if (o.kind === 'house') {
          dx = -0.6;
          wins.push([-2.7, 1.55, 1.3, 1.1], [1.9, 1.55, 1.7, 1.1]);
        } else {
          dx = o.kind === 'diner' ? -W + 1.6 : -W + 1.3;
          const x0 = dx + 1.1;
          const n = o.kind === 'diner' ? 4 : 3;
          const sp = (W - 0.5 - x0) / n;
          for (let i = 0; i < n; i++) wins.push([x0 + sp * (i + 0.5), 1.5, sp - 0.24, 1.7]);
        }
        holes.push(rect(dx - 0.5, -0.02, dx + 0.5, 2.25));
        for (const [x, y, w, h] of wins) holes.push(rect(x - w / 2, y - h / 2, x + w / 2, y + h / 2));
        b.use(S.concrete, o.wall);
        b.face([[-W, 0], [dx - 0.5, 0], [dx - 0.5, 2.25], [dx + 0.5, 2.25], [dx + 0.5, 0], [W, 0], [W, H], [-W, H]], 0.2, 0, 0, F - 0.1, 0.01, holes.slice(1));
        b.box(W * 2, H, 0.2, 0, H / 2, -F + 0.1, 0.01);
        b.both(() => b.box(0.2, H, D * 2 - 0.2, W - 0.1, H / 2, 0, 0.01));
        // barra pintada
        b.use(S.concrete, new THREE.Color(o.wall).multiplyScalar(0.55).getHex());
        const gap = dx + 0.5;
        b.box(W + gap - 1.0, 0.55, 0.02, (-W + dx - 0.5) / 2, 0.3, F + 0.012, 0.004).box(W - gap, 0.55, 0.02, (W + gap) / 2, 0.3, F + 0.012, 0.004);
        b.both(() => b.box(0.02, 0.55, D * 2, W + 0.012, 0.3, 0, 0.004));
        door(b, dx, F, 1.0, 2.25, o.kind === 'house' ? 0x6d4426 : 0x2f5d6a);
        for (const [x, y, w, h] of wins) window(b, x, y, F, w, h, o.kind === 'house' ? 0xf0ece0 : 0x3a4046);
        for (const s of [1, -1]) b.at(0, 0, 0, () => window(b, 0.6, 1.55, W, 1.4, 1.0, 0xe9e4d8), 0, (s * Math.PI) / 2, 0);
        if (o.kind === 'house') {
          // telhado de barro em duas águas com varanda
          tiles(b, W + 0.5, 0, H + 1.55, F + 0.7, H - 0.1, 0xa4492c, 0.24, 0.07);
          tiles(b, W + 0.5, 0, H + 1.55, -F - 0.7, H - 0.1, 0xa4492c, 0.24, 0.07);
          b.use(S.concrete, 0x9a4227).cyl(0.13, W * 2 + 1, 'x', 0, H + 1.6, 0, 8, 0.01);
          b.use(S.concrete, o.wall);
          b.both(() => b.plate([[-F, H - 0.02], [F, H - 0.02], [0, H + 1.5]], 0.2, W - 0.1, 0, 0, 0));
          tiles(b, 2.1, F, H - 0.45, F + 1.9, H - 0.95, 0xa4492c, 0.24, 0.06);
          b.use(S.wood, 0x6b4a2e);
          for (const s of [1.9, -1.9]) b.box(0.13, H - 0.9, 0.13, s, (H - 0.9) / 2, F + 1.75, 0.012);
          b.box(4.1, 0.13, 0.12, 0, H - 1.0, F + 1.75, 0.012);
        } else {
          // platibanda, marquise metálica e toldo
          b.use(S.concrete, new THREE.Color(o.wall).multiplyScalar(0.82).getHex()).box(W * 2 + 0.24, 0.2, D * 2 + 0.24, 0, H + 0.08, 0, 0.03);
          b.use([0.5, 0.35, 0.3, 0.15], 0x7f878c).box(W * 2 + 0.3, 0.14, 1.9, 0, 2.62, F + 0.95, 0.02);
          b.use([0.5, 0, 0.2, 0.1], o.sign).box(W * 2 + 0.34, 0.26, 0.06, 0, 2.62, F + 1.92, 0.012);
          b.use(S.iron, 0x3c4043);
          for (const s of [W - 0.3, -W + 0.3]) b.cyl(0.05, 2.55, 'y', s, 1.3, F + 1.75, 10, 0.004);
          b.use([0.45, 0.1, 0.2, 0.05], o.sign).box(W * 1.5, 0.98, 0.14, 0, H - 0.55, F + 0.08, 0.03);
          b.fine(() => {
            // mesa e cadeiras / caixas de fruta na calçada, botijão e ar-condicionado
            b.use(S.plastic, 0xe9e9e4);
            for (const x of [W - 1.6, W - 3.4]) {
              b.cyl(0.42, 0.04, 'y', x, 0.86, F + 1.1, 18, 0.01).cyl(0.03, 0.7, 'y', x, 0.5, F + 1.1, 8, 0.004);
              for (const s of [0.62, -0.62]) b.box(0.4, 0.04, 0.38, x + s, 0.58, F + 1.1, 0.012).box(0.04, 0.42, 0.38, x + s * 1.28, 0.8, F + 1.1, 0.012).box(0.32, 0.4, 0.3, x + s, 0.36, F + 1.1, 0.02);
            }
            b.use(S.plastic, 0xdcdcd6).box(0.8, 0.55, 0.34, -W + 1.1, H - 0.7, F + 0.16, 0.03);
          });
          // caixa d'água
          b.use(S.plastic, 0x2f6fb8).lathe([[0.62, H + 0.18], [0.72, H + 1.1], [0.76, H + 1.12], [0.5, H + 1.28], [0, H + 1.32]], 'y', W * 0.5, 0, -F * 0.4, 20);
        }
      }
    }, 60, 0.2),
  );
  if (o.name && o.kind !== 'house') {
    const w = big ? 6 : W * 1.4;
    const s = nameTag(o.name, w, big ? 1.1 : 0.8, o.sign, o.sign === 0xf2b20f ? '#221a08' : '#fffaf0');
    s.position.set(0, big ? H - 0.35 : H - 0.55, F + (big ? 0.24 : 0.165));
    g.add(s);
  }
  return g;
}

/* ------------------------------ posto ------------------------------ */
export function buildStation(name: string): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part((b) => {
      const G = 0x1f7a4a;
      b.mud = { y0: 0, y1: 0.6, k: 0.4 };
      b.use(S.concrete, 0xa7a196).box(17, 0.2, 11, 0, 0.0, 0, 0.03);
      // ilhas com proteção
      for (const x of [-4, 4]) {
        b.use(S.concrete, 0xc6c0b2).box(3.6, 0.2, 1.2, x, 0.2, 0, 0.06);
        b.use(S.paint, 0xf0b51c);
        for (const s of [1.95, -1.95]) b.tube([[x + s, 0.1, -0.45], [x + s, 0.85, -0.45], [x + s, 0.95, -0.35], [x + s, 0.95, 0.35], [x + s, 0.85, 0.45], [x + s, 0.1, 0.45]], 0.05, 9, 3);
        for (const p of [-0.75, 0.75]) {
          // bomba: gabinete, visor, bicos e mangueiras
          b.use(S.paint, 0xf1efe8).box(0.86, 1.55, 0.56, x + p, 1.08, 0, 0.05);
          b.use(S.paint, G).box(0.9, 0.34, 0.6, x + p, 2.02, 0, 0.05).box(0.88, 0.3, 0.58, x + p, 0.46, 0, 0.03);
          for (const s of [1, -1]) {
            b.use(S.plastic, 0x111417).box(0.6, 0.36, 0.02, x + p, 1.52, s * 0.285, 0.006);
            b.light(0xbfe8c8, 0.5).box(0.4, 0.09, 0.01, x + p, 1.6, s * 0.298, 0).box(0.4, 0.07, 0.01, x + p, 1.46, s * 0.298, 0);
            b.fine(() => {
              for (const [q, c] of [[-0.2, 0x1f7a4a], [0.2, 0xd23a2a]] as [number, number][]) {
                b.use(S.plastic, c).box(0.09, 0.2, 0.1, x + p + q, 1.12, s * 0.33, 0.025);
                b.use(S.rubber, 0x141516).tube([[x + p + q, 1.02, s * 0.34], [x + p + q * 1.3, 0.5, s * 0.42], [x + p + q * 1.9, 0.42, s * 0.4], [x + p + q * 2.3, 1.1, s * 0.3], [x + p + q * 2.2, 1.85, s * 0.2]], 0.022, 7, 5);
              }
            });
          }
        }
      }
      // cobertura: colunas, laje fina com testeira e luminárias
      b.use(S.paint, 0xece9e0);
      for (const x of [-4, 4]) b.cyl(0.2, 5.1, 'y', x, 2.6, 0, 20, 0.02).box(0.9, 0.12, 0.9, x, 0.34, 0, 0.03);
      b.use(S.paint, 0xf2efe6).box(16.4, 0.3, 9.4, 0, 5.2, 0, 0.05);
      b.use(S.paint, G).box(16.7, 0.82, 0.14, 0, 5.35, 4.75, 0.04).box(16.7, 0.82, 0.14, 0, 5.35, -4.75, 0.04).box(0.14, 0.82, 9.6, 8.3, 5.35, 0, 0.04).box(0.14, 0.82, 9.6, -8.3, 5.35, 0, 0.04);
      b.use(S.paint, 0xf2b20f).box(16.74, 0.13, 0.16, 0, 5.04, 4.76, 0.02).box(16.74, 0.13, 0.16, 0, 5.04, -4.76, 0.02).box(0.16, 0.13, 9.64, 8.31, 5.04, 0, 0.02).box(0.16, 0.13, 9.64, -8.31, 5.04, 0, 0.02);
      for (const x of [-6, -2, 2, 6]) for (const z of [-2.4, 2.4]) b.light(0xfff6e0, 0.75).box(1.1, 0.04, 0.6, x, 5.04, z, 0.01);
      // totem de preço
      b.use(S.paint, G).box(1.9, 5.6, 0.34, 9.9, 2.9, 3.6, 0.06);
      b.use(S.plastic, 0x15181a);
      for (const s of [1, -1]) for (let i = 0; i < 3; i++) b.box(1.5, 0.62, 0.02, 9.9, 3.7 - i * 0.82, 3.6 + s * 0.18, 0.02);
      for (const s of [1, -1]) for (let i = 0; i < 3; i++) for (let q = 0; q < 3; q++) b.light(0xffd45a, 0.7).box(0.2, 0.36, 0.01, 9.9 + (q - 1) * 0.36, 3.7 - i * 0.82, 3.6 + s * 0.196, 0.01);
    }, 60, 0.2),
  );
  for (const s of [1, -1]) {
    const n = nameTag(name, 5.2, 0.62, 0x1f7a4a);
    n.position.set(0, 5.42, s * 4.835);
    if (s < 0) n.rotation.y = Math.PI;
    const q = nameTag(name, 1.7, 0.6, 0xf2b20f, '#221a08');
    q.position.set(9.9, 5.1, 3.6 + s * 0.185);
    q.rotation.y = n.rotation.y;
    g.add(n, q);
  }
  return g;
}

/* ------------------------------ trânsito ------------------------------ */
interface Car {
  g: THREE.Group;
  wheels: THREE.Object3D[];
  r: number;
  s: number;
  v: number;
  /** 1 = mesma mão do jogador, −1 = contramão */
  dir: 1 | -1;
  len: number;
  /** velocidade de cruzeiro */
  cruise: number;
}
const P = [0, 0, 0, 0, 0];

export class Traffic {
  readonly cars: Car[] = [];
  constructor(
    private scene: THREE.Scene,
    private road: Road,
    tier: Tier,
  ) {
    const cols = [0xb3b8bd, 0x9c1f1a, 0x1f4f8a, 0xeceae4, 0x2b2e33];
    const kinds: ('hatch' | 'pick' | 'box' | 'tank')[] = (
      [
        ['hatch', 'pick', 'hatch'],
        ['hatch', 'box', 'hatch', 'pick'],
        ['hatch', 'box', 'hatch', 'pick', 'hatch', 'tank'],
        ['hatch', 'box', 'hatch', 'pick', 'hatch', 'tank', 'hatch'],
      ] as const
    )[tier].slice();
    kinds.forEach((k, i) => {
      const g = new THREE.Group();
      let wheels: THREE.Object3D[] = [];
      let r = 0.31;
      let len = 4;
      if (k === 'hatch') {
        g.add(buildHatch(cols[i % cols.length]));
        wheels = this.wheels(g, [[0.73, 1.27], [0.73, -1.25]], r, 0.2, 0xb9bec3);
      } else if (k === 'pick') {
        const b = buildPickup().body;
        r = 0.44;
        b.position.y = 0.95;
        g.add(b);
        wheels = this.wheels(g, [[0.86, 1.52], [0.86, -1.45]], r, PICK.look.w, PICK.look.rim);
        len = 5;
      } else {
        const t = k === 'box' ? buildBoxTruck(0x2f5fa0) : buildTankTruck(0xd8d4ca);
        g.add(t.root);
        // o eixo de trás do caminhão fica na origem: centraliza
        t.root.position.z = -2.4;
        wheels = t.wheels.map((w) => w.o);
        t.cockpit.show(false, 0xffffff);
        r = 0.52;
        len = 9;
      }
      scene.add(g);
      const dir = i % 3 === 2 ? 1 : -1;
      const cruise = (dir > 0 ? 19 : 20) + (i % 4) * 1.6 - (len > 6 ? 3 : 0);
      this.cars.push({ g, wheels, r, s: 160 + i * 130, v: cruise, dir, len, cruise });
    });
  }
  private wheels(g: THREE.Group, at: P2[], r: number, w: number, rim: number): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    for (const [x, z] of at)
      for (const s of [1, -1]) {
        const o = new THREE.Group();
        const m = wheelMesh(r, w, rim, 'alloy');
        if (s < 0) m.rotation.y = Math.PI;
        o.add(m);
        o.position.set(s * x, r, z);
        g.add(o);
        out.push(o);
      }
    return out;
  }

  step(dt: number, me: { s: number; v: number; lat: number; tl: { len: number }[]; coupled: boolean }, ahead: number): void {
    const road = this.road;
    const tail = me.coupled ? me.tl.reduce((a, u) => a + u.len, 4) : 5;
    for (const c of this.cars) {
      if (c.dir < 0) {
        // mão contrária: segura quem vem muito perto do da frente
        let want = c.cruise;
        for (const o of this.cars) if (o !== c && o.dir < 0 && o.s < c.s && c.s - o.s < 26 + c.len) want = Math.min(want, o.v * 0.96);
        c.v += (want - c.v) * Math.min(1, dt * 1.2);
        c.s -= c.v * dt;
        if (c.s < me.s - 90) c.s = Math.max(me.s + ahead * 0.92, ...this.cars.filter((o) => o.dir < 0).map((o) => o.s + 40)) + Math.random() * 90;
      } else {
        // mesma mão: na frente, mantém o ritmo e acelera se eu colar; atrás de mim, segue de longe
        let want = c.cruise;
        const gap = c.s - me.s;
        if (gap > 0) {
          if (gap < 34) want = Math.max(want, me.v + 5);
          if (gap > ahead * 0.8) want = Math.min(want, me.v * 0.7 + 3);
        } else want = clamp(me.v + (-gap - tail - 22) * 0.25, 0, 26);
        for (const o of this.cars) if (o !== c && o.dir > 0 && o.s > c.s && o.s - c.s < 24 + o.len) want = Math.min(want, o.v * 0.95);
        c.v += (want - c.v) * Math.min(1, dt * 0.9);
        c.s += c.v * dt;
        if (gap > ahead + 60) c.s = me.s - tail - 120;
        else if (gap < -260) c.s = me.s + ahead * 0.9;
      }
      const vis = c.s > 40 && c.s < road.L + 180;
      c.g.visible = vis;
      if (!vis) continue;
      road.sample(c.s, P);
      const lat = c.dir > 0 ? -2.5 : 2.5;
      c.g.position.set(P[0] + Math.cos(P[3]) * lat, P[1] + 0.05, P[2] - Math.sin(P[3]) * lat);
      c.g.rotation.set(-Math.atan(road.grade(c.s)) * c.dir, P[3] + (c.dir > 0 ? 0 : Math.PI), 0, 'YXZ');
      const w = (c.v * dt) / c.r;
      for (const o of c.wheels) o.rotation.x += w;
    }
  }
  dispose(): void {
    for (const c of this.cars) this.scene.remove(c.g);
  }
}
