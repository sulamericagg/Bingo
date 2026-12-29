/* ============================================================
 *  ESTRADA DO BRASIL — a rota (rota.ts) no formato que o motor de estrada entende (src/3d/road).
 *  Pontos a cada 2 m num pedaço de até 400 km; paradas, pontes e guarda-corpos só os de perto ficam na conta.
 * ============================================================ */
import { type Bridge, DS, HALF, type Rail, Road, type Stop } from '../../3d/road/road';
import type { RoadLook } from '../../3d/road/look';
import type { Urb } from './cidade';
import { ANTES, DEPOIS, PASSO, type Ponto, type Rota, TREVO } from './rota';

const MAX = 200000;
export class Estrada extends Road {
  private todas: { stops: Stop[]; bridges: Bridge[]; rails: Rail[] };
  private foi = 1e9;
  /** todas as paradas da viagem (a lista `stops` só tem as de perto) */
  get todasParadas(): readonly Stop[] {
    return this.todas.stops;
  }
  get todasPontes(): readonly Bridge[] {
    return this.todas.bridges;
  }
  constructor(readonly rota: Rota, look: RoadLook, seed: number, s = 0) {
    super(seed, rota.L / 1000, { stops: [], after: DEPOIS, look, window: Math.min(MAX, Math.floor((ANTES + rota.L + DEPOIS) / DS) + 1) });
    this.todas = { stops: paradas(rota), bridges: rota.pontes.map((b) => ({ s0: b.s0, s1: b.s1, feitio: b.feitio, agua: b.agua, rio: b.rio })), rails: trilhos(rota) };
    this.ladoSai = this.todas.stops.find((q) => q.kind === 'depot')!.side;
    this.ladoChega = this.todas.stops.find((q) => q.kind === 'dest')!.side;
    this.abre(s);
    this.tudo();
  }
  /** listas inteiras: para quem monta a viagem no carregamento */
  tudo(): void {
    this.poe(-1e9, 1e9);
    this.foi = 1e9;
  }
  /** listas só do que está perto: a conta do chão passa por elas milhares de vezes por pedaço */
  foco(s: number): void {
    if (Math.abs(s - this.foi) < 400) return;
    this.foi = s;
    this.poe(s - 3000, s + 4200);
    // acabou o pedaço guardado (só na escala real): abre o seguinte
    const fim = this.s0 + this.n * DS;
    if (s > fim - 9000 && fim < this.end) this.preenche(s - 9000);
  }
  /** na terra a roda sobe e desce nas costelas e panelas; na ponte de tábua, treme */
  override ground(s: number, lat: number, y0: number): number {
    if (lat > HALF) {
      // a outra pista, onde a BR se abre, está na mesma altura da nossa
      const u = this.rota.urb(s);
      const d = u ? u.sep(s) : 0;
      if (d > 1 && Math.abs(lat - d) < 5.2) return y0 + 0.02;
    }
    const g = super.ground(s, lat, y0);
    if (!this.rota.temTerra || Math.abs(lat) > HALF + 0.4 || !this.rota.barro(s)) return g;
    if (this.bridges.some((b) => s > b.s0 && s < b.s1)) return g + 0.008 * Math.sin(s * 9.2);
    return g + 0.022 * Math.sin(s * 1.05 + lat * 1.9) + 0.03 * Math.sin(s * 0.41 - lat * 0.8) + 0.018 * Math.sin(s * 2.7 + lat) - 0.02;
  }
  override fecha(s: number): boolean {
    return !!this.rota.urb(s);
  }
  override vala(s: number): number {
    const u = this.rota.urb(s);
    return u ? 1 - Math.min(1, (s - u.s0) / 60, (u.s1 - s) / 60) : 1;
  }
  override tinta(s: number): number {
    const d = this.rota.urb(s)?.sep(s) ?? 0;
    return d > 7.7 ? -3 : d > 0.3 ? -1 : super.tinta(s);
  }
  private poe(a: number, b: number): void {
    const t = this.todas;
    const so = <T>(to: T[], from: T[], at: (q: T) => number) => {
      to.length = 0;
      for (const q of from) if (at(q) > a && at(q) < b) to.push(q);
    };
    so(this.stops, t.stops, (q) => q.s);
    so(this.bridges, t.bridges, (q) => q.s0);
    so(this.rails, t.rails, (q) => q.s0);
  }
  private abre(s: number): void {
    this.preenche(this.n < MAX ? -ANTES : s - 9000);
    // a origem do desenho começa perto de quem dirige
    const i = this.idx(s);
    const dx = Math.round(this.X[i] / 48) * 48;
    const dz = Math.round(this.Z[i] / 48) * 48;
    for (let k = 0; k < this.n; k++) {
      this.X[k] -= dx;
      this.Z[k] -= dz;
    }
    this.ox += dx;
    this.oz += dz;
  }
  private preenche(de: number): void {
    const R = this.rota;
    this.s0 = Math.max(-ANTES, Math.min(Math.floor((this.end - this.n * DS) / DS) * DS, Math.floor(de / DS) * DS));
    for (let k = 0; k < this.n; k++) {
      const f = (this.s0 + k * DS + ANTES) / PASSO;
      const i = Math.max(0, Math.min(R.n - 2, Math.floor(f)));
      const t = f - i;
      const h0 = R.H[i];
      const h1 = R.H[i + 1];
      // Hermite: passa pelos pontos com o rumo certo
      const t2 = t * t;
      const t3 = t2 * t;
      const a = 2 * t3 - 3 * t2 + 1;
      const b = (t3 - 2 * t2 + t) * PASSO;
      const c = 3 * t2 - 2 * t3;
      const d = (t3 - t2) * PASSO;
      this.X[k] = R.X[i] * a + Math.sin(h0) * b + R.X[i + 1] * c + Math.sin(h1) * d - this.ox;
      this.Z[k] = R.Z[i] * a + Math.cos(h0) * b + R.Z[i + 1] * c + Math.cos(h1) * d - this.oz;
      const y0 = R.Y[Math.max(0, i - 1)];
      const y1 = R.Y[i];
      const y2 = R.Y[i + 1];
      const y3 = R.Y[Math.min(R.n - 1, i + 2)];
      this.Y[k] = y1 * a + ((y2 - y0) / 2) * (b / PASSO) + y2 * c + ((y3 - y1) / 2) * (d / PASSO);
      this.H[k] = h0 + (h1 - h0) * t;
      this.K[k] = R.K[i] + (R.K[i + 1] - R.K[i]) * t;
    }
  }
}
/** pátio, trevos, postos e chegada */
function paradas(R: Rota): Stop[] {
  const sai = R.urbs.find((u) => u.modo === 'sai');
  const chega = R.urbs.find((u) => u.modo === 'chega');
  const out: Stop[] = [sai ? patio(sai, 'depot') : { s: 40, kind: 'depot', side: -1, name: 0, half: 92, deep: 52 }];
  R.pontos.forEach((p, i) => p.urb || out.push(trevoDe(p, i)));
  R.urbs.forEach((u, i) => u.sPosto !== null && out.push({ s: u.sPosto, kind: 'station', side: -1, name: 60 + i, half: 62, deep: 32 }));
  const passo = R.escala === 1 ? 38000 : R.escala === 5 ? 13000 : 5600;
  const livre = (s: number) => !R.junto(s, 420) && !R.urbs.some((u) => u.dentro(s, 500)) && !R.pontes.some((b) => s > b.s0 - 330 && s < b.s1 + 330) && Math.abs(R.K[Math.round((s + ANTES) / PASSO)]) < 1 / 700;
  let k = 0;
  for (let s = Math.min(passo * 0.6, R.L * 0.42); s < R.L - 900; s += passo) {
    // procura a reta mais perto
    for (let d = 0; d < 1500; d += 40) {
      const q = livre(s + d) ? s + d : livre(s - d) ? s - d : 0;
      if (!q || q < 800 || q > R.L - 900) continue;
      const posto = k % 3 !== 1;
      out.push({ s: q, kind: posto ? 'station' : 'rest', side: -1, name: 100 + k++, half: posto ? 62 : 50, deep: 32 });
      break;
    }
  }
  out.push(chega ? patio(chega, 'dest') : { s: R.L, kind: 'dest', side: -1, name: 0, half: 104, deep: 42 });
  return out.sort((a, b) => a.s - b.s);
}
/** pátio de carga da cidade: sempre o mesmo chão, o mesmo desenho e o mesmo lado, para quem chega e para quem sai */
function patio(u: Urb, kind: 'depot' | 'dest'): Stop {
  const n = [...u.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 997;
  const F = [['silo', 'arm1', 'tanque', 'arm2'], ['arm2', 'silo', 'arm1', 'tanque'], ['tanque', 'arm1', 'silo', 'arm2'], ['arm1', 'tanque', 'arm2', 'silo']];
  return { s: u.sPatio, kind, side: u.patio!.lado, vira: u.patio!.vira, fundo: F[n % 4], name: n % 20, half: 104, deep: 46 };
}
export function trevoDe(p: Ponto, i: number): Stop {
  if (p.tipo === 'divisa' || p.tipo === 'pedagio') return { s: p.s, kind: 'trevo', side: -1, name: i, half: 70, deep: 26 };
  return { s: p.s, kind: 'trevo', side: p.lado, name: i, half: TREVO - 40, deep: 92 };
}
/** guarda-corpo: cabeceira de ponte e lado de fora da curva com barranco */
function trilhos(R: Rota): Rail[] {
  const out: Rail[] = [];
  const longe = (s: number) => !R.junto(s, TREVO + 20);
  for (const b of R.pontes) for (const side of [1, -1] as const) out.push({ s0: b.s0 - 52, s1: b.s0 - 0.5, side, madeira: !!b.feitio }, { s0: b.s1 + 0.5, s1: b.s1 + 52, side, madeira: !!b.feitio });
  for (const side of [1, -1] as const) {
    let a = -1;
    for (let s = 300; s < R.L - 300; s += PASSO) {
      const k = R.K[(s + ANTES) / PASSO];
      const cai = k * side < -1 / 460 && R.lado(s, side > 0 ? 1 : 2) < -7 && longe(s) && !R.pontes.some((b) => s > b.s0 - 60 && s < b.s1 + 60);
      if (cai && a < 0) a = s;
      if (!cai && a >= 0) {
        if (s - a >= 60) out.push({ s0: a, s1: s, side, madeira: R.barro((a + s) / 2) });
        a = -1;
      }
    }
  }
  return out.sort((p, q) => p.s0 - q.s0);
}
