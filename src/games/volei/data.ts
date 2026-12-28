/* ============================================================
 *  VÔLEI BLOOP — bolas, uniformes, times adversários e divisões da temporada (só dados).
 * ============================================================ */
import { t } from '../../i18n';
import { npcSpec, type PaperSpec } from '../../3d/paper/paperAvatar';
import type { Uniform } from './athlete';
import { type BallSpec, STD_BALL } from './sim/ball';

/* ------------------------------ bolas ------------------------------ */
export interface BallDef {
  id: string;
  /** cores: gomos A, B, C + costura */
  c: [string, string, string, string];
  pat: 'panel' | 'beach' | 'star' | 'dots' | 'swirl' | 'face' | 'moon' | 'melon' | 'neon' | 'gold';
  spec: BallSpec;
  /** medalhas (0 = grátis) */
  price: number;
  trail: string;
}
const B = (o: Partial<BallSpec>): BallSpec => ({ ...STD_BALL, ...o });
export const BALLS: BallDef[] = [
  { id: 'classica', c: ['#ffd34a', '#3a7ae0', '#ffffff', '#2a3a6a'], pat: 'panel', spec: STD_BALL, price: 0, trail: '#ffe08a' },
  { id: 'praia', c: ['#ff6a4a', '#ffffff', '#3ab8e0', '#8a4a3a'], pat: 'beach', spec: B({ drag: 0.042, magnus: 0.0074, float: 1.4, grav: 0.94, r: 0.16 }), price: 0, trail: '#ffb09a' },
  { id: 'estrela', c: ['#7a4ae0', '#ffd34a', '#ffffff', '#3a1a7a'], pat: 'star', spec: B({ bounce: 0.68 }), price: 40, trail: '#d8b8ff' },
  { id: 'melancia', c: ['#48a84a', '#2a7a3a', '#c8f08a', '#1a4a2a'], pat: 'melon', spec: B({ grav: 1.06, bounce: 0.52, drag: 0.03 }), price: 60, trail: '#b8f08a' },
  { id: 'pintinhas', c: ['#ff8ac0', '#ffffff', '#ff5a9a', '#a83a6a'], pat: 'dots', spec: B({ r: 0.17, grav: 0.93 }), price: 60, trail: '#ffc0dc' },
  { id: 'furacao', c: ['#3ad0c8', '#ffffff', '#2a6ae0', '#1a4a7a'], pat: 'swirl', spec: B({ magnus: 0.0105 }), price: 90, trail: '#9af0f0' },
  { id: 'carinha', c: ['#ffd84a', '#3a2a1a', '#ff7a8a', '#b8862a'], pat: 'face', spec: B({ bounce: 0.74 }), price: 90, trail: '#fff08a' },
  { id: 'lua', c: ['#d8dce8', '#a8aec0', '#ffffff', '#7a8096'], pat: 'moon', spec: B({ grav: 0.82, drag: 0.03 }), price: 140, trail: '#e8f0ff' },
  { id: 'neon', c: ['#1a1238', '#3af0ff', '#ff3ab0', '#3af0ff'], pat: 'neon', spec: B({ drag: 0.027 }), price: 160, trail: '#3af0ff' },
  { id: 'ouro', c: ['#ffcf4a', '#ffe9a0', '#d89a1a', '#9a6a0a'], pat: 'gold', spec: B({ magnus: 0.0078, bounce: 0.66 }), price: 260, trail: '#ffd34a' },
];
export const ballById = (id: string): BallDef => BALLS.find((b) => b.id === id) ?? BALLS[0];
/** textura equirretangular da bola (desenho próprio) */
export function ballCanvas(b: BallDef, H = 128): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = H * 2;
  c.height = H;
  const x = c.getContext('2d')!;
  const W = H * 2;
  const [A, B2, C2, S] = b.c;
  x.fillStyle = A;
  x.fillRect(0, 0, W, H);
  x.lineWidth = H * 0.022;
  x.strokeStyle = S;
  const seams = () => {
    for (let i = 0; i < 6; i++) {
      const X = (i / 6) * W;
      for (let k = 0; k <= 1; k++) {
        x.beginPath();
        for (let y = 0; y <= H; y += 4) x.lineTo(X + Math.sin((y / H) * Math.PI) * (W / 12) * (k ? 0.36 : -0.36) + W / 12, y);
        x.stroke();
      }
    }
  };
  switch (b.pat) {
    case 'panel':
    case 'gold':
      for (let i = 0; i < 6; i++) {
        const X = (i / 6) * W;
        for (let k = 0; k < 3; k++) {
          x.fillStyle = [A, k % 2 ? C2 : B2, A][k] && [i % 2 ? A : B2, C2, i % 2 ? B2 : A][k];
          x.beginPath();
          const f = (q: number, y: number) => X + W / 12 + Math.sin((y / H) * Math.PI) * (W / 12) * (q * 0.667 - 1);
          for (let y = 0; y <= H; y += 4) x.lineTo(f(k, y), y);
          for (let y = H; y >= 0; y -= 4) x.lineTo(f(k + 1, y), y);
          x.fill();
        }
      }
      seams();
      break;
    case 'beach':
      for (let i = 0; i < 6; i++) {
        x.fillStyle = [A, B2, C2][i % 3];
        x.fillRect((i / 6) * W, 0, W / 6 + 1, H);
      }
      x.fillStyle = '#fff';
      x.fillRect(0, 0, W, H * 0.1);
      x.fillRect(0, H * 0.9, W, H * 0.1);
      break;
    case 'star':
      for (let i = 0; i < 6; i++)
        for (const y of [0.32, 0.68]) {
          x.fillStyle = i % 2 ? B2 : C2;
          x.beginPath();
          for (let k = 0; k < 10; k++) {
            const a = (k * Math.PI) / 5 - Math.PI / 2;
            const r = H * (k % 2 ? 0.055 : 0.13);
            x.lineTo(((i + (y > 0.5 ? 0.5 : 0) + 0.25) / 6) * W + Math.cos(a) * r, y * H + Math.sin(a) * r);
          }
          x.fill();
        }
      break;
    case 'dots':
      for (let j = 0; j < 5; j++)
        for (let i = 0; i < 9; i++) {
          x.fillStyle = (i + j) % 3 ? B2 : C2;
          x.beginPath();
          x.ellipse(((i + (j % 2) * 0.5 + 0.25) / 9) * W, H * (0.12 + j * 0.19), H * 0.05, H * 0.05, 0, 0, 7);
          x.fill();
        }
      break;
    case 'swirl':
      for (let i = 0; i < 6; i++) {
        x.fillStyle = i % 2 ? B2 : C2;
        x.beginPath();
        for (let y = 0; y <= H; y += 4) x.lineTo((i / 6) * W + Math.sin((y / H) * 6) * H * 0.2, y);
        for (let y = H; y >= 0; y -= 4) x.lineTo((i / 6) * W + W / 12 + Math.sin((y / H) * 6) * H * 0.2, y);
        x.fill();
      }
      break;
    case 'melon':
      for (let i = 0; i < 9; i++) {
        x.fillStyle = B2;
        x.beginPath();
        for (let y = 0; y <= H; y += 6) x.lineTo((i / 9) * W + Math.sin(y * 0.4 + i) * 4, y);
        for (let y = H; y >= 0; y -= 6) x.lineTo((i / 9) * W + W / 22 + Math.sin(y * 0.5 + i) * 4, y);
        x.fill();
      }
      break;
    case 'face':
      for (const X of [W * 0.25, W * 0.75]) {
        x.fillStyle = B2;
        for (const s of [-1, 1]) {
          x.beginPath();
          x.ellipse(X + s * H * 0.12, H * 0.42, H * 0.045, H * 0.07, 0, 0, 7);
          x.fill();
        }
        x.lineWidth = H * 0.035;
        x.strokeStyle = B2;
        x.beginPath();
        x.arc(X, H * 0.5, H * 0.15, 0.3, Math.PI - 0.3);
        x.stroke();
        x.fillStyle = C2;
        for (const s of [-1, 1]) {
          x.beginPath();
          x.ellipse(X + s * H * 0.23, H * 0.54, H * 0.05, H * 0.035, 0, 0, 7);
          x.fill();
        }
      }
      break;
    case 'moon':
      for (let i = 0; i < 22; i++) {
        const X = ((i * 47) % 100) / 100;
        const Y = 0.12 + (((i * 31) % 77) / 77) * 0.76;
        const r = H * (0.03 + ((i * 13) % 7) * 0.012);
        x.fillStyle = B2;
        x.beginPath();
        x.arc(X * W, Y * H, r, 0, 7);
        x.fill();
        x.fillStyle = C2;
        x.beginPath();
        x.arc(X * W - r * 0.15, Y * H - r * 0.15, r * 0.6, 0, 7);
        x.fill();
      }
      break;
    case 'neon':
      x.lineWidth = H * 0.05;
      for (let i = 0; i < 4; i++) {
        x.strokeStyle = i % 2 ? B2 : C2;
        x.strokeRect((i / 4) * W + H * 0.08, H * 0.16, W / 4 - H * 0.16, H * 0.68);
      }
      x.fillStyle = B2;
      x.fillRect(0, H * 0.48, W, H * 0.04);
      break;
  }
  return c;
}

/* ------------------------------ uniformes ------------------------------ */
export interface UniDef extends Uniform {
  id: string;
  price: number;
}
const U = (id: string, a: string, b: string, pat: Uniform['pat'], price: number): UniDef => ({ id, a, b, pat, price });
export const UNIFORMS: UniDef[] = [
  U('faixa', '#e8384a', '#ffffff', 'sash', 0),
  U('argola', '#2f6ae0', '#ffd34a', 'hoops', 0),
  U('listra', '#2fa85a', '#ffffff', 'stripes', 0),
  U('liso', '#ff8a2a', '#3a2a6a', 'plain', 0),
  U('metade', '#7a3ae0', '#ff8ad0', 'half', 30),
  U('bolinha', '#ff6aa8', '#ffffff', 'dots', 30),
  U('zigue', '#1fb0c0', '#ffffff', 'zig', 45),
  U('xadrez', '#2a2a3a', '#ffffff', 'check', 45),
  U('onda', '#2a8ae0', '#a8f0ff', 'wave', 60),
  U('seta', '#c8283e', '#ffc83a', 'arrow', 60),
  U('astro', '#1e2a6a', '#ffd34a', 'star', 90),
  U('fogo', '#2a1a2a', '#ff7a2a', 'flame', 120),
  U('campeao', '#ffc83a', '#ffffff', 'star', 220),
];
export const uniById = (id: string): UniDef => UNIFORMS.find((u) => u.id === id) ?? UNIFORMS[0];

/* ------------------------------ times adversários ------------------------------ */
export interface TeamDef {
  id: string;
  /** nome próprio inventado */
  name: string;
  uni: Uniform;
  /** cores dos Bloops do time */
  cols: string[];
  head: string;
}
const T = (id: string, name: string, a: string, b: string, pat: Uniform['pat'], cols: string[], head = 'h_none'): TeamDef => ({ id, name, uni: { a, b, pat }, cols, head });
/** 5 adversários por divisão (6 divisões = 30 times) */
export const TEAMS: TeamDef[][] = [
  [T('gelatina', 'Gelatinas', '#48b86a', '#ffffff', 'dots', ['#8ae06a', '#ffd34a', '#ff9ad0']), T('chinelo', 'Chinelos', '#ff9a3a', '#3a6ae0', 'stripes', ['#ffb87a', '#8ad0f0', '#f0e06a']), T('cocada', 'Cocadas', '#ffffff', '#c8783a', 'hoops', ['#f0d0a0', '#c89060', '#fff0d8']), T('pipa', 'Pipas', '#3ab0e0', '#ff5a6a', 'arrow', ['#ff8a7a', '#7ac8f0', '#c8a0f0']), T('caramelo', 'Caramelos', '#c8843a', '#fff0c8', 'plain', ['#e8a860', '#d08a48', '#f8d8a0'])],
  [T('raio', 'Raios', '#ffd34a', '#3a3a5a', 'zig', ['#ffe06a', '#f0a83a', '#8a9af0']), T('jaca', 'Jacas', '#7ab83a', '#ffe08a', 'check', ['#a8d85a', '#e8e06a', '#6ab87a']), T('foguinho', 'Foguinhos', '#e8483a', '#ffc83a', 'flame', ['#ff8a5a', '#ffb43a', '#f06a7a']), T('polvo', 'Polvos', '#b04ae0', '#8af0e0', 'dots', ['#c88af0', '#ff9ac8', '#7ae0d8']), T('marola', 'Marolas', '#2a7ae0', '#ffffff', 'wave', ['#7ac0f8', '#a8e8f0', '#f8e0a8'])],
  [T('engrena', 'Engrenagens', '#6a7488', '#ff9a3a', 'check', ['#a8b4c8', '#e8a86a', '#8a94b0']), T('trovoada', 'Trovoadas', '#3a3a8a', '#ffe05a', 'zig', ['#8a8af0', '#c8c8f8', '#ffe88a']), T('pimenta', 'Pimentas', '#d8283a', '#48b04a', 'sash', ['#ff6a5a', '#f0483e', '#8ad05a']), T('vagalume', 'Vagalumes', '#2a5a4a', '#d8ff5a', 'dots', ['#c8f06a', '#8ae0a8', '#f8f8a8']), T('metropole', 'Metrópoles', '#4a4a5a', '#5ae0f0', 'stripes', ['#a0a8c0', '#6ac8e0', '#d8a0c8'])],
  [T('cometa', 'Cometas', '#1e2a7a', '#8ae8ff', 'arrow', ['#8ab8ff', '#ffffff', '#c8a8ff']), T('lava', 'Lavas', '#3a1a1a', '#ff6a1e', 'flame', ['#ff7a4a', '#e8a03a', '#c8483a']), T('muralha', 'Muralhas', '#8a7a68', '#ffffff', 'half', ['#c8b8a0', '#a89880', '#e8dcc8']), T('sereia', 'Sereias', '#1fb0a8', '#ff9ad8', 'wave', ['#7af0d8', '#ffb0d8', '#a8c8ff']), T('acucar', 'Açucarados', '#ff7ab8', '#fff0a8', 'hoops', ['#ffa8d0', '#fff0c8', '#b8e8ff'])],
  [T('imperio', 'Império', '#6a1a3a', '#ffd34a', 'sash', ['#f0c86a', '#d87a8a', '#f8e8c8']), T('gelo', 'Geleiras', '#a8e0f8', '#2a5ac8', 'zig', ['#d8f4ff', '#8ac8f8', '#ffffff']), T('cogumelo', 'Cogumelos', '#a83ad8', '#5af0a8', 'dots', ['#d89af8', '#8af0b8', '#ff8a8a']), T('fossil', 'Fósseis', '#d8c8a0', '#5a4a3a', 'stripes', ['#e8d8b0', '#b8a880', '#8a9a7a']), T('capitao', 'Capitães', '#1a3a6a', '#ffffff', 'arrow', ['#7aa8e0', '#f8c8a0', '#ffffff'])],
  [T('orbita', 'Órbitas', '#12143a', '#3af0ff', 'star', ['#6ae8ff', '#a8a8ff', '#ffffff']), T('nuvem', 'Nuvens', '#ffffff', '#7ab8ff', 'wave', ['#ffffff', '#c8e4ff', '#ffd8f0']), T('dragao', 'Dragões', '#1a6a3a', '#ffb42a', 'flame', ['#6ae08a', '#ffd35a', '#48b0a0']), T('robo', 'Robotrons', '#5a6a8a', '#5affc8', 'check', ['#a8c0e0', '#78a0c0', '#8affd8']), T('lendarios', 'Lendários', '#ffc83a', '#5a1ab0', 'star', ['#ffe07a', '#b88aff', '#ff9a7a'])],
];
export const teamById = (id: string): TeamDef => TEAMS.flat().find((x) => x.id === id) ?? TEAMS[0][0];
export function teamSpec(tm: TeamDef, i: number): PaperSpec {
  const c = tm.cols[i % tm.cols.length];
  const eyes = ['e_cute', 'e_cute', 'e_cute'][i % 3];
  return npcSpec(c, tm.uni.a, { eyes, head: tm.head });
}

/* ------------------------------ divisões ------------------------------ */
export interface DivDef {
  id: string;
  color: string;
  /** nível dos adversários: primeiro ao último */
  lvl: [number, number];
}
export const DIVS: DivDef[] = [
  { id: 'varzea', color: '#7ac85a', lvl: [0.02, 0.14] },
  { id: 'bairro', color: '#3ab0d0', lvl: [0.14, 0.28] },
  { id: 'cidade', color: '#ff9a3a', lvl: [0.28, 0.42] },
  { id: 'estado', color: '#e8483e', lvl: [0.42, 0.56] },
  { id: 'pais', color: '#9a4ae0', lvl: [0.56, 0.7] },
  { id: 'mundo', color: '#ffc83a', lvl: [0.7, 0.88] },
];
export const divName = (i: number): string =>
  [t('volei.div.0', 'Várzea'), t('volei.div.1', 'Bairro'), t('volei.div.2', 'Cidade'), t('volei.div.3', 'Estado'), t('volei.div.4', 'País'), t('volei.div.5', 'Mundo')][Math.max(0, Math.min(5, i))];
/** dificuldade escolhida pela criança mexe no nível dos robôs do outro lado */
export const oppLevel = (base: number, diff: 0 | 1 | 2): number => Math.max(0, base * [0.55, 0.72, 1][diff] + [0, 0.02, 0.12][diff]);

/** Ajudantes: visual fixo (paleta própria) */
export const HELPERS: PaperSpec[] = [npcSpec('#7ad0ff', '#ffffff'), npcSpec('#ffd34a', '#ffffff'), npcSpec('#a8e07a', '#ffffff'), npcSpec('#ffa8d8', '#ffffff'), npcSpec('#ffb07a', '#ffffff')];
