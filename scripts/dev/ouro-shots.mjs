// Fotos do caminhão personalizável. Uso: node scripts/dev/ouro-shots.mjs <pasta> vista[@js] …
//   LEVE=1 malha leve · VELHO=1 caminhão velho · SUJO=0.7 · VISTA=1600x900 · js roda antes da foto (o = window.__o)
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir, ...vs] = process.argv;
mkdirSync(dir, { recursive: true });
const [W, H] = (process.env.VISTA ?? '1600x900').split('x').map(Number);
const E = process.env;
const sv = spawn('npx', ['vite', '--port', '5397', '--host', '127.0.0.1', '--strictPort'], { stdio: 'ignore', detached: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const p = await b.newPage({ viewport: { width: W, height: H } });
  await p.addInitScript((VER) => { try { localStorage.setItem('bo-quality-detect', JSON.stringify({ v: VER, tier: 3, at: Date.now() })); } catch {} window.WebSocket = class extends EventTarget { send() {} close() {} }; }, JSON.parse(readFileSync('package.json')).version);
  p.on('pageerror', (e) => console.log('erro', e.message.slice(0, 400)));
  p.on('console', (m) => (m.type() === 'error' || /THREE/.test(m.text())) && console.log(m.text().slice(0, 1500)));
  const u = new URLSearchParams({ tier: '3', ...(E.LEVE && { leve: '1' }), ...(E.VELHO && { velho: '1' }), sujo: E.SUJO ?? '0' });
  for (let i = 0; i < 40; i++) { try { await p.goto('http://127.0.0.1:5397/scripts/dev/ouro.html?' + u); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
  await p.waitForFunction(() => window.__o, null, { timeout: 90000 });
  console.log(JSON.stringify(await p.evaluate(() => window.__o.info)));
  for (const v of vs) {
    const [n, js] = v.split('@');
    const [name, as] = n.split('=');
    const r = await p.evaluate(([name, js, W, H]) => { const o = window.__o; if (js) new Function('o', js)(o); const i = o.show(name, W, H); return { i, u: document.querySelector('canvas').toDataURL('image/jpeg', 0.93) }; }, [name, js, W, H]);
    writeFileSync(`${dir}/${as ?? name}.jpg`, Buffer.from(r.u.split(',')[1], 'base64'));
    console.log(as ?? name, JSON.stringify(r.i));
  }
} finally {
  await b.close();
  try { process.kill(-sv.pid); } catch {}
}
