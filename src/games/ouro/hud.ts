/* OURO TRUCK — HUD deitado: volante à esquerda, pedais pequenos à direita, serviços em botões pequenos nas
 * bordas. Cada estado mostra SÓ os seus controles: um único atributo (data-st) manda em tudo. */
import { sfx } from '../../3d/common/sfx';
import { t } from '../../i18n';
import { btn, ensureHudDefs, H3I, pedals, SteerWheel, type H3Icon } from '../../ui/hud3d';
import { bindButton, type BoundButton } from '../../ui/touch';
import { surfaceOf, type TouchClaimer } from '../../ui/touch/surface';
import type { Stop } from '../../3d/road/road';

export type Stage = 'patio' | 'carga' | 'dirigir' | 'conta' | 'fim' | 'nada';
export interface HudOn {
  pause(): void;
  cam(): void;
  lamp(): void;
  wiper(): void;
  horn(on: boolean): void;
  cruise(): void;
  act(): void;
  rescue(): void;
  look(dx: number, dy: number): void;
}
const PIN: Partial<Record<Stop['kind'], H3Icon>> = { station: 'fuel', rest: 'rest', town: 'home', dest: 'flag' };
export class Hud implements TouchClaimer {
  readonly priority = 1;
  readonly el = document.createElement('div');
  readonly held = { gas: false, brake: false };
  private wheel: SteerWheel;
  private btns: BoundButton[] = [];
  private keys = new Set<string>();
  private last: Record<string, string> = {};
  private pid = -1;
  private px = 0;
  private py = 0;
  constructor(
    private root: HTMLElement,
    private on: HudOn,
  ) {
    ensureHudDefs();
    this.el.className = 'ot-hud h3-root';
    this.el.innerHTML = `
      <div class="ot-tl" data-in="dirigir">${btn('ot-s ot-lamp', 'light', t('ouro.lamp', 'Farol'))}${btn('ot-s ot-wip', 'rain', t('ouro.wiper', 'Limpador'))}${btn('ot-s ot-horn', 'horn', t('ouro.horn', 'Buzina'))}</div>
      <div class="ot-tr" data-in="dirigir patio">${btn('ot-s ot-cam', 'camera', t('gb.haul.cam', 'Trocar câmera'))}${btn('ot-s ot-pause', 'pause', t('gb.paused', 'Pausa'))}</div>
      <div class="ot-top" data-in="dirigir"><div class="ot-road"><i></i><span class="ot-pins"></span><span class="ot-me">${H3I.truck}</span></div><b class="ot-km"></b><u class="ot-lim">80</u></div>
      <div class="ot-spd" data-in="dirigir"><b>0</b><small>km/h</small><em>N</em></div>
      <div class="ot-peds h3-peds" data-in="dirigir">${pedals('ot-brk', 'ot-gas', t('gb.brake', 'Freio'), t('gb.gas', 'Acelerar'))}</div>
      <div class="ot-cr" data-in="dirigir">${btn('ot-s ot-cruise', 'cruise', t('gb.haul.cruise', 'Piloto automático'))}</div>
      <button class="ot-go" data-touch-ignore hidden></button>`;
    root.appendChild(this.el);
    const q = (s: string) => this.el.querySelector(s) as HTMLElement;
    const hold = (s: string, f: (v: boolean) => void) =>
      this.btns.push(bindButton(q(s), { onPress: () => (f(true), q(s).classList.add('dn')), onRelease: () => (f(false), q(s).classList.remove('dn')) }));
    hold('.ot-gas', (v) => (this.held.gas = v));
    hold('.ot-brk', (v) => (this.held.brake = v));
    hold('.ot-horn', (v) => on.horn(v));
    const tap = (s: string, f: () => void) => this.btns.push(bindButton(q(s), { onPress: () => (sfx.click(), f()) }));
    tap('.ot-pause', () => on.pause());
    tap('.ot-cam', () => on.cam());
    tap('.ot-lamp', () => on.lamp());
    tap('.ot-wip', () => on.wiper());
    tap('.ot-cruise', () => on.cruise());
    tap('.ot-go', () => on.act());
    this.wheel = new SteerWheel(root, { zone: (x, y, r) => this.stage === 'dirigir' && x < r.width * 0.38 && y > r.height * 0.32, radius: () => Math.round(Math.max(52, Math.min(74, Math.min(root.clientHeight, root.clientWidth) * 0.16))) });
    surfaceOf(root).add(this);
    window.addEventListener('keydown', this.kd);
    window.addEventListener('keyup', this.ku);
    window.addEventListener('blur', this.off);
    this.set('nada');
  }
  stage: Stage = 'nada';
  set(s: Stage): void {
    this.stage = s;
    this.el.dataset.st = s;
    this.el.querySelectorAll<HTMLElement>('[data-in]').forEach((e) => (e.hidden = !e.dataset.in!.split(' ').includes(s)));
    this.wheel.setEnabled(s === 'dirigir');
    this.wheel.el.hidden = s !== 'dirigir';
    if (s !== 'dirigir') this.off();
    this.action(null);
  }
  private off = (): void => {
    this.held.gas = this.held.brake = false;
    this.keys.clear();
    this.on.horn(false);
  };
  /** botão do lugar (descarregar, socorro): um só, embaixo no meio, no lugar do velocímetro */
  action(a: { icon: H3Icon; label: string } | null): void {
    const k = a ? a.icon + a.label : '';
    if (this.last.go === k) return;
    this.last.go = k;
    const b = this.el.querySelector('.ot-go') as HTMLElement;
    b.hidden = !a;
    (this.el.querySelector('.ot-spd') as HTMLElement).hidden = !!a || this.stage !== 'dirigir';
    if (a) {
      b.innerHTML = `${H3I[a.icon]}<span></span>`;
      b.lastElementChild!.textContent = a.label;
    }
  }
  route(stops: Stop[], L: number): void {
    this.el.querySelector('.ot-pins')!.innerHTML = stops
      .filter((s) => s.s > 300 && (s.kind !== 'town' || s.s < L - 400))
      .map((s) => `<span style="left:${((s.s / L) * 100).toFixed(1)}%">${H3I[PIN[s.kind] ?? 'flag']}</span>`)
      .join('');
  }
  private txt(sel: string, s: string): void {
    if (this.last[sel] === s) return;
    this.last[sel] = s;
    this.el.querySelector(sel)!.textContent = s;
  }
  private cls(sel: string, c: string, v: boolean): void {
    const k = sel + c;
    if (this.last[k] === String(v)) return;
    this.last[k] = String(v);
    this.el.querySelector(sel)!.classList.toggle(c, v);
  }
  show(o: { kmh: number; gear: string; s: number; L: number; limit: number; lamp: boolean; wipe: number; cruise: number; cab: boolean }): void {
    this.txt('.ot-spd b', String(Math.round(o.kmh)));
    this.txt('.ot-spd em', o.gear);
    this.txt('.ot-km', Math.max(0, (o.L - o.s) / 1000).toFixed(1) + ' km');
    this.txt('.ot-lim', String(o.limit));
    this.cls('.ot-lim', 'over', o.kmh > o.limit + 6);
    const p = (Math.max(0, Math.min(1, o.s / o.L)) * 100).toFixed(1) + '%';
    if (this.last.p !== p) {
      this.last.p = p;
      (this.el.querySelector('.ot-road>i') as HTMLElement).style.width = p;
      (this.el.querySelector('.ot-me') as HTMLElement).style.left = p;
    }
    this.cls('.ot-lamp', 'on', o.lamp);
    this.cls('.ot-wip', 'on', o.wipe > 0);
    this.cls('.ot-cruise', 'on', o.cruise > 0);
    this.cls('.ot-spd', 'cab', o.cab);
    this.root.classList.toggle('ot-incab', o.cab);
  }
  read(): { steer: number; gas: boolean; brake: boolean } {
    const K = this.keys;
    const l = K.has('ArrowLeft') || K.has('KeyA');
    const r = K.has('ArrowRight') || K.has('KeyD');
    const steer = this.wheel.read(l || r ? +r - +l : undefined);
    return { steer, gas: this.held.gas || K.has('ArrowUp') || K.has('KeyW'), brake: this.held.brake || K.has('ArrowDown') || K.has('KeyS') || K.has('Space') };
  }
  private kd = (e: KeyboardEvent): void => {
    if (this.stage !== 'dirigir' || e.repeat) return;
    this.keys.add(e.code);
    if (e.code === 'KeyC') this.on.cam();
    else if (e.code === 'KeyL') this.on.lamp();
    else if (e.code === 'KeyR') this.on.wiper();
    else if (e.code === 'KeyH') this.on.horn(true);
    else if (e.code === 'KeyF') this.on.cruise();
    else if (e.code === 'KeyE' && this.last.go) this.on.act();
  };
  private ku = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'KeyH') this.on.horn(false);
  };
  /* arrastar no resto da tela = olhar em volta */
  wants(): boolean {
    return this.pid < 0 && (this.stage === 'dirigir' || this.stage === 'patio');
  }
  down(e: PointerEvent, x: number, y: number): void {
    this.pid = e.pointerId;
    this.px = x;
    this.py = y;
  }
  move(_e: PointerEvent, x: number, y: number): void {
    this.on.look(x - this.px, y - this.py);
    this.px = x;
    this.py = y;
  }
  up(): void {
    this.pid = -1;
  }
  destroy(): void {
    window.removeEventListener('keydown', this.kd);
    window.removeEventListener('keyup', this.ku);
    window.removeEventListener('blur', this.off);
    for (const b of this.btns) b.destroy();
    this.wheel.destroy();
    surfaceOf(this.root).remove(this);
    this.el.remove();
  }
}
