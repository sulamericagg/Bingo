// MUNDO: um jogador de mentira faz o ciclo inteiro pelo menu de verdade: acordar, madeira, bancada, pedra, comida, casa,
// cama, noite, fornalha, cobre, ferro, bigorna, espada, armadura, chefe; sai, volta e confere que nada se perdeu.
//   QA_URL=http://127.0.0.1:5405/ node scripts/qa/mundo-ciclo.mjs [pasta] [nível=0]
// Atalho assumido: anda por teletransporte até a árvore/veio/covil; bater, cavar, pôr, fabricar, comer, dormir e lutar são de verdade.
import { chromium, SHOTS, URL as BASE } from './lib.mjs';
const out = process.argv[2] ?? SHOTS, tier = process.argv[3] ?? '0';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;
const T0 = Date.now();
const ok = (n, v, d = '') => { if (!v) bad++; console.log(`${v ? '✓' : '✗'} [${((Date.now() - T0) / 1000) | 0}s] ${n}${d !== '' ? '  (' + d + ')' : ''}`); return v; };
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true });
if (!process.env.SO_CICLO) {
  // aparência dos itens: bloco = miniatura 3D; ferramenta, comida e matéria = miniatura de pixel. Mão, barra, mochila e chão, de perto
  const q = await ctx.newPage();
  q.on('pageerror', (e) => ok('itens: sem erro de página', false, e.message.slice(0, 300)));
  await q.goto(`${BASE}scripts/dev/mundo.html?debug&mode=sobrevivencia&tier=2&x=0&z=14&seed=20261110`);
  await q.waitForFunction(() => window.game?.time > 0.5, null, { timeout: 120000 });
  await q.evaluate(() => { const g = window.game, s = g.sb.inv.s; g.sb.dayT = 0.42; s.fill(null); ['axe_pedra', 'sword_ferro', 'pick_cobre', 'fruta', 'terra', 'pedra', 'bancada', 'tora', 'tocha', 'cenoura', 'carvao', 'barra_ouro', 'tabua', 'vara', 'pao', 'shovel_cristal', 'cama', 'la', 'areia'].forEach((id, i) => (s[i] = { id, n: ITEMN(id) })); function ITEMN(id) { return /_|vara/.test(id) && !/barra/.test(id) ? 1 : 12; } g.sb.hot.refresh(); });
  await q.waitForTimeout(6000);
  for (const [n, i] of [['machado', 0], ['espada', 1], ['fruta', 3], ['terra', 4], ['bancada', 6]]) { await q.evaluate((i) => { window.game.sb.select(i); window.game.tPitch = window.game.pitch = -0.1; }, i); await q.waitForTimeout(1800); await q.screenshot({ path: `${out}/item-mao-${n}.png` }); }
  await q.evaluate(async () => { const g = window.game; g.tPitch = g.pitch = -0.55; ['axe_ferro', 'fruta', 'pick_ouro', 'terra', 'pedra', 'tora', 'carvao', 'bancada'].forEach((id, i) => { const a = g.yaw + (i - 3.5) * 0.2; g.sb.fx.drop(id, g.px - Math.sin(a) * 2.9, g.py + 1, g.pz - Math.cos(a) * 2.9, () => {}); }); });
  await q.waitForTimeout(3500);
  await q.screenshot({ path: `${out}/item-chao.png` });
  await q.evaluate(() => window.game.sb.openInv()); await q.waitForTimeout(5000); await q.screenshot({ path: `${out}/item-mochila.png` });
  await q.close();
  console.log('itens fotografados');
}
const page = await ctx.newPage();
page.on('pageerror', (e) => ok('sem erro de página', false, e.message.slice(0, 300)));
page.on('console', (m) => (m.type() === 'error' || m.text().startsWith('[mundo]')) && !/Failed to load|net::/.test(m.text()) && console.log('console:', m.text().slice(0, 300)));
const shot = async (n) => { await page.evaluate(async () => { const g = window.G; if (!g) return; g.paused = false; await new Promise((r) => setTimeout(r, 1800)); }); await page.screenshot({ path: `${out}/ciclo-${n}.png` }); await page.evaluate(() => { if (window.G) window.G.paused = true; }); };
await page.goto(`${BASE}scripts/dev/mundo.html?debug&hub=1&tier=${tier}`);
await page.waitForSelector('.sm-play', { timeout: 120000 });
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/ciclo-menu.png` });
await page.tap('.sm-play');
await page.waitForTimeout(700);
await page.screenshot({ path: `${out}/ciclo-novo.png` });
await page.evaluate(() => { const p = [...document.querySelectorAll('.sm-play')].filter((e) => e.offsetParent); p[p.length - 1].click(); });

const boot = async () => {
  await page.waitForFunction(() => window.handle?.world?.time > 0.5, null, { timeout: 120000 });
  await page.evaluate(() => {
    const g = (window.G = window.handle.world);
    const bot = (window.bot = {});
    const poll = g.hud.poll.bind(g.hud);
    g.hud.poll = (...a) => { const r = poll(...a); Object.assign(g.hud.ctl, bot); return r; };
    window.clear = () => { for (const k in bot) delete bot[k]; Object.assign(g.hud.ctl, { mx: 0, my: 0, brk: false, jump: false }); };
    // roda s segundos de jogo sem desenhar; para quando f() for verdade
    window.run = async (s, f) => {
      g.paused = true;
      for (let i = 0; i < s * 20; i++) { if (f?.()) return true; g.step(0.05); if (i % 8 === 7) await new Promise((r) => setTimeout(r, 0)); }
      return !!f?.();
    };
    window.look = (x, y, z) => { const c = g.camera.position, d = Math.hypot(x - c.x, z - c.z); g.tYaw = g.yaw = Math.atan2(-(x - c.x), -(z - c.z)); g.tPitch = g.pitch = Math.atan2(y - c.y, Math.max(0.05, d)); };
    window.hold = (id) => { const s = g.sb.inv.s; let i = s.findIndex((q) => q?.id === id); if (i < 0) return false; if (i > 8) { const t = s[8]; s[8] = s[i]; s[i] = t; i = 8; } g.sb.select(i); return true; };
    window.cnt = (id) => g.sb.inv.count(id);
    window.stepId = () => g.sb.jornada.step;
    window.tap1 = async () => { g.hud.ctl.taps++; await run(0.4); };
    // toque de verdade num elemento da tela de fabricar
    window.press = (e) => { const r = e.getBoundingClientRect(), o = { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, pointerId: 7, pointerType: 'touch', isPrimary: true }; e.dispatchEvent(new PointerEvent('pointerdown', o)); e.dispatchEvent(new PointerEvent('pointerup', o)); };
    window.craft = async (id, times = 1) => {
      const { RECIPES } = await import('/src/games/floresta/world/items.ts');
      const had = cnt(id);
      for (let k = 0; k < times; k++) {
        if (!g.sb.scr) { g.sb.openInv(); await run(0.1); }
        let done = false;
        for (let i = 0; i < RECIPES.length && !done; i++) {
          if (RECIPES[i].out !== id || RECIPES[i].st === 'fornalha') continue;
          const el = g.sb.scr.el.querySelector(`[data-a="rec:${i}"]`);
          if (!el) continue;
          el.scrollIntoView({ block: 'center' });
          press(el);
          const res = g.sb.scr.el.querySelector('[data-s="res:0"]:not(.no)');
          if (!res) continue;
          press(res);
          const free = [...g.sb.scr.el.querySelectorAll('[data-s^="inv:"]')].find((e) => !e.querySelector('img'));
          if (free) press(free);
          done = true;
        }
        if (!done) break;
      }
      g.sb.scr?.close();
      await run(0.2);
      return cnt(id) - had;
    };
    window.place = async (id, dx, dz, up = 0) => {
      if (!hold(id)) return 'não tem ' + id;
      const x = g.px + dx, z = g.pz + dz;
      look(x, g.world.floorAt(x, g.py + 1.2, z) + up, z);
      await run(0.3);
      const n = g.sb.builds.pieces.length, b0 = g.sb.jor.built;
      await tap1();
      return g.sb.builds.pieces.length > n || g.sb.jor.built > b0;
    };
    const cub = g.world.cub;
    // cava o bloco (x,y,z) segurando o dedo
    window.dig = async (x, y, z, s = 12) => {
      const id = g.sb.blocks.getBlock(x, y, z);
      if (!id) return true;
      await run(0.1); look(x + 0.5, y + 0.5, z + 0.5);
      bot.brk = true;
      const r = await run(s, () => { look(x + 0.5, y + 0.5, z + 0.5); return g.sb.blocks.getBlock(x, y, z) !== id; });
      clear(); return r;
    };
    // veio mais perto cujo bloco solta `item`
    window.vein = async (item) => {
      const { blockDef } = await import('/src/games/floresta/world/content/blocks/registry.ts');
      let best = null, bd = 1e9;
      const X = Math.floor(g.px), Z = Math.floor(g.pz);
      for (let r = 0; r < 30 && (!best || r < Math.sqrt(bd)); r++) for (let x = X - r; x <= X + r; x++) for (let z = Z - r; z <= Z + r; z++) {
        if (Math.max(Math.abs(x - X), Math.abs(z - Z)) !== r) continue;
        for (let y = 20; y > -55; y--) { const n = g.sb.blocks.getBlock(x, y, z); if (!n) continue; const d = blockDef(n); if (d.drops?.[0]?.id !== item || !/^min/.test(d.id)) continue; const q = (x - X) ** 2 + (z - Z) ** 2 + Math.abs(y - 5) * 0.2; if (q < bd) { bd = q; best = { x, y, z }; } }
      }
      return best;
    };
    // entra do lado do veio (abre um vão de 1x2) e cava ele e os vizinhos iguais
    window.mine = async (item, need) => {
      const n0 = cnt(item);
      let deep = 0;
      for (let t = 0; t < need * 2 && cnt(item) - n0 < need; t++) {
        const v = await vein(item);
        if (!v) return { got: cnt(item) - n0, deep, why: 'sem veio' };
        deep = Math.min(deep || v.y, v.y);
        for (const y of [v.y, v.y + 1]) g.sb.setBlock(v.x, y, v.z + 1, 0, 0);
        if (!g.sb.blocks.getBlock(v.x, v.y - 1, v.z + 1)) g.sb.setBlock(v.x, v.y - 1, v.z + 1, g.sb.blocks.getBlock(v.x, v.y - 2, v.z + 1) || 3, 0);
        g.teleport(v.x + 0.5, v.z + 1.5); g.py = v.y; g.vy = 0; g.fp.place?.(v.x + 0.5, v.z + 1.5, v.y);
        await run(0.3);
        const at = [g.px, g.py, g.pz].map((q) => +q.toFixed(1));
        const okd = await dig(v.x, v.y, v.z, 14);
        await run(1.4, () => false);
        if (!okd) return { got: cnt(item) - n0, deep, why: 'não quebrou', v, at };
      }
      return { got: cnt(item) - n0, deep };
    };
    window.home = async () => { const h = window.HOME; g.teleport(h[0], h[2]); g.py = h[1]; await run(0.4); };
  });
};
await boot();
ok('mundo novo abriu pelo menu, com a queda da naveta', await page.evaluate(() => !!G.cine));
await page.waitForTimeout(5000);
await page.screenshot({ path: `${out}/ciclo-queda.png` });
await page.evaluate(async () => { [...document.querySelectorAll('button')].find((b) => /pular/i.test(b.textContent))?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await run(1.5); });
await shot('1-acordar');
const step = async (name, fn, want) => {
  const r = await Promise.race([page.evaluate(fn).catch((e) => ({ erro: e.message.slice(0, 300) })), new Promise((r) => setTimeout(() => r({ erro: 'demorou 100 s' }), 100000))]);
  const s = await page.evaluate(async () => { await run(2.4); return stepId(); }).catch(() => '?');
  return ok(name, want ? want === s : r === true || r?.ok, JSON.stringify(r) + ' → ' + s);
};
await step('madeira: derruba árvore e guarda toras', async () => {
  let trees = 0;
  for (let k = 0; k < 6 && cnt('tora') < 14; k++) {
    let best = null, bd = 1e9;
    for (const c of G.world.chunks.values()) for (let i = 0; i < c.nt; i++) { if (c.tstate[i] !== 0) continue; const x = c.trees[i * 8], y = c.trees[i * 8 + 1], z = c.trees[i * 8 + 2], d = Math.hypot(x - G.px, z - G.pz); if (d < bd) { bd = d; best = { x, y, z, c, i }; } }
    if (!best) return 'sem árvore';
    G.teleport(best.x, best.z + 1.9); await run(0.4);
    hold('axe_madeira'); bot.brk = true;
    const f = await run(25, () => { look(best.x, best.y + 1.1, best.z); return best.c.tstate[best.i] !== 0; });
    clear();
    if (!f) return { why: 'árvore não caiu', d: bd, aim: !!G.aimTree };
    trees++;
    await run(6);
    for (let q = 0; q < 12 && G.logs.length; q++) {
      const l = G.logs.slice().sort((a, b) => Math.hypot(a.x - G.px, a.z - G.pz) - Math.hypot(b.x - G.px, b.z - G.pz))[0];
      if (Math.hypot(l.x - G.px, l.z - G.pz) > 25) break;
      G.teleport(l.x, l.z + 1.6); await run(0.2); look(l.x, l.y, l.z); await run(0.2);
      const b = document.querySelector('.ms-stash:not(.hide)'); if (!b) { G.removeLog?.length; await run(0.3); continue; }
      const n = cnt('tora'); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); b.click(); await run(0.2); if (cnt('tora') === n) break;
    }
  }
  return { ok: cnt('tora') >= 4, trees, toras: cnt('tora') };
}, 'bancada');
await step('bancada: tábuas na mochila, bancada no chão', async () => { const t = await craft('tabua', 5); const b = await craft('bancada'); G.teleport(4, 34); await run(0.4); window.HOME = [G.px, G.py, G.pz]; const p = await place('bancada', 0, -2.4); return { t, b, p }; }, 'pedra');
await shot('2-bancada');
await step('pedra: cava com a picareta', async () => {
  hold('pick_madeira');
  const x = Math.floor(HOME[0]) + 9, z = Math.floor(HOME[2]) + 6; G.teleport(x + 0.5, z + 0.5); await run(0.4);
  let y = Math.round(G.py), k = 0;
  while (cnt('pedra') < 26 && k++ < 34) {
    // escada para baixo: 2 blocos na frente e 1 embaixo
    hold(cnt('pedra') >= 0 && G.sb.inv.s.some((q) => q?.id === 'pick_madeira') ? 'pick_madeira' : 'pick_pedra');
    const bx = Math.floor(G.px), bz = Math.floor(G.pz), by = Math.floor(G.py + 0.2) - 1;
    if (!(await dig(bx, by, bz, 8))) return { why: 'não cavou', y: by, id: G.sb.blocks.getBlock(bx, by, bz) };
    await run(0.8);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (cnt('pedra') < 26 && k > 4) await dig(bx + dx, by, bz + dz, 6);
    await run(0.5);
  }
  return { pedra: cnt('pedra'), desceu: y - Math.round(G.py), pick: G.sb.inv.s.find((q) => q?.id === 'pick_madeira')?.d };
}, 'pick2');
await step('picareta de pedra', async () => { await home(); await craft('graveto', 3); return { p: await craft('pick_pedra', 2), espada: await craft('sword_pedra') }; }, 'comer');
await step('comer', async () => { G.sb.food = Math.min(G.sb.food, 15); const f = G.sb.food; hold('fruta'); look(G.px, G.py + 2, G.pz - 5); await tap1(); return { de: f, para: G.sb.food }; }, 'casa');
await step('casa: parede, porta e telhado', async () => {
  await craft('tabua', 8);
  const w = await craft('parede_madeira', 6), r = await craft('telhado_madeira', 1);
  const res = [];
  G.teleport(HOME[0] - 8, HOME[2]); await run(0.4); window.HOUSE = [G.px, G.py, G.pz];
  for (const [dx, dz] of [[0, -3], [2, -3], [-2, -3], [3, 0], [-3, 0], [3, 2], [-3, 2], [0, 3.4], [2, 3.4], [-2, 3.4], [3, -2], [-3, -2]]) res.push(await place('parede_madeira', dx, dz, 0.1));
  // o que faltar vai em bloco de tábua ou pedra
  for (let k = 0; k < 14 && G.sb.jor.built < 13; k++) res.push(await place(cnt('pedra') > 16 ? 'pedra' : 'terra', Math.sin(k) * 2.6, Math.cos(k) * 2.6, 0));
  return { w, r, res: res.map((q) => (q === true ? 1 : q === false ? 0 : q)).join(''), built: G.sb.jor.built };
}, 'cama');
await step('cama', async () => { const c = (await home(), await craft('cama')); G.teleport(HOUSE[0], HOUSE[2]); await run(0.3); let p = false; for (const [dx, dz] of [[0, -1.9], [0, 1.9], [1.9, 0], [-1.9, 0], [0, 4], [0, -5]]) if ((p = await place('cama', dx, dz)) === true) break; return { c, p }; }, 'dormir');
await page.evaluate(async () => { G.sb.dayT = 0.80; await run(0.5); });
await step('noite: bicho bravo aparece', async () => { const h0 = G.sb.hp; const got = await run(60, () => G.sb.mm.mobs.some((m) => m.alive && m.def.kind !== 'animal' && Math.hypot(m.x - G.px, m.z - G.pz) < 26)); const m = G.sb.mm.mobs.find((m) => m.alive && m.def.kind !== 'animal' && Math.hypot(m.x - G.px, m.z - G.pz) < 26); if (m) look(m.x, m.y + 0.5, m.z); return { ok: got, quem: m?.def.id, hp: [h0, G.sb.hp] }; });
await shot('3-noite');
await step('dormir', async () => { const c = G.sb.builds.pieces.find((p) => p.id === 'cama'); if (!c) return 'sem cama'; for (const [dx, dz] of [[0, 1.8], [1.8, 0], [-1.8, 0], [0, -1.8]]) { G.teleport(c.x + dx, c.z + dz); G.py = c.y + 0.1; await run(0.3); look(c.x, c.y + 0.3, c.z); await run(0.3); if (G.sb.aimPiece?.id === 'cama') { await tap1(); break; } } return { hora: G.sb.dayT, dorm: G.sb.jor.slept }; }, 'fornalha');
await step('fornalha', async () => { await home(); const f = await craft('fornalha'); let p = await place('fornalha', 2.4, 0); if (p !== true) p = await place('fornalha', -2.6, 0.6); return { f, p, pedra: cnt('pedra'), carvao: cnt('carvao') }; }, 'cobre');
await page.evaluate(() => {
  window.smelt = async (inp, bar, need) => {
    await home();
    const f = G.sb.builds.pieces.find((p) => p.id === 'fornalha'); if (!f) return 'sem fornalha';
    look(f.x, f.y + 0.5, f.z); await run(0.3);
    if (G.sb.aimPiece?.id !== 'fornalha') return 'fornalha fora da mira';
    await tap1(); if (!G.sb.scr) return 'não abriu';
    const { RECIPES } = await import('/src/games/floresta/world/items.ts');
    const q = (s) => G.sb.scr.el.querySelector(s);
    const e = q(`[data-a="rec:${RECIPES.findIndex((r) => r.out === bar && r.st === 'fornalha')}"]`); if (!e) return 'sem receita'; press(e);
    const s = G.sb.inv.s; const fi = s.findIndex((k) => k?.id === 'carvao') >= 0 ? s.findIndex((k) => k?.id === 'carvao') : s.findIndex((k) => k?.id === 'tora' || k?.id === 'tabua');
    if (fi < 0) return 'sem combustível';
    press(q(`[data-s="${fi < 9 ? 'hot' : 'inv'}:${fi}"]`)); press(q('[data-s="ffuel:0"]'));
    await run(need * 11, () => (f.furnace.out?.n ?? 0) >= need);
    await run(0.4);
    if (f.furnace.out) { press(q('[data-s="fout:0"]')); const free = [...G.sb.scr.el.querySelectorAll('[data-s^="inv:"]')].find((x) => !x.querySelector('img')); if (free) press(free); }
    G.sb.scr?.close(); await run(0.2);
    return cnt(bar);
  };
});
await step('cobre: mina, assa e faz a picareta', async () => { hold('pick_pedra'); G.teleport(HOME[0] + 9, HOME[2] + 6); await run(0.3); const c = await mine('carvao', 6); hold('pick_pedra'); const m = await mine('min_cobre', 3); await run(0.2); const s = await smelt('min_cobre', 'barra_cobre', 3); await craft('graveto'); return { c, m, s, p: await craft('pick_cobre') }; }, 'ferro');
await step('ferro: mais fundo', async () => { hold('pick_cobre'); G.teleport(HOME[0] + 9, HOME[2] + 6); await run(0.3); const m = await mine('min_ferro', 6); window.MINA = [G.px, G.py, G.pz]; const s = await smelt('min_ferro', 'barra_ferro', 6); return { m, s }; }, 'bigorna');
await shot('4-fornalha');
await step('bigorna', async () => { await home(); const b = await craft('bigorna'); let p = await place('bigorna', 0, 2.4); if (p !== true) p = await place('bigorna', 2, 2.4); return { b, p }; }, 'arma');
await step('espada de ferro', async () => { const a = G.sb.builds.pieces.find((p) => p.id === 'bigorna'); if (a) { G.teleport(a.x, a.z - 1.6); await run(0.3); } await craft('graveto'); return { s: await craft('sword_ferro') }; }, 'armadura');
await step('armadura vestida', async () => {
  const n = {}; for (const k of ['vest_ferro', 'helmet_ferro']) n[k] = await craft(k);
  for (const k of ['vest', 'helmet']) { const i = G.sb.inv.s.findIndex((q) => q?.id === k + '_ferro'); if (i < 0) continue; const h = G.sb.builds.pieces; G.teleport(HOME[0] + 30, HOME[2] + 30); await run(0.2); G.sb.openInv(); await run(0.1); const q = (s) => G.sb.scr.el.querySelector(s); const from = q(`[data-s="${i < 9 ? 'hot' : 'inv'}:${i}"]`), to = q(`[data-s="arm:${k === 'helmet' ? 0 : 1}"]`); if (from && to) { press(from); press(G.sb.scr.el.querySelector(`[data-s="arm:${k === 'helmet' ? 0 : 1}"]`)); } G.sb.scr.close(); void h; }
  return { n, vest: G.sb.inv.armor.s.map((s) => s?.id ?? '-').join(' ') };
}, 'chefe');
// sair e voltar ANTES do chefe: nada pode sumir
const snap = () => { const s = G.sb; return JSON.stringify({ inv: s.inv.s.map((q) => (q ? `${q.id}:${q.n}:${q.d ?? 0}` : '')), arm: s.inv.armor.s.map((q) => q?.id ?? ''), b: s.builds.pieces.map((p) => `${p.id}@${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}`).sort(), step: s.jornada.step, xp: Math.round(s.xp), n: s.nights, food: Math.round(s.food), spawn: s.spawn, day: s.dayT.toFixed(2), pos: [G.px, G.py, G.pz].map((v) => +v.toFixed(0)), hole: s.blocks.getBlock(Math.floor(MINA[0]), Math.floor(MINA[1] + 0.2), Math.floor(MINA[2])) }); };
const before = await page.evaluate(async (f) => { G.teleport(MINA[0], MINA[2]); G.py = MINA[1]; await run(0.3); await G.sb.flushDrops?.(); await run(0.1); return (0, eval)('(' + f + ')')(); }, snap.toString());
const mina = await page.evaluate(() => [MINA, HOME, HOUSE]);
await page.evaluate(() => { handle.destroy(); delete window.G; });
const again = async () => { await page.goto(`${BASE}scripts/dev/mundo.html?debug&hub=1&tier=${tier}`); await page.waitForSelector('.sm-play', { timeout: 120000 }); await page.waitForTimeout(600); await page.tap('.sm-play'); await boot(); await page.evaluate(([m, h, u]) => { window.MINA = m; window.HOME = h; window.HOUSE = u; G.paused = true; }, mina); };
await again();
const after = await page.evaluate((f) => (0, eval)('(' + f + ')')(), snap.toString());
{ const A = JSON.parse(before), B = JSON.parse(after); const dif = Object.keys(A).filter((k) => JSON.stringify(A[k]) !== JSON.stringify(B[k])); ok('sair e voltar: tudo igual (mochila, casa, buraco, lugar, hora)', dif.length === 0, dif.map((k) => `${k}: ${JSON.stringify(A[k]).slice(0, 160)} ≠ ${JSON.stringify(B[k]).slice(0, 160)}`).join(' | ')); }
await step('chefe: a seta leva ao covil e a luta termina em vitória', async () => {
  await run(1); const L = G.sb.jornada.target; if (!L) return 'sem covil';
  const far = Math.round(Math.hypot(L.x - G.px, L.z - G.pz));
  G.teleport(L.x + 14, L.z); G.py = L.boss === 'colosso_geodo' ? L.y + 0.5 : G.world.floorAt(G.px, 200, G.pz); hold('sword_ferro');
  const up = await run(20, () => G.sb.mm.bosses.length > 0);
  if (!up) return { why: 'não acordou', boss: L.boss, far };
  const B = G.sb.mm.bosses[0], t0 = G.time; let hits = 0, ko = 0, last = 0, hp0 = G.sb.hp;
  const mobOf = () => B.mob ?? B.body ?? Object.values(B).find((v) => v?.def && v.hp !== undefined);
  const m0 = mobOf(); const H0 = m0?.hp;
  window.BOSS = { L, B };
  const won = await run(420, () => {
    const m = mobOf(); if (!m) return true;
    if (G.sb.hp < hp0 - 0.1) hits++; if (G.sb.hp <= 0 && !last) ko++, (last = 1); if (G.sb.hp > 0) last = 0; hp0 = G.sb.hp;
    // jogador comum: chega perto, bate; com pouca vida come
    const d = Math.hypot(m.x - G.px, m.z - G.pz);
    if (d > 60) { G.teleport(L.x + 12, L.z); G.py = L.boss === 'colosso_geodo' ? L.y + 0.5 : G.py; }
    if (G.sb.hp < 9 && G.sb.food < 20 && hold('torta')) { bot.brk = false; G.hud.ctl.taps++; return false; }
    if (d > m.def.radius + 8 && cnt('pedrinha') && hold('estilingue')) { look(m.x, m.y + 1.4, m.z); bot.my = 0; if (((G.time * 20) | 0) % 12 === 0) G.hud.ctl.taps++; return G.sb.jor.boss; }
    hold('sword_ferro'); look(m.x, m.y + 1.2, m.z);
    bot.my = d > m.def.radius + 1.5 ? -1 : 0; bot.brk = d < m.def.radius + 4;
    return G.sb.jor.boss;
  });
  clear();
  return { boss: L.boss, far, won, s: Math.round(G.time - t0), hp: [H0, mobOf()?.hp], apanhou: hits, desmaios: ko };
}, 'fim');
await shot('5-chefe');
await page.evaluate(() => { document.querySelector('.ms-end button')?.click(); });
console.log(bad ? `✗ ${bad} falha(s)` : '✓ ciclo completo');
await b.close();
process.exit(bad ? 1 : 0);
