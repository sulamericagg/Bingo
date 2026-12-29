/* ============================================================
 *  MODELAGEM — casca oca de cabine: contorno lateral + janelas de verdade.
 *  A lateral é uma chapa com furos; o contorno (frente, teto, traseira) é uma tira com a quina
 *  arredondada e aberturas (para-brisa, vigia, teto solar). Tem parede com espessura, borracha
 *  no vão, vidro transparente e forro por dentro: dá para ver o banco e o painel.
 * ============================================================ */
import * as THREE from 'three';
import type { Mb, P2 } from './mb';
import { S, type Surf } from './mats';

export interface Opening {
  /** corta a tira por altura ('y': frente/trás) ou por profundidade ('z': teto) */
  by: 'y' | 'z';
  a: number;
  b: number;
  /** de que lado do centro (cz, cy) fica: 'f' frente, 'b' trás, 't' teto, 'd' chão */
  side: 'f' | 'b' | 't' | 'd';
  /** meia-largura do vão */
  hx: number;
  /** sem vidro */
  bare?: boolean;
  /** vidro deste vão com cor e transparência próprias */
  cor?: number;
  alfa?: number;
}
export interface HullOpts {
  /** contorno lateral [z, y][] (anti-horário com z para a direita), já arredondado */
  sil: P2[];
  /** meia-largura */
  hw: number;
  /** raio da quina lateral */
  r: number;
  color: number;
  surf?: Surf;
  inner?: number;
  /** superfície e brilho próprio do forro (luz que rebate dentro da cabine) */
  innerSurf?: Surf;
  innerK?: number;
  /** espessura da parede */
  t?: number;
  /** janelas do lado +x e do lado −x */
  left?: P2[][];
  right?: P2[][];
  /** recortes sem vidro no lado −x (vão de porta) */
  vaos?: P2[][];
  open?: Opening[];
  glass?: number;
  glassA?: number;
  /** centro do volume (para saber frente/trás) */
  cz: number;
  /** sem a parede deste lado (cabine aberta) */
  bareSides?: boolean;
  /** cor da borracha */
  seal?: number;
}

const mixN = (a: number, c: number, k: number) => a + (c - a) * k;
const area = (p: P2[]): number => {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i][0] * q[1] - q[0] * p[i][1];
  }
  return a / 2;
};

export function hull(b: Mb, o: HullOpts): void {
  const t = o.t ?? 0.05;
  const { hw, r } = o;
  const sf = o.surf ?? S.paint;
  const inner = o.inner ?? 0x2c2f33;
  const lining: Surf = o.innerSurf ?? [0.74, 0, 0.3, 0.1];
  const lk = o.innerK ?? 0.1;
  const seal = o.seal ?? 0x141517;
  const ops = o.open ?? [];
  let sil = o.sil.slice();
  if (area(sil) < 0) sil.reverse();
  // pontos extras onde os vãos começam e acabam
  for (const op of ops)
    for (const cut of [op.a, op.b]) {
      const k = op.by === 'y' ? 1 : 0;
      const nx: P2[] = [];
      for (let i = 0; i < sil.length; i++) {
        const p = sil[i];
        const q = sil[(i + 1) % sil.length];
        nx.push(p);
        if ((p[k] - cut) * (q[k] - cut) < -1e-9) {
          const f = (cut - p[k]) / (q[k] - p[k]);
          nx.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]);
        }
      }
      sil = nx;
    }
  const n = sil.length;
  const en: P2[] = sil.map((p, i) => {
    const q = sil[(i + 1) % n];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l];
  });
  /** normal no vértice i para o trecho e (vinco acima de ~40°) */
  const vn = (i: number, e: number): P2 => {
    const a = en[(i + n - 1) % n];
    const c = en[i];
    if (a[0] * c[0] + a[1] * c[1] < 0.76) return en[e];
    const l = Math.hypot(a[0] + c[0], a[1] + c[1]);
    return [(a[0] + c[0]) / l, (a[1] + c[1]) / l];
  };
  const inset = (d: number): P2[] =>
    sil.map((p, i) => {
      const a = en[(i + n - 1) % n];
      const c = en[i];
      const k = d / Math.max(0.4, 1 + a[0] * c[0] + a[1] * c[1]);
      return [p[0] - (a[0] + c[0]) * k, p[1] - (a[1] + c[1]) * k];
    });
  const opOf = (i: number): Opening | null => {
    const p = sil[i];
    const q = sil[(i + 1) % n];
    const mz = (p[0] + q[0]) / 2;
    const my = (p[1] + q[1]) / 2;
    const e = en[i];
    for (const op of ops) {
      const v = op.by === 'y' ? my : mz;
      if (v < op.a || v > op.b) continue;
      if (op.side === 'f' ? mz > o.cz && e[0] > 0.3 : op.side === 'b' ? mz < o.cz && e[0] < -0.3 : op.side === 't' ? e[1] > 0.5 : e[1] < -0.5) return op;
    }
    return null;
  };
  const arcN = b.lo ? 1 : 4;
  const in0 = inset(t);
  const inG = inset(t * 0.6);
  // seções da quina: [x, recuo, nx, peso da normal]
  const arc: [number, number, number, number][] = [];
  for (let i = 0; i <= arcN; i++) {
    const a = (i / arcN) * (Math.PI / 2);
    arc.push([hw - r + r * Math.sin(a), r * (1 - Math.cos(a)), Math.sin(a), Math.cos(a)]);
  }
  const insets = arc.map((s) => inset(s[1]));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const op = opOf(i);
    const n0 = vn(i, i);
    const n1 = vn(j, i);
    b.use(sf, o.color);
    const pt = (q: number, sx: number, who: 0 | 1) => {
      const s = arc[q];
      const p = insets[q][who ? j : i];
      const m = who ? n1 : n0;
      return b.vert(sx * s[0], p[1], p[0], sx * s[2], m[1] * s[3], m[0] * s[3]);
    };
    for (const sx of [1, -1]) {
      for (let q = 0; q < arcN; q++) {
        const a0 = pt(q, sx, 0);
        const a1 = pt(q, sx, 1);
        const c0 = pt(q + 1, sx, 0);
        const c1 = pt(q + 1, sx, 1);
        sx > 0 ? b.quad(a0, c0, c1, a1) : b.quad(a0, a1, c1, c0);
      }
    }
    // miolo da tira
    const flat = (xa: number, xb: number, P: P2[], s: number) => {
      // lataria deformada (warp): divide na largura para a curva aparecer
      const nx = b.warp ? Math.max(1, Math.round(((xb - xa) / (2 * hw)) * (b.lo ? 3 : 10))) : 1;
      for (let k = 0; k < nx; k++) strip(mixN(xa, xb, k / nx), mixN(xa, xb, (k + 1) / nx), P, s);
    };
    const strip = (x0: number, x1: number, P: P2[], s: number) => {
      const v = (x: number, k: number, m: P2) => b.vert(x, P[k][1], P[k][0], 0, m[1] * s, m[0] * s);
      const a0 = v(x0, i, n0);
      const a1 = v(x1, i, n0);
      const c1 = v(x1, j, n1);
      const c0 = v(x0, j, n1);
      s > 0 ? b.quad(a0, a1, c1, c0) : b.quad(a0, c0, c1, a1);
    };
    const X = hw - r;
    if (!op) flat(-X, X, sil, 1);
    else {
      if (op.hx < X) {
        flat(-X, -op.hx, sil, 1);
        flat(op.hx, X, sil, 1);
      }
      // borracha nas laterais do vão
      b.use(S.rubber, seal);
      for (const sx of [1, -1]) {
        const v = (P: P2[], k: number) => b.vert(sx * op.hx, P[k][1], P[k][0], -sx, 0, 0);
        const a0 = v(sil, i);
        const a1 = v(sil, j);
        const c0 = v(in0, i);
        const c1 = v(in0, j);
        sx > 0 ? b.quad(a0, a1, c1, c0) : b.quad(a0, c0, c1, a1);
      }
      if (!op.bare) {
        b.glass(op.cor ?? o.glass ?? 0x9fc4cc, op.alfa ?? o.glassA ?? 0.16);
        flat(-op.hx, op.hx, inG, 1);
      }
    }
    if (b.far) continue;
    // forro
    b.use(lining, inner, lk);
    if (!op) flat(-(hw - t), hw - t, in0, -1);
    else {
      flat(-(hw - t), -op.hx, in0, -1);
      flat(op.hx, hw - t, in0, -1);
    }
    // travessas no começo/fim do vão
    const pv = opOf((i + n - 1) % n);
    if ((op ? 1 : 0) !== (pv ? 1 : 0) || (op && pv && op !== pv)) {
      const w = (op ?? pv)!;
      b.use(S.rubber, seal);
      const e = en[i];
      const s = op ? 1 : -1;
      const tx = -e[1] * s;
      const ty = e[0] * s;
      const v = (x: number, P: P2[]) => b.vert(x, P[i][1], P[i][0], 0, ty, tx);
      const a0 = v(-w.hx, sil);
      const a1 = v(w.hx, sil);
      const c1 = v(w.hx, in0);
      const c0 = v(-w.hx, in0);
      op ? b.quad(a0, a1, c1, c0) : b.quad(a0, c0, c1, a1);
    }
  }
  if (o.bareSides) return;
  // laterais
  /** quina mais fechada que o recuo dá um lacinho no contorno (e a triangulação tapa a janela): encurta até o cruzamento */
  const tidy = (P: P2[]): P2[] => {
    if (P.length !== n) return P;
    const q = P.map((v) => [v[0], v[1]] as P2);
    const d = sil.map((v, i) => [sil[(i + 1) % n][0] - v[0], sil[(i + 1) % n][1] - v[1]] as P2);
    for (let k = 0; k < q.length && q.length > 4; ) {
      const m = q.length;
      const j = (k + 1) % m;
      const e: P2 = [q[j][0] - q[k][0], q[j][1] - q[k][1]];
      if (e[0] * d[k][0] + e[1] * d[k][1] > 1e-9) {
        k++;
        continue;
      }
      const u = d[(k + m - 1) % m];
      const w = d[j];
      const x = u[0] * w[1] - u[1] * w[0];
      const f = Math.abs(x) > 0.02 * Math.hypot(...u) * Math.hypot(...w) ? (e[0] * w[1] - e[1] * w[0]) / x : 0;
      q[j] = f ? [q[k][0] + u[0] * f, q[k][1] + u[1] * f] : [(q[k][0] + q[j][0]) / 2, (q[k][1] + q[j][1]) / 2];
      q.splice(k, 1);
      d.splice(k, 1);
      k = Math.max(0, k - 2);
    }
    return q;
  };
  const plate = (P0: P2[], hs: P2[][], x: number, s: number, who: 'out' | 'in' | 'glass') => {
    const P = who === 'glass' ? P0 : tidy(P0);
    const c = P.map(([a, d]) => new THREE.Vector2(a, d));
    const h = hs.map((q) => {
      const v = q.map(([a, d]) => new THREE.Vector2(a, d));
      if (THREE.ShapeUtils.area(v) > 0) v.reverse();
      return v;
    });
    const tr = THREE.ShapeUtils.triangulateShape(c, h);
    const all = [...c, ...h.flat()];
    const id = all.map((p) => b.vert(x, p.y, p.x, s, 0, 0));
    for (const q of tr) s > 0 ? b.tri(id[q[0]], id[q[2]], id[q[1]]) : b.tri(id[q[0]], id[q[1]], id[q[2]]);
  };
  // janela que encosta no contorno estraga o recorte: os vértices de fora voltam para dentro com folga
  const edge = tidy(insets[arcN]);
  const room = (v: P2): number => {
    let ins = false;
    let d = 1e9;
    for (let i = 0, j = edge.length - 1; i < edge.length; j = i++) {
      const [ax, ay] = edge[j];
      const [bx, by] = edge[i];
      if (ay > v[1] !== by > v[1] && v[0] < ((bx - ax) * (v[1] - ay)) / (by - ay) + ax) ins = !ins;
      const l = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
      const k = Math.max(0, Math.min(1, ((v[0] - ax) * (bx - ax) + (v[1] - ay) * (by - ay)) / l));
      d = Math.min(d, Math.hypot(v[0] - ax - (bx - ax) * k, v[1] - ay - (by - ay) * k));
    }
    return ins ? d : -d;
  };
  const fit = (w: P2[]): P2[] => {
    const cx = w.reduce((q, v) => q + v[0], 0) / w.length;
    const cy = w.reduce((q, v) => q + v[1], 0) / w.length;
    return w.map((v) => {
      let k = 1;
      while (k > 0.5 && room([cx + (v[0] - cx) * k, cy + (v[1] - cy) * k]) < 0.012) k -= 0.02;
      return [cx + (v[0] - cx) * k, cy + (v[1] - cy) * k] as P2;
    });
  };
  for (const [sx, wins0] of [[1, o.left ?? []], [-1, [...(o.right ?? []), ...(o.vaos ?? [])]]] as [number, P2[][]][]) {
    const wins = wins0.map(fit);
    const abertos = sx < 0 ? (o.vaos?.length ?? 0) : 0;
    b.use(sf, o.color);
    plate(insets[arcN], wins, sx * hw, sx, 'out');
    if (!b.far) {
      b.use(lining, inner, lk);
      plate(in0, wins, sx * (hw - t), -sx, 'in');
    }
    for (const [iw, w0] of wins.entries()) {
      const w = area(w0) > 0 ? w0 : w0.slice().reverse();
      b.use(S.rubber, seal);
      for (let i = 0; i < w.length && !b.far; i++) {
        const p = w[i];
        const q = w[(i + 1) % w.length];
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        const nz = -(q[1] - p[1]) / l;
        const ny = (q[0] - p[0]) / l;
        const v = (x: number, k: P2) => b.vert(sx * x, k[1], k[0], 0, ny, nz);
        const a0 = v(hw, p);
        const a1 = v(hw, q);
        const c0 = v(hw - t, p);
        const c1 = v(hw - t, q);
        sx > 0 ? b.quad(a0, c0, c1, a1) : b.quad(a0, a1, c1, c0);
      }
      // moldura fina de borracha por fora
      b.fine(() => ring(b, w, sx * (hw + 0.004), sx, 0.022));
      if (iw >= wins.length - abertos) continue;
      b.glass(o.glass ?? 0x9fc4cc, o.glassA ?? 0.16);
      plate(w, [], sx * (hw - t * 0.55), sx, 'glass');
    }
  }
}
/** friso plano em volta de um contorno (borracha de janela, borda de porta) no plano ZY */
export function ring(b: Mb, poly: P2[], x: number, s: number, w: number): void {
  const p = area(poly) > 0 ? poly : poly.slice().reverse();
  const n = p.length;
  const off = (k: number): P2[] =>
    p.map((c, i) => {
      const a = p[(i + n - 1) % n];
      const d = p[(i + 1) % n];
      const l0 = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      const l1 = Math.hypot(d[0] - c[0], d[1] - c[1]) || 1;
      const x0 = (c[1] - a[1]) / l0, y0 = -(c[0] - a[0]) / l0, x1 = (d[1] - c[1]) / l1, y1 = -(d[0] - c[0]) / l1;
      const m = k / Math.max(0.4, 1 + x0 * x1 + y0 * y1);
      return [c[0] + (x0 + x1) * m, c[1] + (y0 + y1) * m];
    });
  const O = off(w);
  const a = p.map((q) => b.vert(x, q[1], q[0], s, 0, 0));
  const c = O.map((q) => b.vert(x, q[1], q[0], s, 0, 0));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    s > 0 ? b.quad(a[i], a[j], c[j], c[i]) : b.quad(a[i], c[i], c[j], a[j]);
  }
}
