/* ============================================================
 *  ADESIVOS — o que se pode escrever num caminhão que os outros veem (há crianças jogando).
 *  Usa o filtro do bate-papo (shared/moderation) e é mais duro com número e link. Vale ao escrever, ao receber pela
 *  rede e ao colar código. Superfície reprovada perde os textos: os outros a veem lisa, só com os desenhos.
 * ============================================================ */
import { filterMessage } from '../../../../shared/moderation';
import { posOf, readSkin, type Layer, type Skin, writeSkin } from './data';
import type { Surf } from './surf';

export type Verdict = 'ok' | 'pii' | 'bad';
const LINK = /www|https?|:\/\/|[@]|\b[a-z0-9-]{2,}\s*\.\s*(com|net|org|br|gg|io|me|tv|app|link|site|xyz)\b|ponto\s*com|\b(zap|whats\w*|insta\w*|telegram|discord|tiktok|facebook|youtube|kwai|snap\w*)\b/i;
const NUMBER = /\b(zero|um|dois|tres|três|quatro|cinco|seis|meia|sete|oito|nove)\b/gi;
export function textOk(s: string): Verdict {
  if (!s.trim()) return 'ok';
  const digits = s.replace(/\D/g, '').length + (s.match(NUMBER)?.length ?? 0);
  if (digits >= 6 || LINK.test(s)) return 'pii';
  const r = filterMessage(s);
  if (r.ok && !r.filtered) return 'ok';
  return r.reason === 'pii' ? 'pii' : r.reason === 'long' || r.reason === 'empty' ? 'ok' : 'bad';
}
/** textos de uma superfície lidos juntos: palavra ou telefone repartido em pedaços também não passa */
export function surfaceOk(L: Layer[]): Verdict {
  const T = L.filter((l) => l.k === 'txt');
  if (!T.length) return 'ok';
  for (const l of T) {
    const v = textOk(l.t);
    if (v !== 'ok') return v;
    if (l.m & 1 && textOk([...l.t].reverse().join('')) !== 'ok') return 'bad';
  }
  if (T.length < 2) return 'ok';
  const digits = T.reduce((n, l) => n + l.t.replace(/\D/g, '').length, 0);
  if (digits >= 8) return 'pii';
  // na ordem em que foram postos, da esquerda para a direita e de cima para baixo
  const rows = [T, [...T].sort((a, b) => a.x - b.x), [...T].sort((a, b) => Math.round((posOf(a.y) - posOf(b.y)) * 5) || a.x - b.x)];
  for (const R of rows) {
    const t = R.map((l) => l.t.trim());
    const short = t.filter((s) => s.length <= 3).join('');
    for (const j of ['', ' ']) for (const n of [2, 3]) for (let i = 0; i + n <= t.length; i++) if (textOk(t.slice(i, i + n).join(j)) !== 'ok') return 'bad';
    if (short && textOk(short) !== 'ok') return 'bad';
  }
  return 'ok';
}
/** tira os textos das superfícies reprovadas. `hit` = quais foram */
export function safeSkin(k: Skin): { skin: Skin; hit: Surf[] } {
  const out: Skin = { flap: k.flap, s: {} };
  const hit: Surf[] = [];
  for (const [s, L] of Object.entries(k.s) as [Surf, Layer[]][]) {
    const ok = surfaceOk(L) === 'ok';
    if (!ok) hit.push(s);
    const keep = ok ? L : L.filter((l) => l.k !== 'txt');
    if (keep.length) out.s[s] = keep;
  }
  return { skin: out, hit };
}
/** o que chega de outra pessoa vira código limpo */
export const readForeign = (v: unknown): string => writeSkin(safeSkin(readSkin(v)).skin);
