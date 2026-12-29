/* ============================================================
 *  ADESIVOS — FORMATO (só dados, sem tela nem three): camadas por superfície ⇄ código curto.
 *    const s = readSkin(look.skin);   s.s.barro.push(layer('txt', { t: 'FUI!' }));   look.skin = writeSkin(s);
 *  O mesmo código vai no save, na aparência pela rede e na troca com amigo. Tudo em inteiros pequenos, então
 *  ler e gravar de novo dá sempre o mesmo código. Dado estragado, comprido demais ou de versão nova vira "sem nada".
 *  REGRA: listas numeradas (cores, letras, emojis, adesivos…) só crescem no fim; mudar a ordem muda o caminhão dos outros.
 *  Bits: [versão '1'] lado inteiro:1 flap:1 n:4 { surf:4 igual:1 | n:5 { camada }×n }×n — base 64 de endereço.
 * ============================================================ */
import { SURFS, type Surf } from './surf';

export const KINDS = ['txt', 'emo', 'adv', 'fig', 'fx', 'deg', 'tex'] as const;
export type Kind = (typeof KINDS)[number];
export interface Layer {
  k: Kind;
  /** o que está escrito (só 'txt') */
  t: string;
  /** número na lista do tipo: letra, emoji, adesivo, forma, faixa, degradê ou textura */
  i: number;
  /** centro: 0..1023 = −0,25 … 1,25 da largura e da altura */
  x: number;
  y: number;
  /** tamanho 0..127 (sizeOf), esticado 0..31 (16 = normal), giro 0..255 (volta inteira) */
  s: number;
  w: number;
  r: number;
  /** espelho: 1 = deitado, 2 = em pé */
  m: number;
  /** cor e segunda cor (contorno, fim do degradê, fundo da textura): número em COLORS */
  c: number;
  d: number;
  /** grossura do contorno 0..7, opacidade 0..7 (7 = cheia), curva do texto 0..6 (3 = reto) */
  e: number;
  a: number;
  b: number;
  /** tinta: 0 lisa, 1 ouro, 2 cromo, 3 fogo, 4 gelo, 5 pôr do sol, 6 neon, 7 arco-íris */
  g: number;
}
export interface Skin {
  /** para-barro: 0 = um par, 1 = faixa inteira */
  flap: number;
  /** 1 = a lona da carreta vai de ponta a ponta; sem isto, só o meio */
  full?: number;
  s: Partial<Record<Surf, Layer[]>>;
}
export const MAX = { layers: 16, total: 60, text: 28, code: 2400 } as const;
/** quantos itens existem em cada lista (conferido por scripts/test-adesivos.mjs) */
export const COUNT: Record<Kind, number> = { txt: 12, emo: 64, adv: 44, fig: 20, fx: 16, deg: 8, tex: 16 };

/** 64 cores: 8 cinzas e 14 matizes em 4 tons (escuro, vivo, claro, pastel) */
export const COLORS = [
  '#ffffff', '#e8ecef', '#c1c8ce', '#8c949b', '#5a6168', '#34383d', '#1c1e21', '#0a0b0c',
  '#5e1210', '#c8231b', '#f2564a', '#f9b7ae', '#6b2408', '#e2521a', '#ff8648', '#ffcdab',
  '#6e4205', '#e8a01c', '#ffc94a', '#ffe9b0', '#6b5a05', '#f2d21e', '#ffea5c', '#fff7bd',
  '#3b5207', '#86b81c', '#b4dc4e', '#e0f2b0', '#0f4a22', '#249a45', '#5ccb78', '#bfeccb',
  '#0a4b48', '#14a097', '#54d3c8', '#b9efe9', '#0b4560', '#1b93c9', '#5cc3f0', '#bfe6f8',
  '#10286b', '#2358c9', '#5f92f5', '#c0d4fb', '#2c1a6e', '#5b3cc4', '#9478ee', '#d6cbfa',
  '#4c1260', '#9a2fbd', '#cb70e6', '#edc9f7', '#651040', '#d62a86', '#f771b4', '#fdc8e0',
  '#3a2313', '#7a4a26', '#b98350', '#e6ccac', '#33403a', '#5f7467', '#93a898', '#cfd9d0',
];

/** tamanho → altura em alturas da superfície */
export const sizeOf = (s: number): number => 0.05 * 80 ** (s / 127);
export const toSize = (h: number): number => clampI(Math.round((Math.log(h / 0.05) / Math.log(80)) * 127), 0, 127);
export const stretchOf = (w: number): number => 2 ** ((w - 16) / 8);
export const toStretch = (k: number): number => clampI(Math.round(16 + 8 * Math.log2(k)), 0, 31);
/** posição 0..1023 → fração da superfície */
export const posOf = (v: number): number => (v / 1023) * 1.5 - 0.25;
export const toPos = (f: number): number => clampI(Math.round(((f + 0.25) / 1.5) * 1023), 0, 1023);
export const clampI = (v: number, a: number, b: number): number => (v > a ? (v < b ? v | 0 : b) : a);

export const layer = (k: Kind, o: Partial<Layer> = {}): Layer => ({ k, t: '', i: 0, x: 512, y: 512, s: toSize(0.5), w: 16, r: 0, m: 0, c: 0, d: 7, e: 0, a: 7, b: 3, g: 0, ...o });
export const empty = (): Skin => ({ flap: 0, s: {} });

/* ------------------------------ letras ------------------------------ */
/** alfabeto dos textos: 7 bits por letra. Só cresce no fim */
export const CHARS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789ÁÀÂÃÉÊÍÓÔÕÚÜÇáàâãéêíóôõúüç!?.,:;-+/%&$#*()\'ÑñÈèËëÄäÖöß¡¿=ºª';
/** tira o que não dá para escrever e corta no tamanho */
export const cleanText = (s: string): string => [...s.normalize('NFC')].filter((c) => CHARS.includes(c)).slice(0, MAX.text).join('').replace(/ {2,}/g, ' ');

/* ------------------------------ bits ------------------------------ */
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
class Out {
  private a = 0;
  private n = 0;
  s = '';
  put(v: number, bits: number): void {
    for (let i = bits - 1; i >= 0; i--) {
      this.a = (this.a << 1) | ((v >> i) & 1);
      if (++this.n === 6) {
        this.s += B64[this.a];
        this.a = this.n = 0;
      }
    }
  }
  end(): string {
    if (this.n) this.put(0, 6 - this.n);
    return this.s;
  }
}
class In {
  private i = 0;
  constructor(private v: string) {}
  get(bits: number): number {
    let r = 0;
    for (let k = 0; k < bits; k++, this.i++) {
      const c = B64.indexOf(this.v[this.i / 6 | 0] ?? '');
      if (c < 0 || this.i / 6 >= this.v.length) throw new Error('fim');
      r = (r << 1) | ((c >> (5 - (this.i % 6))) & 1);
    }
    return r;
  }
}
/** campos que quase sempre estão no padrão custam 1 bit */
const OPT: [keyof Layer, number, number][] = [['w', 5, 16], ['r', 8, 0], ['m', 2, 0], ['e', 3, 0], ['a', 3, 7], ['g', 3, 0], ['b', 3, 3]];
function putLayer(o: Out, l: Layer): void {
  o.put(KINDS.indexOf(l.k), 3);
  o.put(l.i, l.k === 'txt' ? 4 : 7);
  if (l.k === 'txt') {
    const t = cleanText(l.t);
    o.put(t.length, 5);
    for (const c of t) o.put(CHARS.indexOf(c), 7);
  }
  o.put(l.x, 10);
  o.put(l.y, 10);
  o.put(l.s, 7);
  if (l.k !== 'emo') {
    o.put(l.c, 6);
    o.put(l.d, 6);
  }
  for (const [k, n, z] of OPT) {
    const v = l[k] as number;
    o.put(v === z ? 0 : 1, 1);
    if (v !== z) o.put(v, n);
  }
}
function getLayer(q: In): Layer | null {
  const k = KINDS[q.get(3)];
  if (!k) throw new Error('tipo');
  const l = layer(k, { i: q.get(k === 'txt' ? 4 : 7) });
  if (k === 'txt') {
    let t = '';
    for (let n = q.get(5); n > 0; n--) t += CHARS[q.get(7)] ?? '';
    l.t = cleanText(t);
  }
  l.x = q.get(10);
  l.y = q.get(10);
  l.s = q.get(7);
  if (k !== 'emo') {
    l.c = q.get(6);
    l.d = q.get(6);
  }
  for (const [f, n] of OPT) if (q.get(1)) (l as unknown as Record<string, number>)[f] = q.get(n);
  // de versão mais nova: item que ainda não existe aqui não aparece
  return l.i < COUNT[k] && (k !== 'txt' || l.t.trim()) ? l : null;
}

/* ------------------------------ espelho de um lado para o outro ------------------------------ */
export const OTHER: Partial<Record<Surf, Surf>> = { bauE: 'bauD', bauD: 'bauE', portaE: 'portaD', portaD: 'portaE' };
/** o mesmo desenho no outro lado do caminhão: troca frente por trás, e o texto continua legível */
export const mirrored = (L: Layer[]): Layer[] => L.map((l) => ({ ...l, x: 1023 - l.x, r: (256 - l.r) & 255, m: l.k === 'txt' ? l.m : l.m ^ 1 }));
const same = (a: Layer[], b: Layer[]): boolean => JSON.stringify(a) === JSON.stringify(b);

/* ------------------------------ código ------------------------------ */
export function writeSkin(k: Skin): string {
  const L = SURFS.filter((s) => k.s[s]?.length);
  if (!L.length && !k.flap && !k.full) return '';
  const o = new Out();
  o.put((k.flap & 1) | (k.full ? 2 : 0), 2);
  o.put(L.length, 4);
  for (const s of L) {
    const l = k.s[s]!.slice(0, MAX.layers);
    const q = OTHER[s];
    const twin = !!q && SURFS.indexOf(q) < SURFS.indexOf(s) && !!k.s[q]?.length && same(mirrored(k.s[q]!), l);
    o.put(SURFS.indexOf(s), 4);
    o.put(twin ? 1 : 0, 1);
    if (twin) continue;
    o.put(l.length, 5);
    for (const c of l) putLayer(o, c);
  }
  return '1' + o.end();
}
/** lê com desconfiança: nunca estoura, nunca passa dos limites */
export function readSkin(v: unknown): Skin {
  const k = empty();
  if (typeof v !== 'string' || v[0] !== '1' || v.length > MAX.code) return k;
  try {
    const q = new In(v.slice(1));
    const f = q.get(2);
    k.flap = f & 1;
    if (f & 2) k.full = 1;
    let total = 0;
    for (let n = q.get(4); n > 0; n--) {
      const s = SURFS[q.get(4)];
      if (!s) throw new Error('superfície');
      const o = OTHER[s];
      if (q.get(1)) {
        if (o && k.s[o]) k.s[s] = mirrored(k.s[o]!);
        continue;
      }
      const L: Layer[] = [];
      const c = q.get(5);
      if (c > MAX.layers || (total += c) > MAX.total) throw new Error('muitas');
      for (let i = 0; i < c; i++) {
        const l = getLayer(q);
        if (l) L.push(l);
      }
      if (L.length) k.s[s] = L;
    }
    return k;
  } catch {
    return empty();
  }
}

/* ------------------------------ troca com amigo ------------------------------ */
const sum = (s: string): string => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return B64[h & 63] + B64[(h >>> 6) & 63];
};
/** código para copiar e mandar: começa com OT e termina com dois sinais de conferência */
export const toCode = (k: Skin): string => {
  const s = writeSkin(k);
  return s ? `OT${s}${sum(s)}` : '';
};
/** acha o código no meio do que foi colado. Nulo = não é código, ou veio faltando pedaço */
export function fromCode(text: string): Skin | null {
  const m = /OT(1[\w-]{2,})/.exec(text.replace(/\s+/g, ''));
  if (!m) return null;
  const s = m[1].slice(0, -2);
  if (sum(s) !== m[1].slice(-2)) return null;
  const k = readSkin(s);
  return Object.keys(k.s).length || k.flap || k.full ? k : null;
}
