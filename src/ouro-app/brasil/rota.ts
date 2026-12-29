/* ============================================================
 *  ROTA — transforma "de Livramento a Boa Vista" na estrada que se dirige, em qualquer escala.
 *  A pista é feita de pedaços DE VERDADE da rodovia, no tamanho real, escolhidos onde há curva, serra, rio
 *  e cidade; o que a escala corta são as retas entre eles. A escala 1:1 usa tudo.
 *  Cada ponto da pista sabe em que quilômetro real está: é esse que as placas mostram.
 * ============================================================ */
import { type Bio, cidade, LIGA, trecho, type Trecho } from './dados';

import { urbe, type Urb } from './cidade';

export type Escala = 1 | 5 | 20;
/** passo da rota (m) */
export const PASSO = 10;
/** altura máxima (m) do morro medido ao lado da pista, já com o exagero */
const ALTO = 90;
/** antes do primeiro metro há o pátio; depois do destino, chão até o fim da vista */
export const ANTES = 140;
export const DEPOIS = 900;
export interface Ponto {
  /** cidade com o traçado de verdade (cidade.ts) */
  urb?: Urb;
  s: number;
  /** quilômetro real da viagem (m) */
  r: number;
  tipo: 'cidade' | 'passa' | 'divisa' | 'pedagio';
  nome: string;
  uf: string;
  lado: 1 | -1;
  /** habitantes (0 = não se sabe) */
  pop: number;
  id: string;
}
export interface Ponte {
  s0: number;
  s1: number;
  nome: string;
  feitio?: 'madeira' | 'balsa';
  agua?: number;
  /** o rio ocupa só este pedaço do vão; no resto é várzea */
  rio?: [number, number];
}
interface Faixa<T> {
  r: number;
  v: T;
}
const TAU = Math.PI * 2;
const wrap = (a: number) => a - TAU * Math.round(a / TAU);
const ss = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/* ------------------------------ por onde passa ------------------------------ */
/** a grande travessia, pelo meio do Brasil: quem sai e chega nela vai por ela */
export const MEIO = ['livramento', 'rosario', 'santamaria', 'cruzalta', 'passofundo', 'erechim', 'portouniao', 'irati', 'pontagrossa', 'platina', 'ourinhos', 'riopreto', 'goiania', 'brasilia', 'palmas', 'maraba', 'novorep', 'pacaja', 'altamira', 'medicilandia', 'uruara', 'ruropolis', 'itaituba', 'jacareacanga', 'humaita', 'manaus', 'boavista'];
export interface Perna {
  i: number;
  volta: boolean;
}
/** caminho mais curto pela rede (a travessia do meio vale por menos: é por ela que a viagem gigante vai) */
export function caminho(ids: string[]): Perna[] {
  const out: Perna[] = [];
  for (let q = 1; q < ids.length; q++) {
    const a = ids[q - 1];
    const b = ids[q];
    const g = new Map([[a, 0]]);
    const de = new Map<string, Perna & { a: string }>();
    const feito = new Set<string>();
    for (;;) {
      let u = '';
      for (const [k, v] of g) if (!feito.has(k) && (!u || v < g.get(u)!)) u = k;
      if (!u || u === b) break;
      feito.add(u);
      LIGA.forEach(([x, y, m], i) => {
        if (x !== u && y !== u) return;
        const w = x === u ? y : x;
        const kx = MEIO.indexOf(x);
        const c = g.get(u)! + m * (kx >= 0 && Math.abs(MEIO.indexOf(y) - kx) === 1 && MEIO.includes(y) ? 0.68 : 1);
        if (c < (g.get(w) ?? 1e18)) (g.set(w, c), de.set(w, { i, volta: x !== u, a: u }));
      });
    }
    if (!de.has(b)) return [];
    const l: Perna[] = [];
    for (let u = b; u !== a; u = de.get(u)!.a) l.push(de.get(u)!);
    out.push(...l.reverse());
  }
  return out;
}
/** quilômetros reais entre duas cidades da rede (0 = não há estrada) */
export const kmReal = (ids: string[]): number => caminho(ids).reduce((s, p) => s + LIGA[p.i][2], 0) / 1000;

/* ------------------------------ a rodovia de verdade, emendada ------------------------------ */
class Real {
  /** rumo (rad, 0 = norte, cresce para oeste: igual ao rumo da pista do jogo), curva e altitude a cada 10 m */
  H: Float32Array;
  K: Float32Array;
  Z: Float32Array;
  m: number;
  lado: Int8Array;
  br: Faixa<string>[] = [];
  dupla: Faixa<number>[] = [];
  piso: Faixa<number>[] = [];
  uf: Faixa<string>[] = [];
  bio: Faixa<Bio>[] = [];
  pontes: [number, number, string][] = [];
  ped: number[] = [];
  cid: { r: number; nome: string; lado: 1 | -1; d: number; pop: number }[] = [];
  nos: { r: number; id: string }[] = [];
  constructor(pernas: Perna[], de: string) {
    const T = pernas.map((p) => ({ t: trecho(p.i), v: p.volta, a: 0, b: LIGA[p.i][2] }));
    // cidade fora do tronco: entrar e voltar pelo mesmo asfalto não é viagem, corta o pedaço repetido
    for (let i = 1; i < T.length; i++) {
      const c = corta(T[i - 1], T[i]);
      T[i - 1].b -= c;
      T[i].a += c;
    }
    this.m = T.reduce((s, q) => s + q.b - q.a, 0);
    const n = Math.floor(this.m / PASSO) + 1;
    this.H = new Float32Array(n);
    this.K = new Float32Array(n);
    this.Z = new Float32Array(n);
    this.lado = new Int8Array((Math.floor(this.m / 1000) + 2) * 4);
    let r = 0;
    this.nos.push({ r: 0, id: de });
    let at = de;
    const put = <V>(l: Faixa<V>[], x: number, v: V) => {
      if (!l.length || l[l.length - 1].v !== v) l.push({ r: Math.max(0, x), v });
    };
    for (const q of T) {
      const { t, v, a, b } = q;
      const M = b - a;
      const pos = (x: number) => (v ? t.m - x : x) - a + r;
      this.rumo(t, v, a, b, r);
      for (let i = Math.ceil(r / PASSO); i * PASSO <= r + M && i < n; i++) {
        const x = i * PASSO - r + a;
        const w = clamp((v ? t.m - x : x) / 250, 0, t.z.length - 1.001);
        const j = Math.floor(w);
        this.Z[i] = t.z[j] + (t.z[j + 1] - t.z[j]) * (w - j);
      }
      for (let i = Math.ceil(r / 1000); i * 1000 <= r + M + 999; i++) {
        const x = i * 1000 - r + a;
        const j = clamp(Math.round((v ? t.m - x : x) / 1000), 0, t.lado.length / 4 - 1);
        for (let k = 0; k < 4; k++) this.lado[i * 4 + k] = v ? t.lado[j * 4 + 3 - k] : t.lado[j * 4 + k];
      }
      // faixas (rodovia, piso, estado, bioma): na volta, o fim de uma vira o começo da outra
      const faixa = <V>(l: [number, V][], out: Faixa<V>[]) => {
        const e = l.map(([x, k], i) => [x, i + 1 < l.length ? l[i + 1][0] : t.m, k] as [number, number, V]);
        for (const [x0, x1, k] of v ? e.reverse() : e) {
          const p = v ? pos(x1) : pos(x0);
          const f = v ? pos(x0) : pos(x1);
          if (f > r && p < r + M) put(out, Math.max(r, p), k);
        }
      };
      faixa(t.br.map(([x, k]) => [x, k] as [number, string]), this.br);
      faixa(t.br.map(([x, , d]) => [x, d] as [number, number]), this.dupla);
      faixa(t.piso, this.piso);
      faixa(t.uf, this.uf);
      faixa(t.bio, this.bio);
      const dentro = (p: number) => p > r - 0.5 && p < r + M + 0.5;
      for (const [x0, x1, k] of t.pontes) if (dentro(pos((x0 + x1) / 2))) this.pontes.push([Math.min(pos(x0), pos(x1)), Math.max(pos(x0), pos(x1)), k]);
      for (const x of t.ped) if (dentro(pos(x))) this.ped.push(pos(x));
      for (const [x, nome, l, d, pop] of t.cid) if (dentro(pos(x))) this.cid.push({ r: pos(x), nome, lado: (v ? -l : l) as 1 | -1, d, pop });
      r += M;
      at = v ? t.a : t.b;
      this.nos.push({ r, id: at });
    }
    this.pontes.sort((p, q) => p[0] - q[0]);
    this.ped.sort((p, q) => p - q);
    this.cid.sort((p, q) => p.r - q.r);
    this.alisa();
  }
  /** rumo de cada 10 m, direto da linha */
  private rumo(t: Trecho, v: boolean, a: number, b: number, r: number): void {
    const n = t.lon.length;
    let s = 0;
    let i = Math.ceil(r / PASSO);
    // o comprimento da linha simplificada é um fio menor que o medido: estica para casar
    let tot = 0;
    const d = new Float32Array(n);
    for (let k = 1; k < n; k++) tot += d[k] = Math.hypot((t.lon[k] - t.lon[k - 1]) * Math.cos((t.lat[k] * Math.PI) / 180), t.lat[k] - t.lat[k - 1]) * 111194.93;
    const e = t.m / tot;
    for (let k = 1; k < n; k++) {
      const p = v ? n - k : k - 1;
      const q = v ? n - k - 1 : k;
      const c = Math.cos((t.lat[p] * Math.PI) / 180);
      const h = Math.atan2(-(t.lon[q] - t.lon[p]) * c, t.lat[q] - t.lat[p]);
      s += d[v ? n - k : k] * e;
      while (i < this.H.length && i * PASSO - r + a <= s && i * PASSO - r <= b - a + 0.01) this.H[i++] = h;
    }
    while (i < this.H.length && i * PASSO - r <= b - a + 0.01) (this.H[i] = this.H[i - 1] ?? 0), i++;
  }
  /** quina de linha vira curva de estrada: média do rumo em ~90 m, duas vezes */
  private alisa(): void {
    const H = this.H;
    for (let i = 1; i < H.length; i++) H[i] = H[i - 1] + wrap(H[i] - H[i - 1]);
    for (let k = 0; k < 2; k++) media(H, 4);
    for (let i = 0; i < H.length - 1; i++) this.K[i] = (H[i + 1] - H[i]) / PASSO;
  }
}
function media(a: Float32Array, w: number): void {
  const n = a.length;
  const o = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) o[i + 1] = o[i] + a[i];
  for (let i = 0; i < n; i++) {
    const p = Math.max(0, i - w);
    const q = Math.min(n, i + w + 1);
    a[i] = (o[q] - o[p]) / (q - p);
  }
}
/** metros que o fim de um trecho e o começo do outro andam pelo mesmo asfalto */
function corta(p: { t: Trecho; v: boolean }, q: { t: Trecho; v: boolean }): number {
  const pt = (t: Trecho, fim: boolean, k: number) => (fim ? t.lon.length - 1 - k : k);
  let s = 0;
  let last = 0;
  const A = p.t;
  const B = q.t;
  const ultimo = !p.v;
  const primeiro = q.v;
  for (let k = 1; k < Math.min(A.lon.length, 400); k++) {
    const i = pt(A, ultimo, k);
    const j = pt(A, ultimo, k - 1);
    const c = Math.cos((A.lat[i] * Math.PI) / 180);
    s += Math.hypot((A.lon[i] - A.lon[j]) * c, A.lat[i] - A.lat[j]) * 111194.93;
    let d = 1e9;
    let u = 0;
    let at = 0;
    for (let m = 1; m < Math.min(B.lon.length, 500); m++) {
      const x = pt(B, primeiro, m);
      const y = pt(B, primeiro, m - 1);
      const ax = (B.lon[y] - A.lon[i]) * c * 111194.93;
      const ay = (B.lat[y] - A.lat[i]) * 111194.93;
      const bx = (B.lon[x] - B.lon[y]) * c * 111194.93;
      const by = (B.lat[x] - B.lat[y]) * 111194.93;
      const l = Math.hypot(bx, by) || 1;
      const f = clamp(-(ax * bx + ay * by) / (l * l), 0, 1);
      const w = Math.hypot(ax + bx * f, ay + by * f);
      if (w < d) ((d = w), (at = u + l * f));
      u += l;
      if (u > s + 400) break;
    }
    // canteiro central largo ainda é o mesmo caminho
    if (d > 90 || Math.abs(at - s) > 300) break;
    last = Math.min(s, at);
  }
  return last < 150 ? 0 : last;
}
const em = <V>(l: Faixa<V>[], r: number): V => {
  let a = 0;
  let b = l.length - 1;
  while (a < b) {
    const m = (a + b + 1) >> 1;
    if (l[m].r <= r) a = m;
    else b = m - 1;
  }
  return l[a].v;
};

/* ------------------------------ a rota dirigida ------------------------------ */
/** pátio de saída e chegada: reta e plano */
const PATIO = 150;
/** trevo na frente da cidade: quanto da pista fica reto e plano para cada lado */
export const TREVO = 150;
export class Rota {
  readonly L: number;
  readonly n: number;
  readonly X: Float64Array;
  readonly Z: Float64Array;
  readonly Y: Float32Array;
  readonly H: Float32Array;
  readonly K: Float32Array;
  /** metros reais da viagem inteira */
  readonly total: number;
  readonly pontos: Ponto[] = [];
  readonly pontes: Ponte[] = [];
  readonly real: Real;
  private nosS: number[] = [];
  private nosR: number[] = [];
  /** km real de cada passo (o pedaço de rodovia que está ali) */
  private R: Float32Array;
  constructor(readonly ids: string[], readonly escala: Escala) {
    const F = (this.real = new Real(caminho(ids), ids[0]));
    this.total = F.m;
    const { pecas, musts } = this.encaixa(this.escolhe(F), F);
    const ini = pecas[0]?.urb?.modo === 'sai' ? -ANTES : PATIO + 200;
    let L = ini;
    for (const p of pecas) L += p.len;
    const fim_ = pecas[pecas.length - 1]?.urb;
    // o galpão da cidade fica a BAY.along do fim da viagem
    if (fim_?.modo === 'chega') L += (fim_.patio!.i - 2) * PASSO - pecas[pecas.length - 1].len;
    else L += PATIO + 200;
    this.L = Math.round(L / PASSO) * PASSO;
    const n = (this.n = Math.ceil((ANTES + this.L + DEPOIS + 40) / PASSO) + 1);
    this.X = new Float64Array(n);
    this.Z = new Float64Array(n);
    this.Y = new Float32Array(n);
    this.H = new Float32Array(n);
    this.K = new Float32Array(n);
    this.R = new Float32Array(n);
    // cada passo da pista em um metro real
    let s = ini;
    this.no(0, 0);
    const R = this.R;
    let pontes: Ponte[] = [];
    for (const p of pecas) {
      this.no(s, p.b0);
      if (p.urb) {
        const u = p.urb;
        u.poe(s);
        this.urbs.push(u);
        for (let i = Math.round((s + ANTES) / PASSO), j = 0; j < u.n && i < n; i++, j++) R[i] = clamp(u.r0 + ((u.r1 - u.r0) * j) / u.n, 0, F.m);
        s += p.len;
        if (u.modo !== 'chega') this.no(s, p.b1);
        continue;
      }
      for (let i = Math.ceil((s + ANTES) / PASSO); i * PASSO - ANTES <= s + p.len && i < n; i++) R[i] = p.r + (i * PASSO - ANTES - s);
      for (const m of musts) if (m.r >= p.r && m.r < p.r + p.len) this.lugar(m, s + m.r - p.r);
      for (const b of F.pontes) {
        const c = (b[0] + b[1]) / 2;
        if (c < p.r + 60 || c > p.r + p.len - 60) continue;
        const w = clamp((b[1] - b[0]) / 2, 22, 110);
        pontes.push({ s0: s + c - p.r - w, s1: s + c - p.r + w, nome: nomeRio(b[2]) });
      }
      s += p.len;
      this.no(s, p.b1);
    }
    for (let i = 0; i < n; i++) if (i * PASSO - ANTES > s) R[i] = F.m;
    this.no(this.L, F.m);
    for (const u of this.urbs) this.lugar({ r: u.modo === 'sai' ? 0 : u.modo === 'chega' ? F.m : (u.r0 + u.r1) / 2, tipo: 'cidade', id: u.id, nome: '', lado: u.lado, pop: 0 }, u.centro, u);
    if (!this.urbs.some((u) => u.modo === 'sai')) this.lugar({ r: 0, tipo: 'cidade', id: ids[0], nome: '', lado: -1, pop: 0 }, PATIO + 330);
    if (!this.urbs.some((u) => u.modo === 'chega')) this.lugar({ r: F.m, tipo: 'cidade', id: ids[ids.length - 1], nome: '', lado: -1, pop: 0 }, this.L - PATIO - 330);
    this.pontos.sort((a, b) => a.s - b.s);
    // trevo e ponte não dividem o mesmo lugar
    const livre = (b: Ponte) => b.s0 > 700 && b.s1 < this.L - 800 && !this.junto((b.s0 + b.s1) / 2, 190) && !this.pontos.some((p) => p.tipo !== 'pedagio' && Math.abs(p.s - (b.s0 + b.s1) / 2) < TREVO + 190);
    let fim = -1e9;
    pontes = pontes.filter(livre);
    // ponte comprida na saída da cidade (a de Rosário do Sul tem 1.772 m): vem logo depois do trevo, sempre
    for (const p of this.pontos)
      for (const b of F.pontes) {
        const c = (b[0] + b[1]) / 2;
        if (p.urb || p.tipo === 'divisa' || p.tipo === 'pedagio' || b[1] - b[0] < 900 || Math.abs(c - p.r) > 2500) continue;
        const w = Math.min(215, (b[1] - b[0]) / 2);
        const m = p.s + Math.sign(c - p.r || 1) * (TREVO + 230 + w);
        if (m - w < 700 || m + w > this.L - 800) continue;
        pontes = pontes.filter((q) => q.s1 < m - w - 300 || q.s0 > m + w + 300);
        pontes.push({ s0: m - w, s1: m + w, nome: nomeRio(b[2]) });
        break;
      }
    pontes.sort((a, b) => a.s0 - b.s0);
    pontes = this.travessias(F, pontes);
    const reais: Ponte[] = this.urbs.flatMap((u) => u.eixo.pontes.map((p) => ({ s0: u.s(p[0]), s1: u.s(p[1]), nome: nomeRio(F.pontes.find((q) => (q[0] + q[1]) / 2 > u.r0 && (q[0] + q[1]) / 2 < u.r1 && q[1] - q[0] > 90)?.[2] ?? ''), agua: p[1] - p[0] > 300 ? 7.6 : undefined, rio: p[3] - p[2] < (p[1] - p[0]) * 0.8 ? ([u.s(p[2]), u.s(p[3])] as [number, number]) : undefined }))).filter((b) => b.s0 > this.s0Livre && b.s1 < this.L - 160);
    for (const b of pontes) if (b.s0 > fim + 420 && !reais.some((q) => b.s1 > q.s0 - 420 && b.s0 < q.s1 + 420)) (this.pontes.push(b), (fim = b.s1));
    this.pontes.push(...reais);
    this.pontes.sort((a, b) => a.s0 - b.s0);
    this.marcaTerra();
    this.traca();
  }
  /** cidades com traçado de verdade, na ordem da viagem */
  readonly urbs: Urb[] = [];
  private readonly s0Livre = 240;
  urb(s: number): Urb | null {
    for (const u of this.urbs) if (s > u.s0 && s < u.s1) return u;
    return null;
  }
  /** a menos de `m` de um trevo, ou dentro do trecho de uma cidade de verdade */
  junto(s: number, m: number): boolean {
    for (const p of this.pontos) if (Math.abs(p.s - s) < m) return true;
    for (const u of this.urbs) if (s > u.s0 - 60 && s < u.s1 + 60) return true;
    return false;
  }
  /** põe o trecho real de cada cidade no lugar do pedaço de rodovia que ele cobre */
  private encaixa({ pecas, musts }: { pecas: Peca[]; musts: Must[] }, F: Real): { pecas: Peca[]; musts: Must[] } {
    const N = F.nos;
    const us: Urb[] = [];
    N.forEach((q, i) => {
      const u = urbe(q.id, i ? N[i - 1].id : null, i + 1 < N.length ? N[i + 1].id : null);
      if (!u) return;
      const { d0, d1 } = u.eixo;
      u.r0 = i ? Math.max(0, q.r - d0) : 0;
      u.r1 = i + 1 < N.length ? Math.min(F.m, q.r + d1) : F.m;
      const p = us[us.length - 1];
      if (p && p.r1 > u.r0) p.r1 = u.r0 = (p.r1 + u.r0) / 2;
      us.push(u);
    });
    let l: Peca[] = pecas.map((p) => ({ ...p, len: Math.floor(p.len / PASSO) * PASSO }));
    for (const u of us) {
      const o: Peca[] = [];
      for (const p of l) {
        const f = p.r + p.len;
        if (p.urb || p.b1 <= u.r0 || p.b0 >= u.r1) {
          o.push(p);
          continue;
        }
        const e = Math.floor((Math.min(f, u.r0) - p.r) / PASSO) * PASSO;
        const d = Math.floor((f - Math.max(p.r, u.r1)) / PASSO) * PASSO;
        if (p.b0 < u.r0) o.push({ r: p.r, len: e >= 200 ? e : 0, b0: p.b0, b1: u.r0 });
        if (p.b1 > u.r1) o.push({ r: Math.max(p.r, u.r1), len: d >= 200 ? d : 0, b0: u.r1, b1: p.b1 });
      }
      o.push({ r: u.r0, len: (u.n - 1) * PASSO, b0: u.r0, b1: u.r1, urb: u });
      l = o.filter((p) => p.len > 0).sort((a, b) => a.b0 - b.b0 || (a.urb ? 1 : 0) - (b.urb ? 1 : 0));
    }
    return { pecas: l, musts: musts.filter((m) => !us.some((u) => m.tipo !== 'divisa' && (m.id === u.id || (m.r > u.r0 - 1500 && m.r < u.r1 + 1500)))) };
  }
  /** estrada de terra: balsa onde o mapa diz que é balsa; ponte pequena é de tábua; e igarapé de tempos em tempos */
  private travessias(F: Real, l: Ponte[]): Ponte[] {
    if (!F.piso.some((p) => p.v)) return l;
    const longe = (s: number, d: number) => !this.junto(s, d);
    const terra = (s: number) => em(F.piso, this.r(s)) === 1;
    F.piso.forEach((p, i) => {
      const f = F.piso[i + 1]?.r ?? F.m;
      if (p.v !== 2 || f - p.r < 300) return;
      const m = (p.r + f) / 2;
      let s = 0;
      while (s < this.L && this.km(s) < m) s += 20;
      const w = 48;
      const pode = (q: number) => q > 1000 && q < this.L - 1050 && longe(q, TREVO + 200 + w);
      for (let d = 0; d < this.L; d += 20) {
        const q = pode(s - d) ? s - d : pode(s + d) ? s + d : 0;
        if (!q) continue;
        l = l.filter((b) => b.s1 < q - w - 430 || b.s0 > q + w + 430);
        l.push({ s0: q - w, s1: q + w, nome: '', feitio: 'balsa', agua: 1.25 });
        break;
      }
    });
    for (const b of l) {
      const m = (b.s0 + b.s1) / 2;
      if (b.feitio || !terra(m)) continue;
      const w = Math.min(23, (b.s1 - b.s0) / 2);
      Object.assign(b, { s0: m - w, s1: m + w, feitio: 'madeira', agua: 3 });
    }
    let ult = 0;
    for (let s = 1000; s < this.L - 1000; s += 40) {
      if (s - ult < 2300 || !terra(s) || !terra(s - 90) || !terra(s + 90) || !longe(s, TREVO + 240) || l.some((b) => s > b.s0 - 620 && s < b.s1 + 620)) continue;
      const w = 14 + ((Math.round(s) * 7) % 5) * 1.6;
      l.push({ s0: s - w, s1: s + w, nome: '', feitio: 'madeira', agua: 2.6 });
      ult = s;
    }
    return l.sort((a, b) => a.s0 - b.s0);
  }
  /** 1 onde a pista é de terra, a cada passo (cidade, pátio, praça e ponte de concreto continuam calçados) */
  private terra: Uint8Array | null = null;
  private marcaTerra(): void {
    const F = this.real;
    if (!F.piso.some((p) => p.v === 1)) return;
    const n = this.n;
    const cru = new Float32Array(n);
    for (let i = 0; i < n; i++) cru[i] = em(F.piso, this.R[i]) ? 1 : 0;
    media(cru, 12);
    const t = new Uint8Array(n);
    const fora = (s: number) => s < PATIO + 170 || s > this.L - PATIO - 170 || this.urbs.some((u) => u.dentro(s, 20)) || this.pontos.some((p) => Math.abs(p.s - s) < (p.tipo === 'cidade' || p.tipo === 'passa' ? TREVO + 20 : 70)) || this.pontes.some((b) => !b.feitio && s > b.s0 - 30 && s < b.s1 + 30);
    for (let i = 0; i < n; i++) {
      const s = i * PASSO - ANTES;
      const rio = this.pontes.some((b) => b.feitio && s > b.s0 - 130 && s < b.s1 + 130);
      t[i] = (cru[i] > 0.5 || rio) && !fora(s) ? 1 : 0;
    }
    // remendo curto de terra ou de asfalto não conta
    for (const v of [0, 1])
      for (let i = 0; i < n; ) {
        let j = i;
        while (j < n && t[j] === t[i]) j++;
        if (t[i] === v && j - i < 16 && i > 0 && j < n && (v || !fora(i * PASSO - ANTES + 40))) t.fill(1 - v, i, j);
        i = j;
      }
    this.terra = t;
  }
  /** pista de terra em s? */
  barro(s: number): boolean {
    return !!this.terra && this.terra[clamp(Math.round((s + ANTES) / PASSO), 0, this.n - 1)] === 1;
  }
  get temTerra(): boolean {
    return !!this.terra;
  }
  private no(s: number, r: number): void {
    const k = this.nosS.length;
    if (k && s <= this.nosS[k - 1]) return;
    this.nosS.push(s);
    this.nosR.push(Math.max(r, this.nosR[k - 1] ?? 0));
  }
  private lugar(m: Must, s: number, urb?: Urb): void {
    if (this.pontos.some((p) => Math.abs(p.s - s) < 60)) return;
    const c = m.id ? cidade(m.id) : null;
    this.pontos.push({ urb, s, r: m.r, tipo: m.tipo, id: m.id, nome: c?.nome ?? m.nome, uf: c?.uf ?? em(this.real.uf, m.r), lado: m.lado, pop: m.pop || (m.id ? this.popDe(m.r) : 0) });
  }

  /** escolhe que pedaços da rodovia entram */
  private escolhe(F: Real): { pecas: Peca[]; musts: Must[] } {
    const alvo = F.m / this.escala;
    const cells = Math.max(1, Math.round(F.m / 1000));
    const cm = F.m / cells;
    // serra e curva ganham mais pista; reta de cem quilômetros, menos
    const g = new Float32Array(cells);
    for (let i = 0; i < cells; i++) {
      let k = 0;
      let lo = 1e9;
      let hi = -1e9;
      const a = Math.floor((i * cm) / PASSO);
      const b = Math.min(F.K.length, Math.floor(((i + 1) * cm) / PASSO));
      for (let j = a; j < b; j++) {
        k += Math.min(0.006, Math.abs(F.K[j]));
        if (F.Z[j] < lo) lo = F.Z[j];
        if (F.Z[j] > hi) hi = F.Z[j];
      }
      g[i] = 0.6 + Math.min(1.6, k / Math.max(1, b - a) / 0.0011) + Math.min(1.2, (hi - lo) / 45);
    }
    for (let q = 0; q < 6; q++) {
      let sum = 0;
      for (const v of g) sum += v;
      const k = alvo / Math.max(1e-6, sum);
      for (let i = 0; i < cells; i++) g[i] = Math.min(cm, g[i] * k);
    }
    // o que não pode faltar: cidades da viagem, cidades grandes no caminho, divisas e pedágios
    const musts: Must[] = [];
    const vao = this.escala === 1 ? 9000 : this.escala === 5 ? 3200 : 2600;
    const ja = (r: number, d: number) => r < d * 0.55 || r > F.m - d * 0.55 || musts.some((m) => m.tipo !== 'divisa' && Math.abs(m.r - r) < d);
    for (const q of F.nos.slice(1, -1)) if (this.ids.includes(q.id)) musts.push({ r: q.r, tipo: 'cidade', id: q.id, nome: '', lado: this.ladoDe(F, q.r), pop: 0 });
    for (const q of F.nos.slice(1, -1)) if (!ja(q.r, vao * this.escala * 0.5)) musts.push({ r: q.r, tipo: 'cidade', id: q.id, nome: '', lado: this.ladoDe(F, q.r), pop: 0 });
    for (const c of [...F.cid].sort((a, b) => b.pop - a.pop)) if (!ja(c.r, vao * this.escala)) musts.push({ r: c.r, tipo: 'passa', id: '', nome: c.nome, lado: c.lado, pop: c.pop });
    F.uf.slice(1).forEach((u) => musts.push({ r: u.r, tipo: 'divisa', id: '', nome: u.v, lado: -1, pop: 0 }));
    for (const p of F.ped) if (!ja(p, vao * this.escala)) musts.push({ r: p, tipo: 'pedagio', id: '', nome: '', lado: -1, pop: 0 });
    musts.sort((a, b) => a.r - b.r);
    if (this.escala === 1) return { pecas: [{ r: 0, len: F.m, b0: 0, b1: F.m }], musts };
    const pecas: Peca[] = [];
    let i = 0;
    let h = F.H[0];
    while (i < cells) {
      const b0 = i * cm;
      let len = 0;
      const mi = i;
      while (i < cells && len < 900) len += g[i++];
      // sobra curta no fim entra no último pedaço
      let resto = 0;
      for (let k = i; k < cells; k++) resto += g[k];
      if (resto < 500) while (i < cells) len += g[i++];
      const b1 = i === cells ? F.m : i * cm;
      len = Math.min(b1 - b0, Math.max(PASSO * 4, Math.round(len / PASSO) * PASSO));
      let best = -1e9;
      let r = b0;
      const aqui = musts.filter((m) => m.r >= b0 && m.r < b1);
      for (let x = b0; x <= b1 - len + 0.1; x += Math.max(100, (b1 - b0 - len) / 400)) {
        let v = 0;
        for (let j = Math.floor(x / PASSO); j < (x + len) / PASSO - 1; j += 3) v += Math.min(0.004, Math.abs(F.K[j])) * 90 + Math.abs(F.Z[j + 3] - F.Z[j] || 0) * 0.05;
        // emenda sem dobra: o pedaço começa apontando para onde o outro acabou
        v -= Math.abs(wrap(F.H[Math.floor(x / PASSO)] - h)) * 14;
        for (const b of F.pontes) if (b[0] > x + 120 && b[1] < x + len - 120) v += 8 + Math.min(14, (b[1] - b[0]) / 20);
        for (const m of aqui) if (m.r > x + Math.min(260, len * 0.3) && m.r < x + len - Math.min(260, len * 0.3)) v += m.tipo === 'cidade' ? 400 : m.tipo === 'divisa' ? 200 : 90;
        if (v > best) ((best = v), (r = x));
      }
      if (mi === 0) r = 0;
      if (i === cells) r = F.m - len;
      pecas.push({ r, len, b0, b1 });
      h = F.H[Math.min(F.H.length - 1, Math.floor((r + len) / PASSO))];
    }
    return { pecas, musts };
  }
  /** habitantes da cidade da viagem: a maior mancha de casas em volta */
  private popDe(r: number): number {
    return this.real.cid.reduce((m, c) => (Math.abs(c.r - r) < 9000 ? Math.max(m, c.pop) : m), 0);
  }
  /** lado em que a cidade aparece: o das casas no mapa */
  private ladoDe(F: Real, r: number): 1 | -1 {
    let l = 0;
    for (const c of F.cid) if (Math.abs(c.r - r) < 7000) l += c.lado * Math.sqrt(c.pop + 1);
    return l > 0 ? 1 : -1;
  }

  private traca(): void {
    const { n, R, K, L } = this;
    const F = this.real;
    // onde a pista tem de ser reta e plana
    const zonas: [number, number, number][] = [[-ANTES, PATIO, 70], [L - PATIO, L + DEPOIS, 70]];
    for (const p of this.pontos) if (!p.urb) zonas.push([p.s - (p.tipo === 'divisa' ? 90 : TREVO - 20), p.s + (p.tipo === 'divisa' ? 90 : TREVO - 20), 90]);
    for (const b of this.pontes) zonas.push([b.s0 - 40, b.s1 + 40, 70]);
    const livre = new Float32Array(n).fill(1);
    for (const [a, b, f] of zonas) for (let i = Math.max(0, Math.floor((a - f + ANTES) / PASSO)); i <= Math.min(n - 1, (b + f + ANTES) / PASSO); i++) livre[i] = Math.min(livre[i], ss(0, f, Math.max(a - (i * PASSO - ANTES), i * PASSO - ANTES - b, 0)));
    // na cidade de verdade a curva é a do mapa, e a rampa, a metade da real (nada onde há pátio, viaduto ou ponte)
    const fixo = new Float32Array(n).fill(NaN);
    const sobe = livre.slice();
    for (const u of this.urbs) {
      const i0 = Math.round((u.s0 + ANTES) / PASSO);
      const plano = [u.modo === 'passa' ? -1e9 : u.sPatio, u.sPosto ?? -1e9, ...u.eixo.trilho.map((q) => u.s(q[0]))];
      for (let j = 0; j < u.n - 1 && i0 + j < n; j++) {
        const s = u.s0 + j * PASSO;
        fixo[i0 + j] = (u.H[j + 1] - u.H[j]) / PASSO;
        livre[i0 + j] = 0;
        sobe[i0 + j] = Math.min(sobe[i0 + j], 0.5 * Math.min(1, ...plano.map((q) => ss(110, 190, Math.abs(s - q)))));
      }
      for (let k = 1; k < 8; k++) for (const i of [i0 - k, i0 + u.n - 1 + k]) if (i >= 0 && i < n) livre[i] = Math.min(livre[i], ss(0, 70, k * PASSO));
    }
    const last = F.H.length - 1;
    const rmin = 1 / 155;
    for (let i = 0; i < n; i++) K[i] = clamp(F.K[Math.min(last, Math.round(R[i] / PASSO))], -rmin, rmin) * livre[i];
    media(K, 2);
    // rampa da rodovia de verdade; a altitude real puxa de leve, para a viagem subir quando o Brasil sobe
    const g = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const j = clamp(Math.round(R[i] / PASSO), 10, Math.max(10, last - 10));
      g[i] = clamp(((F.Z[Math.min(last, j + 10)] - F.Z[Math.max(0, j - 10)]) / (20 * PASSO)) * 1.5, -0.07, 0.07);
    }
    media(g, 5);
    // rampa já com os trechos planos, sem quebra seca na entrada deles
    const K0 = K.slice();
    const y0 = F.Z[0];
    let y = y0;
    for (let i = 0; i < n; i++) {
      const j = Math.min(last, Math.round(R[i] / PASSO));
      g[i] = (g[i] + clamp((F.Z[j] - y) / 2500, -0.008, 0.008)) * sobe[i];
      y += g[i] * PASSO;
    }
    media(g, 2);
    // rumo que a pista persegue; onde ela voltaria para cima de si mesma, o laço é aberto aos poucos até haver espaço
    const alvo = new Float32Array(n);
    const calma = new Float32Array(n).fill(1);
    for (let i = 0; i < n; i++) alvo[i] = F.H[Math.min(last, Math.round(R[i] / PASSO))];
    for (let vez = 0; vez < 40; vez++) {
      this.anda(K0, g, livre, alvo, calma, fixo);
      const nos = this.lacos();
      if (!nos.length) break;
      for (const [a, b] of nos) {
        // mexe também em volta: só nas pontas do laço a estrada não teria como abrir
        const w = Math.max(30, Math.round((b - a) * 0.5));
        const p = Math.max(0, a - w);
        const q = Math.min(n, b + w);
        let m = 0;
        for (let i = p; i < q; i++) m += alvo[i];
        m /= q - p;
        for (let i = p; i < q; i++) {
          const f = 1 - 0.22 * (p ? ss(0, w, i - p) : 1) * (q < n ? ss(0, w, q - i) : 1);
          alvo[i] = m + (alvo[i] - m) * f;
          calma[i] *= f;
        }
      }
    }
  }
  /** pares de passos em que a pista chega a menos de 260 m dela mesma */
  private lacos(): [number, number][] {
    const { X, Z, n } = this;
    const C = 260;
    this.cel.clear();
    const out: [number, number][] = [];
    const key = (a: number, b: number) => a * 200003 + b;
    let ate = -1;
    for (let i = 0; i < n; i += 5) {
      const a = Math.floor(X[i] / C);
      const b = Math.floor(Z[i] / C);
      if (i > ate)
        for (let p = -1; p <= 1; p++)
          for (let q = -1; q <= 1; q++)
            for (const j of this.cel.get(key(a + p, b + q)) ?? [])
              if (i > ate && i - j > 70 && Math.hypot(X[i] - X[j], Z[i] - Z[j]) < C && this.volta(j, i)) {
                out.push([j, i]);
                ate = i + 40;
              }
      const k = key(a, b);
      const l = this.cel.get(k);
      if (l) l.push(i);
      else this.cel.set(k, [i]);
    }
    return out;
  }
  private cel = new Map<number, number[]>();
  /** andou bem mais do que se afastou: é laço, não reta */
  private volta(j: number, i: number): boolean {
    return Math.hypot(this.X[i] - this.X[j], this.Z[i] - this.Z[j]) < (i - j) * PASSO * 0.62;
  }
  /** a pista passa a menos de `r` do ponto, fora do pedaço s ± `fora`? (coordenadas da viagem) */
  perto(x: number, z: number, r: number, s = -1e9, fora = 0): boolean {
    const C = 260;
    const a = Math.floor(x / C);
    const b = Math.floor(z / C);
    for (let p = -1; p <= 1; p++)
      for (let q = -1; q <= 1; q++)
        for (const j of this.cel.get((a + p) * 200003 + b + q) ?? []) {
          if (Math.abs(j * PASSO - ANTES - s) < fora || Math.hypot(this.X[j] - x, this.Z[j] - z) > r + 30) continue;
          for (let k = Math.max(0, j - 3); k <= Math.min(this.n - 1, j + 3); k++) if (Math.hypot(this.X[k] - x, this.Z[k] - z) < r + 4) return true;
        }
    return false;
  }
  private anda(K0: Float32Array, g: Float32Array, livre: Float32Array, alvo: Float32Array, calma: Float32Array, fixo: Float32Array): void {
    const { n, K, H, X, Z, Y } = this;
    let h = alvo[0];
    let x = 0;
    let z = 0;
    let y = 0;
    const y0 = 0;
    for (let i = 0; i < n; i++) {
      K[i] = K0[i] * calma[i];
      const falta = clamp((alvo[i] - h) / 260, -1 / 520, 1 / 520) * livre[i];
      K[i] = fixo[i] === fixo[i] ? fixo[i] : clamp(K[i] + falta, -1 / 145, 1 / 145);
      H[i] = h;
      X[i] = x;
      Z[i] = z;
      Y[i] = y - y0;
      const hm = h + (K[i] * PASSO) / 2;
      x += Math.sin(hm) * PASSO;
      z += Math.cos(hm) * PASSO;
      h += K[i] * PASSO;
      y += g[i] * PASSO;
    }
    // o zero da viagem é a saída do pátio
    const i0 = ANTES / PASSO;
    const ox = X[i0];
    const oz = Z[i0];
    const oy = Y[i0];
    for (let i = 0; i < n; i++) {
      X[i] -= ox;
      Z[i] -= oz;
      Y[i] -= oy;
    }
  }

  /** ponto a `lat` m do eixo em s, nas coordenadas da viagem */
  ponto(s: number, lat: number): [number, number] {
    const f = clamp((s + ANTES) / PASSO, 0, this.n - 1.001);
    const i = Math.floor(f);
    const h = this.H[i] + (this.H[i + 1] - this.H[i]) * (f - i);
    return [this.X[i] + (this.X[i + 1] - this.X[i]) * (f - i) + Math.cos(h) * lat, this.Z[i] + (this.Z[i + 1] - this.Z[i]) * (f - i) - Math.sin(h) * lat];
  }
  /** metros reais já rodados em s: é o que a placa e o painel mostram */
  km(s: number): number {
    const S = this.nosS;
    let a = 0;
    let b = S.length - 1;
    while (a < b - 1) {
      const m = (a + b) >> 1;
      if (S[m] <= s) a = m;
      else b = m;
    }
    const f = clamp((s - S[a]) / Math.max(1, S[b] - S[a]), 0, 1);
    return this.nosR[a] + (this.nosR[b] - this.nosR[a]) * f;
  }
  /** metro da rodovia que está em s (o pedaço de verdade) */
  r(s: number): number {
    return this.R[clamp(Math.round((s + ANTES) / PASSO), 0, this.n - 1)];
  }
  rodovia(s: number): string {
    return em(this.real.br, this.r(s));
  }
  dupla(s: number): boolean {
    return !!em(this.real.dupla, this.r(s));
  }
  /** 0 asfalto · 1 barro · 2 balsa */
  piso(s: number): number {
    return em(this.real.piso, this.r(s));
  }
  uf(s: number): string {
    return em(this.real.uf, this.km(s));
  }
  bio(s: number): Bio {
    return em(this.real.bio, this.r(s));
  }
  biomas(): Bio[] {
    return [...new Set(this.real.bio.map((b) => b.v))];
  }
  private lados: Float32Array[] | null = null;
  /** quanto o terreno sobe (m) nas quatro linhas de lado no km de s: +1500, +450, −450, −1500 */
  lado(s: number, k: number): number {
    this.lados ??= [0, 1, 2, 3].map((c) => {
      const l = this.real.lado;
      const o = new Float32Array(this.n);
      for (let j = 0; j < this.n; j++) {
        const q = clamp(this.R[j] / 1000, 0, l.length / 4 - 1.001);
        const i = Math.floor(q);
        o[j] = (l[i * 4 + c] + (l[i * 4 + 4 + c] - l[i * 4 + c]) * (q - i)) * 3;
      }
      // onde dois pedaços de rodovia se emendam o morro muda aos poucos
      media(o, 9);
      media(o, 9);
      // encolhido no comprimento, o morro de verdade virava parede: a altura satura e sobe no máximo 1 m a cada 10 de pista
      for (let j = 0; j < this.n; j++) o[j] = o[j] > 0 ? ALTO * Math.tanh(o[j] / ALTO) : o[j];
      for (let j = 1; j < this.n; j++) o[j] = clamp(o[j], o[j - 1] - PASSO * 0.1, o[j - 1] + PASSO * 0.1);
      for (let j = this.n - 2; j >= 0; j--) o[j] = clamp(o[j], o[j + 1] - PASSO * 0.1, o[j + 1] + PASSO * 0.1);
      media(o, 4);
      return o;
    });
    const f = clamp((s + ANTES) / PASSO, 0, this.n - 1.001);
    const i = Math.floor(f);
    const a = this.lados[k];
    return a[i] + (a[i + 1] - a[i]) * (f - i);
  }
  private voltas: Curva[] | null = null;
  /** curvas que pedem placa: entrada, saída, raio e para que lado viram (+1 esquerda) */
  get curvas(): readonly Curva[] {
    if (this.voltas) return this.voltas;
    const l: Curva[] = [];
    for (let i = 0; i < this.n; i++) {
      const k = this.K[i];
      const s = i * PASSO - ANTES;
      if (Math.abs(k) < 1 / 300 || s < 0 || s > this.L) continue;
      const u = l[l.length - 1];
      const lado = k > 0 ? 1 : -1;
      if (u && u.lado === lado && s - u.s1 < 60) (u.s1 = s), (u.r = Math.min(u.r, 1 / Math.abs(k)));
      else l.push({ s0: s, s1: s, r: 1 / Math.abs(k), lado });
    }
    return (this.voltas = l.filter((c) => c.s1 - c.s0 > 24));
  }
  /** próxima cidade com trevo depois de s */
  proxima(s: number): Ponto | null {
    for (const p of this.pontos) if (p.s > s && (p.tipo === 'cidade' || p.tipo === 'passa')) return p;
    return null;
  }
}
/** no mapa a ponte leva às vezes o nome da rodovia: a placa mostra o do rio */
const RIO: Record<string, string> = { 'Rodovia Osvaldo Aranha': 'Rio Santa Maria' };
const nomeRio = (n: string): string => RIO[n] ?? (/^(Rodovia|Avenida|Ponte|Viaduto|Rua|BR)/.test(n) ? '' : n);
export interface Curva {
  s0: number;
  s1: number;
  r: number;
  lado: 1 | -1;
}
interface Peca {
  r: number;
  len: number;
  b0: number;
  b1: number;
  urb?: Urb;
}
interface Must {
  r: number;
  tipo: Ponto['tipo'];
  id: string;
  nome: string;
  lado: 1 | -1;
  pop: number;
}
