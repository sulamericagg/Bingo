/* ============================================================
 *  ACONTECE NA ESTRADA — a vida da região em volta da pista: colheita com poeira, boiada atravessando com peão,
 *  obra com pare e siga, blitz, caminhão quebrado, feira, romaria, roda de mate, queimada longe, revoada, garimpo,
 *  buggy na areia, balsa no rio. Um lugar a cada quilômetro e pouco; o que cabe ali é sorteado pelo bioma, pela
 *  hora e pela chuva, e o que acabou de aparecer não volta logo.
 *  Tudo nasce em fatias antes de aparecer e some depois que ficou para trás.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import type { Jogo } from '../../games/ouro/trajeto';
import type { EmitOpts, Emitter, ParticleKind } from '../../3d/gfx/particles';
import { S, solidMat } from '../../3d/model/mats';
import { geom, type Mb } from '../../3d/model/mb';
import { hash2 } from '../../3d/nature';
import { buildTraffic, fleetColor, pesado } from '../../3d/road/cars';
import { Lamps } from '../../3d/road/lamps';
import type { Body } from '../../3d/road/traffic';
import type { Solids } from '../../3d/road/solids';
import { Dents } from '../../3d/vehicle/dent';
import { t as fala } from '../../i18n';
import { sfx } from '../../3d/common/sfx';
import { pousa } from '../../3d/road/pousa';
import { Sombra } from '../../3d/road/sombra';
import type { RoadWorld } from '../../3d/road/world';
import type { Look } from './bioma';
import { balsa, barraca, buggy, cavalete, colheitadeira, cone, draga, estandarte, monte, type R, redes, rolo, sorteio, trator } from './cenario';
import type { Bio } from './dados';
import type { Estrada } from './estrada';
import type { Gado } from './gado';
import { alguem, type Gente, pessoa } from './gente';
import { Bandeira, type Manda } from './bandeira';
import { aviso, placa } from './placas';
import { chaoDaObra, lasca } from './obra-chao';
import { planeja, type Sinistro, vez } from './sinistro';
import { Cones, Esquiva } from './solto';

/** um lugar a cada tantos metros de pista */
const PASSO = 1150;
/** some a esta distância atrás (quem olha para trás já não vê) */
const SOME = 600;
/** um sinistro monta mais cedo: a fila dele também nasce fora da vista */
const ANTES = 110;
const O = [0, 0, 0, 0, 0];
const TAU = Math.PI * 2;
/** cada pessoa fala sempre com a mesma voz, do começo ao fim */
const voz = (ela: boolean) => ({ vai: ela ? 'voz-m1-vai' : 'voz-h1-vai', para: ela ? 'voz-m1-para' : 'voz-h1-para' });
export type Tipo = 'colheita' | 'boiada' | 'obra' | 'blitz' | 'quebrado' | 'feira' | 'romaria' | 'mate' | 'queimada' | 'revoada' | 'garimpo' | 'buggy' | 'balsa' | 'parada' | 'sinistro';
/** quem está dirigindo */
export interface Eu {
  s: number;
  lat: number;
  v: number;
}
interface Ativo {
  s: number;
  tipo: Tipo;
  grp: THREE.Group;
  passo?(dt: number, t: number, eu: Eu): void;
  fim?(): void;
  /** gente que desvia do caminhão, cones que tombam, e o que ainda falta montar */
  soltos?: ((dt: number, eu: Eu) => void)[];
  monta?: (() => void)[];
  /** quebrado: dá para comunicar no radio, e já comunicou? */
  radio?: { feito: boolean };
}
interface Peca {
  s: number;
  lat: number;
  ry?: number;
  f: (b: Mb) => void;
  cone?: boolean;
  quem?: Gente;
}
/** em pé, na pose de `g`; foge se o caminhão vier */
const emPe = (s: number, lat: number, ry: number, quem: Gente): Peca => ({ s, lat, ry, quem, f: (b) => pessoa(b, quem) });
/** o que cada bioma tem, com peso */
const TEM: Record<Bio, Partial<Record<Tipo, number>>> = {
  pampa: { colheita: 2.4, boiada: 2, mate: 1.6, romaria: 0.6, feira: 0.8, obra: 1, blitz: 0.8, quebrado: 1, parada: 0.8, revoada: 1.2 },
  araucaria: { colheita: 2, feira: 1.6, mate: 1, obra: 1.2, blitz: 0.8, quebrado: 1.2, romaria: 0.6, parada: 1, revoada: 1, boiada: 0.6 },
  mata: { feira: 1.6, romaria: 1.2, obra: 1.4, blitz: 1, quebrado: 1.3, parada: 1.4, revoada: 1.2, colheita: 0.8, boiada: 0.4 },
  cerrado: { colheita: 2.4, queimada: 1.5, boiada: 1.6, revoada: 1.4, feira: 1, obra: 1, blitz: 0.8, quebrado: 1, parada: 0.6 },
  pantanal: { revoada: 2.6, boiada: 2.4, queimada: 1, feira: 0.6, quebrado: 0.8, obra: 0.7, parada: 0.4 },
  caatinga: { feira: 2, romaria: 2, boiada: 1.4, revoada: 1, quebrado: 1.2, obra: 0.9, blitz: 0.7, parada: 1, queimada: 0.4 },
  cocais: { feira: 2, boiada: 1.2, parada: 1.2, queimada: 0.9, revoada: 1.2, romaria: 1, quebrado: 1, obra: 0.9, balsa: 1.5 },
  amazonia: { queimada: 1.8, garimpo: 2.4, balsa: 3, revoada: 2.2, feira: 1, quebrado: 1.4, boiada: 1, parada: 0.8, obra: 0.9 },
  lavrado: { revoada: 1.6, boiada: 1.8, queimada: 1.2, feira: 1, parada: 0.8, quebrado: 0.8, blitz: 0.9 },
  restinga: { buggy: 3, feira: 2, revoada: 1.6, parada: 1.2, blitz: 1, romaria: 0.6, quebrado: 0.8, obra: 0.8 },
};
/** gado que atravessa em cada lugar */
const REBANHO: Record<Bio, string> = { pampa: 'hereford', araucaria: 'holandes', mata: 'nelore', cerrado: 'nelore', pantanal: 'nelore', caatinga: 'bode', cocais: 'bufalo', amazonia: 'nelore', lavrado: 'nelore', restinga: 'nelore' };
/** ave que cruza o céu: corpo, ponta da asa, tamanho, quantas, altura */
const AVES: Record<Bio, [number, number, number, number, number]> = {
  pampa: [0x8d8a84, 0x2f2d2c, 0.6, 9, 16], araucaria: [0x55663f, 0x3a4a30, 0.5, 12, 22], mata: [0x23211f, 0x34302c, 1.1, 5, 34], cerrado: [0x3e6c8c, 0xb89a3a, 0.9, 7, 20], pantanal: [0xdcd8ce, 0xb9b4a8, 1.1, 16, 15],
  caatinga: [0x23211f, 0x3a3531, 1.2, 6, 38], cocais: [0xdcd8ce, 0xc2bdb1, 1, 12, 17], amazonia: [0x9a4034, 0x3d6484, 0.95, 8, 24], lavrado: [0xb06a58, 0x8f4f44, 0.9, 10, 18], restinga: [0xd6d3ca, 0x4a4a4a, 0.8, 11, 13],
};

export class Acontece {
  private vivos: Ativo[] = [];
  private nasce: Generator<void, void> | null = null;
  private feito: number | null = null;
  private ultimos: Tipo[] = [];
  private sombra: Sombra;
  private caixas: { g: () => [number, number, number, number]; w: number; l: number; h: number }[] = [];
  private lod: 0 | 1;
  private aves: THREE.InstancedMesh | null = null;
  private lamps: Lamps;
  /** nasce a esta distância à frente: além do que se desenha */
  private nasceEm: number;
  readonly sinistros: Sinistro[];
  private pos = new Set<Sinistro>();
  constructor(private cena: THREE.Object3D, private land: RoadWorld, private road: Estrada, private look: Look, private gado: Gado, nivel: Tier, private jogo: Jogo, private vale: Tipo[] | null = null, private solidos: () => Solids | null = () => null) {
    this.lod = nivel >= 2 ? 0 : 1;
    this.nasceEm = land.ahead + 70;
    this.lamps = new Lamps(cena, 48);
    this.sinistros = !vale || vale.includes('sinistro') ? planeja(road.L, road.seed, (s) => this.livre(s, 230, true)) : [];
    this.sombra = new Sombra(cena, 72);
  }
  /** o que está acontecendo por perto (conferência) */
  get agora(): { tipo: Tipo; s: number }[] {
    return this.vivos.map(({ tipo, s }) => ({ tipo, s }));
  }
  /** o que avisar no telefone e no mapa: o sinistro de longe, a obra quando já existe */
  avisos(s: number): { s: number; kind: 'sinistro' | 'obra' }[] {
    const l: { s: number; kind: 'sinistro' | 'obra' }[] = this.sinistros.filter((q) => q.s > s - 60 && q.s < s + 2200).map((q) => ({ s: q.s, kind: 'sinistro' }));
    for (const a of this.vivos) if (a.tipo === 'obra' && a.s > s - 60) l.push({ s: a.s, kind: 'obra' });
    return l.sort((a, b) => a.s - b.s);
  }
  /** trecho de 40 em volta do sinistro */
  lento(s: number): boolean {
    return this.sinistros.some((q) => Math.abs(q.s - s) < 210);
  }
  /** há um quebrado perto e ninguém comunicou? devolve o lugar */
  pede(eu: Eu): number | null {
    return this.vivos.find((a) => a.radio && !a.radio.feito && eu.s > a.s - 90 && eu.s < a.s + 170)?.s ?? null;
  }
  chama(): void {
    for (const a of this.vivos) if (a.radio) a.radio.feito = true;
  }
  /* ------------------------------ sorteio ------------------------------ */
  private livre(s: number, folga: number, reta = false): boolean {
    const { road } = this;
    if (s < 260 || s > road.L - 330) return false;
    if (road.stops.some((q) => Math.abs(q.s - s) < (q.half ?? 45) + folga)) return false;
    if (road.bridges.some((b) => s > b.s0 - folga && s < b.s1 + folga)) return false;
    if (reta) for (let d = -60; d <= 60; d += 20) if (Math.abs((road.sample(s + d, O), O[4])) > 1 / 420 || Math.abs(road.grade(s + d)) > 0.045) return false;
    return true;
  }
  private roca(s: number): 1 | -1 | 0 {
    const c = ['soja', 'milho', 'arroz'];
    const at = (sg: 1 | -1) => [-70, 0, 70].every((d) => c.includes(this.look.belt(s + d, sg)));
    return at(-1) ? -1 : at(1) ? 1 : 0;
  }
  private escolhe(s: number, r: number): Tipo | null {
    const { look, jogo } = this;
    const h = jogo.hora();
    const dia = h > 6.2 && h < 18.4;
    const chove = jogo.chuva() > 0.35;
    const cabe: Record<Tipo, () => boolean> = {
      colheita: () => dia && !chove && this.roca(s) !== 0,
      boiada: () => dia && this.livre(s, 90, true) && !['mata'].includes(look.belt(s, 1)) && !['mata'].includes(look.belt(s, -1)),
      obra: () => dia && !chove && this.livre(s, 190, true),
      blitz: () => this.livre(s, 110, true),
      quebrado: () => this.livre(s, 80, true),
      feira: () => h > 6 && h < 20 && this.livre(s, 90, true),
      romaria: () => h > 5 && h < 19 && !chove && this.livre(s, 120, true),
      mate: () => !chove && this.livre(s, 60),
      queimada: () => !chove,
      revoada: () => dia && !chove,
      garimpo: () => dia && !!look.acude(s),
      buggy: () => dia && !chove && this.livre(s, 100),
      balsa: () => this.road.bridges.some((b) => Math.abs((b.s0 + b.s1) / 2 - s) < 420 && b.s1 - b.s0 > 60),
      parada: () => this.livre(s, 70, true),
      sinistro: () => false,
    };
    const l = (Object.entries(TEM[look.rota.bio(s)]) as [Tipo, number][]).filter(([t]) => !this.ultimos.includes(t) && cabe[t]());
    let w = r * l.reduce((a, q) => a + q[1], 0);
    return (l.find((q) => (w -= q[1]) <= 0) ?? l[0])?.[0] ?? null;
  }
  /** monta já um acontecimento num lugar (página de fotos) */
  poe(tipo: Tipo, s: number): void {
    for (const _ of this.monta(tipo, s, 7)) void _;
  }
  /** tudo pronto na hora (página de fotos) */
  private *monta(tipo: Tipo, s: number, semente: number): Generator<void, void> {
    const grp = new THREE.Group();
    this.cena.add(grp);
    const a: Ativo = { s, tipo, grp };
    const rnd = sorteio(semente);
    for (let i = 0; i < 5; i++) rnd();
    yield* this[tipo](a, rnd);
    this.vivos.push(a);
    this.ultimos.push(tipo);
    if (this.ultimos.length > 4) this.ultimos.shift();
  }
  /* ------------------------------ andamento ------------------------------ */
  private cam = new THREE.Vector3();
  update(dt: number, t: number, eu: Eu, cam?: THREE.Vector3): void {
    this.lamps.begin();
    this.cam = cam ?? this.cam;
    const i = Math.floor((eu.s + this.nasceEm) / PASSO - 0.5);
    this.feito ??= Math.floor((eu.s + 120) / PASSO - 0.5);
    let sin: Sinistro | undefined;
    if (this.nasce) {
      if (this.nasce.next().done) this.nasce = null;
    } else if ((sin = this.sinistros.find((q) => !this.pos.has(q) && q.s - eu.s < this.nasceEm + ANTES))) {
      this.pos.add(sin);
      // quem recomeça a viagem em cima do lugar passa livre
      if (sin.s - eu.s > 160) this.nasce = this.monta('sinistro', sin.s, Math.floor(hash2(Math.floor(sin.s), this.road.seed % 9973) * 1e9));
    } else if (i > this.feito) {
      const k = ++this.feito;
      const semente = Math.floor(hash2(k, 71 + Math.floor(this.jogo.hora() / 6) * 13) * 1e9);
      // procura em volta um pedaço onde caiba alguma coisa
      for (let d = 0; d < 5; d++) {
        const s = (k + 0.5) * PASSO + (hash2(k, 31) - 0.5) * 380 + d * 70;
        const tipo = this.escolhe(s, hash2(k * 5 + d, 47 + (semente % 97)));
        if (!tipo) continue;
        if ((this.vale && !this.vale.includes(tipo)) || this.sinistros.some((q) => Math.abs(q.s - s) < 900) || s < eu.s + 500) break;
        this.nasce = this.monta(tipo, s, semente);
        break;
      }
    }
    this.sombra.begin();
    for (let k = this.vivos.length - 1; k >= 0; k--) {
      const a = this.vivos[k];
      if (eu.s > a.s + SOME) {
        this.vivos.splice(k, 1);
        this.tira(a);
      } else if (a.s < eu.s + this.nasceEm + ANTES + 20) {
        a.monta?.shift()?.();
        a.passo?.(dt, t, eu);
        a.soltos?.forEach((f) => f(dt, eu));
      }
    }
    const sol = this.land.green.sol;
    for (const c of this.caixas) {
      const [x, y, z, yaw] = c.g();
      this.sombra.push(1, x + sol.dx * c.h * 0.5, y, z + sol.dz * c.h * 0.5, yaw, c.w + Math.abs(sol.dx) * c.h * 0.7, c.l + Math.abs(sol.dz) * c.h * 0.7, 0.9);
    }
    this.sombra.end();
    this.lamps.end();
  }
  shift(dx: number, dz: number): void {
    for (const a of this.vivos) a.grp.position.set(a.grp.position.x - dx, 0, a.grp.position.z - dz);
  }
  private tira(a: Ativo): void {
    a.fim?.();
    this.cena.remove(a.grp);
    a.grp.traverse((o) => o.userData.own && ((o as THREE.Mesh).geometry?.dispose(), (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose()));
  }
  dispose(): void {
    this.nasce = null;
    for (const a of this.vivos) this.tira(a);
    this.vivos = [];
    this.sombra.dispose();
    this.lamps.dispose();
    this.aves?.geometry.dispose();
  }
  /* ------------------------------ ferramentas ------------------------------ */
  /** ponto do chão: x, y, z e rumo da pista */
  private at(s: number, lat: number): [number, number, number, number] {
    this.road.sample(s, O);
    const [x, y, z, h] = O;
    return [x + Math.cos(h) * lat, Math.abs(lat) < 5.6 ? y : this.road.terrain(s, lat, y), z - Math.sin(h) * lat, h];
  }
  /** várias peças numa malha só: cada uma com o pé no próprio chão */
  private junta(a: Ativo, tudo: Peca[], sombra = true): THREE.Mesh | null {
    const cs = tudo.filter((q) => q.cone);
    if (cs.length) {
      const gc = geom((b) => cone(b, 0, 0), this.lod);
      // cone de obra: cada um com a sua sujeira, uns quase pretos embaixo
      gc.setAttribute('aSujo', new THREE.InstancedBufferAttribute(new Float32Array(cs.flatMap((_, i) => [0.45 + ((i * 37) % 10) * 0.05, 0.14 + ((i * 53) % 10) * 0.045, 0.18 + ((i * 71) % 10) * 0.03, 2])), 4));
      const c = new Cones(gc, solidMat(), cs, (s, lat) => this.at(s, lat), a.grp, (k) => (k > 0.5 ? sfx.thud() : sfx.bump()));
      a.grp.add(c.malha);
      (a.soltos ??= []).push((dt, eu) => c.passo(dt, eu));
    }
    for (const q of tudo) if (q.quem) this.gentil(a, q as Peca & { quem: Gente });
    const l = tudo.filter((q) => !q.cone && !q.quem);
    if (!l.length) return null;
    const [x0, y0, z0] = this.at(l[0].s, l[0].lat);
    const g = geom((b) => {
      for (const q of l) {
        const [x, y, z, h] = this.at(q.s, q.lat);
        b.at(x - x0, y - y0, z - z0, () => q.f(b), 0, h + (q.ry ?? 0), 0);
      }
    }, this.lod);
    const m = new THREE.Mesh(g, solidMat());
    m.userData.own = true;
    m.castShadow = sombra && this.lod === 0;
    m.position.set(x0 - a.grp.position.x, y0, z0 - a.grp.position.z);
    a.grp.add(m);
    return m;
  }
  /** pessoa que foge do caminhão: parada na pose dela; correndo, quatro tempos de passo (montados aos poucos, antes de chegar) */
  private gentil(a: Ativo, q: Peca & { quem: Gente }): void {
    const em = this.peca(a, q.f);
    const ry = q.ry ?? 0;
    this.leva(a, em, q.s, q.lat, ry);
    const corre: THREE.Mesh[] = [];
    for (let k = 0; k < 4; k++)
      (a.monta ??= []).push(() => {
        const m = this.peca(a, (b) => pessoa(b, { ...q.quem, maoD: undefined, maoE: undefined, curva: 0.12, passo: k / 4 }));
        m.visible = false;
        corre.push(m);
      });
    const e = new Esquiva();
    let mexeu = false;
    (a.soltos ??= []).push((dt, eu) => {
      if (!(dt > 0) || Math.abs(eu.s - q.s) > 140) return;
      const anda = e.passo(dt, q.s, q.lat, eu) && corre.length === 4;
      if (!anda && !mexeu) return;
      mexeu = anda;
      const n = anda ? Math.floor(e.passos * 3) & 3 : -1;
      em.visible = n < 0;
      corre.forEach((m, i) => (m.visible = i === n));
      this.leva(a, n < 0 ? em : corre[n], q.s, q.lat + e.off, n < 0 ? ry : (Math.sign(e.v) * Math.PI) / 2);
    });
  }
  /** `sujo`: barro, poeira e até onde sobe (m) e 2 = piche, como nos veículos (suja.ts) */
  private peca(a: Ativo, f: (b: Mb) => void, sujo?: [number, number, number, number]): THREE.Mesh {
    const m = new THREE.Mesh(geom(f, this.lod), solidMat());
    if (sujo) m.geometry.setAttribute('aSujo', new THREE.InstancedBufferAttribute(new Float32Array(sujo), 4));
    m.userData.own = true;
    m.castShadow = this.lod === 0;
    a.grp.add(m);
    return m;
  }
  /** leva uma peça que anda para (s, lat) */
  private leva(a: Ativo, o: THREE.Object3D, s: number, lat: number, ry = 0, dy = 0): void {
    const [x, y, z, h] = this.at(s, lat);
    o.position.set(x - a.grp.position.x, y + dy, z - a.grp.position.z);
    o.rotation.y = h + ry;
  }
  private fumo(a: Ativo, kind: ParticleKind, o: EmitOpts & { rate?: number }, onde: () => [number, number, number]): Emitter | null {
    const e = this.jogo.fx?.emitter(kind, o);
    if (!e) return null;
    const passo = a.passo;
    a.passo = (dt, t, eu) => {
      passo?.(dt, t, eu);
      const [s, lat, dy] = onde();
      const [x, y, z] = this.at(s, lat);
      e.pos.set(x, y + dy, z);
    };
    this.aoFim(a, () => e.remove());
    return e;
  }
  private aoFim(a: Ativo, f: () => void): void {
    const v = a.fim;
    a.fim = () => (v?.(), f());
  }
  private caixa(a: Ativo, g: () => [number, number], ry: number, w: number, l: number, h: number): void {
    const q = { g: () => { const [x, y, z, r] = this.at(...g()); return [x, y, z, r + ry] as [number, number, number, number]; }, w, l, h };
    this.caixas.push(q);
    this.aoFim(a, () => void this.caixas.splice(this.caixas.indexOf(q), 1));
  }
  private carro(a: Ativo, i: number, s: number, lat: number, ry: number): THREE.Group {
    const c = buildTraffic(i);
    pousa(this.road, c.root, s, lat, ry, 0.72, i % 6 === 1 ? 2 : 1.25);
    c.root.position.x -= a.grp.position.x;
    c.root.position.z -= a.grp.position.z;
    a.grp.add(c.root);
    const g = i % 6 === 1 ? [2.4, 7, 2.8] : [1.8, 4.4, 1.4];
    this.caixa(a, () => [s, lat], ry, g[0], g[1], g[2]);
    this.aoFim(a, () => c.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose()));
    return c.root as THREE.Group;
  }
  /** caixa que segura o caminhão de quem dirige */
  private duro(a: Ativo, s: number, lat: number, ry: number, w: number, l: number): void {
    const S0 = this.solidos();
    if (!S0) return;
    const [x, , z, h] = this.at(s, lat);
    const b = S0.add(x, z, h + ry, w / 2, l / 2, s);
    this.aoFim(a, () => S0.drop(b));
  }
  /** luzes de um veículo do acontecimento: pisca-alerta e lanterna */
  private luzes(a: Ativo, o: THREE.Object3D, z: { x: number; yf: number; zf: number; yr: number; zr: number }, t: number, alerta: boolean, anda = false): void {
    _o.position.copy(o.position).add(a.grp.position);
    _o.quaternion.copy(o.quaternion);
    const on = alerta && t % 0.76 < 0.4;
    for (const e of [1, -1]) {
      if (on) this.lamps.put(_o, e * (z.x + 0.08), z.yr, z.zr - 0.02, 0.6, 0xff9a1c, 1, true, this.cam), this.lamps.put(_o, e * (z.x + 0.08), z.yf - 0.05, z.zf + 0.02, 0.5, 0xff9a1c, 1, false, this.cam);
      if (anda) this.lamps.put(_o, e * z.x, z.yr, z.zr, 0.36, 0xff2a14, 0.6, true, this.cam), this.lamps.put(_o, e * z.x, z.yf, z.zf, 0.7, 0xffeccb, 0.8, false, this.cam);
    }
  }
  /** viatura parada com o giroflex; devolve quem pisca */
  private viatura(a: Ativo, s: number, lat: number, ry: number): (t: number) => void {
    this.carro(a, 5, s, lat, ry);
    this.duro(a, s, lat, ry, 1.8, 4.4);
    const gir = [0, 1].map((k) =>
      this.peca(a, (b) => {
        b.use(S.plastic, 0x2a2c30).box(1.15, 0.06, 0.3, 0, 1.68, -0.2, 0.02);
        b.light(k ? 0x3f6fd8 : 0xd8413a, 2.6).box(0.46, 0.11, 0.24, k ? 0.3 : -0.3, 1.76, -0.2, 0.03);
        b.use([0.3, 0, 0, 0], k ? 0x552a28 : 0x27365c).box(0.46, 0.11, 0.24, k ? -0.3 : 0.3, 1.76, -0.2, 0.03);
      }),
    );
    gir.forEach((o) => this.leva(a, o, s, lat, ry));
    return (t) => gir.forEach((o, k) => {
      const on = Math.floor(t * 3.4) % 2 === k;
      o.visible = on;
      if (!on) return;
      _o.position.copy(o.position).add(a.grp.position);
      _o.quaternion.copy(o.quaternion);
      for (const v of [true, false]) this.lamps.put(_o, k ? 0.3 : -0.3, 1.77, v ? -0.36 : 0, 1.1, k ? 0x4f86ff : 0xff3a2a, 0.85, v, this.cam);
    });
  }
  /** gente andando: três figuras, quatro tempos de passo cada uma */
  private *turma(a: Ativo, quem: Gente[], n: number): Generator<void, (l: { s: number; lat: number; ry: number; fase: number }[]) => void> {
    const M: THREE.InstancedMesh[] = [];
    for (const g of quem)
      for (let f = 0; f < 4; f++) {
        yield;
        const m = new THREE.InstancedMesh(geom((b) => pessoa(b, { ...g, passo: f / 4 }), this.lod), solidMat(), n);
        m.frustumCulled = false;
        m.userData.own = true;
        m.count = 0;
        a.grp.add(m);
        M.push(m);
      }
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const um = new THREE.Vector3(1, 1, 1);
    const p = new THREE.Vector3();
    return (l) => {
      for (const m of M) m.count = 0;
      l.forEach((e, i) => {
        const m = M[(i % quem.length) * 4 + (Math.floor(e.fase * 4) & 3)];
        const [x, y, z, h] = this.at(e.s, e.lat);
        m.setMatrixAt(m.count++, m4.compose(p.set(x - a.grp.position.x, y, z - a.grp.position.z), q.setFromAxisAngle(UP, h + e.ry), um));
      });
      for (const m of M) m.instanceMatrix.needsUpdate = true;
    };
  }
  /* ------------------------------ acontecimentos ------------------------------ */
  private *colheita(a: Ativo, rnd: R): Generator<void, void> {
    const sg = this.roca(a.s) || 1;
    const cor = [0x4e6b45, 0xa7843a, 0x8f4034][Math.floor(rnd() * 3)];
    const m = this.peca(a, colheitadeira(cor));
    yield;
    const t2 = this.peca(a, trator([0x8f4034, 0x3f5f7a, 0x4e6b45][Math.floor(rnd() * 3)]));
    yield;
    // carreta graneleira que acompanha
    const g = this.peca(a, (b) => {
      b.use([0.6, 0, 0.25, 0.35], 0x7f8a72).box(2.3, 1.3, 4.4, 0, 1.75, 0, 0.08);
      b.use([0.95, 0, 0, 0], 0xb48f4e).box(2.1, 0.3, 4.2, 0, 2.4, 0, 0.13);
      b.use(S.iron, 0x3b3f42).box(0.2, 0.2, 6.4, 0, 0.95, 0.9, 0.03);
      b.both(() => b.use(S.rubber, 0x26282a).cyl(0.55, 0.36, 'x', 1.05, 0.55, -0.6, b.lo ? 12 : 20, 0.05));
    });
    let q = 0;
    let vai = 1;
    const lat = sg * (39 + rnd() * 8);
    a.passo = (dt) => {
      q += vai * dt * 1.7;
      if (Math.abs(q) > 62) (vai = -vai), (q = Math.sign(q) * 61.9);
      const r = vai > 0 ? 0 : Math.PI;
      this.leva(a, m, a.s + q, lat, r);
      this.leva(a, t2, a.s + q + vai * 1, lat + sg * 7.5, r);
      this.leva(a, g, a.s + q - vai * 4.6, lat + sg * 7.5, r);
    };
    this.caixa(a, () => [a.s + q, lat], 0, 4.4, 8, 3.2);
    this.caixa(a, () => [a.s + q - vai * 2, lat + sg * 7.5], 0, 2.3, 9, 2);
    this.fumo(a, 'dust', { rate: 9, size: 5.5, life: 2.2, radius: 2.6, color: 0xcdb48a }, () => [a.s + q - vai * 4, lat, 1.4]);
    this.fumo(a, 'dust', { rate: 5, size: 3, life: 1.4, radius: 1.2, color: 0xcdb48a }, () => [a.s + q - vai * 7, lat + sg * 7.5, 0.5]);
  }
  private *boiada(a: Ativo, rnd: R): Generator<void, void> {
    const raca = REBANHO[this.look.rota.bio(a.s)];
    const miudo = raca === 'bode';
    const n = miudo ? 18 : 14;
    const sg = rnd() < 0.5 ? 1 : -1;
    const l = Array.from({ length: n }, (_, i) => ({ s: a.s + (rnd() - 0.5) * 12, lat: sg * (8.6 + rnd() * 3.6), espera: (i / n) * (miudo ? 9 : 13) + rnd() * 1.4, v: 0.95 + rnd() * 0.3, yaw: 0, c: rnd() * 6, k: (i % 5 === 4 ? 0.66 : 0.95) + rnd() * 0.1, tom: 0.85 + rnd() * 0.25, seed: rnd() }));
    // dois peões a cavalo (ou a pé, com bode) e um na pista com pano vermelho
    const pe = [
      { s: a.s - 9, lat: sg * 12.4, espera: 2, v: 1, yaw: 0, c: 0, k: 1, tom: 1, seed: 0.3 },
      { s: a.s + 9, lat: sg * 12.8, espera: miudo ? 10 : 14, v: 1.05, yaw: 0, c: 2, k: 1, tom: 0.8, seed: 0.7 },
    ];
    const cav: THREE.Mesh[] = [];
    for (let i = 0; i < 2; i++) {
      yield;
      cav.push(this.peca(a, (b) => {
        pessoa(b, { ...alguem(rnd, { saia: false, chapeu: 'palha' }), montado: true, maoE: [0.12, 1.02, 0.4], maoD: [-0.14, 1.0, 0.38] });
        b.use(S.leather, 0x6d4a30).box(0.46, 0.12, 0.6, 0, 0.86, 0, 0.05);
      }));
    }
    yield;
    this.junta(a, [
      { s: a.s - 42, lat: -4.9, ry: Math.PI, f: (b) => (pessoa(b, { ...alguem(rnd, { saia: false, chapeu: 'palha' }), maoD: [-0.62, 1.55, 0.25] }), b.use([0.9, 0, 0, 0], 0x9c3a30).surf((u, v) => [-0.62 - u * 0.05 + Math.sin(v * 5) * 0.02, 1.58 - v * 0.6, 0.28 + (u - 0.5) * 0.62], 4, 4, { two: 0.012 })) },
      { s: a.s + 40, lat: 4.9, ry: 0, f: (b) => pessoa(b, { ...alguem(rnd, { saia: false }), maoE: [0.6, 1.5, 0.25] }) },
    ]);
    const av = [aviso('boi')];
    av.forEach((o) => this.land.place(a.grp, o, a.s - 175, -7.9, Math.PI));
    for (const o of av) o.position.x -= a.grp.position.x, (o.position.z -= a.grp.position.z);
    const tr = this.jogo.trafego;
    const st: { s: number; way: 1 | -1 }[] = [{ s: a.s - 20, way: 1 }, { s: a.s + 20, way: -1 }];
    let seg = false;
    let t0 = 0;
    const solta = () => {
      if (seg) for (const q of st) tr()?.segura.splice(tr()!.segura.indexOf(q), 1);
      seg = false;
    };
    const anda = (q: (typeof l)[0], dt: number, corre: number) => {
      const alvo = -sg * (8.4 + q.seed * 4);
      const fora = sg > 0 ? q.lat > alvo : q.lat < alvo;
      if (t0 < q.espera) return 0;
      const v = q.v * corre;
      q.c += dt * v * 5.2;
      if (fora) {
        q.lat -= sg * v * dt;
        q.s += Math.sin(q.c * 0.13 + q.seed * 9) * 0.25 * dt;
        q.yaw = -sg * Math.PI / 2;
      } else {
        q.s += v * 0.55 * dt;
        q.yaw += (0 - q.yaw) * Math.min(1, dt * 1.4);
      }
      return Math.min(1, v * 0.7);
    };
    a.passo = (dt, _t, eu) => {
      const d = a.s - eu.s;
      if (t0 > 0 || d < 430) t0 += dt;
      if (t0 > 0 && !seg && l.some((q) => Math.abs(q.lat) < 7 && t0 < 90) && tr()) (seg = true), tr()!.segura.push(...st);
      if (seg && (t0 > 90 || l.every((q) => (sg > 0 ? q.lat < -5.6 : q.lat > 5.6)))) solta();
      // caminhão chegando sem parar: o peão grita e o gado corre para fora da faixa
      const perto = d > -14 && d < Math.max(34, eu.v * 3.2) && eu.v > 3;
      const corre = perto ? 4.2 : 1;
      const x: Bichinho[] = [];
      for (const q of l) {
        if (perto && Math.abs(q.lat - eu.lat) < 5 && Math.abs(q.s - eu.s) < 26) q.lat += (q.lat > eu.lat ? 1 : -1) * dt * 7;
        const g = anda(q, dt, corre);
        const [px, py, pz, h] = this.at(q.s, q.lat);
        x.push({ r: raca, x: px, y: py - 0.02, z: pz, yaw: h + (q.yaw || (t0 < q.espera ? -sg * 1.1 + q.seed : 0)), k: q.k, seed: q.seed, tom: q.tom, ciclo: q.c, passo: g });
      }
      pe.forEach((q, i) => {
        const g = anda(q, dt, corre > 1 ? 2 : 1);
        const [px, py, pz, h] = this.at(q.s, q.lat);
        const yaw = h + (q.yaw || -sg * 1.3);
        if (!miudo) x.push({ r: 'cavalo', x: px, y: py - 0.02, z: pz, yaw, k: 1, seed: q.seed, tom: q.tom, ciclo: q.c, passo: g });
        cav[i].position.set(px - a.grp.position.x, py + (miudo ? 0 : 0.62 + Math.abs(Math.sin(q.c)) * 0.05 * g), pz - a.grp.position.z);
        cav[i].rotation.y = yaw;
      });
      this.gado.extra.set(a, x);
    };
    this.aoFim(a, () => (solta(), this.gado.extra.delete(a)));
    if (!miudo) this.fumo(a, 'dust', { rate: 4, size: 2.2, life: 1.2, radius: 5 }, () => [a.s, l[4].lat, 0.3]);
  }
  private *obra(a: Ativo, rnd: R): Generator<void, void> {
    const s = a.s;
    const l: Peca[] = [];
    for (let d = -52; d <= 52; d += 6.5) l.push({ s: s + d, lat: Math.abs(d) > 45 ? 1.6 : 0.35, f: (b) => cone(b, 0, 0), cone: true });
    l.push({ s: s - 47, lat: 2.4, ry: Math.PI, f: (b) => cavalete(b, 0, 0) }, { s: s + 47, lat: 2.4, f: (b) => cavalete(b, 0, 0) });
    this.junta(a, l);
    yield;
    const peao = (o: Partial<Gente>): Gente => ({ ...alguem(rnd, { saia: false, chapeu: 'capacete' }), colete: true, ...o });
    const pa = (b: Mb) => (pessoa(b, peao({ curva: 0.35, maoE: [0.2, 0.95, 0.5], maoD: [-0.12, 1.1, 0.35] })), b.use(S.wood, 0x8a6a48).bar([0.3, 0.2, 0.95], [-0.2, 1.3, 0.25], 0.018, 5).use(S.steel, 0x777c7f).box(0.24, 0.03, 0.3, 0.34, 0.12, 1.05, 0.01, 0.4));
    this.aoFim(a, chaoDaObra((q, l) => this.at(q, l), s + 6, s - 20, s + 3.5, a.grp));
    const entulho: Peca[] = Array.from({ length: this.lod ? 14 : 26 }, (_, i) => ({ s: s + 8 + rnd() * 11, lat: i % 3 ? 5.3 + rnd() * 1.1 : 0.9 + rnd() * 0.5, f: lasca(rnd, i % 3 ? 0.16 + rnd() * 0.26 : 0.1 + rnd() * 0.12) }));
    this.junta(a, [
      // massa asfáltica nova entre o que já foi feito e o buraco aberto; placas arrancadas na beira do corte
      { s: s + 5, lat: 3.4, f: (b) => monte(b, 0, 0, 1.3, 0x242324, rnd) }, ...entulho, { s: s + 25, lat: 7.6, f: (b) => monte(b, 0, 0, 2.1, 0x8a5a3c, rnd) }, { s: s - 26, lat: 7.8, f: (b) => monte(b, 0, 0, 1.7, 0x8f8a80, rnd) },
      { s: s + 15.6, lat: 2.6, ry: 0.3, f: pa, quem: peao({}) }, { s: s + 19.4, lat: 1.9, ry: 2.9, f: pa, quem: peao({}) }, emPe(s - 8, 5.2, 1.9, peao({ maoE: [0.16, 1.1, 0.24], maoD: [-0.16, 1.1, 0.24] })),
      emPe(s - 7, 6.4, -1.6, peao({ corChapeu: 0xd8d5ca })),
    ]);
    yield;
    const r = this.peca(a, rolo, [0.8, 0.34, 1.05, 2]);
    this.caixa(a, () => [s + z, 3.1], 0, 2.2, 4.6, 2.4);
    let z = -10;
    let vai = 1;
    this.carro(a, 1, s + 36, 3, Math.PI);
    yield;
    for (const [d, v] of [[-330, 0], [-190, 40]] as const) this.finca(a, aviso('obra', v), s + d, -7.9, Math.PI);
    const ela = Math.random() < 0.5;
    const b1 = this.manda(a, new Bandeira(peao({ mulher: ela }), true, voz(ela)), s - 56, -4.95, Math.PI);
    const b2 = this.manda(a, new Bandeira(peao({ mulher: !ela }), true, voz(!ela)), s + 56, 4.95, 0);
    const T = this.jogo.trafego;
    const eles = { s: s + 58, way: -1 as const };
    const nos = { s: s - 58, way: 1 as const };
    const des = { a: s - 60, b: s + 74, way: -1 as const, off: -3.8 };
    // quem já estava no trecho sai antes: o desvio põe as duas mãos na mesma faixa
    T()?.clear(s - 64, s + 80);
    T()?.desvio.push(des);
    const poe = (q: { s: number; way: 1 | -1 }, on: boolean) => {
      const L = T()?.segura;
      if (!L) return;
      const i = L.indexOf(q);
      if (on && i < 0) L.push(q);
      else if (!on && i >= 0) L.splice(i, 1);
    };
    // quem manda primeiro: metade das vezes a vez é de quem vem
    let vez: 1 | -1 = rnd() < 0.55 ? -1 : 1;
    let conta = 0;
    a.passo = (dt, _t, eu) => {
      z += vai * dt * 0.9;
      if (z > 0 || z < -17) vai = z > 0 ? -1 : 1;
      this.leva(a, r, s + z, 3.1, 0);
      const cars = T()?.cars ?? [];
      const dentro = (w: 1 | -1) => cars.some((c) => c.way === w && c.s > s - 60 && c.s < s + 58);
      const euDentro = eu.s > s - 58 && eu.s < s + 70;
      if (vez < 0 && eu.s > s - 130 && eu.s < s - 50) conta += dt;
      if (vez < 0 && conta > 9) vez = 1;
      poe(nos, vez < 0 || dentro(-1));
      poe(eles, vez > 0 || euDentro || dentro(1));
      const siga = vez > 0 && !dentro(-1);
      b1(dt, siga ? 'vai' : 'para', eu);
      const la = vez < 0 && !euDentro && !dentro(1);
      b2(dt, la ? 'vai' : 'para', eu);
      // passou: a outra fila anda
      if (eu.s > s + 75) vez = -1;
    };
    this.aoFim(a, () => {
      poe(nos, false);
      poe(eles, false);
      const D = T()?.desvio;
      if (D) D.splice(D.indexOf(des), 1);
    });
    this.fumo(a, 'steam', { rate: 3, size: 1.6, radius: 1 }, () => [s + 5, 3.4, 0.8]);
  }
  /** põe quem comanda o trânsito no lugar: sai da frente do caminhão e volta. Devolve o passo de cada quadro */
  private manda(a: Ativo, b: Bandeira, s: number, lat: number, ry: number): (dt: number, m: Manda, eu: Eu) => void {
    this.finca(a, b.g, s, lat, ry);
    const e = new Esquiva();
    let fora = 0;
    return (dt, m, eu) => {
      const d = s - eu.s - 6;
      if (!(dt > 0) || Math.abs(d) > 220) return;
      e.passo(dt, s, lat, eu);
      if (e.off !== fora) this.leva(a, b.g, s, lat + (fora = e.off), ry);
      b.passo(dt, m, d);
    };
  }
  private finca(a: Ativo, o: THREE.Object3D, s: number, lat: number, ry: number): void {
    this.leva(a, o, s, lat, ry);
    a.grp.add(o);
  }
  private *blitz(a: Ativo, rnd: R): Generator<void, void> {
    const s = a.s;
    const farda = (o: Partial<Gente> = {}): Gente => ({ camisa: 0x8a8264, calca: 0x3a4152, pele: alguem(rnd).pele, chapeu: 'bone', corChapeu: 0x3a4152, ...o });
    const l: Peca[] = [];
    for (let d = -26; d <= 26; d += 6.5) l.push({ s: s + d, lat: -4.15 - Math.max(0, Math.abs(d) - 14) * 0.12, f: (b) => cone(b, 0, 0), cone: true });
    l.push(emPe(s + 4, -8.4, 0.9, farda({ maoE: [0.14, 1.12, 0.26], maoD: [-0.14, 1.12, 0.26] })), emPe(s + 5.4, -7.4, -2.2, alguem(rnd)));
    this.junta(a, l);
    yield;
    this.carro(a, 0, s + 14, -8, 0.12);
    yield;
    this.carro(a, 3, s + 5.5, -5.6, 0);
    yield;
    // faixa da viatura e giroflex
    const gir = [0, 1].map((k) =>
      this.peca(a, (b) => {
        b.use(S.plastic, 0x2a2c30).box(1.15, 0.06, 0.3, 0, 1.52, -0.2, 0.02);
        b.light(k ? 0x3f6fd8 : 0xd8413a, 2.6).box(0.46, 0.11, 0.24, k ? 0.3 : -0.3, 1.6, -0.2, 0.03);
        b.use([0.3, 0, 0, 0], k ? 0x552a28 : 0x27365c).box(0.46, 0.11, 0.24, k ? -0.3 : 0.3, 1.6, -0.2, 0.03);
      }),
    );
    gir.forEach((o) => this.leva(a, o, s + 14, -8, 0.12));
    const guarda = this.manda(a, new Bandeira(farda({ colete: true }), false, { vai: 'voz-blitz', para: 'voz-blitz' }), s - 9, -5.1, Math.PI - 0.3);
    a.passo = (dt, t, eu) => (guarda(dt, 'vai', eu), gir).forEach((o, k) => (o.visible = Math.floor(t * 3.4) % 2 === k));
  }
  private *quebrado(a: Ativo, rnd: R): Generator<void, void> {
    const s = a.s;
    const sg = rnd() < 0.65 ? -1 : 1;
    const ry = sg < 0 ? 0 : Math.PI;
    const f = sg < 0 ? 1 : -1;
    const tipo = [0, 2, 3, 0][Math.floor(rnd() * 4)];
    const car = this.carro(a, tipo + 6 * Math.floor(rnd() * 3), s, sg * 5.5, ry);
    const luz = { x: 0.62, yf: 0.72, zf: 2.0, yr: 0.86, zr: -2.05 };
    yield;
    const tri = this.peca(a, (b) => {
      b.use([0.3, 0.1, 0, 0], 0xb0382c);
      const p: [number, number, number][] = [[-0.28, 0.06, 0], [0.28, 0.06, 0], [0, 0.52, 0.05]];
      for (let i = 0; i < 3; i++) b.bar(p[i], p[(i + 1) % 3], 0.03, 4);
      b.use(S.steel, 0x55595b).bar([-0.2, 0.03, 0.15], [0.2, 0.03, -0.12], 0.012, 4);
    });
    this.leva(a, tri, s - f * 30, sg * 4.7, ry + Math.PI);
    // galho na pista antes do triângulo: costume de estrada
    const galho = (b: Mb) => {
      for (let i = 0; i < (b.lo ? 5 : 11); i++) {
        const c = rnd() * TAU;
        b.use(S.leather, i % 2 ? 0x4b6136 : 0x5d6f3d).bar([0, 0.08, 0], [Math.cos(c) * 0.55, 0.12 + rnd() * 0.4, Math.sin(c) * 0.55], 0.05, 4);
      }
    };
    this.junta(a, [{ s: s - f * 44, lat: sg * 5.3, f: galho }, { s: s - f * 20, lat: sg * 6.6, f: galho }]);
    const dono = alguem(rnd, { saia: false, chapeu: 'bone' });
    // o dono debruçado no motor; depois em pé, a passo, para buscar o triângulo
    const olha = this.peca(a, (b) => pessoa(b, { ...dono, curva: 0.5, maoE: [0.18, 1.0, 0.62], maoD: [-0.18, 1.05, 0.62] }));
    this.leva(a, olha, s + f * 3, sg * 5.7, ry + Math.PI);
    yield;
    const anda = [0, 1, 2, 3].map((k) => this.peca(a, (b) => pessoa(b, { ...dono, passo: k / 4 })));
    anda.forEach((o) => (o.visible = false));
    const outro = this.peca(a, (b) => pessoa(b, { ...alguem(rnd), maoD: [-0.14, 1.56, 0.14] }));
    this.leva(a, outro, s + f * 0.8, sg * 8, ry + 1.4 * sg);
    this.duro(a, s, sg * 5.5, ry, 1.8, 4.4);
    let fumega = 1;
    this.fumo(a, 'steam', { rate: 6, size: 1.5, life: 1.5, radius: 0.35 }, () => [s + f * 1.6, sg * 5.5, fumega > 0 ? 1 : -60]);
    a.radio = { feito: false };
    // guincho de prancha: vem de fora da vista, encosta na frente, puxa o carro para cima e vai embora
    let g: { root: THREE.Object3D; wheels: THREE.Object3D[]; luz: { x: number; yf: number; zf: number; yr: number; zr: number } } | null = null;
    let nasceG: Generator<void, void> | null = null;
    const rampa: THREE.Mesh[] = [];
    const corpo: Body = { s: 0, lat: 0, v: 0, fore: 5.4, aft: 5.4, l0: 1.25 };
    let gs = s - f * 640;
    let gv = 21;
    let gl = sg * 1.9;
    let giro = 0;
    let fase = 0;
    let t0 = 0;
    const alvo = s + f * 11.5;
    const T = this.jogo.trafego;
    const some = () => {
      const L = T()?.corpos;
      const i = L?.indexOf(corpo) ?? -1;
      if (i >= 0) L!.splice(i, 1);
    };
    this.aoFim(a, () => {
      some();
      g?.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    });
    const eu0 = this;
    const constroi = function* (): Generator<void, void> {
      const c = pesado('prancha', 0xc9c3b4, 23);
      yield;
      a.grp.add(c.root);
      for (const e of [0.75, -0.75]) {
        const m = eu0.peca(a, (b) => b.use(S.steel, 0x7c8285).box(0.42, 0.06, 2.9, 0, 0, -1.45, 0.01));
        a.grp.remove(m);
        c.root.add(m);
        m.position.set(e, 1.16, -5.2);
        m.rotation.x = Math.PI / 2;
        rampa.push(m);
      }
      T()?.corpos.push(corpo);
      g = c;
    };
    a.passo = (dt, t, eu) => {
      const levado = fase >= 5;
      if (!a.radio!.feito) return void this.luzes(a, car, luz, t, true);
      t0 += dt;
      if (!g) {
        // só vem se quem chamou ficou por perto esperando
        if (Math.abs(eu.s - s) > 260) return void this.luzes(a, car, luz, t, true);
        if (t0 > 4) nasceG ??= constroi();
        nasceG?.next();
        this.luzes(a, car, luz, t, true);
        return;
      }
      const passo = (de: number, ate: number, dur: number, lat0: number, lat1: number) => {
        const k = Math.min(1, t0 / dur);
        const q = de + (ate - de) * k;
        const m = Math.floor(((Math.abs(ate - de) * k) / 1.3) * 4) & 3;
        anda.forEach((o, i) => ((o.visible = i === m), i === m && this.leva(a, o, q, lat0 + (lat1 - lat0) * k, (ate > de ? 0 : Math.PI))));
        return k >= 1;
      };
      const muda = () => ((fase++), (t0 = 0));
      if (fase === 0 || fase === 5) {
        // na estrada: segue o limite, freia atrás de quem estiver na faixa e encosta aos poucos
        const meta = fase === 0 ? Math.max(0, (alvo - gs) * f) : 1e3;
        let lim = Math.min(fase === 0 ? 21 : 19, Math.sqrt(2 * 1.9 * meta));
        const ve = (q: number, lat: number, folga: number, v: number) => {
          const d = (q - gs) * f - folga;
          if (d > -4 && d < 70 && Math.abs(lat - gl) < 2.4) lim = Math.min(lim, Math.max(0, v + (d - 4) * 0.4));
        };
        ve(eu.s, eu.lat, f > 0 ? 24 : 13, eu.v * f);
        for (const c of T()?.cars ?? []) if (c.way === f) ve(c.s, -c.way * 1.9 + c.off, 6 + c.len / 2, c.v);
        gv += Math.max(-5 * dt, Math.min((fase === 0 ? 2 : 1.1) * dt, lim - gv));
        gs += gv * f * dt;
        const encosta = fase === 0 ? meta < 58 : (gs - alvo) * f < 26;
        const l1 = sg * (encosta ? 5.4 : 1.9);
        const vl = Math.max(-1.5, Math.min(1.5, (l1 - gl) * 0.8)) * Math.min(1, gv / 3);
        gl += vl * dt;
        giro += (gv / 0.5) * dt;
        this.leva(a, g.root, gs, gl, ry + (vl * f) / Math.max(5, gv));
        g.root.rotation.order = 'YXZ';
        g.root.rotation.x = -Math.atan(this.road.grade(gs)) * f;
        for (const w of g.wheels) w.rotation.x = giro * (w.position.x < 0 ? -1 : 1);
        if (fase === 0 && meta < 0.4) muda();
      } else if (fase === 1) {
        // busca o triângulo
        olha.visible = false;
        fumega = 0;
        if (passo(s + f * 3, s - f * 29.4, 19, sg * 6.8, sg * 5.3)) muda();
      } else if (fase === 2) {
        const v = passo(s - f * 29.4, s + f * 5.6, 20, sg * 5.3, sg * 7.4);
        this.leva(a, tri, s - f * 29.4 + (f * 35 * t0) / 20, sg * (5.3 + (2.1 * t0) / 20) - f * 0.4, ry + 1.5, 0.55);
        if (v) (tri.visible = false), muda();
      } else if (fase === 3) {
        for (const m of rampa) m.rotation.x = Math.PI / 2 - Math.min(1, t0 / 2) * (Math.PI / 2 + 0.41);
        if (t0 > 2.4) muda();
      } else if (fase === 4) {
        const k = Math.min(1, t0 / 9);
        for (const m of rampa) m.rotation.x = -0.41 * (1 - Math.max(0, (t0 - 9.5) / 2) * 1.9);
        const cs = s + f * 10.2 * k;
        const pe = Math.min(1.2, Math.max(0, (cs - (s + f * 1.6)) * f * 0.42));
        this.leva(a, car, cs, sg * 5.5 + sg * -0.1 * k, ry, pe);
        car.rotation.order = 'YXZ';
        car.rotation.x = pe > 0.02 && pe < 1.19 ? -0.36 : 0;
        // sobe na cabine: os dois vão pelo lado de fora
        passo(s + f * 5.6, alvo + f * 4, 8, sg * 7.4, sg * 7.2);
        this.leva(a, outro, s + f * (0.8 + (14 * Math.min(8, t0)) / 8), sg * 8.1, ry);
        if (t0 > 11.6) (outro.visible = false), anda.forEach((o) => (o.visible = false)), muda(), (gv = 0);
      }
      corpo.s = gs;
      corpo.lat = gl;
      corpo.v = gv * f;
      if (levado) {
        // o carro vai na prancha
        _o.position.set(0, 1.2, -1.3).applyQuaternion(g.root.quaternion);
        car.position.copy(g.root.position).add(_o.position);
        car.rotation.order = 'YXZ';
        car.rotation.copy(g.root.rotation);
        a.s = gs;
        if (Math.abs(gs - eu.s) > this.nasceEm + 60) (a.grp.visible = false), some();
      }
      this.luzes(a, car, luz, t, !levado);
      this.luzes(a, g.root, g.luz, t, fase > 0 || (alvo - gs) * f < 120, true);
    };
  }
  /** batida ou tombamento: uma faixa fechada (às vezes a pista toda no começo), polícia, fila e a vez de cada lado */
  private *sinistro(a: Ativo, rnd: R): Generator<void, void> {
    const s = a.s;
    const q = this.sinistros.find((p) => p.s === s) ?? this.prova;
    const L = q.lado;
    const ry = L < 0 ? 0 : Math.PI;
    const T = this.jogo.trafego;
    const agora = () => this.jogo.relogio?.() ?? Date.now() / 1000;
    // a pista esvazia longe da vista e a fila se forma: gente de verdade na frente, carros simples atrás
    const nos = { s: s - 66, way: 1 as const };
    const eles = { s: s + 76, way: -1 as const };
    const des = L < 0 ? { a: s - 60, b: s + 30, way: 1 as const, off: 3.8 } : { a: s - 30, b: s + 60, way: -1 as const, off: -3.8 };
    const tr = T();
    if (tr) {
      tr.clear(s - 130, s + 190);
      tr.segura.push(nos, eles);
      tr.desvio.push(des);
      tr.fila(this.lod ? 3 : 4, s - 72, 1);
      tr.fila(this.lod ? 5 : 8, s + 82, -1);
    }
    yield;
    const tira = <X>(l: X[] | undefined, x: X) => void (l && l.includes(x) && l.splice(l.indexOf(x), 1));
    this.aoFim(a, () => (tira(T()?.segura, nos), tira(T()?.segura, eles), tira(T()?.desvio, des)));
    if (q.tipo === 'tombo') {
      const c = pesado('bau', fleetColor(rnd(), true), 7);
      const o = c.root;
      a.grp.add(o);
      this.leva(a, o, s, L * 1.75, ry + 0.13, 1.22);
      o.rotation.order = 'YXZ';
      o.rotation.z = Math.PI / 2 - 0.04;
      this.caixa(a, () => [s, L * 3.5], ry + 0.13, 3.5, 10.6, 2.4);
      this.duro(a, s, L * 3.5, ry + 0.13, 3.7, 10.6);
      this.aoFim(a, () => o.traverse((m) => (m as THREE.Mesh).geometry?.dispose()));
      yield;
      const cx = (k: number) => (b: Mb) => b.use([0.9, 0, 0.1, 0.1], k % 3 ? 0xa07a4e : 0xb8935f).box(0.6, 0.5, 0.75, 0, 0.25, 0, 0.02).use([0.8, 0, 0, 0], 0xc9b487).box(0.1, 0.505, 0.76, 0, 0.25, 0, 0.004);
      this.junta(a, Array.from({ length: this.lod ? 7 : 13 }, (_, i) => ({ s: s - (L < 0 ? 1 : -1) * (6 + rnd() * 5), lat: L * (1.4 + rnd() * 6), ry: rnd() * TAU, f: cx(i) })));
      this.fumo(a, 'smoke', { rate: 5, size: 3.4, life: 3.4, radius: 0.6, color: 0x6a6662 }, () => [s + (L < 0 ? 4.6 : -4.6), L * 3, 1.4]);
      this.fumo(a, 'steam', { rate: 4, size: 1.8, life: 1.6, radius: 0.4 }, () => [s + (L < 0 ? 4.8 : -4.8), L * 2.4, 1]);
    } else {
      // dois carros: a frente de um na lateral do outro, amassados de verdade
      const l: [number, number, number, number][] = [[0, s - 2.2, L * 2.1, ry + 0.5], [3 + 6, s + 1.9, L * 3.3, ry + 2.0]];
      const m: THREE.Group[] = [];
      for (const [i, q0, lat, g] of l) {
        m.push(this.carro(a, i, q0, lat, g));
        this.duro(a, q0, lat, g, 1.8, 4.4);
        yield;
      }
      a.grp.updateMatrixWorld(true);
      const bate = (o: THREE.Group, x: number, z: number, dx: number, dz: number, k: number) => {
        const p = new THREE.Vector3(x, 0.75, z).applyMatrix4(o.matrixWorld);
        const d = new THREE.Vector3(dx, -0.1, dz).transformDirection(o.matrixWorld);
        new Dents(o.children[0]).hit(p, d, k);
      };
      bate(m[0], 0.2, 2, 0, -1, 0.95);
      bate(m[1], 0.85, 0.4, -1, 0, 0.85);
      this.fumo(a, 'steam', { rate: 7, size: 2, life: 1.8, radius: 0.4 }, () => [s - 2.2 + (L < 0 ? 1.6 : -1.6), L * 2, 1]);
      this.fumo(a, 'smoke', { rate: 4, size: 2.6, life: 3, radius: 0.4, color: 0x77736e }, () => [s - 2.2 + (L < 0 ? 1.8 : -1.8), L * 2, 1.2]);
    }
    yield;
    const l: Peca[] = [];
    for (let d = -47; d <= 47; d += 6.7) l.push({ s: s + d, lat: L * (0.1 + Math.max(0, Math.abs(d) - 30) * 0.2), f: (b) => cone(b, 0, 0), cone: true });
    const farda = (o: Partial<Gente> = {}): Gente => ({ camisa: 0x8a8264, calca: 0x3a4152, pele: alguem(rnd).pele, chapeu: 'bone', corChapeu: 0x3a4152, colete: true, ...o });
    l.push(
      emPe(s - 14, L * 5.6, 1.2, farda({ maoE: [0.14, 1.12, 0.26], maoD: [-0.14, 1.12, 0.26] })),
      emPe(s - 13, L * 6.8, -1.8, alguem(rnd, { saia: false })),
    );
    this.junta(a, l);
    yield;
    const gira = [this.viatura(a, s - 25, L * 2.9, ry + 0.35), this.viatura(a, s + 25, L * 6.6, ry)];
    yield;
    const aviso1 = placa({ cor: 'amarela', linhas: [{ t: fala('otapp.acidente', 'Acidente') }, { t: fala('otapp.afrente', 'à frente') }] }, 0.8);
    this.finca(a, aviso1, s - 330, -9.2, Math.PI);
    this.finca(a, aviso('obra', 40), s - 190, -7.9, Math.PI);
    const ela = Math.random() < 0.5;
    const b1 = this.manda(a, new Bandeira(farda({ mulher: ela }), true, voz(ela)), s - 63, -4.95, Math.PI);
    const b2 = this.manda(a, new Bandeira(farda({ mulher: !ela }), true, voz(!ela)), s + 73, 4.95, 0);
    // na boca da batida, o policial que não deixa parar para olhar
    const b3 = this.manda(a, new Bandeira(farda(), false, { vai: 'voz-acid', para: 'voz-acid' }), s - 20, L < 0 ? 5.4 : -5.4, L < 0 ? 0 : Math.PI);
    yield;
    // o guincho: com a pista toda fechada trabalha na faixa livre; quando abre, encosta adiante
    const g = pesado('prancha', 0xc9c3b4, 23);
    a.grp.add(g.root);
    this.aoFim(a, () => g.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose()));
    const f = L < 0 ? 1 : -1;
    const poe = (x: typeof nos | typeof eles, on: boolean) => {
      const l2 = T()?.segura;
      if (!l2) return;
      const i = l2.indexOf(x);
      if (on && i < 0) l2.push(x);
      else if (!on && i >= 0) l2.splice(i, 1);
    };
    // depois de aberta não fecha de novo; o guincho sai da frente em 9 s
    let sai = vez(q, agora()).fechada ? 0 : 1;
    let abriu = sai > 0;
    if (abriu) this.duro(a, s + f * 44, L * 5.6, ry, 2.5, 10.6);
    this.caixa(a, () => [s + f * (13 + 31 * sai), L * (-1.9 + 7.5 * Math.max(0, sai * 1.7 - 0.7))], ry, 2.4, 10.6, 2.6);
    let peso: ReturnType<Solids['add']> | null = null;
    let onde0 = -1;
    /** o guincho segura quem bate nele parado ou saindo; nunca aparece em cima de quem já está ali */
    const pesa = (on: boolean, eu?: Eu) => {
      const S0 = this.solidos();
      if (peso && (!on || Math.abs(sai - onde0) > 0.05)) S0?.drop(peso), (peso = null);
      if (!on || peso || !S0 || !eu) return;
      const [gs, gl] = [s + f * (13 + 31 * sai), L * (-1.9 + 7.5 * Math.max(0, sai * 1.7 - 0.7))];
      if (gs > eu.s - 28 && gs < eu.s + 13 && Math.abs(gl - eu.lat) < 2.9) return;
      const [x, , z, h] = this.at(gs, gl);
      peso = S0.add(x, z, h + ry, 1.25, 5.3, gs);
      onde0 = sai;
    };
    this.aoFim(a, () => pesa(false));
    a.passo = (dt, t, eu) => {
      const v = vez(q, agora());
      if (!v.fechada) abriu = true;
      if (abriu && sai < 1) {
        sai = Math.min(1, sai + dt / 9);
        if (sai === 1) this.duro(a, s + f * 44, L * 5.6, ry, 2.5, 10.6);
      }
      if (sai < 1) pesa(true, eu);
      else pesa(false);
      this.leva(a, g.root, s + f * (13 + 31 * sai), L * (-1.9 + 7.5 * Math.max(0, sai * 1.7 - 0.7)), ry - (sai > 0.4 && sai < 0.95 ? 0.2 * L * f : 0));
      const cars = T()?.cars ?? [];
      const dentro = (w: 1 | -1) => cars.some((c) => !c.hurt && c.way === w && c.s > s - 62 && c.s < s + 73);
      const euDentro = eu.s > s - 64 && eu.s < s + 76;
      const quem = sai < 1 ? 0 : v.fechada ? 1 : v.quem;
      const la = quem < 0 && !euDentro && !dentro(1);
      const ca = quem > 0 && !dentro(-1);
      poe(nos, !ca);
      poe(eles, !la);
      b1(dt, ca ? 'vai' : 'para', eu);
      b2(dt, la ? 'vai' : 'para', eu);
      b3(dt, 'vai', eu);
      gira.forEach((h, i) => h(t + i * 0.13));
      this.luzes(a, g.root, g.luz, t, true, true);
    };
  }
  /** o que a página de fotos usa quando pede um sinistro fora do sorteio */
  prova: Sinistro = { s: 0, tipo: 'tombo', lado: -1, fechada: false, t0: 0 };
  private *feira(a: Ativo, rnd: R): Generator<void, void> {
    const s = a.s;
    const bio = this.look.rota.bio(s);
    const sg = rnd() < 0.6 ? -1 : 1;
    const ry = sg < 0 ? Math.PI / 2 : -Math.PI / 2;
    const n = 4 + Math.floor(rnd() * 3);
    const LONA = [0x8f5a4c, 0x4f6f86, 0x647a56, 0xa88b52, 0xb7ab94, 0x7d5a6d];
    const q = Math.floor(rnd() * 6);
    for (let i = 0; i < n; i++) {
      this.junta(a, [{ s: s + (i - (n - 1) / 2) * 5.2, lat: sg * (11.4 + (rnd() - 0.5) * 0.7), ry: ry + (rnd() - 0.5) * 0.16, f: (b) => barraca(b, 0, 0, LONA[(q + i) % 6], bio, rnd) }]);
      yield;
    }
    const f = (n / 2) * 5.2;
    if (bio === 'caatinga' || bio === 'cocais') this.junta(a, [{ s: s + f + 4.4, lat: sg * 11, ry, f: (b) => redes(b, rnd) }]);
    yield;
    const l: Peca[] = [];
    for (let i = 0; i < 6; i++) l.push({ s: s + (rnd() - 0.5) * f * 2, lat: sg * (8.4 + rnd() * 0.9), ry: ry + Math.PI + (rnd() - 0.5), f: (b) => pessoa(b, alguem(rnd, rnd() < 0.5 ? { maoD: [-0.16, 1.05, 0.38] } : {})) });
    // sacas empilhadas e varal de lâmpada
    l.push({ s: s - f - 2.6, lat: sg * 10.8, ry, f: (b) => { for (let i = 0; i < 7; i++) b.use([0.95, 0, 0.1, 0.1], i % 2 ? 0xa9926c : 0xb8a27c).ball(0.42, (i % 3) * 0.8 - 0.8 + (i > 5 ? 0.8 : i > 2 ? 0.4 : 0), 0.2 + (i > 5 ? 0.72 : i > 2 ? 0.37 : 0), 0, b.lo ? 6 : 10, 1, 0.55, 0.75); } });
    this.junta(a, l);
    yield;
    this.carro(a, 2, s - f - 9, sg * 7.6, sg < 0 ? 0 : Math.PI);
    yield;
    this.carro(a, 4, s + f + 11, sg * 7.8, sg < 0 ? 0 : Math.PI);
  }
  private *romaria(a: Ativo, rnd: R): Generator<void, void> {
    const quem = [alguem(rnd, { chapeu: 'palha', saia: false }), alguem(rnd, { chapeu: 'lenco', saia: true, camisa: 0xcfc9ba }), alguem(rnd, { saia: false, camisa: 0x6f8494 }), alguem(rnd, { chapeu: 'palha', saia: true })];
    const n = 18;
    const anda = yield* this.turma(a, quem, n);
    const es = [0, 1].map((k) => this.peca(a, (b) => estandarte(b, { ...quem[k * 2], maoE: [0.06, 1.1, 0.34], maoD: [-0.06, 1.35, 0.34], passo: 0.1 })));
    yield;
    const l = Array.from({ length: n }, (_, i) => ({ s: -Math.floor(i / 2) * 2.1 - rnd() * 0.9 - 3, lat: 5.5 + (i % 2) * 1.15 + rnd() * 0.4, ry: 0, fase: rnd(), k: 0.94 + rnd() * 0.1 }));
    // carro de apoio atrás, devagar
    const c = this.carro(a, 2, a.s - 28, 6, 0);
    let d = 0;
    a.passo = (dt) => {
      d += dt * 1.15;
      anda(l.map((q) => ({ s: a.s + d + q.s, lat: q.lat + Math.sin(d * 0.3 + q.fase * 9) * 0.12, ry: q.ry, fase: (d / 1.32 / q.k + q.fase) % 1 })));
      es.forEach((o, k) => this.leva(a, o, a.s + d - k * 9, 5.9, 0, Math.abs(Math.sin(d * 4.7 + k)) * 0.03));
      this.leva(a, c, a.s - 28 + d, 6, 0);
    };
  }
  private *mate(a: Ativo, rnd: R): Generator<void, void> {
    const s = a.s;
    const sg = rnd() < 0.5 ? -1 : 1;
    const lat = sg * 11.2;
    // roda de gente em banco e cepo, fogo de chão com espeto e cambona
    const l: { s: number; lat: number; ry?: number; f: (b: Mb) => void }[] = [
      { s, lat, f: (b) => {
        for (let i = 0; i < 6; i++) b.use(S.wood, 0x3a2f28).bar([Math.cos(i) * 0.5, 0.05, Math.sin(i) * 0.5], [Math.cos(i) * -0.1, 0.2, Math.sin(i) * -0.1], 0.06, 6);
        b.light(0xe07a2c, 1.6).ball(0.16, 0, 0.1, 0, 6, 1.4, 0.5, 1.4);
        for (const k of [0, 1, 2]) b.use(S.steel, 0x6c6f70).bar([0.75 * Math.cos(k + 0.4), 0, 0.75 * Math.sin(k + 0.4)], [0.45 * Math.cos(k + 0.4), 1.25, 0.45 * Math.sin(k + 0.4)], 0.015, 5).use([0.7, 0, 0, 0], 0x7a4630).box(0.3, 0.5, 0.09, 0.56 * Math.cos(k + 0.4), 0.75, 0.56 * Math.sin(k + 0.4), 0.04, 0, -k);
      } },
    ];
    for (let i = 0; i < 5; i++) {
      const c = (i / 5) * TAU + 0.5;
      const S0 = Math.cos(c) * 2.1;
      const L0 = Math.sin(c) * 2.1;
      l.push({ s: s + S0, lat: lat + L0, ry: Math.atan2(-L0, -S0), f: (b) => {
        pessoa(b, { ...alguem(rnd, { chapeu: rnd() < 0.7 ? 'palha' : 'bone', corChapeu: 0x4a3f36 }), maoD: i % 2 ? [-0.1, 1.2, 0.3] : [-0.2, 1.0, 0.3], maoE: i === 1 ? [0.12, 1.02, 0.32] : undefined });
        if (i % 2) b.use(S.wood, 0x6a4a2c).ball(0.06, -0.08, 1.22, 0.34, 7).use(S.steel, 0xb9b4a4).bar([-0.08, 1.24, 0.34], [-0.03, 1.42, 0.22], 0.008, 4);
      } });
    }
    l.push({ s: s + 3.4, lat: lat + sg * 1.6, ry: 1, f: (b) => (b.use(S.wood, 0x7a6248).box(1.7, 0.05, 0.7, 0, 0.74, 0, 0.01), b.both(() => b.bar([0.75, 0, -0.3], [0.65, 0.74, 0.3], 0.03, 5)), b.use([0.4, 0, 0, 0], 0x4f6f86).cyl(0.09, 0.34, 'y', 0.4, 0.94, 0, 10, 0.02).use([0.8, 0, 0, 0], 0xcfc6b0).box(0.4, 0.09, 0.26, -0.3, 0.81, 0, 0.03)) });
    this.junta(a, l);
    yield;
    this.carro(a, 2, s - 8, sg * 9.4, sg < 0 ? 0.1 : Math.PI + 0.1);
    this.fumo(a, 'smoke', { rate: 3, size: 0.9, radius: 0.2 }, () => [s, lat, 0.5]);
    this.fumo(a, 'fire', { rate: 9, size: 0.55, radius: 0.25 }, () => [s, lat, 0.12]);
  }
  private *queimada(a: Ativo, rnd: R): Generator<void, void> {
    const sg = rnd() < 0.5 ? -1 : 1;
    const s = a.s + 130;
    const lat = sg * (190 + rnd() * 60);
    // linha de fogo no capim, com três colunas que se juntam no alto
    for (let i = 0; i < 3; i++) {
      this.fumo(a, 'smoke', { rate: 3.4, size: 13, life: 3.6, radius: 8, dir: { x: 0.35, y: 1, z: 0.12 }, dirK: 0.7, speed: 5.5, color: i === 1 ? 0x8c8278 : 0xa39a8e }, () => [s + (i - 1) * 26, lat, 3]);
      this.fumo(a, 'fire', { rate: 12, size: 3.6, radius: 7 }, () => [s + (i - 1) * 26, lat, 0.6]);
      yield;
    }
    this.fumo(a, 'smoke', { rate: 2, size: 26, life: 5, radius: 14, dir: { x: 0.6, y: 0.8, z: 0.15 }, dirK: 0.8, speed: 6, color: 0x9a9188 }, () => [s, lat, 34]);
  }
  private *revoada(a: Ativo, rnd: R): Generator<void, void> {
    const [corpo, asa, k, n, alto] = AVES[this.look.rota.bio(a.s)];
    const g = ave(corpo, asa);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const uT = { value: 0 };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = uT;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
  float f0 = float(gl_InstanceID) * 1.7;
  float bate = sin(uT * 9.0 + f0) * smoothstep(-0.5, 0.4, sin(uT * 0.7 + f0));
  float w0 = abs(position.x);
  transformed.y += (bate * 0.62 + 0.12) * w0 * w0 * 1.1;
  transformed.x *= 1.0 - abs(bate) * 0.16;`);
    };
    const m = new THREE.InstancedMesh(g, mat, n);
    m.frustumCulled = false;
    m.userData.own = true;
    a.grp.add(m);
    yield;
    const roda = this.look.rota.bio(a.s) === 'caatinga' || this.look.rota.bio(a.s) === 'mata';
    const sg = rnd() < 0.5 ? 1 : -1;
    const l = Array.from({ length: n }, (_, i) => ({ d: Math.ceil(i / 2) * 2.6 + rnd() * 1.4, w: (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 2 + rnd() * 1.2, y: rnd() * 2.6, f: rnd() * 6 }));
    const m4 = new THREE.Matrix4();
    const e = new THREE.Euler();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const u = new THREE.Vector3(k, k, k);
    let t0 = 0;
    a.passo = (dt, t, eu) => {
      if (a.s - eu.s < 330) t0 += dt;
      uT.value = t;
      const [x0, y0, z0, h] = this.at(a.s, 0);
      l.forEach((b, i) => {
        if (roda) {
          // urubu em térmica: sobe em roda, quase sem bater asa
          const c = t * 0.24 + b.f;
          const r = 16 + (i % 3) * 7;
          p.set(x0 + Math.cos(h) * sg * 60 + Math.cos(c) * r, y0 + alto + i * 3, z0 - Math.sin(h) * sg * 60 + Math.sin(c) * r);
          e.set(0, -c, 0.3, 'YXZ');
        } else {
          const lat = sg * (95 - t0 * 8.5 + b.d);
          const s = b.w + t0 * 2;
          p.set(x0 + Math.cos(h) * lat + Math.sin(h) * s, y0 + alto + b.y + Math.sin(t * 0.8 + b.f) * 0.7, z0 - Math.sin(h) * lat + Math.cos(h) * s);
          e.set(0, h - sg * (Math.PI / 2 - 0.23), 0, 'YXZ');
        }
        p.x -= a.grp.position.x;
        p.z -= a.grp.position.z;
        m.setMatrixAt(i, m4.compose(p, q.setFromEuler(e), u));
      });
      m.instanceMatrix.needsUpdate = true;
    };
    this.aoFim(a, () => mat.dispose());
  }
  private *garimpo(a: Ativo, rnd: R): Generator<void, void> {
    const q = this.look.acude(a.s)!;
    a.s = q.s;
    const m = this.peca(a, draga);
    yield;
    const sg = Math.sign(q.lat);
    this.junta(a, [
      { s: q.s - q.r * 1.1, lat: q.lat - sg * q.r * 0.7, f: (b) => monte(b, 0, 0, 2.4, 0xa9663c, rnd) }, { s: q.s - q.r * 1.25, lat: q.lat, f: (b) => monte(b, 0, 0, 3.1, 0xb5764a, rnd) },
      { s: q.s + q.r * 1.05, lat: q.lat - sg * q.r * 0.75, ry: 2, f: (b) => pessoa(b, { ...alguem(rnd, { saia: false }), curva: 0.6, maoE: [0.22, 0.75, 0.5], maoD: [-0.22, 0.75, 0.5] }) },
      { s: q.s + q.r * 1.12, lat: q.lat - sg * q.r * 0.5, ry: 2.6, f: (b) => pessoa(b, alguem(rnd, { saia: false })) },
      // barraco de lona azul
      { s: q.s + q.r * 1.5, lat: q.lat - sg * q.r * 0.2, ry: 0.5, f: (b) => {
        b.use(S.wood, 0x6d5640);
        for (const x of [-2, 2]) for (const z of [-1.5, 1.5]) b.cyl(0.05, 2.3, 'y', x, 1.1, z, 6, 0.01);
        b.use([0.9, 0, 0.05, 0.08], 0x4a6b86).surf((u, v) => [(u - 0.5) * 4.6, 2.75 - Math.abs(v - 0.5) * 1.5 - Math.sin(u * 6.28) ** 2 * 0.08, (v - 0.5) * 3.8], 7, 6, { two: 0.015, crease: 50 });
        b.use(S.wood, 0x7a6248).box(3.6, 1, 0.05, 0, 0.5, -1.4, 0);
      } },
    ]);
    const nivel = q.nivel ?? this.at(q.s, q.lat)[1];
    a.passo = (_dt, t) => {
      this.leva(a, m, q.s, q.lat, 0.6);
      m.position.y = nivel + Math.sin(t * 0.9) * 0.05;
      m.rotation.z = Math.sin(t * 0.7) * 0.012;
    };
    this.fumo(a, 'smoke', { rate: 3, size: 0.9, radius: 0.2 }, () => [q.s, q.lat, 3]);
  }
  private *buggy(a: Ativo, rnd: R): Generator<void, void> {
    const sg = rnd() < 0.5 ? -1 : 1;
    const C = [0xa8743a, 0x4f7f86, 0x9a4a3e];
    const l: { m: THREE.Mesh; d: number; lat: number }[] = [];
    for (let i = 0; i < 3; i++) {
      l.push({ m: this.peca(a, buggy(C[i])), d: -i * 13 - rnd() * 4, lat: sg * (20 + i * 3.5) });
      yield;
    }
    let d = -60;
    const onde = (q: (typeof l)[0]) => [a.s + d + q.d, q.lat + Math.sin((d + q.d) * 0.045 + q.lat) * 4] as [number, number];
    a.passo = (dt, _t, eu) => {
      if (a.s - eu.s < 420) d += dt * 9.5;
      for (const q of l) {
        const [s, lat] = onde(q);
        const [, y0] = this.at(s - 1.1, lat);
        const [, y1] = this.at(s + 1.1, lat);
        this.leva(a, q.m, s, lat, Math.cos((d + q.d) * 0.045 + q.lat) * 0.18, 0.02 + Math.abs(Math.sin((d + q.d) * 0.6)) * 0.07);
        q.m.rotation.order = 'YXZ';
        q.m.rotation.x = -Math.atan2(y1 - y0, 2.2);
      }
    };
    for (const q of l) {
      this.caixa(a, () => onde(q), 0, 1.8, 3.4, 1.1);
      this.fumo(a, 'dust', { rate: 7, size: 1.8, life: 1.1, radius: 0.7, color: 0xe0d2b0 }, () => { const [s, lat] = onde(q); return [s - 1.8, lat, 0.25]; });
    }
  }
  private *balsa(a: Ativo, rnd: R): Generator<void, void> {
    const b0 = this.road.bridges.reduce((p, q) => (Math.abs((q.s0 + q.s1) / 2 - a.s) < Math.abs((p.s0 + p.s1) / 2 - a.s) ? q : p));
    const meio = (b0.s0 + b0.s1) / 2;
    a.s = meio;
    const m = this.peca(a, (b) => {
      balsa(b);
      for (let i = 0; i < 6; i++) b.at(-3 + rnd() * 6, 0.77, -9 + rnd() * 18, () => pessoa(b, alguem(rnd)), 0, rnd() * TAU, 0);
    });
    yield;
    const car = [1, 0, 2].map((i, k) => {
      const c = buildTraffic(i).root;
      c.position.set(k === 0 ? -1.6 : 2, 0.77, k * 6 - 6);
      m.add(c);
      return c;
    });
    this.aoFim(a, () => car.forEach((c) => c.traverse((o) => (o as THREE.Mesh).geometry?.dispose())));
    const sg = rnd() < 0.5 ? 1 : -1;
    const y = this.road.yAt(meio) - 6.4;
    let d = 0;
    // atravessa o rio devagar, ao lado da ponte
    const w = Math.max(4, (b0.s1 - b0.s0) / 2 - 24);
    a.passo = (dt, t) => {
      d += dt * 1.1;
      const c = Math.sin(d / w) * w;
      const lat = sg * 46;
      this.leva(a, m, meio + this.road.riverBend(b0, lat) + c, lat, 0);
      m.position.y = y + Math.sin(t * 0.8) * 0.04;
      m.rotation.x = Math.sin(t * 0.6) * 0.006;
    };
  }
  private *parada(a: Ativo, rnd: R): Generator<void, void> {
    const s = a.s;
    const sg = rnd() < 0.6 ? -1 : 1;
    const ry = sg < 0 ? Math.PI / 2 : -Math.PI / 2;
    const cor = [0x7d8f86, 0xb3a37a, 0x8a6f62][Math.floor(rnd() * 3)];
    const l: { s: number; lat: number; ry?: number; f: (b: Mb) => void }[] = [
      { s, lat: sg * 9.6, ry, f: (b) => {
        b.use(S.concrete, 0x9c978b).box(4.6, 0.16, 2.6, 0, 0.02, 0.1, 0.03);
        b.use([0.9, 0, 0.2, 0.35], cor).box(4.2, 2.3, 0.14, 0, 1.2, -1, 0.02).box(0.14, 2.3, 1.5, 2.05, 1.2, -0.3, 0.02).box(0.14, 2.3, 1.5, -2.05, 1.2, -0.3, 0.02);
        b.use(S.concrete, 0xa8a294).box(4.8, 0.14, 2.5, 0, 2.42, 0, 0.03, -0.06);
        b.use(S.concrete, 0x9c978b).box(3.4, 0.09, 0.42, 0, 0.5, -0.65, 0.02).box(0.3, 0.45, 0.36, 1.2, 0.25, -0.65, 0.01).box(0.3, 0.45, 0.36, -1.2, 0.25, -0.65, 0.01);
      } },
    ];
    // escolares e quem espera a condução
    for (let i = 0; i < 5; i++) l.push({ s: s + (rnd() - 0.5) * 5.5, lat: sg * (7.7 + rnd() * 1.2), ry: ry + (rnd() - 0.5) * 1.6, f: (b) => {
      const crianca = i < 3;
      pessoa(b, crianca ? alguem(rnd, { camisa: 0xcfcabc, calca: 0x3a4a62, alt: 0.74 + rnd() * 0.1, chapeu: undefined }) : alguem(rnd));
      if (crianca) b.use([0.85, 0, 0, 0], [0x8f4034, 0x3f5f7a, 0x647a56][i]).box(0.26, 0.34, 0.14, 0, 0.98, -0.16, 0.04);
    } });
    this.junta(a, l);
    yield;
    // bicicleta encostada
    this.junta(a, [{ s: s + 3.4, lat: sg * 9, ry: ry + 1.4, f: (b) => {
      for (const z of [0.52, -0.52]) b.use(S.rubber, 0x222426).tube(Array.from({ length: 13 }, (_, i) => [0, 0.34 + Math.sin((i / 12) * TAU) * 0.33, z + Math.cos((i / 12) * TAU) * 0.33] as [number, number, number]), 0.018, 5, 1);
      b.use(S.paint, 0x8f4034).bar([0, 0.34, -0.52], [0, 0.78, -0.2], 0.016, 5).bar([0, 0.78, -0.2], [0, 0.8, 0.36], 0.016, 5).bar([0, 0.8, 0.36], [0, 0.34, 0.52], 0.016, 5).bar([0, 0.34, -0.05], [0, 0.8, 0.36], 0.016, 5).bar([0, 0.34, -0.05], [0, 0.9, -0.22], 0.016, 5);
      b.use(S.rubber, 0x2a2622).box(0.14, 0.05, 0.25, 0, 0.92, -0.22, 0.02).use(S.steel, 0x9aa0a2).bar([-0.26, 0.98, 0.34], [0.26, 0.98, 0.34], 0.013, 5);
    } }]);
  }
}
const UP = new THREE.Vector3(0, 1, 0);
const _o = new THREE.Object3D();
export interface Bichinho {
  r: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  k: number;
  seed: number;
  tom: number;
  ciclo: number;
  passo: number;
}
/** ave de asa aberta (1,9 m de ponta a ponta), nariz em +z */
function ave(corpo: number, asa: number): THREE.BufferGeometry {
  const P: number[] = [];
  const C: number[] = [];
  const I: number[] = [];
  const a = new THREE.Color(corpo);
  const b = new THREE.Color(asa);
  const v = (x: number, y: number, z: number, k: number) => {
    P.push(x, y, z);
    const c = a.clone().lerp(b, k);
    C.push(c.r, c.g, c.b);
    return P.length / 3 - 1;
  };
  // corpo em fuso de seis lados
  const R0: [number, number][] = [[-0.62, 0.02], [-0.3, 0.07], [0, 0.1], [0.24, 0.08], [0.42, 0.055], [0.62, 0.008]];
  R0.forEach(([z, r], i) => {
    for (let k = 0; k < 6; k++) v(Math.cos((k / 6) * TAU) * r, Math.sin((k / 6) * TAU) * r * 0.85, z, i === 0 ? 0.6 : 0);
    if (i) for (let k = 0; k < 6; k++) {
      const p = (i - 1) * 6 + k;
      const q = (i - 1) * 6 + ((k + 1) % 6);
      I.push(p, q, p + 6, q, q + 6, p + 6);
    }
  });
  // asas com quina e pontas afinadas
  for (const s of [1, -1]) {
    const l = [[0.06, 0.2, -0.14, 0], [0.34, 0.27, -0.17, 0.25], [0.62, 0.2, -0.14, 0.6], [0.95, -0.02, -0.12, 1]].map(([x, z1, z0, k]) => [v(x * s, 0.04, z1, k), v(x * s, 0.03, z0, Math.min(1, k + 0.3))]);
    for (let i = 1; i < l.length; i++) I.push(l[i - 1][0], l[i - 1][1], l[i][0], l[i - 1][1], l[i][1], l[i][0]);
  }
  // cauda em leque
  const t = [v(0, 0.02, -0.5, 0.3), v(0.14, 0.01, -0.86, 0.9), v(0, 0.01, -0.92, 0.9), v(-0.14, 0.01, -0.86, 0.9)];
  I.push(t[0], t[1], t[2], t[0], t[2], t[3]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
