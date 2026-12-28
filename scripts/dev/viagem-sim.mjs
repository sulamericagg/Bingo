// A Grande Viagem sem tela: robôs jogam o trecho inteiro.
//   node scripts/dev/viagem-sim.mjs crianca [v]    só acelera, vira e aperta o ícone grande
//   node scripts/dev/viagem-sim.mjs teimoso [v]    ignora os ícones até atolar
//   node scripts/dev/viagem-sim.mjs saida          tomba/derruba em todo o trecho: sempre há saída
//   node scripts/dev/viagem-sim.mjs comboio [n]    n viagens com o companheiro ligado
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(mkdtempSync(join(tmpdir(), 'viagem-')), 'sim.mjs');
await build({ stdin: { contents: `export * from './src/games/garimpo/viagem/sim'; export * from './src/games/garimpo/viagem/map'; export * as THREE from 'three';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
const { Journey, THREE, upY } = await import(pathToFileURL(out).href);
const MODE = process.argv[2] ?? 'crianca';
const V = process.argv.includes('v');
const DT = 1 / 60;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** joga até o fim: segue a seta com o volante, gás sempre, aperta o ícone principal */
export function play(j, o = {}) {
  const log = {}; const ev = []; let t = 0; let hold = 0; let wig = 0;
  j.onEvent = (e, x, y, z, k) => { log[e] = (log[e] ?? 0) + 1; if (V && e !== 'crack' && e !== 'hit' && e !== 'saw') ev.push(`${t.toFixed(0)}s ${e} s=${j.s.toFixed(0)}`); };
  const max = o.max ?? 1500; let rnd = o.seed ?? 1; const R = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
  let still = 0, lx = 0, lz = 0, worst = 0;
  for (; t < max && !j.done; t += DT) {
    if (((t / DT) | 0) % 6 === 0) {
      const S = j.semi; const g = j.goal; const w = wrap(Math.atan2(g.x - S.pos.x, g.z - S.pos.z) - S.yaw());
      if (R() < 0.05) wig = (R() - 0.5) * (o.wobble ?? 0.35);
      j.ctl.steer = Math.max(-1, Math.min(1, -w * 1.7 + wig)); j.ctl.gas = 1; j.ctl.brake = 0; j.ctl.mx = j.ctl.my = 0;
      const A = j.acts(); const m = A.find((a) => a.main);
      j.hold = null;
      if (m && !(o.stubborn && m.id === 'exc' && !j.stuck && j.loaded)) {
        if (m.hold) { j.hold = m.id; if (m.id !== 'pull') j.ctl.gas = 0; }
        else if (hold <= 0) { if (V) ev.push(`${t.toFixed(0)}s [${m.id}] s=${j.s.toFixed(0)}`); j.tap(m.id); hold = 1; }
      }
      hold -= 0.1;
    }
    o.tick?.(j, t);
    j.step(DT);
    if (Math.hypot(j.semi.pos.x - lx, j.semi.pos.z - lz) > 2) { lx = j.semi.pos.x; lz = j.semi.pos.z; still = 0; } else still += DT;
    worst = Math.max(worst, still);
    if (!Number.isFinite(j.semi.pos.x) || !Number.isFinite(j.exc.pos.x)) { ev.push('NaN em ' + t.toFixed(1)); break; }
  }
  return { ok: j.done, t, log, ev, worst };
}
let bad = 0; const check = (n, c, x = '') => { console.log(`${c ? 'ok  ' : 'ERRO'} ${n} ${x}`); if (!c) bad++; };

if (MODE === 'crianca' || MODE === 'teimoso') {
  const n = +(process.argv.find((a) => /^\d+$/.test(a)) ?? 1);
  for (let k = 0; k < n; k++) {
    const j = new Journey(); const t0 = performance.now(); let jt = 0;
    const r = play(j, { stubborn: MODE === 'teimoso', seed: 11 + k * 977, tick: V ? (q, t) => { if (t - jt > 15) { jt = t; r2(q, t); } } : null });
    function r2(q, t) { console.log(`  t=${t.toFixed(0)} s=${q.s.toFixed(0)} off=${q.off.toFixed(1)} v=${q.semi.speed.toFixed(1)} seat=${q.seat} job=${q.job} mud=${q.mudK.toFixed(2)}${q.mudOk ? '✓' : ''} ph=${q.scoop.phase} vol=${q.dig.vol.toFixed(2)} spot=${q.spot} stuck=${q.stuck} sunk=${q.semi.sunk.toFixed(2)}/${q.low.sunk.toFixed(2)} T=${(q.winch.tension / 1000) | 0}kN acts=${q.acts().map((a) => (a.main ? '*' : '') + a.id)} up=${upY(q.semi).toFixed(2)}/${upY(q.low).toFixed(2)} exc=${q.exc.pos.x.toFixed(1)},${q.exc.pos.z.toFixed(1)} up${upY(q.exc).toFixed(2)}`); }
    if (V) console.log(r.ev.join('\n'));
    check(`${MODE} chega ao fim`, r.ok, `${(r.t / 60).toFixed(1)} min, tio ${j.uncles}×, parado no máx. ${r.worst.toFixed(0)} s, ${JSON.stringify(r.log)}, ${((performance.now() - t0) / (r.t * 60)).toFixed(3)} ms/passo`);
  }
}

/** em cada ponto do trecho: tomba para os dois lados, joga no barranco e na água; a criança só aperta o ícone principal */
if (MODE === 'saida') {
  const step = +(process.argv[3] ?? 60); let n = 0, craned = 0, uncle = 0, worst = 0; const fails = [];
  const base = new Journey(); const map = base.map;
  for (let s = 45; s < base.endS - 20; s += step)
    for (const how of ['esq', 'dir', 'barranco', 'ribanceira', 'guindaste']) {
      const j = new Journey({ map }); j.placeTrain(s); for (let i = 0; i < 30; i++) j.step(DT);
      const side = how === 'dir' || how === 'ribanceira' ? -1 : 1;
      const push = how === 'barranco' ? 9 : how === 'ribanceira' ? -16 : 0;
      if (how === 'guindaste' && s % (step * 2) !== 45 % (step * 2)) continue;
      for (const v of [j.semi, j.low]) {
        const y = v.yaw(); v.pos.x += Math.cos(y) * push; v.pos.z -= Math.sin(y) * push; v.pos.y = j.g.heightAt(v.pos.x, v.pos.z) + 2.4;
        v.q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.sin(y), 0, Math.cos(y)), side * 1.9)); v.wake();
      }
      let t = 0, hold = 0, saved = false, moved = 0, s0 = 0, stall = 0;
      j.onEvent = (e) => { if (e === 'saved') { saved = true; s0 = j.s; } };
      for (; t < 240; t += DT) {
        if (((t / DT) | 0) % 6 === 0) {
          const A = j.acts(); let m = A.find((a) => a.main); if (how !== 'guindaste' && m?.id === 'crane') m = A.find((a) => a.id === 'uncle');
          const S = j.semi, g = j.goal; j.ctl.steer = Math.max(-1, Math.min(1, -wrap(Math.atan2(g.x - S.pos.x, g.z - S.pos.z) - S.yaw()) * 1.7)); j.ctl.gas = 1; j.hold = null;
          if (m) { if (m.hold) { j.hold = m.id; if (m.id !== 'pull') j.ctl.gas = 0; } else if (hold <= 0) { j.tap(m.id); hold = 1; } } hold -= 0.1;
        }
        j.step(DT);
        if (upY(j.semi) > 0.9 && upY(j.low) > 0.9 && !j.down && !j.uncleT && !j.craneOn && Math.abs(j.semi.speed) > 1.5 && j.off < 6) { moved += DT; if (moved > 2.5) break; } else stall += DT;
        if (j.done) { moved = 9; break; }
      }
      n++; worst = Math.max(worst, t); if (how === 'guindaste' && j.lifted) craned++; uncle += j.uncles;
      if (moved <= 2.5) fails.push(`${how} s=${s} (seat ${j.seat}, down ${j.down?.kind}, s ${j.s.toFixed(0)}, off ${j.off.toFixed(1)}, acts ${j.acts().map((a) => a.id)})`);
    }
  for (const f of fails.slice(0, 20)) console.log('   sem saída:', f);
  check('nenhuma queda deixa sem saída', !fails.length, `${n} quedas, ${craned} terminadas pelo guindaste, ${uncle} pelo Tio Guincho, pior caso ${worst.toFixed(0)} s`);
}
if (MODE === 'comboio') {
  const n = +(process.argv[3] ?? 20); let resets = 0, un = 0, ok = 0; const map = new Journey().map; const gone = map.props.map((p) => p.gone);
  for (let k = 0; k < n; k++) {
    map.props.forEach((p, i) => (p.gone = gone[i])); const j = new Journey({ map, buddy: true });
    const r = play(j, { seed: 5 + k * 131, wobble: 0.3 + (k % 5) * 0.12, tick: (q) => { if (k % 2 && q.seat === 'semi' && q.gate && !q.mudOk && q.buddy.order === 'follow' && q.acts().some((a) => a.id === 'exc')) q.order('fix'); } });
    const d = Math.hypot(j.pick.pos.x - j.semi.pos.x, j.pick.pos.z - j.semi.pos.z); const good = r.ok && d < 70; ok += good ? 1 : 0; resets += j.buddy.resets; un += j.buddy.unsticks;
    console.log(`   viagem ${k + 1}: ${good ? 'ok' : 'FALHOU'} ${(r.t / 60).toFixed(1)} min, companheiro a ${d.toFixed(0)} m, saiu de enrosco ${j.buddy.unsticks}×, recolocado ${j.buddy.resets}×${k % 2 ? ', ele consertou' : ''}`);
  }
  check('companheiro não empaca', ok === n && resets === 0, `${ok}/${n}, enroscos ${un}, recolocado ${resets}`);
}
console.log(bad ? `\n${bad} erro(s)` : '\ntudo certo'); process.exit(bad ? 1 : 0);
