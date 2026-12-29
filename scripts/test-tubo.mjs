// QUEDA GIRATÓRIA — prova da malha (sem fresta, sem costura) e das regras (sempre dá para passar).
//   node scripts/test-tubo.mjs
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(mkdtempSync(join(tmpdir(), 'tubo-')), 'm.mjs');
await build({
  stdin: { contents: `export * from './src/games/tubo/regras'; export * from './src/games/tubo/caminho'; export * from './src/games/tubo/malha'; export { Color } from 'three'; export { ZONES, ordemDosBiomas } from './src/games/tubo/zones';`, resolveDir: raiz, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error',
});
const M = await import(out);
let ruins = 0;
const ok = (nome, c, extra = '') => { if (!c) ruins++; console.log(`${c ? '✓' : '✗'} ${nome}${extra ? ' — ' + extra : ''}`); };

/* ---------- malha: em cada nível, em vários pontos da descida (inclusive dando a volta na fila) ---------- */
for (const nc of [36, 48, 72, 96]) {
  const NR = 129;
  const e = new M.Esteira(new M.Caminho(), nc, NR, (s, a, b) => { a.setRGB(1, 0, 0); b.setRGB(0, 1, 0); });
  let fresta = 0, costura = 0, abertas = 0, angulo = 0, degenerado = 0, pulo = 0, novasMax = 0, erroRaio = 0, avesso = 0;
  let antes = null;
  for (let s = 24; s < 3200; s += 0.23) {
    const n0 = e.escritas;
    e.leva(s - 9);
    if (s > 24.1) novasMax = Math.max(novasMax, e.escritas - n0);
    if (Math.floor(s / 41) === Math.floor((s - 0.23) / 41) && s > 24.1) continue;
    const g = e.geo, P = g.getAttribute('position').array, N = g.getAttribute('normal').array, S = g.getAttribute('aS').array;
    const idx = g.getIndex().array, { start, count } = g.drawRange;
    const w = nc + 1;
    const d = (i, j) => Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2]);
    const graus = (i, j) => (Math.acos(Math.min(1, N[i * 3] * N[j * 3] + N[i * 3 + 1] * N[j * 3 + 1] + N[i * 3 + 2] * N[j * 3 + 2])) * 180) / Math.PI;
    // 1) fecho em volta do tubo: 1ª e última coluna no mesmo ponto, com a mesma normal
    for (let r = 0; r < NR; r++) { fresta = Math.max(fresta, d(r * w, r * w + nc)); for (let k = 0; k < 3; k++) costura = Math.max(costura, Math.abs(N[(r * w) * 3 + k] - N[(r * w + nc) * 3 + k])); }
    // 2) faixas vizinhas: cada aresta de dentro pertence a 2 triângulos (mesmos vértices = distância zero)
    const solda = (i) => (i % w === nc ? i - nc : i);
    const ar = new Map();
    for (let k = start; k < start + count; k += 3) {
      const t = [idx[k], idx[k + 1], idx[k + 2]];
      const [a, b, c] = t.map((i) => i * 3);
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (Math.hypot(nx, ny, nz) < 1e-6) degenerado++;
      if (nx * N[a] + ny * N[a + 1] + nz * N[a + 2] <= 0) avesso++;
      for (let q = 0; q < 3; q++) {
        const i = solda(t[q]), j = solda(t[(q + 1) % 3]);
        const kk = i < j ? i * 1e6 + j : j * 1e6 + i;
        ar.set(kk, (ar.get(kk) ?? 0) + 1);
      }
    }
    const f0 = e.ini, f1 = e.ini + NR - 1;
    for (const [k, v] of ar) {
      const i = Math.floor(k / 1e6), j = k % 1e6;
      const ponta = (S[i] === f0 && S[j] === f0) || (S[i] === f1 && S[j] === f1); // só as duas bocas do tubo são abertas
      if (v !== 2 && !ponta) abertas++;
    }
    // 3) a normal muda aos poucos de uma fileira para a outra (sem quina), e o raio é constante
    for (let m = f0; m < f1; m++) for (let c = 0; c < nc; c++) angulo = Math.max(angulo, graus((m % NR) * w + c, ((m + 1) % NR) * w + c));
    const via = e.via, q = M.novoQuadro();
    for (let m = f0; m <= f1; m += 7) { via.em(m, q); const i = (m % NR) * w * 3; erroRaio = Math.max(erroRaio, Math.abs(Math.hypot(P[i] - q.x, P[i + 1] - q.y, P[i + 2] - q.z) - M.RAIO)); }
    // 4) fileira que já estava na tela não se mexe quando a esteira anda
    if (antes) for (let m = Math.max(f0, antes.f0); m <= Math.min(f1, antes.f1); m++) { const i = (m % NR) * w * 3; pulo = Math.max(pulo, Math.hypot(P[i] - antes.P[i], P[i + 1] - antes.P[i + 1], P[i + 2] - antes.P[i + 2])); }
    antes = { P: P.slice(), f0, f1 };
  }
  ok(`malha ${nc} colunas: distância entre bordas vizinhas`, fresta === 0 && abertas === 0, `maior fresta ${fresta} m, arestas soltas ${abertas}, triângulos nulos ${degenerado}, do avesso ${avesso}`);
  ok(`malha ${nc} colunas: normais contínuas`, costura === 0 && angulo < 1.2, `diferença no fecho ${costura}, maior mudança entre fileiras ${angulo.toFixed(2)}°`);
  ok(`malha ${nc} colunas: nada pula e nada é montado inteiro`, pulo === 0 && novasMax <= 1 && degenerado === 0 && avesso === 0 && erroRaio < 1e-3, `deslocamento ${pulo} m, até ${novasMax} fileira(s) por passo de 0,23 m, erro do raio ${erroRaio.toExponential(1)} m`);
}

/* ---------- caminho: câmera sem degrau ---------- */
{
  const v = new M.Caminho(), a = M.novoQuadro(), b = M.novoQuadro();
  let desvio = 0;
  for (let s = 24; s < 6000; s += 0.05) { v.em(s, a); v.em(s + 0.05, b); desvio = Math.max(desvio, Math.abs(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.05 - 1)); }
  ok('caminho: velocidade constante ao longo da curva', desvio < 0.002, `maior variação ${(desvio * 100).toFixed(3)} %`);
}

/* ---------- regras: 400 partidas; sempre existe passagem e dá tempo de chegar nela ---------- */
{
  let semSaida = 0, arcoTapado = 0, longe = 0, cedo = 0, n = 0, somaT = 0;
  const larg = {};
  for (let k = 1; k <= 400; k++) {
    const r = M.semente(k * 7919);
    let g = M.novoAnel(0, 40, 0, r);
    for (let i = 0; i < 120; i++) {
      const t = { bateu: false, noArco: false, empurra: 0 };
      M.testa(g, g.c, t);
      if (t.bateu || !t.noArco) semSaida++;
      for (const o of [-0.45, 0.45]) { M.testa(g, g.c + o, t); if (t.bateu) arcoTapado++; }
      if (i < 4 && g.paredes.length) cedo++;
      const f = M.novoAnel(i + 1, g.s + M.passo(i + 1), g.c, r);
      const tempo = (f.s - g.s) / (M.veloc(i + 1) * 1.3); // no Turbo, 30 % mais rápido
      const giro = Math.abs(M.volta(f.c - g.c));
      if (giro > M.GIRO * tempo - 0.12) longe++;
      const b = Math.floor(i / 20); (larg[b] ??= [0, 0]); larg[b][0] += f.paredes.reduce((s, p) => s + M.PAREDES[p.w], 0) / M.TAU; larg[b][1]++;
      somaT += tempo; n++; g = f;
    }
  }
  ok('regras: todo anel tem passagem pelo arco verde', semSaida === 0 && arcoTapado === 0, `${n} anéis`);
  ok('regras: dá tempo de girar de um arco ao outro, até no Turbo', longe === 0, `${longe} fora do alcance`);
  ok('regras: os 4 primeiros anéis não têm parede', cedo === 0);
  const dif = Object.values(larg).map(([s, c]) => s / c);
  ok('regras: dificuldade sobe aos poucos', dif.slice(0, 3).every((v, i) => !i || v >= dif[i - 1] - 0.02), 'parte do tubo tapada a cada 20 anéis: ' + dif.map((v) => Math.round(v * 100) + '%').join(' → '));
}
/* ---------- biomas: ritmo e ordem ---------- */
{
  const Z = M.ZONA, med = [], ent = [];
  for (let b = 0; b < 30; b++) { let t = 0; for (let i = 0; i < Z; i++) t += M.veloc(b * Z + i); med.push(t / Z); ent.push(M.veloc(b * Z)); }
  ok('biomas: cada um é mais rápido que o anterior', med.every((v, i) => !i || v > med[i - 1]), med.slice(0, 11).map((v) => v.toFixed(1)).join(' → ') + ' m/s');
  ok('biomas: respiro na entrada', ent.every((v, i) => !i || v < M.veloc(i * Z - 1)));
  let ruim = 0, rep = 0, livre = 0; const vistas = new Set();
  for (let k = 1; k <= 200; k++) {
    const o = M.ordemDosBiomas(k % 10, M.semente(k)), l = Array.from({ length: 40 }, (_, i) => o(i));
    for (let v = 0; v < 4; v++) if (new Set(l.slice(v * 10, v * 10 + 10)).size !== 10) ruim++;
    l.forEach((b, i) => { if (i && b === l[i - 1]) rep++; });
    if (l.slice(0, 10).some((b, i) => b !== (k + i) % 10)) ruim++;
    vistas.add(l.slice(10, 20).join());
    const r = M.semente(k); let g = M.novoAnel(0, 0, 0, r); for (let i = 1; i < 100; i++) { g = M.novoAnel(i, 0, g.c, r); if (i % Z === 0 && g.paredes.length) livre++; }
  }
  ok('biomas: 10 por volta, sem repetir vizinho; a 1ª na ordem, as outras variam', !ruim && !rep && vistas.size > 190 && M.ZONES.length === 10, `${vistas.size} ordens diferentes em 200 partidas`);
  ok('biomas: o 1º anel de cada um não tem parede', livre === 0);
}
console.log(ruins ? `${ruins} falha(s)` : 'tudo certo');
process.exit(ruins ? 1 : 0);
