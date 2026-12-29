// MUNDO: pular, agachar e o resto do HUD não se encostam — em pé, deitado e tablet, com área do sistema,
// nos dois esquemas de toque, por faixa de idade e canhoto.   QA_URL=... node scripts/qa/mundo-botoes.mjs [pasta]
import { chromium, SHOTS, URL as BASE } from './lib.mjs';
const out = process.argv[2] ?? SHOTS;
const VIEWS = [
  { n: 'deitado', w: 915, h: 412, i: { top: 0, left: 36, right: 48, bottom: 0 } },
  { n: 'pequeno', w: 740, h: 360, i: { top: 0, left: 0, right: 0, bottom: 0 } },
  { n: 'em-pe', w: 412, h: 915, i: { top: 36, left: 0, right: 0, bottom: 48 } },
  { n: 'em-pe-estreito', w: 360, h: 740, i: { top: 24, left: 0, right: 0, bottom: 48 } },
  { n: 'tablet', w: 1280, h: 800, i: { top: 24, left: 0, right: 0, bottom: 48 } },
];
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;
const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
for (const scheme of ['tap', 'btn'])
  for (const [age, lefty] of [['a5', false], ['', false], ['adult', true]]) {
    await page.goto(BASE + 'scripts/dev/mundo.html?showcase=1');
    await page.evaluate(([s, a, l]) => { localStorage.setItem('bw-mundo-touch', JSON.stringify({ scheme: s })); localStorage.setItem('bw-controls', JSON.stringify({ age: a, lefty: l, ageAsked: true })); }, [scheme, age, lefty]);
    await page.goto(BASE + 'scripts/dev/mundo.html?debug&mode=criativo&tier=0&x=0&z=14');
    await page.waitForFunction(() => window.game?.time > 0.5, null, { timeout: 60000 });
    for (const v of VIEWS) {
      await page.setViewportSize({ width: v.w, height: v.h });
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: v.i }).catch(() => {});
      await page.waitForTimeout(900);
      const r = await page.evaluate((ins) => {
        const J = document.querySelector('.fw-jump'), C = document.querySelector('.fw-crouch');
        const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none'; };
        const all = [...document.querySelectorAll('.fw-hud button,.mi-hot .mi-row9,.tc-joy .tc-ring')].filter(vis);
        const bad = [];
        const R = (e) => e.getBoundingClientRect();
        const gap = (a, b) => { const dx = Math.max(a.left - b.right, b.left - a.right, 0), dy = Math.max(a.top - b.bottom, b.top - a.bottom, 0); if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) return -1; return Math.hypot(dx, dy); };
        for (const a of [J, C]) for (const e of all) if (e !== a) { const g = gap(R(a), R(e)); if (g < 3) bad.push(`${a.className.split(' ').pop()} × ${e.className} (${g.toFixed(0)} px)`); }
        for (const a of [J, C]) { const q = R(a); if (q.right > innerWidth - ins.right || q.left < ins.left || q.bottom > innerHeight - ins.bottom) bad.push('área do sistema: ' + a.className); }
        return { bad, j: Math.round(R(J).width), c: Math.round(R(C).width), gap: Math.round(gap(R(J), R(C))), btn: document.querySelector('.fw-hud').classList.contains('fw-btnmode'), l: document.querySelector('.fw-hud').classList.contains('lefty') };
      }, v.i);
      if (r.bad.length) bad++;
      console.log(`${r.bad.length ? '✗' : '✓'} ${r.btn ? 'botões' : 'tocar'} ${age || 'sem idade'}${r.l ? ' canhoto' : ''} ${v.n}: pular ${r.j}, agachar ${r.c}, vão ${r.gap}${r.bad.map((x) => '\n    ' + x).join('')}`);
      if (age === 'a5' || r.bad.length) await page.screenshot({ path: `${out}/bt-${scheme}-${age || 'x'}-${v.n}.png` });
    }
  }
await b.close();
console.log(bad ? `${bad} problema(s)` : 'tudo certo');
process.exit(bad ? 1 : 0);
