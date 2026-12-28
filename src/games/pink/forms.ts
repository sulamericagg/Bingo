/* ============================================================
 *  BLOOP PINK — forma de cada produto (frascos, frutas, pães, carnes, limpeza…).
 *  Uma entrada por forma: tamanho (m), jeito de empilhar, tipo de estampa e a montagem.
 *  Base no y = 0, frente para +z. `q`: 0 longe (≤ ~90 triângulos) · 1 perto · 2 na cara.
 *  Rótulo e pele (listras da melancia, gordura da carne…) vêm do atlas de labels.ts.
 * ============================================================ */
import { fit, GB, inset, outline, smooth, type LabelBox, type Pen, type Prof, type RevOpts } from './geo';

export type Shape =
  | 'splash' | 'perfume' | 'pfRound' | 'pfTall' | 'pfHeart' | 'pfGem' | 'pfFlower' | 'pfMoon' | 'pfStar' | 'pfDrop' | 'pfBox'
  | 'lipstick' | 'gloss' | 'compact' | 'palette' | 'mascara' | 'polish' | 'tube' | 'dropper' | 'jar' | 'pump' | 'tub' | 'pills'
  | 'pouch' | 'brush' | 'brushset' | 'hairbrush' | 'sponge' | 'curler' | 'clips' | 'hmirror' | 'giftbox'
  | 'apple' | 'orange' | 'lemon' | 'peach' | 'pear' | 'banana' | 'grape' | 'pineapple' | 'melon' | 'berries' | 'mango' | 'avocado'
  | 'tomato' | 'carrot' | 'cucumber' | 'corn' | 'eggplant' | 'potato' | 'onion' | 'lettuce' | 'broccoli' | 'pumpkin' | 'pepper'
  | 'loaf' | 'baguette' | 'bun' | 'croissant' | 'cake' | 'donut'
  | 'carton' | 'yogurt' | 'cup' | 'cheese' | 'butter' | 'eggs'
  | 'steak' | 'roast' | 'drum' | 'sausage' | 'mince' | 'fish' | 'chicken' | 'icetub' | 'frozenbox' | 'snack'
  | 'sack' | 'brick' | 'pasta' | 'can' | 'tin' | 'oil' | 'cereal' | 'cookies' | 'choc' | 'jam'
  | 'pet' | 'soda' | 'juice' | 'tetra' | 'sodacan'
  | 'detergent' | 'softener' | 'cleaner' | 'trigger' | 'soapbar' | 'tp' | 'scourer';

/** estampa do rótulo: etiqueta (frente), volta inteira, caixa, ou pele do alimento */
export type Art =
  | 'tag' | 'print' | 'lux' | 'wrap' | 'box' | 'bag' | 'window' | 'round' | 'none'
  | 's-apple' | 's-citrus' | 's-peach' | 's-banana' | 's-pine' | 's-melon' | 's-corn' | 's-root' | 's-potato' | 's-onion' | 's-plain' | 's-pumpkin'
  | 's-crust' | 's-cake' | 's-steak' | 's-mince' | 's-fish' | 's-skin' | 's-cheese';

export interface Form {
  dim: [number, number, number];
  /** proporção largura/altura do rótulo (para o texto não esticar) */
  asp?: number;
  art: Art;
  /** hortifruti e pães soltos: empilha solto no caixote/cesto (bagunçado) */
  loose?: boolean;
  /** empilha em camadas na prateleira */
  stack?: number;
  build(g: GB, w: number, h: number, d: number): void;
}

const B = (r = 0.35, k = 1): Pen => ({ c: '#ffffff', r, t: 1, k });
const C = (r = 0.3, m = 0): Pen => ({ c: '#ffffff', r, m, t: 2 });
const O = (c: string, r = 0.5, m = 0): Pen => ({ c, r, m });
const LIQ: Pen = { c: '#ffffff', r: 0.12, t: 1, liq: true };
const GOLD = O('#e2b566', 0.24, 1);
const SILVER = O('#e4e6ec', 0.2, 1);
const GLASS: Pen = { c: '#ffffff', r: 0.04, t: 1, k: 0.3 };
const CLEAR: Pen = { c: '#ffffff', r: 0.06 };
const LEAF = O('#4f9a3c', 0.6);
const STEM = O('#6b4a2a', 0.8);
const TAU = Math.PI * 2;

/** frasco de vidro em torno: casca de vidro com fundo grosso + líquido claro por dentro */
function vessel(g: GB, prof: Prof, o: RevOpts & { fill?: number; wall?: number; liq?: Pen } = {}): void {
  if (g.q === 0) {
    g.pen({ ...LIQ, liq: false, r: 0.14 }).rev(prof, o);
    return;
  }
  const { fill = 0.78, wall = 0.86, liq = LIQ, label, ...rest } = o;
  g.gl((v) => v.pen(GLASS).rev(prof, { ...rest, label }));
  const y0 = prof[0][1];
  const y1 = prof[prof.length - 1][1];
  const H = y1 - y0;
  const top = y0 + H * fill;
  const inn: Prof = [[0, y0 + H * 0.07]];
  const at = (y: number) => {
    for (let i = 0; i < prof.length - 1; i++) {
      const [a, b] = [prof[i], prof[i + 1]];
      if (y >= Math.min(a[1], b[1]) && y <= Math.max(a[1], b[1]) && b[1] !== a[1]) return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]);
    }
    return 0;
  };
  const n = g.q === 1 ? 5 : 9;
  for (let i = 0; i <= n; i++) {
    const y = y0 + H * 0.07 + (top - y0 - H * 0.07) * (i / n);
    inn.push([at(y) * wall, y]);
  }
  inn.push([0, top]);
  g.pen(liq).rev(inn, rest);
}
/** frasco de vidro recortado (coração, estrela…) */
function cutVessel(g: GB, out: [number, number][], d: number, b: number, label: LabelBox): void {
  if (g.q === 0) {
    g.pen({ ...LIQ, liq: false, r: 0.14 }).cut(out, d, b, { label });
    return;
  }
  g.gl((v) => v.pen(GLASS).cut(out, d, b, { label }));
  let x0 = 9;
  let x1 = -9;
  for (const [x] of out) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
  }
  g.pen(LIQ).cut(inset(out, (x1 - x0) * 0.075), d * 0.7, b * 0.75);
}
/** gargalo + borrifador + tampa por cima (comum aos perfumes) */
function spray(g: GB, y: number, r: number, h: number, kind: 'cyl' | 'ball' | 'cube' | 'crown' | 'bow'): void {
  g.pen(GOLD).cyl(r * 0.62, h * 0.24, { y });
  const c = y + h * 0.22;
  const ch = h * 0.78;
  if (kind === 'ball') g.pen(C(0.16, 0.35)).ball(ch * 0.52, { y: c });
  else if (kind === 'cube') g.pen(C(0.2, 0.3)).box(r * 1.7, ch, r * 1.7, r * 0.22, { y: c });
  else if (kind === 'crown') {
    g.pen(C(0.2, 0.4)).cyl(r * 0.95, ch * 0.5, { y: c });
    const n = g.q === 0 ? 3 : 5;
    for (let i = 0; i < n; i++) g.pen(C(0.2, 0.4)).rev([[r * 0.32, 0], [r * 0.2, ch * 0.3], [0, ch * 0.62]], { x: Math.sin((i / n) * TAU) * r * 0.72, y: c + ch * 0.44, z: Math.cos((i / n) * TAU) * r * 0.72, seg: 0.6 });
    if (g.q) g.pen(O('#ff5fa2', 0.08)).ball(r * 0.4, { y: c + ch * 0.42, rows: 4 } as RevOpts);
  } else if (kind === 'bow') {
    g.pen(C(0.22, 0.25)).cyl(r * 0.85, ch * 0.8, { y: c });
    if (g.q) for (const s of [-1, 1]) g.pen(O('#ff8cc0', 0.5)).ball(r * 0.6, { x: s * r * 0.75, y: y + h * 0.02, z: r * 0.75, s: [1, 0.62, 0.4], seg: 0.7 });
  } else g.pen(C(0.2, 0.35)).cyl(r, ch, { y: c, ch: 0.004 });
}
/** bandeja de isopor com filme: devolve a altura do fundo */
function tray(g: GB, w: number, h: number, d: number): number {
  g.pen(O('#f6f4f1', 0.75));
  if (g.q === 0) {
    g.box(w, h * 0.3, d, 0.004);
    return h * 0.26;
  }
  g.box(w * 0.9, h * 0.16, d * 0.88, 0.006);
  const t = 0.007;
  for (const s of [-1, 1]) {
    g.box(w, h * 0.36, t, 0.003, { z: s * (d / 2 - t / 2), rx: s * 0.22 });
    g.box(t, h * 0.36, d, 0.003, { x: s * (w / 2 - t / 2), rz: -s * 0.22 });
  }
  // filme plástico esticado por cima
  g.gl((v) => v.pen(CLEAR).box(w * 0.97, h * 0.62, d * 0.96, h * 0.28, { y: h * 0.26, warp: ([x, y, z]) => [x, y > h * 0.5 ? h * 0.26 + (y - h * 0.26) * (1.05 - 0.35 * Math.pow(Math.abs(x) / (w * 0.5), 2)) : y, z] }));
  return h * 0.13;
}
/** saco estufado: barriga macia + soldas em cima e embaixo */
function pillow(g: GB, w: number, h: number, d: number, pen: Pen, label: LabelBox, wrinkle = 0.004): void {
  g.pen(pen).box(w, h, d, Math.min(d * 0.42, 0.03), {
    label,
    round: [1, 3, 5][g.q],
    warp: ([x, y, z]) => {
      const t = y / h;
      const k = Math.pow(Math.max(0, Math.sin(Math.min(1, Math.max(0, t * 1.04 - 0.02)) * Math.PI)), 0.42);
      const e = 1 - 0.3 * Math.pow(Math.abs(x) / (w / 2), 3);
      return [x * (0.96 + 0.04 * k) + Math.sin(y * 90) * wrinkle * 0.4, y, z * Math.max(0.08, k * 1.08 * e) + Math.sin(x * 70 + y * 40) * wrinkle * k];
    },
  });
}
const stemTop = (g: GB, y: number, len: number, r = 0.0032): void => {
  if (g.q) g.pen(STEM).tube([[0, y - 0.006, 0], [0.002, y + len * 0.5, 0], [0.008, y + len, 0.002]], (t) => r * (1 + t * 0.5), { steps: 3 });
  else g.pen(STEM).box(0.006, len, 0.006, 0, { y });
};
const FULL = (y0: number, y1: number): LabelBox => ({ y0, y1, a: Math.PI });

/** rosto/estojo com corpo de plástico + tampa: usado em batom, rímel, gloss */
export const FORMS: Record<Shape, Form> = {
  /* ============================== beleza ============================== */
  splash: {
    dim: [0.075, 0.22, 0.05], asp: 1.0, art: 'print',
    build(g, w, h, d) {
      const fz = d / w;
      const bh = h * 0.8;
      vessel(g, [[0, 0], [w * 0.44, 0], [w * 0.5, 0.008], [w * 0.5, bh * 0.76], [w * 0.47, bh * 0.86], [w * 0.36, bh * 0.94], [w * 0.17, bh * 0.985], [w * 0.16, bh], [0, bh]], { sup: 2.6, fz, fill: 0.82, label: { y0: h * 0.1, y1: h * 0.56, w: w * 0.45 } });
      g.pen(C(0.25)).rev([[0, bh], [w * 0.21, bh], [w * 0.23, bh + 0.004], [w * 0.22, h - 0.006], [w * 0.19, h], [0, h]], {});
      if (g.q) {
        g.pen(GOLD).cyl(w * 0.235, 0.005, { y: bh + h * 0.02 });
        g.pen(O('#ffffff', 0.4, 0)).tube([[0, 0.012, 0], [0.002, h * 0.4, 0], [0, bh, 0]], 0.0018, { seg: 5, steps: 3 });
      }
    },
  },
  perfume: {
    dim: [0.09, 0.15, 0.055], asp: 1.5, art: 'lux',
    build(g, w, h, d) {
      const gh = h * 0.66;
      const lb: LabelBox = { y0: gh * 0.22, y1: gh * 0.72, w: w * 0.38 };
      if (g.q === 0) g.pen({ ...LIQ, liq: false, r: 0.14 }).box(w, gh, d, 0.012, { label: lb });
      else {
        g.gl((v) => v.pen(GLASS).box(w, gh, d, 0.013, { label: lb }));
        g.pen(LIQ).box(w * 0.82, gh * 0.72, d * 0.72, 0.009, { y: gh * 0.1 });
      }
      spray(g, gh, w * 0.2, h - gh, 'cube');
    },
  },
  pfRound: {
    dim: [0.1, 0.15, 0.06], asp: 1.25, art: 'lux',
    build(g, w, h) {
      const gh = h * 0.68;
      const pr: Prof = [];
      const n = 16;
      for (let i = 0; i <= n; i++) {
        const a = 0.28 + (i / n) * (Math.PI - 0.52);
        pr.push([Math.sin(a) * w * 0.5, gh * 0.5 - Math.cos(a) * gh * 0.52]);
      }
      const y0 = pr[0][1];
      vessel(g, [[0, 0], ...pr.map(([r, y]) => [r, y - y0] as [number, number]), [0, pr[n][1] - y0]], { fz: 0.58, fill: 0.76, label: { y0: gh * 0.28, y1: gh * 0.68, w: w * 0.3 } });
      if (g.q) for (const s of [-1, 1]) g.pen(GOLD).cyl(w * 0.1, 0.004, { x: s * w * 0.12, y: 0.0005, s: [1, 0.6, 0.6] });
      spray(g, pr[n][1] - y0, w * 0.17, h - (pr[n][1] - y0), 'ball');
    },
  },
  pfTall: {
    dim: [0.055, 0.19, 0.055], asp: 0.72, art: 'lux',
    build(g, w, h) {
      const gh = h * 0.7;
      const flute: Prof = [[0, 0], [w * 0.5, 0], [w * 0.5, gh * 0.06], [w * 0.4, gh * 0.12], [w * 0.4, gh * 0.9], [w * 0.47, gh * 0.95], [w * 0.47, gh], [0, gh]];
      vessel(g, flute, { sup: 6, fill: 0.85, label: { y0: gh * 0.24, y1: gh * 0.78, w: w * 0.36 } });
      if (g.q) {
        g.pen(GOLD).box(w * 0.98, 0.004, w * 0.98, 0.0015, { y: gh * 0.1 });
        g.pen(GOLD).box(w * 0.98, 0.004, w * 0.98, 0.0015, { y: gh * 0.92 });
      }
      spray(g, gh, w * 0.32, h - gh, 'cyl');
    },
  },
  pfHeart: {
    dim: [0.1, 0.15, 0.05], asp: 1.5, art: 'lux',
    build(g, w, h, d) {
      const gh = h * 0.72;
      cutVessel(g, fit(outline.heart([14, 26, 52][g.q]), w, gh), d, d * 0.42, { y0: gh * 0.4, y1: gh * 0.78, w: w * 0.32 });
      if (g.q) g.pen(GOLD).box(w * 0.34, 0.012, d * 0.9, 0.004);
      else g.pen(GOLD).box(w * 0.34, 0.012, d * 0.9, 0);
      spray(g, gh * 0.86, w * 0.15, h - gh * 0.86, 'crown');
    },
  },
  pfGem: {
    dim: [0.09, 0.16, 0.09], asp: 1.5, art: 'lux',
    build(g, w, h) {
      // diamante lapidado: facetas de verdade (7 lados, normais duras)
      const gh = h * 0.68;
      const y = [0, gh * 0.07, gh * 0.55, gh * 0.8, gh];
      const r = [w * 0.24, w * 0.3, w * 0.5, w * 0.44, w * 0.2];
      const N = 8;
      const facet = (v: GB, k: number, pen: Pen, y0k = 0) => {
        v.pen(pen);
        for (let j = y0k; j < 4; j++)
          for (let i = 0; i < N; i++) {
            const a0 = ((i + 0.5) / N) * TAU;
            const a1 = ((i + 1.5) / N) * TAU;
            const P = (a: number, q: number): [number, number, number] => [Math.sin(a) * r[q] * k, gh * 0.5 + (y[q] - gh * 0.5) * (k < 1 ? k * 0.96 : 1), Math.cos(a) * r[q] * k];
            quad(v, P(a0, j), P(a1, j), P(a1, j + 1), P(a0, j + 1));
          }
        const cap = (q: number, up: number) => {
          for (let i = 0; i < N; i++) {
            const a0 = ((i + 0.5) / N) * TAU;
            const a1 = ((i + 1.5) / N) * TAU;
            const yy = gh * 0.5 + (y[q] - gh * 0.5) * (k < 1 ? k * 0.96 : 1);
            const c: [number, number, number] = [0, yy, 0];
            const p: [number, number, number] = [Math.sin(a0) * r[q] * k, yy, Math.cos(a0) * r[q] * k];
            const s: [number, number, number] = [Math.sin(a1) * r[q] * k, yy, Math.cos(a1) * r[q] * k];
            if (up) tri(v, c, p, s);
            else tri(v, c, s, p);
          }
        };
        cap(0, 0);
        cap(4, 1);
      };
      if (g.q === 0) facet(g, 1, { ...LIQ, liq: false, r: 0.1 });
      else {
        g.gl((v) => facet(v, 1, GLASS));
        facet(g, 0.8, LIQ);
        g.pen(GOLD).box(w * 0.34, w * 0.2, 0.002, 0.0008, { y: gh * 0.6, z: w * 0.452, rx: -0.3, label: { y0: 0, y1: w * 0.2, w: w * 0.17 } });
      }
      spray(g, gh, w * 0.17, h - gh, 'cube');
    },
  },
  pfFlower: {
    dim: [0.105, 0.16, 0.05], asp: 1.3, art: 'lux',
    build(g, w, h, d) {
      const gh = h * 0.68;
      cutVessel(g, fit(outline.flower(6, [24, 36, 72][g.q]), w, gh), d, d * 0.4, { y0: gh * 0.32, y1: gh * 0.68, w: w * 0.24 });
      spray(g, gh * 0.97, w * 0.14, h - gh * 0.97, 'ball');
      if (g.q) for (let i = 0; i < 6; i++) g.pen(C(0.4)).ball(0.011, { x: Math.sin((i / 6) * TAU) * 0.015, y: h - 0.024, z: Math.cos((i / 6) * TAU) * 0.015, s: [1, 0.55, 1], seg: 0.7 });
    },
  },
  pfMoon: {
    dim: [0.105, 0.165, 0.05], asp: 0.9, art: 'lux',
    build(g, w, h, d) {
      const gh = h * 0.78;
      cutVessel(g, fit(outline.moon([16, 30, 56][g.q]), w, gh), d, d * 0.36, { y0: gh * 0.28, y1: gh * 0.68, w: w * 0.165, cx: -w * 0.29 });
      g.pen(C(0.2, 0.4)).cut(fit(outline.star(5, 0.5, g.q ? 3 : 1), w * 0.34, w * 0.34), 0.012, 0.003, { x: w * 0.2, y: gh * 0.4 });
      spray(g, gh * 0.985, w * 0.13, h - gh * 0.985, 'cyl');
      g.pen(GOLD).box(w * 0.4, 0.01, d * 0.9, 0.003);
    },
  },
  pfStar: {
    dim: [0.11, 0.16, 0.05], asp: 1.3, art: 'lux',
    build(g, w, h, d) {
      const gh = h * 0.72;
      cutVessel(g, fit(outline.star(5, 0.6, [1, 3, 5][g.q]), w, gh), d, d * 0.36, { y0: gh * 0.32, y1: gh * 0.62, w: w * 0.2 });
      spray(g, gh * 0.95, w * 0.13, h - gh * 0.95, 'ball');
    },
  },
  pfDrop: {
    dim: [0.075, 0.18, 0.075], asp: 1.3, art: 'lux',
    build(g, w, h) {
      const gh = h * 0.74;
      vessel(g, smooth([[0.0001, 0], [w * 0.3, 0.001], [w * 0.47, gh * 0.12], [w * 0.5, gh * 0.28], [w * 0.4, gh * 0.52], [w * 0.22, gh * 0.76], [w * 0.13, gh * 0.95], [w * 0.13, gh], [0, gh]], 5), { fill: 0.66, label: { y0: gh * 0.14, y1: gh * 0.42, a: 0.85 } });
      g.pen(GOLD).cyl(w * 0.17, 0.006, { y: gh });
      spray(g, gh + 0.004, w * 0.15, h - gh - 0.004, 'bow');
    },
  },
  pfBox: {
    dim: [0.085, 0.15, 0.06], asp: 0.57, art: 'box',
    build(g, w, h, d) {
      g.pen(B(0.4)).box(w, h, d, 0.0025, { label: { y0: 0, y1: h, w: w / 2, back: true } });
      if (g.q) g.pen(GOLD).box(w + 0.0012, 0.004, d + 0.0012, 0.0005, { y: h * 0.8 });
    },
  },
  lipstick: {
    dim: [0.034, 0.1, 0.034], art: 'none',
    build(g, w, h) {
      // aberto, com a bala cortada na diagonal
      g.pen(C(0.25, 0.3)).cyl(w * 0.5, h * 0.42, { sup: 5 });
      g.pen(GOLD).cyl(w * 0.4, h * 0.2, { y: h * 0.42 });
      g.pen(B(0.38)).rev([[w * 0.32, h * 0.62], [w * 0.32, h * 0.88], [w * 0.29, h * 0.96], [w * 0.18, h], [0, h]], { warp: ([x, y, z]) => [x, y > h * 0.8 ? y - (z / w + 0.32) * h * 0.22 : y, z] });
      if (g.q) g.pen(GOLD).cyl(w * 0.51, 0.004, { y: h * 0.38, sup: 5 });
    },
  },
  gloss: {
    dim: [0.03, 0.12, 0.03], asp: 0.36, art: 'print',
    build(g, w, h) {
      vessel(g, [[0, 0], [w * 0.42, 0], [w * 0.46, 0.003], [w * 0.46, h * 0.56], [w * 0.3, h * 0.6], [0, h * 0.6]], { sup: 4, fill: 0.95, wall: 0.8, label: { y0: h * 0.05, y1: h * 0.52, w: w * 0.34 } });
      g.pen(C(0.22, 0.3)).rev([[0, h * 0.6], [w * 0.47, h * 0.6], [w * 0.5, h * 0.62], [w * 0.44, h * 0.97], [w * 0.36, h], [0, h]], {});
    },
  },
  compact: {
    dim: [0.1, 0.075, 0.1], asp: 1, art: 'none',
    build(g, w, h) {
      // pó compacto aberto: base, pastilha com relevo e tampa com espelho
      const r = w * 0.48;
      g.pen(C(0.25, 0.2)).rev([[0, 0], [r * 0.94, 0], [r, 0.004], [r, 0.013], [r * 0.95, 0.015], [r * 0.82, 0.015], [r * 0.8, 0.011], [0, 0.011]], {});
      g.pen(B(0.85)).rev([[r * 0.8, 0.011], [r * 0.76, 0.0145], [0, 0.0155]], {});
      if (g.q) g.pen({ c: '#ffffff', r: 0.85, t: 1, k: 0.75 }).cut(fit(outline.heart(20), 0.03, 0.028), 0.002, 0.0008, { y: 0.0162, z: 0.014, rx: -Math.PI / 2 });
      // tampa aberta em pé, com o espelho encaixado do lado de dentro
      const lid = { y: 0.014 + 0.95 * r, z: -1.285 * r, rx: 1.25 };
      g.pen(C(0.25, 0.2)).rev([[0, 0], [r * 0.94, 0], [r, 0.003], [r, 0.009], [r * 0.95, 0.011], [r * 0.87, 0.011], [r * 0.86, 0.008], [0, 0.008]], lid);
      g.pen(O('#eef3f8', 0.04, 1)).rev([[r * 0.86, 0.0083], [0, 0.0087]], lid);
      if (g.q) g.pen(GOLD).box(0.02, 0.006, 0.006, 0.0015, { y: 0.004, z: r * 0.98 });
      void h;
    },
  },
  palette: {
    dim: [0.15, 0.1, 0.09], art: 'none',
    build(g, w, h, d) {
      // paleta de sombras aberta: 8 pastilhas + espelho
      g.pen(C(0.3, 0.15)).box(w, 0.014, d, 0.004);
      const cs = ['#ffffff', '#ffd9c8', '#f0a8a0', '#c86a8a', '#ffe6b0', '#d8a060', '#9a6a5a', '#6a3a4a'];
      for (let i = 0; i < (g.q ? 8 : 4); i++) {
        const n = g.q ? 4 : 2;
        const x = -w * 0.5 + ((i % n) + 0.5) * (w * 0.94 / n) + w * 0.03;
        g.pen({ c: cs[g.q ? i : i * 2 + 1], r: 0.7, t: 1, k: 0.85 }).box((w * 0.8) / n, 0.003, d * 0.36, 0.001, { x, y: 0.013, z: (i < n ? -1 : 1) * d * 0.21 });
      }
      g.pen(C(0.3, 0.15)).box(w, h * 0.86, 0.008, 0.003, { y: 0.008, z: -d / 2 - 0.004, rx: -0.24 });
      g.pen(O('#eef3f8', 0.04, 1)).box(w * 0.86, h * 0.7, 0.001, 0, { y: 0.018, z: -d / 2 + 0.0015, rx: -0.24 });
      if (g.q) {
        g.pen(GOLD).box(w * 0.2, 0.004, 0.004, 0.001, { y: 0.005, z: d / 2 });
        g.pen(O('#2a2a2a', 0.4)).box(w * 0.5, 0.003, 0.006, 0.001, { y: 0.0145, z: 0 });
      }
    },
  },
  mascara: {
    dim: [0.028, 0.15, 0.028], asp: 0.3, art: 'print',
    build(g, w, h) {
      g.pen(B(0.2, 0.9)).rev([[0, 0], [w * 0.4, 0], [w * 0.48, 0.004], [w * 0.5, h * 0.3], [w * 0.44, h * 0.56], [0, h * 0.56]], { label: { y0: h * 0.06, y1: h * 0.52, a: 1.1 } });
      g.pen(GOLD).cyl(w * 0.46, h * 0.035, { y: h * 0.56 });
      g.pen(C(0.2, 0.25)).rev([[w * 0.44, h * 0.595], [w * 0.5, h * 0.78], [w * 0.4, h * 0.97], [w * 0.26, h], [0, h]], {});
    },
  },
  polish: {
    dim: [0.044, 0.095, 0.044], asp: 1.2, art: 'print',
    build(g, w, h) {
      const gh = h * 0.48;
      vessel(g, smooth([[0.0001, 0], [w * 0.4, 0.0005], [w * 0.5, gh * 0.2], [w * 0.5, gh * 0.55], [w * 0.4, gh * 0.8], [w * 0.2, gh * 0.97], [0, gh]], 3), { fill: 0.86, wall: 0.88, liq: { c: '#ffffff', r: 0.16, t: 1 }, label: { y0: gh * 0.2, y1: gh * 0.62, a: 0.7 } });
      g.pen(C(0.3)).rev([[0, gh], [w * 0.27, gh], [w * 0.28, gh + 0.004], [w * 0.2, h * 0.97], [w * 0.14, h], [0, h]], {});
      if (g.q) g.pen(SILVER).cyl(w * 0.285, 0.0035, { y: gh + 0.003 });
    },
  },
  tube: {
    dim: [0.062, 0.17, 0.04], asp: 0.72, art: 'print',
    build(g, w, h, d) {
      const y0 = h * 0.13;
      g.pen(C(0.3)).rev([[0, 0], [w * 0.4, 0], [w * 0.43, 0.004], [w * 0.41, y0], [0, y0]], { fz: d / w * 1.05 });
      g.pen(B(0.32)).rev([[w * 0.38, y0], [w * 0.46, y0 + 0.006], [w * 0.46, h * 0.3], [w * 0.46, h * 0.5], [w * 0.46, h * 0.7], [w * 0.46, h * 0.86], [w * 0.46, h], [0, h]], {
        tol: 0.01,
        label: { y0: h * 0.2, y1: h * 0.84, w: w * 0.44 },
        warp: ([x, y, z]) => {
          const k = Math.min(1, Math.max(0, (y - y0) / (h - y0)));
          return [x * (1 + k * 0.1), y, z * (d / w) * (1 - Math.pow(k, 1.6) * 0.9)];
        },
      });
      if (g.q) for (let i = 0; i < 3; i++) g.pen({ c: '#dddddd', r: 0.35, t: 1 }).box(w * 0.99, 0.0016, 0.0052, 0.0006, { y: h - 0.004 - i * 0.004 });
    },
  },
  dropper: {
    dim: [0.05, 0.14, 0.05], asp: 1.15, art: 'print',
    build(g, w, h) {
      const gh = h * 0.6;
      vessel(g, [[0, 0], [w * 0.45, 0], [w * 0.5, 0.004], [w * 0.5, gh * 0.76], [w * 0.44, gh * 0.87], [w * 0.24, gh * 0.95], [w * 0.22, gh], [0, gh]], { fill: 0.74, label: { y0: gh * 0.14, y1: gh * 0.68, a: 1.0 } });
      g.pen(GOLD).cyl(w * 0.27, h * 0.1, { y: gh });
      g.pen(C(0.55)).rev(smooth([[w * 0.2, gh + h * 0.1], [w * 0.23, gh + h * 0.2], [w * 0.17, gh + h * 0.3], [w * 0.09, h * 0.985], [0, h]], 3), {});
      if (g.q) g.pen(O('#ffffff', 0.2)).cyl(0.0022, gh * 0.8, { y: gh * 0.18 });
    },
  },
  jar: {
    dim: [0.09, 0.068, 0.09], asp: 2.1, art: 'print',
    build(g, w, h) {
      g.pen(B(0.22)).rev([[0, 0], [w * 0.4, 0], [w * 0.46, 0.005], [w * 0.47, h * 0.3], [w * 0.47, h * 0.62], [0, h * 0.62]], { label: { y0: h * 0.09, y1: h * 0.58, a: 1.15 } });
      g.pen(C(0.25, 0.2)).rev([[0, h * 0.62], [w * 0.49, h * 0.62], [w * 0.5, h * 0.65], [w * 0.5, h * 0.92], [w * 0.47, h * 0.99], [w * 0.36, h], [0, h * 0.985]], {});
      if (g.q) {
        g.pen(GOLD).cyl(w * 0.503, 0.003, { y: h * 0.66 });
        if (g.q > 1) for (let i = 0; i < 30; i++) g.pen(C(0.3, 0.2)).box(0.0022, h * 0.2, 0.0022, 0.0004, { x: Math.sin((i / 30) * TAU) * w * 0.5, y: h * 0.71, z: Math.cos((i / 30) * TAU) * w * 0.5, ry: (i / 30) * TAU });
      }
    },
  },
  pump: {
    dim: [0.08, 0.25, 0.06], asp: 0.66, art: 'print',
    build(g, w, h, d) {
      const bh = h * 0.72;
      g.pen(B(0.28)).rev([[0, 0], [w * 0.46, 0], [w * 0.5, 0.008], [w * 0.5, bh * 0.82], [w * 0.44, bh * 0.93], [w * 0.2, bh], [0, bh]], { sup: 3.4, fz: d / w, label: { y0: bh * 0.12, y1: bh * 0.82, w: w * 0.42 } });
      g.pen(C(0.3)).cyl(w * 0.2, h * 0.07, { y: bh });
      g.pen(SILVER).cyl(w * 0.06, h * 0.12, { y: bh + h * 0.07 });
      // cabeça da válvula com bico
      g.pen(C(0.3)).rev([[0, 0], [w * 0.17, 0], [w * 0.18, 0.004], [w * 0.13, h * 0.055], [0, h * 0.06]], { y: h * 0.925 });
      g.pen(C(0.3)).tube([[0, h * 0.955, 0], [w * 0.28, h * 0.962, 0], [w * 0.44, h * 0.935, 0]], (t) => w * (0.085 - t * 0.03), { steps: g.q ? 5 : 2 });
    },
  },
  tub: {
    dim: [0.14, 0.18, 0.14], asp: 1.9, art: 'wrap',
    build(g, w, h) {
      g.pen(B(0.35)).rev([[0, 0], [w * 0.43, 0], [w * 0.47, 0.008], [w * 0.47, h * 0.1], [w * 0.47, h * 0.7], [w * 0.44, h * 0.78], [0, h * 0.78]], { label: { y0: h * 0.1, y1: h * 0.7, a: 1.55 } });
      g.pen(C(0.35)).rev([[0, h * 0.78], [w * 0.49, h * 0.78], [w * 0.5, h * 0.8], [w * 0.5, h * 0.96], [w * 0.47, h], [0, h * 0.99]], {});
      if (g.q) for (let i = 0; i < (g.q > 1 ? 36 : 14); i++) {
        const a = (i / (g.q > 1 ? 36 : 14)) * TAU;
        g.pen(C(0.4)).box(0.004, h * 0.14, 0.003, 0, { x: Math.sin(a) * w * 0.5, y: h * 0.81, z: Math.cos(a) * w * 0.5, ry: a });
      }
    },
  },
  pills: {
    dim: [0.06, 0.11, 0.06], asp: 1.25, art: 'wrap',
    build(g, w, h) {
      vessel(g, [[0, 0], [w * 0.44, 0], [w * 0.49, 0.004], [w * 0.49, h * 0.66], [w * 0.42, h * 0.74], [0, h * 0.74]], { fill: 0.7, wall: 0.88, liq: B(0.5), label: { y0: h * 0.1, y1: h * 0.62, a: 1.3 } });
      g.pen(C(0.35)).rev([[0, h * 0.74], [w * 0.45, h * 0.74], [w * 0.46, h * 0.76], [w * 0.46, h * 0.96], [w * 0.42, h], [0, h]], {});
      if (g.q > 1) for (let i = 0; i < 22; i++) g.pen(C(0.4)).box(0.002, h * 0.18, 0.002, 0, { x: Math.sin((i / 22) * TAU) * w * 0.46, y: h * 0.77, z: Math.cos((i / 22) * TAU) * w * 0.46, ry: (i / 22) * TAU });
    },
  },
  pouch: {
    dim: [0.18, 0.13, 0.08], asp: 1.6, art: 'bag',
    build(g, w, h, d) {
      g.pen(B(0.6)).box(w, h * 0.9, d, d * 0.42, { round: [1, 3, 5][g.q], label: { y0: h * 0.14, y1: h * 0.72, w: w * 0.36 }, warp: ([x, y, z]) => [x * (1 - 0.1 * (y / h)), y, z * (1.12 - 0.72 * Math.pow(y / (h * 0.9), 2.2))] });
      g.pen(GOLD).tube([[-w * 0.42, h * 0.86, 0], [0, h * 0.905, 0], [w * 0.42, h * 0.86, 0]], 0.004, { steps: g.q ? 6 : 2 });
      if (g.q) {
        g.pen(C(0.25, 0.8)).box(0.014, 0.034, 0.004, 0.0015, { x: w * 0.36, y: h * 0.62, z: 0.02, rz: 0.3 });
        g.pen(C(0.5)).tube([[-w * 0.46, h * 0.7, 0], [-w * 0.6, h * 0.45, 0.01], [-w * 0.47, h * 0.3, 0.012]], 0.0035, { steps: 5 });
      }
    },
  },
  brush: {
    dim: [0.06, 0.17, 0.06], art: 'none',
    build(g, w, h) {
      // kabuki: cabo curvo, virola dourada e cerdas fofas
      g.pen(C(0.28, 0.2)).rev(smooth([[0.0001, 0], [w * 0.2, 0.002], [w * 0.24, h * 0.12], [w * 0.15, h * 0.32], [w * 0.22, h * 0.46], [0, h * 0.47]], 4), {});
      g.pen(GOLD).rev([[w * 0.2, h * 0.44], [w * 0.29, h * 0.6], [0, h * 0.6]], {});
      g.pen(B(0.95)).rev(smooth([[w * 0.28, h * 0.59], [w * 0.44, h * 0.74], [w * 0.5, h * 0.86], [w * 0.38, h * 0.97], [0.0001, h]], 4), { warp: g.q ? ([x, y, z], a) => { const k = 1 + Math.sin(a * 13) * 0.045; return [x * k, y + Math.sin(a * 7) * 0.001, z * k]; } : undefined });
      if (g.q) g.pen({ c: '#fff6f0', r: 0.95 }).rev([[w * 0.36, h * 0.965], [w * 0.2, h * 0.997], [0, h * 1.004]], {});
    },
  },
  brushset: {
    dim: [0.12, 0.2, 0.06], art: 'none',
    build(g, w, h, d) {
      g.pen(B(0.5)).rev([[0, 0], [w * 0.36, 0], [w * 0.4, 0.006], [w * 0.4, h * 0.42], [w * 0.37, h * 0.42], [w * 0.36, h * 0.36], [0, h * 0.36]], { fz: 0.62, sup: 2.6 });
      if (g.q) g.pen(GOLD).rev([[w * 0.405, h * 0.3], [w * 0.405, h * 0.34]], { fz: 0.62, sup: 2.6 });
      for (let i = 0; i < 5; i++) {
        const x = (i - 2) * w * 0.15;
        const z = (i % 2 ? 1 : -1) * d * 0.09;
        const t = (i - 2) * -0.13;
        const l = h * (0.4 + (i % 3) * 0.05);
        g.pen(C(0.3, 0.2)).cyl(0.0042, l, { x, y: h * 0.3, z, rz: t });
        const px = x + Math.sin(-t) * l;
        const py = h * 0.3 + Math.cos(t) * l;
        g.pen(GOLD).cyl(0.006, h * 0.06, { x: px, y: py, z, rz: t });
        g.pen({ c: i % 2 ? '#ffffff' : '#ffb3d1', r: 0.95 }).ball(0.012 + (i % 2) * 0.003, { x: px + Math.sin(-t) * h * 0.05, y: py + h * 0.05, z, rz: t, s: [0.9, 1.35, 0.7], seg: 0.8 });
      }
    },
  },
  hairbrush: {
    dim: [0.075, 0.22, 0.045], art: 'none',
    build(g, w, h) {
      g.pen(B(0.3)).rev(smooth([[0.0001, 0], [w * 0.15, 0.003], [w * 0.17, h * 0.2], [w * 0.13, h * 0.38], [w * 0.3, h * 0.5], [w * 0.5, h * 0.68], [w * 0.46, h * 0.88], [w * 0.2, h * 0.99], [0.0001, h]], 4), { fz: 0.34 });
      g.pen(C(0.55)).rev(smooth([[0.0001, h * 0.5], [w * 0.36, h * 0.6], [w * 0.4, h * 0.74], [w * 0.26, h * 0.92], [0.0001, h * 0.95]], 3), { fz: 0.3, z: w * 0.11 });
      if (g.q) for (let r = 0; r < (g.q > 1 ? 9 : 5); r++) for (let k = -2; k <= 2; k++) {
        const y = h * (0.58 + (r / (g.q > 1 ? 9 : 5)) * 0.34);
        const hw = w * 0.3 * Math.sin(Math.min(1, ((y / h - 0.5) / 0.46)) * Math.PI * 0.9 + 0.12);
        g.pen(O('#5a4a68', 0.5)).box(0.0022, 0.0022, 0.02, 0, { x: (k / 2) * hw, y, z: w * 0.21 });
      }
    },
  },
  sponge: {
    dim: [0.06, 0.08, 0.06], art: 'none',
    build(g, w, h) {
      g.pen(B(0.95)).rev(smooth([[0.0001, 0], [w * 0.34, h * 0.04], [w * 0.5, h * 0.26], [w * 0.42, h * 0.5], [w * 0.24, h * 0.76], [w * 0.09, h * 0.95], [0.0001, h]], 4), {});
      if (g.q) g.pen({ c: '#ffffff', r: 0.95, t: 1, k: 0.55 }).rev([[w * 0.445, h * 0.13], [w * 0.503, h * 0.25], [w * 0.49, h * 0.36]], {});
    },
  },
  curler: {
    dim: [0.09, 0.12, 0.03], art: 'none',
    build(g, w, h) {
      for (const s of [-1, 1]) {
        g.pen(B(0.2, 0.8)).tube([[s * w * 0.3, h * 0.08, 0], [s * w * 0.1, h * 0.42, 0], [-s * w * 0.1, h * 0.62, 0], [-s * w * 0.16, h * 0.8, 0]], 0.0036, { steps: g.q ? 7 : 3 });
        g.pen(C(0.4)).tube([0, 1, 2, 3, 4, 5, 6].map((k) => [s * w * 0.33 + Math.sin((k / 6) * TAU) * w * 0.13, h * 0.12 + Math.cos((k / 6) * TAU) * w * 0.13, 0] as [number, number, number]), 0.0045, { steps: g.q ? 12 : 6 });
      }
      g.pen(B(0.2, 0.8)).box(w * 0.46, 0.012, 0.026, 0.004, { y: h * 0.8 });
      g.pen(C(0.5)).box(w * 0.42, 0.008, 0.022, 0.003, { y: h * 0.9 });
      g.pen(SILVER).cyl(0.007, 0.012, { y: h * 0.52, z: -0.006, rx: Math.PI / 2 });
    },
  },
  clips: {
    dim: [0.11, 0.15, 0.03], asp: 1, art: 'round',
    build(g, w, h) {
      g.pen(O('#fff6fb', 0.7)).box(w, h, 0.003, 0.001, { z: -0.008, label: { y0: h * 0.76, y1: h, w: w / 2 } });
      for (let i = 0; i < 4; i++) {
        const x = (i % 2 ? 1 : -1) * w * 0.23;
        const y = h * (i < 2 ? 0.18 : 0.52);
        const pn: Pen = { c: ['#ffffff', '#ffd3e6', '#c3a6ff', '#ffe27a'][i], r: 0.35, t: 1, k: 0.6 };
        for (const s of [-1, 1]) g.pen(pn).ball(0.015, { x: x + s * 0.014, y, z: 0.003, s: [1.1, 0.8, 0.45], rz: s * 0.25, seg: 0.8 });
        g.pen(GOLD).ball(0.0062, { x, y: y + 0.006, z: 0.007, seg: 0.8 });
      }
    },
  },
  hmirror: {
    dim: [0.09, 0.1, 0.05], asp: 1, art: 'none',
    build(g, w, h) {
      const r = w * 0.46;
      g.pen(B(0.25, 0.9)).rev([[0, 0], [r * 0.94, 0], [r, 0.003], [r, 0.01], [r * 0.9, 0.011], [0, 0.0095]], { y: h * 0.5, z: -0.004, rx: Math.PI / 2 - 0.16 });
      g.pen(O('#eef3f8', 0.03, 1)).rev([[r * 0.88, 0], [0, 0.0004]], { y: h * 0.5 - 0.0015, z: 0.0075, rx: Math.PI / 2 - 0.16 });
      g.pen(C(0.25, 0.6)).tube([[-w * 0.3, 0.003, 0.012], [0, 0.003, 0.02], [w * 0.3, 0.003, 0.012]], 0.003, { steps: 5 });
      if (g.q) for (let i = 0; i < 12; i++) g.pen(C(0.15, 0.6)).ball(0.0032, { x: Math.sin((i / 12) * TAU) * r * 0.95, y: h * 0.5 + Math.cos((i / 12) * TAU) * r * 0.94 - 0.003, z: 0.006 + Math.cos((i / 12) * TAU) * -0.0072, seg: 0.6 });
    },
  },
  giftbox: {
    dim: [0.22, 0.15, 0.16], asp: 1.2, art: 'round',
    build(g, w, h, d) {
      const bh = h * 0.72;
      g.pen(B(0.5)).box(w * 0.96, bh * 0.8, d * 0.96, 0.003, { label: { y0: bh * 0.12, y1: bh * 0.7, w: w * 0.19, cx: w * 0.24 } });
      g.pen(B(0.45)).box(w, bh * 0.3, d, 0.004, { y: bh * 0.7 });
      g.pen(C(0.3, 0.15)).box(w * 0.1, bh + 0.001, d + 0.002, 0.001, { x: -w * 0.08 });
      g.pen(C(0.3, 0.15)).box(w + 0.002, bh + 0.0005, d * 0.13, 0.001);
      for (const s of [-1, 1]) {
        // laço: duas alças gordinhas e duas pontas
        g.pen(C(0.3, 0.15)).tube([[0, 0, 0], [s * 0.02, 0.03, 0.004], [s * 0.05, 0.034, 0.002], [s * 0.048, 0.008, 0], [0, 0.002, 0]], g.q ? 0.0075 : 0.007, { x: -w * 0.08, y: bh, fz: 1.6, steps: g.q === 0 ? 4 : 9, seg: g.q === 0 ? 4 : undefined });
        if (g.q) g.pen(C(0.3, 0.15)).leaf(0.018, 0.055, 0.01, { x: -w * 0.08, y: bh + 0.004, z: 0.004, rz: s * -1.9, rx: 0.5, tip: 0.8 });
      }
      g.pen(C(0.3, 0.15)).ball(0.009, { x: -w * 0.08, y: bh - 0.002 });
    },
  },

  /* ============================== frutas ============================== */
  apple: {
    dim: [0.086, 0.08, 0.086], asp: 2, art: 's-apple', loose: true,
    build(g, w, h) {
      g.pen(B(0.24)).rev(smooth([[0.0001, h * 0.1], [w * 0.14, h * 0.02], [w * 0.34, h * 0.08], [w * 0.47, h * 0.36], [w * 0.5, h * 0.62], [w * 0.4, h * 0.9], [w * 0.22, h * 0.97], [w * 0.08, h * 0.9], [0.0001, h * 0.82]], 4), { label: FULL(0, h), warp: g.q ? ([x, y, z], a) => { const k = 1 + Math.cos(a * 5) * 0.02 * (1 - y / h); return [x * k, y, z * k]; } : undefined });
      stemTop(g, h * 0.84, h * 0.24);
      if (g.q) g.pen(LEAF).leaf(0.018, 0.034, 0.006, { x: 0.004, y: h * 0.95, rz: -1.15, rx: -0.3 });
    },
  },
  orange: {
    dim: [0.082, 0.08, 0.082], asp: 2, art: 's-citrus', loose: true,
    build(g, w, h) {
      g.pen(B(0.33)).ball(w * 0.5, { sy: h / w, label: FULL(0, h) });
      if (g.q) {
        g.pen(O('#6a8a3a', 0.7)).cut(fit(outline.star(5, 0.5, 1), 0.014, 0.014), 0.003, 0.001, { y: h - 0.0015, z: 0.007, rx: -Math.PI / 2 });
        g.pen(LEAF).leaf(0.018, 0.036, 0.008, { y: h - 0.003, rz: 1.2, rx: -0.2 });
      }
    },
  },
  lemon: {
    dim: [0.074, 0.054, 0.054], asp: 2, art: 's-citrus', loose: true,
    build(g, w, h) {
      g.pen(B(0.32)).rev(smooth([[0.0001, -w * 0.5], [h * 0.09, -w * 0.45], [h * 0.36, -w * 0.32], [h * 0.5, 0], [h * 0.36, w * 0.32], [h * 0.12, w * 0.43], [0.0001, w * 0.5]], 4), { y: h * 0.5, rz: Math.PI / 2, label: FULL(-w / 2, w / 2) });
    },
  },
  peach: {
    dim: [0.082, 0.076, 0.082], asp: 2, art: 's-peach', loose: true,
    build(g, w, h) {
      g.pen(B(0.85)).ball(w * 0.5, { sy: h / w, label: FULL(0, h), warp: ([x, y, z], a) => { const k = 1 - 0.09 * Math.exp(-Math.pow(a / 0.28, 2)); return [x * k, y - (Math.hypot(x, z) < w * 0.16 && y > h * 0.7 ? 0.006 : 0), z * k]; } });
      if (g.q) g.pen(LEAF).leaf(0.02, 0.044, 0.01, { y: h * 0.93, rz: -1.1, rx: -0.2 });
    },
  },
  pear: {
    dim: [0.08, 0.11, 0.08], asp: 1.8, art: 's-peach', loose: true,
    build(g, w, h) {
      g.pen(B(0.34)).rev(smooth([[0.0001, h * 0.05], [w * 0.2, 0], [w * 0.44, h * 0.14], [w * 0.5, h * 0.34], [w * 0.38, h * 0.58], [w * 0.22, h * 0.76], [w * 0.16, h * 0.9], [0.0001, h * 0.94]], 4), { label: FULL(0, h) });
      stemTop(g, h * 0.93, h * 0.12);
    },
  },
  banana: {
    dim: [0.2, 0.1, 0.17], art: 's-banana', loose: true, asp: 0.3,
    build(g, w, h) {
      // penca: duas camadas de bananas quinadas saindo da mesma coroa
      const L = g.q === 0 ? [[4, 0]] : [[5, 0], [4, 1]];
      const pt = (i: number, n: number, k: number, t: number): [number, number, number] => {
        const a = -0.72 + (i / (n - 1)) * 1.44 + k * 0.05;
        const r = t * w * (0.9 - k * 0.1);
        return [-w * 0.45 + Math.cos(a) * r, h * (0.2 + k * 0.3) + Math.sin(t * Math.PI * 0.92) * h * (0.34 - k * 0.06) - t * h * 0.02, Math.sin(a) * r * 0.7];
      };
      for (const [n, k] of L)
        for (let i = 0; i < n; i++) {
          g.pen(B(0.38)).tube([0, 0.16, 0.34, 0.55, 0.76, 0.92, 1].map((t) => pt(i, n, k, t)), (t) => (t < 0.16 ? 0.0055 + t * 0.075 : t > 0.86 ? Math.max(0.0035, 0.0175 * (1 - (t - 0.86) * 5.6)) : 0.0175), { seg: g.q === 0 ? 4 : 5, steps: [4, 7, 12][g.q], label: true });
          if (g.q) g.pen(O('#4a3a22', 0.8)).ball(0.0046, { x: pt(i, n, k, 1)[0], y: pt(i, n, k, 1)[1] - 0.004, z: pt(i, n, k, 1)[2], seg: 0.6 });
        }
      g.pen(O('#7a6a26', 0.75)).tube([[-w * 0.52, h * 0.62, 0], [-w * 0.46, h * 0.44, 0], [-w * 0.4, h * 0.3, 0]], (t) => 0.011 + t * 0.008, { steps: 3 });
    },
  },
  grape: {
    dim: [0.1, 0.075, 0.15], art: 'none', loose: true,
    build(g, w, h, d) {
      // cacho deitado
      if (g.q === 0) {
        for (const [z, r] of [[-0.3, 0.42], [0, 0.36], [0.3, 0.22]]) g.pen(B(0.2)).ball(w * r, { z: z * d, sy: 0.72, seg: 0.8 });
        return;
      }
      const rows = g.q === 1 ? [5, 5, 4, 3, 1] : [7, 7, 6, 5, 4, 2, 1];
      rows.forEach((n, r) => {
        const z = -d * 0.36 + (r / (rows.length - 1)) * d * 0.78;
        const R = (n / rows[0]) * w * 0.34;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + r * 0.7;
          const br = g.q === 1 ? 0.0155 : 0.0128;
          g.pen({ c: ['#ffffff', '#e0d0f0', '#c8b0e0'][(i + r) % 3], r: 0.18, t: 1 }).ball(br, { x: Math.cos(a) * R, y: h * 0.46 + Math.sin(a) * R * 0.8 - br, z, seg: g.q === 1 ? 0.75 : 0.62 });
        }
      });
      g.pen(STEM).tube([[0, h * 0.55, -d * 0.36], [0, h * 0.7, -d * 0.45], [0.01, h * 0.72, -d * 0.52]], 0.0035, { steps: 4 });
      g.pen(LEAF).leaf(0.05, 0.055, 0.02, { y: h * 0.86, z: -d * 0.4, rx: 1.35, ry: 0.5 });
    },
  },
  pineapple: {
    dim: [0.118, 0.33, 0.118], asp: 1.6, art: 's-pine', loose: true,
    build(g, w, h) {
      const bh = h * 0.58;
      // corpo oval (barrilzinho) com gomos em espiral saltados
      g.pen(B(0.42)).rev(smooth([[0.0001, 0], [w * 0.3, bh * 0.012], [w * 0.44, bh * 0.14], [w * 0.5, bh * 0.38], [w * 0.495, bh * 0.6], [w * 0.41, bh * 0.85], [w * 0.24, bh * 0.98], [0.0001, bh]], g.q > 1 ? 5 : 3), {
        label: FULL(0, bh), seg: g.q > 1 ? 1.5 : 1,
        warp: g.q ? ([x, y, z], a) => { const v = (y / bh) * 12; const k = 0.95 + 0.085 * Math.sqrt(Math.abs(Math.cos(a * 6.5 + v) * Math.cos(a * 6.5 - v))); return [x * k, y, z * k]; } : undefined,
      });
      // coroa cheia: folhas de fora caídas, as do meio em pé
      const rings = g.q === 0 ? [[6, 0.7, 0.3], [3, 0.2, 0.42]] : g.q === 1 ? [[8, 0.95, 0.27], [7, 0.55, 0.36], [4, 0.2, 0.43]] : [[10, 1.2, 0.22], [9, 0.85, 0.3], [8, 0.52, 0.37], [6, 0.26, 0.42], [3, 0.08, 0.44]];
      rings.forEach(([n, tilt, len], k) => {
        for (let i = 0; i < n; i++) g.pen(O(['#3a7d38', '#5aa04a', '#4a8f44', '#79b45a'][(i + k) % 4], 0.45)).leaf(0.026 - k * 0.002, h * len, h * 0.07 * (tilt + 0.25), { y: bh * (0.95 + k * 0.012), ry: ((i + k * 0.5) / n) * TAU, rx: tilt, tip: 0.04 });
      });
    },
  },
  melon: {
    dim: [0.25, 0.2, 0.2], asp: 1.6, art: 's-melon', loose: true,
    build(g, w, h) {
      g.pen(O('#ffffff', 0.3)).ball(h * 0.5, { y: h * 0.5, sy: w / h, x: w / 2, rz: Math.PI / 2, label: FULL(0, w), seg: 1.1 });
      if (g.q) g.pen(STEM).tube([[w * 0.49, h * 0.5, 0], [w * 0.52, h * 0.54, 0], [w * 0.53, h * 0.62, 0.01]], 0.004, { steps: 4 });
    },
  },
  berries: {
    dim: [0.13, 0.07, 0.1], asp: 1.6, art: 'round',
    build(g, w, h, d) {
      // caixinha transparente com morangos
      const n = g.q === 0 ? 4 : g.q === 1 ? 6 : 11;
      for (let i = 0; i < n; i++) {
        const x = ((i % 4) - 1.5) * w * 0.22;
        const z = (Math.floor(i / 4) - 1) * d * 0.28 + (g.q < 2 ? d * 0.13 : 0);
        g.pen(B(0.32)).rev(smooth([[0.0001, 0], [0.009, 0.007], [0.0155, 0.022], [0.012, 0.032], [0.0001, 0.034]], g.q > 1 ? 3 : 1), { x, y: h * 0.24 + (i % 3) * 0.004, z, rx: Math.sin(i * 7) * 0.9, rz: Math.cos(i * 5) * 0.9, seg: 0.9 });
        if (g.q) g.pen(LEAF).cut(fit(outline.star(5, 0.4, 1), 0.022, 0.022), 0.002, 0.0006, { x, y: h * 0.62 + (i % 3) * 0.004, z: z + 0.011, rx: -Math.PI / 2 });
      }
      if (g.q === 0) g.pen(B(0.25)).box(w, h * 0.62, d, 0);
      else g.gl((v) => v.pen(CLEAR).box(w, h, d, 0.008, { label: { y0: d * -0.22, y1: d * 0.22, w: w * 0.36, top: true } }));
    },
  },
  mango: {
    dim: [0.115, 0.075, 0.08], asp: 2, art: 's-peach', loose: true,
    build(g, w, h, d) {
      g.pen(B(0.35)).rev(smooth([[0.0001, -w * 0.5], [h * 0.3, -w * 0.42], [h * 0.5, -w * 0.12], [h * 0.46, w * 0.14], [h * 0.28, w * 0.4], [0.0001, w * 0.5]], 4), { y: h * 0.5, rz: Math.PI / 2, fz: d / h, label: FULL(-w / 2, w / 2), warp: ([x, y, z]) => [x + Math.pow(y / w, 2) * 0.02, y, z] });
      if (g.q) g.pen(STEM).ball(0.0045, { x: -w * 0.5, y: h * 0.5, seg: 0.6 });
    },
  },
  avocado: {
    dim: [0.08, 0.075, 0.12], asp: 2, art: 's-plain', loose: true,
    build(g, w, h, d) {
      g.pen(B(0.55)).rev(smooth([[0.0001, -d * 0.5], [w * 0.3, -d * 0.44], [w * 0.5, -d * 0.16], [w * 0.4, d * 0.18], [w * 0.2, d * 0.42], [0.0001, d * 0.5]], 4), { y: h * 0.5, rx: Math.PI / 2, label: FULL(-d / 2, d / 2) });
      g.pen(STEM).ball(0.005, { y: h * 0.45, z: d * 0.49, seg: 0.6 });
    },
  },

  /* ============================== verduras ============================== */
  tomato: {
    dim: [0.084, 0.068, 0.084], asp: 2, art: 's-apple', loose: true,
    build(g, w, h) {
      g.pen(B(0.16)).ball(w * 0.5, { sy: h / w, label: FULL(0, h), warp: ([x, y, z], a) => { const k = 1 + Math.cos(a * 5) * 0.03 * (y / h); const r = Math.hypot(x, z); return [x * k, y - (r < w * 0.2 && y > h * 0.6 ? (w * 0.2 - r) * 0.5 : 0), z * k]; } });
      if (g.q) for (let i = 0; i < 5; i++) g.pen(LEAF).leaf(0.012, 0.03, -0.008, { y: h * 0.9, ry: (i / 5) * TAU, rx: 1.45, tip: 0.05 });
      else g.pen(LEAF).box(0.03, 0.004, 0.03, 0, { y: h * 0.9 });
      stemTop(g, h * 0.88, h * 0.18, 0.003);
    },
  },
  carrot: {
    dim: [0.2, 0.042, 0.06], asp: 0.7, art: 's-root', loose: true,
    build(g, w, h) {
      const L = w * 0.78;
      g.pen(B(0.55)).rev(smooth([[0.0001, 0], [h * 0.1, L * 0.06], [h * 0.3, L * 0.45], [h * 0.46, L * 0.85], [h * 0.4, L * 0.97], [h * 0.12, L], [0.0001, L]], 4), { x: -w * 0.5, y: h * 0.5, rz: -Math.PI / 2, label: FULL(0, L), warp: ([x, y, z]) => { const k = 1 + Math.sin(y * 420) * 0.025; return [x * k + Math.sin(y * 18) * 0.002, y, z * k]; } });
      const n = g.q === 0 ? 2 : g.q === 1 ? 4 : 7;
      for (let i = 0; i < n; i++) g.pen(O(i % 2 ? '#5fb04a' : '#3f8a34', 0.6)).leaf(0.016, w * (0.24 + (i % 3) * 0.03), 0.012, { x: w * 0.26, y: h * 0.55, rz: -Math.PI / 2 + (i - (n - 1) / 2) * 0.16, rx: (i % 2 ? 1 : -1) * 0.7, wave: 0.002 });
    },
  },
  cucumber: {
    dim: [0.2, 0.046, 0.046], asp: 0.7, art: 's-root', loose: true,
    build(g, w, h) {
      g.pen(B(0.35)).rev(smooth([[0.0001, -w * 0.5], [h * 0.3, -w * 0.47], [h * 0.48, -w * 0.36], [h * 0.5, 0], [h * 0.46, w * 0.36], [h * 0.26, w * 0.47], [0.0001, w * 0.5]], 3), { y: h * 0.5, rz: Math.PI / 2, label: FULL(-w / 2, w / 2), warp: ([x, y, z], a) => { const k = 1 + Math.cos(a * 6) * 0.03; return [x * k + Math.pow(y / w, 2) * 0.03, y, z * k]; } });
      g.pen(O('#7ab04a', 0.7)).cyl(0.006, 0.012, { x: -w * 0.49, y: h * 0.5, rz: Math.PI / 2 });
    },
  },
  corn: {
    dim: [0.2, 0.055, 0.065], asp: 1, art: 's-corn', loose: true,
    build(g, w, h) {
      const L = w * 0.92;
      g.pen(B(0.35)).rev(smooth([[0.0001, 0], [h * 0.36, L * 0.05], [h * 0.42, L * 0.4], [h * 0.36, L * 0.75], [h * 0.14, L * 0.98], [0.0001, L]], 4), { x: -w * 0.44, y: h * 0.48, rz: -Math.PI / 2, label: FULL(0, L), warp: g.q > 1 ? ([x, y, z], a) => { const k = 1 + 0.05 * Math.abs(Math.cos(a * 6)) + 0.03 * Math.abs(Math.sin(y * 260)); return [x * k, y, z * k]; } : undefined });
      const n = g.q === 0 ? 2 : 5;
      for (let i = 0; i < n; i++) {
        const a = Math.PI + (i - (n - 1) / 2) * (g.q === 0 ? 1.8 : 0.85);
        g.pen(O(i % 2 ? '#9ac85a' : '#7ab04a', 0.65)).leaf(0.044, w * (0.62 + (i % 2) * 0.12), 0.026, { x: -w * 0.46, y: h * 0.48 + Math.cos(a) * h * 0.3, z: Math.sin(a) * h * 0.36, rz: -Math.PI / 2, rx: 0, ry: a, tip: 0.1 });
      }
      g.pen(O('#a8c878', 0.7)).cyl(0.009, 0.02, { x: -w * 0.42, y: h * 0.48, rz: Math.PI / 2 });
    },
  },
  eggplant: {
    dim: [0.18, 0.075, 0.075], asp: 1.2, art: 's-apple', loose: true,
    build(g, w, h) {
      const L = w * 0.86;
      g.pen(B(0.13)).rev(smooth([[0.0001, 0], [h * 0.36, L * 0.05], [h * 0.5, L * 0.3], [h * 0.38, L * 0.62], [h * 0.26, L * 0.88], [0.0001, L]], 4), { x: w * 0.5, y: h * 0.5, rz: Math.PI / 2, label: FULL(0, L), warp: ([x, y, z]) => [x + Math.pow(y / L, 2) * 0.014, y, z] });
      g.pen(LEAF).rev([[h * 0.29, L * 0.82], [h * 0.26, L * 0.93], [h * 0.1, L * 0.99], [0.0045, L * 1.1], [0, L * 1.1]], { x: w * 0.5, y: h * 0.5 + 0.012, rz: Math.PI / 2, warp: ([x, y, z], a) => [x, y < L * 0.86 ? y - Math.abs(Math.sin(a * 2.5)) * 0.016 : y, z] });
    },
  },
  potato: {
    dim: [0.1, 0.062, 0.07], asp: 1.6, art: 's-potato', loose: true,
    build(g, w, h, d) {
      g.pen(B(0.85)).ball(0.5, { s: [w, h, d], label: FULL(0, 1), warp: ([x, y, z]) => { const k = 1 + Math.sin(x * 7 + 1) * 0.07 + Math.sin(z * 9 + y * 5) * 0.06; return [x * k, y, z * k]; } });
    },
  },
  onion: {
    dim: [0.08, 0.085, 0.08], asp: 2, art: 's-onion', loose: true,
    build(g, w, h) {
      g.pen(B(0.3)).rev(smooth([[0.0001, h * 0.03], [w * 0.16, h * 0.02], [w * 0.44, h * 0.2], [w * 0.5, h * 0.4], [w * 0.36, h * 0.66], [w * 0.1, h * 0.84], [w * 0.05, h * 0.95], [0.0001, h]], 4), { label: FULL(0, h) });
      if (g.q) for (let i = 0; i < 6; i++) g.pen(O('#d8c8a0', 0.9)).box(0.0014, 0.01, 0.0014, 0, { x: Math.sin(i) * 0.005, y: -0.001, z: Math.cos(i) * 0.005, rx: Math.cos(i) * 0.7, rz: -Math.sin(i) * 0.7 });
    },
  },
  lettuce: {
    dim: [0.17, 0.12, 0.17], art: 'none', loose: true,
    build(g, w, h) {
      g.pen({ c: '#f4ffd8', r: 0.6, t: 1, k: 0.7 }).ball(w * 0.26, { y: h * 0.18, sy: 1, seg: 0.9 });
      const rings = g.q === 0 ? [[5, 1.0, 1, '#ffffff']] : [[7, 0.98, 1, '#c8e0a0'], [6, 0.62, 0.98, '#ffffff'], [5, 0.34, 0.9, '#f6ffd0']];
      for (const [n, tilt, k, c] of rings as [number, number, number, string][])
        for (let i = 0; i < n; i++) {
          // folha crespa: concha com borda ondulada
          const a = (i / n) * TAU + tilt * 2;
          const R = g.q === 0 ? 2 : g.q === 1 ? 3 : 6;
          const S = g.q === 0 ? 2 : g.q === 1 ? 5 : 10;
          g.pen({ c, r: 0.62, t: 1 });
          const P: [number, number, number][][] = [];
          for (let j = 0; j <= R; j++) {
            const row: [number, number, number][] = [];
            for (let s = 0; s <= S; s++) {
              const u = (s / S - 0.5) * 2;
              const t = (j / R) * (1 - 0.2 * u * u);
              const wv = g.q ? t * t * Math.sin(u * 8 + i * 2) * 0.0045 : 0;
              const x = u * w * 0.36 * Math.sin(t * 1.9 + 0.3) * k;
              const r = t * w * 0.5 * Math.sin(tilt) * k + (1 - u * u) * 0.022 * t + wv;
              const y = h * 0.04 + t * h * (0.35 + 0.62 * Math.cos(tilt)) * k + wv * 0.8;
              row.push([Math.cos(a) * x + Math.sin(a) * r, y, -Math.sin(a) * x + Math.cos(a) * r]);
            }
            P.push(row);
          }
          sheet(g, P);
        }
    },
  },
  broccoli: {
    dim: [0.12, 0.12, 0.12], art: 'none', loose: true,
    build(g, w, h) {
      g.pen(O('#a8cc78', 0.7)).rev([[0, 0], [w * 0.13, 0], [w * 0.14, h * 0.2], [w * 0.28, h * 0.5], [0, h * 0.5]], {});
      const n = g.q === 0 ? 3 : g.q === 1 ? 7 : 15;
      for (let i = 0; i < n; i++) {
        const a = i * 2.4;
        const r = Math.sqrt(i / n) * w * 0.34;
        const br = w * (g.q === 0 ? 0.28 : g.q === 1 ? 0.19 : 0.15);
        g.pen({ c: i % 2 ? '#ffffff' : '#d0e8c0', r: 0.9, t: 1 }).ball(br, { x: Math.cos(a) * r, y: h * 0.86 - (r * r) / w * 1.6 - br * 1.1, z: Math.sin(a) * r, sy: 0.85, seg: 0.62, warp: g.q ? ([x, y, z], q) => { const k = 1 + 0.12 * Math.sin(q * 5 + y * 190); return [x * k, y, z * k]; } : undefined });
      }
    },
  },
  pumpkin: {
    dim: [0.2, 0.15, 0.2], asp: 2, art: 's-pumpkin', loose: true,
    build(g, w, h) {
      g.pen(B(0.4)).ball(w * 0.5, { sy: (h * 0.88) / w, seg: 1.3, label: FULL(0, h * 0.88), warp: ([x, y, z], a) => { const k = 0.9 + 0.12 * Math.abs(Math.sin(a * (g.q === 0 ? 3 : 5))); const r = Math.hypot(x, z); return [x * k, y - (r < w * 0.18 ? (w * 0.18 - r) * (y > h * 0.4 ? 0.7 : -0.4) : 0), z * k]; } });
      g.pen(O('#8a9a4a', 0.8)).tube([[0, h * 0.72, 0], [0.004, h * 0.86, 0], [0.02, h * 0.98, 0.004]], (t) => 0.013 - t * 0.004, { steps: 4, seg: 5 });
    },
  },
  pepper: {
    dim: [0.08, 0.1, 0.08], asp: 2, art: 's-apple', loose: true,
    build(g, w, h) {
      g.pen(B(0.14)).rev(smooth([[0.0001, h * 0.05], [w * 0.2, 0], [w * 0.38, h * 0.12], [w * 0.48, h * 0.55], [w * 0.44, h * 0.8], [w * 0.2, h * 0.86], [0.0001, h * 0.78]], 4), { label: FULL(0, h), warp: ([x, y, z], a) => { const k = 0.93 + 0.1 * Math.abs(Math.cos(a * 2)); return [x * k, y, z * k]; } });
      g.pen(LEAF).tube([[0, h * 0.76, 0], [0, h * 0.88, 0], [0.012, h * 0.99, 0]], (t) => 0.0085 - t * 0.003, { steps: 4 });
    },
  },

  /* ============================== padaria ============================== */
  loaf: {
    dim: [0.22, 0.12, 0.12], asp: 1.9, art: 'window',
    build(g, w, h, d) {
      // pão de forma no saquinho com a ponta torcida
      g.pen(O('#d99a52', 0.8)).box(w * 0.78, h * 0.9, d * 0.86, h * 0.3, { x: -w * 0.07, warp: ([x, y, z]) => [x, y, z] });
      if (g.q) for (let i = 1; i < 8; i++) g.pen(O('#a8662e', 0.85)).cut(outline.rrect(d * 0.872, h * 0.906, h * 0.3), 0.0012, 0, { x: -w * 0.46 + i * w * 0.097, y: -h * 0.003, ry: Math.PI / 2 });
      const lb: LabelBox = { y0: h * 0.12, y1: h * 0.82, w: w * 0.3, cx: -w * 0.08 };
      if (g.q === 0) g.pen(O('#e6b878', 0.4)).box(w * 0.5, h * 0.92, d * 0.9, 0, { x: -w * 0.08, label: { ...lb, cx: 0, w: w * 0.25 } });
      else g.gl((v) => v.pen({ c: '#ffffff', r: 0.12, t: 1, k: 0.35 }).box(w * 0.84, h, d, h * 0.3, { x: -w * 0.07, label: { ...lb, cx: 0 } }));
      g.pen({ c: '#ffffff', r: 0.3, t: 1, k: 0.4 }).rev([[0.034, 0], [0.012, 0.024], [0.007, 0.032], [0.016, 0.052], [0, 0.05]], { x: w * 0.33, y: h * 0.44, rz: -Math.PI / 2, seg: 0.8 });
      g.pen(C(0.4)).box(0.008, 0.02, 0.02, 0.002, { x: w * 0.365, y: h * 0.36 });
    },
  },
  baguette: {
    dim: [0.28, 0.06, 0.075], asp: 0.5, art: 's-crust', loose: true,
    build(g, w, h, d) {
      g.pen(B(0.75)).rev(smooth([[0.0001, -w * 0.5], [h * 0.3, -w * 0.45], [h * 0.48, -w * 0.3], [h * 0.5, 0], [h * 0.48, w * 0.3], [h * 0.3, w * 0.45], [0.0001, w * 0.5]], 3), { y: h * 0.5, rz: Math.PI / 2, fz: d / h, label: FULL(-w / 2, w / 2), tol: 0.6 });
      if (g.q) for (let i = -2; i <= 2; i++) g.pen(O('#f6dca8', 0.9)).ball(0.02, { x: i * w * 0.155, y: h * 0.86, s: [1, 0.24, 0.42], ry: 0.7, seg: 0.8 });
    },
  },
  bun: {
    dim: [0.12, 0.055, 0.075], asp: 1.4, art: 's-crust', loose: true,
    build(g, w, h, d) {
      g.pen(B(0.75)).ball(0.5, { s: [w, h, d], label: FULL(0, 1), warp: ([x, y, z]) => [x, y < 0.2 ? 0.2 + (y - 0.2) * 0.4 : y, z] });
      if (g.q) g.pen(O('#f8e2b4', 0.9)).ball(0.5, { s: [w * 0.72, h * 0.2, d * 0.16], y: h * 0.84, seg: 0.8 });
    },
  },
  croissant: {
    dim: [0.14, 0.055, 0.09], art: 's-crust', asp: 0.8, loose: true,
    build(g, w, h, d) {
      const pts: [number, number, number][] = [];
      for (let i = 0; i <= 8; i++) {
        const a = -1.25 + (i / 8) * 2.5;
        pts.push([Math.sin(a) * w * 0.44, h * 0.44, -Math.cos(a) * d * 0.7 + d * 0.42]);
      }
      g.pen(B(0.6)).tube(pts, (t) => { const k = Math.sin(Math.min(1, Math.max(0, t)) * Math.PI); return h * (0.07 + 0.42 * Math.pow(k, 0.8)) * (g.q ? 1 + 0.13 * Math.abs(Math.sin(t * 22)) : 1); }, { steps: [6, 14, 34][g.q], seg: [5, 8, 14][g.q], label: true });
    },
  },
  cake: {
    dim: [0.2, 0.14, 0.2], asp: 2.6, art: 's-cake',
    build(g, w, h) {
      // bolo com furo no meio, calda escorrendo, no pratinho com tampa transparente
      g.pen(O('#ffffff', 0.4)).rev([[0, 0], [w * 0.4, 0], [w * 0.49, 0.008], [w * 0.5, 0.012], [w * 0.4, 0.01], [0, 0.01]], {});
      const R = w * 0.38;
      g.pen(B(0.85)).rev([[R * 0.28, 0.01], [R, 0.01], [R * 1.02, h * 0.3], [R * 0.93, h * 0.56], [R * 0.7, h * 0.66], [R * 0.42, h * 0.62], [R * 0.24, h * 0.48], [R * 0.24, 0.02]], { label: FULL(0, h * 0.66), tol: 0.6 });
      g.pen(C(0.16)).rev([[R * 0.985, h * 0.44], [R * 0.99, h * 0.52], [R * 0.72, h * 0.7], [R * 0.4, h * 0.65], [R * 0.21, h * 0.5]], { tol: 0.5, warp: ([x, y, z], a) => { const r = Math.hypot(x, z); const e = r > R * 0.9 ? -h * 0.12 * (0.5 + 0.5 * Math.sin(a * 6)) * (0.6 + 0.4 * Math.sin(a * 2.3)) : 0; const k = r > R * 0.9 ? 1.03 : 1; return [x * k, y + e, z * k]; } });
      if (g.q) {
        for (let i = 0; i < 9; i++) g.pen(O(['#ff5fa2', '#ffd34a', '#ffffff'][i % 3], 0.4)).box(0.003, 0.003, 0.011, 0.001, { x: Math.sin(i * 2.4) * R * 0.62, y: h * 0.685, z: Math.cos(i * 2.4) * R * 0.62, ry: i });
        g.gl((v) => v.pen(CLEAR).rev([[w * 0.46, 0.012], [w * 0.46, h * 0.66], [w * 0.4, h * 0.84], [w * 0.2, h * 0.93], [0, h * 0.94]], {}));
        g.gl((v) => v.pen(CLEAR).ball(0.011, { y: h * 0.93 }));
      }
    },
  },
  donut: {
    dim: [0.1, 0.04, 0.1], art: 'none', loose: true,
    build(g, w, h) {
      const ring = (r: number, t: number, y: number, k0: number, k1: number, warp?: RevOpts['warp']) => {
        const pr: Prof = [];
        const n = [4, 7, 12][g.q];
        for (let i = 0; i <= n; i++) {
          const a = k0 + (i / n) * (k1 - k0);
          pr.push([r - Math.cos(a) * t, y - Math.sin(a) * t * 0.9]);
        }
        g.rev(pr, { tol: 0.2, warp });
      };
      const R = w * 0.31;
      const T = w * 0.19;
      g.pen(O('#d99a4e', 0.75));
      ring(R, T, h * 0.44, 0, TAU);
      g.pen(B(0.2));
      ring(R, T * 1.05, h * 0.5, Math.PI + 0.12, TAU - 0.12, ([x, y, z], a) => [x, y - (y < h * 0.62 ? 0.0035 * (1 + Math.sin(a * 7)) : 0), z]);
      if (g.q) for (let i = 0; i < 14; i++) g.pen(O(['#ffffff', '#ffd34a', '#5ec8ff', '#5ee08a'][i % 4], 0.4)).box(0.0022, 0.0022, 0.008, 0.0007, { x: Math.sin(i * 2.4) * (R + Math.cos(i * 5) * T * 0.5), y: h * 0.5 + T * 0.85, z: Math.cos(i * 2.4) * (R + Math.cos(i * 5) * T * 0.5), ry: i * 1.3 });
    },
  },

  /* ============================== laticínios ============================== */
  carton: {
    dim: [0.08, 0.215, 0.08], asp: 0.48, art: 'box',
    build(g, w, h, d) {
      const bh = h * 0.74;
      const rh = h * 0.16;
      g.pen(O('#ffffff', 0.4)).box(w, bh, d, 0.002, { label: { y0: 0, y1: bh, w: w / 2, back: true } });
      // telhadinho dobrado + aba soldada + tampa de rosca
      const P = (x: number, y: number, z: number): [number, number, number] => [x, y, z];
      g.pen(C(0.4));
      quad(g, P(-w / 2, bh, d / 2), P(w / 2, bh, d / 2), P(w / 2, bh + rh, 0.004), P(-w / 2, bh + rh, 0.004));
      quad(g, P(w / 2, bh, -d / 2), P(-w / 2, bh, -d / 2), P(-w / 2, bh + rh, -0.004), P(w / 2, bh + rh, -0.004));
      g.pen(O('#eef2f6', 0.45));
      for (const s of [1, -1]) {
        const a = P((s * w) / 2, bh, (s * d) / 2);
        const b = P((s * w) / 2, bh, (-s * d) / 2);
        const c = P(s * w * 0.3, bh + rh * 0.75, 0);
        tri(g, a, b, c);
        tri(g, a, c, P((s * w) / 2, bh + rh, s * 0.004));
        tri(g, c, b, P((s * w) / 2, bh + rh, -s * 0.004));
      }
      g.pen(C(0.4)).box(w, h * 0.09, 0.008, 0.001, { y: bh + rh - 0.002 });
      g.pen(O('#ffffff', 0.35)).cyl(0.014, 0.013, { y: bh + rh * 0.42, z: d * 0.29, rx: 0.72 });
    },
  },
  yogurt: {
    dim: [0.075, 0.09, 0.075], asp: 1.6, art: 'wrap',
    build(g, w, h) {
      g.pen(B(0.35)).rev([[0, 0], [w * 0.32, 0], [w * 0.36, 0.004], [w * 0.45, h * 0.86], [w * 0.5, h * 0.88], [w * 0.5, h * 0.92], [0, h * 0.92]], { label: { y0: h * 0.08, y1: h * 0.82, a: 1.35 } });
      g.pen(O('#e8ecf2', 0.25, 0.9)).rev([[w * 0.51, h * 0.92], [w * 0.505, h * 0.945], [0, h * 0.95]], {});
      if (g.q) g.pen(O('#e8ecf2', 0.25, 0.9)).box(0.018, 0.0016, 0.016, 0.0006, { y: h * 0.925, z: w * 0.54, rx: 0.4 });
    },
  },
  cup: {
    dim: [0.075, 0.1, 0.075], asp: 1.7, art: 'wrap',
    build(g, w, h) {
      vessel(g, [[0, 0], [w * 0.36, 0], [w * 0.4, 0.004], [w * 0.46, h * 0.82], [w * 0.46, h * 0.86], [0, h * 0.86]], { fill: 0.94, wall: 0.93, liq: B(0.45), label: { y0: h * 0.2, y1: h * 0.7, a: 1.25 } });
      g.pen(C(0.35)).rev([[0, h * 0.86], [w * 0.49, h * 0.84], [w * 0.5, h * 0.87], [w * 0.5, h * 0.96], [w * 0.46, h], [0, h * 0.99]], {});
    },
  },
  cheese: {
    dim: [0.15, 0.075, 0.12], asp: 1.5, art: 's-cheese',
    build(g, w, h, d) {
      // cunha de queijo com furos e casca
      const n = [3, 6, 12][g.q];
      const pt = (i: number, y: number, k = 1): [number, number, number] => {
        const a = -0.52 + (i / n) * 1.04;
        return [-w * 0.48 + Math.cos(a) * w * 0.96 * k, y, Math.sin(a) * w * 0.96 * k * (d / w) * 1.02];
      };
      const tip: [number, number, number] = [-w * 0.48, 0, 0];
      g.pen(B(0.5));
      for (let i = 0; i < n; i++) {
        tri(g, [tip[0], h, 0], pt(i + 1, h), pt(i, h));
        tri(g, tip, pt(i, 0), pt(i + 1, 0));
      }
      quad(g, tip, pt(n, 0), pt(n, h), [tip[0], h, 0], true);
      quad(g, pt(0, 0), tip, [tip[0], h, 0], pt(0, h));
      g.pen(C(0.45));
      for (let i = 0; i < n; i++) quad(g, pt(i, 0, 1.012), pt(i, h, 1.012), pt(i + 1, h, 1.012), pt(i + 1, 0, 1.012));
      if (g.q) for (const [u, v, r] of [[0.3, 0.6, 0.011], [0.55, 0.35, 0.014], [0.78, 0.68, 0.009], [0.72, 0.25, 0.007], [0.44, 0.8, 0.006]]) {
        const e = pt(n, 0);
        const x = tip[0] + (e[0] - tip[0]) * u;
        const z = e[2] * u;
        g.pen({ c: '#c08a2a', r: 0.7, t: 1, k: 0.5 }).ball(r, { x, y: v * h - r * 0.2, z: z - 0.0005, s: [1, 1, 0.12], ry: -0.52 });
        g.pen({ c: '#c08a2a', r: 0.7, t: 1, k: 0.5 }).ball(r * 0.8, { x: tip[0] + w * 0.9 * u, y: h - 0.0012, z: (v - 0.5) * d * u * 0.7, s: [1, 0.12, 1] });
      }
    },
  },
  butter: {
    dim: [0.11, 0.05, 0.075], asp: 2.2, art: 'box',
    build(g, w, h, d) {
      g.pen(B(0.35)).box(w, h, d, 0.004, { label: { y0: 0, y1: h, w: w / 2, back: true } });
      g.pen(C(0.35)).box(w * 1.004, h * 0.16, d * 1.004, 0.002, { y: h * 0.86 });
    },
  },
  eggs: {
    dim: [0.2, 0.075, 0.11], asp: 1.8, art: 'round',
    build(g, w, h, d) {
      // bandeja de papelão aberta com os ovos à vista
      g.pen(B(0.9)).box(w, h * 0.42, d, 0.008);
      const nx = g.q === 0 ? 3 : 5;
      for (let i = 0; i < nx * 2; i++) {
        const x = ((i % nx) - (nx - 1) / 2) * w * (0.92 / nx);
        const z = (i < nx ? -1 : 1) * d * 0.23;
        g.pen(O(['#f6e2cc', '#e8bf98', '#fff4e6'][(i * 7) % 3], 0.45)).rev(smooth([[0.0001, 0], [0.0165, 0.014], [0.0185, 0.026], [0.013, 0.042], [0.0001, 0.05]], g.q > 1 ? 4 : 1), { x, y: h * 0.28, z, seg: 0.8 });
      }
      if (g.q) for (let i = 0; i < 4; i++) g.pen(B(0.9)).rev([[0.012, 0], [0.006, 0.018], [0, 0.02]], { x: (i - 1.5) * w * 0.185, y: h * 0.4, seg: 0.7 });
      g.pen(B(0.9)).box(w, h * 0.9, 0.006, 0.002, { y: h * 0.36, z: -d * 0.53, rx: -0.25, label: { y0: h * 0.1, y1: h * 0.82, w: w * 0.32 } });
    },
  },

  /* ============================== açougue e congelados ============================== */
  steak: {
    dim: [0.2, 0.05, 0.15], asp: 1.35, art: 's-steak',
    build(g, w, h, d) {
      const y = tray(g, w, h, d);
      const blob = (k: number): [number, number][] => {
        const n = [10, 20, 40][g.q];
        return Array.from({ length: n }, (_, i) => {
          const a = (i / n) * TAU;
          const r = 1 + 0.12 * Math.sin(a * 2 + 0.6) + 0.07 * Math.sin(a * 3 + 2);
          return [Math.cos(a) * r * w * 0.36 * k, Math.sin(a) * r * d * 0.34 * k] as [number, number];
        });
      };
      const lb: LabelBox = { y0: -d * 0.4, y1: d * 0.4, w: w * 0.42 };
      g.pen(O('#f6e2d2', 0.5)).cut(blob(1.05), h * 0.42, 0.006, { y: y + h * 0.23, rx: -Math.PI / 2 });
      g.pen(B(0.32)).cut(blob(1), h * 0.5, 0.008, { y: y + h * 0.27, rx: -Math.PI / 2, label: lb });
    },
  },
  roast: {
    dim: [0.2, 0.075, 0.15], asp: 2.1, art: 's-steak',
    build(g, w, h, d) {
      const y = tray(g, w, h * 0.7, d);
      // peça com a capa de gordura por cima
      g.pen(B(0.35)).box(w * 0.72, h * 0.6, d * 0.62, h * 0.24, { y, label: { y0: y, y1: y + h * 0.6, w: w * 0.36 }, warp: ([x, yy, z]) => [x, yy, z * (1 - 0.3 * Math.pow((x + w * 0.36) / (w * 0.72), 2))] });
      g.pen(O('#fbeedd', 0.45)).box(w * 0.74, h * 0.2, d * 0.6, h * 0.09, { y: y + h * 0.5, warp: ([x, yy, z]) => [x, yy + (g.q ? Math.sin(x * 90) * 0.0012 : 0), z * (1.03 - 0.3 * Math.pow((x + w * 0.36) / (w * 0.72), 2))] });
      if (g.q) for (let i = -1; i <= 1; i++) g.pen(O('#f2f0ea', 0.8)).tube([[i * w * 0.2, y, d * 0.3], [i * w * 0.2, y + h * 0.42, d * 0.32], [i * w * 0.2, y + h * 0.71, 0.01], [i * w * 0.2, y + h * 0.42, -d * 0.31]], 0.0018, { steps: 7, seg: 4 });
    },
  },
  drum: {
    dim: [0.2, 0.065, 0.15], asp: 1.6, art: 'none',
    build(g, w, h, d) {
      const y = tray(g, w, h * 0.8, d);
      for (let i = 0; i < 4; i++) {
        const s = i % 2 ? 1 : -1;
        const z = (i - 1.5) * d * 0.19;
        g.pen(B(0.35)).rev(smooth([[0.0001, 0], [0.018, 0.008], [0.023, 0.03], [0.014, 0.062], [0.007, 0.084], [0.0001, 0.086]], g.q > 1 ? 4 : 2), { x: s * w * 0.3, y: y + 0.022, z, rz: s * (Math.PI / 2), seg: 0.9 });
        g.pen(O('#f6ead8', 0.5)).tube([[s * w * 0.3 - s * 0.082, y + 0.022, z], [s * w * 0.3 - s * 0.1, y + 0.022, z]], 0.0045, { steps: 1, seg: 6 });
        g.pen(O('#f6ead8', 0.5)).ball(0.0075, { x: s * w * 0.3 - s * 0.103, y: y + 0.0145, z, seg: 0.7 });
      }
    },
  },
  sausage: {
    dim: [0.2, 0.055, 0.15], art: 'none',
    build(g, w, h, d) {
      const y = tray(g, w, h * 0.9, d);
      for (let i = 0; i < 4; i++) {
        const z = (i - 1.5) * d * 0.2;
        g.pen(B(0.22)).tube([[-w * 0.4, y + 0.018, z], [-w * 0.2, y + 0.016, z + 0.004], [w * 0.2, y + 0.016, z + 0.004], [w * 0.4, y + 0.018, z]], (t) => 0.0155 * Math.pow(Math.max(0.02, Math.sin(Math.PI * Math.min(0.985, Math.max(0.015, t)))), 0.22), { steps: [5, 9, 16][g.q] });
        if (g.q) for (const s of [-1, 1]) g.pen(O('#e8d8c0', 0.7)).ball(0.004, { x: s * w * 0.405, y: y + 0.014, z, seg: 0.6 });
      }
    },
  },
  mince: {
    dim: [0.18, 0.055, 0.14], asp: 1.3, art: 's-mince',
    build(g, w, h, d) {
      const y = tray(g, w, h * 0.9, d);
      g.pen(B(0.5)).box(w * 0.78, h * 0.62, d * 0.74, h * 0.26, { y, label: { y0: -d * 0.37, y1: d * 0.37, w: w * 0.39, top: true } });
      if (g.q) for (let i = 0; i < (g.q > 1 ? 26 : 10); i++) {
        const x = Math.sin(i * 12.3) * w * 0.3;
        const z = Math.cos(i * 7.7) * d * 0.27;
        g.pen({ c: i % 3 ? '#ffffff' : '#ffd8cc', r: 0.45, t: 1 }).tube([[x, y + h * 0.58, z], [x + 0.008, y + h * 0.69, z + 0.004], [x + 0.02, y + h * 0.6, z + 0.007 * Math.sin(i)]], 0.0036, { steps: 3, seg: 5 });
      }
    },
  },
  fish: {
    dim: [0.26, 0.05, 0.12], asp: 2.2, art: 's-fish',
    build(g, w, h, d) {
      // peixe inteiro deitado, com rabo, barbatanas e olho
      const y = tray(g, w, h * 0.7, d);
      const L = w * 0.78;
      g.pen(B(0.2)).rev(smooth([[0.0001, 0], [d * 0.14, L * 0.05], [d * 0.29, L * 0.24], [d * 0.3, L * 0.45], [d * 0.17, L * 0.75], [d * 0.07, L * 0.93], [0.0001, L * 0.95]], 4), { x: -w * 0.44, y: y + h * 0.36, rz: -Math.PI / 2, s: [0.55, 1, 1], label: { y0: 0, y1: L * 0.95, a: Math.PI } });
      const fin = (o: [number, number][], x: number, z: number, ry: number) => g.pen({ c: '#a8b8c8', r: 0.4, t: 1, k: 0.6 }).cut(o, 0.003, 0.001, { x, y: y + h * 0.36, z, rx: -Math.PI / 2, rz: ry });
      fin([[0, -0.006], [0.045, -0.032], [0.034, 0], [0.045, 0.032], [0, 0.006]], w * 0.27, 0, 0);
      fin([[-0.03, 0], [0.03, 0], [0.018, 0.02], [-0.008, 0.026]], -w * 0.1, -d * 0.27, 0);
      if (g.q) {
        fin([[-0.012, 0], [0.014, 0], [0.022, -0.02], [0.006, -0.018]], -w * 0.12, d * 0.27, 0);
        g.pen(O('#ffffff', 0.2)).ball(0.0062, { x: -w * 0.355, y: y + h * 0.56, z: -0.006, s: [1, 0.5, 1] });
        g.pen(O('#1a1a22', 0.1)).ball(0.0036, { x: -w * 0.355, y: y + h * 0.6, z: -0.006, s: [1, 0.6, 1], seg: 0.8 });
      }
    },
  },
  chicken: {
    dim: [0.2, 0.12, 0.15], asp: 1.5, art: 's-skin',
    build(g, w, h, d) {
      const y = tray(g, w, h * 0.4, d);
      // frango inteiro: corpo, peito, coxas cruzadas e asas
      g.pen(B(0.35)).ball(0.5, { s: [w * 0.68, h * 0.66, d * 0.66], y, label: FULL(0, 1), warp: ([x, yy, z]) => [x, yy, z * (1 - 0.35 * (x + 0.5)) * (1 + 0.1 * Math.cos(z * 6))] });
      for (const s of [-1, 1]) {
        g.pen(B(0.35)).tube([[-w * 0.08, y + h * 0.24, s * d * 0.28], [w * 0.16, y + h * 0.4, s * d * 0.25], [w * 0.34, y + h * 0.44, s * d * 0.09]], (t) => 0.026 * (1 - t * 0.72), { steps: [3, 6, 12][g.q] });
        g.pen(O('#f6ead8', 0.5)).ball(0.0085, { x: w * 0.355, y: y + h * 0.375, z: s * d * 0.08, seg: 0.7 });
        if (g.q) g.pen(B(0.35)).tube([[-w * 0.24, y + h * 0.38, s * d * 0.24], [-w * 0.1, y + h * 0.26, s * d * 0.38], [-w * 0.24, y + h * 0.16, s * d * 0.36]], (t) => 0.014 * (1 - t * 0.4), { steps: 6 });
      }
    },
  },
  icetub: {
    dim: [0.15, 0.11, 0.11], asp: 1.9, art: 'wrap',
    build(g, w, h, d) {
      g.pen(B(0.4)).rev([[0, 0], [w * 0.41, 0], [w * 0.44, 0.006], [w * 0.48, h * 0.8], [0, h * 0.8]], { sup: 3.6, fz: d / w, label: { y0: h * 0.06, y1: h * 0.76, w: w * 0.42 } });
      g.pen(C(0.35)).rev([[0, h * 0.8], [w * 0.5, h * 0.79], [w * 0.5, h * 0.92], [w * 0.47, h * 0.98], [w * 0.4, h], [0, h * 0.985]], { sup: 3.6, fz: d / w });
    },
  },
  frozenbox: {
    dim: [0.2, 0.055, 0.15], asp: 1.33, art: 'box', stack: 2,
    build(g, w, h, d) {
      g.pen(B(0.45)).box(w, h, d, 0.003, { label: { y0: -d / 2, y1: d / 2, w: w / 2, top: true } });
      if (g.q) g.pen(C(0.45)).box(w + 0.001, h * 0.3, d + 0.001, 0.002, { y: h * 0.12 });
    },
  },
  snack: {
    dim: [0.16, 0.22, 0.07], asp: 0.75, art: 'bag',
    build(g, w, h, d) {
      pillow(g, w, h, d, B(0.22), { y0: h * 0.05, y1: h * 0.95, w: w * 0.48 }, 0.0045);
      if (g.q) for (const y of [0, h - 0.012]) g.pen(C(0.3, 0.3)).box(w * 0.96, 0.012, 0.0045, 0.001, { y });
    },
  },

  /* ============================== mercearia ============================== */
  sack: {
    dim: [0.16, 0.24, 0.085], asp: 0.75, art: 'window',
    build(g, w, h, d) {
      // pacote de grãos: plástico com janela mostrando o grão
      pillow(g, w, h, d, O('#ffffff', 0.3), { y0: h * 0.03, y1: h * 0.95, w: w * 0.5, back: true }, 0.0025);
      if (g.q) for (const y of [0, h - 0.01]) g.pen(C(0.35)).box(w * 0.95, 0.01, 0.005, 0.001, { y });
    },
  },
  brick: {
    dim: [0.11, 0.17, 0.07], asp: 0.65, art: 'box',
    build(g, w, h, d) {
      // pacote de papel (farinha, açúcar, café): topo dobrado
      g.pen(B(0.65)).box(w, h * 0.9, d, 0.007, { label: { y0: 0, y1: h * 0.9, w: w / 2, back: true }, warp: g.q ? ([x, y, z]) => [x + Math.sin(y * 60) * 0.0008, y, z * (1 + 0.05 * Math.sin((y / h) * Math.PI))] : undefined });
      g.pen(B(0.7)).box(w * 0.96, h * 0.09, d * 0.5, 0.004, { y: h * 0.885, warp: ([x, y, z]) => [x, y, z * (y > h * 0.93 ? 0.5 : 1.6)] });
      if (g.q) g.pen(C(0.5)).box(w * 0.4, 0.004, d * 0.36, 0.001, { y: h * 0.972 });
    },
  },
  pasta: {
    dim: [0.14, 0.24, 0.07], asp: 0.7, art: 'window',
    build(g, w, h, d) {
      if (g.q === 0) {
        pillow(g, w, h, d, O('#ffffff', 0.3), { y0: h * 0.03, y1: h * 0.95, w: w * 0.5 }, 0.002);
        return;
      }
      // parafusinhos de verdade por trás do plástico
      const n = g.q === 1 ? 10 : 26;
      for (let i = 0; i < n; i++) {
        const x = Math.sin(i * 5.3) * w * 0.33;
        const y = h * 0.1 + ((i * 0.618) % 1) * h * 0.42;
        const r = Math.sin(i * 3.1) * 1.4;
        g.pen(O(i % 3 ? '#f2c860' : '#ffdf8a', 0.5)).box(0.028, 0.009, 0.007, 0.002, { x, y, z: d * 0.3, rz: r, warp: ([a, b, c]) => { const k = a * 170; return [a, 0.0045 + (b - 0.0045) * Math.cos(k) - c * Math.sin(k), (b - 0.0045) * Math.sin(k) + c * Math.cos(k)]; }, round: g.q });
      }
      g.pen(O('#eec05a', 0.6)).box(w * 0.86, h * 0.55, d * 0.5, 0.02, { y: h * 0.04 });
      g.gl((v) => pillow(v, w, h, d, CLEAR, { y0: h * 0.03, y1: h * 0.95, w: w * 0.5 }, 0.003));
      g.pen(C(0.35)).box(w * 0.95, 0.012, 0.005, 0.001, { y: h - 0.012 });
    },
  },
  can: {
    dim: [0.074, 0.11, 0.074], asp: 1.9, art: 'wrap',
    build(g, w, h) {
      g.pen(SILVER).rev([[0, 0.003], [w * 0.45, 0.003], [w * 0.475, 0], [w * 0.5, 0.003], [w * 0.5, 0.007], [w * 0.48, 0.01]], { tol: 0.5 });
      g.pen(O('#ffffff', 0.35)).rev(g.q > 1 ? [[w * 0.48, 0.01], [w * 0.48, h * 0.4], [w * 0.472, h * 0.44], [w * 0.48, h * 0.48], [w * 0.472, h * 0.52], [w * 0.48, h * 0.56], [w * 0.48, h - 0.01]] : [[w * 0.48, 0.01], [w * 0.48, h - 0.01]], { label: { y0: 0.008, y1: h - 0.008, a: 1.75, back: true } });
      g.pen(SILVER).rev([[w * 0.48, h - 0.01], [w * 0.5, h - 0.007], [w * 0.5, h - 0.001], [w * 0.475, h], [w * 0.45, h - 0.004], [0, h - 0.004]], { tol: 0.5 });
      if (g.q) {
        g.pen(SILVER).box(0.012, 0.0016, 0.026, 0.0006, { y: h - 0.0035, z: 0.006 });
        g.pen(SILVER).cyl(0.0036, 0.0022, { y: h - 0.0042, z: -0.004 });
      }
    },
  },
  tin: {
    dim: [0.13, 0.034, 0.09], asp: 1.4, art: 'box', stack: 3,
    build(g, w, h, d) {
      g.pen(SILVER).rev([[0, 0], [w * 0.47, 0], [w * 0.5, 0.003], [w * 0.49, 0.006], [w * 0.49, h - 0.006], [w * 0.5, h - 0.003], [w * 0.49, h], [w * 0.46, h - 0.002], [0, h - 0.002]], { sup: 3.6, fz: d / w, tol: 0.4 });
      g.pen(O('#ffffff', 0.3)).rev([[w * 0.45, h - 0.0018], [0, h - 0.0012]], { sup: 3.6, fz: d / w, label: { y0: -d * 0.46, y1: d * 0.46, w: w * 0.46, top: true } });
      if (g.q) g.pen(SILVER).tube([[-0.01, h, d * 0.25], [-0.008, h + 0.002, d * 0.36], [0.008, h + 0.002, d * 0.36], [0.01, h, d * 0.25]], 0.0018, { steps: 6, seg: 5 });
    },
  },
  oil: {
    dim: [0.08, 0.27, 0.065], asp: 0.75, art: 'print',
    build(g, w, h, d) {
      const bh = h * 0.9;
      vessel(g, smooth([[0.0001, 0], [w * 0.46, 0.002], [w * 0.5, 0.012], [w * 0.5, bh * 0.2], [w * 0.44, bh * 0.45], [w * 0.5, bh * 0.68], [w * 0.4, bh * 0.82], [w * 0.17, bh * 0.94], [w * 0.16, bh], [0, bh]], 3), { sup: 3, fz: d / w, fill: 0.84, wall: 0.92, label: { y0: bh * 0.1, y1: bh * 0.62, w: w * 0.42 } });
      g.pen(C(0.35)).cyl(w * 0.2, h * 0.1, { y: bh });
    },
  },
  cereal: {
    dim: [0.16, 0.24, 0.065], asp: 0.667, art: 'box',
    build(g, w, h, d) {
      g.pen(B(0.5)).box(w, h, d, 0.0022, { label: { y0: 0, y1: h, w: w / 2, back: true } });
      if (g.q) {
        g.pen({ c: '#e8e0d8', r: 0.6, t: 1, k: 0.6 }).box(w * 0.99, 0.0012, d * 0.45, 0, { y: h, z: d * 0.18 });
        g.pen(C(0.5)).box(w * 0.22, 0.0016, d * 0.3, 0, { y: h, z: d * 0.1 });
      }
    },
  },
  cookies: {
    dim: [0.2, 0.058, 0.058], asp: 2.6, art: 'wrap', stack: 2,
    build(g, w, h) {
      g.pen(B(0.25)).rev([[0, -w * 0.45], [h * 0.4, -w * 0.45], [h * 0.48, -w * 0.43], [h * 0.48, w * 0.43], [h * 0.4, w * 0.45], [0, w * 0.45]], { y: h * 0.5, rz: Math.PI / 2, ry: 0, warp: g.q ? ([x, y, z]) => [x * (1 + 0.012 * Math.sin(y * 480)), y, z * (1 + 0.012 * Math.sin(y * 480))] : undefined, tol: g.q ? 0.2 : 1 });
      g.pen(O('#ffffff', 0.3)).box(w * 0.86, h * 0.84, 0.002, 0.001, { y: h * 0.08, z: h * 0.4, warp: ([x, y, z]) => { const a = ((y - h * 0.5) / (h * 0.42)) * 0.95; return [x, h * 0.5 + Math.sin(a) * h * 0.492, z - h * 0.4 + Math.cos(a) * h * 0.492]; }, round: 2, label: { y0: h * 0.08, y1: h * 0.92, w: w * 0.43 } });
      for (const s of [-1, 1]) g.pen(C(0.25, 0.4)).rev([[h * 0.44, 0], [h * 0.16, 0.007], [0, 0.005]], { x: s * w * 0.45, y: h * 0.5, rz: -s * (Math.PI / 2), seg: 0.9 });
    },
  },
  choc: {
    dim: [0.15, 0.02, 0.075], asp: 2, art: 'box', stack: 4,
    build(g, w, h, d) {
      g.pen(B(0.4)).box(w * 0.86, h, d, 0.002, { x: -w * 0.05, label: { y0: -d / 2, y1: d / 2, w: w * 0.43, top: true } });
      g.pen(O('#e8d8b0', 0.2, 1)).box(w * 0.1, h * 0.86, d * 0.96, 0.002, { x: w * 0.42, y: h * 0.06 });
      if (g.q) for (let i = 0; i < 3; i++) g.pen(O('#6a3a20', 0.4)).box(w * 0.06, h * 0.7, d * 0.27, 0.003, { x: w * 0.47, y: h * 0.14, z: (i - 1) * d * 0.3 });
    },
  },
  jam: {
    dim: [0.075, 0.1, 0.075], asp: 1.3, art: 'print',
    build(g, w, h) {
      vessel(g, [[0, 0], [w * 0.4, 0], [w * 0.46, 0.006], [w * 0.47, h * 0.4], [w * 0.46, h * 0.68], [w * 0.38, h * 0.76], [w * 0.38, h * 0.8], [0, h * 0.8]], { fill: 0.92, wall: 0.92, label: { y0: h * 0.12, y1: h * 0.64, a: 1.0 } });
      // tampa com paninho xadrez franzido
      g.pen(C(0.7)).rev([[0, h * 0.99], [w * 0.4, h * 0.985], [w * 0.44, h * 0.93], [w * 0.43, h * 0.82], [w * 0.52, h * 0.74]].reverse() as Prof, { warp: ([x, y, z], a) => { const k = y < h * 0.8 ? 1 + 0.07 * Math.sin(a * 12) : 1; return [x * k, y, z * k]; }, tol: 0.5 });
      if (g.q) g.pen(GOLD).rev([[w * 0.44, h * 0.82], [w * 0.455, h * 0.835], [w * 0.44, h * 0.85]], { tol: 0.2 });
    },
  },

  /* ============================== bebidas ============================== */
  pet: {
    dim: [0.085, 0.3, 0.085], asp: 1.9, art: 'wrap',
    build(g, w, h) {
      const p: Prof = [[0, 0], [w * 0.36, 0], [w * 0.47, 0.012]];
      for (let i = 0; i < 4; i++) p.push([w * 0.5, h * (0.09 + i * 0.065)], [w * 0.465, h * (0.122 + i * 0.065)]);
      p.push([w * 0.5, h * 0.36], [w * 0.5, h * 0.58], [w * 0.46, h * 0.64], [w * 0.34, h * 0.78], [w * 0.17, h * 0.88], [w * 0.16, h * 0.93], [0, h * 0.93]);
      vessel(g, p, { fill: 0.9, wall: 0.93, liq: { ...LIQ, r: 0.05 } });
      g.pen(O('#ffffff', 0.3)).rev([[w * 0.507, h * 0.36], [w * 0.507, h * 0.57]], { label: { y0: h * 0.355, y1: h * 0.575, a: 1.55, back: true } });
      g.pen(C(0.4)).cyl(w * 0.19, h * 0.07, { y: h * 0.93 });
    },
  },
  soda: {
    dim: [0.095, 0.31, 0.095], asp: 1.9, art: 'wrap',
    build(g, w, h) {
      vessel(g, smooth([[0.0001, 0.006], [w * 0.34, 0], [w * 0.47, h * 0.05], [w * 0.5, h * 0.16], [w * 0.46, h * 0.3], [w * 0.47, h * 0.5], [w * 0.5, h * 0.62], [w * 0.4, h * 0.76], [w * 0.18, h * 0.89], [w * 0.15, h * 0.93], [0, h * 0.93]], 3), { fill: 0.86, wall: 0.93, warp: g.q ? ([x, y, z], a) => { const k = y < h * 0.06 ? 1 + 0.09 * Math.cos(a * 5) : 1; return [x * k, y, z * k]; } : undefined });
      g.pen(O('#ffffff', 0.28)).rev([[w * 0.485, h * 0.29], [w * 0.475, h * 0.38], [w * 0.488, h * 0.52]], { label: { y0: h * 0.285, y1: h * 0.525, a: 1.55, back: true } });
      g.pen(C(0.4)).cyl(w * 0.17, h * 0.07, { y: h * 0.93 });
      if (g.q > 1) for (let i = 0; i < 20; i++) g.pen(C(0.45)).box(0.0016, h * 0.05, 0.0016, 0, { x: Math.sin((i / 20) * TAU) * w * 0.17, y: h * 0.935, z: Math.cos((i / 20) * TAU) * w * 0.17, ry: (i / 20) * TAU });
    },
  },
  juice: {
    dim: [0.08, 0.26, 0.08], asp: 1.0, art: 'print',
    build(g, w, h) {
      vessel(g, [[0, 0], [w * 0.44, 0], [w * 0.49, 0.008], [w * 0.49, h * 0.52], [w * 0.45, h * 0.62], [w * 0.26, h * 0.76], [w * 0.19, h * 0.84], [w * 0.2, h * 0.92], [0, h * 0.92]], { fill: 0.86, wall: 0.9, label: { y0: h * 0.12, y1: h * 0.48, a: 1.15 } });
      g.pen(C(0.3, 0.4)).cyl(w * 0.24, h * 0.08, { y: h * 0.92 });
    },
  },
  tetra: {
    dim: [0.08, 0.2, 0.06], asp: 0.4, art: 'box',
    build(g, w, h, d) {
      g.pen(B(0.4)).box(w, h * 0.94, d, 0.002, { label: { y0: 0, y1: h * 0.94, w: w / 2, back: true } });
      g.pen(C(0.4)).cyl(0.012, h * 0.06, { y: h * 0.94, x: w * 0.18 });
    },
  },
  sodacan: {
    dim: [0.066, 0.12, 0.066], asp: 1.75, art: 'wrap',
    build(g, w, h) {
      g.pen(SILVER).rev([[0, 0.004], [w * 0.34, 0.004], [w * 0.38, 0], [w * 0.42, 0.004], [w * 0.49, h * 0.08]], { tol: 0.4 });
      g.pen(B(0.25)).rev([[w * 0.49, h * 0.08], [w * 0.5, h * 0.1], [w * 0.5, h * 0.88], [w * 0.47, h * 0.92]], { label: { y0: h * 0.09, y1: h * 0.89, a: 1.75, back: true } });
      g.pen(SILVER).rev([[w * 0.47, h * 0.92], [w * 0.4, h * 0.975], [w * 0.41, h], [w * 0.38, h], [w * 0.36, h * 0.98], [0, h * 0.98]], { tol: 0.4 });
      if (g.q) g.pen(O('#c8ccd4', 0.25, 1)).box(0.012, 0.0014, 0.024, 0.0005, { y: h * 0.985, z: 0.004 });
    },
  },

  /* ============================== limpeza ============================== */
  detergent: {
    dim: [0.075, 0.22, 0.05], asp: 1, art: 'print',
    build(g, w, h, d) {
      vessel(g, smooth([[0.0001, 0], [w * 0.44, 0.002], [w * 0.5, 0.012], [w * 0.48, h * 0.26], [w * 0.4, h * 0.44], [w * 0.44, h * 0.6], [w * 0.3, h * 0.72], [w * 0.16, h * 0.78], [0, h * 0.78]], 3), { sup: 2.5, fz: d / w, fill: 0.86, wall: 0.92, label: { y0: h * 0.07, y1: h * 0.4, w: w * 0.42 } });
      g.pen(C(0.4)).rev([[0, h * 0.78], [w * 0.21, h * 0.78], [w * 0.21, h * 0.85], [w * 0.1, h * 0.9], [w * 0.07, h * 0.97], [w * 0.09, h], [0, h]], { tol: 0.6 });
    },
  },
  softener: {
    dim: [0.13, 0.27, 0.075], asp: 1, art: 'print',
    build(g, w, h, d) {
      // garrafão com alça vazada
      g.pen(B(0.32)).rev(smooth([[0.0001, 0], [w * 0.47, 0.002], [w * 0.5, 0.014], [w * 0.48, h * 0.4], [w * 0.44, h * 0.56], [w * 0.26, h * 0.74], [w * 0.19, h * 0.84], [0, h * 0.84]], 3), { sup: 3, fz: d / w, label: { y0: h * 0.07, y1: h * 0.52, w: w * 0.42 }, warp: ([x, y, z]) => [x - (y > h * 0.52 ? (y - h * 0.52) * 0.24 : 0), y, z] });
      g.pen(B(0.32)).tube([[w * 0.0, h * 0.78, 0], [w * 0.26, h * 0.79, 0], [w * 0.41, h * 0.68, 0], [w * 0.42, h * 0.5, 0]], w * 0.085, { steps: [4, 8, 14][g.q] });
      g.pen(C(0.35)).rev([[0, h * 0.84], [w * 0.22, h * 0.84], [w * 0.23, h * 0.86], [w * 0.2, h * 0.98], [w * 0.17, h], [0, h]], { x: -w * 0.16 });
    },
  },
  cleaner: {
    dim: [0.085, 0.25, 0.06], asp: 0.85, art: 'print',
    build(g, w, h, d) {
      vessel(g, [[0, 0], [w * 0.46, 0], [w * 0.5, 0.008], [w * 0.5, h * 0.52], [w * 0.42, h * 0.58], [w * 0.42, h * 0.72], [w * 0.36, h * 0.8], [w * 0.2, h * 0.86], [0, h * 0.86]], { sup: 3.2, fz: d / w, fill: 0.8, wall: 0.93, label: { y0: h * 0.06, y1: h * 0.5, w: w * 0.44 } });
      g.pen(C(0.4)).cyl(w * 0.23, h * 0.14, { y: h * 0.86 });
      if (g.q) for (const y of [0.61, 0.655, 0.7]) g.pen(B(0.35)).rev([[w * 0.42, h * y], [w * 0.435, h * (y + 0.01)], [w * 0.42, h * (y + 0.02)]], { sup: 3.2, fz: d / w, tol: 0.2 });
    },
  },
  trigger: {
    dim: [0.1, 0.27, 0.06], asp: 0.85, art: 'print',
    build(g, w, h) {
      const r = w * 0.42;
      vessel(g, smooth([[0.0001, 0], [r * 0.95, 0.002], [r, 0.012], [r * 0.95, h * 0.3], [r * 0.72, h * 0.5], [r * 0.4, h * 0.64], [r * 0.34, h * 0.7], [0, h * 0.7]], 3), { sup: 2.6, fz: 0.66, fill: 0.78, wall: 0.93, label: { y0: h * 0.07, y1: h * 0.42, w: r * 0.86 } });
      g.pen(C(0.4)).cyl(r * 0.42, h * 0.07, { y: h * 0.7 });
      // cabeça da pistola, gatilho e bico
      g.pen(C(0.35)).box(w * 0.66, h * 0.11, 0.026, 0.008, { x: w * 0.02, y: h * 0.86 });
      g.pen(C(0.35)).box(0.024, h * 0.12, 0.022, 0.005, { y: h * 0.76 });
      g.pen(O('#ffffff', 0.35)).box(0.012, 0.02, 0.018, 0.003, { x: w * 0.38, y: h * 0.875 });
      g.pen(B(0.4)).tube([[w * 0.2, h * 0.87, 0], [w * 0.29, h * 0.8, 0], [w * 0.26, h * 0.7, 0]], 0.005, { steps: 4 });
    },
  },
  soapbar: {
    dim: [0.1, 0.04, 0.065], asp: 1.6, art: 'box', stack: 3,
    build(g, w, h, d) {
      g.pen(B(0.4)).box(w, h, d, 0.004, { label: { y0: -d / 2, y1: d / 2, w: w / 2, top: true } });
      if (g.q) for (const s of [-1, 1]) g.pen(C(0.4)).box(0.002, h * 0.7, d * 0.7, 0.0008, { x: (s * w) / 2, y: h * 0.15 });
    },
  },
  tp: {
    dim: [0.22, 0.23, 0.115], asp: 1.6, art: 'window',
    build(g, w, h, d) {
      // pacote com 4 rolos à vista
      for (const x of [-1, 1]) for (const y of [0, 1]) {
        g.pen(O('#fdfdfd', 0.95)).rev([[0.02, 0], [w * 0.235, 0], [w * 0.24, 0.004], [w * 0.24, h * 0.44], [w * 0.235, h * 0.45], [0.02, h * 0.45]], { x: x * w * 0.245, y: y * h * 0.47 + 0.004 });
        if (g.q && y) g.pen(O('#c8a070', 0.9)).rev([[0.02, h * 0.45], [0.018, h * 0.45], [0.018, h * 0.3]], { x: x * w * 0.245, y: h * 0.47 + 0.004 });
      }
      const lb: LabelBox = { y0: h * 0.2, y1: h * 0.8, w: w * 0.46 };
      if (g.q) g.gl((v) => v.pen({ c: '#ffffff', r: 0.12, t: 1, k: 0.35 }).box(w, h * 0.97, d, 0.03, { label: lb }));
      else g.pen(O('#eef2f8', 0.4)).box(w * 0.97, h * 0.93, d * 0.9, 0, { y: 0.004, label: { ...lb } });
      g.pen({ c: '#ffffff', r: 0.3, t: 1, k: 0.35 }).tube([[-w * 0.14, h * 0.95, 0], [0, h * 1.02, 0], [w * 0.14, h * 0.95, 0]], 0.006, { fz: 0.5, steps: 5 });
    },
  },
  scourer: {
    dim: [0.12, 0.06, 0.08], asp: 1.9, art: 'round', stack: 2,
    build(g, w, h, d) {
      // esponjas amarelas e verdes na cinta
      for (let i = 0; i < 2; i++) {
        g.pen(O('#ffd84a', 0.95)).box(w, h * 0.33, d, 0.006, { y: i * h * 0.5 });
        g.pen(O('#3f8a4a', 0.98)).box(w, h * 0.15, d, 0.004, { y: i * h * 0.5 + h * 0.33 });
      }
      g.pen(B(0.45)).box(w * 0.5, h * 1.01, d * 1.01, 0.002, { label: { y0: 0, y1: h, w: w * 0.25 } });
    },
  },
};

/* ------------------------------ peças retas ------------------------------ */
type P3 = [number, number, number];
/** triângulo de normal dura (a→b→c anti-horário visto de fora) */
function tri(g: GB, a: P3, b: P3, c: P3): void {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  g.push({ p: [...a, ...b, ...c], n: [...n, ...n, ...n], l: null, i: [0, 1, 2] }, {});
}
function quad(g: GB, a: P3, b: P3, c: P3, d: P3, flip = false): void {
  if (flip) {
    tri(g, a, b, c);
    tri(g, a, c, d);
    return;
  }
  tri(g, a, b, c);
  tri(g, a, c, d);
}
/** malha de pontos com frente e costas (folhas crespas) */
function sheet(g: GB, P: P3[][]): void {
  const R = P.length;
  const S = P[0].length;
  const p: number[] = [];
  const n: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j < R; j++)
    for (let s = 0; s < S; s++) {
      const a = P[Math.min(R - 1, j + 1)][s];
      const b = P[Math.max(0, j - 1)][s];
      const c = P[j][Math.min(S - 1, s + 1)];
      const d = P[j][Math.max(0, s - 1)];
      const u = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
      const v = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
      p.push(...P[j][s]);
      n.push(u[1] * v[2] - u[2] * v[1] || 1e-5, u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
    }
  for (let j = 0; j < R - 1; j++)
    for (let s = 0; s < S - 1; s++) {
      const a = j * S + s;
      idx.push(a, a + 1, a + S + 1, a, a + S + 1, a + S);
    }
  const c = R * S;
  const f = idx.length;
  for (let i = 0; i < c * 3; i++) {
    p.push(p[i]);
    n.push(-n[i]);
  }
  for (let i = 0; i < f; i += 3) idx.push(idx[i] + c, idx[i + 2] + c, idx[i + 1] + c);
  g.push({ p, n, l: null, i: idx }, {});
}

export const SHAPES = Object.keys(FORMS) as Shape[];
