/* ============================================================
 *  SURFACE — máscara contínua no espaço do mundo.
 *  Um ambiente = UMA textura pequena (4 canais) onde cada parede/piso é um "recorte" (chart).
 *  O pincel trabalha na posição 3D de cada pontinho: duas peças que se encostam recebem o mesmo
 *  valor na emenda e no canto, então não existe corte seco nem bloco inteiro mudando de uma vez.
 *  Os quatro canais são livres (na loja: 0 sujeira · 1 molhado · 2 pintura antiga · 3 poça).
 *  Não conhece jogo nenhum; quem usa decide o que cada canal significa.
 * ============================================================ */
import * as THREE from 'three';

export type Ch = 0 | 1 | 2 | 3;
export interface ChartDef {
  id: string;
  /** canto de início, eixo do comprimento e eixo da altura (vetores unitários no mundo) */
  o: [number, number, number];
  u: [number, number, number];
  v: [number, number, number];
  w: number;
  h: number;
  /** quanto um vértice pode estar fora do plano e ainda pertencer a ele (padrão 0,16 m) */
  slack?: number;
}
interface Chart extends ChartDef {
  n: THREE.Vector3;
  O: THREE.Vector3;
  U: THREE.Vector3;
  V: THREE.Vector3;
  /** posição e tamanho no atlas (texels), já sem a borda */
  x: number;
  y: number;
  tw: number;
  th: number;
}
export interface BrushOpts {
  ch: Ch;
  /** valor final (0..1) */
  to: number;
  /** quanto anda nesta pincelada (0..1); padrão 1 */
  amt?: number;
  /** raio em metros */
  r: number;
  /** 0 = borda bem macia, 1 = borda firme (padrão 0,35) */
  hard?: number;
  /** quão irregular é a borda (padrão 0,5) */
  rough?: number;
  /** só aumenta o valor (sujar por cima do que já está sujo não limpa) */
  grow?: boolean;
  /** só estes recortes */
  ids?: string[];
  /** só recortes virados para este lado (ex.: a normal da parede tocada); os vizinhos do canto entram também */
  normal?: THREE.Vector3;
}
const PAD = 2;
const hash = (x: number, y: number, z: number): number => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647 - 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** ruído de valor 3D no mundo (0..1): o mesmo ponto dá o mesmo número em qualquer peça */
export function worldNoise(x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const f = (t: number) => t * t * (3 - 2 * t);
  const u = f(x - xi);
  const v = f(y - yi);
  const w = f(z - zi);
  const L = (a: number, b: number, t: number) => a + (b - a) * t;
  return L(
    L(L(hash(xi, yi, zi), hash(xi + 1, yi, zi), u), L(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), u), v),
    L(L(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), u), L(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), u), v),
    w,
  );
}
const rag = (x: number, y: number, z: number): number => worldNoise(x * 5.3, y * 5.3, z * 5.3) * 0.62 + worldNoise(x * 13, y * 13, z * 13) * 0.38;

interface Wave {
  ch: Ch;
  t: number;
  secs: number;
  /** maior distância a percorrer */
  far: number;
  /** pontos que mudam: índice, distância (já com a borda irregular), valor de saída e de chegada */
  at: Uint32Array;
  d: Float32Array;
  v0: Uint8Array;
  v1: Uint8Array;
}
interface Drip {
  c: Chart;
  x: number;
  y: number;
  v: number;
  left: number;
}
const _p = new THREE.Vector3();
const _d = new THREE.Vector3();

export class SurfaceMask {
  readonly size: number;
  readonly data: Uint8Array<ArrayBuffer>;
  readonly tex: THREE.DataTexture;
  /** texels por metro */
  readonly density: number;
  private charts: Chart[] = [];
  private waves: Wave[] = [];
  private drips: Drip[] = [];
  private dirty = false;
  private upT = 0;
  private wetT = 0;
  private waveT = 0;
  private wetOn = false;
  /** segundos para secar o canal `wetCh` (0 = não seca) */
  dry = 5;
  wetCh: Ch | null = null;
  /** muda a cada alteração (para salvar/mandar só quando precisa) */
  rev = 0;

  constructor(defs: ChartDef[], size = 512) {
    this.size = size;
    this.data = new Uint8Array(size * size * 4);
    // maior densidade em que todos os recortes cabem (empacota em fileiras, os altos primeiro)
    const l = [...defs].sort((a, b) => b.h - a.h);
    const pack = (dens: number): { x: number; y: number }[] | null => {
      const out: { x: number; y: number }[] = [];
      let x = 0;
      let y = 0;
      let row = 0;
      for (const d of l) {
        const w = Math.ceil(d.w * dens) + PAD * 2;
        const h = Math.ceil(d.h * dens) + PAD * 2;
        if (w > size) return null;
        if (x + w > size) {
          x = 0;
          y += row;
          row = 0;
        }
        if (y + h > size) return null;
        out.push({ x: x + PAD, y: y + PAD });
        x += w;
        row = Math.max(row, h);
      }
      return out;
    };
    let lo = 0.1;
    let hi = 64;
    for (let i = 0; i < 22; i++) {
      const m = (lo + hi) / 2;
      if (pack(m)) lo = m;
      else hi = m;
    }
    this.density = lo;
    const at = pack(lo) ?? [];
    l.forEach((d, i) => {
      if (!at[i]) return;
      const U = new THREE.Vector3(...d.u).normalize();
      const V = new THREE.Vector3(...d.v).normalize();
      this.charts.push({ ...d, U, V, O: new THREE.Vector3(...d.o), n: new THREE.Vector3().crossVectors(U, V), x: at[i].x, y: at[i].y, tw: Math.ceil(d.w * lo), th: Math.ceil(d.h * lo) });
    });
    this.tex = new THREE.DataTexture(this.data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    this.tex.generateMipmaps = false;
    this.tex.needsUpdate = true;
  }

  /* ------------------------------ geometria ------------------------------ */
  /**
   * Liga uma malha à máscara: grava em cada vértice o lugar dele no atlas (`aMask`; −1 = fora).
   * A escolha do recorte é por triângulo (plano e lado); lateral fina de parede ou batente usa o
   * recorte encostado nela, para a sujeira dobrar a quina. A malha já tem de estar no lugar.
   */
  bind(mesh: THREE.Mesh): void {
    const g = mesh.geometry;
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    const idx = g.index;
    const out = new Float32Array(pos.count * 2).fill(-1);
    const got: (Chart | undefined)[] = new Array(pos.count);
    mesh.updateWorldMatrix(true, false);
    const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    const n = new THREE.Vector3();
    const q = new THREE.Vector3();
    const P = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const count = idx ? idx.count : pos.count;
    for (let t = 0; t < count; t += 3) {
      const vi = [0, 1, 2].map((k) => (idx ? idx.getX(t + k) : t + k));
      q.set(0, 0, 0);
      vi.forEach((v, k) => q.add(P[k].fromBufferAttribute(pos, v).applyMatrix4(mesh.matrixWorld)));
      q.multiplyScalar(1 / 3);
      n.fromBufferAttribute(nor, vi[0]).applyMatrix3(nm).normalize();
      let best = got[vi[0]] ?? got[vi[1]] ?? got[vi[2]];
      if (!best) {
        let bd = 1e9;
        for (const c of this.charts) {
          _d.subVectors(q, c.O);
          const a = _d.dot(c.U);
          const b = _d.dot(c.V);
          const face = n.dot(c.n);
          const slack = c.slack ?? 0.16;
          if (a < -0.4 || a > c.w + 0.4 || b < -0.4 || b > c.h + 0.4) continue;
          // de frente: pelo plano; de lado (quina): só se estiver encostado, e perde para quem é de frente
          const d = Math.abs(_d.dot(c.n)) + (face > 0.7 ? 0 : 10);
          if (face < -0.3 || Math.abs(_d.dot(c.n)) > (face > 0.7 ? slack : slack * 2) || d >= bd) continue;
          bd = d;
          best = c;
        }
      }
      if (!best) continue;
      vi.forEach((v, k) => {
        if (got[v]) return;
        got[v] = best;
        _d.subVectors(P[k], best!.O);
        const lim = 1 / this.density;
        out[v * 2] = (best!.x + THREE.MathUtils.clamp(_d.dot(best!.U), -lim, best!.w + lim) * this.density) / this.size;
        out[v * 2 + 1] = (best!.y + THREE.MathUtils.clamp(_d.dot(best!.V), -lim, best!.h + lim) * this.density) / this.size;
      });
    }
    g.setAttribute('aMask', new THREE.BufferAttribute(out, 2));
  }
  /** onde o raio bate na superfície mais perto (recortes de frente para quem olha) */
  raycast(ray: THREE.Ray, max = 3, ids?: string[]): { p: THREE.Vector3; n: THREE.Vector3; id: string; d: number } | null {
    let best: { p: THREE.Vector3; n: THREE.Vector3; id: string; d: number } | null = null;
    for (const c of this.charts) {
      if (ids && !ids.includes(c.id)) continue;
      const k = ray.direction.dot(c.n);
      if (k > -0.05) continue;
      const t = _d.subVectors(c.O, ray.origin).dot(c.n) / k;
      if (t < 0 || t > max || (best && t > best.d)) continue;
      const p = ray.at(t, new THREE.Vector3());
      _d.subVectors(p, c.O);
      const a = _d.dot(c.U);
      const b = _d.dot(c.V);
      if (a < 0 || b < 0 || a > c.w || b > c.h) continue;
      best = { p, n: c.n, id: c.id, d: t };
    }
    return best;
  }

  /* ------------------------------ pintar ------------------------------ */
  private each(c: Chart, i0: number, i1: number, j0: number, j1: number, f: (o: number, p: THREE.Vector3) => void): void {
    const a = Math.max(-PAD, i0);
    const b = Math.min(c.tw + PAD - 1, i1);
    const s = 1 / this.density;
    // a borda de reserva também é pintada com a posição de verdade: o filtro da textura não "vê" emenda
    for (let j = Math.max(-PAD, j0); j <= Math.min(c.th + PAD - 1, j1); j++)
      for (let i = a; i <= b; i++) {
        _p.copy(c.O).addScaledVector(c.U, (i + 0.5) * s).addScaledVector(c.V, (j + 0.5) * s);
        f(((c.y + j) * this.size + c.x + i) * 4, _p);
      }
  }
  /** preenche um canal por função da posição (0..1) */
  paint(ch: Ch, f: (p: THREE.Vector3, id: string) => number, ids?: string[]): this {
    for (const c of this.charts) {
      if (ids && !ids.includes(c.id)) continue;
      this.each(c, -PAD, c.tw + PAD, -PAD, c.th + PAD, (o, p) => {
        this.data[o + ch] = Math.max(0, Math.min(255, Math.round(f(p, c.id) * 255)));
      });
    }
    this.touch();
    return this;
  }
  /** uma pincelada no mundo; devolve quanto mudou (em m² × valor), para som, pontos e fim */
  brush(at: THREE.Vector3, b: BrushOpts): number {
    const amt = b.amt ?? 1;
    const hard = b.hard ?? 0.35;
    const rough = b.rough ?? 0.5;
    const to = b.to * 255;
    let sum = 0;
    for (const c of this.charts) {
      if ((b.normal && b.normal.dot(c.n) < -0.2) || (b.ids && !b.ids.includes(c.id))) continue;
      _d.subVectors(at, c.O);
      const dn = Math.abs(_d.dot(c.n));
      if (dn > b.r) continue;
      const cu = _d.dot(c.U) * this.density;
      const cv = _d.dot(c.V) * this.density;
      const R = b.r * 1.25 * this.density;
      if (cu + R < 0 || cv + R < 0 || cu - R > c.tw || cv - R > c.th) continue;
      this.each(c, Math.floor(cu - R), Math.ceil(cu + R), Math.floor(cv - R), Math.ceil(cv + R), (o, p) => {
        const d = p.distanceTo(at) / b.r + (rag(p.x, p.y, p.z) - 0.5) * rough;
        if (d >= 1) return;
        const t = Math.min(1, (1 - d) / (1 - hard * 0.85));
        const k = t * t * (3 - 2 * t) * amt;
        const v = this.data[o + b.ch];
        if (b.grow && v >= to) return;
        let q = v + (to - v) * k;
        // o byte não pode "travar" perto do fim
        q = to < v ? Math.floor(q) : Math.ceil(q);
        if (q === v) return;
        this.data[o + b.ch] = q;
        sum += Math.abs(q - v);
      });
    }
    if (sum) this.touch();
    if (b.ch === this.wetCh && b.to > 0) this.wetOn = true;
    return sum / 255 / (this.density * this.density);
  }
  /** água escorrendo: desce pela parede a partir do ponto e deixa rastro molhado */
  drip(at: THREE.Vector3, len = 0.5): void {
    if (this.wetCh === null || this.drips.length > 14) return;
    for (const c of this.charts) {
      if (Math.abs(c.V.y) < 0.8) continue;
      _d.subVectors(at, c.O);
      if (Math.abs(_d.dot(c.n)) > 0.25) continue;
      const x = _d.dot(c.U);
      const y = _d.dot(c.V);
      if (x < 0 || x > c.w || y < 0 || y > c.h) continue;
      this.drips.push({ c, x, y, v: 0.12 + hash(this.rev, x * 97, 3) * 0.3, left: len });
      return;
    }
  }
  /**
   * Leva o canal até `to` (número ou função da posição) em onda irregular que nasce em `from`:
   * fim da limpeza, pintura nova, neve chegando… Não desfaz o que a mão já fez no caminho.
   */
  settle(ch: Ch, to: number | ((p: THREE.Vector3, id: string) => number), from: THREE.Vector3, secs = 1.4, o: { ids?: string[]; r?: number } = {}): void {
    const at: number[] = [];
    const ds: number[] = [];
    const v0: number[] = [];
    const v1: number[] = [];
    let far = 0.1;
    for (const c of this.charts) {
      if (o.ids && !o.ids.includes(c.id)) continue;
      this.each(c, -PAD, c.tw + PAD, -PAD, c.th + PAD, (i, p) => {
        const a = this.data[i + ch];
        const b = Math.max(0, Math.min(255, Math.round((typeof to === 'number' ? to : to(p, c.id)) * 255)));
        if (a === b) return;
        const l = p.distanceTo(from);
        if (o.r !== undefined && l > o.r * 1.25) return;
        const d = l + (rag(p.x, p.y, p.z) - 0.5) * (o.r === undefined ? 1 : o.r * 0.5);
        if (o.r !== undefined && d > o.r) return;
        at.push(i + ch);
        ds.push(d);
        v0.push(a);
        v1.push(b);
        far = Math.max(far, d);
      });
    }
    if (o.r === undefined) this.waves = this.waves.filter((w) => w.ch !== ch);
    if (at.length) this.waves.push({ ch, t: 0, secs, far, at: new Uint32Array(at), d: new Float32Array(ds), v0: new Uint8Array(v0), v1: new Uint8Array(v1) });
  }
  /** tem onda andando? */
  get settling(): boolean {
    return this.waves.length > 0;
  }
  get busy(): boolean {
    return this.waves.length > 0 || this.drips.length > 0;
  }
  /** por quadro: ondas, escorridos, secagem e envio (no máximo ~30 vezes por segundo) */
  update(dt: number): void {
    this.upT += dt;
    this.waveT += dt;
    if (this.waves.length && this.waveT > 0.032) {
      const step = this.waveT;
      this.waveT = 0;
      for (let q = this.waves.length - 1; q >= 0; q--) {
        const w = this.waves[q];
        w.t = Math.min(1, w.t + step / w.secs);
        // nasce devagar perto da mão e ganha velocidade
        const front = w.t * (0.35 + 0.65 * w.t) * (w.far + 0.62);
        for (let i = 0; i < w.at.length; i++) {
          const k = (front - w.d[i]) / 0.6;
          if (k <= 0) continue;
          const a = w.v0[i];
          const b = w.v1[i];
          const g = k >= 1 ? b : a + (b - a) * k;
          const o = w.at[i];
          const cur = this.data[o];
          this.data[o] = b < a ? Math.min(cur, g) : Math.max(cur, g);
        }
        this.touch();
        if (w.t >= 1) this.waves.splice(q, 1);
      }
    }
    for (let i = this.drips.length - 1; i >= 0; i--) {
      const d = this.drips[i];
      const m = d.v * dt;
      d.y -= m;
      d.left -= m;
      d.x += Math.sin(d.y * 31 + d.v * 40) * m * 0.12;
      if (d.left <= 0 || d.y <= 0) {
        this.drips.splice(i, 1);
        continue;
      }
      _p.copy(d.c.O).addScaledVector(d.c.U, d.x).addScaledVector(d.c.V, d.y);
      this.brush(_p.clone(), { ch: this.wetCh!, to: 0.85, r: Math.max(0.028, 0.7 / this.density), hard: 0.2, rough: 0.1 });
    }
    if (this.wetCh !== null && this.wetOn && this.dry > 0) {
      this.wetT += dt;
      if (this.wetT > 0.18) {
        const f = Math.exp(-this.wetT / (this.dry * 0.42));
        this.wetT = 0;
        let any = false;
        for (let i = this.wetCh; i < this.data.length; i += 4) {
          const v = this.data[i];
          if (!v) continue;
          this.data[i] = Math.max(0, Math.floor(v * f));
          any = true;
        }
        this.wetOn = any;
        this.dirty = true;
      }
    }
    if (this.dirty && this.upT > 0.032) {
      this.upT = 0;
      this.dirty = false;
      this.tex.needsUpdate = true;
    }
  }
  private touch(): void {
    this.dirty = true;
    this.rev++;
  }
  flush(): void {
    this.dirty = false;
    this.tex.needsUpdate = true;
  }

  /* ------------------------------ ler e guardar ------------------------------ */
  private read(c: Chart, a: number, b: number, ch: Ch): number {
    const i = Math.max(-PAD, Math.min(c.tw + PAD - 1, Math.floor(a * this.density)));
    const j = Math.max(-PAD, Math.min(c.th + PAD - 1, Math.floor(b * this.density)));
    return this.data[((c.y + j) * this.size + c.x + i) * 4 + ch] / 255;
  }
  /** valor num ponto do mundo (o recorte mais perto) */
  sample(p: THREE.Vector3, ch: Ch, id?: string): number | null {
    let best: number | null = null;
    let bd = 0.3;
    for (const c of this.charts) {
      if (id && c.id !== id) continue;
      _d.subVectors(p, c.O);
      const d = Math.abs(_d.dot(c.n));
      const a = _d.dot(c.U);
      const b = _d.dot(c.V);
      if (d >= bd || a < -0.05 || b < -0.05 || a > c.w + 0.05 || b > c.h + 0.05) continue;
      bd = d;
      best = this.read(c, a, b, ch);
    }
    return best;
  }
  /** média do canal (0..1) nos recortes pedidos */
  mean(ch: Ch, ids?: string[]): number {
    let s = 0;
    let n = 0;
    for (const c of this.charts) {
      if (ids && !ids.includes(c.id)) continue;
      for (let j = 0; j < c.th; j += 2)
        for (let i = 0; i < c.tw; i += 2) {
          s += this.data[((c.y + j) * this.size + c.x + i) * 4 + ch];
          n++;
        }
    }
    return n ? s / n / 255 : 0;
  }
  /** média em volta de um ponto */
  meanAt(p: THREE.Vector3, ch: Ch, r: number): number {
    let s = 0;
    let n = 0;
    for (const c of this.charts) {
      _d.subVectors(p, c.O);
      if (Math.abs(_d.dot(c.n)) > 0.3) continue;
      const cu = _d.dot(c.U) * this.density;
      const cv = _d.dot(c.V) * this.density;
      const R = r * this.density;
      for (let j = Math.max(0, Math.floor(cv - R)); j <= Math.min(c.th - 1, cv + R); j++)
        for (let i = Math.max(0, Math.floor(cu - R)); i <= Math.min(c.tw - 1, cu + R); i++) {
          s += this.data[((c.y + j) * this.size + c.x + i) * 4 + ch];
          n++;
        }
    }
    return n ? s / n / 255 : 0;
  }
  /** texto curto para salvar ou mandar pela rede: grade de `cell` metros por recorte, 6 bits por ponto */
  encode(ch: Ch, ids?: string[], cell = 0.35): string {
    const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const out: string[] = [];
    for (const c of [...this.charts].sort((a, b) => (a.id < b.id ? -1 : 1))) {
      if (ids && !ids.includes(c.id)) continue;
      const nx = Math.max(2, Math.round(c.w / cell) + 1);
      const ny = Math.max(2, Math.round(c.h / cell) + 1);
      let s = '';
      let last = '';
      let run = 0;
      const put = () => {
        if (run) s += last + (run > 1 ? '.' + run.toString(36) + '.' : '');
      };
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const q = A[Math.round(this.read(c, (i / (nx - 1)) * c.w * 0.999, (j / (ny - 1)) * c.h * 0.999, ch) * 63)];
          if (q === last) run++;
          else {
            put();
            last = q;
            run = 1;
          }
        }
      put();
      out.push(`${c.id}:${nx}x${ny}:${s}`);
    }
    return out.join(';');
  }
  /** refaz o canal a partir do texto (recorte que não existe mais é ignorado; texto ruim também) */
  decode(ch: Ch, txt: string): void {
    const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    for (const part of txt.split(';')) {
      const [id, dim, body] = part.split(':');
      const c = this.charts.find((q) => q.id === id);
      const m = /^(\d{1,3})x(\d{1,3})$/.exec(dim ?? '');
      if (!c || !m || !body) continue;
      const nx = +m[1];
      const ny = +m[2];
      const v: number[] = [];
      for (const [, k, r] of body.matchAll(/([A-Za-z0-9_-])(?:\.([0-9a-z]{1,4})\.)?/g)) {
        const n = Math.min(r ? parseInt(r, 36) : 1, nx * ny - v.length);
        for (let i = 0; i < n; i++) v.push(A.indexOf(k) / 63);
      }
      if (v.length !== nx * ny || nx < 2 || ny < 2) continue;
      this.each(c, -PAD, c.tw + PAD, -PAD, c.th + PAD, (o, p) => {
        _d.subVectors(p, c.O);
        const x = Math.max(0, Math.min(nx - 1.001, (_d.dot(c.U) / c.w) * (nx - 1)));
        const y = Math.max(0, Math.min(ny - 1.001, (_d.dot(c.V) / c.h) * (ny - 1)));
        const i = Math.floor(x);
        const j = Math.floor(y);
        const fx = x - i;
        const fy = y - j;
        const a = v[j * nx + i] * (1 - fx) + v[j * nx + i + 1] * fx;
        const b = v[(j + 1) * nx + i] * (1 - fx) + v[(j + 1) * nx + i + 1] * fx;
        this.data[o + ch] = Math.round((a * (1 - fy) + b * fy) * 255);
      });
    }
    this.touch();
  }
  /** aproveita o que já estava pintado noutra máscara (reforma que muda as paredes de lugar) */
  inherit(old: SurfaceMask, chs: Ch[]): void {
    for (const c of this.charts) {
      const same = old.charts.find((q) => q.id === c.id);
      if (!same) continue;
      this.each(c, -PAD, c.tw + PAD, -PAD, c.th + PAD, (o, p) => {
        _d.subVectors(p, same.O);
        const a = _d.dot(same.U);
        const b = _d.dot(same.V);
        if (a < 0 || b < 0 || a > same.w || b > same.h) return;
        for (const ch of chs) this.data[o + ch] = Math.round(old.read(same, a, b, ch) * 255);
      });
    }
    this.touch();
  }
  dispose(): void {
    this.tex.dispose();
    this.waves = [];
    this.drips = [];
  }
}
