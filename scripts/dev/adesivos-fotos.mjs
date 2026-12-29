// Fotos dos adesivos sem abrir o jogo. node scripts/dev/adesivos-fotos.mjs <pasta> nome@js …   (js recebe a = window.__a e devolve um canvas ou dados)
//   URL=http://127.0.0.1:5452/ (servidor já ligado) · LEVE=1 malha leve
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir, ...vs] = process.argv;
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  p.on('pageerror', (e) => console.log('erro', e.stack?.slice(0, 700)));
  p.on('console', (m) => (m.type() === 'error' || /THREE/.test(m.text())) && !/WebSocket|vite/.test(m.text()) && console.log(m.text().slice(0, 1500)));
  await p.goto((process.env.URL ?? 'http://127.0.0.1:5452/') + 'scripts/dev/adesivos.html' + (process.env.LEVE ? '?leve=1' : ''));
  await p.waitForFunction(() => window.__a, null, { timeout: 120000 });
  for (const v of vs) {
    const i = v.indexOf('@');
    const name = v.slice(0, i);
    const r = await p.evaluate(async (js) => { const q = await new Function('a', `return (async()=>{${js}})()`)(window.__a); return q instanceof HTMLCanvasElement ? { u: q.toDataURL('image/jpeg', 0.93) } : { d: q }; }, v.slice(i + 1));
    if (r.u) writeFileSync(`${dir}/${name}.jpg`, Buffer.from(r.u.split(',')[1], 'base64'));
    console.log(name, r.d === undefined ? 'ok' : JSON.stringify(r.d));
  }
} finally {
  await b.close();
}
