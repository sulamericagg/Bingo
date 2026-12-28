/* ============================================================
 *  BLOOP PINK — oficina de geometria (tudo indexado, normais certas, poucos triângulos).
 *   boxGeo()  caixa de cantos redondos (108 triângulos com normais lisas; RoundedBox gastava 300+)
 *   GB        "caderno" de peças: torno, caixa, tubo, recorte com chanfro, bolha, folha…
 *             cada vértice leva cor, brilho, metal, quanto recebe da cor do produto/tampa e UV do rótulo.
 *             A parte de vidro vai num segundo caderno (g.glass).
 *   q = 0 longe · 1 perto · 2 na cara (tier alto)
 * ============================================================ */
import * as THREE from 'three';

/** qualidade geral dos móveis (0 = tablet fraco): menos segmentos nos cantos e cilindros */
let GQ = 2;
export function setGeoQuality(tier: number): void {
  GQ = tier;
}
export const geoQuality = (): number => GQ;

/* ------------------------------ caixa arredondada ------------------------------ */
interface Raw {
  p: number[];
  n: number[];
  uv: number[];
  i: number[];
  groups?: { start: number; count: number; materialIndex: number }[];
}
const FACES: { o: [number, number, number]; u: [number, number, number]; v: [number, number, number] }[] = [
  { o: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  { o: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { o: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  { o: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { o: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { o: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
];
function rawBox(w: number, h: number, d: number, r: number, seg: number): Raw {
  const out: Raw = { p: [], n: [], uv: [], i: [], groups: [] };
  const half = [w / 2, h / 2, d / 2];
  const rr = Math.max(0, Math.min(r, half[0] - 1e-4, half[1] - 1e-4, half[2] - 1e-4));
  const flat = rr < 6e-4 || seg <= 0;
  const inner = half.map((x) => x - (flat ? 0 : rr));
  // tangentes ao longo de uma face: -45°…0 | 0…45°
  const tan: { s: number; t: number }[] = [];
  if (flat) tan.push({ s: -1, t: 0 }, { s: 1, t: 0 });
  else {
    for (let k = 0; k <= seg; k++) tan.push({ s: -1, t: -Math.tan((Math.PI / 4) * (1 - k / seg)) });
    for (let k = 0; k <= seg; k++) tan.push({ s: 1, t: Math.tan((Math.PI / 4) * (k / seg)) });
  }
  const N = tan.length;
  FACES.forEach((f, fi) => {
    const base = out.p.length / 3;
    const start = out.i.length;
    const ax = (a: [number, number, number]) => (a[0] ? 0 : a[1] ? 1 : 2);
    const lu = 2 * half[ax(f.u)];
    const lv = 2 * half[ax(f.v)];
    for (const tv of tan)
      for (const tu of tan) {
        const dir = [0, 1, 2].map((k) => f.o[k] + f.u[k] * tu.t + f.v[k] * tv.t);
        const l = Math.hypot(dir[0], dir[1], dir[2]);
        const pt = [0, 1, 2].map((k) => (f.o[k] + f.u[k] * tu.s + f.v[k] * tv.s) * inner[k] + (flat ? 0 : (dir[k] / l) * rr));
        out.p.push(pt[0], pt[1], pt[2]);
        out.n.push(dir[0] / l, dir[1] / l, dir[2] / l);
        const du = pt[0] * f.u[0] + pt[1] * f.u[1] + pt[2] * f.u[2];
        const dv = pt[0] * f.v[0] + pt[1] * f.v[1] + pt[2] * f.v[2];
        out.uv.push(du / lu + 0.5, dv / lv + 0.5);
      }
    for (let j = 0; j < N - 1; j++)
      for (let i = 0; i < N - 1; i++) {
        const a = base + j * N + i;
        out.i.push(a, a + 1, a + N + 1, a, a + N + 1, a + N);
      }
    out.groups!.push({ start, count: out.i.length - start, materialIndex: fi });
  });
  return out;
}
/** caixa de cantos arredondados (grupos na ordem +x -x +y -y +z -z, como BoxGeometry) */
export function boxGeo(w: number, h: number, d: number, r = 0.01, seg = 1): THREE.BufferGeometry {
  // cantos minúsculos somem: vira caixa simples no nível baixo
  const small = r < 0.006 && GQ < 2;
  const s = r <= 0.0005 || (small && GQ < 1) ? 0 : r > 0.05 && GQ >= 2 ? Math.min(3, seg) : r > 0.03 ? Math.min(2, seg) : 1;
  const raw = rawBox(w, h, d, r, s);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(raw.p), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(raw.n), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(raw.uv), 2));
  g.setIndex(raw.i);
  for (const gr of raw.groups!) g.addGroup(gr.start, gr.count, gr.materialIndex);
  return g;
}

/* ------------------------------ canetas ------------------------------ */
export interface Pen {
  /** cor (multiplica a cor do produto quando t ≠ 0) */
  c: string;
  /** 0 = espelho · 1 = fosco */
  r: number;
  m?: number;
  /** 0 cor própria · 1 pinta com a cor do produto · 2 pinta com a cor da tampa */
  t?: 0 | 1 | 2;
  /** quanto pinta (padrão 1) */
  k?: number;
  /** líquido: claro no miolo, escuro na borda (parece ter luz dentro) */
  liq?: boolean;
}
type V3 = [number, number, number];
export type Prof = [number, number][];
export interface LabelBox {
  /** faixa de altura do rótulo */
  y0: number;
  y1: number;
  /** meio ângulo coberto (torno) — Math.PI = dá a volta inteira */
  a?: number;
  /** meia largura (faces planas) */
  w?: number;
  /** aparece também nas costas */
  back?: boolean;
  /** projeta de cima (bandejas): y0/y1 viram faixa de z */
  top?: boolean;
  /** centro em x */
  cx?: number;
}
const SEGS = [7, 14, 26];
const TOL = [0.05, 0.016, 0.004];

/** simplifica o perfil (Ramer–Douglas–Peucker) */
function simplify(pts: Prof, tol: number): Prof {
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0];
  const [bx, by] = pts[pts.length - 1];
  const L = Math.hypot(bx - ax, by - ay) || 1e-9;
  let mx = 0;
  let mi = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const closed = L < 1e-6;
    const d = closed ? Math.hypot(pts[i][0] - ax, pts[i][1] - ay) : Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / L;
    if (d > mx) {
      mx = d;
      mi = i;
    }
  }
  if (mx <= tol) return [pts[0], pts[pts.length - 1]];
  return [...simplify(pts.slice(0, mi + 1), tol).slice(0, -1), ...simplify(pts.slice(mi), tol)];
}
/** curva suave (Catmull-Rom) passando pelos pontos */
export function smooth(pts: Prof, per = 6): Prof {
  const out: Prof = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      out.push([Math.max(0, f(p0[0], p1[0], p2[0], p3[0])), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

const WHITE = new THREE.Color('#ffffff');
const _c = new THREE.Color();
const _m = new THREE.Matrix4();
const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _nm = new THREE.Matrix3();

export interface At {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  s?: number | V3;
  /** gira em volta de y por último (folhas de uma coroa abrindo para todos os lados) */
  yf?: boolean;
}
export interface RevOpts extends At {
  /** seção: 2 = círculo · 4 = quadrado macio · 8 = quase caixa */
  sup?: number;
  /** achatamento em z (1 = igual) */
  fz?: number;
  label?: LabelBox;
  /** fator de segmentos */
  seg?: number;
  /** empurra cada ponto (pele torta, gomos…): devolve o novo ponto */
  warp?: (p: V3, ang: number) => V3;
  /** cor por vértice (multiplica a caneta) */
  tone?: (p: V3, ang: number) => string | null;
  /** tolerância extra de simplificação */
  tol?: number;
}

export class GB {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  mt: number[] = [];
  luv: number[] = [];
  idx: number[] = [];
  private pn: Pen = { c: '#ffffff', r: 0.5 };
  /** caderno do vidro */
  glass: GB | null = null;
  constructor(readonly q: 0 | 1 | 2) {}
  pen(p: Pen): this {
    this.pn = p;
    return this;
  }
  push(raw: { p: number[]; n: number[]; l: number[] | null; i: number[]; tone?: (string | null)[] }, at: At): this {
    const base = this.pos.length / 3;
    const s = at.s ?? 1;
    _q.setFromEuler(_e.set(at.rx ?? 0, at.ry ?? 0, at.rz ?? 0, at.yf ? 'YXZ' : 'XYZ'));
    if (typeof s === 'number') _v.set(s, s, s);
    else _v.set(s[0], s[1], s[2]);
    _m.compose(new THREE.Vector3(at.x ?? 0, at.y ?? 0, at.z ?? 0), _q, _v);
    _nm.getNormalMatrix(_m);
    const p = this.pn;
    const n = raw.p.length / 3;
    const k = p.k ?? 1;
    const wa = p.t === 1 ? k : 0;
    const wb = p.t === 2 ? k : 0;
    const mtl = p.liq ? -1 : (p.m ?? 0);
    const base0 = _c.set(p.c).clone();
    for (let i = 0; i < n; i++) {
      _v.set(raw.p[i * 3], raw.p[i * 3 + 1], raw.p[i * 3 + 2]).applyMatrix4(_m);
      this.pos.push(_v.x, _v.y, _v.z);
      _v.set(raw.n[i * 3], raw.n[i * 3 + 1], raw.n[i * 3 + 2]).applyMatrix3(_nm).normalize();
      this.nor.push(_v.x, _v.y, _v.z);
      const tn = raw.tone?.[i];
      const c = tn ? _c.set(tn).multiply(base0) : base0;
      this.col.push(c.r, c.g, c.b);
      this.mt.push(p.r, mtl, wa, wb);
      if (raw.l) this.luv.push(raw.l[i * 2], raw.l[i * 2 + 1]);
      else this.luv.push(-9, -9);
    }
    for (const i of raw.i) this.idx.push(base + i);
    return this;
  }

  /** torno: perfil [raio, y] de baixo para cima; a frente (+z) fica no meio do rótulo */
  rev(prof: Prof, o: RevOpts = {}): this {
    const q = this.q;
    let R = 0;
    let H = 0;
    for (const [r, y] of prof) {
      R = Math.max(R, r);
      H = Math.max(H, Math.abs(y - prof[0][1]));
    }
    let pts = simplify(prof, Math.max(R, H * 0.5) * TOL[q] * (o.tol ?? 1));
    const big = Math.min(1, 0.45 + R / 0.05);
    const seg = Math.max(q === 0 ? 5 : 6, Math.round(SEGS[q] * (o.seg ?? 1) * big));
    // normais 2D por trecho + quebra de quina
    const sn: V3[] = [];
    pts = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-6);
    for (let i = 0; i < pts.length - 1; i++) {
      const dx = pts[i + 1][0] - pts[i][0];
      const dy = pts[i + 1][1] - pts[i][1];
      const l = Math.hypot(dx, dy) || 1;
      sn.push([dy / l, -dx / l, l]);
    }
    const rings: { r: number; y: number; nr: number; ny: number }[] = [];
    const quads: [number, number][] = [];
    let prev = -1;
    for (let i = 0; i < pts.length; i++) {
      const a = sn[i - 1];
      const b = sn[i];
      const add = (nr: number, ny: number) => {
        const l = Math.hypot(nr, ny) || 1;
        rings.push({ r: pts[i][0], y: pts[i][1], nr: nr / l, ny: ny / l });
        return rings.length - 1;
      };
      if (!a) prev = add(b[0], b[1]);
      else if (!b) quads.push([prev, add(a[0], a[1])]);
      else if (a[0] * b[0] + a[1] * b[1] > (q === 0 ? 0.35 : 0.62)) {
        const w1 = Math.min(a[2], b[2] * 3);
        const w2 = Math.min(b[2], a[2] * 3);
        const r = add(a[0] * w1 + b[0] * w2, a[1] * w1 + b[1] * w2);
        quads.push([prev, r]);
        prev = r;
      } else {
        quads.push([prev, add(a[0], a[1])]);
        prev = add(b[0], b[1]);
      }
    }
    const sup = o.sup ?? 2;
    const fz = o.fz ?? 1;
    const p: number[] = [];
    const n: number[] = [];
    const l: number[] | null = o.label ? [] : null;
    const tone: (string | null)[] | undefined = o.tone ? [] : undefined;
    const S = seg + 1;
    const lb = o.label;
    for (const rg of rings)
      for (let i = 0; i <= seg; i++) {
        // costura atrás (−z)
        const ang = -Math.PI + (i / seg) * Math.PI * 2;
        let sx = Math.sin(ang);
        let sz = Math.cos(ang);
        let nx = sx;
        let nz = sz;
        if (sup !== 2) {
          const k = Math.pow(Math.pow(Math.abs(sx), sup) + Math.pow(Math.abs(sz), sup), -1 / sup);
          sx *= k;
          sz *= k;
          nx = Math.sign(sx) * Math.pow(Math.abs(sx), sup - 1);
          nz = Math.sign(sz) * Math.pow(Math.abs(sz), sup - 1);
        }
        nz /= fz;
        const nl = Math.hypot(nx, nz) || 1;
        let pt: V3 = [sx * rg.r, rg.y, sz * rg.r * fz];
        if (l && lb) {
          const u = lb.a ? 0.5 + ang / (2 * lb.a) : 0.5 + (pt[0] - (lb.cx ?? 0)) / (2 * (lb.w ?? 1));
          if (lb.top) l.push(0.5 + pt[0] / (2 * (lb.w ?? 1)), 1 - (pt[2] - lb.y0) / (lb.y1 - lb.y0));
          else if (!lb.a && sz < 0) l.push(lb.back ? 1 - u : -9, (rg.y - lb.y0) / (lb.y1 - lb.y0));
          else l.push(u, (rg.y - lb.y0) / (lb.y1 - lb.y0));
        }
        if (tone) tone.push(o.tone!(pt, ang));
        if (o.warp) pt = o.warp(pt, ang);
        p.push(pt[0], pt[1], pt[2]);
        n.push((nx / nl) * rg.nr, rg.ny, (nz / nl) * rg.nr);
      }
    const idx: number[] = [];
    for (const [a, b] of quads)
      for (let i = 0; i < seg; i++) {
        const A = a * S + i;
        const B = b * S + i;
        if (rings[a].r > 1e-5) idx.push(A, A + 1, B + 1);
        if (rings[b].r > 1e-5) idx.push(A, B + 1, B);
      }
    if (o.warp) renormal(p, n, idx);
    return this.push({ p, n, l, i: idx, tone }, o);
  }
  /** cilindro de quinas chanfradas, base em y */
  cyl(r: number, h: number, o: RevOpts & { r1?: number; ch?: number } = {}): this {
    const r1 = o.r1 ?? r;
    const c = this.q === 0 ? 0 : Math.min(o.ch ?? 0.0025, r * 0.4, h * 0.3);
    return this.rev(c ? [[0, 0], [r - c, 0], [r, c], [r1, h - c], [r1 - c, h], [0, h]] : [[0, 0], [r, 0], [r1, h], [0, h]], { ...o, tol: 0.25 });
  }
  /** caixa (centro em x/z, base em y) */
  box(w: number, h: number, d: number, r = 0.004, o: At & { label?: LabelBox; round?: number; warp?: (p: V3) => V3; tone?: (p: V3) => string | null } = {}): this {
    const q = this.q;
    const soft = r > Math.min(w, h, d) * 0.22;
    const seg = o.round ?? (q === 0 ? (soft ? 1 : 0) : q === 1 ? (soft ? 2 : 1) : soft ? 4 : 2);
    const raw = rawBox(w, h, d, r, seg);
    const l: number[] | null = o.label ? [] : null;
    const tone: (string | null)[] | undefined = o.tone ? [] : undefined;
    const lb = o.label;
    for (let i = 0; i < raw.p.length; i += 3) {
      raw.p[i + 1] += h / 2;
      let pt: V3 = [raw.p[i], raw.p[i + 1], raw.p[i + 2]];
      if (l && lb) {
        const nx = raw.n[i];
        const ny = raw.n[i + 1];
        const nz = raw.n[i + 2];
        const f = Math.floor(i / 3 / (raw.p.length / 18));
        void nx;
        if (lb.top) l.push(f === 2 || ny > 0.5 ? 0.5 + (pt[0] - (lb.cx ?? 0)) / (2 * (lb.w ?? w / 2)) : -9, 1 - (pt[2] - lb.y0) / (lb.y1 - lb.y0));
        else if (f === 4 || (f === 5 && lb.back)) l.push(0.5 + ((f === 4 ? pt[0] : -pt[0]) - (lb.cx ?? 0)) / (2 * (lb.w ?? w / 2)), (pt[1] - lb.y0) / (lb.y1 - lb.y0));
        else l.push(-9, -9);
        void nz;
      }
      if (tone) tone.push(o.tone!(pt));
      if (o.warp) {
        pt = o.warp(pt);
        raw.p[i] = pt[0];
        raw.p[i + 1] = pt[1];
        raw.p[i + 2] = pt[2];
      }
    }
    if (o.warp) renormal(raw.p, raw.n, raw.i);
    return this.push({ p: raw.p, n: raw.n, l, i: raw.i, tone }, o);
  }
  /** tubo por uma curva, com raio variável (banana, linguiça, alça, cabo) */
  tube(path: V3[], rad: number | ((t: number) => number), o: At & { seg?: number; steps?: number; fz?: number; tone?: (t: number, ang: number) => string | null; label?: boolean } = {}): this {
    const q = this.q;
    const steps = o.steps ?? (q === 0 ? Math.min(path.length * 2, 5) : q === 1 ? path.length * 3 : path.length * 5);
    const seg = o.seg ?? [5, 8, 14][q];
    const cv = new THREE.CatmullRomCurve3(path.map((x) => new THREE.Vector3(...x)));
    const fr = cv.computeFrenetFrames(steps, false);
    const R = typeof rad === 'number' ? () => rad : rad;
    const p: number[] = [];
    const n: number[] = [];
    const l: number[] | null = o.label ? [] : null;
    const tone: (string | null)[] | undefined = o.tone ? [] : undefined;
    const idx: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const c = cv.getPointAt(t);
      const r = R(t);
      const dr = (R(Math.min(1, t + 0.02)) - R(Math.max(0, t - 0.02))) / 0.04 / cv.getLength();
      for (let k = 0; k <= seg; k++) {
        const a = (k / seg) * Math.PI * 2;
        const N = fr.normals[i];
        const B = fr.binormals[i];
        const T = fr.tangents[i];
        const ca = Math.cos(a);
        const sa = Math.sin(a) * (o.fz ?? 1);
        const d = [N.x * ca + B.x * sa, N.y * ca + B.y * sa, N.z * ca + B.z * sa];
        p.push(c.x + d[0] * r, c.y + d[1] * r, c.z + d[2] * r);
        n.push(d[0] - T.x * dr, d[1] - T.y * dr, d[2] - T.z * dr);
        if (l) l.push(k / seg, t);
        if (tone) tone.push(o.tone!(t, a));
      }
    }
    const S = seg + 1;
    for (let i = 0; i < steps; i++)
      for (let k = 0; k < seg; k++) {
        const A = i * S + k;
        idx.push(A, A + 1, A + S + 1, A, A + S + 1, A + S);
      }
    return this.push({ p, n, l, i: idx, tone }, o);
  }
  /** contorno 2D (x,y) com espessura d e chanfro b — coração, estrela, lua, flor… base = o próprio y do contorno */
  cut(outline: [number, number][], d: number, b: number, o: At & { label?: LabelBox; dome?: number } = {}): this {
    const q = this.q;
    const N = outline.length;
    // área: garante sentido anti-horário
    let A = 0;
    for (let i = 0; i < N; i++) {
      const [x0, y0] = outline[i];
      const [x1, y1] = outline[(i + 1) % N];
      A += x0 * y1 - x1 * y0;
    }
    const pts = A < 0 ? [...outline].reverse() : outline;
    const nn = normals2(pts);
    // pontas finas recebem chanfro menor (senão o contorno se cruza)
    const lim = insetLimit(pts, nn, b);
    const p: number[] = [];
    const n: number[] = [];
    const l: number[] | null = o.label ? [] : null;
    const idx: number[] = [];
    const lb = o.label;
    const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
      p.push(x, y, z);
      n.push(nx, ny, nz);
      if (l && lb) l.push(nz > 0.3 ? 0.5 + (x - (lb.cx ?? 0)) / (2 * (lb.w ?? 1)) : nz < -0.3 && lb.back ? 0.5 - x / (2 * (lb.w ?? 1)) : -9, (y - lb.y0) / (lb.y1 - lb.y0));
      return p.length / 3 - 1;
    };
    const steps = q === 0 ? 0 : q === 1 ? 1 : 3;
    // anéis de trás para frente: chanfro arredondado
    const rings: number[][] = [];
    const ring = (ins: number, z: number, nk: number, nz: number) => rings.push(pts.map((pt, i) => put(pt[0] - nn[i][0] * ins * lim[i], pt[1] - nn[i][1] * ins * lim[i], z, nn[i][0] * nk, nn[i][1] * nk, nz)));
    if (steps === 0) {
      ring(0, -d / 2, 1, 0);
      ring(0, d / 2, 1, 0);
    } else {
      for (let k = 0; k <= steps; k++) {
        const a = (k / steps) * (Math.PI / 2);
        ring(b * (1 - Math.sin(a)), -d / 2 + b * (1 - Math.cos(a)), Math.sin(a), -Math.cos(a));
      }
      for (let k = 0; k <= steps; k++) {
        const a = (1 - k / steps) * (Math.PI / 2);
        ring(b * (1 - Math.sin(a)), d / 2 - b * (1 - Math.cos(a)), Math.sin(a), Math.cos(a));
      }
    }
    for (let k = 0; k < rings.length - 1; k++)
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N;
        idx.push(rings[k][i], rings[k][j], rings[k + 1][j], rings[k][i], rings[k + 1][j], rings[k + 1][i]);
      }
    // faces planas (ou abauladas: um ponto no meio)
    const ins = steps ? b : 0;
    const face = pts.map((pt, i) => new THREE.Vector2(pt[0] - nn[i][0] * ins * lim[i], pt[1] - nn[i][1] * ins * lim[i]));
    let tris = THREE.ShapeUtils.triangulateShape(face, []);
    // contorno com reentrâncias muito simétricas engana o recorte de orelhas: aí vai em leque pelo centro
    const area = (a: THREE.Vector2, u: THREE.Vector2, v: THREE.Vector2) => Math.abs((u.x - a.x) * (v.y - a.y) - (u.y - a.y) * (v.x - a.x));
    const tot = tris.reduce((k, t) => k + area(face[t[0]], face[t[1]], face[t[2]]), 0);
    if (Math.abs(tot - Math.abs(THREE.ShapeUtils.area(face)) * 2) > tot * 0.01) {
      const c = face.reduce((k, v) => k.add(v), new THREE.Vector2()).multiplyScalar(1 / N);
      face.push(c);
      tris = pts.map((_, i) => [i, (i + 1) % N, N]);
    }
    for (const sd of [1, -1]) {
      const ids = face.map((pt) => put(pt.x, pt.y, (sd * d) / 2, 0, 0, sd));
      for (const t of tris) {
        const [a, bb, c] = [ids[t[0]], ids[t[1]], ids[t[2]]];
        if (sd > 0) idx.push(a, bb, c);
        else idx.push(a, c, bb);
      }
    }
    return this.push({ p, n, l, i: idx }, o);
  }
  /** plano de duas faces (folha, papel): pontos do contorno em leque, dobrado por `bend` */
  leaf(w: number, h: number, bend = 0, o: At & { wave?: number; tip?: number } = {}): this {
    const rows = this.q === 0 ? 2 : this.q === 1 ? 3 : 5;
    const p: number[] = [];
    const n: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const ww = w * (o.tip === undefined ? Math.sin(Math.min(1, t * 0.86 + 0.14) * Math.PI) : 1 - t * (1 - o.tip)) * 0.5;
      const y = h * t;
      const z = bend * t * t + (o.wave ? Math.sin(j * 2.4) * o.wave : 0);
      for (const s of [-1, 0, 1]) {
        p.push(s * ww, y, z - (s ? 0 : ww * 0.35));
        n.push(s * 0.35, -bend / (h || 1), 1);
      }
    }
    for (let j = 0; j < rows; j++)
      for (let k = 0; k < 2; k++) {
        const a = j * 3 + k;
        idx.push(a, a + 1, a + 4, a, a + 4, a + 3);
      }
    // costas
    const c = p.length / 3;
    const f = idx.length;
    for (let i = 0; i < c * 3; i++) {
      p.push(p[i]);
      n.push(-n[i]);
    }
    for (let i = 0; i < f; i += 3) idx.push(idx[i] + c, idx[i + 2] + c, idx[i + 1] + c);
    return this.push({ p, n, l: null, i: idx }, { ...o, yf: true });
  }
  /** esfera deformável (u: volta, v: do polo de baixo ao de cima) */
  ball(r: number, o: RevOpts & { sy?: number } = {}): this {
    const sy = o.sy ?? 1;
    const pr: Prof = [];
    const n = this.q === 0 ? 4 : this.q === 1 ? 8 : 14;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI;
      pr.push([Math.sin(a) * r, r * sy - Math.cos(a) * r * sy]);
    }
    return this.rev(pr, { tol: 0.2, ...o });
  }
  /** desenha a mesma coisa no caderno do vidro */
  gl(fn: (g: GB) => void): this {
    if (!this.glass) this.glass = new GB(this.q);
    fn(this.glass);
    return this;
  }
  get tris(): number {
    return this.idx.length / 3;
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('pcol', new THREE.BufferAttribute(new Float32Array(this.col), 3));
    g.setAttribute('pmt', new THREE.BufferAttribute(new Float32Array(this.mt), 4));
    g.setAttribute('pluv', new THREE.BufferAttribute(new Float32Array(this.luv), 2));
    g.setIndex(this.pos.length / 3 > 65000 ? new THREE.BufferAttribute(new Uint32Array(this.idx), 1) : new THREE.BufferAttribute(new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    return g;
  }
}
void WHITE;

/** refaz as normais depois de entortar: média por posição, respeitando quinas (>65°) */
function renormal(p: number[], n: number[], idx: number[]): void {
  const cnt = p.length / 3;
  const fn = new Float32Array(cnt * 3);
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
    const ux = p[b] - p[a];
    const uy = p[b + 1] - p[a + 1];
    const uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a];
    const vy = p[c + 1] - p[a + 1];
    const vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    for (const k of [a, b, c]) {
      fn[k] += nx;
      fn[k + 1] += ny;
      fn[k + 2] += nz;
    }
  }
  const by = new Map<string, number[]>();
  for (let i = 0; i < cnt; i++) {
    const k = `${Math.round(p[i * 3] * 2e4)},${Math.round(p[i * 3 + 1] * 2e4)},${Math.round(p[i * 3 + 2] * 2e4)}`;
    const l = by.get(k);
    if (l) l.push(i);
    else by.set(k, [i]);
  }
  const old = n.slice();
  for (const l of by.values())
    for (const i of l) {
      let x = 0;
      let y = 0;
      let z = 0;
      for (const j of l) {
        const d = old[i * 3] * old[j * 3] + old[i * 3 + 1] * old[j * 3 + 1] + old[i * 3 + 2] * old[j * 3 + 2];
        if (d < 0.4) continue;
        x += fn[j * 3];
        y += fn[j * 3 + 1];
        z += fn[j * 3 + 2];
      }
      const len = Math.hypot(x, y, z);
      if (len > 1e-14) {
        n[i * 3] = x / len;
        n[i * 3 + 1] = y / len;
        n[i * 3 + 2] = z / len;
      }
    }
}

/* ------------------------------ contornos prontos (altura 1, base em y = 0, largura ~1) ------------------------------ */
function normals2(pts: [number, number][]): [number, number][] {
  const N = pts.length;
  return pts.map((_, i) => {
    const a = pts[(i + N - 1) % N];
    const c = pts[(i + 1) % N];
    const dx = c[0] - a[0];
    const dy = c[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    return [dy / l, -dx / l];
  });
}
/** quanto cada ponto pode recuar (0..1 de `b`) sem o contorno se cruzar */
function insetLimit(pts: [number, number][], nn: [number, number][], b: number): number[] {
  const N = pts.length;
  if (b <= 0) return pts.map(() => 1);
  const m = pts.map((p, i) => {
    let lim = b;
    // distância até o outro lado, andando para dentro
    for (let j = 0; j < N; j++) {
      const k = (j + 1) % N;
      if (j === i || k === i) continue;
      const [ax, ay] = pts[j];
      const ex = pts[k][0] - ax;
      const ey = pts[k][1] - ay;
      const dx = -nn[i][0];
      const dy = -nn[i][1];
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const t = ((ax - p[0]) * ey - (ay - p[1]) * ex) / den;
      const u = ((ax - p[0]) * dy - (ay - p[1]) * dx) / den;
      if (t > 1e-7 && u >= 0 && u <= 1) lim = Math.min(lim, t * 0.42);
    }
    // canto convexo apertado: raio da curva
    const a = pts[(i + N - 1) % N];
    const c = pts[(i + 1) % N];
    const l1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1;
    const l2 = Math.hypot(c[0] - p[0], c[1] - p[1]) || 1;
    const cr = ((p[0] - a[0]) * (c[1] - p[1]) - (p[1] - a[1]) * (c[0] - p[0])) / (l1 * l2);
    if (cr > 0.02) lim = Math.min(lim, (0.5 * (l1 + l2) * 0.85) / cr);
    return lim;
  });
  // transição suave entre vizinhos
  for (let r = 0; r < 3; r++)
    for (const dir of [1, -1])
      for (let q = 0; q < N; q++) {
        const i = dir > 0 ? q : N - 1 - q;
        const j = (i - dir + N) % N;
        m[i] = Math.min(m[i], m[j] + Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) * 0.6);
      }
  return m.map((v) => v / b);
}
/** contorno recuado para dentro (o líquido dentro do vidro) */
export function inset(o: [number, number][], b: number): [number, number][] {
  let A = 0;
  for (let i = 0; i < o.length; i++) A += o[i][0] * o[(i + 1) % o.length][1] - o[(i + 1) % o.length][0] * o[i][1];
  const pts = A < 0 ? [...o].reverse() : o;
  const nn = normals2(pts);
  const lim = insetLimit(pts, nn, b);
  return pts.map((p, i) => [p[0] - nn[i][0] * b * lim[i], p[1] - nn[i][1] * b * lim[i]]);
}

export const outline = {
  /** retângulo de cantos redondos, centrado em x, apoiado em y=0 */
  rrect(w: number, h: number, r: number, n = 5): [number, number][] {
    const o: [number, number][] = [];
    for (const [cx, cy, a0] of [[w / 2 - r, r, -Math.PI / 2], [w / 2 - r, h - r, 0], [r - w / 2, h - r, Math.PI / 2], [r - w / 2, r, Math.PI]])
      for (let i = 0; i <= n; i++) {
        const a = a0 + (i / n) * (Math.PI / 2);
        o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
    return o;
  },
  heart(n: number): [number, number][] {
    const o: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      const x = 16 * Math.pow(Math.sin(t), 3);
      const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      o.push([x / 32, (y + 17) / 29]);
    }
    return n < 20 ? o : even(o, n);
  },
  star(p = 5, inner = 0.56, soft = 3): [number, number][] {
    const o: [number, number][] = [];
    for (let i = 0; i < p * 2; i++) {
      const a = (i / (p * 2)) * Math.PI * 2 + Math.PI / 2;
      const r = i % 2 ? inner : 1;
      if (i % 2 || soft < 2) o.push([Math.cos(a) * r, Math.sin(a) * r]);
      else for (let k = 0; k < soft; k++) o.push([Math.cos(a + (k / (soft - 1) - 0.5) * 0.36) * (0.93 + 0.05 * Math.sin((k / (soft - 1)) * Math.PI)), Math.sin(a + (k / (soft - 1) - 0.5) * 0.36) * (0.93 + 0.05 * Math.sin((k / (soft - 1)) * Math.PI))]);
    }
    return norm(o);
  },
  flower(p = 5, n = 40): [number, number][] {
    const o: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.PI / 2;
      const r = 0.74 + 0.26 * Math.abs(Math.cos((a - Math.PI / 2) * (p / 2)));
      o.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return norm(o);
  },
  moon(n = 26): [number, number][] {
    const o: [number, number][] = [];
    const h = Math.floor(n * 0.6);
    for (let i = 0; i <= h; i++) {
      const a = -0.62 - (i / h) * (Math.PI * 2 - 1.24);
      o.push([Math.cos(a), Math.sin(a)]);
    }
    const m = n - h;
    for (let i = 1; i < m; i++) {
      const a = 0.98 + (i / m) * (Math.PI * 2 - 1.96);
      o.push([0.42 + Math.cos(a) * 0.7, Math.sin(a) * 0.7]);
    }
    return norm(n < 20 ? o : even(o, n));
  },
};
/** redistribui os pontos em passos iguais (evita pontos amontoados nas pontas) */
function even(o: [number, number][], n: number): [number, number][] {
  const L = [0];
  for (let i = 0; i < o.length; i++) L.push(L[i] + Math.hypot(o[(i + 1) % o.length][0] - o[i][0], o[(i + 1) % o.length][1] - o[i][1]));
  const r: [number, number][] = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const d = ((i + 0.5) / n) * L[o.length];
    while (L[j + 1] < d) j++;
    const k = (d - L[j]) / (L[j + 1] - L[j] || 1);
    const a = o[j];
    const c = o[(j + 1) % o.length];
    r.push([a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k]);
  }
  return r;
}
function norm(o: [number, number][]): [number, number][] {
  let x0 = 9;
  let x1 = -9;
  let y0 = 9;
  let y1 = -9;
  for (const [x, y] of o) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  return o.map(([x, y]) => [(x - (x0 + x1) / 2) / (x1 - x0), (y - y0) / (y1 - y0)]);
}
/** contorno na medida (largura × altura, base em y0) */
export const fit = (o: [number, number][], w: number, h: number, y0 = 0): [number, number][] => o.map(([x, y]) => [x * w, y0 + y * h]);
