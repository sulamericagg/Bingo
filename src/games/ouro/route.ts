/* OURO TRUCK — a rota de um frete: pátio e cidade de saída, posto, parada, cidade e pátio de chegada; limites por trecho. */
import { HALF, Road, type Stop } from '../../3d/road/road';

export const START = 34;
/** vaga i do pátio de saída (lado a lado, 4,7 m entre elas): cabem 6 conjuntos */
export const slotLat = (i: number): number => -(HALF + 7.5 + i * 4.7);
export function route(seed: number, km: number): Road {
  const L = Math.round(km * 1000);
  const stops: Stop[] = [
    { s: 40, kind: 'depot', side: -1, name: 0, half: 92, deep: 52 },
    { s: 255, kind: 'town', side: 1, name: 1, half: 95, deep: 14 },
  ];
  const bridges: number[] = [];
  // miolo: a cada ~1,3 km alguma coisa; ponte no meio dos intervalos
  const end = L - 560;
  const kinds: Stop['kind'][] = ['station', 'rest', 'town', 'station'];
  let i = 0;
  for (let s = 1150; s < end - 500; s += 1250 + ((seed + i * 377) % 300)) {
    const kind = kinds[(i + seed) % kinds.length];
    stops.push({ s, kind, side: -1, name: i + 2, half: kind === 'town' ? 80 : kind === 'station' ? 62 : 50, deep: kind === 'town' ? 14 : 32 });
    if (s + 760 < end - 200) bridges.push(s + 560);
    i++;
  }
  stops.push({ s: L - 300, kind: 'town', side: -1, name: 5, half: 95, deep: 14 }, { s: L, kind: 'dest', side: -1, name: 0, half: 104, deep: 42 });
  return new Road(seed, km, { stops, bridges, radius: 190, after: 900 });
}
/** limite do trecho (km/h): pátio 30, cidade 50, aberto 80, curva forte 60 */
export function limitAt(road: Road, s: number): number {
  for (const st of road.stops) {
    const h = st.half ?? 45;
    const d = Math.abs(s - st.s);
    if ((st.kind === 'depot' || st.kind === 'dest') && d < h) return 40;
    if (st.kind === 'town' && d < h + 40) return 50;
  }
  return 80;
}
