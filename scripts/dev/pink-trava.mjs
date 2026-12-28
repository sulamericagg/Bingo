// Joga 3 dias gastando errado de propósito (várias sementes) e prova que o jogo nunca trava.
// Uso: node scripts/dev/pink-trava.mjs [shop,grocery] [sementes=3]   (precisa de `npx vite --port 5414`)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const modes = (process.argv[2] || 'shop,grocery').split(',');
const SEEDS = +(process.argv[3] || 3);
const BASE = process.env.PINK_URL || 'http://127.0.0.1:5414/scripts/dev/pink.html';
let bad = 0;
const ok = (n, v, x = '') => { if (!v) bad++; console.log(`${v ? 'ok   ' : 'FALHA'} ${n}${x !== '' ? ' · ' + x : ''}`); };
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

/** jogador dentro da página: só usa as mesmas funções dos botões */
function player(seed) {
  let a = seed * 7919 + 17;
  const R = () => ((a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const pick = (l) => l[Math.floor(R() * l.length)];
  const p = window.__pink, s = p.shop, S = p.s, cat = Object.fromEntries(window.__pinkCat.map((x) => [x.id, x]));
  const floor = () => s.store.front;
  const aim = (x, z) => { const e = s.e, old = e.floorHit; e.floorHit = () => ({ x, z }); if (s.build) s.build.key = ''; s.updateBuild(); e.floorHit = old; };
  const zB = () => s.stageZB;
  const place = (anywhere) => {
    const fb = floor();
    const x0 = Math.max(-5, fb.x0), x1 = Math.min(5, fb.x1);
    if (!s.build) return 'nada';
    for (let k = 0; k < 90 && s.build; k++) {
      const x = x0 + R() * (x1 - x0), z = zB() + R() * -zB();
      // fica em algum chão livre perto
      const [i, j] = s.nav.nearestFree(x0 + R() * (x1 - x0), zB() + 0.5 + R() * (-zB() - 1));
      s.e.fp.place(s.nav.x0 + (i + 0.5) * 0.25, s.nav.z0 + (j + 0.5) * 0.25);
      if (R() < 0.3) s.rotateBuild();
      aim(x, z);
      if (s.build.ok) { s.placeBuild(); p.sim(0.1); return 'ok'; }
      if (anywhere && k > 25) break;
    }
    s.cancelBuild();
    return 'sem lugar';
  };
  const stupid = () => {
    const furn = [...document.querySelectorAll('.pk-tab [data-f]')];
    void furn;
    const r = R();
    if (r < 0.45) {
      // móvel qualquer que o dinheiro dá (de preferência enfeite)
      const l = window.__F.filter((f) => f.lvl <= S.lvl && f.price <= S.money && f.group !== 'checkout' && f.kind !== 'bin' && window.__L[S.kind === 'grocery' ? 'g' : 's'].includes(f.kind));
      if (l.length) { s.buyFurniture(pick(l).kind); place(true); }
    } else if (r < 0.6) s.renov(pick(['floor', 'sign', 'light']), pick(['tile', 'concrete', 'simple', 'box', 1, 2]));
    else if (r < 0.75) {
      // pedido enorme de um produto que não tem onde pôr
      const l = window.__pinkCat.filter((x) => x.lvl <= S.lvl && x.cost * x.box <= S.money && (S.kind === 'grocery') === (x.kind === 'grocery'));
      if (l.length) { const x = pick(l); s.order({ [x.id]: Math.max(1, Math.floor(S.money / (x.cost * x.box))) }); }
    } else if (r < 0.82) { for (const x of window.__pinkCat) s.setPrice(x.id, 1.6); }
    else if (r < 0.9) { const l = s.e.phys.items.find((i) => i.kind === 'box'); if (l && !s.e.carry) { s.e.pickUp(l); s.toBin(); } }
    else if (r < 0.95 && s.furn.length) { const f = pick(s.furn); if (s.canMove(f)) { s.startBuild(f.sv.k, f, 0); s.sellBuild(); } }
    else S.money = Math.max(0, S.money - 200 * R()); // multa, conserto, roubo…
  };
  /** segue o que o jogo pede até poder abrir; devolve a falha ou '' */
  const recover = () => {
    for (const x of window.__pinkCat) s.setPrice(x.id, 1);
    let loans = 0;
    for (let k = 0; k < 14; k++) {
      const n = s.missing();
      if (!n) break;
      if (S.money < n.cost) { if (!s.borrow()) return `preciso de ${n.k} (${n.cost}), tenho ${S.money} e o banco não empresta`; loans++; continue; }
      if (n.furn) {
        s.buyFurniture(n.furn);
        if (place(false) !== 'ok') {
          // loja lotada: vende um enfeite
          const f = s.furn.find((f) => f.def.group !== 'checkout' && f.def.group !== 'shelf') ?? s.furn.find((f) => f.def.group !== 'checkout');
          if (!f) return 'sem lugar para ' + n.furn;
          s.startBuild(f.sv.k, f, 0); s.sellBuild();
        }
      } else if (!s.order({ [n.prod]: 1 })) return 'não consegui pedir ' + n.prod;
    }
    if (s.missing()) return 'ainda falta ' + JSON.stringify(s.missing());
    // espera o caminhão e repõe
    for (let i = 0; i < 60 && !s.furn.some((f) => f.sv.s.some((v) => v && v[1] > 0)); i++) {
      p.sim(1);
      if (s.e.carry) s.drop();
      for (const l of [...s.e.phys.items]) {
        if (l.kind !== 'box' || !(l.data.n > 0) || !cat[l.data.p]) continue;
        const f = s.furn.find((f) => f.slots.length && window.__acc(cat[l.data.p], f.sv.k) && f.sv.s.some((v) => !v));
        if (!f) continue;
        s.e.pickUp(l); if (!l.data.open) s.openBox(l);
        for (let si = 0; si < f.sv.s.length && l.data.n > 0; si++) for (let q = 0; q < 6 && l.data.n > 0; q++) { s.stockOne(f, si); p.sim(0.3); }
        s.drop();
        break;
      }
    }
    if (!s.furn.some((f) => f.sv.s.some((v) => v && v[1] > 0))) return 'não consegui repor nada';
    return '';
  };
  return { R, stupid, recover };
}

for (const mode of modes)
  for (let seed = 1; seed <= SEEDS; seed++) {
    console.log(`\n== ${mode} · semente ${seed}`);
    const page = await b.newPage({ viewport: { width: 640, height: 300 } });
    await page.routeWebSocket(/./, () => {});
    page.on('pageerror', (e) => ok('sem erro de página', false, e.message.slice(0, 200)));
    await page.goto(`${BASE}?debug&intro=0&pktier=0`);
    await page.waitForFunction(() => window.__pinkGame, null, { timeout: 90000 });
    await page.evaluate((m) => window.__pinkGame.start(m, 0, true), mode);
    await page.waitForFunction(() => window.__pink, null, { timeout: 60000 });
    await page.evaluate(async () => {
      const d = await import('/src/games/pink/data.ts');
      const r = await import('/src/games/pink/regras.ts');
      window.__F = Object.values(d.FURN); window.__L = { g: d.GROCERY_FURN, s: d.SHOP_FURN }; window.__acc = r.accepts;
      window.__pink.shop.e.paused = true;
    });
    await page.evaluate(`window.__mk = ${player.toString()}`);
    if (seed === 1) {
      // regras puras: troco e produto × móvel
      const r = await page.evaluate(async () => {
        const m = await import('/src/games/pink/money.ts'), g = await import('/src/games/pink/regras.ts');
        const badPay = [];
        for (let c = 50; c <= 30000; c += 10) for (let k = 0; k < 3; k++) {
          const n = m.customerNote(c), t = n.reduce((a, b) => a + b, 0);
          const full = Object.fromEntries(m.DENOMS.map((d) => [d, 400]));
          if (t < c || n.some((x) => !m.DENOMS.includes(x)) || (t - c) % 10 || !m.makeChange(full, t - c)) badPay.push([c, n]);
        }
        const p = window.__pink, lost = window.__pinkCat.filter((x) => !g.placesFor(x).some((k) => window.__F.find((f) => f.kind === k).lvl <= x.lvl || k === 'shelf')).map((x) => x.name + ' ★' + x.lvl);
        const cafe = window.__pinkCat.find((x) => /caf/i.test(x.name) && x.kind === 'grocery');
        void p;
        return { badPay: badPay.length, ex: badPay.slice(0, 3), lost, cafe: cafe ? [cafe.name, g.accepts(cafe, 'crate')] : null };
      });
      ok('troco sempre existe (B$ 0,50 a 300)', r.badPay === 0, JSON.stringify(r.ex));
      ok('todo produto liberado tem um móvel liberado', !r.lost.length, r.lost.join(', '));
      if (r.cafe) ok('café não entra no hortifrúti', r.cafe[1] === false, r.cafe[0]);
    }
    for (let day = 1; day <= 3; day++) {
      const r = await page.evaluate(({ seed, day }) => {
        const p = window.__pink, s = p.shop, S = p.s;
        p.tp(0, -2); p.sim(0.5); if (S.tut < 1) S.tut = 1;
        const M = window.__mk(seed * 10 + day);
        const m0 = S.money;
        for (let i = 0; i < 28; i++) { M.stupid(); p.sim(0.2); }
        const broke = S.money, furn = s.furn.length;
        const need = s.missing()?.k ?? '-';
        const fail = M.recover();
        const loan = S.loan ?? 0;
        if (fail) return { fail, m0, broke, furn, need };
        const c0 = S.totalCust, sold0 = s.day.sold;
        if (s.tablet) s.closeTablet();
        p.open();
        if (p.phase() !== 'open') return { fail: 'não abriu', broke, furn, need };
        // dia inteiro: atende quem chega; no meio, tenta ficar preso
        let wall = 0;
        const RR = M.R;
        for (let i = 0; i < 1500 && p.phase() !== 'summary'; i++) {
          p.sim(1);
          s.hud.closePanel?.();
          if (p.serveNow()) { p.ckAuto(); p.sim(0.2); }
          if (i % 25 === 0) {
            const fb = s.store.front;
            s.e.fp.place(Math.max(-5, fb.x0) + RR() * 5, s.stageZB + RR() * -s.stageZB);
            p.sim(0.6);
            const { x, z } = s.e.fp;
            if (s.e.boxes.some((b) => x > b.x0 + 0.07 && x < b.x1 - 0.07 && z > b.z0 + 0.07 && z < b.z1 - 0.07)) wall++;
          }
          if (p.phase() === 'open' && s.hour >= 20) p.open();
        }
        const out = { m0: Math.round(m0), broke: Math.round(broke), furn, need, loan, cust: S.totalCust - c0, sold: s.day.sold - sold0, phase: p.phase(), money: S.money, owe: S.loan ?? 0, wall };
        return out;
      }, { seed, day });
      const good = !r.fail && r.phase === 'summary' && r.sold > 0 && r.money >= 0 && !r.wall;
      ok(`dia ${day}`, good, JSON.stringify(r));
      if (!good) break;
      await page.evaluate(() => window.__pink.shop.sleep());
      await page.waitForFunction(() => window.__pink.phase() === 'prep', null, { timeout: 15000 });
    }
    await page.close();
  }
await b.close();
console.log(bad ? `\n${bad} FALHA(S)` : '\ntudo ok');
process.exit(bad ? 1 : 0);
