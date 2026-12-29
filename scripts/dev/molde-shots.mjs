// Folha dos bichos por molde. Uso: node scripts/dev/molde-shots.mjs <pasta> '[{"n":"animais","k":"animal","cols":8,"w":240,"h":200,"o":{}}]'
//   k = animal|monster|boss ou ids = [...]; o = { nivel, yaw, pitch, p (pose), velho }
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir, js] = process.argv;
const PORT = '5734';
const sv = spawn('npx', ['vite', '--port', PORT, '--host', '127.0.0.1', '--strictPort'], { stdio: 'ignore', detached: true });
let morto = false;
sv.on('exit', () => (morto = true));
await new Promise((r) => setTimeout(r, 4000));
if (morto) { console.log('porta', PORT, 'ocupada'); process.exit(1); }
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const p = await b.newPage({ viewport: { width: 900, height: 600 } });
  p.on('pageerror', (e) => console.log('erro', e.message.slice(0, 400)));
  p.on('console', (m) => (m.type() === 'error' || /THREE/.test(m.text())) && console.log(m.text().slice(0, 1200)));
  for (let i = 0; i < 40; i++) { try { await p.goto(`http://127.0.0.1:${PORT}/scripts/dev/molde.html?tier=${process.env.TIER ?? 2}`); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
  await p.waitForFunction('!!window.__m', null, { timeout: 120000 });
  for (const c of JSON.parse(js)) {
    const t = Date.now();
    const r = await p.evaluate(async (c) => { const m = window.__m; return m.folha(c.ids ?? m.ids(c.k), c.cols ?? 8, c.w ?? 240, c.h ?? 200, c.o ?? {}); }, c);
    writeFileSync(`${dir}/${c.n}.jpg`, Buffer.from(r.png.split(',')[1], 'base64'));
    console.log(c.n, `${Date.now() - t}ms`, r.info.join(' · '));
  }
} finally {
  await b.close();
  try { process.kill(-sv.pid); } catch {}
}
