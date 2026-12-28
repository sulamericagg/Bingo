/* ============================================================
 *  VÔLEI BLOOP — comandos: camada de toque compartilhada (src/ui/touch) + teclado + mouse + controle.
 *  Entrega um PIn no MUNDO; `side` = −1 quando este aparelho joga do lado de lá da rede.
 * ============================================================ */
import { bindButton, type BoundButton, FpsControls } from '../../ui/touch';
import type { PIn } from './sim/match';

export type Act = 'act' | 'set' | 'block' | 'dive' | 'jump';
const DEAD = 0.2;
export class VInput {
  readonly ctl: FpsControls;
  private btn: BoundButton[] = [];
  private pressed = new Set<Act>();
  private actHeld = false;
  private keyHeld = false;
  private mouseHeld = false;
  private padHeld = false;
  private padPrev: boolean[] = [];
  /** a barra de espaço pula (difícil) ou age (fácil/normal) */
  spaceJumps = false;
  sk = 0;
  onCam: (() => void) | null = null;
  onPause: (() => void) | null = null;
  /** virou controle/teclado: some a dica de toque */
  device: 'touch' | 'keys' | 'pad' = 'touch';
  constructor(readonly layer: HTMLElement) {
    this.ctl = new FpsControls(layer, { joystick: { zoneWidth: 0.48, zoneTop: 0.24 } });
    window.addEventListener('keydown', this.kd);
    window.addEventListener('keyup', this.ku);
    layer.addEventListener('pointerdown', this.pd);
    window.addEventListener('pointerup', this.pu);
    layer.addEventListener('contextmenu', this.cm);
  }
  bind(el: HTMLElement, a: Act): void {
    this.btn.push(
      bindButton(el, {
        haptic: a === 'act' ? 'medium' : 'light',
        onPress: () => {
          this.device = 'touch';
          this.pressed.add(a);
          if (a === 'act') this.actHeld = true;
        },
        onRelease: () => {
          if (a === 'act') this.actHeld = false;
        },
      }),
    );
  }
  private kd = (e: KeyboardEvent): void => {
    if (e.repeat || (e.target as HTMLElement | null)?.tagName === 'INPUT' || !this.ctl.enabled) return;
    const c = e.code;
    const a: Act | null = c === 'KeyJ' || (c === 'Space' && !this.spaceJumps) ? 'act' : c === 'Space' ? 'jump' : c === 'KeyK' ? 'set' : c === 'KeyL' ? 'block' : c === 'ShiftLeft' || c === 'ShiftRight' ? 'dive' : null;
    if (a) {
      this.device = 'keys';
      this.pressed.add(a);
      if (a === 'act') this.keyHeld = true;
      e.preventDefault();
    } else if (c === 'Digit1' || c === 'Digit2' || c === 'Digit3') this.sk = +c.slice(5);
    else if (c === 'KeyC') this.onCam?.();
    else if (c === 'KeyP') this.onPause?.();
  };
  private ku = (e: KeyboardEvent): void => {
    if (e.code === 'KeyJ' || e.code === 'Space') this.keyHeld = false;
  };
  private pd = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse') return;
    this.device = 'keys';
    if (e.button === 0) {
      this.pressed.add('act');
      this.mouseHeld = true;
    } else if (e.button === 2) this.pressed.add('set');
  };
  private pu = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && e.button === 0) this.mouseHeld = false;
  };
  private cm = (e: Event): void => e.preventDefault();
  private pad(): [number, number] {
    const g = navigator.getGamepads?.()?.find((x) => x && x.connected);
    if (!g) {
      this.padHeld = false;
      return [0, 0];
    }
    const now = g.buttons.map((b) => b.pressed);
    const edge = (i: number) => now[i] && !this.padPrev[i];
    if (this.ctl.enabled) {
      if (edge(0)) this.pressed.add('act');
      if (edge(1)) this.pressed.add('dive');
      if (edge(2)) this.pressed.add('set');
      if (edge(3)) this.pressed.add('block');
      if (edge(5) || edge(4)) this.pressed.add('jump');
      if (edge(8)) this.onCam?.();
      if (edge(9)) this.onPause?.();
      if (edge(14)) this.sk = 1;
      if (edge(12)) this.sk = 2;
      if (edge(15)) this.sk = 3;
      if (now.some(Boolean)) this.device = 'pad';
    }
    this.padHeld = !!now[0];
    this.padPrev = now;
    let x = g.axes[0] ?? 0;
    let y = -(g.axes[1] ?? 0);
    const l = Math.hypot(x, y);
    if (l < DEAD) return [0, 0];
    const k = Math.min(1, (l - DEAD) / (1 - DEAD)) / l;
    x *= k;
    y *= k;
    return [x, y];
  }
  /** escreve os comandos do quadro; bordas só ligam (quem apaga é o passo da simulação) */
  read(out: PIn, side: number): void {
    const [px, py] = this.pad();
    let [x, y] = this.ctl.dir();
    if (Math.hypot(px, py) > Math.hypot(x, y)) (x = px), (y = py);
    out.mx = x * side;
    out.mz = -y * side;
    out.ax = x;
    out.ad = y;
    for (const a of this.pressed) out[a] = true;
    this.pressed.clear();
    out.hold = this.holding;
    if (this.sk) out.sk = this.sk;
    this.sk = 0;
  }
  get holding(): boolean {
    return this.actHeld || this.keyHeld || this.mouseHeld || this.padHeld;
  }
  show(on: boolean): void {
    this.ctl.show(on);
    if (!on) {
      this.pressed.clear();
      this.actHeld = this.keyHeld = this.mouseHeld = false;
      for (const b of this.btn) b.release();
    }
  }
  dispose(): void {
    for (const b of this.btn) b.destroy();
    this.ctl.dispose();
    window.removeEventListener('keydown', this.kd);
    window.removeEventListener('keyup', this.ku);
    this.layer.removeEventListener('pointerdown', this.pd);
    window.removeEventListener('pointerup', this.pu);
    this.layer.removeEventListener('contextmenu', this.cm);
  }
}
