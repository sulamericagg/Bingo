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
import { type Fused, fuse, show } from '../vehicle/cargo/fuse';
import { buildKit } from '../vehicle/kit';
import { PAINT } from '../vehicle/custom/paint';
import { STOCK } from '../vehicle/kit/spec';
import { forklift } from '../vehicle/loader';
import { part } from '../model/mb';
import { PECA, type Put } from './look';
import { boxe, boxePonta, cerco, escritorio, estoque, guarita, MOD, modulo, piso, PLAT, placasCeasa, placasDoca, ponta, semi, type Tira } from './patio';
import { borracharia, conveniencia, ILHA, lanchonete, pedagio, placaPrecos, portas, type Precos, visorBomba } from './posto';
import { buildPump, buildSign, buildTotem } from './models';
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
  guarita: [[0, 0, 1.5, 3.2]],
  pedagio: [1, -1].flatMap((s) => ILHA.map((x): [number, number, number, number] => [s * x, 0, 0.8, 8.4])),
  shop: [[0, 0.4, 8.2, 4.6]],
  diner: [[0, 1.2, 7.4, 5.9]],
  borracharia: [[0, 0.4, 5, 3.6]],
  placas: [],
  placasB: [],
  ceasa: [],
  ceasaB: [],
};
for (let i = 0; i < 3; i++) BODY['doca' + i] = [[0, -6.2, MOD / 2, 8.85]];
for (let i = 0; i < 7; i++) BODY['boxe' + i] = [[0, -5.8, MOD / 2, 9.25]];
for (let i = 0; i < 3; i++) BODY['carreta' + i] = [[0, -4, 1.3, 7.9]];
/** celular fraco: a malha simples entra a 60 m — antes disso, nada de caixote na cara */
function alivia(o: THREE.Object3D): void {
  o.traverse((q) => {
    const L = q as THREE.LOD;
    if (!L.isLOD || L.levels.length < 2) return;
    const f = L.levels[L.levels.length - 1];
    f.distance = Math.min(f.distance, 60);
  });
}
/** onde ficam as docas, contado do meio do pátio: primeiro módulo, quantos, e a parede além do asfalto */
const DOCAS = { depot: { de: -44, n: 7 }, dest: { de: -56, n: 7 } } as const;
const PAREDE = 39.5;
/** fretes que saem do Ceasa e chegam nele */
const FEIRA = ['fruta', 'graos', 'cafe'];
export class Places {
  readonly halo: THREE.SpriteMaterial;
  private made = new Map<string, THREE.Object3D>();
  private kinds: Record<string, Make>;
  /** tudo o que é sólido na viagem inteira */
  readonly solids: Solids;
  constructor(
    private road: Road,
    private o: { from: string; to: string; glow: THREE.Texture; /** letreiro próprio no galpão de saída */ base?: Sign; carga?: string; /** nível de imagem 0: tudo aparece, na malha de longe */ leve?: boolean; /** quem manda a carga: o nome no galpão */ firma?: string; /** vários conjuntos no pátio: as vagas ficam livres */ comboio?: boolean; /** preço do litro no ponto s da estrada, lido na hora de montar cada posto */ preco?: (s: number) => Precos },
  ) {
    this.halo = new THREE.SpriteMaterial({ map: o.glow, color: 0xffd890, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, opacity: 0 });
    this.solids = new Solids(road);
    const food = t('gb.haul.sign.food', 'Lanchonete');
    const firma: Sign = o.base ?? { name: o.firma ?? o.from, color: TINTA[Math.abs([...(o.firma ?? o.from)].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % TINTA.length] };
    const cor = firma.color;
    const wall = [0xe8c27a, 0x9ac4d4, 0xf3efe6, 0xe0a08c, 0xb8d09a, 0xd8c4e0, 0xf0d9a0];
    const names = [t('gb.haul.sign.market', 'Mercado'), t('gb.haul.sign.bakery', 'Padaria'), t('gb.haul.sign.tools', 'Ferragens')];
    const K: Record<string, Make> = {
      pump: () => big(buildPump(), 1.2),
      bay: () => buildBay(o.to),
      shop: () => conveniencia(0x1f8a48, t('gb.haul.sign.shop', 'Conveniência')),
      diner: () => lanchonete(food),
      borracharia: () => borracharia(),
      pedagio: () => pedagio(),
      totem: () => buildTotem(),
      placas: () => placasDoca(7, firma, o.from),
      ceasa: () => placasCeasa(7, o.from),
      ceasaB: () => placasCeasa(7, o.to),
      boxeP: () => boxePonta(1),
      boxeN: () => boxePonta(-1),
      placasB: () => placasDoca(7, { name: `Armazém ${o.to}`, color: 0x2a5f9e }, o.to),
      pontaP: () => ponta(1, cor),
      pontaN: () => ponta(-1, cor),
      escritorio: () => escritorio(cor),
      guarita: () => guarita(cor),
      muroA: () => cerco(this.muro('depot'), cor),
      muroB: () => cerco(this.muro('dest'), 0x6c7f86),
      pilha0: () => estoque(0),
      pilha1: () => estoque(1),
      empilhadeira: () => assado(() => { const f = forklift(); f.root.userData.pesado = true; f.fork.position.y = 0.12; return f.root; }, 34),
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
    for (let i = 0; i < 4; i++) K['car' + i] = () => assado(() => { const c = buildTraffic(i).root; c.userData.pesado = true; return c; }, 34);
    for (let i = 0; i < 7; i++) K['boxe' + i] = () => boxe(i);
    for (let i = 0; i < 3; i++) {
      K['doca' + i] = () => modulo(i, cor, PORTA[TINTA.indexOf(cor)] ?? 0xd9d6cc);
      // no celular fraco só uma tem cavalo; as outras esperam desengatadas, no pé de apoio
      K['carreta' + i] = o.leve && i ? () => part((b) => semi(b, i === 1 ? 0x1f5f8a : 0xe2ddd0, i === 1), 56) : () => assado(() => carreta(i), 34);
    }
    for (let i = 0; i < 7; i++)
      for (const kind of ['house', 'store'] as const) K[kind + i] = () => buildHouse({ kind, wall: wall[i], sign: [0xc4231c, 0x2a5f9e, 0x2f8a48, 0xf2b20f, 0x7a3f8a][i % 5], name: kind === 'store' ? names[i % 3] : '' });
    this.kinds = K;
    this.plantar();
  }
  /** muro do fundo e das pontas, em metros do meio do pátio: x = para a pista, z = para a frente */
  private muro(k: 'depot' | 'dest'): [number, number, number, number, 'muro' | 'grade'][] {
    const st = this.road.stops.find((q) => q.kind === k);
    const h = (st?.half ?? 68) - 2;
    const { de, n } = DOCAS[k];
    const X = (l: number) => MEIO - l;
    const fim = de + (n - 0.5) * MOD;
    return [
      [X(53.5), fim, X(53.5), h, 'muro'], [X(53.5), -h, X(53.5), de - MOD / 2, 'muro'],
      [X(53.5), h, X(15), h, 'grade'], [X(53.5), -h, X(15), -h, 'grade'],
    ];
  }
  /** árvore alta fechando o fundo e as casas do outro lado da pista: entram no campo de árvores do lugar (três níveis e cartaz) */
  private plantar(): void {
    const look = this.road.plan?.look;
    if (!look) return;
    const antes = look.rows?.bind(look);
    look.rows = (a: number, b: number, put: Put) => {
      antes?.(a, b, put);
      for (const st of this.road.stops) if (st.s > a - 200 && st.s < b + 200) this.fundo(st, (t, s, ...q) => s >= a && s < b && put(t, s, ...q));
    };
  }
  private fundo(st: Stop, put: Put): void {
    const look = this.road.plan!.look!;
    const patio = st.kind === 'depot' || st.kind === 'dest';
    if (!patio && st.kind !== 'station' && st.kind !== 'rest') return;
    const wet = new Float32Array(look.species.length);
    const open = new Float32Array(look.species.length);
    look.trees(st.s, wet, open);
    const nota = (i: number) => (look.species[i].spec.h >= 10 ? 1 : 0) * (0.05 + open[i] + wet[i] * 0.7);
    const altas = look.species.map((_, i) => i).filter((i) => nota(i) > 0).sort((p, q) => nota(q) - nota(p)).slice(0, 2);
    const casa = (id: string) => PECA + (look.pecas?.findIndex((p) => p.id === id) ?? -1);
    const R = (i: number) => Math.abs(Math.sin(i * 12.9898 + st.s) * 43758.5453) % 1;
    const h = st.half ?? 68;
    if (altas.length) {
      const poe = (i: number, s: number, l: number) => put(altas[R(i) < 0.7 ? 0 : altas.length - 1], st.s + s, st.side * (HALF + l), 0.8 + R(i + 0.5) * 0.42);
      if (!patio) {
        for (let i = 0; i * 8 < h * 2; i++) poe(i, -h + i * 8 + R(i + 0.2) * 4, 41 + (i % 2) * 6 + R(i + 0.7) * 3);
        return;
      }
      // duas fileiras desencontradas atrás do galpão e nas duas pontas (uma só, mais aberta, no celular fraco)
      const p = this.o.leve ? 13 : 7;
      const n = this.o.leve ? 3 : 6;
      for (let i = 0; i * p < h * 2 + 12; i++) poe(i, -h - 4 + i * p + R(i + 0.2) * 3, 60 + (i % 2) * 5 + R(i + 0.7) * 2);
      for (let i = 0; i < n; i++) poe(i + 90, h + 6 + (i % 2) * 5, 18 + i * p), poe(i + 120, -h - 6 - (i % 2) * 5, 18 + i * p);
    }
    if (!patio) return;
    const giro = st.side > 0 ? Math.PI / 2 : -Math.PI / 2;
    ['sitio1', 'sitio3', 'sitio2'].forEach((id, i) => {
      if (casa(id) >= PECA) put(casa(id), st.s - 34 + i * 33, -st.side * (HALF + 21), 1, giro + (R(i) - 0.5) * 0.06, 0.95);
      if (altas.length) put(altas[0], st.s - 42 + i * 33, -st.side * (HALF + 36), 0.62 + R(i + 40) * 0.2);
    });
  }
  /** modela tudo antes de sair; `tick` deixa a tela respirar */
  async stock(tick: (k: number) => Promise<void>): Promise<THREE.Object3D[]> {
    // só o que esta viagem usa: o resto nasce se alguém pedir
    const usa = new Set(['signTo']);
    for (const st of this.road.stops) for (const q of this.plan(st)) usa.add(q[2]);
    const l = Object.keys(this.kinds).filter((k) => usa.has(k));
    for (let i = 0; i < l.length; i++) {
      const o = this.kinds[l[i]]();
      if (this.o.leve) alivia(o);
      this.made.set(l[i], o);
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
    for (const [k, q] of [['muroA', 'depot'], ['muroB', 'dest']] as const) size.set(k, this.muro(q).map(([x0, z0, x1, z1]) => [(x0 + x1) / 2, (z0 + z1) / 2, Math.max(0.15, Math.abs(x1 - x0) / 2), Math.max(0.15, Math.abs(z1 - z0) / 2)]));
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
      if (st.pedagio) {
        yield;
        for (const m of this.praca(st)) grp.add(m);
      }
      if (st.kind === 'station' || st.kind === 'rest') {
        yield;
        grp.add(...this.beira(st));
      }
      if (st.kind === 'depot' || st.kind === 'dest') {
        yield;
        for (const m of this.chao(st)) grp.add(m);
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
      ob.name = k;
      if (k === 'totem' || k === 'pump') {
        const p = this.o.preco?.(st.s) ?? { s10: 6.09, s500: 5.99, gasolina: 6.29, etanol: 4.39 };
        const id = `${k}:${p.s10}|${p.s500}|${p.gasolina}|${p.etanol}`;
        if (!this.made.has(id)) this.made.set(id, k === 'pump' ? big(visorBomba(p), 1.2) : placaPrecos(p, t('gb.haul.sign.station', 'Posto')));
        ob.add(this.get(id));
      } else if (k === 'shop') portas(ob);
      const l = lat * st.side;
      ob.position.set(O[0] + Math.cos(O[3]) * l, this.road.terrain(st.s + along, l, y) + 0.01, O[2] - Math.sin(O[3]) * l);
      ob.rotation.y = O[3] + rot;
      grp.add(ob);
    };
  }
  private plan(st: Stop): Item[] {
    const l = this.itens(st);
    return this.o.leve ? l.filter((q) => q[2] !== 'car2') : l;
  }
  private itens(st: Stop): Item[] {
    const f = st.side > 0 ? -Math.PI / 2 : Math.PI / 2;
    const lamp = (lat: number, along: number): Item => [lat, along, 'lamp', st.side > 0 ? Math.PI : 0];
    if (st.pedagio) return [[0, 0, 'pedagio', 0]];
    if (st.kind === 'trevo') return [];
    if (st.kind === 'station')
      // duas ilhas com cobertura no meio do pátio, corredor largo de caminhão dos dois lados, lojas no fundo
      return [
        [HALF + 14.5, -5.6, 'pump', Math.PI], [HALF + 14.5, 5.6, 'pump', Math.PI], [HALF + 29, -9, 'shop', f], [HALF + 28.6, 14, 'diner', f], [HALF + 28, 33, 'borracharia', f],
        [HALF + 3.4, 0, 'totem', 0], [HALF + 26, 47, 'carreta1', f + 0.04], [HALF + 26, 52.4, 'carreta0', f - 0.03], [HALF + 26, -29, 'car2', f - 0.1], [HALF + 26, -32.6, 'car0', f + 0.04], [HALF + 26, -42, 'carreta2', f],
        lamp(HALF + 2.6, -34), lamp(HALF + 2.6, 34), lamp(HALF + 21.5, -21),
      ];
    if (st.kind === 'rest' || st.kind === 'scale' || st.kind === 'toll')
      return [[HALF + 25, 2, 'diner', f], [HALF + 26, -18, 'borracharia', f], [HALF + 24, 22, 'carreta1', f + 0.05], [HALF + 24, 28, 'carreta2', f - 0.02], [HALF + 20, -32, 'car2', f], lamp(HALF + 2.6, -30), lamp(HALF + 2.6, 30), lamp(HALF + 17, 13)];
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
    // pátio de saída e de chegada: galpão de docas no fundo, escritório na ponta, muro em volta; o meio fica livre para manobrar
    const saida = st.kind === 'depot';
    const { de, n } = saida ? DOCAS.depot : DOCAS.dest;
    const h = st.half ?? 68;
    const fim = de + (n - 1) * MOD;
    const l: Item[] = [];
    const feira = FEIRA.includes(this.o.carga ?? '');
    for (let i = 0; i < n; i++) l.push([HALF + PAREDE, de + i * MOD, feira ? 'boxe' + (i % 7) : 'doca' + [0, 1, 2, 1, 0, 2, 1][i % 7], f]);
    l.push([HALF + PAREDE, (de + fim) / 2, (feira ? 'ceasa' : 'placas') + (saida ? '' : 'B'), f], [HALF + PAREDE, de - MOD / 2, feira ? 'boxeP' : 'pontaP', f], [HALF + PAREDE, fim + MOD / 2, feira ? 'boxeN' : 'pontaN', f]);
    l.push([HALF + MEIO, 0, saida ? 'muroA' : 'muroB', 0]);
    // carretas encostadas de ré, longe das vagas onde os conjuntos esperam e manobram
    const re = HALF + PAREDE - (feira ? 3.4 : PLAT) - 12.55;
    if (!this.o.comboio || !saida) l.push([re, de - 3, 'carreta1', f], [re, fim - 9, 'carreta0', f], [re, fim + 3, 'carreta2', f]);
    l.push([HALF + 40, fim + 22, 'escritorio', f], [HALF + 29, fim + 26, 'car0', f + 0.05], [HALF + 29, fim + 22.6, 'car2', f - 0.03]);
    l.push([HALF + 32, fim - 22, 'empilhadeira', f + 0.5], [HALF + 33.6, fim - 28, 'pilha0', f], [HALF + 33.4, de + 15, 'pilha1', f + 0.1]);
    l.push(lamp(HALF + 35.6, de + 27), lamp(HALF + 35.6, fim - 15), lamp(HALF + 30, h - 4));
    if (saida) l.push([HALF + 17.5, h - 16, 'guarita', st.side > 0 ? 0 : Math.PI]);
    else l.push([HALF + BAY.lat, BAY.along, 'bay', 0], [-(HALF + 5.5), -112, 'signB', Math.PI], lamp(HALF + 2.6, -88));
    return l;
  }
  private ponto(st: Stop, noNivel = false): (s: number, l: number) => [number, number, number] {
    const { road } = this;
    return (s, l) => {
      road.sample(st.s + s, O);
      const y = O[1];
      const q = st.side * (HALF + l);
      return [O[0] + Math.cos(O[3]) * q, noNivel ? y : road.terrain(st.s + s, q, y), O[2] - Math.sin(O[3]) * q];
    };
  }
  /** posto e parada: vagas de caminhão, manchas e sombra no piso que já existe */
  private beira(st: Stop): THREE.Mesh[] {
    const B = 0xe9e4d4;
    const h = (st.half ?? 50) - 10;
    const posto = st.kind === 'station';
    const t: Tira[] = [];
    for (let i = 0; i < 4; i++) t.push([(posto ? 44.3 : 19.2) + i * 5.4, 12, (posto ? 44.3 : 19.2) + i * 5.4, 30, 0.14, B]);
    if (posto) t.push([-15, 7, 15, 7, 0.14, 0xe0a81c], [-15, 21.8, 15, 21.8, 0.14, 0xe0a81c]);
    const R = (i: number) => Math.abs(Math.sin(i * 78.233 + st.s * 0.7) * 43758.5453) % 1;
    const m: [number, number, number, number, number][] = [];
    for (let i = 0; i < 16; i++) m.push([-h + R(i) * h * 2, 6 + R(i + 0.3) * 13, 1 + R(i + 0.6) * 1.6, [0, 3, 0, 1][i % 4], i % 4 === 3 ? 1.57 : R(i + 0.9) * 6]);
    return piso(this.ponto(st), { s0: -h, s1: h, l0: 4, l1: 8, bloquete: true, soTinta: true, tiras: t, manchas: m, sombras: this.contato(st) });
  }
  /** pedágio: o asfalto das faixas de fora, no nível da pista, dos dois lados */
  private praca(st: Stop): THREE.Mesh[] {
    const B = 0xe9e4d4;
    const out: THREE.Mesh[] = [];
    for (const side of [1, -1] as const) {
      const t: Tira[] = [];
      for (const s of [-13, -17, -21]) t.push([s, -4.9, s, ILHA[1] - HALF + 3, 0.3, 0xe0a81c]);
      for (const e of [1, -1]) for (let i = 0; i < 6; i++) t.push([e * (9.5 + i * 1.6), -0.9 + i * 0.08, e * (10.6 + i * 1.6), 0.7 - i * 0.12, 0.35, B]);
      t.push([-26, 2.2, -9, 2.2, 0.14, B], [9, 2.2, 26, 2.2, 0.14, B]);
      // o asfalto afina junto com a mureta: nada sobra do lado de fora
      const q = this.ponto({ ...st, side }, true);
      const p = (s: number, l: number) => q(s, Math.min(l, 14.7 - HALF - Math.max(0, Math.abs(s) - 26) * 0.33));
      out.push(...piso(p, { s0: -46, s1: 46, l0: -0.4, l1: 9, bloquete: false, tiras: t, manchas: [[-14, 1.6, 1.6, 0, 1], [12, 5, 2.4, 2, 0.1], [-24, 6, 2.6, 1, 1.5]] }));
    }
    return out;
  }
  /** sombra de contato embaixo do que está parado e ao pé da plataforma */
  private contato(st: Stop): [number, number, number, number, number][] {
    const T: Record<string, [number, number, number, number]> = { carreta0: [0, -4.5, 1.15, 7.6], carreta1: [0, -4.5, 1.15, 7.6], carreta2: [0, -4.5, 1.15, 7.6], car0: [0, 0, 0.7, 1.7], car2: [0, 0, 0.7, 1.7], empilhadeira: [0, -0.5, 0.9, 1.7], pilha0: [0, 0, 2.1, 1.1], pilha1: [0, 0, 2.1, 1.1], guarita: [0, 0, 1.4, 3.1], shop: [0, 0.9, 8.6, 5.2], diner: [0, 1.2, 7.4, 5.9], borracharia: [0, 0.4, 4.9, 3.6], pump: [0, 0, 0.6, 2.4] };
    const out: [number, number, number, number, number][] = [];
    for (const [lat, along, k] of this.plan(st)) {
      const q = T[k];
      if (!q) continue;
      // frente da peça virada para a pista; a guarita fica de lado
      if (k === 'guarita' || k === 'pump') out.push([along, lat - HALF, q[3], q[2], 0.5]);
      else out.push([along, lat - HALF - q[1], q[2], q[3], 0.8]);
    }
    const D = st.kind === 'depot' || st.kind === 'dest' ? DOCAS[st.kind] : null;
    if (!D) return out;
    const { de, n } = D;
    out.push([de + ((n - 1) * MOD) / 2, PAREDE - PLAT + 0.2, (n * MOD) / 2, 0.1, 1.3]);
    return out;
  }
  /** piso, pintura e manchas do pátio, colados no terreno */
  private chao(st: Stop): THREE.Mesh[] {
    const h = (st.half ?? 68) - 1.6;
    const { de, n } = DOCAS[st.kind as 'depot' | 'dest'];
    const fim = de + (n - 1) * MOD;
    const p = this.ponto(st);
    const B = 0xe9e4d4;
    const A = 0xe0a81c;
    const frente = PAREDE - PLAT;
    const t: Tira[] = [
      // sarjeta de concreto na beira da pista e faixa amarela
      [-h, 0.85, h, 0.85, 0.9, 0x9a958a], [-h, 1.75, h, 1.75, 0.14, A],
      // faixa de circulação de empilhadeira ao pé da plataforma
      [de - 6, frente - 0.9, fim + 6, frente - 0.9, 1.8, 0x77746c], [de - 6, frente - 1.95, fim + 6, frente - 1.95, 0.12, A],
    ];
    // vagas de encostar, uma por doca
    for (let i = 0; i <= n * 2; i++) t.push([de - 6 + i * 6, frente - 2.1, de - 6 + i * 6, frente - 15.5, 0.13, B]);
    if (st.kind === 'depot') {
      // as seis vagas de espera dos conjuntos, numeradas pela ordem de saída (as mesmas de slotLat)
      for (let i = 0; i <= 3; i++) t.push([-34, 5.15 + i * 4.7, -2, 5.15 + i * 4.7, 0.13, B]);
      t.push([-2, 5.15, -2, 19.25, 0.3, B]);
    }
    // setas de saída
    for (const s of [st.kind === 'depot' ? 12 : 52, h - 20]) t.push([s, 9.5, s + 3.4, 9.5, 0.28, B], [s + 3.3, 10.4, s + 4.9, 9.5, 0.3, B], [s + 3.3, 8.6, s + 4.9, 9.5, 0.3, B]);
    // vagas de carro do escritório e faixa de pedestre
    for (let i = 0; i < 4; i++) t.push([fim + 17.5 + i * 3.3, 26, fim + 17.5 + i * 3.3, 31.5, 0.11, B]);
    for (let i = 0; i < 6; i++) t.push([fim + 12.2, frente - 1 - i * 1.1, fim + 15.2, frente - 1 - i * 1.1, 0.5, B]);
    const R = (i: number) => Math.abs(Math.sin(i * 78.233 + st.s * 0.7) * 43758.5453) % 1;
    const m: [number, number, number, number, number][] = [];
    for (let i = 0; i < 34; i++) m.push([-h + 6 + R(i) * (h * 2 - 12), 8 + R(i + 0.3) * 25, [1.3, 3.2, 1.9, 2.6][i % 4] * (0.8 + R(i + 0.6) * 0.6), i % 4, i % 4 === 1 ? (R(i + 0.9) - 0.5) * 0.5 + 1.57 : R(i + 0.9) * 6]);
    for (let i = 0; i < n * 2; i++) m.push([de - 3 + i * 6, frente - 4 - R(i) * 7, 1.2, 0, R(i) * 6]);
    return piso(p, { s0: -h, s1: h, l0: 0.35, l1: frente + 0.1, bloquete: FEIRA.includes(this.o.carga ?? ''), tiras: t, manchas: m, sombras: this.contato(st) });
  }
}
/** centro do muro, além do asfalto */
const MEIO = 30;
/** cores de empresa: nenhuma berrante demais ao lado do caminhão */
const TINTA = [0x1f4f86, 0xa82a20, 0x1f6b48, 0xc77a1a, 0x5a3a78, 0x2c6f7d];
/** a segunda cor de cada uma, nas portas e no friso */
const PORTA = [0xe0a81c, 0xe9e4d6, 0xe0a81c, 0x1f4f86, 0xd9763a, 0xc7402c];
/** junta um modelo montado numa malha por material e por nível: 2 ou 3 chamadas de desenho em vez de dezenas */
function assado(f: () => THREE.Object3D, far: number): THREE.Group {
  const q: Fused = fuse(f);
  // a roda da oficina sai em cor-chave (quem pinta é a tinta do jogador): aqui ela vira aço
  const c = new THREE.Color(PAINT.roda);
  const [r, g, b] = [c.r, c.g, c.b].map((v) => Math.round(v * 65535));
  const n = [c.set(0xc3c7c9).r, c.g, c.b].map((v) => Math.round(v * 65535));
  for (const ms of q) for (const [, geo] of ms) {
    const a = geo.attributes.color?.array as Uint16Array | undefined;
    if (a) for (let i = 0; i < a.length; i += 4) if (a[i] === r && a[i + 1] === g && a[i + 2] === b) (a[i] = n[0]), (a[i + 1] = n[1]), (a[i + 2] = n[2]);
  }
  return show(q, far);
}
/** carreta de outra firma esperando carga: cavalo do próprio jogo e semirreboque de 13 m */
function carreta(i: number): THREE.Object3D {
  const [ch, cab, det, bau, lona] = ([['quadrado', 0xd9d7cf, 0x2a5f9e, 0xd9dcda, false], ['avancado', 0x9a2a22, 0xe9e4d8, 0x1f5f8a, true], ['redondo', 0x2a6a4a, 0xe9e4d8, 0xe2ddd0, false]] as const)[i];
  const g = new THREE.Group();
  // parada no fundo: a malha média basta mesmo de perto
  g.userData.pesado = true;
  const k = buildKit({ chassis: ch, parts: STOCK }, { body: cab, trim: det });
  g.add(k.root);
  for (const w of k.wheels) if (!w.o.parent) g.add(w.o);
  if (!k.cab.parent) g.add(k.cab);
  if (!k.axle.parent) g.add(k.axle);
  const s = part((b) => semi(b, bau, lona), 34);
  s.position.z = k.def.king?.[2] ?? 0.35;
  g.add(s);
  return g;
}
const big = (g: THREE.Object3D, k: number): THREE.Object3D => {
  g.scale.setScalar(k);
  const o = new THREE.Group();
  o.add(g);
  return o;
};
