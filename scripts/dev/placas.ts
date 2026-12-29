/* As placas das viagens sem desenhar nada: distância entre uma e outra do mesmo lado e repetição.
 * npx esbuild scripts/dev/placas.ts --bundle --platform=node --format=esm --loader:.webp=empty --loader:.woff2=empty --loader:.css=empty --define:import.meta.env='{}' --outfile=/tmp/p.mjs && node /tmp/p.mjs */
import './semtela';
import { viagem } from '../../src/ouro-app/brasil/index';

const pares = [['livramento', 'rosario'], ['rosario', 'santamaria'], ['santamaria', 'poa'], ['poa', 'osorio'], ['osorio', 'tubarao'], ['tubarao', 'floripa'], ['joinville', 'curitiba'], ['chapeco', 'erechim'], ['curitiba', 'pontagrossa'], ['altamira', 'medicilandia'], ['ruropolis', 'itaituba'], ['passofundo', 'cruzalta']];
let ruim = 0;
for (const [a, b] of pares) {
  const { lugares, rota } = viagem([a, b], 20, 0, 7) as unknown as { rota: { L: number }; lugares: { sinais: { s: number; a: string; lado: number }[]; itens: { s: number }[] } };
  const q = [...lugares.sinais.filter((o) => !o.a.startsWith('chevron')).map((o) => ({ s: o.s, n: o.a, l: o.lado })), ...lugares.itens.map((o) => ({ s: o.s, n: 'verde', l: -1 }))].filter((o) => o.l < 0).sort((x, y) => x.s - y.s);
  let menor = 1e9;
  let mesma = 0;
  const colada: string[] = [];
  for (let i = 1; i < q.length; i++) {
    const e = q[i].s - q[i - 1].s;
    menor = Math.min(menor, e);
    if (e < 44) colada.push(`${q[i - 1].n}+${q[i].n}@${Math.round(q[i].s)}:${Math.round(e)}m`);
    if (q[i].n === q[i - 1].n && q[i].n !== 'verde' && e < 255) mesma++;
  }
  ruim += colada.length + mesma;
  console.log(a, b, Math.round(rota.L), 'm;', q.length, 'placas; menor distância', Math.round(menor), 'm; repetidas', mesma, colada.slice(0, 4).join(' '));
}
console.log(ruim ? 'FALHOU ' + ruim : 'ok');
process.exit(ruim ? 1 : 0);
