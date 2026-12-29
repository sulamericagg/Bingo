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
  stdin: { contents: ['freight', 'save', 'company/auction', 'company/staff', 'company/goals'].map((f) => `export * from './src/games/ouro/${f}';`).join(''), resolveDir: raiz, loader: 'ts' },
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
    curtos &&= b.filter((j) => j.paper >= 13 && j.paper <= 21).length >= 2;
    gold &&= b.filter((j) => j.gold && j.max && M.CARGO[j.cargo].escort).length === 1 && b.every((j) => j.from === c && j.to !== c);
    rep &&= new Set(b.map((j) => j.id)).size === b.length && new Set(b.map((j) => j.cargo)).size === b.length;
    all.push(...b);
  }
  const p = all.map((j) => j.paper);
  ok('mural igual para o mesmo dia e cidade, sem carga repetida', same && rep);
  ok('sempre 2 curtos (13 a 21 km) e 1 especial com escolta', curtos && gold);
  ok('distância do papel', Math.min(...p) >= 13 && Math.max(...p) > 3300 && Math.max(...p) <= 3700, `${Math.min(...p)} a ${Math.max(...p)} km`);
  ok('dirigido: metade nos curtos, até 44 km', all.every((j) => j.km <= 44 && (j.paper > 40 || Math.abs(j.km - j.paper / 2) < 0.06)), `20→${M.driveKm(20)}, 550→${M.driveKm(550)}, 3600→${M.driveKm(3600)} km`);
  const por = (a, b) => med(all.filter((j) => !j.gold && j.paper >= a && j.paper < b).map((j) => j.pay / M.driveMin(j)));
  ok('longo compensa por minuto', por(1500, 4000) >= por(10, 30) * 0.95, `curto ${f(por(10, 30))}, médio ${f(por(200, 1500))}, longo ${f(por(1500, 4000))} por minuto`);
}
/* ---------- leilão ---------- */
function leilao(teto) {
  let won = 0, lost = 0, net = 0, ref = 0, reply = 99;
  const h = new M.Hall(1, 0);
  while (won + lost < 400) {
    for (const a of h.list) if (!a.done && a.lead?.who !== -1 && h.next(a) <= a.job.pay * teto) h.bid(a, 1e9);
    for (const e of h.tick(0.25)) {
      if (e.kind === 'out') reply = Math.min(reply, e.a.left);
      if (e.kind === 'won') { won++; net += e.a.job.pay - e.a.lead.bid; ref += e.a.job.pay / 2.2; }
      if (e.kind === 'lost') lost++;
    }
  }
  return { win: won / 400, k: net / ref, reply };
}
for (const [nome, teto] of [['pechincha (até 25%)', 0.25], ['bom (até 45%)', 0.45], ['afobado (até 90%)', 0.9]]) {
  const r = leilao(teto);
  ok(`leilão ${nome}: coberto sempre tem tempo de responder`, r.reply >= 4.7, `ganha ${f(100 * r.win)}%, lucro ${r.k.toFixed(2)}× o frete comum, menor tempo ${r.reply.toFixed(1)} s`);
  if (teto === 0.45) ok('quem disputa bem lucra mais que no frete direto', r.k > 1.1 && r.win > 0.3);
}
{
  const h = new M.Hall(5, 3);
  ok('sem dinheiro não dá lance', h.bid(h.list[4], 10) === 0 && !h.list[4].lead);
  const m = h.list[0].min + 1500;
  for (const q of h.list) h.bid(q, m);
  ok('dinheiro preso em um leilão não serve para outro', h.held() <= m);
}
/* ---------- funcionários ---------- */
const T0 = 1.8e12, H = M.HOUR;
function casa(n, d = {}) {
  const co = Object.assign(M.newCompany(T0), { office: 4 });
  for (let i = 0; i < n; i++) Object.assign(M.hire(co, M.candidates(co)[i % 3], i % 24), { truck: 1 }, d);
  return co;
}
{
  const a = casa(9, { plan: 'medio' }), b = structuredClone(a);
  M.settle(a, T0 + 7.9 * H);
  for (let t = 1; t <= 79; t++) M.settle(b, T0 + t * 0.1 * H);
  ok('fechado ou aberto dá o mesmo dinheiro', Math.abs(a.box - b.box) < 1 && a.staffTrips === b.staffTrips, `${f(a.box)}, ${a.staffTrips} rotas`);
  const c = casa(9), d = structuredClone(c);
  M.settle(c, T0 + 8 * H); M.settle(d, T0 + 500 * H);
  ok('teto de 8 h', Math.abs(c.box - d.box) < 1, f(c.box));
  const x = d.box;
  M.settle(d, T0 + 100 * H);
  ok('relógio do aparelho para trás não dá nada', d.box === x);
}
for (const [plan, truck, lvl] of [['perto', 1, 1], ['medio', 1, 3], ['longe', 1, 1], ['longe', 2, 5], ['longe', 3, 10]]) {
  const co = casa(12, { plan, truck, lvl, xp: M.levelXp(lvl - 1), sal: 420 + 105 * lvl });
  let rep = 0;
  for (let h = 1; h <= 240; h++) { M.settle(co, T0 + h * H); for (const d of co.staff) if (d.cond < 50) { rep += M.repairCost(d); d.cond = 100; } }
  const real = (co.box - rep) / 2880;
  ok(`lucro positivo: ${plan}, caminhão ${truck}, nível ${lvl}`, real > 0, `${f(real)}/h por motorista`);
}
/* ---------- 30 dias, 3 visitas por dia ---------- */
function mes(o) {
  let q = 7;
  const rnd = () => ((q = (q * 48271 + 11) % 2147483647) / 2147483647);
  const s = M.fresh(o.start ?? 0), co = (s.co = M.newCompany(T0));
  if (o.start) M.hire(co, M.candidates(co)[0], 0).truck = 1;
  const buy = (n) => s.money >= n && ((s.money -= n), true);
  let min = s.money;
  const marcos = [];
  let m = 0;
  for (let v = 1; v <= 90; v++) {
    M.settle(co, T0 + v * 8 * H);
    s.money += M.collect(co, s.money);
    m += o.min / 3;
    while (m > 0) {
      const b = M.board(s.day, s.town);
      const j = o.good ? [...b].sort((x, y) => y.pay / M.driveMin(y) - x.pay / M.driveMin(x))[0] : b[Math.floor(rnd() * b.length)];
      if (o.waste) s.money = Math.max(0, s.money - j.pay * o.waste);
      const t = M.bill(j, o.dmg, (j.km / o.v) * 3600).total;
      s.money += t; co.xp += t; s.trips++; s.km += j.km; s.day++; s.town = j.to; co.auctions++; co.gold += j.gold ? 1 : 0;
      m -= M.driveMin(j) + 1.5;
    }
    while (M.goalNow(s).done) M.claimGoal(s);
    for (let g = 0; o.staff && g < 9; g++) {
      for (const d of co.staff) if (d.truck && d.cond < 60 && !o.dumb && buy(M.repairCost(d))) d.cond = 100;
      const best = (d) => (d.plan = o.dumb ? 'longe' : ['perto', 'medio', 'longe'].sort((a, b) => M.perHour(co, d, b) - M.perHour(co, d, a))[0]);
      const semt = co.staff.find((d) => !d.truck), up = co.staff.find((d) => d.truck && d.truck < 3);
      const c = M.candidates(co)[o.dumb ? 2 : 0];
      if (semt) { if (!buy(M.TRUCKS[1].price)) break; semt.truck = 1; best(semt); }
      else if (co.staff.length < M.slotsOf(co)) { if (s.money < c.fee + (o.dumb ? 0 : 18000)) break; buy(c.fee); M.hire(co, c, s.town); }
      else if (co.office < 4) { if (!buy(M.OFFICE[co.office + 1].price)) break; co.office++; }
      else if (co.sec < 3) { if (!buy(M.SECRETARY[co.sec + 1])) break; co.sec++; }
      else if (up) { if (!buy(M.TRUCKS[up.truck + 1].price)) break; up.truck++; co.staff.forEach(best); }
      else break;
    }
    min = Math.min(min, s.money);
    if ([3, 21, 42, 90].includes(v)) marcos.push(`dia ${v / 3}: ${f(s.money)}${o.staff ? ` (${co.staff.length} mot., escr. ${co.office}, secr. ${co.sec})` : ''}`);
  }
  console.log(`   ${o.n}\n     ${marcos.join(' · ')}`);
  return { s, min };
}
const bem = mes({ n: 'bem, 45 min por dia, com empresa', min: 45, good: 1, dmg: 3, v: 66, staff: 1 });
mes({ n: 'bem, 45 min por dia, sem empresa', min: 45, good: 1, dmg: 3, v: 66 });
const mal = mes({ n: 'mal, 20 min por dia: bate, atrasa, joga fora em leilão, não conserta', min: 20, dmg: 60, v: 40, waste: 0.35, staff: 1, dumb: 1 });
const so = mes({ n: 'só funcionários (começa com 20 mil e 1 motorista com caminhão)', min: 0, start: 20000, staff: 1 });
ok('bem: cresce sem explodir', bem.s.co.staff.length >= 6 && bem.s.money < 2e7);
ok('mal: nunca fica negativo nem para de ganhar', mal.min >= 0 && mal.s.co.xp > 0);
ok('só funcionários: cresce devagar', so.s.co.staff.length >= 3 && so.min >= 0);
/* ---------- save antigo ---------- */
const trip = { job: { id: 31, cargo: 'cafe', from: 0, to: 7, km: 6.1, pay: 1700, hour: 9, sky: 'clear', seed: 55 }, s: 900, dmg: 2, sec: 80 };
mem['bw-ouro'] = JSON.stringify({ sel: 0, best: 2, slots: [{ money: 4321, day: 3, town: 7, trips: 2, km: 12, look: { body: '#ff0000' }, cam: 1, trip, last: 1, v: 1 }] });
const v = M.load().slots[0];
ok('save antigo abre com empresa nova e viagem no meio', v.money === 4321 && v.co.staff.length === 0 && v.v === 2 && v.look.body === '#ff0000' && M.paperOf(v.trip.job) === 12);
console.log(ruins ? `\n${ruins} falha(s)` : '\ntudo certo');
process.exit(ruins ? 1 : 0);
