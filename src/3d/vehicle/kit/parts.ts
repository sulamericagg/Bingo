/* ============================================================
 *  PEÇAS DE CAMINHÃO — malhas. Cada função desenha UMA peça no referencial do encaixe, no tamanho
 *  pedido, dentro da malha do grupo onde está presa (não custa chamada de desenho).
 *  +z frente, +y cima, +x lado do motorista. Desenho próprio, sem marca.
 * ============================================================ */
import { wing } from '../../model/auto';
import { clamp, mix, type Mb, rpoly, rrect, type P2, type P3 } from '../../model/mb';
import { S } from '../../model/mats';
import { K } from '../../model/parts';
import type { Spot, Surf } from '../skin/surf';
import { BEDS } from './bed';
import type { Finish, Slot } from './spec';

export interface Lamp {
  kind: 'farol' | 'milha' | 'teto' | 'marca' | 'freio';
  p: P3;
  /** para onde aponta */
  d: P3;
  r: number;
  color: number;
}
export interface Ctx {
  /** cor da lataria e do detalhe (ou os códigos da pintura) */
  body: number;
  trim: number;
  lamps: Lamp[] | null;
  /** superfícies que aceitam adesivo (nulo nos níveis de longe) */
  skins?: Spot[] | null;
  /** tem carroceria em cima do quadro (caminhão que não puxa carreta) */
  /** só uma parte da carroceria (bed.ts) */
  layer?: 'caixa' | 'tampa' | 'carga';
  bed?: boolean;
}
/** curva da frente do caminhão vista de cima */
export interface Front {
  /** meia largura, z no centro, recuo nas pontas, raio da quina, volta para trás */
  hw: number;
  z: number;
  bow: number;
  rc: number;
  wrap: number;
}
/** encaixe: onde a peça prende e quanto espaço tem */
export interface Socket {
  at: P3;
  ry?: number;
  rx?: number;
  /** repete espelhado do outro lado */
  both?: boolean;
  /** meia largura / comprimento / altura disponíveis */
  w?: number;
  len?: number;
  h?: number;
  front?: Front;
  /** arcos dos para-lamas: raio da roda e eixos (z) */
  r?: number;
  axles?: number[];
  /** carroceria: tamanho em relação ao caminhão grande (1) */
  k?: number;
  /** abaulado do lugar (quanto a ponta desce, em m) */
  crown?: number;
  /** a peça é do chassi (grade desenhada pelo próprio modelo) */
  own?: (b: Mb, c: Ctx, kind: string, fin: Finish) => void;
}
export type Draw = (b: Mb, k: Socket, z: number, f: Finish, c: Ctx) => void;

export function fin(b: Mb, f: Finish, c: Ctx): Mb {
  if (f === 'pintado') return b.use(S.paint, c.body);
  if (f === 'detalhe') return b.use(S.paint, c.trim);
  if (f === 'cromado') return b.use(S.chrome, K.chrome);
  if (f === 'aco') return b.use([0.27, 0.95, 0, 0.04], 0xc6cace);
  return b.use([0.4, 0, 0, 0], 0x141618);
}
/** cromado em peça que nunca é pintada */
const chrome = (b: Mb) => b.use(S.chrome, K.chrome);
const dark = (b: Mb) => b.use(S.plastic, 0x121416);
function note(b: Mb, c: Ctx, kind: Lamp['kind'], x: number, y: number, z: number, r: number, color: number, d: P3 = [0, 0, 1]): void {
  c.lamps?.push({ kind, p: b.mark(x, y, z), d: b.mark(d[0], d[1], d[2], 0), r, color });
}

/** área que aceita adesivo: centro, largura e altura (m), virada para +z local; `deep` = projeta em chapa curva (skin/surf.ts) */
export function spot(b: Mb, c: Ctx, surf: Surf, w: number, h: number, x: number, y: number, z: number, ry = 0, rx = 0, deep = 0): void {
  // primeiro inclina com a chapa, depois vira para fora (duas voltas separadas: a ordem dos giros não depende de quem usou antes)
  if (c.skins) b.at(x, y, z, () => b.at(0, 0, 0, () => c.skins!.push({ surf, p: b.mark(0, 0, 0), up: b.mark(0, 1, 0, 0), out: b.mark(0, 0, 1, 0), w, h, deep, cab: false }), 0, ry), rx);
}

/** igual, para vidro curvo: `f(u, v)` = ponto da superfície, u da esquerda para a direita de quem olha, v de baixo para cima */
export function spotSheet(b: Mb, c: Ctx, surf: Surf, w: number, h: number, f: (u: number, v: number) => P3): void {
  const grid = Array.from({ length: 21 }, (_, i) => Array.from({ length: 4 }, (_, j) => b.mark(...f(i / 20, j / 3))));
  c.skins?.push({ surf, p: grid[10][1], up: b.mark(0, 1, 0, 0), out: b.mark(0, 0, 1, 0), w, h, deep: 0, cab: false, grid });
}

/** farol redondo de carcaça funda, refletor em gomos, lente com estrias; aponta para +z */
export function roundLamp(b: Mb, c: Ctx, r: number, f: Finish, o: { color?: number; kind?: Lamp['kind']; grid?: boolean; k?: number } = {}): void {
  const col = o.color ?? 0xfff3d8;
  fin(b, f, c).lathe([[0, -r * 1.05], [r * 0.34, -r * 1.02], [r * 0.7, -r * 0.8], [r * 0.98, -r * 0.35], [r * 1.09, -r * 0.05], [r * 1.12, r * 0.1], [r * 1.08, r * 0.2], [r, r * 0.21], [r * 0.985, r * 0.1]], 'z', 0, 0, 0, 24);
  if (b.far) {
    b.light(col, 0.5).cyl(r, 0.01, 'z', 0, 0, r * 0.1, 10, 0);
  } else {
    chrome(b).lathe([[0, -r * 0.42], [r * 0.3, -r * 0.38], [r * 0.65, -r * 0.18], [r * 0.985, r * 0.1]], 'z', 0, 0, 0, 24);
    b.light(col, o.k ?? 0.75).lathe([[0, -r * 0.4], [r * 0.26, -r * 0.34], [r * 0.24, -r * 0.05], [0, r * 0.02]].map(([a, q]) => [a, q] as P2), 'z', 0, 0, 0, 14);
    b.fine(() => {
      chrome(b).lathe([[0, r * 0.03], [r * 0.2, r * 0.01], [r * 0.27, -r * 0.06]].reverse() as P2[], 'z', 0, 0, 0, 14);
      b.glass(col, 0.16).lathe([[r * 0.99, r * 0.13], [r * 0.7, r * 0.24], [r * 0.35, r * 0.3], [0, r * 0.32]], 'z', 0, 0, 0, 24);
      // estrias da lente
      b.glass(0xffffff, 0.2);
      for (let i = -3; i <= 3; i++) {
        const h = Math.sqrt(1 - (i / 4) ** 2) * r * 0.92;
        b.box(r * 0.03, h * 2, r * 0.02, (i / 4) * r, 0, r * (0.3 - 0.16 * (i / 4) ** 2), 0);
      }
    });
    if (o.grid) {
      fin(b, f, c);
      for (const q of [-0.42, 0, 0.42]) {
        const h = Math.sqrt(1 - q * q) * r * 1.03;
        b.bar([q * r, -h, r * 0.36], [q * r, h, r * 0.36], r * 0.035, 6).bar([-h, q * r, r * 0.39], [h, q * r, r * 0.39], r * 0.035, 6);
      }
      b.lathe([[r * 1.02, r * 0.18], [r * 1.09, r * 0.2], [r * 1.09, r * 0.36], [r * 1.02, r * 0.4], [r * 0.98, r * 0.36], [r * 0.99, r * 0.2]], 'z', 0, 0, 0, 24);
    }
  }
  note(b, c, o.kind ?? 'milha', 0, 0, r * 0.35, r, col);
}
/** célula de LED: caixa com aletas atrás e n×m refletores */
function ledPod(b: Mb, c: Ctx, w: number, h: number, nx: number, ny: number, f: Finish, kind: Lamp['kind']): void {
  fin(b, f, c).box(w, h, 0.05, 0, 0, -0.02, 0.012);
  dark(b);
  b.fine(() => {
    const n = Math.max(3, Math.round(w / 0.035));
    for (let i = 0; i < n; i++) b.box(0.007, h * 0.86, 0.035, -w / 2 + ((i + 0.5) * w) / n, 0, -0.058, 0.002);
  });
  b.use(S.plastic, 0x0b0c0d).box(w * 0.94, h * 0.84, 0.006, 0, 0, 0.0055, 0.002);
  if (b.far) {
    b.light(0xf0f6ff, 0.6).box(w * 0.9, h * 0.6, 0.004, 0, 0, 0.01, 0);
  } else
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        const x = -w * 0.47 + ((i + 0.5) * w * 0.94) / nx;
        const y = -h * 0.42 + ((j + 0.5) * h * 0.84) / ny;
        const r = Math.min((w * 0.94) / nx, (h * 0.84) / ny) * 0.45;
        chrome(b).lathe([[0, 0.001], [r * 0.45, 0.002], [r, 0.0125]], 'z', x, y, 0.004, 12);
        b.light(0xf0f6ff, 0.95).lathe([[r * 0.42, 0.003], [r * 0.3, 0.012], [0, 0.015]], 'z', x, y, 0.004, 8);
      }
  b.fine(() => b.glass(0xe8f4ff, 0.1).box(w * 0.94, h * 0.84, 0.004, 0, 0, 0.02, 0.002));
  note(b, c, kind, 0, 0, 0.03, Math.max(w, h) * 0.4, 0xf0f6ff);
}
/** cerâmica da corneta: bocal, garganta e boca aberta com lábio */
function trumpet(b: Mb, L: number, r: number, f: Finish, c: Ctx): void {
  const n = b.lo ? 5 : 11;
  const out: P2[] = [];
  const inn: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const q = r * (0.16 + 0.12 * t + 0.72 * t ** 5);
    out.push([q, t * L]);
    if (i > n * 0.55) inn.push([q * 0.93, t * L]);
  }
  fin(b, f, c).lathe([[0, -0.07], [r * 0.42, -0.07], [r * 0.5, -0.055], [r * 0.5, -0.012], [r * 0.42, 0], ...out, [r * 1.04, L + r * 0.05], [r * 0.99, L + r * 0.09], ...inn.reverse()], 'z', 0, 0, 0, 24);
  b.use(S.plastic, 0x08090a).cyl(r * 0.4, 0.004, 'z', 0, 0, L * 0.66, 12, 0);
}

/* ------------------------------ antena ------------------------------ */
const antena: Record<string, Draw> = {
  chicote(b, _k, z, _f, c) {
    if (b.far) return;
    dark(b).lathe([[0, 0], [0.034, 0], [0.036, 0.012], [0.022, 0.03], [0, 0.032]], 'y', 0, 0, 0, 18);
    // mola
    const p: P3[] = [];
    const m = b.lo ? 20 : 70;
    for (let i = 0; i <= m; i++) p.push([Math.cos((i / 10) * 6.283) * 0.0125, 0.03 + (i / m) * 0.09, Math.sin((i / 10) * 6.283) * 0.0125]);
    chrome(b).tube(p, 0.0034, 5, 1).cyl(0.014, 0.03, 'y', 0, 0.13, 0, 12, 0.004);
    const L = 1.35 * z;
    b.use(S.steel, 0xb9bec3).tube([[0, 0.14, 0], [0.004, 0.14 + L * 0.4, -0.012 * z], [0.012, 0.14 + L * 0.75, -0.06 * z], [0.02, 0.14 + L, -0.15 * z]], 0.0052, 6, 5);
    b.use(S.plastic, c.trim === 0xff0080 ? 0xc8281e : c.trim).ball(0.017, 0.02, 0.14 + L, -0.15 * z, 10);
  },
  px(b, _k, z) {
    chrome(b).box(0.07, 0.012, 0.07, 0, 0.004, 0, 0.004);
    dark(b).lathe([[0.03, 0.01], [0.027, 0.05], [0.017, 0.07], [0.015, 0.09]], 'y', 0, 0, 0, 16);
    const h = 0.62 * z;
    b.use([0.35, 0, 0, 0], 0xf0ede4).cyl(0.0135, h, 'y', 0, 0.09 + h / 2, 0, 12, 0.002);
    b.use([0.35, 0, 0, 0], 0xc8281e).cyl(0.0185, 0.13, 'y', 0, 0.09 + h * 0.62, 0, 14, 0.006).cyl(0.0145, 0.03, 'y', 0, 0.09 + h * 0.3, 0, 12, 0);
    chrome(b).cyl(0.017, 0.03, 'y', 0, 0.1 + h, 0, 14, 0.005);
    if (b.far) return;
    b.use(S.steel, 0xc3c8cc).tube([[0, 0.11 + h, 0], [0, 0.11 + h + 0.4 * z, 0], [0.006, 0.11 + h + 0.95 * z, -0.03 * z]], 0.0046, 6, 4);
    chrome(b).ball(0.012, 0.006, 0.11 + h + 0.95 * z, -0.03 * z, 8);
  },
  satelite(b, _k, z, f, c) {
    const r = 0.21 * z;
    dark(b).lathe([[0, 0], [r * 0.92, 0], [r * 0.95, 0.02], [r * 0.9, 0.05], [0, 0.05]], 'y', 0, 0, 0, 30);
    fin(b, f, c).lathe([[r * 0.97, 0.045], [r, 0.06], [r * 0.99, 0.1 * z], [r * 0.86, 0.19 * z], [r * 0.6, 0.255 * z], [r * 0.3, 0.282 * z], [0, 0.29 * z]], 'y', 0, 0, 0, 34);
    chrome(b).lathe([[r * 1.0, 0.052], [r * 1.02, 0.058], [r * 1.0, 0.068]], 'y', 0, 0, 0, 34);
  },
  barbatana(b, _k, z, f, c) {
    fin(b, f, c);
    // seções de baixo para cima: base larga, ponta fina para trás
    const s: P3[][] = [];
    const n = b.lo ? 4 : 9;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const e = 1 - (1 - t) ** 1.6;
      const w = 0.045 * (1 - t) ** 0.7 + 0.004;
      const a = mix(0.17, -0.12, e);
      const q = mix(-0.17, -0.185, t);
      s.push(Array.from({ length: 14 }, (_, j) => {
        const g = (j / 14) * Math.PI * 2;
        return [Math.sin(g) * w * z * (0.6 + 0.4 * Math.cos(g)), t * 0.15 * z, mix(q, a, 0.5 + 0.5 * -Math.cos(g)) * z] as P3;
      }));
    }
    b.loft(s, 40);
    b.use(S.rubber, 0x101113).box(0.075 * z, 0.01, 0.33 * z, 0, 0.002, -0.01, 0.004);
  },
};

/* ------------------------------ buzina ------------------------------ */
const buzina: Record<string, Draw> = {
  dupla(b, _k, z, f, c) {
    for (const [x, L] of [[-0.11, 0.62], [0.11, 0.5]] as P2[])
      b.at(x * z, 0.1 * z, -0.2 * z, () => {
        trumpet(b, L * z, 0.075 * z, f, c);
        fin(b, f, c).cyl(0.012, 0.1 * z, 'y', 0, -0.05 * z, 0.02, 10, 0.003).cyl(0.01, 0.09 * z, 'y', 0, -0.052 * z, L * 0.62 * z, 10, 0.003);
        chrome(b).box(0.05, 0.008, 0.06, 0, -0.097 * z, 0.02, 0.003).box(0.05, 0.008, 0.06, 0, -0.097 * z, L * 0.62 * z, 0.003);
      });
    b.fine(() => b.use(S.rubber, 0x141517).tube([[-0.11 * z, 0.1 * z, -0.27 * z], [0, 0.09 * z, -0.33 * z], [0.11 * z, 0.1 * z, -0.27 * z]], 0.009, 8, 5).tube([[0, 0.09 * z, -0.33 * z], [0, 0.02, -0.38 * z], [0, -0.03, -0.38 * z]], 0.009, 8, 4));
  },
  trio(b, _k, z, f, c) {
    fin(b, f, c).box(0.46 * z, 0.03, 0.04, 0, 0.03, -0.12 * z, 0.008).box(0.46 * z, 0.03, 0.04, 0, 0.03, 0.14 * z, 0.008);
    for (const [x, L, r] of [[-0.17, 0.72, 0.07], [0, 0.58, 0.078], [0.17, 0.46, 0.07]] as P3[])
      b.at(x * z, 0.1 * z, -0.2 * z, () => {
        trumpet(b, L * z, r * z, f, c);
        chrome(b).cyl(0.014, 0.05 * z, 'y', 0, -0.045 * z, 0.08 * z, 10, 0.003).cyl(0.014, 0.05 * z, 'y', 0, -0.045 * z, 0.34 * z, 10, 0.003);
      });
    b.fine(() => b.use(S.rubber, 0x141517).tube([[-0.17 * z, 0.1 * z, -0.27 * z], [0, 0.1 * z, -0.31 * z], [0.17 * z, 0.1 * z, -0.27 * z]], 0.009, 8, 6));
  },
  comboio(b, _k, z, f, c) {
    // cinco cornetas saindo de um coletor, como em locomotiva
    dark(b).box(0.3 * z, 0.05, 0.13, 0, 0.02, -0.12 * z, 0.012);
    fin(b, f, c).cyl(0.05 * z, 0.34 * z, 'x', 0, 0.13 * z, -0.12 * z, 18, 0.015).box(0.1 * z, 0.09 * z, 0.09, 0, 0.07 * z, -0.12 * z, 0.015);
    const q: [number, number, number, number, number][] = [[-0.13, 0.13, 0.6, 0.07, 0], [0.0, 0.13, 0.44, 0.066, 0], [0.13, 0.13, 0.52, 0.068, 0], [-0.065, 0.235, 0.36, 0.06, 0], [0.065, 0.235, 0.3, 0.056, 1]];
    for (const [x, y, L, r, back] of q)
      b.at(x * z, y * z, -0.1 * z, () => trumpet(b, L * z, r * z, f, c), 0, back ? Math.PI : 0);
    b.fine(() => b.use(S.iron, 0x7d6a45).tube([[0.18 * z, 0.13 * z, -0.12 * z], [0.24 * z, 0.12 * z, -0.12 * z], [0.24 * z, 0.0, -0.14 * z]], 0.011, 8, 4));
  },
};

/* ------------------------------ frente: para-choque, milha, grade, pala ------------------------------ */
/** ponto e normal (vista de cima) na curva da frente; s de −1 a 1 */
export function along(f: Front, s: number): { x: number; z: number; nx: number; nz: number } {
  const a = Math.abs(s);
  const g = Math.sign(s) || 1;
  const xi = f.hw - f.rc;
  const zs = (x: number) => f.z - f.bow * (x / f.hw) ** 3;
  if (a <= 0.66) {
    const x = (a / 0.66) * xi;
    const d = (-3 * f.bow * (x / f.hw) ** 2) / f.hw;
    const l = Math.hypot(d, 1);
    return { x: g * x, z: zs(x), nx: (g * -d) / l, nz: 1 / l };
  }
  const zc = zs(xi) - f.rc;
  if (a <= 0.88) {
    const t = ((a - 0.66) / 0.22) * Math.PI * 0.5;
    return { x: g * (xi + Math.sin(t) * f.rc), z: zc + Math.cos(t) * f.rc, nx: g * Math.sin(t), nz: Math.cos(t) };
  }
  return { x: g * f.hw, z: zc - ((a - 0.88) / 0.12) * f.wrap, nx: g, nz: 0 };
}
/** perfil [y, saliência][] (de cima para baixo) varrido pela frente e pelas quinas */
export function sweep(b: Mb, f: Front, prof: P2[], o: { s0?: number; s1?: number; two?: number; n?: number; crease?: number; cut?: (s: number, v: number) => number } = {}): void {
  const n = b.lo ? 12 : (o.n ?? 40);
  const m = prof.length - 1;
  const s0 = o.s0 ?? -1;
  const s1 = o.s1 ?? 1;
  b.surf(
    (u, v) => {
      const s = mix(s0, s1, v);
      const q = along(f, s);
      const [y, d] = prof[Math.round(u * m)];
      return [q.x + q.nx * d, y + (o.cut ? o.cut(s, u) : 0), q.z + q.nz * d];
    },
    m,
    n,
    { two: o.two ?? 0.02, crease: o.crease ?? 40 },
  );
}
/** tubo que acompanha a frente a uma altura, afastado `d` */
function hoop(b: Mb, f: Front, y: number, d: number, s: number, r: number): void {
  const p: P3[] = [];
  const n = b.lo ? 6 : 14;
  for (let i = 0; i <= n; i++) {
    const q = along(f, mix(-s, s, i / n));
    p.push([q.x + q.nx * d, y, q.z + q.nz * d]);
  }
  b.tube(p, r, 10, 1);
}
const rivets = (b: Mb, f: Front, y: number, d: number, n: number, s: number): void => {
  b.fine(() => {
    chrome(b);
    for (let i = 0; i < n; i++) {
      const q = along(f, mix(-s, s, i / (n - 1)));
      b.ball(0.0095, q.x + q.nx * d, y, q.z + q.nz * d, 7);
    }
  });
};
const parachoque: Record<string, Draw> = {
  liso(b, k, _z, f, c) {
    const F = k.front!;
    const h = k.h!;
    const y = k.at[1];
    fin(b, f, c);
    sweep(b, F, [[y + h, -0.012], [y + h * 0.97, 0.012], [y + h * 0.8, 0.034], [y + h * 0.5, 0.046], [y + h * 0.2, 0.036], [y + 0.02, 0.014], [y, -0.012]], { two: 0.03 });
    b.use(S.plastic, 0x17191b);
    sweep(b, F, [[y - 0.002, 0.004], [y - 0.05, 0.016], [y - h * 0.16, -0.012]], { two: 0.02, s0: -0.93, s1: 0.93 });
    b.fine(() => {
      b.use(S.rubber, 0x0c0d0e);
      sweep(b, F, [[y + h * 0.265, 0.0415], [y + h * 0.25, 0.0445], [y + h * 0.235, 0.0405]], { two: 0.004, s0: -0.6, s1: 0.6 });
    });
  },
  lamina(b, k, z, f, c) {
    // chapa larga de borda enrolada, rebites e barbela com furos
    const F = { ...k.front!, wrap: k.front!.wrap * 1.15 };
    const h = k.h!;
    const y1 = k.at[1] + h;
    const y0 = y1 - h * 1.22 * z;
    const d = 0.035;
    fin(b, f, c);
    sweep(b, F, [[y1 + 0.004, d - 0.03], [y1 + 0.012, d - 0.012], [y1 + 0.004, d + 0.008], [y1 - 0.02, d + 0.012], [y1 - 0.045, d + 0.002], [mix(y1, y0, 0.3), d + 0.02], [mix(y1, y0, 0.6), d + 0.026], [y0 + 0.05, d + 0.008], [y0 + 0.022, d + 0.018], [y0 + 0.004, d + 0.014], [y0 - 0.004, d - 0.004], [y0 + 0.006, d - 0.024]], { two: 0.012, n: 52, crease: 50 });
    rivets(b, F, y1 - 0.034, d + 0.008, 17, 0.62);
    rivets(b, F, y0 + 0.038, d + 0.014, 17, 0.62);
    // olhais do reboque
    b.both(() => b.at(0.42, y0 + 0.13, along(F, 0.25).z + d + 0.02, () => {
      b.use(S.plastic, 0x0a0b0c).box(0.11, 0.09, 0.006, 0, 0, 0, 0.02);
      b.use(S.iron, 0xb3261a).tube([[-0.028, 0, -0.03], [-0.028, 0, 0.035], [0, 0, 0.055], [0.028, 0, 0.035], [0.028, 0, -0.03]], 0.011, 8, 4);
    }));
  },
  quebramato(b, k, z, f, c) {
    const F = k.front!;
    const h = k.h!;
    const y0 = k.at[1];
    fin(b, f, c);
    // viga de aço dobrada, com quinas vivas
    const t = y0 + h * 0.99;
    sweep(b, F, [[t, -0.02], [t, 0.05], [t - 0.05, 0.085], [y0 + h * 0.34, 0.085], [y0 + h * 0.1, 0.03], [y0 + h * 0.05, -0.02]], { two: 0.014, n: 44, crease: 20 });
    // armação: duas chapas recortadas e tubos que seguem a frente
    const top = y0 + h + 0.92 * z * (k.len ?? 1);
    const zf = along(F, 0.3).z;
    const px = 0.43 * (F.hw / 1.245);
    b.both(() => {
      fin(b, f, c).plate(rpoly([[zf + 0.05, y0 + h * 0.5, 0.02], [zf + 0.2, y0 + h * 0.62, 0.05], [zf + 0.2, top - 0.12, 0.12], [zf + 0.135, top + 0.03, 0.04], [zf + 0.09, top, 0.03], [zf + 0.105, y0 + h * 0.98, 0.08]], 0.05, b.lo ? 1 : 4), 0.022, px, 0, 0, 0.004);
      // proteção do farol
      const a = along(F, 0.44);
      const e = along(F, 0.7);
      const up = y0 + h + 0.2 * z;
      b.tube([[px, y0 + h * 0.98 + 0.1 * z, zf + 0.16], [a.x, up, a.z + 0.15], [e.x + e.nx * 0.12, up - 0.02, e.z + e.nz * 0.12], [e.x + e.nx * 0.13, y0 + h * 0.8, e.z + e.nz * 0.1], [e.x + e.nx * 0.05, y0 + h * 0.55, e.z + e.nz * 0.05]], 0.021, 12, 6);
    });
    fin(b, f, c);
    const n = 4;
    for (let i = 0; i < n; i++) {
      const y = mix(y0 + h + 0.12, top - 0.06, i / (n - 1));
      hoop(b, F, y, 0.175, 0.31, i === n - 1 ? 0.027 : 0.02);
    }
    b.fine(() => {
      b.use(S.steel, K.steel);
      for (const s of [1, -1]) for (const y of [y0 + h * 0.62, y0 + h * 0.8]) b.cyl(0.016, 0.012, 'x', s * (px + 0.016 * s * s), y, zf + 0.13, 6, 0.003);
    });
    // manilhas vermelhas
    b.both(() => b.at(0.62 * (F.hw / 1.245), y0 + h * 0.52, along(F, 0.36).z + 0.09, () => {
      fin(b, f, c).box(0.05, 0.1, 0.07, 0, 0, 0.0, 0.008);
      b.use(S.paint, 0xb3261a).tube([[-0.034, 0.01, 0.02], [-0.04, -0.03, 0.04], [0, -0.085, 0.055], [0.04, -0.03, 0.04], [0.034, 0.01, 0.02]], 0.012, 8, 5);
      b.use(S.steel, K.steel).cyl(0.011, 0.1, 'x', 0, 0.012, 0.02, 10, 0.003);
    }));
  },
};
/** proteção tubular presa por fora do para-choque, qualquer que seja ele */
const legs = (b: Mb, k: Socket, x: number, y0: number, y1: number, d: number): void => {
  const F = k.front!;
  const q = along(F, (0.66 * x) / (F.hw - F.rc));
  b.both(() => b.tube([[q.x, y0 - 0.02, q.z - 0.05], [q.x + q.nx * d * 0.6, y0, q.z + q.nz * d * 0.6], [q.x + q.nx * d, y0 + 0.07, q.z + q.nz * d], [q.x + q.nx * d, y1 - 0.06, q.z + q.nz * d], [q.x + q.nx * d * 0.7, y1, q.z + q.nz * d * 0.7]], 0.027, 12, 5));
};
const guarda: Record<string, Draw> = {
  baixa(b, k, z, f, c) {
    const F = k.front!;
    const y = k.at[1] - 0.02;
    fin(b, f, c);
    hoop(b, F, y, 0.15, 0.66 * z, 0.034);
    hoop(b, F, y + 0.13, 0.15, 0.6 * z, 0.024);
    b.both(() => { const e = along(F, 0.66 * z); const g = along(F, 0.6 * z); b.tube([[e.x + e.nx * 0.15, y, e.z + e.nz * 0.15], [e.x + e.nx * 0.1 + 0.02, y + 0.05, e.z + e.nz * 0.1 - 0.02], [g.x + g.nx * 0.15, y + 0.13, g.z + g.nz * 0.15]], 0.026, 10, 4); });
    dark(b);
    b.both(() => { for (const s of [0.2, 0.46]) { const q = along(F, s * z); b.bar([q.x, y + 0.06, q.z - 0.02], [q.x + q.nx * 0.15, y + 0.02, q.z + q.nz * 0.15], 0.02, 8); } });
  },
  alta(b, k, z, f, c) {
    const F = k.front!;
    const y0 = k.at[1] + 0.06;
    const y1 = k.at[1] + k.h! + 0.5 * z;
    const d = 0.17;
    fin(b, f, c);
    legs(b, k, 0.5 * z, y0, y1, d);
    hoop(b, F, y1 - 0.06, d, 0.36 * z, 0.027);
    hoop(b, F, y0 + 0.1, d, 0.36 * z, 0.027);
    for (let i = 1; i < 4; i++) hoop(b, F, mix(y0 + 0.1, y1 - 0.06, i / 4), d, 0.35 * z, 0.015);
    b.both(() => { const a = along(F, 0.36 * z); const e = along(F, 0.7 * z); b.tube([[a.x + a.nx * d, y0 + k.h! * 0.75, a.z + a.nz * d], [(a.x + e.x) / 2, y0 + k.h! * 0.8, a.z + a.nz * d - 0.02], [e.x + e.nx * 0.12, y0 + k.h! * 0.62, e.z + e.nz * 0.12], [e.x + e.nx * 0.1, y0 + 0.1, e.z + e.nz * 0.1], [a.x + a.nx * d, y0 + 0.08, a.z + a.nz * d]], 0.022, 10, 5); });
    dark(b).box(0.42, 0.11, 0.01, 0, y0 + 0.32, along(F, 0).z + d + 0.012, 0.004);
  },
  faroleira(b, k, z, f, c) {
    const F = k.front!;
    const y0 = k.at[1] + 0.06;
    const y1 = k.at[1] + k.h! + 0.16 * z;
    fin(b, f, c);
    legs(b, k, 0.42 * z, y0, y1, 0.16);
    hoop(b, F, y1 - 0.08, 0.16, 0.5 * z, 0.026);
    hoop(b, F, y0 + 0.08, 0.16, 0.3 * z, 0.022);
    b.both(() => {
      for (const s of [0.12, 0.37]) {
        const q = along(F, s * z);
        b.at(q.x + q.nx * 0.18, y1 + 0.045, q.z + q.nz * 0.18, () => roundLamp(b, c, 0.085, f, { grid: true }), 0, Math.atan2(q.nx, q.nz) * 0.4);
        chrome(b).cyl(0.012, 0.06, 'y', q.x + q.nx * 0.16, y1 - 0.045, q.z + q.nz * 0.16, 10, 0.003);
      }
    });
  },
};
const spread = (b: Mb, k: Socket, xs: number[], d: number, fn: () => void): void => {
  const F = k.front!;
  b.both(() => {
    for (const x of xs) {
      const q = along(F, (0.66 * x) / (F.hw - F.rc));
      b.at(q.x + q.nx * d, k.at[1], q.z + q.nz * d, fn, 0, Math.atan2(q.nx, q.nz) * 0.4);
    }
  });
};
const milha: Record<string, Draw> = {
  redondo(b, k, z, f, c) {
    const w = k.w!;
    spread(b, k, [w * 0.42, w * 0.8], 0.09, () => {
      b.at(0, 0.02, 0, () => roundLamp(b, c, 0.078 * z, f));
      chrome(b).cyl(0.012, 0.05, 'y', 0, -0.075 * z, -0.03, 10, 0.003).box(0.05, 0.012, 0.09, 0, -0.095 * z, -0.045, 0.004);
    });
  },
  amarelo(b, k, z, f, c) {
    spread(b, k, [k.w! * 0.66], 0.1, () => {
      b.at(0, 0.02, 0, () => roundLamp(b, c, 0.108 * z, f, { color: 0xffc23a, grid: true }));
      dark(b).cyl(0.014, 0.06, 'y', 0, -0.1 * z, -0.03, 10, 0.003).box(0.06, 0.014, 0.1, 0, -0.125 * z, -0.045, 0.004);
    });
  },
  led(b, k, z, f, c) {
    spread(b, k, [k.w! * 0.62], 0.075, () => {
      ledPod(b, c, 0.26 * z, 0.13 * z, 4, 2, f, 'milha');
      dark(b).box(0.29 * z, 0.018, 0.03, 0, -0.078 * z, -0.03, 0.005);
    });
  },
};
/** grade: moldura e miolo na curva da frente; k.w = meia largura, k.h = altura, k.at = centro de baixo */
const gradeOf = (kind: 'laminas' | 'colmeia' | 'barras'): Draw => (b, k, _z, f, c) => {
  if (k.own) return k.own(b, c, kind, f);
  const F = k.front!;
  const w = k.w!;
  const h = k.h!;
  const y0 = k.at[1];
  const zz = (x: number) => F.z - F.bow * (Math.abs(x) / F.hw) ** 3 - (k.crown ?? 0) * 0;
  const taper = k.len ?? 1;
  const half = (y: number) => w * mix(taper, 1, clamp((y - y0) / h, 0, 1));
  // fundo escuro
  b.use(S.plastic, 0x08090a);
  b.surf((u, v) => { const y = mix(y0 + h, y0, u); const x = (v * 2 - 1) * half(y); return [x, y, zz(x) - 0.045]; }, 2, b.lo ? 6 : 12, {});
  // moldura de canto redondo
  const o = rpoly([[-w * taper, y0, 0.07], [w * taper, y0, 0.07], [w, y0 + h, 0.12], [-w, y0 + h, 0.12]], 0.07, b.lo ? 2 : 7);
  fin(b, f === 'preto' ? 'cromado' : f, c);
  b.tube([...o, o[0]].map(([x, y]) => [x, y, zz(x) + 0.004] as P3), 0.026, b.lo ? 5 : 9, 1, false);
  fin(b, f, c);
  if (kind === 'laminas') {
    const n = b.far ? 3 : b.lo ? 5 : Math.max(4, Math.round(h / 0.082));
    for (let i = 0; i < n; i++) {
      const y = mix(y0, y0 + h, (i + 0.5) / n);
      const q = half(y) - 0.02;
      b.surf((u, v) => { const x = (v * 2 - 1) * q; return [x, y + 0.024 - u * 0.05, zz(x) - 0.028 + Math.sin(u * Math.PI) * 0.03 + u * 0.008]; }, b.lo ? 1 : 4, b.lo ? 5 : 14, { two: 0.006, crease: 50 });
    }
  } else if (kind === 'barras') {
    const n = b.far ? 7 : Math.round((w * 2) / 0.066);
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * 2 - 1;
      const x0 = t * (w * taper - 0.035);
      const x1 = t * (w - 0.035);
      b.bar([x0, y0 + 0.02, zz(x0) - 0.012], [x1, y0 + h - 0.02 - (Math.abs(t) > 0.93 ? 0.05 : 0), zz(x1) - 0.012], 0.0135, 8);
    }
  } else if (!b.far) {
    const q = 0.047;
    for (let j = 0; j < h / (q * 1.72); j++)
      for (let i = -Math.ceil(w / (q * 1.5)); i <= w / (q * 1.5); i++) {
        const x = i * q * 1.5;
        const y = y0 + 0.045 + (j + (Math.abs(i) % 2) * 0.5) * q * 1.72;
        if (Math.abs(x) > half(y) - 0.035 || y > y0 + h - 0.035) continue;
        const p = Array.from({ length: 4 }, (_, g) => [x + Math.cos((g / 6) * 6.2832) * q * 0.96, y + Math.sin((g / 6) * 6.2832) * q * 0.96, zz(x) - 0.012] as P3);
        for (let g = 0; g < 3; g++) b.bar(p[g], p[g + 1], 0.0062, b.lo ? 4 : 6);
      }
  }
  // emblema
  const r = Math.min(0.11, h * 0.34);
  const y = y0 + h * 0.56;
  b.use(S.paint, c.body).cyl(r, 0.03, 'z', 0, y, F.z + 0.018, 26, 0.008);
  chrome(b).lathe([[r, 0], [r * 1.12, 0], [r * 1.12, 0.024], [r, 0.03]], 'z', 0, y, F.z + 0.012, 26);
  b.decal('gearW', r * 1.6, r * 1.6, 0, y, F.z + 0.0345);
};
const grade: Record<string, Draw> = { laminas: gradeOf('laminas'), colmeia: gradeOf('colmeia'), barras: gradeOf('barras') };

const pala: Record<string, Draw> = {
  fume(b, k, z, f, c) {
    const F = k.front!;
    fin(b, f, c);
    b.surf((u, v) => { const x = (v * 2 - 1) * k.w!; return [x, k.at[1] - (k.crown ?? 0) * (x / F.hw) ** 2 - u * 0.09 * z - u * u * 0.02, F.z - F.bow * (Math.abs(x) / F.hw) ** 3 + u * 0.27 * z]; }, b.lo ? 2 : 5, b.lo ? 6 : 22, { two: 0.014, crease: 50 });
    b.both(() => dark(b).box(0.03, 0.05, 0.09, k.w! * 0.86, k.at[1] - 0.06, F.z - F.bow * 0.7 + 0.05, 0.008));
  },
  longa(b, k, z, f, c) {
    const F = k.front!;
    const P = (u: number, v: number): P3 => {
      const s = v * 2 - 1;
      const x = s * k.w!;
      const e = Math.abs(s) ** 5;
      return [x, k.at[1] + 0.02 - (k.crown ?? 0) * (x / F.hw) ** 2 - u * 0.17 * z - e * u * 0.07, F.z - F.bow * (Math.abs(x) / F.hw) ** 3 + Math.sin(u * 1.35) * 0.3 * z - e * u * 0.05];
    };
    fin(b, f, c);
    b.surf(P, b.lo ? 3 : 8, b.lo ? 7 : 30, { two: 0.018, crease: 50 });
    // filete na borda
    chrome(b);
    const m = b.lo ? 8 : 26;
    b.tube(Array.from({ length: m + 1 }, (_, i) => P(1, i / m)), 0.009, 7, 1);
    for (const s of [-0.62, -0.31, 0, 0.31, 0.62]) {
      const p = P(0.62, 0.5 + s / 2);
      b.at(p[0], p[1] + 0.012, p[2] + 0.02, () => marker(b, c, 0.075), 0.25);
    }
  },
};
/** luz de posição âmbar em gota */
export function marker(b: Mb, c: Ctx, w: number, color: number = K.amber): void {
  chrome(b).box(w * 1.12, 0.012, 0.07, 0, 0.004, -0.004, 0.004);
  b.light(color, 0.55);
  if (b.far) b.box(w, 0.035, 0.05, 0, 0.02, 0, 0);
  else b.loft([-1, -0.86, -0.4, 0.4, 0.86, 1].map((s) => { const g = Math.sqrt(1 - s * s * 0.9); return ([[-0.026, 0.008], [-0.022, 0.02], [-0.006, 0.04], [0.014, 0.036], [0.026, 0.018], [0.028, 0.008]] as P2[]).map(([zz, y]) => [s * w * 0.5, 0.008 + (y - 0.008) * g, zz * (0.5 + 0.5 * g)] as P3); }), 50);
  note(b, c, 'marca', 0, 0.025, 0.02, w * 0.4, color, [0, 0.15, 1]);
}

/* ------------------------------ teto: defletor, clima, luzes ------------------------------ */
const defletor: Record<string, Draw> = {
  baixo(b, k, z, f, c) {
    const L = k.len!;
    const H = 0.5 * z * (k.h ?? 1);
    fin(b, f, c);
    b.surf((u, v) => {
      const s = v * 2 - 1;
      const e = 1 - Math.abs(s) ** 6;
      return [s * k.w! * (1 - 0.06 * u), k.at[1] + H * Math.sin(Math.min(1, u * 1.02) * Math.PI * 0.5) ** 1.3 * Math.max(0, e) - (k.crown ?? 0) * s * s, k.at[2] - u * L];
    }, b.lo ? 6 : 16, b.lo ? 6 : 22, { two: 0.018, crease: 44, flip: true });
  },
  alto(b, k, z, f, c) {
    // casco inteiro com ombros, recorte lateral e friso
    const L = k.len!;
    const H = 0.94 * z * (k.h ?? 1);
    const at = (u: number, v: number, o = 0): P3 => {
      const s = v * 2 - 1;
      const e = (1 - Math.abs(s) ** 7) ** 0.75;
      const up = 1 - (1 - u) ** 2.1;
      const w = k.w! * mix(0.93, 1.06, up);
      return [s * w * (1 + o), k.at[1] - (k.crown ?? 0) * s * s * (1 - up) + (H * up + o) * e, k.at[2] + 0.12 - u * L + (1 - u) * -0.16 * s * s];
    };
    fin(b, f, c);
    b.surf((u, v) => at(u, v), b.lo ? 6 : 22, b.lo ? 8 : 34, { two: 0.02, crease: 50, flip: true });
    // testeira escura de vento
    b.use([0.18, 0, 0, 0], 0x101418);
    b.surf((u, v) => at(mix(0.2, 0.42, u), mix(0.2, 0.8, v), 0.004), b.lo ? 2 : 6, b.lo ? 4 : 16, { crease: 60, flip: true });
    b.fine(() => {
      chrome(b);
      b.tube(Array.from({ length: 25 }, (_, i) => at(0.985, i / 24, 0.004)), 0.011, 7, 1);
      b.decal('logoWideW', k.w! * 0.95, k.w! * 0.158, 0, at(0.31, 0.5)[1] + 0.012, at(0.31, 0.5)[2] + 0.012, 0, -0.72);
    });
  },
  asa(b, k, z, f, c) {
    // aerofólio solto sobre duas pernas
    const y = k.at[1] + 0.34 * z;
    const zc = k.at[2] - k.len! * 0.35;
    const sec = (x: number, q: number): P3[] => ([[0.0, 0.0], [0.03, 0.028], [0.12, 0.046], [0.28, 0.04], [0.42, 0.016], [0.46, 0.0], [0.3, 0.004], [0.12, -0.012], [0.03, -0.014]] as P2[]).map(([a, h]) => [x, y + h * q + a * 0.3 - 0.05, zc + 0.2 - a * q] as P3);
    fin(b, f, c);
    b.loft([-1, -0.97, -0.6, 0, 0.6, 0.97, 1].map((s) => sec(s * k.w!, Math.abs(s) > 0.98 ? 0.86 : 1)), 40);
    b.both(() => {
      fin(b, f, c).plate(rpoly([[zc + 0.27, y - 0.13, 0.04], [zc - 0.36, y - 0.05, 0.06], [zc - 0.36, y + 0.21, 0.06], [zc + 0.18, y + 0.03, 0.05]], 0.04, 4), 0.016, k.w!, 0, 0, 0.004);
      dark(b).plate(rpoly([[zc + 0.1, k.at[1] - 0.05], [zc - 0.2, k.at[1] - 0.05], [zc - 0.16, y + 0.0], [zc + 0.04, y - 0.06]], 0.03, 3), 0.02, k.w! * 0.45, 0, 0, 0.004);
    });
  },
};
const grelha = (b: Mb, w: number, h: number, n: number): void => {
  b.use(S.plastic, 0x07080a).box(w, h, 0.01, 0, 0, 0, 0);
  dark(b);
  for (let i = 0; i < (b.lo ? Math.ceil(n / 2) : n); i++) b.box(w, 0.007, 0.022, 0, -h / 2 + ((i + 0.5) * h) / (b.lo ? Math.ceil(n / 2) : n), 0.01, 0.001, 0.55);
};
const clima: Record<string, Draw> = {
  caixa(b, _k, z, f, c) {
    const w = 0.42 * z;
    const d = 0.34 * z;
    const h = 0.24 * z;
    dark(b).box(w * 2.04, 0.04, d * 2.04, 0, 0.0, 0, 0.012);
    fin(b, f, c);
    const o = (q: number) => rrect(0, 0, w * 2 * q, d * 2 * q, 0.14 * z * q, b.lo ? 2 : 6);
    b.loft([[0.015, 1], [h * 0.55, 0.985], [h * 0.8, 0.95], [h * 0.95, 0.88], [h, 0.78]].map(([y, q]) => o(q).map(([x, a]) => [x, y, a * (1 - 0.1 * (y / h)) - 0.03 * (y / h)] as P3)), 38);
    b.at(0, h * 0.42, d * 0.985, () => grelha(b, w * 1.3, h * 0.5, 7), -0.06);
    b.at(0, h * 0.42, -d * 1.0, () => grelha(b, w * 1.3, h * 0.5, 7), -0.05, Math.PI);
    b.at(0, h, -0.03, () => {
      const r = d * 0.5;
      b.use(S.plastic, 0x07080a).cyl(r, 0.008, 'y', 0, 0.002, 0, 26, 0);
      dark(b).lathe([[r * 1.08, 0], [r * 1.08, 0.014], [r, 0.02], [r * 0.96, 0.006]], 'y', 0, 0, 0, 28);
      b.fine(() => {
        b.use(S.plastic, 0x2a2d31);
        for (let i = 0; i < 7; i++) b.box(r * 0.86, 0.004, r * 0.3, Math.cos((i / 7) * 6.283) * r * 0.5, 0.008, -Math.sin((i / 7) * 6.283) * r * 0.5, 0, 0.35, (i / 7) * 6.283);
        dark(b);
        for (const q of [0.3, 0.55, 0.8]) b.lathe([[r * q, 0.018], [r * q + 0.004, 0.022], [r * q + 0.008, 0.018]], 'y', 0, 0, 0, 24);
        for (let i = 0; i < 4; i++) b.box(r * 1.9, 0.005, 0.007, 0, 0.018, 0, 0.001, 0, (i / 4) * Math.PI);
      });
    });
  },
  baixo(b, _k, z, f, c) {
    const w = 0.46 * z;
    const d = 0.42 * z;
    fin(b, f, c);
    const o = rrect(0, 0, w * 2, d * 2, 0.18 * z, b.lo ? 2 : 6);
    b.loft([[0, 1], [0.05, 1], [0.085, 0.96], [0.105, 0.88], [0.112, 0.74]].map(([y, q]) => o.map(([x, a]) => [x * q, y * z + (a / d) * -0.015, a * q] as P3)), 38);
    b.both(() => b.at(w * 0.44, 0.113 * z, -0.02, () => {
      const r = 0.12 * z;
      b.use(S.plastic, 0x050607).cyl(r, 0.006, 'y', 0, 0, 0, 22, 0);
      dark(b);
      for (let i = 1; i < 5; i++) b.lathe([[(r * i) / 5, 0], [(r * i) / 5 + 0.005, 0.008], [(r * i) / 5 + 0.01, 0]], 'y', 0, 0, 0, 20);
      b.fine(() => { for (let i = 0; i < 3; i++) b.box(r * 2, 0.008, 0.008, 0, 0.004, 0, 0.002, 0, (i / 3) * Math.PI); });
    }));
    chrome(b).box(w * 0.9, 0.012, 0.01, 0, 0.06 * z, d * 0.985, 0.003);
  },
};
const luzteto: Record<string, Draw> = {
  ambar(b, k, z, _f, c) {
    for (const s of [-0.8, -0.4, 0, 0.4, 0.8]) b.at(s * k.w!, k.at[1] - (k.crown ?? 0) * s * s, k.at[2] - (k.front?.bow ?? 0) * Math.abs(s) ** 3 * 0.5, () => marker(b, c, 0.13 * z), 0.12);
  },
  barra(b, k, z, f, c) {
    const w = k.w! * 0.8 * z;
    b.at(0, k.at[1] + 0.1, k.at[2] + 0.02, () => {
      const n = b.far ? 1 : 4;
      for (let i = 0; i < n; i++) b.at(((i + 0.5) / n - 0.5) * 2 * w, 0, 0, () => ledPod(b, c, (2 * w) / n - 0.006, 0.085, 6, 1, f, 'teto'));
      b.both(() => dark(b).box(0.03, 0.1, 0.06, w * 0.9, -0.07, -0.02, 0.006));
    });
  },
  farois(b, k, z, f, c) {
    const w = k.w! * 0.92;
    const y = (x: number) => k.at[1] - (k.crown ?? 0) * (x / k.w!) ** 2;
    const zz = (x: number) => k.at[2] - (k.front?.bow ?? 0) * Math.abs(x / k.w!) ** 3 * 0.5;
    fin(b, f, c);
    const m = b.lo ? 6 : 14;
    const line = (h: number) => b.tube([[w + 0.03, y(w) - 0.02, zz(w) - 0.04], ...Array.from({ length: m + 1 }, (_, i) => { const x = mix(w, -w, i / m); return [x, y(x) + h, zz(x)] as P3; }), [-w - 0.03, y(w) - 0.02, zz(w) - 0.04]], 0.019, 10, 2);
    line(0.09);
    for (const x of [-0.5, 0, 0.5]) b.bar([x * w, y(x * w) - 0.02, zz(x * w) - 0.03], [x * w, y(x * w) + 0.09, zz(x * w)], 0.014, 8);
    const r = 0.092 * z;
    for (const s of [-0.84, -0.5, -0.17, 0.17, 0.5, 0.84]) {
      const x = s * w;
      b.at(x, y(x) + 0.115 + r, zz(x) + 0.01, () => roundLamp(b, c, r, f, { kind: 'teto', grid: Math.abs(s) < 0.6 }));
      dark(b).cyl(0.012, 0.05, 'y', x, y(x) + 0.12, zz(x), 8, 0.003);
    }
  },
};

/* ------------------------------ lados: escape, tanque, saia, retrovisor ------------------------------ */
/** furos ovais da proteção de calor, na cara que se vê (lado de fora) */
const holes = (b: Mb, r: number, y0: number, y1: number): void => {
  b.fine(() => {
    b.use(S.plastic, 0x0a0b0c);
    const n = Math.round((y1 - y0) / 0.1);
    for (let i = 0; i < n; i++)
      for (let j = -2; j <= 2; j++) {
        const y = mix(y0, y1, (i + 0.5 + (j % 2 ? 0.25 : -0.25)) / n);
        b.at(0, y, 0, () => b.box(0.028, 0.055, 0.004, 0, 0, r + 0.0005, 0.0015), 0, Math.PI / 2 + j * 0.42);
      }
  });
};
const escape: Record<string, Draw> = {
  curvo(b, k, z, f, c) {
    const H = k.h! * z;
    const r = 0.1;
    b.use(S.iron, 0x33363a).cyl(0.06, 0.5, 'y', 0, -0.22, 0, 14, 0).tube([[0, -0.4, 0], [-0.05, -0.55, 0.02], [-0.3, -0.62, 0.06]], 0.06, 12, 5);
    fin(b, f, c).lathe([[0.06, 0], [r * 0.96, 0.012], [r, 0.04], [r, H * 0.62 - 0.04], [r * 0.96, H * 0.62 - 0.012], [0.06, H * 0.62]], 'y', 0, 0, 0, 26);
    holes(b, r, 0.1, H * 0.62 - 0.1);
    fin(b, f, c).tube([[0, H * 0.6, 0], [0, H * 0.84, 0], [0, H * 0.95, -0.02], [0, H * 1.03, -0.09], [0, H * 1.06, -0.17]], 0.056, 18, 6, false);
    b.use(S.plastic, 0x050506).cyl(0.052, 0.01, 'z', 0, H * 1.053, -0.15, 16, 0);
    // braçadeiras presas na cabine
    chrome(b);
    for (const y of [0.16, H * 0.55]) b.lathe([[r + 0.001, -0.014], [r + 0.01, -0.014], [r + 0.01, 0.014], [r + 0.001, 0.014]], 'y', 0, y, 0, 26).box(0.1, 0.024, 0.02, -r - 0.045, y, 0.02, 0.004);
  },
  canhao(b, k, z, f, c) {
    // um tubo só, grosso, ponta cortada em bisel
    const H = k.h! * z * 1.05;
    const r = 0.088 * (0.6 + 0.4 * z);
    b.use(S.iron, 0x33363a).cyl(r * 0.8, 0.4, 'y', 0, -0.18, 0, 16, 0).tube([[0, -0.34, 0], [-0.06, -0.52, 0.02], [-0.3, -0.6, 0.06]], r * 0.72, 12, 5);
    const n = b.lo ? 10 : 28;
    fin(b, f, c);
    b.surf((u, v) => { const a = v * Math.PI * 2; const q = u < 0.5 ? r : r * 1.14; const y = u === 0 ? 0 : u < 0.3 ? H * 0.72 : u < 0.6 ? H * 0.75 : H + Math.sin(a) * r * 1.5; return [Math.cos(a) * q, y, Math.sin(a) * q]; }, 3, n, { two: 0.007, crease: 30 });
    b.use(S.plastic, 0x060607).cyl(r * 0.99, 0.01, 'y', 0, H * 0.86, 0, 20, 0);
    chrome(b);
    for (const y of [0.05, 0.3 * H, 0.6 * H]) b.lathe([[r + 0.001, -0.02], [r + 0.012, -0.012], [r + 0.012, 0.012], [r + 0.001, 0.02]], 'y', 0, y, 0, 26);
    for (const y of [0.3 * H, 0.6 * H]) b.box(0.1, 0.024, 0.024, -r - 0.045, y, 0.02, 0.004);
  },
  lateral(b, k, z, f, c) {
    // deitado sob a cabine, saindo atrás da roda (k.len = altura do chão)
    const y = (k.len ?? 0.5) - k.at[1];
    const r = 0.055 * z;
    b.use(S.iron, 0x3a3d41).cyl(0.13, 0.62, 'z', -0.3, y + 0.12, -0.1, 20, 0.05);
    fin(b, f, c).tube([[-0.3, y + 0.12, -0.4], [-0.24, y + 0.08, -0.62], [-0.06, y, -0.72], [0.12, y - 0.01, -0.74]], r, 18, 6, false).lathe([[r, 0], [r * 1.35, 0.03], [r * 1.38, 0.1], [r * 1.25, 0.1], [r * 1.2, 0.03]], 'x', 0.09, y - 0.01, -0.74, 24);
    b.use(S.plastic, 0x050506).cyl(r * 1.1, 0.01, 'x', 0.14, y - 0.01, -0.74, 18, 0);
  },
};
/** degrau xadrez */
function tread(b: Mb, x: number, y: number, z: number, w: number, d: number): void {
  b.use([0.38, 0.85, 0.05, 0.1], 0xaeb2b6).box(w, 0.022, d, x, y, z, 0.005);
  b.fine(() => {
    const nx = Math.max(2, Math.round(w / 0.07));
    const nz = Math.max(2, Math.round(d / 0.07));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) b.box(0.042, 0.005, 0.01, x - w / 2 + ((i + 0.5) * w) / nx, y + 0.013, z - d / 2 + ((j + 0.5) * d) / nz, 0, 0, (i + j) % 2 ? 0.78 : -0.78);
  });
}
const strap = (b: Mb, zs: number[], fn: (z: number) => void): void => {
  b.use(S.iron, 0x202327);
  for (const z of zs) fn(z);
};
const tanque: Record<string, Draw> = {
  aluminio(b, k, z, f, c) {
    const L = k.len! * z;
    const w = k.w! * 2;
    const h = k.h!;
    const n = b.lo ? 2 : 7;
    const o = rrect(0, 0, w, h, Math.min(w, h) * 0.32, n);
    const s = rrect(0, 0, w + 0.03, h + 0.03, Math.min(w, h) * 0.33, n);
    fin(b, f, c).loft([[0, 0.9], [0.02, 0.985], [0.05, 1], [L - 0.05, 1], [L - 0.02, 0.985], [L, 0.9]].map(([q, e]) => o.map(([x, y]) => [x * e, y * e, q - L / 2] as P3)), 44);
    b.fine(() => {
      // tampos soldados
      b.use([0.2, 0.95, 0, 0], 0xe2e5e8);
      for (const q of [-L / 2 + 0.05, L / 2 - 0.05]) b.loft([q - 0.006, q + 0.006].map((zz) => rrect(0, 0, w + 0.006, h + 0.006, Math.min(w, h) * 0.325, 7).map(([x, y]) => [x, y, zz] as P3)), 44, false);
    });
    strap(b, [-L * 0.32, L * 0.32], (q) => { b.loft([q - 0.032, q + 0.032].map((zz) => s.map(([x, y]) => [x, y, zz] as P3)), 44); b.box(0.12, h * 0.9, 0.07, -w / 2 - 0.05, 0, q, 0.01); });
    chrome(b).cyl(0.066, 0.05, 'y', w * 0.1, h / 2 + 0.02, L * 0.38, 22, 0.012);
    b.fine(() => chrome(b).box(0.09, 0.014, 0.018, w * 0.1, h / 2 + 0.05, L * 0.38, 0.004));
    tread(b, w * 0.08, h / 2 + 0.022, 0, w * 0.62, L * 0.5);
  },
  cilindro(b, k, z, f, c) {
    const L = k.len! * z;
    const r = Math.min(k.h!, k.w! * 2) / 2;
    fin(b, f, c).lathe([[0, -L / 2 - 0.045], [r * 0.5, -L / 2 - 0.035], [r * 0.9, -L / 2 - 0.01], [r, -L / 2 + 0.03], [r, L / 2 - 0.03], [r * 0.9, L / 2 + 0.01], [r * 0.5, L / 2 + 0.035], [0, L / 2 + 0.045]], 'z', 0, 0, 0, 40);
    b.use(S.iron, 0x202327);
    for (const q of [-0.3, 0.3]) b.lathe([[r + 0.001, -0.03], [r + 0.013, -0.03], [r + 0.013, 0.03], [r + 0.001, 0.03]], 'z', 0, 0, q * L, 40).box(0.14, 0.07, 0.08, -r * 0.8, r * 0.75, q * L, 0.01);
    b.fine(() => { chrome(b); for (const q of [-0.3, 0.3]) b.box(0.03, 0.05, 0.05, r + 0.014, 0.05, q * L, 0.008).cyl(0.008, 0.12, 'y', r + 0.022, 0.05, q * L, 8, 0.002); });
    chrome(b).at(r * 0.35, r * 0.9, L * 0.4, () => b.cyl(0.062, 0.07, 'y', 0, 0.02, 0, 22, 0.014), 0, 0, -0.36);
    // estribo de dois degraus sobre o tanque
    for (const [x, y, w] of [[r * 0.55, r * 0.93, 0.2], [r * 1.05, -r * 0.1, 0.16]] as P3[]) {
      tread(b, x, y, 0, w, L * 0.42);
      b.use(S.iron, 0x202327).box(w, 0.03, 0.02, x, y - 0.02, -L * 0.16, 0.004).box(w, 0.03, 0.02, x, y - 0.02, L * 0.16, 0.004);
    }
  },
  caixa(b, k, z, f, c) {
    const L = k.len! * z;
    const w = k.w! * 2;
    const h = k.h!;
    const t = L * 0.56;
    const o = rrect(0, 0, w, h, 0.05, b.lo ? 1 : 5);
    b.at(0, 0, L / 2 - t / 2, () => {
      fin(b, f, c).loft([-t / 2, t / 2].map((q) => o.map(([x, y]) => [x, y, q] as P3)), 40);
      strap(b, [-t * 0.3, t * 0.3], (q) => { b.box(0.012, h + 0.02, 0.05, w / 2 + 0.004, 0, q, 0.003).box(w, 0.012, 0.05, 0, h / 2 + 0.004, q, 0.003); });
      chrome(b).cyl(0.066, 0.05, 'y', w * 0.1, h / 2 + 0.02, t * 0.1, 22, 0.012);
    });
    // caixa de ferramentas de alumínio xadrez
    const d = L - t - 0.05;
    b.at(0, 0, -L / 2 + d / 2, () => {
      b.use([0.34, 0.88, 0.05, 0.08], 0xbcc0c4).box(w, h, d, 0, 0, 0, 0.02);
      b.fine(() => {
        b.use(S.rubber, 0x101214).box(0.004, h * 0.86, d * 0.9, w / 2 + 0.001, 0, 0, 0);
        b.use([0.34, 0.88, 0.05, 0.08], 0xc6cace).box(0.012, h * 0.83, d * 0.87, w / 2 + 0.003, 0, 0, 0.008);
        const ny = Math.round(h / 0.07);
        const nz = Math.round(d / 0.07);
        for (let i = 0; i < nz; i++) for (let j = 0; j < ny; j++) b.box(0.004, 0.009, 0.036, w / 2 + 0.01, -h * 0.4 + ((j + 0.5) * h * 0.8) / ny, -d * 0.42 + ((i + 0.5) * d * 0.84) / nz, 0, (i + j) % 2 ? 0.78 : -0.78);
        chrome(b).box(0.016, 0.05, 0.12, w / 2 + 0.012, h * 0.05, 0, 0.006);
      });
    });
    tread(b, 0, h / 2 + 0.018, 0, w * 0.7, L * 0.42);
  },
};
/** painel lateral entre as rodas: k.at = canto de baixo na frente, len para trás, h de altura, w = meia largura */
const saiaDe = (luz: boolean): Draw => (b, k, _z, f, c) => {
  const L = k.len!;
  const h = k.h!;
  const [, y0, z1] = k.at;
  const x = (y: number, q: number) => k.w! - 0.05 * clamp((y0 + h * 0.3 - y) / (h * 0.3), 0, 1) ** 2 - 0.035 * clamp((q - 0.9) / 0.1, 0, 1) ** 2;
  b.both(() => {
    fin(b, f, c);
    const m = b.lo ? 5 : 12;
    b.surf((u, v) => { const y = mix(y0, y0 + h, u); return [x(y, v), y, z1 - v * L]; }, m, b.lo ? 6 : 24, { two: 0.018, crease: 45, flip: true });
    b.fine(() => {
      // emendas dos painéis, trincos e entrada de ar
      b.use(S.rubber, 0x0c0d0e);
      for (const q of [0.36, 0.7]) b.box(0.004, h * 0.9, 0.008, k.w! + 0.0006, y0 + h * 0.53, z1 - q * L, 0);
      b.box(0.004, 0.008, L * 0.96, k.w! + 0.0006, y0 + h * 0.86, z1 - L * 0.5, 0);
      dark(b);
      for (const q of [0.05, 0.31, 0.41, 0.65, 0.75]) b.box(0.012, 0.03, 0.055, k.w! + 0.003, y0 + h * 0.76, z1 - q * L, 0.004);
      chrome(b).box(0.012, 0.018, L * 0.97, k.w! + 0.004, y0 + h * 0.94, z1 - L * 0.5, 0.005);
      // tampa do bocal
      b.at(k.w! + 0.002, y0 + h * 0.62, z1 - L * 0.53, () => { b.use(S.rubber, 0x0c0d0e).cyl(0.092, 0.003, 'x', 0, 0, 0, 26, 0); fin(b, f, c).cyl(0.085, 0.008, 'x', 0.002, 0, 0, 26, 0.002); });
    });
    b.use(S.rubber, 0x141517).box(0.02, 0.1, L * 0.96, k.w! - 0.055, y0 - 0.035, z1 - L * 0.5, 0.006);
    if (luz) {
      const n = Math.max(3, Math.round(L / 0.42));
      for (let i = 0; i < n; i++) b.at(k.w! + 0.004, y0 + h * 0.36, z1 - ((i + 0.5) / n) * L, () => { b.at(0, 0, 0, () => marker(b, c, 0.1), Math.PI / 2); }, 0, Math.PI / 2);
      b.light(K.amber, 0.7).box(0.01, 0.012, L * 0.95, k.w! - 0.03, y0 + 0.055, z1 - L * 0.5, 0.002);
      if (c.lamps) for (let i = 0; i < 4; i++) note(b, c, 'marca', k.w! - 0.02, y0 + 0.05, z1 - ((i + 0.5) / 4) * L, 0.05, K.amber, [1, -0.2, 0]);
    } else b.at(k.w! + 0.003, y0 + h * 0.36, z1 - L * 0.5, () => b.at(0, 0, 0, () => marker(b, c, 0.1), Math.PI / 2), 0, Math.PI / 2);
  });
};
const saia: Record<string, Draw> = {
  lisa: saiaDe(false),
  luzes: saiaDe(true),
  tubo(b, k, _z, f, c) {
    const L = k.len!;
    const [, y0, z1] = k.at;
    const x = k.w! + 0.01;
    b.both(() => {
      fin(b, f, c).tube([[x - 0.35, y0 + 0.14, z1 - 0.06], [x - 0.06, y0 + 0.02, z1 - 0.08], [x, y0, z1 - 0.2], [x, y0, z1 - L + 0.2], [x - 0.06, y0 + 0.02, z1 - L + 0.08], [x - 0.35, y0 + 0.14, z1 - L + 0.06]], 0.046, 18, 6);
      for (const q of [0.3, 0.7]) {
        b.use(S.rubber, 0x131416).box(0.075, 0.012, 0.42, x, y0 + 0.044, z1 - q * L, 0.005);
        b.fine(() => { for (let i = 0; i < 9; i++) b.box(0.06, 0.006, 0.014, x, y0 + 0.052, z1 - q * L - 0.18 + i * 0.045, 0.002); });
        b.use(S.iron, 0x202327).bar([x, y0, z1 - q * L], [x - 0.4, y0 + 0.2, z1 - q * L], 0.02, 8);
      }
    });
  },
};
/** face espelhada virada para trás, um dedo dentro da carcaça */
const face = (b: Mb, w: number, h: number, x: number, y: number, z: number): void => {
  b.use([0.04, 1, 0, 0], 0xc4d8e6).box(w, h, 0.006, x, y, z, 0.002);
};
const retrovisor: Record<string, Draw> = {
  duplo(b, k, z, f, c) {
    const h = 0.6 * z * (k.h ?? 1);
    const w = 0.26 * z * (k.h ?? 1);
    const hs = h * 0.34;
    const X = 0.24;
    const y = 0;
    dark(b).tube([[-0.02, y + h * 0.5, -0.26], [X * 0.75, y + h * 0.54, -0.07], [X, y + h * 0.46, -0.03]], 0.022, 9, 5).tube([[0, y - h * 0.95, -0.22], [X * 0.75, y - h * 0.9, -0.07], [X, y - h * 0.82, -0.03]], 0.018, 9, 5);
    const shell = (cy: number, q: number) => {
      const o = rrect(0, 0, w, q, 0.05, b.lo ? 2 : 6);
      fin(b, f, c).loft([[-0.055, 0.97], [-0.04, 1], [0.0, 1], [0.045, 0.9], [0.07, 0.7]].map(([d, e]) => o.map(([a, g]) => [X + 0.01 + a * e, cy + g * e, d] as P3)), 45);
      dark(b).box(w * 0.92, q * 0.95, 0.004, X + 0.01, cy, -0.0565, 0.002);
      face(b, w * 0.85, q * 0.9, X + 0.01, cy, -0.06);
    };
    shell(y, h);
    shell(y - h * 0.5 - hs * 0.55, hs);
    b.light(K.amber, 0.6).box(0.012, h * 0.3, 0.05, X + 0.01 + w * 0.5, y, 0.0, 0.004);
    note(b, c, 'marca', X + w * 0.5 + 0.02, y, 0, 0.05, K.amber, [0.6, 0, 0.8]);
  },
  bracos(b, k, z, f, c) {
    // tradicional: moldura de tubo alta, espelho reto e convexo redondo embaixo
    const h = 0.5 * z * (k.h ?? 1);
    const X = 0.29;
    fin(b, f, c).tube([[0, h * 0.72, -0.2], [X * 0.8, h * 0.78, -0.03], [X, h * 0.72, 0], [X, -h * 1.0, 0], [X * 0.8, -h * 1.06, -0.03], [0, -h * 1.0, -0.16]], 0.0135, 9, 5).tube([[0, h * 0.3, -0.32], [X * 0.6, h * 0.72, -0.09]], 0.009, 7, 2);
    fin(b, f, c).box(0.19 * z, h, 0.036, X, h * 0.12, -0.022, 0.014);
    face(b, 0.17 * z, h * 0.94, X, h * 0.12, -0.0415);
    fin(b, f, c).lathe([[0, 0.02], [0.06 * z, 0.012], [0.088 * z, -0.02], [0.09 * z, -0.036], [0.084 * z, -0.04]].reverse() as P2[], 'z', X, -h * 0.68, 0, 24);
    b.use([0.04, 1, 0, 0], 0xc4d8e6).lathe([[0, -0.052], [0.05 * z, -0.047], [0.085 * z, -0.037]], 'z', X, -h * 0.68, 0, 24);
    b.at(X, h * 0.86, 0.0, () => marker(b, c, 0.06));
  },
  camera(b, _k, z, f, c) {
    fin(b, f, c);
    const L = 0.34 * z;
    b.loft([[0, 1], [0.3, 0.8], [0.7, 0.72], [0.92, 0.78], [1, 0.6]].map(([t, e]) => ([[-0.12, 0], [-0.08, 0.028], [0.02, 0.036], [0.08, 0.018], [0.09, 0], [0.04, -0.022], [-0.08, -0.024]] as P2[]).map(([a, y]) => [t * L, 0.12 + t * 0.05 + y * e, -0.1 + a * e + t * 0.06] as P3)), 40);
    dark(b).cyl(0.026, 0.05, 'z', L * 0.86, 0.15, -0.12, 16, 0.008);
    b.use([0.05, 0.6, 0, 0], 0x1a2a4a).ball(0.018, L * 0.86, 0.15, -0.146, 12, 1, 1, 0.5);
    b.light(K.amber, 0.6).box(0.02, 0.012, 0.05, L * 0.97, 0.17, -0.01, 0.004);
  },
};

/* ------------------------------ para-lamas traseiros ------------------------------ */
const flap = (b: Mb, c: Ctx, z: number, r: number, x: number): void => {
  b.use(S.rubber, 0x17181a).box(0.52, r * 0.98, 0.016, x, r * 0.86, z, 0.005, 0.04);
  chrome(b).box(0.52, 0.05, 0.012, x, r * 0.42, z - 0.028, 0.004, 0.04);
  b.decal('gearW', 0.22, 0.22, x, r * 0.92, z - 0.012, Math.PI, 0.04);
  spot(b, c, 'barro', 0.5, r * 0.96, x, r * 0.86, z - 0.0135, Math.PI, 0.04);
};
const PERFIL: P2[] = [[-0.27, 0], [0, 0.006], [0.24, 0], [0.285, -0.014], [0.295, -0.05]];
const paralama: Record<string, Draw> = {
  arco(b, k, _z, f, c) {
    const r = k.r!;
    const R = r * 1.2;
    const a = Math.max(...k.axles!);
    const e = Math.min(...k.axles!);
    b.both(() => {
      fin(b, f, c);
      const h = r * 2 + 0.1;
      wing(b, [[a + R + 0.1, r * 1.12], [a + R + 0.03, r * 1.62], [a + R * 0.68, h - 0.05], [a, h + 0.005], ...(a - e > 0.1 ? [[(a + e) / 2, h + 0.01] as P2, [e, h + 0.005] as P2] : []), [e - R * 0.68, h - 0.05], [e - R - 0.03, r * 1.62], [e - R - 0.1, r * 1.12]], PERFIL.map(([x, d]) => [k.at[0] + x * k.w!, d]), { sub: 4, two: 0.012 });
      b.use(S.paintMatte, 0x1d1f22);
      for (const q of k.axles!) b.box(0.32, 0.04, 0.05, k.at[0] - 0.36, h - 0.06, q, 0.008);
      flap(b, c, e - R - 0.14, r, k.at[0]);
    });
  },
  gomo(b, k, _z, f, c) {
    // um arco redondo por roda, com aba e apoio
    const r = k.r!;
    const n = k.axles!.length;
    b.both(() => {
      k.axles!.forEach((q, j) => {
        const R = n > 1 ? r * 1.13 : r * 1.17;
        fin(b, f, c);
        wing(b, Array.from({ length: 11 }, (_, i) => { const t = mix(0.12, Math.PI - 0.12, i / 10); return [q + Math.cos(t) * R, r + Math.sin(t) * R] as P2; }), PERFIL.map(([x, d]) => [k.at[0] + x * k.w!, d]), { sub: 2, two: 0.01 });
        b.use(S.iron, 0x2a2d31).bar([k.at[0] - 0.5, r + R * 0.7, q], [k.at[0] - 0.1, r + R - 0.01, q], 0.02, 8);
        if (j === n - 1 || n === 1) flap(b, c, Math.min(...k.axles!) - r * 1.2 - 0.1, r, k.at[0]);
      });
    });
  },
  quarto(b, k, _z, f, c) {
    const r = k.r!;
    const R = r * 1.18;
    const a = Math.max(...k.axles!);
    b.both(() => {
      fin(b, f, c);
      wing(b, Array.from({ length: 8 }, (_, i) => { const t = mix(0.05, 1.45, i / 7); return [a + Math.cos(t) * R, r + Math.sin(t) * R] as P2; }), PERFIL.map(([x, d]) => [k.at[0] + x * k.w!, d]), { sub: 3, two: 0.012 });
      chrome(b).tube([[k.at[0] - 0.5, r * 1.6, a + R * 0.7], [k.at[0], r * 1.62, a + R * 0.72], [k.at[0] + 0.1, r * 1.62, a + R * 0.76]], 0.018, 8, 3);
      flap(b, c, Math.min(...k.axles!) - r * 1.2 - 0.12, r, k.at[0]);
    });
  },
};

export const DRAW: Partial<Record<Slot, Record<string, Draw>>> = { antena, buzina, milha, parachoque, defletor, escape, tanque, saia, retrovisor, clima, pala, grade, luzteto, paralama, guarda, carroceria: BEDS };
/** peças que já desenham no referencial do caminhão (acompanham a curva da frente ou os eixos) */
export const WORLD: ReadonlySet<Slot> = new Set<Slot>(['milha', 'parachoque', 'pala', 'grade', 'defletor', 'luzteto', 'saia', 'paralama', 'guarda']);
