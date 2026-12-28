// QA da camada de entrada (src/ui/input): teclado+mouse e controle SIMULADOS passando por TODOS os jogos.
//   QA_URL=http://127.0.0.1:5406/ node scripts/qa/input.mjs [ids,separados,por,vírgula] [kbm|pad|ps]
// Para cada jogo, em cada aparelho: entrar (só teclado / só controle, pelo foco), andar, olhar (mouse preso /
// analógico direito), pular, interagir, abrir e fechar o menu, sair. O controle é um Gamepad falso injetado em
// navigator.getGamepads (mapeamento "standard"). "andar"/"olhar" são medidos pela mudança da imagem do jogo
// (contra a imagem parada); "pular"/"interagir" pelo que o jogo RECEBEU (tecla nativa / botão do HUD).
// Saída: tabela no console + shots-qa/input-report.json + prints input-<id>-<modo>.png
import * as q from './lib.mjs';

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
q.PROFILES.desk = { viewport: { width: 1280, height: 720 }, screen: { width: 1280, height: 720 }, hasTouch: false, isMobile: false, deviceScaleFactor: 1, userAgent: UA };

// caminho até o jogo valendo: textos dos botões a acionar, em ordem (regex, sem diferenciar maiúsculas)
const ROUTES = {
  orbit: [],
  noites: ['^jogar'],
  mundo: ['novo mundo', '^jogar'],
  floresta: ['^3d', '^jogar'],
  garimpo: ['novo jogo', '^(começar|jogar|pular|ok)', '^(começar|jogar|pular|ok)'],
  cozinha: ['^3d', '^jogar', '^(jogar|começar)'],
  voo: ['^voar', 'embarcar|pular'],
  jangada: ['nova jangada|^continuar', '^(jogar|continuar)'],
  pink: ['^(jogar|continuar)'],
  cavafala: ['restaurar a vila', '^jogar'],
  anomalias: ['turno da noite', '^jogar'],
  disaster: ['^3d', '^jogar'],
};
const PAD_IDS = {
  pad: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)',
  ps: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
};
const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, SELECT: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const only = process.argv[2] && process.argv[2] !== 'all' ? process.argv[2].split(',') : null;
const modes = process.argv[3] ? process.argv[3].split(',') : ['kbm', 'pad'];

/* ---------------- página: sondas ---------------- */
function initProbe() {
  // controle falso
  const pad = { id: '', index: 0, connected: false, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), timestamp: 0, vibrationActuator: { playEffect() { window.__rumbles = (window.__rumbles || 0) + 1; return Promise.resolve('complete'); } } };
  window.__pad = pad;
  navigator.getGamepads = () => (pad.connected ? [pad, null, null, null] : [null, null, null, null]);
  // o que o JOGO recebeu da camada (eventos sintéticos) e do teclado de verdade
  window.__got = [];
  const name = (el) => (el && el.tagName ? el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '') : '?');
  addEventListener('keydown', (e) => { if (!e.repeat) window.__got.push((e.isTrusted ? 'K:' : 'k:') + e.code); }, false);
  addEventListener('pointerdown', (e) => { if (!e.isTrusted) window.__got.push('p:' + name(e.target)); }, true);
  addEventListener('click', (e) => { if (!e.isTrusted) window.__got.push('c:' + name(e.target)); }, true);
  // a pergunta de idade não entra neste roteiro
  try { const c = JSON.parse(localStorage.getItem('bw-controls') || '{}'); c.ageAsked = true; localStorage.setItem('bw-controls', JSON.stringify(c)); } catch { /* ok */ }
}
const st = (page) => page.evaluate(() => ({ ...(window.__input ? window.__input() : {}), host: !!document.querySelector('#game-host.on') || !document.querySelector('#menu.on'), confirm: !!document.querySelector('.gh-confirm.on'), loading: !!document.querySelector('#game-host .gh-loading'), data: document.documentElement.dataset.input, padFam: document.documentElement.dataset.pad || '' }));
const got = (page) => page.evaluate(() => { const g = window.__got; window.__got = []; return g; });

/** imagem do jogo reduzida a 48×27 tons de cinza (decodificada na própria página) */
async function thumb(page) {
  const b64 = (await page.screenshot({ type: 'jpeg', quality: 40 })).toString('base64');
  return page.evaluate(async (b64) => {
    const bmp = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + b64)).blob());
    const c = document.createElement('canvas'); c.width = 48; c.height = 27;
    const x = c.getContext('2d'); x.drawImage(bmp, 0, 0, 48, 27);
    const d = x.getImageData(0, 0, 48, 27).data; const o = [];
    for (let i = 0; i < d.length; i += 4) o.push((d[i] * 3 + d[i + 1] * 6 + d[i + 2]) / 10);
    return o;
  }, b64);
}
function diff(a, b) { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; }
/** a imagem mudou MAIS com a ação do que parada? devolve {ok, idle, act} */
async function moved(page, act, ms = 900) {
  const a = await thumb(page); await page.waitForTimeout(ms); const b = await thumb(page);
  const idle = diff(a, b);
  await act(true); await page.waitForTimeout(ms); const c = await thumb(page); await act(false);
  const d = diff(b, c);
  return { ok: d > Math.max(1.2, idle * 1.8), idle: +idle.toFixed(2), act: +d.toFixed(2) };
}

/* ---------------- aparelhos ---------------- */
function device(page, mode) {
  if (mode === 'kbm') return {
    name: 'kbm',
    confirm: () => page.keyboard.press('Enter', { delay: 60 }),
    back: () => page.keyboard.press('Escape', { delay: 60 }),
    dir: (d) => page.keyboard.press({ up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }[d], { delay: 60 }),
    walk: async (on) => (on ? page.keyboard.down('KeyW') : page.keyboard.up('KeyW')),
    side: async (on) => (on ? page.keyboard.down('KeyD') : page.keyboard.up('KeyD')),
    look: async (on) => { if (!on) return; for (let i = 0; i < 12; i++) { await page.mouse.move(640 + (i % 2 ? 60 : 0) + i * 14, 360, { steps: 2 }); await page.waitForTimeout(40); } },
    jump: () => page.keyboard.press('Space', { delay: 120 }),
    interact: () => page.keyboard.press('KeyF', { delay: 120 }),
    pause: () => page.keyboard.press('Escape', { delay: 60 }),
    wake: async () => { await page.keyboard.press('ShiftRight'); },
  };
  const btn = async (i, down) => page.evaluate(([i, down]) => { const b = window.__pad.buttons[i]; b.pressed = b.touched = down; b.value = down ? 1 : 0; window.__pad.timestamp = performance.now(); }, [i, down]);
  const tap = async (i, ms = 260) => { await btn(i, true); await page.waitForTimeout(ms); await btn(i, false); await page.waitForTimeout(160); };
  const axes = (a) => page.evaluate((a) => { window.__pad.axes = a; window.__pad.timestamp = performance.now(); }, a);
  return {
    name: mode,
    confirm: () => tap(B.A),
    back: () => tap(B.B),
    dir: (d) => tap({ up: B.UP, down: B.DOWN, left: B.LEFT, right: B.RIGHT }[d]),
    walk: (on) => axes(on ? [0, -1, 0, 0] : [0, 0, 0, 0]),
    side: (on) => axes(on ? [1, 0, 0, 0] : [0, 0, 0, 0]),
    look: (on) => axes(on ? [0, 0, 0.95, 0] : [0, 0, 0, 0]),
    jump: () => tap(B.A),
    interact: () => tap(B.X),
    pause: () => tap(B.START),
    wake: async () => { await page.evaluate((id) => { window.__pad.id = id; window.__pad.connected = true; }, PAD_IDS[mode]); await page.waitForTimeout(900); await tap(B.L3); },
  };
}

/* ---------------- foco: ir até um botão pelo texto ---------------- */
const focusInfo = (page, re) => page.evaluate((re) => {
  const R = new RegExp(re, 'i');
  const txt = (b) => (b.textContent || b.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ');
  const hit = (b) => { const r = b.getBoundingClientRect(); if (r.width < 5 || r.bottom > innerHeight + 2 || r.top < -2) return false; const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!t && (b === t || b.contains(t)); };
  const tgt = [...document.querySelectorAll('button, [role=button], a[href], .sm-card, [data-nav]')].find((b) => R.test(txt(b)) && hit(b));
  const cur = window.__nav && window.__nav.visible() ? window.__nav.current() : null;
  const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  return { found: !!tgt, at: !!tgt && !!cur && (cur === tgt || tgt.contains(cur) || cur.contains(tgt)), t: tgt ? box(tgt) : null, c: cur ? box(cur) : null, cur: cur ? txt(cur).slice(0, 24) : '' };
}, re);
/** anda o foco (setas / direcional) até o botão e confirma. true = acionou só pelo aparelho */
async function focusPress(page, dev, re, max = 14) {
  let last = '';
  for (let i = 0; i < max; i++) {
    const f = await focusInfo(page, re);
    if (!f.found) return false;
    if (f.at) { await dev.confirm(); return true; }
    if (!f.c) { await dev.dir('down'); await page.waitForTimeout(250); continue; }
    const dx = f.t.x - f.c.x, dy = f.t.y - f.c.y;
    let d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    const key = f.cur + '|' + d;
    if (key === last) d = Math.abs(dx) > Math.abs(dy) ? (dy > 0 ? 'down' : 'up') : dx > 0 ? 'right' : 'left'; // travou: tenta o outro eixo
    last = key;
    await dev.dir(d); await page.waitForTimeout(250);
  }
  return false;
}
async function clickText(page, re) {
  const f = await focusInfo(page, re);
  if (!f.found) return false;
  await page.mouse.click(f.t.x, f.t.y); return true;
}

/* ---------------- um jogo, um aparelho ---------------- */
async function launch(page, id) {
  if (await page.$('#game-host.on')) { await page.evaluate(() => window.__bloop.closeHost()); await page.waitForTimeout(700); }
  if (!(await page.$('#menu.on'))) { for (let i = 0; i < 4 && !(await page.$('#menu.on')); i++) { await page.evaluate(() => window.__bloop.ui.back()); await page.waitForTimeout(700); } }
  await page.evaluate((id) => { try { localStorage.setItem('bloop-intro-' + id, '1'); } catch { /* ok */ } }, id);
  await page.evaluate((id) => void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === id)), id);
  let w = 0; while (w < 45000 && (await page.$('#game-host .gh-loading'))) { await page.waitForTimeout(250); w += 250; }
  await page.waitForTimeout(1500);
  for (let k = 0; k < 30 && (await page.$('.i3-root')); k++) { if (k === 3) await page.mouse.click(30, 30).catch(() => {}); await page.waitForTimeout(400); }
  await page.waitForTimeout(1200);
}

async function runOne(page, id, mode, errs) {
  const r = { id, mode, enter: '', walk: '', look: '', jump: '', interact: '', menu: '', exit: '', notes: [] };
  const dev = device(page, mode);
  await launch(page, id);
  await dev.wake(); await page.waitForTimeout(500);
  let s = await st(page);
  if (!s.host) { r.enter = '✗ não abriu'; return r; }
  if (s.data !== (mode === 'kbm' ? 'kbm' : 'pad')) r.notes.push(`modo=${s.data}`);
  if (mode !== 'kbm') { const want = mode === 'ps' ? 'ps' : 'xbox'; if (s.padFam !== want) r.notes.push(`glifos=${s.padFam || '—'} (esperado ${want})`); }

  /* entrar só pelo aparelho */
  let byDev = true;
  for (const re of ROUTES[id] ?? []) {
    s = await st(page); if (s.play) break;
    if (!(await focusInfo(page, re)).found) continue;
    if (!(await focusPress(page, dev, re))) { byDev = false; r.notes.push(`foco não chegou em /${re}/`); await clickText(page, re); if (mode !== 'kbm') await dev.wake(); }
    await page.waitForTimeout(3200);
  }
  for (let i = 0; i < 5; i++) {
    s = await st(page); if (s.play) break;
    await page.waitForTimeout(1500); s = await st(page); if (s.play) break;
    if (i >= 1) { await dev.confirm(); await page.waitForTimeout(2500); }
  }
  s = await st(page);
  r.enter = s.play ? (byDev ? '✓' : '~ (com clique)') : '✗ não chegou ao jogo';
  await got(page);
  if (!s.play) { r.shot = await q.shot(page, `input-${id}-${mode}`); await exit(page, dev, r); return r; }
  await page.waitForTimeout(1500);

  /* olhar */
  s = await st(page);
  if (s.look3d) {
    if (mode === 'kbm') {
      await page.mouse.click(640, 380); await page.waitForTimeout(500);
      s = await st(page);
      if (!s.locked) r.notes.push('mouse não prendeu');
    }
    const m = await moved(page, dev.look, 800);
    r.look = (m.ok ? '✓' : '✗') + (mode === 'kbm' ? (s.locked ? ' preso' : ' solto') : '') + ` (${m.idle}→${m.act})`;
    const xh = await page.evaluate(() => { const x = document.querySelector('.in-xhair'); if (!x || getComputedStyle(x).display === 'none') return null; const b = x.getBoundingClientRect(); return [Math.round(b.left + b.width / 2 - innerWidth / 2), Math.round(b.top + b.height / 2 - innerHeight / 2)]; });
    r.xhair = xh ? (xh[0] === 0 && xh[1] === 0 ? 'centro' : `fora ${xh}`) : 'do jogo/sem';
  } else r.look = s.cursor ? '— cursor' : '— (sem olhar)';

  /* andar */
  if ((s.cursor || s.mapCursor) && !s.look3d) r.walk = '— cursor';
  else if (s.moveHint === 'none' || s.raw) r.walk = '— (jogo sem andar)';
  else {
    let m = await moved(page, dev.walk, 1000); let how = '';
    if (!m.ok) { m = await moved(page, dev.side, 1000); how = ' de lado'; }
    r.walk = (m.ok ? '✓' + how : '✗') + ` (${m.idle}→${m.act})`;
  }

  /* pular / interagir: o que o jogo recebeu */
  await got(page); await dev.jump(); await page.waitForTimeout(350);
  let g = (await got(page)).filter((x) => !/^K:(ShiftRight)$/.test(x));
  r.jump = g.length ? '✓ ' + g.slice(0, 2).join(' ') : '— nada';
  await dev.interact(); await page.waitForTimeout(350);
  g = await got(page);
  r.interact = g.length ? '✓ ' + g.slice(0, 2).join(' ') : '— nada';
  // botões de toque escondidos / dicas visíveis
  r.hud = await page.evaluate(() => ({ joy: [...document.querySelectorAll('.tc-joy')].some((e) => getComputedStyle(e).display !== 'none'), hints: !!document.querySelector('.in-hints span'), badges: [...document.querySelectorAll('.in-badges>i')].filter((e) => e.style.display !== 'none').length }));
  r.shot = await q.shot(page, `input-${id}-${mode}`);

  /* abrir e fechar o menu */
  s = await st(page);
  if (!s.play) { await dev.confirm(); await page.waitForTimeout(1200); }
  await dev.pause(); await page.waitForTimeout(1300);
  s = await st(page);
  const opened = !s.play;
  if (opened) await q.shot(page, `input-${id}-${mode}-menu`);
  if (opened) { await dev.back(); await page.waitForTimeout(1300); s = await st(page); }
  r.menu = opened ? (s.play ? '✓' : '~ abre; voltar não fechou') : '✗ não abriu';
  if (opened && !s.play) { for (const re of ['^continuar', '^voltar', '^jogar']) if (await focusPress(page, dev, re, 8)) break; await page.waitForTimeout(1200); if ((await st(page)).play) r.menu = '✓ (pelo Continuar)'; }

  await exit(page, dev, r);
  if (errs.length) { r.notes.push('E ' + errs.slice(0, 2).join(' | ').slice(0, 200)); errs.length = 0; }
  return r;
}

/** sair só pelo aparelho: voltar → (pausa do jogo → Sair) → "Sair do jogo?" → Sair */
async function exit(page, dev, r) {
  for (let i = 0; i < 8; i++) {
    const s = await st(page);
    if (!s.host) { r.exit = '✓'; return; }
    if (!s.play && (await focusInfo(page, '\\bsair\\b')).found) { if (!(await focusPress(page, dev, '\\bsair\\b', 10))) { r.notes.push('foco não chegou no Sair'); break; } await page.waitForTimeout(1800); continue; }
    if (s.play) await dev.pause(); else await dev.back();
    await page.waitForTimeout(1200);
  }
  const s = await st(page);
  r.exit = s.host ? '✗' : '✓';
  if (s.host) { await page.evaluate(() => window.__bloop.closeHost()); await page.waitForTimeout(600); }
}

/* ---------------- hub: foco só pelo aparelho ---------------- */
async function hubCheck(page, mode) {
  const dev = device(page, mode);
  const out = { id: 'hub', mode, notes: [] };
  await dev.wake(); await page.waitForTimeout(600);
  await dev.dir('down'); await page.waitForTimeout(300);
  const seen = new Set();
  for (const d of ['down', 'down', 'right', 'right', 'up', 'left', 'up', 'up', 'right', 'down']) {
    const f = await page.evaluate(() => { const c = window.__nav.visible() ? window.__nav.current() : null; return c ? (c.textContent || c.getAttribute('aria-label') || c.className).trim().replace(/\s+/g, ' ').slice(0, 20) : ''; });
    if (f) seen.add(f);
    await dev.dir(d); await page.waitForTimeout(260);
  }
  out.focus = seen.size >= 3 ? `✓ ${seen.size} alvos` : `✗ ${[...seen].join(',') || 'sem foco'}`;
  out.ring = await page.evaluate(() => { const r = document.querySelector('.nav-ring.on'); const c = window.__nav.current(); if (!r || !c) return '✗ sem anel'; const a = r.getBoundingClientRect(), b = c.getBoundingClientRect(); const dx = Math.abs(a.left + a.width / 2 - b.left - b.width / 2), dy = Math.abs(a.top + a.height / 2 - b.top - b.height / 2); return dx < 1.5 && dy < 1.5 ? '✓ centrado' : `✗ fora ${dx.toFixed(1)},${dy.toFixed(1)}`; });
  out.shot = await q.shot(page, `input-hub-${mode}`);
  // abre os Ajustes e fecha com "voltar"
  const opened = await focusPress(page, dev, '^(ajustes|configurações|settings)$|ajustes', 16);
  await page.waitForTimeout(900);
  const modal = await page.evaluate(() => !!document.querySelector('.modal-screen.on, [role=dialog]:not(.gh-confirm)'));
  if (modal) { out.shot2 = await q.shot(page, `input-hub-${mode}-ajustes`); await dev.back(); await page.waitForTimeout(800); }
  const closed = !(await page.evaluate(() => !!document.querySelector('.modal-screen.on')));
  out.settings = opened && modal ? (closed ? '✓ abre e fecha' : '✗ voltar não fechou') : '~ não achei Ajustes pelo foco';
  return out;
}

(async () => {
  await q.ensureBaseState();
  const { ctx, page, errs } = await q.open('desk', { gl: false });
  await ctx.addInitScript(initProbe);
  await page.reload({ waitUntil: 'load' });
  // abertura: clique pula
  for (let i = 0; i < 80; i++) {
    const o = await page.evaluate(() => ({ hub: !!document.querySelector('#menu.on'), dbg: !!window.__bloop, intro: !!document.querySelector('.bo-intro, .gfxc') }));
    if (o.hub && o.dbg && !o.intro) break;
    if (o.intro && i > 2) await page.mouse.click(20, 200).catch(() => {});
    await page.waitForTimeout(500);
  }
  await page.waitForTimeout(800);
  const all = await page.evaluate(() => window.__bloop.listGames().map((g) => g.id));
  const ids = all.filter((id) => !only || only.includes(id));
  const res = [];
  if (!only || only.includes('hub')) for (const mode of modes) { const h = await hubCheck(page, mode); res.push(h); console.log(`hub ${mode}: foco ${h.focus} · anel ${h.ring} · ajustes ${h.settings}`); if (mode !== 'kbm') await page.evaluate(() => { window.__pad.connected = false; }); }
  for (const id of ids) for (const mode of modes) {
    let r;
    if (page.isClosed()) break;
    try { r = await runOne(page, id, mode, errs); } catch (e) { r = { id, mode, enter: '✗ erro', notes: [String(e.message || e).slice(0, 160)] }; await page.evaluate(() => window.__bloop.closeHost()).catch(() => {}); }
    if (mode !== 'kbm') await page.evaluate(() => { window.__pad.connected = false; window.__pad.axes = [0, 0, 0, 0]; }).catch(() => {});
    await page.keyboard.up('KeyW').catch(() => {});
    res.push(r);
    console.log(`${id.padEnd(10)} ${mode.padEnd(3)} entrar ${r.enter} | andar ${r.walk} | olhar ${r.look}${r.xhair ? ' mira ' + r.xhair : ''} | pular ${r.jump} | usar ${r.interact} | menu ${r.menu} | sair ${r.exit}${r.hud ? ` | joy ${r.hud.joy ? 'VISÍVEL' : 'oculto'} dicas ${r.hud.hints ? 's' : 'n'} selos ${r.hud.badges}` : ''}${r.notes.length ? '\n    · ' + r.notes.join(' · ') : ''}`);
    q.writeJSON('input-report.json', res);
  }
  q.writeJSON('input-report.json', res);
  await ctx.close(); await q.closeBrowser();
  const bad = res.filter((r) => r.id !== 'hub' && (/^✗/.test(r.enter) || /^✗/.test(r.exit || '')));
  process.exitCode = bad.length ? 1 : 0;
})().catch(async (e) => { console.error(e); await q.closeBrowser(); process.exit(2); });
