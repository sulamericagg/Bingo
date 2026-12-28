/* OURO TRUCK — save: três espaços no aparelho (bw-ouro). Aparência do caminhão é só dado (TruckLook). */
import { LOOK_GOLD, type TruckLook } from '../../3d/vehicle/custom/look';
import type { Job } from './freight';

export interface Slot {
  money: number;
  day: number;
  town: number;
  trips: number;
  km: number;
  look: TruckLook;
  cam: number;
  /** viagem em andamento (fechou o app no meio) */
  trip: { job: Job; s: number; dmg: number; sec: number } | null;
  last: number;
  v: 1;
}
const KEY = 'bw-ouro';
interface File {
  sel: number;
  best: number;
  slots: (Slot | null)[];
}
export function load(): File {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? 'null') as File | null;
    if (o && Array.isArray(o.slots)) {
      while (o.slots.length < 3) o.slots.push(null);
      for (const s of o.slots) if (s) s.look = { ...LOOK_GOLD, ...s.look };
      return o;
    }
  } catch {
    /* save estragado: começa outro sem apagar nada até gravar */
  }
  return { sel: 0, best: 0, slots: [null, null, null] };
}
export function store(f: File): void {
  f.best = Math.max(f.best, ...f.slots.map((s) => s?.trips ?? 0));
  try {
    localStorage.setItem(KEY, JSON.stringify(f));
  } catch {
    /* sem espaço */
  }
}
export const fresh = (rich: boolean): Slot => ({ money: rich ? 500000 : 1500, day: 1, town: 0, trips: 0, km: 0, look: { ...LOOK_GOLD }, cam: 0, trip: null, last: Date.now(), v: 1 });
export type SaveFile = File;
