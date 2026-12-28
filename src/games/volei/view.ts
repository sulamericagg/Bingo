/* ============================================================
 *  VÔLEI BLOOP — a vista: quadra + atletas + bola (giro, rastro, marcador de queda), poeira,
 *  câmeras (atrás do Bloop · transmissão · 1ª pessoa) e o replay do ponto.
 *  Não decide nada do jogo: só lê `Match` (interpolado) — por isso online e replay usam a mesma vista.
 * ============================================================ */
import * as THREE from 'three';
import { settingsFor, type Tier } from '../../core/quality';
import { Particles, PT } from '../../3d/common/particles';
import { AthleteSet, type AthleteDef, type AthState, newAth } from './athlete';
import { AirFxView } from './arena/airfx';
import { Arena } from './arena/arena';
import { createLook, type Look } from './arena/look';
import type { Venue } from './arena/venues';
import { ballCanvas, type BallDef } from './data';
import { COURT_X, COURT_Z, landing, newBall, WALL_Z } from './sim/ball';
import type { Match, TouchKind } from './sim/match';

export type CamMode = 'tp' | 'tv' | 'fp';
export const CAMS: CamMode[] = ['tp', 'tv', 'fp'];
const TRAIL = 26;
const VIS = 1.18; // bola um tico maior no desenho (leitura no celular)

interface Snap {
  bx: number;
  by: number;
  bz: number;
  q: [number, number, number, number];
  hot: number;
  ath: AthState[];
}
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** textura do marcador: círculo cheio leve + anel */
function ringTex(kind: 'fill' | 'ring' | 'arrow'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.translate(64, 64);
  if (kind === 'fill') {
    const g = x.createRadialGradient(0, 0, 4, 0, 0, 58);
    g.addColorStop(0, 'rgba(255,255,255,.75)');
    g.addColorStop(1, 'rgba(255,255,255,.22)');
    x.fillStyle = g;
    x.beginPath();
    x.arc(0, 0, 56, 0, 7);
    x.fill();
    x.lineWidth = 7;
    x.strokeStyle = '#fff';
    x.stroke();
    x.lineWidth = 6;
    x.beginPath();
    x.moveTo(-15, 0);
    x.lineTo(15, 0);
    x.moveTo(0, -15);
    x.lineTo(0, 15);
    x.stroke();
  } else if (kind === 'ring') {
    x.lineWidth = 9;
    x.strokeStyle = '#fff';
    x.beginPath();
    x.arc(0, 0, 57, 0, 7);
    x.stroke();
  } else {
    // anel do jogador com seta para a frente
    x.lineWidth = 9;
    x.strokeStyle = '#fff';
    x.beginPath();
    x.arc(0, 0, 40, -Math.PI / 2 + 0.42, Math.PI * 1.5 - 0.42);
    x.stroke();
    x.fillStyle = '#fff';
    x.beginPath();
    x.moveTo(0, -62);
    x.lineTo(17, -38);
    x.lineTo(-17, -38);
    x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function blobTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(30,12,50,.62)');
  g.addColorStop(0.6, 'rgba(30,12,50,.34)');
  g.addColorStop(1, 'rgba(30,12,50,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const flat = (t: THREE.Texture, order: number) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, fog: false }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = order;
  return m;
};

/** bola 3D: textura + contorno grosso; também usada no vestiário e na abertura */
export class BallMesh {
  readonly obj = new THREE.Group();
  readonly core: THREE.Mesh;
  private tex: THREE.CanvasTexture;
  constructor(def: BallDef, tier: Tier) {
    this.tex = new THREE.CanvasTexture(ballCanvas(def, tier >= 2 ? 256 : 128));
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    const glow = def.pat === 'neon';
    const mat =
      tier >= 2
        ? new THREE.MeshStandardMaterial({ map: this.tex, roughness: def.pat === 'gold' ? 0.28 : 0.55, metalness: def.pat === 'gold' ? 0.35 : 0, emissive: '#ffffff', emissiveMap: this.tex, emissiveIntensity: glow ? 0.9 : 0.24 })
        : new THREE.MeshLambertMaterial({ map: this.tex, emissive: '#ffffff', emissiveMap: this.tex, emissiveIntensity: glow ? 0.9 : 0.3 });
    const r = def.spec.r * VIS;
    this.core = new THREE.Mesh(new THREE.SphereGeometry(r, tier >= 2 ? 28 : 18, tier >= 2 ? 18 : 12), mat);
    this.core.castShadow = tier === 3;
    const hull = new THREE.Mesh(new THREE.SphereGeometry(r * 1.09, 18, 12), new THREE.MeshBasicMaterial({ color: '#34204a', side: THREE.BackSide }));
    this.obj.add(hull, this.core);
  }
  /** gira pela velocidade angular (rad/s no mundo) */
  spin(wx: number, wy: number, wz: number, dt: number): void {
    const w = Math.hypot(wx, wy, wz);
    if (w < 1e-3) return;
    Q.setFromAxisAngle(V.set(wx / w, wy / w, wz / w), Math.min(1.2, w * dt));
    this.core.quaternion.premultiply(Q);
  }
  dispose(): void {
    this.obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose(), (m.material as THREE.Material).dispose();
    });
    this.tex.dispose();
    this.obj.removeFromParent();
  }
}
const Q = new THREE.Quaternion();
const V = new THREE.Vector3();
const V2 = new THREE.Vector3();

export interface ViewOpts {
  root: HTMLElement;
  tier: Tier;
  venue: Venue;
  ball: BallDef;
  defs: AthleteDef[];
  /** índice do jogador deste aparelho (-1 = só assistir) */
  me: number;
}
export class VoleiView {
  readonly cv: HTMLCanvasElement;
  readonly r: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(56, 2, 0.08, 420);
  readonly look: Look;
  readonly arena: Arena;
  readonly set: AthleteSet;
  readonly ball: BallMesh;
  readonly fx: Particles;
  private air: AirFxView | null = null;
  private st: AthState[];
  private ground: THREE.Mesh;
  private land: THREE.Mesh;
  private ring: THREE.Mesh;
  private mine: THREE.Mesh;
  private aim: THREE.Mesh;
  private aimR: THREE.Mesh;
  private trail: THREE.Mesh;
  private tp = new Float32Array(TRAIL * 3);
  private tn = 0;
  private hot = 0;
  private hotTo = 0;
  private texs: THREE.Texture[] = [];
  mode: CamMode = 'tp';
  private t = 0;
  private w = 0;
  private h = 0;
  private p = new THREE.Vector3(0, 3, 14);
  private l = new THREE.Vector3(0, 1.6, 0);
  private snapCam = true;
  private shakeT = 0;
  private shakeA = 0;
  private calm = reduced();
  /** olhar da 1ª pessoa (arrasto) */
  lookYaw = 0;
  lookPitch = 0;
  private fy = 0;
  private fp = 0;
  excite = 0.25;
  /** mira do saque para o marcador: null = some */
  serveAim: { x: number; z: number } | null = null;
  /** a cena extra (treino) põe alvos aqui */
  readonly extra = new THREE.Group();
  /* replay */
  private rec: Snap[] = [];
  private recT = 0;
  private play: { i: number; t: number; side: number; done: () => void } | null = null;
  private drawBall = newBall();

  constructor(readonly o: ViewOpts) {
    const { root, tier, venue } = o;
    this.cv = document.createElement('canvas');
    this.cv.className = 'vb-cv';
    root.appendChild(this.cv);
    const q = settingsFor(tier);
    const r = (this.r = new THREE.WebGLRenderer({ canvas: this.cv, antialias: q.antialias, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pr3d));
    r.shadowMap.enabled = q.shadows;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.info.autoReset = true;
    this.look = createLook(r, this.scene, this.cam, { tier, hour: venue.hour, weather: venue.weather, ground: venue.groundCol, sky: venue.sky, indoor: venue.wall });
    this.arena = new Arena(venue, tier, this.look.paper);
    this.scene.add(this.arena.obj, this.extra);
    if (venue.air) {
      this.air = new AirFxView(venue.air, tier);
      this.scene.add(this.air.obj);
    }
    this.set = new AthleteSet(o.defs, { aa: tier >= 2, shadows: q.shadows });
    this.set.light.copy(this.look.paper);
    this.scene.add(this.set.obj);
    this.st = o.defs.map(() => newAth());
    this.ball = new BallMesh(o.ball, tier);
    this.scene.add(this.ball.obj);
    const [bt, ft, rt, at] = [blobTex(), ringTex('fill'), ringTex('ring'), ringTex('arrow')];
    this.texs = [bt, ft, rt, at];
    this.ground = flat(bt, 2);
    this.land = flat(ft, 3);
    this.ring = flat(rt, 3);
    this.mine = flat(at, 2);
    this.aim = flat(ft, 3);
    this.aimR = flat(rt, 3);
    (this.mine.material as THREE.MeshBasicMaterial).color.set('#ffe04a');
    for (const m of [this.ground, this.land, this.ring, this.mine, this.aim, this.aimR]) this.scene.add(m);
    this.fx = new Particles([90, 160, 260, 380][tier]);
    this.fx.budget = [0.4, 0.65, 0.9, 1][tier];
    this.scene.add(this.fx.obj);
    // rastro: fita virada para a câmera
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 6), 3).setUsage(THREE.DynamicDrawUsage));
    const a = new Float32Array(TRAIL * 2);
    const ix: number[] = [];
    for (let i = 0; i < TRAIL; i++) {
      a[i * 2] = a[i * 2 + 1] = 1 - i / (TRAIL - 1);
      if (i < TRAIL - 1) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    g.setAttribute('k', new THREE.BufferAttribute(a, 1));
    g.setIndex(ix);
    this.trail = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { c: { value: new THREE.Color(o.ball.trail) }, h: { value: 0 } },
        vertexShader: 'attribute float k; varying float v; void main(){ v=k; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 c; uniform float h; varying float v; void main(){ vec3 q=mix(c,vec3(1.0,0.42,0.1),h*0.75*(1.0-v*0.5)); q=mix(q,vec3(1.0,0.97,0.8),smoothstep(0.72,1.0,v)*0.7); gl_FragColor=vec4(q,v*v*(0.2+0.7*h));\n#include <colorspace_fragment>\n}',
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.trail.frustumCulled = false;
    this.trail.renderOrder = 4;
    this.scene.add(this.trail);
  }
  /** jogador deste aparelho: lado da quadra (1 = perto, −1 = longe) */
  private sideOf(m: Match): number {
    return this.o.me >= 0 && m.pl[this.o.me].team === 1 ? -1 : 1;
  }
  cut(): void {
    this.snapCam = true;
  }
  setMode(m: CamMode): void {
    this.mode = m;
    this.lookYaw = this.lookPitch = 0;
    this.cut();
  }
  shake(a: number): void {
    if (this.calm) return;
    this.shakeA = Math.max(this.shakeA, a);
    this.shakeT = 0.35;
  }
  get replaying(): boolean {
    return !!this.play;
  }

  /* ------------------------------ efeitos ------------------------------ */
  onTouch(kind: TouchKind, q: number, pow: number, x: number, y: number, z: number): void {
    this.hotTo = kind === 'spike' || (kind === 'serve' && pow > 0.5) ? clamp(pow, 0.35, 1) : 0;
    if (kind === 'spike' || kind === 'block' || pow > 0.55) {
      this.fx.burst(x, y, z, 14, 'spark', '#fff2a8', 3.6);
      this.shake(0.05 + pow * 0.09);
    } else if (q > 0.86) this.fx.burst(x, y, z, 10, 'spark', '#a8ffd0', 2.2);
    else this.fx.burst(x, y, z, 4, 'foam', '#ffffff', 1.4);
  }
  onFloor(x: number, z: number, v: number): void {
    const f = this.arena.floor;
    const n = Math.round(clamp(v / 8, 0.5, 2) * f.puff * 1.6);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      const s = 0.5 + Math.random() * 1.8;
      this.fx.emit(x, 0.08, z, Math.cos(a) * s, 0.6 + Math.random() * 1.9, Math.sin(a) * s, { tile: PT.Smoke, color: f.dust, life: 0.55 + Math.random() * 0.4, size: 0.22, grow: 0.7, grav: 3, drag: 2.4 });
    }
    if (v > 13) this.shake(0.07);
  }
  onNet(x: number, y: number, v: number): void {
    this.arena.netHit(x, y, clamp(v / 14, 0.15, 1));
  }
  puff(i: number, n = 5): void {
    const s = this.st[i];
    if (!s) return;
    const f = this.arena.floor;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.28;
      this.fx.emit(s.x + Math.cos(a) * 0.15, 0.05, s.z + Math.sin(a) * 0.15, Math.cos(a) * 0.9, 0.4 + Math.random() * 0.5, Math.sin(a) * 0.9, { tile: PT.Smoke, color: f.dust, life: 0.45, size: 0.16, grow: 0.6, grav: 1, drag: 3 });
    }
  }
  confetti(x: number, z: number, n = 60): void {
    const C = ['#ff5a7a', '#ffd34a', '#5ac8f0', '#8ae06a', '#c88af0'];
    for (let i = 0; i < n; i++) this.fx.emit(x + (Math.random() - 0.5) * 5, 2.6 + Math.random() * 2, z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, 2 + Math.random() * 3, (Math.random() - 0.5) * 3, { tile: PT.Chunk, color: C[i % 5], life: 2 + Math.random(), size: 0.1, grav: 4, drag: 1.4 });
  }
  /** passadas: poeirinha quando o pé pisa correndo (chamado pelo jogo com o som) */

  /* ------------------------------ sincroniza com a partida ------------------------------ */
  sync(m: Match, dt: number): void {
    if (this.play) return;
    const k = clamp(m.alpha, 0, 1);
    const B = m.ball;
    const D = this.drawBall;
    const jump = Math.hypot(B.x - m.prev.x, B.y - m.prev.y, B.z - m.prev.z) > 1.2;
    D.x = jump ? B.x : m.prev.x + (B.x - m.prev.x) * k;
    D.y = jump ? B.y : m.prev.y + (B.y - m.prev.y) * k;
    D.z = jump ? B.z : m.prev.z + (B.z - m.prev.z) * k;
    D.vx = B.vx;
    D.vy = B.vy;
    D.vz = B.vz;
    if (m.held < 0) {
      const w = Math.hypot(B.wx, B.wy, B.wz);
      // sem efeito a bola ainda rola um pouco no sentido do voo
      if (w > 1) this.ball.spin(B.wx, B.wy, B.wz, dt * m.diff.ballTime * 0.6);
      else this.ball.spin(B.vz * 0.35, 0, -B.vx * 0.35, dt);
    }
    m.pl.forEach((p, i) => {
      const s = this.st[i];
      s.x = p.px + (p.x - p.px) * k;
      s.y = p.py + (p.y - p.py) * k;
      s.z = p.pz + (p.z - p.pz) * k;
      s.yaw = p.pyaw + Math.atan2(Math.sin(p.yaw - p.pyaw), Math.cos(p.yaw - p.pyaw)) * k;
      s.vx = p.b.vx;
      s.vz = p.b.vz;
      s.anim = p.anim;
      s.at = p.at;
      s.ready = (m.phase === 'rally' || m.phase === 'serve') && m.held !== i;
      s.bx = D.x;
      s.by = D.y;
      s.bz = D.z;
      s.over = m.srv.kind !== 'under';
      s.fp = this.mode === 'fp' && i === this.o.me;
    });
    // gravação do replay (30 por segundo, últimos ~6 s)
    this.recT += dt;
    if ((m.phase === 'rally' || (m.phase === 'point' && m.pt < 0.9)) && this.recT >= 1 / 30) {
      this.recT = 0;
      const q = this.ball.core.quaternion;
      const s = this.rec.length >= 190 ? this.rec.shift()! : { bx: 0, by: 0, bz: 0, q: [0, 0, 0, 1] as Snap['q'], hot: 0, ath: this.st.map(() => newAth()) };
      s.bx = D.x;
      s.by = D.y;
      s.bz = D.z;
      s.q[0] = q.x;
      s.q[1] = q.y;
      s.q[2] = q.z;
      s.q[3] = q.w;
      s.hot = this.hotTo;
      this.st.forEach((a, i) => (Object.assign(s.ath[i], a), (s.ath[i].fp = false)));
      this.rec.push(s);
    } else if (m.phase === 'pre' && m.pt > 1 && this.rec.length) this.rec.length = 0;
    this.markers(m);
  }
  private markers(m: Match): void {
    const D = this.drawBall;
    const hgt = Math.max(0, D.y);
    const s = 0.42 + hgt * 0.07;
    this.ground.position.set(D.x, 0.014, D.z);
    this.ground.scale.setScalar(s);
    (this.ground.material as THREE.MeshBasicMaterial).opacity = clamp(1 - hgt * 0.07, 0.4, 1);
    const live = m.phase === 'rally' && m.flight.n > 0;
    this.land.visible = this.ring.visible = live;
    if (live) {
      const e = Math.max(0, m.landEta());
      const f = m.flight;
      const mySide = this.sideOf(m) * f.lz > 0;
      const out = Math.abs(f.lx) > COURT_X + 0.15 || Math.abs(f.lz) > COURT_Z + 0.15;
      const c = mySide ? (out ? '#b8c0d8' : e < 0.6 ? '#ff4a4a' : '#ff9a2a') : '#5ad0ff';
      const base = 0.95;
      this.land.position.set(f.lx, 0.02, f.lz);
      this.land.scale.setScalar(base);
      this.ring.position.set(f.lx, 0.022, f.lz);
      this.ring.scale.setScalar(base + clamp(e, 0, 1.9) * 1.55);
      for (const q of [this.land, this.ring]) {
        const mt = q.material as THREE.MeshBasicMaterial;
        mt.color.set(c);
        mt.opacity = q === this.ring ? 0.95 : 0.85;
      }
    }
    const me = this.o.me >= 0 ? this.st[this.o.me] : null;
    this.mine.visible = !!me && this.mode !== 'fp' && m.phase !== 'end';
    if (me) {
      this.mine.position.set(me.x, 0.016, me.z);
      this.mine.scale.setScalar(1.15 - me.y * 0.25);
      this.mine.rotation.z = me.yaw;
    }
    const a = this.serveAim;
    this.aim.visible = this.aimR.visible = !!a;
    if (a) {
      this.aim.position.set(a.x, 0.02, a.z);
      this.aim.scale.setScalar(1.3);
      this.aimR.position.set(a.x, 0.022, a.z);
      this.aimR.scale.setScalar(1.6 + Math.sin(this.t * 7) * 0.2);
      const bad = Math.abs(a.x) > COURT_X || Math.abs(a.z) > COURT_Z;
      for (const q of [this.aim, this.aimR]) (q.material as THREE.MeshBasicMaterial).color.set(bad ? '#ff4a5a' : '#ffe04a');
    }
  }

  /* ------------------------------ replay ------------------------------ */
  startReplay(side: number, done: () => void): boolean {
    if (this.rec.length < 24) return false;
    const n = this.rec.length;
    this.play = { i: Math.max(0, n - 86), t: 0, side, done };
    this.tn = 0;
    this.land.visible = this.ring.visible = this.mine.visible = this.aim.visible = this.aimR.visible = false;
    this.cut();
    return true;
  }
  stopReplay(): void {
    const p = this.play;
    if (!p) return;
    this.play = null;
    this.rec.length = 0;
    this.tn = 0;
    this.cut();
    p.done();
  }
  private replayStep(dt: number): void {
    const p = this.play!;
    const n = this.rec.length;
    // rápido no começo, câmera lenta no golpe
    const left = n - p.i;
    p.i += dt * 30 * (left > 52 ? 1 : left > 12 ? 0.36 : 0.7);
    if (p.i >= n - 1) return this.stopReplay();
    const a = this.rec[Math.floor(p.i)];
    const b = this.rec[Math.min(n - 1, Math.floor(p.i) + 1)];
    const k = p.i % 1;
    const D = this.drawBall;
    D.x = a.bx + (b.bx - a.bx) * k;
    D.y = a.by + (b.by - a.by) * k;
    D.z = a.bz + (b.bz - a.bz) * k;
    this.ball.core.quaternion.set(a.q[0], a.q[1], a.q[2], a.q[3]).slerp(Q.set(b.q[0], b.q[1], b.q[2], b.q[3]), k);
    this.hotTo = a.hot;
    this.st.forEach((s, i) => {
      const x = a.ath[i];
      const y = b.ath[i];
      Object.assign(s, x);
      s.x += (y.x - x.x) * k;
      s.y += (y.y - x.y) * k;
      s.z += (y.z - x.z) * k;
      s.yaw += Math.atan2(Math.sin(y.yaw - x.yaw), Math.cos(y.yaw - x.yaw)) * k;
      if (y.anim === x.anim && y.at > x.at) s.at += (y.at - x.at) * k;
      s.fp = false;
    });
    this.ground.position.set(D.x, 0.014, D.z);
    this.ground.scale.setScalar(0.42 + D.y * 0.07);
  }

  /* ------------------------------ câmera ------------------------------ */
  private camera(m: Match, dt: number): void {
    const c = this.cam;
    const B = this.drawBall;
    const S = this.sideOf(m);
    const P = V;
    const L = V2;
    let fov = 56;
    let kp = 7;
    let kl = 8;
    const wide = this.w / Math.max(1, this.h);
    if (this.play) {
      // replay: lateral baixa, colada na rede, acompanhando a bola
      const s = this.play.side;
      P.set(s * 7.2, 1.9 + B.y * 0.12, B.z * 0.35 + 3.6 * (B.z > 0 ? 1 : -1) * 0.4);
      L.set(B.x * 0.75, 0.75 + B.y * 0.55, B.z * 0.8);
      fov = 46;
      kp = 3;
      kl = 7;
    } else if (this.o.me < 0 || this.mode === 'tv') {
      P.set(B.x * 0.16, 6.1, S * (WALL_Z + 0.2));
      L.set(B.x * 0.3, 0.9 + clamp(B.y - 3, 0, 5) * 0.3, S * 1.2);
      fov = 46;
      kp = 3.4;
      kl = 4.5;
    } else {
      const me = this.st[this.o.me];
      if (this.mode === 'fp') {
        const dx = B.x - me.x;
        const dz = B.z - me.z;
        const d = Math.max(0.6, Math.hypot(dx, dz));
        const live = m.phase === 'rally' || m.phase === 'point';
        const base = S > 0 ? 0 : Math.PI;
        let ty = live ? Math.atan2(-dx, -dz) : base;
        // não vira as costas para a rede
        let off = Math.atan2(Math.sin(ty - base), Math.cos(ty - base));
        off = clamp(off, -1.15, 1.15);
        ty = base + off;
        const tp = live ? clamp(Math.atan2(B.y - (me.y + 1.5), d) * 0.72, -0.6, 0.46) : 0.03;
        const e = this.snapCam ? 1 : damp(live ? 7 : 5, dt);
        this.fy += Math.atan2(Math.sin(ty - this.fy), Math.cos(ty - this.fy)) * e;
        this.fp += (tp - this.fp) * e;
        this.lookYaw *= Math.exp(-dt * 0.8);
        this.lookPitch *= Math.exp(-dt * 0.8);
        const y = this.fy + this.lookYaw;
        const pi = clamp(this.fp + this.lookPitch, -1.2, 1.2);
        c.position.set(me.x - Math.sin(y) * 0.06, me.y + 1.5, me.z - Math.cos(y) * 0.06);
        c.rotation.set(pi, y, 0, 'YXZ');
        this.fovTo(74, wide, dt);
        this.p.copy(c.position);
        this.snapCam = false;
        return;
      }
      // atrás do Bloop: perto o bastante para ver o corpo, alto o bastante para ver a queda da bola
      const zb = me.z * S;
      const behind = clamp(B.z * S - zb, 0, 3.4);
      const up = clamp(B.y - 3.2, 0, 4);
      const dist = 4.5 + behind * 0.85 + up * 0.42;
      const z = Math.min(zb + dist, 14.7);
      P.set(me.x * 0.82 + B.x * 0.08, 2.75 + up * 0.16 + behind * 0.12 + Math.max(0, zb + dist - 14.7) * 0.25, S * z);
      L.set(me.x * 0.55 + B.x * 0.24, 1.35 + up * 0.42 + me.y * 0.35, S * (zb - 4.2));
      fov = 55 + up * 1.6;
      kp = 6.5;
      kl = 7;
    }
    if (this.snapCam) {
      this.p.copy(P);
      this.l.copy(L);
      this.snapCam = false;
    } else {
      this.p.lerp(P, damp(kp, dt));
      this.l.lerp(L, damp(kl, dt));
    }
    c.position.copy(this.p);
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeA * Math.max(0, this.shakeT / 0.35);
      c.position.x += Math.sin(this.t * 71) * a;
      c.position.y += Math.sin(this.t * 83 + 1) * a;
      if (this.shakeT <= 0) this.shakeA = 0;
    }
    c.lookAt(this.l);
    this.fovTo(fov, wide, dt);
  }
  private fovNow = 56;
  private fovTo(f: number, wide: number, dt: number): void {
    // telas mais quadradas (tablet/retrato) abrem o ângulo vertical para não perder as laterais
    const want = wide < 1.6 ? Math.min(82, (2 * Math.atan(Math.tan((f * Math.PI) / 360) * (1.6 / Math.max(0.7, wide))) * 180) / Math.PI) : f;
    this.fovNow += (want - this.fovNow) * damp(5, dt);
    if (Math.abs(this.cam.fov - this.fovNow) > 0.02) {
      this.cam.fov = this.fovNow;
      this.cam.updateProjectionMatrix();
    }
  }
  private ribbon(): void {
    const D = this.drawBall;
    const T = this.tp;
    const jump = this.tn && Math.hypot(T[0] - D.x, T[1] - D.y, T[2] - D.z) > 2.6;
    if (jump) this.tn = 0;
    if (!this.tn || Math.hypot(T[0] - D.x, T[1] - D.y, T[2] - D.z) > 0.09) {
      T.copyWithin(3, 0, (TRAIL - 1) * 3);
      T[0] = D.x;
      T[1] = D.y;
      T[2] = D.z;
      if (!this.tn) for (let i = 1; i < TRAIL; i++) T.set([D.x, D.y, D.z], i * 3);
      this.tn = Math.min(TRAIL, this.tn + 1);
    }
    const a = this.trail.geometry.getAttribute('position') as THREE.BufferAttribute;
    const A = a.array as Float32Array;
    const c = this.cam.position;
    const r = this.o.ball.spec.r * (0.55 + this.hot * 0.45);
    for (let i = 0; i < TRAIL; i++) {
      const o = i * 3;
      const X = i ? T[o] : D.x;
      const Y = i ? T[o + 1] : D.y;
      const Z = i ? T[o + 2] : D.z;
      const j = Math.min(TRAIL - 1, i + 1) * 3;
      const h = Math.max(0, i - 1) * 3;
      let dx = T[h] - T[j];
      let dy = T[h + 1] - T[j + 1];
      let dz = T[h + 2] - T[j + 2];
      const vx = c.x - X;
      const vy = c.y - Y;
      const vz = c.z - Z;
      const nx = dy * vz - dz * vy;
      const ny = dz * vx - dx * vz;
      const nz = dx * vy - dy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      const w = (r * (1 - i / TRAIL)) / l;
      dx = nx * w;
      dy = ny * w;
      dz = nz * w;
      A[i * 6] = X + dx;
      A[i * 6 + 1] = Y + dy;
      A[i * 6 + 2] = Z + dz;
      A[i * 6 + 3] = X - dx;
      A[i * 6 + 4] = Y - dy;
      A[i * 6 + 5] = Z - dz;
    }
    a.needsUpdate = true;
  }
  resize(): void {
    const w = this.cv.clientWidth || this.o.root.clientWidth;
    const h = this.cv.clientHeight || this.o.root.clientHeight;
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.r.setSize(w, h, false);
    this.cam.aspect = w / Math.max(1, h);
    this.cam.updateProjectionMatrix();
  }
  frame(m: Match, dt: number): void {
    this.resize();
    if (!this.w || !this.h) return;
    this.t += dt;
    if (this.play) this.replayStep(dt);
    const D = this.drawBall;
    this.ball.obj.position.set(D.x, D.y, D.z);
    this.camera(m, dt);
    this.hot += (this.hotTo - this.hot) * damp(12, dt);
    (this.trail.material as THREE.ShaderMaterial).uniforms.h.value = this.hot;
    this.trail.visible = m.held < 0 || !!this.play;
    if (this.trail.visible) this.ribbon();
    else this.tn = 0;
    this.set.update(this.st, this.play ? dt * 0.5 : dt, this.cam.position, this.t);
    this.arena.excite = this.excite;
    this.arena.update(dt, this.t);
    this.air?.update(this.t, this.cam, this.h * this.r.getPixelRatio());
    this.fx.update(dt, this.cam.fov, this.h * this.r.getPixelRatio());
    this.look.setCamera(this.cam);
    this.look.update(dt);
    this.look.render();
  }
  /** posição de um atleta na tela em px (balões, etiquetas) */
  project(x: number, y: number, z: number): [number, number, boolean] {
    V.set(x, y, z).project(this.cam);
    return [((V.x + 1) / 2) * this.w, ((1 - V.y) / 2) * this.h, V.z < 1];
  }
  stats(): { dc: number; tri: number } {
    return { dc: this.r.info.render.calls, tri: this.r.info.render.triangles };
  }
  dispose(): void {
    this.play = null;
    this.air?.dispose();
    this.arena.dispose();
    this.set.dispose();
    this.ball.dispose();
    this.fx.dispose();
    this.look.dispose();
    for (const t of this.texs) t.dispose();
    for (const m of [this.ground, this.land, this.ring, this.mine, this.aim, this.aimR, this.trail]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.r.dispose();
    this.r.forceContextLoss();
    this.cv.remove();
  }
}
export { landing };
