// Vôlei Bloop: partidas robô × robô sem tela (mesma simulação do jogo). Mede ralis, saques válidos, NaN e bola presa.
//   node scripts/dev/volei-sim.mjs [partidas por caso]
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(mkdtempSync(join(tmpdir(), 'volei-')), 'sim.mjs');
await build({ stdin: { contents: `export * from './src/games/volei/sim/match'; export * from './src/games/volei/sim/ball'; export { botThink } from './src/games/volei/sim/bot'; export { Lockstep } from './src/games/volei/lockstep';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
const S = await import(pathToFileURL(out).href);
const N = Number(process.argv[2] ?? 6);

function play(size, la, lb, diff, seed) {
  const players = [];
  for (let t = 0; t < 2; t++) for (let i = 0; i < size; i++) players.push({ id: `${t}-${i}`, team: t, name: 'x', num: i + 1, ctl: 'bot', lvl: t ? lb : la });
  const m = new S.Match({ players, to: 15, sets: 1, diff, seed });
  m.botThink = S.botThink;
  const why = {};
  const kinds = {};
  let rallyT = 0;
  const lens = [];
  const touches = [];
  let stuck = 0;
  let maxPt = 0;
  while (m.phase !== 'end' && m.time < 3600) {
    m.tick();
    if (m.phase === 'rally') {
      rallyT += S.DT;
      maxPt = Math.max(maxPt, m.pt);
      if (m.pt > 60) { stuck++; m.givePoint(0, 'miss'); }
    }
    for (const e of m.drain()) {
      if (e.k === 'point') { why[e.why] = (why[e.why] ?? 0) + 1; lens.push(rallyT); touches.push(m.rally); rallyT = 0; }
      if (e.k === 'touch') kinds[e.kind] = (kinds[e.kind] ?? 0) + 1;
    }
    for (const p of m.pl) if (!(p.x === p.x && p.z === p.z && p.y === p.y)) m.stat.nan++;
  }
  return { m, why, kinds, lens, touches, stuck, maxPt };
}
const avg = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
let bad = 0;
for (const size of process.argv[3] === 'c' ? [] : [1, 2, 3, 6])
  for (const [la, lb] of [[0.15, 0.15], [0.5, 0.5], [0.9, 0.9], [0.8, 0.3]])
    for (const diff of size === 2 ? [0, 1, 2] : [1]) {
      const L = [], T = [], why = {}, kinds = {};
      let sv = 0, si = 0, nan = 0, stuck = 0, w0 = 0, time = 0, mx = 0;
      for (let i = 0; i < N; i++) {
        const r = play(size, la, lb, diff, 1000 + i * 77 + size);
        L.push(...r.lens); T.push(...r.touches);
        for (const k in r.why) why[k] = (why[k] ?? 0) + r.why[k];
        for (const k in r.kinds) kinds[k] = (kinds[k] ?? 0) + r.kinds[k];
        sv += r.m.stat.serves; si += r.kinds.serve - (r.m.stat.serves - r.m.stat.serves); nan += r.m.stat.nan; stuck += r.stuck; time += r.m.time; mx = Math.max(mx, r.maxPt);
        if (r.m.winner === 0) w0++;
        // saque válido = o rali teve 2+ toques ou foi ace
      }
      const valid = T.filter((x) => x > 1).length + (why.ace ?? 0);
      nan && bad++; stuck && bad++;
      console.log(`${size}x${size} n=${la}/${lb} dif=${diff} | ralis ${L.length} dur ${avg(L).toFixed(1)}s (máx ${mx.toFixed(0)}s) toques ${avg(T).toFixed(1)} | saque válido ${((valid / sv) * 100).toFixed(0)}% | vence A ${w0}/${N} | jogo ${(time / N / 60).toFixed(1)}min | NaN ${nan} presa ${stuck}\n     pontos ${JSON.stringify(why)} toques ${JSON.stringify(kinds)}`);
    }

// "criança": reage tarde, anda até o marcador e aperta quando a bola está perto (ou nem aperta, no fácil)
for (const [diff, delay, press, oppL] of [[0, 0.7, 0, 0.1], [0, 0.45, 0.7, 0.5], [1, 0.35, 0.8, 0.02], [1, 0.3, 0.92, 0.3], [1, 0.25, 0.95, 0.5], [2, 0.18, 1, 0.12]])
  for (const size of [1, 2]) {
    let w = 0, my = 0, their = 0, tch = 0, atk = 0, perf = 0, ral = 0, tm = 0; const pw = {};
    for (let g = 0; g < N; g++) {
      const players = [];
      for (let t = 0; t < 2; t++) for (let i = 0; i < size; i++) players.push({ id: `${t}-${i}`, team: t, name: 'x', num: i + 1, ctl: t === 0 && i === 0 ? 'human' : 'bot', lvl: oppL });
      const m = new S.Match({ players, to: 11, sets: 1, diff, seed: 31 + g * 13 });
      m.botThink = S.botThink;
      const me = m.pl[0], inp = m.ins[0];
      let seen = 0, last = -1, will = true;
      while (m.phase !== 'end' && m.time < 2400) {
        inp.mx = inp.mz = 0; inp.jump = inp.act = inp.set = inp.block = inp.dive = false;
        if (m.phase === 'serve' && m.held === 0) { inp.hold = m.srv.stage === 'aim' && m.pt > 0.6 && !(m.srv.hold && m.srv.pow > 0.55 + m.rnd() * 0.2); if (m.srv.stage !== 'aim') inp.hold = false; }
        else inp.hold = false;
        if (m.phase === 'rally') {
          if (m.seq !== last) { last = m.seq; seen = 0; will = m.rnd() < press; }
          seen += S.DT;
          const F = m.flight;
          if (seen > delay && F.lz > 0 && m.canTouch(me)) {
            const dx = F.lx - me.x, dz = F.lz - me.z, d = Math.hypot(dx, dz);
            if (d > 0.3) { inp.mx = dx / d; inp.mz = dz / d; }
            const i = m.iBump >= 0 ? m.iBump : F.n - 1;
            const spot = m.lastTeam === 0 && m.touches === 2 ? m.attackSpot(me) : null;
            if (will && spot && me.arm === 'none' && spot.t < 0.9) { inp.act = true; inp.ax = m.rnd() * 2 - 1; }
            else if (will && m.eta(i) < 0.25 && me.arm === 'none') inp.act = true;
          }
        }
        m.tick(); for (const e of m.drain()) if (e.k === 'point') { const k = (e.team ? '-' : '+') + e.why + '/' + (m.lastTeam === 0 ? 'eu' : 'ele') + ':' + m.lastKind; pw[k] = (pw[k] ?? 0) + 1; }
        if (me.x !== me.x) bad++;
      }
      if (m.winner === 0) w++;
      my += m.score[0]; their += m.score[1]; tch += me.stats.tch; atk += me.stats.atk; perf += me.stats.perf; ral += m.stat.rallies; tm += m.time;
    }
    console.log(`criança dif=${diff} ${size}x${size} aperta ${press} reage ${delay}s vs n=${oppL}: vence ${w}/${N}, pontos ${(my / N).toFixed(1)}×${(their / N).toFixed(1)}, toques/rali ${(tch / ral).toFixed(1)}, cortadas ${atk}, perfeitos ${perf}, ${(tm / N / 60).toFixed(1)}min\n     ${JSON.stringify(pw)}`);
  }
process.exitCode = bad ? 1 : 0;

/* ---------- determinismo e ligação do online (lockstep) ---------- */
{
  const L = S;
  const mk = (seed) => {
    const players = [];
    for (let t = 0; t < 2; t++) for (let i = 0; i < 2; i++) players.push({ id: `${t}-${i}`, team: t, name: 'x', num: i + 1, ctl: i === 0 ? 'human' : 'bot', lvl: 0.5 });
    const m = new L.Match({ players, to: 7, sets: 1, diff: 1, seed });
    m.botThink = L.botThink;
    return m;
  };
  // dois aparelhos com atraso variável; no meio, um deles é adulterado e precisa se corrigir
  const q = [];
  let now = 0;
  let bytes = 0;
  let maxMsg = 0;
  const A = mk(5), B = mk(5);
  let r = 7;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  const last = [0, 0];
  const send = (to) => (m) => { const s = JSON.stringify(m); bytes += s.length; maxMsg = Math.max(maxMsg, s.length); const at = Math.max(last[to], now + 0.04 + rnd() * 0.06); last[to] = at; q.push({ at, to, m: JSON.parse(s) }); };
  const la = new L.Lockstep({ match: A, me: 0, host: true, send: send(1) });
  const lb = new L.Lockstep({ match: B, me: 2, host: false, send: send(0) });
  const kid = (m, p) => { const i = L.newIn(); const me = m.pl[p]; const F = m.flight; if (m.phase === 'serve' && m.held === p) i.hold = m.srv.stage === 'aim' && !(m.srv.hold && m.srv.pow > 0.6); if (m.phase === 'rally' && F.n) { i.mx = Math.max(-1, Math.min(1, F.lx - me.x)); i.mz = F.lz * me.side > 0 ? Math.max(-1, Math.min(1, F.lz - me.z)) : 0; i.act = rnd() < 0.05; } return i; };
  const hs = [new Map(), new Map()];
  let cheat = false, stall = 0, steps = 0;
  while (now < 240 && A.phase !== 'end') {
    now += 1 / 60; steps++;
    for (let i = q.length - 1; i >= 0; i--) if (q[i].at <= now) { /* em ordem */ }
    q.sort((a, b) => a.at - b.at);
    while (q.length && q[0].at <= now) { const x = q.shift(); (x.to ? lb : la).receive(x.m); }
    const na = la.advance(1 / 60, kid(A, 0)), nb = lb.advance(1 / 60, kid(B, 2));
    if (!na || !nb) stall++;
    A.drain(); B.drain();
    hs[0].set(A.frame, A.hash()); hs[1].set(B.frame, B.hash());
    if (!cheat && now > 40) { cheat = true; B.ball.x += 0.5; B.pl[2].b.x += 0.3; }
  }
  let eq = 0, ne = 0;
  for (const [f, h] of hs[0]) if (hs[1].has(f)) hs[1].get(f) === h ? eq++ : ne++;
  console.log(`online simulado: ${now.toFixed(0)}s, passos iguais ${eq}, diferentes ${ne} (adulterado de propósito 1×), correções ${lb.repairs}, quadros parados ${((stall / steps) * 100).toFixed(1)}%, ${(bytes / now / 1024).toFixed(1)} KB/s, maior msg ${maxMsg} B, atraso ${la.delay}/${lb.delay} passos, placar ${A.score} × ${B.score}`);
  if (lb.repairs !== 1 || ne > 200 || eq < 1000) process.exitCode = 1;
  // foto no meio do jogo continua igual; saída de jogador vira Ajudante
  const C = mk(9), D = mk(9);
  for (let i = 0; i < 3000; i++) { for (const p of [0, 2]) Object.assign(C.ins[p], kid(C, p)); C.tick(); }
  D.restore(JSON.parse(JSON.stringify(C.snapshot())));
  D.ins.forEach((x, i) => Object.assign(x, C.ins[i]));
  let same = 0;
  for (let i = 0; i < 1200; i++) { C.ins[0].act = D.ins[0].act = i % 40 === 0; C.tick(); D.tick(); if (C.hash() === D.hash()) same++; }
  console.log(`foto do estado: ${same}/1200 passos iguais depois de restaurar`);
  if (same !== 1200) process.exitCode = 1;
}
