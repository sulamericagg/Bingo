/* ============================================================
 *  VÔLEI BLOOP — casa do treinador (base da temporada). Uma planta aberta com 3 ambientes:
 *  sala azul (vestiário: uniforme e bolas) · salão (treinador, quadro tático, troféus, porta da quadra)
 *  · sala vermelha (treino de força) · porta do quintal (desafios).
 *  Anda-se com o direcional; cada ponto tem um balão grande: tocar nele leva o Bloop até lá e abre.
 * ============================================================ */
import * as THREE from 'three';
import { music, sfx } from '../../audio';
import { settingsFor, type Tier } from '../../core/quality';
import { t } from '../../i18n';
import { npcSpec, mySpec } from '../../3d/paper/paperAvatar';
import { ajudantesCount } from '../../ui/ajudantes';
import { bindButton, type BoundButton, FpsControls } from '../../ui/touch';
import { AthleteSet, type AthState, newAth } from './athlete';
import { floorTex, FLOORS, type FloorId } from './arena/floors';
import { createLook, glow, type Look, solid, textured } from './arena/look';
import { Kit, PROPS } from './arena/props';
import { venueById } from './arena/venues';
import { ballById, DIVS, divName, UNIFORMS, uniById } from './data';
import { esc } from './hud';
import { ic } from './icons';
import { drillHtml, nextHtml, openGym, openLocker, trophyHtml } from './panels';
import { mountRank } from './rank';
import { rival, seasonLen, seasonVenue, type VSave } from './save';
import type { DrillId } from './training';
import { BallMesh } from './view';

interface Station {
  id: string;
  x: number;
  z: number;
  /** altura do balão */
  y: number;
  icon: string;
  label: string;
  open: () => void;
}
interface Box {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}
export interface HouseOpts {
  root: HTMLElement;
  tier: Tier;
  save: VSave;
  fresh: boolean;
  name: string;
  onSave: () => void;
  onPlay: () => void;
  onDrill: (d: DrillId) => void;
  onPause: () => void;
}
const W = 12.4; // meia largura
const D0 = -4.4;
const D1 = 4.2;
const IN = 4.3; // paredes internas
/** HUD mínimo com o mesmo contrato de painel do HUD da partida */
class HouseHud {
  readonly el = document.createElement('div');
  readonly layer: HTMLDivElement;
  overlay: HTMLDivElement | null = null;
  constructor(root: HTMLElement) {
    this.el.className = 'vb-hud';
    this.el.innerHTML = `<div class="vb-layer"></div><button class="vb-ib p" data-a="pause" aria-label="${esc(t('volei.pause', 'Pausa'))}">${ic('pause', 28)}</button>`;
    root.appendChild(this.el);
    this.layer = this.el.querySelector('.vb-layer') as HTMLDivElement;
  }
  panel(html: string): HTMLDivElement {
    this.closePanel();
    const o = document.createElement('div');
    o.className = 'vb-ov vb-panel';
    o.setAttribute('data-touch-ignore', '');
    o.innerHTML = `<div class="vb-card">${html}</div>`;
    this.el.appendChild(o);
    this.el.classList.add('vb-modal');
    this.overlay = o;
    return o;
  }
  closePanel(): void {
    this.overlay?.remove();
    this.overlay = null;
    this.el.classList.remove('vb-modal');
  }
}
const CSS = `
.vb-hub{position:absolute;left:0;top:0;display:flex;align-items:center;gap:6px;height:46px;border-radius:24px;padding:0 14px 0 6px!important;background:linear-gradient(#fff,#e6dcff);box-shadow:0 3px 0 #5a3ab0,0 6px 12px rgba(0,0,0,.25);font-weight:800;font-size:15px;white-space:nowrap;z-index:2;will-change:transform}
.vb-hub.go{background:linear-gradient(#8af0a8,#3ac468);box-shadow:0 3px 0 #1c7a3c,0 6px 12px rgba(0,0,0,.25)}
.vb-hub.near{outline:4px solid #ffd34a}
.vb-hub:after{content:'';position:absolute;left:50%;bottom:-9px;margin-left:-7px;border:7px solid transparent;border-top-color:#e6dcff;border-bottom:0}
.vb-hub.go:after{border-top-color:#3ac468}
.vb-modal .vb-hub,.vb-modal .vb-say{visibility:hidden}
.vb-top{position:absolute;top:calc(var(--st) + 8px);left:50%;transform:translateX(-50%);display:flex;gap:8px;align-items:center;z-index:3}
.vb-say{position:absolute;left:50%;bottom:calc(var(--sb) + 14px);transform:translateX(-50%);max-width:min(66vw,520px);display:flex;gap:10px;align-items:center;background:#fff;border:3px solid #2a1650;border-radius:20px;padding:7px 16px 7px 9px;font-weight:800;font-size:16px;line-height:1.2;z-index:2;box-shadow:0 4px 0 rgba(42,22,80,.6)}
`;
export class House {
  readonly hud: HouseHud;
  paused = false;
  private r: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(44, 2, 0.1, 200);
  private look: Look;
  private set: AthleteSet;
  private st: AthState[];
  private ctl: FpsControls;
  private own: { dispose(): void }[] = [];
  private walls: Box[] = [];
  private sts: Station[] = [];
  private btn: { el: HTMLElement; s: Station; b: BoundButton }[] = [];
  private pb: BoundButton;
  private raf = 0;
  private last = performance.now();
  private dead = false;
  private go: Station | null = null;
  private goT = 0;
  private t = 0;
  private step = 0;
  private ball: BallMesh;
  private cp = new THREE.Vector3(0, 6.4, 9.5);
  private w = 0;
  private h = 0;
  private topEl: HTMLElement;
  private sayEl: HTMLElement;
  private near: Station | null = null;
  private armed: Station | null = null;
  constructor(readonly o: HouseOpts) {
    if (!document.getElementById('vb-hcss')) {
      const s = document.createElement('style');
      s.id = 'vb-hcss';
      s.textContent = CSS;
      document.head.appendChild(s);
    }
    const { root, tier, save } = o;
    const cv = document.createElement('canvas');
    cv.className = 'vb-cv';
    root.appendChild(cv);
    const q = settingsFor(tier);
    const r = (this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: q.antialias, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pr3d));
    r.shadowMap.enabled = q.shadows;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.look = createLook(r, this.scene, this.cam, { tier, hour: 10, weather: 'indoor', ground: '#d8a870', indoor: '#ffe6bc' });
    this.build(tier);
    const u = uniById(save.uni);
    this.set = new AthleteSet(
      [
        { spec: mySpec(), uni: u, num: save.num },
        { spec: npcSpec('#8a5ae0', '#ffffff', { head: 'h_none', eyes: 'e_cute' }), uni: { a: '#ff8a2a', b: '#ffffff', pat: 'stripes' }, num: 0 },
      ],
      { aa: tier >= 2, shadows: q.shadows },
    );
    this.set.light.copy(this.look.paper);
    this.scene.add(this.set.obj);
    this.st = [newAth(), newAth()];
    Object.assign(this.st[0], { x: 0.4, z: 2.8, yaw: 0 });
    Object.assign(this.st[1], { x: -1.9, z: -2.5, yaw: Math.PI });
    this.ball = new BallMesh(ballById(save.ball), tier);
    this.ball.obj.position.set(-2.55, 0.2, -1.95);
    this.scene.add(this.ball.obj);
    this.hud = new HouseHud(root);
    this.pb = bindButton(this.hud.el.querySelector('[data-a=pause]') as HTMLElement, { onPress: () => o.onPause() });
    this.ctl = new FpsControls(this.hud.layer, { joystick: { zoneWidth: 0.5, zoneTop: 0.3 } });
    this.topEl = document.createElement('div');
    this.topEl.className = 'vb-top';
    this.sayEl = document.createElement('div');
    this.sayEl.className = 'vb-say';
    this.hud.el.append(this.topEl, this.sayEl);
    this.sts = [
      { id: 'uni', x: -8.9, z: -2.9, y: 2.5, icon: 'shirt', label: t('volei.lk.uni', 'Uniforme'), open: () => openLocker(this.hud, save, 'uni', this.close, this.wear) },
      { id: 'ball', x: -6.2, z: 1.7, y: 1.5, icon: 'ball', label: t('volei.lk.ball', 'Bolas'), open: () => openLocker(this.hud, save, 'ball', this.close, this.wear) },
      { id: 'cup', x: -3.4, z: -2.9, y: 2.7, icon: 'trophy', label: t('volei.shelf', 'Troféus'), open: () => this.cups() },
      { id: 'play', x: 1.3, z: -3, y: 2.9, icon: 'table', label: t('volei.goPlay', 'Entrar em quadra!'), open: () => this.board() },
      { id: 'gym', x: 8, z: -2.2, y: 2.3, icon: 'power', label: t('volei.gym', 'Treino de força'), open: () => openGym(this.hud, save, this.close, this.wear) },
      { id: 'yard', x: 10.9, z: 1.4, y: 2.5, icon: 'target', label: t('volei.train', 'Treino'), open: () => this.drills() },
    ];
    for (const s of this.sts) {
      const b = document.createElement('button');
      b.className = 'vb-hub' + (s.id === 'play' ? ' go' : '');
      b.innerHTML = `${ic(s.icon, 34)}${esc(s.label)}`;
      this.hud.el.appendChild(b);
      this.btn.push({ el: b, s, b: bindButton(b, { onPress: () => this.walkTo(s) }) });
    }
    this.top();
    this.say();
    music.play('voleiCasa');
    sfx.play('volei.door');
    this.raf = requestAnimationFrame(this.loop);
  }
  /* ------------------------------ cenário ------------------------------ */
  private build(tier: Tier): void {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const k = new Kit(tier === 0 ? 0 : tier === 1 ? 1 : 2, rnd);
    const size = tier === 0 ? 256 : 512;
    const floor = (x0: number, x1: number, z0: number, z1: number, f: FloorId, c: string, y = 0) => {
      const T = floorTex(f, size);
      const def = FLOORS[f];
      const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2);
      g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
      const p = g.getAttribute('position');
      const uv = g.getAttribute('uv');
      for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / def.m, p.getZ(i) / def.m);
      const m = new THREE.Mesh(g, textured(tier, T.map, T.normal, c, def.rough, def.nrm));
      m.receiveShadow = tier === 3;
      this.scene.add(m);
      this.own.push(g, m.material as THREE.Material);
    };
    floor(-W, -IN, D0, D1, 'carpet', '#6aa0e8');
    floor(-IN, IN, D0, D1, 'wood', '#eab070');
    floor(IN, W, D0, D1, 'carpet', '#e87a78');
    floor(-2.2, 2.6, -1.2, 2.6, 'carpet', '#fff0c8', 0.012);
    // paredes: fundo, laterais, divisórias com vão; a da frente fica aberta para a câmera
    const H = 3.3;
    const wall = (x0: number, x1: number, z: number, c: string, low: string) => {
      k.box(x1 - x0, H, 0.24, (x0 + x1) / 2, 0, z, c).box(x1 - x0, 0.9, 0.3, (x0 + x1) / 2, 0, z, low).box(x1 - x0, 0.1, 0.36, (x0 + x1) / 2, 0.9, z, '#fff6e4').box(x1 - x0, 0.14, 0.34, (x0 + x1) / 2, H, z, '#fff6e4');
    };
    wall(-W, -IN, D0, '#a8ccf8', '#3a78d8');
    wall(-IN, IN, D0, '#ffe2b0', '#c88a4a');
    wall(IN, W, D0, '#ffb8b0', '#d8443e');
    const side = (x: number, z0: number, z1: number, c: string, low: string) => {
      const d = z1 - z0;
      const z = (z0 + z1) / 2;
      k.box(0.24, H, d, x, 0, z, c).box(0.3, 0.9, d, x, 0, z, low).box(0.36, 0.1, d, x, 0.9, z, '#fff6e4').box(0.34, 0.14, d, x, H, z, '#fff6e4');
      this.walls.push({ x0: x - 0.15, x1: x + 0.15, z0, z1 });
    };
    side(-W, D0, D1, '#98bff0', '#3a78d8');
    side(W, D0, 0.3, '#f8a8a0', '#d8443e');
    side(W, 2.5, D1, '#f8a8a0', '#d8443e');
    side(-IN, D0, -0.7, '#ffe2b0', '#c88a4a');
    side(IN, D0, -0.7, '#ffe2b0', '#c88a4a');
    // batentes dos vãos e mureta baixa na frente
    for (const s of [-1, 1]) k.box(0.4, H, 0.3, s * IN, 0, -0.7, '#fff6e4').box(0.3, 0.42, D1 - 2.2, s * IN, 0, (D1 + 2.2) / 2, '#c88a4a').box(0.36, 0.08, D1 - 2.2, s * IN, 0.42, (D1 + 2.2) / 2, '#fff6e4');
    for (const s of [-1, 1]) this.walls.push({ x0: s * IN - 0.18, x1: s * IN + 0.18, z0: 2.2, z1: D1 });
    k.box(W * 2, 0.3, 0.2, 0, 0, D1 + 0.1, '#c88a4a');
    const solidBox = (x0: number, z0: number, x1: number, z1: number) => this.walls.push({ x0, z0, x1, z1 });
    const put = (n: string, x: number, z: number, ry = 0, s = 1, y = 0, c?: string, c2?: string) => {
      k.lit(false).at(x, z, ry, s, y);
      PROPS[n](k, c, c2);
      k.lit(false).at(0, 0);
    };
    // --- sala azul: armários, banco, cabides com camisas, cesto de bolas
    for (let i = 0; i < 6; i++) {
      const x = -11.4 + i * 1.02;
      k.box(0.94, 2.2, 0.6, x, 0, D0 + 0.5, i % 2 ? '#2f6ad0' : '#4a8af0').box(0.8, 1.94, 0.06, x, 0.12, D0 + 0.82, i % 2 ? '#5a9af8' : '#7ab4ff');
      for (let j = 0; j < 3; j++) k.box(0.42, 0.035, 0.03, x, 1.66 + j * 0.1, D0 + 0.86, '#1e4a98');
      k.box(0.06, 0.2, 0.05, x + 0.28, 0.95, D0 + 0.87, '#ffd34a').lit(true).box(0.26, 0.16, 0.02, x, 1.36, D0 + 0.87, '#ffffff').lit(false);
    }
    solidBox(-12.1, D0, -5.7, D0 + 0.85);
    k.box(3.6, 0.12, 0.7, -8.8, 0.46, 0.2, '#e8b070').box(0.14, 0.46, 0.6, -10.2, 0, 0.2, '#5a6070').box(0.14, 0.46, 0.6, -7.4, 0, 0.2, '#5a6070');
    solidBox(-10.7, -0.2, -6.9, 0.6);
    // arara de camisas
    k.box(0.08, 1.7, 0.08, -11.8, 0, 1.2, '#8a94a8').box(0.08, 1.7, 0.08, -11.8, 0, 3.4, '#8a94a8').box(0.08, 0.08, 2.3, -11.8, 1.68, 2.3, '#8a94a8');
    UNIFORMS.slice(0, 6).forEach((u, i) => k.box(0.2, 0.62, 0.3, -11.8, 1, 1.4 + i * 0.36, u.a).box(0.22, 0.14, 0.32, -11.8, 1.24, 1.4 + i * 0.36, u.b));
    solidBox(-12.2, 1, -11.3, 3.6);
    // cesto de bolas
    k.cyl(0.66, 0.54, 0.7, -6.2, 0, 0.95 + 1.9, '#c8d4e8', 12).tor(0.66, 0.05, -6.2, 0.7, 2.85, '#ffffff', Math.PI / 2, 16);
    for (const [bx, by, bz, c] of [[-6.4, 0.82, 2.7, '#ffd34a'], [-5.98, 0.84, 2.75, '#ff6a4a'], [-6.2, 0.84, 3.1, '#5ac8f0'], [-6.2, 1.12, 2.86, '#ff8ac0']] as const) k.sph(0.25, bx, by, bz, c, 1, 1, 1, 12);
    solidBox(-6.9, 2.2, -5.5, 3.5);
    // --- salão: estante de troféus, quadro tático, porta da quadra, sofá, janela, plantas
    k.box(1.7, 2.3, 0.4, -3.3, 0, D0 + 0.36, '#a8683a');
    for (let j = 0; j < 3; j++) k.box(1.5, 0.6, 0.12, -3.3, 0.2 + j * 0.7, D0 + 0.52, '#6a3a20').box(1.62, 0.07, 0.44, -3.3, 0.14 + j * 0.7, D0 + 0.4, '#c88a50');
    DIVS.forEach((d, i) => {
      const x = -3.82 + (i % 3) * 0.52;
      const y = 0.22 + Math.floor(i / 3) * 0.7;
      if (this.o.save.trophies[i]) k.lit(true).cyl(0.16, 0.07, 0.22, x, y + 0.2, D0 + 0.6, '#ffd34a', 10).cyl(0.04, 0.04, 0.12, x, y + 0.08, D0 + 0.6, '#ffb42a', 6).cyl(0.13, 0.15, 0.09, x, y, D0 + 0.6, d.color, 10).lit(false);
      else k.box(0.26, 0.05, 0.16, x, y, D0 + 0.6, '#8a5230');
    });
    solidBox(-4.3, D0, -2.3, D0 + 0.75);
    this.board3d(tier);
    // porta dupla da quadra: luz do lado de fora
    k.box(2.3, 2.7, 0.2, 3, 0, D0 + 0.08, '#fff6e4').lit(true).box(1.9, 2.45, 0.06, 3, 0, D0 + 0.18, '#bff4ff').box(1.9, 0.9, 0.07, 3, 0, D0 + 0.18, '#ffe08a').lit(false);
    for (const s of [-1, 1]) k.box(0.95, 2.45, 0.07, 3 + s * 1.32, 0, D0 + 0.55, '#e8603a', s * 1.05).box(0.6, 0.7, 0.09, 3 + s * 1.32, 1.4, D0 + 0.55, '#ffe9a8', s * 1.05);
    k.lit(true).box(1.5, 0.3, 0.1, 3, 2.86, D0 + 0.2, '#3ac468').lit(false);
    // sofá e mesinha, planta, cabide
    k.box(2.2, 0.46, 0.95, -2.9, 0, 3.5, '#4aa88a').box(2.2, 0.95, 0.28, -2.9, 0, 3.98, '#3a9078').box(0.3, 0.68, 0.95, -4, 0, 3.5, '#3a9078').box(0.3, 0.68, 0.95, -1.8, 0, 3.5, '#3a9078').box(0.8, 0.16, 0.7, -3.4, 0.46, 3.45, '#6ac8a8').box(0.8, 0.16, 0.7, -2.4, 0.46, 3.45, '#6ac8a8');
    solidBox(-4.3, 3, -1.6, D1);
    put('flowers', 3.9, 3.7, 0, 0.7);
    k.cyl(0.3, 0.22, 0.5, 3.75, 0, 1.2 + 2.2, '#d8683a', 10).sph(0.5, 3.75, 1.05, 3.4, '#5ab04a', 1, 1.2, 1, 9).sph(0.34, 3.55, 1.5, 3.4, '#6ac858', 1, 1, 1, 8);
    solidBox(3.3, 3, 4.2, 4);
    // --- sala vermelha: esteira, halteres, elástico, espaldar, colchão e porta do quintal
    for (let i = 0; i < 5; i++) k.box(0.08, 2.5, 0.12, 5.2 + i * 0.7, 0, D0 + 0.3, '#c8843a');
    for (let j = 0; j < 8; j++) k.box(2.9, 0.06, 0.08, 6.6, 0.3 + j * 0.3, D0 + 0.42, '#e8b878');
    solidBox(4.6, D0, 8.2, D0 + 0.6);
    k.box(1, 0.2, 2.1, 9.4, 0, -2.6, '#3a3f58').box(0.8, 0.05, 1.9, 9.4, 0.2, -2.6, '#1e2236').box(0.08, 1.2, 0.08, 8.95, 0.2, -3.5, '#c8d0e0').box(0.08, 1.2, 0.08, 9.85, 0.2, -3.5, '#c8d0e0').box(1, 0.4, 0.14, 9.4, 1.3, -3.5, '#3a3f58').lit(true).box(0.7, 0.24, 0.02, 9.4, 1.38, -3.42, '#7cf0a8').lit(false);
    solidBox(8.7, -3.8, 10.1, -1.4);
    k.box(1.7, 0.7, 0.5, 11.3, 0, -3.5, '#5a6070');
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) k.sph(0.15, 10.75 + i * 0.38, 0.86, -3.5 + s * 0.16, ['#ff5a5a', '#ffd34a', '#5ac8f0', '#8ae06a'][i], 1, 1, 0.8, 8);
    solidBox(10.4, D0, 12.2, -3.1);
    k.box(2, 0.22, 1.5, 6.4, 0, 2.6, '#3a7ac8').box(2, 0.22, 1.5, 6.45, 0.23, 2.6, '#ffd34a');
    solidBox(5.3, 1.7, 7.5, 3.5);
    k.sph(0.55, 8.7, 0.55, 3.2, '#ff8ac0', 1, 1, 1, 14);
    solidBox(8.1, 2.6, 9.3, 3.8);
    // porta do quintal na parede direita
    k.lit(true).box(0.06, 2.3, 2, W + 0.02, 0, 1.4, '#bff0a8').lit(false).box(0.4, 2.45, 0.14, W, 0, 0.35, '#fff6e4').box(0.4, 2.45, 0.14, W, 0, 2.45, '#fff6e4').box(0.4, 0.14, 2.24, W, 2.45, 1.4, '#fff6e4').box(0.3, 0.75, 2.2, W, 2.58, 1.4, '#f8a8a0');
    solidBox(W - 0.1, 0.3, W + 0.2, 2.5);
    // quadros, bandeirinhas e luminárias
    for (const [x, z, c] of [[-8.6, D0, '#ffd34a'], [6.6, D0, '#ffe9a8'], [-0.6, D0, '#ff8a5a']] as const) if (x !== -0.6) k.lit(true).box(1.5, 0.05, 0.05, x, 3.02, z + 0.24, c).lit(false);
    for (let i = 0; i < 16; i++) k.box(0.22, 0.24, 0.02, -W + 0.8 + i * 0.52, 2.72 - Math.sin(((i % 8) / 7) * Math.PI) * 0.14, D0 + 0.16, ['#ff5a7a', '#ffd34a', '#5ac8f0', '#8ae06a'][i % 4], 0, 0, Math.PI / 4);
    for (const x of [-8.3, 0.2, 8.3]) k.cyl(0.03, 0.03, 0.5, x, 3.4, 0, '#6a5a50', 5).lit(true).sph(0.24, x, 3.3, 0, '#fff2c0', 1, 0.8, 1, 10).lit(false);
    const g1 = k.g.build();
    const m1 = solid(tier);
    const a = new THREE.Mesh(g1, m1);
    a.castShadow = a.receiveShadow = tier === 3;
    const g2 = k.l.build();
    const m2 = glow();
    this.scene.add(a, new THREE.Mesh(g2, m2));
    this.own.push(g1, m1, g2, m2);
  }
  /** quadro tático: desenho com a próxima partida */
  private board3d(tier: Tier): void {
    const s = this.o.save;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 340;
    const x = c.getContext('2d')!;
    x.fillStyle = '#a8683a';
    x.fillRect(0, 0, 512, 340);
    x.fillStyle = '#2a7a5a';
    x.fillRect(14, 14, 484, 312);
    x.strokeStyle = '#ffffff';
    x.lineWidth = 5;
    x.strokeRect(40, 86, 280, 216);
    x.beginPath();
    x.moveTo(180, 86);
    x.lineTo(180, 302);
    x.stroke();
    x.lineWidth = 3;
    x.setLineDash([9, 8]);
    x.strokeStyle = '#ffe08a';
    x.beginPath();
    x.moveTo(86, 240);
    x.quadraticCurveTo(150, 60, 260, 150);
    x.stroke();
    x.setLineDash([]);
    x.font = '900 38px "Lilita One",system-ui,sans-serif';
    x.textAlign = 'center';
    x.fillStyle = '#ff9a8a';
    for (const [X, Y] of [[250, 160], [280, 250]]) x.fillText('✕', X, Y);
    x.strokeStyle = '#8ae0ff';
    x.lineWidth = 6;
    for (const [X, Y] of [[86, 246], [140, 160]]) {
      x.beginPath();
      x.arc(X, Y, 15, 0, 7);
      x.stroke();
    }
    x.fillStyle = '#fff';
    x.font = '900 34px "Lilita One",system-ui,sans-serif';
    x.fillText(divName(s.div), 256, 62);
    const f = rival(s);
    x.fillStyle = f.uni.a;
    x.fillRect(346, 100, 132, 78);
    x.fillStyle = f.uni.b;
    x.fillRect(346, 126, 132, 24);
    x.fillStyle = '#fff';
    x.font = '800 23px system-ui,sans-serif';
    x.fillText(f.name, 412, 212, 136);
    x.fillText(`${s.round + 1}/5`, 412, 252);
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    tx.anisotropy = tier >= 2 ? 4 : 1;
    const g = new THREE.PlaneGeometry(2.9, 1.92);
    const m = new THREE.MeshBasicMaterial({ map: tx });
    const e = new THREE.Mesh(g, m);
    e.position.set(-0.1, 1.85, D0 + 0.2);
    this.scene.add(e);
    this.own.push(tx, g, m);
  }
  /* ------------------------------ interação ------------------------------ */
  private top(): void {
    const s = this.o.save;
    this.topEl.innerHTML = `<div class="vb-stat">${ic('trophy', 26)}${esc(this.o.name)} · ${esc(divName(s.div))}</div><div class="vb-stat">${ic('medal', 26)}${s.medals}</div>`;
  }
  private say(): void {
    const s = this.o.save;
    const f = rival(s);
    const text =
      this.o.fresh || !s.st.games
        ? t('volei.c.hello', 'Bem-vindo ao time! Toque em "Entrar em quadra" para o primeiro jogo.')
        : s.round === 4
          ? t('volei.c.final', 'Última rodada contra {f}. Capricha!', { f: f.name })
          : t('volei.c.next', 'Próximo jogo: {f}. Vista o uniforme e bora!', { f: f.name });
    this.sayEl.innerHTML = `${ic('whistle', 38)}<div>${esc(text)}</div>`;
  }
  private walkTo(s: Station): void {
    if (this.hud.overlay || this.paused) return;
    sfx.play('volei.click');
    this.go = s;
    this.goT = 0;
  }
  private open(s: Station): void {
    this.go = null;
    this.armed = s;
    this.ctl.show(false);
    s.open();
  }
  private close = (): void => {
    this.hud.closePanel();
    if (!this.paused) this.ctl.show(true);
    this.top();
  };
  private wear = (): void => {
    const s = this.o.save;
    this.set.repaint(0, { spec: mySpec(), uni: uniById(s.uni), num: s.num });
    const p = this.ball.obj.position.clone();
    this.ball.dispose();
    this.ball = new BallMesh(ballById(s.ball), this.o.tier);
    this.ball.obj.position.copy(p);
    this.scene.add(this.ball.obj);
    this.st[0].anim = 'joy';
    this.st[0].at = 0;
    this.top();
    this.o.onSave();
  };
  private html(h: string): HTMLDivElement {
    const d = this.hud.panel(h);
    d.querySelector('[data-a=close]')?.addEventListener('click', () => (sfx.play('volei.click'), this.close()));
    return d;
  }
  private board(): void {
    const s = this.o.save;
    const len = seasonLen(s);
    const d = this.html(nextHtml(s, this.o.name, rival(s).name, venueById(seasonVenue(s)).name, 1 + ajudantesCount('volei', 5), len.to, len.sets));
    d.querySelector('[data-a=play]')!.addEventListener('click', () => (sfx.play('volei.door'), this.o.onPlay()));
  }
  private cups(): void {
    const d = this.html(trophyHtml(this.o.save));
    d.querySelector('[data-a=rank]')!.addEventListener('click', () => {
      sfx.play('volei.click');
      const p = this.html(`<h2>${ic('table', 32)}${esc(t('volei.rk', 'Ranking'))}</h2><div data-rk style="width:min(440px,80vw)"></div><div class="vb-row"><button class="vb-b g" data-a="close">${ic('check', 24)}${esc(t('volei.ok', 'Certo!'))}</button></div>`);
      mountRank(p.querySelector('[data-rk]') as HTMLElement);
    });
  }
  private drills(): void {
    const d = this.html(drillHtml(this.o.save));
    d.querySelectorAll<HTMLElement>('[data-d]').forEach((b) => b.addEventListener('click', () => (sfx.play('volei.door'), this.o.onDrill(b.dataset.d as DrillId))));
  }
  /** botão voltar: fecha painel aberto */
  back(): boolean {
    if (!this.hud.overlay) return false;
    this.close();
    return true;
  }
  setPaused(p: boolean): void {
    this.paused = p;
    this.ctl.show(!p && !this.hud.overlay);
    this.last = performance.now();
  }
  /* ------------------------------ laço ------------------------------ */
  private loop = (now: number): void => {
    if (this.dead) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.paused) return;
    this.frame(dt);
  };
  private walk(dt: number): void {
    const p = this.st[0];
    let [mx, my] = this.hud.overlay ? [0, 0] : this.ctl.dir();
    if (Math.hypot(mx, my) > 0.15) this.go = null;
    const g = this.go;
    if (g) {
      this.goT += dt;
      // contorna as divisórias pelo vão (z ≈ 0,75)
      const room = (x: number) => (x < -IN ? 0 : x > IN ? 2 : 1);
      let tx = g.x;
      let tz = g.z;
      if (room(p.x) !== room(g.x)) {
        const s = room(g.x) > room(p.x) ? 1 : -1;
        const wx = room(p.x) === 1 ? s * IN : room(p.x) === 0 ? -IN : IN;
        tz = 1.1;
        tx = Math.abs(p.z - 1.1) > 0.35 && Math.abs(p.x - wx) < 1.2 ? p.x - s * 0.02 : wx + s * 0.7;
      } else if (g.id === 'uni' && p.z > -0.4 && p.x > -11.2 && p.x < -6.4) {
        // passa por fora do banco
        tx = -5.6;
        tz = p.x > -6.2 ? -1.2 : p.z;
      }
      const dx = tx - p.x;
      const dz = tz - p.z;
      const d = Math.hypot(dx, dz);
      if (Math.hypot(g.x - p.x, g.z - p.z) < 0.3 || this.goT > 4.5) return this.open(g);
      mx = dx / (d || 1);
      my = -dz / (d || 1);
    }
    const l = Math.hypot(mx, my);
    const sp = 4.6;
    const k = l > 0.12 ? Math.min(1, dt * 14) : Math.min(1, dt * 26);
    p.vx += ((l > 0.12 ? mx * sp : 0) - p.vx) * k;
    p.vz += ((l > 0.12 ? -my * sp : 0) - p.vz) * k;
    if (Math.hypot(p.vx, p.vz) < 0.06) p.vx = p.vz = 0;
    let x = p.x + p.vx * dt;
    let z = p.z + p.vz * dt;
    const R = 0.34;
    for (const w of this.walls) {
      const cx = Math.max(w.x0, Math.min(w.x1, x));
      const cz = Math.max(w.z0, Math.min(w.z1, z));
      const dx = x - cx;
      const dz = z - cz;
      const d = Math.hypot(dx, dz);
      if (d >= R) continue;
      if (d > 1e-4) {
        x = cx + (dx / d) * R;
        z = cz + (dz / d) * R;
      } else {
        // dentro: sai pelo lado mais perto
        const o = [x - w.x0, w.x1 - x, z - w.z0, w.z1 - z];
        const i = o.indexOf(Math.min(...o));
        if (i === 0) x = w.x0 - R;
        else if (i === 1) x = w.x1 + R;
        else if (i === 2) z = w.z0 - R;
        else z = w.z1 + R;
      }
    }
    x = Math.max(-W + 0.5, Math.min(W - 0.5, x));
    z = Math.max(D0 + 0.55, Math.min(D1 - 0.3, z));
    p.vx = dt ? (x - p.x) / dt : 0;
    p.vz = dt ? (z - p.z) / dt : 0;
    p.x = x;
    p.z = z;
    const v = Math.hypot(p.vx, p.vz);
    if (v > 0.5) {
      const w = Math.atan2(-p.vx, -p.vz);
      p.yaw += Math.atan2(Math.sin(w - p.yaw), Math.cos(w - p.yaw)) * Math.min(1, dt * 16);
      this.step += v * dt;
      if (this.step > 0.9) {
        this.step = 0;
        sfx.play(Math.abs(x) > IN ? 'volei.stepSoft' : 'volei.stepHard', { db: -7 });
      }
    }
    p.at += dt;
    if (p.anim === 'joy' && p.at > 1.1) p.anim = 'none';
    // chegar perto de um ponto abre sozinho? não: só acende o balão (quem decide é a criança)
    this.near = this.sts.find((s) => Math.hypot(s.x - x, s.z - z) < 1.15) ?? null;
    if (!this.near) this.armed = null;
    if (this.near && this.near !== this.armed && (this.ctl.key('Space') || this.ctl.key('Enter') || this.ctl.key('KeyJ')) && !this.hud.overlay) this.open(this.near);
  }
  frame(dt: number): void {
    this.t += dt;
    const { r, cam } = this;
    const cv = r.domElement;
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    if (!w || !h) return;
    if (w !== this.w || h !== this.h) {
      this.w = w;
      this.h = h;
      r.setSize(w, h, false);
      cam.aspect = w / h;
      cam.fov = w / h < 1.4 ? 58 : 42;
      cam.updateProjectionMatrix();
    }
    this.walk(dt);
    const p = this.st[0];
    const c = this.st[1];
    // treinador: olha para a criança, balança e comemora de vez em quando
    c.yaw += Math.atan2(Math.sin(Math.atan2(-(p.x - c.x), -(p.z - c.z)) - c.yaw), Math.cos(Math.atan2(-(p.x - c.x), -(p.z - c.z)) - c.yaw)) * Math.min(1, dt * 5);
    c.at += dt;
    if (this.t % 9 < 0.05 && c.anim === 'none') (c.anim = 'joy'), (c.at = 0);
    if (c.anim === 'joy' && c.at > 1.2) c.anim = 'none';
    for (const s of this.st) (s.bx = s === p ? c.x : p.x), (s.bz = s === p ? c.z : p.z), (s.by = 1.2);
    const k = 1 - Math.exp(-dt * 4.5);
    this.cp.x += (Math.max(-8, Math.min(8, p.x * 0.86)) - this.cp.x) * k;
    this.cp.z += (8.6 + p.z * 0.28 - this.cp.z) * k;
    this.cp.y += (4.9 + p.z * 0.1 - this.cp.y) * k;
    cam.position.copy(this.cp);
    cam.lookAt(this.cp.x * 0.98, 1.15, -1.2);
    this.set.update(this.st, dt, cam.position, this.t);
    this.look.update(dt);
    this.look.render();
    // balões
    for (const b of this.btn) {
      V.set(b.s.x, b.s.y, b.s.z - 0.6).project(cam);
      const bw = b.el.offsetWidth;
      const x = ((V.x + 1) / 2) * w;
      const y = ((1 - V.y) / 2) * h;
      const vis = x > -bw * 0.2 && x < w + bw * 0.2;
      b.el.style.opacity = vis ? '1' : '0';
      b.el.style.pointerEvents = vis ? '' : 'none';
      b.el.style.transform = `translate(${Math.round(Math.max(8, Math.min(w - bw - 8, x - bw / 2)))}px,${Math.round(Math.max(64, y - 46))}px)`;
      b.el.classList.toggle('near', b.s === this.near);
    }
  }
  stats(): { dc: number; tri: number } {
    return { dc: this.r.info.render.calls, tri: this.r.info.render.triangles };
  }
  dispose(): void {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.ctl.dispose();
    this.pb.destroy();
    for (const b of this.btn) b.b.destroy();
    this.hud.el.remove();
    this.set.dispose();
    this.ball.dispose();
    this.look.dispose();
    for (const d of this.own) d.dispose();
    this.r.dispose();
    this.r.forceContextLoss();
    this.r.domElement.remove();
  }
}
const V = new THREE.Vector3();
