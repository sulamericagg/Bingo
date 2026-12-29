/* ============================================================
 *  MAPA DO BRASIL — porta de entrada. `viagem(['livramento','rosario','santamaria'], 20)` devolve a
 *  estrada, a cara do lugar e o que vai na beira dela, prontos para o RoadWorld.
 * ============================================================ */
import { CORES } from '../../3d/road/cars';
import { Look } from './bioma';
import { Estrada } from './estrada';
import { Lugares } from './lugares';
import { type Escala, Rota } from './rota';

export { cidade } from './dados';
export { caminho, type Escala, kmReal, MEIO, type Ponto, Rota } from './rota';
export { Gado } from './gado';

/** carro de estrada em cor apagada: chamativo prende o olho e entrega o que é cenário */
const APAGADAS = [0xb9b7b0, 0x4a4e52, 0x8f9496, 0x5b3a36, 0x3b4a58, 0xc9c5ba, 0x2c2f32, 0x6e6a5e, 0x7d8a8c, 0x46503f, 0xa39a86];
export interface Viagem {
  rota: Rota;
  look: Look;
  road: Estrada;
  lugares: Lugares;
}
export function viagem(ids: string[], escala: Escala, s = 0, seed = 7): Viagem {
  CORES.lista = APAGADAS;
  const rota = new Rota(ids, escala);
  const look = new Look(rota);
  const road = new Estrada(rota, look, seed, s);
  look.road = road;
  return { rota, look, road, lugares: new Lugares(rota, road, look) };
}
