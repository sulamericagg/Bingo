/* ============================================================
 *  BLOOP PINK — rótulos, embalagens e "peles" dos alimentos, tudo num atlas por catálogo.
 *  Cada produto tem uma célula quadrada; o desenho é feito na proporção real do rótulo (forma.asp)
 *  e a célula só é pintada quando o produto aparece pela primeira vez.
 *  Marcas e desenhos são todos inventados.
 * ============================================================ */
import * as THREE from 'three';
import { gameFont } from '../../i18n/font';
import type { Product } from './catalog';
import { FORMS, type Shape } from './forms';
import { drawFood } from './vitrines';

type X = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const hash = (s: string, k = 0): number => {
  let x = 2166136261 ^ k;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619);
  return (x >>> 0) / 4294967296;
};
const rgb = (h: string): [number, number, number] => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const lum = (h: string): number => {
  const [r, g, b] = rgb(h);
  return (r * 0.3 + g * 0.59 + b * 0.11) / 255;
};
/** clareia (k > 0) ou escurece (k < 0) */
export const tint = (h: string, k: number): string => {
  const c = rgb(h).map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
};
const ink = (bg: string): string => (lum(bg) > 0.62 ? '#4a1a34' : '#ffffff');

/* ------------------------------ desenhos ------------------------------ */
export type Emb = 'flower' | 'heart' | 'star' | 'drop' | 'leaf' | 'sun' | 'moon' | 'cherry' | 'strawb' | 'cloud' | 'wave' | 'gem' | 'lips' | 'cow' | 'wheat' | 'fish' | 'bubble' | 'orange' | 'grape' | 'corn' | 'tomato' | 'peas' | 'cookie' | 'coffee' | 'popcorn' | 'pizza' | 'ice' | 'carrot' | 'coconut' | 'bolt' | 'hen' | 'honey' | 'banana' | 'bean' | 'rice' | 'apple' | 'snow' | 'cocoa' | 'tree' | 'candy';
const RX: [RegExp, Emb][] = [
  [/morango|framboesa/, 'strawb'], [/cereja/, 'cherry'], [/laranj|pessego|manga/, 'orange'], [/uva/, 'grape'], [/coco\b|coco-|praia/, 'coconut'],
  [/milho/, 'corn'], [/tomate|nona/, 'tomato'], [/ervilha/, 'peas'], [/biscoito|recheado/, 'cookie'], [/cafe/, 'coffee'], [/pipoca/, 'popcorn'],
  [/pizza/, 'pizza'], [/sorvete/, 'ice'], [/chocolate|cacau|flocos/, 'cocoa'], [/leite|vaquinha|fazendinha|requeijao|manteiga|iogurte/, 'cow'], [/ovos|galinha/, 'hen'],
  [/arroz/, 'rice'], [/feijao/, 'bean'], [/farinha|trigo|pao|graos|macarrao|lasanha|cereal/, 'wheat'], [/acucar|caramelo|pirulito|doce|chiclete/, 'candy'], [/sardinha|mar\b|peixe|omega/, 'fish'],
  [/banana/, 'banana'], [/mel\b|melzinho/, 'honey'], [/limao|limonada|verde|horta|pepino|aloe|menta/, 'leaf'], [/guarana|cola|trovao/, 'bolt'], [/agua|gota|serum|hialuronico|oleo|lagoa/, 'drop'],
  [/lua|lunar|noite|noturno/, 'moon'], [/sol\b|verao|solar|vitamina/, 'sun'], [/estrel|holo|glitter|festa/, 'star'], [/cristal|diamante|ouro|esmeralda|perola|luxo/, 'gem'], [/nuvem|algodao|talquinho|ceu/, 'cloud'],
  [/brisa|vento|verao/, 'wave'], [/cedro|musgo|bosque|mata/, 'tree'], [/sabao|bolha|espum|detergente|desinfet|limpa|higien|bolinha/, 'bubble'], [/gelad|congel/, 'snow'],
  [/beijinho|labial|batom|gloss/, 'lips'], [/amor|namorad|segredo|coracao|paixao/, 'heart'], [/rosa|flor|jasmim|peonia|orquidea|jardim|primavera|lavanda|lilas/, 'flower'],
];
export const emblemOf = (p: Product): Emb => RX.find(([r]) => r.test(p.id))?.[1] ?? (p.kind === 'grocery' ? 'leaf' : (['flower', 'heart', 'star', 'drop'] as Emb[])[Math.floor(hash(p.id, 9) * 4)]);

function star(x: X, cx: number, cy: number, r: number, n = 5, k = 0.45): void {
  x.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * TAU - Math.PI / 2;
    const q = i % 2 ? r * k : r;
    x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q);
  }
  x.closePath();
  x.fill();
}
function heart(x: X, cx: number, cy: number, r: number): void {
  x.beginPath();
  x.moveTo(cx, cy + r * 0.9);
  x.bezierCurveTo(cx - r * 1.6, cy - r * 0.2, cx - r * 0.8, cy - r * 1.2, cx, cy - r * 0.35);
  x.bezierCurveTo(cx + r * 0.8, cy - r * 1.2, cx + r * 1.6, cy - r * 0.2, cx, cy + r * 0.9);
  x.fill();
}
const circ = (x: X, cx: number, cy: number, r: number, c?: string): void => {
  if (c) x.fillStyle = c;
  x.beginPath();
  x.arc(cx, cy, Math.max(0.1, r), 0, TAU);
  x.fill();
};
/** desenho principal do rótulo (r ≈ meia altura) */
export function emblem(x: X, e: Emb, cx: number, cy: number, r: number, c: string): void {
  x.save();
  x.lineCap = 'round';
  x.lineJoin = 'round';
  switch (e) {
    case 'orange': drawFood(x, 'orange', cx, cy + r * 0.12, r * 0.82); break;
    case 'tomato': drawFood(x, 'tomato', cx, cy + r * 0.1, r * 0.85); break;
    case 'apple': drawFood(x, 'apple', cx, cy + r * 0.1, r * 0.85); break;
    case 'carrot': drawFood(x, 'carrot', cx, cy, r * 0.8); break;
    case 'corn': drawFood(x, 'corn', cx, cy, r * 0.9); break;
    case 'banana': drawFood(x, 'banana', cx, cy + r * 0.1, r * 0.8); break;
    case 'cherry':
      x.strokeStyle = '#4a8a2a';
      x.lineWidth = r * 0.1;
      x.beginPath();
      x.moveTo(cx - r * 0.4, cy + r * 0.3);
      x.quadraticCurveTo(cx - r * 0.1, cy - r * 0.6, cx + r * 0.2, cy - r * 0.9);
      x.quadraticCurveTo(cx + r * 0.3, cy - r * 0.3, cx + r * 0.45, cy + r * 0.35);
      x.stroke();
      for (const s of [-0.42, 0.46]) {
        circ(x, cx + s * r, cy + r * 0.45, r * 0.42, '#d8123a');
        circ(x, cx + s * r - r * 0.13, cy + r * 0.32, r * 0.1, '#ffffffcc');
      }
      break;
    case 'strawb':
      x.fillStyle = '#e8243a';
      x.beginPath();
      x.moveTo(cx, cy + r);
      x.bezierCurveTo(cx - r * 1.3, cy + r * 0.1, cx - r * 0.9, cy - r * 0.7, cx, cy - r * 0.45);
      x.bezierCurveTo(cx + r * 0.9, cy - r * 0.7, cx + r * 1.3, cy + r * 0.1, cx, cy + r);
      x.fill();
      for (let i = 0; i < 9; i++) circ(x, cx + ((i % 3) - 1) * r * 0.36, cy - r * 0.18 + Math.floor(i / 3) * r * 0.32, r * 0.05, '#ffe27a');
      x.fillStyle = '#4fae3a';
      star(x, cx, cy - r * 0.52, r * 0.5, 5, 0.4);
      break;
    case 'grape':
      for (const [a, b] of [[-0.5, -0.2], [0, -0.25], [0.5, -0.2], [-0.25, 0.18], [0.25, 0.18], [0, 0.56]]) {
        circ(x, cx + a * r, cy + b * r, r * 0.3, '#7a2a9a');
        circ(x, cx + a * r - r * 0.09, cy + b * r - r * 0.09, r * 0.08, '#ffffffaa');
      }
      x.fillStyle = '#4fae3a';
      x.beginPath();
      x.ellipse(cx + r * 0.2, cy - r * 0.62, r * 0.42, r * 0.2, -0.4, 0, TAU);
      x.fill();
      break;
    case 'coconut':
      circ(x, cx, cy, r * 0.9, '#7a4a2a');
      circ(x, cx, cy, r * 0.7, '#ffffff');
      circ(x, cx, cy, r * 0.44, '#dff6ff');
      break;
    case 'peas':
      x.fillStyle = '#4fae3a';
      x.beginPath();
      x.ellipse(cx, cy, r * 1.1, r * 0.5, -0.35, 0, TAU);
      x.fill();
      for (let i = -1.5; i < 2; i++) circ(x, cx + i * r * 0.44, cy - i * r * 0.16, r * 0.23, '#a8e07a');
      break;
    case 'cookie':
      circ(x, cx, cy, r * 0.92, '#5a2f1a');
      circ(x, cx, cy, r * 0.74, '#7a4426');
      for (let i = 0; i < 8; i++) circ(x, cx + Math.cos(i * 0.785) * r * 0.55, cy + Math.sin(i * 0.785) * r * 0.55, r * 0.08, '#3a1a0c');
      x.fillStyle = '#ffe9c0';
      star(x, cx, cy, r * 0.36);
      break;
    case 'coffee':
      x.fillStyle = '#fff';
      x.beginPath();
      x.roundRect(cx - r * 0.7, cy - r * 0.1, r * 1.2, r * 0.85, [r * 0.1, r * 0.1, r * 0.45, r * 0.45]);
      x.fill();
      x.strokeStyle = '#fff';
      x.lineWidth = r * 0.16;
      x.beginPath();
      x.arc(cx + r * 0.55, cy + r * 0.25, r * 0.26, -1.3, 1.3);
      x.stroke();
      x.lineWidth = r * 0.12;
      for (const s of [-0.4, -0.05, 0.3]) {
        x.beginPath();
        x.moveTo(cx + s * r, cy - r * 0.3);
        x.quadraticCurveTo(cx + (s + 0.2) * r, cy - r * 0.55, cx + s * r, cy - r * 0.85);
        x.stroke();
      }
      break;
    case 'popcorn':
      x.fillStyle = '#fff';
      x.beginPath();
      x.moveTo(cx - r * 0.6, cy);
      x.lineTo(cx + r * 0.6, cy);
      x.lineTo(cx + r * 0.42, cy + r);
      x.lineTo(cx - r * 0.42, cy + r);
      x.fill();
      x.fillStyle = '#e8243a';
      for (const s of [-0.38, 0, 0.38]) x.fillRect(cx + s * r - r * 0.08, cy, r * 0.16, r);
      for (const [a, b] of [[-0.45, -0.1], [0, -0.15], [0.45, -0.1], [-0.25, -0.45], [0.25, -0.45], [0, -0.7]]) circ(x, cx + a * r, cy + b * r, r * 0.27, '#fff6d8');
      break;
    case 'pizza':
      circ(x, cx, cy, r, '#d8923a');
      circ(x, cx, cy, r * 0.86, '#ffd34a');
      for (let i = 0; i < 6; i++) circ(x, cx + Math.cos(i * 1.05 + 0.3) * r * 0.5, cy + Math.sin(i * 1.05 + 0.3) * r * 0.5, r * 0.18, '#d8281e');
      for (let i = 0; i < 5; i++) circ(x, cx + Math.cos(i * 1.26) * r * 0.24, cy + Math.sin(i * 1.26) * r * 0.24, r * 0.07, '#3a8a2a');
      break;
    case 'ice':
      x.fillStyle = '#e0a04e';
      x.beginPath();
      x.moveTo(cx - r * 0.5, cy + r * 0.1);
      x.lineTo(cx + r * 0.5, cy + r * 0.1);
      x.lineTo(cx, cy + r * 1.05);
      x.fill();
      circ(x, cx - r * 0.34, cy - r * 0.1, r * 0.42, '#ff9ac4');
      circ(x, cx + r * 0.34, cy - r * 0.1, r * 0.42, '#6a3a22');
      circ(x, cx, cy - r * 0.52, r * 0.44, '#fff6e0');
      break;
    case 'cocoa':
      x.fillStyle = '#5a2a16';
      x.save();
      x.translate(cx, cy);
      x.rotate(-0.25);
      for (let i = 0; i < 6; i++) {
        x.fillStyle = i % 2 ? '#6e3620' : '#5a2a16';
        x.beginPath();
        x.roundRect(-r * 0.86 + (i % 3) * r * 0.58, -r * 0.56 + Math.floor(i / 3) * r * 0.58, r * 0.54, r * 0.54, r * 0.08);
        x.fill();
      }
      x.restore();
      break;
    case 'cow':
      x.fillStyle = '#fff';
      x.beginPath();
      x.ellipse(cx, cy, r * 0.74, r * 0.9, 0, 0, TAU);
      x.fill();
      x.fillStyle = '#3a2a2e';
      x.beginPath();
      x.ellipse(cx - r * 0.42, cy - r * 0.42, r * 0.36, r * 0.42, 0.4, 0, TAU);
      x.fill();
      for (const s of [-1, 1]) {
        x.beginPath();
        x.ellipse(cx + s * r * 0.86, cy - r * 0.38, r * 0.3, r * 0.17, s * 0.4, 0, TAU);
        x.fill();
      }
      x.fillStyle = '#ffb3c8';
      x.beginPath();
      x.ellipse(cx, cy + r * 0.5, r * 0.62, r * 0.4, 0, 0, TAU);
      x.fill();
      for (const s of [-1, 1]) {
        circ(x, cx + s * r * 0.24, cy + r * 0.46, r * 0.08, '#8a3a52');
        circ(x, cx + s * r * 0.3, cy - r * 0.14, r * 0.13, '#fff');
        circ(x, cx + s * r * 0.3, cy - r * 0.12, r * 0.09, '#1a1014');
      }
      break;
    case 'hen':
      circ(x, cx, cy + r * 0.1, r * 0.72, '#fff');
      x.fillStyle = '#e8243a';
      for (const s of [-0.24, 0, 0.24]) circ(x, cx + s * r, cy - r * 0.66, r * 0.18);
      x.fillStyle = '#ffa82a';
      x.beginPath();
      x.moveTo(cx - r * 0.2, cy + r * 0.08);
      x.lineTo(cx + r * 0.2, cy + r * 0.08);
      x.lineTo(cx, cy + r * 0.42);
      x.fill();
      for (const s of [-1, 1]) circ(x, cx + s * r * 0.3, cy - r * 0.12, r * 0.1, '#1a1014');
      break;
    case 'wheat':
      x.strokeStyle = '#d8962a';
      x.lineWidth = r * 0.1;
      for (const s of [-1, 0, 1]) {
        x.beginPath();
        x.moveTo(cx + s * r * 0.2, cy + r);
        x.quadraticCurveTo(cx + s * r * 0.24, cy, cx + s * r * 0.55, cy - r * 0.7);
        x.stroke();
        x.fillStyle = '#f0b43a';
        for (let i = 0; i < 4; i++)
          for (const q of [-1, 1]) {
            x.beginPath();
            x.ellipse(cx + s * r * (0.3 + i * 0.08) + q * r * 0.12, cy - r * (0.05 + i * 0.22), r * 0.08, r * 0.17, q * 0.5, 0, TAU);
            x.fill();
          }
      }
      break;
    case 'rice':
    case 'bean':
      x.fillStyle = '#fff';
      x.beginPath();
      x.arc(cx, cy + r * 0.05, r * 0.86, 0, Math.PI);
      x.fill();
      for (let i = 0; i < 26; i++) {
        x.fillStyle = e === 'rice' ? (i % 2 ? '#fffdf4' : '#f0e6cc') : i % 2 ? '#7a3322' : '#93452e';
        x.beginPath();
        x.ellipse(cx - r * 0.72 + (i % 9) * r * 0.18, cy + r * (0.02 - Math.floor(i / 9) * 0.15 - Math.sin(((i % 9) / 8) * Math.PI) * 0.22), r * (e === 'rice' ? 0.12 : 0.13), r * (e === 'rice' ? 0.055 : 0.09), i, 0, TAU);
        x.fill();
      }
      break;
    case 'candy':
      circ(x, cx, cy, r * 0.55, '#ff5fa2');
      x.strokeStyle = '#fff';
      x.lineWidth = r * 0.12;
      for (const a of [0, 2.1, 4.2]) {
        x.beginPath();
        x.arc(cx + Math.cos(a) * r * 0.2, cy + Math.sin(a) * r * 0.2, r * 0.3, a, a + 1.9);
        x.stroke();
      }
      x.fillStyle = '#ff8cc0';
      for (const s of [-1, 1]) {
        x.beginPath();
        x.moveTo(cx + s * r * 0.5, cy);
        x.lineTo(cx + s * r * 1.02, cy - r * 0.36);
        x.lineTo(cx + s * r * 1.02, cy + r * 0.36);
        x.fill();
      }
      break;
    case 'fish':
      x.fillStyle = c;
      x.beginPath();
      x.ellipse(cx - r * 0.12, cy, r * 0.8, r * 0.44, 0, 0, TAU);
      x.fill();
      x.beginPath();
      x.moveTo(cx + r * 0.5, cy);
      x.lineTo(cx + r * 1.05, cy - r * 0.42);
      x.lineTo(cx + r * 1.05, cy + r * 0.42);
      x.fill();
      circ(x, cx - r * 0.55, cy - r * 0.08, r * 0.11, '#fff');
      circ(x, cx - r * 0.57, cy - r * 0.08, r * 0.06, '#111');
      break;
    case 'honey':
      x.fillStyle = '#ffb52a';
      for (const [a, b] of [[-0.45, -0.25], [0.45, -0.25], [0, 0.5]]) {
        x.beginPath();
        for (let i = 0; i < 6; i++) x.lineTo(cx + a * r + Math.cos((i / 6) * TAU + 0.52) * r * 0.46, cy + b * r + Math.sin((i / 6) * TAU + 0.52) * r * 0.46);
        x.fill();
      }
      break;
    case 'leaf':
      x.fillStyle = '#4fae3a';
      for (const s of [-1, 1]) {
        x.beginPath();
        x.moveTo(cx, cy + r * 0.8);
        x.bezierCurveTo(cx + s * r * 1.3, cy + r * 0.4, cx + s * r * 1.0, cy - r * 0.8, cx + s * r * 0.5, cy - r * 0.8);
        x.bezierCurveTo(cx + s * r * 0.1, cy - r * 0.5, cx, cy, cx, cy + r * 0.8);
        x.fill();
        x.fillStyle = '#7ad05a';
      }
      break;
    case 'tree':
      x.fillStyle = '#6a4224';
      x.fillRect(cx - r * 0.12, cy + r * 0.4, r * 0.24, r * 0.55);
      for (const [y, w] of [[0.5, 0.8], [0.05, 0.62], [-0.38, 0.42]]) {
        x.fillStyle = y > 0.3 ? '#2f7a44' : y > -0.1 ? '#3a8f52' : '#49a562';
        x.beginPath();
        x.moveTo(cx - w * r, cy + y * r);
        x.lineTo(cx + w * r, cy + y * r);
        x.lineTo(cx, cy + (y - 0.62) * r);
        x.fill();
      }
      break;
    case 'bolt':
      x.fillStyle = '#ffd34a';
      x.beginPath();
      for (const [a, b] of [[0.2, -1], [-0.6, 0.15], [-0.05, 0.15], [-0.2, 1], [0.6, -0.2], [0.05, -0.2]]) x.lineTo(cx + a * r, cy + b * r);
      x.closePath();
      x.fill();
      x.lineWidth = r * 0.1;
      x.strokeStyle = '#fff';
      x.stroke();
      break;
    case 'bubble':
      for (const [a, b, k] of [[-0.3, 0.15, 0.6], [0.5, -0.3, 0.4], [0.4, 0.55, 0.28], [-0.35, -0.65, 0.25]]) {
        const g = x.createRadialGradient(cx + a * r - k * r * 0.3, cy + b * r - k * r * 0.3, 0, cx + a * r, cy + b * r, k * r);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.7, '#bfeaffcc');
        g.addColorStop(1, '#6ac8ff');
        x.fillStyle = g;
        circ(x, cx + a * r, cy + b * r, k * r);
      }
      break;
    case 'snow':
      x.strokeStyle = '#ffffff';
      x.lineWidth = r * 0.13;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        x.beginPath();
        x.moveTo(cx, cy);
        x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        for (const q of [-0.5, 0.5]) {
          x.moveTo(cx + Math.cos(a) * r * 0.6, cy + Math.sin(a) * r * 0.6);
          x.lineTo(cx + Math.cos(a) * r * 0.6 + Math.cos(a + q) * r * 0.3, cy + Math.sin(a) * r * 0.6 + Math.sin(a + q) * r * 0.3);
        }
        x.stroke();
      }
      break;
    case 'drop':
      x.fillStyle = c;
      x.beginPath();
      x.moveTo(cx, cy - r);
      x.bezierCurveTo(cx + r * 0.2, cy - r * 0.4, cx + r * 0.7, cy, cx + r * 0.7, cy + r * 0.35);
      x.arc(cx, cy + r * 0.32, r * 0.7, 0, Math.PI);
      x.bezierCurveTo(cx - r * 0.7, cy, cx - r * 0.2, cy - r * 0.4, cx, cy - r);
      x.fill();
      circ(x, cx - r * 0.25, cy + r * 0.32, r * 0.16, '#ffffffbb');
      break;
    case 'sun':
      x.fillStyle = '#ffb82a';
      star(x, cx, cy, r, 11, 0.66);
      circ(x, cx, cy, r * 0.56, '#ffdf5a');
      break;
    case 'moon':
      x.fillStyle = '#ffe27a';
      x.beginPath();
      x.arc(cx, cy, r * 0.85, 0.6, TAU - 0.9);
      x.arc(cx + r * 0.42, cy - r * 0.1, r * 0.62, TAU - 1.25, 0.95, true);
      x.fill();
      star(x, cx + r * 0.56, cy - r * 0.2, r * 0.28);
      break;
    case 'star':
      x.fillStyle = '#ffd34a';
      star(x, cx, cy, r);
      break;
    case 'gem':
      x.fillStyle = '#ffffff';
      x.beginPath();
      for (const [a, b] of [[-0.55, -0.7], [0.55, -0.7], [1, -0.15], [0, 0.95], [-1, -0.15]]) x.lineTo(cx + a * r, cy + b * r);
      x.closePath();
      x.fill();
      x.strokeStyle = c;
      x.lineWidth = r * 0.08;
      x.stroke();
      x.beginPath();
      x.moveTo(cx - r, cy - r * 0.15);
      x.lineTo(cx + r, cy - r * 0.15);
      x.moveTo(cx - r * 0.35, cy - r * 0.15);
      x.lineTo(cx, cy + r * 0.95);
      x.lineTo(cx + r * 0.35, cy - r * 0.15);
      x.lineTo(cx, cy - r * 0.7);
      x.lineTo(cx - r * 0.35, cy - r * 0.15);
      x.stroke();
      break;
    case 'cloud':
      for (const [a, b, k] of [[-0.45, 0.15, 0.42], [0.45, 0.15, 0.4], [0, -0.12, 0.55], [0, 0.25, 0.4]]) circ(x, cx + a * r, cy + b * r, k * r, '#ffffff');
      circ(x, cx - r * 0.18, cy + r * 0.02, r * 0.07, '#7a4a6a');
      circ(x, cx + r * 0.18, cy + r * 0.02, r * 0.07, '#7a4a6a');
      break;
    case 'wave':
      x.strokeStyle = c;
      x.lineWidth = r * 0.17;
      for (const q of [-0.45, 0, 0.45]) {
        x.beginPath();
        for (let i = 0; i <= 16; i++) x.lineTo(cx - r + (i / 16) * r * 2, cy + q * r + Math.sin((i / 16) * TAU * 1.5 + q) * r * 0.16);
        x.stroke();
      }
      break;
    case 'lips':
      x.fillStyle = '#e8336f';
      x.beginPath();
      x.moveTo(cx - r, cy);
      x.bezierCurveTo(cx - r * 0.5, cy - r * 0.8, cx - r * 0.2, cy - r * 0.6, cx, cy - r * 0.35);
      x.bezierCurveTo(cx + r * 0.2, cy - r * 0.6, cx + r * 0.5, cy - r * 0.8, cx + r, cy);
      x.bezierCurveTo(cx + r * 0.4, cy + r * 0.9, cx - r * 0.4, cy + r * 0.9, cx - r, cy);
      x.fill();
      break;
    case 'heart':
      x.fillStyle = '#ff3f82';
      heart(x, cx, cy, r * 0.82);
      break;
    default: {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU - Math.PI / 2;
        x.fillStyle = c;
        x.beginPath();
        x.ellipse(cx + Math.cos(a) * r * 0.5, cy + Math.sin(a) * r * 0.5, r * 0.46, r * 0.34, a, 0, TAU);
        x.fill();
      }
      circ(x, cx, cy, r * 0.28, '#ffd34a');
    }
  }
  x.restore();
}

/** nome do produto em até 3 linhas, no maior tamanho que couber */
function nameText(x: X, name: string, cx: number, cy: number, w: number, h: number, col: string, stroke?: string, weight = 700): void {
  const words = name.replace(/\s\d.*$/, '').split(' ');
  let best: { l: string[]; s: number } = { l: [name], s: 0 };
  for (let n = 1; n <= Math.min(3, words.length); n++) {
    // divide em n linhas parecidas
    const l: string[] = Array.from({ length: n }, () => '');
    const tot = words.join(' ').length;
    let k = 0;
    for (const wd of words) {
      if (l[k] && l[k].length + wd.length / 2 > tot / n && k < n - 1) k++;
      l[k] += (l[k] ? ' ' : '') + wd;
    }
    x.font = gameFont(weight, 100);
    const mw = Math.max(...l.map((q) => x.measureText(q).width));
    const s = Math.min((w / mw) * 100, h / (n * 1.02));
    if (s > best.s) best = { l, s };
  }
  x.font = gameFont(weight, best.s);
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.lineJoin = 'round';
  best.l.forEach((q, i) => {
    const y = cy + (i - (best.l.length - 1) / 2) * best.s * 1.0;
    if (stroke) {
      x.strokeStyle = stroke;
      x.lineWidth = best.s * 0.2;
      x.strokeText(q, cx, y);
    }
    x.fillStyle = col;
    x.fillText(q, cx, y);
  });
}
const brand = (p: Product): string => (p.kind === 'grocery' ? (p.cat === 'drinks' ? 'GOLÊ' : p.cat === 'dairy' ? 'VAL MIMOSA' : p.cat === 'clean' ? 'XÔ SUJO' : p.cat === 'bakery' ? 'FORNINHO' : p.cat === 'frozen' ? 'POLO FRIO' : 'DA VILA') : p.tier === 3 ? 'BLOOP LUXE' : 'BLOOP PINK');
function small(x: X, s: string, cx: number, cy: number, px: number, col: string, w: number): void {
  x.font = gameFont(600, px);
  const m = x.measureText(s).width;
  if (m > w) x.font = gameFont(600, (px * w) / m);
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillStyle = col;
  x.fillText(s, cx, cy);
}
/** ruído fino (fibras, poros) */
function speck(x: X, W: number, H: number, n: number, cols: string[], r0: number, r1: number, sx = 1, sy = 1, seed = 1): void {
  for (let i = 0; i < n; i++) {
    const a = Math.sin(i * 12.9898 + seed) * 43758.5453;
    const b = Math.sin(i * 78.233 + seed * 2) * 12543.123;
    const u = a - Math.floor(a);
    const v = b - Math.floor(b);
    x.fillStyle = cols[i % cols.length];
    x.beginPath();
    x.ellipse(u * W, v * H, (r0 + (r1 - r0) * ((i * 0.37) % 1)) * sx, (r0 + (r1 - r0) * ((i * 0.37) % 1)) * sy, 0, 0, TAU);
    x.fill();
  }
}

/** pinta o rótulo/pele do produto num retângulo W×H (transparente onde não há rótulo) */
export function drawLabel(x: X, W: number, H: number, p: Product, shape: Shape = p.shape): void {
  const art = FORMS[shape].art;
  const c = p.color;
  const e = emblemOf(p);
  const dk = lum(c) > 0.35 ? tint(c, -0.45) : tint(c, 0.55);
  x.clearRect(0, 0, W, H);
  switch (art) {
    case 'print': {
      // impressão direta no frasco: três famílias de desenho
      const v = Math.floor(hash(p.id, 3) * 3);
      const bg = p.tier === 3 ? '#fffaf2' : '#ffffff';
      x.fillStyle = bg;
      x.beginPath();
      if (v === 0) x.roundRect(W * 0.03, H * 0.03, W * 0.94, H * 0.94, Math.min(W, H) * 0.12);
      else if (v === 1) x.ellipse(W / 2, H / 2, W * 0.48, H * 0.48, 0, 0, TAU);
      else x.roundRect(W * 0.03, H * 0.03, W * 0.94, H * 0.94, [Math.min(W, H) * 0.45, Math.min(W, H) * 0.45, Math.min(W, H) * 0.08, Math.min(W, H) * 0.08]);
      x.fill();
      x.save();
      x.clip();
      x.fillStyle = tint(c, 0.72);
      x.fillRect(0, 0, W, H * 0.5);
      x.fillStyle = lum(c) > 0.85 ? '#e8b8cc' : c;
      x.fillRect(0, H * 0.86, W, H * 0.14);
      x.restore();
      const r = Math.min(W * 0.26, H * 0.19);
      emblem(x, e, W / 2, H * 0.27, r, lum(c) > 0.8 ? '#e88ab0' : c);
      nameText(x, p.name, W / 2, H * 0.62, W * (v === 1 ? 0.64 : 0.68), H * 0.29, '#5a1a3c');
      small(x, brand(p), W / 2, H * 0.81, H * 0.065, '#a86a88', W * 0.56);
      if (p.tier === 3) {
        x.strokeStyle = '#d9a84e';
        x.lineWidth = Math.min(W, H) * 0.02;
        x.beginPath();
        if (v === 1) x.ellipse(W / 2, H / 2, W * 0.45, H * 0.45, 0, 0, TAU);
        else x.roundRect(W * 0.06, H * 0.05, W * 0.88, H * 0.9, Math.min(W, H) * 0.1);
        x.stroke();
      }
      break;
    }
    case 'lux': {
      // plaquinha fina com moldura dourada
      const dark = p.tier === 3;
      x.fillStyle = dark ? '#2a1220' : '#fffaf4';
      x.beginPath();
      x.roundRect(W * 0.02, H * 0.04, W * 0.96, H * 0.92, H * 0.14);
      x.fill();
      x.strokeStyle = '#e2b566';
      x.lineWidth = H * 0.045;
      x.beginPath();
      x.roundRect(W * 0.06, H * 0.1, W * 0.88, H * 0.8, H * 0.1);
      x.stroke();
      const tall = W < H;
      emblem(x, e, W / 2, H * (tall ? 0.26 : 0.29), Math.min(H * 0.14, W * 0.2), lum(c) > 0.8 ? '#e88ab0' : c);
      nameText(x, p.name, W / 2, H * (tall ? 0.58 : 0.62), W * 0.76, H * (tall ? 0.32 : 0.34), dark ? '#ffe6b8' : '#6a2446', undefined, 600);
      small(x, brand(p), W / 2, H * 0.84, H * 0.065, dark ? '#e2b566' : '#b8925a', W * 0.6);
      break;
    }
    case 'wrap': {
      const g = x.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, tint(c, 0.12));
      g.addColorStop(1, tint(c, -0.22));
      x.fillStyle = g;
      x.fillRect(0, 0, W, H);
      // faixa curva clara atrás do nome + desenho
      x.fillStyle = 'rgba(255,255,255,.2)';
      for (let i = 0; i < 9; i++) circ(x, W * (0.05 + i * 0.12), H * (0.12 + ((i * 7) % 5) * 0.18), H * 0.06);
      x.fillStyle = '#ffffff';
      x.beginPath();
      x.ellipse(W / 2, H * 0.52, W * 0.29, H * 0.42, 0, 0, TAU);
      x.fill();
      x.strokeStyle = '#ffd34a';
      x.lineWidth = H * 0.04;
      x.stroke();
      emblem(x, e, W / 2, H * 0.3, H * 0.15, c);
      nameText(x, p.name, W / 2, H * 0.62, W * 0.42, H * 0.36, lum(c) > 0.6 ? '#7a1a3c' : tint(c, -0.2));
      small(x, brand(p), W / 2, H * 0.865, H * 0.065, '#8a6a7a', W * 0.28);
      for (const s of [0.1, 0.9]) emblem(x, e, W * s, H * 0.52, H * 0.16, tint(c, 0.6));
      x.fillStyle = '#ffd34a';
      x.fillRect(0, 0, W, H * 0.045);
      x.fillRect(0, H * 0.955, W, H * 0.045);
      break;
    }
    case 'box': {
      const pf = p.cat === 'perfume';
      const milk = p.shape === 'carton';
      const top = milk ? p.cap : c;
      const pale = !milk && lum(c) > 0.86;
      const g = x.createLinearGradient(0, 0, W * 0.4, H);
      g.addColorStop(0, milk ? '#ffffff' : tint(c, 0.25));
      g.addColorStop(1, milk ? '#eef6ff' : tint(c, -0.12));
      x.fillStyle = g;
      x.fillRect(0, 0, W, H);
      const land = W > H * 1.05;
      x.fillStyle = top;
      if (land) {
        x.beginPath();
        x.moveTo(0, 0);
        x.lineTo(W * 0.42, 0);
        x.quadraticCurveTo(W * 0.52, H * 0.5, W * 0.38, H);
        x.lineTo(0, H);
        x.fill();
        x.fillStyle = 'rgba(255,255,255,.9)';
        circ(x, W * 0.2, H * 0.5, Math.min(W * 0.17, H * 0.4));
        emblem(x, e, W * 0.2, H * 0.5, Math.min(W * 0.13, H * 0.3), dk);
        nameText(x, p.name, W * 0.7, H * 0.5, W * 0.5, H * 0.56, milk ? p.cap : ink(c), milk ? undefined : lum(c) > 0.62 ? 'rgba(255,255,255,.6)' : 'rgba(0,0,0,.18)');
        small(x, brand(p), W * 0.7, H * 0.13, H * 0.1, milk ? p.cap : ink(c), W * 0.4);
        small(x, p.cat === 'frozen' ? '-18°' : '★ ★ ★', W * 0.7, H * 0.88, H * 0.1, milk ? p.cap : ink(c), W * 0.4);
      } else {
        // onda embaixo, círculo com o desenho e nome grande
        x.beginPath();
        x.moveTo(0, H * 0.66);
        x.bezierCurveTo(W * 0.3, H * 0.58, W * 0.6, H * 0.76, W, H * 0.64);
        x.lineTo(W, H);
        x.lineTo(0, H);
        x.fillStyle = milk || pale ? p.cap : tint(c, -0.3);
        x.fill();
        if (pf) {
          x.strokeStyle = '#e2b566';
          x.lineWidth = W * 0.03;
          x.strokeRect(W * 0.07, H * 0.045, W * 0.86, H * 0.91);
        }
        if (milk) for (const [a, b, r] of [[0.14, 0.4, 0.13], [0.9, 0.5, 0.15], [0.84, 0.1, 0.1]]) {
          x.fillStyle = '#3a3238';
          x.beginPath();
          x.ellipse(W * a, H * b, W * r, W * r * 0.8, 1, 0, TAU);
          x.fill();
        }
        x.fillStyle = 'rgba(255,255,255,.92)';
        circ(x, W / 2, H * 0.3, W * 0.34);
        emblem(x, e, W / 2, H * 0.3, W * 0.25, milk ? p.cap : dk);
        nameText(x, p.name, W / 2, H * 0.6, W * 0.84, H * 0.2, '#ffffff', milk || pale ? p.cap : tint(c, -0.55));
        small(x, brand(p), W / 2, H * 0.09, H * 0.045, milk ? p.cap : ink(c), W * 0.7);
        small(x, '★ ★ ★', W / 2, H * 0.86, H * 0.045, '#ffffffcc', W * 0.5);
      }
      break;
    }
    case 'bag': {
      if (p.shape === 'pouch') {
        x.fillStyle = 'rgba(255,255,255,.85)';
        heart(x, W / 2, H * 0.44, H * 0.26);
        small(x, brand(p), W / 2, H * 0.88, H * 0.12, ink(c), W * 0.8);
        for (let i = 0; i < 26; i++) {
          x.fillStyle = 'rgba(255,255,255,.28)';
          circ(x, ((i * 0.618) % 1) * W, ((i * 0.37) % 1) * H, H * 0.018);
        }
        break;
      }
      // saquinho: raios de sol, faixa e desenho enorme
      x.fillStyle = c;
      x.fillRect(0, 0, W, H);
      x.save();
      x.translate(W / 2, H * 0.6);
      x.fillStyle = tint(c, 0.28);
      for (let i = 0; i < 12; i++) {
        x.beginPath();
        x.moveTo(0, 0);
        x.arc(0, 0, H, (i / 12) * TAU, ((i + 0.5) / 12) * TAU);
        x.fill();
      }
      x.restore();
      x.fillStyle = 'rgba(255,255,255,.35)';
      circ(x, W / 2, H * 0.68, W * 0.34);
      emblem(x, p.id.includes('batata') || p.id.includes('salgad') ? 'star' : e, W / 2, H * 0.68, W * 0.27, dk);
      if (/batata|salgad/.test(p.id)) for (let i = 0; i < 7; i++) {
        x.save();
        x.translate(W * (0.24 + ((i * 0.31) % 0.55)), H * (0.56 + ((i * 0.17) % 0.26)));
        x.rotate(i * 0.9);
        x.fillStyle = i % 2 ? '#ffd34a' : '#f0b02a';
        x.beginPath();
        x.roundRect(-W * 0.035, -H * 0.075, W * 0.07, H * 0.15, 6);
        x.fill();
        x.restore();
      }
      x.save();
      x.translate(W / 2, H * 0.27);
      x.rotate(-0.07);
      x.fillStyle = p.cap;
      x.beginPath();
      x.roundRect(-W * 0.46, -H * 0.13, W * 0.92, H * 0.26, H * 0.06);
      x.fill();
      nameText(x, p.name, 0, 0, W * 0.82, H * 0.21, ink(p.cap), lum(p.cap) > 0.62 ? '#ffffff88' : '#00000033', 700);
      x.restore();
      small(x, brand(p), W / 2, H * 0.085, H * 0.045, ink(c), W * 0.6);
      break;
    }
    case 'window': {
      if (p.shape === 'loaf' || p.shape === 'tp') {
        // plástico transparente só com a marca impressa
        x.fillStyle = p.shape === 'tp' ? c : '#ffffff';
        x.beginPath();
        x.roundRect(W * 0.08, H * 0.16, W * 0.84, H * 0.62, H * 0.2);
        x.fill();
        x.strokeStyle = p.shape === 'tp' ? '#ffffff' : c;
        x.lineWidth = H * 0.04;
        x.stroke();
        nameText(x, p.name, W * 0.58, H * 0.47, W * 0.56, H * 0.42, '#6a3a1e');
        emblem(x, e, W * 0.21, H * 0.47, H * 0.18, '#ffb84a');
        break;
      }
      // pacote com janela: o grão aparece embaixo
      const pasta = p.shape === 'pasta';
      const isBean = /feijao/.test(p.id);
      if (!pasta) {
        x.fillStyle = isBean ? '#6a2e20' : '#fffaf0';
        x.fillRect(0, 0, W, H);
        for (let i = 0; i < 900; i++) {
          x.fillStyle = isBean ? ['#7a3626', '#8f4a34', '#5a2418'][i % 3] : ['#ffffff', '#f4ead2', '#e8dcc0'][i % 3];
          x.beginPath();
          x.ellipse(((i * 0.7548) % 1) * W, ((i * 0.5698) % 1) * H, W * (isBean ? 0.032 : 0.026), W * (isBean ? 0.02 : 0.008), i * 1.9, 0, TAU);
          x.fill();
        }
      }
      x.fillStyle = p.cap;
      x.beginPath();
      x.moveTo(0, 0);
      x.lineTo(W, 0);
      x.lineTo(W, H * 0.6);
      x.quadraticCurveTo(W / 2, H * 0.74, 0, H * 0.6);
      x.fill();
      x.fillStyle = '#ffffff';
      x.beginPath();
      x.ellipse(W / 2, H * 0.36, W * 0.44, H * 0.2, 0, 0, TAU);
      x.fill();
      nameText(x, p.name, W / 2, H * 0.36, W * 0.7, H * 0.22, lum(p.cap) > 0.6 ? '#7a2a1a' : p.cap);
      small(x, brand(p), W / 2, H * 0.095, H * 0.05, ink(p.cap), W * 0.6);
      emblem(x, pasta ? 'wheat' : e, W / 2, H * 0.6, H * 0.075, c);
      x.fillStyle = p.cap;
      x.fillRect(0, H * 0.94, W, H * 0.06);
      break;
    }
    case 'round': {
      const r = Math.min(W, H) * 0.46;
      x.save();
      x.translate(W / 2, H / 2);
      x.fillStyle = '#ffffff';
      x.beginPath();
      x.ellipse(0, 0, Math.min(W * 0.48, r * 1.35), r, 0, 0, TAU);
      x.fill();
      x.strokeStyle = p.kind === 'grocery' ? '#3fa34a' : '#ff5fa2';
      x.lineWidth = r * 0.1;
      x.beginPath();
      x.ellipse(0, 0, Math.min(W * 0.48, r * 1.35) * 0.9, r * 0.9, 0, 0, TAU);
      x.stroke();
      x.restore();
      emblem(x, e, W / 2, H * 0.3, r * 0.36, lum(c) > 0.8 ? '#e88ab0' : c);
      nameText(x, p.name, W / 2, H * 0.63, Math.min(W * 0.74, r * 2), r * 0.62, '#5a1a3c');
      break;
    }
    /* ---------- peles ---------- */
    case 's-apple': {
      x.fillStyle = c;
      x.fillRect(0, 0, W, H);
      // riscos verticais claros + clarão no topo
      for (let i = 0; i < 90; i++) {
        x.fillStyle = i % 3 ? tint(c, 0.22) + '' : tint(c, -0.2);
        x.globalAlpha = 0.22;
        x.fillRect(((i * 0.618) % 1) * W, H * (0.05 + ((i * 0.37) % 0.4)), W * 0.006, H * (0.2 + ((i * 0.23) % 0.4)));
      }
      x.globalAlpha = 1;
      const g = x.createLinearGradient(0, 0, 0, H * 0.3);
      g.addColorStop(0, tint(c, 0.4));
      g.addColorStop(1, tint(c, 0));
      x.globalAlpha = 0.55;
      x.fillStyle = g;
      x.fillRect(0, 0, W, H * 0.3);
      x.globalAlpha = 0.6;
      speck(x, W, H, 120, [tint(c, 0.55)], W * 0.0015, W * 0.003);
      x.globalAlpha = 1;
      break;
    }
    case 's-citrus':
      x.fillStyle = c;
      x.fillRect(0, 0, W, H);
      speck(x, W, H, 900, [tint(c, -0.13), tint(c, 0.22)], W * 0.002, W * 0.0045);
      break;
    case 's-peach': {
      x.fillStyle = c;
      x.fillRect(0, 0, W, H);
      const blush = /manga/.test(p.id) ? '#e8402a' : /pera/.test(p.id) ? '#d8a02a' : '#f0503a';
      for (let i = 0; i < 26; i++) {
        const cx = W * (0.2 + ((i * 0.13) % 0.42));
        const cy = H * (0.3 + ((i * 0.29) % 0.5));
        const g = x.createRadialGradient(cx, cy, 0, cx, cy, H * 0.3);
        g.addColorStop(0, blush + '30');
        g.addColorStop(1, blush + '00');
        x.fillStyle = g;
        x.fillRect(0, 0, W, H);
      }
      speck(x, W, H, 260, [tint(c, -0.2)], W * 0.0012, W * 0.0028);
      break;
    }
    case 's-banana': {
      // u = volta do tubo, v = comprimento
      x.fillStyle = c;
      x.fillRect(0, 0, W, H);
      const g = x.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#a8a03a');
      g.addColorStop(0.14, c);
      g.addColorStop(0.88, c);
      g.addColorStop(1, '#8a7a2e');
      x.fillStyle = g;
      x.fillRect(0, 0, W, H);
      x.fillStyle = 'rgba(160,110,20,.35)';
      for (let i = 0; i < 5; i++) x.fillRect((i / 5) * W, H * 0.06, W * 0.03, H * 0.88);
      speck(x, W, H, 40, ['rgba(110,70,20,.7)'], W * 0.008, W * 0.024, 0.5, 1.4);
      break;
    }
    case 's-pine': {
      x.fillStyle = tint(c, -0.35);
      x.fillRect(0, 0, W, H);
      const nx = 13;
      const ny = 8;
      for (let j = -1; j <= ny; j++)
        for (let i = 0; i <= nx; i++) {
          const cx = ((i + (j % 2 ? 0.5 : 0)) / nx) * W;
          const cy = ((j + 0.5) / ny) * H;
          const w2 = (W / nx) * 0.56;
          const h2 = (H / ny) * 0.9;
          const g = x.createRadialGradient(cx, cy, 0, cx, cy, h2);
          g.addColorStop(0, tint(c, 0.25));
          g.addColorStop(1, tint(c, -0.15));
          x.fillStyle = g;
          x.beginPath();
          x.moveTo(cx, cy - h2);
          x.lineTo(cx + w2, cy);
          x.lineTo(cx, cy + h2);
          x.lineTo(cx - w2, cy);
          x.fill();
          x.strokeStyle = '#7a5a1a';
          x.lineWidth = W * 0.006;
          x.beginPath();
          x.moveTo(cx, cy + h2 * 0.2);
          x.lineTo(cx, cy - h2 * 0.3);
          x.stroke();
        }
      break;
    }
    case 's-melon': {
      // volta em u: listras escuras irregulares
      x.fillStyle = '#7cc05a';
      x.fillRect(0, 0, W, H);
      x.fillStyle = '#1e5a2a';
      const n = 9;
      for (let i = 0; i < n; i++) {
        const x0 = ((i + 0.5) / n) * W;
        x.beginPath();
        for (let k = 0; k <= 40; k++) x.lineTo(x0 - (W / n) * (0.16 + 0.13 * Math.sin(k * 1.7 + i) + 0.07 * Math.sin(k * 3.9)), (k / 40) * H);
        for (let k = 40; k >= 0; k--) x.lineTo(x0 + (W / n) * (0.16 + 0.13 * Math.sin(k * 1.9 + i * 2) + 0.07 * Math.sin(k * 4.3)), (k / 40) * H);
        x.fill();
      }
      x.fillStyle = '#e8e07a';
      x.globalAlpha = 0.5;
      x.beginPath();
      x.ellipse(W * 0.02, H * 0.5, W * 0.06, H * 0.16, 0, 0, TAU);
      x.fill();
      x.globalAlpha = 1;
      break;
    }
    case 's-corn': {
      x.fillStyle = tint(c, -0.4);
      x.fillRect(0, 0, W, H);
      const nx = 14;
      const ny = 24;
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          x.fillStyle = tint(c, ((i * 7 + j * 5) % 5) * 0.08 - 0.06);
          x.beginPath();
          x.roundRect((i + 0.06) * (W / nx), (j + 0.08 + (i % 2) * 0.3) * (H / ny), (W / nx) * 0.88, (H / ny) * 0.84, W * 0.02);
          x.fill();
          x.fillStyle = 'rgba(255,255,255,.4)';
          x.fillRect((i + 0.25) * (W / nx), (j + 0.22 + (i % 2) * 0.3) * (H / ny), (W / nx) * 0.25, (H / ny) * 0.2);
        }
      break;
    }
    case 's-root':
      x.fillStyle = c;
      x.fillRect(0, 0, W, H);
      if (p.shape === 'carrot') {
        for (let i = 0; i < 46; i++) {
          x.fillStyle = i % 2 ? 'rgba(150,60,10,.35)' : 'rgba(255,220,160,.35)';
          x.fillRect(((i * 0.618) % 1) * W, ((i * 0.37) % 1) * H, W * (0.12 + ((i * 0.11) % 0.2)), H * 0.006);
        }
      } else {
        const zuc = lum(c) > 0.5;
        x.globalAlpha = 0.5;
        for (let i = 0; i < 12; i++) {
          x.fillStyle = zuc ? tint(c, 0.45) : tint(c, 0.25);
          x.fillRect(((i + 0.3) / 12) * W, 0, W * 0.024, H);
        }
        x.globalAlpha = 1;
        speck(x, W, H, zuc ? 160 : 90, [tint(c, zuc ? 0.55 : 0.4)], W * 0.006, W * 0.013, 1, 0.7);
      }
      break;
    case 's-potato':
      x.fillStyle = c;
      x.fillRect(0, 0, W, H);
      speck(x, W, H, 420, [tint(c, -0.16), tint(c, 0.2), tint(c, -0.08)], W * 0.003, W * 0.016, 1.3, 0.8);
      speck(x, W, H, 16, [tint(c, -0.45)], W * 0.006, W * 0.013, 1.6, 0.6, 4);
      break;
    case 's-onion':
      x.fillStyle = c;
      x.fillRect(0, 0, W, H);
      for (let i = 0; i < 40; i++) {
        x.strokeStyle = i % 2 ? tint(c, -0.28) : tint(c, 0.35);
        x.globalAlpha = 0.55;
        x.lineWidth = W * 0.003;
        const u = (i / 40) * W;
        x.beginPath();
        x.moveTo(u, 0);
        x.quadraticCurveTo(u + W * 0.012, H * 0.5, u, H);
        x.stroke();
      }
      x.globalAlpha = 1;
      break;
    case 's-pumpkin':
      x.fillStyle = c;
      x.fillRect(0, 0, W, H);
      for (let i = 0; i < 10; i++) {
        const u = (i / 10) * W;
        const g = x.createLinearGradient(u - W * 0.03, 0, u + W * 0.03, 0);
        g.addColorStop(0, 'rgba(150,60,0,0)');
        g.addColorStop(0.5, 'rgba(150,60,0,.6)');
        g.addColorStop(1, 'rgba(150,60,0,0)');
        x.fillStyle = g;
        x.fillRect(u - W * 0.03, 0, W * 0.06, H);
      }
      speck(x, W, H, 160, [tint(c, 0.3)], W * 0.002, W * 0.004);
      break;
    case 's-crust': {
      x.fillStyle = c;
      x.fillRect(0, 0, W, H);
      speck(x, W, H, 420, [tint(c, 0.28), tint(c, -0.2), tint(c, 0.12)], W * 0.006, W * 0.03, 1, 0.6);
      if (p.shape === 'croissant') for (let i = 0; i < 22; i++) {
        x.fillStyle = i % 2 ? 'rgba(120,58,14,.4)' : 'rgba(255,226,160,.45)';
        x.beginPath();
        x.moveTo(0, (i / 22) * H);
        x.quadraticCurveTo(W / 2, ((i + 0.7) / 22) * H, W, (i / 22) * H);
        x.lineTo(W, ((i + 0.35) / 22) * H);
        x.quadraticCurveTo(W / 2, ((i + 1) / 22) * H, 0, ((i + 0.35) / 22) * H);
        x.fill();
      }
      x.globalAlpha = 0.4;
      speck(x, W, H, 160, ['#fff6e0'], W * 0.002, W * 0.008, 1, 1, 7);
      x.globalAlpha = 1;
      break;
    }
    case 's-cake':
      x.fillStyle = c;
      x.fillRect(0, 0, W, H);
      speck(x, W, H, 700, /formigueiro/.test(p.id) ? ['#3a1a10', tint(c, -0.12), tint(c, 0.2)] : [tint(c, -0.2), tint(c, 0.25), '#d8681a'], W * 0.002, W * 0.006);
      break;
    case 's-steak': {
      x.fillStyle = c;
      x.fillRect(0, 0, W, H);
      speck(x, W, H, 260, [tint(c, 0.14), tint(c, -0.2)], W * 0.006, W * 0.02, 2.2, 0.4);
      // marmoreio
      x.strokeStyle = 'rgba(255,226,214,.85)';
      x.lineCap = 'round';
      for (let i = 0; i < 26; i++) {
        let u = ((i * 0.618) % 1) * W;
        let v = ((i * 0.37) % 1) * H;
        x.lineWidth = W * (0.004 + ((i * 0.13) % 0.012));
        x.beginPath();
        x.moveTo(u, v);
        for (let k = 0; k < 4; k++) {
          u += Math.cos(i * 1.7 + k) * W * 0.05;
          v += Math.sin(i * 2.3 + k * 1.4) * H * 0.05;
          x.lineTo(u, v);
        }
        x.stroke();
      }
      break;
    }
    case 's-mince':
      x.fillStyle = tint(c, -0.2);
      x.fillRect(0, 0, W, H);
      for (let i = 0; i < 260; i++) {
        x.strokeStyle = [c, tint(c, 0.2), '#f6d8cc', tint(c, 0.08), tint(c, -0.08)][i % 5];
        x.lineWidth = W * 0.022;
        x.lineCap = 'round';
        const u = ((i * 0.618) % 1) * W;
        const v = ((i * 0.37) % 1) * H;
        x.beginPath();
        x.moveTo(u, v);
        x.quadraticCurveTo(u + W * 0.04, v + H * 0.05 * Math.sin(i), u + W * 0.09 * Math.cos(i), v + H * 0.07);
        x.stroke();
      }
      break;
    case 's-fish': {
      // u = volta, v = comprimento: dorso azulado, barriga prateada, escamas
      const g = x.createLinearGradient(0, 0, W, 0);
      for (const [k, q] of [[0, '#f2f6fa'], [0.3, tint(c, 0.2)], [0.5, tint(c, -0.35)], [0.7, tint(c, 0.2)], [1, '#f2f6fa']] as [number, string][]) g.addColorStop(k, q);
      x.fillStyle = g;
      x.fillRect(0, 0, W, H);
      x.strokeStyle = 'rgba(40,70,100,.28)';
      x.lineWidth = W * 0.004;
      for (let j = 6; j < 26; j++)
        for (let i = 0; i < 26; i++) {
          x.beginPath();
          x.arc(((i + (j % 2) * 0.5) / 26) * W, H - (j / 28) * H, W * 0.022, 0, Math.PI);
          x.stroke();
        }
      x.strokeStyle = 'rgba(40,60,80,.6)';
      x.lineWidth = W * 0.008;
      for (const s of [0.36, 0.64]) {
        x.beginPath();
        x.arc(W * s, H * 0.83, W * 0.09, s < 0.5 ? 2 : -1.1, s < 0.5 ? 4.2 : 1.1);
        x.stroke();
      }
      break;
    }
    case 's-skin':
      x.fillStyle = c;
      x.fillRect(0, 0, W, H);
      speck(x, W, H, 420, [tint(c, -0.1), tint(c, 0.3)], W * 0.003, W * 0.008);
      break;
    case 's-cheese':
    case 's-plain':
      x.fillStyle = c;
      x.fillRect(0, 0, W, H);
      speck(x, W, H, 520, [tint(c, -0.18), tint(c, 0.14)], W * 0.005, W * 0.012);
      break;
    case 'tag':
    case 'none':
      break;
  }
}

/* ------------------------------ atlas ------------------------------ */
export class LabelAtlas {
  readonly tex: THREE.CanvasTexture;
  readonly n: number;
  private cell: number;
  private cx: X;
  private done = new Map<string, number>();
  private tmp: HTMLCanvasElement;
  constructor(count: number, tier: number) {
    this.n = Math.ceil(Math.sqrt(count));
    const size = tier >= 2 ? 2048 : 1024;
    this.cell = Math.floor(size / this.n);
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    this.cx = cv.getContext('2d')!;
    this.tmp = document.createElement('canvas');
    this.tex = new THREE.CanvasTexture(cv);
    // cor lida e convertida no shader (alfa pré-multiplicado sem franja escura)
    this.tex.colorSpace = THREE.NoColorSpace;
    this.tex.premultiplyAlpha = true;
    this.tex.anisotropy = tier >= 2 ? 8 : 2;
    this.tex.generateMipmaps = true;
    this.tex.minFilter = THREE.LinearMipmapLinearFilter;
  }
  /** fração da textura ocupada por uma célula */
  get step(): number {
    return this.cell / this.cx.canvas.width;
  }
  /** célula do produto (pinta na primeira vez) */
  need(p: Product, shape: Shape = p.shape): number {
    const f = FORMS[shape];
    if (f.art === 'none') return 0;
    const key = p.id + '|' + shape;
    const old = this.done.get(key);
    if (old !== undefined) return old;
    const id = Math.min(this.done.size, this.n * this.n - 1);
    this.done.set(key, id);
    const asp = f.asp ?? 1;
    // desenha na proporção real (altura 256) e encaixa na célula
    const H = asp > 1.6 ? 200 : 280;
    const W = Math.round(H * asp);
    const c = this.tmp;
    c.width = W;
    c.height = H;
    drawLabel(c.getContext('2d')!, W, H, p, shape);
    const X0 = (id % this.n) * this.cell;
    const Y0 = Math.floor(id / this.n) * this.cell;
    const pad = 2;
    this.cx.imageSmoothingQuality = 'high';
    // sangria: repete a borda para o mipmap não puxar a vizinha
    this.cx.drawImage(c, X0, Y0, this.cell, this.cell);
    this.cx.clearRect(X0 + pad, Y0 + pad, this.cell - pad * 2, this.cell - pad * 2);
    this.cx.drawImage(c, X0 + pad, Y0 + pad, this.cell - pad * 2, this.cell - pad * 2);
    this.tex.needsUpdate = true;
    return id;
  }
  dispose(): void {
    this.tex.dispose();
  }
}
