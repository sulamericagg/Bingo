/**
 * QUEDA GIRATÓRIA (id 'tubo') — o Bloop desce de boia por um tubo que gira.
 * Arrastar o dedo (ou segurar um lado da tela) = girar. Arco verde = caminho; parede vermelha com pontas = batida.
 *
 * Carregado sob demanda pelo hub (register.ts → launch()). Regras em ./regras, desenho em ./cena.
 * A simulação anda em passos fixos de 1/120 s e o desenho interpola entre os dois últimos: o movimento é o mesmo em
 * 30, 60 ou 120 quadros por segundo.
 */
import './tubo.css';
import { tuboIntro } from './intro';
import { celebrateRecord } from '../../ui/record';
import { t, fmt } from '../../i18n';
import type { MiniGameHandle } from '../../hub/registry';
import { reportRun } from '../../hub/registry';
import { addCoins } from '../../core/economy';
import { audio } from '../../core/audio';
import { tap as haptic, success as hapticSuccess } from '../../core/haptics';
import { FpsLimiter, QualityGovernor, type QualitySettings, type Tier } from '../../core/quality';
import { showRewarded, rewardedAvailable } from '../../services/ads';
import { icon } from '../../ui/icons';
import { freshDuel, takeDuel, type DuelEntry } from '../../party/duel-link';
import type { DuelCtl } from '../../party/duel';
import { openStartMenu } from '../../ui/startmenu';
import { Cena, type Quadro3 } from './cena';
import { GIRO, RAIO, TURBO_EM, TURBO_T, ZONA, novoAnel, passo, semente, testa, veloc, volta, type Anel, type Rnd, type Toque } from './regras';
import { SomDaAgua } from './som';
import { ZONES, ordemDosBiomas } from './zones';

/** valor de cada moeda coletada no tubo */
const COIN_VALUE = 3;
/** prêmio de cada meta curta da partida */
const GOAL_COINS = 15;
const DEPTH_KEY = 'bo-tubo-depth';
const BEST_KEY = 'bo-tubo-best';
/** passo fixo da simulação (s) */
const DT = 1 / 120;
/** anéis prontos à frente (m) */
const ADIANTE = 165;

type Mode = 'ready' | 'play' | 'dead' | 'over' | 'paused';

/** estado contínuo, guardado em dobro (passo anterior e atual) para interpolar o desenho */
interface Corpo {
  s: number;
  a: number;
  rola: number;
  tomba: number;
  vira: number;
  amassa: number;
  salto: number;
}
const novoCorpo = (): Corpo => ({ s: 24, a: 0, rola: 0, tomba: 0, vira: Math.PI, amassa: 0, salto: 0 });
const CAMPOS = ['s', 'a', 'rola', 'tomba', 'vira', 'amassa', 'salto'] as const;

class TuboGame implements MiniGameHandle {
  private el: HTMLDivElement;
  private cena!: Cena;
  private quality: QualityGovernor;
  private q: QualitySettings;
  private tier: Tier;
  private limiter = new FpsLimiter(60);
  private raf = 0;
  private last = 0;
  private resto = 0;
  private dead = false;
  private som = new SomDaAgua();

  private cur = novoCorpo();
  private ant = novoCorpo();
  private om = 0;
  private omRola = 0;
  private vAmassa = 0;
  private vSalto = 0;
  private vel = 9;
  private ritmo = 1;
  private treme = 0;
  private tonto = 0;
  private escudoEsc = 0;
  private turboEsc = 0;
  private aneis: Anel[] = [];
  private rnd: Rnd = Math.random;
  private toque: Toque = { bateu: false, noArco: false, empurra: 0 };
  private fila: Quadro3 = { s: 0, a: 0, rola: 0, vel: 0, tomba: 0, vira: 0, amassa: 0, tonto: 0, salto: 0, escudo: 0, turbo: 0, treme: 0, aneis: this.aneis, parado: false, evento: -1e9 };
  /** onde cada bioma começa (metro do portal) e qual é; o que já foi pintado no tubo não muda */
  private zonas: { s: number; b: number }[] = [{ s: -1e9, b: 0 }];
  /** biomas desta partida: a 1ª volta na ordem da lista, as outras sorteadas */
  private ordem = ordemDosBiomas(0, Math.random);
  /** acontecimentos: um por bioma, no meio dele */
  private eventos: number[] = [];

  // comando
  private dedo: { id: number; x0: number; t0: number; modo: '?' | 'puxa' | 'segura'; a0: number; lado: number } | null = null;
  private alvo = 0;
  private teclas = new Set<string>();
  private botao = 0;
  private mexeu = 0;

  private mode: Mode = 'ready';
  private prevMode: Mode = 'ready';
  private deadT = 0;
  private score = 0;
  private best = 0;
  private depth = 0;
  private combo = 0;
  private maxCombo = 0;
  private fire = 0;
  private shield = false;
  private invuln = 0;
  private coinsRun = 0;
  private shatters = 0;
  private revived = false;
  private tempo = 0;
  private credited = 0;

  private hud: Record<'score' | 'depth' | 'coins' | 'combo' | 'hint' | 'zone' | 'shield' | 'msg' | 'ov', HTMLElement>;
  private shown = { score: -1, depth: -1, coins: -1, combo: -1, shield: false, fire: false };
  private offs: (() => void)[] = [];
  /** medição (scripts/qa/tubo.mjs): duração de cada quadro e do trabalho dele */
  medida: { quadro: number[]; trabalho: number[] } | null = null;
  /** piloto automático dos testes e da vitrine atrás do menu */
  piloto = false;

  // duelo online (src/party/duel.ts): mesmos anéis para todos; quem fizer mais pontos em 90 s vence
  private duel: DuelCtl | null = null;
  private duelRng: Rnd | null = null;

  constructor(
    private root: HTMLElement,
    private exitFn: () => void,
  ) {
    if (import.meta.env.DEV) (window as unknown as { __tuboGame?: unknown }).__tuboGame = this;
    try {
      this.best = Math.max(0, parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0);
    } catch {
      this.best = 0;
    }
    this.quality = new QualityGovernor({ emit: false, onChange: (tier, s) => this.applyQuality(tier, s) });
    this.q = this.quality.settings;
    this.tier = this.quality.tier;
    this.limiter.cap = this.q.fpsCap;

    const el = document.createElement('div');
    el.className = 'tubo-root is-ready';
    const seta = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    el.innerHTML = `
      <div class="tubo-tela"></div>
      <div class="tubo-hud">
        <div class="tubo-esq">
          <button class="tubo-btn-round" data-act="pause" aria-label="${t('tubo.pause', 'Pausar')}">${icon('pause', { size: 20 })}</button>
          <div class="tubo-goals"><span class="g-ring"></span><span class="g-combo"></span></div>
        </div>
        <div class="tubo-score"><b>0</b><small></small><div class="tubo-combo">${'<i></i>'.repeat(TURBO_EM)}<em>${icon('fire', { size: 18 })}</em></div></div>
        <div class="tubo-dir"><div class="tubo-coins">${icon('coin', { size: 20 })}<span>0</span></div><div class="tubo-shield" role="img" aria-label="${t('tubo.shieldOn', 'Escudo')}">${icon('shield', { size: 22 })}</div></div>
      </div>
      <div class="tubo-msg"></div>
      <div class="tubo-zone"></div>
      <button class="tubo-gira tubo-gira-e" data-gira="-1" aria-label="${t('tubo.left', 'Girar para a esquerda')}">${seta('M15 4 7 12l8 8')}</button>
      <button class="tubo-gira tubo-gira-d" data-gira="1" aria-label="${t('tubo.right', 'Girar para a direita')}">${seta('m9 4 8 8-8 8')}</button>
      <div class="tubo-hint" role="img" aria-label="${t('tubo.hint.drag', 'Arraste o dedo para os lados e siga as setas verdes')}">
        <svg viewBox="0 0 200 40" aria-hidden="true"><path d="M30 20h140M42 8 28 20l14 12M158 8l14 12-14 12" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <div class="tubo-hint-hand">${icon('hand-tap', { size: 46 })}</div>
      </div>
      <div class="tubo-ov"></div>`;
    root.appendChild(el);
    this.el = el;
    const $ = (s: string) => el.querySelector(s) as HTMLElement;
    this.hud = { score: $('.tubo-score b'), depth: $('.tubo-score small'), coins: $('.tubo-coins span'), combo: $('.tubo-combo'), hint: $('.tubo-hint'), zone: $('.tubo-zone'), shield: $('.tubo-shield'), msg: $('.tubo-msg'), ov: $('.tubo-ov') };
    this.montaCena();

    // entrada: arrastar = o Bloop acompanha o dedo; segurar parado = gira para aquele lado
    const tela = $('.tubo-tela');
    const down = (e: PointerEvent) => {
      if (e.button > 0) return;
      e.preventDefault();
      audio.unlock();
      if (this.dedo) return;
      this.dedo = { id: e.pointerId, x0: e.clientX, t0: performance.now(), modo: '?', a0: this.cur.a, lado: e.clientX < window.innerWidth / 2 ? -1 : 1 };
    };
    const move = (e: PointerEvent) => {
      const d = this.dedo;
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x0;
      if (d.modo !== 'puxa' && Math.abs(dx) > (d.modo === '?' ? 8 : 22)) {
        d.modo = 'puxa';
        d.x0 = e.clientX;
        d.a0 = this.cur.a;
      }
      if (d.modo === 'puxa') this.alvo = d.a0 + (e.clientX - d.x0) * this.radPorPx();
    };
    const up = (e: PointerEvent) => {
      if (this.dedo?.id === e.pointerId) this.dedo = null;
    };
    tela.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    const gira = (e: Event) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-gira]');
      if (!b) return;
      e.preventDefault();
      audio.unlock();
      this.botao = Number(b.dataset.gira);
      b.classList.add('on');
    };
    const solta = () => {
      if (!this.botao) return;
      this.botao = 0;
      for (const b of el.querySelectorAll('.tubo-gira.on')) b.classList.remove('on');
    };
    el.addEventListener('pointerdown', gira);
    window.addEventListener('pointerup', solta);
    window.addEventListener('pointercancel', solta);
    const key = (e: KeyboardEvent) => {
      const k = { ArrowLeft: 'e', KeyA: 'e', ArrowRight: 'd', KeyD: 'd' }[e.code];
      if (k) {
        if (e.type === 'keydown') this.teclas.add(k);
        else this.teclas.delete(k);
        if (this.mode === 'play') e.preventDefault();
      } else if (e.code === 'KeyP' && e.type === 'keydown' && !e.repeat) this.togglePause(); // Escape = voltar do hub
    };
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', key);
    el.addEventListener('click', this.onClick);
    const resize = () => this.resize();
    window.addEventListener('resize', resize);
    const vis = () => {
      this.dedo = null;
      this.botao = 0;
      this.teclas.clear();
      if (document.hidden) this.pause();
    };
    document.addEventListener('visibilitychange', vis);
    this.offs.push(
      () => tela.removeEventListener('pointerdown', down),
      () => window.removeEventListener('pointermove', move),
      () => window.removeEventListener('pointerup', up),
      () => window.removeEventListener('pointercancel', up),
      () => window.removeEventListener('pointerup', solta),
      () => window.removeEventListener('pointercancel', solta),
      () => window.removeEventListener('keydown', key),
      () => window.removeEventListener('keyup', key),
      () => el.removeEventListener('click', this.onClick),
      () => window.removeEventListener('resize', resize),
      () => document.removeEventListener('visibilitychange', vis),
    );

    this.reset();
    this.raf = requestAnimationFrame(this.loop);
    const d = takeDuel('tubo');
    if (d) void this.onlineDuel(d);
    else this.showStart();
  }

  /** tela de início padrão (src/ui/startmenu): por trás, o próprio jogo descendo sozinho */
  private showStart(): void {
    const sm = openStartMenu(this.el, {
      game: 'tubo',
      stage: false,
      seeThrough: true,
      chips: this.best ? [{ icon: icon('trophy', { size: 20 }), text: fmt(this.best) }] : [],
      onBack: () => this.exitFn(),
      build: (p) => {
        p.play({
          sub: t('tubo.tagline', 'Mergulhe pelas aberturas e fuja do vermelho!'),
          onTap: () => {
            sm.destroy();
            void this.comeca();
          },
        });
        p.friends({ label: t('duel.menuS', 'Duelo com amigos'), onTap: () => {
          sm.destroy();
          void this.onlineDuel(freshDuel('tubo'));
        } });
      },
    });
  }

  /* ============================== duelo online ============================== */
  private async onlineDuel(entry: DuelEntry): Promise<void> {
    const D = await import('../../party/duel');
    if (this.dead) return;
    this.duel?.leave();
    this.hud.ov.classList.remove('on');
    this.hud.ov.innerHTML = '';
    this.el.classList.add('is-duel');
    this.duel = D.startDuel({
      game: 'tubo',
      root: this.root,
      title: t('tubo.name', 'Queda Giratória'),
      rank: 'score',
      limitSec: 90,
      entry,
      fmt: (n) => fmt(n),
      hud: 'bottom',
      start: (seed) => {
        this.duelRng = semente(seed);
        this.reset();
        this.el.classList.add('is-duel');
        void this.comeca();
      },
      stop: () => {
        // o tempo acabou: a descida para onde está
        if (this.mode !== 'over') {
          this.mode = 'over';
          this.finish();
        }
      },
      exit: () => {
        this.duel = null;
        this.duelRng = null;
        this.el.classList.remove('is-duel');
        this.reset();
        this.showStart();
      },
    });
  }

  /* ============================== cena e qualidade ============================== */

  private montaCena(): void {
    const cv = document.createElement('canvas');
    cv.className = 'tubo-cv';
    this.el.querySelector('.tubo-tela')!.replaceChildren(cv);
    this.cena = new Cena(cv, this.tier);
    this.cena.biomaEm = this.biomaEm;
    this.cena.portalDepois = this.portalDepois;
    this.resize();
    this.pronta = false;
    void this.cena.prepara().then(() => (this.pronta = true));
  }
  private pronta = false;
  private conta = 0;

  private applyQuality(tier: Tier, s: QualitySettings): void {
    this.q = s;
    this.limiter.cap = s.fpsCap;
    this.trocaTier = tier === this.tier ? null : tier;
    // no meio da descida nada é refeito (daria um tranco): só a resolução muda; o resto entra na próxima partida
    if (this.mode === 'play' || this.mode === 'dead' || this.mode === 'paused') this.cena.escala(tier);
    else this.trocaCena();
  }
  private trocaTier: Tier | null = null;
  private trocaCena(): void {
    if (this.trocaTier === null) return;
    this.tier = this.trocaTier;
    this.trocaTier = null;
    this.cena.solta();
    this.montaCena();
  }

  private foca(): void {
    const j = this.mode === 'ready' ? this.el.querySelector('.sm .sm-stage')?.getBoundingClientRect() : null;
    this.cena.foco = j && j.width > 40 && j.height > 40 ? { x: j.left + j.width / 2, y: j.top + j.height * 0.42 } : null;
  }

  private resize(): void {
    const r = this.el.getBoundingClientRect();
    this.cena.tamanho(Math.max(200, Math.round(r.width || window.innerWidth)), Math.max(200, Math.round(r.height || window.innerHeight)));
  }
  private radPorPx(): number {
    return Math.min(0.017, 8.4 / Math.max(360, this.el.clientWidth || window.innerWidth));
  }

  private biomaEm = (s: number): number => {
    const l = this.zonas;
    for (let i = l.length - 1; i > 0; i--) if (s >= l[i].s) return l[i].b;
    return l[0].b;
  };
  private portalDepois = (s: number): number => {
    for (const z of this.zonas) if (z.s > s) return z.s;
    return 1e9;
  };

  /* ============================== partida ============================== */

  /** volta para a descida de vitrine; o tubo continua de onde está (nada é remontado) */
  private reset(): void {
    this.trocaCena();
    this.mode = 'ready';
    this.aneis.length = 0;
    // zonas que ainda não foram pintadas no tubo deixam de existir; as pintadas viram a zona de partida
    const frente = this.cena.esteira.escritas ? this.cena.esteira.ini + this.cena.esteira.nr : 0;
    while (this.zonas.length > 1 && this.zonas[this.zonas.length - 1].s > frente) this.zonas.pop();
    this.eventos.length = 0;
    this.score = this.depth = this.combo = this.maxCombo = this.fire = this.coinsRun = this.shatters = this.credited = this.bonus = 0;
    this.shield = this.revived = this.doubled = this.newBest = false;
    this.invuln = this.tempo = this.treme = this.tonto = this.deadT = 0;
    this.om = 0;
    this.mexeu = 0;
    this.setupGoals();
    this.hud.hint.classList.remove('on');
    this.el.classList.add('is-ready');
    this.el.classList.remove('is-over');
    this.hud.ov.innerHTML = '';
    this.hud.ov.classList.remove('on');
  }

  private async comeca(): Promise<void> {
    audio.unlock();
    if (!this.duel && tuboIntro.due()) {
      this.prevMode = 'ready';
      this.mode = 'paused';
      await tuboIntro.once(this.root);
      if (this.dead) return;
      this.mode = 'ready';
    }
    this.rnd = this.duelRng ?? Math.random;
    this.ordem = ordemDosBiomas(this.zonas[this.zonas.length - 1].b, this.duelRng ? semente(Math.floor(this.duelRng() * 1e9)) : Math.random);
    this.aneis.length = 0;
    this.shield = true; // a primeira batida é perdoada
    this.mode = 'play';
    this.vel = Math.max(this.vel, 10);
    this.alvo = this.cur.a = this.ant.a = this.cur.rola = this.ant.rola = volta(this.cur.a);
    this.dedo = null;
    this.el.classList.remove('is-ready');
    this.hud.hint.classList.add('on');
    this.som.liga();
    this.criaAneis();
  }

  private criaAneis(): void {
    while (this.aneis.length && this.aneis[0].s < this.cur.s - 14) this.aneis.shift();
    let u = this.aneis[this.aneis.length - 1];
    let novos = 0;
    while ((!u || u.s < this.cur.s + ADIANTE) && novos++ < 8) {
      const idx = u ? u.idx + 1 : 0;
      const s = u ? u.s + passo(idx) : this.cur.s + 36;
      const g = novoAnel(idx, s, u ? u.c : volta(this.cur.a), this.rnd);
      if (idx > 0 && idx % ZONA === 0) this.zonas.push({ s: s - 13, b: this.ordem(idx / ZONA) });
      if (idx % ZONA === 4) this.eventos.push(s + 8);
      if (this.zonas.length > 8) this.zonas.splice(0, this.zonas.length - 8);
      this.aneis.push(g);
      u = g;
    }
  }

  private passa(g: Anel): void {
    g.passou = true;
    const k = testa(g, this.cur.a, this.toque);
    if (k.bateu) {
      if (this.fire > 0 || this.invuln > 0 || this.shield) {
        if (this.fire <= 0 && this.invuln <= 0) {
          this.shield = false;
          this.invuln = 1.2;
          this.combo = 0;
          this.vel *= 0.6;
          this.vAmassa += 7;
          audio.hit();
          haptic('heavy');
          this.tremor(0.8);
        } else {
          this.tremor(0.5);
          haptic('medium');
        }
        g.quebrou = true;
        this.shatters++;
        this.cena.estoura(g, this.vel);
        audio.crack();
      } else return this.morre();
    } else {
      if (k.empurra) this.om += Math.sign(k.empurra) * 1.6;
      if (k.noArco) {
        this.combo++;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;
        this.cena.festeja(g);
        this.vAmassa -= 2.2;
        if (this.combo >= TURBO_EM && (this.combo - TURBO_EM) % 8 === 0 && this.fire <= 0) {
          this.fire = TURBO_T;
          this.aviso(`${icon('fire', { size: 22 })}${t('tubo.fire', 'Turbo!')}`);
          audio.unlock2();
          hapticSuccess();
        }
      } else this.combo = 0;
    }
    const pts = Math.max(1, Math.min(this.combo, 10));
    this.score += pts;
    this.duel?.progress(this.score, 0);
    if (g.idx + 1 > this.depth) this.coinsRun += 1; // cada anel novo também paga 1 moeda
    this.depth = Math.max(this.depth, g.idx + 1);
    this.checkGoals();
    audio.perfect(Math.max(0, this.combo - 1));
    haptic('light');
    audio.setIntensity(Math.min(1, this.depth / 60));
  }

  private morre(): void {
    this.mode = 'dead';
    this.deadT = 0;
    this.combo = 0;
    this.fire = 0;
    this.tonto = 1;
    this.vAmassa += 9;
    // bate no macio e volta
    this.vel = -Math.min(11, this.vel * 0.5);
    this.om *= 0.2;
    this.tremor(1);
    audio.hit();
    haptic('heavy');
  }
  private tremor(k: number): void {
    if (this.q.shake) this.treme = Math.max(this.treme, k);
  }

  /* ---------------- metas curtas da partida ---------------- */
  private goalRing = 20;
  private goalCombo = 5;
  private goalRingOk = false;
  private goalComboOk = false;

  private setupGoals(): void {
    let bestDepth = 0;
    try {
      bestDepth = Number(localStorage.getItem(DEPTH_KEY) || 0) || 0;
    } catch {
      /* */
    }
    // meta um pouco acima do melhor anel já alcançado (sempre alcançável, de 5 em 5)
    this.goalRing = Math.max(10, Math.min(80, Math.ceil((bestDepth + 5) / 5) * 5));
    this.goalCombo = bestDepth < 12 ? 3 : bestDepth < 30 ? 5 : 8;
    this.goalRingOk = this.goalComboOk = false;
    this.renderGoals();
  }

  private renderGoals(): void {
    const g = this.el?.querySelector('.tubo-goals');
    if (!g) return;
    const a = g.querySelector('.g-ring') as HTMLElement;
    const b = g.querySelector('.g-combo') as HTMLElement;
    a.innerHTML = `${icon(this.goalRingOk ? 'check' : 'target', { size: 16 })}${t('tubo.goal.ring', 'Anel {n}', { n: this.goalRing })}`;
    b.innerHTML = `${icon(this.goalComboOk ? 'check' : 'fire', { size: 16 })}${t('tubo.goal.combo', 'Combo x{n}', { n: this.goalCombo })}`;
    a.classList.toggle('ok', this.goalRingOk);
    b.classList.toggle('ok', this.goalComboOk);
  }

  private checkGoals(): void {
    let done = false;
    if (!this.goalRingOk && this.depth >= this.goalRing) done = this.goalRingOk = true;
    if (!this.goalComboOk && this.combo >= this.goalCombo) done = this.goalComboOk = true;
    if (!done) return;
    this.coinsRun += GOAL_COINS;
    this.aviso(`${icon('check', { size: 18 })}+${GOAL_COINS}${icon('coin', { size: 18 })}`);
    audio.unlock2();
    haptic('medium');
    this.renderGoals();
  }


  /** aviso curto e pequeno (ícone + número), embaixo do placar */
  private aviso(html: string): void {
    const m = this.hud.msg;
    m.innerHTML = html;
    m.classList.remove('on');
    void m.offsetWidth;
    m.classList.add('on');
  }

  /* ============================== fim de jogo ============================== */

  private showRevive(): void {
    this.mode = 'over';
    const can = !this.revived && !this.duel && rewardedAvailable();
    if (!can) return this.finish();
    this.el.classList.add('is-over');
    const ov = this.hud.ov;
    ov.innerHTML = `
      <div class="tubo-card tubo-pop">
        <h2>${t('tubo.revive.title', 'Ops! Quase lá')}</h2>
        <p>${t('tubo.revive.text', 'Assista a um vídeo para continuar a queda de onde parou.')}</p>
        <div class="tubo-timer"><i></i></div>
        <button class="tubo-btn tubo-btn-main" data-act="revive">${icon('video', { size: 26 })}<span>${t('tubo.revive.btn', 'Continuar')}</span></button>
        <button class="tubo-btn tubo-btn-ghost" data-act="giveup">${t('tubo.revive.no', 'Agora não')}</button>
      </div>`;
    ov.classList.add('on');
    const bar = ov.querySelector('.tubo-timer i') as HTMLElement;
    bar.addEventListener('animationend', () => {
      if (this.mode === 'over' && ov.querySelector('[data-act="revive"]') && !ov.classList.contains('busy')) this.finish();
    });
  }

  private async tryRevive(b: HTMLElement): Promise<void> {
    if (this.revived) return;
    const ov = this.hud.ov;
    ov.classList.add('busy');
    (b as HTMLButtonElement).disabled = true;
    const ok = await showRewarded();
    ov.classList.remove('busy');
    if (this.dead) return;
    if (!ok) return this.finish();
    this.revived = true;
    ov.classList.remove('on');
    ov.innerHTML = '';
    this.el.classList.remove('is-over');
    // a parede em que bateu estoura e ele segue com alguns segundos de proteção
    const g = this.aneis.find((k) => k.passou && Math.abs(k.s - this.cur.s) < 14);
    if (g) {
      g.quebrou = true;
      this.shatters++;
      this.cena.estoura(g, 12);
      audio.crack();
    }
    this.invuln = 3;
    this.tonto = 0;
    this.vel = 6;
    this.ritmo = 0.5;
    this.alvo = this.cur.a;
    this.mode = 'play';
  }

  private finish(): void {
    if (this.credited) return this.showResults();
    this.mode = 'over';
    this.duel?.finish(this.score);
    const base = this.coinsRun;
    const hook = (window as unknown as { petCoinBonus?: (n: number) => number }).petCoinBonus;
    let bonus = 0;
    try {
      bonus = typeof hook === 'function' ? Math.max(0, Math.round(hook(base) || 0)) : 0;
    } catch {
      bonus = 0;
    }
    const total = base + bonus;
    if (total > 0) addCoins(total);
    this.credited = Math.max(1, total);
    try {
      if (this.depth > (Number(localStorage.getItem(DEPTH_KEY) || 0) || 0)) localStorage.setItem(DEPTH_KEY, String(this.depth));
    } catch {
      /* */
    }
    this.newBest = this.score > this.best;
    if (this.newBest && this.best > 0) celebrateRecord(t('record.pts', '{n} pontos', { n: fmt(this.score) }));
    if (this.newBest) {
      this.best = this.score;
      try {
        localStorage.setItem(BEST_KEY, String(this.best));
      } catch {
        /* */
      }
    }
    reportRun({
      game: 'tubo',
      score: this.score,
      coins: total,
      durationSec: Math.round(this.tempo),
      stats: { rings: this.depth, maxCombo: this.maxCombo, shatters: this.shatters, coinsCollected: base },
    });
    this.bonus = bonus;
    this.showResults();
  }

  private newBest = false;
  private bonus = 0;
  private doubled = false;

  private showResults(): void {
    this.el.classList.add('is-over');
    const ov = this.hud.ov;
    const base = this.coinsRun;
    const canDouble = base > 0 && !this.doubled && rewardedAvailable();
    ov.innerHTML = `
      <div class="tubo-card tubo-pop">
        <h2>${t('tubo.over.title', 'Fim da queda!')}</h2>
        ${this.newBest && this.score > 0 ? `<div class="tubo-badge">${icon('crown', { size: 20 })}${t('tubo.over.newBest', 'Novo recorde!')}</div>` : ''}
        <div class="tubo-big">${fmt(this.score)}</div>
        <div class="tubo-sub">${t('tubo.over.best', 'Recorde: {n}', { n: fmt(this.best) })}</div>
        <div class="tubo-stats">
          <div><span>${t('tubo.over.rings', 'Anéis')}</span><b>${fmt(this.depth)}</b></div>
          <div><span>${t('tubo.over.combo', 'Maior combo')}</span><b>x${fmt(this.maxCombo)}</b></div>
          <div><span>${t('tubo.over.coins', 'Moedas')}</span><b class="tubo-coinval">${icon('coin', { size: 18 })}${fmt(base * (this.doubled ? 2 : 1) + this.bonus)}</b></div>
        </div>
        <div class="tubo-acts">${canDouble ? `<button class="tubo-btn tubo-btn-gold" data-act="double">${icon('video', { size: 24 })}<span>${t('tubo.over.double', 'Dobrar moedas')}</span></button>` : ''}
        ${this.duel ? '' : `<button class="tubo-btn tubo-btn-main" data-act="again">${icon('refresh', { size: 24 })}<span>${t('tubo.over.again', 'Jogar de novo')}</span></button>`}
        <button class="tubo-btn tubo-btn-ghost" data-act="home">${icon('home', { size: 22 })}<span>${t('tubo.over.home', 'Voltar')}</span></button></div>
      </div>`;
    ov.classList.add('on');
  }

  private async tryDouble(b: HTMLElement): Promise<void> {
    if (this.doubled) return;
    (b as HTMLButtonElement).disabled = true;
    const ok = await showRewarded();
    if (this.dead) return;
    if (ok) {
      this.doubled = true;
      addCoins(this.coinsRun);
      audio.cash();
      hapticSuccess();
    }
    this.showResults();
  }

  /* ============================== pausa / saída ============================== */

  /** partida começada e ainda não acabou — para o "Sair do jogo?" do hub */
  inMatch(): boolean {
    return (this.mode === 'paused' ? this.prevMode : this.mode) === 'play';
  }

  private togglePause(): void {
    if (this.mode === 'paused') this.resume();
    else this.pause(true);
  }

  /**
   * Pausa. Chamado pelo hub (voltar / app em segundo plano) sem cartão próprio: o hub já mostra
   * "Sair do jogo?" e os dois cartões ficavam um atrás do outro. O botão de pausa do HUD usa o cartão.
   */
  pause(card = false): void {
    if (this.mode === 'paused' && !card) {
      this.hud.ov.classList.remove('on');
      this.hud.ov.innerHTML = '';
      return;
    }
    if (this.mode !== 'play' && this.mode !== 'ready') return;
    this.prevMode = this.mode;
    this.mode = 'paused';
    this.som.nivel(0, 0);
    if (!card) return;
    const ov = this.hud.ov;
    ov.innerHTML = `
      <div class="tubo-card tubo-pop">
        <h2>${t('tubo.paused', 'Pausado')}</h2>
        <div class="tubo-acts"><button class="tubo-btn tubo-btn-main" data-act="resume">${icon('play', { size: 24 })}<span>${t('tubo.resume', 'Continuar')}</span></button>
        <button class="tubo-btn tubo-btn-ghost" data-act="quit">${icon('home', { size: 22 })}<span>${t('tubo.quit', 'Sair')}</span></button></div>
      </div>`;
    ov.classList.add('on');
  }

  resume(): void {
    if (this.mode !== 'paused') return;
    this.mode = this.prevMode;
    this.hud.ov.classList.remove('on');
    this.hud.ov.innerHTML = '';
    this.last = 0;
    this.ritmo = 0.15; // volta devagar e acelera em 1 s: dá tempo de se achar
    this.alvo = this.cur.a;
    this.dedo = null;
  }

  private onClick = (e: Event): void => {
    const b = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (!b) return;
    e.stopPropagation();
    const act = b.dataset.act;
    audio.click();
    if (act === 'pause') this.togglePause();
    else if (act === 'resume') this.resume();
    else if (act === 'quit') this.quit();
    else if (act === 'revive') void this.tryRevive(b);
    else if (act === 'giveup') this.finish();
    else if (act === 'double') void this.tryDouble(b);
    else if (act === 'again') {
      this.reset();
      void this.comeca();
    } else if (act === 'home') this.destroyAndExit();
  };

  private quit(): void {
    // sair no meio conta como partida encerrada (moedas coletadas não se perdem)
    if (this.prevMode !== 'ready' && !this.credited && (this.score > 0 || this.coinsRun > 0)) {
      this.mode = 'over';
      this.finish();
      return;
    }
    this.destroyAndExit();
  }

  private destroyAndExit(): void {
    this.destroy();
    this.exitFn();
  }

  destroy(): void {
    if (this.dead) return;
    this.duel?.leave();
    // saiu pelo "Sair do jogo?" do hub no meio da descida ou na tela de "Continuar": as moedas coletadas não podem sumir
    const m = this.mode === 'paused' ? this.prevMode : this.mode;
    if (m !== 'ready' && !this.credited && (this.score > 0 || this.coinsRun > 0)) {
      try {
        this.finish();
      } catch (e) {
        console.warn('[tubo] crédito na saída', e);
      }
    }
    this.dead = true;
    cancelAnimationFrame(this.raf);
    for (const f of this.offs) f();
    this.offs.length = 0;
    this.som.desliga();
    this.cena.solta();
    this.el.remove();
    audio.setIntensity(0);
  }

  /* ============================== laço ============================== */

  private loop = (now: number): void => {
    if (this.dead) return;
    this.raf = requestAnimationFrame(this.loop);
    if (!this.limiter.shouldRender(now)) return;
    const frameMs = this.last ? now - this.last : 16.7;
    this.last = now;
    if (!this.pronta) return; // materiais ainda compilando (atrás do menu)
    const t0 = performance.now();
    const parado = this.mode === 'paused';
    if (!parado) {
      this.resto += Math.min(0.1, frameMs / 1000);
      let n = 0;
      while (this.resto >= DT && n++ < 14) {
        this.resto -= DT;
        for (const k of CAMPOS) this.ant[k] = this.cur[k];
        this.anda();
      }
      if (n >= 14) this.resto = 0;
      if (this.mode === 'dead' && this.deadT > 0.95) this.showRevive();
      if (this.mode === 'play' || this.mode === 'dead') this.criaAneis();
    }
    const f = this.resto / DT;
    const q = this.fila;
    for (const k of CAMPOS) q[k] = this.ant[k] + (this.cur[k] - this.ant[k]) * f;
    q.vel = Math.max(0, this.vel);
    q.tonto = this.tonto;
    q.escudo = this.escudoEsc;
    q.turbo = this.turboEsc;
    q.treme = this.treme;
    q.evento = this.eventos.length ? this.eventos[0] : -1e9;
    q.parado = parado || this.mode === 'over';
    this.cena.desenha(q, parado ? 0 : Math.min(0.1, frameMs / 1000));
    if (this.mode === 'ready' ? this.conta++ % 6 === 0 : this.cena.foco) this.foca();
    this.syncHud();
    const work = performance.now() - t0;
    if (this.medida && !parado) {
      this.medida.quadro.push(frameMs);
      this.medida.trabalho.push(work);
    }
    if (!document.hidden && !parado) this.quality.sample(frameMs, work);
  };
  /** um passo fixo de 1/120 s */
  private anda(): void {
    const c = this.cur;
    const jogando = this.mode === 'play';
    this.ritmo += (1 - this.ritmo) * DT * 2.6;
    const dt = DT * (jogando ? this.ritmo : 1);
    if (jogando) this.tempo += dt;

    // descida
    const alvoV = jogando ? veloc(this.depth) * (this.fire > 0 ? 1.3 : 1) : this.mode === 'ready' ? 9 : 0;
    this.vel += (alvoV - this.vel) * dt * (this.mode === 'dead' ? 2.6 : 1.5);
    const s0 = c.s;
    c.s += this.vel * dt;

    // comando → velocidade de giro. O Bloop tem peso: leva um instante para pegar e para largar o giro.
    let quer = 0;
    let lerdo = 0.2;
    const lado = this.botao || (this.teclas.has('d') ? 1 : 0) - (this.teclas.has('e') ? 1 : 0);
    const d = this.dedo;
    if (jogando) {
      if (this.piloto) this.pilota();
      if (d && d.modo === '?' && performance.now() - d.t0 > 120) d.modo = 'segura';
      if (lado || d?.modo === 'segura') {
        quer = (lado || d!.lado) * GIRO;
        lerdo = 0.11;
        this.alvo = c.a;
      } else if (d?.modo === 'puxa' || this.piloto) {
        quer = Math.max(-6, Math.min(6, (this.alvo - c.a) * 10));
        lerdo = 0.05;
      }
      if (quer && this.mexeu < 1.2) {
        this.mexeu += dt;
        if (this.mexeu >= 1.2) this.hud.hint.classList.remove('on');
      }
    } else if (this.mode === 'ready') quer = Math.sin(c.s * 0.045) * 0.55;
    this.om += (quer - this.om) * (1 - Math.exp(-dt / lerdo));
    c.a += this.om * dt;

    // câmera: mola quase crítica atrás do Bloop (o tubo gira com inércia e assenta sem tranco)
    this.omRola += ((c.a - c.rola) * 62 - this.omRola * 14.5) * dt;
    c.rola += this.omRola * dt;
    c.tomba += (Math.max(-1, Math.min(1, this.om / 3)) - c.tomba) * dt * 9;
    const vira = this.mode === 'ready' ? Math.PI + Math.sin(c.s * 0.06) * 0.5 : this.mode === 'over' || this.mode === 'dead' ? Math.PI * 0.9 : 0;
    c.vira += (vira - c.vira) * dt * 5;
    this.vAmassa += (-230 * c.amassa - 13 * this.vAmassa) * dt;
    c.amassa = Math.max(-0.3, Math.min(0.42, c.amassa + this.vAmassa * dt));
    this.vSalto -= this.gSalto * dt;
    c.salto += this.vSalto * dt;
    if (c.salto <= 0) {
      c.salto = 0;
      this.vSalto = 0;
    }

    if (this.invuln > 0) this.invuln -= dt;
    if (this.fire > 0) this.fire = Math.max(0, this.fire - dt);
    this.treme = Math.max(0, this.treme - dt * 2.4);
    if (this.mode === 'dead') this.deadT += dt;
    const piscaFim = this.invuln > 0 && this.invuln < 0.7 && Math.sin(this.invuln * 40) < 0;
    const esc = (this.shield || this.invuln > 0) && !piscaFim ? 1 : 0;
    this.escudoEsc += (esc - this.escudoEsc) * Math.min(1, dt * 12);
    if (this.escudoEsc < 0.02) this.escudoEsc = 0;
    this.turboEsc += ((this.fire > 0 ? 1 : 0) - this.turboEsc) * dt * 4;
    this.som.nivel(this.mode === 'over' ? 0 : Math.max(0, this.vel) / 27, Math.abs(this.om) / 5);
    if (!jogando) return;

    // moedas, escudos e anéis cruzados neste passo
    for (const g of this.aneis) {
      if (g.s > c.s + 12) break;
      for (const it of g.itens) {
        if (it.pego || it.s > c.s || it.s <= s0 - 0.001) continue;
        const perto = Math.abs(volta(c.a - it.a));
        if (perto < (this.fire > 0 ? 0.95 : 0.46)) this.pega(it);
      }
      if (!g.passou && g.s - 0.75 <= c.s) {
        this.passa(g);
        if (this.mode !== 'play') return;
      }
    }
    // portal: estouro de boas-vindas e o nome curto do bioma
    for (const z of this.zonas)
      if (z.s > s0 && z.s <= c.s) {
        this.cena.festa(z.s, z.b, this.vel);
        this.vAmassa -= 3;
        audio.gem();
        haptic('medium');
        this.hud.zone.textContent = ZONES[z.b].name();
        this.hud.zone.classList.remove('on');
        void this.hud.zone.offsetWidth;
        this.hud.zone.classList.add('on');
      }
    // acontecimento do bioma: pulo na boia, estouro e o bando que passa (nunca atrapalha o caminho)
    if (this.eventos.length && this.eventos[0] > s0 && this.eventos[0] <= c.s) {
      const b = this.biomaEm(c.s);
      const e = this.cena.jeitoDe(b);
      if (c.salto <= 0) this.vSalto = e.pulo;
      this.gSalto = b === 9 ? 13 : 30;
      this.cena.festa(c.s, b, this.vel, 1.3);
      if (e.treme) this.tremor(e.treme);
      audio.perfect(4);
    }
    if (this.eventos.length && this.eventos[0] < c.s - 60) this.eventos.shift();
  }
  /** no espaço o pulo é de pouca gravidade */
  private gSalto = 30;

  /** testes e medição: gira até o próximo arco como uma criança que segue as setas */
  private pilota(): void {
    const g = this.aneis.find((k) => !k.passou);
    if (g && g.s - this.cur.s < 26) this.alvo = this.cur.a + volta(g.c - this.cur.a);
  }

  private pega(it: { s: number; a: number; escudo: boolean; pego: boolean }): void {
    it.pego = true;
    if (it.escudo) {
      this.shield = true;
      this.cena.faisca(it.s, it.a, RAIO - 1, '#9fe8ff', 14, this.vel);
      audio.gem();
      return;
    }
    // economia equilibrada entre jogos (nov/2026): moeda do tubo vale 3
    this.coinsRun += COIN_VALUE;
    this.cena.faisca(it.s, it.a, RAIO - 0.9, '#ffd76a', 7, this.vel);
    audio.coin(this.coinsRun);
  }

  /* ============================== HUD ============================== */

  private syncHud(): void {
    const h = this.hud;
    const s = this.shown;
    if (s.score !== this.score) {
      s.score = this.score;
      h.score.textContent = fmt(this.score);
    }
    if (s.depth !== this.depth) {
      s.depth = this.depth;
      h.depth.textContent = t('tubo.hud.depth', 'Anel {n}', { n: fmt(this.depth) });
    }
    if (s.coins !== this.coinsRun) {
      s.coins = this.coinsRun;
      h.coins.textContent = fmt(this.coinsRun);
    }
    // cada arco seguido acende uma luz; cheias, vira Turbo
    const on = this.fire > 0;
    const c = on ? TURBO_EM : this.combo < TURBO_EM ? this.combo : Math.floor((((this.combo - TURBO_EM) % 8) * TURBO_EM) / 8);
    if (s.combo !== c || s.fire !== on) {
      s.combo = c;
      s.fire = on;
      h.combo.querySelectorAll('i').forEach((e, i) => e.classList.toggle('on', i < c));
      h.combo.classList.toggle('hot', on);
    }
    const sh = this.shield;
    if (s.shield !== sh) {
      s.shield = sh;
      h.shield.classList.toggle('on', sh);
    }
  }
}

export async function launch(root: HTMLElement, exit: () => void): Promise<MiniGameHandle> {
  return new TuboGame(root, exit);
}
