// Prova da câmera comum (src/3d/orbit) sem tela:  node scripts/dev/camera-prova.mjs [v]
//   gira 360° em volta de cada obstáculo, em 7 alturas e 3 distâncias, a pé e de carreta, e dirige perto de tudo.
//   Conta quadros com a câmera (ou um canto do plano próximo) dentro de algo ou abaixo do chão. Meta: 0.
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const out = join(mkdtempSync(join(tmpdir(), 'cam-')), 'p.mjs');
await build({ stdin: { contents: `export { OrbitCam, blockDist, cachedGround, CamWorld } from './src/3d/orbit'; export * from './scripts/dev/camera-cena'; export * as THREE from 'three';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', plugins: [{ name: 'so-conta', setup(b) { b.onResolve({ filter: /orbit$/ }, () => ({ path: join(process.cwd(), 'src/3d/orbit/core.ts') })); } }] });
const { OrbitCam, blockDist, cachedGround, CamWorld, THREE, world, spots, shapes, Truck, parkedTruck, height, inside } = await import(pathToFileURL(out).href);
const V = process.argv.includes('v');
const newCam = (near) => { const c = new THREE.PerspectiveCamera(58, 844 / 390, near, 500); c.updateProjectionMatrix(); return c; };
const q = new THREE.Vector3();
/** câmera e 4 cantos do plano próximo */
const bad = (c, parts, own) => {
  const k = inside(c.position.x, c.position.y, c.position.z, parts); if (k) return k;
  const h = Math.tan((c.fov * Math.PI) / 360) * c.near, w = h * c.aspect;
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { q.set(a * w, b * h, -c.near).applyMatrix4(c.matrixWorld); const m = own ? own(q) : inside(q.x, q.y, q.z, parts); if (m) return m + ' (canto)'; }
  return '';
};
let err = 0; const total = { q: 0, dentro: 0 };
const stat = () => ({ q: 0, dentro: 0, salto: 0, braco: 0, tranco: 0, menor: 99, porque: {} });
// 'fino' (tronco, poste, copa) pode atravessar: fica pontilhado. salto = quanto a ponta do braço anda num quadro além do giro (comprimento + altura)
const add = (S, c, cam, parts, prev, lim = 0.5) => {
  S.q++; total.q++;
  let m = bad(c, parts); if (m.startsWith('fino')) { S.fino = (S.fino ?? 0) + 1; m = ''; }
  if (m) { S.dentro++; total.dentro++; S.porque[m] = (S.porque[m] ?? 0) + 1; if (V && S.dentro < 4) console.log('   dentro de', m, c.position.toArray().map((v) => +v.toFixed(2)), 'braço', cam.len.toFixed(2), 'altura', cam.pitch.toFixed(2)); }
  if (prev) { const d = Math.hypot(cam.len * Math.cos(cam.pitch) - prev.l * Math.cos(prev.p), cam.len * Math.sin(cam.pitch) - prev.l * Math.sin(prev.p)); if (d > S.salto) { S.salto = d; S.onde = `len ${prev.l.toFixed(2)}→${cam.len.toFixed(2)} alt ${prev.p.toFixed(2)}→${cam.pitch.toFixed(2)} rumo ${cam.yaw.toFixed(2)} ${prev.tag ?? ''}`; } if (d > lim) { S.b1 = (S.b1 ?? 0) + 1; total.b1 = (total.b1 ?? 0) + 1; } total.salto = Math.max(total.salto ?? 0, d); }
  S.lag = Math.max(S.lag ?? 0, Math.abs(cam.lagY)); if (Math.abs(cam.lagY) > 0.02) S.lagN = (S.lagN ?? 0) + 1;
  S.menor = Math.min(S.menor, cam.len);
  return { l: cam.len, p: cam.pitch };
};
const say = (n, S) => console.log(`${S.dentro ? 'ERRO' : 'ok  '} ${n.padEnd(20)} quadros ${String(S.q).padStart(6)}  dentro ${S.dentro}  maior salto ${S.salto.toFixed(2)} m (> 0,5: ${S.b1 ?? 0}×)  giro segurado: até ${((S.lag ?? 0) * 57.3).toFixed(0)}° em ${S.lagN ?? 0} quadros  braço mín. ${S.menor.toFixed(2)}${S.dentro ? ' ' + JSON.stringify(S.porque) : ''}${V ? '  ' + (S.onde ?? '') : ''}`);
const PIT = [-0.5, -0.2, 0.05, 0.3, 0.6, 0.9, 1.2];
const HZ = 60, W = ((2 * Math.PI) / 3) * (+process.env.GIRO || 1); // uma volta em 3 s; o dedo pega velocidade em 0,25 s
const sw = (i, hz = HZ) => -(W / hz) * Math.min(1, i / hz / 0.25);

console.log('— a pé: 360° em 3 s, 7 alturas × 3 distâncias × 5 lugares');
for (const s of spots) {
  const S = stat(); const w = world(); const c = newCam(0.12);
  for (const [ox, oz] of s.perto) for (const p of PIT) for (const z of [0.5, 1, 1.8]) {
    const cam = new OrbitCam('pe', w); const x = s.x + ox, zz = s.z + oz; const sub = { x, y: height(x, zz) + 1.35, z: zz };
    cam.aim(0, p); cam.zoom(z); cam.snap(); let prev = null;
    for (let i = 0; i < 3 * HZ * 1.1; i++) { cam.orbit(sw(i), 0); cam.update(1 / HZ, c, sub); prev = add(S, c, cam, parkedTruck.parts, prev); if (prev) prev.tag = `[${ox},${oz}] p${p} z${z}`; }
  }
  say(s.nome, S); if (S.dentro) err++;
}

console.log('— carreta de 17 m parada junto de cada obstáculo: 360° em 3 s');
const near = [['muro', -30 + Math.cos(0.3) * 0 + Math.sin(0.3) * 2.6, Math.cos(0.3) * 2.6, 0.3 + Math.PI / 2, 0], ['muro dobrada', -30 + 3, 3.6, 0.3 + Math.PI / 2, 0.5], ['árvores', -16.6, -20, 0.1, 0.15], ['poste', -1.9, -26, 0, 0], ['entre postes', 1.6, -26, 0, 0], ['casa', 21.5, -24, 0.5, 0], ['barranco', 57, 4, 0, 0], ['barranco atrás', 54, 0, -Math.PI / 2, 0], ['outro caminhão', -1.8, 68, 1.2, 0.3], ['corredor de trás', 0, 16, Math.PI, 0]];
for (const [n, x, z, yaw, art] of near) {
  const S = stat(); const w = world(); const c = newCam(0.3); const T = new Truck(w); T.pose(x, z, yaw, art);
  for (const p of PIT.slice(1)) for (const zo of [0.6, 1, 1.8]) {
    const cam = new OrbitCam('carreta', w); cam.update(0, c, T.sub); cam.zoom(zo); cam.orbit(0, p - cam.tune.pitch); let prev = null;
    for (let i = 0; i < 90; i++) { cam.touching = true; cam.update(1 / HZ, c, T.sub); }
    for (let i = 0; i < 3 * HZ * 1.1; i++) { cam.orbit(sw(i), 0); cam.update(1 / HZ, c, T.sub); prev = add(S, c, cam, [...parkedTruck.parts, ...T.parts], prev); prev.tag = `p${p} z${zo}`; }
    S.jumps = (S.jumps ?? 0) + cam.jumps;
  }
  say(n, S); if (S.dentro) err++;
}

console.log('— dirigindo, câmera sozinha, rente a tudo (11 m/s, curvas fechadas, parada e ré)');
const PTS = [[-13, 10], [-9, 22], [-9, 44], [2, 52], [13, 40], [14, 20], [26, 13], [42, 18], [51, 6], [52, -14], [42, -40], [24, -42], [14, -30], [8, -22], [-4, -23], [-13, -20], [-12, -10], [-14, 0]];
const ROAD = (() => { // percurso amostrado uma vez a 1/240 s: todo ritmo de quadros vê o mesmo caminhão
  const P = []; const n = PTS.length; for (let i = 0; i < n; i++) { const [a, b, c, d] = [-1, 0, 1, 2].map((k) => PTS[(i + k + n) % n]); for (let j = 0; j < 200; j++) { const t = j / 200; const f = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3); P.push([f(0), f(1)]); } }
  const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const L = S[S.length - 1];
  const at = (s) => { s = ((s % L) + L) % L; let lo = 0, hi = S.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; } const k = (s - S[lo]) / (S[hi] - S[lo] || 1); return [P[lo][0] + (P[hi][0] - P[lo][0]) * k, P[lo][1] + (P[hi][1] - P[lo][1]) * k]; };
  const R = []; let ty = null, v = 0, s = 0; for (let i = 0; i <= 240 * 62; i++) { v = Math.min(11, v + 2.5 / 240); s += v / 240; const [x, z] = at(s), [x1, z1] = at(s + 2), [x0, z0] = at(s - 2); const yaw = Math.atan2(x1 - x0, z1 - z0); ty ??= yaw; ty += (v / 240) * Math.sin(yaw - ty) / 11.4; R.push([x, z, yaw, Math.atan2(Math.sin(ty - yaw), Math.cos(ty - yaw)), v]); } return R; })();
const state = (t) => { const k = t < 30 ? t : t < 35 ? 30 : t < 41 ? 30 - (t - 35) * 0.3 : t < 43 ? 28.2 : t - 14.8; const i = Math.min(ROAD.length - 1, Math.max(0, Math.round(k * 240))); return [ROAD[i], t > 35 && t < 41 ? -0.3 : (t >= 30 && t <= 35) || (t >= 41 && t <= 43) ? 0 : 1]; };
{ let hit = 0; const T = new Truck(null); for (const [x, z, y, a] of ROAD.filter((_, i) => i % 12 === 0)) { T.pose(x, z, y, a); for (const p of T.parts) for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, -1]]) { const X = p.x + Math.cos(p.yaw) * p.hx * i + Math.sin(p.yaw) * p.hz * j, Z = p.z - Math.sin(p.yaw) * p.hx * i + Math.cos(p.yaw) * p.hz * j; if (inside(X, p.y, Z)) { hit++; if (V) console.log('   bate', inside(X, p.y, Z), X.toFixed(1), Z.toFixed(1)); } } } if (hit) { console.log('ERRO o percurso atravessa obstáculo:', hit); err++; } }
const drive = (hz, secs, rec) => {
  const w = world(false); const c = newCam(0.3); const T = new Truck(w); const cam = new OrbitCam('carreta', w); const S = stat(); let prev = null, sAng = null, pv = 0, py = 0;
  for (let i = 0; i <= secs * hz; i++) {
    const t = i / hz; const [[x, z, yaw, art, v0], m] = state(t); const v = v0 * m; const dt = i ? 1 / hz : 0;
    T.pose(x, z, yaw, art, v, dt ? Math.max(-4, Math.min(4, (v - pv) / dt)) : 0, dt ? v * Math.atan2(Math.sin(yaw - py), Math.cos(yaw - py)) / dt : 0); pv = v; py = yaw;
    if (t > 12 && t < 14) { cam.touching = true; cam.orbit(-1.2 / hz, 0.1 / hz); } else cam.touching = false;
    cam.update(dt, c, T.sub);
    // passo do braço no referencial do caminhão (o caminhão anda)
    prev = add(S, c, cam, T.parts, prev, 30 / hz); if (rec && i % (hz / 30) === 0) rec.push([c.position.x, c.position.y, c.position.z, cam.len, cam.yaw, cam.pitch]);
  }
  return S;
};
{ const S = drive(60, 60); say('volta de 60 s', S); if (S.dentro) err++; }

{
  // trânsito cruzando por onde a câmera está, a 20 m/s: carro é 'fino' (não puxa a câmera ao tapar a visão)
  const w = new CamWorld(); w.ground = () => 0; const T = new Truck(w); T.pose(0, 0, 0, 0); let cx = 0; const S = stat(); const c = newCam(0.3); w.fill = (q) => { for (const z of [-20, -16, 9]) q.box(cx, 0.8, z, 2.2, 0.8, 0.95, 0, 0, true); };
  const cam = new OrbitCam('carreta', w); cam.update(0, c, T.sub); cam.orbit(0, -0.4); let prev = null;
  for (let i = 0; i < 60 * 40; i++) { cx = ((i / 60) * 20) % 80 - 40; cam.touching = true; cam.orbit(-0.3 / 60, 0); cam.update(1 / 60, c, T.sub); S.q++; total.q++; const P = c.position; if (P.y < 0.02 || [-20, -16, 9].some((z) => Math.abs(P.x - cx) < 2.2 && P.y < 1.6 && Math.abs(P.z - z) < 0.95)) { S.dentro++; total.dentro++; } if (prev !== null) S.salto = Math.max(S.salto, Math.abs(cam.len - prev)); prev = cam.len; S.menor = Math.min(S.menor, cam.len); }
  say('trânsito cruzando', S); if (S.dentro) err++;
}

{
  // chão guardado em grade: igual ao direto (terreno macio), e quanto erra
  const f = (x, z) => Math.sin(x * 0.11) * 1.4 + Math.cos(z * 0.09) * 1.2; let calls = 0; const g = cachedGround((x, z) => (calls++, f(x, z)), 1); let m = 0;
  for (let i = 0; i < 40000; i++) { const x = (i % 200) * 0.37 - 300, z = Math.floor(i / 200) * 0.41 - 40; m = Math.max(m, Math.abs(g(x, z) - f(x, z))); }
  console.log(`${m < 0.02 ? 'ok  ' : 'ERRO'} chão guardado em grade de 1 m: erra no máximo ${(m * 100).toFixed(1)} cm, ${calls} contas para 40000 perguntas`); if (m >= 0.02) err++;
}

console.log('— 30 × 60 × 120 quadros por segundo: o mesmo percurso');
const cmp = (a, b) => { let m = 0, s = 0, at = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) { const d = Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1], a[i][2] - b[i][2]); s += d; if (d > m) { m = d; at = i / 30; } } return `média ${(s / a.length * 100).toFixed(1)} cm, máx. ${(m * 100).toFixed(0)} cm (t=${at.toFixed(1)} s)`; };
{ const a = [], b = [], d = []; drive(30, 60, a); drive(60, 60, b); drive(120, 60, d); console.log('     dirigindo     30×60:', cmp(a, b), ' 60×120:', cmp(b, d)); }
{
  const run = (hz) => { const R = []; const w = world(); const c = newCam(0.12); const cam = new OrbitCam('pe', w); const x = -30, z = 2.4; const sub = { x, y: height(x, z) + 1.35, z }; cam.aim(0, 0.2); for (let i = 0; i <= 6 * hz; i++) { if (i) cam.orbit(-W / hz, 0); cam.update(i ? 1 / hz : 0, c, sub); if (i % (hz / 30) === 0) R.push([c.position.x, c.position.y, c.position.z]); } return R; };
  console.log('     girando no muro 30×60:', cmp(run(30), run(60)), ' 60×120:', cmp(run(60), run(120)));
}
{
  // volta sozinha: tempo e se passa do ponto
  const w = new CamWorld(); w.ground = () => 0; const c = newCam(0.3); const T = new Truck(w); const cam = new OrbitCam('carreta', w); let x = 0; const ang = []; T.pose(0, 0, 0, 0, 12); cam.update(0, c, T.sub);
  for (let i = 0; i < 60 * 9; i++) { x += 0.2; T.sub.spine.forEach((_, k) => k % 3 === 2 && (T.sub.spine[k] += 0.2)); T.sub.z += 0.2; for (const o of w.own) o.z += 0.2; if (i < 30) { cam.touching = true; cam.orbit(-2.4 / 30, 0); } else cam.touching = false; cam.update(1 / 60, c, T.sub); ang.push(cam.yaw); }
  const t0 = ang.findIndex((a, i) => i > 30 && a < 2.4 * 0.98) / 60 - 0.5, t1 = ang.findIndex((a, i) => i > 30 && a < 0.12) / 60 - 0.5; let mv = 0; for (let i = 32; i < ang.length; i++) mv = Math.max(mv, (ang[i - 1] - ang[i]) * 60);
  console.log(`     volta sozinha: começa ${t0.toFixed(1)} s depois de soltar, chega em ${(t1 - t0).toFixed(1)} s, giro máx. ${(mv * 57.3).toFixed(0)}°/s, passa do ponto ${(Math.min(...ang) * -57.3).toFixed(2)}°`);
}
{
  // blocos: sala fechada com pilares, girando em todo canto
  const solid = (x, y, z) => y < 0 || y > 5 || x < 0 || x > 9 || z < 0 || z > 9 || ((Math.floor(x) + Math.floor(z) * 3) % 7 === 0 && y < 3); const w = new CamWorld(); w.extra = blockDist(solid); const c = newCam(0.1); const S = stat(); const own = (p) => (solid(p.x, p.y, p.z) ? 'bloco' : '');
  for (let x = 1.5; x < 9; x++) for (let z = 1.5; z < 9; z++) { if (solid(x, 1, z)) continue; for (const p of [-0.4, 0.2, 0.8]) { const cam = new OrbitCam('pe', w); cam.aim(0, p); for (let i = 0; i < 180; i++) { cam.orbit(-W / 60, 0); cam.update(1 / 60, c, { x, y: 1.5, z }); S.q++; total.q++; const h = Math.tan((c.fov * Math.PI) / 360) * c.near; let m = own(c.position); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m ||= own(q.set(a * h * c.aspect, b * h, -c.near).applyMatrix4(c.matrixWorld)); if (m) { S.dentro++; total.dentro++; } S.menor = Math.min(S.menor, cam.len); } } }
  console.log(`${S.dentro ? 'ERRO' : 'ok  '} mundo de blocos (sala com pilares): quadros ${S.q}, dentro ${S.dentro}`); if (S.dentro) err++;
}
{
  const w = world(); const c = newCam(0.3); const T = new Truck(w); T.pose(-16.6, -20, 0.1, 0.15); const cam = new OrbitCam('carreta', w); for (let i = 0; i < 3000; i++) { cam.orbit(-0.03, 0); cam.update(1 / 60, c, T.sub); } global.gc?.(); const m0 = process.memoryUsage().heapUsed; const t0 = performance.now(); for (let i = 0; i < 6000; i++) { cam.orbit(-0.03, 0); cam.update(1 / 60, c, T.sub); } const ms = (performance.now() - t0) / 6000;
  console.log(`     custo: ${ms.toFixed(3)} ms por quadro no pior lugar (árvores), memória ${((process.memoryUsage().heapUsed - m0) / 6000).toFixed(0)} bytes por quadro`);
}
console.log(`TOTAL: ${total.q} quadros, ${total.dentro} dentro de algo ou abaixo do chão, ${total.b1 ?? 0} saltos acima de 0,5 m (maior ${total.salto.toFixed(2)} m)`);
process.exit(err || total.b1 ? 1 : 0);
