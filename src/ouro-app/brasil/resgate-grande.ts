/* ============================================================
 *  RESGATE GRANDE — a carreta dobrada em L, tombada de um acostamento ao outro. Quem chega vê o fundo dela, a boca aberta e a
 *  carga na pista. Os guinchos já estão ali: três levam a carga para o lado enquanto prendem os cabos, o da frente puxa,
 *  o de trás segura, o conjunto cai sobre os pneus, sai puxado pela frente, os cones somem e a pista abre em um minuto.
 *  Tudo sai só do tempo, como no resgate pequeno (mesmo referencial).
 * ============================================================ */
import * as THREE from 'three';
import { S } from '../../3d/model/mats';
import { acaso, angulo, CONES, type Duro, G, ouvem, type Passo, Resgate, Roteiro, roteiros, type SomResgate } from './resgate';
import { Caminho, lerp, type Ponto, sat, ss } from './resgate-caminho';
import type { Faz } from './resgate-gente';
import { Cabo, cone, Correntes, estica, gancho, GuinchoPesado, lote, malha, vara, vassoura, volumes } from './resgate-pecas';
import { ambulancia, type Socorro, viatura } from './socorro';
import { carretaTombada, marcas, soltos } from './tombado';
import { buildPickup, PICK } from '../../games/garimpo/models/pickup';
import { wheelMesh } from '../../3d/model/parts';

const PI = Math.PI;
const N = PI / 2;
/** pista livre e fim */
const LIVRE = 60;
const FIM = 80;
const T = { tenso: 12.6, puxa: 14, bate: 26.5, solta: 30.6, engata: 33.4, sai: 34.8 };
/** a mesma arrumação final do resgate pequeno (cones, caminhonete, viaturas), mais cedo */
const CEDO = 26;
/** pino em pé, rumo da carreta e dobra do cavalo */
const P0: [number, number] = [-1, -3];
const A0 = -0.87;
const DOB = 2.1;
const EIXOS = 7.6;
const SEMI_X = -2.6;
const LARGA = [1.5, 2, 1.5];
const PEGOU = [3.2, 3.7, 3.2];
const PRENDE = [9, 10, 9.5];
const LARGAM = [30.4, 31, 30.7];
/** ponto da carreta (x para a esquerda dela, z para a frente) no lugar */
const deCar = (x: number, z: number, u: number, w: number, r: number): [number, number] => [u + z * Math.cos(r) + x * Math.sin(r), w + z * Math.sin(r) - x * Math.cos(r)];
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _x = new THREE.Vector3();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const PR = { s: 0, lat: 0 };

const SONS: { t: number; nome: SomResgate; forca: number; u: number; w: number; dura?: number }[] = [
  { t: 9, nome: 'corrente', forca: 0.8, u: -8, w: -3 }, { t: 9.5, nome: 'corrente', forca: 0.6, u: 3, w: 3 }, { t: 10, nome: 'corrente', forca: 0.8, u: -4, w: 5 },
  { t: T.tenso, nome: 'caboTensiona', forca: 0.7, u: -10, w: -2, dura: 2.5 }, { t: 15.2, nome: 'caboTensiona', forca: 1, u: -10, w: -2, dura: 2.4 }, { t: 15.4, nome: 'lataRaspa', forca: 1, u: 0, w: 2, dura: 1.4 }, { t: 18, nome: 'lataRaspa', forca: 0.7, u: 0, w: 2, dura: 4 },
  { t: T.bate, nome: 'pneuBate', forca: 1, u: -4, w: 1 }, { t: T.bate + 0.05, nome: 'caco', forca: 1, u: 0, w: 2 }, { t: T.bate + 1, nome: 'pneuBate', forca: 0.5, u: -4, w: 1 },
  { t: 30.5, nome: 'corrente', forca: 0.6, u: -8, w: -3 }, { t: 33.4, nome: 'corrente', forca: 0.8, u: -8, w: -3 }, { t: T.sai, nome: 'caboTensiona', forca: 0.6, u: -8, w: -3, dura: 1.6 },
];

export class ResgateGrande extends Resgate {
  override livre = LIVRE;
  override fim = FIM;
  override dispara = 450;
  // carreta, cavalo, viaturas, guinchos, caminhonete, ambulância, e o comboio saindo
  override duros: Duro[] = [
    [-1e9, 35, -2.1, 2.35, A0, 1.7, 5.9], [-1e9, 35, -2.4, -2.8, A0 - DOB, 1.6, 3.7], [-1e9, 60, -64, 3.3, 0.22, 0.95, 2.35], [-1e9, 60, 62.5, -4.6, 0.16, 0.95, 2.35], [-1e9, 33, -17.5, -2.2, 0, 1.25, 4.8], [-1e9, 36, 18, 1.7, 0, 1.25, 4.6], [-1e9, 39, -57, 3.7, 0, 0.95, 2.5], [-1e9, 1e9, -41, -5.1, 0, 1, 2.7],
    [35, 60, NaN, NaN, 0, 1.3, 5.6], [35, 60, NaN, NaN, 0, 1.3, 6.5],
  ];
  private saida = new Caminho([P0[0], P0[1], A0 - DOB], [
    { t0: T.sai, t1: 42, ate: [-28, -2.2, -PI], v1: 7 }, { t0: 42, t1: 48.5, ate: [-85, -1.9, -PI], v0: 7, v1: 12 }, { t0: 48.5, t1: 62, ate: [-300, -1.9, -PI], v0: 12, v1: 21 },
  ]);
  private vai2 = new Caminho([18.5, 1.6, 0], [{ t0: 36.4, t1: 42, ate: [60, 1.9, 0], v1: 13 }, { t0: 42, t1: 54, ate: [300, 1.9, 0], v0: 13, v1: 24 }]);
  /** rumo da carreta a cada quarto de metro andado pelo pino: ela segue o cavalo pelos eixos dela */
  private rumo: number[] = [];
  private amb!: Socorro;
  private carga: { t0: number; quem: number; de: [number, number]; para: [number, number]; y: number; alto: number; r: number }[] = [];
  private D1 = 0;

  private lugar(p: THREE.Vector3): [number, number] {
    this.road.project(p.x, p.z, this.s0, PR);
    return [this.f * (PR.s - this.s0), this.lado * PR.lat];
  }
  private engate(i: number, a: number): [number, number] {
    const t = this.pecas[0];
    t.pose(a);
    this.vit.updateMatrixWorld(true);
    const e = i === 0 ? t.engatesCavalo.frente : i === 1 ? t.engates.tras : t.engates.teto;
    return this.lugar(_v.copy(e).applyMatrix4((i ? t.carreta : t.cavalo).matrixWorld));
  }
  override *monta(): Generator<void, void> {
    const { raiz } = this;
    let h = 23;
    const r = () => (h = (h * 16807) % 2147483647) / 2147483647;
    const cor = [0x8c2b25, 0x24507a, 0x2f6b4a, 0xb8862c][Math.abs(Math.round(this.s0)) % 4];
    const t = carretaTombada(cor, r, 4 + (Math.abs(Math.round(this.s0 / 7)) % 3), DOB);
    this.pecas = [t];
    t.cavalo.parent!.rotation.order = 'YXZ';
    this.vit.add(t.raiz);
    raiz.add(this.vit);
    for (const c of [t.carreta, t.cavalo]) {
      const l = c.children.filter((q) => (q as THREE.Group).isGroup && q.children.length === 1 && Math.abs(q.position.x) > 0.5);
      this.rodas.push(l);
      const m = c.children.filter((q) => !l.includes(q));
      for (const q of m) (q.userData.rz = q.rotation.z), (q.userData.y = q.position.y);
      this.massa.push(m);
    }
    yield;
    // carga e peças soltas: cada uma no seu lugar da pista, e quem leva
    const semente = Math.abs(Math.round(this.s0 / 7));
    // para-choque e retrovisor arrancados, e a carga em volumes de verdade
    t.solto.children[0].removeFromParent();
    this.vol = [...volumes(t.solto).slice(0, 4), ...soltos(20, 4 + (semente % 3)).map((m) => ({ m, x: 0, z: 0, h: new THREE.Box3().setFromObject(m).max.y }))];
    t.raiz.remove(t.solto);
    t.solto.traverse((q) => (q as THREE.Mesh).geometry?.dispose());
    const CARGAS = 12;
    this.vol.forEach((v, i) => {
      const k = i % CARGAS;
      const g = Math.floor(i / CARGAS);
      const q = (k + 0.5) / CARGAS;
      raiz.add(v.m);
      v.m.visible = false;
      // o monte começa na boca do baú e se espalha pela faixa de quem chega
      const de: [number, number] = [-8 - 9.5 * q - acaso(i, 41) * 1.6, lerp(5.6, 1.2, q) + (acaso(i, 42) - 0.5) * 3.2];
      const para: [number, number] = [-24 - (k % 4) * 1.15, 7.3 + (g % 2) * 0.8];
      this.carga.push({ t0: 3.6 + Math.floor(k / 3) * 5.6 + (k % 3) * 0.7, quem: 6 + (k % 3), de, para, y: 0, alto: g * 0.34, r: acaso(i, 43) * 6.28 });
    });
    const monte = new Map<string, number>();
    this.carga.forEach((c, i) => { const k = c.para.join(); c.y = monte.get(k) ?? 0; monte.set(k, c.y + this.vol[i].h * 0.96); });
    yield;
    this.g1 = new GuinchoPesado('avancado', 0x8a2f26, 0xd6d2c6);
    raiz.add(this.g1.root);
    this.D1 = 4.52 - this.g1.garfo;
    yield;
    this.g2 = new GuinchoPesado('bicudo', 0x2f4a63, 0xd6d2c6);
    raiz.add(this.g2.root);
    yield;
    for (let i = 0; i < 2; i++) { const v = viatura(61 + i); this.via.push({ v, gir: v.car.root.children.slice(-2) }); raiz.add(v.car.root); }
    this.amb = ambulancia(1);
    raiz.add(this.amb.car.root);
    yield;
    const p = buildPickup();
    p.heap.visible = false;
    p.body.position.y = 0.89;
    this.pic.add(p.body);
    for (const s of [1, -1]) for (const z of [1.52, -1.45]) {
      const m = wheelMesh(0.44, PICK.look.w, PICK.look.rim, PICK.look.style, 22);
      m.position.set(s * 0.86, 0.44, z);
      if (s < 0) m.rotation.y = PI;
      this.pic.add(m);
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
    // triângulo antes do acidente, dos dois lados
    for (const [u, w] of [[-112, 4.1], [112, -4.1]] as const) {
      const m = malha((b) => {
        for (const [a, c] of [[[-0.26, 0.05], [0.26, 0.05]], [[0.26, 0.05], [0, 0.5]], [[0, 0.5], [-0.26, 0.05]]] as const) for (const z of [0.012, -0.012]) b.light(0xd0261a, 0.55).bar([a[0], a[1], z], [c[0], c[1], z], 0.026, 6);
        b.use(S.iron, 0x2a2d30).box(0.5, 0.025, 0.05, 0, 0.012, 0, 0.004).box(0.05, 0.025, 0.4, 0, 0.012, 0, 0.004);
      });
      m.scale.setScalar(1.3);
      this.poe(m, u, w, 0);
      raiz.add(m);
    }
    const nc = 110;
    this.cacos = lote(raiz, (b) => b.use([0.25, 0.1, 0, 0], 0xffffff).box(1, 0.16, 0.7, 0, 0.08, 0, 0.02), nc, true);
    const c = new THREE.Color();
    for (let i = 0; i < nc; i++) {
      this.lc.push({ u: lerp(-9, 5.5, acaso(i, 1)), w: lerp(-5, 5.2, acaso(i, 2)), k: 0.03 + 0.075 * acaso(i, 3) ** 2.4, t: i > 70 ? T.bate + acaso(i, 4) * 0.12 : -99, h: 0.4 + acaso(i, 5) * 1.2, r: acaso(i, 6) * 6.28 });
      this.cacos.setColorAt(i, c.set([0xa9b7b8, 0xc3cdcc, 0x8f8a7c, cor, 0x25282b, 0xd2d4d0][Math.floor(acaso(i, 7) * 6)]));
    }
    this.cacos.instanceColor!.needsUpdate = true;
    // ela vinha na outra faixa: freou, dobrou e deitou
    const risca = (a: number, b: number, f: (k: number) => number) => Array.from({ length: 16 }, (_, i): [number, number] => { const k = i / 15; return [lerp(a, b, k) * this.f, f(k) * this.lado]; });
    const at = (s: number, l: number): [number, number, number] => { const q = this.ponto(this.f * s, this.lado * l, 0.014, _v); return [q.x, q.y, q.z]; };
    this.mancha = marcas(
      [...[-1, 1].flatMap((g) => [{ p: risca(46, 3, (k) => -1.9 + g + k * k * (g > 0 ? 3.6 : 0.6)), w: 0.26, cor: 0x121110, k: 0.55 }]), ...[0, 1, 2, 3].map((i) => ({ p: risca(10, -3 - i, (k) => 0.6 + i * 1.3 - k * 0.7), w: 0.05 + 0.03 * i, cor: 0xb2aca0, k: 0.4 }))],
      [{ s: -5 * this.f, lat: -1.6 * this.lado, r: 1.9, cor: 0x0e0d0c, k: 0.62 }, { s: -9 * this.f, lat: -0.6 * this.lado, r: 0.9, cor: 0x0e0d0c, k: 0.5 }], at);
    raiz.add(this.mancha);
    if (this.o.fx) this.fumo = [this.o.fx.emitter('smoke', { rate: 0, size: 0.8, life: 1.3, radius: 0.1, color: 0x55524e }), this.o.fx.emitter('smoke', { rate: 0, size: 0.8, life: 1.3, radius: 0.1, color: 0x55524e }), this.o.fx.emitter('steam', { rate: 0, size: 1.5, life: 1.8, radius: 0.3 })];
    // rumo da carreta pelo caminho
    let a = A0;
    for (let i = 0; i <= 1400; i++) {
      this.rumo.push(a);
      for (let k = 0; k < 5; k++) a += (Math.sin(this.saida.ao((i + k / 5) / 4).r - a) / EIXOS) * 0.05;
    }
    this.rot = this.passos();
    yield;
    this.pronto = this.vem(9);
  }
  private g1em(t: number): Ponto {
    const s = this.saida.em(t).d;
    const p = this.saida.ao(s + this.D1 + 9 * (1 - ss(31.2, T.engata, t)));
    const re = p.d - this.D1 - 9;
    return { ...p, d: re };
  }
  private passos(): Roteiro[] {
    this.poeVit(-1);
    const [e0, e1, e2] = [0, 1, 2].map((i) => this.engate(i, N));
    const [f0, f1, f2] = [0, 1, 2].map((i) => this.engate(i, 0));
    const p1 = this.g1em(0);
    this.poe(this.g1.root, p1.u, p1.w, p1.r, 5);
    const p2 = this.vai2.em(0);
    this.poe(this.g2.root, p2.u, p2.w, p2.r, 5);
    this.g1.poe(0.56, 0, 1, 1.45);
    this.g2.poe(0.56, 0, 1, 1.45);
    this.raiz.updateMatrixWorld(true);
    const a = this.lugar(this.g1.ponta(1, new THREE.Vector3()));
    const b = this.lugar(this.g2.ponta(1, new THREE.Vector3()));
    const vira = (de: [number, number], para: [number, number]) => Math.atan2(para[1] - de[1], para[0] - de[0]);
    const ao = (e: [number, number], du: number, dw: number): [number, number, number] => { const q: [number, number] = [e[0] + du, e[1] + dw]; return [q[0], q[1], vira(q, e)]; };
    const s0 = ao(e0, -0.6, -0.25);
    const s1 = ao(e1, -0.65, 0.2);
    const s2 = ao(e2, 0.65, 0);
    const x0 = ao(f0, -0.75, 0.3);
    const x1 = ao(f1, -1.1, 1.1);
    const x2 = ao(f2, 1.1, 0.4);
    const peg = (q: [number, number], dw: number): [number, number, number] => ao(q, 0, dw);
    const [a0, a1, b2] = [peg(a, -0.7), peg(a, 0.75), peg(b, 0.7)];
    const base = roteiros([]);
    const cedo = (r: Roteiro) => new Roteiro(r.l.map(([t, ...q]): Passo => [t < 0 ? t : t - CEDO, ...q]));
    const leva = (k: number, fim: Passo[]): Passo[] => {
      const l: Passo[] = [[-60, -15 - k, 6.6, 'cintura', PI]];
      const vis = new Set<number>();
      for (const c of this.carga) {
        if (c.quem !== 6 + k || vis.has(c.t0)) continue;
        vis.add(c.t0);
        const [u, w] = c.de;
        const [pu, pw] = c.para;
        l.push([c.t0 - 2.3, l[l.length - 1][1], l[l.length - 1][2], 'parado'], [c.t0, u, w - 0.55, 'abaixa', N], [c.t0 + 0.4, u, w - 0.55, 'carrega'], [c.t0 + 2.9, pu, pw - 0.7, 'abaixa', N], [c.t0 + 3.2, pu, pw - 0.7, 'parado']);
      }
      return [...l, ...fim];
    };
    const olha = (t: number, u: number, w: number, faz: Faz = 'cintura'): Passo[] => [[t, u, w, faz, -N * 0.6], [FIM, u, w, faz, -N * 0.6]];
    return [
      new Roteiro([[-60, ...a0.slice(0, 2) as [number, number], 'parado', a0[2]], [1.2, a0[0], a0[1], 'prende', a0[2]], [PEGOU[0] + 0.2, a0[0], a0[1], 'cabo'], [PRENDE[0] - 1.4, s0[0], s0[1], 'prende', s0[2]], [PRENDE[0] + 0.6, s0[0], s0[1], 'parado'], [12.4, -14.5, -6.4, 'cintura', 0.5], [27.8, -14.5, -6.4, 'parado'], [29.4, x0[0], x0[1], 'prende', x0[2]], [LARGAM[0] + 0.3, x0[0], x0[1], 'parado'], [33, -10, 3.4, 'parado'], [35.6, 4, 6.2, 'cintura', -2.4], [40.4, 4, 6.2, 'parado'], [42, -6, 2.6, 'varre', 0.15], [47.6, 4.4, 3.4, 'parado'], ...olha(49.5, 5.5, 6.6)]),
      new Roteiro([[-60, b2[0], b2[1], 'parado', b2[2]], [1.2, b2[0], b2[1], 'prende', b2[2]], [PEGOU[2] + 0.2, b2[0], b2[1], 'cabo'], [PRENDE[2] - 1.4, s2[0], s2[1], 'prende', s2[2]], [PRENDE[2] + 0.6, s2[0], s2[1], 'parado'], [12.4, 12, 5.9, 'cintura', PI], [27.8, 12, 5.9, 'parado'], [29.6, x2[0], x2[1], 'alto', x2[2]], [LARGAM[2] + 0.3, x2[0], x2[1], 'parado'], ...olha(33.2, 10.5, 6.4)]),
      new Roteiro([[-60, a1[0], a1[1], 'parado', a1[2]], [1.6, a1[0], a1[1], 'prende', a1[2]], [PEGOU[1] + 0.2, a1[0], a1[1], 'cabo'], [PRENDE[1] - 1.4, s1[0], s1[1], 'prende', s1[2]], [PRENDE[1] + 0.6, s1[0], s1[1], 'parado'], [13, -18, 6.4, 'cintura', 0.3], [27.8, -18, 6.4, 'parado'], [30, x1[0], x1[1], 'prende', x1[2]], [LARGAM[1] + 0.3, x1[0], x1[1], 'parado'], [34, 3, 7.6, 'chama', PI], [47, 3, 7.6, 'cintura', PI], [FIM, 3, 7.6, 'cintura', PI]]),
      cedo(base[3]), cedo(base[4]), cedo(base[5]),
      new Roteiro(leva(0, olha(29.4, -28.6, 5.9))), new Roteiro(leva(1, olha(30, -30, 6.3))), new Roteiro(leva(2, olha(30.6, -22, 6.1))),
    ];
  }
  /** carreta e cavalo no lugar deste instante; devolve o pino e o rumo dela */
  private poeVit(t: number): Ponto {
    const p = this.saida.em(t);
    const k = Math.min(this.rumo.length - 2, p.d * 4);
    const i = Math.floor(k);
    const a = this.rumo.length ? lerp(this.rumo[i], this.rumo[i + 1], k - i) : A0;
    const v = { ...p, r: a };
    this.leva(this.vit, v, 3);
    this.pecas[0].articula(a - p.r);
    return v;
  }
  override andando(t: number, i: number): [number, number, number] {
    const p = this.saida.em(t);
    if (i === this.duros.length - 1) { const g = this.g1em(t); return [g.u + 1, g.w, g.r]; }
    const a = this.rumo[Math.min(this.rumo.length - 1, Math.floor(p.d * 4))];
    const [u, w] = deCar(0, -4.8, p.u, p.w, a);
    return [u, w, a];
  }

  override em(t: number, cam: THREE.Vector3, rel = t): void {
    if (!this.lc.length || !this.rot.length) return;
    const { g1, g2 } = this;
    this.lamps.begin();
    this.sombra.begin();
    const p1 = this.g1em(t);
    const p2 = this.vai2.em(t);
    this.leva(g1.root, p1, 5);
    this.leva(g2.root, p2, 5);
    g1.roda(p1.d, p1.c);
    g2.roda(p2.d, p2.c);
    const carga = ss(T.tenso, 15.4, t) * (1 - ss(T.bate - 1.6, T.bate, t));
    const freia = ss(22.8, 24.8, t) * (1 - ss(T.bate - 0.1, T.bate + 0.8, t));
    const reboca = ss(T.engata, T.sai, t);
    const treme = (k: number) => k * (Math.sin(t * 43) + Math.sin(t * 71 + 1)) * 0.0016;
    const arma = 1 - ss(31, 32.6, t);
    g1.poe(0.06 + 0.5 * arma + 0.44 * ss(T.engata - 1.4, T.engata + 0.2, t) - 0.018 * carga + treme(carga), 0, arma, 1 + 0.45 * arma);
    const arma2 = 1 - ss(33.2, 35.4, t);
    g2.poe(0.06 + 0.5 * arma2 - 0.014 * freia + treme(freia), 0, arma2, 1 + 0.45 * arma2);
    this.ambar(g1, rel, p1, cam);
    this.ambar(g2, rel + 0.31, p2, cam);

    // ---- a carreta ----
    const q = this.pecas[0];
    const th = t < T.puxa ? 90 : t > T.bate ? 0 : angulo(30.5 + ((t - T.puxa) / (T.bate - T.puxa)) * 14.9);
    const tau = t - T.bate;
    const vivo = tau > 0 && tau < 7;
    const pula = vivo ? 2 * Math.exp(-tau * 2.6) * Math.abs(Math.sin(tau * 6.2)) : 0;
    const a = Math.min(90, th + pula) * G - (th > 80 && t > T.puxa ? Math.abs(treme(carga)) : 0);
    const phi = vivo ? -0.08 * Math.exp(-tau * 0.85) * Math.sin(tau * 5.4) : 0;
    const afunda = vivo ? -0.1 * Math.exp(-tau * 1.5) * Math.abs(Math.sin(tau * 5.4 + 0.5)) : 0;
    const vp = this.poeVit(t);
    q.pose(a);
    q.cavalo.parent!.rotation.x = -0.068 * reboca;
    for (const l of this.massa) for (const m of l) (m.rotation.z = m.userData.rz + phi), (m.position.y = m.userData.y + afunda);
    const kd = ss(52 * G, 14 * G, a > N ? N : 66 * G - a);
    q.dentro.rotation.z = phi + kd * N;
    q.dentro.position.set(2.5 * kd, 2.56 * kd + afunda, 0);
    this.rodas.forEach((l, i) => l.forEach((r, j) => (r.children[0].rotation.x = i && r.position.z > 3 && reboca > 0.1 ? 0.4 : vp.d / 0.52 + j)));
    this.vit.updateMatrixWorld(true);
    if (this.vit.visible) {
      const [s, c] = [Math.sin(a), Math.cos(a)];
      const m = deCar(SEMI_X * s, -4.8, vp.u, vp.w, vp.r);
      this.sombreia(m[0], m[1], vp.r, 2.5 * c + 2.8 * s, 11.4, 4 * c + 2.5 * s);
      const cr = this.saida.em(t).r;
      const pino = deCar(SEMI_X * s, 0, vp.u, vp.w, vp.r);
      const k = deCar(-1 * s, 2.6 + 1.7 * s, pino[0], pino[1], cr);
      this.sombreia(k[0], k[1], cr, 2.4 * c + 3 * s, 6.4, 3.6 * c + 2.4 * s);
    }

    // ---- cabos e gente ----
    const mundo = (i: number, out: THREE.Vector3, x?: number, y?: number) => {
      const e = i === 0 ? q.engatesCavalo.frente : i === 1 ? q.engates.tras : q.engates.teto;
      return out.set(x ?? e.x, y ?? e.y, e.z).applyMatrix4((i ? q.carreta : q.cavalo).matrixWorld);
    };
    const R = [g1.ponta(-1, new THREE.Vector3()), g1.ponta(1, new THREE.Vector3()), g2.ponta(1, new THREE.Vector3())];
    const mord = [0, 1, 2].map((i) => mundo(i, new THREE.Vector3()));
    const CL = [0.8, 1.1, 0.55];
    const quem = [0, 2, 1];
    const folga = [0, 1, 2].map((i) => {
      const espera = 1 - ss(i < 2 ? T.tenso : 11, i < 2 ? T.puxa : 12.6, t);
      const solta = ss(T.bate + 0.3, T.bate + 2, t);
      return Math.max(0, Math.max(espera, solta * 0.6) * (i < 2 ? 1.5 : 0.8) + (i < 2 ? ss(T.bate - 1.2, T.bate, t) * 0.5 * (1 - solta) : 0));
    });
    const elo = mord.map((m, i) => {
      const o = _v.subVectors(R[i], m).normalize().multiplyScalar(CL[i]).add(m).clone();
      o.y = Math.max(this.chao(o.x, o.z) + 0.12, o.y - Math.min(0.45, folga[i] * 0.4));
      if (i === 1) o.lerp(mundo(1, _v, 1.5, 0.9), ss(66 * G, 40 * G, a));
      return o;
    });
    const tc = t + CEDO;
    this.gente.forEach((h, i) => {
      if (!h) return;
      const e = this.rot[i].em(t);
      h.raiz.visible = e.dentro;
      if (!e.dentro) return;
      if (e.faz === 'carona') return this.carona(h, tc, cam);
      this.poe(h.raiz, e.u, e.w, e.r);
      const c = quem.indexOf(i);
      const mao = e.faz === 'prende' && c >= 0 ? (t < PRENDE[c] - 1.5 ? this.ganchoSolto(R[c], t) : elo[c]) : undefined;
      h.faz({ faz: e.faz, d: e.d, v: e.v, t, mao }, cam);
      this.sombra.push(0, h.raiz.position.x, h.raiz.position.y, h.raiz.position.z, 0, 0.7, 0.7, 0.8);
    });
    this.cor.begin();
    for (let i = 0; i < 3; i++) {
      const h = this.gente[quem[i]];
      const dono = i < 2 ? g1 : g2;
      const g = this.ganchos[i];
      const ativo = t > LARGA[i] && t < LARGAM[i] + 1.8;
      this.cabos[i].mesh.visible = g.visible = dono.root.visible && (i === 2 || t < T.engata - 0.1);
      if (!g.visible) continue;
      const repouso = new THREE.Vector3().copy(R[i]);
      repouso.y -= 0.35;
      const fim = new THREE.Vector3().copy(repouso);
      let f = 0.02;
      if (ativo) {
        const naMao = () => _v.setFromMatrixPosition(h!.p.bone.handL.matrixWorld);
        if (t < PEGOU[i]) fim.lerpVectors(repouso, this.ganchoSolto(R[i], t), ss(LARGA[i], LARGA[i] + 1.3, t));
        else if (t < PRENDE[i] - 0.4) {
          fim.copy(h ? naMao() : elo[i]);
          f = 0.05 + 0.32 * R[i].distanceTo(fim) * ss(PEGOU[i], PEGOU[i] + 0.8, t);
        } else if (t < LARGAM[i]) {
          const k = ss(PRENDE[i] - 0.4, PRENDE[i], t);
          fim.copy(h && k < 1 ? naMao().lerp(elo[i], k) : elo[i]);
          f = lerp(0.05 + 0.32 * R[i].distanceTo(fim), 0.02 + folga[i] * 1.2, ss(PRENDE[i], PRENDE[i] + 1.4, t));
          if (t > PRENDE[i] + 1.4) f = Math.max(folga[i] * 1.2, 0.012) + (folga[i] < 0.05 ? Math.abs(treme(i < 2 ? carga : freia)) * 2 : 0);
          if (t > PRENDE[i] - 0.1) this.cor.poe(elo[i], mord[i], folga[i] * 0.12, this.chao(mord[i].x, mord[i].z));
        } else {
          const k = ss(LARGAM[i], LARGAM[i] + 1.7, t);
          fim.lerpVectors(elo[i], repouso, k);
          fim.y = Math.max(fim.y, this.chao(fim.x, fim.z) + 0.1);
          f = 0.6 * (1 - k) * Math.sin(k * PI) + 0.02;
        }
      }
      this.cabos[i].poe(R[i], fim, f, this.chao, cam);
      const dir = _v.subVectors(R[i], fim);
      if (ativo && t > PRENDE[i] && t < LARGAM[i]) dir.normalize();
      else dir.set(0, 1, 0);
      g.quaternion.setFromUnitVectors(_w.set(0, 1, 0), dir);
      g.position.copy(fim).addScaledVector(dir, 0.3);
    }
    for (const i of [3, 4]) {
      const s = i === 3 ? 1 : -1;
      const on = t > T.engata - 0.1 && g1.root.visible;
      this.cabos[i].mesh.visible = on;
      if (!on) continue;
      const e = new THREE.Vector3(s * 0.42, 0.7, 5.6).applyMatrix4(q.cavalo.matrixWorld);
      const r = g1.ponta(s, new THREE.Vector3());
      const k = new THREE.Vector3().lerpVectors(e, r, 0.3);
      this.cor.poe(e, k, 0, -1e9, 1.1);
      this.cabos[i].poe(r, k, 0.35 * (1 - ss(T.engata, T.engata + 0.8, t)), this.chao, cam);
    }
    this.cor.end();
    const alto = this.gente[1];
    this.vara.visible = !!alto && t > 29.8 && t < LARGAM[2] + 0.2;
    if (alto && this.vara.visible) estica(this.vara, this.raiz.worldToLocal(_x.copy(alto.pega)), this.raiz.worldToLocal(new THREE.Vector3().copy(elo[2])));

    // ---- carga para o acostamento ----
    this.vol.forEach((v, i) => {
      const c = this.carga[i];
      const h = this.gente[c.quem];
      v.m.visible = true;
      this.ponto(c.de[0], c.de[1], 0.004, v.m.position);
      if (t > c.t0) {
        const chega = ss(c.t0 + 2.85, c.t0 + 3.15, t);
        if (h && chega < 1) {
          _v.copy(h.pega).addScaledVector(_s.set(Math.sin(h.raiz.rotation.y), 0, Math.cos(h.raiz.rotation.y)), 0.22);
          _v.y += c.alto - 0.2;
          v.m.position.lerp(_v, ss(c.t0, c.t0 + 0.35, t));
        }
        v.m.position.lerp(this.ponto(c.para[0], c.para[1], c.y, _w), h ? chega : ss(c.t0, c.t0 + 3, t));
      }
      v.m.rotation.set(0, c.r, 0);
    });
    const varre = this.gente[0];
    this.vass.visible = !!varre && t > 41.8 && t < 47.7;
    if (this.vass.visible && varre) {
      const hR = _v.setFromMatrixPosition(varre.p.bone.handR.matrixWorld);
      const hL = _w.setFromMatrixPosition(varre.p.bone.handL.matrixWorld);
      const eixo = _x.subVectors(hR, hL).normalize();
      if (eixo.y < 0.35) eixo.setY(0.35).normalize();
      this.vass.position.copy(hL).addScaledVector(eixo, -(hL.y - this.chao(hL.x, hL.z) - 0.02) / eixo.y);
      this.vass.quaternion.setFromUnitVectors(_s.set(0, 1, 0), eixo);
    }
    this.lc.forEach((c, i) => {
      if (t < c.t) return this.cacos.setMatrixAt(i, ZERO);
      const voo = sat((t - c.t) / 0.7);
      const tv = 42.2 + sat((c.u + 9) / 15) * 4.6 + acaso(i, 8) * 0.5;
      const k = ss(tv, tv + 1.7, t);
      const y = c.t > 0 ? 4 * c.h * voo * (1 - voo) : 0;
      this.ponto(lerp(c.u, 6.4 + (acaso(i, 9) - 0.5), k), lerp(c.w, 6.4 + (acaso(i, 10) - 0.5) * 0.5, k), y + k * acaso(i, 11) * 0.12 + 0.004, _v);
      _m.compose(_v, _q.setFromEuler(_e.set(y ? voo * 9 + c.r : 0, c.r + k * 3, y ? voo * 7 : 0)), _s.setScalar(c.k));
      this.cacos.setMatrixAt(i, _m);
    });
    this.cacos.instanceMatrix.needsUpdate = true;

    const ab = this.amb.car.root;
    this.poe(ab, -41, -5.1, -PI + 0.06, 1.5);
    if (t < LIVRE + 4) this.amb.pisca(rel + 0.2, ab, this.lamps, cam);
    this.sombreia(-41, -5.1, -PI, 1.9, 5.2, 2.4);
    this.recolhe(tc, rel, cam);
    this.lamps.end();
    this.sombra.end();
    this.efeitos(t, carga, freia);
    this.ant = t;
  }
  protected override efeitos(t: number, carga: number, freia: number): void {
    const { fx } = this.o;
    const [f1, f2, vapor] = this.fumo;
    if (f1) {
      const sai = (e: typeof f1, g: GuinchoPesado, k: number) => { e.pos.copy(_v.set(-1.05, 3.5, 3.0).applyMatrix4(g.root.matrixWorld)); e.rate = g.root.visible ? k : 0; };
      sai(f1, this.g1, 2 + 16 * carga + (t > T.sai && t < 46 ? 12 : 0));
      sai(f2, this.g2, 1 + 7 * freia);
      this.ponto(-6, -2.6, 1.6, vapor.pos);
      vapor.rate = t < 14 ? 5 : 0;
    }
    const passou = (q: number) => t >= q && this.ant < q && t - this.ant < 3;
    if (fx && passou(T.bate)) for (let z = -10; z <= 1; z += 1.1) for (const x of [-1, 1]) { const [u, w] = deCar(x, z, P0[0], P0[1], A0); fx.burst('dust', this.ponto(u, w, 0.15, _v), { count: 7, size: 2.4, speed: 2.6, life: 1.5, radius: 0.5, color: 0xb8ab98 }); }
    if (fx) for (const q of [15.4, 17.5, 19.5, 21.5]) if (passou(q)) for (let z = -9; z <= 0; z += 1.8) { const [u, w] = deCar(-3, z, P0[0], P0[1], A0); fx.burst('dust', this.ponto(u, w, 0.1, _v), { count: 3, size: 1.5, life: 1.2, color: 0xb8ab98 }); }
    if (ouvem.size) for (const e of SONS) if (passou(e.t)) { const q = { nome: e.nome, forca: e.forca, em: this.ponto(e.u, e.w, 0.8, new THREE.Vector3()), dura: e.dura }; ouvem.forEach((g) => g(q)); }
  }
}
