/* OURO TRUCK — o telefone preso no painel: mapa da rota e avisos do caminho (radar, posto). Desenho nosso.
 * O aviso cresce ao chegar perto, mostra a distância e o limite, e fica vermelho com o caminhão acima dele. */
import * as THREE from 'three';
import type { P3 } from '../../3d/model/mb';
import { Screen } from '../garimpo/models/cockpit';

export interface Alert {
  kind: 'radar' | 'posto' | 'sinistro' | 'obra' | 'fogo';
  /** metros que faltam */
  m: number;
  limit?: number;
  over?: boolean;
}
/** 0 = avisa com som, 1 = também o aparelho na cabine, 2 = calado e guardado */
export type PhoneMode = 0 | 1 | 2;
export const dist = (m: number): string => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.max(0, Math.round(m / 10) * 10)} m`);
const FONT = "'Fredoka',system-ui,sans-serif";

/** câmera em poste (radar) ou bomba (posto), num quadrado de lado 1 com centro no zero */
function icon(x: CanvasRenderingContext2D, k: Alert['kind'], cx: number, cy: number, r: number, col: string): void {
  x.save();
  x.translate(cx, cy);
  x.scale(r, r);
  x.fillStyle = col;
  x.beginPath();
  x.arc(0, 0, 1, 0, 7);
  x.fill();
  x.fillStyle = x.strokeStyle = '#ffffff';
  x.lineWidth = 0.13;
  if (k === 'sinistro' || k === 'obra') {
    x.lineJoin = 'round';
    x.lineWidth = 0.17;
    x.beginPath();
    x.moveTo(0, -0.58);
    x.lineTo(0.62, 0.42);
    x.lineTo(-0.62, 0.42);
    x.closePath();
    x.stroke();
    x.fillRect(-0.07, -0.22, 0.14, 0.32);
    x.fillRect(-0.07, 0.17, 0.14, 0.13);
  } else if (k === 'fogo') {
    // labareda com o miolo vazado
    x.beginPath();
    x.moveTo(0.06, -0.68);
    x.bezierCurveTo(0.12, -0.3, 0.52, -0.12, 0.46, 0.24);
    x.bezierCurveTo(0.4, 0.62, -0.4, 0.66, -0.46, 0.2);
    x.bezierCurveTo(-0.48, -0.04, -0.34, -0.16, -0.24, -0.34);
    x.bezierCurveTo(-0.2, -0.2, -0.14, -0.14, -0.08, -0.12);
    x.bezierCurveTo(-0.12, -0.34, -0.08, -0.54, 0.06, -0.68);
    x.fill();
    x.fillStyle = col;
    x.beginPath();
    x.arc(0.02, 0.28, 0.17, 0, 7);
    x.fill();
  } else if (k === 'radar') {
    x.beginPath();
    x.roundRect(-0.56, -0.42, 0.78, 0.46, 0.09);
    x.fill();
    x.beginPath();
    x.moveTo(0.27, -0.26);
    x.lineTo(0.6, -0.44);
    x.lineTo(0.6, 0.06);
    x.lineTo(0.27, -0.12);
    x.fill();
    x.fillRect(-0.24, 0.04, 0.12, 0.56);
    x.fillStyle = col;
    x.beginPath();
    x.arc(-0.32, -0.19, 0.12, 0, 7);
    x.fill();
  } else {
    x.beginPath();
    x.roundRect(-0.5, -0.56, 0.66, 1.12, 0.09);
    x.fill();
    x.beginPath();
    x.moveTo(0.16, -0.05);
    x.lineTo(0.4, -0.05);
    x.lineTo(0.4, 0.34);
    x.lineTo(0.58, 0.34);
    x.lineTo(0.58, -0.24);
    x.lineTo(0.36, -0.44);
    x.stroke();
    x.fillStyle = col;
    x.fillRect(-0.37, -0.42, 0.4, 0.32);
  }
  x.restore();
}
function disc(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, n: number): void {
  x.beginPath();
  x.arc(cx, cy, r, 0, 7);
  x.fillStyle = '#ffffff';
  x.fill();
  x.lineWidth = r * 0.24;
  x.strokeStyle = '#e0301f';
  x.stroke();
  x.fillStyle = '#16100b';
  x.font = `800 ${r * 0.95}px ${FONT}`;
  x.textAlign = 'center';
  x.fillText(String(n), cx, cy + r * 0.06);
}
export function drawPhone(x: CanvasRenderingContext2D, w: number, h: number, pts: P3[], a: Alert | null, mode: PhoneMode, t: number): void {
  x.fillStyle = '#05070a';
  x.fillRect(0, 0, w, h);
  x.textBaseline = 'middle';
  if (mode === 2) return;
  const bad = !!a?.over;
  x.fillStyle = bad ? '#3a1113' : '#1b2833';
  x.fillRect(0, 0, w, h);
  // rota: some para a direita quando há aviso
  const k = h / 300;
  const ox = a ? w * 0.84 : w * 0.5;
  for (const [lw, c] of [[h * 0.2, '#0c131a'], [h * 0.15, '#8fa3b5'], [h * 0.09, '#ff8a1c']] as [number, string][]) {
    x.strokeStyle = c;
    x.lineWidth = lw;
    x.lineJoin = x.lineCap = 'round';
    x.beginPath();
    pts.forEach((p, i) => (i ? x.lineTo(ox - p[0] * k, h * 0.82 - p[2] * k) : x.moveTo(ox - p[0] * k, h * 0.82 - p[2] * k)));
    x.stroke();
  }
  x.fillStyle = '#2f9dff';
  x.strokeStyle = '#ffffff';
  x.lineWidth = h * 0.025;
  x.beginPath();
  x.arc(ox, h * 0.82, h * 0.085, 0, 7);
  x.fill();
  x.stroke();
  if (a) {
    x.fillStyle = bad ? '#d8261c' : a.kind === 'radar' ? '#12344d' : a.kind === 'posto' ? '#14502f' : '#6b3208';
    x.beginPath();
    x.roundRect(0, 0, w * 0.68, h, [0, h * 0.1, h * 0.1, 0]);
    x.fill();
    // cresce de 700 m até 100 m, e pulsa acima do limite
    const g = Math.max(0, Math.min(1, 1 - (a.m - 100) / 600));
    const r = h * (0.17 + 0.09 * g) * (bad ? 1 + 0.06 * Math.sin(t * 12) : 1);
    icon(x, a.kind, w * 0.17, h * 0.32, r, bad ? '#7d0f0a' : a.kind === 'radar' ? '#2f9dff' : a.kind === 'posto' ? '#2fb866' : '#e8791c');
    if (a.limit) disc(x, w * 0.48, h * 0.32, h * (0.19 + 0.05 * g), a.limit);
    x.fillStyle = '#ffffff';
    x.font = `800 ${h * 0.36}px ${FONT}`;
    x.textAlign = 'center';
    x.fillText(dist(a.m), w * 0.34, h * 0.79, w * 0.62);
  }
}
/** aparelho no suporte de ventosa, à esquerda do volante */
export class Phone {
  readonly root = new THREE.Group();
  readonly screen = new Screen(0.2, 0.108, 640, undefined, 8);
  mode: PhoneMode = 0;
  private t = 0;
  constructor(at: P3, turn: number) {
    this.root.position.set(...at);
    this.root.rotation.set(-0.14, Math.PI + turn, 0, 'YXZ');
    const dark = new THREE.MeshStandardMaterial({ color: 0x121417, roughness: 0.35, metalness: 0.4 });
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), dark);
      m.position.set(x, y, z);
      m.rotation.x = rx;
      this.root.add(m);
    };
    box(0.212, 0.118, 0.009, 0, 0, -0.006);
    // garras e haste até o painel
    box(0.05, 0.012, 0.02, 0, -0.062, -0.004);
    box(0.05, 0.012, 0.02, 0, 0.062, -0.004);
    box(0.05, 0.13, 0.008, 0, 0, -0.016);
    box(0.018, 0.13, 0.018, 0, -0.08, -0.045, 0.5);
    this.root.add(this.screen.mesh);
    this.root.visible = false;
  }
  draw(dt: number, pts: P3[], a: Alert | null): void {
    this.t += dt;
    // guardado até a pessoa pedir: na cabine já tem o navegador
    this.root.visible = this.mode === 1;
    if (this.mode !== 1) return;
    this.screen.draw(dt, (x, w, h) => drawPhone(x, w, h, pts, a, this.mode, this.t));
  }
}
