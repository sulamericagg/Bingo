/* Robô que joga o Palheiro Maluco sozinho (ou em turma) e mede o ritmo: compras, agulhas, palheiros.
 * Joga como uma pessoa sem pressa: anda, erra a mira, pensa antes de comprar. Uso: node scripts/dev/palha-robo.mjs */
import { HEAPS, MACH, MOUTH, NODES, type MachId } from '../../src/games/palha/data';
import { STEP, World, type Player } from '../../src/games/palha/sim/world';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
const N = Number(args.n ?? 1);
const HOURS = Number(args.h ?? 5);
/** montagem que o robô faz, na ordem: [tipo, gx, gz, r] */
const PLAN: [MachId, number, number, number][] = [
  // linha 1 (gz 9, ao lado do palheiro → leste → desce até a boca)
  ['est', 18, 9, 1], ['est', 18, 10, 1], ['est', 18, 11, 1], ['est', 17, 9, 0], ['est', 16, 9, 0], ['plat', 14, 9, 0],
  ['rolo', 16, 9, 0], ['fardo', 16, 9, 0],
];
interface Bot { p: Player; st: 'dig' | 'go' | 'pour' | 'back' | 'shop' | 'cartgo'; wait: number; tx: number; tz: number; think: number }

function run(seed: number, log: boolean) {
  const w = new World(seed);
  const bots: Bot[] = [];
  for (let i = 0; i < N; i++) bots.push({ p: w.join('b' + i, 'B' + i, 'bloop'), st: 'dig', wait: i * 0.3, tx: 0, tz: 0, think: 0 });
  w.newGame(N);
  let sd = seed * 7 + 1;
  const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const mark: { t: number; k: string }[] = [];
  let lastBuy = 0;
  let maxGap = 0;
  const gaps: number[] = [];
  const m = (t: number) => (t / 60).toFixed(1);
  const step = (b: Bot) => {
    const p = b.p;
    if (b.wait > 0) return void (b.wait -= STEP);
    const S = w.st;
    const cart = w.ents.find((e) => e.k === 'cart' && (!e.a || e.a === p.id));
    // achado à vista? pega
    const it = w.items.find((i) => i.s && Math.hypot(i.x - p.x, i.z - p.z) < 9 && !p.ent);
    if (it) {
      const d = Math.hypot(it.x - p.x, it.z - p.z);
      if (d < 3) w.cmd(p.id, ['pick', it.id]);
      else { p.x = it.x; p.z = it.z + 1; }
      b.wait = d / (S.speed * 0.8) + 0.8;
      if (p.ent) { b.st = 'cartgo'; }
      return;
    }
    // compra: a mais barata que dá (pensa um pouco)
    if (b === bots[0] && w.t - b.think > 6) {
      b.think = w.t;
      const opts: { c: number; f: () => void; k: string }[] = [];
      for (const n of NODES) {
        const lv = w.up[n.id] ?? 0;
        if (n.st > w.stage || (n.req && !w.up[n.req]) || lv >= n.cost.length) continue;
        opts.push({ c: n.cost[lv], k: n.id + (n.cost.length > 1 ? lv + 1 : ''), f: () => w.cmd(p.id, ['buy', n.id]) });
      }
      opts.sort((a, c) => a.c - c.c);
      const o = opts[0];
      if (o && w.money >= o.c) {
        const before = w.money;
        o.f();
        if (w.money < before) {
          mark.push({ t: w.t, k: `${o.k} (${o.c})` });
          gaps.push(w.t - lastBuy);
          maxGap = Math.max(maxGap, w.t - lastBuy);
          lastBuy = w.t;
          b.wait = 4;
          return;
        }
      }
      if (w.up.esteira && args.fab !== '0') buildFactory(w, p.id, mark, () => { gaps.push(w.t - lastBuy); lastBuy = w.t; });
    }
    if (w.canBell && b === bots[0]) {
      mark.push({ t: w.t, k: `=== palheiro ${w.hi + 1} pronto (${Math.round(w.cleared * 100)}% limpo, ${w.money} moedas)` });
      w.cmd(p.id, ['bell']);
      b.wait = 12;
      return;
    }
    const e = p.ent ? w.ents.find((q) => q.id === p.ent) : null;
    if (e) {
      // levando carrinho/abóbora
      const d = Math.hypot(MOUTH.x - 2.2 - p.x, MOUTH.z - p.z);
      if (b.st !== 'pour') {
        const v = S.speed * S.cartSpeed * (e.k === 'big' ? (e.b ? 0.8 : 0.45) : 1) * 0.85;
        b.wait = d / v + 1;
        p.x = MOUTH.x - 2.2; p.z = MOUTH.z; e.x = p.x + 0.9; e.z = p.z;
        b.st = 'pour';
        return;
      }
      w.cmd(p.id, ['pour', 'b']);
      b.wait = 0.25;
      if (!p.ent) { b.st = 'dig'; return; }
      if (e.n < 1) {
        // volta com o carrinho
        const hx = w.def.x + w.def.rx * 0.8; 
        b.wait = Math.hypot(hx - p.x, 1 - p.z) / (S.speed * S.cartSpeed * 0.85) + 1;
        p.x = hx; p.z = 0.5; e.x = hx - 0.8; e.z = 0.3;
        w.cmd(p.id, ['rel', Math.round(e.x * 1000), Math.round(e.z * 1000), 0]);
        b.st = 'dig';
      }
      return;
    }
    if (b.st === 'pour') {
      if (p.n < 1) { b.st = 'dig'; b.wait = Math.hypot(w.def.x + 2 - p.x, w.def.z - p.z) / (S.speed * 0.85) + 0.5; return; }
      w.cmd(p.id, ['pour', 'b']);
      b.wait = 0.25;
      return;
    }
    // cheio?
    const nc = w.nearCart(p, 3.2);
    const cartFull = cart && cart.n >= S.cart * 0.97;
    if (cart && cartFull && !p.ent && !cart.a) {
      p.x = cart.x; p.z = cart.z + 0.6;
      w.cmd(p.id, ['grab', cart.id]);
      b.st = 'cartgo';
      b.wait = 1.5;
      return;
    }
    if (!nc && p.n >= S.cap * 0.97) {
      b.wait = Math.hypot(MOUTH.x - 2 - p.x, MOUTH.z - p.z) / (S.speed * 0.85) + 0.7;
      p.x = MOUTH.x - 2; p.z = MOUTH.z;
      b.st = 'pour';
      return;
    }
    // cava: escolhe um ponto; se está quente, vai na direção da agulha
    const D = w.def;
    let best: { x: number; z: number } | null = null;
    for (const q of w.inside) if (!q.s) {
      const y = w.heap.at(b.tx, b.tz);
      const d = Math.hypot(q.x - b.tx, q.z - b.tz, q.y - y);
      if (d < S.heat) best = q;
    }
    if (best && rnd() < 0.45) { b.tx += (best.x - b.tx) * 0.35 + (rnd() - 0.5) * 0.5; b.tz += (best.z - b.tz) * 0.35 + (rnd() - 0.5) * 0.5; }
    else if (!b.tx || rnd() < 0.12 || w.heap.at(b.tx, b.tz) < 0.05) {
      let ok = false;
      for (let k = 0; k < 40 && !ok; k++) {
        const a = -0.6 + rnd() * 2.4; const r = Math.sqrt(rnd());
        b.tx = D.x + Math.cos(a) * D.rx * r; b.tz = D.z + Math.sin(a) * D.rz * r;
        ok = w.heap.at(b.tx, b.tz) > 0.1;
      }
      if (!ok) { // varre qualquer canto
        let bh = 0; for (let c = 0; c < w.heap.h.length; c += 7) if (w.heap.h[c] > bh) { bh = w.heap.h[c]; [b.tx, b.tz] = World.cellPos(c); }
      }
    } else { b.tx += (rnd() - 0.5) * 0.5; b.tz += (rnd() - 0.5) * 0.5; }
    const d = Math.hypot(b.tx - p.x, b.tz - p.z);
    if (d > 2.5) {
      const nx = b.tx + ((p.x - b.tx) / d) * 1.8, nz = b.tz + ((p.z - b.tz) / d) * 1.8;
      const dc = cart && !cart.a && w.up.carrinho ? 0 : 0;
      b.wait = Math.hypot(nx - p.x, nz - p.z) / (S.speed * 0.8) + 0.3 + dc;
      p.x = nx; p.z = nz;
      if (cart && !cart.a && !p.n) { if (Math.hypot(cart.x - p.x, cart.z - p.z) > 2.4) { b.wait += 1.5; cart.x = p.x + 0.9; cart.z = p.z + 0.9; } }
      return;
    }
    w.cmd(p.id, ['dig', Math.round(b.tx * 1000), Math.round(b.tz * 1000)]);
    b.wait = S.scoopT * 1.1;
  };
  const perHeap: string[] = [];
  let first = 0;
  while (w.t < HOURS * 3600 && !w.done) {
    for (const b of bots) step(b);
    w.step(STEP);
    for (const e of w.seen) if (e[0] === 'k') {
      if (String(e[4])[0] === 'n') { mark.push({ t: w.t, k: '* agulha ' + String(e[4]).slice(1) }); if (!first) first = w.t; }
    }
    w.seen.length = 0; w.out.length = 0;
  }
  if (log) for (const q of mark) console.log(m(q.t).padStart(6), q.k);
  gaps.sort((a, b) => a - b);
  console.log(`semente ${seed} n=${N}: 1ª agulha ${m(first)} min · compras ${gaps.length} · intervalo mediano ${m(gaps[gaps.length >> 1])} · 90% ${m(gaps[Math.floor(gaps.length * 0.9)])} · maior ${m(maxGap)} · fim ${w.done ? m(w.t) + ' min' : 'não (' + m(w.t) + ')'} · palheiros ${mark.filter((q) => q.k.startsWith('===')).map((q) => m(q.t)).join('/')} · achados ${Object.values(w.finds).reduce((a, b) => a + (b ?? 0), 0)} ${perHeap.join(' ')}`);
}
/** monta uma linha simples e vai completando conforme o dinheiro */
function buildFactory(w: World, id: string, mark: { t: number; k: string }[], bought: () => void) {
  const want: [MachId, number, number, number][] = [];
  for (const x of [18]) for (const z of [11, 10, 9, 8, 7, 6]) want.push(['est', x, z, 1]);
  want.push(['est', 17, 6, 0], ['est', 16, 6, 0], ['est', 15, 6, 0], ['est', 14, 6, 0], ['est', 13, 6, 0]);
  // máquinas em linha na descida: entram no lugar de duas esteiras
  const line: [MachId, number, number, number][] = [['plat', 12, 6, 0], ['rolo', 14, 6, 0], ['fardo', 16, 6, 0], ['ger', 21, 5, 1], ['garra', 11, 5, 1], ['tijolo', 18, 7, 1], ['garra', 11, 7, 3], ['asp', 13, 7, 3], ['pen', 18, 9, 1], ['ger', 22, 5, 1], ['scan', 14, 4, 0], ['sep', 13, 4, 0]];
  const have = (k: MachId, x: number, z: number) => w.fab.at(x, z)?.k === k;
  if (!w.fab.parts.length && w.money > 6000) { for (const q of want) w.cmd(id, ['make', ...q]); mark.push({ t: w.t, k: 'linha de esteiras' }); bought(); }
  for (const q of line) {
    if (have(q[0], q[1], q[2])) continue;
    if (MACH[q[0]].st > w.stage || (MACH[q[0]].st === 4 && !w.up.gerador)) break;
    if (w.money < w.priceOf(q[0])) break;
    const cells = MACH[q[0]].len === 2 ? [[q[1], q[2]], [q[1] + [1, 0, -1, 0][q[3]], q[2] + [0, 1, 0, -1][q[3]]]] : [[q[1], q[2]]];
    const er = w.canPlace(q[0], q[1], q[2], q[3]);
    if (er === 'palha') continue;
    for (const [x, z] of cells) if (w.fab.at(x, z)?.k === 'est') w.cmd(id, ['undo', x, z]);
    const c = w.priceOf(q[0]);
    w.cmd(id, ['make', ...q]);
    if (have(q[0], q[1], q[2])) { mark.push({ t: w.t, k: `# ${q[0]} (${c})` }); bought(); }
    else if (args.v) mark.push({ t: w.t, k: `x ${q[0]} ${w.canPlace(q[0], q[1], q[2], q[3])}` });
    return;
  }
}
void PLAN; void HEAPS;
const seeds = String(args.s ?? '1,2,3').split(',').map(Number);
seeds.forEach((s, i) => run(s, i === 0 && args.log !== '0'));
