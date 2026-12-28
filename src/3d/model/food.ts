/* ============================================================
 *  MODELAGEM — COMIDA: fruta, cogumelo, legume, assados, cumbuca, caneca, torta, espeto.
 *  Desenhada num Mb (material sólido único): base em y = 0, tamanho de coisa na mão (~0,3 m).
 *  A cor corre dentro da própria peça (fruta madura de um lado, casca de torta mais tostada na beira).
 * ============================================================ */
import * as THREE from 'three';
import { rnd } from './build';
import type { Surf } from './mats';
import type { Mb, P2, P3 } from './mb';

const SKIN: Surf = [0.3, 0, 0, 0];
const JUICY: Surf = [0.2, 0, 0, 0];
const FLESH: Surf = [0.55, 0, 0, 0];
const LEAF: Surf = [0.6, 0, 0, 0];
const CRUST: Surf = [0.82, 0, 0, 0];
const CLAY: Surf = [0.5, 0, 0.08, 0];
const WOOD: Surf = [0.75, 0, 0.1, 0];

const _a = new THREE.Color();
const mixTo = (c: THREE.Color, hex: number, k: number) => c.lerp(_a.setHex(hex), Math.max(0, Math.min(1, k)));
/** ondulação suave e repetível */
const wob = (x: number, y: number, z: number, s: number) => Math.sin(x * s + 1.3 * y * s + 0.7) * 0.5 + Math.sin(y * s * 1.7 - z * s * 1.1 + 2.1) * 0.3 + Math.sin(z * s * 2.3 + x * s * 0.9) * 0.2;
function tinted(b: Mb, f: Mb['tint'], fn: () => void): void {
  const o = b.tint;
  b.tint = f;
  fn();
  b.tint = o;
}
function bent(b: Mb, f: Mb['warp'], fn: () => void): void {
  const o = b.warp;
  b.warp = f;
  fn();
  b.warp = o;
}

/** folha com nervura e dobra no meio, saindo de (0,0,0) para +x */
function leaf(b: Mb, len: number, w: number, col: number, curl = 0.25): void {
  const n = b.lo ? 3 : 7;
  tinted(b, (x, _y, z, c) => mixTo(c, 0xdff0a0, 0.35 * Math.exp(-Math.abs(z) / (w * 0.07)) + 0.12 * (x / len)), () => {
    b.use(LEAF, col).surf(
      (u, v) => {
        const k = Math.sin(Math.PI * Math.pow(u, 0.75)) * (1 + 0.06 * Math.sin(u * 38));
        const z = (v - 0.5) * w * k;
        return [u * len, len * curl * Math.sin(u * 2.2) + Math.abs(z) * 0.55 - len * 0.25 * u * u, z] as P3;
      },
      n,
      b.lo ? 2 : 6,
      { two: 0.0015 },
    );
  });
}
/** fruta de revolução: perfil + gomos + cor que corre */
function fruit(b: Mb, prof: P2[], lobes: number, amp: number, surf: Surf, col: number, tint: Mb['tint'], seg = 28): void {
  bent(
    b,
    (v) => {
      const r = Math.hypot(v.x, v.z);
      if (r < 1e-4) return;
      const a = Math.atan2(v.z, v.x);
      const k = 1 + amp * Math.cos(a * lobes) * Math.min(1, r * 12) + 0.018 * wob(v.x, v.y, v.z, 14);
      v.x *= k;
      v.z *= k;
    },
    () => tinted(b, tint, () => b.use(surf, col).lathe(smooth(prof, b.lo ? 2 : 4), 'y', 0, 0, 0, seg)),
  );
}
/** passa uma curva pelos pontos do perfil */
function smooth(p: P2[], sub: number): P2[] {
  const c = new THREE.CatmullRomCurve3(p.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'centripetal');
  const n = (p.length - 1) * sub;
  return Array.from({ length: n + 1 }, (_, i) => {
    const q = c.getPoint(i / n);
    return [Math.max(0, q.x), q.y] as P2;
  });
}

export function apple(b: Mb): void {
  fruit(b, [[0, 0.028], [0.04, 0.008], [0.085, 0.012], [0.135, 0.075], [0.152, 0.155], [0.125, 0.235], [0.07, 0.262], [0.025, 0.243], [0, 0.222]], 5, 0.028, SKIN, 0xc21f1c, (x, y, z, c) => {
    const a = Math.atan2(z, x);
    mixTo(c, 0xe9b545, 0.75 * Math.max(0, Math.sin(a + 0.6)) ** 2 * (0.4 + y * 2.2) + 0.25 * Math.max(0, Math.sin(a * 23 + y * 9)) * Math.max(0, Math.sin(a + 0.9)));
    mixTo(c, 0x9c8a3a, 1 - Math.hypot(x, z) / 0.045);
  });
  b.use(WOOD, 0x5b3a20).tube([[0, 0.222, 0], [0.006, 0.27, 0.002], [0.026, 0.325, 0.004]], 0.0085, 7, 4);
  b.at(0.012, 0.29, 0, () => leaf(b, 0.15, 0.09, 0x4f9a35), 0, -0.5, 0.25);
}
export function pumpkin(b: Mb): void {
  fruit(b, [[0, 0.03], [0.07, 0.006], [0.17, 0.03], [0.225, 0.12], [0.2, 0.215], [0.11, 0.256], [0.04, 0.235], [0, 0.225]], 9, 0.055, [0.42, 0, 0, 0], 0xe0781a, (x, y, z, c) => {
    const a = Math.atan2(z, x);
    mixTo(c, 0x9a3f0c, 0.55 * Math.max(0, -Math.cos(a * 9)) ** 3);
    mixTo(c, 0xf2b64a, 0.35 * Math.max(0, wob(x, y, z, 22)));
    mixTo(c, 0x6f7a2a, 0.8 * Math.max(0, 1 - Math.hypot(x, z) / 0.07) * (y > 0.1 ? 1 : 0));
  }, 54);
  b.use(WOOD, 0x6d7a36).loft([0, 0.35, 0.7, 1].map((t) => Array.from({ length: b.lo ? 6 : 15 }, (_, i) => {
    const a = (-i / (b.lo ? 6 : 15)) * 6.283;
    const r = (0.042 - t * 0.02 + (t > 0.9 ? 0.006 : 0)) * (1 + 0.16 * Math.cos(a * 5));
    return [Math.cos(a) * r + t * t * 0.045, 0.225 + t * 0.095, Math.sin(a) * r] as P3;
  })), 50);
}
export function mushroom(b: Mb): void {
  tinted(b, (_x, y, z, c) => mixTo(c, 0xb89a6c, 0.6 * (1 - y / 0.06) + 0.15 * Math.sin(z * 300)), () => bent(b, (v) => (v.x += v.y * v.y * 0.5), () => b.use(FLESH, 0xf0e6d0).lathe(smooth([[0, 0], [0.048, 0.004], [0.052, 0.04], [0.036, 0.11], [0.034, 0.17], [0.045, 0.2]], 3), 'y', 0, 0, 0, 18)));
  b.at(0.018, 0, 0, () => {
    // saia e lamelas
    b.use(FLESH, 0xf4ecd8).lathe([[0.036, 0.142], [0.068, 0.122], [0.07, 0.126], [0.038, 0.152]], 'y', 0, 0, 0, 18);
    b.use(FLESH, 0xe4d3b0).lathe([[0, 0.2], [0.148, 0.183], [0.15, 0.186]], 'y', 0, 0, 0, 26);
    b.fine(() => {
      for (let i = 0; i < 30; i++) b.at(0, 0.186, 0, () => b.box(0.1, 0.016, 0.003, 0.092, 0, 0, 0, 0, 0, -0.1), 0, (i / 30) * 6.283, 0);
    });
    tinted(b, (x, y, z, c) => (mixTo(c, 0x7c1010, 0.5 * (1 - (y - 0.18) / 0.06)), mixTo(c, 0xee5a30, 0.3 * wob(x, y, z, 30) + 0.25)), () => b.use(JUICY, 0xc42a1e).lathe(smooth([[0.146, 0.178], [0.162, 0.186], [0.158, 0.222], [0.12, 0.282], [0.06, 0.315], [0, 0.322]], 4), 'y', 0, 0, 0, 28));
    for (let i = 0; i < (b.lo ? 7 : 17); i++) {
      const a = i * 2.4;
      const t = 0.25 + (i / 17) * 1.02;
      const r = 0.155 * Math.sin(t);
      b.use(CRUST, 0xf7efdd).ball(0.008 + rnd(i) * 0.013, Math.cos(a) * r, 0.186 + 0.136 * Math.cos(t), Math.sin(a) * r, 7, 1, 0.55, 1);
    }
  });
}
export function carrot(b: Mb): void {
  b.at(0, 0.068, 0, () => {
    tinted(b, (x, y, z, c) => {
      mixTo(c, 0xa84c10, 0.7 * Math.max(0, Math.sin(y * 120 + Math.sin(Math.atan2(z, x) * 2) * 2.2)) ** 9);
      mixTo(c, 0xf7a94a, 0.3 * wob(x, y, z, 26) + 0.1);
      mixTo(c, 0x7a8a2c, (y - 0.385) / 0.03);
    }, () => bent(b, (v) => {
      const k = 1 - 0.05 * Math.max(0, Math.sin(v.y * 120 + Math.sin(Math.atan2(v.z, v.x) * 2) * 2.2)) ** 9;
      v.x = v.x * k + 0.03 * Math.sin(v.y * 6);
      v.z = v.z * k + 0.008 * Math.sin(v.y * 15);
    }, () => b.use([0.5, 0, 0, 0], 0xe8701a).lathe(smooth([[0, -0.03], [0.006, 0], [0.026, 0.1], [0.048, 0.24], [0.064, 0.36], [0.055, 0.4], [0.02, 0.408], [0, 0.4]], b.lo ? 2 : 9), 'y', 0, 0, 0, 20)));
    // rama: talos com folhinhas miúdas
    for (let i = 0; i < (b.lo ? 3 : 7); i++) {
      const a = i * 2.4;
      const s = 0.03 + rnd(i) * 0.05;
      const tip: P3 = [0.02 + Math.cos(a) * s * 1.8, 0.4 + 0.15 + rnd(i + 4) * 0.08, Math.sin(a) * s * 1.8];
      b.use(LEAF, i % 2 ? 0x4c8f34 : 0x5da23c).tube([[0.02, 0.395, 0], [0.02 + Math.cos(a) * s * 0.7, 0.47, Math.sin(a) * s * 0.7], tip], 0.0055, 5, 4);
      for (let k = 0; k < (b.lo ? 2 : 6); k++) {
        const t = 0.4 + k * 0.11;
        b.at(0.02 + (tip[0] - 0.02) * t, 0.395 + (tip[1] - 0.395) * t, tip[2] * t, () => leaf(b, 0.055, 0.03, 0x58a03a, 0.1), 0, k * 2.6 + a, 0.7);
      }
    }
  }, 0, 0, Math.PI / 2 - 0.06);
}
/** cacho de frutinhas silvestres com cabinho e folhas */
export function berries(b: Mb, col = 0xb5173f): void {
  const P: P3[] = [[-0.07, 0.066, 0.01], [0.066, 0.064, 0.035], [0, 0.062, -0.075], [0.005, 0.162, 0.0]];
  P.forEach(([x, y, z], i) =>
    b.at(x, y, z, () => {
      const n = b.lo ? 10 : 34;
      // framboesa: gominhos em volta de um miolo
      b.use(JUICY, col).ball(0.056, 0, 0, 0, 14, 1, 1.1, 1);
      for (let k = 0; k < n; k++) {
        const t = Math.acos(1 - (2 * (k + 0.5)) / n);
        const a = k * 2.39996;
        const s = 0.9 + rnd(k + i * 50) * 0.25;
        tinted(b, (_x, _y, _z, c) => mixTo(c, 0xef4a6e, rnd(k * 3 + i) * 0.6), () => b.use(JUICY, col).ball(0.0185 * s, Math.sin(t) * Math.cos(a) * 0.052, Math.cos(t) * 0.058, Math.sin(t) * Math.sin(a) * 0.052, 8));
      }
      for (let k = 0; k < 5; k++) b.at(0, 0.064, 0, () => leaf(b, 0.045, 0.022, 0x5c9a3c, 0.1), 0, k * 1.257, 0.05);
      b.use(LEAF, 0x5f7f38).tube([[0, 0.06, 0], [-x * 0.4, 0.13, -z * 0.4], [-x, 0.29 - y, -z]], 0.0045, 6, 4);
    }),
  );
  b.at(0, 0.285, 0, () => leaf(b, 0.16, 0.1, 0x4a8f37), 0, 0.5, 0.1);
  b.at(0, 0.285, 0, () => leaf(b, 0.14, 0.085, 0x5aa242), 0, 2.9, 0.15);
}
/** pernil assado, com osso e marca de grelha */
export function roastMeat(b: Mb, raw = false): void {
  b.at(0.05, 0.125, 0, () => {
    tinted(b, (x, y, z, c) => {
      mixTo(c, raw ? 0xe9a59a : 0xc9793a, 0.5 + wob(x, y, z, 24) * 0.7);
      if (!raw) mixTo(c, 0x2c1208, Math.max(0, Math.sin(x * 62 + z * 14)) ** 6 * (y > -0.02 ? 0.75 : 0.2));
      mixTo(c, raw ? 0xf3ddd0 : 0x5a2410, (x + 0.05) * -6);
    }, () => bent(b, (v) => {
      const k = 1 + 0.05 * wob(v.x, v.y, v.z, 17);
      const t = Math.max(0, -v.x / 0.2);
      v.y *= k * (1 - 0.62 * t * t);
      v.z *= k * (1 - 0.6 * t * t);
    }, () => b.use(raw ? [0.35, 0, 0, 0] : [0.32, 0, 0, 0], raw ? 0xb03a34 : 0x8a3c18).ball(0.17, 0, 0, 0, 30, 1.18, 0.72, 0.8)));
    b.use([0.55, 0, 0, 0], 0xeadfc6).tube([[-0.13, 0, 0], [-0.24, -0.008, 0.004], [-0.33, -0.012, 0]], 0.024, 12, 4);
    b.ball(0.034, -0.345, 0.014, 0.012, 14, 1, 0.9, 1).ball(0.032, -0.34, -0.034, -0.008, 14, 1, 0.9, 1);
  });
}
/** cumbuca de barro com beirada grossa; `inside` desenha o que boia */
function bowl(b: Mb, soup: number, inside: () => void): void {
  tinted(b, (x, y, z, c) => (mixTo(c, 0x5f3018, 0.35 * Math.max(0, wob(x, y, z, 20)) + (y < 0.02 ? 0.4 : 0)), mixTo(c, 0xe0c79a, Math.abs(y - 0.105) < 0.009 ? 0.8 : 0)), () => b.use(CLAY, 0x9c5a30).lathe(smooth([[0, 0.012], [0.068, 0.01], [0.075, 0], [0.09, 0.004], [0.145, 0.05], [0.182, 0.115], [0.186, 0.148], [0.176, 0.153], [0.166, 0.14]], b.lo ? 2 : 5).concat([[0.158, 0.118]]), 'y', 0, 0, 0, 36));
  tinted(b, (x, _y, z, c) => (mixTo(c, 0x000000, 0.22 * Math.max(0, (Math.hypot(x, z) - 0.12) / 0.05)), mixTo(c, 0xffe0a0, 0.28 * Math.max(0, wob(x, 0, z, 44)))), () => b.use([0.14, 0, 0, 0], soup).surf((u, v) => {
    const r = v * 0.172;
    return [Math.cos(u * 6.2832) * r, 0.127 + 0.0018 * Math.sin(r * 90) + (v > 0.98 ? 0.004 : 0), -Math.sin(u * 6.2832) * r] as P3;
  }, b.lo ? 12 : 32, b.lo ? 2 : 9));
  inside();
}
/** rodela de cenoura, naco de cogumelo, cubo de legume, salsinha */
function bits(b: Mb, kind: 'coin' | 'slice' | 'cube' | 'herb', col: number, n: number, seed: number): void {
  for (let i = 0; i < n; i++) {
    const a = seed + i * 2.4 + rnd(seed + i) * 0.7;
    const r = 0.035 + rnd(seed * 3 + i) * 0.09;
    const y = 0.128 + rnd(i + seed) * 0.006;
    b.at(Math.cos(a) * r, y, Math.sin(a) * r, () => {
      b.use(FLESH, col);
      if (kind === 'coin') {
        b.cyl(0.027, 0.013, 'y', 0, 0, 0, 18, 0.003);
        b.use(FLESH, 0xf6a94c).cyl(0.012, 0.0145, 'y', 0, 0, 0, 10, 0.001);
      } else if (kind === 'cube') b.box(0.036, 0.034, 0.036, 0, 0.004, 0, 0.007);
      else if (kind === 'slice') b.loft([-0.006, 0.006].map((z) => ([[-0.012, -0.022], [0.012, -0.022], [0.011, 0], [0.034, 0.003], [0.026, 0.026], [0, 0.036], [-0.026, 0.026], [-0.034, 0.003], [-0.011, 0]] as P2[]).map(([x, yy]) => [x, z, -yy] as P3)), 40);
      else for (let k = 0; k < 3; k++) b.at(0, 0.004, 0, () => leaf(b, 0.026, 0.02, col, 0.2), 0, k * 2.1, 0.1);
    }, (rnd(i * 7 + seed) - 0.5) * 0.5, a * 3, (rnd(i * 5 + seed) - 0.5) * 0.5);
  }
}
/** colher de pau encostada na beirada */
function spoon(b: Mb): void {
  b.at(0.095, 0.15, -0.05, () => {
    tinted(b, (x, y, z, c) => mixTo(c, 0x7a4a22, 0.35 * Math.max(0, wob(x * 5, y, z * 5, 26))), () => b.use(WOOD, 0xb98a52).tube([[-0.07, -0.045, 0], [0.02, 0.012, 0], [0.12, 0.075, 0], [0.19, 0.115, 0]], 0.0105, 9, 4));
    b.ball(0.013, 0.192, 0.116, 0, 9);
  }, 0, 0.45, 0);
}
export function stew(b: Mb): void {
  bowl(b, 0x8a421a, () => {
    bits(b, 'coin', 0xe8701a, 5, 1);
    bits(b, 'slice', 0xe8d6b4, 5, 2.2);
    bits(b, 'cube', 0xd9b45a, 4, 4.1);
    bits(b, 'herb', 0x4f9a35, 6, 5.3);
    spoon(b);
  });
}
export function soup(b: Mb): void {
  bowl(b, 0xe27a16, () => {
    // fio de creme em espiral e sementes tostadas
    b.use([0.25, 0, 0, 0], 0xfaf0d8).tube(Array.from({ length: b.lo ? 10 : 34 }, (_, i) => {
      const t = i / (b.lo ? 9 : 33);
      const a = t * 11;
      return [Math.cos(a) * (0.012 + t * 0.09), 0.1295, Math.sin(a) * (0.012 + t * 0.09)] as P3;
    }), 0.0055, 6, 2);
    for (let i = 0; i < 9; i++) b.use(CRUST, 0xd8b878).ball(0.012, Math.cos(i * 2.4) * (0.03 + i * 0.01), 0.132, Math.sin(i * 2.4) * (0.03 + i * 0.01), 8, 1.3, 0.35, 0.75);
    bits(b, 'herb', 0x4f9a35, 5, 3);
    spoon(b);
  });
}
export function salad(b: Mb): void {
  bowl(b, 0x9c2238, () => {
    for (let i = 0; i < (b.lo ? 6 : 13); i++) {
      const a = i * 2.4;
      const r = 0.02 + Math.sqrt(i / 13) * 0.115;
      const y = 0.142 + (0.12 - r) * 0.32;
      if (i % 3 === 0) b.at(Math.cos(a) * r, y, Math.sin(a) * r, () => {
        // gomo de maçã: polpa com casca de um lado
        const sec = (k: number): P3[] => {
          const w = Math.sin(0.25 + k * 2.64) * 0.034;
          return [[(k - 0.5) * 0.095, 0, -w * 0.6], [(k - 0.5) * 0.095, w * 0.95, 0], [(k - 0.5) * 0.095, 0, w * 0.6]];
        };
        tinted(b, (_x, yy, _z, c) => mixTo(c, 0xc21f1c, (0.007 - yy) * 200), () => b.use(FLESH, 0xf7ecc4).loft(Array.from({ length: b.lo ? 4 : 9 }, (_, k) => sec(k / (b.lo ? 3 : 8))), 60));
      }, rnd(i) - 0.2, a * 2, rnd(i + 9) * 0.5);
      else b.use(JUICY, i % 3 === 1 ? 0x4a2a78 : 0xb5173f).ball(0.022 + rnd(i) * 0.006, Math.cos(a) * r, y + 0.004, Math.sin(a) * r, 14);
    }
    b.at(0.01, 0.185, 0, () => (leaf(b, 0.075, 0.05, 0x56a83c), b.at(0, 0, 0, () => leaf(b, 0.065, 0.045, 0x6cba4c), 0, 2.4, 0.2)), 0, 0.6, 0.4);
  });
}
/** espeto de cogumelos tostados num graveto */
export function skewer(b: Mb): void {
  b.at(0, 0.075, 0, () => {
    b.use(WOOD, 0x8a5c34).tube([[-0.36, 0, 0.004], [-0.1, 0.006, -0.004], [0.14, -0.004, 0.004], [0.34, 0.004, 0]], 0.0105, 8, 5);
    b.use(FLESH, 0xe6cf9f).lathe([[0, 0.375], [0.0105, 0.335]], 'x', 0, 0, 0, 8);
    for (let i = 0; i < 4; i++) {
      const x = -0.16 + i * 0.125;
      b.at(x, 0, 0, () => {
        if (i % 2) {
          tinted(b, (_x, y, z, c) => mixTo(c, 0x2a1408, 0.75 * Math.max(0, Math.sin(z * 70 + y * 20)) ** 4), () => b.use([0.4, 0, 0, 0], 0xd87a22).cyl(0.052, 0.045, 'x', 0, 0, 0, 24, 0.009));
          b.use(FLESH, 0xf2ab54).cyl(0.022, 0.047, 'x', 0, 0, 0, 14, 0.001);
        } else {
          tinted(b, (_x, y, z, c) => (mixTo(c, 0x2a1408, 0.7 * Math.max(0, Math.sin(z * 66 - y * 12)) ** 4), mixTo(c, 0xe2b478, 0.3)), () => b.use([0.38, 0, 0, 0], 0x9a5a2a).lathe(smooth([[0, 0.062], [0.045, 0.05], [0.074, 0.012], [0.07, -0.006]], 4), 'x', 0, 0, 0, 24));
          b.use(FLESH, 0xe8d2a6).lathe([[0.07, -0.006], [0.028, -0.002], [0.026, -0.036], [0, -0.038]], 'x', 0, 0, 0, 18);
        }
      }, i * 1.1, 0, 0);
    }
  });
}
/** abóbora assada aberta, com miolo macio e casca tostada */
export function roastPumpkin(b: Mb): void {
  const G = (a: number) => 1 + 0.05 * Math.cos(a * 9);
  const ring = (r: number, y: number): P2 => [r, y];
  bent(b, (v) => {
    const k = G(Math.atan2(v.z, v.x));
    v.x *= k;
    v.z *= k;
  }, () => {
    tinted(b, (x, y, z, c) => (mixTo(c, 0x3a1606, 0.5 * Math.max(0, wob(x, y, z, 26)) + (0.03 - y) * 12), mixTo(c, 0x7a3208, 0.5 * Math.max(0, -Math.cos(Math.atan2(z, x) * 9)) ** 3)), () => b.use([0.4, 0, 0, 0], 0xc05a14).lathe(smooth([ring(0, 0.02), ring(0.08, 0.004), ring(0.18, 0.05), ring(0.21, 0.125), ring(0.203, 0.158)], 4), 'y', 0, 0, 0, 54));
    tinted(b, (x, y, z, c) => (mixTo(c, 0x8a3c08, 0.75 * Math.max(0, wob(x, y, z, 32)) + (y > 0.15 ? 0.35 : 0)), mixTo(c, 0xffd070, 0.25)), () => b.use(JUICY, 0xf08a1c).lathe(smooth([ring(0.203, 0.158), ring(0.17, 0.158), ring(0.14, 0.1), ring(0.07, 0.066), ring(0, 0.062)], 4), 'y', 0, 0, 0, 54));
  });
  for (let i = 0; i < (b.lo ? 6 : 16); i++) b.use(CRUST, 0xe6cf98).ball(0.015, Math.cos(i * 2.4) * (0.02 + i * 0.006), 0.073 + i * 0.0012, Math.sin(i * 2.4) * (0.02 + i * 0.006), 9, 1.3, 0.4, 0.75);
  // manteiga derretendo
  b.use([0.16, 0, 0, 0], 0xf7d765).lathe(smooth([[0.055, 0.074], [0.045, 0.082], [0, 0.083]], 3), 'y', 0.01, 0, 0.01, 16).box(0.05, 0.03, 0.046, 0.01, 0.093, 0.008, 0.009, 0.1, 0.5, 0.08);
}
/** caneca esmaltada, borda escura e lascada; `cream` = marshmallow e chocolate */
export function mug(b: Mb, enamel: number, drink: number, cream: boolean): void {
  b.use([0.24, 0, 0.09, 0], enamel).lathe(smooth([[0, 0.008], [0.082, 0.006], [0.09, 0], [0.098, 0.012], [0.1, 0.09], [0.1, 0.184]], b.lo ? 2 : 4), 'y', 0, 0, 0, 34).lathe([[0.093, 0.184], [0.092, 0.1]], 'y', 0, 0, 0, 34);
  b.use([0.3, 0.3, 0.1, 0], 0x23303c).lathe([[0.1, 0.18], [0.104, 0.186], [0.1, 0.192], [0.094, 0.191], [0.0925, 0.182]], 'y', 0, 0, 0, 34);
  b.use([0.24, 0, 0.09, 0], enamel).tube([[0.095, 0.155, 0], [0.142, 0.158, 0], [0.165, 0.11, 0], [0.148, 0.055, 0], [0.097, 0.042, 0]], 0.0125, 10, 5);
  b.fine(() => {
    // salpicos do esmalte
    for (let i = 0; i < 46; i++) {
      const a = i * 2.4;
      b.use([0.3, 0, 0, 0], 0x23303c).ball(0.0022 + rnd(i) * 0.0028, Math.cos(a) * 0.0995, 0.02 + rnd(i + 70) * 0.15, Math.sin(a) * 0.0995, 5);
    }
  });
  tinted(b, (x, _y, z, c) => (mixTo(c, 0x000000, 0.3 * Math.max(0, (Math.hypot(x, z) - 0.07) / 0.022)), mixTo(c, 0xffe2b0, 0.22 * Math.max(0, wob(x, 0, z, 60)))), () => b.use([0.1, 0, 0, 0], drink).surf((u, v) => [Math.cos(u * 6.2832) * v * 0.0935, 0.164, -Math.sin(u * 6.2832) * v * 0.0935] as P3, b.lo ? 12 : 28, b.lo ? 2 : 5));
  if (cream) for (let i = 0; i < 6; i++) b.at(Math.cos(i * 1.25) * (i ? 0.045 : 0), 0.172 + rnd(i) * 0.006, Math.sin(i * 1.25) * (i ? 0.045 : 0), () => tinted(b, (_x, y, _z, c) => mixTo(c, 0xc98d50, (y - 0.004) * 45), () => b.use([0.75, 0, 0, 0], i % 3 === 1 ? 0xf7c9cf : 0xfdf6ea).cyl(0.0185, 0.03, 'y', 0, 0, 0, 14, 0.006)), rnd(i + 3) - 0.5, i, rnd(i + 5) * 1.2);
  else {
    b.at(0.02, 0.166, 0.02, () => leaf(b, 0.055, 0.032, 0x4f9a35, 0.06), 0, 1, 0);
    b.at(-0.01, 0.166, -0.02, () => leaf(b, 0.045, 0.028, 0x69b04a, 0.06), 0, 3.6, 0);
    b.use(JUICY, 0xb5173f).ball(0.016, -0.03, 0.166, 0.03, 12).ball(0.015, 0.042, 0.166, -0.032, 12);
  }
}
/** torta de treliça, beirada beliscada e recheio brilhando */
export function pie(b: Mb, fill = 0xa31a2c): void {
  b.use([0.35, 0.75, 0.15, 0], 0x9aa2a8).lathe([[0, 0.004], [0.15, 0.004], [0.155, 0], [0.16, 0.004], [0.196, 0.062], [0.212, 0.064], [0.212, 0.068], [0.19, 0.066]], 'y', 0, 0, 0, 40);
  tinted(b, (x, y, z, c) => (mixTo(c, 0xffc46a, 0.25 * Math.max(0, wob(x, y, z, 50)))), () => b.use([0.14, 0, 0, 0], fill).lathe(smooth([[0.186, 0.066], [0.12, 0.084], [0, 0.09]], 4), 'y', 0, 0, 0, 32));
  const toast = (x: number, y: number, z: number, c: THREE.Color) => (mixTo(c, 0x8a4516, 0.55 * Math.max(0, wob(x, y, z, 34)) + Math.max(0, y - 0.088) * 9), void 0);
  tinted(b, toast, () => {
    // tiras trançadas (sobe e desce)
    const n = 5;
    for (let d = 0; d < 2; d++)
      for (let i = 0; i < n; i++) {
        const o = (i - (n - 1) / 2) * 0.066;
        const h = Math.sqrt(Math.max(0, 0.186 * 0.186 - o * o));
        const m = b.lo ? 6 : 22;
        const sec: P3[][] = [];
        for (let k = 0; k <= m; k++) {
          const t = -h + (2 * h * k) / m;
          const y = 0.094 + (1 - (t * t + o * o) / 0.0346) * 0.012 + (b.lo ? d * 0.004 : 0.0055 * Math.cos((t / 0.066) * Math.PI + (i + d) * Math.PI));
          const q: P2[] = [[-0.016, -0.005], [-0.012, 0.005], [0.012, 0.005], [0.016, -0.005]];
          sec.push(q.map(([w, yy]) => (d ? [t, y + yy, o + w] : [o - w, y + yy, t]) as P3));
        }
        b.use(CRUST, 0xdda253).loft(sec, 60);
      }
    // beirada beliscada
    const m = b.lo ? 24 : 96;
    bent(b, (v) => {
      const a = Math.atan2(v.z, v.x);
      const k = 1 + 0.03 * Math.cos(a * 26);
      v.x *= k;
      v.z *= k;
      v.y += 0.004 * Math.cos(a * 26);
    }, () => b.use(CRUST, 0xd69a4c).lathe(smooth([[0.176, 0.07], [0.178, 0.094], [0.194, 0.104], [0.212, 0.092], [0.212, 0.072], [0.19, 0.066]], b.lo ? 1 : 3), 'y', 0, 0, 0, m));
  });
}
/** banquete: tábua com torta, pernil, legumes e fruta */
export function feast(b: Mb): void {
  b.use(WOOD, 0x9a6a3c).box(0.62, 0.03, 0.42, 0, 0.015, 0, 0.01);
  for (let i = 0; i < 3; i++) b.use(WOOD, 0x6b4524).box(0.62, 0.002, 0.004, 0, 0.0305, -0.1 + i * 0.1, 0);
  const put = (x: number, z: number, s: number, ry: number, f: (b: Mb) => void) => bent(b, null, () => scaled(b, s, x, 0.03, z, ry, f));
  put(-0.14, -0.04, 0.72, 0.3, (q) => roastMeat(q));
  put(0.17, -0.06, 0.62, 0, (q) => pie(q));
  put(0.03, 0.13, 0.5, 0.2, carrot);
  put(-0.2, 0.13, 0.5, 0, apple);
  put(-0.09, 0.15, 0.42, 0, mushroom);
  put(0.23, 0.14, 0.45, 0.8, (q) => berries(q));
}
/** roda `f` menor: a escala entra pela deformação (a normal continua certa) */
function scaled(b: Mb, s: number, x: number, y: number, z: number, ry: number, f: (b: Mb) => void): void {
  b.size(s, () => b.at(x / s, y / s, z / s, () => f(b), 0, ry, 0));
}
/** pomada de ervas: potinho de vidro fosco com pano amarrado */
export function balm(b: Mb): void {
  b.use([0.22, 0, 0, 0], 0x7fbf6a).lathe(smooth([[0, 0.004], [0.085, 0.002], [0.1, 0.02], [0.102, 0.1], [0.086, 0.13], [0.08, 0.15]], 4), 'y', 0, 0, 0, 28);
  tinted(b, (x, _y, z, c) => mixTo(c, 0xc94a44, Math.sin(x * 120) > 0.2 !== Math.sin(z * 120) > 0.2 ? 0.85 : 0), () => bent(b, (v) => {
    const r = Math.hypot(v.x, v.z);
    if (r > 0.086) v.y += 0.012 * Math.cos(Math.atan2(v.z, v.x) * 9) * ((r - 0.086) / 0.03);
  }, () => b.use(CRUST, 0xf6ecd8).lathe(smooth([[0, 0.176], [0.06, 0.172], [0.084, 0.156], [0.083, 0.146], [0.118, 0.118]], 5), 'y', 0, 0, 0, 54)));
  b.use(WOOD, 0xb89868).lathe([[0.083, 0.14], [0.09, 0.146], [0.083, 0.152]], 'y', 0, 0, 0, 24);
  b.use(FLESH, 0xf6ecd8).box(0.075, 0.055, 0.004, 0, 0.065, 0.101, 0.002);
  b.at(0, 0.055, 0.105, () => leaf(b, 0.05, 0.035, 0x3f8a34, 0.05), Math.PI / 2, 0, 0.9);
}
