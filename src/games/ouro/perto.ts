/* ============================================================
 *  CAMINHÃO DO AMIGO DE PERTO — o modelo cheio (vidro, para-barro balançando, mangueiras, placa, letreiro), com as dezenas de
 *  malhas de lataria juntadas em uma por parte. Monta aos pedaços, um por vez (`montaPerto` é um gerador).
 * ============================================================ */
import * as THREE from 'three';
import { decalMat } from '../../3d/model/decals';
import { glassMat } from '../../3d/model/mats';
import type { TruckLook } from '../../3d/vehicle/custom/look';
import { type Pal, palSteps } from '../../3d/vehicle/custom/pal';
import { buildEscort, type Escort } from '../../3d/vehicle/cargo/escort';
import type { Skins } from '../../3d/vehicle/skin/apply';
import { buildBody, rides, tintHeap, tripLook } from './body';
import { coze, type Cozido, roda } from './coze';
import type { Cargo } from './freight';
import { montaCarreta } from './frota';
import { type Cart, skinOf } from './loads';
import { dressCart } from './skin/cart';

export class Perto {
  /** [giro das rodas, volante] */
  readonly giro = { value: new THREE.Vector2() };
  /** último instante em que esteve na tela (s) */
  visto = 0;
  constructor(
    readonly pal: Pal,
    readonly cart: Cart,
    readonly skins: Skins | null,
    readonly van: Escort | null,
    private malhas: THREE.BufferGeometry[],
  ) {}
  get raizes(): THREE.Object3D[] {
    return [this.pal.root, this.cart.cart.root, ...(this.van ? [this.van.root] : [])];
  }
  show(on: boolean): void {
    for (const r of this.raizes) r.visible = on;
  }
  dispose(): void {
    for (const r of this.raizes) r.removeFromParent();
    this.pal.mat.dispose();
    this.pal.skins.dispose();
    this.pal.textos.dispose();
    this.skins?.dispose();
    for (const g of this.malhas) g.dispose();
    this.pal.hoses?.mesh.geometry.dispose();
  }
}
/** cada `yield` é uma parada: o próximo pedaço fica para outro quadro */
export function* montaPerto(look: TruckLook, cargo: Cargo, sus: [number, number], wide: boolean): Generator<void, Perto> {
  const body = rides(look, cargo);
  const pal = yield* palSteps(tripLook(look, cargo));
  yield;
  if (body === 'cacamba') tintHeap(pal.root, cargo);
  const cart = body ? buildBody(look, cargo, body, pal.root) : montaCarreta(cargo, sus);
  yield;
  const skins = body ? null : dressCart(cart.rake.stance, look.skin, null, 1, skinOf(cart.haul));
  yield;
  const van = wide ? buildEscort('furgao') : null;
  if (van) yield;
  const malhas: THREE.BufferGeometry[] = [];
  const p = new Perto(pal, cart, skins, van, malhas);
  const was = pal.mat.onBeforeCompile;
  const key = pal.mat.customProgramCacheKey;
  pal.mat.onBeforeCompile = (sh, r) => {
    was.call(pal.mat, sh, r);
    sh.uniforms.uRd = p.giro;
    roda(sh, 'uRd', 'uniform vec2 uRd;');
  };
  // a chave muda quando a porta ganha adesivo: pergunta na hora
  pal.mat.customProgramCacheKey = () => key.call(pal.mat) + '-rd';
  const poe = (c: Cozido, em: THREE.Object3D) => {
    for (const [g, m, o] of [[c.lata, pal.mat, 0], [c.vidro, glassMat(), 1], [c.selo, decalMat(), 0]] as const) {
      if (!g) continue;
      const h = new THREE.Mesh(g, m);
      h.renderOrder = o;
      h.castShadow = m === pal.mat;
      h.matrixAutoUpdate = false;
      malhas.push(g);
      em.add(h);
    }
  };
  poe(coze(pal.root, 1, pal.mat, new Map(pal.wheels.map((w) => [w.o, w.steer ? 2 : 1])), true), pal.root);
  yield;
  if (!body) poe(coze(cart.cart.root, 1, pal.mat, new Map(cart.cart.wheels.map((w) => [w, 1])), true), cart.cart.root);
  return p;
}
