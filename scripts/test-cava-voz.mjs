#!/usr/bin/env node
/**
 * Cava & Fala — quantas frases CHEGAM do reconhecedor ao jogo, com relógio virtual e reconhecedores de mentira que
 * imitam o comportamento lido no código de cada um (plugin Android 7.x, o nosso Swift do iPhone, Chrome e Safari).
 * Não é microfone de verdade: mede só a nossa lógica de ouvir/recomeçar (src/games/cavafala/voice.ts).
 *   node scripts/test-cava-voz.mjs            código atual (falha se perder frase)
 *   node scripts/test-cava-voz.mjs --antigo   código de antes do conserto (git)
 */
import { build } from 'esbuild';
import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ANTES = '7811fa4';
const antigo = process.argv.includes('--antigo');
const dir = mkdtempSync(join(process.cwd(), 'node_modules', '.cavavoz-'));

/* ---------- relógio virtual ---------- */
const real = { setTimeout: globalThis.setTimeout, setImmediate: globalThis.setImmediate };
let agora = 1e6, seq = 0;
let fila = new Map();
const poe = (f, ms, rep) => (fila.set(++seq, { at: agora + Math.max(0, ms || 0), f, rep }), seq);
const tira = (id) => void fila.delete(id);
Date.now = () => agora;
Object.assign(globalThis, { setTimeout: (f, ms) => poe(f, ms), setInterval: (f, ms) => poe(f, ms, Math.max(1, ms)), clearTimeout: tira, clearInterval: tira });
globalThis.window = globalThis;
globalThis.location = { search: '' };
const respira = () => new Promise((r) => real.setImmediate(r));
async function anda(ms) {
  const fim = agora + ms;
  for (;;) {
    await respira();
    let k = null;
    for (const [id, e] of fila) if (e.at <= fim && (!k || e.at < k[1].at)) k = [id, e];
    if (!k) break;
    agora = Math.max(agora, k[1].at);
    if (k[1].rep) k[1].at = agora + k[1].rep;
    else fila.delete(k[0]);
    k[1].f();
  }
  agora = fim;
}

/* ---------- a criança falando: [começa em ms, frase] ---------- */
const FALAS = [[1200, 'um trampolim azul'], [4600, 'dragão'], [7000, 'quero um carro de corrida'], [16500, 'espada'], [18600, 'gato'], [21000, 'casa na árvore'], [33000, 'foguete gigante'], [36200, 'uma arma de água'], [39000, 'bola'], [47000, 'castelo de gelo']];
const PAL = 330; // ms por palavra
const durou = (t) => t.split(' ').length * PAL;
/** o que dá para ouvir com o microfone aberto desde `ini` (palavra começada antes de abrir se perde) */
const ouve = (fala, ini) => fala[1].split(' ').filter((_, i) => fala[0] + base + i * PAL >= ini);
let base = 0;
const alts = (t) => [t, t + ' 2', t + ' 3', t + ' 4', t + ' 5'];

/* ---------- plugin nativo de mentira ---------- */
function nativo(ios) {
  const L = { partialResults: new Set(), listeningState: new Set() };
  const emit = (ev, d) => [...L[ev]].forEach((f) => f(d));
  let s = null;
  let on = false;
  const mata = () => s && (s.morto = true);
  return {
    available: async () => ({ available: true }),
    checkPermissions: async () => ({ speechRecognition: 'granted' }),
    requestPermissions: async () => ({ speechRecognition: 'granted' }),
    addListener: async (ev, f) => (L[ev].add(f), { remove: async () => void L[ev].delete(f) }),
    isListening: async () => ({ listening: on }),
    start() {
      if (ios && on) return Promise.reject(new Error('Ongoing speech recognition'));
      mata();
      const me = (s = { morto: false, txt: [], fechou: false });
      on = true;
      const ini = agora + 180; // demora para abrir
      if (ios) emit('listeningState', { status: 'started' });
      const proxima = () => {
        const f = FALAS.find((x) => x[0] + base + durou(x[1]) > ini && !me.txt.some((y) => y.f === x) && x[0] + base + durou(x[1]) > agora);
        if (!f) return;
        const ws = ouve(f, ini);
        if (!ws.length) return poe(proxima, f[0] + base + durou(f[1]) - agora + 5);
        const t0 = Math.max(ini, f[0] + base);
        const ate = t0 - agora;
        if (!ios && ate > 5000) return; // Android: cala 5 s → erro (abaixo)
        poe(() => {
          if (me.morto || me.fechou) return;
          me.falou = true;
          if (!ios) emit('listeningState', { status: 'started' });
          me.txt.push({ f, ws: [] });
          ws.forEach((w, i) => poe(() => {
            if (me.morto || me.fechou) return;
            me.txt.at(-1).ws.push(w);
            // parcial: só 1 alternativa, e a última palavra ainda cortada
            const tudo = me.txt.flatMap((x) => x.ws).join(' ');
            emit('partialResults', { matches: [tudo.slice(0, -1)] });
          }, (i + 1) * PAL));
          poe(() => {
            if (me.morto || me.fechou) return;
            if (ios) return proxima(); // o iPhone segue ouvindo e juntando
            fim();
          }, ws.length * PAL + 700);
        }, ate);
      };
      const fim = () => {
        me.fechou = true;
        on = false;
        emit('listeningState', { status: 'stopped' });
        poe(() => {
          if (me.morto) return; // recomeçou antes: o resultado final se perdeu
          const t = me.txt.flatMap((x) => x.ws).join(' ');
          if (t) emit('partialResults', { matches: alts(t) });
          if (ios) emit('listeningState', { status: 'stopped' });
        }, 300);
      };
      me.fim = fim;
      if (!ios) poe(() => !me.morto && !me.falou && !me.fechou && ((on = false), (me.fechou = true)), 5000); // erro calado
      proxima();
      return Promise.resolve();
    },
    stop() {
      if (s && !s.fechou && !s.morto && on) s.fim();
      return ios ? Promise.resolve() : new Promise(() => {}); // Android: nunca responde
    },
  };
}
/* ---------- navegador de mentira ---------- */
function navegador(tipo) {
  return class {
    start() {
      if (this.vivo) throw new Error('já');
      this.vivo = true;
      this.res = [];
      const ini = agora + 150;
      const passa = () => {
        const f = FALAS.find((x) => x[0] + base + durou(x[1]) > Math.max(ini, agora) && !this.res.some((r) => r.f === x));
        if (!f || !this.vivo) return;
        const ws = ouve(f, ini);
        if (!ws.length) return poe(passa, f[0] + base + durou(f[1]) - agora + 5);
        poe(() => {
          if (!this.vivo) return;
          const r = { f, ws: [], final: false };
          this.res.push(r);
          ws.forEach((w, i) => poe(() => this.vivo && (r.ws.push(w), this.manda()), (i + 1) * PAL));
          poe(() => {
            if (!this.vivo) return;
            if (tipo === 'safari') return passa(); // o Safari não fecha a frase sozinho
            r.final = true;
            this.manda();
            if (!this.continuous) this.acaba();
            else passa();
          }, ws.length * PAL + 600);
        }, Math.max(ini, f[0] + base) - agora);
      };
      passa();
    }
    manda() {
      const R = tipo === 'safari' ? [{ ws: this.res.flatMap((r) => r.ws), final: this.res.some((r) => r.final) }] : this.res;
      this.onresult?.({ resultIndex: R.length - 1, results: R.map((r) => Object.assign((r.final ? alts(r.ws.join(' ')) : [r.ws.join(' ')]).map((transcript) => ({ transcript })), { isFinal: r.final })) });
    }
    acaba() {
      if (!this.vivo) return;
      this.vivo = false;
      this.onend?.();
    }
    stop() {
      poe(() => {
        const u = this.res.at(-1);
        if (this.vivo && u && !u.final) (u.final = true), this.manda();
        this.acaba();
      }, 200);
    }
    abort() {
      poe(() => this.acaba(), 20);
    }
  };
}

let falhou = false;
try {
  const src = antigo ? execSync(`git show ${ANTES}:src/games/cavafala/voice.ts`).toString() : null;
  if (src) writeFileSync(join(dir, 'voice-antigo.ts'), src);
  const stub = {
    name: 'stub',
    setup(b) {
      b.onResolve({ filter: /i18n$|@capacitor\/core$/ }, (a) => ({ path: a.path, namespace: 'stub' }));
      b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ loader: 'js', contents: 'export const getLang=()=>"pt";export const Capacitor={getPlatform:()=>globalThis.__plat,isNativePlatform:()=>globalThis.__plat!=="web",isPluginAvailable:()=>true};export const registerPlugin=()=>new Proxy({}, {get:(_,k)=>k==="then"?undefined:(...a)=>globalThis.__plug[k](...a)});' }));
    },
  };
  await build({ entryPoints: [antigo ? join(dir, 'voice-antigo.ts') : 'src/games/cavafala/voice.ts'], bundle: true, format: 'esm', platform: 'node', outfile: join(dir, 'voice.mjs'), logLevel: 'error', plugins: [stub] });
  const UAS = { android: 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36', ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1', pc: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36' };
  const CASOS = [
    ['app Android', 'android', () => (globalThis.__plug = nativo(false)), UAS.android],
    ['app iPhone', 'ios', () => (globalThis.__plug = nativo(true)), UAS.ios],
    ['Chrome Android', 'web', () => (globalThis.webkitSpeechRecognition = navegador('chrome')), UAS.android],
    ['Chrome computador', 'web', () => (globalThis.webkitSpeechRecognition = navegador('chrome')), UAS.pc],
    ['Safari iPhone', 'web', () => (globalThis.webkitSpeechRecognition = navegador('safari')), UAS.ios],
  ];
  for (const [nome, plat, prep, ua] of CASOS) {
    fila = new Map();
    globalThis.__plat = plat;
    Object.defineProperty(globalThis, 'navigator', { value: { userAgent: ua, maxTouchPoints: 5 }, configurable: true, writable: true });
    delete globalThis.webkitSpeechRecognition;
    prep();
    base = agora;
    const V = await import(pathToFileURL(join(dir, 'voice.mjs')).href + '?' + nome.replace(/ /g, ''));
    const got = [];
    const p = V.listenContinuous({ onPartial() {}, onLevel() {}, onFinal: (a) => got.push(a), onError: (w, d) => console.log('   erro', w, d) });
    await anda(56000);
    const s = await p;
    s?.stop();
    await anda(3000);
    const depois = got.length;
    // certa = a frase inteira, sem cortar nem grudar em outra; com alternativas = o reconhecedor deu as 5
    const certas = FALAS.filter((f) => got.some((a) => a[0].trim() === f[1]));
    const comAlt = got.filter((a) => a.length > 1).length;
    console.log(`${(antigo ? '[ANTES] ' : '[AGORA] ') + nome.padEnd(18)} ${certas.length}/${FALAS.length} frases inteiras · ${comAlt} com alternativas · entregues: ${depois}`);
    if (process.argv.includes('--ver')) console.log('   ' + got.map((a) => a[0] + (a.length > 1 ? '*' : '')).join(' | '));
    if (!antigo && certas.length < FALAS.length - 1) falhou = true;
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
if (falhou) console.error('perdeu frase demais');
process.exit(falhou ? 1 : 0);
