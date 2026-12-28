/* ============================================================
 *  GARIMPO BRUTO — SOM DA ESCAVADEIRA (próprio, sintetizado).
 *  Bomba hidráulica (gemido que sobe com a velocidade das articulações e "afunda" quando a
 *  caçamba faz força na terra) + chiado de óleo. Sai pela saída de efeitos do app (respeita "Som").
 * ============================================================ */
import { audio } from '../../../core/audio';

export class ExcSound {
  private osc: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private lp: BiquadFilterNode | null = null;
  private gain: GainNode | null = null;
  private hiss: AudioBufferSourceNode | null = null;
  private hissG: GainNode | null = null;
  private ctx: AudioContext | null = null;
  private lvl = 0;
  /** nível atual 0..1 (testes) */
  get level(): number {
    return this.lvl;
  }
  get running(): boolean {
    return !!this.osc;
  }
  private start(): boolean {
    const o = audio.fxOut();
    if (!o) return false;
    const c = o.ctx;
    this.ctx = c;
    const g = c.createGain();
    g.gain.value = 0;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    lp.Q.value = 2.2;
    const a = c.createOscillator();
    a.type = 'sawtooth';
    a.frequency.value = 86;
    const b = c.createOscillator();
    b.type = 'square';
    b.frequency.value = 173;
    const bg = c.createGain();
    bg.gain.value = 0.25;
    a.connect(lp);
    b.connect(bg).connect(lp);
    lp.connect(g).connect(o.out);
    // chiado do óleo: ruído filtrado
    const len = c.sampleRate;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const n = c.createBufferSource();
    n.buffer = buf;
    n.loop = true;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600;
    bp.Q.value = 0.9;
    const hg = c.createGain();
    hg.gain.value = 0;
    n.connect(bp).connect(hg).connect(o.out);
    a.start();
    b.start();
    n.start();
    this.osc = a;
    this.osc2 = b;
    this.lp = lp;
    this.gain = g;
    this.hiss = n;
    this.hissG = hg;
    return true;
  }
  /** hyd = quanto as articulações se mexem (0..1); strain = força na terra (0..1) */
  set(hyd: number, strain: number): void {
    if (!this.osc) {
      if (hyd < 0.02 || !this.start()) return;
    }
    if (!audio.fxOut()) return this.stop();
    const c = this.ctx!;
    const t = c.currentTime;
    this.lvl += (hyd - this.lvl) * 0.2;
    const f = 82 + this.lvl * 70 - strain * 26;
    this.osc!.frequency.setTargetAtTime(f, t, 0.06);
    this.osc2!.frequency.setTargetAtTime(f * 2.01, t, 0.06);
    this.lp!.frequency.setTargetAtTime(420 + this.lvl * 500 - strain * 160, t, 0.08);
    this.gain!.gain.setTargetAtTime(Math.min(0.16, this.lvl * 0.14 + strain * 0.05), t, 0.07);
    this.hissG!.gain.setTargetAtTime(this.lvl * 0.035, t, 0.05);
  }
  stop(): void {
    if (!this.osc) return;
    const t = this.ctx!.currentTime;
    try {
      this.gain!.gain.setTargetAtTime(0, t, 0.05);
      this.hissG!.gain.setTargetAtTime(0, t, 0.05);
      this.osc.stop(t + 0.3);
      this.osc2!.stop(t + 0.3);
      this.hiss!.stop(t + 0.3);
    } catch {
      /* já parado */
    }
    this.osc = this.osc2 = null;
    this.hiss = null;
    this.lvl = 0;
  }
}
