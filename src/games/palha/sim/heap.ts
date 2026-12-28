/* ============================================================
 *  PALHEIRO MALUCO — o monte de palha (campo de altura do celeiro inteiro).
 *  Alturas inteiras em mm e contas só com inteiros: a mesma sequência de operações dá o MESMO
 *  palheiro em todos os aparelhos (o online manda só as operações, na ordem do dono).
 *  1 "unidade" = 1 mm numa célula. `ups` = unidades por fio de palha (palheiro maior = palha mais apertada).
 *  Sem three.js e sem DOM: roda no robô de equilíbrio e nos testes.
 * ============================================================ */
export const CELL_MM = 250;
export const GX = 96;
export const GZ = 72;
export const NC = GX * GZ;
/** canto do campo no mundo (mm): o celeiro tem 24 × 18 m */
export const OX = -12000;
export const OZ = -9000;

/** parede mais alta que isto entre vizinhas desaba... */
const T_HI = 350;
/** ...e escorre até ficar assim */
const T_LO = 225;
const MAX_MOVES = 9000;

/** gerador pequeno e igual em todo aparelho */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** forma de um palheiro: centro e raios (m), altura (m) */
export interface HeapShape {
  x: number;
  z: number;
  rx: number;
  rz: number;
  h: number;
}

export class Heap {
  readonly h = new Int32Array(NC);
  /** 1 = célula ocupada por móvel/máquina: a palha não entra */
  readonly wall = new Uint8Array(NC);
  /** soma das unidades */
  total = 0;
  /** células mexidas desde a última leitura da vista (retângulo) */
  dx0 = GX;
  dx1 = -1;
  dz0 = GZ;
  dz1 = -1;
  /** palha que escorreu na última operação (unidades) e por onde (média) */
  slid = 0;
  slidX = 0;
  slidZ = 0;
  private q = new Int32Array(NC * 2);
  private inq = new Uint8Array(NC);
  private hot = new Uint8Array(NC);
  private idx: number[] = [];
  private wgt: number[] = [];

  cell(xmm: number, zmm: number): number {
    const i = Math.floor((xmm - OX) / CELL_MM);
    const j = Math.floor((zmm - OZ) / CELL_MM);
    return i < 0 || j < 0 || i >= GX || j >= GZ ? -1 : j * GX + i;
  }
  touch(c: number): void {
    const i = c % GX;
    const j = (c - i) / GX;
    if (i < this.dx0) this.dx0 = i;
    if (i > this.dx1) this.dx1 = i;
    if (j < this.dz0) this.dz0 = j;
    if (j > this.dz1) this.dz1 = j;
  }
  clearDirty(): void {
    this.dx0 = GX;
    this.dx1 = -1;
    this.dz0 = GZ;
    this.dz1 = -1;
  }
  allDirty(): void {
    this.dx0 = 0;
    this.dx1 = GX - 1;
    this.dz0 = 0;
    this.dz1 = GZ - 1;
  }
  recount(): void {
    let t = 0;
    for (let c = 0; c < NC; c++) t += this.h[c];
    this.total = t;
  }
  /** altura (m) interpolada */
  at(x: number, z: number): number {
    const fx = (x * 1000 - OX) / CELL_MM - 0.5;
    const fz = (z * 1000 - OZ) / CELL_MM - 0.5;
    const i = Math.max(0, Math.min(GX - 2, Math.floor(fx)));
    const j = Math.max(0, Math.min(GZ - 2, Math.floor(fz)));
    const u = Math.max(0, Math.min(1, fx - i));
    const v = Math.max(0, Math.min(1, fz - j));
    const h = this.h;
    const c = j * GX + i;
    return ((h[c] * (1 - u) + h[c + 1] * u) * (1 - v) + (h[c + GX] * (1 - u) + h[c + GX + 1] * u) * v) / 1000;
  }

  /** escolhe as células do círculo (mm) e os pesos inteiros; devolve a soma dos pesos */
  private disc(x: number, z: number, r: number, onlyFull: boolean): number {
    this.idx.length = this.wgt.length = 0;
    const i0 = Math.max(0, Math.floor((x - r - OX) / CELL_MM));
    const i1 = Math.min(GX - 1, Math.floor((x + r - OX) / CELL_MM));
    const j0 = Math.max(0, Math.floor((z - r - OZ) / CELL_MM));
    const j1 = Math.min(GZ - 1, Math.floor((z + r - OZ) / CELL_MM));
    let W = 0;
    const r2 = r * r;
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const c = j * GX + i;
        if (onlyFull ? this.h[c] <= 0 : this.wall[c]) continue;
        const ex = OX + i * CELL_MM + 125 - x;
        const ez = OZ + j * CELL_MM + 125 - z;
        const w = Math.floor((r2 - ex * ex - ez * ez) / 1000);
        if (w <= 0) continue;
        this.idx.push(c);
        this.wgt.push(w);
        W += w;
      }
    return W;
  }

  /**
   * Tira até `units` do círculo (x, z, r em mm), no máximo `deep` mm por célula. Devolve quanto saiu.
   * Depois a palha em volta escorre.
   */
  take(x: number, z: number, r: number, units: number, deep: number): number {
    let left = units;
    this.slid = 0;
    const lim = new Map<number, number>();
    for (let pass = 0; pass < 4 && left > 0; pass++) {
      const W = this.disc(x, z, r, true);
      if (!W) break;
      const want = left;
      let any = false;
      for (let k = 0; k < this.idx.length && left > 0; k++) {
        const c = this.idx[k];
        const used = lim.get(c) ?? 0;
        const n = Math.min(this.h[c], deep - used, Math.floor((want * this.wgt[k]) / W) + 1, left);
        if (n <= 0) continue;
        this.h[c] -= n;
        lim.set(c, used + n);
        left -= n;
        any = true;
        this.touch(c);
      }
      if (!any) break;
    }
    const got = units - left;
    this.total -= got;
    if (got) this.settle(lim.keys());
    return got;
  }

  /** põe `units` no círculo (despejou no chão) e deixa escorrer */
  put(x: number, z: number, r: number, units: number): void {
    this.slid = 0;
    let W = this.disc(x, z, r, false);
    if (!W) {
      W = this.disc(x, z, r * 3, false);
      if (!W) return;
    }
    let left = units;
    const seen: number[] = [];
    for (let k = 0; k < this.idx.length && left > 0; k++) {
      const n = Math.min(left, Math.floor((units * this.wgt[k]) / W) + 1);
      this.h[this.idx[k]] += n;
      left -= n;
      seen.push(this.idx[k]);
      this.touch(this.idx[k]);
    }
    if (left > 0 && seen.length) this.h[seen[0]] += left;
    this.total += units;
    this.settle(seen);
  }

  /** célula virou móvel: devolve a palha que estava ali */
  block(c: number, on: boolean): number {
    this.wall[c] = on ? 1 : 0;
    if (!on || !this.h[c]) return 0;
    const n = this.h[c];
    this.h[c] = 0;
    this.total -= n;
    this.touch(c);
    return n;
  }

  /** desmorona: quem está íngreme demais escorre para a vizinha mais baixa (fila em ordem fixa) */
  private settle(seeds: Iterable<number>): void {
    const { q, inq, hot, h } = this;
    const N = q.length;
    let a = 0;
    let b = 0;
    let n = 0;
    const add = (c: number) => {
      if (inq[c] || n >= N) return;
      inq[c] = 1;
      q[b] = c;
      b = (b + 1) % N;
      n++;
    };
    const near = (c: number) => {
      const i = c % GX;
      if (i > 0) add(c - 1);
      if (i < GX - 1) add(c + 1);
      if (c >= GX) add(c - GX);
      if (c < NC - GX) add(c + GX);
    };
    for (const c of seeds) {
      add(c);
      near(c);
    }
    const woke: number[] = [];
    let moves = 0;
    let sx = 0;
    let sz = 0;
    while (n > 0 && moves < MAX_MOVES) {
      const c = q[a];
      a = (a + 1) % N;
      n--;
      inq[c] = 0;
      if (h[c] <= 0) continue;
      const i = c % GX;
      let lo = -1;
      let lh = h[c];
      if (i > 0 && !this.wall[c - 1] && h[c - 1] < lh) (lh = h[c - 1]), (lo = c - 1);
      if (i < GX - 1 && !this.wall[c + 1] && h[c + 1] < lh) (lh = h[c + 1]), (lo = c + 1);
      if (c >= GX && !this.wall[c - GX] && h[c - GX] < lh) (lh = h[c - GX]), (lo = c - GX);
      if (c < NC - GX && !this.wall[c + GX] && h[c + GX] < lh) (lh = h[c + GX]), (lo = c + GX);
      if (lo < 0) continue;
      const d = h[c] - lh;
      if (d <= (hot[c] ? T_LO : T_HI)) continue;
      if (!hot[c]) (hot[c] = 1), woke.push(c);
      if (!hot[lo]) (hot[lo] = 1), woke.push(lo);
      const m = Math.max(1, (d - T_LO + 1) >> 1);
      h[c] -= m;
      h[lo] += m;
      moves++;
      this.slid += m;
      sx += i * m;
      sz += ((c - i) / GX) * m;
      this.touch(c);
      this.touch(lo);
      add(c);
      add(lo);
      near(c);
      near(lo);
    }
    while (n > 0) {
      inq[q[a]] = 0;
      a = (a + 1) % N;
      n--;
    }
    for (const c of woke) hot[c] = 0;
    if (this.slid) {
      this.slidX = (OX + (sx / this.slid) * CELL_MM) / 1000;
      this.slidZ = (OZ + (sz / this.slid) * CELL_MM) / 1000;
    }
  }

  /** palheiro novo: cúpula com calombos */
  build(s: HeapShape, seed: number): void {
    const r = rng(seed);
    const ph = Array.from({ length: 6 }, () => r() * 6.283);
    this.h.fill(0);
    for (let c = 0; c < NC; c++) {
      if (this.wall[c]) continue;
      const i = c % GX;
      const j = (c - i) / GX;
      const x = (OX + i * CELL_MM + 125) / 1000 - s.x;
      const z = (OZ + j * CELL_MM + 125) / 1000 - s.z;
      const a = Math.atan2(z / s.rz, x / s.rx);
      const wob = 1 + 0.05 * Math.sin(a * 3 + ph[0]) + 0.035 * Math.sin(a * 5 + ph[1]);
      const d = Math.hypot(x / s.rx, z / s.rz) / wob;
      if (d >= 1) continue;
      const dome = Math.pow(1 - d * d, 0.95);
      const bump = 1 + 0.05 * Math.sin(x * 1.7 + ph[2]) * Math.cos(z * 1.9 + ph[3]) + 0.03 * Math.sin(x * 4.1 + ph[4]) * Math.sin(z * 3.7 + ph[5]);
      // senos podem variar no último bit entre aparelhos: arredonda para 5 mm
      this.h[c] = Math.max(0, Math.round((s.h * dome * bump * 1000) / 5) * 5);
    }
    this.recount();
    const all: number[] = [];
    for (let c = 0; c < NC; c++) if (this.h[c]) all.push(c);
    this.settle(all);
    this.slid = 0;
    this.allDirty();
  }

  /** soma de conferência (o dono manda de vez em quando) */
  hash(): number {
    let a = 2166136261;
    for (let c = 0; c < NC; c++) a = Math.imul(a ^ this.h[c], 16777619);
    return a >>> 0;
  }

  /** compacta: zeros em sequência + diferenças (texto curto, serve para o save e para quem entra) */
  pack(): string {
    const b: number[] = [];
    const put = (v: number) => {
      v = v < 0 ? -v * 2 - 1 : v * 2;
      while (v > 127) (b.push((v & 127) | 128), (v = Math.floor(v / 128)));
      b.push(v);
    };
    let last = 0;
    for (let c = 0; c < NC; ) {
      if (this.h[c] === 0) {
        let n = 1;
        while (c + n < NC && this.h[c + n] === 0) n++;
        // marca: diferença impossível (-(last+1) → altura -1), depois o tamanho
        put(-last - 1);
        put(n);
        last = 0;
        c += n;
      } else {
        put(this.h[c] - last);
        last = this.h[c];
        c++;
      }
    }
    let s = '';
    for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.slice(i, i + 4096));
    return btoa(s);
  }
  unpack(t: string): boolean {
    let s: string;
    try {
      s = atob(t);
    } catch {
      return false;
    }
    let p = 0;
    const get = () => {
      let v = 0;
      let m = 1;
      for (;;) {
        const x = s.charCodeAt(p++);
        if (x !== x) return 0;
        v += (x & 127) * m;
        if (x < 128) break;
        m *= 128;
      }
      return v % 2 ? -(v + 1) / 2 : v / 2;
    };
    const h = this.h;
    h.fill(0);
    let last = 0;
    let c = 0;
    while (c < NC && p < s.length) {
      const v = last + get();
      if (v < 0) {
        c += Math.max(1, get());
        last = 0;
      } else {
        h[c++] = v;
        last = v;
      }
    }
    this.recount();
    this.allDirty();
    return true;
  }
}
