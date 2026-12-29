/* ============================================================
 *  CÂMERA COMUM — o toque: um dedo gira, dois aproximam, roda do mouse também; analógico direito, mouse preso e
 *  giroscópio vêm de graça do LookDrag. O giro só começa em cima da CENA (canvas ou a própria superfície):
 *  botão, painel, texto e qualquer outra peça da interface nunca giram a câmera.
 * ============================================================ */
import { LookDrag, type LookOptions } from '../../ui/touch/look';
import { controls, onControlsChange } from '../../ui/touch/settings';
import type { OrbitCam } from './cam';

export interface OrbitTouchOptions extends LookOptions {
  /** seletor de camadas transparentes do jogo por cima da cena que também podem girar (ex.: '.hud-vazio') */
  through?: string;
}

export class OrbitTouch {
  readonly look: LookDrag;
  private unsub: () => void;
  private on = true;
  constructor(
    readonly surface: HTMLElement,
    public cam: OrbitCam,
    o: OrbitTouchOptions = {},
  ) {
    const { through, ...look } = o;
    this.look = new LookDrag(surface, {
      orbit: true,
      smoothTau: 0,
      accel: 0.25,
      inertia: 0.2,
      accept: (e) => !e || e === surface || e.tagName === 'CANVAS' || (!!through && e.matches(through)),
      ...look,
    });
    surface.addEventListener('wheel', this.wheel, { passive: false });
    const sync = () => (this.cam.calm = controls.calmCam);
    sync();
    this.unsub = onControlsChange(sync);
  }
  private wheel = (e: WheelEvent): void => {
    if (!this.on || (e.target !== this.surface && (e.target as Element).tagName !== 'CANVAS')) return;
    e.preventDefault();
    this.cam.zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0014));
  };
  /** uma vez por quadro, antes de cam.update */
  update(dt: number): void {
    const d = this.look.consume(dt);
    if (!this.on) return;
    this.cam.touching = this.look.active;
    this.cam.up = this.look.sinceUp;
    this.cam.orbit(d[0], d[1], this.look.gliding);
    const k = this.look.consumePinch();
    if (k !== 1) this.cam.zoom(k);
  }
  /** desliga em menu, cabine e cena parada */
  setEnabled(on: boolean): void {
    if (this.on === on) return;
    this.on = on;
    this.look.setEnabled(on);
    if (!on) this.cam.touching = false;
  }
  destroy(): void {
    this.surface.removeEventListener('wheel', this.wheel);
    this.unsub();
    this.look.destroy();
  }
}
