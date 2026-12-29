/* ============================================================
 *  PESO NA SUSPENSÃO — corpo em cima de eixos com mola e amortecedor (afunda, empina, inclina) e corpos
 *  presos nele por coxim (cabine sobre o chassi, cabeça do motorista sobre o banco). Passo fixo.
 *    const c = new Sprung({ axles: [4.3, 0.65, -0.65], cg: 1.6, h: 1.3, hz: 1.7, damp: 0.24 });
 *    c.step(dt, ax, ay, L, R);   // → c.y (m), c.pitch (+ = nariz para baixo), c.roll (+ = lado esquerdo sobe)
 * ============================================================ */
export interface SprungSpec {
  /** posição de cada eixo (z) e centro de massa (z) */
  axles: number[];
  cg: number;
  /** altura do centro de massa sobre os eixos */
  h: number;
  /** frequência (Hz) e amortecimento (1 = crítico), vazio */
  hz: number;
  damp: number;
  /** meia-bitola */
  hw?: number;
  /** barra estabilizadora: quanto inclinar é mais duro que afundar */
  bar?: number;
}
const clamp = (x: number, m: number) => (x > m ? m : x < -m ? -m : x);
export class Sprung {
  y = 0;
  pitch = 0;
  roll = 0;
  private vy = 0;
  private vp = 0;
  private vr = 0;
  /** 1 = vazio; carregado fica mais lento e balança mais */
  mass = 1;
  private ry2: number;
  constructor(readonly o: SprungSpec) {
    let m = 0;
    for (const a of o.axles) m = Math.max(m, Math.abs(a - o.cg));
    this.ry2 = Math.max(0.6, m * m * 0.55);
  }
  /** ax = aceleração para a frente, ay = para a esquerda (m/s²); L/R = altura da pista sob cada eixo (m) */
  step(dt: number, ax: number, ay: number, L: ArrayLike<number>, R: ArrayLike<number>): void {
    const o = this.o;
    const n = o.axles.length;
    const w = Math.PI * 2 * o.hz;
    const k = (w * w) / n / this.mass;
    const c = (2 * o.damp * w) / n / Math.sqrt(this.mass);
    const hw = o.hw ?? 1;
    const bar = o.bar ?? 1.5;
    let fy = 0;
    let fp = 0;
    let fr = 0;
    for (let i = 0; i < n; i++) {
      const a = o.axles[i] - o.cg;
      // nariz para baixo = pitch +: o que está na frente (a > 0) desce
      const f = ((L[i] + R[i]) / 2 - (this.y - a * this.pitch)) * k - (this.vy - a * this.vp) * c;
      fy += f;
      fp -= f * a;
      fr += ((L[i] - R[i]) / (2 * hw) - this.roll) * k * bar - this.vr * c * bar;
    }
    this.vy += fy * dt;
    // freou (ax < 0): nariz desce. Curva para a esquerda (ay > 0): o corpo cai para a direita (esquerda sobe)
    this.vp += ((fp - ax * o.h * 0.9) / this.ry2) * dt;
    this.vr += (fr + ay * o.h * 0.9) * dt;
    this.y = clamp(this.y + this.vy * dt, 0.22);
    this.pitch = clamp(this.pitch + this.vp * dt, 0.09);
    this.roll = clamp(this.roll + this.vr * dt, 0.13);
  }
}

/** corpo pendurado em outro: segue com atraso e balança (cabine, cabeça) */
export class Mount {
  y = 0;
  pitch = 0;
  roll = 0;
  private vy = 0;
  private vp = 0;
  private vr = 0;
  /** lean = quanto inclina por m/s² */
  constructor(
    private hz: number,
    private damp: number,
    private lean: number,
    private lim = 0.06,
  ) {}
  /** jolt = aceleração vertical de quem o carrega (m/s²) */
  step(dt: number, ax: number, ay: number, jolt: number): void {
    const w = Math.PI * 2 * this.hz;
    const c = 2 * this.damp * w;
    this.vy += (-this.y * w * w - this.vy * c - jolt) * dt;
    this.vp += ((-ax * this.lean - this.pitch) * w * w - this.vp * c) * dt;
    this.vr += ((ay * this.lean - this.roll) * w * w - this.vr * c) * dt;
    this.y = clamp(this.y + this.vy * dt, 0.08);
    this.pitch = clamp(this.pitch + this.vp * dt, this.lim);
    this.roll = clamp(this.roll + this.vr * dt, this.lim);
  }
}
