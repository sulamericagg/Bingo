/**
 * Joystick flutuante: aparece onde o polegar toca dentro da zona (esquerda por padrão; troca de lado
 * no modo canhoto). Zona morta radial, curva expo para controle fino, saída suavizada por mola
 * criticamente amortecida, raio que acompanha o tamanho físico da tela, volta ao centro suave.
 */
import { tap } from '../../core/haptics';
import { edges, ensureTouchCss } from './css';
import { padStick, vin } from '../input/state';
import { ergo } from './ergo';
import { controls, JOY_MUL, onControlsChange } from './settings';
import { Spring2 } from './spring';
import { surfaceOf, type TouchClaimer } from './surface';

export interface JoystickOptions {
  /** lado "natural" do joystick; o modo canhoto inverte. Padrão 'left'. */
  side?: 'left' | 'right';
  /** fração da largura ocupada pela zona (0..1). Padrão 0.5 */
  zoneWidth?: number;
  /** fração superior da altura que NÃO conta como zona (topo do HUD). Padrão 0.25 */
  zoneTop?: number;
  /** zona personalizada (substitui side/zoneWidth/zoneTop) — coordenadas relativas à superfície */
  zone?: (x: number, y: number, rect: DOMRect) => boolean;
  /** zona morta (fração do raio). Padrão 0.1 */
  deadZone?: number;
  /** curva expo 0 (linear) … 1 (cúbica). Padrão 0.35 */
  expo?: number;
  /** ω da mola de saída (rad/s). Padrão 30 (≈0,13 s) */
  smoothing?: number;
  /** mostra um anel apagado na posição de descanso quando ninguém toca. Padrão true */
  hint?: boolean;
  /** também aceita mouse (desktop). Padrão false */
  mouse?: boolean;
  /** prioridade no roteador (joystick > olhar). Padrão 10 */
  priority?: number;
  /** vibração leve ao começar. Padrão true */
  haptic?: boolean;
  /** limite (px a partir da borda do lado do joystick) para a borda de dentro do anel em descanso —
   *  ex.: não encostar na barra de itens centralizada. Padrão: sem limite */
  homeMax?: () => number;
  /** centro do anel em descanso escolhido pelo jogo (relativo à superfície); null = posição dos Ajustes */
  homeAt?: (rect: DOMRect, radius: number) => { x: number; y: number } | null;
  /** corrida: empurrar para a frente além do anel = correr; arrastar até o cadeado e soltar = correr
   *  sozinho até tocar no direcional de novo. Lido em JoyState.run. Padrão false */
  run?: boolean;
}

export interface JoyState {
  /** -1..1, direita + */
  x: number;
  /** -1..1, para BAIXO + (tela). Use -y para "frente". */
  y: number;
  /** 0..1 */
  mag: number;
  /** dedo encostado */
  active: boolean;
  /** correndo (só com a opção `run`): empurrou até o fim ou travou */
  run: boolean;
}

/** distância do centro (× raio) em que começa a correr e em que trava */
const RUN_AT = 1.02;
const RUN_OFF = 0.86;
const LOCK_AT = 1.72;
/** centro do cadeado (× raio acima do centro) */
const LOCK_Y = 1.95;
const LOCK_SVG =
  '<svg viewBox="0 0 48 48" fill="none" stroke-linecap="round" stroke-linejoin="round"><path class="rl-man" d="M27.5 9.5a3.6 3.6 0 1 0 .1 0M17 20l7-3.5 5 3 2.5 5h5M24 17l-3.5 9.5 6 4-1.5 9M20.5 27l-3.5 5.5H10" stroke="#fff" stroke-width="4.2"/><g class="rl-lock"><rect x="28" y="30" width="15" height="11.5" rx="3" fill="#ffcf2e" stroke="#2a1604" stroke-width="2.4"/><path d="M31.5 30v-3.2a4 4 0 0 1 8 0V30" stroke="#2a1604" stroke-width="3"/></g></svg>';

/** raio máx. em px CSS: ~11 mm físicos, ajustado pelo tamanho da tela e pela preferência */
export function joyRadius(): number {
  const short = Math.min(window.innerWidth, window.innerHeight);
  // px CSS por mm ≈ 96/25.4 em telas de celular Android (densidade normalizada pelo WebView)
  const mm = 96 / 25.4;
  const base = Math.max(46, Math.min(84, Math.max(11 * mm, short * 0.12)));
  return base * 1.2 * JOY_MUL[controls.joySize] * ergo().scale; // o analógico encolhe menos que os botões: precisa de curso
}

export class Joystick implements TouchClaimer {
  readonly priority: number;
  readonly el: HTMLDivElement;
  private ring: HTMLDivElement;
  private knob: HTMLDivElement;
  private o: Required<Omit<JoystickOptions, 'zone' | 'homeAt'>> & Pick<JoystickOptions, 'zone' | 'homeAt'>;
  private pid = -1;
  private ox = 0;
  private oy = 0;
  /** alvo cru já com zona morta/curva */
  private tx = 0;
  private ty = 0;
  /** posição visual do knob (px) */
  private kx = 0;
  private ky = 0;
  private out: Spring2;
  private vis = new Spring2(36);
  private last = 0;
  private raf = 0;
  private runEl: HTMLDivElement | null = null;
  private runOn = false;
  private arm = false;
  private lockOn = false;
  private R = 60;
  private enabled = true;
  private unsub: () => void;
  constructor(
    readonly surface: HTMLElement,
    opts: JoystickOptions = {},
  ) {
    ensureTouchCss();
    this.o = { side: 'left', zoneWidth: 0.5, zoneTop: 0.25, deadZone: 0.1, expo: 0.35, smoothing: 30, hint: true, mouse: false, priority: 10, haptic: true, homeMax: () => Infinity, run: false, ...opts };
    this.priority = this.o.priority;
    this.out = new Spring2(this.o.smoothing);
    if (getComputedStyle(surface).position === 'static') surface.style.position = 'relative';
    this.el = document.createElement('div');
    this.el.className = 'tc-joy';
    this.el.innerHTML = '<div class="tc-ring"></div><div class="tc-knob"></div>';
    this.ring = this.el.firstElementChild as HTMLDivElement;
    this.knob = this.el.lastElementChild as HTMLDivElement;
    if (this.o.run) {
      this.runEl = document.createElement('div');
      this.runEl.className = 'tc-run';
      this.runEl.innerHTML = LOCK_SVG;
      this.el.appendChild(this.runEl);
    }
    surface.appendChild(this.el);
    surfaceOf(surface).add(this);
    this.layout();
    this.unsub = onControlsChange(() => this.layout());
    window.addEventListener('resize', this.layout);
  }
  /** lado efetivo (considera canhoto) */
  get side(): 'left' | 'right' {
    return controls.lefty ? (this.o.side === 'left' ? 'right' : 'left') : this.o.side;
  }
  private layout = () => {
    this.R = joyRadius();
    const R = this.R,
      k = R * 0.46;
    Object.assign(this.ring.style, { width: R * 2 + 'px', height: R * 2 + 'px', left: -R + 'px', top: -R + 'px' });
    Object.assign(this.knob.style, { width: k * 2 + 'px', height: k * 2 + 'px', left: -k + 'px', top: -k + 'px' });
    if (this.runEl) this.runEl.style.top = -R * LOCK_Y + 'px';
    if (this.pid < 0) this.placeHome();
  };
  /** correndo travado (o dedo já saiu) */
  get locked(): boolean {
    return this.lockOn;
  }
  /** solta a trava de corrida (abriu menu, entrou na água, virou outro controle…) */
  unlock(): void {
    if (!this.lockOn && !this.runOn) return;
    this.lockOn = this.runOn = this.arm = false;
    if (this.pid < 0) this.tx = this.ty = this.kx = this.ky = 0;
    this.paintRun();
    this.loop();
  }
  private paintRun(): void {
    const e = this.el.classList;
    e.toggle('running', this.runOn);
    e.toggle('arm', this.arm);
    e.toggle('locked', this.lockOn);
  }
  private homeX = 0;
  private homeY = 0;
  /** posição de descanso (Ajustes → Controles → Posição), sempre bem dentro da tela */
  private calcHome(): void {
    const r = this.surface.getBoundingClientRect();
    const R = this.R,
      p = controls.joyPos;
    const h = this.o.homeAt?.(r, R);
    if (h) {
      this.homeX = h.x;
      this.homeY = h.y;
      return;
    }
    const E = edges();
    const ed = this.side === 'left' ? E.l : E.r;
    const fx = Math.max(R + ed + 8, Math.min(r.width / 2 - R * 0.5, p.x * r.width, this.o.homeMax() - R - 6));
    this.homeX = this.side === 'left' ? fx : r.width - fx;
    this.homeY = Math.max(r.height * 0.3 + R, Math.min(r.height - R - E.b - 8, p.y * r.height));
  }
  private placeHome(): void {
    this.calcHome();
    this.el.style.transform = `translate(${this.homeX}px,${this.homeY}px)`;
    this.el.classList.toggle('idle', (this.o.hint || controls.joyMode === 'fixed') && this.enabled);
  }
  wants(e: PointerEvent, x: number, y: number, rect: DOMRect): boolean {
    if (!this.enabled || this.pid >= 0) return false;
    if (e.pointerType === 'mouse' && !this.o.mouse) return false;
    if (this.o.zone) return this.o.zone(x, y, rect);
    if (y < rect.height * this.o.zoneTop) return false;
    // faixa da barra de navegação do sistema: não começa joystick ali
    const E = edges();
    if (x < E.l * 0.5 || x > rect.width - E.r * 0.5 || y > rect.height - E.b * 0.5) return false;
    const w = rect.width * this.o.zoneWidth;
    if (this.side === 'left' ? x >= w : x <= rect.width - w) return false;
    // só em volta do anel (do canto até ~2,3 raios além do centro): o resto da tela é de olhar e dos botões
    this.calcHome();
    const reach = this.R * 2.3;
    const inner = this.side === 'left' ? x - this.homeX : this.homeX - x;
    return inner < reach && this.homeY - y < reach;
  }
  down(e: PointerEvent, x: number, y: number): void {
    this.pid = e.pointerId;
    if (this.lockOn) this.unlock();
    this.ox = x;
    this.oy = y;
    // Fixo: usa a base parada se o polegar caiu nela; caiu longe → base vem até o dedo
    // (nunca começa "puxando" para o lado errado).
    let fixed = false;
    if (controls.joyMode === 'fixed') {
      this.calcHome();
      if (Math.hypot(x - this.homeX, y - this.homeY) < this.R * 1.1) {
        this.ox = this.homeX;
        this.oy = this.homeY;
        fixed = true;
      }
    }
    this.tx = this.ty = 0;
    this.vis.reset();
    this.kx = this.ky = 0;
    this.el.style.transform = `translate(${this.ox}px,${this.oy}px)`;
    this.el.classList.add('on');
    this.el.classList.remove('idle');
    this.last = performance.now();
    if (this.o.haptic) tap('light');
    if (fixed) this.move(e, x, y);
    this.loop();
  }
  move(e: PointerEvent, x: number, y: number): void {
    if (e.pointerId !== this.pid) return;
    this.read(); // avança a mola até agora antes de trocar o alvo
    let dx = x - this.ox,
      dy = y - this.oy;
    const d = Math.hypot(dx, dy),
      R = this.R;
    if (this.o.run) {
      // para a frente (até ~55° de lado); histerese para não piscar na borda
      const fwd = -dy > d * 0.57;
      const run = fwd && d > R * (this.runOn ? RUN_OFF : RUN_AT);
      const arm = run && d > R * LOCK_AT && -dy > d * 0.85;
      if (run !== this.runOn || arm !== this.arm) {
        if ((run && !this.runOn) || (arm && !this.arm)) tap(arm ? 'medium' : 'light');
        this.runOn = run;
        this.arm = arm;
        this.paintRun();
      }
    }
    // arrastou muito além do anel: o anel acompanha o dedo (não "trava" na borda)
    const far = R * (this.o.run && -dy > d * 0.57 ? 2.4 : 1.5);
    if (d > far) {
      const f = (d - far) / d;
      this.ox += dx * f;
      this.oy += dy * f;
      dx = x - this.ox;
      dy = y - this.oy;
      this.el.style.transform = `translate(${this.ox}px,${this.oy}px)`;
    }
    const dd = Math.hypot(dx, dy);
    const cl = dd > R ? R / dd : 1;
    this.kx = dx * cl;
    this.ky = dy * cl;
    // radial: zona morta e curva sobre a magnitude, direção preservada
    const n = Math.min(1, dd / R);
    // crianças pequenas: zona morta um pouco maior (dedo treme mais) — ./ergo.ts
    const dz = Math.max(this.o.deadZone, ergo().deadZone);
    let m = n <= dz ? 0 : (n - dz) / (1 - dz);
    m = (1 - this.o.expo) * m + this.o.expo * m * m * m;
    this.tx = dd > 0 ? (dx / dd) * m : 0;
    this.ty = dd > 0 ? (dy / dd) * m : 0;
  }
  up(): void {
    this.read();
    this.pid = -1;
    this.lockOn = this.arm;
    this.runOn = this.lockOn;
    this.arm = false;
    this.tx = this.kx = 0;
    this.ty = this.lockOn ? -1 : 0;
    this.ky = this.lockOn ? -this.R : 0;
    if (this.runEl) this.paintRun();
    this.el.classList.remove('on');
    this.loop();
  }
  private loop = () => {
    cancelAnimationFrame(this.raf);
    const tick = (ts: number) => {
      const dt = Math.min(0.05, (ts - (this.lastVis || ts)) / 1000);
      this.lastVis = ts;
      if (this.pid >= 0 || this.lockOn) this.vis.reset(this.kx, this.ky);
      else this.vis.step(0, 0, dt || 1 / 60);
      this.knob.style.transform = `translate(${this.vis.x.toFixed(1)}px,${this.vis.y.toFixed(1)}px)`;
      this.read();
      if (this.lockOn && this.pid < 0) {
        // travado: parado na tela, sem laço rodando
        this.lastVis = 0;
        this.placeHome();
        return;
      }
      const settled = this.pid < 0 && Math.abs(this.vis.x) + Math.abs(this.vis.y) < 0.3 && Math.abs(this.out.x) + Math.abs(this.out.y) < 0.01;
      if (settled) {
        this.out.reset();
        this.vis.reset();
        this.knob.style.transform = '';
        this.lastVis = 0;
        this.placeHome();
        return;
      }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  };
  private lastVis = 0;
  /** o analógico do controle está mandando (ninguém toca na tela) */
  private padOn = false;
  /**
   * Controle (Gamepad API): sem dedo na tela, o analógico do controle vira o alvo do joystick —
   * esquerdo para joysticks do lado esquerdo, direito para os do lado direito (braço da escavadeira etc.).
   * Só vale com o jogo "valendo" (src/ui/input/state.ts `vin.play`).
   */
  private padIn(): void {
    if (!this.enabled) return;
    const right = this.o.side === 'right';
    const now = performance.now();
    if (right) {
      // joystick direito condicional (zona própria): só "pega" o analógico quando a zona dele está valendo
      if (this.o.zone) {
        const r = this.surface.getBoundingClientRect();
        if (!this.o.zone(r.width * 0.78, r.height * 0.72, r)) return;
      }
      vin.rightJoyAt = now;
    } else vin.joyReadAt = now;
    if (this.pid >= 0) return;
    const p = padStick(right ? 'right' : 'left');
    if (p && (p.x !== 0 || p.y !== 0)) {
      const m = Math.min(1, Math.hypot(p.x, p.y));
      const c = ((1 - this.o.expo) * m + this.o.expo * m * m * m) / m;
      this.tx = p.x * c;
      this.ty = p.y * c;
      this.padOn = true;
    } else if (this.padOn) {
      this.padOn = false;
      this.tx = this.ty = 0;
    }
  }
  /** saída suavizada (avança a mola até o instante atual — pode chamar quantas vezes quiser) */
  read(): JoyState {
    this.padIn();
    const now = performance.now();
    const dt = (now - this.last) / 1000;
    this.last = now;
    this.out.step(this.tx, this.ty, dt);
    const x = this.out.x,
      y = this.out.y;
    if (this.o.side !== 'right' && this.enabled) {
      vin.jx = x;
      vin.jy = y;
    }
    return { x, y, mag: Math.min(1, Math.hypot(x, y)), active: this.pid >= 0 || this.padOn || this.lockOn, run: this.runOn };
  }
  /** saída crua (sem mola) — para quem já suaviza por conta própria */
  raw(): JoyState {
    this.padIn();
    if (this.o.side !== 'right' && this.enabled) {
      vin.jx = this.tx;
      vin.jy = this.ty;
    }
    return { x: this.tx, y: this.ty, mag: Math.min(1, Math.hypot(this.tx, this.ty)), active: this.pid >= 0 || this.padOn || this.lockOn, run: this.runOn };
  }
  get active(): boolean {
    return this.pid >= 0 || this.padOn;
  }
  /** recalcula tamanho e posição de descanso (o HUD do jogo mudou) */
  refresh(): void {
    this.layout();
  }
  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) this.reset();
    this.el.style.display = on ? '' : 'none';
    if (on) this.placeHome();
  }
  /** solta o dedo e zera a saída na hora */
  reset(): void {
    this.pid = -1;
    this.padOn = false;
    this.lockOn = this.runOn = this.arm = false;
    if (this.runEl) this.paintRun();
    this.tx = this.ty = this.kx = this.ky = 0;
    this.out.reset();
    this.vis.reset();
    this.knob.style.transform = '';
    this.el.classList.remove('on');
    this.placeHome();
  }
  destroy(): void {
    cancelAnimationFrame(this.raf);
    surfaceOf(this.surface).remove(this);
    this.unsub();
    window.removeEventListener('resize', this.layout);
    this.el.remove();
  }
}

export function createJoystick(surface: HTMLElement, opts?: JoystickOptions): Joystick {
  return new Joystick(surface, opts);
}
