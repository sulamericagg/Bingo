/* o nível gráfico em uso (0 a 3), sem repetir a conta */
import { detectInitialTier, loadMode } from '../core/quality';
let n: number | null = null;
export function loadedTier(): number {
  if (n === null) {
    const m = loadMode();
    n = m === 'auto' ? detectInitialTier() : Number(m);
  }
  return n;
}
