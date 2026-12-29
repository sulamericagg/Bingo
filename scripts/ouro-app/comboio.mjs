/* COMBOIO NO APLICATIVO — servidor local de verdade e dois aparelhos: um cria, o outro entra pelo código, dirigem 1 minuto
 * e se veem; um fica 10 s sem rede numa curva e volta. Prova também que sem servidor o botão não aparece.
 *   OURO_API=http://127.0.0.1:8991 APP=ouro BLOOP_TESTE=1 npx vite build --outDir /tmp/dist-comboio && node scripts/ouro-app/comboio.mjs <pasta> /tmp/dist-comboio */
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir, dist] = process.argv;
mkdirSync(dir, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'ouro-comboio-'));
const API = 'http://127.0.0.1:8991';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ruim = 0, b;
const ok = (n, c, x = '') => { if (!c) ruim++; console.log(`${c ? '✓' : '✗'} ${n}${x ? ' — ' + x : ''}`); };
const srv = spawn('npx', ['wrangler', 'dev', '--local', '--port', '8991', '--ip', '127.0.0.1', '--assets', resolve(dist), '--persist-to', join(tmp, 'kv'), '--show-interactive-dev-session=false'], { stdio: 'ignore', detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
try {
  for (let i = 0; i < 160 && !(await fetch(API + '/api/ouro/config').then((r) => r.ok, () => false)); i++) await sleep(500);
  console.log('ajustes do servidor:', await fetch(API + '/api/ouro/config').then((r) => r.text()));
  b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const abre = async (nome) => {
    const c = await b.newContext({ viewport: { width: 800, height: 360 }, hasTouch: true, isMobile: true, locale: 'pt-BR' });
    const p = await c.newPage();
    await p.addInitScript(() => { localStorage.setItem('bo-quality', '0'); localStorage.setItem('ouro-sem-filme', '1.0.0'); localStorage.setItem('bo-quality-detect', JSON.stringify({ v: '1.0.0', tier: 0, method: 'x', at: Date.now() })); });
    p.on('pageerror', (e) => (ruim++, console.log(nome, 'erro', e.stack?.slice(0, 400))));
    await p.goto(API + '/?debug');
    await p.waitForFunction(() => window.__ouro && document.querySelector('.oa-menu .sm-play') && !document.querySelector('.oa-abre'), null, { timeout: 120000 });
    p.nome = nome;
    return p;
  };
  const vaga = (p) => p.evaluate(() => { const o = window.__ouro; document.querySelector('.oa-menu .sm-play').click(); return new Promise((r) => { const t = setInterval(() => o.stage === 'patio' && !document.querySelector('.oa-carga') && (clearInterval(t), o.keep(), o.menu(), r()), 200); }); });
  const foto = (p, n) => p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 92, timeout: 90000 });
  const A = await abre('A');
  ok('sem transportadora ainda: botão do comboio não aparece', !(await A.locator('.oa-turma').count()));
  await vaga(A);
  await A.waitForSelector('.oa-turma', { timeout: 20000 });
  await foto(A, '1-menu');
  const B = await abre('B');
  await vaga(B);
  const entra = async (p, nome, code) => {
    await p.evaluate(() => document.querySelector('.oa-turma').click());
    await p.fill('[data-nome]', nome);
    if (code) await p.fill('[data-code]', code.toLowerCase());
    if (!code) await foto(p, '2-porta');
    await p.evaluate((c) => document.querySelector(c ? '[data-entra]' : '[data-cria]').click(), !!code);
    await p.waitForFunction(() => window.__ouro?.net && window.__ouro.stage === 'patio' && !document.querySelector('.oa-carga'), null, { timeout: 90000 });
  };
  await entra(A, 'Zé da Boleia');
  const code = await A.evaluate(() => document.querySelector('.oa-selo b').textContent);
  ok('A criou e o código aparece', /^[A-HJ-NP-Z2-9]{5}$/.test(code), code);
  await entra(B, 'Carreteira', code);
  await A.waitForFunction(() => window.__ouro.net.peers.length === 2, null, { timeout: 15000 });
  ok('B entrou pelo código', true, (await A.evaluate(() => window.__ouro.net.peers.map((p) => p.name).join(' e '))));
  await sleep(2500);
  await foto(A, '3-patio-lider');
  await foto(B, '4-patio-amigo');
  // o líder pega um frete; os dois abrem a mesma estrada
  await A.evaluate(() => { const o = window.__ouro, f = o.office.freights; const r = f.rows.filter((x) => x.key && f.jobOf(x.key)).sort((x, y) => f.jobOf(x.key).km - f.jobOf(y.key).km)[0]; void o.take(f.jobOf(r.key)); });
  for (const p of [A, B]) await p.waitForFunction(() => window.__ouro.stage === 'dirigir' && !document.querySelector('.oa-carga'), null, { timeout: 200000 });
  ok('mesma estrada nos dois', (await A.evaluate(() => window.__ouro.job.seed + ':' + window.__ouro.job.to)) === (await B.evaluate(() => window.__ouro.job.seed + ':' + window.__ouro.job.to)));
  // leva os dois para antes da curva mais fechada do primeiro trecho e solta: cada um dirige o seu, com um piloto simples
  const curva = await A.evaluate(() => { const r = window.__ouro.drive.road, O = [0, 0, 0, 0, 0]; let m = 0, s0 = 900; for (let s = 1000; s < Math.min(r.L - 1200, 9000); s += 10) { r.sample(s, O); const k = Math.abs(O[4]); if (k > m) (m = k), (s0 = s); } return { s: s0, raio: Math.round(1 / m) }; });
  console.log('curva em', curva.s, 'm, raio', curva.raio, 'm');
  const solta = (p, s) => p.evaluate((s) => {
    const o = window.__ouro, d = o.drive, g = d.rig, O = [0, 0, 0, 0, 0];
    g.placeAt(s, -1.9); d.traffic.reset?.(s); d.fuel = 1;
    window.__meu = [];
    const L0 = o.hud.read.bind(o.hud);
    o.hud.read = () => { d.road.sample(g.s + 12, O); const f = L0(); window.__meu.push([g.s, g.lat]); return { ...f, gas: g.v < 17, brake: g.v > 20, steer: Math.max(-1, Math.min(1, g.relYaw() * 2.2 + (g.lat + 1.9) * 0.12 - O[4] * 30)) }; };
  }, s);
  const S0 = curva.s - 330;
  await solta(A, S0);
  await solta(B, S0 + 30);
  const vendo = (p) => p.evaluate(() => { const o = window.__ouro, m = [...o.drive.mates.all.values()][0]; return m && { s: m.track.s, lat: m.track.x[0], v: m.track.v, eu: o.drive.rig.s, on: m.on, nome: m.name, ghost: m.ghost, ping: o.net.ping }; });
  await sleep(9000);
  const [va, vb] = [await vendo(A), await vendo(B)];
  ok('A vê B andando', va?.on && va.v > 3, JSON.stringify(va));
  ok('B vê A andando', vb?.on && vb.v > 3, JSON.stringify(vb));
  await foto(A, '5-estrada-A');
  // B perto da curva: cai a rede por 10 s
  await B.waitForFunction((s) => window.__ouro.drive.rig.s > s, curva.s - 60, { timeout: 120000 });
  await A.evaluate(() => { const o = window.__ouro; window.__visto = []; const m = [...o.drive.mates.all.values()][0]; const t0 = performance.now(); window.__vt = setInterval(() => window.__visto.push([(performance.now() - t0) / 1000, m.track.s, m.track.x[0], m.track.volta ? 1 : 0, o.drive.mates.all.size]), 50); });
  await B.context().setOffline(true);
  await B.evaluate(() => dispatchEvent(new Event('offline')));
  const caiu = await B.evaluate(() => window.__ouro.drive.rig.s);
  await sleep(9000);
  await foto(B, '6-sem-rede-B');
  await foto(A, '6-sem-rede-A');
  await sleep(600);
  const voltou = await B.evaluate(() => window.__ouro.drive.rig.s);
  await B.context().setOffline(false);
  await B.evaluate(() => dispatchEvent(new Event('online')));
  await A.waitForFunction(() => window.__visto.some((v) => v[3]), null, { timeout: 30000 }).catch(async (e) => {
    const q = (p) => p.evaluate(() => { const o = window.__ouro, n = o.net; return n && { gente: n.net.peers.length, online: n.net.online, rx: n.rx, tx: n.tx, trilha: n.trilha?.length, mates: [...(o.drive.mates?.all.values() ?? [])].map((m) => [m.track.s, m.track.last, m.track.play, m.track.q.length, m.track.age]), selo: document.querySelector('.oa-selo')?.innerText }; });
    console.log('A', JSON.stringify(await q(A)), 'B', JSON.stringify(await q(B)), JSON.stringify((await A.evaluate(() => window.__visto)).filter((_, i) => i % 40 === 0)));
    throw e;
  });
  await sleep(1500);
  await foto(A, '7-refazendo-A');
  await A.waitForFunction(() => !window.__visto.at(-1)[3], null, { timeout: 30000 });
  await sleep(1000);
  const visto = await A.evaluate(() => (clearInterval(window.__vt), window.__visto));
  const meu = await B.evaluate(() => window.__meu);
  const naVolta = visto.filter((v) => v[3]);
  let pior = 0, salto = 0;
  const det = [];
  for (const [t, s, lat] of naVolta) { const i = meu.findIndex((c) => c[0] >= s); if (i < 1) continue; const [a, c] = [meu[i - 1], meu[i]]; pior = Math.max(pior, Math.abs(a[1] + ((c[1] - a[1]) * (s - a[0])) / (c[0] - a[0] || 1) - lat)); det.push([+(t - naVolta[0][0]).toFixed(1), Math.round(s), +lat.toFixed(2), +(a[1] + ((c[1] - a[1]) * (s - a[0])) / (c[0] - a[0] || 1)).toFixed(2)]); }
  for (let i = 1; i < visto.length; i++) salto = Math.max(salto, visto[i][1] - visto[i - 1][1]);
  console.log('tempo, posição, lado visto, lado real:', JSON.stringify(det));
  ok('B andou sem rede na curva', voltou - caiu > 30, `de ${caiu.toFixed(0)} a ${voltou.toFixed(0)} m`);
  ok('o caminhão de B não sumiu para A', visto.every((v) => v[4] === 1));
  ok('na volta refez o caminho de B pela pista', naVolta.length > 5 && pior < 0.5, `${naVolta.length} instantes em ${(naVolta.at(-1)[0] - naVolta[0][0]).toFixed(1)} s, maior desvio do trajeto real ${pior.toFixed(2)} m, maior passo ${salto.toFixed(1)} m`);
  await sleep(25000);
  const [fa, fb] = [await vendo(A), await vendo(B)];
  ok('depois de tudo os dois seguem juntos', fa?.v > 3 && fb?.v > 3 && Math.abs(fa.s - (await B.evaluate(() => window.__ouro.drive.rig.s))) < 40, JSON.stringify([fa, fb]));
  await foto(B, '8-fim-B');
  await B.evaluate(() => window.__ouro.menu());
  await A.waitForFunction(() => !window.__ouro.drive.mates.all.size, null, { timeout: 8000 });
  ok('B saiu porque quis: some na hora', true);
} catch (e) {
  ok('roteiro até o fim', false, e.message.slice(0, 500));
} finally {
  await b?.close();
  try { process.kill(-srv.pid); } catch { /* já fechou */ }
}
process.exitCode = ruim ? 1 : 0;
