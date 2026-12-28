/* ============================================================
 *  NOITE — a partida: decorar com a luz acesa → as lâmpadas apagam uma a uma → achar e FOTOGRAFAR o
 *  que mudou, em ondas, com alguém no escuro que tem uma regra → 6h.
 *  Tensão em ondas: onda → alívio (luz volta, caixinha de música) → onda pior.
 *  Aleatório só por semente (mesma semente = mesma noite, para a turma).
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../../i18n';
import { FpsLimiter, QualityGovernor, loadMode, settingsFor, type Tier } from '../../../core/quality';
import { tap as buzz } from '../../../core/haptics';
import { AabbCollider, FpCamera, FpController, fpTuning } from '../../../3d/fpkit';
import { FpsControls } from '../../../ui/touch';
import { Rng, esc } from '../core/util';
import type { Diff } from '../core/data';
import type { Ano, Cena, Porta } from './hospital';
import { Hud, NI, ruleText, whoName } from './hud';
import type { Lamp } from './lugar';
import { G, glowMat } from './mat';
import { KINDS, Vulto, assar, type Kind } from './monstro';
import { Som } from './som';
import { say } from '../core/voice';
import { disposeTextures } from './tex';

export interface Medo {
  amb: number;
  lamp: number;
  /** m/s das criaturas */
  v: number;
  flashes: number;
  /** s por foto que volta */
  back: number;
  /** s até a dica */
  hint: number;
  /** s para fechar a porta */
  door: number;
  scare: number;
  mem: number;
}
export const MEDO: Record<Diff, Medo> = {
  facil: { amb: 0.055, lamp: 12, v: 0.85, flashes: 5, back: 4, hint: 16, door: 9, scare: 0, mem: 40 },
  normal: { amb: 0.022, lamp: 8.5, v: 1.45, flashes: 4, back: 6, hint: 36, door: 6.5, scare: 0.7, mem: 30 },
  dificil: { amb: 0.009, lamp: 6.5, v: 2.05, flashes: 3, back: 8, hint: 80, door: 4.6, scare: 1, mem: 22 },
};
const ONDAS = [[1, 2, 2], [2, 2, 2], [2, 2, 3], [2, 3, 3], [3, 3, 3]];
/** quem aparece em cada onda de cada noite */
const QUEM: Kind[][][] = [
  [[], ['comprido'], ['comprido']],
  [['comprido'], ['espreita'], ['espreita', 'comprido']],
  [['comprido'], ['escuta'], ['escuta', 'espreita']],
  [['espreita'], ['mariposa'], ['mariposa', 'comprido']],
  [['mariposa', 'escuta'], ['comprido', 'espreita'], ['escuta', 'mariposa', 'comprido']],
];
export interface NoiteResult {
  won: boolean;
  night: number;
  photos: number;
  total: number;
  caught: number;
  wasted: number;
  sec: number;
  stars: number;
}
export interface NoiteOpts {
  root: HTMLElement;
  night: number;
  diff: Diff;
  seed: number;
  tier: Tier;
  /** menos luz piscando */
  calm: boolean;
  /** criaturas já apresentadas */
  known: Kind[];
  tutorial: boolean;
  load?: (k: number) => void;
  onKnown(k: Kind): void;
  onEnd(r: NoiteResult): void;
  onMenu(): void;
  onNext(): void;
  onAgain(): void;
  onPause(): void;
  coins(r: NoiteResult): number;
}
type St = 'decora' | 'apaga' | 'onda' | 'alivio' | 'pego' | 'fim';
const _v = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  _f = new THREE.Vector3(),
  _m = new THREE.Matrix4();
const sleep = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/** criatura em cena */
class Bicho {
  readonly m: Vulto;
  st: 'vem' | 'olhado' | 'foge' | 'some' = 'vem';
  t = 0;
  life = 0;
  seenT = 0;
  hidT = 0;
  stepA = 0;
  sees = false;
  first = true;
  /** último lugar ouvido (escuta) / porta (espreita) */
  goal = new THREE.Vector3();
  porta: Porta | null = null;
  heard = 0;
  bad = false;
  constructor(
    readonly kind: Kind,
    tier: number,
  ) {
    this.m = new Vulto(kind, tier);
  }
}

export class Noite {
  readonly fp: FpController;
  readonly fpc: FpCamera;
  readonly cam: THREE.PerspectiveCamera;
  readonly hud: Hud;
  readonly som = new Som();
  readonly cfg: Medo;
  readonly ondas: number[];
  st: St = 'decora';
  onda = 0;
  /** anomalias no ar, achadas */
  live: Ano[] = [];
  found: Ano[] = [];
  bicho: Bicho | null = null;
  shots = new Map<string, string[]>();
  private queue: Ano[] = [];
  private plan: Ano[][] = [];
  private r: THREE.WebGLRenderer;
  private ctl: FpsControls;
  private col: AabbCollider;
  private rng: Rng;
  private T = 0;
  private t = 0;
  private waveT = 0;
  private lastFind = 0;
  private light = false;
  private lampK = 0;
  private flashes: number;
  private flashT = 0;
  private photoCd = 0;
  private flashOn = 0;
  private caught = 0;
  private wasted = 0;
  private photos: string[] = [];
  private paused = false;
  private dead = false;
  private raf = 0;
  private last = 0;
  private stepA = 0;
  private still = 0;
  private heart = 0;
  private evT = 8;
  private skyT = 12;
  private skyK = 0;
  private spawnT = 0;
  private gone = 0;
  private who: Kind[] = [];
  private near: { p?: Porta } | null = null;
  private tut = false;
  private lagYaw = 0;
  private lagPitch = 0;
  private gov: QualityGovernor;
  private lim = new FpsLimiter(60);
  private ro: ResizeObserver;
  private offs: (() => void)[] = [];
  private shRT: THREE.WebGLRenderTarget | null = null;
  private shCam = new THREE.PerspectiveCamera(66, 1, 0.16, 13);
  private depthMat = new THREE.MeshDepthMaterial();
  private halos: { l: Lamp; m: THREE.ShaderMaterial }[] = [];
  private dust: { mesh: THREE.InstancedMesh; p: Float32Array } | null = null;
  private haloTex: THREE.CanvasTexture | null = null;
  private resK = 1;
  private hudT = 0;
  private vis = 0;
  fps = 0;
  private fa = { n: 0, t: 0 };

  static async load(o: NoiteOpts): Promise<Noite> {
    const { hospital } = await import('./hospital');
    const cena = await hospital(o.tier, (k) => o.load?.(k * 0.6));
    const need = [...new Set(QUEM[Math.min(5, o.night) - 1].flat())];
    for (let i = 0; i < need.length; i++) {
      await sleep(0);
      assar(need[i], o.tier);
      o.load?.(0.6 + (0.3 * (i + 1)) / need.length);
    }
    await sleep(0);
    const n = new Noite(o, cena);
    await n.album();
    o.load?.(1);
    return n;
  }

  private constructor(
    readonly o: NoiteOpts,
    readonly c: Cena,
  ) {
    this.cfg = MEDO[o.diff];
    this.rng = new Rng(o.seed);
    this.ondas = ONDAS[Math.min(5, o.night) - 1];
    this.flashes = this.cfg.flashes;
    this.r = new THREE.WebGLRenderer({ antialias: o.tier >= 2, alpha: false, powerPreference: 'high-performance' });
    this.r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.r.domElement.className = 'ano-canvas';
    this.r.setClearColor(0x05070c);
    o.root.prepend(this.r.domElement);
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.06, 40);
    this.cam.rotation.order = 'YXZ';
    this.cam.layers.enable(1);
    const tune = fpTuning('indoor', { speed: 2.45, radius: 0.27, eye: 1.52, pitchMin: -1.25, pitchMax: 1.25, bobAmp: 0.024, rollAmp: 0.007, bobRate: 7.4 });
    this.col = new AabbCollider(c.L.boxes);
    this.fp = new FpController(tune, this.col);
    this.fpc = new FpCamera(tune);
    this.liveBoxes();
    this.planeja();
    this.hud = new Hud(
      o.root,
      {
        foto: () => this.foto(),
        luz: () => this.lanterna(),
        ato: (d) => {
          if (d && this.near?.p) this.porta(this.near.p, this.near.p.want < 0.5);
        },
        album: () => this.verAlbum(),
        pausa: () => this.o.onPause(),
        pronto: () => this.st === 'decora' && this.apaga(),
      },
      this.ondas,
    );
    this.ctl = new FpsControls(o.root, { joystick: { zoneWidth: 0.42, zoneTop: 0.3 }, look: { mouse: true } });
    this.gov = new QualityGovernor({
      initial: o.tier,
      mode: loadMode(),
      emit: false,
      persist: false,
      onChange: (q) => {
        this.lim.cap = settingsFor(q).fpsCap;
        this.setTier(q);
      },
      onResScale: (k) => {
        this.resK = k;
        this.size();
      },
      minResScale: 0.7,
    });
    this.lim.cap = settingsFor(this.gov.tier).fpsCap;
    this.setTier(o.tier);
    this.fx();
    this.ro = new ResizeObserver(() => this.size());
    this.ro.observe(o.root);
    this.size();
    const kd = (e: KeyboardEvent, d: boolean) => {
      if (e.code === 'KeyE' && !e.repeat) {
        if (d && !this.paused && this.near?.p) this.porta(this.near.p, this.near.p.want < 0.5);
      }
      if (!d || e.repeat || this.paused) return;
      if (e.code === 'KeyF' || e.code === 'Space') this.st === 'decora' ? this.apaga() : this.foto();
      else if (e.code === 'KeyQ') this.lanterna();
      else if (e.code === 'Tab' || e.code === 'KeyC') (e.preventDefault(), this.verAlbum());
    };
    const a = (e: KeyboardEvent) => kd(e, true),
      b = (e: KeyboardEvent) => kd(e, false);
    window.addEventListener('keydown', a);
    window.addEventListener('keyup', b);
    this.offs.push(() => (window.removeEventListener('keydown', a), window.removeEventListener('keyup', b)));
    this.som.scare = this.cfg.scare;
    this.som.occ = (x, y, z) => (c.L.blocked(this.cam.position.x, this.cam.position.y, this.cam.position.z, x, y, z) ? 1 : 0);
    G.uAmb.value.set(0.05, 0.055, 0.06);
    G.uFogD.value = 0.03;
    G.uExpo.value = 1.45;
    G.uFlC.value.setScalar(0);
    G.uPh.value = 0;
    G.uFog.value.set('#05070c');
    this.casa();
  }

  /* ============================== montagem ============================== */
  private casa(): void {
    this.fp.place(this.c.start.x, this.c.start.z);
    this.fpc.reset();
    this.fpc.yaw = this.lagYaw = this.c.start.yaw;
    this.fpc.pitch = this.lagPitch = -0.02;
    this.fpc.apply(this.cam, 0, this.fp, this.col);
    this.cam.updateMatrixWorld(true);
  }
  /** caixas que colidem agora (porta fechada, cama virada…) */
  private liveBoxes(): void {
    this.col.boxes = this.c.L.boxes.filter((b) => !b.off && b.y0 < 1.5);
  }
  /** sorteio das anomalias: salas diferentes, uma na cara, outra sutil, no fim uma de arrepiar */
  private planeja(): void {
    const all = this.rng.shuffle([...this.c.anos]);
    const n = this.o.night;
    const easy = ['posto', 'corA', 'q1', 'q2', 'corB'];
    const used = new Set<Ano>();
    const pick = (k: number, rooms: string[] | null, not: string[]): Ano => {
      const ok = (a: Ano) => !used.has(a) && !not.includes(a.r) && (!rooms || rooms.includes(a.r));
      const a = all.find((x) => ok(x) && x.k === k) ?? all.find(ok) ?? all.find((x) => !used.has(x))!;
      used.add(a);
      return a;
    };
    this.ondas.forEach((q, w) => {
      const l: Ano[] = [];
      for (let i = 0; i < q; i++) {
        if (n === 1 && w === 0) {
          const a = this.c.anos.find((x) => x.id === 'roda')!;
          used.add(a);
          l.push(a);
        } else l.push(pick(i === 0 && w < 2 ? 1 : i === q - 1 && w === 2 ? 3 : 1 + this.rng.int(3), n <= 2 ? easy : null, l.map((x) => x.r)));
      }
      this.plan.push(l);
    });
  }
  /** fotos de como era: duas por sala, com a luz acesa */
  private async album(): Promise<void> {
    const L = this.c.L;
    L.lamps.forEach((l) => (l.on = l.want = 1));
    this.lamps(0);
    this.c.portas.forEach((p) => this.poseDoor(p));
    this.probes();
    const W = 336,
      H = 210;
    this.r.setPixelRatio(1);
    this.r.setSize(W, H, false);
    G.uRes.value.set(W, H);
    const cam = new THREE.PerspectiveCamera(66, W / H, 0.05, 40);
    cam.layers.enable(1);
    this.halos.forEach((h) => (h.m.visible = false));
    if (this.dust) this.dust.mesh.visible = false;
    G.uShK.value = 0;
    for (const r of L.rooms.values()) {
      const cx = (r.x0 + r.x1) / 2,
        cz = (r.z0 + r.z1) / 2;
      const hall = r.z1 - r.z0 > 8;
      const views: [number, number, number, number][] = hall
        ? [[0.35, r.z1 - 0.5, -0.1, cz], [-0.35, r.z0 + 0.7, 0.1, cz]]
        : [[r.x0 + 0.4, r.z1 - 0.4, cx + 0.8, cz - 1], [r.x1 - 0.4, r.z0 + 0.4, cx - 0.8, cz + 1]];
      const out: string[] = [];
      for (const [x, z, ax, az] of views) {
        cam.position.set(x, hall ? 1.65 : 2.05, z);
        cam.lookAt(ax, hall ? 1.45 : 0.95, az);
        this.r.render(L.scene, cam);
        out.push(this.r.domElement.toDataURL('image/jpeg', 0.8));
      }
      this.shots.set(r.id, out);
      await sleep(0);
    }
    this.halos.forEach((h) => (h.m.visible = true));
    if (this.dust) this.dust.mesh.visible = true;
    this.size();
  }
  private fx(): void {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const x = cv.getContext('2d')!;
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,.35)');
    g.addColorStop(0.6, 'rgba(255,255,255,.07)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    this.haloTex = new THREE.CanvasTexture(cv);
    const pl = new THREE.PlaneGeometry(1, 1);
    for (const l of this.c.L.lamps) {
      if (this.c.sky.includes(l.i)) continue;
      const m = glowMat(this.haloTex);
      const q = new THREE.Mesh(pl, m);
      q.position.copy(l.p);
      q.position.y -= l.face === 0 && l.h[1] > 0.4 ? 0.12 : 0;
      const big = l.h[1] > 0.4 ? 2.6 : l.h[0] > 0.25 ? 1.5 : 1.0;
      q.scale.set(big, big * (l.h[1] > 0.4 ? 0.6 : 0.8), 1);
      q.onBeforeRender = (_r, _s, cam) => (q.quaternion.copy(cam.quaternion), q.updateMatrixWorld());
      q.renderOrder = 5;
      q.layers.set(1);
      this.c.L.scene.add(q);
      this.halos.push({ l, m });
    }
    if (this.o.tier >= 1) {
      // poeira no feixe da lanterna
      const N = 70;
      const m = glowMat(this.haloTex);
      m.uniforms.uK.value.set(0, 0, 0);
      m.uniforms.uLit.value = 0.055;
      m.vertexShader = m.vertexShader.replace('modelMatrix * vec4(position', 'modelMatrix * instanceMatrix * vec4(position');
      const mesh = new THREE.InstancedMesh(pl, m, N);
      mesh.frustumCulled = false;
      mesh.renderOrder = 6;
      mesh.layers.set(1);
      const p = new Float32Array(N * 3).map(() => Math.random());
      this.dust = { mesh, p };
      this.c.L.scene.add(mesh);
    }
  }
  private setTier(q: Tier): void {
    const on = q >= 1;
    if (on && !this.shRT) {
      const s = q >= 2 ? 1024 : 640;
      this.shRT = new THREE.WebGLRenderTarget(s, s, { depthTexture: new THREE.DepthTexture(s, s, THREE.UnsignedIntType), depthBuffer: true });
      G.uShT.value = this.shRT.depthTexture;
    }
    if (!on) G.uShK.value = 0;
    this.size();
  }
  private size(): void {
    const w = this.o.root.clientWidth || 1,
      h = this.o.root.clientHeight || 1;
    const pr = Math.min(window.devicePixelRatio || 1, [0.8, 1.1, 1.5, 2][this.gov?.tier ?? this.o.tier]) * this.resK;
    this.r.setPixelRatio(pr);
    this.r.setSize(w, h, false);
    G.uRes.value.set(w * pr, h * pr);
    this.cam.aspect = w / h;
    // campo de visão pela menor medida: deitado 60°, em pé abre
    this.cam.fov = w >= h ? 60 : 78;
    this.cam.updateProjectionMatrix();
  }

  /* ============================== laço ============================== */
  start(): void {
    this.last = performance.now();
    this.hud.phase(true);
    this.hud.clock(0);
    this.hud.charge(this.flashes, this.cfg.flashes, 0);
    this.hud.slot(0, null, true);
    this.som.start(this.c.radio, this.c.drip);
    this.som.tension(0);
    setTimeout(() => !this.dead && this.hud.black(false, 900), 80);
    this.hud.say(t('ano3.say.decora', 'Passeie e decore tudo. Daqui a pouco a luz apaga…'), 6500);
    const loop = () => {
      if (this.dead) return;
      this.raf = requestAnimationFrame(loop);
      const n = performance.now();
      if (!this.lim.shouldRender(n)) return;
      const dt = Math.min(0.05, (n - this.last) / 1000);
      const real = n - this.last;
      this.last = n;
      const t0 = performance.now();
      if (!this.paused) this.step(dt);
      this.render();
      this.gov.sample(real, performance.now() - t0);
      this.fa.n++;
      this.fa.t += real / 1000;
      if (this.fa.t > 1) (this.fps = this.fa.n / this.fa.t), (this.fa = { n: 0, t: 0 });
    };
    this.raf = requestAnimationFrame(loop);
  }
  pause(): void {
    this.paused = true;
    this.ctl.show(false);
    this.som.quiet(true);
  }
  resume(): void {
    if (this.hud.open) return;
    this.paused = false;
    this.last = performance.now();
    if (this.inMatch) this.ctl.show(true);
    this.som.start(this.c.radio, this.c.drip);
    this.som.quiet(false);
  }
  get inMatch(): boolean {
    return this.st !== 'pego' && this.st !== 'fim';
  }
  /** testes: avança sem esperar o relógio */
  tick(n: number, dt = 1 / 30): void {
    for (let i = 0; i < n && !this.paused; i++) this.step(dt);
    this.render();
  }

  private step(dt: number): void {
    this.t += dt;
    G.uTime.value = this.t % 100;
    if (this.inMatch) this.anda(dt);
    if (this.st === 'decora') {
      this.T += dt;
      if (this.T > this.cfg.mem) this.apaga();
    } else if (this.st === 'apaga') this.apagaStep(dt);
    else if (this.st === 'onda') this.ondaStep(dt);
    else if (this.st === 'alivio') {
      this.T += dt;
      if (this.T > 9) this.comeca(this.onda + 1);
    } else if (this.st === 'pego') this.pegoStep(dt);
    if (this.bicho && this.st === 'onda') this.bichoStep(dt, this.bicho);
    this.c.update(dt, this.cam.position);
    for (const a of this.live) a.tick?.(dt, this.cam.position);
    this.portas(dt);
    this.lamps(dt);
    this.ceu(dt);
    this.lanternaStep(dt);
    // foto recarrega
    this.photoCd -= dt;
    if (this.flashes < this.cfg.flashes) {
      this.flashT += dt / this.cfg.back;
      if (this.flashT >= 1) (this.flashT = 0), this.flashes++;
    }
    this.flashOn = Math.max(0, this.flashOn - dt * (this.o.calm ? 2.2 : 3.6));
    G.uPh.value = this.flashOn ** 2 * (this.o.calm ? 1.6 : 3.2);
    this.som.tick(dt);
    this.som.listen(this.cam);
    this.hudT -= dt;
    if (this.hudT < 0) (this.hudT = 0.1), this.hudStep();
    if (this.dust && this.light) this.poeira(dt);
  }

  private anda(dt: number): void {
    const [lx, ly] = this.ctl.consumeLook(dt);
    this.fpc.look(lx, ly);
    const [x, y] = this.ctl.dir();
    const ox = this.fp.x,
      oz = this.fp.z;
    this.fp.steer(dt, x, y, this.fpc.yaw);
    this.fp.move(dt);
    const d = Math.hypot(this.fp.x - ox, this.fp.z - oz);
    this.vis = d / dt;
    this.still = this.vis > 0.35 ? 0 : this.still + dt;
    this.stepA += d;
    if (this.stepA > 0.86) {
      this.stepA = 0;
      const r = this.c.L.at(this.fp.x, this.fp.z);
      this.som.step(!!r && r.u.uWet.value > 0.7);
    }
    this.fpc.apply(this.cam, dt, this.fp, this.col);
    this.cam.updateMatrixWorld(true);
  }

  /* ============================== luz ============================== */
  private lamps(dt: number): void {
    for (const l of this.c.L.lamps) {
      let k = l.want;
      if (l.fail > 0 && l.want > 0) {
        // falha: calma = respira; normal = tranco curto
        const q = this.o.calm ? 0.65 + 0.35 * Math.sin(this.t * 1.7 + l.i) : Math.sin(this.t * 23 + l.i * 7) * Math.sin(this.t * 7.3 + l.i) * Math.sin(this.t * 1.9 + l.i * 3) > 0.12 ? 0.12 : 1;
        k *= 1 - l.fail * (1 - q);
      }
      l.on = dt === 0 ? k : l.on + (k - l.on) * Math.min(1, dt * (this.o.calm ? 5 : 26));
      G.uLC.value[l.i].set(l.col.r, l.col.g, l.col.b).multiplyScalar(l.on);
    }
    for (const i of this.c.sky) G.uLC.value[i].multiplyScalar(1 + this.skyK * (this.o.calm ? 2.5 : 6));
    for (const h of this.halos) h.m.uniforms.uK.value.copy(G.uLC.value[h.l.i]).multiplyScalar(0.09 * Math.min(1.4, h.l.k));
  }
  private ceu(dt: number): void {
    this.skyT -= dt;
    if (this.skyT < 0) {
      this.skyT = this.rng.range(13, 30);
      this.skyK = 1;
      this.som.thunder(0.28 + this.cfg.scare * 0.2);
    }
    this.skyK = Math.max(0, this.skyK - dt * (this.o.calm ? 0.8 : 1.7));
  }
  private lanternaStep(dt: number): void {
    this.lampK += ((this.light ? 1 : 0) - this.lampK) * Math.min(1, dt * 22);
    const k = 1 - Math.exp(-dt * 11);
    this.lagYaw += Math.atan2(Math.sin(this.fpc.yaw - this.lagYaw), Math.cos(this.fpc.yaw - this.lagYaw)) * k;
    this.lagPitch += (this.fpc.pitch - this.lagPitch) * k;
    const cy = Math.cos(this.lagYaw),
      sy = Math.sin(this.lagYaw);
    const c = this.cam.position;
    G.uFlP.value.set(c.x + cy * 0.17, c.y - 0.19 + Math.sin(this.fpc.bob * 2) * 0.012, c.z - sy * 0.17);
    const p = this.lagPitch + 0.035 + Math.sin(this.fpc.bob) * 0.012 * this.fp.speedK;
    G.uFlD.value.set(-sy * Math.cos(p), Math.sin(p), -cy * Math.cos(p));
    let f = this.lampK;
    const b = this.bicho;
    // perto da criatura a lanterna falha
    if (b && b.st !== 'some' && f > 0) {
      const d = Math.hypot(b.m.root.position.x - c.x, b.m.root.position.z - c.z);
      if (d < 4.5 && !b.sees) f *= this.o.calm ? 0.75 : 0.6 + 0.4 * (Math.sin(this.t * 31) * Math.sin(this.t * 12.7) > 0.2 ? 0 : 1);
    }
    G.uFlC.value.set(1, 0.9, 0.73).multiplyScalar(this.cfg.lamp * f);
    const dark = this.st === 'onda' || this.st === 'apaga' || this.st === 'pego';
    const a = dark ? this.cfg.amb * (this.light ? 1 : 2.6) : 0.05;
    const v = G.uAmb.value;
    const q = Math.min(1, dt * 2.5);
    v.x += (a * 0.8 - v.x) * q;
    v.y += (a - v.y) * q;
    v.z += (a * 1.5 - v.z) * q;
    G.uFogD.value += ((dark ? 0.095 : 0.032) - G.uFogD.value) * Math.min(1, dt * 1.2);
  }
  private poeira(dt: number): void {
    const { mesh, p } = this.dust!;
    const c = this.cam.position;
    for (let i = 0; i < p.length / 3; i++) {
      p[i * 3 + 1] = (p[i * 3 + 1] + dt * 0.006 * ((i % 5) - 2) + 1) % 1;
      p[i * 3] = (p[i * 3] + dt * 0.004 * ((i % 7) - 3) + 1) % 1;
      // caixa de 5 m que anda com o jogador, sem arrastar os grãos
      const w = (q: number, o: number) => o + ((((q * 5 - o) % 5) + 5) % 5) - 2.5;
      _v.set(w(p[i * 3], c.x), c.y - 1.2 + p[i * 3 + 1] * 2.4, w(p[i * 3 + 2], c.z));
      _w.setScalar(0.012 + (i % 5) * 0.005);
      mesh.setMatrixAt(i, _m.compose(_v, this.cam.quaternion, _w));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  private probes(): void {
    for (const o of this.c.L.objs.values()) if (o.o.visible) this.c.L.probe(o.u, o.o.position.x, Math.max(0.5, o.o.position.y + 0.4), o.o.position.z + (o.id.startsWith('porta') ? 0.4 : 0));
  }
  lanterna(on = !this.light): void {
    if (this.st === 'decora' || !this.inMatch) return;
    this.light = on;
    this.som.click();
    this.hud.light(on);
  }

  /* ============================== fases ============================== */
  private seq: Lamp[] = [];
  private apaga(): void {
    this.st = 'apaga';
    this.T = 0;
    this.hud.phase(false);
    this.hud.hot(false);
    this.casa();
    this.som.quiet(true);
    // do fundo do corredor até você
    this.seq = this.c.L.lamps.filter((l) => l.h[1] > 0.4).sort((a, b) => a.p.z - b.p.z);
    this.hud.say(t('ano3.say.apaga', 'A luz está acabando…'), 3500);
  }
  private apagaStep(dt: number): void {
    this.T += dt;
    const n = Math.floor((this.T - 0.9) / 0.42);
    while (this.seq.length && 9 - this.seq.length <= n) {
      const l = this.seq.shift()!;
      l.want = 0;
      this.som.lamp(l.p);
    }
    if (this.T > 5.3) {
      this.escuro();
      this.lanterna(true);
      this.som.quiet(false);
      this.comeca(0);
    }
  }
  /** ilhas de luz: abajur do posto, negatoscópio, letreiro, uma lâmpada que falha no corredor */
  private escuro(): void {
    const keep = new Set(['posto', 'luz', 'raio']);
    for (const l of this.c.L.lamps) {
      const tube = l.h[1] > 0.4 && l.face === 0;
      l.fail = 0;
      if (tube) l.want = 0;
      else if (this.c.sky.includes(l.i)) l.want = 0.34;
      else l.want = keep.has(l.room) || l.room.startsWith('cor') ? 0.8 : this.rng.next() < 0.4 ? 0.55 : 0;
    }
    const tubes = this.c.L.lamps.filter((l) => l.room.startsWith('cor') && l.h[1] > 0.4);
    const f = this.rng.pick(tubes.slice(1));
    f.want = 0.42;
    f.fail = 1;
  }
  private comeca(w: number): void {
    this.onda = w;
    this.st = 'onda';
    this.waveT = this.lastFind = 0;
    this.escuro();
    this.queue = [...this.plan[w]];
    this.who = [...(QUEM[Math.min(5, this.o.night) - 1][w] ?? [])];
    this.spawnT = w === 0 ? 14 : 9;
    this.evT = 6;
    if (!this.light) this.lanterna(true);
    if (w === 0 && this.o.tutorial && this.o.night === 1) {
      this.tut = true;
      const a = this.queue.shift()!;
      this.poe(a);
      this.fpc.yaw = this.lagYaw = 0;
      this.fpc.pitch = this.lagPitch = 0.1;
      this.fp.place(0.35, -2.2);
      this.hud.say(t('ano3.say.tut', 'Olhe! A cadeira foi parar no teto. Mire nela e tire a foto!'), 9000);
      this.foto1();
    } else {
      const n = this.queue.length;
      this.hud.say(n === 1 ? t('ano3.say.onda1', 'Uma coisa mudou. Ache e fotografe!') : t('ano3.say.ondaN', '{n} coisas mudaram. Ache e fotografe!', { n }), 4600);
    }
    this.nowSlot();
  }
  /** antes × agora, do mesmo lugar */
  private foto1(): void {
    const a = this.live[0];
    const cam = new THREE.PerspectiveCamera(44, 1.6, 0.05, 30);
    cam.layers.enable(1);
    cam.position.set(0.25, 1.5, -2.6);
    cam.lookAt(-0.55, 1.45, -6.8);
    const lum = this.c.L.lamps.map((l) => l.on);
    const shot = (): string => {
      this.c.L.lamps.forEach((l) => (l.on = l.want = l.h[1] > 0.4 ? 1 : l.want));
      this.c.L.lamps.forEach((l) => G.uLC.value[l.i].set(l.col.r, l.col.g, l.col.b));
      const fd = G.uFogD.value,
        fl = G.uFlC.value.x;
      G.uFogD.value = 0.03;
      G.uFlC.value.setScalar(0);
      for (let i = 0; i < 5; i++) this.probes();
      const s = this.snap(cam);
      G.uFogD.value = fd;
      void fl;
      return s;
    };
    const w = this.c.L.lamps.map((l) => l.want);
    a.on(false);
    const A = shot();
    a.on(true);
    const B = shot();
    this.c.L.lamps.forEach((l, i) => ((l.on = lum[i]), (l.want = w[i])));
    this.hud.beforeAfter(A, B);
    this.hud.hot(true);
  }
  private snap(cam: THREE.PerspectiveCamera, W = 336, H = 210): string {
    const sh = G.uShK.value;
    G.uShK.value = 0;
    this.r.setPixelRatio(1);
    this.r.setSize(W, H, false);
    G.uRes.value.set(W, H);
    this.r.render(this.c.L.scene, cam);
    const s = this.r.domElement.toDataURL('image/jpeg', 0.8);
    G.uShK.value = sh;
    this.size();
    return s;
  }
  private poe(a: Ano): void {
    a.on(true);
    this.live.push(a);
    this.liveBoxes();
  }
  private nowSlot(): void {
    const n = this.found.length;
    this.hud.slot(n, null, true);
  }
  private get total(): number {
    return this.ondas.reduce((a, b) => a + b, 0);
  }

  private ondaStep(dt: number): void {
    this.waveT += dt;
    // troca só o que ninguém está vendo
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const a = this.queue[i];
      if (!this.vejo(a.p[0], a.p[1], a.p[2], 1.15) && Math.hypot(a.p[0] - this.fp.x, a.p[2] - this.fp.z) > 1.8) {
        this.queue.splice(i, 1);
        this.poe(a);
      }
    }
    if (this.tut) return;
    // alguém aparece
    if (!this.bicho && this.who.length) {
      this.spawnT -= dt;
      if (this.spawnT < 0) this.nasce(this.who[this.gone++ % this.who.length]);
    }
    // sustos preparados
    this.evT -= dt;
    if (this.evT < 0) this.evento();
    // dica: a sala chama
    const w = this.waveT - this.lastFind;
    const a = this.live[0];
    if (a && w > this.cfg.hint) {
      this.lastFind = this.waveT - this.cfg.hint * 0.45;
      const p = new THREE.Vector3(...a.p);
      this.som.knock(p, 3);
      this.cap(t('ano3.c.batida', 'toc, toc, toc…'), p);
      this.hud.say(t('ano3.say.dica', 'Barulho estranho: {sala}!', { sala: this.c.name(a.r) }), 3800);
    }
    // batida do coração perto do perigo
    const b = this.bicho;
    const d = b && b.st !== 'some' ? Math.hypot(b.m.root.position.x - this.fp.x, b.m.root.position.z - this.fp.z) : 99;
    const k = Math.max(0, Math.min(1, 1 - (d - 1.5) / 7));
    this.som.tension(Math.max(k, 0.12 + this.onda * 0.12));
    this.hud.near(k * 0.75);
    this.heart -= dt;
    if (k > 0.25 && this.heart < 0) {
      this.heart = 1.15 - k * 0.6;
      this.som.heart(k);
      if (k > 0.6) buzz('light');
    }
  }
  private cap(s: string, p: THREE.Vector3): void {
    _v.copy(p).applyMatrix4(this.cam.matrixWorldInverse);
    this.hud.cap(s, _v.x / (Math.hypot(_v.x, _v.z) || 1));
  }
  /** acontece longe ou atrás, nunca na cara sem aviso */
  private evento(): void {
    this.evT = this.rng.range(9, 19) * (this.o.night > 2 ? 0.8 : 1);
    const r = this.rng.int(7);
    const ang = this.fpc.yaw + Math.PI + this.rng.range(-0.8, 0.8);
    const back = new THREE.Vector3(this.fp.x - Math.sin(ang) * 5, 0.2, this.fp.z - Math.cos(ang) * 5);
    const s = this.som;
    if (r === 0) {
      s.quiet(true);
      const from = this.fp.z > -11 ? -21 : 0;
      for (let i = 0; i < 5; i++)
        setTimeout(() => {
          if (this.dead || this.paused) return;
          s.foot(new THREE.Vector3(0, 0.1, from + Math.sign(this.fp.z - from) * i * 0.8), 0.9);
        }, 1400 + i * 640);
      setTimeout(() => !this.dead && s.quiet(false), 5600);
      this.cap(t('ano3.c.passos', 'passos…'), new THREE.Vector3(0, 0, from));
    } else if (r === 1) {
      const ds = this.c.portas.filter((p) => p.want > 0.5 && !this.vejo(p.x, 1.2, p.z, 1.1) && Math.hypot(p.x - this.fp.x, p.z - this.fp.z) > 4 && this.c.L.at(this.fp.x, this.fp.z)?.id !== p.room);
      if (!ds.length) return;
      const p = this.rng.pick(ds);
      s.quiet(true);
      setTimeout(() => {
        if (this.dead || this.st !== 'onda') return;
        this.porta(p, false, true);
        this.cap(t('ano3.c.porta', 'uma porta bateu!'), new THREE.Vector3(p.x, 1, p.z));
        s.quiet(false);
      }, 1900);
    } else if (r === 2) (s.breath(back.setY(1.6), 0.4), this.cap(t('ano3.c.resp', 'respiração…'), back));
    else if (r === 3) (s.drag(back.setY(2.8)), this.cap(t('ano3.c.arrasta', 'algo arrastando…'), back));
    else if (r === 4) (s.whisper(back.setY(1.5)), this.cap(t('ano3.c.sussurro', 'sussurro…'), back));
    else if (r === 5) {
      const l = this.c.L.lamps.filter((q) => q.h[1] > 0.4 && Math.hypot(q.p.x - this.fp.x, q.p.z - this.fp.z) < 9);
      if (!l.length) return;
      const q = this.rng.pick(l),
        w0 = q.want;
      q.want = 0.7;
      q.fail = 1;
      s.lamp(q.p, false);
      setTimeout(() => !this.dead && this.st === 'onda' && ((q.want = w0), (q.fail = w0 ? 1 : 0), s.lamp(q.p)), 2100);
    } else (s.knock(back.setY(1.2), 2), this.cap(t('ano3.c.batida', 'toc, toc, toc…'), back));
  }

  /* ============================== foto ============================== */
  /** ponto na tela e sem parede no meio? */
  vejo(x: number, y: number, z: number, pad = 1): boolean {
    const c = this.cam.position;
    _v.set(x, y, z).applyMatrix4(this.cam.matrixWorldInverse);
    if (_v.z > -0.05) return false;
    _v.applyMatrix4(this.cam.projectionMatrix);
    if (Math.abs(_v.x) > pad || Math.abs(_v.y) > pad) return false;
    // encosta na parede de trás do alvo sem contar
    const k = 1 - Math.min(0.5, 0.22 / (Math.hypot(x - c.x, y - c.y, z - c.z) || 1));
    return !this.c.L.blocked(c.x, c.y, c.z, c.x + (x - c.x) * k, c.y + (y - c.y) * k, c.z + (z - c.z) * k);
  }
  /** anomalia na mira */
  alvo(): Ano | null {
    const c = this.cam.position;
    this.cam.getWorldDirection(_f);
    let best: Ano | null = null,
      bk = 9;
    for (const a of this.live) {
      const dx = a.p[0] - c.x,
        dy = a.p[1] - c.y,
        dz = a.p[2] - c.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > 9) continue;
      const ang = Math.acos(Math.min(1, (dx * _f.x + dy * _f.y + dz * _f.z) / d));
      const lim = Math.atan2(a.s ?? 0.4, d) + 0.13;
      if (ang < lim && ang / lim < bk && this.vejo(a.p[0], a.p[1], a.p[2], 1.1)) (best = a), (bk = ang / lim);
    }
    return best;
  }
  foto(): void {
    if ((this.st !== 'onda' && this.st !== 'alivio') || this.paused || this.photoCd > 0) return;
    if (this.flashes < 1) {
      this.som.empty();
      this.hud.say(t('ano3.say.vazia', 'A máquina está carregando…'), 1500, false);
      return;
    }
    this.flashes--;
    this.photoCd = 0.85;
    const a = this.alvo();
    this.flashOn = 1;
    G.uPh.value = this.o.calm ? 1.6 : 3.2;
    this.fpc.kick(0.6);
    buzz('medium');
    const img = a ? this.snap(this.cam) : '';
    this.hud.white(this.o.calm);
    this.som.shutter(!!a);
    const b = this.bicho;
    if (b && b.st !== 'some' && b.st !== 'foge' && this.noQuadro(b)) this.espanta(b);
    if (a) this.achou(a, img);
    else if (!(b && b.st === 'foge') && this.st === 'onda') {
      this.wasted++;
      this.hud.say(t('ano3.say.nada', 'Nada de estranho aí.'), 1500, false);
    }
  }
  private achou(a: Ano, img: string): void {
    const n = this.found.length;
    this.live.splice(this.live.indexOf(a), 1);
    this.found.push(a);
    this.photos.push(img);
    this.lastFind = this.waveT;
    // some no clarão
    a.on(false);
    this.liveBoxes();
    this.hud.fly(img, n);
    const k = this.found.length / this.total;
    this.hud.clock(k);
    if (this.tut) {
      this.tut = false;
      this.hud.beforeAfter(null);
      this.hud.hot(false);
    }
    if (this.live.length + this.queue.length > 0) {
      const l = this.live.length + this.queue.length;
      this.hud.say(l === 1 ? t('ano3.say.falta1', 'Isso! Falta mais uma.') : t('ano3.say.faltaN', 'Isso! Faltam {n}.', { n: l }), 3000);
      setTimeout(() => !this.dead && this.nowSlot(), 1500);
      if (!this.bicho) this.spawnT = Math.min(this.spawnT, 4);
      return;
    }
    if (this.onda + 1 >= this.ondas.length) return void this.venceu();
    // alívio: a hora passou
    this.st = 'alivio';
    this.T = 0;
    this.sai();
    this.hud.near(0);
    this.som.tension(0);
    this.som.musicbox();
    for (const l of this.c.L.lamps) (l.want = 0.85), (l.fail = 0);
    this.hud.say(t('ano3.say.alivio', 'A luz voltou… respire. Falta pouco para amanhecer!'), 5000);
    setTimeout(() => !this.dead && this.nowSlot(), 1500);
  }
  private venceu(): void {
    this.st = 'fim';
    this.sai();
    this.hud.near(0);
    this.som.tension(0);
    this.som.bell(3);
    this.som.musicbox();
    this.ctl.show(false);
    this.light = false;
    for (const l of this.c.L.lamps) {
      l.fail = 0;
      l.want = this.c.sky.includes(l.i) ? 2.6 : 1;
      if (this.c.sky.includes(l.i)) l.col.set('#ffc98a');
    }
    const r: NoiteResult = { won: true, night: this.o.night, photos: this.found.length, total: this.total, caught: this.caught, wasted: this.wasted, sec: this.t, stars: this.caught === 0 ? 3 : this.caught === 1 ? 2 : 1 };
    this.hud.say(t('ano3.say.manha', 'Seis da manhã! Você conseguiu!'), 4000);
    setTimeout(() => {
      if (this.dead) return;
      const c = this.o.coins(r);
      this.o.onEnd(r);
      this.hud.panel(
        `<h2>${esc(t('ano3.fim', '6h da manhã!'))}</h2><div class="nt-st">${[1, 2, 3].map((i) => NI.estrela(i <= r.stars)).join('')}</div>
<div class="nt-num"><span>${NI.foto}${r.photos}/${r.total}</span><span>${NI.moeda}+${c}</span></div>
<div class="nt-row">${r.night < 5 ? `<button class="nt-bt go" data-a="next">${NI.play}${esc(t('ano.nextNight', 'Noite {n}', { n: r.night + 1 }))}</button>` : ''}<button class="nt-bt${r.night < 5 ? '' : ' go'}" data-a="again">${esc(t('ano.again', 'Repetir'))}</button><button class="nt-bt" data-a="menu" aria-label="${esc(t('ano.menu', 'Menu'))}">${NI.casa}</button></div>`,
        { next: () => this.o.onNext(), again: () => this.o.onAgain(), menu: () => this.o.onMenu() },
      );
    }, 3200);
  }

  /* ============================== portas ============================== */
  private porta(p: Porta, open: boolean, slam = false): void {
    p.want = open ? 1 : 0;
    const at = new THREE.Vector3(p.x, 1, p.z);
    if (open) this.som.creak(at);
    else setTimeout(() => !this.dead && this.som.slam(at, slam ? 1 : 0.55), slam ? 90 : 260);
    if (slam) p.a = Math.min(p.a, 0.35);
    this.heardAt(p.x, p.z);
  }
  private poseDoor(p: Porta): void {
    p.o.o.rotation.y = -Math.PI / 2 + p.side * p.open * p.a * (p.a > 0 ? 1 : 0);
  }
  private portas(dt: number): void {
    let ch = false;
    for (const p of this.c.portas) {
      if (Math.abs(p.a - p.want) < 0.001) continue;
      const was = p.box.off;
      // não fecha em cima de você
      const onme = p.want < 0.5 && Math.abs(this.fp.x - p.x) < 0.42 && Math.abs(this.fp.z - p.z) < 0.75;
      if (onme) continue;
      p.a += Math.sign(p.want - p.a) * Math.min(Math.abs(p.want - p.a), dt * 3.4);
      p.box.off = p.a > 0.25;
      if (was !== p.box.off) ch = true;
      this.poseDoor(p);
    }
    if (ch) this.liveBoxes();
  }

  /* ============================== criaturas ============================== */
  private noQuadro(b: Bicho): boolean {
    const p = b.m.root.position;
    const h = b.m.h;
    b.m.headAt(_w);
    const hx = _w.x,
      hy = _w.y,
      hz = _w.z;
    return this.vejo(hx, hy, hz, 1.02) || this.vejo(p.x, p.y + h * 0.66, p.z, 1.02) || this.vejo(p.x, p.y + h * 0.42, p.z, 1.02) || this.vejo(p.x, p.y + h * 0.15, p.z, 0.98);
  }
  /** caminho: sala → porta → corredor → porta → sala. Devolve o próximo ponto */
  private rumo(x: number, z: number, tx: number, tz: number, out: THREE.Vector3): THREE.Vector3 {
    const L = this.c.L;
    const hall = (r?: string) => !r || r.startsWith('cor') || r === 'posto';
    const a = L.at(x, z)?.id,
      b = L.at(tx, tz)?.id;
    if (a === b || (hall(a) && hall(b))) return out.set(tx, 0, tz);
    const door = (r: string) => this.c.portas.find((p) => p.room === r)!;
    if (!hall(a)) {
      const d = door(a!);
      return Math.abs(z - d.z) > 0.25 && Math.abs(x - d.x) > 0.3 ? out.set(d.x + d.side * 0.7, 0, d.z) : out.set(d.x - d.side * 0.7, 0, d.z);
    }
    const d = door(b!);
    return Math.abs(z - d.z) > 0.25 ? out.set(d.x - d.side * 0.75, 0, d.z) : out.set(d.x + d.side * 0.8, 0, d.z);
  }
  /** desencosta de móvel e parede para nunca aparecer dentro deles */
  private solta(p: THREE.Vector3): void {
    for (const b of this.col.boxes) {
      const r = 0.24;
      if (p.x < b.x0 - r || p.x > b.x1 + r || p.z < b.z0 - r || p.z > b.z1 + r || (b.y1 ?? 9) < 0.3) continue;
      const q = [p.x - (b.x0 - r), b.x1 + r - p.x, p.z - (b.z0 - r), b.z1 + r - p.z];
      const i = q.indexOf(Math.min(...q));
      if (i === 0) p.x = b.x0 - r;
      else if (i === 1) p.x = b.x1 + r;
      else if (i === 2) p.z = b.z0 - r;
      else p.z = b.z1 + r;
    }
  }
  nasce(k: Kind, x?: number, z?: number): boolean {
    const me = this.c.L.at(this.fp.x, this.fp.z);
    let porta: Porta | null = null;
    if (x === undefined) {
      if (k === 'espreita') {
        porta = this.c.portas.find((p) => p.room === me?.id) ?? null;
        // só quando você está numa sala com porta
        if (!porta || Math.hypot(this.fp.x - porta.x, this.fp.z - porta.z) < 1.6) {
          this.spawnT = 1;
          return false;
        }
        if (porta.want < 0.5) porta.want = 1;
      } else {
        const c: [number, number][] = [];
        for (let q = this.c.hall.z0 + 1; q < this.c.hall.z1; q += 1.5) c.push([0, q]);
        for (const r of this.c.L.rooms.values()) if (!r.id.startsWith('cor') && r.id !== 'posto') c.push([(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2]);
        const ok = c.filter(([a, b]) => {
          const d = Math.hypot(a - this.fp.x, b - this.fp.z);
          return d > 7 && d < 17 && !this.vejo(a, 1.9, b, 1.2) && !this.vejo(a, 1, b, 1.2);
        });
        if (!ok.length) {
          this.spawnT = 0.6;
          return false;
        }
        [x, z] = this.rng.pick(ok);
      }
    }
    this.sai(true);
    const b = new Bicho(k, this.o.tier);
    this.bicho = b;
    if (k === 'espreita') {
      porta ??= this.c.portas.find((p) => p.room === me?.id) ?? this.c.portas[0];
      b.porta = porta;
      const s = porta.side;
      b.m.root.position.set(porta.x - s * 0.44, 0, porta.z - s * 0.8);
      b.m.root.rotation.y = (s * Math.PI) / 2;
      b.m.pose = 'espia';
      this.som.creak(new THREE.Vector3(porta.x, 1.5, porta.z), 0.8);
      this.som.knock(new THREE.Vector3(porta.x, 1.5, porta.z), 2);
      this.cap(t('ano3.c.naporta', 'tem alguém na porta…'), new THREE.Vector3(porta.x, 1, porta.z));
    } else {
      b.m.root.position.set(x!, 0, z!);
      this.solta(b.m.root.position);
      b.goal.copy(b.m.root.position);
    }
    b.m.look.copy(this.cam.position);
    b.m.update(0, true);
    this.c.L.scene.add(b.m.root);
    for (let i = 0; i < 4; i++) this.c.L.probe(b.m.u, b.m.root.position.x, 1.6, b.m.root.position.z);
    return true;
  }
  /** tira de cena */
  private sai(now = false): void {
    const b = this.bicho;
    if (!b) return;
    this.hud.rule(null);
    if (now) {
      b.m.dispose();
      this.bicho = null;
    } else b.st = 'some';
  }
  private espanta(b: Bicho): void {
    if (b.kind === 'escuta') return;
    if (b.kind === 'espreita') {
      b.m.ext = Math.max(0, b.m.ext - 0.45);
      return;
    }
    b.st = 'foge';
    b.t = 0;
    b.m.pose = 'cobre';
    this.som.whisper(b.m.root.position.clone().setY(1.8));
  }
  /** escuta: algo fez barulho aqui */
  private heardAt(x: number, z: number): void {
    const b = this.bicho;
    if (b?.kind === 'escuta') (b.goal.set(x, 0, z), (b.heard = 3));
  }
  private apresenta(b: Bicho): void {
    b.first = false;
    if (this.o.known.includes(b.kind)) {
      this.som.sting(0.55);
      return;
    }
    this.o.known.push(b.kind);
    this.o.onKnown(b.kind);
    this.som.sting(0.8);
    const img = this.retrato(b);
    this.pause();
    this.hud.panel(
      `<div class="nt-who"><img src="${img}" alt=""><div><i class="ri">${NI[b.kind]}</i><h2>${esc(whoName(b.kind))}</h2><p>${esc(ruleText(b.kind))}</p><button class="nt-bt go" data-a="ok">${esc(t('ano3.entendi', 'Entendi!'))}</button></div></div>`,
      {},
      () => this.resume(),
    );
    say(ruleText(b.kind), { urgent: true, cool: 0 });
  }
  /** foto de rosto da criatura para o cartão da regra */
  private retrato(b: Bicho): string {
    b.m.headAt(_w);
    const cam = new THREE.PerspectiveCamera(30, 1 / 1.1, 0.05, 20);
    const d = _f.copy(this.cam.position).sub(_w).setY(0).normalize();
    cam.position.copy(_w).addScaledVector(d, 1.5).add(_v.set(d.z * 0.35, -0.08, -d.x * 0.35));
    cam.lookAt(_w.x, _w.y - 0.08, _w.z);
    const s = { p: G.uFlP.value.clone(), d: G.uFlD.value.clone(), c: G.uFlC.value.clone(), f: G.uFogD.value };
    G.uFlP.value.copy(cam.position).add(_v.set(0.5, -0.5, 0));
    G.uFlD.value.copy(_w).sub(G.uFlP.value).normalize();
    G.uFlC.value.set(1, 0.88, 0.7).multiplyScalar(5);
    const hid: THREE.Object3D[] = [];
    this.c.L.scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.visible && !(o as THREE.SkinnedMesh).isSkinnedMesh) (o.visible = false), hid.push(o);
    });
    const r = this.snap(cam, 220, 242);
    hid.forEach((o) => (o.visible = true));
    G.uFlP.value.copy(s.p);
    G.uFlD.value.copy(s.d);
    G.uFlC.value.copy(s.c);
    return r;
  }

  private bichoStep(dt: number, b: Bicho): void {
    const m = b.m,
      p = m.root.position,
      me = this.fp;
    b.t += dt;
    b.life += dt;
    m.look.copy(this.cam.position);
    const d = Math.hypot(p.x - me.x, p.z - me.z);
    if (b.st === 'some' || b.st === 'foge') {
      const k = b.st === 'foge' ? (b.t - 0.75) / 0.55 : b.t / 0.4;
      m.u.uFade.value = 1 - Math.max(0, Math.min(1, k));
      m.update(dt);
      if (k >= 1) {
        this.sai(true);
        this.spawnT = this.rng.range(11, 18) * (this.o.diff === 'dificil' ? 0.65 : 1);
      }
      return;
    }
    const sees = this.noQuadro(b);
    if (sees !== b.sees) {
      b.sees = sees;
      // tirou o olho: muda de pose e só depois anda
      if (!sees) (m.seed++, (b.hidT = 0));
      else b.seenT = 0;
    }
    sees ? (b.seenT += dt) : (b.hidT += dt);
    if (sees && b.first && d < 11 && b.seenT > 0.35) {
      if (b.kind !== 'espreita' || m.ext > 0.12) this.apresenta(b);
      if (this.paused) return;
    }
    const V = this.cfg.v;
    let reach = 1.12;
    b.bad = false;
    if (b.kind === 'comprido') {
      if (!sees) {
        if (b.hidT > 0.35) {
          const v = V * (d > 6 ? 1.35 : 1);
          this.rumo(p.x, p.z, me.x, me.z, _w);
          this.vai(b, _w.x, _w.z, v, dt);
          m.v = 1;
        }
        m.pose = d < 2.6 ? 'alcanca' : d < 5.5 ? 'torto' : 'pe';
        m.root.rotation.y = Math.atan2(me.x - p.x, me.z - p.z);
        m.update(dt, true);
        b.bad = d < 6;
      } else {
        // parado demais: só a cabeça acompanha, devagar
        m.v = 0;
        m.lookK = 1;
        m.update(dt * 0.35);
      }
      if (b.life > 55 && !sees) this.sai();
      if (sees) reach = 0;
    } else if (b.kind === 'espreita') {
      const q = b.porta!;
      const inside = this.c.L.at(me.x, me.z)?.id === q.room;
      const T = this.cfg.door;
      if (q.want < 0.5 && q.a < 0.2) {
        // fechou a tempo: três murros e vai embora
        this.som.knock(new THREE.Vector3(q.x, 1.4, q.z), 3);
        setTimeout(() => !this.dead && this.som.foot(new THREE.Vector3(0, 0, q.z - 3), 0.8), 1900);
        this.hud.say(t('ano3.say.salvo', 'Ufa! Ele foi embora.'), 2200);
        this.sai();
        return;
      }
      m.ext = Math.min(1, m.ext + (dt / T) * (inside ? 1 : 0.6));
      m.pose = 'espia';
      m.root.position.x = q.x - q.side * (0.5 - m.ext * 0.16);
      m.update(dt);
      b.bad = m.ext > 0.35;
      if (Math.floor(b.life * 0.7) !== Math.floor((b.life - dt) * 0.7)) this.som.creak(new THREE.Vector3(q.x, 1.7, q.z), 0.4);
      reach = 0;
      if (m.ext >= 1 && inside) return this.pego(b);
      if (m.ext >= 1 || (!inside && b.life > T * 1.5)) this.sai();
      if (!inside && d < 0.9) return this.pego(b);
    } else if (b.kind === 'escuta') {
      const loud = this.vis > 0.6 && d < 8.5;
      if (loud) (b.goal.set(me.x, 0, me.z), (b.heard = 2.6));
      b.heard -= dt;
      const hunt = b.heard > 0;
      if (!hunt && Math.hypot(b.goal.x - p.x, b.goal.z - p.z) < 0.6) b.goal.set(this.rng.range(-0.5, 0.5), 0, Math.max(-22, Math.min(0, me.z + this.rng.range(-7, 7))));
      this.rumo(p.x, p.z, b.goal.x, b.goal.z, _w);
      // para antes de atropelar quem está quieto
      const stop = this.still > 0.5 && d < 1.35;
      const v = stop ? 0 : hunt ? V * 1.12 : V * 0.5;
      this.vai(b, _w.x, _w.z, v, dt, true);
      m.v += ((v > 0 ? 1 : 0) - m.v) * Math.min(1, dt * 5);
      m.ph += dt * v * 4.2;
      m.pose = 'escuta';
      m.update(dt);
      b.bad = this.vis > 0.35 && d < 8.5;
      reach = this.still < 0.35 ? 1.15 : 0;
      if (Math.floor(b.life / 3.4) !== Math.floor((b.life - dt) / 3.4)) this.som.breath(p.clone().setY(1.3), 0.6);
      if (b.life > 38 && !sees && this.still > 0.5) this.sai();
    } else {
      const lit = this.light;
      if (lit) b.heard = 1.6;
      b.heard -= dt;
      this.rumo(p.x, p.z, me.x, me.z, _w);
      const v = b.heard > 0 ? V * 0.95 : 0;
      this.vai(b, _w.x, _w.z, v, dt, true);
      m.v += ((v > 0 ? 1 : 0) - m.v) * Math.min(1, dt * 3);
      m.ext += ((v > 0 ? 1 : 0.15) - m.ext) * Math.min(1, dt * 2);
      m.root.position.y = 0.12 + Math.sin(this.t * 2.1) * 0.06;
      m.update(dt);
      b.bad = lit && d < 9;
      reach = lit ? 1.15 : 0;
      if (Math.floor(b.life * 1.4) !== Math.floor((b.life - dt) * 1.4) && v > 0) this.som.flutter(p.clone().setY(1.8));
      if (!lit && b.heard < -2.2) (this.sai(), this.hud.say(t('ano3.say.voou', 'Ela foi embora. Pode acender!'), 2400));
    }
    // luz ao vivo e portas no caminho
    if ((this.probeN = (this.probeN + 1) % 6) === 0) this.c.L.probe(m.u, p.x, 1.6, p.z);
    const known = !b.first || this.o.known.includes(b.kind);
    this.hud.rule(known && (b.kind === 'espreita' || !b.first || d < 5) ? b.kind : null, b.bad);
    this.hud.light(this.light, b.kind === 'mariposa' && this.light && b.bad);
    if (reach > 0 && d < reach && b.life > 1.5) this.pego(b);
  }
  private probeN = 0;
  /** anda até o ponto, abre porta, faz passo */
  private vai(b: Bicho, x: number, z: number, v: number, dt: number, turn = false): void {
    const p = b.m.root.position;
    const dx = x - p.x,
      dz = z - p.z,
      d = Math.hypot(dx, dz);
    if (v <= 0 || d < 0.02) return;
    const s = Math.min(d, v * dt);
    p.x += (dx / d) * s;
    p.z += (dz / d) * s;
    if (Math.abs(p.x) < 1.25 || Math.abs(p.x) > 1.85) this.solta(p);
    if (turn) {
      const a = Math.atan2(dx, dz) - b.m.root.rotation.y;
      b.m.root.rotation.y += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * 5);
    }
    for (const q of this.c.portas) if (q.want < 0.5 && Math.abs(p.x - q.x) < 0.7 && Math.abs(p.z - q.z) < 0.5 && b.life > 1) this.porta(q, true);
    b.stepA += s;
    if (b.stepA > 0.95 && b.kind !== 'mariposa') {
      b.stepA = 0;
      this.som.foot(p.clone().setY(0.1), 0.75);
      if (!b.sees && this.rng.next() < 0.4) this.cap(t('ano3.c.passos', 'passos…'), p);
    }
  }

  /* ============================== pego ============================== */
  private pego(b: Bicho): void {
    if (this.st !== 'onda') return;
    this.st = 'pego';
    this.T = 0;
    this.caught++;
    this.ctl.show(false);
    this.hud.rule(null);
    this.hud.near(0);
    this.som.quiet(true);
    this.fp.stop();
    b.bad = false;
  }
  private pegoStep(dt: number): void {
    const b = this.bicho;
    if (!b) return;
    this.T += dt;
    const calm = this.cfg.scare === 0;
    const p = b.m.root.position;
    // 1) silêncio, a câmera vira para ela; 2) vem; 3) escuro
    b.m.headAt(_w);
    const want = Math.atan2(-(_w.x - this.cam.position.x), -(_w.z - this.cam.position.z));
    const wp = Math.atan2(_w.y - 0.05 - this.cam.position.y, Math.hypot(_w.x - this.cam.position.x, _w.z - this.cam.position.z));
    const k = Math.min(1, dt * (this.T > 0.35 ? 9 : 2));
    this.fpc.yaw += Math.atan2(Math.sin(want - this.fpc.yaw), Math.cos(want - this.fpc.yaw)) * k;
    this.fpc.pitch += (Math.min(0.9, wp) - this.fpc.pitch) * k;
    if (b.kind !== 'espreita') {
      b.m.pose = b.kind === 'mariposa' ? 'asas' : 'bote';
      b.m.ext = 1;
      b.m.root.rotation.y = Math.atan2(this.cam.position.x - p.x, this.cam.position.z - p.z);
      const d = Math.hypot(this.cam.position.x - p.x, this.cam.position.z - p.z);
      const tgt = calm ? 1.5 : this.T > 0.7 ? 0.62 : 1.3;
      const s = (d - tgt) * Math.min(1, dt * (this.T > 0.7 ? 10 : 4));
      p.x += ((this.cam.position.x - p.x) / d) * s;
      p.z += ((this.cam.position.z - p.z) / d) * s;
    }
    b.m.look.copy(this.cam.position);
    b.m.update(dt);
    if (this.T - dt < 0.7 && this.T >= 0.7) {
      this.som.sting(1);
      if (!calm) (this.fpc.addShake(0.8), buzz('heavy'));
    }
    G.uFlP.value.copy(this.cam.position);
    this.fpc.apply(this.cam, dt, this.fp, null);
    this.cam.updateMatrixWorld(true);
    if (this.T > (calm ? 1.2 : 1.35) && this.T - dt <= (calm ? 1.2 : 1.35)) {
      const img = this.retrato(b);
      this.hud.black(true, calm ? 700 : 160);
      setTimeout(() => {
        if (this.dead) return;
        this.hud.panel(
          `<div class="nt-who"><img src="${img}" alt=""><div><h2>${esc(t('ano3.pego', '{nome} pegou você!', { nome: whoName(b.kind) }))}</h2><i class="ri">${NI[b.kind]}</i><p>${esc(ruleText(b.kind))}</p><div class="nt-row"><button class="nt-bt go" data-a="volta">${NI.play}${esc(t('ano3.volta', 'Tentar de novo'))}</button><button class="nt-bt" data-a="menu" aria-label="${esc(t('ano.menu', 'Menu'))}">${NI.casa}</button></div></div></div>`,
          { volta: () => this.volta(), menu: () => (this.fimPerdeu(), this.o.onMenu()) },
        );
        say(ruleText(b.kind), { urgent: true, cool: 0 });
      }, 900);
    }
  }
  private fimPerdeu(): void {
    this.o.onEnd({ won: false, night: this.o.night, photos: this.found.length, total: this.total, caught: this.caught, wasted: this.wasted, sec: this.t, stars: 0 });
  }
  /** volta ao começo da onda (o que já achou fica) */
  private volta(): void {
    this.sai(true);
    this.hud.close(true);
    this.casa();
    this.st = 'onda';
    this.flashes = this.cfg.flashes;
    this.flashT = 0;
    this.spawnT = 13;
    this.lastFind = this.waveT;
    this.evT = 7;
    this.still = 0;
    this.som.quiet(false);
    if (!this.light) this.lanterna(true);
    this.c.portas.forEach((p) => (p.want = 1));
    this.last = performance.now();
    this.paused = false;
    this.ctl.show(true);
    this.hud.black(false, 700);
  }

  /* ============================== hud ============================== */
  private hudStep(): void {
    this.probes();
    this.hud.charge(this.flashes, this.cfg.flashes, this.flashT);
    if (this.st !== 'onda') this.hud.act(null);
    this.hud.aim(this.st === 'onda' && !!this.alvo() && (this.tut || this.o.diff === 'facil'));
    // porta perto e na frente
    let best: Porta | null = null,
      bd = 1.9;
    this.cam.getWorldDirection(_f);
    const room = this.c.L.at(this.fp.x, this.fp.z)?.id;
    for (const p of this.c.portas) {
      const dx = p.x - this.fp.x,
        dz = p.z - this.fp.z,
        d = Math.hypot(dx, dz);
      const b = this.bicho;
      const urgent = b?.kind === 'espreita' && b.porta === p && b.st === 'vem' && room === p.room;
      if (urgent && d < 3.2) {
        best = p;
        break;
      }
      if (d < bd && (dx * _f.x + dz * _f.z) / d > 0.3) (best = p), (bd = d);
    }
    this.near = best && this.st === 'onda' ? { p: best } : null;
    const b = this.bicho;
    if (this.near) this.hud.act(best!.want > 0.5 ? 'fecha' : 'abre', 0, b?.kind === 'espreita' && b.porta === best && best!.want > 0.5);
    else if (this.st === 'onda') this.hud.act(null);
  }
  private verAlbum(): void {
    if (this.hud.open || !this.inMatch || this.tut) return;
    this.pause();
    const here = this.c.L.at(this.fp.x, this.fp.z)?.id ?? 'corA';
    const ids = [...this.shots.keys()];
    const body = (id: string) => this.shots.get(id)!.map((s) => `<div class="nt-pol"><img src="${s}" alt=""></div>`).join('');
    const p = this.hud.panel(
      `<div class="tabs">${ids.map((i) => `<button data-r="${i}" class="${i === here ? 'on' : ''}">${esc(this.c.name(i))}</button>`).join('')}</div><div class="ph">${body(here)}</div><div class="nt-row x"><button class="nt-bt go" data-a="ok">${esc(t('ano3.voltar', 'Voltar'))}</button></div>`,
      {},
      () => this.resume(),
      'nt-alb',
    );
    p.querySelector('.tabs')!.addEventListener('click', (e) => {
      const q = (e.target as HTMLElement).closest<HTMLElement>('[data-r]');
      if (!q) return;
      p.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === q));
      p.querySelector('.ph')!.innerHTML = body(q.dataset.r!);
    });
    p.querySelector<HTMLElement>('.tabs .on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }

  private render(): void {
    const S = this.c.L.scene;
    if (this.shRT && this.gov.tier >= 1 && this.lampK > 0.05) {
      // sombra da lanterna
      this.shCam.position.copy(G.uFlP.value);
      this.shCam.up.set(0, 1, 0);
      this.shCam.lookAt(_v.copy(G.uFlP.value).add(G.uFlD.value));
      this.shCam.updateMatrixWorld(true);
      S.overrideMaterial = this.depthMat;
      this.r.setRenderTarget(this.shRT);
      this.r.clear();
      this.r.render(S, this.shCam);
      this.r.setRenderTarget(null);
      S.overrideMaterial = null;
      G.uShM.value.multiplyMatrices(this.shCam.projectionMatrix, this.shCam.matrixWorldInverse);
      G.uShK.value = 1;
    } else G.uShK.value = 0;
    this.r.render(S, this.cam);
  }
  dispose(): void {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.offs.forEach((f) => f());
    this.sai(true);
    this.ctl.dispose();
    this.hud.dispose();
    this.som.dispose();
    this.c.L.dispose();
    this.haloTex?.dispose();
    this.depthMat.dispose();
    this.shRT?.depthTexture?.dispose();
    this.shRT?.dispose();
    G.uShT.value = null;
    G.uShK.value = 0;
    disposeTextures();
    this.r.dispose();
    this.r.forceContextLoss();
    this.r.domElement.remove();
  }
}
export { KINDS };
