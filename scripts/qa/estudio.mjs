// QA do Bloop Studio: enviar → ADM joga, risca e recusa → sino → corrigir → código e versões → capa.
//   npx wrangler dev --local --port 5428 --persist-to <pasta> --var ADMIN_PASSWORD:teste-local
//   BLOOP_API=http://127.0.0.1:5428 npx vite --port 5427
//   QA_URL=http://127.0.0.1:5427/ ADMIN_PASSWORD=teste-local node scripts/qa/estudio.mjs [revisao] [capa]
import * as q from './lib.mjs';

const only = process.argv.slice(2);
const want = (k) => !only.length || only.includes(k);
const PW = process.env.ADMIN_PASSWORD || 'teste-local';
let bad = 0;
const check = (n, ok, x) => (ok || bad++, console.log(ok ? '  ✔' : '  ✘', n, ok || x === undefined ? '' : JSON.stringify(x).slice(0, 400)));

/** botões visíveis cobertos por outro, encostados um no outro ou fora da tela */
export const overlaps = (page, root) =>
  page.evaluate((root) => {
    const out = [];
    const vis = [...document.querySelectorAll(root)].flatMap((r) => [...r.querySelectorAll('button,input,textarea,select')]).filter((b) => b.type !== 'hidden' && b.offsetParent !== null && getComputedStyle(b).visibility !== 'hidden');
    const seen = vis.map((b) => {
      let r = b.getBoundingClientRect();
      let [l, t, ri, bo] = [r.left, r.top, r.right, r.bottom];
      for (let p = b.parentElement; p; p = p.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(p).overflow)) { const c = p.getBoundingClientRect(); l = Math.max(l, c.left); t = Math.max(t, c.top); ri = Math.min(ri, c.right); bo = Math.min(bo, c.bottom); }
      return { b, l, t, r: ri, bo, n: (b.getAttribute('aria-label') || b.textContent || b.placeholder || b.className).trim().slice(0, 24) };
    }).filter((x) => x.r - x.l > 6 && x.bo - x.t > 6);
    for (const x of seen) {
      if (x.l < -1 || x.t < -1 || x.r > innerWidth + 1 || x.bo > innerHeight + 1) out.push('fora: ' + x.n);
      const e = document.elementFromPoint((x.l + x.r) / 2, (x.t + x.bo) / 2);
      if (e && !x.b.contains(e) && !e.contains(x.b)) out.push(`coberto: ${x.n} por ${e.className || e.tagName}`);
    }
    for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) {
      const a = seen[i], c = seen[j];
      if (a.b.contains(c.b) || c.b.contains(a.b)) continue;
      if (Math.min(a.r, c.r) - Math.max(a.l, c.l) > 1.5 && Math.min(a.bo, c.bo) - Math.max(a.t, c.t) > 1.5) out.push(`juntos: ${a.n} + ${c.n}`);
    }
    return out;
  }, root);

const MAP = (id, c = '#4fd67a') => ({
  v: 4, id, kind: 'map', name: 'Pista do Pomar', author: 'x', worldKind: 'flat', joints: [], logic: [], materials: [{ c, k: 'plastic' }, { c: '#ff9a2e', k: 'wood' }, { c: '#3f6aff', k: 'metal' }],
  parts: [{ id: 1, t: 'box', p: [0, 0.25, 0], s: [14, 0.5, 10], m: 0 }, { id: 2, t: 'box', p: [-4, 1.5, -2], s: [2, 2, 2], m: 1 }, { id: 3, t: 'cylinder', p: [3, 1.75, -3], s: [1.5, 2.5, 1.5], m: 2 }, { id: 4, t: 'cone', p: [3, 4, -3], s: [3, 2, 3], m: 1 }, { id: 5, t: 'ramp', p: [0, 1, 3], s: [3, 1, 3], m: 2 }, { id: 6, t: 'sphere', p: [-3, 1.4, 2], s: [1.8, 1.8, 1.8], m: 1 }],
});

(async () => {
  const { page, errs, ctx } = await q.open('land915', { fresh: true });
  if (!(await q.waitHub(page, { nick: 'Lia' }))) throw new Error('hub não abriu');
  const wait = (ms) => page.waitForTimeout(ms);
  const sel = (s, o = {}) => page.waitForSelector(s, { timeout: 60_000, ...o });
  const click = async (s) => (await sel(s), page.evaluate((s) => document.querySelector(s).click(), s));
  const look = async (name, root) => { await wait(500); await q.shot(page, name); check(`${name}: nada sobreposto`, !(await overlaps(page, root)).length, await overlaps(page, root)); };
  const studio = async () => {
    await page.evaluate(() => void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === 'studio')));
    await page.waitForFunction(() => window.__studio && document.querySelector('.bs-top'), null, { timeout: 120_000 });
    await wait(1500);
    await page.evaluate(() => (window.__studio.guide.stop(), window.__studio.studio.panels.closeAll()));
  };
  const setDoc = (d) => page.evaluate((d) => window.__studio.studio.openDoc(d).then(() => window.__studio.studio.save(true)), d);
  const publish = async () => {
    await page.evaluate(() => window.__studio.studio.panels.open('publish'));
    await click('.bs-pubf [data-go]');
    await page.waitForFunction(() => window.__studio.studio.panels.current === 'store', null, { timeout: 60_000 });
  };
  const id = 'cqa' + Date.now().toString(36);
  await studio();
  await setDoc(MAP(id));

  if (want('revisao')) {
    await publish();
    await look('b2-01-loja', '.bs-panel');
    await click('[data-code]');
    await page.fill('.rv-codein', 'ZZZZ9999');
    await click('.bs-sheet [data-go]');
    await page.waitForFunction(() => /expirado/.test(document.querySelector('.bs-sheet [data-err]')?.textContent), null, { timeout: 20_000 });
    await look('b2-02-codigo', '.bs-sheet-bg');
    await page.fill('.rv-codein', 'adm');
    await click('.bs-sheet [data-go]');
    await sel('.rv-login');
    await look('b2-03-entrada-adm', '.rv-full');
    await page.fill('.rv-login [name=who]', 'dono');
    await page.fill('.rv-login [name=pw]', PW);
    await click('.rv-login button');
    await sel('.rv-vers');
    check('ADM vê a criação na fila', await page.evaluate(() => /Pista do Pomar/.test(document.querySelector('.rv-full').textContent)));
    // V1 aprovada, V2 na fila
    await click('[data-a=yes]');
    await page.waitForFunction(() => /No ar/.test(document.querySelector('.rv-vers')?.textContent), null, { timeout: 20_000 });
    await click('.rv-full [data-a=close]');
    await setDoc(MAP(id, '#ff4f6a'));
    await publish();
    await page.evaluate(() => window.__studio.studio.openReview());
    await sel('.rv-v[data-v="2"]');
    await look('b2-04-fila-versoes', '.rv-full');
    await click('.rv-v[data-v="2"] [data-a=play]');
    await sel('.rv-bar');
    await wait(3000);
    await look('b2-05-jogando-v2', '.bs-root');
    await click('.rv-bar [data-b=v][data-v="1"]');
    await page.waitForFunction(() => document.querySelector('.rv-bar .on')?.textContent === 'V1', null, { timeout: 60_000 });
    check('troca para a V1 dentro do teste', true);
    await click('.rv-bar [data-b=v][data-v="2"]');
    await page.waitForFunction(() => document.querySelector('.rv-bar .on')?.textContent === 'V2', null, { timeout: 60_000 });
    await wait(2500);
    await click('.rv-bar [data-b=shot]');
    await sel('.rv-mark canvas');
    const r = await page.evaluate(() => { const b = document.querySelector('.rv-mark canvas').getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; });
    const drag = async (a, b) => { await page.mouse.move(r[0] + r[2] * a[0], r[1] + r[3] * a[1]); await page.mouse.down(); for (let i = 1; i <= 8; i++) await page.mouse.move(r[0] + r[2] * (a[0] + ((b[0] - a[0]) * i) / 8), r[1] + r[3] * (a[1] + ((b[1] - a[1]) * i) / 8 + Math.sin(i) * 0.01)); await page.mouse.up(); };
    await click('.rv-mark [data-k=arrow]');
    await drag([0.2, 0.25], [0.42, 0.5]);
    await click('.rv-mark [data-k=ring]');
    await drag([0.42, 0.42], [0.62, 0.75]);
    await look('b2-06-print-riscado', '.rv-mark');
    await click('.rv-mark [data-ok]');
    await page.waitForFunction(() => /1/.test(document.querySelector('.rv-bar [data-b=end]')?.textContent), null, { timeout: 30_000 });
    await click('.rv-bar [data-b=rec]');
    await wait(3500);
    await click('.rv-bar [data-b=rec]');
    await page.waitForFunction(() => /2/.test(document.querySelector('.rv-bar [data-b=end]')?.textContent), null, { timeout: 60_000 }).then(() => check('vídeo gravado no teste e aceito pelo servidor', true), () => check('vídeo gravado no teste e aceito pelo servidor', false));
    await click('.rv-bar [data-b=end]');
    await sel('.rv-full textarea');
    await page.fill('.rv-full textarea', 'A bola ficou no meio do caminho e prende quem joga. Tire a bola e envie de novo.');
    await look('b2-07-recusar', '.rv-full');
    await click('[data-a=no][data-back="1"]');
    await page.waitForFunction(() => /Histórico/.test(document.querySelector('.rv-full')?.textContent), null, { timeout: 20_000 });
    await wait(1500);
    await q.shot(page, 'b2-08-historico');
    await click('.rv-full [data-a=close]');
    // autora: minhas publicações e versões
    await page.evaluate(() => window.__studio.studio.panels.open('store'));
    await click('.bs-panel [data-mine]');
    await sel('[data-ver]');
    await look('b2-09-minhas', '.bs-panel');
    await click('[data-ver]');
    await sel('.rv-mine');
    await look('b2-10-versoes', '.bs-sheet-bg');
    check('V1 no ar e V2 recusada com motivo', await page.evaluate(() => /V1 no ar/.test(document.querySelector('.bs-sheet').textContent) && /Recusada/.test(document.querySelector('.bs-sheet').textContent) && /Tire a bola/.test(document.querySelector('.bs-sheet').textContent)));
    // sino no hub
    await page.evaluate(() => window.__bloop.closeHost());
    await page.reload({ waitUntil: 'load' });
    await q.waitHub(page);
    await page.waitForFunction(() => /"kind":"review"/.test(localStorage.getItem('bw-notif') || ''), null, { timeout: 90_000 });
    await wait(800);
    await q.shot(page, 'b2-11-sino-hub');
    await click('.bl-btn');
    await sel('#bl-sheet .sc-row');
    await look('b2-12-avisos', '#bl-sheet');
    await page.evaluate(() => [...document.querySelectorAll('#bl-sheet .sc-row')].find((r) => /Pista/.test(r.textContent)).querySelector('button').click());
    await sel('#rn-sheet .rn-file img');
    await sel('#rn-sheet .rn-file video').catch(() => {});
    await wait(1500);
    await look('b2-13-resposta', '#rn-sheet');
    check('resposta mostra motivo, foto e vídeo', await page.evaluate(() => /Tire a bola/.test(document.querySelector('.rn-why')?.textContent) && document.querySelector('.rn-file img')?.naturalWidth > 100 && !!document.querySelector('.rn-file video')));
    await page.evaluate(() => document.querySelector('#rn-sheet .rn-row .sc-btn:not(.green)').click());
    await page.waitForFunction((id) => window.__studio?.studio.editor.doc?.id === id, id, { timeout: 120_000 });
    await wait(2500);
    await look('b2-14-corrigir-no-editor', '.bs-ui');
    check('OK e Corrigir marcam como lida', await page.evaluate(async () => { const p = JSON.parse(localStorage.getItem('bo-player')).id; const r = await (await fetch('/api/ugc/reviews?pid=' + p)).json(); return r.items.find((x) => x.v === 2)?.seen === true; }));
    // sem conta e sem servidor: a própria criação abre do aparelho
    await page.evaluate((d) => window.__studio.studio.openDoc(d), MAP('coutra'));
    await page.route('**/api/**', (x) => x.abort());
    await page.evaluate(() => (window.__studio.studio.panels.open('store')));
    await click('.bs-panel [data-mine]');
    await sel(`[data-id="${id}"] [data-ed]`);
    await look('b2-15-sem-conta', '.bs-panel');
    await click(`[data-id="${id}"] [data-ed]`);
    await page.waitForFunction((id) => window.__studio.studio.editor.doc.id === id, id, { timeout: 20_000 }).then(() => check('sem conta/servidor: a própria criação abre do aparelho', true), () => check('sem conta/servidor: a própria criação abre do aparelho', false));
    await page.unroute('**/api/**');
  }
  check('sem erros no console', !errs.length, errs);
  await ctx.close();
  await q.closeBrowser();
  console.log(bad ? `${bad} problema(s)` : 'tudo certo');
  process.exitCode = bad ? 1 : 0;
})().catch(async (e) => { console.error(e); await q.closeBrowser(); process.exit(2); });
