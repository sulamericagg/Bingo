/* No lugar de games/ouro/conteudo.ts: aqui o jogo é o completo, com o mapa do Brasil. */
import type { Conteudo } from '../../games/ouro/conteudo';
export const conteudo: Conteudo = { completo: true, mapa: () => import('../brasil/mapa') };
