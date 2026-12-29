/* MODO AVIÃO PARA TESTE. Carregado antes de um roteiro (node --import), faz o navegador dele abrir SEM REDE:
 *  - a página vem do pacote pronto (dist-ouro) em http://ouro.local/, como o Android serve de dentro do APK
 *  - todo o resto é recusado e anotado: no fim, a lista tem de estar vazia
 *   node --import ./scripts/ouro-app/aviao.mjs scripts/dev/ouro-viagem.mjs <pasta> http://ouro.local/ */
import { createRequire } from 'node:module';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const DIST = process.env.DIST ?? fileURLToPath(new URL('../../dist-ouro', import.meta.url));
const TIPO = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg' };
export const pedidos = { dentro: 0, fora: [], letras: new Set() };

async function semRede(ctx) {
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url());
    const f = DIST + (u.pathname === '/' ? '/index.html' : decodeURIComponent(u.pathname));
    if (u.host === 'ouro.local' && existsSync(f) && statSync(f).isFile()) return (pedidos.dentro++, r.fulfill({ status: 200, contentType: TIPO[extname(f)] ?? 'application/octet-stream', body: readFileSync(f) }));
    // os ajustes do servidor são pedidos uma vez e podem falhar: sem resposta o jogo segue sozinho
    if (u.pathname !== '/api/ouro/config') pedidos.fora.push(u.href.slice(0, 160));
    return r.abort('internetdisconnected');
  });
  // os roteiros do jogo procuram a lista de jogos do outro aplicativo; aqui o jogo já abre sozinho
  await ctx.addInitScript(() => (window.__bloop = { launchGame() {}, listGames: () => [{ id: 'ouro' }] }));
  // adesivo é desenho, não texto do código: anota tudo o que o jogo escreve em qualquer textura
  await ctx.exposeBinding('__letreiro', (_, s) => void pedidos.letras.add(s));
  await ctx.addInitScript(() => {
    const visto = new Set();
    for (const C of [CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D].filter(Boolean))
      for (const f of ['fillText', 'strokeText']) {
        const o = C.prototype[f];
        C.prototype[f] = function (s, ...r) { if (!visto.has(s)) (visto.add(s), window.__letreiro(String(s))); return o.call(this, s, ...r); };
      }
  });
  await ctx.setOffline(true);
}
const abre = chromium.launch.bind(chromium);
chromium.launch = async (o) => {
  const b = await abre(o);
  const novo = b.newContext.bind(b);
  b.newContext = async (x) => { const c = await novo(x); await semRede(c); return c; };
  b.newPage = async (x) => (await b.newContext(x)).newPage();
  return b;
};
process.on('exit', () => {
  console.log(`modo avião: ${pedidos.dentro} arquivos do próprio aplicativo, ${pedidos.fora.length} pedidos para fora`);
  for (const u of new Set(pedidos.fora)) console.log('  pediu fora:', u);
  const ruins = [...pedidos.letras].filter((l) => /bloop/i.test(l));
  console.log(`letreiros desenhados: ${pedidos.letras.size}, com Bloop: ${ruins.length ? ruins.join(' | ') : 'nenhum'} (${[...pedidos.letras].filter((l) => l.length > 3).slice(0, 14).join(' | ')})`);
  if (pedidos.fora.length || ruins.length) process.exitCode ||= 3;
});
