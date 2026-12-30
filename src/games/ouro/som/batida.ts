/* BATIDA — pancada em camadas feita na hora: baque grave, lataria amassando, chapa ressoando, cacos de vidro e o
 * resto que cai. `k` 0..1 = força. Provisório até entrar a gravação de verdade (docs/DONO-LOTE-3.md, T122). */
import { engine } from '../../../audio/engine';
import { toca } from './gravado';

let ruido: AudioBuffer | null = null;
export function batida(k: number): void {
  const c = engine.ensure();
  if (!c || c.state !== 'running') return;
  if (!ruido || ruido.sampleRate !== c.sampleRate) {
    ruido = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = ruido.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  // gravação de verdade; o que é feito na hora entra só por baixo, para o peso
  toca('batida', 0.45 + 0.55 * k, 1.05 - k * 0.2);
  if (k > 0.45) toca('lata', 0.6 * k);
  const t = c.currentTime + 0.005;
  const sai = c.createGain();
  sai.gain.value = (0.35 + 0.65 * k) * 0.35;
  sai.connect(engine.sfxIn);
  const sopro = (tipo: BiquadFilterType, f0: number, f1: number, q: number, at: number, dur: number, v: number): void => {
    const s = c.createBufferSource();
    s.buffer = ruido;
    const f = c.createBiquadFilter();
    const g = c.createGain();
    f.type = tipo;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t + at);
    f.frequency.exponentialRampToValueAtTime(f1, t + at + dur);
    g.gain.setValueAtTime(0.0001, t + at);
    g.gain.exponentialRampToValueAtTime(v, t + at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
    s.connect(f).connect(g).connect(sai);
    s.start(t + at, Math.random() * 1.2, dur + 0.05);
  };
  // baque no peito
  const o = c.createOscillator();
  const og = c.createGain();
  o.frequency.setValueAtTime(95, t);
  o.frequency.exponentialRampToValueAtTime(32, t + 0.28);
  og.gain.setValueAtTime(0.9, t);
  og.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
  o.connect(og).connect(sai);
  o.start(t);
  o.stop(t + 0.45);
  sopro('lowpass', 900, 120, 0.7, 0, 0.45, 0.95);
  // lataria: vários amassos curtos, cada vez mais fracos
  const n = 3 + Math.round(k * 7);
  for (let i = 0; i < n; i++) {
    const at = 0.02 + (i / n) ** 1.3 * (0.35 + k * 0.6) + Math.random() * 0.03;
    sopro('bandpass', 500 + Math.random() * 1400, 260 + Math.random() * 300, 2.2, at, 0.09 + Math.random() * 0.12, 0.7 * (1 - i / (n + 2)));
  }
  // chapa ressoando: tons que não combinam entre si, para não virar apito
  for (const f of [173, 291, 437, 688, 1013]) sopro('bandpass', f * (0.94 + Math.random() * 0.12), f * 0.93, 26, 0.01, 0.5 + k * 0.4, 0.8);
  if (k < 0.4) return;
  // vidro e pedaços caindo no chão
  for (let i = 0; i < 6 + k * 16; i++) sopro('bandpass', 3200 + Math.random() * 5200, 2800 + Math.random() * 3000, 14, 0.06 + Math.random() * (0.5 + k * 0.7), 0.04 + Math.random() * 0.08, 0.12 + Math.random() * 0.25);
}
