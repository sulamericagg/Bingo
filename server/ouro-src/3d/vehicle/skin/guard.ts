/* ============================================================
 *  ADESIVOS — o que se pode escrever num caminhão que os outros veem (há crianças jogando).
 *  Usa o filtro do bate-papo (shared/moderation) e é mais duro com número e link. Vale ao escrever, ao receber pela
 *  rede e ao colar código. Superfície reprovada perde os textos: os outros a veem lisa, só com os desenhos.
 * ============================================================ */
import { type Extra, filterMessage } from '../../../../../shared/moderation';
import { posOf, readSkin, type Layer, type Skin, writeSkin } from './data';
import type { Surf } from './surf';

export type Verdict = 'ok' | 'pii' | 'bad';
const LINK = /www|https?|:\/\/|[@]|\b[a-z0-9-]{2,}\s*\.\s*(com|net|org|br|gg|io|me|tv|app|link|site|xyz)\b|ponto\s*com|\b(zap|whats\w*|insta\w*|telegram|discord|tiktok|facebook|youtube|kwai|snap\w*)\b/i;
const NUMBER = /\b(zero|um|dois|tres|três|quatro|cinco|seis|meia|sete|oito|nove)\b/gi;
/** `ex` = palavras a mais do painel de moderação (só o servidor tem) */
export function textOk(s: string, ex?: Extra): Verdict {
  if (!s.trim()) return 'ok';
  const digits = s.replace(/\D/g, '').length + (s.match(NUMBER)?.length ?? 0);
  if (digits >= 6 || LINK.test(s)) return 'pii';
  const r = filterMessage(s, ex);
  if (r.ok && !r.filtered) return 'ok';
  return r.reason === 'pii' ? 'pii' : r.reason === 'long' || r.reason === 'empty' ? 'ok' : 'bad';
}
/** textos de uma superfície lidos juntos: palavra ou telefone repartido em pedaços também não passa */
export function surfaceOk(L: Layer[], ex?: Extra): Verdict {
  const T = L.filter((l) => l.k === 'txt');
  if (!T.length) return 'ok';
  for (const l of T) {
    const v = textOk(l.t, ex);
    if (v !== 'ok') return v;
    if (l.m & 1 && textOk([...l.t].reverse().join(''), ex) !== 'ok') return 'bad';
  }
  if (T.length < 2) return 'ok';
  const digits = T.reduce((n, l) => n + l.t.replace(/\D/g, '').length, 0);
  if (digits >= 8) return 'pii';
  // na ordem em que foram postos, da esquerda para a direita e de cima para baixo
  const rows = [T, [...T].sort((a, b) => a.x - b.x), [...T].sort((a, b) => Math.round((posOf(a.y) - posOf(b.y)) * 5) || a.x - b.x)];
  for (const R of rows) {
    const t = R.map((l) => l.t.trim());
    const short = t.filter((s) => s.length <= 3).join('');
    for (const j of ['', ' ']) for (const n of [2, 3]) for (let i = 0; i + n <= t.length; i++) if (textOk(t.slice(i, i + n).join(j), ex) !== 'ok') return 'bad';
    if (short && textOk(short, ex) !== 'ok') return 'bad';
  }
  return 'ok';
}
/** tira os textos das superfícies reprovadas. `hit` = quais foram */
export function safeSkin(k: Skin, ex?: Extra): { skin: Skin; hit: Surf[] } {
  const out: Skin = { flap: k.flap, ...(k.full ? { full: 1 } : null), s: {} };
  const hit: Surf[] = [];
  for (const [s, L] of Object.entries(k.s) as [Surf, Layer[]][]) {
    const ok = surfaceOk(L, ex) === 'ok';
    if (!ok) hit.push(s);
    const keep = ok ? L : L.filter((l) => l.k !== 'txt');
    if (keep.length) out.s[s] = keep;
  }
  return { skin: out, hit };
}
/** o que chega de outra pessoa vira código limpo */
export const readForeign = (v: unknown, ex?: Extra): string => writeSkin(safeSkin(readSkin(v), ex).skin);
/** textos curtos do caminhão ('_' no lugar do espaço): reprovado volta ao valor sem texto */
const NONE: Record<string, string> = { plate: '', sign: 'nada' };
export function safeWord(k: string, v: unknown, ex?: Extra): string {
  if (typeof v !== 'string' || !/^[a-zA-Z0-9_-]{1,16}$/.test(v)) return NONE[k];
  return textOk(v.replace(/_/g, ' '), ex) === 'ok' ? v : NONE[k];
}
/** campos com texto dentro da aparência do caminhão. Muda o próprio objeto; vale no aplicativo e no servidor */
export function cleanLook(o: Record<string, unknown>, ex?: Extra): void {
  if ('skin' in o) o.skin = readForeign(o.skin, ex);
  for (const k of Object.keys(NONE)) if (k in o) o[k] = safeWord(k, o[k], ex);
}
