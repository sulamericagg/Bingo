/* ============================================================
 *  CIDADE — o resto da cidade: quarteirões de prédios até a névoa, na mesma malha de ruas do miolo
 *  (as ruas seguem retas até sumir), com recuos, caixas d'água, antenas, empenas e torres ao fundo.
 *  As janelas saem do material (KS.far), então cada prédio custa poucos triângulos. Uma malha só.
 * ============================================================ */
import { KS, S } from '../break/mat';
import { rnd, tone } from '../model/build';
import type { Mb } from '../model/mb';
import type { Quadra } from './ground';

const PAREDE = [0xb9a78a, 0x94695a, 0xc8c0b0, 0x8f9aa0, 0xd0b58a, 0x87614f, 0xa9aca4, 0xb0907a, 0x7f8c94, 0xd8cdb8];
/** prédio com frente para os quatro lados; pé no nível da calçada */
export function predioLonge(b: Mb, x0: number, z0: number, x1: number, z1: number, h: number, s: number): void {
  const w = x1 - x0;
  const d = z1 - z0;
  const x = (x0 + x1) / 2;
  const z = (z0 + z1) / 2;
  const alto = h > 26;
  const k = alto ? (rnd(s + 3) > 0.45 ? 1 : 0.5) : rnd(s + 3) > 0.75 ? 0.5 : 0;
  const cor = tone(k === 1 ? [0x5b6f7c, 0x6a7a80, 0x4e6670, 0x7a8288][Math.floor(rnd(s + 5) * 4)] : PAREDE[Math.floor(rnd(s + 5) * PAREDE.length)], 0.85 + 0.25 * rnd(s + 6));
  const corpo = (cx: number, cz: number, cw: number, cd: number, y0: number, y1: number, c = cor) => b.use(KS.far(k), c).box(cw, y1 - y0, cd, cx, (y0 + y1) / 2, cz, 0);
  if (alto) {
    // embasamento, torre recuada e coroamento
    corpo(x, z, w, d, 0.1, 8, tone(cor, 0.8));
    const q = 0.78 - 0.1 * rnd(s + 8);
    corpo(x, z, w * q, d * q, 8, h);
    if (rnd(s + 9) > 0.4) corpo(x, z, w * q * 0.62, d * q * 0.62, h, h + 5);
    b.use(S.concrete, tone(cor, 0.7)).box(w * q + 0.4, 0.8, d * q + 0.4, x, h + 0.2, z, 0);
    b.use(S.concrete, 0x8d8a83).box(w + 0.3, 0.6, d + 0.3, x, 8.1, z, 0);
    if (rnd(s + 10) > 0.5) b.use(S.steel, 0x9aa0a4).box(0.18, 9, 0.18, x, h + 8, z, 0);
    return;
  }
  corpo(x, z, w, d, 0.1, h);
  b.use(S.concrete, tone(cor, 1.18)).box(w + 0.5, 0.4, d + 0.5, x, h - 0.1, z, 0);
  b.use(S.concrete, 0x77736b).box(w - 0.4, 0.3, d - 0.4, x, h + 0.02, z, 0);
  // térreo de lojas: faixa escura de vitrine e toldos
  b.use(KS.far(1), tone(cor, 1.12)).box(w + 0.03, 2.3, d + 0.03, x, 1.55, z, 0);
  b.use([0.9, 0, 0, 0], [0x4c6b5a, 0x8a5247, 0x55607c, 0xa57a58, 0x745561][Math.floor(rnd(s + 11) * 5)]).box(w * 0.92, 0.16, d + 1.7, x, 2.95, z, 0).box(w + 1.7, 0.16, d * 0.92, x, 2.95, z, 0);
  const t = rnd(s + 12);
  if (t > 0.35) {
    b.use([0.93, 0, 0, 0], tone(cor, 1.05)).box(w * 0.32, 2.3, d * 0.3, x + w * 0.2, h + 1.2, z - d * 0.15, 0);
    b.use([0.5, 0, 0, 0], t > 0.7 ? 0x5f7687 : 0x9a9388).cyl(0.95, 1.7, 'y', x - w * 0.22, h + 1.1, z + d * 0.2, 14, 0);
  }
}
/** quarteirões além do miolo: passo da malha, meia-quadra, quantos anéis */
export function longe(b: Mb, passo: number, meia: number, aneis: number, seed: number): Quadra[] {
  const qs: Quadra[] = [];
  for (let i = -aneis; i <= aneis; i++)
    for (let j = -aneis; j <= aneis; j++) {
      const an = Math.max(Math.abs(i), Math.abs(j));
      if (an < 2) continue;
      const cx = i * passo;
      const cz = j * passo;
      const s = seed + i * 31 + j * 57;
      qs.push({ x0: cx - meia, z0: cz - meia, x1: cx + meia, z1: cz + meia, longe: true });
      const m = meia - 2.1;
      const alt = (k: number) => {
        const t = rnd(s + k * 17);
        // perto: 4 a 6 andares; longe: cada vez mais alto, com torres soltas
        return 10 + t * 8 + Math.max(0, an - 2) * (3 + 7 * rnd(s + k + 2)) + (t > 0.78 ? 14 + an * 5 : 0);
      };
      if (rnd(s) > 0.55) {
        const c = (rnd(s + 1) - 0.5) * m * 0.5;
        predioLonge(b, cx - m, cz - m, cx + c, cz + m, alt(0), s);
        predioLonge(b, cx + c, cz - m, cx + m, cz + m, alt(1), s + 7);
      } else {
        const c = (rnd(s + 1) - 0.5) * m * 0.5;
        predioLonge(b, cx - m, cz - m, cx + m, cz + c, alt(0), s);
        predioLonge(b, cx - m, cz + c, cx + m, cz + m, alt(1), s + 7);
      }
    }
  return qs;
}
