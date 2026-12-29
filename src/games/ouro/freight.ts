/* ============================================================
 *  OURO TRUCK — fretes (lógica pura, sem tela): o que levar, para onde, quanto paga. O pagamento sai de
 *  números que o servidor pode conferir depois (distância, tempo mínimo possível, estrago).
 * ============================================================ */
export type Cargo = 'graos' | 'areia' | 'adubo' | 'brita' | 'cafe' | 'minerio';
export const CARGO: Record<Cargo, { t: number; pay: number; color: number }> = {
  graos: { t: 22, pay: 1, color: 0xd9a441 },
  areia: { t: 26, pay: 1.05, color: 0xc9b083 },
  adubo: { t: 20, pay: 1.15, color: 0x9a8f86 },
  brita: { t: 30, pay: 1.25, color: 0x77777a },
  cafe: { t: 16, pay: 1.35, color: 0x6b3f22 },
  minerio: { t: 34, pay: 1.6, color: 0x8a5a2c },
};
export const TOWNS = ['Boa Vista', 'Água Clara', 'Pedra Lisa', 'Lagoa Seca', 'Serra Verde', 'Vale do Sol', 'Rio Fundo', 'Morro Alto', 'Campo Belo', 'Buriti', 'Jatobá', 'Aroeira'];
export interface Job {
  id: number;
  cargo: Cargo;
  from: number;
  to: number;
  km: number;
  pay: number;
  /** hora da saída e céu */
  hour: number;
  sky: 'clear' | 'cloudy' | 'rain';
  seed: number;
}
export const MIN_KM = 4.5;
export const MAX_KM = 8.5;
/** o mural do dia: seis fretes diferentes, sempre os mesmos para o mesmo dia e cidade */
export function board(day: number, town: number): Job[] {
  let s = (day * 7919 + town * 104729 + 13) % 2147483647 || 1;
  const R = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  const kinds = Object.keys(CARGO) as Cargo[];
  return kinds.map((cargo, i) => {
    const km = Math.round((MIN_KM + ((i + R()) / 6) * (MAX_KM - MIN_KM)) * 10) / 10;
    let to = Math.floor(R() * TOWNS.length);
    if (to === town) to = (to + 1) % TOWNS.length;
    const sky = i === 3 ? 'rain' : i % 3 === 1 ? 'cloudy' : 'clear';
    const hour = [7.2, 9.5, 14, 11, 16.6, 19.2][i];
    return { id: day * 10 + i, cargo, from: town, to, km, pay: Math.round((km * 210 * CARGO[cargo].pay) / 10) * 10, hour, sky, seed: Math.floor(R() * 1e6) + 1 };
  });
}
export interface Bill {
  base: number;
  care: number;
  time: number;
  total: number;
  stars: number;
}
/** dmg 0..100, sec = tempo de estrada */
export function bill(j: Job, dmg: number, sec: number): Bill {
  const care = Math.round(j.pay * 0.2 * Math.max(0, 1 - dmg / 25));
  // no prazo = média de 55 km/h
  const ok = sec <= (j.km / 55) * 3600;
  const time = ok ? Math.round(j.pay * 0.15) : 0;
  const cut = Math.round(j.pay * Math.min(0.5, (Math.max(0, dmg - 10) / 100) * 0.7));
  return { base: j.pay - cut, care, time, total: j.pay - cut + care + time, stars: 1 + (dmg < 12 ? 1 : 0) + (ok ? 1 : 0) };
}
/** plausível? (o servidor usa a mesma conta): ninguém faz a rota acima de 130 km/h de média */
export const plausible = (j: Job, sec: number): boolean => sec >= (j.km / 130) * 3600;
