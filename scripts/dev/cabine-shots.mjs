// node scripts/dev/cabine-shots.mjs <pasta> [url]   fotos da cabine (reto, cada lado, dia e noite) e o recorte ampliado do volante e do navegador
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir, url = 'http://127.0.0.1:5398/'] = process.argv;
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 2 });
p.on('pageerror', (e) => console.log('erro', e.message));
await p.goto(url + 'dev-cabine.html');
await p.waitForFunction(() => window.__cab, null, { timeout: 60000 });
await p.waitForTimeout(500);
for (const [n, st, night] of [['reto', 0, false], ['direita-40', 0.12, false], ['direita-90', 0.26, false], ['esquerda-90', -0.26, false], ['esquerda-tudo', -1, false], ['noite', 0, true]]) {
  await p.evaluate(([st, night]) => { window.__cab(0, night, 60); window.__cab(st, night, 90, 0); }, [st, night]);
  await p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 90 });
}
// recortes ampliados
const z = await b.newPage({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 4 });
await z.goto(url + 'dev-cabine.html');
await z.waitForFunction(() => window.__cab, null, { timeout: 60000 });
for (const [n, st, night] of [['zoom-reto', 0, false], ['zoom-direita', 0.12, false], ['zoom-noite', 0, true]]) {
  await z.evaluate(([st, night]) => { window.__cab(0, night, 10); window.__cab(st, night, 30, 0); }, [st, night]);
  await z.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 90, clip: { x: 335, y: 212, width: 390, height: 200 } });
}
await b.close();
