/* ============================================================
 *  MAPA DO BRASIL — leitura do arquivo compacto (dados/rede.json), feito uma vez por scripts/brasil.
 *  Rodovias: © colaboradores do OpenStreetMap, ODbL 1.0. Altitude: Terrain Tiles. Divisas: Natural Earth.
 * ============================================================ */
import raw from './dados/rede.json';

export type Bio = 'pampa' | 'araucaria' | 'mata' | 'cerrado' | 'pantanal' | 'caatinga' | 'cocais' | 'amazonia' | 'lavrado' | 'restinga';
export interface Cidade {
  id: string;
  nome: string;
  uf: string;
  lon: number;
  lat: number;
}
interface Bruto {
  a: string;
  b: string;
  m: number;
  n: number;
  xy: string;
  z: string;
  lado: string;
  br: [number, string, number][];
  pontes: [number, number, string][];
  piso: [number, number][];
  /** cidade na frente da qual a rodovia passa: [m, nome, lado, distância, população] */
  cid: [number, string, number, number, number][];
  ped: number[];
  uf: [number, string][];
  bio: [number, Bio][];
}
/** um trecho entre duas cidades da rede, no sentido a → b */
export interface Trecho extends Omit<Bruto, 'xy' | 'z' | 'lado'> {
  lon: Float64Array;
  lat: Float64Array;
  /** altitude da pista a cada 250 m (m) */
  z: Float32Array;
  /** altura do terreno em relação à pista a cada 1 km: [+1500, +450, −450, −1500] m de lado (+ = esquerda), em 3 m */
  lado: Int8Array;
}
const D = raw as unknown as { cidades: [string, string, string, number, number][]; balsas: [string, string, number][]; trechos: Bruto[]; uf: Record<string, string[]> };

const bytes = (b: string): Uint8Array => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
/** números de tamanho variável, com sinal, em diferença do anterior (cada trecho começa do zero) */
function soma(b: Uint8Array, from: number, n: number, k: number, out: Float64Array | Float32Array): number {
  let p = from;
  let v = 0;
  for (let i = 0; i < n; i++) {
    let x = 0;
    let m = 1;
    for (;;) {
      const c = b[p++];
      x += (c & 127) * m;
      if (c < 128) break;
      m *= 128;
    }
    v += x % 2 ? -(x + 1) / 2 : x / 2;
    out[i] = v * k;
  }
  return p;
}
export const CIDADES: Cidade[] = D.cidades.map(([id, nome, uf, lon, lat]) => ({ id, nome, uf, lon, lat }));
export const cidade = (id: string): Cidade => CIDADES.find((c) => c.id === id) ?? CIDADES[0];
export const BALSAS = D.balsas;
/** ligações da rede sem abrir o traçado: [a, b, metros] */
export const LIGA: [string, string, number][] = D.trechos.map((t) => [t.a, t.b, t.m]);
const abertos = new Map<number, Trecho>();
export function trecho(i: number): Trecho {
  let t = abertos.get(i);
  if (t) return t;
  const q = D.trechos[i];
  const xy = bytes(q.xy);
  const lon = new Float64Array(q.n);
  const lat = new Float64Array(q.n);
  soma(xy, soma(xy, 0, q.n, 1e-5, lon), q.n, 1e-5, lat);
  const zb = bytes(q.z);
  const z = new Float32Array(Math.floor(q.m / 250) + 1);
  let nz = 0;
  for (const c of zb) if (c < 128) nz++;
  soma(zb, 0, Math.min(z.length, nz), 0.5, z);
  for (let k = nz; k < z.length; k++) z[k] = z[k - 1] ?? 0;
  t = { ...q, lon, lat, z, lado: new Int8Array(bytes(q.lado).buffer) };
  abertos.set(i, t);
  return t;
}
/** contorno de cada estado (lon, lat alternados) */
export function estados(): { uf: string; aneis: Float64Array[] }[] {
  return Object.entries(D.uf).map(([uf, l]) => ({
    uf,
    aneis: l.map((s) => {
      const b = bytes(s);
      let n = 0;
      for (const c of b) if (c < 128) n++;
      n /= 2;
      const x = new Float64Array(n);
      const y = new Float64Array(n);
      soma(b, soma(b, 0, n, 0.01, x), n, 0.01, y);
      const o = new Float64Array(n * 2);
      for (let i = 0; i < n; i++) (o[i * 2] = x[i]), (o[i * 2 + 1] = y[i]);
      return o;
    }),
  }));
}
