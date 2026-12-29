/* ============================================================
 *  MODELAGEM — LATARIA de carros e caminhões: superfícies curvas de verdade.
 *   - bonnet(): capô por seções varridas (ombro redondo, tampo abaulado, ressalto);
 *   - wing(): para-lama varrido por cima da roda, com a borda de fora virada;
 *   - side(): lateral inteira com caixa de roda recortada e vinco de cintura;
 *   - arch(): borda da caixa de roda; well(): fundo escuro da caixa; bumper(): para-choque que abraça.
 * ============================================================ */
import { clamp, mix, Mb, spl, type P2, type P3 } from './mb';
import { S, type Surf } from './mats';

const sm = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Catmull em qualquer número de colunas (a 1ª é o parâmetro crescente) */
export function keys(k: number[][], z: number): number[] {
  let i = 0;
  while (i < k.length - 2 && z > k[i + 1][0]) i++;
  const a = k[Math.max(0, i - 1)];
  const p = k[i];
  const q = k[i + 1];
  const d = k[Math.min(k.length - 1, i + 2)];
  const h = q[0] - p[0] || 1;
  const t = clamp((z - p[0]) / h, 0, 1);
  const t2 = t * t;
  const t3 = t2 * t;
  return p.map((v, c) => {
    if (!c) return z;
    // tangentes limitadas (sem passar do ponto)
    const s = (q[c] - v) / h;
    const s0 = i > 0 ? (v - a[c]) / (p[0] - a[0] || 1) : s;
    const s1 = i < k.length - 2 ? (d[c] - q[c]) / (d[0] - q[0] || 1) : s;
    const m0 = s0 * s <= 0 ? 0 : (2 * s0 * s) / (s0 + s);
    const m1 = s1 * s <= 0 ? 0 : (2 * s1 * s) / (s1 + s);
    return (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * q[c] + (t3 - t2) * h * m1;
  });
}

export interface BonnetOpts {
  /** [z, meia largura, y de baixo, y de cima, raio do ombro, abaulado] em z crescente */
  k: number[][];
  /** ressalto central: [meia largura, altura] */
  bulge?: P2;
  /** inclinação da lateral para dentro (fração por metro) */
  lean?: number;
  n?: number;
  /** face da frente abaulada para a frente (m) */
  nose?: number;
}
export function bonnet(b: Mb, o: BonnetOpts): void {
  const z0 = o.k[0][0];
  const z1 = o.k[o.k.length - 1][0];
  const n = b.lo ? 5 : (o.n ?? 16);
  const ra = b.lo ? 2 : 6;
  const tp = b.lo ? 2 : 12;
  const sec: P3[][] = [];
  for (let i = 0; i <= n; i++) {
    // mais seções perto do nariz
    const u = 1 - Math.pow(1 - i / n, 1.5);
    const z = mix(z0, z1, u);
    const [, hw, y0, y1, r, cr] = keys(o.k, z);
    const half: P2[] = [];
    half.push([hw, y0]);
    for (let q = 0; q <= ra; q++) {
      const a = (q / ra) * Math.PI * 0.5;
      half.push([hw - r + Math.cos(a) * r, y1 - r + Math.sin(a) * r]);
    }
    for (let q = 1; q <= tp / 2; q++) half.push([(hw - r) * (1 - q / (tp / 2)), y1]);
    const put = (x: number, y: number): P3 => {
      const top = sm(y1 - r * 1.2, y1, y);
      const lx = x * (1 - (o.lean ?? 0.05) * (y - y0));
      let yy = y + cr * top * (1 - (x / hw) ** 2);
      if (o.bulge) yy += o.bulge[1] * top * (1 - sm(o.bulge[0] * 0.75, o.bulge[0] * 1.15, Math.abs(x)));
      return [lx, yy, z + (o.nose ?? 0) * u * u * u * (1 - (x / hw) ** 2)];
    };
    sec.push([...half.map(([x, y]) => put(x, y)), ...half.slice(0, -1).reverse().map(([x, y]) => put(-x, y))]);
  }
  b.loft(sec, 38);
}

/** para-lama: caminho [z,y][] varrido, do lado +x; perfil [x, recuo][] de dentro para fora */
export function wing(b: Mb, path: P2[], prof: P2[], o: { two?: number; sub?: number; wear?: number; flare?: (u: number) => number } = {}): void {
  const p = spl(path, b.lo ? 2 : (o.sub ?? 4));
  const n = p.length;
  const nor = p.map((_, i) => {
    const a = p[Math.max(0, i - 1)];
    const c = p[Math.min(n - 1, i + 1)];
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    // caminho anda de frente para trás (z cai): normal para fora = para cima
    return [(c[1] - a[1]) / l, -(c[0] - a[0]) / l] as P2;
  });
  const m = prof.length - 1;
  b.surf(
    (u, v) => {
      const i = Math.round(u * (n - 1));
      const q = prof[Math.round(v * m)];
      const fl = o.flare ? o.flare(u) : 1;
      return [q[0] * (v > 0.5 ? fl : 1), p[i][1] + nor[i][1] * q[1], p[i][0] + nor[i][0] * q[1]];
    },
    n - 1,
    m,
    { two: o.two ?? 0.02, crease: 42, flip: true, wear: o.wear ? () => o.wear! : undefined },
  );
}

export interface SideOpts {
  z0: number;
  z1: number;
  /** soleira e linha de cintura em cada z */
  lo: (z: number) => number;
  hi: (z: number) => number;
  /** meia largura em (z, y) */
  x: (z: number, y: number) => number;
  /** caixas de roda: [z, y, raio] */
  arches: [number, number, number][];
  nz?: number;
  ny?: number;
  /** o mesmo no nível de longe (padrão 8 e 3) */
  nzLo?: number;
  nyLo?: number;
}
/** altura de baixo da lateral, já com o recorte das rodas */
export function underLine(o: SideOpts, z: number): number {
  let y = o.lo(z);
  for (const [c, cy, r] of o.arches) {
    const d = Math.abs(z - c);
    if (d < r) y = Math.max(y, cy + Math.sqrt(r * r - d * d));
  }
  return y;
}
/** lateral (lado +x) com as caixas de roda recortadas */
export function side(b: Mb, o: SideOpts): void {
  const zs: number[] = [];
  const nz = b.lo ? (o.nzLo ?? 8) : (o.nz ?? 26);
  for (let i = 0; i <= nz; i++) zs.push(mix(o.z0, o.z1, i / nz));
  const na = b.lo ? 6 : 18;
  for (const [c, cy, r] of o.arches) {
    // meia-volta em passo de ângulo, começando onde o arco cruza a soleira
    const cut = o.lo(c) - cy;
    const a0 = Math.asin(clamp(cut / r, -0.99, 0.99));
    const w = Math.cos(a0) * r;
    for (let i = zs.length - 1; i >= 0; i--) if (Math.abs(zs[i] - c) < w + 0.03) zs.splice(i, 1);
    for (let i = 0; i <= na; i++) zs.push(c - Math.cos(a0 + ((Math.PI - 2 * a0) * i) / na) * r);
    zs.push(c - w - 0.002, c + w + 0.002);
  }
  const z = zs.filter((v) => v >= o.z0 - 1e-6 && v <= o.z1 + 1e-6).sort((p, q) => p - q);
  const ny = b.lo ? (o.nyLo ?? 3) : (o.ny ?? 9);
  b.surf(
    (u, v) => {
      const zz = z[Math.round(u * (z.length - 1))];
      const y = mix(underLine(o, zz), o.hi(zz), v);
      return [o.x(zz, y), y, zz];
    },
    z.length - 1,
    ny,
    { crease: 28, flip: true },
  );
}
/** borda da caixa de roda: friso de borracha/plástico que sai da lata */
export function archTrim(b: Mb, x: number, [c, cy, r]: [number, number, number], yMin: number, w: number, out: number, sf: Surf, color: number): void {
  const a0 = Math.asin(clamp((yMin - cy) / r, -0.99, 0.99));
  const n = b.lo ? 8 : 26;
  b.use(sf, color);
  const pr: P2[] = b.lo ? [[0, -0.05], [0, out], [w, 0]] : [[-0.012, -0.12], [-0.012, out * 0.7], [0.0, out], [w * 0.35, out], [w * 0.8, out * 0.45], [w, 0], [w, -0.03]];
  b.surf(
    (u, v) => {
      const a = a0 + (Math.PI - 2 * a0) * u;
      const q = pr[Math.round(v * (pr.length - 1))];
      return [x + q[1], cy + Math.sin(a) * (r + q[0]), c - Math.cos(a) * (r + q[0])];
    },
    n,
    pr.length - 1,
    { crease: 40, flip: false },
  );
}
/** fundo da caixa de roda: meia-cana escura para dentro, com parede */
export function well(b: Mb, x: number, xi: number, [c, cy, r]: [number, number, number], yMin: number): void {
  const a0 = Math.asin(clamp((yMin - cy) / r, -0.99, 0.99));
  const n = b.lo ? 7 : 16;
  b.use(S.rubber, 0x141516);
  const p = (u: number, q: number): P3 => {
    const a = a0 + (Math.PI - 2 * a0) * u;
    return [q, cy + Math.sin(a) * r, c - Math.cos(a) * r];
  };
  b.surf((u, v) => p(u, mix(x, xi, v)), n, 1, { crease: 50, flip: false });
  // parede de dentro
  const m = b.vert(xi, yMin, c, 1, 0, 0);
  const vs = Array.from({ length: n + 1 }, (_, i) => {
    const q = p(i / n, xi);
    return b.vert(q[0], q[1], q[2], 1, 0, 0);
  });
  for (let i = 0; i < n; i++) b.tri(m, vs[i + 1], vs[i]);
}
/** para-choque que segue o contorno da lataria: `out` = metade +x da planta, do meio até a ponta na lateral [x, z];
 *  `prof` = [altura, saliência]. A quina sai arredondada e a ponta some rente à lateral. */
export function wrapBumper(b: Mb, out: P2[], prof: P2[], o: { r?: number; off?: number; back?: boolean } = {}): void {
  // quina: corta o canto e arredonda
  let p = out;
  for (let k = 0; k < (b.far ? 1 : b.lo ? 1 : 3); k++) {
    const q: P2[] = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const [a, c] = [p[i], p[i + 1]];
      const l = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const f = Math.min(0.25, (o.r ?? 0.09) / l / (k + 1));
      if (i > 0) q.push([a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f]);
      if (i < p.length - 2) q.push([c[0] - (c[0] - a[0]) * f, c[1] - (c[1] - a[1]) * f]);
    }
    q.push(p[p.length - 1]);
    p = q;
  }
  const n = p.length;
  const s = o.back ? -1 : 1;
  const off = o.off ?? 0.012;
  const half = p.map((c, i) => {
    const a = p[Math.max(0, i - 1)];
    const d = p[Math.min(n - 1, i + 1)];
    const l = Math.hypot(d[0] - a[0], d[1] - a[1]) || 1;
    // normal para fora (no meio aponta para a frente ou para trás)
    const N: P2 = i === 0 ? [0, s] : [(-(d[1] - a[1]) * s) / l, ((d[0] - a[0]) * s) / l];
    const k = i === n - 1 ? 0.35 : 1;
    return { c, N, k };
  });
  const ring = (h: (typeof half)[number], m: 1 | -1): P3[] => {
    const at = (y: number, d: number): P3 => [m * (h.c[0] + h.N[0] * d), y, h.c[1] + h.N[1] * d];
    return [...prof.map(([y, d]) => at(y, off + d * h.k)), ...prof.slice().reverse().map(([y]) => at(y, -0.05))];
  };
  const sec = [...half.slice(1).reverse().map((h) => ring(h, -1)), ...half.map((h) => ring(h, 1))];
  const m = sec[0].length;
  const pos: number[] = [];
  const idx: number[] = [];
  for (const r of sec) for (const v of r) pos.push(...v);
  for (let i = 0; i < sec.length - 1; i++)
    for (let j = 0; j < m; j++) {
      const a = i * m + j;
      const c = i * m + ((j + 1) % m);
      idx.push(a, c, c + m, a, c + m, a + m);
    }
  for (const e of [0, sec.length - 1]) for (let j = 1; j < m - 1; j++) e ? idx.push(e * m, e * m + j, e * m + j + 1) : idx.push(0, j + 1, j);
  b.raw(pos, idx, 40, true);
}
/** para-choque: perfil [y, saliência][] varrido na largura, com as pontas dobradas para trás */
export function bumper(b: Mb, z: number, hw: number, prof: P2[], o: { bow?: number; wrap?: number; back?: boolean } = {}): void {
  const s = o.back ? -1 : 1;
  const n = b.lo ? 6 : 22;
  const sec: P3[][] = [];
  for (let i = 0; i <= n; i++) {
    const t = -1 + (2 * i) / n;
    // passo mais fino nas pontas
    const q = Math.sign(t) * (1 - Math.pow(1 - Math.abs(t), 1.7));
    const k = Math.abs(q);
    const zz = (o.bow ?? 0.06) * k * k + (o.wrap ?? 0.3) * Math.pow(k, 9);
    sec.push([...prof.map(([y, d]) => [q * hw, y, z + s * (d - zz)] as P3), ...prof.slice().reverse().map(([y]) => [q * (hw - 0.02 * k), y, z + s * (-0.06 - zz)] as P3)]);
  }
  b.loft(sec, 34);
}
