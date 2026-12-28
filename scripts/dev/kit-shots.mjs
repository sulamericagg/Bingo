// Folha do caminhão por peças. Uso: node scripts/dev/kit-shots.mjs <saida.png> <colunas> <cenas.mjs>
//   cenas.mjs: export default [{ n, cfg?, at, to, fov, night, lod, set }]  (cfg = lista de caminhões; fica até a próxima)
//   LEVE=1 malha do Mínimo/Baixo · VISTA=960x540
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , out, cols, scene] = process.argv;
const [W, H] = (process.env.VISTA ?? '960x540').split('x').map(Number);
const cenas = (await import(pathToFileURL(scene).href)).default;
const PORT = '5733';
const sv = spawn('npx', ['vite', '--port', PORT, '--host', '127.0.0.1', '--strictPort'], { stdio: 'ignore', detached: true });
let morto = false;
sv.on('exit', () => (morto = true));
await new Promise((r) => setTimeout(r, 4000));
if (morto) { console.log('porta', PORT, 'ocupada'); process.exit(1); }
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const p = await b.newPage({ viewport: { width: W, height: H } });
  await p.addInitScript((v) => { try { localStorage.setItem('bo-quality-detect', JSON.stringify({ v, tier: 3, at: Date.now() })); } catch {} window.WebSocket = class extends EventTarget { send() {} close() {} }; }, JSON.parse(readFileSync('package.json')).version);
  p.on('pageerror', (e) => console.log('erro', e.message.slice(0, 400)));
  p.on('console', (m) => (m.type() === 'error' || /THREE/.test(m.text())) && console.log(m.text().slice(0, 900)));
  for (let i = 0; i < 40; i++) { try { await p.goto(`http://127.0.0.1:${PORT}/scripts/dev/kit.html?${process.env.LEVE ? 'leve=1' : ''}`); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
  await p.waitForFunction('!!window.__k', null, { timeout: 90000 });
  const im = [];
  for (const c of cenas) {
    const r = await p.evaluate(([c, W, H]) => { const k = window.__k; const ms = c.cfg ? k.build(c.cfg) : 0; const st = (c.set ?? []).map((s) => k.set(...s)); const i = k.show(c.at, c.to, c.fov ?? 34, W, H, c.night ?? 0, c.lod ?? -1); return { ms, st, i, u: document.querySelector('canvas').toDataURL('image/jpeg', 0.93) }; }, [c, W, H]);
    console.log(c.n, JSON.stringify({ ms: r.ms, st: r.st, ...r.i }));
    if (!c.mudo) im.push([`${c.n} · ${Math.round(r.i.tris / 1000)}k tri · ${r.i.calls} ch`, r.u]);
  }
  const q = await b.newPage({ viewport: { width: W * +cols, height: H } });
  await q.setContent(`<style>body{margin:0;background:#111;display:grid;gap:3px;grid-template-columns:repeat(${cols},1fr);font:600 20px sans-serif;color:#fff}div{position:relative}img{width:100%;display:block}b{position:absolute;left:10px;top:8px;text-shadow:0 1px 4px #000,0 0 2px #000}</style>` + im.map(([n, u]) => `<div><img src="${u}"><b>${n}</b></div>`).join(''));
  await q.waitForTimeout(500);
  await q.screenshot({ path: out, fullPage: true });
} finally {
  await b.close();
  try { process.kill(-sv.pid); } catch {}
}
