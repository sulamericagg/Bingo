/* ============================================================
 *  COMBOIO — os caminhões dos amigos na mesma estrada: desenho, nome, luzes, contato e fantasma.
 *  Cada aparelho dirige o próprio caminhão; aqui só chegam posições na estrada (s, lado, rumo).
 *  Fantasma (atravessa): perto da base e da chegada, parado há muito tempo, em pausa ou com a rede ruim.
 *  Só volta a ser sólido quando ninguém está por cima. O contato nunca arremessa: mexe pouco e tem teto.
 *  Quem está perto aparece inteiro; mais longe entram versões leves (frota.ts), e quando o quadro aperta são elas que
 *  crescem — nunca o mapa que piora.
 * ============================================================ */
import * as THREE from 'three';
import { Lamps } from '../../3d/road/lamps';
import type { Road } from '../../3d/road/road';
import type { Body } from '../../3d/road/traffic';
import { comNivel } from '../../3d/model/level';
import { cartSus, type TruckLook } from '../../3d/vehicle/custom/look';
import { readSkin } from '../../3d/vehicle/skin/data';
import type { Rig } from '../../3d/vehicle/rig';
import { Track } from '../../net/smooth';
import { medidas } from './body';
import type { Cargo } from './freight';
import { Frota, type Modelo, type Solto } from './frota';
import { montaPerto, type Perto } from './perto';

const FW = 0.35;
/** até onde vale o fantasma da saída, e a distância da chegada */
export const BASE = 420;
export const F = { lamp: 1, brake: 2, left: 4, right: 8, back: 16, cart: 32, ghost: 64, moving: 128 } as const;
/** folga lateral entre dois conjuntos */
const WIDE = 2.5;
const O = [0, 0, 0, 0, 0];
const _p = new THREE.Vector3();
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** quem está assim é fantasma para todo mundo (cada um decide de si e avisa) */
export class Shy {
  private still = 0;
  step(dt: number, s: number, v: number, L: number, paused: boolean): boolean {
    this.still = Math.abs(v) < 0.6 ? this.still + dt : 0;
    return paused || s < BASE || s > L - 300 || this.still > 8;
  }
}

/** quanto se vê de cada caminhão: 0 nada, 1 longe, 2 médio, 3 perto */
export type Nivel = 0 | 1 | 2 | 3;
/** orçamento: quantos de perto, até onde, e até onde vai o médio (m). O primeiro é o cheio; os outros entram quando o quadro aperta */
export const FOLGA = [
  { n: 3, perto: 45, medio: 160 },
  { n: 2, perto: 38, medio: 120 },
  { n: 1, perto: 30, medio: 80 },
  { n: 1, perto: 20, medio: 45 },
] as const;
/** daqui para lá a batida não conta (m): a posição de quem está longe chega com menos frequência */
const TOCA = 200;

export class Mate {
  readonly track = new Track(4);
  look: TruckLook | null = null;
  flags: number = F.ghost;
  /** frete em que está (só aparece quem está na mesma estrada) */
  job = 0;
  /** atravessa agora? */
  ghost = true;
  /** 0 fantasma … 1 inteiro (desenho) */
  k = 0;
  len = 10.5;
  cargo: Cargo = 'graos';
  /** na tela agora, e em que nível */
  visto = false;
  nivel: Nivel = 0;
  quer: Nivel = 1;
  /** distância até a câmera */
  d = 1e9;
  /** onde estão o caminhão, a carreta e o carro de alerta */
  readonly a = new THREE.Object3D();
  readonly b = new THREE.Object3D();
  readonly c = new THREE.Object3D();
  spin = 0;
  linha = -1;
  private longe: Modelo | null = null;
  private medio: Modelo | null = null;
  private carreta: Modelo | null = null;
  private alerta: Modelo | null = null;
  private solL: Solto[] = [];
  private solM: Solto[] = [];
  private solC: Solto[] = [];
  perto: Perto | null = null;
  /** o de perto já pode aparecer (material compilado) */
  pronto = false;
  private obras: { p: number; g: Generator<void, void> }[] = [];
  private pedindo: Nivel = 0;
  private sus: [number, number] = [0, 0];
  private med: ReturnType<typeof medidas> = { len: 10.5, rear: -1.72, lamp: 1.12, min: -0.09, wide: false, body: null };
  private yaw = 0;
  private vs = -1;
  private vl = 0;
  private vt = 0;
  readonly parts: Body[] = [0, 1].map(() => ({ s: 0, lat: 0, v: 0, fore: 0, aft: 0 }));
  constructor(
    readonly id: string,
    public name: string,
  ) {}
  /** veste o amigo com o caminhão dele e a carga do frete. Nada é montado aqui: as obras andam aos poucos, quadro a quadro */
  build(cx: Cena, look: TruckLook, cargo: Cargo): void {
    this.drop();
    this.cx = cx;
    this.look = look;
    this.cargo = cargo;
    const q = (this.med = medidas(look, cargo));
    this.len = q.len;
    const [f, r] = cartSus(look);
    this.sus = q.body ? [0, 0] : [Math.max(-0.5, f), Math.max(q.min, r)];
    this.vs = -1;
    this.obras.push({ p: 0, g: this.fazLonge(cx, look) });
  }
  private cx: Cena | null = null;
  private *fazLonge(cx: Cena, look: TruckLook): Generator<void, void> {
    // sala cheia de gente que acabou de cair: espera vagar
    while ((this.linha = cx.frota.vaga()) < 0) yield;
    cx.frota.cor(this.linha, look);
    if (!this.med.body) {
      this.carreta = cx.frota.carreta(this.cargo, this.sus);
      yield;
    }
    const m = cx.frota.caminhao(look, this.cargo, true);
    this.longe = m;
    if (this.med.wide) {
      yield;
      this.alerta = cx.frota.alerta();
    }
    const k = readSkin(look.skin);
    if (!Object.keys(k.s).length) return;
    yield;
    const c = this.carreta ? (k.full ? this.carreta.inteira : this.carreta.lugares) : [];
    cx.frota.pinta(this.linha, k, [...c, ...m.lugares]);
    // o para-barro da carreta é o que aparece; o do caminhão fica embaixo dela
    this.solL = cx.frota.soltos(k, this.linha, m.lugares);
    this.solC = cx.frota.soltos(k, this.linha, c);
  }
  private *fazMedio(cx: Cena): Generator<void, void> {
    const m = cx.frota.caminhao(this.look!, this.cargo, false);
    this.solM = cx.frota.soltos(readSkin(this.look!.skin), this.linha, m.lugares);
    this.medio = m;
  }
  private *fazPerto(cx: Cena): Generator<void, void> {
    const p = yield* montaPerto(this.look!, this.cargo, this.sus, this.med.wide);
    p.show(false);
    p.visto = cx.agora();
    this.perto = p;
    this.pronto = false;
    yield;
    cx.scene.add(...p.raizes);
    void cx.compila(p.raizes).then(() => this.perto === p && (this.pronto = true));
  }
  /** pede o que falta para o nível que ele quer; devolve a próxima obra deste caminhão */
  obra(): { p: number; g: Generator<void, void> } | null {
    if (this.longe && !this.obras.length && this.cx) {
      const cx = this.cx;
      if (this.quer >= 2 && !this.medio) this.obras.push({ p: 2, g: this.fazMedio(cx) });
      else if (this.quer === 3 && !this.perto && this.pedindo !== 3) (this.pedindo = 3), this.obras.push({ p: 3, g: this.fazPerto(cx) });
    }
    return this.obras[0] ?? null;
  }
  /** a obra da frente acabou */
  feita(): void {
    this.obras.shift();
    if (this.pedindo === 3 && this.perto) this.pedindo = 0;
  }
  /** solta o modelo de perto (o de média distância assume) */
  soltaPerto(): void {
    this.perto?.dispose();
    this.perto = null;
    this.pronto = false;
  }
  soltaMedio(): void {
    if (!this.medio || !this.cx) return;
    this.cx.frota.larga(this.medio);
    this.medio = null;
  }
  get on(): boolean {
    return this.track.ready && !!this.longe;
  }
  show(on: boolean): void {
    this.visto = on;
    if (on) return;
    this.nivel = 0;
    this.perto?.show(false);
  }
  /** posição de desenho a partir da estrada */
  pose(road: Road, dt: number, far: number, lamps: Lamps, cam: THREE.Camera, beat: boolean, agora: number): void {
    const { track: t, len: LEN, a: r, b: c, med } = this;
    const frota = this.cx!.frota;
    // o nível pedido vale quando a peça está pronta; até lá fica o de baixo
    const n = (this.nivel = this.quer === 3 && this.perto && this.pronto ? 3 : this.quer >= 2 && this.medio ? 2 : 1);
    const P = n === 3 ? this.perto : null;
    this.perto?.show(!!P);
    const [lat, rel, art, steer] = t.x;
    road.sample(t.s, O);
    const h = O[3];
    const x = O[0] + Math.cos(h) * lat;
    const z = O[2] - Math.sin(h) * lat;
    const y = road.ground(t.s, lat, O[1]);
    const yaw = h + rel;
    // volta inteira some: o número não cresce até tremer
    this.spin = (this.spin + (t.v / 0.52) * dt) % (Math.PI * 2);
    r.position.set(x, y, z);
    r.rotation.set(-Math.atan(road.grade(t.s)) * Math.cos(rel), yaw, 0, 'YXZ');
    r.updateMatrix();
    const vol = -steer * (0.62 / (1 + Math.max(0, t.v) * 0.09));
    const ty = yaw + art;
    const px = x + Math.sin(yaw) * FW;
    const pz = z + Math.cos(yaw) * FW;
    const hook = !!(this.flags & F.cart);
    if (hook) {
      road.sample(Math.max(0, t.s - LEN), O);
      const cy = road.ground(t.s - LEN, lat, O[1]);
      c.position.set(px - Math.sin(ty) * LEN, cy, pz - Math.cos(ty) * LEN);
      c.rotation.set(-Math.asin(Math.max(-0.4, Math.min(0.4, (y - cy) / LEN))), ty, 0, 'YXZ');
      c.updateMatrix();
    }
    if (P) {
      P.visto = agora;
      P.giro.value.set(this.spin, vol);
      P.pal.skins.sway(dt, t.v);
      P.skins?.sway(dt, t.v);
      for (const [o, q] of [[P.pal.root, r], [P.cart.cart.root, c]] as const) o.position.copy(q.position), o.quaternion.copy(q.quaternion);
      // mangueiras: ligam uma vez; o balanço é só de perto
      const { hoses } = P.pal;
      const { cart, rake } = P.cart;
      if (hook && cart.glad && (hoses?.parked || this.d < 60)) {
        const ay = dt > 0 ? wrap(yaw - this.yaw) * (t.v / Math.max(dt, 1e-3)) : 0;
        hoses?.pull(rake.stance, cart.glad, dt, 0, Math.max(-4, Math.min(4, ay)), t.v);
      } else if (!hook) hoses?.park();
    } else {
      const m = n === 2 ? this.medio! : this.longe!;
      frota.put(m, r.matrix, this.linha, this.spin, vol);
      frota.adesivos(n === 2 ? this.solM : this.solL, r.matrix);
      if (this.carreta) {
        frota.put(this.carreta, c.matrix, this.linha, this.spin, 0);
        frota.adesivos(this.solC, c.matrix);
      }
    }
    this.yaw = yaw;
    if (this.alerta) this.trail(road, dt, lat, P);
    const f = this.flags;
    const cp = cam.position;
    const back = hook ? c : r;
    const bz = hook ? med.rear : -1.75;
    // a suspensão da carreta sobe ou desce a lanterna junto
    const by = hook ? med.lamp + this.sus[1] + ((this.sus[0] - this.sus[1]) * med.rear) / LEN : 0.9;
    for (const s of [1, -1]) {
      const on = beat && f & (s > 0 ? F.left : F.right) ? 1 : 0;
      lamps.put(back, s * 1.0, by, bz, f & F.brake ? 0.62 : 0.34, 0xff2a14, f & F.brake ? 1 : f & F.lamp ? 0.5 : 0, true, cp);
      lamps.put(back, s * 0.82, by, bz, 0.55, 0xff9a1c, on, true, cp);
      if (f & F.back) lamps.put(back, s * 0.66, by, bz, 0.4, 0xffffff, 0.9, true, cp);
      lamps.put(r, s * 1.2, 0.9, 5.62, 0.55, 0xff9a1c, on, false, cp);
      if (f & F.lamp) lamps.put(r, s * 0.95, 1, 5.95, 0.7, 0xfff2cf, 1, false, cp);
    }
    _p.set(x + Math.sin(yaw) * 3.4, y + 5.2, z + Math.cos(yaw) * 3.4);
    const d = _p.distanceTo(cp);
    // o nome fica do mesmo tamanho na tela, e some bem de perto e muito longe
    frota.nome(this.linha, this.name, _p, Math.max(1, Math.min(far, d) * 0.075), Math.min(1, Math.max(0, (d - 6) / 8)) * (this.ghost ? 0.75 : 1));
  }
  /** o furgão vem atrás pelo mesmo caminho, com folga que cresce com a velocidade */
  private trail(road: Road, dt: number, lat: number, P: Perto | null): void {
    const t = this.track;
    const v = Math.max(0, t.v);
    const want = t.s - this.len - 11 - v * 0.9;
    // chegou agora ou voltou de uma queda: aparece no lugar; no resto só anda para a frente
    if (this.vs < 0 || Math.abs(want - this.vs) > 60) (this.vs = want), (this.vl = lat);
    const go = Math.max(0, Math.min(1, dt * 1.6) * (want - this.vs));
    this.vs += go;
    const l0 = this.vl;
    this.vl += (lat - l0) * Math.min(1, go / 12);
    road.sample(this.vs, O);
    const y = road.ground(this.vs, this.vl, O[1]);
    const r = this.c;
    r.position.set(O[0] + Math.cos(O[3]) * this.vl, y, O[2] - Math.sin(O[3]) * this.vl);
    r.rotation.set(-Math.atan(road.grade(this.vs)), O[3] + (go > 0.001 ? Math.atan((this.vl - l0) / go) : 0), 0, 'YXZ');
    this.vt += dt;
    const van = P?.van;
    if (!van) {
      r.updateMatrix();
      return this.cx!.frota.put(this.alerta!, r.matrix, this.linha, 0, 0);
    }
    van.root.position.copy(r.position);
    van.root.quaternion.copy(r.quaternion);
    for (const w of van.wheels) w.rotation.x += go / van.r;
    van.seta('dois');
    van.tick(this.vt, this.flags & F.lamp ? 1 : 0);
  }
  drop(): void {
    this.obras.length = 0;
    this.pedindo = 0;
    this.soltaPerto();
    const f = this.cx?.frota;
    if (!f) return;
    for (const m of [this.longe, this.medio, this.carreta, this.alerta]) f.larga(m);
    this.longe = this.medio = this.carreta = this.alerta = null;
    this.solL = this.solM = this.solC = [];
    f.solta(this.linha);
    this.linha = -1;
    this.cx = null;
  }
}
/** o que um caminhão precisa da cena para se montar */
export interface Cena {
  scene: THREE.Object3D;
  frota: Frota;
  agora(): number;
  compila(o: THREE.Object3D[]): Promise<unknown>;
}

export class Mates {
  readonly all = new Map<string, Mate>();
  private lamps: Lamps;
  private near: Mate[] = [];
  private shy = new Shy();
  private time = 0;
  /** eu sou fantasma agora (mandado para todos) */
  ghost = true;
  paused = false;
  /** quantos toques sólidos já houve, e o maior tranco (testes) */
  hits = 0;
  kick = 0;
  readonly cx: Cena;
  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    cam: THREE.Camera,
  ) {
    this.lamps = new Lamps(scene, 230);
    const frota = new Frota(scene, renderer, cam);
    this.cx = { scene, frota, agora: () => this.time, compila: (o) => frota.compila(o, scene) };
  }
  /** monta (ou troca) o caminhão deste amigo */
  veste(m: Mate, look: TruckLook, cargo: Cargo): void {
    m.build(this.cx, look, cargo);
  }
  /* ---------------- orçamento ---------------- */
  /** degrau de FOLGA em uso: 0 = tudo; sobe quando o quadro aperta */
  aperto = 0;
  private lento = 0;
  private bom = 0;
  private espera = 10;
  private subiu = -1e9;
  /** tempo do último quadro (ms) e o que se aceita. Devolve true enquanto os caminhões dos outros ainda têm o que ceder:
   *  nessa hora ninguém mexe na qualidade do mapa */
  mede(ms: number, teto: number): boolean {
    if (ms > 250 || !this.gente) return false;
    const s = ms / 1000;
    if (ms > teto) (this.lento += s), (this.bom = Math.max(0, this.bom - s * 2));
    else (this.lento = Math.max(0, this.lento - s * 0.7)), (this.bom += s);
    const cabe = this.aperto < FOLGA.length - 1;
    if (this.lento > 0.6 && cabe) {
      // subiu há pouco e não aguentou: demora o dobro para tentar de novo
      if (this.time - this.subiu < 12) this.espera = Math.min(80, this.espera * 2);
      this.aperto++;
      this.lento = -0.6;
      this.bom = 0;
    } else if (this.bom > this.espera && this.aperto > 0) {
      this.aperto--;
      this.bom = this.lento = 0;
      this.subiu = this.time;
    }
    return ms > teto && cabe;
  }
  /** quantos amigos estão na tela */
  gente = 0;
  /** metros até o amigo mais próximo na mesma estrada (diz de quanto em quanto tempo mandar a posição) */
  vizinho = 1e9;
  private fila: Mate[] = [];
  /** escolhe o nível de cada um, com folga para não ficar trocando na divisa */
  private niveis(cam: THREE.Camera): void {
    const { n, perto, medio } = FOLGA[this.aperto];
    const L = this.fila;
    L.length = 0;
    for (const m of this.all.values()) {
      if (!m.visto) continue;
      m.d = m.a.position.distanceTo(cam.position);
      L.push(m);
    }
    // quem já está de perto leva 15% de vantagem na fila
    const peso = (m: Mate) => m.d * (m.quer === 3 ? 0.85 : 1);
    L.sort((x, y) => peso(x) - peso(y));
    L.forEach((m, i) => {
      if (i < n && m.d < perto * (m.quer === 3 ? 1.2 : 1)) m.quer = 3;
      else m.quer = m.d < medio * (m.quer >= 2 ? 1.12 : 1) ? 2 : 1;
    });
    let vivos = 0;
    for (const m of L) if (m.perto) vivos++;
    for (let i = L.length - 1; i >= 0; i--) {
      const m = L[i];
      if (m.perto && m.quer < 3 && (this.time - m.perto.visto > 6 || vivos > n + 1)) m.soltaPerto(), vivos--;
      if (m.quer === 1 && m.d > medio * 1.6) m.soltaMedio();
    }
  }
  /** anda um pouco nas obras: primeiro quem ainda não tem nem o de longe. Uma por quadro, ou mais se forem rápidas */
  private obras(): void {
    const t0 = performance.now();
    do {
      let m: Mate | null = null;
      let q: ReturnType<Mate['obra']> = null;
      for (const k of this.all.values()) {
        const o = k.obra();
        if (o && (!q || o.p < q.p || (o.p === q.p && k.d < m!.d))) (q = o), (m = k);
      }
      if (!q || !m) return;
      const { g } = q;
      if (comNivel(1, () => g.next()).done) m.feita();
    } while (performance.now() - t0 < 1.5);
  }
  /** quantos em cada nível, e o degrau do orçamento (testes) */
  conta(): { longe: number; medio: number; perto: number; aperto: number; modelos: number; montados: number } {
    const q = [0, 0, 0, 0];
    let montados = 0;
    for (const m of this.all.values()) (q[m.nivel] += m.visto ? 1 : 0), (montados += m.perto ? 1 : 0);
    return { longe: q[1], medio: q[2], perto: q[3], aperto: this.aperto, modelos: this.cx.frota.guardados, montados };
  }
  get(id: string, name: string): Mate {
    let m = this.all.get(id);
    if (!m) this.all.set(id, (m = new Mate(id, name)));
    return m;
  }
  remove(id: string): void {
    this.all.get(id)?.drop();
    this.all.delete(id);
  }
  /** corpos sólidos dos amigos, para o trânsito respeitar */
  readonly solid: Body[] = [];
  /** começo do quadro: anda os amigos e decide quem é fantasma */
  step(dt: number, rig: Rig, me: Body[], L: number, job: number): void {
    this.time += dt;
    this.ghost = this.shy.step(dt, rig.s, rig.v, L, this.paused);
    this.near.length = this.solid.length = 0;
    this.gente = 0;
    this.vizinho = 1e9;
    const now = performance.now() / 1000;
    for (const m of this.all.values()) {
      const t = m.track;
      t.step(now, dt);
      const here = m.on && m.job === job;
      const dist = Math.abs(t.s - rig.s);
      m.show(here && dist < 900);
      if (m.visto) this.gente++;
      if (t.ready && m.job === job) this.vizinho = Math.min(this.vizinho, dist);
      if (!here) {
        m.ghost = true;
        continue;
      }
      const [lat, rel, art] = t.x;
      const [a, b] = m.parts;
      a.s = t.s;
      b.s = t.s + FW - m.len * Math.cos(rel + art);
      a.lat = lat;
      b.lat = lat - m.len * Math.sin(rel + art);
      a.v = b.v = t.v;
      a.fore = 6.1;
      a.aft = 1.2;
      b.fore = m.len;
      b.aft = 2.2;
      const free = dist < TOCA && !this.ghost && !(m.flags & F.ghost) && t.age < 1.2 && t.lag < 0.6 && !t.volta;
      if (!free) m.ghost = true;
      else if (m.ghost && !me.some((p) => m.parts.some((q) => over(p, q, 1.2)))) m.ghost = false;
      m.k += ((m.ghost ? 0 : 1) - m.k) * Math.min(1, dt * 5);
      if (!m.ghost) {
        this.near.push(m);
        this.solid.push(a, b);
      }
    }
  }
  /** contato em cada passo da física */
  touch(h: number, rig: Rig, me: Body[]): void {
    for (const m of this.near) {
      if (m.ghost) continue;
      for (const q of m.parts) q.s += q.v * h;
      if (Math.abs(m.parts[0].s - rig.s) > 40) continue;
      for (const p of me)
        for (const q of m.parts) {
          const side = WIDE - Math.abs(p.lat - q.lat);
          if (side <= 0) continue;
          const inF = p.fore + q.aft - (q.s - p.s);
          const inB = q.fore + p.aft - (p.s - q.s);
          const deep = Math.min(inF, inB);
          if (deep <= 0) continue;
          const v0 = rig.v;
          if (side < 0.7 && side < deep) {
            // lado com lado: afasta devagar e raspa um pouco
            this.slide(rig, Math.sign(p.lat - q.lat || 1) * Math.min(side, 0.9 * h));
            rig.v += Math.max(-1.5 * h, Math.min(1.5 * h, q.v - rig.v));
          } else if (deep > 3.5) {
            // entrou demais (rede ou quadro perdido): atravessa em vez de empurrar
            m.ghost = true;
          } else if (inF < inB) {
            // encostei atrás: perco velocidade até a dele, sem quicar
            const want = Math.max(0, q.v) - Math.min(0.6, inF);
            if (rig.v > want) rig.v = Math.max(want, rig.v - 28 * h);
          } else if (q.v > rig.v) rig.v = Math.min(q.v, rig.v + 3 * h);
          this.kick = Math.max(this.kick, Math.abs(rig.v - v0) / h);
          this.hits++;
          if (m.ghost) break;
        }
    }
  }
  private slide(rig: Rig, d: number): void {
    const c = Math.cos(rig.tr.yaw) * d;
    const s = Math.sin(rig.tr.yaw) * d;
    for (const u of [rig.tr, ...rig.tl]) {
      u.x += c;
      u.z -= s;
    }
  }
  pose(road: Road, dt: number, cam: THREE.PerspectiveCamera): void {
    const { frota } = this.cx;
    this.niveis(cam);
    this.obras();
    this.lamps.begin();
    frota.begin();
    const beat = this.time % 0.76 < 0.4;
    for (const m of this.all.values()) if (m.visto) m.pose(road, dt, 260, this.lamps, cam, beat, this.time);
    frota.end();
    this.lamps.end();
  }
  dispose(): void {
    for (const m of this.all.values()) m.drop();
    this.all.clear();
    this.cx.frota.dispose();
    this.lamps.mesh.parent?.remove(this.lamps.mesh);
    this.lamps.dispose();
  }
}
const over = (p: Body, q: Body, pad: number): boolean => Math.abs(p.lat - q.lat) < WIDE + 0.15 && q.s - p.s < p.fore + q.aft + pad && p.s - q.s < q.fore + p.aft + pad;
/** campos mandados por quem dirige: [s, v, lado, rumo na estrada, articulação, volante] */
export function sayRig(rig: Rig, road: Road): number[] {
  road.sample(rig.s, O);
  const u = rig.tl[0];
  const n = (v: number, k: number) => Math.round(v * k) / k;
  return [n(rig.s, 100), n(rig.v, 100), n(rig.lat, 100), n(wrap(rig.tr.yaw - O[3]), 1000), n(rig.coupled ? wrap(u.yaw - rig.tr.yaw) : 0, 1000), n(rig.steer, 100)];
}
