/* No lugar de games/ouro/conteudo.ts: aqui o jogo é o completo, com o mapa do Brasil. */
import type { Conteudo } from '../../games/ouro/conteudo';
import { carrega } from '../carrega';
import { sinal } from '../comboio';
import { Conversa } from '../conversa';
import { temRede, visitante } from '../servidor';

export const conteudo: Conteudo = { completo: true, mapa: () => import('../brasil/mapa'), tela: carrega, sala: '/ouro/rota/', eu: visitante, sinal, papo: (s) => new Conversa(s), mural: (n) => `/ouro/mural/br${n}/`, juntos: temRede };
