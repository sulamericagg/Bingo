/* ============================================================
 *  CARRO DE ALERTA — segue atrás da carga larga pelo mesmo caminho que a carreta fez (nunca atravessa o que ela
 *  não atravessou), freia junto, recua se ela der ré, espera carro ao lado antes de entrar na faixa.
 * ============================================================ */
import type * as THREE from 'three';
import { buildEscort, type Escort } from '../vehicle/cargo/escort';
import type { Road } from './road';
import type { Body, One } from './traffic';
import { LANE_W } from './traffic';

const O = [0, 0, 0, 0, 0];
const Q = [0, 0, 0, 0, 0];
/** meio comprimento do furgão */
const HL = 2.45;
export class Tailing {
  readonly car: Escort = buildEscort('furgao');
  readonly body: Body = { s: 0, lat: 0, v: 0, fore: HL, aft: HL };
  /** distância mínima pedida (m); 0 = a normal, pela velocidade */
  hold = 0;
  private s = 0;
  private v = 0;
  private spin = 0;
  private t = 0;
  /** por onde a carreta passou: s crescente e lat */
  private path: [number, number][] = [];
  constructor(
    group: THREE.Object3D,
    private road: Road,
    cart: Body,
  ) {
    group.add(this.car.root);
    this.reset(cart);
  }
  reset(cart: Body): void {
    this.s = cart.s - cart.aft - HL - 24;
    this.v = 0;
    this.path = [[this.s - 60, cart.lat], [cart.s, cart.lat]];
    this.pose(0, 0, false, 0);
  }
  lat(s: number): number {
    const p = this.path;
    let i = p.length - 1;
    while (i > 0 && p[i][0] > s) i--;
    const a = p[i];
    const b = p[i + 1];
    return b ? a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (s - a[0]) / (b[0] - a[0]))) : a[1];
  }
  step(h: number, cart: Body, lead: number, cars: readonly One[]): void {
    const { path, body } = this;
    const end = path[path.length - 1];
    if (cart.s > end[0] + 1) path.push([cart.s, cart.lat]);
    else if (cart.s < end[0] - 1.5 && path.length > 2) path.pop();
    while (path.length > 3 && path[1][0] < this.s - 40) path.shift();
    const rear = cart.s - cart.aft;
    let gap = rear - this.s - HL;
    const want = Math.max(this.hold, 6 + Math.max(0, lead) * 0.9);
    let vl = cart.v;
    let a = Math.max(-5, Math.min(1.7, (gap - want) * 0.35 + (vl - this.v) * 1.1));
    // alguém entrou no meio, ou vem do lado na hora de entrar na faixa
    const me = this.lat(this.s);
    const soon = this.lat(this.s + 9);
    for (const c of cars) {
      const cl = -c.way * LANE_W + c.off;
      const d = c.s - this.s;
      if (Math.abs(cl - soon) > 2.3) continue;
      if (d > 0 && d < 60) {
        gap = d - c.len / 2 - HL;
        vl = c.v * c.way;
        a = Math.min(a, (gap - 5 - this.v * 0.8) * 0.4 + (vl - this.v) * 1.1);
      } else if (d <= 0 && d > -9 - c.v * 1.6 && Math.abs(cl - me) > 2.1) a = Math.min(a, -4);
    }
    a = Math.max(-7, a);
    // só recua para sair da frente da ré dela
    const low = cart.v < -0.05 && rear - this.s - HL < want ? cart.v * 1.15 : 0;
    // ficou muito para trás: vem para perto fora da vista; nunca chega desembestado
    if (gap > 260) (this.s = rear - HL - 120), (this.v = Math.max(0, cart.v));
    this.v = Math.max(low, Math.min(this.v + a * h, Math.max(0, cart.v) + 7));
    if (a < 0 && this.v < 0.12 && low === 0) this.v = 0;
    this.s += this.v * h;
    const top = rear - HL - 1.6;
    if (this.s > top) {
      this.s = top;
      this.v = Math.min(this.v, cart.v);
    }
    this.spin += (this.v / this.car.r) * h;
    body.s = this.s;
    body.lat = this.lat(this.s);
    body.v = this.v;
  }
  pose(dt: number, blink: number, hazard: boolean, night: number): void {
    const { road, car, s } = this;
    this.t += dt;
    const l = this.lat(s);
    road.sample(s, O);
    const slope = (this.lat(s + 1.5) - this.lat(s - 1.5)) / 3;
    const at = (z: number) => {
      road.sample(s + z, Q);
      return road.ground(s + z, this.lat(s + z), Q[1]);
    };
    const a = at(1.4);
    const b = at(-1.4);
    car.root.position.set(O[0] + Math.cos(O[3]) * l, (a + b) / 2, O[2] - Math.sin(O[3]) * l);
    car.root.rotation.set(-Math.atan2(a - b, 2.8), O[3] + Math.atan(slope), 0, 'YXZ');
    for (const w of car.wheels) w.rotation.x = this.spin;
    car.seta(hazard || !blink ? 'dois' : blink < 0 ? 'esq' : 'dir');
    car.tick(this.t, night);
  }
}
