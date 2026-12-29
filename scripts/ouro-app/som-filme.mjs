/* O filme toca os três sons na hora certa? node scripts/ouro-app/som-filme.mjs <dist> */
import { createRequire } from 'node:module';
import http from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const D = process.argv[2], T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.json': 'application/json', '.woff2': 'font/woff2' };
const s = http.createServer((q, r) => { const f = join(D, q.url === '/' || q.url[1] === '?' ? 'index.html' : q.url.split('?')[0]); if (!existsSync(f)) return r.writeHead(404), r.end(); r.writeHead(200, { 'content-type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)); }).listen(0);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 240, height: 108 }, isMobile: true, hasTouch: true });
await p.addInitScript(() => {
  localStorage.setItem('bo-quality', '0'); localStorage.setItem('bo-quality-detect', JSON.stringify({ v: '1.0.0', tier: 0, method: 'x', at: Date.now() }));
  // máquina sem placa de vídeo: cada quadro vale 1/15 s de filme, senão ele acaba antes da hora
  let v = 0; const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => raf(() => f((v += 1000 / 15)));
  window.__som = []; const o = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { let pico = 0; if (this.buffer) for (const x of this.buffer.getChannelData(0)) pico = Math.max(pico, Math.abs(x)); window.__som.push([Math.round(performance.now()), +(this.buffer?.duration ?? 0).toFixed(2), +pico.toFixed(2), this.context.state]); return o.apply(this, a); };
});
p.on('pageerror', (e) => console.log('erro', e.message));
await p.goto(`http://127.0.0.1:${s.address().port}/?debug`);
for (let i = 0; i < 50; i++) { await p.waitForTimeout(1000); if (await p.evaluate(() => !document.querySelector('.oa-abre'))) break; }
const L = (await p.evaluate(() => window.__som)).filter((q) => q[1] > 2);
console.log(JSON.stringify(L)); console.log(L.length >= 3 && L.every((q) => q[2] > 0.5) ? 'SOM DO FILME: certo' : 'SOM DO FILME: FALHOU', '| sem-filme:', await p.evaluate(() => localStorage.getItem('ouro-sem-filme')));
await b.close(); s.close();
