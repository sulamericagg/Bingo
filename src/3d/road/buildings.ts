/* ============================================================
 *  GARIMPO — prédios da estrada: casa, loja, lanchonete, galpão e refinaria (com silos e chaminé).
 *  Tudo pelas ferramentas de src/3d/model: material PBR, sujeira na barra e malha de longe.
 *  Origem no chão, no meio; frente em +z.
 * ============================================================ */
import * as THREE from 'three';
import { mix, type Mb, part, type P2 } from '../model/mb';
import { S } from '../model/mats';
import { K } from '../model/parts';

/* ------------------------------ letreiro ------------------------------ */
/** letreiro de empresa: nome, cor da chapa e o desenho do logotipo num círculo */
export interface Sign {
  name: string;
  color: number;
  mark?: (x: CanvasRenderingContext2D, cx: number, cy: number, r: number) => void;
}
function nameTag(text: string, w: number, h: number, bg: number, fg = '#fffaf0', mark?: Sign['mark']): THREE.Mesh {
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
  const r = mark ? c.height * 0.36 : 0;
  const room = c.width * 0.86 - r * 2.4;
  if (m > room) x.font = `800 ${(s *= room / m)}px system-ui, sans-serif`;
  mark?.(x, c.width / 2 - Math.min(m, room) / 2 - r * 0.2, c.height / 2, r);
  x.fillText(text, c.width / 2 + r * 1.2, c.height * 0.53);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t }));
}

const luma = (c: number) => (0.3 * (c >> 16) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255)) / 255;

/* ------------------------------ casa, loja, galpão ------------------------------ */
export interface ShopO {
  wall: number;
  sign: number;
  kind: 'store' | 'house' | 'diner' | 'shed' | 'plant';
  name: string;
  mark?: Sign['mark'];
}
const rect = (x0: number, y0: number, x1: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** telhado ondulado: água de z0 (cumeeira, y0) até z1 (beiral, y1) */
export function tiles(b: Mb, hw: number, z0: number, y0: number, z1: number, y1: number, color: number, pitch: number, amp: number): void {
  b.use(S.concrete, color);
  const n = Math.round((hw * 2) / pitch) * 4;
  const f = z1 > z0;
  // face para cima nas duas águas: ao contrário, a malha de longe (sem espessura) sumia e a casa ficava sem telhado
  b.surf((u, v) => [mix(-hw, hw, u), mix(y0, y1, v) + (b.lo ? 0 : Math.abs(Math.sin((u * n * Math.PI) / 4)) * amp), mix(z0, z1, v)], b.lo ? 8 : n, b.lo ? 1 : 3, { two: 0.05, crease: 50, flip: f });
}

/** janela de esquadria com vidro, peitoril e grade */
export function window(b: Mb, x: number, y: number, z: number, w: number, h: number, frame: number): void {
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
export function door(b: Mb, x: number, z: number, w: number, h: number, color: number): void {
  b.use(S.wood, 0x3d2c1e).box(w + 0.02, h, 0.05, x, h / 2, z - 0.14, 0);
  b.use(S.wood, color).box(w - 0.1, h - 0.06, 0.05, x, h / 2, z - 0.1, 0.01);
  b.fine(() => {
    for (const [y, q] of [[h * 0.27, h * 0.34], [h * 0.7, h * 0.36]]) b.box(w - 0.34, q, 0.03, x, y, z - 0.07, 0.014);
    b.use(S.steel, K.steel).ball(0.035, x + w * 0.36, h * 0.48, z - 0.05, 10);
  });
}

export function buildHouse(o: ShopO): THREE.Group {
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
    const s = nameTag(o.name, w, big ? 1.1 : 0.8, o.sign, o.sign === 0xf2b20f || luma(o.sign) > 0.75 ? '#221a08' : '#fffaf0', o.mark);
    s.position.set(0, big ? H - 0.35 : H - 0.55, F + (big ? 0.24 : 0.165));
    g.add(s);
  }
  return g;
}

