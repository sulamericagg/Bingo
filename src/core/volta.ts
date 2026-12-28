/* ============================================================
 *  VOLTAR PARA O MESMO LUGAR.
 *  Botão do meio, ligação, tela apagada: o Android pode matar o app ou jogar fora o contexto 3D.
 *  Ao sair com uma partida aberta guardamos qual era o jogo; na volta o hub reabre esse jogo sem a
 *  abertura e a tela de início continua sozinha o save selecionado (src/ui/startmenu).
 * ============================================================ */
const KEY = 'bw-volta';
const MAX_MS = 6 * 3600_000;

let pending: string | null = null;

/** o app foi para o fundo com este jogo em andamento (null = não há partida para onde voltar) */
export function markLeaving(game: string | null): void {
  try {
    if (game) localStorage.setItem(KEY, JSON.stringify({ g: game, at: Date.now() }));
    else localStorage.removeItem(KEY);
  } catch {
    /* sem storage */
  }
}

/** ao abrir o app: o jogo que estava em andamento quando ele foi morto. Lê uma vez só (se travar ao voltar, não repete). */
export function takeLeft(): string | null {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || 'null') as { g?: unknown; at?: unknown } | null;
    localStorage.removeItem(KEY);
    if (o && typeof o.g === 'string' && typeof o.at === 'number' && Date.now() - o.at < MAX_MS) return o.g;
  } catch {
    /* sem storage */
  }
  return null;
}

/** o próximo menu deste jogo continua o save sozinho */
export function askContinue(game: string | null): void {
  pending = game;
}
export const willContinue = (game: string): boolean => pending === game;
