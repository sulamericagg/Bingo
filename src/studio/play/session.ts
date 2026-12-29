/* ============================================================
 *  BLOOP STUDIO — MODO JOGAR.
 *  Monta a física (cannon-es, carregado sob demanda) a partir da criação:
 *   - peças paradas → corpos estáticos + malhas FUNDIDAS por material;
 *   - criações repetidas e paradas (ex.: 30 árvores) → InstancedMesh;
 *   - grupos que se mexem (dinâmicos, juntas, portas) → um corpo por grupo;
 *   - veículos (assento + rodas/propulsores) → RaycastVehicle / voo;
 *   - fichas de lógica (botão, zona, timer) → portas, luzes, sons, pontos…
 *  O Bloop anda (joystick + arrastar para olhar), pula, aperta e dirige.
 * ============================================================ */
import * as THREE from 'three';
import type * as CANNON from 'cannon-es';
import { t } from '../../i18n';
import { tap } from '../../core/haptics';
import { sfx } from '../../3d/common/sfx';
import { bigMoment, notify, setNotifyTop } from '../../ui/notify';
import { bindButton, createJoystick, createLook, type Joystick, type LookDrag, type BoundButton } from '../../ui/touch';
import { LIMITS, isVehicle, type Objective, type Action, type Creation, type Joint, type LogicRule, type Part, type SoundId, type Vec3 } from '../format';
import { Batcher, buildPart, disposeTree, partMatrix, resolveRef, type Resolver } from '../render/build';
import { primGeometry } from '../render/geo';
import { materialFor } from '../render/mats';
import { CH, RES, type WorldView } from '../world/terrain';
import { BloopAvatar } from './avatar';
import { Horror, horrorSound, loadHorror } from './horror';
import { ScriptVM, walkBlocks, type VmHost } from './vm';
import { filterMessage } from '../../../shared/moderation';

type CannonNS = typeof CANNON;
type BodyU = CANNON.Body & { userData?: { pid?: number; cluster?: string } };
const D2R = Math.PI / 180;
const STIFF = 55;
const UP = new THREE.Vector3(0, 1, 0);

export interface PlayHost {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  /** camada do HUD (por cima do canvas) */
  layer: HTMLElement;
  world: WorldView;
  resolve: Resolver;
  detail: number;
  tier: number;
  standard: boolean;
  /** texto do botão de sair (ex.: "Editar") */
  exitLabel: string;
  onExit(): void;
  /** venceu o mapa (chegada ou ficha "vencer") */
  onWin?(timeSec: number, score: number): void;
  /** "Testar daqui": começa neste ponto em vez do ponto de início */
  spawnAt?: THREE.Vector3;
}

interface Enemy {
  inst: Inst;
  part: Part;
  cl: Cluster;
  home: THREE.Vector3;
  dead: boolean;
  t: number;
  half: THREE.Vector3;
  /** criatura do kit de terror: já está vindo */
  awake?: boolean;
}
interface ObjState {
  o: Objective;
  done: boolean;
  box?: THREE.Box3;
}

interface Pose {
  p: THREE.Vector3;
  q: THREE.Quaternion;
  s: THREE.Vector3;
}

interface Cluster {
  key: string;
  parts: Part[];
  kind: 'dynamic' | 'kinematic';
  body: CANNON.Body;
  obj: THREE.Group;
  p0: THREE.Vector3;
  q0: THREE.Quaternion;
  anim?: { t: number; dur: number; fp: THREE.Vector3; fq: THREE.Quaternion; tp: THREE.Vector3; tq: THREE.Quaternion };
  open?: boolean;
}

interface WheelRT {
  idx: number;
  obj: THREE.Object3D;
  qRel: THREE.Quaternion;
  front: boolean;
}
interface Vehicle {
  inst: Inst;
  cl: Cluster;
  rv: CANNON.RaycastVehicle | null;
  wheels: WheelRT[];
  seatLocal: THREE.Vector3;
  thrusters: THREE.Vector3[];
  mass: number;
  size: number;
}

interface JointRT {
  j: Joint;
  con: CANNON.Constraint | null;
  hinge: CANNON.HingeConstraint | null;
  a: CANNON.Body;
  b: CANNON.Body;
  axisW: THREE.Vector3;
  qa0: THREE.Quaternion;
  qb0: THREE.Quaternion;
  motorOn: boolean;
  slider?: { cl: Cluster; s: number; dir: number };
}

interface Trig {
  part: Part;
  box: THREE.Box3;
  inst: Inst;
}

interface Inst {
  c: Creation;
  m: THREE.Matrix4;
  pose: Map<number, Pose>;
  clusterOf: Map<number, Cluster>;
  meshes: Map<number, THREE.Object3D>;
  joints: JointRT[];
  rules: LogicRule[];
  lit: Map<number, boolean>;
  inside: Set<number>;
  timers: { rule: LogicRule; next: number }[];
  /** blocos de lógica desta instância */
  vm?: ScriptVM;
  /** corpos estáticos por peça (para "destruir") */
  sbodies: Map<number, CANNON.Body>;
  /** peças vigiadas por eventos "ao tocar" / coletáveis */
  touchIn: Set<number>;
  gone: Set<number>;
}

const SND: Record<SoundId, () => void> = {
  ding: () => sfx.catch(),
  pop: () => sfx.pop(),
  boing: () => sfx.boing(),
  whoosh: () => sfx.whoosh(),
  fanfare: () => (sfx.fix(), sfx.sparkle()),
  boom: () => (sfx.crash(), sfx.bump()),
  creak: () => horrorSound('creak'),
  growl: () => horrorSound('growl'),
  heart: () => horrorSound('heart'),
  whisper: () => horrorSound('whisper'),
  scream: () => horrorSound('scream'),
};

export class PlaySession {
  private world: CANNON.World;
  private root = new THREE.Group();
  private insts: Inst[] = [];
  private clusters: Cluster[] = [];
  private bodies: CANNON.Body[] = [];
  private batch = new Batcher();
  private instTemplates = new Map<string, { m: THREE.Matrix4[]; c: Creation }>();
  private vehicles: Vehicle[] = [];
  private driving: Vehicle | null = null;
  private avatar: BloopAvatar;
  private me: CANNON.Body;
  private meMat: CANNON.Material;
  private solid: CANNON.Material;
  private anchor: CANNON.Body;
  private grounded = false;
  private groundVel = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0.32;
  private faceYaw = 0;
  /** empurrão do PvP online: controle fraco por um instante */
  private shoveT = 0;
  private spawn = new THREE.Vector3(0, 1, 6);
  private spawnYaw = 0;
  private checkpoint: THREE.Vector3 | null = null;
  private checkpoints: Trig[] = [];
  private goals: Trig[] = [];
  private hazards: Trig[] = [];
  private buttons: Trig[] = [];
  private collects: Trig[] = [];
  private touches: Trig[] = [];
  private lives = -1;
  private livesStart = -1;
  private team = 0;
  private lost = false;
  private zones: Trig[] = [];
  private lights: { pid: number; inst: Inst; light: THREE.PointLight }[] = [];
  private spawned: { body: CANNON.Body; obj: THREE.Object3D }[] = [];
  private hf = new Map<string, CANNON.Body>();
  private trees = new Map<string, CANNON.Body>();
  private treeT = 0;
  private hfKey = '';
  private score = 0;
  private time = 0;
  private won = false;
  private hasGoal = false;
  private joy: Joystick;
  private look: LookDrag;
  private hud: HTMLElement;
  private btns: BoundButton[] = [];
  private actBtn: HTMLButtonElement;
  private jumpWant = false;
  private act: (() => void) | null = null;
  private chip: HTMLElement;
  private pressCd = 0;
  private camPos = new THREE.Vector3();
  private disposed = false;
  private enemies: Enemy[] = [];
  private ores = 0;
  private oreT = 0;
  private defeated = 0;
  private collected = 0;
  private hurtCd = 0;
  /** kit de terror (só existe se o mapa usa) */
  private horror: Horror | null = null;
  private creaks: { inst: Inst; part: Part; done: boolean }[] = [];
  private flickers: { inst: Inst; pid: number; t: number; on: boolean }[] = [];
  private scares: { box: THREE.Box3; done: boolean }[] = [];
  private objs: ObjState[] = [];
  private missionEl: HTMLElement | null = null;
  private endEl: HTMLElement | null = null;
  private islandBodies = new Map<string, CANNON.Body>();
  private inWater = false;

  constructor(
    private C: CannonNS,
    private h: PlayHost,
    private doc: Creation,
  ) {
    const w = new C.World({ gravity: new C.Vec3(0, -9.82, 0) });
    w.broadphase = new C.SAPBroadphase(w);
    w.allowSleep = true;
    (w.solver as CANNON.GSSolver).iterations = h.tier <= 1 ? 7 : 10;
    w.defaultContactMaterial.friction = 0.35;
    w.defaultContactMaterial.restitution = 0.05;
    this.world = w;
    this.meMat = new C.Material('me');
    this.solid = new C.Material('solid');
    w.addContactMaterial(new C.ContactMaterial(this.meMat, this.solid, { friction: 0, restitution: 0 }));
    w.addContactMaterial(new C.ContactMaterial(this.solid, this.solid, { friction: 0.4, restitution: 0.05 }));
    this.anchor = new C.Body({ mass: 0 });
    w.addBody(this.anchor);
    h.scene.add(this.root);

    this.groundBodies();
    // criação principal + importadas
    this.addInstance(doc, new THREE.Matrix4(), 0);
    this.flushStatic();
    this.findSpawn();
    if (h.spawnAt) {
      const gh = h.world.heightAt(h.spawnAt.x, h.spawnAt.z);
      this.spawn.set(h.spawnAt.x, Math.max(h.spawnAt.y, Number.isFinite(gh) ? gh : 0) + 1.2, h.spawnAt.z);
    }

    // o Bloop
    this.avatar = new BloopAvatar(h.standard);
    this.root.add(this.avatar.root);
    this.me = new C.Body({ mass: 1, material: this.meMat, fixedRotation: true, linearDamping: 0.05, allowSleep: false });
    this.me.addShape(new C.Sphere(0.45));
    this.world.addBody(this.me);
    this.respawn(true);
    if (doc.scene?.torch || this.creaks.length || this.flickers.length || this.scares.length || this.enemies.some((e) => e.part.trick)) this.horror = new Horror(this.root, h.layer, !!doc.scene?.torch);
    else if (/"snd":"(creak|growl|heart|whisper|scream)"/.test(JSON.stringify([doc.logic, doc.scripts]))) loadHorror();

    // HUD
    this.hud = document.createElement('div');
    this.hud.className = 'bs-play';
    this.hud.innerHTML = `
      <button class="bs-pbtn bs-exit" data-touch-ignore>${h.exitLabel}</button>
      <div class="bs-chip" hidden></div>
      <button class="bs-round bs-jump" aria-label="${t('studio.play.jump', 'Pular')}"><svg viewBox="0 0 24 24"><path d="M12 4l7 8h-4v7H9v-7H5z" fill="currentColor"/></svg></button>
      <button class="bs-round bs-actbtn" hidden></button>`;
    h.layer.appendChild(this.hud);
    this.chip = this.hud.querySelector('.bs-chip')!;
    this.actBtn = this.hud.querySelector('.bs-actbtn')!;
    (this.hud.querySelector('.bs-exit') as HTMLButtonElement).onclick = () => h.onExit();
    this.btns.push(bindButton(this.hud.querySelector('.bs-jump')!, { onPress: () => (this.jumpWant = true) }));
    this.btns.push(bindButton(this.actBtn, { onPress: () => this.act?.(), haptic: 'medium' }));
    this.joy = createJoystick(h.layer, { zoneWidth: 0.45, zoneTop: 0.22, mouse: true });
    this.look = createLook(h.layer);
    h.layer.addEventListener('pointerup', this.onTapCanvas);
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKeyUp);
    this.fire('start');
    for (const inst of this.insts) inst.vm?.emit('start');
    this.updateChip();
    // testar um veículo (sem ponto de início): já começa sentado ao volante
    if (doc.kind === 'vehicle' && this.vehicles.length && !doc.parts.some((p) => p.role === 'spawn') && !h.spawnAt) this.enter(this.vehicles[0]);
    this.setupMission();
  }

  /* --------------------------------- missão --------------------------------- */

  private get mission() {
    return this.doc.mission && this.doc.mission.objectives.length ? this.doc.mission : null;
  }

  private setupMission(): void {
    const m = this.mission;
    if (!m) return;
    if (m.lives) this.lives = this.livesStart = m.lives;
    const inst = this.insts[0];
    this.objs = m.objectives.map((o) => {
      const st: ObjState = { o, done: false };
      if (o.part != null && inst?.pose.has(o.part)) {
        const p = inst.c.parts.find((q) => q.id === o.part);
        if (p) st.box = this.boxOf(p, inst);
      }
      return st;
    });
    this.missionEl = document.createElement('div');
    this.missionEl.className = 'bs-mission';
    this.hud.appendChild(this.missionEl);
    this.hasGoal = true;
    this.renderMission();
  }

  /** quanto falta: total de coletáveis / inimigos se o objetivo não disse N */
  private objTarget(o: Objective): number {
    if (o.k === 'collect') return o.n ?? Math.max(1, this.collects.length);
    if (o.k === 'defeat') return o.n ?? Math.max(1, this.enemies.length);
    if (o.k === 'survive') return o.sec ?? 30;
    return 1;
  }
  private objText(o: Objective, have: number): string {
    const n = this.objTarget(o);
    switch (o.k) {
      case 'reach':
        return t('studio.mis.reach', 'Chegue ao ponto final');
      case 'drive':
        return t('studio.mis.drive', 'Pilote até a chegada');
      case 'collect':
        return t('studio.mis.collectN', 'Colete {a}/{b}', { a: Math.min(have, n), b: n });
      case 'defeat':
        return t('studio.mis.defeatN', 'Derrote {a}/{b} inimigos', { a: Math.min(have, n), b: n });
      case 'survive':
        return t('studio.mis.surviveN', 'Sobreviva {a}/{b} s', { a: Math.min(Math.floor(have), n), b: n });
    }
  }
  private objHave(o: Objective): number {
    return o.k === 'collect' ? this.collected : o.k === 'defeat' ? this.defeated : o.k === 'survive' ? this.time : 0;
  }
  private renderMission(): void {
    const el = this.missionEl;
    const m = this.mission;
    if (!el || !m) return;
    const seq = m.order === 'seq';
    const cur = this.objs.findIndex((x) => !x.done);
    const ICON: Record<string, string> = { reach: '⚑', drive: '🏁', collect: '◆', defeat: '✖', survive: '⏱' };
    const rows = this.objs
      .map((x, i) => (seq && i > cur && cur >= 0 ? '' : `<div class="${x.done ? 'ok' : ''}"><i>${x.done ? '✔' : ICON[x.o.k]}</i>${this.objText(x.o, this.objHave(x.o))}</div>`))
      .join('');
    const tl = m.time ? `<div class="tl"><i>⏱</i>${Math.max(0, Math.ceil(m.time - this.time))} s</div>` : '';
    const html = rows + tl;
    if (el.innerHTML !== html) {
      el.innerHTML = html;
      // avisos aparecem logo abaixo do cartão da missão (nunca por cima dele)
      const r = el.getBoundingClientRect();
      if (r.height) setNotifyTop(r.bottom + 6);
    }
  }
  /** confere objetivos; vence quando todos estão feitos */
  private checkMission(pos: THREE.Vector3): void {
    const m = this.mission;
    if (!m || this.won || this.lost) return;
    const seq = m.order === 'seq';
    let changed = false;
    for (let i = 0; i < this.objs.length; i++) {
      const x = this.objs[i];
      if (x.done) continue;
      const o = x.o;
      let ok = false;
      if (o.k === 'collect' || o.k === 'defeat' || o.k === 'survive') ok = this.objHave(o) >= this.objTarget(o);
      else if (o.k === 'reach' || o.k === 'drive') {
        if (o.k === 'drive' && !this.driving) ok = false;
        else if (x.box) ok = x.box.distanceToPoint(pos) < (o.k === 'drive' ? 2.2 : 0.7);
        else ok = this.goals.some((g) => g.box.distanceToPoint(pos) < (o.k === 'drive' ? 2.2 : 0.7));
      }
      if (ok) {
        x.done = true;
        changed = true;
        sfx.catch();
        tap('medium');
        const next = this.objs.find((y) => !y.done);
        if (next) notify(t('studio.mis.next', 'Feito! Agora: {o}', { o: this.objText(next.o, this.objHave(next.o)) }), { icon: 'check', kind: 'good', key: 'mission' });
      }
      if (seq) break;
    }
    if (m.time && this.time >= m.time && !this.objs.every((x) => x.done)) {
      if (this.objs.every((x) => x.done || x.o.k === 'survive')) this.objs.forEach((x) => (x.done = true));
      else return this.lose();
    }
    if (this.objs.every((x) => x.done)) this.win();
    else if (changed) this.renderMission();
  }

  /** tela de fim (vitória ou derrota) com Jogar de novo / Editar */
  private endScreen(won: boolean): void {
    this.endEl?.remove();
    const m = this.mission;
    const el = document.createElement('div');
    el.className = 'bs-end ' + (won ? 'win' : 'lose');
    el.setAttribute('data-touch-ignore', '');
    const title = won ? m?.win || t('studio.end.win', 'Você venceu!') : m?.lose || t('studio.end.lose', 'Não foi dessa vez!');
    const stats = [`⏱ ${this.timeStr()}`];
    if (this.score) stats.push(`★ ${this.score}`);
    if (this.collected) stats.push(`◆ ${this.collected}`);
    if (this.defeated) stats.push(`✖ ${this.defeated}`);
    el.innerHTML = `<div class="bs-endcard"><div class="bs-endic">${won ? '🏆' : '💥'}</div><h2></h2><p>${stats.join('   ')}</p>
      <div class="bs-endrow"><button class="bs-endbtn" data-e="again">${t('studio.end.again', 'Jogar de novo')}</button><button class="bs-endbtn alt" data-e="exit">${this.h.exitLabel}</button></div></div>`;
    el.querySelector('h2')!.textContent = title;
    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-e]');
      if (!b) return;
      if (b.dataset.e === 'again') this.restart();
      else this.h.onExit();
    });
    this.hud.appendChild(el);
    this.endEl = el;
  }

  /* --------------------------------- inimigos --------------------------------- */

  /* ------------------------------ kit de terror ------------------------------ */

  private rayHit = new Map<number, CANNON.RaycastResult>();
  /** 1ª coisa PARADA entre dois pontos (parede, porta): distância ou Infinity */
  private wallBetween(a: THREE.Vector3, b: THREE.Vector3): number {
    const C = this.C;
    const res = this.rayHit.get(0) ?? new C.RaycastResult();
    this.rayHit.set(0, res);
    res.reset();
    let best = Infinity;
    this.world.raycastAll(new C.Vec3(a.x, a.y, a.z), new C.Vec3(b.x, b.y, b.z), { skipBackfaces: true }, (r: CANNON.RaycastResult) => {
      if (!r.body || r.body === this.me || r.body.mass > 0 || this.enemies.some((e) => e.cl.body === r.body)) return;
      if (r.distance < best) best = r.distance;
    });
    return best;
  }
  /** passo de criatura: não atravessa parede; bateu, escorrega por um dos lados */
  private creatureStep(e: Enemy, cur: THREE.Vector3, want: THREE.Vector3, dt: number): THREE.Vector3 {
    const reach = Math.max(e.half.x, e.half.z) + 0.15;
    for (const d of [want, new THREE.Vector3(want.x, 0, 0), new THREE.Vector3(0, 0, want.z)]) {
      const l = d.length();
      if (l < 0.05) continue;
      if (this.wallBetween(cur, cur.clone().addScaledVector(d, reach / l)) === Infinity) return d.clone().multiplyScalar(want.length() / l);
    }
    void dt;
    return new THREE.Vector3();
  }
  /** está na tela e sem parede na frente? */
  private seen(p: THREE.Vector3): boolean {
    const cam = this.h.camera;
    const v = p.clone().project(cam);
    if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.15) return false;
    return this.wallBetween(cam.position, p) === Infinity;
  }
  private creaturesHome(): void {
    for (const e of this.enemies) if (e.part.trick) e.cl.body.position.set(e.home.x, e.home.y, e.home.z);
  }
  private stepHorror(dt: number, pos: THREE.Vector3): void {
    let near = Infinity;
    for (const e of this.enemies) if (e.part.trick && !e.dead && e.awake) near = Math.min(near, Math.hypot(e.cl.body.position.x - pos.x, e.cl.body.position.z - pos.z));
    this.horror!.update(dt, pos, this.h.camera, near);
    for (const c of this.creaks) {
      if (c.done) continue;
      const cl = c.inst.clusterOf.get(c.part.id)!;
      if (cl.open || cl.p0.distanceTo(pos) > 2.8) continue;
      c.done = true;
      this.doAction(c.inst, { k: 'door', part: c.part.id });
    }
    for (const s of this.scares)
      if (!s.done && s.box.containsPoint(pos)) {
        s.done = true;
        this.horror!.scare();
      }
    for (const f of this.flickers) {
      if ((f.t -= dt) > 0) continue;
      f.on = !f.on;
      // apagões curtos, acesa por mais tempo; nunca mais que ~3 trocas por segundo
      f.t = f.on ? 0.35 + Math.random() * 2.2 : 0.18 + Math.random() * 0.35;
      this.setLight(f.inst, f.pid, f.on, true);
    }
  }

  private stepEnemies(dt: number, pos: THREE.Vector3): void {
    this.hurtCd -= dt;
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.t += dt;
      const b = e.cl.body;
      const cur = new THREE.Vector3(b.position.x, b.position.y, b.position.z);
      const toMe = pos.clone().sub(cur);
      toMe.y = 0;
      let want: THREE.Vector3;
      const trick = e.part.trick;
      if (trick === 'hunt' || trick === 'watch') {
        const d = toMe.length();
        const head = cur.clone().setY(cur.y + e.half.y * 0.6);
        e.awake = !this.won && !this.lost && !this.driving && Math.abs(pos.y - cur.y) < 5 && d < (trick === 'watch' ? 30 : e.awake ? 24 : 15);
        want = new THREE.Vector3();
        if (e.awake && !(trick === 'watch' && this.seen(head))) want = this.creatureStep(e, cur, toMe.normalize().multiplyScalar(trick === 'watch' ? 4.6 : 3.7), dt);
      } else if (!this.driving && toMe.length() < 9 && Math.abs(pos.y - cur.y) < 4) want = toMe.normalize().multiplyScalar(2.3);
      else {
        // passeia em volta de casa
        const tgt = e.home.clone().add(new THREE.Vector3(Math.sin(e.t * 0.6) * 3, 0, Math.cos(e.t * 0.45) * 3));
        want = tgt.sub(cur);
        want.y = 0;
        if (want.length() > 0.1) want.normalize().multiplyScalar(1.4);
      }
      const np = cur.clone().addScaledVector(want, dt);
      if (!trick && np.distanceTo(e.home) > 14) np.copy(cur);
      b.velocity.set((np.x - cur.x) / dt, 0, (np.z - cur.z) / dt);
      b.position.set(np.x, e.home.y + (trick ? 0 : Math.abs(Math.sin(e.t * 6)) * 0.12), np.z);
      if (want.lengthSq() > 0.01) b.quaternion.setFromEuler(0, Math.atan2(want.x, want.z), 0);
      // encostou?
      if (this.driving) {
        const vp = this.driving.cl.body.position;
        if (Math.hypot(vp.x - np.x, vp.z - np.z) < e.half.x + 1.2 && Math.abs(vp.y - np.y) < 2) this.defeat(e);
        continue;
      }
      const box = new THREE.Box3(np.clone().sub(e.half), np.clone().add(e.half));
      if (box.distanceToPoint(pos) < 0.5) {
        if (!trick && pos.y > box.max.y - 0.1 && this.me.velocity.y < 0.5) {
          this.defeat(e);
          this.me.velocity.y = 6.5;
        } else if (this.hurtCd <= 0) {
          this.hurtCd = 1.2;
          if (trick && this.doc.scene?.mood) this.horror?.scare();
          this.die();
          notify(t('studio.play.ouch', 'Ops! De volta ao checkpoint'), { icon: 'warning', kind: 'warn', key: 'ouch' });
        }
      }
    }
  }
  private defeat(e: Enemy): void {
    e.dead = true;
    e.cl.obj.visible = false;
    this.world.removeBody(e.cl.body);
    this.defeated++;
    sfx.pop();
    tap('medium');
    this.renderMission();
  }

  /* ---------------------------------- água ---------------------------------- */

  private buoyancy(dt: number): void {
    const W = this.h.world;
    const C = this.C;
    const float = (b: CANNON.Body, size: number) => {
      if (b.mass <= 0 || b.sleepState === 2) return false;
      const wy = W.waterAt(b.position.x, b.position.z);
      if (!Number.isFinite(wy)) return false;
      const depth = wy + size * 0.25 - b.position.y;
      if (depth <= 0) return false;
      const k = Math.min(1.6, depth / Math.max(0.3, size * 0.5));
      b.applyForce(new C.Vec3(0, b.mass * 9.82 * (0.4 + k * 1.1), 0));
      b.velocity.scale(1 - Math.min(0.5, 1.6 * dt), b.velocity);
      b.angularVelocity.scale(1 - Math.min(0.5, 2 * dt), b.angularVelocity);
      return true;
    };
    for (const v of this.vehicles) {
      const inW = float(v.cl.body, 1.2 + v.size * 0.1);
      if (inW) {
        // boia de pé: endireita com força (barquinho não vira)
        const b = v.cl.body;
        const q = new THREE.Quaternion(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
        const ax = up.y < -0.9 ? new THREE.Vector3(1, 0, 0).applyQuaternion(q) : up.clone().cross(UP);
        const tq = ax.multiplyScalar(v.mass * 40);
        b.applyTorque(new C.Vec3(tq.x, tq.y, tq.z));
        b.angularVelocity.x *= 1 - Math.min(0.8, 6 * dt);
        b.angularVelocity.z *= 1 - Math.min(0.8, 6 * dt);
      }
      if (inW && this.driving === v) {
        // na água o carro vira barquinho: o joystick empurra e vira
        const b = v.cl.body;
        const q = new THREE.Quaternion(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
        const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q).multiplyScalar(this.joyY * v.mass * 5);
        b.applyForce(new C.Vec3(f.x, 0, f.z));
        b.angularVelocity.y += -this.joyX * 1.6 * dt;
      }
    }
    for (const cl of this.clusters) if (cl.kind === 'dynamic' && !this.vehicles.some((v) => v.cl === cl)) float(cl.body, 1);
    for (const sp of this.spawned) float(sp.body, 0.8);
    // o Bloop nada: sobe devagar até a superfície e pode pular para sair
    this.inWater = false;
    if (!this.driving) {
      const me = this.me;
      const wy = W.waterAt(me.position.x, me.position.z);
      if (Number.isFinite(wy) && me.position.y < wy + 0.1) {
        this.inWater = true;
        me.velocity.y += (wy - 0.15 - me.position.y) * 30 * dt + 9.82 * dt * 0.9;
        me.velocity.y *= 1 - Math.min(0.6, 3 * dt);
      }
    }
  }
  private joyX = 0;
  private joyY = 0;

  /** todo corpo do mundo usa o material "sólido" (o Bloop desliza sem grudar em nada) */
  private add(b: CANNON.Body): void {
    if (!b.material) b.material = this.solid;
    this.world.addBody(b);
  }

  /* ------------------------------ chão / mundo ------------------------------ */

  private groundBodies(): void {
    const C = this.C;
    const k = this.h.world.kind;
    const f = this.h.world.field;
    if (k === 'flat' && f) {
      // relevo: heightfield na grade + 4 lajes em volta (o relevo pode ficar abaixo de 0)
      const n = f.n;
      const H = f.half;
      const data: number[][] = [];
      for (let i = 0; i < n; i++) {
        const row: number[] = [];
        for (let j = 0; j < n; j++) row.push(f.h[(n - 1 - j) * n + i]);
        data.push(row);
      }
      const hb = new C.Body({ mass: 0 });
      hb.addShape(new C.Heightfield(data, { elementSize: f.cell }));
      hb.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
      hb.position.set(-H, 0, H);
      this.add(hb);
      const S = 2000;
      const slab = (cx: number, cz: number, hx: number, hz: number) => {
        const b = new C.Body({ mass: 0 });
        b.addShape(new C.Box(new C.Vec3(hx, 25, hz)));
        b.position.set(cx, -25, cz);
        this.add(b);
      };
      slab(0, -(H + S) / 2 - 0, S, (S - H) / 2);
      slab(0, (H + S) / 2, S, (S - H) / 2);
      slab(-(H + S) / 2, 0, (S - H) / 2, H);
      slab((H + S) / 2, 0, (S - H) / 2, H);
    } else if (k === 'flat') {
      const b = new C.Body({ mass: 0 });
      b.addShape(new C.Plane());
      b.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
      this.add(b);
    } else if (k === 'void') {
      const b = new C.Body({ mass: 0 });
      b.addShape(new C.Cylinder(7, 6, 0.8, 24));
      b.position.set(0, -0.4, 0);
      this.add(b);
    }
  }

  /** heightfields 3×3 + árvores em volta do foco (mundo infinito) */
  private streamGround(focus: THREE.Vector3, dt: number): void {
    if (this.h.world.kind !== 'infinite') return;
    const C = this.C;
    const fx = Math.floor(focus.x / CH);
    const fz = Math.floor(focus.z / CH);
    const key = fx + ',' + fz;
    if (key !== this.hfKey) {
      this.hfKey = key;
      const want = new Set<string>();
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          const cx = fx + dx;
          const cz = fz + dz;
          const k = cx + ',' + cz;
          want.add(k);
          if (this.hf.has(k)) continue;
          const es = CH / RES;
          const x0 = cx * CH;
          const z0 = cz * CH;
          const data: number[][] = [];
          for (let i = 0; i <= RES; i++) {
            const row: number[] = [];
            for (let j = 0; j <= RES; j++) row.push(this.h.world.heightAt(x0 + i * es, z0 + CH - j * es));
            data.push(row);
          }
          const b = new C.Body({ mass: 0 });
          b.addShape(new C.Heightfield(data, { elementSize: es }));
          b.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
          b.position.set(x0, 0, z0 + CH);
          this.add(b);
          this.hf.set(k, b);
        }
      for (const [k, b] of this.hf)
        if (!want.has(k)) {
          this.world.removeBody(b);
          this.hf.delete(k);
        }
    }
    this.treeT -= dt;
    if (this.treeT <= 0) {
      this.treeT = 0.5;
      const isl = this.h.world.islandsNear?.(focus.x, focus.z, 60) ?? [];
      const iw = new Set<string>();
      for (const s of isl) {
        const k = s.x.toFixed(1) + ',' + s.z.toFixed(1);
        iw.add(k);
        if (this.islandBodies.has(k)) continue;
        const b = new C.Body({ mass: 0 });
        b.addShape(new C.Cylinder(s.r, s.r * 0.92, 0.35, 16));
        b.position.set(s.x, s.y - 0.175, s.z);
        this.add(b);
        this.islandBodies.set(k, b);
      }
      for (const [k, b] of this.islandBodies)
        if (!iw.has(k)) {
          this.world.removeBody(b);
          this.islandBodies.delete(k);
        }
      const near = this.h.world.treesNear(focus.x, focus.z, 40);
      const want = new Set<string>();
      for (const tr of near) {
        const k = tr.x.toFixed(1) + ',' + tr.z.toFixed(1);
        want.add(k);
        if (this.trees.has(k)) continue;
        const b = new C.Body({ mass: 0 });
        b.addShape(new C.Cylinder(tr.r, tr.r * 1.2, tr.h, 8));
        b.position.set(tr.x, tr.y + tr.h / 2, tr.z);
        this.add(b);
        this.trees.set(k, b);
      }
      for (const [k, b] of this.trees)
        if (!want.has(k)) {
          this.world.removeBody(b);
          this.trees.delete(k);
        }
    }
  }

  /* --------------------------------- montagem --------------------------------- */

  private addInstance(c: Creation, m: THREE.Matrix4, depth: number): Inst {
    const inst: Inst = { c, m, pose: new Map(), clusterOf: new Map(), meshes: new Map(), joints: [], rules: c.logic, lit: new Map(), inside: new Set(), timers: [], sbodies: new Map(), touchIn: new Set(), gone: new Set() };
    this.insts.push(inst);
    const pm = new THREE.Matrix4();
    for (const p of c.parts) {
      const wm = new THREE.Matrix4().multiplyMatrices(m, partMatrix(p, pm));
      const pose: Pose = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3() };
      wm.decompose(pose.p, pose.q, pose.s);
      inst.pose.set(p.id, pose);
    }
    // importadas: cada uma vira uma instância própria (com lógica/juntas próprias)
    for (const p of c.parts) {
      if (p.t !== 'ref' || depth >= LIMITS.refDepth) continue;
      const rc = resolveRef(this.doc, p.ref, this.h.resolve);
      if (!rc) continue;
      const wm = new THREE.Matrix4().multiplyMatrices(m, partMatrix(p, pm));
      if (this.isPlainStatic(rc)) {
        // instanciamento: geometria do molde uma vez, N matrizes
        let tp = this.instTemplates.get(rc.id);
        if (!tp) this.instTemplates.set(rc.id, (tp = { m: [], c: rc }));
        tp.m.push(wm);
        const sub: Inst = { c: rc, m: wm, pose: new Map(), clusterOf: new Map(), meshes: new Map(), joints: [], rules: [], lit: new Map(), inside: new Set(), timers: [], sbodies: new Map(), touchIn: new Set(), gone: new Set() };
        for (const q of rc.parts) {
          const qm = new THREE.Matrix4().multiplyMatrices(wm, partMatrix(q, pm));
          const pose: Pose = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3() };
          qm.decompose(pose.p, pose.q, pose.s);
          sub.pose.set(q.id, pose);
          if (q.t !== 'ref' && q.phys !== 'none' && !q.hide && q.role !== 'zone') this.staticBody(q, pose, sub);
        }
      } else this.addInstance(rc, wm, depth + 1);
    }
    if (isVehicle(c)) {
      this.buildVehicle(inst);
      return inst;
    }
    // quem se mexe?
    const moving = new Map<number, 'dynamic' | 'kinematic'>();
    const grp = (p: Part) => (p.g ? c.parts.filter((q) => q.g === p.g) : [p]);
    for (const p of c.parts) if (p.phys === 'dynamic') for (const q of grp(p)) moving.set(q.id, 'dynamic');
    for (const j of c.joints) {
      const a = c.parts.find((p) => p.id === j.a);
      if (a) for (const q of grp(a)) moving.set(q.id, j.k === 'slider' ? 'kinematic' : 'dynamic');
    }
    for (const r of c.logic)
      for (const a of r.do)
        if ((a.k === 'door' || a.k === 'move') && a.part != null) {
          const tp = c.parts.find((p) => p.id === a.part);
          if (tp) for (const q of grp(tp)) moving.set(q.id, 'kinematic');
        }
    // blocos: o que eles mexem vira cinemático (mover/girar/porta) ou dinâmico (força); cor/destruir = malha própria
    const scriptSpecial = new Set<number>();
    for (const sc of c.scripts ?? [])
      walkBlocks(sc.body, (b) => {
        const pid = 'part' in b ? (b.part ?? sc.on.part) : undefined;
        if (pid == null) return;
        const tp = c.parts.find((p) => p.id === pid);
        if (!tp) return;
        if (b.k === 'move' || b.k === 'rotate' || b.k === 'door') for (const q of grp(tp)) moving.set(q.id, 'kinematic');
        else if (b.k === 'force') {
          for (const q of grp(tp)) if (!moving.has(q.id)) moving.set(q.id, 'dynamic');
        } else if (b.k === 'color' || b.k === 'destroy' || b.k === 'light') scriptSpecial.add(pid);
      });
    // inimigos: cada um é um corpo cinemático que anda sozinho
    for (const p of c.parts) if (p.role === 'enemy' && !p.hide) for (const q of grp(p)) moving.set(q.id, 'kinematic');
    // portas que rangem: abrem sozinhas, então também se mexem
    for (const p of c.parts) if (p.trick === 'creak' && !p.hide) for (const q of grp(p)) moving.set(q.id, 'kinematic');
    // aglomerados
    const byKey = new Map<string, Part[]>();
    for (const p of c.parts) {
      if (p.t === 'ref' || !moving.has(p.id) || p.hide || p.role === 'zone') continue;
      const k = p.g ? 'g' + p.g : 'p' + p.id;
      if (!byKey.has(k)) byKey.set(k, []);
      byKey.get(k)!.push(p);
    }
    for (const [k, parts] of byKey) {
      const kind = parts.some((p) => moving.get(p.id) === 'kinematic') ? 'kinematic' : 'dynamic';
      const cl = this.makeCluster(inst, k, parts, kind, null);
      for (const p of parts) inst.clusterOf.set(p.id, cl);
      const en = parts.find((p) => p.role === 'enemy');
      if (en) {
        const bb = new THREE.Box3();
        for (const p of parts) bb.union(this.boxOf(p, inst));
        this.enemies.push({ inst, part: en, cl, home: cl.p0.clone(), dead: false, t: Math.random() * 6, half: bb.getSize(new THREE.Vector3()).multiplyScalar(0.5) });
      }
    }
    // parados
    for (const p of c.parts) {
      if (p.t === 'ref' || inst.clusterOf.has(p.id)) continue;
      const pose = inst.pose.get(p.id)!;
      if (p.role === 'zone') {
        if (p.trick === 'scare') this.scares.push({ box: this.boxOf(p, inst), done: false });
        this.zones.push({ part: p, box: this.boxOf(p, inst), inst });
        continue;
      }
      if (p.hide) continue;
      const special = p.role === 'light' || p.role === 'button' || p.role === 'collect' || scriptSpecial.has(p.id) || c.logic.some((r) => r.do.some((a) => a.k === 'light' && a.part === p.id));
      if (special) {
        const o = buildPart(p, c, this.h.resolve, { detail: this.h.detail, edit: false });
        o.position.copy(pose.p);
        o.quaternion.copy(pose.q);
        o.scale.copy(pose.s);
        this.root.add(o);
        inst.meshes.set(p.id, o);
        if (p.role === 'light') this.setLight(inst, p.id, true);
        if (p.role === 'light' && p.trick === 'flicker') this.flickers.push({ inst, pid: p.id, t: 1 + Math.random() * 2, on: true });
      } else {
        const o = buildPart(p, c, this.h.resolve, { detail: this.h.detail, edit: false });
        o.position.copy(pose.p);
        o.quaternion.copy(pose.q);
        o.scale.copy(pose.s);
        o.updateMatrixWorld(true);
        this.batch.addObject(o, new THREE.Matrix4());
        disposeTree(o);
      }
      if (p.phys !== 'none' && p.role !== 'collect') this.staticBody(p, pose, inst);
      const tr: Trig = { part: p, box: this.boxOf(p, inst), inst };
      if (p.role === 'checkpoint') this.checkpoints.push(tr);
      if (p.role === 'goal') this.goals.push(tr);
      if (p.role === 'hazard') this.hazards.push(tr);
      if (p.role === 'button') this.buttons.push(tr);
      if (p.role === 'collect') this.collects.push(tr);
    }
    if (this.goals.length) this.hasGoal = true;
    for (const p of c.parts) if (p.trick === 'creak' && inst.clusterOf.has(p.id)) this.creaks.push({ inst, part: p, done: false });
    // juntas
    for (const j of c.joints) this.addJoint(inst, j);
    for (const r of c.logic) if (r.on.k === 'timer') inst.timers.push({ rule: r, next: r.on.sec ?? 3 });
    if (c.scripts?.length) {
      inst.vm = new ScriptVM(c.scripts, this.vmHost(inst), (c.seed ?? 7) + this.insts.length);
      for (const pid of inst.vm.watchedParts('touch')) {
        const q = c.parts.find((x) => x.id === pid);
        if (q) this.touches.push({ part: q, box: this.boxOf(q, inst), inst });
      }
    }
    return inst;
  }

  private isPlainStatic(c: Creation): boolean {
    return !c.joints.length && !c.logic.length && !isVehicle(c) && c.parts.every((p) => p.t !== 'ref' && p.phys !== 'dynamic' && !p.role && !p.hide);
  }

  private boxOf(p: Part, inst: Inst): THREE.Box3 {
    const pose = inst.pose.get(p.id)!;
    const geo = p.t === 'stroke' || p.t === 'ref' ? null : primGeometry(p.t, 0);
    const b = geo?.boundingBox?.clone() ?? new THREE.Box3(new THREE.Vector3(-0.5, -0.5, -0.5), new THREE.Vector3(0.5, 0.5, 0.5));
    return b.applyMatrix4(new THREE.Matrix4().compose(pose.p, pose.q, pose.s));
  }

  /** formas de colisão de uma peça, relativas ao corpo (pos/rot do corpo = bp/bq) */
  private addShapes(body: CANNON.Body, p: Part, pose: Pose, bp: THREE.Vector3, bq: THREE.Quaternion): void {
    const C = this.C;
    const iq = bq.clone().invert();
    const rp = pose.p.clone().sub(bp).applyQuaternion(iq);
    const rq = iq.clone().multiply(pose.q);
    const s = pose.s;
    const add = (shape: CANNON.Shape, lp = new THREE.Vector3(), lq = new THREE.Quaternion()) => {
      const off = lp.clone().multiply(s).applyQuaternion(rq).add(rp);
      const q = rq.clone().multiply(lq);
      body.addShape(shape, new C.Vec3(off.x, off.y, off.z), new C.Quaternion(q.x, q.y, q.z, q.w));
    };
    const ax = Math.abs(s.x);
    const ay = Math.abs(s.y);
    const az = Math.abs(s.z);
    const box = (hx: number, hy: number, hz: number) => new C.Box(new C.Vec3(Math.max(0.01, hx), Math.max(0.01, hy), Math.max(0.01, hz)));
    switch (p.t) {
      case 'box':
        add(box(ax / 2, ay / 2, az / 2));
        break;
      case 'sphere':
        add(new C.Sphere(Math.max(0.02, (ax + ay + az) / 6)));
        break;
      case 'cylinder':
      case 'capsule':
        add(new C.Cylinder(Math.max(ax, az) / 2, Math.max(ax, az) / 2, ay, 10));
        break;
      case 'cone':
        add(new C.Cylinder(Math.max(ax, az) * 0.05, Math.max(ax, az) / 2, ay, 10));
        break;
      case 'wedge':
      case 'ramp': {
        const hx = ax / 2,
          hy = ay / 2,
          hz = az / 2;
        const v = [
          [-hx, -hy, -hz],
          [hx, -hy, -hz],
          [hx, -hy, hz],
          [-hx, -hy, hz],
          [-hx, hy, hz],
          [hx, hy, hz],
        ].map(([x, y, z]) => new C.Vec3(x, y, z));
        const faces = [
          [0, 1, 2, 3],
          [3, 2, 5, 4],
          [0, 4, 5, 1],
          [0, 3, 4],
          [1, 5, 2],
        ];
        // escala já aplicada nos vértices: posição sem escala extra
        const q = rq.clone();
        body.addShape(new C.ConvexPolyhedron({ vertices: v, faces }), new C.Vec3(rp.x, rp.y, rp.z), new C.Quaternion(q.x, q.y, q.z, q.w));
        break;
      }
      case 'torus':
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          add(box(0.125 * (ax + ay) / 2, (0.375 * Math.PI * 2 * ((ax + ay) / 2)) / 20 + 0.02, 0.125 * az), new THREE.Vector3(Math.cos(a) * 0.375, Math.sin(a) * 0.375, 0), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a));
        }
        break;
      case 'pipe':
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          add(box(0.07 * (ax + az) / 2, ay / 2, (0.43 * Math.PI * 2 * ((ax + az) / 2)) / 20 + 0.02), new THREE.Vector3(Math.cos(a) * 0.43, 0, Math.sin(a) * 0.43), new THREE.Quaternion().setFromAxisAngle(UP, -a));
        }
        break;
      case 'arch':
        add(box(0.1 * ax, 0.25 * ay, az / 2), new THREE.Vector3(-0.4, -0.25, 0));
        add(box(0.1 * ax, 0.25 * ay, az / 2), new THREE.Vector3(0.4, -0.25, 0));
        add(box(0.5 * ax, 0.1 * ay, az / 2), new THREE.Vector3(0, 0.4, 0));
        add(box(0.12 * ax, 0.12 * ay, az / 2), new THREE.Vector3(-0.36, 0.17, 0));
        add(box(0.12 * ax, 0.12 * ay, az / 2), new THREE.Vector3(0.36, 0.17, 0));
        break;
      case 'stroke': {
        const pts = p.pts;
        const n = Math.floor(pts.length / 3);
        const step = Math.max(1, Math.ceil(n / 24));
        const k = (ax + ay + az) / 3;
        for (let i = 0; i + step < n; i += step) {
          const a = new THREE.Vector3(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]);
          const j = Math.min(n - 1, i + step);
          const b = new THREE.Vector3(pts[j * 3], pts[j * 3 + 1], pts[j * 3 + 2]);
          const len = a.distanceTo(b);
          if (len < 1e-3) continue;
          const mid = a.clone().add(b).multiplyScalar(0.5);
          const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), b.clone().sub(a).normalize());
          const off = mid.clone().multiplyScalar(k).applyQuaternion(rq).add(rp);
          const qq = rq.clone().multiply(q);
          body.addShape(box(p.w * k, p.w * k, (len * k) / 2 + p.w * k * 0.5), new C.Vec3(off.x, off.y, off.z), new C.Quaternion(qq.x, qq.y, qq.z, qq.w));
        }
        break;
      }
    }
  }

  private staticBody(p: Part, pose: Pose, inst?: Inst): CANNON.Body {
    const b = new this.C.Body({ mass: 0 });
    b.position.set(pose.p.x, pose.p.y, pose.p.z);
    this.addShapes(b, p, pose, pose.p, new THREE.Quaternion());
    (b as BodyU).userData = { pid: p.id };
    inst?.sbodies.set(p.id, b);
    this.add(b);
    this.bodies.push(b);
    return b;
  }

  private makeCluster(inst: Inst, key: string, parts: Part[], kind: 'dynamic' | 'kinematic', frameQ: THREE.Quaternion | null, center?: THREE.Vector3): Cluster {
    const C = this.C;
    const ctr = center?.clone() ?? new THREE.Vector3();
    if (!center) {
      for (const p of parts) ctr.add(inst.pose.get(p.id)!.p);
      ctr.multiplyScalar(1 / parts.length);
    }
    const q = frameQ ?? new THREE.Quaternion();
    let vol = 0;
    for (const p of parts) {
      const s = inst.pose.get(p.id)!.s;
      vol += Math.abs(s.x * s.y * s.z) * (p.t === 'sphere' ? 0.52 : p.t === 'box' ? 1 : 0.6);
    }
    const mass = kind === 'kinematic' ? 0 : Math.max(0.5, Math.min(800, vol * 90));
    const body = new C.Body({ mass, type: kind === 'kinematic' ? C.Body.KINEMATIC : C.Body.DYNAMIC });
    body.position.set(ctr.x, ctr.y, ctr.z);
    body.quaternion.set(q.x, q.y, q.z, q.w);
    body.sleepSpeedLimit = 0.15;
    body.sleepTimeLimit = 0.8;
    body.angularDamping = 0.12;
    body.linearDamping = 0.04;
    const obj = new THREE.Group();
    obj.position.copy(ctr);
    obj.quaternion.copy(q);
    const iq = q.clone().invert();
    for (const p of parts) {
      const pose = inst.pose.get(p.id)!;
      if (p.phys !== 'none') this.addShapes(body, p, pose, ctr, q);
      const o = buildPart(p, inst.c, this.h.resolve, { detail: this.h.detail, edit: false });
      o.position.copy(pose.p).sub(ctr).applyQuaternion(iq);
      o.quaternion.copy(iq).multiply(pose.q);
      o.scale.copy(pose.s);
      obj.add(o);
      inst.meshes.set(p.id, o);
    }
    if (!body.shapes.length) body.addShape(new C.Sphere(0.05));
    (body as BodyU).userData = { cluster: key };
    this.add(body);
    this.root.add(obj);
    const cl: Cluster = { key, parts, kind, body, obj, p0: ctr.clone(), q0: q.clone() };
    this.clusters.push(cl);
    return cl;
  }

  private flushStatic(): void {
    for (const m of this.batch.build()) this.root.add(m);
    // modelos repetidos → InstancedMesh por material
    for (const tp of this.instTemplates.values()) {
      const b = new Batcher();
      for (const p of tp.c.parts) {
        if (p.hide || p.role === 'zone') continue;
        const o = buildPart(p, tp.c, this.h.resolve, { detail: this.h.detail, edit: false });
        o.updateMatrixWorld(true);
        b.addObject(o, new THREE.Matrix4());
        disposeTree(o);
      }
      for (const mesh of b.build()) {
        const im = new THREE.InstancedMesh(mesh.geometry, mesh.material, tp.m.length);
        tp.m.forEach((m, i) => im.setMatrixAt(i, m));
        im.userData.ownGeo = true;
        im.castShadow = im.receiveShadow = !mesh.userData.hull;
        im.computeBoundingSphere();
        this.root.add(im);
      }
    }
  }

  /* --------------------------------- veículos --------------------------------- */

  private buildVehicle(inst: Inst): void {
    const C = this.C;
    const c = inst.c;
    const seat = c.parts.find((p) => p.role === 'seat')!;
    const sp = inst.pose.get(seat.id)!;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(sp.q);
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1);
    fwd.normalize();
    const yaw = Math.atan2(-fwd.x, -fwd.z);
    const q = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
    const wheels = c.parts.filter((p) => p.role === 'wheel');
    const thr = c.parts.filter((p) => p.role === 'thruster');
    // peças "coladas" numa roda giram com ela (calotas)
    const attach = new Map<number, number>();
    for (const p of c.parts) {
      if (p.role === 'wheel' || p.phys !== 'none') continue;
      const pp = inst.pose.get(p.id)!.p;
      for (const w of wheels) {
        const wp = inst.pose.get(w.id)!;
        const r = Math.max(Math.abs(wp.s.x), Math.abs(wp.s.z)) / 2;
        if (pp.distanceTo(wp.p) < r * 0.7) attach.set(p.id, w.id);
      }
    }
    const chassis = c.parts.filter((p) => p.role !== 'wheel' && !attach.has(p.id) && p.t !== 'ref' && !p.hide && p.role !== 'zone');
    const ctr = new THREE.Vector3();
    for (const p of chassis) ctr.add(inst.pose.get(p.id)!.p);
    ctr.multiplyScalar(1 / Math.max(1, chassis.length));
    if (wheels.length) {
      let wy = 0;
      let wr = 0;
      for (const w of wheels) {
        const wp = inst.pose.get(w.id)!;
        wy += wp.p.y;
        wr += Math.max(Math.abs(wp.s.x), Math.abs(wp.s.z)) / 2;
      }
      // centro de massa quase no chão (truque de jogo arcade): acelerar/frear não empina nem capota
      ctr.y = Math.min(ctr.y, (wy - wr * 0.75) / wheels.length);
    }
    const cl = this.makeCluster(inst, 'veh', chassis, 'dynamic', q, ctr);
    for (const p of chassis) inst.clusterOf.set(p.id, cl);
    const body = cl.body;
    const box = new THREE.Box3();
    for (const p of c.parts) box.expandByPoint(inst.pose.get(p.id)!.p);
    const size = box.getSize(new THREE.Vector3()).length();
    const mass = Math.max(120, Math.min(900, chassis.length * 25 + size * 30));
    body.mass = mass;
    body.updateMassProperties();
    body.angularDamping = 0.45;
    body.allowSleep = false;
    const iq = q.clone().invert();
    const v: Vehicle = { inst, cl, rv: null, wheels: [], seatLocal: sp.p.clone().sub(ctr).applyQuaternion(iq), thrusters: [], mass, size };
    if (wheels.length) {
      const rv = new C.RaycastVehicle({ chassisBody: body, indexRightAxis: 0, indexUpAxis: 1, indexForwardAxis: 2 });
      let zc = 0;
      for (const w of wheels) zc += inst.pose.get(w.id)!.p.clone().sub(ctr).applyQuaternion(iq).z;
      zc /= wheels.length;
      for (const w of wheels) {
        const wp = inst.pose.get(w.id)!;
        const local = wp.p.clone().sub(ctr).applyQuaternion(iq);
        const r = Math.max(0.12, Math.max(Math.abs(wp.s.x), Math.abs(wp.s.z)) / 2);
        const rest = 0.3;
        const idx = rv.addWheel({
          radius: r,
          directionLocal: new C.Vec3(0, -1, 0),
          suspensionStiffness: STIFF,
          suspensionRestLength: rest,
          frictionSlip: 2.6,
          dampingRelaxation: 2.6,
          dampingCompression: 4.4,
          maxSuspensionForce: 1e6,
          rollInfluence: 0.02,
          axleLocal: new C.Vec3(-1, 0, 0),
          // compensa o quanto a mola afunda com o peso (g/rigidez): parado, a roda fica onde foi desenhada
          chassisConnectionPointLocal: new C.Vec3(local.x, local.y + rest - 9.82 / STIFF, local.z),
          maxSuspensionTravel: 0.35,
          customSlidingRotationalSpeed: -30,
          useCustomSlidingRotationalSpeed: true,
        });
        const obj = new THREE.Group();
        const qRel = iq.clone().multiply(wp.q);
        const m = buildPart(w, c, this.h.resolve, { detail: this.h.detail, edit: false });
        m.position.set(0, 0, 0);
        m.quaternion.copy(qRel);
        obj.add(m);
        for (const [pid, wid] of attach)
          if (wid === w.id) {
            const ap = c.parts.find((x) => x.id === pid)!;
            const pose = inst.pose.get(pid)!;
            const am = buildPart(ap, c, this.h.resolve, { detail: this.h.detail, edit: false });
            am.position.copy(pose.p.clone().sub(wp.p).applyQuaternion(iq));
            am.quaternion.copy(iq.clone().multiply(pose.q));
            obj.add(am);
          }
        this.root.add(obj);
        v.wheels.push({ idx, obj, qRel, front: local.z < zc - 0.05 });
      }
      if (!v.wheels.some((w) => w.front)) v.wheels.forEach((w) => (w.front = true));
      rv.addToWorld(this.world);
      v.rv = rv;
    }
    for (const tp of thr) {
      const pose = inst.pose.get(tp.id)!;
      // empurra para o lado oposto ao "topo" da peça (como um jato)
      v.thrusters.push(new THREE.Vector3(0, -1, 0).applyQuaternion(iq.clone().multiply(pose.q)).normalize());
    }
    if (!wheels.length) body.angularDamping = 0.85;
    this.vehicles.push(v);
  }

  private enter(v: Vehicle): void {
    this.driving = v;
    this.world.removeBody(this.me);
    v.cl.obj.add(this.avatar.root);
    this.avatar.root.position.copy(v.seatLocal).add(new THREE.Vector3(0, 0.45, 0));
    this.avatar.root.rotation.set(0, 0, 0);
    v.cl.body.wakeUp();
    sfx.pop();
    notify(t('studio.play.driveTip', 'Joystick: acelerar e virar · Sair no botão'), { icon: 'car', key: 'drive' });
  }
  private leave(): void {
    const v = this.driving;
    if (!v) return;
    this.driving = null;
    this.root.add(this.avatar.root);
    const b = v.cl.body;
    const side = new THREE.Vector3(1.6 + v.size * 0.15, 0.6, 0).applyQuaternion(new THREE.Quaternion(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w));
    this.me.position.set(b.position.x + side.x, b.position.y + side.y + 0.5, b.position.z + side.z);
    this.me.velocity.set(0, 0, 0);
    this.add(this.me);
    for (const w of v.wheels) {
      v.rv?.applyEngineForce(0, w.idx);
      v.rv?.setBrake(v.mass * 2, w.idx);
    }
  }

  private drive(v: Vehicle, dt: number, jx: number, jy: number): void {
    const b = v.cl.body;
    const q = new THREE.Quaternion(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    const vel = new THREE.Vector3(b.velocity.x, b.velocity.y, b.velocity.z);
    const speed = vel.dot(fwd);
    if (v.rv) {
      const F = v.mass * 6;
      for (const w of v.wheels) {
        let force = 0;
        let brake = 0;
        const vmax = 17; // ~60 km/h: divertido e controlável no celular
        if (jy > 0.05) force = speed < -0.5 || speed > vmax ? 0 : jy * F;
        else if (jy < -0.05) force = speed > 0.8 || speed < -7 ? 0 : jy * F * 0.6;
        if ((jy < -0.05 && speed > 0.8) || (jy > 0.05 && speed < -0.5)) brake = v.mass * 0.5;
        else if (Math.abs(jy) < 0.05) brake = v.mass * 0.03;
        // frente do veículo = −Z local (com eixo das rodas −X, força positiva empurra para −Z)
        v.rv.applyEngineForce(force, w.idx);
        v.rv.setBrake(brake, w.idx);
        const steerMax = 0.5 / (1 + Math.abs(speed) * 0.04);
        v.rv.setSteeringValue(w.front ? -jx * steerMax : 0, w.idx);
      }
      // ajuda a não capotar: torque de endireitar suave
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
      if (up.y < 0.97) {
        const tq = up.clone().cross(UP).multiplyScalar(v.mass * (up.y < 0.5 ? 14 : 5));
        b.applyTorque(new this.C.Vec3(tq.x, tq.y, tq.z));
      }
    }
    if (v.thrusters.length) {
      const g = 9.82 * v.mass;
      const pow = v.rv ? Math.max(0, jy) * 0.6 : 0.82 + jy * 0.9;
      for (const d of v.thrusters) {
        const f = d.clone().applyQuaternion(q).multiplyScalar((g * pow) / v.thrusters.length);
        b.applyForce(new this.C.Vec3(f.x, f.y, f.z));
      }
      if (!v.rv) {
        b.applyTorque(new this.C.Vec3(0, -jx * v.mass * 3, 0));
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
        const tq = up.clone().cross(UP).multiplyScalar(v.mass * 10);
        b.applyTorque(new this.C.Vec3(tq.x, tq.y, tq.z));
      }
    }
    void dt;
  }

  /* --------------------------------- juntas --------------------------------- */

  private bodyOfPart(inst: Inst, pid: number): CANNON.Body | null {
    const cl = inst.clusterOf.get(pid);
    if (cl) return cl.body;
    return this.bodies.find((b) => (b as BodyU).userData?.pid === pid) ?? null;
  }

  private addJoint(inst: Inst, j: Joint): void {
    const C = this.C;
    const a = inst.clusterOf.get(j.a);
    if (!a) return;
    const b = j.b ? this.bodyOfPart(inst, j.b) ?? this.anchor : this.anchor;
    const pw = new THREE.Vector3(...j.at).applyMatrix4(inst.m);
    const axW = new THREE.Vector3(...(j.axis ?? [0, 1, 0])).transformDirection(inst.m).normalize();
    const rt: JointRT = { j, con: null, hinge: null, a: a.body, b, axisW: axW, qa0: q3(a.body.quaternion), qb0: q3(b.quaternion), motorOn: j.motor ? j.motor.on !== false : false };
    if (j.k === 'slider') {
      rt.slider = { cl: a, s: 0, dir: Math.sign(j.motor?.speed ?? 1) || 1 };
    } else if (j.k === 'hinge') {
      const pA = a.body.pointToLocalFrame(new C.Vec3(pw.x, pw.y, pw.z));
      const pB = b.pointToLocalFrame(new C.Vec3(pw.x, pw.y, pw.z));
      const aA = a.body.vectorToLocalFrame(new C.Vec3(axW.x, axW.y, axW.z));
      const aB = b.vectorToLocalFrame(new C.Vec3(axW.x, axW.y, axW.z));
      const h = new C.HingeConstraint(a.body, b, { pivotA: pA, pivotB: pB, axisA: aA, axisB: aB, maxForce: 1e6 });
      this.world.addConstraint(h);
      rt.con = h;
      rt.hinge = h;
      if (j.motor) {
        h.setMotorSpeed(j.motor.speed);
        h.setMotorMaxForce(j.motor.force ?? 500);
        if (rt.motorOn) h.enableMotor();
      }
      a.body.allowSleep = !j.motor;
    } else {
      const l = new C.LockConstraint(a.body, b, { maxForce: 1e6 });
      this.world.addConstraint(l);
      rt.con = l;
    }
    inst.joints.push(rt);
  }

  private stepJoints(dt: number): void {
    for (const inst of this.insts)
      for (const rt of inst.joints) {
        const j = rt.j;
        if (rt.slider) {
          const sl = rt.slider;
          const lim = j.lim ?? [0, 2];
          const sp = Math.abs(j.motor?.speed ?? 0);
          if (!rt.motorOn || !sp) {
            sl.cl.body.velocity.set(0, 0, 0);
            continue;
          }
          sl.s += sl.dir * sp * dt;
          if (sl.s > lim[1]) (sl.s = lim[1]), (sl.dir = -1);
          if (sl.s < lim[0]) (sl.s = lim[0]), (sl.dir = 1);
          const p = sl.cl.p0.clone().addScaledVector(rt.axisW, sl.s);
          const b = sl.cl.body;
          b.velocity.set((p.x - b.position.x) / dt, (p.y - b.position.y) / dt, (p.z - b.position.z) / dt);
          continue;
        }
        if (rt.hinge && j.lim) {
          // limites da dobradiça (o cannon não tem): corta a velocidade além do limite e puxa de volta
          const qa = q3(rt.a.quaternion).multiply(rt.qa0.clone().invert());
          const qb = q3(rt.b.quaternion).multiply(rt.qb0.clone().invert());
          const rel = qb.clone().invert().multiply(qa);
          const ang = 2 * Math.atan2(rel.x * rt.axisW.x + rel.y * rt.axisW.y + rel.z * rt.axisW.z, rel.w) / D2R;
          const ax = rt.axisW.clone().applyQuaternion(qb);
          const wa = rt.a.angularVelocity;
          const wb = rt.b.angularVelocity;
          const w = (wa.x - wb.x) * ax.x + (wa.y - wb.y) * ax.y + (wa.z - wb.z) * ax.z;
          let fix = 0;
          if (ang > j.lim[1] && w > -0.5) fix = -w - (ang - j.lim[1]) * D2R * 8;
          else if (ang < j.lim[0] && w < 0.5) fix = -w + (j.lim[0] - ang) * D2R * 8;
          if (fix) {
            wa.x += ax.x * fix;
            wa.y += ax.y * fix;
            wa.z += ax.z * fix;
          }
        }
      }
  }

  /* --------------------------------- lógica --------------------------------- */

  private fire(kind: 'start'): void {
    for (const inst of this.insts) for (const r of inst.rules) if (r.on.k === kind) this.run(inst, r);
  }

  private run(inst: Inst, r: LogicRule): void {
    for (const a of r.do) this.doAction(inst, a);
  }

  private doAction(inst: Inst, a: Action): void {
    switch (a.k) {
      case 'door':
      case 'move': {
        const cl = a.part != null ? inst.clusterOf.get(a.part) : null;
        if (!cl) return;
        cl.open = !cl.open;
        const p = new THREE.Vector3(cl.body.position.x, cl.body.position.y, cl.body.position.z);
        const q = q3(cl.body.quaternion);
        let tp = cl.p0.clone();
        let tq = cl.q0.clone();
        if (cl.open) {
          if (a.k === 'move') tp = cl.p0.clone().add(new THREE.Vector3(...(a.d ?? [0, 2, 0])).transformDirection(inst.m).multiplyScalar(new THREE.Vector3(...(a.d ?? [0, 2, 0])).length()));
          else {
            // gira 90° em volta da borda esquerda da peça
            const part = inst.c.parts.find((x) => x.id === a.part)!;
            const pose = inst.pose.get(part.id)!;
            const edge = new THREE.Vector3(-0.5, 0, 0).multiply(pose.s).applyQuaternion(pose.q).add(pose.p);
            const rot = new THREE.Quaternion().setFromAxisAngle(UP, -Math.PI / 2);
            tp = cl.p0.clone().sub(edge).applyQuaternion(rot).add(edge);
            tq = rot.multiply(cl.q0.clone());
          }
        }
        const creaky = inst.c.parts.some((x) => x.id === a.part && x.trick === 'creak');
        cl.anim = { t: 0, dur: creaky ? 2.2 : a.k === 'door' ? 0.6 : 0.9, fp: p, fq: q, tp, tq };
        cl.body.wakeUp();
        if (creaky) horrorSound('creak');
        else sfx.swish();
        return;
      }
      case 'light':
        if (a.part != null) this.setLight(inst, a.part, !inst.lit.get(a.part));
        return;
      case 'teleport': {
        const pose = a.part != null ? inst.pose.get(a.part) : null;
        if (!pose) return;
        if (this.driving) this.leave();
        this.me.position.set(pose.p.x, pose.p.y + Math.abs(pose.s.y) / 2 + 0.6, pose.p.z);
        this.me.velocity.set(0, 0, 0);
        sfx.poof();
        return;
      }
      case 'spawn':
        if (a.part != null) this.spawnCopy(inst, a.part);
        return;
      case 'sound':
        SND[a.snd ?? 'ding']();
        return;
      case 'score':
        this.score += a.n ?? 1;
        this.updateChip();
        notify(`${(a.n ?? 1) >= 0 ? '+' : ''}${a.n ?? 1}`, { icon: 'star', kind: 'good', key: 'score' + this.score });
        return;
      case 'motor': {
        const rt = inst.joints.find((x) => x.j.id === a.joint);
        if (!rt) return;
        rt.motorOn = !rt.motorOn;
        if (rt.hinge) {
          if (rt.motorOn) rt.hinge.enableMotor();
          else rt.hinge.disableMotor();
        }
        rt.a.wakeUp();
        return;
      }
      case 'win':
        this.win();
        return;
    }
  }

  private setLight(inst: Inst, pid: number, on: boolean, dim = false): void {
    inst.lit.set(pid, on);
    const o = inst.meshes.get(pid);
    const part = inst.c.parts.find((p) => p.id === pid);
    if (!o || !part) return;
    const mat = inst.c.materials[part.m ?? 0] ?? inst.c.materials[0];
    o.traverse((x) => {
      const m = x as THREE.Mesh;
      if (m.isMesh && !m.userData.hull) m.material = materialFor(on ? { c: mat.c, k: 'neon' } : mat, { lit: on });
    });
    let L = this.lights.find((l) => l.inst === inst && l.pid === pid);
    if (on && !L && this.h.tier >= 2 && this.lights.length < 6) {
      const light = new THREE.PointLight(new THREE.Color(mat.c).lerp(new THREE.Color('#ffffff'), 0.5), 6, 9, 1.6);
      o.getWorldPosition(light.position);
      this.root.add(light);
      L = { pid, inst, light };
      this.lights.push(L);
    }
    // piscando, só a força muda: esconder a luz faria o jogo recompilar os materiais a cada falha
    if (L && dim) L.light.intensity = on ? 6 : 0;
    else if (L) L.light.visible = on;
  }

  private spawnCopy(inst: Inst, pid: number): void {
    const part = inst.c.parts.find((p) => p.id === pid);
    const pose = inst.pose.get(pid);
    if (!part || !pose || part.t === 'ref') return;
    const C = this.C;
    const p = pose.p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.2, (Math.random() - 0.5) * 0.3));
    const body = new C.Body({ mass: Math.max(0.3, Math.abs(pose.s.x * pose.s.y * pose.s.z) * 60) });
    body.position.set(p.x, p.y, p.z);
    body.quaternion.set(pose.q.x, pose.q.y, pose.q.z, pose.q.w);
    this.addShapes(body, part, { ...pose, p }, p, pose.q);
    this.add(body);
    const o = buildPart({ ...part, hide: undefined }, inst.c, this.h.resolve, { detail: this.h.detail, edit: false });
    o.scale.copy(pose.s);
    o.visible = true;
    const holder = new THREE.Group();
    o.position.set(0, 0, 0);
    o.quaternion.identity();
    holder.add(o);
    this.root.add(holder);
    this.spawned.push({ body, obj: holder });
    if (this.spawned.length > 25) {
      const old = this.spawned.shift()!;
      this.world.removeBody(old.body);
      this.root.remove(old.obj);
      disposeTree(old.obj);
    }
    sfx.pop();
  }

  /** caiu / encostou num perigo: evento "ao morrer", vidas, volta ao checkpoint */
  private die(): void {
    this.respawn();
    this.creaturesHome();
    for (const inst of this.insts) inst.vm?.emit('die');
    if (this.lives > 0) {
      this.lives--;
      this.updateChip();
      if (this.lives === 0) this.lose();
    }
  }

  private lose(): void {
    if (this.lost || this.won) return;
    this.lost = true;
    sfx.bump();
    if (this.mission) {
      bigMoment(t('studio.play.lose', 'Fim de jogo!'), { icon: 'warning' });
      setTimeout(() => !this.disposed && this.lost && this.endScreen(false), 1200);
      return;
    }
    bigMoment(t('studio.play.lose', 'Fim de jogo!'), { icon: 'warning', sub: t('studio.play.again', 'Tentando de novo…') });
    setTimeout(() => !this.disposed && this.restart(), 2200);
  }

  /** recomeça a partida (bloco "iniciar partida" ou depois de perder) */
  private restart(): void {
    this.endEl?.remove();
    this.endEl = null;
    this.lost = false;
    this.won = false;
    this.collected = 0;
    this.defeated = 0;
    for (const x of this.objs) x.done = false;
    for (const c of this.collects) {
      c.inst.gone.delete(c.part.id);
      const m = c.inst.meshes.get(c.part.id);
      if (m) m.visible = true;
    }
    for (const e of this.enemies)
      if (e.dead) {
        e.dead = false;
        e.cl.obj.visible = true;
        e.cl.body.position.set(e.home.x, e.home.y, e.home.z);
        this.world.addBody(e.cl.body);
      }
    this.creaturesHome();
    for (const s of this.scares) s.done = false;
    this.renderMission();
    this.score = 0;
    this.time = 0;
    this.lives = this.livesStart;
    this.checkpoint = null;
    this.respawn(true);
    this.updateChip();
  }

  private vmHost(inst: Inst): VmHost {
    const S = this;
    const cl = (pid: number) => inst.clusterOf.get(pid);
    const D = Math.PI / 180;
    return {
      move(pid, d, tt) {
        const c = cl(pid);
        if (!c || c.kind !== 'kinematic') return;
        const p = new THREE.Vector3(c.body.position.x, c.body.position.y, c.body.position.z);
        const q = q3(c.body.quaternion);
        const off = new THREE.Vector3(...d).applyMatrix4(new THREE.Matrix4().extractRotation(inst.m));
        c.anim = { t: 0, dur: Math.max(1 / 60, tt), fp: p, fq: q, tp: p.clone().add(off), tq: q.clone() };
      },
      rotate(pid, r, tt) {
        const c = cl(pid);
        if (!c || c.kind !== 'kinematic') return;
        const p = new THREE.Vector3(c.body.position.x, c.body.position.y, c.body.position.z);
        const q = q3(c.body.quaternion);
        const rq = new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * D, r[1] * D, r[2] * D));
        c.anim = { t: 0, dur: Math.max(1 / 60, tt), fp: p, fq: q, tp: p.clone(), tq: rq.multiply(q) };
      },
      teleport: (pid) => S.doAction(inst, { k: 'teleport', part: pid }),
      spawn: (pid) => S.spawnCopy(inst, pid),
      destroy(pid) {
        if (inst.gone.has(pid)) return;
        inst.gone.add(pid);
        const c = cl(pid);
        if (c) {
          S.world.removeBody(c.body);
          c.obj.visible = false;
        }
        const m = inst.meshes.get(pid);
        if (m) m.visible = false;
        const b = inst.sbodies.get(pid);
        if (b) S.world.removeBody(b);
        sfx.poof();
      },
      sound: (snd) => SND[(snd as SoundId) in SND ? (snd as SoundId) : 'ding'](),
      say(text) {
        const f = filterMessage(text);
        if (f.ok) notify(f.text, { icon: 'megaphone', key: 'say' + text });
      },
      score(n) {
        S.score += n;
        S.updateChip();
      },
      color(pid, c) {
        const part = inst.c.parts.find((x) => x.id === pid);
        const m = inst.meshes.get(pid);
        if (!part || !m) return;
        const k = (inst.c.materials[part.m ?? 0] ?? inst.c.materials[0]).k;
        m.traverse((x) => {
          const mm = x as THREE.Mesh;
          if (mm.isMesh && !mm.userData.hull) mm.material = materialFor({ c, k });
        });
      },
      force(pid, d) {
        const c = cl(pid);
        if (!c || c.kind !== 'dynamic') return;
        const v = new THREE.Vector3(...d).multiplyScalar(c.body.mass);
        c.body.wakeUp();
        c.body.applyImpulse(new S.C.Vec3(v.x, v.y, v.z));
      },
      door: (pid) => S.doAction(inst, { k: 'door', part: pid }),
      light: (pid) => S.setLight(inst, pid, !inst.lit.get(pid)),
      motor: (j) => S.doAction(inst, { k: 'motor', joint: j }),
      checkpoint(pid) {
        const pose = pid != null ? inst.pose.get(pid) : null;
        if (pose) S.checkpoint = pose.p.clone().add(new THREE.Vector3(0, Math.abs(pose.s.y) / 2 + 0.6, 0));
        else S.checkpoint = new THREE.Vector3(S.me.position.x, S.me.position.y + 0.2, S.me.position.z);
        notify(t('studio.play.checkpoint', 'Checkpoint!'), { icon: 'check', kind: 'good', key: 'cp' });
      },
      team(tm) {
        S.team = tm;
      },
      lives(n) {
        S.lives = S.livesStart = Math.max(0, Math.round(n));
        S.updateChip();
      },
      match(on) {
        if (on === 'win') S.win();
        else if (on === 'lose') S.lose();
        else S.restart();
      },
      read(q) {
        return q === 'score' ? S.score : q === 'time' ? S.time : q === 'lives' ? S.lives : q === 'team' ? S.team : 1;
      },
    };
  }

  private win(): void {
    if (this.won) return;
    this.won = true;
    sfx.fix();
    sfx.sparkle();
    tap('heavy');
    bigMoment(t('studio.play.win', 'Chegou!'), { icon: 'trophy', sub: this.timeStr() });
    this.h.onWin?.(this.time, this.score);
    setTimeout(() => !this.disposed && this.won && this.endScreen(true), 1400);
    void this.lost;
  }

  private timeStr(): string {
    const s = Math.floor(this.time);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  private updateChip(): void {
    const parts: string[] = [];
    if (this.hasGoal || this.insts.some((i) => i.vm)) parts.push('⏱ ' + this.timeStr());
    if (this.score) parts.push('★ ' + this.score);
    if (this.lives >= 0) parts.push('♥ ' + this.lives);
    this.chip.hidden = !parts.length;
    this.chip.textContent = parts.join('   ');
  }

  /* --------------------------------- jogador --------------------------------- */

  private findSpawn(): void {
    for (const inst of this.insts) {
      const sp = inst.c.parts.find((p) => p.role === 'spawn');
      if (sp) {
        const pose = inst.pose.get(sp.id)!;
        this.spawn.set(pose.p.x, pose.p.y + Math.abs(pose.s.y) / 2 + 0.6, pose.p.z);
        this.spawnYaw = new THREE.Euler().setFromQuaternion(pose.q, 'YXZ').y;
        return;
      }
    }
    // sem ponto de início: na frente da criação
    const b = new THREE.Box3();
    for (const inst of this.insts) for (const p of inst.pose.values()) b.expandByPoint(p.p);
    if (b.isEmpty()) b.set(new THREE.Vector3(), new THREE.Vector3());
    const z = b.max.z + 3.5;
    const x = (b.min.x + b.max.x) / 2;
    const gh = this.h.world.heightAt(x, z);
    this.spawn.set(x, (Number.isFinite(gh) ? gh : 0) + 1.2, z);
    this.spawnYaw = 0;
  }

  private respawn(first = false): void {
    if (this.driving) this.leave();
    const p = this.checkpoint ?? this.spawn;
    this.me.position.set(p.x, p.y, p.z);
    this.me.velocity.set(0, 0, 0);
    if (first) {
      this.yaw = this.spawnYaw;
      this.faceYaw = this.spawnYaw;
    } else {
      sfx.poof();
      tap('medium');
    }
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.code === 'Space') this.jumpWant = true;
    if (e.code === 'KeyE') this.act?.();
    this.keys.add(e.code);
  };
  private onKeyUp = (e: KeyboardEvent) => void this.keys.delete(e.code);
  private keys = new Set<string>();

  /** toque direto num botão 3D */
  private onTapCanvas = (e: PointerEvent) => {
    if (!this.buttons.length) return;
    const r = this.h.canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.h.camera);
    const objs = this.buttons.map((b) => b.inst.meshes.get(b.part.id)).filter((x): x is THREE.Object3D => !!x);
    const hit = ray.intersectObjects(objs, true)[0];
    if (!hit || hit.distance > 9) return;
    const btn = this.buttons.find((b) => {
      let o: THREE.Object3D | null = hit.object;
      const m = b.inst.meshes.get(b.part.id);
      while (o) {
        if (o === m) return true;
        o = o.parent;
      }
      return false;
    });
    if (btn) this.press(btn);
  };

  private press(b: Trig): void {
    if (this.pressCd > 0) return;
    this.pressCd = 0.35;
    const m = b.inst.meshes.get(b.part.id);
    if (m) {
      const s = m.scale.y;
      m.scale.y = s * 0.55;
      setTimeout(() => (m.scale.y = s), 180);
    }
    sfx.click();
    tap('light');
    for (const r of b.inst.rules) if (r.on.k === 'button' && r.on.part === b.part.id) this.run(b.inst, r);
    b.inst.vm?.emit('button', b.part.id);
  }

  /* --------------------------------- quadro --------------------------------- */

  update(dt: number): void {
    if (this.disposed) return;
    dt = Math.min(dt, 0.05);
    if (!this.won) this.time += dt;
    this.pressCd -= dt;
    const [lx, ly] = this.look.consume(dt);
    this.yaw -= lx;
    this.pitch = THREE.MathUtils.clamp(this.pitch + ly, -0.5, 1.2);
    const js = this.joy.read();
    let jx = js.x;
    let jy = -js.y;
    const k = this.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) jy = 1;
    if (k.has('KeyS') || k.has('ArrowDown')) jy = -1;
    if (k.has('KeyA') || k.has('ArrowLeft')) jx = -1;
    if (k.has('KeyD') || k.has('ArrowRight')) jx = 1;

    // portas e trilhos (cinemáticos)
    for (const cl of this.clusters) {
      const a = cl.anim;
      if (!a) continue;
      a.t = Math.min(a.dur, a.t + dt);
      const u = a.t / a.dur;
      const e = u * u * (3 - 2 * u);
      const p = a.fp.clone().lerp(a.tp, e);
      const q = a.fq.clone().slerp(a.tq, e);
      const b = cl.body;
      b.velocity.set((p.x - b.position.x) / dt, (p.y - b.position.y) / dt, (p.z - b.position.z) / dt);
      b.position.set(p.x, p.y, p.z);
      b.quaternion.set(q.x, q.y, q.z, q.w);
      if (a.t >= a.dur) {
        cl.anim = undefined;
        b.velocity.set(0, 0, 0);
      }
    }
    this.stepJoints(dt);

    if (this.driving) this.drive(this.driving, dt, jx, jy);
    else this.walk(dt, jx, jy);
    this.joyX = jx;
    this.joyY = jy;
    this.buoyancy(dt);

    this.world.step(1 / 60, dt, 4);
    this.detectGround();
    if (this.inWater) this.grounded = true;

    // sincroniza malhas
    for (const cl of this.clusters) {
      if (cl.kind === 'dynamic' && cl.body.sleepState === 2 && !cl.anim) continue;
      cl.obj.position.set(cl.body.position.x, cl.body.position.y, cl.body.position.z);
      cl.obj.quaternion.set(cl.body.quaternion.x, cl.body.quaternion.y, cl.body.quaternion.z, cl.body.quaternion.w);
    }
    for (const v of this.vehicles) {
      if (!v.rv) continue;
      for (const w of v.wheels) {
        v.rv.updateWheelTransform(w.idx);
        const tr = v.rv.wheelInfos[w.idx].worldTransform;
        w.obj.position.set(tr.position.x, tr.position.y, tr.position.z);
        w.obj.quaternion.set(tr.quaternion.x, tr.quaternion.y, tr.quaternion.z, tr.quaternion.w);
      }
    }
    for (const s of this.spawned) {
      s.obj.position.set(s.body.position.x, s.body.position.y, s.body.position.z);
      s.obj.quaternion.set(s.body.quaternion.x, s.body.quaternion.y, s.body.quaternion.z, s.body.quaternion.w);
    }

    const focus = this.focus();
    this.streamGround(focus, dt);
    this.h.world.update(focus);
    this.triggers(dt, focus);
    if (this.enemies.length) this.stepEnemies(dt, focus);
    if (this.horror) this.stepHorror(dt, focus);
    this.oreT -= dt;
    if (this.oreT <= 0 && this.h.world.oresNear) {
      this.oreT = 0.2;
      // minérios do mundo Infinito: encostou, coletou (+5 pontos)
      for (const o of this.h.world.oresNear(focus.x, focus.z, 3)) {
        if (Math.hypot(o.x - focus.x, o.z - focus.z) > (this.driving ? 2.6 : 1.6) || Math.abs(o.y - focus.y) > 2.5) continue;
        this.h.world.takeOre!(o.key);
        this.ores++;
        this.score += 5;
        sfx.sparkle();
        tap('light');
        notify(t('studio.play.ore', 'Minério! +5 ({n})', { n: this.ores }), { icon: 'gem', kind: 'good', key: 'ore' });
        this.updateChip();
      }
    }
    if (this.objs.length && !this.won && !this.lost) {
      this.checkMission(focus);
      this.renderMission();
    }
    this.camera(dt, focus);
    if ((this.hasGoal || this.insts[0]?.vm) && !this.won) this.updateChip();
  }

  private focus(): THREE.Vector3 {
    if (this.driving) {
      const p = this.driving.cl.body.position;
      return new THREE.Vector3(p.x, p.y, p.z);
    }
    return new THREE.Vector3(this.me.position.x, this.me.position.y, this.me.position.z);
  }

  private walk(dt: number, jx: number, jy: number): void {
    const me = this.me;
    const f = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const r = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const want = f.multiplyScalar(jy).addScaledVector(r, jx);
    const mag = Math.min(1, want.length());
    const sp = 5.6;
    const tx = want.x * sp + this.groundVel.x;
    const tz = want.z * sp + this.groundVel.z;
    const acc = this.shoveT > 0 ? 1.5 : this.grounded ? 14 : 5;
    this.shoveT -= dt;
    const k = 1 - Math.exp(-acc * dt);
    me.velocity.x += (tx - me.velocity.x) * k;
    me.velocity.z += (tz - me.velocity.z) * k;
    if (this.jumpWant) {
      if (this.grounded) {
        me.velocity.y = 6.1;
        this.grounded = false;
        sfx.boing();
      }
      this.jumpWant = false;
    }
    if (mag > 0.1) {
      const target = Math.atan2(-want.x, -want.z);
      let d = target - this.faceYaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.faceYaw += d * (1 - Math.exp(-12 * dt));
    }
    this.avatar.root.position.set(me.position.x, me.position.y, me.position.z);
    this.avatar.root.rotation.y = this.faceYaw;
    const hs = Math.hypot(me.velocity.x - this.groundVel.x, me.velocity.z - this.groundVel.z);
    this.avatar.animate(dt, hs, !this.grounded, false);
    // caiu do mundo
    const gh = this.h.world.heightAt(me.position.x, me.position.z);
    if (me.position.y < (Number.isFinite(gh) ? gh - 25 : -25)) this.die();
  }

  private detectGround(): void {
    this.grounded = false;
    this.groundVel.set(0, 0, 0);
    if (this.driving) return;
    for (const c of this.world.contacts) {
      let ny = 0;
      let other: CANNON.Body | null = null;
      if (c.bi === this.me) {
        ny = -c.ni.y;
        other = c.bj;
      } else if (c.bj === this.me) {
        ny = c.ni.y;
        other = c.bi;
      } else continue;
      if (ny > 0.5) {
        this.grounded = true;
        if (other && other.type === this.C.Body.KINEMATIC) this.groundVel.set(other.velocity.x, 0, other.velocity.z);
      }
    }
  }

  private triggers(dt: number, focus: THREE.Vector3): void {
    const pos = focus;
    const near = (b: THREE.Box3, pad: number) => b.distanceToPoint(pos) < pad;
    if (!this.driving) {
      for (const h of this.hazards)
        if (near(h.box, 0.5) && !h.inst.gone.has(h.part.id)) {
          this.die();
          notify(t('studio.play.ouch', 'Ops! De volta ao checkpoint'), { icon: 'warning', kind: 'warn', key: 'ouch' });
          break;
        }
      for (const c of this.checkpoints) {
        if (!near(c.box, 0.6)) continue;
        const p = c.box.getCenter(new THREE.Vector3());
        p.y = c.box.max.y + 0.6;
        if (!this.checkpoint || this.checkpoint.distanceTo(p) > 0.5) {
          this.checkpoint = p;
          sfx.catch();
          notify(t('studio.play.checkpoint', 'Checkpoint!'), { icon: 'check', kind: 'good', key: 'cp' });
        }
      }
    }
    if (!this.mission) for (const g of this.goals) if (near(g.box, 0.6)) this.win();
    // coletáveis e "ao tocar"
    for (const c of this.collects) {
      if (c.inst.gone.has(c.part.id) || !near(c.box, 0.7)) continue;
      c.inst.gone.add(c.part.id);
      this.collected++;
      const m = c.inst.meshes.get(c.part.id);
      if (m) m.visible = false;
      sfx.pop();
      tap('light');
      for (const inst of this.insts) inst.vm?.emit('collect', c.part.id);
    }
    for (const tc of this.touches) {
      const on = !tc.inst.gone.has(tc.part.id) && near(tc.box, 0.65);
      const was = tc.inst.touchIn.has(tc.part.id);
      if (on && !was) {
        tc.inst.touchIn.add(tc.part.id);
        tc.inst.vm?.emit('touch', tc.part.id);
      } else if (!on && was) tc.inst.touchIn.delete(tc.part.id);
    }
    for (const inst of this.insts) inst.vm?.update(dt);
    // zonas (entrar)
    for (const z of this.zones) {
      const inside = z.box.containsPoint(pos);
      const was = z.inst.inside.has(z.part.id);
      if (inside && !was) {
        z.inst.inside.add(z.part.id);
        for (const r of z.inst.rules) if (r.on.k === 'zone' && r.on.part === z.part.id) this.run(z.inst, r);
        z.inst.vm?.emit('zone', z.part.id);
      } else if (!inside && was) z.inst.inside.delete(z.part.id);
    }
    // timers
    for (const inst of this.insts)
      for (const tm of inst.timers) {
        tm.next -= dt;
        if (tm.next <= 0) {
          tm.next += tm.rule.on.sec ?? 3;
          this.run(inst, tm.rule);
        }
      }
    // botão de ação contextual
    let act: (() => void) | null = null;
    let label = '';
    if (this.driving) {
      act = () => this.leave();
      label = t('studio.play.exitCar', 'Sair');
    } else {
      let best = 2.6;
      for (const v of this.vehicles) {
        const b = v.cl.body;
        const sp = v.seatLocal.clone().applyQuaternion(q3(b.quaternion)).add(new THREE.Vector3(b.position.x, b.position.y, b.position.z));
        const d = sp.distanceTo(pos);
        if (d < best + v.size * 0.15) {
          best = d;
          act = () => this.enter(v);
          label = t('studio.play.drive', 'Dirigir');
        }
      }
      for (const b of this.buttons)
        if (b.box.distanceToPoint(pos) < 1.8) {
          act = () => this.press(b);
          label = t('studio.play.press', 'Apertar');
        }
    }
    this.act = act;
    // ao volante o pulo não faz nada: some (menos botões para a criança)
    this.hud.classList.toggle('driving', !!this.driving);
    this.actBtn.hidden = !act;
    if (act && this.actBtn.textContent !== label) this.actBtn.textContent = label;
  }

  private camera(dt: number, focus: THREE.Vector3): void {
    const cam = this.h.camera;
    let dist = 4.6;
    let tgt = focus.clone().add(new THREE.Vector3(0, 0.9, 0));
    if (this.driving) {
      const v = this.driving;
      dist = 5 + v.size * 0.55;
      tgt = focus.clone().add(new THREE.Vector3(0, 1 + v.size * 0.08, 0));
      // atrás do veículo, com o olhar livre por cima
      const q = q3(v.cl.body.quaternion);
      const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
      const vy = Math.atan2(-fw.x, -fw.z);
      const d = Math.atan2(Math.sin(vy - this.yaw), Math.cos(vy - this.yaw));
      if (v.cl.body.velocity.length() > 2) this.yaw += d * (1 - Math.exp(-2.5 * dt));
    }
    const cp = Math.cos(this.pitch);
    const want = new THREE.Vector3(tgt.x + Math.sin(this.yaw) * cp * dist, tgt.y + Math.sin(this.pitch) * dist, tgt.z + Math.cos(this.yaw) * cp * dist);
    const gh = this.h.world.heightAt(want.x, want.z);
    if (Number.isFinite(gh) && want.y < gh + 0.5) want.y = gh + 0.5;
    // parede entre a câmera e o Bloop: a câmera chega mais perto em vez de atravessar
    if (!this.driving) {
      const hit = this.wallBetween(tgt, want);
      if (hit < dist) want.sub(tgt).setLength(Math.max(0.9, hit - 0.25)).add(tgt);
    }
    if (this.camPos.lengthSq() === 0) this.camPos.copy(want);
    this.camPos.lerp(want, 1 - Math.exp(-14 * dt));
    cam.position.copy(this.camPos);
    if (this.horror && this.horror.shake > 0) cam.position.add(new THREE.Vector3((Math.random() - 0.5) * 0.16, (Math.random() - 0.5) * 0.16, 0));
    cam.lookAt(tgt);
  }

  dispose(): void {
    if (this.missionEl) setNotifyTop(54);
    this.disposed = true;
    this.h.layer.removeEventListener('pointerup', this.onTapCanvas);
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('keyup', this.onKeyUp);
    for (const b of this.btns) b.destroy();
    this.joy.destroy();
    this.look.destroy();
    this.hud.remove();
    this.horror?.dispose();
    this.avatar.dispose();
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.userData.ownGeo) m.geometry.dispose();
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    });
    this.h.scene.remove(this.root);
    for (const v of this.vehicles) v.rv?.removeFromWorld(this.world);
    while (this.world.bodies.length) this.world.removeBody(this.world.bodies[0]);
    this.h.world.resetOres?.();
  }

  /** servidor online (play/online.ts): onde estou e para onde olho */
  netPose(): { x: number; y: number; z: number; yaw: number; seated: boolean } {
    const f = this.focus();
    return { x: f.x, y: f.y, z: f.z, yaw: this.faceYaw, seated: !!this.driving };
  }
  /** servidor online com PvP: empurrão vindo de (fx, fz) — sem dano, só pulinho para longe */
  shove(fx: number, fz: number, power: number): void {
    if (this.driving) return;
    let dx = this.me.position.x - fx;
    let dz = this.me.position.z - fz;
    const d = Math.hypot(dx, dz) || 1;
    if (d < 0.05) (dx = -Math.sin(this.yaw)), (dz = -Math.cos(this.yaw));
    else (dx /= d), (dz /= d);
    this.me.velocity.x = dx * power;
    this.me.velocity.z = dz * power;
    this.me.velocity.y = Math.max(this.me.velocity.y, 4.5);
    this.shoveT = 0.45;
    this.me.wakeUp();
  }

  /** dirigindo? e onde está (usado pelo passo a passo) */
  status(): { driving: boolean; x: number; z: number } {
    const f = this.focus();
    return { driving: !!this.driving, x: f.x, z: f.z };
  }

  /** para testes automatizados (?debug) */
  debug(): Record<string, unknown> {
    const f = this.focus();
    return { vars: Object.fromEntries(this.insts[0]?.vm?.vars ?? []), lives: this.lives, gone: [...(this.insts[0]?.gone ?? [])], pos: [f.x, f.y, f.z], driving: !!this.driving, vehicles: this.vehicles.length, won: this.won, score: this.score, bodies: this.world.bodies.length, grounded: this.grounded, act: this.actBtn.hidden ? '' : this.actBtn.textContent };
  }
  /** testes: entra no veículo mais perto / aperta o botão mais perto / teletransporta */
  debugAct(): void {
    this.act?.();
  }
  debugTeleport(x: number, y: number, z: number): void {
    if (this.driving) this.leave();
    this.me.position.set(x, y, z);
    this.me.velocity.set(0, 0, 0);
  }
  /** testes: avança a simulação `sec` segundos em passos de 1/60 (sem esperar quadros) */
  debugAdvance(sec: number): void {
    for (let i = 0; i < Math.round(sec * 60); i++) this.update(1 / 60);
  }
  /** testes: força o joystick (x, y frente+) por alguns quadros */
  debugKeys(codes: string[]): void {
    this.keys = new Set(codes);
  }
}

function q3(q: CANNON.Quaternion): THREE.Quaternion {
  return new THREE.Quaternion(q.x, q.y, q.z, q.w);
}

export function vec(v: Vec3): THREE.Vector3 {
  return new THREE.Vector3(v[0], v[1], v[2]);
}
