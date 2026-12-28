/* ============================================================
 *  VÔLEI BLOOP — o atleta de PAPEL de corpo inteiro (o Bloop do jogador com tronco, braços, mãos e pernas).
 *
 *  Esqueleto 3D de verdade (cinemática inversa de 2 ossos em braços e pernas) desenhado com RECORTES de papel:
 *  cada osso é uma tira que olha para a câmera, com borda branca e fio de tinta (igual ao Bloop do hub).
 *  A cabeça é o próprio Bloop da criança (atlas compartilhado paperAvatar: 5 ângulos × 4 caras).
 *  Pé PLANTADO: cada pé fica parado no mundo até a perna precisar dar o próximo passo — não patina.
 *  Todos os atletas da cena = 1 textura + 1 malha = 1 chamada de desenho (+1 das sombras).
 * ============================================================ */
import * as THREE from 'three';
import { buildPaperAtlas, FEET_K, paperBodyColor, R_K, specKey, type PaperSpec, VIEW_DEG } from '../../3d/paper/paperAvatar';
import type { Anim } from './sim/match';

export type ShirtPat = 'plain' | 'stripes' | 'hoops' | 'sash' | 'dots' | 'half' | 'zig' | 'star' | 'flame' | 'check' | 'wave' | 'arrow';
export interface Uniform {
  a: string;
  b: string;
  pat: ShirtPat;
}
export interface AthleteDef {
  spec: PaperSpec;
  uni: Uniform;
  num: number;
}
/** estado de um quadro */
export interface AthState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  anim: Anim;
  at: number;
  /** postura de espera (agachado) */
  ready: boolean;
  /** para onde os olhos/braços apontam: bola */
  bx: number;
  by: number;
  bz: number;
  show: boolean;
  /** saque segurado: por cima? */
  over?: boolean;
  /** 1ª pessoa: esconde cabeça e tronco (só braços e pernas) */
  fp?: boolean;
}
export const newAth = (): AthState => ({ x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, anim: 'none', at: 0, ready: false, bx: 0, by: 1, bz: 0, show: true });

const CELL = 128;
const TW = 1024;
const TH = 256;
const HC = 152;
/** recorte da célula do atlas compartilhado (fração da célula) */
const CROP_X = 0.42;
const CY_K = FEET_K - R_K * 1.04;
const CROP_B = CY_K + R_K * 0.9;
/** raio da cabeça em metros */
export const HEAD_R = 0.36;
const PAPER_FR = [0, 1, 9, 8]; // normal, piscando, feliz, triste/esforço

type Rect = [number, number, number, number];
const P: Record<string, Rect> = {
  front: [0, 0, 64, 72],
  back: [64, 0, 64, 72],
  side: [0, 72, 64, 72],
  open: [64, 72, 32, 36],
  fist: [96, 72, 32, 36],
  shoeF: [64, 108, 48, 36],
  arm: [0, 144, 32, 64],
  fore: [32, 144, 32, 64],
  thigh: [64, 144, 32, 64],
  shin: [96, 144, 32, 64],
  shoe: [0, 208, 72, 48],
};
const INK = 'rgba(52,30,70,0.92)';
const RIM = '#fffcf6';

const headCache = new Map<string, HTMLCanvasElement>();
/** 14 recortes de cabeça (7×2): vistas 0–2 × 4 caras + ¾ costas + costas */
function headSheet(spec: PaperSpec): HTMLCanvasElement {
  const k = specKey(spec, HC);
  let c = headCache.get(k);
  if (c) return c;
  const A = buildPaperAtlas(spec, HC);
  c = document.createElement('canvas');
  c.width = CELL * 7;
  c.height = CELL * 2;
  const x = c.getContext('2d')!;
  x.imageSmoothingQuality = 'high';
  const put = (i: number, v: number, f: number) => {
    x.drawImage(A.canvas, (f + 0.5 - CROP_X) * HC, v * HC, CROP_X * 2 * HC, CROP_B * HC, (i % 7) * CELL, Math.floor(i / 7) * CELL, CELL, CELL);
  };
  for (let v = 0; v < 3; v++) PAPER_FR.forEach((f, j) => put(v * 4 + j, v, f));
  put(12, 3, 0);
  put(13, 4, 0);
  A.canvas.width = A.canvas.height = 0;
  // fio de tinta um pouco mais grosso por baixo: de longe o contorno não fica tracejado
  const ink = document.createElement('canvas');
  ink.width = c.width;
  ink.height = c.height;
  const ix = ink.getContext('2d')!;
  ix.drawImage(c, 0, 0);
  ix.globalCompositeOperation = 'source-in';
  ix.fillStyle = '#34204a';
  ix.fillRect(0, 0, ink.width, ink.height);
  x.globalCompositeOperation = 'destination-over';
  // miolo opaco (o brilho da antena é meio transparente) e só então a tinta em volta
  const wh = document.createElement('canvas');
  wh.width = c.width;
  wh.height = c.height;
  const wx = wh.getContext('2d')!;
  for (let i = 0; i < 4; i++) wx.drawImage(c, 0, 0);
  wx.globalCompositeOperation = 'source-in';
  wx.fillStyle = '#fffcf6';
  wx.fillRect(0, 0, wh.width, wh.height);
  for (let i = 0; i < 4; i++) x.drawImage(wh, 0, 0);
  wh.width = 0;
  for (let i = 0; i < 8; i++) x.drawImage(ink, Math.cos((i * Math.PI) / 4) * 1.5, Math.sin((i * Math.PI) / 4) * 1.5);
  x.globalCompositeOperation = 'source-over';
  ink.width = ink.height = 0;
  if (headCache.size > 24) headCache.delete(headCache.keys().next().value as string);
  headCache.set(k, c);
  return c;
}

function cut(x: CanvasRenderingContext2D, path: () => void, fill: string | (() => void), rim = 3.2): void {
  x.lineJoin = x.lineCap = 'round';
  x.strokeStyle = INK;
  x.lineWidth = rim * 2 + 2.6;
  path();
  x.stroke();
  x.strokeStyle = RIM;
  x.lineWidth = rim * 2;
  x.stroke();
  if (typeof fill === 'string') {
    x.fillStyle = fill;
    x.fill();
  } else {
    x.save();
    path();
    x.clip();
    fill();
    x.restore();
  }
  x.strokeStyle = 'rgba(52,30,70,0.55)';
  x.lineWidth = 1.2;
  path();
  x.stroke();
}
const mixHex = (a: string, b: string, k: number): string => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const A = p(a);
  const B = p(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join('');
};
export { mixHex };

/** estampa da camisa num retângulo w×h (também usada no vestiário/placar) */
export function shirtPattern(x: CanvasRenderingContext2D, u: Uniform, w: number, h: number): void {
  x.fillStyle = u.a;
  x.fillRect(0, 0, w, h);
  x.fillStyle = u.b;
  const p = x;
  switch (u.pat) {
    case 'stripes':
      for (let i = 0; i < 4; i++) p.fillRect(w * (0.08 + i * 0.25), 0, w * 0.1, h);
      break;
    case 'hoops':
      for (let i = 0; i < 3; i++) p.fillRect(0, h * (0.16 + i * 0.28), w, h * 0.12);
      break;
    case 'sash':
      p.beginPath();
      p.moveTo(0, h * 0.05);
      p.lineTo(w * 0.28, 0);
      p.lineTo(w, h * 0.72);
      p.lineTo(w, h * 0.98);
      p.lineTo(0, h * 0.34);
      p.fill();
      break;
    case 'dots':
      for (let j = 0; j < 5; j++)
        for (let i = 0; i < 5; i++) {
          p.beginPath();
          p.arc(w * (0.1 + i * 0.22 + (j % 2) * 0.1), h * (0.1 + j * 0.2), w * 0.055, 0, 7);
          p.fill();
        }
      break;
    case 'half':
      p.fillRect(w / 2, 0, w / 2, h);
      break;
    case 'zig':
      p.beginPath();
      p.moveTo(0, h * 0.42);
      for (let i = 0; i <= 6; i++) p.lineTo((w * i) / 6, h * (i % 2 ? 0.28 : 0.46));
      for (let i = 6; i >= 0; i--) p.lineTo((w * i) / 6, h * (i % 2 ? 0.46 : 0.64));
      p.fill();
      break;
    case 'star':
      p.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const r = (i % 2 ? 0.16 : 0.38) * w;
        p.lineTo(w * 0.5 + Math.cos(a) * r, h * 0.5 + Math.sin(a) * r);
      }
      p.fill();
      break;
    case 'flame':
      p.beginPath();
      p.moveTo(0, h);
      p.lineTo(0, h * 0.62);
      for (let i = 0; i < 4; i++) {
        p.quadraticCurveTo(w * (0.06 + i * 0.25), h * 0.72, w * (0.12 + i * 0.25), h * (i % 2 ? 0.42 : 0.52));
        p.quadraticCurveTo(w * (0.2 + i * 0.25), h * 0.66, w * (0.25 + i * 0.25), h * 0.7);
      }
      p.lineTo(w, h);
      p.fill();
      break;
    case 'check':
      for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if ((i + j) % 2) p.fillRect((w * i) / 5, (h * j) / 5, w / 5, h / 5);
      break;
    case 'wave':
      for (let j = 0; j < 3; j++) {
        p.beginPath();
        p.moveTo(0, h * (0.3 + j * 0.26));
        for (let i = 0; i <= 12; i++) p.lineTo((w * i) / 12, h * (0.24 + j * 0.26 + Math.sin(i * 1.05) * 0.04));
        for (let i = 12; i >= 0; i--) p.lineTo((w * i) / 12, h * (0.33 + j * 0.26 + Math.sin(i * 1.05) * 0.04));
        p.fill();
      }
      break;
    case 'arrow':
      for (let j = 0; j < 2; j++) {
        const y = h * (0.12 + j * 0.3);
        p.beginPath();
        p.moveTo(0, y);
        p.lineTo(w / 2, y + h * 0.26);
        p.lineTo(w, y);
        p.lineTo(w, y + h * 0.13);
        p.lineTo(w / 2, y + h * 0.39);
        p.lineTo(0, y + h * 0.13);
        p.fill();
      }
      break;
    default:
      p.fillRect(0, h * 0.84, w, h * 0.06);
  }
}

function drawTile(x: CanvasRenderingContext2D, d: AthleteDef, ox: number, oy: number): void {
  x.drawImage(headSheet(d.spec), ox, oy);
  x.save();
  x.translate(ox + CELL * 7, oy);
  const skin = paperBodyColor(d.spec);
  const skinD = mixHex(skin, '#3a1a4a', 0.22);
  const u = d.uni;
  const short = mixHex(u.b, '#1a1030', 0.25);
  // tronco: camisa + calção numa peça só (3 vistas)
  const torso = (r: Rect, w: number, view: 0 | 1 | 2) => {
    x.save();
    x.translate(r[0] + r[2] / 2, r[1]);
    const T = 6;
    const B = 66;
    const path = () => {
      x.beginPath();
      x.moveTo(-w * 0.36, T);
      x.quadraticCurveTo(0, T + 6, w * 0.36, T);
      x.quadraticCurveTo(w * 0.5, T + 3, w * 0.48, T + 14);
      x.lineTo(w * 0.42, 40);
      x.quadraticCurveTo(w * 0.52, 54, w * 0.46, B);
      x.quadraticCurveTo(0, B + 2, -w * 0.46, B);
      x.quadraticCurveTo(-w * 0.52, 54, -w * 0.42, 40);
      x.lineTo(-w * 0.48, T + 14);
      x.quadraticCurveTo(-w * 0.5, T + 3, -w * 0.36, T);
      x.closePath();
    };
    cut(x, path, () => {
      x.save();
      x.translate(-w * 0.52, 0);
      shirtPattern(x, u, w * 1.04, 47);
      x.restore();
      x.fillStyle = short;
      x.fillRect(-40, 46, 80, 40);
      x.fillStyle = 'rgba(255,255,255,0.85)';
      x.fillRect(-40, 45, 80, 2.4);
      if (view === 2) {
        x.fillStyle = 'rgba(255,255,255,0.75)';
        x.fillRect(-2.5, 47, 5, 26);
      }
      // sombra de um lado + gola
      const g = x.createLinearGradient(-w / 2, 0, w / 2, 0);
      g.addColorStop(0, 'rgba(255,255,255,0.18)');
      g.addColorStop(0.5, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(30,10,60,0.24)');
      x.fillStyle = g;
      x.fillRect(-40, 0, 80, 80);
    }, 2.8);
    if (view !== 2) {
      const s = String(d.num);
      x.font = `900 ${view ? 25 : 17}px "Lilita One", "Baloo 2", system-ui, sans-serif`;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.lineJoin = 'round';
      x.lineWidth = 5;
      x.strokeStyle = 'rgba(40,16,70,0.9)';
      const ny = view ? 28 : 30;
      x.strokeText(s, 0, ny);
      x.fillStyle = '#fff';
      x.fillText(s, 0, ny);
    }
    x.restore();
  };
  torso(P.front, 46, 0);
  torso(P.back, 46, 1);
  torso(P.side, 32, 2);
  // membros: tiras verticais (topo = articulação de cima)
  const strip = (r: Rect, w0: number, w1: number, paint: (h: number) => void) => {
    x.save();
    x.translate(r[0] + r[2] / 2, r[1]);
    const h = r[3];
    const path = () => {
      x.beginPath();
      x.moveTo(-w0 / 2, 6 + w0 / 2);
      x.arc(0, 6 + w0 / 2, w0 / 2, Math.PI, 0);
      x.lineTo(w1 / 2, h - 6 - w1 / 2);
      x.arc(0, h - 6 - w1 / 2, w1 / 2, 0, Math.PI);
      x.closePath();
    };
    cut(x, path, () => {
      x.fillStyle = skin;
      x.fillRect(-20, 0, 40, h);
      paint(h);
      const g = x.createLinearGradient(-w0 / 2, 0, w0 / 2, 0);
      g.addColorStop(0, 'rgba(255,255,255,0.2)');
      g.addColorStop(0.55, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(30,10,60,0.22)');
      x.fillStyle = g;
      x.fillRect(-20, 0, 40, h);
    }, 2.6);
    x.restore();
  };
  strip(P.arm, 17, 14, (h) => {
    x.fillStyle = u.a;
    x.fillRect(-20, 0, 40, h * 0.56);
    x.fillStyle = u.b;
    x.fillRect(-20, h * 0.5, 40, 5);
  });
  strip(P.fore, 14, 12, (h) => {
    // munhequeira
    x.fillStyle = u.b;
    x.fillRect(-20, h * 0.66, 40, 9);
  });
  strip(P.thigh, 20, 16, (h) => {
    x.fillStyle = short;
    x.fillRect(-20, 0, 40, h * 0.54);
    x.fillStyle = 'rgba(255,255,255,0.8)';
    x.fillRect(-20, h * 0.5, 40, 3);
  });
  strip(P.shin, 16, 13, (h) => {
    // joelheira + meia
    x.fillStyle = mixHex(u.a, '#ffffff', 0.15);
    x.fillRect(-20, 4, 40, 13);
    x.fillStyle = '#ffffff';
    x.fillRect(-20, h * 0.56, 40, 40);
    x.fillStyle = u.a;
    x.fillRect(-20, h * 0.62, 40, 4);
  });
  // mãos
  const hand = (r: Rect, open: boolean) => {
    x.save();
    x.translate(r[0] + r[2] / 2, r[1] + r[3] / 2);
    const path = () => {
      x.beginPath();
      if (open) {
        // quatro dedinhos e polegar
        x.moveTo(-6, 9);
        x.lineTo(-7.5, -1);
        x.arc(-6, -8, 2.6, Math.PI, 0);
        x.arc(-2, -10, 2.4, Math.PI, 0);
        x.arc(2.2, -9.6, 2.4, Math.PI, 0);
        x.arc(5.8, -7, 2.2, Math.PI, 0);
        x.lineTo(7.4, 0);
        x.quadraticCurveTo(12, -2, 11, 2.5);
        x.quadraticCurveTo(9, 7, 6, 9);
        x.quadraticCurveTo(0, 12, -6, 9);
      } else {
        x.moveTo(-7.5, 4);
        x.quadraticCurveTo(-9, -8, 0, -8.5);
        x.quadraticCurveTo(9, -8, 8, 4);
        x.quadraticCurveTo(6, 10, 0, 10);
        x.quadraticCurveTo(-6, 10, -7.5, 4);
      }
      x.closePath();
    };
    cut(x, path, skin, 2.2);
    if (!open) {
      x.strokeStyle = skinD;
      x.lineWidth = 1.6;
      x.beginPath();
      for (let i = -1; i <= 1; i++) {
        x.moveTo(i * 4, -6);
        x.lineTo(i * 4, -1);
      }
      x.stroke();
    }
    x.restore();
  };
  hand(P.open, true);
  hand(P.fist, false);
  // tênis: de lado (bico para +x) e de frente
  x.save();
  x.translate(P.shoe[0], P.shoe[1]);
  cut(
    x,
    () => {
      x.beginPath();
      x.moveTo(14, 12);
      x.quadraticCurveTo(24, 9, 31, 13);
      x.quadraticCurveTo(40, 22, 54, 24);
      x.quadraticCurveTo(64, 27, 63, 37);
      x.quadraticCurveTo(62, 41, 56, 41);
      x.lineTo(15, 41);
      x.quadraticCurveTo(8, 40, 9, 33);
      x.closePath();
    },
    () => {
      x.fillStyle = u.a;
      x.fillRect(0, 0, 80, 60);
      x.fillStyle = '#fff';
      x.fillRect(0, 35, 80, 10);
      x.fillStyle = u.b;
      x.beginPath();
      x.moveTo(20, 34);
      x.lineTo(28, 20);
      x.lineTo(35, 20);
      x.lineTo(29, 34);
      x.fill();
      x.strokeStyle = '#fff';
      x.lineWidth = 2;
      x.beginPath();
      x.moveTo(33, 17);
      x.lineTo(30, 22);
      x.moveTo(38, 20);
      x.lineTo(35, 25);
      x.stroke();
    },
    2.8,
  );
  x.restore();
  x.save();
  x.translate(P.shoeF[0] + 24, P.shoeF[1]);
  cut(
    x,
    () => {
      x.beginPath();
      x.ellipse(0, 18, 12.5, 11.5, 0, 0, Math.PI * 2);
    },
    () => {
      x.fillStyle = u.a;
      x.fillRect(-30, 0, 60, 40);
      x.fillStyle = '#fff';
      x.fillRect(-30, 23, 60, 20);
    },
    2.6,
  );
  x.restore();
  x.restore();
}

interface Foot {
  x: number;
  z: number;
  y: number;
  sx: number;
  sz: number;
  t: number;
  dur: number;
  /** direção do pé */
  a: number;
}
interface Mem {
  f: [Foot, Foot];
  has: boolean;
  land: number;
  wasAir: boolean;
  blink: number;
  lean: number;
  side: number;
  hx: Float32Array;
  crouch: number;
  yaw: number;
  /** ponto da mão direita (para grudar bola/efeitos) */
  rh: THREE.Vector3;
  lh: THREE.Vector3;
}
const QUADS = 16;
const V = () => new THREE.Vector3();
const _hip = V();
const _ch = V();
const _hd = V();
const _u = V();
const _f = V();
const _r = V();
const _a = V();
const _b = V();
const _c = V();
const _d = V();
const _n = V();
const _s = V();
const _e = V();
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const ss = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a || 1), 0, 1);
  return k * k * (3 - 2 * k);
};

export class AthleteSet {
  readonly obj = new THREE.Group();
  readonly mesh: THREE.Mesh;
  private shadow: THREE.InstancedMesh;
  private geo = new THREE.BufferGeometry();
  private pos: Float32Array;
  private uv: Float32Array;
  private col: Float32Array;
  private pa: THREE.BufferAttribute;
  private ua: THREE.BufferAttribute;
  private ca: THREE.BufferAttribute;
  private tex: THREE.CanvasTexture;
  private mat: THREE.MeshBasicMaterial;
  private W: number;
  private H: number;
  private mem: Mem[] = [];
  private q = 0;
  /** luz do ambiente (cor que multiplica o papel) */
  readonly light = new THREE.Color(1, 1, 1);
  private cr = 1;
  private cg = 1;
  private cb = 1;
  private who = 0;
  private cv: HTMLCanvasElement;
  scale = 1;
  constructor(
    readonly defs: AthleteDef[],
    o: { aa: boolean; shadows: boolean; half?: boolean },
  ) {
    const n = defs.length;
    const cols = n > 1 ? 2 : 1;
    this.W = TW * cols;
    this.H = TH * Math.ceil(n / cols);
    const cv = (this.cv = document.createElement('canvas'));
    const k = o.half ? 0.5 : 1;
    cv.width = this.W * k;
    cv.height = this.H * k;
    const x = cv.getContext('2d')!;
    x.scale(k, k);
    defs.forEach((d, i) => drawTile(x, d, (i % cols) * TW, Math.floor(i / cols) * TH));
    this.tex = new THREE.CanvasTexture(cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 2;
    this.pos = new Float32Array(n * QUADS * 12);
    this.uv = new Float32Array(n * QUADS * 8);
    this.col = new Float32Array(n * QUADS * 12);
    const idx = new Uint16Array(n * QUADS * 6);
    for (let i = 0; i < n * QUADS; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    this.pa = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.ua = new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage);
    this.ca = new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.pa);
    this.geo.setAttribute('uv', this.ua);
    this.geo.setAttribute('color', this.ca);
    this.geo.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, vertexColors: true, side: THREE.DoubleSide, alphaTest: o.aa ? 0.3 : 0.5, alphaToCoverage: o.aa });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    if (o.shadows) {
      this.mesh.castShadow = true;
      this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.tex, alphaTest: 0.5, side: THREE.DoubleSide });
    }
    this.obj.add(this.mesh);
    // sombra redonda no chão (em todos os níveis: é o que "cola" o papel na quadra)
    const sc = document.createElement('canvas');
    sc.width = sc.height = 64;
    const sx = sc.getContext('2d')!;
    const g = sx.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(20,8,40,0.62)');
    g.addColorStop(0.6, 'rgba(20,8,40,0.32)');
    g.addColorStop(1, 'rgba(20,8,40,0)');
    sx.fillStyle = g;
    sx.fillRect(0, 0, 64, 64);
    const st = new THREE.CanvasTexture(sc);
    const pg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.shadow = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), n);
    this.shadow.frustumCulled = false;
    this.shadow.renderOrder = 1;
    this.obj.add(this.shadow);
    for (let i = 0; i < n; i++)
      this.mem.push({
        f: [this.mkFoot(), this.mkFoot()],
        has: false,
        land: 0,
        wasAir: false,
        blink: Math.random() * 3,
        lean: 0,
        side: 0,
        hx: new Float32Array(6),
        crouch: 0,
        yaw: 0,
        rh: V(),
        lh: V(),
      });
  }
  private mkFoot(): Foot {
    return { x: 0, z: 0, y: 0, sx: 0, sz: 0, t: -1, dur: 0.2, a: 0 };
  }
  /** redesenha um atleta (trocou o uniforme) */
  repaint(i: number, d: AthleteDef): void {
    this.defs[i] = d;
    const x = this.cv.getContext('2d')!;
    const cols = this.defs.length > 1 ? 2 : 1;
    const ox = (i % cols) * TW;
    const oy = Math.floor(i / cols) * TH;
    x.clearRect(ox, oy, TW, TH);
    drawTile(x, d, ox, oy);
    this.tex.needsUpdate = true;
  }
  hand(i: number, right: boolean): THREE.Vector3 {
    return right ? this.mem[i].rh : this.mem[i].lh;
  }
  /** pés no chão parados desde o último quadro? (teste de "não patina") */
  planted(i: number): [number, number, boolean, number, number, boolean] {
    const [a, b] = this.mem[i].f;
    return [a.x, a.z, a.t < 0, b.x, b.z, b.t < 0];
  }

  /* ---------------- quads ---------------- */
  private quad(rect: Rect | null, cell: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, dx: number, dy: number, dz: number, sh: number, flip = false): void {
    // a = sup. esq., b = sup. dir., c = inf. esq., d = inf. dir.
    const q = this.q++;
    const p = this.pos;
    let o = q * 12;
    p[o] = ax;
    p[o + 1] = ay;
    p[o + 2] = az;
    p[o + 3] = bx;
    p[o + 4] = by;
    p[o + 5] = bz;
    p[o + 6] = cx;
    p[o + 7] = cy;
    p[o + 8] = cz;
    p[o + 9] = dx;
    p[o + 10] = dy;
    p[o + 11] = dz;
    const cols = this.defs.length > 1 ? 2 : 1;
    let X = (this.who % cols) * TW;
    let Y = Math.floor(this.who / cols) * TH;
    let w = CELL;
    let h = CELL;
    if (rect) {
      X += CELL * 7 + rect[0];
      Y += rect[1];
      w = rect[2];
      h = rect[3];
    } else {
      X += (cell % 7) * CELL;
      Y += Math.floor(cell / 7) * CELL;
    }
    const e = 0.6;
    let u0 = (X + e) / this.W;
    let u1 = (X + w - e) / this.W;
    if (flip) [u0, u1] = [u1, u0];
    const v0 = 1 - (Y + e) / this.H;
    const v1 = 1 - (Y + h - e) / this.H;
    const uv = this.uv;
    o = q * 8;
    uv[o] = u0;
    uv[o + 1] = v0;
    uv[o + 2] = u1;
    uv[o + 3] = v0;
    uv[o + 4] = u0;
    uv[o + 5] = v1;
    uv[o + 6] = u1;
    uv[o + 7] = v1;
    const c = this.col;
    o = q * 12;
    for (let i = 0; i < 4; i++) {
      c[o + i * 3] = this.cr * sh;
      c[o + i * 3 + 1] = this.cg * sh;
      c[o + i * 3 + 2] = this.cb * sh;
    }
  }
  /** tira de papel de A até B com largura w (m), virada para a câmera; `ov` = sobra além das pontas */
  private bone(r: Rect, A: THREE.Vector3, B: THREE.Vector3, w: number, ov: number, cam: THREE.Vector3, sh: number, near: number): void {
    _d.subVectors(B, A);
    const L = _d.length() || 1e-4;
    _d.multiplyScalar(1 / L);
    _n.addVectors(A, B).multiplyScalar(0.5);
    _n.subVectors(cam, _n).normalize();
    _s.crossVectors(_d, _n);
    if (_s.lengthSq() < 1e-6) _s.set(1, 0, 0);
    _s.normalize().multiplyScalar(w / 2);
    const nx = _n.x * near;
    const ny = _n.y * near;
    const nz = _n.z * near;
    const ax = A.x - _d.x * ov + nx;
    const ay = A.y - _d.y * ov + ny;
    const az = A.z - _d.z * ov + nz;
    const bx = B.x + _d.x * ov + nx;
    const by = B.y + _d.y * ov + ny;
    const bz = B.z + _d.z * ov + nz;
    this.quad(r, 0, ax + _s.x, ay + _s.y, az + _s.z, ax - _s.x, ay - _s.y, az - _s.z, bx + _s.x, by + _s.y, bz + _s.z, bx - _s.x, by - _s.y, bz - _s.z, sh);
  }
  /** 2 ossos: devolve a junta em _e e corrige a ponta se esticar demais */
  private ik(A: THREE.Vector3, B: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3): void {
    _d.subVectors(B, A);
    let L = _d.length() || 1e-4;
    const max = (l1 + l2) * 1.32;
    if (L > max) {
      B.copy(A).addScaledVector(_d, max / L);
      _d.subVectors(B, A);
      L = max;
    }
    // papel estica um pouco em vez de travar
    const k = Math.max(1, L / ((l1 + l2) * 0.995));
    const a = l1 * k;
    const b = l2 * k;
    _d.multiplyScalar(1 / L);
    const x = clamp((L * L + a * a - b * b) / (2 * L), -a, a);
    const h = Math.sqrt(Math.max(0, a * a - x * x));
    _s.copy(pole).addScaledVector(_d, -pole.dot(_d));
    if (_s.lengthSq() < 1e-6) _s.set(0, 0, 1);
    _s.normalize();
    _e.copy(A).addScaledVector(_d, x).addScaledVector(_s, h);
  }

  /* ---------------- passo dos pés ---------------- */
  private feet(m: Mem, s: AthState, dt: number, air: boolean, dive: boolean): void {
    const fx = -Math.sin(s.yaw);
    const fz = -Math.cos(s.yaw);
    const rx = -fz;
    const rz = fx;
    const sp = Math.hypot(s.vx, s.vz);
    const wide = s.ready || s.anim === 'armed' || s.anim === 'bump' ? 0.2 : 0.13;
    // pulo no tempo (replay, novo ponto): recoloca os pés em vez de esticar a perna
    if (m.has && Math.hypot(m.f[0].x - s.x, m.f[0].z - s.z) > 1.7) m.has = false;
    if (!m.has || dive) {
      for (let i = 0; i < 2; i++) {
        const k = i ? 1 : -1;
        const f = m.f[i];
        f.x = s.x + rx * k * wide;
        f.z = s.z + rz * k * wide;
        f.y = 0;
        f.t = -1;
        f.a = s.yaw;
      }
      m.has = true;
      if (dive) return;
    }
    if (air) {
      // no ar os pés vão com o corpo: um dobrado atrás, outro mais baixo
      for (let i = 0; i < 2; i++) {
        const k = i ? 1 : -1;
        const f = m.f[i];
        const back = (i ? -0.26 : -0.05) + (s.anim === 'block' ? 0.12 : 0);
        const tx = s.x + rx * k * 0.12 + fx * back;
        const tz = s.z + rz * k * 0.12 + fz * back;
        const e = 1 - Math.exp(-dt * 16);
        f.x += (tx - f.x) * e + s.vx * dt * (1 - e);
        f.z += (tz - f.z) * e + s.vz * dt * (1 - e);
        const hy = s.y + (i ? 0.17 : 0.03);
        f.y += (hy - f.y) * (1 - Math.exp(-dt * 22));
        f.t = -1;
        f.a = s.yaw;
      }
      return;
    }
    if (m.wasAir) {
      for (let i = 0; i < 2; i++) {
        const k = i ? 1 : -1;
        const f = m.f[i];
        f.x = s.x + rx * k * 0.17 + s.vx * 0.04;
        f.z = s.z + rz * k * 0.17 + s.vz * 0.04;
        f.y = 0;
        f.t = -1;
      }
    }
    const reach = clamp(sp * 0.075, 0, 0.3);
    for (let i = 0; i < 2; i++) {
      const k = i ? 1 : -1;
      const f = m.f[i];
      const o = m.f[1 - i];
      const ix = s.x + rx * k * wide;
      const iz = s.z + rz * k * wide;
      if (f.t >= 0) {
        f.t += dt / f.dur;
        const T = Math.min(1, f.t);
        const left = (1 - T) * f.dur;
        // aterrissa um pouco à frente do quadril
        const gx = ix + s.vx * left + (sp > 0.05 ? (s.vx / sp) * reach : 0);
        const gz = iz + s.vz * left + (sp > 0.05 ? (s.vz / sp) * reach : 0);
        const e = T * T * (3 - 2 * T);
        f.x = f.sx + (gx - f.sx) * e;
        f.z = f.sz + (gz - f.sz) * e;
        f.y = Math.sin(Math.PI * T) * (0.05 + Math.min(0.17, sp * 0.036));
        let da = s.yaw - f.a;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        f.a += da * Math.min(1, dt * 18);
        if (f.t >= 1) {
          f.t = -1;
          f.y = 0;
        }
        continue;
      }
      f.y = 0;
      const ex = f.x - ix;
      const ez = f.z - iz;
      const err = Math.hypot(ex, ez);
      const behind = sp > 0.4 ? -(ex * s.vx + ez * s.vz) / sp : err;
      const lim = sp > 0.4 ? 0.06 + reach * 0.75 : 0.1;
      const da = Math.abs(Math.atan2(Math.sin(s.yaw - f.a), Math.cos(s.yaw - f.a)));
      const free = o.t < 0 || o.t > 0.5 || behind > 0.34;
      if (free && (behind > lim || err > 0.42 || (o.t < 0 && da > 0.7 && sp < 0.4))) {
        f.t = 0;
        f.sx = f.x;
        f.sz = f.z;
        f.dur = clamp(0.21 - sp * 0.016, 0.115, 0.2);
      }
    }
  }

  /** atualiza todos; `cam` = posição da câmera */
  update(states: AthState[], dt: number, cam: THREE.Vector3, t: number): void {
    this.q = 0;
    const M4 = _m4;
    let si = 0;
    for (let i = 0; i < this.defs.length; i++) {
      const s = states[i];
      if (!s || !s.show) continue;
      this.who = i;
      this.one(this.mem[i], s, dt, cam, t + i * 1.7);
      const sc = 0.95 / (1 + s.y * 0.6);
      M4.makeScale(sc, 1, sc);
      M4.setPosition(s.x, this.groundY + 0.012, s.z);
      this.shadow.setMatrixAt(si++, M4);
    }
    this.shadow.count = si;
    this.shadow.instanceMatrix.needsUpdate = true;
    this.geo.setDrawRange(0, this.q * 6);
    this.pa.needsUpdate = this.ua.needsUpdate = this.ca.needsUpdate = true;
  }
  groundY = 0;

  private one(m: Mem, s: AthState, dt: number, cam: THREE.Vector3, t: number): void {
    const S = this.scale;
    const air = s.y > 0.03;
    const dive = s.anim === 'dive';
    const L = this.light;
    this.cr = L.r;
    this.cg = L.g;
    this.cb = L.b;
    const sp = Math.hypot(s.vx, s.vz);
    this.feet(m, s, dt, air, dive);
    if (m.wasAir && !air) m.land = 1;
    m.wasAir = air;
    m.land = Math.max(0, m.land - dt * 6);
    m.blink -= dt;
    if (m.blink < -0.12) m.blink = 1.6 + Math.random() * 3;

    // base do corpo
    _f.set(-Math.sin(s.yaw), 0, -Math.cos(s.yaw));
    _r.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw));
    _u.set(0, 1, 0);
    const vf = s.vx * _f.x + s.vz * _f.z;
    const vr = s.vx * _r.x + s.vz * _r.z;
    let lean = clamp(vf * 0.05, -0.16, 0.26);
    let sideL = clamp(vr * 0.035, -0.16, 0.16);
    let crouch = 0;
    let fwdHip = 0;
    let face = m.blink < 0 ? 1 : 0;
    let headDown = 0;
    // mãos: [x,y,z] direita e esquerda no quadro do corpo
    const g0 = (m.f[0].x - s.x) * _f.x + (m.f[0].z - s.z) * _f.z;
    const g1 = (m.f[1].x - s.x) * _f.x + (m.f[1].z - s.z) * _f.z;
    const sw = clamp(sp * 0.4, 0, 1);
    let rx = 0.32;
    let ry = 0.5 + 0.12 * sw + Math.max(0, g0) * 0.4;
    let rz = 0.05 + g0 * 0.95 * sw + 0.06 * sw;
    let lx = -0.32;
    let ly = 0.5 + 0.12 * sw + Math.max(0, g1) * 0.4;
    let lz = 0.05 + g1 * 0.95 * sw + 0.06 * sw;
    let open = false;
    let elbow = 0.7;
    let dk = 0;
    const at = s.at;
    if (s.ready && sp < 2.5) {
      const k = 1 - sp / 2.5;
      crouch = 0.07 * k;
      lean += 0.1 * k;
      rx += (0.24 - rx) * k;
      lx += (-0.24 - lx) * k;
      ry += (0.6 + Math.sin(t * 3) * 0.015 - ry) * k;
      ly += (0.6 + Math.sin(t * 3) * 0.015 - ly) * k;
      rz += (0.32 - rz) * k;
      lz += (0.32 - lz) * k;
      open = k > 0.5;
    } else if (sp < 0.3) {
      ry += Math.sin(t * 2.2) * 0.012;
      ly += Math.sin(t * 2.2) * 0.012;
    }
    switch (s.anim) {
      case 'armed': {
        // espera a bola: braços prontos na altura dela
        const h = clamp(s.by - s.y, 0.4, 2);
        const up = ss(1, 1.7, h);
        crouch = 0.09 * (1 - up);
        lean += 0.16 * (1 - up);
        elbow = 1 + 0.5 * (1 - up);
        rx = 0.1 + up * 0.14;
        lx = -rx;
        ry = ly = 0.62 + up * 0.72;
        rz = lz = 0.38 - up * 0.2;
        open = up > 0.5;
        break;
      }
      case 'bump': {
        const k = ss(0, 0.12, at) * (1 - ss(0.22, 0.42, at));
        crouch = 0.1 * (1 - k);
        lean += 0.18 - k * 0.1;
        rx = 0.05;
        lx = -0.05;
        ry = ly = 0.56 + k * 0.34;
        rz = lz = 0.37;
        elbow = 1.5;
        break;
      }
      case 'set': {
        const k = ss(0, 0.1, at) * (1 - ss(0.26, 0.42, at));
        crouch = 0.05 * (1 - k);
        rx = 0.21;
        lx = -0.21;
        ry = ly = 1.42 + k * 0.36;
        rz = lz = 0.2 + k * 0.08;
        open = true;
        break;
      }
      case 'spike':
      case 'tip': {
        if (at < 0.305) {
          const k = ss(0, 0.16, at);
          rx = 0.34;
          ry = 0.7 + 0.68 * k;
          rz = -0.34 * k;
          lx = -0.2;
          ly = 0.7 + 0.82 * k;
          lz = 0.32 * k;
          lean -= 0.16 * k;
          sideL += 0.08 * k;
        } else {
          const k = ss(0.31, 0.37, at);
          const e = ss(0.38, 0.6, at);
          rx = 0.24 - 0.16 * k - 0.1 * e;
          ry = 1.38 + 0.34 * k - 0.98 * e;
          rz = -0.34 + 0.72 * k + 0.06 * e;
          lx = -0.26;
          ly = 1.5 - 0.85 * k;
          lz = 0.3 - 0.35 * k;
          lean += -0.14 + 0.36 * k;
          face = 3;
        }
        open = true;
        break;
      }
      case 'block': {
        const k = ss(0, 0.13, at) * (1 - ss(0.55, 0.7, at));
        rx = 0.33;
        lx = -0.33;
        ry = ly = 0.7 + k * 1.08;
        rz = lz = 0.18;
        open = true;
        break;
      }
      case 'dive':
        dk = ss(0, 0.16, at) * (1 - ss(0.62, 0.98, at));
        rx = 0.09;
        lx = -0.09;
        ry = ly = 0.7 + dk * 0.95;
        rz = lz = 0.3 - dk * 0.14;
        open = true;
        face = at > 0.4 ? 1 : 3;
        break;
      case 'serveHold':
      case 'serveUnder':
      case 'serveOver': {
        // a esquerda segura a bola, a direita arma
        lx = -0.13;
        ly = 0.8;
        lz = 0.34;
        const over = s.anim === 'serveOver' || (s.anim === 'serveHold' && s.over);
        const hit = s.anim === 'serveHold' ? 0 : ss(0.24, 0.34, at);
        const end = s.anim === 'serveHold' ? 0 : ss(0.36, 0.7, at);
        if (over) {
          const up = s.anim === 'serveHold' ? 0 : ss(0, 0.2, at);
          rx = 0.32 - 0.22 * hit;
          ry = 0.75 + 0.5 * Math.max(up, 0.3) + 0.45 * hit - 0.9 * end;
          rz = -0.3 + 0.72 * hit;
          ly = 0.8 + 0.55 * up - 0.5 * end;
          lean += -0.08 * up + 0.2 * hit;
          open = true;
        } else {
          rx = 0.24 - 0.2 * hit;
          ry = 0.5 + 0.18 * hit + 0.5 * end;
          rz = -0.4 + 0.76 * hit + 0.05 * end;
          crouch = 0.07;
          lean += 0.12;
        }
        if (end > 0.2) lz -= 0.15 * end;
        break;
      }
      case 'toss': {
        const k = ss(0, 0.18, at) * (1 - ss(0.4, 0.7, at));
        rx = 0.12;
        lx = -0.12;
        ry = ly = 0.75 + 0.75 * k;
        rz = lz = 0.4;
        open = true;
        break;
      }
      case 'joy': {
        const w = Math.sin(t * 9);
        rx = 0.44;
        lx = -0.44;
        ry = 1.42 + w * 0.09;
        ly = 1.42 - w * 0.09;
        rz = lz = 0.08;
        open = true;
        face = 2;
        break;
      }
      case 'sad':
        rx = 0.22;
        lx = -0.22;
        ry = ly = 0.4;
        rz = lz = 0.16;
        lean += 0.12;
        headDown = 0.03;
        crouch = 0.03;
        face = 3;
        break;
      default:
    }
    if (air && s.anim === 'none') {
      ry = ly = 0.98;
      rx = 0.36;
      lx = -0.36;
    }
    crouch += m.land * 0.11 + (sp > 1 && !air ? Math.abs(Math.sin(t * 9)) * 0.012 : 0);
    const e = 1 - Math.exp(-dt * 14);
    m.lean += (lean - m.lean) * e;
    m.side += (sideL - m.side) * e;
    m.crouch += (crouch - m.crouch) * (1 - Math.exp(-dt * 18));
    // mãos: aproximação rápida (evita pulo entre poses), mas o golpe é exato
    const he = s.anim === 'spike' || s.anim === 'tip' || s.anim.startsWith('serve') ? 1 - Math.exp(-dt * 42) : 1 - Math.exp(-dt * 24);
    const H = m.hx;
    H[0] += (rx - H[0]) * he;
    H[1] += (ry - H[1]) * he;
    H[2] += (rz - H[2]) * he;
    H[3] += (lx - H[3]) * he;
    H[4] += (ly - H[4]) * he;
    H[5] += (lz - H[5]) * he;

    // eixo do corpo: inclina para a frente/lado; no mergulho deita
    const tilt = m.lean + dk * 1.32;
    _u.set(0, Math.cos(tilt), 0).addScaledVector(_f, Math.sin(tilt)).addScaledVector(_r, m.side).normalize();
    _f.multiplyScalar(Math.cos(tilt));
    _f.y = -Math.sin(tilt);
    const bobY = s.anim === 'joy' && !air ? Math.abs(Math.sin(t * 4.5)) * 0.1 : 0;
    if (bobY > 0) (m.f[0].y = bobY * 0.7), (m.f[1].y = bobY * 0.7);
    const spread = Math.hypot(m.f[0].x - m.f[1].x, m.f[0].z - m.f[1].z);
    let hy = 0.49 - m.crouch - (air ? 0 : Math.max(0, spread - 0.3) * 0.16) + bobY;
    hy = hy * (1 - dk) + 0.3 * dk;
    _hip.set(s.x, s.y + hy * S, s.z).addScaledVector(_f, (fwdHip + dk * 0.1) * S);
    fwdHip = 0;
    _ch.copy(_hip).addScaledVector(_u, 0.21 * S);
    _hd.copy(_hip).addScaledVector(_u, (0.7 - headDown + m.crouch * 0.1) * S).addScaledVector(_f, (headDown * 1.2 + 0.03 * (s.ready ? 1 : 0)) * S);

    // vista: ângulo da câmera em volta do atleta
    const ca = Math.atan2(cam.x - s.x, cam.z - s.z);
    const fa = Math.atan2(-Math.sin(s.yaw), -Math.cos(s.yaw));
    let rel = Math.atan2(Math.sin(ca - fa), Math.cos(ca - fa));
    const mir = rel < 0;
    rel = Math.abs(rel);
    const deg = (rel * 180) / Math.PI;
    let view = 0;
    let bd = 999;
    for (let k = 0; k < VIEW_DEG.length; k++) {
      const q = Math.abs(VIEW_DEG[k] - deg);
      if (q < bd) (bd = q), (view = k);
    }
    // o lado do atlas é um só: espelha para o outro
    const hc = view < 3 ? view * 4 + face : view === 3 ? 12 : 13;

    // eixos de tela para cabeça e tronco (papel de pé, girado pela inclinação do corpo)
    _n.subVectors(cam, _ch).normalize();
    const facing = rel < Math.PI / 2 ? 1 : -1;

    // ---- pernas ----
    for (let i = 0; i < 2; i++) {
      const k = i ? 1 : -1;
      const f = m.f[i];
      _a.copy(_hip).addScaledVector(_r, k * 0.1 * S).addScaledVector(_u, 0.02 * S);
      if (dk > 0) {
        // deitado: pernas esticadas para trás
        _b.copy(_hip).addScaledVector(_u, (-0.44 * dk - 0.4 * (1 - dk)) * S).addScaledVector(_r, k * 0.13 * S);
        _b.y = Math.max(_b.y, s.y + 0.07 + dk * (i ? 0.16 : 0.05));
      } else _b.set(f.x, f.y + 0.075 * S, f.z);
      _c.copy(_f);
      if (_c.y < -0.7) _c.set(0, 1, 0);
      this.ik(_a, _b, 0.215 * S, 0.215 * S, _c);
      const shade = facing * (mir ? -k : k) > 0 && rel > 0.6 && rel < 2.5 ? 0.8 : 0.97;
      const kx = _e.x;
      const ky = _e.y;
      const kz = _e.z;
      _c.set(kx, ky, kz);
      const near = 0.0;
      this.bone(P.thigh, _a, _c, 0.27 * S, 0.075 * S, cam, shade, near);
      this.bone(P.shin, _c, _b, 0.25 * S, 0.075 * S, cam, shade, near + 0.012);
      // tênis: de lado mostra o perfil, de frente/costas o bico
      const fx = -Math.sin(f.a);
      const fz = -Math.cos(f.a);
      _n.set(cam.x - _b.x, 0, cam.z - _b.z).normalize();
      const sideAmt = fx * _n.z - fz * _n.x; // + = bico para a direita da tela... (tela: direita = n × up)
      const sx = _n.z;
      const sz = -_n.x;
      const pr = fx * sx + fz * sz;
      const w = Math.abs(sideAmt);
      const toe = dk > 0 ? dk * 0.9 : f.t >= 0 ? Math.sin(Math.PI * Math.min(1, f.t)) * -0.5 : 0;
      if (w > 0.42) {
        // perfil: retângulo 0,36 × 0,24 com o bico para pr
        const dir = pr > 0 ? 1 : -1;
        const hw = 0.19 * S;
        const hh = 0.125 * S;
        const c = Math.cos(toe);
        const q = Math.sin(toe) * dir;
        const ox = dir * 0.055 * S;
        const up = 0.012 * S;
        const vtx = (X: number, Y: number, o: THREE.Vector3) => {
          const xx = X * c - Y * q + ox;
          const yy = X * q + Y * c + up;
          o.set(_b.x + sx * xx + _n.x * 0.03, Math.max(0.0, _b.y + yy), _b.z + sz * xx + _n.z * 0.03);
        };
        vtx(-hw, hh, _p1);
        vtx(hw, hh, _p2);
        vtx(-hw, -hh * 0.98, _p3);
        vtx(hw, -hh * 0.98, _p4);
        this.quad(P.shoe, 0, _p1.x, _p1.y, _p1.z, _p2.x, _p2.y, _p2.z, _p3.x, _p3.y, _p3.z, _p4.x, _p4.y, _p4.z, shade, dir < 0);
      } else {
        const hw = 0.145 * S;
        const hh = 0.11 * S;
        const by = _b.y + 0.02 * S;
        const nz = 0.035;
        this.quad(P.shoeF, 0, _b.x - sx * hw + _n.x * nz, by + hh, _b.z - sz * hw + _n.z * nz, _b.x + sx * hw + _n.x * nz, by + hh, _b.z + sz * hw + _n.z * nz, _b.x - sx * hw + _n.x * nz, Math.max(0, by - hh), _b.z - sz * hw + _n.z * nz, _b.x + sx * hw + _n.x * nz, Math.max(0, by - hh), _b.z + sz * hw + _n.z * nz, shade);
      }
    }
    // ---- tronco ----
    if (!s.fp) {
      const A = _p1.copy(_hip).addScaledVector(_u, 0.44 * S);
      const B = _p2.copy(_hip).addScaledVector(_u, -0.1 * S);
      const side = rel > 0.95 && rel < 2.2;
      this.bone(side ? P.side : rel < Math.PI / 2 ? P.front : P.back, A, B, 0.56 * S, 0.02 * S, cam, 1, 0.018);
    }
    // ---- braços ----
    for (let i = 0; i < 2; i++) {
      const k = i ? 1 : -1;
      const o = i ? 0 : 3;
      _a.copy(_hip).addScaledVector(_u, 0.36 * S).addScaledVector(_r, k * 0.21 * S);
      _b.copy(_hip).addScaledVector(_u, (H[o + 1] - 0.49) * S).addScaledVector(_r, H[o] * S).addScaledVector(_f, H[o + 2] * S);
      // cotovelo para fora/baixo; braço para cima = cotovelo para fora/frente
      const hi = H[o + 1] > 1.05;
      _c.copy(_r).multiplyScalar(k * (hi ? 1 : elbow)).addScaledVector(_u, hi ? 0.1 : -0.8).addScaledVector(_f, hi ? 0.35 : -0.35);
      this.ik(_a, _b, 0.26 * S, 0.26 * S, _c);
      const shade = facing * (mir ? -k : k) > 0 && rel > 0.6 && rel < 2.5 ? 0.82 : 1;
      _c.copy(_e);
      const frontArm = _d.copy(_b).sub(_ch).dot(_p3.subVectors(cam, _ch).normalize()) > -0.05;
      const near = frontArm ? 0.05 : 0.0;
      this.bone(P.arm, _a, _c, 0.235 * S, 0.075 * S, cam, shade, near);
      this.bone(P.fore, _c, _b, 0.22 * S, 0.06 * S, cam, shade, near + 0.01);
      // mão no fim do antebraço
      _p1.subVectors(_b, _c).normalize();
      _p2.copy(_b).addScaledVector(_p1, 0.17 * S);
      _p3.copy(_b).addScaledVector(_p1, -0.07 * S);
      this.boneHand(open ? P.open : P.fist, _p2, _p3, 0.215 * S, cam, shade, near + 0.02, k < 0 !== rel > Math.PI / 2);
      (i ? m.rh : m.lh).copy(_b).addScaledVector(_p1, 0.08 * S);
    }
    // ---- cabeça (o Bloop) ----
    if (!s.fp) {
      _n.subVectors(cam, _hd).normalize();
      _s.set(0, 1, 0).cross(_n).normalize(); // direita da tela
      // "em pé" da cabeça = eixo do corpo projetado no plano da tela
      _p1.copy(_u).addScaledVector(_n, -_u.dot(_n));
      if (_p1.lengthSq() < 0.05) _p1.set(0, 1, 0);
      _p1.normalize();
      _s.crossVectors(_p1, _n).normalize();
      const k = (HEAD_R * S) / R_K; // m por célula
      const w = CROP_X * k * (1 + m.land * 0.06);
      const top = CY_K * k * (1 - m.land * 0.08);
      const bot = (CROP_B - CY_K) * k;
      // olha para a bola: a cabeça inclina um tico
      const nx = _n.x * 0.045;
      const ny = _n.y * 0.045;
      const nz = _n.z * 0.045;
      const cx = _hd.x + nx;
      const cy = _hd.y + ny;
      const cz = _hd.z + nz;
      this.quad(null, hc, cx - _s.x * w + _p1.x * top, cy - _s.y * w + _p1.y * top, cz - _s.z * w + _p1.z * top, cx + _s.x * w + _p1.x * top, cy + _s.y * w + _p1.y * top, cz + _s.z * w + _p1.z * top, cx - _s.x * w - _p1.x * bot, cy - _s.y * w - _p1.y * bot, cz - _s.z * w - _p1.z * bot, cx + _s.x * w - _p1.x * bot, cy + _s.y * w - _p1.y * bot, cz + _s.z * w - _p1.z * bot, 1, mir);
    }
  }
  private boneHand(r: Rect, A: THREE.Vector3, B: THREE.Vector3, w: number, cam: THREE.Vector3, sh: number, near: number, flip: boolean): void {
    this.bone(r, A, B, w, 0, cam, sh, near);
    if (flip) {
      const o = (this.q - 1) * 8;
      const uv = this.uv;
      [uv[o], uv[o + 2]] = [uv[o + 2], uv[o]];
      [uv[o + 4], uv[o + 6]] = [uv[o + 6], uv[o + 4]];
    }
  }
  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
    this.tex.dispose();
    (this.mesh.customDepthMaterial as THREE.Material | undefined)?.dispose();
    const sm = this.shadow.material as THREE.MeshBasicMaterial;
    sm.map?.dispose();
    sm.dispose();
    this.shadow.geometry.dispose();
    this.shadow.dispose();
    this.cv.width = this.cv.height = 0;
  }
}
const _m4 = new THREE.Matrix4();
const _p1 = V();
const _p2 = V();
const _p3 = V();
const _p4 = V();
