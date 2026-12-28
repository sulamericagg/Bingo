/* ============================================================
 *  VÔLEI BLOOP — física da bola (sem THREE, sem DOM: roda no jogo, no teste e nos bots).
 *
 *  Unidades SI. Quadra: x −4,5..4,5 · z −9..9 · rede em z = 0. Time 0 joga em z > 0, time 1 em z < 0.
 *  Forças: gravidade, arrasto quadrático, efeito Magnus (giro × velocidade) e "flutuação" do saque sem giro.
 *  Colisões: chão (quica com atrito e giro), rede (pano mole), fita de cima (a bola pode passar raspando),
 *  postes e placas em volta. Passo fixo H: a mesma tacada dá a mesma trajetória em todos os aparelhos.
 * ============================================================ */

export const H = 1 / 120;
export const COURT_X = 4.5;
export const COURT_Z = 9;
export const NET_TOP = 2.05;
export const NET_BOT = 1.12;
/** meia largura do pano da rede e posição dos postes */
export const NET_HALF = 4.75;
export const POST_X = 5.35;
/** limite do espaço livre (placas em volta) */
export const WALL_X = 9.2;
export const WALL_Z = 14.2;
export const G = 9.81;

/** diferenças pequenas entre as bolas (data.ts) */
export interface BallSpec {
  /** raio visível e de colisão (m) */
  r: number;
  /** arrasto (1/m) */
  drag: number;
  /** Magnus */
  magnus: number;
  /** quique 0..1 */
  bounce: number;
  /** gravidade relativa */
  grav: number;
  /** flutuação do saque sem giro */
  float: number;
}
export const STD_BALL: BallSpec = { r: 0.15, drag: 0.034, magnus: 0.0062, bounce: 0.62, grav: 1, float: 1 };

export interface FloorPhys {
  /** multiplica o quique */
  bounce: number;
  /** atrito no quique (0..1) */
  grip: number;
}
export const STD_FLOOR: FloorPhys = { bounce: 1, grip: 0.4 };

export interface BallState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** giro (rad/s) */
  wx: number;
  wy: number;
  wz: number;
  /** tempo de voo desde o último toque (s) e fase da flutuação */
  t: number;
  ph: number;
  /** força da flutuação desta tacada (0 = nenhuma) */
  fl: number;
}
export const newBall = (): BallState => ({ x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, t: 0, ph: 0, fl: 0 });
export function copyBall(a: BallState, o: BallState): BallState {
  o.x = a.x;
  o.y = a.y;
  o.z = a.z;
  o.vx = a.vx;
  o.vy = a.vy;
  o.vz = a.vz;
  o.wx = a.wx;
  o.wy = a.wy;
  o.wz = a.wz;
  o.t = a.t;
  o.ph = a.ph;
  o.fl = a.fl;
  return o;
}

export const HIT_FLOOR = 1;
export const HIT_NET = 2;
export const HIT_TAPE = 4;
export const HIT_WALL = 8;
export const HIT_POST = 16;
/** cruzou o plano da rede por fora das antenas ou por baixo */
export const CROSS_BAD = 32;
/** cruzou por cima, dentro */
export const CROSS_OK = 64;

/** um passo de H segundos; devolve as marcas de colisão */
export function stepBall(b: BallState, s: BallSpec, f: FloorPhys): number {
  let hit = 0;
  const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
  const kd = s.drag * sp;
  const m = s.magnus;
  let ax = -kd * b.vx + m * (b.wy * b.vz - b.wz * b.vy);
  const ay = -G * s.grav - kd * b.vy + m * (b.wz * b.vx - b.wx * b.vz);
  const az = -kd * b.vz + m * (b.wx * b.vy - b.wy * b.vx);
  if (b.fl > 0 && sp > 4) {
    // bola sem giro "dança" para os lados (saque flutuante)
    ax += Math.sin(b.t * 5.1 + b.ph) * Math.sin(b.t * 2.3 + b.ph * 1.7) * 5.5 * b.fl * s.float;
  }
  b.vx += ax * H;
  b.vy += ay * H;
  b.vz += az * H;
  const pz = b.z;
  b.x += b.vx * H;
  b.y += b.vy * H;
  b.z += b.vz * H;
  b.t += H;
  const wd = 1 - 0.25 * H;
  b.wx *= wd;
  b.wy *= wd;
  b.wz *= wd;

  // ---- rede ----
  const r = s.r;
  if (Math.abs(b.x) < NET_HALF + r && Math.abs(b.z) < r + 0.02) {
    if (b.y > NET_TOP - 0.02) {
      // fita: cilindro fino em y = NET_TOP
      const dy = b.y - NET_TOP;
      const d = Math.sqrt(dy * dy + b.z * b.z);
      if (d < r + 0.02 && d > 1e-5) {
        const ny = dy / d;
        const nz = b.z / d;
        const vn = b.vy * ny + b.vz * nz;
        if (vn < 0) {
          const e = 0.35;
          b.vy -= (1 + e) * vn * ny;
          b.vz -= (1 + e) * vn * nz;
          b.vz *= 0.86;
          b.vx *= 0.9;
          b.fl = 0;
          hit |= HIT_TAPE;
        }
        b.y = NET_TOP + ny * (r + 0.021);
        b.z = nz * (r + 0.021);
      }
    } else if (b.y > NET_BOT - r * 0.5) {
      // pano: segura a bola, que escorrega para baixo do mesmo lado
      const side = pz >= 0 ? 1 : -1;
      if (b.vz * side < 0) {
        const v = Math.abs(b.vz);
        b.vz = side * Math.min(1.6, v * 0.12 + 0.15);
        b.vx *= 0.45;
        b.vy *= 0.5;
        b.wx *= 0.3;
        b.wy *= 0.3;
        b.wz *= 0.3;
        b.fl = 0;
        hit |= HIT_NET;
      }
      b.z = side * (r + 0.021);
    }
  }
  // passou direto num passo só (bola muito rápida): trata como batida no pano
  if (pz * b.z < 0) {
    const k = pz / (pz - b.z);
    const yy = b.y - b.vy * H * (1 - k);
    const xx = b.x - b.vx * H * (1 - k);
    if (Math.abs(xx) < NET_HALF && yy > NET_BOT && yy < NET_TOP) {
      const side = pz > 0 ? 1 : -1;
      b.z = side * (r + 0.021);
      b.vz = side * 0.6;
      b.vx *= 0.45;
      b.vy *= 0.5;
      b.fl = 0;
      hit |= HIT_NET;
    } else hit |= Math.abs(xx) > COURT_X + r || yy <= NET_BOT ? CROSS_BAD : CROSS_OK;
  }
  // ---- postes ----
  for (let i = -1; i <= 1; i += 2) {
    if (b.y > NET_TOP + 0.15) break;
    const dx = b.x - POST_X * i;
    const d2 = dx * dx + b.z * b.z;
    const rr = r + 0.07;
    if (d2 < rr * rr && d2 > 1e-8) {
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const nz = b.z / d;
      const vn = b.vx * nx + b.vz * nz;
      if (vn < 0) {
        b.vx -= 1.6 * vn * nx;
        b.vz -= 1.6 * vn * nz;
        hit |= HIT_POST;
      }
      b.x = POST_X * i + nx * rr;
      b.z = nz * rr;
    }
  }
  // ---- placas em volta (baixas: a bola alta passa por cima e volta da arquibancada) ----
  if (Math.abs(b.x) > WALL_X - r) {
    b.x = Math.sign(b.x) * (WALL_X - r);
    b.vx *= -0.45;
    hit |= HIT_WALL;
  }
  if (Math.abs(b.z) > WALL_Z - r) {
    b.z = Math.sign(b.z) * (WALL_Z - r);
    b.vz *= -0.45;
    hit |= HIT_WALL;
  }
  // ---- chão ----
  if (b.y < r) {
    b.y = r;
    if (b.vy < 0) {
      const e = s.bounce * f.bounce;
      const vn = -b.vy;
      b.vy = vn > 0.7 ? vn * e : 0;
      // atrito: a velocidade do ponto de contato puxa a bola e troca giro por velocidade
      const cx = b.vx + b.wz * r;
      const cz = b.vz - b.wx * r;
      const mu = f.grip * Math.min(1, vn / 3 + 0.05);
      b.vx -= cx * mu * 0.45;
      b.vz -= cz * mu * 0.45;
      b.wz -= (cx * mu * 0.9) / r;
      b.wx += (cz * mu * 0.9) / r;
      if (b.vy === 0) {
        // rolando: para aos poucos
        const k = 1 - (0.6 + f.grip * 2.2) * H;
        b.vx *= k;
        b.vz *= k;
        b.wx = b.vz / r;
        b.wz = -b.vx / r;
        b.wy *= 0.98;
      }
      b.fl = 0;
      hit |= HIT_FLOOR;
    }
  }
  return hit;
}

/* ------------------------------ previsão ------------------------------ */
const MAXN = 900;
/** Voo previsto até o 1º quique: amostras a cada H·2 (tempo da BOLA). Reaproveitado, nada aloca por quadro. */
export class Flight {
  readonly px = new Float32Array(MAXN);
  readonly py = new Float32Array(MAXN);
  readonly pz = new Float32Array(MAXN);
  n = 0;
  /** onde e quando cai (tempo da bola) */
  lx = 0;
  lz = 0;
  lt = 0;
  /** tocou a rede no caminho? cruzou errado (por fora/baixo)? */
  net = false;
  bad = false;
  readonly dt = H * 2;
  private b = newBall();
  run(from: BallState, s: BallSpec, f: FloorPhys): this {
    const b = copyBall(from, this.b);
    this.n = 0;
    this.net = this.bad = false;
    for (let i = 0; i < MAXN; i++) {
      this.px[i] = b.x;
      this.py[i] = b.y;
      this.pz[i] = b.z;
      this.n = i + 1;
      const h = stepBall(b, s, f) | stepBall(b, s, f);
      if (h & (HIT_NET | HIT_TAPE)) this.net = true;
      if (h & CROSS_BAD) this.bad = true;
      if (h & HIT_FLOOR) break;
    }
    this.lx = b.x;
    this.lz = b.z;
    this.lt = this.n * this.dt;
    return this;
  }
  /** índice da ÚLTIMA vez que a bola desce por esta altura (−1 = nunca) */
  descend(y: number, from = 0): number {
    for (let i = this.n - 2; i >= from; i--) if (this.py[i] >= y && this.py[i + 1] < y) return i;
    return -1;
  }
  idx(t: number): number {
    return Math.max(0, Math.min(this.n - 1, Math.round(t / this.dt)));
  }
}

/* ------------------------------ tacadas ------------------------------ */
const _b = newBall();
/** simula da tacada até descer na altura `ty`; devolve o erro no alvo */
function trace(b: BallState, s: BallSpec, ty: number, tz0: number, out: { x: number; z: number; t: number; netY: number }): void {
  copyBall(b, _b);
  out.netY = 99;
  const f = STD_FLOOR;
  let py = _b.y;
  for (let i = 0; i < 1200; i++) {
    const pz = _b.z;
    // sem colisão com a rede: queremos a curva pura
    const y0 = _b.y;
    const x0 = _b.x;
    stepFree(_b, s);
    if (pz * _b.z < 0) out.netY = _b.y;
    if (_b.vy < 0 && _b.y <= ty && py > ty) {
      const k = (y0 - ty) / Math.max(1e-6, y0 - _b.y);
      out.x = x0 + (_b.x - x0) * k;
      out.z = pz + (_b.z - pz) * k;
      out.t = (i + k) * H;
      return;
    }
    py = _b.y;
    if (_b.y < -3) break;
  }
  out.x = _b.x;
  out.z = _b.z;
  out.t = 3;
  void f;
  void tz0;
}
function stepFree(b: BallState, s: BallSpec): void {
  const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
  const kd = s.drag * sp;
  const m = s.magnus;
  const ax = -kd * b.vx + m * (b.wy * b.vz - b.wz * b.vy);
  const ay = -G * s.grav - kd * b.vy + m * (b.wz * b.vx - b.wx * b.vz);
  const az = -kd * b.vz + m * (b.wx * b.vy - b.wy * b.vx);
  b.vx += ax * H;
  b.vy += ay * H;
  b.vz += az * H;
  b.x += b.vx * H;
  b.y += b.vy * H;
  b.z += b.vz * H;
  b.t += H;
  const wd = 1 - 0.25 * H;
  b.wx *= wd;
  b.wy *= wd;
  b.wz *= wd;
}
const _o = { x: 0, z: 0, t: 0, netY: 0 };

/** arco até (tx,ty,tz) com altura máxima `apex` (corrige arrasto e giro por tentativa) */
export function lob(b: BallState, s: BallSpec, tx: number, ty: number, tz: number, apex: number): void {
  const g = G * s.grav;
  let up = Math.max(b.y + 0.35, ty + 0.35, apex);
  let ax = tx;
  let az = tz;
  for (let it = 0; it < 5; it++) {
    const vy = Math.sqrt(2 * g * (up - b.y)) * (1 + s.drag * (up - b.y) * 0.5);
    const T = vy / g + Math.sqrt((2 * Math.max(0.05, up - ty)) / g);
    b.vy = vy;
    b.vx = (ax - b.x) / T;
    b.vz = (az - b.z) / T;
    trace(b, s, ty, tz, _o);
    const ex = tx - _o.x;
    const ez = tz - _o.z;
    if (ex * ex + ez * ez < 0.0009) break;
    ax += ex;
    az += ez;
  }
  void up;
  up = 0;
}

/**
 * Tacada rasante (cortada, saque forte): acha o ângulo para cair em (tx, 0, tz) com a velocidade pedida.
 * Se a reta bate na rede, levanta o ângulo até passar com `clear` de folga (se `clear` < 0, deixa bater).
 * Devolve a altura ao cruzar a rede.
 */
export function drive(b: BallState, s: BallSpec, tx: number, tz: number, speed: number, clear: number): number {
  const dx0 = tx - b.x;
  const dz0 = tz - b.z;
  const D = Math.hypot(dx0, dz0) || 1e-4;
  let ux = dx0 / D;
  let uz = dz0 / D;
  let lo = -1.15;
  let hi = 0.9;
  // alcance cresce com o ângulo (na faixa baixa): busca binária
  for (let i = 0; i < 16; i++) {
    const a = (lo + hi) / 2;
    b.vy = Math.sin(a) * speed;
    b.vx = ux * Math.cos(a) * speed;
    b.vz = uz * Math.cos(a) * speed;
    trace(b, s, s.r, tz, _o);
    const d = (_o.x - b.x) * ux + (_o.z - b.z) * uz;
    if (d < D) lo = a;
    else hi = a;
  }
  // corrige a curva lateral do giro
  const side = (_o.x - b.x) * -uz + (_o.z - b.z) * ux;
  const c = Math.atan2(-side, D);
  const cx = ux * Math.cos(c) - uz * Math.sin(c);
  uz = ux * Math.sin(c) + uz * Math.cos(c);
  ux = cx;
  let a = (lo + hi) / 2;
  for (let i = 0; i < 40; i++) {
    b.vy = Math.sin(a) * speed;
    b.vx = ux * Math.cos(a) * speed;
    b.vz = uz * Math.cos(a) * speed;
    trace(b, s, s.r, tz, _o);
    if (clear < 0 || _o.netY > NET_TOP + s.r + clear || _o.netY === 99) break;
    a += 0.02;
  }
  return _o.netY;
}
/** onde esta tacada cairia (sem rede) — mira do jogador */
export function landing(b: BallState, s: BallSpec): { x: number; z: number; t: number; netY: number } {
  trace(b, s, s.r, 0, _o);
  return _o;
}
