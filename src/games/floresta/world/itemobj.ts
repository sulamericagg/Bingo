/* ============================================================
 *  MUNDO — O MODELO 3D DE CADA ITEM: um só, usado na mão, no chão, na mão dos outros
 *  jogadores e na figurinha do inventário (src/ui/itemthumb).
 *   - ferramentas: src/3d/model/tools.ts, com a cabeça da tabela TOOL_TIERS (items.ts);
 *   - blocos: a malha de verdade do bloco (mesher), com a textura presa no objeto;
 *   - peças e móveis: a própria peça que vai para o mundo (build.ts);
 *   - matéria-prima e comida: o kit de itens das Noites (reaproveitado) e os desenhos daqui.
 *  Origem = onde a mão segura; ferramenta sobe em +Y com o fio em +X.
 * ============================================================ */
import * as THREE from 'three';
import { geom, type Mb, type P2, type P3 } from '../../../3d/model/mb';
import { S, solidMat, type Surf } from '../../../3d/model/mats';
import { tool, type ToolModel } from '../../../3d/model/tools';
import { itemModel as campItem } from '../../noites/itemmodels';
import { defineThumbs, itemThumb } from '../../../ui/itemthumb';
import { PDEFS } from './build';
import { blockForItem } from './content/blocks/registry';
import { createBlockMaterials, type BlockMaterials } from './content/blocks/material';
import { CS, meshChunk, P, P3 as VOL, PAD } from './content/blocks/mesher';
import type { BlockDef } from './content/blocks/types';
import { ITEM, TOOL_TIERS, type ItemDef, type Shape } from './items';

const hex = (c: string | undefined, d = 0xffffff) => (c ? parseInt(c.slice(1), 16) : d);
/** cor clara de desenho → cor de material (a paleta antiga é de papel: lavada demais debaixo de sol) */
const _c = new THREE.Color();
const tone = (c: string | undefined, k = 1) => _c.set(c ?? '#ffffff').multiplyScalar(k).getHex();

/* ------------------------------ ferramentas ------------------------------ */
const TOOLS = new Set(['axe', 'pick', 'shovel', 'hoe', 'sword', 'hammer']);
export const isTool3 = (it: ItemDef | undefined): boolean => !!it?.tool && (TOOLS.has(it.tool) || it.tool === 'rod' || it.tool === 'sling' || it.tool === 'boomerang');

function rod(b: Mb): void {
  const n = 14;
  b.use([0.9, 0, 0, 0], 0xc79a62).lathe([[0, -0.1], [0.016, -0.1], [0.019, -0.09], [0.0165, -0.03], [0.0165, 0.1], [0.0185, 0.15], [0.012, 0.165], [0, 0.165]], 'y', 0, 0, 0, n);
  b.use(S.worn, 0x9aa3ab).cyl(0.0135, 0.02, 'y', 0, 0.172, 0, n, 0.002);
  // vara de bambu: afina, com nós
  const at = (t: number): P3 => [0, 0.17 + t * 1.15, -0.05 * t * t];
  b.use([0.5, 0, 0.05, 0], 0x9c7a3c).tube([0, 0.2, 0.4, 0.6, 0.8, 1].map(at), 0.0085, 8, 3);
  for (let i = 0; i < 7; i++) {
    const p = at(i / 7 + 0.05);
    b.use([0.5, 0, 0.05, 0], 0x6f5226).cyl(0.0102 - i * 0.0006, 0.007, 'y', p[0], p[1], p[2], 10, 0.002);
  }
  // molinete
  b.use(S.chrome, 0xb8c2ca).cyl(0.028, 0.034, 'x', 0.001, 0.03, 0.045, 18, 0.004).cyl(0.034, 0.005, 'x', 0.02, 0.03, 0.045, 18, 0.002).cyl(0.034, 0.005, 'x', -0.018, 0.03, 0.045, 18, 0.002);
  b.use(S.steel, 0x5b646c).bar([0, 0.03, 0.012], [0, 0.03, 0.045], 0.005, 8).bar([0.024, 0.03, 0.045], [0.044, 0.03, 0.045], 0.004, 8).bar([0.044, 0.03, 0.045], [0.044, 0.058, 0.045], 0.004, 8);
  b.use(S.plastic, 0xc23b2e).ball(0.0085, 0.05, 0.06, 0.045, 10);
  b.use([0.8, 0, 0, 0], 0xe8eef2).bar([0, 0.06, 0.045], at(0.5), 0.0012, 4).bar(at(0.5), at(1), 0.0012, 4);
}
function sling(b: Mb): void {
  b.use([0.6, 0, 0.1, 0], 0x8a5c34).tube([[0, -0.12, 0], [0.004, 0, 0], [0, 0.08, 0]], 0.017, 10, 4).tube([[0, 0.07, 0], [0.05, 0.12, 0], [0.066, 0.2, 0]], 0.0125, 9, 4).tube([[0, 0.07, 0], [-0.05, 0.12, 0], [-0.066, 0.2, 0]], 0.0125, 9, 4);
  b.use(S.leather, 0x4a2c1a).cyl(0.0195, 0.07, 'y', 0.003, -0.05, 0, 12, 0.003);
  b.use([0.7, 0, 0, 0], 0xb9372c).tube([[0.066, 0.188, 0], [0.04, 0.165, 0.07], [0.012, 0.155, 0.1]], 0.0042, 6, 4).tube([[-0.066, 0.188, 0], [-0.04, 0.165, 0.07], [-0.012, 0.155, 0.1]], 0.0042, 6, 4);
  b.use(S.leather, 0x5e3a20).box(0.034, 0.024, 0.008, 0, 0.154, 0.102, 0.003);
}
function boomer(b: Mb): void {
  const arm: P2[] = [[-0.02, -0.02], [0.24, 0.1], [0.262, 0.13], [0.24, 0.155], [0, 0.062], [-0.05, 0.02], [-0.06, 0.29], [-0.088, 0.312], [-0.116, 0.288], [-0.106, 0.02], [-0.08, -0.03]];
  b.use([0.4, 0, 0.1, 0], 0xb9742e).plate(arm.map(([x, y]) => [x * 0.9, y * 0.9 - 0.02]), 0.018, 0, 0, 0, 0.006);
  b.use([0.4, 0, 0.1, 0], 0xb23a2a).box(0.034, 0.02, 0.0195, -0.079, 0.2, 0, 0.003).box(0.02, 0.034, 0.0195, 0.165, 0.076, 0, 0.003, 0, 0, 0.45);
}
const gun = new Set<Shape>(['sling', 'boomerang', 'rod']);

/* ------------------------------ matéria-prima, comida, roupa e peças ------------------------------ */
type Draw = (b: Mb, c: number, d: number, it: ItemDef) => void;
const WOOD: Surf = [0.72, 0, 0.1, 0];
const MET: Surf = [0.28, 0.9, 0.05, 0];
const dome = (r: number, y0: number, y1: number, n = 6): P2[] => Array.from({ length: n + 1 }, (_, i) => [r * Math.cos((i / n) * Math.PI * 0.5), y0 + (y1 - y0) * Math.sin((i / n) * Math.PI * 0.5)] as P2);
const shard = (b: Mb, x: number, z: number, h: number, r: number, rz: number, rx: number) =>
  b.at(x, 0, z, () => b.loft([[0, 0.7], [h * 0.12, 1], [h * 0.72, 0.86], [h, 0.02]].map(([y, k]) => Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2; return [Math.cos(a) * r * k, y, -Math.sin(a) * r * k] as P3; })), 8), rx, 0, rz);
const armorSurf = (it: ItemDef): Surf => (it.id.endsWith('_tecido') ? [0.92, 0, 0, 0] : it.id.endsWith('_cristal') ? [0.1, 0.15, 0, 0] : MET);
const DRAW: Partial<Record<Shape, Draw>> = {
  leaf: (b, c, d, it) => {
    if (it.id.startsWith('peixe')) {
      const ring = (x: number, h: number, w: number): P3[] => Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return [x, 0.06 + Math.cos(a) * h, Math.sin(a) * w]; });
      b.use([0.3, 0.25, 0, 0], c).loft([ring(-0.17, 0.004, 0.003), ring(-0.14, 0.03, 0.02), ring(-0.06, 0.055, 0.032), ring(0.04, 0.05, 0.028), ring(0.12, 0.022, 0.012), ring(0.15, 0.014, 0.006)], 50);
      b.use([0.4, 0.1, 0, 0], d).plate([[0.14, 0.06], [0.22, 0.12], [0.2, 0.06], [0.22, 0]], 0.006, 0, 0, 0).plate([[-0.05, 0.112], [0.02, 0.15], [0.06, 0.104]], 0.005, 0, 0, 0);
      b.use([0.1, 0, 0, 0], 0x14181c).ball(0.007, -0.125, 0.07, 0.02, 8).ball(0.007, -0.125, 0.07, -0.02, 8);
      return;
    }
    b.use([0.55, 0, 0, 0], c).surf((u, v) => { const w = Math.sin(Math.pow(v, 0.8) * Math.PI) * 0.09; const s = 2 * u - 1; return [s * w, 0.03 + Math.abs(s) * w * 0.5 + 0.05 * Math.sin(v * 2.6), v * 0.3 - 0.15]; }, 8, 12, { two: 0.003, crease: 60 });
    b.use([0.6, 0, 0, 0], tone('#5c7a30')).tube([[0, 0.028, -0.2], [0, 0.04, -0.1], [0, 0.075, 0.02], [0, 0.06, 0.14]], 0.005, 6, 5);
  },
  rope: (b, c) => { for (let k = 0; k < 4; k++) { const pts: P3[] = []; for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 2; pts.push([Math.cos(a) * (0.115 - k * 0.004), 0.022 + k * 0.034 + 0.004 * Math.sin(a * 3 + k), Math.sin(a) * (0.115 - k * 0.004)]); } b.use([0.95, 0, 0, 0], k % 2 ? c : tone('#a9814d')).tube(pts, 0.0185, 8, 2); } },
  cloth: (b, c, d, it) => {
    const s: Surf = it.id === 'couro' ? S.leather : [0.95, 0, 0, 0];
    for (let i = 0; i < 4; i++) b.use(s, i % 2 ? d : c).box(0.3 - i * 0.012, 0.032, 0.21 - i * 0.008, 0, 0.018 + i * 0.033, 0, 0.014);
  },
  gem: (b, c, d) => { b.use([0.06, 0.12, 0, 0], c, 0.22); shard(b, 0, 0, 0.26, 0.06, 0.08, 0); shard(b, 0.07, 0.02, 0.17, 0.042, -0.42, 0.1); shard(b, -0.07, 0.03, 0.15, 0.04, 0.5, 0.16); b.use([0.06, 0.12, 0, 0], d, 0.3); shard(b, 0.01, 0.07, 0.11, 0.032, -0.1, 0.55); },
  ingot: (b, c) => { for (const [x, y, z] of [[-0.062, 0, 0], [0.062, 0, 0], [0, 0.06, 0]] as P3[]) b.use(MET, c).loft([[-0.12, 0.7], [-0.11, 1], [0.11, 1], [0.12, 0.7]].map(([q, k]) => [[x - 0.055, y, z + q], [x + 0.055, y, z + q], [x + 0.04 * k, y + 0.054 * k, z + q], [x - 0.04 * k, y + 0.054 * k, z + q]] as P3[]), 20); },
  blob: (b, c) => { b.use([0.12, 0, 0, 0], c, 0.06).lathe([[0, 0], [0.13, 0], [0.155, 0.025], [0.14, 0.08], [0.1, 0.135], [0.045, 0.165], [0, 0.17]], 'y', 0, 0, 0, 22); b.use([0.05, 0, 0, 0], 0xffffff, 0.2).ball(0.018, -0.05, 0.125, 0.07, 8); },
  feather: (b, c, d) => { b.use([0.8, 0, 0, 0], c).surf((u, v) => { const w = 0.05 * Math.pow(Math.sin(Math.pow(v, 0.7) * Math.PI), 0.7); const s = 2 * u - 1; return [s * w + 0.05 * v * v, 0.05 + v * 0.3, 0.02 * s * s + 0.004 * Math.sin(v * 50) * s]; }, 6, 18, { two: 0.002, crease: 50 }); b.use([0.5, 0, 0, 0], d).tube([[0, -0.03, 0], [0.004, 0.1, 0.002], [0.02, 0.24, 0.002], [0.05, 0.35, 0]], 0.0042, 6, 4); },
  wool: (b, c) => { for (let i = 0; i < 13; i++) { const a = i * 2.4; const y = 0.09 + 0.07 * Math.cos(i * 0.62); const r = 0.075 * Math.sqrt(Math.max(0.1, 1 - ((y - 0.09) / 0.1) ** 2)); b.use([1, 0, 0, 0], c).ball(0.056, Math.cos(a) * r, y, Math.sin(a) * r, 10); } },
  shell: (b, c, d) => { for (let i = 0; i < 3; i++) b.at((i - 1) * 0.075, 0, (i % 2) * 0.05, () => { b.use([0.25, 0.2, 0, 0], i === 1 ? c : d).surf((u, v) => { const a = (u - 0.5) * 2.5; const r = 0.115 * v; return [Math.sin(a) * r, 0.02 + 0.045 * Math.sin(v * Math.PI * 0.9) + 0.004 * Math.cos(a * 16) * v, Math.cos(a) * r - 0.05]; }, 20, 7, { two: 0.004, crease: 60 }); }); },
  dust: (b, c, d) => { b.use([1, 0, 0, 0], c, d === 0xffffff ? 0 : 0.1).lathe([[0, 0], [0.16, 0], [0.13, 0.025], [0.075, 0.075], [0.03, 0.115], [0, 0.125]], 'y', 0, 0, 0, 20); for (let i = 0; i < 9; i++) b.ball(0.008 + (i % 3) * 0.004, Math.cos(i * 2.4) * 0.17, 0.007, Math.sin(i * 2.4) * 0.17, 6); },
  spike: (b, c) => { for (const [x, z, h, a] of [[0, 0, 0.26, 0.1], [0.07, 0.03, 0.19, -0.35], [-0.065, 0.02, 0.17, 0.45]]) b.at(x, 0, z, () => b.use([0.4, 0, 0, 0], c).loft([[0, 0.034], [h * 0.35, 0.028], [h * 0.75, 0.013], [h, 0.001]].map(([y, r]) => Array.from({ length: 10 }, (_, i) => { const q = (i / 10) * Math.PI * 2; return [Math.cos(q) * r + y * y * 0.8, y, -Math.sin(q) * r] as P3; })), 60), 0, 0, a); },
  gear: (b, c, d) => { const p: P2[] = []; for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; const r = i % 4 < 2 ? 0.15 : 0.12; p.push([Math.cos(a) * r, 0.15 + Math.sin(a) * r]); } const hole: P2[] = Array.from({ length: 16 }, (_, i) => [Math.cos(-(i / 16) * Math.PI * 2) * 0.045, 0.15 + Math.sin(-(i / 16) * Math.PI * 2) * 0.045]); b.use([0.35, 0.85, 0.15, 0], c).plate(p, 0.045, 0, 0, 0, 0.006, [hole]); b.use([0.4, 0.7, 0.1, 0], d).pipe(0.07, 0.045, 0.07, 'z', 0, 0.15, 0, 20); },
  egg: (b, c, d, it) => {
    if (it.id === 'ovo_frito') { b.use([0.35, 0, 0, 0], 0xfaf6ea).surf((u, v) => { const a = u * Math.PI * 2; const r = v * (0.13 + 0.02 * Math.sin(a * 3) + 0.012 * Math.sin(a * 5 + 1)); return [Math.cos(a) * r, 0.022 * (1 - v * v * v), -Math.sin(a) * r]; }, 28, 6, { two: 0.004, crease: 60 }); b.use([0.18, 0, 0, 0], 0xf4a81c).ball(0.045, 0.01, 0.022, 0, 16, 1, 0.6, 1); return; }
    const k = it.id === 'ovo_dragao' ? 1.5 : 1; b.use([0.45, 0, 0, 0], c, k > 1 ? 0.12 : 0).lathe(Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * Math.PI; return [0.075 * k * Math.sin(a) * (1 + 0.14 * Math.cos(a)), 0.1 * k * (1 - Math.cos(a))] as P2; }), 'y', 0, 0, 0, 20); if (k > 1) for (let i = 0; i < 12; i++) b.use([0.3, 0, 0, 0], d).ball(0.02, Math.cos(i * 2.4) * 0.1, 0.07 + i * 0.013, Math.sin(i * 2.4) * 0.1, 8, 1, 1, 1);
  },
  wheat: (b, c) => { for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; const q = i ? 0.05 : 0; const x = Math.cos(a) * q; const z = Math.sin(a) * q; b.use([0.8, 0, 0, 0], tone('#c99b3a')).tube([[x * 0.3, 0, z * 0.3], [x * 0.35, 0.12, z * 0.35], [x * 1.5, 0.27, z * 1.5]], 0.0055, 5, 4); for (let j = 0; j < 5; j++) b.use([0.7, 0, 0, 0], c).ball(0.016, x * (1.5 + j * 0.14), 0.27 + j * 0.022, z * (1.5 + j * 0.14), 7, 0.8, 1.25, 0.8); } b.use([0.9, 0, 0, 0], 0x8a5c34).cyl(0.026, 0.024, 'y', 0, 0.11, 0, 12, 0.004); },
  bread: (b) => { const ring = (x: number, k: number): P3[] => Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; const y = Math.sin(a); return [x, 0.062 + (y > 0 ? y * 0.068 : y * 0.055) * k, Math.cos(a) * 0.075 * k]; }); b.use([0.62, 0, 0, 0], 0xb87632).loft([ring(-0.17, 0.15), ring(-0.155, 0.6), ring(-0.11, 0.92), ring(0, 1), ring(0.11, 0.92), ring(0.155, 0.6), ring(0.17, 0.15)], 60); for (const x of [-0.08, 0, 0.08]) b.use([0.9, 0, 0, 0], 0xe9c485).at(x, 0.1255, 0, () => b.box(0.018, 0.012, 0.09, 0, 0, 0, 0.005), 0, 0.55, 0); },
  potato: (b, _c, _d, it) => { const hot = it.id === 'batata_assada'; b.use([0.85, 0, 0, 0], hot ? 0x9a5f2c : 0xb98a4e).ball(0.085, 0, 0.07, 0, 16, 1.35, 0.8, 0.95); if (hot) b.use([0.6, 0, 0, 0], 0xf6df9a).box(0.13, 0.02, 0.05, 0, 0.135, 0, 0.009).use([0.3, 0, 0, 0], 0xffe25a).box(0.034, 0.02, 0.03, 0.012, 0.148, 0, 0.005, 0, 0.4); else { b.ball(0.06, 0.13, 0.05, 0.07, 14, 1.2, 0.8, 1); for (let i = 0; i < 6; i++) b.use([0.95, 0, 0, 0], 0x7d5a30).ball(0.006, Math.cos(i * 2.1) * 0.08, 0.1, Math.sin(i * 2.1) * 0.06, 6); } },
  corn: (b, c) => { b.at(0, 0.055, 0, () => { b.use([0.6, 0, 0, 0], tone('#d9a92c')).lathe([[0, -0.16], [0.034, -0.15], [0.042, -0.05], [0.036, 0.08], [0.018, 0.15], [0, 0.16]], 'y', 0, 0, 0, 14); b.fine(() => { for (let r = 0; r < 12; r++) for (let j = 0; j < 12; j++) { const y = -0.12 + j * 0.0215; const q = 0.041 - Math.max(0, y) * 0.13; const a = (r / 12) * Math.PI * 2; b.use([0.4, 0, 0, 0], c).ball(0.0112, Math.cos(a) * q, y, Math.sin(a) * q, 6); } }); for (const a of [0.3, 2.4, 4.5]) b.use([0.75, 0, 0, 0], tone('#6f9a38')).at(0, 0, 0, () => b.surf((u, v) => { const w = 0.045 * Math.sin((v * 0.85 + 0.15) * Math.PI); const s = 2 * u - 1; return [s * w, -0.17 + v * 0.22, 0.036 + v * 0.045 - s * s * 0.018]; }, 4, 8, { two: 0.002, crease: 60 }), 0, a, 0); }, 0, 0, 1.3); },
  popcorn: (b) => { b.use([0.6, 0, 0, 0], 0xc23b2e).loft([[0, 0.06], [0.16, 0.085]].map(([y, r]) => [[-r, y, r], [r, y, r], [r, y, -r], [-r, y, -r]] as P3[]), 20); for (const s of [-1, 1]) for (const q of [-0.5, 0.5]) b.use([0.6, 0, 0, 0], 0xf6f0e2).loft([[0, 0.0605], [0.16, 0.0855]].map(([y, r]) => [[q * r - 0.013, y, s * r], [q * r + 0.013, y, s * r], [q * r + 0.013, y, s * (r - 0.002)], [q * r - 0.013, y, s * (r - 0.002)]] as P3[]), 20); for (let i = 0; i < 16; i++) b.use([0.9, 0, 0, 0], i % 3 ? 0xfaf2da : 0xf2d98a).ball(0.028, Math.cos(i * 2.4) * 0.062 * Math.sqrt((i + 1) / 16), 0.17 + (1 - i / 16) * 0.035, Math.sin(i * 2.4) * 0.062 * Math.sqrt((i + 1) / 16), 8); },
  cake: (b, c) => { b.use([0.4, 0, 0, 0], 0xefe9dc).lathe([[0, 0], [0.17, 0], [0.19, 0.014], [0, 0.016]], 'y', 0, 0, 0, 26); b.use([0.8, 0, 0, 0], 0xd8a25c).cyl(0.135, 0.11, 'y', 0, 0.07, 0, 26, 0.008); b.use([0.45, 0, 0, 0], c).lathe([[0.137, 0.085], [0.142, 0.115], [0.134, 0.135], [0, 0.138]], 'y', 0, 0, 0, 26); for (let i = 0; i < 9; i++) b.ball(0.02, Math.cos((i / 9) * 6.283) * 0.128, 0.088, Math.sin((i / 9) * 6.283) * 0.128, 8, 1, 1.4, 1); for (let i = 0; i < 6; i++) b.use([0.3, 0, 0, 0], 0xcf2b38).ball(0.02, Math.cos((i / 6) * 6.283) * 0.09, 0.15, Math.sin((i / 6) * 6.283) * 0.09, 10); },
  cup: (b, c, _d, it) => { b.use([0.15, 0, 0, 0], it.id === 'leite' ? 0xf4f6f8 : 0xdfeef2).lathe([[0, 0], [0.055, 0], [0.06, 0.008], [0.068, 0.16], [0.064, 0.16], [0.057, 0.014], [0, 0.012]], 'y', 0, 0, 0, 20); b.use([0.2, 0, 0, 0], c).cyl(0.0635, 0.125, 'y', 0, 0.075, 0, 20, 0.003); if (it.id !== 'leite') { b.use([0.5, 0, 0, 0], 0xf2932a).cyl(0.034, 0.008, 'x', 0.062, 0.165, 0, 16, 0.002); b.use(S.plastic, 0xd8402e).bar([-0.03, 0.02, 0], [0.02, 0.25, -0.01], 0.006, 8); } },
  tnt: (b) => { for (const [x, z] of [[-0.036, 0.02], [0.036, 0.02], [0, -0.04]]) { b.use([0.7, 0, 0.05, 0], 0xb5281f).cyl(0.034, 0.26, 'y', x, 0.14, z, 16, 0.005); b.use([0.8, 0, 0, 0], 0xe4d3ae).cyl(0.022, 0.004, 'y', x, 0.271, z, 12, 0.001); } b.use([0.8, 0, 0, 0], 0x33302c).lathe([[0.074, 0.075], [0.077, 0.08], [0.077, 0.1], [0.074, 0.105]], 'y', 0, 0, -0.005, 20).lathe([[0.074, 0.18], [0.077, 0.185], [0.077, 0.205], [0.074, 0.21]], 'y', 0, 0, -0.005, 20); b.use([0.95, 0, 0, 0], 0xd9c59a).tube([[0, 0.27, -0.04], [0.02, 0.32, -0.03], [0.07, 0.33, 0], [0.09, 0.37, 0.01]], 0.006, 6, 4); },
  helmet: (b, c, d, it) => { b.use(armorSurf(it), c).lathe([[0.14, 0], [0.147, 0.01], [0.147, 0.09], ...dome(0.147, 0.09, 0.21, 7)], 'y', 0, 0, 0, 26); b.use(armorSurf(it), d).lathe([[0.146, 0.03], [0.156, 0.034], [0.156, 0.056], [0.146, 0.06]], 'y', 0, 0, 0, 26).box(0.026, 0.02, 0.3, 0, 0.198, 0, 0.008); b.use(S.leather, 0x4a2c1a).box(0.022, 0.09, 0.03, 0.135, -0.03, 0, 0.004).box(0.022, 0.09, 0.03, -0.135, -0.03, 0, 0.004); },
  vest: (b, c, d, it) => { const w = armorSurf(it); const ring = (y: number, a: number, q: number): P3[] => Array.from({ length: 18 }, (_, i) => { const t = (i / 18) * Math.PI * 2; return [Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** 0.7 * a, y, -Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** 0.8 * q]; }); b.use(w, c).loft([ring(0, 0.125, 0.075), ring(0.05, 0.13, 0.08), ring(0.16, 0.15, 0.092), ring(0.24, 0.145, 0.085), ring(0.3, 0.1, 0.06), ring(0.32, 0.07, 0.045)], 60); b.use(w, d).ball(0.058, 0.165, 0.255, 0, 14, 1, 0.8, 1).ball(0.058, -0.165, 0.255, 0, 14, 1, 0.8, 1).box(0.012, 0.23, 0.012, 0, 0.14, 0.092, 0.004); b.use(S.leather, 0x4a2c1a).loft([ring(0.02, 0.131, 0.081), ring(0.045, 0.134, 0.084)], 60); b.use(MET, 0xd9b44a).box(0.036, 0.03, 0.01, 0, 0.033, 0.084, 0.004); },
  pants: (b, c, d, it) => { const w = armorSurf(it); for (const s of [1, -1]) b.use(w, c).loft([[0, 0.052], [0.12, 0.056], [0.2, 0.066], [0.3, 0.074]].map(([y, r]) => Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return [s * (0.072 - (y / 0.3) * 0.012) + Math.cos(a) * r, y, -Math.sin(a) * r * 0.95] as P3; })), 60).use(w, d).ball(0.036, s * 0.07, 0.15, 0.045, 12, 1, 1.15, 0.6); b.use(S.leather, 0x4a2c1a).box(0.27, 0.04, 0.15, 0, 0.305, 0, 0.016); b.use(MET, 0xd9b44a).box(0.044, 0.034, 0.012, 0, 0.305, 0.076, 0.004); },
  boots: (b, c, d, it) => { const w = armorSurf(it); for (const s of [1, -1]) b.at(s * 0.08, 0, 0, () => { b.use(w, c).lathe([[0.05, 0.05], [0.052, 0.12], [0.06, 0.2], [0.05, 0.2]], 'y', 0, 0, -0.03, 16).ball(0.058, 0, 0.055, 0.035, 16, 0.95, 0.85, 1.6); b.use(S.rubber, 0x2b2624).box(0.11, 0.022, 0.21, 0, 0.011, 0.025, 0.009); b.use(w, d).lathe([[0.058, 0.185], [0.066, 0.19], [0.066, 0.212], [0.056, 0.215]], 'y', 0, 0, -0.03, 16); }); },
  wheel: (b) => { b.at(0, 0.17, 0, () => { b.use(S.rubber, 0x24262a).lathe([[0.1, -0.05], [0.155, -0.052], [0.17, -0.036], [0.17, 0.036], [0.155, 0.052], [0.1, 0.05]], 'z', 0, 0, 0, 28); for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; b.box(0.02, 0.012, 0.1, -Math.sin(a) * 0.17, Math.cos(a) * 0.17, 0, 0.003, 0, 0, a); } b.use(S.worn, 0xb9c1c8).lathe([[0.03, 0.03], [0.09, 0.035], [0.104, 0.048], [0.104, -0.048], [0.09, -0.035], [0.03, -0.03]], 'z', 0, 0, 0, 24); b.use(S.chrome, 0xd6dde2).cyl(0.03, 0.09, 'z', 0, 0, 0, 14, 0.006); for (let i = 0; i < 5; i++) b.use(S.steel, 0x70777d).cyl(0.007, 0.082, 'z', Math.cos(i * 1.2566) * 0.055, Math.sin(i * 1.2566) * 0.055, 0, 6, 0.002); }); },
  engine: (b, c) => { b.use(S.iron, 0x5d646a).box(0.24, 0.14, 0.17, 0, 0.09, 0, 0.014); b.use(S.paint, c).box(0.2, 0.05, 0.12, 0, 0.185, 0, 0.014); for (let i = 0; i < 5; i++) b.use(S.steel, 0x8c949a).box(0.012, 0.1, 0.19, -0.08 + i * 0.04, 0.09, 0, 0.003); b.use(S.rubber, 0x26282c).cyl(0.05, 0.016, 'x', 0.135, 0.08, 0.03, 18, 0.004).cyl(0.03, 0.016, 'x', 0.135, 0.15, -0.04, 16, 0.004); b.use(S.chrome, 0xc9d0d5).tube([[-0.06, 0.12, 0.09], [-0.06, 0.13, 0.13], [-0.12, 0.13, 0.15], [-0.18, 0.12, 0.15]], 0.014, 9, 4); },
  steering: (b) => { b.at(0, 0.16, 0, () => { const p: P3[] = []; for (let i = 0; i <= 28; i++) p.push([Math.cos((i / 28) * 6.2832) * 0.14, Math.sin((i / 28) * 6.2832) * 0.14, 0]); b.use(S.leather, 0x2a2624).tube(p, 0.015, 10, 1); b.use(S.worn, 0x9aa2a9).box(0.25, 0.024, 0.01, 0, 0, -0.008, 0.004).box(0.024, 0.13, 0.01, 0, -0.065, -0.008, 0.004); b.use(S.plastic, 0x33373c).cyl(0.038, 0.024, 'z', 0, 0, 0, 18, 0.006); }, -0.35); },
  seat: (b, c) => { b.use(S.leather, c).box(0.24, 0.07, 0.24, 0, 0.06, 0, 0.028).box(0.24, 0.27, 0.06, 0, 0.21, -0.11, 0.028, -0.14).box(0.14, 0.07, 0.05, 0, 0.375, -0.13, 0.022, -0.14); b.use(S.iron, 0x4c5259).box(0.2, 0.024, 0.2, 0, 0.012, 0, 0.004); },
  chassis: (b, c) => { for (const s of [1, -1]) b.use(S.paintMatte, c).box(0.04, 0.045, 0.44, s * 0.09, 0.05, 0, 0.006); for (const z of [-0.18, -0.02, 0.16]) b.use(S.iron, 0x50575d).box(0.2, 0.032, 0.03, 0, 0.05, z, 0.004); b.use(S.steel, 0x848c92).cyl(0.012, 0.34, 'x', 0, 0.035, 0.14, 10, 0.002).cyl(0.012, 0.34, 'x', 0, 0.035, -0.14, 10, 0.002); },
  rotor: (b, c) => { b.at(0, 0.18, 0, () => { for (let i = 0; i < 3; i++) b.at(0, 0, 0, () => b.use(S.paint, c).surf((u, v) => [(u - 0.5) * (0.055 + 0.03 * Math.sin(v * 3)), 0.03 + v * 0.15, (u - 0.5) * 0.035 * (1 - v * 0.6)], 4, 8, { two: 0.006, crease: 60 }), 0, 0, (i * Math.PI * 2) / 3); b.use(S.chrome, 0xc9d0d5).lathe([[0.036, -0.02], [0.036, 0.012], [0.022, 0.04], [0, 0.052]], 'z', 0, 0, 0, 18); }); },
  hull: (b, c) => { const r = (z: number, w: number, y: number): P3[] => [[-w, 0.14, z], [w, 0.14, z], [w * 0.85, 0.07 + y * 0.5, z], [w * 0.35, y, z], [-w * 0.35, y, z], [-w * 0.85, 0.07 + y * 0.5, z]]; b.use(S.paint, c).loft([r(-0.24, 0.1, 0.03), r(-0.1, 0.12, 0), r(0.08, 0.115, 0.005), r(0.2, 0.06, 0.05), r(0.27, 0.006, 0.12)], 28); b.use(WOOD, 0x9a6a3a).box(0.2, 0.012, 0.05, 0, 0.143, -0.05, 0.003).box(0.17, 0.012, 0.05, 0, 0.143, 0.08, 0.003); },
  bucket: (b, c) => { b.use(S.paint, c).loft([[-0.09, 0.02, 0.2], [0.11, 0, 0.22]].map(([z, y, h]) => [[-0.17, y, z], [0.17, y, z], [0.17, h, z + 0.03], [-0.17, h, z + 0.03]] as P3[]), 20); for (let i = 0; i < 5; i++) b.use(S.worn, 0xb6bec4).box(0.026, 0.022, 0.06, -0.14 + i * 0.07, 0.012, 0.15, 0.004); },
  tracks: (b) => { b.use(S.rubber, 0x2a2c30).plate([[-0.16, 0.02], [0.16, 0.02], [0.21, 0.07], [0.2, 0.13], [0.15, 0.16], [-0.15, 0.16], [-0.2, 0.13], [-0.21, 0.07]], 0.09, 0, 0, 0, 0.008); for (let i = 0; i < 9; i++) b.box(0.016, 0.014, 0.1, -0.15 + i * 0.0375, 0.013, 0, 0.003).box(0.016, 0.014, 0.1, -0.14 + i * 0.035, 0.166, 0, 0.003); for (const x of [-0.13, 0, 0.13]) b.use(S.steel, 0x9aa2a9).cyl(0.038, 0.1, 'z', x, 0.075, 0, 18, 0.006); },
  fork: (b, c) => { for (const s of [1, -1]) b.use(S.steel, 0x6d757b).box(0.03, 0.3, 0.018, s * 0.07, 0.17, 0, 0.003).box(0.04, 0.014, 0.26, s * 0.07, 0.015, 0.13, 0.004); for (const y of [0.1, 0.24]) b.use(S.paint, c).box(0.24, 0.034, 0.022, 0, y, -0.012, 0.004); },
  kit: (b, c) => { b.use(WOOD, 0xa87642).box(0.3, 0.18, 0.22, 0, 0.09, 0, 0.006); for (const x of [-0.13, 0.13]) b.use(WOOD, 0x7a5230).box(0.03, 0.19, 0.23, x, 0.095, 0, 0.004); b.use(S.paintMatte, c).box(0.13, 0.09, 0.006, 0, 0.1, 0.113, 0.002).box(0.31, 0.02, 0.06, 0, 0.185, 0, 0.004); },
};
/** item do Mundo que já tem modelo pronto no kit das Noites */
const CAMP: Partial<Record<Shape, string>> = { stick: 'twig', fiber: 'fiber', ore: 'coal', seed: 'seed', pebble: 'stone', fruit: 'apple', berry: 'berry', mush: 'mush', carrot: 'carrot', pumpkin: 'pumpkin', pie: 'pie', salad: 'salad', bowl: 'soup', skewer: 'skewer', drop: 'sap' };

/* ------------------------------ blocos ------------------------------ */
let bm: BlockMaterials | null = null;
const LAYER = [0, 1, 2];
function blockObj(d: BlockDef): THREE.Group {
  const g = new THREE.Group();
  bm ??= createBlockMaterials(true, true);
  const ids = new Uint16Array(VOL);
  const m = (CS >> 1) + PAD;
  ids[m + P * (m + P * m)] = d.num;
  const r = meshChunk({ ids, meta: new Uint8Array(VOL), terr: null, terrId: null, ox: 0, oy: 0, oz: 0, opt: { bevel: true, smooth: 0, ao: false, greedy: false } });
  for (const i of LAYER) {
    const q = r.groups[i];
    if (!q) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(q.pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(q.nrm, 3, true));
    geo.setAttribute('color', new THREE.BufferAttribute(q.col, 3, true));
    geo.setAttribute('buv', new THREE.BufferAttribute(q.uv, 2));
    geo.setAttribute('bmat', new THREE.BufferAttribute(q.mat, 2));
    geo.setIndex(new THREE.BufferAttribute(q.idx, 1));
    const me = new THREE.Mesh(geo, bm.list[i]);
    me.position.set(-(CS >> 1) - 0.5, -(CS >> 1), -(CS >> 1) - 0.5);
    g.add(me);
  }
  return g;
}

/* ------------------------------ montagem ------------------------------ */
let paintMat: THREE.MeshStandardMaterial | null = null;
const cache = new Map<string, { geo: THREE.BufferGeometry; mat: THREE.Material } | null>();
const toolBand = (it: ItemDef) => hex(TOOL_TIERS[(it.tier ?? 1) - 1]?.col, 0xc23b2e);

function solidOf(it: ItemDef): { geo: THREE.BufferGeometry; mat: THREE.Material } | null {
  const k = it.id;
  let o = cache.get(k);
  if (o !== undefined) return o;
  const s = it.ic.s;
  const T = it.tool;
  paintMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 });
  const piece = it.place ? PDEFS.get(it.place) : undefined;
  if (T && TOOLS.has(T)) o = { geo: geom((b) => tool(b, T as ToolModel, toolBand(it), TOOL_TIERS[(it.tier ?? 1) - 1]?.head), undefined, 0.002).translate(0, -0.12, 0) as THREE.BufferGeometry, mat: solidMat() };
  else if (gun.has(s) && T) o = { geo: geom(s === 'rod' ? rod : s === 'sling' ? sling : boomer, undefined, 0.002), mat: solidMat() };
  else if (piece) o = { geo: piece.geo(), mat: paintMat };
  else if (DRAW[s]) o = { geo: geom((b) => DRAW[s]!(b, tone(it.ic.c, 0.86), tone(it.ic.c2 ?? it.ic.c, 0.86), it), undefined, 0.002), mat: solidMat() };
  else {
    const q = CAMP[s] ? campItem(CAMP[s]!) : null;
    o = q ? { geo: q, mat: paintMat } : null;
  }
  cache.set(k, o);
  return o;
}

/** modelo do item, no tamanho natural do desenho; null = item desconhecido. `pose` vira para a figurinha */
export function itemObject(id: string, pose = false): THREE.Group | null {
  const it = ITEM.get(id);
  if (!it) return null;
  const g = new THREE.Group();
  const bd = !it.place && !it.tool ? blockForItem(id) : null;
  if (bd) g.add(blockObj(bd));
  else {
    const o = solidOf(it) ?? solidOf({ ...it, id: id + '#kit', ic: { ...it.ic, s: 'kit' } });
    if (!o) return null;
    const m = new THREE.Mesh(o.geo, o.mat);
    if (pose) {
      if (it.tool) m.rotation.set(0.1, -0.55, -0.62);
      else if (it.tool === undefined && it.place === undefined && (it.ic.s === 'leaf' || it.ic.s === 'feather')) m.rotation.set(0.75, 0.3, -0.35);
    }
    g.add(m);
  }
  return g;
}
/** modelo encaixado na mão ou no chão: `size` = maior lado em metros (ferramenta fica no tamanho real) */
export function itemHeld(id: string, size: number): THREE.Group | null {
  const it = ITEM.get(id);
  const o = itemObject(id);
  if (!o || !it) return null;
  if (it.tool) return o;
  const b = new THREE.Box3().setFromObject(o);
  const s = b.getSize(new THREE.Vector3());
  const k = size / Math.max(s.x, s.y, s.z, 0.01);
  const w = new THREE.Group();
  o.scale.setScalar(k);
  o.position.set((-(b.min.x + b.max.x) / 2) * k, -b.min.y * k, (-(b.min.z + b.max.z) / 2) * k);
  w.add(o);
  return w;
}

defineThumbs('mundo', 1, (id) => itemObject(id, true));
/** <img> da figurinha 3D do item (desenhada uma vez, ver ui/itemthumb) */
export const itemImg = (id: string, size = 36): string => (ITEM.has(id) ? itemThumb('mundo', id, size) : '');

/** solta a memória da placa de vídeo ao sair do Mundo */
export function disposeItemObjects(): void {
  bm?.dispose();
  bm = null;
  paintMat?.dispose();
  paintMat = null;
  for (const o of cache.values()) o?.geo.dispose();
  cache.clear();
}
