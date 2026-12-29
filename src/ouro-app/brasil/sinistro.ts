/* ============================================================
 *  SINISTRO — onde há batida ou tombamento nesta viagem e de quem é a vez no pare e siga.
 *  O lugar sai só da semente do frete e a vez sai do relógio de verdade: todo mundo do comboio vê a mesma coisa.
 *  Raro (uma em cada quatro viagens curtas) e nunca dois perto um do outro. Ninguém espera mais que 5 minutos.
 * ============================================================ */
import { remoto } from '../../games/ouro/remoto';
import { hash2 } from '../../3d/nature';

export interface Sinistro {
  s: number;
  tipo: 'tombo' | 'batida';
  /** faixa fechada: −1 a de quem vai (nossa), +1 a de quem vem */
  lado: 1 | -1;
  /** começa com a pista toda fechada */
  fechada: boolean;
  /** defasagem do relógio (s) */
  t0: number;
}
const BLOCO = 6000;
/** pista fechada, vez de cada lado e folga para a pista esvaziar (s) */
export const FECHA = 130;
export const VEZ = 34;
export const FOLGA = 9;
const PERIODO = 900;

export function planeja(L: number, seed: number, cabe: (s: number) => boolean): Sinistro[] {
  const out: Sinistro[] = [];
  for (let b = 0; b * BLOCO < L; b++) {
    const h = (k: number) => hash2(b * 7 + k, (seed % 99991) + 13);
    if (h(1) > 0.27 * remoto().sinistro) continue;
    const l: number[] = [];
    for (let s = Math.max(1700, b * BLOCO); s < Math.min(L - 1100, (b + 1) * BLOCO); s += 60) if (cabe(s) && !out.some((q) => s - q.s < 5000)) l.push(s);
    if (!l.length) continue;
    out.push({ s: l[Math.floor(h(2) * l.length)], tipo: h(3) < 0.5 ? 'tombo' : 'batida', lado: h(4) < 0.68 ? -1 : 1, fechada: h(5) < 0.22, t0: Math.floor(h(6) * PERIODO) });
  }
  return out;
}
/** de quem é a vez agora: 1 nós, −1 eles, 0 ninguém; `falta` = segundos até a nossa */
export function vez(q: Sinistro, agora: number): { quem: 1 | -1 | 0; fechada: boolean; falta: number } {
  const t = (((agora + q.t0) % PERIODO) + PERIODO) % PERIODO;
  const fechada = q.fechada && t < FECHA;
  if (fechada) return { quem: 0, fechada, falta: FECHA - t };
  const c = (VEZ + FOLGA) * 2;
  const x = (t - (q.fechada ? FECHA : 0)) % c;
  return { quem: x < VEZ ? 1 : x < VEZ + FOLGA ? 0 : x < c - FOLGA ? -1 : 0, fechada, falta: x < VEZ ? 0 : c - x };
}
