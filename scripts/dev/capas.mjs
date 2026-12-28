// CAPAS: foto de dentro de cada jogo, sem botões, para o lobby. Sai em public/capas/<id>.webp (960×540).
//   QA_URL=... node scripts/dev/capas.mjs <pasta> [ids]   → tira 3 fotos por jogo (<id>-1..3.jpg) para escolher com o olho
//   node scripts/dev/capas.mjs usar <pasta> <id>=<n> ...  → converte as escolhidas
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import * as q from '../qa/lib.mjs';
const START = '^(jogar|continuar|começar|voar|novo jogo|3d|ok|pular|embarcar)';
const [a, b, ...rest] = process.argv.slice(2);
if (a === 'usar') {
  mkdirSync('public/capas', { recursive: true });
  for (const p of rest) { const [id, n] = p.split('='); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${b}/${id}-${n}.jpg`, '-vf', 'scale=960:540', '-c:v', 'libwebp', '-quality', '80', `public/capas/${id}.webp`]); }
  process.exit(0);
}
mkdirSync(a, { recursive: true });
const only = b?.split(',');
const limpa = () => {
  const host = document.querySelector('#game-host .gh-root') || document.body;
  document.getElementById('capa-limpa')?.remove();
  const s = document.createElement('style');
  s.id = 'capa-limpa';
  s.textContent = 'body.capa *:not(canvas):not(.tem-canvas){visibility:hidden!important} body.capa canvas:not(.capa-fora){visibility:visible!important}';
  document.head.append(s);
  // só telas grandes: miniaturas de item e mapa somem
  for (const c of host.querySelectorAll('canvas')) c.classList.toggle('capa-fora', c.getBoundingClientRect().width < innerWidth * 0.6);
  document.body.classList.add('capa');
};
await q.ensureBaseState();
const { page, ctx } = await q.open('pixel');
await q.waitHub(page);
await page.setViewportSize({ width: 960, height: 540 });
const ids = (await page.evaluate(() => window.__bloop.listGames().map((g) => g.id))).filter((id) => !only || only.includes(id));
for (const id of ids) {
  try {
    await page.evaluate((id) => { try { localStorage.setItem('bloop-intro-' + id, '1'); } catch { /* ok */ } void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === id)); }, id);
    for (let k = 0; k < 40 && (await page.$('.gh-loading, .i3-root')); k++) { if (k === 6) await page.touchscreen.tap(30, 30).catch(() => {}); await page.waitForTimeout(400); }
    for (let k = 0; k < 6; k++) {
      const hit = await page.evaluate((re) => { const b = [...document.querySelectorAll('#game-host button, #game-host [role=button]')].find((b) => b.getBoundingClientRect().width > 4 && new RegExp(re, 'i').test((b.textContent || b.getAttribute('aria-label') || '').trim())); b?.click(); return !!b; }, START);
      await page.waitForTimeout(hit ? 2200 : 700);
    }
    for (let n = 1; n <= 3; n++) {
      await page.waitForTimeout(1500);
      await page.evaluate(limpa);
      await page.screenshot({ path: `${a}/${id}-${n}.jpg`, type: 'jpeg', quality: 92 });
      await page.evaluate(() => document.body.classList.remove('capa'));
      await page.mouse.move(560, 220); await page.mouse.down(); await page.mouse.move(560 - 170, 215, { steps: 8 }); await page.mouse.up();
    }
    console.log('✓', id);
  } catch (e) { console.log('✗', id, String(e).slice(0, 140)); }
  await page.evaluate(() => window.__bloop.closeHost()).catch(() => {});
}
await ctx.close(); await q.closeBrowser();
