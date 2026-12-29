/* OURO TRUCK — motor barato: o mesmo nucleo.ts tocado uma vez para um laço curto. Custa uma fonte e um filtro por
 * veículo. Serve ao trânsito, aos amigos do comboio e ao aparelho que não tem AudioWorklet. */
import { type Motor, nucleo } from './nucleo';

/** laço de `voltas` ciclos inteiros naquele giro, com a ponta emendada no começo */
export function laco(c: BaseAudioContext, m: Motor, rpm: number, carga: number, voltas = 28): AudioBuffer {
  const sr = 32000;
  const n = nucleo(sr, m, Math.round(rpm));
  n.pronto(rpm);
  const N = Math.round((voltas * 120 * sr) / rpm);
  const fade = Math.round((2 * 120 * sr) / rpm);
  const aq = sr;
  const x = new Float32Array(N + fade);
  const b = [0, 1, 2].map(() => new Float32Array(128));
  const k = { rpm, gas: carga, carga, freio: 0, liga: 2, vel: 0 };
  for (let i = -aq; i < N + fade; i += 128) {
    n.roda(k, b[0], b[1], b[2], 128);
    for (let j = 0; j < 128; j++) {
      const q = i + j;
      if (q >= 0 && q < x.length) x[q] = b[0][j] + b[1][j] * 0.8 + b[2][j] * 0.8;
    }
  }
  for (let i = 0; i < fade; i++) {
    const a = i / fade;
    x[i] = x[i] * Math.sqrt(a) + x[N + i] * Math.sqrt(1 - a);
  }
  const buf = c.createBuffer(1, N, sr);
  buf.getChannelData(0).set(x.subarray(0, N));
  return buf;
}
