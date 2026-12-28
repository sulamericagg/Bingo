// Prints da vitrine da natureza. Uso: node scripts/dev/natureza-shots.mjs <pasta> <lista.json> [porta]
// lista: [{ q: 'tier=3&w=1280&h=720', shots: [['nome', 'one', 'mango', 'olhos', 0]] }]  (cada print sai sozinho em JPG)
// VITE_CFG = config alternativa do vite (para ler o caminhão de outra pasta)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [, , dir, list, port = '5397'] = process.argv;
mkdirSync(dir, { recursive: true });
const args = ['vite', '--port', port, '--host', '127.0.0.1', '--strictPort'];
if (process.env.VITE_CFG) args.push('--config', process.env.VITE_CFG);
const sv = spawn('npx', args, { stdio: 'ignore', detached: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  for (const g of JSON.parse(readFileSync(list, 'utf8'))) {
    const p = await b.newPage({ viewport: { width: g.vw ?? 1280, height: g.vh ?? 720 } });
    p.on('pageerror', (e) => console.log('erro', e.message.slice(0, 400)));
    p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/swiftshader|GPU stall/i.test(m.text()) && console.log(m.type(), m.text().slice(0, 700)));
    for (let i = 0; i < 40; i++) { try { await p.goto(`http://127.0.0.1:${port}/scripts/dev/natureza.html?${g.q}`); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
    await p.waitForFunction(() => window.__n, null, { timeout: 90000 });
    for (const [name, fn, ...a] of g.shots) {
      const t0 = Date.now();
      const r = await p.evaluate(async ([fn, a]) => { try { return (await window.__n[fn](...a)) ?? {}; } catch (e) { return { err: String(e.stack ?? e) }; } }, [fn, a]);
      console.log(name, JSON.stringify(r), Date.now() - t0 + 'ms');
      if (name.startsWith('_')) continue;
      if (fn === 'atlas') { await p.screenshot({ path: `${dir}/${name}.png` }); continue; }
      const u = await p.evaluate(() => document.querySelector('canvas').toDataURL('image/jpeg', 0.93));
      writeFileSync(`${dir}/${name}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
    }
    await p.close();
  }
} finally {
  await b.close();
  try { process.kill(-sv.pid); } catch {}
}
