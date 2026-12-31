/* ============================================================
 *  OURO TRUCK — a cena de dirigir: caminhão nas molas, carreta, estrada em pedaços só para a frente,
 *  trânsito, céu, chuva no vidro e câmera. Não sabe de menu nem de dinheiro: recebe comandos e conta o que houve.
 * ============================================================ */
import { Solto } from '../../3d/road/escada';
import { precoDe } from './precos';
import { Efeitos } from './efeitos';
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { BlobShadows } from '../../3d/nature';
import { Lamps } from '../../3d/road/lamps';
import { BAY } from '../../3d/road/bay';
import type { Sign } from '../../3d/road/buildings';
import { Places } from '../../3d/road/places';
import { retroU } from '../../3d/road/retro';
import { HALF, type Road } from '../../3d/road/road';
import { TAIL, TailStop } from '../../3d/road/tailstop';
import { Choque, type Pancada } from '../../3d/road/choque';
import { LANE_W, meia, Traffic, type Body, type One } from '../../3d/road/traffic';
import { RoadWorld } from '../../3d/road/world';
import { buildHauler, type Hauler } from '../../3d/vehicle/custom/hauler';
import { pendura } from '../../3d/vehicle/kit/cozinha';
import { cartSus, type TruckLook } from '../../3d/vehicle/custom/look';
import { Driveline } from '../../3d/vehicle/driveline';
import { Feel } from '../../3d/vehicle/feel';
import { kindOf, rideOf, type RideSpec } from '../../3d/vehicle/ride';
import { plate, plateMat, plateText } from '../../3d/model/plates';
import { Dents } from '../../3d/vehicle/dent';
import { Wreck } from '../../3d/vehicle/wreck';
import { SCREEN } from '../garimpo/models/semi';
import { WHEEL_TURN, type Bump, LANE, Rig, type RigInput } from '../../3d/vehicle/rig';
import { Atmos } from '../garimpo/atmos';
import { G } from './glyphs';
import { type Around, drawNav } from './nav';
import { type Alert, Phone } from './phone';
import { Sharp } from './sharp';

import type { Skins } from '../../3d/vehicle/skin/apply';
import { dressCart } from './skin/cart';
import { buildTrem, FOLGA } from './trem';
import { TREM_T } from './freight';
import { buildBody, rides, tintHeap, tonsFor, tripLook } from './body';
import { BED_INFO } from '../../3d/vehicle/kit/bedspec';
import { Amarra } from './amarra';
import { Spill } from './spill';
import { beam, beamU, glowTex } from '../garimpo/rp/sky';
import { setLod } from '../garimpo/kit';
import { Trava } from './trava';
import { motor } from '../garimpo/sound';
import { CARGO, TOWNS, type Job } from './freight';
import { remoto } from './remoto';
import { buildCart, dye, haulOf, type Cart, type Haul, skinOf } from './loads';
import type { Mates } from './mates';
import { mapa } from './mapa';
import type { Trajeto } from './trajeto';
import { type Conjunto, conjunto } from './aquaplana';
import { trovao, tempo } from './buzina';
import { Clima } from './clima';
import { Veu } from './veu';
import { lampU } from '../../3d/road/lamps';
import { limitAt, route, slotLat, START } from './route';
import { Arrows } from '../../3d/road/arrows';
import { setasNoChao, voltas } from './direcao';
import { ambiente, cala, toca } from './som/gravado';
import { Tachas } from '../../3d/road/tachas';
import { disposeGlass, glassCapture } from '../../3d/gfx';
import { Radars } from '../../3d/road/radar';
import type { Box } from '../../3d/road/solids';
import { Descida } from '../../3d/road/passageiros';
import { BackCam } from '../../3d/vehicle/backcam';
import { Tailing } from '../../3d/road/escort';
import { Pilot } from '../../3d/road/pilot';
import { Loader } from '../../3d/vehicle/loader';

const FOG_OF = [0.0155, 0.0115, 0.0085, 0.0058];
const O = [0, 0, 0, 0, 0];
const PR = { s: 0, lat: 0 };
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _m = new THREE.Matrix4();
/** vão de lado entre o caminhão solto e a carreta */
const SIDE = 4.4;
/** a carga cai para fora da curva */
const rigLado = (ay: number): 1 | -1 => (ay > 0 ? -1 : 1);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export type View = 'cabine' | 'fora' | 'longe' | 'patio' | 'carga' | 'descarga';
export class Drive {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.5, 1500);
  readonly truck: Hauler;
  readonly ctl: RigInput = { steer: 0, gas: 0, brake: 0, simple: false, cruise: 0, sel: 1 };
  /** freio de mão, retardador (0 a 3), seta (−1 esquerda, 1 direita), pisca-alerta */
  hand = false;
  ret = 0;
  blink = 0;
  hazard = false;
  /** tanque 0..1 */
  fuel = 1;
  /** espelho na tela: 0 não, 1 esquerdo, 2 direito */
  mirror = 0;
  private rele = false;
  /** o retrovisor do canto só aparece dirigindo */
  espelha = true;
  private lamps: Lamps;
  private turned = 0;
  view: View = 'patio';
  /** vista parada em que a câmera já está (pátio, carga) */
  private still: View | '' = '';
  hour = 8;
  rain = 0;
  /** clima da viagem (clima.ts) e o que ele está fazendo agora: névoa, tempestade, água na pista (0..1) e na roda (mm) */
  clima!: Clima;
  nevoa = 0;
  storm = 0;
  molhado = 0;
  mm = 0;
  /** pneus do caminhão em uso, 0..100 (wear.ts) */
  pneu: number[] = [100, 100, 100, 100, 100, 100];
  /** eixos boiando, e o quanto falta pouco (0..1) */
  boia: Conjunto = { frente: 0, tracao: 0, carreta: 0, perto: 0 };
  /** farol de milha ligado (só se o caminhão tem) */
  milha = false;
  get temMilha(): boolean {
    return !!this.truck.look.milha && this.truck.look.milha !== 'nada';
  }
  private veu: Veu | null = null;
  private climaT = 0;
  sky: Job['sky'] = 'clear';
  /** farol: apagado, aceso (sozinho à noite se `auto`) */
  lamp = false;
  /** farol alto (só com o farol aceso) */
  alto = false;
  auto = true;
  /** câmera de fora do volante (a pé, cozinha, balcão): enquanto existir, manda ela */
  olho: { fov: number; near: number; cam(c: THREE.PerspectiveCamera, dt: number): void } | null = null;
  /** braços do motorista na cabine (posto/bracos.ts) */
  bracos: { update(dt: number, inCab: boolean): void; dispose(): void } | null = null;
  /** arrasto do jogador: para onde olha */
  look = { yaw: 0, pitch: 0, t: 9, zoom: 1 };
  /** vidro da porta do motorista: aonde vai (0 fechado, 1 aberto) */
  window = 0;
  /** segundos de arranque que faltam para o motor pegar */
  crank = 0;
  /** aproximação do navegador: 0 longe … 2 perto */
  zoom = 1;
  /** telefone do painel: aviso de radar e de posto */
  readonly phone = new Phone([0.905, 2.475, 5.2], 0.36);
  radars!: Radars;
  alert: Alert | null = null;
  /** passou no radar tantos km/h acima do limite */
  onFlash: ((over: number, limit: number) => void) | null = null;
  /** sede da empresa: na cidade dela, o galpão de saída leva o nome e o logotipo */
  home: { town: number; sign: Sign } | null = null;
  /** rádio ligado (só para o botão da cabine) */
  radio = false;
  road!: Road;
  rig!: Rig;
  engine!: Driveline;
  feel!: Feel;
  traffic!: Traffic;
  land!: RoadWorld;
  tail!: TailStop;
  private front!: TailStop;
  private places!: Places;
  /** viagem do mapa grande (nula na demonstração) */
  via: Trajeto | null = null;
  private cart!: Cart['cart'];
  private cartSkins: Skins | null = null;
  private cartBody!: THREE.Group;
  /** o que está na carreta: reboque, modelo e jeito de carregar */
  haul: Haul = haulOf('graos');
  private rigged: Cart | null = null;
  private boat: THREE.Object3D | null = null;
  private porta = 0;
  /** cena de carregar ou descarregar */
  private loader: Loader | null = null;
  /** carro de alerta atrás da carga larga */
  escort: Tailing | null = null;
  /** viatura que abre caminho para a carga larga */
  pilot: Pilot | null = null;
  /** setas verdes até a carreta e até a vaga */
  private arrows!: Arrows;
  private ghostBox: Box | null = null;
  private back: BackCam;
  /** quadro da câmera de ré na tela [x, y, largura, altura]; aparece com a ré engatada */
  backAt = [0, 0, 0, 0];
  /** engatou sozinho (som, aviso) */
  onHook: (() => void) | null = null;
  /** estrago da carga 0..100 (vidro e bicho sentem o tranco) */
  goods = 0;
  /** granel que já caiu (0..0,25): pilha mais baixa, carga mais leve */
  private get shed(): number {
    return this.haul.grain || this.haul.tank ? Math.min(0.25, this.goods * 0.006) : 0;
  }
  private spill = new Spill(this.scene);
  readonly amarra = new Amarra();
  /** ainda escorrendo: quantas vezes, de que lado, em que ponto da carreta */
  private leak = [0, 0, 1, 0];
  /** entortou a roda i (ordem do kit) com força k (0..1) */
  onBend: ((i: number, k: number) => void) | null = null;
  private max = 0;
  private group = new THREE.Group();
  private sun = new THREE.DirectionalLight(0xfff0d0, 2.4);
  private hemi = new THREE.HemisphereLight(0xdfefff, 0x6a5a3a, 2);
  private atmos: Atmos;
  private shade: BlobShadows;
  private beams = new THREE.Group();
  private spot: THREE.SpotLight[] | null = null;
  /** sujeira do caminhão 0..1 (vai para o para-brisa) */
  sujeira = 0;
  private bodies: Body[] = [0, 1].map(() => ({ s: 0, lat: 0, v: 0, fore: 0, aft: 0 }));
  private camPos = new THREE.Vector3();
  private camYaw = 0;
  private time = 0;
  private fp = false;
  private hitT = 0;
  private choque!: Choque;
  private wreck: Wreck;
  private dents: [Dents, Dents];
  /** acabou a força: só anda de novo com o guincho */
  broken = false;
  onBreak: (() => void) | null = null;
  private gear = 1;
  private shift = 0;
  private goal = '';
  /** 0..1 na caçamba */
  load = 0;
  loadTo = 0;
  /** alguém do trânsito buzinou: distância (m), longa?, caminhão ou ônibus? */
  /** o Uno com escada passou */
  onUno: (() => void) | null = null;
  /** cacos de vidro e a escada que caem na batida */
  private solto!: Solto;
  onBuzina: ((d: number, brava: boolean, grave: boolean) => void) | null = null;
  onHit: ((k: number) => void) | null = null;
  /** caminhões dos amigos (comboio) */
  mates: Mates | null = null;
  /** frete atual: só quem está no mesmo divide a estrada */
  jobKey = 0;
  private crowd: Body[] = [];

  constructor(
    readonly renderer: THREE.WebGLRenderer,
    look: TruckLook,
    readonly tier: Tier,
  ) {
    setLod(tier <= 1 ? 1 : 0);
    const { scene } = this;
    scene.add(this.hemi, this.sun, this.sun.target);
    this.atmos = new Atmos(renderer, scene, this.camera, this.sun, this.hemi, tier, '#6a7048', 0.0021 / FOG_OF[tier]);
    this.truck = buildHauler(look, tier === 1);
    if (tier >= 1) this.sharp = new Sharp(scene, this.truck.cab, new Set([this.truck.glass.mesh, this.truck.doors.root]), [this.sun, this.hemi]);
    this.truck.doors.wet(this.atmos.env.quality, this.atmos.env.sky);
    this.truck.sw.root.add(this.phone.root);
    this.truck.sw.mark('phone', 0, 0, 0, this.phone.root);
    this.truck.sw.draw({ radio: G.music, hazard: G.hazard, air: G.air, lamp: G.lamp, key: G.key, window: G.window, hand: G.hand, ret: G.ret });
    scene.add(this.truck.root);
    const { truck } = this;
    const inner = new Set<THREE.Object3D>(truck.inside);
    const pm = plateMat(plateText(7000));
    truck.cab.add(plate(pm, 0.42, 0.155, 0.96, 6.066));
    truck.body.add(plate(pm, 0.4, 0.15, 0.9, -1.455, true));
    this.wreck = new Wreck(truck.body, truck.cab, scene, SCREEN, (o) => inner.has(o) || o.name === 'volante' || o.name === 'bancos');
    this.dents = [this.wreck.dents, this.wreck.dents];
    this.mount('graos');
    this.shade = new BlobShadows(scene, 40, 0.8);
    this.lamps = new Lamps(scene, 24);
    this.back = new BackCam(scene);
    for (const s of [1, -1]) {
      const b = beam(11, 2.4);
      b.position.set(s * 0.875, 0.88, 6.1);
      this.beams.add(b);
    }
    this.truck.root.add(this.beams);
    if (tier >= 1) {
      // um foco de cada lado, nascendo no vidro do farol
      this.spot = [1, -1].map(() => {
        const q = new THREE.SpotLight(0xfff0d0, 0, 90, 0.4, 0.6, 1);
        q.layers.enable(1);
        scene.add(q, q.target);
        return q;
      });
    }
  }

  /** carreta certa para a carga, com a carga em cima (some até carregar) */
  private mount(cargo: Job['cargo'], rigs: 1 | 2 | 3 = 1): void {
    setLod(this.tier <= 1 ? 1 : 0);
    if (this.rigged?.haul.body) this.rigged.cart.load.removeFromParent();
    const body = rigs > 1 ? null : rides(this.truck.look, cargo);
    for (const q of this.atras) q.cart.root.removeFromParent();
    const trem = rigs > 1 ? buildTrem(cargo, rigs as 2 | 3) : [];
    this.atras = trem.slice(1).map((q) => {
      const corpo = new THREE.Group();
      const fica = new Set<THREE.Object3D>(q.cart.wheels);
      for (const o of [...q.cart.root.children]) if (!fica.has(o) && o !== q.cart.axle) corpo.add(o);
      q.cart.root.add(corpo);
      q.cart.legs.position.y = 0.42;
      this.scene.add(q.cart.root);
      return { ...q, corpo };
    });
    this.rigged?.boat?.removeFromParent();
    const c = (this.rigged = body ? buildBody(this.truck.look, cargo, body, this.truck.stance) : (trem[0] ?? buildCart(cargo, this.tier, this.rigged)));
    this.haul = c.haul;
    this.boat = c.boat;
    this.cartRear = c.rear;
    this.cartLamp = c.lamp;
    if (c.cart === this.cart) return;
    this.cart?.root.removeFromParent();
    const cart = (this.cart = c.cart);
    // tudo menos as rodas vai em cima das molas
    this.cartBody = new THREE.Group();
    const wheels = new Set(cart.wheels);
    for (const q of [...cart.root.children]) if (!wheels.has(q) && q !== cart.axle) this.cartBody.add(q);
    cart.root.add(this.cartBody);
    // caixa-cozinha pendurada na lateral, com a grade dos banquinhos
    pendura(this.cartBody, c.haul, true);
    this.scene.add(cart.root);
    this.cartSkins?.dispose();
    // a prancha não tem lateral: leva só o para-barro
    this.cartSkins = body ? null : dressCart(c.rake.stance, this.truck.look.skin, null, 0, skinOf(c.haul));
    this.dents[1] = new Dents(this.cartBody, (o) => o === cart.load);
  }
  /** bitrem e tritrem: as carretas depois da primeira */
  private atras: (Cart & { corpo: THREE.Group })[] = [];
  /** ar nas bolsas da carreta: 0 baixa (carregar, descarregar, solta nos pés) … 1 na altura da oficina */
  private air = 0;
  efeitos: Efeitos | null = null;
  private puff(dt: number): void {
    const to = this.rig.coupled && this.load === this.loadTo ? 1 : 0;
    this.air += Math.max(-dt * 0.55, Math.min(dt * 0.55, to - this.air));
    const k = this.air * this.air * (3 - 2 * this.air);
    const [f, r] = cartSus(this.truck.look);
    if (this.atras.length) for (const q of [this.rigged!, ...this.atras]) q.rake.set(f * k, f * k);
    else this.rigged!.rake.set(f * k, r * k);
  }
  private feet(): void {
    if (this.rig.coupled && this.ghostBox) {
      this.places.solids.drop(this.ghostBox);
      this.ghostBox = null;
    }
    this.cart.legs.position.y = this.rig.coupled ? 0.42 : 0;
  }
  /** chão no referencial da carreta */
  private under = (x: number, z: number): number => {
    const o = this.cart.root;
    const c = Math.cos(o.rotation.y);
    const s = Math.sin(o.rotation.y);
    this.road.project(o.position.x + c * x + s * z, o.position.z - s * x + c * z, this.rig.s - 9, PR);
    this.road.sample(PR.s, O);
    return this.road.ground(PR.s, PR.lat, O[1]) - o.position.y;
  };
  /** a cena de carregar (no pátio) ou de descarregar (no galpão) */
  private stage(out: boolean): void {
    this.loader?.dispose();
    const h = this.haul;
    if (h.body) {
      // caçamba: escavadeira enche, e na chegada ela bascula para trás; o que tem volume vai de empilhadeira; baú e graneleiro, sem cena
      this.loader = null;
      const { bay } = this.cart;
      const tip = h.body === 'cacamba';
      if (!tip && !this.boat) return;
      if (this.boat) this.boat.visible = true;
      const trailer = tip && out ? { ...this.cart, bay: { ...bay, z0: bay.z0 - 3.2, z1: bay.z0 - 0.4 } } : this.cart;
      this.loader = new Loader(this.scene, { way: out ? (tip ? 'escorre' : 'ponte') : h.way, out, trailer, cargo: this.boat, color: CARGO[this.cargo].color, ground: this.under, h: h.h });
      this.loader.onHit = (k) => this.onLoad?.(k);
      return;
    }
    this.loader = new Loader(this.scene, { way: out ? (h.tank ? 'liquido' : h.grain ? 'escorre' : h.way === 'rampa' ? 'rampa' : h.way === 'garfo' && h.reta ? 'garfo' : h.way === 'doca' ? 'doca' : 'ponte') : h.way, out, trailer: this.cart, cargo: this.boat, pedra: this.cargo !== 'graos' && this.cargo !== 'cafe', color: CARGO[this.cargo].color, ground: this.under, h: h.h });
    this.loader.onHit = (k) => this.onLoad?.(k);
  }
  onLoad: ((k: 'terra' | 'pouso' | 'motor') => void) | null = null;
  private cargo: Job['cargo'] = 'graos';
  /** começa a tirar a carga */
  unload(): void {
    this.stage(true);
    this.loadTo = 0;
  }
  skip(): void {
    this.loader?.skip();
    this.setLoad(this.loadTo);
  }
  /** troca de rota (com a tela fechada): estrada nova, conjunto no pátio de saída.
   *  Sozinho: caminhão solto na frente da carreta vazia. `slot` = comboio: já carregado e engatado, cada um na sua vaga. */
  async open(job: Job, at: number | null, tick: (k: number) => Promise<void>, slot = -1): Promise<void> {
    this.close();
    const own = this.truck.look;
    const look = tripLook(own, job.cargo);
    // mount decide pela carroceria dele; quem não leva em cima sai de cavalo limpo
    this.mount((this.cargo = job.cargo), job.rigs);
    const tons = job.rigs ? TREM_T[job.rigs] : tonsFor(own, job.cargo);
    if (look !== own) this.truck.apply(look);
    if (this.haul.body === 'cacamba') tintHeap(this.truck.root, job.cargo);
    this.max = job.max ?? 0;
    this.goods = 0;
    this.jobKey = job.seed;
    this.tons = tons;
    const via = (this.via = (mapa()?.abre(job, at ?? START) as Trajeto | undefined) ?? null);
    const road = (this.road = via?.road ?? route(job.seed, job.km));
    this.goal = TOWNS[job.to];
    this.group = new THREE.Group();
    this.scene.add(this.group);
    const places = (this.places = new Places(road, { from: TOWNS[job.from], to: this.goal, glow: glowTex(), carga: job.cargo, firma: job.firm, leve: this.tier === 0, comboio: slot >= 0, preco: (q) => { const o = via?.onde?.(q); return precoDe(o?.uf ?? 'GO', o?.cidade); }, ...(this.home?.town === job.from ? { base: this.home.sign } : {}) }));
    await places.stock((k) => tick(k * 0.55));
    this.land = new RoadWorld(road, this.scene, this.renderer, this.atmos.env, this.tier, via ? (a, b, g) => via.passos(a, b, g, places) : (a, b, g) => places.steps(a, b, g));
    this.land.tail = TAIL + 480;
    via?.mundo(this.land, this.scene, this.tier, { fx: this.atmos.env.particles ?? null, hora: () => this.hour, chuva: () => this.rain, trafego: () => this.traffic ?? null, eu: () => ({ s: this.rig.s, lat: this.rig.lat, v: this.rig.v }) });
    via?.solidos(places.solids);
    const rig = (this.rig = new Rig(road, job.rigs ?? 1, this.haul.len));
    rig.tl.forEach((u, i) => i && (u.len += FOLGA));
    rig.engine = this.engine = new Driveline();
    const solo = at === null && slot < 0;
    const body = this.haul.body;
    rig.free = true;
    rig.whole = body ? BED_INFO[body].tara : 0;
    rig.coupled = !solo || !!body;
    this.feet();
    rig.solids = places.solids;
    rig.onBump = (b) => this.bump(b);
    if (solo && !body) {
      // carreta na vaga; o caminhão espera solto ao lado do nariz dela
      rig.placeAt(START, slotLat(0));
      const U = rig.tl.map((q) => ({ ...q }));
      const u = U[0];
      rig.placeAt(START + 5, slotLat(0) + SIDE);
      U.forEach((q, i) => Object.assign(rig.tl[i], q));
      const m = this.haul.len / 2 - 2.3;
      this.ghostBox = places.solids.add(u.x + Math.sin(u.yaw) * m, u.z + Math.cos(u.yaw) * m, u.yaw, Math.max(1.3, this.haul.w / 2), this.haul.len / 2 - 0.3, START - 5);
    }
    else rig.placeAt(at ?? START, at === null ? slotLat(Math.max(0, slot)) : LANE);
    rig.onHit = (k) => this.onHit?.(k);
    this.feel = new Feel(rig, road, { front: 4.3, rear: [0.65, -0.65], ride: this.ride() });
    this.traffic = new Traffic(road, this.group, Math.round([8, 10, 13, 15][this.tier] * remoto().transito), (s) => (this.limitAt(s) / 3.6) * (1 - 0.42 * this.nevoa - 0.25 * this.storm), rig.s + (at === null ? 40 : 0), this.land.ahead + 70);
    this.traffic.onBuzina = (c, brava) => this.onBuzina?.(Math.hypot(c.s - this.rig.s, 4), brava, c.car.pesado === true);
    const rota = (road as { rota?: { barro(s: number): boolean | number } }).rota;
    if (rota) this.traffic.terra = (s) => +rota.barro(s);
    this.traffic.onUno = () => this.onUno?.();
    this.solto = new Solto(this.group);
    this.choque = new Choque(road, rig, this.traffic, () => [this.haul.body ? 0.4 - this.cartRear : 1.2, 0.4 - this.cartRear]);
    this.choque.onBate = (p) => this.smash(p);
    this.traffic.onParede = (c, x, z, v) => this.raspa(c, x, z, v);
    this.descida?.dispose();
    this.descida = new Descida(this.group, road, (x, z) => this.choque.tapa(x, z));
    this.choque.fixos = () => {
      const l = this.duros;
      l.length = 0;
      l.push(...this.traffic.corpos);
      if (this.escort) l.push(this.escort.body, this.pilot!.body);
      return l;
    };
    const toca = { nx: 0, nz: 0, d: 0 };
    this.traffic.ocupado = (s, lat, r) => {
      if (Math.abs(s - rig.s) > 80) return false;
      road.sample(s, O);
      return places.solids.hit(O[0] + Math.cos(O[3]) * lat, O[2] - Math.sin(O[3]) * lat, r, s, toca);
    };
    this.tail = new TailStop(road, this.group, Math.max(-100, rig.s - TAIL));
    this.front = new TailStop(road, this.group, road.L + 172);
    this.arrows = new Arrows(this.group, road);
    this.radars = new Radars(road, this.group, (s) => this.limitAt(s), places.solids, rig.s);
    this.hour = job.hour;
    this.sky = job.sky;
    this.clima = new Clima(via?.lugar ?? { L: road.L, y: (s) => (road.sample(s, O), O[1]), k: (s) => (road.sample(s, O), O[4]), rios: road.bridges.map((b) => (b.s0 + b.s1) / 2), regiao: () => 'outra' }, job.seed, job.hour, job.sky);
    this.rain = this.clima.chuva(Math.max(0, rig.s), 0);
    this.nevoa = this.clima.nevoa(Math.max(0, rig.s), this.hour);
    this.storm = 0;
    this.molhado = this.rain * 0.7;
    this.veu?.dispose();
    this.veu = new Veu(this.scene, this.atmos.env.particles ?? null);
    if (this.haul.grain) for (const q of [this.cart, ...this.atras.map((a) => a.cart)]) dye(q, job.cargo);
    this.setLoad(solo ? 0 : 1);
    if (this.haul.wide) {
      this.where();
      this.escort = new Tailing(this.group, road, this.bodies[1]);
      this.pilot = new Pilot(this.group, road, 175, road.L - 75);
      this.pilot.reset(rig.s);
    }
    this.loadTo = this.load;
    this.amarra.onCai = () => (this.derrama(), this.onCai?.());
    this.amarra.nova(this.boat, this.haul.reta === 'bau', job.km);
    this.puff(9);
    await tick(0.6);
    this.land.stream(rig.s, rig.tr.x, rig.tr.z, true, 1);
    await tick(0.85);
    this.step(1 / 60);
    this.pose(1, true);
    if (solo) this.stage(false);
    // sombreadores prontos antes de abrir a cortina
    try {
      await this.renderer.compileAsync(this.scene, this.camera);
    } catch {
      /* compila no primeiro quadro */
    }
    await tick(1);
  }
  /**
   *  Cabine pronta antes da primeira troca de câmera: compila, mede o volante, cria os espelhos e sobe as texturas com a
   *  cortina fechada. O quadro da cabine nunca aparece: no mesmo instante a vista de antes é desenhada por cima.
   */
  async aquece(W: number, H: number): Promise<void> {
    const dentro = <T>(f: () => T): T => {
      const was = this.view;
      this.view = 'cabine';
      try {
        this.pose(1 / 60, true);
        return f();
      } finally {
        this.view = was;
        this.pose(1 / 60, true);
      }
    };
    try {
      await dentro(() => this.renderer.compileAsync(this.scene, this.camera));
      await new Promise((r) => setTimeout(r, 30));
      dentro(() => this.render(W, H, 1 / 60));
      this.render(W, H, 1 / 60);
    } catch (e) {
      console.warn('[ouro] cabine', e);
    }
  }
  /** força do efeito de tela (remoto.ts): 1 = o de sempre */
  efeito(k: number): void {
    const p = this.atmos.env.post;
    p.bloom *= k;
    p.vignette *= k;
  }
  /** números da suspensão deste caminhão com esta carreta (vehicle/ride.ts) */
  private ride(): RideSpec {
    return rideOf(this.truck.look, this.truck.kit().def, [{ wheels: this.cart.wheels, kind: kindOf(this.haul), len: this.haul.len }, ...this.atras.map((q) => ({ wheels: q.cart.wheels, kind: kindOf(q.haul), len: q.haul.len + FOLGA }))]);
  }
  /** visual do caminhão e adesivos do caminhão e da carreta */
  wear(look: TruckLook): void {
    this.truck.apply(look);
    const kit = this.truck.kit();
    kit.tip(0);
    kit.gate(0);
    kit.fill(1);
    this.feel?.tune(this.ride());
    if (this.cartSkins) dressCart(this.rigged!.rake.stance, look.skin, this.cartSkins, 0, skinOf(this.haul));
  }
  private setLoad(f: number): void {
    this.load = f;
    if (this.haul.body) {
      const kit = this.truck.kit();
      const t = 1 - f;
      const ease = (a: number, b: number) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
      const out = this.loadTo === 0 && this.haul.body === 'cacamba';
      kit.gate(out ? ease(0, 0.12) - ease(0.92, 1) : 0);
      kit.tip(out ? ease(0.06, 0.45) - ease(0.82, 1) : 0);
      kit.fill(out ? 1 - ease(0.25, 0.78) : f);
      if (this.boat && !this.loader) this.boat.visible = f > 0.5;
    }
    if (this.haul.grain) this.cart.setLoad(f * (1 - this.shed));
    for (const q of this.atras) q.cart.setLoad(f);
  }
  close(): void {
    this.loader?.dispose();
    this.loader = this.escort = this.pilot = this.ghostBox = null;
    this.via?.fecha();
    this.via = null;
    if (!this.land) return;
    this.land.dispose();
    this.scene.remove(this.group);
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.spill.dispose();
    this.leak[0] = 0;
    void this.places;
  }
  get kmh(): number {
    return Math.abs(this.rig.v) * 3.6;
  }
  private limitAt(s: number): number {
    const l = this.via ? this.via.limite(s) : limitAt(this.road, s);
    // chegando ao pátio a placa manda reduzir aos poucos
    const d = this.road.L - 92 - s;
    return d < 0 ? Math.min(l, 40) : d < 200 ? Math.min(l, 40) : d < 450 ? Math.min(l, 60) : l;
  }
  /** o que falta: no mapa grande, os quilômetros da placa */
  get leftKm(): number {
    return this.via ? this.via.falta(this.rig.s) : Math.max(0, (this.road.L - this.rig.s) / 1000);
  }
  get limit(): number {
    const l = this.limitAt(this.rig.s);
    return this.max && this.rig.coupled && this.load > 0 ? Math.min(l, this.max) : l;
  }
  /** farol aceso agora? (sozinho à noite) */
  get aceso(): boolean {
    return this.lamp || (this.auto && (this.dark > 0.12 || this.nevoa > 0.2));
  }
  get dark(): number {
    return Math.max(this.atmos.env.sky.light.night, this.rain * 0.35 + this.storm * 0.2, this.nevoa * 0.12);
  }

  /** um quadro de simulação */
  step(dt: number): void {
    const { rig, ctl } = this;
    this.time += dt;
    this.hour = (this.hour + dt / 260) % 24;
    this.tempo(dt);
    if (this.load !== this.loadTo && !this.loader && this.haul.body) this.setLoad(this.load + Math.max(-dt / 2.5, Math.min(dt / 2.5, this.loadTo - this.load)));
    else if (this.load !== this.loadTo && this.loader) {
      const k = this.loader.step(dt);
      this.setLoad(this.loadTo ? k : 1 - k);
    } else if (this.loader && rig.s < START + 130 && this.load) this.loader.step(dt);
    else if (this.loader && this.load) {
      this.loader.dispose();
      this.loader = null;
    }
    // portas do baú: abrem para a empilhadeira e fecham antes de sair
    if (this.cart.portas) {
      const abre = this.loader && Math.abs(rig.v) < 0.5 && this.load < (this.loadTo ? 0.82 : 0.98) ? 1 : 0;
      this.porta = Math.max(0, Math.min(1, this.porta + Math.sign(abre - this.porta) * Math.min(Math.abs(abre - this.porta), dt / 2.4)));
      this.cart.portas(this.porta);
    }
    this.via?.anda(rig.s);
    if (this.via && Math.hypot(rig.tr.x, rig.tr.z) > 3000) this.rebase();
    rig.loadT = this.tons * this.load * (1 - this.shed);
    this.feel.liquid = this.haul.tank ? this.load : 0;
    this.pour(dt);
    this.engine.retarder = this.ret;
    // consumo: marcha lenta, mais o que o motor faz de força (peso e subida pedem mais acelerador)
    this.fuel = Math.max(0, this.fuel - dt * (0.00004 + 0.00115 * (ctl.gas || (ctl.cruise > 0 ? 0.45 : 0)) * Math.min(1.4, this.engine.rpm / 1600) * (0.55 + rig.massT / 80)));
    if (this.fuel <= 0 || this.broken) ctl.gas = ctl.cruise = 0;
    // a seta desliga sozinha depois da curva ou da troca de faixa
    if (this.blink) {
      this.turned = ctl.steer * this.blink > 0.25 ? 1 : this.turned > 0 && Math.abs(ctl.steer) < 0.08 ? this.turned + dt : this.turned;
      if (this.turned > 1.8) this.blink = this.turned = 0;
    } else this.turned = 0;
    const foot = ctl.brake;
    if (this.hand) ctl.brake = 1;
    if (this.crank > 0 && (this.crank -= dt) <= 0) this.engine.running = true;
    if (this.broken) this.apaga();
    const pane = this.truck.doors;
    pane.open += Math.max(-dt * 0.7, Math.min(dt * 0.7, this.window - pane.open));
    this.brita = this.naBrita();
    rig.gripK = (1 - Math.max(this.rain, this.molhado) * 0.28) * (1 - 0.3 * this.brita);
    // no barro vale a menor das duas aderências, e lâmina de água só existe no asfalto
    const barro = !!this.via?.piso?.(rig, dt, this.chao);
    if (barro) rig.gripK = Math.min(rig.gripK, this.chao.grip);
    this.lamina(barro);
    this.where();
    this.lead(dt);
    this.prende(dt);
    this.places.solids.focus(rig.s);
    this.mates?.step(dt, rig, this.bodies, this.road.L, this.jobKey);
    this.feel.advance(dt, (h) => {
      this.nudge();
      rig.step(h, ctl);
      // a pedra solta puxa a frente para fora e o caminhão dá umas sambadas (sempre as mesmas no mesmo lugar)
      if (this.brita > 0) rig.tr.yaw += (Math.sin(rig.s * 0.31) * 0.05 + Math.sin(rig.s * 0.123 + 1) * 0.045 + Math.sign(rig.lat) * 0.02) * this.brita * h;
      // vento de lado: empurra a frente, e mais ainda o baú vazio; quem dirige segura no volante
      if (this.vento) rig.tr.yaw += this.vento * h * Math.min(1, Math.abs(rig.v) / 16);
      this.shake(h);
      this.tail.hold(rig, h);
      // depois do pátio de chegada a rua acaba: para macio
      const room = this.road.L + 160 - rig.s;
      if (rig.v > 0 && room < 40) rig.v = Math.min(rig.v, Math.max(0, room * 0.35));
      this.encosta(h);
      this.cars(h);
      this.derruba(h);
    });
    this.flaps(dt);
    if (rig.coupled && this.load === 1 && !this.loader) this.amarra.passo(dt, rig.v, rig.ay, rig.ax, (this.haul.body ? this.feel.chassis.y : this.feel.carts[0]?.y) ?? 0);
    ctl.brake = foot;
    if (this.escort) {
      // no pátio de chegada ele espera longe: o galpão precisa da saída livre
      this.escort.hold = rig.s > this.road.L - 60 ? 34 : !rig.coupled || this.load < 1 ? 24 : 0;
      this.escort.pose(dt, this.blink, this.hazard, this.dark);
      this.pilot!.pose(dt, this.dark);
    }
    this.warn(dt);
    this.tail.update(rig.s, dt);
    if (rig.s > this.road.L - 520) this.front.update(rig.s, dt);
    this.land.stream(rig.s, rig.tr.x, rig.tr.z, false, 1);
    const sp = Math.abs(rig.v);
    motor.record();
    // a névoa abafa o que vem de fora
    motor.inside = Math.max(this.view === 'cabine' ? 1 - 0.65 * pane.open : 0, this.nevoa * 0.4);
    motor.jake = this.ret > 0;
    motor.set(dt, 'truck', this.crank > 0 ? 0.02 + 0.03 * Math.sin(this.crank * 60) : Math.max(0, (this.engine.rpm - 550) / 1700), ctl.gas, ctl.gas * (0.45 + Math.min(0.5, rig.massT / 90)), sp);
  }
  tons = 22;
  private chao = { grip: 1, drag: 0 };
  /** rodas na brita do acostamento em velocidade: 0 nada, 1 o lado inteiro solto. Devagar não atrapalha */
  brita = 0;
  private naBrita(): number {
    const { rig, road } = this;
    const a = Math.abs(rig.lat) + 1.25 - HALF;
    if (a <= 0 || rig.v < 11 || road.pad(rig.s, rig.lat) || road.bridgeAt(rig.s)) return 0;
    return Math.min(1, a / 1.4) * Math.min(1, (rig.v - 11) / 12);
  }
  private vento = 0;
  /** névoa, chuva, tempestade, raio e som, tudo do lugar e da hora: igual para o comboio inteiro */
  private tempo(dt: number): void {
    const { rig, clima: c } = this;
    const seg = c.seg(this.hour);
    const s = Math.max(0, rig.s);
    const vai = (de: number, para: number, k: number) => de + (para - de) * Math.min(1, dt * k);
    this.rain = vai(this.rain, c.chuva(s, seg), 0.12);
    this.storm = vai(this.storm, c.storm(s, seg), 0.12);
    this.nevoa = vai(this.nevoa, c.nevoa(s, this.hour), 0.4);
    // a pista junta água em meio minuto e leva uns dois para secar; quem vem atrás da tempestade ainda pega poça
    this.molhado = vai(this.molhado, Math.min(1, this.rain * (0.72 + 0.28 * this.storm)), this.rain > this.molhado ? 0.05 : 0.012);
    lampU.nevoa = this.nevoa > 0.02 ? 0.0022 + 0.0325 * this.nevoa : 0;
    const perto = this.sky === 'clear' ? 0.08 : this.sky === 'cloudy' ? 0.6 : 0.85;
    const q = c.falta(s, seg);
    // o céu fecha antes de a água cair
    const fecha = Math.max(this.storm, q === null ? 0 : 0.75 * (1 - q / 3200));
    this.atmos.drive({ hour: this.hour, rain: this.rain, storm: Math.min(1, fecha * 0.9), cloud: Math.max(perto, 0.6 + 0.4 * fecha - (fecha ? 0 : 0.6)), fog: Math.max(0, this.nevoa * 1.2), heat: 0, wind: 0.25 + 0.75 * fecha, flash: 0 });
    const r = c.raio(s, seg - dt, seg);
    if (r) {
      this.veu?.cai(this.camera.position, r.a, r.d);
      // clarão bem fraco: quem pisca é o risco no horizonte, não a tela
      this.atmos.env.sky.flash(0.12);
      trovao(r.d);
      toca('trovao', Math.max(0.12, 0.7 - r.d / 4000));
    }
    // rajada: sobe e desce em segundos, sempre a mesma no mesmo lugar e hora
    const g = Math.max(0, Math.sin(seg * 0.9) * 0.5 + Math.sin(seg * 0.37 + 1.3) * 0.6) * (Math.sin(seg * 0.061 + c.saida) > 0 ? 1 : -1);
    const leve = 1 - 0.65 * Math.min(1, (this.tons * this.load) / 25);
    const alto = this.haul.grain ? 0.6 : 1;
    this.vento = rig.free && rig.s < this.road.L - 160 ? g * this.storm * 0.02 * leve * alto : 0;
    rig.rajada = this.vento * 0.8 * Math.min(1, Math.abs(rig.v) / 16);
    ambiente('chuva', Math.min(0.5, this.rain * 0.55) * (1 - motor.inside * 0.45));
    ambiente('vento', Math.min(0.45, this.storm * 0.5) * (1 - motor.inside * 0.6));
    tempo(Math.min(1.6, this.rain + this.boia.perto * 0.7), Math.max(this.storm * (0.45 + 0.55 * Math.abs(g)), 0), motor.inside);
    this.climaT -= dt;
    if (this.climaT > 0) return;
    this.climaT = 0.4;
    // as quatro poças mais perto vão para o chão desenhado
    const l = c.pocas.filter((p) => p.s > s - 80 && p.s < s + 420).slice(0, 4);
    const u = this.land.mat.u.uPoca.value;
    for (let i = 0; i < 4; i++) {
      const p = l[i];
      if (!p) {
        u[i].w = 0;
        continue;
      }
      this.road.sample(p.s, O);
      u[i].set(O[0], O[2], p.r, p.k);
    }
  }
  /** a água debaixo das rodas agora: solta os eixos um a um */
  private lamina(barro: boolean): void {
    const { rig } = this;
    this.mm = barro || this.road.bridgeAt(rig.s) || Math.abs(rig.lat) > HALF ? 0 : this.clima.agua(rig.s, rig.lat + 0.95, this.molhado);
    conjunto(this.kmh, Math.min(1, rig.loadT / 25), rig.coupled, this.pneu, this.mm, this.boia);
    const b = rig.boia;
    // entra e sai em fração de segundo, sem tranco
    // antes de soltar já se sente: volante um pouco mais leve, giro que sobe um nada, água batendo embaixo
    const p = this.boia.perto;
    b.frente += (Math.max(this.boia.frente, p * 0.28) - b.frente) * 0.12;
    b.tracao += (this.boia.tracao - b.tracao) * 0.12;
    b.carreta += (this.boia.carreta - b.carreta) * 0.12;
    this.engine.patina = Math.max(b.tracao, p * 0.25);
  }
  /** radar à frente (ou posto, quando não há radar perto) e a foto de quem passa correndo */
  private warn(dt: number): void {
    const { rig, kmh } = this;
    const front = rig.s + 5;
    const over = this.radars.step(dt, front, rig.v > 0 ? kmh : 0, this.camera);
    if (over > 0) this.onFlash?.(over, Math.round(kmh - over));
    const r = rig.v >= 0 ? this.radars.next(front) : null;
    const a = this.via?.avisos?.(front).find((q) => q.s > front && q.s - front < (q.kind === 'sinistro' ? 1600 : 600));
    if (a && (!r || r[0] > 350)) this.alert = { kind: a.kind, m: a.s - front, falta: a.falta };
    else if (!r && this.clima.falta(Math.max(0, rig.s), this.clima.seg(this.hour)) !== null) this.alert = { kind: 'tempestade', m: this.clima.falta(Math.max(0, rig.s), this.clima.seg(this.hour))! };
    else if (r) this.alert = { kind: 'radar', m: r[0], limit: r[1], over: kmh > r[1] + 1 };
    else {
      const p = this.road.stops.find((q) => q.kind === 'station' && q.s - front > 20 && q.s - front < 800);
      this.alert = p ? { kind: 'posto', m: p.s - front } : null;
    }
  }
  /** alguém quebrado por perto para comunicar no rádio */
  get rodovia(): { br: string; km: number } | null {
    return this.via?.trecho?.(this.rig.s) ?? null;
  }
  get pedido(): { br: string; km: number } | null {
    return this.via?.comunica?.() ?? null;
  }
  comunica(): void {
    this.via?.chama?.();
  }
  /** o que falta para engatar: 'setas' (ir até a frente dela), 'encaixe' (dar ré até o pino) ou nada */
  get aim(): 'setas' | 'encaixe' | null {
    const { rig } = this;
    if (rig.coupled || this.load < 1) return null;
    const u = rig.tl[0];
    const dx = rig.tr.x - u.x;
    const dz = rig.tr.z - u.z;
    const along = dx * Math.sin(u.yaw) + dz * Math.cos(u.yaw) - u.len;
    const side = Math.abs(dx * Math.cos(u.yaw) - dz * Math.sin(u.yaw));
    const turn = Math.abs(wrap(rig.tr.yaw - u.yaw));
    // de ré já a caminho, o alvo não volta para trás
    const slack = this.ctl.sel! < 0 ? 1.8 : 1;
    return along > 3 && side < 0.7 * slack && turn < 0.14 * slack ? 'encaixe' : 'setas';
  }
  private lead(dt: number): void {
    const { rig, road, arrows } = this;
    const c = road.L + BAY.along;
    if (rig.coupled) {
      // no pátio de chegada, da entrada até a vaga
      const l = -(HALF + BAY.lat);
      const go = this.load > 0 && rig.s > road.L - 170 && this.park < 1;
      arrows.line(go ? [[road.L - 92, LANE], [road.L - 40, l], [c + 5, l]] : null);
    } else if (this.load < 1) arrows.line(null);
    else {
      const l = slotLat(0);
      if (this.aim === 'encaixe') arrows.line([[Math.max(START + 6, Math.round(rig.s) - 2), l], [START + 0.5, l]]);
      else arrows.line([[START + 9, l + SIDE], [START + 26, l], [START + 33, l]]);
    }
    if (!setasNoChao()) arrows.line(null);
    arrows.step(dt, rig.s, rig.lat);
  }
  get reversing(): boolean {
    return this.ctl.sel! < 0 && this.view !== 'patio' && this.view !== 'carga' && this.view !== 'descarga';
  }
  private rearView(): void {
    const { rig, back } = this;
    if (this.haul.body) back.look(this.truck.root, this.cartRear - 0.15, 2.1, Math.tan(rig.delta) / 4.3, 1.25);
    else if (rig.coupled) {
      const u = rig.tl[0];
      const art = wrap(rig.tr.yaw - u.yaw);
      back.look(this.atras.at(-1)?.cart.root ?? this.cart.root, this.haul.grain ? -1.9 : this.haul.tank ? -2.3 : -2.1, 2.3, Math.max(-0.16, Math.min(0.16, -Math.sin(art) / u.len)), 1.3);
    } else back.look(this.truck.root, -1.5, 2.1, Math.tan(rig.delta) / 4.3, 1.25);
  }
  /** cavalo solto não vai embora: passou da área da carreta, a barreira segura (só este jogador vê) */
  readonly trava = new Trava();
  private prende(dt: number): void {
    const { rig, trava } = this;
    if (rig.coupled || this.haul.body || this.view === 'patio' || this.view === 'carga') return trava.some();
    const u = rig.tl[0];
    trava.step(dt, rig, u, this.scene);
  }
  /** ré até a carreta: chega devagar, engata sozinho com o pino no lugar; torto demais, encosta e para */
  private nudge(): void {
    const { rig } = this;
    if (rig.coupled || rig.v > 0.05 || this.load < 1) return;
    const [gap, turn] = rig.hitchGap();
    if (gap > 5) return;
    rig.v = Math.max(rig.v, -Math.max(0.7, gap * 0.8));
    const u = rig.tl[0];
    const px = rig.tr.x + Math.sin(rig.tr.yaw) * 0.35;
    const pz = rig.tr.z + Math.cos(rig.tr.yaw) * 0.35;
    const dx = px - u.x;
    const dz = pz - u.z;
    const along = dx * Math.sin(u.yaw) + dz * Math.cos(u.yaw) - u.len;
    const side = Math.abs(dx * Math.cos(u.yaw) - dz * Math.sin(u.yaw));
    const ok = side < 0.9 && Math.abs(turn) < 0.6;
    if (ok && along < 0.12 && along > -1) {
      u.yaw = Math.atan2(dx, dz);
      rig.coupled = true;
      rig.v = 0;
      this.feet();
      this.onHook?.();
    } else if (!ok && along < 1.6 && along > -u.len) rig.v = 0;
  }
  /** tranco na carga: freada, curva e batida acima do que a amarração segura */
  private shake(h: number): void {
    const { rig, haul } = this;
    if (!haul.frag || !rig.coupled || this.load < 1) return;
    // frear forte só balança: estraga em curva exagerada e em batida (hurt)
    const over = Math.max(0, Math.abs(rig.ay) - 2.9);
    if (over > 0 && over < 40) this.goods = Math.min(100, this.goods + over * h * haul.frag * 7);
  }
  /** mostra o caminhão quebrado de frente, com o cartão do guincho na direita */
  showWreck(): void {
    this.view = 'patio';
    this.look.yaw = this.look.pitch = this.time = 0;
    this.setShift(true);
    this.pose(1, true);
  }
  /** vaga do galpão: 0 longe … 1 conjunto inteiro dentro das linhas */
  get park(): number {
    const { road, rig } = this;
    const c = road.L + BAY.along;
    const l = -(HALF + BAY.lat);
    if (Math.abs(rig.s - c) > 40 || !rig.coupled) return 0;
    this.where();
    const [a, b] = this.bodies;
    const ok = [Math.abs(a.lat - l) < 2.7, Math.abs(b.lat - l) < 2.7, a.s + 5.9 < c + BAY.slotL + 6, b.s - 1.9 > c - BAY.slotL - 7];
    return ok.filter(Boolean).length / 4;
  }
  /** capricho da manobra, 0 a 1: centro da vaga, carreta reta e na profundidade certa */
  get precisao(): number {
    this.where();
    const [a, b] = this.bodies;
    const l = -(HALF + BAY.lat);
    const c = this.road.L + BAY.along;
    const m = (v: number, bom: number, ruim: number): number => Math.max(0, Math.min(1, (ruim - v) / (ruim - bom)));
    const lado = m(Math.abs(b.lat - l), 0.2, 2.7);
    const reto = m(Math.abs(a.lat - b.lat), 0.15, 2.2);
    const fundo = m(Math.max(0, a.s + 5.9 - (c + BAY.slotL), c - BAY.slotL - (b.s - 1.9)), 0.3, 6);
    return 0.45 * lado + 0.3 * reto + 0.25 * fundo;
  }
  /** a cinta bamba deixou cair mercadoria */
  private derrama(): void {
    this.goods = Math.min(100, this.goods + 3.5);
    if (this.haul.reta === 'grade') this.leak = [2, 0, rigLado(this.rig.ay), 1 + Math.random() * 7];
  }
  onCai: (() => void) | null = null;
  /** para-barro: vento da velocidade e os trancos do chão em cada eixo de trás */
  private flapY = [0, 0, 0, 0];
  private flaps(dt: number): void {
    if (!(dt > 0)) return;
    const q = this.flapY;
    [this.feel.chassis.y, this.feel.carts[0]?.y ?? 0].forEach((y, i) => {
      const v = (y - q[i]) / dt;
      const kick = (v - q[i + 2]) * 0.7;
      q[i] = y;
      q[i + 2] = v;
      (i ? this.cartSkins : this.truck.skins)?.sway(dt, this.rig.v, kick);
    });
  }
  private bump(b: Bump): void {
    if (this.hitT > 0 && b.v < 4) return;
    this.hitT = 0.6;
    this.hurt(b.v > 1.8 ? (b.v - 1.4) ** 1.6 : 0, b.v, b.body, b.x, b.z);
    if (b.v > 1.8) this.crush(b.body, b.x, b.z, Math.min(1, b.v / 14));
  }
  /** granel caindo pela borda depois da pancada, enquanto o caminhão anda */
  private pour(dt: number): void {
    const l = this.leak;
    this.spill.step(dt);
    this.solto.passo(dt);
    this.descida.passo(dt, this.rig.s, this.camera.position);
    if (l[0] <= 0 || (l[1] -= dt) > 0) return;
    l[0]--;
    l[1] = this.haul.tank ? 0.3 : 0.14;
    this.cart.root.updateWorldMatrix(true, false);
    this.spill.drop(this.cart.root, l[2] * 1.45, l[3], CARGO[this.cargo].color, this.floor, !!this.haul.tank);
  }
  private floor = (x: number, z: number): number => {
    this.road.project(x, z, this.rig.s - 6, PR);
    this.road.sample(PR.s, O);
    return this.road.ground(PR.s, PR.lat, O[1]);
  };
  /** `body` −1 cavalo, 0 carreta; x = lado (+ esquerda), z ao longo do corpo */
  private hurt(d: number, v: number, body: number, x: number, z: number): void {
    const { rig } = this;
    // uma batida só nunca funde o motor: amassa, solta fumaça e segue. Funde quem insiste em bater com ele já fumaçando
    rig.dmg = rig.dmg >= 80 && d > 9 ? Math.min(100, rig.dmg + d) : Math.max(rig.dmg, Math.min(88, rig.dmg + Math.min(d, 42)));
    if (this.load && rig.coupled) {
      // pancada na carreta é na carga; no cavalo ela só sente o tranco
      const hit = body >= 0;
      this.goods = Math.min(100, this.goods + d * ((hit ? 0.9 : 0.3) + this.haul.frag) + (hit && d > 0 ? 2 : 0));
      if (this.haul.grain && v > (hit ? 1.8 : 6)) {
        this.leak = [hit ? 4 : 2, 0, Math.sign(x) || 1, hit ? Math.max(-1, Math.min(this.haul.len, z)) : this.haul.len - 0.6];
        this.setLoad(this.load);
      }
      // tanque: só pancada forte nele abre um vazamento, que pinga um bom tanto
      if (this.haul.tank && hit && v > 3) {
        this.goods = Math.min(100, this.goods + 4);
        this.leak = [Math.min(26, 10 + v * 1.5), 0, Math.sign(x) || 1, Math.max(-1, Math.min(this.haul.len, z))];
      }
    }
    // roda do cavalo entorta em pancada forte: a da frente do lado que pegou, ou a de trás
    if (body < 0 && v > 5) this.onBend?.((z > 2.4 ? 0 : 2) + (x < 0 ? 1 : 0), Math.min(0.7, (v - 3) * 0.045));
    this.wreck.set(rig.dmg);
    this.onHit?.(Math.min(1, v / 12));
    if (rig.dmg >= 100 && !this.broken) {
      this.broken = true;
      this.apaga();
      this.onBreak?.();
    }
  }
  /** amassa a lataria: x = lado (−1 direita … 1 esquerda), z ao longo do corpo (m) */
  private crush(body: number, x: number, z: number, k: number): void {
    if (body > 0) return;
    if (this.haul.body) body = -1;
    const u = body < 0 ? this.rig.tr : this.rig.tl[0];
    const o = body < 0 ? this.truck.root : this.cart.root;
    const front = body < 0 && z > 4.4;
    const c = Math.cos(u.yaw);
    const s = Math.sin(u.yaw);
    const lx = front ? x * 0.9 : x * 1.25;
    const lz = front ? 6.05 : z;
    _v.set(u.x + c * lx + s * lz, o.position.y + (body < 0 ? 1.25 : 1.5), u.z - s * lx + c * lz);
    _v2.set(front ? -x * 0.25 : -Math.sign(x || 1), -0.12, front ? -1 : 0).normalize();
    _v2.set(_v2.x * c + _v2.z * s, _v2.y, -_v2.x * s + _v2.z * c);
    const d = this.dents[body < 0 ? 0 : 1];
    d.hit(front ? d.fora(_v, _v2) : _v, _v2, front ? Math.min(1, k * 1.2) : k, front ? 1.3 : 1);
  }
  /** motor fundido: morre e fica mudo até o conserto */
  private apaga(): void {
    this.crank = 0;
    this.engine.running = false;
  }
  /** oficina: lataria e motor novos (`full`) ou só o bastante para rodar */
  mend(full: boolean): void {
    this.broken = false;
    this.engine.running = true;
    this.rig.dmg = full ? 0 : Math.min(this.rig.dmg, 35);
    if (full) {
      this.wreck.reset();
      this.dents[1].reset();
    } else this.wreck.set(this.rig.dmg);
  }
  private raspaT = new WeakMap<One, number>();
  /** o batido varreu até a mureta: amassa a ponta que pegou e solta faísca */
  private raspa(c: One, x: number, z: number, v: number): void {
    const t = performance.now();
    if (v < 0.9 || t - (this.raspaT.get(c) ?? -1e9) < 700) return;
    this.raspaT.set(c, t);
    const lat = -c.way * LANE_W + c.off + z * Math.sin(c.skew) + x * Math.cos(c.skew);
    this.road.sample(c.s + z * Math.cos(c.skew) - x * Math.sin(c.skew), O);
    const [sn, cs] = [Math.sin(O[3]), Math.cos(O[3])];
    const ld = Math.sign(lat);
    _v.set(O[0] + cs * lat, c.car.root.position.y + 0.75, O[2] - sn * lat);
    _v2.set(-cs * ld, 0, sn * ld);
    c.dents.hit(_v, _v2, Math.min(0.9, 0.2 + v / 9), c.len > 8 ? 1.25 : 1);
    if (c.dents.quebrou) this.solto.vidro(_v, new THREE.Vector3(0, 0, 0), 12, c.car.root.position.y);
  }
  /** bateu num carro: ele amassa e vai parar no acostamento; o caminhão amassa menos */
  private smash({ c, body, x, z, dv }: Pancada): void {
    if (dv < 1.5 || this.hitT > 0) return void (dv < 1.5 && this.traffic.buzina(c, true));
    this.hitT = 1.2;
    const side = -c.way * LANE_W + c.off > 0 ? 1 : -1;
    const k = Math.min(1, dv / 18);
    this.hurt(0.35 * dv ** 1.5, dv, body, x * 1.27, z);
    this.crush(body, x, z, k * 0.85);
    // o carro amassa do lado em que o caminhão está
    const r = c.car.root;
    r.updateWorldMatrix(true, true);
    const u = body < 0 ? this.rig.tr : this.rig.tl[body];
    _v.set(u.x + Math.sin(u.yaw) * z + Math.cos(u.yaw) * x * 1.27, r.position.y + 0.7, u.z + Math.cos(u.yaw) * z - Math.sin(u.yaw) * x * 1.27);
    r.worldToLocal(_v);
    const m = meia(c);
    _v.set(Math.max(-m, Math.min(m, _v.x)), 0.7, Math.max(-c.len / 2, Math.min(c.len / 2, _v.z)));
    _v2.set(Math.abs(_v.x) / m > Math.abs(_v.z) / (c.len / 2) ? -Math.sign(_v.x) : 0, 0, 0);
    if (!_v2.x) _v2.z = -Math.sign(_v.z || 1);
    c.marca3 = [_v.clone(), _v2.clone(), k];
    const em = r.localToWorld(_v.clone());
    c.dents.hit(em, _v2.transformDirection(r.matrixWorld), k, c.len > 8 ? 1.35 : 1);
    // vidro quebra e cai em cacos; a escada do Uno se solta do teto
    const vai = new THREE.Vector3(0, 0, c.v).transformDirection(r.matrixWorld).multiplyScalar(c.v);
    if (c.dents.quebrou) this.solto.vidro(em, vai, Math.min(46, 14 + Math.round(k * 40)), r.position.y);
    if (c.car.escada?.visible && dv > 2.5) {
      this.solto.cai(r, 1.42, vai, r.position.y);
      c.car.escada.visible = false;
    }
    this.descida.bateu(c, dv);
    this.traffic.smash(c, dv, side);
  }

  /** longe demais do zero a imagem treme: puxa o mundo de volta, tudo junto, sem ninguém ver */
  private rebase(): void {
    const { rig } = this;
    const dx = Math.round(rig.tr.x / 48) * 48;
    const dz = Math.round(rig.tr.z / 48) * 48;
    if (!this.land.shift(dx, dz)) return;
    for (const u of [rig.tr, ...rig.tl]) {
      u.x -= dx;
      u.z -= dz;
    }
    this.feel.snap();
    this.arrows.line(null);
    for (const q of [this.camera.position, this.camPos]) {
      q.x -= dx;
      q.z -= dz;
    }
    for (const o of [this.places.solids, this.radars, this.tail, this.front, this.spill, this.solto, this.via!]) o.shift(dx, dz);
    this.atmos.shift(dx, dz);
    this.pose(1, false);
  }
  /** onde estão o cavalo e a carreta na estrada */
  private where(): void {
    const { rig } = this;
    const b = this.bodies;
    b[0].s = rig.s;
    b[0].lat = rig.lat;
    b[0].v = rig.v;
    b[0].fore = 6.1;
    b[0].aft = this.haul.body ? 0.4 - this.cartRear : 1.2;
    const u = rig.tl[0];
    this.road.project(u.x, u.z, rig.s - u.len, PR);
    b[1].s = PR.s;
    b[1].lat = PR.lat;
    b[1].v = rig.coupled ? rig.v : 0;
    b[1].fore = u.len;
    b[1].aft = (this.haul.body ? 0.4 - this.cartRear : 2.2) + rig.tl.reduce((n, q, i) => n + (i ? q.len : 0), 0);
  }
  private descida!: Descida;
  private duros: Body[] = [];
  /** chegada: o caminhão reduz sozinho até a vaga e não passa por dentro do galpão. `dt` curto, freada macia */
  private encosta(h: number): void {
    const { rig, road } = this;
    if (!rig.coupled || this.load <= 0 || rig.v <= 0 || rig.s < road.L - 330) return;
    const porta = road.L - 92;
    const PATIO = 25 / 3.6;
    let max = PATIO;
    if (rig.s < porta) max = Math.sqrt(PATIO * PATIO + 2 * 1.5 * (porta - rig.s));
    else if (Math.abs(rig.lat + HALF + BAY.lat) < 5) max = Math.min(PATIO, 0.25 + Math.sqrt(2 * 0.9 * Math.max(0, road.L + BAY.along + 9 - rig.s)));
    if (rig.v > max) rig.v = Math.max(max, rig.v - 3.4 * h);
  }
  /** trânsito e batida: macia, sempre com limite de tranco */
  private cars(h: number): void {
    const { rig } = this;
    const b = this.bodies;
    this.where();
    this.mates?.touch(h, rig, b);
    const all = this.crowd;
    all.length = 0;
    all.push(...this.choque.resumo());
    if (this.mates) all.push(...this.mates.solid);
    if (this.escort) {
      this.escort.step(h, b[1], b[0].v, this.traffic.cars);
      all.push(this.escort.body);
      this.pilot!.step(h, b[0], rig.coupled && rig.s > 90, this.traffic.cars);
      all.push(this.pilot!.body);
    }
    this.traffic.open = this.haul.wide && rig.s > 60 ? [rig.s - 30, rig.s + 210] : null;
    this.traffic.chuva = this.rain;
    this.traffic.noite = Math.max(this.dark, this.nevoa * 0.8);
    this.traffic.farolAlto = this.alto && this.aceso && this.nevoa < 0.3;
    this.traffic.step(h, all);
    this.hitT -= h;
    this.choque.step(h);
  }

  /** placa e cerca: cai quem o cavalo ou a carreta pega */
  private derruba(h: number): void {
    const { rig } = this;
    const l = [{ x: rig.tr.x, z: rig.tr.z, yaw: rig.tr.yaw, re: 1.2, frente: 6.1 }];
    if (rig.coupled && !this.haul.body) for (const q of rig.tl) l.push({ x: q.x, z: q.z, yaw: q.yaw, re: 2.2, frente: q.len });
    const k = this.land.tomba.passo(h, rig.s, rig.v, l);
    if (!k) return;
    const f = Math.min(1, Math.abs(rig.v) / 14);
    toca(k > 1 ? 'lata' : 'mourao', 0.35 + 0.5 * f);
    // madeira fina e chapa: arranha, não quebra o caminhão
    if (rig.dmg < 60) rig.dmg += (k > 1 ? 0.6 : 0.25) * f;
    rig.v *= 1 - 0.015 * f;
  }
  private perto4: { d: number; x: number; y: number; z: number; f: number; dx: number; dz: number; w: number }[] = [];
  /** farol dos outros no chão: os quatro acesos mais perto da câmera */
  private outros(dark: number): void {
    const u = this.land.mat.u, l = this.perto4, cam = this.camera.position;
    l.length = 0;
    const bota = (o: THREE.Object3D, zf: number, w: number, f: number) => {
      const d = o.position.distanceTo(cam);
      if (d > 190) return;
      const a = o.rotation.y, dx = Math.sin(a), dz = Math.cos(a);
      l.push({ d, x: o.position.x + dx * zf, y: o.position.y + 0.8, z: o.position.z + dz * zf, f, dx, dz, w });
    };
    if (dark > 0.12) {
      for (const c of this.traffic.cars) if (!c.hurt && c.car.root.visible) bota(c.car.root, c.car.luz.zf, c.car.luz.x, dark * (c.alto ? 1 : 0.62));
      if (this.pilot && this.haul.wide) bota(this.pilot.car.root, 2.2, 0.62, dark * 0.62);
      l.sort((a, b) => a.d - b.d);
    }
    for (let i = 0; i < 4; i++) {
      const q = l[i];
      if (!q) {
        u.uOut.value[i].w = 0;
        continue;
      }
      // quem entra e sai da lista chega apagado: ninguém acende do nada
      u.uOut.value[i].set(q.x, q.y, q.z, q.f * Math.min(1, (190 - q.d) / 50));
      u.uOutD.value[i].set(q.dx, q.dz, q.w);
    }
  }
  private tachas: Tachas | null = null;
  /** farol alto de quem vem: o quanto ofusca e onde está na tela (0..1); quem desenha é o hud */
  readonly ofusca = { k: 0, x: 0.5, y: 0.5 };
  private clarao(dark: number): void {
    const o = this.ofusca, { rig } = this;
    let k = 0;
    if (dark > 0.3 && !this.olho)
      for (const c of this.traffic.cars) {
        const d = (c.s - rig.s);
        if (c.way > 0 || !c.alto || d < 4 || d > 260) continue;
        const f = Math.min(1, (260 - d) / 170) * Math.min(1, d / 14) * dark;
        if (f <= k) continue;
        _v.copy(c.car.root.position);
        _v.y += 0.9;
        _v.project(this.camera);
        if (_v.z > 1 || Math.abs(_v.x) > 1.15 || Math.abs(_v.y) > 1.2) continue;
        k = f;
        o.x = _v.x * 0.5 + 0.5;
        o.y = 0.5 - _v.y * 0.5;
      }
    o.k += (k - o.k) * (k > o.k ? 0.3 : 0.06);
  }
  /** desenho: caminhão, câmera, luzes, painel */
  pose(dt: number, snap = false): void {
    const { rig, feel, truck } = this;
    feel.apply(truck, [{ root: this.cart.root, body: this.cartBody, wheels: this.cart.wheels, axle: this.cart.axle }, ...this.atras.map((q) => ({ root: q.cart.root, body: q.corpo, wheels: q.cart.wheels, axle: q.cart.axle }))]);
    // depois de o caminhão andar neste quadro: a fumaça bate no vidro no lugar certo
    this.wreck.step(dt, rig.v);
    const hose = truck.kit().hoses;
    if (rig.coupled && this.cart.glad) hose?.pull(this.rigged!.rake.stance, this.cart.glad, dt, rig.ax, rig.ay, rig.v);
    else hose?.park();
    this.puff(dt);
    this.cam(dt, snap);
    this.traffic.draw(feel.k, rig.s - 560, rig.s + this.land.ahead + 60, this.camera.position, this.time);
    this.mates?.pose(this.road, dt, this.camera);
    this.shades();
    const L = this.atmos.env.sky.light;
    const dark = this.dark;
    const on = this.aceso;
    const f = on ? Math.max(0.15, dark) : 0;
    const inCab = this.view === 'cabine';
    beamU.uK.value = f * (this.tier >= 2 ? 0.5 : 1);
    this.beams.visible = f > 0.05 && !inCab;
    this.beams.children.forEach((o, i) => (o.visible = this.wreck.lamp[i]));
    this.signals(on);
    const yaw = feel.at(-1, 3);
    const sx = Math.sin(yaw);
    const cz = Math.cos(yaw);
    const x = feel.at(-1, 0);
    const y = feel.at(-1, 1);
    const z = feel.at(-1, 2);
    const u = this.land.mat.u;
    u.uHeadD.value.set(sx, 0, cz);
    u.uHead.value.set(x + sx * 6.1, y + 0.88, z + cz * 6.1, (this.spot ? 0.5 : 0.95) * f);
    u.uFar.value.set(this.wreck.lamp[0] ? 1 : 0, this.wreck.lamp[1] ? 1 : 0);
    this.outros(dark);
    u.uAlto.value += ((this.alto && on ? 1 : 0) - u.uAlto.value) * Math.min(1, dt * 14);
    const nev = this.nevoa;
    const mi = this.milha && this.temMilha && on ? f : 0;
    u.uMilha.value += (mi * 0.75 - u.uMilha.value) * Math.min(1, dt * 14);
    u.uAgua.value = this.molhado;
    this.veu?.luz(x + sx * 5.9, y, z + cz * 5.9, yaw, nev * (inCab ? 1 : 0.55), this.alto ? 0 : f, this.alto && on ? f : 0, mi);
    this.veu?.passa(dt);
    this.veu?.roda(this.traffic.cars, rig.s, Math.max(this.molhado, 0) * (this.rain > 0.1 || this.molhado > 0.4 ? 1 : 0), { x, y, z, v: rig.v, yaw, mm: this.mm });
    retroU.uRDir.value.set(sx, 0, cz);
    retroU.uRHead.value.set(x + sx * 5.9, y + 1, z + cz * 5.9, f);
    // olho de gato: só no asfalto e só acende com o farol
    this.tachas ??= new Tachas(this.scene, this.road, (s) => !(this.road as { rota?: { barro(s: number): boolean } }).rota?.barro(s) && !this.road.bridgeAt(s));
    this.tachas.passo(rig.s, dark > 0.25 ? f : 0, u.uAlto.value, x + sx * 5.9, z + cz * 5.9, sx, cz, this.camera.position);
    // noite de verdade na estrada; em volta de posto, pátio e cidade sobra a luz dos postes
    const poste = this.road.stops.some((q) => q.kind !== 'trevo' && Math.abs(q.s - rig.s) < (q.half ?? 60) + 60) || rig.s < 260 || rig.s > this.road.L - 260;
    const sky = this.atmos.env.sky;
    sky.breu += ((poste ? 0.45 : 1) - sky.breu) * Math.min(1, dt * 0.5);
    this.clarao(dark);
    ambiente('grilo', dark > 0.7 && this.rain < 0.05 && Math.abs(rig.v) < 4 ? 0.16 : 0);
    this.places.halo.opacity = Math.max(0, Math.min(1, (dark - 0.15) * 1.6)) * 0.85;
    if (this.spot) {
      const lp = Math.sin(-(feel.at(-1, 4) || 0));
      this.spot.forEach((q, i) => {
        const e = (i ? -1 : 1) * 0.875, m = this.alto ? 52 : 26;
        q.intensity = this.wreck.lamp[i] ? (this.alto ? 115 : 62) * f : 0;
        q.position.set(x + sx * 6.15 + cz * e, y + 0.95 + lp * 6, z + cz * 6.15 - sx * e);
        q.target.position.set(x + sx * m + cz * e * 1.6, y - (this.alto ? 0.2 : 0.8), z + cz * m - sx * e * 1.6);
      });
    }
    this.sun.target.position.set(this.camera.position.x, 0, this.camera.position.z);
    this.cabin(dt, inCab, on);
    // poeira da terra e barro sobem no vidro; a chuva e a oficina levam
    truck.glass.sujo = Math.min(1, this.sujeira) * (1 - 0.35 * this.rain);
    truck.glass.update(dt, inCab ? Math.max(this.rain, this.nevoa * 0.17) : 0, rig.v, { zenith: L.zenith, horizon: L.fogColor, sunColor: L.sunColor, dir: L.dir });
  }
  private cabin(dt: number, inCab: boolean, on: boolean): void {
    const { rig, truck, engine } = this;
    if (inCab !== this.fp) {
      this.fp = inCab;
      truck.cockpit.show(inCab, 0xffa53a);
      truck.paint.inside(inCab);
    }
    const g = rig.gear < 0 ? -1 : engine.gear;
    if (g !== this.gear) {
      this.gear = g;
      this.shift = 0.7;
    }
    this.shift = Math.max(0, this.shift - dt);
    const name = g < 0 ? 'R' : String(Math.max(1, g));
    const kmh = this.kmh;
    truck.cockpit.tick(dt, { steer: (this.feel.steer.v * voltas() * Math.PI * 2) / WHEEL_TURN, exact: true, gauges: { kmh, max: 120, rpm: rig.rpm, gear: name, fuel: this.fuel, temp: 0.5, load: this.load, bad: rig.dmg > 40 } });
    this.bracos?.update(dt, inCab);
    if (!inCab) return;
    truck.trim.led.value = this.dark;
    truck.doors.tick();
    truck.doors.rain(dt, this.renderer, inCab, this.rain, rig.v, truck.glass.fog, truck.glass.defrost);
    truck.sw.tick(dt, { radio: this.radio, hazard: this.hazard, air: truck.glass.defrost > 0, lamp: on, key: engine.running || this.crank > 0, window: truck.doors.open, hand: this.hand, ret: this.ret, blink: this.blink, wipe: truck.glass.wipe }, this.time % 0.76 < 0.4);
    truck.cluster.update(dt, { kmh, rpm: Math.min(1, engine.rpm / 2600), gear: name, fuel: this.fuel, temp: 0.5, tell: [this.hazard || this.blink < 0, this.hazard || this.blink > 0, on, false, rig.dmg > 40, truck.glass.fog > 0.3, truck.glass.wipe > 0, this.ctl.cruise > 0], km: rig.s / 1000, goal: this.goal }, this.dark);
    truck.nav.draw(dt, this.map);
    this.phone.draw(dt, this.pts, this.alert);
  }
  private pts: [number, number, number][] = Array.from({ length: 16 }, () => [0, 0, 0]);
  map = (x: CanvasRenderingContext2D, w: number, h: number): void => {
    const t = this.rig.tr;
    const c = Math.cos(t.yaw);
    const s = Math.sin(t.yaw);
    const near = [0.55, 1, 1.9][this.zoom];
    this.pts.forEach((p, i) => {
      this.road.sample(Math.min(this.road.L + 60, this.rig.s - 60 / near + (i * 26) / near), O);
      const dx = O[0] - t.x;
      const dz = O[2] - t.z;
      p[0] = (dx * c - dz * s) * near;
      p[2] = (dx * s + dz * c) * near;
    });
    drawNav(x, w, h, this.dark > 0.45, this.pts, `${Math.max(0, (this.road.L - this.rig.s) / 1000).toFixed(1)} km`, this.bend(), w > 400 ? this.limit : 0, this.around(near, c, s));
  };
  /** rios, ruas de cidade e entradas de posto que existem de verdade perto daqui */
  private around(near: number, c: number, s: number): Around {
    const { road, rig } = this;
    const lines: Around['lines'] = [];
    const at = (m: number, lat: number): [number, number] => {
      road.sample(Math.max(0, Math.min(road.L + 60, m)), O);
      const dx = O[0] + Math.cos(O[3]) * lat - rig.tr.x;
      const dz = O[2] - Math.sin(O[3]) * lat - rig.tr.z;
      return [(dx * c - dz * s) * near, (dx * s + dz * c) * near];
    };
    const seen = (m: number) => m > rig.s - 160 / near && m < rig.s + 420 / near;
    for (const b of road.bridges) {
      const m = (b.s0 + b.s1) / 2;
      if (seen(m)) lines.push({ river: true, w: (b.s1 - b.s0) * 0.6 * near, p: Array.from({ length: 17 }, (_, i) => at(m + road.riverBend(b, (i - 8) * 45), (i - 8) * 45)) });
    }
    for (const q of road.stops) {
      if (!seen(q.s)) continue;
      const h = q.half ?? 45;
      if (q.kind === 'town') for (const d of [-0.6, 0, 0.6]) lines.push({ river: false, w: 7 * near, p: [at(q.s + d * h, -130), at(q.s + d * h, 130)] });
      else lines.push({ river: false, w: 7 * near, p: [at(q.s - h * 0.7, 0), at(q.s - h * 0.4, q.side * 22), at(q.s + h * 0.4, q.side * 22), at(q.s + h * 0.7, 0)] });
    }
    const pinos: NonNullable<Around['pinos']> = (this.via?.avisos?.(rig.s) ?? []).filter((q) => seen(q.s)).map((q) => ({ kind: q.kind, at: at(q.s, 0) }));
    for (const q of road.stops) if (q.kind === 'station' && seen(q.s)) pinos.push({ kind: 'posto', at: at(q.s, q.side * 22) });
    const radar = this.radars.next(rig.s + 5);
    if (radar && seen(rig.s + 5 + radar[0])) pinos.push({ kind: 'radar', at: at(rig.s + 5 + radar[0], 0) });
    return { lines, pinos, name: this.rodovia?.br || `OT-${101 + ((this.goal.length * 37 + Math.round(road.L)) % 380)}` };
  }
  /** próxima curva de verdade: para que lado (+1 esquerda) e a quantos metros; null = reta até onde se vê */
  private bend(): { side: number; m: number } | null {
    const s0 = this.rig.s;
    for (let m = 20; m < 1500 && s0 + m < this.road.L; m += 20) {
      this.road.sample(s0 + m, O);
      if (Math.abs(O[4]) < 1 / 420) continue;
      return { side: Math.sign(O[4]), m };
    }
    return null;
  }
  private shades(): void {
    const im = this.shade.mesh;
    let n = 0;
    const put = (x: number, y: number, z: number, yaw: number, pitch: number, w: number, l: number, fwd: number) => {
      if (n >= im.instanceMatrix.count) return;
      _q.setFromEuler(_e.set(pitch, yaw, 0, 'YXZ'));
      _v.set(0, 0.05, fwd).applyQuaternion(_q);
      im.setMatrixAt(n++, _m.compose(_v.set(x + _v.x, y + _v.y, z + _v.z), _q, _v2.set(w, 1, l)));
    };
    // no mapa grande a sombra é a do sol, deitada para o lado certo
    const sol = this.via && this.land.carros ? this.land : null;
    sol?.carros!.begin();
    const deita = (x: number, y: number, z: number, yaw: number, pitch: number, w: number, l: number, h: number, fwd: number) => sol?.veiculo(x + Math.sin(yaw) * fwd, y - Math.sin(pitch) * fwd, z + Math.cos(yaw) * fwd, yaw, pitch, w, l, h);
    const f = this.feel;
    for (const [w, l] of [[4.4, 9.6], [3.4, 8]]) put(f.at(-1, 0), f.at(-1, 1), f.at(-1, 2), f.at(-1, 3), f.at(-1, 4), w, l, 1.9);
    const N = this.haul.len;
    deita(f.at(-1, 0), f.at(-1, 1), f.at(-1, 2), f.at(-1, 3), f.at(-1, 4), 2.5, this.haul.body ? 9 : 6.6, 3.5, this.haul.body ? 1.1 : 1.9);
    deita(f.at(0, 0), f.at(0, 1), f.at(0, 2), f.at(0, 3), f.at(0, 4), 2.6, N, 3.4, N * 0.42);
    const wide = Math.max(0, this.haul.w - 2.6) * this.load;
    for (const [w, l] of [[4.2 + wide, N + 6], [3.2 + wide, N + 4]]) put(f.at(0, 0), f.at(0, 1), f.at(0, 2), f.at(0, 3), f.at(0, 4), w, l, N * 0.42);
    if (this.escort) {
      const p = this.escort.car.root;
      put(p.position.x, p.position.y, p.position.z, p.rotation.y, p.rotation.x, 3, 6.4, 0);
      const q = this.pilot!.car.root;
      put(q.position.x, q.position.y, q.position.z, q.rotation.y, q.rotation.x, 3, 6.4, 0);
    }
    for (const c of this.traffic.cars) {
      const p = c.car.root;
      if (!p.visible) continue;
      put(p.position.x, p.position.y, p.position.z, p.rotation.y, p.rotation.x, c.car.pesado ? 3.8 : 3, c.len + 1.8, 0);
      deita(p.position.x, p.position.y, p.position.z, p.rotation.y, p.rotation.x, c.len > 9 ? 2.4 : 1.8, c.len, c.len > 9 ? 3.4 : c.len > 6 ? 2.8 : 1.5, 0);
    }
    if (this.mates)
      for (const m of this.mates.all.values())
        for (const [o, l, fwd] of m.on && m.pal!.root.visible ? ([[m.pal!.root, 9.4, 1.9], [m.cart!.cart.root, m.len + 5.5, m.len * 0.42]] as const) : []) put(o.position.x, o.position.y, o.position.z, o.rotation.y, o.rotation.x, 4.2, l, fwd);
    sol?.carros!.end();
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
  }

  /** vista do helicóptero da reportagem (só parado, perto de um acidente) */
  heli = false;
  get temHeli(): boolean {
    return this.via?.helicoptero?.() ?? false;
  }
  private lente = 0;
  private cam(dt: number, snap: boolean): void {
    const { rig, camera: cam, feel, look } = this;
    if (this.olho) return this.olho.cam(cam, dt);
    look.t += dt;
    this.lente = (this.heli && this.view !== 'cabine' && this.via?.filma?.(cam, look.yaw * 0.4, look.pitch * 0.3)) || 0;
    if (this.lente) return void this.camPos.copy(cam.position);
    this.heli = false;
    // na cabine a cabeça volta logo; de fora a câmera fica onde a pessoa deixou e só volta sozinha correndo
    const fica = this.view !== 'cabine';
    if (look.t > (fica ? 9 : 1.6) && this.view !== 'patio' && (!fica || Math.abs(rig.v) > 6)) {
      look.yaw = wrap(look.yaw);
      const q = Math.exp(-dt * (fica ? 1.2 : 3));
      look.yaw *= q;
      look.pitch *= q;
    }
    const x = feel.at(-1, 0);
    const y = feel.calmo;
    const z = feel.at(-1, 2);
    const yaw = feel.at(-1, 3);
    if (this.view === 'cabine') {
      // cabeça com mola própria: sente o arranque, a freada e o buraco
      this.truck.root.updateWorldMatrix(true, true);
      this.truck.cockpit.camera(cam, look.yaw, look.pitch);
      _v.set(-feel.extra(5) * 0.6, feel.extra(3) * 0.5, feel.extra(4) * 0.5).applyQuaternion(cam.quaternion);
      cam.position.add(_v);
      cam.quaternion.multiply(_q.setFromEuler(_e.set(-feel.extra(4) * 0.5, 0, feel.extra(5) * 0.4)));
      this.camPos.copy(cam.position);
      this.camYaw = yaw;
      return;
    }
    if (this.view !== 'patio' && this.view !== 'carga' && this.view !== 'descarga') this.still = '';
    if (this.view === 'descarga') {
      // de trás, pela porta do galpão: a carga sai na direção da câmera
      const w = feel.at(0, 3);
      const a = w + Math.PI - 0.2 + look.yaw;
      const d = this.haul.grain ? 13 : this.haul.body ? 14 : 24;
      const cx = feel.at(0, 0) + Math.sin(w) * 3;
      const cz = feel.at(0, 2) + Math.cos(w) * 3;
      const cy = feel.at(0, 1);
      cam.position.set(cx + Math.sin(a) * d, cy + (this.haul.grain ? 2.6 : 4.4), cz + Math.cos(a) * d);
      cam.lookAt(cx, cy + (this.haul.grain ? 1.4 : 2.2), cz);
      this.camPos.copy(cam.position);
      this.still = this.view;
      return;
    }
    if (this.view === 'patio' || this.view === 'carga') {
      const load = this.view === 'carga';
      const a = yaw + (load ? 2.35 : -0.62 + Math.sin(this.time * 0.12) * 0.22) + look.yaw;
      const d = load ? (this.haul.grain || this.haul.body ? 15 : 18) : 11.5;
      const on = this.haul.body ? 0.8 : 5;
      const cx = load ? feel.at(0, 0) + Math.sin(yaw) * on : x + Math.sin(yaw) * 2.2;
      const cz = load ? feel.at(0, 2) + Math.cos(yaw) * on : z + Math.cos(yaw) * 2.2;
      _v.set(cx + Math.sin(a) * d, y + (load ? 7.5 : 3.1) + look.pitch * 6, cz + Math.cos(a) * d);
      // ao entrar na vista, corta direto: deslizar passava por dentro da carreta
      this.camPos.lerp(_v, snap || this.still !== this.view ? 1 : Math.min(1, dt * 2.4));
      this.still = this.view;
      cam.position.copy(this.camPos);
      cam.lookAt(cx, y + 1.9, cz);
      this.camYaw = yaw;
      return;
    }
    // debaixo de cobertura (bomba, galpão) a câmera chega perto e abaixa: telhado nenhum tapa o caminhão
    const under = this.covered() ? 1 : 0;
    this.roof = snap ? under : this.roof + (under - this.roof) * Math.min(1, dt * 2.5);
    // solto perto da carreta: a câmera sobe e recua para caber o caminhão e ela
    const hk = rig.coupled ? 0 : 1;
    this.hitchK = snap ? hk : this.hitchK + (hk - this.hitchK) * Math.min(1, dt * 1.6);
    const far = this.view === 'longe';
    let want = yaw + wrap(feel.at(0, 3) - yaw) * 0.5;
    if (rig.v < -0.3 && rig.coupled) want = feel.at(0, 3);
    this.camYaw += wrap(want - this.camYaw) * (snap ? 1 : Math.min(1, dt * 2.6));
    const a = this.camYaw + look.yaw;
    // esfera em volta do caminhão: distância, altura (ângulo) e giro livres; o chão segura embaixo
    const d0 = ((far ? 29 : 16.5) + (far ? 0 : 5) * this.hitchK) * (1 - this.roof) + 14.5 * this.roof;
    const h0 = ((far ? 13 : 4.6) + (far ? 0 : 5.5) * this.hitchK) * (1 - this.roof) + 2.5 * this.roof;
    const D = Math.hypot(d0, h0) * (this.roof > 0.5 ? Math.min(1, look.zoom) : look.zoom);
    const e = Math.max(-0.16, Math.min(this.roof > 0.5 ? 0.26 : 1.45, Math.atan2(h0, d0) + look.pitch));
    // baixa e por trás, a câmera passa da ponta da carreta em vez de entrar nela
    const atras = rig.coupled && !this.haul.body ? Math.max(0, Math.cos(a - feel.at(0, 3)) - 0.8) * 5 : 0;
    const d = Math.max(Math.cos(e) * D, (rig.tl.reduce((n, q) => n + q.len, 0) + 10) * Math.min(1, atras * 1.6) * Math.max(0, Math.min(1, (0.3 - e) / 0.16)));
    const tx = x + Math.sin(yaw) * 3.4;
    const tz = z + Math.cos(yaw) * 3.4;
    const ty = y + 2.5 - Math.max(0, 1 - look.zoom) * 0.8;
    const cx = tx - Math.sin(a) * d;
    const cz = tz - Math.cos(a) * d;
    this.road.project(cx, cz, rig.s - d, PR);
    this.road.sample(PR.s, O);
    const cy = Math.max(ty + Math.sin(e) * D, this.road.ground(PR.s, PR.lat, O[1]) + 0.6);
    // presa na distância certa: só a altura e o rumo têm mola (sem tremer nem ficar para trás em velocidade)
    this.camPos.set(cx, snap ? cy : this.camPos.y + (cy - this.camPos.y) * Math.min(1, dt * (look.t < 0.6 ? 18 : 5)), cz);
    cam.position.copy(this.camPos);
    cam.lookAt(tx, ty, tz);
  }
  private hitchK = 0;
  private roof = 0;
  private covered(): boolean {
    const { road, rig } = this;
    if (rig.lat > -HALF - 5) return false;
    if (Math.abs(rig.s - 3 - road.L - BAY.along) < 32 && rig.lat > -HALF - BAY.lat - 6) return true;
    return rig.lat > -HALF - 24 && road.stops.some((q) => q.kind === 'station' && Math.abs(q.s - rig.s + 4) < 30);
  }
  /** caminhão para o lado, quando um painel ocupa a direita (ou embaixo, em pé) */
  setShift(on: boolean): void {
    this.shifted = on;
    if (!on) this.camera.clearViewOffset();
  }
  private shifted = false;
  private abre = 0;
  /** cabine em resolução cheia por cima do mundo (nível 1 para cima) */
  private sharp: Sharp | null = null;
  /** pixels por ponto: do mundo (o do nível) e o da cabine */
  res = { world: 1, cab: 1 };
  private sharpOn = false;
  render(W: number, H: number, dt: number): void {
    const cam = this.camera;
    const inCab = this.view === 'cabine';
    const split = inCab && this.sharp && this.res.cab > this.res.world * 1.05 ? this.sharp : null;
    const pr = split ? this.res.cab : this.res.world;
    if (Math.abs(this.renderer.getPixelRatio() - pr) > 1e-3) this.renderer.setPixelRatio(pr);
    if (!split && this.sharpOn) this.sharp!.off(this.atmos.env.post);
    this.sharpOn = !!split;
    cam.aspect = W / H;
    cam.fov = this.lente ? this.lente * (W / H < 1.2 ? 1.5 : 1) : this.olho ? this.olho.fov * (W / H < 1.2 ? 1.3 : 1) : W / H < 1.2 ? 70 : inCab ? 64 : 52;
    // velocidade se sente: a vista abre aos poucos até 100 km/h
    this.abre += (Math.min(1, Math.max(0, Math.abs(this.kmh) - 25) / 75) - this.abre) * Math.min(1, dt * 1.6);
    if (!this.lente && !this.olho && (inCab || this.view === 'fora')) cam.fov += this.abre * (inCab ? 7 : 9);
    cam.near = this.olho?.near ?? (inCab ? 0.1 : 0.5);
    if (this.shifted) cam.setViewOffset(W, H, W > H ? W * 0.23 : 0, W > H ? 0 : H * 0.24, W, H);
    cam.updateProjectionMatrix();
    this.land.update(cam, dt, this.rig.s, this.rain);
    this.via?.quadro(cam, dt, this.rig.s, this.time);
    this.efeitos ??= new Efeitos(this.scene, this.atmos.env.particles, this.tier);
    this.efeitos.update(dt, cam.position, this.truck.root, this.engine.running && !this.broken ? Math.max(this.ctl.gas, this.ctl.cruise > 0 ? 0.35 : 0) : -1, this.rig.v, { noite: this.atmos.env.sky.light.night, chuva: this.rain, dentro: inCab });
    if (inCab) this.truck.cockpit.mirrorPass(this.renderer, this.scene, this.tier);
    this.atmos.eye(inCab ? 'cabine' : 'fora');
    this.sideView();
    const rear = this.reversing && this.backAt[2] > 0;
    if (rear) {
      this.rearView();
      this.back.take(this.renderer, this.scene, this.tier);
    }
    if (split) split.world(this.renderer, cam, this.atmos.env.post, this.res.world / this.res.cab, () => this.atmos.render(dt));
    else this.atmos.render(dt);
    // a gota do vidro da porta entorta a imagem do quadro anterior
    if (inCab && this.rain > 0.02) glassCapture(this.renderer, this.atmos.env.quality);
    split?.cab(this.renderer, cam);
    if (this.mirror && this.espelha) this.inset(W, H);
    if (rear) this.back.draw(this.renderer, W, H, this.backAt);
  }
  /* ---------------- espelho na tela ---------------- */
  private mc = new THREE.PerspectiveCamera(34, 0.68, 0.2, 170);
  private mrt: THREE.WebGLRenderTarget | null = null;
  private mq: { s: THREE.Scene; c: THREE.OrthographicCamera; m: THREE.MeshBasicMaterial } | null = null;
  private mn = 0;
  private sideView(): void {
    if (!this.mirror) return;
    if (this.mrt && this.mn++ % (this.tier >= 2 ? 3 : 5)) return;
    this.mrt ??= new THREE.WebGLRenderTarget([96, 128, 176, 240][this.tier], [141, 188, 259, 353][this.tier], { type: THREE.HalfFloatType });
    const { renderer: r } = this;
    const sd = this.mirror === 1 ? 1 : -1;
    // presa na lataria da cabine: treme, inclina e tomba junto; para fora do vidro lateral, nunca dentro da carreta
    const cab = this.truck.cab;
    cab.updateWorldMatrix(true, false);
    this.mc.position.set(sd * 1.72, 2.55, 4.9).applyMatrix4(cab.matrixWorld);
    this.mc.quaternion.setFromRotationMatrix(cab.matrixWorld).multiply(_q.setFromEuler(_e.set(-0.075, sd * 0.12, 0, 'YXZ')));
    const was = r.getRenderTarget();
    const su = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.mrt);
    r.render(this.scene, this.mc);
    r.setRenderTarget(was);
    r.shadowMap.autoUpdate = su;
  }
  /** retângulo do espelho em pontos da tela: [direita, topo, largura, altura] */
  readonly mirrorAt = [64, 14, 92, 135];
  private inset(W: number, H: number): void {
    const { renderer: r } = this;
    if (!this.mq) {
      const m = new THREE.MeshBasicMaterial({ map: this.mrt!.texture, depthTest: false, side: THREE.DoubleSide });
      const s = new THREE.Scene();
      const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: 0x08090b, depthTest: false }));
      const q = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 1.9), m);
      q.renderOrder = 1;
      // espelho inverte os lados
      q.scale.x = -1;
      s.add(back, q);
      this.mq = { s, c: new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1), m };
    }
    const [rt, tp, w, h] = this.mirrorAt;
    const auto = r.autoClear;
    r.autoClear = false;
    r.setScissorTest(true);
    r.setViewport(W - rt - w, H - tp - h, w, h);
    r.setScissor(W - rt - w, H - tp - h, w, h);
    r.render(this.mq.s, this.mq.c);
    r.setScissorTest(false);
    r.setViewport(0, 0, W, H);
    r.autoClear = auto;
  }
  /* ---------------- luzes do conjunto ---------------- */
  private signals(on: boolean): void {
    const { ctl, rig, lamps } = this;
    const cam = this.camera.position;
    lamps.begin();
    const stop = (ctl.brake > 0.05 || this.hand) && rig.gear > 0 ? 1 : 0;
    const beat = this.time % 0.76 < 0.4;
    // o relé da seta: tic ao acender, tac ao apagar; de fora quase não se ouve
    if (beat !== this.rele) {
      this.rele = beat;
      if (this.blink || this.hazard) toca(beat ? 'seta-tic' : 'seta-tac', this.view === 'cabine' ? 0.55 : 0.16);
    }
    const L = beat && (this.hazard || this.blink < 0) ? 1 : 0;
    const R = beat && (this.hazard || this.blink > 0) ? 1 : 0;
    const fim = this.atras.at(-1);
    const c = fim?.cart.root ?? this.cart.root;
    const t = this.truck.root;
    const rear = fim?.rear ?? this.cartRear;
    const tall = this.cartLamp + (fim ? 0 : this.rigged!.rake.at(rear));
    for (const s of [1, -1]) {
      const b = s > 0 ? L : R;
      if (rig.coupled) {
        lamps.put(c, s * 1.02, tall, rear, stop ? 0.62 : 0.34, 0xff2a14, stop ? 1 : on ? 0.5 : 0, true, cam);
        lamps.put(c, s * 0.82, tall, rear, 0.55, 0xff9a1c, b, true, cam);
        if (rig.gear < 0) lamps.put(c, s * 0.66, tall, rear, 0.62, 0xffffff, 1, true, cam);
      } else {
        if (rig.gear < 0) lamps.put(t, s * 0.55, 0.9, -1.75, 0.6, 0xffffff, 1, true, cam);
        lamps.put(t, s * 0.95, 0.9, -1.75, stop ? 0.6 : 0.34, 0xff2a14, stop ? 1 : on ? 0.5 : 0, true, cam);
        lamps.put(t, s * 0.75, 0.9, -1.75, 0.5, 0xff9a1c, b, true, cam);
      }
      // o próprio farol brilhando, visto de fora
      if (on && this.wreck.lamp[s > 0 ? 0 : 1] && this.view !== 'cabine') lamps.put(t, s * 0.875, 0.88, 6.16, this.alto ? 1.1 : 0.62, 0xfff0d0, Math.max(0.3, this.dark), false, cam);
      lamps.put(t, s * 1.2, 0.9, 5.62, 0.55, 0xff9a1c, b, false, cam);
    }
    lamps.end();
    this.luzRe(rig.gear < 0 && this.dark > 0.15, rig.coupled ? c : t, rig.coupled ? rear : -1.75);
  }
  private re: THREE.Mesh | null = null;
  /** luz branca de ré clareando o chão atrás; some aos poucos nas bordas */
  private luzRe(on: boolean, pai: THREE.Object3D, z: number): void {
    if (!on) {
      if (this.re) this.re.visible = false;
      return;
    }
    if (!this.re) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 64;
      const g = cv.getContext('2d')!;
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, 'rgba(255,255,255,.85)');
      r.addColorStop(0.45, 'rgba(255,255,255,.3)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
      const m = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), color: 0xe8efff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      this.re = new THREE.Mesh(new THREE.PlaneGeometry(7, 9).rotateX(-Math.PI / 2), m);
      this.re.renderOrder = 3;
    }
    if (this.re.parent !== pai) pai.add(this.re);
    this.re.visible = true;
    this.re.position.set(0, 0.07, z - 3.4);
    (this.re.material as THREE.MeshBasicMaterial).opacity = Math.min(0.55, this.dark * 0.6);
  }
  /** z da lanterna traseira da carreta */
  private cartRear = -1.72;
  private cartLamp = 1.12;
  /* ---------------- engate ---------------- */
  /** 'soltar' com a carreta presa, 'engatar' com o pino no lugar, null se não dá agora */
  get hookable(): 'soltar' | 'engatar' | null {
    const { rig } = this;
    if (Math.abs(rig.v) > 0.25) return null;
    if (this.haul.body) return null;
    // soltar no meio do caminho não tem botão: a entrega e o telefone é que soltam
    if (rig.coupled) return null;
    const u = rig.tl[0];
    const px = u.x + Math.sin(u.yaw) * u.len;
    const pz = u.z + Math.cos(u.yaw) * u.len;
    const qx = rig.tr.x + Math.sin(rig.tr.yaw) * 0.35;
    const qz = rig.tr.z + Math.cos(rig.tr.yaw) * 0.35;
    return Math.hypot(px - qx, pz - qz) < 1.3 && Math.abs(wrap(u.yaw - rig.tr.yaw)) < 0.6 ? 'engatar' : null;
  }
  hook(): void {
    const { rig } = this;
    const k = this.hookable;
    if (!k) return;
    rig.coupled = k === 'engatar';
    this.feet();
  }
  /** encosta e endireita na faixa (socorro) */
  rescue(): void {
    this.rig.placeAt(Math.max(START, Math.min(this.road.L - 30, this.rig.s)), LANE);
    this.settle();
  }
  /** viagem retomada (trip.ts): o conjunto já foi posto no lugar; o amassado volta no corpo e tudo assenta ali */
  wake(dmg: number, goods: number): void {
    this.rig.dmg = dmg;
    this.goods = goods;
    if (this.load) this.setLoad(this.load);
    this.wreck.set(dmg);
    this.feet();
    this.rig.step(0.001, { steer: 0, gas: 0, brake: 1, simple: false, cruise: 0, sel: 1 });
    this.settle();
  }
  private settle(): void {
    this.traffic.clear(this.rig.s - 24, this.rig.s + 24);
    this.where();
    this.escort?.reset(this.bodies[1]);
    this.pilot?.reset(this.rig.s);
    // a escolta nasce longe do caminhão: abre lugar para ela também, senão aparece dentro de outro carro
    for (const c of [this.escort, this.pilot]) if (c) this.traffic.clear(c.body.s - 14, c.body.s + 14);
    this.feel.snap();
    this.pose(1, true);
  }
  get lost(): boolean {
    const { rig } = this;
    return rig.jack || (Math.abs(rig.v) < 0.6 && Math.abs(rig.lat) > HALF + 2 && !this.road.pad(rig.s, rig.lat));
  }
  /** chão e paredes do lugar, para quem anda a pé (posto/pe.ts) */
  get lugar(): Places {
    return this.places;
  }
  /** a carreta presa, para a cozinha lateral e a lavagem */
  get carreta(): { root: THREE.Object3D; body: THREE.Object3D; wheels: THREE.Object3D[]; len: number } {
    return { root: this.cart.root, body: this.cartBody, wheels: this.cart.wheels, len: this.haul.len };
  }
  dispose(): void {
    tempo(0, 0, 0);
    cala();
    this.tachas?.dispose();
    this.veu?.dispose();
    motor.stop();
    this.bracos?.dispose();
    this.close();
    this.shade.dispose();
    this.back.dispose();
    this.sharp?.dispose();
    this.efeitos?.dispose();
    if (this.re) {
      const m = this.re.material as THREE.MeshBasicMaterial;
      m.map?.dispose();
      m.dispose();
      this.re.geometry.dispose();
    }
    this.atmos.dispose();
    this.cartSkins?.dispose();
    this.truck.dispose();
    disposeGlass();
    this.scene.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  }
}
