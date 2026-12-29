/* ============================================================
 *  GARIMPO BRUTO — SOM PRÓPRIO, todo sintetizado (nenhum arquivo).
 *  MOTOR: um ciclo inteiro de queima é desenhado num buffer (estouro de cada cilindro = pulso de
 *  escape amortecido + batida seca), em duas versões: solto e em carga. A rotação muda a velocidade
 *  do laço e a CARGA cruza uma versão com a outra, abre o filtro e chama a turbina. Por cima vão
 *  assobio da turbina, alívio de ar do freio, bipe de ré e corrente de esteira.
 *  HELICÓPTERO: batida das pás + apito da turbina. ÁGUA: chiado e ronco pela força e distância.
 *  Pancadas: terra, pedra, água, rachadura e desabamento.
 *  Sai pela saída de efeitos do app (respeita "Som").
 * ============================================================ */
import { audio } from '../../core/audio';

interface Spec {
  cyl: number;
  /** rotação (rpm) parado e no máximo */
  idle: number;
  max: number;
  /** ronco do escape (Hz) e quanto a batida seca aparece */
  body: number;
  clat: number;
  vol: number;
  turbo: number;
  air?: boolean;
  beep?: boolean;
  track?: boolean;
}
const SPEC: Record<string, Spec> = {
  pickup: { cyl: 4, idle: 820, max: 3900, body: 96, clat: 0.35, vol: 0.2, turbo: 0.35 },
  truck: { cyl: 6, idle: 620, max: 2150, body: 58, clat: 0.6, vol: 0.3, turbo: 0.9, air: true, beep: true },
  excavator: { cyl: 6, idle: 850, max: 2000, body: 70, clat: 0.7, vol: 0.25, turbo: 0.5, beep: true, track: true },
  dozer: { cyl: 6, idle: 740, max: 2050, body: 52, clat: 0.75, vol: 0.3, turbo: 0.6, beep: true, track: true },
};
const REF = 1000;
/* Motor de caminhão GRAVADO (domínio público, CC0; origem em docs/AUDIO.md): três laços num arquivo só.
 * lenta a 700 rpm, solta (sem acelerador) e puxando a 2100 rpm. [começo, duração, rpm da gravação] */
const REC_URL = new URL('./som/motor.mp3', import.meta.url).href;
const REC: [number, number, number][] = [[0.2, 4.0286, 700], [4.6286, 2.6, 2100], [7.6286, 2.6, 2100]];

let NOISE: AudioBuffer | null = null;
let BROWN: AudioBuffer | null = null;
function noise(c: BaseAudioContext): AudioBuffer {
  if (NOISE) return NOISE;
  const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return (NOISE = b);
}
function brown(c: BaseAudioContext): AudioBuffer {
  if (BROWN) return BROWN;
  const b = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
  const d = b.getChannelData(0);
  let l = 0;
  for (let i = 0; i < d.length; i++) {
    l = (l + (Math.random() * 2 - 1) * 0.03) / 1.02;
    d[i] = l * 3.2;
  }
  // emenda sem estalo
  const n = 2400;
  for (let i = 0; i < n; i++) d[i] = d[i] * (i / n) + d[d.length - n + i] * (1 - i / n);
  return (BROWN = b);
}

/** 4 ciclos de queima a 1000 rpm; load = versão em carga (mais grave, cheia e distorcida) */
function cycle(c: BaseAudioContext, s: Spec, load: boolean): AudioBuffer {
  const sr = c.sampleRate;
  const turns = 8;
  const n = Math.round((sr * 60 * turns) / REF);
  const b = c.createBuffer(1, n, sr);
  const d = b.getChannelData(0);
  const fires = (s.cyl / 2) * turns;
  let seed = 17 + s.cyl * 31 + (load ? 7 : 0);
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const per = Array.from({ length: s.cyl }, () => [0.82 + rnd() * 0.36, (rnd() - 0.5) * 0.05, 0.94 + rnd() * 0.12]);
  const gap = n / fires;
  for (let f = 0; f < fires; f++) {
    const [amp, off, tune] = per[f % s.cyl];
    const at = Math.round((f + off) * gap + n) % n;
    const a = amp * (0.93 + rnd() * 0.14);
    const len = Math.min(n - 1, Math.round(sr * (load ? 0.085 : 0.055)));
    const w1 = (6.28319 * s.body * tune * (load ? 0.86 : 1)) / sr;
    const w2 = (6.28319 * s.body * 2.37 * tune) / sr;
    const w3 = (6.28319 * s.body * 5.1) / sr;
    const k1 = 1 / (sr * (load ? 0.024 : 0.015));
    const k2 = 1 / (sr * 0.008);
    const kc = 1 / (sr * 0.0016);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const fade = 1 - i / len;
      const x = Math.sin(w1 * i) * Math.exp(-i * k1) * (load ? 1 : 0.7) + Math.sin(w2 * i + 0.6) * Math.exp(-i * k2) * (load ? 0.6 : 0.35) + Math.sin(w3 * i) * Math.exp(-i * k2 * 1.6) * 0.2;
      lp += ((rnd() * 2 - 1) - lp) * 0.55;
      const cl = lp * Math.exp(-i * kc) * s.clat * (load ? 0.5 : 0.75);
      d[(at + i) % n] += (x + cl) * a * fade;
    }
  }
  let pk = 0;
  for (let i = 0; i < n; i++) {
    d[i] = load ? Math.tanh(d[i] * 1.7) : Math.tanh(d[i] * 1.05);
    pk = Math.max(pk, Math.abs(d[i]));
  }
  for (let i = 0; i < n; i++) d[i] /= pk || 1;
  return b;
}

interface Run {
  kind: string;
  spec: Spec;
  nodes: AudioScheduledSourceNode[];
  soft: AudioBufferSourceNode;
  hard: AudioBufferSourceNode;
  gs: GainNode;
  gh: GainNode;
  lp: BiquadFilterNode;
  out: GainNode;
  tur: OscillatorNode;
  tg: GainNode;
  ig: GainNode;
  trk: GainNode;
  trf: BiquadFilterNode;
  /** gravação: lenta, solta, puxando */
  rec: { s: AudioBufferSourceNode; g: GainNode }[] | null;
  cab: BiquadFilterNode | null;
}
interface Rotor {
  nodes: AudioScheduledSourceNode[];
  out: GainNode;
  slap: AudioBufferSourceNode;
  lp: BiquadFilterNode;
  whine: OscillatorNode;
}

class Machinery {
  private run: Run | null = null;
  private rotor: Rotor | null = null;
  private bufs = new Map<string, [AudioBuffer, AudioBuffer]>();
  private rpm = 0;
  private load = 0;
  private boost = 0;
  private braking = 0;
  private beepT = 0;
  private tape: AudioBuffer | null = null;
  private asked = false;
  /** 0 = ouvindo de fora … 1 = dentro da cabine com os vidros fechados */
  inside = 0;
  /** freio-motor ligado: ronco grosso sem acelerador */
  jake = false;
  /** carrega a gravação do motor de caminhão (uma vez); sem ela, ou se falhar, fica a síntese */
  record(): void {
    const f = audio.fxOut();
    if (this.asked || !f) return;
    this.asked = true;
    void fetch(REC_URL)
      .then((r) => r.arrayBuffer())
      .then((b) => f.ctx.decodeAudioData(b))
      .then((b) => (this.tape = b))
      .catch(() => undefined);
  }
  private play(r: Run): void {
    const c = r.out.context as AudioContext;
    const cab = c.createBiquadFilter();
    cab.type = 'lowpass';
    cab.frequency.value = 6000;
    cab.connect(r.out);
    r.cab = cab;
    r.rec = REC.map(([at, len]) => {
      const s = c.createBufferSource();
      s.buffer = this.tape;
      s.loop = true;
      s.loopStart = at;
      s.loopEnd = at + len;
      const g = c.createGain();
      g.gain.value = 0;
      s.connect(g).connect(cab);
      s.start(0, at + Math.random() * len);
      r.nodes.push(s);
      return { s, g };
    });
  }
  /** última rotação em rpm (testes e painel) */
  get now(): { kind: string; rpm: number; load: number } {
    return { kind: this.run?.kind ?? (this.rotor ? 'heli' : ''), rpm: this.rpm, load: this.load };
  }

  private begin(kind: string, c: AudioContext, out: AudioNode): Run {
    const spec = SPEC[kind];
    let b = this.bufs.get(kind);
    if (!b) this.bufs.set(kind, (b = [cycle(c, spec, false), cycle(c, spec, true)]));
    const G = (v: number) => {
      const g = c.createGain();
      g.gain.value = v;
      return g;
    };
    const loop = (buf: AudioBuffer) => {
      const s = c.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      s.start();
      return s;
    };
    const o = G(0);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    lp.Q.value = 0.6;
    // peito grave do bloco
    const pk = c.createBiquadFilter();
    pk.type = 'peaking';
    pk.frequency.value = spec.body * 1.6;
    pk.Q.value = 0.9;
    pk.gain.value = 5;
    const gs = G(0.7);
    const gh = G(0);
    const soft = loop(b[0]);
    const hard = loop(b[1]);
    soft.connect(gs).connect(lp);
    hard.connect(gh).connect(lp);
    lp.connect(pk).connect(o).connect(out);
    const tur = c.createOscillator();
    tur.type = 'sine';
    tur.frequency.value = 2400;
    const tg = G(0);
    tur.connect(tg).connect(o);
    tur.start();
    // admissão: sopro que cresce com a carga
    const inn = loop(noise(c));
    const ib = c.createBiquadFilter();
    ib.type = 'bandpass';
    ib.frequency.value = 900;
    ib.Q.value = 0.6;
    const ig = G(0);
    inn.connect(ib).connect(ig).connect(o);
    // esteira / pneu no chão
    const tr = loop(brown(c));
    const trf = c.createBiquadFilter();
    trf.type = 'bandpass';
    trf.frequency.value = spec.track ? 620 : 240;
    trf.Q.value = spec.track ? 1.6 : 0.5;
    const trk = G(0);
    tr.connect(trf).connect(trk).connect(out);
    return { kind, spec, nodes: [soft, hard, tur, inn, tr], soft, hard, gs, gh, lp, out: o, tur, tg, ig, trk, trf, rec: null, cab: null };
  }
  private end(r: { nodes: AudioScheduledSourceNode[]; out: GainNode; trk?: GainNode }, t: number): void {
    r.out.gain.setTargetAtTime(0, t, 0.12);
    r.trk?.gain.setTargetAtTime(0, t, 0.08);
    for (const n of r.nodes)
      try {
        n.stop(t + 0.7);
      } catch {
        /* já parado */
      }
  }

  /**
   * por quadro. kind = máquina (null = nenhum motor), rpm e gas 0..1, load = força pedida 0..1
   * (subida, carga, terra na lâmina), v = m/s com sinal
   */
  set(dt: number, kind: string | null, rpm: number, gas: number, load: number, v: number): void {
    const f = audio.fxOut();
    if (!f) return this.stop();
    const c = f.ctx;
    const t = c.currentTime;
    if (kind === 'heli') return this.fly(dt, f, gas);
    if (this.rotor) {
      this.end(this.rotor, t);
      this.rotor = null;
    }
    if (!kind || !SPEC[kind]) {
      if (this.run) this.stop();
      return;
    }
    if (this.run && this.run.kind !== kind) this.stop();
    if (!this.run) {
      this.run = this.begin(kind, c, f.out);
      this.rpm = 0;
      this.crank(f);
    }
    const r = this.run;
    const S = r.spec;
    const want = S.idle + (S.max - S.idle) * Math.max(0, Math.min(1, rpm));
    // volante do motor: sobe rápido com acelerador, cai devagar; carga alta segura o giro
    this.rpm += (want - this.rpm) * Math.min(1, dt * (want > this.rpm ? 7 : 4));
    this.load += (Math.max(0, Math.min(1, load)) - this.load) * Math.min(1, dt * 6);
    this.boost += (this.load * (this.rpm / S.max) - this.boost) * Math.min(1, dt * 1.4);
    const k = this.rpm / REF;
    // marcha lenta irregular
    const wob = 1 + Math.sin(t * 7.3) * 0.006 * (1 - gas) + Math.sin(t * 3.1) * 0.004;
    r.soft.playbackRate.setTargetAtTime(k * wob, t, 0.03);
    r.hard.playbackRate.setTargetAtTime(k * wob, t, 0.03);
    r.gs.gain.setTargetAtTime(0.75 - this.load * 0.45, t, 0.06);
    r.gh.gain.setTargetAtTime(this.load * 0.95, t, 0.06);
    if (kind === 'truck' && this.tape && !r.rec) this.play(r);
    if (r.rec) {
      const [idle, off, on] = r.rec;
      // passa da marcha lenta para a rodagem entre 850 e 1250 rpm; o acelerador troca "solta" por "puxando"
      const m = Math.max(0, Math.min(1, (this.rpm - 850) / 400));
      const pull = Math.max(this.load, this.jake && gas < 0.05 ? 0.55 : 0);
      idle.g.gain.setTargetAtTime(Math.cos(m * 1.571) * (1.5 + this.load * 0.7), t, 0.06);
      off.g.gain.setTargetAtTime(Math.sin(m * 1.571) * Math.cos(pull * 1.571) * 0.9, t, 0.08);
      on.g.gain.setTargetAtTime(Math.sin(m * 1.571) * Math.sin(pull * 1.571) * 1.5, t, 0.08);
      r.rec.forEach((q, i) => q.s.playbackRate.setTargetAtTime((this.rpm / REC[i][2]) * wob, t, 0.03));
      r.cab!.frequency.setTargetAtTime(6500 - 5200 * this.inside, t, 0.15);
      r.gs.gain.setTargetAtTime(0, t, 0.1);
      r.gh.gain.setTargetAtTime(0, t, 0.1);
    }
    r.lp.frequency.setTargetAtTime(420 + (this.rpm / S.max) * 1500 + this.load * 1700, t, 0.07);
    r.out.gain.setTargetAtTime(S.vol * (0.5 + 0.28 * (this.rpm / S.max) + 0.32 * this.load), t, 0.08);
    r.tur.frequency.setTargetAtTime(1500 + 4600 * this.boost + this.rpm * 0.5, t, 0.12);
    r.tg.gain.setTargetAtTime(S.turbo * this.boost * 0.045, t, 0.12);
    r.ig.gain.setTargetAtTime(0.05 * this.load * (this.rpm / S.max), t, 0.08);
    const sp = Math.abs(v);
    r.trk.gain.setTargetAtTime(Math.min(0.14, sp * (S.track ? 0.075 : 0.011)), t, 0.1);
    r.trf.frequency.setTargetAtTime((S.track ? 520 : 180) + sp * (S.track ? 130 : 26), t, 0.1);
    if (S.track && sp > 0.15) {
      this.clank -= dt * sp * 3.4;
      if (this.clank <= 0) {
        this.clank = 1;
        hit(f, 'clank', 0.05 + sp * 0.02);
      }
    }
    // freio a ar: alívio quando solta
    if (S.air) {
      const b = gas < 0.05 && sp > 0.6 && this.lastV - sp > dt * 1.4;
      if (b) this.braking = Math.min(1, this.braking + dt);
      else if (this.braking > 0.25) {
        this.braking = 0;
        hit(f, 'air', 0.11);
      } else this.braking = 0;
    }
    this.lastV = sp;
    if (S.beep && v < -0.35) {
      this.beepT -= dt;
      if (this.beepT <= 0) {
        this.beepT = 0.95;
        hit(f, 'beep', 0.045);
      }
    } else this.beepT = 0;
  }
  private clank = 1;
  private lastV = 0;

  /** motor de arranque antes de pegar */
  private crank(f: { ctx: AudioContext; out: AudioNode }): void {
    const c = f.ctx;
    const t = c.currentTime;
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(70, t);
    o.frequency.linearRampToValueAtTime(118, t + 0.5);
    const am = c.createGain();
    am.gain.value = 0.5;
    const l = c.createOscillator();
    l.type = 'square';
    l.frequency.value = 9.5;
    const lg = c.createGain();
    lg.gain.value = 0.5;
    l.connect(lg).connect(am.gain);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 520;
    bp.Q.value = 0.8;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.13, t + 0.04);
    g.gain.setValueAtTime(0.13, t + 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);
    o.connect(am).connect(bp).connect(g).connect(f.out);
    o.start(t);
    l.start(t);
    o.stop(t + 0.65);
    l.stop(t + 0.65);
  }

  private fly(dt: number, f: { ctx: AudioContext; out: AudioNode }, gas: number): void {
    const c = f.ctx;
    const t = c.currentTime;
    if (this.run) this.stop();
    if (!this.rotor) {
      const n = Math.round(c.sampleRate / 5);
      const b = c.createBuffer(1, n * 2, c.sampleRate);
      const d = b.getChannelData(0);
      // duas pás: "tuf-tuf" com a segunda um pouco mais fraca
      for (let p = 0; p < 2; p++)
        for (let i = 0; i < n; i++) {
          const e = Math.exp(-i / (c.sampleRate * 0.028));
          d[p * n + i] = (Math.sin((6.283 * 62 * i) / c.sampleRate) * e + (Math.random() * 2 - 1) * 0.35 * Math.exp(-i / (c.sampleRate * 0.012)) + (Math.random() * 2 - 1) * 0.07) * (p ? 0.82 : 1);
        }
      const slap = c.createBufferSource();
      slap.buffer = b;
      slap.loop = true;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      const out = c.createGain();
      out.gain.value = 0;
      slap.connect(lp).connect(out).connect(f.out);
      const whine = c.createOscillator();
      whine.type = 'triangle';
      whine.frequency.value = 900;
      const wg = c.createGain();
      wg.gain.value = 0.035;
      whine.connect(wg).connect(out);
      slap.start();
      whine.start();
      this.rotor = { nodes: [slap, whine], out, slap, lp, whine };
      this.rpm = 0;
    }
    const r = this.rotor;
    this.rpm += (1 - this.rpm) * Math.min(1, dt * 0.9);
    this.load += (gas - this.load) * Math.min(1, dt * 3);
    r.slap.playbackRate.setTargetAtTime(0.35 + this.rpm * 0.85 + this.load * 0.08, t, 0.08);
    r.lp.frequency.setTargetAtTime(500 + this.rpm * 700 + this.load * 900, t, 0.1);
    r.whine.frequency.setTargetAtTime(500 + this.rpm * 1900 + this.load * 160, t, 0.1);
    r.out.gain.setTargetAtTime(0.3 * this.rpm * (0.75 + this.load * 0.35), t, 0.1);
  }

  stop(): void {
    const t = (this.run?.out ?? this.rotor?.out)?.context.currentTime ?? 0;
    if (this.run) this.end(this.run, t);
    if (this.rotor) this.end(this.rotor, t);
    this.run = this.rotor = null;
    this.rpm = this.load = this.boost = 0;
  }
}
/** o motor que o jogador está ouvindo (garimpo e estrada) */
export const motor = new Machinery();

/* ---------------- água: correnteza, queda e enchente ---------------- */
export class WaterSound {
  private src: AudioBufferSourceNode[] = [];
  private low: GainNode | null = null;
  private mid: GainNode | null = null;
  private hi: GainNode | null = null;
  private bp: BiquadFilterNode | null = null;
  private lv = [0, 0, 0];
  private ctx: AudioContext | null = null;
  get level(): number {
    return Math.max(...this.lv);
  }
  /** flow = correnteza por perto 0..1; roar = enchente 0..1 (ronco que treme) */
  set(dt: number, flow: number, roar: number): void {
    const f = audio.fxOut();
    if (!f) return this.stop();
    if (!this.low) {
      if (flow < 0.02 && roar < 0.02) return;
      const c = (this.ctx = f.ctx);
      const chain = (buf: AudioBuffer, type: BiquadFilterType, hz: number, q: number, rate: number): [GainNode, BiquadFilterNode] => {
        const s = c.createBufferSource();
        s.buffer = buf;
        s.loop = true;
        s.playbackRate.value = rate;
        const b = c.createBiquadFilter();
        b.type = type;
        b.frequency.value = hz;
        b.Q.value = q;
        const g = c.createGain();
        g.gain.value = 0;
        s.connect(b).connect(g).connect(f.out);
        s.start(0, Math.random());
        this.src.push(s);
        return [g, b];
      };
      [this.low] = chain(brown(c), 'lowpass', 130, 0.8, 0.8);
      [this.mid, this.bp] = chain(noise(c), 'bandpass', 620, 0.45, 0.7);
      [this.hi] = chain(noise(c), 'highpass', 2600, 0.3, 1);
    }
    const t = this.ctx!.currentTime;
    const a = Math.min(1, dt * 3);
    this.lv[0] += (roar - this.lv[0]) * a;
    this.lv[1] += (Math.max(flow * 0.55, roar) - this.lv[1]) * a;
    this.lv[2] += (Math.max(flow * 0.6, roar * 0.8) - this.lv[2]) * a;
    // o borbulho nunca fica parado
    const w = 0.85 + 0.15 * Math.sin(t * 5.1) * Math.sin(t * 2.3);
    this.low!.gain.setTargetAtTime(this.lv[0] * 0.95, t, 0.15);
    this.mid!.gain.setTargetAtTime(this.lv[1] * 0.17 * w, t, 0.1);
    this.hi!.gain.setTargetAtTime(this.lv[2] * 0.035 * w, t, 0.1);
    this.bp!.frequency.setTargetAtTime(700 - roar * 330 + Math.sin(t * 1.7) * 60, t, 0.2);
  }
  stop(): void {
    if (!this.low) return;
    const t = this.ctx!.currentTime;
    for (const g of [this.low, this.mid, this.hi]) g!.gain.setTargetAtTime(0, t, 0.08);
    for (const s of this.src)
      try {
        s.stop(t + 0.5);
      } catch {
        /* */
      }
    this.src = [];
    this.low = this.mid = this.hi = this.bp = null;
    this.lv = [0, 0, 0];
  }
}

/* ---------------- pancadas ---------------- */
export type Hit = 'soil' | 'stone' | 'plunge' | 'crack' | 'collapse' | 'clank' | 'air' | 'beep';
const lastHit = new Map<Hit, number>();
/** toca uma pancada; vol 0..1 (já com a distância) */
export function thump(k: Hit, vol = 0.3): void {
  const f = audio.fxOut();
  if (f && vol > 0.004) hit(f, k, vol);
}
function hit(f: { ctx: AudioContext; out: AudioNode; rev?: AudioNode }, k: Hit, vol: number): void {
  const c = f.ctx;
  const t = c.currentTime;
  if (t - (lastHit.get(k) ?? -9) < 0.045) return;
  lastHit.set(k, t);
  const env = (g: GainNode, a: number, peak: number, d: number, at = t) => {
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + a);
    g.gain.exponentialRampToValueAtTime(0.0001, at + a + d);
  };
  const nz = (type: BiquadFilterType, hz: number, q: number, a: number, peak: number, d: number, hz2 = hz, buf = noise(c), at = t) => {
    const s = c.createBufferSource();
    s.buffer = buf;
    const b = c.createBiquadFilter();
    b.type = type;
    b.Q.value = q;
    b.frequency.setValueAtTime(hz, at);
    b.frequency.exponentialRampToValueAtTime(Math.max(30, hz2), at + a + d);
    const g = c.createGain();
    env(g, a, peak, d, at);
    s.connect(b).connect(g).connect(f.out);
    if (f.rev && d > 0.5) g.connect(f.rev);
    s.start(at, Math.random() * 1.2, a + d + 0.1);
  };
  const tone = (hz: number, hz2: number, a: number, peak: number, d: number, type: OscillatorType = 'sine', at = t) => {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(hz, at);
    o.frequency.exponentialRampToValueAtTime(hz2, at + a + d);
    const g = c.createGain();
    env(g, a, peak, d, at);
    o.connect(g).connect(f.out);
    o.start(at);
    o.stop(at + a + d + 0.05);
  };
  const r = 0.9 + Math.random() * 0.2;
  switch (k) {
    case 'soil':
      nz('lowpass', 900 * r, 0.6, 0.005, vol, 0.16, 180);
      tone(95 * r, 48, 0.004, vol * 0.7, 0.11);
      break;
    case 'stone':
      nz('bandpass', 1900 * r, 2.2, 0.002, vol * 0.8, 0.05, 1200);
      tone(410 * r, 300, 0.002, vol * 0.35, 0.06, 'triangle');
      tone(140 * r, 70, 0.003, vol * 0.6, 0.09);
      break;
    case 'plunge':
      // corpo pesado na água: tapa, cavidade que fecha e chuva de volta
      nz('lowpass', 2600, 0.5, 0.008, vol, 0.3, 320);
      tone(150, 42, 0.02, vol * 0.8, 0.34, 'sine', t + 0.05);
      nz('bandpass', 1500, 0.5, 0.18, vol * 0.4, 0.8, 3200, noise(c), t + 0.16);
      break;
    case 'crack':
      for (let i = 0; i < 5; i++) nz('bandpass', 900 + Math.random() * 1600, 1.4, 0.002, vol * (0.5 + Math.random() * 0.6), 0.05 + Math.random() * 0.06, 300, noise(c), t + i * (0.03 + Math.random() * 0.06));
      tone(62, 34, 0.02, vol * 0.9, 0.6);
      break;
    case 'collapse':
      tone(74, 24, 0.03, vol, 2.2);
      tone(41, 22, 0.08, vol * 0.9, 3.2);
      nz('lowpass', 1500, 0.4, 0.03, vol, 2.6, 120);
      nz('lowpass', 260, 0.7, 0.5, vol, 3.6, 70, brown(c));
      for (let i = 0; i < 12; i++) nz('bandpass', 400 + Math.random() * 1300, 1.2, 0.003, vol * 0.45 * Math.random(), 0.14, 200, noise(c), t + 0.1 + Math.random() * 1.9);
      break;
    case 'clank':
      nz('bandpass', 2300 * r, 5, 0.002, vol, 0.045, 1800);
      tone(690 * r, 610, 0.002, vol * 0.3, 0.07, 'square');
      break;
    case 'air':
      nz('highpass', 3200, 0.5, 0.012, vol, 0.42, 1700);
      break;
    case 'beep':
      tone(1180, 1180, 0.01, vol, 0.38, 'square');
      break;
  }
}
