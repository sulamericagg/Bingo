/* ============================================================
 *  FLUXO DO TRÂNSITO — só as contas, sem desenho (dá para simular horas num teste).
 *  Cada veículo guarda distância de quem está na faixa que ele ocupa OU vai ocupar, freia no semáforo, dá seta antes de
 *  mudar, ultrapassa só em reta com pista livre e vaga à frente, desiste se não der, e encosta nos postos.
 *  Estoque fixo: quem sai de cena volta longe, fora da vista. Nada é alocado por passo.
 * ============================================================ */
import type { Road } from './road';

export const LANE_W = 1.9;
/** onde se para para encostar (metade no acostamento, metade no cascalho) */
const EDGE = 6.5;
export interface Body {
  s: number;
  lat: number;
  v: number;
  /** quanto ocupa à frente e atrás de s */
  fore: number;
  aft: number;
}
export interface VehicleSpec {
  len: number;
  w: number;
  /** arrancada (m/s²) */
  acc: number;
  /** pressa: fração do limite do trecho */
  k: number;
}
export const enum M {
  keep,
  /** seta ligada, esperando a hora de sair */
  wish,
  pass,
  back,
  /** não deu: cai para trás e volta */
  quit,
  pull,
  rest,
  join,
  /** perigo na contramão: escapa para o acostamento do outro lado */
  ditch,
}
interface Thing {
  s: number;
  lat: number;
  /** velocidade ao longo da pista (com sinal) */
  wv: number;
  len: number;
  w: number;
}
export interface Mover extends Thing {
  id: number;
  way: 1 | -1;
  v: number;
  a: number;
  vl: number;
  s0: number;
  lat0: number;
  spec: VehicleSpec;
  mode: M;
  t: number;
  on: boolean;
  /** seta: −1 esquerda, 1 direita (do motorista) */
  blink: number;
  brake: boolean;
  lead: Thing | null;
  /** tempo previsto da ultrapassagem */
  plan: number;
  park: number;
  /** última parada em que decidiu se entra */
  seen: number;
}
export interface Signal {
  s: number;
  phase: number;
}
export type Light = 'verde' | 'amarelo' | 'vermelho';
const GREEN = 16;
const AMBER = 3;
const CYCLE = 28;
/** faixa de pedestre: a linha de parada fica a esta distância do meio */
export const LINE = 5.4;
const O = [0, 0, 0, 0, 0];

export class Flow {
  readonly all: Mover[] = [];
  readonly signals: Signal[] = [];
  time = 0;
  /** contagem para os testes */
  readonly tally = { pass: 0, quit: 0, pull: 0, ditch: 0 };
  private me: Thing = { s: 0, lat: 0, wv: 0, len: 19, w: 2.55 };
  private seed: number;
  private think = 0;
  private pack = 0;
  private gap = 0;
  private lv = 0;
  private lead: Thing | null = null;

  constructor(
    readonly road: Road,
    specs: VehicleSpec[],
    /** limite (m/s) em s */
    private limit: (s: number) => number,
    s: number,
    readonly span = 720,
  ) {
    this.seed = (road.seed % 2147483646) + 1;
    for (const st of road.stops) if (st.kind === 'town') this.signals.push({ s: st.s, phase: (st.name * 9.7) % CYCLE });
    const n = specs.length;
    specs.forEach((spec, i) => {
      const way = i % 2 ? -1 : 1;
      const m: Mover = { id: i, way, spec, s: s + 90 + ((i + 0.5) / n) * span, lat: -way * LANE_W, wv: 0, len: spec.len, w: spec.w, v: 0, a: 0, vl: 0, s0: 0, lat0: 0, mode: M.keep, t: 0, on: true, blink: 0, brake: false, lead: null, plan: 0, park: 0, seen: -1 };
      this.all.push(m);
      this.reset(m, m.s);
    });
  }
  private rnd(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }
  private reset(c: Mover, s: number): void {
    c.s = c.s0 = s;
    c.lat = c.lat0 = -c.way * LANE_W;
    c.v = this.limit(s) * Math.min(1, c.spec.k);
    c.wv = c.v * c.way;
    c.a = c.vl = 0;
    c.mode = M.keep;
    c.blink = 0;
    c.brake = false;
    c.lead = null;
    c.on = true;
  }
  light(g: Signal): Light {
    const t = (this.time + g.phase) % CYCLE;
    return t < GREEN ? 'verde' : t < GREEN + AMBER ? 'amarelo' : 'vermelho';
  }
  /** `o` ocupa a faixa entre a e b? guarda o mais perto à frente de c */
  private see(c: Mover, o: Thing, a: number, b: number): void {
    const d = (o.s - c.s) * c.way;
    if (d <= 0) return;
    const m = (o.w + c.w) / 2 + 0.3;
    if (o.lat < Math.min(a, b) - m || o.lat > Math.max(a, b) + m) return;
    const g = d - (o.len + c.len) / 2;
    if (g >= this.gap) return;
    const v = o.wv * c.way;
    // quem vem de frente só assusta quando está chegando
    if (v < -0.5 && (c.mode === M.pass || c.mode === M.quit || c.mode === M.ditch || g > (c.v - v) * 3.6)) return;
    this.gap = Math.max(0.2, g);
    this.lv = v;
    this.lead = o;
  }
  private lane(c: Mover): number {
    if (c.mode === M.pass || c.mode === M.quit) return c.way * LANE_W;
    if (c.mode === M.ditch) return c.way * EDGE;
    if (c.mode === M.pull || c.mode === M.rest || c.mode === M.join) return (c.park - c.s) * c.way < 42 || c.mode !== M.pull ? -c.way * EDGE : -c.way * LANE_W;
    return -c.way * LANE_W;
  }
  /** `bodies`: [caminhão, carreta] do jogador */
  step(dt: number, bodies: Body[]): void {
    this.time += dt;
    const { road, me } = this;
    let f = -1e9;
    let r = 1e9;
    let lo = 1e9;
    let hi = -1e9;
    for (const b of bodies) {
      f = Math.max(f, b.s + b.fore);
      r = Math.min(r, b.s - b.aft);
      lo = Math.min(lo, b.lat);
      hi = Math.max(hi, b.lat);
    }
    me.s = (f + r) / 2;
    me.len = f - r;
    me.lat = (lo + hi) / 2;
    me.w = 2.55 + hi - lo;
    me.wv = bodies[0].v;
    this.think = (this.think + 1) % 20;
    for (const c of this.all) {
      c.s0 = c.s;
      c.lat0 = c.lat;
      if (!c.on) {
        if (this.think === c.id % 20) this.put(c);
        continue;
      }
      if (this.think === c.id % 20) this.mind(c, dt * 20);
      road.sample(c.s + c.way * 25, O);
      // curva fechada pede menos: aceleração lateral de 2,2 m/s²
      const turn = Math.sqrt(2.2 / Math.max(1e-4, Math.abs(O[4])));
      const lim = this.limit(c.s + c.way * c.v * 1.5);
      let v0 = Math.max(3, Math.min(lim * c.spec.k, turn * (c.spec.k > 1 ? 1.08 : 1)));
      const to = this.lane(c);
      this.gap = 1e3;
      this.lv = v0;
      this.lead = null;
      for (const o of this.all) if (o !== c && o.on) this.see(c, o, c.lat, to);
      this.see(c, me, c.lat, to);
      if (c.mode === M.keep || c.mode === M.wish) c.lead = this.lead;
      const L = c.lead;
      if (c.mode === M.pass && L) v0 = Math.max(v0, Math.min(lim * 1.35, Math.abs(L.wv) + 10));
      else if (c.mode === M.quit && L) v0 = Math.max(1, Math.abs(L.wv) - 5);
      else if (c.mode === M.pull) v0 = Math.min(v0, Math.sqrt(Math.max(0, (c.park - c.s) * c.way) * 2 * 1.5) + 0.2);
      else if (c.mode === M.rest || c.mode === M.join) v0 = 0.01;
      else if (c.mode === M.ditch) v0 = Math.abs(c.lat - to) > 0.6 ? 7 : 0.01;
      // sinal vermelho = parede na linha
      if (c.mode !== M.pass && c.mode !== M.quit)
        for (const g of this.signals) {
          const d = (g.s - c.way * LINE - c.s) * c.way - c.len / 2;
          if (d < 0 || d > 160) continue;
          const l = this.light(g);
          if (l === 'verde' || (l === 'amarelo' && d < c.v * 0.8 * (GREEN + AMBER - ((this.time + g.phase) % CYCLE)))) continue;
          if (d + 1.6 < this.gap) {
            this.gap = Math.max(0.2, d + 1.6);
            this.lv = 0;
          }
        }
      const { acc } = c.spec;
      const dv = c.v - this.lv;
      const want = 2.6 + Math.max(0, c.v * 1.35 + (c.v * dv) / (2 * Math.sqrt(acc * 2.6)));
      let a = c.v > v0 ? Math.max(-3.2, (v0 - c.v) * 0.9) : acc * (1 - (c.v / v0) ** 4);
      if (this.gap < 999) a = Math.min(a, acc * (1 - (c.v / Math.max(v0, 1)) ** 4) - acc * (want / this.gap) ** 2);
      c.a += (Math.max(-8, Math.min(acc, a)) - c.a) * Math.min(1, dt * 9);
      c.v += c.a * dt;
      if (c.v < 0.02 && c.a <= 0) c.v = c.a = 0;
      c.wv = c.v * c.way;
      c.s += c.wv * dt;
      c.brake = c.v < 0.3 ? c.mode !== M.rest : c.a < (c.brake ? -0.35 : -0.9);
      // para o lado: suave e só andando
      const w = Math.max(-1.75, Math.min(1.75, (to - c.lat) * 0.95)) * Math.min(1, c.v / 5);
      c.vl += (w - c.vl) * Math.min(1, dt * 2.6);
      c.lat += c.vl * dt;
      const d = c.s - me.s;
      if (d < -330 || (d < -130 && c.way < 0) || d > this.span * 1.9 || (c.way > 0 && c.s > road.L + 215) || c.s < -105) this.put(c);
    }
  }
  /** decisões, seis vezes por segundo */
  private mind(c: Mover, dt: number): void {
    c.t += dt;
    const own = -c.way * LANE_W;
    switch (c.mode) {
      case M.keep: {
        c.blink = 0;
        if (this.pullIn(c)) break;
        if (c.t > 1.2 && this.room(c)) this.to(c, M.wish, -1);
        break;
      }
      case M.wish:
        if (!this.room(c)) this.to(c, M.keep, 0);
        else if (c.t > 1.7) {
          this.to(c, M.pass, -1);
          this.tally.pass++;
        }
        break;
      case M.pass:
      case M.quit: {
        const L = c.lead!;
        const d = (c.s - L.s) * c.way;
        const m = (c.len + L.len) / 2;
        const gone = L !== this.me && !(L as Mover).on;
        if (c.mode === M.pass && (gone || d > m + 5 + Math.max(0, Math.abs(L.wv) - c.v) * 2) && this.free(c, own, 4)) this.to(c, M.back, 1);
        else if (c.mode === M.pass && d < m * 0.6 && (this.oncoming(c) < c.plan - c.t + 0.3 || c.t > c.plan * 1.7)) {
          this.to(c, M.quit, 1);
          this.tally.quit++;
        } else if (this.oncoming(c) < 2.9 && !this.free(c, own, 1)) {
          this.to(c, M.ditch, -1);
          this.tally.ditch++;
        } else if (c.mode === M.quit && d < -m - 3 && this.free(c, own, 2)) this.to(c, M.back, 1);
        break;
      }
      case M.back:
        if (Math.abs(c.lat - own) < 0.25) this.to(c, M.keep, 0);
        break;
      case M.pull:
        if ((c.park - c.s) * c.way < 1.5 && c.v < 0.8) this.to(c, M.rest, 0);
        break;
      case M.ditch:
        if (c.t > 3 && c.v < 1 && this.free(c, own, 4, 7) && this.free(c, -own, 4) && this.oncoming(c) > 8) this.to(c, M.back, 1);
        break;
      case M.rest:
        if (c.t > 5 + (c.id % 4) * 2) this.to(c, M.join, -1);
        break;
      case M.join:
        if (c.t > 2 && this.free(c, own, 3, 6.5)) this.to(c, M.back, -1);
        break;
    }
  }
  private to(c: Mover, m: M, blink: number): void {
    c.mode = m;
    c.blink = blink;
    c.t = 0;
  }
  /** ninguém nesta faixa ao lado, nem chegando por trás em `sec` segundos */
  private free(c: Mover, lat: number, pad: number, sec = 0): boolean {
    const ok = (o: Thing) => {
      if (Math.abs(o.lat - lat) > (o.w + c.w) / 2 + 0.3) return true;
      const d = (o.s - c.s) * c.way;
      const m = (o.len + c.len) / 2 + pad;
      if (Math.abs(d) < m) return false;
      return d > 0 || -d - m > Math.max(0, o.wv * c.way - c.v) * sec;
    };
    if (!ok(this.me)) return false;
    for (const o of this.all) if (o !== c && o.on && !ok(o)) return false;
    return true;
  }
  /** segundos até encontrar quem vem na contramão */
  private oncoming(c: Mover): number {
    let t = 1e3;
    const lat = c.way * LANE_W;
    const look = (o: Thing) => {
      const g = (o.s - c.s) * c.way - (o.len + c.len) / 2;
      if (g > -2 && Math.abs(o.lat - lat) < (o.w + c.w) / 2 + 0.2 && o !== c.lead) t = Math.min(t, Math.max(0, g) / Math.max(1, c.v - o.wv * c.way));
    };
    look(this.me);
    for (const o of this.all) if (o !== c && o.on) look(o);
    return t;
  }
  /** dá para ultrapassar quem está à frente? */
  why: Record<string, number> = {};
  private no(k: string): false {
    this.why[k] = (this.why[k] ?? 0) + 1;
    return false;
  }
  private room(c: Mover): boolean {
    const L = c.lead;
    if (!L) return this.no('r1');
    const v = L.wv * c.way;
    const lim = this.limit(c.s);
    if (v < 4 || lim < 16) return this.no('r2');
    const mine = lim * c.spec.k;
    if (mine < v + 1.3) return this.no('r3');
    const m = (c.len + L.len) / 2;
    const d = (L.s - c.s) * c.way - m;
    if (d > 52 || Math.abs(L.lat - c.lat) > 1.2) return this.no('r4');
    const vp = Math.min(lim * 1.35, v + 10);
    const { acc } = c.spec;
    const rel = d + L.len + c.len + 8;
    const up = vp - v;
    const t = (rel < (up * up) / (2 * acc) ? Math.sqrt((2 * rel) / acc) : up / acc + (rel - (up * up) / (2 * acc)) / up) + 1.6;
    const D = vp * t + 70;
    const { road, me } = this;
    const end = c.s + c.way * D;
    // quem ainda vai entrar em cena não pode aparecer no meio da manobra
    if (c.way > 0 ? end + t * 26 > Math.min(me.s + this.span, road.L - 60) : end - t * 26 < Math.max(me.s - 270, 60)) return this.no('r5');
    for (let x = 0; x <= D; x += 20) {
      road.sample(c.s + c.way * x, O);
      if (Math.abs(O[4]) > 0.0026 || this.limit(c.s + c.way * x) < lim - 1) return this.no('r6');
    }
    const a = Math.min(c.s, end) - 30;
    const b = Math.max(c.s, end) + 30;
    for (const br of road.bridges) if (br.s1 > a && br.s0 < b) return this.no('r7');
    const lat = c.way * LANE_W;
    const bad = (o: Thing): boolean => {
      if (o === L) return this.no('r8');
      const g = (o.s - c.s) * c.way;
      // contramão: onde eles estarão até lá
      if (Math.abs(o.lat - lat) < 2.6 && g > -20 && g < D + Math.max(lim * 0.85, -o.wv * c.way) * t * 1.1 + 30) return true;
      // vaga para voltar na frente dele
      const q = (o.s - L.s) * c.way - (o.len + L.len) / 2;
      return Math.abs(o.lat - c.lat) < 2.6 && q > 0 && q < c.len + 24;
    };
    if (bad(me)) return this.no('r9');
    for (const o of this.all) {
      if (o === c || !o.on) continue;
      if (bad(o)) return this.no('r10');
      if (o.mode !== M.keep && Math.abs(o.s - c.s) < 300) return this.no('r11');
    }
    c.plan = t;
    return true;
  }
  /** alguns encostam no posto ou na parada do lado deles */
  private pullIn(c: Mover): boolean {
    const { road } = this;
    for (let i = 0; i < road.stops.length; i++) {
      const st = road.stops[i];
      if ((st.kind !== 'station' && st.kind !== 'rest') || st.side !== -c.way || c.seen === i) continue;
      const at = st.s - c.way * (6 + (c.id % 3) * 7);
      const d = (at - c.s) * c.way;
      if (d < 70 || d > 130) continue;
      c.seen = i;
      if (this.rnd() > 0.3) return false;
      for (const o of this.all) if (o !== c && o.on && o.mode >= M.pull && Math.abs(o.park - at) < 24) return false;
      c.park = at;
      this.tally.pull++;
      this.to(c, M.pull, 1);
      return true;
    }
    return false;
  }
  /** volta para a cena num lugar livre e longe da vista; sem lugar, espera guardado */
  private put(c: Mover): void {
    const { me, road } = this;
    const behind = c.way > 0 && c.spec.k > 1.02;
    let s = behind ? me.s - 285 - this.rnd() * 20 : Math.min(me.s + this.span + this.rnd() * 160, road.L + 205);
    c.on = false;
    c.seen = -1;
    // contramão vem em pelotões, com clarões no meio (é neles que se ultrapassa)
    if (c.way < 0) {
      let far = -1e9;
      for (const o of this.all) if (o !== c && o.on && o.way < 0) far = Math.max(far, o.s);
      s = Math.min(road.L + 205, Math.max(me.s + 330, far + (++this.pack % 4 ? 38 + this.rnd() * 30 : 620)));
    }
    for (let i = 0; i < 8; i++) {
      if (s < -90 || s > road.L + 208 || Math.abs(s - me.s) < 270) return;
      let ok = true;
      for (const o of this.all) if (o !== c && o.on && Math.abs(o.s - s) < (o.way === c.way ? 34 : 0) + (o.mode === M.pass || o.mode === M.quit ? 380 : 0) + 6 && (o.way === c.way || o.mode === M.pass || o.mode === M.quit)) ok = false;
      if (ok) {
        this.reset(c, s);
        return;
      }
      s += behind ? -30 : 36;
      if (behind && s < me.s - 325) return;
    }
  }
  /** tira da frente quem estiver neste trecho (guincho, engarrafamento sem saída) */
  clear(a: number, b: number): void {
    for (const c of this.all) if (c.on && c.s > a && c.s < b) this.put(c);
  }
}
