/* ============================================================
 *  GARIMPO — o primeiro acampamento, modelado peça por peça: barraca de lona de um pano só, cais de tábua
 *  sobre estacas, mesa do comprador com toldo, barco de madeira (casco fechado, piso acima da linha d'água),
 *  roda de pedra com lenha e chaleira, canoa de tronco e remo.
 * ============================================================ */
import * as THREE from 'three';
import { part, lump, rpoly, type Mb, type P3 } from '../../../3d/model/mb';
import { S, type Surf } from '../../../3d/model/mats';
import { rnd, tone } from '../../../3d/model/build';

const CLOTH: Surf = [0.95, 0, 0.05, 0];
const ROPE: Surf = [0.96, 0, 0, 0];
const OLD: Surf = [0.86, 0, 0.24, 0.1];
const ROPE_C = 0xb79f74;

/** pedra arredondada irregular (rio), assentada: a metade de baixo entra no chão */
function stone(b: Mb, x: number, y: number, z: number, r: number, seed: number, color: number): void {
  const sx = 0.85 + rnd(seed) * 0.45;
  const sz = 0.85 + rnd(seed + 7) * 0.4;
  const sy = 0.62 + rnd(seed + 3) * 0.3;
  const ry = rnd(seed + 11) * 6;
  b.use([0.93, 0, 0.1, 0.12], color);
  b.surf(
    (u, v) => {
      const a = u * Math.PI * 2;
      const p = (v - 0.5) * Math.PI;
      const c = Math.cos(p);
      const n = 1 + lump(Math.cos(a) * c * 0.42 + seed, Math.sin(p) * 0.42, Math.sin(a) * c * 0.42) * 0.2;
      const X = Math.cos(a) * c * r * sx * n;
      const Z = Math.sin(a) * c * r * sz * n;
      return [x + X * Math.cos(ry) - Z * Math.sin(ry), y + Math.sin(p) * r * sy * n, z + X * Math.sin(ry) + Z * Math.cos(ry)];
    },
    b.lo ? 11 : 16,
    b.lo ? 8 : 10,
    { flip: true, crease: 70 },
  );
}
/** tora com casca e topo cortado, de `a` a `c`; `burn` = pontas queimadas */
function log(b: Mb, a: P3, c: P3, r: number, color = 0x5b4330, burn = false): void {
  const d = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
  const L = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
  b.at(a[0], a[1], a[2], () => {
    b.use([0.95, 0, 0.06, 0], color).lathe([[r * 0.98, 0], [r * 1.04, L * 0.2], [r * 0.96, L * 0.45], [r * 1.02, L * 0.72], [r * 0.95, L]], 'y', 0, 0, 0, 12, 0.2);
    for (const y of [0, L]) b.use([0.9, 0, 0, 0], burn ? 0x17110d : 0xc09a68).lathe(y ? [[r * 0.95, y - 0.001], [r * 0.6, y + 0.006], [0, y + 0.004]] : [[0, -0.004], [r * 0.6, -0.006], [r * 0.98, 0.001]], 'y', 0, 0, 0, 12);
    if (burn) b.use([1, 0, 0, 0], 0x1b1512).lathe([[r * 1.03, L * 0.62], [r * 1.06, L * 0.8], [r * 0.9, L + 0.002]], 'y', 0, 0, 0, 12);
  }, e.x, e.y, e.z);
}
/** corda com barriga entre dois pontos */
function rope(b: Mb, a: P3, c: P3, sag: number, r = 0.011): void {
  const pts: P3[] = [];
  for (let i = 0; i <= 6; i++) {
    const k = i / 6;
    pts.push([a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k - Math.sin(k * Math.PI) * sag, a[2] + (c[2] - a[2]) * k]);
  }
  b.use(ROPE, ROPE_C).tube(pts, r, 6, 3);
}
/** estaca/mourão de tora fina com topo chanfrado */
function pile(b: Mb, x: number, y0: number, y1: number, z: number, r: number, seed: number): void {
  const L = y1 - y0;
  const c = tone(0x6f563d, 0.85 + rnd(seed) * 0.3);
  b.use(OLD, c).lathe([[r * 1.06, y0], [r * 1.02, y0 + L * 0.4], [r * 0.97, y0 + L * 0.75], [r, y1 - 0.03], [r * 0.8, y1], [0, y1 + 0.004]], 'y', x, 0, z, 12, 0.25);
  // faixa molhada e limo na linha d'água
  b.use([0.6, 0, 0, 0], 0x33291c).lathe([[r * 1.075, y0], [r * 1.05, y0 + L * 0.35], [r * 1.02, y0 + L * 0.52]], 'y', x, 0, z, 12);
}

/* ------------------------------ barraca ------------------------------ */
/** barraca de lona em "A", um pano só da estaca à cumeeira; porta em +z com as abas amarradas para os lados */
export function buildTent(): THREE.Group {
  const L = 2.7;
  const W = 2.5;
  const H = 1.78;
  const COL = 0xc4772f;
  /** pano: u ao longo, v de −1 (chão) a +1 (chão) passando pela cumeeira */
  const cloth = (u: number, v: number): P3 => {
    const z = (u - 0.5) * L;
    const a = Math.abs(v);
    const s = Math.sign(v);
    const mid = Math.sin(u * Math.PI);
    // cumeeira cede no meio; a água do telhado faz barriga entre os mastros; a barra dobra no chão
    const ridge = H - 0.055 * mid;
    if (a > 0.93) {
      const k = (a - 0.93) / 0.07;
      return [s * (W / 2 + k * 0.13), 0.035 - k * 0.028 + 0.008 * Math.sin(u * 31), z];
    }
    const k = a / 0.93;
    const belly = Math.sin(k * Math.PI) * (0.05 + 0.045 * mid) + 0.006 * Math.sin(u * 40 + v * 9) * k;
    const nx = H / Math.hypot(H, W / 2);
    const ny = W / 2 / Math.hypot(H, W / 2);
    return [s * ((W / 2) * k - belly * nx), ridge * (1 - k) + 0.035 * k - belly * ny + 0.012 * (1 - k), z];
  };
  const g = part((b) => {
    b.use(CLOTH, COL);
    b.surf((u, v) => cloth(u, v * 2 - 1), b.lo ? 5 : 14, b.lo ? 10 : 30, { two: 0.012, crease: 60, flip: true });
    // fundo: mesmo contorno do pano (não sobra fresta) com uma dobra
    const back = (z: number, dir: number, col: number, inset: number) => {
      b.use(CLOTH, col);
      b.surf(
        (u, v) => {
          const s = u * 2 - 1;
          const e = cloth(z < 0 ? 0 : 1, s * 0.93);
          const y = e[1] - inset;
          return [e[0] * (1 - inset), Math.max(0.012, y * v), z + dir * (0.03 * Math.sin(v * Math.PI) * (1 - s * s) + 0.012 * Math.sin(u * 22) * (1 - v))];
        },
        b.lo ? 8 : 26,
        b.lo ? 3 : 8,
        { two: 0.01, crease: 60, flip: dir > 0 },
      );
    };
    back(-L / 2 + 0.004, 1, tone(COL, 0.86), 0.004);
    // abas da porta: nascem na cumeeira e vão amarradas ao mastro da lateral, em pregas
    for (const s of [1, -1]) {
      b.use(CLOTH, tone(COL, 1.08));
      b.surf(
        (u, v) => {
          const e = cloth(1, s * (0.02 + 0.93 * v));
          const w = 0.05 + 0.3 * Math.sin(Math.min(1, v * 1.18) * Math.PI * 0.62) * (v < 0.62 ? 1 : 1 - (v - 0.62) * 1.5);
          const f = Math.sin(u * 16 + v * 2) * 0.028 * (0.4 + v);
          return [e[0] - s * u * w * (0.25 + 0.75 * v), Math.max(0.02, e[1] - 0.012 - u * 0.03), L / 2 - 0.05 + Math.min(1, u * 4) * 0.062 + f * Math.min(1, u * 3) + u * 0.05];
        },
        b.lo ? 5 : 14,
        b.lo ? 5 : 14,
        { two: 0.01, crease: 60, flip: s < 0 },
      );
      const t = cloth(1, s * 0.6);
      if (!b.far) rope(b, [t[0] - s * 0.3, t[1] - 0.05, L / 2 + 0.07], [t[0] + s * 0.02, t[1] + 0.02, L / 2 + 0.03], 0.02, 0.012);
    }
    // costura reforçada na cumeeira e na barra
    b.use(CLOTH, tone(COL, 0.7));
    b.surf((u, v) => { const p = cloth(u, (v * 2 - 1) * 0.05); return [p[0], p[1] + 0.006, p[2]]; }, b.lo ? 4 : 12, 4, { crease: 60, flip: true });
    // piso de lona
    b.use([0.8, 0, 0.1, 0.1], 0x4c5a44).box(W - 0.1, 0.05, L - 0.06, 0, 0.035, 0, 0.012);
    // mastros e estacas
    for (const z of [L / 2 + 0.03, -L / 2 - 0.03]) {
      b.use(S.wood, 0x7d5d3c).lathe([[0.03, 0], [0.028, H], [0.014, H + 0.02], [0.012, H + 0.1], [0, H + 0.105]], 'y', 0, 0, z, 10);
      const e = Math.sign(z);
      rope(b, [0, H + 0.03, z], [0, 0.12, z + e * 1.25], 0.02);
      b.at(0, 0.06, z + e * 1.27, () => b.use(S.wood, 0x8a6a45).box(0.035, 0.3, 0.035, 0, 0, 0, 0.006), e * 0.35, 0, 0);
    }
    b.use(S.wood, 0x8a6a45).bar([0, H - 0.095, -L / 2 - 0.05], [0, H - 0.095, L / 2 + 0.05], 0.022, 10);
    if (!b.far)
      for (const s of [1, -1])
        for (const z of [-L / 2 + 0.12, -0.1, L / 2 - 0.12]) {
          rope(b, [s * (W / 2 + 0.1), 0.02, z], [s * (W / 2 + 0.32), 0.08, z], 0.005, 0.009);
          b.at(s * (W / 2 + 0.34), 0.05, z, () => b.use(S.wood, 0x8a6a45).box(0.03, 0.24, 0.03, 0, 0, 0, 0.005), 0, 0, -s * 0.4);
        }
    // dentro: esteira, saco de dormir enrolado na cabeceira, manta e lampião
    b.use([0.95, 0, 0.12, 0], 0x35506e).surf(
      (u, v) => {
        const x = -0.72 + v * 0.78;
        const e = Math.min(1, 6 * Math.min(u, 1 - u, v, 1 - v));
        return [x, 0.065 + 0.075 * Math.sqrt(e) + 0.008 * Math.sin(u * 26) * Math.sin(v * 9) * e, -1.15 + u * 1.95];
      },
      b.lo ? 6 : 20,
      b.lo ? 4 : 12,
      { crease: 70, flip: true },
    );
    b.use(CLOTH, 0xb9a98a).surf(
      (u, v) => {
        const e = Math.min(1, 5 * Math.min(u, 1 - u, v, 1 - v));
        return [-0.62 + v * 0.58, 0.13 + 0.12 * Math.sqrt(e), -1.12 + u * 0.36];
      },
      b.lo ? 5 : 12,
      b.lo ? 5 : 12,
      { crease: 70, flip: true },
    );
    b.use(CLOTH, 0x8c3a2c).surf(
      (u, v) => [-0.76 + v * 0.86, 0.08 + 0.075 * Math.min(1, 5 * Math.min(v, 1 - v)) + 0.018 * Math.sin(u * 17 + v * 5) * Math.sin(v * 6), -0.35 + u * 1.05 + 0.04 * Math.sin(v * 8)],
      b.lo ? 4 : 12,
      b.lo ? 5 : 16,
      { crease: 70, flip: true },
    );
    if (!b.far) backpack(b, 0.42, 0.06, -0.7, 0.3);
    lantern(b, 0.55, 0.06, 0.6);
  }, 34);
  return g;
}
/** mochila de lona com bolso, tampa e correias */
export function backpack(b: Mb, x: number, y: number, z: number, ry: number): void {
  b.at(x, y, z, () => {
    b.use(CLOTH, 0x5d6b41).box(0.36, 0.46, 0.22, 0, 0.23, 0, 0.07);
    b.use(CLOTH, 0x4a5633).box(0.37, 0.14, 0.24, 0, 0.42, 0.005, 0.05).box(0.26, 0.2, 0.07, 0, 0.15, 0.13, 0.03);
    b.use(S.leather, 0x5a3a22);
    for (const s of [1, -1]) b.box(0.028, 0.24, 0.008, s * 0.09, 0.34, 0.135, 0.003).tube([[s * 0.1, 0.42, -0.11], [s * 0.13, 0.3, -0.19], [s * 0.12, 0.1, -0.12]], 0.013, 6, 4);
    b.use(S.steel, 0xb8bcc0);
    for (const s of [1, -1]) b.box(0.036, 0.024, 0.008, s * 0.09, 0.27, 0.14, 0.003);
    b.use(CLOTH, 0xa06a3a).cyl(0.065, 0.4, 'x', 0, 0.52, 0, 14, 0.02);
  }, 0, ry, 0);
}
/** lampião de querosene */
export function lantern(b: Mb, x: number, y: number, z: number): void {
  b.at(x, y, z, () => {
    b.use([0.4, 0.6, 0.3, 0.05], 0x9c2f22).lathe([[0, 0], [0.075, 0], [0.078, 0.01], [0.075, 0.05], [0.04, 0.066], [0.032, 0.08], [0, 0.08]], 'y', 0, 0, 0, 18);
    b.lathe([[0.034, 0.2], [0.05, 0.215], [0.03, 0.24], [0.03, 0.265], [0, 0.27]], 'y', 0, 0, 0, 18);
    b.use([0.35, 0, 0, 0], 0xffd890, 0.9).lathe([[0.006, 0.085], [0.016, 0.105], [0.01, 0.14], [0, 0.155]], 'y', 0, 0, 0, 10);
    if (b.far) return;
    for (const s of [1, -1]) b.use(S.steel, 0x8d8f90).tube([[s * 0.06, 0.04, 0], [s * 0.072, 0.14, 0], [s * 0.045, 0.225, 0]], 0.005, 6, 4);
    b.tube([[-0.05, 0.225, 0], [-0.04, 0.33, 0], [0.04, 0.33, 0], [0.05, 0.225, 0]], 0.0035, 5, 4);
    b.glass(0xdfe8dc, 0.24).lathe([[0.03, 0.08], [0.05, 0.12], [0.046, 0.165], [0.03, 0.2]], 'y', 0, 0, 0, 18);
  });
}

/* ------------------------------ cais ------------------------------ */
/** y = 0 no tampo; começa em z = 0 (terra) e vai para −z (água). Largo na entrada (mesa do comprador), passarela até a ponta */
export const PIER = { wide: 3.3, deep: 2.5, walkX: -0.72, walkW: 1.7 };
export function buildPier(len: number, down: number): THREE.Group {
  const { wide, deep, walkX, walkW } = PIER;
  const WOOD = 0x8f7350;
  const g = new THREE.Group();
  const planks = (b: Mb, x: number, w: number, z0: number, z1: number, seed: number) => {
    const n = Math.max(1, Math.round((z1 - z0) / (b.far ? 0.9 : b.lo ? 0.36 : 0.18)));
    const d = (z1 - z0) / n;
    for (let i = 0; i < n; i++) {
      const s = seed + i * 3;
      const k = 0.74 + 0.4 * rnd(s);
      b.use([0.88, 0, 0.16 + rnd(s + 1) * 0.2, 0.06], tone(rnd(s + 5) > 0.72 ? 0x9b8a70 : WOOD, k));
      const cx = x + (rnd(s + 2) - 0.5) * 0.09;
      b.at(cx, -0.024 - 0.006 * rnd(s + 4), z0 + (i + 0.5) * d, () => b.box(w + rnd(s + 6) * 0.1, 0.046, d - 0.014, 0, 0, 0, b.lo ? 0 : 0.007), 0, (rnd(s + 8) - 0.5) * 0.018, (rnd(s + 9) - 0.5) * 0.008);
      // cabeças de prego
      if (!b.lo) for (const e of [1, -1]) b.use(S.iron, 0x3b3430).box(0.012, 0.004, 0.012, cx + e * (w / 2 - 0.13), 0.0, z0 + (i + 0.5) * d, 0);
    }
  };
  g.add(
    part((b) => {
      planks(b, 0, wide, -deep, 0, 1);
      planks(b, walkX, walkW, -len, -deep - 0.004, 90);
      // longarinas
      b.use(S.wood, 0x5d452f);
      for (const x of [-wide / 2 + 0.16, 0, wide / 2 - 0.16]) b.box(0.09, 0.16, deep, x, -0.13, -deep / 2, 0.01);
      for (const x of [walkX - walkW / 2 + 0.16, walkX + walkW / 2 - 0.16]) b.box(0.09, 0.16, len - deep + 0.2, x, -0.13, -(len + deep) / 2 + 0.1, 0.01);
      // estacas aos pares com travessa e escora em X
      const zs = [-0.25, -deep + 0.1];
      const m = Math.max(1, Math.round((len - deep) / 2.1));
      for (let i = 1; i <= m; i++) zs.push(-deep - ((len - deep - 0.12) * i) / m);
      zs.forEach((z, i) => {
        const wd = i < 2;
        const x0 = wd ? -wide / 2 + 0.1 : walkX - walkW / 2 - 0.02;
        const x1 = wd ? wide / 2 - 0.1 : walkX + walkW / 2 + 0.02;
        const tall = !wd && (i === zs.length - 1 || i % 2 === 0);
        pile(b, x0, -down, wd ? -0.05 : 0.86, z, 0.085, i * 5);
        pile(b, x1, -down, tall ? 0.52 : -0.05, z, 0.085, i * 5 + 2);
        b.use(S.wood, 0x5d452f).box(x1 - x0 + 0.14, 0.13, 0.07, (x0 + x1) / 2, -0.27, z + 0.11, 0.01);
        if (!b.far && !wd) {
          b.use(S.wood, 0x54402c).bar([x0, -0.4, z - 0.09], [x1, -Math.min(1.5, down - 0.2), z - 0.09], 0.032, 7).bar([x1, -0.4, z - 0.12], [x0, -Math.min(1.5, down - 0.2), z - 0.12], 0.032, 7);
        }
        // corda de amarração enrolada na cabeça das estacas altas
        if (tall && !b.lo) for (let k = 0; k < 3; k++) b.use(ROPE, ROPE_C).tube(Array.from({ length: 9 }, (_, q) => [x1 + Math.cos(q * 0.785) * 0.095, 0.24 + k * 0.026, z + Math.sin(q * 0.785) * 0.095] as P3), 0.013, 6, 2, false);
      });
      // guarda-corpo de corda do lado de fora da passarela
      const rx = walkX - walkW / 2 - 0.02;
      for (let i = 1; i < zs.length - 1; i++) {
        const a = i === 1 ? -deep + 0.1 : zs[i];
        const y = i === 1 ? 0.0 : 0.76;
        if (i === 1) continue;
        rope(b, [rx, y, a], [rx, 0.76, zs[i + 1]], 0.13, 0.016);
        rope(b, [rx, 0.42, a], [rx, 0.42, zs[i + 1]], 0.1, 0.014);
      }
      // escadinha para subir da água, na ponta
      const ex = walkX;
      b.use(S.wood, 0x6d5338);
      for (const s of [1, -1]) b.bar([ex + s * 0.24, 0.3, -len - 0.04], [ex + s * 0.24, -1.15, -len - 0.12], 0.032, 8);
      for (let i = 0; i < 5; i++) b.bar([ex - 0.24, -0.16 - i * 0.24, -len - 0.06 - i * 0.012], [ex + 0.24, -0.16 - i * 0.24, -len - 0.06 - i * 0.012], 0.022, 7);
      buyerTable(b, 0.86, 0, -0.95);
    }, 40),
  );
  return g;
}
/** mesa do comprador: tampo de tábua, balança de dois pratos, ouro, livro, sacos e um toldo de pano listrado */
function buyerTable(b: Mb, x: number, y: number, z: number): void {
  b.at(x, y, z, () => {
    const W = 1.3;
    const D = 0.62;
    const H = 0.66;
    for (let i = 0; i < 4; i++) b.use([0.75, 0, 0.18, 0.03], tone(0xa07a4e, 0.85 + 0.25 * rnd(i + 40))).box(W + 0.03 * rnd(i), 0.035, D / 4 - 0.006, 0, H - 0.017, (i - 1.5) * (D / 4), 0.006);
    b.use(S.wood, 0x6d5136).box(W - 0.12, 0.08, 0.03, 0, H - 0.08, D / 2 - 0.07, 0.005).box(W - 0.12, 0.08, 0.03, 0, H - 0.08, -D / 2 + 0.07, 0.005);
    for (const sx of [1, -1]) for (const sz of [1, -1]) b.box(0.06, H - 0.04, 0.06, sx * (W / 2 - 0.1), (H - 0.04) / 2, sz * (D / 2 - 0.08), 0.008);
    // balança
    b.at(-0.3, H, 0.02, () => {
      b.use(S.worn, 0xc79a3c).lathe([[0, 0], [0.09, 0], [0.09, 0.012], [0.03, 0.025], [0.012, 0.05], [0.01, 0.3], [0.018, 0.315], [0, 0.33]], 'y', 0, 0, 0, 18);
      b.bar([-0.2, 0.312, 0], [0.2, 0.288, 0], 0.007, 8);
      for (const s of [1, -1]) {
        const h = 0.3 - s * 0.012;
        b.use(S.worn, 0xc79a3c).lathe([[0, 0.05], [0.05, 0.053], [0.078, 0.07], [0.08, 0.073], [0.05, 0.06], [0, 0.057]], 'y', s * 0.2, -s * 0.012, 0, 18);
        if (!b.lo) for (let i = 0; i < 3; i++) b.use(S.steel, 0x9a8a60).bar([s * 0.2, h, 0], [s * 0.2 + Math.cos(i * 2.1) * 0.074, 0.072 - s * 0.012, Math.sin(i * 2.1) * 0.074], 0.0018, 4);
      }
      b.use([0.28, 1, 0, 0], 0xffc53a);
      for (let i = 0; i < 6; i++) b.ball(0.016 + rnd(i) * 0.012, 0.2 + (rnd(i + 3) - 0.5) * 0.07, 0.062, (rnd(i + 9) - 0.5) * 0.07, 7, 1.2, 0.8, 1);
    });
    // barrinhas, livro de contas com lápis, cofrinho
    b.use([0.25, 1, 0, 0], 0xffc33a);
    for (let i = 0; i < 3; i++) b.box(0.13, 0.03, 0.05, 0.12 + (i === 2 ? 0.02 : 0), H + 0.016 + (i === 2 ? 0.031 : 0), -0.1 + (i % 2) * 0.062, 0.006);
    if (!b.far) {
      b.at(0.36, H + 0.012, 0.08, () => {
        b.use(S.leather, 0x6b2f22).box(0.3, 0.02, 0.21, 0, 0, 0, 0.004);
        b.use([0.95, 0, 0, 0], 0xf2ead6).box(0.135, 0.012, 0.19, -0.071, 0.014, 0, 0.003).box(0.135, 0.012, 0.19, 0.071, 0.014, 0, 0.003);
        b.use([0.6, 0, 0, 0], 0xd8a32a).bar([0.02, 0.028, 0.06], [0.12, 0.028, -0.05], 0.004, 6);
      }, 0, -0.25, 0);
      // sacos no chão
      for (const [sx, sz, r, sd] of [[-0.42, -0.02, 0.2, 1], [-0.1, 0.06, 0.17, 4]] as const)
        b.use(CLOTH, tone(0xb8a27a, 0.9 + 0.1 * sd * 0.2)).lathe([[0, 0], [r * 0.9, 0.005], [r * 1.05, r * 0.55], [r * 0.95, r * 1.2], [r * 0.42, r * 1.6], [r * 0.3, r * 1.7], [r * 0.52, r * 1.95], [0, r * 1.85]], 'y', sx, 0, sz, 16);
    }
    // toldo: pano com barriga em 4 varas, listras costuradas e barra em onda
    const hx = 0.86;
    const z0 = -0.95;
    const z1 = 0.5;
    const top = (u: number, v: number): P3 => [(u * 2 - 1) * hx, 2.12 + 0.24 * (1 - v) - 0.07 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI) + 0.006 * Math.sin(u * 50), z0 + (z1 - z0) * v];
    const n = 7;
    for (let i = 0; i < n; i++) {
      b.use(CLOTH, i % 2 ? 0xe9dfc6 : 0xa8382a);
      b.surf((u, v) => top((i + u) / n, v), 3, b.lo ? 4 : 10, { two: 0.008, crease: 60, flip: false });
      b.surf((u, v) => { const p = top((i + u) / n, 1); return [p[0], p[1] - v * (0.12 + 0.05 * Math.sin(u * Math.PI)), p[2] + 0.004 + 0.02 * Math.sin(v * 2)]; }, 4, 2, { two: 0.006, crease: 60, flip: false });
    }
    b.use(S.wood, 0x7d5d3c);
    for (const sx of [1, -1]) {
      b.lathe([[0.03, 0], [0.027, 2.36], [0, 2.365]], 'y', sx * (hx - 0.03), 0, z0 + 0.03, 10);
      b.lathe([[0.03, 0], [0.027, 2.12], [0, 2.125]], 'y', sx * (hx - 0.03), 0, z1 - 0.03, 10);
      b.bar([sx * (hx - 0.03), 2.33, z0], [sx * (hx - 0.03), 2.09, z1], 0.018, 8);
    }
    b.bar([-hx, 2.33, z0 + 0.03], [hx, 2.33, z0 + 0.03], 0.018, 8).bar([-hx, 2.09, z1 - 0.03], [hx, 2.09, z1 - 0.03], 0.018, 8);
    if (!b.far) b.at(hx - 0.03, 1.62, z1 + 0.03, () => { b.use(S.iron, 0x3a3a3c).tube([[0, 0.12, -0.05], [0, 0.14, 0.03], [0, 0.1, 0.08]], 0.007, 6, 4); lantern(b, 0, -0.24, 0.08); });
  });
}

/* ------------------------------ casco de tábua ------------------------------ */
interface HullSpec {
  L: number;
  /** boca máxima (meia) */
  B: number;
  /** calado (abaixo de y = 0) e borda livre no meio */
  draft: number;
  free: number;
  /** quanto a proa e a popa sobem */
  bow: number;
  stern: number;
  /** meia-largura do espelho de popa (0 = pontuda dos dois lados) */
  tr: number;
}
/** ponto do casco: k 0 (popa, −z) … 1 (proa, +z); v −1 … 1 (borda a borda passando pela quilha) */
function hullAt(h: HullSpec, k: number, v: number): P3 {
  const z = (k - 0.5) * h.L;
  // boca: cheia no meio, fina na proa
  const fw = Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (k - 0.42) / 0.58), 2.3)), 0.72);
  const aft = h.tr > 0 ? h.tr + (1 - h.tr) * Math.sin(Math.min(1, k / 0.42) * Math.PI * 0.5) : Math.pow(Math.max(0, 1 - Math.pow(1 - Math.min(1, k / 0.42), 2.3)), 0.72);
  const w = h.B * (k > 0.42 ? fw : aft);
  const sheer = h.free + h.bow * Math.pow(Math.max(0, (k - 0.45) / 0.55), 2.2) + h.stern * Math.pow(Math.max(0, (0.4 - k) / 0.4), 2);
  const keel = -h.draft + (h.draft + h.free * 0.5) * Math.pow(Math.max(0, (k - 0.7) / 0.3), 2.4) + (h.tr > 0 ? h.draft * 0.35 : h.draft + h.free * 0.4) * Math.pow(Math.max(0, (0.25 - k) / 0.25), 2.2);
  const a = Math.abs(v);
  const x = w * Math.pow(Math.sin((a * Math.PI) / 2), 0.62) * (0.9 + 0.1 * a);
  const y = keel + (sheer - keel) * Math.pow(a, 1.9);
  return [Math.sign(v) * x, y, z];
}
/** casco com fiadas de tábua, borda, cavernas e espelho; por dentro, madeira crua */
function hullBody(b: Mb, h: HullSpec, col: { top: number; body: number; keel: number; in: number }): void {
  const nu = b.far ? 8 : b.lo ? 12 : 34;
  const bands: [number, number, number][] = [
    [0, 0.42, col.keel],
    [0.42, 0.56, tone(col.body, 0.94)],
    [0.56, 0.7, col.body],
    [0.7, 0.84, tone(col.body, 1.05)],
    [0.84, 1, col.top],
  ];
  for (const s of [1, -1])
    for (const [a, c, co] of bands) {
      // cada fiada sobrepõe a de baixo por 1 cm (casco trincado)
      const lap = b.lo ? 0 : 0.011;
      b.use([0.5, 0, 0.3, 0.14], co).surf(
        (u, v) => {
          const p = hullAt(h, 0.004 + u * 0.992, s * (a + (c - a) * v));
          const o = lap * (1 - v) * (a > 0 ? 1 : 0);
          return [p[0] + s * o, p[1], p[2]];
        },
        nu,
        a === 0 ? (b.lo ? 3 : 7) : b.lo ? 1 : 2,
        { crease: 50, flip: s > 0 },
      );
      b.use([0.86, 0, 0.2, 0.1], tone(col.in, 0.82 + 0.3 * rnd(a * 40 + 3))).surf(
        (u, v) => {
          const p = hullAt(h, 0.012 + u * 0.976, s * (a + (c - a) * v));
          return [p[0] * 0.955, p[1] + 0.02 * (1 - (a + (c - a) * v)), p[2] * 0.992];
        },
        nu,
        a === 0 ? (b.lo ? 3 : 6) : 1,
        { crease: 50, flip: s < 0 },
      );
    }
  // borda (verdugo) redonda e contínua
  const rim = (s: number): P3[] => Array.from({ length: 13 }, (_, i) => { const p = hullAt(h, 0.004 + (i / 12) * 0.992, s); return [p[0] * 0.985, p[1] + 0.008, p[2]] as P3; });
  b.use([0.6, 0, 0.3, 0.05], tone(col.in, 0.62));
  for (const s of [1, -1]) b.tube(rim(s), 0.026, 8, 3);
  // cavernas por dentro
  if (!b.far)
    for (let i = 1; i < 8; i++) {
      const k = 0.08 + i * 0.105;
      b.use(S.wood, tone(col.in, 0.72)).tube(Array.from({ length: 11 }, (_, j) => { const p = hullAt(h, k, (j / 10) * 1.9 - 0.95); return [p[0] * 0.93, p[1] + 0.03, p[2]] as P3; }), 0.017, 6, 2);
    }
  // espelho de popa
  if (h.tr > 0) {
    const e = 0.004;
    b.use([0.55, 0, 0.3, 0.12], tone(col.body, 0.9)).surf((u, v) => { const p = hullAt(h, e, u * 2 - 1); const y1 = hullAt(h, e, 1)[1]; return [p[0], p[1] + (y1 - p[1]) * v, p[2] + 0.002]; }, b.lo ? 8 : 18, 3, { two: 0.035, crease: 40, flip: true });
  }
}

/* ------------------------------ barco do comprador ------------------------------ */
/** proa em +z; y = 0 é a linha d'água: o casco desce abaixo dela e o piso fica acima (nunca aparece água dentro) */
export function buildBuyerBoat(): THREE.Group {
  const h: HullSpec = { L: 5.4, B: 0.92, draft: 0.34, free: 0.46, bow: 0.42, stern: 0.1, tr: 0.72 };
  return part((b) => {
    hullBody(b, h, { top: 0xe8dfc8, body: 0x2c6a72, keel: 0x5b2620, in: 0x9a7b52 });
    // piso: ripas acima da linha d'água
    const y = 0.07;
    const n = b.far ? 2 : b.lo ? 5 : 9;
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * 1.3;
      const reach = 1 - Math.pow(Math.abs(x) / 0.86, 2.4);
      b.use([0.86, 0, 0.25, 0.1], tone(0xa58558, 0.8 + 0.3 * rnd(i + 60))).box(1.3 / n - 0.008, 0.024, 2.6 + 1.5 * reach, x, y, -0.25, 0.003);
    }
    // bancos, caixa do motor, caixotes
    b.use([0.7, 0, 0.25, 0.05], 0x8a6a42);
    for (const z of [-1.7, 0.95, 1.7]) {
      const w = hullAt(h, z / h.L + 0.5, 0.78)[0];
      b.box(w * 1.86, 0.035, 0.26, 0, 0.34, z, 0.01);
    }
    crate(b, 0.3, y + 0.01, 0.35, 0.44, 0.34, 0.4, 0.12);
    crate(b, -0.3, y + 0.01, 0.42, 0.4, 0.3, 0.36, -0.1);
    if (!b.far) {
      b.use([0.25, 1, 0, 0], 0xffc33a);
      for (let i = 0; i < 5; i++) b.box(0.12, 0.03, 0.05, 0.22 + (i % 3) * 0.05, y + 0.365 + (i > 2 ? 0.031 : 0), 0.28 + (i % 3) * 0.062, 0.005);
      b.use([0.95, 0, 0, 0], ROPE_C).tube(Array.from({ length: 26 }, (_, i) => { const r = 0.16 - i * 0.0035; return [Math.cos(i * 0.8) * r, y + 0.03 + i * 0.0025, 2.0 + Math.sin(i * 0.8) * r] as P3; }), 0.014, 6, 2);
    }
    // toldo em arco, pano esticado em 3 aros
    const arc = (u: number, z: number): P3 => { const a = (u - 0.5) * 2; return [a * 0.84, 1.72 + 0.26 * Math.sqrt(Math.max(0, 1 - a * a * 0.93)), z]; };
    b.use(CLOTH, 0xd8c79c).surf((u, v) => { const p = arc(u, -1.45 + v * 2.05); return [p[0], p[1] - 0.045 * Math.pow(Math.sin(v * 2 * Math.PI), 2), p[2]]; }, b.lo ? 8 : 20, b.lo ? 4 : 14, { two: 0.01, crease: 70, flip: false });
    for (const z of [-1.45, -0.43, 0.6]) {
      const w = hullAt(h, z / h.L + 0.5, 0.97);
      b.use(S.steel, 0x8e9396).tube([[-w[0] * 0.94, w[1], z], [-0.86, 1.3, z], ...[0, 0.12, 0.3, 0.5, 0.7, 0.88, 1].map((u) => { const p = arc(u, z); return [p[0], p[1] - 0.02, p[2]] as P3; }), [0.86, 1.3, z], [w[0] * 0.94, w[1], z]], 0.016, 8, 3);
    }
    // motor de rabeta na popa
    b.at(0, 0.5, -h.L / 2 - 0.08, () => {
      b.use([0.4, 0.1, 0.25, 0.1], 0xc8451e).box(0.28, 0.24, 0.3, 0, 0.2, 0.02, 0.06);
      b.use(S.plastic, 0x222427).box(0.3, 0.05, 0.32, 0, 0.09, 0.02, 0.02).cyl(0.05, 0.12, 'z', 0, 0.24, 0.2, 14, 0.01);
      b.use(S.iron, 0x55585a).box(0.1, 0.5, 0.09, 0, -0.2, -0.02, 0.02).bar([0, -0.42, -0.04], [0, -0.66, -0.5], 0.03, 10);
      b.use(S.rubber, 0x1c1c1c).bar([0, 0.18, 0.18], [0.12, 0.3, 0.62], 0.02, 8);
      if (!b.lo) for (let i = 0; i < 3; i++) b.at(0, -0.66, -0.5, () => b.use(S.worn, 0xa88a4a).box(0.05, 0.15, 0.012, 0, 0.08, 0, 0.004), 0, 0, i * 2.09);
    });
    // pneus de defensa no costado e nome na proa
    for (const [s, z] of [[1, -0.9], [1, 0.7], [-1, -0.9], [-1, 0.7]] as const) {
      const p = hullAt(h, z / h.L + 0.5, 0.9);
      b.at(s * (p[0] + 0.07), 0.2, z, () => b.use(S.rubber, 0x1d1c1b).lathe([[0.1, -0.05], [0.17, -0.055], [0.2, -0.03], [0.2, 0.03], [0.17, 0.055], [0.1, 0.05], [0.115, 0], [0.1, -0.05]], 'x', 0, 0, 0, 18));
      if (!b.far) rope(b, [s * (p[0] + 0.06), 0.38, z], [s * (p[0] + 0.0), p[1] + 0.12, z], 0, 0.009);
    }
  }, 44);
}
/** caixote de ripa */
function crate(b: Mb, x: number, y: number, z: number, w: number, h: number, d: number, ry: number): void {
  b.at(x, y, z, () => {
    b.use([0.9, 0, 0.2, 0.05], 0x4a3826).box(w - 0.03, h - 0.02, d - 0.03, 0, h / 2, 0, 0);
    const n = b.lo ? 2 : 4;
    for (let i = 0; i < n; i++) {
      const yy = ((i + 0.5) / n) * h;
      b.use([0.85, 0, 0.2, 0.05], tone(0xb08c5a, 0.82 + 0.3 * rnd(i + x * 9)));
      for (const s of [1, -1]) b.box(w, h / n - 0.012, 0.016, 0, yy, s * (d / 2), 0.003).box(0.016, h / n - 0.012, d, s * (w / 2), yy, 0, 0.003);
    }
    b.use([0.85, 0, 0.2, 0.05], 0x9a7848);
    for (const sx of [1, -1]) for (const sz of [1, -1]) b.box(0.045, h, 0.02, sx * (w / 2 - 0.022), h / 2, sz * (d / 2 + 0.015), 0.003);
  }, 0, ry, 0);
}

/* ------------------------------ fogueira ------------------------------ */
/** roda de pedra, cinza, lenha em cone queimada na ponta, tripé com chaleira e duas toras de sentar. Chama: gfx/fire.ts */
export function buildFirepit(): THREE.Group {
  return part((b) => {
    // cinza e terra queimada: disco irregular que some no chão
    b.use([1, 0, 0, 0], 0x2a2320).surf((u, v) => { const a = u * Math.PI * 2; const r = v * (0.46 + 0.05 * Math.sin(a * 3) + 0.03 * Math.sin(a * 7)); return [Math.cos(a) * r, 0.035 - v * 0.03 + 0.012 * lump(Math.cos(a) * r, 0, Math.sin(a) * r), Math.sin(a) * r]; }, b.lo ? 10 : 24, 4, { crease: 80, flip: true });
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (rnd(i) - 0.5) * 0.16;
      const r = 0.13 + rnd(i + 20) * 0.045;
      stone(b, Math.cos(a) * 0.54, 0.03 + rnd(i + 9) * 0.02, Math.sin(a) * 0.54, r, i * 3 + 1, tone([0x7d756b, 0x8d8172, 0x6a645d][i % 3], 0.9 + rnd(i + 4) * 0.2));
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      log(b, [Math.cos(a) * 0.36, 0.05, Math.sin(a) * 0.36], [-Math.cos(a) * 0.05, 0.34 + rnd(i) * 0.06, -Math.sin(a) * 0.05], 0.042 + rnd(i + 2) * 0.012, 0x4e3a2a, true);
    }
    log(b, [-0.3, 0.06, 0.1], [0.28, 0.08, -0.12], 0.055, 0x4a3728, true);
    // tripé de vara e chaleira esmaltada
    const top: P3 = [0, 1.28, 0];
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094 + 0.2;
      b.use(S.wood, 0x6a5038).bar([Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8], [-Math.cos(a) * 0.08, 1.4, -Math.sin(a) * 0.08], 0.02, 8);
    }
    b.use(ROPE, ROPE_C).tube(Array.from({ length: 9 }, (_, q) => [Math.cos(q * 0.785) * 0.045, top[1] - 0.02, Math.sin(q * 0.785) * 0.045] as P3), 0.014, 6, 2, false);
    b.use(S.iron, 0x2b2a2a).bar(top, [0, 0.93, 0], 0.005, 5);
    b.at(0, 0.62, 0, () => {
      b.use([0.32, 0.1, 0.4, 0.1], 0x2f4d6e).lathe([[0, 0], [0.11, 0.002], [0.125, 0.02], [0.118, 0.09], [0.085, 0.15], [0.05, 0.165], [0.052, 0.17], [0.02, 0.185], [0.012, 0.2], [0, 0.205]], 'y', 0, 0, 0, 22);
      b.tube([[0.1, 0.06, 0], [0.16, 0.09, 0], [0.19, 0.15, 0]], 0.016, 8, 5);
      b.use(S.iron, 0x35302c).tube([[-0.075, 0.15, 0], [-0.08, 0.25, 0], [0, 0.31, 0], [0.08, 0.25, 0], [0.075, 0.15, 0]], 0.006, 6, 5);
    });
    // toras de sentar, assentadas
    log(b, [-0.75, 0.13, 1.28], [0.7, 0.14, 1.36], 0.16, 0x5b4633);
    log(b, [-1.45, 0.12, 0.55], [-1.38, 0.13, -0.75], 0.15, 0x604a35);
  }, 30);
}

/* ------------------------------ canoa e remo ------------------------------ */
/** canoa de tronco: y = 0 na linha d'água, piso acima dela; proa em +z */
export function buildCanoe(): THREE.Group {
  const h: HullSpec = { L: 4.5, B: 0.5, draft: 0.2, free: 0.27, bow: 0.3, stern: 0.24, tr: 0 };
  return part((b) => {
    hullBody(b, h, { top: 0x7c5836, body: 0x8c6540, keel: 0x5c422b, in: 0xa47d52 });
    for (let i = 0; i < 3; i++) b.use([0.88, 0, 0.2, 0.05], tone(0xa58558, 0.85 + 0.2 * rnd(i))).box(0.16, 0.02, 2.5, (i - 1) * 0.17, 0.05, 0, 0.003);
    b.use([0.7, 0, 0.25, 0.05], 0x8a6a42);
    for (const z of [-0.75, 0.85]) b.box(hullAt(h, z / h.L + 0.5, 0.8)[0] * 1.88, 0.03, 0.2, 0, 0.2, z, 0.008);
    if (b.far) return;
    // trouxa: mochila, bateia, pá deitada
    backpack(b, 0, 0.06, -1.25, 0.2);
    b.at(0.02, 0.13, 1.35, () => b.use([0.4, 0.8, 0.3, 0.1], 0x6f777c).lathe([[0, 0], [0.09, 0.004], [0.27, 0.075], [0.275, 0.082], [0.262, 0.08], [0.09, 0.012], [0, 0.01]], 'y', 0, 0, 0, 26), 0.3, 0, 0.12);
    b.use(S.wood, 0xb08a58).bar([-0.24, 0.24, -0.5], [-0.2, 0.26, 0.75], 0.016, 8);
    b.at(-0.195, 0.262, 0.95, () => b.use(S.worn, 0x8f979c).plan(rpoly([[-0.1, -0.16], [0.1, -0.16], [0.09, 0.08], [0, 0.18], [-0.09, 0.08]], 0.03), 0.008, 0, 0, 0, 0.002));
  }, 40);
}
export function buildPaddle(): THREE.Group {
  return part((b) => {
    b.use(S.wood, 0xa07c50).lathe([[0, 0.76], [0.026, 0.75], [0.02, 0.7], [0.017, 0], [0.019, -0.5], [0.012, -0.7]], 'y', 0, 0, 0, 10);
    b.use(S.wood, 0x8a6841).face(rpoly([[-0.03, -0.5], [0.03, -0.5], [0.095, -0.72], [0.08, -1.02], [0, -1.08], [-0.08, -1.02], [-0.095, -0.72]], 0.04), 0.022, 0, 0, 0, 0.006);
  }, 30);
}
