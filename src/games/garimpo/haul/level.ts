/* ============================================================
 *  GARIMPO — A ESTRADA (fase separada, em pedaços de 160 m carregados à frente).
 *  Pátio (engatar as carretas de ré) → rodovia com curvas, morros, pontes, postos,
 *  paradas e cidades → destino (desengatar e receber). Mesmo céu/hora/clima do
 *  garimpo (weather.ts + paleta do céu), neblina e pouca distância de desenho para
 *  tablets velhos, árvores da natureza compartilhada instanciadas, trânsito leve,
 *  rádio, piloto automático, pular trechos nas paradas.
 *  Sem alocação por quadro (vetores do módulo; malhas só ao carregar pedaço).
 * ============================================================ */
import * as THREE from 'three';
import { motor } from '../sound';
import { t } from '../../../i18n';
import { sfx } from '../../../3d/common/sfx';
import { audio } from '../../../core/audio';
import type { Tier } from '../../../core/quality';
import { bindButton, type BoundButton } from '../../../ui/touch';
import { btn, Dash, ensureHudDefs, H3I, pedals, SteerWheel, type H3Icon } from '../../../ui/hud3d';
import { BlobShadows } from '../../../3d/nature';
import { gfxTime, syncWater, type Environment } from '../../../3d/gfx';
import { geom } from '../../../3d/model/mb';
import { S, solidMat } from '../../../3d/model/mats';
import { notify } from '../../../ui/notify';
import { Atmos } from '../atmos';
import { buildLampPost, LAMP_H } from '../scenery';
import { setLod } from '../kit';
import { weather } from '../weather';
import type { World } from '../world';
import { RI } from '../rp/icons';
import { beam, beamU, glowTex, SkyRig } from '../rp/sky';
import { Radio } from '../rp/sound';
import type { Ctx } from '../rp/events';
import { DESTS, RIG_TANK, type Trip } from './freight';
import { type CargoKit, type Env, jobOf, makeKit } from './cargo';
import { drawMap } from '../models/cockpit';
import type { TrailerParts } from '../models/trailers';
import { buildHouse } from './buildings';
import { buildClutter, buildPump, buildShop, buildSign, buildTotem } from './models';
import { buildTraffic, type Car } from './cars';
import { chunkGeo, deckGeo, FarLand, riverGeo, riverMaterial, roadMaterial } from './ground';
import { fence, Green, powerline, signs, structures } from './roadside';
import { HALF, Road, SHOULDER, YARD, type Stop } from './road';
import { LANE, Rig } from './rig';
import { hwRepair } from '../repair/highway'; // CONSERTOS: rampas de escape e freio que falha

const CH = 160;
/** névoa de base do Atmos por nível: a estrada pede a mesma visibilidade em todos */
const FOG_OF = [0.0155, 0.0115, 0.0085, 0.0058];
const NAMES = ['Boa Vista', 'Água Clara', 'São Jorge', 'Pedra Lisa', 'Lagoa Seca', 'Serra Verde', 'Vale do Sol', 'Rio Fundo', 'Morro Alto', 'Bom Jardim', 'Ouro Fino', 'Campo Belo', 'Santa Rita', 'Três Pontes', 'Canaã', 'Buriti', 'Ipê Roxo', 'Jatobá', 'Taquara', 'Aroeira'];
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _qs = new THREE.Quaternion();
const _es = new THREE.Euler();
const _ms = new THREE.Matrix4();
const P5 = [0, 0, 0, 0, 0];

export interface HaulHost {
  renderer: THREE.WebGLRenderer;
  root: HTMLElement;
  diff: number;
  expert: () => boolean;
  tier: Tier;
  seed: number;
  money: () => number;
  /** paga (false = sem dinheiro) */
  spend: (n: number) => boolean;
  dieselPrice: number;
  fuelOn: boolean;
  /** dispara um evento (estrada/cidade) e espera o cartão fechar */
  event: (c: Partial<Ctx>) => Promise<void>;
  /** ações do lugar (botões grandes à direita) */
  actions: (list: { id: string; icon: keyof typeof RI; label: string; sub?: [keyof typeof RI, string]; cls?: string; run: () => void }[]) => void;
  sleep: (hours: number | null) => Promise<void>;
  eat: () => void;
  energyLow: () => boolean;
  pause: () => void;
  /** fim: entregue (true) */
  arrive: () => void;
  say: (s: string) => void;
  /** cor do jogador (luvas e manga na cabine) */
  color: number;
}

interface Chunk {
  i: number;
  grp: THREE.Group;
  /** árvores e moitas plantadas (números no campo da mata) */
  green: number[];
}

export class Highway {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.5, 1500);
  readonly road: Road;
  readonly rig: Rig;
  private sun = new THREE.DirectionalLight(0xfff0d0, 2.4);
  private hemi = new THREE.HemisphereLight(0xdfefff, 0x6a5a3a, 2);
  private sky: SkyRig;
  private atmos: Atmos;
  private chunks = new Map<number, Chunk>();
  private roadMat: ReturnType<typeof roadMaterial>;
  private waterMat: THREE.ShaderMaterial;
  private far: FarLand;
  private green: Green;
  private shade: BlobShadows;
  private haloMat: THREE.SpriteMaterial;
  private tractor: THREE.Group;
  private trailers: TrailerParts[] = [];
  private beams: THREE.Group;
  private spot: THREE.SpotLight | null = null;
  private cars: { g: Car; s: number; v: number; lat: number; way: 1 | -1 }[] = [];
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private camYaw = 0;
  camMode = 0;
  /** testes: câmera alta de lado (mostra a composição inteira na curva) */
  camSide = false;
  camSideSign = 0;
  private time = 0;
  private ahead: number;
  // HUD
  private hud: HTMLDivElement;
  private wheel: SteerWheel;
  private dash = new Dash(120, 'wrench');
  private btns: BoundButton[] = [];
  private held = { gas: false, brake: false };
  private keys = new Set<string>();
  private ctl = { steer: 0, gas: 0, brake: 0, simple: true, cruise: 0 };
  private radio = new Radio();
  private nextEv: number;
  private visited = new Set<number>();
  private busy = false;
  private pr = { s: 0, lat: 0 };
  private uiT = 0;
  private inCab = false;
  /** testes: sem eventos pelo caminho */
  noEvents = false;
  private lastHud = '';
  private hint: HTMLDivElement;
  private riskEl: HTMLDivElement;
  private towT = 0;
  private hitchHelpT = 0;
  readonly trip: Trip;
  /** o que vai no caminhão (haul/cargo.ts) */
  readonly kit: CargoKit;
  /** parado cuidando da carga: câmera perto, botões da carga */
  work = false;
  private unloading = false;
  private env: Env = { dt: 0, v: 0, ax: 0, ay: 0, bump: 0, rain: 0, wind: 0, time: 0 };
  private lastV = 0;
  private lastYaw = 0;
  private lastChips = '';
  private cargoEl!: HTMLDivElement;
  private destName: string;

  constructor(
    private host: HaulHost,
    trip: Trip,
  ) {
    this.trip = trip;
    const dest = DESTS[trip.dest];
    this.destName = dest.name();
    this.road = new Road(host.seed ^ (trip.dest * 7919), dest.km);
    const tier = host.tier;
    this.ahead = [480, 560, 720, 800][tier];
    // céu, luz, névoa e chuva do módulo comum; o SkyRig só cuida do raio e do escuro dos faróis
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.atmos = new Atmos(host.renderer, this.scene, this.camera, this.sun, this.hemi, tier, '#6a7048', 0.0021 / FOG_OF[tier]);
    const fake = { atmos: this.atmos, scene: this.scene, sun: this.sun, hemi: this.hemi, camera: this.camera, tier } as unknown as World;
    this.sky = new SkyRig(fake, tier, []);
    this.roadMat = roadMaterial(tier);
    this.waterMat = riverMaterial(this.gfx.quality, this.gfx.sky);
    this.far = new FarLand(this.road, this.roadMat, tier);
    this.scene.add(this.far.mesh);
    this.shade = new BlobShadows(this.scene, 24, 0.8);
    this.haloMat = new THREE.SpriteMaterial({ map: glowTex(), color: 0xffd890, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, opacity: 0 });
    this.green = new Green(this.road, this.scene, host.renderer, tier);
    // cavalo + carretas
    setLod(tier <= 1 ? 1 : 0);
    const kit = (this.kit = makeKit(trip));
    this.tractor = kit.truck.root;
    this.scene.add(this.tractor, kit.world);
    const n = kit.n;
    for (const tp of kit.trailers) {
      this.scene.add(tp.root);
      this.trailers.push(tp);
    }
    this.rig = new Rig(this.road, n, kit.len);
    this.rig.loadT = kit.load();
    this.rig.dmg = trip.dmg;
    this.rig.onHit = (k) => {
      if (k >= 1) {
        sfx.crash();
        audio.fail();
      }
    };
    // faróis
    this.beams = new THREE.Group();
    for (const sx of [1, -1]) {
      const b = beam(11, 2.4);
      b.position.set(sx * 0.95, 1.0, 5.95);
      this.beams.add(b);
    }
    this.tractor.add(this.beams);
    if (tier >= 1) {
      this.spot = new THREE.SpotLight(0xfff0d0, 0, 70, 0.55, 0.5, 1);
      this.scene.add(this.spot, this.spot.target);
    }
    // trânsito: os da mão contrária e um que vai na frente, devagar
    for (let i = 0; i < [3, 4, 5, 6][tier]; i++) {
      const g = buildTraffic(i);
      this.scene.add(g.root);
      this.cars.push({ g, s: trip.s + 160 + i * 190, v: 18 + ((i * 7) % 5) * 1.3, lat: 1.95, way: -1 });
    }
    // começo: pátio (engatar) ou retomada da viagem
    if (trip.coupled) {
      this.rig.coupled = true;
      this.rig.placeAt(trip.s, LANE);
    } else {
      // carretas paradas atrás, cavalo 7 m à frente (dar ré para engatar)
      this.rig.coupled = false;
      this.rig.placeAt(-YARD + 30 + n * kit.len + 10, LANE, 7);
    }
    this.nextEv = Math.max(400, trip.s + 500 + Math.random() * 400);
    for (const st of this.road.stops) if (st.s < trip.s) this.visited.add(st.s);
    this.yard();
    this.stream(true);
    this.syncMeshes();
    this.snapCam();
    // HUD
    this.hud = document.createElement('div');
    this.hud.className = 'hw-hud';
    ensureHudDefs();
    this.hud.classList.add('h3-root');
    const pin: Record<string, H3Icon> = { station: 'fuel', rest: 'rest', town: 'home', dest: 'flag' };
    this.hud.innerHTML = `
      <div class="hw-tr">${btn('sm hw-radio', 'radio', t('gb.haul.radio', 'Rádio'))}${btn('sm hw-cam', 'camera', t('gb.haul.cam', 'Trocar câmera'))}${btn('sm hw-pause', 'pause', t('gb.paused', 'Pausa'))}</div>
      <div class="hw-prog"><div class="hw-road"><i class="hw-done"></i>${this.road.stops
        .map((st) => `<span class="hw-st" data-s="${st.s}" style="left:${((st.s / this.road.L) * 100).toFixed(1)}%">${H3I[pin[st.kind] ?? 'flag']}</span>`)
        .join('')}<span class="hw-me">${H3I.truck}</span></div><b class="hw-km"></b></div>
      <div class="hw-risk">${H3I.warning}<span>${t('gb.haul.risk', 'Solte o freio!')}</span></div>
      <div class="hw-hint" hidden></div><div class="hw-cargo"></div>
      <div class="h3-peds hw-pedals">${pedals('hw-brk', 'hw-gas', t('gb.brake', 'Freio'), t('gb.gas', 'Acelerar'))}</div>${btn('hw-cruise', 'cruise', t('gb.haul.cruise', 'Piloto automático'))}`;
    this.dash.el.classList.add('hw-dash');
    this.dash.setup(120, 'wrench', 'health');
    this.hud.appendChild(this.dash.el);
    host.root.appendChild(this.hud);
    this.hint = this.hud.querySelector('.hw-hint')!;
    this.riskEl = this.hud.querySelector('.hw-risk')!;
    this.cargoEl = this.hud.querySelector('.hw-cargo')!;
    const q = (s: string) => this.hud.querySelector(s) as HTMLElement;
    const hold = (s: string, k: 'gas' | 'brake') =>
      this.btns.push(
        bindButton(q(s), {
          onPress: () => {
            this.held[k] = true;
            q(s).classList.add('dn');
          },
          onRelease: () => {
            this.held[k] = false;
            q(s).classList.remove('dn');
          },
        }),
      );
    hold('.hw-gas', 'gas');
    hold('.hw-brk', 'brake');
    this.btns.push(bindButton(q('.hw-pause'), { onPress: () => host.pause() }));
    this.btns.push(
      bindButton(q('.hw-cam'), {
        onPress: () => {
          this.camMode = (this.camMode + 1) % 3;
          sfx.click();
        },
      }),
    );
    this.btns.push(
      bindButton(q('.hw-radio'), {
        onPress: () => {
          const st = this.radio.next();
          q('.hw-radio').classList.toggle('on', st > 0);
          notify(st === 0 ? t('gb.haul.radioOff', 'Rádio desligado') : st === 1 ? t('gb.haul.radio1', 'Rádio Sertaneja FM') : t('gb.haul.radio2', 'Rádio Forró da Estrada'), { icon: 'music' });
        },
      }),
    );
    this.btns.push(
      bindButton(q('.hw-cruise'), {
        onPress: () => {
          if (this.ctl.cruise > 0) this.ctl.cruise = 0;
          else if (this.rig.v > 5) this.ctl.cruise = this.rig.v;
          else this.ctl.cruise = 0;
          this.lastHud = '';
          sfx.click();
          if (this.ctl.cruise > 0) notify(t('gb.haul.cruiseOn', 'Piloto automático: {n} km/h', { n: Math.round(this.ctl.cruise * 3.6) }), { icon: 'clock' });
        },
      }),
    );
    this.wheel = new SteerWheel(host.root, { zone: (x, y, r) => x < r.width * 0.42 && y > r.height * 0.3, lift: () => this.lift() });
    window.addEventListener('resize', this.layout);
    this.layout();
    window.addEventListener('keydown', this.kd);
    window.addEventListener('keyup', this.ku);
    host.root.addEventListener('pointerdown', this.tapAt);
    if (trip.coupled && kit.hold()) window.setTimeout(() => this.setWork(true), 500);
    if (!trip.coupled) window.setTimeout(() => host.say(t('gb.haul.tipHitch', 'Dê ré devagar até encaixar na carreta. Segure o FREIO para ir de ré!')), 600);
  }

  /** em pé, o painel fica no rodapé e volante e pedais sobem */
  private lift(): number {
    const s = Math.max(0.9, Math.min(1.25, parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tc-scale')) || 1));
    return this.host.root.clientHeight > this.host.root.clientWidth ? 84 * s : 0;
  }
  private layout = (): void => {
    const r = this.host.root;
    const tall = r.clientHeight > r.clientWidth;
    r.style.setProperty('--hw-lift', this.lift() + 'px');
    this.hud.classList.toggle('tall', tall);
    this.wheel.layout();
  };

  private kd = (e: KeyboardEvent) => this.keys.add(e.code);
  private ku = (e: KeyboardEvent) => this.keys.delete(e.code);

  /** toque nas argolas (gancho, volume, corrente) com a câmera da carga */
  private tapAt = (e: PointerEvent) => {
    if (!this.work || (e.target as HTMLElement).closest('button')) return;
    const r = this.host.root.getBoundingClientRect();
    const asp = r.width / r.height;
    if (this.kit.tap(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2, this.camera, asp)) this.uiT = 0;
  };
  /** entra/sai do modo de cuidar da carga */
  setWork(on: boolean): void {
    if (this.work === on) return;
    this.work = on;
    this.uiT = 0;
    this.wheel.setEnabled(!on);
    this.hud.classList.toggle('work', on);
    if (on) {
      this.ctl.cruise = 0;
      const m = this.kit.missing();
      if (m) this.host.say(m);
    } else this.snapCam();
  }

  /** pátio do garimpo: galpão aberto, casa, borracharia, montes e tanque, tudo longe da faixa (a câmera nunca bate) */
  private yard(): void {
    const g = new THREE.Group();
    const put = (o: THREE.Object3D, x: number, z: number, ry = 0) => {
      o.position.set(x, 0, z);
      o.rotation.y = ry;
      g.add(o);
    };
    put(buildHouse({ kind: 'shed', wall: 0xb9b3a4, sign: 0xf2b20f, name: t('gb.haul.yard', 'Pátio do Garimpo') }), -31, -62, Math.PI / 2);
    put(buildHouse({ kind: 'house', wall: 0xe8d9b8, sign: 0x2f6fbf, name: '' }), -29, -28, Math.PI / 2);
    put(buildClutter(), -20, -48, Math.PI / 2);
    put(buildClutter(), 21, -72, -1.4);
    put(buildSign([t('gb.haul.yard', 'Pátio do Garimpo'), `→ ${this.destName}`]), 11.5, -14, Math.PI);
    if (this.host.tier >= 1) put(buildTraffic(2).root, -20.5, -20, 1.2);
    const heap = new THREE.Mesh(
      geom((b) => {
        for (const [x, z, k, c] of [[0, 0, 1, 0x8a5a32], [8.6, 2.6, 0.72, 0x9a6a3c], [-6.5, 6.5, 0.6, 0x7a5030]])
          b.use(S.soil, c).surf((u, v) => {
            const a = u * Math.PI * 2;
            // monte de caçamba: base irregular e topo arredondado, encostando no chão sem degrau
            const r = v * (6.6 + Math.sin(a * 3 + x) * 0.5 + Math.sin(a * 7) * 0.22);
            const h = 3.7 * Math.pow(Math.max(0, 1 - v), 1.15) * (1 + 0.1 * Math.sin(a * 5 + v * 9)) - 0.12 - v * 0.1;
            return [x + Math.sin(a) * r * k, h * k, z + Math.cos(a) * r * k];
          }, b.lo ? 14 : 34, b.lo ? 5 : 12, { crease: 80 });
      }),
      solidMat(),
    );
    put(heap, 26, -104);
    this.scene.add(g);
  }

  /* ---------------- pedaços ---------------- */
  private stream(force = false): void {
    const s = this.rig.s;
    const i0 = Math.floor((s + YARD) / CH) - 1;
    const i1 = Math.floor((s + YARD + this.ahead) / CH);
    let changed = force;
    for (const [i, c] of this.chunks)
      if (i < i0 || i > i1) {
        this.drop(c);
        this.chunks.delete(i);
        changed = true;
      }
    for (let i = Math.max(0, i0); i <= i1; i++) {
      if (this.chunks.has(i)) continue;
      if (i * CH - YARD > this.road.L + 240) continue;
      this.chunks.set(i, this.build(i));
      changed = true;
      // no máximo um pedaço novo por quadro (sem engasgo), menos no começo
      if (!force) break;
    }
    if (changed || force) {
      const t = this.rig.tr;
      this.far.update(t.x, t.z, s, i0 * CH - YARD, Math.min(this.road.L + 240, (Math.max(...this.chunks.keys()) + 1) * CH - YARD), true);
    }
  }
  private drop(c: Chunk): void {
    this.green.drop(c.green);
    c.grp.traverse((o) => {
      const m = o as THREE.Mesh;
      // rodas, prédios e bombas dividem geometria: só o que é do pedaço vai embora
      if (m.geometry && m.userData.own) m.geometry.dispose();
    });
    this.scene.remove(c.grp);
  }

  private build(ci: number): Chunk {
    const road = this.road;
    const tier = this.host.tier;
    const grp = new THREE.Group();
    const sA = ci * CH - YARD;
    const sB = sA + CH;
    const o = P5;
    const own = (g: THREE.BufferGeometry | null, m: THREE.Material) => {
      if (!g) return;
      const q = new THREE.Mesh(g, m);
      q.userData.own = true;
      grp.add(q);
    };
    own(chunkGeo(road, sA, CH, tier), this.roadMat);
    own(structures(road, sA, sB, tier), solidMat());
    for (const br of road.bridges) {
      if (br.s1 < sA - 20 || br.s0 > sB + 20) continue;
      own(deckGeo(road, br, sA, sB, sA), this.roadMat);
      const m = (br.s0 + br.s1) / 2;
      if (m >= sA && m < sB) own(riverGeo(road, br), this.waterMat);
    }
    for (const q of [...signs(road, sA, sB, tier), ...powerline(road, sA, sB, tier), ...fence(road, sA, sB, tier)]) {
      q.userData.own = true;
      grp.add(q);
    }
    for (const st of road.stops) {
      if (st.s >= sA && st.s < sB) this.stopProps(st, grp);
      // placa verde antes da parada e do destino
      const ps = st.s - 320;
      if (ps < sA || ps >= sB) continue;
      road.sample(ps, o);
      const lines = st.kind === 'dest' ? [this.destName, '300 m'] : st.kind === 'station' ? [t('gb.haul.sign.station', 'Posto'), '300 m'] : st.kind === 'rest' ? [t('gb.haul.sign.rest', 'Parada de descanso'), '300 m'] : [NAMES[st.name], '300 m'];
      const sg = buildSign(lines);
      const lat = -(SHOULDER + 3.2);
      sg.position.set(o[0] + Math.cos(o[3]) * lat, road.terrain(ps, lat, o[1]), o[2] - Math.sin(o[3]) * lat);
      sg.rotation.y = o[3] + Math.PI;
      grp.add(sg);
    }
    hwRepair.chunk(road, sA, sB, grp); // CONSERTOS: placa, balizas e pneus da rampa de escape
    this.scene.add(grp);
    return { i: ci, grp, green: this.green.plant(ci, sA, sB, this.far) };
  }

  /** posto / parada / cidade / destino ao lado da pista */
  private stopProps(st: Stop, grp: THREE.Group): void {
    const o = P5;
    this.road.sample(st.s, o);
    const side = st.side;
    const at = (lat: number, along: number, obj: THREE.Object3D, rot = 0) => {
      this.road.sample(st.s + along, o);
      obj.position.set(o[0] + Math.cos(o[3]) * lat * side, o[1], o[2] - Math.sin(o[3]) * lat * side);
      obj.rotation.y = o[3] + rot;
      grp.add(obj);
    };
    const lamp = (lat: number, along: number) => {
      const p = buildLampPost();
      p.scale.setScalar(1.42);
      at(lat, along, p, side > 0 ? Math.PI : 0);
      const hs = new THREE.Sprite(this.haloMat);
      hs.scale.setScalar(4);
      at(lat, along, hs);
      hs.position.y += LAMP_H * 1.42;
    };
    if (st.kind === 'station') {
      const face = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      // duas ilhas sob coberturas encostadas, loja comprida, borracharia, totem e gente abastecendo
      at(HALF + 12, -4.55, buildPump(), Math.PI / 2 + Math.PI / 2);
      at(HALF + 12, 4.55, buildPump(), Math.PI / 2 + Math.PI / 2);
      const shop = buildShop(0xf3efe6, 0x2fa84a);
      shop.scale.setScalar(1.25);
      at(HALF + 25, -2, shop, face);
      at(HALF + 25, 18, buildHouse({ kind: 'diner', wall: 0xf0dfc0, sign: 0xc4231c, name: t('gb.haul.sign.food', 'Lanchonete') }), face);
      at(HALF + 19.5, 24, buildClutter(), face);
      at(HALF + 18.5, -10, buildClutter(), face + 0.3);
      at(HALF + 3.2, -17, buildTotem(t('gb.haul.sign.station', 'Posto')), 0);
      if (this.host.tier >= 1 || st.s % 2 < 1) at(HALF + 9.3, 4.4, buildTraffic(1).root, 0.03);
      at(HALF + 15.2, 27, buildTraffic(3).root, 2.7);
      if (this.host.tier >= 1) at(HALF + 17.6, -17, buildTraffic(2).root, face - 0.2);
      lamp(HALF + 3, -25);
      lamp(HALF + 3, 25);
    } else if (st.kind === 'rest') {
      at(HALF + 20, 0, buildShop(0xe8c27a, 0xd23a2a), side > 0 ? -Math.PI / 2 : Math.PI / 2);
      at(HALF + 12, 30, buildPump(), Math.PI);
      at(HALF + 15.4, -9, buildClutter(), side > 0 ? -Math.PI / 2 : Math.PI / 2);
      at(HALF + 15, 13, buildTraffic(2).root, 2.9);
      lamp(HALF + 3, -30);
      lamp(HALF + 3, 0);
      lamp(HALF + 3, 30);
    } else if (st.kind === 'town') {
      this.street(at, side, 5, 25);
      for (let i = 0; i < 4; i++) lamp(HALF + 2.5, -45 + i * 30);
    } else {
      const face = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      const id = DESTS[this.trip.dest].id;
      // cada destino tem a sua cara: cooperativa, refinaria, rua da cidade e porto
      const main = buildHouse({ kind: id === 'cidade' ? 'store' : id === 'refinaria' || id === 'porto' ? 'plant' : 'shed', wall: id === 'refinaria' ? 0xcfd3cf : id === 'porto' ? 0x8fb0c0 : id === 'cidade' ? 0xf1e6cf : 0xd8c9a4, sign: id === 'refinaria' ? 0x2a5f9e : 0xf2b20f, name: this.destName });
      main.scale.setScalar(id === 'cidade' ? 1.35 : 1.2);
      at(HALF + 27, 0, main, face);
      at(HALF + 17, -24, buildClutter(), face);
      if (id === 'cidade') this.street(at, side, 5, 24, true);
      else {
        at(HALF + 25, 38, buildHouse({ kind: 'shed', wall: 0xb8a98c, sign: 0x3f7a4a, name: '' }), face);
        at(HALF + 24, -40, buildHouse({ kind: 'diner', wall: 0xf0dfc0, sign: 0xc4231c, name: t('gb.haul.sign.food', 'Lanchonete') }), face);
        at(-(HALF + 22), 14, buildHouse({ kind: 'house', wall: 0xe8c9a0, sign: 0x2f6fbf, name: '' }), -face);
        at(-(HALF + 23), -16, buildHouse({ kind: 'house', wall: 0xbfd3c0, sign: 0x2f6fbf, name: '' }), -face);
      }
      at(HALF + 14.5, 22, buildTraffic(1).root, 2.9);
      const sg = buildSign([this.destName, t('gb.haul.unload', 'Descarga')]);
      at(HALF + 6, -30, sg, Math.PI);
      for (let i = 0; i < 3; i++) lamp(HALF + 3, -30 + i * 30);
    }
  }

  /** rua de cidade dos dois lados: casas, lojas e lanchonete de cores e fachadas diferentes */
  private street(at: (lat: number, along: number, o: THREE.Object3D, rot?: number) => void, side: number, n: number, gap: number, main = false): void {
    const wall = [0xe8c27a, 0x9ac4d4, 0xf3efe6, 0xe0a08c, 0xb8d09a, 0xd8c4e0, 0xf0d9a0];
    const sign = [0xc4231c, 0x2a5f9e, 0x2f8a48, 0xf2b20f, 0x7a3f8a];
    const names = [t('gb.haul.sign.market', 'Mercado'), t('gb.haul.sign.food', 'Lanchonete'), t('gb.haul.sign.bakery', 'Padaria'), t('gb.haul.sign.tools', 'Ferragens')];
    for (let k = 0; k < 2; k++)
      for (let i = 0; i < n; i++) {
        const sg = k ? -1 : 1;
        const q = i * 3 + k * 2;
        const kind = q % 5 === 4 ? 'diner' : q % 2 ? 'house' : 'store';
        const along = (i - (n - 1) / 2) * gap + (k ? 9 : 0);
        // no destino o prédio principal fica no meio do lado da descarga
        if (main && !k && Math.abs(along) < 14) continue;
        at(sg * (HALF + 19 + (q % 3) * 1.6), along, buildHouse({ kind, wall: wall[q % 7], sign: sign[q % 5], name: kind === 'diner' ? names[1] : names[[0, 2, 3][q % 3]] }), (side > 0 ? -1 : 1) * sg * (Math.PI / 2) + Math.sin(q * 5) * 0.03);
      }
  }

  /* ---------------- quadro ---------------- */
  private stepInput(dt: number): void {
    const K = this.keys;
    const kl = K.has('ArrowLeft') || K.has('KeyA');
    const kr = K.has('ArrowRight') || K.has('KeyD');
    const st = this.wheel.read(kl || kr ? +kr - +kl : undefined);
    const ramp = (v: number, on: boolean) => (on ? Math.min(1, v + dt * 3) : Math.max(0, v - dt * 6));
    this.ctl.gas = ramp(this.ctl.gas, this.held.gas || K.has('ArrowUp') || K.has('KeyW'));
    this.ctl.brake = ramp(this.ctl.brake, this.held.brake || K.has('ArrowDown') || K.has('KeyS') || K.has('Space'));
    this.ctl.steer = st;
    this.ctl.simple = !this.host.expert();
    if (this.ctl.brake > 0.2 && this.ctl.cruise > 0) {
      this.ctl.cruise = 0;
    }
    // sem diesel: motor apaga
    if (this.host.fuelOn && this.trip.fuel <= 0) this.ctl.gas = 0;
    // danificado: anda devagar
    if (this.rig.dmg > 70 && this.rig.v > 14) this.ctl.gas = Math.min(this.ctl.gas, 0.2);
    // acelerou no meio do serviço: volta a dirigir (ou lembra do que falta no pátio)
    if (this.ctl.gas > 0.25 && !this.unloading) {
      if (this.kit.hold()) {
        this.ctl.gas = 0;
        if (this.held.gas) {
          this.held.gas = false;
          if (this.work) this.host.say(this.kit.missing() ?? '');
          this.setWork(true);
        }
      } else if (this.work) this.setWork(false);
    }
    if (this.work || this.unloading) {
      this.ctl.steer = 0;
      if (this.unloading) this.ctl.gas = 0;
      this.ctl.brake = Math.abs(this.rig.v) > 0.2 ? 1 : 0;
    }
    hwRepair.input(this, this.ctl); // CONSERTOS: freio que falhou não segura
  }

  /** um quadro: true = continua; a pausa/cartões param a simulação */
  frame(dt: number, paused: boolean): void {
    this.time += dt;
    if (!paused && !this.busy) {
      this.stepInput(dt);
      const h = 1 / 60;
      let left = dt;
      while (left > 1e-4) {
        const d = Math.min(h, left);
        this.rig.step(d, this.ctl);
        hwRepair.post(this, d); // CONSERTOS: freio-motor, cascalho da rampa, sorteio da falha
        left -= d;
      }
      this.trip.s = this.rig.s;
      this.trip.dmg = this.rig.dmg;
      if (weather.isNight) this.trip.night += dt;
      // diesel
      if (this.host.fuelOn && this.rig.v > 0.1) {
        const r = (Math.abs(this.rig.v) / 1000) * (10 + this.rig.massT * 0.35) * (0.45 + 0.55 * this.ctl.gas) * [0, 0.85, 1, 1.25][this.host.diff];
        this.trip.fuel = Math.max(0, this.trip.fuel - r * dt - 0.002 * dt);
      }
      this.cargoStep(dt);
      this.logic(dt);
    }
    this.syncMeshes();
    this.cameraStep(dt);
    this.traffic(dt);
    this.shades();
    this.stream();
    // céu
    this.sky.apply(dt, this.camera, [], null, null, weather.rain);
    this.sun.target.position.set(this.camera.position.x, 0, this.camera.position.z);
    const dark = this.sky.dark;
    beamU.uK.value = dark * (this.host.tier >= 2 ? 0.5 : 1);
    // na cabine o facho é a luz no chão; por fora, também a névoa do feixe
    this.beams.visible = dark > 0.05 && !this.inCab;
    {
      const tr = this.rig.tr;
      const u = this.roadMat.u;
      u.uHeadD.value.set(Math.sin(tr.yaw), 0, Math.cos(tr.yaw));
      u.uHead.value.set(tr.x + u.uHeadD.value.x * 5.9, tr.y + 1, tr.z + u.uHeadD.value.z * 5.9, this.spot ? 0.35 * dark : 0.95 * dark);
    }
    this.haloMat.opacity = Math.max(0, Math.min(1, (dark - 0.15) * 1.6)) * 0.85;
    if (this.spot) {
      this.spot.intensity = dark > 0.05 ? 90 * dark : 0;
      const tr = this.rig.tr;
      this.spot.position.set(tr.x + Math.sin(tr.yaw) * 6.3, tr.y + 1.6, tr.z + Math.cos(tr.yaw) * 6.3);
      this.spot.target.position.set(tr.x + Math.sin(tr.yaw) * 30, tr.y - 1, tr.z + Math.cos(tr.yaw) * 30);
    }
    {
      // giro sobe dentro da marcha e cai na troca; morro e carga pesam no motor
      const sp = Math.abs(this.rig.v);
      const g = Math.min(5, Math.floor(sp / 4.2));
      const inG = (sp - g * 4.2) / 4.2;
      motor.set(dt, 'truck', sp < 0.4 ? this.ctl.gas * 0.4 : 0.3 + inG * 0.62, this.ctl.gas, this.ctl.gas * (0.62 + (1 - inG) * 0.3), this.rig.v);
    }
    this.cabStep(dt);
    this.hudStep();
  }

  /** balanço, vento e chuva na carga; saída do pátio; descarga no destino */
  private cargoStep(dt: number): void {
    const rig = this.rig;
    const e = this.env;
    const k = Math.min(1, dt * 6);
    let dy = rig.tr.yaw - this.lastYaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.lastYaw = rig.tr.yaw;
    // guincho e "pular trecho" mudam o caminhão de lugar: não é tranco
    const jump = Math.abs(rig.v - this.lastV) > 3 || Math.abs(dy) > 0.2;
    const ax = jump ? 0 : (rig.v - this.lastV) / Math.max(1e-3, dt);
    this.lastV = rig.v;
    e.dt = dt;
    e.v = rig.v;
    e.ax += (Math.max(-9, Math.min(5, ax)) - e.ax) * k;
    e.ay += ((jump ? 0 : (rig.v * dy) / Math.max(1e-3, dt)) - e.ay) * k;
    e.bump = Math.min(1, rig.offroad * 0.5 + (Math.random() < Math.abs(rig.v) * dt * 0.03 ? 0.8 : 0));
    e.rain = weather.rain;
    e.wind = 0.8 + weather.storm * 6;
    e.time = this.time;
    this.kit.step(e, this.work);
    rig.loadT = this.kit.load();
    if (this.trip.yard && rig.s > 0) {
      this.trip.yard = false;
      const m = this.kit.missing();
      if (m) {
        this.host.say(m);
        notify(m, { icon: 'warning', kind: 'warn' });
      }
    }
    if (this.unloading && this.kit.unload(dt)) {
      this.unloading = false;
      this.host.arrive();
    }
  }

  /** paradas, engate, eventos, guincho */
  private logic(dt: number): void {
    const rig = this.rig;
    const st = this.road.stopAt(rig.s, 55);
    this.uiT -= dt;
    const ui = this.uiT <= 0;
    if (ui) this.uiT = 0.2;
    const acts: Parameters<HaulHost['actions']>[0] = [];
    const slow = Math.abs(rig.v) < 1.5;
    // engatar
    this.hint.hidden = true;
    if (!rig.coupled) {
      const [gap, ang] = rig.hitchGap();
      this.hitchHelpT -= dt;
      if (Math.abs(gap) < 9) {
        this.hint.hidden = false;
        const k = Math.max(-1, Math.min(1, gap / 6));
        const key = `${Math.round(gap * 10)}|${Math.round(ang * 20)}`;
        if (this.hint.dataset.k !== key) {
          this.hint.dataset.k = key;
          this.hint.innerHTML = `${H3I.hitch}<div class="hw-gapm"><i><em></em><u style="left:${(50 + k * 50).toFixed(0)}%"></u></i><span>${Math.abs(gap).toFixed(1)} m</span></div>${Math.abs(ang) > 0.25 ? H3I.tilt : H3I.check}`;
        }
      }
      // simples: ajuda a alinhar na ré
      if (this.ctl.simple && rig.v < -0.2 && Math.abs(gap) < 9) {
        const u = rig.tl[0];
        let d = u.yaw - rig.tr.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        rig.tr.yaw += d * Math.min(1, dt * 1.5);
        // e puxa para a linha da carreta
        const kx = u.x + Math.sin(u.yaw) * u.len;
        const kz = u.z + Math.cos(u.yaw) * u.len;
        const lx = Math.cos(u.yaw);
        const lz = -Math.sin(u.yaw);
        const off = (rig.tr.x - kx) * lx + (rig.tr.z - kz) * lz;
        rig.tr.x -= lx * off * Math.min(1, dt * 2);
        rig.tr.z -= lz * off * Math.min(1, dt * 2);
        // chega devagar e encosta no pino em vez de passar por baixo
        if (gap < 4) rig.v = Math.max(rig.v, gap < -0.15 ? 0 : -1.35);
      }
      if (Math.abs(gap) < 0.9 && Math.abs(ang) < 0.3 && slow) {
        ui && acts.push({ id: 'hitch', icon: 'hitch', label: t('gb.haul.hitch', 'Engatar'), cls: 'green', run: () => this.couple() });
      } else if (gap < -0.9 && gap > -4) {
        // passou do ponto
        if (this.hitchHelpT <= 0) {
          this.hitchHelpT = 4;
          notify(t('gb.haul.tooFar', 'Passou! Ande um pouquinho para a frente.'), { icon: 'warning' });
        }
      }
    }
    // carga: botões do serviço (só eles, com a câmera perto) ou o atalho para cuidar dela
    if (this.unloading) {
      ui && this.host.actions([]);
      return;
    }
    if (this.work) {
      if (ui) {
        const l = this.kit.acts(!!this.trip.yard);
        if (!this.kit.hold()) l.push({ id: 'drive', icon: 'truck', label: t('gb.haul.drive', 'Dirigir'), cls: this.kit.missing() ? 'dim' : 'green', run: () => this.setWork(false) });
        this.host.actions(l);
      }
      return;
    }
    if (rig.coupled && slow) ui && acts.push({ id: 'cargo', icon: jobOf(this.trip).id === 'gold' ? 'tarp' : jobOf(this.trip).icon, label: t('gb.haul.care', 'Cuidar da carga'), cls: this.kit.missing() ? 'green' : '', run: () => this.setWork(true) });
    // paradas
    if (st && slow && rig.coupled) {
      if ((st.kind === 'station' || st.kind === 'rest') && this.host.fuelOn) {
        const need = Math.max(0, RIG_TANK - this.trip.fuel);
        const price = Math.ceil(need * this.host.dieselPrice);
        if (need > 5) ui && acts.push({ id: 'fuel', icon: 'pump', label: t('gb.rp.refuel', 'Abastecer'), sub: ['coin', String(price)], run: () => this.refuel() });
      }
      if (st.kind !== 'dest') {
        ui && acts.push({ id: 'eat', icon: 'food', label: t('gb.rp.eat', 'Comer'), sub: ['coin', '25'], run: () => this.host.eat() });
        if (st.kind === 'rest' || st.kind === 'town') ui && acts.push({ id: 'sleep', icon: 'bed', label: weather.isNight || this.host.energyLow() ? t('gb.rp.sleep', 'Dormir') : t('gb.rp.rest', 'Descansar'), cls: 'blue', run: () => void this.host.sleep(weather.isNight || this.host.energyLow() ? null : 1) });
        const nx = this.road.nextStop(rig.s);
        if (nx) ui && acts.push({ id: 'skip', icon: 'ff', label: t('gb.haul.skip', 'Pular trecho'), cls: 'blue', run: () => void this.skip(nx) });
      }
    }
    if (rig.coupled && rig.s > this.road.L - 45 && slow) ui && acts.push({ id: 'deliver', icon: 'box', label: t('gb.haul.deliver2', 'Descarregar e entregar'), cls: 'green', run: () => this.startUnload() });
    if (this.host.fuelOn && this.trip.fuel <= 0 && slow) ui && acts.push({ id: 'tow', icon: 'sos', label: t('gb.rp.callHelp', 'Chamar socorro'), sub: ['coin', String(this.towFee())], run: () => this.tow(true) });
    if (ui) this.host.actions(acts);
    // eventos pelo caminho
    if (rig.coupled && rig.s > this.nextEv && !this.busy && !this.noEvents && rig.s < this.road.L - 300) {
      this.nextEv = rig.s + 700 + Math.random() * 600;
      void this.runEvent({ loc: 'road', veh: 'rig' });
    }
    if (st && st.kind === 'town' && !this.visited.has(st.s) && rig.coupled && !this.noEvents) {
      this.visited.add(st.s);
      if (Math.random() < 0.7) void this.runEvent({ loc: 'town', veh: 'rig' });
    }
    // engavetou / saiu longe da pista → guincho
    if (rig.jack || Math.abs(rig.lat) > 18) {
      this.towT += dt;
      if (this.towT > 1.6) {
        this.towT = 0;
        if (rig.jack) notify(t('gb.haul.jack', 'Engavetou! O guincho vai endireitar a carreta.'), { icon: 'warning', kind: 'bad' });
        this.tow(false);
      }
    } else this.towT = 0;
  }
  private startUnload(): void {
    this.setWork(true);
    this.unloading = true;
  }
  private async runEvent(c: Partial<Ctx>): Promise<void> {
    this.busy = true;
    this.ctl.gas = 0;
    await this.host.event(c);
    this.busy = false;
  }
  towFee(): number {
    return Math.round([60, 150, 220, 320][this.host.diff]);
  }
  /** guincho: alinha tudo na faixa (custa e leva tempo) */
  tow(paid: boolean): void {
    const rig = this.rig;
    if (paid && !this.host.spend(this.towFee())) {
      notify(t('gb.noMoney', 'Sem dinheiro'), { icon: 'coin', kind: 'warn' });
      return;
    }
    weather.advance(paid ? 1.5 : 0.8);
    rig.placeAt(Math.max(5, rig.s), LANE);
    if (paid) this.trip.fuel = Math.max(this.trip.fuel, 60);
    if (!paid) this.host.spend(Math.round(this.towFee() * 0.5));
    sfx.thunk();
  }
  private couple(): void {
    const rig = this.rig;
    rig.coupled = true;
    this.trip.coupled = true;
    // ajusta o cavalo exatamente no pino
    const u = rig.tl[0];
    rig.tr.yaw = u.yaw;
    rig.tr.x = u.x + Math.sin(u.yaw) * (u.len - 0.35);
    rig.tr.z = u.z + Math.cos(u.yaw) * (u.len - 0.35);
    rig.v = 0;
    sfx.thunk();
    sfx.fix();
    if (this.kit.missing()) this.setWork(true);
    else this.host.say(t('gb.haul.coupled', 'Engatado! Agora é estrada. Boa viagem!'));
  }
  private refuel(): void {
    const need = Math.max(0, RIG_TANK - this.trip.fuel);
    const price = Math.ceil(need * this.host.dieselPrice);
    if (!this.host.spend(price)) {
      // abastece o que der
      const can = Math.floor(this.host.money() / Math.max(0.01, this.host.dieselPrice));
      if (can <= 0) {
        notify(t('gb.noMoney', 'Sem dinheiro'), { icon: 'coin', kind: 'warn' });
        return;
      }
      this.host.spend(Math.ceil(can * this.host.dieselPrice));
      this.trip.fuel += can;
    } else this.trip.fuel = RIG_TANK;
    sfx.water();
    audio.coin(1);
  }
  /** pular trecho: o caminhão "viaja" sozinho até a próxima parada (gasta diesel e tempo) */
  private async skip(nx: Stop): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const dist = nx.s - 40 - this.rig.s;
    const fuel = (dist / 1000) * (10 + this.rig.massT * 0.35) * 0.75 * [0, 0.85, 1, 1.25][this.host.diff];
    if (this.host.fuelOn && fuel > this.trip.fuel) {
      notify(t('gb.haul.noFuelSkip', 'Diesel não dá até lá: abasteça antes!'), { icon: 'warning', kind: 'warn' });
      this.busy = false;
      return;
    }
    const hours = dist / 1000 / 70;
    await this.host.sleep(-hours);
    if (this.host.fuelOn) this.trip.fuel -= fuel;
    this.rig.placeAt(nx.s - 40, LANE);
    this.nextEv = this.rig.s + 400;
    this.visited.add(nx.s);
    this.stream(true);
    this.snapCam();
    this.busy = false;
  }

  /** mancha de sombra embaixo de cada veículo (macia, em todos os níveis) */
  private shades(): void {
    const im = this.shade.mesh;
    let n = 0;
    const put = (x: number, y: number, z: number, yaw: number, pitch: number, w: number, l: number, fwd: number) => {
      if (n >= im.instanceMatrix.count) return;
      _qs.setFromEuler(_es.set(pitch, yaw, 0, 'YXZ'));
      _v.set(0, 0.1, fwd).applyQuaternion(_qs);
      im.setMatrixAt(n++, _ms.compose(_v.set(x + _v.x, y + _v.y, z + _v.z), _qs, _v2.set(w, 1, l)));
    };
    const t0 = this.rig.tr;
    put(t0.x, t0.y, t0.z, t0.yaw, t0.pitch, 4.4, 9.6, 1.9);
    put(t0.x, t0.y, t0.z, t0.yaw, t0.pitch, 3.4, 8, 1.9);
    for (const u of this.rig.tl) {
      put(u.x, u.y, u.z, u.yaw, u.pitch, 4.2, u.len + 6, u.len * 0.42);
      put(u.x, u.y, u.z, u.yaw, u.pitch, 3.2, u.len + 4, u.len * 0.42);
    }
    for (const c of this.cars) {
      const p = c.g.root;
      if (p.visible) put(p.position.x, p.position.y, p.position.z, p.rotation.y, p.rotation.x, 3.0, 6.4, 0);
    }
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
  }

  private syncMeshes(): void {
    const rig = this.rig;
    const t0 = rig.tr;
    this.tractor.position.set(t0.x, t0.y, t0.z);
    // carroceria deita na curva e mergulha na freada
    const e = this.env;
    this.tractor.rotation.set(t0.pitch - e.ax * 0.0035, t0.yaw, e.ay * 0.006, 'YXZ');
    const delta = -rig.steer * (0.62 / (1 + Math.max(0, rig.v) * 0.09));
    for (const w of this.kit.truck.wheels) w.o.rotation.set(t0.spin, w.steer ? delta : 0, 0, 'YXZ');
    rig.tl.forEach((u, i) => {
      const tp = this.trailers[i];
      tp.root.position.set(u.x, u.y, u.z);
      tp.root.rotation.set(u.pitch, u.yaw, e.ay * 0.009, 'YXZ');
      for (const w of tp.wheels) w.rotation.x = u.spin;
      tp.legs.position.y = rig.coupled ? 0.42 : 0;
    });
  }

  private snapCam(): void {
    this.camYaw = this.rig.tr.yaw;
    this.cameraStep(1, true);
  }
  private cameraStep(dt: number, snap = false): void {
    const rig = this.rig;
    const t0 = rig.tr;
    const n = rig.coupled ? rig.tl.length : 0;
    // guinada: entre o cavalo e a 1ª carreta (as carretas aparecem na curva)
    let want = t0.yaw;
    if (n) {
      let d = rig.tl[0].yaw - t0.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      want += d * 0.5;
    }
    if (rig.v < -0.3) want = rig.tl[0] ? rig.tl[0].yaw : t0.yaw;
    let d = want - this.camYaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.camYaw += snap ? d : d * Math.min(1, dt * 2.2);
    const cam = this.camera;
    this.inCab = false;
    if (this.work) {
      // cuidando da carga: chega suave, de lado e de cima
      this.kit.view(_v, _v2);
      const k = snap ? 1 : Math.min(1, dt * 3.2);
      this.camPos.lerp(_v, k);
      this.camLook.lerp(_v2, k);
      cam.position.copy(this.camPos);
      cam.lookAt(this.camLook);
      return;
    }
    if (this.camMode === 2) {
      // cabine: no banco, com painel, volante e capô de verdade
      this.inCab = true;
      this.kit.truck.cockpit.camera(cam);
      this.camPos.copy(cam.position);
      this.camLook.copy(t0 as unknown as THREE.Vector3);
      return;
    }
    if (this.camSide && n) {
      const mid = rig.tl[Math.floor(n / 2)];
      this.road.sample(rig.s - 12, P5);
      const sgn = this.camSideSign || (P5[4] > 0 ? -1 : 1);
      _v.set(mid.x + Math.cos(P5[3]) * 26 * sgn - Math.sin(P5[3]) * 6, mid.y + 17, mid.z - Math.sin(P5[3]) * 26 * sgn - Math.cos(P5[3]) * 6);
      cam.position.copy(_v);
      this.camPos.copy(_v);
      cam.lookAt(mid.x, mid.y + 1, mid.z);
      return;
    }
    if (!rig.coupled && this.camMode === 0) {
      // engate: câmera alta de lado, olhando a 5ª roda e o pino
      const u = rig.tl[0];
      const kx = u.x + Math.sin(u.yaw) * u.len;
      const kz = u.z + Math.cos(u.yaw) * u.len;
      const sx = Math.cos(u.yaw);
      const sz = -Math.sin(u.yaw);
      _v.set(kx + sx * 9 + Math.sin(u.yaw) * 7, t0.y + 6.5, kz + sz * 9 + Math.cos(u.yaw) * 7);
      const k = snap ? 1 : Math.min(1, dt * 3);
      this.camPos.lerp(_v, k);
      cam.position.copy(this.camPos);
      cam.lookAt(kx + Math.sin(u.yaw) * 1.5, t0.y + 1.2, kz + Math.cos(u.yaw) * 1.5);
      return;
    }
    const far = this.camMode === 1;
    const dist = (far ? 26 : 13) + n * (far ? 5 : 2.6) + (rig.coupled ? 0 : 4);
    const hgt = (far ? 14 : 5.6) + n * (far ? 2 : 0.8) + (rig.coupled ? 0 : 3);
    const look = rig.coupled ? 4 : -4;
    const tx = t0.x + Math.sin(t0.yaw) * look;
    const tz = t0.z + Math.cos(t0.yaw) * look;
    const ty = t0.y + 2.4;
    let cx = tx - Math.sin(this.camYaw) * dist;
    let cz = tz - Math.cos(this.camYaw) * dist;
    // nunca dentro do morro
    const pr = this.pr;
    this.road.project(cx, cz, rig.s - dist, pr);
    this.road.sample(pr.s, P5);
    const gy = this.road.ground(pr.s, pr.lat, P5[1]);
    let cy = Math.max(ty + hgt, gy + 2.5);
    const k = snap ? 1 : Math.min(1, dt * 4);
    this.camPos.x += (cx - this.camPos.x) * k;
    this.camPos.y += (cy - this.camPos.y) * k;
    this.camPos.z += (cz - this.camPos.z) * k;
    cam.position.copy(this.camPos);
    this.camLook.set(tx, ty, tz);
    cam.lookAt(this.camLook);
    void cx;
    void cy;
    cx = cz = cy = 0;
  }

  private traffic(dt: number): void {
    const o = P5;
    for (const c of this.cars) {
      c.s += c.v * dt * c.way;
      if (c.s < this.rig.s - 70) {
        // volta lá na frente, longe dos outros
        let s = this.rig.s + this.ahead * 0.95 + Math.random() * 160;
        for (const q of this.cars) if (q !== c && Math.abs(q.s - s) < 45) s += 70;
        c.s = s;
      }
      const { root, wheels, r } = c.g;
      this.road.sample(c.s, o);
      const x = o[0] + Math.cos(o[3]) * c.lat;
      const z = o[2] - Math.sin(o[3]) * c.lat;
      root.position.set(x, o[1] + 0.02, z);
      root.rotation.set(Math.atan(this.road.grade(c.s)), o[3] + Math.PI, 0, 'YXZ');
      for (const w of wheels) w.rotation.x += ((c.v * dt) / r) * (w.position.x < 0 ? -1 : 1);
      root.visible = c.s > 30 && c.s < this.road.L + 100;
    }
  }

  /** volante, câmbio, painel e mapa da cabine; mãos só em 1ª pessoa */
  private cabStep(dt: number): void {
    const rig = this.rig;
    const cp = this.kit.truck.cockpit;
    const fp = this.camMode === 2 && !this.work;
    if (fp !== this.wasFp) {
      this.wasFp = fp;
      cp.show(fp, this.host.color);
      this.hud.classList.toggle('cab', fp);
      this.host.root.classList.toggle('hw-cab', fp);
    }
    const g = Math.max(-1, rig.gear);
    if (g !== this.lastGear) {
      this.lastGear = g;
      this.shift = 0.75;
    }
    this.shift = Math.max(0, this.shift - dt);
    cp.tick(dt, {
      steer: rig.steer,
      gauges: { kmh: Math.abs(rig.v) * 3.6, max: 120, rpm: rig.rpm, gear: rig.gear < 0 ? 'R' : String(rig.gear), fuel: this.host.fuelOn ? this.trip.fuel / RIG_TANK : null, temp: 0.5, load: Math.min(1, rig.loadT / 30), bad: rig.dmg > 40 },
      lever: this.shift > 0.12 ? 1 : 0,
      lz: g % 2 ? 0.7 : -0.7,
      lx: ((g >> 1) % 3) - 1,
      map: fp ? this.mapDraw : undefined,
    });
  }
  private wasFp = false;
  private lastGear = 1;
  private shift = 0;
  private mapPts: [number, number, number][] = Array.from({ length: 16 }, () => [0, 0, 0]);
  private mapDraw = (x: CanvasRenderingContext2D, w: number, h: number): void => {
    const t0 = this.rig.tr;
    const c = Math.cos(t0.yaw);
    const s = Math.sin(t0.yaw);
    this.mapPts.forEach((p, i) => {
      this.road.sample(Math.min(this.road.L + 60, this.rig.s - 60 + i * 26), P5);
      const dx = P5[0] - t0.x;
      const dz = P5[2] - t0.z;
      p[0] = dx * c - dz * s;
      p[2] = dx * s + dz * c;
    });
    drawMap(x, w, h, this.mapPts, this.destName, `${Math.max(0, (this.road.L - this.rig.s) / 1000).toFixed(1)} km`);
  };

  private hudStep(): void {
    const rig = this.rig;
    const L = this.road.L;
    const kmh = Math.round(Math.abs(rig.v) * 3.6);
    const fuelK = this.trip.fuel / RIG_TANK;
    const prog = Math.max(0, Math.min(1, rig.s / L));
    const key = `${this.work}|${kmh}|${rig.gear}|${Math.round(fuelK * 50)}|${Math.round(prog * 400)}|${Math.round(rig.dmg)}|${this.ctl.cruise > 0}`;
    if (key !== this.lastHud) {
      this.lastHud = key;
      const q = (s: string) => this.hud.querySelector(s) as HTMLElement;
      this.dash.set({ speed: kmh, fuel: this.host.fuelOn ? fuelK : null, load: 1 - rig.dmg / 100, gear: rig.gear < 0 ? 'R' : String(rig.gear), hand: this.work });
      q('.hw-done').style.width = (prog * 100).toFixed(1) + '%';
      q('.hw-me').style.left = (prog * 100).toFixed(1) + '%';
      this.hud.querySelectorAll<HTMLElement>('.hw-st').forEach((e) => e.classList.toggle('past', Number(e.dataset.s) < rig.s - 20));
      q('.hw-km').textContent = Math.max(0, (L - rig.s) / 1000).toFixed(1) + ' km';
      // piloto automático: só aparece quando dá para usar
      q('.hw-cruise').hidden = !(this.ctl.cruise > 0 || (rig.v > 5 && !this.work));
      q('.hw-cruise').classList.toggle('on', this.ctl.cruise > 0);
    }
    this.riskEl.classList.toggle('on', rig.risk > 0.35);
    const ch = this.kit.chips();
    let ck = this.work ? 'w' : '';
    for (const c of ch) ck += c.icon + Math.round(c.k * 40) + (c.bad ? '!' : '') + '|';
    if (ck !== this.lastChips) {
      this.lastChips = ck;
      // na estrada só o que precisa de cuidado; cuidando da carga, tudo
      this.cargoEl.innerHTML = ch
        .filter((c) => this.work || c.bad || c.k < 0.97)
        .map((c) => `<div class="h3-m${c.bad ? ' low' : ''}" style="--v:${Math.max(0, Math.min(1, c.k)).toFixed(2)};--c:${c.bad ? '#ff5a3c' : c.k < 0.6 ? '#ffb02e' : '#5fc94f'}">${RI[c.icon]}</div>`)
        .join('');
    }
  }

  setVisible(on: boolean): void {
    this.hud.hidden = !on;
    this.wheel.setEnabled(on && !this.work);
    if (!on) this.held.gas = this.held.brake = false;
  }

  private drawn = 0;
  render(r: THREE.WebGLRenderer, W: number, H: number): void {
    this.camera.aspect = W / H;
    this.camera.fov = W / H < 1.2 ? 70 : this.inCab ? 66 : 58;
    this.camera.near = this.inCab ? 0.1 : 0.5;
    this.camera.far = 1500;
    this.camera.updateProjectionMatrix();
    const now = performance.now();
    const dt = Math.min(0.066, (now - this.drawn) / 1000);
    this.drawn = now;
    this.green.update(this.camera, dt, this.rig.s);
    // chuva: a pista escurece, brilha e demora para secar
    const u = this.roadMat.u;
    u.uWet.value += (Math.min(1, weather.rain * 1.4) - u.uWet.value) * Math.min(1, dt * (weather.rain > 0.1 ? 0.5 : 0.06));
    u.uSkyC.value.copy(this.gfx.sky.light.fogColor);
    syncWater(this.waterMat, this.gfx.sky, gfxTime.value);
    if (this.inCab) this.kit.truck.cockpit.mirrorPass(r, this.scene, this.host.tier);
    this.atmos.render(dt);
  }
  private get gfx(): Environment {
    return this.atmos.env;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.kd);
    window.removeEventListener('keyup', this.ku);
    this.host.root.removeEventListener('pointerdown', this.tapAt);
    this.radio.stop();
    for (const b of this.btns) b.destroy();
    this.wheel.destroy();
    window.removeEventListener('resize', this.layout);
    this.host.root.classList.remove('hw-cab');
    this.host.root.style.removeProperty('--hw-lift');
    this.hud.remove();
    for (const c of this.chunks.values()) this.drop(c);
    this.chunks.clear();
    this.green.dispose();
    this.shade.dispose();
    this.far.dispose();
    this.roadMat.dispose();
    this.waterMat.dispose();
    this.atmos.dispose();
    this.sky.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
  }
}
