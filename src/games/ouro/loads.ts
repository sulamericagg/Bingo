/* ============================================================
 *  OURO TRUCK — o que vai em cima da carreta em cada frete: reboque certo, modelo da carga e jeito de carregar.
 *  Granel na graneleira, tora na florestal, caixaria no baú, saco e tijolo na carga seca; máquina na prancha, com os modelos de src/3d/vehicle/cargo ou estes daqui.
 * ============================================================ */
import * as THREE from 'three';
import { CARGAS, type CargaId } from '../../3d/vehicle/cargo';
import type { BedKind } from '../../3d/vehicle/kit/bedspec';
import type { LoadWay } from '../../3d/vehicle/loader';
import { buildGrain, buildLowboy, type TrailerParts } from '../garimpo/models/trailers';
import { CARGO, type Cargo } from './freight';
import { buildTank, type TankKind } from './tanker';
import { buildReta, type Reta, type RetaParts } from './carretas';
import { buildToras } from './toras';
import { brinquedo, caixotes, fruta, geladeiras, racao, remedio, sofas, tijolo } from './cargas';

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
export interface Cart {
  haul: Haul;
  cart: TrailerParts & Partial<RetaParts>;
  rake: Rake;
  boat: THREE.Object3D | null;
  /** z e altura das lanternas de trás */
  rear: number;
  lamp: number;
}
export function buildCart(c: Cargo, tier: number, was: Cart | null = null, cor?: number): Cart {
  const haul = haulOf(c);
  was?.boat?.removeFromParent();
  const same = was && was.haul.grain === haul.grain && was.haul.tank === haul.tank && was.haul.reta === haul.reta && was.haul.len === haul.len;
  const cart: Cart['cart'] = same ? was.cart : haul.reta ? buildReta(haul.reta, haul.len, cor) : haul.tank ? buildTank(haul.len, haul.tank) : haul.grain ? buildGrain(haul.len, true, 3, true) : buildLowboy(haul.len, true);
  const rake = same ? was.rake : new Rake(cart, haul.len, haul.grain || haul.tank || haul.reta ? -0.09 : -0.02);
  const boat = haul.build?.(tier) ?? null;
  if (boat) {
    cart.load.add(boat);
    cart.setLoad(1);
  }
  return { haul, cart, rake, boat, rear: haul.tank ? -2.18 : haul.grain || haul.reta ? -1.72 : -1.96, lamp: haul.tank ? 0.98 : haul.grain || haul.reta ? 1.12 : 0.74 };
}
/** onde vão os adesivos da carreta (skin/cart.ts) */
export const skinOf = (h: Haul): boolean | 'tanque' | 'bau' => (h.reta === 'bau' ? 'bau' : h.tank || h.reta ? 'tanque' : !h.grain);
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
  /** carreta reta: baú, carga seca ou florestal (carretas.ts) */
  reta?: Reta;
  /** vai em cima do próprio caminhão, nesta carroceria (body.ts) */
  body?: BedKind;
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
const OWN: Partial<Record<Cargo, () => THREE.Object3D>> = { tijolo, madeira: buildToras, motor: caixotes, racao, geladeira: geladeiras, movel: sofas, fruta, brinquedo, remedio };
/** palete fechado e coisa que não pode molhar vai no baú */
const BAU: Cargo[] = ['brinquedo', 'remedio', 'movel', 'geladeira'];
const FRAG: Partial<Record<Cargo, number>> = { vidro: 1, animais: 0.8, geladeira: 0.4, fruta: 0.35, iate: 0.4, remedio: 0.35 };
const WAY: Partial<Record<CargaId, LoadWay>> = { iate: 'portico', tubos: 'portico', conteiner: 'portico', vidro: 'garfo', animais: 'garfo', escavadeira: 'rampa', trator: 'rampa', foraestrada: 'rampa' };
export function haulOf(c: Cargo): Haul {
  const d = CARGO[c];
  if (d.bed === 'granel') return { len: 10.5, grain: true, way: 'granel', w: 2.6, h: 3, frag: 0, wide: false, build: null };
  if (d.bed === 'tanque') return { len: 10.4, grain: false, tank: c === 'leite' ? 'leite' : 'combustivel', way: 'liquido', w: 2.6, h: 3.9, frag: 0, wide: false, build: null };
  const own = OWN[c];
  const frag = FRAG[c] ?? 0;
  if (own) {
    const reta: Reta = c === 'madeira' ? 'florestal' : BAU.includes(c) ? 'bau' : 'grade';
    return { len: 10.5, grain: false, reta, way: reta === 'florestal' ? 'portico' : reta === 'bau' ? 'doca' : 'garfo', w: 2.6, h: c === 'madeira' ? 2.6 : 2.2, frag, wide: false, build: own };
  }
  const g = CARGAS[MODEL[c] ?? 'conteiner'];
  return { len: Math.max(9.4, (g as { prancha?: number }).prancha ?? 10.4), grain: false, way: WAY[g.id as CargaId] ?? 'portico', w: g.tamanho[0], h: g.tamanho[1], frag, wide: !!d.escort, build: (tier) => g.build(tier) };
}
