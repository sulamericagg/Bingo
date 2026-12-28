/* ============================================================
 *  MONTAR MÁQUINAS — modo de montar em 3D (dedo, mouse e controle).
 *   dedo    toque na peça da bandeja e toque na máquina = gruda; arrastar da bandeja também vale;
 *           arrastar no vazio gira a câmera; dois dedos aproximam e empurram a vista
 *   mouse   a sombra acompanha o ponteiro; botão direito gira; roda aproxima; R G T Z X F teclas
 *   controle  cursor na tela (src/ui/input), analógico direito gira, LB/RB trocam a peça
 *  O encaixe procura sozinho o lugar válido mais perto do toque. O jogo entra por `EditorHost`
 *  (preço, peças liberadas, sons, fala): o módulo não conhece jogo nenhum. Guia: docs/MONTAR.md.
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../i18n';
import { tap as buzz } from '../../core/haptics';
import { bindButton } from '../../ui/touch';
import { ensureHudDefs, H3I } from '../../ui/hud3d';
import { padStick } from '../../ui/input/state';
import { solidMat } from '../model/mats';
import './builder.css';
import { ANY, bodyOn, check, cloneDesign, def, Grid, link, newDesign, pack, place, removeAt, sizeOf, snap, twin, unpack, upDir, mirrorPart, type Design, type Part, type Why } from './design';
import { CHANNEL } from './draw';
import { apply, spin, turnX, turnY } from './grid';
import { MI, type MIcon } from './icons';
import { MachineView, partObject } from './mesh';
import { isActor, isJoint, kind, PAINT, PARTS, U, type PartCat } from './parts';
import { READY, ready } from './ready';
import { analyze, canDrive, centre, qOf, type Spec, type Warn } from './spec';
import { thumb } from './thumbs';

export interface BillItem {
  icon: string;
  need: number;
  ok: boolean;
}
export interface EditorHost {
  /** preço do projeto (null = de graça) */
  bill?(d: Design): { ok: boolean; items: BillItem[] } | null;
  /** peça liberada? (false = cadeado) */
  allowed?(k: number): boolean;
  /** projetos prontos liberados */
  allowedReady?(id: string): boolean;
  saved(): Design[];
  save(d: Design): void;
  forget(id: string): void;
  /** pronto: a máquina aparece no jogo. Devolve o motivo se não deu */
  done(d: Design): string | null;
  close(): void;
  sound?(k: 'place' | 'remove' | 'no' | 'pick' | 'done' | 'turn'): void;
  say?(text: string): void;
}
type Tool = 'put' | 'del' | 'paint' | 'link' | 'opt';
type Tab = 'ready' | PartCat;
const TABS: [Tab, string][] = [['ready', ''], ['base', 'baseg'], ['roda', 'rodam'], ['motor', 'gasolina'], ['cabine', 'banco'], ['forma', 'tampa'], ['movel', 'dobradica'], ['util', 'farol']];

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _q = new THREE.Quaternion();
const RAY = new THREE.Raycaster();
const NDC = new THREE.Vector2();

interface Hit {
  /** peça tocada (-1 = piso) */
  i: number;
  dir: number;
  cell: [number, number, number];
}
interface Piece {
  o: THREE.Group;
  key: string;
  /** 1 → 0: animação de encaixe */
  a: number;
}

export class MachineEditor {
  readonly root = document.createElement('div');
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(40, 1, 0.1, 120);
  design: Design;
  private stage: HTMLElement;
  private tool: Tool = 'put';
  private tab: Tab = 'ready';
  private sel = -1;
  private rot = 0;
  private color = -1;
  private sym = true;
  private undoS: { p: string; id: string }[] = [];
  private pieces: Piece[] = [];
  private world = new THREE.Group();
  private lift = new THREE.Group();
  private ghost: { o: THREE.Group; k: number; twin: THREE.Group } | null = null;
  private ghostMat = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.62, depthWrite: false });
  private hotMat = new THREE.MeshBasicMaterial({ color: 0xff4a36, transparent: true, opacity: 0.45, depthTest: false });
  private hotBox: THREE.Mesh;
  private wires = new THREE.Group();
  private guide: { d: Design; n: number } | null = null;
  private auto: { d: Design; n: number; t: number } | null = null;
  private byHand = false;
  private yaw = 0.75;
  private pitch = 0.42;
  private dist = 7;
  private wantDist = 7;
  private zoom = 1;
  private mid = new THREE.Vector3(0, 0.8, 0);
  private wantMid = new THREE.Vector3(0, 0.8, 0);
  private pan = new THREE.Vector3();
  private ptr = new Map<number, { x: number; y: number; x0: number; y0: number; moved: boolean; orbit: boolean }>();
  private pinch = 0;
  private hover: { x: number; y: number } | null = null;
  private drag = false;
  private spec: Spec | null = null;
  private offs: (() => void)[] = [];
  private thumbs: { c: HTMLCanvasElement; f: () => THREE.Object3D; wide: boolean; key: string }[] = [];
  private nameT = 0;
  private time = 0;
  private link0 = -1;
  private anchor = 4;
  private static cache = new Map<string, HTMLCanvasElement>();

  constructor(private R: THREE.WebGLRenderer, parent: HTMLElement, private host: EditorHost, start?: Design | null) {
    ensureHudDefs();
    this.design = start ? cloneDesign(start) : newDesign();
    if (start) this.tab = 'base';
    const r = this.root;
    r.className = 'mt-root h3-root';
    r.dataset.inputCtx = 'play';
    const b = (cls: string, icon: string, aria: string) => `<button class="h3-b ${cls}" data-touch-ignore aria-label="${aria}">${icon}</button>`;
    r.innerHTML = `<div class="mt-stage"></div>
      ${b('mt-close', H3I.close, t('mont.close', 'Fechar'))}
      <div class="mt-top"><div class="mt-need"></div><div class="mt-bill"></div></div>
      ${b('mt-ok green', H3I.check, t('mont.ok', 'Pronto! Dirigir'))}
      <div class="mt-cats"></div>
      <div class="mt-tools"></div>
      <div class="mt-tray"></div>
      <div class="mt-name"></div>`;
    parent.appendChild(r);
    this.stage = r.querySelector('.mt-stage')!;
    this.offs.push(
      bindButton(r.querySelector('.mt-close')!, { onPress: () => this.close() }).destroy,
      bindButton(r.querySelector('.mt-ok')!, { onPress: () => this.finish() }).destroy,
    );
    this.hotBox = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.hotMat);
    this.hotBox.visible = false;
    this.hotBox.renderOrder = 5;
    this.buildScene();
    this.listen();
    this.sync(false);
    this.frameCam(true);
    this.setTab(this.tab);
    this.tools();
  }

  /* ------------------------------ cena: a oficina ------------------------------ */
  private buildScene(): void {
    const S = this.scene;
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 128;
    const x = c.getContext('2d')!;
    const g = x.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#24466b');
    g.addColorStop(0.45, '#4f86a8');
    g.addColorStop(0.62, '#e8c48c');
    g.addColorStop(0.7, '#a88b63');
    g.addColorStop(1, '#5b4a38');
    x.fillStyle = g;
    x.fillRect(0, 0, 4, 128);
    const bg = new THREE.CanvasTexture(c);
    bg.colorSpace = THREE.SRGBColorSpace;
    S.background = bg;
    S.add(new THREE.HemisphereLight(0xe2efff, 0x8a7458, 1.7));
    const sun = new THREE.DirectionalLight(0xffeed2, 2.7);
    sun.position.set(5, 9, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 24 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    S.add(sun);
    // piso de terra batida que some no fundo (sem borda dura)
    const tile = (n: number, f: (i: number, j: number, r: () => number) => [number, number, number]) => {
      const f0 = document.createElement('canvas');
      f0.width = f0.height = n;
      const y = f0.getContext('2d')!;
      const img = y.createImageData(n, n);
      let s = 9;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < n * n; i++) {
        const c0 = f(i % n, (i / n) | 0, rnd);
        img.data.set([c0[0], c0[1], c0[2], 255], i * 4);
      }
      y.putImageData(img, 0, 0);
      return new THREE.CanvasTexture(f0);
    };
    const ft = tile(128, (_i, _j, r) => {
      const n = 0.94 + (r() - 0.5) * 0.12 - (r() > 0.988 ? 0.2 : 0);
      return [156 * n, 128 * n, 94 * n];
    });
    ft.colorSpace = THREE.SRGBColorSpace;
    ft.wrapS = ft.wrapT = THREE.RepeatWrapping;
    ft.repeat.set(7, 7);
    ft.anisotropy = 4;
    const fa = tile(64, (i, j) => {
      const k = 255 * Math.max(0, Math.min(1, (1 - Math.hypot(i - 31.5, j - 31.5) / 31) * 1.7));
      return [k, k, k];
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), new THREE.MeshLambertMaterial({ map: ft, alphaMap: fa, transparent: true }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    // estrado redondo com a grade das células
    const ring = document.createElement('canvas');
    ring.width = ring.height = 512;
    const z = ring.getContext('2d')!;
    z.fillStyle = '#6f7780';
    z.fillRect(0, 0, 512, 512);
    z.strokeStyle = 'rgba(255,255,255,.13)';
    z.lineWidth = 2;
    const px = 512 / (7.2 / U);
    for (let i = -10; i <= 10; i++) {
      z.beginPath();
      z.moveTo(256 + i * px, 0);
      z.lineTo(256 + i * px, 512);
      z.moveTo(0, 256 + i * px);
      z.lineTo(512, 256 + i * px);
      z.stroke();
    }
    z.strokeStyle = 'rgba(255,210,90,.75)';
    z.lineWidth = 3;
    z.beginPath();
    z.moveTo(256, 20);
    z.lineTo(256, 492);
    z.stroke();
    for (let i = 0; i < 40; i++) {
      z.fillStyle = i % 2 ? '#f2b20f' : '#26292d';
      z.beginPath();
      z.arc(256, 256, 254, (i / 40) * Math.PI * 2, ((i + 1) / 40) * Math.PI * 2);
      z.arc(256, 256, 240, ((i + 1) / 40) * Math.PI * 2, (i / 40) * Math.PI * 2, true);
      z.fill();
    }
    // seta: para que lado é a frente
    z.fillStyle = 'rgba(255,210,90,.9)';
    z.beginPath();
    z.moveTo(256, 508);
    z.lineTo(226, 462);
    z.lineTo(286, 462);
    z.fill();
    const rt = new THREE.CanvasTexture(ring);
    rt.colorSpace = THREE.SRGBColorSpace;
    rt.anisotropy = 4;
    const top = new THREE.Mesh(new THREE.CircleGeometry(3.6, 48), new THREE.MeshLambertMaterial({ map: rt }));
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.14;
    top.receiveShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.75, 0.14, 48, 1, true), new THREE.MeshLambertMaterial({ color: 0x3a3f45 }));
    rim.position.y = 0.07;
    this.lift.add(floor, top, rim);
    S.add(this.lift, this.world, this.wires, this.hotBox);
  }

  /* ------------------------------ entrada ------------------------------ */
  private listen(): void {
    const s = this.stage;
    const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, k: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => {
      el.addEventListener(k, f as EventListener, o);
      this.offs.push(() => el.removeEventListener(k, f as EventListener, o));
    };
    on(s, 'pointerdown', (e) => {
      e.preventDefault();
      try {
        s.setPointerCapture(e.pointerId);
      } catch {
        /* cursor do controle */
      }
      this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false, orbit: e.button === 2 || e.button === 1 });
      if (this.ptr.size === 2) {
        this.pinch = this.span();
        for (const p of this.ptr.values()) p.moved = true;
      }
      if (e.pointerType !== 'mouse') this.hover = { x: e.clientX, y: e.clientY };
    });
    on(s, 'pointermove', (e) => {
      const p = this.ptr.get(e.pointerId);
      if (!p) {
        this.hover = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : this.hover;
        return;
      }
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (Math.hypot(p.x - p.x0, p.y - p.y0) > 9) p.moved = true;
      if (!p.moved) return;
      if (this.ptr.size >= 2) {
        const n = this.span();
        if (this.pinch > 0) this.zoom = Math.max(0.45, Math.min(2.2, this.zoom * (this.pinch / Math.max(1, n))));
        this.pinch = n;
        _v.set(1, 0, 0).applyQuaternion(this.cam.quaternion);
        _w.set(0, 1, 0).applyQuaternion(this.cam.quaternion);
        const k = this.dist * 0.0009;
        this.pan.addScaledVector(_v, -dx * k).addScaledVector(_w, dy * k).clampLength(0, 3);
        return;
      }
      this.yaw -= dx * 0.0075;
      this.pitch = Math.max(-0.35, Math.min(1.45, this.pitch + dy * 0.006));
      this.hover = null;
    });
    const up = (e: PointerEvent) => {
      const p = this.ptr.get(e.pointerId);
      if (!p) return;
      this.ptr.delete(e.pointerId);
      this.pinch = 0;
      if (!p.moved && !p.orbit && e.type === 'pointerup') this.tapAt(e.clientX, e.clientY);
      if (e.pointerType !== 'mouse') this.hover = null;
    };
    on(s, 'pointerup', up);
    on(s, 'pointercancel', up);
    on(s, 'pointerleave', () => (this.hover = null));
    on(s, 'contextmenu', (e) => e.preventDefault());
    on(this.root, 'wheel', (e) => {
      if ((e.target as HTMLElement).closest('.mt-tray')) {
        this.root.querySelector('.mt-tray')!.scrollLeft += e.deltaY;
        return;
      }
      this.zoom = Math.max(0.45, Math.min(2.2, this.zoom * (e.deltaY > 0 ? 1.1 : 0.9)));
    }, { passive: true });
    on(window, 'keydown', (e) => {
      const c = e.code;
      const m: Record<string, () => void> = {
        KeyR: () => this.turn(),
        KeyT: () => this.tilt(),
        KeyF: () => this.toggleSym(),
        KeyG: () => this.toggleSym(),
        KeyZ: () => this.undo(),
        KeyX: () => this.setTool(this.tool === 'del' ? 'put' : 'del'),
        Delete: () => this.setTool(this.tool === 'del' ? 'put' : 'del'),
        BracketLeft: () => this.step(-1),
        BracketRight: () => this.step(1),
        KeyQ: () => this.step(-1),
        KeyE: () => this.step(1),
        Tab: () => this.nextTab(e.shiftKey ? -1 : 1),
        Enter: () => this.finish(),
        Escape: () => this.close(),
      };
      const f = m[c];
      if (!f) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat || c === 'KeyZ') f();
    }, { capture: true });
  }
  private span(): number {
    const [a, b] = [...this.ptr.values()];
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  /** peça e face embaixo do ponto da tela */
  private pick(x: number, y: number): Hit | null {
    const r = this.stage.getBoundingClientRect();
    NDC.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    RAY.setFromCamera(NDC, this.cam);
    const o = RAY.ray.origin;
    const d = RAY.ray.direction;
    let best = 1e9;
    let hit: Hit | null = null;
    const oy = o.y + this.baseY();
    this.design.parts.forEach((p, i) => {
      const s = sizeOf(p);
      const lo = [p.x * U, p.y * U, p.z * U];
      let t0 = 0;
      let t1 = 1e9;
      let ax = -1;
      for (let a = 0; a < 3; a++) {
        const oo = a === 0 ? o.x : a === 1 ? oy : o.z;
        const dd = a === 0 ? d.x : a === 1 ? d.y : d.z;
        const h = lo[a] + s[a] * U;
        if (Math.abs(dd) < 1e-7) {
          if (oo < lo[a] || oo > h) return;
          continue;
        }
        let n = (lo[a] - oo) / dd;
        let f = (h - oo) / dd;
        if (n > f) [n, f] = [f, n];
        if (n > t0) {
          t0 = n;
          ax = a;
        }
        t1 = Math.min(t1, f);
        if (t0 > t1) return;
      }
      if (ax < 0 || t0 >= best) return;
      best = t0;
      const q = [o.x + d.x * t0, oy + d.y * t0, o.z + d.z * t0];
      const neg = (ax === 0 ? d.x : ax === 1 ? d.y : d.z) > 0;
      const cell = q.map((v, a) => Math.max([p.x, p.y, p.z][a], Math.min([p.x, p.y, p.z][a] + s[a] - 1, Math.floor(v / U + (a === ax ? (neg ? 0.5 : -0.5) : 0))))) as [number, number, number];
      hit = { i, dir: ax === 1 ? (neg ? 1 : 0) : ax === 0 ? (neg ? 3 : 2) : neg ? 5 : 4, cell };
    });
    return hit;
  }

  /** como pick, mas passou raspando ainda vale: procura em volta do dedo */
  private near(x: number, y: number): Hit | null {
    const h = this.pick(x, y);
    if (h || !this.design.parts.length) return h;
    for (const r of [18, 38, 62, 90])
      for (let a = 0; a < 8; a++) {
        const q = this.pick(x + Math.cos(a * 0.785) * r, y + Math.sin(a * 0.785) * r);
        if (q) return q;
      }
    return null;
  }
  /** melhor lugar para a peça escolhida perto do toque */
  private fit(h: Hit | null): { p: Part; why: Why | null; want: number } | null {
    const k = this.sel;
    if (k < 0) return null;
    const g = new Grid(this.design);
    const c = this.color >= 0 ? this.color : PARTS[k].col ?? 0;
    if (!this.design.parts.length) {
      const s = PARTS[k].size;
      const p: Part = { k, x: -(s[0] >> 1), y: this.anchor, z: -(s[2] >> 1), r: PARTS[k].mount === 'side' ? 0 : this.rot, c, m: 0, ch: 0, b: 0 };
      return { p, why: check(g, p), want: ANY };
    }
    if (!h) return null;
    const q = this.design.parts[h.i];
    let dir = h.dir;
    const cell = [...h.cell] as [number, number, number];
    const wheel = PARTS[k].mount === 'side';
    if (isJoint(def(q).fn)) dir = upDir(q);
    if (wheel && dir !== 2 && dir !== 3) {
      const s = sizeOf(q);
      dir = cell[0] + 0.5 >= q.x + s[0] / 2 ? 2 : 3;
      cell[0] = dir === 2 ? q.x + s[0] - 1 : q.x;
    }
    const want = bodyOn(g, h.i, dir);
    const base = { ...snap(k, cell[0], cell[1], cell[2], dir, this.rot), c };
    if (wheel) base.y = Math.max(0, cell[1] - (sizeOf(base)[1] >> 1));
    // com o espelho ligado, peça larga perto do meio vai para o meio (em vez de virar duas)
    if (this.sym && dir !== 2 && dir !== 3) {
      const w = sizeOf(base)[0];
      if (w % 2 === 0 && Math.abs(base.x + w / 2) <= 1) base.x = -w / 2;
    }
    let why: Why | null = null;
    const ax = dir >> 1 === 0 ? [0, 2] : dir >> 1 === 1 ? [2, 1] : [0, 1];
    for (let n = 0; n < OFFS.length; n++) {
      const p = { ...base };
      const a = OFFS[n];
      const o: [number, number, number] = [p.x, p.y, p.z];
      o[ax[0]] += a[0];
      o[ax[1]] += a[1];
      [p.x, p.y, p.z] = o;
      const e = check(g, p, want);
      if (!e) return { p, why: null, want };
      if (n === 0) why = e;
    }
    return { p: base, why, want };
  }

  private tapAt(x: number, y: number): void {
    if (this.auto) return this.skipAuto();
    const h = this.near(x, y);
    // montagem guiada: tocar na sombra (ou em qualquer lugar perto) põe a próxima peça
    if (this.guide && this.tool === 'put' && this.sel < 0) return this.guideStep();
    if (this.tool === 'put') {
      if (this.sel < 0) {
        if (h) this.pickUp(h.i);
        return;
      }
      const f = this.fit(h);
      if (!f) return;
      if (f.why) return this.no(f.why);
      this.remember();
      const n = place(this.design, f.p, this.sym, undefined, f.want);
      if (n) {
        this.guide = null;
        this.sync(true);
        this.host.sound?.('place');
        buzz('medium');
        // peça única (banco do piloto): já solta da mão
        if (PARTS[this.sel].fn === 'seat') this.choose(-1);
      }
      return;
    }
    if (!h) return;
    if (this.tool === 'del') {
      this.remember();
      removeAt(this.design, h.i, this.sym);
      this.sync(false);
      this.host.sound?.('remove');
      buzz('medium');
      if (!this.design.parts.length) this.setTool('put');
    } else if (this.tool === 'paint') {
      this.remember();
      const j = this.sym ? twin(this.design, h.i) : -1;
      for (const i of [h.i, j]) if (i >= 0) this.design.parts[i].c = Math.max(0, this.color);
      this.sync(false);
      this.host.sound?.('pick');
    } else if (this.tool === 'link') {
      const p = this.design.parts[h.i];
      if (def(p).fn === 'button') {
        this.link0 = h.i;
        this.name(t('mont.link2', 'Agora toque no que o botão liga'));
      } else if (this.link0 >= 0 && isActor(def(p).fn)) {
        this.remember();
        link(this.design, this.link0, h.i);
        const j = this.sym ? twin(this.design, h.i) : -1;
        if (j >= 0) this.design.parts[j].ch = this.design.parts[h.i].ch;
      } else this.name(this.link0 < 0 ? t('mont.link1', 'Toque primeiro num botão') : t('mont.link3', 'Esta peça não liga em botão'), true);
      this.sync(false);
      this.host.sound?.('pick');
    } else {
      const p = this.design.parts[h.i];
      const n = def(p).modes ?? 1;
      if (n < 2) return this.name(t('mont.opt0', 'Toque numa roda ou numa peça que se mexe'), true);
      this.remember();
      const m = (p.m + 1) % n;
      const j = this.sym ? twin(this.design, h.i) : -1;
      for (const i of [h.i, j]) if (i >= 0) this.design.parts[i].m = m;
      this.sync(false);
      this.name(modeName(p));
      this.host.say?.(modeName(p));
      this.host.sound?.('pick');
    }
  }
  /** mão vazia: tocar numa peça pega uma igual */
  private pickUp(i: number): void {
    const p = this.design.parts[i];
    this.rot = PARTS[p.k].mount === 'any' ? p.r : p.r & 3;
    this.color = p.c;
    this.setTab(PARTS[p.k].cat);
    this.choose(p.k);
  }
  private no(w: Why): void {
    this.host.sound?.('no');
    buzz('light');
    this.name(whyText(w), true);
  }

  /* ------------------------------ ações ------------------------------ */
  private remember(): void {
    this.undoS.push({ p: pack(this.design), id: this.design.id });
    if (this.undoS.length > 60) this.undoS.shift();
  }
  undo(): void {
    this.auto = null;
    const u = this.undoS.pop();
    if (!u) return;
    this.design.parts = unpack(u.p);
    this.design.id = u.id;
    this.guide = null;
    this.sync(false);
    this.host.sound?.('remove');
  }
  turn(): void {
    this.rot = this.sel >= 0 && PARTS[this.sel].mount === 'face' ? spin(this.rot) : turnY(this.rot);
    this.host.sound?.('turn');
  }
  tilt(): void {
    this.rot = turnX(this.rot);
    this.host.sound?.('turn');
  }
  toggleSym(): void {
    this.sym = !this.sym;
    this.name(this.sym ? t('mont.symOn', 'Espelho ligado: dos dois lados') : t('mont.symOff', 'Espelho desligado'));
    this.tools();
  }
  setTool(k: Tool): void {
    this.tool = k;
    this.link0 = -1;
    this.drawWires();
    if (k !== 'put') this.sel = -1;
    if (k === 'paint' && this.color < 0) this.color = 1;
    this.tools();
    this.tray();
    const n = { put: '', del: t('mont.t.del', 'Toque na peça para tirar'), paint: t('mont.t.paint', 'Escolha a cor e toque na peça'), link: t('mont.t.link', 'Toque no botão e depois na peça'), opt: t('mont.t.opt', 'Toque na peça para mudar o jeito dela') }[k];
    if (n) {
      this.name(n);
      this.host.say?.(n);
    }
  }
  choose(k: number): void {
    this.sel = k;
    this.tool = 'put';
    if (k >= 0) {
      this.guide = null;
      if (this.color >= 0 && !PAINTED.has(PARTS[k].cat)) this.color = -1;
      if (PARTS[k].mount !== 'any') this.rot &= 3;
      this.name(PARTS[k].name());
      this.host.say?.(PARTS[k].name());
      this.host.sound?.('pick');
    }
    this.tools();
    this.root.querySelectorAll<HTMLElement>('.mt-card').forEach((c) => c.classList.toggle('on', c.dataset.k === String(k)));
  }
  private step(d: number): void {
    const L = PARTS.map((_, i) => i).filter((i) => PARTS[i].cat === this.tab && this.host.allowed?.(i) !== false);
    if (!L.length) return this.nextTab(1);
    const i = L.indexOf(this.sel);
    this.choose(L[(i + d + L.length) % L.length]);
    this.root.querySelector('.mt-card.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }
  private nextTab(d: number): void {
    const i = TABS.findIndex((q) => q[0] === this.tab);
    this.setTab(TABS[(i + d + TABS.length) % TABS.length][0]);
    if (this.tab !== 'ready') this.step(1);
  }
  private close(): void {
    if (this.auto) return this.skipAuto();
    this.host.close();
  }
  private finish(): void {
    if (this.auto) this.skipAuto();
    const s = this.spec;
    if (!s || !this.design.parts.length) return this.setTab('ready');
    if (!canDrive(s)) {
      const w = s.warn[0];
      this.name(warnText(w), true);
      this.host.say?.(warnText(w));
      this.host.sound?.('no');
      this.setTab(w === 'seat' ? 'cabine' : w === 'engine' ? 'motor' : 'roda');
      return;
    }
    const e = this.host.done(cloneDesign(this.design));
    if (e) {
      this.name(e, true);
      this.host.sound?.('no');
    } else this.host.sound?.('done');
  }

  /* ------------------------------ projetos prontos ------------------------------ */
  /** abre um projeto: as peças voam para o lugar, ou a criança segue a sombra */
  open(d: Design): void {
    this.remember();
    const mine = cloneDesign(d);
    this.design = { ...mine, parts: [] };
    this.sel = -1;
    this.pan.set(0, 0, 0);
    this.zoom = 1;
    if (this.byHand) {
      this.auto = null;
      this.guide = { d: mine, n: 0 };
      this.name(t('mont.guide', 'Toque na sombra para pôr a peça'));
      this.host.say?.(t('mont.guide', 'Toque na sombra para pôr a peça'));
    } else {
      this.guide = null;
      this.auto = { d: mine, n: 0, t: 0 };
    }
    this.sync(false);
    this.frameCam(false, mine);
    this.tools();
  }
  private guideStep(): void {
    const g = this.guide!;
    const p = g.d.parts[g.n];
    if (!p) return;
    this.remember();
    this.design.parts.push({ ...p });
    g.n++;
    // o par espelhado vem junto
    const m = this.sym ? mirrorPart(p) : null;
    const q = g.d.parts[g.n];
    if (m && q && q.k === m.k && q.x === m.x && q.y === m.y && q.z === m.z) {
      this.design.parts.push({ ...q });
      g.n++;
    }
    if (g.n >= g.d.parts.length) this.guide = null;
    this.sync(true);
    this.host.sound?.('place');
    buzz('medium');
  }
  private skipAuto(): void {
    const a = this.auto;
    if (!a) return;
    this.auto = null;
    this.design = a.d;
    this.sync(true);
  }

  /* ------------------------------ malhas ------------------------------ */
  private baseY(): number {
    // a peça mais baixa encosta no estrado
    return this.low * U - 0.14;
  }
  private low = 4;
  private sync(pop: boolean): void {
    const d = this.design;
    const old = new Map(this.pieces.map((p) => [p.key, p]));
    const next: Piece[] = [];
    for (const p of d.parts) {
      const key = [p.k, p.x, p.y, p.z, p.r, p.c, def(p).fn === 'button' ? p.ch : 0].join();
      let e = old.get(key);
      if (e) old.delete(key);
      else {
        const o = partObject(p.k, p.c, p.ch);
        const c = centre(p);
        o.position.set(c[0], c[1], c[2]);
        o.quaternion.set(...qOf(p));
        o.userData.y = c[1];
        this.world.add(o);
        e = { o, key, a: pop ? 1 : 0 };
      }
      next.push(e);
    }
    for (const e of old.values()) this.world.remove(e.o);
    this.pieces = next;
    const src = this.guide?.d ?? this.auto?.d ?? d;
    this.low = src.parts.length ? Math.min(...src.parts.map((p) => p.y)) : this.anchor;
    this.spec = d.parts.length ? analyze(d) : null;
    this.frameCam(false);
    this.need();
    this.drawWires();
    this.tools();
  }
  private frameCam(now: boolean, d = this.guide?.d ?? this.auto?.d ?? this.design): void {
    if (d.parts.length) {
      const s = d === this.design && this.spec ? this.spec : analyze(d);
      const w = Math.hypot(s.max[0] - s.min[0], s.max[1] - s.min[1], s.max[2] - s.min[2]);
      this.wantMid.set(0, (s.max[1] - s.min[1]) * 0.42 + 0.14, (s.min[2] + s.max[2]) / 2);
      this.wantDist = Math.max(3.2, w * 0.5 + 0.5) / Math.tan((this.cam.fov * Math.PI) / 360) / 1.15;
    } else {
      this.wantMid.set(0, 0.5, 0);
      this.wantDist = 7.5;
    }
    if (now) {
      this.mid.copy(this.wantMid);
      this.dist = this.wantDist;
    }
  }
  private drawWires(): void {
    for (const c of [...this.wires.children]) {
      (c as THREE.Mesh).geometry.dispose();
      this.wires.remove(c);
    }
    if (this.tool !== 'link') return;
    const by = this.baseY();
    this.design.parts.forEach((b, i) => {
      if (def(b).fn !== 'button') return;
      const a = centre(b);
      this.design.parts.forEach((p, j) => {
        if (j === i || p.ch !== b.ch || !b.ch || def(p).fn === 'button') return;
        const c = centre(p);
        const m = new THREE.Vector3((a[0] + c[0]) / 2, Math.max(a[1], c[1]) + 0.7 - by, (a[2] + c[2]) / 2);
        const cv = new THREE.QuadraticBezierCurve3(new THREE.Vector3(a[0], a[1] - by, a[2]), m, new THREE.Vector3(c[0], c[1] - by, c[2]));
        const w = new THREE.Mesh(new THREE.TubeGeometry(cv, 20, 0.035, 6), new THREE.MeshBasicMaterial({ color: CHANNEL[b.ch], depthTest: false, transparent: true, opacity: 0.95 }));
        w.renderOrder = 6;
        this.wires.add(w);
      });
      if (i === this.link0) {
        const w = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshBasicMaterial({ color: CHANNEL[b.ch], depthTest: false, transparent: true, opacity: 0.4 }));
        w.position.set(a[0], a[1] - by, a[2]);
        w.renderOrder = 6;
        this.wires.add(w);
      }
    });
  }
  private setGhost(k: number, c: number): { o: THREE.Group; twin: THREE.Group } {
    const key = k * 64 + c;
    if (!this.ghost || this.ghost.k !== key) {
      if (this.ghost) this.world.remove(this.ghost.o, this.ghost.twin);
      const mk = () => {
        const o = partObject(k, c, 1);
        o.traverse((m) => {
          const q = m as THREE.Mesh;
          if (!q.isMesh) return;
          q.castShadow = q.receiveShadow = false;
          if (q.material === solidMat()) q.material = this.ghostMat;
          else q.visible = false;
          q.renderOrder = 4;
        });
        this.world.add(o);
        return o;
      };
      this.ghost = { o: mk(), twin: mk(), k: key };
    }
    return this.ghost;
  }

  /* ------------------------------ quadro ------------------------------ */
  private cover = 0;
  private layT = 0;
  /** chame no lugar do desenho do jogo, uma vez por quadro */
  frame(dt: number): void {
    this.time += dt;
    const w = this.stage.clientWidth || 1;
    const h = this.stage.clientHeight || 1;
    const s = padStick('right');
    if (s) {
      this.yaw -= s.x * dt * 2.4;
      this.pitch = Math.max(-0.35, Math.min(1.45, this.pitch + s.y * dt * 1.6));
    }
    if (this.auto) {
      const a = this.auto;
      a.t -= dt;
      if (a.t <= 0) {
        a.t = Math.max(0.05, 1.7 / a.d.parts.length);
        this.design.parts.push({ ...a.d.parts[a.n++] });
        if (a.n >= a.d.parts.length) this.auto = null;
        this.sync(true);
        this.host.sound?.('place');
      }
    }
    // câmera
    const k = 1 - Math.exp(-dt * 7);
    this.mid.lerp(this.wantMid, k);
    const asp = w / h;
    // o que sobra entre o painel de cima e a bandeja (que já respeita a faixa de baixo do aparelho)
    if ((this.layT -= dt) <= 0) {
      this.layT = 0.4;
      const box = this.stage.getBoundingClientRect();
      const tray = this.root.querySelector('.mt-tray')!.getBoundingClientRect();
      this.cover = Math.max(0, box.bottom - tray.top);
    }
    const free = Math.max(0.45, (h - this.cover) / h);
    this.dist += (this.wantDist * this.zoom * Math.max(1, 1.25 / asp) * (0.62 + 0.38 / free) - this.dist) * k;
    this.cam.aspect = asp;
    this.cam.updateProjectionMatrix();
    _v.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    _w.copy(this.mid).add(this.pan);
    this.cam.position.copy(_w).addScaledVector(_v, this.dist);
    this.lift.visible = this.cam.position.y > 0.05;
    this.cam.lookAt(_w);
    // a bandeja cobre o rodapé: a máquina fica no meio do que sobra
    this.cam.setViewOffset(w, h, 0, this.cover * 0.5 - Math.min(16, h * 0.03), w, h);
    this.cam.updateMatrixWorld();
    this.world.position.y = -this.baseY();
    // encaixe com quique
    for (const p of this.pieces) {
      if (p.a <= 0) {
        if (p.o.scale.x !== 1) p.o.scale.setScalar(1);
        continue;
      }
      p.a = Math.max(0, p.a - dt / 0.28);
      const e = p.a * p.a;
      p.o.scale.setScalar(1 + e * 0.35 - Math.sin(p.a * Math.PI) * 0.06);
      p.o.position.y = (p.o.userData.y as number) + e * 0.9;
    }
    if (Math.abs(this.fling) > 0.5 && !this.drag) {
      this.root.querySelector('.mt-tray')!.scrollLeft += this.fling;
      this.fling *= Math.exp(-dt * 5);
    }
    this.updGhost();
    if (this.nameT > 0 && (this.nameT -= dt) <= 0) this.root.querySelector('.mt-name')!.classList.remove('on', 'bad');
    this.paintThumb();
    const R = this.R;
    const sh = R.shadowMap.enabled;
    R.setRenderTarget(null);
    R.render(this.scene, this.cam);
    R.shadowMap.enabled = sh;
  }
  private updGhost(): void {
    let show: Part | null = null;
    let tw: Part | null = null;
    let ok = true;
    this.hotBox.visible = false;
    if (this.guide && this.sel < 0 && this.tool === 'put') {
      show = this.guide.d.parts[this.guide.n] ?? null;
      const q = this.guide.d.parts[this.guide.n + 1];
      const m = show && mirrorPart(show);
      if (m && q && q.k === m.k && q.x === m.x && q.z === m.z && q.y === m.y) tw = q;
    } else if (this.tool === 'put' && this.sel >= 0 && !this.auto) {
      const f = this.design.parts.length ? (this.hover ? this.fit(this.near(this.hover.x, this.hover.y)) : null) : this.fit(null);
      if (f) {
        show = f.p;
        ok = !f.why;
        tw = this.sym && ok && PARTS[f.p.k].fn !== 'seat' ? mirrorPart(f.p) : null;
      }
    } else if (this.hover && this.tool !== 'put') {
      const h = this.pick(this.hover.x, this.hover.y);
      if (h) {
        const p = this.design.parts[h.i];
        const s = sizeOf(p);
        const c = centre(p);
        this.hotBox.visible = true;
        this.hotBox.scale.set(s[0] * U + 0.03, s[1] * U + 0.03, s[2] * U + 0.03);
        this.hotBox.position.set(c[0], c[1] - this.baseY(), c[2]);
        this.hotMat.color.setHex(this.tool === 'del' ? 0xff4a36 : this.tool === 'paint' ? PAINT[Math.max(0, this.color)] || 0xffffff : 0xffd23a);
      }
    }
    if (!show) {
      if (this.ghost) this.ghost.o.visible = this.ghost.twin.visible = false;
      return;
    }
    const g = this.setGhost(show.k, show.c);
    const put = (o: THREE.Group, p: Part | null) => {
      o.visible = !!p;
      if (!p) return;
      const c = centre(p);
      o.position.set(c[0], c[1], c[2]);
      o.quaternion.copy(_q.set(...qOf(p)));
      o.scale.setScalar(1.012);
    };
    put(g.o, show);
    put(g.twin, tw);
    const beat = 0.5 + 0.5 * Math.sin(this.time * 5);
    this.ghostMat.color.setHex(ok ? 0x7dff8a : 0xff6a55);
    this.ghostMat.emissive.setHex(ok ? 0x1f8a35 : 0x8a1a10).multiplyScalar(0.5 + beat * 0.7);
    this.ghostMat.opacity = 0.5 + beat * 0.2;
  }

  /* ------------------------------ painel ------------------------------ */
  private canvasOf(k: number, wide = false): HTMLCanvasElement {
    const col = PARTS[k].col ?? 0;
    return this.pic('p' + k + '.' + col, () => partObject(k, col, 1), wide);
  }
  private pic(key: string, f: () => THREE.Object3D, wide: boolean): HTMLCanvasElement {
    const c = document.createElement('canvas');
    const old = MachineEditor.cache.get(key);
    c.width = c.height = 128;
    if (old) c.getContext('2d')!.drawImage(old, 0, 0);
    else this.thumbs.push({ c, f, wide, key });
    return c;
  }
  /** uma figurinha por quadro: abrir a tela não engasga */
  private paintThumb(): void {
    const n = this.thumbs.shift();
    if (!n) return;
    if (!MachineEditor.cache.has(n.key)) {
      const c = document.createElement('canvas');
      thumb(this.R, n.f(), c, n.wide);
      MachineEditor.cache.set(n.key, c);
    }
    n.c.getContext('2d')!.drawImage(MachineEditor.cache.get(n.key)!, 0, 0);
  }
  private setTab(k: Tab): void {
    this.tab = k;
    const el = this.root.querySelector('.mt-cats')!;
    if (!el.childElementCount)
      for (const [id, part] of TABS) {
        const b = document.createElement('button');
        b.className = 'mt-cat';
        b.dataset.k = id;
        b.setAttribute('aria-label', catName(id));
        if (part) b.append(this.canvasOf(kind(part)));
        else b.innerHTML = MI.book;
        this.offs.push(
          bindButton(b, {
            onPress: () => {
              if (this.tool !== 'put') this.setTool('put');
              if (this.tab !== id) this.choose(-1);
              this.setTab(id);
              this.name(catName(id));
              this.host.say?.(catName(id));
            },
          }).destroy,
        );
        el.append(b);
      }
    this.tray();
  }
  private tray(): void {
    this.root.querySelectorAll<HTMLElement>('.mt-cat').forEach((b) => b.classList.toggle('on', b.dataset.k === this.tab && this.tool === 'put'));
    const el = this.root.querySelector<HTMLElement>('.mt-tray')!;
    el.replaceChildren();
    el.scrollLeft = 0;
    el.hidden = this.tool === 'del' || this.tool === 'link' || this.tool === 'opt';
    if (el.hidden) return;
    if (this.tool === 'paint') {
      PAINT.forEach((c, i) => {
        const b = document.createElement('button');
        b.className = 'mt-sw' + (i === this.color ? ' on' : '');
        b.style.background = i ? '#' + c.toString(16).padStart(6, '0') : 'repeating-linear-gradient(100deg,#c08a52 0 7px,#a26e3b 7px 10px)';
        b.setAttribute('aria-label', t('mont.color', 'Cor') + ' ' + i);
        this.click(b, () => {
          this.color = i;
          el.querySelectorAll('.mt-sw').forEach((q, n) => q.classList.toggle('on', n === i));
        });
        el.append(b);
      });
      return;
    }
    if (this.tab === 'ready') {
      const md = document.createElement('div');
      md.className = 'mt-mode';
      for (const h of [false, true]) {
        const b = document.createElement('button');
        b.innerHTML = h ? MI.hand : MI.wand;
        b.className = h === this.byHand ? 'on' : '';
        const n = h ? t('mont.byhand', 'Eu monto, peça por peça') : t('mont.byself', 'Monta sozinho');
        b.setAttribute('aria-label', n);
        this.click(b, () => {
          this.byHand = h;
          this.name(n);
          this.host.say?.(n);
          this.tray();
        });
        md.append(b);
      }
      el.append(md);
      const card = (d: Design, name: string, mine: boolean) => {
        const b = document.createElement('button');
        const lock = !mine && this.host.allowedReady?.(d.id) === false;
        const poor = this.host.bill?.(d)?.ok === false;
        b.className = 'mt-card wide' + (lock ? ' lock' : poor ? ' poor' : '');
        b.setAttribute('aria-label', name);
        b.append(this.pic('d' + pack(d), () => new MachineView(d).group, true));
        if (lock) b.insertAdjacentHTML('beforeend', `<span class="lk">${H3I.lock}</span>`);
        this.click(b, () => {
          this.name(name);
          this.host.say?.(name);
          if (lock) return this.host.sound?.('no');
          this.open(d);
        });
        if (mine) {
          const x = document.createElement('span');
          x.className = 'del';
          x.innerHTML = H3I.close;
          this.click(x, () => {
            this.host.forget(d.id);
            this.tray();
          });
          b.append(x);
        }
        el.append(b);
      };
      for (const d of this.host.saved()) card(d, d.name || t('mont.mine', 'Minha máquina'), true);
      for (const r of READY) card(ready(r.id)!, r.name(), false);
      return;
    }
    PARTS.forEach((p, i) => {
      if (p.cat !== this.tab) return;
      const lock = this.host.allowed?.(i) === false;
      const b = document.createElement('button');
      b.className = 'mt-card' + (lock ? ' lock' : '') + (i === this.sel ? ' on' : '');
      b.dataset.k = String(i);
      b.setAttribute('aria-label', p.name());
      b.append(this.canvasOf(i));
      if (lock) b.insertAdjacentHTML('beforeend', `<span class="lk">${H3I.lock}</span>`);
      this.click(b, () => {
        if (lock) {
          this.name(t('mont.locked', 'Melhore a bancada para liberar'), true);
          return this.host.sound?.('no');
        }
        this.choose(this.sel === i ? -1 : i);
      }, lock ? undefined : i);
      el.append(b);
    });
  }
  /** embalo da bandeja (px por quadro) */
  private fling = 0;
  /** toque curto = f; arrastar para cima com a peça = leva na ponta do dedo */
  private click(b: HTMLElement, f: () => void, dragK = -1): void {
    let id = -1;
    let x0 = 0;
    let y0 = 0;
    let out = false;
    const tr = this.root.querySelector<HTMLElement>('.mt-tray')!;
    let lx = 0;
    b.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      e.stopPropagation();
      id = e.pointerId;
      this.fling = 0;
      lx = e.clientX;
      x0 = e.clientX;
      y0 = e.clientY;
      out = false;
      const mv = (m: PointerEvent) => {
        if (m.pointerId !== id) return;
        const top = tr.getBoundingClientRect().top;
        if (!out && dragK >= 0 && m.clientY < top - 6) {
          out = true;
          this.drag = true;
          this.fling = 0;
          if (this.sel !== dragK) this.choose(dragK);
        }
        if (!out && Math.abs(m.clientX - x0) > 8) {
          tr.scrollLeft -= m.clientX - lx;
          this.fling = lx - m.clientX;
        }
        lx = m.clientX;
        if (out) this.hover = { x: m.clientX, y: m.clientY - (m.pointerType === 'mouse' ? 0 : 46) };
      };
      const end = (m: PointerEvent) => {
        if (m.pointerId !== id) return;
        window.removeEventListener('pointermove', mv, true);
        window.removeEventListener('pointerup', end, true);
        window.removeEventListener('pointercancel', end, true);
        id = -1;
        if (out) {
          const h = this.hover;
          this.drag = false;
          this.hover = null;
          if (m.type === 'pointerup' && h) this.tapAt(h.x, h.y);
          return;
        }
        if (m.type === 'pointerup' && Math.hypot(m.clientX - x0, m.clientY - y0) < 12) {
          buzz('light');
          f();
        }
      };
      window.addEventListener('pointermove', mv, true);
      window.addEventListener('pointerup', end, true);
      window.addEventListener('pointercancel', end, true);
    });
    b.style.touchAction = 'none';
  }
  private toolKey = '';
  private tools(): void {
    const d = this.design;
    const has = d.parts.length > 0;
    const L: { id: string; icon: MIcon; aria: string; on?: boolean; f: () => void }[] = [];
    if (this.sel >= 0 && PARTS[this.sel].mount !== 'side') {
      L.push({ id: 'turn', icon: 'turn', aria: t('mont.turn', 'Girar'), f: () => this.turn() });
      if (PARTS[this.sel].mount === 'any' && !['banco', 'carona'].includes(PARTS[this.sel].id)) L.push({ id: 'tilt', icon: 'tilt', aria: t('mont.tilt', 'Tombar'), f: () => this.tilt() });
    }
    if (this.sel >= 0 || this.tool === 'del') L.push({ id: 'sym', icon: 'mirror', aria: t('mont.sym', 'Espelho'), on: this.sym, f: () => this.toggleSym() });
    const tool = (id: Tool, icon: MIcon, aria: string) => L.push({ id, icon, aria, on: this.tool === id, f: () => this.setTool(this.tool === id ? 'put' : id) });
    if (has && this.sel < 0) {
      tool('paint', 'brush', t('mont.paint', 'Pintar'));
      if (d.parts.some((p) => def(p).fn === 'button')) tool('link', 'wire', t('mont.link', 'Ligar botão'));
      if (d.parts.some((p) => (def(p).modes ?? 1) > 1)) tool('opt', 'dial', t('mont.opt', 'Jeito da peça'));
    }
    if (has) tool('del', 'wrench', t('mont.del', 'Tirar peça'));
    if (this.undoS.length) L.push({ id: 'undo', icon: 'undo', aria: t('mont.undo', 'Voltar'), f: () => this.undo() });
    if (has && this.sel < 0 && this.tool === 'put' && !this.auto && !this.guide && this.spec && canDrive(this.spec) && !this.saved(d)) L.push({ id: 'save', icon: 'save', aria: t('mont.save', 'Guardar projeto'), f: () => this.keep() });
    const key = L.map((q) => q.id + (q.on ? '*' : '')).join();
    if (key === this.toolKey) return;
    this.toolKey = key;
    const el = this.root.querySelector('.mt-tools')!;
    el.replaceChildren();
    for (const q of L) {
      const b = document.createElement('button');
      b.className = 'h3-b sm' + (q.on ? ' on' : '');
      b.dataset.tool = q.id;
      b.setAttribute('aria-label', q.aria);
      b.innerHTML = MI[q.icon];
      bindButton(b, { onPress: q.f });
      el.append(b);
    }
  }
  private saved(d: Design): boolean {
    const k = pack(d);
    return READY.some((r) => pack(ready(r.id)!) === k) || this.host.saved().some((q) => pack(q) === k);
  }
  private keep(): void {
    const d = cloneDesign(this.design);
    if (READY.some((r) => r.id === d.id)) d.id = 'd' + Math.floor(performance.timeOrigin % 1e7).toString(36) + this.undoS.length.toString(36);
    this.design.id = d.id;
    this.host.save(d);
    this.name(t('mont.saved', 'Projeto guardado'));
    this.host.sound?.('done');
    this.tools();
    if (this.tab === 'ready') this.tray();
  }
  /** em cima: banco, motor e roda (falta/ok), velocidade, carga, avisos e a conta */
  private need(): void {
    const s = this.spec;
    const el = this.root.querySelector<HTMLElement>('.mt-need')!;
    const w = new Set<Warn>(s?.warn ?? ['seat', 'engine', 'wheels']);
    el.replaceChildren();
    for (const [k, id] of [['seat', 'banco'], ['engine', 'gasolina'], ['wheels', 'rodam']] as const) {
      const i = document.createElement('i');
      i.className = w.has(k) ? '' : 'ok';
      i.append(this.canvasOf(kind(id)));
      el.append(i);
    }
    if (s && canDrive(s)) {
      const v = Math.round(Math.min(s.top, Math.sqrt(s.power / (s.mass * 0.35))) * 3.6);
      el.insertAdjacentHTML('beforeend', `<b>${MI.speed}${v}</b>`);
      if (s.cap) el.insertAdjacentHTML('beforeend', `<b>${H3I.dump}${s.cap}</b>`);
      for (const q of ['tip', 'weak'] as const) if (w.has(q)) el.insertAdjacentHTML('beforeend', `<b title="">${MI[q]}</b>`);
    }
    const hot = !this.auto && !this.guide && this.design.parts.length ? (w.has('seat') ? 'cabine' : w.has('engine') ? 'motor' : w.has('wheels') ? 'roda' : '') : '';
    this.root.querySelectorAll<HTMLElement>('.mt-cat').forEach((b) => b.classList.toggle('hot', b.dataset.k === hot && this.tab !== hot));
    const bill = this.design.parts.length ? this.host.bill?.(this.design) : null;
    this.root.querySelector('.mt-bill')!.innerHTML = bill ? bill.items.map((q) => `<span class="${q.ok ? '' : 'no'}">${q.icon}${q.need}</span>`).join('') : '';
    const okb = this.root.querySelector('.mt-ok')!;
    const go = !!s && canDrive(s) && !this.auto && !this.guide;
    okb.classList.toggle('hot', go && bill?.ok !== false);
    (okb as HTMLElement).style.filter = go ? '' : 'grayscale(.8) brightness(.8)';
  }
  private name(s: string, bad = false): void {
    const el = this.root.querySelector('.mt-name')!;
    el.textContent = s;
    el.classList.toggle('bad', bad);
    el.classList.add('on');
    this.nameT = bad ? 2.4 : 1.8;
  }
  /** estado para testes */
  get dragging(): boolean {
    return this.drag;
  }
  /** ponto da tela da face de uma peça (testes e guia) */
  screenOf(i: number, dir: number): [number, number] {
    const p = this.design.parts[i];
    const c = centre(p);
    const s = sizeOf(p);
    const v = [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]][dir];
    _v.set(c[0] + (v[0] * s[0] * U) / 2, c[1] + (v[1] * s[1] * U) / 2 - this.baseY(), c[2] + (v[2] * s[2] * U) / 2).project(this.cam);
    const r = this.stage.getBoundingClientRect();
    return [r.left + ((_v.x + 1) / 2) * r.width, r.top + ((1 - _v.y) / 2) * r.height];
  }
  dispose(): void {
    for (const f of this.offs) f();
    this.root.remove();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.material === solidMat()) return;
      const q = m.material as THREE.MeshLambertMaterial;
      if (this.lift.children.includes(m)) {
        m.geometry.dispose();
        q.map?.dispose();
        q.alphaMap?.dispose();
        q.dispose();
      }
    });
    (this.scene.background as THREE.Texture).dispose();
    this.ghostMat.dispose();
    this.hotMat.dispose();
    this.hotBox.geometry.dispose();
  }
}
const PAINTED = new Set<PartCat>(['base', 'forma']);
const OFFS: [number, number][] = [];
for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) OFFS.push([a, b]);
OFFS.sort((p, q) => p[0] ** 2 + p[1] ** 2 - q[0] ** 2 - q[1] ** 2);

function catName(k: Tab): string {
  switch (k) {
    case 'ready': return t('mont.c.ready', 'Projetos');
    case 'base': return t('mont.c.base', 'Bases e blocos');
    case 'roda': return t('mont.c.roda', 'Rodas');
    case 'motor': return t('mont.c.motor', 'Motores');
    case 'cabine': return t('mont.c.cabine', 'Bancos');
    case 'forma': return t('mont.c.forma', 'Carroceria');
    case 'movel': return t('mont.c.movel', 'Peças que mexem');
    default: return t('mont.c.util', 'Coisas úteis');
  }
}
function whyText(w: Why): string {
  switch (w) {
    case 'full': return t('mont.w.full', 'Já tem peças demais');
    case 'bounds': return t('mont.w.bounds', 'Ficou grande demais');
    case 'side': return t('mont.w.side', 'A roda vai do lado');
    case 'loose': return t('mont.w.loose', 'Precisa encostar em outra peça');
    case 'moving': return t('mont.w.moving', 'Já tem muitas peças que mexem');
    case 'twoseats': return t('mont.w.twoseats', 'Só cabe um piloto');
    default: return t('mont.w.busy', 'Não cabe aqui');
  }
}
function warnText(w: Warn): string {
  switch (w) {
    case 'seat': return t('mont.n.seat', 'Falta o banco do piloto');
    case 'engine': return t('mont.n.engine', 'Falta um motor');
    default: return t('mont.n.wheels', 'Faltam rodas');
  }
}
function modeName(p: Part): string {
  const f = def(p).fn;
  if (f === 'wheel') return [t('mont.m.auto', 'Automático'), t('mont.m.steer', 'Esta roda vira'), t('mont.m.fixed', 'Esta roda fica reta'), t('mont.m.rev', 'Vira para o outro lado')][p.m];
  if (f === 'spin') return [t('mont.m.motor', 'Gira com o botão'), t('mont.m.free', 'Gira solto'), t('mont.m.wheel', 'Vira com o volante'), t('mont.m.gas', 'Gira com o acelerador')][p.m];
  return [t('mont.m.mid', 'Curso médio'), t('mont.m.short', 'Curso curto'), t('mont.m.long', 'Curso longo')][p.m];
}
/** direção da frente do banco no projeto (para avisos do jogo) */
export const facing = (p: Part): number => {
  const f = apply(p.r, [0, 0, 1]);
  return Math.atan2(f[0], f[2]);
};
