/* Teste de VOO LONGO do Pouso Forçado (sem navegador): roda a simulação de verdade por horas de voo.
 *   node src/games/voo/testes/voo-longo.mjs [sementes]
 * Prova que: (1) o avião NUNCA para no ar (deslocamento = velocidade, a cada passo); (2) o voo completo
 * decola, cruza, desce e pousa; (3) quem passa da pista consegue voltar; (4) decolagem/subida/cruzeiro
 * são tranquilos e as emergências respeitam o ritmo da dificuldade; (5) ajudantes sentam, atendem e voltam. */
import { build } from 'esbuild';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(mkdtempSync(join(tmpdir(), 'voo-')), 'sim.mjs');
await build({ entryPoints: [join(here, '../sim.ts')], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error', loader: { '.css': 'empty' } });
const { Sim, PACE, mulberry, RWY_LEN } = await import(pathToFileURL(out).href);

const N = Number(process.argv[2] || 60);
const DT = 1 / 60;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let fails = 0;
const check = (ok, msg) => {
  if (!ok) fails++;
  console.log((ok ? '  ok   ' : '  ERRO ') + msg);
};
const crewOf = (bots) => [0, 1, 2, 3].slice(0, 1 + bots).map((i) => ({ name: 'p' + i, skin: 'bloop', bot: i > 0, local: i === 0 }));

/** vigia o movimento: distância andada no chão em cada passo contra a velocidade */
function watcher(s) {
  const w = { x: s.f.x, z: s.f.z, still: 0, maxStill: 0, km: 0, where: '' };
  w.step = () => {
    const f = s.f;
    const d = Math.hypot(f.x - w.x, f.z - w.z);
    w.x = f.x;
    w.z = f.z;
    w.km += d / 1000;
    const want = f.spd * Math.cos(f.gamma) * DT;
    if (s.flying && f.spd > 30 && d < want * 0.8) {
      if (++w.still > w.maxStill) (w.maxStill = w.still), (w.where = `${s.phase} t=${s.time.toFixed(0)} spd=${f.spd.toFixed(0)}`);
    } else w.still = 0;
    if (!Number.isFinite(f.x + f.z + f.alt + f.pitch + f.roll + f.hdg + f.spd)) throw new Error('NaN no voo');
  };
  return w;
}

/** piloto caprichado: piloto automático até o fim da aproximação e pouso na mão */
function goodPilot(s, st) {
  const f = s.f;
  const me = s.players[0];
  me.seated = true;
  if (s.calm) return;
  if (s.phase === 'final' && st.skip > 0 && f.alt < 420) {
    // de propósito: passa reto por cima da pista, na mão
    if (f.ap) s.setAP(false, '');
    if (f.z < 300) st.passed = true;
    s.ctrl.sx = clamp((clamp(-f.x / 900 - f.hdg, -0.2, 0.2) - f.roll) * 1.6 - f.p * 0.9, -1, 1);
    s.ctrl.sy = -clamp((clamp((330 - f.alt) / 900, -0.05, 0.05) - f.gamma) * 9 - f.q * 1.2, -0.8, 0.8);
    s.ctrl.thr = clamp(0.6 + (110 - f.spd) * 0.05, 0.05, 1);
    return;
  }
  if (s.phase === 'final' && (st.skip ?? 0) <= 0) {
    if (f.z < 12000) f.flaps = 1;
    if (f.z < 9000) f.gear = 1;
    if (f.z < 7000) f.flaps = 2;
    if (f.alt > 320) return void s.setAP(true, '');
    if (f.ap) s.setAP(false, '');
    // rumo: volta para o eixo; rampa: 3 graus; arredondamento suave
    const aim = clamp(-f.x / 900, -0.25, 0.25);
    const roll = clamp((aim - f.hdg) * 1.4, -0.3, 0.3) * (f.alt < 12 ? 0.3 : 1);
    s.ctrl.sx = clamp((roll - f.roll) * 1.6 - f.p * 0.9, -1, 1);
    const slope = clamp((Math.max(0, f.z + 330) * 0.0524 - f.alt) / 260, -0.05, 0.05) - 0.0524;
    const g = f.alt < 14 ? -0.012 - f.alt * 0.0022 : slope;
    s.ctrl.sy = -clamp((g - f.gamma) * 9 - f.q * 1.2, -0.8, 0.8);
    s.ctrl.thr = f.alt < 8 ? 0.1 : clamp(0.42 + (76 - f.spd) * 0.06, 0.05, 1);
    return;
  }
  // desligado do pouso de propósito (para testar a arremetida) ou ainda em rota
  if (st.passed && s.phase === 'descent') (st.skip = 0), (st.passed = false), (st.back = true), (f.flaps = 0), (f.gear = 0);
  s.ctrl.sx = s.ctrl.sy = 0;
  if (!f.ap) s.setAP(true, '');
}
const clearEmers = (s) => {
  for (const e of s.active()) if (e.age > 6) e.done = true;
  for (const q of s.pax) q.panic = Math.min(q.panic, 0.5);
  s.turb = 0;
  s.gearStuck = false;
  s.f.eng[0] = s.f.eng[1] = 1;
  s.hull = Math.max(s.hull, 60);
};

console.log(`\n1) Voo completo com piloto caprichado (${N} sementes)`);
{
  const kinds = {};
  let maxStill = 0;
  let where = '';
  let tMin = 1e9;
  let tMax = 0;
  let bad = [];
  for (let seed = 1; seed <= N; seed++) {
    const s = new Sim({ seed, mode: 'normal', crew: crewOf(0), maxBags: 5 });
    const w = watcher(s);
    const st = {};
    let n = 0;
    for (; n < 60 * 60 * 30 && s.phase !== 'done'; n++) {
      goodPilot(s, st);
      s.step(DT);
      s.ev.length = 0;
      clearEmers(s);
      w.step();
    }
    const k = s.outcome?.kind ?? 'sem pouso';
    kinds[k] = (kinds[k] ?? 0) + 1;
    if (k === 'crash' || k === 'sem pouso') bad.push(`${seed}:${k} ${s.outcome?.reason ?? s.phase} z=${s.f.z.toFixed(0)} x=${s.f.x.toFixed(0)}`);
    if (w.maxStill > maxStill) (maxStill = w.maxStill), (where = w.where);
    tMin = Math.min(tMin, s.time);
    tMax = Math.max(tMax, s.time);
  }
  check(maxStill === 0, `avião nunca para no ar (passos parados: ${maxStill} ${where})`);
  check(!bad.length, `todos os voos chegam e pousam: ${JSON.stringify(kinds)} ${bad.slice(0, 5).join(' | ')}`);
  console.log(`         duração do voo: ${(tMin / 60).toFixed(1)}–${(tMax / 60).toFixed(1)} min`);
}

console.log(`\n2) Entradas malucas, ninguém no manche, ajudante no manche (${N} sementes, até 40 min cada)`);
{
  let maxStill = 0;
  let where = '';
  let km = 0;
  let exc = 0;
  const outs = {};
  for (let seed = 1; seed <= N; seed++) {
    const r = mulberry(seed * 77);
    const s = new Sim({ seed, mode: 'normal', crew: crewOf(seed % 4), maxBags: 8, diff: seed % 3 });
    const me = s.players[0];
    const style = seed % 5;
    if (style < 3) me.seated = true;
    const w = watcher(s);
    try {
      for (let n = 0; n < 60 * 60 * 40 && s.phase !== 'done'; n++) {
        if (style === 0 && n % 60 === 0) s.setAP(true);
        if (style === 1 && n % 40 === 0) (s.ctrl.sx = r() * 2 - 1), (s.ctrl.sy = r() * 1.2 - 0.7), (s.ctrl.thr = r());
        if (style === 2) (s.ctrl.sy = -1), (s.ctrl.thr = 1);
        if (style === 4 && s.players[1] && !s.players[1].cmd && !s.calm) s.command(s.players[1], { kind: 'pilot' });
        if (n % 7 === 0) (s.input.mx = r() * 2 - 1), (s.input.mz = r() * 2 - 1), (s.input.act = r() < 0.6), (s.input.tap = r() < 0.1);
        if (s.prepOpen) s.prepClose(me);
        if (me.busy >= 0) s.miniAdd(me.busy, 0.01, me);
        s.hull = Math.max(s.hull, 15); // sem desmanchar: queremos o voo mais longo possível
        s.step(DT);
        s.ev.length = 0;
        w.step();
      }
    } catch (e) {
      exc++;
      console.log('   semente', seed, e.stack.split('\n').slice(0, 3).join(' | '));
    }
    km += w.km;
    outs[s.outcome?.kind ?? s.phase] = (outs[s.outcome?.kind ?? s.phase] ?? 0) + 1;
    if (w.maxStill > maxStill) (maxStill = w.maxStill), (where = `semente ${seed} ${w.where}`);
  }
  check(exc === 0, 'nenhuma exceção');
  check(maxStill === 0, `avião nunca para no ar em ${km.toFixed(0)} km voados (${maxStill} ${where})`);
  console.log('         fins:', JSON.stringify(outs));
}

console.log('\n3) Passar da pista de propósito: arremetida, volta e pouso');
{
  let okN = 0;
  const info = [];
  for (let seed = 1; seed <= 12; seed++) {
    const s = new Sim({ seed, mode: 'normal', crew: crewOf(0), maxBags: 5, takeoff: false });
    const st = { skip: 1 };
    const w = watcher(s);
    for (let n = 0; n < 60 * 60 * 40 && s.phase !== 'done'; n++) {
      goodPilot(s, st);
      s.step(DT);
      s.ev.length = 0;
      clearEmers(s);
      s.f.fuel = Math.max(s.f.fuel, 20);
      w.step();
    }
    const good = st.back && s.outcome && s.outcome.kind !== 'crash' && w.maxStill === 0;
    if (good) okN++;
    else info.push(`${seed}: volta=${!!st.back} ${s.outcome?.reason ?? s.phase} z=${s.f.z.toFixed(0)} x=${s.f.x.toFixed(0)}`);
  }
  check(okN === 12, `${okN}/12 deram a volta e pousaram ${info.slice(0, 4).join(' | ')}`);
}

console.log('\n3b) Treino de pouso (só a final)');
{
  const kinds = {};
  for (let seed = 1; seed <= 12; seed++) {
    const s = new Sim({ seed, mode: 'training', crew: crewOf(0), maxBags: 3 });
    const w = watcher(s);
    for (let n = 0; n < 60 * 60 * 10 && s.phase !== 'done'; n++) goodPilot(s, {}), s.step(DT), (s.ev.length = 0), w.step();
    const k = w.maxStill ? 'parado' : s.outcome?.kind ?? 'sem pouso';
    kinds[k] = (kinds[k] ?? 0) + 1;
  }
  check(!kinds.crash && !kinds.parado && !kinds['sem pouso'], 'treino pousa: ' + JSON.stringify(kinds));
}

console.log('\n4) Ritmo: calmaria e intervalos por dificuldade');
for (const diff of [0, 1, 2]) {
  let first = 1e9;
  let faint = 1e9;
  let calmBad = 0;
  let minGap = 1e9;
  let total = 0;
  let orders = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const s = new Sim({ seed, mode: 'normal', crew: crewOf(0), maxBags: 5, diff });
    const st = {};
    let last = -1;
    let seen = new Set();
    for (let n = 0; n < 60 * 60 * 20 && s.phase !== 'done'; n++) {
      goodPilot(s, st);
      const was = s.calm;
      s.step(DT);
      if (was && !s.calm) faint = Math.min(faint, s.time);
      if (s.calm) orders = Math.max(orders, s.orders.length);
      for (const e of s.emers) {
        if (seen.has(e.id) || e.kind === 'panic') continue;
        seen.add(e.id);
        if (s.calm) calmBad++;
        first = Math.min(first, s.time);
        total++;
        if (last > 0 && e.kind !== 'gear') minGap = Math.min(minGap, s.time - last);
        last = s.time;
      }
      s.ev.length = 0;
      clearEmers(s);
    }
  }
  check(calmBad === 0, `dificuldade ${diff}: nenhuma emergência com o comandante acordado`);
  check(first - faint > PACE[diff].first * 0.7, `dificuldade ${diff}: comandante desmaia a partir de ${faint.toFixed(0)} s, 1ª emergência em ${first.toFixed(0)} s, ${(total / 20).toFixed(1)} por voo, intervalo mínimo ${minGap.toFixed(1)} s, pedidos na calmaria ${orders}`);
}

console.log('\n5) Ajudantes: sentados quando ociosos, atendem o comando e voltam');
{
  const s = new Sim({ seed: 5, mode: 'normal', crew: crewOf(3), maxBags: 5 });
  const run = (sec) => {
    for (let n = 0; n < sec * 60; n++) {
      s.step(DT);
      s.ev.length = 0;
    }
  };
  run(28);
  check(s.players.filter((p) => p.bot && p.jump).length === 3, 'os 3 sentam para a decolagem');
  while (s.orders.length < 1 && s.time < 400) run(1);
  const b = s.players[1];
  s.command(b, { kind: 'serve' });
  run(4);
  check(!b.jump, 'recebeu ordem: levantou');
  let t = 0;
  while (b.cmd && t++ < 90) run(1);
  const n = b.stats.served ?? 0;
  check(n >= 1, `serviu ${n} lanche(s) em ${t} s`);
  t = 0;
  while (!b.jump && t++ < 40) run(1);
  check(!!b.jump, `voltou para o assento em ${t} s`);
}

console.log('\n6) O avião obedece ao dedo (toque leve, com comandante, piloto automático e na mão)');
{
  // [nome, sx, sy, medida]: arrastar para BAIXO (sy < 0) sobe o nariz
  const dirs = [
    ['direita', 0.25, 0, (a, b) => b.hdg - a.hdg],
    ['esquerda', -0.25, 0, (a, b) => a.hdg - b.hdg],
    ['subir', 0, -0.3, (a, b) => b.vs - a.vs],
    ['descer', 0, 0.3, (a, b) => a.vs - b.vs],
  ];
  for (const modo of ['comandante', 'automatico', 'mao']) {
    const res = [];
    for (const [nome, sx, sy, med] of dirs) {
      const s = new Sim({ seed: 3, mode: 'normal', crew: crewOf(0), maxBags: 5, takeoff: modo === 'comandante' ? undefined : false });
      const me = s.players[s.me];
      if (modo === 'comandante') for (let n = 0; n < 60 * 200 && !(s.phase !== 'takeoff' && s.f.alt > 700); n++) s.step(DT), (s.ev.length = 0);
      me.seated = true;
      s.ctrl.sx = s.ctrl.sy = 0;
      if (modo === 'automatico') s.setAP(true, '');
      for (let n = 0; n < 30; n++) s.step(DT);
      const a = { ...s.f };
      s.ctrl.sx = sx;
      s.ctrl.sy = sy;
      for (let n = 0; n < 60 * 4; n++) s.step(DT);
      const v = med(a, s.f);
      res.push([nome, v, sx ? v > 0.03 : v > 1.5, s.f.ap]);
      if (sx) {
        // soltou: as asas voltam ao nível sozinhas
        s.ctrl.sx = 0;
        for (let n = 0; n < 60 * 6; n++) s.step(DT);
        if (Math.abs(s.f.roll) > 0.12) res.push([nome + ' (solto)', s.f.roll, false, s.f.ap]);
      }
    }
    check(res.every((r) => r[2] && !r[3]), `${modo}: ` + res.map((r) => `${r[0]} ${r[1].toFixed(2)}`).join(', '));
  }
}

console.log(fails ? `\n${fails} falha(s)` : '\nTUDO CERTO');
console.log('pista:', RWY_LEN, 'm');
process.exit(fails ? 1 : 0);
