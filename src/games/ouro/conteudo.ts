/* OURO TRUCK — QUANTO CONTEÚDO VAI. São dois aplicativos com o mesmo jogo:
 *    dentro do Bloop World: demonstração (este arquivo)
 *    aplicativo próprio:    completo (src/ouro-app/troca/conteudo.ts entra no lugar deste, no build com APP=ouro)
 * O que é só do completo mora em src/ouro-app e nunca é importado daqui: o build do Bloop World falha se entrar. */
import type { Mapa } from './mapa';

export interface Conteudo {
  completo: boolean;
  /** mapa grande, carregado sob demanda; nulo = as cidades e a estrada de freight.ts */
  mapa: null | (() => Promise<{ mapa: Mapa }>);
  /** comboio: caminho da sala no servidor, quem sou eu nela e o selo do canto; sem isto, os do Bloop World */
  sala?: string;
  eu?: (sala: string) => Promise<{ id: string; name: string; skin: string }>;
  /** está num servidor aberto: aparecem a página Online e a sala de espera dos fretes de comboio */
  aberto?: () => boolean;
  /** janela para escolher o servidor; `entrou` roda quando a pessoa está dentro. Sem isto não há aba Online */
  entra?: (host: HTMLElement, firma: string, entrou: () => void) => void;
  /** janela de chamar amigos pelo código */
  chama?: (host: HTMLElement, firma: string) => void;
  /** nome do servidor em que está */
  onde?: () => string;
  sinal?: (gente: number, max: number, ms: number) => void;
  /** tela de entrada na estrada própria; sem isto, a de sempre (caminhão e barra) */
  tela?: (host: HTMLElement) => { set(k: number): void; open(): void };
}
export const conteudo: Conteudo = { completo: false, mapa: null };
