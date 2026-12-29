// Nenhuma carga pode bater na placa por cima da pista: node scripts/dev/altura.mjs  → sai com 1 se passar do limite
//   parada até 4,70 m (carga do mural) · parada + traseira no máximo do arqueado (0,42) até 5,20 m · caminhão até 5,20 m
//   vão da placa 5,90 m · viaduto do trem em Rosário do Sul 5,50 m
import { createServer } from 'vite';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const PARADA = 4.7, ARCO = 0.42, LIMITE = 5.2;
const sv = await createServer({ root: new URL('../..', import.meta.url).pathname, server: { port: 5796, host: '127.0.0.1', hmr: false }, logLevel: 'error' });
await sv.listen();
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let ruim = 0;
try {
  const p = await br.newPage();
  p.on('pageerror', (e) => (console.log('erro na página:', e.message.slice(0, 300)), (ruim = 1)));
  await p.route('**/altura-teste', (r) => r.fulfill({ contentType: 'text/html', body: '<body><script type="module" src="/scripts/dev/altura.ts"></script>' }));
  await p.goto('http://127.0.0.1:5796/altura-teste');
  await p.waitForFunction('!!window.__alt', null, { timeout: 240000 });
  const { cargas, cavalos } = await p.evaluate('window.__alt');
  for (const [nome, h, w] of cargas) {
    const alto = h + ARCO > LIMITE || (h > PARADA && !nome.includes('fora do mural'));
    if (alto) ruim = 1;
    console.log(`${alto ? 'ALTO ' : 'ok   '} ${nome.padEnd(32)} parada ${h.toFixed(2)}  arqueada ${(h + ARCO).toFixed(2)}  largura ${w.toFixed(2)}`);
  }
  for (const [nome, h] of cavalos.filter(([, h], i) => i < 6 || h > LIMITE)) {
    if (h > LIMITE) ruim = 1;
    console.log(`${h > LIMITE ? 'ALTO ' : 'ok   '} ${nome.padEnd(32)} ${h.toFixed(2)}`);
  }
  if (!cargas.length || !cavalos.length) ruim = 1;
} catch (e) {
  console.log('FALHOU', e.message.slice(0, 400));
  ruim = 1;
} finally {
  await br.close();
  await sv.close();
}
console.log(ruim ? 'REPROVADO' : 'PASSOU: tudo cabe embaixo das placas');
process.exit(ruim);
