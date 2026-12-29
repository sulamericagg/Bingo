// Fotografa a mesa da lanchonete (dev-comer.html) com o vite aberto: QA_URL=http://127.0.0.1:5391/ node scripts/people/comer.mjs <saída.png> '<js que roda com c (Comer), C e passo(seg)>' [quem] [larg] [alt]
import { chromium, URL } from '../qa/lib.mjs';
const [, , out, js = '', quem = '0', w = '1280', h = '720'] = process.argv;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('console', (m) => { if (!/GPU stall|swiftshader|vite/i.test(m.text())) console.log('[' + m.type() + ']', m.text().slice(0, 1500)); });
p.on('pageerror', (e) => console.log('[erro]', e.message, e.stack?.slice(0, 500)));
p.setDefaultTimeout(400000);
await p.exposeFunction('foto', (n) => p.screenshot({ path: out.replace('.png', `-${n}.png`), timeout: 400000 }).then(() => 0));
await p.goto(URL + 'dev-comer.html');
await p.evaluate((l) => (window.LADO = l), process.env.LADO ? JSON.parse(process.env.LADO) : undefined);
await p.waitForFunction(() => window.C, null, { timeout: 90000 });
const r = await p.evaluate(async ([js, quem]) => {
  const C = window.C, c = await C.abre(+quem, 2, window.LADO);
  const d = c.desenha.bind(c);
  window.passo = (s, n = 20) => { c.desenha = () => 0; for (let i = 0; i < s * n; i++) c.quadro(1 / n, innerWidth, innerHeight); c.desenha = d; c.quadro(1e-4, innerWidth, innerHeight); };
  for (let i = 0; i < 100 && !window.LADO && c.salao.atores.length < 4; i++) await new Promise((q) => setTimeout(q, 300));
  if (!window.LADO) window.passo(0.5);
  return await (0, eval)(`(async (c, C, passo) => { ${js} })`)(c, C, window.passo);
}, [js, quem]);
if (r !== undefined) console.log(JSON.stringify(r));
await p.screenshot({ path: out, timeout: 400000 });
await b.close();
