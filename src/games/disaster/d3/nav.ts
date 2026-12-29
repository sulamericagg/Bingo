/* ============================================================
 *  DESASTRES 3 — caminhos: pontos declarados pelo mapa; quem se enxerga no mesmo piso se liga sozinho,
 *  escadas e rampas são ligações explícitas. Ponto preso a uma peça (`part`) some quando ela cai.
 * ============================================================ */
export interface NavBox {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  oneWay?: boolean;
  ground?: boolean;
}
export interface NavNode {
  x: number;
  y: number;
  z: number;
  part: number;
  e: number[];
}
export class Nav {
  n: NavNode[] = [];
  constructor(private ok: (part: number) => boolean) {}
  add(x: number, y: number, z: number, part = -1): number {
    this.n.push({ x, y, z, part, e: [] });
    return this.n.length - 1;
  }
  link(...ids: number[]): void {
    for (let i = 1; i < ids.length; i++) {
      this.n[ids[i - 1]].e.push(ids[i]);
      this.n[ids[i]].e.push(ids[i - 1]);
    }
  }
  /** liga todos os pares do mesmo piso com vista livre */
  auto(boxes: readonly NavBox[], max = 17): void {
    const N = this.n;
    const low = boxes.filter((b) => !b.oneWay && !b.ground);
    for (let i = 0; i < N.length; i++) {
      const a = N[i];
      const near = low.filter((b) => b.y1 > a.y + 0.42 && b.y0 < a.y + 1.05 && b.x0 < a.x + max && b.x1 > a.x - max && b.z0 < a.z + max && b.z1 > a.z - max);
      for (let j = i + 1; j < N.length; j++) {
        const c = N[j];
        if (Math.abs(a.y - c.y) > 0.3 || Math.hypot(a.x - c.x, a.z - c.z) > max || a.e.includes(j)) continue;
        if (near.every((b) => !hit(a.x, a.z, c.x, c.z, b, 0.4))) this.link(i, j);
      }
    }
  }
  nearest(x: number, y: number, z: number): number {
    let best = -1;
    let bd = 1e9;
    for (let i = 0; i < this.n.length; i++) {
      const q = this.n[i];
      if (q.part >= 0 && !this.ok(q.part)) continue;
      const d = Math.hypot(q.x - x, q.z - z) + Math.abs(q.y - y) * 4;
      if (d < bd) (bd = d), (best = i);
    }
    return best;
  }
  /** menor caminho entre dois pontos do mundo (índices); vazio = não dá */
  path(x: number, y: number, z: number, tx: number, ty: number, tz: number): number[] {
    const a = this.nearest(x, y, z);
    const b = this.nearest(tx, ty, tz);
    if (a < 0 || b < 0) return [];
    const g = new Map<number, number>([[a, 0]]);
    const from = new Map<number, number>();
    const open = new Set([a]);
    while (open.size) {
      let c = -1;
      let f = 1e9;
      for (const i of open) {
        const q = this.n[i];
        const t = g.get(i)! + Math.hypot(q.x - tx, q.z - tz, q.y - ty);
        if (t < f) (f = t), (c = i);
      }
      if (c === b) {
        const o = [b];
        while (from.has(o[0])) o.unshift(from.get(o[0])!);
        return o;
      }
      open.delete(c);
      const p = this.n[c];
      for (const j of p.e) {
        const q = this.n[j];
        if (q.part >= 0 && !this.ok(q.part)) continue;
        const t = g.get(c)! + Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
        if (t < (g.get(j) ?? 1e9)) {
          g.set(j, t);
          from.set(j, c);
          open.add(j);
        }
      }
    }
    return [];
  }
}
/** segmento em planta contra a caixa engordada de m */
function hit(ax: number, az: number, bx: number, bz: number, b: NavBox, m: number): boolean {
  let t0 = 0;
  let t1 = 1;
  for (const [o, d, lo, hi] of [[ax, bx - ax, b.x0 - m, b.x1 + m], [az, bz - az, b.z0 - m, b.z1 + m]]) {
    if (Math.abs(d) < 1e-6) {
      if (o < lo || o > hi) return false;
      continue;
    }
    const p = (lo - o) / d;
    const q = (hi - o) / d;
    t0 = Math.max(t0, Math.min(p, q));
    t1 = Math.min(t1, Math.max(p, q));
    if (t0 > t1) return false;
  }
  return true;
}
