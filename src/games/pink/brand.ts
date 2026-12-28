/* ============================================================
 *  BLOOP PINK — a MARCA do jogo, num lugar só.
 *  Marca ORIGINAL (não imita marca, logo, pessoa ou embalagem reais).
 *  Para renomear: troque BRAND_NAME/BRAND_SHORT e, se quiser, o desenho de drawBrandLogo().
 * ============================================================ */
import { gameFont } from '../../i18n/font';

export const BRAND_NAME = 'Bloop Pink';
/** monograma do selo (uma letra) */
export const BRAND_SHORT = 'B';
/** "domínio" fictício do site da franquia */
export const brandSite = () => (MODE === 'grocery' ? 'bloop.mercado/central' : MODE === 'factory' ? 'bloop.fabrica/pedidos' : 'bloop.pink/franquia');

/** paleta da marca */
export const PINK = {
  rose: '#ff5fa2',
  deep: '#d63384',
  wine: '#7a1f4f',
  blush: '#ffd3e6',
  cream: '#fff4f8',
  gold: '#e8b86a',
  ink: '#3a0d2a',
};

export interface LogoOpts {
  /** só o selo (sem o nome) */
  badgeOnly?: boolean;
  /** texto claro (para fundo escuro) */
  light?: boolean;
  /** brilho/neon (placa acesa) */
  glow?: number;
  /** cor de destaque do selo */
  color?: string;
}

const TAU = Math.PI * 2;

/** selo: gota-bolha arredondada com um "B" e um coraçãozinho brilhando */
function badge(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, col: string, light: boolean): void {
  x.save();
  x.translate(cx, cy);
  // bolha (gota de cabeça para baixo, bem redonda)
  const g = x.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, col === PINK.rose ? '#ff8cc0' : '#ffffff');
  if (col !== PINK.rose) g.addColorStop(0.18, col);
  g.addColorStop(0.55, col);
  g.addColorStop(1, col === PINK.rose ? PINK.deep : col);
  x.fillStyle = g;
  x.beginPath();
  x.moveTo(0, -r * 1.08);
  x.bezierCurveTo(r * 0.7, -r * 1.0, r * 1.05, -r * 0.35, r * 1.0, r * 0.12);
  x.bezierCurveTo(r * 0.95, r * 0.75, r * 0.45, r * 1.02, 0, r * 1.02);
  x.bezierCurveTo(-r * 0.45, r * 1.02, -r * 0.95, r * 0.75, -r * 1.0, r * 0.12);
  x.bezierCurveTo(-r * 1.05, -r * 0.35, -r * 0.7, -r * 1.0, 0, -r * 1.08);
  x.closePath();
  x.fill();
  x.lineWidth = Math.max(1, r * 0.08);
  x.strokeStyle = light ? 'rgba(255,255,255,.85)' : themed(PINK.wine);
  x.stroke();
  // brilho
  x.fillStyle = 'rgba(255,255,255,.45)';
  x.beginPath();
  x.ellipse(-r * 0.42, -r * 0.5, r * 0.22, r * 0.12, -0.7, 0, TAU);
  x.fill();
  // monograma
  x.fillStyle = '#fff';
  x.font = gameFont(700, Math.round(r * 1.25));
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(BRAND_SHORT, -r * 0.04, r * 0.1);
  // coraçãozinho
  const hx = r * 0.62;
  const hy = -r * 0.62;
  const hs = r * 0.26;
  x.fillStyle = PINK.gold;
  x.beginPath();
  x.moveTo(hx, hy + hs * 0.9);
  x.bezierCurveTo(hx - hs * 1.3, hy, hx - hs * 0.6, hy - hs * 0.9, hx, hy - hs * 0.25);
  x.bezierCurveTo(hx + hs * 0.6, hy - hs * 0.9, hx + hs * 1.3, hy, hx, hy + hs * 0.9);
  x.fill();
  x.restore();
}

/**
 * Desenha o logo com o centro em (cx, cy) e altura h. Devolve a largura usada.
 * Selo à esquerda + nome em duas pesagens ("Bloop" fino, "Pink" forte).
 */
/** Mercadinho usa a mesma família de marca, em verde */
type BrandMode = 'beauty' | 'grocery' | 'factory';
let MODE: BrandMode = 'beauty';
export function setBrandMode(m: BrandMode): void {
  MODE = m;
}
export type Theme = 'shop' | 'grocery' | 'factory';
/** cada jogo tem a sua cor: o rosa do desenho original vira o matiz do jogo (loja = como está) */
const HUE: Record<Theme, number> = { shop: -1, grocery: 128, factory: 210 };
let THEME: Theme = 'shop';
export function setTheme(m: Theme): void {
  THEME = m;
}
export const theme = (): Theme => THEME;
const memo = new Map<string, string>();
/** cor do tema: só o que é rosa muda (o resto volta igual) */
export function themed(hex: string, m: Theme = THEME): string {
  if (HUE[m] < 0) return hex;
  const key = m + hex;
  const got = memo.get(key);
  if (got) return got;
  const h6 = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, '$&$&') : hex;
  const n = parseInt(h6.slice(1, 7), 16);
  const c = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  const mx = Math.max(...c);
  const mn = Math.min(...c);
  const d = mx - mn;
  let out = hex;
  if (d > 0.01) {
    const l = (mx + mn) / 2;
    const sat = d / (1 - Math.abs(2 * l - 1) || 1);
    const h = 60 * (mx === c[0] ? ((c[1] - c[2]) / d + 6) % 6 : mx === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4);
    if (h > 311 && h < 351) {
      // verde e azul "gritam" mais que o rosa: um pouco menos de cor e mais escuro no meio da escala
      const s2 = Math.min(1, sat) * (m === 'grocery' ? 0.5 : 0.7);
      const l2 = l > 0.8 ? l : l * (m === 'grocery' ? 0.68 : 0.86);
      const f = (k: number) => {
        const q = (k + HUE[m] / 30) % 12;
        return Math.round((l2 - s2 * Math.min(l2, 1 - l2) * Math.max(-1, Math.min(q - 3, 9 - q, 1))) * 255);
      };
      out = '#' + [f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('');
    }
  }
  memo.set(key, out);
  return out;
}
/** estamos no Mercadinho? (cores e placas verdes) */
export const isGrocery = (): boolean => MODE === 'grocery';
export const brandName = () => (MODE === 'grocery' ? 'Bloop Mercadinho' : MODE === 'factory' ? 'Bloop Fábrica' : BRAND_NAME);
export function drawBrandLogo(x: CanvasRenderingContext2D, cx: number, cy: number, h: number, o: LogoOpts = {}): number {
  const gro = MODE === 'grocery';
  const col = o.color ?? (gro ? '#4cb050' : MODE === 'factory' ? '#3f86d8' : PINK.rose);
  const light = !!o.light;
  const r = h * 0.42;
  if (o.badgeOnly) {
    if (o.glow) {
      x.save();
      x.shadowColor = col;
      x.shadowBlur = h * 0.4 * o.glow;
      badge(x, cx, cy, r, col, light);
      x.restore();
    }
    badge(x, cx, cy, r, col, light);
    return r * 2;
  }
  const name = brandName();
  const parts = name.split(' ');
  const a = parts[0] ?? name;
  const b = parts.slice(1).join(' ');
  const fa = gameFont(500, Math.round(h * 0.56));
  const fb = gameFont(700, Math.round(h * 0.62));
  x.font = fa;
  const wa = x.measureText(a + (b ? ' ' : '')).width;
  x.font = fb;
  const wb = b ? x.measureText(b).width : 0;
  const total = r * 2 + h * 0.18 + wa + wb;
  const left = cx - total / 2;
  x.save();
  if (o.glow) {
    x.shadowColor = col;
    x.shadowBlur = h * 0.35 * o.glow;
  }
  badge(x, left + r, cy, r, col, light);
  x.textBaseline = 'middle';
  x.textAlign = 'left';
  const tx = left + r * 2 + h * 0.18;
  x.font = fa;
  x.fillStyle = light ? '#ffffff' : PINK.ink;
  x.fillText(a + (b ? ' ' : ''), tx, cy + h * 0.04);
  if (b) {
    x.font = fb;
    const g = x.createLinearGradient(0, cy - h * 0.3, 0, cy + h * 0.3);
    g.addColorStop(0, light ? (gro ? '#d8f8c8' : themed('#ffd3e6')) : gro ? '#6ad06a' : themed('#ff74b0'));
    g.addColorStop(1, light ? (gro ? '#8fd16a' : themed('#ff8cc0')) : gro ? '#2f8a3a' : themed(PINK.deep));
    x.fillStyle = g;
    x.fillText(b, tx + wa, cy + h * 0.04);
  }
  x.restore();
  return total;
}

/** logo inteiro, sempre: diminui se o nome (Bloop Mercadinho) não couber na largura */
export function fitLogo(x: CanvasRenderingContext2D, cx: number, cy: number, h: number, maxW: number, o: LogoOpts = {}): void {
  x.save();
  x.globalAlpha = 0;
  const w = drawBrandLogo(x, -9999, -9999, h, { ...o, glow: 0 });
  x.restore();
  drawBrandLogo(x, cx, cy, w > maxW ? (h * maxW) / w : h, o);
}

/** canvas pronto do logo (placas, sacolas, caixas). Retângulo transparente com o logo centralizado. */
export function brandCanvas(w: number, h: number, o: LogoOpts & { bg?: string } = {}): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d')!;
  if (o.bg) {
    x.fillStyle = o.bg;
    x.fillRect(0, 0, w, h);
  }
  fitLogo(x, w / 2, h / 2, Math.min(h * 0.7, w / 4.6), w * 0.94, o);
  return c;
}
