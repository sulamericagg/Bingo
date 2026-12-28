// Prova de qualidade dos modelos 3D (docs/DONO-LOTE-2.md, "Versão final").
// Folha de prints da vitrine de modelos. Uso: node scripts/dev/modelos-shots.mjs <saida.png> <filtro-regex> [colunas]
// (sobe sozinho um vite de desenvolvimento na porta 5398)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [, , out, re = '.', cols = '3'] = process.argv;
const sv = spawn('npx', ['vite', '--port', '5398', '--host', '127.0.0.1', '--strictPort'], { stdio: 'ignore', detached: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  p.on('pageerror', (e) => console.log('erro', e.message.slice(0, 200)));
  for (let i = 0; i < 40; i++) { try { await p.goto('http://127.0.0.1:5398/scripts/dev/modelos.html'); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
  await p.waitForFunction(() => window.__m, null, { timeout: 60000 });
  const ids = (await p.evaluate(() => window.__m.ids)).filter((x) => new RegExp(re).test(x));
  const im = [];
  for (const id of ids) {
    const r = await p.evaluate((id) => { try { const i = window.__m.show(id); return { ...i, url: document.querySelector('canvas').toDataURL('image/jpeg', 0.92) }; } catch (e) { return { err: String(e) }; } }, id);
    if (r.err) { console.log(id, r.err); continue; }
    console.log(id, 'tris', r.tris, 'calls', r.calls, r.size.map((v) => v.toFixed(2)).join('x'));
    im.push([id + ' · ' + Math.round(r.tris / 100) / 10 + 'k', r.url]);
  }
  const q = await b.newPage({ viewport: { width: 640 * +cols, height: 400 } });
  await q.setContent(`<style>body{margin:0;background:#111;display:grid;grid-template-columns:repeat(${cols},1fr);font:600 18px sans-serif;color:#fff}div{position:relative}img{width:100%;display:block}b{position:absolute;left:8px;top:6px;text-shadow:0 1px 3px #000}</style>` + im.map(([n, u]) => `<div><img src="${u}"><b>${n}</b></div>`).join(''));
  await q.waitForTimeout(500);
  await q.screenshot({ path: out, fullPage: true });
} finally {
  await b.close();
  try { process.kill(-sv.pid); } catch {}
}
