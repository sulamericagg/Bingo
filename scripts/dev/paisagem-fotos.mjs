// Paisagem viva dentro do Ouro Truck pronto (dist-ouro): incêndio, rio, céu e campo.
//   APP=ouro BLOOP_TESTE=1 npx vite build && node scripts/dev/paisagem-fotos.mjs <pasta> [cena ...]     NIVEL=0..3 HORA=.. ROTA=a,b
//   node scripts/dev/paisagem-fotos.mjs <pasta> filme        → quadros numerados, 15 por segundo, da cabine na ponte
import '../ouro-app/aviao.mjs';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir, ...quais] = process.argv;
mkdirSync(dir, { recursive: true });
const N = process.env.NIVEL ?? '2';
const filme = quais.includes('filme');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: filme || process.env.HD ? { width: 1280, height: 720 } : { width: 960, height: 540 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'pt-BR' });
p.setDefaultTimeout(240000);
p.on('pageerror', (e) => console.log('erro', (e.stack ?? e.message).slice(0, 700)));
p.on('console', (m) => m.type() === 'error' && !/net::/.test(m.text()) && console.log('console', m.text().slice(0, 900)));
await p.addInitScript((n) => { localStorage.setItem('bo-quality', n); localStorage.setItem('bo-quality-detect', JSON.stringify({ v: '0.1.0', tier: +n, at: Date.now() })); }, N);
await p.goto('http://ouro.local/?debug');
await p.waitForFunction(() => document.querySelector('.oa-menu .sm-play') && !document.querySelector('.oa-abre'), null, { timeout: 90000 });
await p.evaluate(() => document.querySelector('.oa-menu .sm-play').click());
for (let i = 0; ; i++) {
  const e = await p.evaluate(() => [window.__ouro?.stage, !!document.querySelector('.oe-row .oe-take')]);
  if (e[0] === 'patio' && e[1]) break;
  if (i > 60) { console.log('não chegou ao pátio', e); process.exit(1); }
  await p.evaluate(() => { const n = document.querySelector('[data-next]'); if (!n) return; const c = document.querySelector('[data-dice]'); if (c) c.click(); n.click(); });
  await p.waitForTimeout(2000);
}
// a viagem é aberta direto, na rota pedida
await p.evaluate(async ([rota, hora]) => {
  const o = window.__ouro; o.hold = true;
  const f = o.office.freights; f.take(f.rows.find((r) => r.key && !r.el.classList.contains('out')).key);
  await new Promise((r) => setTimeout(r, 1500)); document.querySelector('.oe-go')?.click();
  for (let i = 0; i < 200 && !['carga', 'dirigir'].includes(o.stage); i++) await new Promise((r) => setTimeout(r, 500));
  o.hold = true;
  const d = o.drive; const [a, z] = rota; const base = { seed: 4211, from: a, to: z, km: 9, cargo: 'graos', hour: hora, sky: 'clear', pay: 1, firm: '' };
  await d.open(base, 400, async () => undefined);
  o.stage = 'dirigir';
  let rel = 100; let clock = performance.now(); performance.now = () => clock;
  const real = Date.now(); Date.now = () => real + rel * 1000;
  const O = [0, 0, 0, 0, 0];
  const X = (window.__X = { d, o,
    vai(s, v = 0, lat = -1.9) { d.setLoad?.(1); d.rig.coupled = true; for (let k = 0; k < 6; k++) { d.via.anda(s); d.rig.placeAt(s, lat); if (Math.hypot(d.rig.tr.x, d.rig.tr.z) > 3000) d.rebase?.(); else break; } d.rig.placeAt(s, lat); d.rig.v = v; d.feel.snap?.(); d.land.stream(s, d.rig.tr.x, d.rig.tr.z, true, 1); },
    quadro(dt) { d.pose(dt); d.via.quadro(d.camera, dt, d.rig.s, d.time); },
    // física a 60 por segundo; a paisagem anda 15 por segundo
    roda(seg, v = 0, f) { for (let i = 0; i < seg * 60; i++) { rel += 1 / 60; clock += 1000 / 60; if (v) d.rig.v = v; else { d.rig.v = 0; d.hand = true; } f?.(i); d.step(1 / 60); if (i % 4 === 0) { d.land.stream(d.rig.s, d.rig.tr.x, d.rig.tr.z, false, 1); X.quadro(1 / 15); } } if (!v) d.hand = false; },
    ponto(s, lat, y) { d.road.sample(s, O); return [O[0] + Math.cos(O[3]) * lat, d.road.ground(s, lat, O[1]) + y, O[2] - Math.sin(O[3]) * lat]; },
    cam(A, B, fov = 50) { const c = d.camera; c.position.set(...A); c.lookAt(...B); c.fov = fov; c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); c.updateMatrixWorld(); for (let i = 0; i < 20; i++) d.land.update(c, 0.05, d.rig.s, d.rain); d.via.quadro(c, 0.001, d.rig.s, d.time); d.atmos.render(1 / 60); },
    olho(view = 'cabine') { d.view = view; d.pose(1, true); d.pose(1 / 60); d.render(innerWidth, innerHeight, 1 / 60); },
    mede(g) { const r = d.renderer.info; r.autoReset = false; const m = () => { r.reset(); d.renderer.render(d.scene, d.camera); return [r.render.calls, r.render.triangles]; }; const a = m(); const l = g.filter(Boolean).map((o) => [o, o.visible]); l.forEach(([o]) => (o.visible = false)); const z = m(); l.forEach(([o, v]) => (o.visible = v)); r.autoReset = true; return { chamadas: a[0] - z[0], tri: a[1] - z[1], total: a }; },
  });
  X.P = d.via.paisagem();
}, [(process.env.ROTA ?? '0,1').split(',').map(Number), +(process.env.HORA ?? 9.5)]);
console.log(await p.evaluate(() => { const { d, P } = window.__X; return JSON.stringify({ L: d.road.L, pontes: d.road.todasPontes.map((b) => [Math.round(b.s0), Math.round(b.s1 - b.s0)]), conta: localStorage.getItem('ouro-paisagem'), tem: P?.incendio?.tipo }); }));
const CENAS = {
  /** de longe, dois quilômetros antes */
  coluna: () => { const f = (X.f = X.P.incendio?.tipo === 'grande' ? X.P.incendio : X.P.acende('grande')); if (!f) return 'sem ponte'; X.vai(f.s - 1500, 0); X.roda(1); X.olho('fora'); return JSON.stringify({ s: f.s, d: f.onde.d, nota: f.onde.nota, sg: f.onde.sg, n: f.rolos.n }); },
  chega: () => { const f = X.f; X.vai(f.s - 900, 20); X.roda(26, 20); X.olho(); return JSON.stringify({ falta: f.s - X.d.rig.s, fase: f.fase, v: X.d.rig.v }); },
  beira: () => { const f = X.f; const b0 = f.onde.br.s0; const g = f.onde.sg; X.vai(b0 - 170, 0); X.roda(2); X.cam(X.ponto(b0 - 128, -g * 2, 2.6), X.ponto(b0 - 94, g * 17, 1.2), 52); return JSON.stringify(X.mede([f.grp])); },
  homens: () => { const f = X.f; const b0 = f.onde.br.s0; const g = f.onde.sg; X.cam(X.ponto(b0 - 88, g * 9, 2.2), X.ponto(b0 - 122, g * 26, 1), 42); return 1; },
  balde: () => { const f = X.f; X.vai(f.s - 60, 0); X.roda(1); f.fase = 9; X.roda(6); const h = f.heli; const g = f.grp.position; X.cam(X.ponto(f.s - 8, f.onde.sg * 5, 2.4), [h.pos.x + g.x, h.pos.y - 5, h.pos.z + g.z], 40); return JSON.stringify({ fase: f.fase, cheio: h.cheio, dist: Math.hypot(h.pos.x + g.x - X.d.camera.position.x, h.pos.z + g.z - X.d.camera.position.z) }); },
  sobe: () => { const f = X.f; X.roda(6.5); const h = f.heli; const g = f.grp.position; X.cam(X.ponto(f.s - 8, f.onde.sg * 5, 2.4), [h.pos.x + g.x, h.pos.y - 3, h.pos.z + g.z], 40); return JSON.stringify({ fase: f.fase, cheio: h.cheio, m: X.mede([f.grp]) }); },
  perto: () => { const f = X.f; const h = f.heli; const g = f.grp.position; const s = Math.sin(h.yaw + 0.9), c = Math.cos(h.yaw + 0.9); X.cam([h.pos.x + g.x + s * 17, h.pos.y + 1, h.pos.z + g.z + c * 17], [h.pos.x + g.x, h.pos.y - 2.5, h.pos.z + g.z], 52); return 1; },
  solta: () => { const f = X.f; f.fase = f.solta0 - 1; X.roda(4.5); const q = f.foco; const g = f.grp.position; X.cam([q.x + g.x + (X.d.rig.tr.x - q.x - g.x) * 0.35, q.y + 34, q.z + g.z + (X.d.rig.tr.z - q.z - g.z) * 0.35], [q.x + g.x, q.y + 34, q.z + g.z], 46); return JSON.stringify({ fase: f.fase, cheio: f.heli.cheio }); },
  noite: () => { const f = X.f; X.d.hour = 21.5; X.vai(f.s - 420, 0); X.roda(8); X.olho(); return X.d.hour; },
  rio: () => { X.d.hour = 9.5; const b = X.d.road.todasPontes.filter((q) => !q.feitio && q.s1 - q.s0 > 34)[0]; const m = (b.s0 + b.s1) / 2; X.vai(b.s0 - 420, 18); X.roda(1, 18); let r = X.P.rio; r?.dispose(); const R = X.P.novoRio(b, 1); X.roda(22, 18, () => { if (X.d.rig.s > m - 12) X.d.rig.v = 0; }); X.cam(X.ponto(m - 6, 5.2, 2.4), X.ponto(m + 6, 40, -6), 62); X.R = R; return JSON.stringify({ m, s: X.d.rig.s, barco: R.motor?.lat, med: X.mede([R.grp]) }); },
  rio2: () => { const R = X.R; const g = R.grp.position; const q = R.beira?.m ?? R.canoa.m; const m = R.s; X.cam(X.ponto(m - 6, -5.2, 2.4), [q.position.x + g.x, q.position.y, q.position.z + g.z], 30); return 1; },
  capim: () => { X.d.hour = 16.5; const f = X.P.acende('capim'); if (!f) return 'sem campo'; X.f2 = f; X.vai(f.s - 190, 14); X.roda(7, 14); X.olho('fora'); return JSON.stringify({ s: f.s, m: X.mede([f.grp]) }); },
};
if (filme) {
  const seg = +(process.env.SEG ?? 24);
  await p.evaluate(() => { const X = window.__X; const f = (X.f = X.P.incendio?.tipo === 'grande' ? X.P.incendio : X.P.acende('grande')); X.v = 17; X.vai(f.s - 1500, X.v); X.d.view = 'cabine'; });
  const total = await p.evaluate((g) => { const X = window.__X; X.ini = X.f.s - 17 * g * 0.62; X.roda((X.ini - X.d.rig.s) / X.v, X.v); return X.d.rig.s; }, seg);
  console.log('começa em', total);
  for (let i = 0; i < seg * 15; i++) {
    await p.evaluate(([i, seg]) => { const X = window.__X; const { d, f } = X; for (let k = 0; k < 4; k++) { d.rig.v = X.v; X.o.hold = true; d.step(1 / 60); } d.land.budget = 12; d.land.stream(d.rig.s, d.rig.tr.x, d.rig.tr.z, false, 1);
      // o motorista olha para o helicóptero quando ele está perto
      const h = f.heli; const g = f.grp.position; const y = Math.atan2(h.pos.x + g.x - d.camera.position.x, h.pos.z + g.z - d.camera.position.z) - d.feel.at(-1, 3); const w = Math.atan2(Math.sin(y), Math.cos(y)); const t = i / 15; const k = Math.max(0, Math.min(1, (t - 3) / 5)); X.yaw = (X.yaw ?? 0) + (Math.max(-1.1, Math.min(1.1, w * 0.8)) * k - (X.yaw ?? 0)) * 0.09; d.look.yaw = (window.SINAL ?? 1) * X.yaw; d.look.pitch = 0; d.look.t = 0; d.pose(1 / 15); d.render(innerWidth, innerHeight, 1 / 15); }, [i, seg]);
    await p.screenshot({ path: `${dir}/q${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 93, timeout: 180000 });
    if (i % 45 === 0) console.log('quadro', i, await p.evaluate(() => { const { d, f } = window.__X; return JSON.stringify({ falta: Math.round(f.s - d.rig.s), fase: +f.fase.toFixed(1), cheio: +f.heli.cheio.toFixed(2) }); }));
  }
} else
  for (const n of quais.length ? quais : Object.keys(CENAS)) {
    const r = await p.evaluate(`(() => { const X = window.__X; document.querySelectorAll('.ot-hud,.ouro-hud').forEach((e) => (e.style.visibility = 'hidden')); return (${CENAS[n].toString()})(); })()`).catch((e) => 'ERRO ' + e.message.slice(0, 700));
    console.log(n, r);
    await p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 93, timeout: 180000 });
  }
await b.close();
