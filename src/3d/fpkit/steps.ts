/* ============================================================
 *  FPKIT — som de passo por piso, no ritmo do balanço da câmera (`FpCamera.bob`): o pé bate quando
 *  o olho está mais baixo. Tudo sintetizado (nenhum arquivo). O jogo diz o piso; o resto é daqui:
 *    const steps = new FpSteps();
 *    steps.update(cam.bob, body, floor);       // por quadro
 *    steps.land(body.landed);                  // toque no chão depois do pulo
 *  Cada piso = batida (grave do peso) + arrasto (ruído filtrado) + detalhe (estalo, respingo).
 * ============================================================ */
import { audio } from '../../core/audio';

export type StepFloor = 'dirt' | 'grass' | 'sand' | 'mud' | 'stone' | 'gravel' | 'wood' | 'metal' | 'water' | 'tile' | 'carpet' | 'snow';

interface Voice {
  /** batida: Hz, ganho, duração */
  f: number;
  a: number;
  d: number;
  /** arrasto: centro do filtro (Hz), Q, ganho, duração */
  n: number;
  q: number;
  g: number;
  t: number;
  /** grãos soltos (pedrinha, folha, gota): quantos, Hz, ganho */
  k?: [number, number, number];
}
const V: Record<StepFloor, Voice> = {
  dirt: { f: 78, a: 0.3, d: 0.09, n: 520, q: 0.7, g: 0.2, t: 0.09, k: [1, 2100, 0.03] },
  grass: { f: 70, a: 0.18, d: 0.08, n: 3100, q: 0.6, g: 0.11, t: 0.15, k: [3, 5200, 0.025] },
  sand: { f: 62, a: 0.16, d: 0.08, n: 1700, q: 0.5, g: 0.17, t: 0.17 },
  mud: { f: 58, a: 0.3, d: 0.13, n: 380, q: 2.4, g: 0.34, t: 0.16, k: [2, 900, 0.06] },
  stone: { f: 150, a: 0.2, d: 0.045, n: 2300, q: 1.1, g: 0.17, t: 0.05, k: [1, 3600, 0.05] },
  gravel: { f: 84, a: 0.2, d: 0.07, n: 2700, q: 0.8, g: 0.2, t: 0.13, k: [4, 3900, 0.06] },
  wood: { f: 128, a: 0.42, d: 0.12, n: 700, q: 3, g: 0.16, t: 0.07, k: [1, 1250, 0.05] },
  metal: { f: 210, a: 0.22, d: 0.2, n: 1900, q: 7, g: 0.14, t: 0.18, k: [1, 3300, 0.05] },
  water: { f: 66, a: 0.14, d: 0.12, n: 850, q: 0.6, g: 0.32, t: 0.24, k: [5, 1500, 0.07] },
  tile: { f: 170, a: 0.18, d: 0.04, n: 3000, q: 1.2, g: 0.12, t: 0.04 },
  carpet: { f: 72, a: 0.2, d: 0.08, n: 420, q: 0.6, g: 0.09, t: 0.08 },
  snow: { f: 60, a: 0.14, d: 0.1, n: 1300, q: 1.6, g: 0.22, t: 0.2, k: [3, 2600, 0.03] },
};
let NOISE: AudioBuffer | null = null;
function noise(c: BaseAudioContext): AudioBuffer {
  if (NOISE && NOISE.sampleRate === c.sampleRate) return NOISE;
  const b = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return (NOISE = b);
}
/** uma pisada (vol 0..1) */
export function stepSound(floor: StepFloor, vol = 1, foot: 1 | -1 = 1): void {
  const o = audio.fxOut();
  if (!o || vol <= 0.01) return;
  const { ctx } = o;
  const v = V[floor];
  const t = ctx.currentTime + 0.005;
  const r = () => 0.88 + Math.random() * 0.24;
  const out = ctx.createGain();
  out.gain.value = Math.min(1, vol) * 0.8;
  let tail: AudioNode = out;
  if (ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = foot * 0.16;
    out.connect(p);
    tail = p;
  }
  tail.connect(o.out);
  const osc = ctx.createOscillator();
  const og = ctx.createGain();
  const f = v.f * r();
  osc.frequency.setValueAtTime(f * 1.5, t);
  osc.frequency.exponentialRampToValueAtTime(f * 0.7, t + v.d);
  og.gain.setValueAtTime(v.a, t);
  og.gain.exponentialRampToValueAtTime(0.0008, t + v.d);
  osc.connect(og).connect(out);
  osc.start(t);
  osc.stop(t + v.d + 0.02);
  const puff = (at: number, hz: number, q: number, g: number, len: number) => {
    const s = ctx.createBufferSource();
    s.buffer = noise(ctx);
    const bf = ctx.createBiquadFilter();
    bf.type = 'bandpass';
    bf.frequency.value = hz * r();
    bf.Q.value = q;
    const e = ctx.createGain();
    e.gain.setValueAtTime(0.0008, at);
    e.gain.exponentialRampToValueAtTime(g, at + Math.min(0.02, len * 0.2));
    e.gain.exponentialRampToValueAtTime(0.0008, at + len);
    s.connect(bf).connect(e).connect(out);
    s.start(at, Math.random() * 0.7, len + 0.02);
  };
  puff(t, v.n, v.q, v.g, v.t);
  if (v.k) for (let i = 0; i < v.k[0]; i++) puff(t + 0.01 + Math.random() * v.t, v.k[1], 5, v.k[2], 0.025 + Math.random() * 0.03);
  window.setTimeout(() => tail.disconnect(), 600);
}

export class FpSteps {
  /** volume geral 0..1 */
  vol = 0.55;
  private last = 0;
  private foot: 1 | -1 = 1;
  /** chame por quadro com a fase do balanço; `swim` = fase da braçada quando nadando */
  update(bob: number, b: { grounded: boolean; speedK: number; running?: boolean; swim?: { swimming: boolean; stroke: number; depth: number } }, floor: StepFloor): void {
    const sw = b.swim;
    const ph = sw?.swimming ? sw.stroke / (Math.PI * 2) : bob / Math.PI;
    const k = Math.floor(ph + 0.25);
    if (k === this.last) return;
    this.last = k;
    if (b.speedK < 0.12) return;
    this.foot = this.foot > 0 ? -1 : 1;
    if (sw?.swimming) return stepSound('water', this.vol * 0.9, this.foot);
    if (!b.grounded) return;
    stepSound(sw && sw.depth > 0.06 ? 'water' : floor, this.vol * (0.45 + 0.55 * b.speedK) * (b.running ? 1.35 : 1), this.foot);
  }
  /** caiu no chão a `v` m/s */
  land(v: number, floor: StepFloor): void {
    if (v < 1) return;
    stepSound(floor, Math.min(1, this.vol * (0.7 + v * 0.12)), 1);
    stepSound(floor, Math.min(1, this.vol * (0.5 + v * 0.08)), -1);
  }
}
