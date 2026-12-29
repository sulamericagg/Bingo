/* ============================================================
 *  CIDADE DE VERDADE — o pedaço da viagem que passa na frente da cidade, em tamanho real (1:1), tirado do mapa
 *  (scripts/brasil/5-cidade.py): por onde a BR vai em cada sentido, onde ela se abre em duas pistas, as ruas que
 *  chegam nela, os canteiros, a primeira fila de casas, o viaduto, a ponte, o posto e o pátio de carga (o mesmo
 *  chão para quem chega e para quem sai).
 *  O mapa é guardado em metros (x leste, y norte); aqui vira (s, lado) da pista que se dirige.
 * ============================================================ */
import { CIDADES_REAIS } from './dados/cidades';

export interface EixoCru {
  de: string[];
  para: string[];
  d0: number;
  d1: number;
  n: number;
  xy: string;
  /** [começo, fim, rio de, rio até] */
  pontes: number[][];
  /** [onde, ângulo com a pista (graus), 0 trem no nível da pista · 1 trem por cima · 2 rua por cima, largura (dm)] */
  trilho: number[][];
  lombada: number[];
  sinal: number[];
  /** [onde, lado, 1 = visto de trás para a frente] */
  patio?: number[] | null;
  posto?: number | null;
  /** casas ao longe, a cada 100 m: um algarismo por lado (esquerda, direita) */
  fundo: string;
}
export interface Cru {
  id: string;
  eixos: EixoCru[];
  vias: string;
  ilhas: string;
  predios: string;
}
/** 0 rodovia · 1 alça · 2 rua de asfalto · 3 calçamento · 4 terra */
export interface Via {
  cl: number;
  w: number;
  mao: boolean;
  /** quem chega na rodovia por cada ponta: 0 nada · 1 dá a preferência · 2 para */
  fim: [number, number];
  /** por ponto: 1/2 = borda esquerda/direita dentro de outra pista; 4/8 = leva meio-fio */
  f: Uint8Array;
  S: Float32Array;
  L: Float32Array;
}
export interface Predio {
  s: number;
  lat: number;
  /** rumo do lado comprido em relação à pista (rad) */
  g: number;
  l: number;
  w: number;
  /** 0 casa · 1 igreja · 2 silo · 3 posto · 4 hotel */
  tipo: number;
  andares: number;
}
export interface Ilha {
  S: Float32Array;
  L: Float32Array;
  /** meio e área */
  s: number;
  lat: number;
  area: number;
}
const CELULA = 3;
const LADO = 105;
/** o caminhão nasce nesta distância antes do galpão, e o galpão fica a tanto do fim da viagem */
export const ANTES_PATIO = 26;
function* ints(b64: string): Generator<number, number> {
  const b = atob(b64);
  for (let p = 0; p < b.length; ) {
    let x = 0;
    let m = 1;
    for (;;) {
      const c = b.charCodeAt(p++);
      x += (c & 127) * m;
      if (c < 128) break;
      m *= 128;
    }
    yield x % 2 ? -(x + 1) / 2 : x / 2;
  }
  return 0;
}
const pega = (g: Generator<number, number>) => g.next().value;
function traco(g: Generator<number, number>, n: number): Float64Array {
  const o = new Float64Array(n * 2);
  let x = 0;
  let y = 0;
  for (let i = 0; i < n; i++) {
    x += pega(g);
    y += pega(g);
    o[i * 2] = x / 10;
    o[i * 2 + 1] = y / 10;
  }
  return o;
}
const eixoXY = (q: EixoCru) => traco(ints(q.xy), q.n);
export const temReal = (id: string): boolean => id in CIDADES_REAIS;

export class Urb {
  /** o caminho de quem dirige, a cada 10 m */
  readonly P: Float64Array;
  readonly n: number;
  /** rumo de cada ponto (0 = norte, cresce para oeste, igual à pista do jogo) */
  readonly H: Float64Array;
  /** quanto a outra mão está à esquerda (m): 0 = pista simples */
  readonly D: Float32Array;
  /** o mesmo, sem a emenda na frente do pátio */
  private D0: Float32Array;
  /** passo do ponto da cidade na rede */
  readonly no: number;
  readonly cru: Cru;
  readonly eixo: EixoCru;
  /** passo onde fica o meio do galpão, lado da pista, e se é visto ao contrário */
  readonly patio: { i: number; lado: 1 | -1; vira: boolean } | null;
  /** onde cai na viagem */
  s0 = 0;
  /** metros reais que ela cobre */
  r0 = 0;
  r1 = 0;
  /** onde a BR se abre em duas (s de começo e fim) */
  trevos: [number, number][] = [];
  private i0: number;
  constructor(readonly id: string, readonly modo: 'passa' | 'sai' | 'chega', e: number) {
    const C = (this.cru = CIDADES_REAIS[id]);
    const E = (this.eixo = C.eixos[e]);
    let P = eixoXY(E);
    const ip = E.patio ? Math.round(E.patio[0] / 10) : -1;
    const a = modo === 'sai' ? ip - ANTES_PATIO : 0;
    this.i0 = a;
    this.P = P = P.slice(a * 2);
    const n = (this.n = P.length / 2);
    this.patio = E.patio ? { i: ip - a, lado: E.patio[1] as 1 | -1, vira: !!E.patio[2] } : null;
    this.no = Math.max(0, Math.min(n - 1, Math.round(E.d0 / 10) - a));
    this.H = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const p = Math.max(0, i - 1);
      const q = Math.min(n - 1, i + 1);
      this.H[i] = Math.atan2(-(P[q * 2] - P[p * 2]), P[q * 2 + 1] - P[p * 2 + 1]);
      if (i) while (Math.abs(this.H[i] - this.H[i - 1]) > Math.PI) this.H[i] += this.H[i] < this.H[i - 1] ? Math.PI * 2 : -Math.PI * 2;
    }
    // a outra mão, medida da nossa: qualquer caminho do mapa que venha ao contrário
    const D = (this.D = new Float32Array(n));
    const outros = C.eixos.filter((q) => q !== E && ((q.de.some((x) => E.para.includes(x)) || q.para.some((x) => E.de.includes(x))))).map(eixoXY);
    for (let i = 0; i < n; i++) {
      const c = Math.cos(this.H[i]);
      const s = Math.sin(this.H[i]);
      let best = 1e9;
      let lat = 0;
      for (const Q of outros)
        for (let k = 0; k < Q.length / 2 - 1; k++) {
          const ax = Q[k * 2] - P[i * 2];
          const ay = Q[k * 2 + 1] - P[i * 2 + 1];
          if (Math.abs(ax) + Math.abs(ay) > 110) continue;
          const bx = Q[k * 2 + 2] - Q[k * 2];
          const by = Q[k * 2 + 3] - Q[k * 2 + 1];
          // frente = (−sen, cos) no mapa; só vale quem vem
          if (-s * bx + c * by > -2) continue;
          const f0 = -s * ax + c * ay;
          const f1 = f0 - s * bx + c * by;
          if (f0 * f1 > 0 && Math.abs(f0) > 1e-6) continue;
          const t = Math.abs(f0 - f1) < 1e-6 ? 0 : f0 / (f0 - f1);
          const l = -c * (ax + bx * t) - s * (ay + by * t);
          if (Math.abs(l) < best) (best = Math.abs(l)), (lat = l);
        }
      D[i] = best > 90 ? (i ? D[i - 1] : 0) : Math.max(0, lat);
      if (D[i] < 0.35) D[i] = 0;
    }
    this.D0 = D.slice();
    // na frente do galpão as duas mãos andam juntas: dá para atravessar para o pátio, venha de onde vier
    if (this.patio && modo !== 'passa') for (let i = 0; i < n; i++) D[i] = Math.min(D[i], Math.max(0, (Math.abs(i - this.patio.i) - 13) * 3));
    // a pista não se abre de um passo para o outro
    for (let i = 1; i < n; i++) D[i] = Math.min(D[i], D[i - 1] + 4);
    for (let i = n - 2; i >= 0; i--) D[i] = Math.min(D[i], D[i + 1] + 4);
  }
  poe(s0: number): void {
    this.s0 = s0;
    this.trevos = [];
    let a = -1;
    for (let i = 0; i <= this.n; i++) {
      const ab = i < this.n && this.D[i] > 7.5;
      if (ab && a < 0) a = i;
      if (!ab && a >= 0) {
        if (i - a > 4) this.trevos.push([s0 + a * 10, s0 + i * 10]);
        a = -1;
      }
    }
  }
  get s1(): number {
    return this.s0 + (this.n - 1) * 10;
  }
  /** metros do eixo do arquivo → s */
  s(m: number): number {
    return this.s0 + m - this.i0 * 10;
  }
  /** frente do pátio, dos dois lados da pista: rua e canteiro do mapa não entram */
  private largo(s: number, lat: number): boolean {
    return (this.modo !== 'passa' && Math.abs(s - this.sPatio) < 132 && Math.abs(lat) < 66) || (lat < -6 && this.reservado(s, lat));
  }
  dentro(s: number, m = 0): boolean {
    return s > this.s0 - m && s < this.s1 + m;
  }
  /** meio do galpão (s) */
  get sPatio(): number {
    return this.patio ? this.s0 + this.patio.i * 10 : -1e9;
  }
  get sPosto(): number | null {
    const e = this.eixo;
    if (e.posto === null || e.posto === undefined) return null;
    const s = this.s(e.posto);
    return s > this.s0 + 90 && s < this.s1 - 90 ? s : null;
  }
  /** separação entre as mãos em s */
  sep(s: number): number {
    const f = (s - this.s0) / 10;
    if (f <= 0 || f >= this.n - 1) return 0;
    const i = Math.floor(f);
    return this.D[i] + (this.D[i + 1] - this.D[i]) * (f - i);
  }
  private sep0(s: number): number {
    return this.D0[Math.max(0, Math.min(this.n - 1, Math.round((s - this.s0) / 10)))];
  }
  /** trevo principal: o mais perto do ponto da cidade */
  get centro(): number {
    const a = this.s0 + this.no * 10;
    const l = this.trevos.map(([p, q]) => (p + q) / 2);
    if (l.length) return l.reduce((p, q) => (Math.abs(q - a) < Math.abs(p - a) ? q : p));
    const d = this.modo === 'passa' ? a : this.sPatio + (this.modo === 'sai' ? 380 : -380);
    return Math.max(this.s0 + 160, Math.min(this.s1 - 160, d));
  }
  /** casas ao longe em s, do lado `sg` (0 a 9) */
  fundo(s: number, sg: number): number {
    const k = Math.round((s - this.s0 + this.i0 * 10) / 100);
    return +(this.eixo.fundo[k * 2 + (sg > 0 ? 0 : 1)] ?? 0);
  }
  private lado_ = 0;
  /** de que lado fica a cidade */
  get lado(): 1 | -1 {
    if (!this.lado_) {
      let v = 0;
      const c = this.centro;
      for (let s = c - 700; s <= c + 700; s += 100) if (this.dentro(s)) v += this.fundo(s, 1) - this.fundo(s, -1);
      this.lado_ = v >= 0 ? 1 : -1;
    }
    return this.lado_ as 1 | -1;
  }
  /** limite que a placa manda: baixa em degraus antes do trevo */
  limite(s: number): number {
    let v = 80;
    const l = this.trevos.length ? this.trevos : [[this.centro - 60, this.centro + 60]];
    for (const [a, b] of l) {
      if (s > a - 90 && s < b + 30) return 40;
      if (s > a - 330 && s < b + 260) v = 60;
    }
    return v;
  }
  /** ponto do mapa → (s, lado) */
  proj(x: number, y: number, out: { s: number; lat: number }): number {
    const { P, n } = this;
    let best = 1e18;
    let bi = 0;
    let bt = 0;
    for (let i = 0; i <= n - 2; i++) {
      const dx = P[i * 2 + 2] - P[i * 2];
      const dy = P[i * 2 + 3] - P[i * 2 + 1];
      let t = ((x - P[i * 2]) * dx + (y - P[i * 2 + 1]) * dy) / (dx * dx + dy * dy);
      // nas duas pontas a pista continua reto
      t = Math.max(i ? 0 : -30, Math.min(i < n - 2 ? 1 : 30, t));
      const ex = x - P[i * 2] - dx * t;
      const ey = y - P[i * 2 + 1] - dy * t;
      const d = ex * ex + ey * ey;
      if (d < best) (best = d), (bi = i), (bt = t);
    }
    // o rumo gira por igual dentro do passo, como na pista do jogo
    const h = this.H[bi] + (this.H[bi + 1] - this.H[bi]) * Math.max(0, Math.min(1, bt));
    const cx = P[bi * 2] + (P[bi * 2 + 2] - P[bi * 2]) * bt;
    const cy = P[bi * 2 + 1] + (P[bi * 2 + 3] - P[bi * 2 + 1]) * bt;
    let f = bi + bt;
    out.lat = -(x - cx) * Math.cos(h) - (y - cy) * Math.sin(h);
    if (Math.abs(out.lat) < Math.sqrt(best) * 0.98) out.lat = Math.sign(out.lat || 1) * Math.sqrt(best);
    // acerta no arco: o pé da perpendicular pela pista que faz curva, e não pela linha quebrada
    for (let k = 0; k < 5 && f > 0 && f < n - 1; k++) {
      const i = Math.min(n - 2, Math.floor(f));
      const t = f - i;
      const kh = (this.H[i + 1] - this.H[i]) / 10;
      const g = this.H[i] + kh * 10 * t;
      const ex = x - P[i * 2] - (P[i * 2 + 2] - P[i * 2]) * t;
      const ey = y - P[i * 2 + 1] - (P[i * 2 + 3] - P[i * 2 + 1]) * t;
      const lat = -ex * Math.cos(g) - ey * Math.sin(g);
      const passo = (-ex * Math.sin(g) + ey * Math.cos(g)) / Math.max(0.35, 1 - kh * lat) / 10;
      if (Math.abs(f + passo - bi - bt) > 1.6) break;
      f += passo;
      out.lat = lat;
    }
    out.s = this.s0 + f * 10;
    return bi;
  }
  private vs: Via[] | null = null;
  get vias(): Via[] {
    if (this.vs) return this.vs;
    const g = ints(this.cru.vias);
    const N = pega(g);
    const o: Via[] = [];
    const q = { s: 0, lat: 0 };
    const poe = (v: Omit<Via, 'S' | 'L'>, P: Float64Array) => {
      const n = v.f.length;
      const S = new Float32Array(n);
      const L = new Float32Array(n);
      for (let k = 0; k < n; k++) this.proj(P[k * 2], P[k * 2 + 1], q), (S[k] = q.s), (L[k] = q.lat);
      for (let k = 0, a = -1; k <= n; k++) {
        const vale = k < n && !this.largo(S[k], L[k]);
        if (vale && a < 0) a = k;
        if (!vale && a >= 0) {
          if (k - a > 1) o.push({ ...v, fim: [a ? 0 : v.fim[0], k < n ? 0 : v.fim[1]], f: v.f.slice(a, k), S: S.slice(a, k), L: L.slice(a, k) });
          a = -1;
        }
      }
    };
    for (let i = 0; i < N; i++) {
      const cl = pega(g);
      const w = pega(g) / 10;
      const mao = !!pega(g);
      const fim: [number, number] = [pega(g), pega(g)];
      const n = pega(g);
      const P = traco(g, n);
      const f = new Uint8Array(n);
      for (let k = 0; k < n; k++) f[k] = pega(g);
      poe({ cl, w, mao, fim, f }, P);
    }
    // braço da rodovia que não é o desta viagem
    const feito: Float64Array[] = [];
    for (const e of this.cru.eixos) {
      if (e === this.eixo) continue;
      const P = eixoXY(e);
      let ini = -1;
      for (let k = 0; k <= e.n; k++) {
        let longe = false;
        if (k < e.n) {
          this.proj(P[k * 2], P[k * 2 + 1], q);
          longe = Math.abs(q.lat) > 4 && Math.abs(q.lat - this.sep0(q.s)) > 5 && Math.abs(q.lat) < LADO && q.s > this.s0 - 40 && q.s < this.s1 + 40 && !feito.some((F) => { for (let j = 0; j < F.length; j += 2) if (Math.hypot(F[j] - P[k * 2], F[j + 1] - P[k * 2 + 1]) < 6) return true; return false; });
        }
        if (longe && ini < 0) ini = k;
        if (!longe && ini >= 0) {
          if (k - ini > 2) poe({ cl: 0, w: 9.4, mao: true, fim: [0, 0], f: new Uint8Array(k - ini) }, P.slice(ini * 2, k * 2));
          ini = -1;
        }
      }
      feito.push(P);
    }
    return (this.vs = o.filter((v) => this.apara(v)));
  }
  /** distância até o meio da pista mais perto (a nossa ou a contrária) */
  perto(s: number, lat: number): number {
    const d = this.sep(s);
    return d > 1.5 ? Math.min(Math.abs(lat), Math.abs(lat - d)) : Math.abs(lat);
  }
  /** a boca da rua entra um pouco na pista e para antes do meio dela */
  private apara(v: Via): boolean {
    const M = 3.7;
    for (const d of [1, -1]) {
      const n = v.f.length;
      const at = (k: number) => (d > 0 ? k : n - 1 - k);
      const cobre = (k: number) => this.perto(v.S[k], v.L[k]);
      let k = 0;
      while (k < n && cobre(at(k)) < M) k++;
      if (k >= n - 1) return false;
      if (!k) continue;
      const a = at(k - 1);
      const b = at(k);
      const t = (M - cobre(a)) / Math.max(0.01, cobre(b) - cobre(a));
      for (const w of [v.S, v.L]) w[a] += (w[b] - w[a]) * t;
      const x = d > 0 ? k - 1 : 0;
      const y = d > 0 ? n : n - k + 1;
      v.f = v.f.slice(x, y);
      v.S = v.S.slice(x, y);
      v.L = v.L.slice(x, y);
    }
    // rua que atravessa de verdade foi partida no mapa; se sobrou alguma por cima da pista, some
    for (let i = 1; i < v.f.length - 1; i++) if (this.perto(v.S[i], v.L[i]) < 2) return false;
    return v.f.length > 1;
  }
  private il: Ilha[] | null = null;
  /** canteiros */
  get ilhas(): Ilha[] {
    if (this.il) return this.il;
    const g = ints(this.cru.ilhas);
    const N = pega(g);
    this.il = [];
    const q = { s: 0, lat: 0 };
    for (let i = 0; i < N; i++) {
      const n = pega(g);
      const P = traco(g, n);
      const S = new Float32Array(n);
      const L = new Float32Array(n);
      let area = 0;
      let cx = 0;
      let cy = 0;
      let fora = false;
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n;
        const c = P[k * 2] * P[j * 2 + 1] - P[j * 2] * P[k * 2 + 1];
        area += c / 2;
        cx += (P[k * 2] + P[j * 2]) * c;
        cy += (P[k * 2 + 1] + P[j * 2 + 1]) * c;
        this.proj(P[k * 2], P[k * 2 + 1], q);
        S[k] = q.s;
        L[k] = q.lat;
        // nunca por cima do asfalto
        if (this.perto(q.s, q.lat) < 5.6) fora = true;
      }
      if (this.modo !== 'passa') {
        const a = this.sPatio;
        const m = S.reduce((x, y) => x + y, 0) / n;
        if (S.some((s, k) => this.largo(s, L[k]))) for (let k = 0; k < n; k++) S[k] = m < a ? Math.min(S[k], a - 140) : Math.max(S[k], a + 140);
        fora ||= S.some((s, k) => this.perto(s, L[k]) < 5.6);
      }
      if (fora) {
        for (let k = 0; k < n; k++) {
          const d = this.sep(S[k]);
          const meu = d <= 1.5 || Math.abs(L[k]) < Math.abs(L[k] - d);
          const e = meu ? 0 : d;
          if (d > 1.5 && L[k] > 0 && L[k] < d) L[k] = d < 11.6 ? d / 2 : Math.max(5.65, Math.min(d - 5.65, L[k]));
          else if (Math.abs(L[k] - e) < 5.65) L[k] = e + 5.65 * (Math.sign(L[k] - e) || 1);
        }
      }
      this.proj(cx / (6 * area), cy / (6 * area), q);
      if (Math.max(...S) - Math.min(...S) < 700 && Math.max(...L.map(Math.abs)) < LADO + 40 && Math.min(...S) > this.s0 + 5 && Math.max(...S) < this.s1 - 5) this.il.push({ S, L, s: q.s, lat: q.lat, area: Math.abs(area) });
    }
    return this.il;
  }
  private pr: Predio[] | null = null;
  get predios(): Predio[] {
    if (this.pr) return this.pr;
    const g = ints(this.cru.predios);
    const N = pega(g);
    const o: Predio[] = [];
    let x = 0;
    let y = 0;
    const q = { s: 0, lat: 0 };
    for (let i = 0; i < N; i++) {
      x += pega(g);
      y += pega(g);
      const a = (pega(g) * Math.PI) / 90;
      const l = pega(g) / 2;
      const w = pega(g) / 2;
      const t = pega(g);
      const k = this.proj(x / 4, y / 4, q);
      if (Math.abs(q.lat) > LADO - 5 || q.s < this.s0 + 10 || q.s > this.s1 - 10 || this.reservado(q.s, q.lat, Math.max(l, w) / 2)) continue;
      // rumo do mapa (0 = leste) → rumo do jogo → em relação à pista
      o.push({ s: q.s, lat: q.lat, g: a - Math.PI / 2 - this.H[k], l, w, tipo: t >> 5, andares: t & 31 });
    }
    return (this.pr = o);
  }
  /** chão do pátio de carga e do posto: nada do mapa é construído ali */
  reservado(s: number, lat: number, m = 0): boolean {
    const p = this.patio;
    if (p && this.modo !== 'passa' && Math.abs(s - this.sPatio) < 118 + m && lat * p.lado > 0 && Math.abs(lat) < 60 + m) return true;
    const q = this.sPosto;
    return q !== null && Math.abs(s - q) < 74 + m && lat < 0 && lat > -48 - m;
  }
  private grade: Uint8Array | null = null;
  /** o que há em (s, lado): 1 pista ou rua · 4 canteiro */
  ocupa(s: number, lat: number): number {
    const nl = Math.ceil((LADO * 2) / CELULA);
    const ns = Math.ceil(((this.n - 1) * 10) / CELULA) + 2;
    if (!this.grade) {
      const G = (this.grade = new Uint8Array(nl * ns));
      const marca = (a: number, b: number, r: number, k: number) => {
        for (let i = Math.max(0, Math.floor((a - r - this.s0) / CELULA)); i <= (a + r - this.s0) / CELULA && i < ns; i++) for (let j = Math.max(0, Math.floor((b - r + LADO) / CELULA)); j <= (b + r + LADO) / CELULA && j < nl; j++) G[i * nl + j] |= k;
      };
      for (const v of this.vias)
        for (let i = 1; i < v.f.length; i++) {
          const d = Math.max(0.1, Math.hypot(v.S[i] - v.S[i - 1], v.L[i] - v.L[i - 1]));
          for (let t = 0; t < d; t += 2.5) marca(v.S[i - 1] + ((v.S[i] - v.S[i - 1]) * t) / d, v.L[i - 1] + ((v.L[i] - v.L[i - 1]) * t) / d, v.w / 2, 1);
        }
      for (let s = this.s0; s < this.s1; s += 3) {
        const d = this.sep(s);
        if (d > 1) marca(s, d, 5, 1);
      }
      for (const { S, L } of this.ilhas)
        for (let x = Math.min(...S); x <= Math.max(...S); x += CELULA) {
          const c: number[] = [];
          for (let i = 0; i < S.length; i++) {
            const j = (i + 1) % S.length;
            if (S[i] > x !== S[j] > x) c.push(L[i] + ((x - S[i]) / (S[j] - S[i])) * (L[j] - L[i]));
          }
          c.sort((a, b) => a - b);
          for (let i = 0; i + 1 < c.length; i += 2) for (let y = c[i]; y < c[i + 1]; y += CELULA) marca(x, y, 0.1, 4);
        }
    }
    const i = Math.floor((s - this.s0) / CELULA);
    const j = Math.floor((lat + LADO) / CELULA);
    return i < 0 || j < 0 || i >= ns || j >= nl ? 0 : this.grade[i * nl + j];
  }
  /** nada de pista, rua ou canteiro num círculo de raio r */
  vago(s: number, lat: number, r: number): boolean {
    if (this.perto(s, lat) < 5.6 + r) return false;
    for (let a = -r; a <= r; a += CELULA) for (let b = -r; b <= r; b += CELULA) if (this.ocupa(s + a, lat + b)) return false;
    return !this.eixo.trilho.some((t) => t[2] && Math.abs(this.s(t[0]) - s) < 16 + r) && !this.eixo.pontes.some((p) => s > this.s(p[0]) - 12 - r && s < this.s(p[1]) + 12 + r);
  }
}
/** o pedaço da cidade `id` para quem vem de `de` e vai para `para` (null = começa ou acaba ali) */
export function urbe(id: string, de: string | null, para: string | null): Urb | null {
  const C = CIDADES_REAIS[id];
  if (!C || (!de && !para)) return null;
  const modo = de && para ? 'passa' : de ? 'chega' : 'sai';
  const e = C.eixos.findIndex((q) => (!de || q.de.includes(de)) && (!para || q.para.includes(para)) && (modo === 'passa' || (!!q.patio && (modo === 'sai' ? q.patio[0] >= ANTES_PATIO * 10 : q.patio[0] > 300))));
  return e < 0 ? null : new Urb(id, modo, e);
}
