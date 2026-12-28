// Joga o Bloop Pink de ponta a ponta e confere cada item de docs/PINK-DONO.md (sem gravar prints).
// Uso: node scripts/dev/pink-dia.mjs [shop,grocery,factory]   (precisa de `npx vite --port 5414`; PINK_URL troca)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const modes = (process.argv[2] || 'shop,grocery,factory').split(',');
const BASE = process.env.PINK_URL || 'http://127.0.0.1:5414/scripts/dev/pink.html';
let bad = 0;
const ok = (n, v, x = '') => { if (!v) bad++; console.log(`${v ? 'ok   ' : 'FALHA'} ${n}${x !== '' ? ' · ' + x : ''}`); };
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function open(mode) {
  const page = await b.newPage({ viewport: { width: 844, height: 390 } });
  await page.routeWebSocket(/./, () => {});
  page.on('pageerror', (e) => ok('sem erro de página', false, e.message.slice(0, 200)));
  await page.goto(`${BASE}?debug&intro=0&pktier=0`);
  await page.waitForFunction(() => window.__pinkGame, null, { timeout: 90000 });
  await page.evaluate((m) => window.__pinkGame.start(m, 0, true), mode);
  await page.waitForFunction((m) => (m === 'factory' ? window.__pinkF : window.__pink), mode, { timeout: 60000 });
  // relógio só pelo teste: o quadro normal fica parado
  await page.evaluate((m) => { (m === 'factory' ? window.__pinkF.f : window.__pink.shop).e.paused = true; }, mode);
  return page;
}

async function store(mode) {
  console.log(`\n== ${mode}`);
  const page = await open(mode);
  const ev = (f, a) => page.evaluate(f, a);
  let r = await ev(() => { const p = window.__pink; return { m: p.s.money, day: p.s.day, garage: p.shop.store.isGarage, tut: p.s.tut }; });
  ok('começa numa garagem pequena, dia 1', r.garage && r.day <= 1, `B$ ${r.m}`);
  // passo a passo do tutorial, pelas mesmas funções dos botões
  r = await ev(() => {
    const p = window.__pink, s = p.shop;
    p.tp(0, -2); p.sim(0.2); const a = p.s.tut;
    s.openTablet(); s.closeTablet(); const c = p.s.tut;
    const place = (k) => {
      s.buyFurniture(k); if (!s.build) return 'sem dinheiro';
      const fb = s.store.front;
      for (let z = -1.7; z > -5.5; z -= 0.25) for (const x of [fb.x0 + 0.6, fb.x1 - 0.6, 0]) for (let q = 0; q < 4; q++) {
        s.build.r = q; const e = s.e, old = e.floorHit; e.floorHit = () => ({ x, z }); p.tp(x > 0 ? x - 1.6 : x + 1.6, z); s.updateBuild(); e.floorHit = old;
        if (s.build.ok) { s.placeBuild(); return 'ok'; }
      }
      s.cancelBuild(); return 'sem lugar';
    };
    const shelf = place('shelf'), ck = place('checkout');
    return { a, c, shelf, ck, tut: p.s.tut, m: p.s.money };
  });
  ok('entrar, abrir o tablet, comprar prateleira e caixa', r.a === 1 && r.c === 2 && r.shelf === 'ok' && r.ck === 'ok' && r.tut === 3, JSON.stringify(r));
  r = await ev(() => {
    const p = window.__pink, s = p.shop;
    const list = Object.values(s.furn[0].slots).length;
    const all = window.__pinkProducts?.() ?? null;
    void all; void list;
    s.openTablet('shop'); s.tablet.go('shop', false);
    const q = s.tablet.el ?? document.querySelector('.pk-tab');
    const add = [...document.querySelectorAll('.pk-tab [data-p]')].filter((e) => !e.closest('.lock')).slice(0, 2);
    add.forEach((e) => { const id = e.dataset.p; document.querySelector(`.pk-tab [data-p="${id}"]`).click(); });
    void q;
    const can = document.querySelector('.pk-tab [data-a=order]'); can?.click(); s.closeTablet();
    const t = p.s.tut; let boxes = 0;
    for (let i = 0; i < 80 && !boxes; i++) { p.sim(1); boxes = s.e.phys.items.filter((l) => l.kind === 'box' && l.data.n > 0).length; }
    p.sim(20);
    return { t, boxes: s.e.phys.items.filter((l) => l.kind === 'box' && l.data.n > 0).length, m: p.s.money };
  });
  ok('pedir estoque no site e o caminhão entregar', r.t === 4 && r.boxes >= 1, JSON.stringify(r));
  r = await ev(() => {
    const p = window.__pink, s = p.shop;
    let put = 0;
    for (const l of [...s.e.phys.items].filter((x) => x.kind === 'box' && x.data.n > 0)) {
      const f = s.furn.find((x) => x.slots.length && x.slots.some((sl) => !x.sv.s[sl.i]));
      if (!f) break;
      const si = f.slots.find((sl) => !f.sv.s[sl.i]).i;
      s.e.pickUp(l); s.openBox(l); p.sim(0.3);
      for (let i = 0; i < 40 && s.e.carry?.data.n > 0; i++) { const n = s.e.carry.data.n; s.stockOne(f, si); p.sim(0.25); if (s.e.carry?.data.n === n) break; }
      put += f.sv.s[si]?.[1] ?? 0; s.drop(); p.sim(0.2);
    }
    return { put, tut: p.s.tut };
  });
  ok('abrir a caixa e repor a prateleira', r.put > 0 && r.tut === 5, JSON.stringify(r));

  r = await ev(() => { const p = window.__pink; p.shop.toggleOpen(); return p.phase(); });
  ok('virar a plaquinha abre a loja', r === 'open');

  // vendas: dinheiro com troco na mão, Pix e cartão
  for (const pay of ['cash', 'pix', 'card']) {
    r = await ev(async (pay) => {
      const p = window.__pink, s = p.shop;
      s.spawnT = 999; for (const g of p.s.goals) g.done = true; s.custs.splice(0).forEach((c) => c.w.dispose());
      p.fill(); p.sim(0.2);
      const m0 = p.s.money; const tl = () => Object.entries(p.s.till).reduce((a, [k, n]) => a + k * n, 0); const t0 = tl();
      let c = null;
      for (let k = 0; k < 12 && !(c && c.st === 'queue' && c.w.arrived); k++) {
        if (!c || c.st === 'leave' || c.st === 'gone') { p.cust(1); c = s.custs[s.custs.length - 1]; c.thief = false; c.pay = pay; c.patience = 999; c.wants = c.wants.slice(0, 1); c.mood = 99; }
        p.sim(6);
      }
      if (!p.serveNow()) return { e: 'ninguém na fila', st: c?.st };
      const el = () => document.querySelector('.pk-ck'); let n = 0;
      while (el().querySelector('.item.next') && n++ < 20) el().querySelector('.item.next').click();
      const tot = Math.round(s.ck.total); let stacked = 0, wrongBlocked = null;
      if (pay === 'cash') {
        // troco errado não passa
        const tray = [...el().querySelectorAll('.tray:not(.empty)')].filter((e) => +e.dataset.m !== s.ck.change).pop(); tray.click(); el().querySelector('[data-a=give]').click(); wrongBlocked = !!el() || s.ck === null;
        el()?.querySelector('[data-a=undo]')?.click();
        const ch = s.ck.change; const D = [10000, 5000, 2000, 1000, 500, 200, 100, 50, 25, 10]; let rest = ch;
        for (const d of D) while (rest >= d && p.s.till[d] > 0) { el().querySelector(`[data-m="${d}"]`).click(); rest -= d; stacked++; }
        const pile = el().querySelectorAll('.stk i').length; if (pile !== stacked) return { e: 'pilha', pile, stacked };
        if (rest) return { e: 'sem troco', rest };
        el().querySelector('[data-a=give]').click();
      } else { el().querySelector('[data-a=card]').click(); await new Promise((q) => setTimeout(q, 900)); }
      return { tot, dBank: Math.round((p.s.money - m0) * 100), dTill: tl() - t0, stacked, wrongBlocked, left: !el() };
    }, pay);
    const good = !r.e && r.left && (pay === 'cash' ? r.dTill === r.tot && r.dBank === 0 : r.dBank === r.tot && r.dTill === 0);
    ok(pay === 'cash' ? 'troco: moedas e notas empilham no balcão, valor certo na gaveta' : `${pay}: cai na conta, não na gaveta`, good, JSON.stringify(r));
  }
  r = await ev(() => {
    const p = window.__pink, s = p.shop; const keep = { ...p.s.till };
    for (const k in p.s.till) p.s.till[k] = 0; p.s.till[100] = 0;
    const c = { basket: [s.constructor && null] }; void c;
    p.cust(1); const cu = s.custs[s.custs.length - 1]; cu.thief = false; cu.pay = 'cash'; cu.patience = 999; cu.mood = 99;
    for (let k = 0; k < 14 && !(cu.st === 'queue' && cu.w.arrived); k++) p.sim(5);
    if (!p.serveNow()) return { e: cu.st };
    const el = () => document.querySelector('.pk-ck'); let n = 0; while (el().querySelector('.item.next') && n++ < 20) el().querySelector('.item.next').click();
    const ask = !!el().querySelector('[data-a=ask]'), ch = s.ck.change; if (ask) el().querySelector('[data-a=ask]').click();
    const after = s.ck.pay; if (after === 'cash') el().querySelector('[data-a=give]')?.click(); else s.ck.autoComplete();
    Object.assign(p.s.till, keep); return { ask, ch, after };
  });
  ok('sem troco: "Tem trocado?" resolve', r.ask || r.ch === 0, JSON.stringify(r));

  // malote, banco, kit de troco
  r = await ev(() => {
    const p = window.__pink, s = p.shop; p.s.till[5000] = 4; s.closeTill(); const bag = s.e.carry?.data.v ?? 0; const m0 = p.s.money;
    s.openBank(); document.querySelector('[data-a=dep]').click(); const dep = Math.round((p.s.money - m0) * 100);
    s.openBank(); document.querySelector('[data-a=kit]').click(); const kit = s.e.carry?.data.bag; const c0 = p.s.till[25];
    s.aimInfo = { kind: 'putChange' }; s.doUse(true); return { bag, dep, kit, more: p.s.till[25] - c0 };
  });
  ok('fechar o caixa, depositar no banco, buscar troco e guardar na gaveta', r.bag > 0 && r.dep === r.bag && r.kit === 'change' && r.more > 0, JSON.stringify(r));

  // furto: jogador barra, segurança barra, ladrão escapa
  r = await ev(() => {
    const p = window.__pink, s = p.shop; const out = {};
    const thief = () => { p.fill(); p.cust(1); const c = s.custs[s.custs.length - 1]; c.thief = true; c.tried = true; const st = s.furn.flatMap((f) => f.sv.s).filter(Boolean)[0][0]; c.wants = [c.wants[0]].filter(Boolean); if (!s.findProduct(c.wants[0], c.w)) { s.custs.splice(s.custs.indexOf(c), 1); c.w.dispose(); return null; } void st; for (let i = 0; i < 40 && c.st !== 'escape'; i++) p.sim(1); return c; };
    let c = null; for (let i = 0; i < 8 && !c; i++) c = thief();
    out.sneak = c?.st; s.sec.catchThief(c, null); out.caught = c.st; out.n = s.day.caught; p.sim(6);
    c = null; for (let i = 0; i < 8 && !c; i++) c = thief(); const st0 = s.day.stolen; if (c) for (let i = 0; i < 20 && s.day.stolen === st0; i++) p.sim(1); out.stolen = s.day.stolen - st0;
    p.level(40); p.money(90000); s.hire('guard'); p.sim(25); const g = s.staff.find((x) => x.k === 'guard'); out.guardAt = [g.w.x.toFixed(1), g.w.z.toFixed(1)];
    c = null; const c0 = s.day.caught; let got = 0; for (let i = 0; i < 6 && !got; i++) { c = thief(); if (c) for (let j = 0; j < 12 && s.day.caught === c0; j++) p.sim(0.5); got = s.day.caught - c0; } out.guard = got;
    return out;
  });
  ok('ladrão esconde, corre e o jogador barra', r.sneak === 'escape' && r.caught === 'caught', JSON.stringify(r));
  ok('sem ninguém olhando, o ladrão leva', r.stolen === 1);
  ok('segurança no posto barra o ladrão', r.guard === 1);

  // assalto: ganhar, perder e alarme automático
  r = await ev(async () => {
    const p = window.__pink, s = p.shop; const out = {}; s.staff.filter((x) => x.k === 'guard').forEach((g) => g.w.dispose()); s.staff.splice(0); p.s.staff.length = 0;
    const go = () => { s.sec.robber?.w.dispose(); s.sec.robber = null; s.sec.spawnRobber(); for (let i = 0; i < 40 && s.sec.robber?.st === 'in'; i++) { const w = s.sec.robber.w; p.tp(w.x * 0.2, -2.2); p.sim(1); } };
    p.s.till[5000] = 3; go(); out.game = s.sec.robber?.st; const btn = document.querySelector('.pk-mgb'); out.kind = document.querySelector('.pk-mg')?.classList.contains('alarm') ? 'alarm' : 'spray';
    const t0 = performance.now(); while (document.querySelector('.pk-mgb') && performance.now() - t0 < 12000) { const m = document.querySelector('.pk-mg'); if (out.kind === 'spray' || m.classList.contains('away')) btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); await new Promise((q) => setTimeout(q, out.kind === 'spray' ? 60 : 50)); if (s.sec.robber?.st !== 'game') break; }
    out.win = p.s.till[5000]; out.st = s.sec.robber?.st; await new Promise((q) => setTimeout(q, 900));
    s.hud.closePanel(); go(); out.game2 = s.sec.robber?.st; await new Promise((q) => setTimeout(q, 200)); s.hud.closePanel(); await new Promise((q) => setTimeout(q, 1500)); out.lose = p.s.till[5000]; out.robbed = s.day.robbed;
    p.s.till[5000] = 3; p.s.sec = 5; go(); out.auto = p.s.till[5000]; out.autoSt = s.sec.robber?.st; p.s.sec = 0; for (let i = 0; i < 20 && s.sec.robber; i++) p.sim(1); return out;
  });
  ok('assalto: vencer o minigame salva o dinheiro', r.game === 'game' && r.win === 3, JSON.stringify(r));
  ok('assalto: não reagir perde só as notas do caixa', r.lose === 0 && r.robbed > 0);
  ok('segurança nível 5: alarme automático espanta', r.auto === 3 && r.autoSt === 'flee');

  // equipe: cada função no seu posto
  r = await ev(() => {
    const p = window.__pink, s = p.shop; s.custs.splice(0).forEach((c) => c.w.dispose()); const out = {};
    for (const k of ['cashier', 'cleaner', 'stocker', 'finance', 'stockMgr', 'guard']) { const n = s.staff.length; try { s.hire(k); } catch (e) { out[k] = 'erro ' + e.message; continue; } out[k] = s.staff.length > n ? 'veio' : 'não contratou'; }
    s.e.addDirt(0, -2.4, 'mud', 1); const d0 = s.e.dirt.length; const sh = s.furn.find((f) => f.slots.length && f.sv.s.some(Boolean)); const si = sh.sv.s.findIndex(Boolean); sh.sv.s[si][1] = 1; p.box(sh.sv.s[si][0], 1.2, -3); s.phase = 'open';
    p.sim(70); const c = s.staff.find((x) => x.k === 'cashier'); out.noCaixa = !!c?.ck && Math.hypot(c.w.x - s.cashierSpot(c.ck)[0], c.w.z - s.cashierSpot(c.ck)[1]) < 0.5; out.limpou = s.e.dirt.length < d0; out.repos = sh.sv.s[si]?.[1] > 1;
    const m0 = p.s.money; const cu0 = s.day.cust; p.cust(2); s.custs.forEach((x) => { x.thief = false; x.patience = 999; }); p.sim(90); out.atendeu = s.day.cust - cu0; void m0; return out;
  });
  ok('caixa contratada atende sozinha', r.noCaixa && r.atendeu > 0, JSON.stringify(r));
  ok('faxina limpa', r.limpou); ok('repositora repõe', r.repos);

  // provador e unhas
  r = await ev(async (mode) => {
    if (mode !== 'shop') return { skip: 1 };
    const p = window.__pink, s = p.shop; const out = {}; p.renov({ sz: 4, op: 4, hits: 0, walls: true, window: true, door: true }); p.place('testPerfume', 3, -8, 0); p.place('testNails', -3, -8, 0);
    const f = s.furn.find((x) => x.sv.k === 'testPerfume'), n = s.furn.find((x) => x.sv.k === 'testNails'); const cu = { help: { fam: 2, color: '#e8336f' }, wants: [], mood: 50, said: new Set(), id: 9999, w: { x: 0, z: 0 }, t: 0 };
    s.playerTest(f, cu); let g = 0; for (const el of document.querySelectorAll('.bt')) { el.click(); } for (let k = 0; k < 3 && document.querySelector('.bt'); k++) { const right = [...document.querySelectorAll('.bt')].filter((e) => !e.classList.contains('no'))[k]; const want = document.querySelector('.ask b')?.textContent.trim(); const hit = [...document.querySelectorAll('.bt')].find((e) => e.querySelector('.fn').textContent === want) ?? right; hit.click(); await new Promise((q) => setTimeout(q, 2300)); g++; } out.perfume = { mood: cu.mood, g };
    cu.help = { fam: 0, color: '#e8336f' }; cu.said.clear(); s.playerTest(n, cu); document.querySelector('.bot[data-c="#e8336f"]').click(); document.querySelectorAll('.nail').forEach((e) => e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))); const okb = document.querySelector('.nails [data-a=ok]'); out.ready = !okb.disabled; okb.click(); out.nails = cu.mood; return out;
  }, mode);
  if (!r.skip) { ok('provador de perfume: cliente reage ao cheiro certo', r.perfume.mood >= 70, JSON.stringify(r)); ok('mesa de unhas: pintar da cor pedida', r.ready && r.nails > r.perfume.mood); }

  // energia
  if (mode === 'grocery') {
    r = await ev(() => {
      const p = window.__pink, s = p.shop; const out = {}; p.place('fridge', 0, -3.4, 0); p.fill(); const cold = () => s.furn.filter((f) => f.def.cold).flatMap((f) => f.sv.s).filter(Boolean).length; s.phase = 'open';
      p.s.pw = { nb: false, gen: false }; out.a = cold(); s.hour = 10; s.power.forceOut(10, 2); for (const h of [10.01, 10.5, 11.2]) s.power.tick(h); out.off = !s.power.on; out.spoil = cold(); s.power.tick(12.1); out.back = s.power.on;
      p.fill(); p.s.pw.gen = true; s.power.forceOut(13, 2); for (const h of [13.01, 13.3, 14.4]) s.power.tick(h); out.gen = cold(); s.power.tick(15.1); return out;
    });
    ok('caiu a luz: gelados estragam; volta sozinha', r.a > 0 && r.off && r.spoil === 0 && r.back, JSON.stringify(r)); ok('gerador salva tudo', r.gen > 0);
  }

  // fim do dia, casa, dormir, banho, avaliações
  r = await ev(async () => {
    const p = window.__pink, s = p.shop; const w = (n) => new Promise((q) => setTimeout(q, n)); const out = { d0: p.s.day }; s.custs.splice(0).forEach((c) => c.w.dispose()); s.hud.closePanel(); if (s.e.carry) s.drop(); s.phase = 'open'; s.toggleOpen(); p.sim(1); out.sum = s.phase; out.txt = !!document.querySelector('.pk-sum');
    document.querySelector('[data-a=home]').click(); await w(700); out.home = s.home.inside(s.e.fp.x, s.e.fp.z); s.sleep(); await w(1000); out.d1 = p.s.day; out.bed = p.s.home.bed; out.dishes = p.s.home.dishes;
    p.s.home.fresh = 10; s.stinkTick(); out.stink = s.stinkSaid; p.s.rev.pend.length = 0; const R = s.custs; void R;
    for (let i = 0; i < 12; i++) { const c = { mood: 90, said: new Set(['pretty']), w: { look: '#ff8cc0|#c3a6ff|h_bow', x: 0, z: 0, go() {} }, ck: null, id: i }; s.custLeave(c, true); } out.pend = p.s.rev.pend.length; p.s.rev.last = p.s.day - 7; s.phase = 'summary'; s.sleep(); await w(900); out.pub = p.s.rev.pub.length; const h = s.reviewsPage(); out.page = /rv-photo/.test(h) && /rv-it/.test(h); s.leaveHome(); await w(700); out.street = s.e.fp.z > 0; return out;
  });
  ok('fechar: resumo do dia', r.sum === 'summary' && r.txt, JSON.stringify(r)); ok('ir para casa, dormir e acordar no dia seguinte', r.home && r.d1 === r.d0 + 1 && !r.bed && r.dishes > 0); ok('sem banho: aviso e reclamação', r.stink); ok('avaliações da semana com foto da fachada', r.pub > 0 && r.page); ok('descer para a rua', r.street);

  // crescer e comprar o prédio; salvar e abrir de novo
  r = await ev(() => {
    const p = window.__pink, s = p.shop; const out = {}; p.level(60); p.s.money = 9e6; const z0 = p.s.renov.sz; out.grow = s.renov('grow'); out.sz = p.s.renov.sz - z0; out.own = s.renov('own'); const sv = JSON.parse(JSON.stringify(p.save())); out.saved = sv.furn?.length ?? sv.f?.length; out.till = sv.till && Object.keys(sv.till).every((k) => [10000, 5000, 2000, 1000, 500, 200, 100, 50, 25, 10].includes(+k)); return out;
  });
  ok('comprar o prédio (e a sala do lado, se faltar)', r.own && p2(r), JSON.stringify(r)); ok('gaveta só com notas e moedas que existem', r.till);
  await page.close();
}
const p2 = (r) => r.grow === true ? r.sz === 1 : true;

async function factory() {
  console.log('\n== factory');
  const page = await open('factory');
  const r = await page.evaluate(async () => {
    const p = window.__pinkF, f = p.f; const out = {}; const w = (n) => new Promise((q) => setTimeout(q, n));
    for (let i = 0; i < 40 && !f.cur; i++) { p.sim?.(1); if (!f.cur) await w(200); }
    out.ticket = !!f.cur; if (f.cur) { p.fillBasket(); out.basket = f.basket.length; p.pack(); await w(300); out.boxUi = !!document.querySelector('.pk-box'); }
    const m0 = f.s.money; f.hud.closePanel(); p.parcelToTruck(3); p.sim?.(3); await w(600); p.dispatch(); for (let i = 0; i < 40 && f.s.money === m0; i++) { p.sim?.(1); await w(100); } out.pay = f.s.money - m0; out.api = Object.keys(p); return out;
  });
  ok('fábrica: pedido chega e os itens vão para a cesta', r.ticket && r.basket > 0, JSON.stringify(r)); ok('fábrica: montar caixa abre o minigame', r.boxUi); ok('fábrica: caminhão despachado paga', r.pay > 0);
  await page.close();
}
try {
  for (const m of modes) await (m === 'factory' ? factory() : store(m)).catch((e) => ok(`${m} até o fim`, false, e.message.slice(0, 400)));
} finally { await b.close(); }
console.log(bad ? `\n${bad} falha(s)` : '\ntudo certo');
process.exit(bad ? 1 : 0);
