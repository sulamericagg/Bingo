/* ============================================================
 *  ADESIVOS — DESENHO das camadas num canvas 2D. É a mesma função no editor, no caminhão e no caminhão dos outros:
 *  tudo é traçado (letras, emojis, adesivos, formas), nada depende do emoji ou da letra do aparelho.
 *    paint(ctx, W, H, camadas, { bg });      box(l, W, H) → { x, y, w, h, r } da camada, em pontos
 * ============================================================ */
import { COLORS, posOf, sizeOf, stretchOf, type Layer } from './data';
import { EMOJI } from './emoji';
import { cssFont, loadFont } from './fonts';
import { band, figure, shade, sticker, STICKER_W, texture } from './lib';

type X = CanvasRenderingContext2D;
let probe: X | null = null;
const meter = (): X => (probe ??= document.createElement('canvas').getContext('2d')!);

/* ------------------------------ emoji ------------------------------ */
interface Op {
  c: string;
  o: number;
  rule: CanvasFillRule;
  p: Path2D;
}
const emo = new Map<number, Op[]>();
function emoji(x: X, i: number, h: number): void {
  let L = emo.get(i);
  if (!L)
    emo.set(i, (L = (EMOJI[i] ?? []).map((s) => {
      const m = /^([^ !/]+)(?:\/([\d.]+))?([ !])/.exec(s)!;
      return { c: m[1], o: m[2] ? Number(m[2]) : 1, rule: m[3] === '!' ? 'evenodd' : 'nonzero', p: new Path2D(s.slice(m[0].length)) };
    })));
  const k = h / 32;
  const a = x.globalAlpha;
  x.scale(k, k);
  x.translate(-16, -16);
  for (const q of L) {
    x.globalAlpha = a * q.o;
    x.fillStyle = q.c;
    x.fill(q.p, q.rule);
  }
}

/* ------------------------------ texto ------------------------------ */
/** arco: quanto o texto dobra (graus no total) */
const BEND = [-150, -95, -45, 0, 45, 95, 150];
interface Word {
  w: number;
  /** meio da altura das maiúsculas, a partir da linha de base */
  mid: number;
  cap: number;
}
const words = new Map<string, Word>();
function word(l: Layer): Word {
  const k = `${l.i}|${l.t}`;
  let q = words.get(k);
  if (q) return q;
  const x = meter();
  x.font = cssFont(l.i, 100);
  const m = x.measureText('H');
  const cap = m.actualBoundingBoxAscent / 100;
  q = { w: x.measureText(l.t).width / 100, mid: cap / 2, cap };
  // só guarda depois que a letra certa chegou
  if (!loadFont(l.i)) {
    if (words.size > 300) words.clear();
    words.set(k, q);
  }
  return q;
}
function text(x: X, l: Layer, h: number): void {
  const q = word(l);
  const px = h;
  x.font = cssFont(l.i, px);
  x.textAlign = 'center';
  x.textBaseline = 'alphabetic';
  x.lineJoin = 'round';
  x.miterLimit = 2;
  const fill = shade(x, l, q.w * px, q.cap * px);
  const edge = l.e ? COLORS[l.d] : '';
  const lw = l.e * 0.032 * px;
  const put = (s: string, stroke: boolean) => {
    if (stroke) x.strokeText(s, 0, q.mid * px);
    else x.fillText(s, 0, q.mid * px);
  };
  const run = (stroke: boolean) => {
    if (l.b === 3) return put(l.t, stroke);
    // em arco: letra por letra, com o espaço certo entre pares
    const total = (BEND[l.b] * Math.PI) / 180;
    const R = (q.w * px) / total;
    let done = 0;
    const T = [...l.t];
    T.forEach((c, i) => {
      const w = x.measureText(T.slice(0, i + 1).join('')).width - done;
      const a = ((done + w / 2) / (q.w * px) - 0.5) * total;
      done += w;
      x.save();
      x.translate(Math.sin(a) * R, R * (1 - Math.cos(a)) - R * (1 - Math.cos(total / 2)) * 0.5);
      x.rotate(a);
      put(c, stroke);
      x.restore();
    });
  };
  if (edge) {
    x.strokeStyle = edge;
    x.lineWidth = lw * 2;
    run(true);
  }
  if (l.g === 6) {
    x.save();
    x.shadowColor = COLORS[l.c];
    x.shadowBlur = px * 0.22;
    x.fillStyle = COLORS[l.c];
    run(false);
    run(false);
    x.restore();
  }
  x.fillStyle = fill;
  run(false);
}

/* ------------------------------ caixa da camada ------------------------------ */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
}
/** centro, largura e altura sem girar, e giro (rad). Fundo, degradê e textura ocupam a superfície inteira */
export function box(l: Layer, W: number, H: number): Box {
  const h = sizeOf(l.s) * H;
  const k = stretchOf(l.w);
  const at = { x: posOf(l.x) * W, y: posOf(l.y) * H, r: (l.r / 256) * Math.PI * 2 };
  if (l.k === 'tex' || l.k === 'deg') return { x: W / 2, y: H / 2, w: W, h: H, r: 0 };
  if (l.k === 'txt') {
    const q = word(l);
    if (l.b === 3) return { ...at, w: (q.w * h + l.e * 0.064 * h) * k, h: h * 0.92 + l.e * 0.03 * h };
    const total = (Math.abs(BEND[l.b]) * Math.PI) / 180;
    const R = (q.w * h) / total;
    return { ...at, w: (2 * R * Math.sin(Math.min(Math.PI / 2, total / 2)) + h * 0.8) * k, h: R * (1 - Math.cos(total / 2)) + h };
  }
  if (l.k === 'fx') return { ...at, w: W * k, h };
  return { ...at, w: h * k * (l.k === 'adv' ? STICKER_W[l.i] ?? 1 : 1), h };
}

export interface PaintOpts {
  /** cor de fundo da peça; vazio = transparente */
  bg?: string;
  /** desenha só estas (o editor separa a que está na mão) */
  only?: (l: Layer) => boolean;
}
export function paint(x: X, W: number, H: number, L: readonly Layer[], o: PaintOpts = {}): void {
  x.save();
  x.beginPath();
  x.rect(0, 0, W, H);
  if (o.bg) {
    x.fillStyle = o.bg;
    x.fill();
  }
  for (const l of L) {
    if (o.only && !o.only(l)) continue;
    x.save();
    x.globalAlpha = (l.a + 1) / 8;
    if (l.k === 'tex') texture(x, l, W, H);
    else if (l.k === 'deg') {
      x.fillStyle = shade(x, l, W, H);
      x.fillRect(0, 0, W, H);
    } else {
      const b = box(l, W, H);
      const h = sizeOf(l.s) * H;
      x.translate(b.x, b.y);
      x.rotate(b.r);
      x.scale((l.m & 1 ? -1 : 1) * stretchOf(l.w), l.m & 2 ? -1 : 1);
      if (l.k === 'txt') text(x, l, h);
      else if (l.k === 'emo') emoji(x, l.i, h);
      else if (l.k === 'adv') sticker(x, l, h);
      else if (l.k === 'fig') figure(x, l, h);
      else band(x, l, W, h);
    }
    x.restore();
  }
  x.restore();
}
/** espera as letras que faltam. Nulo = pode desenhar já */
export function ready(L: readonly Layer[]): Promise<void> | null {
  const p = L.flatMap((l) => (l.k === 'txt' ? (loadFont(l.i) ?? []) : []));
  return p.length ? Promise.all(p).then(() => {}) : null;
}
