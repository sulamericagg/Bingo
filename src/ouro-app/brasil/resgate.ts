/* ============================================================
 *  RESGATE — a operação que põe em pé um caminhão tombado e devolve a pista, como linha do tempo: `em(t)` desenha qualquer
 *  instante, então quem chega no meio vê o meio. Guinchos chegam e baixam as sapatas, três homens levam os cabos, o conjunto
 *  resiste, passa do equilíbrio e cai sobre os pneus, soltam, varrem, rebocam, correm recolhendo os cones e a pista abre.
 *  Referencial do lugar em resgate-caminho.ts. O som é de quem ouvir `aoSom`: aqui só saem nome, força e lugar.
 * ============================================================ */
import * as THREE from 'three';
import type { Emitter, GpuParticles } from '../../3d/gfx/particles';
import { buildPickup, PICK } from '../../games/garimpo/models/pickup';
import { wheelMesh } from '../../3d/model/parts';
import { Lamps } from '../../3d/road/lamps';
import { Sombra } from '../../3d/road/sombra';
import type { Estrada } from './estrada';
import { Helicoptero } from './helicoptero';
import { Caminho, curva, lerp, type Ponto, sat, ss } from './resgate-caminho';
import { chama, EQUIPE, type Faz, type Homem, QUEM } from './resgate-gente';
import { Cabo, cone, Correntes, estica, gancho, GuinchoPesado, lote, malha, vara, vassoura, type Volume, volumes } from './resgate-pecas';
import { viatura, type Socorro } from './socorro';
import { tombado, type Tombado } from './tombado';

/** onde a lateral do caminhão pequeno encosta no chão (x dele) */
const CHAO = -1.075;

/* ------------------------------ som ------------------------------ */
export type SomResgate = 'corrente' | 'caboTensiona' | 'lataRaspa' | 'pneuBate' | 'caco' | 'coneArrasta' | 'sapata' | 'sirene';
export interface EventoSom {
  nome: SomResgate;
  /** 0..1 */
  forca: number;
  /** lugar no mundo */
  em: THREE.Vector3;
  /** som que dura (s, em tempo de jogo); sem isto, batida só */
  dura?: number;
}
export const ouvem = new Set<(e: EventoSom) => void>();
/** o som se liga aqui; devolve como desligar */
export function aoSom(f: (e: EventoSom) => void): () => void {
  ouvem.add(f);
  return () => void ouvem.delete(f);
}

/* ------------------------------ tempos (s) ------------------------------ */
/** pista livre, e fim de tudo em cena */
export const LIVRE = 88;
export const FIM = 104;
const T = { tenso: 29, puxa: 30.5, bate: 45.4, solta: 50.6, sai: 54.2, engata: 61.4, reboca: 64.2 };
/** origem do tombado (primeiro eixo de trás), linha dos pneus do lado caído, altura do baú, eixo que fica no chão no reboque */
const U0 = -0.2;
const PIVO = 2.2;
const ALTO = 3.22;
const EIXO_T = -1.15;
const EIXO_F = 3.28;
const PI = Math.PI;
export const G = PI / 180;
export const angulo = curva([[T.puxa, 90], [32, 88.6], [32.5, 84.4], [34.6, 82.4], [38, 67], [41, 49], [43, 39.8], [43.9, 37], [44.5, 30], [45, 17], [T.bate, 0]]);
const desliza = curva([[T.puxa, 0], [32.5, 0.08], [38, 0.14], [44, 0.18], [T.bate, 0.2]]);
export const CONES: [number, number][] = [...[0, 1, 2, 3, 4, 5].map((i) => [-52 + 3.6 * i, 5 - 0.9 * i] as [number, number]), ...[0, 1, 2, 3, 4, 5].map((i) => [34 + 3.6 * i, -0.5 - 0.9 * i] as [number, number])];
const tCone = (i: number): number => (i < 6 ? 66.4 + i * 1.02 : 78.2 + (i - 6) * 1.02);
/** carregadores: um volume cada um, de cada vez */
const VOLTA = 2.2;
const tVol = (i: number): number => 53 + Math.floor(i / 2) * VOLTA + (i % 2) * 0.5;
const pilhaDe = (i: number): [number, number] => [-6.2 - (i % 2) * 2.6 - (Math.floor(i / 2) % 3) * 0.8, 7.0];

export type Passo = [t: number, u: number, w: number, faz: Faz, rumo?: number];
/** quem anda: pontos com hora marcada; entre um e outro, em linha reta no passo que der */
export class Roteiro {
  private d: number[] = [0];
  constructor(readonly l: Passo[]) {
    for (let i = 1; i < l.length; i++) this.d.push(this.d[i - 1] + Math.hypot(l[i][1] - l[i - 1][1], l[i][2] - l[i - 1][2]));
  }
  private seg(t: number): number {
    let i = 0;
    while (i < this.l.length - 2 && t >= this.l[i + 1][0]) i++;
    return i;
  }
  private rumo(i: number): number {
    for (let k = i; k >= 0; k--) {
      const [a, b] = [this.l[k], this.l[k + 1]];
      if (k === i && a[4] !== undefined) return a[4];
      if (b && Math.hypot(b[1] - a[1], b[2] - a[2]) > 0.05) return Math.atan2(b[2] - a[2], b[1] - a[1]);
      if (a[4] !== undefined) return a[4];
    }
    return 0;
  }
  em(t: number): { u: number; w: number; r: number; d: number; v: number; faz: Faz; dentro: boolean } {
    const i = this.seg(t);
    const [a, b] = [this.l[i], this.l[i + 1]];
    const k = sat((t - a[0]) / (b[0] - a[0]));
    const L = this.d[i + 1] - this.d[i];
    // vira em um terço de segundo, sem girar no lugar de estalo
    const r1 = this.rumo(i);
    const r0 = i ? this.rumo(i - 1) : r1;
    const q = ss(a[0] - 0.02, a[0] + 0.34, t);
    const dr = Math.atan2(Math.sin(r1 - r0), Math.cos(r1 - r0));
    return { u: lerp(a[1], b[1], k), w: lerp(a[2], b[2], k), r: r0 + dr * q, d: this.d[i] + L * k, v: L > 0.05 && t > a[0] && t < b[0] ? L / (b[0] - a[0]) : 0, faz: a[3], dentro: t >= this.l[0][0] && t < this.l[this.l.length - 1][0] };
  }
}
const N = PI / 2;
const LADO = -0.8;
/** quem leva cada volume da pista para o acostamento, a partir de onde está */
function leva1(vs: Volume[], par: number, fim: Passo[]): Passo[] {
  const l: Passo[] = [];
  vs.forEach((v, i) => {
    if (i % 2 !== par) return;
    const t = tVol(i);
    const [u, w] = lugarVol(v);
    const p = pilhaDe(i);
    l.push([t, u, w - 0.55, 'abaixa', N], [t + 0.35, u, w - 0.55, 'carrega'], [t + 1.2, p[0], p[1] - 0.6, 'abaixa', N], [t + 1.5, p[0], p[1] - 0.6, 'parado']);
  });
  const t = l.length ? l[l.length - 1][0] : 53;
  return [...l, ...fim.map(([q, ...r]): Passo => [t + q, ...r])];
}
const lugarVol = (v: Volume): [number, number] => [U0 + v.z, PIVO + CHAO - v.x];
export const roteiros = (vs: Volume[]): Roteiro[] => [
  // 0: guincheiro do cabo da frente, depois varre
  new Roteiro([[21.4, 13, -5.8, 'parado'], [22.4, 11, -5.8, 'parado'], [24.0, 5.45, -0.85, 'prende', 0], [24.5, 5.45, -0.85, 'cabo'], [26, 3.8, 2.05, 'prende', N], [27.6, 3.8, 2.05, 'parado'], [30.6, -6.6, -4.4, 'cintura', 0.75], [47, -6.6, -4.4, 'parado'], [49.3, 3.75, LADO, 'prende', N], [T.solta, 3.75, LADO, 'parado'], [51.6, 6.0, 0.2, 'parado'], [53.2, 5.9, 5.3, 'parado'], [55.6, -3.4, 3.3, 'varre', 0.15], [61.4, 4.4, 4.3, 'parado'], [63.6, 12.4, 2.75, 'parado'], [63.7, 12.4, 2.75, 'parado']]),
  // 1: guincheiro do segundo guincho, o cabo que segura pelo teto; depois recolhe a carga
  new Roteiro([[17.4, -20.6, 6.4, 'parado'], [20.2, -11.45, 5.0, 'prende', PI], [20.7, -11.45, 5.0, 'cabo'], [21.4, -9.4, 6.9, 'cabo'], [23.4, -2, 6.9, 'cabo'], [23.8, -1.2, 6.1, 'prende', -N], [25.2, -1.2, 6.1, 'parado'], [27.6, -10.2, 7.0, 'parado'], [30, -10.2, -1.2, 'cintura', 0.1], [47, -10.2, -1.2, 'parado'], [49.4, -1.2, -1.0, 'alto', N], [50.9, -1.2, -1.0, 'parado'], ...leva1(vs, 0, [[2.6, -19.6, 6.6, 'parado'], [2.7, -19.6, 6.6, 'parado']])]),
  // 2: ajudante do segundo cabo, depois recolhe a carga
  new Roteiro([[21.8, 13.6, -5.9, 'parado'], [22.9, 11, -5.9, 'parado'], [24.6, 5.45, -1.5, 'prende', 0], [25.1, 5.45, -1.5, 'cabo'], [27.4, -3.8, 2.05, 'prende', N], [28.8, -3.8, 2.05, 'parado'], [30.8, -8.4, -4.2, 'cintura', 0.7], [47.4, -8.4, -4.2, 'parado'], [49.5, -3.8, LADO, 'prende', N], [51.2, -3.8, LADO, 'parado'], ...leva1(vs, 1, [[2.4, -4.6, 6.6, 'cintura', -N], [8, -4.6, 6.6, 'chama', -N], [FIM, -4.6, 6.6, 'chama', -N]])]),
  // 3: o dos cones
  new Roteiro([[-60, -55.4, 5.6, 'cintura', 0.1], [64.8, -55.4, 5.6, 'parado'], ...CONES.slice(0, 6).flatMap(([u, w], i): Passo[] => [[tCone(i) - 0.16, u - 0.62, w - 0.33, 'cata'], [tCone(i) + 0.12, u + 0.36, w - 0.62, 'carrega'], [tCone(i) + 0.56, u + 1.9, w - 1.0, 'parado']]),
    [72.5, -33.6, -1.2, 'carona'], [77.4, 31, 1.4, 'parado'], ...CONES.slice(6).flatMap(([u, w], i): Passo[] => [[tCone(i + 6) - 0.16, u - 0.62, w + 0.33, 'cata'], [tCone(i + 6) + 0.12, u + 0.36, w + 0.4, 'carrega'], [tCone(i + 6) + 0.56, u + 1.9, w + 0.45, 'parado']]),
    [85, 55, -3.9, 'parado'], [85.1, 55, -3.9, 'parado']]),
  // 4 e 5: as pontas da pista
  new Roteiro([[-60, -67.5, 1.1, 'pare', PI], [84.2, -67.5, 1.1, 'parado'], [85.6, -64.6, 1.5, 'parado'], [85.7, -64.6, 1.5, 'parado']]),
  new Roteiro([[-60, 67.5, -1.3, 'pare', 0], [84.4, 67.5, -1.3, 'parado'], [85.9, 63, -3.3, 'parado'], [86, 63, -3.3, 'parado']]),
];
const SONS: { t: number; nome: SomResgate; forca: number; u: number; w: number; dura?: number }[] = [
  { t: 0.2, nome: 'sirene', forca: 0.5, u: 60, w: 1.9, dura: 14 }, { t: 17.8, nome: 'sapata', forca: 0.7, u: -14, w: 4.2, dura: 1.6 }, { t: 22, nome: 'sapata', forca: 0.7, u: 9, w: -3.5, dura: 1.6 },
  { t: 20.6, nome: 'corrente', forca: 0.5, u: -8.6, w: 6 }, { t: 23.8, nome: 'corrente', forca: 0.5, u: 4, w: -3 }, { t: 24, nome: 'corrente', forca: 0.7, u: -5, w: 6 }, { t: 26.4, nome: 'corrente', forca: 0.8, u: 1.5, w: 2.2 }, { t: 27.8, nome: 'corrente', forca: 0.8, u: -3, w: 2.2 },
  { t: T.tenso, nome: 'caboTensiona', forca: 0.6, u: 4, w: -1, dura: 3 }, { t: 32.1, nome: 'caboTensiona', forca: 1, u: 4, w: -1, dura: 2.4 }, { t: 32.2, nome: 'lataRaspa', forca: 0.9, u: 0, w: 5, dura: 1.2 }, { t: 34.8, nome: 'lataRaspa', forca: 0.6, u: 0, w: 4, dura: 5 }, { t: 43, nome: 'caboTensiona', forca: 0.9, u: -8, w: 4.6, dura: 1.6 },
  { t: T.bate, nome: 'pneuBate', forca: 1, u: 0, w: 0 }, { t: T.bate + 0.04, nome: 'caco', forca: 1, u: 1, w: 3 }, { t: T.bate + 0.55, nome: 'caco', forca: 0.5, u: -2, w: 3 }, { t: T.bate + 1.05, nome: 'pneuBate', forca: 0.4, u: 0, w: 0 },
  { t: 49.8, nome: 'corrente', forca: 0.6, u: 1.5, w: -1 }, { t: T.solta, nome: 'corrente', forca: 0.6, u: -3, w: -1 }, { t: 52.4, nome: 'sapata', forca: 0.6, u: 9, w: -3.5, dura: 1.5 }, { t: 53.4, nome: 'sapata', forca: 0.6, u: -14, w: 4.2, dura: 1.5 },
  ...[54.4, 55.6, 57, 58.4, 59.8, 61].map((t, i) => ({ t, nome: 'caco' as const, forca: 0.25, u: -4 + i * 1.7, w: 3.6 })), { t: 62, nome: 'corrente', forca: 0.7, u: 5, w: 0.8 },
  ...CONES.map(([u, w], i) => ({ t: tCone(i), nome: 'coneArrasta' as const, forca: 0.5, u, w })), { t: 86, nome: 'sirene', forca: 0.25, u: -60, w: 2, dura: 1 },
];

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _x = new THREE.Vector3();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const O = [0, 0, 0, 0, 0];
const PR = { s: 0, lat: 0 };
export const acaso = (i: number, k: number): number => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

interface Caco { u: number; w: number; k: number; t: number; h: number; r: number }
export interface Opcoes { fx: GpuParticles | null; semHeli?: boolean }
/** o que segura quem bate: de quando a quando, lugar, rumo e meia medida */
export type Duro = [de: number, ate: number, u: number, w: number, r: number, hw: number, hl: number];
const DUROS: Duro[] = [
  [-1e9, 45, 0, 3.9, 0, 1.75, 4.3], [45, 64, 0, 0.95, 0, 1.1, 4.3], [-1e9, 86, -64, 3.3, 0.22, 0.95, 2.35], [-1e9, 86, 62.5, -4.6, 0.16, 0.95, 2.35], [21.2, 54, 12, -3.6, -0.12, 1.25, 4.6], [17, 74, -17.3, 4.3, 0, 1.25, 4.6], [-1e9, 65, -57, 3.7, 0, 0.95, 2.5],
];
export class Resgate {
  /** pista livre e fim de tudo, em segundos da operação; a que distância ela dispara */
  livre = LIVRE;
  /** o helicóptero da reportagem vai embora pouco antes de a pista abrir */
  get partida(): number {
    return this.livre - 22;
  }
  fim = FIM;
  dispara = 1000;
  duros: Duro[] = DUROS;
  readonly raiz = new THREE.Group();
  readonly heli: Helicoptero | null;
  readonly gente: (Homem | null)[] = QUEM.map(() => null);
  protected vit = new THREE.Group();
  protected lev = new THREE.Group();
  /** o que está tombado: uma peça hoje, cavalo e carreta quando vier (cada uma com a sua pose) */
  pecas: Tombado[] = [];
  protected massa: THREE.Object3D[][] = [];
  protected rodas: THREE.Object3D[][] = [];
  protected chaoVit = new THREE.Group();
  protected vol: Volume[] = [];
  protected rot: Roteiro[] = [];
  /** altura em que cada volume pousa na pilha */
  protected alt: number[] = [];
  g1!: GuinchoPesado;
  g2!: GuinchoPesado;
  protected via: { v: Socorro; gir: THREE.Object3D[] }[] = [];
  protected vara!: THREE.Mesh;
  protected pic = new THREE.Group();
  protected picR: THREE.Object3D[] = [];
  protected cabos!: Cabo[];
  protected cor!: Correntes;
  protected ganchos: THREE.Mesh[] = [];
  protected vass!: THREE.Mesh;
  protected cones!: THREE.InstancedMesh;
  protected cacos!: THREE.InstancedMesh;
  protected lc: Caco[] = [];
  protected mancha!: THREE.Mesh;
  protected lamps: Lamps;
  protected sombra: Sombra;
  protected fumo: Emitter[] = [];
  protected ant = NaN;
  protected morto = false;
  /** resolve quando as pessoas chegaram (elas carregam em paralelo) */
  pronto: Promise<unknown> = Promise.resolve();
  protected f: 1 | -1;
  protected c1 = new Caminho([-230, -1.9, 0], [
    { t0: 3, t1: 10.2, ate: [-62, -1.9, 0], v0: 24, v1: 22 }, { t0: 10.2, t1: 13.4, ate: [-18, -2.9, 0], v0: 22, v1: 9 }, { t0: 13.4, t1: 18, ate: [20.5, -4.75, -0.12], v0: 9 }, { t0: 18.6, t1: 21.2, ate: [9.4, -3.42, -0.12], re: true },
    { t0: T.sai, t1: 57.2, ate: [30, 0.93, 0] }, { t0: 57.6, t1: T.engata, ate: [8.02, 0.93, 0], re: true }, { t0: T.reboca, t1: 75.6, ate: [100, 1.9, 0], v1: 16 }, { t0: 75.6, t1: 86, ate: [300, 1.9, 0], v0: 16, v1: 22 },
  ]);
  protected c2 = new Caminho([230, 1.9, PI], [
    { t0: 0, t1: 6, ate: [60, 1.9, PI], v0: 29, v1: 27 }, { t0: 6, t1: 8.8, ate: [14, -2.8, PI], v0: 27, v1: 13 }, { t0: 8.8, t1: 10.4, ate: [-6, -2.8, PI], v0: 13, v1: 11 }, { t0: 10.4, t1: 13.6, ate: [-28, 4.2, PI], v0: 11 }, { t0: 14.2, t1: 17, ate: [-15.9, 4.3, PI], re: true },
    { t0: 74.4, t1: 78, ate: [-34, -1.95, PI], v1: 11 }, { t0: 78, t1: 80.8, ate: [-65, -1.9, PI], v0: 11, v1: 12 }, { t0: 80.8, t1: 94, ate: [-300, -1.9, PI], v0: 12, v1: 22 },
  ]);
  protected cp = new Caminho([-57, 3.7, 0], [
    { t0: 65, t1: 66.6, ate: [-50, 2.8, -0.22], v1: 3.6 }, { t0: 66.6, t1: 72, ate: [-31.4, -1.75, -0.1], v0: 3.6 }, { t0: 72.9, t1: 77.4, ate: [33, 2.6, -0.1], v1: 3.6 }, { t0: 77.4, t1: 84, ate: [55, -2.35, -0.12], v0: 3.6 }, { t0: 85.2, t1: 89, ate: [80, 1.9, 0], v1: 11 }, { t0: 89, t1: 100, ate: [290, 1.9, 0], v0: 11, v1: 26 },
  ]);
  protected v1 = new Caminho([-64, 3.3, 0.22], [{ t0: 86, t1: 89.4, ate: [-42, 1.9, 0], v1: 11 }, { t0: 89.4, t1: 104, ate: [290, 1.9, 0], v0: 11, v1: 28 }]);
  protected v2 = new Caminho([62.5, -4.6, PI + 0.16], [{ t0: 86.3, t1: 89.7, ate: [40, -1.9, PI], v1: 11 }, { t0: 89.7, t1: 104, ate: [-290, -1.9, PI], v0: 11, v1: 28 }]);

  constructor(protected cena: THREE.Object3D, protected road: Estrada, readonly s0: number, protected lado: 1 | -1, protected o: Opcoes) {
    this.f = lado < 0 ? 1 : -1;
    this.lamps = new Lamps(cena, 60);
    this.sombra = new Sombra(cena, 60);
    this.heli = o.semHeli ? null : new Helicoptero();
    cena.add(this.raiz);
    if (this.heli) this.raiz.add(this.heli.root);
  }
  /** monta em fatias: uma peça grande por quadro */
  *monta(): Generator<void, void> {
    const { raiz } = this;
    let h = 11;
    const t = tombado(0x7d3b2e, () => (h = (h * 16807) % 2147483647) / 2147483647, 5);
    this.pecas = [t];
    t.raiz.position.z = -EIXO_T;
    this.lev.position.z = EIXO_T;
    this.lev.add(t.raiz);
    this.vit.add(this.lev);
    raiz.add(this.vit, this.chaoVit);
    // roda gira e fica no chão; lataria balança em cima da mola; o que se soltou não anda com ele
    for (const q of this.pecas) {
      const r = q.corpo.children.filter((c) => (c as THREE.Group).isGroup && c.children.length === 1 && Math.abs(c.position.x) > 0.5);
      this.rodas.push(r);
      const l = q.corpo.children.filter((c) => !r.includes(c));
      for (const m of l) (m.userData.rz = m.rotation.z), (m.userData.y = m.position.y);
      this.massa.push(l);
    }
    this.vol = volumes(t.solto).sort((a, b) => b.z - a.z);
    this.chaoVit.add(t.solto);
    for (const v of this.vol) (v.m.visible = false), raiz.add(v.m);
    this.rot = roteiros(this.vol);
    const monte = new Map<string, number>();
    this.alt = this.vol.map((v, i) => { const k = pilhaDe(i).join(); const y = monte.get(k) ?? 0; monte.set(k, y + v.h * 0.96); return y; });
    yield;
    this.g1 = new GuinchoPesado('avancado', 0x8a2f26, 0xd6d2c6);
    raiz.add(this.g1.root);
    yield;
    this.g2 = new GuinchoPesado('bicudo', 0x2f4a63, 0xd6d2c6);
    raiz.add(this.g2.root);
    yield;
    for (let i = 0; i < 2; i++) { const v = viatura(61 + i); this.via.push({ v, gir: v.car.root.children.slice(-2) }); raiz.add(v.car.root); }
    yield;
    const p = buildPickup();
    p.heap.visible = false;
    p.body.position.y = 0.89;
    this.pic.add(p.body);
    for (const s of [1, -1]) for (const z of [1.52, -1.45]) {
      const m = wheelMesh(0.44, PICK.look.w, PICK.look.rim, PICK.look.style, 22);
      m.position.set(s * 0.86, 0.44, z);
      if (s < 0) m.rotation.y = PI;
      const g = new THREE.Group();
      g.add(m);
      this.pic.add(g);
      this.picR.push(m);
    }
    raiz.add(this.pic);
    yield;
    this.cabos = [0, 1, 2, 3, 4].map(() => new Cabo(raiz));
    this.cor = new Correntes(raiz);
    this.ganchos = [0, 1, 2].map(() => { const m = malha(gancho); raiz.add(m); return m; });
    this.vass = malha(vassoura);
    this.vara = malha(vara);
    raiz.add(this.vass, this.vara);
    this.cones = lote(raiz, cone, CONES.length);
    // cacos: vidro, plástico de farol e tinta
    const n = 130;
    this.cacos = lote(raiz, (b) => b.use([0.25, 0.1, 0, 0], 0xffffff).box(1, 0.16, 0.7, 0, 0.08, 0, 0.02), n, true);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const novo = i > 62;
      this.lc.push({ u: lerp(-4.4, 5.8, acaso(i, 1)), w: novo ? lerp(2.3, 5.2, acaso(i, 2) ** 1.4) : lerp(1.4, 6.2, acaso(i, 2)), k: 0.03 + 0.075 * acaso(i, 3) ** 2.4, t: novo ? T.bate + acaso(i, 4) * 0.12 : -99, h: 0.6 + acaso(i, 5) * 1.7, r: acaso(i, 6) * 6.28 });
      this.cacos.setColorAt(i, c.set([0xa9b7b8, 0xc3cdcc, 0x8f8a7c, 0xa8502c, 0x25282b, 0xd2d4d0][Math.floor(acaso(i, 7) * 6)]));
    }
    this.cacos.instanceColor!.needsUpdate = true;
    this.mancha = this.pisado();
    raiz.add(this.mancha);
    if (this.o.fx) {
      this.fumo = [this.o.fx.emitter('smoke', { rate: 0, size: 0.8, life: 1.3, radius: 0.1, color: 0x55524e }), this.o.fx.emitter('smoke', { rate: 0, size: 0.8, life: 1.3, radius: 0.1, color: 0x55524e }), this.o.fx.emitter('steam', { rate: 0, size: 1.5, life: 1.8, radius: 0.3 })];
    }
    yield;
    this.pronto = this.vem(EQUIPE);
  }
  protected vem(n: number): Promise<unknown> {
    return Promise.all(QUEM.slice(0, n).map((_, i) => chama(i).then((h) => {
      if (this.morto) return h.p.dispose();
      this.gente[i] = h;
      this.raiz.add(h.raiz);
      h.raiz.visible = false;
    })));
  }
  /** risco de pneu, raspão e óleo no asfalto */
  protected pisado(): THREE.Mesh {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 256;
    const x = c.getContext('2d')!;
    const suave = (px: number, py: number, rx: number, ry: number, a: number) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(14,13,12,${a})`); g.addColorStop(0.7, `rgba(14,13,12,${a * 0.8})`); g.addColorStop(1, 'rgba(14,13,12,0)'); x.save(); x.translate(px, py); x.scale(rx, ry); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore(); };
    for (let i = 0; i < 16; i++) suave(740 + acaso(i, 11) * 170, 128 + (acaso(i, 12) - 0.5) * 90, 16 + acaso(i, 13) * 44, 9 + acaso(i, 14) * 22, 0.42);
    x.lineCap = 'round';
    for (let i = 0; i < 4; i++) { const y = i > 1 ? 60 : 0; x.strokeStyle = 'rgba(16,15,14,.34)'; x.lineWidth = 9; x.beginPath(); x.moveTo(0, 40 + i * 14 + y); x.quadraticCurveTo(360, 60 + i * 14 + y, 640, 92 + i * 12 + y * 0.7); x.stroke(); }
    for (let i = 0; i < 46; i++) { const y = 70 + acaso(i, 15) * 150; const a = 440 + acaso(i, 16) * 200; x.strokeStyle = `rgba(178,172,160,${0.12 + acaso(i, 17) * 0.28})`; x.lineWidth = 0.8 + acaso(i, 18) * 1.6; x.beginPath(); x.moveTo(a, y); x.lineTo(a + 90 + acaso(i, 19) * 260, y + (acaso(i, 20) - 0.4) * 16); x.stroke(); }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(26, 6.5).rotateX(-PI / 2).rotateY(-PI / 2), new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    m.renderOrder = 1;
    m.receiveShadow = true;
    return m;
  }

  /* ------------------------------ lugar ------------------------------ */
  protected y(s: number, lat: number, y0: number): number {
    return Math.abs(lat) < 5.7 ? y0 : this.road.terrain(s, lat, y0);
  }
  /** ponto do chão mais `h` */
  ponto(u: number, w: number, h: number, out: THREE.Vector3): THREE.Vector3 {
    const s = this.s0 + this.f * u;
    const lat = this.lado * w;
    this.road.sample(s, O);
    return out.set(O[0] + Math.cos(O[3]) * lat, this.y(s, lat, O[1]) + h, O[2] - Math.sin(O[3]) * lat);
  }
  /** onde está agora o que segura andando (lugar NaN na lista) */
  andando(_t: number, _i: number): [number, number, number] | null {
    return null;
  }
  /** rumo do lugar → giro no mundo */
  giro(u: number, r: number): number {
    this.road.sample(this.s0 + this.f * u, O);
    return O[3] + (this.f > 0 ? 0 : PI) - r;
  }
  chao = (x: number, z: number): number => {
    this.road.project(x, z, this.s0, PR);
    this.road.sample(PR.s, O);
    return this.y(PR.s, PR.lat, O[1]);
  };
  /** põe um veículo com as rodas no chão: inclina com a rampa e com o barranco */
  protected poe(o: THREE.Object3D, u: number, w: number, r: number, base = 0): void {
    const c = Math.cos(r);
    const s = Math.sin(r);
    this.ponto(u, w, 0, o.position);
    if (base) {
      const y = [this.ponto(u + c * base, w + s * base, 0, _v).y, this.ponto(u - c, w - s, 0, _v).y, this.ponto(u + s, w - c, 0, _v).y, this.ponto(u - s, w + c, 0, _v).y];
      o.rotation.set(-Math.atan2(y[0] - y[1], base + 1), this.giro(u, r), Math.atan2(y[2] - y[3], 2), 'YXZ');
    } else o.rotation.set(0, this.giro(u, r), 0, 'YXZ');
  }
  protected leva(o: THREE.Object3D, p: Ponto, base: number): void {
    o.visible = Math.abs(p.u) < 288;
    if (o.visible) this.poe(o, p.u, p.w, p.r, base);
  }

  /* ------------------------------ o instante ------------------------------ */
  /** `t` = tempo da operação; `rel` = relógio do que não para (rotor, giroflex) */
  em(t: number, cam: THREE.Vector3, rel = t): void {
    if (!this.lc.length) return;
    const { g1, g2 } = this;
    this.lamps.begin();
    this.sombra.begin();
    // ---- guinchos ----
    const p1 = this.c1.em(t);
    const p2 = this.c2.em(t);
    this.leva(g1.root, p1, 5);
    this.leva(g2.root, p2, 5);
    if (t < 3) g1.root.visible = false;
    g1.roda(p1.d, p1.c);
    g2.roda(p2.d, p2.c);
    const carga = ss(T.tenso, 32.2, t) * (1 - ss(T.bate - 1.6, T.bate, t));
    const freia = ss(41, 43.4, t) * (1 - ss(T.bate - 0.1, T.bate + 0.8, t));
    const treme = (k: number) => k * (Math.sin(t * 43) + Math.sin(t * 71 + 1)) * 0.0016;
    g1.poe(0.06 + 0.5 * ss(20.8, 23, t) * (1 - ss(52, 54, t)) + 0.44 * ss(T.engata - 1.4, T.engata + 0.2, t) - 0.018 * carga + treme(carga), 0.42 * ss(21.6, 23.4, t) * (1 - ss(51.6, 53.2, t)), ss(21, 22.8, t) * (1 - ss(52.4, 54, t)), 1 + 0.45 * Math.max(ss(20.8, 23, t) * (1 - ss(51.4, 53.6, t)), 0));
    g2.poe(0.06 + 0.5 * ss(16.8, 19, t) * (1 - ss(53, 55, t)) - 0.014 * freia + treme(freia), -0.12 * ss(17, 19, t) * (1 - ss(52, 54, t)), ss(17, 18.8, t) * (1 - ss(53.6, 55.2, t)), 1 + 0.45 * ss(16.8, 19, t) * (1 - ss(52.6, 54.6, t)));
    g1.kit.chassis.rotation.z = g1.kit.cab.rotation.z = 0.02 * carga;
    this.ambar(g1, rel, p1, cam);
    this.ambar(g2, rel + 0.31, p2, cam);

    // ---- o tombado ----
    const th = t < T.puxa ? 90 : angulo(t);
    const tau = t - T.bate;
    const vivo = tau > 0 && tau < 7;
    const pula = vivo ? 2.4 * Math.exp(-tau * 2.6) * Math.abs(Math.sin(tau * 6.2)) : 0;
    const a = Math.min(90, th + pula) * G - (th > 80 && t > T.puxa ? Math.abs(treme(carga)) : 0);
    // a suspensão afunda e balança duas vezes
    const phi = vivo ? -0.1 * Math.exp(-tau * 0.85) * Math.sin(tau * 5.4) : 0;
    const afunda = vivo ? -0.1 * Math.exp(-tau * 1.5) * Math.abs(Math.sin(tau * 5.4 + 0.5)) : 0;
    const sobe = ss(T.engata + 0.2, T.engata + 2, t);
    this.lev.rotation.x = -Math.asin((0.36 * sobe) / (EIXO_F - EIXO_T));
    const D0 = 3.74 - g1.garfo;
    const iR = t < 75.6 ? 6 : 7;
    const dif = this.c1.noTrecho(6, 0).u - D0 - U0;
    const vp: Ponto = t < T.reboca ? { u: U0, w: PIVO + CHAO - (t < T.puxa ? 0 : desliza(t)), r: 0, d: 0, c: 0 } : this.c1.noTrecho(iR, this.c1.desde(iR, t) - D0);
    if (t >= T.reboca) vp.u -= dif * (1 - ss(T.reboca, T.reboca + 2, t));
    this.leva(this.vit, vp, 3);
    const rod = t < T.reboca ? 0 : this.c1.desde(6, t);
    this.pecas.forEach((q, i) => {
      q.pose(a);
      for (const m of this.massa[i]) (m.rotation.z = m.userData.rz + phi), (m.position.y = m.userData.y + afunda);
      // a pilha de dentro escorrega da lateral para o piso
      const k = ss(52 * G, 14 * G, PI / 2 - a < 0 ? PI / 2 : 66 * G - a);
      q.dentro.rotation.z = phi + k * N;
      q.dentro.position.set(1.95 * k, 1.98 * k + afunda, 0);
      for (const r of this.rodas[i]) r.children[0].rotation.x = r.position.z > 3 ? (r.position.x > 0 ? 0.3 : 0) : rod / 0.42 + (r.position.x > 0 && r.position.z === 0 && t < 14 ? rel * 0.5 : t < T.reboca ? 7 : 0);
    });
    this.poe(this.chaoVit, U0, PIVO + CHAO, 0, 3);
    this.vit.updateMatrixWorld(true);
    if (this.vit.visible) {
      const s = Math.sin(a);
      const c = Math.cos(a);
      // sombra deitada: a caixa muda de largura e de altura enquanto gira
      this.sombreia(vp.u + Math.cos(vp.r) * 0.15, vp.w + Math.sin(vp.r) * 0.15 + 1.6 * s, vp.r, 2.1 * c + ALTO * s, 8.5, ALTO * c + 2.1 * s);
    }
    this.poe(this.mancha, -8, 3.9, 0, 5);
    this.mancha.position.y += 0.015;

    // ---- gente ----
    const alvo = this.pecas[0];
    const pt = (x: number, y: number, z: number, out: THREE.Vector3) => out.set(x, y, z).applyMatrix4(alvo.corpo.matrixWorld);
    const en = alvo.engates;
    const R = [g1.ponta(-1, new THREE.Vector3()), g1.ponta(1, new THREE.Vector3()), g2.ponta(1, new THREE.Vector3())];
    // onde a corrente morde o chassi (cabos 0 e 1) e o teto (cabo 2)
    const mord = [en.frente, en.tras, en.teto].map((e) => pt(e.x, e.y, e.z, new THREE.Vector3()));
    const CL = [1.1, 1.1, 0.55];
    const prende = [26.4, 27.8, 24.2];
    const largam = [50.2, 50.8, 50.4];
    const quem = [0, 2, 1];
    const folga = [0, 1, 2].map((i) => {
      const esperando = 1 - ss(i < 2 ? T.tenso : 24.8, i < 2 ? T.puxa : 27, t);
      const solta = ss(T.bate + 0.3, T.bate + 2, t);
      return Math.max(0, Math.max(esperando, solta * 0.6) * (i < 2 ? 1.5 : 0.8) + (i < 2 ? ss(T.bate - 1.2, T.bate, t) * 0.5 * (1 - solta) : 0));
    });
    const elo = mord.map((m, i) => {
      const o = _v.subVectors(R[i], m).normalize().multiplyScalar(CL[i]).add(m).clone();
      o.y = Math.max(this.chao(o.x, o.z) + 0.12, o.y - Math.min(0.45, folga[i] * 0.4));
      // em pé, a corrente dá a volta por baixo da lateral: o cabo não corta o baú
      if (i < 2) o.lerp(pt(1.24, 0.8, i ? en.tras.z : en.frente.z, _v), ss(66 * G, 40 * G, a));
      return o;
    });
    this.gente.forEach((h, i) => {
      if (!h) return;
      const e = this.rot[i].em(t);
      h.raiz.visible = e.dentro;
      if (!e.dentro) return;
      if (e.faz === 'carona') return this.carona(h, t, cam);
      this.poe(h.raiz, e.u, e.w, e.r);
      const c = quem.indexOf(i);
      const mao = e.faz === 'prende' && c >= 0 ? (t < prende[c] - 1.2 ? this.ganchoSolto(R[c], t) : elo[c]) : undefined;
      h.faz({ faz: e.faz, d: e.d, v: e.v, t, mao }, cam);
      this.sombra.push(0, h.raiz.position.x, h.raiz.position.y, h.raiz.position.z, 0, 0.7, 0.7, 0.8);
    });

    // ---- cabos: sempre com as duas pontas em alguma coisa ----
    this.cor.begin();
    for (let i = 0; i < 3; i++) {
      const h = this.gente[quem[i]];
      const larga = i < 2 ? 22 + i * 0.4 : 18.6;
      const dono = i < 2 ? g1 : g2;
      const ativo = t > larga && t < largam[i] + 2.4 && dono.root.visible;
      const g = this.ganchos[i];
      this.cabos[i].mesh.visible = g.visible = dono.root.visible;
      if (!g.visible) continue;
      const repouso = new THREE.Vector3().copy(R[i]);
      repouso.y -= 0.35;
      const fim = new THREE.Vector3().copy(repouso);
      let f = 0.02;
      if (ativo) {
        const pegou = [24.25, 24.85, 20.45][i];
        const naMao = () => _v.setFromMatrixPosition(h!.p.bone.handL.matrixWorld);
        if (t < pegou) {
          // o guincheiro baixa o gancho até a altura da mão
          fim.lerpVectors(repouso, this.ganchoSolto(R[i], t), ss(larga, larga + 1.3, t));
        } else if (t < prende[i] - 0.4) {
          fim.copy(h ? naMao() : elo[i]);
          f = 0.05 + 0.32 * R[i].distanceTo(fim) * ss(pegou, pegou + 0.8, t);
        } else if (t < largam[i]) {
          const k = ss(prende[i] - 0.4, prende[i], t);
          fim.copy(h && k < 1 ? naMao().lerp(elo[i], k) : elo[i]);
          f = lerp(0.05 + 0.32 * R[i].distanceTo(fim), 0.02 + folga[i] * 1.2, ss(prende[i], prende[i] + 1.4, t));
          if (t > prende[i] + 1.4) f = Math.max(folga[i] * 1.2, 0.012) + (folga[i] < 0.05 ? Math.abs(treme(i < 2 ? carga : freia)) * 2 : 0);
          if (t > prende[i] - 0.1) this.cor.poe(elo[i], mord[i], folga[i] * 0.12, this.chao(mord[i].x, mord[i].z));
        } else {
          // solto: o tambor recolhe, a ponta raspa no chão e sobe
          const k = ss(largam[i], largam[i] + 2.2, t);
          fim.lerpVectors(elo[i], repouso, k);
          fim.y += Math.sin(Math.min(1, k * 1.25) * PI) * (i < 2 ? -(elo[i].y - this.chao(elo[i].x, elo[i].z)) * 0.8 : 0.5);
          fim.y = Math.max(fim.y, this.chao(fim.x, fim.z) + 0.1);
          f = 0.6 * (1 - k) * Math.sin(k * PI) + 0.02;
        }
      }
      this.cabos[i].poe(R[i], fim, f, this.chao, cam);
      // o gancho aponta para onde o cabo vem
      const dir = _v.subVectors(R[i], fim);
      if (ativo && t > prende[i] && t < largam[i]) dir.normalize();
      else dir.set(0, 1, 0);
      g.quaternion.setFromUnitVectors(_w.set(0, 1, 0), dir);
      g.position.copy(fim).addScaledVector(dir, 0.3);
    }
    // na hora de rebocar: dois cabos da lança seguram a frente pelos ganchos do para-choque
    for (const i of [3, 4]) {
      const s = i === 3 ? 1 : -1;
      const on = t > T.engata - 0.1 && g1.root.visible;
      this.cabos[i].mesh.visible = on;
      if (!on) continue;
      this.ganchos[s > 0 ? 1 : 0].visible = this.cabos[s > 0 ? 1 : 0].mesh.visible = false;
      const e = pt(s * 0.42, 0.62, 4.3, new THREE.Vector3());
      const r = g1.ponta(s, new THREE.Vector3());
      const k = new THREE.Vector3().lerpVectors(e, r, 0.3);
      this.cor.poe(e, k, 0, -1e9, 1.1);
      this.cabos[i].poe(r, k, 0.35 * (1 - ss(T.engata, T.engata + 0.8, t)), this.chao, cam);
    }
    // corrente de reserva largada no asfalto, como na foto da referência
    if (t > 23.5 && t < 52) {
      const p = this.ponto(5.0, -0.6, 0.03, new THREE.Vector3());
      this.cor.poe(p, this.ponto(6.6, 0.1, 0.03, new THREE.Vector3()), 0.02, p.y - 0.03, 1.25);
    }
    this.cor.end();

    const alto = this.gente[1];
    this.vara.visible = !!alto && t > 49.2 && t < 50.9;
    if (alto && this.vara.visible) estica(this.vara, this.raiz.worldToLocal(_x.copy(alto.pega)), this.raiz.worldToLocal(new THREE.Vector3().copy(elo[2])));
    // ---- volumes, vassoura, cacos ----
    const junto = t < 52.6;
    this.chaoVit.visible = junto;
    this.vol.forEach((v, i) => {
      v.m.visible = !junto;
      if (junto) return;
      const t0 = tVol(i);
      const [u, w] = lugarVol(v);
      const h = this.gente[i % 2 ? 2 : 1];
      this.ponto(u, w, 0.004, v.m.position);
      let y = this.giro(u, 0);
      if (t > t0 + 0.2) {
        const p = pilhaDe(i);
        const pega = ss(t0 + 0.2, t0 + 0.5, t);
        const chega = ss(t0 + 1.2, t0 + 1.46, t);
        if (h) {
          _v.copy(h.pega).addScaledVector(_s.set(Math.sin(h.raiz.rotation.y), 0, Math.cos(h.raiz.rotation.y)), 0.22);
          _v.y -= v.h * 0.5;
          v.m.position.lerp(_v, pega);
        }
        v.m.position.lerp(this.ponto(p[0], p[1], this.alt[i], _w), chega);
        y += pega * 0.4;
      }
      v.m.rotation.set(0, y, 0);
    });
    const varre = this.gente[0];
    this.vass.visible = !!varre && t > 55.4 && t < 61.5;
    if (this.vass.visible && varre) {
      const hR = _v.setFromMatrixPosition(varre.p.bone.handR.matrixWorld);
      const hL = _w.setFromMatrixPosition(varre.p.bone.handL.matrixWorld);
      const eixo = _x.subVectors(hR, hL).normalize();
      if (eixo.y < 0.35) eixo.setY(0.35).normalize();
      const y = this.chao(hL.x, hL.z);
      this.vass.position.copy(hL).addScaledVector(eixo, -(hL.y - y - 0.02) / eixo.y);
      this.vass.quaternion.setFromUnitVectors(_s.set(0, 1, 0), eixo);
    }
    this.lc.forEach((c, i) => {
      const voo = sat((t - c.t) / 0.75);
      if (t < c.t) return this.cacos.setMatrixAt(i, ZERO);
      const tv = 55.7 + sat((c.u + 3.8) / 9) * 5 + acaso(i, 8) * 0.5;
      const k = ss(tv, tv + 1.7, t);
      const pu = 5.6 + (acaso(i, 9) - 0.5) * 0.9;
      const pw = 6.2 + (acaso(i, 10) - 0.5) * 0.5;
      const u = lerp(c.t > 0 ? lerp(c.u * 0.8, c.u, voo) : c.u, pu, k);
      const w = lerp(c.t > 0 ? lerp(1.9, c.w, voo) : c.w, pw, k);
      this.ponto(u, w, 4 * c.h * voo * (1 - voo) + k * acaso(i, 11) * 0.12 + 0.004, _v);
      _m.compose(_v, _q.setFromEuler(_e.set(voo < 1 ? voo * 9 + c.r : k * (acaso(i, 12) - 0.5), c.r + k * 3, voo < 1 ? voo * 7 : 0)), _s.setScalar(c.k));
      this.cacos.setMatrixAt(i, _m);
    });
    this.cacos.instanceMatrix.needsUpdate = true;

    this.recolhe(t, rel, cam);
    this.lamps.end();
    this.sombra.end();
    this.efeitos(t, carga, freia);
    this.ant = t;
  }
  protected carona(h: Homem, t: number, cam: THREE.Vector3): void {
    // na caçamba da caminhonete, agachado; pula para dentro e para fora
      const p = this.cp.em(t);
      this.leva(this.pic, p, 1.5);
      this.pic.updateMatrixWorld(true);
      const k = Math.min(ss(72.5, 72.95, t), 1 - ss(76.95, 77.4, t));
      this.ponto(t < 74 ? -33.6 : 31, t < 74 ? -1.2 : 1.4, 0, _w);
      h.raiz.position.copy(_v.set(0, 0.95, -2.02).applyMatrix4(this.pic.matrixWorld)).lerp(_w, 1 - k);
      h.raiz.position.y += Math.sin(k * PI) * 0.55;
      h.raiz.rotation.set(0, this.giro(p.u, p.r), 0);
      h.faz({ faz: 'carona', d: 0, v: 0, t }, cam);
  }
  /** cones para a caçamba, viaturas e helicóptero */
  protected recolhe(t: number, rel: number, cam: THREE.Vector3): void {
    const pp = this.cp.em(t);
    this.leva(this.pic, pp, 1.5);
    for (const m of this.picR) m.rotation.x = (pp.d / 0.44) * (m.rotation.y ? -1 : 1);
    this.pic.updateMatrixWorld(true);
    const corre = this.gente[3];
    CONES.forEach(([u, w], i) => {
      const tc = tCone(i);
      this.ponto(u, w, 0, _v);
      _q.setFromEuler(_e.set(0, this.giro(u, i * 0.7), 0));
      if (t > tc) {
        // pilha na caçamba, um dentro do outro
        const pilha = _w.set(i % 2 ? 0.36 : -0.36, 0.93 + Math.floor(i / 2) * 0.1, -1.18).applyMatrix4(this.pic.matrixWorld);
        const k = ss(tc + 0.42, tc + 0.8, t);
        if (corre && k < 1) {
          const m = _s.copy(corre.pega).setY(corre.pega.y - 0.52);
          _v.lerp(m, ss(tc, tc + 0.12, t));
        }
        _v.lerp(pilha, k);
        _v.y += Math.sin(k * PI) * 0.45;
        _q.slerp(this.pic.quaternion, k);
      }
      this.cones.setMatrixAt(i, _m.compose(_v, _q, _s.set(1, 1, 1)));
    });
    this.cones.instanceMatrix.needsUpdate = true;
    this.cones.visible = this.pic.visible;

    // ---- viaturas ----
    this.via.forEach((v, i) => {
      const p = (i ? this.v2 : this.v1).em(t);
      const c = v.v.car;
      this.leva(c.root, p, 1.5);
      for (const w of c.wheels) w.rotation.x = p.d / c.r;
      const on = t < 85.4;
      if (on && c.root.visible) v.v.pisca(rel + i * 0.13, c.root, this.lamps, cam);
      else if (!on) v.gir.forEach((g) => (g.visible = false));
      if (c.root.visible) this.sombreia(p.u, p.w, p.r, 1.9, 4.7, 1.8);
    });
    if (this.pic.visible) {
      this.sombreia(pp.u, pp.w, pp.r, 1.85, 4.9, 1.7);
      if (t > 60 && rel % 0.76 < 0.4) for (const x of [0.75, -0.75]) this.lamps.put(this.pic, x, 1.1, -2.56, 0.5, 0xff9a1c, 1, true, cam);
    }

    // ---- helicóptero ----
    if (this.heli) {
      this.ponto(0, 0, 0, _v);
      const y0 = _v.y;
      this.heli.voa(rel, _v.x, y0, _v.z, this.giro(0, 0), 2.2);
      // chega, filma e vai embora: some no horizonte quando a pista vai abrir
      const foi = Math.max(0, t - this.partida);
      if (foi > 0) {
        const g = this.giro(0, 0) + 0.7;
        const d = Math.min(foi, 6) ** 2 * 1.4 + Math.max(0, foi - 6) * 17;
        this.heli.root.position.add(_w.set(Math.sin(g) * d, Math.min(60, foi * 2.2), Math.cos(g) * d));
        this.heli.root.rotation.set(0.16, g, 0);
      }
      this.heli.root.visible = foi < 40;
      if (!this.heli.root.visible) return;
      this.heli.luzes(this.lamps, rel, cam);
      const h = this.heli.root.position;
      const sx = h.x + this.sol.dx * (h.y - y0);
      const sz = h.z + this.sol.dz * (h.y - y0);
      this.sombra.push(0, sx, this.chao(sx, sz), sz, this.heli.root.rotation.y, 3.4, 8.5, 0.55);
    }
  }
  /** câmera do helicóptero neste instante; devolve a abertura da lente */
  filma(cam: THREE.PerspectiveCamera, rel: number, yaw = 0, pitch = 0): number {
    this.ponto(0, 0, 0, _v);
    this.heli!.voa(rel, _v.x, _v.y, _v.z, this.giro(0, 0), 2.2);
    this.ponto(Math.sin(rel * 0.13) * 2.5, 1, 1.2, _w);
    this.heli!.filma(cam, _w, rel, yaw, pitch);
    return 33 + 9 * Math.sin(rel * 0.16 + 1);
  }
  /** para onde o sol deita a sombra (metros por metro de altura); quem manda põe a cada quadro */
  sol = { dx: 0.4, dz: 0.3 };
  protected sombreia(u: number, w: number, r: number, larg: number, comp: number, alt: number): void {
    this.ponto(u, w, 0, _v);
    const y = this.giro(u, r);
    const { dx, dz } = this.sol;
    const lado = Math.cos(y) * dx - Math.sin(y) * dz;
    const reto = Math.sin(y) * dx + Math.cos(y) * dz;
    this.sombra.push(1, _v.x, _v.y, _v.z, y, larg + 0.5, comp + 0.5, 1.1);
    this.sombra.push(1, _v.x + dx * alt * 0.5, _v.y, _v.z + dz * alt * 0.5, y, larg + Math.abs(lado) * alt * 0.86, comp + Math.abs(reto) * alt * 0.86, 0.9);
  }
  protected ganchoSolto(r: THREE.Vector3, t: number): THREE.Vector3 {
    return new THREE.Vector3(r.x, this.chao(r.x, r.z) + 1.15 + Math.sin(t * 2) * 0.01, r.z);
  }
  protected ambar(g: GuinchoPesado, t: number, p: Ponto, cam: THREE.Vector3): void {
    if (!g.root.visible) return;
    g.kit.lamps.forEach((l, i) => {
      if (l.color === 0xff9a1a && (t * 2.1 + i * 0.5) % 1 < 0.42) for (const b of [true, false]) this.lamps.put(g.root, l.p[0], l.p[1], l.p[2], 0.95, 0xff9a1c, 1, b, cam);
    });
    this.sombreia(p.u + Math.cos(p.r) * 1.4, p.w + Math.sin(p.r) * 1.4, p.r, 2.5, 9.2, 2.6);
  }
  /** poeira, fumaça e avisos de som: só quando o tempo passa de verdade por eles */
  protected efeitos(t: number, carga: number, freia: number): void {
    const { fx } = this.o;
    const [f1, f2, vapor] = this.fumo;
    if (f1) {
      const sai = (e: Emitter, g: GuinchoPesado, k: number) => { e.pos.copy(_v.set(-1.05, 3.5, 3.0).applyMatrix4(g.root.matrixWorld)); e.rate = g.root.visible ? k : 0; };
      sai(f1, this.g1, 2 + 16 * carga);
      sai(f2, this.g2, 1 + 7 * freia);
      this.ponto(3.6, 3.6, 1.2, vapor.pos);
      vapor.rate = t < 26 ? 5 * (1 - ss(8, 26, t)) : 0;
    }
    const passou = (q: number) => t >= q && this.ant < q && t - this.ant < 3;
    if (fx && passou(T.bate)) {
      for (let u = -4; u <= 4.6; u += 1.2) for (const w of [-0.4, 2.3]) fx.burst('dust', this.ponto(u, w, 0.15, _v), { count: 7, size: 2.4, speed: 2.6, life: 1.5, radius: 0.5, color: 0xb8ab98, dir: { x: this.f * 0.1, y: 0.25, z: 0 }, dirK: 0.2 });
      for (let u = -3; u <= 4; u += 1.4) fx.burst('debris', this.ponto(u, 2.4, 0.5, _v), { count: 6, size: 0.45, speed: 0.8, color: 0x6f6a62 });
    }
    if (fx) for (const q of [32.3, 35, 37, 39]) if (passou(q)) for (let u = -4; u <= 4; u += 1.6) fx.burst('dust', this.ponto(u, 5 - (q - 32) * 0.2, 0.1, _v), { count: 3, size: 1.5, life: 1.2, color: 0xb8ab98 });
    if (ouvem.size) for (const e of SONS) if (passou(e.t)) { const q = { nome: e.nome, forca: e.forca, em: this.ponto(e.u, e.w, 0.8, new THREE.Vector3()), dura: e.dura }; ouvem.forEach((g) => g(q)); }
  }
  dispose(): void {
    this.morto = true;
    this.fumo.forEach((e) => e.remove());
    this.gente.forEach((h) => h?.p.dispose());
    this.heli?.dispose();
    this.cabos?.forEach((c) => c.dispose());
    this.lamps.dispose();
    this.sombra.dispose();
    this.cena.remove(this.raiz);
    this.raiz.traverse((q) => (q as THREE.Mesh).geometry?.dispose());
    if (this.mancha) (this.mancha.material as THREE.MeshStandardMaterial).map?.dispose();
  }
}
