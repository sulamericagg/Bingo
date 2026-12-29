/* ============================================================
 *  CÂMERA COMUM — molas exatas. O alvo anda em linha reta dentro do quadro e a conta é fechada:
 *  um quadro de 1/30 chega ao mesmo lugar que dois de 1/60 (nada de `lerp(alvo, dt * k)`).
 * ============================================================ */

/** segue sem passar do ponto, chegando com peso (criticamente amortecida) */
export class Spring {
  x = 0;
  v = 0;
  private t = 0;
  set(x: number): void {
    this.x = this.t = x;
    this.v = 0;
  }
  /** parte de x, parada, rumo a um alvo fixo */
  start(x: number, target: number): void {
    this.x = x;
    this.v = 0;
    this.t = target;
  }
  /** soma ao valor e ao alvo guardado (volta de 360°, troca de referência) sem mexer na mola */
  shift(d: number): void {
    this.x += d;
    this.t += d;
  }
  /** w = pressa (1/s): chega a ~90 % em 4/w segundos */
  to(target: number, w: number, dt: number): number {
    if (dt <= 0) return this.x;
    const u = (target - this.t) / dt;
    // solução: alvo − 2u/w + (A + B·t)·e^(−wt)
    const A = this.x - this.t + (2 * u) / w;
    const B = this.v - u + w * A;
    const e = Math.exp(-w * dt);
    this.x = target - (2 * u) / w + (A + B * dt) * e;
    this.v = u + (B - w * (A + B * dt)) * e;
    this.t = target;
    return this.x;
  }
}

/** tranco que balança e morre em zero (lombada, batida) */
export class Wobble {
  x = 0;
  private v = 0;
  constructor(
    private w = 15,
    private z = 0.32,
  ) {}
  hit(v: number): void {
    this.v += v;
  }
  clear(): void {
    this.x = this.v = 0;
  }
  step(dt: number): number {
    const { w, z } = this;
    if (this.x === 0 && this.v === 0) return 0;
    const d = w * Math.sqrt(1 - z * z);
    const e = Math.exp(-w * z * dt);
    const c = Math.cos(d * dt);
    const s = Math.sin(d * dt);
    const A = this.x;
    const B = (this.v + w * z * A) / d;
    this.x = e * (A * c + B * s);
    this.v = e * ((B * d - w * z * A) * c - (A * d + w * z * B) * s);
    if (Math.abs(this.x) < 1e-6 && Math.abs(this.v) < 1e-5) this.x = this.v = 0;
    return this.x;
  }
}

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
/** degrau macio 0..1 */
export const ss = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
