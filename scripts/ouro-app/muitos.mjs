/* COMBOIO CHEIO — 1, 6 e 19 amigos de mentira numa viagem de verdade: chamadas de desenho, triângulos, texturas e tempo de JS por quadro;
 * e a prova de que ninguém teleporta com atraso, perda e corte de 2 s. Este computador desenha por software: FPS daqui não vale como o do celular.
 *   APP=ouro BLOOP_TESTE=1 npx vite build --outDir <dist> && node scripts/ouro-app/muitos.mjs <pasta> <dist>
 *   SO=conta (só o teste numérico) · SO=medida · SO=fotos · NIVEL=0..3 · N=0,1,6,19 */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
const [, , dir, dist] = process.argv;
const { SO = '', NIVEL = '1', N = '0,1,6,19', PORTA = '8997' } = process.env;
mkdirSync(dir, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'ouro-muitos-'));
let ruim = 0, b;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (n, c, x = '') => { if (!c) ruim++; console.log(`${c ? '✓' : '✗'} ${n}${x ? ' — ' + x : ''}`); };
execSync(`npx esbuild scripts/ouro-app/muitos-elenco.ts --bundle --platform=neutral --format=esm "--define:import.meta.env={}" --outfile=${tmp}/e.mjs --log-level=error`);
const { elenco, Track } = await import(tmp + '/e.mjs');

/* ---------- sem teleporte: 19 amigos, 60 quadros por segundo, 100 s, relógio de mentira ---------- */
function conta() {
  let s = 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const PASSO = 1 / 60, T = 100;
  let salto = 0, tras = 0, freada = 0, atraso = 0, erroFim = 0, lado = 0, volta = 0;
  for (let i = 0; i < 19; i++) {
    const tr = new Track(4), v0 = 12 + i * 0.7, w = 0.2 + i * 0.02, rel = 1000 * i;
    const real = (t) => [500 + v0 * t + (4 / w) * Math.sin(w * t), v0 + 4 * Math.cos(w * t), 1.9 * Math.sin(t * 0.21 + i), 0, 0, 0];
    // perto manda 10 por segundo; metade deles fica longe por um tempo e manda menos
    const ritmo = (t) => (i % 2 && t > 40 && t < 70 ? (i % 4 === 1 ? 0.5 : 0.2) : 0.1);
    const fila = [];
    let prox = 0, corte = 20 + i * 0.3, ant = null, vAnt = 0, tAnt = -PASSO;
    for (let q = 0; q < T / PASSO; q++) {
      // um quadro engasgado de vez em quando
      const t = q * PASSO + (q % 97 === 0 ? 0.012 : 0), DT = t - tAnt;
      tAnt = t;
      while (prox <= t) {
        const k = prox; prox += ritmo(k);
        const noCorte = (k > corte && k < corte + 2) || (k > 78 && k < 80);
        if (R() < 0.05 || noCorte) continue;
        fila.push([t + 0.04 + R() ** 3 * 0.22, [k + rel, ...real(k)]]);
      }
      fila.sort((x, y) => x[0] - y[0]);
      while (fila.length && fila[0][0] <= t) tr.push(t, fila.shift()[1]);
      tr.step(t, DT);
      if (!tr.ready) continue;
      if (ant !== null && t > 2) {
        const d = tr.s - ant[0];
        // o máximo que um caminhão de verdade andaria neste quadro: uma vez e meia a maior velocidade dele, mais 5 cm
        const teto = (v0 + 4) * 1.5 * DT + 0.05;
        salto = Math.max(salto, d / teto);
        tras = Math.min(tras, d);
        lado = Math.max(lado, Math.abs(tr.x[0] - ant[1]));
        freada = Math.max(freada, Math.abs(d / DT - vAnt));
        const e = Math.abs(real(t)[0] - tr.s) / real(t)[1];
        if (t > corte + 2.3 && t < corte + 12) { if (e > 0.5) volta = Math.max(volta, t - corte - 2); }
        else if (t < corte || (t > corte + 12 && t < 40)) atraso = Math.max(atraso, e);
        if (t > T - 2) erroFim = Math.max(erroFim, e);
      }
      vAnt = ant ? (tr.s - ant[0]) / DT : 0;
      ant = [tr.s, tr.x[0]];
    }
  }
  const f = (x, n = 2) => x.toFixed(n);
  ok('ninguém salta mais que o passo possível de um quadro', salto <= 1, `pior passo = ${f(salto * 100, 0)}% do teto`);
  ok('ninguém anda para trás', tras > -0.001, `${f(tras, 4)} m`);
  ok('troca de faixa sem pulo de lado', lado < 0.08, `${f(lado, 3)} m por quadro`);
  ok('velocidade desenhada muda macio', freada < 1.2, `maior troca entre quadros ${f(freada)} m/s`);
  ok('depois do corte de 2 s volta ao lugar', volta < 7, `em ${f(volta, 1)} s`);
  ok('atraso normal pequeno', atraso < 0.6 && erroFim < 0.6, `${f(atraso)} s; no fim ${f(erroFim)} s`);
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const srv = createServer((q, r) => {
  const p = join(resolve(dist ?? '.'), decodeURIComponent(q.url.split('?')[0]));
  const f = q.url.startsWith('/?') || q.url === '/' ? join(resolve(dist), 'index.html') : p;
  if (q.url.startsWith('/api') || !existsSync(f)) return void r.writeHead(404).end();
  r.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' }).end(readFileSync(f));
});
async function abre(w, h) {
  const { chromium } = createRequire(import.meta.url)('playwright');
  b ??= await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, locale: 'pt-BR' });
  const p = await c.newPage();
  await p.addInitScript((q) => { localStorage.setItem('bo-quality', q); localStorage.setItem('ouro-sem-filme', '1.0.0'); localStorage.setItem('bo-quality-detect', JSON.stringify({ v: '1.0.0', tier: +q, method: 'x', at: Date.now() })); }, NIVEL);
  await p.addInitScript({ path: 'scripts/ouro-app/muitos-pagina.js' });
  p.on('pageerror', (e) => (ruim++, console.log('erro', e.stack?.slice(0, 500))));
  await p.goto(`http://127.0.0.1:${PORTA}/?debug`);
  await p.waitForFunction(() => window.__ouro && document.querySelector('.oa-menu .sm-play') && !document.querySelector('.oa-abre'), null, { timeout: 120000 });
  await p.evaluate(() => document.querySelector('.oa-menu .sm-play').click());
  await p.waitForFunction(() => window.__ouro.stage === 'patio' && !document.querySelector('.oa-carga'), null, { timeout: 120000 });
  // carga que vai na carreta aberta ao desenho (granel): lonas com o nome de cada um
  await p.evaluate((carga) => { const o = window.__ouro, f = o.office.freights; const r = f.rows.filter((x) => x.key && f.jobOf(x.key)).sort((x, y) => f.jobOf(x.key).km - f.jobOf(y.key).km)[0]; void o.take({ ...f.jobOf(r.key), cargo: carga, sky: 'clear', hour: 10 }); }, process.env.CARGA ?? 'graos');
  // pula a cena da carga: por software ela levaria minutos
  await p.waitForFunction(() => { [...document.querySelectorAll('button')].find((q) => /pular/i.test(q.textContent) && q.offsetParent)?.click(); return window.__ouro.stage === 'dirigir' && !document.querySelector('.oa-carga'); }, null, { timeout: 200000, polling: 400 });
  // piloto simples no meio de uma reta comprida
  await p.evaluate((L) => {
    const o = window.__ouro, d = o.drive, g = d.rig, O = [0, 0, 0, 0, 0];
    let at = 1200, best = 9;
    for (let s = 1000; s < Math.min(d.road.L - 1500, 9000); s += 50) { let m = 0; for (let q = -160; q < 260; q += 20) { d.road.sample(s + q, O); m = Math.max(m, Math.abs(O[4])); } if (m < best) (best = m), (at = s); }
    window.__at = at;
    g.placeAt(at, -1.9); d.traffic.reset?.(at); d.fuel = 1;
    window.__v = 0;
    const L0 = o.hud.read.bind(o.hud);
    o.hud.read = () => { d.road.sample(g.s + 12, O); const f = L0(); return { ...f, gas: g.v < window.__v, brake: g.v > window.__v + 1.5, steer: Math.max(-1, Math.min(1, g.relYaw() * 2.2 + (g.lat + 1.9) * 0.12 - O[4] * 30)) }; };
    window.__muitos(L);
  }, elenco(19));
  return p;
}
try {
  if (!SO || SO === 'conta') conta();
  if (SO !== 'conta') await new Promise((r) => srv.listen(+PORTA, '127.0.0.1', r));
  if (!SO || SO === 'medida') {
    const p = await abre(800, 360);
    const tab = [];
    for (const n of N.split(',').map(Number)) {
      const tex0 = await p.evaluate(() => window.__texMB());
      await p.evaluate((n) => { const m = window.__m; m.poe(n, window.__ouro.drive.rig.s + 60, 300, 0, 0); m.f.length = 0; }, n);
      await sleep(n > 6 ? 14000 : 9000);
      const monta = await p.evaluate(() => window.__m.lê());
      await sleep(6000);
      const r = await p.evaluate(() => ({ ...window.__m.lê(), mb: window.__texMB(), vistos: [...window.__ouro.drive.mates.all.values()].filter((m) => m.on).length, niveis: window.__ouro.drive.mates.conta?.() }));
      tab.push({ n, ...r, piorMontagem: monta?.pior ?? 0 });
      console.log(n, JSON.stringify(tab.at(-1)));
      void tex0;
    }
    writeFileSync(join(dir, 'medida.json'), JSON.stringify(tab, null, 1));
    const z = tab[0], F = (x, n = 1) => x.toFixed(n);
    console.log('| amigos | chamadas | a mais | triângulos | texturas | textura MB (a mais) | JS dos amigos ms | pior quadro montando ms | passo+desenho ms |\n|---|---|---|---|---|---|---|---|---|');
    for (const r of tab) console.log(`| ${r.n} | ${r.chamadas} | +${r.chamadas - z.chamadas} | ${r.tri} | ${r.texturas} | ${F(r.mb)} (+${F(r.mb - z.mb)}) | ${F(r.amigos, 2)} | ${F(r.piorMontagem)} | ${F(r.passo + r.desenho)} |`);
    const u = tab.at(-1);
    if (u.n === 19 && z.n === 0) {
      ok('19 amigos: até 150 chamadas a mais', u.chamadas - z.chamadas <= 150, `+${u.chamadas - z.chamadas}`);
      ok('19 amigos: até 24 MB de textura a mais', u.mb - z.mb <= 24, `+${F(u.mb - z.mb)} MB`);
    }
    // andando de verdade, com a rede ruim e um corte de 2 s: o que aparece na tela não salta
    await p.evaluate(() => { window.__v = 16; const o = window.__ouro, m = window.__m; m.poe(19, o.drive.rig.s + 60, 300, 15, 2); });
    await sleep(8000);
    const pulos = await p.evaluate(async () => {
      const o = window.__ouro, m = window.__m, was = new Map(); let pior = 0, tras = 0, n = 0;
      const P = o.paint;
      o.paint = (dt) => { P(dt); n++; for (const q of o.drive.mates.all.values()) { const a = was.get(q.id); if (a !== undefined) { pior = Math.max(pior, (q.track.s - a) / (17 * 1.35 * dt + 0.1)); tras = Math.min(tras, q.track.s - a); } was.set(q.id, q.track.s); } };
      await new Promise((r) => setTimeout(r, 2000)); m.corte = performance.now() / 1000 + 2; await new Promise((r) => setTimeout(r, 12000));
      o.paint = P; return { pior, tras, n, gente: was.size };
    });
    // com o computador a poucos quadros por segundo o passo do jogo é cortado em 0,1 s; vale o teste numérico acima para o fino
    ok('na viagem de verdade ninguém anda para trás nem some', pulos.tras > -0.01 && pulos.gente === 19, JSON.stringify(pulos));
    await p.context().close();
  }
  if (!SO || SO === 'fotos') {
    const p = await abre(640, 320);
    await p.setViewportSize({ width: 1280, height: 640 });
    await p.evaluate(() => { const o = window.__ouro; window.__m.poe(19, o.drive.rig.s + 95, 210); });
    await sleep(25000);
    await p.screenshot({ path: join(dir, 'muitos-20.jpg'), type: 'jpeg', quality: 92, timeout: 90000 });
    console.log('foto', JSON.stringify(await p.evaluate(() => [window.__m.lê(), window.__ouro.drive.mates.conta?.()])));
  }
} catch (e) { ruim++; console.log('parou:', e.stack?.slice(0, 700)); await b?.contexts()[0]?.pages()[0]?.screenshot({ path: join(dir, 'parou.jpg'), type: 'jpeg', timeout: 60000 }).catch(() => {}); }
await b?.close(); srv.close();
console.log(ruim ? `${ruim} FALHARAM` : 'TUDO CERTO'); process.exit(ruim ? 1 : 0);
