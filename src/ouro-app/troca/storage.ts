/* No lugar de core/storage.ts: o aplicativo guarda só os ajustes. As três transportadoras ficam em games/ouro/save.ts.
 * Campo que o jogo ou o som passarem a ler de `save` tem de entrar aqui: o build confere (scripts/ouro-app/vite.ts). */
import type { SaveData } from '../../core/storage';

const KEY = 'ouro-ajustes';
type Ajustes = Pick<SaveData, 'sound' | 'music' | 'haptics' | 'lowFx' | 'coins'>;
const load = (): Ajustes => {
  const d: Ajustes = { sound: true, music: true, haptics: true, lowFx: false, coins: 0 };
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Ajustes>;
    for (const k of ['sound', 'music', 'haptics', 'lowFx'] as const) if (typeof o?.[k] === 'boolean') d[k] = o[k]!;
  } catch {
    /* estragado ou sem armazenamento: usa o padrão */
  }
  return d;
};
export const save: Ajustes = load();
export function persistNow(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* sem espaço */
  }
}
export const persist = persistNow;
/** dia local como número */
export const dayNumber = (d = new Date()): number => Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
