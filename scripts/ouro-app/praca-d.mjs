/* SERVIDORES ABERTOS — servidor local de verdade.
 * parte 1 (rápida): lista, presença, mesmo mural nos dois lados, frete pego some para o outro, sala de espera larga com o mesmo código, separação entre servidores
 * parte 2 (TELA=1): dois aparelhos entram no Servidor 1 pela tela, sentam no mesmo frete e largam na mesma estrada
 *   OURO_API=http://127.0.0.1:8992 APP=ouro BLOOP_TESTE=1 npx vite build --outDir <dist> && [TELA=1] node scripts/ouro-app/praca.mjs <pasta> <dist> */
import { createRequire } from 'node:module';
import { spawn, execSync } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const [, , dir, dist] = process.argv;
mkdirSync(dir, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'ouro-praca-'));
const API = 'http://127.0.0.1:8992', WS = 'ws://127.0.0.1:8992/api/ouro';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ruim = 0, b;
const ok = (n, c, x = '') => { if (!c) ruim++; console.log(`${c ? '✓' : '✗'} ${n}${x ? ' — ' + x : ''}`); };
const srv = spawn('npx', ['wrangler', 'dev', '--local', '--port', '8992', '--ip', '127.0.0.1', '--assets', resolve(dist), '--persist-to', join(tmp, 'kv'), '--show-interactive-dev-session=false'], { stdio: 'ignore', detached: true });
const lista = async () => (await (await fetch(API + '/api/ouro/servidores')).json()).lista;
const id = (n) => 'v' + String(n).padStart(32, '0');
const abre = (path) => new Promise((res, rej) => { const w = new WebSocket(WS + path); w.L = []; w.onmessage = (e) => { w.L.push(JSON.parse(e.data)); res(w); }; w.onerror = () => rej(new Error('não abriu ' + path)); });
const vem = async (w, f, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { const m = w.L.find(f); if (m) return m; await sleep(50); } return null; };
try {
  for (let i = 0; i < 160 && !(await fetch(API + '/api/ouro/config').then((r) => r.ok, () => false)); i++) await sleep(400);
  if (!process.env.TELA) {
    execSync(`npx esbuild scripts/ouro-app/praca-lotes.ts --bundle --platform=neutral --format=esm --loader:.webp=empty --loader:.css=empty --loader:.woff2=empty "--define:import.meta.env={}" --outfile=${tmp}/l.mjs --log-level=error`);
    const { lotes, sala } = await import(tmp + '/l.mjs');
    const L0 = await lista();
    ok('sempre mostra 3 servidores, vazios', L0.length === 3 && L0.every((q) => q.gente === 0 && q.max === 100), JSON.stringify(L0));
    const p1 = await abre('/presenca/1?id=' + id(1)), p2 = await abre('/presenca/1?id=' + id(2)), p3 = await abre('/presenca/2?id=' + id(3));
    await sleep(200);
    ok('conta quem está em cada um', (await lista()).map((q) => q.gente).join() === '2,1,0');
    ok('avisa quem já estava', !!(await vem(p1, (m) => m.t === 'gente' && m.n === 2)));
    const q = (n, s = 1, c = 28) => abre(`/praca/${s}/${c}?id=${id(n)}&name=Zeca${n}&skin=ouro&firm=1&truck=bicudo`);
    const [a, c, o] = [await q(1), await q(2), await q(3, 2)];
    const now = a.L[0].now;
    ok('os dois recebem a mesma hora', Math.abs(a.L[0].now - c.L[0].now) < 2);
    // cidade 28 só existe no mapa de verdade: prova que o servidor conhece as cidades do aplicativo
    const k = lotes(28, now)[0];
    a.send(JSON.stringify({ t: 'take', k }));
    const t1 = await vem(c, (m) => m.t === 'took' && m.k === k);
    ok('um pega o frete e o outro vê quem pegou', t1?.name === 'Zeca1', JSON.stringify(t1));
    c.send(JSON.stringify({ t: 'take', k }));
    ok('o segundo não consegue pegar o mesmo', (await vem(c, (m) => m.t === 'no' && m.k === k))?.why !== undefined);
    ok('no outro servidor o frete continua lá', !o.L.some((m) => m.t === 'took'));
    const s = sala(28, now);
    a.send(JSON.stringify({ t: 'sit', k: s })); await sleep(300); c.send(JSON.stringify({ t: 'sit', k: s }));
    ok('os dois na mesma sala de espera', (await vem(a, (m) => m.t === 'crew' && m.r?.who.length === 2)) !== null);
    console.log('esperando os 45 s da sala…');
    const [g1, g2] = await Promise.all([vem(a, (m) => m.t === 'go', 50000), vem(c, (m) => m.t === 'go', 50000)]);
    ok('largam juntos com o mesmo código', !!g1 && g1.code === g2?.code && g1.who.length === 2, g1?.code);
    p1.close(); await sleep(400);
    ok('saiu: a vaga volta', (await lista()).map((z) => z.gente).join() === '1,1,0');
  } else {
    const { chromium } = createRequire(import.meta.url)('playwright');
    b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const tela = async (nome) => {
      const c = await b.newContext({ viewport: { width: 800, height: 360 }, hasTouch: true, isMobile: true, locale: 'pt-BR' });
      const p = await c.newPage();
      await p.addInitScript(() => { localStorage.setItem('bo-quality', '0'); localStorage.setItem('ouro-sem-filme', '1.0.0'); localStorage.setItem('bo-quality-detect', JSON.stringify({ v: '1.0.0', tier: 0, method: 'x', at: Date.now() })); });
      p.on('pageerror', (e) => (ruim++, console.log(nome, 'erro', e.stack?.slice(0, 400))));
      await p.goto(API + '/?debug');
      await p.waitForFunction(() => window.__ouro && document.querySelector('.oa-menu .sm-play') && !document.querySelector('.oa-abre'), null, { timeout: 90000 });
      // cria a empresa e volta ao menu
      await p.evaluate(() => { const o = window.__ouro; document.querySelector('.oa-menu .sm-play').click(); return new Promise((r) => { const t = setInterval(() => o.stage === 'patio' && !document.querySelector('.oa-carga') && (clearInterval(t), o.keep(), o.menu(), r()), 200); }); });
      await p.waitForSelector('.oa-online', { timeout: 20000 });
      if (nome === 'A') await p.screenshot({ path: `${dir}/1-menu.jpg`, type: 'jpeg', quality: 92 });
      await p.click('.oa-online');
      await p.fill('[data-nome]', nome === 'A' ? 'Zé da Boleia' : 'Carreteira');
      await p.waitForSelector('.oa-srv', { timeout: 10000 });
      await p.screenshot({ path: `${dir}/2-servidores-${nome}.jpg`, type: 'jpeg', quality: 92 });
      await p.click('.oa-srv[data-n="1"]');
      await p.waitForFunction(() => window.__ouro.stage === 'patio' && window.__ouro.office?.freights?.feed.online && !document.querySelector('.oa-carga'), null, { timeout: 60000 });
      return p;
    };
    const [A, B] = await Promise.all([tela('A'), tela('B')]);
    ok('os dois entraram no Servidor 1', (await lista())[0].gente === 2, await A.evaluate(() => document.querySelector('.oa-selo')?.textContent));
    await A.screenshot({ path: `${dir}/3-mural.jpg`, type: 'jpeg', quality: 92 });
    const lotes = (p) => p.evaluate(() => window.__ouro.office.freights.rows.map((r) => r.key).join());
    ok('mesmos fretes nas duas telas', (await lotes(A)) === (await lotes(B)), await lotes(A));
    const senta = (p) => p.evaluate(() => { const f = window.__ouro.office.freights, r = f.rows.find((x) => x.key && f.jobOf(x.key)?.crew); f.take(r.key); return r.key; });
    ok('aba Online aparece', await A.evaluate(() => !!document.querySelector('.oe-top nav [data-v=online]')?.offsetParent));
    await senta(A); await sleep(900);
    for (const p of [A, B]) if (p === B) await senta(B);
    await sleep(1500);
    for (const p of [A, B]) await p.evaluate(() => [...document.querySelectorAll('.oe-go')].filter((q) => q.offsetParent).at(-1)?.click());
    await sleep(4000);
    await B.screenshot({ path: `${dir}/4-sala.jpg`, type: 'jpeg', quality: 92 });
    ok('dois na sala de espera', (await A.evaluate(() => [...window.__ouro.office.freights.feed.crew.values()][0]?.who.length)) === 2);
    for (const p of [A, B]) await p.waitForFunction(() => window.__ouro.stage === 'dirigir' && !document.querySelector('.oa-carga'), null, { timeout: 150000 });
    const est = (p) => p.evaluate(() => [window.__ouro.job.seed, window.__ouro.job.to, window.__ouro.net?.peers.length, window.__ouro.drive.mates?.all.size].join());
    await sleep(2500);
    ok('mesma estrada, um vendo o outro', (await est(A)) === (await est(B)) && (await est(A)).endsWith(',2,1'), `${await est(A)} | ${await est(B)}`);
    await A.screenshot({ path: `${dir}/5-estrada-A.jpg`, type: 'jpeg', quality: 92, timeout: 90000 });
    await B.screenshot({ path: `${dir}/5-estrada-B.jpg`, type: 'jpeg', quality: 92, timeout: 90000 });
    const D = (p) => p.evaluate(() => { const o = window.__ouro, m = [...o.drive.mates.all.values()][0]; const V = m.mats.slice(0, 400); const cont = {}; for (const [q, , g] of V) { let v = q.visible, r = q; while (r.parent) { r = r.parent; v = v && r.visible; } const k = [v, q.material === g ? 'fantasma' : 'inteiro', q.material.opacity, q.material.transparent, q.layers.mask, q.material.type, q.material.alphaTest, !!q.material.userData.fade].join(); cont[k] = (cont[k] ?? 0) + 1; } return { ghost: m.ghost, k: m.k, age: m.track.age, lag: m.track.lag, flags: m.flags, s: m.track.s, eu: o.drive.rig.s, x: m.track.x, pos: m.pal.root.position.toArray(), cam: o.drive.camera?.position.toArray(), cont }; });
    for (const q of [0, 1]) { console.log(JSON.stringify(await D(A))); await A.screenshot({ path: `${dir}/d${q}.jpg`, type: 'jpeg', quality: 92, timeout: 90000 }); if (!q) { await A.evaluate(() => { const m = [...window.__ouro.drive.mates.all.values()][0]; for (const x of m.mats) x[2] = x[1]; m.seen = !m.seen; }); await sleep(2500); } }
    ok('ninguém perdeu o lugar no servidor', (await lista())[0].gente === 2);
  }
} catch (e) { ruim++; console.log('parou:', e.stack?.slice(0, 500)); if (b) for (const [i, c] of b.contexts().entries()) await c.pages()[0]?.screenshot({ path: `${dir}/parou-${i}.jpg`, type: 'jpeg', timeout: 60000 }).catch(() => {}); }
await b?.close(); try { process.kill(-srv.pid); } catch { /* já saiu */ }
console.log(ruim ? `${ruim} FALHARAM` : 'TUDO CERTO'); process.exit(ruim ? 1 : 0);
