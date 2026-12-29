// Fotografa a gente na vitrine (dev-gente.html). Uso, com o vite aberto numa porta livre:
//   QA_URL=http://127.0.0.1:5377/ node scripts/people/foto.mjs <saída.png> '<json: {look, o, face, pre, w, h, cols, shots:[[y,dist,giro,altura,fov]]}>'
import { writeFileSync } from 'node:fs';
import { chromium, URL } from '../qa/lib.mjs';
const [, , out, js] = process.argv;
const q = JSON.parse(js);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 900, height: 900 } });
p.on('console', (m) => { if (/error|warn/i.test(m.type()) && !/GPU stall|swiftshader/i.test(m.text())) console.log('[console]', m.text().slice(0, 900)); });
p.on('pageerror', (e) => console.log('[erro]', e.message, e.stack?.slice(0, 400)));
await p.goto(URL + 'dev-gente.html');
await p.waitForFunction(() => window.G, null, { timeout: 40000 });
const r = await p.evaluate(async (q) => {
  const G = window.G;
  const look = q.look ? { ...G.TIOZAO, ...q.look, traits: { ...(q.look.traitsOnly ? {} : G.TIOZAO.traits), ...(q.look.traits ?? {}) } } : G.TIOZAO;
  const info = q.cab ? await G.cabin(look, q.wheel, q.o) : await G.load(look, q.o ?? { size: 2048 });
  if (q.face) Object.assign(G.who().face, q.face);
  if (q.pre) await (0, eval)(`(async () => { ${q.pre} })()`);
  const w = q.w ?? 600, h = q.h ?? 750, n = q.cols ?? 3;
  const W = document.createElement('canvas');
  W.width = w * Math.min(n, q.shots.length);
  W.height = h * Math.ceil(q.shots.length / n);
  const x = W.getContext('2d');
  const calls = [];
  for (let i = 0; i < q.shots.length; i++) {
    const s = q.shots[i];
    if (s[5]) { const v = await (0, eval)(`(async () => { return ${s[5]} })()`); if (v !== undefined && typeof v !== "object" || q.cab) calls.push(v); }
    calls.push(q.cab ? G.cabShot(w, h, s[0], s[4] ?? 62, s[1] ?? 0) : G.shot(w, h, s[0], s[1], s[2], s[3] ?? 0, s[4] ?? 24));
    x.drawImage(G.R.domElement, (i % n) * w, Math.floor(i / n) * h);
  }
  return { info, calls, url: W.toDataURL('image/png') };
}, q);
writeFileSync(out, Buffer.from(r.url.split(',')[1], 'base64'));
console.log(JSON.stringify(r.info), JSON.stringify(r.calls));
await b.close();
