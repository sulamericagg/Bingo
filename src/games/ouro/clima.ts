/* ============================================================
 *  OURO TRUCK — CLIMA DA VIAGEM (lógica pura): névoa por região, hora e relevo; tempestade com começo e fim; poças.
 *  Tudo sai da semente do frete, do lugar na estrada e da hora do jogo: quem vai no mesmo comboio vê o mesmo.
 *    const c = new Clima(lugar, job.seed, job.hour, job.sky);  c.nevoa(s, hora);  c.chuva(s, seg);  c.agua(s, lat, molhado)
 * ============================================================ */
import { ss } from './aquaplana';

export interface Lugar {
  L: number;
  /** altitude e curvatura da pista em s */
  y(s: number): number;
  k(s: number): number;
  /** pontes (rio) em s */
  rios: number[];
  regiao(s: number): 'campanha' | 'serra' | 'outra';
}
export interface Poca {
  s: number;
  /** meio comprimento (m) e força 0..1 */
  r: number;
  k: number;
}
export interface Raio {
  /** segundos desde a saída */
  t: number;
  /** distância (m) e rumo no mundo (rad) */
  d: number;
  a: number;
}
const h = (a: number, b: number): number => {
  let x = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35);
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d);
  x = Math.imul(x ^ (x >>> 12), 0x297a2d39);
  return ((x ^ (x >>> 15)) >>> 0) / 4294967296;
};
const cl = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
const onda = (x: number, sem: number): number => {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return h(i, sem) * (1 - u) + h(i + 1, sem) * u;
};
const GR = 40;
/** segundos de jogo por hora do dia (drive.ts) */
export const HORA = 260;
/** com que antecedência a tempestade é avisada (m) */
export const AVISO = 3200;
export class Clima {
  readonly pocas: Poca[] = [];
  readonly tempestade: { a: number; b: number; fim: number } | null = null;
  private baixa: Float32Array;
  constructor(private l: Lugar, private seed: number, readonly saida: number, private ceu: 'clear' | 'cloudy' | 'rain') {
    const n = Math.ceil(l.L / GR) + 1;
    const y = Float32Array.from({ length: n }, (_, i) => l.y(i * GR));
    // baixada: quanto a pista está abaixo da vizinhança
    this.baixa = Float32Array.from({ length: n }, (_, i) => {
      let m = 0;
      for (const d of [-22, -14, -7, 7, 14, 22]) m += y[Math.max(0, Math.min(n - 1, i + d))] / 6;
      return ss(0.5, 7, m - y[i]);
    });
    const p = (s: number, r: number, k: number) => {
      const q = this.pocas.at(-1);
      if (s > 260 && s < l.L - 260 && (!q || s - q.s > 150) && !l.rios.some((o) => Math.abs(o - s) < 45)) this.pocas.push({ s, r, k });
    };
    // fundo de baixada (menor altura em 160 m) e saída de curva
    for (let i = 5; i < n - 5; i++) {
      const s = i * GR;
      let menor = true;
      for (let d = -4; d <= 4; d++) if (d && (y[i + d] < y[i] || (y[i + d] === y[i] && d < 0))) menor = false;
      const k0 = Math.abs(l.k(s - 50));
      if (menor && y[i - 4] + y[i + 4] - 2 * y[i] > 0.5) p(s, 26 + 20 * h(i, seed), 0.75 + 0.25 * h(i, seed + 1));
      else if (k0 > 0.0022 && Math.abs(l.k(s)) < k0 * 0.5) p(s, 20 + 12 * h(i, seed + 2), 0.5 + 0.35 * h(i, seed + 3));
    }
    const sorte = h(seed, 71);
    if (l.L > 6500 && ((ceu === 'rain' && sorte < 0.6) || (ceu === 'cloudy' && sorte < 0.25))) {
      const a = 2 * AVISO * 0.62 + (l.L * 0.62 - 2 * AVISO * 0.62) * h(seed, 72);
      // quem espera no posto vê passar: uns 5 minutos depois da hora em que se chegaria lá sem parar
      (this as { tempestade: Clima['tempestade'] }).tempestade = { a, b: Math.min(l.L - 500, a + 3600 + 1600 * h(seed, 73)), fim: a / 18 + 300 };
    }
  }
  private at(s: number): number {
    const x = cl(s / GR, 0, this.baixa.length - 1.001);
    const i = Math.floor(x);
    return this.baixa[i] + (this.baixa[i + 1] - this.baixa[i]) * (x - i);
  }
  /** segundos desde a saída, pela hora do jogo */
  seg(hora: number): number {
    return ((hora - this.saida + 48) % 24) * HORA;
  }
  /** quanto a hora ajuda a névoa neste lugar, 0..1; de uma região para a outra muda em 1 km, sem degrau */
  hora(s: number, hora: number): number {
    let m = 0;
    for (let d = -500; d <= 500; d += 100) m += this.horaEm(this.l.regiao(s + d), s, hora) * (1 - Math.abs(d) / 600);
    return m / 6;
  }
  private horaEm(r: 'campanha' | 'serra' | 'outra', s: number, hora: number): number {
    const { seed } = this;
    if (r === 'serra') return h(seed, 11) < 0.55 ? 0.45 + 0.5 * onda(hora * 1.3, seed + 5) : 0;
    const rio = Math.max(0, ...this.l.rios.map((o) => 1 - Math.abs(o - s) / 700));
    const quer = ss(-0.12, 0.12, (r === 'campanha' ? 0.68 : 0.2 + 0.4 * ss(0, 0.6, rio)) - h(seed, 12));
    if (!quer) return 0;
    // entra no fim da noite, cheia de madrugada, sai com o sol; um dia em cada quatro segura até o meio da manhã
    const fim = h(seed, 13) < 0.27 ? 10.3 : 7.9;
    const t = (hora + 12) % 24;
    return quer * ss(9.3 + 1.6 * h(seed, 14), 13.4, t) * (1 - ss(fim + 12 - 1.5, fim + 12, t));
  }
  /** 0 limpo … 1 o pior trecho (uns 50 m de visão): bancos, mais fechada na baixada, no rio e na várzea */
  nevoa(s: number, hora: number): number {
    const t = this.hora(s, hora);
    if (t < 0.005) return 0;
    const rio = Math.max(0, ...this.l.rios.map((o) => 1 - Math.abs(o - s) / 420));
    const banco = ss(0.34, 0.8, onda(s / 430, this.seed + 21) * 0.7 + onda(s / 150, this.seed + 22) * 0.3);
    return t * cl(0.13 + 0.5 * banco + 0.42 * this.at(s) + 0.4 * ss(0, 1, rio)) * (this.ceu === 'rain' ? 0.35 : 1);
  }
  /** força da tempestade em s, `seg` segundos depois da saída */
  storm(s: number, seg: number): number {
    const q = this.tempestade;
    return q ? ss(q.a - 500, q.a + 700, s) * (1 - ss(q.b - 700, q.b + 500, s)) * (1 - ss(q.fim, q.fim + 90, seg)) : 0;
  }
  /** pancada de passagem em viagem que saiu com sol ou nublado: mesmo lugar para todo o comboio */
  private pancada(k: number): number {
    if (h(this.seed, 74) > (this.ceu === 'cloudy' ? 0.6 : 0.28)) return 0;
    const a = 0.12 + 0.45 * h(this.seed, 75);
    return (0.35 + 0.3 * h(this.seed, 76)) * ss(a, a + 0.04, k) * (1 - ss(a + 0.18, a + 0.25, k));
  }
  chuva(s: number, seg: number): number {
    const k = s / this.l.L;
    const base = this.ceu === 'rain' ? 0.25 + 0.4 * ss(0.08, 0.2, k) * (1 - ss(0.72, 0.85, k)) : this.pancada(k);
    return base + (1 - base) * this.storm(s, seg);
  }
  /** metros até a tempestade começar, se ainda vai pegar quem está em s */
  falta(s: number, seg: number): number | null {
    const q = this.tempestade;
    return q && s < q.a && q.a - s < AVISO && seg < q.fim ? q.a - s : null;
  }
  /** poça em s, 0..1, com beira que some aos poucos */
  poca(s: number): number {
    let m = 0;
    for (const p of this.pocas) if (Math.abs(p.s - s) < p.r) m = Math.max(m, p.k * (1 - ss(0.35, 1, Math.abs(p.s - s) / p.r)));
    return m;
  }
  /** altura da água (mm) sob a roda; `molhado` 0..1 é a água que a pista já juntou */
  agua(s: number, lat: number, molhado: number): number {
    const tr = Math.exp(-(((Math.abs(Math.abs(lat) - 1.9) - 0.95) / 0.34) ** 2));
    return molhado * molhado * (0.5 + 1.3 * tr + 6.4 * this.poca(s));
  }
  /** raio que cai em [t0, t1): um a cada 9 a 20 s, nunca dois juntos */
  raio(s: number, t0: number, t1: number): Raio | null {
    const i = Math.floor(t1 / 14.5);
    const t = (i + 0.38 * h(i, this.seed + 31)) * 14.5;
    if (t < t0 || t >= t1) return null;
    const k = this.storm(s, t1);
    return k < 0.25 || h(i, this.seed + 32) > 0.4 + 0.6 * k ? null : { t, d: 700 + 3600 * h(i, this.seed + 33) * (1.3 - 0.6 * k), a: h(i, this.seed + 34) * 6.283 };
  }
}
/** visão (m) que a névoa deixa */
export const visao = (n: number): number => (n < 0.02 ? 900 : 1.73 / (0.0022 + 0.0325 * n));
