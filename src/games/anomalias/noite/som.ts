/* ============================================================
 *  NOITE — SOM: tudo sintetizado e no lugar certo do espaço (fone de ouvido vale a pena).
 *  Passo que não é seu, respiração, porta que bate longe, rádio chiando, gota, lâmpada zumbindo.
 *  Som atrás de parede fica abafado (`occ`). Quem não ouve vê a legenda (`onCap`).
 * ============================================================ */
import * as THREE from 'three';
import { audio } from '../../../core/audio';

type A = AudioContext;
interface Bus {
  ctx: A;
  dry: GainNode;
  rev: AudioNode;
}
let NOISE: AudioBuffer | null = null;
function noise(c: A): AudioBuffer {
  if (NOISE && NOISE.sampleRate === c.sampleRate) return NOISE;
  const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = b.getChannelData(0);
  let l = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    l = l * 0.96 + w * 0.04;
    d[i] = w * 0.55 + l * 2.2;
  }
  return (NOISE = b);
}

export class Som {
  /** 0 = Medinho (sem susto repentino, tudo mais baixo) … 1 = Medão */
  scare = 1;
  /** tapado por parede? 0..1 */
  occ: (x: number, y: number, z: number) => number = () => 0;
  private b: Bus | null = null;
  private live = new Set<AudioScheduledSourceNode>();
  private drone: { g: GainNode; f: BiquadFilterNode; hi: GainNode; stop: () => void } | null = null;
  private loops: { p: THREE.Vector3; lp: BiquadFilterNode; g: GainNode; v: number; stop: () => void }[] = [];
  private fwd = new THREE.Vector3();
  private get bus(): Bus | null {
    const f = audio.fxOut();
    if (!f) {
      this.silence();
      return null;
    }
    if (this.b?.ctx === f.ctx) return this.b;
    const dry = f.ctx.createGain();
    dry.gain.value = 1;
    dry.connect(f.out);
    return (this.b = { ctx: f.ctx, dry, rev: f.rev });
  }
  listen(cam: THREE.Camera): void {
    const b = this.b;
    if (!b) return;
    const l = b.ctx.listener,
      p = cam.position,
      t = b.ctx.currentTime;
    cam.getWorldDirection(this.fwd);
    if (l.positionX) {
      l.positionX.setTargetAtTime(p.x, t, 0.02);
      l.positionY.setTargetAtTime(p.y, t, 0.02);
      l.positionZ.setTargetAtTime(p.z, t, 0.02);
      l.forwardX.setTargetAtTime(this.fwd.x, t, 0.02);
      l.forwardY.setTargetAtTime(this.fwd.y, t, 0.02);
      l.forwardZ.setTargetAtTime(this.fwd.z, t, 0.02);
      l.upY.value = 1;
      l.upZ.value = 0;
    } else {
      l.setPosition(p.x, p.y, p.z);
      l.setOrientation(this.fwd.x, this.fwd.y, this.fwd.z, 0, 1, 0);
    }
    for (const q of this.loops) {
      const o = this.occ(q.p.x, q.p.y, q.p.z);
      q.lp.frequency.setTargetAtTime(o > 0.5 ? 420 : 6000, t, 0.2);
      q.g.gain.setTargetAtTime(q.v * (o > 0.5 ? 0.45 : 1), t, 0.2);
    }
  }
  /** saída num ponto do mundo (ou na cabeça do jogador) */
  private at(p: THREE.Vector3 | null, vol: number, rev = 0.35): { i: AudioNode; lp?: BiquadFilterNode; g: GainNode } | null {
    const b = this.bus;
    if (!b) return null;
    const g = b.ctx.createGain();
    g.gain.value = vol;
    const r = b.ctx.createGain();
    r.gain.value = rev;
    r.connect(b.rev);
    if (!p) {
      g.connect(b.dry);
      g.connect(r);
      return { i: g, g };
    }
    const o = this.occ(p.x, p.y, p.z);
    const lp = b.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = o > 0.5 ? 480 : 9000;
    const n = b.ctx.createPanner();
    n.panningModel = 'HRTF';
    n.distanceModel = 'inverse';
    n.refDistance = 1.6;
    n.rolloffFactor = 0.9;
    n.positionX ? ((n.positionX.value = p.x), (n.positionY.value = p.y), (n.positionZ.value = p.z)) : n.setPosition(p.x, p.y, p.z);
    lp.connect(g);
    g.connect(n);
    n.connect(b.dry);
    n.connect(r);
    return { i: lp, lp, g };
  }
  private env(g: AudioParam, t: number, a: number, pk: number, d: number): void {
    g.setValueAtTime(0.0001, t);
    g.linearRampToValueAtTime(pk, t + a);
    g.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  private run(s: AudioScheduledSourceNode, t: number, d: number): void {
    this.live.add(s);
    s.onended = () => this.live.delete(s);
    s.start(t);
    s.stop(t + d);
  }
  private nz(out: AudioNode, t: number, d: number, type: BiquadFilterType, f: number, q: number, pk: number, a = 0.004, f2 = f): void {
    const c = this.b!.ctx;
    const s = c.createBufferSource();
    s.buffer = noise(c);
    s.loop = true;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const fl = c.createBiquadFilter();
    fl.type = type;
    fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t);
    fl.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + a + d);
    const g = c.createGain();
    this.env(g.gain, t, a, pk, d);
    s.connect(fl).connect(g).connect(out);
    this.run(s, t, a + d + 0.05);
  }
  private tone(out: AudioNode, t: number, d: number, f: number, pk: number, o: { a?: number; f2?: number; type?: OscillatorType; det?: number } = {}): void {
    const c = this.b!.ctx;
    const s = c.createOscillator();
    s.type = o.type ?? 'sine';
    s.frequency.setValueAtTime(f, t);
    if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + (o.a ?? 0.005) + d);
    if (o.det) s.detune.value = o.det;
    const g = c.createGain();
    this.env(g.gain, t, o.a ?? 0.005, pk, d);
    s.connect(g).connect(out);
    this.run(s, t, (o.a ?? 0.005) + d + 0.05);
  }
  private now(d = 0): number {
    return this.b!.ctx.currentTime + 0.01 + d;
  }

  /* ---------------- o lugar ---------------- */
  /** zumbido grave do prédio; `setTension` fecha/abre a camada aguda */
  start(radio: THREE.Vector3, drip: THREE.Vector3): void {
    const b = this.bus;
    if (!b || this.drone) return;
    const c = b.ctx,
      g = c.createGain(),
      f = c.createBiquadFilter(),
      hi = c.createGain();
    f.type = 'lowpass';
    f.frequency.value = 150;
    g.gain.value = 0;
    g.gain.setTargetAtTime(0.16, c.currentTime, 1.5);
    hi.gain.value = 0;
    const src: AudioScheduledSourceNode[] = [];
    for (const [fr, v] of [[41, 0.5], [41.4, 0.5], [61.8, 0.24]] as const) {
      const o = c.createOscillator(),
        q = c.createGain();
      o.type = 'sawtooth';
      o.frequency.value = fr;
      q.gain.value = v;
      o.connect(q).connect(f);
      src.push(o);
    }
    const n = c.createBufferSource();
    n.buffer = noise(c);
    n.loop = true;
    n.playbackRate.value = 0.25;
    const nf = c.createBiquadFilter();
    nf.type = 'lowpass';
    nf.frequency.value = 230;
    n.connect(nf).connect(g);
    src.push(n);
    for (const fr of [622, 659.5]) {
      const o = c.createOscillator();
      o.frequency.value = fr;
      const l = c.createOscillator(),
        lg = c.createGain();
      l.frequency.value = 0.13 + Math.random() * 0.1;
      lg.gain.value = 6;
      l.connect(lg).connect(o.frequency);
      o.connect(hi);
      src.push(o, l);
    }
    f.connect(g).connect(b.dry);
    hi.connect(b.dry);
    src.forEach((s) => s.start());
    this.drone = { g, f, hi, stop: () => src.forEach((s) => s.stop()) };
    this.loop(radio, 0.05, (o) => {
      const s = c.createBufferSource();
      s.buffer = noise(c);
      s.loop = true;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1900;
      bp.Q.value = 0.8;
      const am = c.createGain(),
        l = c.createOscillator(),
        lg = c.createGain();
      l.type = 'triangle';
      l.frequency.value = 0.37;
      lg.gain.value = 0.5;
      am.gain.value = 0.5;
      l.connect(lg).connect(am.gain);
      s.connect(bp).connect(am).connect(o);
      return [s, l];
    });
    this.dripAt = drip;
  }
  private dripAt: THREE.Vector3 | null = null;
  private dripT = 2;
  private loop(p: THREE.Vector3, v: number, mk: (o: AudioNode) => AudioScheduledSourceNode[]): void {
    const q = this.at(p, v, 0.2);
    if (!q) return;
    const s = mk(q.i);
    s.forEach((x) => x.start());
    this.loops.push({ p, lp: q.lp!, g: q.g, v, stop: () => s.forEach((x) => x.stop()) });
  }
  tick(dt: number): void {
    if (this.dripAt && (this.dripT -= dt) < 0) {
      this.dripT = 1.6 + Math.random() * 3.5;
      const o = this.at(this.dripAt, 0.3, 0.7);
      if (o) this.tone(o.i, this.now(), 0.07, 1250 + Math.random() * 500, 0.5, { f2: 700 });
    }
  }
  /** 0 calmo … 1 tem coisa perto */
  tension(k: number): void {
    const d = this.drone,
      b = this.b;
    if (!d || !b) return;
    const t = b.ctx.currentTime;
    d.f.frequency.setTargetAtTime(140 + k * 420, t, 0.7);
    d.g.gain.setTargetAtTime(0.13 + k * 0.17, t, 0.7);
    d.hi.gain.setTargetAtTime(k > 0.35 ? (k - 0.35) * 0.016 * (0.3 + this.scare * 0.7) : 0, t, 1.2);
  }
  quiet(on: boolean): void {
    const d = this.drone,
      b = this.b;
    if (d && b) d.g.gain.setTargetAtTime(on ? 0.015 : 0.16, b.ctx.currentTime, 0.4);
  }

  /* ---------------- você ---------------- */
  step(wet = false): void {
    const o = this.at(null, 0.17, 0.3);
    if (!o) return;
    const t = this.now();
    this.nz(o.i, t, 0.07, 'lowpass', 620, 0.6, 0.7, 0.003, 220);
    this.nz(o.i, t + 0.035, 0.05, 'bandpass', wet ? 2600 : 1500, 1.4, wet ? 0.5 : 0.16);
  }
  click(): void {
    const o = this.at(null, 0.35, 0.1);
    if (!o) return;
    this.nz(o.i, this.now(), 0.018, 'highpass', 2400, 0.7, 0.8, 0.001);
    this.nz(o.i, this.now(0.045), 0.014, 'highpass', 3400, 0.7, 0.45, 0.001);
  }
  shutter(ok: boolean): void {
    const o = this.at(null, 0.55, 0.4);
    if (!o) return;
    const t = this.now();
    this.nz(o.i, t, 0.03, 'highpass', 1800, 0.7, 0.9, 0.001);
    this.nz(o.i, t + 0.07, 0.035, 'highpass', 1200, 0.7, 0.7, 0.001);
    this.nz(o.i, t, 0.32, 'bandpass', 700, 0.5, 0.35, 0.002, 160);
    this.tone(o.i, t + 0.12, 1.1, 2400, 0.018, { a: 0.4, f2: 7200 });
    if (ok) [523, 784, 1046].forEach((f, i) => this.tone(o.i, t + 0.28 + i * 0.09, 0.55, f, 0.13, { type: 'triangle' }));
    else this.tone(o.i, t + 0.24, 0.22, 170, 0.22, { f2: 110, type: 'triangle' });
  }
  empty(): void {
    const o = this.at(null, 0.4, 0.1);
    if (o) this.nz(o.i, this.now(), 0.02, 'bandpass', 900, 2, 0.8, 0.001);
  }
  heart(k: number): void {
    const o = this.at(null, 0.3 + k * 0.45, 0.05);
    if (!o) return;
    this.tone(o.i, this.now(), 0.13, 62, 0.8, { f2: 38 });
    this.tone(o.i, this.now(0.17), 0.12, 54, 0.5, { f2: 34 });
  }

  /* ---------------- o que não é você ---------------- */
  /** passo pesado e seco, sozinho no corredor */
  foot(p: THREE.Vector3, v = 0.8): void {
    const o = this.at(p, v, 0.8);
    if (!o) return;
    const t = this.now();
    this.nz(o.i, t, 0.11, 'lowpass', 340, 0.8, 1, 0.003, 90);
    this.tone(o.i, t, 0.1, 84, 0.6, { f2: 48 });
    this.nz(o.i, t + 0.06, 0.09, 'bandpass', 2100, 3, 0.07);
  }
  breath(p: THREE.Vector3, v = 0.5): void {
    const o = this.at(p, v, 0.25);
    if (!o) return;
    const t = this.now();
    this.nz(o.i, t, 0.55, 'bandpass', 620, 1.1, 0.32, 0.5, 1150);
    this.nz(o.i, t + 1.15, 0.9, 'bandpass', 980, 1.0, 0.34, 0.35, 420);
  }
  knock(p: THREE.Vector3, n = 3): void {
    const o = this.at(p, 0.95, 0.7);
    if (!o) return;
    for (let i = 0; i < n; i++) {
      const t = this.now(i * 0.42 + (i === n - 1 ? 0.12 : 0));
      this.nz(o.i, t, 0.05, 'lowpass', 900, 1.2, 0.9, 0.001, 260);
      this.tone(o.i, t, 0.12, 150, 0.7, { f2: 96 });
    }
  }
  slam(p: THREE.Vector3, v = 1): void {
    const o = this.at(p, v, 1);
    if (!o) return;
    const t = this.now();
    this.nz(o.i, t, 0.35, 'lowpass', 1100, 0.7, 1, 0.002, 80);
    this.tone(o.i, t, 0.42, 78, 0.9, { f2: 34 });
    this.nz(o.i, t + 0.05, 0.25, 'bandpass', 2600, 6, 0.09);
  }
  creak(p: THREE.Vector3, v = 0.5): void {
    const o = this.at(p, v, 0.6);
    if (!o) return;
    const t = this.now();
    for (let i = 0; i < 11; i++) this.tone(o.i, t + i * 0.055 + Math.random() * 0.02, 0.05, 260 + Math.sin(i * 0.7) * 90 + i * 12, 0.14, { type: 'sawtooth' });
  }
  lamp(p: THREE.Vector3, off = true): void {
    const o = this.at(p, 0.7, 0.8);
    if (!o) return;
    const t = this.now();
    this.nz(o.i, t, 0.04, 'bandpass', 1400, 1, 1, 0.001, 500);
    this.tone(o.i, t, off ? 0.4 : 0.7, 120, 0.12, { type: 'square', f2: off ? 60 : 121 });
  }
  buzz(p: THREE.Vector3): void {
    const o = this.at(p, 0.22, 0.4);
    if (o) this.tone(o.i, this.now(), 0.12, 120, 0.4, { type: 'sawtooth' });
  }
  /** arrasto longo no forro/parede */
  drag(p: THREE.Vector3): void {
    const o = this.at(p, 0.6, 0.8);
    if (o) this.nz(o.i, this.now(), 1.3, 'bandpass', 420, 2.2, 0.6, 0.5, 190);
  }
  whisper(p: THREE.Vector3): void {
    const o = this.at(p, 0.55, 0.5);
    if (!o) return;
    for (let i = 0; i < 7; i++) this.nz(o.i, this.now(i * 0.13 + Math.random() * 0.05), 0.08, 'bandpass', 1500 + Math.random() * 2600, 3, 0.35, 0.03);
  }
  flutter(p: THREE.Vector3): void {
    const o = this.at(p, 0.6, 0.4);
    if (!o) return;
    for (let i = 0; i < 6; i++) this.nz(o.i, this.now(i * 0.062), 0.035, 'lowpass', 900, 0.8, 0.5, 0.008, 300);
  }
  /** susto: preparado (o silêncio veio antes). Medinho recebe só um sopro grave */
  sting(k = 1): void {
    const s = this.scare;
    const o = this.at(null, s <= 0 ? 0.22 : 0.42 + 0.33 * s * k, 0.8);
    if (!o) return;
    const t = this.now();
    this.tone(o.i, t, 1.6, 55, 0.8, { f2: 30, a: s <= 0 ? 0.4 : 0.01 });
    if (s <= 0) return;
    for (const f of [311, 330, 466, 494, 740]) this.tone(o.i, t, 1.3, f, 0.09, { type: 'sawtooth', a: 0.03, f2: f * 0.94 });
    this.nz(o.i, t, 0.9, 'bandpass', 1700, 0.8, 0.5, 0.01, 260);
  }
  /** caixinha de música: a hora passou, pode respirar */
  musicbox(): void {
    const o = this.at(null, 0.2, 0.9);
    if (!o) return;
    [[0, 784], [0.3, 659], [0.6, 523], [1.2, 587], [1.5, 659], [1.8, 784], [2.4, 1046], [3.2, 784], [3.5, 659], [3.8, 587], [4.4, 523]].forEach(([d, f]) => {
      this.tone(o.i, this.now(d), 1.1, f, 0.32, { type: 'sine' });
      this.tone(o.i, this.now(d), 0.35, f * 4.02, 0.05);
    });
  }
  thunder(v = 0.5): void {
    const o = this.at(null, v, 1);
    if (!o) return;
    const t = this.now(0.5 + Math.random() * 0.8);
    this.nz(o.i, t, 2.8, 'lowpass', 260, 0.6, 1, 0.12, 45);
    this.nz(o.i, t + 0.5, 2.2, 'lowpass', 150, 0.6, 0.7, 0.3, 40);
  }
  bell(n = 1): void {
    const o = this.at(null, 0.24, 1);
    if (!o) return;
    for (let i = 0; i < n; i++) for (const [f, v] of [[220, 0.5], [331, 0.25], [553, 0.16]] as const) this.tone(o.i, this.now(i * 1.1), 2.2, f, v);
  }
  silence(): void {
    this.drone?.stop();
    this.drone = null;
    this.loops.forEach((l) => l.stop());
    this.loops = [];
    this.dripAt = null;
    for (const s of this.live)
      try {
        s.stop();
      } catch {
        /* já parou */
      }
    this.live.clear();
  }
  dispose(): void {
    this.silence();
    this.b?.dry.disconnect();
    this.b = null;
  }
}
