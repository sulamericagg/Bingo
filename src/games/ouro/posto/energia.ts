/* ============================================================
 *  OURO TRUCK — ENERGIA E SEDE (lógica pura). Dois números de 0 a 1 no espaço de save (`corpo`): a estrada gasta, comida,
 *  água e sono devolvem. Cansaço só escurece a borda da tela e amolece o volante: nunca mata, nunca trava.
 *  Save antigo não tem `corpo`: `corpoDe` põe o padrão e conserta o que vier torto.
 * ============================================================ */
export type Item = 'agua' | 'cafe' | 'salgado' | 'fruta';
export const ITENS: Item[] = ['agua', 'cafe', 'salgado', 'fruta'];
export interface Corpo {
  /** 1 descansado … 0 caindo de sono */
  e: number;
  /** 1 sem sede … 0 garganta seca */
  s: number;
  /** o que comprou e ainda não usou */
  bolsa: Record<Item, number>;
  /** sono que a porcaria ainda vai cobrar (sai aos poucos) */
  peso: number;
}
interface ComCorpo {
  corpo?: Partial<Corpo> | null;
}
export const PRECO: Record<Item, number> = { agua: 6, cafe: 8, salgado: 14, fruta: 9 };
export const MAX_BOLSA = 9;
const f01 = (n: unknown, d: number): number => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : d);
export function corpoDe(sl: ComCorpo): Corpo {
  const c = sl.corpo;
  const b = (c?.bolsa ?? {}) as Partial<Record<Item, unknown>>;
  const q = (k: Item): number => (typeof b[k] === 'number' && Number.isFinite(b[k]) ? Math.max(0, Math.min(MAX_BOLSA, Math.floor(b[k] as number))) : 0);
  // o mesmo objeto continua valendo: quem guardou a referência não fica para trás
  const o = (c && typeof c === 'object' ? c : {}) as Corpo;
  o.e = f01(c?.e, 1);
  o.s = f01(c?.s, 1);
  o.peso = f01(c?.peso, 0);
  o.bolsa = { agua: q('agua'), cafe: q('cafe'), salgado: q('salgado'), fruta: q('fruta') };
  sl.corpo = o;
  return o;
}
/** um tanque de energia dura uns 45 minutos ao volante de dia; de noite, 30; com sede, menos ainda */
const DURA_E = 45 * 60;
const DURA_S = 32 * 60;
export function gasta(c: Corpo, dt: number, noite: number): void {
  c.s = Math.max(0, c.s - dt / DURA_S);
  const seco = c.s < 0.2 ? 1.4 : 1;
  c.e = Math.max(0, c.e - (dt / DURA_E) * (1 + 0.5 * Math.max(0, Math.min(1, noite))) * seco);
  if (c.peso > 0) {
    const k = Math.min(c.peso, dt * 0.0018);
    c.peso -= k;
    c.e = Math.max(0, c.e - k);
  }
}
/** 0 inteiro … 1 morto de sono: borda escura e volante mole */
export const cansaco = (c: Corpo): number => Math.max(0, Math.min(1, (0.35 - c.e) / 0.35));
/** volante mole: o caminhão ainda obedece sempre, só demora mais (resposta por segundo) */
export const respostaVolante = (c: Corpo): number => 14 - 10.5 * cansaco(c);
export function usa(c: Corpo, k: Item): boolean {
  if (c.bolsa[k] <= 0) return false;
  c.bolsa[k]--;
  const mais = (e: number, s: number): void => {
    c.e = Math.min(1, c.e + e);
    c.s = Math.min(1, Math.max(0, c.s + s));
  };
  if (k === 'agua') mais(0, 0.45);
  else if (k === 'cafe') mais(0.16, -0.04);
  else if (k === 'fruta') mais(0.14, 0.12);
  else {
    // porcaria: enche na hora e cobra em sono depois, mais do que deu
    mais(0.08, -0.12);
    c.peso = Math.min(1, c.peso + 0.2);
  }
  return true;
}
export function compra(c: Corpo, bolso: { money: number }, k: Item): boolean {
  if (bolso.money < PRECO[k] || c.bolsa[k] >= MAX_BOLSA) return false;
  bolso.money -= PRECO[k];
  c.bolsa[k]++;
  return true;
}
export type Ponto = 'crua' | 'boa' | 'otima' | 'queimada';
/** quanto cada lado tostou (1 = no ponto) vira a nota da torrada */
export function ponto(a: number, b: number): Ponto {
  if (Math.max(a, b) > 1.45) return 'queimada';
  if (Math.min(a, b) < 0.55) return 'crua';
  return Math.min(a, b) > 0.82 && Math.max(a, b) < 1.18 ? 'otima' : 'boa';
}
/** torrada feita na chapa da carreta: pão, queijo e presunto */
export const LANCHE = 9;
/** comeu a torrada feita na cozinha do caminhão. `partes` = recheios que pôs (0 a 4); `comeu` = quanto dela, `bebeu` = quanto da lata (0 a 1) */
export function comeTorrada(c: Corpo, p: Ponto, partes: number, comeu = 1, bebeu = 0): number {
  const n = Math.max(0, Math.min(4, partes)) / 4;
  const q = Math.max(0, Math.min(1, comeu)), e = q * (p === 'otima' ? 0.3 + 0.25 * n : p === 'boa' ? 0.2 + 0.15 * n : p === 'crua' ? 0.12 : 0.06);
  c.e = Math.min(1, c.e + e);
  if (p === 'queimada') c.s = Math.max(0, c.s - 0.25 * q);
  c.s = Math.min(1, c.s + 0.4 * Math.max(0, Math.min(1, bebeu)));
  return e;
}
/** prato feito com refrigerante, em reais */
export const PF = 38;
/** o mesmo prato feito na caixa-cozinha da carreta */
export const PF_CARRETA = 14;
/** almoçou na lanchonete: o quanto comeu enche, o capricho dá um pouco mais, o copo mata a sede */
export function almoca(c: Corpo, comeu: number, capricho: number, bebeu: number): void {
  c.e = Math.min(1, c.e + 0.45 * f01(comeu, 0) + 0.12 * f01(capricho, 0) * f01(comeu, 0));
  c.s = Math.min(1, c.s + 0.5 * f01(bebeu, 0) + 0.1 * f01(comeu, 0));
}
export const MANHA = 6.5;
/** noite inteira: acorda novo. `hora` devolvida é a do relógio do jogo */
export function dorme(c: Corpo): void {
  c.e = 1;
  c.peso = 0;
  c.s = Math.max(0.55, c.s - 0.15);
}
/** no comboio, com alguém acordado: um cochilo ajuda, mas o dia não anda */
export function cochila(c: Corpo): void {
  c.e = Math.min(1, c.e + 0.35);
  c.peso *= 0.5;
}
/** passou da meia-noite dormindo? (dormiu depois das 6h30 da manhã = acorda no dia seguinte) */
export const viraDia = (hora: number): boolean => hora > MANHA;
/** quantos do comboio já deitaram: o dia só anda com todos */
export const todosDormem = (dormindo: Iterable<boolean>): boolean => [...dormindo].every(Boolean);
