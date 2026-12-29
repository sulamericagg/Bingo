/* ============================================================
 *  TRÂNSITO COMUM — carros nas duas mãos que guardam distância (modelo do motorista inteligente), respeitam o
 *  limite, freiam na curva e atrás do caminhão, e param no pedágio. Número fixo de carros: quem saiu de cena
 *  volta longe à frente. Passo fixo com desenho interpolado; nada de alocação por quadro.
 * ============================================================ */
import * as THREE from 'three';
import { Dents } from '../vehicle/dent';
import { buildTraffic, fleetColor, type Car } from './cars';
import { HALF, type Road } from './road';

export const LANE_W = 1.9;
export interface Body {
  s: number;
  lat: number;
  v: number;
  /** quanto ocupa à frente e atrás de s */
  fore: number;
  aft: number;
}
export interface One {
  car: Car;
  way: 1 | -1;
  s: number;
  s0: number;
  v: number;
  a: number;
  /** pressa: fração do limite */
  k: number;
  len: number;
  spin: number;
  roll: number;
  /** batido: para onde foi jogado (m), quanto rodou (rad) e as velocidades disso */
  off: number;
  skew: number;
  vo: number;
  vk: number;
  hurt: boolean;
  dents: Dents;
}
const O = [0, 0, 0, 0, 0];
export class Traffic {
  readonly cars: One[] = [];
  /** carga larga: neste trecho quem vem na outra mão vai para o acostamento e diminui */
  open: [number, number] | null = null;
  /** linhas de parada de um acontecimento (pare e siga, boiada): quem vai em `way` espera ali */
  readonly segura: { s: number; way: 1 | -1 }[] = [];
  /** trecho em que uma mão desvia `off` metros de lado */
  readonly desvio: { a: number; b: number; way: 1 | -1; off: number }[] = [];
  private seed = 7;
  constructor(
    private road: Road,
    scene: THREE.Object3D,
    n: number,
    /** limite (m/s) em s */
    private limit: (s: number) => number,
    s: number,
    private span = 720,
  ) {
    for (let i = 0; i < n; i++) {
      const car = buildTraffic(i);
      scene.add(car.root);
      const way = i % 5 < 3 ? -1 : 1;
      this.cars.push({ car, way, s: s + 120 + (i / n) * span, s0: 0, v: 15, a: 0, k: 0.8 + this.rnd() * 0.18, len: i % 6 === 1 ? 7 : 4.6, spin: 0, roll: 0, off: 0, skew: 0, vo: 0, vk: 0, hurt: false, dents: new Dents(car.root.children[0]) });
    }
    for (const c of this.cars) c.s0 = c.s;
  }
  private rnd(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }
  /** `bodies` = jogador e carretas (0 = quem manda na cena) */
  step(dt: number, bodies: Body[]): void {
    const me = bodies[0];
    const { road } = this;
    for (const c of this.cars) {
      c.s0 = c.s;
      if (c.hurt) {
        // carro batido: escorrega, roda e fica no acostamento com o alerta ligado
        const f = Math.exp(-dt * 2.4);
        c.v *= Math.exp(-dt * 1.5);
        c.a = 0;
        c.vo *= f;
        c.vk *= f;
        c.s += c.v * c.way * dt;
        c.off += c.vo * dt;
        c.skew += c.vk * dt;
        c.spin += (c.v / c.car.r) * dt;
        c.roll *= f;
        const d = c.s - me.s;
        if (d < -120 || d > this.span * 1.35) this.put(c, me);
        continue;
      }
      road.sample(c.s, O);
      // curva fechada pede menos: aceleração lateral de 2,2 m/s²
      road.sample(c.s + c.way * 25, O);
      const turn = Math.sqrt(2.2 / Math.max(1e-4, Math.abs(O[4])));
      const give = c.way < 0 && this.open && c.s > this.open[0] && c.s < this.open[1] ? 1.75 : 0;
      const dv0 = this.desvio.find((q) => q.way === c.way && c.s > q.a && c.s < q.b);
      const alvo = dv0 ? dv0.off : give;
      const lado = dv0 || Math.abs(c.off) > 2 ? 2.2 : 1.1;
      const vo = Math.max(-lado, Math.min(lado, (alvo - c.off) * 1.2)) * Math.min(1, c.v / 6);
      c.vo += (vo - c.vo) * Math.min(1, dt * 3);
      c.off += c.vo * dt;
      c.skew = (c.vo * c.way) / Math.max(6, c.v);
      const v0 = Math.max(4, Math.min(this.limit(c.s) * c.k, turn)) * (1 - 0.2 * Math.abs(c.off));
      let gap = 1e3;
      let vl = v0;
      const see = (s: number, back: number, v: number) => {
        const g = (s - c.s) * c.way - back - c.len / 2;
        if ((s - c.s) * c.way > 0 && g < gap) {
          gap = Math.max(0.3, g);
          vl = v;
        }
      };
      for (const o of this.cars) if (o !== c && o.way === c.way && Math.abs(o.off - (dv0 ? c.off : 0)) < 2.4) see(o.s, o.len / 2, o.v);
      // o caminhão conta se estiver na faixa dele (ou atravessado nela)
      for (const b of bodies) if (Math.abs(b.lat + c.way * LANE_W) < 2.5) see(b.s, c.way > 0 ? b.aft : b.fore, b.v * c.way);
      // desviado, ele está na faixa do caminhão: vê quem vem de frente e para
      if (dv0) for (const b of bodies) if (Math.abs(b.lat - (c.off - c.way * LANE_W)) < 2.5) see(b.s, c.way > 0 ? b.aft : b.fore, 0);
      for (const q of this.segura) if (q.way === c.way) see(q.s, 1, 0);
      const dv = c.v - vl;
      const want = 3 + Math.max(0, c.v * 1.4 + (c.v * dv) / (2 * Math.sqrt(1.5 * 2.6)));
      const a = 1.5 * (1 - (c.v / v0) ** 4 - (gap < 999 ? (want / gap) ** 2 : 0));
      c.a += (Math.max(-7.5, Math.min(1.5, a)) - c.a) * Math.min(1, dt * 8);
      c.v = Math.max(0, c.v + c.a * dt);
      c.s += c.v * c.way * dt;
      c.spin += (c.v / c.car.r) * dt;
      c.roll += (-c.a * 0.006 - c.roll) * Math.min(1, dt * 5);
      // saiu de cena: volta longe à frente, fora da vista
      const d = c.s - me.s;
      if (d < -(c.way < 0 ? 120 : 320) || d > this.span * 1.35) this.put(c, me);
    }
  }
  private put(c: One, me: Body): void {
    let s = me.s + this.span + this.rnd() * 180;
    for (let i = 0; i < 6; i++) for (const o of this.cars) if (o !== c && o.way === c.way && Math.abs(o.s - s) < 26) s += 34;
    c.s = c.s0 = s;
    c.v = this.limit(s) * c.k;
    c.a = 0;
    // some e volta com outra cor: ninguém percebe que são sempre os mesmos carros
    c.car.paint?.(fleetColor(this.rnd(), c.car.box));
    if (!c.hurt) c.off = c.skew = c.vo = 0;
    else {
      c.hurt = false;
      c.off = c.skew = c.vo = c.vk = 0;
      c.dents.reset();
    }
  }
  /** pancada: joga o carro para o lado dele e o tira de circulação. `side` = para que lado sai (+ esquerda da pista) */
  smash(c: One, v: number, side: number): void {
    c.hurt = true;
    c.vo = side * (4.5 + Math.min(5, v * 0.3));
    c.vk += side * c.way * -(0.5 + Math.min(2.2, v * 0.12));
  }
  /** tira da frente quem estiver neste trecho (guincho, engarrafamento sem saída) */
  clear(a: number, b: number): void {
    for (const c of this.cars) if (c.s > a && c.s < b) this.put(c, { s: b, lat: 0, v: 0, fore: 0, aft: 0 });
  }
  draw(k: number, from: number, to: number): void {
    for (const c of this.cars) {
      const s = c.s0 + (c.s - c.s0) * k;
      const { root, wheels } = c.car;
      root.visible = s > from && s < to;
      if (!root.visible) continue;
      this.road.sample(s, O);
      const lat = -c.way * LANE_W + c.off;
      root.position.set(O[0] + Math.cos(O[3]) * lat, O[1] - 0.02 + (Math.abs(lat) > HALF ? this.road.ground(s, lat, O[1]) - O[1] : 0), O[2] - Math.sin(O[3]) * lat);
      root.rotation.set(-Math.atan(this.road.grade(s)) * c.way + c.roll, O[3] + (c.way < 0 ? Math.PI : 0) + c.skew, 0, 'YXZ');
      for (const w of wheels) w.rotation.x = c.spin * (w.position.x < 0 ? -1 : 1);
    }
  }
}
