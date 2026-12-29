/** CORPO PENDURADO em outro: segue com atraso e balança (a cabine nos coxins, a cabeça do motorista). Passo fixo.
 *    const cab = new Mount(1.7, 0.16, 0.0095, 0.07);  cab.step(h, ax, ay, tranco, giro); */
const clamp = (x: number, m: number) => (x > m ? m : x < -m ? -m : x);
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
  still(): void {
    this.y = this.pitch = this.roll = this.vy = this.vp = this.vr = 0;
  }
  /** jolt = aceleração vertical de quem o carrega (m/s²); turn = aceleração do nariz dele (rad/s²) */
  step(dt: number, ax: number, ay: number, jolt: number, turn = 0): void {
    const w = Math.PI * 2 * this.hz;
    const c = 2 * this.damp * w;
    this.vy += (-this.y * w * w - this.vy * c - jolt) * dt;
    this.vp += ((-ax * this.lean - this.pitch) * w * w - this.vp * c - turn) * dt;
    this.vr += ((ay * this.lean - this.roll) * w * w - this.vr * c) * dt;
    this.y = clamp(this.y + this.vy * dt, 0.05);
    this.pitch = clamp(this.pitch + this.vp * dt, this.lim);
    this.roll = clamp(this.roll + this.vr * dt, this.lim);
  }
}
