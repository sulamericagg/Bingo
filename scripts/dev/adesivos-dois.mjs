// Dois aparelhos no mesmo comboio, cada um com os seus adesivos: um tem que ver o do outro. node scripts/dev/adesivos-dois.mjs <pasta>
//   precisa do servidor do jogo ligado com BLOOP_API=http://127.0.0.1:8991 (URL=http://127.0.0.1:5452/) · NIVEL=1
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = process.argv[2];
mkdirSync(dir, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'adesivos-dois-'));
mkdirSync(join(tmp, 'web'));
writeFileSync(join(tmp, 'web/index.html'), '<!doctype html>');
await build({ entryPoints: ['src/3d/vehicle/skin/data.ts'], bundle: true, format: 'esm', platform: 'node', outfile: join(tmp, 'd.mjs'), logLevel: 'error' });
const { layer: l, writeSkin, toSize } = await import(join(tmp, 'd.mjs'));
const flap = (t, c, d, g) => writeSkin({ flap: 1, full: 1, s: { barro: [l('deg', { i: 0, c, d }), l('txt', { t, i: 1, c: 0, d: 7, e: 3, s: toSize(0.36) })], bauE: [l('tex', { i: g, c, d }), l('txt', { t, i: 1, c: 0, d: 7, e: 3, s: toSize(0.5) })], tampa: [l('adv', { i: g, s: toSize(0.6) })] } });
const LOOKS = [{ skin: flap('REI DA SUBIDA', 9, 17, 3) }, { chassis: 'bicudo', skin: flap('ESTRADA VELHA', 41, 37, 5) }];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const API = 8991, WEB = process.env.URL ?? 'http://127.0.0.1:5452/';
let bad = 0;
const ok = (n, c, x = '') => { if (!c) bad++; console.log(`${c ? '✓' : '✗'} ${n}${x ? ' — ' + x : ''}`); };
const kid = spawn('npx', ['wrangler', 'dev', '--local', '--port', String(API), '--ip', '127.0.0.1', '--assets', join(tmp, 'web'), '--persist-to', join(tmp, 'kv'), '--show-interactive-dev-session=false'], { stdio: 'ignore', detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
let b;
try {
  for (let i = 0; i < 160 && !(await fetch(`http://127.0.0.1:${API}/api/challenges`).then((r) => r.ok, () => false)); i++) await sleep(500);
  b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const open = async (i) => {
    const c = await b.newContext({ viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true, locale: 'pt-BR' });
    const p = await c.newPage();
    await p.addInitScript((q) => {
      localStorage.setItem('bo-quality', q);
      addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.ads-dbg,.ob-root,.bo-intro,.gfxc{display:none!important}'; document.head.appendChild(s); });
    }, process.env.NIVEL ?? '1');
    p.on('pageerror', (e) => (bad++, console.log('AB'[i], 'erro', e.stack?.slice(0, 500))));
    await p.goto(WEB + '?debug&intro=0');
    await p.waitForFunction(() => window.__bloop, null, { timeout: 120000 });
    await p.waitForTimeout(1500);
    await p.evaluate(() => { document.querySelectorAll('.ob-root').forEach((e) => e.remove()); void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === 'ouro')); });
    await p.waitForSelector('.ot-root .sm-play', { timeout: 240000 });
    await p.evaluate(() => document.querySelector('.ot-root .sm-play').click());
    await p.waitForFunction(() => window.__ouro?.stage === 'patio', null, { timeout: 240000 });
    await p.evaluate(([look, host]) => {
      const o = window.__ouro;
      o.gov.sample = () => {};
      Object.assign(o.sv.look, look);
      void o.online({ code: () => 'ADES7', direct: false, host });
    }, [LOOKS[i], i === 0]);
    await p.waitForFunction(() => window.__ouro.net && window.__ouro.stage === 'patio', null, { timeout: 120000 });
    return p;
  };
  const A = await open(0);
  const B = await open(1);
  const P = [A, B];
  for (const p of P) await p.waitForFunction(() => window.__ouro.net.looks.size === 1, null, { timeout: 60000 });
  for (const [i, p] of P.entries()) {
    const got = await p.evaluate(() => [...window.__ouro.net.looks.values()][0].skin);
    ok(`${'AB'[i]} recebeu o desenho do outro inteiro`, got === LOOKS[1 - i].skin, `${got.length} letras`);
  }
  await A.evaluate(() => { const o = window.__ouro; void o.take(window.__job ?? { id: 1, cargo: 'graos', from: 0, to: 1, km: 6, pay: 900, seed: 4242, sky: 'clear', hour: 14 }, 0); });
  for (const p of P) await p.waitForFunction(() => window.__ouro.drive?.mates && [...window.__ouro.drive.mates.all.values()].some((m) => m.pal?.root.visible), null, { timeout: 240000 });
  for (const [i, p] of P.entries()) {
    for (const [n, x, z, y] of [['tras', 2.6, -17.5, 2], ['lado', 13, -7, 2.6]]) {
      await p.evaluate(([x, z, y]) => {
        const d = window.__ouro.drive;
        const m = [...d.mates.all.values()][0];
        d.cam = () => {
          const r = m.pal.root;
          const c = d.camera;
          const at = r.localToWorld(r.position.clone().set(0, 1.5, x > 5 ? -5 : -8));
          c.position.copy(r.localToWorld(r.position.clone().set(x, y, z)));
          c.lookAt(at);
          c.fov = 50;
          c.updateProjectionMatrix();
        };
      }, [x, z, y]);
      await p.waitForTimeout(2500);
      await p.screenshot({ path: `${dir}/${'AB'[i]}-ve-${n}.jpg`, type: 'jpeg', quality: 92 });
    }
    ok(`${'AB'[i]} montou os adesivos no caminhão do outro`, await p.evaluate(() => { const m = [...window.__ouro.drive.mates.all.values()][0]; let n = 0; for (const g of [m.pal.root, m.cart.cart.root]) g.traverse((o) => o.name === 'adesivo' && n++); return n >= 3; }));
  }
} catch (e) {
  bad++;
  console.log('✗', e.message);
} finally {
  await b?.close();
  try { process.kill(-kid.pid); } catch { /* já saiu */ }
  rmSync(tmp, { recursive: true, force: true });
}
console.log(bad ? `${bad} falha(s)` : 'tudo certo');
process.exit(bad ? 1 : 0);
