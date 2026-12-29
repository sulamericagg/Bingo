/* ============================================================
 *  GARIMPO — CABINE EM 1ª PESSOA: câmera no banco, volante e alavancas que mexem, painel e
 *  telinha vivos, e as mãos do motorista presas neles (3d/model/hands.ts).
 *  Cada veículo descreve o seu posto (CockpitSpec); quem usa chama camera() e tick().
 * ============================================================ */
import * as THREE from 'three';
import { Arms, gripTo } from '../../../3d/model/hands';
import { S } from '../../../3d/model/mats';
import { type Mb, part, type P3 } from '../../../3d/model/mb';
import { K, steerNode } from '../../../3d/model/parts';

const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

/* ------------------------------ telas vivas ------------------------------ */
/** painel desenhado em canvas (só redesenha umas vezes por segundo e quando é visto de dentro) */
export class Screen {
  readonly mesh: THREE.Mesh;
  private c: HTMLCanvasElement;
  readonly x: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private t = 9;
  constructor(w: number, h: number, readonly W = 512, readonly H = Math.round((512 * h) / w), private hz = 10) {
    this.c = document.createElement('canvas');
    this.c.width = W;
    this.c.height = this.H;
    this.x = this.c.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 8;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.tex }));
  }
  draw(dt: number, fn: (x: CanvasRenderingContext2D, w: number, h: number) => void): void {
    this.t += dt;
    if (this.t < 1 / this.hz) return;
    this.t = 0;
    fn(this.x, this.W, this.H);
    this.tex.needsUpdate = true;
  }
}
export interface Gauges {
  kmh: number;
  /** fim de escala do velocímetro */
  max: number;
  rpm: number;
  gear: string;
  /** 0..1; null = sem marcador */
  fuel: number | null;
  temp: number;
  /** 0..1 da carga */
  load: number;
  bad?: boolean;
}
const FONT = "'Fredoka',system-ui,sans-serif";
/** conta-giros, velocímetro, tanque, temperatura e luzes */
export function drawGauges(x: CanvasRenderingContext2D, w: number, h: number, g: Gauges): void {
  x.fillStyle = '#0b0d10';
  x.fillRect(0, 0, w, h);
  const dial = (cx: number, cy: number, r: number, k: number, marks: number, lab: (i: number) => string, red: number, unit: string) => {
    const gr = x.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
    gr.addColorStop(0, '#1c2128');
    gr.addColorStop(1, '#0d1014');
    x.fillStyle = gr;
    x.beginPath();
    x.arc(cx, cy, r, 0, 7);
    x.fill();
    x.lineWidth = r * 0.05;
    x.strokeStyle = '#7d868f';
    x.stroke();
    const A = (q: number) => 2.36 + q * 4.7;
    x.lineWidth = r * 0.07;
    x.strokeStyle = '#d2311f';
    x.beginPath();
    x.arc(cx, cy, r * 0.88, A(red), A(1));
    x.stroke();
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = `700 ${r * 0.2}px ${FONT}`;
    for (let i = 0; i <= marks * 2; i++) {
      const a = A(i / (marks * 2));
      const big = i % 2 === 0;
      x.strokeStyle = '#eef1ee';
      x.lineWidth = r * (big ? 0.045 : 0.025);
      x.beginPath();
      x.moveTo(cx + Math.cos(a) * r * (big ? 0.74 : 0.8), cy + Math.sin(a) * r * (big ? 0.74 : 0.8));
      x.lineTo(cx + Math.cos(a) * r * 0.88, cy + Math.sin(a) * r * 0.88);
      x.stroke();
      if (big) {
        x.fillStyle = '#eef1ee';
        x.fillText(lab(i / 2), cx + Math.cos(a) * r * 0.56, cy + Math.sin(a) * r * 0.56);
      }
    }
    x.fillStyle = '#8d98a3';
    x.font = `600 ${r * 0.15}px ${FONT}`;
    x.fillText(unit, cx, cy + r * 0.72);
    const a = A(Math.max(0, Math.min(1.02, k)));
    x.strokeStyle = '#ff7a24';
    x.lineCap = 'round';
    x.lineWidth = r * 0.06;
    x.beginPath();
    x.moveTo(cx - Math.cos(a) * r * 0.14, cy - Math.sin(a) * r * 0.14);
    x.lineTo(cx + Math.cos(a) * r * 0.76, cy + Math.sin(a) * r * 0.76);
    x.stroke();
    x.fillStyle = '#2a2f36';
    x.beginPath();
    x.arc(cx, cy, r * 0.12, 0, 7);
    x.fill();
  };
  const r = h * 0.44;
  dial(w * 0.24, h * 0.5, r, g.rpm, 5, (i) => String(i * 5), 0.8, 'x100');
  dial(w * 0.76, h * 0.5, r, g.kmh / g.max, 6, (i) => String(Math.round((i * g.max) / 6)), 0.9, 'km/h');
  const cx = w * 0.5;
  x.textAlign = 'center';
  x.fillStyle = '#ffffff';
  x.font = `800 ${h * 0.25}px ${FONT}`;
  x.fillText(g.gear, cx, h * 0.2);
  const bar = (y: number, k: number, col: string, ic: string) => {
    const bw = w * 0.085;
    x.fillStyle = '#2a3038';
    x.fillRect(cx - bw / 2, y, bw, h * 0.07);
    x.fillStyle = k < 0.15 ? '#ff4a2e' : col;
    x.fillRect(cx - bw / 2, y, bw * Math.max(0, Math.min(1, k)), h * 0.07);
    x.fillStyle = '#9aa5b0';
    x.font = `700 ${h * 0.09}px ${FONT}`;
    x.fillText(ic, cx, y - h * 0.055);
  };
  if (g.fuel !== null) bar(h * 0.46, g.fuel, '#37d06a', 'E · F');
  bar(h * 0.66, g.load, '#ffb52a', 'KG');
  // luzes de aviso
  [
    ['#37d06a', true],
    ['#ffb52a', g.fuel !== null && g.fuel < 0.15],
    ['#ff4a2e', !!g.bad],
  ].forEach(([c, on], i) => {
    x.globalAlpha = on ? 1 : 0.18;
    x.fillStyle = c as string;
    x.beginPath();
    x.arc(cx + (i - 1) * w * 0.032, h * 0.88, h * 0.035, 0, 7);
    x.fill();
  });
  x.globalAlpha = 1;
}
/** mapa simples: caminho à frente (pontos em metros no referencial do veículo: x = esquerda, z = frente) */
export function drawMap(x: CanvasRenderingContext2D, w: number, h: number, pts: P3[], label: string, note: string): void {
  x.fillStyle = '#16241c';
  x.fillRect(0, 0, w, h);
  const k = h / 420;
  const X = (p: P3) => w * 0.5 - p[0] * k;
  const Y = (p: P3) => h * 0.8 - p[2] * k;
  const line = (lw: number, c: string) => {
    x.strokeStyle = c;
    x.lineWidth = lw;
    x.lineJoin = x.lineCap = 'round';
    x.beginPath();
    pts.forEach((p, i) => (i ? x.lineTo(X(p), Y(p)) : x.moveTo(X(p), Y(p))));
    x.stroke();
  };
  x.fillStyle = 'rgba(80,140,90,.16)';
  for (let i = 0; i < 9; i++) x.fillRect(((i * 97) % 11) * w * 0.09, ((i * 53) % 7) * h * 0.14, w * 0.13, h * 0.1);
  line(h * 0.095, '#0c130f');
  line(h * 0.065, '#3aa8ff');
  x.fillStyle = '#ffffff';
  x.strokeStyle = '#0c130f';
  x.lineWidth = 4;
  x.beginPath();
  x.moveTo(w * 0.5, h * 0.7);
  x.lineTo(w * 0.5 - h * 0.075, h * 0.88);
  x.lineTo(w * 0.5, h * 0.84);
  x.lineTo(w * 0.5 + h * 0.075, h * 0.88);
  x.closePath();
  x.fill();
  x.stroke();
  x.fillStyle = 'rgba(8,14,10,.82)';
  x.fillRect(0, 0, w, h * 0.19);
  x.textBaseline = 'middle';
  x.fillStyle = '#ffffff';
  x.font = `700 ${h * 0.09}px ${FONT}`;
  x.textAlign = 'left';
  x.fillText(label.length > 13 ? label.slice(0, 12) + '…' : label, w * 0.03, h * 0.1);
  x.textAlign = 'right';
  x.fillStyle = '#ffd23a';
  x.fillText(note, w * 0.97, h * 0.1);
}

/** monitor da escavadeira: braço de lado na posição de verdade, profundidade e carga */
export function drawArm(x: CanvasRenderingContext2D, w: number, h: number, boom: number, arm: number, bucket: number, fill: number, bury: number): void {
  x.fillStyle = '#0c1a16';
  x.fillRect(0, 0, w, h);
  const k = w / 10.5;
  const ox = w * 0.2;
  const gy = h * 0.6;
  x.strokeStyle = 'rgba(90,220,140,.16)';
  x.lineWidth = 1.5;
  for (let i = -4; i < 6; i++) {
    x.beginPath();
    x.moveTo(0, gy + i * k);
    x.lineTo(w, gy + i * k);
    x.stroke();
  }
  x.fillStyle = '#6a4326';
  x.fillRect(0, gy, w, h - gy);
  x.fillStyle = '#8a5a34';
  x.fillRect(0, gy, w, h * 0.025);
  // máquina
  x.fillStyle = '#39424a';
  x.beginPath();
  x.roundRect(ox - 1.8 * k, gy - 0.85 * k, 3.6 * k, 0.85 * k, 0.4 * k);
  x.fill();
  x.fillStyle = '#f2b20f';
  x.fillRect(ox - 1.9 * k, gy - 2 * k, 2.9 * k, 1.15 * k);
  x.fillRect(ox + 0.1 * k, gy - 3.2 * k, 1.1 * k, 1.4 * k);
  let px = ox + 1.2 * k;
  let py = gy - 1.95 * k;
  let a = boom;
  x.lineCap = 'round';
  const seg = (L: number, lw: number, c: string) => {
    x.strokeStyle = c;
    x.lineWidth = lw * k;
    x.beginPath();
    x.moveTo(px, py);
    px += Math.cos(a) * L * k;
    py -= Math.sin(a) * L * k;
    x.lineTo(px, py);
    x.stroke();
  };
  seg(4.6, 0.42, '#f2b20f');
  a -= arm;
  seg(2.7, 0.34, '#ffc93a');
  a -= bucket;
  seg(1.1, 0.5, '#c7ced4');
  x.fillStyle = 'rgba(4,10,8,.8)';
  x.fillRect(0, 0, w, h * 0.18);
  x.textBaseline = 'middle';
  x.font = `700 ${h * 0.11}px ${FONT}`;
  x.fillStyle = '#7dffb0';
  x.textAlign = 'left';
  x.fillText(`${((gy - py) / k).toFixed(1)} m`, w * 0.03, h * 0.095);
  x.textAlign = 'right';
  x.fillStyle = bury > 0.4 ? '#ff7a4a' : '#ffd23a';
  x.fillText(`${Math.round(Math.min(1, fill) * 100)}%`, w * 0.97, h * 0.095);
}

/** monitor do trator: lâmina de lado, acima ou abaixo da linha do chão, e a terra empurrada */
export function drawBlade(x: CanvasRenderingContext2D, w: number, h: number, lift: number, load: number): void {
  x.fillStyle = '#0c1a16';
  x.fillRect(0, 0, w, h);
  const gy = h * 0.7;
  const k = w / 5.6;
  x.fillStyle = '#6a4326';
  x.fillRect(0, gy, w, h - gy);
  x.fillStyle = '#8a5a34';
  x.fillRect(0, gy, w, h * 0.03);
  const by = gy - (lift - 0.02) * k;
  // terra empurrada
  x.fillStyle = '#a5683f';
  x.beginPath();
  x.moveTo(w * 0.66, gy);
  x.quadraticCurveTo(w * 0.72, gy - load * h * 0.42, w * (0.72 + load * 0.24), gy);
  x.fill();
  // trator
  x.fillStyle = '#39424a';
  x.beginPath();
  x.roundRect(w * 0.06, gy - 0.8 * k, 2.6 * k, 0.8 * k, 0.38 * k);
  x.fill();
  x.fillStyle = '#f08a2a';
  x.fillRect(w * 0.1, gy - 1.35 * k, 2.2 * k, 0.6 * k);
  x.fillRect(w * 0.13, gy - 2.15 * k, 1.05 * k, 0.9 * k);
  x.strokeStyle = '#f08a2a';
  x.lineCap = 'round';
  x.lineWidth = 0.14 * k;
  x.beginPath();
  x.moveTo(w * 0.3, gy - 0.45 * k);
  x.lineTo(w * 0.63, by - 0.25 * k);
  x.stroke();
  x.strokeStyle = lift < 0 ? '#ff7a4a' : '#e8edf0';
  x.lineWidth = 0.17 * k;
  x.beginPath();
  x.moveTo(w * 0.68, by);
  x.quadraticCurveTo(w * 0.62, by - 0.6 * k, w * 0.68, by - 1.15 * k);
  x.stroke();
  x.fillStyle = 'rgba(4,10,8,.8)';
  x.fillRect(0, 0, w, h * 0.2);
  x.textBaseline = 'middle';
  x.font = `800 ${h * 0.14}px ${FONT}`;
  x.fillStyle = lift < 0 ? '#ff9a5a' : '#7dffb0';
  x.textAlign = 'center';
  x.fillText(`${lift < 0 ? '▼' : '▲'} ${Math.abs(Math.round(lift * 100))} cm`, w / 2, h * 0.105);
}

/* ------------------------------ posto do motorista ------------------------------ */
export interface CockpitSpec {
  eye: P3;
  /** para baixo (rad) */
  pitch: number;
  yaw?: number;
  fov?: number;
  /** volante: centro, raio, inclinação, voltas (rad de volante no batente) */
  wheel?: { at: P3; r: number; rx: number; turn: number; node?: THREE.Group };
  /** alavanca de câmbio/caçamba: base e altura; a mão direita vai nela */
  lever?: { at: P3; h: number; color: number; node?: THREE.Object3D };
  /** dois manetes (escavadeira/trator): base, altura */
  sticks?: { l: P3; r: P3; h: number };
  /** painel e telinha: centro, largura, altura, giro (yaw π = virado para −z) e inclinação */
  dash?: { at: P3; w: number; h: number; rx: number; ry?: number };
  screen?: { at: P3; w: number; h: number; rx: number; ry: number };
  /** retrovisor: vidro (centro, medidas, giro) e o ponto de onde a câmera de trás olha; out = abre para fora (rad) */
  mirror?: MirrorSpec;
  /** ombros a partir do olho (metade esquerda) e cores próprias da luva e da manga */
  limb?: P3;
  /** motorista de verdade: 9h15, pulso em linha com o antebraço, mão que troca de lugar no aro */
  driver?: boolean;
  glove?: number;
  shirt?: number;
  /** nível de qualidade a partir do qual o espelho mostra a vista de trás de verdade (padrão 2) */
  mirrorMin?: number;
  /** o do outro lado (só com a cabine completa) */
  mirror2?: MirrorSpec;
}
export interface MirrorSpec {
  at: P3;
  w: number;
  h: number;
  ry: number;
  from: P3;
  out: number;
  fov: number;
}
interface Mir {
  o: MirrorSpec;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  cam: THREE.PerspectiveCamera;
  rt: THREE.WebGLRenderTarget | null;
}
export interface CockpitIn {
  /** −1..1 (+ = direita) */
  steer: number;
  /** o volante segue `steer` sem atraso */
  exact?: boolean;
  gauges: Gauges;
  /** mão direita na alavanca (0..1) e posição dela (−1..1 frente/trás, lado) */
  lever?: number;
  lx?: number;
  lz?: number;
  /** manetes: x/z de cada um (−1..1) */
  sl?: [number, number];
  sr?: [number, number];
  /** desenha a telinha */
  map?: (x: CanvasRenderingContext2D, w: number, h: number) => void;
}
const LIMB: P3 = [0.2, -0.3, -0.1];

export class Cockpit {
  readonly root = new THREE.Group();
  private arms: Arms | null = null;
  private color = 0;
  private wheel: THREE.Group | null = null;
  private lever: THREE.Object3D | null = null;
  private knob = new THREE.Object3D();
  private sticks: THREE.Object3D[] = [];
  private grips: THREE.Object3D[] = [];
  private dash: Screen | null = null;
  private screen: Screen | null = null;
  private mirs: Mir[] | null = null;
  private mn = 0;
  private g = [new THREE.Object3D(), new THREE.Object3D()];
  private st = 0;
  private lk = 0;
  private on = false;
  private lx = 0;
  private lz = 0;

  constructor(
    /** peça em que o motorista vai sentado (cabine; casa giratória na escavadeira) */
    readonly parent: THREE.Object3D,
    readonly o: CockpitSpec,
  ) {
    parent.add(this.root);
    const { wheel, lever, sticks, dash, screen } = o;
    if (wheel) {
      const w = wheel.node ?? steerNode(wheel.r, wheel.rx);
      w.position.set(...wheel.at);
      this.root.add(w);
      this.wheel = w;
      w.add(this.g[0], this.g[1]);
    }
    if (lever) {
      this.lever = lever.node ?? part((b) => {
        if (b.far) return;
        gaiter(b);
        b.use(S.steel, K.steel).cyl(0.011, lever.h, 'y', 0, lever.h / 2, 0, 10, 0);
        b.use(S.plastic, lever.color).lathe([[0, 0], [0.018, 0.002], [0.031, 0.02], [0.034, 0.04], [0.026, 0.062], [0, 0.068]], 'y', 0, lever.h - 0.02, 0, 18);
      }, 9, 0.02);
      this.lever.position.set(...lever.at);
      this.knob.position.set(0, lever.h + 0.02, 0);
      // mão por cima da bola, punho para trás
      gripTo(this.knob, -1, this.knob.position, [0.9, 0, 0.35], [0.1, 0.18, -1]);
      this.lever.add(this.knob);
      this.root.add(this.lever);
    }
    if (sticks)
      for (const [i, p] of [sticks.l, sticks.r].entries()) {
        const s = i ? -1 : 1;
        const n = part((b) => {
          if (b.far) return;
          gaiter(b);
          b.use(S.plastic, 0x17181b).cyl(0.012, sticks.h * 0.5, 'y', 0, sticks.h * 0.25, 0, 10, 0);
          // punho anatômico com botões
          b.use(S.rubber, 0x1d1f23).loft(
            [[0, 0.017], [0.02, 0.022], [0.06, 0.024], [0.1, 0.021], [0.125, 0.026], [0.145, 0.022]].map(([y, r]) => Array.from({ length: b.lo ? 8 : 14 }, (_, q) => [Math.cos((q / (b.lo ? 8 : 14)) * 6.2832) * r * 0.9, sticks.h * 0.45 + y, Math.sin((q / (b.lo ? 8 : 14)) * 6.2832) * r * 1.12] as P3)),
            60,
          );
          b.use(S.plastic, 0xc8281e).cyl(0.007, 0.012, 'y', 0.008, sticks.h * 0.45 + 0.149, 0.006, 10, 0.002);
          b.use(S.plastic, 0xf0b21c).cyl(0.006, 0.01, 'y', -0.009, sticks.h * 0.45 + 0.149, 0.006, 10, 0.002);
        }, 9, 0.02);
        n.position.set(...p);
        const g = new THREE.Object3D();
        // punho vertical: polegar para cima, pulso para trás e um pouco para fora
        gripTo(g, s as 1 | -1, [0, sticks.h * 0.45 + 0.072, 0], [0, 1, 0], [s * 0.35, -0.12, -1]);
        n.add(g);
        this.grips.push(g);
        this.sticks.push(n);
        this.root.add(n);
      }
    if (dash) {
      this.dash = new Screen(dash.w, dash.h, 640);
      this.dash.mesh.position.set(...dash.at);
      this.dash.mesh.rotation.set(dash.rx, dash.ry ?? Math.PI, 0, 'YXZ');
      this.root.add(this.dash.mesh);
      this.dash.draw(9, (x, w, h) => drawGauges(x, w, h, { kmh: 0, max: 80, rpm: 0, gear: 'N', fuel: 0.7, temp: 0.4, load: 0 }));
    }
    if (screen) {
      this.screen = new Screen(screen.w, screen.h, 384, undefined, 8);
      this.screen.mesh.position.set(...screen.at);
      this.screen.mesh.rotation.set(screen.rx, screen.ry, 0, 'YXZ');
      this.root.add(this.screen.mesh);
      this.screen.draw(9, (x, w, h) => drawMap(x, w, h, [[0, 0, 0], [4, 0, 120], [-20, 0, 300]], 'BLOOP', ''));
    }
  }

  /** RETROVISOR: antes de desenhar o quadro. A partir do nível 2, a vista de trás numa textura pequena, a
   *  cada 3 quadros; abaixo disso, só o reflexo do céu (uma textura parada) */
  mirrorPass(r: THREE.WebGLRenderer, scene: THREE.Scene, tier: number): void {
    if (!this.o.mirror || !this.on) return;
    this.mirs ??= [this.o.mirror, this.o.mirror2].filter((q) => !!q).map((o) => this.mkMirror(o!));
    if (tier < (this.o.mirrorMin ?? 2)) {
      // o céu parado escurece com a hora: segue a luz do céu da cena (sem ela, a cor da névoa)
      const F = scene.fog as THREE.Fog | null;
      const L = F ? F.color.r * 0.3 + F.color.g * 0.59 + F.color.b * 0.11 : 0.42;
      const k = Math.min(1, L / 0.42);
      for (const m of this.mirs) {
        this.offMirror(m);
        if (F) m.mat.color.setRGB(k * (0.75 + 0.25 * k), k * (0.85 + 0.15 * k), k);
      }
      return;
    }
    // um espelho por vez, um quadro sim e dois não
    const n = this.mn++;
    // (aparelho fraco: menos vezes, menor e só o que está perto)
    const each = tier >= 2 ? 3 : tier ? 6 : 9;
    if (n % each && this.mirs[0].rt) return;
    const m = this.mirs[Math.floor(n / each) % this.mirs.length];
    const far = tier >= 2 ? 140 : 75;
    if (m.cam.far !== far) {
      m.cam.far = far;
      m.cam.updateProjectionMatrix();
    }
    if (!m.rt) {
      const H = tier >= 3 ? 320 : tier === 2 ? 224 : tier ? 144 : 112;
      m.rt = new THREE.WebGLRenderTarget(Math.round((H * m.o.w) / m.o.h / 8) * 8, H, { type: THREE.HalfFloatType });
      m.mat.map = m.rt.texture;
      m.mat.color.set(0xffffff);
    }
    const su = r.shadowMap.autoUpdate;
    const prev = r.getRenderTarget();
    const arms = this.arms!.group.visible;
    r.shadowMap.autoUpdate = false;
    m.mesh.visible = this.arms!.group.visible = false;
    r.setRenderTarget(m.rt);
    r.render(scene, m.cam);
    r.setRenderTarget(prev);
    r.shadowMap.autoUpdate = su;
    m.mesh.visible = true;
    this.arms!.group.visible = arms;
  }
  private mkMirror(o: MirrorSpec): Mir {
    const g = new THREE.PlaneGeometry(o.w, o.h);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
    const mat = new THREE.MeshBasicMaterial({ map: skyTex() });
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.set(...o.at);
    mesh.rotation.set(0, o.ry, 0);
    this.root.add(mesh);
    const cam = new THREE.PerspectiveCamera(o.fov, o.w / o.h, 0.15, 140);
    cam.position.set(...o.from);
    // olha para −z (para trás), um pouco para fora e para baixo
    cam.rotation.set(-0.07, o.out, 0, 'YXZ');
    this.root.add(cam);
    return { o, mesh, mat, cam, rt: null };
  }
  private offMirror(m: Mir): void {
    if (!m.rt) return;
    m.mat.map = skyTex();
    m.rt.dispose();
    m.rt = null;
  }
  /** troca o volante ao vivo (personalização) */
  setWheel(n: THREE.Group): void {
    if (this.wheel) this.root.remove(this.wheel);
    n.position.set(...this.o.wheel!.at);
    n.add(this.g[0], this.g[1]);
    this.root.add(n);
    this.wheel = n;
  }

  /** liga/desliga as mãos (só em 1ª pessoa) na cor do jogador */
  show(on: boolean, color = this.color): void {
    if (on && (!this.arms || color !== this.color)) {
      if (this.arms) this.root.remove(this.arms.group);
      this.color = color;
      const [x, y, z] = this.o.eye;
      const [a, b, c] = this.o.limb ?? LIMB;
      const reach = this.o.wheel ? Math.hypot(this.o.wheel.at[1] - y - b, this.o.wheel.at[2] - z - c) : 0.5;
      const l = Math.max(0.27, reach * (this.o.driver ? 0.47 : 0.52));
      this.arms = new Arms(this.o.glove ?? color, [[x + a, y + b, z + c], [x - a, y + b, z + c]], l, l * 0.95, 1.15, 0.018, false, this.o.shirt, !!this.o.driver);
      this.root.add(this.arms.group);
    }
    if (this.arms) this.arms.group.visible = on;
    for (const m of this.mirs ?? []) {
      m.mesh.visible = on;
      if (!on) this.offMirror(m);
    }
    this.on = on;
  }

  tick(dt: number, i: CockpitIn): void {
    const k = Math.min(1, dt * 12);
    this.st += (i.steer - this.st) * (i.exact ? 1 : k);
    const wh = this.o.wheel;
    if (this.wheel && wh) {
      // + = direita: visto do banco, o volante gira no sentido do relógio
      const a = this.st * wh.turn;
      (this.wheel.userData.spin as THREE.Object3D).rotation.z = -a;
      if (this.on) {
        // as mãos acompanham até uns 40° e o aro corre por dentro delas
        const h = Math.max(-0.7, Math.min(0.7, a * 0.6));
        if (this.o.driver) this.shuffle(dt, a, wh.r);
        else for (const q of [0, 1] as const) {
          const s = q ? -1 : 1;
          const f = (q ? Math.PI - 0.3 : 0.3) + h;
          const c = Math.cos(f);
          const n = Math.sin(f);
          // polegar segue a tangente "para cima"; o dorso fica virado para fora e para o motorista
          gripTo(this.g[q], s as 1 | -1, [c * wh.r, n * wh.r, 0], [-n * s, c * s, 0], [-c * 0.5, -n * 0.3 - 0.35, -0.85]);
        }
      }
    }
    this.lk += ((i.lever ?? 0) - this.lk) * Math.min(1, dt * 7);
    this.lx += ((i.lx ?? 0) - this.lx) * k;
    this.lz += ((i.lz ?? 0) - this.lz) * k;
    if (this.lever) this.lever.rotation.set(this.lz * 0.3, 0, -this.lx * 0.25);
    if (this.sticks.length) {
      const set = (n: THREE.Object3D, v?: [number, number]) => {
        n.rotation.x += ((v?.[1] ?? 0) * 0.32 - n.rotation.x) * k;
        n.rotation.z += (-(v?.[0] ?? 0) * 0.32 - n.rotation.z) * k;
      };
      set(this.sticks[0], i.sl);
      set(this.sticks[1], i.sr);
    }
    if (!this.on) return;
    this.dash?.draw(dt, (x, w, h) => drawGauges(x, w, h, i.gauges));
    if (i.map) this.screen?.draw(dt, i.map);
    const A = this.arms!;
    if (this.sticks.length) {
      A.follow(0, this.grips[0]);
      A.follow(1, this.grips[1]);
    } else if (this.wheel) {
      A.follow(0, this.g[0]);
      A.follow(1, this.g[1]);
      if (this.lever && this.lk > 0.01) {
        // vai e volta da alavanca num arco, sem atravessar o volante
        const e = this.lk * this.lk * (3 - 2 * this.lk);
        A.follow(1, this.knob, e);
        A.hand[1].position.y += Math.sin(e * Math.PI) * 0.06;
        A.hand[1].position.z -= Math.sin(e * Math.PI) * 0.08;
      }
    }
    if (this.away) {
      // a mão larga o volante, vai até a peça num arco e volta
      const w = this.away;
      w.t += dt;
      const e0 = w.t < 0.2 ? w.t / 0.2 : w.t < 0.42 ? 1 : Math.max(0, 1 - (w.t - 0.42) / 0.26);
      const e = e0 * e0 * (3 - 2 * e0);
      A.follow(w.hand, w.o, e);
      A.hand[w.hand].position.z -= Math.sin(e * Math.PI) * 0.07;
      if (w.t > 0.68) this.away = null;
    }
    A.solve();
  }

  /** onde cada mão está no aro (rad a partir de 9h15), giro do volante em que pegou, e a troca em andamento */
  private hh = [0, 0];
  private gi = [0, 0];
  private sw = [{ t: 0, from: 0 }, { t: 0, from: 0 }];
  /** a mão vai com o aro até uns 60° (mais que isso o braço tapa o navegador); no fim solta, volta por cima dele e pega de novo. Uma de cada vez */
  private shuffle(dt: number, a: number, r: number): void {
    const T = 0.24;
    for (const q of [0, 1] as const) {
      const s = q ? -1 : 1;
      const lo = q ? -1.05 : -0.5;
      const hi = q ? 0.5 : 1.05;
      const m = this.sw[q];
      const free = m.t <= 0 && this.sw[1 - q].t <= 0;
      let h = a - this.gi[q];
      const home = Math.abs(a) < 0.12 && Math.abs(h) > 0.16;
      if (free && (h > hi || h < lo || home)) {
        m.t = T;
        m.from = this.hh[q];
        this.gi[q] = a - (home ? a : Math.sign(h) * -(h > 0 === !q ? 0.25 : 0.4));
        h = a - this.gi[q];
      }
      h = Math.max(lo, Math.min(hi, h));
      let up = 0;
      if (m.t > 0) {
        m.t -= dt;
        const e = Math.min(1, 1 - Math.max(0, m.t) / T);
        up = Math.sin(e * Math.PI) * 0.05;
        h = m.from + (h - m.from) * e * e * (3 - 2 * e);
      }
      this.hh[q] = h;
      const f = (q ? Math.PI - 0.06 : 0.06) + h;
      const c = Math.cos(f);
      const n = Math.sin(f);
      gripTo(this.g[q], s as 1 | -1, [c * r, n * r, -up], [-n * s, c * s, 0], [c * 0.3, -0.2, -0.95]);
    }
  }
  /** maior dobra de pulso agora (rad) */
  get bend(): number {
    return this.arms?.bend ?? 0;
  }
  private away: { o: THREE.Object3D; hand: 0 | 1; t: number } | null = null;
  /** leva uma das mãos até `o` (base de gripTo) e volta para o volante */
  touch(o: THREE.Object3D, hand: 0 | 1): void {
    this.away = { o, hand, t: 0 };
  }
  /** câmera no olho do motorista; yaw/pitch = arrasto do jogador */
  camera(cam: THREE.PerspectiveCamera, yaw = 0, pitch = 0): void {
    const p = this.parent;
    p.updateWorldMatrix(true, false);
    p.localToWorld(_p.set(...this.o.eye));
    // olhar para trás move a cabeça para o lado da janela
    cam.position.copy(_p);
    p.getWorldQuaternion(_q);
    _e.set(-(this.o.pitch) + pitch, Math.PI + (this.o.yaw ?? 0) + yaw, 0, 'YXZ');
    cam.quaternion.copy(_q).multiply(_q2.setFromEuler(_e));
  }
}
const _q2 = new THREE.Quaternion();
let SKY: THREE.Texture | null = null;
/** reflexo parado: céu claro, linha da mata e chão */
function skyTex(): THREE.Texture {
  if (SKY) return SKY;
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, 128);
  for (const [k, col] of [[0, '#7fb2de'], [0.42, '#dfe9ec'], [0.47, '#5b7a4c'], [0.6, '#3f5a35'], [0.63, '#a5683f'], [1, '#7c4a2b']] as [number, string][]) g.addColorStop(k, col);
  x.fillStyle = g;
  x.fillRect(0, 0, 32, 128);
  SKY = new THREE.CanvasTexture(c);
  SKY.colorSpace = THREE.SRGBColorSpace;
  return SKY;
}
/** sanfona de borracha na base das alavancas */
function gaiter(b: Mb): void {
  b.use(S.rubber, 0x1a1b1e).lathe([[0.05, 0], [0.052, 0.008], [0.036, 0.016], [0.042, 0.026], [0.026, 0.034], [0.031, 0.044], [0.014, 0.056]], 'y', 0, 0, 0, 16);
}
