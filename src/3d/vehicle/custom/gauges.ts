/** PAINEL DE INSTRUMENTOS de verdade: mostradores fundos com aro, números que acendem, ponteiros em peça
 *  própria e visor no meio. Cor dos números e dos ponteiros troca na hora. */
import * as THREE from 'three';
import { type Mb, part } from '../../model/mb';
import { tr } from './trim';

const FONT = "'Fredoka',system-ui,sans-serif";
/** centro x, y, raio, valor em cada volta */
interface Dial {
  x: number;
  y: number;
  r: number;
  n: number;
  lab: (i: number) => string;
  red: [number, number];
  unit: string;
  k: number;
}
const A0 = 2.36;
const A1 = 4.7;
export interface GaugeIn {
  kmh: number;
  /** 0..1 do conta-giros */
  rpm: number;
  gear: string;
  fuel: number;
  temp: number;
  /** luzes: seta esq., seta dir., farol alto, freio de mão, motor, embaçado, limpador, piloto */
  tell: boolean[];
  /** linhas do visor */
  km: number;
  goal: string;
}
export class GaugeCluster {
  readonly group = new THREE.Group();
  private face: THREE.MeshStandardMaterial;
  private fc: HTMLCanvasElement;
  private em: HTMLCanvasElement;
  private lcd: HTMLCanvasElement;
  private lcdT: THREE.CanvasTexture;
  private needles: THREE.Mesh[] = [];
  private nm: THREE.MeshStandardMaterial;
  private val = [0, 0, 0.7, 0.3];
  private t = 9;
  private D: Dial[];
  private num = '#ffffff';
  private bg = '#0b0d10';
  readonly W = 0.5;
  readonly H = 0.19;
  constructor(readonly max = 120, trim?: THREE.Material) {
    this.D = [
      { x: -0.158, y: 0, r: 0.083, n: 6, lab: (i) => String(i * 5), red: [0.8, 1], unit: 'rpm ×100', k: 1 },
      { x: 0.158, y: 0, r: 0.083, n: max / 20, lab: (i) => String(i * 20), red: [0.75, 1], unit: 'km/h', k: 1 },
      { x: -0.036, y: 0.05, r: 0.031, n: 2, lab: (i) => 'E½F'[i], red: [0, 0.16], unit: '', k: 1.7 },
      { x: 0.036, y: 0.05, r: 0.031, n: 2, lab: (i) => 'C·H'[i], red: [0.84, 1], unit: '', k: 1.7 },
    ];
    this.fc = document.createElement('canvas');
    this.em = document.createElement('canvas');
    this.fc.width = this.em.width = 1600;
    this.fc.height = this.em.height = 608;
    const t1 = new THREE.CanvasTexture(this.fc);
    const t2 = new THREE.CanvasTexture(this.em);
    for (const t of [t1, t2]) {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
    }
    this.face = new THREE.MeshStandardMaterial({ map: t1, emissiveMap: t2, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.75 });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(this.W, this.H), this.face);
    plate.receiveShadow = true;
    this.group.add(plate);
    // aros, tubos e moldura
    const rings = part((b: Mb) => {
      if (b.far) return;
      b.edge = 0;
      for (const d of this.D) {
        const h = d.r > 0.05 ? 0.018 : 0.01;
        b.use(tr('liso', 'direto', 0.55), 0x0a0b0d).lathe([[d.r + 0.001, h], [d.r, 0.0005]], 'z', d.x, d.y, 0, 64);
        b.use(tr('liso', 'direto', 0.12, 1), 0xdfe3e6).lathe([[d.r, h * 0.8], [d.r + 0.0006, h + 0.003], [d.r + 0.0035, h + 0.0045], [d.r + 0.0062, h + 0.002], [d.r + 0.007, 0]].reverse() as [number, number][], 'z', d.x, d.y, 0, 72);
      }
      b.use(tr('liso', 'direto', 0.2), 0x08090a).box(0.128, 0.004, 0.006, 0, 0.004, 0.002, 0.001).box(0.128, 0.004, 0.006, 0, -0.084, 0.002, 0.001).box(0.004, 0.09, 0.006, 0.063, -0.04, 0.002, 0.001).box(0.004, 0.09, 0.006, -0.063, -0.04, 0.002, 0.001);
      // eixo dos ponteiros
      for (const d of this.D) b.use(tr('liso', 'direto', 0.3), 0x15171a).lathe([[0, 0.0135], [d.r * 0.1, 0.0125], [d.r * 0.14, 0.009], [d.r * 0.14, 0.002]].reverse() as [number, number][], 'z', d.x, d.y, 0, 28);
    }, 8, 0.01);
    if (trim) rings.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).material = trim) : 0));
    this.group.add(rings);
    this.nm = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff5a1f, emissiveIntensity: 1, roughness: 0.5 });
    for (const d of this.D) {
      const r = d.r;
      const g = new THREE.BufferGeometry();
      const w = r * 0.034;
      const z = 0.008;
      g.setAttribute('position', new THREE.Float32BufferAttribute([-r * 0.24, w * 1.5, z, -r * 0.24, -w * 1.5, z, 0, -w * 1.4, z + 0.001, 0, w * 1.4, z + 0.001, r * 0.86, -w * 0.35, z, r * 0.86, w * 0.35, z], 3));
      g.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4, 3, 4, 5]);
      g.computeVertexNormals();
      const n = new THREE.Mesh(g, this.nm);
      n.position.set(d.x, d.y, 0);
      this.needles.push(n);
      this.group.add(n);
    }
    this.lcd = document.createElement('canvas');
    this.lcd.width = 384;
    this.lcd.height = 256;
    this.lcdT = new THREE.CanvasTexture(this.lcd);
    this.lcdT.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.122, 0.0813), new THREE.MeshBasicMaterial({ map: this.lcdT }));
    s.position.set(0, -0.04, 0.0012);
    this.group.add(s);
    this.paint();
  }
  /** cores: números, ponteiros, fundo */
  look(num: string, needle: string, bg = this.bg): void {
    this.nm.emissive.set(needle);
    if (num === this.num && bg === this.bg) return;
    this.num = num;
    this.bg = bg;
    this.paint();
  }
  private paint(): void {
    const P = this.fc.width / this.W;
    for (const [cv, glow] of [[this.fc, false], [this.em, true]] as [HTMLCanvasElement, boolean][]) {
      const x = cv.getContext('2d')!;
      x.fillStyle = glow ? '#000' : '#101215';
      x.fillRect(0, 0, cv.width, cv.height);
      for (const d of this.D) {
        const cx = (d.x + this.W / 2) * P;
        const cy = (this.H / 2 - d.y) * P;
        const r = d.r * P;
        const big = d.r > 0.05;
        if (!glow) {
          const g = x.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
          g.addColorStop(0, '#23272d');
          g.addColorStop(0.62, this.bg);
          g.addColorStop(1, '#060708');
          x.fillStyle = g;
          x.beginPath();
          x.arc(cx, cy, r, 0, 7);
          x.fill();
          // estrias circulares finas
          x.strokeStyle = 'rgba(255,255,255,.028)';
          x.lineWidth = 1;
          for (let q = r * 0.2; q < r * 0.66; q += 3) {
            x.beginPath();
            x.arc(cx, cy, q, 0, 7);
            x.stroke();
          }
        }
        const A = (q: number) => A0 + q * A1;
        x.lineWidth = r * 0.055;
        x.strokeStyle = '#ff2e1a';
        x.beginPath();
        x.arc(cx, cy, r * 0.93, A(d.red[0]), A(d.red[1]));
        x.stroke();
        const sub = big ? 10 : 4;
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        for (let i = 0; i <= d.n * sub; i++) {
          const a = A(i / (d.n * sub));
          const m = i % sub === 0;
          const h = i % (sub / 2) === 0;
          x.strokeStyle = this.num;
          x.globalAlpha = m ? 1 : h ? 0.9 : 0.55;
          x.lineWidth = r * (m ? 0.03 : 0.013) * d.k;
          const q0 = m ? 0.78 : h ? 0.83 : 0.87;
          x.beginPath();
          x.moveTo(cx + Math.cos(a) * r * q0, cy + Math.sin(a) * r * q0);
          x.lineTo(cx + Math.cos(a) * r * 0.955, cy + Math.sin(a) * r * 0.955);
          x.stroke();
          x.globalAlpha = 1;
          if (m) {
            x.fillStyle = this.num;
            x.font = `600 ${r * 0.165 * d.k}px ${FONT}`;
            x.fillText(d.lab(i / sub), cx + Math.cos(a) * r * (big ? 0.62 : 0.5), cy + Math.sin(a) * r * (big ? 0.62 : 0.5));
          }
        }
        x.globalAlpha = 0.75;
        x.fillStyle = this.num;
        x.font = `500 ${r * 0.105}px ${FONT}`;
        if (d.unit) x.fillText(d.unit, cx, cy + r * 0.42);
        x.globalAlpha = 1;
        if (!big) {
          // bomba / termômetro
          x.strokeStyle = x.fillStyle = this.num;
          x.lineWidth = r * 0.05;
          const y = cy + r * 0.5;
          if (d.x < 0) {
            x.fillRect(cx - r * 0.16, y - r * 0.2, r * 0.22, r * 0.4);
            x.strokeRect(cx + r * 0.06, y - r * 0.12, r * 0.12, r * 0.26);
          } else {
            x.beginPath();
            x.arc(cx, y + r * 0.12, r * 0.1, 0, 7);
            x.fill();
            x.fillRect(cx - r * 0.035, y - r * 0.24, r * 0.07, r * 0.34);
          }
        }
      }
    }
    this.face.map!.needsUpdate = this.face.emissiveMap!.needsUpdate = true;
  }
  /** night 0..1 = força da luz dos números */
  update(dt: number, i: GaugeIn, night: number): void {
    const want = [i.rpm, i.kmh / this.max, i.fuel, i.temp];
    const k = 1 - Math.exp(-dt * 9);
    want.forEach((w, q) => {
      this.val[q] += (Math.max(0, Math.min(1.02, w)) - this.val[q]) * k;
      this.needles[q].rotation.z = -(A0 + this.val[q] * A1);
    });
    this.face.emissiveIntensity = 0.42 + night * 0.75;
    this.t += dt;
    if (this.t < 0.12) return;
    this.t = 0;
    const x = this.lcd.getContext('2d')!;
    x.fillStyle = '#04070a';
    x.fillRect(0, 0, 384, 256);
    x.fillStyle = this.num;
    x.textBaseline = 'middle';
    x.textAlign = 'left';
    x.font = `700 118px ${FONT}`;
    x.fillText(i.gear, 22, 92);
    x.textAlign = 'right';
    x.font = `700 84px ${FONT}`;
    x.fillText(String(Math.round(i.kmh)), 362, 76);
    x.font = `500 28px ${FONT}`;
    x.globalAlpha = 0.65;
    x.fillText('km/h', 362, 130);
    x.globalAlpha = 1;
    x.textAlign = 'left';
    x.font = `600 32px ${FONT}`;
    x.fillText(`${i.km.toFixed(1)} km`, 22, 176);
    x.textAlign = 'right';
    x.fillText(i.goal, 362, 176);
    // luzes de aviso
    const C = ['#38e070', '#38e070', '#4aa3ff', '#ff3b26', '#ffb020', '#ffb020', '#38e070', '#38e070'];
    i.tell.forEach((on, q) => {
      const cx = 32 + q * 45.5;
      const cy = 226;
      x.globalAlpha = on ? 1 : 0.14;
      x.strokeStyle = x.fillStyle = C[q];
      x.lineWidth = 3.4;
      x.beginPath();
      if (q < 2) {
        const s = q ? 1 : -1;
        x.moveTo(cx + 14 * s, cy);
        x.lineTo(cx, cy - 13);
        x.lineTo(cx, cy - 6);
        x.lineTo(cx - 13 * s, cy - 6);
        x.lineTo(cx - 13 * s, cy + 6);
        x.lineTo(cx, cy + 6);
        x.lineTo(cx, cy + 13);
        x.closePath();
        x.fill();
      } else if (q === 2) {
        x.arc(cx + 4, cy, 11, -Math.PI / 2, Math.PI / 2);
        x.closePath();
        for (const e of [-8, 0, 8]) {
          x.moveTo(cx - 3, cy + e);
          x.lineTo(cx - 15, cy + e);
        }
        x.stroke();
      } else if (q === 3) {
        x.arc(cx, cy, 11, 0, 7);
        x.stroke();
        x.font = `700 18px ${FONT}`;
        x.textAlign = 'center';
        x.fillText('P', cx, cy + 1);
      } else if (q === 4) {
        x.strokeRect(cx - 11, cy - 7, 20, 14);
        x.moveTo(cx - 5, cy - 12);
        x.lineTo(cx + 5, cy - 12);
        x.moveTo(cx + 10, cy);
        x.lineTo(cx + 15, cy);
        x.stroke();
      } else if (q === 5) {
        x.strokeRect(cx - 13, cy - 11, 26, 14);
        for (const e of [-7, 0, 7]) {
          x.moveTo(cx + e, cy + 13);
          x.bezierCurveTo(cx + e + 5, cy + 8, cx + e - 5, cy, cx + e, cy - 6);
        }
        x.stroke();
      } else if (q === 6) {
        x.arc(cx, cy + 12, 22, Math.PI * 1.2, Math.PI * 1.8);
        x.moveTo(cx - 8, cy + 11);
        x.lineTo(cx + 8, cy - 8);
        x.stroke();
      } else {
        x.arc(cx, cy, 11, Math.PI * 0.8, Math.PI * 2.2);
        x.moveTo(cx, cy);
        x.lineTo(cx + 7, cy - 6);
        x.stroke();
      }
    });
    x.globalAlpha = 1;
    this.lcdT.needsUpdate = true;
  }
  dispose(): void {
    this.face.map!.dispose();
    this.face.emissiveMap!.dispose();
    this.face.dispose();
    this.lcdT.dispose();
    this.nm.dispose();
  }
}
