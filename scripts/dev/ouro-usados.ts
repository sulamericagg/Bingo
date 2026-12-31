/* Prova do mercado de usados, da habilitação e da frota: mesmo comando de saves.ts, com ouro-usados.ts */
import './semtela';
import { trens, useTowns } from '../../src/games/ouro/freight';
import { mapa } from '../../src/ouro-app/brasil/mapa';
import { fresh } from '../../src/games/ouro/save';
import { condOf, donoDe, entrega, hire, candidates, repairCost, send, settle, spareCost } from '../../src/games/ouro/company/staff';
import { fixAll } from '../../src/games/ouro/wear';
import { addTruck, assume, MODELS } from '../../src/games/ouro/company/trucks';
import { anuncios, comprar, custoDefs, sara, tabela, venda, vender, vistoria } from '../../src/games/ouro/company/usados';
import { subiu, trava, xpDe } from '../../src/games/ouro/company/nivel';

let ruim = 0;
const ok = (n: string, v: unknown, x: unknown = ''): void => (v ? 0 : ruim++, console.log(v ? '✓' : '✗', n, x));
useTowns(mapa);
let n = 0, pior = -1e9, iguais = 0, defs = 0, min = 1e9, max = 0;
for (let c = 0; c < 400; c++) {
  const s = fresh(0);
  s.born = 1_700_000_000_000 + c * 977;
  s.co.xp = xpDe(7);
  s.money = 1e12;
  let antes = '';
  for (s.day = 1; s.day < 40; s.day++) {
    const L = anuncios(s);
    const ids = L.map((a) => a.id).join();
    iguais += +(ids === antes);
    antes = ids;
    for (const a of L) {
      const t = structuredClone(s);
      const o = comprar(t, a.id)!;
      n++;
      defs += a.def.length;
      min = Math.min(min, a.preco);
      max = Math.max(max, a.preco);
      // vender como está
      pior = Math.max(pior, venda(o) - a.preco);
      // consertar tudo e vender
      let gasto = a.preco + repairCost(o) + custoDefs(o);
      fixAll(o);
      for (const d of [...o.def!]) sara(o, d.k);
      pior = Math.max(pior, venda(o) - gasto);
    }
  }
}
ok('nenhum jeito de comprar e vender dá lucro', pior < 0, `${n} anúncios, o melhor caso perde ${-pior}`);
ok('preços', min > 2000 && max < 480_000, `${min} a ${max}, ${(defs / n).toFixed(2)} defeito por anúncio`);
ok('novo vendido na hora perde', MODELS.every((m) => { const s = fresh(0); const o = addTruck(s, m.id); return venda(o) < spareCost(m.id) * 0.8; }));
{
  const s = fresh(0);
  ok('não vende o único', vender(s, s.fleet[0]) === 0);
  s.money = 1e6;
  s.day = 5;
  const a = anuncios(s)[0];
  ok('vistoria cobra e mostra', vistoria(s, a) && s.money === 1e6 - 350 && anuncios(s)[0].visto && anuncios(s)[0].def.every((d) => d.v));
  const o = comprar(s, a.id)!;
  ok('comprou e saiu do anúncio', s.fleet.length === 2 && !anuncios(s).some((q) => q.id === a.id) && comprar(s, a.id) === null);
  ok('não vende o que dirige', vender(s, s.fleet[0]) === 0);
  ok('troca de caminhão', assume(s, o) && s.look === o.look && s.cur === 1);
  const m = s.money;
  const v = vender(s, s.fleet[0]);
  ok('vende o outro, e o atual continua certo', v > 0 && s.money === m + v && s.cur === 0 && s.fleet[0] === o, v);
}
{
  const s = fresh(0);
  const T = trens(100, 0);
  ok('um bitrem e um tritrem', T.length === 2 && T[0].rigs === 2 && T[1].rigs === 3, T.map((j) => `${j.cargo} ${j.paper} km ${j.pay}`));
  ok('travado no nível 1', trava(s, T[0]) === 'nivel');
  s.money = 1e7;
  const d = hire(s.co, candidates(s.co)[0])!;
  const o = addTruck(s, 'cometa');
  entrega(s, o, d);
  ok('motorista tem o caminhão dele', donoDe(s, o) === d);
  ok('motorista não leva bitrem sem o nível da empresa', !send(s, d, o, T[0]));
  s.co.xp = xpDe(5);
  d.lvl = 3;
  ok('nível 5 libera o bitrem e só ele', trava(s, T[0]) === '' && trava(s, T[1]) === 'nivel');
  ok('aviso uma vez só', subiu(s)?.l.some((q) => q.k === 'bitrem') && !subiu(s));
  ok('manda de bitrem', send(s, d, o, T[0]) && !send(s, d, o, T[0]));
  ok('na estrada não troca nem vende', !assume(s, o) && !vender(s, o));
  s.co.at += 1e9;
  const c = condOf(o);
  settle(s);
  ok('voltou: quilômetro, renda e desgaste no caminhão', o.km! >= T[0].paper! && o.made! > 0 && condOf(o) < c, [o.km, o.made, condOf(o)]);
  s.co.xp = xpDe(8);
  ok('tritrem pede motor de 500 cv', trava(s, T[1]) === 'motor' && trava(s, T[1], o) === '' && tabela(o) > 0);
}
console.log(ruim ? `${ruim} ERROS` : 'tudo certo');
process.exit(ruim ? 1 : 0);
