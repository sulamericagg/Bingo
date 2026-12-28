// MUNDO: voar e agachar no criativo, com toque de verdade nos botões da tela (e teclado).
//   QA_URL=http://127.0.0.1:5405/ node scripts/qa/mundo-voo.mjs [pasta dos prints]
import { chromium, SHOTS, URL as BASE } from './lib.mjs';
const out = process.argv[2] ?? SHOTS;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;
const ok = (n, v, d = '') => { if (!v) bad++; console.log(`${v ? '✓' : '✗'} ${n}${d !== '' ? '  (' + d + ')' : ''}`); };
const open = async (mode, vp = { width: 844, height: 390 }) => {
  const ctx = await b.newContext({ viewport: vp, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => ok('sem erro de página', false, e.message));
  await page.goto(`${BASE}scripts/dev/mundo.html?debug&mode=${mode}&tier=0&x=0&z=14&yaw=0`);
  await page.waitForFunction(() => window.game?.world?.cub && window.game.time > 1, null, { timeout: 60000 });
  const cdp = await ctx.newCDPSession(page);
  const at = async (sel) => { const r = await (await page.waitForSelector(sel, { state: 'visible' })).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  const jump = await at('.fw-jump');
  const crouch = await at('.fw-crouch');
  const down = (p) => cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...p, id: 1 }] });
  const up = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const tap = async (p) => { await down(p); await up(); };
  const twice = async (p) => { const a = down(p), c = up(), d = down(p), e = up(); await Promise.all([a, c, d, e]); };
  const st = () => page.evaluate(() => { const g = window.game; return { x: g.px, y: g.py, z: g.pz, vy: g.vy, fly: g.fly.on, ground: g.onGround, crouched: g.stance.crouched, eye: g.camera.position.y - g.py, top: g.world.heightAt(g.px, g.pz), t: g.time }; });
  // espera em tempo DE JOGO (o navegador do teste desenha devagar)
  const run = async (s) => { const t0 = (await st()).t; await page.waitForFunction((t) => window.game.time >= t, t0 + s, { timeout: 60000, polling: 30 }); return st(); };
  return { ctx, page, jump, crouch, down, up, tap, twice, st, run };
};

{
  const t = await open('criativo');
  let s0 = await t.run(0.5);
  await t.tap(t.jump); // toque curto: segura um quadro
  await t.down(t.jump); await t.run(0.1); await t.up();
  await t.page.waitForTimeout(500);
  let s = await t.run(1.2);
  ok('um toque: pulo comum, volta ao chão', !s.fly && s.ground);
  await t.twice(t.jump);
  s = await t.run(0.4);
  ok('dois toques ligam o voo', s.fly && !s.ground, `y +${(s.y - s0.y).toFixed(1)}`);
  s = await t.run(1); const hov = s.y; s = await t.run(1.5);
  ok('solto, fica parado no ar', s.fly && Math.abs(s.y - hov) < 0.05);
  await t.down(t.jump); s = await t.run(1.5); await t.up();
  ok('segurar pular sobe', s.fly && s.y > hov + 6, `+${(s.y - hov).toFixed(1)} m`);
  await t.page.screenshot({ path: `${out}/voo-1-alto.png` });
  s = await t.run(0.6); const hi = s.y;
  await t.page.evaluate(() => { window.game.tPitch = -0.6; });
  await t.page.keyboard.down('w'); let f = await t.run(1); await t.page.keyboard.up('w');
  ok('para a frente anda na horizontal, mesmo olhando para baixo', Math.abs(f.y - hi) < 0.05 && Math.hypot(f.x - s.x, f.z - s.z) > 5, `${Math.hypot(f.x - s.x, f.z - s.z).toFixed(1)} m em 1 s`);
  await t.down(t.crouch); s = await t.run(0.6); await t.up();
  ok('segurar agachar desce', s.fly && s.y < hi - 2, `${(s.y - hi).toFixed(1)} m`);
  s = await t.run(0.8); const mid = s.y; s = await t.run(0.8);
  ok('soltar o agachar para de descer (não trava voando)', s.fly && Math.abs(s.y - mid) < 0.05);
  await t.down(t.crouch);
  await t.page.waitForFunction(() => !window.game.fly.on, null, { timeout: 60000 }).catch(() => {});
  await t.up(); s = await t.run(0.5);
  ok('encostar no chão descendo pousa', !s.fly && s.ground);
  await t.twice(t.jump); await t.down(t.jump); await t.run(1); await t.up(); s = await t.run(0.2);
  ok('ligou de novo', s.fly);
  await t.page.waitForTimeout(400); await t.twice(t.jump); s = await t.run(0.4);
  ok('dois toques desligam (cai)', !s.fly && s.vy < 0);
  await t.run(2.5);
  // teclado
  await t.page.keyboard.press(' '); await t.page.keyboard.press(' '); s = await t.run(0.3);
  ok('teclado: espaço duas vezes voa', s.fly);
  await t.page.keyboard.down('Shift'); await t.page.waitForFunction(() => !window.game.fly.on, null, { timeout: 30000 }).catch(() => {});
  s = await t.run(0.5); ok('teclado: Shift desce, pousa e agacha', !s.fly && s.crouched);
  await t.page.keyboard.up('Shift');

  /* agachar: plataforma de 3×3 no alto, com vão de 1 bloco */
  const P = await t.page.evaluate(() => {
    const g = window.game, W = g.world, B = W.cub.blocks, n = W.cub.store.getBlock(Math.floor(g.px), Math.floor(W.heightAt(g.px, g.pz)) - 1, Math.floor(g.pz)) || 1;
    const x = Math.floor(g.px) + 2, z = Math.floor(g.pz), y = Math.floor(W.heightAt(x, z)) + 8;
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) B.setBlock(x + i, y, z + k, n);
    window.__set = (a, c, d, v) => B.setBlock(a, c, d, v ? n : 0);
    g.px = x + 0.5; g.pz = z + 0.5; g.py = y + 1; g.vy = 0; g.tYaw = 0; g.tPitch = -0.9;
    return { x, y, z };
  });
  s = await t.run(0.4);
  await t.tap(t.crouch); s = await t.run(0.6);
  ok('toque curto no agachar trava; a câmera desce', s.crouched && s.eye < 1.3, `olho ${s.eye.toFixed(2)} m`);
  await t.page.keyboard.down('w'); let e1 = await t.run(4); await t.page.keyboard.up('w');
  ok('não cai da beirada', Math.abs(e1.y - (P.y + 1)) < 0.05 && e1.z < P.z - 1 + 0.05, `z ${(e1.z - (P.z - 1)).toFixed(2)} da borda`);
  await t.page.screenshot({ path: `${out}/voo-2-beirada.png` });
  await t.page.keyboard.down('d'); e1 = await t.run(4); await t.page.keyboard.up('d');
  ok('nem do canto, andando de lado', Math.abs(e1.y - (P.y + 1)) < 0.05);
  // vão de 1 bloco: parede com teto baixo no meio da plataforma
  await t.page.evaluate((P) => { const g = window.game; for (let k = -6; k <= 1; k++) { for (let i = -1; i <= 1; i++) window.__set(P.x + i, P.y, P.z + k, 1); } for (let k = -4; k <= -1; k++) { for (let i = -1; i <= 1; i++) window.__set(P.x + i, P.y + 2, P.z + k, 1); window.__set(P.x - 1, P.y + 1, P.z + k, 1); window.__set(P.x + 1, P.y + 1, P.z + k, 1); } g.px = P.x + 0.5; g.pz = P.z + 1.2; g.py = P.y + 1; g.vy = 0; g.tYaw = 0; g.tPitch = 0; }, P);
  await t.tap(t.crouch); s = await t.run(0.5);
  ok('outro toque levanta', !s.crouched);
  await t.page.screenshot({ path: `${out}/voo-3-vao.png` });
  await t.page.keyboard.down('w'); s = await t.run(1.5);
  ok('em pé não passa no vão de 1 bloco', s.z > P.z - 0.01 && Math.abs(s.y - P.y - 1) < 0.05, `z ${(s.z - P.z).toFixed(2)}`);
  await t.tap(t.crouch); await t.run(0.4); const a = await t.st(); const v = await t.run(1);
  ok('agachado anda devagar', a.z - v.z > 1.2 && a.z - v.z < 2.4, `${(a.z - v.z).toFixed(2)} m em 1 s`);
  await t.page.keyboard.up('w'); s = await t.run(0.2);
  ok('agachado entra', s.z < P.z - 0.6 && Math.abs(s.y - P.y - 1) < 0.05, `z ${(s.z - P.z).toFixed(2)}, olho ${s.eye.toFixed(2)}`);
  await t.page.screenshot({ path: `${out}/voo-4-dentro.png` });
  await t.tap(t.crouch); s = await t.run(0.5);
  ok('embaixo do teto continua agachado mesmo soltando', s.crouched);
  await t.page.keyboard.down('w'); await t.run(1.6); await t.page.keyboard.up('w'); s = await t.run(0.6);
  ok('sai do outro lado e levanta sozinho', !s.crouched && s.eye > 1.5, `z ${(s.z - P.z).toFixed(2)}`);
  await t.ctx.close();
}
for (const m of ['sobrevivencia', 'pacifico']) {
  const t = await open(m); await t.run(0.5);
  await t.twice(t.jump); const s = await t.run(1.5);
  ok(`${m}: dois toques não voam`, !s.fly && s.ground);
  await t.down(t.crouch); const c = await t.run(0.5); await t.up(); ok(`${m}: agacha`, c.crouched);
  await t.ctx.close();
}
await b.close();
console.log(bad ? `${bad} falha(s)` : 'tudo certo');
process.exit(bad ? 1 : 0);
