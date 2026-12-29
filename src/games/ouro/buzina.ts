/* OURO TRUCK — sons curtos da estrada feitos na hora: buzina de carro ou de caminhão e o chiado do rádio. */
import { audio } from '../../core/audio';

/** buzina de quem está a `d` metros: carro em dois tons agudos, caminhão e ônibus graves; `brava` = longa */
export function buzina(d: number, brava: boolean, grave: boolean): void {
  const f = audio.fxOut();
  if (!f || d > 260) return;
  const { ctx } = f;
  const g = ctx.createGain();
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = Math.max(700, 3200 - d * 12);
  g.connect(lp).connect(f.out);
  const vol = 0.11 / (1 + d / 28);
  const n = ctx.currentTime;
  const toques: [number, number][] = brava ? [[0, 0.95]] : [[0, 0.16], [0.26, 0.34]];
  g.gain.setValueAtTime(0, n);
  for (const [a, l] of toques) {
    g.gain.setTargetAtTime(vol, n + a, 0.012);
    g.gain.setTargetAtTime(0, n + a + l, 0.03);
  }
  const fim = n + (brava ? 1.3 : 0.9);
  for (const h of grave ? [196, 247] : [412, 518]) {
    const o = ctx.createOscillator();
    o.type = grave ? 'sawtooth' : 'square';
    // quem vem de frente baixa o tom ao passar
    o.frequency.setValueAtTime(h * 1.03, n);
    o.frequency.linearRampToValueAtTime(h * (brava ? 0.93 : 1), fim);
    o.connect(g);
    o.start(n);
    o.stop(fim);
  }
}
/** rádio: clique, chiado com voz embolada por `seg` segundos e o bipe do fim */
export function chiado(seg: number): void {
  const f = audio.fxOut();
  if (!f) return;
  const { ctx } = f;
  const n = ctx.currentTime;
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seg), ctx.sampleRate);
  const x = buf.getChannelData(0);
  let r = 1;
  let y = 0;
  for (let i = 0; i < x.length; i++) {
    r = (r * 16807) % 2147483647;
    const t = i / ctx.sampleRate;
    const fala = Math.max(0, Math.sin(t * 21) * 0.6 + Math.sin(t * 8.3 + 1) * 0.6);
    y += ((r / 1073741823 - 1) * (0.25 + 0.5 * fala) - y) * 0.5;
    // voz: zumbido cortado em sílabas, sem palavra nenhuma
    x[i] = y * 0.6 + Math.sign(Math.sin(t * 6.283 * (118 + 22 * Math.sin(t * 5)))) * fala * 0.22;
  }
  const s = ctx.createBufferSource();
  s.buffer = buf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1500;
  bp.Q.value = 1.1;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.16, n);
  g.gain.setValueAtTime(0, n + seg - 0.02);
  s.connect(bp).connect(g).connect(f.out);
  s.start(n + 0.05);
  const o = ctx.createOscillator();
  const og = ctx.createGain();
  og.gain.setValueAtTime(0, n);
  og.gain.setValueAtTime(0.04, n + seg);
  og.gain.setValueAtTime(0, n + seg + 0.12);
  o.frequency.value = 1180;
  o.connect(og).connect(f.out);
  o.start(n);
  o.stop(n + seg + 0.2);
}
