/* ============================================================
 *  PONTE DE TORAS — cada tora é um corpo (desce, sobe, rola, racha e cai) amarrada nas vizinhas;
 *  a ponte inteira balança de lado conforme o peso e a velocidade de quem passa.
 *  Peso demais ou pressa: estala (onCrack), depois quebra uma tora por vez (onBreak). Dá para trocar tora.
 * ============================================================ */
import * as THREE from 'three';
import type { Platform } from './live';

export interface LogState {
  /** deslocamento vertical (m, − = desceu) e velocidade */
  y: number;
  v: number;
  /** rolagem e inclinação (rad) */
  roll: number;
  tilt: number;
  /** 1 nova … 0 quebrada */
  hp: number;
  /** caindo depois de quebrar: altura (0 = no lugar) */
  fall: number;
  fv: number;
  F: number;
  Fl: number;
  /** nova/reforçada: aguenta mais */
  strong: boolean;
}

export class LogBridge implements Platform {
  mu = 0.52;
  readonly logs: LogState[] = [];
  readonly n: number;
  readonly L: number;
  readonly pitch: number;
  /** direção da ponte (unitária) e lado */
  readonly ux: number;
  readonly uz: number;
  /** balanço lateral (rad) e velocidade */
  sway = 0;
  swayV = 0;
  /** peso total em cima agora (N) */
  weight = 0;
  private w = 0;
  private lat = 0;
  private stressT = 0;
  onCrack: ((i: number, k: number) => void) | null = null;
  onBreak: ((i: number) => void) | null = null;
  constructor(
    readonly ax: number,
    readonly az: number,
    readonly bx: number,
    readonly bz: number,
    readonly y0: number,
    readonly hw: number,
    /** N por tora antes de começar a rachar */
    readonly cap = 92000,
    readonly r = 0.21,
    /** altura na outra ponta (rampa suave) */
    readonly y1 = y0,
  ) {
    this.L = Math.hypot(bx - ax, bz - az);
    this.ux = (bx - ax) / this.L;
    this.uz = (bz - az) / this.L;
    this.n = Math.floor(this.L / (r * 2.06));
    this.pitch = this.L / this.n;
    for (let i = 0; i < this.n; i++) this.logs.push({ y: 0, v: 0, roll: 0, tilt: 0, hp: 1, fall: 0, fv: 0, F: 0, Fl: 0, strong: false });
  }
  /** eixo da ponte em t 0..1, sem peso */
  base(t: number): number {
    return this.y0 + (this.y1 - this.y0) * t + this.sag(t);
  }
  /** barriga da ponte parada */
  private sag(t: number): number {
    return -0.34 * 4 * t * (1 - t);
  }
  along(x: number, z: number): number {
    return (x - this.ax) * this.ux + (z - this.az) * this.uz;
  }
  side(x: number, z: number): number {
    return (x - this.ax) * this.uz - (z - this.az) * this.ux;
  }
  /** altura do topo da tora i no lado l */
  logTop(i: number, l: number): number {
    const g = this.logs[i];
    const t = (i + 0.5) / this.n;
    const m = 4 * t * (1 - t);
    return this.base(t) + g.y - l * Math.sin(this.sway * m + g.tilt) + this.r;
  }
  top(x: number, z: number, _y: number): number {
    const a = this.along(x, z);
    if (a < 0 || a > this.L) return NaN;
    const l = this.side(x, z);
    if (Math.abs(l) > this.hw) return NaN;
    const f = a / this.pitch - 0.5;
    const i = Math.max(0, Math.min(this.n - 1, Math.floor(f)));
    const j = Math.min(this.n - 1, i + 1);
    const A = this.logs[i].hp > 0;
    const B = this.logs[j].hp > 0;
    if (!A && !B) return NaN;
    if (!A) return f - i > 0.35 ? this.logTop(j, l) : NaN;
    if (!B) return f - i < 0.65 ? this.logTop(i, l) : NaN;
    const k = Math.max(0, Math.min(1, f - i));
    // topo arredondado: um degrauzinho entre toras (treme de leve)
    return this.logTop(i, l) * (1 - k) + this.logTop(j, l) * k - 0.025 * Math.sin(k * Math.PI);
  }
  normal(out: THREE.Vector3): THREE.Vector3 {
    const k = (this.y1 - this.y0) / this.L;
    return out.set(this.uz * this.sway * 0.8 - this.ux * k, 1, -this.ux * this.sway * 0.8 - this.uz * k).normalize();
  }
  load(x: number, z: number, F: number): void {
    const f = this.along(x, z) / this.pitch - 0.5;
    const l = this.side(x, z);
    const i = Math.round(f);
    // a amarração divide o peso com as vizinhas
    for (let k = -2; k <= 2; k++) {
      const g = this.logs[i + k];
      if (!g || g.hp <= 0) continue;
      const p = F * [0.09, 0.23, 0.36, 0.23, 0.09][k + 2];
      g.F += p;
      g.Fl += p * l;
    }
    this.w += F;
    this.lat += F * l;
  }
  /** passo: chame DEPOIS dos veículos (o peso deste passo já entrou). `v` = velocidade de quem está em cima */
  step(dt: number, v = 0): void {
    const W = this.w;
    this.weight = W;
    const mid = Math.abs(v);
    // balanço: peso fora do centro e tranco da velocidade
    const push = W > 1 ? (this.lat / W) * Math.min(1, W / 250000) * 0.05 : 0;
    this.swayV += ((push - this.sway) * 5.5 - this.swayV * 0.55) * dt + (W > 1 ? Math.sin(this.t * 3.1) * mid * 0.012 * dt * 6 : 0);
    this.sway += this.swayV * dt;
    this.t += dt;
    let worst = 0;
    let wi = -1;
    for (let i = 0; i < this.n; i++) {
      const g = this.logs[i];
      if (g.hp <= 0) {
        if (g.fall > -9) {
          g.fv -= 9.8 * dt;
          g.fall += g.fv * dt;
          g.roll += dt * 2.4;
          g.tilt += dt * 0.5 * (i % 2 ? 1 : -1);
        }
        g.F = g.Fl = 0;
        continue;
      }
      const a = this.logs[i - 1];
      const b = this.logs[i + 1];
      const nb = ((a && a.hp > 0 ? a.y : 0) + (b && b.hp > 0 ? b.y : 0)) / 2;
      // tora ~ 420 kg; mola da amarração e das vizinhas
      const m = 420;
      const t = (i + 0.5) / this.n;
      const k = 520000 - 330000 * 4 * t * (1 - t) * 0.8;
      const acc = (-g.F - k * g.y + 260000 * (nb - g.y)) / m - 26 * g.v;
      // semi-implícito com freio para não estourar com passo de 1/60
      const w2 = (k + 260000) / m;
      g.v = (g.v + acc * dt) / (1 + w2 * dt * dt + 14 * dt);
      g.y = Math.max(-0.7, g.y + g.v * dt);
      const tl = (g.Fl / 2.6e6) * 0.5;
      g.tilt += (Math.max(-0.12, Math.min(0.12, tl)) - g.tilt) * Math.min(1, dt * 9);
      g.roll += (g.F > 1 ? v * 0.05 : 0) * dt;
      const lim = this.cap * (g.strong ? 1.8 : 1) * (0.55 + 0.45 * g.hp);
      // correndo, o tranco soma no peso
      const s = (g.F * (1 + Math.max(0, mid - 2.6) * 0.16)) / lim;
      if (s > 1) {
        g.hp = Math.max(0, g.hp - (s - 1) * dt * 1.5);
        if (g.hp <= 0) {
          this.onBreak?.(i);
          g.fv = -0.5;
        }
      }
      if (s > worst) {
        worst = s;
        wi = i;
      }
      g.F = g.Fl = 0;
    }
    this.stress = worst;
    this.stressT -= dt;
    if (worst > 0.72 && this.stressT <= 0) {
      this.stressT = 0.9 - Math.min(0.6, (worst - 0.72) * 0.8);
      this.onCrack?.(wi, worst);
    }
    this.w = this.lat = 0;
  }
  private t = 0;
  /** 0..1+ esforço da pior tora */
  stress = 0;
  get broken(): number {
    let n = 0;
    for (const g of this.logs) if (g.hp <= 0) n++;
    return n;
  }
  /** troca/reforça a tora mais estragada; devolve o índice (−1 = nada a fazer) */
  mend(): number {
    let bi = -1;
    let bh = 0.96;
    for (let i = 0; i < this.n; i++)
      if (this.logs[i].hp < bh) {
        bh = this.logs[i].hp;
        bi = i;
      }
    if (bi < 0) bi = this.logs.findIndex((g) => !g.strong);
    if (bi >= 0) this.logs[bi] = { y: 0, v: 0, roll: 0, tilt: 0, hp: 1, fall: 0, fv: 0, F: 0, Fl: 0, strong: true };
    return bi;
  }
  save(): number[] {
    return this.logs.map((g) => (g.hp <= 0 ? 0 : g.strong ? 2 : 1));
  }
  loadState(a: number[] | undefined): void {
    a?.forEach((v, i) => {
      const g = this.logs[i];
      if (!g) return;
      g.hp = v ? 1 : 0;
      g.strong = v === 2;
      if (!v) g.fall = -9;
    });
  }
}
