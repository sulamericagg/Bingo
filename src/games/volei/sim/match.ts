/* ============================================================
 *  VÔLEI BLOOP — a partida (regras, jogadores, toques). Sem THREE e sem DOM.
 *
 *  Passo fixo de 1/60 s (`step`). A bola anda em H (ball.ts) com `ballTime` (0,74 fácil … 1 difícil):
 *  a trajetória é a mesma, só o relógio dela muda — é o "tempo de reação justo".
 *  Quem joga: 'human' (criança, deste ou de outro aparelho) ou 'bot' (Ajudante / time adversário).
 *  Quadro de time: `d` = distância da rede (0..9), `x` = direita de quem olha para a rede.
 *
 *  DETERMINÍSTICA: mesma semente + mesmos comandos (`ins`) por passo = mesma partida em todo aparelho.
 *  Nada aqui usa sorteio do sistema nem relógio. É isso que o online usa (lockstep.ts); `hash()` compara e
 *  `snapshot()/restore()` corrige um aparelho que se afastou.
 * ============================================================ */
import { FpController } from '../../../3d/fpkit/controller';
import { fpTuning } from '../../../3d/fpkit/tuning';
import type { FpCollider } from '../../../3d/fpkit/collide';
import {
  type BallSpec, type BallState, copyBall, COURT_X, COURT_Z, CROSS_BAD, CROSS_OK, drive, Flight, type FloorPhys, H, HIT_FLOOR, HIT_NET, HIT_POST, HIT_TAPE, HIT_WALL, landing, lob, NET_TOP, newBall, STD_BALL, STD_FLOOR, stepBall,
} from './ball';

export type Team = 0 | 1;
export type TouchKind = 'bump' | 'set' | 'spike' | 'tip' | 'block' | 'dive' | 'serve';
export type ServeKind = 'under' | 'over' | 'jump';
export type Phase = 'pre' | 'serve' | 'rally' | 'point' | 'end';
export type Ctl = 'human' | 'bot';
/** animação que o desenho mostra (athlete.ts) */
export type Anim = 'none' | 'bump' | 'set' | 'spike' | 'tip' | 'block' | 'dive' | 'serveHold' | 'serveUnder' | 'serveOver' | 'toss' | 'joy' | 'sad' | 'armed';

/** comandos de um quadro (mundo: +x direita da tela não importa; já convertidos) */
export interface PIn {
  mx: number;
  mz: number;
  /** bordas de subida */
  jump: boolean;
  act: boolean;
  set: boolean;
  block: boolean;
  dive: boolean;
  /** botão de ação seguro (carga da cortada / força do saque) */
  hold: boolean;
  /** mira no quadro do time: x direita +, d: fundo + / curta − */
  ax: number;
  ad: number;
  /** saque escolhido: 0 não mudou · 1 por baixo · 2 por cima · 3 viagem */
  sk: number;
}
export const newIn = (): PIn => ({ mx: 0, mz: 0, jump: false, act: false, set: false, block: false, dive: false, hold: false, ax: 0, ad: 0, sk: 0 });

export interface Assist {
  /** raio de alcance multiplicado */
  reach: number;
  /** janela (s) entre apertar e a bola chegar */
  win: number;
  /** dá passinhos sozinho até a bola quando ela cai a menos disto (m) */
  magnet: number;
  /** toca sozinho (fraco) se a bola chega e a criança não apertou: qualidade do toque (0 = não ajuda) */
  auto: number;
  /** corre e pula sozinho na hora certa quando a cortada foi armada */
  autoJump: boolean;
  /** erro da mira (m) com qualidade 0 */
  err: number;
  /** saque nunca sai errado por força */
  safeServe: boolean;
  /** força da cortada dos robôs contra time com criança */
  soft: number;
}
export interface DiffDef {
  ballTime: number;
  assist: Assist;
}
export const DIFFS: DiffDef[] = [
  { ballTime: 0.72, assist: { reach: 1.35, win: 1.1, magnet: 2.6, auto: 0.45, autoJump: true, err: 1.1, safeServe: true, soft: 0.74 } },
  { ballTime: 0.78, assist: { reach: 1.28, win: 0.95, magnet: 2.4, auto: 0.28, autoJump: true, err: 1.7, safeServe: false, soft: 0.86 } },
  { ballTime: 0.97, assist: { reach: 1, win: 0.42, magnet: 0, auto: 0, autoJump: false, err: 2.3, safeServe: false, soft: 1 } },
];

export interface PStats {
  atk: number;
  ace: number;
  blk: number;
  dig: number;
  perf: number;
  pts: number;
  tch: number;
}
export interface PlayerDef {
  id: string;
  team: Team;
  name: string;
  num: number;
  ctl: Ctl;
  /** habilidade do robô 0..1 (humano: usado só no saque automático) */
  lvl: number;
  /** bônus permanentes do treino (0..1) */
  bonus?: { speed: number; jump: number; power: number };
}
export class Pl {
  readonly b: FpController;
  yaw: number;
  anim: Anim = 'none';
  /** tempo na animação */
  at = 0;
  /** toque armado */
  arm: 'none' | 'smart' | 'set' | 'spike' | 'block' = 'none';
  armT = 0;
  armLeft = 0;
  charge = 0;
  /** mergulho */
  diveT = -1;
  dvx = 0;
  dvz = 0;
  role = 0;
  readonly stats: PStats = { atk: 0, ace: 0, blk: 0, dig: 0, perf: 0, pts: 0, tch: 0 };
  /** passo para o robô (bot.ts) */
  mem = { react: 0, tx: 0, tz: 0, jumpAt: -1, next: 0, miss: 0, read: -1, free: 0, ox: 0, oz: 0 };
  /** posição no passo anterior (o desenho interpola entre passos: 90/120 Hz lisos) */
  px = 0;
  py = 0;
  pz = 0;
  pyaw = 0;
  ax = 0;
  ad = 0;
  constructor(
    readonly def: PlayerDef,
    readonly i: number,
    col: FpCollider,
    sp: number,
  ) {
    const bo = def.bonus;
    this.b = new FpController(
      fpTuning('survival', {
        speed: sp * (1 + (bo?.speed ?? 0) * 0.14),
        // arranca e para na hora (nada de patinar)
        accel: 26,
        decel: 38,
        gravity: 15.5,
        jumpV: 5.35 * (1 + (bo?.jump ?? 0) * 0.1),
        airControl: 0.12,
        radius: 0.3,
        pushRadius: 0.62,
        pushK: 0.35,
      }),
      col,
    );
    this.yaw = def.team === 0 ? 0 : Math.PI;
  }
  get x(): number {
    return this.b.x;
  }
  get y(): number {
    return this.b.y;
  }
  get z(): number {
    return this.b.z;
  }
  get team(): Team {
    return this.def.team;
  }
  get air(): boolean {
    return !this.b.grounded;
  }
  get side(): 1 | -1 {
    return this.def.team === 0 ? 1 : -1;
  }
  /** pode ser comandado agora */
  get free(): boolean {
    return this.diveT < 0;
  }
}

export type Ev =
  | { k: 'touch'; p: number; kind: TouchKind; q: number; pow: number; seq: number }
  | { k: 'floor'; x: number; z: number; v: number; first: boolean }
  | { k: 'net'; tape: boolean; v: number; x: number; y: number }
  | { k: 'wall' }
  | { k: 'jump'; p: number }
  | { k: 'dive'; p: number }
  | { k: 'whistle'; why: 'serve' | 'point' | 'end' }
  | { k: 'point'; team: Team; why: PointWhy; by: number }
  | { k: 'set'; team: Team }
  | { k: 'end'; team: Team }
  | { k: 'phase'; p: Phase }
  | { k: 'swing'; p: number };
export type PointWhy = 'ace' | 'kill' | 'block' | 'out' | 'net' | 'miss' | 'fault';

export interface MatchOpts {
  players: PlayerDef[];
  /** pontos para fechar o set (vantagem de 2, teto +4) */
  to: number;
  /** sets para vencer */
  sets: number;
  diff: 0 | 1 | 2;
  ball?: BallSpec;
  floor?: FloorPhys;
  seed?: number;
  first?: Team;
  /** treino: sem placar, quem chama põe a bola em jogo */
  drill?: boolean;
}

/** posições iniciais por tamanho de time (x direita, d distância da rede). Índice 0 = quem saca */
export const FORM: Record<number, [number, number][]> = {
  1: [[0, 5.2]],
  2: [[2.1, 5], [-2.1, 5]],
  3: [[2.5, 6], [0, 2.2], [-2.5, 6]],
  4: [[2.6, 6.3], [2.4, 2.4], [-2.4, 2.4], [-2.6, 6.3]],
  5: [[2.8, 6.8], [2.4, 2.4], [-2.4, 2.4], [-2.8, 6.8], [0, 5.8]],
  6: [[3, 6.6], [3, 2.3], [0, 2], [-3, 2.3], [-3, 6.6], [0, 7.4]],
};
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const DT = 1 / 60;
/** altura (acima dos pés) ideal de cada toque */
export const H_BUMP = 0.82;
export const H_SET = 1.72;
export const H_SPIKE = 1.92;

export class Match {
  readonly pl: Pl[] = [];
  readonly teams: [Pl[], Pl[]] = [[], []];
  /** time com gente jogando (não só robô) */
  private kids: [boolean, boolean] = [false, false];
  readonly ball: BallState = newBall();
  readonly spec: BallSpec;
  readonly floor: FloorPhys;
  readonly diff: DiffDef;
  readonly flight = new Flight();
  /** tempo da bola desde o cálculo do voo */
  ft = 0;
  /** índices do voo nas alturas úteis (manchete, toque, ataque) */
  iBump = -1;
  iSet = -1;
  iAtk = -1;
  phase: Phase = 'pre';
  pt = 0;
  score: [number, number] = [0, 0];
  sets: [number, number] = [0, 0];
  /** time que saca e rotação de cada time */
  srvTeam: Team = 0;
  rot: [number, number] = [0, 0];
  touches = 0;
  lastTeam: Team | -1 = -1;
  lastP = -1;
  lastKind: TouchKind = 'serve';
  lastPow = 0;
  /** nº da tacada (cresce a cada toque; a rede usa para casar toques) */
  seq = 0;
  /** saque: tipo escolhido, força 0..1, estágio */
  srv = { kind: 'under' as ServeKind, pow: 0, up: 1, hold: false, stage: 'aim' as 'aim' | 'swing' | 'toss', t: 0, q: 0 };
  winner: Team | -1 = -1;
  lastPoint: { team: Team; why: PointWhy; by: number } | null = null;
  events: Ev[] = [];
  time = 0;
  rally = 0;
  /** estatística para testes */
  stat = { rallies: 0, touches: 0, serves: 0, servesIn: 0, longest: 0, nan: 0, time: 0 };
  readonly ins: PIn[] = [];
  readonly drill: boolean;
  /** quem decide os robôs (bot.ts instala) */
  botThink: ((m: Match, p: Pl, inp: PIn) => void) | null = null;
  /** treino: chamado quando a bola toca o chão pela 1ª vez */
  onFloor: ((x: number, z: number) => void) | null = null;
  /** dono provisório da bola em cada time */
  owner: [number, number] = [-1, -1];
  private acc = 0;
  private bad = false;
  private dead = false;
  private seed: number;
  /** a bola está na mão de alguém (saque) */
  held = -1;
  serveWait = 0;

  constructor(readonly o: MatchOpts) {
    this.spec = o.ball ?? STD_BALL;
    this.floor = o.floor ?? STD_FLOOR;
    this.diff = DIFFS[o.diff];
    this.drill = !!o.drill;
    this.seed = (o.seed ?? 12345) | 0 || 1;
    this.srvTeam = o.first ?? 0;
    o.players.forEach((d, i) => {
      const n = o.players.filter((q) => q.team === d.team).length;
      // quadra igual para todos: time pequeno corre um pouco mais
      const sp = n <= 1 ? 5.9 : n === 2 ? 5.4 : n === 3 ? 5 : 4.7;
      const p = new Pl(d, i, this.collider(d.team), sp);
      p.role = this.teams[d.team].length;
      this.pl.push(p);
      this.teams[d.team].push(p);
      if (d.ctl !== 'bot') this.kids[d.team] = true;
      this.ins.push(newIn());
    });
    if (!this.drill) this.toPre();
    else this.formation(true);
  }
  rnd(): number {
    this.seed = Math.imul(this.seed ^ (this.seed >>> 15), 2246822519) + 0x6d2b79f5;
    let t = this.seed | 0;
    t = Math.imul(t ^ (t >>> 13), 3266489917);
    return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
  }
  private gauss(): number {
    return (this.rnd() + this.rnd() + this.rnd() - 1.5) * 0.9;
  }
  /** cada time na sua metade; zona livre em volta; ninguém atravessa a rede */
  private collider(team: Team): FpCollider {
    const s = team === 0 ? 1 : -1;
    return {
      sweep: (_x, _z, tx, tz, _r, o) => {
        o.x = clamp(tx, -8.4, 8.4);
        const d = clamp(tz * s, 0.34, 13.4);
        o.z = d * s;
        o.hitX = Math.abs(o.x - tx) > 1e-4;
        o.hitZ = Math.abs(o.z - tz) > 1e-4;
      },
    };
  }

  /* ------------------------------ posições ------------------------------ */
  /** vaga da formação do jogador agora (com rotação) */
  slot(p: Pl): [number, number] {
    const T = this.teams[p.team];
    const f = FORM[T.length] ?? FORM[6];
    const k = (p.role - this.rot[p.team] + T.length * 8) % T.length;
    return f[k];
  }
  server(): Pl {
    const T = this.teams[this.srvTeam];
    return T[this.rot[this.srvTeam] % T.length];
  }
  isFront(p: Pl): boolean {
    return this.slot(p)[1] < 4 || this.teams[p.team].length <= 2;
  }
  private formation(snap: boolean): void {
    for (const p of this.pl) {
      let [x, d] = this.slot(p);
      if (!this.drill && p === this.server()) {
        x = 1.4;
        d = 9.75;
      }
      p.mem.tx = x * p.side;
      p.mem.tz = d * p.side;
      if (snap) {
        p.b.place(p.mem.tx, p.mem.tz, 0);
        p.yaw = p.team === 0 ? 0 : Math.PI;
      }
    }
  }
  private setPhase(ph: Phase): void {
    this.phase = ph;
    this.pt = 0;
    this.events.push({ k: 'phase', p: ph });
  }
  toPre(snap = true): void {
    this.formation(snap && this.rally === 0);
    this.setPhase('pre');
    this.held = this.server().i;
    this.touches = 0;
    this.lastTeam = -1;
    this.lastP = -1;
    this.bad = this.dead = false;
    this.owner[0] = this.owner[1] = -1;
    this.srv.stage = 'aim';
    this.srv.pow = 0;
    this.srv.up = 1;
    this.srv.hold = false;
    this.srv.t = 0;
    for (const p of this.pl) {
      p.arm = 'none';
      p.charge = 0;
      if (p.anim === 'joy' || p.anim === 'sad') p.anim = 'none';
    }
    this.flight.n = 0;
    this.iBump = this.iSet = this.iAtk = -1;
  }

  /* ------------------------------ laço ------------------------------ */
  step(dt: number): void {
    this.acc += Math.min(0.1, dt);
    while (this.acc >= DT) {
      this.acc -= DT;
      this.tick();
    }
  }
  /** fração do próximo passo já passada (0..1) — o desenho interpola com ela */
  get alpha(): number {
    return this.acc / DT;
  }
  /** bola no passo anterior */
  readonly prev = { x: 0, y: 0, z: 0 };
  /** nº do passo (relógio da simulação) */
  frame = 0;
  tick(): void {
    this.frame++;
    this.time += DT;
    this.prev.x = this.ball.x;
    this.prev.y = this.ball.y;
    this.prev.z = this.ball.z;
    for (const p of this.pl) {
      p.px = p.b.x;
      p.py = p.b.y;
      p.pz = p.b.z;
      p.pyaw = p.yaw;
    }
    this.pt += DT;
    this.stat.time += DT;
    for (const p of this.pl) this.player(p, this.ins[p.i]);
    // colegas não se atravessam
    for (let a = 0; a < this.pl.length; a++)
      for (let b = a + 1; b < this.pl.length; b++) {
        const A = this.pl[a];
        const B = this.pl[b];
        if (A.team !== B.team || A.air || B.air) continue;
        A.b.pushAway(B.x, B.z);
        B.b.pushAway(A.x, A.z);
      }
    if (this.phase === 'pre') {
      this.holdBall();
      if (this.pt > (this.rally === 0 ? 1.6 : 1.5)) {
        this.setPhase('serve');
        this.events.push({ k: 'whistle', why: 'serve' });
        this.serveWait = 0;
      }
    } else if (this.phase === 'serve') this.serveTick();
    else if (this.phase === 'rally') this.ballTick(true);
    else if (this.phase === 'point') {
      this.ballTick(false);
      if (this.pt > 2.4) this.afterPoint();
    } else if (this.phase === 'end') this.ballTick(false);
    // bordas valem por um passo só (o desenho pode dar 0, 1 ou 2 passos por quadro)
    for (const i of this.ins) {
      i.jump = i.act = i.set = i.block = i.dive = false;
      i.sk = 0;
    }
  }
  private ballAcc = 0;
  private ballTick(live: boolean): void {
    this.ballAcc += DT * this.diff.ballTime;
    while (this.ballAcc >= H) {
      this.ballAcc -= H;
      const b = this.ball;
      if (this.held >= 0) {
        this.holdBall();
        continue;
      }
      const v0 = Math.hypot(b.vx, b.vy, b.vz);
      const fall = -b.vy;
      const hit = stepBall(b, this.spec, this.floor);
      this.ft += H;
      if (!(b.x === b.x && b.y === b.y && b.z === b.z && b.vx === b.vx)) {
        // nunca deve acontecer; se acontecer, volta para o meio e conta (teste)
        this.stat.nan++;
        Object.assign(b, newBall());
      }
      if (hit) {
        if (hit & (HIT_NET | HIT_TAPE)) {
          if (v0 > 1.2) this.events.push({ k: 'net', tape: !!(hit & HIT_TAPE), v: v0, x: b.x, y: b.y });
          if (v0 > 1.2 && live) this.replan();
        }
        if (hit & CROSS_BAD) this.bad = true;
        if (hit & CROSS_OK) this.bad = false;
        if (hit & (HIT_WALL | HIT_POST) && v0 > 2) this.events.push({ k: 'wall' });
        if (hit & HIT_FLOOR && (v0 > 1 || !this.dead)) {
          // rolando não conta como quique
          if (fall > 0.8 || !this.dead) this.events.push({ k: 'floor', x: b.x, z: b.z, v: v0, first: !this.dead });
          if (live && !this.dead) {
            this.dead = true;
            this.onFloor?.(b.x, b.z);
            if (!this.drill) this.judge(b.x, b.z);
          }
        }
      }
      if (live && !this.dead) for (const p of this.pl) if (this.contact(p)) break;
      if (this.phase === 'rally' && !live) return;
    }
  }
  /** de onde o voo previsto saiu (vai na foto do estado) */
  private origin = newBall();
  /** recalcula o voo previsto */
  replan(): void {
    copyBall(this.ball, this.origin);
    this.flight.run(this.ball, this.spec, this.floor);
    this.ft = 0;
    this.iBump = this.flight.descend(H_BUMP);
    this.iSet = this.flight.descend(H_SET);
    this.iAtk = this.flight.descend(2.66);
  }
  /** segundos REAIS até a amostra i do voo */
  eta(i: number): number {
    return (i * this.flight.dt - this.ft) / this.diff.ballTime;
  }
  /** segundos reais até cair e fração do voo já feita (marcador do chão) */
  landEta(): number {
    return this.eta(this.flight.n);
  }

  /* ------------------------------ jogador ------------------------------ */
  private setAnim(p: Pl, a: Anim): void {
    p.anim = a;
    p.at = 0;
  }
  private player(p: Pl, inp: PIn): void {
    p.at += DT;
    const c = p.b;
    if (p.def.ctl === 'bot') {
      inp.mx = inp.mz = 0;
      inp.jump = inp.act = inp.set = inp.block = inp.dive = inp.hold = false;
      this.botThink?.(this, p, inp);
    }
    p.ax = inp.ax;
    p.ad = inp.ad;
    // mergulho: corpo lançado, depois levanta
    if (p.diveT >= 0) {
      p.diveT += DT;
      const k = p.diveT < 0.36 ? 1 : Math.max(0, 1 - (p.diveT - 0.36) / 0.2);
      c.vx = p.dvx * k;
      c.vz = p.dvz * k;
      c.move(DT);
      if (p.diveT > 1.0) {
        p.diveT = -1;
        this.setAnim(p, 'none');
      }
      return;
    }
    let mx = inp.mx;
    let mz = inp.mz;
    const serving = this.held === p.i && (this.phase === 'pre' || this.phase === 'serve');
    if (serving) {
      if (this.phase === 'pre') {
        // vai buscar o lugar do saque sozinho
        const dx = p.mem.tx - p.x;
        const dz = p.mem.tz - p.z;
        const d = Math.hypot(dx, dz);
        const sp = Math.min(1, d / 0.3);
        mx = d > 0.05 ? (dx / d) * sp : 0;
        mz = d > 0.05 ? (dz / d) * sp : 0;
        if (d > 2.5) {
          mx *= 1.8;
          mz *= 1.8;
        }
      } else if (this.srv.stage !== 'aim') mx = mz = 0;
      else {
        // andar na linha do saque só de lado
        mz = 0;
        if (Math.abs(p.x + mx * 0.2) > 4.1) mx = 0;
        mx *= 0.6;
        if (inp.hold) mx = 0;
      }
    } else if (this.phase === 'pre' && p.def.ctl === 'human' && !mx && !mz) {
      // entre pontos volta para a posição se a criança não estiver andando
      const dx = p.mem.tx - p.x;
      const dz = p.mem.tz - p.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.15) {
        mx = (dx / d) * Math.min(1, d);
        mz = (dz / d) * Math.min(1, d);
      }
    }
    if (p.def.ctl === 'human' && !serving) [mx, mz] = this.assist(p, mx, mz);
    // o FpController anda em (direita, frente) de um yaw; aqui yaw 0 = −z é a frente
    c.steer(DT, mx, -mz, 0);
    if (inp.jump && !serving && c.grounded) {
      c.jump();
      this.events.push({ k: 'jump', p: p.i });
    }
    c.move(DT);
    // virar: na hora, para onde anda; perto da bola, para a bola
    const spd = Math.hypot(c.vx, c.vz);
    let want = p.yaw;
    const b = this.ball;
    const toBall = Math.atan2(-(b.x - p.x), -(b.z - p.z));
    const home = p.team === 0 ? 0 : Math.PI;
    if (serving) want = home;
    else if (p.air || p.arm !== 'none') want = this.phase === 'rally' && !p.air ? toBall : lerpA(home, toBall, 0.25);
    else if (spd > 1.1) want = Math.atan2(-c.vx, -c.vz);
    else if (this.phase === 'rally') want = lerpA(home, toBall, 0.6);
    else want = home;
    p.yaw += Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * Math.min(1, DT * 20);

    if (serving) return;
    // ---- botões ----
    if (this.phase !== 'rally') {
      p.arm = 'none';
      this.animEnd(p);
      return;
    }
    const W = p.def.ctl === 'bot' ? 0.5 : this.diff.assist.win;
    if (inp.dive && !p.air) {
      this.dive(p, mx, mz);
      return;
    }
    if (inp.block) {
      if (!p.air) {
        c.jump();
        this.events.push({ k: 'jump', p: p.i });
      }
      p.arm = 'block';
      p.armT = 0;
      p.armLeft = 0.62;
      this.setAnim(p, 'block');
    } else if (inp.act) {
      p.armT = 0;
      p.charge = 0;
      if (p.air) {
        p.arm = 'spike';
        p.armLeft = 0.7;
      } else if (this.diff.assist.autoJump && p.def.ctl === 'human' && this.attackSpot(p)) {
        // cortada armada do chão: o Bloop corre e pula na hora certa
        p.arm = 'spike';
        p.armLeft = 2;
      } else {
        p.arm = 'smart';
        p.armLeft = W;
        this.setAnim(p, 'armed');
      }
      if (p.arm === 'spike') this.setAnim(p, 'spike');
    } else if (inp.set) {
      p.armT = 0;
      p.arm = 'set';
      p.armLeft = W;
      this.setAnim(p, 'armed');
    }
    if (p.arm !== 'none') {
      p.armT += DT;
      p.armLeft -= DT;
      if (p.arm === 'spike') {
        if (inp.hold || p.def.ctl === 'bot') p.charge = Math.min(1, p.charge + DT / 0.42);
        p.at = Math.min(p.at, 0.3); // braço armado atrás até o contato
        // apertou cedo: espera a bola descer (não perde o comando no caminho)
        if (!p.air && p.def.ctl === 'human' && this.attackSpot(p)) p.armLeft = Math.max(p.armLeft, 0.3);
        if (!p.air && p.armT > 0.1 && !this.attackSpot(p)) {
          // a bola passou da altura de cortar: vira passe em vez de assistir a bola cair
          if (p.def.ctl === 'human' && this.canTouch(p)) {
            p.arm = 'smart';
            p.armLeft = W;
            this.setAnim(p, 'armed');
          } else p.armLeft = 0;
        }
      }
      if (p.armLeft <= 0) {
        if (p.arm !== 'smart' && p.arm !== 'set') this.events.push({ k: 'swing', p: p.i });
        p.arm = 'none';
        if (p.anim === 'armed') this.setAnim(p, 'none');
        else if (p.anim === 'spike') p.at = 0.31;
      }
    }
    this.animEnd(p);
  }
  private animEnd(p: Pl): void {
    const L = ANIM_LEN[p.anim];
    if (L && p.at > L) this.setAnim(p, 'none');
  }
  dive(p: Pl, mx: number, mz: number): void {
    let l = Math.hypot(mx, mz);
    if (l < 0.2 || (p.def.ctl === 'human' && this.o.diff < 2)) {
      // mira no ponto onde a bola fica baixa
      const i = this.flight.descend(0.45);
      const t = i >= 0 ? i : this.flight.n - 1;
      if (t >= 0) {
        const dx = this.flight.px[t] - p.x;
        const dz = this.flight.pz[t] - p.z;
        const d = Math.hypot(dx, dz);
        if (d < 5 && (l < 0.2 || (dx * mx + dz * mz) / (d * l || 1) > 0.3)) {
          mx = dx;
          mz = dz;
          l = d;
        }
      }
    }
    if (l < 0.05) {
      mz = -p.side;
      mx = 0;
      l = 1;
    }
    p.dvx = (mx / l) * 7.4;
    p.dvz = (mz / l) * 7.4;
    p.yaw = Math.atan2(-p.dvx, -p.dvz);
    p.diveT = 0;
    p.arm = 'none';
    this.setAnim(p, 'dive');
    this.events.push({ k: 'dive', p: p.i });
  }
  /** onde e quando dá para cortar esta bola (null = não dá) */
  attackSpot(p: Pl): { x: number; z: number; t: number } | null {
    if (this.phase !== 'rally' || !this.canTouch(p)) return null;
    let i = this.iAtk;
    if (i < 0) {
      // bola mais baixa: ataca no ponto mais alto se ainda passa da altura da mão em pé
      return null;
    }
    const d = this.flight.pz[i] * p.side;
    if (d < 0.05 || d > 6.5 || Math.abs(this.flight.px[i]) > 5.5) return null;
    // bola que vem do outro lado: só corta se vier de graça perto da rede; mais fundo é recepção
    if (this.lastTeam !== p.team && d > 2.4) return null;
    const t = this.eta(i);
    if (t < 0.05) return null;
    i = Math.max(0, i);
    _spot.x = this.flight.px[i];
    _spot.z = (d + 0.32) * p.side;
    _spot.t = t;
    return _spot;
  }
  /** ajuda por dificuldade: passinhos até a bola e pulo automático da cortada */
  private assist(p: Pl, mx: number, mz: number): [number, number] {
    const a = this.diff.assist;
    if (this.phase !== 'rally' || p.air) return [mx, mz];
    if (p.arm === 'spike' && a.autoJump) {
      const s = this.attackSpot(p);
      if (s) {
        const dx = s.x - p.x;
        const dz = s.z - p.z;
        const d = Math.hypot(dx, dz);
        const up = (p.b.tune.jumpV / p.b.tune.gravity) * 0.92;
        if (s.t <= up) {
          if (d < 1.9) {
            p.b.vx = clamp(dx / Math.max(0.12, s.t), -5, 5);
            p.b.vz = clamp(dz / Math.max(0.12, s.t), -5, 5);
            p.b.jump();
            this.events.push({ k: 'jump', p: p.i });
          }
          return [mx, mz];
        }
        if (d < 4.5) {
          const k = Math.min(1, d / 0.35);
          return [(dx / (d || 1)) * k, (dz / (d || 1)) * k];
        }
      }
    }
    // bola levantada para mim: o Bloop se posiciona sozinho e o direcional fica livre para MIRAR
    if (a.autoJump && p.arm !== 'spike' && p.def.ctl === 'human' && this.lastTeam === p.team && this.touches > 0) {
      const s = this.attackSpot(p);
      if (s) {
        const dx = s.x - p.x;
        const dz = s.z - p.z;
        const d = Math.hypot(dx, dz);
        const solo = this.teams[p.team].length === 1;
        const l = Math.hypot(mx, mz);
        // em time, só se a bola veio para perto e a criança não está saindo dela
        if (solo ? d < 5 : d < 2 && (l < 0.15 || (dx * mx + dz * mz) / ((d || 1) * l) > -0.3)) {
          const k = Math.min(1, d / 0.35);
          return [(dx / (d || 1)) * k, (dz / (d || 1)) * k];
        }
      }
    }
    if (a.magnet > 0 && this.canTouch(p)) {
      const i = p.arm === 'set' || (this.touches > 0 && this.iSet >= 0 && this.lastTeam === p.team) ? this.iSet : this.iBump;
      if (i >= 0 && this.eta(i) > 0) {
        const dx = this.flight.px[i] - p.x;
        const dz = this.flight.pz[i] - p.z;
        const d = Math.hypot(dx, dz);
        const l = Math.hypot(mx, mz);
        // só ajuda se a bola vem para este lado e a criança não está fugindo dela
        if (this.flight.pz[i] * p.side > 0 && d < a.magnet && d > 0.06 && (l < 0.15 || (dx * mx + dz * mz) / (d * l) > 0.1)) {
          const k = Math.min(1, d / 0.3);
          return [lerp(mx, (dx / d) * k, 0.8), lerp(mz, (dz / d) * k, 0.8)];
        }
      }
    }
    return [mx, mz];
  }

  /* ------------------------------ regras do toque ------------------------------ */
  canTouch(p: Pl): boolean {
    if (this.phase !== 'rally' || this.dead) return false;
    if (this.lastTeam === p.team) {
      if (this.touches >= 3) return false;
      if (this.lastP === p.i && this.teams[p.team].length > 1) return false;
    }
    return true;
  }
  private contact(p: Pl): boolean {
    const b = this.ball;
    const s = p.side;
    if (b.z * s < -0.35) return false;
    const dx = b.x - p.x;
    const dz = b.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d > 2.2) return false;
    const h = b.y - p.y;
    const human = p.def.ctl === 'human';
    const a = this.diff.assist;
    const reach = human ? a.reach : 1.05;
    // ---- bloqueio ----
    if (p.arm === 'block') {
      if (this.lastTeam !== p.team && this.lastTeam >= 0 && this.lastKind !== 'serve' && b.vz * s > 0.5 && b.z * s < 0.8 && Math.abs(dx) < 0.72 * reach && h > 1.05 && h < 2.05) {
        this.touch(p, 'block', clamp(1 - Math.abs(dx) / 0.9, 0.2, 1) * (human ? 1 : lerp(0.55, 1, p.def.lvl)));
        return true;
      }
      return false;
    }
    if (!this.canTouch(p)) return false;
    // o próprio toque não repete no mesmo instante
    if (this.lastP === p.i && b.t < 0.25) return false;
    const away = dx * (b.vx - p.b.vx) + dz * (b.vz - p.b.vz) > 0;
    // ---- mergulho ----
    if (p.diveT >= 0) {
      if (p.diveT > 0.62) return false;
      const l = Math.hypot(p.dvx, p.dvz) || 1;
      const fx = p.x + (p.dvx / l) * 0.65;
      const fz = p.z + (p.dvz / l) * 0.65;
      const dd = Math.hypot(b.x - fx, b.z - fz);
      if (dd < 0.95 * reach && b.y < 0.95) {
        this.touch(p, 'dive', clamp(1 - dd * 0.5, 0.3, 0.8));
        return true;
      }
      return false;
    }
    if (p.arm === 'spike') {
      if (!p.air) return false;
      if (d < 1.05 * reach && h > 1.15 && h < 2.4 && ((h <= H_SPIKE && b.vy < 1.5) || (away && b.vy < 0) || p.b.vy < -1.6)) {
        const pos = clamp(1.15 - d / (1.25 * reach), 0.3, 1);
        const hh = clamp(1 - Math.abs(h - H_SPIKE) / 1.1, 0.4, 1);
        const q = human ? pos * 0.55 + hh * 0.45 : lerp(0.45, 1, p.def.lvl) - this.rnd() * 0.18;
        this.touch(p, p.ad < -0.55 && p.charge < 0.75 ? 'tip' : 'spike', clamp(q, 0, 1));
        return true;
      }
      return false;
    }
    if (p.air) return false;
    const armed = p.arm === 'smart' || p.arm === 'set';
    if (!armed && !(human && a.auto)) return false;
    const fast = Math.hypot(b.vx, b.vy, b.vz) > 10.5;
    const wantSet = p.arm === 'set' || (this.lastTeam === p.team && this.touches > 0 && !fast && this.iSet >= 0);
    const hi = wantSet ? H_SET : H_BUMP;
    const R = (wantSet ? 0.85 : 1) * reach;
    if (d > R || h > hi + 0.3 || h < 0.06) return false;
    if (!(h <= hi || away)) return false;
    // sem apertar (fácil): só na última hora
    if (!armed && (h > 0.55 || (a.auto < 0.4 && d > R * 0.72))) return false;
    const kind: TouchKind = h > 1.25 ? 'set' : 'bump';
    let q: number;
    if (human) {
      const pos = clamp(1.2 - d / (1.1 * R), 0.25, 1);
      const tq = armed ? (p.armT < 0.32 ? 1 : lerp(1, 0.5, (p.armT - 0.32) / Math.max(0.1, a.win - 0.32))) : a.auto;
      q = pos * tq * (fast ? 0.88 : 1);
    } else q = lerp(0.42, 0.96, p.def.lvl) - this.rnd() * 0.3 - (fast ? lerp(0.3, 0.14, p.def.lvl) * this.rnd() * 1.6 : 0);
    this.touch(p, kind, clamp(q, 0.05, 1));
    return true;
  }

  /** alvo (mundo) no lado adversário a partir do quadro do time */
  over(p: Pl, x: number, d: number): [number, number] {
    return [x * p.side, -d * p.side];
  }
  private mateFor(p: Pl, near: boolean): Pl | null {
    let best: Pl | null = null;
    let bs = 1e9;
    for (const q of this.teams[p.team]) {
      if (q === p) continue;
      const d = q.z * q.side;
      let c = near ? Math.abs(d - 1.8) + Math.abs(q.x) * 0.3 : (this.isFront(q) ? 0 : 3) + Math.hypot(q.x - p.x, q.z - p.z) * 0.15;
      // a criança recebe o levantamento com mais frequência
      if (q.def.ctl !== 'bot') c -= near ? 0 : 2.2;
      c += this.rnd() * 1.2;
      if (c < bs) {
        bs = c;
        best = q;
      }
    }
    return best;
  }
  /** executa o toque: calcula a tacada e atualiza as regras */
  touch(p: Pl, kind: TouchKind, q: number): void {
    const b = this.ball;
    const T = this.teams[p.team];
    const before = this.lastTeam === p.team ? this.touches : 0;
    const s = p.side;
    const human = p.def.ctl === 'human';
    const errK = human ? this.diff.assist.err * (1 - q) : 0.45 + 2.6 * (1 - q);
    const inV = Math.hypot(b.vx, b.vy, b.vz);
    const ex = this.gauss() * errK * (kind === 'spike' ? 0.8 : 1);
    const ez = this.gauss() * errK;
    let pow = 0;
    // posição de contato limpa (na mão)
    b.wx = b.wy = b.wz = 0;
    b.fl = 0;
    b.t = 0;
    b.ph = this.rnd() * 6.28;
    if (kind === 'block') {
      const dx = b.x - p.x;
      if (q > 0.5) {
        // abafa: desce do outro lado
        b.vx = b.vx * 0.3 + dx * 3 + ex;
        b.vy = -1.5 - this.rnd() * 2;
        b.vz = -s * (3.2 + inV * 0.22);
        b.z = Math.min(b.z * s, 0.1) * s;
        if (b.z * s > -0.17) b.z = -0.18 * s;
      } else {
        // amortece: sobe e continua do lado de cá
        b.vx = b.vx * 0.3 + dx * 2;
        b.vy = 5 + this.rnd() * 1.5;
        b.vz = s * (1.2 + inV * 0.1);
      }
      this.lastTeam = p.team;
      this.lastP = -1;
      this.touches = 0;
      pow = clamp(inV / 18, 0, 1);
      p.stats.dig++;
    } else {
      const rows = T.length;
      if (kind === 'spike') {
        const tx = clamp(p.ax * 3.9, -4.1, 4.1);
        const td = p.ad > -0.25 ? clamp(6 + p.ad * 2.6, 3.6, 8.5) : 4;
        const [wx, wz] = this.over(p, clamp(tx + ex, -5.8, 5.8), clamp(td + ez * 1.3, 1.6, 11));
        const bo = p.def.bonus?.power ?? 0;
        pow = clamp(0.35 + p.charge * 0.5 + (q - 0.5) * 0.3 + bo * 0.12, 0.2, 1);
        const sp = lerp(11.5, 21, pow) * (human ? 1 : lerp(0.7, 1, p.def.lvl) * (this.kids[1 - p.team] ? this.diff.assist.soft : 1));
        // giro para a frente: a bola "mergulha"
        const dx = wx - b.x;
        const dz = wz - b.z;
        const l = Math.hypot(dx, dz) || 1;
        const w = lerp(14, 42, pow);
        b.wx = (dz / l) * w;
        b.wz = (-dx / l) * w;
        drive(b, this.spec, wx, wz, sp, q > (human ? 0.38 : 0.5) || this.rnd() < 0.5 ? 0.06 : -1);
        p.stats.atk++;
      } else if (kind === 'tip') {
        const [wx, wz] = this.over(p, clamp(p.ax * 3 + ex * 0.6, -4, 4), clamp(2.3 + ez * 0.6, 1.2, 4.5));
        lob(b, this.spec, wx, 0.2, wz, Math.max(b.y + 0.5, NET_TOP + 0.85));
        pow = 0.15;
      } else if (before >= 2 || (rows === 1 && before >= 1 && p.ad > 0.6 && !human)) {
        // 3º toque: tem que passar
        const td = clamp(6.2 + p.ad * 2.2 + ez, 2.2, 9.7);
        const [wx, wz] = this.over(p, clamp(p.ax * 3.4 + ex, -4.9, 4.9), td);
        const ap = Math.max(NET_TOP + 1.3, b.y + 1.1, kind === 'set' ? 3.7 : 3.9);
        // colado na rede a bola precisa subir mais para passar
        for (let up = 0, dd = 0; up < 3.4; up += 0.55, dd += 0.35) {
          lob(b, this.spec, wx, 0.2, wz - Math.sign(wz) * Math.min(dd, Math.max(0, Math.abs(wz) - 3)), ap + up + (p.z * s > 5 ? 0.5 : 0));
          if (landing(b, this.spec).netY > NET_TOP + this.spec.r + (q > 0.3 || human ? 0.22 : -0.2)) break;
        }
        pow = 0.3;
      } else if (before === 0) {
        // passe: na mão do levantador, perto da rede
        const m = rows > 1 ? this.mateFor(p, true) : null;
        const px = m ? clamp(m.x * s * 0.55 + 0.35, -2.4, 2.4) : clamp(p.x * s * 0.6 + p.ax * 1.2, -3, 3);
        const pd = m ? 1.9 : clamp(p.z * s - 1.6, 1.7, 3.6);
        const wild = kind === 'dive' ? 1.5 : 1;
        const hard = 1 + clamp((inV - 9) / 10, 0, 1) * (1 - q) * 3;
        lob(b, this.spec, clamp(px + ex * wild * hard, -6, 6) * s, 1.6, clamp(pd + ez * wild * hard, 0.5, 8) * s, kind === 'dive' ? 3.7 : 4.5 + (rows === 1 ? 0.35 : 0));
        pow = 0.25;
      } else {
        // levantamento: bola alta para a cortada
        const m = rows > 1 ? this.mateFor(p, false) : null;
        const base = m ? clamp(m.x * s, -3.3, 3.3) : clamp(p.x * s * 0.8, -3, 3);
        const px = clamp(base + p.ax * (m ? 1.4 : 1.6) + ex * 0.7, -4.4, 4.4);
        lob(b, this.spec, px * s, 2.5, clamp(1.15 + ez * 0.4, 0.55, 3) * s, 4.7 + (rows === 1 ? 0.5 : 0.1));
        pow = 0.2;
      }
      if (this.lastTeam === p.team) this.touches++;
      else this.touches = 1;
      this.lastTeam = p.team;
      this.lastP = p.i;
      if (kind === 'dive' || (kind === 'bump' && inV > 11)) p.stats.dig++;
    }
    p.stats.tch++;
    if (q > 0.86) p.stats.perf++;
    this.lastKind = kind;
    this.lastPow = pow;
    this.bad = false;
    this.seq++;
    this.stat.touches++;
    this.rally++;
    p.arm = 'none';
    p.charge = 0;
    if (kind !== 'dive') {
      this.setAnim(p, kind === 'serve' ? 'serveOver' : kind);
      if (kind === 'spike' || kind === 'tip') p.at = 0.31;
    }
    this.replan();
    this.events.push({ k: 'touch', p: p.i, kind, q, pow, seq: this.seq });
    for (const x of this.pl) x.mem.react = 0;
    this.owner[0] = this.owner[1] = -1;
  }

  /* ------------------------------ saque ------------------------------ */
  private holdBall(): void {
    if (this.held < 0) return;
    const p = this.pl[this.held];
    const b = this.ball;
    const fx = -Math.sin(p.yaw);
    const fz = -Math.cos(p.yaw);
    b.x = p.x + fx * 0.34 + Math.cos(p.yaw) * -0.12;
    b.z = p.z + fz * 0.34 + Math.sin(p.yaw) * 0.12;
    b.y = p.y + 0.98;
    b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0;
    b.t = 0;
  }
  setServe(k: ServeKind): void {
    if (this.srv.stage === 'aim') this.srv.kind = k;
  }
  private serveTick(): void {
    const p = this.pl[this.held >= 0 ? this.held : this.server().i];
    const S = this.srv;
    const inp = this.ins[p.i];
    if (inp.sk) this.setServe(inp.sk === 1 ? 'under' : inp.sk === 2 ? 'over' : 'jump');
    S.t += DT;
    this.serveWait += DT;
    if (S.stage === 'aim') {
      this.holdBall();
      if (inp.hold) {
        if (!S.hold) {
          S.hold = true;
          S.pow = 0;
          S.up = 1;
          this.setAnim(p, 'serveHold');
        }
        S.pow += (S.up * DT) / 1.15;
        if (S.pow >= 1) (S.pow = 1), (S.up = -1);
        if (S.pow <= 0) (S.pow = 0), (S.up = 1);
        p.at = 0;
      } else if (S.hold || this.serveWait > 14) {
        if (!S.hold) S.pow = 0.6;
        S.hold = false;
        S.t = 0;
        if (S.kind === 'jump') {
          S.stage = 'toss';
          this.setAnim(p, 'toss');
          const b = this.ball;
          this.holdBall();
          this.held = -1;
          // joga para cima e para a frente; o Bloop corre atrás
          b.vx = 0;
          b.vz = -p.side * 1.5;
          b.vy = 7.4;
          this.tossLive = true;
        } else {
          S.stage = 'swing';
          this.setAnim(p, S.kind === 'under' ? 'serveUnder' : 'serveOver');
        }
      }
    } else if (S.stage === 'swing') {
      this.holdBall();
      const b = this.ball;
      const k = clamp(S.t / 0.34, 0, 1);
      if (S.kind === 'over') {
        // bola sobe para a frente da testa
        b.y = p.y + 1 + Math.sin(k * Math.PI * 0.6) * 0.95;
      } else b.y = p.y + 0.95 - Math.sin(k * Math.PI) * 0.12;
      if (S.t >= 0.34) this.hitServe(p, 1);
    } else {
      // viagem: a bola voa de verdade; corrida, pulo e toque
      const b = this.ball;
      this.ballAcc += DT * Math.min(1, this.diff.ballTime * 1.05);
      while (this.ballAcc >= H) {
        this.ballAcc -= H;
        stepBall(b, this.spec, this.floor);
      }
      const c = p.b;
      c.vx = 0;
      if (S.t > 0.35 && c.grounded && p.anim === 'toss') c.vz = -p.side * 2.2;
      const tFall = (b.vy + Math.sqrt(Math.max(0, b.vy * b.vy + 2 * 9.81 * (b.y - 2.72)))) / 9.81 / this.diff.ballTime;
      if (c.grounded && p.anim === 'toss' && b.vy < 3 && tFall < 0.33) {
        c.vz = -p.side * 2.4;
        c.jump();
        this.setAnim(p, 'spike');
        this.events.push({ k: 'jump', p: p.i });
      }
      if (p.air) {
        p.at = Math.min(p.at, 0.3);
        const h = b.y - p.y;
        if (inp.act) S.q = clamp(1 - Math.abs(h - H_SPIKE) / 0.7, 0.15, 1);
        // apertou: bate; não apertou: bate sozinho no fim (mais fraco)
        if (S.q > 0 || h < 1.62 || p.b.vy < -2.6) {
          this.hitServe(p, S.q > 0 ? S.q : 0.3);
          return;
        }
      }
      if (b.y < 0.6) this.hitServe(p, 0.2);
    }
  }
  tossLive = false;
  private hitServe(p: Pl, q: number): void {
    const S = this.srv;
    const b = this.ball;
    const s = p.side;
    const safe = p.def.ctl === 'human' && this.diff.assist.safeServe;
    let P = S.pow;
    if (safe) P = clamp(P, 0.34, 0.8);
    this.held = -1;
    this.tossLive = false;
    const human = p.def.ctl === 'human';
    const acc = human ? 0.35 : lerp(1.3, 0.3, p.def.lvl);
    let d = 1.2 + P * 9.1 + this.gauss() * acc * 0.8;
    const x = clamp(p.ax * 3.6 + this.gauss() * acc, -5.2, 5.2);
    if (safe) d = clamp(d, 3, 8.3);
    const [wx, wz] = this.over(p, x, d);
    b.wx = b.wy = b.wz = 0;
    b.fl = 0;
    b.t = 0;
    b.ph = this.rnd() * 6.28;
    b.y = Math.max(b.y, S.kind === 'under' ? 0.9 : 1.7);
    let pow = 0.3;
    if (S.kind === 'under') {
      if (P < 0.16) lob(b, this.spec, 0.4 * wx, 0.2, s * 0.6, 2.2);
      else lob(b, this.spec, wx, 0.2, wz, 4.1 + P * 0.9);
    } else {
      const dx = wx - b.x;
      const dz = wz - b.z;
      const l = Math.hypot(dx, dz) || 1;
      if (S.kind === 'jump') {
        const w = 30 + q * 18;
        b.wx = (dz / l) * w;
        b.wz = (-dx / l) * w;
        pow = 0.6 + q * 0.4;
        drive(b, this.spec, wx, wz, lerp(15.5, 21, q) * (human ? 1 : lerp(0.85, 1, p.def.lvl)), P < 0.16 && !safe ? -1 : 0.08);
      } else {
        b.fl = 1;
        pow = 0.45;
        drive(b, this.spec, wx, wz, 15.2 + P * 1.6, P < 0.16 && !safe ? -1 : 0.1);
      }
      if (P < 0.16 && !safe) b.vy -= 2.2;
    }
    S.stage = 'aim';
    S.hold = false;
    S.q = 0;
    p.at = S.kind === 'jump' ? 0.31 : p.at;
    this.goRally(p, q, pow);
  }
  goRally(p: Pl, q: number, pow: number): void {
    this.lastTeam = p.team;
    this.lastP = p.i;
    this.lastKind = 'serve';
    this.lastPow = pow;
    this.touches = 3; // quem sacou não toca de novo
    this.bad = this.dead = false;
    this.held = -1;
    this.seq++;
    this.rally = 1;
    this.stat.rallies++;
    this.stat.serves++;
    this.setPhase('rally');
    this.replan();
    this.events.push({ k: 'touch', p: p.i, kind: 'serve', q, pow, seq: this.seq });
    for (const x of this.pl) x.mem.react = 0;
    this.owner[0] = this.owner[1] = -1;
  }

  /* ------------------------------ ponto ------------------------------ */
  private judge(x: number, z: number): void {
    const r = this.spec.r * 0.6; // linha vale
    const inn = Math.abs(x) <= COURT_X + r && Math.abs(z) <= COURT_Z + r;
    const land: Team = z > 0 ? 0 : 1;
    const last = this.lastTeam as Team;
    const opp = (last === 0 ? 1 : 0) as Team;
    let team: Team;
    let why: PointWhy;
    if (this.bad) (team = opp), (why = 'fault');
    else if (land === last) {
      team = opp;
      why = this.lastKind === 'block' ? 'kill' : this.touches >= 3 || this.lastKind === 'spike' || this.lastKind === 'serve' ? 'net' : 'miss';
      if (!inn && why === 'miss') why = 'out';
    } else if (inn) {
      team = last;
      why = this.lastKind === 'serve' ? 'ace' : this.lastKind === 'block' ? 'block' : this.lastKind === 'spike' || this.lastKind === 'tip' ? 'kill' : 'miss';
    } else (team = opp), (why = 'out');
    if (this.lastKind === 'serve' && team === last) this.stat.servesIn++;
    this.givePoint(team, why);
  }
  givePoint(team: Team, why: PointWhy): void {
    const by = why === 'ace' || why === 'kill' || (why === 'miss' && team === this.lastTeam) ? this.lastP : -1;
    if (by >= 0) {
      const p = this.pl[by];
      if (p.team === team) {
        p.stats.pts++;
        if (why === 'ace') p.stats.ace++;
      }
    }
    this.stat.longest = Math.max(this.stat.longest, this.rally);
    this.score[team]++;
    this.lastPoint = { team, why, by };
    this.setPhase('point');
    this.events.push({ k: 'whistle', why: 'point' });
    this.events.push({ k: 'point', team, why, by });
    for (const p of this.pl) {
      if (p.diveT < 0) this.setAnim(p, p.team === team ? 'joy' : 'sad');
      p.arm = 'none';
    }
    if (team !== this.srvTeam) {
      this.srvTeam = team;
      this.rot[team] = (this.rot[team] + 1) % this.teams[team].length;
    }
  }
  /** alguém fechou o set com este placar? */
  setWinner(): Team | -1 {
    const [a, b] = this.score;
    const n = this.o.to;
    for (const t of [0, 1] as Team[]) {
      const m = t === 0 ? a : b;
      const o = t === 0 ? b : a;
      if (m >= n && (m - o >= 2 || m >= n + 4)) return t;
    }
    return -1;
  }
  private afterPoint(): void {
    const w = this.setWinner();
    if (w >= 0) {
      this.sets[w as Team]++;
      this.events.push({ k: 'set', team: w as Team });
      if (this.sets[w as Team] >= this.o.sets) {
        this.winner = w as Team;
        this.setPhase('end');
        this.events.push({ k: 'whistle', why: 'end' }, { k: 'end', team: w as Team });
        for (const p of this.pl) this.setAnim(p, p.team === w ? 'joy' : 'sad');
        return;
      }
      this.score = [0, 0];
    }
    this.toPre(false);
  }
  /** treino: bola em jogo a partir de um estado qualquer (máquina de saque / levantador) */
  launch(set: (b: BallState) => void, from: Team, touches: number, kind: TouchKind = 'serve'): void {
    set(this.ball);
    this.ball.t = 0;
    this.held = -1;
    this.dead = this.bad = false;
    this.lastTeam = from;
    this.lastP = -1;
    this.touches = touches;
    this.lastKind = kind;
    this.seq++;
    this.rally = 1;
    this.phase = 'rally';
    this.pt = 0;
    this.replan();
    for (const x of this.pl) x.mem.react = 0;
  }
  /** resumo do estado (compara aparelhos no online e testa determinismo) */
  hash(): number {
    let h = 2166136261;
    const f = (v: number) => (h = Math.imul(h ^ Math.round(v * 1000), 16777619));
    const b = this.ball;
    f(b.x), f(b.y), f(b.z), f(b.vx), f(b.vy), f(b.vz);
    for (const p of this.pl) f(p.x), f(p.y), f(p.z);
    f(this.score[0]), f(this.score[1]), f(this.sets[0]), f(this.sets[1]), f(this.touches), f(this.seq);
    return h >>> 0;
  }
  /** estado completo em JSON (entrar no meio, corrigir quem se afastou, voltar depois de cair) */
  snapshot(): MatchSnap {
    const cp = <T>(o: T): T => ({ ...o });
    return {
      v: 1,
      b: cp(this.ball),
      fo: cp(this.origin),
      ft: this.flight.n ? this.ft : -1,
      p: this.pl.map((p) => ({
        c: [p.b.x, p.b.y, p.b.z, p.b.vx, p.b.vy, p.b.vz, p.b.grounded ? 1 : 0],
        s: [p.yaw, p.at, p.armT, p.armLeft, p.charge, p.diveT, p.dvx, p.dvz, p.ax, p.ad],
        a: p.anim,
        r: p.arm,
        m: cp(p.mem),
        t: cp(p.stats),
      })),
      g: SNAP_KEYS.map((k) => (this as unknown as Record<string, number | boolean | string>)[k]),
      o: [...this.score, ...this.sets, ...this.rot, ...this.owner],
      srv: cp(this.srv),
      lp: this.lastPoint && cp(this.lastPoint),
    };
  }
  restore(s: MatchSnap): void {
    Object.assign(this.ball, s.b);
    s.p.forEach((q, i) => {
      const p = this.pl[i];
      if (!p) return;
      [p.b.x, p.b.y, p.b.z, p.b.vx, p.b.vy, p.b.vz] = q.c;
      p.b.grounded = !!q.c[6];
      [p.yaw, p.at, p.armT, p.armLeft, p.charge, p.diveT, p.dvx, p.dvz, p.ax, p.ad] = q.s;
      p.anim = q.a;
      p.arm = q.r;
      Object.assign(p.mem, q.m);
      Object.assign(p.stats, q.t);
    });
    SNAP_KEYS.forEach((k, i) => ((this as unknown as Record<string, unknown>)[k] = s.g[i]));
    [this.score[0], this.score[1], this.sets[0], this.sets[1], this.rot[0], this.rot[1], this.owner[0], this.owner[1]] = s.o;
    Object.assign(this.srv, s.srv);
    this.lastPoint = s.lp;
    // o voo previsto é refeito da mesma origem: mesma conta em todos
    if (s.ft >= 0) {
      const now = copyBall(this.ball, newBall());
      copyBall(s.fo, this.ball);
      this.replan();
      copyBall(now, this.ball);
      this.ft = s.ft;
    } else {
      this.flight.n = 0;
      this.iBump = this.iSet = this.iAtk = -1;
    }
  }
  drain(): Ev[] {
    if (!this.events.length) return NONE;
    const e = this.events;
    this.events = [];
    return e;
  }
}
export interface MatchSnap {
  v: 1;
  b: BallState;
  /** origem do voo previsto e tempo já voado (−1 = sem voo) */
  fo: BallState;
  ft: number;
  p: { c: number[]; s: number[]; a: Anim; r: Pl['arm']; m: Pl['mem']; t: PStats }[];
  g: (number | boolean | string)[];
  o: number[];
  srv: Match['srv'];
  lp: Match['lastPoint'];
}
const SNAP_KEYS = ['frame', 'time', 'phase', 'pt', 'srvTeam', 'touches', 'lastTeam', 'lastP', 'lastKind', 'lastPow', 'seq', 'winner', 'rally', 'bad', 'dead', 'seed', 'held', 'serveWait', 'ballAcc', 'tossLive'];
const NONE: Ev[] = [];
const _spot = { x: 0, z: 0, t: 0 };
export const ANIM_LEN: Record<Anim, number> = { none: 0, armed: 0, bump: 0.42, set: 0.42, spike: 0.75, tip: 0.6, block: 0.7, dive: 0, serveHold: 0, serveUnder: 0.8, serveOver: 0.8, toss: 0, joy: 0, sad: 0 };
export function lerpA(a: number, b: number, k: number): number {
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
}
