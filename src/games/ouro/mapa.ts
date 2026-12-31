/* OURO TRUCK — ENCAIXE DE UM MAPA GRANDE. O jogo só conhece este formato; quem traz o mapa é conteudo.ts (nulo na
 * demonstração). Sem mapa, valem as cidades de freight.ts e a estrada de route.ts. */
import type { Job } from './freight';

export interface Mapa {
  /** x, y = longitude e latitude */
  cidades: { nome: string; uf: string; x?: number; y?: number }[];
  /** região da cidade: entre regiões diferentes ainda não há estrada aberta */
  regiao?(i: number): number;
  /** trechos de apresentação: o frete que leva à outra região sai de um deles */
  vitrine?: [number, number][];
  /** quilômetros de estrada entre duas cidades */
  km(a: number, b: number): number;
  /** km do papel → km dirigidos */
  dirige(km: number): number;
  /** abre a viagem: um Trajeto (trajeto.ts) */
  abre(job: Job, s: number): unknown;
}
let atual: Mapa | null = null;
export const mapa = (): Mapa | null => atual;
export const usaMapa = (m: Mapa | null): void => void (atual = m);
