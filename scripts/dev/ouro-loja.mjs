// CONCESSIONÁRIA: abre pelo pátio, fotografa o salão de vários lados, compra novo e usado, confere dinheiro e frota, e volta.
//   node --import ./scripts/ouro-app/aviao.mjs scripts/dev/ouro-loja.mjs <pasta> http://ouro.local/
//   NIVEL=0..3 · VISTA=915x412 · LINGUA=de · MEDE=1 (só mede o quadro) · HORA=22 (relógio do aparelho)
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir, url = 'http://127.0.0.1:5398/'] = process.argv;
mkdirSync(dir, { recursive: true });
const E = process.env;
const N = Number(E.NIVEL ?? 2);
const [W, H] = (E.VISTA ?? '915x412').split('x').map(Number);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let nok = 0;
const ok = (n, v, d = '') => { if (!v) nok++; console.log(`${v ? '✓' : '✗'} ${n}${d ? ' — ' + d : ''}`); };
try {
  const cx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'pt-BR' });
  await cx.addInitScript(([v, n, l, h]) => {
    localStorage.setItem('bo-quality', String(n));
    if (l) localStorage.setItem('bo-lang', l);
    localStorage.setItem('bo-quality-detect', JSON.stringify({ v, tier: n, at: Date.now() }));
    if (h) Date.prototype.getHours = () => Number(h);
    addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.ads-dbg,.ob-root,.bo-intro,.gfxc{display:none!important}'; document.head.appendChild(s); });
    window.WebSocket = class extends EventTarget { send() {} close() {} };
  }, [JSON.parse(readFileSync('package.json')).version, N, E.LINGUA, E.HORA]);
  const p = await cx.newPage();
  p.on('pageerror', (e) => ok('sem erro na página', false, e.message.slice(0, 300)));
  p.on('console', (m) => /THREE|shader|GL_|WebGL/i.test(m.text()) && m.type() === 'error' && ok('sem erro de desenho', false, m.text().slice(0, 700)));
  await p.goto(url + '?debug&intro=0');
  await p.waitForFunction(() => window.__bloop, null, { timeout: 90000 });
  await p.evaluate(() => { document.querySelectorAll('.ob-root').forEach((e) => e.remove()); void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === 'ouro')); });
  await p.waitForFunction(() => window.__ouro && document.querySelector('.ot-root .sm-play'), null, { timeout: 200000 });
  await p.evaluate(() => document.querySelector('.ot-root .sm-play').click());
  await p.waitForFunction(() => window.__ouro.stage === 'patio' && !document.querySelector('.ot-shut') && document.querySelector('.oe-row'), null, { timeout: 240000 });
  await p.evaluate(() => { const o = window.__ouro; o.sv.money = 200000; o.office.go('oficina'); });
  await p.waitForTimeout(800);
  await p.evaluate(() => document.querySelector('[data-k="group"][data-v="truck"]').click());
  await p.waitForSelector('.od-root');
  const toca = (s) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) throw new Error('sem ' + s); const r = e.getBoundingClientRect(); const m = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); if (!e.contains(m)) throw new Error('coberto: ' + s); e.click(); }, s);
  const foto = (n) => p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 93, timeout: 120000 });
  const vira = async (yaw, pitch = 0.13) => { await p.evaluate(([y, q]) => { const h = window.__ouro.office.garage.over.hall; h.spin = false; h.to.yaw = h.yaw = y; h.to.pitch = h.pitch = q; }, [yaw, pitch]); await p.waitForTimeout(1200); };
  if (E.MEDE) {
    // custo de CPU + placa por quadro: desenha N vezes e espera a placa terminar (lê um ponto)
    const r = await p.evaluate(async () => {
      const o = window.__ouro, h = o.office.garage.over.hall, g = o.r.getContext(), px = new Uint8Array(4);
      o.hold = true; h.spin = false;
      const W = innerWidth, H = innerHeight, um = (f, n) => { f(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); const t = performance.now(); for (let i = 0; i < n; i++) { f(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); } return (performance.now() - t) / n; };
      const out = {};
      o.r.info.autoReset = false;
      for (const [k, y] of [['frente', 0.62], ['lado', 1.5], ['tras', 3.4]]) { h.yaw = h.to.yaw = y; h.render(W, H, 0.016); o.r.info.reset(); h.render(W, H, 0.016); out[k] = { ms: +um(() => h.render(W, H, 0.016), 8).toFixed(1), desenhos: o.r.info.render.calls, triangulos: o.r.info.render.triangles }; }
      o.r.info.autoReset = true;
      const over = o.office.garage.over; document.querySelector('.od-root [data-k="x"]').click();
      await new Promise((q) => setTimeout(q, 500));
      o.r.info.autoReset = false; o.r.info.reset(); o.office.garage.render(W, H, 0.016);
      out.patio = { desenhos: o.r.info.render.calls, triangulos: o.r.info.render.triangles, ms: +um(() => o.office.garage.render(W, H, 0.016), 8).toFixed(1) };
      out.tela = o.r.getPixelRatio();
      return out;
    });
    console.log(`nível ${N}:`, JSON.stringify(r));
  } else {
    await vira(0.62); await foto('1-frente');
    if (!E.SOFRENTE) {
      await vira(-0.75, 0.2); await foto('2-direita');
      await vira(2.5, 0.2); await foto('3-tras');
      const medidas = await p.evaluate(() => { const L = []; const R = document.querySelector('.od-root'); for (const e of R.querySelectorAll('button,b,h2,h3,span,p')) { const r = e.getBoundingClientRect(); if (!r.width) continue; if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline') L.push('corta ' + e.innerText); if (!e.closest('.od-row') && (r.right > innerWidth + 1 || r.left < -1 || r.bottom > innerHeight + 1)) L.push('fora ' + (e.innerText || e.dataset.k)); if (e.tagName === 'BUTTON' && r.height < 43.5) L.push('baixo ' + e.innerText); } const a = R.querySelector('.od-spec').getBoundingClientRect(), b = R.querySelector('.od-row').getBoundingClientRect(); if (a.left < b.right && a.bottom > b.top && a.top < b.bottom) L.push('ficha em cima da fileira'); return [...new Set(L)]; });
      ok('medidas da tela', !medidas.length, medidas.join(' | '));
      await toca('.od-row [data-v="1"]'); await vira(0.5); await foto('4-bicudo');
      const antes = await p.evaluate(() => ({ m: window.__ouro.sv.money, n: window.__ouro.sv.fleet.length }));
      await toca('.od-act [data-k="buy"]');
      ok('primeiro toque só pergunta', await p.evaluate((a) => window.__ouro.sv.money === a.m, antes));
      await toca('.od-act [data-k="buy"]');
      const d1 = await p.evaluate(() => { const s = window.__ouro.sv; return { m: s.money, n: s.fleet.length, cur: s.fleet[s.cur].m, look: s.look === s.fleet[s.cur].look, chassis: s.look.chassis }; });
      ok('comprou o Bicudo e já é o dele', d1.m === antes.m - 60000 && d1.n === antes.n + 1 && d1.cur === 'bicudo' && d1.look && d1.chassis === 'bicudo', JSON.stringify(d1));
      await toca('.od-row [data-v="4"]'); await toca('.od-act [data-k="buy"]');
      ok('sem dinheiro avisa e não compra', await p.evaluate((d) => window.__ouro.sv.money === d.m && /\d/.test(document.querySelector('.oe-say.bad')?.innerText ?? ''), d1));
      await vira(-0.4); await foto('5-coronel');
      await toca('.od-row [data-v="0"]'); await toca('.od-act [data-k="use"]');
      ok('volta a usar o primeiro', await p.evaluate(() => { const s = window.__ouro.sv; return s.cur === 0 && s.look === s.fleet[0].look; }));
      await toca('.od-root [data-v="usados"]'); await vira(0.8); await foto('6-usados');
      const u = await p.evaluate(async () => { const s = window.__ouro.sv; s.money = 900000; const n = document.querySelectorAll('.od-row button').length; document.querySelector('.od-row [data-v="0"]').click(); const go = () => document.querySelector('.od-act [data-k="buy"]').click(); go(); go(); const f = s.fleet[s.cur]; return { n, sobrou: document.querySelectorAll('.od-row button').length, pagou: 900000 - s.money, id: f.id, ids: new Set(s.fleet.map((x) => x.id)).size === s.fleet.length, motor: f.wear?.motor, sujo: f.dirt, m: f.m }; });
      ok('comprou um usado, com o desgaste dele', u.sobrou === u.n - 1 && u.pagou > 5000 && u.ids && u.motor < 100 && u.sujo > 0, JSON.stringify(u));
      // botão de voltar do aparelho
      ok('voltar fecha a concessionária', await p.evaluate(() => window.__ouro.office.back() && !document.querySelector('.od-root')));
      await p.waitForTimeout(900); await foto('7-volta');
      const v = await p.evaluate(() => { const o = window.__ouro, t = o.drive.truck; return { cena: t.root.parent === o.office.garage.scene, y: t.root.position.y, chassi: t.look.chassis === o.sv.look.chassis, livre: !o.office.garage.over, save: JSON.parse(localStorage.getItem('bw-ouro')).slots[0].fleet.length === o.sv.fleet.length }; });
      ok('caminhão novo de volta na garagem e gravado', v.cena && v.y === 0 && v.chassi && v.livre && v.save, JSON.stringify(v));
    }
  }
  console.log(nok ? `FALHOU (${nok})` : 'LOJA OK');
} catch (e) {
  nok++;
  console.log('✗ roteiro parou —', String(e.message).slice(0, 500));
} finally {
  await b.close();
}
process.exitCode = nok ? 1 : 0;
