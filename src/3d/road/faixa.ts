/* ============================================================
 *  FAIXA AMARELA PELA VISÃO — onde quem dirige enxerga longe o bastante para ultrapassar, em cada sentido.
 *  O olho corre a pista à frente: lombada esconde o carro que está atrás dela, e na curva a linha de visão sai da
 *  pista e bate no mato. Ponte, trevo, posto e cidade são sempre contínua. Pedaço curto de pontilhada não existe.
 *  Só depende do traçado: dá o mesmo desenho e a mesma regra em todo aparelho.
 * ============================================================ */
import type { Road } from './road';

/** passo da conta (m), altura do olho e do carro que vem (m), vista mínima (m) */
const P = 10;
const OLHO = 1.2;
const VISTA = 230;
/** quanto a linha de visão pode sair do eixo antes de bater no mato (m) */
const FORA = 11;
/** pontilhada mais curta que isto vira contínua (m) */
const CURTA = 150;
/** curva mais fechada que raio de 900 m não tem ultrapassagem (1/m) */
const CURVA = 1 / 900;
const O = [0, 0, 0, 0, 0];
const BLOCO = 64;
const PAR = 2;
/** 0 pontilhada só · 1 contínua para quem vai (+1), pontilhada para quem vem · 2 dupla contínua · 3 o contrário de 1 */
export type Tinta = 0 | 1 | 2 | 3;

/** quem está em s0 (altura h0) enxerga um carro (altura h1) em s1? */
export function enxerga(road: Road, s0: number, s1: number, h0 = OLHO, h1 = OLHO, fora = FORA): boolean {
  const w = s1 > s0 ? 1 : -1;
  const i = road.idx(s0);
  const n = road.idx(s1);
  const D = Math.abs(n - i) * PAR;
  if (D < 12) return true;
  const { X, Y, Z } = road;
  const dx = X[n] - X[i];
  const dz = Z[n] - Z[i];
  const l = Math.hypot(dx, dz) || 1;
  const e = Y[i] + h0;
  const m = (Y[n] + h1 - e) / D;
  for (let k = i + w * 4; (n - k) * w > 0; k += w * 4) {
    if (Y[k] - e > m * Math.abs(k - i) * PAR) return false;
    if (Math.abs((X[k] - X[i]) * dz - (Z[k] - Z[i]) * dx) / l > fora) return false;
  }
  return true;
}
export class Faixas {
  private b = new Map<number, Uint8Array>();
  constructor(private road: Road) {}
  /** pode ultrapassar aqui quem vai em `way`? */
  pode(s: number, way: 1 | -1): boolean {
    const i = Math.floor(s / P);
    const k = Math.floor(i / BLOCO);
    let q = this.b.get(k);
    if (!q) this.b.set(k, (q = this.bloco(k)));
    return !(q[i - k * BLOCO] & (way > 0 ? 1 : 2));
  }
  /** pode do começo ao fim? */
  toda(a: number, b: number, way: 1 | -1): boolean {
    for (let s = Math.min(a, b); s <= Math.max(a, b); s += P) if (!this.pode(s, way)) return false;
    return true;
  }
  tinta(s: number): Tinta {
    const a = this.pode(s, 1);
    const b = this.pode(s, -1);
    return a ? (b ? 0 : 3) : b ? 1 : 2;
  }
  private bloco(k: number): Uint8Array {
    const M = CURTA / P;
    const n = BLOCO + 2 * M;
    const out = new Uint8Array(BLOCO);
    for (const way of [1, -1] as const) {
      const livre: boolean[] = [];
      for (let j = 0; j < n; j++) livre.push(this.ve((k * BLOCO + j - M) * P, way));
      for (let j = M; j < M + BLOCO; j++) {
        let a = j;
        let b = j;
        while (livre[j] && a > j - M && livre[a - 1]) a--;
        while (livre[j] && b < j + M - 1 && livre[b + 1]) b++;
        if (!livre[j] || b - a + 1 < M) out[j - M] |= way > 0 ? 1 : 2;
      }
    }
    return out;
  }
  /** a vista crua, com o carro que pode estar escondido no meio do caminho */
  private ve(s: number, way: 1 | -1): boolean {
    const { road } = this;
    if (s < 60 || s > road.L - 60) return false;
    for (const q of road.stops) if (Math.abs(q.s - s) < (q.half ?? 45) + (q.kind === 'station' || q.kind === 'rest' ? 20 : 45)) return false;
    for (const b of road.bridges) if (s > b.s0 - 40 && s < b.s1 + 40) return false;
    // em curva, e chegando nela, é sempre contínua
    for (let d = -20; d <= 120; d += 20) if (Math.abs((road.sample(s + way * d, O), O[4])) > CURVA) return false;
    const i = road.idx(s);
    const { X, Y, Z } = road;
    const e = Y[i] + OLHO;
    let alto = -1e9;
    for (let d = 8; d <= VISTA; d += 8) {
      const q = i + (way * d) / PAR;
      if (q < 0 || q >= road.n) return false;
      if ((Y[q] + OLHO - e) / d < alto) return false;
      alto = Math.max(alto, (Y[q] - e) / d);
    }
    const n = i + (way * VISTA) / PAR;
    const dx = X[n] - X[i];
    const dz = Z[n] - Z[i];
    const l = Math.hypot(dx, dz) || 1;
    for (let d = 16; d < VISTA; d += 16) {
      const q = i + (way * d) / PAR;
      if (Math.abs((X[q] - X[i]) * dz - (Z[q] - Z[i]) * dx) / l > FORA) return false;
    }
    return true;
  }
}
