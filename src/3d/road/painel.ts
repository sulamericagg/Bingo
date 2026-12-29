/* ============================================================
 *  PAINEL — todos os letreiros de um lugar numa textura só: uma chamada de desenho para a fachada inteira.
 *    const p = new Painel(1024, 512);  p.poe(256, 80, (x, w, h) => …, [largura, altura, x, y, z, giro]);  g.add(p.malha());
 * ============================================================ */
import * as THREE from 'three';

export type Pinta = (x: CanvasRenderingContext2D, w: number, h: number) => void;
type Onde = [w: number, h: number, x: number, y: number, z: number, ry?: number, rx?: number];
export class Painel {
  private cv = document.createElement('canvas');
  private x: CanvasRenderingContext2D;
  private cx = 0;
  private cy = 0;
  private lin = 0;
  private P: number[] = [];
  private U: number[] = [];
  private N: number[] = [];
  private I: number[] = [];
  constructor(private W = 1024, private H = 512) {
    this.cv.width = W;
    this.cv.height = H;
    this.x = this.cv.getContext('2d')!;
  }
  /** desenha uma placa de w×h pixels e cola em um ou mais lugares */
  poe(w: number, h: number, pinta: Pinta, ...onde: Onde[]): this {
    if (this.cx + w > this.W) (this.cx = 0), (this.cy += this.lin + 2), (this.lin = 0);
    const { x } = this;
    x.save();
    x.translate(this.cx, this.cy);
    x.beginPath();
    x.rect(0, 0, w, h);
    x.clip();
    pinta(x, w, h);
    x.restore();
    const u0 = (this.cx + 0.5) / this.W;
    const u1 = (this.cx + w - 0.5) / this.W;
    const v1 = 1 - (this.cy + 0.5) / this.H;
    const v0 = 1 - (this.cy + h - 0.5) / this.H;
    this.cx += w + 2;
    this.lin = Math.max(this.lin, h);
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    for (const [lw, lh, X, Y, Z, ry = 0, rx = 0] of onde) {
      const i = this.P.length / 3;
      e.set(rx, ry, 0, 'YXZ');
      for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
        p.set(a * lw, b * lh, 0).applyEuler(e);
        this.P.push(p.x + X, p.y + Y, p.z + Z);
        p.set(0, 0, 1).applyEuler(e);
        this.N.push(p.x, p.y, p.z);
        this.U.push(a < 0 ? u0 : u1, b < 0 ? v0 : v1);
      }
      this.I.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
    return this;
  }
  malha(luz = 0.22): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
    g.setIndex(this.I);
    const map = new THREE.CanvasTexture(this.cv);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: luz, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  }
}
const FONTE = 'Fredoka, system-ui, sans-serif';
/** texto que cabe na largura */
export function escreve(x: CanvasRenderingContext2D, t: string, cx: number, cy: number, px: number, larg: number, cor: string, sombra = ''): number {
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = `700 ${px}px ${FONTE}`;
  const m = x.measureText(t).width;
  if (m > larg) x.font = `700 ${(px *= larg / m)}px ${FONTE}`;
  if (sombra) (x.fillStyle = sombra), x.fillText(t, cx + px * 0.05, cy + px * 0.07);
  x.fillStyle = cor;
  x.fillText(t, cx, cy);
  return Math.min(m, larg);
}
export const css = (c: number): string => '#' + c.toString(16).padStart(6, '0');
/** poeira escorrida de letreiro velho */
export function encarde(x: CanvasRenderingContext2D, w: number, h: number, k: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const a = Math.abs(Math.sin(i * 12.9898 + k * 78.2) * 43758.5) % 1;
    const g = x.createLinearGradient(0, 0, 0, h * (0.4 + a * 0.6));
    g.addColorStop(0, 'rgba(70,50,34,.16)');
    g.addColorStop(1, 'rgba(70,50,34,0)');
    x.fillStyle = g;
    x.fillRect(((a * 7919) % 1) * w, 0, 3 + a * w * 0.03, h);
  }
}
