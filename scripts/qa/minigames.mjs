// Teste automático da biblioteca de minijogos (src/minigames).
// Abre cada minijogo na página dev-minigames.html (só existe no servidor de desenvolvimento do Vite)
// e resolve de verdade, seguindo a dica do próprio jogo com eventos reais:
//   mouse  — page.mouse (clique e arrasto)
//   touch  — toque por CDP (Input.dispatchTouchEvent)
//   keys   — teclado (Tab/setas/Espaço/Enter)
//   pad    — controle simulado (navigator.getGamepads falso): só nas mecânicas de tecla direta
// Uso: QA_URL=http://127.0.0.1:5404/ node scripts/qa/minigames.mjs [ids…]
//      MG_MODES=mouse,touch,keys,pad  MG_SEEDS=3  MG_SHOTS=1 (uma captura de cada, em QA_SHOTS)
import { URL as BASE, closeBrowser, open, shot, sleep } from './lib.mjs';

const MODES = (process.env.MG_MODES || 'mouse,touch,keys,pad').split(',');
const SEEDS = Number(process.env.MG_SEEDS || 3);
const only = process.argv.slice(2);
const PAD_OK = ['manivela', 'cofre', 'labirinto', 'pinos'];

const { page, errs, cdp } = await open('land915', { url: BASE + 'dev-minigames.html', fresh: true });
await page.evaluate(() => {
  // controle falso (para o modo pad)
  const pad = { connected: true, id: 'qa', index: 0, mapping: 'standard', axes: [0, 0, 0, 0], buttons: [...Array(17)].map(() => ({ pressed: false, value: 0 })) };
  window.__pad = pad;
  window.__padOn = false;
  navigator.getGamepads = () => (window.__padOn ? [pad] : []);
});
await page.waitForFunction(() => !!window.__mgDev);
const list = (await page.evaluate(() => window.__mgDev.list())).filter((m) => !only.length || only.includes(m.id));

const state = () => page.evaluate(() => ({ busy: window.__mgBusy, last: window.__mgLast }));
const hint = () => page.evaluate(() => (window.__mg && !window.__mg.done ? window.__mg.hint() : null));
const keyStep = () => page.evaluate(() => (window.__mg && !window.__mg.done ? window.__mg.key() : null));
const len = (p) => p.reduce((s, q, i) => (i ? s + Math.hypot(q.x - p[i - 1].x, q.y - p[i - 1].y) : 0), 0);

async function gestureMouse(h) {
  if (h.t === 'tap') return page.mouse.click(h.x, h.y);
  if (h.t === 'hold') {
    await page.mouse.move(h.x, h.y);
    await page.mouse.down();
    await sleep(h.ms);
    return page.mouse.up();
  }
  await page.mouse.move(h.path[0].x, h.path[0].y);
  await page.mouse.down();
  for (let i = 1; i < h.path.length; i++) {
    const a = h.path[i - 1];
    const b = h.path[i];
    await page.mouse.move(b.x, b.y, { steps: Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 14)) });
  }
  await page.mouse.up();
}
const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
async function gestureTouch(h) {
  if (h.t === 'tap' || h.t === 'hold') {
    await touch('touchStart', h);
    await sleep(h.t === 'hold' ? h.ms : 30);
    return touch('touchEnd');
  }
  await touch('touchStart', h.path[0]);
  for (let i = 1; i < h.path.length; i++) {
    const a = h.path[i - 1];
    const b = h.path[i];
    const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 14));
    for (let k = 1; k <= n; k++) await touch('touchMove', { x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  await touch('touchEnd');
}
async function stepKeys(s) {
  const n = s.n || 1;
  if (s.k === 'wait') return sleep(40);
  if (s.k === 'down') return page.keyboard.down('Space');
  if (s.k === 'up') return page.keyboard.up('Space');
  if (s.k === 'tap') return page.keyboard.press('Enter');
  if (s.k === 'hold') {
    await page.keyboard.down('Space');
    await sleep(s.ms || 300);
    return page.keyboard.up('Space');
  }
  for (let i = 0; i < n; i++) await page.keyboard.press(s.k);
}
const BTN = { ArrowUp: 12, ArrowDown: 13, ArrowLeft: 14, ArrowRight: 15 };
const padSet = (i, on) => page.evaluate(([i, on]) => (window.__pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }), [i, on]);
async function stepPad(s) {
  if (s.k === 'wait') return sleep(30);
  const pulse = async (i, ms = 70) => {
    await padSet(i, true);
    await sleep(ms);
    await padSet(i, false);
    await sleep(ms);
  };
  if (s.k === 'tap') return pulse(0, 45);
  if (s.k === 'down') return padSet(0, true);
  if (s.k === 'up') return padSet(0, false);
  if (BTN[s.k] !== undefined) {
    for (let i = 0; i < (s.n || 1); i++) await pulse(BTN[s.k]);
    return;
  }
  throw new Error('sem equivalente no controle: ' + s.k);
}

async function play(id, d, seed, mode) {
  await page.evaluate(([id, d, seed, pad]) => {
    window.__padOn = pad;
    void window.__mgDev.open(id, d, seed, false);
  }, [id, d, seed, mode === 'pad']);
  await page.waitForFunction(() => !!window.__mg);
  await sleep(120);
  const t0 = Date.now();
  let steps = 0;
  while (Date.now() - t0 < 90000) {
    const st = await state();
    if (!st.busy) return { ok: !!st.last?.ok, ms: Date.now() - t0, steps, time: st.last?.time };
    if (mode === 'mouse' || mode === 'touch') {
      const h = await hint();
      if (!h) await sleep(50);
      else if (h.t === 'wait') await sleep(Math.min(h.ms, 200));
      else {
        steps++;
        await (mode === 'mouse' ? gestureMouse(h) : gestureTouch(h));
        if (h.t === 'drag' && len(h.path) > 0) await sleep(30);
      }
    } else {
      const s = await keyStep();
      if (!s) await sleep(50);
      else {
        if (s.k !== 'wait') steps++;
        await (mode === 'keys' ? stepKeys(s) : stepPad(s));
      }
    }
  }
  await page.evaluate(() => window.__mg?.close());
  await sleep(400);
  return { ok: false, ms: Date.now() - t0, steps, timeout: true };
}

const rows = [];
let bad = 0;
for (const m of list) {
  const line = [];
  for (const mode of MODES) {
    if (mode === 'pad' && !PAD_OK.includes(m.id)) continue;
    for (let d = 1; d <= 3; d++) {
      const seeds = mode === 'mouse' ? SEEDS : 1;
      for (let s = 0; s < seeds; s++) {
        const seed = 1000 + s * 7919 + d * 31;
        const r = await play(m.id, d, seed, mode);
        // nada fica apertado de uma partida para a outra
        if (mode === 'keys') await page.keyboard.up('Space');
        if (mode === 'pad') await page.evaluate(() => window.__pad.buttons.forEach((b, i) => (window.__pad.buttons[i] = { pressed: false, value: 0 })));
        if (!r.ok) {
          bad++;
          console.log(`  ✗ ${m.id} d${d} semente ${seed} ${mode}: ${r.timeout ? 'tempo esgotado' : 'não resolveu'} (${r.steps} passos)`);
        }
        line.push(`${mode[0]}${d}:${r.ok ? (r.ms / 1000).toFixed(1) : 'X'}`);
        rows.push({ id: m.id, d, seed, mode, ...r });
      }
    }
  }
  console.log(`${line.some((x) => x.endsWith('X')) ? '✗' : '✓'} ${m.id.padEnd(10)} ${line.join(' ')}`);
}
// fechar devolve ok:false (X e Esc)
for (const how of ['x', 'esc']) {
  await page.evaluate(() => void window.__mgDev.open('fios', 1, 1, false));
  await page.waitForFunction(() => !!window.__mg);
  await sleep(200);
  if (how === 'x') await page.click('.mg-x');
  else await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.__mgBusy);
  const st = await state();
  const ok = st.last && st.last.ok === false;
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} fechar (${how}) devolve ok:false`);
}
if (process.env.MG_SHOTS) {
  for (const m of list)
    for (const d of [1, 3]) {
      await page.evaluate(([id, d]) => void window.__mgDev.open(id, d, 4242, false), [m.id, d]);
      await page.waitForFunction(() => !!window.__mg);
      await sleep(m.id === 'memoria' ? 500 : 900);
      await shot(page, `mg-${m.id}-d${d}`);
      await page.evaluate(() => window.__mg?.close());
      await page.waitForFunction(() => !window.__mgBusy);
      await sleep(260);
    }
}
const runs = rows.length;
console.log(`MINIJOGOS: ${list.length} mecânicas · ${runs} partidas · ${runs - rows.filter((r) => !r.ok).length} resolvidas · erros de console: ${errs.length}`);
errs.slice(0, 5).forEach((e) => console.log('  ' + e));
await closeBrowser();
process.exit(bad || errs.length ? 1 : 0);
