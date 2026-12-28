/* ============================================================
 *  NATUREZA — nível de qualidade em vigor. O material da natureza é criado em
 *  dezenas de lugares sem receber o nível; aqui fica a resposta única:
 *  o que o jogo mandou (setNatureTier) ou o detectado para o aparelho.
 * ============================================================ */
import { detectInitialTier, loadMode, type Tier } from '../../core/quality';

let forced: Tier | null = null;
/** o jogo já sabe o nível: vale para tudo que for criado daqui em diante */
export function setNatureTier(t: Tier | null): void {
  forced = t;
}
export function natureTier(): Tier {
  if (forced !== null) return forced;
  try {
    const m = loadMode();
    return m === 'auto' ? detectInitialTier() : m;
  } catch {
    return 2;
  }
}
