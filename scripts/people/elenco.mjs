// Fotografa a página de prova do elenco (dev-elenco.html), com o vite aberto numa porta livre:
//   QA_URL=http://127.0.0.1:5391/ node scripts/people/elenco.mjs <pasta de saída> <roteiro.mjs>
// O roteiro exporta default async (foto, G) => … ; `foto(nome, largura, altura, função na página, argumento)`; a função devolve o que imprimir.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, URL } from '../qa/lib.mjs';
const [, , out, rot] = process.argv;
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });
const p = await b.newPage({ viewport: { width: 1000, height: 800 } });
p.on('console', (m) => { if (/error|warn/i.test(m.type()) && !/GPU stall|swiftshader/i.test(m.text())) console.log('[console]', m.text().slice(0, 1200)); });
p.on('pageerror', (e) => console.log('[erro]', e.message, e.stack?.slice(0, 600)));
await p.goto(URL + (process.env.PAGINA ?? 'dev-elenco.html'));
await p.waitForFunction(() => window.G, null, { timeout: 60000 });
const roda = (f, a) => p.evaluate(f, a);
const foto = async (nome, f, a) => {
  const r = await p.evaluate(f, a);
  const u = await p.evaluate(() => { const c = window.G.saida ?? window.G.R.domElement; window.G.saida = null; return c.toDataURL('image/jpeg', 0.93); });
  writeFileSync(resolve(out, nome + '.jpg'), Buffer.from(u.split(',')[1], 'base64'));
  if (r !== undefined) console.log(nome, JSON.stringify(r));
};
await (await import(resolve(rot))).default(foto, roda, p);
await b.close();
