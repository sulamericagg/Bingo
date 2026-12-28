/* ============================================================
 *  NOITES — o mundo grande em volta do bosque do acampamento.
 *  Só contas (sem three): regiões, relevo, estradas e lugares saem da semente,
 *  iguais em todos os aparelhos. Nada aqui depende da ordem em que se anda.
 *
 *    const w = new Wild(semente);
 *    w.field(x, z)       altura do chão
 *    w.mix(x, z, out)    peso de cada região (soma 1): cor, mata, neblina
 *    w.road(x, z)        distância até a estrada (m; 99 = longe)
 *    w.places            torre, casa velha, posto, acampamento perdido…
 * ============================================================ */
import { rng, TAU, WORLD_R } from './data';
import { fbm2, hash2, vnoise2 } from '../../3d/nature/noise';
import { PLACE, type PlaceKind } from './places';

/** borda do mundo (m) */
export const BIG_R = 660;
/** nível da água dos lagos e do brejo */
export const WATER_Y = -1;

export const enum RG {
  Mata = 0,
  Pinhal = 1,
  Brejo = 2,
  Morro = 3,
  Lago = 4,
  Queimado = 5,
  Neve = 6,
}
export const RG_N = 7;
/** por região: altura média, relevo, chance de árvore por casa de 4 m */
export const RG_Y = [0.7, 2.6, -0.75, 6.5, -3.4, 0.6, 5.5];
const RG_AMP = [1, 1.3, 0.34, 3, 0.35, 0.8, 1.7];
export const RG_TREES = [0.4, 0.52, 0.2, 0.1, 0.05, 0.2, 0.27];

const SITE = 164;
const SN = 9;
interface Site {
  x: number;
  z: number;
  k: RG;
}
export interface Place {
  /** número do lugar (o mesmo em todos os aparelhos) */
  i: number;
  k: PlaceKind;
  x: number;
  z: number;
  /** rumo da frente */
  yaw: number;
  /** raio plano */
  r: number;
  y: number;
  far: number;
}
export interface RoadPt {
  x: number;
  z: number;
  y: number;
  /** o chão natural aqui fica debaixo d'água: estiva de troncos por cima */
  wet: boolean;
}

const sm = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** saídas do acampamento (as três trilhas de sempre) */
export const EXITS = [0.4, 2.5, 4.6];
export const ROAD_W = 2.7;
const RC = 32;

export class Wild {
  readonly sites: Site[] = [];
  readonly places: Place[] = [];
  readonly roads: RoadPt[][] = [];
  private segs = new Map<number, number[]>();
  private sa: RoadPt[] = [];
  private sb: RoadPt[] = [];
  private s: number;
  private tmp = new Float32Array(RG_N);

  constructor(readonly seed: number, private hills: { x: number; z: number; h: number; s: number }[]) {
    this.s = (seed ^ 0x3c6ef372) & 0xffff;
    this.mkSites();
    this.mkPlaces();
    this.mkRoads();
  }

  /* ------------------------------ regiões ------------------------------ */
  private mkSites(): void {
    const r = rng(this.seed ^ 0x51ab3c);
    let bag: RG[] = [];
    const draw = (d: number): RG => {
      if (!bag.length) {
        bag = [RG.Mata, RG.Pinhal, RG.Brejo, RG.Morro, RG.Lago, RG.Queimado, RG.Neve];
        for (let i = bag.length - 1; i > 0; i--) {
          const j = Math.floor(r() * (i + 1));
          [bag[i], bag[j]] = [bag[j], bag[i]];
        }
      }
      // neve e queimada só longe do acampamento
      let q = bag.findIndex((k) => d > 330 || (k !== RG.Neve && (d > 230 || k !== RG.Queimado)));
      if (q < 0) q = 0;
      return bag.splice(q, 1)[0];
    };
    const c = (SN - 1) / 2;
    const all: { x: number; z: number; d: number; n: number }[] = [];
    for (let j = 0; j < SN; j++)
      for (let i = 0; i < SN; i++) {
        const x = (i - c + (r() - 0.5) * 0.62) * SITE;
        const z = (j - c + (r() - 0.5) * 0.62) * SITE;
        all.push({ x, z, d: Math.hypot(x, z), n: j * SN + i });
      }
    // de dentro para fora: o saquinho de regiões garante todas perto o bastante para achar
    for (const q of [...all].sort((a, b) => a.d - b.d || a.n - b.n)) this.sites[q.n] = { x: q.x, z: q.z, k: q.d < 125 ? RG.Mata : draw(q.d) };
  }
  mix(x: number, z: number, out: Float32Array): Float32Array {
    out.fill(0);
    const s = this.s;
    const wx = x + (vnoise2(x / 47, z / 47, s + 1) - 0.5) * 52;
    const wz = z + (vnoise2(x / 47, z / 47, s + 2) - 0.5) * 52;
    const c = (SN - 1) / 2;
    const ci = Math.max(0, Math.min(SN - 1, Math.round(wx / SITE + c)));
    const cj = Math.max(0, Math.min(SN - 1, Math.round(wz / SITE + c)));
    let m = 1e9;
    for (let j = Math.max(0, cj - 1); j <= Math.min(SN - 1, cj + 1); j++)
      for (let i = Math.max(0, ci - 1); i <= Math.min(SN - 1, ci + 1); i++) {
        const q = this.sites[j * SN + i];
        const d = Math.hypot(q.x - wx, q.z - wz);
        _d[(j - cj + 1) * 3 + i - ci + 1] = d;
        if (d < m) m = d;
      }
    let sum = 0;
    for (let j = Math.max(0, cj - 1); j <= Math.min(SN - 1, cj + 1); j++)
      for (let i = Math.max(0, ci - 1); i <= Math.min(SN - 1, ci + 1); i++) {
        const e = (_d[(j - cj + 1) * 3 + i - ci + 1] - m) / 8.5;
        if (e > 7) continue;
        const w = Math.exp(-e);
        out[this.sites[j * SN + i].k] += w;
        sum += w;
      }
    // o bosque do acampamento é sempre mata
    const k = sm(WORLD_R - 6, WORLD_R + 48, Math.hypot(x, z));
    for (let i = 0; i < RG_N; i++) out[i] = (out[i] / sum) * k;
    out[RG.Mata] += 1 - k;
    return out;
  }
  /** região dominante */
  region(x: number, z: number): RG {
    const w = this.mix(x, z, this.tmp);
    let b = 0;
    for (let i = 1; i < RG_N; i++) if (w[i] > w[b]) b = i;
    return b;
  }

  /* ------------------------------ relevo ------------------------------ */
  /** chão natural, sem estrada nem lugar */
  private raw(x: number, z: number): number {
    const d = Math.hypot(x, z);
    if (d < 18) return 0;
    let y = 0;
    if (d < WORLD_R + 46)
      for (const h of this.hills) {
        const dx = x - h.x;
        const dz = z - h.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < h.s * h.s * 9) y += h.h * Math.exp(-d2 / (2 * h.s * h.s));
      }
    // rampa macia até o acampamento (degrau curto fazia caminhão decolar)
    if (d < 44) y *= sm(18, 44, d);
    const k = sm(WORLD_R - 10, WORLD_R + 52, d);
    if (k > 0) {
      const w = this.mix(x, z, this.tmp);
      let by = 0;
      let am = 0;
      for (let i = 0; i < RG_N; i++) if (w[i]) (by += w[i] * RG_Y[i]), (am += w[i] * RG_AMP[i]);
      const s = this.s;
      y += k * (by + ((fbm2(x / 88, z / 88, s + 5, 2) - 0.5) * 7 + (vnoise2(x / 23, z / 23, s + 9) - 0.5) * 1.5) * am);
    }
    if (d > BIG_R - 34) y += ((d - BIG_R + 34) / 34) ** 2 * 16;
    return y;
  }
  private flat(x: number, z: number, y: number): number {
    for (const p of this.places) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < p.r + 14) y += (p.y - y) * (1 - sm(p.r, p.r + 14, d));
    }
    return y;
  }
  field(x: number, z: number): number {
    let y = this.raw(x, z);
    if (Math.hypot(x, z) < WORLD_R - 24) return y;
    y = this.flat(x, z, y);
    const d = this.road(x, z, true);
    if (d < 9) y += (_ry - y) * (1 - sm(ROAD_W + 0.4, 9, d));
    return y;
  }

  /* ------------------------------ lugares ------------------------------ */
  private mkPlaces(): void {
    const r = rng(this.seed ^ 0x7f4a11);
    const order = this.sites.map((s, n) => ({ s, n, d: Math.hypot(s.x, s.z) })).filter((q) => q.d > 165 && q.d < BIG_R - 62 && q.s.k !== RG.Lago);
    order.sort((a, b) => a.d - b.d || a.n - b.n);
    const all = Object.keys(PLACE) as PlaceKind[];
    let bag: PlaceKind[] = [];
    for (const q of order) {
      if (this.places.length >= 22) break;
      if (!bag.length) {
        bag = [...all];
        for (let i = bag.length - 1; i > 0; i--) {
          const j = Math.floor(r() * (i + 1));
          [bag[i], bag[j]] = [bag[j], bag[i]];
        }
      }
      const yaw = r() * TAU;
      const fits = (k: PlaceKind) => (k === 'caverna' ? q.s.k === RG.Morro || q.s.k === RG.Neve || q.s.k === RG.Pinhal : k === 'pista' ? q.d > 260 && q.d < BIG_R - 90 && q.s.k !== RG.Brejo : true);
      let b = bag.findIndex(fits);
      if (b < 0) b = 0;
      const k = bag.splice(b, 1)[0];
      if (!fits(k)) continue;
      this.places.push({ i: this.places.length, k, x: q.s.x, z: q.s.z, yaw, r: PLACE[k].r, y: Math.max(-0.1, this.raw(q.s.x, q.s.z)), far: q.d });
    }
  }

  /* ------------------------------ estradas ------------------------------ */
  private mkRoads(): void {
    const r = rng(this.seed ^ 0x2255d1);
    const P = [...EXITS.map((a) => ({ x: Math.cos(a) * (WORLD_R - 8), z: Math.sin(a) * (WORLD_R - 8), on: true })), ...this.places.map((p) => ({ x: p.x, z: p.z, on: false }))];
    const cost = (a: { x: number; z: number }, b: { x: number; z: number }) => {
      const L = Math.hypot(b.x - a.x, b.z - a.z);
      const t = Math.max(0, Math.min(1, -(a.x * (b.x - a.x) + a.z * (b.z - a.z)) / (L * L)));
      if (Math.hypot(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) < WORLD_R - 10) return 1e6 + L;
      let c = L;
      for (let i = 1; i < 5; i++) if (this.region(a.x + ((b.x - a.x) * i) / 5, a.z + ((b.z - a.z) * i) / 5) === RG.Lago) c += L * 0.25;
      return c;
    };
    for (let n = 0; n < this.places.length; n++) {
      let bi = -1;
      let bj = -1;
      let bc = 1e12;
      for (let i = 0; i < P.length; i++)
        if (P[i].on)
          for (let j = 0; j < P.length; j++) {
            if (P[j].on) continue;
            const c = cost(P[i], P[j]);
            if (c < bc) (bc = c), (bi = i), (bj = j);
          }
      if (bj < 0) break;
      P[bj].on = true;
      this.addRoad(P[bi], P[bj], r);
    }
  }
  private addRoad(a: { x: number; z: number }, b: { x: number; z: number }, r: () => number): void {
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.max(3, Math.round(L / 8));
    const nx = -(b.z - a.z) / L;
    const nz = (b.x - a.x) / L;
    const A = Math.min(34, L * 0.13);
    const p0 = r() * 50;
    const p1 = r() * 50;
    const pts: RoadPt[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const e = Math.sin(Math.PI * t);
      const o = e * A * (Math.sin(t * L * 0.021 + p0) * 0.65 + Math.sin(t * L * 0.052 + p1) * 0.3);
      const x = a.x + (b.x - a.x) * t + nx * o;
      const z = a.z + (b.z - a.z) * t + nz * o;
      pts.push({ x, z, y: this.flat(x, z, this.raw(x, z)), wet: false });
    }
    // subida macia: média das alturas vizinhas; sobre a água vira aterro com troncos
    const y0 = pts.map((p) => p.y);
    pts.forEach((p, i) => {
      let s = 0;
      let c = 0;
      for (let k = -4; k <= 4; k++) if (y0[i + k] !== undefined) (s += y0[i + k] * (5 - Math.abs(k))), (c += 5 - Math.abs(k));
      p.wet = y0[i] < WATER_Y + 0.25;
      p.y = i === 0 || i === n ? y0[i] : Math.max(WATER_Y + 0.42, s / c);
    });
    this.roads.push(pts);
    for (let i = 0; i < n; i++) {
      const id = this.sa.length;
      this.sa.push(pts[i]);
      this.sb.push(pts[i + 1]);
      const x0 = Math.min(pts[i].x, pts[i + 1].x) - 11;
      const x1 = Math.max(pts[i].x, pts[i + 1].x) + 11;
      const z0 = Math.min(pts[i].z, pts[i + 1].z) - 11;
      const z1 = Math.max(pts[i].z, pts[i + 1].z) + 11;
      for (let cx = Math.floor(x0 / RC); cx <= Math.floor(x1 / RC); cx++)
        for (let cz = Math.floor(z0 / RC); cz <= Math.floor(z1 / RC); cz++) {
          const k = (cx + 256) * 1024 + cz + 256;
          let l = this.segs.get(k);
          if (!l) this.segs.set(k, (l = []));
          l.push(id);
        }
    }
  }
  /** distância até a estrada mais perto (99 = nenhuma por aqui) */
  road(x: number, z: number, wantY = false): number {
    const l = this.segs.get((Math.floor(x / RC) + 256) * 1024 + Math.floor(z / RC) + 256);
    if (!l) return 99;
    let m = 99;
    for (const i of l) {
      const a = this.sa[i];
      const b = this.sb[i];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
      const d = Math.hypot(a.x + dx * t - x, a.z + dz * t - z);
      if (d < m) {
        m = d;
        if (wantY) _ry = a.y + (b.y - a.y) * t;
      }
    }
    return m;
  }
  /** lugar que cobre (x,z), com folga `pad` */
  placeAt(x: number, z: number, pad = 0): Place | null {
    for (const p of this.places) if (Math.abs(p.x - x) < p.r + pad && Math.hypot(p.x - x, p.z - z) < p.r + pad) return p;
    return null;
  }
  /** clareiras e moitas: 0,35 (aberto) … 1,35 (fechado) */
  clump(x: number, z: number): number {
    return 0.35 + sm(0.3, 0.68, fbm2(x / 31, z / 31, this.s + 17, 2));
  }
  hash(x: number, z: number, k: number): number {
    return hash2(x, z, this.s + k);
  }
}
const _d = new Float32Array(9);
let _ry = 0;
