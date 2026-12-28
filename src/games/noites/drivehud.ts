/* ============================================================
 *  NOITES — painel de quem dirige: descer e os comandos da máquina.
 *  O desenho de cada botão é a própria peça que ele mexe (a criança reconhece o que montou);
 *  o aro tem a cor do botão que ela ligou na garagem. Teclas 1-4 · controle X, Y, LB, RB · E/B desce.
 * ============================================================ */
import type * as THREE from 'three';
import { PARTS, type Design } from '../../3d/builder';
import { CHANNEL } from '../../3d/builder/draw';
import { partObject } from '../../3d/builder/mesh';
import { thumb } from '../../3d/builder/thumbs';
import { t } from '../../i18n';
import { ensureHudDefs, H3I } from '../../ui/hud3d';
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

  constructor(
    parent: HTMLElement,
    private R: THREE.WebGLRenderer,
    private cb: { act(id: number, on: boolean): void; exit(): void },
  ) {
    ensureHudDefs();
    this.el.className = 'nc-drv h3-root';
    this.el.hidden = true;
    parent.append(this.el);
    window.addEventListener('keydown', this.kd);
    window.addEventListener('keyup', this.ku);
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
      this.el.replaceChildren();
      this.el.hidden = !d;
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
          this.el.append(b);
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
        this.el.append(x);
      }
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
    this.el.remove();
  }
}
