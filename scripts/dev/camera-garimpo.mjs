// Câmera comum na ESTRADA do Garimpo: node scripts/dev/camera-garimpo.mjs <pasta> [porta] (abre e fecha o próprio servidor)
//   gira 360° no pátio, posto, cidade, ponte, curva e mata: raio contra as peças de verdade e chão exato; dedo de verdade; fotos
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '../qa/lib.mjs';
const out = process.argv[2]; const port = process.argv[3] ?? '5467'; mkdirSync(out, { recursive: true });
const sv = spawn('node_modules/.bin/vite', ['--port', port, '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore' });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let err = 0; const check = (n, ok, x) => { console.log(`${ok ? 'ok  ' : 'ERRO'} ${n} ${x}`); if (!ok) err++; };
try {
  const p = await (await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, locale: 'pt-BR' })).newPage();
  p.on('pageerror', (e) => { err++; console.log('erro', (e.stack ?? e.message).slice(0, 500)); });
  await p.addInitScript(() => { localStorage.setItem('bo-quality', '1'); });
  const U = `http://127.0.0.1:${port}/scripts/dev/garimpo.html?debug`;
  for (let i = 0; i < 60; i++) if (await p.goto(U, { timeout: 90000 }).then(() => 1, () => 0)) break; else await new Promise((r) => setTimeout(r, 500));
  await p.waitForTimeout(3000); await p.screenshot({ path: join(out, 'inicio.png') });
  await p.waitForSelector('[data-new="0"]', { timeout: 90000 }); await p.click('[data-new="0"]'); await p.waitForSelector('[data-start]'); await p.click('[data-start]');
  await p.waitForFunction(() => window.__garimpo?.sv && window.__garimpo.hud, null, { timeout: 120000 });
  for (let i = 0; i < 80 && (await p.evaluate(() => { const g = window.__garimpo; if (g.introOn && g.cineMod) g.cineMod.skipIntro(); return g.introOn; })); i++) await p.waitForTimeout(300);
  const start = (coupled) => p.evaluate((coupled) => {
    const g = window.__garimpo; g.rp.debug.hour(10); g.rp.debug.sky('clear'); const hw = g.rp.debug.haul(3, 2, 2000, coupled ? 900 : 0, coupled, true); hw.setWork(false);
    // o teste manda nos quadros
    const f = hw.frame.bind(hw); hw.frame = () => {}; const H = (window.__h = { hw, f });
    const T = hw.camera.constructor && hw.scene; let list = [];
    H.near = () => { list = []; const c = hw.orbit; const pool = []; hw.scene.traverseVisible((o) => { if (o.isMesh && !o.isInstancedMesh && !Array.isArray(o.material) && !o.material.transparent && o.geometry.attributes.position && o.geometry.attributes.position.count < 60000) pool.push(o); }); for (const o of pool) { o.geometry.boundingSphere ?? o.geometry.computeBoundingSphere(); const s = o.geometry.boundingSphere; const q = s.center.clone().applyMatrix4(o.matrixWorld); if (s.radius < 25 && Math.hypot(q.x - c.px, q.z - c.pz) < 45 + s.radius) list.push(o); } return list.length; };
    // dentro de uma peça: a câmera cai na caixa dela E o raio para os 6 lados bate primeiro no avesso
    const V = hw.camera.position.constructor; const M = hw.camera.matrixWorld.constructor; const iv = new M();
    H.inside = () => { const P = hw.camera.position; for (const o of list) { iv.copy(o.matrixWorld).invert(); const q = P.clone().applyMatrix4(iv); if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); if (!o.geometry.boundingBox.containsPoint(q)) continue; let n = 0; const pos = o.geometry.attributes.position, ix = o.geometry.index; const D = [new V(1, .01, .02), new V(-1, .02, .01), new V(.01, 1, .02), new V(.02, .01, 1), new V(.01, .02, -1)]; for (const d of D) { let best = 1e9, back = false; const A = new V(), B = new V(), C = new V(), e1 = new V(), e2 = new V(), h = new V(), s = new V(), k = new V(); const N = (ix ? ix.count : pos.count) / 3; for (let i = 0; i < N; i++) { const a = ix ? ix.getX(i * 3) : i * 3, b = ix ? ix.getX(i * 3 + 1) : i * 3 + 1, c = ix ? ix.getX(i * 3 + 2) : i * 3 + 2; A.fromBufferAttribute(pos, a); B.fromBufferAttribute(pos, b); C.fromBufferAttribute(pos, c); e1.subVectors(B, A); e2.subVectors(C, A); h.crossVectors(d, e2); const det = e1.dot(h); if (Math.abs(det) < 1e-9) continue; s.subVectors(q, A); const u = s.dot(h) / det; if (u < 0 || u > 1) continue; k.crossVectors(s, e1); const v = d.dot(k) / det; if (v < 0 || u + v > 1) continue; const t = e2.dot(k) / det; if (t > 1e-4 && t < best) { best = t; back = det < 0; } } if (back) n++; } if (n >= 4) return true; } return false; };
    H.under = () => { const P = hw.camera.position, r = hw.road, pr = { s: 0, lat: 0 }, o = [0, 0, 0, 0, 0]; r.project(P.x, P.z, hw.rig.s, pr); r.sample(pr.s, o); return P.y - r.ground(pr.s, pr.lat, o[1]); };
    H.tree = () => { const P = hw.camera.position; for (const t of hw.land.green.mata.trunks) if (Math.hypot(t.x - P.x, t.z - P.z) < t.r && P.y > t.y && P.y < t.y + t.h) return true; return false; };
    H.draw = () => { hw.render(g.P?.r ?? g.r, innerWidth, innerHeight); };
  }, coupled);
  await start(true); await p.waitForTimeout(1500);
  const spots = await p.evaluate(() => { const r = __h.hw.road; const o = [0, 0, 0, 0, 0]; let cs = 400, ck = 0; for (let s = 300; s < r.L - 400; s += 10) { r.sample(s, o); if (Math.abs(o[4]) > ck && !r.stopAt(s, 150)) { ck = Math.abs(o[4]); cs = s; } } const st = (k) => r.stops.find((q) => q.kind === k)?.s; return { curva: cs, posto: st('station'), parada: st('rest'), cidade: st('town'), destino: st('dest'), ponte: r.bridges[0] && (r.bridges[0].s0 + r.bridges[0].s1) / 2, patio: -40 }; });
  for (const [n, s] of Object.entries(spots)) {
    if (s === undefined || s === null) { console.log('—    ', n, 'não existe nesta estrada'); continue; }
    const r = await p.evaluate((s) => { const { hw, f } = __h; hw.rig.placeAt(s, -1.9); hw.rig.v = 0; hw.stream(true); f(1 / 60, true); hw.orbit.snap(); f(1 / 60, true); const N = __h.near(); const c = hw.orbit; let q = 0, ins = 0, und = 9, tr = 0, jump = 0, ms = 0, prev = 0; for (const pit of [-0.05, 0.36, 0.8]) for (const z of [1, 2.2]) { c.zoomK = Math.log(z); for (let i = 0; i < 185; i++) { hw.touch.look.pid = -1; const u = hw.touch.update; hw.touch.update = () => {}; c.touching = true; c.orbit(-Math.PI / 90, i ? 0 : pit - c.pit.x); const t = performance.now(); f(1 / 60, true); ms += performance.now() - t; hw.touch.update = u; if (i) jump = Math.max(jump, Math.abs(c.len - prev)); prev = c.len; q++; und = Math.min(und, __h.under()); if (__h.tree()) tr++; if (i % 4 === 0 && __h.inside()) ins++; } } c.zoomK = 0; return { q, N, ins, und, tr, jump, ms: ms / q }; }, s);
    check(n.padEnd(8), !r.ins && !r.tr && r.und > 0.1, `${r.q} quadros, ${r.N} peças perto, dentro de peça ${r.ins}, em tronco ${r.tr}, menor altura do chão ${r.und.toFixed(2)} m, maior mudança do braço num quadro ${r.jump.toFixed(2)} m, quadro (sem desenho) ${r.ms.toFixed(2)} ms`);
  }
  const foto = async (name, s, dy, pit, mode = 0, zoom = 1) => { await p.evaluate(([s, dy, pit, mode, zoom]) => { const { hw, f } = __h; if (s !== null) { hw.rig.placeAt(s, -1.9); hw.stream(true); } hw.camMode = mode; hw.orbit.zoomK = Math.log(zoom); f(1 / 60, true); hw.orbit.snap(); f(1 / 60, true); const u = hw.touch.update; hw.touch.update = () => {}; hw.orbit.touching = true; for (let i = 0; i < 60; i++) { hw.orbit.orbit(-dy / 60, (pit - 0.36) / 60); f(1 / 60, true); } for (let i = 0; i < 50; i++) f(1 / 60, true); hw.touch.update = u; hw.orbit.touching = false; }, [s, dy, pit, mode, zoom]); await p.waitForTimeout(2500); await p.screenshot({ path: join(out, name + '.png') }); };
  await foto('g1-atras', spots.curva, 0, 0.36); await foto('g2-lado', spots.curva, 1.5, 0.2); await foto('g3-frente', spots.curva, 2.7, 0.15); await foto('g4-longe', spots.curva, 0, 0.36, 1);
  await foto('g5-posto', spots.posto ?? spots.destino, -1.6, 0.1); await foto('g6-ponte', spots.ponte ?? 700, 1.2, 0.05); await foto('g7-destino', spots.destino, 1.6, 0.1);
  // dedo de verdade
  const cdp = await p.context().newCDPSession(p); const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
  await p.evaluate(() => { const { hw, f } = __h; hw.camMode = 0; hw.orbit.zoomK = 0; hw.rig.v = 0; hw.orbit.snap(); hw.render = () => {}; hw.frame = () => f(1 / 60, true); });
  const y = () => p.evaluate(() => [__h.hw.orbit.off.x, __h.hw.wheel.tgt]); const drag = async (a, c) => { await T('touchStart', [a]); for (let i = 1; i <= 8; i++) { await T('touchMove', [[a[0] + ((c[0] - a[0]) * i) / 8, a[1] + ((c[1] - a[1]) * i) / 8]]); await p.waitForTimeout(40); } const r = await y(); await T('touchEnd', []); await p.waitForTimeout(900); return r; };
  let a = await y(); let e = await drag([520, 150], [660, 150]); check('dedo na cena gira', Math.abs(e[0] - a[0]) > 0.4 && Math.abs(e[1]) < 0.01, `${(((e[0] - a[0]) * 180) / Math.PI).toFixed(0)}°, volante ${e[1].toFixed(2)}`);
  a = await y(); e = await drag([110, 300], [190, 300]); check('dedo no volante só vira o volante', Math.abs(e[0] - a[0]) < 0.02 && Math.abs(e[1]) > 0.3, `câmera ${(((e[0] - a[0]) * 180) / Math.PI).toFixed(1)}°, volante ${e[1].toFixed(2)}`);
  const gas = await p.evaluate(() => { const r = document.querySelector('.hw-gas').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); a = await y(); e = await drag(gas, [gas[0] - 160, gas[1] - 60]); check('dedo que sai do acelerador não gira', Math.abs(e[0] - a[0]) < 0.02, `${(((e[0] - a[0]) * 180) / Math.PI).toFixed(1)}°`);
  // engate: conjunto separado, a câmera fica do lado do pino
  await start(false); await p.waitForTimeout(500); await foto('g8-engate', null, 0, 0.36);
  if (process.argv.includes('pe')) { /* reservado */ }
} finally { await b.close(); sv.kill(); }
console.log(err ? `${err} erro(s)` : 'tudo certo'); process.exit(err ? 1 : 0);
