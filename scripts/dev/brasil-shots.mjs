// Fotos da estrada do Brasil em qualquer ponto.
//   node scripts/dev/brasil-shots.mjs <pasta> [cena ...]   NIVEL=0..3 VISTA=915x412 HORA=9.5 CEU=clear|cloudy|rain ESCALA=20 IDS=livramento,rosario
//   cena = cab@1200 · fora@Rosário do Sul-300 · livre@ponte0@ds,lado,alt,ds2,lado2,alt2 · cab@acude0-60 · cab@bio:cerrado:3
import { build } from 'esbuild';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , out, ...scenes] = process.argv;
const tier = process.env.NIVEL ?? '2';
const [W, H] = (process.env.VISTA ?? '915x412').split('x').map(Number);
mkdirSync(out, { recursive: true });
// MONTA=<pasta> só empacota e sai; PRONTO=<pasta> fotografa o que já foi empacotado (dá para seguir editando enquanto a fila anda)
const dir = process.env.PRONTO ?? process.env.MONTA ?? mkdtempSync(join(tmpdir(), 'brasil-'));
mkdirSync(dir, { recursive: true });
if (!process.env.PRONTO) await build({ entryPoints: { brasil: `scripts/dev/${process.env.PAGINA ?? 'brasil'}.ts` }, bundle: true, format: 'esm', outdir: dir, define: { 'import.meta.env.DEV': 'true', 'import.meta.env.BASE_URL': '"/"', 'import.meta.env': '{}' }, loader: { '.png': 'dataurl', '.svg': 'dataurl', '.woff2': 'dataurl', '.woff': 'dataurl', '.ogg': 'dataurl', '.mp3': 'dataurl', '.webp': 'dataurl' }, logLevel: 'error', external: ['/fonts/*'] });
writeFileSync(join(dir, 'index.html'), '<!doctype html><meta charset=utf-8><style>html,body{margin:0;height:100%;background:#1b120c;overflow:hidden}#app{position:fixed;inset:0}</style><link rel=stylesheet href=brasil.css><div id=app></div><script type=module src=brasil.js></script>');
if (process.env.MONTA) process.exit(0);
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const sv = createServer((q, r) => { const f = join(dir, q.url.split('?')[0].replace(/^\/$/, '/index.html')); if (!f.startsWith(dir) || !existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[f.split('.').pop()] ?? 'application/octet-stream' }); r.end(readFileSync(f)); });
await new Promise((ok) => sv.listen(0, '127.0.0.1', ok));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;
try {
  const p = await (await b.newContext({ viewport: { width: W, height: H }, locale: 'pt-BR' })).newPage(); p.setDefaultTimeout(240000);
  p.on('pageerror', (e) => { bad++; console.log('erro', (e.stack ?? e.message).slice(0, 600)); });
  p.on('console', (m) => m.type() === 'error' && !/Failed to load|net::|status of/.test(m.text()) && console.log('console', m.text().slice(0, 1200)));
  await p.goto(`http://127.0.0.1:${sv.address().port}/?n=${tier}&h=${process.env.HORA ?? 9.5}&c=${process.env.CEU ?? 'clear'}&v=${process.env.V ?? 0}${process.env.RICO ? '&rico=' + process.env.RICO : ''}&e=${process.env.ESCALA ?? 20}&ids=${process.env.IDS ?? 'livramento,rosario,santamaria'}&ar=${process.env.AR ?? ''}&p=${process.env.LUGARES ?? ''}&carga=${process.env.CARGA ?? 'racao'}&lod=${process.env.LOD ?? ''}`);
  await p.waitForFunction(() => window.__br, null, { timeout: 200000 });
  console.log('montou em', await p.evaluate(() => window.__ms), 'ms; rota', await p.evaluate(() => window.__br.tRota));
  if (process.env.EVAL) console.log('eval', JSON.stringify(await p.evaluate(process.env.EVAL)));
  let n = 0;
  for (const sc of scenes) {
    const r = await p.evaluate((sc) => {
      const h = window.__br;
      const [k, at, v] = sc.split('@');
      // lugar: número, ou nome de cidade com deslocamento ("Rosário do Sul-300"), ou ponte0, acude0
      if (k === 'js') return new Function('h', sc.slice(3))(h);
      if (k === 'flora') { h.vai(-1, +at, +(v ?? 16)); return h.l.join(' '); }
      let s = +at;
      if (Number.isNaN(s)) {
        const bi = /^bio:(\w+):(\d)$/.exec(at);
        // bio:cerrado:3 = terceira de seis paradas espalhadas pelo pedaço que tem esse bioma
        if (bi) { const l = []; for (let x = 700; x < h.rota.L - 700; x += 40) if (h.rota.bio(x) === bi[1] && !h.rota.pontos.some((q) => Math.abs(q.s - x) < 340) && !h.rota.pontes.some((q) => x > q.s0 - 130 && x < q.s1 + 60)) l.push(x); return h.vai(l[Math.floor((l.length * (+bi[2] - 0.5)) / 6)], k === 'livre' ? v.split(',').map(Number) : k, true); }
        const m = /^(.*?)([+-]\d+)?$/.exec(at);
        const d = +(m[2] ?? 0);
        const p = h.rota.pontos.find((q) => q.nome === m[1]);
        const b = /^ponte(\d+)$/.exec(m[1]);
        const c = /^acude(\d+)$/.exec(m[1]);
        if (p) s = p.s + d;
        else if (b) s = h.rota.pontes[+b[1]].s0 + d;
        else if (c) { let i = 0; for (let x = 900, u = 0; x < h.rota.L; x += 40) { const a = h.look.acude(x); if (a && a.s !== u) { u = a.s; if (i++ === +c[1]) { s = a.s + d; break; } } } }
      }
      return h.vai(s, k === 'livre' ? v.split(',').map(Number) : k, k !== 'vazio');
    }, sc);
    const f = `${out}/${process.env.PRE ?? ''}${String(n++).padStart(2, '0')}-${sc.normalize('NFD').replace(/[^a-z0-9]/gi, '_').slice(0, 30)}-n${tier}.png`;
    await p.screenshot({ path: f });
    console.log(f, JSON.stringify(r));
  }
} finally {
  await b.close(); sv.close();
}
process.exit(bad ? 1 : 0);
