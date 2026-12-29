/* ============================================================
 *  PISTA TAPADA? — conta pura, sem desenho: dado quem está parado, sobra um caminho para um caminhão passar?
 *  Varre a estrada de meio em meio metro e leva adiante as posições em que um veículo cabe, com o desvio que ele consegue.
 * ============================================================ */
export interface Parado {
  /** quem é (o resgate devolve o mesmo objeto) */
  veiculo: unknown;
  /** meio do veículo na estrada e na largura (+ = esquerda de quem vai) */
  s: number;
  lateral: number;
  /** ângulo com a pista (rad) */
  giro: number;
  tombado: boolean;
  comprimento: number;
  /** sem isto, 2,5 m em pé e 3,3 m tombado */
  largura?: number;
}
/** meia largura do asfalto com acostamento, corpo que precisa passar e quanto ele anda de lado por metro */
const MEIA = 5.6;
const CORPO = 2.9;
const DESVIO = 0.3;
const PASSO = 0.5;
const G = 0.1;
export const larguraDe = (p: Parado): number => p.largura ?? (p.tombado ? 3.3 : 2.5);
/** faixa [de, até] que o veículo ocupa na largura em s, ou nulo */
export function ocupa(p: Parado, s: number): [number, number] | null {
  const c = Math.cos(p.giro);
  const n = Math.sin(p.giro);
  const [l, w] = [p.comprimento / 2, larguraDe(p) / 2];
  // corta o retângulo girado na linha s (com meia fatia de cada lado)
  const k = [[l, w], [l, -w], [-l, -w], [-l, w]].map(([a, b]) => [a * c - b * n, a * n + b * c]);
  const [d0, d1] = [s - p.s - PASSO / 2, s - p.s + PASSO / 2];
  let [a, b] = [1e9, -1e9];
  for (let i = 0; i < 4; i++) {
    const [p0, p1] = [k[i], k[(i + 1) % 4]];
    for (const d of [d0, d1]) if ((p0[0] - d) * (p1[0] - d) < 0) { const q = p0[1] + ((d - p0[0]) / (p1[0] - p0[0])) * (p1[1] - p0[1]); a = Math.min(a, q); b = Math.max(b, q); }
    if (p0[0] >= d0 && p0[0] <= d1) (a = Math.min(a, p0[1])), (b = Math.max(b, p0[1]));
  }
  return a > b ? null : [p.lateral + a, p.lateral + b];
}
/** o caminho livre, um ponto a cada meio metro, ou nulo quando ninguém passa */
export function caminhoLivre(lista: Parado[], meia = MEIA, corpo = CORPO): { s: number; lateral: number }[] | null {
  if (!lista.length) return [];
  const R = Math.max(...lista.map((p) => Math.hypot(p.comprimento, larguraDe(p)) / 2));
  const [s0, s1] = [Math.min(...lista.map((p) => p.s)) - R - 12, Math.max(...lista.map((p) => p.s)) + R + 12];
  const n = Math.max(1, Math.round((meia * 2 - corpo) / G) + 1);
  const lat = (i: number) => -meia + corpo / 2 + i * G;
  const anda = Math.max(1, Math.round((DESVIO * PASSO) / G));
  let pode = new Uint8Array(n).fill(1);
  const volta: Int16Array[] = [];
  for (let s = s0; s <= s1; s += PASSO) {
    const f = lista.map((p) => ocupa(p, s)).filter((q) => q !== null);
    const novo = new Uint8Array(n);
    const de = new Int16Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      const x = lat(i);
      if (f.some(([a, b]) => x + corpo / 2 > a && x - corpo / 2 < b)) continue;
      for (let d = 0; d <= anda && de[i] < 0; d++) for (const j of [i - d, i + d]) if (de[i] < 0 && j >= 0 && j < n && pode[j]) de[i] = j;
      novo[i] = +(de[i] >= 0);
    }
    volta.push(de);
    pode = novo;
  }
  let i = pode.indexOf(1);
  if (i < 0) return null;
  const out: { s: number; lateral: number }[] = [];
  for (let k = volta.length - 1; k >= 0; k--) {
    out.push({ s: s0 + k * PASSO, lateral: lat(i) });
    i = volta[k][i];
  }
  return out.reverse();
}
/** ninguém consegue passar: é a hora do resgate rápido */
export const pistaTapada = (lista: Parado[], meia = MEIA): boolean => caminhoLivre(lista, meia) === null;
