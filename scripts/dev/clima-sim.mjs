// Clima e aquaplanagem sem tela: node scripts/dev/clima-sim.mjs
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const out = join(mkdtempSync(join(tmpdir(), 'clima-')), 'c.mjs');
await build({ stdin: { contents: `export * from './src/games/ouro/aquaplana'; export * from './src/games/ouro/clima'; export { Rig } from './src/3d/vehicle/rig'; export { Driveline } from './src/3d/vehicle/driveline'; export { viagem } from './src/ouro-app/brasil'; export { ANTES, PASSO } from './src/ouro-app/brasil/rota';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', define: { 'import.meta.env.DEV': 'false', 'import.meta.env': '{}' }, loader: { '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl', '.woff2': 'dataurl', '.ogg': 'dataurl', '.mp3': 'dataurl' } });
const mudo = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'measureText' ? () => ({ width: 100 }) : mudo), apply: () => mudo, set: () => true });
globalThis.document ??= { createElement: () => ({ getContext: () => mudo, style: {}, addEventListener() {} }), addEventListener() {}, documentElement: { style: {} } };
const M = await import(out);
let ruim = 0;
const check = (n, v, d = '') => { if (!v) ruim++; console.log(`${v ? 'ok  ' : 'ERRO'} ${n} ${d}`); };
const novo = [100, 100, 100, 100, 100, 100], gasto = [16, 16, 14, 14, 14, 14];
const reta = { half: 5.6, project: (x, z, g, o) => ((o.s = z), (o.lat = x)), sample: (s, o) => ((o[0] = 0), (o[1] = 0), (o[2] = s), (o[3] = 0), (o[4] = 0)), grade: () => 0, ground: () => 0 };
/** solta o conjunto na lâmina por 4 s: devolve a maior dobra (graus) e quanto saiu de lado */
function roda(kmh, carga, pneu, mm, brake, gas = 0) {
  const r = new M.Rig(reta, 1, 9.6); r.free = true; r.coupled = true; r.engine = new M.Driveline(); r.engine.running = true; r.loadT = carga * 25; r.placeAt(1000, -1.9); r.v = kmh / 3.6; r.tr.yaw = 0.02;
  const c = { frente: 0, tracao: 0, carreta: 0, perto: 0 }; let art = 0; const s0 = r.s;
  for (let t = 0; t < 4; t += 1 / 60) { M.conjunto(Math.abs(r.v) * 3.6, carga, true, pneu, mm, c); Object.assign(r.boia, { frente: c.frente, tracao: c.tracao, carreta: c.carreta }); r.engine.patina = c.tracao; r.gripK = 0.72; r.step(1 / 60, { steer: 0, gas, brake, simple: false, cruise: 0, sel: 1 }); art = Math.max(art, Math.abs(Math.atan2(Math.sin(r.tr.yaw - r.tl[0].yaw), Math.cos(r.tr.yaw - r.tl[0].yaw)))); }
  return { art: (art * 180) / Math.PI, v: r.v * 3.6 };
}
const V = [65, 85, 110]; const R = {};
console.log('poça funda (8 mm)        começa a boiar |  carreta solta a 65 / 85 / 110 km/h | dobra freando forte / pé leve a 110');
for (const [nome, carga, pneu] of [['vazio, pneu gasto', 0, gasto], ['vazio, pneu novo', 0, novo], ['carregado, gasto', 1, gasto], ['carregado, novo', 1, novo]]) {
  const l = V.map((v) => ({ ...M.conjunto(v, carga, true, pneu, 8, { frente: 0, tracao: 0, carreta: 0, perto: 0 }) }));
  let ini = 0; for (let v = 40; v < 200 && !ini; v += 0.5) { const q = M.conjunto(v, carga, true, pneu, 8, {}); if (Math.max(q.frente, q.tracao, q.carreta) > 0.02) ini = v; }
  const f = roda(110, carga, pneu, 8, 1), p = roda(110, carga, pneu, 8, 0);
  R[nome] = { l, ini, f, p }; console.log(`${nome.padEnd(24)} ${ini} km/h      | ${l.map((q) => q.carreta.toFixed(2)).join(' / ')}             | ${f.art.toFixed(1)}° / ${p.art.toFixed(1)}°`);
}
const a = R['vazio, pneu gasto'], d = R['carregado, novo'];
check('vazio com pneu ruim começa por volta de 80', a.ini >= 79 && a.ini <= 88, `${a.ini} km/h`);
check('nenhum caso boia a 65 km/h', Object.values(R).every((q) => q.l[0].carreta + q.l[0].frente + q.l[0].tracao === 0));
check('carregado com pneu bom não boia nem a 110', d.l.every((q) => !q.carreta && !q.frente && !q.tracao));
check('dá para sentir antes: o aviso cresce abaixo da velocidade em que solta', M.conjunto(78, 0, true, gasto, 8, {}).perto > 0.3 && M.conjunto(78, 0, true, gasto, 8, {}).carreta === 0);
check('frear forte dobra, tirar o pé segura', a.f.art > 12 && a.p.art < 4, `${a.f.art.toFixed(1)}° contra ${a.p.art.toFixed(1)}°`);
check('chuva comum, fora de poça, não boia', !M.conjunto(110, 0, true, gasto, 1.6, {}).carreta);
// clima nas viagens da Campanha
const VG = M.viagem(['livramento', 'rosario', 'santamaria', 'poa'], 20, 0, 7); const T = VG.rota;
const em = (A) => (q) => A[Math.max(0, Math.min(A.length - 1, Math.round((q + M.ANTES) / M.PASSO)))];
const lugar = { L: T.L, y: em(T.Y), k: em(T.K), rios: T.pontes.map((b) => (b.s0 + b.s1) / 2), regiao: (q) => (T.bio(q) === 'pampa' ? 'campanha' : T.bio(q) === 'araucaria' ? 'serra' : 'outra') };
let mad = 0, dia = 0, manha = 0, salto = 0, pior = 0, temp = 0, chuvas = 0, aviso = 1e9, saltoC = 0, raios = [], maiorAgua = 0;
const N = 400;
for (let seed = 1; seed <= N; seed++) {
  const c = new M.Clima(lugar, seed * 7919, 6, seed % 5 === 0 ? 'rain' : 'clear');
  const m = (h) => { let k = 0; for (let s = 200; s < T.L; s += 200) k = Math.max(k, c.nevoa(s, h)); return k; };
  if (m(4) > 0.3) mad++; if (m(14) > 0.1) dia++; if (m(8.8) > 0.2) manha++;
  for (let s = 200, u = c.nevoa(190, 4); s < T.L; s += 10) { const k = c.nevoa(s, 4); salto = Math.max(salto, Math.abs(k - u)); pior = Math.max(pior, k); u = k; }
  if (seed % 5 === 0) { chuvas++; if (c.tempestade) { temp++; aviso = Math.min(aviso, c.tempestade.a); let u = c.chuva(0, 0), t = 0; for (let s = 0; s < T.L; s += 10, t += 0.5) { const k = c.chuva(s, t); saltoC = Math.max(saltoC, Math.abs(k - u)); u = k; const r = c.raio(s, t - 0.5, t); if (r) raios.push([seed, r.t]); } maiorAgua = Math.max(maiorAgua, ...c.pocas.map((p) => c.agua(p.s, -2.85, 1))); } }
}
check('névoa comum de madrugada na Campanha', mad / N > 0.5 && mad / N < 0.8, `${((100 * mad) / N).toFixed(0)}% das madrugadas; ${((100 * manha) / N).toFixed(0)}% ainda às 8h50; ${((100 * dia) / N).toFixed(0)}% à tarde`);
check('entra e sai em rampa, nunca parede', salto < 0.06, `maior mudança em 10 m: ${(salto * 100).toFixed(1)}% · pior visão ${M.visao(pior).toFixed(0)} m`);
check('tempestade só em parte das viagens com chuva, longe da saída', temp > 0 && temp < chuvas && aviso > 3200, `${temp} de ${chuvas}, a mais cedo em ${aviso.toFixed(0)} m`);
check('chuva muda em rampa', saltoC < 0.03, `${(saltoC * 100).toFixed(1)}% em 10 m`);
const esp = raios.slice(1).map((r, i) => (r[0] === raios[i][0] ? r[1] - raios[i][1] : 99));
check('raio nunca pisca seguido', raios.length > 10 && Math.min(...esp) > 8, `menor intervalo ${Math.min(...esp).toFixed(1)} s`);
const t = new M.Clima(lugar, 5 * 7919, 6, 'rain'); const x = new M.Clima(lugar, 5 * 7919, 6, 'rain');
check('igual para o comboio inteiro', [900, 5000, 9000].every((s) => t.nevoa(s, 4) === x.nevoa(s, 4) && t.chuva(s, 300) === x.chuva(s, 300)));
check('poças em baixada e saída de curva', t.pocas.length > 5 && t.pocas.length < 90, `${t.pocas.length} em ${(T.L / 1000).toFixed(0)} km, até ${maiorAgua.toFixed(1)} mm`);
for (let seed = 1; seed < 400; seed++) { const c = new M.Clima(lugar, seed, 6, 'rain'); if (!c.tempestade) continue; const q = c.tempestade; check('quem espera parado vê a tempestade passar', c.storm(q.a + 900, 10) > 0.9 && c.storm(q.a + 900, q.fim + 95) === 0, `${((q.fim - q.a / 22) / 60).toFixed(1)} min depois de chegar`); break; }
console.log(ruim ? `${ruim} ERRO(S)` : 'tudo certo'); process.exitCode = ruim ? 1 : 0;
