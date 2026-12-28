/* ============================================================
 *  VÔLEI BLOOP — uma partida na tela: junta a simulação (sim/), a vista, o HUD, os comandos e o som.
 *  A partida é a MESMA no treino, amistoso, temporada e (futuro) online: quem anda o relógio é `drive`
 *  (padrão: match.step). O online troca `drive` por Lockstep.advance — ver docs/VOLEI.md §Online.
 * ============================================================ */
import { music, sfx, type SoundHandle } from '../../audio';
import type { Tier } from '../../core/quality';
import { tap } from '../../core/haptics';
import { displayName } from '../../services/leaderboard';
import { t } from '../../i18n';
import { mySpec } from '../../3d/paper/paperAvatar';
import type { AthleteDef } from './athlete';
import { FLOORS } from './arena/floors';
import type { Venue } from './arena/venues';
import { type BallDef, HELPERS, type TeamDef, teamSpec, type UniDef } from './data';
import { Hud, type HudTeam } from './hud';
import { VInput } from './input';
import { COURT_X, COURT_Z } from './sim/ball';
import { botThink } from './sim/bot';
import { type Ev, Match, newIn, type PIn, type PlayerDef, type PointWhy } from './sim/match';
import { CAMS, type CamMode, VoleiView } from './view';

export interface PlaySetup {
  tier: Tier;
  venue: Venue;
  ball: BallDef;
  uni: UniDef;
  num: number;
  foe: TeamDef;
  foeLvl: number;
  /** ajudantes no time da criança (0 = joga sozinha; o adversário tem o mesmo tamanho) */
  helpers: number;
  helperLvl: number;
  diff: 0 | 1 | 2;
  to: number;
  sets: number;
  seed: number;
  bonus?: { speed: number; jump: number; power: number };
  cam: CamMode;
  /** nº de partidas já jogadas: até 2 mostra as dicas passo a passo */
  tut: number;
  drill?: boolean;
  /** online: elenco pronto (igual em todos os aparelhos, na mesma ordem), qual deles sou eu e o nome dos times */
  net?: { players: PlayerDef[]; defs: AthleteDef[]; me: number; names: [string, string]; colors: [string, string] };
}
export interface PlayResult {
  won: boolean;
  score: [number, number];
  sets: [number, number];
  sec: number;
  longest: number;
  me: { pts: number; atk: number; ace: number; blk: number; dig: number; perf: number };
}
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
/** volume 0..1 em dB para o tocador */
const gain = (v: number) => ({ db: 20 * Math.log10(Math.max(0.001, v)) });

/** números das camisas do time de lá: fixos por vaga */
const FOE_NUM = [4, 9, 11, 2, 15, 8];
export function buildPlayers(o: PlaySetup): { players: PlayerDef[]; defs: AthleteDef[] } {
  const n = 1 + o.helpers;
  const players: PlayerDef[] = [];
  const defs: AthleteDef[] = [];
  for (let i = 0; i < n; i++) {
    players.push({ id: i ? `h${i}` : 'me', team: 0, name: i ? t('volei.helper', 'Ajudante {n}', { n: i }) : displayName() || 'Bloop', num: i ? 20 + i : o.num, ctl: i ? 'bot' : 'human', lvl: i ? o.helperLvl : 0.5, bonus: i ? undefined : o.bonus });
    defs.push({ spec: i ? HELPERS[(i - 1) % HELPERS.length] : mySpec(), uni: o.uni, num: i ? 20 + i : o.num });
  }
  for (let i = 0; i < (o.drill ? 0 : n); i++) {
    players.push({ id: `f${i}`, team: 1, name: o.foe.name, num: FOE_NUM[i], ctl: 'bot', lvl: clamp(o.foeLvl + (i === 0 ? 0.03 : 0), 0, 1) });
    defs.push({ spec: teamSpec(o.foe, i), uni: o.foe.uni, num: FOE_NUM[i] });
  }
  return { players, defs };
}

export class Play {
  readonly m: Match;
  readonly view: VoleiView;
  readonly hud: Hud;
  readonly inp: VInput;
  readonly me: number;
  /** meu time (0 ou 1) */
  readonly my: number;
  /** comando deste aparelho neste quadro */
  private cmd: PIn;
  paused = false;
  over = false;
  /** quem anda o relógio (online troca) */
  drive: (dt: number, cmd: PIn) => void;
  onEnd: (r: PlayResult) => void = () => {};
  onPause: () => void = () => {};
  onCam: (c: CamMode) => void = () => {};
  /** treino: olha os eventos e desenha seu placar */
  hook: { ev?(e: Ev): void; tick?(dt: number): void } | null = null;
  private raf = 0;
  private last = 0;
  private t0 = performance.now();
  private crowd: SoundHandle | null = null;
  private chant: SoundHandle | null = null;
  private dead = false;
  private steps: { d: number }[];
  private endT = -1;
  private decisive = false;
  private side: number;
  constructor(
    readonly root: HTMLElement,
    readonly o: PlaySetup,
  ) {
    const { players, defs } = o.net ?? buildPlayers(o);
    this.me = o.net?.me ?? 0;
    this.m = new Match({ players, to: o.to, sets: o.sets, diff: o.diff, ball: o.ball.spec, floor: FLOORS[o.venue.floor].phys, seed: o.seed, first: 0, drill: o.drill });
    this.m.botThink = botThink;
    this.side = this.m.pl[this.me].side;
    this.my = this.m.pl[this.me].team;
    // sozinho o comando vai direto; no online ele viaja (Lockstep.advance) e volta para todos no mesmo passo
    this.cmd = o.net ? newIn() : this.m.ins[this.me];
    this.view = new VoleiView({ root, tier: o.tier, venue: o.venue, ball: o.ball, defs, me: this.me });
    this.view.mode = o.cam;
    const teams: [HudTeam, HudTeam] = [
      { name: o.helpers ? t('volei.myTeam', 'Meu time') : displayName() || 'Bloop', color: o.uni.a },
      { name: o.foe.name, color: o.foe.uni.a === '#ffffff' ? o.foe.uni.b : o.foe.uni.a },
    ];
    if (o.net) teams.forEach((x, i) => ((x.name = o.net!.names[i]), (x.color = o.net!.colors[i])));
    this.hud = new Hud(root, teams, { jump: !this.m.diff.assist.autoJump, sets: o.sets, to: o.to, drill: o.drill });
    this.inp = new VInput(this.hud.layer);
    this.inp.spaceJumps = !this.m.diff.assist.autoJump;
    this.hud.bind(this.inp);
    this.hud.onPause = this.inp.onPause = () => this.onPause();
    this.hud.onCam = this.inp.onCam = () => this.cycleCam();
    this.hud.onKind = (k) => (this.inp.sk = k);
    this.steps = players.map(() => ({ d: 0 }));
    this.drive = (dt) => this.m.step(dt);
    void sfx.loop('volei.crowd', gain(0.01)).then((h) => (this.dead ? h?.stop(0) : (this.crowd = h)));
    document.addEventListener('visibilitychange', this.vis);
    if (!o.drill) this.hud.score([0, 0], this.m.srvTeam);
    this.view.sync(this.m, 0);
    this.view.frame(this.m, 1 / 60);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }
  cycleCam(): void {
    if (this.view.replaying) return;
    const c = CAMS[(CAMS.indexOf(this.view.mode) + 1) % CAMS.length];
    this.view.setMode(c);
    this.onCam(c);
    this.hud.msg(c === 'tp' ? t('volei.cam.tp', 'Atrás do Bloop') : c === 'tv' ? t('volei.cam.tv', 'Câmera da TV') : t('volei.cam.fp', 'Pelos olhos do Bloop'), 'cam');
    sfx.play('volei.click');
  }
  private vis = (): void => {
    if (document.hidden && !this.paused && !this.over) this.onPause();
  };
  setPaused(p: boolean): void {
    this.paused = p;
    this.inp.show(!p);
    this.last = performance.now();
  }
  private loop = (now: number): void => {
    if (this.dead) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    // online o relógio é de todos: menu aberto ou replay não seguram os outros
    if (this.paused && !this.o.net) return;
    this.advance(dt);
    this.view.frame(this.m, dt);
  };
  /** um quadro de jogo (também usado pelos testes sem relógio real) */
  advance(dt: number): void {
    const { m, view } = this;
    const inp = this.cmd;
    if (view.replaying) {
      if (this.o.net) {
        this.drive(dt, newIn());
        for (const e of m.drain()) this.event(e);
      }
      return;
    }
    const p = m.pl[this.me];
    this.inp.read(inp, this.side);
    if (view.mode === 'fp') {
      const [y, pi] = this.inp.ctl.consumeLook(dt);
      view.lookYaw = clamp(view.lookYaw + y, -1.4, 1.4);
      view.lookPitch = clamp(view.lookPitch + pi, -0.9, 0.9);
    } else this.inp.ctl.consumeLook(dt);
    this.drive(dt, inp);
    if (this.o.net) (inp.jump = inp.act = inp.set = inp.block = inp.dive = false), (inp.sk = 0);
    for (const e of m.drain()) this.event(e);
    this.feet(dt);
    this.serveUi(p.i);
    this.actUi(p.i);
    if (this.o.tut < 2 && !this.o.drill) this.teach(p.i);
    this.hook?.tick?.(dt);
    // torcida acompanha o rali
    const hot = m.phase === 'rally' ? clamp(0.25 + m.rally * 0.055 + (Math.max(...m.score) >= m.o.to - 1 ? 0.2 : 0), 0, 0.95) : m.phase === 'point' || m.phase === 'end' ? 1 : 0.22;
    view.excite += (hot - view.excite) * Math.min(1, dt * 3);
    const seats = this.o.venue.crowd;
    if (this.crowd) this.crowd.gain.gain.value = seats * (0.18 + view.excite * 0.75);
    this.rallyMusic();
    view.sync(m, dt);
    if (this.endT >= 0) {
      this.endT -= dt;
      if (this.endT < 0) this.finish();
    }
  }
  private mstate = 'calm';
  private rallyMusic(): void {
    const s = this.m.phase === 'rally' && (this.m.rally > 5 || Math.max(...this.m.score) >= this.m.o.to - 1) ? 'tension' : 'calm';
    if (s === this.mstate) return;
    this.mstate = s;
    music.setState(s as 'calm' | 'tension');
    // palmas ritmadas no rali longo
    if (s === 'tension' && !this.chant && this.o.venue.crowd > 0.4) void sfx.loop('volei.chant', gain(0.5 * this.o.venue.crowd)).then((h) => (this.dead || this.mstate !== 'tension' ? h?.stop(0.2) : (this.chant = h)));
    if (s === 'calm') {
      this.chant?.stop(0.4);
      this.chant = null;
    }
  }
  /** passos com som/poeira pela distância andada */
  private feet(dt: number): void {
    const f = FLOORS[this.o.venue.floor];
    this.m.pl.forEach((p, i) => {
      if (p.air || p.diveT >= 0) return;
      const sp = Math.hypot(p.b.vx, p.b.vz);
      const s = this.steps[i];
      s.d += sp * dt;
      if (s.d > 0.85) {
        s.d = 0;
        sfx.at(f.snd === 'soft' ? 'volei.stepSoft' : 'volei.stepHard', p.x, 0, p.z, gain(i === this.me ? 0.55 : 0.3));
        if (f.puff >= 5 && sp > 2.5) this.view.puff(i, 2);
      }
    });
  }
  private event(e: Ev): void {
    const { m, view } = this;
    const b = m.ball;
    this.hook?.ev?.(e);
    switch (e.k) {
      case 'touch': {
        view.onTouch(e.kind, e.q, e.pow, b.x, b.y, b.z);
        const n = e.kind === 'spike' ? (e.pow > 0.74 ? 'smash' : 'spike') : e.kind === 'serve' ? (e.pow > 0.6 ? 'smash' : e.pow > 0.4 ? 'spike' : 'bump') : e.kind === 'dive' ? 'bump' : e.kind;
        sfx.at('volei.' + n, b.x, b.y, b.z, gain(0.75 + e.pow * 0.4));
        const mine = e.p === this.me;
        if (mine) {
          tap(e.kind === 'spike' || e.kind === 'block' ? 'heavy' : 'light');
          if (e.kind === 'block') this.hud.msg(t('volei.m.block', 'Bloqueou!'), 'block', 'g');
          else if (e.kind === 'dive') this.hud.msg(t('volei.m.dive', 'Que peixinho!'), 'dive', 'g');
          else if (e.kind !== 'serve') {
            if (e.q > 0.86) {
              this.hud.msg(t('volei.m.perfect', 'Perfeito!'), 'star', 'g');
              sfx.play('volei.perfect');
            } else if (e.q > 0.55) this.hud.msg(t('volei.m.good', 'Boa!'), e.kind === 'spike' ? 'spike' : e.kind === 'set' ? 'set' : 'bump');
          }
        } else if (e.kind === 'spike' && e.pow > 0.75) sfx.play('volei.ohh', gain(this.o.venue.crowd * 0.6));
        if (m.rally === 14) {
          this.hud.msg(t('volei.m.rally', 'Que rali!'), 'star', 'g');
          sfx.play('volei.clap', gain(this.o.venue.crowd));
        }
        break;
      }
      case 'floor': {
        const f = FLOORS[this.o.venue.floor];
        view.onFloor(e.x, e.z, e.v);
        sfx.at(f.snd === 'soft' ? 'volei.floorSoft' : f.snd === 'hollow' ? 'volei.floorHollow' : 'volei.floorHard', e.x, 0, e.z, gain(clamp(e.v / 13, 0.25, 1.1)));
        break;
      }
      case 'net':
        view.onNet(e.x, e.y, e.v);
        sfx.at(e.tape ? 'volei.tape' : 'volei.net', e.x, e.y, 0, gain(clamp(e.v / 12, 0.3, 1)));
        break;
      case 'wall':
        sfx.at('volei.wall', b.x, b.y, b.z);
        break;
      case 'jump':
        sfx.at('volei.jump', m.pl[e.p].x, 0, m.pl[e.p].z, gain(e.p === this.me ? 0.7 : 0.35));
        view.puff(e.p, 4);
        break;
      case 'dive':
        sfx.at('volei.dive', m.pl[e.p].x, 0, m.pl[e.p].z, gain(0.8));
        view.puff(e.p, 9);
        break;
      case 'swing':
        sfx.at('volei.air', m.pl[e.p].x, 1.4, m.pl[e.p].z, gain(0.6));
        break;
      case 'whistle':
        sfx.play(e.why === 'serve' ? 'volei.whistle' : e.why === 'end' ? 'volei.whistleEnd' : 'volei.whistlePt', gain(0.7));
        break;
      case 'phase':
        if (e.p === 'pre') {
          this.hud.score(m.score, m.srvTeam);
          this.hud.sets(m.sets, m.o.sets);
          this.hud.noChip();
          this.banner();
        }
        break;
      case 'point':
        this.point(e.team, e.why, e.by);
        break;
      case 'set':
        if (m.o.sets > 1) this.hud.big(e.team === this.my ? t('volei.setWon', 'Set nosso!') : t('volei.setLost', 'Set deles'), `${m.sets[0]} × ${m.sets[1]}`, e.team === this.my ? '#ffe04a' : '#cfe2ff');
        break;
      case 'end':
        this.end(e.team);
        break;
    }
  }
  /** bola do jogo / do set antes do saque */
  private banner(): void {
    const { m } = this;
    const [a, b] = m.score;
    const n = m.o.to;
    const pt = (x: number, y: number) => x >= n - 1 && x > y;
    this.decisive = false;
    if (!pt(a, b) && !pt(b, a)) return;
    const w = pt(a, b) ? 0 : 1;
    const last = m.sets[w] === m.o.sets - 1;
    this.decisive = last;
    this.hud.big(last ? t('volei.matchPoint', 'Bola do jogo!') : t('volei.setPoint', 'Bola do set!'), '', w === this.my ? '#ffe04a' : '#ff9a8a');
  }
  private point(team: number, why: PointWhy, by: number): void {
    const { m, view } = this;
    const us = team === this.my;
    this.hud.score(m.score, team);
    const mine = by === this.me;
    const say: Record<PointWhy, string> = {
      ace: t('volei.p.ace', 'Ponto de saque!'),
      kill: t('volei.p.kill', 'Ponto de ataque!'),
      block: t('volei.p.block', 'Ponto de bloqueio!'),
      out: t('volei.p.out', 'Bola fora!'),
      net: t('volei.p.net', 'Ficou na rede!'),
      miss: t('volei.p.miss', 'Caiu na quadra!'),
      fault: t('volei.p.fault', 'Não passou!'),
    };
    this.hud.big(us ? t('volei.point', 'Ponto!') : t('volei.pointThem', 'Ponto deles'), say[why], us ? '#ffe04a' : '#cfe2ff');
    if (us) {
      sfx.play('volei.point');
      sfx.play('volei.cheer', gain(Math.max(0.15, this.o.venue.crowd)));
      if (mine || why === 'kill' || why === 'block') view.confetti(clamp(m.ball.x, -3, 3), m.pl[this.me].z * 0.3, 34);
      tap('medium');
    } else {
      sfx.play('volei.lost', gain(0.6));
      sfx.play('volei.ohh', gain(this.o.venue.crowd * 0.8));
    }
    // replay: automático no ponto decisivo; nos golpes bonitos, um botão
    const nice = why === 'kill' || why === 'ace' || why === 'block' || m.rally >= 10;
    if (this.decisive && m.setWinner() >= 0) this.wantReplay = 1.15;
    else if (nice && !this.o.drill) this.hud.askReplay(() => this.replay());
  }
  private wantReplay = -1;
  replay(): void {
    const { view, m } = this;
    if (view.replaying) return;
    const s = m.ball.x >= 0 ? -1 : 1;
    if (!view.startReplay(s, () => {
      this.hud.replay(false);
      this.last = performance.now();
    })) return;
    this.hud.replay(true, () => view.stopReplay());
    sfx.play('volei.air');
  }
  private end(team: number): void {
    const us = team === this.my;
    this.over = true;
    this.hud.noChip();
    this.hud.hint('');
    if (us) {
      sfx.play('volei.win');
      sfx.play('volei.cheer', gain(1));
      music.sting('win');
      for (const x of [-3, 0, 3]) this.view.confetti(x, 3, 40);
    } else music.sting('lose');
    this.hud.big(us ? t('volei.win', 'Vitória!') : t('volei.lose', 'Fim de jogo'), '', us ? '#ffe04a' : '#cfe2ff');
    this.endT = 2.4;
  }
  result(): PlayResult {
    const s = this.m.pl[this.me].stats;
    return {
      won: this.m.winner === this.my,
      score: [this.m.score[this.my], this.m.score[1 - this.my]],
      sets: [this.m.sets[this.my], this.m.sets[1 - this.my]],
      sec: Math.round((performance.now() - this.t0) / 1000),
      longest: this.m.stat.longest,
      me: { pts: s.pts, atk: s.atk, ace: s.ace, blk: s.blk, dig: s.dig, perf: s.perf },
    };
  }
  private finish(): void {
    this.onEnd(this.result());
  }

  /* ------------------------------ HUD dependente do momento ------------------------------ */
  private serveUi(me: number): void {
    const { m, view, hud } = this;
    const S = m.srv;
    const mine = m.held === me && (m.phase === 'serve' || m.phase === 'pre');
    hud.serve(mine && S.stage === 'aim', S.kind, S.pow, mine && S.hold);
    if (mine && m.phase === 'serve' && S.stage === 'aim') {
      const p = m.pl[me];
      let P = S.hold ? S.pow : 0.55;
      if (m.diff.assist.safeServe) P = clamp(P, 0.34, 0.8);
      const x = clamp(m.ins[me].ax * 3.6, -5.2, 5.2);
      let d = 1.2 + P * 9.1;
      if (m.diff.assist.safeServe) d = clamp(d, 3, 8.3);
      const [wx, wz] = m.over(p, x, d);
      view.serveAim = { x: wx, z: wz };
    } else view.serveAim = null;
    // replay pedido: espera a comemoração começar
    if (this.wantReplay >= 0 && m.phase !== 'rally') {
      if (m.pt >= this.wantReplay) {
        this.wantReplay = -1;
        this.replay();
      }
    }
  }
  private actUi(me: number): void {
    const { m, hud } = this;
    const p = m.pl[me];
    if (m.held === me || (m.srv.stage === 'toss' && m.server() === p && m.phase === 'serve')) {
      hud.setAct('serve');
      hud.timing(0, m.phase === 'serve' && (m.srv.stage === 'aim' ? !m.srv.hold : p.air));
      return;
    }
    const can = m.canTouch(p);
    const spot = can ? m.attackSpot(p) : null;
    // cortada: bola levantada por nós (ou de graça na rede) e o Bloop consegue chegar
    const spike = (!!spot && (p.air || (spot.t > 0.12 && Math.hypot(spot.x - p.x, spot.z - p.z) < 1.2 + spot.t * p.b.tune.speed * 0.9))) || p.arm === 'spike';
    hud.setAct(spike ? 'spike' : 'bump');
    let k = 0;
    let now = false;
    if (m.phase === 'rally' && can && m.flight.n) {
      const i = spike && spot ? -1 : m.iBump;
      const e = spike && spot ? spot.t : i >= 0 ? m.eta(i) : -1;
      const near = i < 0 || (m.flight.pz[i] * p.side > 0 && Math.hypot(m.flight.px[i] - p.x, m.flight.pz[i] - p.z) < 2.4);
      if (e > 0 && near) {
        k = clamp(1 - e / 1.6, 0, 1);
        now = e < (this.o.diff === 0 ? 0.75 : 0.4) && p.arm === 'none';
      }
    }
    hud.timing(k, now);
    const foeBall = m.phase === 'rally' && m.lastTeam === 1 && m.touches >= 1;
    hud.enable({ set: can && m.phase === 'rally', block: foeBall && p.z * p.side < 3.4, dive: m.phase === 'rally' && !p.air });
  }
  /** dicas uma a uma nas primeiras partidas */
  private teach(me: number): void {
    const { m, hud } = this;
    const p = m.pl[me];
    const touch = this.inp.device === 'touch';
    if (m.held === me && m.phase === 'serve') {
      if (m.srv.hold) hud.hint('s2', 'ball', t('volei.h.serve2', 'Solte no verde!'));
      else hud.hint(touch ? 's1' : 's1k', 'ball', touch ? t('volei.h.serve', 'Segure SACAR para encher a força') : t('volei.h.serveK', 'Segure ESPAÇO para sacar'));
      return;
    }
    if (m.phase !== 'rally' || !m.canTouch(p) || !m.flight.n) return void hud.hint('');
    const i = m.iBump;
    const mine = i >= 0 && m.flight.pz[i] * p.side > 0;
    if (!mine) return void hud.hint('');
    const spot = m.attackSpot(p);
    if (m.lastTeam === p.team && spot && m.touches >= 1) hud.hint('a', 'spike', t('volei.h.spike', 'Aperte ATACAR e aponte com o direcional!'));
    else if (Math.hypot(m.flight.px[i] - p.x, m.flight.pz[i] - p.z) > 1.1) hud.hint('r', 'target', t('volei.h.run', 'Corra até o círculo laranja!'));
    else hud.hint('b', 'bump', t('volei.h.bump', 'Aperte PASSE quando a bola chegar!'));
  }
  dispose(): void {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    document.removeEventListener('visibilitychange', this.vis);
    this.crowd?.stop(0.2);
    this.chant?.stop(0.2);
    this.inp.dispose();
    this.hud.dispose();
    this.view.dispose();
    music.setState('calm');
  }
}
export { COURT_X, COURT_Z };
