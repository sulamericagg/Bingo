/* ============================================================
 *  CIDADE — fachadas em módulos de um vão (≈3 m): parede com espessura, janela recuada com moldura,
 *  peitoril e cômodo em perspectiva atrás do vidro, sacada com grade, ar-condicionado, vitrine funda com
 *  toldo e letreiro em relevo, portaria, cornija com dentes, platibanda. Modelos para src/3d/break (Kit):
 *  face de fora em z = 0 virada para +z, pé em y = 0. Nenhuma textura, nenhum texto.
 * ============================================================ */
import { KS, model, S, type Model } from '../break/mat';
import { casing, rnd, tone } from '../model/build';
import type { Surf } from '../model/mats';
import { type Mb, type P2, rpoly } from '../model/mb';

/** pé-direito da loja e dos andares */
export const GH = 3.7;
export const AH = 3.05;
const TK = 0.3;
export interface Estilo {
  id: number;
  mat: 'reboco' | 'tijolo' | 'concreto';
  cor: number;
  /** molduras, cornijas, sacadas */
  mol: number;
  /** embasamento */
  base: number;
  ferro: number;
  venez?: number;
}
export const ESTILOS: Estilo[] = [
  { id: 0, mat: 'tijolo', cor: 0xa9583e, mol: 0xe9e2d2, base: 0x8f8a80, ferro: 0x23282c },
  { id: 1, mat: 'reboco', cor: 0xe6cf9e, mol: 0xf5f0e4, base: 0xa89c88, ferro: 0x2b3236, venez: 0x3f6b5c },
  { id: 2, mat: 'reboco', cor: 0xc9cfc8, mol: 0xf2efe8, base: 0x7f8683, ferro: 0x2a2f33 },
  { id: 3, mat: 'tijolo', cor: 0x8a4a3a, mol: 0xd9cdb6, base: 0x6d6862, ferro: 0x1f2326 },
  { id: 4, mat: 'reboco', cor: 0xd98f6a, mol: 0xf6ead6, base: 0x9a7763, ferro: 0x33302c, venez: 0x7a3b2b },
  { id: 5, mat: 'concreto', cor: 0xb9b5aa, mol: 0x8d8a83, base: 0x6f6c66, ferro: 0x30353a },
  { id: 6, mat: 'reboco', cor: 0x9fb7bf, mol: 0xf0ede4, base: 0x72838a, ferro: 0x272d31 },
];
const REB: Surf = [0.93, 0, 0.05, 0.05];
const PINT: Surf = [0.6, 0, 0.1, 0.03];
const FER: Surf = [0.45, 0.3, 0.2, 0.05];
const par = (b: Mb, e: Estilo, k = 1): Mb => b.use(e.mat === 'tijolo' ? KS.brick : e.mat === 'concreto' ? KS.concrete : REB, k === 1 ? e.cor : tone(e.cor, k));
const R = (x0: number, y0: number, x1: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** plano do cômodo atrás do vidro, com a esquadria */
const vidro = (b: Mb, x0: number, y0: number, x1: number, y1: number, z: number, lit: number, cort: number, tipo: number, tint = 0x9c8a70): void => {
  b.use(KS.room(lit, cort, tipo), tint);
  b.surf((u, v) => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, z], 1, 1, {});
};
const caix = (b: Mb, x0: number, y0: number, x1: number, y1: number, z: number, nx: number, ny: number[], cor: number, t = 0.05): void => {
  if (b.far) return;
  b.use(PINT, cor);
  const w = x1 - x0;
  const h = y1 - y0;
  const r = b.lo ? 0 : 0.006;
  for (let i = 0; i <= nx; i++) b.box(t * (i % nx ? 0.8 : 1), h, 0.055, x0 + t / 2 + ((w - t) * i) / nx, y0 + h / 2, z, r);
  for (const k of [0, 1, ...ny]) b.box(w, t * (k % 1 ? 0.8 : 1), 0.05, (x0 + x1) / 2, y0 + t / 2 + (h - t) * k, z, r);
};
const grade = (b: Mb, x0: number, x1: number, y: number, z0: number, z1: number, cor: number, h = 1.0): void => {
  b.use(FER, cor);
  const lado = (ax: number, az: number, bx: number, bz: number) => {
    const L = Math.hypot(bx - ax, bz - az);
    b.bar([ax, y + h, az], [bx, y + h, bz], 0.026, b.far ? 4 : 6).bar([ax, y + 0.09, az], [bx, y + 0.09, bz], 0.014, 4);
    if (b.far) return;
    const n = Math.max(2, Math.round(L / (b.lo ? 0.26 : 0.13)));
    for (let i = 0; i <= n; i++) b.box(0.014, h - 0.09, 0.014, ax + ((bx - ax) * i) / n, y + 0.09 + (h - 0.09) / 2, az + ((bz - az) * i) / n, 0);
    // argolas no meio
    b.fine(() => {
      for (let i = 1; i < n; i += 2) b.lathe([[0.034, -0.005], [0.046, -0.005], [0.046, 0.005], [0.034, 0.005], [0.034, -0.005]], bx === ax ? 'x' : 'z', ax + ((bx - ax) * (i + 0.5)) / n, y + h - 0.2, az + ((bz - az) * (i + 0.5)) / n, 9);
    });
  };
  lado(x0, z1, x1, z1);
  if (z1 - z0 > 0.1) {
    lado(x0, z0, x0, z1);
    lado(x1, z0, x1, z1);
  }
};
const planta = (b: Mb, x: number, y: number, z: number, s: number, seed: number): void => {
  b.use([0.8, 0, 0.05, 0.1], seed % 2 ? 0xa9553a : 0xb9b1a2).lathe([[0, 0], [s * 0.17, 0], [s * 0.24, s * 0.34], [s * 0.27, s * 0.35], [s * 0.27, s * 0.42], [s * 0.2, s * 0.42], [0, s * 0.38]], 'y', x, y, z, 12);
  if (b.far) return void b.use([0.9, 0, 0, 0], 0x4d7a3b).ball(s * 0.3, x, y + s * 0.65, z, 8);
  const n = b.lo ? 7 : 20;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + seed;
    const k = 0.35 + 0.65 * rnd(i + seed * 9);
    const L = s * (0.42 + 0.3 * k);
    b.use([0.75, 0, 0, 0], tone(i % 3 ? 0x4c8238 : 0x73a348, 0.8 + 0.4 * rnd(i + seed)));
    b.surf((u, v) => {
      const w = Math.sin(u * Math.PI) * s * 0.085;
      const out = u * L * (0.35 + 0.65 * k);
      const up = u * L * (1.15 - k * 0.5) - u * u * L * 0.55 * k;
      return [x + Math.cos(a) * out - Math.sin(a) * w * (v - 0.5) * 2, y + s * 0.38 + up, z + Math.sin(a) * out + Math.cos(a) * w * (v - 0.5) * 2];
    }, b.lo ? 2 : 4, 1, { two: 0.004, crease: 80 });
  }
};
const arCond = (b: Mb, x: number, y: number, z: number): void => {
  b.use([0.45, 0, 0.1, 0.2], 0xd9d7cd).box(0.78, 0.52, 0.3, x, y, z + 0.17, 0.018);
  b.use(S.plastic, 0x2a2d30).cyl(0.2, 0.01, 'z', x + 0.1, y, z + 0.322, 16, 0);
  b.use(FER, 0x55595c).box(0.7, 0.03, 0.34, x, y - 0.28, z + 0.17, 0);
  b.fine(() => {
    b.use(S.steel, 0xa9aeb1);
    for (let i = 0; i < 5; i++) b.box(0.4, 0.01, 0.006, x + 0.1, y, z + 0.332, 0, 0, 0, (i * Math.PI) / 5);
    b.use(S.plastic, 0xc9c6bb).tube([[x - 0.3, y - 0.2, z + 0.05], [x - 0.42, y - 0.5, z + 0.03], [x - 0.42, y - 1.0, z + 0.03]], 0.014, 5, 2);
  });
};

/* ------------------------------ andares ------------------------------ */
export type Vao = 'dupla' | 'larga' | 'sacada' | 'arCond' | 'cega' | 'faixa' | 'floreira';
export const vaoM = (w: number, tipo: Vao, e: Estilo, v = 0): Model =>
  model(`vao${w}|${tipo}|${e.id}|${v}`, (b) => {
    const h = AH;
    const lit = 0.3;
    const cort = [0.35, 0.7, 0.05, 0.5][v % 4];
    const hole = (x0: number, y0: number, x1: number, y1: number) => {
      par(b, e).face(R(-w / 2, 0, w / 2, h), TK, 0, 0, -TK / 2, 0, [R(x0, y0, x1, y1)]);
      return [x0, y0, x1, y1] as const;
    };
    const moldura = (x0: number, y0: number, x1: number, y1: number, peito = true) => {
      b.at((x0 + x1) / 2, y0, 0, () => casing(b, x1 - x0, y1 - y0, e.mol, peito, 0.18));
      b.fine(() => b.use(PINT, e.mol).box(x1 - x0 + 0.34, 0.07, 0.16, (x0 + x1) / 2, y1 + 0.17, 0.07, 0.012));
    };
    if (tipo === 'cega') {
      par(b, e).box(w, h, TK, 0, h / 2, -TK / 2, 0);
      return;
    }
    // faixa fina entre andares
    if (e.mat !== 'concreto') b.use(PINT, e.mol).box(w, 0.09, 0.07, 0, 0.045, 0.03, b.lo ? 0 : 0.012);
    if (tipo === 'faixa') {
      const [x0, y0, x1, y1] = hole(-w / 2 + 0.06, 1.0, w / 2 - 0.06, 2.62);
      vidro(b, x0, y0, x1, y1, -0.17, 0.45, 0.02, 0.5, 0x8a97a0);
      caix(b, x0, y0, x1, y1, -0.13, 3, [0.28], 0x33383c, 0.045);
      b.use(KS.concrete, e.mol).box(w, 0.1, 0.42, 0, 2.72, 0.14, b.lo ? 0 : 0.015).box(w, 0.08, 0.2, 0, 0.95, 0.04, 0);
      return;
    }
    if (tipo === 'sacada') {
      const [x0, y0, x1, y1] = hole(-0.85, 0.06, 0.85, 2.42);
      vidro(b, x0, y0, x1, y1, -0.19, lit, cort, 0);
      caix(b, x0, y0, x1, y1, -0.15, 2, [0.72], e.mol, 0.075);
      moldura(x0, y0, x1, y1, false);
      const bw = Math.min(w - 0.2, 2.5);
      b.use(KS.concrete, tone(e.mol, 0.94)).box(bw, 0.14, 0.95, 0, 0.0, 0.47, b.lo ? 0 : 0.02);
      for (const s of [-1, 1]) b.use(KS.concrete, tone(e.mol, 0.86)).plate([[0, -0.07], [0.7, -0.07], [0.62, -0.16], [0.14, -0.42], [0, -0.44]], 0.12, s * (bw / 2 - 0.3), 0, 0, 0.012);
      grade(b, -bw / 2 + 0.04, bw / 2 - 0.04, 0.07, 0.02, 0.9, e.ferro);
      planta(b, bw / 2 - 0.32, 0.07, 0.62, 0.62, v + 1);
      if (v % 2) planta(b, -bw / 2 + 0.3, 0.07, 0.6, 0.5, v + 4);
      return;
    }
    if (tipo === 'dupla') {
      const ww = e.venez ? 0.78 : 0.98;
      const cx = w / 4;
      par(b, e).face(R(-w / 2, 0, w / 2, h), TK, 0, 0, -TK / 2, 0, [R(-cx - ww / 2, 0.86, -cx + ww / 2, 2.5), R(cx - ww / 2, 0.86, cx + ww / 2, 2.5)]);
      for (const s of [-1, 1]) {
        const x0 = s * cx - ww / 2;
        vidro(b, x0, 0.86, x0 + ww, 2.5, -0.17, lit, cort, 0);
        caix(b, x0, 0.86, x0 + ww, 2.5, -0.13, 2, [0.62], tone(e.mol, 0.97));
        moldura(x0, 0.86, x0 + ww, 2.5);
        if (e.venez !== undefined && !b.far)
          for (const q of [-1, 1]) {
            const fx = s * cx + q * (ww / 2 + 0.08 + 0.19);
            b.use(PINT, e.venez).box(0.38, 1.64, 0.035, fx, 1.68, 0.045, 0);
            b.use(PINT, tone(e.venez, 0.7));
            const n = b.lo ? 5 : 15;
            for (let i = 0; i < n; i++) b.box(0.3, b.lo ? 0.15 : 0.055, 0.012, fx, 0.96 + ((i + 0.5) * 1.44) / n, 0.066, 0, b.lo ? 0 : -0.5);
          }
      }
      return;
    }
    // janela larga (com floreira, ar-condicionado ou nada)
    const [x0, y0, x1, y1] = hole(-0.95, 0.9, 0.95, 2.45);
    vidro(b, x0, y0, x1, y1, -0.17, lit, cort, 0);
    caix(b, x0, y0, x1, y1, -0.13, 3, [0.7], tone(e.mol, 0.97));
    moldura(x0, y0, x1, y1);
    if (tipo === 'arCond') arCond(b, w / 2 - 0.46, 0.5, 0);
    if (tipo === 'floreira') {
      b.use([0.8, 0, 0.1, 0.15], 0xa9553a).box(1.8, 0.2, 0.24, 0, 0.98, 0.16, 0.02);
      const n = b.far ? 0 : b.lo ? 8 : 18;
      for (let i = 0; i < n; i++) {
        const x = -0.82 + (1.64 * i) / (n - 1);
        b.use([0.8, 0, 0, 0], tone(i % 2 ? 0x4c8238 : 0x6f9d45, 0.8 + 0.4 * rnd(i))).ball(0.09 + 0.04 * rnd(i + 3), x, 1.14 + 0.05 * rnd(i + 1), 0.16 + 0.07 * (rnd(i + 5) - 0.5), 6, 1, 0.8, 1);
        b.fine(() => b.use([0.6, 0, 0, 0], [0xd6455a, 0xf0c13c, 0xe8e4da, 0xc05aa8][(v + i) % 4]).ball(0.035, x + 0.03, 1.23 + 0.04 * rnd(i + 2), 0.2 + 0.05 * rnd(i + 8), 5, 1, 0.7, 1));
      }
      if (b.far) b.use([0.8, 0, 0, 0], 0x5c8a3e).box(1.7, 0.16, 0.2, 0, 1.14, 0.16, 0);
    }
  });

/* ------------------------------ térreo ------------------------------ */
export type Ramo = 'cafe' | 'livro' | 'pao' | 'flor' | 'moda' | 'banco';
const RAMO: Record<Ramo, { c: number; t: number; mad: number }> = {
  cafe: { c: 0x234c3c, t: 0x2f7a58, mad: 0x3b2a20 },
  livro: { c: 0x393560, t: 0x54489a, mad: 0x2b2836 },
  pao: { c: 0x8a4422, t: 0xc8703a, mad: 0x4a2f1c },
  flor: { c: 0x8c2f49, t: 0xd8607a, mad: 0x3a2c28 },
  moda: { c: 0x1f2226, t: 0x3a3f46, mad: 0x1d1f22 },
  banco: { c: 0x1f355c, t: 0x2f5288, mad: 0x24303f },
};
/** ícone em relevo no letreiro */
function icone(b: Mb, r: Ramo, x: number, y: number, z: number, s: number): void {
  const G: Surf = [0.4, 0.2, 0.05, 0];
  b.use(G, 0xf3e6c4);
  const f = (p: P2[], dz = 0) => b.face(p.map(([a, c]): P2 => [a * s, c * s]), 0.03, x, y, z + dz, b.lo ? 0 : 0.004);
  if (r === 'cafe') {
    f(rpoly([[-0.6, 0.35], [0.4, 0.35], [0.3, -0.45], [-0.5, -0.45]], 0.12, 3));
    b.lathe([[0.16 * s, -0.015], [0.27 * s, -0.015], [0.27 * s, 0.015], [0.16 * s, 0.015], [0.16 * s, -0.015]], 'z', x + 0.45 * s, y, z, 14);
    f(R(-0.7, -0.62, 0.55, -0.53));
  } else if (r === 'livro') for (const q of [-1, 1]) f([[q * 0.05, -0.45], [q * 0.8, -0.3], [q * 0.8, 0.5], [q * 0.05, 0.35]]);
  else if (r === 'pao') f(rpoly([[-0.75, -0.3], [0.75, -0.3], [0.8, 0.2], [0.4, 0.45], [-0.4, 0.45], [-0.8, 0.2]], 0.2, 4));
  else if (r === 'flor') {
    for (let i = 0; i < 6; i++) b.ball(0.24 * s, x + Math.cos(i * 1.047) * 0.42 * s, y + Math.sin(i * 1.047) * 0.42 * s, z, 8, 1, 1, 0.12);
    b.use(G, 0xe0a62c).ball(0.24 * s, x, y, z + 0.02, 8, 1, 1, 0.2);
  } else if (r === 'moda') f([[-0.25, 0.55], [-0.75, 0.3], [-0.6, -0.02], [-0.4, 0.05], [-0.4, -0.6], [0.4, -0.6], [0.4, 0.05], [0.6, -0.02], [0.75, 0.3], [0.25, 0.55], [0, 0.38]]);
  else {
    f([[-0.75, 0.15], [0.75, 0.15], [0, 0.6]]);
    f(R(-0.75, -0.6, 0.75, -0.45));
    for (const q of [-0.5, 0, 0.5]) f(R(q - 0.1, -0.45, q + 0.1, 0.15));
  }
}
export const lojaM = (w: number, r: Ramo, e: Estilo, porta: boolean): Model =>
  model(`loja${w}|${r}|${e.id}|${porta}`, (b) => {
    const { c, mad, t } = RAMO[r];
    const h = GH;
    const D = 0.62;
    const M: Surf = [0.42, 0, 0.1, 0.06];
    const x0 = -w / 2 + 0.2;
    const x1 = w / 2 - 0.2;
    // pilares e verga da cor do prédio, base de pedra
    par(b, e).box(0.2, h, TK, -w / 2 + 0.1, h / 2, -TK / 2, 0).box(0.2, h, TK, w / 2 - 0.1, h / 2, -TK / 2, 0).box(w - 0.4, h - 2.75, TK, 0, (h + 2.75) / 2, -TK / 2, 0);
    b.use(KS.concrete, e.base);
    for (const s of [-1, 1]) b.box(0.22, 0.55, 0.36, s * (w / 2 - 0.1), 0.275, -TK / 2 + 0.03, b.lo ? 0 : 0.012);
    if (b.far) {
      vidro(b, x0, 0.4, x1, 2.7, -0.1, 0.9, 0, 1, t);
      b.use(M, mad).box(x1 - x0, 0.4, 0.1, 0, 0.2, -0.08, 0);
    } else {
      // vitrine: caixa funda com o interior atrás e mercadoria na frente
      vidro(b, x0, 0, x1, 2.72, -D, 0.9, 0, 1, t);
      b.use(S.wood, tone(mad, 1.5)).box(x1 - x0, 0.03, D, 0, 0.012, -D / 2, 0);
      b.use([0.9, 0, 0, 0], 0xd9cdb6).box(x1 - x0, 0.03, D, 0, 2.735, -D / 2, 0);
      for (const s of [-1, 1]) b.use([0.9, 0, 0, 0], tone(t, 0.7)).box(0.03, 2.72, D, s * (w / 2 - 0.2), 1.36, -D / 2, 0);
      b.light(0xffe2b0, 0.9).box(x1 - x0 - 0.3, 0.02, 0.05, 0, 2.71, -0.2, 0);
      const px = porta ? x1 - 1.05 : x1;
      b.use(M, mad).box(px - x0, 0.42, 0.1, (x0 + px) / 2, 0.21, -0.07, b.lo ? 0 : 0.01);
      const n = porta ? 1 : 2;
      for (let i = 0; i < n * 2; i++) b.use(M, tone(mad, 1.55)).box((px - x0) / (n * 2) - 0.12, 0.24, 0.02, x0 + ((px - x0) * (i + 0.5)) / (n * 2), 0.21, -0.012, b.lo ? 0 : 0.008);
      caix(b, x0, 0.42, px, 2.72, -0.08, n, [0.82], mad, 0.07);
      // banqueta da vitrine com produtos
      b.use(S.wood, 0xb98f5e).box(px - x0 - 0.1, 0.04, 0.34, (x0 + px) / 2, 0.5, -0.32, 0);
      const k = b.lo ? 5 : 9;
      for (let i = 0; i < k; i++) {
        const x = x0 + 0.18 + ((px - x0 - 0.36) * i) / (k - 1);
        const q = rnd(i + e.id * 7 + (porta ? 3 : 0));
        const cc = tone([t, 0xe3b04b, 0xefe8d8, 0xb9503a, 0x5a8a9a][Math.floor(q * 5)], 0.85 + 0.3 * rnd(i));
        if (r === 'moda' && i % 3 === 1) {
          b.use([0.85, 0, 0, 0], cc).lathe([[0, 0.55], [0.13, 0.56], [0.09, 0.95], [0.15, 1.3], [0.11, 1.42], [0, 1.46]], 'y', x, 0, -0.34, 10);
          b.use(S.plastic, 0xe9ded0).ball(0.075, x, 1.6, -0.34, 8, 1, 1.25, 1);
        } else if (r === 'livro') for (let j = 0; j < 4; j++) b.use([0.6, 0, 0, 0], tone(cc, 0.7 + 0.2 * j)).box(0.05, 0.24 + 0.05 * rnd(i * 4 + j), 0.17, x + j * 0.055 - 0.08, 0.65, -0.3, 0);
        else if (r === 'flor') planta(b, x, 0.52, -0.32, 0.42 + 0.2 * q, i + e.id);
        else if (r === 'pao') b.use([0.75, 0, 0, 0], tone(0xc98a42, 0.75 + 0.4 * q)).ball(0.11, x, 0.6, -0.32, 10, 1.25, 0.72, 0.85);
        else b.use([0.4, 0, 0, 0], cc).lathe([[0, 0], [0.06, 0], [0.075, 0.03], [0.07, 0.16 + 0.12 * q], [0.03, 0.2 + 0.14 * q], [0, 0.2 + 0.14 * q]], 'y', x, 0.52, -0.32, 9);
      }
      b.glass(0xbcd6da, 0.12).box(px - x0 - 0.1, 2.24, 0.008, (x0 + px) / 2, 1.57, -0.075, 0);
      if (porta) {
        const dx = (px + x1) / 2;
        caix(b, px + 0.04, 0.02, x1 - 0.02, 2.72, -0.14, 1, [0.82], mad, 0.09);
        b.use(M, mad).box(x1 - px - 0.2, 0.55, 0.045, dx, 0.34, -0.14, b.lo ? 0 : 0.01);
        b.use(S.chrome, 0xc9a45a).cyl(0.014, 0.5, 'y', px + 0.2, 1.15, -0.09, 8, 0.004);
        b.use(KS.concrete, 0xa9a397).box(x1 - px + 0.1, 0.05, 0.5, dx, 0.01, 0.02, b.lo ? 0 : 0.012);
      }
    }
    // letreiro: tábua com frisos, ícone em relevo e luminárias de pescoço
    b.use(M, c).box(w - 0.36, 0.64, 0.12, 0, 3.18, 0.05, b.lo ? 0 : 0.02);
    b.use([0.35, 0.6, 0.05, 0], 0xc9a45a);
    for (const y of [2.9, 3.46]) b.box(w - 0.44, 0.028, 0.02, 0, y, 0.115, 0);
    if (!b.far) icone(b, r, 0, 3.18, 0.125, 0.24);
    b.fine(() => {
      for (const s of [-1, 1]) {
        b.use(FER, 0x22262a).tube([[s * w * 0.32, 3.52, 0.05], [s * w * 0.32, 3.66, 0.25], [s * w * 0.32, 3.58, 0.42]], 0.012, 6, 3).lathe([[0, 0.07], [0.03, 0.07], [0.09, 0], [0.08, 0], [0, 0.05]], 'y', s * w * 0.32, 3.5, 0.43, 12);
        b.light(0xffe2b0, 0.8).ball(0.03, s * w * 0.32, 3.52, 0.43, 8);
      }
    });
    b.use(PINT, e.mol).box(w, 0.12, 0.2, 0, h - 0.06, 0.08, b.lo ? 0 : 0.02);
  });
/** toldo de lona em gomos, com babado (centro em x, prende em y=2.86) */
export const toldoM = (w: number, r: Ramo): Model =>
  model(`toldo${w}|${r}`, (b) => {
    const n = Math.round(w / 0.34);
    const q = w / n;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + q * i;
      b.use([0.95, 0, 0.02, 0.1], i % 2 ? 0xf1eadb : RAMO[r].t).surf((u, v) => [x + u * q, -v * 0.5 - Math.sin(v * 3.1) * 0.05, v * 1.15], 1, b.lo ? 2 : 6, { two: 0.006, flip: true, crease: 80 });
      b.surf((u, v) => [x + u * q, -0.5 - v * 0.2 * (0.6 + 0.4 * Math.sin(u * Math.PI)), 1.15 + 0.015 * Math.sin(u * 3.14)], b.lo ? 2 : 6, 1, { two: 0.006, flip: true, crease: 80 });
    }
    b.use(S.steel, 0x7a7f84).cyl(0.03, w, 'x', 0, 0, 0.02, 8).cyl(0.016, w, 'x', 0, -0.52, 1.14, 6);
    for (const s of [-1, 1]) b.bar([(s * w) / 2, -0.7, 0], [(s * w) / 2, -0.52, 1.14], 0.014, 6);
  });
export const portariaM = (w: number, e: Estilo): Model =>
  model(`portaria${w}|${e.id}`, (b) => {
    const h = GH;
    const dw = 1.7;
    par(b, e).face(R(-w / 2, 0, w / 2, h), TK, 0, 0, -TK / 2, 0, [R(-dw / 2, 0, dw / 2, 2.75)]);
    b.use(KS.concrete, e.base);
    for (const s of [-1, 1]) b.box(w / 2 - dw / 2 - 0.1, 0.55, 0.08, s * (w / 4 + dw / 4 + 0.05), 0.275, 0.02, b.lo ? 0 : 0.012);
    vidro(b, -dw / 2, 0.1, dw / 2, 2.75, -0.24, 1, 0, 0.5, 0xb79a72);
    const mad = 0x4a2f1f;
    caix(b, -dw / 2, 0.02, dw / 2, 2.75, -0.18, 2, [0.8], mad, 0.11);
    if (!b.far) for (const s of [-1, 1]) {
      b.use([0.5, 0, 0.1, 0.06], mad).box(0.62, 0.6, 0.05, s * 0.42, 0.42, -0.18, b.lo ? 0 : 0.01);
      b.use(S.chrome, 0xc9a45a).cyl(0.014, 0.5, 'y', s * 0.12, 1.2, -0.12, 8, 0.004);
      b.use(FER, 0x23282c).box(0.12, 0.3, 0.1, s * (dw / 2 + 0.28), 2.0, 0.06, 0.02);
      b.light(0xffe2b0, 0.9).cyl(0.05, 0.2, 'y', s * (dw / 2 + 0.28), 2.0, 0.13, 8, 0.01);
    }
    b.at(0, 0, 0, () => casing(b, dw, 2.75, e.mol, false, 0.2));
    b.use(KS.concrete, 0xbdb6a8).box(dw + 0.7, 0.07, 0.6, 0, 0.02, 0.25, b.lo ? 0 : 0.015);
    // marquise de ferro e vidro
    b.use(FER, e.ferro).box(dw + 0.9, 0.09, 1.1, 0, 3.02, 0.55, b.lo ? 0 : 0.02);
    for (const s of [-1, 1]) b.bar([s * (dw / 2 + 0.3), 3.6, 0], [s * (dw / 2 + 0.3), 3.06, 1.0], 0.014, 5);
    b.fine(() => b.use(S.steel, 0xbfc4c8).box(0.16, 0.28, 0.04, dw / 2 + 0.28, 1.35, 0.02, 0.01));
    b.use(PINT, e.mol).box(w, 0.12, 0.2, 0, h - 0.06, 0.08, b.lo ? 0 : 0.02);
  });
/** porta de enrolar de garagem/depósito */
export const enrolarM = (w: number, e: Estilo): Model =>
  model(`enrolar${w}|${e.id}`, (b) => {
    const h = GH;
    par(b, e).face(R(-w / 2, 0, w / 2, h), TK, 0, 0, -TK / 2, 0, [R(-1.2, 0, 1.2, 2.8)]);
    b.use(KS.concrete, e.base).box(w / 2 - 1.24, 0.5, 0.06, -(w / 4 + 0.62), 0.25, 0.02, 0).box(w / 2 - 1.24, 0.5, 0.06, w / 4 + 0.62, 0.25, 0.02, 0);
    b.mud = { y0: 0, y1: 0.8, k: 0.5 };
    const n = b.far ? 1 : b.lo ? 9 : 26;
    // chapa atrás das lâminas: sem ela o tijolo aparece riscando a porta pelas frestas
    b.use([0.6, 0.3, 0.3, 0.1], 0x4d5458).box(2.4, 2.78, 0.012, 0, 1.39, -0.172, 0);
    b.use([0.5, 0.35, 0.3, 0.1], 0x7d868c);
    for (let i = 0; i < n; i++) b.box(2.4, 2.78 / n - (b.lo ? 0.02 : 0.012), 0.03, 0, (2.78 * (i + 0.5)) / n, -0.16, b.lo ? 0 : 0.01);
    b.mud = null;
    b.use(S.steel, 0x55595c).box(2.4, 0.07, 0.06, 0, 0.04, -0.14, 0);
    b.use(FER, e.ferro).box(2.6, 0.34, 0.3, 0, 2.94, 0.04, b.lo ? 0 : 0.03);
    b.use(PINT, e.mol).box(w, 0.12, 0.2, 0, h - 0.06, 0.08, b.lo ? 0 : 0.02);
  });

/* ------------------------------ arremates ------------------------------ */
/** cornija com dentes e platibanda (pé no nível do telhado) */
export const cornijaM = (w: number, e: Estilo): Model =>
  model(`cornija${w}|${e.id}`, (b) => {
    par(b, e).box(w, 0.95, 0.24, 0, 0.47, -0.12, 0);
    const p: P2[] = [[0, -0.34], [0.08, -0.32], [0.1, -0.2], [0.24, -0.12], [0.3, 0.0], [0.42, 0.04], [0.42, 0.13], [0, 0.17]];
    if (e.mat !== 'concreto') {
      b.use(PINT, e.mol).plate(b.far ? [[0, -0.3], [0.4, 0.02], [0.4, 0.13], [0, 0.17]] : p, w, 0, 0, 0, 0);
      if (!b.far) {
        const n = Math.round(w / (b.lo ? 0.5 : 0.25));
        b.use(PINT, tone(e.mol, 0.95));
        for (let i = 0; i < n; i++) b.box(w / n / 2, 0.11, 0.13, -w / 2 + ((i + 0.5) * w) / n, -0.13, 0.2, 0);
      }
    } else b.use(KS.concrete, e.mol).box(w, 0.3, 0.5, 0, -0.05, 0.12, b.lo ? 0 : 0.02);
    b.use(KS.concrete, tone(e.mol, 0.92)).box(w, 0.08, 0.36, 0, 0.98, -0.12, b.lo ? 0 : 0.014);
  });
/** pilastra de quina: tapa o encontro de duas fachadas */
export const quinaM = (h: number, e: Estilo): Model =>
  model(`quina${h}|${e.id}`, (b) => {
    if (e.mat === 'reboco') {
      par(b, e).box(0.34, h, 0.34, 0, h / 2, 0, 0);
      if (b.far) return;
      b.use(PINT, e.mol);
      const n = Math.floor(h / 0.44);
      for (let i = 0; i < n; i++) b.box(i % 2 ? 0.44 : 0.4, 0.36, i % 2 ? 0.4 : 0.44, 0, 0.2 + i * 0.44, 0, b.lo ? 0 : 0.02);
    } else par(b, e, 0.92).box(0.36, h, 0.36, 0, h / 2, 0, b.lo ? 0 : 0.01);
  });
export const caldoM = (h: number): Model =>
  model(`descida${h}`, (b) => {
    b.use([0.5, 0.4, 0.2, 0.1], 0x8f9599).cyl(0.05, h, 'y', 0, h / 2 + 0.15, 0.08, 9, 0);
    if (!b.far) for (let y = 0.8; y < h; y += 2.6) b.box(0.16, 0.035, 0.14, 0, y, 0.05, 0);
    b.tube([[0, 0.2, 0.08], [0, 0.06, 0.1], [0, 0.04, 0.24]], 0.05, 9, 2);
  });
/** miolo do prédio: tijolo cru por trás da fachada, fundos com janelas, laje de cobertura */
export const mioloM = (w: number, h: number, d: number, e: Estilo): Model =>
  model(`miolo${w}|${h}|${d}|${e.id}`, (b) => {
    // o térreo recua: atrás da vitrine há loja, não parede
    b.use(KS.brick, 0x9b5c43).box(w - 0.02, h - 3.1, d - 0.02, 0, 3.1 + (h - 3.1) / 2, 0, 0);
    b.box(w - 2.6, 3.12, d - 2.6, 0, 1.56, 0, 0);
    // laje da cobertura com manta
    b.use(KS.concrete, 0x9a9488).box(w + 0.3, 0.1, d + 0.3, 0, h + 0.03, 0, 0);
  });
/** empena/fundos distantes: parede com janelas desenhadas no material */
export const fundosM = (w: number, h: number, e: Estilo): Model =>
  model(`fundos${w}|${h}|${e.id}`, (b) => {
    b.use(KS.far(0), tone(e.cor, 0.9)).surf((u, v) => [-w / 2 + u * w, v * h, -0.018], 1, 1); // recuado: o topo da parede vizinha não disputa o mesmo plano
  });
/** casa de máquinas, antena e exaustores */
export const topoM = (i: number): Model =>
  model('topo' + i, (b) => {
    if (i === 0) {
      b.use([0.93, 0, 0.1, 0.1], 0xc9c1b0).box(2.6, 2.3, 2.2, 0, 1.15, 0, 0);
      b.use(KS.concrete, 0x99948a).box(2.9, 0.14, 2.5, 0, 2.36, 0, b.lo ? 0 : 0.02);
      b.use([0.5, 0.2, 0.3, 0.1], 0x5e6a70).box(0.85, 1.95, 0.05, 0.5, 1.0, 1.11, 0);
      b.use(S.steel, 0x9aa0a4).cyl(0.03, 3.2, 'y', -0.9, 3.9, 0, 6, 0);
      if (!b.far) for (let k = 0; k < 5; k++) b.bar([-0.9 - 0.5 + k * 0.05, 4.4 + k * 0.22, 0], [-0.9 + 0.5 - k * 0.05, 4.4 + k * 0.22, 0], 0.01, 4);
    } else {
      b.use([0.4, 0.6, 0.2, 0.1], 0xa7adb1).box(1.5, 0.9, 1.0, 0, 0.6, 0, b.lo ? 0 : 0.02);
      b.use(S.plastic, 0x2a2d30).cyl(0.36, 0.04, 'y', -0.32, 1.07, 0, 18, 0).cyl(0.36, 0.04, 'y', 0.4, 1.07, 0, 18, 0);
      b.use([0.4, 0.6, 0.2, 0.1], 0x8f9599).box(0.4, 0.35, 2.6, 0.2, 0.5, -1.7, 0);
      b.use(KS.concrete, 0x8d8a83).box(1.7, 0.16, 0.2, 0, 0.08, 0.35, 0).box(1.7, 0.16, 0.2, 0, 0.08, -0.35, 0);
    }
  });
