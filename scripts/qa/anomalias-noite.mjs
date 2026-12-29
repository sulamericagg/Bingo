// NOITE (Anomalias): ENTRA na partida pelo menu e prova o jogo inteiro, tocando nos botões de verdade:
//   1) cada anomalia do lugar muda a imagem e pode ser vista de um ponto aonde se chega andando;
//   2) decorar → apagar → achar → fotografar todas → 6h (vitória com estrelas);
//   3) Comprido: parado enquanto se olha; pega quem não olha (derrota com o porquê) e dá para voltar.
//   QA_URL=http://127.0.0.1:5424/ node scripts/qa/anomalias-noite.mjs [noite] [medo]
import * as q from './lib.mjs';

const NIGHT = +(process.argv[2] || 1), FEAR = process.argv[3] || 'normal';
const bad = [];
const ok = (c, m) => { console.log(`${c ? '✓' : '✗'} ${m}`); if (!c) bad.push(m); };

const helpers = () => {
  const N = () => window.__ano.noite;
  const Q = (window.__nq = {
    // andar em grade de 25 cm desde o começo
    reach() {
      const n = N(), S = 0.25, seen = new Map(), k = (i, j) => i + ',' + j;
      const st = [[0, Math.round(-1.5 / S)]];
      seen.set(k(...st[0]), st[0]);
      while (st.length) {
        const [i, j] = st.pop();
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const x = i + a, z = j + b;
          if (seen.has(k(x, z)) || Math.abs(x * S) > 8 || z * S > 6 || z * S < -26) continue;
          if (!n.col.isFree(x * S, z * S, 0.27)) continue;
          seen.set(k(x, z), [x, z]);
          st.push([x, z]);
        }
      }
      return [...seen.values()].map(([i, j]) => [i * S, j * S]);
    },
    look(x, z, p) {
      const n = N();
      n.fp.place(x, z);
      n.fpc.lookAt(x, 1.52, z, p[0], p[1], p[2]);
      n.lagYaw = n.fpc.yaw; n.lagPitch = n.fpc.pitch;
      n.fpc.apply(n.cam, 0, n.fp, null);
      n.cam.updateMatrixWorld(true);
      n.lanternaStep(0);
    },
    /** melhor ponto para ver a anomalia */
    spot(a) {
      const n = N();
      let best = null, bd = 1e9;
      for (const [x, z] of (Q.pts ??= Q.reach())) {
        const d = Math.hypot(x - a.p[0], z - a.p[2]);
        if (d < 1.2 || d > 6) continue;
        const e = Math.abs(d - 2.6);
        if (e >= bd) continue;
        Q.look(x, z, a.p);
        if (n.vejo(...a.p, 1)) (best = [x, z]), (bd = e);
      }
      return best;
    },
    px() {
      const n = N(), c = document.createElement('canvas');
      c.width = 160; c.height = 90;
      const x = c.getContext('2d', { willReadFrequently: true });
      n.render();
      x.drawImage(n.r.domElement, 0, 0, 160, 90);
      return x.getImageData(0, 0, 160, 90).data;
    },
    diff(a) {
      const n = N(), s = Q.spot(a);
      if (!s) return null;
      Q.look(...s, a.p);
      const g = () => { for (let i = 0; i < 4; i++) n.probes(); return Q.px(); };
      a.on(false);
      const A = g();
      a.on(true); a.tick?.(0.03, n.cam.position); a.tick?.(0.03, n.cam.position);
      const B = g();
      a.on(false);
      let k = 0;
      for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 40) k++;
      return k;
    },
  });
};

(async () => {
  const { page, errs } = await q.open('pixel');
  const dev = q.URL.includes('.html');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.evaluate(([f]) => { localStorage.setItem('bo-introseen-anomalias', '1'); localStorage.setItem('bloop-intro-anomalias', '1'); localStorage.setItem('bw-anomalias', JSON.stringify({ v: 1, diff: f, maps: { hospital: { done: 4, stars: [] } }, runs: 0, photos: 0, caught: 0, voice: false, tut: {} })); }, [FEAR]);
  if (dev) await page.reload();
  else {
    await q.waitHub(page);
    await page.evaluate(() => void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === 'anomalias')));
  }
  await page.waitForFunction(() => window.__ano, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  // JOGAR visível em cada página do menu, até entrar
  for (const [w, h] of [[844, 390], [740, 360]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(500);
    await page.evaluate(() => window.__ano.showMenu());
    await page.waitForTimeout(900);
    let pages = 0;
    for (; pages < 3; pages++) {
      const r = await page.evaluate(() => { const b = [...document.querySelectorAll('.sm-play')].filter((x) => x.offsetParent).pop(); if (!b) return null; const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { in: r.top >= 0 && r.bottom <= innerHeight, hit: b.contains(e), x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      if (!r) break;
      ok(r.in && r.hit, `${w}x${h}: JOGAR inteiro na página ${pages + 1} do menu`);
      if (pages === 2 && w === 844) break;
      if (pages < 2) await page.touchscreen.tap(r.x, r.y);
      await page.waitForTimeout(1200);
    }
    await q.shot(page, `noite-menu-${w}`);
    if (w === 740) { const b = await page.evaluate(() => { const b = [...document.querySelectorAll('.sm-play')].filter((x) => x.offsetParent).pop().getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }); await page.evaluate((n) => (window.__ano.selNight = n), NIGHT); await page.touchscreen.tap(...b); }
    else await page.evaluate(() => (window.__ano.menuMode = ''));
  }
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction(() => window.__ano.noite, null, { timeout: 120000 });
  ok(true, 'entrou na partida pelo menu');
  await page.waitForTimeout(1500);
  await page.evaluate(helpers);
  await q.shot(page, 'noite-1-decora');

  // 1) todas as anomalias, com a luz acesa
  const list = await page.evaluate(() => window.__ano.noite.c.anos.map((a) => a.id));
  await page.evaluate(() => { const n = window.__ano.noite; n.paused = true; });
  for (const id of list) {
    const k = await page.evaluate((id) => window.__nq.diff(window.__ano.noite.c.anos.find((a) => a.id === id)), id);
    ok(k !== null && k > 25, `anomalia ${id}: ${k === null ? 'SEM ponto de visão' : k + ' px mudam'}`);
  }
  await page.evaluate(() => { const n = window.__ano.noite; n.casa(); n.paused = false; n.last = performance.now(); });

  // 2) decorar → apagar
  const tap = async (s) => { const b = await page.evaluate((s) => { const e = document.querySelector(s); const r = e?.getBoundingClientRect(); return r && r.width ? [r.left + r.width / 2, r.top + r.height / 2] : null; }, s); if (b) await page.touchscreen.tap(...b); return !!b; };
  ok(await tap('.nt-mem'), 'botão "Já decorei" responde');
  for (let i = 0; i < 40 && (await page.evaluate(() => window.__ano.noite.st)) !== 'onda'; i++) { await page.evaluate(() => window.__ano.noite.tick(12, 0.05)); await page.waitForTimeout(60); }
  ok((await page.evaluate(() => window.__ano.noite.st)) === 'onda', 'luzes apagaram, a noite começou');
  await page.waitForTimeout(700);
  await q.shot(page, 'noite-2-comeca');

  // 3) regra do Comprido + derrota
  const c = await page.evaluate(() => {
    const n = window.__ano.noite;
    const l = n.live[0];
    if (n.tut) { n.tut = false; n.hud.beforeAfter(null); }
    n.o.known.push('comprido');
    n.nasce('comprido', 0, -9);
    window.__nq.look(0, -2.5, [0, 1.6, -9]);
    const p = n.bicho.m.root.position, z0 = p.z;
    n.tick(60, 0.05);
    const still = Math.abs(p.z - z0);
    n.fpc.yaw += Math.PI;
    n.tick(24, 0.05);
    const moved = Math.abs(p.z - z0);
    return { still, moved, l: l?.id };
  });
  ok(c.still < 0.02, `olhando: não anda (${c.still.toFixed(2)} m)`);
  ok(c.moved > 0.6, `sem olhar: vem (${c.moved.toFixed(2)} m)`);
  await page.evaluate(() => { const n = window.__ano.noite; n.fpc.yaw += Math.PI; n.tick(3, 0.03); });
  await page.waitForTimeout(500);
  await q.shot(page, 'noite-3-criatura');
  const lost = await page.evaluate(() => { const n = window.__ano.noite; n.fpc.yaw += Math.PI; for (let i = 0; i < 400 && n.st === 'onda'; i++) n.tick(1, 0.05); return n.st; });
  ok(lost === 'pego', 'sem olhar: pega o jogador');
  await page.evaluate(() => window.__ano.noite.tick(19, 0.05));
  await q.shot(page, 'noite-4-bote');
  await page.evaluate(() => window.__ano.noite.tick(16, 0.05));
  await page.waitForSelector('.nt-pan [data-a=volta]', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(400);
  await q.shot(page, 'noite-5-pego');
  ok(await tap('.nt-pan [data-a=volta]'), 'derrota mostra quem pegou, a regra e "Tentar de novo"');
  await page.waitForTimeout(500);
  ok((await page.evaluate(() => window.__ano.noite.st)) === 'onda', 'voltou para a noite');

  // 4) achar e fotografar tudo, tocando no botão FOTO
  const total = await page.evaluate(() => window.__ano.noite.total);
  let shots = 0;
  for (let g = 0; g < 40; g++) {
    const s = await page.evaluate(() => {
      const n = window.__ano.noite;
      if (n.st === 'fim') return { end: 1 };
      n.sai(true); n.spawnT = 99; n.evT = 99; n.flashes = n.cfg.flashes; n.photoCd = 0;
      if (n.st === 'alivio') { n.tick(200, 0.05); return {}; }
      // vira de costas para as anomalias entrarem
      if (!n.live.length) { for (const y of [0, 1.6, 3.1, 4.7]) { n.fpc.yaw = y; n.tick(3, 0.05); } if (!n.live.length) { n.fp.place(0, 2.5); n.tick(3, 0.05); } if (!n.live.length) { n.fp.place(0, -20); n.tick(3, 0.05); } return {}; }
      const a = n.live[0], p = window.__nq.spot(a);
      window.__nq.look(...p, a.p);
      n.tick(4, 0.03);
      window.__nq.look(...p, a.p);
      return { id: a.id, k: n.found.length, name: n.c.name(a.r) };
    });
    if (s.end) break;
    if (!s.id) continue;
    await page.waitForTimeout(250);
    if (shots < 5) await q.shot(page, `noite-6-acha${++shots}`);
    await tap('.nt-foto');
    await page.waitForTimeout(500);
    const n = await page.evaluate(() => window.__ano.noite.found.length);
    ok(n === s.k + 1, `fotografou ${s.id} (${s.name}) ${n}/${total}`);
    if (n !== s.k + 1) break;
  }
  ok((await page.evaluate(() => window.__ano.noite.st)) === 'fim', 'todas as fotos: amanheceu');
  await page.waitForSelector('.nt-pan .nt-st', { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(500);
  await q.shot(page, 'noite-7-venceu');
  ok(await page.evaluate(() => !!document.querySelector('.nt-pan .nt-st') && JSON.parse(localStorage['bw-anomalias']).maps.hospital.stars.some((x) => x > 0)), 'vitória com estrelas salvas');
  const e = errs.filter((x) => !/willReadFrequently|ReadPixels/.test(x));
  ok(!e.length, `sem erros na página ${e.slice(0, 3).join(' | ')}`);
  await q.closeBrowser();
  console.log(bad.length ? `\n${bad.length} falha(s)` : '\ntudo certo');
  process.exit(bad.length ? 1 : 0);
})();
