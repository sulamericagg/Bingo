/* Gera server/ouro-brasil.json: as cidades e distâncias que o servidor precisa para saber que fretes existem.
 * Rodar sempre que entrar cidade nova:
 * npx esbuild scripts/ouro-app/mapa-servidor.ts --bundle --platform=neutral --format=esm --loader:.webp=empty --loader:.css=empty --loader:.woff2=empty "--define:import.meta.env={}" --outfile=/tmp/ms.mjs && node /tmp/ms.mjs > server/ouro-brasil.json */
import { mapa } from '../../src/ouro-app/brasil/mapa';
const N = mapa.cidades.length;
const km: number[][] = [];
for (let a = 0; a < N; a++) km.push(Array.from({ length: a }, (_, b) => (mapa.regiao!(a) === mapa.regiao!(b) ? mapa.km(b, a) : 0)));
console.log(JSON.stringify({ cidades: mapa.cidades, regiao: mapa.cidades.map((_, i) => mapa.regiao!(i)), vitrine: mapa.vitrine, km, dirige: [mapa.dirige(0), (mapa.dirige(20000) - mapa.dirige(0)) / 20000] }));
