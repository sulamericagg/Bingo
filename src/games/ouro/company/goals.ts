/* OURO TRUCK — objetivos da empresa, um de cada vez (lógica pura). */
import type { Slot } from '../save';

export type GoalKind = 'trips' | 'km' | 'auctions' | 'gold' | 'staff' | 'trucks' | 'office' | 'staffTrips';
export interface Goal {
  kind: GoalKind;
  need: number;
  prize: number;
}
const LIST: Goal[] = [
  { kind: 'trips', need: 1, prize: 1000 },
  { kind: 'auctions', need: 1, prize: 2500 },
  { kind: 'trips', need: 3, prize: 3000 },
  { kind: 'staff', need: 1, prize: 4000 },
  { kind: 'trucks', need: 1, prize: 5000 },
  { kind: 'gold', need: 1, prize: 5000 },
  { kind: 'staffTrips', need: 10, prize: 6000 },
  { kind: 'office', need: 1, prize: 8000 },
  { kind: 'auctions', need: 3, prize: 8000 },
  { kind: 'km', need: 100, prize: 9000 },
  { kind: 'staff', need: 3, prize: 12000 },
  { kind: 'office', need: 2, prize: 20000 },
];
const LOOP: Goal[] = [
  { kind: 'trips', need: 5, prize: 8000 },
  { kind: 'auctions', need: 2, prize: 6000 },
  { kind: 'km', need: 150, prize: 9000 },
];
export const goalOf = (i: number): Goal => LIST[i] ?? LOOP[(i - LIST.length) % LOOP.length];
/** contador bruto; 'staff', 'trucks' e 'office' são o que você TEM, os outros contam desde o começo do objetivo */
function count(s: Slot, k: GoalKind): number {
  const c = s.co;
  if (k === 'trips') return s.trips;
  if (k === 'km') return s.km;
  if (k === 'staff') return c.staff.length;
  if (k === 'trucks') return c.staff.filter((d) => d.truck > 0).length;
  return c[k];
}
const OWN: GoalKind[] = ['staff', 'trucks', 'office'];
export function goalNow(s: Slot): Goal & { have: number; done: boolean } {
  const g = goalOf(s.co.goal);
  const have = Math.max(0, Math.min(g.need, Math.floor(count(s, g.kind) - (OWN.includes(g.kind) ? 0 : s.co.goal0))));
  return { ...g, have, done: have >= g.need };
}
/** entrega o prêmio e passa ao próximo */
export function claimGoal(s: Slot): number {
  const g = goalNow(s);
  if (!g.done) return 0;
  s.money += g.prize;
  s.co.goal++;
  s.co.goal0 = count(s, goalOf(s.co.goal).kind);
  return g.prize;
}
