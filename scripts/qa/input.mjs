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
  mundo: ['^jogar', '^jogar', '^(jogar|pular|ok)'],
  floresta: ['^3d', '^jogar'],
  garimpo: ['novo jogo', '^(começar|jogar|pular|ok)', '^(começar|jogar|pular|ok)'],
  cozinha: ['^3d', '^jogar', '^(jogar|começar)'],
  voo: ['^voar', 'embarcar|pular'],
  ouro: ['^(jogar|continuar)', '^pegar', '^jogar'],
  jangada: ['^(jogar|continuar)', '^(jogar|continuar)', '^(jogar|pular|ok)'],
  pink: ['^(jogar|continuar)'],
  mercadinho: ['^(jogar|continuar)'],
  cavafala: ['restaurar a vila', '^jogar'],
  anomalias: ['turno da noite', '^jogar', '^pronto'],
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
  return { ok: d > Math.max(1.2, idle * 1.5), idle: +idle.toFixed(2), act: +d.toFixed(2) };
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
let trail = [];
async function focusPress(page, dev, re, max = 16, vfirst = false) {
  const tried = new Set(); trail = [];
  for (let i = 0; i < max; i++) {
    const f = await focusInfo(page, re);
    if (!f.found) return false;
    if (f.at) { await dev.confirm(); return true; }
    if (!f.c) { await dev.dir('down'); await page.waitForTimeout(250); continue; }
    const dx = f.t.x - f.c.x, dy = f.t.y - f.c.y;
    const h = dx > 0 ? 'right' : 'left', v = dy > 0 ? 'down' : 'up';
    // como uma pessoa: primeiro o eixo maior; se dali já tentou, o outro eixo (não repete o mesmo passo do mesmo lugar)
    const order = !vfirst && Math.abs(dx) > Math.abs(dy) ? [h, v] : Math.abs(dy) < 12 ? [h, v] : [v, h];
    const at = Math.round(f.c.x) + ',' + Math.round(f.c.y);
    trail.push(`${f.cur.slice(0, 10)}@${at}`);
    const d = order.find((x) => !tried.has(at + '|' + x)) ?? order[i % 2];
    tried.add(at + '|' + d);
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
  for (let k = 0; k < 6; k++) {
    await page.evaluate((id) => void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === id)), id);
    await page.waitForTimeout(900);
    // o hub ignora o pedido enquanto outra abertura ainda está terminando: confere e tenta de novo
    if (id === 'orbit' ? !(await page.$('#menu.on')) : (await page.evaluate(() => window.__input().game)) === id) break;
    await page.waitForTimeout(1200);
  }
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

  if (mode !== 'kbm') r.rumble = await page.evaluate(() => window.__rumbles || 0);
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
    if (i === 3) { await dev.back(); await page.waitForTimeout(1500); } // álbum/ajuda que abre sozinho por cima (Anomalias): "voltar" fecha
    else if (i >= 1) { await dev.confirm(); await page.waitForTimeout(2500); }
  }
  s = await st(page);
  r.enter = s.play ? (byDev ? '✓' : '~ (com clique)') : '✗ não chegou ao jogo';
  await got(page);
  if (!s.play) { r.shot = await q.shot(page, `input-${id}-${mode}`); await exit(page, dev, r); return r; }
  await page.waitForTimeout(1500);

  /* olhar */
  s = await st(page);
  for (let i = 0; i < (id === 'mundo' ? 40 : 4) && !s.look3d && !s.cursor; i++) { await page.waitForTimeout(500); s = await st(page); } // o Mundo ainda gera o terreno com a tela já no ar
  if (s.look3d) {
    if (mode === 'kbm') {
      await page.mouse.click(640, 380); await page.waitForTimeout(500);
      s = await st(page);
      if (!s.locked) r.notes.push('mouse não prendeu');
    }
    const m = await moved(page, dev.look, 800);
    r.look = (m.ok ? '✓' : m.idle > 8 ? '~ inconclusivo (cena agitada)' : '✗') + (mode === 'kbm' ? (s.locked ? ' preso' : ' solto') : '') + ` (${m.idle}→${m.act})`;
    const xh = await page.evaluate(() => { const x = document.querySelector('.in-xhair'); if (!x || getComputedStyle(x).display === 'none') return null; const b = x.getBoundingClientRect(); return [Math.round(b.left + b.width / 2 - innerWidth / 2), Math.round(b.top + b.height / 2 - innerHeight / 2)]; });
    r.xhair = xh ? (xh[0] === 0 && xh[1] === 0 ? 'centro' : `fora ${xh}`) : 'do jogo/sem';
  } else r.look = s.cursor ? '— cursor' : '— (sem olhar)';

  /* andar */
  if ((s.cursor || s.mapCursor) && !s.look3d) r.walk = '— cursor';
  else if (s.moveHint === 'none' || s.raw) r.walk = '— (jogo sem andar)';
  else {
    let m = await moved(page, dev.walk, 1000); let how = '';
    if (!m.ok) { m = await moved(page, dev.side, 1000); how = ' de lado'; }
    const s2 = await st(page);
    // cena que muda sozinha o tempo todo (mar, tempestade): a imagem não serve de prova
    r.walk = (m.ok ? '✓' + how : m.idle > 8 ? `~ inconclusivo (cena agitada${s2.joyLive ? '; o jogo lê o analógico compartilhado' : ''})` : '✗') + ` (${m.idle}→${m.act})`;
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
  if (opened && mode === 'kbm' && s.locked) r.notes.push('mouse continuou preso com o menu aberto');
  if (opened) await q.shot(page, `input-${id}-${mode}-menu`);
  const sig = () => page.evaluate(() => { const e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); let p = e; while (p && p.parentElement && p.getBoundingClientRect().width < innerWidth * 0.25) p = p.parentElement; return (p ? (p.className || p.tagName) + '|' + (p.textContent || '').replace(/\s+/g, ' ').slice(0, 60) : '') + '|' + document.querySelectorAll('button').length; });
  const before = opened ? await sig() : '';
  if (opened) { await dev.back(); await page.waitForTimeout(1300); s = await st(page); }
  r.menu = opened ? (s.play ? '✓' : (await sig()) !== before ? '✓ (voltar leva a outra tela do jogo)' : '✗ abre; voltar não fez nada') : '~ voltar não abriu menu (fechou tela do jogo?)';
  if (opened && !s.play && /^✗/.test(r.menu)) { for (const re of ['^continuar', '^voltar', '^jogar']) if (await focusPress(page, dev, re, 8)) break; await page.waitForTimeout(1200); if ((await st(page)).play) r.menu = '~ abre; voltar não fecha, Continuar fecha'; }

  await exit(page, dev, r);
  if (errs.length) { r.notes.push('E ' + errs.slice(0, 2).join(' | ').slice(0, 200)); errs.length = 0; }
  return r;
}

/** sair só pelo aparelho: voltar → (pausa do jogo → Sair) → "Sair do jogo?" → Sair */
async function exit(page, dev, r) {
  for (let i = 0; i < 8; i++) {
    const s = await st(page);
    if (!s.host) { r.exit = '✓'; return; }
    if (!s.play && (await focusInfo(page, '\\bsair\\b')).found) { if (!(await focusPress(page, dev, '\\bsair\\b', 10))) { const f = await focusInfo(page, '\\bsair\\b'); r.notes.push(`foco não chegou no Sair (foco em "${f.cur}" ${JSON.stringify(f.c)} alvo ${JSON.stringify(f.t)})`); await q.shot(page, `input-${r.id}-${r.mode}-sair`); break; } await page.waitForTimeout(1800); continue; }
    if (s.play) await dev.pause(); else await dev.back();
    await page.waitForTimeout(1200);
  }
  const s = await st(page);
  r.exit = s.host ? '✗' : '✓';
  if (s.host) { await page.evaluate(() => window.__bloop.closeHost()); await page.waitForTimeout(600); }
}

const LOJA = '^\\d*\\s*loja\\s*\\d*$';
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
    if (process.env.QA_TRACE) console.log('   hub', mode, d, '← estava em', JSON.stringify(f));
    await dev.dir(d); await page.waitForTimeout(260);
  }
  await page.waitForTimeout(600);
  out.focus = seen.size >= 3 ? `✓ ${seen.size} alvos` : `✗ ${[...seen].join(',') || 'sem foco'}`;
  out.ring = await page.evaluate(() => { const r = document.querySelector('.nav-ring.on'); const c = window.__nav.current(); if (!r || !c) return '✗ sem anel'; const a = r.getBoundingClientRect(), b = c.getBoundingClientRect(); const dx = Math.abs(a.left + a.width / 2 - b.left - b.width / 2), dy = Math.abs(a.top + a.height / 2 - b.top - b.height / 2); return dx < 1.5 && dy < 1.5 ? '✓ centrado' : `✗ fora ${dx.toFixed(1)},${dy.toFixed(1)}`; });
  out.shot = await q.shot(page, `input-hub-${mode}`);
  // abre os Ajustes e fecha com "voltar"
  const opened = await focusPress(page, dev, '^(ajustes|configurações|settings)$|ajustes', 16, true); // no carrossel ← → trocam de jogo: sobe primeiro
  await page.waitForTimeout(900);
  const modal = await page.evaluate(() => !!document.querySelector('.modal-screen.on, [role=dialog]:not(.gh-confirm)'));
  if (modal) { out.shot2 = await q.shot(page, `input-hub-${mode}-ajustes`); await dev.back(); await page.waitForTimeout(800); }
  const closed = !(await page.evaluate(() => !!document.querySelector('.modal-screen.on')));
  out.settings = opened && modal ? (closed ? '✓ abre e fecha' : '✗ voltar não fechou') : '~ foco não chegou em Ajustes: ' + trail.join(' > ');
  const home = async () => { for (let i = 0; i < 5 && !(await focusInfo(page, LOJA)).found; i++) { await page.evaluate(() => window.__bloop.ui.back()); await page.waitForTimeout(700); } };
  await home();
  // painéis do hub (loja, passe, coleção…): abre pelo foco, anda lá dentro e fecha com "voltar"
  out.panels = [];
  for (const re of [LOJA, '^\\d*\\s*passe\\s*\\d*$', 'social$', 'bichinho$']) {
    if (!(await focusInfo(page, re)).found) { out.panels.push(`${(re.match(/[a-z]{4,}/) || [re])[0]}: — (botão não achado)`); continue; }
    const ok = await focusPress(page, dev, re, 18);
    await page.waitForTimeout(1100);
    const inside = await page.evaluate(() => window.__nav.cands().length);
    await dev.dir('down'); await page.waitForTimeout(250); await dev.dir('right'); await page.waitForTimeout(250);
    const cur = await page.evaluate(() => { const c = window.__nav.visible() ? window.__nav.current() : null; return c ? (c.textContent || c.getAttribute('aria-label') || c.className).trim().replace(/\s+/g, ' ').slice(0, 16) : ''; });
    if (re === LOJA) out.shot3 = await q.shot(page, `input-hub-${mode}-loja`);
    let closed = false;
    for (let i = 0; i < 4 && !closed; i++) { await dev.back(); await page.waitForTimeout(800); closed = await page.evaluate(() => !!document.querySelector('#menu.on') && !document.querySelector('.modal-screen.on') && !document.querySelector('#game-host.on')) && (await focusInfo(page, LOJA)).found; }
    await home();
    out.panels.push(`${(re.match(/[a-z]{4,}/) || [re])[0]}: ${ok ? '✓ abre' : '✗ foco não chegou'} · ${inside} alvos · foco "${cur}" · ${closed ? '✓ voltar fecha' : '✗ não fechou'}`);
    if (!closed) { await page.evaluate(() => { for (let i = 0; i < 4; i++) window.__bloop.ui.back(); }); await page.waitForTimeout(800); }
  }
  return out;
}

/* ---------------- InputSource (Studio / Bloop Engine) ---------------- */
async function sourceCheck(page) {
  const out = { id: 'InputSource', notes: [] };
  await page.evaluate(() => { const c = document.createElement('canvas'); c.id = 'qa-src'; c.style.cssText = 'position:fixed;left:0;top:0;width:10px;height:10px;opacity:0'; document.body.appendChild(c); window.__src = window.__mkInput({ root: document.body, canvas: c }); window.__src.read(); });
  const read = () => page.evaluate(() => { const f = window.__src.read(); return { mode: window.__src.mode, move: f.move, look: f.look, pressed: [...f.pressed], held: [...f.held] }; });
  // teclado
  await page.keyboard.press('ShiftRight'); await page.keyboard.down('KeyW'); await page.keyboard.down('KeyD'); await page.keyboard.down('KeyF'); await page.waitForTimeout(120);
  let f = await read(); const f2 = await read();
  out.kbm = f.mode === 'kbm' && f.move.y < -0.6 && f.move.x > 0.6 && f.pressed.includes('interact') && f2.held.includes('interact') && !f2.pressed.includes('interact') ? '✓' : '✗ ' + JSON.stringify(f);
  await page.keyboard.up('KeyW'); await page.keyboard.up('KeyD'); await page.keyboard.up('KeyF');
  // controle
  await page.evaluate((id) => { const p = window.__pad; p.id = id; p.connected = true; p.axes = [0.9, 0, 0, -0.8]; p.buttons[7].pressed = true; p.buttons[7].value = 1; p.buttons[0].pressed = true; p.buttons[0].value = 1; }, PAD_IDS.pad);
  await page.waitForTimeout(1300); await read(); await page.waitForTimeout(200);
  f = await read();
  out.pad = f.mode === 'pad' && f.move.x > 0.6 && f.look.dy < 0 && f.held.includes('action') && f.held.includes('jump') ? '✓' : '✗ ' + JSON.stringify(f);
  await page.evaluate(() => { const p = window.__pad; p.axes = [0, 0, 0, 0]; p.buttons[7].pressed = false; p.buttons[7].value = 0; p.buttons[0].pressed = false; p.buttons[0].value = 0; });
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.__src.setEnabled(false); });
  f = await read();
  out.off = !f.held.length && f.move.x === 0 ? '✓' : '✗';
  await page.evaluate(() => { window.__pad.connected = false; window.__src.dispose(); document.getElementById('qa-src').remove(); });
  await page.keyboard.press('ShiftRight');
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
  if (!only || only.includes('hub')) for (const mode of modes) { const h = await hubCheck(page, mode); res.push(h); console.log(`hub ${mode}: foco ${h.focus} · anel ${h.ring} · ajustes ${h.settings}\n    ` + h.panels.join('\n    ')); if (mode !== 'kbm') await page.evaluate(() => { window.__pad.connected = false; }); }
  if (!only || only.includes('source')) { const o = await sourceCheck(page); res.push(o); console.log(`InputSource: teclado+mouse ${o.kbm} · controle ${o.pad} · desligado ${o.off}`); }
  for (const id of ids) for (const mode of modes) {
    let r;
    if (page.isClosed()) break;
    try { r = await runOne(page, id, mode, errs); } catch (e) { r = { id, mode, enter: '✗ erro', notes: [String(e.message || e).slice(0, 160)] }; await page.evaluate(() => window.__bloop.closeHost()).catch(() => {}); }
    if (mode !== 'kbm') await page.evaluate(() => { window.__pad.connected = false; window.__pad.axes = [0, 0, 0, 0]; }).catch(() => {});
    await page.keyboard.up('KeyW').catch(() => {});
    res.push(r);
    console.log(`${id.padEnd(10)} ${mode.padEnd(3)} entrar ${r.enter} | andar ${r.walk} | olhar ${r.look}${r.xhair ? ' mira ' + r.xhair : ''} | pular ${r.jump} | usar ${r.interact} | menu ${r.menu} | sair ${r.exit}${r.hud ? ` | joy ${r.hud.joy ? 'VISÍVEL' : 'oculto'} dicas ${r.hud.hints ? 's' : 'n'} selos ${r.hud.badges}` : ''}${r.rumble != null ? ` | vibrou ${r.rumble}×` : ''}${r.notes.length ? '\n    · ' + r.notes.join(' · ') : ''}`);
    q.writeJSON('input-report.json', res);
  }
  q.writeJSON('input-report.json', res);
  await ctx.close(); await q.closeBrowser();
  const bad = res.filter((r) => r.id !== 'hub' && (/^✗/.test(r.enter) || /^✗/.test(r.exit || '')));
  process.exitCode = bad.length ? 1 : 0;
})().catch(async (e) => { console.error(e); await q.closeBrowser(); process.exit(2); });
