/* ============================================================
 *  OURO TRUCK — SUJEIRA E MULTAS (lógica pura). Um valor só de sujeira por caminhão (0 limpo … 1 barro), lido por
 *  lavagem, frete, direção e fiscalização. Multa fica numa lista até pagar; dever não deixa passar da divisa,
 *  mas sempre há saída: pagar na hora, parcelar (já libera) ou fazer frete dentro do estado.
 * ============================================================ */

/* ------------------------------ sujeira ------------------------------ */
export const clamp01 = (n: number): number => Math.max(0, Math.min(1, n));
/** quanto suja por km dirigido */
export const DIRT_KM = { seco: 0.006, chuva: 0.016, terra: 0.045 };
export const soil = (dirt: number, km: number, k: keyof typeof DIRT_KM): number => clamp01(dirt + km * DIRT_KM[k]);
export interface DirtFx {
  /** gorjeta do cliente, fração do frete: caminhão limpo chega bonito */
  tip: number;
  /** consumo multiplicado */
  fuel: number;
  /** quanto a luz do farol passa (1 = toda) */
  lamp: number;
  /** embaçado de sujeira em para-brisa e espelhos (0 = limpo) */
  glass: number;
  /** placa ilegível: o posto ou o radar pode multar */
  plate: boolean;
}
export function dirtFx(d: number): DirtFx {
  return { tip: 0.08 * clamp01((0.35 - d) / 0.2), fuel: 1 + 0.05 * clamp01((d - 0.6) / 0.4), lamp: 1 - 0.45 * clamp01((d - 0.35) / 0.65), glass: 0.5 * clamp01((d - 0.35) / 0.65), plate: d > 0.75 };
}

/* ------------------------------ multas ------------------------------ */
export type FineWhy = 'radar' | 'sinal' | 'placa' | 'peso' | 'pedagio' | 'batida';
export interface Fine {
  id: number;
  why: FineWhy;
  /** quanto falta */
  due: number;
  /** cidade ou sigla do estado onde foi */
  at: string;
  /** parcelada: valor de cada entrega (0 = à vista, trava a divisa) */
  part: number;
}
export const FINE: Record<FineWhy, number> = { radar: 400, sinal: 600, placa: 300, peso: 900, pedagio: 500, batida: 700 };
export const PARTS = 4;
/** o bolso e a lista: o Slot do save serve */
export interface Purse {
  money: number;
  fines: Fine[];
}
export function addFine(s: Purse, why: FineWhy, at: string, k = 1): Fine {
  const f: Fine = { id: 1 + s.fines.reduce((m, q) => Math.max(m, q.id), 0), why, due: Math.round((FINE[why] * k) / 10) * 10, at, part: 0 };
  s.fines.push(f);
  // lista sem fim não assusta ninguém: junta as mais velhas na primeira
  if (s.fines.length > 12) s.fines[0].due += s.fines.splice(1, 1)[0].due;
  return f;
}
export const owed = (s: Purse): number => s.fines.reduce((n, f) => n + f.due, 0);
/** o que trava a divisa: multa à vista. Parcelada já está em dia */
export const blocking = (s: Purse): Fine[] => s.fines.filter((f) => !f.part);
export const canCross = (s: Purse): boolean => !blocking(s).length;
export function payFine(s: Purse, f: Fine): boolean {
  if (s.money < f.due || !s.fines.includes(f)) return false;
  s.money -= f.due;
  s.fines.splice(s.fines.indexOf(f), 1);
  return true;
}
/** parcela em 4 entregas, sem entrada e sem juros: vale mesmo com o bolso vazio */
export function splitFines(s: Purse): void {
  for (const f of blocking(s)) f.part = Math.max(10, Math.ceil(f.due / PARTS / 10) * 10);
}
/** depois de cada entrega: desconta as parcelas, nunca mais que metade do que entrou. Devolve quanto saiu */
export function dockFines(s: Purse, earned: number): number {
  let room = Math.min(s.money, Math.floor(earned / 2));
  let out = 0;
  for (const f of [...s.fines]) {
    if (!f.part) continue;
    const n = Math.min(f.part, f.due, room);
    f.due -= n;
    room -= n;
    out += n;
    if (f.due <= 0) s.fines.splice(s.fines.indexOf(f), 1);
  }
  s.money -= out;
  return out;
}
