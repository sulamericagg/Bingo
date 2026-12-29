// MUNDO: ninguém morre de fome. Coelho alcançável por jogador novo, comida perto do início em 20 sementes,
// arbusto e árvore com fruta colhíveis com toque de verdade, pesca.
//   QA_URL=http://127.0.0.1:5405/ node scripts/qa/mundo-comida.mjs [pasta dos prints] [partes: semente,coelho,colher,pesca]
import { chromium, SHOTS, URL as BASE } from './lib.mjs';
const out = process.argv[2] ?? SHOTS;
const parts = (process.argv[3] ?? 'semente,coelho,colher,pesca').split(',');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;
const ok = (n, v, d = '') => { if (!v) bad++; console.log(`${v ? '✓' : '✗'} ${n}${d !== '' ? '  (' + d + ')' : ''}`); };
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
const open = async (seed, extra = '') => {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => ok('sem erro de página', false, e.message));
  await page.goto(`${BASE}scripts/dev/mundo.html?debug&mode=sobrevivencia&tier=0&seed=${seed}${extra}`);
  await page.waitForFunction(() => window.game?.world?.cub && window.game.time > 1, null, { timeout: 90000 });
  return page;
};

if (parts.includes('semente')) {
  // lugares dos arbustos e bichos mansos, com o gerador de verdade, sem desenhar
  const page = await open(1);
  const r = await page.evaluate(async () => {
    const W = '/src/games/floresta/world/';
    const [{ WorldGen }, { CubTerrain }, F, { MobManager }, { WBIOMES }] = await Promise.all([import(W + 'gen.ts'), import(W + 'cubic.ts'), import(W + 'forage.ts'), import(W + 'content/mobs/index.ts'), import(W + 'biomes.ts')]);
    const THREE = window.game.scene;
    const [sx, sz] = F.START;
    const res = [];
    for (let k = 0; k < 20; k++) {
      const seed = 1000 + k * 7919;
      const gen = new WorldGen(seed, { type: 'normal', h: 1, off: [], cubic: true });
      const cub = new CubTerrain(gen, 0);
      const g = F.forageGround(gen, cub);
      const all = [...F.starterSpots(g)];
      for (let cz = -3; cz <= 3; cz++) for (let cx = -3; cx <= 3; cx++) all.push(...F.bushSpots(g, cx, cz));
      const bush = all.filter((s) => Math.hypot(s.x - sx, s.z - sz) < 60).length;
      const y = cub.genTop(sx, sz);
      const pl = { x: sx, y, z: sz, yaw: 0, grounded: true, alive: true, held: null };
      const host = { heightAt: (x, z) => cub.genTop(x, z), waterLevel: () => 0, biomeAt: (x, z) => WBIOMES[gen.weights(x, z)].id, dayTime: () => 0.4, nightCount: () => 0, player: () => pl, hurtPlayer() {}, effect() {}, drop() {} };
      const mm = new MobManager(host, new THREE.constructor(), window.game.renderer, 0, null);
      for (let i = 0; i < 300; i++) mm.update(0.1, window.game.camera);
      res.push({ seed, bush, animals: mm.foodNear(sx, sz, 60), biome: WBIOMES[gen.weights(sx, sz)].id, sp: [...new Set(mm.mobs.filter((m) => m.def.temper === 'passive').map((m) => m.def.id))].slice(0, 4).join('+') });
      mm.dispose?.();
    }
    return res;
  });
  for (const x of r) ok(`semente ${x.seed} (${x.biome})`, x.bush >= 3 && x.animals >= 3, `${x.bush} arbustos, ${x.animals} bichos mansos até 60 m: ${x.sp}`);
  await page.close();
}

if (parts.includes('coelho')) {
  // jogador novo: reage atrasado, vira a mira devagar, corre reto atrás e bate com o machado de madeira do início
  const page = await open(20261110);
  // só a simulação interessa: sem desenhar, o tempo de jogo corre no passo certo
  await page.evaluate(() => { window.game.renderer.render = () => {}; });
  const T = await page.evaluate(async () => {
    const g = window.game, sb = g.sb, mm = sb.mm;
    const ang = (a, b) => { let d = (b - a) % 6.2832; if (d > 3.1416) d -= 6.2832; if (d < -3.1416) d += 6.2832; return d; };
    const times = [];
    // comandos do jogador de mentira entram logo depois da leitura dos botões de verdade
    const bot = {}, poll = g.hud.poll.bind(g.hud);
    g.hud.poll = (...a) => { const r = poll(...a); Object.assign(g.hud.ctl, bot); return r; };
    for (let k = 0; k < 10; k++) {
      mm.autoSpawn = false;
      for (const m of mm.mobs) m.dead = true;
      sb.food = 20; sb.stam = 10; sb.dayT = 0.4;
      g.teleport(0, 30);
      sb.inv.sel = 0;
      await new Promise((r) => setTimeout(r, 300));
      const a = (k / 10) * 6.283;
      const m = mm.spawn('coelhopa', g.px + Math.cos(a) * 12, g.pz + Math.sin(a) * 12);
      const t0 = g.time;
      let seen = [], last = g.time, stuck = 0, ox = g.px, oz = g.pz;
      await new Promise((done) => {
        const iv = setInterval(() => {
          const dt = Math.min(0.2, g.time - last); last = g.time;
          seen.push([g.time, m.x, m.y, m.z]);
          while (seen.length > 1 && seen[1][0] < g.time - 0.3) seen.shift(); // 0,3 s de atraso
          const [, x, y, z] = seen[0];
          const d = Math.hypot(x - g.px, z - g.pz);
          const yaw = Math.atan2(-(x - g.px), -(z - g.pz));
          g.tYaw += Math.max(-3 * dt, Math.min(3 * dt, ang(g.tYaw, yaw)));
          g.tPitch = Math.atan2(y + 0.2 - g.camera.position.y, Math.max(0.5, d));
          const c = bot;
          if (dt > 0) { stuck = Math.hypot(g.px - ox, g.pz - oz) < 0.6 * dt && d > 2.5 ? stuck + dt : 0; ox = g.px; oz = g.pz; }
          c.mx = 0; c.my = d > 1.3 ? -1 : 0; c.brk = d < 3.4; c.jump = stuck > 0.25;
          if (!m.alive || g.time - t0 > 45) { clearInterval(iv); for (const k in c) delete c[k]; g.hud.ctl.brk = g.hud.ctl.jump = false; times.push(m.alive ? 99 : +(g.time - t0).toFixed(1)); done(); }
        }, 16);
      });
    }
    return times;
  });
  ok('coelho: 10 perseguições, todas em até 30 s', T.every((t) => t <= 30), T.join(' ') + ' s');
  const sneak = await page.evaluate(async () => {
    const g = window.game, mm = g.sb.mm;
    const wait = (s) => new Promise((r) => { const t = g.time + s; const iv = setInterval(() => g.time >= t && (clearInterval(iv), r()), 16); });
    const near = async (setup) => {
      for (const m of mm.mobs) m.dead = true;
      g.teleport(0, 30); g.sb.dayT = 0.4;
      await wait(0.3); await setup(); await wait(0.4);
      const m = mm.spawn('coelhopa', g.px + 4, g.pz);
      m.stT = 99; let ran = false;
      const iv = setInterval(() => { ran ||= m.st === 'flee'; }, 16);
      await wait(2.5); clearInterval(iv);
      return { ran, d: Math.hypot(m.x - g.px, m.z - g.pz) };
    };
    const stand = await near(async () => {});
    const low = await near(async () => { g.stance.want = true; Object.defineProperty(g.hud, 'crouch', { get: () => true, configurable: true }); });
    delete g.hud.crouch;
    const i = g.sb.inv; const bait = await near(async () => { i.give('amora', 5); const k = i.s.findIndex((q) => q?.id === 'amora'); if (k >= 0) i.sel = k; });
    return { stand, low, bait, held: g.sb.held() };
  });
  ok('em pé a 4 m: foge', sneak.stand.ran);
  ok('agachado a 4 m: não se assusta', !sneak.low.ran);
  ok('com amora na mão: vem até o jogador', !sneak.bait.ran && sneak.bait.d < 3.4, `${sneak.bait.d.toFixed(1)} m, na mão: ${sneak.held}`);
  await page.close();
}

if (parts.includes('colher') || parts.includes('pesca')) {
  const page = await open(20261110);
  const run = async (s) => { const t = await page.evaluate(() => window.game.time); await page.waitForFunction((t) => window.game.time >= t, t + s, { timeout: 60000, polling: 30 }); };
  if (parts.includes('colher')) {
    const see = async (name, fn) => {
      const f = await page.evaluate(fn);
      if (!f) return ok(name, false, 'não achou');
      await run(0.8);
      const lbl = await page.evaluate(() => window.game.sb.actLabel());
      await page.screenshot({ path: `${out}/comida-${name}.png` });
      const before = await page.evaluate(() => ['amora', 'fruta'].map((i) => window.game.sb.inv.count(i)));
      const btn = await page.waitForSelector('.ms-act:not(.hide)', { timeout: 5000 }).catch(() => null);
      await btn?.tap();
      await run(2.5);
      const after = await page.evaluate(() => ['amora', 'fruta'].map((i) => window.game.sb.inv.count(i)));
      const lbl2 = await page.evaluate(() => window.game.sb.actLabel());
      await page.screenshot({ path: `${out}/comida-${name}-depois.png` });
      ok(`${name}: botão "${lbl}" dá comida e o pé fica sem fruta`, after[0] + after[1] > before[0] + before[1] && !lbl2, `amora/fruta ${before} → ${after}`);
    };
    await see('arbusto', () => {
      const g = window.game, f = g.sb.forage;
      const s = f.near.slice().sort((a, b) => Math.hypot(a.x - g.px, a.z - g.pz) - Math.hypot(b.x - g.px, b.z - g.pz))[0];
      if (!s) return false;
      g.teleport(s.x, s.z + 2.2); g.tYaw = g.yaw = 0; g.tPitch = -0.45;
      return true;
    });
    await see('arvore', () => {
      const g = window.game, W = g.world;
      let best = null, bd = 1e9;
      for (const c of W.chunks.values()) for (let i = 0; i < c.nt; i++) { const t = { c, i }; if (!g.sb.forage.treeRipe(t) || c.tstate[i] !== 0) continue; const p = [c.trees[i * 8], c.trees[i * 8 + 2]]; const d = Math.hypot(p[0] - g.px, p[1] - g.pz); if (d < bd) { bd = d; best = p; } }
      if (!best) return false;
      g.teleport(best[0], best[1] + 2.3); g.tYaw = g.yaw = 0; g.tPitch = 0.25;
      return true;
    });
  }
  if (parts.includes('pesca')) {
    const r = await page.evaluate(async () => {
      const g = window.game, sb = g.sb, W = g.world;
      const wait = (f, s) => new Promise((r) => { const t = g.time + s; const iv = setInterval(() => (f() || g.time >= t) && (clearInterval(iv), r(f())), 16); });
      let at = null;
      for (let r = 20; r < 1500 && !at; r += 8) for (let a = 0; a < 48 && !at; a++) {
        const x = Math.cos(a / 48 * 6.283) * r, z = Math.sin(a / 48 * 6.283) * r;
        const h = W.cub.genTop(x, z);
        if (h < 1 || h > 2) continue;
        for (let k = 0; k < 8 && !at; k++) { const y = k * 0.785; if ([5, 7, 9].every((d) => W.cub.genTop(x - Math.sin(y) * d, z - Math.cos(y) * d) < -1)) at = { x, z, y }; }
      }
      if (!at) return { at };
      g.teleport(at.x, at.z); g.tYaw = g.yaw = at.y; g.tPitch = -0.22;
      sb.inv.give('vara', 1); sb.inv.sel = sb.inv.s.findIndex((q) => q?.id === 'vara');
      await wait(() => false, 1.5);
      const n0 = sb.inv.count('peixe');
      g.hud.ctl.taps++; await wait(() => sb.fishing.state === 'wait', 2);
      const cast = sb.fishing.state;
      window.__pesca = true;
      const bite = await wait(() => sb.fishing.state === 'bite', 9);
      g.hud.ctl.taps++;
      await wait(() => sb.inv.count('peixe') > n0, 4);
      return { cast, bite, got: sb.inv.count('peixe') - n0 };
    });
    ok('pesca: joga a boia, morde e o peixe vai para a mochila', r.cast === 'wait' && r.bite && r.got > 0, JSON.stringify(r));
    await page.evaluate(() => { window.game.hud.ctl.taps++; });
    await run(0.8);
    await page.screenshot({ path: `${out}/comida-pesca.png` });
  }
}
await b.close();
console.log(bad ? `${bad} falha(s)` : 'tudo certo');
process.exit(bad ? 1 : 0);
