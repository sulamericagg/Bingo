// PAUSA E VIAGEM GUARDADA: Continuar, Ajustes, Menu principal e Salvar e sair, com o jogo fechado de verdade no meio (página nova).
//   node --import ./scripts/ouro-app/aviao.mjs scripts/dev/ouro-pausa.mjs <pasta> http://ouro.local/     (aplicativo, sem rede)
//   node scripts/dev/ouro-pausa.mjs <pasta> [url]                                                         (Bloop World)      VISTA=915x412
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir, url = 'http://127.0.0.1:5398/'] = process.argv;
mkdirSync(dir, { recursive: true });
const [W, H] = (process.env.VISTA ?? '915x412').split('x').map(Number);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let nok = 0;
const ok = (n, v, d = '') => { if (!v) nok++; console.log(`${v ? '✓' : '✗'} ${n}${d ? ' — ' + d : ''}`); };
const VER = JSON.parse(readFileSync('package.json')).version;
try {
  const cx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'pt-BR' });
  await cx.addInitScript((v) => {
    if (!localStorage.getItem('bo-quality')) localStorage.setItem('bo-quality', '1');
    localStorage.setItem('bo-quality-detect', JSON.stringify({ v, tier: 1, at: Date.now() }));
    addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.ads-dbg,.ob-root,.bo-intro,.gfxc{display:none!important}'; document.head.appendChild(s); });
    window.WebSocket = class extends EventTarget { send() {} close() {} };
  }, VER);
  const abre = async (entra = true) => {
    const p = await cx.newPage();
    p.on('pageerror', (e) => ok('sem erro na página', false, e.message.slice(0, 300)));
    await p.goto(url + '?debug&intro=0');
    await p.waitForFunction(() => window.__bloop, null, { timeout: 90000 });
    await p.evaluate(() => { document.querySelectorAll('.ob-root').forEach((e) => e.remove()); void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === 'ouro')); });
    await p.waitForFunction(() => window.__ouro && document.querySelector('.ot-root .sm-play') && !document.querySelector('.oa-abre'), null, { timeout: 200000 });
    if (entra) await p.evaluate(() => document.querySelector('.ot-root .sm-play').click());
    return p;
  };
  const foto = (p, n) => p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 92, timeout: 90000 });
  const est = (p, s) => p.waitForFunction((s) => window.__ouro.stage === s && !document.querySelector('.ot-shut'), s, { timeout: 300000 });
  const toca = (p, k) => p.evaluate((k) => { const e = document.querySelector(`.ot-pz [data-${k}]`); const r = e.getBoundingClientRect(); const em = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); if (!em?.closest(`[data-${k}]`)) throw new Error('botão coberto: ' + k); e.click(); }, k);
  // tudo o que tem de voltar; carreta e caminhão em x/z de verdade
  const le = (p) => p.evaluate(() => { const o = window.__ouro, d = o.drive, g = d.rig, u = g.tl[0], q = (v) => +v.toFixed(3); return { s: q(g.s), lat: q(g.lat), rumo: q(g.relYaw()), x: q(g.tr.x), z: q(g.tr.z), cx: q(u.x), cz: q(u.z), cr: q(u.yaw), engatada: g.coupled, carga: d.load, avaria: q(g.dmg), estragoCarga: q(d.goods), multa: o.fines, seg: q(o.sec), hora: q(d.hour), chuva: q(d.rain), tanque: q(d.fuel), grana: o.sv.money, dia: o.sv.day, frete: JSON.stringify(o.job) }; });
  const TOL = { s: 0.4, lat: 0.1, rumo: 0.02, x: 0.4, z: 0.4, cx: 0.4, cz: 0.4, cr: 0.02, avaria: 0.2, estragoCarga: 0.2, seg: 0.8, hora: 0.02, chuva: 0.03, tanque: 0.005 };
  const igual = (n, a, c) => { const dif = Object.keys(a).filter((k) => (typeof a[k] === 'number' ? Math.abs(a[k] - c[k]) > (TOL[k] ?? 0) : a[k] !== c[k])); ok(n, !dif.length, dif.length ? dif.map((k) => `${k}: ${a[k]} → ${c[k]}`).join(' | ') : `km ${(a.s / 1000).toFixed(2)}, lado ${a.lat}, rumo ${a.rumo}, carreta ${a.engatada ? 'engatada' : 'solta'}`); };

  let p = await abre();
  await est(p, 'patio');
  await p.waitForSelector('.oe-row:not(.auc) .oe-take');
  await p.evaluate(async () => {
    // o mais longo do mural: sobra estrada para parar no meio
    const o = window.__ouro, f = o.office.freights;
    const r = f.rows.filter((r) => r.key && f.jobOf(r.key) && !f.jobOf(r.key).crew).sort((a, c) => f.jobOf(c.key).km - f.jobOf(a.key).km)[0];
    f.take(r.key);
    await new Promise((q) => setTimeout(q, 1200));
    document.querySelector('.oe-go').click();
  });
  await est(p, 'carga');
  // 1. ainda carregando: sai pelo botão, fecha a página, volta com a carreta solta na vaga
  await p.waitForTimeout(600);
  await p.evaluate(() => window.__ouro.pause(true));
  let a = await le(p);
  await toca(p, 'k=out');
  ok('Salvar e sair fecha a viagem', await p.evaluate(() => !window.__ouro.sv || !document.querySelector('.ot-root')));
  await p.close();
  p = await abre(false);
  await p.waitForTimeout(500);
  await foto(p, '0-menu');
  console.log('  menu:', await p.evaluate(() => document.querySelector('.sm-play').innerText.replace(/\s+/g, ' ')));
  await p.evaluate(() => document.querySelector('.ot-root .sm-play').click());
  await est(p, 'dirigir');
  let c = await le(p);
  igual('pátio: caminhão e carreta solta voltam no lugar, já carregada', { ...a, carga: 1 }, c);
  ok('pátio: continua pedindo para engatar', await p.evaluate(() => window.__ouro.drive.aim !== null));
  await foto(p, '1-patio');
  // 2. engata e para torto no meio da estrada, em curva, com dano, multa, chuva e fim de tarde
  await p.evaluate(async () => {
    const o = window.__ouro, d = o.drive, g = d.rig, O = [0, 0, 0, 0, 0];
    let s = d.road.L * 0.4;
    for (let i = 0; i < 400; i++, s += 10) { d.road.sample(s, O); if (Math.abs(O[4]) > 0.002) break; }
    g.coupled = true; d.feet();
    g.placeAt(s, -1.9);
    d.rescue(); d.fuel = 0.58; g.dmg = 31; d.goods = 12; d.hour = 17.4; d.sky = 'rain'; o.fines = 145; o.sv.cam = 0;
    o.hud.held.gas = true;
    o.speedup = 3;
    const t = setInterval(() => { d.road.sample(g.s + 14, O); o.hud.read = ((f) => () => ({ ...f, gas: true, steer: Math.max(-1, Math.min(1, (g.relYaw() * 2.2 + (g.lat + 1.2) * 0.12) - O[4] * 30)) }))({ gas: true, brake: false, steer: 0 }); }, 30);
    await new Promise((q) => setTimeout(q, 7000));
    clearInterval(t);
    delete o.hud.read;
    o.hud.held.gas = false;
    o.speedup = 1;
    o.pause(true);
  });
  a = await le(p);
  await p.waitForTimeout(1500);
  igual('pausa congela tudo', a, await le(p));
  await foto(p, '2-pausa');
  // 3. ajustes na pausa: trocar o nível dos gráficos refaz a cena no mesmo ponto
  await toca(p, 'k=set');
  await p.waitForTimeout(300);
  await foto(p, '3-ajustes');
  await toca(p, 'gfx="0"');
  await toca(p, 'back');
  await est(p, 'dirigir');
  await p.evaluate(() => window.__ouro.pause(true));
  igual('trocar os gráficos na pausa volta ao mesmo ponto', a, await le(p));
  ok('nível novo valendo', await p.evaluate(() => window.__ouro.drive.tier === 0));
  // 4. Menu principal e volta; depois Salvar e sair com a página fechada
  await toca(p, 'k=home');
  await p.waitForSelector('.ot-root .sm-play');
  await p.evaluate(() => document.querySelector('.ot-root .sm-play').click());
  await est(p, 'dirigir');
  await p.evaluate(() => window.__ouro.pause(true));
  igual('Menu principal e Continuar', a, await le(p));
  await toca(p, 'k=out');
  await p.close();
  await cx.pages()[0]?.close();
  p = await abre();
  await est(p, 'dirigir');
  igual('Salvar e sair, jogo fechado e aberto de novo', a, await le(p));
  await p.waitForTimeout(400);
  await foto(p, '4-voltou');
  // 5. anda depois de voltar (nada preso, nada explode)
  const anda = await p.evaluate(async () => { const o = window.__ouro, s = o.drive.rig.s; o.hud.held.gas = true; o.speedup = 4; await new Promise((q) => setTimeout(q, 6000)); o.hud.held.gas = false; o.speedup = 1; return { m: o.drive.rig.s - s, avaria: o.drive.rig.dmg }; });
  ok('volta a andar', anda.m > 3, JSON.stringify(anda));
  // 6. save antigo, sem a posição exata: abre no meio da faixa
  await p.evaluate(() => { const f = JSON.parse(localStorage.getItem('bw-ouro')); for (const s of f.slots) if (s?.trip) { const { job, s: m, dmg, sec } = s.trip; s.trip = { job, s: m, dmg, sec }; } window.__ouro.keep = () => {}; localStorage.setItem('bw-ouro', JSON.stringify(f)); });
  await p.close();
  p = await abre();
  await est(p, 'dirigir');
  c = await le(p);
  ok('save antigo abre na faixa, engatado', c.engatada && Math.abs(c.lat + 1.9) < 0.1 && c.carga === 1, JSON.stringify({ s: c.s, lat: c.lat }));
  // 7. entrega: a multa guardada é cobrada e a viagem sai do save
  await p.evaluate(() => { const o = window.__ouro, d = o.drive; o.fines = 145; d.rig.placeAt(d.road.L - 60, -1.9); o.pause(true); });
  await toca(p, 'k=home');
  await p.waitForSelector('.ot-root .sm-play');
  await p.evaluate(() => document.querySelector('.ot-root .sm-play').click());
  await est(p, 'dirigir');
  await p.evaluate(() => { const o = window.__ouro, d = o.drive; Object.defineProperty(d, 'park', { get: () => 1 }); o.act(); });
  await p.waitForFunction(() => window.__ouro.stage === 'fim', null, { timeout: 20000 });
  await p.evaluate(() => window.__ouro.act());
  await est(p, 'conta');
  const fim = await p.evaluate(() => ({ txt: document.querySelector('.ot-clip').innerText.replace(/\s+/g, ' '), trip: window.__ouro.sv.trip }));
  ok('na entrega: multa guardada cobrada e viagem encerrada', /145/.test(fim.txt) && fim.trip === null, fim.txt);
  console.log(nok ? `FALHOU (${nok})` : 'PAUSA OK');
} catch (e) {
  nok++;
  console.log('✗ roteiro parou —', e.message.slice(0, 500));
} finally {
  await b.close();
}
process.exitCode = nok ? 1 : 0;
