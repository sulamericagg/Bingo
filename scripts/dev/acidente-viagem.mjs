// Viagem por script passando pelo acidente: vem na estrada, para na fila, espera a pista abrir pelo relógio do jogo e segue.
//   APP=ouro BLOOP_TESTE=1 npx vite build && HORA=15 CHUVA=0 node scripts/dev/acidente-viagem.mjs <pasta>     NIVEL=0..3
import '../ouro-app/aviao.mjs';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir] = process.argv;
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const N = process.env.NIVEL ?? '2';
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'pt-BR' });
p.setDefaultTimeout(200000);
p.on('pageerror', (e) => console.log('erro', (e.stack ?? e.message).slice(0, 500)));
p.on('console', (m) => m.type() === 'error' && !/net::/.test(m.text()) && console.log('console', m.text().slice(0, 700)));
await p.addInitScript((n) => { localStorage.setItem('bo-quality', n); localStorage.setItem('bo-quality-detect', JSON.stringify({ v: '0.1.0', tier: +n, at: Date.now() })); }, N);
await p.goto('http://ouro.local/?debug');
await p.waitForFunction(() => document.querySelector('.oa-menu .oa-vaga') && !document.querySelector('.oa-abre'), null, { timeout: 60000 }).catch(async () => { await p.screenshot({ path: `${dir}/travou.jpg`, type: 'jpeg', timeout: 60000 }); console.log('menu não abriu', await p.evaluate(() => [!!window.__ouro, document.body.innerText.slice(0, 300), document.body.innerHTML.slice(0, 600)])); process.exit(1); });
await p.evaluate(() => (document.querySelector('.oa-menu .sm-play') ?? document.querySelector('.oa-menu .oa-vaga')).click());
for (let i = 0; ; i++) {
  const e = await p.evaluate(() => [window.__ouro?.stage, !!document.querySelector('.oe-row .oe-take'), document.body.innerText.replace(/\s+/g, ' ').slice(0, 160)]);
  if (e[0] === 'patio' && e[1]) break;
  if (i > 40) { console.log('não chegou ao pátio', e); await p.screenshot({ path: `${dir}/travou.jpg`, type: 'jpeg', timeout: 90000 }); await b.close(); process.exit(1); }
  // empresa nova: aceita o que vem escolhido em cada passo
  await p.evaluate(() => { const n = document.querySelector('[data-next]'); if (!n) return; const c = document.querySelector('[data-dice]'); if (c) c.click(); n.click(); });
  if (i % 8 === 7) console.log('esperando', e);
  await p.waitForTimeout(2500);
}
await p.screenshot({ path: `${dir}/mural.jpg`, type: 'jpeg', quality: 92, timeout: 90000 });
await p.evaluate((n) => { const f = window.__ouro.office.freights; const l = f.rows.filter((r) => r.key && !r.el.classList.contains('out')); f.take(l[n % l.length].key); }, +(process.env.FRETE ?? 0));
await p.waitForSelector('.oe-go');
await p.evaluate(() => document.querySelector('.oe-go').click());
await p.waitForFunction(() => ['carga', 'dirigir'].includes(window.__ouro.stage));
await p.waitForTimeout(1500);
await p.evaluate(() => {
  const o = window.__ouro; o.hold = true; const d = o.drive;
  let rel = 100; let clock = performance.now(); performance.now = () => clock;
  const real = Date.now(); Date.now = () => real + rel * 1000;
  const O = [0, 0, 0, 0, 0];
  const X = (window.__X = { d, o,
    /** caminhão em s, na faixa, com o mundo montado */
    vai(s, v = 0, lat = -1.9) { o.stage = 'dirigir'; d.view = 'fora'; if (!d.rig.coupled) { d.rig.coupled = true; } d.setLoad?.(1); d.via.anda(s); d.rig.placeAt(s, lat); d.rig.v = v; d.feel.snap?.(); d.land.stream(s, d.rig.tr.x, d.rig.tr.z, true, 1); },
    /** roda `seg` segundos; preso = o caminhão não sai do lugar */
    roda(seg, v = 0, f) { for (let i = 0; i < seg * 60; i++) { rel += 1 / 60; clock += 1000 / 60; if (v) { d.rig.v = v; d.rig.tr.yaw = (d.road.sample(d.rig.s, O), O[3]) + Math.max(-0.05, Math.min(0.05, (-1.9 - d.rig.lat) * 0.03)); } else { d.rig.v = 0; d.hand = true; } f?.(i); o.step(1 / 60); if (i % 6 === 0) X.quadro(1 / 10); } if (!v) d.hand = false; },
    quadro(dt) { d.pose(dt); d.via.quadro(d.camera, dt, d.rig.s, d.time); },
    ceu(n = 24) { for (let i = 0; i < n; i++) d.atmos.render(0.24); },
    cam(s, lat, y, s2, lat2, y2) { const c = d.camera; const at = (q, l, h) => { d.road.sample(q, O); return [O[0] + Math.cos(O[3]) * l, d.road.ground(q, l, O[1]) + h, O[2] - Math.sin(O[3]) * l]; }; const A = at(s, lat, y), B = at(s2, lat2, y2); d.pose(1 / 60); c.position.set(...A); c.lookAt(...B); c.updateMatrixWorld(); d.traffic.draw(1, d.rig.s - 560, d.rig.s + d.land.ahead + 60, c.position, 0.1); for (let i = 0; i < 25; i++) d.land.update(c, 0.05, d.rig.s, d.rain); d.atmos.render(1 / 60); },
    hud(v = 'fora') { d.view = v; o.fit?.(); for (let i = 0; i < 4; i++) d.pose(1 / 20, i === 0); X.ceu(); d.pose(1 / 60); o.paint(1 / 60); },
  });
});

const { HORA = '15', CHUVA = '0' } = process.env;
await p.evaluate(async ([hora, chuva]) => {
  const X = window.__X; const { d, o } = X; const via = d.via; const vida = via.vida(); const R = (X.R = via.resgates()); const r = d.road;
  const l = []; for (let s = 1700; s < r.L - 1200; s += 60) if (vida.livre(s, 230, true)) l.push(s);
  X.sin = l[Math.floor(l.length / 3)];
  const q = { s: X.sin, tipo: 'tombo', lado: -1, fechada: false, t0: 0 };
  vida.sinistros.length = 0; vida.sinistros.push(q); vida.pos.add(q); R.fila = [q]; R.so = 'grande';
  const c = d.clima; c.nevoa = () => 0; c.falta = () => null; d.nevoa = 0; d.auto = false;
  X.tempo = () => { d.hour = hora; d.rain = d.molhado = chuva; d.storm = chuva > 0.8 ? 1 : 0; d.lamp = hora > 18 || hora < 6; };
  X.tempo(); X.vai(X.sin - 1040);
  X.t = () => { const v = R.vivos[0]; return v ? R.tempo(v) : -9; };
  X.v = 20; X.log = { espera: 0, max: 0, batidas: 0 };
  /** um passo de 1/30 s dirigindo: segue quem vai à frente, para atrás da fila */
  X.passo = () => {
    const me = d.rig.s; let gap = 1e9;
    for (const k of d.traffic.cars) if (k.way === 1 && k.s > me) gap = Math.min(gap, k.s - me - k.len / 2 - 9);
    if (R.falta(X.sin) && X.sin - 84 > me - 5) gap = Math.min(gap, X.sin - 84 - me);
    const alvo = Math.min(20, Math.sqrt(Math.max(0, gap) * 5));
    X.v += Math.max(-0.2, Math.min(0.05, alvo - X.v)); if (alvo < 0.4) X.v = 0;
    X.tempo(); X.roda(1 / 30, X.v || 0); if (X.v < 0.3) { X.log.espera += 1 / 30; } if (gap < -1) X.log.batidas++;
  };
  X.O = [0, 0, 0, 0, 0];
  X.at = (u, w, h) => R.vivos[0].r.ponto(u, w, h, d.camera.position.clone());
  X.olho = (de, para) => { for (let i = 0; i < 5; i++) { d.view = 'fora'; X.quadro(1 / 60); d.pose(1 / 60); d.camera.fov = 50; d.camera.updateProjectionMatrix(); d.camera.position.copy(X.at(...de)); d.camera.lookAt(X.at(...para)); d.camera.updateMatrixWorld(); d.camPos.copy(d.camera.position); d.via.quadro(d.camera, 1 / 60, d.rig.s, d.time); if (!i) X.ceu(); d.render(1280, 720, 1 / 60); } };
}, [+HORA, +CHUVA]);
await p.addStyleTag({ content: '.livre .ot-hud, .livre .ot-hud * { visibility: hidden !important }' });
const foto = (n) => p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 93, timeout: 180000 });
const anda = (cond) => p.evaluate((c) => { const X = window.__X; const f = new Function('X', 'return ' + c); let i = 0; while (!f(X) && i++ < 200) X.passo(); return [f(X), X.t().toFixed(1), (X.d.rig.s - X.sin).toFixed(0), X.v.toFixed(1), X.log.espera.toFixed(1), X.R.falta(X.sin)]; }, cond);
const ate = async (cond) => { for (let k = 0; k < 40; k++) { const r = await anda(cond); if (r[0]) return console.log(cond, '| t', r[1], 'u', r[2], 'v', r[3], 'parado', r[4], 's falta', r[5]); } console.log('NÃO CHEGOU', cond); };
const hud = async (v, n) => { await p.evaluate((q) => { document.body.classList.remove('livre'); window.__X.hud(q); }, v); await foto(n); };
const livre = async (de, para, n) => { await p.evaluate(([a, b]) => { document.body.classList.add('livre'); window.__X.olho(a, b); }, [de, para]); await foto(n); };
await ate('X.d.rig.s > X.sin - 700');
await p.evaluate(() => { const X = window.__X; for (let i = 0; i < 400 && !X.R.vivos[0]?.pronto; i++) X.quadro(0.05); return X.R.vivos[0].r.pronto; });
await ate('X.d.rig.s > X.sin - 190');
await hud('cabine', '1-chegando');
await ate('X.v < 0.6 && X.d.rig.s > X.sin - 125');
await livre([-126, 6.6, 4.2], [-40, -0.6, 0.6], '2-fila');
await livre([-27, 4.6, 2.6], [-3, -0.2, 1.2], '3-carga');
await livre([-73, 5.6, 2.3], [-52, 1.2, 1.1], '4-policia');
// sem carro na frente: o jogador é o primeiro da fila
await p.evaluate(() => { const X = window.__X; X.d.traffic.clear(X.d.rig.s + 3, X.sin - 50); });
await ate('X.d.rig.s > X.sin - 88 || X.t() > 18');
await hud('cabine', '5-da-cabine');
await ate('X.t() > 20.5');
await livre([-30, 6.4, 3.2], [-6, -0.6, 1.4], '6-guincho');
await ate('X.t() > 28');
await livre([-29, 5.4, 3], [-5, -0.6, 1.6], '7-em-pe');
await ate('X.t() > 41');
await livre([-64, 6.2, 3.4], [-38, -1, 1.2], '8-saindo');
await ate('X.R.falta(X.sin) === 0 && X.v > 3');
await hud('fora', '9-abriu');
await ate('X.d.rig.s > X.sin + 60');
await ate('X.d.rig.s > X.sin + 420');
console.log('fim', JSON.stringify(await p.evaluate(() => ({ ...window.__X.log, vivos: window.__X.R.vivos.length, lat: window.__X.d.rig.lat.toFixed(2), tri: window.__X.d.renderer?.info?.render?.triangles }))));
await b.close();
