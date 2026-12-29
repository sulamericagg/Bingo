// Mangueira entre os reboques: node scripts/dev/mangueira.mjs  → sai com 1 se reprovar
//   as duas pontas a menos de 1 cm do engate, todo engate ligado ao quadro por peça e nenhuma linha atravessando
//   roda, para-lama, mesa ou caixa, em todos os conjuntos, de -70 a +70 graus
import { createServer } from 'vite';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const sv = await createServer({ root: new URL('../..', import.meta.url).pathname, server: { port: 5795, host: '127.0.0.1', hmr: false }, logLevel: 'error' });
await sv.listen();
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let ruim = 0;
try {
  const p = await br.newPage();
  p.on('pageerror', (e) => (console.log('erro na página:', e.message.slice(0, 300)), (ruim = 1)));
  await p.route('**/mangueira-teste', (r) => r.fulfill({ contentType: 'text/html', body: '<body><script type="module" src="/scripts/dev/mangueira.ts"></script>' }));
  await p.goto('http://127.0.0.1:5795/mangueira-teste');
  await p.waitForFunction('!!window.__mang', null, { timeout: 240000 });
  const { ruim: n, linhas } = await p.evaluate('window.__mang');
  for (const l of linhas) console.log(l);
  if (n || !linhas.length) ruim = 1;
} catch (e) {
  console.log('FALHOU', e.message.slice(0, 400));
  ruim = 1;
} finally {
  await br.close();
  await sv.close();
}
console.log(ruim ? 'REPROVADO' : 'PASSOU: mangueiras ligadas em todos os conjuntos');
process.exit(ruim);
