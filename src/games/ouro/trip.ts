/* ============================================================
 *  OURO TRUCK — VIAGEM GUARDADA. Fechou o jogo no meio do frete: volta no mesmo ponto da estrada, na mesma faixa, no
 *  mesmo rumo, com a carreta solta ou engatada do jeito que estava, o estrago, as multas, a hora e a chuva.
 *  A posição é guardada em relação à estrada (metro, lado e rumo), e não em x/z: a origem do desenho muda no mapa grande.
 *    save.trip = noteTrip(...)          await openTrip(drive, trip, tick)
 * ============================================================ */
import type { Road } from '../../3d/road/road';
import type { Unit } from '../../3d/vehicle/rig';
import type { Drive } from './drive';
import type { Job } from './freight';
import { START } from './route';

/** metro da estrada, lado (+ = esquerda) e rumo em relação à pista */
export type Spot = [s: number, lat: number, yaw: number];
export interface Trip {
  job: Job;
  s: number;
  dmg: number;
  sec: number;
  /** hora do dia e chuva de quando parou */
  hour?: number;
  rain?: number;
  /** caminhão e carreta; save antigo não tem e volta no meio da faixa */
  at?: Spot;
  cart?: Spot;
  /** os outros reboques do bitrem, rodotrem ou tritrem */
  more?: Spot[];
  /** a carreta estava solta */
  loose?: boolean;
  /** estrago da carga e multas de radar desta viagem */
  goods?: number;
  fines?: number;
  /** quilômetros que faltavam (menu) */
  left?: number;
}
const O = [0, 0, 0, 0, 0];
const P = { s: 0, lat: 0 };
const cut = (v: number, k = 1000): number => Math.round(v * k) / k;
function spot(road: Road, u: Unit, near: number): Spot {
  road.project(u.x, u.z, near, P);
  road.sample(P.s, O);
  const a = u.yaw - O[3];
  return [cut(P.s), cut(P.lat), cut(Math.atan2(Math.sin(a), Math.cos(a)), 1e5)];
}
function put(road: Road, u: Unit, [s, lat, yaw]: Spot): void {
  road.sample(s, O);
  u.x = O[0] + Math.cos(O[3]) * lat;
  u.z = O[2] - Math.sin(O[3]) * lat;
  u.yaw = O[3] + yaw;
}
export function noteTrip(d: Drive, job: Job, sec: number, fines: number): Trip {
  const { rig, road } = d;
  const at = spot(road, rig.tr, rig.s);
  return { job, s: cut(rig.s), dmg: rig.dmg, sec: cut(sec), hour: cut(d.hour), rain: cut(d.rain), at, cart: spot(road, rig.tl[0], at[0] - rig.tl[0].len), loose: !rig.coupled, ...(rig.tl.length > 1 ? { more: rig.tl.slice(1).map((u, i) => spot(road, u, at[0] - rig.tl.slice(0, i + 2).reduce((a, q) => a + q.len, 0))) } : {}), goods: d.goods, fines, left: cut(Math.max(0, road.L - rig.s) / 1000, 10) };
}
const sound = (p?: Spot): p is Spot => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
/** abre a estrada e põe tudo no lugar. A carga já está em cima: quem saiu no meio do carregamento não espera de novo */
export async function openTrip(d: Drive, w: Trip, tick: (k: number) => Promise<void>): Promise<void> {
  let exact = sound(w.at) && sound(w.cart);
  // ainda na vaga de saída, com a carreta esperando: abre como saída, que é quando a carreta solta é sólida
  const bay = exact && !!w.loose && w.cart![0] < START + 5;
  await d.open(w.job, bay ? null : w.s, tick);
  if (!d.rig) return;
  if (bay) {
    d.loadTo = 1;
    d.skip();
  }
  d.hour = w.hour ?? d.hour;
  d.rain = w.rain ?? 0;
  // faltou a posição de algum reboque: o conjunto volta alinhado na faixa
  const { more } = w;
  if (d.rig.tl.length > 1 && !(Array.isArray(more) && more.length === d.rig.tl.length - 1 && more.every(sound))) exact = false;
  if (exact) {
    more?.forEach((q, i) => d.rig.tl[i + 1] && put(d.road, d.rig.tl[i + 1], q));
    d.rig.coupled = !w.loose;
    put(d.road, d.rig.tr, w.at!);
    put(d.road, d.rig.tl[0], w.cart!);
    d.rig.s = w.at![0];
  }
  d.wake(w.dmg, w.goods ?? 0);
}
