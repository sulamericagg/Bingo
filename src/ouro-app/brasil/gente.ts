/* ============================================================
 *  GENTE DE BEIRA DE ESTRADA — peão, romeiro, feirante, trabalhador da obra: figuras para ver de 8 m para lá.
 *  Uma função que desenha a pessoa dentro de qualquer peça (`geom`), com braço e perna na posição pedida.
 *  Pé no chão em y 0, de frente para +z, 1,72 m. As pessoas de perto (motorista) são de src/3d/people.
 * ============================================================ */
import type { Surf } from '../../3d/model/mats';
import { type Mb, mix, type P3 } from '../../3d/model/mb';
import { molda } from './molde';

export interface Gente {
  camisa: number;
  calca: number;
  pele?: number;
  cabelo?: number;
  /** cabelo comprido preso atrás */
  mulher?: boolean;
  chapeu?: 'palha' | 'bone' | 'capacete' | 'lenco';
  corChapeu?: number;
  /** colete de sinalização */
  colete?: boolean;
  saia?: boolean;
  /** 1 = 1,72 m */
  alt?: number;
  /** fase do passo 0..1 (sem isto, parado) */
  passo?: number;
  /** mãos: esquerda (+x) e direita (−x) */
  maoE?: P3;
  maoD?: P3;
  /** os braços vêm de fora (bandeira.ts) */
  semBraco?: boolean;
  /** montado: pernas abertas para os lados da sela */
  montado?: boolean;
  /** no banco: quadril em 0,93, joelho para a frente */
  sentado?: boolean;
  /** atrás do vidro: bem menos pontos */
  leve?: boolean;
  /** inclina o corpo para a frente (rad) */
  curva?: number;
}
const PANO: Surf = [0.94, 0, 0, 0];
const PELE: Surf = [0.62, 0, 0, 0];
export const PELES = [0x8a5a3c, 0xa8734f, 0x6b4430, 0xc09070, 0x553626];
const CAMISAS = [0xb9b3a4, 0x6f8494, 0x8d5a4a, 0x59694f, 0xc7bda6, 0x4c5a6b, 0x9a8259, 0x7c4f56, 0xd2ccc0];
const CALCAS = [0x3f4a58, 0x55504a, 0x6b6050, 0x2f3338, 0x7a7060];
/** alguém sorteado: mesma semente, mesma pessoa */
export function alguem(R: () => number, o: Partial<Gente> = {}): Gente {
  const pick = <T>(l: T[]) => l[Math.floor(R() * l.length)];
  const saia = R() < 0.3;
  return { camisa: pick(CAMISAS), calca: pick(CALCAS), pele: pick(PELES), cabelo: pick([0x1d1714, 0x2b1f18, 0x55504c]), chapeu: R() < 0.45 ? pick(['palha', 'bone', 'palha'] as const) : undefined, saia, alt: saia ? 0.93 + R() * 0.05 : 0.96 + R() * 0.1, ...o };
}
export function pessoa(b: Mb, g: Gente): void {
  // gente de verdade, do elenco; o resto da função é só a silhueta de longe
  if (molda(b, g)) return;
  const k = g.alt ?? 1;
  const cur = g.curva ?? 0;
  const pele = g.pele ?? PELES[1];
  const P = (x: number, y: number, z: number): P3 => {
    // dobra na cintura
    const d = Math.max(0, y - 0.95);
    return [x * k, (y - d + d * Math.cos(cur)) * k, (z + d * Math.sin(cur)) * k];
  };
  const seg = b.far ? 4 : b.lo ? 5 : 8;
  // pernas
  const fase = g.passo ?? -1;
  for (const s of [1, -1]) {
    let pe: P3 = [s * 0.11, 0.08, 0];
    let jo: P3 = [s * 0.105, 0.5, 0.02];
    if (g.montado) {
      pe = [s * 0.42, 0.18, 0.08];
      jo = [s * 0.44, 0.58, 0.24];
    } else if (g.sentado) {
      pe = [s * 0.1, 0.5, 0.44];
      jo = [s * 0.1, 0.93, 0.42];
    } else if (fase >= 0) {
      const a = (fase + (s > 0 ? 0 : 0.5)) * Math.PI * 2;
      const z = Math.sin(a) * 0.3;
      const y = Math.max(0, Math.cos(a)) * 0.13;
      pe = [s * 0.1, 0.08 + y, z];
      jo = [s * 0.1, 0.5 + y * 0.35, z * 0.45 + 0.05 + y * 0.6];
    }
    b.use(PANO, g.calca);
    if (!g.saia || g.montado || g.sentado) b.tube([P(s * 0.09, 0.93, 0), P(...jo), P(pe[0], pe[1] + 0.05, pe[2])], 0.078 * k, seg, b.far ? 1 : 3);
    else b.use(PELE, pele).tube([P(s * 0.09, 0.6, 0), P(pe[0], pe[1] + 0.05, pe[2])], 0.05 * k, seg, 1);
    b.use([0.7, 0, 0.1, 0.4], 0x33281f).box(0.1 * k, 0.1 * k, 0.25 * k, pe[0] * k, (pe[1] - 0.03) * k, (pe[2] + 0.05) * k, 0.03);
  }
  if (g.saia && !g.montado && !g.sentado) b.use(PANO, g.calca).loft([ring(P, 0.3, 0.21, 0.2, 8), ring(P, 0.62, 0.17, 0.16, 8), ring(P, 0.98, 0.13, 0.1, 8)], 50, true);
  // tronco
  b.use(PANO, g.camisa).loft([ring(P, 0.86, 0.155, 0.105, 10), ring(P, 1.02, 0.15, 0.1, 10), ring(P, 1.22, 0.175, 0.115, 10), ring(P, 1.38, 0.185, 0.105, 10), ring(P, 1.47, 0.1, 0.07, 10)], 60, true);
  if (g.colete) {
    b.use([0.8, 0, 0, 0], 0xc2622a).loft([ring(P, 0.96, 0.168, 0.118, 10), ring(P, 1.22, 0.188, 0.128, 10), ring(P, 1.4, 0.19, 0.115, 10)], 60, false);
    b.use([0.3, 0.2, 0, 0], 0xd6d6bd).loft([ring(P, 1.1, 0.186, 0.131, 10), ring(P, 1.15, 0.19, 0.134, 10)], 60, false);
  }
  // braços
  for (const s of g.semBraco ? [] : [1, -1]) {
    const m = (s > 0 ? g.maoE : g.maoD) ?? [s * 0.27, 0.84, fase >= 0 ? -Math.sin((fase + (s > 0 ? 0 : 0.5)) * Math.PI * 2) * 0.22 : 0.05];
    const o: P3 = [s * 0.19, 1.4, 0];
    const solto = !((s > 0 ? g.maoE : g.maoD));
    const e: P3 = [mix(o[0], m[0], 0.5) + s * 0.05, mix(o[1], m[1], 0.5) - (solto ? 0 : 0.06), mix(o[2], m[2], 0.5) - (solto ? 0.05 : 0.04)];
    const w = solto ? P : (x: number, y: number, z: number): P3 => [x * k, y * k, z * k];
    b.use(PANO, g.camisa).tube([P(...o), w(...e)], 0.052 * k, seg, 1);
    b.use(PELE, pele).tube([w(...e), w(...m)], 0.037 * k, seg, 1).ball(0.05 * k, ...w(...m), 6);
  }
  // cabeça
  const h = P(0, 1.62, 0.02);
  b.use(PELE, pele).cyl(0.05 * k, 0.14 * k, 'y', h[0], h[1] - 0.15 * k, h[2] - 0.02, 6, 0.01).ball(0.105 * k, h[0], h[1], h[2], b.far ? 6 : 10, 0.86, 1.15, 0.98);
  if (!b.far) b.ball(0.02 * k, h[0], h[1] - 0.01, h[2] + 0.105 * k, 5);
  b.use(PANO, g.cabelo ?? 0x1d1714).ball(0.108 * k, h[0], h[1] + 0.028 * k, h[2] - 0.022 * k, b.far ? 6 : 9, 0.9, 1.06, 0.98);
  const y = h[1] + 0.055 * k;
  if (g.mulher) b.use(PANO, g.cabelo ?? 0x2b1f18).ball(0.05 * k, h[0], h[1] + 0.01, h[2] - 0.125 * k, 8, 1, 1, 0.9).ball(0.042 * k, h[0], h[1] - 0.09 * k, h[2] - 0.15 * k, 8, 0.8, 2.1, 0.8);
  if (g.chapeu === 'palha') b.use([0.95, 0, 0, 0], g.corChapeu ?? 0xb79a63).lathe([[0.235, 0.0], [0.225, 0.02], [0.105, 0.018], [0.098, 0.12], [0.06, 0.135], [0, 0.12]], 'y', h[0], y, h[2], b.far ? 8 : 16);
  if (g.chapeu === 'bone') b.use(PANO, g.corChapeu ?? 0x3d5168).ball(0.115 * k, h[0], y + 0.01, h[2] - 0.01, 8, 0.95, 0.75, 1).box(0.15 * k, 0.015, 0.12, h[0], y + 0.01, h[2] + 0.13 * k, 0.005);
  if (g.chapeu === 'capacete') b.use([0.4, 0, 0, 0], g.corChapeu ?? 0xc9a23a).ball(0.13 * k, h[0], y + 0.01, h[2], 10, 0.95, 0.85, 1.08).lathe([[0.165, 0], [0.12, 0.02]], 'y', h[0], y - 0.01, h[2] + 0.01, 12);
  if (g.chapeu === 'lenco') b.use(PANO, g.corChapeu ?? 0xd8d2c4).ball(0.118 * k, h[0], h[1] + 0.03, h[2] - 0.025, 9, 0.95, 1.1, 1);
}
function ring(P: (x: number, y: number, z: number) => P3, y: number, w: number, d: number, n: number): P3[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return P(Math.cos(a) * w, y, -Math.sin(a) * d);
  });
}
