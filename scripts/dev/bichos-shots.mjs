// Folha dos bichos. Uso: node scripts/dev/bichos-shots.mjs <saida.png> <colunas> '<json: [{id,act,speed,t,yaw,pitch,dist,tier,lod,atk,at}]>'
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [, , out, cols = '3', js] = process.argv;
const W = +(process.env.W ?? 640), H = +(process.env.H ?? 440);
const sv = spawn('npx', ['vite', '--port', '5732', '--host', '127.0.0.1', '--strictPort'], { stdio: 'ignore', detached: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const p = await b.newPage({ viewport: { width: W, height: H } });
  await p.addInitScript(() => { window.WebSocket = class extends EventTarget { send() {} close() {} }; });
  p.on('pageerror', (e) => console.log('erro', e.message.slice(0, 300)));
  p.on('console', (m) => { if (m.type() === 'error') console.log('console', m.text().slice(0, 900)); });
  for (let i = 0; i < 40; i++) { try { await p.goto('http://127.0.0.1:5732/scripts/dev/bichos.html'); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
  await p.waitForFunction(() => window.__b, null, { timeout: 60000 });
  const im = [];
  for (const s of eval(js)) {
    const r = await p.evaluate(([s, w, h]) => { try { return window.__b.shot(s, w, h); } catch (e) { return { err: String(e.stack || e) }; } }, [s, W, H]);
    if (r.err) { console.log(s.id, r.err); continue; }
    console.log(s.id, s.act ?? '', s.speed ?? '', 'tris', r.tris, 'desenhos', r.calls);
    im.push([`${s.id} ${s.act ?? ''} ${s.speed ? s.speed + ' m/s' : ''} ${Math.round(r.tris / 100) / 10}k`, r.url]);
  }
  console.log('esculpir (ms)', JSON.stringify(await p.evaluate(() => window.__b.ms())));
  const q = await b.newPage({ viewport: { width: W * +cols, height: H } });
  await q.setContent(`<style>body{margin:0;background:#111;display:grid;grid-template-columns:repeat(${cols},1fr);font:600 16px sans-serif;color:#fff}div{position:relative}img{width:100%;display:block}b{position:absolute;left:8px;top:6px;text-shadow:0 1px 3px #000}</style>` + im.map(([n, u]) => `<div><img src="${u}"><b>${n}</b></div>`).join(''));
  await q.waitForTimeout(400);
  await q.screenshot({ path: out, fullPage: true });
} finally {
  await b.close();
  try { process.kill(-sv.pid); } catch {}
}
