/* ============================================================
 *  VÔLEI BLOOP — PONTO DE LIGAÇÃO DO ONLINE (sem rede aqui dentro).
 *
 *  A partida é determinística, então só os COMANDOS viajam: cada aparelho roda a mesma `Match` e
 *  anda um passo quando já tem o comando de todos para ele ("lockstep" com atraso de `delay` passos).
 *  Quem liga (a sala online padrão, src/party) só precisa de:
 *
 *    const ls = new Lockstep({ match, me: 0, host, send: (m) => sala.send(m) });
 *    sala.onMessage((from, m) => ls.receive(m));     // qualquer ordem entre pessoas; em ordem por pessoa
 *    // por quadro, no lugar de match.step(dt):
 *    ls.advance(dt, comando);
 *    ls.drop(i);                                     // só o anfitrião: o jogador i saiu → vira Ajudante
 *
 *  Mensagens pequenas (tipo em `t`, 1 letra): 'i' comandos · 'h' conferência · 'r' pede foto · 's' foto · 'x' saiu · 'd' chegou tarde.
 *  Conferência: o anfitrião manda o resumo a cada segundo; quem divergir recebe a foto do estado (≈4–8 KB).
 *  Guia passo a passo: docs/VOLEI.md §Online.
 * ============================================================ */
import { DT, type Match, type MatchSnap, newIn, type PIn } from './sim/match';

/** comando compactado: [mx, mz, ax, ad (−100..100), botões] */
export type Packed = [number, number, number, number, number];
export type LsMsg =
  | { t: 'i'; p: number; f: number; d: number[] }
  | { t: 'h'; f: number; h: number }
  | { t: 'r' }
  | { t: 's'; s: MatchSnap; q: number[][] }
  | { t: 'x'; p: number; f: number }
  | { t: 'd'; p: number };

const q = (v: number) => Math.max(-100, Math.min(100, Math.round(v * 100))) || 0;
export function pack(i: PIn): Packed {
  return [q(i.mx), q(i.mz), q(i.ax), q(i.ad), (i.jump ? 1 : 0) | (i.act ? 2 : 0) | (i.set ? 4 : 0) | (i.block ? 8 : 0) | (i.dive ? 16 : 0) | (i.hold ? 32 : 0) | (i.sk << 6)];
}
export function unpack(a: ArrayLike<number>, o: number, i: PIn): void {
  i.mx = a[o] / 100;
  i.mz = a[o + 1] / 100;
  i.ax = a[o + 2] / 100;
  i.ad = a[o + 3] / 100;
  const b = a[o + 4];
  i.jump = !!(b & 1);
  i.act = !!(b & 2);
  i.set = !!(b & 4);
  i.block = !!(b & 8);
  i.dive = !!(b & 16);
  i.hold = !!(b & 32);
  i.sk = (b >> 6) & 3;
}
/** arredonda o comando local igual ao que os outros recebem (o jogo sozinho usa a mesma conta) */
export function quantize(i: PIn): void {
  unpack(pack(i), 0, i);
}

const RING = 512;
export interface LockstepOpts {
  match: Match;
  /** índice do meu jogador em match.pl (−1 = só assistindo) */
  me: number;
  host: boolean;
  send: (m: LsMsg) => void;
  /** passos de atraso no começo (7 ≈ 117 ms); ajusta sozinho de 5 a 24 */
  delay?: number;
  /** manda a cada N passos */
  batch?: number;
}
export class Lockstep {
  /** segundos parado esperando o comando de alguém (a tela mostra "esperando…" acima de 0,4) */
  stall = 0;
  waiting = -1;
  /** quantas vezes precisou da foto do anfitrião */
  repairs = 0;
  private buf: Float32Array[] = [];
  private got: Int32Array[] = [];
  private acc = 0;
  private sent: number;
  private out: number[] = [];
  private outF = 0;
  private edge = 0;
  private sk = 0;
  private hashes = new Map<number, number>();
  private early: { t: 'h'; f: number; h: number }[] = [];
  private asked = 0;
  private gone = new Map<number, number>();
  /** atraso atual em passos: cresce se os meus comandos chegam tarde nos outros, diminui aos poucos */
  delay: number;
  private calm = 0;
  private moan = 0;
  private readonly batch: number;
  constructor(readonly o: LockstepOpts) {
    this.delay = o.delay ?? 7;
    this.batch = o.batch ?? 3;
    for (let i = 0; i < o.match.pl.length; i++) {
      this.buf.push(new Float32Array(RING * 5));
      const g = new Int32Array(RING).fill(-1);
      this.got.push(g);
      // os primeiros `delay` passos não têm comando de ninguém
      for (let f = 0; f < this.delay; f++) g[f] = o.match.frame + f;
    }
    this.sent = o.match.frame + this.delay;
    this.outF = this.sent;
    if (o.match.frame) for (const g of this.got) (g.fill(-1), this.lead(g, o.match.frame));
  }
  private lead(g: Int32Array, f0: number): void {
    for (let f = f0; f < f0 + this.delay; f++) g[f % RING] = f;
  }
  private put(p: number, f: number, d: ArrayLike<number>, o: number): void {
    const k = f % RING;
    for (let i = 0; i < 5; i++) this.buf[p][k * 5 + i] = d[o + i];
    this.got[p][k] = f;
  }
  /** anda a partida; `inp` = comando deste aparelho agora (bordas de subida incluídas) */
  advance(dt: number, inp: PIn): number {
    const m = this.o.match;
    const pk = pack(inp);
    // apertos curtos não podem se perder entre dois passos
    this.edge |= pk[4] & 31;
    if (inp.sk) this.sk = inp.sk;
    this.acc = Math.min(this.acc + dt, 0.25);
    let n = 0;
    while (this.acc >= DT) {
      const f = m.frame;
      // meu comando para daqui a `delay` passos
      while (this.o.me >= 0 && this.sent <= f + this.delay) {
        const c: Packed = [pk[0], pk[1], pk[2], pk[3], (pk[4] & 32) | this.edge | (this.sk << 6)];
        this.edge = this.sk = 0;
        this.put(this.o.me, this.sent, c, 0);
        if (!this.out.length) this.outF = this.sent;
        this.out.push(...c);
        this.sent++;
        if (this.out.length >= this.batch * 5) this.flush();
      }
      let miss = -1;
      for (const p of m.pl) if (p.def.ctl === 'human' && this.got[p.i][f % RING] !== f) miss = p.i;
      if (miss >= 0) {
        this.stall += dt;
        this.waiting = miss;
        this.flush();
        // avisa quem está atrasado (no máximo 4× por segundo)
        if (this.moan <= 0) {
          this.moan = 0.25;
          this.o.send({ t: 'd', p: miss });
        }
        this.moan -= dt;
        this.acc = Math.min(this.acc, DT * 4);
        return n;
      }
      this.stall = 0;
      this.waiting = -1;
      this.acc -= DT;
      for (const p of m.pl) if (p.def.ctl === 'human') unpack(this.buf[p.i], (f % RING) * 5, m.ins[p.i]);
      m.tick();
      n++;
      this.after();
    }
    return n;
  }
  /** fração do próximo passo (interpolação do desenho) */
  get alpha(): number {
    return Math.min(1, this.acc / DT);
  }
  private flush(): void {
    if (!this.out.length) return;
    this.o.send({ t: 'i', p: this.o.me, f: this.outF, d: this.out });
    this.out = [];
  }
  private after(): void {
    const m = this.o.match;
    const f = m.frame;
    for (const [p, at] of this.gone) if (f >= at) this.toBot(p);
    this.moan = 0;
    if (++this.calm > 900 && this.delay > 5) {
      this.calm = 0;
      this.delay--;
    }
    if (f % 60 === 0) {
      const h = m.hash();
      if (this.o.host) this.o.send({ t: 'h', f, h });
      else {
        this.hashes.set(f, h);
        this.hashes.delete(f - 600);
        const e = this.early.findIndex((x) => x.f === f);
        if (e >= 0) this.check(this.early.splice(e, 1)[0]);
      }
    }
  }
  private check(x: { f: number; h: number }): void {
    const mine = this.hashes.get(x.f);
    if (mine === undefined) {
      if (x.f > this.o.match.frame) this.early.push({ t: 'h', ...x });
      // ficou muito para trás (app no fundo): pede a foto
      if (x.f - this.o.match.frame > 240) this.ask();
    } else if (mine !== x.h) this.ask();
  }
  private ask(): void {
    const now = this.o.match.frame;
    if (this.asked && now - this.asked < 90 && now >= this.asked) return;
    this.asked = now || 1;
    this.o.send({ t: 'r' });
  }
  private toBot(p: number): void {
    this.gone.delete(p);
    const d = this.o.match.pl[p]?.def;
    if (d) {
      d.ctl = 'bot';
      d.lvl = Math.max(0.3, d.lvl);
    }
  }
  /** anfitrião: o jogador i saiu */
  drop(p: number): void {
    if (!this.o.host || this.o.match.pl[p]?.def.ctl !== 'human') return;
    let f = this.o.match.frame;
    while (this.got[p][f % RING] === f) f++;
    this.o.send({ t: 'x', p, f });
    this.leave(p, f);
  }
  private leave(p: number, f: number): void {
    for (let k = 0; k < RING; k++) if (this.got[p][k] >= f) this.got[p][k] = -1;
    if (this.o.match.frame >= f) this.toBot(p);
    else this.gone.set(p, f);
  }
  receive(m: LsMsg): void {
    const M = this.o.match;
    if (m.t === 'i') {
      if (m.p === this.o.me || !this.buf[m.p] || !Array.isArray(m.d)) return;
      for (let i = 0; i * 5 + 4 < m.d.length && i < 64; i++) if (m.f + i >= M.frame && m.f + i < M.frame + RING) this.put(m.p, m.f + i, m.d, i * 5);
    } else if (m.t === 'h') {
      if (!this.o.host) this.check(m);
    } else if (m.t === 'r') {
      if (this.o.host) this.o.send(this.photo());
    } else if (m.t === 'd') {
      if (m.p === this.o.me) {
        this.delay = Math.min(24, this.delay + 1);
        this.calm = 0;
      }
    } else if (m.t === 'x') {
      if (!this.o.host && M.pl[m.p]) this.leave(m.p, m.f);
    } else if (m.t === 's' && !this.o.host) {
      const f0 = M.frame;
      M.restore(m.s);
      this.repairs++;
      this.asked = 0;
      this.hashes.clear();
      this.early.length = 0;
      for (const [p, f, ...d] of m.q) for (let i = 0; i * 5 < d.length; i++) this.put(p, f + i, d, i * 5);
      // meus comandos seguem do maior passo já prometido
      const want = M.frame + this.delay;
      if (this.o.me >= 0 && this.sent < want) {
        this.flush();
        const zero: Packed = [0, 0, 0, 0, 0];
        const gap = want - this.sent;
        const d: number[] = [];
        for (let i = 0; i < gap; i++) {
          this.put(this.o.me, this.sent + i, zero, 0);
          d.push(...zero);
        }
        for (let i = 0; i < d.length; i += 300) this.o.send({ t: 'i', p: this.o.me, f: this.sent + i / 5, d: d.slice(i, i + 300) });
        this.sent = want;
      }
      void f0;
    }
  }
  /** foto do estado + comandos já conhecidos dos próximos passos */
  photo(): LsMsg {
    const M = this.o.match;
    const list: number[][] = [];
    for (const p of M.pl) {
      if (p.def.ctl !== 'human') continue;
      const d: number[] = [p.i, M.frame];
      for (let f = M.frame; this.got[p.i][f % RING] === f && f < M.frame + 60; f++) for (let i = 0; i < 5; i++) d.push(this.buf[p.i][(f % RING) * 5 + i]);
      list.push(d);
    }
    return { t: 's', s: M.snapshot(), q: list };
  }
}
export { newIn };
