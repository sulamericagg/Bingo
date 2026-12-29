/* Passeio pelo aplicativo SEM REDE com o dedo: abertura, menu, ajustes, idiomas, nome da vaga, empresa e abas, viagem e pausa.
 *   node scripts/ouro-app/telas.mjs <pasta>            VISTA=915x412 */
import './aviao.mjs';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = process.argv[2];
mkdirSync(dir, { recursive: true });
const [W, H] = (process.env.VISTA ?? '915x412').split('x').map(Number);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let ruim = 0;
const ok = (n, v, d = '') => { if (!v) ruim++; console.log(`${v ? '✓' : '✗'} ${n}${d ? ' — ' + d : ''}`); };
const erros = [];
try {
  // a abertura dura 2,3 s e o navegador sem GPU perde o instante: nesta página ela fica parada para a foto
  const a = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'pt-BR' });
  await a.addInitScript(() => { const s = window.setTimeout; window.setTimeout = (f, t, ...r) => s(f, t === 2300 || t === 8000 ? 6e5 : t, ...r); });
  await a.goto('http://ouro.local/');
  await a.waitForSelector('.oa-abre', { timeout: 60000 });
  await a.waitForTimeout(5000);
  await a.screenshot({ path: `${dir}/1-abertura.jpg`, type: 'jpeg', quality: 92, timeout: 90000 });
  // o toque pula
  await a.evaluate(() => document.querySelector('.oa-abre').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  await a.waitForSelector('.oa-abre', { state: 'detached', timeout: 60000 });
  ok('toque pula a abertura', true);
  await a.close();
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'pt-BR' });
  p.on('pageerror', (e) => erros.push(e.message));
  p.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
  const foto = (n) => p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 92, timeout: 90000 });
  const texto = () => p.evaluate(() => document.body.innerText);
  const toca = (q) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) throw new Error('sem ' + s); e.click(); }, q);
  // sem medição de GPU: aqui não há GPU de verdade
  await p.addInitScript(() => localStorage.setItem('bo-quality-detect', JSON.stringify({ v: '0.1.0', tier: 2, at: Date.now() })));
  const t0 = Date.now();
  await p.goto('http://ouro.local/?debug');
  await p.waitForFunction(() => window.__ouro && document.querySelector('.oa-menu .sm-play') && !document.querySelector('.oa-abre'), null, { timeout: 90000 });
  console.log('abertura até o menu:', ((Date.now() - t0) / 1000).toFixed(1), 's (navegador sem GPU)');
  await p.waitForTimeout(600);
  await foto('2-menu');
  ok('três vagas no menu', (await p.locator('.oa-vaga').count()) === 3);
  await toca('.oa-engr');
  await p.waitForSelector('.oa-ajustes');
  await p.waitForTimeout(300);
  await foto('3-ajustes');
  ok('ajustes sem Bloop', !/bloop/i.test(await texto()));
  // cada idioma: menu e ajustes sem chave crua e sem letra cortada
  const linguas = await p.locator('.oa-lgs button').count();
  for (let i = 0; i < linguas; i++) {
    await p.evaluate((k) => document.querySelectorAll('.oa-lgs button')[k].click(), i);
    await p.waitForTimeout(500);
    const r = await p.evaluate(() => ({
      l: document.documentElement.lang,
      cru: /\b(ouro|sm|otapp|settings|gfx)\.[a-z]+/.exec(document.body.innerText)?.[0],
      corta: [...document.querySelectorAll('.oa-menu button,.oa-menu b,.oa-menu small,.oa-menu h2,.oa-lin span')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline').map((e) => e.innerText.slice(0, 30)),
    }));
    ok(`idioma ${r.l}`, !r.cru && !r.corta.length, [r.cru, ...r.corta].filter(Boolean).join(' | '));
    if (['de', 'ja'].includes(r.l)) await foto(`3-ajustes-${r.l}`);
  }
  await p.evaluate(() => { const l = [...document.querySelectorAll('.oa-lgs button')]; (l.find((e) => /portugu/i.test(e.innerText)) ?? l[0]).click(); });
  await p.waitForTimeout(400);
  await toca('.oa-ajustes header button');
  await toca('.oa-menu .sm-play');
  await p.waitForFunction(() => window.__ouro.stage === 'patio' && document.querySelector('.oe-row .oe-take'), null, { timeout: 200000 });
  await p.waitForTimeout(3000);
  await foto('4-empresa');
  ok('empresa sem Bloop', !/bloop/i.test(await texto()));
  const abas = await p.evaluate(() => [...document.querySelectorAll('.ot-root nav [data-k="tab"]')].filter((e) => e.offsetParent).map((e) => e.innerText.trim().slice(0, 20)));
  console.log('abas:', abas.join(' · '));
  for (let i = 0; i < abas.length; i++) {
    await p.evaluate((k) => [...document.querySelectorAll('.ot-root nav [data-k="tab"]')].filter((e) => e.offsetParent)[k]?.click(), i);
    await p.waitForTimeout(1500);
    await foto(`5-aba-${i}`);
    const t = await texto();
    ok(`aba ${abas[i]}`, !/bloop|sem conex|sem internet|carregando/i.test(t), /bloop|sem conex|sem internet|carregando/i.exec(t)?.[0]);
  }
  ok('nenhum erro na página', !erros.length, erros.slice(0, 4).join(' | '));
} catch (e) {
  ok('roteiro até o fim', false, e.message.slice(0, 400));
  console.log(erros.slice(0, 5).join('\n'));
} finally {
  await b.close();
}
process.exitCode = ruim ? 1 : 0;
