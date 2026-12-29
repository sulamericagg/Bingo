/* ============================================================
 *  LUGARES DA ESTRADA — pátio de carga, cidade, posto, parada e praça de balança, montados de um ESTOQUE:
 *  cada prédio é modelado uma vez, antes de sair; na estrada só se colocam cópias que dividem malha e textura.
 *    const p = new Places(road, { from: 'Boa Vista', to: 'Buriti' });  await p.stock(tick);
 *    new RoadWorld(…, (a, b, g) => p.steps(a, b, g));
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../i18n';
import { buildLampPost, LAMP_H } from '../../games/garimpo/scenery';
import { buildHouse, type Sign } from './buildings';
import { buildTraffic } from './cars';
import { BAY, buildBay } from './bay';
import { buildClutter, buildPump, buildShop, buildSign, buildTotem } from './models';
import { HALF, type Road, type Stop } from './road';
import { poleLat, poleOk, SPAN } from './roadside';
import { Solids } from './solids';

const O = [0, 0, 0, 0, 0];
type Make = () => THREE.Object3D;
/** [lado além do eixo, ao longo da pista, peça, giro] */
type Item = [number, number, string, number];
/** o que segura o caminhão em cada peça: caixas [x, z, meia-largura, meio-comprimento]; sem isto, a caixa da peça */
const BODY: Record<string, [number, number, number, number][]> = {
  pump: [[0, 0, 0.8, 3]],
  lamp: [[0, 0, 0.16, 0.16]],
  totem: [[0, 0, 1.1, 0.4]],
  signTo: [[-1.7, -0.18, 0.12, 0.12], [1.7, -0.18, 0.12, 0.12]],
  signB: [[-1.7, -0.18, 0.12, 0.12], [1.7, -0.18, 0.12, 0.12]],
  bay: BAY.solid,
};
export class Places {
  readonly halo: THREE.SpriteMaterial;
  private made = new Map<string, THREE.Object3D>();
  private kinds: Record<string, Make>;
  /** tudo o que é sólido na viagem inteira */
  readonly solids: Solids;
  constructor(
    private road: Road,
    o: { from: string; to: string; glow: THREE.Texture; /** letreiro próprio no galpão de saída */ base?: Sign },
  ) {
    this.halo = new THREE.SpriteMaterial({ map: o.glow, color: 0xffd890, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, opacity: 0 });
    this.solids = new Solids(road);
    const food = t('gb.haul.sign.food', 'Lanchonete');
    const wall = [0xe8c27a, 0x9ac4d4, 0xf3efe6, 0xe0a08c, 0xb8d09a, 0xd8c4e0, 0xf0d9a0];
    const names = [t('gb.haul.sign.market', 'Mercado'), t('gb.haul.sign.bakery', 'Padaria'), t('gb.haul.sign.tools', 'Ferragens')];
    const K: Record<string, Make> = {
      pump: () => big(buildPump(), 1.2),
      bay: () => buildBay(o.to),
      shop: () => {
        const g = buildShop(0xf3efe6, 0x2fa84a);
        g.scale.setScalar(1.25);
        return g;
      },
      rest: () => buildShop(0xe8c27a, 0xd23a2a),
      diner: () => buildHouse({ kind: 'diner', wall: 0xf0dfc0, sign: 0xc4231c, name: food }),
      clutter: () => buildClutter(),
      totem: () => buildTotem(t('gb.haul.sign.station', 'Posto')),
      depA: () => big(buildHouse({ kind: 'shed', wall: 0xcfc8b8, sign: o.base?.color ?? 0xe8a01c, name: o.base?.name ?? o.from, mark: o.base?.mark }), 1.45),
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
    this.wall();
    return [...this.made.values()];
  }
  private wall(): void {
    const { road, solids } = this;
    const box = new THREE.Box3();
    const size = new Map<string, [number, number, number, number][]>();
    for (const [k, o] of this.made) {
      box.setFromObject(o);
      // beiral e calçada não seguram: encolhe um pouco
      const e = k.startsWith('car') ? 0.05 : 0.7;
      size.set(k, BODY[k] ?? [[(box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2, Math.max(0.2, (box.max.x - box.min.x) / 2 - e), Math.max(0.2, (box.max.z - box.min.z) / 2 - e)]]);
    }
    const put = (x: number, z: number, yaw: number, k: [number, number, number, number], at: number) => {
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      solids.add(x + c * k[0] + s * k[1], z - s * k[0] + c * k[1], yaw, k[2], k[3], at);
    };
    for (const st of road.stops)
      for (const [lat, along, k, rot] of this.plan(st)) {
        road.sample(st.s + along, O);
        const l = lat * st.side;
        for (const q of size.get(k) ?? []) put(O[0] + Math.cos(O[3]) * l, O[2] - Math.sin(O[3]) * l, O[3] + rot, q, st.s + along);
      }
    for (let s = SPAN; s < road.L; s += SPAN) {
      if (!poleOk(road, s)) continue;
      const l = poleLat(road, s);
      road.sample(s, O);
      put(O[0] + Math.cos(O[3]) * l, O[2] - Math.sin(O[3]) * l, O[3], [0, 0, 0.13, 0.1], s);
    }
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
      for (const q of this.plan(st)) {
        yield;
        this.at(st, ...q)(grp);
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
  private plan(st: Stop): Item[] {
    const f = st.side > 0 ? -Math.PI / 2 : Math.PI / 2;
    const lamp = (lat: number, along: number): Item => [lat, along, 'lamp', st.side > 0 ? Math.PI : 0];
    if (st.kind === 'trevo') return [];
    if (st.kind === 'station')
      // duas ilhas com cobertura no meio do pátio, corredor largo de caminhão dos dois lados, loja no fundo
      return [
        [HALF + 14.5, -5.6, 'pump', Math.PI], [HALF + 14.5, 5.6, 'pump', Math.PI], [HALF + 27, -6, 'shop', f], [HALF + 27, 20, 'diner', f], [HALF + 26, 36, 'clutter', f],
        [HALF + 26, -20, 'clutter', f + 0.3], [HALF + 3.4, 0, 'totem', 0], [HALF + 24, 48, 'car3', f], [HALF + 24, 44, 'car1', f], [HALF + 24, -34, 'car2', f - 0.1], lamp(HALF + 2.6, -34), lamp(HALF + 2.6, 34),
      ];
    if (st.kind === 'rest' || st.kind === 'scale' || st.kind === 'toll')
      return [[HALF + 21, 0, 'rest', f], [HALF + 20, -14, 'clutter', f], [HALF + 19, 14, 'car2', f], lamp(HALF + 2.6, -30), lamp(HALF + 2.6, 30)];
    if (st.kind === 'town') {
      const l: Item[] = [];
      const h = (st.half ?? 60) - 6;
      const n = Math.max(3, Math.floor((h * 2) / 23));
      for (const sg of [1, -1])
        for (let i = 0; i < n; i++) {
          const q = i * 3 + (sg > 0 ? 0 : 2) + st.name;
          const kind = q % 5 === 4 ? 'diner' : (q % 2 ? 'house' : 'store') + (q % 7);
          l.push([sg * (HALF + 17 + (q % 3) * 1.6), (i - (n - 1) / 2) * 23 + (sg > 0 ? 0 : 9), kind, f * sg + Math.sin(q * 5) * 0.03]);
          if (i % 2 === 0) l.push(lamp(sg * (HALF + 4.2), (i - (n - 1) / 2) * 23 + 11));
          if (q % 4 === 1) l.push([sg * (HALF + 7.4), (i - (n - 1) / 2) * 23 + 3, 'car' + (q % 4), sg * st.side > 0 ? Math.PI : 0]);
        }
      return l;
    }
    if (st.kind === 'dest')
      // galpão de descarga aberto nas duas pontas, ao lado da pista; armazéns no fundo
      return [
        [HALF + BAY.lat, BAY.along, 'bay', 0], [HALF + 35, -34, 'depB', f], [HALF + 35, 66, 'shed', f], [HALF + 34, -72, 'diner', f], [HALF + 33, 34, 'clutter', f], [HALF + 32, 88, 'car1', f + 0.2], [HALF + 32, -60, 'car3', f],
        [-(HALF + 22), 14, 'house1', -f], [-(HALF + 23), -16, 'store4', -f], [-(HALF + 21), 40, 'house3', -f], [-(HALF + 5.5), -112, 'signB', Math.PI],
        lamp(HALF + 2.6, -88), lamp(HALF + 2.6, 58), lamp(HALF + 2.6, 90),
      ];
    // pátio de saída: galpão grande, segundo galpão, lanchonete e luz
    return [
      // as vagas dos caminhões ficam livres entre a pista e os prédios
      [HALF + 47, -8, 'depA', f], [HALF + 46, -52, 'shed', f], [HALF + 43, 44, 'diner', f], [HALF + 41, 22, 'clutter', f], [HALF + 40, 62, 'car1', f + 0.2],
      [HALF + 40, -34, 'car3', f], [-(HALF + 22), 14, 'house1', -f], [-(HALF + 23), -16, 'store4', -f], [-(HALF + 21), 40, 'house3', -f],
      lamp(HALF + 38, -62), lamp(HALF + 38, 6), lamp(HALF + 38, 74), lamp(HALF + 2.5, -72),
    ];
  }
}
const big = (g: THREE.Object3D, k: number): THREE.Object3D => {
  g.scale.setScalar(k);
  const o = new THREE.Group();
  o.add(g);
  return o;
};
