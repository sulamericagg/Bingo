/* ============================================================
 *  OURO TRUCK — o que vai em cima da carreta em cada frete: reboque certo, modelo da carga e jeito de carregar.
 *  Granel vai na graneleira; o resto na prancha, com os modelos de src/3d/vehicle/cargo ou estes daqui.
 * ============================================================ */
import * as THREE from 'three';
import { S } from '../../3d/model/mats';
import { type Mb, part } from '../../3d/model/mb';
import { CARGAS, type CargaId } from '../../3d/vehicle/cargo';
import type { BedKind } from '../../3d/vehicle/kit/bedspec';
import type { LoadWay } from '../../3d/vehicle/loader';
import { buildGrain, buildLowboy, type TrailerParts } from '../garimpo/models/trailers';
import { CARGO, type Cargo, type RigKind } from './freight';
import { type BoxKind, buildCaneSemi, buildTrain, canePile, logPile, TRAIN } from './combos';
import { buildTank, type TankKind } from './tanker';
import { belt, feed, fridges, fruit, medicine, sofas, toys } from './goods';

function bricks(b: Mb): void {
  const n = b.far ? 1 : b.lo ? 3 : 7;
  for (let i = 0; i < 6; i++)
    for (const x of [-0.62, 0.62]) {
      const z = -3.6 + i * 1.44;
      b.use(S.wood, 0xa87a46).box(1.16, 0.12, 1.2, x, 0.06, z, 0.01);
      for (let k = 0; k < n; k++) {
        const h = 1.12 / n;
        b.use([0.9, 0, 0.1, 0.2], new THREE.Color(0xb5532f).multiplyScalar(0.86 + ((i * 5 + k * 3 + (x > 0 ? 2 : 0)) % 7) * 0.035).getHex()).box(1.1 - (k % 2) * 0.012, h - (b.far ? 0 : 0.012), 1.12 - (k % 2) * 0.012, x, 0.13 + h * (k + 0.5), z, 0.006);
      }
      b.fine(() => {
        b.use([0.9, 0, 0.1, 0.2], 0x7d3820);
        for (let k = 0; k < 7; k++) for (let q = 0; q < 5; q++) b.box(0.012, 0.13, 0.01, x - 0.44 + q * 0.22 + (k % 2) * 0.11, 0.21 + k * 0.16, z + 0.557, 0).box(0.01, 0.13, 0.012, x + (x > 0 ? 0.547 : -0.547), 0.21 + k * 0.16, z - 0.44 + q * 0.22 + (k % 2) * 0.11, 0);
      });
      belt(b, z, 1.2, 1.26);
    }
}
function logs(b: Mb): void {
  const r = 0.27;
  const L = 8.6;
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 4 - (row % 2 ? 1 : 0) - (row > 2 ? 1 : 0); i++) {
      const x = (i - (3 - (row % 2 ? 1 : 0) - (row > 2 ? 1 : 0)) / 2) * r * 2.04;
      const y = 0.12 + r + row * r * 1.74;
      const q = r * (0.9 + ((i * 7 + row * 5) % 5) * 0.025);
      const o = (((i * 3 + row) % 4) - 1.5) * 0.09;
      b.use([0.95, 0, 0.1, 0.35], [0x6b4a2e, 0x7a5636, 0x5f4128][(i + row) % 3]).lathe([[q, -L / 2 + o], [q * 1.04, -L / 5], [q * 0.97, L / 6], [q * 0.94, L / 2 + o]], 'z', x, y, 0, b.lo ? 10 : 20);
      b.use(S.wood, 0xd2a468).lathe([[0, L / 2 + o - 0.002], [q * 0.94, L / 2 + o]], 'z', x, y, 0, b.lo ? 10 : 20).lathe([[q, -L / 2 + o], [0, -L / 2 + o + 0.002]], 'z', x, y, 0, b.lo ? 10 : 20);
      b.fine(() => b.use(S.wood, 0xa87a46).lathe([[q * 0.55, L / 2 + o + 0.002], [q * 0.6, L / 2 + o + 0.003]], 'z', x, y, 0, 18));
    }
  b.use(S.iron, 0x3c4248);
  for (const z of [-3.4, -1.2, 1.2, 3.4]) {
    b.box(2.5, 0.12, 0.12, 0, 0.06, z, 0.01);
    for (const s of [1, -1]) b.box(0.09, 1.9, 0.11, s * 1.2, 0.95, z, 0.012);
  }
  for (const z of [-2.3, 2.3]) belt(b, z, 1.12, 1.95);
}
function crates(b: Mb): void {
  for (let i = 0; i < 4; i++) {
    const z = -3.4 + i * 2.26;
    b.use(S.wood, 0xa87a46).box(2.1, 0.14, 2.0, 0, 0.07, z, 0.01);
    b.use(S.wood, [0xc99a5c, 0xbd8f52, 0xc7955a, 0xb88a50][i]).box(2.0, 1.6, 1.9, 0, 0.94, z, 0.02);
    b.use(S.wood, 0x9a6f3e);
    b.both(() => {
      for (const q of [-0.9, 0, 0.9]) b.box(0.05, 1.6, 0.14, 1.02, 0.94, z + q, 0.008);
      for (const y of [0.24, 1.64]) b.box(0.05, 0.14, 1.94, 1.03, y, z, 0.008);
      b.fine(() => b.bar([1.03, 0.3, z - 0.85], [1.03, 1.58, z + 0.85], 0.045, 4));
    });
    for (const y of [0.24, 1.64]) b.box(2.04, 0.14, 0.05, 0, y, z + 0.96, 0.008).box(2.04, 0.14, 0.05, 0, y, z - 0.96, 0.008);
    belt(b, z, 1.06, 1.76);
  }
}
/** carreta montada para uma carga, com a carga em cima (granel: `setLoad`) */
/** SUSPENSÃO DA CARRETA: a frente acompanha a 5ª roda e as últimas rodas arqueiam. Os eixos ficam no chão. */
export class Rake {
  /** tudo o que sobe (o resto da raiz são rodas e eixos) */
  readonly stance = new THREE.Group();
  /** altura no pino-rei e nas últimas rodas (m) */
  f = 0;
  r = 0;
  constructor(
    private cart: TrailerParts,
    private len: number,
    private min: number,
  ) {
    this.stance.name = 'stance';
    const stay = new Set<THREE.Object3D>([...cart.wheels, ...(cart.axle ? [cart.axle] : [])]);
    for (const q of [...cart.root.children]) if (!stay.has(q)) this.stance.add(q);
    cart.root.add(this.stance);
  }
  set(f: number, r: number): void {
    r = Math.max(this.min, r);
    if (Math.abs(f - this.f) < 1e-4 && Math.abs(r - this.r) < 1e-4) return;
    this.f = f;
    this.r = r;
    // gira no pino-rei: o engate não sai do lugar
    const a = (r - f) / this.len;
    this.stance.position.set(0, r, -1.2 * a);
    this.stance.rotation.x = a;
    this.cart.air?.(this.at);
  }
  /** quanto o quadro subiu neste z */
  at = (z: number): number => this.r + ((this.f - this.r) * z) / this.len;
}
/** um reboque do conjunto (o primeiro também) */
export interface Wagon {
  cart: TrailerParts;
  rake: Rake;
  boat: THREE.Object3D | null;
  len: number;
  /** z onde o próximo prende */
  hook: number;
  dolly?: boolean;
  rear: number;
  lamp: number;
}
export interface Cart {
  haul: Haul;
  /** todos os reboques, na ordem; sem isto é só um */
  units?: Wagon[];
  cart: TrailerParts;
  rake: Rake;
  boat: THREE.Object3D | null;
  /** z e altura das lanternas de trás */
  rear: number;
  lamp: number;
}
/** os reboques de um conjunto, um ou vários */
export const wagons = (c: Cart): Wagon[] => c.units ?? [{ cart: c.cart, rake: c.rake, boat: c.boat, len: c.haul.len, hook: 0, rear: c.rear, lamp: c.lamp }];
function train(haul: Haul, was: Cart | null): Cart {
  const { rig, box } = haul;
  if (was && was.haul.rig === rig && was.haul.box === box && was.haul.tank === haul.tank) return { ...was, haul };
  const units = buildTrain(rig!, box!, haul.tank).map((u): Wagon => {
    const boat = u.dolly || (box !== 'tora' && box !== 'cana') ? null : part(box === 'tora' ? logPile(u.box[0] - 0.2) : canePile(u.box[0] - 0.14), 30, 0.1);
    if (boat) u.cart.load.add(boat);
    return { cart: u.cart, rake: new Rake(u.cart, u.len, -0.09), boat, len: u.len, hook: u.hook, dolly: u.dolly, rear: u.rear, lamp: u.lamp };
  });
  const last = units[units.length - 1];
  return { haul, units, cart: units[0].cart, rake: units[0].rake, boat: units[0].boat, rear: last.rear, lamp: last.lamp };
}
/** inclina os reboques: os do meio andam nivelados na altura do cavalo; só o último arqueia atrás */
export function rakeAll(c: Cart, f: number, r: number): void {
  const L = wagons(c);
  L.forEach((u, i) => u.rake.set(f, i === L.length - 1 ? r : f));
}
export function buildCart(c: Cargo, tier: number, was: Cart | null = null, rig?: RigKind): Cart {
  const haul = haulOf(c, rig);
  if (rig) return train(haul, was);
  was?.boat?.removeFromParent();
  const same = was && !was.haul.rig && !was.haul.body && !was.haul.cage === !haul.cage && was.haul.grain === haul.grain && was.haul.tank === haul.tank && was.haul.len === haul.len;
  const cart = same ? was.cart : haul.cage ? buildCaneSemi(haul.len) : haul.tank ? buildTank(haul.len, haul.tank) : haul.grain ? buildGrain(haul.len, true, 3, true) : buildLowboy(haul.len, true);
  const rake = same ? was.rake : new Rake(cart, haul.len, haul.grain || haul.tank || haul.cage ? -0.09 : -0.02);
  const boat = haul.build?.(tier) ?? null;
  if (boat) {
    cart.load.add(boat);
    cart.setLoad(1);
  }
  return { haul, cart, rake, boat, rear: haul.tank ? -2.18 : haul.grain || haul.cage ? -1.72 : -1.96, lamp: haul.tank ? 0.98 : haul.grain || haul.cage ? 1.12 : 0.74 };
}
/** onde vão os adesivos da carreta (skin/cart.ts) */
export const skinOf = (h: Haul): boolean | 'tanque' => (h.tank || h.cage ? 'tanque' : !h.grain);
/** pinta o granel com a cor da carga (material só dele) */
/** cor da terra de fábrica da pilha (garimpo/models/trailers.ts): a tinta é relativa a ela */
const EARTH = new THREE.Color(0x8a5a36);
export function dye(cart: { load: THREE.Object3D }, c: Cargo, base = EARTH): void {
  cart.load.traverse((o) => {
    const h = o as THREE.Mesh;
    if (!h.isMesh) return;
    if (!h.userData.own) {
      h.userData.own = true;
      // clone() não leva o que o material lê por vértice (aspereza): sem isso a pilha fica espelhada
      const m = h.material as THREE.Material;
      const k = m.clone();
      // o material da lataria só lê a cor por vértice: aqui ela também passa pela tinta da carga
      k.onBeforeCompile = (sh, r) => {
        m.onBeforeCompile(sh, r);
        sh.fragmentShader = sh.fragmentShader.replace('diffuseColor.rgb = col * (', 'diffuseColor.rgb = col * diffuse * (');
      };
      const key = `${m.customProgramCacheKey()}-carga`;
      k.customProgramCacheKey = () => key;
      h.material = k;
    }
    const q = (h.material as THREE.MeshLambertMaterial).color.set(CARGO[c].color);
    q.setRGB(q.r / base.r, q.g / base.g, q.b / base.b);
  });
}
export interface Haul {
  /** comprimento da carreta (m); granel = graneleira */
  len: number;
  grain: boolean;
  /** carreta-tanque, e de quê: a carga é líquida */
  tank?: TankKind;
  /** vai em cima do próprio caminhão, nesta carroceria (body.ts) */
  body?: BedKind;
  /** bitrem, rodotrem ou tritrem, e a caixa que ele leva */
  rig?: RigKind;
  box?: BoxKind;
  /** gaiola de cana */
  cage?: boolean;
  way: LoadWay;
  /** largura e altura com a carga (m) */
  w: number;
  h: number;
  /** 0 = aguenta tranco … 1 = vidro */
  frag: number;
  wide: boolean;
  build: ((tier: number) => THREE.Object3D) | null;
}
const MODEL: Partial<Record<Cargo, CargaId>> = { iate: 'iate', escavadeira: 'escavadeira', trator: 'trator', tubo: 'tubos', vidro: 'vidro', animais: 'animais', forno: 'forno' };
const OWN: Partial<Record<Cargo, (b: Mb) => void>> = { tijolo: bricks, madeira: logs, motor: crates, racao: feed, geladeira: fridges, movel: sofas, fruta: fruit, brinquedo: toys, remedio: medicine };
const FRAG: Partial<Record<Cargo, number>> = { vidro: 1, animais: 0.8, geladeira: 0.4, fruta: 0.35, iate: 0.4, remedio: 0.35 };
const WAY: Partial<Record<CargaId, LoadWay>> = { iate: 'portico', tubos: 'portico', conteiner: 'portico', vidro: 'garfo', animais: 'garfo', escavadeira: 'rampa', trator: 'rampa', foraestrada: 'rampa' };
const BOX: Partial<Record<Cargo, BoxKind>> = { areia: 'basculante', brita: 'basculante', minerio: 'basculante', combustivel: 'tanque', leite: 'tanque', madeira: 'tora', cana: 'cana' };
export function haulOf(c: Cargo, rig?: RigKind): Haul {
  const d = CARGO[c];
  if (rig) {
    const box = BOX[c] ?? 'graneleiro';
    const heap = box === 'graneleiro' || box === 'basculante';
    return { len: TRAIN[rig][0].len, grain: heap, rig, box, ...(box === 'tanque' ? { tank: c === 'leite' ? 'leite' : 'combustivel' } : {}), way: heap ? 'granel' : box === 'tanque' ? 'liquido' : 'portico', w: 2.6, h: box === 'cana' ? 2.5 : box === 'tora' ? 1.7 : box === 'tanque' ? 3.9 : 3, frag: 0, wide: false, build: null };
  }
  if (d.bed === 'gaiola') return { len: 10.5, grain: false, cage: true, way: 'portico', w: 2.6, h: 2.5, frag: 0, wide: false, build: () => part(canePile(12.5), 30, 0.12) };
  if (d.bed === 'granel') return { len: 10.5, grain: true, way: 'granel', w: 2.6, h: 3, frag: 0, wide: false, build: null };
  if (d.bed === 'tanque') return { len: 10.4, grain: false, tank: c === 'leite' ? 'leite' : 'combustivel', way: 'liquido', w: 2.6, h: 3.9, frag: 0, wide: false, build: null };
  const own = OWN[c];
  const frag = FRAG[c] ?? 0;
  if (own) return { len: 11, grain: false, way: 'garfo', w: 2.6, h: 2.2, frag, wide: false, build: () => part(own, 30, 0.12) };
  const g = CARGAS[MODEL[c] ?? 'conteiner'];
  return { len: Math.max(9.4, (g as { prancha?: number }).prancha ?? 10.4), grain: false, way: WAY[g.id as CargaId] ?? 'portico', w: g.tamanho[0], h: g.tamanho[1], frag, wide: !!d.escort, build: (tier) => g.build(tier) };
}
