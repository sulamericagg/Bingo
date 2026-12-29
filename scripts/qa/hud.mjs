// HUD dos jogos 3D (e da montagem do Monta & Leva): em 740×360, 844×390 e 915×412 nenhum controle (pular, ação, mochila, câmera...) pode
// ficar em cima da barra de itens, das barras, do analógico ou de outro botão. Entra na partida de cada jogo
// pelo caminho de botões abaixo, mexe um pouco e mede as caixas (getBoundingClientRect) de tudo que é visível.
//   node scripts/qa/hud.mjs [id,id,...] [ergo|ring|noergo]
// ERGONOMIA (src/ui/touch/ergo.ts): em 740×360, 915×412 e 1280×800, para cada faixa de idade (5–6 … adulto), o botão de
// PULAR não pode encostar na barra de itens e o centro dele tem que ficar ao alcance do polegar (distância ao canto de
// baixo do lado da mão entre reachMin e reachMax da faixa). ANEL: todo anel de progresso em volta de botão (holdRing)
// tem que estar centrado no botão (≤ 0,6 px) — medido nos jogos e num laboratório com vários formatos e DPRs 1/2/2,625/3.
import * as q from './lib.mjs';

const SIZES = [[740, 360], [844, 390], [915, 412]];
// caminho de toques até a partida (regex do texto do botão, na ordem; os que não aparecem são pulados)
const ROUTES = {
  // telas de início padrão (src/ui/startmenu): cartões só escolhem; o JOGAR grande começa
  noites: ['^jogar'],
  mundo: ['^jogar', '^jogar', '^(jogar|pular|ok)'],
  floresta: ['^3d', '^jogar'],
  garimpo: ['novo jogo', '^(começar|jogar|pular|ok)', '^(começar|jogar|pular|ok)'],
  cozinha: ['^3d', '^jogar', '^(jogar|começar)'],
  voo: ['^voar', 'embarcar|pular'],
  jangada: ['^(jogar|continuar)', '^(jogar|continuar)', '^(jogar|pular|ok)'],
  pink: ['^(jogar|continuar)'],
  ouro: ['^(jogar|continuar)', '^pegar', '^jogar'],
  mercadinho: ['^(jogar|continuar)'],
  volei: ['^amistoso', '^jogar'],
  cavafala: ['restaurar a vila', '^jogar'],
  anomalias: ['turno da noite', '^jogar'],
  disaster: ['^3d', '^jogar'],
  desenho: [],
  studio: [],
  montaleva: [], // entra pela API de debug (SETUP) direto na montagem
};
// jogos que entram por API (?debug) em vez de toques, e tamanhos extras (tablet / retrato)
const SETUP = {
  // tela de montagem de uma fase com metas e várias peças na bandeja (o voltar ficou em cima do excluir: .sm global)
  montaleva: async (page) => {
    for (let i = 0; i < 160 && !(await page.evaluate(() => !!window.__montaleva)); i++) await page.waitForTimeout(250);
    await page.evaluate(() => window.__montaleva.openLevel(9));
    await page.waitForTimeout(1500);
  },
};
const EXTRA = { montaleva: [[1024, 768], [412, 915], [390, 844]] };
// botões que precisam ficar inteiros dentro da tela (fora das bandejas que rolam)
const INSIDE = { montaleva: '.ml-top button, .ml-acts button, .ml-hud, .ml-drive button' };
const only = process.argv[2] && process.argv[2] !== 'all' ? process.argv[2].split(',') : null;
const what = process.argv[3] || 'all'; // all | ergo (só ergonomia) | ring (só laboratório do anel) | noergo
const ERGO_SIZES = [[740, 360], [915, 412], [1280, 800]];
const AGES = ['a5', 'a7', 'a10', 'a13', 'adult'];

/** botão de pular visível + o que encosta nele + alcance do polegar (na página) */
function jumpInPage() {
  const vis = (el) => { const r = el.getBoundingClientRect(); if (r.width < 20 || r.height < 20) return false; let p = el; while (p && p !== document.body) { const c = getComputedStyle(p); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity < 0.2) return false; p = p.parentElement; } return true; };
  const host = document.querySelector('#game-host .gh-root');
  if (!host) return null;
  const J = '.tc-ergo-jump,[data-act=jump],[data-a=jump],[data-k=jump],[data-hold=jump],[data-b=jump],[data-in=jump],.fw-jump,.jg-jump,.cf-jump,.bs-jump,button[class*=jump]';
  const jump = [...host.querySelectorAll(J)].find(vis);
  if (!jump) return { jump: null };
  const e = window.__ergo.get();
  const r = jump.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const right = cx > innerWidth / 2;
  const dist = Math.hypot((right ? innerWidth : 0) - cx, innerHeight - cy);
  // barra de itens / slots: não pode encostar
  const bars = [...host.querySelectorAll('[class*=hot], [class*=slot], [class*=bar]:not([class*=scroll])')].filter((b) => vis(b) && !b.contains(jump) && !jump.contains(b));
  const hit = bars.filter((b) => { const q = b.getBoundingClientRect(); if (q.width > innerWidth * 0.9 && q.height > innerHeight * 0.5) return false; const ix = Math.min(r.right, q.right) - Math.max(r.left, q.left), iy = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top); return ix > 2 && iy > 2; }).map((b) => '.' + String(b.className).trim().split(/\s+/)[0]);
  return { jump: '.' + String(jump.className).trim().split(/\s+/).join('.'), box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], dist: Math.round(dist), min: e.reachMin, max: e.reachMax, size: Math.round(Math.min(r.width, r.height)), minTarget: e.minTarget, bottomGap: Math.round(innerHeight - r.bottom), hit: [...new Set(hit)], inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 };
}
/** anéis de progresso em volta de botões: centro do anel × centro do botão */
function ringsInPage() {
  const out = [];
  for (const ring of document.querySelectorAll('svg.tc-hold, button > svg.ring, button > i[class*=ring], .ix-thr > i')) {
    const b = ring.parentElement; if (!b) continue;
    const wasHidden = getComputedStyle(b).display === 'none';
    if (wasHidden) continue;
    const a = ring.getBoundingClientRect(), c = b.getBoundingClientRect();
    if (!a.width || !c.width) continue;
    out.push({ btn: '.' + String(b.className).trim().split(/\s+/)[0], dx: +(a.left + a.width / 2 - c.left - c.width / 2).toFixed(2), dy: +(a.top + a.height / 2 - c.top - c.height / 2).toFixed(2), w: Math.round(a.width), bw: Math.round(c.width) });
  }
  return out;
}
/** laboratório do anel: vários formatos de botão, com e sem borda torta, medidos na hora */
function ringLab() {
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:40px;top:40px;display:flex;gap:26px;align-items:flex-end;z-index:2147483600;padding:20px;background:#223';
  const shapes = [
    'width:58px;height:58px;border-radius:50%;border:0',
    'width:76px;height:76px;border-radius:26px;border:3px solid #000;padding:8px',
    'width:76px;height:76px;border-radius:26px;border:3px solid #000;border-bottom-width:9px',
    'height:62px;min-width:118px;border-radius:31px;border:0;padding:0 18px',
    'width:44.5px;height:44.5px;border-radius:12px;border:2px solid #000;border-left-width:6px',
    'width:90px;height:60px;border-radius:50%;border:1px solid #000;transform:scale(.9)',
  ];
  const res = [];
  const btns = shapes.map((st) => { const b = document.createElement('button'); b.style.cssText = st + ';background:#7df;position:relative;flex:none;box-sizing:border-box'; b.textContent = 'ok'; box.appendChild(b); return b; });
  document.body.appendChild(box);
  btns.forEach((b, i) => {
    const ring = window.__ergo.ring(b, { color: '#f36', track: '#0006' }); ring.set(0.6);
    const a = ring.el.getBoundingClientRect(), c = b.getBoundingClientRect();
    res.push({ i, dx: +(a.left + a.width / 2 - c.left - c.width / 2).toFixed(2), dy: +(a.top + a.height / 2 - c.top - c.height / 2).toFixed(2), gapL: +(c.left - a.left).toFixed(2), gapR: +(a.right - c.right).toFixed(2), gapT: +(c.top - a.top).toFixed(2), gapB: +(a.bottom - c.bottom).toFixed(2) });
  });
  return res;
}

async function tapText(page, re) {
  const h = await page.evaluateHandle((re) => { const R = new RegExp(re, 'i'); return [...document.querySelectorAll('#game-host button, #game-host [role=button]')].find((b) => { const r = b.getBoundingClientRect(); return r.width > 4 && r.bottom <= innerHeight && R.test((b.textContent || b.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ')); }) || null; }, re);
  if (!(await h.evaluate((x) => !!x))) return false;
  await q.tapSel(page, h.asElement()); return true;
}

/** caixas de tudo que é controle ou HUD fixo; devolve pares que se sobrepõem */
function overlapsInPage() {
  const vis = (el) => { let p = el; while (p && p !== document.body) { const c = getComputedStyle(p); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity < 0.2) return false; p = p.parentElement; } return true; };
  const host = document.querySelector('#game-host .gh-root');
  if (!host) return { items: 0, pairs: [] };
  const sel = 'button, [role=button], .tc-joy.on .tc-ring, .tc-joy.idle .tc-ring, [class*=hot], [class*=slot], [class*=bar]:not([class*=scroll]), [class*=bag], [class*=meter], [class*=hearts], [class*=vitals]';
  let els = [...host.querySelectorAll(sel), ...document.querySelectorAll('.on-pill')].filter((e) => { const r = e.getBoundingClientRect(); return r.width >= 18 && r.height >= 18 && r.width < innerWidth * 0.8 && r.height < innerHeight * 0.6 && vis(e) && (getComputedStyle(e).pointerEvents !== 'none' || e.classList.contains('tc-ring') || !e.matches('button')); });
  // ignora telas/menus por cima (modais) — só HUD de jogo
  const over = (e) => { for (let p = e; p && p !== host; p = p.parentElement) if (p.matches('[class*=modal], [class*=sheet], [class*=menu]:not([class*=hud]), [class*=dialog], [class*=panel]:not([class*=hud])')) return true; return false; };
  els = els.filter((e) => !over(e));
  const name = (e) => (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : e.tagName) + (e.textContent ? ' "' + e.textContent.trim().replace(/\s+/g, ' ').slice(0, 14) + '"' : '');
  const pairs = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
    const a = els[i], b = els[j];
    if (a.contains(b) || b.contains(a)) continue;
    // irmãos dentro da mesma barra (slots de um hotbar) não contam
    const ctrl = (e) => e.matches('button, [role=button], .tc-ring');
    if (!ctrl(a) && !ctrl(b)) continue;
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    const ix = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), iy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
    if (ix <= 4 || iy <= 4) continue;
    const area = ix * iy, small = Math.min(ra.width * ra.height, rb.width * rb.height);
    if (area < 120 && area < small * 0.08) continue;
    pairs.push(`${name(a)} × ${name(b)} (${Math.round(ix)}×${Math.round(iy)}px)`);
  }
  return { items: els.length, pairs: [...new Set(pairs)] };
}

(async () => {
  await q.ensureBaseState();
  const { page, cdp, ctx, errs } = await q.open('pixel', { rotate: { portrait: [412, 915], landscape: [844, 390] } });
  await q.waitHub(page);
  const ids = await page.evaluate(() => window.__bloop.listGames().map((g) => g.id));
  const res = [];
  const ergo = [];
  const rings = [];
  for (const id of Object.keys(ROUTES)) {
    if (what === 'ring') break;
    if (!ids.includes(id) || (only && !only.includes(id))) continue;
    if (await page.$('#game-host.on')) await page.evaluate(() => window.__bloop.closeHost());
    await page.setViewportSize({ width: 412, height: 915 }); await page.waitForTimeout(400);
    // abertura de cinema do jogo 2D já vista (senão ela cobre a montagem)
    await page.evaluate((id) => { try { localStorage.setItem('bloop-intro-' + id, '1'); } catch { /* ok */ } }, id);
    await page.evaluate((id) => void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === id)), id);
    let w = 0; while (w < 40000 && (await page.$('#game-host .gh-loading'))) { await page.waitForTimeout(250); w += 250; }
    await page.waitForTimeout(1500);
    for (let k = 0; k < 40 && (await page.$('.i3-root')); k++) { if (k === 4) await page.touchscreen.tap(30, 30).catch(() => {}); await page.waitForTimeout(400); } // intro 3D por cima
    await page.waitForTimeout(1500);
    for (const re of ROUTES[id]) { if (await tapText(page, re)) await page.waitForTimeout(3500); }
    if (SETUP[id]) await SETUP[id](page);
    else {
      await page.waitForTimeout(6000);
      const [W, H] = await page.evaluate(() => [innerWidth, innerHeight]);
      await q.hold(cdp, [W * 0.14, H * 0.76], [W * 0.14, H * 0.62], 1200); // mostra o analógico
    }
    for (const [sw, sh] of what === 'ergo' ? [] : SIZES.concat(EXTRA[id] || [])) {
      await page.setViewportSize({ width: sw, height: sh }); await page.waitForTimeout(1300);
      const o = await page.evaluate(overlapsInPage);
      if (SETUP[id] && !o.items) o.pairs.push('nenhum controle na tela (não entrou na montagem?)');
      if (INSIDE[id]) {
        const out = await page.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 4 && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1); }).map((e) => '.' + String(e.className).split(' ')[0] + (e.dataset.a ? `[${e.dataset.a}]` : '')), INSIDE[id]);
        for (const n of out) o.pairs.push(`${n} fora da tela`);
      }
      const shot = await q.shot(page, `hud-${id}-${sw}x${sh}`);
      res.push({ id, size: `${sw}x${sh}`, ...o, shot });
      console.log(`${o.pairs.length ? '✗' : '✓'} ${id.padEnd(10)} ${sw}x${sh} itens=${o.items}${o.pairs.length ? '\n    ' + o.pairs.slice(0, 8).join('\n    ') : ''}`);
    }
    // ---- ergonomia do pulo por faixa de idade + anéis de progresso ----
    if (what !== 'noergo' && !SETUP[id]) {
      await page.setViewportSize({ width: 915, height: 412 }); await page.waitForTimeout(900);
      const probe = await page.evaluate(jumpInPage);
      if (!probe || !probe.jump) console.log(`  · ${id.padEnd(10)} pulo: — (sem botão de pular no toque)`);
      else for (const [sw, sh] of ERGO_SIZES) {
        await page.setViewportSize({ width: sw, height: sh }); await page.waitForTimeout(700);
        const row = [];
        for (const age of AGES) {
          await page.evaluate((a) => window.__ergo.setAge(a), age); await page.waitForTimeout(450);
          const j = await page.evaluate(jumpInPage);
          if (!j || !j.jump) { row.push(`${age}:sumiu`); ergo.push({ id, size: `${sw}x${sh}`, age, ok: false, why: 'sumiu' }); continue; }
          const why = [];
          if (j.hit.length) why.push('em cima de ' + j.hit.join(','));
          if (j.dist > j.max) why.push(`longe ${j.dist}>${j.max}`);
          if (j.dist < j.min) why.push(`no canto ${j.dist}<${j.min}`);
          if (j.size < Math.min(56, j.minTarget) - 1) why.push(`pequeno ${j.size}`);
          if (!j.inside) why.push('fora da tela');
          ergo.push({ id, size: `${sw}x${sh}`, age, ok: !why.length, why: why.join('; '), ...j });
          row.push(`${age}:${why.length ? '✗ ' + why.join('; ') : '✓' + j.dist}`);
          if (age === 'a5' || age === 'adult') await q.shot(page, `ergo-${id}-${sw}x${sh}-${age}`);
        }
        console.log(`  ${row.some((x) => x.includes('✗') || x.includes('sumiu')) ? '✗' : '✓'} ${id.padEnd(10)} pulo ${probe.jump} ${sw}x${sh}  ${row.join('  ')}`);
      }
      await page.evaluate(() => window.__ergo.setAge(''));
      await page.setViewportSize({ width: 915, height: 412 }); await page.waitForTimeout(500);
      const rg = await page.evaluate(ringsInPage);
      for (const g of rg) { const ok = Math.abs(g.dx) <= 0.6 && Math.abs(g.dy) <= 0.6; rings.push({ id, ...g, ok }); console.log(`  ${ok ? '✓' : '✗'} ${id.padEnd(10)} anel em ${g.btn}: desvio ${g.dx},${g.dy} px`); }
    }
    if (errs.length) console.log('    E ' + errs.slice(0, 2).join(' | ').slice(0, 300));
    errs.length = 0;
  }
  q.writeJSON('hud-report.json', res);
  q.writeJSON('ergo-report.json', { ergo, rings });
  await ctx.close();
  // ---- laboratório do anel em vários DPRs ----
  const lab = [];
  if (what !== 'noergo') for (const dpr of [1, 2, 2.625, 3]) {
    q.PROFILES['lab' + dpr] = { ...q.PROFILES.land915, deviceScaleFactor: dpr };
    const o = await q.open('lab' + dpr, { gl: false });
    await q.waitHub(o.page);
    const r = await o.page.evaluate(ringLab);
    const bad = r.filter((x) => Math.abs(x.dx) > 0.6 || Math.abs(x.dy) > 0.6 || Math.abs(x.gapL - x.gapR) > 1.2 || Math.abs(x.gapT - x.gapB) > 1.2);
    lab.push({ dpr, r, ok: !bad.length });
    console.log(`${bad.length ? '✗' : '✓'} anel (laboratório) DPR ${dpr}: ${r.map((x) => `${x.dx},${x.dy}`).join(' | ')}`);
    if (dpr === 2.625) await q.shot(o.page, 'ergo-ringlab');
    await o.ctx.close();
  }
  q.writeJSON('ergo-report.json', { ergo, rings, lab });
  await q.closeBrowser();
  process.exitCode = res.some((r) => r.pairs.length) || ergo.some((e) => !e.ok) || rings.some((r) => !r.ok) || lab.some((l) => !l.ok) ? 1 : 0;
})().catch(async (e) => { console.error(e); await q.closeBrowser(); process.exit(2); });
