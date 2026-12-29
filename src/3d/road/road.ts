/* ============================================================
 *  GARIMPO — ESTRADA PROCEDURAL (determinística por semente + destino).
 *  Linha central amostrada a cada 2 m: retas e curvas com transição suave
 *  (curvatura em rampa), morros suaves (rampa até ~7%), pontes sobre rios,
 *  postos, paradas de descanso, cidades e o destino no fim. Pátio reto no começo.
 *  Consulta sem alocação: sample(s, out), project(x, z, guess) → s e deslocamento lateral.
 * ============================================================ */
import { fbm2, vnoise2 } from '../nature/noise';
import { Faixas } from './faixa';
import type { RoadLook } from './look';

export const DS = 2;
export const YARD = 140;
export const HALF = 5.6; // meia-largura do asfalto (2 faixas + acostamento pintado)
export const SHOULDER = 7.5;
/* CONSERTOS (repair/highway.ts): rampa de escape = faixa de cascalho que sobe ao lado da pista */
export const RAMP_LEN = 150;
export const RAMP_W = 9;
export const RAMP_RISE = 6;

export type StopKind = 'station' | 'rest' | 'town' | 'dest' | 'depot' | 'toll' | 'scale' | 'trevo';
export interface Stop {
  /** pátio de cidade de verdade: o mesmo na chegada e na saída. false = visto no sentido do mapa, true = ao contrário; `s` é o meio do galpão */
  vira?: boolean;
  /** o que há no fundo do pátio, da esquerda para a direita de quem olha da pista */
  fundo?: string[];
  s: number;
  kind: StopKind;
  side: 1 | -1;
  /** nome de cidade (índice em TOWN_NAMES) */
  name: number;
  /** meia-distância ao longo da pista que fica plana e reta (padrão 45) */
  half?: number;
  /** até quantos metros além do asfalto vai o piso do pátio (padrão 20) */
  deep?: number;
}
/** estrada com lugares escolhidos por quem chama (sem pátio de saída, sem sorteio de parada) */
export interface RoadPlan {
  stops: Stop[];
  /** começo (s) de cada ponte */
  bridges?: number[];
  /** raio mínimo das curvas (m) */
  radius?: number;
  /** quantos metros de mundo existem depois do destino (padrão 240) */
  after?: number;
  /** paisagem por lugar (bioma); sem isto, a de sempre */
  look?: RoadLook;
  /** estrada pronta de fora: guarda este tanto de pontos; quem chama preenche X, Z, Y, H, K e as listas (src/ouro-app/brasil/estrada.ts) */
  window?: number;
}
export interface Bridge {
  s0: number;
  s1: number;
  /** quem monta o lugar faz a própria travessia: ponte de tábua, ou rio de balsa (sem tabuleiro) */
  feitio?: 'madeira' | 'balsa';
  /** água: tanto abaixo da pista (sem isto, RIVER_Y) */
  agua?: number;
  /** o rio ocupa só este pedaço do vão (s de, s até); no resto a várzea passa seca por baixo */
  rio?: [number, number];
}
/** guarda-corpo de aço entre s0 e s1 (side: +1 esquerda / −1 direita) */
export interface Rail {
  s0: number;
  s1: number;
  side: 1 | -1;
  /** cerca de madeira: segura igual, mas quem desenha é o lugar */
  madeira?: boolean;
}
/** distância do guarda-corpo ao eixo da pista */
export const RAIL_LAT = 6.75;
/** água do rio: tanto abaixo do tabuleiro */
export const RIVER_Y = 6.4;

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}
const ss = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class Road {
  readonly half = HALF;
  readonly L: number;
  /** até onde o chão existe */
  readonly end: number;
  readonly n: number;
  /** estrada pronta de fora usa 64 bits: a 300 km do zero, 32 bits erram 3 cm */
  readonly X: Float32Array | Float64Array;
  readonly Z: Float32Array | Float64Array;
  readonly Y: Float32Array;
  readonly H: Float32Array;
  readonly K: Float32Array;
  readonly stops: Stop[] = [];
  readonly bridges: Bridge[] = [];
  readonly rails: Rail[] = [];
  /** pontos para RAMPA DE ESCAPE (fim de descidas longas): s e lado livre (+1 esquerda / -1 direita) */
  readonly ramps: { s: number; side: 1 | -1; drop: number }[] = [];
  readonly seed: number;
  /** lugar do primeiro ponto guardado */
  s0 = -YARD;
  /** quanto a origem do desenho já andou: ponto do mundo = ponto do desenho + (ox, oz) */
  ox = 0;
  oz = 0;
  private ph: number[];

  constructor(seed: number, km: number, readonly plan: RoadPlan | null = null) {
    this.seed = seed;
    const R = rng(seed * 2654435761 + Math.round(km * 1000));
    this.L = Math.round(km * 1000);
    this.end = this.L + (plan?.after ?? 240);
    const total = this.end + 20 + YARD;
    this.n = plan?.window ?? Math.ceil(total / DS) + 1;
    const n = this.n;
    this.X = plan?.window ? new Float64Array(n) : new Float32Array(n);
    this.Z = plan?.window ? new Float64Array(n) : new Float32Array(n);
    this.Y = new Float32Array(n);
    this.H = new Float32Array(n);
    this.K = new Float32Array(n);
    this.ph = [R() * 6.28, R() * 6.28, R() * 6.28, R() * 6.28];
    if (plan?.window) return;
    // curvatura: segmentos reta / curva (rampas de 50 m)
    let s = 0;
    const segs: [number, number, number][] = [];
    let dir = R() < 0.5 ? 1 : -1;
    while (s < this.end - 40) {
      const straight = plan ? 240 + R() * 520 : 120 + R() * 260;
      segs.push([s, s + straight, 0]);
      s += straight;
      const rad = (plan?.radius ?? 140) + R() * 300;
      const len = 90 + R() * 220;
      if (R() < 0.75) dir = -dir;
      segs.push([s, s + len, dir / rad]);
      s += len;
    }
    const kAt = (x: number) => {
      for (const [a, b, k] of segs) {
        if (x < a || x >= b || k === 0) continue;
        return k * ss(a, a + 50, x) * (1 - ss(b - 50, b, x));
      }
      return 0;
    };
    // pontes (longe do pátio e do destino), evitando curvas fortes
    if (plan) for (const b of plan.bridges ?? []) this.bridges.push({ s0: b, s1: b + 50 + R() * 40 });
    else for (let b = 700 + R() * 500; b < this.L - 300; b += 1000 + R() * 900) this.bridges.push({ s0: b, s1: b + 50 + R() * 40 });
    // paradas
    let name = Math.floor(R() * 20);
    if (plan) this.stops.push(...plan.stops);
    else for (let p = 900 + R() * 300; p < this.L - 400; p += 1300 + R() * 500) {
      const k = this.stops.length % 3;
      const kind: StopKind = k === 1 ? 'rest' : k === 2 ? 'town' : 'station';
      while (this.bridges.some((br) => p > br.s0 - 140 && p < br.s1 + 140)) p += 60;
      if (p > this.L - 400) break;
      this.stops.push({ s: p, kind, side: R() < 0.5 ? 1 : -1, name: name++ % 20 });
    }
    if (!plan) this.stops.push({ s: this.L, kind: 'dest', side: 1, name: 0 });
    // integra
    let x = 0;
    let z = -YARD;
    let h = 0;
    for (let i = 0; i < n; i++) {
      const si = i * DS - YARD;
      let k = si < 40 ? 0 : kAt(si);
      // paradas e pontes ficam em reta
      for (const st of this.stops) {
        const h = (st.half ?? 45) + 15;
        if (Math.abs(si - st.s) < h + 50) k *= ss(h, h + 50, Math.abs(si - st.s));
      }
      for (const br of this.bridges) if (si > br.s0 - 80 && si < br.s1 + 80) k *= 0.15;
      this.K[i] = k;
      this.X[i] = x;
      this.Z[i] = z;
      this.H[i] = h;
      this.Y[i] = this.elev(si);
      h += k * DS;
      x += Math.sin(h) * DS;
      z += Math.cos(h) * DS;
    }
    // rampas de escape: onde a pista desceu > 14 m nos últimos 400 m (freio pode falhar)
    const look = Math.round(400 / DS);
    let last = -1e9;
    for (let i = look; i < n; i++) {
      const si = i * DS - YARD;
      if (si < 300 || si > this.L - 200) continue;
      const drop = this.Y[i - look] - this.Y[i];
      const still = this.Y[Math.min(n - 1, i + 10)] < this.Y[i];
      if (drop > 14 && still && si - last > 700 && !this.stops.some((st) => Math.abs(st.s - si) < 150) && !this.bridges.some((b) => si > b.s0 - 80 && si < b.s1 + 80)) {
        // lado de fora da curva (ou direita na reta)
        const side: 1 | -1 = this.K[i] > 0.0005 ? -1 : this.K[i] < -0.0005 ? 1 : -1;
        this.ramps.push({ s: si, side, drop: Math.round(drop) });
        last = si;
      }
    }
    this.guard();
  }

  /** rota planejada: patamares nos lugares e pontes, ligados por subidas de estrada de verdade (até ~7%) */
  private flats: [number, number, number][] | null = null;
  private hill: number[] = [];
  private profile(): void {
    const z: [number, number, number][] = [
      ...this.stops.map((t) => [t.s - (t.half ?? 45) - 18, t.s + (t.half ?? 45) + 18, this.elevRaw(t.s)] as [number, number, number]),
      ...this.bridges.map((b) => [b.s0 - 24, b.s1 + 24, this.elevRaw((b.s0 + b.s1) / 2)] as [number, number, number]),
    ].sort((a, b) => a[0] - b[0]);
    const out: [number, number, number][] = [[-YARD, 40, 0]];
    for (const q of z) {
      const p = out[out.length - 1];
      const gap = q[0] - p[1];
      if (gap < 60) p[1] = Math.max(p[1], q[1]);
      else out.push([q[0], q[1], p[2] + Math.max(-gap * 0.032, Math.min(gap * 0.032, q[2] - p[2]))]);
    }
    this.hill = out.map((q, i) => (i ? Math.sin(this.ph[i % 4] * 3 + i * 1.9) * Math.min(12, (q[0] - out[i - 1][1]) * 0.0075) : 0));
    this.flats = out;
  }
  private elev(s: number): number {
    if (this.plan) {
      if (!this.flats) this.profile();
      const F = this.flats!;
      let i = 0;
      while (i < F.length - 1 && s > F[i][1]) i++;
      if (s >= F[i][0] || !i) return F[i][2];
      const p = F[i - 1];
      const t = (s - p[1]) / (F[i][0] - p[1]);
      return t < 0 ? p[2] : t > 1 ? F[i][2] : p[2] + (F[i][2] - p[2]) * t * t * (3 - 2 * t) + this.hill[i] * Math.sin(Math.PI * t) ** 2;
    }
    if (s < 0) return 0;
    const p = this.ph;
    let y = Math.sin((s / 900) * 6.283 + p[0]) * 11 + Math.sin((s / 380) * 6.283 + p[1]) * 3.5 + Math.sin((s / 1700) * 6.283 + p[2]) * 9;
    y -= Math.sin(p[0]) * 11 + Math.sin(p[1]) * 3.5 + Math.sin(p[2]) * 9;
    y *= ss(0, 250, s);
    // pontes e paradas mais planas
    for (const br of this.bridges) {
      const m = (br.s0 + br.s1) / 2;
      const w = 1 - ss(0, 140, Math.abs(s - m) - (br.s1 - br.s0) / 2);
      if (w > 0) y = y * (1 - w) + this.elevRaw(m) * w;
    }
    return y;
  }
  private elevRaw(s: number): number {
    const p = this.ph;
    let y = Math.sin((s / 900) * 6.283 + p[0]) * 11 + Math.sin((s / 380) * 6.283 + p[1]) * 3.5 + Math.sin((s / 1700) * 6.283 + p[2]) * 9;
    y -= Math.sin(p[0]) * 11 + Math.sin(p[1]) * 3.5 + Math.sin(p[2]) * 9;
    return y * ss(0, 250, s);
  }

  /** lado (+1 esquerda, −1 direita) do pátio de saída e do de chegada */
  ladoSai: 1 | -1 = -1;
  ladoChega: 1 | -1 = -1;
  /** trecho de cidade de verdade: sem ultrapassar, sem balizador */
  fecha(_s: number): boolean {
    return false;
  }
  /** quanto há de valeta e de queda do acostamento em s (1 = estrada de campo) */
  vala(_s: number): number {
    return 1;
  }
  /** linha do meio pintada no chão (faixa.ts); −1 = nenhuma, −3 = tracejada branca (duas faixas na mesma mão) */
  tinta(s: number): number {
    return this.faixas.tinta(s);
  }
  private fx: Faixas | null = null;
  /** onde dá para ultrapassar, em cada sentido (faixa.ts) */
  get faixas(): Faixas {
    return (this.fx ??= new Faixas(this));
  }
  /** ponto guardado mais perto de s */
  idx(s: number): number {
    return Math.max(0, Math.min(this.n - 1, Math.round((s - this.s0) / DS)));
  }
  /** altura da pista em s */
  yAt(s: number): number {
    return this.Y[this.idx(s)];
  }
  /** índice + fração do ponto s */
  private at(s: number): [number, number] {
    const f = (s - this.s0) / DS;
    const i = Math.max(0, Math.min(this.n - 2, Math.floor(f)));
    return [i, Math.max(0, Math.min(1, f - i))];
  }
  /** ponto central em s → out = [x, y, z, heading, curvatura] */
  sample(s: number, out: Float32Array | number[]): void {
    const [i, f] = this.at(s);
    const g = 1 - f;
    out[0] = this.X[i] * g + this.X[i + 1] * f;
    out[1] = this.Y[i] * g + this.Y[i + 1] * f;
    out[2] = this.Z[i] * g + this.Z[i + 1] * f;
    out[3] = this.H[i] * g + this.H[i + 1] * f;
    out[4] = this.K[i];
  }
  /** inclinação (dy/ds) em s */
  grade(s: number): number {
    const [i] = this.at(s);
    return (this.Y[i + 1] - this.Y[i]) / DS;
  }
  /** s mais próximo de (x,z) procurando perto de `guess`; lat = deslocamento lateral (+ = esquerda) */
  project(x: number, z: number, guess: number, out: { s: number; lat: number }): void {
    let [i] = this.at(guess);
    let best = 1e18;
    let bi = i;
    for (let k = Math.max(0, i - 30); k <= Math.min(this.n - 1, i + 30); k++) {
      const dx = x - this.X[k];
      const dz = z - this.Z[k];
      const d = dx * dx + dz * dz;
      if (d < best) {
        best = d;
        bi = k;
      }
    }
    i = Math.min(this.n - 2, bi);
    const h = this.H[i];
    const fx = Math.sin(h);
    const fz = Math.cos(h);
    const dx = x - this.X[i];
    const dz = z - this.Z[i];
    const along = dx * fx + dz * fz;
    out.s = i * DS + this.s0 + along;
    // esquerda = (cos h, -sin h) (frente +z, x para a esquerda do motorista)
    out.lat = dx * fz - dz * fx;
  }
  /** CONSERTOS: rampa de escape em (s, lat)? devolve a altura extra (≥0) ou -1 fora dela */
  rampAt(s: number, lat: number): number {
    for (const r of this.ramps) {
      if (s < r.s - 40 || s > r.s + RAMP_LEN) continue;
      const l = lat * r.side;
      // a faixa abre devagar (taper) e depois sobe até RAMP_RISE m
      const w = RAMP_W * ss(r.s - 40, r.s, s);
      if (l < HALF + 0.3 || l > HALF + 0.6 + w) continue;
      return RAMP_RISE * Math.pow(ss(r.s, r.s + RAMP_LEN, s), 1.2);
    }
    return -1;
  }
  /** chão onde as rodas pisam (lat em m, + esquerda): na ponte é o tabuleiro */
  ground(s: number, lat: number, y0: number): number {
    const ra = this.ramps.length ? this.rampAt(s, lat) : -1; // CONSERTOS
    if (ra >= 0) return y0 - 0.12 + ra; // CONSERTOS
    if (Math.abs(lat) <= HALF + 0.4) return y0 - 0.02;
    return this.terrain(s, lat, y0);
  }
  /** aterro que segura a rampa de escape: talude dos lados e no fim (nada de parede) */
  private rampHill(s: number, lat: number): number {
    for (const r of this.ramps) {
      if (s < r.s || s > r.s + RAMP_LEN + 45) continue;
      const l = lat * r.side;
      if (l < HALF || l > HALF + 34) continue;
      const h = RAMP_RISE * Math.pow(ss(r.s, r.s + RAMP_LEN, s), 1.2) * (1 - ss(r.s + RAMP_LEN, r.s + RAMP_LEN + 45, s));
      return h * ss(HALF - 0.4, HALF + 1.4, l) * (1 - ss(HALF + RAMP_W, HALF + RAMP_W + 5 + h * 2.4, l));
    }
    return 0;
  }
  /** desvio do rio (em s) a `lat` m da pista: ele faz a curva e some atrás da mata */
  riverBend(br: Bridge, lat: number): number {
    const a = Math.abs(lat);
    const k = ss(22, 135, a);
    const g = Math.floor(br.s0) % 2 ? 1 : -1;
    return (lat > 0 ? g : -g) * k * 46 + Math.sin(lat * 0.045 + br.s0) * 3.5 * ss(8, 40, a);
  }
  /** piso firme de um lugar (0..1): pátio de carga, posto, parada; na cidade, a calçada larga dos dois lados */
  padK(s: number, lat: number): number {
    let p = 0;
    for (const st of this.stops) {
      // trevo: gramado plano, sem piso de pátio
      if (st.kind === 'trevo') continue;
      const d = Math.abs(s - st.s);
      const h = st.half ?? 45;
      if (d > h + 15) continue;
      const town = st.kind === 'town' && !!st.half;
      if (town && !this.plan) continue;
      const l = town ? Math.abs(lat) : lat * st.side;
      const w = HALF + (town ? 11 : (st.deep ?? 20));
      p = Math.max(p, (1 - ss(h - 7, h + 7, d)) * ss(2, 5, l) * (1 - ss(w - 3, w + 4, l)));
    }
    return p;
  }
  /** pode pisar ali como se fosse pista? */
  pad(s: number, lat: number): boolean {
    return !!this.plan && this.padK(s, lat) > 0.45;
  }
  /** plano em volta do pátio e das paradas (1 = plano) */
  flatAt(s: number, a: number): number {
    let f = s < 60 && !this.plan ? (1 - ss(5, 60, s)) * (1 - ss(27, 55, a)) : 0;
    for (const st of this.stops) {
      const d = Math.abs(s - st.s);
      const h = (st.half ?? 45) + 21;
      const w = (st.deep ?? 20) + 16;
      if (d < h + 49) f = Math.max(f, (1 - ss(h, h + 49, d)) * (1 - ss(w, w + 28, a)));
    }
    return f;
  }
  /** relevo de verdade, sem o tabuleiro: contínuo em todo o corredor (a malha do chão usa este) */
  terrain(s: number, lat: number, y0: number): number {
    const a = Math.abs(lat);
    // acostamento cai macio até a valeta e volta
    // no pátio não há valeta: o piso sobe uma rampinha e fica um pouco acima da pista
    const pk = this.plan && a > HALF ? this.padK(s, lat) : 0;
    let g = y0 + this.rampHill(s, lat) - 0.02 - (0.26 * ss(HALF + 0.2, SHOULDER + 1.2, a) + 0.42 * ss(7.4, 9.2, a) * (1 - ss(9.4, 12.6, a)) * (s > 10 ? 1 : 0) * this.vala(s)) * (1 - pk) + pk * 0.13 * ss(HALF + 0.5, HALF + 2.6, a);
    if (a > 9) {
      const [i, f] = this.at(s);
      const h = this.H[i] + (this.H[i + 1] - this.H[i]) * f;
      const x = this.X[i] + (this.X[i + 1] - this.X[i]) * f + Math.cos(h) * lat;
      const z = this.Z[i] + (this.Z[i + 1] - this.Z[i]) * f - Math.sin(h) * lat;
      g += this.relief(x, z, a, s) * (1 - this.flatAt(s, a));
    }
    for (const br of this.bridges) {
      let m = (br.s0 + br.s1) / 2;
      let w = (br.s1 - br.s0) / 2;
      if (Math.abs(s - m) > Math.max(170, w + 70)) continue;
      if (br.rio) {
        // várzea por baixo do vão inteiro; o rio é só o pedaço dele
        const g0 = s > br.s0 + 0.5 && s < br.s1 - 0.5 ? 1 : ss(HALF + 0.8, HALF + 11, a);
        const kv = (1 - ss(w - 45, w + 8, Math.abs(s - m))) * g0;
        g += (this.Y[this.idx(m)] - 5.2 + (vnoise2(s / 23, lat / 23, 3) - 0.5) * 1.1 - g) * kv;
        m = (br.rio[0] + br.rio[1]) / 2;
        w = (br.rio[1] - br.rio[0]) / 2;
      }
      const d = Math.abs(s - m - this.riverBend(br, lat));
      if (d > w + 26) continue;
      // fora do vão, o aterro da pista desce em talude; no vão o vale passa por baixo do tabuleiro
      const gate = s > br.s0 + 0.5 && s < br.s1 - 0.5 ? 1 : ss(HALF + 0.8, HALF + 11, a);
      // igarapé de estrada de terra corre fundo, entre barrancos em pé; rio grande abre a margem
      const k = (1 - (br.feitio === 'madeira' ? ss(w - 5, w + 7, d) : ss(br.rio ? w * 0.7 : 9, w + 26, d))) * gate;
      if (k <= 0) continue;
      const yb = this.Y[this.idx(m)];
      g += (yb - (br.agua ?? RIVER_Y) - 1.9 + Math.sin(s * 0.21 + lat * 0.13) * 0.25 - g) * k;
    }
    return g;
  }
  /** morros em volta, por distância `a` da pista: talude, colinas e serra ao longe (coordenada do mundo) */
  relief(x: number, z: number, a: number, s = 0): number {
    if (this.plan?.look) return this.plan.look.relief(x + this.ox, z + this.oz, a, s);
    const sd = this.seed % 997;
    let g = (vnoise2(x / 34, z / 34, sd) - 0.5) * 3.2 * ss(9, 30, a);
    g += (vnoise2(x / 105, z / 105, sd + 1) - 0.42) * 11 * ss(9.5, 40, a);
    if (a > 30) g += (fbm2(x / 300, z / 300, sd + 2, 3) - 0.34) * 62 * ss(30, 170, a);
    if (a > 170) g += Math.max(0, fbm2(x / 820, z / 820, sd + 3, 3) - 0.36) * 330 * ss(170, 800, a);
    return g;
  }
  /** guarda-corpo nas cabeceiras das pontes e do lado de fora das curvas com aterro */
  private guard(): void {
    const n = Math.floor(this.L / 8);
    for (const side of [1, -1] as const) {
      let a = -1;
      const end = (b: number) => {
        if (a >= 0 && b - a >= 32) this.rails.push({ s0: a, s1: b, side });
        a = -1;
      };
      for (let i = 3; i < n; i++) {
        const s = i * 8;
        const br = this.bridges.some((q) => s > q.s0 - 52 && s < q.s1 + 52);
        const deck = this.bridges.some((q) => s > q.s0 - 1 && s < q.s1 + 1);
        const k = this.K[this.idx(s)];
        const y0 = this.Y[this.idx(s)];
        const fall = Math.abs(k) > 1 / 420 && k * side < 0 && this.terrain(s, side * 17, y0) < y0 - 0.9;
        const no = this.stops.some((q) => Math.abs(q.s - s) < (q.half ?? 45) + 60) || this.ramps.some((r) => r.side === side && s > r.s - 60 && s < r.s + RAMP_LEN + 15);
        if ((br || fall) && !no && !deck) {
          if (a < 0) a = s;
        } else end(deck ? this.bridges.find((q) => s > q.s0 - 1 && s < q.s1 + 1)!.s0 - 0.5 : s);
        if (deck) a = this.bridges.find((q) => s > q.s0 - 1 && s < q.s1 + 1)!.s1 + 0.5;
      }
      end(n * 8);
    }
    this.rails.sort((p, q) => p.s0 - q.s0);
  }
  /** até onde o caminhão vai para o lado (barreira da ponte, guarda-corpo): 0 = livre */
  wall(s: number, lat: number): number {
    if (this.bridges.some((b) => s > b.s0 - 1 && s < b.s1 + 1)) return HALF - 0.1;
    for (const r of this.rails) if (r.side * lat > 0 && s > r.s0 && s < r.s1) return RAIL_LAT - 0.1;
    return 0;
  }
  bridgeAt(s: number): Bridge | null {
    for (const b of this.bridges) if (s > b.s0 - 2 && s < b.s1 + 2) return b;
    return null;
  }
  /** próxima parada depois de s */
  nextStop(s: number): Stop | null {
    for (const st of this.stops) if (st.s > s + 30) return st;
    return null;
  }
  stopAt(s: number, r = 45): Stop | null {
    for (const st of this.stops) if (Math.abs(st.s - s) < r) return st;
    return null;
  }
}
