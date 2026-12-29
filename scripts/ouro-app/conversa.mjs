/* CONVERSA DO COMBOIO NO APLICATIVO — servidor local e navegadores de verdade, com o microfone falso do Chromium.
 *   OURO_API=http://127.0.0.1:8991 APP=ouro BLOOP_TESTE=1 npx vite build --outDir /tmp/dist-comboio
 *   node scripts/ouro-app/conversa.mjs <pasta> /tmp/dist-comboio          três na sala por código: fala, escreve, silencia, cai, denuncia, bloqueia
 *   node scripts/ouro-app/conversa.mjs <pasta> /tmp/dist-comboio mural    dois na aba Online: sala de espera e largada juntos */
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir, dist, modo] = process.argv;
mkdirSync(dir, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'ouro-conversa-'));
const API = 'http://127.0.0.1:8991';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ruim = 0, b;
const ok = (n, c, x = '') => { if (!c) ruim++; console.log(`${c ? '✓' : '✗'} ${n}${x ? ' — ' + x : ''}`); };
const srv = spawn('npx', ['wrangler', 'dev', '--local', '--port', '8991', '--ip', '127.0.0.1', '--assets', resolve(dist), '--persist-to', join(tmp, 'kv'), '--show-interactive-dev-session=false'], { stdio: 'ignore', detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
try {
  for (let i = 0; i < 160 && !(await fetch(API + '/api/ouro/config').then((r) => r.ok, () => false)); i++) await sleep(500);
  b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const abre = async (nome, w = 800, h = 360) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, locale: 'pt-BR' });
    const p = await c.newPage();
    await p.addInitScript(() => {
      localStorage.setItem('bo-quality', '0'); localStorage.setItem('ouro-sem-filme', '1.0.0'); localStorage.setItem('bo-quality-detect', JSON.stringify({ v: '1.0.0', tier: 0, method: 'x', at: Date.now() }));
      // conta quantas vezes o jogo pede o microfone
      window.__mic = 0;
      const m = navigator.mediaDevices, g = m.getUserMedia.bind(m);
      m.getUserMedia = (o) => (window.__mic++, g(o));
    });
    p.on('pageerror', (e) => (ruim++, console.log(nome, 'erro', e.stack?.slice(0, 400))));
    await p.goto(API + '/?debug');
    await p.waitForFunction(() => window.__ouro && document.querySelector('.oa-menu .sm-play') && !document.querySelector('.oa-abre'), null, { timeout: 120000 });
    await p.evaluate(() => { const o = window.__ouro; document.querySelector('.oa-menu .sm-play').click(); return new Promise((r) => { const t = setInterval(() => o.stage === 'patio' && !document.querySelector('.oa-carga') && (clearInterval(t), r()), 200); }); });
    return p;
  };
  const foto = (p, n) => p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 92, timeout: 90000 });
  const toca = (p, s) => p.evaluate((s) => document.querySelector(s).click(), s);
  const aperta = (p, on) => p.evaluate((on) => (on ? document.querySelector('.oa-px') : window).dispatchEvent(new PointerEvent(on ? 'pointerdown' : 'pointerup', { bubbles: true, pointerId: 7 })), on);
  const papo = (p) => p.evaluate(() => { const q = window.__ouro.net?.papo; return q && { n: q.som.n, nivel: q.som.nivel(), noAr: q.noAr, falando: q.falando, linhas: document.querySelector('.oa-linhas').innerText, mic: window.__mic, bloq: q.bloqueados.length }; });
  const espera = (p, f, arg, ms = 30000) => p.waitForFunction(f, arg, { timeout: ms }).then(() => true, () => false);
  const naEstrada = (p) => p.waitForFunction(() => window.__ouro.stage === 'dirigir' && !document.querySelector('.oa-carga'), null, { timeout: 240000 });
  if (modo === 'mural') {
    const [A, B] = [await abre('A'), await abre('B', 560, 252)];
    for (const p of [A, B]) ok('mural ao vivo com a hora do servidor', await espera(p, () => window.__ouro.office.freights.feed.online));
    const igual = (p) => p.evaluate(() => window.__ouro.office.freights.rows.map((r) => r.key).filter((k) => k && !k.startsWith('4')).join());
    ok('os dois veem os mesmos fretes', (await igual(A)) === (await igual(B)), await igual(A));
    for (const p of [A, B]) await toca(p, '[data-k=tab][data-v=online]');
    await sleep(2500);
    await foto(A, 'm1-aba-online');
    const k = await A.evaluate(() => { const o = window.__ouro.office, f = o.freights.feed; const el = [...document.querySelectorAll('.oe-on [data-c]')].pop(); el.querySelector('[data-k=in]').click(); return el.dataset.c; });
    await espera(A, (k) => window.__ouro.office.freights.feed.crew.has(k), k);
    await B.evaluate((k) => document.querySelector(`.oe-on [data-c="${k}"] [data-k=in]`).click(), k);
    ok('os dois na mesma sala de espera', await espera(A, (k) => window.__ouro.office.freights.feed.crew.get(k)?.who.length === 2, k));
    await sleep(2500);
    await foto(A, 'm2-sala');
    await Promise.all([naEstrada(A), naEstrada(B)]);
    await espera(A, () => window.__ouro.net?.peers.length === 2);
    const v = (p) => p.evaluate(() => ({ sala: window.__ouro.net?.net.code, gente: window.__ouro.net?.peers.length, frete: window.__ouro.job.seed + ':' + window.__ouro.job.to, px: !!document.querySelector('.oa-px'), fr: !!document.querySelector('.oa-fr') }));
    const [x, y] = [await v(A), await v(B)];
    ok('largaram juntos, mesmo frete e mesma sala', x.gente === 2 && x.sala === y.sala && x.frete === y.frete && x.sala[0] === 'X', JSON.stringify([x, y]));
    ok('desconhecidos: sem rádio, com frases prontas', !x.px && !y.px && x.fr && y.fr);
    await toca(B, '.oa-fr'); await toca(B, '[data-f="4"]');
    ok('frase pronta chega', await espera(A, () => document.querySelector('.oa-linhas').innerText.includes('Valeu, parceiro')));
    await sleep(2500);
    await foto(A, 'm3-largada');
  } else {
    const [A, B, C] = [await abre('A'), await abre('B', 640, 288), await abre('C', 640, 288)];
    const entra = async (p, nome, code) => {
      await p.evaluate(() => { const o = window.__ouro; o.keep(); o.menu(); });
      await p.waitForSelector('.oa-turma', { timeout: 20000 });
      await toca(p, '.oa-turma');
      await p.fill('[data-nome]', nome);
      if (code) await p.fill('[data-code]', code);
      await toca(p, code ? '[data-entra]' : '[data-cria]');
      await p.waitForFunction(() => window.__ouro?.net && window.__ouro.stage === 'patio' && !document.querySelector('.oa-carga'), null, { timeout: 120000 });
    };
    await entra(A, 'Zé da Boleia');
    const code = await A.evaluate(() => document.querySelector('.oa-selo b').textContent);
    await entra(B, 'Carreteira', code);
    await entra(C, 'Tonho', code);
    ok('três na sala pelo código', await espera(A, () => window.__ouro.net.peers.length === 3), code);
    // voz desligada de fábrica
    await aperta(A, true); await aperta(A, false);
    await sleep(700);
    ok('voz desligada: aparece o aviso para os pais e o microfone não é pedido', (await A.locator('.oa-pais').count()) === 1 && (await papo(A)).mic === 0);
    await foto(A, '1-aviso-pais');
    await toca(A, '.oa-pais [data-sim]');
    ok('ligar também não pede o microfone', (await papo(A)).mic === 0);
    await aperta(B, true); await aperta(B, false); await sleep(300); await toca(B, '.oa-pais [data-sim]');
    // fala
    const fala = async (p, ms, meio) => { await aperta(p, true); await espera(p, () => window.__ouro.net.papo.falando); await sleep(ms); await meio?.(); await aperta(p, false); };
    let nivel = 0, quem = '';
    await fala(A, 3500, async () => { for (let i = 0; i < 14; i++) { const q = await papo(B); nivel = Math.max(nivel, q.nivel); quem ||= q.linhas; await sleep(120); } await foto(B, '2-ouvindo-B'); await foto(A, '2-falando-A'); });
    const [ra, rb, rc] = [await papo(A), await papo(B), await papo(C)];
    ok('primeiro toque pediu o microfone uma vez', ra.mic === 1);
    ok('B ouve A: pedaços tocados e som saindo', rb.n >= 8 && nivel > 0.01, `${rb.n} pedaços, volume ${nivel.toFixed(3)}, tela: ${quem.trim()}`);
    ok('nome de quem fala aparece', quem.includes('Zé da Boleia'));
    ok('C não ligou o rádio: nada chega', rc.n === 0);
    // negado: o jogo segue
    await C.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('x', 'NotAllowedError')); localStorage.setItem('ouro-voz', '1'); });
    await aperta(C, true); await sleep(900); await aperta(C, false);
    ok('microfone negado: avisa e o jogo segue', (await papo(C)).linhas.includes('Sem microfone') && (await C.evaluate(() => window.__ouro.stage === 'patio')));
    // frases e texto
    await toca(B, '.oa-fr'); await sleep(200); await foto(B, '3-frases'); await toca(B, '[data-f="2"]');
    ok('frase pronta de B chega a A e C', (await espera(A, () => document.querySelector('.oa-linhas').innerText.includes('Me espera'))) && (await espera(C, () => document.querySelector('.oa-linhas').innerText.includes('Me espera'))));
    const escreve = async (p, x) => { await toca(p, '.oa-fr'); await p.fill('.oa-frases input', x); await p.evaluate(() => document.querySelector('.oa-frases form').requestSubmit()); };
    await escreve(C, 'bora tomar um café');
    ok('texto livre de C chega a A', await espera(A, () => document.querySelector('.oa-linhas').innerText.includes('bora tomar um café')));
    await escreve(C, 'meu zap 51 99999 8888');
    ok('telefone barrado, só C é avisado', (await espera(C, () => document.querySelector('.oa-linhas').innerText.includes('telefone'))) && !(await papo(A)).linhas.includes('9999'));
    await foto(A, '4-patio');
    // estrada: os três lado a lado
    await A.evaluate(() => { const o = window.__ouro, f = o.office.freights; const r = f.rows.filter((x) => x.key && f.jobOf(x.key)).sort((x, y) => f.jobOf(x.key).km - f.jobOf(y.key).km)[0]; void o.take(f.jobOf(r.key)); });
    await Promise.all([A, B, C].map(naEstrada));
    await espera(A, () => window.__ouro.drive.mates.all.size === 2);
    await sleep(4000);
    await A.evaluate(() => { const d = window.__ouro.drive; d.look.yaw = 2.5; d.look.pitch = 0.12; });
    await sleep(2500);
    await foto(A, '5-largada');
    const poe = (p, s, lat) => p.evaluate(([s, lat]) => { const o = window.__ouro, d = o.drive; d.rig.placeAt(s, lat); d.traffic.reset?.(s); const L0 = o.hud.read.bind(o.hud); o.hud.read = () => ({ ...L0(), gas: false, brake: true, steer: 0 }); }, [s, lat]);
    await poe(A, 1500, -1.9); await poe(B, 1500, 1.9); await poe(C, 1524, -1.9);
    ok('A vê os dois, inteiros (não fantasmas)', await espera(A, () => { const m = [...window.__ouro.drive.mates.all.values()]; return m.length === 2 && m.every((x) => x.on && !x.ghost && x.k > 0.9); }, null, 60000), JSON.stringify(await A.evaluate(() => [...window.__ouro.drive.mates.all.values()].map((m) => [m.name, +m.track.s.toFixed(0), +m.track.x[0].toFixed(1), m.ghost]))));
    for (const [n, y, q] of [['6-lado-a-lado', 2.55, 0.1], ['6-lado-a-lado-b', -2.3, 0.14]]) { await A.evaluate(([y, q]) => { const d = window.__ouro.drive; d.look.yaw = y; d.look.pitch = q; }, [y, q]); await sleep(2600); await foto(A, n); }
    // rádio da cabine aceso
    await A.evaluate(() => { const d = window.__ouro.drive; d.view = 'cabine'; d.look.yaw = d.look.pitch = 0; });
    await sleep(2500);
    let t = null;
    for (let i = 0; i < 24; i++) {
      t = await A.evaluate(() => { const q = window.__ouro.net.papo, d = window.__ouro.drive; const x = q.tela; if (Math.abs(x.y - 0.35) > 0.08) d.look.pitch += (0.35 - x.y) * 0.5; if (Math.abs(x.x - 0.5) > 0.08) d.look.yaw += (0.5 - x.x) * 0.5; return { ...x, yaw: d.look.yaw, pitch: d.look.pitch, px: !!d.truck.nodes.px?.children.length }; });
      await sleep(300);
    }
    await fala(B, 2500, async () => foto(A, '7-cabine-ouvindo'));
    ok('rádio PX está na cabine e na tela', t.px && t.x > 0 && t.x < 1, JSON.stringify(t));
    await sleep(2500);
    const antes = (await papo(A)).falando;
    await A.evaluate((t) => document.querySelector('.ot-root').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 9, clientX: t.x * innerWidth, clientY: t.y * innerHeight })), t);
    ok('apertar o aparelho da cabine também fala', !antes && (await espera(A, () => window.__ouro.net.papo.falando, null, 5000)));
    await sleep(600); await foto(A, '8-cabine-falando'); await aperta(A, false);
    await A.evaluate(() => { const d = window.__ouro.drive; d.view = 'fora'; d.look.yaw = d.look.pitch = 0; });
    // silenciar
    await sleep(1500);
    await toca(A, '.oa-selo'); await sleep(400);
    await foto(A, '9-gente');
    const id = (n) => A.evaluate((n) => [...document.querySelectorAll('.oa-pessoa')].find((e) => e.innerText.includes(n)).dataset.id, n);
    const [idB, idC] = [await id('Carreteira'), await id('Tonho')];
    await toca(A, `[data-id="${idB}"] [data-k=cala]`);
    const n0 = (await papo(A)).n;
    await fala(B, 1800);
    ok('silenciei B: não ouço mais', (await papo(A)).n === n0);
    await toca(A, `[data-id="${idB}"] [data-k=cala]`);
    await fala(B, 1800); await sleep(500);
    ok('ouvir de novo: volta', (await papo(A)).n > n0);
    await toca(A, `[data-id="${idC}"] [data-k=den]`); await sleep(300); await foto(A, '10-denuncia'); await toca(A, '[data-m=texto]');
    ok('denúncia enviada', await espera(A, () => document.querySelector('.oa-linhas').innerText.includes('Denúncia enviada')));
    // cai a rede e volta
    await C.context().setOffline(true); await C.evaluate(() => dispatchEvent(new Event('offline')));
    await sleep(8000);
    ok('C sem rede: o jogo dele segue e o caminhão não some para A', (await C.evaluate(() => window.__ouro.stage === 'dirigir' && !!window.__ouro.net)) && (await A.evaluate(() => window.__ouro.drive.mates.all.size === 2)));
    await C.context().setOffline(false); await C.evaluate(() => dispatchEvent(new Event('online')));
    await espera(C, () => window.__ouro.net.net.online, null, 40000);
    await sleep(800);
    await toca(C, '.oa-fr'); await toca(C, '[data-f="3"]');
    ok('C voltou: a conversa dele chega', await espera(A, () => document.querySelector('.oa-linhas').innerText.includes('Segue o comboio')));
    const c0 = (await papo(C)).n;
    await fala(B, 1800); await sleep(600);
    ok('C voltou: o rádio dele também', (await papo(C)).n > c0 || (await C.evaluate(() => localStorage.getItem('ouro-voz'))) !== '1', `${c0} → ${(await papo(C)).n}`);
    // bloquear: quem criou a sala bloqueia, a pessoa sai e o caminhão some
    await toca(A, '.oa-selo'); await sleep(300);
    await toca(A, `[data-id="${idC}"] [data-k=bloq]`);
    ok('bloqueado: o caminhão de C some para A e C segue sozinho', (await espera(A, () => window.__ouro.drive.mates.all.size === 1)) && (await espera(C, () => !window.__ouro.net && window.__ouro.stage === 'dirigir')));
    await sleep(400); await foto(A, '11-bloqueado');
    await toca(A, '[data-k=sai]');
    ok('sair do comboio volta ao menu, sem sobrar botão', await espera(A, () => document.querySelector('.oa-menu') && !document.querySelector('.oa-papo,.oa-selo'), null, 60000));
  }
} catch (e) {
  ok('roteiro até o fim', false, e.message.slice(0, 500));
} finally {
  await b?.close();
  try { process.kill(-srv.pid); } catch { /* já fechou */ }
}
process.exitCode = ruim ? 1 : 0;
