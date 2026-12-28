/* ============================================================
 *  CHÃO VIVO — a grade (sem three, sem jogo: roda igual no navegador, no servidor e em teste).
 *  O mundo parado vem de uma função (GroundBase). Onde alguém mexe nasce um BLOCO de 8 m com
 *  células de 0,25 m: altura, fundo firme, umidade, firmeza, areia, brita, aterro ainda não
 *  misturado, tora, mato e água parada. Bloco longe de veículo dorme; o estado dele fica.
 *
 *  Camadas de uma célula, de cima para baixo:
 *      água parada (q) · aterro solto (top) · camada mole (h − top − b) · fundo firme (b)
 *  Resistência K (N/m³) → quanto a roda afunda (Bekker); atrito mu → quanto ela traciona.
 *  Guia: docs/CHAO.md. Prova: scripts/dev/chao-sim.mjs.
 * ============================================================ */

export const CELL = 0.25;
export const BN = 32;
export const BS = CELL * BN;
const NN = BN * BN;
const CA = CELL * CELL;

/** propriedades do chão num ponto (camada mole + aterro) */
export interface Soil {
  /** umidade 0 seco … 1 encharcado */
  wet: number;
  /** firmeza 0 fofo … 1 batido */
  firm: number;
  /** espessura mole até o fundo firme (m) */
  soft: number;
  sand: number;
  grav: number;
  /** cobertura de mato 0..1 */
  veg: number;
}
export interface GroundBase {
  /** tamanho do mundo em metros (x: 0..w, z: 0..d) */
  readonly w: number;
  readonly d: number;
  height(x: number, z: number): number;
  soil(x: number, z: number, out: Soil): void;
}
/** o que uma caçamba leva */
export interface Fill {
  wet: number;
  sand: number;
  grav: number;
}
export const FILL = {
  earth: { wet: 0.14, sand: 0.05, grav: 0.02 } as Fill,
  sand: { wet: 0.08, sand: 0.95, grav: 0.03 } as Fill,
  gravel: { wet: 0.06, sand: 0.1, grav: 0.9 } as Fill,
};

export class Block {
  readonly h = new Float32Array(NN);
  /** fundo firme */
  readonly b = new Float32Array(NN);
  readonly wet = new Float32Array(NN);
  readonly firm = new Float32Array(NN);
  readonly sand = new Float32Array(NN);
  readonly grav = new Float32Array(NN);
  /** aterro solto ainda não misturado (m) e a composição dele */
  readonly top = new Float32Array(NN);
  readonly tWet = new Float32Array(NN);
  readonly tSand = new Float32Array(NN);
  readonly tGrav = new Float32Array(NN);
  /** água parada (m) */
  readonly q = new Float32Array(NN);
  readonly veg = new Uint8Array(NN);
  /** tora deitada 0..255 */
  readonly log = new Uint8Array(NN);
  /** marca de pneu/esteira 0..255 (só desenho) */
  readonly trk = new Uint8Array(NN);
  /** sobe a cada mudança (malha e rede comparam) */
  ver = 1;
  /** segundos de física ainda devidos (talude, água); 0 = dorme */
  hot = 0;
  /** relógios de seca/chuva já aplicados */
  dryT = 0;
  rainT = 0;
  /** mudou de verdade (vai no save); marca de pneu não conta */
  keep = false;
  water = false;
  used = 0;
  constructor(
    readonly bx: number,
    readonly bz: number,
  ) {}
}

/** resposta do contato de uma roda ou esteira */
export interface Contact {
  /** altura do apoio */
  y: number;
  /** quanto está afundada em relação ao chão em volta (m) */
  sink: number;
  /** quanto ainda vai afundar parada ali (m) */
  want: number;
  mu: number;
  /** resistência ao rolamento (fração do peso na roda) */
  rr: number;
  /** umidade que o pneu sente (respingo, som) */
  wet: number;
  K: number;
  water: number;
}
export const newContact = (): Contact => ({ y: 0, sink: 0, want: 0, mu: 0.75, rr: 0.02, wet: 0, K: 9e6, water: 0 });

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const sm = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** umidade que conta: areia e brita drenam */
export const effWet = (wet: number, sand: number, grav: number) => clamp(wet * (1 - 0.42 * sand - 0.8 * grav), 0, 1);

/** resistência (N/m³) da camada mole */
export function softK(wet: number, firm: number, sand: number, grav: number): number {
  const we = effWet(wet, sand, grav);
  return 1000 * (110 + 5600 * Math.pow(1 - we, 2.2) * (0.3 + 0.7 * firm) + 4300 * Math.pow(grav, 1.4) + 800 * Math.pow(sand, 1.4));
}
const HARD_K = 9e6;

/** afundamento (m) de uma roda de raio r e largura w com F newtons sobre resistência K */
export const sinkOf = (F: number, K: number, w: number, r: number) => Math.pow(F / (K * w * Math.sqrt(2 * r)), 2 / 3);

const S0: Soil = { wet: 0, firm: 1, soft: 0, sand: 0, grav: 0, veg: 0 };

export class GroundField {
  readonly nbx: number;
  readonly nbz: number;
  private grid: (Block | null)[];
  readonly live: Block[] = [];
  /** horas de sol já somadas (1 = seca um barro encharcado inteiro) e de chuva */
  dryT = 0;
  rainT = 0;
  /** intensidade agora: sol+vento 0..1 e chuva 0..1 (o jogo muda) */
  sun = 0.7;
  rain = 0;
  /** segundos de jogo que valem "1 seca inteira" com sol forte */
  drySecs = 260;
  /** máximo de blocos vivos; passou disso, os que só têm marca de pneu voltam a dormir na base */
  cap = 520;
  private tick = 0;
  private slowT = 0;
  private fastT = 0;
  /** composição do último corte */
  readonly out: Fill = { wet: 0, sand: 0, grav: 0 };

  constructor(readonly base: GroundBase) {
    this.nbx = Math.ceil(base.w / BS);
    this.nbz = Math.ceil(base.d / BS);
    this.grid = new Array(this.nbx * this.nbz).fill(null);
  }

  /* ------------------------------ blocos ------------------------------ */
  peek(bx: number, bz: number): Block | null {
    return bx < 0 || bz < 0 || bx >= this.nbx || bz >= this.nbz ? null : this.grid[bz * this.nbx + bx];
  }
  /** acorda (cria) o bloco */
  block(bx: number, bz: number): Block | null {
    if (bx < 0 || bz < 0 || bx >= this.nbx || bz >= this.nbz) return null;
    const k = bz * this.nbx + bx;
    let b = this.grid[k];
    if (!b) {
      b = new Block(bx, bz);
      const s = S0;
      for (let j = 0; j < BN; j++)
        for (let i = 0; i < BN; i++) {
          const x = (bx * BN + i) * CELL;
          const z = (bz * BN + j) * CELL;
          const c = j * BN + i;
          const h = this.base.height(x, z);
          this.base.soil(x, z, s);
          b.h[c] = h;
          b.b[c] = h - s.soft;
          b.wet[c] = s.wet;
          b.firm[c] = s.firm;
          b.sand[c] = s.sand;
          b.grav[c] = s.grav;
          b.veg[c] = Math.round(s.veg * 255);
        }
      b.dryT = 0;
      b.rainT = 0;
      this.grid[k] = b;
      this.live.push(b);
      this.weather(b);
    }
    b.used = this.tick;
    return b;
  }
  private touch(b: Block, keep: boolean, hot = 1.5): void {
    b.ver++;
    if (keep) b.keep = true;
    if (b.hot < hot) b.hot = hot;
    b.used = this.tick;
  }
  /** aplica de uma vez a seca e a chuva acumuladas enquanto o bloco dormia */
  private weather(b: Block): void {
    const dd = this.dryT - b.dryT;
    const dr = this.rainT - b.rainT;
    if (dd < 1e-4 && dr < 1e-4) return;
    b.dryT = this.dryT;
    b.rainT = this.rainT;
    b.water = false;
    for (let c = 0; c < NN; c++) {
      let d = dd;
      if (b.q[c] > 0) {
        const e = Math.min(b.q[c], d * 0.35);
        b.q[c] -= e;
        d -= e / 0.35;
      }
      const drain = 1 + 1.4 * b.grav[c] + 0.7 * b.sand[c];
      // seca até um resto; molha mais o que é mole (o firme escorre)
      const lo = 0.1;
      if (b.wet[c] > lo) b.wet[c] = Math.max(lo, b.wet[c] - Math.max(0, d) * drain);
      if (b.tWet[c] > 0.05) b.tWet[c] = Math.max(0.05, b.tWet[c] - Math.max(0, d) * drain * 1.5);
      if (dr > 0) {
        const soak = clamp((b.h[c] - b.b[c]) * 2, 0.12, 1);
        b.wet[c] = Math.min(1, b.wet[c] + dr * soak);
        b.tWet[c] = Math.min(1, b.tWet[c] + dr * 0.6);
        if (b.wet[c] >= 0.98 && soak > 0.5) b.q[c] = Math.min(0.12, b.q[c] + dr * 0.1);
      }
      if (b.q[c] > 0.002) b.water = true;
    }
    b.ver++;
  }

  /* ------------------------------ consulta ------------------------------ */
  /** altura do nó (i, j) da grade fina */
  node(i: number, j: number): number {
    const b = this.peek(i >> 5, j >> 5);
    return b ? b.h[(j & 31) * BN + (i & 31)] : this.base.height(i * CELL, j * CELL);
  }
  heightAt(x: number, z: number): number {
    const fx = x / CELL;
    const fz = z / CELL;
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const b = this.peek(i >> 5, j >> 5);
    const li = i & 31;
    const lj = j & 31;
    if (!b && li < 31 && lj < 31) return this.base.height(x, z);
    const tx = fx - i;
    const tz = fz - j;
    let a: number, c: number, d: number, e: number;
    if (b && li < 31 && lj < 31) {
      const k = lj * BN + li;
      a = b.h[k];
      c = b.h[k + 1];
      d = b.h[k + BN];
      e = b.h[k + BN + 1];
    } else {
      a = this.node(i, j);
      c = this.node(i + 1, j);
      d = this.node(i, j + 1);
      e = this.node(i + 1, j + 1);
    }
    const p = a + (c - a) * tx;
    return p + (d + (e - d) * tx - p) * tz;
  }
  /** água parada por cima do chão (m) */
  waterAt(x: number, z: number): number {
    const i = Math.round(x / CELL);
    const j = Math.round(z / CELL);
    const b = this.peek(i >> 5, j >> 5);
    return b ? b.q[(j & 31) * BN + (i & 31)] : 0;
  }
  /** composição no ponto; `top` = aterro solto por cima */
  soilAt(x: number, z: number, out: Soil & { top?: number; log?: number; q?: number }): void {
    const i = Math.round(x / CELL);
    const j = Math.round(z / CELL);
    const b = this.peek(i >> 5, j >> 5);
    if (!b) {
      this.base.soil(x, z, out);
      out.wet = clamp(out.wet - this.dryT + this.rainT * clamp(out.soft * 2, 0.12, 1), Math.min(out.wet, 0.1), 1);
      out.top = 0;
      out.log = 0;
      out.q = 0;
      return;
    }
    const c = (j & 31) * BN + (i & 31);
    out.wet = b.wet[c];
    out.firm = b.firm[c];
    out.soft = Math.max(0, b.h[c] - b.b[c]);
    out.sand = b.sand[c];
    out.grav = b.grav[c];
    out.veg = b.veg[c] / 255;
    out.top = b.top[c];
    out.log = b.log[c] / 255;
    out.q = b.q[c];
  }

  /** resistência e atrito da célula c (camada mole + aterro + tora) */
  private cellK(b: Block, c: number): number {
    const soft = b.h[c] - b.b[c] - b.top[c];
    let K = soft < 0.03 ? HARD_K * (0.35 + 0.65 * b.firm[c]) : softK(b.wet[c], b.firm[c], b.sand[c], b.grav[c]);
    const t = b.top[c];
    if (t > 0.01) {
      // aterro sem misturar: ajuda pouco (a roda fura e empurra para dentro do barro)
      const Kt = softK(b.tWet[c], 0.45, b.tSand[c], b.tGrav[c]);
      K += (Math.max(K, Kt) - K) * Math.min(1, t / 0.55) * (soft < 0.12 ? 1 : 0.3);
    }
    const L = b.log[c] / 255;
    return K + L * 7e6;
  }
  private cellMu(b: Block, c: number): number {
    const over = b.h[c] - b.b[c] - b.top[c] > 0.12;
    // aterro solto em cima de barro: a roda fura até o barro
    const t = Math.min(1, b.top[c] / (over ? 0.34 : 0.1)) * (over ? 0.45 : 1);
    const we = effWet(b.wet[c] + (b.tWet[c] - b.wet[c]) * t, b.sand[c] + (b.tSand[c] - b.sand[c]) * t, b.grav[c] + (b.tGrav[c] - b.grav[c]) * t);
    let mu = 0.78 - 0.62 * sm(we * 1.08);
    mu -= 0.1 * b.sand[c] * (1 - we);
    if (b.q[c] > 0.03) mu *= 0.85;
    const L = b.log[c] / 255;
    return mu + (0.5 - mu) * L * 0.85;
  }
  /** resistência média num disco (âncora de chão, pata do guindaste, medidor) */
  strength(x: number, z: number, r = 0.4): number {
    const s = this.S;
    let n = 0;
    let k = 0;
    for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
      const i = Math.round((x + dx) / CELL);
      const j = Math.round((z + dz) / CELL);
      const b = this.peek(i >> 5, j >> 5);
      if (b) k += this.cellK(b, (j & 31) * BN + (i & 31));
      else {
        this.soilAt(x + dx, z + dz, s);
        k += s.soft < 0.03 ? HARD_K * (0.35 + 0.65 * s.firm) : softK(s.wet, s.firm, s.sand, s.grav);
      }
      n++;
    }
    return k / n;
  }
  private S: Soil & { top?: number; log?: number; q?: number } = { wet: 0, firm: 1, soft: 0, sand: 0, grav: 0, veg: 0 };
  /**
   * MEDIDOR: 0 = prende, 1 = passa sobrando. F = peso por roda (N). `drive` = parte do peso nas rodas que puxam.
   * Compara o que o pneu traciona com o que o barro segura.
   */
  pass(x: number, z: number, F = 38000, w = 0.5, r = 0.52, drive = 0.42): number {
    const i = Math.round(x / CELL);
    const j = Math.round(z / CELL);
    const b = this.peek(i >> 5, j >> 5);
    let K: number;
    let mu: number;
    let soft: number;
    if (b) {
      const c = (j & 31) * BN + (i & 31);
      K = this.cellK(b, c);
      mu = this.cellMu(b, c);
      soft = b.h[c] - b.b[c];
    } else {
      const s = this.S;
      this.soilAt(x, z, s);
      soft = s.soft;
      K = soft < 0.03 ? HARD_K : softK(s.wet, s.firm, s.sand, s.grav);
      mu = 0.78 - 0.62 * sm(effWet(s.wet, s.sand, s.grav) * 1.08);
    }
    const zt = Math.min(sinkOf(F, K, w, r), soft + 0.05);
    const need = rrOf(zt, r);
    return clamp((mu * drive - need) / 0.16 + 0.5, 0, 1);
  }

  /* ------------------------------ roda ------------------------------ */
  /** altura média em volta, dos dois lados do sulco */
  private around(x: number, z: number, sx: number, sz: number, hw: number): number {
    const a = hw + 0.4;
    const b = hw + 0.75;
    return (this.heightAt(x + sx * a, z + sz * a) + this.heightAt(x - sx * a, z - sz * a) + this.heightAt(x + sx * b, z + sz * b) + this.heightAt(x - sx * b, z - sz * b)) / 4;
  }
  /**
   * Roda (ou rolete de esteira) apoiada em (x,z), rumo (fx,fz): afunda, abre sulco, empurra barro para o
   * lado, mistura o aterro e compacta. F em N; hw = meia-largura; hl = meio comprimento de apoio (esteira).
   */
  press(x: number, z: number, fx: number, fz: number, hw: number, hl: number, r: number, F: number, v: number, slip: number, dt: number, o: Contact): void {
    const sx = fz;
    const sz = -fx;
    const s = this.S;
    const bx = Math.floor(x / BS);
    const bz = Math.floor(z / BS);
    if (!this.peek(bx, bz)) {
      this.soilAt(x, z, s);
      // chão duro e ninguém patinando: não acorda bloco à toa
      if (s.soft < 0.03 && slip < 0.35 && (Math.abs(v) < 0.2 || !this.marks)) {
        o.y = this.heightAt(x, z);
        o.sink = o.want = o.water = 0;
        o.K = HARD_K;
        o.mu = 0.78 - 0.62 * sm(effWet(s.wet, s.sand, s.grav) * 1.08);
        o.rr = 0.016 + 0.012 * s.wet;
        o.wet = s.wet;
        return;
      }
    }
    const R = Math.max(hw, hl) + 0.13;
    const i0 = Math.ceil((x - R) / CELL);
    const i1 = Math.floor((x + R) / CELL);
    const j0 = Math.ceil((z - R) / CELL);
    const j1 = Math.floor((z + R) / CELL);
    let n = 0;
    let H = 0;
    let B = 0;
    let K = 0;
    let mu = 0;
    let W = 0;
    let Q = 0;
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const dx = i * CELL - x;
        const dz = j * CELL - z;
        if (Math.abs(dx * fx + dz * fz) > hl + 0.12 || Math.abs(dx * sx + dz * sz) > hw + 0.1) continue;
        const b = this.block(i >> 5, j >> 5);
        if (!b) continue;
        const c = (j & 31) * BN + (i & 31);
        H += b.h[c];
        B += b.b[c];
        K += this.cellK(b, c);
        mu += this.cellMu(b, c);
        W += effWet(b.wet[c], b.sand[c], b.grav[c]);
        Q += b.q[c];
        n++;
      }
    if (!n) {
      o.y = this.heightAt(x, z);
      o.sink = o.want = o.water = o.wet = 0;
      o.K = HARD_K;
      o.mu = 0.75;
      o.rr = 0.02;
      return;
    }
    H /= n;
    B /= n;
    K /= n;
    mu /= n;
    W /= n;
    Q /= n;
    const ref = this.around(x, z, sx, sz, hw);
    const zn = Math.max(0, ref - H);
    const w2 = hw * 2;
    // esteira: o peso se espalha no comprimento todo
    const zk = hl > 0.45 ? F / (K * w2 * hl * 2) : sinkOf(F, K, w2, r);
    const room = Math.max(0, H - B);
    const want = Math.max(0, Math.min(zk - zn, room));
    const av = Math.abs(v);
    let dh = want * Math.min(1, dt * (1.1 + 1.6 * av + 2.2 * slip));
    // patinando cava: muito no barro, quase nada no chão batido
    if (slip > 0.1) dh += Math.min(room, slip * dt * (0.02 + 0.22 * W) * (K > 5e6 ? 0.08 : 1));
    dh = Math.min(dh, room);
    const print = av > 0.2 && this.marks;
    const act = dh > 1e-5 || slip > 0.05 || print;
    if (act) {
      const soilWet = W > 0.35;
      const mixK = Math.min(1, dt * (0.12 * av + 0.9 * slip));
      const pack = dt * Math.min(1, F / 40000) * (0.25 + 0.9 * av) * (1 - W) * (slip > 0.5 ? 0 : 1);
      let vol = 0;
      let last: Block | null = null;
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const dx = i * CELL - x;
          const dz = j * CELL - z;
          const u = Math.abs(dx * fx + dz * fz);
          const l = Math.abs(dx * sx + dz * sz);
          if (u > hl + 0.12 || l > hw + 0.1) continue;
          const b = this.block(i >> 5, j >> 5);
          if (!b) continue;
          const c = (j & 31) * BN + (i & 31);
          // fundo do sulco fica plano: célula alta desce mais
          const d = clamp(dh + (b.h[c] - H) * Math.min(1, dt * 6 * (av + slip)) * (K > 5e6 ? 0.1 : 1), 0, Math.max(0, b.h[c] - b.b[c]));
          if (d > 0) {
            b.h[c] -= d;
            if (b.top[c] > 0) b.top[c] = Math.max(0, b.top[c] - d);
            vol += d * CA;
          }
          if (mixK > 0 && b.top[c] > 0.002) this.mixCell(b, c, b.top[c] * mixK);
          if (pack > 0) b.firm[c] = Math.min(1, b.firm[c] + (1 - b.firm[c]) * Math.min(0.5, pack));
          else if (slip > 0.5) b.firm[c] *= 1 - Math.min(0.5, dt * slip * 0.4 * W);
          if (print || slip > 0.1) {
            b.trk[c] = Math.min(255, b.trk[c] + 30);
            if (b.veg[c] > 0) b.veg[c] = Math.max(0, b.veg[c] - (dt * (40 + 300 * slip) * (F / 30000) + (K < 2e6 ? 6 : 0.4)));
          }
          if (b !== last) {
            this.touch(b, dh > 1e-4 && K < 6e6, dh > 1e-4 ? 1.2 : 0);
            last = b;
          }
        }
      // o que saiu do sulco sobe na beirada (barro) ou se compacta (terra seca)
      if (vol > 1e-6) {
        const out = vol * (soilWet ? 0.7 : 0.35);
        const back = slip > 0.4 ? 0.4 : 0;
        const e = hw + 0.27;
        const drop = (px: number, pz: number, V: number) => this.heap(px, pz, V, W);
        drop(x + sx * e, z + sz * e, (out * (1 - back)) / 2);
        drop(x - sx * e, z - sz * e, (out * (1 - back)) / 2);
        if (back) drop(x - fx * Math.sign(v || 1) * (hl + 0.4), z - fz * Math.sign(v || 1) * (hl + 0.4), out * back);
      }
    }
    o.y = H - dh;
    o.sink = zn + dh;
    o.want = Math.max(0, want - dh);
    o.mu = mu;
    o.K = K;
    o.wet = W;
    o.water = Q;
    o.rr = hl > 0.45 ? 0.05 + rrOf(Math.min(o.sink, zk), 0.9) : rrOf(Math.min(o.sink, zk + 0.02), r) + 0.012 * W + (Q > 0.05 ? Math.min(0.06, Q * 0.25) : 0);
  }
  /** desenha marca de pneu em chão firme (nível alto); a física não muda */
  marks = true;

  /** montinho em volta do sulco: leva o barro com a umidade dele */
  private heap(x: number, z: number, vol: number, wet: number): void {
    const i0 = Math.round(x / CELL);
    const j0 = Math.round(z / CELL);
    const d = vol / (CA * 5);
    for (const [di, dj, k] of HEAP) {
      const i = i0 + di;
      const j = j0 + dj;
      const b = this.block(i >> 5, j >> 5);
      if (!b) continue;
      const c = (j & 31) * BN + (i & 31);
      b.h[c] += d * k;
      b.veg[c] = Math.max(0, b.veg[c] - 4);
      if (wet > b.wet[c]) b.wet[c] += (wet - b.wet[c]) * Math.min(1, (d * k) / 0.15);
      b.ver++;
      if (b.hot < 1.2) b.hot = 1.2;
    }
  }

  /** passa `d` metros do aterro para dentro da camada mole */
  private mixCell(b: Block, c: number, d: number): void {
    d = Math.min(d, b.top[c]);
    const soft = Math.max(0, b.h[c] - b.b[c] - b.top[c]);
    const t = soft + d;
    if (t < 1e-5) return;
    const k = d / t;
    b.wet[c] += (b.tWet[c] - b.wet[c]) * k;
    b.sand[c] += (b.tSand[c] - b.sand[c]) * k;
    b.grav[c] += (b.tGrav[c] - b.grav[c]) * k;
    b.firm[c] += (0.35 - b.firm[c]) * k * 0.5;
    b.top[c] -= d;
  }

  /* ------------------------------ ferramentas ------------------------------ */
  private each(x: number, z: number, r: number, f: (b: Block, c: number, k: number) => void, keep = true, hot = 2.5): void {
    const i0 = Math.ceil((x - r) / CELL);
    const i1 = Math.floor((x + r) / CELL);
    const j0 = Math.ceil((z - r) / CELL);
    const j1 = Math.floor((z + r) / CELL);
    let last: Block | null = null;
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const dx = i * CELL - x;
        const dz = j * CELL - z;
        const d = Math.hypot(dx, dz) / r;
        if (d >= 1) continue;
        const b = this.block(i >> 5, j >> 5);
        if (!b) continue;
        f(b, (j & 31) * BN + (i & 31), 1 - d * d);
        if (b !== last) {
          this.touch(b, keep, hot);
          last = b;
        }
      }
  }
  /**
   * CAVAR: tira o que está acima de y num disco de raio r (no máximo `max` m³). Devolve o volume;
   * a composição fica em `out`. O fundo firme também sai, mais devagar.
   */
  dig(x: number, y: number, z: number, r: number, max: number): number {
    let vol = 0;
    let wet = 0;
    let sand = 0;
    let grav = 0;
    this.each(x, z, r, (b, c) => {
      const room = (max - vol) / CA;
      if (room <= 0) return;
      let d = b.h[c] - y;
      if (d <= 0) return;
      const soft = Math.max(0, b.h[c] - b.b[c]);
      if (d > soft) d = soft + (d - soft) * 0.6;
      d = Math.min(d, room, 0.35);
      const t = Math.min(d, b.top[c]);
      wet += (b.tWet[c] * t + b.wet[c] * (d - t)) * CA;
      sand += (b.tSand[c] * t + b.sand[c] * (d - t)) * CA;
      grav += (b.tGrav[c] * t + b.grav[c] * (d - t)) * CA;
      b.top[c] -= t;
      b.h[c] -= d;
      if (b.h[c] < b.b[c]) b.b[c] = b.h[c];
      b.veg[c] = 0;
      b.trk[c] = 0;
      if (b.log[c] && d > 0.05) b.log[c] = 0;
      vol += d * CA;
    });
    if (vol > 0) {
      this.out.wet = wet / vol;
      this.out.sand = sand / vol;
      this.out.grav = grav / vol;
    }
    return vol;
  }
  /** DESPEJAR: espalha `vol` m³ num disco de raio r; fica como aterro solto até alguém misturar ou passar por cima */
  pour(x: number, z: number, vol: number, r: number, m: Fill): void {
    let sum = 0;
    this.each(x, z, r, (_b, _c, k) => {
      sum += k;
    });
    if (sum <= 0) return;
    const u = vol / (sum * CA);
    this.each(x, z, r, (b, c, k) => {
      const d = u * k;
      const t = b.top[c] + d;
      if (t < 1e-6) return;
      const f = d / t;
      b.tWet[c] += (m.wet - b.tWet[c]) * f;
      b.tSand[c] += (m.sand - b.tSand[c]) * f;
      b.tGrav[c] += (m.grav - b.tGrav[c]) * f;
      b.top[c] = t;
      b.h[c] += d;
      // aterro empurra a água: a poça vira lama em volta
      if (b.q[c] > 0) {
        const s = Math.min(b.q[c], d * 0.8);
        b.q[c] -= s;
        b.tWet[c] = Math.min(1, b.tWet[c] + s * 0.8);
      }
      b.veg[c] = Math.max(0, b.veg[c] - d * 1500);
      b.trk[c] = 0;
    });
  }
  /** MISTURAR (caçamba, grade, enxada): k 0..1 por chamada */
  stir(x: number, z: number, r: number, k: number): void {
    // média da camada mole no disco + aterro que entra
    let n = 0;
    let W = 0;
    let S = 0;
    let G = 0;
    this.each(x, z, r, (b, c) => {
      this.mixCell(b, c, b.top[c] * k);
      W += b.wet[c];
      S += b.sand[c];
      G += b.grav[c];
      n++;
    });
    if (!n) return;
    W /= n;
    S /= n;
    G /= n;
    this.each(x, z, r, (b, c) => {
      if (b.h[c] - b.b[c] < 0.03) return;
      b.wet[c] += (W - b.wet[c]) * k * 0.6;
      b.sand[c] += (S - b.sand[c]) * k * 0.6;
      b.grav[c] += (G - b.grav[c]) * k * 0.6;
    });
  }
  /** COMPACTAR (costas da caçamba, rolo): barro encharcado não compacta, só esparrama */
  tamp(x: number, z: number, r: number, k: number): void {
    this.each(x, z, r, (b, c, e) => {
      const we = effWet(b.wet[c], b.sand[c], b.grav[c]);
      this.mixCell(b, c, b.top[c] * k * 0.35);
      const p = k * e * (1 - we);
      b.firm[c] += (1 - b.firm[c]) * p;
      const d = Math.min(Math.max(0, b.h[c] - b.b[c]), p * 0.03);
      b.h[c] -= d;
      b.top[c] = Math.max(0, b.top[c] - d);
    });
  }
  /** deita uma tora de (x0,z0) a (x1,z1), raio r: vira piso (esteira de toras) */
  layLog(x0: number, z0: number, x1: number, z1: number, r = 0.2): void {
    const L = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.ceil(L / 0.2));
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      const z = z0 + ((z1 - z0) * i) / n;
      this.each(x, z, r + 0.16, (b, c) => {
        if (b.log[c] < 230) {
          b.log[c] = 230;
          b.h[c] += r * 0.7;
          b.top[c] = 0;
        }
      });
    }
  }
  /** MOLHAR (pipa, mangueira, vazamento): vol em m³ */
  soak(x: number, z: number, vol: number, r: number): void {
    const d = vol / (Math.PI * r * r * 0.5);
    this.each(x, z, r, (b, c, k) => {
      const soft = Math.max(0.05, b.h[c] - b.b[c]);
      const take = Math.min((1 - b.wet[c]) * soft * 0.4, d * k);
      b.wet[c] += take / (soft * 0.4);
      const rest = d * k - take;
      if (rest > 0) {
        b.q[c] += rest;
        b.water = true;
      }
    });
  }
  /** SECAR (soprador, fogo, cal) */
  dry(x: number, z: number, r: number, k: number): void {
    this.each(x, z, r, (b, c, e) => {
      b.wet[c] = Math.max(0.08, b.wet[c] - k * e);
      b.q[c] = Math.max(0, b.q[c] - k * e * 0.3);
    });
  }

  /* ------------------------------ tempo ------------------------------ */
  /**
   * Passo fixo do chão. `foci` = onde há gente ou veículo: só ali o chão se mexe (raio 26 m).
   * O resto dorme e, ao acordar, recebe de uma vez o sol e a chuva que perdeu.
   */
  step(dt: number, foci: ArrayLike<number>): void {
    this.dryT += (dt * this.sun * (1 - this.rain)) / this.drySecs;
    this.rainT += (dt * this.rain) / (this.drySecs * 0.45);
    this.fastT += dt;
    if (this.fastT < 0.1) return;
    const h = this.fastT;
    this.fastT = 0;
    this.tick++;
    this.slowT += h;
    const slow = this.slowT >= 0.5;
    for (let n = 0; n < this.live.length; n++) {
      const b = this.live[n];
      const cx = (b.bx + 0.5) * BS;
      const cz = (b.bz + 0.5) * BS;
      let near = false;
      for (let i = 0; i + 1 < foci.length; i += 2) {
        const dx = foci[i] - cx;
        const dz = foci[i + 1] - cz;
        if (dx * dx + dz * dz < 676) {
          near = true;
          break;
        }
      }
      if (!near) continue;
      b.used = this.tick;
      if (slow) this.weather(b);
      if (b.hot > 0) {
        b.hot -= h;
        this.relax(b, h);
      }
      if (slow && (b.water || b.hot > 0)) this.flow(b, this.slowT);
    }
    if (slow) this.slowT = 0;
    if (this.live.length > this.cap && this.tick % 20 === 0) this.trim();
  }
  /** pula tempo (esperar secar, dormir): sun/rain 0..1 e quantos segundos de jogo */
  skip(secs: number): void {
    this.dryT += (secs * this.sun * (1 - this.rain)) / this.drySecs;
    this.rainT += (secs * this.rain) / (this.drySecs * 0.45);
    for (const b of this.live) {
      this.weather(b);
      for (let k = 0; k < 6; k++) this.flow(b, 1.5);
    }
  }
  /** blocos só com marca de pneu voltam para a base quando ninguém está perto */
  private trim(): void {
    let over = this.live.length - Math.floor(this.cap * 0.85);
    const old = this.live.filter((b) => !b.keep && this.tick - b.used > 60).sort((a, b) => a.used - b.used);
    for (const b of old) {
      if (over-- <= 0) break;
      this.grid[b.bz * this.nbx + b.bx] = null;
      this.live.splice(this.live.indexOf(b), 1);
      b.ver = -1;
      }
  }
  /** diferença máxima entre células vizinhas antes de escorrer */
  private repose(b: Block, c: number): number {
    if (b.log[c]) return 0.6;
    const t = b.top[c] > 0.03;
    const we = t ? effWet(b.tWet[c], b.tSand[c], b.tGrav[c]) : effWet(b.wet[c], b.sand[c], b.grav[c]);
    const f = t ? 0.25 : b.firm[c];
    return CELL * (we > 0.55 ? 1.1 - (we - 0.55) * 1.75 : 0.78 + 1.5 * f * (1 - (t ? b.tSand[c] : b.sand[c])));
  }
  private relax(b: Block, dt: number): void {
    const k = Math.min(0.24, dt * 1.8);
    let moved = false;
    const ox = b.bx * BN;
    const oz = b.bz * BN;
    for (let j = 0; j < BN; j++)
      for (let i = 0; i < BN; i++) {
        const c = j * BN + i;
        const m = this.repose(b, c);
        for (let e = 0; e < 2; e++) {
          // vizinho +x / +z (o outro lado é tratado quando for a vez dele)
          let nb: Block | null = b;
          let nc = e ? c + BN : c + 1;
          if (e ? j === BN - 1 : i === BN - 1) {
            const ni = ox + i + (e ? 0 : 1);
            const nj = oz + j + (e ? 1 : 0);
            nb = this.peek(ni >> 5, nj >> 5);
            if (!nb) continue;
            nc = (nj & 31) * BN + (ni & 31);
          }
          const d = b.h[c] - nb.h[nc];
          const lim = d > 0 ? m : this.repose(nb, nc);
          const over = Math.abs(d) - lim;
          if (over <= 0.004) continue;
          moved = true;
          const s = over * k;
          if (d > 0) this.slide(b, c, nb, nc, s);
          else this.slide(nb, nc, b, c, s);
          if (nb !== b) {
            nb.ver++;
            if (nb.hot < 0.6) nb.hot = 0.6;
          }
        }
      }
    if (moved) {
      b.ver++;
      if (b.hot < 0.5) b.hot = 0.5;
      }
  }
  private slide(a: Block, i: number, b: Block, j: number, d: number): void {
    d = Math.min(d, a.h[i] - a.b[i] + 0.02);
    if (d <= 0) return;
    const t = Math.min(d, a.top[i]);
    const s = d - t;
    a.h[i] -= d;
    a.top[i] -= t;
    if (a.h[i] < a.b[i]) a.b[i] = a.h[i];
    if (t > 0) {
      const T = b.top[j] + t;
      const k = t / T;
      b.tWet[j] += (a.tWet[i] - b.tWet[j]) * k;
      b.tSand[j] += (a.tSand[i] - b.tSand[j]) * k;
      b.tGrav[j] += (a.tGrav[i] - b.tGrav[j]) * k;
      b.top[j] = T;
    }
    if (s > 0) {
      const T = Math.max(0, b.h[j] - b.b[j] - b.top[j]) + s;
      const k = s / T;
      b.wet[j] += (a.wet[i] - b.wet[j]) * k;
      b.sand[j] += (a.sand[i] - b.sand[j]) * k;
      b.grav[j] += (a.grav[i] - b.grav[j]) * k;
      b.firm[j] += (a.firm[i] - b.firm[j]) * k;
    }
    b.h[j] += d;
    if (d > 0.004) b.veg[j] = Math.max(0, b.veg[j] - 12);
  }
  /**
   * Água: corre para o vizinho mais baixo; o barro mais alto que uma vala perto solta água nela
   * (é assim que abrir uma vala seca o atoleiro).
   */
  private flow(b: Block, dt: number): void {
    const ox = b.bx * BN;
    const oz = b.bz * BN;
    let any = false;
    let ch = false;
    for (let j = 0; j < BN; j++)
      for (let i = 0; i < BN; i++) {
        const c = j * BN + i;
        // escoamento de dentro do barro: procura fundo a 0,75–1,5 m
        const soft = b.h[c] - b.b[c];
        if (soft > 0.05 && b.wet[c] > 0.3 && (i + j) % 2 === 0) {
          let lo = 1e9;
          let lb: Block | null = null;
          let lc = 0;
          for (const [di, dj] of SEEP) {
            const ni = ox + i + di;
            const nj = oz + j + dj;
            const nb = this.peek(ni >> 5, nj >> 5);
            const nc = (nj & 31) * BN + (ni & 31);
            const y = nb ? nb.h[nc] + nb.q[nc] : this.base.height(ni * CELL, nj * CELL);
            if (y < lo) {
              lo = y;
              lb = nb;
              lc = nc;
            }
          }
          const drop = b.h[c] - lo;
          if (drop > 0.18) {
            const out = Math.min(b.wet[c] - 0.3, dt * 0.028 * Math.min(1.2, drop) * (1 + b.sand[c] + 2 * b.grav[c]));
            if (out > 0) {
              // a célula vizinha (xadrez) solta junto
              b.wet[c] -= out;
              if (i + 1 < BN && b.wet[c + 1] > 0.3) b.wet[c + 1] = Math.max(0.3, b.wet[c + 1] - out);
              if (lb) {
                lb.q[lc] += out * soft * 0.22;
                lb.water = true;
              }
              ch = true;
            }
          }
        }
        const q = b.q[c];
        if (q < 0.001) {
          if (q) b.q[c] = 0;
          continue;
        }
        any = true;
        const lv = b.h[c] + q;
        let best = 0;
        let bb: Block | null = null;
        let bc = 0;
        for (let e = 0; e < 4; e++) {
          const ni = ox + i + (e === 0 ? 1 : e === 1 ? -1 : 0);
          const nj = oz + j + (e === 2 ? 1 : e === 3 ? -1 : 0);
          const nb = this.peek(ni >> 5, nj >> 5);
          const nc = (nj & 31) * BN + (ni & 31);
          const y = nb ? nb.h[nc] + nb.q[nc] : this.base.height(ni * CELL, nj * CELL);
          if (lv - y > best) {
            best = lv - y;
            bb = nb;
            bc = nc;
          }
        }
        if (best > 0.004) {
          const m = Math.min(q, best * 0.42);
          b.q[c] -= m;
          if (bb) {
            bb.q[bc] += m;
            bb.water = true;
            if (bb !== b) bb.ver++;
          }
          ch = true;
        }
        // infiltra: encharca o que está embaixo
        if (b.wet[c] < 1) {
          const s = Math.min(b.q[c], dt * 0.006);
          b.q[c] -= s;
          b.wet[c] = Math.min(1, b.wet[c] + s * 5);
          ch = true;
        }
      }
    b.water = any;
    if (ch) {
      b.ver++;
      }
  }

  /* ------------------------------ save e rede ------------------------------ */
  /** estado compacto (meia resolução: 0,5 m) dos blocos mexidos de verdade */
  save(max = 90): string {
    const L = this.live.filter((b) => b.keep).slice(-max);
    const u = new Uint8Array(12 + L.length * (4 + 256 * 9));
    const dv = new DataView(u.buffer);
    dv.setFloat32(0, this.dryT);
    dv.setFloat32(4, this.rainT);
    dv.setUint32(8, L.length);
    let p = 12;
    for (const b of L) {
      this.weather(b);
      dv.setUint16(p, b.bx);
      dv.setUint16(p + 2, b.bz);
      p += 4;
      for (let j = 0; j < BN; j += 2)
        for (let i = 0; i < BN; i += 2) {
          const c = j * BN + i;
          const x = (b.bx * BN + i) * CELL;
          const z = (b.bz * BN + j) * CELL;
          const a = (f: Float32Array) => (f[c] + f[c + 1] + f[c + BN] + f[c + BN + 1]) / 4;
          dv.setInt16(p, clamp(Math.round((a(b.h) - this.base.height(x + 0.125, z + 0.125)) * 200), -32767, 32767));
          u[p + 2] = clamp(Math.round((a(b.h) - a(b.b)) * 100), 0, 255);
          u[p + 3] = Math.round(a(b.wet) * 255);
          u[p + 4] = Math.round(a(b.firm) * 255);
          u[p + 5] = (Math.round(a(b.sand) * 15) << 4) | Math.round(a(b.grav) * 15);
          u[p + 6] = clamp(Math.round(a(b.top) * 200), 0, 255);
          u[p + 7] = (Math.round(a(b.tSand) * 15) << 4) | Math.round(a(b.tGrav) * 15);
          u[p + 8] = (b.log[c] ? 128 : 0) | (b.veg[c] >> 1);
          p += 9;
        }
    }
    let s = '';
    for (let k = 0; k < u.length; k += 8192) s += String.fromCharCode(...u.subarray(k, k + 8192));
    return btoa(s);
  }
  load(s: string): void {
    let u: Uint8Array;
    try {
      const bin = atob(s);
      u = new Uint8Array(bin.length);
      for (let k = 0; k < u.length; k++) u[k] = bin.charCodeAt(k);
    } catch {
      return;
    }
    if (u.length < 12) return;
    const dv = new DataView(u.buffer);
    this.dryT = dv.getFloat32(0);
    this.rainT = dv.getFloat32(4);
    const n = dv.getUint32(8);
    let p = 12;
    for (let k = 0; k < n && p + 4 + 256 * 9 <= u.length; k++) {
      const b = this.block(dv.getUint16(p), dv.getUint16(p + 2));
      p += 4;
      if (!b) {
        p += 256 * 9;
        continue;
      }
      for (let j = 0; j < BN; j += 2)
        for (let i = 0; i < BN; i += 2) {
          const dh = dv.getInt16(p) / 200;
          for (let e = 0; e < 4; e++) {
            const c = (j + (e >> 1)) * BN + i + (e & 1);
            b.h[c] = this.base.height((b.bx * BN + i + (e & 1)) * CELL, (b.bz * BN + j + (e >> 1)) * CELL) + dh;
            b.b[c] = b.h[c] - u[p + 2] / 100;
            b.wet[c] = u[p + 3] / 255;
            b.firm[c] = u[p + 4] / 255;
            b.sand[c] = (u[p + 5] >> 4) / 15;
            b.grav[c] = (u[p + 5] & 15) / 15;
            b.top[c] = u[p + 6] / 200;
            b.tSand[c] = (u[p + 7] >> 4) / 15;
            b.tGrav[c] = (u[p + 7] & 15) / 15;
            b.tWet[c] = 0.12;
            b.log[c] = u[p + 8] & 128 ? 230 : 0;
            b.veg[c] = (u[p + 8] & 127) << 1;
          }
          p += 9;
        }
      b.keep = true;
      b.dryT = this.dryT;
      b.rainT = this.rainT;
      this.touch(b, true, 0.6);
    }
  }
}
/** resistência ao rolamento (fração do peso) com o pneu afundado z */
export const rrOf = (z: number, r: number) => 0.016 + (0.85 * z) / (2 * r);

const HEAP: [number, number, number][] = [[0, 0, 1.6], [1, 0, 0.85], [-1, 0, 0.85], [0, 1, 0.85], [0, -1, 0.85]];
const SEEP: [number, number][] = [[3, 0], [-3, 0], [0, 3], [0, -3], [6, 0], [-6, 0], [0, 6], [0, -6]];
