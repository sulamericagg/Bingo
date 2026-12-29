/* ============================================================
 *  SUSPENSÃO DE VERDADE — um corpo (cavalo ou reboque) em cima dos eixos dele. Cada eixo tem massa própria, sobe, desce e
 *  inclina inteiro; por baixo a mola do pneu (só empurra: a roda pode sair do chão), por cima o feixe ou a bolsa, com batente
 *  macio, cinta que segura a queda e amortecedor que abre mais duro do que fecha. Eixos do mesmo grupo dividem o peso num
 *  balancim: um sobe, o outro desce, e o quadro sente só a média. O quadro torce entre a frente e a traseira.
 *  Unidades: tonelada, metro, segundo (força em kN). Nada de alocação por passo.
 *    const c = new Susp(numeros);  c.rest(massa, centro, ganchos);  c.plane(...);  c.step(h, ax, ay);
 *  Tudo é medido a partir do plano onde a física põe o caminhão; a velocidade é a do mundo: o corpo tem inércia de verdade.
 * ============================================================ */
const G = 9.81;
const T = Math.PI * 2;
export interface AxleRide {
  /** posição ao longo do corpo e meia-bitola */
  z: number;
  hw: number;
  /** raio da roda */
  r: number;
  /** mesmo número = mesmo balancim */
  g: number;
  /** peso do eixo com as rodas (t) e mola de cada lado do pneu (kN/m) */
  mu: number;
  kt: number;
  /** quanto a roda pode subir até o para-lama e descer até a cinta (m) */
  up: number;
  down: number;
  /** dureza de inclinar (kN·m/rad) */
  kr: number;
}
export interface BodyRide {
  axles: AxleRide[];
  /** peso em cima das molas, vazio (t), centro (z) e altura dele sobre os eixos */
  m: number;
  cg: number;
  h: number;
  /** quanto o corpo resiste a empinar e a inclinar: raio de giro² (m²) */
  ry2: number;
  rx2: number;
  /** balanço (vezes por segundo) e amortecedor (fechando, abrindo; 1 = não balança), vazio e cheio */
  hz: [number, number];
  bump: [number, number];
  rebound: [number, number];
  /** carga que deixa "cheio" (t) */
  full: number;
  /** torção do quadro: vezes por segundo (alto = duro) */
  twist: number;
  /** quanto a freada e a arrancada mexem com ele (1 = o que a conta dá) */
  dive: number;
  /** quanto a curva deita o corpo (1 = o que a conta dá com a mola mole) */
  curva: number;
  /** quanto o feixe cede com o peso (0 = bolsa de ar que nivela, 1 = mola pura) */
  sag: number;
  /** altura do centro da carga acima do centro do reboque vazio */
  tall?: number;
}
/** quanto o corpo é segurado no lugar ao subir e empinar (1 = amortecimento crítico) */
const SEGURA = 0.75;
/** o corpo só acompanha a inclinação do chão que dura mais do que 1/DEITA segundos */
const DEITA = 1.8;
const lim = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export class Susp {
  readonly n: number;
  /** corpo: altura no centro, nariz (+ = para baixo), inclinação na frente e na traseira (+ = esquerda sobe); já com o que cedeu de peso */
  y = 0;
  pitch = 0;
  front = 0;
  back = 0;
  vy = 0;
  vp = 0;
  private vf = 0;
  private vb = 0;
  /** eixos: altura (0 = pneu redondo encostado no plano) e inclinação */
  readonly w: Float64Array;
  readonly t: Float64Array;
  readonly vw: Float64Array;
  readonly vt: Float64Array;
  /** chão embaixo de cada roda [eixo × 2 + (0 esquerda, 1 direita)] e a força do pneu agora (kN) */
  readonly gr: Float64Array;
  private g0: Float64Array;
  readonly f: Float64Array;
  /** peso parado em cima de cada eixo (sem contar o eixo) e quanto o pneu amassa com ele */
  readonly load: Float64Array;
  readonly give: Float64Array;
  /** quanto a mola já cedeu parada */
  private sunk: Float64Array;
  /** peso em cada eixo com o corpo vazio: daí para cima a mola cede (a primeira conta de peso é a do vazio) */
  private bare: Float64Array;
  known = false;
  private plan: Float64Array;
  mass: number;
  /** repouso do corpo */
  y0 = 0;
  p0 = 0;
  private fill = 0;
  private hz = 1.5;
  private zb = 0.2;
  private zr = 0.4;
  /** centro e altura do peso com a carga de agora */
  cg: number;
  high: number;
  private Iy = 1;
  private If = 1;
  private Ib = 1;
  private giro = 16;
  /** forças de fora neste passo: para cima (kN), nariz para baixo e inclinação na frente e atrás (kN·m) */
  fy = 0;
  fp = 0;
  ff = 0;
  fb = 0;
  private started = false;
  private groups: number;
  private ge: Float64Array;
  private gn: Float64Array;
  constructor(readonly o: BodyRide) {
    const n = (this.n = o.axles.length);
    const a = () => new Float64Array(n);
    this.w = a();
    this.t = a();
    this.vw = a();
    this.vt = a();
    this.load = a();
    this.give = a();
    this.sunk = a();
    this.bare = a();
    this.gr = new Float64Array(n * 2);
    this.g0 = new Float64Array(n * 2);
    this.f = new Float64Array(n * 2);
    this.plan = new Float64Array(n + 3);
    this.groups = 1 + Math.max(0, ...o.axles.map((q) => q.g));
    this.ge = new Float64Array(this.groups);
    this.gn = new Float64Array(this.groups);
    for (const q of o.axles) this.gn[q.g]++;
    this.mass = o.m;
    this.cg = o.cg;
    this.high = o.h;
  }
  /** altura do corpo em z, no meio e de lado */
  at(z: number): number {
    return this.y - (z - this.cg) * this.pitch;
  }
  /** velocidade para cima do corpo em z */
  vat(z: number): number {
    return this.vy - (z - this.cg) * this.vp;
  }
  /** `load` = carga (t) em cima deste corpo, com centro em `lz`; `pin` = altura parada do que o segura na frente (nulo = cavalo) em `pz`;
   *  `rest` = peso (kN) que o reboque de trás põe em `rz`. Devolve o peso que este põe no da frente (kN) */
  rest(load: number, lz: number, pin: number | null, pz: number, rest: number, rz: number): number {
    const { o, n } = this;
    const m = (this.mass = o.m + load);
    const cg = (o.m * o.cg + load * lz) / m;
    // o centro muda de lugar com a carga: a altura do corpo continua a mesma
    this.y += (this.cg - cg) * this.pitch;
    this.vy += (this.cg - cg) * this.vp;
    this.cg = cg;
    this.high = o.h + (o.tall ?? 0) * (load / m);
    this.fill = lim(load / o.full + rest / (o.full * G), 0, 1.2);
    const k = Math.min(1, this.fill);
    this.hz = mix(o.hz[0], o.hz[1], k);
    this.zb = mix(o.bump[0], o.bump[1], k);
    this.zr = mix(o.rebound[0], o.rebound[1], k);
    this.Iy = m * o.ry2;
    this.If = m * o.rx2 * 0.4;
    this.Ib = m * o.rx2 * 0.6;
    this.giro = lim((o.axles.reduce((a, q) => a + q.kr, 0) / (m * o.rx2) - (G * this.high) / o.rx2) / DEITA, 8, 60);
    // peso em cada eixo: dois apoios (o eixo da frente ou o pino, e o grupo de trás)
    let za = pz;
    let zc = 0;
    let nc = 0;
    let na = 0;
    if (pin === null) za = 0;
    for (const q of o.axles) {
      if (pin === null && q.g === 0) (za += q.z), na++;
      else (zc += q.z), nc++;
    }
    if (na) za /= na;
    zc /= nc || 1;
    const all = m * G + rest;
    const fwd = nc ? lim((m * G * (cg - zc) + rest * (rz - zc)) / (za - zc), all * 0.02, all * 0.98) : all;
    for (let i = 0; i < n; i++) {
      const q = o.axles[i];
      const W = (this.load[i] = Math.max(2, pin === null && q.g === 0 ? fwd / na : (all - fwd) / nc));
      this.give[i] = (W + q.mu * G) / (2 * q.kt);
      if (!this.known) this.bare[i] = W;
      this.sunk[i] = Math.min(q.up * 0.25, Math.max(0, ((W - this.bare[i]) / this.stiff(i)) * o.sag));
    }
    // onde o corpo descansa: o que o pneu e a mola cederam em cada apoio
    const low = (front: boolean) => {
      let s = 0;
      let c = 0;
      for (let i = 0; i < n; i++) if ((pin === null && o.axles[i].g === 0) === front) (s -= this.give[i] + this.sunk[i]), c++;
      return c ? s / c : 0;
    };
    const ya = pin === null ? low(true) : pin;
    const yc = nc ? low(false) : ya;
    const p0 = nc ? -(ya - yc) / (za - zc) : 0;
    this.p0 = p0;
    this.y0 = yc - (cg - zc) * p0;
    if (!this.started) {
      this.y = this.y0;
      this.pitch = p0;
      for (let i = 0; i < n; i++) this.w[i] = -this.give[i];
    }
    return fwd;
  }
  private stiff(i: number): number {
    const w = T * this.hz;
    return (this.load[i] / G) * w * w;
  }
  /** tudo parado no lugar: partida, guincho, volta à pista */
  still(): void {
    this.started = false;
    this.y = this.y0;
    this.pitch = this.p0;
    this.front = this.back = this.vy = this.vp = this.vf = this.vb = 0;
    for (let i = 0; i < this.n; i++) {
      this.w[i] = -this.give[i];
      this.t[i] = this.vw[i] = this.vt[i] = 0;
    }
  }
  /** o plano do desenho andou (altura no eixo z = 0, subida, inclinação e nariz): o corpo fica onde estava no mundo. h = tempo do passo */
  plane(y: number, pitch: number, roll: number, h: number): void {
    const { o, n, plan: P } = this;
    const up = -Math.tan(pitch);
    const c = y + up * this.cg;
    const first = !this.started;
    const jump = Math.abs(c - P[n]) > 0.35 || Math.abs(roll - P[n + 2]) > 0.2 || Math.abs(pitch - P[n + 1]) > 0.2;
    if (first || jump) {
      this.started = true;
      if (!first && jump) {
        this.vy = this.vp = this.vf = this.vb = 0;
        this.vw.fill(0);
      }
      this.climb = this.trend = 0;
    } else {
      const dy = c - P[n];
      this.climb = dy / h;
      this.trend += (this.climb - this.trend) * h * 2.2;
      const dp = pitch - P[n + 1];
      const dr = roll - P[n + 2];
      if (this.cold) {
        // acabou de ser posto na pista andando: começa com a velocidade do chão
        this.cold = false;
        this.vy = this.trend = dy / h;
        this.vp = dp / h;
        for (let i = 0; i < n; i++) this.vw[i] = (y + up * o.axles[i].z - P[i]) / h;
      }
      this.y -= dy;
      this.pitch -= dp;
      this.front -= dr;
      this.back -= dr;
      for (let i = 0; i < n; i++) {
        this.w[i] -= y + up * o.axles[i].z - P[i];
        this.t[i] -= dr;
      }
    }
    if (first) this.cold = true;
    P[n] = c;
    P[n + 1] = pitch;
    P[n + 2] = roll;
    for (let i = 0; i < n; i++) P[i] = y + up * o.axles[i].z;
    if (first) this.g0.set(this.gr);
  }
  private cold = false;
  /** aperto da mola do eixo i agora, contado do repouso (m) */
  squeeze(i: number): number {
    return this.w[i] + this.give[i] - (this.at(this.o.axles[i].z) - this.y0 + (this.o.axles[i].z - this.cg) * this.p0);
  }
  /** quanto a roda subiu para dentro do para-lama, contado do desenho (m) */
  rise(i: number): number {
    return this.w[i] - this.at(this.o.axles[i].z);
  }
  get roll(): number {
    return this.front * 0.35 + this.back * 0.65;
  }
  /** quanto o corpo em z cede a uma força para cima ali (1/t) e a um giro na frente ou atrás */
  soft(z: number): number {
    return 1 / this.mass + (z - this.cg) ** 2 / this.Iy;
  }
  loose(front: boolean): number {
    return 1 / (front ? this.If : this.Ib);
  }
  /** força para cima F em z (kN) */
  push(z: number, F: number): void {
    this.fy += F;
    this.fp -= F * (z - this.cg);
  }
  /** um pedaço de passo. ax = para a frente, ay = para a esquerda (m/s²); k = fração do passo já andada pelo chão (o chão entra aos poucos) */
  step(h: number, ax: number, ay: number, k: number): void {
    const { o, n, w, t, vw, vt, gr, g0, f, ge, gn, load } = this;
    const m = this.mass;
    const om = T * this.hz;
    let fy = this.fy;
    let fp = this.fp - m * ax * this.high * o.dive;
    // a massa grande quer ficar onde está: isto segura o corpo contra o mundo (não contra a roda), e quem trabalha é o eixo
    fy -= m * 2 * SEGURA * om * (this.vy - this.trend);
    fp -= this.Iy * 2 * SEGURA * om * this.vp;
    let ff = this.ff + 0.4 * m * this.high * (ay * o.curva + G * this.front) - this.If * this.giro * this.vf;
    let fb = this.fb + 0.6 * m * this.high * (ay * o.curva + G * this.back) - this.Ib * this.giro * this.vb;
    ge.fill(0);
    for (let i = 0; i < n; i++) ge[o.axles[i].g] += this.squeeze(i) / gn[o.axles[i].g];
    for (let i = 0; i < n; i++) {
      const q = o.axles[i];
      const a = q.z - this.cg;
      const W = load[i];
      const mi = W / G;
      const ks = mi * om * om;
      const c = this.squeeze(i);
      const v = vw[i] - (this.vy - a * this.vp);
      // balancim: a força vem da média do grupo; um resto é da folha de cada um
      const own = gn[q.g] > 1 ? 0.16 : 1;
      let F = ks * (ge[q.g] * (1 - own) + c * own) + 2 * (v > 0 ? this.zb : this.zr) * om * mi * v;
      const soft = q.up * 0.45;
      const up = this.rise(i);
      if (up > soft) F += (3.2 * (W + 18) * (up - soft) ** 2) / (q.up - soft) ** 2;
      // a mola só empurra; a cinta puxa quando a roda pende demais
      F = Math.max(-W, F);
      if (c < -q.down) F += (W + 25) * 14 * (c + q.down);
      fy += F;
      fp -= F * a;
      const rear = q.g > 0 || this.groups < 2;
      const rb = rear ? this.back : this.front;
      const vr = rear ? this.vb : this.vf;
      const kr = q.kr * (0.75 + 0.25 * Math.min(1, this.fill));
      const lean = t[i] - rb;
      const most = (q.up * 0.62) / q.hw;
      const over = Math.max(0, Math.abs(lean) - most * 0.45);
      const M = kr * (lean + Math.sign(lean) * 9 * over) + Math.min(0.075 * kr, ((rear ? this.Ib : this.If) * 0.3) / (h * n)) * (vt[i] - vr);
      if (rear) fb += M;
      else ff += M;
      // o pneu: só empurra o chão
      const ct = 0.12 * Math.sqrt(q.kt * q.mu * 2);
      let L = 0;
      let R = 0;
      for (let s = 0; s < 2; s++) {
        const j = i * 2 + s;
        const e = s ? -q.hw : q.hw;
        const gy = g0[j] + (gr[j] - g0[j]) * k;
        const d = gy - (w[i] + e * t[i]);
        let X = 0;
        if (d > 0) X = Math.max(0, q.kt * d * (1 + 3 * d) - ct * (vw[i] + e * vt[i] - (this.climb + (gr[j] - g0[j]) * 120)));
        f[j] = X;
        if (s) R = X;
        else L = X;
      }
      // a borracha come o resto da pancada: roda nenhuma é atirada longe
      vw[i] = Math.min(vw[i] + ((L + R - F - W) / q.mu - G) * h, this.climb + 1.7);
      vt[i] += (((L - R) * q.hw - M) / (q.mu * 0.75)) * h;
    }
    const kw = T * o.twist;
    const tw = this.If * (kw * kw * (this.back - this.front) + 0.5 * kw * (this.vb - this.vf));
    this.fy = this.fp = this.ff = this.fb = 0;
    this.vy = lim(this.vy + (fy / m) * h, this.trend - 1.1, this.trend + 0.9);
    this.vp += (fp / this.Iy) * h;
    this.vf += ((ff + tw) / this.If) * h;
    this.vb += ((fb - tw) / this.Ib) * h;
    this.y += this.vy * h;
    this.pitch += this.vp * h;
    this.front = lim(this.front + this.vf * h, -0.17, 0.17);
    this.back = lim(this.back + this.vb * h, -0.17, 0.17);
    for (let i = 0; i < n; i++) {
      const q = o.axles[i];
      w[i] += vw[i] * h;
      t[i] += vt[i] * h;
      const rear = q.g > 0 || this.groups < 2;
      const rb = rear ? this.back : this.front;
      const vr = rear ? this.vb : this.vf;
      // fim do curso: daqui a roda não passa, em nenhum lado. O que sobra da pancada vai para o corpo
      const most = (q.up * 0.62) / q.hw;
      const e = t[i] - rb;
      if (Math.abs(e) > most) {
        t[i] = rb + Math.sign(e) * most;
        if ((vt[i] - vr) * e > 0) vt[i] = vr;
      }
      const top = q.up - Math.abs(t[i] - rb) * q.hw;
      const c = this.rise(i);
      if (c > top) {
        w[i] -= c - top;
        const a = q.z - this.cg;
        const v = vw[i] - (this.vy - a * this.vp);
        if (v > 0) {
          const J = v / (1 / q.mu + 1 / m + (a * a) / this.Iy);
          vw[i] -= J / q.mu;
          this.vy += J / m;
          this.vp -= (J * a) / this.Iy;
        }
      }
    }
  }
  /** velocidade do plano para cima (o pneu amortece contra o chão, não contra o mundo parado) */
  climb = 0;
  /** a subida da estrada sem as ondulações: é ela que o corpo acompanha */
  trend = 0;
  /** fim do passo inteiro */
  done(): void {
    this.g0.set(this.gr);
  }
  /** força do pneu em relação ao peso parado: 0 = no ar, 1 = normal, 3 = pancada */
  hit(i: number, s: number): number {
    return (this.f[i * 2 + s] * 2) / (this.load[i] + this.o.axles[i].mu * G);
  }
  get finite(): boolean {
    return Number.isFinite(this.y + this.pitch + this.front + this.back + this.w[0]);
  }
}
