// Foto de uma página de teste: node scripts/dev/foto.mjs <saida.png> <url> [largura] [altura]
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
let pw;
try { pw = req('playwright'); } catch { pw = req(process.env.PW ?? '/opt/node22/lib/node_modules/playwright'); }
const [out, url, w = 1280, h = 720] = process.argv.slice(2);
const b = await pw.chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('pageerror', (e) => console.log('ERRO', e.message));
p.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()));
await p.goto(url, { waitUntil: 'load' });
await p.waitForFunction(() => document.title === 'ready', null, { timeout: 90000 }).catch(() => console.log('sem ready'));
await p.waitForTimeout(300);
await p.screenshot({ path: out });
await b.close();
