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
import { Dents } from '../../3d/vehicle/dent';
import { buildKit, type Kit, STOCK } from '../../3d/vehicle/kit';
import type { Estrada } from './estrada';
import { Helicoptero } from './helicoptero';
import { Caminho, curva, lerp, type Ponto, sat, ss } from './resgate-caminho';
import { chama, type Faz, type Homem, QUEM } from './resgate-gente';
import { Cabo, caixa, cone, Correntes, gancho, GuinchoPesado, lote, malha, vassoura, viatura } from './resgate-pecas';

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
const ouvem = new Set<(e: EventoSom) => void>();
/** o som se liga aqui; devolve como desligar */
export function aoSom(f: (e: EventoSom) => void): () => void {
  ouvem.add(f);
  return () => void ouvem.delete(f);
}

/* ------------------------------ tempos (s) ------------------------------ */
/** pista livre, e fim de tudo em cena */
export const LIVRE = 87.5;
export const FIM = 98;
const T = { tenso: 29, puxa: 30.5, bate: 45.4, solta: 50.6, sai: 54.2, engata: 61.4, reboca: 64.2 };
/** eixo de trás do tombado, borda dos pneus do lado do chão (pivô), meia bitola */
const U0 = -1.45;
const PIVO = 2.2;
const BIT = 1.2;
const ALTO = 3.72;
const TRAS = -3.24;
const FRENTE = 6.15;
const PI = Math.PI;
const G = PI / 180;
const angulo = curva([[T.puxa, 90], [32, 88.6], [32.5, 84.4], [34.6, 82.4], [38, 67], [41, 49], [43, 39.8], [43.9, 37], [44.5, 30], [45, 17], [T.bate, 0]]);
const desliza = curva([[T.puxa, 0], [32.5, 0.08], [38, 0.14], [44, 0.18], [T.bate, 0.2]]);
const CONES: [number, number][] = [...[0, 1, 2, 3, 4, 5].map((i) => [-52 + 3.6 * i, 5 - 0.9 * i] as [number, number]), ...[0, 1, 2, 3, 4, 5].map((i) => [34 + 3.6 * i, -0.5 - 0.9 * i] as [number, number])];
const tCone = (i: number): number => (i < 6 ? 66.4 + i * 1.02 : 78.2 + (i - 6) * 1.02);
const CAIXAS: [number, number, number][] = [[-6.1, 2.6, 0.4], [-7.3, 1.3, 1.9], [-8.4, 3.2, 0.9], [-7.0, 3.6, 2.6], [-8.9, 1.9, 0.2]];
const PILHA: [number, number, number][] = [[-6.2, 7.0, 0], [-6.95, 7.05, 0], [-7.7, 6.95, 0], [-6.6, 7.0, 0.4], [-7.35, 7.02, 0.4]];
const tCaixa = (i: number): number => 53.2 + i * 1.95;

type Passo = [t: number, u: number, w: number, faz: Faz, rumo?: number];
/** quem anda: pontos com hora marcada; entre um e outro, em linha reta no passo que der */
class Roteiro {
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
const GENTE: Roteiro[] = [
  // 0: guincheiro do cabo da frente, depois varre
  new Roteiro([[21.4, 13, -5.8, 'parado'], [23.2, 4.5, -4.7, 'parado'], [23.7, 4.2, -2.9, 'prende', 0], [24.2, 4.2, -2.9, 'cabo'], [26, 1.75, 1.62, 'prende', N], [27.6, 1.75, 1.62, 'parado'], [29.8, -6.6, -4.4, 'cintura', 0.75], [47.6, -6.6, -4.4, 'parado'], [49.3, 1.5, -1.28, 'prende', N], [T.solta, 1.5, -1.28, 'parado'], [52.6, -6.1, -1.7, 'parado'], [53.7, -5.7, 2.9, 'parado'], [54.1, -4.6, 3.1, 'varre', 0.3], [57.6, 0.2, 3.7, 'varre'], [61.4, 4.9, 4.5, 'parado'], [63.8, 14.6, 2.75, 'parado'], [63.9, 14.6, 2.75, 'parado']]),
  // 1: guincheiro do segundo guincho, cabo que segura
  new Roteiro([[17.6, -19.2, 6.0, 'parado'], [20.4, -8.6, 6.0, 'prende', 2.9], [20.9, -8.6, 6.0, 'cabo'], [22.2, -5.5, 6.1, 'prende', -0.1], [24.6, -5.5, 6.1, 'parado'], [27, -12.6, 7.3, 'cintura', -0.35], [48, -12.6, 7.3, 'parado'], [49.6, -5.45, 3.0, 'alto', -0.35], [51.4, -5.45, 3.0, 'parado'], [52.6, -9, 6.2, 'parado'], [54.8, -19.2, 6.1, 'parado'], [54.9, -19.2, 6.1, 'parado']]),
  // 2: ajudante do segundo cabo, depois recolhe a carga
  new Roteiro([[21.8, 13, -5.9, 'parado'], [23.8, 4.6, -5.2, 'parado'], [24.3, 4.0, -3.7, 'prende', 0], [24.8, 4.0, -3.7, 'cabo'], [27.2, -3.05, 1.62, 'prende', N], [28.6, -3.05, 1.62, 'parado'], [30.4, -9.4, -3.2, 'cintura', 0.7], [48, -9.4, -3.2, 'parado'], [49.5, -3.2, -1.3, 'prende', N], [51, -3.2, -1.3, 'parado'], [52.4, -6.2, -0.6, 'parado'],
    ...CAIXAS.flatMap(([u, w], i): Passo[] => { const t = tCaixa(i); const p = PILHA[i]; return [[t, u + 0.15, w - 0.5, 'abaixa', N], [t + 0.3, u + 0.15, w - 0.5, 'carrega'], [t + 1.1, p[0], p[1] - 0.55, p[2] ? 'carrega' : 'abaixa', N], [t + 1.35, p[0], p[1] - 0.55, 'parado']]; }),
    [63.4, -4.6, 6.3, 'cintura', -N], [82, -4.6, 6.3, 'chama', -N], [FIM + 60, -4.6, 6.3, 'chama', -N]]),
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
const acaso = (i: number, k: number): number => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

interface Caco { u: number; w: number; k: number; t: number; h: number; r: number }
export interface Opcoes { fx: GpuParticles | null; semHeli?: boolean }
export class Resgate {
  readonly raiz = new THREE.Group();
  readonly heli: Helicoptero | null;
  readonly gente: (Homem | null)[] = QUEM.map(() => null);
  private vit = new THREE.Group();
  private gira = new THREE.Group();
  kit!: Kit;
  g1!: GuinchoPesado;
  g2!: GuinchoPesado;
  private via: ReturnType<typeof viatura>[] = [];
  private pic = new THREE.Group();
  private picR: THREE.Object3D[] = [];
  private cabos!: Cabo[];
  private cor!: Correntes;
  private ganchos: THREE.Mesh[] = [];
  private vass!: THREE.Mesh;
  private cones!: THREE.InstancedMesh;
  private caixas!: THREE.InstancedMesh;
  private cacos!: THREE.InstancedMesh;
  private lc: Caco[] = [];
  private mancha!: THREE.Mesh;
  private lamps: Lamps;
  private sombra: Sombra;
  private fumo: Emitter[] = [];
  private ant = NaN;
  private morto = false;
  /** resolve quando as pessoas chegaram (elas carregam em paralelo) */
  pronto: Promise<unknown> = Promise.resolve();
  private f: 1 | -1;
  private c1 = new Caminho([-230, -1.9, 0], [
    { t0: 3, t1: 10.2, ate: [-62, -1.9, 0], v0: 24, v1: 22 }, { t0: 10.2, t1: 13.4, ate: [-18, -2.9, 0], v0: 22, v1: 9 }, { t0: 13.4, t1: 18, ate: [20.5, -4.75, -0.12], v0: 9 }, { t0: 18.6, t1: 21.2, ate: [9.4, -3.42, -0.12], re: true },
    { t0: T.sai, t1: 57.2, ate: [30, 1, 0] }, { t0: 57.6, t1: T.engata, ate: [9.3, 1, 0], re: true }, { t0: T.reboca, t1: 75.6, ate: [100, 1.9, 0], v1: 16 }, { t0: 75.6, t1: 86, ate: [300, 1.9, 0], v0: 16, v1: 22 },
  ]);
  private c2 = new Caminho([230, 1.9, PI], [
    { t0: 0, t1: 6, ate: [60, 1.9, PI], v0: 29, v1: 27 }, { t0: 6, t1: 8.8, ate: [14, -2.8, PI], v0: 27, v1: 13 }, { t0: 8.8, t1: 10.4, ate: [-6, -2.8, PI], v0: 13, v1: 11 }, { t0: 10.4, t1: 13.6, ate: [-26.5, 4.2, PI], v0: 11 }, { t0: 14.2, t1: 17, ate: [-14.4, 4.3, PI], re: true },
    { t0: 55.6, t1: 59.2, ate: [-32.5, -1.95, PI], v1: 11 }, { t0: 59.2, t1: 62, ate: [-64, -1.9, PI], v0: 11, v1: 12 }, { t0: 62, t1: 75, ate: [-300, -1.9, PI], v0: 12, v1: 22 },
  ]);
  private cp = new Caminho([-57, 3.7, 0], [
    { t0: 65, t1: 66.6, ate: [-50, 2.8, -0.22], v1: 3.6 }, { t0: 66.6, t1: 72, ate: [-31.4, -1.75, -0.1], v0: 3.6 }, { t0: 72.9, t1: 77.4, ate: [33, 2.6, -0.1], v1: 3.6 }, { t0: 77.4, t1: 84, ate: [55, -2.35, -0.12], v0: 3.6 }, { t0: 85.2, t1: 89, ate: [80, 1.9, 0], v1: 11 }, { t0: 89, t1: 98, ate: [260, 1.9, 0], v0: 11, v1: 24 },
  ]);
  private v1 = new Caminho([-64, 3.3, 0.22], [{ t0: 86, t1: 89.4, ate: [-42, 1.9, 0], v1: 11 }, { t0: 89.4, t1: 100, ate: [140, 1.9, 0], v0: 11, v1: 20 }]);
  private v2 = new Caminho([62.5, -4.6, PI + 0.16], [{ t0: 86.3, t1: 89.7, ate: [40, -1.9, PI], v1: 11 }, { t0: 89.7, t1: 100, ate: [-140, -1.9, PI], v0: 11, v1: 20 }]);

  constructor(private cena: THREE.Object3D, private road: Estrada, readonly s0: number, private lado: 1 | -1, private o: Opcoes) {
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
    // a vítima: provisória, até o caminhão tombado detalhado (tombado.ts) entrar no lugar
    const k = (this.kit = buildKit({ chassis: 'avancado', parts: { ...STOCK, retrovisor: null, escape: null, carroceria: { id: 'bau', finish: 'aco' } } }, { body: 0x8f8a7c, trim: 0x4b5a50 }));
    k.root.position.x = BIT;
    this.gira.position.x = -BIT;
    this.gira.add(k.root);
    this.vit.add(this.gira);
    raiz.add(this.vit);
    yield;
    k.root.updateMatrixWorld(true);
    const d = new Dents(k.root, (q) => k.wheels.some((w) => w.o === q));
    const bate = (x: number, y: number, z: number, dx: number, dy: number, dz: number, f: number, l = 1) => d.hit(k.root.localToWorld(_v.set(x, y, z)).clone(), _w.set(dx, dy, dz).clone().normalize().transformDirection(k.root.matrixWorld), f, l);
    bate(-1.25, 3.7, 1.2, 0.8, -0.6, 0, 0.9, 1.4);
    bate(-1.25, 3.7, -1.9, 0.8, -0.5, 0.2, 0.8, 1.3);
    yield;
    bate(-1.2, 3.5, 4.9, 0.7, -0.7, -0.2, 0.9, 1.3);
    bate(-1.1, 1.5, 6.0, 0.4, 0, -1, 0.8, 1.2);
    bate(-1.25, 2.2, 0.2, 1, 0.1, 0, 0.45, 1.6);
    yield;
    this.g1 = new GuinchoPesado('avancado', 0x8a2f26, 0xd6d2c6);
    raiz.add(this.g1.root);
    yield;
    this.g2 = new GuinchoPesado('bicudo', 0x2f4a63, 0xd6d2c6);
    raiz.add(this.g2.root);
    yield;
    for (let i = 0; i < 2; i++) { const v = viatura(); this.via.push(v); raiz.add(v.root); }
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
    raiz.add(this.vass);
    this.cones = lote(raiz, cone, CONES.length);
    this.caixas = lote(raiz, caixa, CAIXAS.length);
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
    this.pronto = Promise.all(QUEM.map((_, i) => chama(i).then((h) => {
      if (this.morto) return h.p.dispose();
      this.gente[i] = h;
      raiz.add(h.raiz);
      h.raiz.visible = false;
    })));
  }
  /** risco de pneu, raspão e óleo no asfalto */
  private pisado(): THREE.Mesh {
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
  private y(s: number, lat: number, y0: number): number {
    return Math.abs(lat) < 5.7 ? y0 : this.road.terrain(s, lat, y0);
  }
  /** ponto do chão mais `h` */
  ponto(u: number, w: number, h: number, out: THREE.Vector3): THREE.Vector3 {
    const s = this.s0 + this.f * u;
    const lat = this.lado * w;
    this.road.sample(s, O);
    return out.set(O[0] + Math.cos(O[3]) * lat, this.y(s, lat, O[1]) + h, O[2] - Math.sin(O[3]) * lat);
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
  private poe(o: THREE.Object3D, u: number, w: number, r: number, base = 0): void {
    const c = Math.cos(r);
    const s = Math.sin(r);
    this.ponto(u, w, 0, o.position);
    if (base) {
      const y = [this.ponto(u + c * base, w + s * base, 0, _v).y, this.ponto(u - c, w - s, 0, _v).y, this.ponto(u + s, w - c, 0, _v).y, this.ponto(u - s, w + c, 0, _v).y];
      o.rotation.set(-Math.atan2(y[0] - y[1], base + 1), this.giro(u, r), Math.atan2(y[2] - y[3], 2), 'YXZ');
    } else o.rotation.set(0, this.giro(u, r), 0, 'YXZ');
  }
  private leva(o: THREE.Object3D, p: Ponto, base: number): void {
    o.visible = Math.abs(p.u) < 228;
    if (o.visible) this.poe(o, p.u, p.w, p.r, base);
  }

  /* ------------------------------ o instante ------------------------------ */
  /** `t` = tempo da operação; `rel` = relógio do que não para (rotor, giroflex) */
  em(t: number, cam: THREE.Vector3, rel = t): void {
    if (!this.lc.length) return;
    const { kit, g1, g2 } = this;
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
    g1.poe(0.06 + 0.5 * ss(20.8, 23, t) * (1 - ss(52, 54, t)) + 0.44 * ss(T.engata - 1.4, T.engata + 0.2, t) - 0.018 * carga + treme(carga), 0.42 * ss(21.6, 23.4, t) * (1 - ss(51.6, 53.2, t)), ss(21, 22.8, t) * (1 - ss(52.4, 54, t)));
    g2.poe(0.06 + 0.5 * ss(16.8, 19, t) * (1 - ss(53, 55, t)) - 0.014 * freia + treme(freia), -0.12 * ss(17, 19, t) * (1 - ss(52, 54, t)), ss(17, 18.8, t) * (1 - ss(53.6, 55.2, t)));
    g1.kit.chassis.rotation.z = g1.kit.cab.rotation.z = 0.02 * carga;
    this.ambar(g1, rel, p1, cam);
    this.ambar(g2, rel + 0.31, p2, cam);

    // ---- o tombado ----
    const th = t < T.puxa ? 90 : angulo(t);
    const tau = t - T.bate;
    const vivo = tau > 0 && tau < 7;
    const pula = vivo ? 2.4 * Math.exp(-tau * 2.6) * Math.abs(Math.sin(tau * 6.2)) : 0;
    this.gira.rotation.z = (th + pula) * G + (th > 80 && t > T.puxa ? treme(carga) : 0);
    const a = this.gira.rotation.z;
    // o ponto mais baixo encosta no chão, nunca passa
    let baixo = 0;
    for (const [x, y] of [[-1.3, 1.2], [-1.3, ALTO], [-1.24, 0.7], [BIT, 0], [-1.05, ALTO + 0.02]]) baixo = Math.min(baixo, (x + BIT) * Math.sin(a) + y * Math.cos(a));
    this.gira.position.y = -baixo;
    // a suspensão afunda e balança duas vezes
    const phi = vivo ? -0.1 * Math.exp(-tau * 0.85) * Math.sin(tau * 5.4) : 0;
    const afunda = vivo ? -0.1 * Math.exp(-tau * 1.5) * Math.abs(Math.sin(tau * 5.4 + 0.5)) : 0;
    for (const c of [kit.chassis, kit.cab]) (c.rotation.z = phi), (c.position.y = afunda);
    const sobe = ss(T.engata + 0.2, T.engata + 2, t);
    kit.root.rotation.x = -Math.asin((0.36 * sobe) / 5.2);
    const D0 = FRENTE - g1.garfo + 0.06;
    const iR = t < 75.6 ? 6 : 7;
    const dif = this.c1.noTrecho(6, 0).u - D0 - U0;
    const vp: Ponto = t < T.reboca ? { u: U0, w: PIVO - BIT - (t < T.puxa ? 0 : desliza(t)) + 0.2 * ss(T.engata - 0.2, T.engata + 0.6, t), r: 0, d: 0, c: 0 } : this.c1.noTrecho(iR, this.c1.desde(iR, t) - D0);
    if (t >= T.reboca) vp.u -= dif * (1 - ss(T.reboca, T.reboca + 2, t));
    this.leva(this.vit, vp, 5);
    const rod = t < T.reboca ? 0 : this.c1.desde(6, t);
    for (const w of kit.wheels) w.o.rotation.x = (w.steer ? 0 : rod / kit.def.r) + (t < 12 && w.steer && w.o.position.x > 0 ? rel * 0.7 : 0);
    this.vit.updateMatrixWorld(true);
    if (this.vit.visible) {
      const s = Math.sin(a);
      const c = Math.cos(a);
      // sombra deitada: a caixa muda de largura e de altura enquanto gira
      this.sombreia(vp.u + 1.45, vp.w + BIT - (BIT * c - (ALTO / 2) * s), vp.r, 2.5 * c + ALTO * s, 9.3, ALTO * c + 2.5 * s);
    }
    this.poe(this.mancha, -8, 3.9, 0, 5);
    this.mancha.position.y += 0.015;

    // ---- gente ----
    const pt = (x: number, y: number, z: number, out: THREE.Vector3) => out.set(x, y, z).applyMatrix4(kit.chassis.matrixWorld);
    const R = [g1.ponta(-1, new THREE.Vector3()), g1.ponta(1, new THREE.Vector3()), g2.ponta(1, new THREE.Vector3())];
    // onde a corrente morde o chassi (cabos 0 e 1) e a quina do baú (cabo 2)
    const mord = [pt(0.47, 0.96, 2.62, new THREE.Vector3()), pt(0.47, 0.96, -1.85, new THREE.Vector3()), pt(-1.24, ALTO - 0.16, TRAS + 0.02, new THREE.Vector3())];
    const CL = [1.1, 1.1, 0.55];
    const prende = [26.4, 27.7, 23.4];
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
      return o;
    });
    this.gente.forEach((h, i) => {
      if (!h) return;
      const e = GENTE[i].em(t);
      h.raiz.visible = e.dentro;
      if (!e.dentro) return;
      if (e.faz === 'carona') {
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
        return;
      }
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
      const larga = i < 2 ? 21.8 + i * 0.4 : 19.2;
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
        const pegou = [23.95, 24.55, 20.65][i];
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
          fim.y -= Math.sin(Math.min(1, k * 1.25) * PI) * (elo[i].y - this.chao(elo[i].x, elo[i].z)) * 0.8;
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
      const e = pt(s * 0.42, 0.62, 6.12, new THREE.Vector3());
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

    // ---- caixas, vassoura, cacos ----
    CAIXAS.forEach(([u, w, r], i) => {
      const t0 = tCaixa(i);
      const h = this.gente[2];
      if (t < t0 + 0.16 || (!h && t < t0 + 1.2)) _m.compose(this.ponto(u, w, 0, _v), _q.setFromEuler(_e.set(0, this.giro(u, r), 0)), _s.set(1, 1, 1));
      else {
        const p = PILHA[i];
        const chega = ss(t0 + 1.1, t0 + 1.32, t);
        this.ponto(p[0], p[1], p[2], _w);
        if (h) _v.copy(h.pega).addScaledVector(_s.set(Math.sin(h.raiz.rotation.y), 0, Math.cos(h.raiz.rotation.y)), 0.2), (_v.y -= 0.2);
        else _v.copy(_w);
        _v.lerp(_w, chega);
        _m.compose(_v, _q.setFromEuler(_e.set(0, h && chega < 1 ? h.raiz.rotation.y : this.giro(p[0], N), 0)), _s.set(1, 1, 1));
      }
      this.caixas.setMatrixAt(i, _m);
    });
    this.caixas.instanceMatrix.needsUpdate = true;
    const varre = this.gente[0];
    this.vass.visible = !!varre && t > 53.7 && t < 61.5;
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
      const tv = 54.2 + sat((c.u + 4.4) / 10) * 6.8 + acaso(i, 8) * 0.5;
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

    // ---- cones e caminhonete ----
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
      this.leva(v.root, p, 1.5);
      for (const w of v.wheels) w.rotation.x = p.d / v.r;
      const on = t < 85.4;
      v.gir.forEach((g, k) => {
        g.visible = !on || Math.floor((rel + i * 0.13) * 3.4) % 2 === k;
        if (on && g.visible && v.root.visible) for (const b of [true, false]) this.lamps.put(v.root, k ? 0.33 : -0.33, 1.77, b ? -0.4 : 0.02, 1.1, k ? 0x4f86ff : 0xff3a2a, 0.85, b, cam);
      });
      if (v.root.visible) this.sombreia(p.u, p.w, p.r, 1.8, 4.5, 1.5);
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
      this.heli.luzes(this.lamps, rel, cam);
      const h = this.heli.root.position;
      const sx = h.x + this.sol.dx * (h.y - y0);
      const sz = h.z + this.sol.dz * (h.y - y0);
      this.sombra.push(0, sx, this.chao(sx, sz), sz, this.heli.root.rotation.y, 3.4, 8.5, 0.55);
    }
    this.lamps.end();
    this.sombra.end();
    this.efeitos(t, carga, freia);
    this.ant = t;
  }
  /** para onde o sol deita a sombra (metros por metro de altura); quem manda põe a cada quadro */
  sol = { dx: 0.4, dz: 0.3 };
  private sombreia(u: number, w: number, r: number, larg: number, comp: number, alt: number): void {
    this.ponto(u, w, 0, _v);
    const y = this.giro(u, r);
    const { dx, dz } = this.sol;
    const lado = Math.cos(y) * dx - Math.sin(y) * dz;
    const reto = Math.sin(y) * dx + Math.cos(y) * dz;
    this.sombra.push(1, _v.x, _v.y, _v.z, y, larg + 0.5, comp + 0.5, 1.1);
    this.sombra.push(1, _v.x + dx * alt * 0.5, _v.y, _v.z + dz * alt * 0.5, y, larg + Math.abs(lado) * alt * 0.86, comp + Math.abs(reto) * alt * 0.86, 0.9);
  }
  private ganchoSolto(r: THREE.Vector3, t: number): THREE.Vector3 {
    return new THREE.Vector3(r.x, this.chao(r.x, r.z) + 1.15 + Math.sin(t * 2) * 0.01, r.z);
  }
  private ambar(g: GuinchoPesado, t: number, p: Ponto, cam: THREE.Vector3): void {
    if (!g.root.visible) return;
    g.kit.lamps.forEach((l, i) => {
      if (l.color === 0xff9a1a && (t * 2.1 + i * 0.5) % 1 < 0.42) for (const b of [true, false]) this.lamps.put(g.root, l.p[0], l.p[1], l.p[2], 0.95, 0xff9a1c, 1, b, cam);
    });
    this.sombreia(p.u + Math.cos(p.r) * 1.4, p.w + Math.sin(p.r) * 1.4, p.r, 2.5, 9.2, 2.6);
  }
  /** poeira, fumaça e avisos de som: só quando o tempo passa de verdade por eles */
  private efeitos(t: number, carga: number, freia: number): void {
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
