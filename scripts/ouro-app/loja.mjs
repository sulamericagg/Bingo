/* VERSÃO DA LOJA, sem atalho nenhum: só dedo na tela, dinheiro normal, celular sem rede.
 *   APP=ouro npx vite build && node --import ./scripts/ouro-app/aviao.mjs scripts/ouro-app/loja.mjs <pasta> */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = process.argv[2];
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let nok = 0;
const ok = (n, v, d = '') => { if (!v) nok++; console.log(`${v ? '✓' : '✗'} ${n}${d ? ' — ' + d : ''}`); };
try {
  const cx = await b.newContext({ viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true, locale: 'pt-BR' });
  await cx.addInitScript(() => localStorage.setItem('bo-quality', '1'));
  const p = await cx.newPage();
  p.setDefaultTimeout(240000);
  p.on('pageerror', (e) => ok('sem erro na página', false, e.message.slice(0, 300)));
  await p.goto('http://ouro.local/?debug&carreira'); // de propósito: na loja isto não pode fazer nada
  const foto = (n) => p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 92, timeout: 120000 });
  // dedo de verdade: os botões do jogo não respondem a clique artificial
  const toca = async (s) => { await p.waitForSelector(s, { state: 'visible' }); const [x, y] = await p.evaluate((s) => { const e = document.querySelector(s); e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; if (!e.contains(document.elementFromPoint(x, y))) throw new Error('coberto: ' + s); return [x, y]; }, s); await p.touchscreen.tap(x, y); };
  const patio = () => p.waitForFunction(() => document.querySelector('.oe-row .oe-take') && !document.querySelector('.ot-shut'));
  await p.waitForFunction(() => document.querySelector('.ot-root .sm-play') && !document.querySelector('.oa-abre'));
  await foto('1-menu');
  await toca('.ot-root .sm-play');
  await toca('.of-grid.towns [data-v="1"]'); await toca('.of-go');
  await toca('.of-grid.faces [data-v="3"]'); await toca('.of-go');
  await toca('.of-grid.logos [data-v="aguia"]'); await toca('.of-go');
  await p.fill('.of-name input', 'merda'); await toca('.of-go');
  ok('nome feio não passa', await p.evaluate(() => !!document.querySelector('.of-root')));
  await p.fill('.of-name input', 'Rota Dourada'); await toca('.of-go');
  await patio(); await p.waitForTimeout(2500); await foto('2-patio');
  const v = await p.evaluate(() => ({ atalho: typeof window.__ouro, din: document.querySelector('.oe-money b').innerText, ad: document.querySelector('.oe-ad').hidden, abas: [...document.querySelectorAll('.oe-top nav button')].filter((b) => b.offsetWidth).map((b) => b.innerText).join(), nome: document.querySelector('.oe-side h2').innerText }));
  ok('sem atalho de teste, dinheiro normal, sem anúncio e sem online', v.atalho === 'undefined' && v.din === '1.500' && v.ad && !/online/i.test(v.abas) && /rota dourada/i.test(v.nome), JSON.stringify(v));
  await toca('.oe-row .oe-take'); await toca('.oe-go');
  await p.waitForFunction(() => document.querySelector('.ot-pause')?.offsetWidth && !document.querySelector('.ot-shut') && !document.querySelector('.oe-root'));
  await p.waitForTimeout(3000); await foto('3-estrada');
  await toca('.ot-pause'); await p.waitForSelector('.ot-pz'); await p.waitForTimeout(400); await foto('4-pausa');
  await toca('.ot-pz [data-k="out"]'); await p.waitForTimeout(1000);
  await p.reload();
  await p.waitForFunction(() => document.querySelector('.ot-root .sm-play') && !document.querySelector('.oa-abre'));
  await foto('5-menu');
  await toca('.ot-root .sm-play');
  await p.waitForFunction(() => document.querySelector('.ot-pause')?.offsetWidth && !document.querySelector('.ot-shut') && !document.querySelector('.oe-root'));
  ok('fechou e abriu: volta direto para o frete', true);
  await p.waitForTimeout(2500); await foto('6-voltou');
  console.log(nok ? `FALHOU (${nok})` : 'VERSÃO DA LOJA OK');
} catch (e) { nok++; console.log('✗ roteiro parou —', String(e.message).slice(0, 400)); } finally { await b.close(); }
process.exitCode = nok ? 1 : 0;
