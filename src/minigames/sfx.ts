/* ============================================================
 *  MINIJOGOS — sons próprios (sintetizados, sem arquivos).
 *  Usa o AudioContext único do app (barramento de efeitos:
 *  respeita o ajuste "Som" e o volume).
 * ============================================================ */
import { engine } from '../audio/engine';

type Wave = OscillatorType;
function tone(f: number, dur: number, o: { type?: Wave; vol?: number; to?: number; at?: number; attack?: number } = {}): void {
  const c = engine.ensure();
  if (!c || !engine.running) return;
  const t0 = c.currentTime + (o.at ?? 0);
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(f, t0);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
  const v = o.vol ?? 0.2;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(v, t0 + (o.attack ?? 0.008));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(engine.sfxIn);
  osc.start(t0);
  osc.stop(t0 + dur + 0.03);
}
function noise(dur: number, o: { vol?: number; hp?: number; lp?: number; at?: number } = {}): void {
  const c = engine.ensure();
  if (!c || !engine.running) return;
  const t0 = c.currentTime + (o.at ?? 0);
  const n = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = o.lp ? 'lowpass' : 'highpass';
  f.frequency.value = o.lp ?? o.hp ?? 1200;
  const g = c.createGain();
  g.gain.value = o.vol ?? 0.15;
  src.connect(f).connect(g).connect(engine.sfxIn);
  src.start(t0);
}
/** escala pentatônica alegre (dó maior) para sequências e acertos */
const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];

export const sfx = {
  unlock: (): void => engine.unlock(),
  /** toque em botão/peça */
  tap: (): void => tone(660, 0.07, { type: 'triangle', vol: 0.16, to: 520 }),
  /** pegar uma peça */
  pick: (): void => tone(440, 0.09, { type: 'triangle', vol: 0.16, to: 700 }),
  /** soltar/encaixar */
  drop: (): void => {
    tone(300, 0.1, { type: 'sine', vol: 0.22, to: 160 });
    noise(0.05, { vol: 0.08, lp: 900 });
  },
  /** clique mecânico (catraca, engrenagem, disco) */
  click: (): void => {
    noise(0.025, { vol: 0.16, hp: 2500 });
    tone(1500, 0.03, { type: 'square', vol: 0.05 });
  },
  /** nota i da escala (luzes, sequência) */
  note: (i: number, dur = 0.28): void => {
    const f = PENTA[((i % PENTA.length) + PENTA.length) % PENTA.length];
    tone(f, dur, { type: 'triangle', vol: 0.2 });
    tone(f * 2, dur * 0.6, { type: 'sine', vol: 0.05 });
  },
  /** passo certo */
  good: (): void => {
    tone(784, 0.1, { type: 'triangle', vol: 0.18 });
    tone(1175, 0.16, { type: 'triangle', vol: 0.18, at: 0.08 });
  },
  /** tentativa errada (suave, sem susto) */
  bad: (): void => {
    tone(220, 0.16, { type: 'sine', vol: 0.2, to: 150 });
    tone(233, 0.16, { type: 'sine', vol: 0.1, to: 160 });
  },
  /** arrastar/esfregar/água */
  swish: (): void => noise(0.09, { vol: 0.07, hp: 1800 }),
  /** destravou! */
  unlock2: (): void => {
    noise(0.04, { vol: 0.2, hp: 1800 });
    tone(180, 0.14, { type: 'square', vol: 0.1, to: 90, at: 0.03 });
  },
  /** vitória */
  win: (): void => {
    [0, 2, 4, 5, 7].forEach((n, i) => tone(PENTA[n], 0.22, { type: 'triangle', vol: 0.2, at: i * 0.085 }));
    tone(PENTA[7] * 1.5, 0.5, { type: 'sine', vol: 0.12, at: 0.42 });
    noise(0.3, { vol: 0.05, hp: 5000, at: 0.4 });
  },
};
export type Sfx = typeof sfx;
