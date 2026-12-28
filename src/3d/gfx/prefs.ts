/* ============================================================
 *  gfx/prefs — preferências do jogador para os efeitos.
 *  Sem dependência de three: os Ajustes do hub importam daqui.
 * ============================================================ */
const MB_KEY = 'bo-motionblur';
/** Chave "Desfoque de movimento" dos Ajustes (padrão ligado; só vale em níveis que têm o efeito). */
export function motionBlurPref(): boolean {
  try {
    return localStorage.getItem(MB_KEY) !== '0';
  } catch {
    return true;
  }
}
export function setMotionBlurPref(on: boolean): void {
  try {
    localStorage.setItem(MB_KEY, on ? '1' : '0');
  } catch {
    /* storage indisponível */
  }
  for (const f of mbListeners) f(on);
}
const mbListeners = new Set<(on: boolean) => void>();
/** avisa quando a chave muda (devolve a função que cancela) */
export function onMotionBlurPref(f: (on: boolean) => void): () => void {
  mbListeners.add(f);
  return () => mbListeners.delete(f);
}
