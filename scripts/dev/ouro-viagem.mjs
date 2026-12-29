// OURO TRUCK dirigido SÓ por toque (dedo no volante, pedais, botões): sai do pátio, abastece no posto, chega,
// estaciona no galpão, dá ré, estaciona de novo e recebe. O relógio do jogo é adiantado pelo teste (1/60 s por passo).
//   node scripts/dev/ouro-viagem.mjs <pasta> [url]   VISTA=915x412 · FRETE=0..4 · PARA='Santa Maria' ou o número dela (frete até essa cidade) · DE=2 (número da cidade de saída) · CARGA=iate (acha essa carga no mural) · SOCARGA=1 (para ao sair do pátio) · FOTOS=1 (paradas para foto)
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir, url = 'http://127.0.0.1:5398/'] = process.argv;
mkdirSync(dir, { recursive: true });
const E = process.env;
const [W, H] = (E.VISTA ?? '915x412').split('x').map(Number);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const bad = [];
let nok = 0;
const ok = (n, v, d = '') => { if (!v) nok++; console.log(`${v ? '✓' : '✗'} ${n}${d ? ' — ' + d : ''}`); };
try {
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: Number(E.DPR ?? 1), hasTouch: true, isMobile: true, locale: 'pt-BR' });
  if (E.NIVEL) await p.addInitScript((n) => localStorage.setItem('bo-quality', n), E.NIVEL);
  await p.addInitScript((VER) => {
    localStorage.setItem('bo-quality-detect', JSON.stringify({ v: VER, tier: 2, at: Date.now() }));
    addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.ads-dbg,.ob-root,.bo-intro,.gfxc{display:none!important}'; document.head.appendChild(s); });
    window.WebSocket = class extends EventTarget { send() {} close() {} };
  }, JSON.parse(readFileSync('package.json')).version);
  p.on('pageerror', (e) => (bad.push(e.message), console.log('erro', e.message.slice(0, 300))));
  p.on('console', (m) => m.type() === 'error' && !/WebSocket|Failed to load|net::|ERR_/.test(m.text()) && (bad.push(m.text()), console.log('console', m.text().slice(0, 600))));
  const snap = async (n) => { if (E.FOTOS !== '0') await p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 90, timeout: 180000 }); };
  await p.goto(url + '?debug&intro=0');
  await p.waitForFunction(() => window.__bloop, null, { timeout: 90000 });
  await p.evaluate(() => { document.querySelectorAll('.ob-root').forEach((e) => e.remove()); void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === 'ouro')); });
  await p.waitForFunction(() => window.__ouro && document.querySelector('.ot-root .sm-play'), null, { timeout: 60000 });
  await p.evaluate(() => document.querySelector('.ot-root .sm-play').click());
  await p.waitForFunction(() => window.__ouro.stage === 'patio' && document.querySelector('.oe-row .oe-take'), null, { timeout: 200000 });
  // CARGA=iate: procura a carga no mural de cada cidade; sem CARGA vai o frete mais curto (FRETE=0..4 escolhe a linha)
  const want = await p.evaluate(([c, i, para, de]) => {
    const o = window.__ouro, f = o.office.freights;
    if (de !== null) (o.sv.town = de), f.reset(), f.show();
    const jobs = () => f.rows.filter((r) => r.key && !r.el.classList.contains('out')).map((r) => ({ r, j: f.jobOf(r.key) })).filter((x) => x.j);
    let all = jobs();
    if (c || (i === null && !para && Math.min(...all.map((x) => x.j.km)) > 9)) {
      let town = -1;
      for (let k = 0, min = 1e9; k < 24; k++) { o.sv.town = k; f.reset(); for (const { j } of jobs()) if ((!c || j.cargo === c) && j.km < min) (min = j.km), (town = k); }
      if (town < 0) throw new Error('carga fora do mural: ' + c); // sem CARGA: a cidade com o frete mais curto
      o.sv.town = town; f.reset(); f.show();
      all = jobs().filter((x) => !c || x.j.cargo === c);
    }
    if (para) {
      // o mural muda com o dia: vira a página até aparecer um frete para lá
      for (let k = 0; k < 60 && !(all = jobs().filter((x) => (/^\d+$/.test(para) ? x.j.to === +para : x.r.el.innerText.includes(para)))).length; k++) { const n = f.feed.now.bind(f.feed); f.feed.now = () => n() + 6e5; f.reset(); f.show(); f.step(); }
      if (!all.length) throw new Error('nenhum frete para ' + para);
      i = null;
    }
    const { r, j } = i === null ? all.sort((x, y) => x.j.km - y.j.km)[0] : all[i];
    r.el.scrollIntoView({ block: 'center' });
    return { id: j.id, key: r.key, to: j.to, km: j.km, pay: j.pay, txt: r.el.innerText.replace(/\s+/g, ' ') };
  }, [E.CARGA, E.FRETE ? Number(E.FRETE) : null, E.PARA, E.DE ? Number(E.DE) : null]);
  await p.waitForTimeout(800);
  await snap('0-mural');
  await p.evaluate((k) => window.__ouro.office.freights.take(k), want.key);
  await p.waitForSelector('.oe-go');
  await p.waitForTimeout(500);
  await snap('0-clima');
  await p.evaluate(() => document.querySelector('.oe-go').click());
  await p.waitForFunction(() => ['carga', 'dirigir'].includes(window.__ouro.stage), null, { timeout: 200000 });
  await p.waitForTimeout(900);
  await p.evaluate(() => {
    const o = window.__ouro;
    o.hold = true;
    let clock = performance.now();
    performance.now = () => clock;
    // o dedo: toca no elemento que está de verdade embaixo daquele ponto
    const over = {};
    const ev = (t, id, x, y) => { const el = t === 'pointerdown' ? document.elementFromPoint(x, y) : (over[id] ?? document.body); if (t === 'pointerdown') over[id] = el; el.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, composed: true, pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: x, clientY: y, buttons: t === 'pointerup' ? 0 : 1 })); if (t === 'pointerup') delete over[id]; return el; };
    const mid = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const T = (window.__T = { log: [], tap(q) { const [x, y] = mid(q); const hit = !!document.elementFromPoint(x, y)?.closest(q); const el = ev('pointerdown', 9, x, y); ev('pointerup', 9, x, y); if (el?.click && !el.closest('[data-touch-ignore]')) el.click(); return hit; } });
    T.at = (x, y) => { ev('pointerdown', 9, x, y); clock += 80; ev('pointerup', 9, x, y); };
    const ped = {};
    const press = (q, id, on) => { if (!!ped[q] === on) return; ped[q] = on; const [x, y] = mid(q); ev(on ? 'pointerdown' : 'pointerup', id, x, y); };
    let grab = null;
    const wheel = (st) => {
      if (Math.abs(st) < 0.03) { if (grab) (ev('pointerup', 1, ...grab), (grab = null)); return; }
      const w = document.querySelector('.h3-wheel'), r = w.querySelector('svg').getBoundingClientRect(), R = r.width / 2.12;
      const c = [r.left + r.width / 2, r.top + r.height / 2];
      if (!grab) { grab = c; ev('pointerdown', 1, ...c); }
      let a = 0; for (let i = 0; i < 12; i++) a += (Math.abs(st) - (0.72 * a + 0.28 * a ** 3)) / 1.2;
      const x = c[0] + Math.sign(st) * (a * 0.95 + 0.05) * R * 0.95;
      ev('pointermove', 1, x, c[1]);
    };
    const O = [0, 0, 0, 0, 0];
    // motorista: mira um ponto à frente no lado pedido e pisa conforme a velocidade desejada
    T.drive = async (goal) => {
      const d = o.drive, g = d.rig, road = d.road, t0 = o.sec;
      const HALF = road.half;
      let n = 0, stop = 0, dev = 0;
      const lat = (s) => { const L = goal.path; let v = L[0][1]; for (let i = 1; i < L.length; i++) { const [a, la] = L[i - 1], [b2, lb] = L[i]; if (s > a) { const k = Math.max(0, Math.min(1, (s - a) / (b2 - a))); v = la + (lb - la) * k * k * (3 - 2 * k); } } return v; };
      while (n++ < (goal.max ?? 160000)) {
        const v = Math.max(0, g.v), left = goal.stop - g.s;
        let st = 0;
        if (g.v > 0.3 || d.ctl.gas > 0) {
          const go = 6 + v * 0.95, l = lat(g.s + go);
          road.sample(g.s + go, O);
          const tx = O[0] + Math.cos(O[3]) * l, tz = O[2] - Math.sin(O[3]) * l;
          const a = Math.atan2(tx - g.tr.x, tz - g.tr.z) - g.tr.yaw, e = Math.atan2(Math.sin(a), Math.cos(a));
          const need = Math.atan((8.6 * Math.sin(e)) / Math.hypot(tx - g.tr.x, tz - g.tr.z)) * (1 + (v * v) / 900);
          const q = Math.max(3, v), lock = Math.min(0.68, Math.atan((4.3 * 4.3 * (1 + (q * q) / 900)) / (q * q)));
          const k = Math.max(-1, Math.min(1, need / lock));
          st = -Math.sign(k) * Math.abs(k) ** 0.8;
        }
        wheel(st);
        const gap = Math.min(999, ...d.traffic.cars.filter((c) => c.way > 0 && c.s > g.s && c.off > -3 && Math.abs(g.lat + 1.9) < 2.6).map((c) => c.s - g.s - 12));
        const want = Math.min(goal.v, (d.limit / 3.6) * 0.97, Math.max(0, gap) * 0.4, Math.sqrt(Math.max(0, left - 0.4) * 2 * 0.9));
        const auto = d.ctl.cruise > 0;
        press('.ot-brk', 3, g.v > want + (auto ? 1.6 : 0.8) || left < 0.5);
        press('.ot-gas', 2, !auto && !ped['.ot-brk'] && g.v < want - 0.3 && left > 0.6);
        if (goal.auto && !auto && g.v > 19 && g.v > want - 1.2 && gap > 80 && left > 300) T.tap('.ot-cruise');
        clock += 1000 / 60;
        o.step(1 / 60);
        if (n % 3 === 0) d.pose(1 / 20);
        dev = Math.max(dev, Math.abs(g.lat - lat(g.s)));
        T.max = Math.max(T.max ?? 0, d.kmh);
        if (n % 240 === 0) await new Promise((r) => setTimeout(r, 0));
        if (goal.until && goal.until()) break;
        stop = left < 1.2 && Math.abs(g.v) < 0.05 ? stop + 1 : 0;
        if (stop > 30 || o.stage !== 'dirigir') break;
      }
      wheel(0); press('.ot-gas', 2, false); press('.ot-brk', 3, false);
      return { s: Math.round(g.s), lat: +g.lat.toFixed(2), v: +g.v.toFixed(2), dano: Math.round(g.dmg), desvio: +dev.toFixed(2), sec: Math.round(o.sec - t0), n };
    };
    T.run = (n, f) => { for (let i = 0; i < n; i++) { f?.(); clock += 1000 / 60; o.step(1 / 60); } };
    T.press = press;
    T.wheel = wheel;
    T.shot = (view) => { if (view) o.drive.view = view; if (o.stage === 'dirigir') T.run(1); o.resK = 1; o.fit(); for (let i = 0; i < 3; i++) (o.drive.land.stream(o.drive.rig.s, o.drive.rig.tr.x, o.drive.rig.tr.z), o.drive.pose(1, true)); for (let i = 0; i < 6; i++) (clock += 100), o.paint(0.016); };
  });
  const T = (f, a) => p.evaluate(f, a);
  const shot = async (n, view) => { await T((v) => window.__T.shot(v), view); await snap(n); };
  // carrega (3 fotos no meio), engata de ré e sai do pátio
  for (const k of [0.2, 0.5, 0.8]) {
    await T((k) => { const o = window.__ouro; for (let i = 0; i < 3000 && o.stage === 'carga' && o.drive.load < k; i++) window.__T.run(1); }, k);
    await shot('0-carga-' + k * 100);
  }
  await T(() => { const o = window.__ouro; for (let i = 0; i < 1500 && o.stage !== 'dirigir'; i++) window.__T.run(1); });
  ok('carregou; caminhão solto, em D e parado', await T(() => { const o = window.__ouro; const s0 = o.drive.rig.s; window.__T.run(240); return o.stage === 'dirigir' && !o.drive.rig.coupled && o.drive.ctl.sel === 1 && o.drive.rig.v === 0 && o.drive.rig.s === s0; }), JSON.stringify(await T(() => window.__ouro.job)));
  await shot('1-setas', 'fora');
  if (E.QUADRO) {
    // quanto custa a cabine nítida: o mesmo quadro com e sem ela, esperando a placa terminar
    console.log('quadro', JSON.stringify(await T(() => { const d = window.__ouro.drive; d.view = 'cabine'; window.__T.run(30); const r = d.renderer, g = r.getContext(), px = new Uint8Array(4); const W = innerWidth, H = innerHeight, full = Math.min(devicePixelRatio, [0, 1.5, 2, 2.4][d.tier]), out = { mundo: d.res.world, cabine: full }; const go = (n) => { const now = () => Performance.prototype.now.call(performance); const t = now(); for (let i = 0; i < n; i++) { d.render(W, H, 0.016); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); } return +((now() - t) / n).toFixed(1); }; for (const k of ['junto', 'nitida', 'junto2', 'nitida2']) { d.res.cab = k.startsWith('junto') ? d.res.world : full; go(3); out[k] = go(12); out[k + '_chamadas'] = d.atmos.env.stats().calls; } return out; })));
    await b.close();
    process.exit(0);
  }
  if (E.NUVEM) {
    // o céu no nível de qualidade pedido (NIVEL=0..3): limpo, nublado e fim de tarde, por fora
    for (const [n, h, sky] of [['limpo', 10, 'clear'], ['nublado', 13, 'cloudy'], ['tarde', 17.6, 'clear']]) {
      const c = await T(([h, sky]) => { const d = window.__ouro.drive; d.hour = h; d.sky = sky; d.look.yaw = 0.5; d.look.pitch = -0.12; window.__T.run(260); for (let i = 0; i < 120; i++) d.atmos.env.update(0.1); d.atmos.env.clouds.invalidate(); d.look.yaw = 0.5; d.look.pitch = -0.12; d.look.t = 0; return { nivel: d.atmos.tier, volume: d.atmos.env.clouds.enabled, cobertura: +d.atmos.env.sky.weather?.cover?.toFixed?.(2) }; }, [h, sky]);
      await shot(`ceu-${E.NIVEL}-${n}`, 'fora');
      console.log(n, JSON.stringify(c));
    }
    // a cabine dentro do jogo, com o recorte ampliado do volante e do navegador: de dia, virando e à noite
    // a chuva para e o tempo passa de verdade (50 s parado): o vidro tem de secar sozinho
    console.log('seca', JSON.stringify(await T(() => { const o = window.__ouro, d = o.drive; d.view = 'cabine'; d.sky = 'clear'; const was = d.truck.glass.wet; window.__T.run(3000); return { antes: +was.toFixed(2), depois: +d.truck.glass.wet.toFixed(3), chuva: +d.rain.toFixed(3) }; })));
    await T(() => { const d = window.__ouro.drive; d.hour = 10; window.__T.run(60); });
    await shot(`cabine-${E.NIVEL}-simples`, 'cabine');
    await T(() => { const o = window.__ouro; o.extra.x = 1; o.sharpen(); });
    for (const [n, h, st] of [['dia', 10, 0], ['virando', 10, 0.12], ['noite', 21, 0]]) {
      await T(([h, st]) => { const d = window.__ouro.drive; d.hour = h; d.sky = 'clear'; d.look.yaw = d.look.pitch = 0; d.view = 'cabine'; window.__T.run(200); for (let i = 0; i < 120; i++) d.atmos.env.update(0.1); d.atmos.env.clouds.invalidate(); d.feel.steer.v = st; }, [h, st]);
      await shot(`cabine-${E.NIVEL}-${n}`, 'cabine');
      await p.screenshot({ path: `${dir}/zoom-${E.NIVEL}-${n}.jpg`, type: 'jpeg', quality: 92, timeout: 180000, clip: { x: W * 0.36, y: H * 0.5, width: W * 0.44, height: H * 0.5 } });
    }
    await b.close();
    process.exit(0);
  }
  if (E.ESCALA) {
    // nitidez extra da cabine pelo laço de verdade do jogo, com o intervalo entre quadros imposto; a imagem só é
    // desenhada em volta de cada troca (aqui a placa é simulada) e comparada com a de antes
    const R = await T(() => {
      const o = window.__ouro, d = o.drive; d.view = 'cabine'; o.hold = false;
      const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0;
      let now = performance.now(), draw = true; const real = d.render.bind(d);
      d.render = (...a) => { if (draw) real(...a); };
      const c = document.createElement('canvas'); c.width = 96; c.height = 43; const x2 = c.getContext('2d', { willReadFrequently: true });
      const look = () => { x2.drawImage(o.cv, 0, 0, 96, 43); return x2.getImageData(0, 0, 96, 43).data; };
      const diff = (a, b) => { let s = 0, m = 0; for (let i = 0; i < a.length; i += 4) { const q = Math.abs((a[i] + a[i + 1] + a[i + 2] - b[i] - b[i + 1] - b[i + 2]) / 3); s += q; if (q > m) m = q; } return { media: +(s / (a.length / 4)).toFixed(2), pior: Math.round(m) }; };
      const luz = (a) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += (a[i] + a[i + 1] + a[i + 2]) / 3; return Math.round(s / (a.length / 4)); };
      const frame = (ms, on) => { draw = on; now += ms; const P = Performance.prototype.now; o.last = now - ms; o.loop(now); return P; };
      const play = (sec, cost, pics) => { const ev = []; let t = 0, x = o.extra.x; while (t < sec * 1000) { const ms = cost(o.extra.x); frame(ms, false); t += ms; if (o.extra.x !== x) { const e = { s: +(t / 1000).toFixed(1), de: x, para: o.extra.x }; x = o.extra.x; if (pics) { const to = o.extra.x; o.extra.x = e.de; o.sharpen(); frame(1, true); frame(1, true); const a0 = look(); frame(1, true); const a1 = look(); o.extra.x = to; o.sharpen(); frame(1, true); const b0 = look(); frame(1, true); const b1 = look(); Object.assign(e, { luz: [luz(a1), luz(b0), luz(b1)], semTroca: diff(a0, a1), naTroca: diff(a1, b0), depois: diff(b0, b1), px: o.cv.width }); } ev.push(e); } } return { trocas: ev.length, fim: o.extra.x, ev: ev.slice(0, 6) }; };
      const zero = () => { o.extra = new o.extra.constructor(() => o.sharpen()); o.sharpen(); };
      const out = { nivel: o.gov.tier, comeca: o.extra.x };
      zero(); out.folga = play(8, () => 16.7, true);
      out.lento = play(8, () => 45, true);
      zero(); out.so_aguenta_simples = play(600, (x) => (x ? 28 : 16.7));
      zero(); out.aguenta_metade = play(600, (x) => (x > 0.5 ? 24 : 16.7));
      zero(); out.travadinha = play(20, () => 16.7); const k = o.extra.x; frame(3000, false); out.volta_ao_app = { antes: k, depois: play(5, () => 16.7).trocas };
      // agora no relógio de verdade, com a placa simulada devagar
      zero(); o.extra.x = 1; o.sharpen(); d.render = real; draw = true;
      const T0 = Performance.prototype.now.call(performance); let n = 0; while (o.extra.x && n < 30) { const t = Performance.prototype.now.call(performance); o.drive.renderer.getContext().finish(); o.last = 0; const ms = n ? window.__ms : 300; o.loop(ms); const px = new Uint8Array(4); const g = d.renderer.getContext(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); window.__ms = Performance.prototype.now.call(performance) - t; n++; }
      out.de_verdade = { quadros: n, segundos: +((Performance.prototype.now.call(performance) - T0) / 1000).toFixed(1), fim: o.extra.x };
      window.requestAnimationFrame = raf; o.hold = true;
      // vidro: quanto demora a secar depois que a chuva para
      const G = d.truck.glass, L = d.atmos.env.sky.light, l = { zenith: L.zenith, horizon: L.fogColor, sunColor: L.sunColor, dir: L.dir };
      const dry = (v, w) => { G.wet = 1; G.wipe = w; let t = 0; while (G.wet > 0.015 && t < 200) (G.update(1 / 60, 0, v, l), (t += 1 / 60)); G.wipe = 0; return +t.toFixed(1); };
      out.seca_s = { parado: dry(0, 0), a72: dry(20, 0), limpador: dry(0, 2) };
      return out;
    });
    console.log(JSON.stringify(R, null, 1));
    ok('começa no lado barato', R.comeca === 0);
    ok('com folga sobe até o máximo', R.folga.fim === 1);
    ok('lento: cai em menos de 2 s', R.lento.fim === 0 && R.lento.ev[0].s < 2);
    ok('aparelho que só aguenta o simples não fica oscilando em 10 min', R.so_aguenta_simples.fim === 0 && R.so_aguenta_simples.trocas <= 6);
    ok('aparelho que aguenta metade fica na metade', R.aguenta_metade.fim === 0.5 && R.aguenta_metade.trocas <= 7);
    ok('voltar ao app não derruba', R.volta_ao_app.depois === 0);
    ok('a troca não pisca', [...R.folga.ev, ...R.lento.ev].every((e) => Math.abs(e.luz[1] - e.luz[0]) <= 2 && e.naTroca.media < 3));
    ok('na placa lenta de verdade, cai', R.de_verdade.fim === 0);
    ok('vidro seca', R.seca_s.parado < 60 && R.seca_s.a72 < 20 && R.seca_s.limpador < 8);
    await b.close();
    process.exit(nok ? 1 : 0);
  }
  if (E.SOCAB) {
    // cabine: cada peça pelo toque direto nela, conferindo o que muda no caminhão
    await shot('c-0', 'cabine');
    await T(() => { window.__T.run(12); });
    const S = () => T(() => { const o = window.__ouro, d = o.drive; return { radio: o.radio, hazard: d.hazard, air: d.truck.glass.defrost, lamp: d.lamp, key: d.engine.running || d.crank > 0, window: d.window, hand: d.hand, ret: d.ret, blink: d.blink, wipe: d.truck.glass.wipe, zoom: d.zoom, phone: d.phone.mode }; });
    const press = (n, dy = 0, hold = false) => T(([n, dy, hold]) => { const o = window.__ouro, d = o.drive, V = d.camera.position.constructor; d.pose(0.001); d.camera.updateMatrixWorld(); const sw = d.truck.sw; sw.root.updateWorldMatrix(true, true); const v = sw.tip(n, new V()).project(d.camera); const x = ((v.x + 1) / 2) * innerWidth, y = ((1 - v.y) / 2) * innerHeight + dy; const el = document.elementFromPoint(x, y); const hit = window.__T.at(x, y, hold); return { n, x: Math.round(x), y: Math.round(y), em: el?.className?.baseVal ?? el?.className ?? el?.tagName }; }, [n, dy, hold]);
    let was = await S();
    // o painel só acompanha: tocar nas peças não muda nada
    for (const n of ['radio', 'hazard', 'air', 'lamp', 'key', 'window', 'hand', 'ret', 'wiper', 'nav', 'phone', 'glass']) await press(n);
    await T(() => window.__T.run(20));
    ok('cabine: tocar no painel não liga nada', JSON.stringify(await S()) === JSON.stringify(was), JSON.stringify(await S()));
    // e os botões da tela mexem cada um a sua peça
    await T(() => (window.__T.tap('.ot-more'), window.__T.run(20)));
    was = await S();
    for (const [q, k] of [['.ot-rad', 'radio'], ['.ot-haz', 'hazard'], ['.ot-air', 'air'], ['.ot-lamp', 'lamp'], ['.ot-win', 'window'], ['.ot-hand', 'hand'], ['.ot-ret', 'ret'], ['.ot-bl', 'blink'], ['.ot-br', 'blink'], ['.ot-wip', 'wipe'], ['.ot-key', 'key']]) {
      const hit = await T((q) => { const h = window.__T.tap(q); window.__T.run(20); return h; }, q);
      const now = await S();
      ok(`botão ${q} mexe ${k}`, hit && now[k] !== was[k], JSON.stringify([was[k], now[k]]));
      was = now;
      if (k === 'hazard' || k === 'window' || k === 'air') await shot('c-' + k, 'cabine');
      if (await T(() => !document.querySelector('.ot-open'))) await T(() => (window.__T.tap('.ot-more'), window.__T.run(20)));
    }
    await T(() => window.__T.run(60));
    await shot('c-1', 'cabine');
    await T(() => (window.__T.tap('.ot-more'), window.__T.run(30)));
    await shot('c-2', 'cabine');
    // chave desligada não anda; pisar dá a partida
    const g = await T(() => { const o = window.__ouro, d = o.drive, T = window.__T; d.hand = false; d.ret = 0; if (d.engine.running) o.hud.on.key(); T.run(40); const r0 = Math.round(d.engine.rpm); T.press('.ot-gas', 2, true); T.run(20); const a = d.engine.running; T.run(120); T.press('.ot-gas', 2, false); return { r0, cedo: a, liga: d.engine.running, v: +d.rig.v.toFixed(1) }; });
    ok('chave: desliga o motor e o pé dá a partida', g.r0 < 300 && !g.cedo && g.liga && g.v > 0.5, JSON.stringify(g));
    // chuva no vidro da porta: molhado, baixado pela metade, levantado (parte de cima só úmida)
    await T(() => { const o = window.__ouro, d = o.drive; const go = (window.__go = (n) => { for (let i = 0; i < n; i++) { d.rain = 0.85; window.__T.run(3); d.pose(0.05); } }); d.sky = 'rain'; d.window = 0; d.hand = true; go(160); });
    await shot('c-chuva-1', 'cabine');
    await T(() => { const d = window.__ouro.drive; d.window = 0.55; window.__go(24); });
    await shot('c-chuva-2', 'cabine');
    await T(() => { const d = window.__ouro.drive; d.window = 0; window.__go(24); });
    await shot('c-chuva-3', 'cabine');
    console.log(nok || bad.length ? 'FALHOU' : 'CABINE OK');
    await b.close();
    process.exit(nok ? 1 : 0);
  }
  // segue as setas até a frente da carreta, põe a ré e encaixa
  const rA = await T(async () => { const o = window.__ouro, l = o.drive.rig.tl[0], O = [0, 0, 0, 0, 0]; const lat0 = o.drive.rig.lat; const goal = -13.1; return window.__T.drive({ v: 3.2, stop: 34 + 33, path: [[34 + 7, lat0], [34 + 25, goal]], max: 6000 }); });
  const aim = await T(() => { window.__T.run(8); return { aim: window.__ouro.drive.aim, pisca: document.querySelector('.ot-box').classList.contains('ask'), txt: document.querySelector('#nt-root')?.textContent }; });
  ok('setas levam até a frente da carreta e o câmbio pede a ré', aim.aim === 'encaixe' && aim.pisca && rA.dano === 0, JSON.stringify([aim, rA]));
  await shot('1-ponha-a-re', 'fora');
  await T(() => window.__T.tap('.ot-box'));
  const mei = await T(() => { const o = window.__ouro, T = window.__T, g = o.drive.rig; const s0 = g.s; let n = 0; T.press('.ot-gas', 2, true); while (n++ < 900 && g.s > s0 - 14) T.run(1); return { sel: o.drive.ctl.sel, v: +g.v.toFixed(1), n }; });
  await shot('1-re-ate-a-carreta', 'fora');
  const hk = await T(() => { const o = window.__ouro, T = window.__T, g = o.drive.rig; let n = 0; while (n++ < 1500 && !g.coupled) T.run(1); T.press('.ot-gas', 2, false); T.run(30); return { coupled: g.coupled, sel: o.drive.ctl.sel, seg: +(n / 60).toFixed(1), dano: g.dmg, avisos: [...document.querySelectorAll('#nt-root>*')].filter((e) => !e.classList.contains('out') && !e.classList.contains('nt-out')).map((e) => e.textContent).join('|') }; });
  ok('ré até a carreta: engata sozinho e o aviso antigo sai', hk.coupled && hk.sel === 1 && hk.dano === 0 && !/r\u00e9/i.test(hk.avisos ?? ''), JSON.stringify([mei, hk]));
  await T(() => window.__T.run(120));
  await shot('1-engatado', 'fora');
  const y0 = await T(() => window.__ouro.drive.rig.lat);
  const r0 = await T((y) => window.__T.drive({ v: 7, stop: 999, until: () => window.__ouro.drive.rig.s > 150, path: [[40, y], [104, -1.9]] }), y0);
  const jb = await T(() => { const o = window.__ouro; return { id: o.job.id, to: o.job.to, km: o.job.km, pay: o.job.pay, L: Math.round(o.drive.road.L) }; });
  ok('o frete é o do cartão tocado', jb.id === want.id && jb.to === want.to && jb.pay === want.pay && Math.abs(jb.L - want.km * 1000) < Math.max(400, want.km * 10), JSON.stringify([want, jb]));
  ok('sai do pátio para a pista', r0.dano === 0 && Math.abs(r0.lat + 1.9) < 0.8, JSON.stringify(r0));
  if (E.SOCARGA) { console.log(nok || bad.length ? 'FALHOU' : 'CARGA OK'); await b.close(); process.exit(nok ? 1 : 0); }
  // carro de alerta: medido a viagem inteira
  const wide = await T(() => { const d = window.__ouro.drive; if (!d.escort) return null; const m = (window.__E = { min: 1e9, max: 0, back: 0, car: 1e9, pmin: 1e9, pmax: 0, pcar: 1e9, abre: 0, cruza: 0 }); const st = d.step.bind(d); d.step = (dt) => { st(dt); const e = d.escort, b = e.body, c = d.rig.tl[0]; if (d.rig.s < 230) return; const pb = d.pilot.body; if (d.rig.s > 400 && d.rig.s < d.road.L - 320) { const pg = pb.s - pb.aft - d.rig.s - d.bodies[0].fore; m.pmin = Math.min(m.pmin, pg); m.pmax = Math.max(m.pmax, pg); for (const q of d.traffic.cars) { if (q.way > 0) m.pcar = Math.min(m.pcar, Math.abs(q.s - pb.s) - q.len / 2 - pb.fore); else if (Math.abs(q.s - d.rig.s) < 6 && !q.hurt) { m.cruza++; m.abre = Math.max(m.abre, q.off); } } } const g = d.bodies[1].s - d.bodies[1].aft - b.s - b.fore; m.min = Math.min(m.min, g); if (d.rig.s < d.road.L - 120) m.max = Math.max(m.max, g); for (const q of d.traffic.cars) if (Math.abs(-q.way * 1.9 + q.off - b.lat) < 1.9) m.car = Math.min(m.car, Math.abs(q.s - b.s) - q.len / 2 - b.fore); }; return true; });
  if (wide) await T(() => { const d = window.__ouro.drive; const c = d.traffic.cars.filter((q) => q.way > 0); c[0].s = d.escort.body.s - 22; c[0].v = 14; c[1].s = d.rig.s + 120; c[1].v = 9; if (c[2]) (c[2].s = d.escort.body.s - 45), (c[2].v = 16); });
  await shot('1-saida', 'fora');
  // volante solto e automático ligado: o rumo não pode mudar sozinho
  const st = await T(() => { const o = window.__ouro; return o.drive.road.stops.map((q) => ({ s: q.s, kind: q.kind, side: q.side, h: q.half })); });
  const gas = st.find((q) => q.kind === 'station');
  // radar: aviso antes, foto e multa para quem passa acima do limite
  const rq = await T((g) => window.__ouro.drive.radars.spots.find((q) => q.s < g - 420) ?? null, gas.s);
  if (rq) {
    const a = await T(async (s) => { const o = window.__ouro; await window.__T.drive({ v: 21.4, stop: s + 900, until: () => o.drive.rig.s > s - 135, path: [[0, -1.9]] }); return { al: o.drive.alert, hud: document.querySelector('.ot-alert').textContent, vis: !document.querySelector('.ot-alert').hidden }; }, rq.s);
    ok('radar avisado antes, com distância e limite', a.al?.kind === 'radar' && a.vis && /\d+ m/.test(a.hud), JSON.stringify([rq, a]));
    await shot('2-radar', 'fora');
    await shot('3-radar-cabine', 'cabine');
    const f = await T(async (s) => { const o = window.__ouro, d = o.drive; d.view = 'fora'; await window.__T.drive({ v: 21.4, stop: s + 900, until: () => d.rig.s > s - 45, path: [[0, -1.9]] }); const f0 = o.fines; for (let i = 0; i < 300 && d.rig.s < s + 3; i++) { d.rig.v = 27; window.__T.run(1); } return [f0, o.fines]; }, rq.s);
    ok('radar fotografa e multa acima do limite', f[0] === 0 && f[1] > 0, JSON.stringify(f));
    await shot('2-flash', 'fora');
  } else console.log('- sem radar antes do posto nesta rota');
  const r1 = await T(async (s) => { const o = window.__ouro, T = window.__T; o.drive.fuel = 0.4; return T.drive({ v: 21.4, auto: true, stop: s - 150, until: () => o.drive.rig.s > s - 260, path: [[0, -1.9]] }); }, gas.s);
  ok('estrada até perto do posto', r1.dano === 0 && r1.desvio < 1.6, JSON.stringify(r1));
  const free = await T(() => { const o = window.__ouro, T = window.__T, g = o.drive.rig; const y = g.tr.yaw, s0 = g.steer; T.wheel(0); T.run(40); const y1 = g.tr.yaw, v = g.v; if (!(o.drive.ctl.cruise > 0) && g.v > 3) T.tap('.ot-cruise'); T.run(20); const c0 = o.drive.ctl.cruise; T.tap('.ot-minus'); const c1 = o.drive.ctl.cruise; T.tap('.ot-plus'); const c2 = o.drive.ctl.cruise; T.run(60); return { gira: +(g.tr.yaw - y1).toFixed(5), volante: g.steer, km: [c0, c1, c2].map((x) => Math.round(x * 3.6)), mostra: document.querySelector('.ot-auto b').textContent }; });
  ok('volante solto com automático: o caminhão segue reto', Math.abs(free.gira) < 1e-4 && free.volante === 0, JSON.stringify(free));
  ok('− e + mudam a velocidade e ela aparece', free.km[1] === free.km[0] - 5 && free.km[2] === free.km[0] && free.mostra === String(free.km[2]));
  await shot('2-estrada', 'fora');
  await shot('3-cabine', 'cabine');
  await T(() => (window.__T.tap('.ot-more'), window.__T.run(30)));
  await shot('3-cabine-painel', 'cabine');
  await shot('2-estrada-painel', 'fora');
  if (wide) {
    // de lado e de trás, com a escolta inteira no quadro
    for (const [n, a, view] of [['3-escolta-perto', 2.5, 'longe'], ['3-escolta-longe', 0.35, 'longe'], ['3-escolta-lado', 1.45, 'longe'], ['3-escolta-frente', 3.14, 'longe']]) { await T((a) => { const l = window.__ouro.drive.look; l.yaw = a; l.t = -9; }, a); await shot(n, view); }
    await T(() => { window.__ouro.drive.look.yaw = 0; });
  }
  // posto: entra no pátio, para ao lado da bomba, abastece e sai
  const r2 = await T(async ([s]) => { window.__ouro.drive.view = 'fora'; return window.__T.drive({ v: 8, stop: s + 7, path: [[s - 78, -1.9], [s - 34, -15.4], [s + 30, -15.4]], max: 9000 }); }, [gas.s]);
  ok('para na bomba do posto', Math.abs(r2.v) < 0.1 && r2.dano === 0, JSON.stringify(r2));
  await shot('4-posto', 'fora');
  await shot('5-posto-longe', 'longe');
  const f0 = await T(() => { const o = window.__ouro; window.__T.run(12); const g = document.querySelector('.ot-go'); return { fuel: o.drive.fuel, txt: g.hidden ? '' : g.textContent, tap: !g.hidden && window.__T.tap('.ot-go') }; });
  await p.waitForTimeout(900);
  const f1 = await T(() => window.__ouro.drive.fuel);
  ok('abastece pelo botão', f0.tap && f1 > 0.95, `${f0.txt} ${f0.fuel.toFixed(2)} → ${f1.toFixed(2)}`);
  await p.waitForTimeout(900);
  const L = await T(() => window.__ouro.drive.road.L);
  const r3 = await T(async ([s, L]) => window.__T.drive({ v: 21.4, auto: true, stop: L, until: () => window.__ouro.drive.rig.s > L - 230, path: [[s + 28, -15.4], [s + 72, -1.9]] }), [gas.s, L]);
  ok('volta para a pista e segue até a cidade do destino', r3.dano === 0, JSON.stringify(r3));
  // galpão: entra de frente e para na vaga
  const r4 = await T(async (L) => window.__T.drive({ v: 6.5, stop: L + 18 + 4.4, path: [[L - 92, -1.9], [L - 40, -19.6], [L + 60, -19.6]], max: 12000 }), L);
  const park = await T(() => window.__ouro.drive.park);
  ok('estaciona dentro da vaga do galpão', park === 1 && r4.dano === 0, JSON.stringify({ ...r4, park }));
  await shot('6-galpao', 'fora');
  await shot('7-galpao-longe', 'longe');
  await shot('8-galpao-cabine', 'cabine');
  // ré: alavanca no R, 14 m para trás, e volta
  const back = await T(() => { const o = window.__ouro, T = window.__T, g = o.drive.rig; o.drive.view = 'fora'; const s0 = g.s; T.tap('.ot-box'); const sel = o.drive.ctl.sel; T.press('.ot-gas', 2, true); for (let i = 0; i < 1500 && g.s > s0 - 14; i++) T.run(1); T.press('.ot-gas', 2, false); T.press('.ot-brk', 3, true); T.run(120); T.press('.ot-brk', 3, false); T.run(20); const r = { sel, andou: +(s0 - g.s).toFixed(1), art: +(g.tr.yaw - g.tl[0].yaw).toFixed(3), dano: g.dmg }; T.tap('.ot-box'); r.volta = o.drive.ctl.sel; return r; });
  ok('ré com a carreta', back.sel === -1 && back.volta === 1 && back.andou > 12 && back.dano === 0, JSON.stringify(back));
  await T(() => { window.__T.run(20); window.__T.tap('.ot-box'); window.__T.run(20); });
  await shot('9-re', 'fora');
  await T(() => { window.__T.run(20); window.__T.tap('.ot-box'); window.__T.run(20); });
  const r5 = await T(async (L) => window.__T.drive({ v: 4, stop: L + 18 + 4.4, path: [[0, -19.6]], max: 6000 }), L);
  ok('estaciona de novo', (await T(() => window.__ouro.drive.park)) === 1, JSON.stringify(r5));
  if (wide) { const e = await T(() => window.__E); ok('escolta: nunca encosta na carreta nem em carro, e não fica para trás', e.min > 1.5 && e.car > 0.3 && e.max < 75, JSON.stringify(e)); ok('viatura: à frente sem encostar em ninguém, e a outra mão abre espaço', e.pmin > 6 && e.pmax < 95 && e.pcar > 0.3 && (!e.cruza || e.abre > 1), ''); }
  // sólidos: tenta atravessar a parede do galpão, no fim da prova, com o dano guardado
  const tap = await T(() => { window.__T.run(12); return window.__T.tap('.ot-go'); });
  for (const k of [0.75, 0.4]) { await T((k) => { const o = window.__ouro; for (let i = 0; i < 900 && o.stage === 'fim' && o.drive.load > k; i++) window.__T.run(1); }, k); await shot('10-descarga-' + k * 100); }
  await T(() => { const o = window.__ouro; for (let i = 0; i < 900 && o.stage !== 'conta'; i++) window.__T.run(1); });
  ok('descarrega e recebe', tap && (await T(() => window.__ouro.stage)) === 'conta');
  await shot('10-conta');
  console.log('máx', await T(() => Math.round(window.__T.max)), 'km/h · viagem', await T(() => Math.round(window.__ouro.sec)), 's de jogo');
  console.log(nok || bad.length ? `FALHOU: ${nok} · erros ${bad.length}` : 'VIAGEM OK');
} finally {
  await b.close();
}
