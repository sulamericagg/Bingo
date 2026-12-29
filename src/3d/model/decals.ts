/* ============================================================
 *  MODELAGEM — atlas de adesivos das máquinas (marca própria "Bloop Máquinas", placas, avisos,
 *  mostradores do painel). O texto é medido antes de desenhar: nunca sai cortado.
 * ============================================================ */
import { MARCA } from './marca';
import * as THREE from 'three';
import { plateText } from './plates';

/** regiões [u, v, largura, altura] em frações do atlas (v de cima para baixo) */
export const REG = {
  logoWide: [0, 0, 0.75, 0.125],
  logoWideW: [0, 0.125, 0.75, 0.125],
  logo: [0, 0.25, 0.375, 0.1875],
  logoW: [0.375, 0.25, 0.375, 0.1875],
  gear: [0.75, 0, 0.125, 0.125],
  gearW: [0.875, 0, 0.125, 0.125],
  hazard: [0, 0.4375, 0.5, 0.0625],
  reflect: [0.5, 0.4375, 0.5, 0.0625],
  /** a placa muda a cada veículo: ver newPlate() */
  plate: [0, 0.5, 0.25, 0.09375],
  num1: [0.75, 0.125, 0.125, 0.125],
  num2: [0.875, 0.125, 0.125, 0.125],
  warn: [0.75, 0.25, 0.125, 0.125],
  tail: [0.25, 0.5, 0.375, 0.09375],
  dash: [0, 0.59375, 0.375, 0.1875],
  screen: [0.375, 0.59375, 0.25, 0.1875],
  gold: [0.625, 0.5, 0.375, 0.1875],
  sign: [0, 0.78125, 0.75, 0.21875],
  tips: [0.875, 0.25, 0.125, 0.1875],
  cross: [0.75, 0.375, 0.125, 0.0625],
  gauge: [0.625, 0.6875, 0.125, 0.09375],
  load: [0.75, 0.6875, 0.25, 0.09375],
  drop: [0.75, 0.79, 0.1, 0.1],
  map: [0.86, 0.79, 0.14, 0.1],
  /** transporte de inflamável: losango e painel laranja com os números */
  risco: [0.75, 0.892, 0.106, 0.106],
  onu: [0.862, 0.892, 0.138, 0.102],
  /** placa traseira dos conjuntos longos, com o comprimento de cada um */
  longo20: [0, 1.5, 0.5, 0.09375],
  longo25: [0.5, 1.5, 0.5, 0.09375],
  longo30: [0, 1.59375, 0.5, 0.09375],
} as const;
export type Region = keyof typeof REG;

const W = 1024;
/** o atlas tem uma vez e meia a altura: embaixo ficam 48 placas de carro, uma por veículo */
export const TALL = 1.6875;
const PLATES = 48;
let plateNo = 0;
let plateSeq = 0;
/** o próximo veículo montado leva esta placa (sem número = a seguinte da fila) */
export function newPlate(seed?: number): number {
  return (plateNo = (seed ?? 23 + plateSeq++) % PLATES);
}
const plateCell = (i: number): [number, number, number, number] => [(i % 6) / 6, 1 + ((i / 6) | 0) * 0.0625, 1 / 6, 0.0625];
/** região no atlas, já com a placa do veículo atual */
export const regionOf = (r: Region): readonly [number, number, number, number] => (r === 'plate' ? plateCell(plateNo) : REG[r]);
let mat: THREE.MeshLambertMaterial | null = null;
export function decalMat(): THREE.MeshLambertMaterial {
  if (mat) return mat;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = W * TALL;
  const x = c.getContext('2d')!;
  const rc = (r: Region) => REG[r].map((v) => v * W) as unknown as [number, number, number, number];
  const font = (px: number, w = 800) => `${w} ${px}px Fredoka, 'Arial Black', Arial, sans-serif`;
  /** escreve ajustando o tamanho para caber em mw */
  const fit = (s: string, px: number, mw: number, tx: number, ty: number, w = 800) => {
    x.font = font(px, w);
    const l = x.measureText(s).width;
    if (l > mw) x.font = font((px * mw) / l, w);
    x.fillText(s, tx, ty);
  };
  const gear = (cx: number, cy: number, r: number, fg: string) => {
    x.fillStyle = fg;
    x.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const d = (Math.PI * 2) / 10;
      x.lineTo(cx + Math.cos(a - d * 0.32) * r * 0.78, cy + Math.sin(a - d * 0.32) * r * 0.78);
      x.lineTo(cx + Math.cos(a - d * 0.2) * r, cy + Math.sin(a - d * 0.2) * r);
      x.lineTo(cx + Math.cos(a + d * 0.2) * r, cy + Math.sin(a + d * 0.2) * r);
      x.lineTo(cx + Math.cos(a + d * 0.32) * r * 0.78, cy + Math.sin(a + d * 0.32) * r * 0.78);
    }
    x.fill();
    x.globalCompositeOperation = 'destination-out';
    x.beginPath();
    x.arc(cx, cy, r * 0.5, 0, 7);
    x.fill();
    x.globalCompositeOperation = 'source-over';
    // carinha no miolo; em outra marca, a letra dela
    x.beginPath();
    x.arc(cx, cy, r * 0.4, 0, 7);
    x.fill();
    x.globalCompositeOperation = 'destination-out';
    if (MARCA.letra === 'B') {
      for (const s of [-1, 1]) {
        x.beginPath();
        x.ellipse(cx + s * r * 0.14, cy - r * 0.04, r * 0.055, r * 0.09, 0, 0, 7);
        x.fill();
      }
      x.lineWidth = r * 0.05;
      x.lineCap = 'round';
      x.beginPath();
      x.arc(cx, cy + r * 0.05, r * 0.12, 0.25 * Math.PI, 0.75 * Math.PI);
      x.stroke();
    } else {
      const keep = [x.font, x.textAlign] as const;
      x.font = `900 ${r * 0.62}px system-ui, sans-serif`;
      x.textAlign = 'center';
      x.fillText(MARCA.letra, cx, cy + r * 0.03);
      [x.font, x.textAlign] = keep;
    }
    x.globalCompositeOperation = 'source-over';
  };
  x.textBaseline = 'middle';
  for (const [r, fg] of [['logoWide', '#191a1c'], ['logoWideW', '#ffffff']] as const) {
    const [a, b, w, h] = rc(r);
    gear(a + h * 0.52, b + h * 0.5, h * 0.42, fg);
    x.fillStyle = fg;
    fit(`${MARCA.nome.toUpperCase()} MÁQUINAS`, h * 0.62, w - h * 1.3, a + h * 1.12, b + h * 0.54);
  }
  for (const [r, fg] of [['logo', '#191a1c'], ['logoW', '#ffffff']] as const) {
    const [a, b, w, h] = rc(r);
    gear(a + h * 0.48, b + h * 0.5, h * 0.4, fg);
    x.fillStyle = fg;
    fit(MARCA.nome.toUpperCase(), h * 0.42, w - h * 1.04, a + h * 0.98, b + h * 0.36);
    fit('MÁQUINAS', h * 0.27, w - h * 1.04, a + h * 0.98, b + h * 0.7);
  }
  for (const [r, fg] of [['gear', '#191a1c'], ['gearW', '#ffffff']] as const) {
    const [a, b, w, h] = rc(r);
    gear(a + w / 2, b + h / 2, w * 0.44, fg);
  }
  const stripes = (r: Region, c1: string, c2: string, k: number) => {
    const [a, b, w, h] = rc(r);
    x.save();
    x.beginPath();
    x.rect(a, b, w, h);
    x.clip();
    x.fillStyle = c1;
    x.fillRect(a, b, w, h);
    x.fillStyle = c2;
    for (let i = -h * 2; i < w + h; i += h * k) {
      x.beginPath();
      x.moveTo(a + i, b + h);
      x.lineTo(a + i + (h * k) / 2, b + h);
      x.lineTo(a + i + (h * k) / 2 + h, b);
      x.lineTo(a + i + h, b);
      x.fill();
    }
    x.restore();
  };
  stripes('hazard', '#f5b81c', '#1b1b1c', 1.3);
  {
    // losango vermelho: chama em cima, classe embaixo
    const [a, d, w, h] = rc('risco');
    const [cx, cy] = [a + w / 2, d + h / 2];
    const dia = (r: number) => (x.beginPath(), x.moveTo(cx, cy - r), x.lineTo(cx + r, cy), x.lineTo(cx, cy + r), x.lineTo(cx - r, cy), x.closePath());
    x.fillStyle = '#ffffff';
    dia(w * 0.49), x.fill();
    x.fillStyle = '#d2201a';
    dia(w * 0.465), x.fill();
    x.strokeStyle = '#ffffff';
    x.lineWidth = w * 0.014;
    dia(w * 0.41), x.stroke();
    x.fillStyle = '#ffffff';
    const f = (px: number, py: number): [number, number] => [cx + px * w, cy + py * w];
    x.beginPath();
    x.moveTo(...f(0.005, -0.31));
    x.bezierCurveTo(...f(0.04, -0.2), ...f(0.13, -0.17), ...f(0.095, -0.04));
    x.bezierCurveTo(...f(0.07, 0.03), ...f(-0.07, 0.03), ...f(-0.095, -0.04));
    x.bezierCurveTo(...f(-0.11, -0.11), ...f(-0.06, -0.13), ...f(-0.055, -0.19));
    x.bezierCurveTo(...f(-0.02, -0.15), ...f(-0.03, -0.24), ...f(0.005, -0.31));
    x.fill();
    x.fillRect(cx - w * 0.13, cy + w * 0.025, w * 0.26, w * 0.022);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    fit('INFLAMÁVEL', w * 0.085, w * 0.5, cx, cy + w * 0.115);
    fit('3', w * 0.2, w * 0.2, cx, cy + w * 0.275);
  }
  {
    // painel laranja: risco em cima, produto embaixo
    const [a, d, w, h] = rc('onu');
    x.fillStyle = '#17181a';
    x.fillRect(a, d, w, h);
    x.fillStyle = '#f58a12';
    x.fillRect(a + 4, d + 4, w - 8, h - 8);
    x.fillStyle = '#17181a';
    x.fillRect(a, d + h / 2 - 2, w, 4);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    fit('33', h * 0.42, w * 0.8, a + w / 2, d + h * 0.27);
    fit('1203', h * 0.42, w * 0.8, a + w / 2, d + h * 0.77);
  }
  for (const [r, m] of [['longo20', '19,80'], ['longo25', '25,00'], ['longo30', '30,00']] as const) {
    const [a, d, w, h] = rc(r);
    x.save();
    x.beginPath();
    x.rect(a, d, w, h);
    x.clip();
    // moldura listrada, miolo amarelo refletivo
    x.fillStyle = '#c5281d';
    x.fillRect(a, d, w, h);
    x.fillStyle = '#f1f0ea';
    for (let i = -2; i < 24; i += 2) {
      const q = a + (i * w) / 22;
      const e = w / 22;
      x.beginPath();
      x.moveTo(q, d);
      x.lineTo(q + e, d);
      x.lineTo(q + e + h * 0.5, d + h);
      x.lineTo(q + h * 0.5, d + h);
      x.fill();
    }
    x.fillStyle = '#f7c21a';
    x.fillRect(a + 11, d + 11, w - 22, h - 22);
    x.fillStyle = '#17181a';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    fit('VEÍCULO LONGO', h * 0.44, w * 0.9, a + w / 2, d + h * 0.34);
    fit(`COMPRIMENTO ${m} m`, h * 0.3, w * 0.88, a + w / 2, d + h * 0.72);
    x.restore();
  }
  // faixa refletiva vermelha e branca
  {
    const [a, b, w, h] = rc('reflect');
    for (let i = 0; i < 8; i++) {
      x.fillStyle = i % 2 ? '#e9e9e4' : '#c5281d';
      x.fillRect(a + (i * w) / 8, b + h * 0.12, w / 8, h * 0.76);
    }
    x.strokeStyle = 'rgba(0,0,0,.12)';
    x.lineWidth = 1;
    for (let i = 0; i < 64; i++) {
      x.beginPath();
      x.moveTo(a + (i * w) / 64, b + h * 0.12);
      x.lineTo(a + ((i + 2) * w) / 64, b + h * 0.88);
      x.stroke();
    }
  }
  x.textAlign = 'center';
  for (let i = 0; i < PLATES; i++) {
    const [a, b, w, h] = plateCell(i).map((v) => v * W);
    x.fillStyle = '#eceee9';
    x.beginPath();
    x.roundRect(a + 2, b + 3, w - 4, h - 6, 8);
    x.fill();
    x.fillStyle = '#2456a6';
    x.beginPath();
    x.roundRect(a + 2, b + 3, w - 4, h * 0.22, [8, 8, 0, 0]);
    x.fill();
    x.fillStyle = '#17181a';
    fit(plateText(i), h * 0.56, w - 18, a + w / 2, b + h * 0.61);
  }
  for (const [r, s] of [['num1', '01'], ['num2', '02']] as const) {
    const [a, b, w, h] = rc(r);
    x.fillStyle = '#ffffff';
    x.strokeStyle = '#1b1c1e';
    x.lineWidth = 8;
    x.beginPath();
    x.roundRect(a + 8, b + 14, w - 16, h - 28, 18);
    x.fill();
    x.stroke();
    x.fillStyle = '#1b1c1e';
    fit(s, h * 0.6, w - 40, a + w / 2, b + h * 0.53);
  }
  {
    const [a, b, w, h] = rc('warn');
    x.fillStyle = '#f7bd1e';
    x.strokeStyle = '#1b1a18';
    x.lineWidth = 9;
    x.lineJoin = 'round';
    x.beginPath();
    x.moveTo(a + w / 2, b + 14);
    x.lineTo(a + w - 12, b + h - 16);
    x.lineTo(a + 12, b + h - 16);
    x.closePath();
    x.fill();
    x.stroke();
    x.fillStyle = '#1b1a18';
    x.fillRect(a + w / 2 - 6, b + h * 0.36, 12, h * 0.28);
    x.fillRect(a + w / 2 - 6, b + h * 0.7, 12, 11);
  }
  {
    const [a, b, w, h] = rc('tail');
    x.fillStyle = '#ffffff';
    fit('PP-BLP', h * 0.72, w - 12, a + w / 2, b + h * 0.54);
  }
  {
    const [a, b, w, h] = rc('gold');
    const g = x.createLinearGradient(a, b, a, b + h);
    g.addColorStop(0, '#fff0a2');
    g.addColorStop(0.5, '#f8c22c');
    g.addColorStop(1, '#c08309');
    x.fillStyle = g;
    x.beginPath();
    x.roundRect(a + 8, b + 8, w - 16, h - 16, 30);
    x.fill();
    x.strokeStyle = '#7d5200';
    x.lineWidth = 7;
    x.beginPath();
    x.roundRect(a + 20, b + 20, w - 40, h - 40, 22);
    x.stroke();
    x.fillStyle = '#5a3a00';
    fit('OURO', h * 0.5, w - 90, a + w / 2, b + h * 0.53);
  }
  // letreiro da garagem
  {
    const [a, b, w, h] = rc('sign');
    x.fillStyle = '#23282d';
    x.beginPath();
    x.roundRect(a + 4, b + 4, w - 8, h - 8, 26);
    x.fill();
    x.strokeStyle = '#f5b81c';
    x.lineWidth = 9;
    x.beginPath();
    x.roundRect(a + 15, b + 15, w - 30, h - 30, 18);
    x.stroke();
    x.textAlign = 'left';
    x.save();
    // engrenagem num desenho à parte (o recorte não pode furar o fundo)
    const t = document.createElement('canvas');
    t.width = t.height = 200;
    const keep = x.getTransform();
    x.setTransform(keep);
    const [ga, gb, gw, gh] = rc('gearW');
    t.getContext('2d')!.drawImage(c, ga, gb, gw, gh, 0, 0, 200, 200);
    x.drawImage(t, a + 34, b + h * 0.16, h * 0.68, h * 0.68);
    x.restore();
    x.fillStyle = '#ffffff';
    fit(MARCA.nome.toUpperCase(), h * 0.44, w - h * 1.15, a + h * 1.0, b + h * 0.36);
    x.fillStyle = '#f5b81c';
    fit('MÁQUINAS', h * 0.32, w - h * 1.15, a + h * 1.0, b + h * 0.7);
    x.textAlign = 'center';
  }
  {
    const [a, b, w, h] = rc('tips');
    x.fillStyle = '#f0f0ea';
    x.beginPath();
    x.roundRect(a + 8, b + 8, w - 16, h - 16, 10);
    x.fill();
    x.fillStyle = '#c5281d';
    x.fillRect(a + 8, b + 20, w - 16, 26);
    x.fillStyle = '#4a4d50';
    for (let i = 0; i < 7; i++) x.fillRect(a + 20, b + 62 + i * 17, (w - 40) * (i % 3 === 2 ? 0.6 : 1), 7);
  }
  {
    const [a, b, w, h] = rc('cross');
    x.fillStyle = '#ffffff';
    fit('NÃO PISE', h * 0.6, w - 12, a + w / 2, b + h * 0.55);
  }
  const dial = (cx: number, cy: number, r: number, k: number, red = true) => {
    x.fillStyle = '#0c0f12';
    x.beginPath();
    x.arc(cx, cy, r, 0, 7);
    x.fill();
    x.strokeStyle = '#8d969e';
    x.lineWidth = r * 0.1;
    x.stroke();
    for (let i = 0; i <= 10; i++) {
      const g = 2.35 + (i / 10) * 4.7;
      x.strokeStyle = red && i > 7 ? '#ff4a35' : '#f0f2ee';
      x.lineWidth = r * 0.06;
      x.beginPath();
      x.moveTo(cx + Math.cos(g) * r * 0.66, cy + Math.sin(g) * r * 0.66);
      x.lineTo(cx + Math.cos(g) * r * 0.84, cy + Math.sin(g) * r * 0.84);
      x.stroke();
    }
    const g = 2.35 + k * 4.7;
    x.strokeStyle = '#ff7a2a';
    x.lineWidth = r * 0.09;
    x.beginPath();
    x.moveTo(cx, cy);
    x.lineTo(cx + Math.cos(g) * r * 0.7, cy + Math.sin(g) * r * 0.7);
    x.stroke();
  };
  {
    const [a, b, w, h] = rc('dash');
    x.fillStyle = '#191c20';
    x.beginPath();
    x.roundRect(a + 2, b + 2, w - 4, h - 4, 20);
    x.fill();
    dial(a + w * 0.2, b + h * 0.42, h * 0.3, 0.45);
    dial(a + w * 0.52, b + h * 0.42, h * 0.3, 0.3);
    for (let i = 0; i < 3; i++) dial(a + w * 0.77, b + h * (0.2 + i * 0.27), h * 0.11, 0.4 + i * 0.15, i === 2);
    for (let i = 0; i < 3; i++) dial(a + w * 0.91, b + h * (0.2 + i * 0.27), h * 0.11, 0.6 - i * 0.12);
    ['#3fe07a', '#ffb52a', '#ff4a35', '#46a5ff', '#3fe07a'].forEach((q, i) => {
      x.fillStyle = q;
      x.beginPath();
      x.arc(a + w * (0.12 + i * 0.11), b + h * 0.87, h * 0.04, 0, 7);
      x.fill();
    });
  }
  {
    const [a, b, w, h] = rc('screen');
    x.fillStyle = '#0a1a14';
    x.fillRect(a, b, w, h);
    x.fillStyle = '#7a4a26';
    x.beginPath();
    x.moveTo(a, b + h * 0.55);
    x.lineTo(a + w * 0.35, b + h * 0.55);
    x.lineTo(a + w * 0.48, b + h * 0.82);
    x.lineTo(a + w * 0.75, b + h * 0.82);
    x.lineTo(a + w * 0.86, b + h * 0.55);
    x.lineTo(a + w, b + h * 0.55);
    x.lineTo(a + w, b + h);
    x.lineTo(a, b + h);
    x.fill();
    x.strokeStyle = '#43e37d';
    x.lineWidth = 5;
    x.beginPath();
    x.moveTo(a + w * 0.35, b + h * 0.55);
    x.lineTo(a + w * 0.48, b + h * 0.86);
    x.lineTo(a + w * 0.75, b + h * 0.86);
    x.lineTo(a + w * 0.86, b + h * 0.55);
    x.stroke();
    x.strokeStyle = '#ffc531';
    x.lineWidth = 8;
    x.beginPath();
    x.moveTo(a + w * 0.12, b + h * 0.48);
    x.lineTo(a + w * 0.38, b + h * 0.18);
    x.lineTo(a + w * 0.62, b + h * 0.4);
    x.lineTo(a + w * 0.57, b + h * 0.7);
    x.stroke();
  }
  {
    // gota d'água (pipa, tambor)
    const [a, b, w, h] = rc('drop');
    const g = x.createLinearGradient(a, b, a, b + h);
    g.addColorStop(0, '#6cc7f5');
    g.addColorStop(1, '#1c62b4');
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(a + w / 2, b + 4);
    x.bezierCurveTo(a + w * 0.62, b + h * 0.32, a + w * 0.9, b + h * 0.48, a + w * 0.86, b + h * 0.7);
    x.arc(a + w / 2, b + h * 0.64, w * 0.36, 0.15, Math.PI - 0.15);
    x.bezierCurveTo(a + w * 0.1, b + h * 0.48, a + w * 0.38, b + h * 0.32, a + w / 2, b + 4);
    x.fill();
    x.strokeStyle = 'rgba(255,255,255,.85)';
    x.lineWidth = 6;
    x.lineCap = 'round';
    x.beginPath();
    x.arc(a + w / 2, b + h * 0.64, w * 0.22, 2.0, 3.0);
    x.stroke();
  }
  {
    // telinha com mapa da estrada
    const [a, b, w, h] = rc('map');
    x.fillStyle = '#17212b';
    x.fillRect(a, b, w, h);
    x.fillStyle = '#23402c';
    x.fillRect(a, b, w * 0.36, h);
    x.strokeStyle = '#39505f';
    x.lineWidth = 5;
    x.beginPath();
    x.moveTo(a, b + h * 0.3);
    x.lineTo(a + w, b + h * 0.18);
    x.moveTo(a + w * 0.7, b);
    x.lineTo(a + w * 0.82, b + h);
    x.stroke();
    x.strokeStyle = '#37b0ff';
    x.lineWidth = 9;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(a + w * 0.44, b + h * 0.95);
    x.bezierCurveTo(a + w * 0.44, b + h * 0.6, a + w * 0.62, b + h * 0.56, a + w * 0.58, b + h * 0.06);
    x.stroke();
    x.fillStyle = '#ffffff';
    x.beginPath();
    x.moveTo(a + w * 0.45, b + h * 0.62);
    x.lineTo(a + w * 0.38, b + h * 0.84);
    x.lineTo(a + w * 0.45, b + h * 0.79);
    x.lineTo(a + w * 0.52, b + h * 0.84);
    x.fill();
  }
  {
    const [a, b, w, h] = rc('gauge');
    dial(a + w / 2, b + h / 2, h * 0.44, 0.55);
  }
  {
    const [a, b, w, h] = rc('load');
    x.fillStyle = '#f5b81c';
    x.beginPath();
    x.roundRect(a + 4, b + 6, w - 8, h - 12, 12);
    x.fill();
    x.fillStyle = '#17181a';
    fit('CARGA MÁX 8 m³', h * 0.44, w - 36, a + w / 2, b + h * 0.54);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  mat = new THREE.MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.04, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: false });
  return mat;
}
