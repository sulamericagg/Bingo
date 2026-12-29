/* OURO TRUCK — LAVAGEM: jato na mão. A sujeira sai só onde a água bate, a água escorre, o caminhão e o chão ficam
 * molhados. Passar o dedo no caminhão lava; passar fora dele, ou nas setas, dá a volta. */
import * as THREE from 'three';
import { sfx } from '../../../3d/common/sfx';
import { audio } from '../../../core/audio';
import { success } from '../../../core/haptics';
import { DirtMap } from '../../../3d/vehicle/custom/dirt';
import type { Hauler } from '../../../3d/vehicle/custom/hauler';
import { t } from '../../../i18n';
import { speak } from '../../voo/voice';
import { Jet } from './jet';
import { mine } from './trucks';
import { COIN, esc, h, I, nope, taps, type Desk } from './ui';

/** lavagem automática */
export const AUTO = 300;
/** daqui para cima o resto sai sozinho: ninguém fica caçando o último pontinho */
const DONE = 0.93;
const _p = new THREE.Vector2();
const _o = new THREE.Vector3();
const _d = new THREE.Vector3();
export class Wash {
  readonly el = h('oe-wash');
  private map: DirtMap | null = null;
  private jet: Jet | null = null;
  /** onde o dedo está, em −1..1; nulo = gatilho solto */
  private at: THREE.Vector2 | null = null;
  private hiss = 0;
  private idle = 0;
  private wet = 0;
  private auto = 0;
  private won = false;
  private shown = -1;

  constructor(
    private d: Desk,
    private truck: Hauler,
  ) {
    this.el.innerHTML = `<div class="oe-wp">${I.drop}<i><u></u></i><b></b></div><button class="oe-dl" data-k="auto">${I.bolt}<span>${esc(t('ouro.wa.auto', 'Lavar tudo'))}</span><b>${AUTO}${COIN}</b></button><button class="oe-tn l" data-k="turn" data-v="-1" aria-label="${esc(t('ouro.wa.left', 'Virar para a esquerda'))}">${I.back}</button><button class="oe-tn r" data-k="turn" data-v="1" aria-label="${esc(t('ouro.wa.right', 'Virar para a direita'))}">${I.back}</button><span class="oe-spot" hidden></span><p class="oe-tip">${I.hand}<span>${esc(t('ouro.wa.tip', 'Passe o dedo na sujeira'))}</span></p>`;
    taps(this.el, (k, v, b) => {
      if (k === 'turn') this.d.garage.turn(Number(v) * 0.9);
      else if (k === 'auto') this.all(b);
    });
  }
  open(): void {
    const g = this.d.garage;
    g.focus(null, 0.94);
    this.map = new DirtMap(this.truck.root, this.truck.paint.mat, mine(this.d.s).dirt ?? 0);
    this.jet = new Jet(g.scene);
    this.won = this.map.start < 0.02;
    this.auto = this.wet = this.idle = 0;
    this.shown = -1;
    this.el.classList.remove('done');
    this.el.querySelector<HTMLElement>('.oe-tip')!.hidden = this.won;
    g.tool = (x, y) => this.touch(x, y);
    this.look();
  }
  close(): void {
    const { map } = this;
    if (!map) return;
    const g = this.d.garage;
    g.tool = null;
    g.wet = 0;
    mine(this.d.s).dirt = this.won ? 0 : map.dirt;
    this.truck.paint.grime(mine(this.d.s).dirt!, 0, null);
    map.dispose();
    this.jet?.dispose();
    this.map = this.jet = null;
    this.at = null;
    this.d.sync();
  }
  /** dedo na tela (−1..1). Falso = está fora do caminhão: a garagem gira */
  private touch(x: number | null, y = 0): boolean {
    if (x === null) {
      this.at = null;
      return false;
    }
    if (!this.map || this.auto) return false;
    if (!this.at && !this.ray(_p.set(x, y))) return false;
    (this.at ??= new THREE.Vector2()).set(x, y);
    return true;
  }
  private ray(q: THREE.Vector2) {
    const c = this.d.garage.camera;
    _o.setFromMatrixPosition(c.matrixWorld);
    _d.set(q.x, q.y, 0.5).unproject(c).sub(_o).normalize();
    return this.map!.hit(_o, _d);
  }
  private all(b: HTMLElement): void {
    if (this.won || this.auto) return;
    const { s } = this.d;
    if (s.money < AUTO) {
      nope(b);
      return this.d.say(t('ouro.noMoney', 'Falta dinheiro. Faça mais um frete!'), 'bad');
    }
    s.money -= AUTO;
    audio.cash();
    this.d.sync();
    this.auto = 0.001;
  }
  private finish(): void {
    this.won = true;
    this.auto = 0;
    this.map!.finish();
    mine(this.d.s).dirt = 0;
    sfx.clean();
    sfx.sparkle();
    success();
    this.el.classList.add('done');
    const txt = t('ouro.wa.done', 'Limpinho! Cliente paga gorjeta.');
    this.d.say(txt);
    speak(txt);
    this.d.sync();
  }
  tick(dt: number, W: number, H: number): void {
    const { map, jet } = this;
    if (!map || !jet) return;
    const g = this.d.garage;
    let to: THREE.Vector3 | null = null;
    if (this.at) {
      const q = this.ray(this.at);
      if (q) {
        to = q.p;
        map.spray(q, dt);
        jet.splash(q.p, q.n, _d, Math.max(1, Math.round(dt * 260)));
      } else {
        // passou do caminhão: a água vai até o chão ou a parede
        const k = _d.y < -0.02 ? Math.min(14, -_o.y / _d.y) : 14;
        to = _o.clone().addScaledVector(_d, k);
      }
      this.idle = 0;
      this.wet = Math.min(1, this.wet + dt * 0.22);
      this.el.querySelector<HTMLElement>('.oe-tip')!.hidden = true;
      this.hiss -= dt;
      if (this.hiss <= 0) {
        this.hiss = 0.13;
        sfx.spray();
      }
    } else this.idle += dt;
    if (this.auto) {
      this.auto += dt / 3.4;
      map.sweep(this.auto);
      this.wet = Math.min(1, this.wet + dt * 0.4);
      this.hiss -= dt;
      if (this.hiss <= 0) {
        this.hiss = 0.13;
        sfx.spray();
      }
      for (let i = 0; i < 3; i++) jet.splash(_o.set((Math.random() < 0.5 ? -1 : 1) * 1.3, 0.4 + Math.random() * 3, map.front(this.auto)), _d.set(0, 0.6, 0.5).normalize(), g.camera.up, 3);
      if (this.auto >= 1) this.finish();
    }
    map.step(dt);
    if (!this.won && map.clean >= DONE) this.finish();
    jet.step(g.camera, to, dt, H, W > H);
    g.wet = this.wet;
    this.look();
    const n = this.won ? 100 : Math.min(99, Math.floor((map.clean / DONE) * 100));
    if (n !== this.shown) {
      this.shown = n;
      this.el.querySelector('.oe-wp b')!.textContent = `${n}%`;
      this.el.querySelector<HTMLElement>('.oe-wp u')!.style.width = `${n}%`;
      this.el.querySelector<HTMLButtonElement>('.oe-dl')!.disabled = n >= 100;
      this.el.classList.toggle('auto', !!this.auto);
    }
    this.point(W, H);
  }
  private look(): void {
    this.truck.paint.grime(this.map!.start, 0, this.map!.tex);
  }
  /** parou com pouca sujeira sobrando: um círculo mostra onde falta, ou a seta pulsa para o lado certo */
  private point(W: number, H: number): void {
    const e = this.el.querySelector<HTMLElement>('.oe-spot')!;
    const L = [...this.el.querySelectorAll<HTMLElement>('.oe-tn')];
    const on = !this.won && !this.auto && !this.at && this.idle > 1.6 && this.map!.clean > 0.35;
    const p = on ? this.map!.worst() : null;
    if (!p) {
      e.hidden = true;
      L.forEach((b) => b.classList.remove('go'));
      return;
    }
    const c = this.d.garage.camera;
    const yaw = Math.atan2(c.position.x, c.position.z - 2.1);
    const a = Math.atan2(p.x * 2.6, p.z - 2.1);
    const d = Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw));
    const side = Math.abs(d) > 1.35;
    L[0].classList.toggle('go', side && d < 0);
    L[1].classList.toggle('go', side && d > 0);
    e.hidden = side;
    if (side) return;
    p.project(c);
    e.style.transform = `translate(${(((p.x + 1) / 2) * W).toFixed(1)}px,${(((1 - p.y) / 2) * H).toFixed(1)}px)`;
  }
}
