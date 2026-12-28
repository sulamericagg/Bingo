/* OURO TRUCK — a rota de um frete: pátio e cidade de saída, posto, parada, cidade e pátio de chegada; limites por trecho. */
import { Road, type Stop } from '../../3d/road/road';

export const START = 34;
export function route(seed: number, km: number): Road {
  const L = Math.round(km * 1000);
  const stops: Stop[] = [
    { s: 20, kind: 'depot', side: 1, name: 0, half: 72, deep: 40 },
    { s: 235, kind: 'town', side: 1, name: 1, half: 95, deep: 14 },
  ];
  const bridges: number[] = [];
  // miolo: a cada ~1,3 km alguma coisa; ponte no meio dos intervalos
  const end = L - 520;
  const kinds: Stop['kind'][] = ['station', 'rest', 'town', 'station'];
  let i = 0;
  for (let s = 1150; s < end - 500; s += 1250 + ((seed + i * 377) % 300)) {
    const kind = kinds[(i + seed) % kinds.length];
    stops.push({ s, kind, side: (seed >> i) & 1 ? 1 : -1, name: i + 2, half: kind === 'town' ? 80 : 45, deep: kind === 'town' ? 14 : 22 });
    if (s + 760 < end - 200) bridges.push(s + 560);
    i++;
  }
  stops.push({ s: L - 260, kind: 'town', side: -1, name: 5, half: 95, deep: 14 }, { s: L, kind: 'dest', side: 1, name: 0, half: 72, deep: 40 });
  return new Road(seed, km, { stops, bridges, radius: 190 });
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
