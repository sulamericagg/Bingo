// BOTÃO SOBRE BOTÃO e botão na área do sistema, em todos os jogos: em pé, deitado e tablet, com a área segura do
// aparelho simulada (furo da câmera de um lado, barra do Android do outro). Inclui painéis e cartões, que o hud.mjs ignora:
// se o jogador consegue tocar nos dois, eles não podem se cruzar. Toque = elementFromPoint no centro de cada botão.
//   QA_URL=... node scripts/qa/toque.mjs [id,id,...]
import * as q from './lib.mjs';

const VIEWS = [
  { n: 'deitado', w: 915, h: 412, inset: { top: 0, left: 36, right: 48, bottom: 0 } },
  { n: 'em pé', w: 412, h: 915, inset: { top: 36, left: 0, right: 0, bottom: 48 } },
  { n: 'tablet', w: 1280, h: 800, inset: { top: 24, left: 0, right: 0, bottom: 48 } },
];
const START = '^(jogar|continuar|começar|voar|novo jogo|3d|ok|pular|embarcar)';
// partida com mais de um estado: cada passo leva ao estado seguinte (texto de função na página) e é medido também
const STAGES = {
  ouro: [
    ['mural', () => {}, () => window.__ouro.stage === 'patio' && !!document.querySelector('.oe-row:not(.auc) .oe-take')],
    ['clima', () => document.querySelector('.oe-row:not(.auc) .oe-take').click(), () => !!document.querySelector('.oe-go')],
    ['engate', () => document.querySelector('.oe-go').click(), () => window.__ouro.stage === 'dirigir' && !document.querySelector('.ot-shut')],
    ['painel', () => document.querySelector('.ot-more').click(), () => !!document.querySelector('.ot-open')],
    ['cabine', () => { const o = window.__ouro; o.drive.view = 'cabine'; o.drive.pose(1, true); }, () => true],
    ['cabine fechada', () => document.querySelector('.ot-more').click(), () => !document.querySelector('.ot-open')],
    ['estrada', () => { const o = window.__ouro; o.drive.view = 'fora'; const d = o.drive; d.rig.coupled = true; d.rig.placeAt(d.radars.spots[0].s - 260, -1.9); d.pose(1, true); }, () => true],
    ['pausa', () => window.__ouro.pause(true), () => true],
    ['chegada', async () => { const o = window.__ouro; const { BAY } = await import('/src/3d/road/bay.ts'), { HALF } = await import('/src/3d/road/road.ts'); o.pause(false); o.drive.rig.placeAt(o.drive.road.L + BAY.along, -(HALF + BAY.lat)); o.hud.held.brake = true; }, () => window.__ouro.arrived],
    ['conta', () => window.__ouro.act(), () => window.__ouro.stage === 'conta'],
  ],
};
const only = process.argv[2]?.split(',');

// ordem do dono (29/12): botão de jogar é bolinha limpa, sem sombra nem aro em volta
function ring() {
  const out = new Set();
  for (const e of document.querySelectorAll('#game-host button, #game-host [role=button], #game-host .tc-joy *')) {
    const r = e.getBoundingClientRect();
    if (r.width < 14 || !e.checkVisibility?.({ opacityProperty: true, visibilityProperty: true })) continue;
    const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!e.closest('.tc-joy') && !(h && (h === e || e.contains(h)))) continue;
    const c = getComputedStyle(e);
    // cada sombra separada por vírgula fora de parênteses; inset fica por dentro e não conta
    const outer = c.boxShadow.split(/,(?![^(]*\))/).some((x) => x !== 'none' && !x.includes('inset') && !/rgba\([^)]*, 0\)/.test(x));
    if (outer || c.filter.includes('drop-shadow')) out.add(`sombra no botão: ${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).trim().split(/\s+/).slice(0, 3).join('.')}`);
  }
  return [...out];
}

function probe(ins) {
  const host = document.querySelector('#game-host .gh-root') || document.body;
  const seen = (el) => { for (let p = el; p && p !== document.body; p = p.parentElement) { const c = getComputedStyle(p); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity < 0.15) return false; } return true; };
  const scrolls = (el) => { for (let p = el.parentElement; p && p !== host; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflow)) return p; return null; };
  const name = (e) => `${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).trim().split(/\s+/).slice(0, 2).join('.')} "${(e.textContent || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 16)}"`;
  const els = [...document.querySelectorAll('button, [role=button]')].filter((e) => {
    const r = e.getBoundingClientRect();
    if (r.width < 14 || r.height < 14 || r.width > innerWidth * 0.9 || !seen(e) || getComputedStyle(e).pointerEvents === 'none') return false;
    const s = scrolls(e);
    if (s) { const b = s.getBoundingClientRect(); if (r.bottom > b.bottom + 1 || r.top < b.top - 1 || r.left < b.left - 1 || r.right > b.right + 1) return false; }
    // só o que o dedo alcança: algum ponto do botão responde (menu por cima esconde o resto)
    for (const [fx, fy] of [[0.5, 0.5], [0.2, 0.2], [0.8, 0.8], [0.2, 0.8], [0.8, 0.2]]) { const h = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy); if (h && (h === e || e.contains(h))) return true; }
    return false;
  });
  const bad = [];
  for (let i = 0; i < els.length; i++) {
    const a = els[i].getBoundingClientRect();
    if (a.left < -1 || a.top < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1) bad.push(`fora da tela: ${name(els[i])}`);
    else {
      const cx = (a.left + a.right) / 2, cy = (a.top + a.bottom) / 2;
      if (cx < ins.left || cx > innerWidth - ins.right || cy < ins.top || cy > innerHeight - ins.bottom) bad.push(`na área do sistema: ${name(els[i])}`);
    }
    for (let j = i + 1; j < els.length; j++) {
      if (els[i].contains(els[j]) || els[j].contains(els[i])) continue;
      const b = els[j].getBoundingClientRect();
      const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left), iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ix > 3 && iy > 3) bad.push(`um sobre o outro: ${name(els[i])} × ${name(els[j])} (${Math.round(ix)}×${Math.round(iy)} px)`);
    }
  }
  // plaquinha (relógio, distância, dinheiro, rótulo) por cima de botão: não é botão, mas esconde o desenho dele
  const chips = [...host.querySelectorAll('div, span, b, small, p')].filter((e) => {
    const r = e.getBoundingClientRect();
    if (r.width < 16 || r.height < 10 || r.width > innerWidth * 0.5 || r.height > innerHeight * 0.3 || !seen(e)) return false;
    const c = getComputedStyle(e);
    const paints = c.backgroundImage !== 'none' || !/rgba\(0, 0, 0, 0\)|transparent/.test(c.backgroundColor) || [...e.childNodes].some((k) => k.nodeType === 3 && k.textContent.trim());
    return paints && !scrolls(e);
  });
  for (const e of chips) for (const b of els) {
    if (b.contains(e) || e.contains(b)) continue;
    const p = e.getBoundingClientRect(), r = b.getBoundingClientRect();
    // plaquinha que está numa camada ABAIXO (painel aberto por cima dela) não atrapalha o botão
    const up = (x) => { const l = []; for (; x; x = x.parentElement) l.unshift(x); return l; };
    const A = up(e), B = up(b); let d = 0; while (A[d] && A[d] === B[d]) d++;
    const z = (x) => (x ? +getComputedStyle(x).zIndex || 0 : 0);
    if (z(A[d]) < z(B[d])) continue;
    const ix = Math.min(p.right, r.right) - Math.max(p.left, r.left), iy = Math.min(p.bottom, r.bottom) - Math.max(p.top, r.top);
    if (ix > 5 && iy > 5 && ix * iy > 0.12 * Math.min(p.width * p.height, r.width * r.height)) bad.push(`plaquinha sobre botão: ${name(e)} × ${name(b)} (${Math.round(ix)}×${Math.round(iy)} px)`);
  }
  return { n: els.length, bad: [...new Set(bad)] };
}

(async () => {
  await q.ensureBaseState();
  const { page, cdp, ctx } = await q.open('pixel');
  await q.waitHub(page);
  const ids = (await page.evaluate(() => window.__bloop.listGames().map((g) => g.id))).filter((id) => (only ? only.includes(id) : true));
  const total = [];
  // régua do HUD (ergo.ts HUD_DRAW): deitado no celular, ação principal ≤ 17 % da altura, demais ≤ 13 %
  const big = () => { const H = innerHeight; if (innerWidth < innerHeight || H > 520) return []; const o = [...document.querySelectorAll('#game-host button, #game-host [role=button]')].filter((b) => { const r = b.getBoundingClientRect(); const c = getComputedStyle(b); return r.width > 4 && r.top < H && r.left < innerWidth && c.visibility !== 'hidden' && +c.opacity > 0.1 && parseFloat(c.borderRadius) >= r.width * 0.3 && Math.abs(r.width - r.height) < 6; }).map((b) => [b.className.toString().slice(0, 34) || b.id || b.textContent.trim().slice(0, 12), Math.round((b.getBoundingClientRect().height / H) * 100)]).sort((x, y) => y[1] - x[1]); return o.filter(([, p], i) => p > (i === 0 ? 17 : 13)).map(([n, p]) => `botão grande demais: ${n} ${p}% da altura`); };
  const look = async (id, where) => {
    for (const v of VIEWS) {
      await page.setViewportSize({ width: v.w, height: v.h });
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: v.inset }).catch(() => {});
      await page.waitForTimeout(700);
      const r = await page.evaluate(probe, v.inset);
      if (id !== 'hub' && where === 'jogando') r.bad.push(...(await page.evaluate(big)));
      if (id !== 'hub' && where === 'jogando') r.bad.push(...(await page.evaluate(ring)));
      if (r.bad.length || process.env.FOTO) await q.shot(page, `toque-${id}-${where}-${v.w}`);
      console.log(`${r.bad.length ? '✗' : '✓'} ${id} ${where} ${v.n} (${r.n} botões)${r.bad.slice(0, 6).map((b) => '\n    ' + b).join('')}`);
      total.push({ id, where, view: v.n, ...r });
    }
  };
  if (!only || only.includes('hub')) {
    await page.waitForSelector('.pa-later', { timeout: 9000 }).then(() => page.evaluate(() => document.querySelector('.pa-later').click())).catch(() => {});
    await look('hub', 'menu');
  }
  for (const id of ids) {
    try {
      await page.setViewportSize({ width: 412, height: 915 });
      await page.evaluate((id) => { try { localStorage.setItem('bloop-intro-' + id, '1'); } catch { /* ok */ } void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === id)); }, id);
      // máquina ocupada: o carregamento pode demorar a aparecer; sem esta espera o teste media o menu do app
      await page.waitForFunction(() => !document.querySelector('#menu.on') && document.querySelector('#game-host .gh-root'), null, { timeout: 45000 });
      for (let k = 0; k < 60 && (await page.$('.gh-loading, .i3-root')); k++) { if (k === 6) await page.touchscreen.tap(30, 30).catch(() => {}); await page.waitForTimeout(400); }
      await page.waitForTimeout(900);
      await look(id, 'início');
      await page.setViewportSize({ width: 915, height: 412 });
      let quiet = 0;
      for (let k = 0; k < 10 && quiet < 2; k++) {
        const hit = await page.evaluate((re) => {
          const on = (b) => { const r = b.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(b).visibility !== 'hidden' && !b.disabled; };
          const all = [...document.querySelectorAll('#game-host button, #game-host [role=button]')].filter(on);
          const b = all.find((b) => b.classList.contains('sm-play')) || all.find((b) => new RegExp(re, 'i').test((b.textContent || b.getAttribute('aria-label') || '').trim()));
          b?.click(); return b ? (b.textContent || b.getAttribute('aria-label') || b.className).trim().slice(0, 30) : '';
        }, START);
        quiet = hit ? 0 : quiet + 1;
        if (hit && process.env.PASSOS) console.log('    toquei:', hit);
        await page.waitForTimeout(hit ? 2200 : 900);
      }
      // sem isto o teste media o menu e dizia "tudo certo" sem ter visto a partida
      const where = await page.evaluate(() => (document.querySelector('#menu.on') ? 'o jogo fechou e voltou ao menu do app' : [...document.querySelectorAll('.sm-play')].some((b) => b.getBoundingClientRect().width > 4) ? 'parou no menu do jogo' : ''));
      if (where) { console.log(`✗ ${id}: não entrou na partida (${where})`); total.push({ id, bad: [where] }); await q.shot(page, `toque-${id}-naoentrou`); }
      await look(id, 'jogando');
      for (const [name, go, ok] of STAGES[id] ?? []) {
        await page.setViewportSize({ width: 915, height: 412 });
        await page.evaluate(go);
        await page.waitForFunction(ok, null, { timeout: 240000 });
        await page.waitForTimeout(900);
        await look(id, name);
      }
    } catch (e) { console.log(`✗ ${id}: ${String(e).slice(0, 160)}`); total.push({ id, bad: [String(e)] }); }
    await page.evaluate(() => window.__bloop.closeHost());
  }
  q.writeJSON(`toque-${only ? only.join('_') : 'todos'}.json`, total);
  await ctx.close();
  await q.closeBrowser();
  const n = total.reduce((s, r) => s + r.bad.length, 0);
  console.log(n ? `${n} problema(s)` : 'tudo certo');
  process.exitCode = n ? 1 : 0;
})().catch(async (e) => { console.error(e); await q.closeBrowser(); process.exit(2); });
