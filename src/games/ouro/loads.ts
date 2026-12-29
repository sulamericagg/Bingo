/* ============================================================
 *  OURO TRUCK — o que vai em cima da carreta em cada frete: reboque certo, modelo da carga e jeito de carregar.
 *  Granel vai na graneleira; o resto na prancha, com os modelos de src/3d/vehicle/cargo ou estes daqui.
 * ============================================================ */
import * as THREE from 'three';
import { S } from '../../3d/model/mats';
import { type Mb, part } from '../../3d/model/mb';
import { mound } from '../../3d/model/parts';
import { t } from '../../i18n';
import { defineThumbs, itemThumb } from '../../ui/itemthumb';
import { CARGAS, type CargaId } from '../../3d/vehicle/cargo';
import type { LoadWay } from '../../3d/vehicle/loader';
import { buildGrain, buildLowboy, type TrailerParts } from '../garimpo/models/trailers';
import { CARGO, type Cargo } from './freight';

/** pilha amarrada: cintas por cima, de borda a borda */
function belt(b: Mb, z: number, hw: number, h: number): void {
  b.use(S.plastic, 0x2f6fbf).box(hw * 2 + 0.02, 0.012, 0.06, 0, h + 0.007, z, 0).box(0.012, h, 0.06, hw + 0.006, h / 2, z, 0).box(0.012, h, 0.06, -hw - 0.006, h / 2, z, 0);
  b.use(S.steel, 0xb4b9bd).box(0.03, 0.16, 0.08, hw + 0.02, h * 0.4, z, 0.008);
}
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
export interface Cart {
  haul: Haul;
  cart: TrailerParts;
  boat: THREE.Object3D | null;
  /** z e altura das lanternas de trás */
  rear: number;
  lamp: number;
}
export function buildCart(c: Cargo, tier: number, was: Cart | null = null): Cart {
  const haul = haulOf(c);
  was?.boat?.removeFromParent();
  const same = was && was.haul.grain === haul.grain && was.haul.len === haul.len;
  const cart = same ? was.cart : haul.grain ? buildGrain(haul.len, true, 3) : buildLowboy(haul.len);
  const boat = haul.build?.(tier) ?? null;
  if (boat) {
    cart.load.add(boat);
    cart.setLoad(1);
  }
  return { haul, cart, boat, rear: haul.grain ? -1.72 : -1.96, lamp: haul.grain ? 1.12 : 0.74 };
}
/** pinta o granel com a cor da carga (material só dele) */
export function dye(cart: TrailerParts, c: Cargo): void {
  cart.load.traverse((o) => {
    const h = o as THREE.Mesh;
    if (!h.isMesh) return;
    if (!h.userData.own) {
      h.userData.own = true;
      h.material = (h.material as THREE.MeshLambertMaterial).clone();
      (h.material as THREE.MeshLambertMaterial).vertexColors = false;
    }
    (h.material as THREE.MeshLambertMaterial).color.set(CARGO[c].color);
  });
}
export interface Haul {
  /** comprimento da carreta (m); granel = graneleira */
  len: number;
  grain: boolean;
  way: LoadWay;
  /** largura e altura com a carga (m) */
  w: number;
  h: number;
  /** 0 = aguenta tranco … 1 = vidro */
  frag: number;
  wide: boolean;
  build: ((tier: number) => THREE.Object3D) | null;
}
const MODEL: Partial<Record<Cargo, CargaId>> = { iate: 'iate', escavadeira: 'escavadeira', trator: 'trator', tubo: 'tubos', vidro: 'vidro', animais: 'animais' };
const OWN: Partial<Record<Cargo, (b: Mb) => void>> = { tijolo: bricks, madeira: logs, motor: crates };
const FRAG: Partial<Record<Cargo, number>> = { vidro: 1, animais: 0.8, geladeira: 0.4, fruta: 0.35, iate: 0.4, remedio: 0.35 };
const WAY: Partial<Record<CargaId, LoadWay>> = { iate: 'portico', tubos: 'portico', conteiner: 'portico', vidro: 'garfo', animais: 'garfo', escavadeira: 'rampa', trator: 'rampa', foraestrada: 'rampa' };
export function haulOf(c: Cargo): Haul {
  const d = CARGO[c];
  if (d.bed === 'granel') return { len: 10.5, grain: true, way: 'granel', w: 2.6, h: 3, frag: 0, wide: false, build: null };
  const own = OWN[c];
  const frag = FRAG[c] ?? 0;
  if (own) return { len: 11, grain: false, way: 'garfo', w: 2.6, h: 2.2, frag, wide: false, build: () => part(own, 30, 0.12) };
  const g = CARGAS[MODEL[c] ?? 'conteiner'];
  return { len: Math.max(9.4, (g as { prancha?: number }).prancha ?? 10.4), grain: false, way: WAY[g.id as CargaId] ?? 'portico', w: g.tamanho[0], h: g.tamanho[1], frag, wide: !!d.escort, build: (tier) => g.build(tier) };
}
export const cargoName = (c: Cargo): string =>
  ({
    graos: t('ouro.c.graos', 'Grãos'), areia: t('ouro.c.areia', 'Areia'), adubo: t('ouro.c.adubo', 'Adubo'), brita: t('ouro.c.brita', 'Brita'), cafe: t('ouro.c.cafe', 'Café'), minerio: t('ouro.c.minerio', 'Minério de ouro'),
    racao: t('ouro.c.racao', 'Ração'), leite: t('ouro.c.leite', 'Leite'), fruta: t('ouro.c.fruta', 'Frutas'), tijolo: t('ouro.c.tijolo', 'Tijolos'), madeira: t('ouro.c.madeira', 'Toras'), brinquedo: t('ouro.c.brinquedo', 'Brinquedos'),
    movel: t('ouro.c.movel', 'Sofás'), tubo: t('ouro.c.tubos', 'Tubos de concreto'), geladeira: t('ouro.c.geladeira', 'Geladeiras'), vidro: t('ouro.c.vidro', 'Vidro'), remedio: t('ouro.c.remedio', 'Remédios'), motor: t('ouro.c.motor', 'Motores'),
    animais: t('ouro.c.animais', 'Animais da fazenda'), trator: t('ouro.c.trator', 'Trator de esteira'), escavadeira: t('ouro.c.escavadeira', 'Escavadeira'), colheitadeira: t('ouro.c.colheitadeira', 'Colheitadeira'),
    iate: t('ouro.c.iate', 'Iate'), turbina: t('ouro.c.turbina', 'Turbina de vento'), locomotiva: t('ouro.c.locomotiva', 'Locomotiva'),
  })[c];
defineThumbs(
  'frete',
  1,
  (id) => {
    const c = id as Cargo;
    const h = haulOf(c);
    return h.build ? h.build(1) : part((b) => mound(b, 1.3, 1.1, 1.1, { seed: 5, clods: 60, color: CARGO[c].color, skirt: 0.3, round: 0.8 }), 40);
  },
  true,
);
/** a própria carga desenhada (precisa de paintThumbs no laço da tela) */
export const cargoPic = (c: Cargo, size = 44): string => itemThumb('frete', c, size);
