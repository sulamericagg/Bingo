/* ============================================================
 *  OURO TRUCK — DESGASTE DO CAMINHÃO (lógica pura), num lugar só: `slot.fleet[i].wear`. A estrada gasta e lê, o
 *  diagnóstico mostra e conserta, o funcionário também gasta. Peças de 0 (acabou) a 100 (nova); água e óleo de 0 a 1.
 *  Rodas na ordem do kit (kit.wheels): eixo da frente esq./dir., depois cada eixo de trás.
 *    const w = wearOf(caminhao);  drain(w, km, carga, ruim);  brake(w, roda, calor, s);  wearFx(w).stop
 * ============================================================ */
export const WHEELS = 6;
export type Part = 'motor' | 'radiador' | 'alternador' | 'tanque' | 'suspensao';
export type WheelPart = 'freio' | 'pneu';
export type Fluid = 'agua' | 'oleo';
export const PARTS: Part[] = ['motor', 'radiador', 'alternador', 'tanque', 'suspensao'];
export interface Wear extends Record<Part, number>, Record<WheelPart, number[]>, Record<Fluid, number> {
  /** roda no prumo: 100 = redonda, 0 = empenada de vez. O borracheiro resolve junto com o pneu */
  aro: number[];
}
export const newWear = (): Wear => ({ motor: 100, radiador: 100, alternador: 100, tanque: 100, suspensao: 100, freio: Array(WHEELS).fill(100), pneu: Array(WHEELS).fill(100), aro: Array(WHEELS).fill(100), agua: 1, oleo: 1 });
export interface Worn {
  wear?: Wear;
}
/** o desgaste do caminhão; novo em folha na primeira vez (save antigo) */
export function wearOf(o: Worn): Wear {
  // sempre o mesmo objeto: quem guardou a referência continua mexendo no caminhão certo
  const w = (o.wear ??= newWear());
  for (const [k, v] of Object.entries(newWear())) (w as unknown as Record<string, unknown>)[k] ??= v;
  for (const k of ['freio', 'pneu', 'aro'] as const) while (w[k].length < WHEELS) w[k].push(100);
  return w;
}
const cut = (n: number, hi = 100): number => Math.max(0, Math.min(hi, n));
/** litros (só para mostrar) */
export const LITRES: Record<Fluid, number> = { agua: 28, oleo: 36 };
/** quanto cada líquido baixa por km dirigido: numa entrega comum quase nada; na viagem gigante, para completar no meio */
const DRINK: Record<Fluid, number> = { agua: 0.0026, oleo: 0.0013 };

/** andou `km` com `load` (0 vazio … 1 cheio, acima disso supercarga); `rough` = estrada ruim 0..1 */
export function drain(w: Wear, km: number, load = 0.6, rough = 0): void {
  const k = km * (0.7 + 0.6 * load);
  // radiador e motor gastos bebem mais
  w.agua = cut(w.agua - k * DRINK.agua * (1 + (100 - w.radiador) / 50), 1);
  w.oleo = cut(w.oleo - k * DRINK.oleo * (1 + (100 - w.motor) / 60), 1);
  const dry = (w.oleo < 0.2 ? 6 : 1) * (w.agua < 0.15 ? 4 : 1);
  w.motor = cut(w.motor - k * 0.03 * dry);
  w.radiador = cut(w.radiador - k * 0.025);
  w.alternador = cut(w.alternador - k * 0.02);
  w.tanque = cut(w.tanque - k * (0.004 + 0.05 * rough));
  w.suspensao = cut(w.suspensao - k * (0.03 + 0.25 * rough));
  for (let i = 0; i < WHEELS; i++) w.pneu[i] = cut(w.pneu[i] - k * (0.045 + 0.12 * rough));
}
/** gasta a lona de uma roda. `heat` 0 frio … 1 no limite; `sec` = segundos freando */
export function brake(w: Wear, i: number, heat: number, sec: number): void {
  w.freio[i] = cut(w.freio[i] - sec * (0.01 + 0.35 * heat ** 3));
}
export interface WearFx {
  /** força do freio (1 = novo) */
  stop: number;
  /** aderência dos pneus */
  grip: number;
  /** quanto o motor se resfria: abaixo de 0,5 esquenta na subida */
  cool: number;
  /** força do motor */
  power: number;
  /** consumo multiplicado */
  fuel: number;
  /** chance por km de estourar um pneu */
  burst: number;
  /** força do farol e do painel */
  light: number;
  /** roda empenada: para que lado puxa (−1 direita … 1 esquerda) e quanto segura (0..1) */
  pull: number;
  drag: number;
}
/** a batida entorta a roda i (`k` = 0..1) */
export function bend(w: Wear, i: number, k: number): void {
  w.aro[i] = cut(w.aro[i] - 100 * k);
}
export const bent = (w: Wear): boolean => w.aro.some((v) => v < 97);
/** borracheiro: desempena todas */
export const rimCost = (w: Wear, k = 1): number => Math.round(w.aro.reduce((a, v) => a + (100 - v) / 100, 0) * RIM * k);
export const trueRims = (w: Wear): void => void w.aro.fill(100);
const RIM = 420;
const avg = (l: number[]): number => l.reduce((a, b) => a + b, 0) / l.length;
export function wearFx(w: Wear): WearFx {
  const worst = Math.min(...w.pneu);
  // roda i: par = esquerda; a da frente é a que puxa o volante
  const off = w.aro.map((v) => (100 - v) / 100);
  const pull = off.reduce((a, v, i) => a + v * (i % 2 ? -1 : 1) * (i < 2 ? 1 : 0.2), 0);
  return {
    stop: 0.45 + 0.55 * Math.min(1, avg(w.freio) / 60),
    grip: 0.72 + 0.28 * Math.min(1, avg(w.pneu) / 45),
    cool: Math.min(1, w.agua / 0.35) * (0.5 + 0.5 * Math.min(1, w.radiador / 50)),
    power: (0.6 + 0.4 * Math.min(1, w.motor / 50)) * (w.oleo < 0.08 ? 0.7 : 1),
    fuel: 1 + 0.12 * Math.max(0, 1 - w.motor / 60),
    burst: worst < 12 ? 0.05 : worst < 25 ? 0.01 : 0,
    light: 0.5 + 0.5 * Math.min(1, w.alternador / 40),
    pull: Math.max(-1, Math.min(1, pull)),
    drag: Math.min(1, off.reduce((a, v) => a + v, 0) / 2),
  };
}
/** estado geral 0..100: a pior peça pesa tanto quanto a média */
export function overall(w: Wear): number {
  const l = [...PARTS.map((p) => w[p]), ...w.freio, ...w.pneu, ...w.aro];
  return Math.round(avg(l) * 0.5 + Math.min(...l) * 0.5);
}
/** gasta tudo por igual (viagem de funcionário) */
export function tire(w: Wear, n: number): void {
  for (const p of PARTS) w[p] = cut(w[p] - n);
  for (const k of ['freio', 'pneu'] as const) w[k] = w[k].map((v) => cut(v - n));
}
/** peça de fábrica nova, por peça inteira */
export const PRICE: Record<Part | WheelPart, number> = { motor: 2600, radiador: 900, alternador: 600, tanque: 500, suspensao: 1100, freio: 260, pneu: 320 };
/** preço por litro */
export const FLUID_PRICE: Record<Fluid, number> = { agua: 4, oleo: 14 };
export const partOf = (w: Wear, p: Part | WheelPart, i = 0): number => (p === 'pneu' ? Math.min(w.pneu[i], w.aro[i]) : p === 'freio' ? w[p][i] : w[p]);
/** conserto de uma peça (roda `i` para freio e pneu); `k` = porte do caminhão */
export const fixCost = (w: Wear, p: Part | WheelPart, i = 0, k = 1): number => Math.round((p === 'pneu' ? ((100 - w.pneu[i]) * PRICE.pneu + (100 - w.aro[i]) * RIM) / 100 : ((100 - partOf(w, p, i)) / 100) * PRICE[p]) * k);
export function fix(w: Wear, p: Part | WheelPart, i = 0): void {
  if (p === 'pneu') w.aro[i] = 100;
  if (p === 'freio' || p === 'pneu') w[p][i] = 100;
  else w[p] = 100;
}
export const fillCost = (w: Wear, f: Fluid): number => Math.round((1 - w[f]) * LITRES[f] * FLUID_PRICE[f]);
export function fixAllCost(w: Wear, k = 1): number {
  let n = PARTS.reduce((a, p) => a + fixCost(w, p, 0, k), 0);
  for (let i = 0; i < WHEELS; i++) n += fixCost(w, 'freio', i, k) + fixCost(w, 'pneu', i, k);
  return n + fillCost(w, 'agua') + fillCost(w, 'oleo');
}
export const fixAll = (o: Worn): void => void (o.wear = newWear());
