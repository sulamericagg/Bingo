/* OURO TRUCK — DIAGNÓSTICO: caminhão de lado e aberto, uma bolinha em cada peça. Tocar mostra o estado, os níveis e o
 * conserto; água e óleo completam no galão (pour.ts). */
import * as THREE from 'three';
import { sfx } from '../../../3d/common/sfx';
import { audio } from '../../../core/audio';
import { success } from '../../../core/haptics';
import type { Hauler } from '../../../3d/vehicle/custom/hauler';
import { t } from '../../../i18n';
import { speak } from '../../voo/voice';
import { fillCost, fix, fixAll, fixAllCost, fixCost, FLUID_PRICE, LITRES, overall, partOf, wearOf, type Fluid, type Part, type WheelPart } from '../wear';
import { Bay } from './bay';
import { Pour } from './pour';
import { bulk } from './staff';
import { mine } from './trucks';
import { COIN, esc, fmt, h, I, nope, taps, type Desk } from './ui';

type Id = Part | `${WheelPart}${0 | 1 | 2}`;
const name = (p: string): string =>
  ({ motor: t('ouro.d.motor', 'Motor'), radiador: t('ouro.d.rad', 'Radiador'), alternador: t('ouro.d.alt', 'Alternador'), tanque: t('ouro.d.tank', 'Tanque'), suspensao: t('ouro.d.susp', 'Suspensão'), freio: t('ouro.d.brake', 'Freio'), pneu: t('ouro.d.tyre', 'Pneu'), agua: t('ouro.d.water', 'Água'), oleo: t('ouro.d.oil', 'Óleo') })[p] ?? p;
const split = (id: Id): [Part | WheelPart, number] => {
  const m = /^(freio|pneu)(\d)$/.exec(id);
  return m ? [m[1] as WheelPart, Number(m[2])] : [id as Part, -1];
};
const tone = (v: number): string => (v < 35 ? 'bad' : v < 65 ? 'mid' : 'ok');
const _v = new THREE.Vector3();
export class Check {
  readonly el = h('oe-dg');
  private bay: Bay | null = null;
  private dots = new Map<Id, { e: HTMLElement; p: THREE.Vector3 }>();
  private on: Id = 'motor';
  private pour: Pour | null = null;
  private fluid: Fluid = 'agua';
  /** dinheiro do que já saiu do galão */
  private bill = 0;
  private full = false;
  private moving = false;
  private at: [number, number] | null = null;

  constructor(
    private d: Desk,
    private truck: Hauler,
  ) {
    this.el.innerHTML = `<div class="oe-dots"></div><div class="oe-dtop"></div><div class="oe-dpan"></div>
      <div class="oe-pr"><div class="oe-lv"><i><u></u></i><b></b></div><p class="oe-tip">${I.hand}<span></span></p><button class="oe-dl" data-k="stop">${I.check}<span>${esc(t('ouro.d.done', 'Pronto'))}</span></button></div>`;
    this.el.addEventListener('pointerdown', (e) => (this.at = [e.clientX, e.clientY]), true);
    taps(this.el, (k, v, b) => {
      if (k === 'dot') this.pick(this.nearest() ?? (v as Id));
      else if (k === 'fix') this.fix(b);
      else if (k === 'all') this.all(b);
      else if (k === 'fill') this.fill(v as Fluid);
      else if (k === 'stop') this.stop();
    });
  }
  private get o() {
    return mine(this.d.s);
  }
  private get w() {
    return wearOf(this.o);
  }
  /** estado da peça; freio e pneu juntam os dois lados do eixo */
  private val(id: Id): number {
    const [p, a] = split(id);
    return a < 0 ? partOf(this.w, p) : (partOf(this.w, p, a * 2) + partOf(this.w, p, a * 2 + 1)) / 2;
  }
  private cost(id: Id): number {
    const [p, a] = split(id);
    const k = bulk(this.o);
    return a < 0 ? fixCost(this.w, p, 0, k) : fixCost(this.w, p, a * 2, k) + fixCost(this.w, p, a * 2 + 1, k);
  }
  open(): void {
    const g = this.d.garage;
    g.focus('lado');
    this.bay = new Bay(this.truck, this.o.eng);
    g.dirty();
    this.bay.level(this.w.agua);
    const { def } = this.truck.kit();
    const { at } = this.bay;
    const P: [Id, THREE.Vector3][] = [
      ['motor', at.motor],
      ['radiador', at.radiador],
      ['alternador', at.alternador],
      ['tanque', new THREE.Vector3(1.2, 0.75, def.sockets.tanque?.at[2] ?? 2.2)],
      ['suspensao', new THREE.Vector3(0.6, 1.34, def.rear[0] - 0.65)],
    ];
    [def.front, ...def.rear].forEach((z, i) => {
      const x = (i ? def.xr : def.xf) + 0.2;
      P.push([`freio${i}` as Id, new THREE.Vector3(x, def.r + 0.2, z)], [`pneu${i}` as Id, new THREE.Vector3(x, 0.02, z)]);
    });
    const box = this.el.querySelector('.oe-dots')!;
    box.innerHTML = '';
    this.dots.clear();
    for (const [id, p] of P) {
      const e = document.createElement('button');
      e.className = 'oe-dot2';
      e.dataset.k = 'dot';
      e.dataset.v = id;
      e.setAttribute('aria-label', name(split(id)[0]));
      box.appendChild(e);
      this.dots.set(id, { e, p });
    }
    // começa pela peça que mais precisa
    const bad = [...this.dots.keys()].sort((a, b) => this.val(a) - this.val(b))[0];
    this.on = this.val(bad) < 65 ? bad : 'motor';
    this.paint();
    sfx.thunk();
  }
  close(): void {
    if (!this.bay) return;
    this.stop();
    this.bay.dispose();
    this.bay = null;
    this.d.garage.dirty();
    this.d.sync();
  }
  /** em tela pequena as áreas de toque se cruzam: vale a bolinha com o centro mais perto do dedo */
  private nearest(): Id | null {
    if (!this.at) return null;
    let best: Id | null = null;
    let far = 30;
    for (const [id, { e }] of this.dots) {
      const r = e.getBoundingClientRect();
      const n = Math.hypot(r.left + r.width / 2 - this.at[0], r.top + r.height / 2 - this.at[1]);
      if (n < far) (far = n), (best = id);
    }
    this.at = null;
    return best;
  }
  private pick(id: Id): void {
    this.on = id;
    speak(name(split(id)[0]));
    this.paint();
  }
  private pay(n: number, b: HTMLElement): boolean {
    const { s } = this.d;
    if (s.money < n) {
      nope(b);
      sfx.bump();
      this.d.say(t('ouro.noMoney', 'Falta dinheiro. Faça mais um frete!'), 'bad');
      return false;
    }
    s.money -= n;
    this.o.cost = (this.o.cost ?? 0) + n;
    audio.cash();
    sfx.fix();
    success();
    return true;
  }
  private fix(b: HTMLElement): void {
    if (!this.pay(this.cost(this.on), b)) return;
    const [p, a] = split(this.on);
    if (a < 0) fix(this.w, p);
    else for (const i of [a * 2, a * 2 + 1]) fix(this.w, p, i);
    this.d.sync();
    this.paint();
  }
  private all(b: HTMLElement): void {
    if (!this.pay(fixAllCost(this.w, bulk(this.o)), b)) return;
    fixAll(this.o);
    this.bay!.level(1);
    this.d.sync();
    this.d.say(t('ouro.d.allOk', 'Tudo novo!'));
    this.paint();
  }
  private paint(): void {
    for (const [id, { e }] of this.dots) e.className = `oe-dot2 ${tone(this.val(id))}${id === this.on ? ' on' : ''}`;
    const { w } = this;
    const all = fixAllCost(w, bulk(this.o));
    const n = overall(w);
    this.el.querySelector('.oe-dtop')!.innerHTML = `<div class="oe-wp">${I.wrench}<i><u class="${tone(n)}" style="width:${n}%"></u></i><b>${n}%</b></div>${all ? `<button class="oe-dl" data-k="all"><span>${esc(t('ouro.d.all', 'Consertar tudo'))}</span><b>${fmt(all)}${COIN}</b></button>` : ''}`;
    const [p, a] = split(this.on);
    const v = Math.round(this.val(this.on));
    const c = this.cost(this.on);
    const bar = (label: string, k: number, txt: string, more = '') => `<div class="oe-db"><span>${esc(label)}</span><b>${txt}</b>${more}<i><u class="${tone(k)}" style="width:${k}%"></u></i></div>`;
    const lvl = (f: Fluid) => {
      const k = w[f] * 100;
      return bar(name(f), k, `${Math.round(w[f] * LITRES[f])} / ${LITRES[f]} L`) + (k < 97 ? `<button class="oe-fl" data-k="fill" data-v="${f}">${I.drop}<span>${esc(t('ouro.d.fill', 'Completar'))}</span><small>${fmt(Math.max(1, fillCost(w, f)))}${COIN}</small></button>` : `<em class="oe-okk">${I.check}</em>`);
    };
    const fuel = (this.d.s as { fuel?: number }).fuel ?? 1;
    const extra = p === 'motor' ? lvl('oleo') : p === 'radiador' ? lvl('agua') : p === 'tanque' ? bar(t('ouro.d.diesel', 'Diesel'), fuel * 100, `${Math.round(fuel * 100)}%`) : '';
    this.el.querySelector('.oe-dpan')!.innerHTML = `<h3>${esc(name(p))}${a >= 0 ? ` <small>${esc(t('ouro.d.axle', 'eixo {n}', { n: a + 1 }))}</small>` : ''}</h3>${bar(t('ouro.d.state', 'Estado'), v, `${v}%`)}${extra}${c ? `<button class="oe-go" data-k="fix">${I.wrench}<span>${esc(t('ouro.d.fix', 'Consertar'))}</span><b>${fmt(c)}${COIN}</b></button>` : ''}`;
  }
  /* ------------------------------ galão ------------------------------ */
  private fill(f: Fluid): void {
    const g = this.d.garage;
    this.fluid = f;
    this.bill = 0;
    this.full = this.w[f] >= 0.995;
    this.el.classList.add('pour');
    this.bay!.uncap(f);
    g.near(this.bay!.at[f], f === 'agua' ? 1 : 1.05);
    const txt = t('ouro.d.hint', 'Leve o bico até o bocal e segure parado');
    this.el.querySelector('.oe-tip span')!.textContent = txt;
    this.el.querySelector<HTMLElement>('.oe-tip')!.hidden = false;
    speak(txt);
    this.pour = new Pour(g.scene, f, this.bay!.at[f].clone(), g.camera);
    g.tool = (x, y) => (this.pour?.aim(x, y), x !== null);
    this.gauge();
  }
  private stop(): void {
    if (!this.pour) return;
    const { s } = this.d;
    s.money = Math.max(0, s.money - Math.round(this.bill));
    this.pour.dispose();
    this.pour = null;
    this.bay!.uncap(null);
    this.el.classList.remove('pour');
    this.d.garage.tool = null;
    this.d.garage.focus('lado');
    this.d.sync();
    this.paint();
  }
  private gauge(): void {
    const k = this.w[this.fluid];
    this.el.querySelector<HTMLElement>('.oe-lv u')!.style.cssText = `height:${k * 100}%;--lq:${this.fluid === 'agua' ? '#3fa9ff' : '#d9961f'}`;
    this.el.querySelector('.oe-lv b')!.textContent = `${Math.round(k * LITRES[this.fluid])} L`;
  }
  tick(dt: number, W: number, H: number): void {
    const { bay, pour } = this;
    if (!bay) return;
    // a sombra refaz antes: dirty() religa a cabine que o cofre escondeu
    if (this.moving) this.d.garage.dirty();
    this.moving = bay.tick(dt);
    const c = this.d.garage.camera;
    if (pour) {
      const [a, b] = pour.step(dt, H, this.full, 0.13);
      if (a || b) {
        this.bill += (a + b) * LITRES[this.fluid] * FLUID_PRICE[this.fluid];
        this.w[this.fluid] = Math.min(1, this.w[this.fluid] + a);
        if (this.fluid === 'agua') bay.level(this.w.agua);
        this.gauge();
        if (a) this.el.querySelector<HTMLElement>('.oe-tip')!.hidden = true;
      }
      this.el.classList.toggle('hit', pour.over);
      if (!this.full && this.w[this.fluid] >= 0.995) {
        this.full = true;
        this.w[this.fluid] = 1;
        sfx.sparkle();
        success();
        const txt = t('ouro.d.full', 'Cheio!');
        this.d.say(txt);
        speak(txt);
        setTimeout(() => this.full && this.pour === pour && this.stop(), 900);
      }
      return;
    }
    for (const { e, p } of this.dots.values()) {
      _v.copy(p).project(c);
      e.style.transform = `translate(${(((_v.x + 1) / 2) * W).toFixed(1)}px,${(((1 - _v.y) / 2) * H).toFixed(1)}px)`;
    }
  }
}
