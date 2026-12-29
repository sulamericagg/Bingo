/* OURO TRUCK — save: três espaços no aparelho (bw-ouro). Aparência do caminhão é só dado (TruckLook). */
import { LOOK_GOLD, type TruckLook } from '../../3d/vehicle/custom/look';
import { newTruck, MODELS, type Owned } from './company/trucks';
import { newCompany, type Company } from './company/staff';
import type { Fine } from './care';
import { TOWNS } from './freight';
import type { Firm } from './company/firm';
import type { Trip } from './trip';
import { estoqueDe, type Estoque } from './posto/acampaE';
import { corpoDe, type Corpo } from './posto/energia';

export interface Slot {
  money: number;
  day: number;
  town: number;
  trips: number;
  km: number;
  look: TruckLook;
  cam: number;
  /** viagem em andamento (fechou o app no meio) */
  trip: Trip | null;
  last: number;
  /** a empresa: funcionários, escritório, leilões ganhos, objetivos */
  co: Company;
  /** caminhões dele; `cur` é o que está em uso (o visual dele é `look`) */
  fleet: Owned[];
  cur: number;
  /** peças compradas: 'categoria:opção' */
  own: string[];
  /** nome, sede, motorista, logotipo e cor (company/firm.ts); save antigo não tem */
  firm?: Firm;
  fuel?: number;
  /** energia, sede e o que tem na sacola (posto/energia.ts); save antigo não tem */
  corpo?: Corpo;
  /** louça e banquinhos da caixa-cozinha da carreta (posto/acampaE.ts); save antigo não tem */
  caixa?: Estoque;
  /** multas a pagar (care.ts) */
  fines: Fine[];
  v: 2;
}
const KEY = 'bw-ouro';
interface File {
  sel: number;
  best: number;
  slots: (Slot | null)[];
}
/** save antigo (v 1, sem empresa) abre com os valores padrão */
function upgrade(s: Slot): void {
  s.look = { ...LOOK_GOLD, ...s.look };
  s.co = { ...newCompany(Date.now()), ...s.co };
  s.fleet = s.fleet?.length ? s.fleet : [{ ...newTruck(MODELS[0]), look: s.look }];
  for (const f of s.fleet) f.look = { ...LOOK_GOLD, ...f.look };
  s.fleet.forEach((f, i) => (f.id ??= i + 1));
  // cidade que sumiu do mapa numa versão nova: volta para a primeira
  if (!TOWNS[s.town]) s.town = 0;
  s.co.staff = s.co.staff.filter((d) => d && d.name);
  for (const d of s.co.staff) if (!d.run?.job || !TOWNS[d.run.job.to]) d.run = null;
  s.co.won = s.co.won.filter((j) => TOWNS[j.from] && TOWNS[j.to]);
  s.co.done ??= [];
  s.cur = s.fleet[s.cur] ? s.cur : 0;
  s.fleet[s.cur].look = s.look;
  s.own ??= [];
  s.fines ??= [];
  corpoDe(s);
  estoqueDe(s);
  s.v = 2;
}
export function load(): File {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? 'null') as File | null;
    if (o && Array.isArray(o.slots)) {
      while (o.slots.length < 3) o.slots.push(null);
      for (const s of o.slots) if (s) upgrade(s);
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
export const fresh = (rich: number): Slot => ({ money: Math.max(rich, 1500), day: 1, town: 0, trips: 0, km: 0, look: { ...LOOK_GOLD }, cam: 0, trip: null, last: Date.now(), co: newCompany(Date.now()), fleet: [{ ...newTruck(MODELS[0]), dirt: 0.6 }], cur: 0, own: [], fines: [], v: 2 });
export type SaveFile = File;
