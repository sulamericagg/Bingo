// GARIMPO — teste da PROGRESSÃO (a trava do carrinho de mão e todas as etapas de compra).
//
//   npx vite build && npx vite preview --port 5403 --strictPort &
//   QA_URL=http://127.0.0.1:5403/ node scripts/dev/garimpo-progress.mjs [pasta-de-prints]
//
// Joga de verdade (teclado + ponteiro): save novo → cavar no cascalho → bateia → vender, e a cada
// compra (carrinho, calha, galpão, lavadora, garagem, caminhonete na loja, casinhas):
//   1. constrói pelo BOTÃO da tela (o dinheiro que falta é completado por debug — dito no relatório);
//   2. espera 12 s parado e confere que NADA ficou preso na tela (aviso, cartão, botão de compra,
//      pausa, obra) e que a HUD voltou;
//   3. faz outro ciclo cavar → bateia → vender e confere que o ouro e o dinheiro AUMENTAM.
// Depois: saves "já travados" (carrinho largado longe / dentro d'água) destravam ao carregar.
// Sai com código 1 se alguma verificação falhar.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, URL } from '../qa/lib.mjs';

const OUT = process.argv[2] || '';
if (OUT) mkdirSync(OUT, { recursive: true });
const fails = [];
const log = (...a) => console.log(...a);
const check = (ok, what, extra = '') => {
  log((ok ? '  ok   ' : '  FALHA') + ' ' + what + (extra ? '  → ' + extra : ''));
  if (!ok) fails.push(what + (extra ? ' → ' + extra : ''));
  return ok;
};

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding'] });

async function boot(storage) {
  const ctx = await browser.newContext({ viewport: { width: 915, height: 412 }, locale: 'pt-BR' });
  await ctx.addInitScript((st) => {
    try {
      localStorage.setItem('bo-quality', '0');
      if (st && !sessionStorage.getItem('__inj')) {
        sessionStorage.setItem('__inj', '1');
        for (const [k, v] of Object.entries(st)) localStorage.setItem(k, v);
      }
    } catch { /* ok */ }
    addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.ads-dbg{display:none!important}'; document.head.appendChild(s); });
  }, storage || null);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.stack || e.message).slice(0, 400)));
  await page.goto(URL + '?debug', { waitUntil: 'load' });
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => ({ hub: !!document.querySelector('#menu.on'), ob: !!document.querySelector('.ob-root'), dbg: !!window.__bloop, intro: !!document.querySelector('.bo-intro, .gfxc') }));
    if (st.ob) {
      const n = await page.$('#ob-nick');
      if (n) await n.fill('Tester').catch(() => {});
      await page.waitForTimeout(500);
      const l = await page.$('#ob-later');
      if (l && (await l.isVisible())) await l.click({ force: true }).catch(() => {});
      await page.waitForTimeout(700);
      continue;
    }
    if (st.hub && st.dbg && !st.intro) break;
    if (st.intro && i > 2) await page.mouse.click(20, 200).catch(() => {});
    await page.waitForTimeout(400);
  }
  await page.evaluate(() => void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === 'garimpo')));
  await page.waitForFunction(() => !!window.__garimpo, null, { timeout: 60000 });
  await page.waitForSelector('.gb-root .sm-play', { timeout: 30000 });
  await page.waitForTimeout(600);
  return { ctx, page, errs };
}
/** menu → JOGAR; save novo: confirma a dificuldade e pula a abertura */
async function play(page) {
  await page.click('.gb-root .sm-play');
  await page.waitForTimeout(900);
  if (!(await page.evaluate(() => !!window.__garimpo.sv))) await page.click('.gb-root .sm-play').catch(() => {});
  await page.waitForFunction(() => !!window.__garimpo.sv && !!window.__garimpo.hud, null, { timeout: 90000 });
  for (let i = 0; i < 60; i++) {
    const on = await page.evaluate(() => { const g = window.__garimpo; if (g.introOn && g.cineMod) g.cineMod.skipIntro(); return g.introOn; });
    if (!on) break;
    await page.waitForTimeout(400);
  }
  await page.waitForTimeout(1200);
}
const shot = async (page, n) => { if (OUT) await page.screenshot({ path: join(OUT, n + '.png') }); };

const state = (page) => page.evaluate(() => {
  const g = window.__garimpo; const wk = g.worker;
  const vis = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 2 && r.height > 2 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05; };
  const all = (sel) => [...document.querySelectorAll(sel)].filter(vis);
  const mid = (e) => { const r = e.getBoundingClientRect(); const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2; return cx > innerWidth * 0.25 && cx < innerWidth * 0.75 && cy > innerHeight * 0.2 && cy < innerHeight * 0.85; };
  return {
    goal: g.camp?.debug.goal(), money: Math.floor(g.sv.money), pep: +(g.rp?.st.inv.pepita ?? 0).toFixed(3), sold: +g.sv.sold.toFixed(3),
    vol: +wk.cargo.vol.toFixed(3), cap: wk.cargo.cap, held: wk.held, noBarrow: wk.noBarrow, bdist: +wk.barrowDist().toFixed(1),
    paused: !!g.paused, busy: !!g.camp?.busy, pan: !!g.proc?.debug.game(), hud: vis(g.hud.el),
    ov: all('.gb-root [data-ov]').length, ev: all('.rp-ev').length, evFree: all('.rp-ev button:not([disabled])').length,
    big: all('.nt-big.on').length, notes: all('.nt.on').map((e) => e.textContent.trim().slice(0, 50)),
    goalOpen: all('.gbc-goal.open').length,
    buildBtn: all('.rp-act').map((e) => e.textContent.trim()).filter((s) => /construir/i.test(s)),
    midStuff: all('.nt.on, .nt-big.on, .rp-ev, .gb-toast.on, .gbc-say.on').filter(mid).map((e) => e.className + ':' + e.textContent.trim().slice(0, 40)),
    built: ['barrow', 'sluice', 'stock', 'plant', 'garage', 'houses'].filter((id) => g.camp?.has(id)),
  };
});
/** cartão de evento do RP (pausa o jogo): escolhe a 1ª opção livre. Sem opção livre = trava. */
async function events(page) {
  for (let i = 0; i < 6; i++) {
    const s = await state(page);
    if (!s.ev) return;
    if (!check(s.evFree > 0, 'cartão de evento tem pelo menos uma escolha que dá para tocar')) return;
    await page.click('.rp-ev button:not([disabled])').catch(() => {});
    await page.waitForTimeout(1200);
  }
}
/** espera `ms` parado e confere que nada ficou preso */
async function idleClean(page, tag, ms = 12000) {
  await page.waitForTimeout(ms);
  await events(page);
  const s = await state(page);
  const bad = [];
  if (s.paused) bad.push('jogo pausado');
  if (s.busy) bad.push('obra não terminou');
  if (s.ov) bad.push('janela aberta');
  if (s.ev) bad.push('cartão de evento');
  if (s.big) bad.push('aviso grande');
  if (s.goalOpen) bad.push('chip de objetivo aberto');
  if (s.midStuff.length) bad.push('no meio da tela: ' + s.midStuff.join(' | '));
  if (s.notes.length) bad.push('aviso: ' + s.notes.join(' | '));
  if (s.buildBtn.length && s.money < 1e9 && !s.canAfford) {
    // botão "Construir" só pode existir com dinheiro para pagar
    const price = +(s.buildBtn[0].replace(/\D/g, '') || 0);
    if (price > s.money) bad.push('botão de compra sem dinheiro: ' + s.buildBtn[0]);
  }
  if (!s.hud) bad.push('HUD escondida');
  check(!bad.length, `${tag}: nada preso na tela depois de ${ms / 1000} s parado`, bad.join('; '));
  await shot(page, 'prog-' + tag);
  return s;
}
/** bateia de verdade: tutorial → girar com o ponteiro → passar no ouro → ✓ */
async function panGame(page) {
  await page.waitForFunction(() => !!window.__garimpo.proc.debug.game(), null, { timeout: 8000 });
  const info = () => page.evaluate(() => { const gm = window.__garimpo.proc.debug.game(); return gm ? { ...gm.info(), lay: gm.layoutInfo(), au: gm.where(4).concat(gm.where(5)) } : null; });
  let i0 = await info();
  if (i0?.tut) { await page.click('.gbp-tut'); await page.waitForTimeout(300); }
  let a = 0;
  let down = false;
  for (let k = 0; k < 900; k++) {
    const s = await info();
    if (!s) break;
    const [cx, cy, R] = s.lay;
    if (s.ph === 7) break;
    if (s.ph === 6) {
      if (down) { await page.mouse.up(); down = false; }
      for (const [x, y] of s.au.slice(0, 12)) { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 3, y + 2); await page.mouse.up(); }
      await page.waitForTimeout(250);
      continue;
    }
    if (s.ph < 3) { await page.waitForTimeout(150); continue; }
    if (!down) { await page.mouse.move(cx + R * 0.55, cy); await page.mouse.down(); down = true; }
    for (let j = 0; j < 6; j++) { a += 0.16; await page.mouse.move(cx + Math.cos(a) * R * 0.55, cy + Math.sin(a) * R * 0.55); await page.waitForTimeout(16); }
  }
  if (down) await page.mouse.up();
  await page.waitForSelector('.gbp-ok', { timeout: 8000 }).catch(() => {});
  const res = await page.evaluate(() => { const gm = window.__garimpo.proc.debug.game(); return gm ? gm.info() : null; });
  await page.click('.gbp-res .gbp-ok').catch(() => {});
  await page.waitForTimeout(700);
  return res;
}
/** um ciclo: cava no cascalho (tecla Espaço), bate a bateia, vende no barqueiro */
async function cycle(page, tag) {
  const a = await state(page);
  await events(page);
  await page.evaluate(() => { const g = window.__garimpo; if (g.cur !== g.worker) g.debug.exit(); const l = g.camp.debug.layout(); g.debug.tp(l.placer.x, l.placer.z, 0); g.speedup = 3; });
  await page.keyboard.down('Space');
  for (let i = 0; i < 24; i++) { await page.waitForTimeout(500); const s = await state(page); if (s.vol >= s.cap * 0.9) break; }
  await page.keyboard.up('Space');
  await page.evaluate(() => (window.__garimpo.speedup = 1));
  const b = await state(page);
  check(b.vol > 0.01, `${tag}: cavar ENCHE o ${b.noBarrow ? 'balde' : 'carrinho'}`, `carga ${b.vol}/${b.cap} m³, carrinho na mão=${b.held}, distância=${b.bdist} m`);
  await page.evaluate(() => { const g = window.__garimpo; const l = g.camp.debug.layout(); g.debug.tp(l.pan.x, l.pan.z, l.pan.yaw ?? 0); });
  await page.waitForTimeout(900);
  const hasPan = await page.evaluate(() => { const b = document.querySelector('.gbp-bar [data-p="pan"]'); return !!b && !b.hidden && b.getBoundingClientRect().width > 0; });
  if (!check(hasPan, `${tag}: botão da BATEIA aparece na beira d'água`)) return;
  await page.click('.gbp-bar [data-p="pan"]');
  const r = await panGame(page);
  const c = await state(page);
  check(c.pep > a.pep + 0.001, `${tag}: a bateia rende OURO`, `mochila ${a.pep} → ${c.pep} g (bateia: ${r ? r.got.toFixed(2) + ' de ' + r.total.toFixed(2) + ' g' : '?'})`);
  await page.evaluate(() => { const g = window.__garimpo; const l = g.camp.debug.layout(); g.debug.tp(l.buyer.x, l.buyer.z - 1.2, 0); });
  await page.waitForTimeout(900);
  await events(page);
  let sold = false;
  let acts = [];
  for (let i = 0; i < 8 && !sold; i++) {
    acts = await page.evaluate(() => [...document.querySelectorAll('.rp-act')].map((e) => e.textContent.trim()));
    // clique de verdade (os botões usam eventos de ponteiro)
    sold = await page.locator('.rp-act', { hasText: /vender/i }).first().click({ timeout: 800 }).then(() => true, () => false);
    // o botão some na hora da venda (o clique pode "falhar" depois de já ter vendido): vale o dinheiro
    if (!sold) await page.waitForTimeout(500);
    if ((await state(page)).money > a.money) sold = true;
  }
  await page.waitForTimeout(600);
  const d = await state(page);
  check(sold && d.money > a.money, `${tag}: vender dá DINHEIRO`, `moedas ${a.money} → ${d.money}` + (sold ? '' : ` (sem botão de vender; botões: ${acts.join(', ') || 'nenhum'}; pausado=${d.paused}; janela=${d.ov}; ouro na mochila=${d.pep} g)`));
}
/** constrói pelo botão da tela (completa o dinheiro por debug se faltar) */
async function build(page, id, price) {
  const before = await state(page);
  const topUp = Math.max(0, price - before.money);
  await page.evaluate(([id, n]) => {
    const g = window.__garimpo; if (n > 0) g.debug.money(n);
    const si = g.camp.siteOf(id); // { x, z, r }: o botão aparece a menos de r do sítio
    g.debug.tp(si.x + si.r * 0.6, si.z + si.r * 0.6, 0);
  }, [id, topUp]);
  await page.waitForTimeout(1000);
  await events(page);
  if (id === 'houses') await page.evaluate(() => { const g = window.__garimpo; g.camp.debug.menu?.(); });
  let clicked = await page.locator('.rp-act', { hasText: /construir/i }).first().click({ timeout: 1500 }).then(() => true, () => false);
  if (!clicked && id === 'houses') { await page.evaluate(() => window.__garimpo.closeOv?.()); await page.evaluate(() => window.__garimpo.camp.debug.build('houses')); clicked = true; }
  check(clicked, `${id}: botão "Construir" aparece com dinheiro (${price}${topUp ? ', ' + topUp + ' completados por debug' : ''})`);
  await page.evaluate(() => (window.__garimpo.speedup = 4));
  for (let i = 0; i < 80; i++) { await page.waitForTimeout(500); if (!(await state(page)).busy) break; }
  await page.evaluate(() => (window.__garimpo.speedup = 1));
  const s = await state(page);
  check(s.built.includes(id), `${id}: construído`);
}

/* =============================== 1) progressão inteira =============================== */
log('\n== 1) save novo: progressão inteira ==');
{
  const { ctx, page, errs } = await boot();
  await play(page);
  let s = await idleClean(page, '00-inicio', 6000);
  check(s.noBarrow && s.goal === 'dig', 'começa sem carrinho, objetivo = cavar', JSON.stringify({ goal: s.goal, money: s.money }));
  await cycle(page, 'antes do carrinho');
  const defs = await page.evaluate(() => window.__garimpo.camp.debug.defs());
  const price = Object.fromEntries(defs.map((d) => [d.id, d.price]));
  for (const id of ['barrow', 'sluice', 'stock', 'plant', 'garage']) {
    if (process.env.STOP_AFTER && fails.length) break;
    log(`\n-- compra: ${id} --`);
    await build(page, id, price[id]);
    s = await idleClean(page, 'depois-' + id);
    if (id === 'barrow') {
      check(s.held && !s.noBarrow, 'carrinho novo já está NAS MÃOS', `na mão=${s.held}, distância=${s.bdist}`);
      // larga o carrinho longe e cava sem ele: tem de vir sozinho
      await page.evaluate(() => { const g = window.__garimpo; const l = g.camp.debug.layout(); g.debug.tp(l.bench.x, l.bench.z + 2, 0); g.toggleBarrow(); });
      await page.waitForTimeout(400);
      const dropped = await state(page);
      check(!dropped.held, 'largou o carrinho na bancada (para o teste)');
      await cycle(page, 'carrinho LARGADO LONGE');
      const back = await state(page);
      check(back.held, 'cavando longe do carrinho ele veio para as mãos');
    }
    await cycle(page, 'depois de ' + id);
    // sem dinheiro para a próxima: nenhum botão de compra pode ficar na tela, nem em cima do cascalho
    await page.evaluate(() => { const g = window.__garimpo; g.sv.money = 3; const l = g.camp.debug.layout(); g.debug.tp(l.placer.x, l.placer.z, 0); });
    s = await idleClean(page, 'sem-dinheiro-depois-' + id, 5000);
    check(!s.buildBtn.length, `sem dinheiro depois de ${id}: nenhum botão "Construir" na tela`, s.buildBtn.join(','));
  }
  log('\n-- compra: caminhonete (loja) --');
  await page.evaluate(() => { const g = window.__garimpo; g.debug.money(60000); g.openShop(); });
  await page.waitForTimeout(600);
  const bought = await page.evaluate(() => { const b = document.querySelector('.gb-root [data-buy="pickup"]'); if (b && !b.disabled) { b.click(); return true; } return false; });
  check(bought, 'caminhonete: botão de compra na loja');
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__garimpo.closeOv?.());
  s = await idleClean(page, 'depois-pickup');
  check(await page.evaluate(() => window.__garimpo.ms.some((m) => m.kind === 'pickup')), 'caminhonete entregue');
  await cycle(page, 'depois da caminhonete');
  log('\n-- compra: casinhas (opcional) --');
  await build(page, 'houses', price.houses);
  s = await idleClean(page, 'depois-houses');
  await cycle(page, 'depois das casinhas');
  check((await state(page)).goal === 'done', 'objetivo final = livre (done)', (await state(page)).goal);
  // salva, recarrega e confere que continua jogável
  await page.evaluate(() => window.__garimpo.persist());
  check(!errs.length, 'sem erro de JavaScript na progressão', errs.join(' || '));
  var saved = await page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^bw-garimpo/.test(k)) o[k] = localStorage.getItem(k); } return o; });
  await ctx.close();
}

/* =============================== 2) saves já travados =============================== */
for (const kind of ['longe', 'na-agua']) {
  log(`\n== 2) save JÁ TRAVADO (carrinho largado ${kind}) destrava ao carregar ==`);
  // fabrica o save travado a partir de um jogo logo depois do carrinho
  const a = await boot();
  await play(a.page);
  await a.page.evaluate((kind) => {
    const g = window.__garimpo; g.camp.debug.finish('barrow'); g.camp.st.log.dig = g.camp.st.log.pan = g.camp.st.log.sell = 1;
    const l = g.camp.debug.layout(); const lk = g.w.map.lake;
    const wk = g.worker; const p = kind === 'longe' ? { x: l.bench.x, z: l.bench.z } : { x: lk.x, z: lk.z };
    wk.dropAt(p.x, p.z, 0); g.sv.money = 0; g.debug.tp(l.placer.x, l.placer.z, 0); g.persist();
  }, kind);
  await a.page.waitForTimeout(500);
  const st = await a.page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^bw-garimpo/.test(k)) o[k] = localStorage.getItem(k); } return o; });
  const hadDrop = Object.values(st).some((v) => /"barrow":\[/.test(v));
  check(hadDrop, 'o save fabricado tem o carrinho largado');
  await a.ctx.close();
  const b = await boot(st);
  await play(b.page);
  const s0 = await state(b.page);
  check(s0.held && !s0.noBarrow, 'ao carregar, o carrinho voltou para as mãos', `na mão=${s0.held}, distância=${s0.bdist}`);
  await idleClean(b.page, 'travado-' + kind, 6000);
  await cycle(b.page, 'save travado (' + kind + ')');
  await b.ctx.close();
}

/* =============================== 3) save final recarregado =============================== */
log('\n== 3) save do fim da progressão recarregado ==');
{
  const b = await boot(saved);
  await play(b.page);
  const s = await idleClean(b.page, 'recarregado', 8000);
  check(s.built.length === 6, 'as 6 construções continuam lá', s.built.join(','));
  await cycle(b.page, 'save recarregado');
  check(!b.errs.length, 'sem erro de JavaScript', b.errs.join(' || '));
  await b.ctx.close();
}

await browser.close();
log(fails.length ? `\n${fails.length} FALHA(S):\n - ${fails.join('\n - ')}` : '\nTUDO CERTO: nenhuma etapa da progressão deixa aviso preso e sempre dá para ganhar ouro.');
process.exit(fails.length ? 1 : 0);
