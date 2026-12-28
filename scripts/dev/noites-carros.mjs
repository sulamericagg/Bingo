// Noites, sem tela: na partida de verdade (Sim), monta os 8 projetos pela garagem, dirige 2 min cada pelo bosque
// e confere: não trava, não atravessa o chão, não voa, não fica capotado. Também projeto antigo, salvar/abrir, serra, guincho, garra.
//   node scripts/dev/noites-carros.mjs [id] [v]
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
globalThis.location ??= { search: '' };
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const out = join(mkdtempSync(join(tmpdir(), 'noites-')), 'sim.mjs');
await build({ stdin: { contents: `export { Sim } from './src/games/noites/sim'; export * as V from './src/games/noites/vehicles'; export * as N from './src/games/noites/net'; export * from './src/3d/builder/index';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', loader: { '.css': 'empty' } });
const { Sim, V, N, READY, ready, toWire, pack } = await import(pathToFileURL(out).href);
const only = process.argv.slice(2).find((a) => a !== 'v');
const VV = process.argv.includes('v');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('  FALHOU', m); } else if (VV) console.log('  ok', m); };
const rich = () => Object.fromEntries(['wood', 'scrap', 'stone', 'fiber', 'spark', 'sap', 'fuel', 'coal', 'battery'].map((k) => [k, 900]));
const camp = (seed = 7) => {
  const s = new Sim(seed);
  s.diff = 0;
  s.addPlayer('a', 'A', 'bloop', 'none');
  s.stash = rich();
  s.bench = 4;
  s.structs.push({ id: s.nextId++, k: 'garage', x: 7, z: -7, r: 0, hp: 9, burn: 0, a: 0, b: 0, t: 0 });
  const me = s.player('a');
  me.x = 5; me.z = -5;
  return { s, me };
};
/* ---------- projeto antigo ---------- */
for (const [id, o] of Object.entries({
  kart: { ch: 0, wh: 0, en: 'pedal', cargo: 0, trailer: 0, col: '#ff4f6a' }, pickup: { ch: 1, wh: 1, en: 'gas', cargo: 1, trailer: 0, col: '#3a8aff' },
  tractor: { ch: 1, wh: 1, en: 'coal', cargo: 0, trailer: 1, col: '#3ec05a' }, hauler: { ch: 2, wh: 2, en: 'gas', cargo: 2, trailer: 0, col: '#ffb02e' },
  buggy: { ch: 0, wh: 2, en: 'elec', cargo: 0, trailer: 0, col: '#8a5cff' }, c4k2: { ch: 1, wh: 2, en: 'coal', cargo: 2, trailer: 0, col: '#3ec05a' } })) {
  const d = V.validDesign({ v: 1, id, name: 'Meu', tier: 1, seats: 1, lights: 1, winch: 0, ...o });
  const w = d && V.info(d).spec.warn.filter((q) => ['seat', 'engine', 'wheels'].includes(q));
  ok(d && !w.length, 'carro antigo ' + id + ' vira peças e anda');
  ok(!!d && !!V.validDesign(toWire(d)), 'ida e volta de ' + id);
}
ok(V.validDesign({ v: 2, p: '###' }) === null && V.validDesign(null) === null && V.validDesign({ v: 2, p: 'A'.repeat(9000) }) === null, 'lixo da rede é recusado');

/* ---------- 8 máquinas, 2 minutos ---------- */
for (const R of READY) {
  if (only ? only !== R.id : process.env.SO) continue;
  const { s, me } = camp();
  s.act('a', { a: 'vbuild', d: toWire(ready(R.id)) });
  const v = s.veh?.list[0];
  ok(!!v, R.id + ' montado na garagem');
  if (!v) continue;
  const before = s.stash.wood;
  me.x = v.x + 2; me.z = v.z;
  s.act('a', { a: 'venter', v: v.id });
  ok(me.seat === v.id, R.id + ': entrou');
  let dist = 0, top = 0, low = 99, chas = 99, air = 0, flips = 0, stuck = 0, maxStuck = 0, ms = 0, n = 0, back = 0, side = 1, px = v.x, pz = v.z, evs = 0, ring = 0, dbg = 0, hist = [], seen = 0, seen2 = 0;
  let sx = v.x, sz = v.z, st = 0;
  // roteiro: voltas largas pelo bosque, de clareira em clareira
  const pts = Array.from({ length: 24 }, (_, i) => { const a = i * 0.7 + 0.5; const r = 30 + ((i * 37) % 60); return [Math.cos(a) * r, Math.sin(a) * r]; });
  let k = 0;
  for (let t = 0; t < 120; t += 1 / 60) {
    const y = v.m.main.yaw();
    let [tx, tz] = pts[k % pts.length];
    if (Math.hypot(tx - v.x, tz - v.z) < 7) k++;
    let want = Math.atan2(tx - v.x, tz - v.z);
    // desvia: a direção livre mais perto do alvo
    let best = 1e9, bw = want;
    for (let q = -9; q <= 9; q++) {
      const a = y + q * 0.13;
      let free = 13;
      s.w.around(v.x + Math.sin(a) * 6, v.z + Math.cos(a) * 6, 8, (i) => {
        let o; let rr;
        if (i >= 0) { if (s.treeT[i]) return; o = s.w.trees[i]; rr = 0.6; } else if (i > -100000) { o = s.w.nodes[-1 - i]; rr = 1; } else { o = s.w.chests[-100000 - i]; rr = 0.7; }
        const dx = o.x - v.x, dz = o.z - v.z;
        const f = dx * Math.sin(a) + dz * Math.cos(a); const l = Math.abs(dx * Math.cos(a) - dz * Math.sin(a));
        if (f > 0 && l < v.I.half + rr + 0.25) free = Math.min(free, f - v.I.z1);
      });
      const fd = Math.hypot(v.x, v.z); if (fd < 20 && Math.sin(a) * -v.x + Math.cos(a) * -v.z > 0) free = Math.min(free, fd - 4);
      const c = Math.abs(Math.atan2(Math.sin(want - a), Math.cos(want - a))) + Math.max(0, 9 - free) * 0.6 + Math.abs(q) * 0.02;
      if (c < best) { best = c; bw = a; ring = free; }
    }
    let steer = Math.max(-1, Math.min(1, -Math.atan2(Math.sin(bw - y), Math.cos(bw - y)) * 2.2));
    let thr = v.speed > 6 && ring < 7 ? -0.3 : 0.85;
    if ((st += 1 / 60) > 1.6) { if (Math.hypot(v.x - sx, v.z - sz) < 1.3 && back <= 0) { back = 1.5; side = -side; } sx = v.x; sz = v.z; st = 0; }
    if (back > 0) { back -= 1 / 60; thr = -0.9; steer = side; }
    s.drive('a', thr, steer);
    v.fuel = Math.max(v.fuel, 5); me.hunger = 80; me.warmth = 80; s.clock = 20; s.phase = 'day';
    const t0 = performance.now(); s.step(1 / 60); ms += performance.now() - t0; n++;
    evs = Math.max(evs, s.vehView[0].b.length);
    const h = s.w.height(v.x, v.z); const lowest = Math.min(...v.m.bodies.map((b) => b.v.pos.y - s.w.height(b.v.pos.x, b.v.pos.z)));
    low = Math.min(low, lowest); chas = Math.min(chas, v.y - h);
    if (VV) { const M = v.m.main; hist.push([t.toFixed(2), 'y', (v.y - h).toFixed(2), 'v', M.vel.toArray().map((q) => q.toFixed(1)).join(), 'w', M.ang.toArray().map((q) => q.toFixed(1)).join(), 'hit', v.m.hit.toFixed(1), v.m.hitId, 'susp', M.susp.map((q) => q.toFixed(2)).join(), 'thr', thr].join(' ')); if (hist.length > 14) hist.shift(); if (M.vel.y > 4 && !seen) { seen = 1; console.log(hist.join('\n')); } }
    if (VV && (v.y - h > 3.2 || lowest < 0) && !(dbg-- > 0)) { dbg = 40; const M = v.m.main; console.log(R.id, t.toFixed(2), 'y', (v.y - h).toFixed(2), 'v', M.vel.toArray().map((q) => q.toFixed(1)).join(), 'w', M.ang.toArray().map((q) => q.toFixed(1)).join(), 'hit', v.m.hit.toFixed(1), v.m.hitId, 'up', v.m.flipped(), 'corpos', v.m.bodies.map((b) => (b.v.pos.y - h).toFixed(1)).join()); }
    if (v.y - h > 3.2) air += 1 / 60;
    if (v.m.flipped()) flips += 1 / 60;
    const d = Math.hypot(v.x - px, v.z - pz); dist += Math.min(d, 1); px = v.x; pz = v.z;
    if (Math.abs(v.speed) < 0.25) { stuck += 1 / 60; if (VV && stuck > 6 && !seen2) { seen2 = 1; const near = []; s.veh.cur = v; s.veh.near(v.x, v.z, 5, (x, z, r, top, id) => near.push([id, (Math.hypot(x - v.x, z - v.z)).toFixed(1), r.toFixed(1), (top - h).toFixed(1)].join(':'))); console.log('PRESO', R.id, t.toFixed(0), 'pos', v.x.toFixed(1), v.z.toFixed(1), 'yaw', y.toFixed(2), 'thr', thr, 'steer', steer.toFixed(1), 'gear', v.m.main.gear, 'up', v.m.main.contact.join(), 'dorme', v.m.asleep, near.join(' ')); } maxStuck = Math.max(maxStuck, stuck); } else stuck = 0;
    top = Math.max(top, Math.abs(v.speed));
    if (!Number.isFinite(v.x)) { ok(false, R.id + ' número estranho'); break; }
  }
  ok(low > -0.15 && chas > 0.1, `${R.id}: chassi acima do chão (${chas.toFixed(2)} m), braço no máximo raspa (${low.toFixed(2)} m)`);
  ok(air < 0.6, `${R.id}: no ar ${air.toFixed(1)} s`);
  ok(flips < 3, `${R.id}: capotado ${flips.toFixed(1)} s`);
  ok(maxStuck < 4.5, `${R.id}: parado no máximo ${maxStuck.toFixed(1)} s`);
  ok(dist > 220, `${R.id}: andou ${dist.toFixed(0)} m`);
  s.act('a', { a: 'vexit' });
  ok(me.seat < 0 && s.vehGap(v.id, me) > 0.2, R.id + ': desceu do lado de fora');
  // rede: o convidado recebe a mesma máquina
  const g = new Sim(s.seed); const snap = JSON.parse(JSON.stringify(N.encode(s, N.newSnapState(), true)));
  N.apply(g, snap, 'b');
  ok(g.vehView.length === 1 && pack(g.designs.get(g.vehView[0].dk)) === pack(v.d), R.id + ' chega inteiro no convidado');
  // salvar e abrir
  const g2 = new Sim(s.seed); g2.addPlayer('a', 'A', 'bloop', 'none'); g2.loadSave(JSON.parse(JSON.stringify(s.toSave('a'))), 'a');
  ok(g2.vehView.length === 1 && Math.hypot(g2.vehView[0].x - v.x, g2.vehView[0].z - v.z) < 1, R.id + ' volta no save');
  console.log(R.id.padEnd(11), `${v.d.parts.length} peças`, `${dist.toFixed(0)} m`, `topo ${(top * 3.6).toFixed(0)} km/h`, `parado máx ${maxStuck.toFixed(1)} s`, `no ar ${air.toFixed(1)}`, `capotado ${flips.toFixed(1)}`, `${(ms / n).toFixed(2)} ms/passo (partida toda)`, `rede ${JSON.stringify(snap.vh).length + JSON.stringify(snap.vd).length} letras`, before < 900 ? '' : 'sem custo?');
}
/* ---------- serra, guincho, garra, editar ---------- */
if (!only) {
  const { s, me } = camp(11);
  s.act('a', { a: 'vbuild', d: toWire(ready('lenhador')) });
  const v = s.veh.list[0];
  const ti = s.w.trees.findIndex((t) => Math.hypot(t.x, t.z) > 40 && Math.hypot(t.x, t.z) < 70);
  const T = s.w.trees[ti];
  const run = (sec, f) => { for (let t = 0; t < sec; t += 1 / 60) { f?.(); s.clock = 20; s.phase = 'day'; me.hunger = me.warmth = 80; s.step(1 / 60); } };
  for (let i = 0; i < s.treeT.length; i++) if (i !== ti && Math.hypot(s.w.trees[i].x - T.x, s.w.trees[i].z - T.z) < 14) s.treeT[i] = 99;
  v.m.place(T.x - 7, T.z, Math.PI / 2, s.veh.T); run(0.5);
  me.x = v.x; me.z = v.z + 1.5; s.act('a', { a: 'venter', v: v.id });
  const A = v.I.spec.actions;
  for (const a of A) if (a.parts.some((i) => ['serra'].includes(['x'][0]) || v.d.parts[i])) void 0;
  const saw = A.find((a) => a.fn === 'saw'); ok(!!saw, 'lenhador tem comando de serra');
  s.act('a', { a: 'vact', id: saw.id, on: true });
  run(12, () => s.drive('a', 0.5, 0));
  ok(!!s.treeT[ti], 'a serra derruba a árvore em que encosta');
  s.act('a', { a: 'vexit' });
  // guincho
  const c2 = camp(11); const s2 = c2.s;
  const wd = READY.map((r) => ready(r.id)).find((d) => V.info(d).spec.actions.some((a) => a.fn === 'winch'));
  ok(!!wd, 'um projeto pronto tem guincho');
  if (wd) {
    s2.act('a', { a: 'vbuild', d: toWire(wd) });
    const w = s2.veh.list[0];
    for (let i = 0; i < s2.treeT.length; i++) if (i !== ti && Math.hypot(s2.w.trees[i].x - T.x, s2.w.trees[i].z - T.z) < 26) s2.treeT[i] = 99;
    s2.w.nodes.forEach((n, i) => { if (Math.hypot(n.x - T.x, n.z - T.z) < 26) s2.nodeT[i] = 99; });
    w.m.place(T.x - 12, T.z, Math.PI / 2, s2.veh.T);
    c2.me.x = w.x; c2.me.z = w.z + 2; s2.veh.mirrorVeh?.(); s2.step(1 / 60); c2.me.x = w.x; c2.me.z = w.z + 2;
    s2.act('a', { a: 'venter', v: w.id });
    if (VV) console.log('T', T.x, T.z, 'w', w.x, w.z, w.y, w.m.main.pos.toArray(), 'R', s2.w.R);
    const x0 = w.x; const a = w.I.spec.actions.find((q) => q.fn === 'winch');
    s2.act('a', { a: 'vact', id: a.id, on: true });
    if (VV) console.log('banco', c2.me.seat, 'corda', w.rope, 'árvore', Math.hypot(T.x - w.x, T.z - w.z), a, s2.events.slice(-3));
    ok(!!w.rope, 'guincho prende na árvore');
    for (let t = 0; t < 8; t += 1 / 60) { s2.clock = 20; s2.step(1 / 60); if (VV && Math.round(t * 60) % 60 === 0) console.log("puxa", t.toFixed(0), w.x.toFixed(2), w.speed.toFixed(2), w.m.hit.toFixed(2), w.m.hitId, !!w.rope, w.m.main.gear, w.m.main.brake); }
    ok(w.x - x0 > 4, `guincho puxa a máquina (${(w.x - x0).toFixed(1)} m)`);
  }
  // editar devolve a diferença
  const c3 = camp(5); const s3 = c3.s;
  s3.act('a', { a: 'vbuild', d: toWire(ready('picape')) });
  const w0 = { ...s3.stash }; const pv = s3.veh.list[0];
  s3.act('a', { a: 'vbuild', d: toWire(ready('kart')), v: pv.id });
  ok(s3.veh.list.length === 1 && s3.stash.scrap >= w0.scrap, 'mexer na máquina troca o projeto e devolve o que sobrou');
}
console.log(bad ? bad + ' falhas' : 'tudo certo');
process.exit(bad ? 1 : 0);
