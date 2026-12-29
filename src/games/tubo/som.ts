/* Água correndo no tubo: ruído filtrado que sobe com a velocidade e chia mais quando o Bloop gira. Um laço só, sem criar nada por quadro. */
import { audio } from '../../core/audio';

export class SomDaAgua {
  private src: AudioBufferSourceNode | null = null;
  private g: GainNode | null = null;
  private f: BiquadFilterNode | null = null;
  private v = 0;
  private quando = 0;

  liga(): void {
    if (this.src) return;
    const o = audio.fxOut();
    if (!o) return;
    const { ctx } = o;
    const n = Math.floor(ctx.sampleRate * 2);
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0);
    let r = 0;
    for (let i = 0; i < n; i++) {
      r = r * 0.86 + (Math.random() * 2 - 1) * 0.14;
      d[i] = r * 2.2;
    }
    // emenda do laço sem estalo
    const m = 2048;
    for (let i = 0; i < m; i++) d[n - m + i] = d[n - m + i] * (1 - i / m) + d[i] * (i / m);
    const s = (this.src = ctx.createBufferSource());
    s.buffer = b;
    s.loop = true;
    s.loopStart = m / ctx.sampleRate;
    this.f = ctx.createBiquadFilter();
    this.f.type = 'bandpass';
    this.f.frequency.value = 500;
    this.f.Q.value = 0.5;
    this.g = ctx.createGain();
    this.g.gain.value = 0;
    s.connect(this.f).connect(this.g).connect(o.out);
    s.start();
  }
  /** velocidade 0..1 e giro 0..1 */
  nivel(v: number, giro: number): void {
    this.v = v;
    if (!this.g || !this.f) return;
    const c = this.g.context;
    if (v > 0 && c.currentTime - this.quando < 0.06) return; // no máximo ~16 ajustes por segundo
    this.quando = c.currentTime;
    this.g.gain.setTargetAtTime(this.v * (0.05 + giro * 0.05), c.currentTime, 0.09);
    this.f.frequency.setTargetAtTime(380 + v * 900 + giro * 700, c.currentTime, 0.09);
  }
  desliga(): void {
    try {
      this.src?.stop();
    } catch {
      /* já parou */
    }
    this.src?.disconnect();
    this.g?.disconnect();
    this.src = this.g = this.f = null;
  }
}
