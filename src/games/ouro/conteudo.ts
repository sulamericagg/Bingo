/* OURO TRUCK — QUANTO CONTEÚDO VAI. São dois aplicativos com o mesmo jogo:
 *    dentro do Bloop World: demonstração (este arquivo)
 *    aplicativo próprio:    completo (src/ouro-app/troca/conteudo.ts entra no lugar deste, no build com APP=ouro)
 * O que é só do completo mora em src/ouro-app e nunca é importado daqui: o build do Bloop World falha se entrar. */
import type { Drive } from './drive';
import type { Mapa } from './mapa';

/** a sala do comboio vista pela conversa (rádio, frases, texto, bloqueio) */
export interface Sala {
  readonly codigo: string;
  readonly eu: string;
  manda(e: Record<string, unknown> & { t: string }): void;
  nome(id: string): string;
  /** quem está e quem saiu há pouco */
  gente(): { id: string; nome: string; aqui: boolean }[];
  /** gente que não quero ver: o caminhão some também */
  esconde(ids: string[]): void;
}
export interface Papo {
  recebe(de: string, e: Record<string, unknown> & { t: string }): void;
  /** gente entrou, saiu, ou a rede voltou */
  mudou(voltei: boolean): void;
  /** a cada quadro: o caminhão (rádio da cabine) e se dá para escrever */
  quadro(d: Drive, parado: boolean): void;
  fim(): void;
}
export interface Conteudo {
  completo: boolean;
  /** mapa grande, carregado sob demanda; nulo = as cidades e a estrada de freight.ts */
  mapa: null | (() => Promise<{ mapa: Mapa }>);
  /** comboio: caminho da sala no servidor, quem sou eu nela e o selo do canto; sem isto, os do Bloop World */
  sala?: string;
  eu?: (sala: string) => Promise<{ id: string; name: string; skin: string; dev?: string }>;
  papo?: (s: Sala) => Papo;
  /** mural ao vivo com as cidades deste mapa; sem isto, o da demonstração */
  mural?: (cidades: number) => string;
  /** aba Online e sala de espera dos fretes de comboio: a estrada larga todos juntos */
  juntos?: () => boolean;
  sinal?: (gente: number, max: number, ms: number) => void;
  /** tela de entrada na estrada própria; sem isto, a de sempre (caminhão e barra) */
  tela?: (host: HTMLElement) => { set(k: number): void; open(): void };
}
export const conteudo: Conteudo = { completo: false, mapa: null };
