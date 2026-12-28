/* ============================================================
 *  COMPANHEIRO (reutilizável) — dirige o segundo veículo por uma trilha, espera, vem até a pessoa e
 *  sabe sair de enrosco sozinho. Não decide nada importante: só obedece à rodinha de comandos.
 *  Desligado por padrão em todo jogo. Guia: docs/BUDDY.md.
 *
 *    const b = new Buddy(veiculo, estrada);  b.order = 'follow';  b.drive(dt, chao, lider);
 * ============================================================ */
import type { DriveGround, Vehicle } from '../vehicle';

export type Order = 'follow' | 'wait' | 'come' | 'fix' | 'pull';
export const ORDERS: Order[] = ['follow', 'wait', 'come', 'fix'];
/** trilha: qualquer coisa que saiba dar ponto em s e projetar */
export interface Trail {
  readonly L: number;
  at(s: number, out?: number[]): number[];
  project(x: number, z: number, guess?: number, span?: number): { s: number; d: number; lat: number };
  curve(s: number): number;
}
export interface Lead {
  /** s que ele deve manter (já com a folga) e velocidade do líder */
  s: number;
  v: number;
  x: number;
  z: number;
  foot: { x: number; z: number } | null;
  /** o líder está parado resolvendo algo: ficar longe */
  stop: boolean;
}
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const P = [0, 0, 0, 0];

export class Buddy {
  order: Order = 'follow';
  s = -1;
  /** 'ok' | tentando sair | perdido (o jogo pode recolocar quando ninguém vê) */
  mood: 'ok' | 'wait' | 'help' = 'wait';
  lost = false;
  private still = 0;
  private back = 0;
  private side = 1;
  private tries = 0;
  /** tentativas de sair de enrosco e vezes que precisou ser recolocado (medido pelo robô) */
  unsticks = 0;
  resets = 0;
  constructor(
    readonly v: Vehicle,
    readonly road: Trail,
  ) {}
  reset(): void {
    this.lost = false;
    this.still = this.back = this.tries = 0;
    this.s = -1;
    this.resets++;
  }
  drive(dt: number, _T: DriveGround, l: Lead): void {
    const v = this.v;
    const i = v.input;
    const r = this.road.project(v.pos.x, v.pos.z, this.s);
    if (r.d > 40) {
      const q = this.road.project(v.pos.x, v.pos.z);
      this.s = q.s;
    } else this.s = r.s;
    let gap = l.s - this.s - (l.stop ? 6 : 0);
    if (this.order === 'wait' || this.order === 'fix') gap = 0;
    let tx: number;
    let tz: number;
    const sp = Math.abs(v.speed);
    if (this.order === 'come' && l.foot) {
      tx = l.foot.x;
      tz = l.foot.z;
      gap = Math.hypot(tx - v.pos.x, tz - v.pos.z) - 6;
    } else {
      const p = this.road.at(this.s + 5 + sp * 0.9, P);
      tx = p[0];
      tz = p[2];
    }
    const w = wrap(Math.atan2(tx - v.pos.x, tz - v.pos.z) - v.yaw());
    let vmax = clamp(gap * 0.45, 0, 11);
    if (gap < 1.5) vmax = 0;
    for (let d = 0; d < 26; d += 6) vmax = Math.min(vmax, Math.sqrt(2.6 / Math.max(0.004, Math.abs(this.road.curve(this.s + d)))) + d * 0.12);
    i.hand = false;
    if (this.back > 0) {
      // ré torta para sair do enrosco
      this.back -= dt;
      i.gas = 0;
      i.brake = v.speed > 0.4 ? 1 : 0.7;
      i.steer = this.side * 0.7;
      return;
    }
    i.steer = clamp(-w * 2, -1, 1);
    if (vmax <= 0) {
      i.gas = 0;
      i.brake = sp > 0.5 ? 0.6 : 0;
      i.hand = true;
      this.still = 0;
      this.mood = 'wait';
      return;
    }
    this.mood = 'ok';
    i.gas = clamp((vmax - v.speed) * 0.7, 0, 1);
    i.brake = v.speed > vmax + 0.8 ? clamp((v.speed - vmax) * 0.3, 0, 0.8) : 0;
    if (sp < 0.35) this.still += dt;
    else {
      this.still = Math.max(0, this.still - dt * 2);
      if (sp > 2.5) this.tries = 0;
    }
    if (this.still > 2.2) {
      this.still = 0;
      this.unsticks++;
      this.tries++;
      this.side = -this.side;
      this.back = 1.6 + this.tries * 0.5;
      this.mood = 'help';
      if (this.tries > 4) this.lost = true;
    }
  }
}
