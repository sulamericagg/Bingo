/* ============================================================
 *  CONSTRUÇÕES POR PEÇAS: paredes (tábua, reboco, zinco), telhados (barro, zinco) com beiral e
 *  caibros, porta e janela com moldura e profundidade, calha, varanda, escada, estrutura de aço.
 *  Cada peça desenha num Mb no próprio referencial: parede no plano z = 0 virada para +z, centro em
 *  x = 0, pé em y = 0. Quem monta posiciona com turn(...)/b.at(...). Metros.
 * ============================================================ */
import { S, type Surf } from './mats';
import type { Mb, P2, P3 } from './mb';
import { K } from './parts';

/** vão na parede: x0, y0, x1, y1 */
export type Hole = [number, number, number, number];

export const rnd = (i: number): number => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** cor um pouco mais clara/escura */
export const tone = (c: number, k: number): number => {
  const f = (s: number) => Math.max(0, Math.min(255, Math.round(((c >> s) & 255) * k)));
  return (f(16) << 16) | (f(8) << 8) | f(0);
};
/** monta uma peça girada em volta de y (frente = 0, esquerda = π/2, trás = π) */
export const turn = (b: Mb, x: number, y: number, z: number, ry: number, fn: () => void): void => void b.at(x, y, z, fn, 0, ry, 0);

/* ------------------------------ paredes ------------------------------ */
export interface WallOpts {
  w: number;
  h: number;
  color: number;
  holes?: Hole[];
  /** altura a mais no meio (empena) */
  gable?: number;
  surf?: Surf;
  seed?: number;
}
/** contorno da parede: porta (vão que toca o chão) vira recorte do contorno; janela fica como furo */
export function wallShape(w: number, h: number, gable = 0, holes: Hole[] = []): { out: P2[]; holes: P2[][] } {
  const p: P2[] = [[-w / 2, 0]];
  for (const [x0, , x1, y1] of holes.filter((q) => q[1] < 0.02).sort((a, b) => a[0] - b[0])) p.push([x0, 0], [x0, y1], [x1, y1], [x1, 0]);
  p.push([w / 2, 0], [w / 2, h]);
  if (gable) p.push([0, h + gable]);
  p.push([-w / 2, h]);
  return { out: p, holes: holes.filter((q) => q[1] >= 0.02).map(([x0, y0, x1, y1]): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) };
}
/** pedaços de uma faixa horizontal que sobram fora dos vãos */
const spans = (a: number, d: number, y0: number, y1: number, holes: Hole[] = []): [number, number][] => {
  let run: [number, number][] = [[a, d]];
  for (const [hx0, hy0, hx1, hy1] of holes)
    if (hy1 > y0 + 0.02 && hy0 < y1 - 0.02)
      run = run.flatMap(([p, q]): [number, number][] => (hx1 <= p || hx0 >= q ? [[p, q]] : ([[p, hx0], [hx1, q]] as [number, number][]).filter(([s, t]) => t - s > 0.03)));
  return run;
};

/** tábuas deitadas; cada uma com tom e assentamento próprios (no Mínimo, tábuas largas) */
export function boardWall(b: Mb, o: WallOpts): void {
  if (b.far) {
    const q = wallShape(o.w, o.h, o.gable, o.holes);
    b.use(o.surf ?? S.wood, o.color).face(q.out, 0.05, 0, 0, -0.025, 0, q.holes);
    return;
  }
  const c = b.lo ? 0.34 : 0.185;
  const top = o.h + (o.gable ?? 0);
  let n = (o.seed ?? 1) * 100;
  for (let y = 0; y < top - 0.03; y += c) {
    const hy = Math.min(c, top - y);
    const wide = (q: number) => (q <= o.h ? o.w / 2 : (o.w / 2) * Math.max(0, 1 - (q - o.h) / (o.gable || 1)));
    if (y + hy > o.h + 0.01) {
      // empena: a tábua acompanha o caimento do telhado
      const [w0, w1] = [wide(y), wide(y + hy)];
      if (w0 < 0.06) continue;
      n++;
      b.use(o.surf ?? [0.8, 0, 0.12 + 0.16 * rnd(n + 3), 0], tone(o.color, 0.88 + 0.2 * rnd(n)));
      const pts: P2[] = [[-w0, y - 0.01], [w0, y - 0.01]];
      if (y < o.h) pts.push([w0, o.h]);
      pts.push([w1, y + hy]);
      if (w1 > 0.02) pts.push([-w1, y + hy]);
      if (y < o.h) pts.push([-w0, o.h]);
      b.face(pts, 0.032, 0, 0, -0.02 + 0.006 * rnd(n + 1), 0);
      continue;
    }
    const half = o.w / 2;
    for (const [a, d] of spans(-half, half, y, y + hy, o.holes)) {
      const cut = !b.lo && d - a > 2.6 ? a + (d - a) * (0.3 + 0.4 * rnd(n + 7)) : d;
      for (const [p, q] of cut < d ? [[a, cut], [cut, d]] : [[a, d]]) {
        n++;
        b.use(o.surf ?? [0.8, 0, 0.12 + 0.16 * rnd(n + 3), 0], tone(o.color, 0.88 + 0.2 * rnd(n)));
        b.box(q - p - 0.004, hy + 0.02, 0.032, (p + q) / 2, y + hy / 2, -0.022 + 0.006 * rnd(n + 1), b.lo ? 0 : 0.005, -0.07);
      }
    }
  }
}
/** reboco liso com barrado pintado embaixo */
export function plasterWall(b: Mb, o: WallOpts & { band?: number; bandH?: number }): void {
  const th = 0.09;
  const q = wallShape(o.w, o.h, o.gable, o.holes);
  b.use([0.93, 0, 0.05, 0.1], o.color).face(q.out, th, 0, 0, -th / 2, b.lo ? 0 : 0.006, q.holes);
  if (o.band === undefined) return;
  const h = o.bandH ?? 0.75;
  b.use([0.86, 0, 0.12, 0.14], o.band);
  for (const [a, d] of spans(-o.w / 2 - 0.006, o.w / 2 + 0.006, 0, h, o.holes)) b.box(d - a, h, 0.022, (a + d) / 2, h / 2, 0.002, b.lo ? 0 : 0.004);
}
/** chapa de zinco trapezoidal em pé */
export function sheetWall(b: Mb, o: WallOpts): void {
  const n = Math.max(1, Math.round(o.w / (b.lo ? 0.3 : 0.19)));
  b.use(o.surf ?? [0.46, 0.5, 0.2, 0.12], o.color);
  if (b.far) {
    const q = wallShape(o.w, o.h, o.gable, o.holes);
    b.face(q.out, 0.04, 0, 0, -0.02, 0, q.holes);
    return;
  }
  const y1 = (x: number) => o.h + (o.gable ?? 0) * (1 - Math.abs(x) / (o.w / 2));
  const prof = b.lo ? [0, 0.5] : [0, 0.3, 0.42, 0.72, 0.84];
  const dep = b.lo ? [0, 0.028] : [0, 0, 0.028, 0.028, 0];
  const m = prof.length;
  // faixas verticais entre os vãos: cada trecho é uma chapa própria
  const cuts = [...new Set([-o.w / 2, o.w / 2, ...(o.holes ?? []).flatMap((q) => [q[0], q[2]])])].sort((p, q) => p - q);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [a, d] = [cuts[i], cuts[i + 1]];
    if (d - a < 0.02) continue;
    const mid = (a + d) / 2;
    const hs = (o.holes ?? []).filter((q) => q[0] < mid && q[2] > mid).sort((p, q) => p[1] - q[1]);
    const seg: [number, number | null][] = [];
    let y = 0;
    for (const q of hs) {
      if (q[1] - y > 0.03) seg.push([y, q[1]]);
      y = q[3];
    }
    seg.push([y, null]);
    const k = Math.max(1, Math.round(((d - a) / o.w) * n));
    for (const [s, t] of seg)
      b.surf((u, v) => {
        const q = Math.round(u * k * m);
        const x = a + ((Math.floor(q / m) + prof[q % m]) / k) * (d - a);
        return [x, s + v * ((t ?? y1(x)) - s), dep[q % m]];
      }, k * m, 1, { crease: 25, two: 0.004 });
  }
}

/* ------------------------------ telhados ------------------------------ */
export type RoofKind = 'tile' | 'zinc';
/** uma água: começa na cumeeira (origem) e desce para +z por `len`; gire em x pelo caimento */
export function roofSlope(b: Mb, w: number, len: number, kind: RoofKind, color: number, seed = 1, alt?: number): void {
  if (b.far) {
    b.use(kind === 'tile' ? [0.85, 0, 0, 0] : [0.45, 0.4, 0, 0], color).box(w, 0.07, len, 0, 0.03, len / 2, 0);
    return;
  }
  if (kind === 'tile') {
    const n = Math.round(w / (b.lo ? 0.42 : 0.235));
    const rows = Math.max(1, Math.round(len / (b.lo ? 0.8 : 0.4)));
    const m = b.lo ? 2 : 6;
    const wv = (i: number) => {
      if (b.lo) return i % 2 ? 0.06 : 0;
      const c = Math.cos((i / m) * Math.PI * 2);
      return 0.034 + 0.034 * Math.sign(c) * Math.abs(c) ** 0.7;
    };
    for (let j = 0; j < rows; j++) {
      const z0 = (j / rows) * len;
      const z1 = ((j + 1) / rows) * len;
      b.use([0.88, 0, 0.1 + 0.1 * rnd(seed + j), 0], tone(color, 0.86 + 0.24 * rnd(seed * 7 + j)));
      const jit = (i: number) => (b.lo ? 0 : 0.012 * (rnd(seed * 31 + j * 57 + Math.floor(i / m)) - 0.5));
      b.surf((u, v) => {
        const i = Math.round(u * n * m);
        return [(u - 0.5) * w, 0.02 + wv(i) + v * 0.028, z0 + (z1 - z0) * v + (v ? 0.03 + jit(i) : 0)];
      }, n * m, 1, { flip: true, crease: b.lo ? 20 : 50 });
      // borda de baixo da fiada (espessura da telha)
      b.surf((u, v) => {
        const i = Math.round(u * n * m);
        return [(u - 0.5) * w, 0.02 + wv(i) + 0.028 - v * 0.028, z1 + 0.03 + jit(i)];
      }, n * m, 1, { flip: true, crease: 50 });
    }
    b.use(S.wood, 0x6b4a30).box(w, 0.018, len, 0, 0, len / 2, 0);
    return;
  }
  const n = Math.round(w / (b.lo ? 0.32 : 0.2));
  const prof = b.lo ? [0, 0.5] : [0, 0.34, 0.46, 0.7, 0.82];
  const hi = b.lo ? [0, 0.034] : [0, 0, 0.034, 0.034, 0];
  const m = prof.length;
  const sheets = Math.max(1, Math.round(w / 1.0));
  const per = Math.ceil(n / sheets);
  for (let s = 0; s * per < n; s++) {
    const a0 = s * per;
    const a1 = Math.min(n, a0 + per);
    b.use([0.44, 0.45, 0.16 + 0.16 * rnd(seed + s), 0.04], tone(alt !== undefined && rnd(seed * 5 + s) < 0.38 ? alt : color, 0.93 + 0.13 * rnd(seed * 3 + s)));
    b.surf((u, v) => {
      const q = Math.round(u * (a1 - a0) * m);
      return [((a0 + Math.floor(q / m) + prof[q % m]) / n - 0.5) * w, 0.02 + hi[q % m] + (s % 2) * 0.003, v * len];
    }, (a1 - a0) * m, 1, { flip: true, crease: 22, two: 0.005 });
  }
  b.fine(() => {
    b.use(S.steel, 0x9da2a6);
    for (let r = 0; r < 4; r++) for (let i = 1; i < n; i += 3) b.cyl(0.011, 0.012, 'y', ((i + 0.58) / n - 0.5) * w, 0.06, ((r + 0.25) / 3.6) * len, 6, 0);
  });
}
export interface RoofOpts {
  /** comprimento da cumeeira (x) e meia-profundidade em planta da frente e de trás, já com beiral */
  w: number;
  front: number;
  back: number;
  /** altura da cumeeira e caimento (rad) */
  y: number;
  pitch: number;
  kind: RoofKind;
  color: number;
  /** zinco: algumas chapas de outra cor (remendo) */
  alt?: number;
  /** cor do madeiramento */
  wood?: number;
  /** caibros aparentes no beiral */
  rafters?: boolean;
  gutter?: boolean;
  seed?: number;
}
/** duas águas com cumeeira em x, tabeiras, caibros e calha na frente */
export function gableRoof(b: Mb, o: RoofOpts): void {
  const wood = o.wood ?? 0x7a5436;
  const cs = Math.cos(o.pitch);
  const side = (len: number, sd: number) => {
    roofSlope(b, o.w, len, o.kind, o.color, (o.seed ?? 1) + sd * 5, o.alt);
    b.use(S.wood, wood).box(o.w, 0.13, 0.03, 0, -0.045, len - 0.01, 0.006);
    for (const s of [1, -1]) b.box(0.032, 0.16, len, s * (o.w / 2 - 0.005), -0.035, len / 2, 0.006);
    if (o.rafters !== false && !b.far) {
      const n = Math.round(o.w / (b.lo ? 1.2 : 0.62));
      for (let i = 0; i <= n; i++) b.use([0.8, 0, 0.12, 0], tone(wood, 0.8 + 0.25 * rnd(i + sd * 40))).box(0.055, 0.1, len - 0.05, (i / n - 0.5) * (o.w - 0.16), -0.062, len / 2, b.lo ? 0 : 0.005);
    }
  };
  b.at(0, o.y, 0, () => side(o.front / cs, 0), o.pitch);
  turn(b, 0, o.y, 0, Math.PI, () => b.at(0, 0, 0, () => side(o.back / cs, 1), o.pitch));
  if (b.far) return;
  if (o.kind === 'tile') {
    const n = b.lo ? 1 : Math.round(o.w / 0.42);
    for (let i = 0; i < n; i++) {
      const L = o.w / n;
      b.use([0.88, 0, 0.14, 0], tone(o.color, 0.8 + 0.3 * rnd(i * 3 + 9)));
      b.surf((u, v) => {
        const a = (1 - u) * Math.PI;
        const r = 0.115 + (b.lo ? 0 : 0.014 * v);
        return [-o.w / 2 + i * L + v * (L + 0.02), o.y + Math.sin(a) * r * 0.95, Math.cos(a) * r];
      }, b.lo ? 3 : 8, 1, { crease: 45, flip: true, two: 0.012 });
    }
  } else
    for (const s of [1, -1]) b.at(0, o.y + 0.05, 0, () => b.use([0.44, 0.5, 0.2, 0.05], tone(o.color, 0.9)).box(o.w + 0.02, 0.008, 0.2, 0, 0.012, s * 0.1, 0.002), s * o.pitch);
  if (o.gutter) gutter(b, o.w, o.y - Math.tan(o.pitch) * o.front - 0.03, o.front + 0.05);
}
/** calha meia-cana ao longo de x */
export function gutter(b: Mb, w: number, y: number, z: number, color = 0xb9bec2): void {
  if (b.far) return;
  const r = 0.062;
  b.use([0.4, 0.6, 0.14, 0.12], color);
  b.surf((u, v) => {
    const a = Math.PI + u * Math.PI;
    return [(v - 0.5) * w, y + Math.sin(a) * r, z + Math.cos(a) * r];
  }, b.lo ? 3 : 8, 1, { crease: 50, two: 0.005, flip: true });
  for (const s of [1, -1]) b.cyl(r, 0.008, 'x', s * (w / 2), y - 0.012, z, b.lo ? 6 : 14, 0);
  b.fine(() => {
    for (let x = -w / 2 + 0.3; x < w / 2; x += 0.9) b.box(0.018, 0.075, 0.13, x, y - 0.02, z - 0.05, 0.003);
  });
}
/** condutor de descida: da calha (y0) até o pé, com cotovelos */
export function downpipe(b: Mb, x: number, y0: number, z0: number, zw: number, y1 = 0.1, color = 0xb9bec2): void {
  if (b.far) return;
  b.use([0.4, 0.6, 0.14, 0.12], color).tube([[x, y0, z0], [x, y0 - 0.12, z0], [x, y0 - 0.3, zw], [x, y1 + 0.12, zw], [x, y1, zw + 0.12]], 0.036, b.lo ? 5 : 10, b.lo ? 1 : 3);
  b.fine(() => {
    for (const k of [0.25, 0.7]) b.box(0.1, 0.02, 0.06, x, y1 + (y0 - y1) * k, zw - 0.02, 0.004);
  });
}

/* ------------------------------ porta e janela ------------------------------ */
/** moldura em volta de um vão, com batentes que mostram a espessura da parede */
export function casing(b: Mb, w: number, h: number, color: number, sill: boolean, deep = 0.16): void {
  const t = 0.085;
  b.use([0.6, 0, 0.12, 0], color);
  for (const s of [1, -1]) b.box(t, h, 0.05, s * (w / 2 + t / 2), h / 2, 0.018, b.lo ? 0 : 0.008).box(0.02, h, deep, s * (w / 2 - 0.01), h / 2, 0.005 - deep / 2, 0);
  b.box(w + t * 2 + 0.05, 0.1, 0.06, 0, h + 0.045, 0.022, b.lo ? 0 : 0.01).box(w, 0.02, deep, 0, h - 0.01, 0.005 - deep / 2, 0);
  if (sill) b.box(w + t * 2 + 0.08, 0.05, 0.16, 0, -0.022, 0.04, b.lo ? 0 : 0.01).box(w, 0.02, deep, 0, 0.01, 0.005 - deep / 2, 0);
}
export interface WindowOpts {
  w: number;
  h: number;
  frame?: number;
  /** folhas de veneziana abertas dos lados (cor) */
  shutters?: number;
  curtain?: number;
  /** o cômodo atrás está modelado: não põe o fundo escuro */
  open?: boolean;
  bars?: boolean;
  /** divisões na horizontal e na vertical */
  grid?: [number, number];
}
/** janela no vão (centro em x, y = peitoril) */
export function windowUnit(b: Mb, x: number, y: number, o: WindowOpts): void {
  const { w, h } = o;
  const fr = o.frame ?? 0xf3eee2;
  b.at(x, y, 0, () => {
    if (b.far) {
      b.use(S.chrome, 0x46565f).box(w, h, 0.02, 0, h / 2, 0.0, 0);
      b.use(S.wood, fr).box(w + 0.17, 0.09, 0.05, 0, h + 0.045, 0.02, 0).box(w + 0.17, 0.05, 0.1, 0, -0.02, 0.03, 0);
      return;
    }
    casing(b, w, h, fr, true);
    if (!o.open) b.use(S.plastic, 0x1d1813, 0.02).box(w, h, 0.01, 0, h / 2, -0.35, 0);
    if (o.curtain !== undefined)
      for (const s of [1, -1])
        b.use([0.95, 0, 0, 0], o.curtain).surf((u, v) => {
          const cw = w * (0.3 - 0.07 * Math.sin(v * Math.PI) ** 2);
          return [s * (w / 2 - u * cw), h - v * h * 0.96, -0.2 + 0.022 * Math.sin(u * Math.PI * 7)];
        }, b.lo ? 5 : 22, b.lo ? 1 : 4, { crease: 70, two: 0.003, flip: s < 0 });
    const [gx, gy] = o.grid ?? [2, 2];
    const z = -0.085;
    const t = 0.04;
    const r = b.lo ? 0 : 0.006;
    b.use([0.55, 0, 0.08, 0], tone(fr, 0.95));
    b.box(w, t, 0.035, 0, t / 2, z, r).box(w, t, 0.035, 0, h - t / 2, z, r);
    for (let i = 0; i <= gx; i++) b.box(t * (i % gx ? 0.75 : 1), h, 0.035, (i / gx - 0.5) * (w - t), h / 2, z, r);
    for (let i = 1; i < gy; i++) b.box(w, t * 0.65, 0.03, 0, (i / gy) * h, z, r);
    b.glass(0x9fc0c8, 0.26).box(w - t, h - t, 0.006, 0, h / 2, z - 0.004, 0);
    if (o.shutters !== undefined) for (const s of [1, -1]) shutter(b, s * (w / 2 + 0.09 + w * 0.25), 0, w * 0.5, h, o.shutters);
    if (o.bars) {
      b.use(S.iron, 0x24272a);
      const n = b.lo ? 4 : 6;
      for (let i = 0; i < n; i++) b.bar([((i + 0.5) / n - 0.5) * w, 0, -0.02], [((i + 0.5) / n - 0.5) * w, h, -0.02], 0.009, b.lo ? 3 : 6);
      b.box(w, 0.02, 0.012, 0, h * 0.3, -0.02, 0).box(w, 0.02, 0.012, 0, h * 0.7, -0.02, 0);
    }
  });
}
function shutter(b: Mb, x: number, y: number, w: number, h: number, c: number): void {
  const z = 0.055;
  const t = 0.05;
  b.use([0.68, 0, 0.18, 0], c);
  if (b.lo) {
    b.box(w, h, 0.02, x, y + h / 2, z - 0.006, 0);
    b.use([0.68, 0, 0.18, 0], tone(c, 0.72)).box(w - t * 2, h * 0.4, 0.004, x, y + h * 0.27, z + 0.007, 0).box(w - t * 2, h * 0.4, 0.004, x, y + h * 0.73, z + 0.007, 0);
    return;
  }
  b.box(t, h, 0.03, x + w / 2 - t / 2, y + h / 2, z, 0.006).box(t, h, 0.03, x - w / 2 + t / 2, y + h / 2, z, 0.006);
  for (const k of [0, 0.5, 1]) b.box(w - t, t * 1.2, 0.028, x, y + t * 0.6 + k * (h - t * 1.2), z, 0.005);
  const n = Math.round(h / 0.052);
  for (let i = 0; i < n; i++) b.box(w - t * 1.7, 0.045, 0.007, x, y + ((i + 0.5) / n) * h, z, 0, -0.62);
  b.use(S.iron, 0x25272a);
  for (const k of [0.16, 0.84]) b.box(0.14, 0.022, 0.012, x, y + h * k, z + 0.018, 0.003);
}
export interface DoorOpts {
  w: number;
  h: number;
  color: number;
  frame?: number;
  /** vidro na parte de cima */
  lite?: boolean;
  /** folha aberta para dentro (rad); o cômodo precisa existir */
  ajar?: number;
}
/** porta de almofadas, recuada no vão (pé em y) */
export function doorUnit(b: Mb, x: number, y: number, o: DoorOpts): void {
  const { w, h } = o;
  b.at(x, y, 0, () => {
    if (b.far) {
      b.use(S.wood, o.ajar ? 0x2a211a : o.color).box(w, h, 0.02, 0, h / 2, 0.0, 0);
      return;
    }
    casing(b, w, h, o.frame ?? 0xf3eee2, false);
    b.use(S.concrete, 0x9a948a).box(w + 0.1, 0.035, 0.24, 0, 0, -0.03, b.lo ? 0 : 0.008);
    // folha com a dobradiça em x = 0
    const leaf = () => {
      const c = w / 2;
      const st = 0.115;
      const y0 = h * 0.56;
      b.use([0.62, 0, 0.14, 0.06], o.color);
      if (o.lite) {
        b.box(w, y0, 0.045, c, y0 / 2, 0, 0.004).box(st, h - y0, 0.045, w - st / 2, (h + y0) / 2, 0, 0.004).box(st, h - y0, 0.045, st / 2, (h + y0) / 2, 0, 0.004).box(w, st, 0.045, c, h - st / 2, 0, 0.004);
        b.glass(0x9fc0c8, 0.3).box(w - st * 2, h - y0 - st, 0.006, c, (y0 + h - st) / 2, 0, 0);
        if (!o.ajar) b.use(S.plastic, 0x1d1813).box(w - st, h - y0, 0.01, c, (y0 + h) / 2, -0.2, 0);
      } else b.box(w, h, 0.045, c, h / 2, 0, 0.004);
      const pan: Hole[] = [[st, 0.2, c - 0.04, h * 0.46], [c + 0.04, 0.2, w - st, h * 0.46]];
      if (!o.lite) pan.push([st, h * 0.54, c - 0.04, h - 0.14], [c + 0.04, h * 0.54, w - st, h - 0.14]);
      for (const [x0, p0, x1, p1] of pan)
        for (const s of o.ajar ? [1, -1] : [1]) {
          b.use([0.62, 0, 0.1, 0.05], tone(o.color, 0.62)).box(x1 - x0, p1 - p0, 0.004, (x0 + x1) / 2, (p0 + p1) / 2, s * 0.0235, 0);
          b.use([0.62, 0, 0.14, 0.06], tone(o.color, 1.06)).box(x1 - x0 - 0.05, p1 - p0 - 0.05, 0.02, (x0 + x1) / 2, (p0 + p1) / 2, s * 0.022, b.lo ? 0 : 0.009);
        }
      b.use(S.steel, 0xc9b06a).ball(0.028, w - 0.075, h * 0.48, 0.062, b.lo ? 5 : 12);
      b.fine(() => {
        b.use(S.steel, 0xc9b06a).box(0.045, 0.16, 0.006, w - 0.075, h * 0.48, 0.025, 0.002);
        b.use(S.iron, 0x303336);
        for (const k of [0.12, 0.5, 0.88]) b.box(0.02, 0.1, 0.02, 0.012, h * k, 0.026, 0.003);
      });
    };
    b.at(-w / 2, 0, -0.1, leaf, 0, o.ajar ?? 0, 0);
  });
}

/* ------------------------------ varanda, piso, escada ------------------------------ */
/** piso de tábuas (topo em y): réguas ao longo de z */
export function deckBoards(b: Mb, x: number, y: number, z: number, w: number, d: number, color = 0x9a6f47, seed = 1): void {
  if (b.far) {
    b.use(S.wood, color).box(w, 0.045, d, x, y - 0.022, z, 0);
    return;
  }
  const n = Math.round(w / (b.lo ? 0.36 : 0.145));
  for (let i = 0; i < n; i++)
    b.use([0.82, 0, 0.12 + 0.2 * rnd(seed + i), 0.05], tone(color, 0.8 + 0.32 * rnd(seed * 3 + i))).box(w / n - 0.009, 0.038, d + 0.03 * rnd(seed + i * 5), x + ((i + 0.5) / n - 0.5) * w, y - 0.02 - 0.003 * rnd(i), z, b.lo ? 0 : 0.005);
}
/** coluna de madeira com sapata, capitel e mãos-francesas para ±x */
export function post(b: Mb, x: number, y0: number, y1: number, z: number, t = 0.11, color = 0x7a5436, brace: number[] = [1, -1]): void {
  b.use([0.78, 0, 0.18, 0.04], color).box(t, y1 - y0, t, x, (y0 + y1) / 2, z, b.lo ? 0 : 0.012);
  if (b.far) return;
  b.box(t * 1.5, 0.05, t * 1.5, x, y0 + 0.025, z, b.lo ? 0 : 0.008).box(t * 1.4, 0.05, t * 1.4, x, y1 - 0.025, z, b.lo ? 0 : 0.008);
  for (const s of brace) b.at(x + s * 0.17, y1 - 0.2, z, () => b.box(0.055, 0.44, 0.06, 0, 0, 0, b.lo ? 0 : 0.008), 0, 0, -s * 0.785);
}
/** guarda-corpo entre dois pontos no chão da varanda */
export function railing(b: Mb, a: P3, c: P3, h = 0.82, color = 0xf3eee2): void {
  const L = Math.hypot(c[0] - a[0], c[2] - a[2]);
  turn(b, (a[0] + c[0]) / 2, a[1], (a[2] + c[2]) / 2, Math.atan2(-(c[2] - a[2]), c[0] - a[0]), () => {
    b.use([0.62, 0, 0.18, 0.04], color).box(L, 0.055, 0.075, 0, h, 0, b.lo ? 0 : 0.012).box(L, 0.04, 0.045, 0, 0.12, 0, b.lo ? 0 : 0.008);
    if (b.far) return;
    const n = Math.max(2, Math.round(L / (b.lo ? 0.28 : 0.14)));
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * L;
      if (b.lo) b.box(0.03, h - 0.15, 0.03, x, (h + 0.12) / 2, 0, 0);
      else b.lathe([[0.012, 0.13], [0.016, 0.2], [0.024, 0.28], [0.013, 0.42], [0.013, 0.55], [0.02, 0.64], [0.012, h - 0.03]], 'y', x, 0, 0, 8);
    }
  });
}
/** escada para +z descendo de y0 até `floor` */
export function steps(b: Mb, x: number, y0: number, z: number, w: number, color = 0x8a6240, floor = 0): void {
  const n = Math.max(1, Math.round((y0 - floor) / 0.19));
  const r = (y0 - floor) / n;
  for (let i = 1; i < n; i++) {
    const y = y0 - i * r;
    b.use([0.8, 0, 0.2, 0.12], tone(color, 0.9 + 0.2 * rnd(i))).box(w, 0.045, 0.3, x, y, z + i * 0.27 - 0.14, b.lo ? 0 : 0.008);
    b.use([0.8, 0, 0.12, 0.12], tone(color, 0.6)).box(w - 0.04, r, 0.02, x, y - r / 2, z + i * 0.27 - 0.02, 0);
  }
  const e = z + (n - 1) * 0.27;
  for (const s of [1, -1]) b.use(S.wood, tone(color, 0.75)).plate([[z - 0.02, y0 - 0.03], [z - 0.02, floor - 0.1], [e + 0.02, floor - 0.1], [e + 0.02, floor + r - 0.03]], 0.035, x + s * (w / 2), 0, 0, 0);
}

/* ------------------------------ galpão ------------------------------ */
/** viga I de aço */
export function iBeam(b: Mb, x: number, y: number, z: number, h: number, w: number, len: number, color: number, axis: 'x' | 'y' | 'z' = 'z'): void {
  const f = (a: number, c: number, d: number, v: number) => {
    if (axis === 'z') b.box(a, c, d, x, y + v, z, b.lo ? 0 : 0.003);
    else if (axis === 'x') b.box(d, c, a, x, y + v, z, b.lo ? 0 : 0.003);
    else b.box(a, d, c, x, y, z + v, b.lo ? 0 : 0.003);
  };
  b.use([0.55, 0.2, 0.22, 0.1], color);
  if (b.far) return f(w, h, len, 0);
  f(0.014, h - 0.03, len, 0);
  f(w, 0.018, len, h / 2 - 0.009);
  f(w, 0.018, len, -h / 2 + 0.009);
}
/** tesoura no plano xy: vão w, altura h no meio, banzo de baixo em y */
export function truss(b: Mb, z: number, y: number, w: number, h: number, color: number): void {
  if (b.far) return;
  const t = 0.032;
  const sg = b.lo ? 4 : 8;
  b.use([0.55, 0.2, 0.2, 0.05], color);
  const top = (x: number) => y + 0.12 + h * (1 - Math.abs(x) / (w / 2));
  b.bar([-w / 2, y, z], [w / 2, y, z], t, sg).bar([-w / 2, top(w / 2), z], [0, top(0), z], t, sg).bar([w / 2, top(w / 2), z], [0, top(0), z], t, sg);
  const n = Math.round(w / (b.lo ? 2.4 : 1.1) / 2) * 2;
  for (let i = 0; i < n; i++) {
    const x0 = -w / 2 + (i / n) * w;
    const x1 = -w / 2 + ((i + 1) / n) * w;
    const up = i < n / 2;
    b.bar([up ? x0 : x1, y, z], [up ? x1 : x0, top(up ? x1 : x0), z], 0.02, b.lo ? 3 : 6);
    if (i < n - 1) b.bar([x1, y, z], [x1, top(x1), z], 0.018, b.lo ? 3 : 6);
  }
}
/** placa com moldura e holofotes; o desenho (decal) é de quem chama */
export function signBoard(b: Mb, x: number, y: number, z: number, w: number, h: number, color: number, lamps = 2): void {
  const r = b.lo ? 0 : 0.01;
  b.use([0.5, 0, 0.1, 0], color).box(w, h, 0.05, x, y, z, r);
  b.use(S.paintMatte, K.charD);
  for (const s of [1, -1]) b.box(w + 0.08, 0.05, 0.08, x, y + (s * h) / 2, z, r).box(0.05, h, 0.08, x + s * (w / 2 + 0.015), y, z, r);
  if (b.far) return;
  for (let i = 0; i < lamps; i++) {
    const lx = x + ((i + 0.5) / lamps - 0.5) * w * 0.9;
    const top = y + h / 2;
    b.use(S.iron, K.charD).tube([[lx, top, z], [lx, top + 0.16, z + 0.04], [lx, top + 0.2, z + 0.2], [lx, top + 0.15, z + 0.3]], 0.011, b.lo ? 3 : 6, b.lo ? 1 : 4);
    b.lathe([[0.02, 0.05], [0.035, 0.03], [0.085, -0.05], [0.08, -0.05], [0.03, 0.02]], 'y', lx, top + 0.14, z + 0.3, b.lo ? 6 : 16);
    b.light(0xffe2a8, 0.7).ball(0.03, lx, top + 0.115, z + 0.3, b.lo ? 4 : 8);
  }
}
/** poste de luz de madeira ou aço, com braço, luminária e isoladores; devolve a altura da lâmpada */
export function lampPost(b: Mb, x: number, z: number, h = 4.6, wood = true): number {
  if (wood) b.use([0.85, 0, 0.2, 0.08], 0x6d533c).cyl(0.085, h, 'y', x, h / 2, z, b.lo ? 6 : 14, 0.01);
  else b.use([0.45, 0.5, 0.2, 0.1], 0x8d9498).cyl(0.06, h, 'y', x, h / 2, z, b.lo ? 6 : 14, 0.008).cyl(0.13, 0.05, 'y', x, 0.03, z, b.lo ? 6 : 14, 0.008);
  if (b.far) return h - 0.3;
  b.use(S.iron, K.charD).tube([[x, h - 0.45, z + 0.06], [x, h - 0.2, z + 0.35], [x, h - 0.16, z + 0.8]], 0.022, b.lo ? 4 : 8, b.lo ? 1 : 5);
  b.use([0.4, 0.4, 0.15, 0], 0x4a5b52).lathe([[0.03, 0.06], [0.06, 0.04], [0.19, -0.07], [0.185, -0.075], [0.05, 0.02]], 'y', x, h - 0.2, z + 0.84, b.lo ? 8 : 20);
  b.light(0xffe2a8, 0.8).ball(0.055, x, h - 0.25, z + 0.84, b.lo ? 5 : 12);
  b.fine(() => {
    b.use(S.wood, 0x6d533c).box(0.9, 0.08, 0.08, x, h - 0.12, z - 0.09, 0.008);
    for (const s of [-0.38, 0.38]) b.use(S.chrome, 0x7fa79a).lathe([[0.012, 0], [0.012, 0.03], [0.035, 0.04], [0.022, 0.07], [0.032, 0.08], [0.015, 0.12]], 'y', x + s, h - 0.08, z - 0.09, 10);
  });
  return h - 0.25;
}
/** tambor de 200 L em pé, com aros, tampas, bujão e escorrido */
export function drum(b: Mb, x: number, y: number, z: number, color: number, ry = 0): void {
  const r = 0.29;
  b.at(x, y, z, () => {
    b.use([0.42, 0.2, 0.3, 0.18], color);
    if (b.lo) b.cyl(r, 0.88, 'y', 0, 0.44, 0, 22, 0);
    else
      b.lathe([[0, 0.02], [r - 0.02, 0.02], [r - 0.012, 0], [r + 0.006, 0], [r, 0.03], [r, 0.27], [r + 0.012, 0.285], [r + 0.012, 0.3], [r, 0.315], [r, 0.57], [r + 0.012, 0.585], [r + 0.012, 0.6], [r, 0.615], [r, 0.85], [r + 0.006, 0.88], [r - 0.012, 0.88], [r - 0.02, 0.86], [0, 0.86]], 'y', 0, 0, 0, 26);
    b.fine(() => b.use(S.steel, 0x8e9499).cyl(0.03, 0.02, 'y', 0.17, 0.87, 0, 12, 0.004).cyl(0.018, 0.016, 'y', -0.18, 0.868, 0.05, 10, 0.003));
  }, 0, ry, 0);
}
/** ferramentas penduradas em ganchos (parede em z = 0): pá, picareta, enxada, serrote, martelo, chaves */
export function toolRack(b: Mb, x: number, y: number, w = 1.9): void {
  b.at(x, y, 0.02, () => {
    b.use(S.wood, 0x8a6240).box(w, 0.1, 0.03, 0, 0, 0, b.lo ? 0 : 0.006);
    if (b.far) return;
    const sg = b.lo ? 4 : 8;
    const at = (i: number) => ((i + 0.5) / 6 - 0.5) * w;
    const stick = (i: number, L: number) => b.use([0.7, 0, 0.1, 0.02], 0xb98a55).cyl(0.016, L, 'y', at(i), 0.06 - L / 2, 0.05, sg, 0);
    stick(0, 1.2);
    b.use([0.4, 0.8, 0.25, 0.3], 0x8b8f92).surf((u, v) => [at(0) + (u - 0.5) * 0.23 * Math.sqrt(1 - Math.max(0, v - 0.45) ** 2 * 3.1), -1.08 - v * 0.31, 0.045 + 0.045 * (2 * u - 1) ** 2], b.lo ? 2 : 10, b.lo ? 2 : 9, { two: 0.005, crease: 60 });
    stick(1, 0.95);
    b.use([0.45, 0.7, 0.2, 0.15], 0x6e7478).tube([[at(1) - 0.24, -0.06, 0.05], [at(1), 0.045, 0.05], [at(1) + 0.24, -0.06, 0.05]], 0.02, sg, b.lo ? 1 : 5);
    stick(2, 1.25);
    b.use([0.4, 0.7, 0.2, 0.25], 0x85898c).box(0.24, 0.13, 0.008, at(2), -1.2, 0.09, 0, 0.5);
    b.use([0.35, 0.8, 0.1, 0], 0xb4babd).plate([[0.05, -0.12], [0.05, -0.2], [0.06, -0.62], [0.06, -0.55]], 0.004, at(3), 0, 0, 0);
    b.face([[-0.07, -0.1], [0.07, -0.1], [0.03, -0.6], [-0.02, -0.6]], 0.004, at(3), 0, 0.05, 0);
    b.use(S.wood, 0xc0472c).box(0.13, 0.11, 0.026, at(3), -0.05, 0.05, b.lo ? 0 : 0.01);
    stick(4, 0.34);
    b.use([0.4, 0.8, 0.12, 0.02], 0x5d6266).box(0.15, 0.045, 0.045, at(4), 0.045, 0.05, b.lo ? 0 : 0.008);
    for (let k = 0; k < 4; k++) {
      const L = 0.17 + k * 0.045;
      const px = at(5) - 0.11 + k * 0.075;
      b.use(S.steel, 0xa9afb3).box(0.018, L, 0.007, px, -0.02 - L / 2, 0.03, 0);
      b.fine(() => b.cyl(0.021, 0.008, 'z', px, -0.02 - L, 0.03, 6, 0).cyl(0.018, 0.008, 'z', px, -0.02, 0.03, 10, 0));
    }
  });
}
