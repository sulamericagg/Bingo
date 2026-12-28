/* ============================================================
 *  NOITES · quebra-cabeças do resgate — ponte para a biblioteca
 *  compartilhada de minijogos (src/minigames).
 *  Cada bebê tem um minijogo no baú da chave e outro no cadeado
 *  da jaula; a ordem é embaralhada pela semente do mundo, então
 *  os 8 resgates de uma partida não repetem o mesmo desafio.
 * ============================================================ */
import type { Diff } from '../../minigames';

/** baú da chave: achar, montar, consertar */
const CHEST = ['memoria', 'canos', 'luzes', 'pontos', 'esfregar', 'balanca', 'labirinto', 'sequencia'];
/** cadeado da jaula: destrancar */
const LOCK = ['chave', 'cofre', 'pinos', 'trilho', 'manivela', 'fios', 'aneis', 'engrenagens'];

function order(list: string[], seed: number): string[] {
  const a = list.slice();
  let s = seed >>> 0 || 1;
  for (let i = a.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/** qual minijogo cai no bebê `baby`, etapa 1 (baú) ou 2 (jaula) */
export function puzzleId(seed: number, baby: number, st: number): string {
  const l = order(st === 1 ? CHEST : LOCK, seed ^ (st * 0x5bd1e995));
  return l[baby % l.length];
}
/** abre o minijogo do baú da chave (st 1) ou do cadeado da jaula (st 2). true = resolveu */
export async function runPuzzle(host: HTMLElement, seed: number, baby: number, st: number, diff: number, say: (s: string) => void): Promise<boolean> {
  // a biblioteca só é baixada quando o primeiro quebra-cabeça abre (não pesa na entrada do jogo)
  const { openMinigame } = await import('../../minigames');
  const r = await openMinigame(puzzleId(seed, baby, st), { seed: (seed ^ Math.imul(baby + 1, 0x9e3779b1) ^ (st * 7919)) >>> 0, difficulty: diff as Diff, host, say });
  return r.ok;
}
/** fecha o quebra-cabeça aberto (quando o jogo sai da tela) */
export function closePuzzle(): void {
  (window as unknown as { __mg?: { close(): void } }).__mg?.close();
}
