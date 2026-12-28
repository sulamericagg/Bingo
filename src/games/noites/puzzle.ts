/* ============================================================
 *  NOITES · quebra-cabeças do resgate — ponte para a biblioteca
 *  compartilhada de minijogos (src/minigames).
 * ============================================================ */

/** abre o minijogo do baú da chave (st 1) ou do cadeado da jaula (st 2). true = resolveu */
export async function runPuzzle(_host: HTMLElement, _seed: number, _baby: number, _st: number, _diff: number, _say: (s: string) => void): Promise<boolean> {
  // PROVISÓRIO: a biblioteca src/minigames entra no próximo commit
  await new Promise((r) => setTimeout(r, 250));
  return true;
}
