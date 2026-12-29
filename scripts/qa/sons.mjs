// SONS GRAVADOS: mede cada amostra dos bancos como o aplicativo a toca e prova o sorteio.
//   pico, volume médio (janela de 300 ms), estalo nas pontas, emenda dos laços · nenhum passo repete em seguida ·
//   sem o arquivo, cai na síntese.   Precisa do servidor de desenvolvimento (importa os módulos de /src).
//   QA_URL=http://127.0.0.1:5310/ node scripts/qa/sons.mjs [banco,banco]
import * as q from './lib.mjs';
const only = process.argv[2]?.split(',') ?? null;
let bad = 0;
const say = (ok, m) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${m}`); };
const d = (x) => (x < 1e-6 ? -120 : 20 * Math.log10(x)).toFixed(1);

(async () => {
  await q.ensureBaseState();
  const { page, ctx } = await q.open('land844');
  await q.waitHub(page);
  await page.touchscreen.tap(5, 5);
  await page.waitForTimeout(500);
  const r = await page.evaluate(async (only) => {
    const G = await import('/src/audio/gravado.ts');
    const S = await import('/src/audio/sound.ts');
    const IDX = (await import('/src/audio/gravados/indice.json')).default;
    const out = [];
    for (const [b, k] of Object.entries(IDX)) {
      if (only && !only.includes(b)) continue;
      const t0 = performance.now();
      const pcm = await G.carregarBanco(b);
      const ms = Math.round(performance.now() - t0);
      for (const [g, v] of Object.entries(k.sons)) {
        const a = await G.amostras(`${b}.${g}`);
        if (!a) { out.push({ b, g, erro: 1 }); continue; }
        const m = a.map((x) => {
          const c = x.getChannelData(0), n = c.length, z = S.measure(x);
          let ini = 0, fim = 0, salto = 0;
          for (let i = 0; i < 16; i++) { ini = Math.max(ini, Math.abs(c[i])); fim = Math.max(fim, Math.abs(c[n - 1 - i])); }
          for (let i = 1; i < n; i++) salto = Math.max(salto, Math.abs(c[i] - c[i - 1]));
          return { p: z.peak, r: z.rms, ini, fim, emenda: Math.abs(c[0] - c[n - 1]) / (salto || 1), s: n / x.sampleRate };
        });
        out.push({ b, g, ms, n: a.length, laco: !!v.cruza, p: Math.max(...m.map((x) => x.p)), r0: Math.min(...m.map((x) => x.r)), r1: Math.max(...m.map((x) => x.r)), ini: Math.max(...m.map((x) => x.ini)), fim: Math.max(...m.map((x) => x.fim)), emenda: Math.max(...m.map((x) => x.emenda)), s: m.reduce((t, x) => t + x.s, 0) });
      }
      out.push({ b, total: 1, ms, kb: 0, s: pcm ? pcm.length / 32000 : 0 });
    }
    return out;
  }, only);
  for (const x of r) {
    if (x.erro) say(false, `${x.b}.${x.g}: não carregou`);
    else if (x.total) say(x.s > 0, `banco ${x.b}: ${x.s.toFixed(1)} s, aberto em ${x.ms} ms`);
    else {
      const ponta = x.laco ? x.emenda <= 1 : x.ini < 0.02 && x.fim < 0.02;
      say(x.p <= 0.9 && ponta && x.r1 / x.r0 < 1.6, `${x.b}.${x.g}: ${x.n}× pico ${d(x.p)} volume ${d(x.r0)} a ${d(x.r1)} dB, ${x.laco ? `emenda ${(x.emenda * 100).toFixed(0)}% do maior salto normal` : `pontas ${d(x.ini)} / ${d(x.fim)} dB`}`);
    }
  }
  if (!only || only.includes('passos')) {
    const z = await page.evaluate(async () => {
      const { stepSound, swimSound } = await import('/src/3d/fpkit/steps.ts');
      const S = await import('/src/audio/sound.ts');
      await S.preloadPack('passos');
      const nomes = S.soundNames('passos');
      const dono = new Map();
      for (const n of nomes) for (const b of await S.prepare(`passos.${n}`, S.getPack('passos').sounds[n])) dono.set(b, n);
      const seq = {};
      const real = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...a) { const n = dono.get(this.buffer); if (n) (seq[n] ??= []).push({ b: this.buffer, r: this.playbackRate.value }); return real.apply(this, a); };
      const pisos = nomes.filter((n) => n !== 'fall' && n !== 'swim');
      const por = {};
      for (const g of ['walk', 'run', 'crouch']) {
        for (const k in seq) seq[k] = [];
        for (let i = 0; i < 45; i++) {
          for (const p of pisos) stepSound(p, 0.02, i & 1 ? 1 : -1, g);
          if (g === 'walk') swimSound(0.02, 1);
          await new Promise((r) => setTimeout(r, 85));
        }
        for (const [n, l] of Object.entries(seq)) if (l.length) {
          let rep = 0, tom = 0;
          for (let i = 1; i < l.length; i++) { if (l[i].b === l[i - 1].b) rep++; if (l[i].r === l[i - 1].r) tom++; }
          (por[g] ??= {})[n] = { n: l.length, rep, tom, dif: new Set(l.map((x) => x.b)).size };
        }
      }
      AudioBufferSourceNode.prototype.start = real;
      return por;
    });
    for (const [g, m] of Object.entries(z)) {
      const v = Object.entries(m);
      const tot = v.reduce((a, [, x]) => a + x.n, 0), rep = v.reduce((a, [, x]) => a + x.rep, 0), tom = v.reduce((a, [, x]) => a + x.tom, 0);
      say(v.length >= 13 && !rep && !tom && v.every(([, x]) => x.n > 20 && x.dif >= 3), `sorteio (${g}): ${tot} passos em ${v.length} sons, ${rep} repetidos em seguida, ${tom} com o mesmo tom; amostras usadas por piso: ${v.map(([n, x]) => n + ' ' + x.dif).join(', ')}`);
    }
  }
  // sem o arquivo: a síntese assume
  await page.route('**/gravados/*.mp3*', (rt) => rt.abort());
  await page.reload({ waitUntil: 'load' });
  await q.waitHub(page);
  await page.touchscreen.tap(5, 5);
  const f = await page.evaluate(async () => {
    const S = await import('/src/audio/sound.ts');
    const o = {};
    for (const n of S.soundNames('passos')) { const b = await S.prepare(`passos.${n}`, S.getPack('passos').sounds[n]); o[n] = b ? S.measure(b[0]).rms : 0; }
    return o;
  });
  say(Object.values(f).every((x) => x > 0.005), `sem os arquivos: ${Object.keys(f).length} passos sintetizados (${d(Math.min(...Object.values(f)))} a ${d(Math.max(...Object.values(f)))} dB)`);
  await ctx.close();
  await q.closeBrowser();
  console.log(bad ? `${bad} problema(s)` : 'tudo certo');
  process.exitCode = bad ? 1 : 0;
})().catch(async (e) => { console.error(e); await q.closeBrowser(); process.exit(2); });
