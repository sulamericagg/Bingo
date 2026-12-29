/* ============================================================
 *  BLOOP PINK — o prédio da loja e a rua.
 *  O prédio vai de x=-9 a 9 (3 portas na rua) e a loja CRESCE dentro dele (grow.ts):
 *  garagem 5×6 m com portão de enrolar → sala dos fundos → salas dos lados → estoque com
 *  doca (porta de enrolar no beco, z=-16) → ampliação lateral → salão gigante.
 *  O que já foi comprado mas não aberto fica atrás da parede quebrável (rachaduras);
 *  salas que não são da loja aparecem fechadas com porta de aço + placa "aluga-se".
 *  Estado quebrado → reformado é aplicado por partes (paredes, vitrine, piso, placa, luz).
 * ============================================================ */
import * as THREE from 'three';
import type { FpBox } from '../../3d/fpkit';
import type { ChartDef } from '../../3d/surface';
import { around, Pele } from './pele';
import { fitLogo, isGrocery, PINK, themed } from './brand';
import { PAINTS, type FloorId, type SignId } from './data';
import type { Kit } from './mats';
import { Builder, rbox, uvMeters } from './shapes';
import { relief } from './letras';
import { decorar } from './paredes';
import { folha, Rua, toldoListrado } from './rua';
import { buildFurniture } from './furniture';
import { disposeGroupGeo, productMesh } from './products';
import { PRODUCTS } from './catalog';
import { ownedStage, pendingWall, stageOf, STAGES, Z_BACK, type GrowState, type Seg, type Stage } from './grow';

export const LAY = {
  zBack: Z_BACK,
  H: 3.4,
  door: 0.95,
  part: [2.3, 4.3] as [number, number],
  backDoor: 1.6,
};
export interface Renov extends GrowState {
  walls: boolean;
  paint: string;
  /** cor anterior enquanto o dono ainda está pintando a nova com o rolo */
  old?: string;
  window: boolean;
  door: boolean;
  floor: FloorId;
  sign: SignId;
  light: number;
  /** antigo (0..2) — só para migrar saves */
  exp?: number;
}
export const RENOV0: Renov = { walls: false, paint: 'blush', window: false, door: false, floor: 'broken', sign: 'none', light: 0, sz: 0, op: 0, hits: 0, own: false };

/** limites do salão de vendas aberto */
export function floorBounds(r: GrowState): { x0: number; x1: number; zB: number; stock: boolean; garage: boolean } {
  const s = stageOf(r);
  return { x0: s.x0, x1: s.x1, zB: s.zB, stock: s.stock, garage: r.op <= 1 };
}
/** retângulo novo (comprado e ainda fechado) */
function diffRect(S: Stage, O: Stage): { x0: number; x1: number; z0: number; z1: number } | null {
  if (S === O) return null;
  const zEnd = S.stock ? Z_BACK : S.zB;
  if (S.x0 < O.x0) return { x0: S.x0, x1: O.x0, z0: zEnd, z1: 0 };
  if (S.x1 > O.x1) return { x0: O.x1, x1: S.x1, z0: zEnd, z1: 0 };
  if (S.zB < O.zB) return { x0: S.x0, x1: S.x1, z0: S.zB, z1: O.zB };
  if (S.stock && !O.stock) return { x0: S.x0, x1: S.x1, z0: Z_BACK, z1: S.zB };
  return null;
}

const T = 0.2; // espessura das paredes
/** tinta velha que aparece quando se lava a parede antes da reforma */
const OLD_PAINT = '#f6efdf';
/** tom do encardido por cima do reboco */
const GRIME = '#b3a692';
/** portaria do prédio onde o dono mora */
export const APT_DOOR = { x: 10.6, z: 0 };

function signCanvas(kind: SignId, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d')!;
  const lh = h * 0.62;
  const gro = isGrocery();
  if (kind === 'simple') {
    x.fillStyle = gro ? '#f6fbe9' : themed('#fff3f7');
    x.fillRect(0, 0, w, h);
    x.strokeStyle = gro ? '#57b052' : themed(PINK.rose);
    x.lineWidth = h * 0.05;
    x.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1);
    fitLogo(x, w / 2, h / 2, lh, w * 0.92);
  } else if (kind === 'box') {
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, gro ? '#6cc04e' : themed('#ff8cc0'));
    g.addColorStop(1, gro ? '#3a9440' : themed('#ff5fa2'));
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    fitLogo(x, w / 2, h / 2, lh, w * 0.92, { light: true, color: gro ? '#8fd16a' : '#ffffff' });
  } else if (kind === 'neon') {
    x.fillStyle = gro ? '#0f2016' : themed('#1e1020');
    x.fillRect(0, 0, w, h);
    fitLogo(x, w / 2, h / 2, lh, w * 0.92, { light: true, glow: 1.2, color: gro ? '#5fe06a' : themed('#ff4fa0') });
    fitLogo(x, w / 2, h / 2, lh, w * 0.92, { light: true, glow: 0.6, color: gro ? '#5fe06a' : themed('#ff4fa0') });
  } else if (kind === 'gold') {
    const g = x.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#f6efe9');
    g.addColorStop(1, '#e9ddd4');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    x.save();
    x.shadowColor = 'rgba(80,50,10,.45)';
    x.shadowBlur = h * 0.06;
    x.shadowOffsetY = h * 0.03;
    fitLogo(x, w / 2, h / 2, lh, w * 0.92, { color: '#d9a85a' });
    x.restore();
  } else if (kind === 'flowers') {
    x.fillStyle = '#4f7a3a';
    x.fillRect(0, 0, w, h);
    const R = (n: number) => ((Math.sin(n * 91.7) * 43758.5453) % 1 + 1) % 1;
    for (let i = 0; i < 900; i++) {
      x.fillStyle = (gro ? ['#ffd34a', '#ffffff', '#ff9a2e', '#fff0c0', '#6aa84f', '#8fcf6a'] : ['#ff9ac4', '#ffffff', '#ff5fa2', '#ffd3e6', '#6aa84f', '#8fcf6a'])[Math.floor(R(i) * 6)];
      x.beginPath();
      x.arc(R(i + 0.3) * w, R(i + 0.7) * h, h * (0.02 + R(i + 0.9) * 0.03), 0, Math.PI * 2);
      x.fill();
    }
    x.fillStyle = 'rgba(255,255,255,.85)';
    x.beginPath();
    x.roundRect(w * 0.18, h * 0.16, w * 0.64, h * 0.68, h * 0.2);
    x.fill();
    fitLogo(x, w / 2, h / 2, lh * 0.8, w * 0.58, { glow: 0.5 });
  } else {
    // sem placa: chapa velha, furos de parafuso e marcas das letras antigas
    x.fillStyle = '#8a8076';
    x.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      x.fillStyle = `rgba(${60 + Math.random() * 60},${50 + Math.random() * 40},${40},${Math.random() * 0.25})`;
      x.fillRect(Math.random() * w, Math.random() * h, 3, 3);
    }
    x.fillStyle = 'rgba(255,255,255,.12)';
    for (let i = 0; i < 6; i++) x.fillRect(w * 0.15 + i * w * 0.12, h * 0.3, w * 0.07, h * 0.4);
    x.fillStyle = '#3a302a';
    for (let i = 0; i < 12; i++) {
      x.beginPath();
      x.arc(w * 0.17 + (i % 6) * w * 0.12, i < 6 ? h * 0.28 : h * 0.72, 4, 0, Math.PI * 2);
      x.fill();
    }
  }
  return c;
}

function rentCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#ffe14a';
  x.fillRect(0, 0, 256, 128);
  x.strokeStyle = '#2a2a2a';
  x.lineWidth = 8;
  x.strokeRect(6, 6, 244, 116);
  // ícone: casinha + chave
  x.fillStyle = '#2a2a2a';
  x.beginPath();
  x.moveTo(60, 30);
  x.lineTo(100, 62);
  x.lineTo(20, 62);
  x.fill();
  x.fillRect(32, 62, 56, 40);
  x.beginPath();
  x.arc(170, 64, 22, 0, 7);
  x.lineWidth = 10;
  x.stroke();
  x.fillRect(188, 60, 50, 9);
  x.fillRect(222, 60, 9, 22);
  return c;
}

function poolCanvas(rgb: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, `rgba(${rgb},.42)`);
  g.addColorStop(0.45, `rgba(${rgb},.16)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return c;
}
function washCanvas(rgb: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const x = c.getContext('2d')!;
  // leque de luz: parábola clara em cima, some para os lados e para baixo
  const d = x.createImageData(64, 128);
  const [r, g, bl] = rgb.split(',').map(Number);
  for (let j = 0; j < 128; j++)
    for (let i = 0; i < 64; i++) {
      const u = (i - 31.5) / 32;
      const v = j / 127;
      const open = 0.16 + Math.sqrt(v) * 0.84;
      const side = Math.max(0, 1 - (u / open) * (u / open));
      const a = Math.pow(side, 1.6) * Math.pow(1 - v, 1.4) * Math.min(1, v * 9);
      const q = (j * 64 + i) * 4;
      d.data[q] = r;
      d.data[q + 1] = g;
      d.data[q + 2] = bl;
      d.data[q + 3] = a * 170;
    }
  x.putImageData(d, 0, 0);
  return c;
}

function crackCanvas(seed: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  void seed;
  return c;
}
/** desenha rachaduras proporcionais a k (0..1) — sempre as mesmas (semente fixa) */
export function drawCracks(c: HTMLCanvasElement, k: number): void {
  const x = c.getContext('2d')!;
  x.clearRect(0, 0, c.width, c.height);
  if (k <= 0) return;
  let s = 7;
  const R = () => ((s = (s * 16807) % 2147483647), s / 2147483647);
  const n = Math.ceil(k * 14);
  x.lineCap = 'round';
  x.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    // marca do golpe + raios
    const cx = 60 + R() * 392;
    const cy = 50 + R() * 170;
    x.fillStyle = 'rgba(60,45,40,.55)';
    x.beginPath();
    x.ellipse(cx, cy, 10 + R() * 10, 7 + R() * 8, R() * 3, 0, 7);
    x.fill();
    x.fillStyle = 'rgba(150,90,70,.7)';
    x.beginPath();
    x.ellipse(cx + 2, cy + 1, 5 + R() * 6, 4 + R() * 4, R() * 3, 0, 7);
    x.fill();
    const rays = 4 + Math.floor(R() * 4);
    for (let r = 0; r < rays; r++) {
      let a = R() * Math.PI * 2;
      let px = cx;
      let py = cy;
      x.strokeStyle = 'rgba(70,55,50,.75)';
      x.lineWidth = 1.8;
      x.beginPath();
      x.moveTo(px, py);
      const len = 30 + R() * 70 * (0.5 + k);
      for (let d = 0; d < len; d += 9) {
        a += (R() - 0.5) * 0.8;
        px += Math.cos(a) * 9;
        py += Math.sin(a) * 9;
        x.lineTo(px, py);
      }
      x.stroke();
      x.lineWidth = 0.8;
      x.strokeStyle = 'rgba(255,255,255,.3)';
      x.stroke();
    }
  }
  // buracos que mostram o tijolo
  if (k > 0.55) {
    const m = Math.floor((k - 0.5) * 10);
    for (let i = 0; i < m; i++) {
      const cx = 90 + R() * 330;
      const cy = 70 + R() * 120;
      x.fillStyle = '#8a4a36';
      x.beginPath();
      for (let j = 0; j < 9; j++) {
        const a = (j / 9) * Math.PI * 2;
        const rr = 16 + R() * 18;
        x.lineTo(cx + Math.cos(a) * rr * 1.4, cy + Math.sin(a) * rr);
      }
      x.fill();
      x.strokeStyle = '#c8a090';
      x.lineWidth = 2;
      for (let j = -1; j <= 1; j++) {
        x.beginPath();
        x.moveTo(cx - 24, cy + j * 9);
        x.lineTo(cx + 24, cy + j * 9);
        x.stroke();
      }
    }
  }
}

/** o logo em letra-caixa: frente com a arte (selo, coração, degradê) e laterais escuras */
function logoRelevo(k: Kit, id: string, w: number, depth: number): { g: { front: THREE.BufferGeometry; side: THREE.BufferGeometry }; front: THREE.Material; side: THREE.Material } {
  const gro = isGrocery();
  const light = id !== 'simple' && id !== 'mural';
  const W = 1024;
  const H = 220;
  const col = light ? (gro ? '#7ac85a' : themed('#ff5fa2')) : undefined;
  const draw = (x: CanvasRenderingContext2D) => fitLogo(x, W / 2, H / 2, H * 0.74, W * 0.985, { light, color: col });
  const key = 'logoR' + id;
  let front: THREE.Material;
  if (k.has(key)) front = k.canvasMat(key, null as never);
  else {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const x = c.getContext('2d')!;
    // sangra a cor para fora da borda: o recorte 3D nunca mostra franja
    for (let i = 0; i < 16; i++) {
      x.save();
      x.translate(Math.cos((i / 8) * Math.PI) * (i < 8 ? 5 : 2.5), Math.sin((i / 8) * Math.PI) * (i < 8 ? 5 : 2.5));
      draw(x);
      x.restore();
    }
    draw(x);
    front = k.canvasMat(key, c, { emissive: id === 'neon' ? 1.9 : id === 'box' ? 0.72 : id === 'flowers' ? 0.25 : 0.06, rough: 0.35 });
  }
  const side = k.plain('logoS' + id, id === 'mural' || id === 'simple' ? (gro ? '#2c6a36' : '#b0386e') : gro ? '#cfe6b8' : '#ffc2dc', 0.4, 0.1, { envK: 0.8 });
  return { g: relief(draw, W, H, w, depth), front, side };
}

export interface BreakWall {
  seg: Seg;
  y1: number;
  /** caixa para mirar */
  box: THREE.Box3;
}

export class Store3D {
  readonly root = new THREE.Group();
  readonly outside = new THREE.Group();
  private shell = new THREE.Group();
  private facade = new THREE.Group();
  private signG = new THREE.Group();
  readonly lightsG = new THREE.Group();
  readonly floorG = new THREE.Group();
  colliders: FpBox[] = [];
  physBoxes: [number, number, number, number, number, number][] = [];
  wallMat!: THREE.MeshStandardMaterial;
  private doorL: THREE.Object3D | null = null;
  private doorR: THREE.Object3D | null = null;
  private garage: THREE.Object3D | null = null;
  private doorOpen = 0;
  /** chama quando portas/colisores mudaram (a loja refaz colisão e física) */
  onRebuilt: (() => void) | null = null;
  private flick: THREE.MeshStandardMaterial | null = null;
  private shutter: THREE.Object3D | null = null;
  shutterOpen = 0;
  private r: Renov = { ...RENOV0 };
  /** fachada aberta (centro e largura da parte da loja na rua) — placa, toldo, foto */
  front = { x0: -5, x1: 5 };
  /** parede para quebrar (comprou a sala do lado) */
  brk: BreakWall | null = null;
  private crackCv: HTMLCanvasElement | null = null;
  private crackTex: THREE.CanvasTexture | null = null;
  private lastKey = '';
  /** placa da porta: ABERTO / FECHADO (vira) */
  private doorSign: THREE.Object3D | null = null;
  private signFlip = 0;
  signOpen = false;

  /** sujeira contínua do prédio (paredes, fachada e chão) */
  readonly pele: Pele;
  /** de onde a onda de limpeza/pintura nasce (o dono, na hora da reforma) */
  readonly waveFrom = new THREE.Vector3(0, 1.4, -2);
  private wasR: Renov | null = null;

  constructor(private kit: Kit) {
    this.pele = new Pele(kit);
    this.root.add(this.outside, this.shell, this.facade, this.signG, this.lightsG, this.floorG);
    this.buildOutside();
  }

  apply(r: Renov): void {
    const key = JSON.stringify({ ...r, hits: 0 });
    if (key === this.lastKey) {
      // só mais uma marretada: atualiza as rachaduras (sem refazer o prédio)
      this.r = { ...r };
      this.setCracks();
      return;
    }
    this.lastKey = key;
    this.wasR = this.first ? null : this.r;
    this.first = false;
    this.r = { ...r };
    this.layPele();
    for (const g of [this.shell, this.facade, this.signG, this.lightsG, this.floorG]) {
      for (const c of [...g.children]) {
        c.removeFromParent();
        disposeGroupGeo(c);
      }
    }
    this.colliders = [];
    this.physBoxes = [];
    this.brk = null;
    this.doorL = this.doorR = this.garage = this.shutter = this.doorSign = null;
    this.buildShell();
    this.buildFacade();
    this.buildSign();
    this.buildLights();
    this.buildFloor();
    for (const g of [this.shell, this.facade, this.floorG]) this.pele.bind(g);
    this.wave();
    this.onRebuilt?.();
  }
  private first = true;
  /** quanto cada ponto deve estar sujo por natureza: antes da reforma tudo; depois só as lojas vizinhas */
  private natural = (p: THREE.Vector3, id: string): number => {
    if (id === 'P') return 0;
    if (!this.r.walls) return 1;
    return id === 'F' ? 1 - around(p.x, p.y, this.front.x0 - 0.35, this.front.x1 + 0.35) : 0;
  };
  static readonly WALLS = ['L', 'R', 'B', 'N', 'K'];
  /** recortes da máscara: esquerda, direita, fundo, frente por dentro, costas da divisória, fachada e chão */
  private layPele(): void {
    const O = stageOf(this.r);
    const S = ownedStage(this.r);
    const zE = O.stock ? LAY.zBack : O.zB;
    const W = O.x1 - O.x0;
    const H = LAY.H;
    this.front = { x0: O.x0, x1: O.x1 };
    const defs: ChartDef[] = [
      { id: 'L', o: [O.x0 + 0.02, 0, 0], u: [0, 0, -1], v: [0, 1, 0], w: -zE, h: H },
      { id: 'R', o: [O.x1 - 0.02, 0, zE], u: [0, 0, 1], v: [0, 1, 0], w: -zE, h: H },
      { id: 'B', o: [O.x0, 0, O.zB + 0.01], u: [1, 0, 0], v: [0, 1, 0], w: W, h: H, slack: 0.14 },
      { id: 'N', o: [O.x1, 0, -T / 2 - 0.02], u: [-1, 0, 0], v: [0, 1, 0], w: W, h: H, slack: 0.06 },
      { id: 'F', o: [-9.2, 0, T / 2], u: [1, 0, 0], v: [0, 1, 0], w: 18.4, h: 6 },
      { id: 'P', o: [O.x0, 0, zE], u: [0, 0, 1], v: [1, 0, 0], w: -zE, h: W, slack: 0.05 },
    ];
    if (S.stock) defs.push({ id: 'K', o: [O.x1, 0, O.zB - T], u: [-1, 0, 0], v: [0, 1, 0], w: W, h: H, slack: 0.06 });
    this.pele.layout(defs, [...Store3D.WALLS, 'F'], this.natural);
  }
  /** reforma: a pintura nova avança pela parede a partir de quem comprou, sem trocar o bloco inteiro */
  private wave(): void {
    const r = this.r;
    const old = this.wasR;
    const m = this.pele.mask;
    const ids = [...Store3D.WALLS, 'F'];
    if (!old) {
      m.paint(2, this.natural, ids);
      if (r.old) m.paint(2, () => 1, Store3D.WALLS);
      return;
    }
    if (r.walls === old.walls && r.paint === old.paint && r.op === old.op) return;
    // lata de tinta nova: a parede inteira volta a ser "cor velha" e o dono pinta com o rolo
    if (r.walls === old.walls && r.op === old.op) {
      if (r.walls) m.paint(2, () => 1, Store3D.WALLS);
      return;
    }
    // acabou de pintar por dentro: só arremata; a fachada continua manual
    const l = r.walls !== old.walls ? Store3D.WALLS : ids;
    for (const ch of [0, 2] as const) if (!r.old || ch === 0) m.settle(ch, this.natural, this.waveFrom, 3, { ids: l });
  }

  private wall(b: Builder, mat: THREE.Material, x0: number, z0: number, x1: number, z1: number, y0 = 0, y1 = LAY.H, collide = true): void {
    const w = Math.max(T, Math.abs(x1 - x0));
    const d = Math.max(T, Math.abs(z1 - z0));
    const h = y1 - y0;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    b.addW(new THREE.BoxGeometry(w, h, d), mat, cx, y0 + h / 2, cz);
    if (collide && y0 < 1.6) {
      this.colliders.push({ x0: cx - w / 2, z0: cz - d / 2, x1: cx + w / 2, z1: cz + d / 2 });
      this.physBoxes.push([cx, y0 + h / 2, cz, w / 2, h / 2, d / 2]);
    }
  }
  /* ------------------------------ rua (fixa) ------------------------------ */
  private buildOutside(): void {
    this.rua = new Rua(this.kit, APT_DOOR);
    this.outside.add(this.rua.root);
    // colisão da rua: não sair do mapa
    // a rua é atravessável (banco do outro lado); limites: prédios da frente, carros, laterais
    this.outsideColliders = [
      { x0: -24, z0: 15.3, x1: 24, z1: 16 },
      { x0: -14, z0: 9.2, x1: -10, z1: 11.1 },
      { x0: 11, z0: 9.2, x1: 15, z1: 11.1 },
      { x0: -24, z0: -0.4, x1: -9, z1: 0.2 },
      { x0: 9, z0: -0.4, x1: 24, z1: 0.2 },
      { x0: -16, z0: -6, x1: -15.8, z1: 16 },
      { x0: 15.8, z0: -6, x1: 16, z1: 16 },
      // árvores da calçada
      { x0: -9.75, z0: 3, x1: -9.05, z1: 3.7 },
      { x0: 9.05, z0: 3, x1: 9.75, z1: 3.7 },
      { x0: -15, z0: -28, x1: 15, z1: -27 },
      { x0: -15.2, z0: -28, x1: -15, z1: -16 },
      { x0: 15, z0: -28, x1: 15.2, z1: -16 },
    ];
  }
  private rua!: Rua;
  setNight(n: number): void {
    this.rua.setNight(n);
  }
  outsideColliders: FpBox[] = [];

  /* ------------------------------ paredes / teto / estoque ------------------------------ */
  private buildShell(): void {
    const k = this.kit;
    const r = this.r;
    const b = new Builder();
    const paint = PAINTS.find((p) => p.id === r.paint)?.c ?? '#f6f4f2';
    // um material só: a pintura por baixo e o encardido por cima, misturados pela máscara
    this.wallMat = k.surf('wallPaint', 'plaster', { color: paint, rough: 1, envK: 0.5 });
    const ph = this.pele.wall(this.wallMat, OLD_PAINT, GRIME);
    // o rolo troca a cor velha pela nova onde passa (canal 2 da máscara)
    this.wallMat.color.set(paint);
    ph.holes(r.walls ? 0 : 1);
    ph.oldColor.set(r.walls ? (PAINTS.find((p) => p.id === r.old)?.c ?? paint) : OLD_PAINT);
    const brick = k.surf('brickIn', 'brick', { rough: 1, envK: 0.2 });
    const con = k.surf('concreteWall', 'concrete', { rough: 1, color: '#d8d4cf' });
    const S = ownedStage(r);
    const O = stageOf(r);
    const P = pendingWall(r);
    const x0 = S.x0;
    const x1 = S.x1;
    const zEnd = S.stock ? LAY.zBack : S.zB;
    const H = LAY.H;
    // paredes externas (tijolo) em volta de tudo que é da loja
    this.wall(b, brick, x0 - T / 2, zEnd, x0 - T / 2, 0);
    this.wall(b, brick, x1 + T / 2, zEnd, x1 + T / 2, 0);
    if (!S.stock) this.wall(b, brick, x0 - T, S.zB - T / 2, x1 + T, S.zB - T / 2);
    // camada pintada por dentro do salão aberto (menos onde está a parede quebrável)
    const inner = (xa: number, za: number, xb: number, zb: number) => b.addW(new THREE.BoxGeometry(Math.max(0.02, Math.abs(xb - xa)), H + 0.04, Math.max(0.02, Math.abs(zb - za))), this.wallMat, (xa + xb) / 2, H / 2, (za + zb) / 2);
    const pw = P?.wall ?? null;
    const isP = (xa: number, za: number, xb: number, zb: number) => !!pw && Math.abs(pw.x0 - xa) < 0.01 && Math.abs(pw.x1 - xb) < 0.01 && Math.abs(pw.z0 - za) < 0.01 && Math.abs(pw.z1 - zb) < 0.01;
    if (!isP(O.x0, O.zB, O.x0, 0)) inner(O.x0 + 0.01, O.zB, O.x0 + 0.01, 0);
    if (!isP(O.x1, O.zB, O.x1, 0)) inner(O.x1 - 0.01, O.zB, O.x1 - 0.01, 0);
    if (!O.stock && !S.stock && !isP(O.x0, O.zB, O.x1, O.zB)) inner(O.x0, O.zB + 0.01, O.x1, O.zB + 0.01);
    if (O.stock) {
      // estoque aberto: parede pintada até o fundo dos dois lados
      inner(O.x0 + 0.01, LAY.zBack, O.x0 + 0.01, O.zB);
      inner(O.x1 - 0.01, LAY.zBack, O.x1 - 0.01, O.zB);
    }
    // parede quebrável (comprou e ainda não abriu)
    if (P && pw) this.buildBreakWall(pw, P === STAGES[4] ? 2.4 : H, brick);
    this.backs(b, S.stock ? [x0, x1] : null);
    // vigas/colunas onde ficavam as paredes já quebradas
    const col = k.plain('column', '#f4efec', 0.4);
    for (let i = 1; i <= r.op; i++) {
      const w = STAGES[i].wall;
      if (!w || i === 4) continue;
      const len = Math.hypot(w.x1 - w.x0, w.z1 - w.z0);
      const cx = (w.x0 + w.x1) / 2;
      const cz = (w.z0 + w.z1) / 2;
      const alongX = Math.abs(w.x1 - w.x0) > Math.abs(w.z1 - w.z0);
      b.add(rbox(alongX ? len : 0.3, 0.3, alongX ? 0.3 : len, 0.03, 2), col, cx, H - 0.15, cz);
      const zs = len > 13 ? [w.z0 + 0.2, -12.2, -6, -0.2] : len > 9 ? [-6] : [];
      for (const z of zs) {
        if (alongX) continue;
        b.add(rbox(0.4, H, 0.4, 0.04, 2), col, cx, H / 2, z);
        this.colliders.push({ x0: cx - 0.2, z0: z - 0.2, x1: cx + 0.2, z1: z + 0.2 });
        this.physBoxes.push([cx, H / 2, z, 0.2, H / 2, 0.2]);
      }
    }
    const [p0, p1] = LAY.part;
    if (S.stock) {
      // divisória salão/estoque (z=-12) com vão para o estoque
      this.wall(b, this.wallMat, x0, S.zB - T / 2, p0, S.zB - T / 2);
      this.wall(b, this.wallMat, p1, S.zB - T / 2, x1, S.zB - T / 2);
      this.wall(b, this.wallMat, p0, S.zB - T / 2, p1, S.zB - T / 2, 2.4, H, false);
      const frame = k.plain('doorFrame', '#e9e1dc', 0.4);
      for (const x of [p0, p1]) b.add(rbox(0.08, 2.4, 0.26, 0.02, 1), frame, x, 1.2, S.zB - T / 2);
      b.add(rbox(p1 - p0 + 0.08, 0.08, 0.26, 0.02, 1), frame, (p0 + p1) / 2, 2.42, S.zB - T / 2);
      // estoque: paredes de concreto e porta de enrolar nos fundos
      const bd = LAY.backDoor;
      this.wall(b, con, x0, LAY.zBack - T / 2, -bd, LAY.zBack - T / 2);
      this.wall(b, con, bd, LAY.zBack - T / 2, x1, LAY.zBack - T / 2);
      this.wall(b, con, -bd, LAY.zBack - T / 2, bd, LAY.zBack - T / 2, 2.8, H, false);
      // estante metálica e faixa amarela de descarga
      const rack = k.plain('rack', '#5a6a80', 0.5, 0.6);
      const rackW = k.plain('rackWood', '#c8a070', 0.8);
      const rx = -5;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(new THREE.BoxGeometry(0.05, 2.4, 0.05), rack, rx + 0.4 + (sx + 1) * 1.1, 1.2, LAY.zBack + 0.5 + (sz + 1) * 0.25);
      for (const y of [0.3, 1.1, 1.9]) b.add(new THREE.BoxGeometry(2.3, 0.04, 0.6), rackW, rx + 1.5, y, LAY.zBack + 0.75);
      this.colliders.push({ x0: rx + 0.3, z0: LAY.zBack + 0.4, x1: rx + 2.7, z1: LAY.zBack + 1.1 });
      this.physBoxes.push([rx + 1.5, 1.2, LAY.zBack + 0.75, 1.2, 1.2, 0.35]);
      const yel = k.plain('yellow', '#f2c21a', 0.7);
      for (let i = 0; i < 2; i++) b.add(new THREE.BoxGeometry(3.4, 0.004, 0.08), yel, 0, 0.004, LAY.zBack + 0.4 + i * 2.6);
      // porta de enrolar (anima)
      const sh = new THREE.Mesh(new THREE.BoxGeometry(bd * 2, 2.8, 0.06), k.surf('shutterBack', 'shutter', { rough: 1, envK: 0.6, metal: 0.5 }));
      sh.position.set(0, 1.4, LAY.zBack - 0.05);
      this.shell.add(sh);
      this.shutter = sh;
    }
    if (r.walls) {
      // mural da marca na parede do fundo do salão
      const backPending = P === STAGES[1];
      const mw = Math.min(3.1, (S.stock ? p0 - O.x0 : O.x1 - O.x0) - 0.8);
      const mx = S.stock ? (O.x0 + p0) / 2 : (O.x0 + O.x1) / 2;
      if (!backPending && mw > 1.2) {
        const L = logoRelevo(k, 'mural', mw, 0.045);
        const mz = O.zB + (S.stock ? 0.002 : 0.022);
        b.add(L.g.front, L.front, mx, 2.83, mz);
        b.add(L.g.side, L.side, mx, 2.83, mz);
      }
      decorar(k, b, {
        x0: O.x0,
        x1: O.x1,
        zB: O.zB,
        gap: S.stock ? [p0, p1] : null,
        left: !isP(O.x0, O.zB, O.x0, 0),
        right: !isP(O.x1, O.zB, O.x1, 0),
        back: !backPending,
        logo: [mx - mw / 2 - 0.1, mx + mw / 2 + 0.1],
        light: r.light,
      });
    }
    // rodapé e faixa de AO no encontro parede/chão (salão aberto)
    const ao = k.aoMat();
    const aoStrip = (xa: number, za: number, xb: number, zb: number, nx: number, nz: number) => {
      const len = Math.hypot(xb - xa, zb - za);
      const g = new THREE.PlaneGeometry(len, 0.35);
      g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, ao);
      m.position.set((xa + xb) / 2 + nx * 0.175, 0.006, (za + zb) / 2 + nz * 0.175);
      m.rotation.y = Math.atan2(xb - xa, zb - za) - Math.PI / 2;
      m.renderOrder = -1;
      this.shell.add(m);
      const g2 = new THREE.PlaneGeometry(len, 0.5);
      const m2 = new THREE.Mesh(g2, ao);
      m2.rotation.y = Math.atan2(nx, nz);
      m2.rotation.z = Math.PI;
      m2.position.set((xa + xb) / 2 + nx * 0.012, 0.25, (za + zb) / 2 + nz * 0.012);
      this.shell.add(m2);
    };
    aoStrip(O.x0, O.zB, O.x0, 0, 1, 0);
    aoStrip(O.x1, O.zB, O.x1, 0, -1, 0);
    if (S.stock) {
      aoStrip(O.x0, O.zB, p0, O.zB, 0, 1);
      aoStrip(p1, O.zB, O.x1, O.zB, 0, 1);
    } else aoStrip(O.x0, O.zB, O.x1, O.zB, 0, 1);
    const skirt = k.plain('skirt', '#ffffff', 0.35);
    b.add(new THREE.BoxGeometry(0.02, 0.1, -O.zB), skirt, O.x0 + 0.03, 0.05, O.zB / 2);
    b.add(new THREE.BoxGeometry(0.02, 0.1, -O.zB), skirt, O.x1 - 0.03, 0.05, O.zB / 2);
    for (const [xa, xb] of S.stock ? [[O.x0, p0 - 0.04], [p1 + 0.04, O.x1]] : [[O.x0, O.x1]]) if (xb - xa > 0.05) b.add(new THREE.BoxGeometry(xb - xa, 0.1, 0.02), skirt, (xa + xb) / 2, 0.05, O.zB + 0.03);
    // teto
    const ceil = k.surf('ceiling', 'ceiling', { rough: 1, envK: 0.2 });
    ceil.emissive.set('#ffffff');
    ceil.emissiveIntensity = r.light >= 1 ? 0.32 : 0.12;
    ceil.emissiveMap = ceil.map;
    const cg = new THREE.PlaneGeometry(x1 - x0, -zEnd);
    cg.rotateX(Math.PI / 2);
    b.addW(cg, ceil, (x0 + x1) / 2, H, zEnd / 2);
    // laje acima do teto até a fachada (o prédio inteiro, x -9..9)
    b.addW(new THREE.BoxGeometry(18.36, 0.3, -LAY.zBack), con, 0, H + 0.18, LAY.zBack / 2);
    if (!r.walls) {
      // placas do forro faltando + fios pendurados
      const hole = k.plain('ceilHole', '#141012', 1);
      const cxm = (O.x0 + O.x1) / 2;
      for (const [hx, hz] of [[-1.4, -2.6], [1.2, -4.4], [-0.6, O.zB * 0.8], [1.6, -1.4]]) b.add(new THREE.PlaneGeometry(0.6, 0.6).rotateX(Math.PI / 2), hole, cxm + hx, H - 0.005, hz);
      const wire = k.plain('wire', '#222', 0.6);
      b.add(new THREE.CylinderGeometry(0.008, 0.008, 0.9, 4), wire, cxm + 1.2, H - 0.45, -4.4, 0.3, 0, 0.2);
    }
    this.shell.add(b.build({ receive: true, shadow: k.tier >= 3 }));
  }

  /** fundos do prédio (beco): parede das salas vizinhas, portas de serviço, calha, medidores e exaustores */
  private backs(b: Builder, own: [number, number] | null): void {
    const k = this.kit;
    const con = k.surf('concreteWall', 'concrete', { rough: 1, color: '#d8d4cf' });
    const zc = LAY.zBack - T / 2;
    const zf = LAY.zBack - T; // face de fora
    const gaps: [number, number][] = own ? [[-9.2, own[0]], [own[1], 9.2]] : [[-9.2, 9.2]];
    for (const [xa, xb] of gaps) if (xb - xa > 0.1) this.wall(b, con, xa, zc, xb, zc);
    const alu = k.plain('fundoAlu', '#a9aeb2', 0.45, 0.7);
    const esc = k.plain('ferroE', '#2a2b30', 0.7, 0.5);
    const porta = k.plain('fundoPorta', '#5d6f68', 0.55, 0.3);
    const cinza = k.plain('fundoCx', '#c3c5c2', 0.5, 0.3);
    // barra de tinta e pingadeira do rodapé, rufo em cima
    const bd = LAY.backDoor;
    for (const [xa, xb] of own ? [[-9.2, -bd - 0.12], [bd + 0.12, 9.2]] : [[-9.2, 9.2]]) {
      b.addW(new THREE.BoxGeometry(xb - xa, 1.05, 0.03), k.surf('fundoBarra', 'plaster', { rough: 1, envK: 0.25, color: isGrocery() ? '#7e9a78' : '#b98a9a' }), (xa + xb) / 2, 0.525, zf - 0.012);
      b.add(rbox(xb - xa, 0.05, 0.05, 0.01, 1), cinza, (xa + xb) / 2, 1.07, zf - 0.02);
    }
    b.add(rbox(18.6, 0.1, 0.3, 0.02, 1), cinza, 0, LAY.H + 0.36, LAY.zBack - T + 0.02);
    // calha e descidas
    b.add(rbox(18.5, 0.12, 0.13, 0.03, 1), alu, 0, LAY.H + 0.12, zf - 0.12);
    for (const x of [-9, -3.4, 3.4, 9]) {
      b.add(new THREE.CylinderGeometry(0.045, 0.045, LAY.H - 0.1, 10), alu, x, LAY.H / 2 + 0.05, zf - 0.09);
      for (const y of [0.6, 2.4]) b.add(rbox(0.14, 0.04, 0.1, 0.01, 1), esc, x, y, zf - 0.06);
      b.add(new THREE.CylinderGeometry(0.045, 0.05, 0.16, 10), alu, x, 0.1, zf - 0.13, -0.7);
    }
    if (own) {
      // moldura da porta de enrolar, caixa do rolo, luminária, protetores e soleira
      for (const s of [-1, 1]) {
        b.add(rbox(0.12, 2.86, 0.1, 0.02, 1), esc, s * (bd + 0.05), 1.43, zf - 0.03);
        b.add(rbox(0.16, 0.9, 0.16, 0.03, 2), k.plain('yellow', '#f2c21a', 0.7), s * (bd + 0.24), 0.45, zf - 0.1);
        for (const y of [0.25, 0.65]) b.add(rbox(0.165, 0.12, 0.165, 0.03, 2), esc, s * (bd + 0.24), y, zf - 0.1);
      }
      b.add(rbox(bd * 2 + 0.3, 0.34, 0.3, 0.05, 2), alu, 0, 2.98, zf - 0.13);
      b.add(rbox(bd * 2 + 0.2, 0.05, 0.36, 0.01, 1), con, 0, 0.012, LAY.zBack - 0.1);
    }
    // luminárias
    for (const x of [-6.2, 0, 6.2]) {
      b.add(rbox(0.3, 0.1, 0.24, 0.03, 2), esc, x, x ? 2.75 : 3.28, zf - 0.13);
      b.add(rbox(0.24, 0.03, 0.18, 0.01, 1), k.plain('streetLamp', '#fff6e0', 0.4, 0, { emissive: '#ffe8b0', ei: 0.4 }), x, x ? 2.69 : 3.22, zf - 0.13);
    }
    // portas de serviço das salas vizinhas, medidores, exaustor e ar-condicionado
    for (const x of [-7.6, 7.6]) {
      b.add(rbox(1.0, 2.14, 0.05, 0.015, 1), esc, x, 1.07, zf - 0.02);
      b.add(rbox(0.88, 2.04, 0.05, 0.015, 1), porta, x, 1.04, zf - 0.045);
      for (let i = 0; i < 5; i++) b.add(new THREE.BoxGeometry(0.5, 0.025, 0.02), esc, x, 0.3 + i * 0.05, zf - 0.075);
      b.add(rbox(0.04, 0.16, 0.05, 0.012, 1), alu, x + 0.34, 1.05, zf - 0.09);
      b.add(rbox(1.2, 0.05, 0.42, 0.015, 1), cinza, x, 2.28, zf - 0.2);
    }
    for (let i = 0; i < 3; i++) {
      const x = -5.5 + i * 0.42;
      b.add(rbox(0.32, 0.42, 0.16, 0.03, 2), cinza, x, 1.6, zf - 0.09);
      b.add(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 18).rotateX(Math.PI / 2), k.glass('fundoVidro', '#bcd0d8', 0.5), x, 1.66, zf - 0.18);
      b.add(new THREE.CylinderGeometry(0.014, 0.014, 1.2, 6), esc, x, 2.4, zf - 0.05);
    }
    b.add(rbox(0.94, 0.68, 0.36, 0.05, 2), cinza, 5.2, 2.5, zf - 0.24);
    b.add(new THREE.CylinderGeometry(0.27, 0.27, 0.03, 24).rotateX(Math.PI / 2), esc, 5.05, 2.5, zf - 0.42);
    for (let i = 0; i < 7; i++) b.add(new THREE.BoxGeometry(0.5, 0.012, 0.012), alu, 5.05, 2.29 + i * 0.07, zf - 0.44);
    for (const s of [-1, 1]) b.add(rbox(0.04, 0.05, 0.42, 0.01, 1), esc, 5.2 + s * 0.36, 2.13, zf - 0.2);
  }

  /** parede que o jogador quebra com a marreta: caixa com tinta do lado da loja e tijolo do outro + rachaduras */
  private buildBreakWall(w: Seg, y1: number, brick: THREE.Material): void {
    const alongX = Math.abs(w.x1 - w.x0) > Math.abs(w.z1 - w.z0);
    const len = alongX ? Math.abs(w.x1 - w.x0) : Math.abs(w.z1 - w.z0);
    const cx = (w.x0 + w.x1) / 2;
    const cz = (w.z0 + w.z1) / 2;
    const th = 0.22;
    const g = new THREE.BoxGeometry(alongX ? len : th, y1, alongX ? th : len);
    g.translate(cx, y1 / 2, cz);
    uvMeters(g);
    g.translate(-cx, -y1 / 2, -cz);
    // lado da loja: para onde fica o salão aberto
    const O = stageOf(this.r);
    const shopSide = alongX ? 1 : cx <= O.x0 + 0.01 ? 1 : -1;
    // ordem das faces: +x, -x, +y, -y, +z, -z
    const mats: THREE.Material[] = [brick, brick, brick, brick, brick, brick];
    if (alongX) mats[shopSide > 0 ? 4 : 5] = this.wallMat;
    else mats[shopSide > 0 ? 0 : 1] = this.wallMat;
    const m = new THREE.Mesh(g, mats);
    m.position.set(cx, y1 / 2, cz);
    m.receiveShadow = true;
    this.shell.add(m);
    // rachaduras (os dois lados)
    this.crackCv = crackCanvas(1);
    this.crackTex = new THREE.CanvasTexture(this.crackCv);
    this.crackTex.colorSpace = THREE.SRGBColorSpace;
    const cm = new THREE.MeshStandardMaterial({ map: this.crackTex, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 });
    for (const sd of [1, -1]) {
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(len - 0.1, 6), Math.min(y1 - 0.1, 2.6)), cm);
      pl.position.set(cx + (alongX ? 0 : sd * (th / 2 + 0.005)), Math.min(y1, 2.7) / 2 + 0.05, cz + (alongX ? sd * (th / 2 + 0.005) : 0));
      pl.rotation.y = alongX ? (sd > 0 ? 0 : Math.PI) : sd > 0 ? Math.PI / 2 : -Math.PI / 2;
      pl.renderOrder = 2;
      this.shell.add(pl);
    }
    this.setCracks();
    const box = alongX ? { x0: Math.min(w.x0, w.x1), z0: cz - th / 2, x1: Math.max(w.x0, w.x1), z1: cz + th / 2 } : { x0: cx - th / 2, z0: Math.min(w.z0, w.z1), x1: cx + th / 2, z1: Math.max(w.z0, w.z1) };
    this.colliders.push(box);
    this.physBoxes.push([cx, y1 / 2, cz, (box.x1 - box.x0) / 2, y1 / 2, (box.z1 - box.z0) / 2]);
    this.brk = { seg: w, y1, box: new THREE.Box3(new THREE.Vector3(box.x0 - 0.05, 0, box.z0 - 0.05), new THREE.Vector3(box.x1 + 0.05, y1, box.z1 + 0.05)) };
  }
  private setCracks(): void {
    const P = pendingWall(this.r);
    if (!this.crackCv || !this.crackTex || !P) return;
    drawCracks(this.crackCv, Math.min(1, this.r.hits / Math.max(1, P.hits)));
    this.crackTex.needsUpdate = true;
  }

  /* ------------------------------ fachada ------------------------------ */
  private buildFacade(): void {
    const k = this.kit;
    const r = this.r;
    const b = new Builder();
    // o prédio inteiro é uma parede só; a máscara diz onde está pintado e onde está encardido (sem corte entre as lojas)
    const extC = isGrocery() ? '#f3f3df' : '#fbeef3';
    const ext = k.surf('facadeExt', 'plaster', { color: extC, rough: 1, envK: 0.3 });
    const extOld = ext;
    this.pele.wall(ext, '#d9cfbf', '#c6bcae');
    const metal = k.plain('frameMetal' + (r.window ? 1 : 0), r.window ? '#2c2a30' : '#5a5650', r.window ? 0.35 : 0.8, 0.6);
    const top = 5.2;
    const D = LAY.door;
    const O = stageOf(r);
    const garage = r.op <= 1;
    // parte da frente que é da loja (no bloco principal −5..5)
    const fx0 = Math.max(-5, O.x0);
    const fx1 = Math.min(5, O.x1);
    const shutterM = k.surf('shutterFront', 'shutter', { rough: 1, envK: 0.6, metal: 0.5 });
    /** sala fechada (não é da loja): porta de aço + "aluga-se" */
    const closedUnit = (xa: number, xb: number) => {
      this.wall(b, extOld, xa, 0, xb, 0, 2.8, top, false);
      b.add(new THREE.BoxGeometry(xb - xa - 0.1, 2.8, 0.08), shutterM, (xa + xb) / 2, 1.4, 0.05);
      if (!r.own) b.add(new THREE.PlaneGeometry(0.9, 0.45), k.canvasMat('rent', rentCanvas()), (xa + xb) / 2, 1.7, 0.1);
      this.colliders.push({ x0: xa, z0: -0.15, x1: xb, z1: 0.15 });
      this.physBoxes.push([(xa + xb) / 2, 1.4, 0, (xb - xa) / 2, 1.4, 0.15]);
    };
    const pillar = (xa: number, xb: number, mat: THREE.Material) => this.wall(b, mat, xa, 0, xb, 0, 0, top);
    // pilares do bloco principal (sempre)
    pillar(-5.2, -4.6, fx0 <= -5 ? ext : extOld);
    pillar(4.6, 5.2, fx1 >= 5 ? ext : extOld);
    // salas do bloco principal que ainda não são da loja
    if (fx0 > -4.6) {
      closedUnit(-4.6, fx0 - 0.2);
      pillar(fx0 - 0.2, fx0 + 0.2, ext);
    }
    if (fx1 < 4.6) {
      closedUnit(fx1 + 0.2, 4.6);
      pillar(fx1 - 0.2, fx1 + 0.2, ext);
    }
    const lx0 = fx0 > -4.6 ? fx0 + 0.2 : -4.6;
    const lx1 = fx1 < 4.6 ? fx1 - 0.2 : 4.6;
    // parede acima da frente da loja
    this.wall(b, ext, lx0, 0, lx1, 0, 2.8, top, false);
    const windows: [number, number][] = [];
    if (garage) {
      // GARAGEM: portão de enrolar inteiro (sobe quando abre)
      const gw = lx1 - lx0;
      b.add(rbox(gw + 0.1, 0.22, 0.24, 0.03, 1), k.plain('garageBox', r.door ? '#f4eef0' : '#8a847c', 0.5, 0.3), (lx0 + lx1) / 2, 2.72, 0.06);
      const gm = r.door ? k.plain('garagePink', isGrocery() ? '#bfe3a6' : '#f7c6da', 0.5, 0.4, { envK: 0.8 }) : k.surf('shutterOld', 'shutter', { rough: 1, envK: 0.5, metal: 0.5, color: '#b8b0a6' });
      const gd = new THREE.Mesh(new THREE.BoxGeometry(gw, 2.6, 0.06), gm);
      uvMeters(gd.geometry);
      gd.position.set((lx0 + lx1) / 2, 1.3, 0.02);
      // frisos horizontais
      const ribs = new Builder();
      for (let i = 0; i < 12; i++) ribs.add(new THREE.BoxGeometry(gw, 0.025, 0.03), k.plain('garageRib', r.door ? (isGrocery() ? '#8ecb74' : '#e8a8c4') : '#8a847c', 0.5, 0.4), 0, -1.25 + i * 0.22, 0.04);
      ribs.add(rbox(0.5, 0.06, 0.05, 0.02, 1), k.plain('chrome', '#e9e9ef', 0.12, 1, { envK: 1.4 }), 0, -1.15, 0.06);
      gd.add(ribs.build());
      this.facade.add(gd);
      this.garage = gd;
      // mureta lateral dos trilhos
      for (const x of [lx0, lx1]) b.add(rbox(0.07, 2.7, 0.1, 0.02, 1), metal, x, 1.35, 0.06);
      // placa da porta (aberto/fechado) num pedestal ao lado
      this.buildDoorSign(lx1 - 0.15, 0.55);
    } else {
      // vitrines dos lados da porta (só onde é loja)
      const wl: [number, number] = [lx0, -D - 0.1];
      const wr: [number, number] = [D + 0.1, lx1];
      for (const [xa, xb] of [wl, wr]) {
        if (xb - xa < 0.4) continue;
        windows.push([xa, xb]);
        b.addW(new THREE.BoxGeometry(xb - xa, 0.45, T), ext, (xa + xb) / 2, 0.225, 0);
        this.colliders.push({ x0: xa, z0: -T / 2, x1: xb, z1: T / 2 });
        this.physBoxes.push([(xa + xb) / 2, 1.4, 0, (xb - xa) / 2, 1.4, T / 2]);
        b.add(rbox(xb - xa, 0.08, 0.14, 0.02, 1), metal, (xa + xb) / 2, 0.47, 0.02);
        b.add(rbox(xb - xa, 0.08, 0.14, 0.02, 1), metal, (xa + xb) / 2, 2.78, 0.02);
        for (const xm of [xa, (xa + xb) / 2, xb]) b.add(rbox(0.08, 2.4, 0.14, 0.02, 1), metal, xm, 1.62, 0.02);
        if (r.window) b.add(new THREE.PlaneGeometry(xb - xa, 2.3), k.glass('shopGlass', '#e6f6ff', 0.09), (xa + xb) / 2, 1.62, 0.01);
        else {
          b.add(new THREE.PlaneGeometry(xb - xa, 2.3), k.glass('dirtyGlass', '#9a9078', 0.55), (xa + xb) / 2, 1.62, 0.01);
          const plank = k.surf('plank', 'wood', { rough: 1, color: '#b89a7a' });
          for (let i = 0; i < 4; i++) {
            const y = 0.8 + i * 0.55;
            b.add(rbox(xb - xa + 0.2, 0.22, 0.03, 0.01, 1), plank, (xa + xb) / 2, y, 0.06, 0, 0, (i % 2 ? 1 : -1) * 0.05);
          }
          b.add(rbox(0.2, 2.2, 0.03, 0.01, 1), plank, (xa + xb) / 2 + 0.4, 1.6, 0.09, 0, 0, 0.5);
        }
      }
      this.wall(b, ext, -D - 0.1, 0, -D, 0, 0, 2.8);
      this.wall(b, ext, D, 0, D + 0.1, 0, 0, 2.8);
      b.add(rbox(D * 2 + 0.2, 0.18, 0.2, 0.03, 1), metal, 0, 2.62, 0);
      const doorMat = r.door ? k.glass('doorGlass', '#e6f6ff', 0.2) : k.glass('doorOld', '#a89a80', 0.6);
      const leaf = () => {
        const g = new THREE.Group();
        const bb = new Builder();
        bb.add(new THREE.PlaneGeometry(D - 0.04, 2.45), doorMat, 0, 1.27, 0);
        bb.add(rbox(D, 0.06, 0.05, 0.015, 1), metal, 0, 0.03, 0);
        bb.add(rbox(D, 0.06, 0.05, 0.015, 1), metal, 0, 2.5, 0);
        bb.add(rbox(0.05, 2.5, 0.05, 0.015, 1), metal, -D / 2 + 0.025, 1.26, 0);
        bb.add(rbox(0.05, 2.5, 0.05, 0.015, 1), metal, D / 2 - 0.025, 1.26, 0);
        bb.add(rbox(0.03, 0.5, 0.05, 0.015, 1), k.plain('chrome', '#e9e9ef', 0.12, 1, { envK: 1.4 }), D / 2 - 0.12, 1.1, 0.04);
        g.add(bb.build());
        return g;
      };
      this.doorL = leaf();
      this.doorR = leaf();
      this.doorL.position.set(-D / 2, 0, 0.04);
      this.doorR.position.set(D / 2, 0, 0.04);
      this.facade.add(this.doorL, this.doorR);
      // plaquinha ABERTO/FECHADO pendurada no vidro da porta (vira)
      this.buildDoorSign(D + 0.45, 0.12, true);
    }
    // por dentro, a frente também é pintada (antes aparecia o reboco da rua e um degrau no canto)
    {
      const z = -T / 2 - 0.01;
      const fill = (xa: number, xb: number, y0: number, y1: number) => xb - xa > 0.02 && b.addW(new THREE.BoxGeometry(xb - xa, y1 - y0, 0.02), this.wallMat, (xa + xb) / 2, (y0 + y1) / 2, z);
      fill(O.x0, O.x1, 2.8, LAY.H + 0.02);
      const open: [number, number, number][] = garage ? [[lx0, lx1, 0]] : [[lx0, -D - 0.1, 0.45], [-D, D, 0], [D + 0.1, lx1, 0.45]];
      if (O.x0 <= -9) open.unshift([-8.8, -5.2, 0.45]);
      if (O.x1 >= 9) open.push([5.2, 8.8, 0.45]);
      let x = O.x0;
      for (const [xa, xb, sill] of open) {
        fill(x, xa, -0.02, 2.8);
        if (sill) fill(xa, xb, -0.02, sill);
        x = xb;
      }
      fill(x, O.x1, -0.02, 2.8);
    }
    // toldo listrado sobre a frente da loja
    const aw = Math.min(9.6, lx1 - lx0 + 0.2);
    const acx = (lx0 + lx1) / 2;
    {
      const [ca, cb] = r.walls ? (isGrocery() ? ['#3f9a45', '#f6f4e6'] : ['#f06fa4', '#fff6f4']) : ['#a89a92', '#cfc6bc'];
      toldoListrado(k, b, acx - aw / 2, acx + aw / 2, 3.24, 1.15, 0.46, ca, cb);
    }
    if (r.walls) {
      // revestimento de mármore nos pilares + faixa (lintel) e rodapé de granito escuro
      const marble = k.surf('facadeMarble', 'marble', { rough: 0.7, envK: 1.1 });
      const granite = k.plain('granite', '#2e2a30', 0.25, 0.1, { envK: 1.2 });
      const pil: [number, number][] = [
        [lx0 - 0.65, lx0 + 0.05],
        [lx1 - 0.05, lx1 + 0.65],
      ];
      if (!garage) pil.push([-D - 0.14, -D + 0.02], [D - 0.02, D + 0.14]);
      for (const [xa, xb] of pil) b.addW(rbox(xb - xa, 2.8, 0.06, 0.015, 1), marble, (xa + xb) / 2, 1.4, 0.13);
      b.addW(rbox(lx1 - lx0 + 1.3, 0.42, 0.08, 0.02, 1), marble, acx, 3.0, 0.14);
      b.add(rbox(lx1 - lx0 + 1.3, 0.22, 0.1, 0.02, 1), granite, acx, 0.11, 0.15);
      if (!garage) {
        for (const sx of [-1, 1]) {
          b.add(rbox(0.6, 0.55, 0.6, 0.06, 2), k.plain('planter', '#f4eef0', 0.35, 0, { envK: 1 }), sx * 1.75, 0.275, 0.75);
          const pl = buildFurniture(k, 'plant').group;
          pl.position.set(sx * 1.75, 0.15, 0.75);
          pl.scale.setScalar(1.05);
          this.facade.add(pl);
          this.colliders.push({ x0: sx * 1.75 - 0.3, z0: 0.45, x1: sx * 1.75 + 0.3, z1: 1.05 });
        }
        // vitrine: pódios com produtos em destaque
        const podM = k.plain('podium', '#fbf6f8', 0.3, 0, { envK: 0.9 });
        const podG = k.plain('podiumGold', '#d6ad6a', 0.26, 1, { envK: 1.2 });
        const show = PRODUCTS.filter((p) => p.tier === 3);
        let si = 0;
        for (const [xa, xb] of windows)
          for (let x = xa + 0.55; x < xb - 0.4; x += 0.9) {
            const h = [0.55, 0.85, 0.4][si % 3];
            b.add(new THREE.CylinderGeometry(0.28, 0.3, h, 28), podM, x, h / 2, -0.55);
            b.add(new THREE.CylinderGeometry(0.29, 0.29, 0.015, 28), podG, x, h, -0.55);
            if (r.window) {
              const pm = productMesh(k, show[si % show.length]);
              pm.position.set(x, h + 0.008, -0.55);
              pm.scale.setScalar(1.6);
              pm.rotation.y = 0.3 * Math.sign(x);
              this.facade.add(pm);
            }
            si++;
          }
      } else {
        // garagem caprichada: vasinhos nas pontas
        for (const x of [lx0 - 0.35, lx1 + 0.35]) {
          b.add(rbox(0.45, 0.45, 0.45, 0.05, 2), k.plain('planter', '#f4eef0', 0.35, 0, { envK: 1 }), x, 0.225, 0.5);
          const pl = buildFurniture(k, 'plant').group;
          pl.position.set(x, 0.1, 0.5);
          pl.scale.setScalar(0.8);
          this.facade.add(pl);
        }
      }
    }
    // luz de dentro "vazando" na calçada
    if (r.light >= 1 && (r.window || garage)) {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const x = c.getContext('2d')!;
      const g = x.createRadialGradient(32, 0, 2, 32, 0, 64);
      g.addColorStop(0, 'rgba(255,225,200,.35)');
      g.addColorStop(1, 'rgba(255,225,200,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, 64, 64);
      const m = k.canvasMat('spill', c, { basic: true, transparent: true }) as THREE.MeshBasicMaterial;
      m.blending = THREE.AdditiveBlending;
      m.depthWrite = false;
      const spots: [number, number][] = garage ? [[lx0, lx1]] : windows;
      for (const [xa, xb] of spots) b.add(new THREE.PlaneGeometry(xb - xa, 2.2).rotateX(-Math.PI / 2), m, (xa + xb) / 2, 0.012, 1.1);
    }
    // salas laterais (ampliações): fechadas até abrir
    for (const [ex, open] of [
      [7, O.x1 >= 9],
      [-7, O.x0 <= -9],
    ] as const) {
      const xa = ex - 2;
      const xb = ex + 2;
      this.wall(b, open ? ext : extOld, ex > 0 ? xb - 0.2 : xa - 0.2, 0, ex > 0 ? xb + 0.2 : xa + 0.2, 0, 0, top);
      if (!open) closedUnit(ex > 0 ? xa + 0.2 : xa + 0.2, ex > 0 ? xb - 0.2 : xb - 0.2);
      else {
        this.wall(b, ext, xa + 0.2, 0, xb - 0.2, 0, 2.8, top, false);
        b.addW(new THREE.BoxGeometry(xb - xa - 0.4, 0.45, T), ext, ex, 0.225, 0);
        b.add(new THREE.PlaneGeometry(xb - xa - 0.4, 2.3), k.glass('shopGlass', '#e6f6ff', 0.09), ex, 1.62, 0.01);
        b.add(rbox(xb - xa - 0.4, 0.08, 0.14, 0.02, 1), metal, ex, 2.78, 0.02);
        this.colliders.push({ x0: xa, z0: -0.15, x1: xb, z1: 0.15 });
        this.physBoxes.push([ex, 1.4, 0, 2, 1.4, 0.15]);
      }
    }
    // prédio próprio: plaquinha dourada
    if (r.own) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 96;
      const x = c.getContext('2d')!;
      const g = x.createLinearGradient(0, 0, 0, 96);
      g.addColorStop(0, '#fbe7a8');
      g.addColorStop(1, '#d6ad6a');
      x.fillStyle = g;
      x.fillRect(0, 0, 256, 96);
      x.strokeStyle = '#8a6420';
      x.lineWidth = 6;
      x.strokeRect(4, 4, 248, 88);
      fitLogo(x, 128, 48, 40, 226);
      b.add(new THREE.PlaneGeometry(0.7, 0.26), k.canvasMat('ownPlaque', c, { rough: 0.3 }), lx0 - 0.35, 1.9, 0.17);
    }
    // marquise de concreto (o prédio todo)
    // cimalha com dentes, platibanda e rufo (o prédio todo)
    const mol = k.plain('ruaMol', '#f3eee4', 0.6, 0, { envK: 0.4 });
    // cimalha e dentes não fazem sombra própria (a do mapa fica serrilhada nesse ângulo).
    // O escuro debaixo deles é uma faixa macia assada
    const den = new Builder();
    den.add(rbox(18.7, 0.16, 0.62, 0.03, 1), mol, 0, top + 0.02, 0.26);
    den.add(rbox(18.5, 0.12, 0.44, 0.03, 1), mol, 0, top - 0.12, 0.2);
    den.add(new THREE.PlaneGeometry(18.4, 0.6), k.aoMat(), 0, top - 0.48, 0.108);
    for (let i = 0; i < 42; i++) den.add(new THREE.BoxGeometry(0.17, 0.13, 0.2), mol, -9 + i * 0.439, top - 0.24, 0.2);
    den.addW(new THREE.BoxGeometry(18.4, 0.7, 0.26), ext, 0, top + 0.4, 0);
    den.add(rbox(18.6, 0.09, 0.4, 0.02, 1), mol, 0, top + 0.78, 0);
    this.facade.add(den.build({ receive: true }));
    this.facade.add(b.build({ receive: true, shadow: k.tier >= 3 }));
  }
  /** plaquinha "ABERTO"/"FECHADO" (frente/verso) — o jogador vira tocando nela */
  private buildDoorSign(x: number, z: number, hang = false): void {
    const k = this.kit;
    const mk = (open: boolean) => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 128;
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff';
      g.beginPath();
      g.roundRect(4, 4, 248, 120, 18);
      g.fill();
      g.fillStyle = open ? '#2fa35a' : isGrocery() ? '#d8412f' : '#e8336f';
      g.beginPath();
      g.roundRect(14, 14, 228, 100, 12);
      g.fill();
      g.fillStyle = '#fff';
      // ícone: porta aberta / cadeado (sem texto: criança não precisa ler)
      if (open) {
        g.fillRect(70, 30, 70, 70);
        g.fillStyle = open ? '#2fa35a' : isGrocery() ? '#d8412f' : '#e8336f';
        g.fillRect(80, 40, 50, 60);
        g.fillStyle = '#fff';
        g.beginPath();
        g.moveTo(130, 40);
        g.lineTo(165, 30);
        g.lineTo(165, 108);
        g.lineTo(130, 100);
        g.fill();
        g.beginPath();
        g.arc(190, 64, 10, 0, 7);
        g.fill();
      } else {
        g.lineWidth = 12;
        g.strokeStyle = '#fff';
        g.beginPath();
        g.arc(128, 54, 20, Math.PI, 0);
        g.stroke();
        g.fillRect(96, 54, 64, 50);
      }
      return c;
    };
    const grp = new THREE.Group();
    const mo = k.canvasMat('dsOpen', mk(true), { rough: 0.6 });
    const mc = k.canvasMat('dsClosed', mk(false), { rough: 0.6 });
    const pf = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.21), mo);
    pf.position.z = 0.006;
    const pb = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.21), mc);
    pb.rotation.y = Math.PI;
    pb.position.z = -0.006;
    const card = new THREE.Group();
    card.add(pf, pb, new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.23, 0.008), k.plain('dsEdge', '#ffffff', 0.5)));
    grp.add(card);
    if (hang) {
      // cordinha na porta de vidro
      const cord = k.plain('cord', '#2a2a2a', 0.6);
      const b = new Builder();
      b.add(new THREE.CylinderGeometry(0.004, 0.004, 0.22, 4), cord, -0.1, 0.18, 0, 0, 0, -0.5);
      b.add(new THREE.CylinderGeometry(0.004, 0.004, 0.22, 4), cord, 0.1, 0.18, 0, 0, 0, 0.5);
      grp.add(b.build());
      grp.position.set(x, 1.45, z);
    } else {
      // pedestal (garagem)
      const b = new Builder();
      b.add(new THREE.CylinderGeometry(0.025, 0.025, 1.2, 8), k.plain('dsPole', '#2c2a30', 0.4, 0.7), 0, -0.62, 0);
      b.add(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 16), k.plain('dsPole', '#2c2a30', 0.4, 0.7), 0, -1.2, 0);
      grp.add(b.build());
      grp.position.set(x, 1.22, z);
    }
    this.facade.add(grp);
    this.doorSign = card;
    this.signFlip = this.signOpen ? 0 : Math.PI;
    card.rotation.y = this.signFlip;
    this.doorSignPos.set(grp.position.x, grp.position.y, grp.position.z);
  }
  readonly doorSignPos = new THREE.Vector3(1.4, 1.45, 0.12);

  private buildSign(): void {
    const k = this.kit;
    const r = this.r;
    const O = stageOf(r);
    const fx0 = Math.max(-4.6, O.x0 + 0.2);
    const fx1 = Math.min(4.6, O.x1 - 0.2);
    const w = Math.min(6.2, fx1 - fx0 - 0.4);
    const h = (w * 220) / 1024;
    const cx = (fx0 + fx1) / 2;
    const y = 4.2;
    const b = new Builder();
    if (r.sign === 'none') {
      b.add(new THREE.PlaneGeometry(w, h), k.canvasMat('sign-none', signCanvas('none', 1024, 220), { rough: 0.6 }), cx, y, 0.115);
      this.signG.add(b.build());
      return;
    }
    const gro = isGrocery();
    const id = r.sign;
    const gold = k.plain('gold', '#d6ad6a', 0.26, 1, { envK: 1.2 });
    // painel de fundo com moldura
    const [bg, bgM] = ({ simple: [gro ? '#f4f7e4' : '#fff3ee', 0.7], box: [gro ? '#1f5a2f' : '#8c1f58', 0.38], neon: [gro ? '#0e2016' : '#22101f', 0.3], gold: [gro ? '#eef0e2' : '#f6e9e4', 0.35], flowers: ['#3f7a3e', 0.9] } as const)[id];
    b.add(rbox(w + 0.12, h + 0.1, 0.12, 0.045, 3), k.plain('signBg' + id, bg, bgM, 0, { envK: 0.8 }), cx, y, 0.16);
    const fr = id === 'simple' ? k.plain('signFr', gro ? '#4c9a4c' : '#e0568f', 0.5) : gold;
    for (const s of [-1, 1]) {
      b.add(rbox(w + 0.2, 0.05, 0.17, 0.02, 2), fr, cx, y + s * (h / 2 + 0.06), 0.165);
      b.add(rbox(0.05, h + 0.16, 0.17, 0.02, 2), fr, cx + s * (w / 2 + 0.075), y, 0.165);
    }
    const L = logoRelevo(k, id, w * 0.95, id === 'simple' ? 0.02 : id === 'neon' ? 0.05 : 0.085);
    b.add(L.g.front, id === 'gold' ? gold : L.front, cx, y, 0.222);
    b.add(L.g.side, id === 'gold' ? gold : L.side, cx, y, 0.222);
    if (id === 'neon' || id === 'box') {
      // luz que as letras jogam no painel
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 110;
      const q = c.getContext('2d')!;
      q.filter = 'blur(9px)';
      fitLogo(q, 256, 55, 70, 470, { light: true, color: gro ? '#5fe06a' : themed('#ff4fa0') });
      const gm = k.canvasMat('signGlow' + id, c, { basic: true, transparent: true }) as THREE.MeshBasicMaterial;
      gm.blending = THREE.AdditiveBlending;
      gm.depthWrite = false;
      gm.opacity = id === 'neon' ? 0.95 : 0.4;
      b.add(new THREE.PlaneGeometry(w * 0.95, (w * 0.95 * 220) / 1024), gm, cx, y, 0.2235);
    }
    if (id === 'flowers') {
      const fl = [k.plain('fl1', isGrocery() ? '#ffd34a' : '#ff9ac4', 0.6), k.plain('fl2', '#ffffff', 0.6), k.plain('fl3', isGrocery() ? '#ff9a2e' : '#ff5fa2', 0.6)];
      const lf = [k.plain('ruaF1', '#4f8f42', 0.7, 0, { envK: 0.4 }), k.plain('ruaF2', '#6fae52', 0.7, 0, { envK: 0.4 })];
      const n = 64;
      for (let i = 0; i < n; i++) {
        const t = (i / n) * 2 * (w + h);
        const [px, py] = t < w ? [t, 0] : t < w + h ? [w, t - w] : t < 2 * w + h ? [2 * w + h - t, h] : [0, 2 * (w + h) - t];
        const X = cx - w / 2 + px;
        const Y = y - h / 2 + py;
        for (let j = 0; j < 3; j++) folha(b, lf[(i + j) % 2], X, Y, 0.22, 0, 1.3 + Math.sin(i * 3 + j) * 0.5, 0.2, 0.09);
        // rosa: miolo + pétalas em volta
        const m = fl[i % 3];
        const s = 0.05 + (i % 3) * 0.014;
        b.add(new THREE.IcosahedronGeometry(s * 0.7, 1), m, X, Y, 0.3);
        for (let q = 0; q < 6; q++) b.add(new THREE.IcosahedronGeometry(s, 0), m, X + Math.cos(q * 1.047) * s, Y + Math.sin(q * 1.047) * s, 0.27, 0.4, q, q * 1.047, 1, 0.75, 0.4);
      }
    }
    // luminárias pescoço de ganso por cima
    const iron = k.plain('ferroE', '#2a2b30', 0.7, 0.5);
    const nl = Math.max(2, Math.round(w / 1.7));
    for (let i = 0; i < nl; i++) {
      const X = cx - w / 2 + ((i + 0.5) * w) / nl;
      const top = y + h / 2 + 0.12;
      const crv = new THREE.CatmullRomCurve3([[top, 0.12], [top + 0.17, 0.22], [top + 0.2, 0.42], [top + 0.08, 0.56]].map(([a, c]) => new THREE.Vector3(0, a, c)));
      b.add(new THREE.TubeGeometry(crv, 10, 0.014, 6), iron, X, 0, 0);
      b.add(new THREE.CylinderGeometry(0.03, 0.095, 0.1, 14, 1), iron, X, top + 0.05, 0.6, -0.5);
      b.add(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 14), k.plain('ruaLuz', '#fff6e0', 0.5, 0, { emissive: '#ffe6b0', ei: 1.4 }), X, top + 0.003, 0.575, -0.5);
    }
    this.signG.add(b.build({ shadow: k.tier >= 3 }));
  }

  /* ------------------------------ luzes ------------------------------ */
  private buildLights(): void {
    const k = this.kit;
    const r = this.r;
    const O = stageOf(r);
    const S = ownedStage(r);
    const { x0, x1, zB } = O;
    const b = new Builder();
    const H = LAY.H;
    this.flick = null;
    const cx = (x0 + x1) / 2;
    const cz = zB / 2;
    if (r.light === 0) {
      const m = k.plain('bulbOld', '#fff4d0', 0.4, 0, { emissive: '#ffe0a0', ei: 1.5 });
      this.flick = m;
      b.add(new THREE.CylinderGeometry(0.006, 0.006, 0.6, 4), k.plain('wire', '#222', 0.6), cx, H - 0.3, cz);
      b.add(new THREE.SphereGeometry(0.06, 10, 8), m, cx, H - 0.65, cz);
    } else if (r.light === 1) {
      const m = k.plain('panelLed', '#ffffff', 0.5, 0, { emissive: '#ffffff', ei: 1.1 });
      for (let x = x0 + 1.25; x < x1 - 0.5; x += 2.5) for (let z = -2; z > zB; z -= 3.3) b.add(rbox(1.2, 0.04, 0.3, 0.01, 1), m, x, H - 0.02, z);
    } else if (r.light === 2) {
      const m = k.plain('spotLed', '#fffaf0', 0.5, 0, { emissive: '#fff0d8', ei: 2.2 });
      const ring = k.plain('spotRing', '#f0f0f0', 0.3, 0.6);
      for (let x = x0 + 0.9; x < x1 - 0.3; x += 1.6)
        for (let z = -1.5; z > zB; z -= 1.8) {
          b.add(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 14), ring, x, H - 0.01, z);
          b.add(new THREE.CircleGeometry(0.06, 14).rotateX(Math.PI / 2), m, x, H - 0.022, z);
        }
    } else {
      const shadeM = k.plain('pendShade', '#e9b7c8', 0.3, 0.6, { envK: 1.2, side: THREE.DoubleSide });
      const inner = k.plain('pendInner', '#fff6ea', 0.6, 0, { emissive: '#ffe8cc', ei: 1.2, side: THREE.BackSide });
      const bulb = k.plain('pendBulb', '#fff', 0.3, 0, { emissive: '#ffe2b8', ei: 2.4 });
      const cord = k.plain('cord', '#2a2a2a', 0.6);
      const gold = k.plain('gold', '#d6ad6a', 0.26, 1, { envK: 1.2 });
      const prof = [new THREE.Vector2(0.03, 0.2), new THREE.Vector2(0.05, 0.19), new THREE.Vector2(0.09, 0.14), new THREE.Vector2(0.15, 0.06), new THREE.Vector2(0.2, 0.0)];
      for (let x = x0 + 1.25; x < x1 - 0.5; x += 2.2)
        for (let z = -2; z > zB; z -= 2.6) {
          b.add(new THREE.CylinderGeometry(0.004, 0.004, 0.9, 4), cord, x, H - 0.45, z);
          b.add(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 12), gold, x, H - 0.01, z);
          b.add(new THREE.LatheGeometry(prof, 22), shadeM, x, H - 1.1, z);
          b.add(new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(p.x * 0.97, p.y - 0.004)), 22), inner, x, H - 1.1, z);
          b.add(new THREE.SphereGeometry(0.045, 10, 8), bulb, x, H - 1.06, z);
        }
      const m = k.plain('spotLed', '#fffaf0', 0.5, 0, { emissive: '#fff0d8', ei: 2.2 });
      for (let x = x0 + 0.6; x < x1; x += 1.6) b.add(new THREE.CircleGeometry(0.05, 12).rotateX(Math.PI / 2), m, x, H - 0.012, -0.8);
    }
    // estoque: luminária fluorescente
    if (O.stock) b.add(rbox(1.2, 0.05, 0.18, 0.02, 1), k.plain('fluor', '#ffffff', 0.5, 0, { emissive: '#f4fbff', ei: 1 }), 0, H - 0.04, -14);
    // sala comprada e ainda fechada: lâmpada pelada
    const nr = diffRect(S, O);
    if (nr) {
      const m = k.plain('bulbBare', '#fff4d0', 0.4, 0, { emissive: '#ffe0a0', ei: 1.2 });
      const bx = (nr.x0 + nr.x1) / 2;
      const bz = (nr.z0 + nr.z1) / 2;
      b.add(new THREE.CylinderGeometry(0.006, 0.006, 0.5, 4), k.plain('wire', '#222', 0.6), bx, H - 0.25, bz);
      b.add(new THREE.SphereGeometry(0.05, 10, 8), m, bx, H - 0.55, bz);
    }
    this.lightsG.add(b.build());
    // "luz assada": manchas suaves de luz no chão e nas paredes embaixo das luminárias (aditivo, barato)
    const pools = new Builder();
    const warm = !isGrocery();
    const pm = k.canvasMat('pool' + (warm ? 'w' : 'c'), poolCanvas(warm ? '255,226,190' : '235,242,255'), { basic: true, transparent: true }) as THREE.MeshBasicMaterial;
    pm.blending = THREE.AdditiveBlending;
    pm.depthWrite = false;
    const amt = [0.22, 0.12, 0.16, 0.18][r.light];
    pm.opacity = amt;
    const pg = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    if (r.light === 0) pools.add(pg(), pm, cx, 0.014, cz, 0, 0, 0, 3.2, 1, 3.2);
    else {
      const step = r.light === 2 ? 3.2 : 2.6;
      for (let x = x0 + 1.4; x < x1 - 0.6; x += step) for (let z = -2; z > zB + 0.6; z -= 3.3) pools.add(pg(), pm, x, 0.014, z, 0, 0, 0, 3.6, 1, 3.6);
      // leque de luz de cada spot na parede: some nas bordas, sem listra
      const wm = k.canvasMat('wash' + (warm ? 'w' : 'c'), washCanvas(warm ? '255,214,170' : '225,238,255'), { basic: true, transparent: true }) as THREE.MeshBasicMaterial;
      wm.blending = THREE.AdditiveBlending;
      wm.depthWrite = false;
      wm.opacity = amt * 1.5;
      for (let z = -1.2; z > zB + 0.3; z -= 1.2)
        for (const s of [-1, 1]) pools.add(new THREE.PlaneGeometry(2.2, 2.3), wm, s < 0 ? x0 + 0.075 : x1 - 0.075, H - 1.2, z, 0, (-s * Math.PI) / 2, 0);
    }
    const pg2 = pools.build({ receive: false });
    pg2.traverse((o) => (o.renderOrder = 3));
    this.lightsG.add(pg2);
    if (k.tier >= 2 && r.light >= 1) {
      for (const z of zB < -7 ? [-3.5, -8.5] : [-3]) {
        const pl = new THREE.PointLight(warm ? '#ffd9b0' : '#eef4ff', 1.6 + r.light, 10, 1.4);
        pl.position.set(cx, H - 0.4, z);
        this.lightsG.add(pl);
      }
    }
  }

  private buildFloor(): void {
    const k = this.kit;
    const r = this.r;
    const O = stageOf(r);
    const S = ownedStage(r);
    const id = r.floor === 'broken' ? 'concreteBroken' : r.floor;
    const m = k.surf('floor-' + id, id, { rough: 1, color: id === 'tile' || id === 'marble' ? (isGrocery() ? '#d5dbdb' : '#e2d6d2') : '#ffffff', envK: id === 'marble' || id === 'tile' || id === 'terrazzo' ? 0.85 : 0.5, normalK: id === 'concreteBroken' ? 1.4 : 0.8 });
    const b = new Builder();
    const rect = (x0: number, x1: number, z0: number, z1: number, mat: THREE.Material, y = 0) => {
      const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
      g.rotateX(-Math.PI / 2);
      b.addW(g, mat, (x0 + x1) / 2, y, (z0 + z1) / 2);
    };
    const con = k.surf('floor-concrete', 'concrete', { rough: 1, envK: 0.5, normalK: 0.8 });
    this.pele.floor(m);
    this.pele.floor(con);
    rect(O.x0, O.x1, O.zB, 0, m);
    // soleira de alumínio entre o piso da loja e o cimento do estoque
    if (O.stock) b.add(rbox(LAY.part[1] - LAY.part[0], 0.012, 0.14, 0.004, 1), k.plain('soleira', '#c9c6c2', 0.35, 0.9), (LAY.part[0] + LAY.part[1]) / 2, 0.004, O.zB - T / 2);
    if (O.stock) rect(O.x0, O.x1, LAY.zBack, O.zB, con);
    const nr = diffRect(S, O);
    if (nr) rect(nr.x0, nr.x1, nr.z0, nr.z1, k.surf('floor-concreteBroken', 'concreteBroken', { rough: 1, envK: 0.5, normalK: 1.4 }), -0.002);
    // soleira da porta
    if (r.op >= 2) b.add(rbox(LAY.door * 2 + 0.2, 0.02, 0.3, 0.008, 1), k.plain('chrome', '#e9e9ef', 0.12, 1, { envK: 1.4 }), 0, 0.01, 0);
    else b.add(rbox(4.6, 0.02, 0.18, 0.008, 1), k.plain('garageSill', '#9a948c', 0.6, 0.4), 0, 0.01, 0);
    const fg = b.build({ receive: true });
    this.floorG.add(fg);
  }

  /** anima portas (abre quando alguém está perto), portão da garagem, placa e lâmpada velha */
  update(dt: number, time: number, near: boolean, shutterWant: number): void {
    const want = near ? 1 : 0;
    this.doorOpen += (want - this.doorOpen) * Math.min(1, dt * (this.garage ? 2.2 : 5));
    const D = LAY.door;
    if (this.doorL && this.doorR) {
      this.doorL.position.x = -D / 2 - this.doorOpen * (D - 0.06);
      this.doorR.position.x = D / 2 + this.doorOpen * (D - 0.06);
    }
    if (this.garage) {
      // portão enrola para cima (encolhe dentro da caixa)
      const k = this.doorOpen;
      this.garage.scale.y = Math.max(0.04, 1 - k * 0.96);
      this.garage.position.y = 2.6 - 1.3 * this.garage.scale.y;
    }
    if (this.doorSign) {
      const goal = this.signOpen ? 0 : Math.PI;
      this.signFlip += (goal - this.signFlip) * Math.min(1, dt * 8);
      this.doorSign.rotation.y = this.signFlip;
      this.doorSign.rotation.z = Math.sin(time * 1.3) * 0.03;
    }
    this.rua.update(time);
    if (this.flick) this.flick.emissiveIntensity = Math.sin(time * 23) > 0.7 || Math.sin(time * 3.1) > 0.95 ? 0.2 : 1.5;
    this.shutterOpen += (shutterWant - this.shutterOpen) * Math.min(1, dt * 1.5);
    if (this.shutter) {
      this.shutter.position.y = 1.4 + this.shutterOpen * 2.5;
      this.shutter.scale.y = 1 - this.shutterOpen * 0.85;
    }
  }
  get doorIsOpen(): boolean {
    return this.doorOpen > 0.7;
  }
  get backGap(): number {
    return this.shutterOpen;
  }
  get backOpen(): boolean {
    return this.shutterOpen > 0.8;
  }
  /** luz caiu (Mercadinho): apaga luminárias, teto e luz das geladeiras */
  setPower(on: boolean): void {
    this.lightsG.visible = on;
    const k = this.kit;
    const ceil = k.surf('ceiling', 'ceiling', { rough: 1, envK: 0.2 });
    ceil.emissiveIntensity = on ? (this.r.light >= 1 ? 0.32 : 0.12) : 0.02;
    for (const [key, col, ei] of [['fridgeLight', '#eaf6ff', 0.45], ['freezerIn', '#cfe8f8', 0.3], ['butcherIce', '#f4fbff', 0.25]] as const) k.plain(key, col, 0.4).emissiveIntensity = on ? ei : 0;
  }
  get isGarage(): boolean {
    return !!this.garage;
  }

  dispose(): void {
    this.pele.dispose();
    disposeGroupGeo(this.root);
    this.crackTex?.dispose();
    this.root.removeFromParent();
  }
}
