// Câmera comum no navegador: node scripts/dev/camera-fotos.mjs <pasta>
//   1) raios no desenho de verdade: nunca vê o lado de dentro; 2) dedo, dois dedos e botão por cima; 3) fotos
import { build } from 'esbuild';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '../qa/lib.mjs';
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const dir = mkdtempSync(join(tmpdir(), 'camf-'));
await build({ entryPoints: ['scripts/dev/camera.ts'], bundle: true, format: 'esm', outdir: dir, define: { 'import.meta.env.DEV': 'true', 'import.meta.env.BASE_URL': '"/"', 'import.meta.env': '{}', __APP_VERSION__: '"0"', __TESTE__: 'false' }, loader: { '.png': 'dataurl', '.svg': 'dataurl', '.woff2': 'dataurl', '.woff': 'dataurl', '.ogg': 'dataurl', '.mp3': 'dataurl', '.webp': 'dataurl' }, logLevel: 'error', external: ['/fonts/*'] });
writeFileSync(join(dir, 'index.html'), '<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><style>html,body{margin:0;height:100%;overflow:hidden}#app{position:fixed;inset:0;touch-action:none}</style><link rel=stylesheet href=camera.css><div id=app></div><script type=module src=camera.js></script>');
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const sv = createServer((q, r) => { const f = join(dir, q.url.split('?')[0].replace(/^\/$/, '/index.html')); if (!f.startsWith(dir) || !existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[f.split('.').pop()] ?? 'application/octet-stream' }); r.end(readFileSync(f)); });
await new Promise((ok) => sv.listen(0, '127.0.0.1', ok));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let err = 0; const check = (n, ok, x) => { console.log(`${ok ? 'ok  ' : 'ERRO'} ${n} ${x}`); if (!ok) err++; };
try {
  const p = await (await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })).newPage();
  p.on('pageerror', (e) => { err++; console.log('erro', (e.stack ?? e.message).slice(0, 500)); });
  await p.goto(`http://127.0.0.1:${sv.address().port}/`); await p.waitForFunction(() => window.__c);
  const PL = process.argv.includes('dedo') ? [] : [['carreta', 'muro', -29.23, 2.48, 1.87, 0], ['carreta', 'arvores', -16.6, -20, 0.1, 0.15], ['carreta', 'postes', 1.6, -26, 0, 0], ['carreta', 'barranco', 57, 4, 0, 0], ['carreta', 'outro-caminhao', -1.8, 68, 1.2, 0.3], ['pe', 'pe-muro', -30, 0.9], ['pe', 'pe-corredor', 0, 30], ['pe', 'pe-tunel', 29.5, 31], ['pe', 'pe-arvores', -22, -26.6], ['pe', 'pe-casa', 22.8, -28], ['pe', 'pe-barranco', 62, 0], ['pe', 'pe-caminhao', 2, 61.6]];
  for (const [mode, name, x, z, yaw = 0, art = 0] of PL) {
    const n = await p.evaluate(([mode, x, z, yaw, art]) => { const c = __c; let back = 0, q = 0; for (const pit of [-0.3, 0, 0.4, 0.9]) { c.place(mode, x, z, yaw, art); c.frame(1 / 60); c.st.cam.orbit(0, pit - c.st.cam.pitch); for (let i = 0; i < 190; i++) { c.st.cam.touching = true; c.st.cam.orbit(-Math.PI / 90 * Math.min(1, i / 15), 0); c.frame(1 / 60); if (i % 5 === 0) { q++; back += c.back() ? 1 : 0; } } } return [q, back]; }, [mode, x, z, yaw, art]);
    check(name, !n[1], `${n[0]} poses, ${n[1]} vendo o lado de dentro`);
  }
  const foto = async (name, mode, x, z, yaw, art, dy, pit) => { await p.evaluate(([mode, x, z, yaw, art, dy, pit]) => { const c = __c; c.place(mode, x, z, yaw, art); c.frame(1 / 60); for (let i = 0; i < 60; i++) { c.st.cam.orbit(-dy / 60, (pit - (c.p0 ??= c.st.cam.tune.pitch)) / 60); c.frame(1 / 60); } c.p0 = undefined; for (let i = 0; i < 60; i++) { c.st.touch.update(0); c.st.cam.idle = 0; c.frame(1 / 60); } c.draw(); }, [mode, x, z, yaw, art, dy, pit]); await p.screenshot({ path: join(out, name + '.png') }); };
  await foto('1-carreta-atras', 'carreta', 8, 8, 0.4, 0.2, 0, 0.36);
  await foto('2-carreta-lado', 'carreta', 8, 8, 0.4, 0.2, 1.5, 0.2);
  await foto('3-carreta-frente', 'carreta', 8, 8, 0.4, 0.2, 2.7, 0.12);
  await foto('4-carreta-muro', 'carreta', -29.23, 2.48, 1.87, 0, -1.5, 0.2);
  await foto('5-pe-corredor', 'pe', 0, 30, 0, 0, 0.5, 0.2);
  await foto('6-pe-tunel', 'pe', 29.5, 31, 0, 0, 0.3, 0.5);
  await foto('7-pe-arvore', 'pe', -22, -26.6, 0, 0, 0.5, 0.1);
  await foto('8-carreta-barranco', 'carreta', 57, 4, 0, 0, -1.4, 0.2);
  /* dedo de verdade */
  const cdp = await p.context().newCDPSession(p); const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }); const st = () => p.evaluate(() => ({ y: __c.st.cam.yaw, p: __c.st.cam.pitch, d: __c.st.cam.want })); const W = (v) => Math.atan2(Math.sin(v), Math.cos(v)); const wait = (ms) => p.waitForTimeout(ms);
  await p.evaluate(() => { __c.place('pe', 8, -6); __c.r.setSize(160, 74, false); __c.live(true); }); await wait(300);
  let a = await st(); await T('touchStart', [[400, 200]]); for (let i = 1; i <= 20; i++) { await T('touchMove', [[400 + i * 10, 200]]); await wait(16); } const m = await st(); await wait(120); const m2 = await st(); await T('touchMove', [[610, 200]]); await T('touchEnd', []); await wait(700); let e = await st();
  check('um dedo gira', Math.abs(W(m.y - a.y)) > 0.7 && Math.abs(W(m2.y - m.y)) < 0.12, `200 px = ${(W(a.y - m.y) * 57.3).toFixed(0)}°, parado com o dedo na tela muda ${(Math.abs(W(m2.y - m.y)) * 57.3).toFixed(1)}°`);
  // eventos feitos na página, no ritmo da tela (pelo depurador, a máquina cheia atrasa o soltar)
  const g = await p.evaluate(async () => { const cv = document.querySelector('canvas'); const raf = () => new Promise((r) => requestAnimationFrame(r)); const ev = (t, x) => cv.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, clientX: x, clientY: 200 })); const y = () => __c.st.cam.yaw; const a = y(); ev('pointerdown', 300); for (let i = 1; i <= 8; i++) { await raf(); ev('pointermove', 300 + i * 22); } ev('pointerup', 476); await raf(); await raf(); const b = y(); const R = [b]; for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 40)); R.push(y()); } return { a, b, R }; });
  const f0 = { y: g.b }; e = { y: g.R[35] }; const e2 = { y: g.R[40] };
  check('solta e desliza', Math.abs(W(e.y - f0.y)) > 0.03 && Math.abs(e2.y - e.y) < 0.004, `desliza ${(Math.abs(W(e.y - f0.y)) * 57.3).toFixed(0)}° e para`);
  a = await st(); await T('touchStart', [[300, 200], [500, 200]]); for (let i = 1; i <= 15; i++) { await T('touchMove', [[300 - i * 6, 200], [500 + i * 6, 200]]); await wait(16); } await T('touchEnd', []); await wait(400); e = await st();
  check('dois dedos abrindo aproximam', e.d < a.d * 0.7 && Math.abs(W(e.y - a.y)) < 0.05, `${a.d.toFixed(1)} → ${e.d.toFixed(1)} m, girou ${(Math.abs(W(e.y - a.y)) * 57.3).toFixed(1)}°`);
  a = await st(); for (const [x, y] of [[790, 335], [90, 50]]) { await T('touchStart', [[x, y]]); for (let i = 1; i <= 15; i++) { await T('touchMove', [[x - i * 12, y]]); await wait(16); } await T('touchEnd', []); await wait(200); } e = await st();
  check('arrastar a partir de botão e de painel não gira', Math.abs(W(e.y - a.y)) < 1e-6 && Math.abs(e.p - a.p) < 1e-6, `${(Math.abs(W(e.y - a.y)) * 57.3).toFixed(2)}°`);
} finally { await b.close(); sv.close(); }
process.exit(err ? 1 : 0);
