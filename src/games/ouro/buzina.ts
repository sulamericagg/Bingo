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
/** trovão de um raio a `d` metros: chega d/340 s depois do clarão; longe é só um ronco grave */
export function trovao(d: number): void {
  const f = audio.fxOut();
  if (!f) return;
  const { ctx } = f;
  const n = ctx.currentTime + d / 340;
  const dur = 2.6 + d / 1500;
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
  const x = buf.getChannelData(0);
  let y = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / ctx.sampleRate;
    y += (Math.random() * 2 - 1 - y) * 0.09;
    x[i] = y * Math.min(1, t / 0.12) * Math.exp(-t * (1.9 - d / 5000)) * (0.65 + 0.35 * Math.sin(t * 9 + Math.sin(t * 5.3) * 2));
  }
  const s = ctx.createBufferSource();
  s.buffer = buf;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = Math.max(110, 620 - d * 0.13);
  const g = ctx.createGain();
  g.gain.value = 1.1 / (1 + d / 1400);
  s.connect(lp).connect(g).connect(f.out);
  s.start(n);
}
let som: { chuva: GainNode; vento: GainNode; lp: BiquadFilterNode; para(): void } | null = null;
/** chuva e vento contínuos (0..1 cada); `dentro` = cabine fechada abafa. Tudo zero desliga */
export function tempo(chuva: number, vento: number, dentro: number): void {
  if (chuva < 0.02 && vento < 0.02) return void (som?.para(), (som = null));
  const f = audio.fxOut();
  if (!f) return void (som?.para(), (som = null));
  const { ctx } = f;
  if (!som) {
    const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const x = buf.getChannelData(0);
    for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1;
    // emenda do laço sem estalo
    for (let i = 0; i < 2000; i++) x[x.length - 2000 + i] = x[x.length - 2000 + i] * (1 - i / 2000) + x[i] * (i / 2000);
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    const bv = ctx.createBiquadFilter();
    bv.type = 'bandpass';
    bv.frequency.value = 240;
    bv.Q.value = 1.4;
    const a = ctx.createGain();
    const b = ctx.createGain();
    a.gain.value = b.gain.value = 0;
    s.connect(lp).connect(a).connect(f.out);
    s.connect(bv).connect(b).connect(f.out);
    s.start();
    som = { chuva: a, vento: b, lp, para: () => (s.stop(), a.disconnect(), b.disconnect()) };
  }
  const n = ctx.currentTime;
  som.chuva.gain.setTargetAtTime(0.05 * chuva * (1 - 0.35 * dentro), n, 0.4);
  som.lp.frequency.setTargetAtTime(5200 - 3600 * dentro, n, 0.3);
  som.vento.gain.setTargetAtTime(0.2 * vento * (1 - 0.4 * dentro), n, 0.5);
}
