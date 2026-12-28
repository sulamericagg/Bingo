/**
 * MODO TESTE (só nos APKs que o dono testa): dinheiro que não acaba, para ver tudo sem juntar moeda.
 * Liga no build com `BLOOP_TESTE=1 npx vite build`. Sem isso `__TESTE__` é false e nada daqui vai para o jogo.
 */
export const TESTE: boolean = typeof __TESTE__ !== 'undefined' && __TESTE__;
/** moedas e gemas do hub */
export const RICO = 9_999_999;
/** dinheiro dentro de cada jogo */
export const RICO_JOGO = 5_000_000;
export function rico(n: number): number {
  return TESTE ? Math.max(n, RICO_JOGO) : n;
}
