/* ============================================================
 *  OURO TRUCK — CORRENTE, CABO, LATA, VIDRO, PNEU... desenhados amostra a amostra, nenhum arquivo.
 *  Cada material é a soma do que ele faz de verdade: modos que ressoam (metal, vidro, plástico), baque que
 *  afunda, ruído que rasga. Cada `v` (variante) sorteia notas, tempos e forças diferentes.
 *
 *  `batidas` roda num Worker a partir do próprio texto (toca.ts): é UMA função fechada, não use nada de fora.
 * ============================================================ */
export type Nome =
  | 'corrente' | 'correnteArrasta' | 'gancho' | 'caboTensiona' | 'caboEstala' | 'lataRaspa' | 'lataAmassa' | 'pancada' | 'pneuPassa' | 'mola' | 'chassi' | 'pneuBate' | 'caco' | 'vidroQuebra'
  | 'cone' | 'coneArrasta' | 'sapata' | 'hidraulico' | 'lona' | 'arFreio' | 'arEscapa' | 'porta' | 'cargaSolta' | 'engate' | 'troca' | 'bipeRe'
  | 'chuvaVidro' | 'pneuAgua' | 'pneuCascalho' | 'pneuAsfalto' | 'vento' | 'sirene' | 'helicoptero';

export function batidas(sr: number): (nome: Nome, v: number) => Float32Array {
  const TAU = Math.PI * 2;
  let r = 1;
  const semente = (s: number): void => {
    r = (s * 7919 + 17) | 0;
    for (let i = 0; i < 4; i++) ru();
  };
  const ru = (): number => {
    r = (Math.imul(r, 1664525) + 1013904223) | 0;
    return r / 2147483648;
  };
  /** sorteio entre a e b */
  const en = (a: number, b: number): number => a + (ru() * 0.5 + 0.5) * (b - a);
  const novo = (seg: number): Float32Array => new Float32Array(Math.ceil(seg * sr));
  /** um modo que ressoa: nota, queda (s) e força */
  const modo = (o: Float32Array, t: number, f: number, q: number, a: number): void => {
    if (f > sr * 0.46) return;
    const i0 = Math.round(t * sr);
    const R = Math.exp(-1 / (q * sr));
    const c1 = 2 * R * Math.cos((TAU * f) / sr);
    const c2 = -R * R;
    let y1 = 0;
    let y2 = 0;
    let e = a * Math.sin((TAU * f) / sr);
    const fim = Math.min(o.length, i0 + Math.ceil(q * sr * 7));
    for (let i = Math.max(0, i0); i < fim; i++) {
      const y = c1 * y1 + c2 * y2 + e;
      e = 0;
      y2 = y1;
      y1 = y;
      o[i] += y;
    }
  };
  /** baque: a nota despenca de f0 para f1 */
  const baque = (o: Float32Array, t: number, f0: number, f1: number, q: number, a: number): void => {
    const i0 = Math.round(t * sr);
    let ph = 0;
    for (let i = 0; i < q * sr * 7 && i0 + i < o.length; i++) {
      const s = i / sr;
      ph += (f1 + (f0 - f1) * Math.exp(-s / (q * 0.35))) / sr;
      const x = Math.sin(ph * TAU) * Math.exp(-s / q) * Math.min(1, s / 0.0015) * 1.6;
      o[i0 + i] += (x / (1 + Math.abs(x) * 0.6)) * a;
    }
  };
  /** ruído numa faixa; `env` diz a força em cada segundo */
  const sopro = (o: Float32Array, t: number, dur: number, f: number, larg: number, a: number, env: (s: number) => number): void => {
    const i0 = Math.round(t * sr);
    const R = Math.exp((-Math.PI * larg) / sr);
    const w = (TAU * Math.min(f, sr * 0.45)) / sr;
    const c1 = 2 * R * Math.cos(w);
    const c2 = -R * R;
    const g = 2 * (1 - R) * Math.sin(w) * a * Math.sqrt((sr * 0.5) / (larg * 1.57 + 40)) * 0.9;
    let y1 = 0;
    let y2 = 0;
    const N = Math.min(o.length - i0, Math.ceil(dur * sr));
    for (let i = 0; i < N; i++) {
      const y = c1 * y1 + c2 * y2 + ru() * g;
      y2 = y1;
      y1 = y;
      o[i0 + i] += y * env(i / sr);
    }
  };
  const some = (q: number) => (s: number) => Math.exp(-s / q);
  /** toque seco: 1 a 2 ms de ruído largo */
  const tique = (o: Float32Array, t: number, a: number, seg = 0.0012): void => {
    const i0 = Math.round(t * sr);
    const n = Math.ceil(seg * 5 * sr);
    let an = 0;
    for (let i = 0; i < n && i0 + i < o.length; i++) {
      const x = ru() * Math.exp(-i / (seg * sr)) * a;
      o[i0 + i] += x - an * 0.5;
      an = x;
    }
  };
  /** um elo batendo no outro: aço pequeno, notas que não combinam entre si */
  const elo = (o: Float32Array, t: number, a: number, tam: number): void => {
    const f = en(1500, 2600) / tam;
    for (const [k, q, g] of [[1, 0.05, 0.7], [1.47, 0.038, 1], [2.09, 0.03, 0.8], [2.71, 0.022, 0.7], [3.62, 0.016, 0.55], [4.9, 0.01, 0.35]]) modo(o, t, f * k * en(0.97, 1.03), q * tam * en(0.6, 1.3), a * g * en(0.4, 1));
    modo(o, t, en(260, 420) / tam, 0.012, a * 0.7);
    tique(o, t, a * 0.9);
  };
  /** chapa: muitos modos espalhados */
  const chapa = (o: Float32Array, t: number, a: number, f0: number, n: number, q: number): void => {
    for (let i = 0; i < n; i++) modo(o, t + en(0, 0.002), f0 * (1 + i * 0.73 + i * i * 0.09) * en(0.93, 1.07), (q * en(0.6, 1.3)) / (1 + i * 0.22), (a * en(0.5, 1)) / (1 + i * 0.16));
  };
  const caco = (o: Float32Array, t: number, a: number, f0: number): void => {
    const f = f0 * en(0.85, 1.2);
    for (const [k, q, g] of [[1, 0.03, 1], [1.83, 0.02, 0.8], [2.67, 0.013, 0.6], [3.4, 0.008, 0.4]]) modo(o, t, f * k * en(0.95, 1.05), q * en(0.5, 1.5), a * g * en(0.4, 1));
    tique(o, t, a * 0.5, 0.0004);
  };
  /** emenda: a sobra do fim entra por baixo do começo */
  const emenda = (o: Float32Array, dur: number): Float32Array => {
    const N = Math.round(dur * sr);
    const f = o.length - N;
    for (let i = 0; i < f; i++) {
      const k = i / f;
      o[i] = o[i] * Math.sqrt(k) + o[N + i] * Math.sqrt(1 - k);
    }
    return o.slice(0, N);
  };
  /** passeio lento entre 0 e 1 (força de um atrito) */
  const passeio = (vel: number): (() => number) => {
    let a = 0.5;
    let b = 0.5;
    const k = 1 - Math.exp(-vel / sr);
    return () => {
      a += ru() * k * 9 * Math.sqrt(sr / 32000 / Math.max(1, vel)) - (a - 0.5) * k;
      a = a < 0 ? 0 : a > 1 ? 1 : a;
      return (b += (a - b) * k * 3);
    };
  };
  const cola = 0.25;

  const F: Record<Nome, (v: number) => Float32Array> = {
    corrente() {
      const o = novo(0.95);
      const n = Math.round(en(6, 12));
      const tam = en(1, 1.45);
      let t = 0.004;
      for (let i = 0; i < n; i++) {
        elo(o, t, en(0.35, 1) * (1 - (i / n) * 0.55), tam);
        t += en(0.012, 0.075) * (1 + i * 0.09);
      }
      baque(o, 0.004, 210, 130, 0.03, 0.5);
      return o;
    },
    correnteArrasta() {
      const o = novo(2.4 + cola);
      for (let t = 0; t < 2.4 + cola - 0.1; t += en(0.012, 0.06)) elo(o, t, en(0.08, 0.5) ** 1.4, en(1, 1.5));
      const p = passeio(9);
      sopro(o, 0, 3, 2400, 2600, 0.2, () => 0.35 + p());
      sopro(o, 0, 3, 420, 380, 0.2, () => 0.4 + p() * 0.8);
      return emenda(o, 2.4);
    },
    gancho() {
      const o = novo(1.1);
      const f = en(360, 460);
      const bate = (t: number, a: number) => {
        for (const [k, q, g] of [[1, 0.13, 0.8], [2.17, 0.16, 1], [3.26, 0.11, 0.8], [5.4, 0.07, 0.6], [7.7, 0.045, 0.5], [10.8, 0.03, 0.3]]) modo(o, t, f * k * en(0.98, 1.02), q, a * g * en(0.6, 1));
        tique(o, t, a);
      };
      bate(0.003, 0.9);
      baque(o, 0.003, 150, 78, 0.05, 1);
      bate(en(0.07, 0.12), 0.42);
      bate(en(0.17, 0.24), 0.2);
      for (let i = 0; i < 4; i++) elo(o, en(0.1, 0.5), en(0.1, 0.3), 1.3);
      return o;
    },
    caboTensiona() {
      // aço torcido cedendo aos poucos: prende e solta, e a corda inteira geme por baixo
      const o = novo(3 + cola);
      let t = 0;
      while (t < 3.1) {
        const k = t / 3.25;
        const a = en(0.15, 0.8) * (0.6 + 0.4 * Math.sin(k * Math.PI));
        for (const f of [330, 742, 1190, 1960, 3120]) modo(o, t, f * en(0.96, 1.05), en(0.008, 0.03), (a * en(0.3, 1) * 330 ** 0.3) / f ** 0.3);
        tique(o, t, a * 0.4);
        t += en(0.016, 0.07);
      }
      const p = passeio(6);
      let ph = 0;
      for (let i = 0; i < o.length; i++) {
        ph += (83 + 5 * p()) / sr;
        const s = (ph % 1) * 2 - 1;
        o[i] += (s * s * s * 0.5 + Math.sin(ph * TAU * 2) * 0.16) * 0.34;
      }
      return emenda(o, 3);
    },
    caboEstala() {
      const o = novo(1.5);
      tique(o, 0.002, 2.6, 0.0016);
      baque(o, 0.002, 190, 62, 0.07, 1.1);
      // onda correndo pelo cabo: o agudo chega antes do grave, e volta mais fraca
      for (let e = 0; e < 4; e++) {
        let ph = 0;
        const t0 = 0.004 + e * en(0.1, 0.14);
        const a = 0.75 * 0.52 ** e;
        const i0 = Math.round(t0 * sr);
        for (let i = 0; i < 0.3 * sr && i0 + i < o.length; i++) {
          const s = i / sr;
          ph += (260 + 5200 / (1 + s * 95)) / sr;
          o[i0 + i] += Math.sin(ph * TAU) * a * Math.exp(-s / 0.06) * Math.min(1, s / 0.001);
        }
      }
      sopro(o, 0.03, 0.5, 1500, 1500, 0.8, (s) => Math.exp(-(((s - 0.12) / 0.06) ** 2)) + 0.5 * Math.exp(-(((s - 0.3) / 0.07) ** 2)));
      for (const f of [410, 987, 1630, 2790]) modo(o, 0.002, f * en(0.95, 1.05), 0.16, 0.3);
      return o;
    },
    lataRaspa() {
      const o = novo(2.4 + cola);
      const p = passeio(12);
      const asp = passeio(40);
      for (const [f, b, a] of [[310, 160, 0.5], [740, 260, 0.7], [1280, 420, 0.7], [2150, 700, 0.6], [3600, 1500, 0.45], [6200, 2600, 0.22]]) sopro(o, 0, 3, f * en(0.9, 1.1), b, a * 0.55, () => 0.25 + p() * asp() * 2.6);
      // agarra e solta
      for (let t = 0; t < 2.6; t += en(0.02, 0.11)) chapa(o, t, en(0.05, 0.4) ** 1.3, en(240, 420), 6, 0.022);
      // chiado agudo de lata no asfalto, que aparece e some
      let ph = 0;
      const g = passeio(4);
      const w = passeio(8);
      for (let i = 0; i < o.length; i++) {
        ph += (1900 + 700 * w()) / sr;
        o[i] += (Math.sin(ph * TAU) + 0.4 * Math.sin(ph * TAU * 2.01)) * Math.max(0, g() - 0.55) * 0.55;
      }
      return emenda(o, 2.4);
    },
    lataAmassa() {
      const o = novo(0.95);
      const n = Math.round(en(9, 16));
      for (let i = 0; i < n; i++) {
        const t = 0.003 + (i / n) ** 1.7 * 0.5;
        chapa(o, t, en(0.35, 0.95) * (1 - (i / n) * 0.7), en(130, 320), 9, en(0.02, 0.06));
        tique(o, t, en(0.3, 0.9) * (1 - i / n), 0.002);
      }
      baque(o, 0.002, 130, 70, 0.06, 0.9);
      return o;
    },
    pancada() {
      const o = novo(1.5);
      baque(o, 0.002, en(92, 110), en(38, 46), 0.13, 1.3);
      baque(o, 0.006, 240, 95, 0.05, 1);
      sopro(o, 0.001, 0.5, 900, 1500, 3.4, some(0.045));
      sopro(o, 0.001, 0.2, 3200, 3800, 1.6, some(0.02));
      chapa(o, 0.003, 1.5, en(95, 150), 14, 0.1);
      for (let i = 0; i < 9; i++) chapa(o, 0.05 + en(0, 0.75) ** 1.4, en(0.15, 0.6), en(300, 900), 5, 0.03);
      return o;
    },
    pneuPassa() {
      // pneu cheio de ar contra a quina: surdo, curto, com o estouro do ar preso no meio
      const o = novo(0.42);
      baque(o, 0.002, en(118, 140), en(66, 78), en(0.03, 0.045), 1);
      modo(o, 0.002, en(200, 240), 0.035, 0.6);
      modo(o, 0.004, en(400, 480), 0.018, 0.4);
      sopro(o, 0.001, 0.2, en(620, 820), 800, 1.5, some(0.014));
      return o;
    },
    mola() {
      // feixe de molas: as lâminas batem umas nas outras e o pino estala na bucha
      const o = novo(0.5);
      let t = 0.002;
      for (let i = 0; i < 3; i++) {
        const a = 0.55 ** i;
        for (const [f, q] of [[395, 0.035], [735, 0.03], [1240, 0.022], [2080, 0.014], [3150, 0.008]]) modo(o, t, f * en(0.9, 1.1), q * en(0.7, 1.3), a * en(0.3, 0.8));
        tique(o, t, a * 0.7, 0.0015);
        t += en(0.022, 0.07);
      }
      baque(o, 0.002, 165, 105, 0.03, 0.7);
      return o;
    },
    chassi() {
      // o quadro comprido torcendo: rangido que prende e solta, cada vez mais devagar
      const o = novo(0.75);
      const f = en(180, 260);
      let t = 0.004;
      let d = en(0.007, 0.012);
      while (t < 0.55) {
        const a = Math.sin((t / 0.58) * Math.PI) * en(0.4, 1);
        for (const [k, q] of [[1, 0.018], [2.3, 0.013], [4.1, 0.009], [7.2, 0.005]]) modo(o, t, f * k * (1 + t * 0.25) * en(0.98, 1.02), q, a / k ** 0.35);
        t += d * en(0.85, 1.2);
        d *= 1.035;
      }
      return o;
    },
    pneuBate() {
      const o = novo(1.25);
      let t = 0.002;
      let a = 1;
      for (let i = 0; i < 4; i++) {
        baque(o, t, 125 * en(0.94, 1.06), 58, 0.06, 1.35 * a);
        // o ar preso dentro do pneu canta perto de 220 Hz
        modo(o, t, en(205, 235), 0.055, 0.55 * a);
        modo(o, t, en(430, 470), 0.03, 0.25 * a);
        sopro(o, t, 0.12, 620, 700, 1.9 * a, some(0.018));
        if (i < 2) modo(o, t, en(780, 900), 0.05, 0.12 * a);
        t += 0.34 * 0.62 ** i * en(0.94, 1.06);
        a *= 0.46;
      }
      return o;
    },
    caco(v) {
      const o = novo(0.34);
      const f = [2500, 3300, 4300, 2900, 5400, 3800, 2200, 6200][v % 8];
      caco(o, 0.001, 1, f);
      const t = en(0.035, 0.1);
      caco(o, t, en(0.2, 0.5), f * 1.02);
      caco(o, t * 1.6, en(0.08, 0.25), f * 0.99);
      return o;
    },
    vidroQuebra() {
      const o = novo(1.4);
      tique(o, 0.002, 2, 0.0022);
      sopro(o, 0.001, 0.3, 5200, 6000, 1.2, some(0.035));
      chapa(o, 0.002, 0.5, 210, 8, 0.03);
      for (let i = 0; i < 44; i++) caco(o, 0.004 + en(0, 1) ** 2 * 1, en(0.08, 0.6) * (1 - i / 70), en(2100, 6000));
      return o;
    },
    cone() {
      const o = novo(0.6);
      let t = 0.002;
      for (const a of [1, 0.45, 0.2]) {
        baque(o, t, 260 * en(0.92, 1.1), 150, 0.028, a);
        for (const [f, q] of [[345, 0.03], [560, 0.022], [930, 0.014], [1480, 0.008]]) modo(o, t, f * en(0.93, 1.08), q, a * 0.6);
        sopro(o, t, 0.06, 1500, 1600, a * 0.5, some(0.008));
        t += en(0.09, 0.17);
      }
      return o;
    },
    coneArrasta() {
      const o = novo(1.8 + cola);
      const p = passeio(14);
      sopro(o, 0, 3, 760, 620, 0.5, () => 0.3 + p());
      sopro(o, 0, 3, 2300, 1800, 0.22, () => 0.2 + p());
      for (let t = 0; t < 1.95; t += en(0.011, 0.034)) modo(o, t, en(300, 640), 0.012, en(0.1, 0.45));
      return emenda(o, 1.8);
    },
    sapata() {
      const o = novo(1.35);
      // desce no óleo, encosta, a pedra estala por baixo
      sopro(o, 0, 0.42, 1400, 1500, 0.22, (s) => Math.min(1, s / 0.05) * (s < 0.36 ? 1 : 0.2));
      const t = 0.4;
      baque(o, t, 120, 44, 0.12, 1.7);
      for (const [f, q] of [[235, 0.08], [512, 0.07], [880, 0.05], [1510, 0.03]]) modo(o, t, f * en(0.95, 1.05), q, 0.5);
      tique(o, t, 0.9, 0.002);
      for (let i = 0; i < 34; i++) modo(o, t + en(0, 1) ** 2 * 0.6, en(1100, 4200), 0.004, en(0.1, 0.5));
      return o;
    },
    hidraulico() {
      // bomba de engrenagem: canta perto de 520 Hz, como na referência medida
      const o = novo(2);
      for (let i = 0; i < o.length; i++) {
        const s = i / sr;
        const am = 0.75 + 0.25 * Math.sin(TAU * 26 * s);
        const f = TAU * s;
        o[i] = (Math.sin(f * 520) * 0.5 + Math.sin(f * 1040 + 1) * 0.2 + Math.sin(f * 1560 + 2) * 0.12 + Math.sin(f * 260) * 0.16) * am;
      }
      const e = novo(2 + cola);
      sopro(e, 0, 3, 1900, 2200, 0.3, () => 1);
      const x = emenda(e, 2);
      for (let i = 0; i < o.length; i++) o[i] += x[i];
      return o;
    },
    lona() {
      const o = novo(0.42);
      baque(o, 0.002, 130, 72, 0.028, 0.9);
      sopro(o, 0, 0.3, en(520, 900), 1100, 1.4, (s) => Math.exp(-(((s - 0.012) / 0.012) ** 2)) + 0.45 * Math.exp(-(((s - en(0.07, 0.074)) / 0.02) ** 2)));
      sopro(o, 0, 0.12, 3300, 2600, 0.5, some(0.012));
      return o;
    },
    arFreio() {
      const o = novo(0.95);
      const q = en(0.13, 0.24);
      sopro(o, 0.004, 0.94, 3400, 5200, 1.2, (s) => Math.min(1, s / 0.006) * (Math.exp(-s / q) + 0.12 * Math.exp(-s / 0.5)));
      sopro(o, 0.004, 0.6, 900, 800, 0.5, (s) => Math.min(1, s / 0.01) * Math.exp(-s / (q * 0.6)));
      modo(o, 0.002, en(700, 900), 0.012, 0.6);
      tique(o, 0.002, 0.6);
      return o;
    },
    arEscapa() {
      const o = novo(0.3);
      sopro(o, 0.002, 0.29, en(3000, 4300), 4800, 1, (s) => Math.min(1, s / 0.004) * Math.exp(-s / 0.055));
      tique(o, 0.001, 0.4);
      return o;
    },
    porta() {
      const o = novo(0.7);
      tique(o, 0.002, 0.6);
      modo(o, 0.002, 1650, 0.012, 0.35);
      const t = 0.028;
      baque(o, t, en(108, 126), 62, 0.055, 1);
      chapa(o, t, 0.8, en(150, 215), 9, 0.035);
      sopro(o, t, 0.2, 520, 640, 1.8, some(0.03));
      modo(o, t + en(0.01, 0.02), en(2000, 2600), 0.014, 0.6);
      return o;
    },
    cargaSolta() {
      const o = novo(0.95);
      let t = 0.002;
      const n = Math.round(en(2, 4.4));
      for (let i = 0; i < n; i++) {
        const a = en(0.5, 1) * 0.75 ** i;
        baque(o, t, 140, 72, 0.045, a * 1.1);
        for (const f of [186, 312, 498, 760, 1130]) modo(o, t, f * en(0.9, 1.12), en(0.018, 0.045), a * 0.45);
        tique(o, t, a * 0.5, 0.0015);
        t += en(0.06, 0.24);
      }
      return o;
    },
    engate() {
      const o = novo(1.2);
      const g = (t: number, a: number) => {
        baque(o, t, 115, 52, 0.09, a * 1.6);
        for (const [f, q] of [[225, 0.12], [468, 0.1], [812, 0.08], [1390, 0.055], [2240, 0.03]]) modo(o, t, f * en(0.97, 1.03), q, a * 0.75);
        tique(o, t, a * 1.6, 0.002);
      };
      g(0.003, 1);
      g(en(0.15, 0.2), 0.55);
      elo(o, 0.36, 0.25, 1.5);
      return o;
    },
    troca() {
      const o = novo(0.34);
      baque(o, 0.002, 190, 104, 0.024, 0.6);
      for (const [f, q] of [[470, 0.018], [1080, 0.013], [1890, 0.008]]) modo(o, 0.002, f * en(0.9, 1.1), q, 0.6);
      modo(o, en(0.05, 0.08), en(620, 780), 0.012, 0.4);
      tique(o, 0.002, 0.4);
      return o;
    },
    bipeRe() {
      const o = novo(0.46);
      for (let i = 0; i < o.length; i++) {
        const s = i / sr;
        const x = Math.sin(TAU * 1080 * s) + Math.sin(TAU * 3240 * s) * 0.25;
        o[i] = x * Math.min(1, s / 0.004, (0.46 - s) / 0.01) * 0.6;
      }
      return o;
    },
    chuvaVidro() {
      const o = novo(3 + cola);
      for (let t = 0; t < 3.2; t += en(0.001, 0.03)) {
        const a = en(0.03, 0.55) ** 2 * 2;
        modo(o, t, en(900, 1700), 0.004, a * 0.8);
        modo(o, t, en(2400, 5200), 0.0022, a * 0.7);
        // gota gorda: bate no vidro inteiro
        if (ru() > 0.86) modo(o, t, en(190, 320), 0.012, a * 1.6);
      }
      sopro(o, 0, 4, 3600, 4000, 0.03, () => 1);
      return emenda(o, 3);
    },
    pneuAgua() {
      const o = novo(2.4 + cola);
      const p = passeio(18);
      sopro(o, 0, 3, 1700, 2100, 0.5, () => 0.6 + p() * 0.6);
      sopro(o, 0, 3, 5600, 5600, 0.4, () => 0.6 + p() * 0.6);
      sopro(o, 0, 3, 380, 320, 0.25, () => 0.5 + p());
      return emenda(o, 2.4);
    },
    pneuCascalho() {
      const o = novo(2.4 + cola);
      for (let t = 0; t < 2.6; t += en(0.0005, 0.011)) {
        const a = en(0.05, 0.8) ** 2;
        modo(o, t, en(1100, 5200), en(0.002, 0.005), a);
        if (ru() > 0.7) modo(o, t, en(110, 260), 0.014, a * 0.9);
      }
      const p = passeio(16);
      sopro(o, 0, 3, 650, 700, 0.3, () => 0.5 + p());
      return emenda(o, 2.4);
    },
    pneuAsfalto() {
      const o = novo(3 + cola);
      const p = passeio(5);
      sopro(o, 0, 4, 210, 260, 0.55, () => 0.7 + p() * 0.5);
      sopro(o, 0, 4, 780, 640, 0.36, () => 0.7 + p() * 0.5);
      sopro(o, 0, 4, 176, 24, 0.22, () => 1);
      return emenda(o, 3);
    },
    vento() {
      const o = novo(4 + cola);
      const p = passeio(2.4);
      const q = passeio(3.5);
      sopro(o, 0, 5, 260, 260, 0.6, () => 0.35 + p());
      sopro(o, 0, 5, 620, 380, 0.4, () => q() * 1.2);
      sopro(o, 0, 5, 2600, 3000, 0.1, () => 0.3 + p());
      return emenda(o, 4);
    },
    sirene() {
      // sobe e desce em 4 s; o número de ciclos fecha inteiro, por isso o laço não estala
      const o = novo(4);
      const N = o.length;
      const f = (i: number) => 960 - 330 * Math.cos((TAU * i) / N) + 40 * Math.cos((TAU * 2 * i) / N);
      let soma = 0;
      for (let i = 0; i < N; i++) soma += f(i) / sr;
      const k = Math.round(soma) / soma;
      let ph = 0;
      let l1 = 0;
      // 300 amostras antes de valer: o filtro já entra no lugar
      for (let i = -300; i < N; i++) {
        if (i === 0) ph = 0;
        ph += (f(i) * k) / sr;
        const s = ph % 1;
        const x = Math.tanh(Math.sin(ph * TAU) * 2.4 + 0.3 * Math.sin(ph * TAU * 2)) + (s < 0.5 ? 0.12 : -0.12);
        l1 += (x - l1) * 0.42;
        if (i >= 0) o[i] = l1 * 0.8;
      }
      return o;
    },
    helicoptero() {
      // 17 batidas de pá por segundo, com o tapa do ar, e a turbina cantando por cima
      const dur = 2;
      const o = novo(dur + cola);
      for (let i = 0; i < 17 * (dur + cola); i++) {
        const t = i / 17;
        const a = i % 4 ? 0.85 : 1;
        baque(o, t, 112, 58, 0.022, a);
        sopro(o, t, 0.06, 430, 520, a * 2, (s) => Math.min(1, s / 0.004) * Math.exp(-s / 0.012));
      }
      sopro(o, 0, 3, 1300, 1700, 0.22, (s) => 0.6 + 0.4 * Math.cos(TAU * 17 * s));
      const e = emenda(o, dur);
      for (let i = 0; i < e.length; i++) {
        const s = i / sr;
        e[i] += Math.sin(TAU * 3180 * s) * 0.05 + Math.sin(TAU * 4710 * s) * 0.028;
      }
      return e;
    },
  };
  const LACO = /Arrasta|Tensiona|Raspa|hidraulico|chuvaVidro|pneuA|pneuC|vento|sirene|helicoptero/;
  return (nome, v) => {
    semente(nome.length * 131 + nome.charCodeAt(1) * 7 + v * 977 + 5);
    const o = F[nome](v);
    // todos saem com o mesmo pico; a força de cada um fica na tabela de toca.ts
    let p = 1e-6;
    for (let i = 0; i < o.length; i++) p = Math.max(p, Math.abs(o[i]));
    const g = 0.9 / p;
    const fim = LACO.test(nome) ? 0 : Math.min(o.length, Math.round(sr * 0.02));
    for (let i = 0; i < o.length; i++) o[i] *= g * (fim && i > o.length - fim ? (o.length - i) / fim : 1);
    return o;
  };
}
