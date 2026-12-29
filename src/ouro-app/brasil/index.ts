/* ============================================================
 *  MAPA DO BRASIL — porta de entrada. `viagem(['livramento','rosario','santamaria'], 20)` devolve a
 *  estrada, a cara do lugar e o que vai na beira dela, prontos para o RoadWorld.
 * ============================================================ */
import { Look } from './bioma';
import { Estrada } from './estrada';
import { Lugares } from './lugares';
import { type Escala, Rota } from './rota';

export { cidade } from './dados';
export { caminho, type Escala, kmReal, MEIO, type Ponto, Rota } from './rota';
export { Gado } from './gado';
export { Acontece } from './acontece';

export interface Viagem {
  rota: Rota;
  look: Look;
  road: Estrada;
  lugares: Lugares;
}
export function viagem(ids: string[], escala: Escala, s = 0, seed = 7): Viagem {
  const rota = new Rota(ids, escala);
  const look = new Look(rota);
  const road = new Estrada(rota, look, seed, s);
  look.road = road;
  return { rota, look, road, lugares: new Lugares(rota, road, look) };
}
