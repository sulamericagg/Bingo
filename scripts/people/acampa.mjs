// Fotografa o acampamento ao lado da carreta (dev-acampa.html) com o vite aberto: QA_URL=http://127.0.0.1:5437/ node scripts/people/acampa.mjs <saída.png> '<js com a (bancada), foto(nome)>' [carga] [hora] [larg] [alt]
import { chromium, URL } from '../qa/lib.mjs';
const [, , out, js = '', carga = 'graos', hora = '16', w = '1100', h = '620'] = process.argv;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('console', (m) => { if (!/GPU stall|swiftshader|vite|Canvas2D/i.test(m.text())) console.log('[' + m.type() + ']', m.text().slice(0, 900)); });
p.on('pageerror', (e) => console.log('[erro]', e.message, e.stack?.slice(0, 700)));
p.setDefaultTimeout(400000);
await p.exposeFunction('tira', (n) => p.screenshot({ path: out.replace('.png', `-${n}.png`), timeout: 400000 }).then(() => 0));
await p.goto(URL + 'dev-acampa.html');
await p.waitForFunction(() => window.A, null, { timeout: 90000 });
try {
  const r = await p.evaluate(async ([js, carga, hora]) => {
    const a = (window.a = await window.A.abre(carga, +hora));
    window.foto = async (n) => { a.pinta(); await window.tira(n); };
    return await (0, eval)(`(async (a, foto) => { ${js} })`)(a, window.foto);
  }, [js, carga, hora]);
  if (r !== undefined) console.log(JSON.stringify(r));
} catch (e) { console.log('[falhou]', e.message.slice(0, 900)); process.exitCode = 1; }
await b.close();
