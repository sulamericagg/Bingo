// Capturas do "Sobreviva aos Desastres" 3D (antes/depois da adoção do src/3d/gfx).
//   QA_URL=http://127.0.0.1:5401/ node scripts/qa/gfx-disaster.mjs <prefixo> [tier] [lista]
// Força cenários fixos (mesmo mapa e semente) e tira prints em momentos fixos da rodada.
// Mede também chamadas de desenho/triângulos (renderer.info) e erros de console.
import * as q from './lib.mjs';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const prefix = process.argv[2] || 'after';
const tier = process.argv[3] ?? '3';
const only = process.argv[4] ? process.argv[4].split(',') : null;
const W = 844, H = 390;
const CLOSE = ['tsunamiC', 'vulcaoC'];

// [nome, mapa, desastres, instantes (s depois de começar a fase de desastre; negativo = antes)]
const CASES = [
  ['calmo', 'vila', ['terremoto'], [-1]],
  ['tsunami', 'ilha', ['tsunami'], [3, 9, 15]],
  ['tsunamiC', 'ilha', ['tsunami'], [2]],
  ['vulcaoC', 'vila', ['vulcao'], [2]],
  ['vulcao', 'vila', ['vulcao'], [4, 12]],
  ['tornado', 'vila', ['tornado'], [5]],
  ['enchente', 'praia', ['enchente'], [8]],
  ['nevasca', 'polo', ['nevasca'], [5]],
].filter((c) => !only || only.includes(c[0]));

(async () => {
  await q.ensureBaseState();
  const { ctx, page, errs, warns } = await q.open('land844', { q: `&dz3d=1&nointro`, url: q.URL });
  await page.addInitScript((t) => { try { localStorage.setItem('bo-quality', t); localStorage.setItem('bw-intro2.disaster', '1'); } catch {} }, tier);
  await page.reload({ waitUntil: 'load' });
  if (!(await q.waitHub(page))) throw new Error('hub não abriu');
  await page.evaluate(() => void window.__bloop.launchGame(window.__bloop.listGames().find((g) => g.id === 'disaster')));
  let ok = false;
  for (let i = 0; i < 120; i++) {
    await page.waitForTimeout(500);
    // abertura do jogo (1ª vez): toca para pular
    if (await page.evaluate(() => !!window.__dz3)) { ok = true; break; }
    if (i % 4 === 3) await page.touchscreen.tap(W * 0.5, H * 0.5).catch(() => {});
  }
  if (!ok) { console.log('ERRO: __dz3 não apareceu'); console.log(errs.join('\n')); await q.closeBrowser(); process.exit(1); }
  await page.setViewportSize({ width: W, height: H });
  await page.waitForTimeout(1500);
  const report = { prefix, tier, cases: [], errs, warns: warns.slice(0, 20) };
  for (const [name, mapId, dis, times] of CASES) {
    const found = await page.evaluate(({ mapId, dis, keep }) => {
      const dz = window.__dz3;
      // acha o tema do mapa pedido sorteando cenários (o catálogo não é exposto)
      const base = dz.sc;
      const T = (id, name, sky, far, mid, ground, groundTop, farKind, n, wall, roof, leaf, trunk) => ({ id, name: () => name, sky, far, mid, ground, groundTop, farKind, houses: n[0], towers: n[1], trees: n[2], floats: n[3], crates: n[4], wall, roof, leaf, trunk });
      const MAPS = {
        vila: T('vila', 'Vila', ['#7cc8ff', '#b8e4ff', '#e9f7ff'], '#9cc7e8', '#7fbf7a', '#7a5233', '#59c35a', 'hills', [5, 1, 4, 2, 4], ['#ffd9a8', '#ffe9c9', '#f6c9e4', '#cfe8ff'], ['#e2574c', '#d9822b', '#9b5de5'], '#3fb54f', '#8a5a33'),
        praia: T('praia', 'Praia', ['#4fc3ff', '#9fe3ff', '#fff3d6'], '#5ac8e8', '#f5d58a', '#d9a75a', '#ffe39a', 'sea', [3, 2, 4, 3, 3], ['#fff3e0', '#c9f3ff', '#ffd6e0'], ['#ff7a59', '#3ab0c9', '#ffb03a'], '#35c46a', '#b07a43'),
        ilha: T('ilha', 'Ilha', ['#39b8ff', '#8fe0ff', '#f2fff6'], '#47b9d9', '#59d07a', '#c99a5b', '#68d05b', 'sea', [3, 1, 6, 3, 2], ['#f7e1b5', '#ffe9d9'], ['#d9a648', '#c9773a'], '#2fbf5a', '#a8743f'),
        polo: T('polo', 'Polo Gelado', ['#8fd0ff', '#cdeaff', '#ffffff'], '#cfe3f7', '#a9cbe8', '#7fa3c4', '#ffffff', 'peaks', [3, 1, 3, 3, 2], ['#e8f4ff', '#cfe8ff'], ['#5a8fd6', '#e2574c'], '#2e8b6f', '#6b4423'),
      };
      dz.bench = true;
      // (só nos closes) o jogador não é eliminado: o ponto de vista precisa ficar no chão
      if (keep && !dz.__ko) { dz.__ko = dz.knockOut.bind(dz); dz.knockOut = (p) => { if (p !== dz.me) dz.__ko(p); }; }
      if (!keep && dz.__ko) { dz.knockOut = dz.__ko; dz.__ko = null; }
      dz.forced = { ...base, map: MAPS[mapId] || base.map, disasters: dis, seed: 4242, key: undefined, mod: 'none', tune: null, difficulty: 2 };
      dz.startRound();
      return { map: dz.sc.map.id, want: mapId };
    }, { mapId, dis, keep: CLOSE.includes(name) });
    const c = { name, map: found.map, shots: [] };
    // espera a fase de desastre
    let t0 = Date.now();
    const phaseOf = () => page.evaluate(() => ({ p: window.__dz3.phase, t: window.__dz3.phaseT }));
    const snap = async (tag) => {
      const info = await page.evaluate(() => { const r = window.__dz3.renderer.info; return { calls: r.render.calls, tris: r.render.triangles, tex: r.memory.textures, geo: r.memory.geometries, prog: r.programs?.length ?? 0, gfx: window.__dz3.gfx?.stats?.() ?? null }; });
      const p = await q.shot(page, `${prefix}-t${tier}-${name}-${tag}`);
      c.shots.push({ tag, p, ...info });
    };
    for (const tm of times) {
      if (tm < 0) { await page.waitForTimeout(3500); await snap('calmo'); continue; }
      for (let i = 0; i < 200; i++) {
        const ph = await phaseOf();
        if (ph.p === 'disaster' && ph.t >= tm) break;
        if (ph.p === 'end') break;
        await page.waitForTimeout(250);
      }
      await snap('d' + tm);
      // QA_TOP=1: mesmo instante visto de cima (acha buraco/emenda na água) + estado do fluido
      if (process.env.QA_TOP) {
        const st = await page.evaluate(() => {
          const dz = window.__dz3;
          if (!dz.__render) {
            dz.__render = dz.env.render.bind(dz.env);
            dz.env.render = () => {
              if (dz.__top) { const c = dz.camera; c.position.set(dz.__top[0], dz.__top[1], dz.__top[2] + 0.01); c.lookAt(dz.__top[0], 0, dz.__top[2]); c.updateMatrixWorld(); }
              dz.__render();
            };
          }
          dz.__top = [0, 56, 0];
          const f = dz.fluid; const T = dz.fluidTop; const o = dz.env.ocean;
          const r = (v) => +v.toFixed(2);
          return { f: f && { kind: f.kind, front: r(f.front), dir: f.dir, level: r(f.level), base: r(f.base), target: r(f.target) }, top: { vis: T.visible, pos: T.position.toArray().map(r), sc: T.scale.toArray().map(r) }, front: { vis: dz.fluidMesh.visible, pos: dz.fluidMesh.position.toArray().map(r) }, base: dz.baseMesh && { vis: dz.baseMesh.visible, pos: dz.baseMesh.position.toArray().map(r), sc: dz.baseMesh.scale.toArray().map(r) }, ocean: o && { y: r(o.mesh.position.y), off: r(o.depthOffset), vis: o.mesh.visible }, sea2: dz.sea2 && { vis: dz.sea2.visible, y: r(dz.sea2.position.y) } };
        });
        console.log('  estado d' + tm, JSON.stringify(st));
        await page.waitForTimeout(500);
        await snap('d' + tm + '-top');
        await page.evaluate(() => { window.__dz3.__top = null; });
      }
      // close no nível dos olhos: espera a frente entrar na ilha e põe o jogador no chão, de frente
      // para a onda/lava, a ~8 m (a câmera do jogo segue o jogador; só o ponto de vista é forçado)
      if (CLOSE.includes(name)) {
        let okc = null;
        for (let i = 0; i < 480 && !okc; i++) {
          okc = await page.evaluate((nospray) => {
            const dz = window.__dz3; const f = dz.fluid; const me = dz.me;
            if (!f || !f.dir || !me) return null;
            const R = 30;
            if (Math.abs(f.front) > R - (f.kind === 'water' ? -4 : 9)) return null;
            me.air = 99;
            if (nospray) dz.q = { ...dz.q, particleBudget: 0 };
            const x = f.front + f.dir * ((f.kind === 'water' ? 17 : 6.5) + f.speed * 0.45);
            // ponto de vista aberto para a rua: o z com mais folga lateral no corredor entre a frente e
            // 10 m atrás do jogador (casa ao lado tapa metade do quadro; casa na frente tapa a onda)
            const back = x + f.dir * 10; const xa = Math.min(back, f.front) - 2; const xb = Math.max(back, f.front) + 2;
            const pcs = dz.prefab?.pieces ?? [];
            const clear = (zz) => {
              let m = 99;
              for (const q of pcs) if (q.y < 5 && q.x > xa && q.x < xb) m = Math.min(m, Math.abs(q.z - zz) - Math.max(q.hx, q.hz));
              for (const b of dz.statics) if (b.y1 > 0.6 && !b.ground && b.x1 - b.x0 < 30 && xb > b.x0 && xa < b.x1) m = Math.min(m, zz < b.z0 ? b.z0 - zz : zz > b.z1 ? zz - b.z1 : 0);
              return m;
            };
            let z = 0; let best = -1;
            for (let c = -24; c <= 24; c += 1.5) { const sc = Math.min(clear(c), 9) - Math.abs(c) * 0.05; if (sc > best) { best = sc; z = c; } }
            me.pos.set(x, (dz.env.hAt ? dz.env.hAt(x, z) : 0) + 0.15, z);
            me.vel.set(0, 0, 0);
            dz.yaw = Math.atan2(-f.dir, 0.18);
            dz.pitch = 0.02;
            return { kind: f.kind, front: +f.front.toFixed(1), lv: +f.level.toFixed(2), x: +x.toFixed(1), z, folga: +clear(z).toFixed(1), alive: me.alive };
          }, !!process.env.QA_NOSPRAY);
          if (!okc) await page.waitForTimeout(250);
        }
        if (okc && process.env.QA_EVAL) console.log('  eval', JSON.stringify(await page.evaluate(`(function(dz){${process.env.QA_EVAL}})(window.__dz3)`)));
        if (okc) {
          await page.waitForTimeout(400); await snap('close' + tm); c.close = okc; console.log('  close', JSON.stringify(okc));
          // QA_SEQ=4: sequência (foto parada não prova movimento); o jogador fica onde está, a frente avança
          const nseq = Number(process.env.QA_SEQ ?? 0);
          // água: quadros juntos enquanto a onda chega e engole a câmera, depois espaçados (o que fica: lama, correnteza, destroços)
          const gap = (k) => (okc.kind !== 'water' ? 1100 : nseq <= 4 ? 170 : k <= 4 ? 90 : k === 5 ? 500 : 1400);
          for (let k = 1; k < nseq; k++) { await page.waitForTimeout(gap(k)); await page.evaluate(() => { window.__dz3.me.air = 99; }); await snap('seq' + k); }
        }
      }
    }
    // QA_SWITCH=0,2: troca o nível gráfico no meio da partida (o governador faz isso sozinho em aparelho fraco)
    for (const sw of (process.env.QA_SWITCH ?? '').split(',').filter(Boolean)) {
      await page.evaluate((t) => window.__dz3.gov.setMode(Number(t)), sw);
      await page.waitForTimeout(1500);
      await snap('troca' + sw);
      const st = c.shots[c.shots.length - 1];
      console.log('  troca', sw, JSON.stringify({ tier: st.gfx?.tier, passes: st.gfx?.passes, clouds: st.gfx?.clouds?.mode, tex: st.tex, geo: st.geo, prog: st.prog }));
    }
    c.ms = Date.now() - t0;
    report.cases.push(c);
    console.log(name, 'mapa', found.map, c.shots.map((s) => `${s.tag}: ${s.calls} dc ${s.tris} tri ${s.tex} tex`).join(' | '));
  }
  writeFileSync(join(q.SHOTS, `gfx-disaster-${prefix}-t${tier}.json`), JSON.stringify(report, null, 1));
  console.log('erros:', errs.length, errs.slice(0, 8).join('\n'));
  await ctx.close();
  await q.closeBrowser();
  process.exit(errs.length ? 1 : 0);
})();
