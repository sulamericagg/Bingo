/* ============================================================
 *  NOITES — cabine de quem dirige: volante, pedais, painel, descer e os comandos da máquina.
 *  O desenho de cada botão é a própria peça que ele mexe (a criança reconhece o que montou);
 *  o aro tem a cor do botão que ela ligou na garagem. Teclas 1-4 · controle X, Y, LB, RB · E/B desce.
 * ============================================================ */
import type * as THREE from 'three';
import { PARTS, type Design, type Spec } from '../../3d/builder';
import { CHANNEL } from '../../3d/builder/draw';
import { partObject } from '../../3d/builder/mesh';
import { thumb } from '../../3d/builder/thumbs';
import { t } from '../../i18n';
import { Dash, ensureHudDefs, H3I, pedals, SteerWheel } from '../../ui/hud3d';
import { padStick } from '../../ui/input/state';
import { rawGameMap, setGameMap } from '../../ui/input/gamemap';
import { bindButton } from '../../ui/touch';
import { speak } from './speak';
import { info } from './vehicles';

export class DriveHud {
  readonly el = document.createElement('div');
  private key = '';
  private off: (() => void)[] = [];
  private pics = new Map<number, HTMLCanvasElement>();
  private on = new Set<number>();
  private readonly map0 = rawGameMap('noites');
  private acts = document.createElement('div');
  private peds = document.createElement('div');
  private dashB = document.createElement('div');
  private wheel: SteerWheel;
  private panel = new Dash(40, 'log');
  private lay = 0;
  private held = { gas: false, brake: false };
  private pedOff: (() => void)[] = [];

  constructor(
    private parent: HTMLElement,
    private R: THREE.WebGLRenderer,
    private cb: { act(id: number, on: boolean): void; exit(): void },
  ) {
    ensureHudDefs();
    this.el.className = 'nc-drv h3-root';
    this.el.hidden = true;
    this.acts.className = 'nc-dacts';
    this.peds.className = 'h3-peds';
    this.peds.innerHTML = pedals('nc-brk', 'nc-gas', t('noites.do.brake', 'Freio e ré'), t('noites.do.gas', 'Acelerar'));
    this.dashB.className = 'nc-dash h3-root';
    this.dashB.hidden = true;
    this.dashB.append(this.panel.el);
    this.el.append(this.acts, this.peds);
    parent.append(this.dashB, this.el);
    this.wheel = new SteerWheel(parent, { lift: () => (this.tall() ? 88 * this.s() : 0) });
    this.wheel.setEnabled(false);
    for (const [c, k] of [['.nc-gas', 'gas'], ['.nc-brk', 'brake']] as const)
      this.pedOff.push(bindButton(this.peds.querySelector<HTMLElement>(c)!, { onPress: () => (this.held[k] = true), onRelease: () => (this.held[k] = false) }).destroy);
    window.addEventListener('keydown', this.kd);
    window.addEventListener('keyup', this.ku);
  }
  private tall(): boolean {
    return this.parent.clientHeight > this.parent.clientWidth;
  }
  private s(): number {
    const k = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tc-scale')) || 1;
    return Math.max(0.9, Math.min(1.25, k));
  }
  /** [direção -1..1, acelerador -1..1]: volante e pedais, teclas ou controle */
  input(key: (c: string) => boolean): [number, number] {
    const l = key('KeyA') || key('ArrowLeft');
    const r = key('KeyD') || key('ArrowRight');
    const steer = this.wheel.read(l || r ? (r ? 1 : 0) - (l ? 1 : 0) : undefined);
    let g = (this.held.gas || key('KeyW') || key('ArrowUp') ? 1 : 0) - (this.held.brake || key('KeyS') || key('ArrowDown') ? 1 : 0);
    const p = padStick('left');
    if (!g && p && Math.abs(p.y) > 0.2) g = -p.y;
    return [steer, g];
  }
  dash(S: Spec, speed: number, fuel: number | null, load: number | null, thr: number): void {
    this.panel.setup(Math.max(20, Math.ceil((S.top * 3.6) / 12) * 12), 'log');
    const k = speed * 3.6;
    this.panel.set({ speed: k, fuel, load, gear: k < -1 || (thr < 0 && k < 1) ? 'R' : Math.abs(k) < 1 && !thr ? 'N' : 'D', hand: !thr && Math.abs(k) < 1 });
  }
  private kd = (e: KeyboardEvent): void => {
    if (this.el.hidden || e.repeat) return;
    const n = /^Digit([1-4])$/.exec(e.code);
    const b = n && this.el.querySelectorAll<HTMLElement>('[data-act-id]')[+n[1] - 1];
    if (b) this.press(b, true);
  };
  private ku = (e: KeyboardEvent): void => {
    const n = /^Digit([1-4])$/.exec(e.code);
    const b = n && !this.el.hidden && this.el.querySelectorAll<HTMLElement>('[data-act-id]')[+n[1] - 1];
    if (b) this.press(b, false);
  };
  private press(b: HTMLElement, down: boolean): void {
    const id = Number(b.dataset.actId);
    if (b.dataset.hold) return this.cb.act(id, down);
    if (down) this.cb.act(id, !this.on.has(id));
  }
  /** d = máquina que se dirige (null = a pé); on = comandos ligados; driver = tem o volante */
  set(d: Design | null, on: number[], driver: boolean): void {
    this.on = new Set(on);
    const acts = d && driver ? info(d).spec.actions.slice(0, 4) : [];
    const key = d ? acts.map((a) => a.id + ':' + a.parts[0]).join() + '|' + driver + d.id + d.parts.length : '';
    if (key !== this.key) {
      this.key = key;
      for (const f of this.off) f();
      this.off = [];
      this.acts.replaceChildren();
      this.el.hidden = !d;
      this.peds.hidden = this.dashB.hidden = !d || !driver;
      this.wheel.setEnabled(!!d && driver);
      this.held.gas = this.held.brake = false;
      this.lay = 0;
      const tall = this.tall();
      this.el.classList.toggle('tall', tall);

      setGameMap('noites', d ? { acts: { ...this.map0.acts, secondary: null, inventory: null, drop: null }, pad: { 2: 'Digit1', 3: 'Digit2', 4: 'Digit3', 5: 'Digit4', 1: 'KeyE' } } : this.map0);
      if (d) {
        for (const a of acts) {
          const part = d.parts[a.parts.find((i) => PARTS[d.parts[i].k].fn === a.fn) ?? a.parts[0]];
          const b = document.createElement('button');
          b.className = 'h3-b nc-dact';
          b.dataset.actId = String(a.id);
          if (a.hold) b.dataset.hold = '1';
          const nm = PARTS[part.k].name();
          b.setAttribute('aria-label', nm);
          if (a.color) b.style.setProperty('--ring', '#' + CHANNEL[a.color].toString(16).padStart(6, '0'));
          b.append(this.pic(part.k, part.c));
          this.off.push(
            bindButton(b, {
              onPress: () => {
                speak(nm, { cool: 6000 });
                this.press(b, true);
              },
              onRelease: () => a.hold && this.press(b, false),
            }).destroy,
          );
          this.acts.append(b);
        }
        const x = document.createElement('button');
        x.className = 'h3-b nc-dexit';
        x.dataset.b = 'vexit';
        x.innerHTML = H3I.exit;
        x.setAttribute('aria-label', t('noites.do.vexit', 'Descer'));
        this.off.push(
          bindButton(x, {
            onPress: () => {
              speak(t('noites.do.vexitS', 'Descer do veículo'), { cool: 4000 });
              this.cb.exit();
            },
          }).destroy,
        );
        this.acts.append(x);
      }
    }
    // painel no vão entre o volante e os botões
    if (this.lay-- <= 0 && d && driver) {
      this.lay = 20;
      const x0 = this.parent.getBoundingClientRect().left;
      const l = this.wheel.el.firstElementChild!.getBoundingClientRect().right;
      const r = (this.acts.childElementCount ? this.acts : this.peds).getBoundingClientRect().left;
      const left = this.tall() || l < x0 + 10 ? '50%' : Math.round((l + r) / 2 - x0) + 'px';
      if (this.dashB.style.left !== left) this.dashB.style.left = left;
    }
    this.el.querySelectorAll<HTMLElement>('[data-act-id]').forEach((b) => b.classList.toggle('on', this.on.has(Number(b.dataset.actId))));
  }
  private pic(k: number, c: number): HTMLCanvasElement {
    const id = k * 64 + c;
    let q = this.pics.get(id);
    if (!q) {
      q = document.createElement('canvas');
      thumb(this.R, partObject(k, c, 1), q);
      this.pics.set(id, q);
    }
    const o = document.createElement('canvas');
    o.width = o.height = 128;
    o.getContext('2d')!.drawImage(q, 0, 0);
    return o;
  }
  destroy(): void {
    for (const f of this.off) f();
    setGameMap('noites', this.map0);
    window.removeEventListener('keydown', this.kd);
    window.removeEventListener('keyup', this.ku);
    for (const f of this.pedOff) f();
    this.wheel.destroy();
    this.dashB.remove();
    this.el.remove();
  }
}
