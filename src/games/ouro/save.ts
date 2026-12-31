/* OURO TRUCK — save: três espaços no aparelho (bw-ouro). Aparência do caminhão é só dado (TruckLook). */
import { LOOK_GOLD, type TruckLook } from '../../3d/vehicle/custom/look';
import { KM_CARCARA, newTruck, MODELS, type Owned } from './company/trucks';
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
  /** quando a empresa foi criada; save antigo não tem */
  born?: number;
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
  /** dicas que já apareceram uma vez */
  dicas?: string[];
  /** energia, sede e o que tem na sacola (posto/energia.ts); save antigo não tem */
  corpo?: Corpo;
  /** louça e banquinhos da caixa-cozinha da carreta (posto/acampaE.ts); save antigo não tem */
  caixa?: Estoque;
  /** extrato do banco no telefone: `m` é o saldo já lançado; save antigo não tem */
  ext?: { m: number; l: { v: number; n: string; h: string }[] };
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
  // painel: o primeiro caminhão já veio rodado; os outros foram comprados novos
  for (const f of s.fleet) f.km ??= f.id === 1 && f.m === MODELS[0].id ? KM_CARCARA : 0;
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
/* NADA SE PERDE. Regras (docs/SAVES.md, prova em scripts/dev/saves.ts):
 *  - versão nova só acrescenta campo e preenche o que falta; nunca troca o sentido de um que já existe;
 *  - antes de gravar por cima, a cópia boa anterior fica em bw-ouro-bak;
 *  - save que não abre vai inteiro para bw-ouro-ruim e a cópia boa entra no lugar;
 *  - uma empresa estragada não derruba as outras. */
const BAK = KEY + '-bak';
const RUIM = KEY + '-ruim';
function abre(txt: string | null): { f: File; ruim: boolean } | null {
  if (!txt) return null;
  try {
    const o = JSON.parse(txt) as File | null;
    if (!o || !Array.isArray(o.slots)) return null;
    let ruim = false;
    while (o.slots.length < 3) o.slots.push(null);
    o.slots.forEach((s, i) => {
      if (!s) return;
      try {
        upgrade(s);
      } catch {
        o.slots[i] = null;
        ruim = true;
      }
    });
    return { f: o, ruim };
  } catch {
    return null;
  }
}
export function load(): File {
  let txt: string | null = null;
  let bak: string | null = null;
  try {
    txt = localStorage.getItem(KEY);
    bak = localStorage.getItem(BAK);
  } catch {
    /* sem armazenamento */
  }
  const a = abre(txt);
  if (a && !a.ruim) return a.f;
  const b = abre(bak);
  if (txt)
    try {
      localStorage.setItem(RUIM, txt);
    } catch {
      /* sem espaço */
    }
  if (a) {
    // só uma empresa não abriu: ela volta da cópia, as outras ficam como estão
    const o = JSON.parse(txt!) as File;
    a.f.slots.forEach((s, i) => !s && o.slots[i] && (a.f.slots[i] = b?.f.slots[i] ?? null));
    return a.f;
  }
  return b?.f ?? { sel: 0, best: 0, slots: [null, null, null] };
}
/** hora da última cópia: uma a cada 5 minutos de jogo basta, e na primeira gravação de cada abertura */
let copia = -1e9;
export function store(f: File): void {
  f.best = Math.max(f.best, ...f.slots.map((s) => s?.trips ?? 0));
  try {
    const antes = localStorage.getItem(KEY);
    if (antes && performance.now() - copia > 300_000 && abre(antes)?.ruim === false) {
      localStorage.setItem(BAK, antes);
      copia = performance.now();
    }
    localStorage.setItem(KEY, JSON.stringify(f));
  } catch {
    /* sem espaço: o que estava gravado continua lá */
  }
}
export const fresh = (rich: number): Slot => ({ money: Math.max(rich, 1500), day: 1, town: 0, trips: 0, km: 0, look: { ...LOOK_GOLD }, cam: 0, trip: null, last: Date.now(), born: Date.now(), co: newCompany(Date.now()), fleet: [{ ...newTruck(MODELS[0]), dirt: 0.6, km: KM_CARCARA }], cur: 0, own: [], fines: [], v: 2 });
export type SaveFile = File;
