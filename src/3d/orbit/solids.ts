/* ============================================================
 *  CÂMERA COMUM — o que a câmera não atravessa. Formas simples (caixa girada, cilindro em pé, bola),
 *  chão por altura e, em mundo de blocos, a própria grade. Tudo responde a mesma pergunta:
 *  "a que distância está o sólido mais perto deste ponto?" (negativo = dentro). Com isso a câmera anda
 *  como uma BOLA, não como um raio. Sem three e sem DOM: roda em teste.
 *
 *  Quatro papéis:
 *    parede (padrão)  tapa a visão: a câmera chega para a frente dela;
 *    fino             poste, tronco, placa: a câmera só desvia se for encostar nele (passar na frente da imagem
 *                     não puxa a câmera);
 *    folha (leaf)     copa e moita que somem com nearFade: desvia se der, mas pode atravessar sem pular;
 *    own              o próprio veículo: a câmera gira por fora dele.
 * ============================================================ */

export interface Solid {
  /** 0 caixa, 1 cilindro em pé, 2 bola */
  k: 0 | 1 | 2;
  x: number;
  y: number;
  z: number;
  /** caixa: meias medidas (lado, altura, comprimento); cilindro: raio e meia altura; bola: raio */
  hx: number;
  hy: number;
  hz: number;
  /** seno e cosseno do rumo e da inclinação (caixa) */
  sy: number;
  cy: number;
  sp: number;
  cp: number;
  /** alcance em planta (busca) */
  R: number;
  thin: boolean;
  leaf: boolean;
}

const mk = (): Solid => ({ k: 0, x: 0, y: 0, z: 0, hx: 0, hy: 0, hz: 0, sy: 0, cy: 1, sp: 0, cp: 1, R: 0, thin: false, leaf: false });

/** caixa de centro (x,y,z), meias medidas, rumo (0 = +z) e inclinação (rotation.x com ordem YXZ) */
export function setBox(o: Solid, x: number, y: number, z: number, hx: number, hy: number, hz: number, yaw = 0, pitch = 0, thin = false): Solid {
  o.k = 0;
  o.x = x;
  o.y = y;
  o.z = z;
  o.hx = hx;
  o.hy = hy;
  o.hz = hz;
  o.sy = Math.sin(yaw);
  o.cy = Math.cos(yaw);
  o.sp = Math.sin(pitch);
  o.cp = Math.cos(pitch);
  o.R = Math.hypot(hx, hz + hy * Math.abs(o.sp));
  o.thin = thin;
  o.leaf = false;
  return o;
}
/** cilindro em pé: do y0 ao y1 */
export function setCyl(o: Solid, x: number, z: number, r: number, y0: number, y1: number, thin = r < 0.5): Solid {
  o.k = 1;
  o.x = x;
  o.y = (y0 + y1) / 2;
  o.z = z;
  o.hx = o.R = r;
  o.hy = (y1 - y0) / 2;
  o.thin = thin;
  o.leaf = false;
  return o;
}
export function setBall(o: Solid, x: number, y: number, z: number, r: number, leaf = false): Solid {
  o.k = 2;
  o.x = x;
  o.y = y;
  o.z = z;
  o.hx = o.R = r;
  o.thin = o.leaf = leaf;
  return o;
}

/** distância do ponto à superfície do sólido (negativa dentro) */
export function solidDist(o: Solid, x: number, y: number, z: number): number {
  const dx = x - o.x;
  const dy = y - o.y;
  const dz = z - o.z;
  if (o.k === 2) return Math.sqrt(dx * dx + dy * dy + dz * dz) - o.hx;
  let a: number;
  let b: number;
  let c = -1e9;
  if (o.k === 1) {
    a = Math.sqrt(dx * dx + dz * dz) - o.hx;
    b = Math.abs(dy) - o.hy;
  } else {
    const lz = dx * o.sy + dz * o.cy;
    a = Math.abs(dx * o.cy - dz * o.sy) - o.hx;
    b = Math.abs(dy * o.cp + lz * o.sp) - o.hy;
    c = Math.abs(lz * o.cp - dy * o.sp) - o.hz;
  }
  const m = Math.max(a, b, c);
  if (m <= 0) return m;
  const p = a > 0 ? a : 0;
  const q = b > 0 ? b : 0;
  const s = c > 0 ? c : 0;
  return Math.sqrt(p * p + q * q + s * s);
}

const CELL = 16;
const key = (i: number, j: number): number => (i + 32768) * 65536 + (j + 32768);

export class CamWorld {
  /** altura do chão em (x,z); `y` = altura de quem pergunta (gruta, viaduto, telhado). Água funda: devolva a linha d'água */
  ground: ((x: number, z: number, y: number) => number) | null = null;
  /** distância num mundo de blocos (blockDist) ou qualquer outro sólido do jogo */
  extra: ((x: number, y: number, z: number, r: number) => number) | null = null;
  /** sólidos que o jogo sorteia por perto a cada quadro (árvore da mata, trânsito): chame box/cyl/ball aqui dentro */
  fill: ((w: CamWorld, x: number, z: number, R: number) => void) | null = null;
  /** o próprio veículo (mude os números no lugar a cada quadro, com setBox) */
  readonly own: Solid[] = [];
  private fixed = new Map<number, Solid[]>();
  private wide: Solid[] = [];
  private pool: Solid[] = [];
  private used = 0;
  private filling = false;
  /** os que estão perto neste quadro */
  readonly near: Solid[] = [];
  readonly thin: Solid[] = [];
  nNear = 0;
  nThin = 0;
  /** ponto medido e resposta (x, y, z, r, distância): vetor fixo para não gerar lixo por quadro */
  readonly q = new Float64Array(5);

  /** fora do `fill`: sólido parado, guardado para sempre (até clear). Dentro: só deste quadro */
  box(x: number, y: number, z: number, hx: number, hy: number, hz: number, yaw = 0, pitch = 0, thin = false): Solid {
    return this.put(setBox(this.next(), x, y, z, hx, hy, hz, yaw, pitch, thin));
  }
  cyl(x: number, z: number, r: number, y0: number, y1: number, thin = r < 0.5): Solid {
    return this.put(setCyl(this.next(), x, z, r, y0, y1, thin));
  }
  ball(x: number, y: number, z: number, r: number): Solid {
    return this.put(setBall(this.next(), x, y, z, r));
  }
  /** copa ou moita que some com nearFade */
  leaf(x: number, y: number, z: number, r: number): Solid {
    return this.put(setBall(this.next(), x, y, z, r, true));
  }
  /** cria n caixas do próprio veículo (preencha com setBox a cada quadro) */
  rig(n: number): Solid[] {
    while (this.own.length < n) this.own.push(mk());
    this.own.length = n;
    return this.own;
  }
  clear(): void {
    this.fixed.clear();
    this.wide.length = this.near.length = this.thin.length = this.nNear = this.nThin = 0;
  }
  private found(o: Solid): void {
    if (o.thin) this.thin[this.nThin++] = o;
    else this.near[this.nNear++] = o;
  }
  private next(): Solid {
    if (!this.filling) return mk();
    return this.pool[this.used] ?? (this.pool[this.used] = mk());
  }
  private put(o: Solid): Solid {
    if (this.filling) {
      this.used++;
      this.found(o);
      return o;
    }
    if (o.R > CELL) {
      this.wide.push(o);
      return o;
    }
    const k = key(Math.floor(o.x / CELL), Math.floor(o.z / CELL));
    const c = this.fixed.get(k);
    if (c) c.push(o);
    else this.fixed.set(k, [o]);
    return o;
  }
  private pick(c: Solid[], x: number, z: number, R: number): void {
    for (let i = 0; i < c.length; i++) {
      const o = c[i];
      const q = R + o.R;
      if ((o.x - x) * (o.x - x) + (o.z - z) * (o.z - z) < q * q) this.found(o);
    }
  }
  /** junta o que está a até R de (x,z) (uma vez por quadro) */
  gather(x: number, z: number, R: number): void {
    this.nNear = this.nThin = this.used = 0;
    if (this.fixed.size) {
      const i1 = Math.floor((x + R) / CELL) + 1;
      const j1 = Math.floor((z + R) / CELL) + 1;
      for (let j = Math.floor((z - R) / CELL) - 1; j <= j1; j++)
        for (let i = Math.floor((x - R) / CELL) - 1; i <= i1; i++) {
          const c = this.fixed.get(key(i, j));
          if (c) this.pick(c, x, z, R);
        }
    }
    this.pick(this.wide, x, z, R);
    if (this.fill) {
      this.filling = true;
      this.fill(this, x, z, R);
      this.filling = false;
    }
  }
  /** distância até parede/chão (sem os finos e sem o próprio veículo). `r` = folga que interessa */
  dist(x: number, y: number, z: number, r: number): number {
    const q = this.q;
    q[0] = x;
    q[1] = y;
    q[2] = z;
    q[3] = r;
    this.measure();
    return q[4];
  }
  /** o mesmo, com o ponto já em `q` */
  measure(): void {
    const v = this.q;
    const x = v[0];
    const y = v[1];
    const z = v[2];
    let d = 1e9;
    const g = this.ground;
    // encosta: a distância de verdade é menor que a diferença de altura
    if (g) d = (y - g(x, z, y)) * 0.75;
    const n = this.near;
    const m = this.nNear;
    for (let i = 0; i < m; i++) {
      const q = solidDist(n[i], x, y, z);
      if (q < d) d = q;
    }
    if (this.extra) {
      const q = this.extra(x, y, z, v[3]);
      if (q < d) d = q;
    }
    v[4] = d;
  }
  /** a bola de raio r cabe aqui? (chão medido em volta, para barranco em pé; conta os finos) */
  free(x: number, y: number, z: number, r: number, thin = true): boolean {
    const g = this.ground;
    if (g) {
      if (y - g(x, z, y) < r) return false;
      const q = r * 0.8;
      if (y - g(x + q, z, y) < r * 0.6 || y - g(x - q, z, y) < r * 0.6 || y - g(x, z + q, y) < r * 0.6 || y - g(x, z - q, y) < r * 0.6) return false;
    }
    for (let i = 0; i < this.nNear; i++) if (solidDist(this.near[i], x, y, z) < r) return false;
    if (thin) for (let i = 0; i < this.nThin; i++) if (!this.thin[i].leaf && solidDist(this.thin[i], x, y, z) < r) return false;
    return !this.extra || this.extra(x, y, z, r) >= r;
  }
}

/** mundo de blocos: distância até o bloco cheio mais perto (até 1 bloco de distância) */
export function blockDist(solid: (x: number, y: number, z: number) => boolean, cell = 1): (x: number, y: number, z: number) => number {
  return (x, y, z) => {
    const i = Math.floor(x / cell);
    const j = Math.floor(y / cell);
    const k = Math.floor(z / cell);
    if (solid((i + 0.5) * cell, (j + 0.5) * cell, (k + 0.5) * cell)) return -0.05;
    let best = cell * cell;
    for (let b = -1; b <= 1; b++)
      for (let c = -1; c <= 1; c++)
        for (let a = -1; a <= 1; a++) {
          if (!a && !b && !c) continue;
          const dx = a < 0 ? x - i * cell : a > 0 ? (i + 1) * cell - x : 0;
          const dy = b < 0 ? y - j * cell : b > 0 ? (j + 1) * cell - y : 0;
          const dz = c < 0 ? z - k * cell : c > 0 ? (k + 1) * cell - z : 0;
          const d = dx * dx + dy * dy + dz * dz;
          if (d < best && solid((i + a + 0.5) * cell, (j + b + 0.5) * cell, (k + c + 0.5) * cell)) best = d;
        }
    return Math.sqrt(best);
  };
}

/**
 * Chão caro (ruído, projeção na estrada): guarda as alturas numa grade em volta de quem pergunta e interpola.
 * Só calcula cada ponto uma vez. `clear()` se o terreno mudou.
 */
export function cachedGround(fn: (x: number, z: number) => number, cell = 1): ((x: number, z: number) => number) & { clear(): void } {
  const N = 128;
  const h = new Float32Array(N * N);
  const ki = new Int32Array(N * N).fill(0x7fffffff);
  const kj = new Int32Array(N * N);
  const at = (i: number, j: number): number => {
    const k = (i & (N - 1)) + (j & (N - 1)) * N;
    if (ki[k] !== i || kj[k] !== j) {
      ki[k] = i;
      kj[k] = j;
      h[k] = fn(i * cell, j * cell);
    }
    return h[k];
  };
  const f = (x: number, z: number): number => {
    const u = x / cell;
    const v = z / cell;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const a = u - i;
    const b = v - j;
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
  return Object.assign(f, { clear: () => void ki.fill(0x7fffffff) });
}
