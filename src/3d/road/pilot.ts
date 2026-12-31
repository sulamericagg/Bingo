/* ============================================================
 *  CARRO DA FRENTE — viatura que abre caminho para a carga larga: espera na saída do pátio, segue à frente do caminhão
 *  no ritmo dele, freia atrás de quem vai devagar e encosta no acostamento antes da chegada. Quem vem na outra mão
 *  dá espaço por causa dela (`Traffic.open`).
 * ============================================================ */
import type * as THREE from 'three';
import { buildEscort, type Escort } from '../vehicle/cargo/escort';
import type { Road } from './road';
import type { Body, One } from './traffic';
import { LANE_W } from './traffic';

const O = [0, 0, 0, 0, 0];
const HL = 2.4;
export class Pilot {
  readonly car: Escort = buildEscort('viatura');
  readonly body: Body = { s: 0, lat: -LANE_W, v: 0, fore: HL, aft: HL };
  private v = 0;
  private spin = 0;
  private t = 0;
  private lean = 0;
  /** 0 na faixa … 1 encostado no acostamento, esperando */
  private enc = 0;
  private parado = 0;
  private re = 0;
  /** 0 na faixa … 1 na contramão, ultrapassando */
  private passa = 0;
  constructor(
    group: THREE.Object3D,
    private road: Road,
    /** onde espera (saída do pátio) e onde encosta (antes da chegada) */
    private from: number,
    private to: number,
  ) {
    group.add(this.car.root);
    this.reset(0);
  }
  reset(s: number): void {
    this.body.s = Math.min(this.to, Math.max(this.from, s + 48));
    this.body.lat = this.side(this.body.s);
    this.passa = this.v = this.re = this.enc = this.parado = 0;
    this.pose(0, 0);
  }
  /** no acostamento enquanto espera e quando chega; na faixa no resto */
  private side(s: number): number {
    const k = Math.max(0, 1 - (s - this.from) / 45, 1 - (this.to - s) / 70);
    const q = Math.min(1, Math.max(k, this.enc));
    return -LANE_W - 3.9 * q * q * (3 - 2 * q);
  }
  /** `go` = o caminhão já está engatado e na pista */
  step(h: number, me: Body, go: boolean, cars: readonly One[]): void {
    const { body } = this;
    const gap = body.s - HL - (me.s + me.fore);
    const want = 26 + Math.max(0, me.v) * 1.1;
    let a = go ? (want - gap) * 0.22 + (me.v - this.v) * 0.9 : -3;
    for (const c of cars) {
      const d = c.s - body.s;
      if (c.way < 0 || c.hurt || d < 0 || d > 70) continue;
      // caminhão colado atrás vale mais que a distância do carro da frente
      if (gap > 12) a = Math.min(a, (d - c.len / 2 - HL - 7 - this.v * 0.8) * 0.4 + (c.v - this.v) * 1.1);
    }
    // o caminhão parou, saiu para o posto ou ficou para trás: encosta e espera por ele, sem trancar a pista
    this.parado = go && (Math.abs(me.v) < 0.6 || Math.abs(me.lat) > 6 || gap > 110) ? this.parado + h : Math.max(0, this.parado - h * 3);
    const espera = this.parado > 3;
    if (espera) a = this.enc < 1 ? (3.4 - this.v) * 1.6 : -3.5;
    this.enc = Math.max(0, Math.min(1, this.enc + (Math.abs(this.v) * h) / (espera ? 15 : -20)));
    // ficou atrás do caminhão: segue atrás e só ultrapassa com a outra mão livre, nunca por dentro dele
    const atras = go && gap < 9 && !espera;
    const cauda = me.s - 22 - (body.s + HL);
    let sai = 0;
    if (atras && cauda < 45) {
      const livre = !cars.some((c) => (c.way < 0 && c.s - body.s > -12 && c.s - body.s < 150 + (this.v + Math.abs(c.v)) * 7) || (c.way > 0 && c.s > me.s && c.s - me.s < 45));
      if ((livre && me.v < 21) || (this.passa > 0.5 && cauda < 4)) {
        sai = 1;
        if (this.passa > 0.75 || cauda > 8) a = (Math.max(me.v, 0) + 7 - this.v) * 0.9;
        else a = Math.min(a, (cauda - 5) * 0.4 + (me.v - this.v) * 1.1);
      } else a = Math.min(a, (cauda - 8 - Math.max(0, this.v) * 0.5) * 0.4 + (me.v - this.v) * 1.1);
    }
    this.passa = Math.max(0, Math.min(1, this.passa + (sai ? h : -h) / 2.2));
    const left = this.to - body.s;
    a = Math.max(-6, Math.min(2.4, a));
    this.v = Math.max(0, Math.min(this.v + a * h, Math.sqrt(Math.max(0, left) * 2 * 1.6)));
    // ele deu ré: a viatura também volta, de ré, até a distância de sempre
    if (go && me.v < -0.3 && gap > 24 && body.s > this.from) this.re = Math.max(me.v * 1.15, this.re - 1.6 * h);
    else this.re = Math.min(0, this.re + 3 * h);
    if (this.re < 0) this.v = this.re;
    const antes = body.s;
    body.s += this.v * h;
    // nunca entra em quem está na frente dele, nem com o caminhão colado atrás
    if (this.v > 0)
      for (const c of cars) {
        const fim = c.s - c.len / 2 - HL - 0.9;
        if (c.s > antes && body.s > fim && Math.abs(-c.way * LANE_W + c.off - body.lat) < 1.9) (body.s = Math.max(antes, fim)), (this.v = Math.min(this.v, Math.max(0, c.v * c.way)));
      }
    const q = this.passa * this.passa * (3 - 2 * this.passa);
    const l = this.side(body.s) + LANE_W * 2 * q;
    this.lean = Math.abs(this.v) > 0.2 ? (l - body.lat) / (this.v * h) : 0;
    body.lat = l;
    body.v = this.v;
    this.spin += (this.v / this.car.r) * h;
  }
  pose(dt: number, night: number): void {
    const { road, car, body } = this;
    this.t += dt;
    road.sample(body.s, O);
    const l = body.lat;
    const y0 = road.ground(body.s, l, O[1]);
    const g = road.grade(body.s);
    car.root.position.set(O[0] + Math.cos(O[3]) * l, y0, O[2] - Math.sin(O[3]) * l);
    car.root.rotation.set(-Math.atan(g), O[3] + Math.atan(this.lean), 0, 'YXZ');
    for (const w of car.wheels) w.rotation.x = this.spin;
    car.seta('dois');
    car.tick(this.t, night);
  }
}
