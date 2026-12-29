/* QUANTO DEMORA: abrir o aplicativo, entrar na empresa e pegar a estrada, com o processador do tamanho de um celular.
 *   APP=ouro BLOOP_TESTE=1 npx vite build && node scripts/ouro-app/tempo.mjs <pasta>     NIVEL=0..3 · LENTO=4 (vezes mais lento) · PERFIL=1 (as funções que mais pesam) · FILME=1 (assiste até o fim) · VELHO=1 (conferindo sombreador, como era) */
import './aviao.mjs';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = process.argv[2];
const VERSAO = JSON.parse(readFileSync(new URL('../../src/ouro-app/versao.json', import.meta.url), 'utf8'));
mkdirSync(dir, { recursive: true });
const E = process.env, nivel = E.NIVEL ?? '1';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const erros = [];
try {
  const p = await b.newPage({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'pt-BR' });
  p.on('pageerror', (e) => erros.push(e.message));
  p.on('console', (m) => m.type() === 'error' && erros.push(m.text().slice(0, 300)));
  const foto = (n) => p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 92, timeout: 90000 });
  await p.addInitScript(([n, v]) => { localStorage.setItem('bo-quality', n); localStorage.setItem('bo-quality-detect', JSON.stringify({ v, tier: +n, method: 'x', at: Date.now() })); }, [nivel, VERSAO.versao]);
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(E.LENTO ?? 4) });
  const mede = async (nome, faz, pronto, meio) => {
    if (E.PERFIL) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.start'); }
    const t = Date.now();
    await faz();
    const f = p.waitForFunction(pronto, null, { timeout: 240000, polling: 50 });
    if (meio) { await p.waitForTimeout(meio); await foto(nome + '-meio'); }
    await f;
    console.log(`${nome}: ${((Date.now() - t) / 1000).toFixed(1)} s`);
    if (E.PERFIL) {
      const { profile } = await cdp.send('Profiler.stop');
      const por = new Map(), id = new Map(profile.nodes.map((n) => [n.id, n]));
      profile.samples.forEach((s, i) => { const n = id.get(s).callFrame; const k = `${n.functionName || '?'} ${n.url.split('/').pop()}:${n.lineNumber}:${n.columnNumber}`; por.set(k, (por.get(k) ?? 0) + profile.timeDeltas[i] / 1000); });
      for (const [k, v] of [...por].sort((a, c) => c[1] - a[1]).slice(0, 14)) console.log('   ', String(Math.round(v)).padStart(6), 'ms', k);
    }
  };
  await mede('1 filme na tela', () => p.goto('http://ouro.local/?debug' + (E.VELHO ? '' : '&tempo')), () => document.querySelector('.oa-abre canvas') || (window.__ouro && !document.querySelector('.oa-abre')));
  if (E.FILME) await mede('filme até o menu', async () => {}, () => window.__ouro && document.querySelector('.oa-menu .sm-play') && !document.querySelector('.oa-abre'), 2500);
  await mede('2 pulou, menu', () => p.evaluate(() => document.querySelector('.oa-abre')?.dispatchEvent(new PointerEvent('pointerdown'))), () => window.__ouro && document.querySelector('.oa-menu .sm-play') && !document.querySelector('.oa-abre'));
  await p.waitForTimeout(500);
  await foto('menu');
  await mede('3 empresa', () => p.evaluate(() => document.querySelector('.oa-menu .sm-play').click()), () => window.__ouro.stage === 'patio' && document.querySelector('.oe-row .oe-take') && !document.querySelector('.oa-carga'), 1500);
  await mede('4 estrada', () => p.evaluate(() => { const o = window.__ouro, f = o.office.freights; const r = f.rows.find((x) => x.key && f.jobOf(x.key)); void o.take(f.jobOf(r.key)); }), () => window.__ouro.stage === 'carga' && !document.querySelector('.oa-carga'), 2500);
  await foto('estrada');
} catch (e) {
  console.log('PAROU', e.message.slice(0, 300));
} finally {
  console.log('erros:', erros.length ? erros.slice(0, 5) : 'nenhum');
  await b.close();
}
