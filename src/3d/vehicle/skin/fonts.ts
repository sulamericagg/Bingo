/* ADESIVOS — letras: 12 fontes de licença aberta (SIL OFL 1.1, ver ASSETS-LICENSES.md), baixadas do próprio app só quando
 * alguém usa. Ordem fixa (vai no código); só cresce no fim. */
import { t } from '../../../i18n';

const U = (f: string, u: string) => ({ f, u });
/** [arquivo, nome da família, ajuste para todas parecerem do mesmo tamanho] */
export const FONTS = [
  { ...U('AdPlaca', new URL('./fonts/barlow-condensed.woff2', import.meta.url).href), w: 700, k: 1.1, nome: () => t('ouro.sk.f0', 'Placa') },
  { ...U('AdLaje', new URL('./fonts/alfa-slab-one.woff2', import.meta.url).href), w: 400, k: 0.94, nome: () => t('ouro.sk.f1', 'Para-choque') },
  { ...U('AdFilete', new URL('./fonts/lobster.woff2', import.meta.url).href), w: 400, k: 1.1, nome: () => t('ouro.sk.f2', 'Filete') },
  { ...U('AdGorda', new URL('./fonts/shrikhand.woff2', import.meta.url).href), w: 400, k: 1, nome: () => t('ouro.sk.f3', 'Gorducha') },
  { ...U('AdMao', new URL('./fonts/pacifico.woff2', import.meta.url).href), w: 400, k: 0.95, nome: () => t('ouro.sk.f4', 'À mão') },
  { ...U('AdOeste', new URL('./fonts/rye.woff2', import.meta.url).href), w: 400, k: 0.95, nome: () => t('ouro.sk.f5', 'Rodeio') },
  { ...U('AdLetreiro', new URL('./fonts/bungee.woff2', import.meta.url).href), w: 400, k: 0.95, nome: () => t('ouro.sk.f6', 'Letreiro') },
  { ...U('AdEstencil', new URL('./fonts/black-ops-one.woff2', import.meta.url).href), w: 400, k: 1, nome: () => t('ouro.sk.f7', 'Estêncil') },
  { ...U('AdCorrida', new URL('./fonts/racing-sans-one.woff2', import.meta.url).href), w: 400, k: 1.1, nome: () => t('ouro.sk.f8', 'Corrida') },
  { ...U('AdCartaz', new URL('./fonts/anton.woff2', import.meta.url).href), w: 400, k: 0.92, nome: () => t('ouro.sk.f9', 'Cartaz') },
  { ...U('AdNeon', new URL('./fonts/monoton.woff2', import.meta.url).href), w: 400, k: 0.95, nome: () => t('ouro.sk.f10', 'Neon') },
  { ...U('AdPincel', new URL('./fonts/knewave.woff2', import.meta.url).href), w: 400, k: 0.98, nome: () => t('ouro.sk.f11', 'Pincel') },
];
const state = new Map<number, true | Promise<void>>();
export const fontReady = (i: number): boolean => state.get(i) === true;
/** nulo = já está pronta. Se o arquivo falhar, a letra comum do aparelho entra no lugar */
export function loadFont(i: number): Promise<void> | null {
  const s = state.get(i);
  if (s === true) return null;
  if (s) return s;
  const f = FONTS[i];
  const p = new FontFace(f.f, `url(${f.u})`, { weight: String(f.w) })
    .load()
    .then((q) => void document.fonts.add(q))
    .catch(() => {})
    .then(() => void state.set(i, true));
  state.set(i, p);
  return p;
}
export const cssFont = (i: number, px: number): string => `${FONTS[i].w} ${px * FONTS[i].k}px ${FONTS[i].f}, 'Arial Black', Arial, sans-serif`;
