/* ============================================================
 *  LUGARES DA ESTRADA — pátio de carga, cidade, posto, parada e praça de balança, montados de um ESTOQUE:
 *  cada prédio é modelado uma vez, antes de sair; na estrada só se colocam cópias que dividem malha e textura.
 *    const p = new Places(road, { from: 'Boa Vista', to: 'Buriti' });  await p.stock(tick);
 *    new RoadWorld(…, (a, b, g) => p.steps(a, b, g));
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../i18n';
import { buildLampPost, LAMP_H } from '../../games/garimpo/scenery';
import { buildHouse } from './buildings';
import { buildTraffic } from './cars';
import { buildClutter, buildPump, buildShop, buildSign, buildTotem } from './models';
import { HALF, type Road, type Stop } from './road';

const O = [0, 0, 0, 0, 0];
type Make = () => THREE.Object3D;
export class Places {
  readonly halo: THREE.SpriteMaterial;
  private made = new Map<string, THREE.Object3D>();
  private kinds: Record<string, Make>;
  constructor(
    private road: Road,
    o: { from: string; to: string; glow: THREE.Texture },
  ) {
    this.halo = new THREE.SpriteMaterial({ map: o.glow, color: 0xffd890, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, opacity: 0 });
    const food = t('gb.haul.sign.food', 'Lanchonete');
    const wall = [0xe8c27a, 0x9ac4d4, 0xf3efe6, 0xe0a08c, 0xb8d09a, 0xd8c4e0, 0xf0d9a0];
    const names = [t('gb.haul.sign.market', 'Mercado'), t('gb.haul.sign.bakery', 'Padaria'), t('gb.haul.sign.tools', 'Ferragens')];
    const K: Record<string, Make> = {
      pump: () => buildPump(),
      shop: () => {
        const g = buildShop(0xf3efe6, 0x2fa84a);
        g.scale.setScalar(1.25);
        return g;
      },
      rest: () => buildShop(0xe8c27a, 0xd23a2a),
      diner: () => buildHouse({ kind: 'diner', wall: 0xf0dfc0, sign: 0xc4231c, name: food }),
      clutter: () => buildClutter(),
      totem: () => buildTotem(t('gb.haul.sign.station', 'Posto')),
      depA: () => big(buildHouse({ kind: 'shed', wall: 0xcfc8b8, sign: 0xe8a01c, name: o.from }), 1.45),
      depB: () => big(buildHouse({ kind: 'shed', wall: 0xc8d0cc, sign: 0x2a5f9e, name: o.to }), 1.45),
      shed: () => big(buildHouse({ kind: 'shed', wall: 0xb8a98c, sign: 0x3f7a4a, name: '' }), 1.2),
      plant: () => buildHouse({ kind: 'plant', wall: 0xcfd3cf, sign: 0x2a5f9e, name: '' }),
      signTo: () => buildSign([o.to, '→']),
      signB: () => buildSign([o.to, t('gb.haul.unload', 'Descarga')]),
      lamp: () => {
        const g = new THREE.Group();
        const p = buildLampPost();
        p.scale.setScalar(1.42);
        const h = new THREE.Sprite(this.halo);
        h.scale.setScalar(4);
        h.position.y = LAMP_H * 1.42;
        g.add(p, h);
        return g;
      },
    };
    for (let i = 0; i < 4; i++) K['car' + i] = () => buildTraffic(i).root;
    for (let i = 0; i < 7; i++)
      for (const kind of ['house', 'store'] as const) K[kind + i] = () => buildHouse({ kind, wall: wall[i], sign: [0xc4231c, 0x2a5f9e, 0x2f8a48, 0xf2b20f, 0x7a3f8a][i % 5], name: kind === 'store' ? names[i % 3] : '' });
    this.kinds = K;
  }
  /** modela tudo antes de sair; `tick` deixa a tela respirar */
  async stock(tick: (k: number) => Promise<void>): Promise<THREE.Object3D[]> {
    const l = Object.keys(this.kinds);
    for (let i = 0; i < l.length; i++) {
      this.made.set(l[i], this.kinds[l[i]]());
      await tick((i + 1) / l.length);
    }
    return [...this.made.values()];
  }
  private get(k: string): THREE.Object3D {
    let q = this.made.get(k);
    if (!q) this.made.set(k, (q = this.kinds[k]()));
    return q.clone();
  }
  /** construções do pedaço, uma por fatia */
  *steps(sA: number, sB: number, grp: THREE.Group): Generator<void, void> {
    for (const st of this.road.stops) {
      if (st.s < sA || st.s >= sB) continue;
      for (const f of this.plan(st)) {
        yield;
        f(grp);
      }
    }
    const L = this.road.L;
    for (const s of [170, L * 0.4]) if (s >= sA && s < sB) this.at({ s, side: -1, kind: 'rest', name: 0 }, HALF + 5.5, 0, 'signTo', Math.PI)(grp);
  }
  private at(st: Stop, lat: number, along: number, k: string, rot = 0): (g: THREE.Group) => void {
    return (grp) => {
      this.road.sample(st.s + along, O);
      const y = O[1];
      const ob = this.get(k);
      const l = lat * st.side;
      ob.position.set(O[0] + Math.cos(O[3]) * l, this.road.terrain(st.s + along, l, y) + 0.01, O[2] - Math.sin(O[3]) * l);
      ob.rotation.y = O[3] + rot;
      grp.add(ob);
    };
  }
  private plan(st: Stop): ((g: THREE.Group) => void)[] {
    const at = (lat: number, along: number, k: string, rot = 0) => this.at(st, lat, along, k, rot);
    const f = st.side > 0 ? -Math.PI / 2 : Math.PI / 2;
    const lamp = (lat: number, along: number) => at(lat, along, 'lamp', st.side > 0 ? Math.PI : 0);
    if (st.kind === 'station')
      return [
        at(HALF + 12, -4.55, 'pump', Math.PI), at(HALF + 12, 4.55, 'pump', Math.PI), at(HALF + 25, -2, 'shop', f), at(HALF + 25, 18, 'diner', f), at(HALF + 19.5, 24, 'clutter', f),
        at(HALF + 18.5, -10, 'clutter', f + 0.3), at(HALF + 3.2, -17, 'totem'), at(HALF + 9.3, 4.4, 'car1', 0.03), at(HALF + 15.2, 27, 'car3', 2.7), at(HALF + 17.6, -17, 'car2', f - 0.2), lamp(HALF + 3, -25), lamp(HALF + 3, 25),
      ];
    if (st.kind === 'rest' || st.kind === 'scale' || st.kind === 'toll')
      return [at(HALF + 20, 0, 'rest', f), at(HALF + 15.4, -9, 'clutter', f), at(HALF + 15, 13, 'car2', 2.9), lamp(HALF + 3, -30), lamp(HALF + 3, 0), lamp(HALF + 3, 30)];
    if (st.kind === 'town') {
      const l: ((g: THREE.Group) => void)[] = [];
      const h = (st.half ?? 60) - 6;
      const n = Math.max(3, Math.floor((h * 2) / 23));
      for (const sg of [1, -1])
        for (let i = 0; i < n; i++) {
          const q = i * 3 + (sg > 0 ? 0 : 2) + st.name;
          const kind = q % 5 === 4 ? 'diner' : (q % 2 ? 'house' : 'store') + (q % 7);
          l.push(at(sg * (HALF + 17 + (q % 3) * 1.6), (i - (n - 1) / 2) * 23 + (sg > 0 ? 0 : 9), kind, f * sg + Math.sin(q * 5) * 0.03));
          if (i % 2 === 0) l.push(lamp(sg * (HALF + 2.5), (i - (n - 1) / 2) * 23 + 11));
          if (q % 4 === 1) l.push(at(sg * (HALF + 4.6), (i - (n - 1) / 2) * 23 + 3, 'car' + (q % 4), sg * st.side > 0 ? Math.PI : 0));
        }
      return l;
    }
    // pátio: galpão grande, segundo galpão, tanques, carros e luz
    const B = st.kind === 'dest';
    return [
      at(HALF + 35, B ? 6 : -8, B ? 'depB' : 'depA', f), at(HALF + 33, B ? 46 : -44, 'shed', f), at(HALF + 24, B ? -46 : 38, 'diner', f), at(HALF + 26, B ? -14 : 16, 'clutter', f), at(HALF + 27, 30, 'car1', f + 0.2),
      at(HALF + 27, -26, 'car3', f), at(-(HALF + 22), 14, 'house1', -f), at(-(HALF + 23), -16, 'store4', -f), at(-(HALF + 21), 40, 'house3', -f), ...(B ? [at(HALF + 5.5, -52, 'signB', Math.PI)] : []),
      lamp(HALF + 2.5, -48), lamp(HALF + 2.5, -16), lamp(HALF + 2.5, 16), lamp(HALF + 2.5, 48),
    ];
  }
}
const big = (g: THREE.Object3D, k: number): THREE.Object3D => {
  g.scale.setScalar(k);
  const o = new THREE.Group();
  o.add(g);
  return o;
};
