/* No lugar de games/ouro/conteudo.ts: aqui o jogo é o completo, com o mapa do Brasil. */
import type { Conteudo } from '../../games/ouro/conteudo';
import { carrega } from '../carrega';

export const conteudo: Conteudo = { completo: true, mapa: () => import('../brasil/mapa'), tela: carrega };
