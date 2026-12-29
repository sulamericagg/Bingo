// OURO TRUCK — prova da economia da empresa: fretes, leilão, funcionários, save antigo e 30 dias de jogo.
//   node scripts/test-ouro.mjs
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(mkdtempSync(join(tmpdir(), 'ouro-')), 'm.mjs');
await build({
  stdin: { contents: ['freight', 'care', 'wear', 'save', 'company/market', 'company/trucks', 'company/staff', 'company/premises', 'company/goals'].map((f) => `export * from './src/games/ouro/${f}';`).join(''), resolveDir: raiz, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error',
});
const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = v) };
const M = await import(out);
let ruins = 0;
const ok = (nome, c, extra = '') => { if (!c) ruins++; console.log(`${c ? '✓' : '✗'} ${nome}${extra ? ' — ' + extra : ''}`); };
const f = (n) => Math.round(n).toLocaleString('pt-BR');
const med = (l) => l.reduce((a, b) => a + b, 0) / l.length;

/* ---------- mural ---------- */
{
  const all = [];
  let same = true, curtos = true, gold = true, rep = true;
  for (let d = 1; d <= 60; d++) for (let c = 0; c < M.TOWNS.length; c++) {
    const b = M.board(d, c);
    same &&= JSON.stringify(b) === JSON.stringify(M.board(d, c));
    curtos &&= b.filter((j) => j.paper >= 20 && j.paper <= 38).length >= 2;
    gold &&= b.filter((j) => j.gold && j.max && M.CARGO[j.cargo].escort).length === 1 && b.every((j) => j.from === c && j.to !== c);
    rep &&= new Set(b.map((j) => j.id)).size === b.length && new Set(b.map((j) => j.cargo)).size === b.length;
    all.push(...b);
  }
  const p = all.map((j) => j.paper);
  ok('mural igual para o mesmo dia e cidade, sem carga repetida', same && rep);
  ok('sempre 2 curtos (21 a 37 km) e 1 especial com escolta', curtos && gold);
  ok('distância do papel', Math.min(...p) >= 13 && Math.max(...p) > 3300 && Math.max(...p) <= 3700, `${Math.min(...p)} a ${Math.max(...p)} km`);
  ok('dirigido: metade nos curtos, até 44 km', all.every((j) => j.km <= 44 && (j.paper > 40 || Math.abs(j.km - j.paper / 2) < 0.06)), `20→${M.driveKm(20)}, 550→${M.driveKm(550)}, 3600→${M.driveKm(3600)} km`);
  const por = (a, b) => med(all.filter((j) => !j.gold && j.paper >= a && j.paper < b).map((j) => j.pay / M.driveMin(j)));
  ok('longo compensa por minuto', por(1500, 4000) >= por(10, 30) * 0.95, `curto ${f(por(10, 30))}, médio ${f(por(200, 1500))}, longo ${f(por(1500, 4000))} por minuto`);
}
/* ---------- mural vivo ---------- */
{
  const T = 1.79e9, none = () => undefined;
  let dup = 0, vazio = 0, trocas = 0, menor = 1e9, iguais = true, dono = true, n = 0;
  for (let c = 0; c < 24; c += 5) {
    const era = {}, desde = {};
    for (let t = 0; t < 1800; t += 0.5) {
      const L = Array.from({ length: M.SLOTS }, (_, s) => M.lotAt(c, s, T + t, none));
      const cs = L.filter(Boolean).map((l) => l.job.cargo);
      if (new Set(cs).size !== cs.length) dup++;
      vazio += L.filter((l) => !l).length; n += L.length;
      L.forEach((l, s) => {
        if (!l) return;
        dono &&= l.job.from === c && (s === 4 ? l.job.crew && l.job.paper <= 37 : s === 3 ? l.job.paper <= 350 : s < 2 ? l.job.paper > 1400 : l.job.paper > 350 && l.job.paper <= 1400) && !!l.job.crew === (s === 0 || s === 4) && M.lotOf(c, l.key, T + t, none)?.job.seed === l.job.seed;
        if (era[s] !== l.key) { if (era[s]) { trocas++; if (desde[s]) menor = Math.min(menor, t - desde[s]); desde[s] = t; } era[s] = l.key; }
      });
    }
  }
  ok('mural vivo: nunca duas cargas iguais, quase sem lugar vazio', dup === 0 && vazio / n < 0.03, `${f(trocas / 5 / 30 * 10) / 10} trocas por minuto, vazio ${(100 * vazio / n).toFixed(1)}%, o mais curto fica ${menor} s`);
  ok('5 lugares: 2 grandes, 1 médio, 1 pequeno, 1 bem pequeno (21 km no centro da região), e a chave acha o mesmo frete', dono);
  const l = M.lotAt(3, 3, T + 30, none), q = { [l.key]: T + 31 }, tk = (k) => q[k];
  const novo = M.lotAt(3, 3, T + 34, tk);
  ok('alguém pegou: o lugar esvazia e entra outro, com outra chave', M.lotAt(3, 3, T + 31.5, tk) === null && (!novo || novo.key !== l.key));
  ok('chave inventada não vale', !M.lotOf(3, '9.1.0', T, none) && !M.lotOf(3, l.key.replace(/0$/, '4'), T + 30, none) && !M.lotOf(3, l.key, T + 9999, none));
}
/* ---------- leilão ---------- */
function leilao(teto) {
  let won = 0, lost = 0, net = 0, ref = 0, reply = 99;
  for (let i = 0; i < 400; i++) {
    const a = new M.Auc(i % 24, i % 5, 21e6 + i), bids = [];
    let meu = false;
    for (let t = a.t0; !a.done; t += 0.25) {
      a.to(t, bids);
      if (a.done) break;
      const eu = a.lead?.id === 'eu';
      if (meu && !eu) reply = Math.min(reply, a.end - t);
      meu = eu;
      if (!eu && a.next <= a.job.pay * teto) bids.push({ id: 'eu', name: '', amt: a.next, t: t + 0.01 });
    }
    if (a.lead?.id === 'eu') { won++; net += a.job.pay - a.lead.bid; ref += a.job.pay / 2.2; } else if (bids.length) lost++;
    if (a.end > a.t0 + M.TURN - 4.9) ruins++, console.log('✗ leilão passou da hora');
  }
  return { win: won / (won + lost), k: net / ref, reply };
}
for (const [nome, teto] of [['pechincha (até 25%)', 0.25], ['bom (até 45%)', 0.45], ['afobado (até 90%)', 0.9]]) {
  const r = leilao(teto);
  ok(`leilão ${nome}: coberto tem tempo de responder`, r.reply >= 4, `ganha ${f(100 * r.win)}%, lucro ${r.k.toFixed(2)}× o frete comum, menor tempo ${r.reply.toFixed(1)} s`);
  if (teto === 0.45) ok('quem disputa bem lucra mais que no frete direto', r.k > 1.1 && r.win > 0.3);
}
{
  // dois aparelhos: um recebe os lances na hora, o outro 2 s depois e em quadros diferentes: o fim tem de ser igual
  let igual = true;
  for (let i = 0; i < 60; i++) {
    const a = new M.Auc(i % 24, 1, 5e6 + i), b = new M.Auc(i % 24, 1, 5e6 + i);
    const L = [];
    for (let t = a.t0; t < a.t0 + M.TURN; t += 0.1) {
      a.to(t, L);
      if (!a.done && i % 3 !== 2 && Math.floor(t * 10) % (37 + i) === 0 && a.lead?.id !== 'x' && a.next < a.job.pay * 0.6) L.push({ id: L.length % 2 ? 'x' : 'y', name: '', amt: a.next, t });
      if (Math.floor(t * 10) % 7 === 0) b.to(t, L.filter((q) => q.t < t - 2));
    }
    b.to(a.t0 + M.TURN, L); a.to(a.t0 + M.TURN, L);
    igual &&= JSON.stringify(a.lead) === JSON.stringify(b.lead) && a.end === b.end;
  }
  ok('dois aparelhos com rede diferente veem o mesmo vencedor', igual);
}
/* ---------- compra na Oficina e contratação ---------- */
{
  const s = M.fresh(300000);
  const c = M.catOf('buzina'), id = M.options(c).find((o) => !M.owned(s, c, o) && M.priceOf(c, o) > 0), p = M.priceOf(c, id);
  const comprou = M.buy(s, c, id);
  ok('compra uma buzina: paga o preço, fica dele e vai no caminhão', comprou && s.money === 300000 - p && M.owned(s, c, id) && M.current(M.mine(s), c) === id, `${id} por ${f(p)}`);
  const pobre = M.fresh(0); pobre.money = 10;
  ok('sem dinheiro não compra', !M.buy(pobre, c, id) && pobre.money === 10);
  const co = s.co, w = M.hire(co, M.candidates(co)[0], 0);
  ok('contrata um motorista; sem vaga não contrata outro', !!w && co.staff.length === 1 && M.hire(co, M.candidates(co)[0], 0) === null);
  const j = M.makeJob(5, 'leite', 0, 4, M.rng(9)); co.won.push(j);
  M.addTruck(s, 'carcara');
  ok('motorista leva o frete ganho no leilão', M.send(s, w, s.fleet[1], j) && co.won.length === 0 && w.run.job === j);
}
/* ---------- multas e sujeira ---------- */
{
  const s = M.fresh(0); s.money = 0;
  for (let i = 0; i < 20; i++) M.addFine(s, 'radar', 'RS');
  const total = M.owed(s);
  ok('20 multas: a lista não cresce sem fim e o valor não some', s.fines.length <= 12 && total === 8000, f(total));
  ok('devendo não passa da divisa', !M.canCross(s) && !M.payFine(s, s.fines[0]));
  M.splitFines(s);
  ok('sem um centavo: parcelar já libera', M.canCross(s) && s.money === 0);
  let n = 0, min = 9e9;
  while (s.fines.length && n < 60) { s.money += 3000; const antes = s.money; M.dockFines(s, 3000); min = Math.min(min, 3000 - (antes - s.money)); n++; }
  ok('as parcelas acabam e sobra pelo menos metade de cada entrega', !s.fines.length && min >= 1500, `${n} entregas`);
  const l = M.dirtFx(0), m = M.dirtFx(0.5), b = M.dirtFx(1);
  ok('limpo ganha gorjeta; barro enxerga menos, gasta mais e esconde a placa', l.tip === 0.08 && !m.tip && b.lamp < m.lamp && b.fuel > 1.04 && b.plate && !m.plate && l.fuel === 1 && l.lamp === 1);
}
/* ---------- desgaste ---------- */
{
  const o = {}, w = M.wearOf(o);
  ok('o desgaste é sempre o mesmo objeto do save', M.wearOf(o) === w && o.wear === w);
  M.drain(w, 20, 0.6);
  ok('entrega comum quase não gasta água e óleo', w.agua > 0.92 && w.oleo > 0.95 && M.overall(w) >= 97, `água ${f(w.agua * 100)}%, óleo ${f(w.oleo * 100)}%`);
  let km = 0; while (w.agua > 0.15) { M.drain(w, 1, 0.8); km++; }
  ok('viagem gigante pede água no meio', km > 150 && km < 365, `aos ${km + 20} km dirigidos`);
  ok('sem água o motor não se resfria', M.wearFx(w).cool < 0.5 && M.wearFx(M.newWear()).cool === 1);
  const seco = M.newWear(), cheio = M.newWear(); seco.oleo = 0.05;
  M.drain(seco, 50); M.drain(cheio, 50);
  ok('sem óleo o motor gasta muito mais', 100 - seco.motor > 4 * (100 - cheio.motor));
  const b = M.newWear(); M.brake(b, 0, 1, 60); M.brake(b, 1, 0.1, 60);
  ok('freio quente gasta; freio frio quase nada', b.freio[0] < 80 && b.freio[1] > 99 && b.freio[2] === 100);
  M.tire(w, 200);
  ok('nada passa de 0 nem de 100, e consertar zera a conta', M.overall(w) === 0 && M.fixAllCost(w) > 0 && (M.fixAll(o), M.fixAllCost(o.wear) === 0));
}
/* ---------- funcionários ---------- */
const T0 = 1.8e12, H = M.HOUR, MI = M.MIN;
/** empresa com `n` motoristas e `k` caminhões (o primeiro é o que o jogador dirige) */
function casa(n, k, d = {}) {
  const s = M.fresh(1e6);
  s.co = Object.assign(M.newCompany(T0), { office: 4 });
  for (let i = 0; i < n; i++) Object.assign(M.hire(s.co, M.candidates(s.co)[i % 3]), d);
  while (s.fleet.length < k) M.addTruck(s, 'carcara');
  return s;
}
const frete = (i, a = 0, z = 9) => M.makeJob(500 + i, M.KINDS[i % 8], a, z, M.rng(77 + i));
/** manda todo mundo que puder */
const manda = (s, i = 0) => { let n = 0; for (const d of s.co.staff) { const o = M.freeTrucks(s)[0]; if (o && M.send(s, d, o, frete(i + n))) n++; } return n; };
{
  const s = casa(10, 2);
  ok('10 funcionários e 2 caminhões, um com o jogador: 1 viagem', manda(s) === 1 && M.whyNot(s) === 'caminhao');
  M.addTruck(s, 'cometa');
  ok('comprou mais um: 2 viagens, e a terceira não sai', manda(s) === 1 && s.co.staff.filter((d) => d.run).length === 2 && M.whyNot(s) === 'caminhao');
  const usados = s.co.staff.filter((d) => d.run).map((d) => d.run.truck);
  ok('nenhum caminhão em duas viagens, e nunca o do jogador', new Set(usados).size === usados.length && !usados.includes(s.fleet[s.cur].id));
  const c = casa(1, 5);
  ok('1 funcionário e 5 caminhões: 1 viagem', manda(c) === 1 && M.whyNot(c) === 'ocupados' && M.whyNot(casa(0, 3)) === 'equipe');
  const d = s.co.staff.find((q) => q.run), o = M.freeTrucks(s)[0];
  ok('quem está na estrada não é demitido nem mandado de novo', !M.fire(s.co, d) && !M.send(s, d, o ?? s.fleet[1], frete(3)));
  s.fleet.push({ ...M.newTruck(M.modelOf('bicudo'), 9) });
  const w = M.freeDrivers(s.co)[0]; M.send(s, w, s.fleet.at(-1), frete(5));
  ok('oficina não entrega o caminhão que está na estrada', M.away(s, 'bicudo') && !M.buy(s, M.catOf('truck'), 'bicudo') && s.fleet.length === 4 && M.mine(s).m === 'carcara');
}
{
  const j = frete(1), s = casa(1, 2);
  M.send(s, s.co.staff[0], s.fleet[1], j);
  const r = s.co.staff[0].run, tot = 2 * M.driveMin(j) * MI, a = structuredClone(s), b = structuredClone(s);
  ok('leva o dobro do tempo do jogador', r.t1 - r.t0 === tot, `${M.driveMin(j)} min viram ${tot / MI} min`);
  // fechado: abre antes do fim
  M.clock(a.co, T0 + tot * 0.4, null);
  ok('abriu no meio: mostra quanto falta', M.settle(a).length === 0 && Math.abs(M.progress(a.co, a.co.staff[0].run).left - tot * 0.6) < 2 && Math.abs(M.progress(a.co, a.co.staff[0].run).part - 0.4) < 1e-6);
  // fechado: abre 3 dias depois
  M.clock(a.co, T0 + 72 * H, null);
  const rc = M.settle(a);
  ok('abriu 3 dias depois: concluída, um recibo só, que fecha a conta', rc.length === 1 && a.co.staff[0].run === null && a.co.done.length === 1 && rc[0].gross - rc[0].fuel - rc[0].wage - rc[0].loss === rc[0].net && rc[0].at === r.t1);
  const antes = a.money, n = M.collect(a);
  ok('recebeu uma vez e só uma', a.money === antes + n && n === rc[0].net && a.co.done.length === 0 && M.collect(a) === 0);
  // aberto o tempo todo dá o mesmo
  for (let t = 0; t <= 72 * 60; t++) { M.clock(b.co, T0 + t * MI, null); M.settle(b); }
  ok('aberto ou fechado dá o mesmo recibo', JSON.stringify(b.co.done) === JSON.stringify(rc));
  // relógio do aparelho para trás
  const c = structuredClone(s);
  M.clock(c.co, T0 + tot * 0.5, null); M.clock(c.co, T0 - 100 * H, null);
  ok('relógio para trás não rende nada', M.settle(c).length === 0 && M.progress(c.co, c.co.staff[0].run).left === tot * 0.5);
  M.clock(c.co, T0 + tot * 0.5, null);
  ok('vai e volta com o relógio: continua onde estava', M.progress(c.co, c.co.staff[0].run).left === tot * 0.5);
  let voltas = 0; const q = structuredClone(s);
  for (let i = 0; i < 50; i++) { M.clock(q.co, T0 + (i % 2 ? tot * 0.9 : -tot), null); voltas += M.settle(q).length; }
  ok('50 idas e voltas não terminam a viagem', voltas === 0);
  M.clock(c.co, T0 - 100 * H, null, tot * 0.5 + 1);
  ok('relógio errado nunca trava: com o jogo aberto a viagem anda', M.settle(c).length === 1);
  // servidor manda
  const e = structuredClone(s);
  M.clock(e.co, T0 + 30 * H, T0 + MI);
  ok('com internet vale a hora do servidor, não a do aparelho', M.settle(e).length === 0 && Math.abs(M.progress(e.co, e.co.staff[0].run).left - (tot - MI)) < 2);
  const g = structuredClone(s);
  M.clock(g.co, T0 + tot * 0.5, null); M.clock(g.co, T0 + tot * 0.5, T0 - 9 * H);
  ok('servidor diz que o aparelho estava adiantado: acerta e mantém o que faltava', g.co.at === T0 - 9 * H && M.progress(g.co, g.co.staff[0].run).left === tot * 0.5);
}
{
  const s = casa(1, 2); s.co.sec = 2;
  M.send(s, s.co.staff[0], s.fleet[1], frete(2));
  M.clock(s.co, T0 + 400 * H, null);
  ok('secretária manda de novo sozinha, com fim', M.settle(s).length === 3 && !s.co.staff[0].run);
  const p = casa(9, 10);
  for (let k = 0; k < 9; k++) { manda(p, k * 9); M.clock(p.co, p.co.at + 9 * H, null); M.settle(p); for (const o of p.fleet) M.fixAll(o); }
  ok('muitos recibos: a lista tem limite e o dinheiro não some', p.co.done.length <= 40 && Math.abs(M.due(p.co) - p.co.staff.reduce((a, d) => a + d.made, 0)) < 1, `${f(M.due(p.co))} em 81 viagens`);
  let eu = 0;
  for (let i = 0; i < 400; i++) { const c = M.newCompany(T0); c.pool = i + 1; if (M.candidates(c, 14, i % 14).some((o) => o.face === i % 14)) eu++; }
  ok('o personagem do jogador nunca aparece para contratar', eu === 0);
}
{
  // lucro de cada tamanho de frete
  const s = casa(3, 4); let min = 9e9, txt = [];
  for (const z of [8, 9, 6]) for (const d of s.co.staff) { const j = frete(1, 0, z), q = M.quote(s.co, d, s.fleet[1], j); min = Math.min(min, q.net); if (d === s.co.staff[0]) txt.push(`${j.paper} km: +${f(q.net)} em ${M.runMin(j)} min`); }
  ok('todo frete dá lucro', min > 0, txt.join(', '));
}
/* ---------- escritório, cargos e contas ---------- */
{
  const s = M.fresh(0), co = s.co, p = M.premisesOf(s)[0];
  ok('escritório começa pobre e sem dinheiro não compra', M.comfort(co, p) === 0 && (s.money = 10, !M.buyItem(s, p, 'sofa')) && s.money === 10);
  s.money = 1e9;
  const a = M.comfort(co, p), $ = s.money, n = M.itemPrice(co, p, 'sofa');
  ok('comprar móvel cobra certo e sobe o conforto', M.buyItem(s, p, 'sofa') && $ - s.money === n && M.comfort(co, p) > a);
  const v = M.slotsOf(co); M.buyItem(s, p, 'mesas');
  ok('mesa de trabalho abre vaga de motorista', M.slotsOf(co) > v, `${v} → ${M.slotsOf(co)}`);
  const q = s.money; M.setStyle(s, p, 'copa', 'floor', 2); const w = s.money; M.setStyle(s, p, 'copa', 'floor', 0); M.setStyle(s, p, 'copa', 'floor', 2);
  ok('piso comprado uma vez pode trocar de graça', q > w && s.money === w && p.floor.copa === 2);
  const j = M.board(3, 0)[0];
  M.hire(co, M.candidates(co)[2]); const o = M.addTruck(s, 'carcara') ?? s.fleet.at(-1); const d = co.staff[0];
  const pobre = M.quote(co, d, s.fleet[1], { ...j, from: 5, to: 6 }).net;
  for (const r of M.ROOMS) { for (const i of M.IN[r]) while (M.buyItem(s, p, i)); for (const k of ['floor', 'wall']) M.setStyle(s, p, r, k, 3); }
  ok('escritório completo chega a 100%', Math.abs(M.comfort(co, p) - 1) < 1e-9 && M.itemPrice(co, p, 'sofa') === 0, `tudo custa ${f(M.investedIn(co))}`);
  const rico = M.quote(co, d, s.fleet[1], { ...j, from: 5, to: 6 }).net;
  ok('conforto faz o motorista render mais', rico > pobre, `${f(pobre)} → ${f(rico)}`);
  M.hireAux(co, M.candidates(co).find((c) => c.role === 'contador'));
  const cont = M.quote(co, d, s.fleet[1], { ...j, from: 5, to: 6 }).net;
  ok('contador vale mais do que custa', cont > rico, `${f(rico)} → ${f(cont)}`);
  ok('só um de cada cargo', !M.candidates(co).some((c) => c.role === 'contador') && !M.hireAux(co, { role: 'contador' }));
  const antes = M.slotsOf(co), b = M.openBranch(s, 6);
  ok('filial: mais vaga, extra na cidade, uma por cidade', b && M.slotsOf(co) === antes + 1 && M.quote(co, d, s.fleet[1], { ...j, from: 5, to: 6 }).net > 0 && M.localK(co, 5, 6) > 1 && !M.openBranch(s, 6));
  const k = M.fresh(1000); M.track(k); k.money += 500; M.note(k, 'own', 500); k.money -= 200; M.track(k); k.money += 50; const bk = M.track(k);
  ok('contas batem com o caixa', bk.own === 500 && bk.out === 200 && bk.other === 50 && bk.own + bk.staff + bk.other - bk.out === k.money - 1500, JSON.stringify(bk));
  const z = M.fresh(0); z.money += 700; M.note(z, 'own', 700);
  ok('primeira entrada não é contada duas vezes', M.track(z).own === 700 && z.co.book.out === 0 && z.co.book.other === 0);
  const velho = M.newCompany(1); velho.sec = 2; M.settleAux(velho);
  ok('secretária de save antigo vira assistente do mesmo nível', M.auxOf(velho, 'assistente').lvl === 2 && M.helpOf(velho) === 2);
}
/* ---------- 30 dias, 3 visitas por dia ---------- */
function mes(o) {
  let q = 7, now = T0;
  const rnd = () => ((q = (q * 48271 + 11) % 2147483647) / 2147483647);
  const s = M.fresh(o.start ?? 0), co = (s.co = M.newCompany(T0));
  const buy = (n) => s.money >= n && ((s.money -= n), true);
  let min = s.money, m = 0;
  const marcos = [];
  for (let v = 1; v <= 90; v++) {
    now += 8 * H;
    M.clock(co, now, null); M.settle(s); M.collect(s);
    m += o.min / 3;
    while (m > 0) {
      const b = M.board(s.day, s.town);
      const j = o.good ? [...b].sort((x, y) => y.pay / M.driveMin(y) - x.pay / M.driveMin(x))[0] : b[Math.floor(rnd() * b.length)];
      if (o.waste) s.money = Math.max(0, s.money - j.pay * o.waste);
      const t = M.bill(j, o.dmg, (j.km / o.v) * 3600).total;
      s.money += t; co.xp += t; s.trips++; s.km += j.km; s.day++; s.town = j.to; co.auctions++; co.gold += j.gold ? 1 : 0;
      m -= M.driveMin(j) * (68 / o.v);
      now += M.driveMin(j) * MI; M.clock(co, now, null); M.settle(s); M.collect(s);
    }
    for (let g; (g = M.claimGoal(s)); );
    if (o.staff) {
      for (const t of s.fleet) if (M.condOf(t) < 60 && !M.holder(s, t) && buy(M.repairCost(t))) M.fixAll(t);
      for (let k = 0; k < 6; k++) {
        if (co.staff.length < M.slotsOf(co) && s.fleet.length > co.staff.length) { const c = M.candidates(co)[Math.min(2, k)]; if (s.money > c.fee * 2 && buy(c.fee)) M.hire(co, c); }
        else if (co.staff.length >= s.fleet.length && s.money > 30000 && buy(M.spareCost('carcara'))) M.addTruck(s, 'carcara');
        else if (co.staff.length >= M.slotsOf(co) && M.OFFICE[co.office + 1] && s.money > M.OFFICE[co.office + 1].price * 1.2 && buy(M.OFFICE[co.office + 1].price)) co.office++;
        else {
          M.settleAux(co);
          for (const r of ['contador', 'assistente']) { const a = M.auxOf(co, r), n = M.ROLE_PRICE[r][(a?.lvl ?? 0) + 1]; if (!n || s.money < n * 3 || !buy(n)) continue; if (a) M.trainAux(a); else M.hireAux(co, { role: r, name: r, face: 1, lvl: 1, care: 1, sal: 70, fee: n }); }
          const p = M.premisesOf(s)[0];
          for (const r of M.ROOMS) for (const i of M.IN[r]) if (i !== 'mesas' && M.itemPrice(co, p, i) && s.money > M.itemPrice(co, p, i) * 6) M.buyItem(s, p, i);
        }
      }
      for (const d of co.staff) { const t = M.freeTrucks(s)[0]; const j = M.board(s.day, s.town)[Math.floor(rnd() * 9)]; if (t) M.send(s, d, t, { ...j, id: v * 100 + d.id }); }
    }
    min = Math.min(min, s.money);
    if (v % 30 === 0) marcos.push(`dia ${v / 3}: ${f(s.money)} no bolso, ${co.staff.length} motoristas, ${s.fleet.length} caminhões, nível ${M.companyLevel(co.xp)}`);
  }
  console.log(`  ${o.n}\n    ${marcos.join('\n    ')}`);
  return { s, min };
}
const bem = mes({ n: 'joga bem, 60 min por dia, contrata', min: 60, good: 1, dmg: 2, v: 66, staff: 1 });
const mal = mes({ n: 'joga mal, 20 min por dia, gasta à toa', min: 20, dmg: 60, v: 38, waste: 0.6, staff: 1 });
const so = mes({ n: 'só funcionários (começa com 40 mil)', min: 0, start: 40000, staff: 1 });
ok('bem: cresce sem explodir', bem.s.co.staff.length >= 6 && bem.s.money < 2e7);
ok('mal: nunca fica negativo nem para de ganhar', mal.min >= 0 && mal.s.co.xp > 0);
ok('só funcionários: cresce devagar', so.s.co.staff.length >= 2 && so.min >= 0);
/* ---------- save antigo ---------- */
const trip = { job: { id: 31, cargo: 'cafe', from: 0, to: 7, km: 6.1, pay: 1700, hour: 9, sky: 'clear', seed: 55 }, s: 900, dmg: 2, sec: 80 };
mem['bw-ouro'] = JSON.stringify({ sel: 0, best: 2, slots: [{ money: 4321, day: 3, town: 7, trips: 2, km: 12, look: { body: '#ff0000' }, cam: 1, trip, last: 1, v: 1 }] });
const v = M.load().slots[0];
ok('frota do save antigo ganha número e estado', v.fleet[0].id === 1 && M.condOf(v.fleet[0]) === 100 && v.co.done.length === 0);
ok('save antigo abre com empresa nova e viagem no meio', v.money === 4321 && v.co.staff.length === 0 && v.v === 2 && v.look.body === '#ff0000' && M.paperOf(v.trip.job) === 12);
console.log(ruins ? `\n${ruins} falha(s)` : '\ntudo certo');
process.exit(ruins ? 1 : 0);
