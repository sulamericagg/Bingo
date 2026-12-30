/* No lugar de games/ouro/conteudo.ts: aqui o jogo é o completo, com o mapa do Brasil. */
import type { Conteudo } from '../../games/ouro/conteudo';
import { carrega } from '../carrega';
import { abreComboio, sinal } from '../comboio';
import { abreServidores, onde, servidor } from '../praca';
import { visitante } from '../servidor';

export const conteudo: Conteudo = { completo: true, mapa: () => import('../brasil/mapa'), tela: carrega, sala: '/ouro/rota/', eu: visitante, sinal, aberto: () => servidor() > 0, entra: abreServidores, chama: abreComboio, onde };
