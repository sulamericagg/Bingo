// Fotos da estrada das viagens (haul/) em qualquer ponto, de dentro e de fora da cabine.
//   node scripts/dev/estrada-shots.mjs <pasta> [cena ...]     NIVEL=0..3  VISTA=844x390  HORA=9.5  CEU=clear|cloudy|rain  DEST=0..3
//   cena = cab@1200 · fora@900 · alto@700 · lado@700 · chao@700 · ponte@0 (nº da ponte) · pontelonge@0 · parada@0 · carro@600 · livre@s@ds,lado,alt,ds2,lado2,alt2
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
const dir = mkdtempSync(join(tmpdir(), 'estrada-'));
await build({ entryPoints: ['scripts/dev/estrada.ts'], bundle: true, format: 'esm', outdir: dir, define: { 'import.meta.env.DEV': 'true', 'import.meta.env.BASE_URL': '"/"', 'import.meta.env': '{}' }, loader: { '.png': 'dataurl', '.svg': 'dataurl', '.woff2': 'dataurl', '.woff': 'dataurl', '.ogg': 'dataurl', '.mp3': 'dataurl', '.webp': 'dataurl' }, logLevel: 'error', external: ['/fonts/*'] });
writeFileSync(join(dir, 'index.html'), '<!doctype html><meta charset=utf-8><style>html,body{margin:0;height:100%;background:#1b120c;overflow:hidden}#app{position:fixed;inset:0}</style><link rel=stylesheet href=estrada.css><div id=app></div><script type=module src=estrada.js></script>');
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const sv = createServer((q, r) => { const f = join(dir, q.url.split('?')[0].replace(/^\/$/, '/index.html')); if (!f.startsWith(dir) || !existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[f.split('.').pop()] ?? 'application/octet-stream' }); r.end(readFileSync(f)); });
await new Promise((ok) => sv.listen(0, '127.0.0.1', ok));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;
try {
  const p = await (await b.newContext({ viewport: { width: W, height: H }, locale: 'pt-BR' })).newPage(); p.setDefaultTimeout(240000);
  p.on('pageerror', (e) => { bad++; console.log('erro', (e.stack ?? e.message).slice(0, 600)); });
  p.on('console', (m) => m.type() === 'error' && !/Failed to load|net::|status of/.test(m.text()) && console.log('console', m.text().slice(0, 1200)));
  await p.goto(`http://127.0.0.1:${sv.address().port}/?n=${tier}&h=${process.env.HORA ?? 9.5}&c=${process.env.CEU ?? 'clear'}&d=${process.env.DEST ?? 1}&job=${process.env.JOB ?? 'gold'}&combo=${process.env.COMBO ?? 0}&eng=${process.env.ENG ?? ''}&seed=${process.env.SEED ?? 12345}`);
  await p.waitForFunction(() => window.__hw, null, { timeout: 200000 });
  console.log('montou em', await p.evaluate(() => window.__ms), 'ms');
  if (process.env.EVAL) console.log('eval', JSON.stringify(await p.evaluate(process.env.EVAL)));
  let n = 0;
  for (const sc of scenes) {
    const r = await p.evaluate((sc) => {
      const h = window.__hw; const [k, at] = sc.split('@');
      const rd = h.road; let s = at === 'RAMPA' ? rd.ramps[0].s : k === 'engate' ? h.rig.s : +(at ?? 0);
      if (k.startsWith('ponte')) { const br = rd.bridges[+(at ?? 0)]; s = k === 'pontelonge' ? br.s0 - 70 : (br.s0 + br.s1) / 2; }
      if (k.startsWith('partida')) { h.trip.yard = false; s = +(at ?? -60); } if (k.startsWith('chegada')) s = rd.L + +(at ?? -70);
      if (k.startsWith('parada') || k === 'posto') s = rd.stops[+(at ?? 0)].s - 45;
      h.__f0 ??= h.cameraStep; h.cameraStep = h.__f0;
      if (k !== 'engate') h.rig.placeAt(s, -1.9); h.camMode = k.startsWith('cab') || k.endsWith('cab') || k === 'pontelonge' || k === 'parada' ? 2 : 0; if (k !== 'engate') h.rig.v = 17;
      const tb = performance.now(); h.stream(true); const ms = performance.now() - tb;
      h.cars.forEach((c, i) => { c.s = s + 38 + i * 85; });
      for (let i = 0; i < 8; i++) { h.rig.v = k === 'engate' ? 0 : 17; h.frame(1 / 60, false); }
      const o = [0, 0, 0, 0, 0];
      const cam = (S, lat, y, S2, lat2, y2) => { h.cameraStep = function () { rd.sample(S, o); const c = h.camera.position.set(o[0] + Math.cos(o[3]) * lat, rd.terrain(S, lat, o[1]) + y, o[2] - Math.sin(o[3]) * lat); h.camPos.copy(c); rd.sample(S2, o); h.camera.lookAt(o[0] + Math.cos(o[3]) * lat2, o[1] + y2, o[2] - Math.sin(o[3]) * lat2); }; };
      if (k === 'fora' || k === 'partida' || k === 'chegada') h.snapCam();
      if (k === 'alto') cam(s - 60, 26, 22, s + 60, -4, 0);
      if (k === 'lado') cam(s + 26, 13, 2.2, s, -2, 1.6);
      if (k === 'chao') cam(s + 14, -9.5, 0.9, s + 40, -4, 0.2);
      if (k === 'ponte') cam(s - 20, 44, 3, s + 6, 0, -2);
      if (k === 'paradafora') cam(s + 10, -14 * rd.stops[+at].side, 5, s + 45, 16 * rd.stops[+at].side, 1);
      if (k === "carro") { h.cars.forEach((c, i) => { c.s = s + 22 + i * 7.5; }); cam(s + 15, -1.2, 1.7, s + 34, 1.4, 0.7); }
      if (k === 'posto') { const q = rd.stops[+at], S = q.s; cam(S - 24, -2 * q.side, 3.2, S + 2, 15 * q.side, 2.2); }
      if (k === 'engate') { h.cars.forEach((c) => (c.s = 300)); }
      if (k === 'livre') { const v = sc.split('@')[2].split(',').map(Number); cam(s + v[0], v[1], v[2], s + v[3], v[4], v[5]); }
      h.frame(1e-4, k === 'carro');
      for (let i = 0; i < 2; i++) h.render(window.__r, innerWidth, innerHeight);
      const t1 = performance.now(); h.frame(1 / 60, false); const cpu = performance.now() - t1;
      const st = h.atmos.env.stats(); return { sombras: h.land.green.blobs.mesh.count, troncos: h.land.green.mata.trunks.length, veic: h.shade.mesh.count, s: Math.round(s), calls: st.calls, tris: st.triangles, montar: Math.round(ms), quadro: +cpu.toFixed(1) };
    }, sc);
    const f = `${out}/${String(n++).padStart(2, '0')}-${sc.replace(/[^a-z0-9]/gi, '_').slice(0, 24)}-n${tier}.png`;
    await p.screenshot({ path: f });
    console.log(f, JSON.stringify(r));
  }
} finally {
  await b.close(); sv.close();
}
process.exit(bad ? 1 : 0);
