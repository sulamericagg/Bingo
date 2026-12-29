/* ============================================================
 *  PASSOS — pisadas gravadas por piso, mais nado e queda (banco 'passos').
 *  Todo jogo toca daqui: FpSteps/stepSound (src/3d/fpkit/steps.ts) ou o som de passo do seu próprio pacote,
 *  que aponta para a mesma gravação com `rec`. As receitas abaixo só entram se o arquivo não carregar.
 * ============================================================ */
import { definePack, preloadPack, type SoundDef } from '../sound';
import { S, grains, noise, thump, tone, type V } from './lib';

/** batida (Hz, ganho, duração) · arrasto (Hz, Q, ganho, duração) · grãos (quantos, Hz, ganho) */
type Voz = [f: number, a: number, d: number, n: number, q: number, g: number, t: number, k?: [number, number, number]];
const V0: Record<string, Voz> = {
  dirt: [78, 0.3, 0.09, 520, 0.7, 0.2, 0.09, [1, 2100, 0.03]],
  grass: [70, 0.18, 0.08, 3100, 0.6, 0.11, 0.15, [3, 5200, 0.025]],
  leaves: [66, 0.16, 0.08, 2600, 0.7, 0.14, 0.18, [6, 4200, 0.05]],
  sand: [62, 0.16, 0.08, 1700, 0.5, 0.17, 0.17],
  mud: [58, 0.3, 0.13, 380, 2.4, 0.34, 0.16, [2, 900, 0.06]],
  stone: [150, 0.2, 0.045, 2300, 1.1, 0.17, 0.05, [1, 3600, 0.05]],
  gravel: [84, 0.2, 0.07, 2700, 0.8, 0.2, 0.13, [4, 3900, 0.06]],
  wood: [128, 0.42, 0.12, 700, 3, 0.16, 0.07, [1, 1250, 0.05]],
  metal: [210, 0.22, 0.2, 1900, 7, 0.14, 0.18, [1, 3300, 0.05]],
  water: [66, 0.14, 0.12, 850, 0.6, 0.32, 0.24, [5, 1500, 0.07]],
  tile: [170, 0.18, 0.04, 3000, 1.2, 0.12, 0.04],
  carpet: [72, 0.2, 0.08, 420, 0.6, 0.09, 0.08],
  snow: [60, 0.14, 0.1, 1300, 1.6, 0.22, 0.2, [3, 2600, 0.03]],
  swim: [60, 0.1, 0.2, 700, 0.6, 0.3, 0.6, [7, 1300, 0.05]],
};
const voz =
  ([f, a, d, n, q, g, t, k]: Voz) =>
  (v: V): void => {
    tone(v, { f: f * 1.5, f2: f * 0.7, dur: d, vol: a });
    noise(v, { dur: t, vol: g, f: n, q, a: Math.min(0.02, t * 0.2) });
    if (k) grains(v, { n: k[0], span: t, dur: 0.035, vol: k[2], f: [k[1] * 0.85, k[1] * 1.15], q: 5, delay: 0.01 });
  };

const sounds: Record<string, SoundDef> = {};
for (const [id, z] of Object.entries(V0))
  sounds[id] = S(voz(z), Math.max(0.12, z[2], z[6] + 0.05), { rec: `passos.${id}`, variants: 4, pitch: id === 'swim' ? 90 : 70, gj: 2, max: 4, db: id === 'swim' ? -5 : id === 'carpet' || id === 'grass' ? -9 : -6, cool: 0.06 });
sounds.fall = S((v) => thump(v, { f: 70, dur: 0.2, vol: 0.5 }), 0.25, { rec: 'passos.fall', pitch: 60, max: 2, db: -4 });

definePack({ id: 'passos', name: 'Passos (todos os jogos)', theme: null, sounds });

/** busca as gravações antes do primeiro passo (chame ao abrir um jogo em que se anda) */
export const aquecePassos = (): void => void preloadPack('passos');
