/* ============================================================
 *  OURO TRUCK — A EMPRESA: nome, cidade da sede, motorista, logotipo e cor. Um campo opcional do save (`slot.firm`);
 *  save antigo não tem e continua abrindo: `firmOf` devolve tudo preenchido.
 *    firmOf(slot, i).name     logoSvg('estrela', '#c2261c', 40)     logoTex('estrela', '#c2261c')     drawDoor(x, w, h, firma)
 *  Logotipos: desenhos nossos, cheios, numa caixa de 24×24 (lê de longe na porta do caminhão e na fachada); forma, aro,
 *  letras e 2ª cor ficam em marca.ts.
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../../i18n';
import { smSlotName } from '../../../ui/startmenu';
import type { Slot } from '../save';
import { abre, DESENHOS, letras, type Marca, pintaMarca, prontos, svgDe } from './marca';

export interface Firm {
  name: string;
  /** cidade da sede (número em TOWNS) */
  home: number;
  /** personagem do jogador (número em host().cast); −1 = o do aplicativo */
  face: number;
  logo: string;
  color: string;
}
export const NAME_MAX = 18;
/** nome digitado → nome que cabe na placa e não quebra o HTML */
export const cleanName = (s: string): string => [...s.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim();

/* ------------------------------ logotipos ------------------------------ */
const n = (v: number) => +v.toFixed(2);
/** círculo; ao contrário vira furo */
const C = (x: number, y: number, r: number, hole = false): string => `M${n(x - r)} ${y}a${r} ${r} 0 1 ${hole ? 0 : 1} ${2 * r} 0a${r} ${r} 0 1 ${hole ? 0 : 1} ${-2 * r} 0z`;
/** barra de comprimento r0 a r1 e meia-largura w, girada em torno do centro */
const bar = (a: number, r0: number, r1: number, w0: number, w1 = w0): string => {
  const [s, c] = [Math.sin(a), -Math.cos(a)];
  const p = (r: number, w: number) => `${n(12 + s * r - c * w)} ${n(12 + c * r + s * w)}`;
  return `M${p(r0, -w0)}L${p(r1, -w1)}L${p(r1, w1)}L${p(r0, w0)}z`;
};
const spin = (k: number, f: (a: number) => string, a0 = 0): string => Array.from({ length: k }, (_, i) => f(a0 + (i * Math.PI * 2) / k)).join('');
const D: Record<string, string> = {
  estrela: 'M12 2l3.050 6.300 6.950.950-5.050 4.800 1.250 6.900L12 17.600 5.800 20.950l1.250-6.900L2 9.250l6.950-.950z',
  raio: 'M14.200 1.500 4.500 13.600h5.700L8.300 22.500 19.500 9.700h-6.100z',
  coroa: 'M2.500 7l5 4L12 4l4.500 7 5-4-2.100 10H4.600zM4.800 18.600h14.400V21H4.800z',
  montanha: 'M1 20 8.800 5.500l4.300 7.300 2.300-3.400L23 20zM8.700 9.300 6.300 13.800l1.500-.6 1.300 1.200 1.300-1.300 1 .3z',
  sol: C(12, 12, 4.8) + spin(8, (a) => bar(a, 6.6, 10.8, 1.25, 0.55)),
  chama: 'M12.500 1.500c.4 4 6.300 6.200 6.300 12.900A6.800 6.800 0 0 1 12 21.500a6.800 6.800 0 0 1-6.800-7.100c0-3 1.500-4.900 3.100-6.300 0 1.900.6 3.100 1.700 3.800.1-4 .6-7.700 2.500-10.400zM12 19.300c1.700 0 3-1.200 3-2.900 0-1.900-1.700-2.700-2.400-4.500-1 1.900-3.600 2.600-3.600 4.600 0 1.600 1.300 2.800 3 2.800z',
  folha: 'M20.500 3.500c.8 9-2.600 15.200-9.300 15.200-1.700 0-3.100-.5-4.200-1.300L4.800 21 3 19.700l2.300-3.700C2.900 11 7.500 4.500 20.500 3.500zM7.400 14.500l.9.700C10.300 12 12.900 9.700 16.300 7.800 12.300 9 9.300 11.300 7.400 14.500z',
  ancora: `${C(12, 4.6, 2.9)}${C(12, 4.6, 1.3, true)}M10.900 7.300h2.200v1.600h3.400V11h-3.400v7.900c2.700-.4 4.600-2 5.200-4.300l-1.800.6 2.700-4.300 2.500 4.500-1.300-.4c-.7 4.200-4.100 7-8.500 7S4.200 19.200 3.500 15l-1.300.4 2.500-4.500 2.700 4.300-1.800-.6c.6 2.300 2.500 3.900 5.300 4.300V11H7.500V8.900h3.400z`,
  volante: C(12, 12, 10.2) + C(12, 12, 7.7, true) + C(12, 12, 2.9) + [Math.PI, Math.PI / 2, -Math.PI / 2].map((a) => bar(a, 2.5, 8, 1.5, 1.2)).join(''),
  escudo: 'M12 1.800 20.700 5v6.200c0 5.300-3.500 9.100-8.700 11-5.200-1.900-8.700-5.700-8.700-11V5zM12 4.600 5.900 6.800v4.400c0 3.700 2.300 6.500 6.100 8.200z',
  ferradura: 'M5.600 3h3.700C7.500 5.600 6.900 8.300 6.900 11a5.100 5.100 0 0 0 10.200 0c0-2.700-.6-5.400-2.400-8h3.700c1.700 2.600 2.500 5.200 2.500 8.300a8.900 8.900 0 0 1-17.800 0C3.100 8.200 3.900 5.600 5.600 3zM4 20.300h16v2H4z',
  pinheiro: 'M12 1.200l5 6.300h-2.300l4 5.300h-2.600l4.400 5.900h-7V22.500h-3v-3.800h-7l4.400-5.900H5.300l4-5.300H7z',
  bussola: C(12, 12, 10.2) + C(12, 12, 7.9, true) + 'M17 7l-3.300 6.700L7 17l3.300-6.700z' + C(12, 12, 1.2, true),
  estrada: 'M8.700 2.500h6.600L21 21.500H3zM11.450 4.500v3h1.100v-3zM11.250 9.500v4h1.500v-4zM11 15.700v4.300h2v-4.300z',
  aguia: `M12 8.6L10.9 8.3L8.8 8.9L5.2 6.6L0.8 2.6L1.5 6.2L0.9 6.5L2.6 9.2L2.1 9.6L4.4 11.7L4 12.2L6.8 13.6L10.2 14.4L10.3 16.6L8.3 20.8L10.6 20.2L12 22L13.4 20.2L15.7 20.8L13.7 16.6L13.8 14.4L17.2 13.6L20 12.2L19.6 11.7L21.9 9.6L21.4 9.2L23.1 6.5L22.5 6.2L23.2 2.6L18.8 6.6L15.2 8.9L13.1 8.3z${C(12, 6.6, 1.9)}M13.4 5.600l3 1.300-3 .9z`,
  touro: `M2.700 3.300c.2 3.600 2.500 5 5.300 5h8c2.800 0 5.100-1.400 5.300-5 2.400 4.300 1.100 8.600-3 9.500-.2 1.500-.7 2.700-1.300 3.800l-1.200 3.500c-.6 1.700-2 2.600-3.800 2.600s-3.200-.9-3.800-2.600L7 16.600c-.6-1.100-1.100-2.300-1.300-3.800-4.100-.9-5.400-5.200-3-9.500z${C(8.9, 12.6, 1, true)}${C(15.1, 12.6, 1, true)}${C(10.5, 19, 0.75, true)}${C(13.5, 19, 0.75, true)}`,
};
export const LOGOS = Object.keys(D);
const TUDO: Record<string, string> = { ...D, ...DESENHOS };
/** todos os desenhos, para quem monta o próprio logotipo */
export const ARTES = Object.keys(TUDO);
const arte = (d: string): string => TUDO[d] ?? D.estrela;
const tem = (d: string): boolean => Object.hasOwn(TUDO, d);
export const marcaDe = (id: string): Marca | null => abre(id, tem);
/** logotipo que esta versão sabe desenhar? */
export const logoOk = (id: string): boolean => Object.hasOwn(D, id) || !!marcaDe(id);
/** vitrine de logotipos prontos (a mesma lista em todo aparelho) */
export const vitrine = (n = 240): string[] => prontos(ARTES, ['#f1ede2', '#f0b323', '#14305e', '#c2261c', '#2b3036', '#1f8f8a', '#ffffff', '#e0581c'], n, 77);
/** iniciais do nome da empresa: 'Boa Carga' → 'BC' */
export const iniciais = (nome: string): string => {
  const p = nome.split(/\s+/).filter((w) => w.length > 2 || /^\d/.test(w));
  return letras((p.length > 1 ? p.map((w) => w[0]) : [...(p[0] ?? nome)].slice(0, 2)).join('')) || 'OT';
};
export const COLORS = ['#e8a01c', '#c2261c', '#e0581c', '#7a1c18', '#2c8f47', '#103f2c', '#1f8f8a', '#2360b8', '#14305e', '#5a3aa8', '#6b3a1e', '#8d949c', '#2b3036', '#f1ede2'];
/** tinta que aparece em cima da cor */
export function inkOf(color: string): string {
  const v = parseInt(color.slice(1), 16);
  return 0.3 * (v >> 16) + 0.59 * ((v >> 8) & 255) + 0.11 * (v & 255) > 150 ? '#1a1c20' : '#ffffff';
}
/** selo redondo: fundo na cor da empresa, aro fino e o desenho */
export const logoSvg = (id: string, color: string, size = 40): string => {
  const m = marcaDe(id);
  return m ? svgDe(m, color, size, arte) : simples(id, color, size);
};
const simples = (id: string, color: string, size: number): string =>
  `<svg class="of-logo" viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true"><circle cx="24" cy="24" r="23.500" fill="${color}"/><circle cx="24" cy="24" r="20.800" fill="none" stroke="${inkOf(color)}" stroke-width="1.300" opacity=".55"/><path transform="translate(9.600 9.600) scale(1.200)" fill="${inkOf(color)}" d="${D[id] ?? D.estrela}"/></svg>`;
export function drawLogo(x: CanvasRenderingContext2D, id: string, color: string, cx: number, cy: number, r: number): void {
  const k = r / 23.5;
  const m = marcaDe(id);
  if (m) {
    x.save();
    x.translate(cx, cy);
    x.scale(k, k);
    pintaMarca(x, m, color, arte);
    x.restore();
    return;
  }
  const ink = inkOf(color);
  x.save();
  x.translate(cx, cy);
  x.scale(k, k);
  x.beginPath();
  x.arc(0, 0, 23.5, 0, 7);
  x.fillStyle = color;
  x.fill();
  x.beginPath();
  x.arc(0, 0, 20.8, 0, 7);
  x.globalAlpha = 0.55;
  x.lineWidth = 1.3;
  x.strokeStyle = ink;
  x.stroke();
  x.globalAlpha = 1;
  x.translate(-14.4, -14.4);
  x.scale(1.2, 1.2);
  x.fillStyle = ink;
  x.fill(new Path2D(D[id] ?? D.estrela));
  x.restore();
}
export function logoTex(id: string, color: string, size = 256): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  drawLogo(c.getContext('2d')!, id, color, size / 2, size / 2, size / 2 - 2);
  const m = new THREE.CanvasTexture(c);
  m.colorSpace = THREE.SRGBColorSpace;
  m.anisotropy = 4;
  return m;
}
/** porta do caminhão: selo em cima e o nome embaixo, com contorno fino para ler em qualquer pintura */
export function drawDoor(x: CanvasRenderingContext2D, w: number, h: number, f: Pick<Firm, 'name' | 'logo' | 'color'>): void {
  drawLogo(x, f.logo, f.color, w / 2, h * 0.36, h * 0.31);
  const font = (s: number) => (x.font = `800 ${s}px 'Barlow SC',Fredoka,system-ui,sans-serif`);
  let s = h * 0.19;
  font(s);
  s = Math.min(s, (s * w * 0.92) / x.measureText(f.name).width);
  font(s);
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.lineJoin = 'round';
  x.lineWidth = s * 0.17;
  x.strokeStyle = 'rgba(20,20,24,.85)';
  x.strokeText(f.name, w / 2, h * 0.84);
  x.fillStyle = '#ffffff';
  x.fillText(f.name, w / 2, h * 0.84);
}

/* ------------------------------ save ------------------------------ */
/** a empresa do espaço `i`, sempre completa. Quem trocou o nome no menu fica com o nome do menu */
export function firmOf(s: Slot | null, i: number): Firm {
  const f = s?.firm;
  return {
    name: smSlotName('ouro', i) ?? (f?.name || t('ouro.slot', 'Transportadora {n}', { n: i + 1 })),
    home: f?.home ?? s?.town ?? 0,
    face: f?.face ?? -1,
    logo: f && logoOk(f.logo) ? f.logo : LOGOS[i % LOGOS.length],
    color: f && /^#[0-9a-f]{6}$/i.test(f.color) ? f.color : COLORS[0],
  };
}
/** o que vai nas portas (`truck.skins.brand`); nulo na transportadora antiga, que não tem logotipo */
export const doorOf = (s: Slot, name: string): ((x: CanvasRenderingContext2D, w: number, h: number) => void) | null => {
  const f = s.firm;
  return f ? (x, w, h) => drawDoor(x, w, h, { ...f, name }) : null;
};
