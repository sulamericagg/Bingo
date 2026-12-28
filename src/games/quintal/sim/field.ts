/* ============================================================
 *  CADÊ O QUINTAL? — o CAPIM como dado (puro: sem THREE, sem DOM; roda no robô de teste em Node).
 *
 *  Grade de 12,5 cm. Cada célula guarda a altura natural, a altura de agora, o tipo, a área e o
 *  sentido do último corte (listras). Todo corte é um COMANDO curto (forma da lâmina) que qualquer
 *  aparelho aplica igual: altura = min(altura, corte). Como min é comutativo, a ordem em que os
 *  cortes de cada jogador chegam não importa — o mapa final é o mesmo para todo mundo.
 *
 *  O capim cortado vira PILHA no próprio lugar (kg por célula): dá para recolher, soprar e rastelar.
 * ============================================================ */
export const CELL = 0.125;
/** lado do bloco de rede/desenho em células (2 m) */
export const BLK = 16;
/** até esta altura (cm) a célula conta como aparada */
export const DONE = 15;
/** kg de capim por cm de altura em uma célula (1 m² com 1 m de altura = 10 kg) */
export const KG = 10 / (64 * 100);
/** altura da pilha: kg na célula → byte da textura (255 = 60 cm) */
const PILE_B = 150;

export const KIND = { macio: 0, cana: 1, brilho: 2, flor: 3, seco: 4 } as const;

/** comando de corte/pilha: números curtos, prontos para a rede */
export type Cmd = [op: string, ...n: number[]];

export interface CutOut {
  /** kg cortados */
  kg: number;
  cells: number;
  /** células de capim brilhante e de flor */
  glow: number;
  flower: number;
  /** células duras demais para a ferramenta */
  hard: number;
  /** centro do que foi cortado e altura média (cm): para os fiapos voarem do lugar certo */
  x: number;
  z: number;
  h: number;
}
const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
/** ângulo → byte 1..241 em passos de 15° (0 = sem listra): corridas longas no save e na rede */
export const dirByte = (a: number): number => 1 + (Math.round((((a % TAU) + TAU) % TAU) / TAU * 24) % 24) * 10;
export const byteDir = (b: number): number => ((b - 1) / 240) * TAU;
/** só existem três alturas: natural, aparado à mão (meio torto) e aparado à máquina (liso) */
export const SMOOTH = 4;
const roughH = (i: number): number => 6 + ((Math.imul(i, 2654435761) >>> 26) & 3);

export class Field {
  readonly nx: number;
  readonly nz: number;
  readonly x0: number;
  readonly z0: number;
  readonly w: number;
  readonly d: number;
  /** altura natural e atual (cm) */
  readonly nat: Uint8Array;
  readonly h: Uint8Array;
  readonly kind: Uint8Array;
  readonly zone: Uint8Array;
  readonly dir: Uint8Array;
  /** célula ocupada (parede, tronco): pilha não entra */
  readonly solid: Uint8Array;
  readonly pile: Float32Array;
  /** textura do corte: R altura cm · G sentido · B pilha · A brilho recente */
  readonly tex: Uint8Array;
  /** células por área: total e quanto falta */
  zTot: number[] = [];
  zLeft: number[] = [];
  /** retângulo de células mudadas desde a última subida para a GPU */
  dx0 = 1e9;
  dz0 = 1e9;
  dx1 = -1;
  dz1 = -1;
  /** versão de cada bloco (muda quando algo nele muda) */
  readonly bx: number;
  readonly bz: number;
  readonly bver: Uint32Array;
  /** resumo por bloco para o desenho: maior altura (cm), se há capim, maior pilha (byte) */
  readonly bMax: Uint8Array;
  readonly bPile: Uint8Array;
  readonly bAny: Uint8Array;
  private bDirty = new Set<number>();
  private tmp: { i: number; v: number }[] = [];
  readonly out: CutOut = { kg: 0, cells: 0, glow: 0, flower: 0, hard: 0, x: 0, z: 0, h: 0 };

  constructor(w: number, d: number) {
    this.nx = Math.ceil(w / CELL / BLK) * BLK;
    this.nz = Math.ceil(d / CELL / BLK) * BLK;
    this.w = this.nx * CELL;
    this.d = this.nz * CELL;
    this.x0 = -this.w / 2;
    this.z0 = -this.d / 2;
    const n = this.nx * this.nz;
    this.nat = new Uint8Array(n);
    this.h = new Uint8Array(n);
    this.kind = new Uint8Array(n);
    this.zone = new Uint8Array(n);
    this.dir = new Uint8Array(n);
    this.solid = new Uint8Array(n);
    this.pile = new Float32Array(n);
    this.tex = new Uint8Array(n * 4);
    this.bx = this.nx / BLK;
    this.bz = this.nz / BLK;
    const m = this.bx * this.bz;
    this.bver = new Uint32Array(m);
    this.bMax = new Uint8Array(m);
    this.bPile = new Uint8Array(m);
    this.bAny = new Uint8Array(m);
  }
  ix(x: number): number {
    return Math.floor((x - this.x0) / CELL);
  }
  iz(z: number): number {
    return Math.floor((z - this.z0) / CELL);
  }
  /** índice da célula em (x,z) ou −1 */
  at(x: number, z: number): number {
    const i = this.ix(x);
    const j = this.iz(z);
    return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : j * this.nx + i;
  }
  heightAt(x: number, z: number): number {
    const i = this.at(x, z);
    return i < 0 ? 0 : this.h[i] / 100;
  }

  /** depois de pintar o lote: tudo volta à altura natural e as contas recomeçam */
  reset(zones: number): void {
    this.h.set(this.nat);
    this.dir.fill(0);
    this.pile.fill(0);
    this.recount(zones);
  }
  recount(zones = this.zTot.length): void {
    this.zTot = Array(zones).fill(0);
    this.zLeft = Array(zones).fill(0);
    for (let i = 0; i < this.h.length; i++) {
      const z = this.zone[i];
      if (this.nat[i] > DONE && z) {
        this.zTot[z]++;
        if (this.h[i] > DONE) this.zLeft[z]++;
      }
      this.paint(i);
    }
    for (let b = 0; b < this.bver.length; b++) this.bDirty.add(b);
    this.sumBlocks();
    this.dx0 = this.dz0 = 0;
    this.dx1 = this.nx - 1;
    this.dz1 = this.nz - 1;
  }
  private paint(i: number): void {
    const o = i * 4;
    this.tex[o] = this.h[i];
    this.tex[o + 1] = this.dir[i];
    this.tex[o + 2] = Math.min(255, this.pile[i] * PILE_B);
    this.tex[o + 3] = 255;
  }
  private touch(i: number): void {
    const x = i % this.nx;
    const z = (i / this.nx) | 0;
    if (x < this.dx0) this.dx0 = x;
    if (x > this.dx1) this.dx1 = x;
    if (z < this.dz0) this.dz0 = z;
    if (z > this.dz1) this.dz1 = z;
    const b = ((z / BLK) | 0) * this.bx + ((x / BLK) | 0);
    this.bver[b]++;
    this.bDirty.add(b);
    this.paint(i);
  }
  /** atualiza os resumos por bloco (chame uma vez por quadro) */
  sumBlocks(): void {
    for (const b of this.bDirty) {
      const ox = (b % this.bx) * BLK;
      const oz = ((b / this.bx) | 0) * BLK;
      let m = 0;
      let p = 0;
      let any = 0;
      for (let z = 0; z < BLK; z++) {
        let i = (oz + z) * this.nx + ox;
        for (let x = 0; x < BLK; x++, i++) {
          if (this.h[i] > m) m = this.h[i];
          if (this.nat[i]) any = 1;
          const q = this.tex[i * 4 + 2];
          if (q > p) p = q;
        }
      }
      this.bMax[b] = m;
      this.bPile[b] = p;
      this.bAny[b] = any;
    }
    this.bDirty.clear();
  }

  /* ------------------------------ corte ------------------------------ */
  private begin(): void {
    const o = this.out;
    o.kg = o.cells = o.glow = o.flower = o.hard = o.x = o.z = o.h = 0;
  }
  /** corta UMA célula até `lo` cm; devolve kg */
  private cutCell(i: number, cx: number, cz: number, smooth: boolean, pow: number, dir: number, bagged: boolean): void {
    const h = this.h[i];
    const o = this.out;
    if (!h) return;
    if (this.kind[i] === KIND.cana && pow < 1 && h > DONE) {
      o.hard++;
      return;
    }
    // corte à mão fica meio torto (cada célula para numa altura); máquina é lisa
    const to = Math.min(this.nat[i], smooth ? SMOOTH : roughH(i));
    if (dir && this.dir[i] !== dir && h <= DONE + 4) {
      this.dir[i] = dir;
      if (h <= to) this.touch(i);
    }
    if (h <= to) return;
    const kg = (h - to) * KG;
    if (dir) this.dir[i] = dir;
    this.h[i] = to;
    if (h > DONE && to <= DONE) {
      const z = this.zone[i];
      if (z) this.zLeft[z]--;
      o.cells++;
      if (this.kind[i] === KIND.brilho) o.glow++;
      else if (this.kind[i] === KIND.flor) o.flower++;
    }
    o.kg += kg;
    o.x += cx * kg;
    o.z += cz * kg;
    o.h += h * kg;
    if (!bagged) this.pile[i] += kg;
    this.touch(i);
  }
  private end(): CutOut {
    const o = this.out;
    if (o.kg > 0) {
      o.x /= o.kg;
      o.z /= o.kg;
      o.h /= o.kg;
    }
    return o;
  }
  private each(x0: number, z0: number, x1: number, z1: number, f: (i: number, x: number, z: number) => void): void {
    const a = clamp(this.ix(x0), 0, this.nx - 1);
    const b = clamp(this.ix(x1), 0, this.nx - 1);
    const c = clamp(this.iz(z0), 0, this.nz - 1);
    const e = clamp(this.iz(z1), 0, this.nz - 1);
    for (let j = c; j <= e; j++) {
      const z = this.z0 + (j + 0.5) * CELL;
      let i = j * this.nx + a;
      for (let k = a; k <= b; k++, i++) f(i, this.x0 + (k + 0.5) * CELL, z);
    }
  }

  /**
   * Aplica um comando. Devolve o que saiu (só vale até o próximo comando):
   *   'd' x z r força                disco (tesourinha, roçadeira)
   *   's' x z yaw r0 r1 meio força   setor (tesourão, foice)
   *   'm' x0 z0 x1 z1 meiaLarg dir sac  faixa de cortador entre duas posições (sac 1 = vai para o saco)
   *   'a' zona                             varre o que sobrou de uma área pronta
   */
  cut(c: Cmd): CutOut {
    this.begin();
    if (c[0] === 'd') {
      const [, x, z, r, pow] = c as unknown as number[];
      const r2 = r * r;
      this.each(x - r, z - r, x + r, z + r, (i, px, pz) => {
        if ((px - x) * (px - x) + (pz - z) * (pz - z) <= r2) this.cutCell(i, px, pz, false, pow, 0, false);
      });
    } else if (c[0] === 's') {
      const [, x, z, yaw, r0, r1, half, pow] = c as unknown as number[];
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const ch = Math.cos(half);
      this.each(x - r1, z - r1, x + r1, z + r1, (i, px, pz) => {
        const dx = px - x;
        const dz = pz - z;
        const l = Math.hypot(dx, dz);
        if (l < r0 || l > r1 || dx * fx + dz * fz < ch * l) return;
        this.cutCell(i, px, pz, false, pow, 0, false);
      });
    } else if (c[0] === 'm') {
      const [, ax, az, bx, bz, hw, dir, bag] = c as unknown as number[];
      let ux = bx - ax;
      let uz = bz - az;
      const len = Math.hypot(ux, uz) || 1e-5;
      ux /= len;
      uz /= len;
      const e = hw + CELL;
      this.each(Math.min(ax, bx) - e, Math.min(az, bz) - e, Math.max(ax, bx) + e, Math.max(az, bz) + e, (i, px, pz) => {
        const dx = px - ax;
        const dz = pz - az;
        const t = dx * ux + dz * uz;
        if (t < -CELL || t > len + CELL) return;
        if (Math.abs(dx * uz - dz * ux) <= hw) this.cutCell(i, px, pz, true, 2, dir, bag === 1);
      });
    } else if (c[0] === 'a') {
      const z = c[1];
      for (let i = 0; i < this.h.length; i++) if (this.zone[i] === z && this.h[i] > DONE) this.cutCell(i, this.x0 + ((i % this.nx) + 0.5) * CELL, this.z0 + (((i / this.nx) | 0) + 0.5) * CELL, false, 2, 0, false);
    }
    return this.end();
  }
  /** quanto a lâmina pegaria em volta de (x,z): altura média em cm num disco pequeno */
  probe(x: number, z: number, r: number): number {
    let s = 0;
    let n = 0;
    this.each(x - r, z - r, x + r, z + r, (i, px, pz) => {
      if ((px - x) ** 2 + (pz - z) ** 2 > r * r) return;
      n++;
      s += this.h[i];
    });
    return n ? s / n : 0;
  }

  /* ------------------------------ pilhas ------------------------------ */
  pileAt(x: number, z: number, r: number): number {
    let s = 0;
    this.each(x - r, z - r, x + r, z + r, (i, px, pz) => {
      if (this.pile[i] && (px - x) ** 2 + (pz - z) ** 2 <= r * r) s += this.pile[i];
    });
    return s;
  }
  /** recolhe até `max` kg num disco (tira um pouco de tudo); out.x/z = de onde veio mais */
  scoop(x: number, z: number, r: number, max: number): CutOut {
    this.begin();
    const o = this.out;
    const total = this.pileAt(x, z, r);
    if (total < 0.004 || max <= 0) return this.end();
    const k = Math.min(1, max / total);
    this.each(x - r, z - r, x + r, z + r, (i, px, pz) => {
      const p = this.pile[i];
      if (!p || (px - x) ** 2 + (pz - z) ** 2 > r * r) return;
      let t = p * k;
      if (p - t < 0.004) t = p;
      this.pile[i] = p - t;
      o.kg += t;
      o.x += px * t;
      o.z += pz * t;
      this.touch(i);
    });
    return this.end();
  }
  /** joga kg de capim em volta de (x,z) */
  dump(x: number, z: number, kg: number, r = 0.5): CutOut {
    this.begin();
    let n = 0;
    const f = (g: (i: number, k: number) => void) =>
      this.each(x - r, z - r, x + r, z + r, (i, px, pz) => {
        const d2 = ((px - x) ** 2 + (pz - z) ** 2) / (r * r);
        if (d2 <= 1 && !this.solid[i]) g(i, 1.1 - d2);
      });
    f((_i, k) => (n += k));
    if (n > 0) f((i, k) => ((this.pile[i] += (kg * k) / n), this.touch(i)));
    return this.out;
  }
  /**
   * Empurra pilhas: 'w' x z yaw alcance meio passo — cone do soprador (leva para longe);
   * 'k' x z yaw larg comp passo — rastelo (puxa para perto). Devolve kg mexidos e o centro.
   */
  push(c: Cmd): CutOut {
    this.begin();
    const o = this.out;
    const mv = this.tmp;
    mv.length = 0;
    const move = (i: number, px: number, pz: number, dx: number, dz: number, k: number) => {
      const p = this.pile[i];
      let j = this.at(px + dx, pz + dz);
      if (j < 0 || this.solid[j]) j = this.at(px + dx * 0.4, pz + dz * 0.4);
      if (j < 0 || this.solid[j] || j === i) return;
      const t = p < 0.006 ? p : p * k;
      mv.push({ i, v: -t }, { i: j, v: t });
      o.kg += t;
      o.x += (px + dx) * t;
      o.z += (pz + dz) * t;
    };
    if (c[0] === 'w') {
      const [, x, z, yaw, len, half, step] = c as unknown as number[];
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const ch = Math.cos(half);
      this.each(x - len, z - len, x + len, z + len, (i, px, pz) => {
        if (this.pile[i] <= 0) return;
        const dx = px - x;
        const dz = pz - z;
        const l = Math.hypot(dx, dz);
        const f = dx * fx + dz * fz;
        if (l > len || f < ch * l) return;
        // o vento abre em leque, mas junta para o meio: a pilha anda como uma onda
        const side = dx * fz - dz * fx;
        const s = step * (1.15 - (0.6 * l) / len);
        const j = (((i * 1103515245 + this.bver[0]) >>> 8) % 100) / 100 - 0.5;
        move(i, px, pz, fx * s - fz * side * 0.12 + fz * j * 0.16, fz * s + fx * side * 0.12 - fx * j * 0.16, 0.7);
      });
    } else {
      const [, x, z, yaw, wid, len, step] = c as unknown as number[];
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const e = len + wid;
      this.each(x - e, z - e, x + e, z + e, (i, px, pz) => {
        if (this.pile[i] <= 0) return;
        const dx = px - x;
        const dz = pz - z;
        const f = dx * fx + dz * fz;
        const side = dx * fz - dz * fx;
        if (f < 0.5 || f > len || Math.abs(side) > wid / 2) return;
        const s = Math.min(step, f - 0.45);
        move(i, px, pz, -fx * s - fz * side * 0.35, -fz * s + fx * side * 0.35, 0.85);
      });
    }
    for (const m of mv) {
      this.pile[m.i] = Math.max(0, this.pile[m.i] + m.v);
      this.touch(m.i);
    }
    return this.end();
  }

  /* ------------------------------ contas ------------------------------ */
  /** 0..1 aparado da área z */
  clean(z: number): number {
    return this.zTot[z] ? 1 - this.zLeft[z] / this.zTot[z] : 1;
  }
  cleanAll(): number {
    let a = 0;
    let b = 0;
    for (let z = 1; z < this.zTot.length; z++) (a += this.zLeft[z]), (b += this.zTot[z]);
    return b ? 1 - a / b : 1;
  }
  /** 0..1 aparado num disco (objetos escondidos) */
  cleanDisc(x: number, z: number, r: number): number {
    let n = 0;
    let c = 0;
    this.each(x - r, z - r, x + r, z + r, (i, px, pz) => {
      if (this.nat[i] <= DONE || (px - x) ** 2 + (pz - z) ** 2 > r * r) return;
      n++;
      if (this.h[i] <= DONE) c++;
    });
    return n ? c / n : 1;
  }
  pileTotal(): number {
    let s = 0;
    for (let i = 0; i < this.pile.length; i++) s += this.pile[i];
    return s;
  }
  /** capricho: fração do gramado com listra e quanta pilha ficou esquecida (kg por m²) */
  stripes(): number {
    let n = 0;
    let s = 0;
    for (let i = 0; i < this.h.length; i++)
      if (this.nat[i] > DONE) {
        n++;
        if (this.dir[i]) s++;
      }
    return n ? s / n : 0;
  }
  /** célula por aparar mais perto de (x,z), olhando em anéis (robô, ajudante, seta da varinha) */
  nearest(x: number, z: number, max = 60, zone = 0, ok?: (i: number) => boolean): { x: number; z: number; i: number } | null {
    const ci = clamp(this.ix(x), 0, this.nx - 1);
    const cj = clamp(this.iz(z), 0, this.nz - 1);
    const R = Math.ceil(max / CELL);
    let best = -1;
    let bd = 1e9;
    const see = (i: number, j: number) => {
      if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return;
      const k = j * this.nx + i;
      if (this.h[k] <= DONE || (zone && this.zone[k] !== zone) || !this.zone[k] || (ok && !ok(k))) return;
      const d = (i - ci) ** 2 + (j - cj) ** 2;
      if (d < bd) (bd = d), (best = k);
    };
    for (let r = 0; r <= R; r++) {
      if (best >= 0 && r * r > bd) break;
      for (let i = -r; i <= r; i++) (see(ci + i, cj - r), see(ci + i, cj + r));
      for (let j = -r + 1; j < r; j++) (see(ci - r, cj + j), see(ci + r, cj + j));
    }
    return best < 0 ? null : { i: best, x: this.x0 + ((best % this.nx) + 0.5) * CELL, z: this.z0 + (((best / this.nx) | 0) + 0.5) * CELL };
  }

  /* ------------------------------ rede e save ------------------------------ */
  /** 0 natural · 1 aparado à mão · 2 liso */
  private state(i: number): number {
    return this.h[i] === this.nat[i] ? 0 : this.h[i] === SMOOTH ? 2 : 1;
  }
  /** resumo do bloco: só as alturas (as listras e pilhas são enfeite, não travam o acerto) */
  hash(b: number): number {
    const ox = (b % this.bx) * BLK;
    const oz = ((b / this.bx) | 0) * BLK;
    let v = 2166136261;
    for (let z = 0; z < BLK; z++) {
      let i = (oz + z) * this.nx + ox;
      for (let x = 0; x < BLK; x++, i++) v = Math.imul(v ^ (this.state(i) + 1), 16777619);
    }
    return v >>> 0;
  }
  /**
   * Bloco compactado em base64: corridas [tamanho, estado + sentido] e, se houver pilha, um 0 e
   * 16 bytes (kg em quadrados de 50 cm). Intocado = ''. Um bloco todo aparado dá 4 a 12 letras.
   */
  packBlock(b: number): string {
    const ox = (b % this.bx) * BLK;
    const oz = ((b / this.bx) | 0) * BLK;
    let s = '';
    let run = 0;
    let pv = -1;
    let any = false;
    const pl = new Float32Array(16);
    for (let k = 0; k < BLK * BLK; k++) {
      const i = (oz + ((k / BLK) | 0)) * this.nx + ox + (k % BLK);
      // estado (0..2) × 25 + sentido (0 = nenhum, 1..24)
      const d = this.dir[i];
      const v = this.state(i) * 25 + (d ? 1 + (d - 1) / 10 : 0);
      if (v) any = true;
      if (this.pile[i]) pl[((k / BLK / 4) | 0) * 4 + (((k % BLK) / 4) | 0)] += this.pile[i];
      if (v === pv && run < 255) run++;
      else {
        if (run) s += String.fromCharCode(run, pv);
        pv = v;
        run = 1;
      }
    }
    s += String.fromCharCode(run, pv);
    if (pl.some((p) => p > 0.02)) {
      any = true;
      s += '\0';
      // raiz: pilhas pequenas não somem e um monte de 160 kg ainda cabe
      for (const p of pl) s += String.fromCharCode(Math.min(255, Math.round(Math.sqrt(p) * 20)));
    }
    return any ? btoa(s) : '';
  }
  /** lê um bloco. `merge`: fica o mais cortado dos dois (rede); senão copia (save) */
  readBlock(b: number, str: string, merge: boolean): void {
    if (!Number.isInteger(b) || b < 0 || b >= this.bver.length || typeof str !== 'string') return;
    let s = '';
    try {
      s = atob(str);
    } catch {
      return;
    }
    const ox = (b % this.bx) * BLK;
    const oz = ((b / this.bx) | 0) * BLK;
    let k = 0;
    let q = 0;
    for (; q + 1 < s.length && k < BLK * BLK; q += 2) {
      const run = s.charCodeAt(q);
      if (!run) break;
      const v = s.charCodeAt(q + 1);
      const st = Math.min(2, (v / 25) | 0);
      const d = v % 25;
      for (let r = 0; r < run && k < BLK * BLK; r++, k++) {
        const i = (oz + ((k / BLK) | 0)) * this.nx + ox + (k % BLK);
        const nh = Math.min(this.nat[i], st === 0 ? 255 : st === 1 ? roughH(i) : SMOOTH);
        const to = merge ? Math.min(this.h[i], nh) : nh;
        const z = this.zone[i];
        if (z && this.nat[i] > DONE) {
          const was = this.h[i] > DONE;
          const now = to > DONE;
          if (was && !now) this.zLeft[z]--;
          else if (!was && now) this.zLeft[z]++;
        }
        this.h[i] = to;
        if (d || !merge) this.dir[i] = d ? 1 + (d - 1) * 10 : 0;
        this.pile[i] = 0;
        this.touch(i);
      }
    }
    if (q < s.length && s.charCodeAt(q) === 0 && s.length >= q + 17)
      for (let j = 0; j < 16; j++) {
        const kg = (s.charCodeAt(q + 1 + j) / 20) ** 2;
        if (!kg) continue;
        const cx = ox + (j % 4) * 4;
        const cz = oz + ((j / 4) | 0) * 4;
        let n = 0;
        for (let e = 0; e < 16; e++) if (!this.solid[(cz + ((e / 4) | 0)) * this.nx + cx + (e % 4)]) n++;
        for (let e = 0; e < 16 && n; e++) {
          const i = (cz + ((e / 4) | 0)) * this.nx + cx + (e % 4);
          if (!this.solid[i]) (this.pile[i] = kg / n), this.touch(i);
        }
      }
  }
  /** mapa inteiro: { bloco: texto } só dos blocos mexidos */
  pack(): Record<number, string> {
    const o: Record<number, string> = {};
    for (let b = 0; b < this.bver.length; b++) {
      const s = this.packBlock(b);
      if (s) o[b] = s;
    }
    return o;
  }
  unpack(o: Record<number, string>): void {
    for (const k in o) this.readBlock(+k, o[k], false);
  }
}
