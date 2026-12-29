// Folha de cada modelo: três ângulos de perto, médio e longe, com triângulos por nível.
//   node scripts/dev/vitrine-shots.mjs <pasta> carga:iate escolta:furgao …      NOITE=1 troca o 3º ângulo por noite
import { spawn } from 'node:child_process';
import { readFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , out, ...nomes] = process.argv;
mkdirSync(out, { recursive: true });
const PORT = process.env.PORTA ?? '5736';
const sv = spawn('npx', ['vite', '--port', PORT, '--host', '127.0.0.1', '--strictPort'], { stdio: 'ignore', detached: true });
let morto = false;
sv.on('exit', () => (morto = true));
await new Promise((r) => setTimeout(r, 4000));
if (morto) { console.log('porta', PORT, 'ocupada'); process.exit(1); }
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const W = 960, H = 600;
try {
  const p = await b.newPage({ viewport: { width: W, height: H } });
  await p.addInitScript((v) => { try { localStorage.setItem('bo-quality-detect', JSON.stringify({ v, tier: 3, at: Date.now() })); } catch {} window.WebSocket = class extends EventTarget { send() {} close() {} }; }, JSON.parse(readFileSync('package.json')).version);
  p.on('pageerror', (e) => console.log('erro', e.message.slice(0, 400)));
  p.on('console', (m) => (m.type() === 'error' || /THREE/.test(m.text())) && console.log(m.text().slice(0, 600)));
  for (let i = 0; i < 60; i++) { try { await p.goto(`http://127.0.0.1:${PORT}/scripts/dev/vitrine.html`); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
  await p.waitForFunction('!!window.__v', null, { timeout: 120000 });
  const q = await b.newPage({ viewport: { width: W * 2, height: H * 2 } });
  for (const nome of nomes) {
    let i;
    try { i = await p.evaluate((n) => window.__v.make(n), nome); } catch (e) { console.log(nome, 'FALHOU', e.message.slice(0, 500)); continue; }
    console.log(nome, JSON.stringify(i));
    const v = [], F = nome.startsWith('jangada') ? Math.PI : 0;
    const tiro = (y, a, w, h, o) => p.evaluate(([y, a, w, h, o]) => window.__v.shot(y, a, w, h, o), [y, a, w, h, o ?? {}]);
    v.push(await tiro(F + 0.6, 0.35, W, H), await tiro(F + Math.PI + 0.7, 0.3, W, H), process.env.NOITE ? await tiro(Math.PI + 0.35, 0.16, W, H, { night: 1 }) : await tiro(F || 1.57, F ? 0.18 : 0.06, W, H, { zoom: F ? 1.25 : 1 }));
    v.push(await tiro(F + 0.6, 0.35, W / 2, H, { lvl: 1 }), await tiro(F + 0.6, 0.35, W / 2, H, { lvl: 2 }));
    const k = (n) => (n[0] >= 1000 ? (n[0] / 1000).toFixed(1) + ' mil' : n[0]) + ' tri · ' + n[1] + ' ch';
    const T = [`${nome} · ${k(i.niv[0])} · ${i.s.join(' × ')} m`, 'costas', F ? 'frente' : process.env.NOITE ? 'noite' : 'lado', `médio · ${k(i.niv[1])}`, `longe · ${k(i.niv[2])}`];
    await q.setContent(`<style>body{margin:0;background:#111;width:${W * 2}px;font:600 20px sans-serif;color:#fff}div{position:relative;float:left}img{display:block}b{position:absolute;left:10px;top:8px;text-shadow:0 1px 4px #000,0 0 2px #000}</style>` + v.map((u, j) => `<div><img src="${u}"><b>${T[j]}</b></div>`).join(''));
    await q.waitForTimeout(250);
    await q.screenshot({ path: `${out}/${nome.replace(':', '-')}.jpg`, type: 'jpeg', quality: 90 });
  }
} finally {
  await b.close();
  try { process.kill(-sv.pid); } catch {}
}
