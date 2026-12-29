// O resgate do caminhão tombado no jogo pronto (dist-ouro): fotos em segundos da operação, ou o vídeo em quadros.
//   APP=ouro BLOOP_TESTE=1 npx vite build && node scripts/dev/resgate-video.mjs <pasta> <lado|heli|perto:u,w,h,u2,w2,h2> 0 12 25 ...
//   VIDEO=600 PARTE=0/2 → 600 quadros da operação inteira; a parte 0 de 2 (dois processos por vista)      NIVEL=0..3
import '../ouro-app/aviao.mjs';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir, vista = 'lado', ...tempos] = process.argv;
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const N = process.env.NIVEL ?? '2';
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'pt-BR' });
p.setDefaultTimeout(200000);
p.on('pageerror', (e) => console.log('erro', (e.stack ?? e.message).slice(0, 500)));
p.on('console', (m) => m.type() === 'error' && !/net::/.test(m.text()) && console.log('console', m.text().slice(0, 700)));
await p.addInitScript((n) => { localStorage.setItem('bo-quality', n); localStorage.setItem('bo-quality-detect', JSON.stringify({ v: '0.1.0', tier: +n, at: Date.now() })); }, N);
await p.goto('http://ouro.local/?debug');
await p.waitForFunction(() => document.querySelector('.oa-menu .sm-play') && !document.querySelector('.oa-abre'), null, { timeout: 60000 }).catch(async () => { await p.screenshot({ path: `${dir}/travou.jpg`, type: 'jpeg', timeout: 60000 }); console.log('menu não abriu', await p.evaluate(() => [!!window.__ouro, document.body.innerText.slice(0, 300), document.body.innerHTML.slice(0, 600)])); process.exit(1); });
await p.evaluate(() => document.querySelector('.oa-menu .sm-play').click());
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
await p.evaluate(() => { const f = window.__ouro.office.freights; f.take(f.rows.find((r) => r.key && !r.el.classList.contains('out')).key); });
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
await p.addStyleTag({ content: 'body > *:not(:has(canvas)):not(canvas):not(.ot-mira) { visibility: hidden !important } .ot-hud, .ot-hud * { visibility: hidden !important }' });
const VID = +(process.env.VIDEO ?? 0);
await p.evaluate(async () => {
  const X = window.__X; const { d } = X; const via = d.via;
  const vida = via.vida(); const R = (X.R = via.resgates());
  const l = []; const r = d.road;
  for (let s = 1700; s < r.L - 1200; s += 60) if (vida.livre(s, 230, true)) l.push(s);
  X.sin = l[Math.floor(l.length / 3)];
  const q = { s: X.sin, tipo: 'tombo', lado: -1, fechada: false, t0: 0 };
  vida.sinistros.length = 0; vida.sinistros.push(q); vida.pos.add(q); R.fila = [q]; R.prova = 0;
  const c = d.clima; c.nevoa = () => 0; c.falta = () => null; d.nevoa = d.rain = d.molhado = d.storm = 0; d.lamp = d.alto = false; d.auto = false;
  d.hour = 15; X.vai(X.sin - 420); X.roda(1.5);
  for (let i = 0; i < 400 && !R.vivos[0]?.pronto; i++) X.quadro(0.05);
  await R.vivos[0].r.pronto;
  X.vai(X.sin - 128); X.roda(1);
  X.O = [0, 0, 0, 0, 0];
  X.at = (u, w, h) => { const v = R.vivos[0].r; const o = d.camera.position.clone(); return v.ponto(u, w, h, o); };
  X.conta = [];
  X.filme = (t, dt, vista, n = 1) => {
    R.prova = t; d.hour = 14.9 + (t / 104) * 2.6; d.rain = 0;
    for (let i = 0; i < Math.round(dt * 30); i++) { d.rig.v = 0; d.hand = true; X.roda1(); }
    d.heli = vista === 'heli'; d.view = 'fora';
    for (let i = 0; i < n; i++) {
      d.pose(dt / n);
      if (!d.heli) {
        const [u, w, h, u2, w2, h2] = vista === 'lado' ? [-15.5, -9.2, 3.1, 1.6, 1.4, 1.1] : vista.split(':')[1].split(',').map(Number);
        d.camera.position.copy(X.at(u, w, h)); d.camera.lookAt(X.at(u2, w2, h2)); d.camera.updateMatrixWorld(); d.camPos.copy(d.camera.position);
      }
      d.render(1280, 720, dt / n);
    }
  };
});
await p.evaluate(() => { const X = window.__X; X.roda1 = () => X.o.step(1 / 30); });
if (vista === 'heli') await p.evaluate(() => { const X = window.__X; X.R.prova = 0; X.filme(0, 0.1, 'heli'); X.o.wait = 0; X.o.paint(1 / 60); });
const foto = (nome) => p.screenshot({ path: `${dir}/${nome}.jpg`, type: 'jpeg', quality: 93, timeout: 180000 });
if (!VID) {
  for (const t of tempos.map(Number)) {
    const a = Date.now();
    await p.evaluate(([t, v]) => { const X = window.__X; X.filme(t - 0.1, 0.1, v); X.filme(t, 0.1, v, 6); }, [t, vista]);
    await foto(`${vista.split(':')[0]}-${String(t).padStart(5, '0')}`);
    console.log(t, Date.now() - a, 'ms');
  }
} else {
  // a operação começa com tudo parado, corre, e termina com o trânsito passando
  const [k, n] = (process.env.PARTE ?? '0/1').split('/').map(Number);
  const T = (i) => -1 + (i / (VID - 1)) * 103;
  const [a, z] = [Math.floor((VID * k) / n), Math.floor((VID * (k + 1)) / n)];
  if (a) await p.evaluate(([t, v]) => { const X = window.__X; for (let i = 24; i > 0; i--) X.filme(t - i * 0.17, 0.17, v); }, [T(a), vista]);
  for (let i = a; i < z; i++) {
    await p.evaluate(([t, dt, v]) => window.__X.filme(t, dt, v), [T(i), T(1) - T(0), vista]);
    await foto(`q${String(i).padStart(4, '0')}`);
    if (i % 20 === 0) console.log(vista, i, new Date().toISOString().slice(11, 19));
  }
}
await b.close();
