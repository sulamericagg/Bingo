/* ============================================================
 *  O JEITO DE CADA CAMINHÃO — todos os números da suspensão num lugar só: peso, balanço, amortecedor, curso até o para-lama,
 *  inclinação na curva, cabine. A altura escolhida na oficina muda o curso e a dureza: rebaixado é duro, levantado balança.
 *    const r = rideOf(look, kit.def, [{ wheels, kind }]);   new Feel(rig, road, { ...r })
 * ============================================================ */
import type { TruckLook } from './custom/look';
import { cartSus, susOf } from './custom/look';
import { type Chassis, susGap } from './kit/chassis';
import type { ChassisId } from './kit/spec';
import type { AxleRide, BodyRide } from './susp';

interface Cavalo {
  /** peso nas molas, sem os eixos (t); quanto dele fica no eixo da frente (0..1); altura do centro sobre os eixos (m) */
  m: number;
  frente: number;
  h: number;
  /** balanços por segundo, vazio e cheio */
  hz: [number, number];
  /** amortecedor fechando e abrindo, vazio (1 = não balança) */
  amort: [number, number];
  /** quanto empina e mergulha; dureza na curva (1 = a do avançado); torção do quadro (vezes por segundo) */
  mergulho: number;
  curva: number;
  torce: number;
  /** vão entre o pneu da frente e a lataria na altura de fábrica (scripts/dev/folga.ts mede) */
  vao: number;
  /** cabine nos coxins: balanços por segundo e amortecedor */
  cabine: [number, number];
}
/** cabine avançada: alta, em cima do eixo, balança mais. Bicudo: comprido e manso. Toco: leve e seco. */
export const CAVALOS: Record<ChassisId, Cavalo> = {
  avancado: { m: 6.6, frente: 0.62, h: 1.05, hz: [1.19, 1.04], amort: [0.13, 0.3], mergulho: 1.25, curva: 1, torce: 5, vao: 0.116, cabine: [1.75, 0.47] },
  bicudo: { m: 6.9, frente: 0.55, h: 0.95, hz: [1.14, 1.01], amort: [0.13, 0.28], mergulho: 1.05, curva: 0.95, torce: 4.4, vao: 0.16, cabine: [1.9, 0.48] },
  toco: { m: 3.1, frente: 0.55, h: 0.85, hz: [1.33, 1.12], amort: [0.12, 0.27], mergulho: 0.85, curva: 0.45, torce: 4.2, vao: 0.087, cabine: [2.3, 0.50] },
  vovo: { m: 6.4, frente: 0.55, h: 0.9, hz: [1.22, 1.04], amort: [0.1, 0.2], mergulho: 1.2, curva: 0.85, torce: 3.8, vao: 0.16, cabine: [2.4, 0.47] },
  caixote: { m: 6.2, frente: 0.63, h: 1, hz: [1.22, 1.06], amort: [0.12, 0.26], mergulho: 1.25, curva: 0.95, torce: 4.6, vao: 0.104, cabine: [2, 0.48] },
  gota: { m: 6.8, frente: 0.58, h: 0.9, hz: [1.1, 1], amort: [0.17, 0.36], mergulho: 0.9, curva: 1.15, torce: 6, vao: 0.11, cabine: [1.6, 0.52] },
  tita: { m: 7.6, frente: 0.62, h: 1.15, hz: [1.12, 1], amort: [0.13, 0.3], mergulho: 1.25, curva: 1.1, torce: 5, vao: 0.093, cabine: [1.55, 0.47] },
  redondo: { m: 6.6, frente: 0.55, h: 0.92, hz: [1.17, 1.02], amort: [0.12, 0.25], mergulho: 1.1, curva: 0.9, torce: 4.2, vao: 0.121, cabine: [2, 0.48] },
  quadrado: { m: 6.9, frente: 0.56, h: 0.95, hz: [1.16, 1.02], amort: [0.13, 0.28], mergulho: 1.08, curva: 0.95, torce: 4.5, vao: 0.119, cabine: [1.9, 0.48] },
};
export type CartKind = 'graneleira' | 'tanque' | 'prancha' | 'gaiola' | 'dolly';
interface Reboque {
  m: number;
  h: number;
  /** quanto o centro da carga fica acima do centro do reboque vazio */
  alto: number;
  hz: [number, number];
  amort: [number, number];
  curva: number;
  torce: number;
  vao: number;
  /** peso de cada eixo com as rodas (t) */
  eixo: number;
}
export const REBOQUES: Record<CartKind, Reboque> = {
  graneleira: { m: 4.4, h: 0.95, alto: 0.7, hz: [1.38, 1.01], amort: [0.13, 0.27], curva: 1, torce: 8, vao: 0.105, eixo: 0.78 },
  tanque: { m: 4.6, h: 1.25, alto: 0.75, hz: [1.31, 0.97], amort: [0.12, 0.25], curva: 1.05, torce: 13, vao: 0.105, eixo: 0.78 },
  prancha: { m: 5, h: 0.6, alto: 0.95, hz: [1.42, 1.06], amort: [0.15, 0.3], curva: 1.1, torce: 4.5, vao: 0.03, eixo: 0.7 },
  gaiola: { m: 4, h: 0.95, alto: 0.95, hz: [1.38, 1], amort: [0.12, 0.24], curva: 0.95, torce: 5.5, vao: 0.105, eixo: 0.78 },
  dolly: { m: 3.4, h: 0.5, alto: 0, hz: [1.42, 1.16], amort: [0.16, 0.3], curva: 1, torce: 14, vao: 0.105, eixo: 0.78 },
};
export interface RideSpec {
  truck: BodyRide;
  carts: BodyRide[];
  /** cabine: balanço e amortecedor */
  cabin: [number, number];
  /** pino-rei no cavalo (z) */
  king: number;
}
const span = (v: number) => Math.max(0.01, Math.min(0.125, v));
/** z de cada eixo, da frente para trás, tirado das rodas do modelo */
export function axlesOf(wheels: { position: { z: number } }[]): number[] {
  const l: number[] = [];
  for (const w of wheels) if (!l.some((z) => Math.abs(z - w.position.z) < 0.1)) l.push(w.position.z);
  return l.sort((a, b) => b - a);
}
/** o balanço muda com a altura: rebaixado endurece, levantado amolece um pouco */
const firm = (rise: number): number => (rise < 0 ? 1 - rise * 3.4 : 1 - Math.min(0.16, rise * 0.45));
export function truckRide(look: Pick<TruckLook, 'chassis' | 'susF' | 'susR' | 'bed'>, def: Pick<Chassis, 'front' | 'rear' | 'r' | 'xf' | 'xr'>): BodyRide {
  const c = CAVALOS[look.chassis] ?? CAVALOS.avancado;
  const [f, r] = susOf(look);
  const big = def.r / 0.52;
  const rear = def.rear;
  const zc = rear.reduce((a, b) => a + b, 0) / rear.length;
  const ax = (z: number, front: boolean): AxleRide => ({
    z,
    hw: front ? def.xf : def.xr,
    r: def.r,
    g: front ? 0 : 1,
    mu: (front ? 0.62 : 1.02) * big ** 1.6,
    kt: (front ? 950 : 1750) * big ** 1.2,
    up: span(front ? c.vao + f : Math.min(susGap(r), big < 1 ? 0.065 + r : 1)),
    down: 0.085,
    kr: (front ? 165 : 575 / rear.length) * c.curva,
  });
  const k = firm((f + r) / 2);
  return {
    axles: [ax(def.front, true), ...rear.map((z) => ax(z, false))],
    m: c.m,
    cg: zc + (def.front - zc) * c.frente,
    h: c.h + Math.max(f, r) * 0.6,
    ry2: 3.1 * big ** 2,
    rx2: 0.85 * big ** 2,
    hz: [c.hz[0] * k, c.hz[1] * k],
    bump: [c.amort[0], c.amort[0] * 0.8],
    rebound: [c.amort[1], c.amort[1] * 0.8],
    full: 9 * big ** 3,
    twist: c.torce,
    dive: c.mergulho,
    curva: 0.6,
    sag: 0.3,
  };
}
export function cartRide(kind: CartKind, len: number, wheels: { position: { x: number; y: number; z: number } }[], rise: [number, number] = [0, 0]): BodyRide {
  const c = REBOQUES[kind];
  const z = axlesOf(wheels);
  const w = wheels[0]?.position;
  const r = w?.y ?? 0.5;
  const hw = Math.abs(w?.x ?? 0.95);
  const long = len / 10.5;
  const L = Math.max(3, len + 3);
  const k = firm(rise[1]);
  return {
    axles: z.map((q) => ({ z: q, hw, r, g: 0, mu: c.eixo, kt: 1750, up: span(c.vao + Math.min(...rise)), down: 0.08, kr: 380 * c.curva })),
    m: c.m * Math.max(0.35, long),
    cg: len * 0.43,
    h: c.h + rise[1] * 0.6,
    tall: c.alto,
    ry2: (L * L) / 12,
    rx2: 0.95,
    hz: [c.hz[0] * k, c.hz[1] * k],
    bump: [c.amort[0], c.amort[0] * 0.75],
    rebound: [c.amort[1], c.amort[1] * 0.75],
    full: 9 * z.length,
    twist: c.torce,
    dive: 1.1,
    curva: 0.6,
    sag: 0.25,
  };
}
/** o conjunto inteiro, na ordem: caminhão e cada reboque */
export function rideOf(look: Pick<TruckLook, 'chassis' | 'susF' | 'susR' | 'bed'>, def: Pick<Chassis, 'front' | 'rear' | 'r' | 'xf' | 'xr' | 'king'>, carts: { wheels: { position: { x: number; y: number; z: number } }[]; kind: CartKind; len: number }[]): RideSpec {
  const c = CAVALOS[look.chassis] ?? CAVALOS.avancado;
  return {
    truck: truckRide(look, def),
    carts: carts.map((q, i) => cartRide(q.kind, q.len, q.wheels, i === carts.length - 1 ? cartSus(look, carts.length) : [cartSus(look, 2)[0], cartSus(look, 2)[0]])),
    cabin: c.cabine,
    king: 0.35,
  };
}
/** tipo do reboque pelo que ele leva (ouro/loads.ts) */
export const kindOf = (h: { grain?: boolean; tank?: unknown; cage?: boolean }): CartKind => (h.tank ? 'tanque' : h.cage ? 'gaiola' : h.grain ? 'graneleira' : 'prancha');
