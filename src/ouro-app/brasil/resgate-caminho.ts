/* ============================================================
 *  RESGATE — CAMINHOS: tudo sai só do tempo, então a cena pode começar em qualquer instante.
 *  `curva` passa pelos nós sem passar do ponto; `Caminho` é por onde anda o eixo de trás de um veículo (o rumo é a
 *  tangente: roda não escorrega de lado), de frente ou de ré.
 *  Referencial do lugar: u = para a frente do caminhão tombado, w = para o lado da faixa dele, rumo 0 = +u, π/2 = +w.
 * ============================================================ */
export type No = [t: number, v: number];
export const sat = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
export const ss = (a: number, b: number, x: number): number => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

/** cúbica que respeita os nós: onde os valores param, ela para; nunca volta sozinha */
export function curva(n: No[]): (t: number) => number {
  const N = n.length;
  const d = n.slice(1).map((q, i) => (q[1] - n[i][1]) / (q[0] - n[i][0]));
  const m = n.map((_, i) => (i === 0 ? d[0] : i === N - 1 ? d[N - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (t) => {
    if (t <= n[0][0]) return n[0][1];
    if (t >= n[N - 1][0]) return n[N - 1][1];
    let i = 0;
    while (t > n[i + 1][0]) i++;
    const h = n[i + 1][0] - n[i][0];
    const k = (t - n[i][0]) / h;
    const k2 = k * k;
    const k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * n[i][1] + (k3 - 2 * k2 + k) * h * m[i] + (3 * k2 - 2 * k3) * n[i + 1][1] + (k3 - k2) * h * m[i + 1];
  };
}

export interface Ponto {
  u: number;
  w: number;
  /** rumo */
  r: number;
  /** metros rodados (de ré desconta) e curva do caminho (1/raio, com sinal) */
  d: number;
  c: number;
}
export interface Trecho {
  t0: number;
  t1: number;
  /** aonde chega */
  ate: [u: number, w: number, r: number];
  re?: boolean;
  /** velocidade no começo e no fim (m/s); sem dizer, parado */
  v0?: number;
  v1?: number;
}
const M = 48;
interface Pronto extends Trecho { L: number; d0: number; p: Float32Array }
export class Caminho {
  private l: Pronto[] = [];
  readonly fim: number;
  constructor(readonly de: [number, number, number], trechos: Trecho[]) {
    let a = de;
    let d0 = 0;
    for (const q of trechos) {
      const b = q.ate;
      const g = q.re ? -1 : 1;
      const T = Math.hypot(b[0] - a[0], b[1] - a[1]) * g;
      // u, w, rumo, comprimento até aqui
      const p = new Float32Array((M + 1) * 4);
      let L = 0;
      for (let i = 0; i <= M; i++) {
        const k = i / M;
        const [k2, k3] = [k * k, k * k * k];
        const f = (j: 0 | 1, ta: number, tb: number) => (2 * k3 - 3 * k2 + 1) * a[j] + (k3 - 2 * k2 + k) * ta + (3 * k2 - 2 * k3) * b[j] + (k3 - k2) * tb;
        const g1 = (j: 0 | 1, ta: number, tb: number) => (6 * k2 - 6 * k) * a[j] + (3 * k2 - 4 * k + 1) * ta + (6 * k - 6 * k2) * b[j] + (3 * k2 - 2 * k) * tb;
        const [ca, sa, cb, sb] = [Math.cos(a[2]) * T, Math.sin(a[2]) * T, Math.cos(b[2]) * T, Math.sin(b[2]) * T];
        const u = f(0, ca, cb);
        const w = f(1, sa, sb);
        if (i) L += Math.hypot(u - p[i * 4 - 4], w - p[i * 4 - 3]);
        p.set([u, w, Math.atan2(g1(1, sa, sb) * g, g1(0, ca, cb) * g), L], i * 4);
      }
      this.l.push({ ...q, L, d0, p });
      d0 += L * g;
      a = b;
    }
    this.fim = trechos[trechos.length - 1].t1;
  }
  em(t: number): Ponto {
    let q = this.l[0];
    for (const x of this.l) if (t >= x.t0) q = x;
    const T = q.t1 - q.t0;
    const k = sat((t - q.t0) / T);
    // tempo → metros, com as velocidades pedidas nas pontas
    const m0 = Math.min(3, ((q.v0 ?? 0) * T) / q.L);
    const m1 = Math.min(3, ((q.v1 ?? 0) * T) / q.L);
    const [k2, k3] = [k * k, k * k * k];
    const e = sat((k3 - 2 * k2 + k) * m0 + (3 * k2 - 2 * k3) + (k3 - k2) * m1);
    const at = this.ponto(q, e * q.L);
    const sobra = t > q.t1 && q.v1 && q === this.l[this.l.length - 1] ? (t - q.t1) * q.v1 : 0;
    if (sobra) (at.u += Math.cos(at.r) * sobra), (at.w += Math.sin(at.r) * sobra), (at.d += sobra);
    return at;
  }
  private ponto(q: Pronto, s: number): Ponto {
    const { p } = q;
    let i = 0;
    while (i < M - 1 && p[i * 4 + 7] < s) i++;
    const a = i * 4;
    const k = sat((s - p[a + 3]) / (p[a + 7] - p[a + 3] || 1));
    const dr = Math.atan2(Math.sin(p[a + 6] - p[a + 2]), Math.cos(p[a + 6] - p[a + 2]));
    return { u: lerp(p[a], p[a + 4], k), w: lerp(p[a + 1], p[a + 5], k), r: p[a + 2] + dr * k, d: q.d0 + s * (q.re ? -1 : 1), c: (dr / (p[a + 7] - p[a + 3] || 1)) * (q.re ? -1 : 1) };
  }
  /** ponto a tantos metros do começo do trecho i; antes do começo segue reto para trás (quem vem rebocado) */
  noTrecho(i: number, s: number): Ponto {
    const q = this.l[i];
    if (s <= 0) return { u: q.p[0] + Math.cos(q.p[2]) * s, w: q.p[1] + Math.sin(q.p[2]) * s, r: q.p[2], d: s, c: 0 };
    if (s > q.L) { const a = this.ponto(q, q.L); return { ...a, u: a.u + Math.cos(a.r) * (s - q.L), w: a.w + Math.sin(a.r) * (s - q.L), d: s }; }
    return { ...this.ponto(q, s), d: s };
  }
  /** ponto a tantos metros do começo de tudo (só de frente); depois do fim, segue reto */
  ao(s: number): Ponto {
    let i = 0;
    while (i < this.l.length - 1 && s > this.l[i + 1].d0) i++;
    return { ...this.noTrecho(i, s - this.l[i].d0), d: s };
  }
  /** metros já rodados desde o começo do trecho i */
  desde(i: number, t: number): number {
    return this.em(t).d - this.l[i].d0;
  }
}
