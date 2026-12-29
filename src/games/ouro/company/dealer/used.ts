/* OURO TRUCK — MERCADO DE USADOS: ofertas do dia (iguais para o mesmo save até virar o dia), com km, desgaste e desconto. */
import type { Slot } from '../../save';
import { newWear, WHEELS } from '../../wear';
import { MODELS, modelOf, newTruck, type Owned } from '../trucks';

export interface Offer {
  key: string;
  truck: Owned;
  km: number;
  price: number;
}
const DAY = 86_400_000;
/** cores discretas de caminhão usado: [lataria, segunda cor] */
const TONES: [string, string][] = [
  ['#e9e6dd', '#8d949c'], ['#8d949c', '#2b3036'], ['#7a1c18', '#e9e6dd'], ['#14305e', '#c9cfd4'], ['#4b5a3c', '#d8cbb0'], ['#6b3a1e', '#e8cf9a'], ['#2b3036', '#c98a1a'], ['#c9b98a', '#6b3a1e'], ['#3f6f86', '#e9eef5'],
];

function dice(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let q = Math.imul(a ^ (a >>> 15), a | 1);
    q ^= q + Math.imul(q ^ (q >>> 7), q | 61);
    return ((q ^ (q >>> 14)) >>> 0) / 4294967296;
  };
}
/** o que está à venda hoje; o que ele já levou sai da fila */
export function usedToday(s: Slot, now = Date.now()): Offer[] {
  const day = Math.floor(now / DAY);
  const r = dice(day * 7919 + 13);
  const L: Offer[] = [];
  for (let i = 0; i < 5; i++) {
    const m = MODELS[Math.floor(r() * MODELS.length)];
    const age = 0.25 + r() * 0.75;
    const truck = newTruck(m, 0);
    const c = TONES[Math.floor(r() * TONES.length)];
    truck.look = { ...truck.look, body: c[0], trim: c[1], finish: 'brilho', livery: r() < 0.5 ? 'liso' : truck.look.livery };
    truck.eng = r() < 0.2 ? 1 : 0;
    truck.dirt = Math.round((0.15 + 0.5 * r() * age) * 100) / 100;
    const w = newWear();
    const cut = (k: number) => Math.round(100 - age * k * (0.5 + 0.5 * r()));
    for (const p of ['motor', 'radiador', 'alternador', 'tanque', 'suspensao'] as const) w[p] = cut(52);
    for (let q = 0; q < WHEELS; q++) (w.pneu[q] = cut(66)), (w.freio[q] = cut(60));
    truck.wear = w;
    // vale entre 72% (pouco rodado) e 45% (muito rodado) do novo
    const full = Math.max(25_000, modelOf(m.id).price) + (truck.eng ? 12_000 : 0);
    L.push({ key: `${day}:${i}`, truck, km: Math.round((60 + age * 740) * 10) * 100, price: Math.round((full * (0.76 - 0.31 * age)) / 100) * 100 });
  }
  const gone = s.usedGone ?? [];
  return L.filter((o) => !gone.includes(o.key));
}
/** compra: entra na frota do jeito que está, e já é o caminhão dele */
export function buyUsed(s: Slot, o: Offer): boolean {
  if (o.price > s.money) return false;
  s.money -= o.price;
  const id = 1 + s.fleet.reduce((n, f) => Math.max(n, f.id), 0);
  s.fleet.push({ ...o.truck, id });
  s.fleet[s.cur].look = s.look;
  s.cur = s.fleet.length - 1;
  s.look = s.fleet[s.cur].look;
  const day = o.key.split(':')[0];
  s.usedGone = [...(s.usedGone ?? []).filter((k) => k.startsWith(`${day}:`)), o.key];
  return true;
}
