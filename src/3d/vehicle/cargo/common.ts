/* ============================================================
 *  CARGAS — comuns, amarradas no piso (plataforma ou prancha): tubos, contêiner, cavalete de vidro e
 *  gaiola de animais. y = 0 no piso, x = 0 no meio, frente em +z.
 * ============================================================ */
import * as THREE from 'three';
import { S } from '../../model/mats';
import { type Mb, type P2 } from '../../model/mb';
import { sleeper, strap } from './tie';

/** pontos [x, y] num arco de círculo (graus, do lado −x para o +x por cima) */
const arc = (x: number, y: number, r: number, a0: number, a1: number, n = 5): P2[] => Array.from({ length: n + 1 }, (_, i) => {
  const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
  return [x + Math.cos(a) * r, y + Math.sin(a) * r];
});

/* ---- tubos de concreto em pirâmide 3-2-1 e feixe de tubos de aço ---- */
const PR = 0.41;
export function pipes(b: Mb): void {
  const h = PR * Math.sqrt(3);
  const y0 = 0.14;
  const rows: P2[] = [[-2 * PR, y0 + PR], [0, y0 + PR], [2 * PR, y0 + PR], [-PR, y0 + PR + h], [PR, y0 + PR + h], [0, y0 + PR + 2 * h]];
  const seg = b.far ? 26 : b.lo ? 30 : 30;
  const L = 4.4;
  for (const zc of [-2.45, 2.45]) {
    for (const z of [-1.5, 0, 1.5]) {
      sleeper(b, zc + z, 2.56, y0, 0, 0.16);
      b.both(() => b.use([0.86, 0, 0.12, 0.2], 0xb58a52).plate([[zc + z - 0.08, y0], [zc + z + 0.08, y0], [zc + z + 0.08, y0 + 0.24], [zc + z - 0.08, y0 + 0.24]], 0.1, 3 * PR + 0.03, 0, 0, 0.006));
    }
    rows.forEach(([x, y], i) => {
      const k = 0.94 + ((i * 7 + (zc > 0 ? 3 : 0)) % 5) * 0.03;
      const c = new THREE.Color(0xb4b0a6).multiplyScalar(k).getHex();
      const s = i % 2 ? 1 : -1;
      // bolsa numa ponta (anel de concreto), ponta lisa na outra; parede grossa à vista
      b.use(S.concrete, c).lathe([[PR - 0.075, -L / 2], [PR - 0.012, -L / 2], [PR - 0.004, -L / 2 + 0.02], [PR - 0.004, L / 2 - 0.02], [PR - 0.012, L / 2], [PR - 0.075, L / 2]], 'z', x, y, zc, seg);
      b.lathe([[PR - 0.075, L / 2], [PR - 0.09, L / 2 - 0.03], [PR - 0.09, -L / 2 + 0.03], [PR - 0.075, -L / 2]], 'z', x, y, zc, seg);
      b.fine(() => {
        b.use(S.concrete, new THREE.Color(c).multiplyScalar(0.8).getHex());
        for (const q of [-1.3, 0.2, 1.5]) b.lathe([[PR - 0.004, q * s - 0.012], [PR + 0.001, q * s], [PR - 0.004, q * s + 0.012]], 'z', x, y, zc, seg);
        b.use(S.paint, 0x2f6fbf).box(0.12, 0.005, 0.3, x, y + PR - 0.004, zc + s * 1.0, 0.001);
      });
    });
    const q = PR + 0.012;
    const over: P2[] = [...arc(-2 * PR, rows[0][1], q, 180, 150, 2), ...arc(0, rows[5][1], q, 150, 30, 8), ...arc(2 * PR, rows[2][1], q, 30, 0, 2)];
    for (const z of [-1.1, 1.1]) strap(b, zc + z, over, 0x2f6fbf);
  }
}

/* ---- contêiner de 20 pés com porta, trincos, cantoneiras e onda na chapa ---- */
export function container(b: Mb, cor = 0x1f7a8c): void {
  const W = 1.219;
  const H = 2.591;
  const L = 6.058 / 2;
  const base = 0.06;
  b.at(0, base, 0, () => {
    b.mud = { y0: 0, y1: 0.6, k: 0.35 };
    const wave = (n: number, u: number) => {
      const f = (u * n) % 1;
      return f < 0.32 ? 0 : f < 0.5 ? (f - 0.32) / 0.18 : f < 0.82 ? 1 : 1 - (f - 0.82) / 0.18;
    };
    // laterais e frente em chapa ondulada (trapézio); cantos dos trapézios exatos
    const ondas = (n: number) => {
      const p: number[] = [];
      for (let i = 0; i < n; i++) for (const q of [0, 0.32, 0.5, 0.82]) p.push((i + q) / n);
      p.push(1);
      return p;
    };
    const flat = b.far;
    b.use(S.paint, cor);
    const nl = b.lo ? 11 : 21;
    const pl = flat ? [0, 1] : ondas(nl);
    b.both(() => b.surf((u, v) => {
      const t = pl[Math.round(u * (pl.length - 1))];
      return [W - 0.012 - (flat ? 0 : wave(nl, t) * 0.036), 0.16 + v * (H - 0.22), -L + 0.08 + t * (2 * L - 0.16)];
    }, pl.length - 1, 1, { flip: true, crease: 20 }));
    const pf = flat ? [0, 1] : ondas(b.lo ? 4 : 8);
    b.surf((u, v) => {
      const t = pf[Math.round(u * (pf.length - 1))];
      return [-W + 0.08 + t * (2 * W - 0.16), 0.16 + v * (H - 0.22), L - 0.012 - (flat ? 0 : wave(b.lo ? 4 : 8, t) * 0.045)];
    }, pf.length - 1, 1, { crease: 20 });
    // teto e piso
    b.surf((u, v) => [(v * 2 - 1) * (W - 0.03), H - 0.03 + (flat ? 0 : (Math.round(u * 24) % 2) * 0.012), -L + 0.05 + u * (2 * L - 0.1)], flat ? 1 : 24, 1, { crease: 20 });
    b.use(S.paintMatte, 0x2b2d31).box(2 * W - 0.1, 0.1, 2 * L - 0.1, 0, 0.1, 0, 0);
    // longarinas, colunas e cantoneiras fundidas
    b.use(S.paint, new THREE.Color(cor).multiplyScalar(0.86).getHex());
    b.both(() => {
      b.box(0.06, 0.16, 2 * L - 0.3, W - 0.03, 0.09, 0, 0.008).box(0.06, 0.07, 2 * L - 0.3, W - 0.03, H - 0.045, 0, 0.008);
      for (const z of [L - 0.07, -L + 0.07]) b.box(0.13, H - 0.24, 0.13, W - 0.066, H / 2, z, 0.012);
    });
    for (const z of [L - 0.05, -L + 0.05]) b.box(2 * W - 0.3, 0.14, 0.09, 0, 0.09, z, 0.008).box(2 * W - 0.3, 0.1, 0.09, 0, H - 0.06, z, 0.008);
    b.both(() => {
      for (const z of [L - 0.089, -L + 0.089])
        for (const y of [0.06, H - 0.06]) {
          b.use(S.iron, new THREE.Color(cor).multiplyScalar(0.7).getHex()).box(0.163, 0.119, 0.179, W - 0.0815, y, z, 0.012);
          b.fine(() => b.use(S.plastic, 0x0c0d0e).box(0.004, 0.06, 0.09, W, y, z, 0).box(0.07, 0.06, 0.004, W - 0.08, y, z + Math.sign(z) * 0.0895, 0));
        }
    });
    // portas atrás: duas folhas, borracha, quatro varões com came, alavanca e dobradiças
    const zd = -L + 0.03;
    b.both(() => {
      b.use(S.paint, cor).box(W - 0.15, H - 0.3, 0.05, (W - 0.14) / 2 + 0.006, H / 2, zd, 0.008);
      b.use(S.rubber, 0x17181a).box(0.014, H - 0.3, 0.056, 0.004, H / 2, zd, 0);
      b.use(S.paint, new THREE.Color(cor).multiplyScalar(0.92).getHex());
      for (const y of [0.5, 1.02, 1.55, 2.07]) b.box(W - 0.28, 0.24, 0.02, (W - 0.14) / 2 + 0.01, y, zd - 0.03, 0.012);
      b.use(S.steel, 0xb4b9be);
      for (const x of [0.2, 0.78]) {
        b.cyl(0.018, H - 0.16, 'y', x, H / 2, zd - 0.06, b.lo ? 6 : 10, 0);
        for (const y of [0.16, 0.9, 1.7, H - 0.16]) b.box(0.09, 0.07, 0.05, x, y, zd - 0.05, 0.008);
        b.box(0.38, 0.035, 0.02, x + 0.17, 1.12, zd - 0.085, 0.006);
      }
      for (const y of [0.35, 1.0, 1.65, 2.25]) b.use(S.iron, 0x7e8388).box(0.12, 0.08, 0.03, W - 0.13, y, zd - 0.03, 0.006);
    });
    b.use(S.paint, 0xf3efe6).box(0.4, 0.24, 0.006, 0.5, 2.24, zd - 0.044, 0);
    b.fine(() => {
      b.use(S.plastic, 0x24272b);
      for (let i = 0; i < 4; i++) b.box(0.3 - (i % 2) * 0.08, 0.018, 0.003, 0.49 - (i % 2) * 0.03, 2.31 - i * 0.045, zd - 0.0485, 0);
    });
    b.mud = null;
    b.decals2('logoWideW', 2.7, 0.45, W + 0.002, 1.75, 0.2);
  });
  // travas giratórias da plataforma e cintas de segurança
  b.both(() => {
    for (const z of [L - 0.089, -L + 0.089]) b.use(S.iron, 0x3a3d41).box(0.2, 0.06, 0.22, W - 0.0815, 0.03, z, 0.01).box(0.05, 0.14, 0.1, W + 0.03, 0.07, z, 0.01).use(S.paint, 0xe8b21c).box(0.035, 0.05, 0.16, W + 0.07, 0.09, z, 0.01);
  });
  for (const z of [-1.9, 1.9]) strap(b, z, [[-W - 0.012, 0.2], [-W - 0.012, H + base + 0.012], [W + 0.012, H + base + 0.012], [W + 0.012, 0.2]]);
}

/* ---- cavalete de vidro: moldura de aço em "A", chapas verdes de cada lado, feltro, cantoneiras e aviso ---- */
export function glassRack(b: Mb): void {
  const L = 2.3;
  const H = 2.2;
  const lean = 0.115;
  for (const zc of [-2.5, 2.5]) {
    const T = 0x2f8f63;
    b.use(S.paint, T);
    b.both(() => b.box(0.1, 0.12, L * 2 - 0.1, 0.98, 0.06, zc, 0.012).box(0.08, 0.1, L * 2 - 0.1, 0.09, H + 0.2, zc, 0.012));
    for (const z of [-L + 0.2, -0.75, 0.75, L - 0.2]) {
      b.use(S.paint, T).box(2.06, 0.1, 0.09, 0, 0.07, zc + z, 0.01);
      b.both(() => b.bar([0.4, 0.1, zc + z], [0.1, H + 0.2, zc + z], 0.035, b.lo ? 6 : 8));
      b.box(0.52, 0.05, 0.05, 0, 0.9, zc + z, 0.008).box(0.38, 0.05, 0.05, 0, 1.6, zc + z, 0.008);
    }
    b.both(() => {
      // apoio de baixo com feltro
      b.use(S.rubber, 0x26282c).box(0.46, 0.05, L * 2 - 0.3, 0.72, 0.145, zc, 0.01);
      const n = b.far ? 2 : b.lo ? 4 : 9;
      const w = 0.27;
      for (let i = 0; i < n; i++) {
        const k = (i * 5) % 7;
        const hh = H - 0.04 - (k % 3) * 0.09;
        const ll = L * 2 - 0.4 - ((k * 3) % 4) * 0.1;
        const x = 0.52 + ((i + 0.5) / n) * w;
        b.at(x, 0.17, zc, () => {
          (b.far ? b.use([0.1, 0.1, 0, 0], 0x9fcabb) : b.glass(0xa9dcc8, 0.3)).box(0.012, hh, ll, 0, hh / 2, 0, 0);
          // quina do vidro: verde vivo
          b.use([0.08, 0.1, 0, 0], 0x3fae84, 0.12).box(0.014, 0.012, ll, 0, hh, 0, 0);
          for (const s of [1, -1]) b.box(0.014, hh, 0.012, 0, hh / 2, (s * ll) / 2, 0);
          b.fine(() => {
            if (i === n - 1) return;
            b.use([0.9, 0, 0, 0], 0xb98d5a);
            for (const z of [-1.4, 0, 1.4]) for (const y of [0.5, 1.4]) b.box(w / n - 0.012, 0.08, 0.05, w / n / 2, y, z, 0);
          });
        }, 0, 0, lean);
      }
      // sarrafos que prendem por fora, com borracha
      const xo = 0.52 + w + 0.04;
      for (const z of [-1.35, 1.35])
        b.at(xo, 0.17, zc + z, () => {
          b.use(S.rubber, 0x26282c).box(0.03, H - 0.1, 0.1, 0.0, H / 2, 0, 0.006);
          b.use(S.paint, T).box(0.05, H + 0.02, 0.07, 0.04, H / 2, 0, 0.01);
          b.use(S.iron, 0x3a3d41).cyl(0.028, 0.06, 'x', 0.08, H - 0.12, 0, b.lo ? 6 : 10, 0.004).cyl(0.028, 0.06, 'x', 0.08, 0.2, 0, b.lo ? 6 : 10, 0.004);
        }, 0, 0, lean);
      // folha com aviso de frágil
      b.at(xo - 0.028, 0.17, zc, () => {
        b.use(S.paint, 0xf3efe6).box(0.006, 0.5, 0.5, 0, 1.25, 0, 0);
      }, 0, 0, lean);
    });
    for (const q of [1, -1]) b.at(q * (0.52 + 0.27 + 0.04 - 0.028), 0.17, zc, () => b.decal('warn', 0.42, 0.42, q * 0.0045, 1.25, 0, (q * Math.PI) / 2), 0, 0, q * lean);
    const e: P2[] = [[-1.02, 0.17], [-0.68, H + 0.12], [-0.13, H + 0.27], [0.13, H + 0.27], [0.68, H + 0.12], [1.02, 0.17]];
    for (const z of [-1.35, 1.35]) strap(b, zc + z + 0.09, e);
  }
}

/* ---- gaiola boiadeira: ripas, teto de lona, divisória e serragem (os bichos vêm de herd.ts) ---- */
const CL = 4.3;
export function crate(b: Mb): void {
  const H = 2.15;
  const W = 1.26;
  const col = 0x9a5a2c;
  b.use([0.85, 0, 0.12, 0.3], 0x8a6238).box(W * 2, 0.07, CL * 2, 0, 0.035, 0, 0.01);
  b.use([1, 0, 0.1, 0], 0xd9b36a).box(W * 2 - 0.16, 0.05, CL * 2 - 0.16, 0, 0.09, 0, 0.02);
  b.fine(() => {
    b.use([1, 0, 0, 0], 0xe7c884);
    for (let i = 0; i < 90; i++) {
      const x = (((i * 73) % 100) / 50 - 1) * 1.1;
      const z = (((i * 37) % 100) / 50 - 1) * (CL - 0.2);
      b.box(0.012, 0.008, 0.16, x, 0.119, z, 0, 0, i * 1.7);
    }
  });
  const np = 7;
  for (let i = 0; i < np; i++) {
    const z = -CL + 0.06 + (i / (np - 1)) * (CL * 2 - 0.12);
    b.both(() => b.use(S.iron, 0x3f5560).box(0.08, H, 0.1, W - 0.04, H / 2, z, 0.01));
    b.use(S.iron, 0x3f5560).tube([[-W + 0.04, H, z], [-W * 0.6, H + 0.2, z], [0, H + 0.28, z], [W * 0.6, H + 0.2, z], [W - 0.04, H, z]], 0.028, b.lo ? 5 : 8, b.lo ? 2 : 4);
  }
  const slats = [0.24, 0.5, 0.76, 1.16, 1.42, 1.68, 1.98];
  slats.forEach((y, i) => {
    const c = new THREE.Color(col).multiplyScalar(0.9 + ((i * 5) % 4) * 0.06).getHex();
    b.both(() => b.use(S.wood, c).box(0.035, 0.17, CL * 2, W + 0.018, y, 0, 0.008));
    for (const s of [1, -1]) b.use(S.wood, c).box(W * 2 + 0.06, 0.17, 0.035, 0, y, s * (CL + 0.018), 0.008);
  });
  // porta de correr atrás e divisória no meio
  b.use(S.iron, 0x3f5560);
  b.both(() => b.box(0.06, H, 0.05, 0.62, H / 2, -CL - 0.06, 0.008));
  b.box(1.36, 0.06, 0.07, 0, H + 0.02, -CL - 0.07, 0.01).box(1.3, 0.05, 0.05, 0, 0.12, -CL - 0.06, 0.01);
  b.use(S.steel, 0xb9bdc1).box(0.26, 0.05, 0.04, 0.5, 1.1, -CL - 0.09, 0.01);
  for (const y of [0.35, 0.75, 1.15]) b.use(S.iron, 0x3f5560).bar([-W + 0.05, y, 0.55], [W - 0.05, y, 0.55], 0.022, 6);
  // lona do teto, aberta nas pontas
  const arcY = (x: number) => H + 0.1 + 0.27 * (1 - (x / W) ** 2);
  b.use([0.8, 0, 0.05, 0.05], 0x2f7a4c).surf((u, v) => {
    const x = (v * 2 - 1) * (W + 0.05);
    const z = -CL - 0.08 + u * (CL * 2 + 0.16);
    return [x, arcY(Math.min(W, Math.abs(x))) - 0.012 * Math.sin(u * 6 * Math.PI) ** 2, z];
  }, b.lo ? 6 : 24, b.lo ? 6 : 12, { two: 0.012, crease: 50 });
  b.both(() => b.use([0.8, 0, 0.05, 0.05], 0x2f7a4c).box(0.012, 0.2, CL * 2 + 0.16, W + 0.055, H - 0.02, 0, 0.004));
  // bebedouro
  b.use(S.plastic, 0x2f6fbf).box(0.3, 0.2, 0.9, -W + 0.22, 0.42, 3.4, 0.03);
  b.use([0.05, 0.1, 0, 0], 0x6fb7d8).box(0.22, 0.01, 0.8, -W + 0.22, 0.51, 3.4, 0);
  for (const z of [-3.2, -1.1, 1.1, 3.2]) strap(b, z, [[-W - 0.075, 0.15], [-W - 0.075, H + 0.1], [-W * 0.6, arcY(W * 0.6) + 0.02], [0, arcY(0) + 0.02], [W * 0.6, arcY(W * 0.6) + 0.02], [W + 0.075, H + 0.1], [W + 0.075, 0.15]]);
}
