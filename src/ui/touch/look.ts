/**
 * Arrastar para olhar (1ª pessoa). Baseado em DELTA do dedo (não em posição), com:
 *  - acumulação por quadro + suavização sub-quadro (entrega irregular de eventos não vira tremida);
 *  - curva de aceleração (movimento lento = preciso, rápido = gira mais);
 *  - pequena inércia ao soltar; ignora o primeiro "pulo" do toque;
 *  - sensibilidade / inverter Y das preferências; giroscópio opcional;
 *  - multitoque seguro (convive com joystick e botões; um dedo por controle).
 */
import { vin } from '../input/state';
import { ensureTouchCss } from './css';
import { ergo } from './ergo';
import { Gyro } from './gyro';
import { controls, onControlsChange } from './settings';
import { surfaceOf, type TouchClaimer } from './surface';

export interface LookOptions {
  /** radianos por px CSS na sensibilidade "Média". Padrão 0.0055 */
  baseSens?: number;
  /** zona personalizada; padrão: qualquer lugar não pego por outro controle */
  zone?: (x: number, y: number, rect: DOMRect) => boolean;
  /** aceita mouse (arrastar com botão). Padrão true */
  mouse?: boolean;
  /** constante de suavização (s). Padrão 0.016 */
  smoothTau?: number;
  /** ganho extra máximo em movimentos rápidos (0 = sem aceleração). Padrão 0.6 */
  accel?: number;
  /** inércia ao soltar (s). 0 desliga. Padrão 0.09 */
  inertia?: number;
  /** usa giroscópio quando a preferência estiver ligada. Padrão true */
  gyro?: boolean;
  /**
   * câmera que gira em volta (src/3d/orbit): 2 dedos aproximam e afastam (consumePinch), o deslize ao soltar vale
   * em qualquer velocidade e dá o mesmo giro a 30 e a 60 quadros. Padrão false
   */
  orbit?: boolean;
  /** quem pode começar um giro (alvo do toque). Padrão: tudo que não é botão */
  accept?: (target: Element | null) => boolean;
  priority?: number;
}

export class LookDrag implements TouchClaimer {
  readonly priority: number;
  private o: Required<Omit<LookOptions, 'zone' | 'accept'>> & Pick<LookOptions, 'zone' | 'accept'>;
  /** 2º dedo (só no modo orbit) */
  private pid2 = -1;
  private lx2 = 0;
  private ly2 = 0;
  private gap = 0;
  private pinch = 1;
  private out: [number, number] = [0, 0];
  private pid = -1;
  private lx = 0;
  private ly = 0;
  private first = true;
  /** deltas ainda não entregues (px, já com curva) */
  private px = 0;
  private py = 0;
  /** velocidade filtrada (px/s) para a inércia */
  private vx = 0;
  private vy = 0;
  private lastMoveT = 0;
  /** inércia ativa (px/s) */
  private ix = 0;
  private iy = 0;
  private enabled = true;
  private lastConsume = 0;
  private gyro: Gyro | null = null;
  private unsub: () => void;
  constructor(
    readonly surface: HTMLElement,
    opts: LookOptions = {},
  ) {
    ensureTouchCss();
    this.o = { baseSens: 0.0055, mouse: true, smoothTau: 0.016, accel: 0.6, inertia: 0.09, gyro: true, orbit: false, priority: 0, ...opts };
    this.priority = this.o.priority;
    surfaceOf(surface).add(this);
    this.syncGyro();
    this.unsub = onControlsChange(() => this.syncGyro());
  }
  private syncGyro(): void {
    const want = this.o.gyro && controls.gyro && this.enabled;
    if (want && !this.gyro) this.gyro = new Gyro();
    else if (!want && this.gyro) {
      this.gyro.destroy();
      this.gyro = null;
    }
  }
  wants(e: PointerEvent, x: number, y: number, rect: DOMRect): boolean {
    if (!this.enabled || (this.pid >= 0 && (!this.o.orbit || this.pid2 >= 0 || e.pointerType === 'mouse'))) return false;
    if (this.o.accept && !this.o.accept(e.target as Element | null)) return false;
    if (e.pointerType === 'mouse' && !this.o.mouse) return false;
    return this.o.zone ? this.o.zone(x, y, rect) : true;
  }
  down(e: PointerEvent, x: number, y: number): void {
    if (this.pid >= 0) {
      this.pid2 = e.pointerId;
      this.lx2 = x;
      this.ly2 = y;
      this.gap = Math.hypot(x - this.lx, y - this.ly);
      this.vx = this.vy = 0;
      return;
    }
    this.pid = e.pointerId;
    this.lx = x;
    this.ly = y;
    this.first = true;
    this.ix = this.iy = 0;
    this.vx = this.vy = 0;
    this.lastMoveT = e.timeStamp;
  }
  move(e: PointerEvent, x: number, y: number): void {
    if (this.pid2 >= 0) {
      // dois dedos: a abertura aproxima, o meio dos dois gira
      const one = e.pointerId === this.pid;
      if (!one && e.pointerId !== this.pid2) return;
      const dx = (x - (one ? this.lx : this.lx2)) / 2;
      const dy = (y - (one ? this.ly : this.ly2)) / 2;
      if (one) {
        this.lx = x;
        this.ly = y;
      } else {
        this.lx2 = x;
        this.ly2 = y;
      }
      const g = Math.max(24, Math.hypot(this.lx2 - this.lx, this.ly2 - this.ly));
      this.pinch *= Math.max(24, this.gap) / g;
      this.gap = g;
      this.px += dx;
      this.py += dy;
      return;
    }
    if (e.pointerId !== this.pid) return;
    // eventos agrupados dão o caminho completo do dedo entre quadros
    const list = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    const pts = list.length ? list.map((c) => ({ x: x + (c.clientX - e.clientX), y: y + (c.clientY - e.clientY), t: c.timeStamp })) : [{ x, y, t: e.timeStamp }];
    for (const p of pts) {
      const dx = p.x - this.lx,
        dy = p.y - this.ly;
      this.lx = p.x;
      this.ly = p.y;
      if (this.first) {
        // 1º movimento costuma trazer o "touch slop" acumulado: descarta
        this.first = false;
        this.lastMoveT = p.t;
        continue;
      }
      const dtm = Math.max(0.004, (p.t - this.lastMoveT) / 1000);
      this.lastMoveT = p.t;
      const sp = Math.hypot(dx, dy) / dtm; // px/s
      // aceleração: até +accel a partir de ~300 px/s, cheio em ~1500 px/s
      const g = 1 + this.o.accel * Math.min(1, Math.max(0, (sp - 300) / 1200));
      this.px += dx * g;
      this.py += dy * g;
      if (vin.taps > 0) {
        vin.tdx += dx;
        vin.tdy += dy;
      }
      const a = 1 - Math.exp(-dtm / 0.05);
      this.vx += ((dx * g) / dtm - this.vx) * a;
      this.vy += ((dy * g) / dtm - this.vy) * a;
    }
  }
  up(e: PointerEvent | null): void {
    if (this.pid < 0) return;
    if (this.pid2 >= 0 && e) {
      // sai um dedo, o outro continua girando dali, sem pulo
      if (e.pointerId === this.pid) {
        this.pid = this.pid2;
        this.lx = this.lx2;
        this.ly = this.ly2;
      }
      this.pid2 = -1;
      this.first = false;
      this.vx = this.vy = 0;
      this.lastMoveT = e.timeStamp;
      return;
    }
    this.pid = this.pid2 = -1;
    this.upAt = performance.now();
    // inércia só se o dedo ainda se movia ao soltar (e não foi cancelamento/fundo)
    const idle = e ? (e.timeStamp - this.lastMoveT) / 1000 : 1;
    if (e && e.type === 'pointerup' && this.o.inertia > 0 && idle < (this.o.orbit ? 0.09 : 0.05) && Math.hypot(this.vx, this.vy) > (this.o.orbit ? 40 : 250)) {
      this.ix = this.vx;
      this.iy = this.vy;
    }
    this.vx = this.vy = 0;
  }
  /**
   * Chame uma vez por quadro (sem `dt`, mede sozinho): devolve [dYaw, dPitch] em radianos (dYaw + = girar para a direita,
   * dPitch + = olhar para BAIXO, já com inverter-Y aplicado).
   */
  consume(dt?: number): [number, number] {
    const now = performance.now();
    if (dt == null) dt = this.lastConsume ? (now - this.lastConsume) / 1000 : 1 / 60;
    this.lastConsume = now;
    dt = Math.min(0.1, Math.max(0, dt || 0));
    this.gliding = this.pid < 0 && (this.ix !== 0 || this.iy !== 0);
    // inércia decai exponencialmente
    if (this.ix || this.iy) {
      const k = Math.exp(-dt / Math.max(0.001, this.o.inertia));
      const q = this.o.orbit ? this.o.inertia * (1 - k) : dt;
      this.px += this.ix * q;
      this.py += this.iy * q;
      this.ix *= k;
      this.iy *= k;
      if (Math.hypot(this.ix, this.iy) < (this.o.orbit ? 3 : 20)) this.ix = this.iy = 0;
    }
    // entrega uma fração do acumulado (sub-quadro): total conservado, sem degraus
    const f = this.o.smoothTau > 0 ? 1 - Math.exp(-dt / this.o.smoothTau) : 1;
    const ox = this.px * f,
      oy = this.py * f;
    this.px -= ox;
    this.py -= oy;
    if (Math.abs(this.px) < 0.01) this.px = 0;
    if (Math.abs(this.py) < 0.01) this.py = 0;
    const inv = controls.invertY ? -1 : 1;
    const s = this.o.baseSens * controls.lookSens * ergo().lookMul;
    let yaw = ox * s,
      pitch = oy * s * inv;
    if (this.enabled) {
      vin.lookReadAt = now;
      // escala do jogo (quem pede baseSens maior/menor quer o mesmo no mouse e no controle)
      const g = this.o.baseSens / 0.0055;
      // MOUSE PRESO NA MIRA (pointer lock): movimento cru, sem suavização nem aceleração
      if (vin.locked && (vin.mdx !== 0 || vin.mdy !== 0)) {
        const k = 0.0024 * controls.mouseSens * g;
        yaw += vin.mdx * k;
        pitch += vin.mdy * k * inv;
        vin.mdx = vin.mdy = 0;
      }
      // CONTROLE: analógico direito = velocidade de giro (curva fina perto do centro)
      if (vin.mode === 'pad' && vin.play && (vin.rx !== 0 || vin.ry !== 0) && now - vin.rightJoyAt > 250) {
        const m = Math.min(1, Math.hypot(vin.rx, vin.ry));
        const c = Math.pow(m, 1.7) / m;
        const k = controls.padSens * ergo().lookMul * g * dt;
        yaw += vin.rx * c * 3.1 * k;
        pitch += vin.ry * c * 2.0 * k * inv;
      }
    }
    if (this.gyro) {
      const [gy, gp] = this.gyro.consume(dt);
      yaw += gy;
      pitch += gp * (controls.invertY ? -1 : 1);
    }
    if (this.o.orbit) {
      this.out[0] = yaw;
      this.out[1] = pitch;
      return this.out;
    }
    return [yaw, pitch];
  }
  /** dois dedos desde a última chamada: 1 = nada, > 1 = fecharam (afastar), < 1 = abriram (aproximar) */
  consumePinch(): number {
    const k = this.pinch;
    this.pinch = 1;
    return k;
  }
  get active(): boolean {
    return this.pid >= 0;
  }
  private upAt = 0;
  /** segundos desde que o dedo saiu */
  get sinceUp(): number {
    return (performance.now() - this.upAt) / 1000;
  }
  /** o giro deste quadro veio do deslize, não do dedo */
  gliding = false;
  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) this.reset();
    this.syncGyro();
  }
  reset(): void {
    this.pid = this.pid2 = -1;
    this.pinch = 1;
    this.px = this.py = this.ix = this.iy = this.vx = this.vy = 0;
  }
  destroy(): void {
    surfaceOf(this.surface).remove(this);
    this.unsub();
    this.gyro?.destroy();
  }
}

export function createLook(surface: HTMLElement, opts?: LookOptions): LookDrag {
  return new LookDrag(surface, opts);
}
