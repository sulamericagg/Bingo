// Folha de prints dentro de um jogo: node scripts/dev/jogo-folha.mjs <saida.png> <colunas> <cenas.mjs>
// cenas.mjs: export default { page: 'scripts/dev/jangada.html?debug&jgtier=3', w, h, ready: '!!window.x', scenes: [{ n, js: 'código', wait: ms }] }
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , out, cols, file] = process.argv;
const C = (await import(pathToFileURL(file).href)).default;
const PORT = process.env.PORTA ?? '5731';
const sv = spawn('npx', ['vite', '--port', PORT, '--host', '127.0.0.1', '--strictPort'], { stdio: 'ignore', detached: true });
let morto = false;
sv.on('exit', () => (morto = true));
await new Promise((r) => setTimeout(r, 4000));
if (morto) { console.log('porta', PORT, 'ocupada'); process.exit(1); }
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const w = C.w ?? 844;
const h = C.h ?? 390;
const im = [];
try {
  const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: true });
  await p.addInitScript(() => { const W = window.WebSocket; window.WebSocket = class extends EventTarget { constructor(u) { super(); void W; void u; } send() {} close() {} }; });
  p.on('pageerror', (e) => console.log('erro', e.message.slice(0, 400)));
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) console.log('console', m.text().slice(0, 700)); });
  for (let i = 0; i < 60; i++) { try { await p.goto(`http://127.0.0.1:${PORT}/${C.page}`, { timeout: 120000 }); break; } catch { await new Promise((r) => setTimeout(r, 700)); } }
  if (C.ready) await p.waitForFunction(C.ready, null, { timeout: 120000 });
  for (const s of C.scenes) {
    const r = await p.evaluate(s.js).catch((e) => 'ERRO ' + e.message.slice(0, 500));
    if (r !== undefined && r !== null) console.log(s.n, JSON.stringify(r).slice(0, 900));
    await p.waitForTimeout(s.wait ?? 1500);
    if (s.skip) continue;
    im.push([s.n, (await p.screenshot({ timeout: 120000, type: 'jpeg', quality: 92 })).toString('base64')]);
  }
  const q = await b.newPage({ viewport: { width: Math.min(1950, w * +cols), height: h } });
  await q.setContent(`<style>body{margin:0;background:#111;display:grid;grid-template-columns:repeat(${cols},1fr);gap:3px;font:600 15px sans-serif;color:#fff}div{position:relative}img{width:100%;display:block}b{position:absolute;left:50%;top:4px;transform:translateX(-50%);text-shadow:0 1px 3px #000}</style>` + im.map(([n, u]) => `<div><img src="data:image/jpeg;base64,${u}"><b>${n}</b></div>`).join(''));
  await q.waitForTimeout(500);
  await q.screenshot({ path: out, fullPage: true });
} finally {
  await b.close();
  try { process.kill(-sv.pid); } catch {}
}
