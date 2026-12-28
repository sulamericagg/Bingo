// Fotos da Grande Viagem (viagem/) na página leve.
//   node scripts/dev/viagem-shots.mjs <pasta> [cena ...]    NIVEL=0..3 VISTA=844x390 HORA=9.5 CEU=clear|rain
//   cena = nome:js  → o js roda com j (Journey), v (JourneyView), go(segundos, fn?) = simula com os quadros da tela, cam(x,y,z,tx,ty,tz)
//   atalhos: fora@s  longe@s  cab@s
import { build } from 'esbuild';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , out, ...scenes] = process.argv;
const tier = process.env.NIVEL ?? '2';
const [W, H] = (process.env.VISTA ?? '844x390').split('x').map(Number);
mkdirSync(out, { recursive: true });
const dir = mkdtempSync(join(tmpdir(), 'viagem-'));
await build({ entryPoints: ['scripts/dev/viagem.ts'], bundle: true, format: 'esm', outdir: dir, define: { 'import.meta.env.DEV': 'true', 'import.meta.env.BASE_URL': '"/"', 'import.meta.env': '{}' }, loader: { '.png': 'dataurl', '.svg': 'dataurl', '.woff2': 'dataurl', '.woff': 'dataurl', '.ogg': 'dataurl', '.mp3': 'dataurl', '.webp': 'dataurl' }, logLevel: 'error', external: ['/fonts/*'] });
writeFileSync(join(dir, 'index.html'), '<!doctype html><meta charset=utf-8><style>html,body{margin:0;height:100%;background:#1b120c;overflow:hidden}#app{position:fixed;inset:0}</style><link rel=stylesheet href=viagem.css><div id=app></div><script type=module src=viagem.js></script>');
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const sv = createServer((q, r) => { const f = join(dir, q.url.split('?')[0].replace(/^\/$/, '/index.html')); if (!f.startsWith(dir) || !existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[f.split('.').pop()] ?? 'application/octet-stream' }); r.end(readFileSync(f)); });
await new Promise((ok) => sv.listen(0, '127.0.0.1', ok));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;
try {
  const p = await (await b.newContext({ viewport: { width: W, height: H }, locale: 'pt-BR' })).newPage(); p.setDefaultTimeout(240000);
  p.on('pageerror', (e) => { bad++; console.log('erro', (e.stack ?? e.message).slice(0, 600)); });
  p.on('console', (m) => m.type() === 'error' && !/Failed to load|net::|status of/.test(m.text()) && console.log('console', m.text().slice(0, 1500)));
  await p.goto(`http://127.0.0.1:${sv.address().port}/?n=${tier}&h=${process.env.HORA ?? 9.5}&c=${process.env.CEU ?? 'clear'}&b=${process.env.BOT ?? ''}`);
  await p.waitForFunction(() => window.__v, null, { timeout: 200000 });
  console.log('montou em', await p.evaluate(() => window.__ms), 'ms');
  let n = 0;
  for (const sc of scenes) {
    const [name, js] = sc.includes(':') ? [sc.slice(0, sc.indexOf(':')), sc.slice(sc.indexOf(':') + 1)] : [sc, ''];
    const r = await p.evaluate(([name, js]) => {
      const j = window.__j, v = window.__v, DT = window.__DT;
      const go = (secs, fn) => { for (let t = 0; t < secs; t += DT) { if (fn && fn(t) === true) break; j.step(DT); if (((t / DT) | 0) % 6 === 0) v.frame(DT * 6, false); } };
      const cam = (x, y, z, tx, ty, tz) => { v.fix = [new THREE.Vector3(x, y, z), new THREE.Vector3(tx, ty, tz)]; };
      const drive = () => { const S = j.semi, g = j.goal; j.ctl.steer = Math.max(-1, Math.min(1, -Math.atan2(Math.sin(Math.atan2(g.x - S.pos.x, g.z - S.pos.z) - S.yaw()), Math.cos(Math.atan2(g.x - S.pos.x, g.z - S.pos.z) - S.yaw())) * 1.7)); j.ctl.gas = 1; };
      const [k, at] = name.split('@');
      v.fix = null;
      if (at) { j.placeTrain(+at); v.camMode = k === 'cab' ? 2 : k === 'longe' ? 1 : 0; v.snap(); go(2.5, drive); }
      if (js) new Function('j', 'v', 'go', 'cam', 'drive', 'DT', js)(j, v, go, cam, drive, DT);
      v.frame(1e-3, false); if (!js || at) v.snap();
      v.land.update(v.camera.position, Infinity, 1e6 + performance.now());
      for (let i = 0; i < 2; i++) v.render(innerWidth, innerHeight);
      const t1 = performance.now(); for (let i = 0; i < 20; i++) j.step(DT); const sim = (performance.now() - t1) / 20;
      const t2 = performance.now(); for (let i = 0; i < 10; i++) v.frame(1 / 60, false); const fr = (performance.now() - t2) / 10;
      const st = v.atmos.env.stats(); return { s: Math.round(j.s), seat: j.seat, calls: st.calls, tris: st.triangles, pedacos: v.land.stats().tiles, passo: +sim.toFixed(2), quadro: +fr.toFixed(1), ev: (window.__ev ?? []).splice(0).join(',') };
    }, [name, js]);
    const f = `${out}/${String(n++).padStart(2, '0')}-${name.replace(/[^a-z0-9]/gi, '_').slice(0, 24)}-n${tier}.png`;
    await p.screenshot({ path: f });
    console.log(f, JSON.stringify(r));
  }
} finally {
  await b.close(); sv.close();
}
process.exit(bad ? 1 : 0);
