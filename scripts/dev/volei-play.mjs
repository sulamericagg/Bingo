// Joga uma partida INTEIRA de Vôlei Bloop pelo toque (dedo 1 no direcional, dedo 2 nos botões), como uma criança faria:
// corre para o círculo, aperta PASSE quando a bola chega, ATACAR quando o botão muda, segura SACAR e solta no verde.
//   QA_URL=http://127.0.0.1:5411/ QA_SHOTS=/tmp/x node scripts/dev/volei-play.mjs [size] [--shots] [--diff N] [--venue id] [--team id] [--helpers N] [--len N]
import * as q from '../qa/lib.mjs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const SHOTS = process.argv.includes('--shots');
const prof = arg('size', 'land844');
await q.ensureBaseState();
const { page, cdp, errs } = await q.open(prof, { q: '&intro=0&vbtier=' + arg('tier', '0') });
await q.waitHub(page);
await page.evaluate(() => void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === 'volei')));
for (let i = 0; i < 100 && !(await page.evaluate(() => !!window.__volei)); i++) await page.waitForTimeout(200);
await page.waitForTimeout(800);
if (SHOTS) await q.shot(page, 'volei-menu');
await page.evaluate(([d, tm, ve, h, l]) => { const s = window.__volei.save(); s.diff = +d; return window.__volei.quick({ team: tm, venue: ve, len: +l }, +h); }, [arg('diff', '0'), arg('team', 'gelatina'), arg('venue', 'praia'), arg('helpers', '0'), arg('len', '0')]);
await page.waitForTimeout(500);
// sem GPU o desenho é lento: só desenha quando vai tirar foto (a simulação e o toque são os de verdade)
await page.evaluate(() => {
  const p = window.__volei.play(); const f = p.view.frame.bind(p.view); window.__draw = f;
  p.view.frame = (m, dt) => { if (window.__show || p.view.replaying) f(m, dt); };
  window.__slide = 0; window.__ev = {};
  const e0 = p.event; p.event = function (e) { window.__ev[e.k + (e.kind ? ':' + e.kind + (e.p === 0 ? '*' : '') : '')] = (window.__ev[e.k + (e.kind ? ':' + e.kind + (e.p === 0 ? '*' : '') : '')] || 0) + 1; return e0.call(this, e); };
});
const box = await page.evaluate(() => Object.fromEntries(['act', 'set', 'blk', 'div', 'jmp'].map((k) => { const r = document.querySelector('.vb-' + k)?.getBoundingClientRect(); return [k, r && [r.x + r.width / 2, r.y + r.height / 2, r.width]]; })));
console.log('botões', JSON.stringify(box));
const J = [130, 270]; let joy = null; let btn = null;
const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
const pts = () => [...(joy ? [{ x: joy[0], y: joy[1], id: 1 }] : []), ...(btn ? [{ x: btn[0], y: btn[1], id: 2 }] : [])];
async function stick(x, y) { // -1..1, y para cima +
  if (!x && !y) { if (joy) { joy = null; await send('touchEnd', pts()); } return; }
  if (!joy) { joy = [...J]; await send('touchStart', pts()); }
  joy = [J[0] + x * 60, J[1] - y * 60]; await send('touchMove', pts());
}
async function down(k) { btn = box[k]; await send('touchStart', pts()); }
async function up() { if (btn) { btn = null; await send('touchEnd', pts()); } }
const press = async (k, ms = 60) => { await down(k); await page.waitForTimeout(ms); await up(); };
const snap = async (n) => { await page.evaluate(() => (window.__show = true)); await page.waitForTimeout(700); await q.shot(page, n); await page.evaluate(() => (window.__show = false)); };
const T0 = Date.now(); let last = ''; const shots = new Set(); let serves = 0; let lastPress = 0; let endInfo = null;
const LIMIT = +arg('sec', '420') * 1000;
while (Date.now() - T0 < LIMIT) {
  const s = await page.evaluate(() => {
    const p = window.__volei.play(); if (!p) return null; const m = p.m; const me = m.pl[0]; const i = m.iBump; const sp = m.attackSpot(me);
    return { ph: m.phase, held: m.held, stage: m.srv.stage, pow: m.srv.pow, x: me.x, z: me.z, can: m.canTouch(me), air: me.air, arm: me.arm, e: i >= 0 ? m.eta(i) : -1, fx: i >= 0 ? m.flight.px[i] : 0, fz: i >= 0 ? m.flight.pz[i] : -9, sp: sp && { ...sp }, act: document.querySelector('.vb-act span')?.textContent, score: m.score, over: p.over, res: !!document.querySelector('.vb-res'), rep: p.view.replaying, touches: m.touches, lt: m.lastTeam, why: m.lastPoint && [m.lastPoint.team, m.lastPoint.why, m.lastPoint.by, +m.ball.x.toFixed(1), +m.ball.z.toFixed(1), m.lastKind, m.lastP], hint: document.querySelector('.vb-hint')?.textContent };
  });
  if (!s || s.res) { endInfo = s; break; }
  const k = s.score.join('x'); if (k !== last) { last = k; console.log(((Date.now() - T0) / 1000).toFixed(0) + 's', k, JSON.stringify(s.why)); }
  if (s.rep) { if (SHOTS && !shots.has('replay')) { shots.add('replay'); await snap('volei-replay'); } await page.waitForTimeout(200); continue; }
  if (s.held === 0 && s.ph === 'serve' && s.stage === 'aim') {
    await stick(Math.sin(serves * 2.1) * 0.8, 0.1); await down('act');
    if (SHOTS && !shots.has('serve')) { shots.add('serve'); await snap('volei-saque'); }
    for (let i = 0; i < 80; i++) { const p = await page.evaluate(() => window.__volei.play()?.m.srv.pow ?? 1); if (p > 0.45 && p < 0.75) break; await page.waitForTimeout(16); }
    await up(); await stick(0, 0); serves++; continue;
  }
  if (s.ph === 'rally' && s.can && s.fz > 0 && s.e > -0.1) {
    const dx = s.fx - s.x, dz = s.fz - s.z, d = Math.hypot(dx, dz);
    if (s.sp && /atac/i.test(s.act || '') && s.arm === 'none' && Date.now() - lastPress > 350) { lastPress = Date.now(); await stick(s.x > 0 ? -0.9 : 0.9, 0.35); await press('act', 260); if (SHOTS && !shots.has('spike')) { shots.add('spike'); await snap('volei-ataque'); } continue; }
    if (s.arm !== 'spike') await (d > 0.25 ? stick((dx / d) * Math.min(1, d + 0.3), (-dz / d) * Math.min(1, d + 0.3)) : stick(0, 0));
    if (s.arm === 'none' && s.e < 0.55 && d < 1.6 && Date.now() - lastPress > 300) { lastPress = Date.now(); await press('act'); }
    if (SHOTS && !shots.has('rally') && s.e < 1) { shots.add('rally'); await snap('volei-rali'); }
  } else if (s.ph === 'rally') { const hx = 0 - s.x, hz = 5.2 - s.z, d = Math.hypot(hx, hz); await (d > 0.5 ? stick(hx / d, -hz / d) : stick(0, 0)); } else await stick(0, 0);
  if (SHOTS && s.ph === 'point' && !shots.has('point')) { shots.add('point'); await snap('volei-ponto'); }
  await page.waitForTimeout(25);
}
await up(); await stick(0, 0);
await page.waitForTimeout(600);
if (SHOTS) { await page.evaluate(() => { const p = window.__volei.play(); p && window.__draw(p.m, 0.016); }); await q.shot(page, 'volei-resultado'); }
console.log(JSON.stringify(await page.evaluate(() => { const p = window.__volei.play(); return p && { fim: p.over, res: p.result(), stat: p.m.stat, ev: window.__ev }; }), null, 1));
console.log(endInfo ? 'PARTIDA TERMINOU' : 'NÃO TERMINOU', ((Date.now() - T0) / 1000).toFixed(0) + 's', 'erros:', errs.length, errs.slice(0, 5).join('\n'));
await q.closeBrowser();
process.exit(endInfo && !errs.length ? 0 : 1);
