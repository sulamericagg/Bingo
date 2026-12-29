// Telas da empresa do Ouro Truck. node scripts/dev/ouro-empresa.mjs <pasta> nome[@js] …   (js roda antes da foto; o = __ouro, f = office, q = querySelector na tela)
//   VISTA=915x412 · DINHEIRO=300000 · NIVEL=2 (qualidade) · URL=http://127.0.0.1:5430/ · ESPERA=2500
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir, ...vs] = process.argv;
mkdirSync(dir, { recursive: true });
const E = process.env;
const [W, H] = (E.VISTA ?? '915x412').split('x').map(Number);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0;
try {
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'pt-BR' });
  // HORA=22 fotografa o pátio de noite
  await p.addInitScript((n) => { Date.prototype.getHours = () => n; }, Number(E.HORA ?? 14));
  await p.addInitScript(([VER, T]) => {
    localStorage.setItem('bo-quality', String(T));
    localStorage.setItem('bo-quality-detect', JSON.stringify({ v: VER, tier: T, at: Date.now() }));
    addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.ads-dbg,.ob-root,.bo-intro,.gfxc{display:none!important}'; document.head.appendChild(s); });
    const WS = window.WebSocket;
    window.WebSocket = class extends EventTarget { constructor(u, p) { super(); if (p !== 'vite-hmr' && p !== 'vite-ping') setTimeout(() => this.onclose?.({}), 50); } send() {} close() {} };
    void WS;
  }, [JSON.parse(readFileSync('package.json')).version, Number(E.NIVEL ?? 2)]);
  p.on('pageerror', (e) => (bad++, console.log('erro', e.stack?.slice(0, 600))));
  p.on('console', (m) => m.type() === 'error' && !/WebSocket|Failed to load|net::|ERR_/.test(m.text()) && (bad++, console.log('console', m.text().slice(0, 900))));
  await p.goto((E.URL ?? 'http://127.0.0.1:5430/') + '?debug&intro=0');
  await p.waitForFunction(() => window.__bloop, null, { timeout: 90000 });
  await p.waitForTimeout(1500);
  await p.evaluate(() => { document.querySelectorAll('.ob-root').forEach((e) => e.remove()); void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === 'ouro')); });
  await p.waitForFunction(() => window.__ouro, null, { timeout: 200000 });
  await p.waitForSelector('.ot-root .sm-play', { timeout: 60000 });
  await p.waitForTimeout(800);
  await p.evaluate(() => document.querySelector('.ot-root .sm-play').click());
  await p.waitForFunction(() => window.__ouro.stage === 'patio', null, { timeout: 240000 });
  await p.evaluate((n) => { const o = window.__ouro; o.gov.sample = () => {}; o.resK = 1.3; o.gov.setTier?.(o.gov.tier); o.fit(); o.sv.money = n; o.office.sync(); }, Number(E.DINHEIRO ?? 300000));
  await p.waitForTimeout(Number(E.ESPERA ?? 2500));
  for (const v of vs) {
    const i = v.indexOf('@');
    const name = i < 0 ? v : v.slice(0, i);
    if (i >= 0) {
      const r = await p.evaluate(async (js) => { const o = window.__ouro, f = o.office, q = (x) => document.querySelector('.ot-root ' + x); const w = (ms) => new Promise((r) => setTimeout(r, ms)); return await new Function('o', 'f', 'q', 'w', `return (async()=>{${js}})()`)(o, f, q, w); }, v.slice(i + 1));
      if (r !== undefined) console.log(name, JSON.stringify(r));
      await p.waitForTimeout(Number(E.ESPERA ?? 2500));
    }
    if (!name.startsWith('_')) await p.screenshot({ path: `${dir}/${name}.jpg`, type: 'jpeg', quality: 92 });
  }
  console.log(bad ? `ERROS: ${bad}` : 'sem erros');
} finally {
  await b.close();
}
