/* ============================================================
 *  VÔLEI BLOOP — pisos: textura ladrilhável assada em canvas (cor + relevo), física e poeira de cada um.
 * ============================================================ */
import * as THREE from 'three';
import type { FloorPhys } from '../sim/ball';

export type FloorId = 'sand' | 'wood' | 'synth' | 'grass' | 'clay' | 'stone' | 'snow' | 'tile' | 'carpet' | 'plank' | 'asphalt' | 'dust' | 'ice' | 'metal' | 'candy' | 'cork';
export interface FloorDef {
  phys: FloorPhys;
  /** metros por repetição, rugosidade, relevo */
  m: number;
  rough: number;
  nrm: number;
  dust: string;
  /** partícula do quique/passo */
  puff: number;
  /** som do pé e do quique */
  snd: 'soft' | 'hard' | 'hollow';
  /** linhas pintadas ou fita/corda */
  tape: boolean;
}
const F = (bounce: number, grip: number, m: number, rough: number, nrm: number, dust: string, puff: number, snd: FloorDef['snd'], tape = false): FloorDef => ({ phys: { bounce, grip }, m, rough, nrm, dust, puff, snd, tape });
export const FLOORS: Record<FloorId, FloorDef> = {
  sand: F(0.32, 0.9, 3, 1, 1.1, '#e8cf9a', 9, 'soft', true),
  wood: F(1, 0.35, 3.2, 0.32, 0.25, '#ffffff', 2, 'hollow'),
  synth: F(1.02, 0.45, 2.2, 0.62, 0.35, '#ffffff', 2, 'hard'),
  grass: F(0.62, 0.7, 3, 1, 1, '#a8d070', 5, 'soft'),
  clay: F(0.8, 0.6, 3.4, 0.95, 0.7, '#d08a58', 7, 'soft'),
  stone: F(0.98, 0.5, 3.2, 0.8, 0.9, '#d8d4c8', 3, 'hard'),
  snow: F(0.3, 0.55, 3.4, 0.9, 0.8, '#ffffff', 10, 'soft', true),
  tile: F(1, 0.4, 2.4, 0.3, 0.5, '#ffffff', 2, 'hard'),
  carpet: F(0.8, 0.75, 1.6, 1, 0.7, '#f0e8ff', 2, 'soft'),
  plank: F(0.92, 0.45, 3.2, 0.75, 0.9, '#e8d0a8', 3, 'hollow'),
  asphalt: F(0.96, 0.6, 2.6, 0.95, 0.8, '#c8c8d0', 3, 'hard'),
  dust: F(0.7, 0.5, 4.5, 1, 1.1, '#cfd0da', 8, 'soft', true),
  ice: F(0.85, 0.15, 4, 0.12, 0.35, '#e0f6ff', 4, 'hard'),
  metal: F(1.05, 0.35, 2, 0.4, 0.8, '#c8d8e8', 3, 'hard'),
  candy: F(0.95, 0.55, 2.6, 0.45, 0.4, '#ffd6ec', 5, 'soft'),
  cork: F(0.9, 0.6, 1.8, 0.9, 0.6, '#d8b080', 2, 'soft'),
};
type N2 = (x: number, y: number) => number;
function vnoise(seed: number, per: number): N2 {
  const g = new Float32Array(per * per);
  let s = seed * 9301 + 49297;
  for (let i = 0; i < g.length; i++) g[i] = (s = (s * 16807) % 2147483647) / 2147483647;
  const a = (x: number, y: number) => g[(((y % per) + per) % per) * per + (((x % per) + per) % per)];
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    let fx = x - xi;
    let fy = y - yi;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const p = a(xi, yi) + (a(xi + 1, yi) - a(xi, yi)) * fx;
    const q = a(xi, yi + 1) + (a(xi + 1, yi + 1) - a(xi, yi + 1)) * fx;
    return p + (q - p) * fy;
  };
}
const n8 = vnoise(3, 8);
const n16 = vnoise(5, 16);
const n64 = vnoise(9, 64);
const n128 = vnoise(17, 128);
const fb = (u: number, v: number) => n8(u * 8, v * 8) * 0.5 + n16(u * 16, v * 16) * 0.28 + n64(u * 64, v * 64) * 0.22;
/** [luz 0..1, altura] por pixel */
const FN: Record<FloorId, (u: number, v: number) => [number, number]> = {
  sand: (u, v) => {
    const r = Math.sin((v * 9 + n8(u * 8, v * 8) * 1.1) * 6.283) * 0.5 + 0.5;
    const g = n128(u * 128, v * 128);
    const p = fb(u, v);
    return [0.84 + (p - 0.5) * 0.16 + (g - 0.5) * 0.12 + r * 0.05, r * 0.28 * n8(u * 8 + 3, v * 8) + p * 0.55 + g * 0.1];
  },
  wood: (u, v) => {
    // tacos de quadra: réguas estreitas com emendas
    const a = u * 14;
    const k = Math.floor(a);
    const f = a - k;
    const off = ((k * 37) % 11) / 11;
    const b = v * 3 + off;
    const j = Math.floor(b);
    const e = b - j;
    const id = ((k * 53 + (j % 3) * 97) % 17) / 17;
    const g = n64(u * 64, v * 8 + id * 8) * 0.6 + n128(u * 128, v * 16) * 0.4;
    const seam = f < 0.03 || e < 0.006;
    return [seam ? 0.66 : 0.86 + id * 0.1 + (g - 0.5) * 0.14, seam ? -0.5 : 0];
  },
  synth: (u, v) => {
    const g = n128(u * 128, v * 128);
    return [0.95 + (g - 0.5) * 0.06, g * 0.18];
  },
  grass: (u, v) => {
    const s = n128(u * 128, v * 32) * 0.6 + n128(u * 64 + 9, v * 128) * 0.4;
    const p = fb(u, v);
    return [0.66 + s * 0.3 + (p - 0.5) * 0.22, s * 0.7 + p * 0.3];
  },
  clay: (u, v) => {
    const p = fb(u, v);
    const g = n128(u * 128, v * 128);
    return [0.88 + (p - 0.5) * 0.2 + (g - 0.5) * 0.1, p * 0.4 + g * 0.12];
  },
  stone: (u, v) => {
    const y = v * 5;
    const r = Math.floor(y);
    const x = u * 4 + (r % 2) * 0.5;
    const c = Math.floor(x);
    const e = Math.min(x - c, 1 - (x - c), (y - r) * 0.8, (1 - (y - r)) * 0.8);
    const id = (((c % 4) * 31 + r * 57) % 13) / 13;
    const p = fb(u, v);
    return e < 0.035 ? [0.58, -0.7] : [0.8 + id * 0.12 + (p - 0.5) * 0.18, Math.min(0.4, e * 3) + p * 0.35];
  },
  snow: (u, v) => {
    const p = fb(u, v);
    const g = n128(u * 128, v * 128);
    return [0.94 + (p - 0.5) * 0.1 + (g > 0.93 ? 0.06 : 0), p * 0.7 + g * 0.05];
  },
  tile: (u, v) => {
    const x = u * 4;
    const y = v * 4;
    const e = Math.min(x % 1, 1 - (x % 1), y % 1, 1 - (y % 1));
    const id = ((Math.floor(x) * 7 + Math.floor(y) * 13) % 10) / 10;
    return e < 0.022 ? [0.74, -0.6] : [0.95 - id * 0.05, Math.min(0.3, e * 3)];
  },
  carpet: (u, v) => {
    const g = n128(u * 128, v * 128);
    const w = Math.sin(u * 402) * Math.sin(v * 402);
    return [0.86 + g * 0.1 + w * 0.05, g * 0.5 + w * 0.2];
  },
  plank: (u, v) => {
    const x = u * 8;
    const k = Math.floor(x);
    const f = x - k;
    const id = ((k * 53) % 17) / 17;
    const g = n64(u * 64, v * 8 + id * 8) * 0.55 + n128(u * 128, v * 16) * 0.45;
    const nail = Math.abs(((v * 2 + id) % 1) - 0.5) < 0.008 && Math.abs(f - 0.5) > 0.3 && Math.abs(f - 0.5) < 0.36;
    return f < 0.045 ? [0.4, -1] : [nail ? 0.4 : 0.74 + id * 0.16 + (g - 0.5) * 0.24, g * 0.35];
  },
  asphalt: (u, v) => {
    const g = n128(u * 128, v * 128);
    const p = fb(u, v);
    return [0.84 + (g - 0.5) * 0.28 + (p - 0.5) * 0.14, g * 0.6];
  },
  dust: (u, v) => {
    const p = fb(u, v);
    let c = 0;
    for (const [a, b, r] of [[0.22, 0.3, 0.09], [0.7, 0.62, 0.13], [0.55, 0.15, 0.05], [0.12, 0.8, 0.06], [0.86, 0.18, 0.07], [0.42, 0.85, 0.05]] as const) {
      const d = Math.hypot(u - a, v - b) / r;
      if (d < 1.25) c += d < 0.85 ? -0.5 : (1.25 - d) * 1.6;
    }
    return [0.84 + (p - 0.5) * 0.2 + c * 0.13, p * 0.4 + c];
  },
  ice: (u, v) => {
    const p = fb(u, v);
    const l = Math.abs(n8(u * 8, v * 8) - n16(u * 16 + 3, v * 16));
    const s = l < 0.012 ? 1 : 0;
    return [0.92 + (p - 0.5) * 0.12 + s * 0.07, -s * 0.4];
  },
  metal: (u, v) => {
    const x = (u * 12) % 1;
    const y = (v * 12) % 1;
    const o = (Math.floor(u * 12) + Math.floor(v * 12)) % 2;
    const d = o ? Math.hypot((x - 0.5) * 2.6, (y - 0.5) * 0.9) : Math.hypot((x - 0.5) * 0.9, (y - 0.5) * 2.6);
    const e = Math.min((u * 2) % 1, (v * 2) % 1);
    const up = d < 0.42 ? 1 : 0;
    return e < 0.012 ? [0.55, -0.6] : [0.82 + up * 0.14 + (n64(u * 64, v * 64) - 0.5) * 0.08, up * 0.6];
  },
  candy: (u, v) => {
    const a = (u + v) * 4;
    const f = a - Math.floor(a);
    const g = n16(u * 16, v * 16);
    return [(f < 0.5 ? 1 : 0.86) + (g - 0.5) * 0.05, 0];
  },
  cork: (u, v) => {
    const g = n64(u * 64, v * 64);
    const p = n16(u * 16, v * 16);
    return [0.82 + (g - 0.5) * 0.34 + (p - 0.5) * 0.12, g * 0.4];
  },
};
const cache = new Map<string, { map: THREE.CanvasTexture; normal: THREE.CanvasTexture }>();
export function floorTex(id: FloorId, size: number): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const key = id + size;
  const hit = cache.get(key);
  if (hit) return hit;
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    return c;
  };
  const a = mk();
  const b = mk();
  const xa = a.getContext('2d')!;
  const xb = b.getContext('2d')!;
  const A = xa.createImageData(size, size);
  const B = xb.createImageData(size, size);
  const h = new Float32Array(size * size);
  const fn = FN[id];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [l, z] = fn(x / size, y / size);
      const i = y * size + x;
      h[i] = z;
      A.data[i * 4] = A.data[i * 4 + 1] = A.data[i * 4 + 2] = Math.max(0, Math.min(255, l * 255));
      A.data[i * 4 + 3] = 255;
    }
  const at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 2;
      const dy = (at(x, y + 1) - at(x, y - 1)) * 2;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      B.data[i] = (-dx / l) * 127 + 128;
      B.data[i + 1] = (dy / l) * 127 + 128;
      B.data[i + 2] = (1 / l) * 127 + 128;
      B.data[i + 3] = 255;
    }
  xa.putImageData(A, 0, 0);
  xb.putImageData(B, 0, 0);
  const map = new THREE.CanvasTexture(a);
  map.colorSpace = THREE.SRGBColorSpace;
  const normal = new THREE.CanvasTexture(b);
  for (const t of [map, normal]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
  }
  const o = { map, normal };
  cache.set(key, o);
  return o;
}
export function disposeFloors(): void {
  for (const t of cache.values()) {
    t.map.dispose();
    t.normal.dispose();
  }
  cache.clear();
}
