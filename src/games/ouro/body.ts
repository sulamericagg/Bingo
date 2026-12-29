/* ============================================================
 *  OURO TRUCK — CAMINHÃO COM CARROCERIA na viagem (regras em docs/OURO-CARROCERIA.md): o que cabe vai em cima dele, sem carreta;
 *  o que não cabe vai na carreta, e a carroceria fica no pátio (o Toco não puxa: a empresa empresta um cavalo).
 *  Para a viagem a "carreta" vira um corpo sem malha, colado no eixo de trás (Rig.whole).
 * ============================================================ */
import * as THREE from 'three';
import { S, solidMat } from '../../3d/model/mats';
import { type Mb, part, type P3 } from '../../3d/model/mb';
import type { TruckLook } from '../../3d/vehicle/custom/look';
import { type BedKind, bedKind, fits, tonsOn } from '../../3d/vehicle/kit/bedspec';
import { CHASSIS } from '../../3d/vehicle/kit/chassis';
import type { TrailerParts } from '../garimpo/models/trailers';
import { CARGO, type Cargo, type Job } from './freight';
import { baixa, type Cart, dye, haulOf, Rake, tras } from './loads';

type Look = Pick<TruckLook, 'bed' | 'chassis'>;
/** o Toco sem carroceria escolhida tem o baú de fábrica */
const bedOf = (l: Look): string => (l.chassis === 'toco' && !bedKind(l.bed) ? 'bau' : l.bed);
/** carroceria que leva esta carga em cima do caminhão; null = vai na carreta */
export const rides = (l: Look, c: Cargo): BedKind | null => (fits(bedOf(l), c) ? bedKind(bedOf(l)) : null);
/** tem carroceria, mas esta carga pede carreta */
export const swaps = (l: Look, c: Cargo): boolean => !!bedKind(bedOf(l)) && !rides(l, c);
const FULL: Partial<Record<BedKind, [string, (c: Cargo) => boolean]>> = {
  madeira: ['amarrada', (c) => c === 'racao' || c === 'adubo' || c === 'cafe'],
  cacamba: ['cheia', () => true],
  prancha: ['trator', (c) => c === 'trator'],
};
/** visual do caminhão nesta viagem: carroceria já com a carga dela, ou cavalo limpo para puxar */
export function tripLook<T extends TruckLook>(l: T, c: Cargo): T {
  if (swaps(l, c)) return { ...l, bed: 'nada', chassis: l.chassis === 'toco' ? 'avancado' : l.chassis };
  const k = rides(l, c);
  const f = k && FULL[k];
  if (!f || !f[1](c)) return l;
  const fin = l.bed.split('-')[1];
  return { ...l, bed: f[0] + (fin ? `-${fin}` : '') };
}
export const tonsFor = (l: Look, c: Cargo): number => (rides(l, c) ? tonsOn(bedOf(l), CARGO[c].t) : CARGO[c].t);
/** o frete como este caminhão leva: o que passa da carroceria não vai, e paga na mesma proporção */
export function aboard(l: Look, j: Job): Job {
  const k = tonsFor(l, j.cargo) / CARGO[j.cargo].t;
  return k < 1 ? { ...j, pay: Math.round((j.pay * k) / 50) * 50 } : j;
}

/** cor de fábrica da brita na caçamba (kit/bed.ts) */
const GRAVEL = new THREE.Color(0x8d8a84);
/** monte da caçamba com a cor da carga; a lataria tem sujeira própria, então o monte usa o material comum */
export function tintHeap(root: THREE.Object3D, c: Cargo): void {
  root.traverse((o) => {
    if (o.name !== 'carga') return;
    o.traverse((q) => {
      const m = q as THREE.Mesh;
      if (m.isMesh && !m.userData.own) m.material = solidMat();
    });
    dye({ load: o }, c, GRAVEL);
  });
}

const HL = 2.15;
/** carga pequena para a carroceria: y = 0 no assoalho, centro no meio */
function stack(c: Cargo): ((b: Mb) => void) | null {
  const tie = (b: Mb, z: number, w: number, h: number) => b.use([0.92, 0, 0, 0.05], 0xf07a1c).tube([[-1.17, -0.02, z], [-w - 0.02, h * 0.92, z], [-w * 0.8, h + 0.02, z], [w * 0.8, h + 0.02, z], [w + 0.02, h * 0.92, z], [1.17, -0.02, z]], 0.018, 5, 3);
  if (c === 'tijolo')
    return (b) => {
      for (const x of [-0.56, 0.56])
        for (const z of [-1.44, 0, 1.44]) {
          b.use(S.wood, 0xa87a46).box(1.04, 0.11, 1.24, x, 0.055, z, 0.01);
          const n = b.far ? 1 : 6;
          for (let i = 0; i < n; i++) b.use([0.92, 0, 0.12, 0.1], [0xb5532f, 0xa84a29, 0xbf5c35][(i + (z > 0 ? 1 : 0)) % 3]).box(i % 2 ? 1.0 : 1.02, 0.9 / n - 0.008, i % 2 ? 1.2 : 1.18, x, 0.11 + (0.9 / n) * (i + 0.5), z, 0.012);
        }
      for (const z of [-1.44, 0, 1.44]) tie(b, z, 1.08, 1.02);
    };
  if (c === 'madeira')
    return (b) => {
      const r = 0.2;
      [5, 4, 3].forEach((n, k) => {
        for (let i = 0; i < n; i++) {
          const x = (i - (n - 1) / 2) * 2 * r;
          const y = r + k * r * 1.74;
          b.use([0.95, 0, 0.15, 0.2], [0x6b4526, 0x5c3a20, 0x77502e][(i + k) % 3]).cyl(r - 0.004, HL * 2 - ((i * 7 + k * 3) % 4) * 0.07, 'z', x, y, 0, b.lo ? 10 : 18, 0.01);
          for (const s of [1, -1]) b.use([0.8, 0, 0.05, 0.1], 0xd3a567).cyl(r * 0.86, 0.012, 'z', x, y, s * (HL + 0.004), b.lo ? 10 : 18, 0);
        }
      });
      for (const z of [-1.2, 1.2]) tie(b, z, 0.66, 1.08);
    };
  if (c === 'tubo')
    return (b) => {
      const r = 0.34;
      [3, 2].forEach((n, k) => {
        for (let i = 0; i < n; i++)
          b.use([0.35, 0, 0.05, 0.05], 0x3f7fc0).lathe([[r - 0.05, -HL], [r, -HL], [r, HL], [r - 0.05, HL], [r - 0.05, -HL]], 'z', (i - (n - 1) / 2) * 2 * r, r + 0.03 + k * r * 1.74, 0, b.lo ? 16 : 32);
      });
      for (const z of [-1.2, 1.2]) tie(b, z, 0.8, 1.32);
    };
  if (c === 'motor')
    return (b) => {
      for (const z of [-1.1, 1.1]) {
        b.use(S.wood, 0xb98a50).box(1.7, 0.95, 1.7, 0, 0.6, z, 0.012);
        b.use(S.wood, 0x8f6636);
        for (const x of [-0.6, 0.6]) b.box(0.16, 0.12, 1.74, x, 0.06, z, 0.01);
        for (const y of [0.2, 0.6, 1.0]) b.box(1.76, 0.1, 1.76, 0, y, z, 0.008);
        for (const x of [-0.82, 0.82]) for (const q of [-0.82, 0.82]) b.box(0.12, 0.96, 0.12, x, 0.61, z + q, 0.008);
        tie(b, z, 0.92, 1.1);
      }
    };
  return null;
}
/** corpo da viagem para quem leva em cima. `host` = quadro do caminhão, onde a carga fica presa */
export function buildBody(look: TruckLook, c: Cargo, kind: BedKind, host: THREE.Object3D): Cart {
  const { k, L, y, z1 } = onde(look);
  const root = new THREE.Group();
  const legs = new THREE.Group();
  root.add(legs);
  const load = new THREE.Group();
  load.position.set(0, y + 0.01, z1 - L / 2 - 0.05);
  load.scale.setScalar(k);
  host.add(load);
  const draw = kind === 'madeira' || kind === 'prancha' ? stack(c) : null;
  const boat = draw ? part(draw, 34, 0.1) : null;
  if (boat) load.add(boat);
  const cart: TrailerParts = { root, load, wheels: [], legs, setLoad: () => undefined, bay: { hw: 1.12 * k, z0: z1 - L, z1, top: y + 0.95 * k, floor: y + 0.05 }, hooks: [] };
  const d = haulOf(c);
  const way = kind === 'cacamba' ? 'granel' : 'garfo';
  return { haul: { len: WHOLE, grain: false, body: kind, way, w: 2.6, h: 1.4, frag: d.frag, wide: d.wide, build: null }, cart, rake: new Rake(cart, WHOLE, 0), boat, rear: z1 - L - 0.06, lamp: y - 0.42 };
}
/** medidas da carroceria: escala, comprimento, altura do assoalho e começo */
function onde(look: Look): { k: number; L: number; y: number; z1: number } {
  const def = CHASSIS[look.chassis as keyof typeof CHASSIS] ?? CHASSIS.avancado;
  const at = def.sockets.carroceria ?? { at: [0, def.run.y + 0.32, 1.98] as P3, len: 5.18 };
  const k = at.k ?? 1;
  return { k, L: (at.len ?? 5.18) * k, y: at.at[1], z1: at.at[2] };
}
/** comprimento e lanternas de trás desta viagem, sem montar nada */
export function medidas(look: TruckLook, c: Cargo): { len: number; rear: number; lamp: number; min: number; wide: boolean; body: BedKind | null } {
  const body = rides(look, c);
  const h = haulOf(c);
  if (!body) return { len: h.len, ...tras(h), min: baixa(h), wide: h.wide, body };
  const { L, y, z1 } = onde(look);
  return { len: WHOLE, rear: z1 - L - 0.06, lamp: y - 0.42, min: 0, wide: h.wide, body };
}
/** da quinta roda ao eixo de trás: com este comprimento o corpo de trás cai em cima do eixo do próprio caminhão */
const WHOLE = 0.35;
