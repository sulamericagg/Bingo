// GARIMPO — teste dos FRETES pela tela: comprar o caminhão, carregar, prender a carga, dirigir, entregar e receber.
//   QA_URL=http://127.0.0.1:5412/ node scripts/dev/garimpo-frete.mjs [gold,box,water,machine] [pasta-de-prints]
// Tudo é feito tocando nos botões. Só o miolo da viagem é pulado (o caminhão é posto perto do destino).
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, URL } from '../qa/lib.mjs';

const JOBS = (process.argv[2] || 'gold,box,water,machine').split(',');
const OUT = process.argv[3] || '';
if (OUT) mkdirSync(OUT, { recursive: true });
let bad = 0;
const check = (ok, s, x = '') => {
  console.log((ok ? '  ok   ' : '  FALHA ') + s + (x !== '' ? '  → ' + x : ''));
  if (!ok) bad++;
  return ok;
};
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding'] });
try {
  const p = await b.newPage({ viewport: { width: 740, height: 360 }, locale: 'pt-BR' });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e.stack || e).slice(0, 400)));
  await p.addInitScript(() => {
    localStorage.setItem('bo-quality', '0');
    addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.ads-dbg{display:none!important}'; document.head.appendChild(s); });
  });
  await p.goto(URL + '?debug', { waitUntil: 'load', timeout: 90000 });
  for (let i = 0; i < 160; i++) {
    const s = await p.evaluate(() => ({ hub: !!document.querySelector('#menu.on'), ob: !!document.querySelector('.ob-root'), dbg: !!window.__bloop, intro: !!document.querySelector('.bo-intro, .gfxc') }));
    if (s.ob) {
      await p.fill('#ob-nick', 'Teste').catch(() => {});
      await p.waitForTimeout(400);
      await p.click('#ob-later', { force: true, timeout: 1500 }).catch(() => {});
    } else if (s.hub && s.dbg && !s.intro) break;
    else if (s.intro && i > 2) await p.mouse.click(20, 200).catch(() => {});
    await p.waitForTimeout(400);
  }
  await p.evaluate(() => void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === 'garimpo')));
  await p.waitForSelector('.gb-root .sm-play', { timeout: 90000 });
  await p.waitForTimeout(600);
  await p.click('.gb-root .sm-play');
  await p.waitForTimeout(1200);
  if (!(await p.evaluate(() => !!window.__garimpo.sv))) await p.click('.gb-root .sm-play').catch(() => {});
  await p.waitForFunction(() => !!window.__garimpo.sv && !!window.__garimpo.hud, null, { timeout: 120000 });
  for (let i = 0; i < 80 && (await p.evaluate(() => { const g = window.__garimpo; if (g.introOn && g.cineMod) g.cineMod.skipIntro(); return g.introOn; })); i++) await p.waitForTimeout(400);
  await p.evaluate(() => { const s = window.__garimpo.sv; s.money = 200000; s.stock = 4000; });
  const st = () => p.evaluate(() => {
    const g = window.__garimpo; const hw = g.rp.hw;
    return { money: Math.floor(g.sv.money), stock: Math.round(g.sv.stock), hw: !!hw, miss: hw ? hw.kit.missing() : null, hold: hw ? hw.kit.hold() : null, work: hw ? hw.work : null, s: hw ? hw.rig.s : 0, v: hw ? hw.rig.v : 0, L: hw ? hw.road.L : 0, coupled: hw ? hw.rig.coupled : null, q: hw ? hw.kit.quality() : null, acts: [...document.querySelectorAll('.rp-act')].map((x) => [x.className, x.querySelector('span')?.firstChild?.textContent]), res: !!document.querySelector('.rp-result') };
  });
  const tapAct = (re) => p.evaluate((r) => { const e = [...document.querySelectorAll('.rp-act')].find((x) => new RegExp(r).test(x.textContent)); if (!e) return false; const o = { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', clientX: e.getBoundingClientRect().x + 9, clientY: e.getBoundingClientRect().y + 9 }; e.dispatchEvent(new PointerEvent('pointerdown', o)); e.dispatchEvent(new PointerEvent('pointerup', o)); e.click(); return true; }, re);
  const wait = async (f, ms) => { const t = Date.now(); let s; do { s = await st(); if (f(s)) return s; await p.waitForTimeout(350); } while (Date.now() - t < ms); return null; };
  const shot = (n) => OUT && p.screenshot({ path: join(OUT, `frete-${n}.png`) });
  const IDX = { gold: 0, box: 1, water: 2, machine: 3 };
  for (const job of JOBS) {
    console.log('== ' + job);
    // portão → botão Estrada
    await p.evaluate(() => { const g = window.__garimpo; const q = g.w.map.gate; g.worker.place(q.x, q.z + 4, 0, g.w); g.paused = false; });
    if (!check(!!(await wait((s) => s.acts.some((a) => /Estrada/.test(a[1])), 20000)), 'botão Estrada aparece no portão')) continue;
    await tapAct('Estrada');
    await p.waitForSelector('[data-job]', { timeout: 15000 });
    const m0 = (await st()).money;
    await p.click(`[data-job="${IDX[job]}"]`);
    if (job === 'gold') await p.click('[data-combo="0"]');
    else await p.click(`[data-job="${IDX[job]}"]`);
    await p.waitForTimeout(500);
    const m1 = (await st()).money;
    check(m1 < m0, 'compra desconta o dinheiro', `${m0} → ${m1}`);
    await shot(job + '-1loja');
    await p.click('[data-go]');
    if (!check(!!(await wait((s) => s.hw, 60000)), 'a viagem abre')) continue;
    await p.evaluate(() => { window.__garimpo.rp.hw.noEvents = true; });
    // engatar, se veio solto: ré até a carreta
    let s = await st();
    if (!s.coupled) {
      await p.keyboard.down('ArrowDown');
      const ok = await wait((q) => q.acts.some((a) => /Engatar/.test(a[1])), 60000);
      await p.keyboard.up('ArrowDown');
      check(!!ok, 'dá ré e o botão Engatar aparece');
      for (let i = 0; i < 20 && !(await st()).coupled; i++) { await tapAct('Engatar'); await p.waitForTimeout(500); }
      check((await st()).coupled, 'engatou');
    }
    await wait((q) => Math.abs(q.v) < 0.5, 15000);
    if (!(await st()).work) { await wait((q) => q.acts.some((a) => /Cuidar/.test(a[1])), 15000); await tapAct('Cuidar da carga'); }
    // serviço da carga: toca no botão verde até não faltar nada
    const t0 = Date.now();
    const seen = new Set();
    let jam = null;
    while (Date.now() - t0 < 240000) {
      s = await st();
      if (s.miss === null && !s.hold) break;
      const a = s.acts.find((q) => /green|blue/.test(q[0]) && !/Dirigir|Regar|Fechar a água|Enrolar/.test(q[1])) ?? null;
      if (a) { seen.add(a[1]); await tapAct(a[1]); jam = a[1]; }
      await p.waitForTimeout(400);
    }
    check(s.miss === null && !s.hold, 'carga pronta pelos botões', [...seen].join(' · ') + (s.miss ? ` | falta: ${s.miss} (último: ${jam})` : ''));
    await shot(job + '-2pronta');
    await wait((q) => q.acts.some((a) => /Dirigir/.test(a[1])), 10000);
    await tapAct('Dirigir');
    await p.waitForTimeout(600);
    // dirige com o pedal
    const s0 = (await st()).s;
    const g = await p.locator('.hw-gas').boundingBox();
    await p.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
    await p.mouse.down();
    const mv = await wait((q) => q.s > s0 + 25, 90000);
    await p.mouse.up();
    check(!!mv, 'o pedal move o caminhão', `${s0.toFixed(0)} → ${(await st()).s.toFixed(0)} m`);
    await shot(job + '-3anda');
    // pula para perto do destino
    await p.evaluate(() => { const h = window.__garimpo.rp.hw; h.trip.yard = false; h.rig.placeAt(h.road.L - 30, 2); h.rig.v = 0; });
    const br = await p.locator('.hw-brk').boundingBox();
    await p.mouse.move(br.x + br.width / 2, br.y + br.height / 2);
    await p.mouse.down();
    await wait((q) => Math.abs(q.v) < 0.3, 15000);
    await p.mouse.up();
    if (!check(!!(await wait((q) => q.acts.some((a) => /Descarregar/.test(a[1])), 25000)), 'botão Descarregar e entregar aparece', JSON.stringify((await st()).acts))) continue;
    const q0 = (await st()).q;
    await tapAct('Descarregar');
    const done = await wait((q) => q.res, 90000);
    if (!check(!!done, 'descarrega e mostra o resultado', `qualidade ${(q0 * 100).toFixed(0)}%`)) continue;
    await p.waitForTimeout(1800);
    await shot(job + '-4pago');
    const pay = await p.evaluate(() => [...document.querySelectorAll('.rp-result .rp-pay > div')].map((x) => x.textContent.trim()));
    check(q0 < 0.98 || !pay.some((x) => /estragada/i.test(x)), 'carga inteira recebe o pagamento inteiro', pay.join(' · '));
    await p.click('[data-done]');
    const m2 = await wait((q) => !q.hw, 30000);
    check(!!m2 && m2.money > m1, 'volta ao garimpo com o dinheiro', `${m1} → ${m2?.money}`);
    await p.waitForTimeout(1500);
  }
  check(!errs.length, 'sem erro de página', errs.slice(0, 3).join(' || '));
} finally {
  await b.close();
}
console.log(bad ? `FALHOU: ${bad}` : 'TUDO CERTO');
process.exit(bad ? 1 : 0);
