/* ============================================================
 *  OURO TRUCK — TELA DA EMPRESA: Fretes · Oficina · Empresa · Online, com o caminhão do jogador em 3D atrás.
 *    const o = new Office(host, { slot, truck, renderer, tier, ... });  o.open();  o.frame(dt, W, H);  o.close();
 * ============================================================ */
import './company.css';
import type * as THREE from 'three';
import { sfx } from '../../../3d/common/sfx';
import type { Hauler } from '../../../3d/vehicle/custom/hauler';
import { audio } from '../../../core/audio';
import type { Tier } from '../../../core/quality';
import { t } from '../../../i18n';
import { myFace } from '../../../party/face';
import { rewardedAvailable, showRewarded } from '../../../services/ads';
import { paintThumbs } from '../../../ui/itemthumb';
import { speak } from '../../voo/voice';
import type { Job, Sky } from '../freight';
import type { Slot } from '../save';
import { cargoName, cargoPic } from './cargo3d';
import { Freights } from './freights';
import { Garage } from './garage';
import { claimGoal, goalNow, type GoalKind } from './goals';
import { defineParts, dropParts, truckPic } from './parts3d';
import { companyLevel, levelPart, settle } from './staff';
import { mine } from './trucks';
import { COIN, esc, fmt, h, I, short, taps, type Desk, type Page, type Tab } from './ui';
import { openWheel, wheelReady } from './wheel';
import { Workshop } from './workshop';

export interface OfficeOn {
  slot: Slot;
  firm: string;
  truck: Hauler;
  renderer: THREE.WebGLRenderer;
  tier: Tier;
  /** cena para onde o caminhão volta */
  road: THREE.Object3D;
  save(): void;
  back(): void;
  take(j: Job): void;
}
const AD = 2500;
export class Office {
  readonly el = h('oe-root');
  readonly garage: Garage;
  private tab: Tab = 'fretes';
  private pages: Partial<Record<Tab, Page>> = {};
  private desk: Desk;
  private modals: { el: HTMLElement; close(): void }[] = [];
  private card = 0;
  private cardT = 0;
  private slowT = 0;
  readonly freights: Freights;

  constructor(
    private host: HTMLElement,
    private on: OfficeOn,
  ) {
    this.garage = new Garage(on.renderer, on.truck, on.tier);
    defineParts(on.truck);
    this.desk = {
      s: on.slot,
      garage: this.garage,
      firm: on.firm,
      sync: () => this.sync(),
      modal: (html, cls, onClose) => this.modal(html, cls, onClose),
      say: (x, tone) => this.say(x, tone),
      go: (k) => this.go(k),
      leave: (j) => this.weather(j),
    };
    const tabs: [Tab, string][] = [['fretes', t('ouro.t.jobs', 'Fretes')], ['oficina', t('ouro.t.shop', 'Oficina')], ['empresa', t('ouro.t.firm', 'Empresa')], ['online', t('ouro.t.online', 'Online')]];
    this.el.innerHTML = `<div class="oe-touch"></div>
      <div class="oe-top"><button class="oe-ib" data-k="back" aria-label="${esc(t('gb.saveExit', 'Salvar e sair'))}">${I.back}</button><span class="oe-face"></span><button class="oe-tk" data-k="tab" data-v="oficina" aria-label="${esc(t('ouro.t.shop', 'Oficina'))}"></button>
      <span class="oe-gap"></span><button class="oe-whl" data-k="wheel" aria-label="${esc(t('ouro.wheelP', 'Roleta de prêmios'))}">${WHEEL}<em hidden></em></button>
      <nav>${tabs.map(([k, n]) => `<button data-k="tab" data-v="${k}">${esc(n)}</button>`).join('')}</nav>
      <span class="oe-gap"></span><button class="oe-money" data-k="wheel" aria-label="${esc(t('ouro.money', 'Dinheiro'))}">${COIN}<b></b></button></div>
      <div class="oe-side"><h2></h2><div class="oe-lvl"><b></b><i><u></u></i></div><div class="oe-goal"></div></div>
      <div class="oe-pages"></div>
      <div class="oe-foot"><p></p></div>
      <button class="oe-ad" data-k="ad" hidden>${I.video}<span>${esc(t('ouro.ad', 'Ver vídeo'))}</span><b>+${fmt(AD)}${COIN}</b></button>
      <div class="oe-says" aria-live="polite"></div>`;
    this.el.querySelector('.oe-face')!.appendChild(myFace(72));
    taps(this.el.querySelector('.oe-top')!, (k, v) => this.act(k, v));
    taps(this.el.querySelector('.oe-side')!, (k, v) => this.act(k, v));
    this.el.querySelector('.oe-ad')!.addEventListener('click', () => void this.ad());
    this.freights = new Freights(this.desk);
    this.pages.fretes = this.freights;
    this.pages.oficina = new Workshop(this.desk, on.truck);
    this.drag(this.el.querySelector('.oe-touch')!);
  }
  private act(k: string, v: string): void {
    if (k === 'back') this.on.back();
    else if (k === 'tab') this.go(v as Tab);
    else if (k === 'wheel') openWheel(this.desk);
    else if (k === 'claim') {
      const n = claimGoal(this.on.slot);
      if (!n) return;
      audio.cash();
      this.say(`+${fmt(n)}`);
      this.sync();
    } else if (k === 'gold') {
      this.go('fretes');
      this.el.querySelector('.oe-row.gold')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }
  open(): void {
    this.host.appendChild(this.el);
    this.garage.enter();
    settle(this.on.slot.co, Date.now());
    this.freights.reset();
    this.go(this.tab, true);
    this.sync();
  }
  close(): void {
    for (const m of [...this.modals]) m.close();
    this.pages[this.tab]?.hide();
    this.garage.leave(this.on.road);
    this.el.remove();
  }
  dispose(): void {
    this.close();
    this.garage.dispose();
    dropParts();
  }
  /** botão de voltar do aparelho: fecha a janela aberta. Falso = não havia nada para fechar */
  back(): boolean {
    const m = this.modals.at(-1);
    m?.close();
    return !!m;
  }
  go(k: Tab, quiet = false): void {
    if (!this.pages[k]) return;
    if (this.tab !== k || quiet) this.pages[this.tab]?.hide();
    this.tab = k;
    const p = this.pages[k]!;
    this.el.dataset.tab = k;
    this.el.querySelector('.oe-pages')!.replaceChildren(p.el);
    this.el.querySelectorAll<HTMLElement>('nav button').forEach((b) => {
      b.classList.toggle('on', b.dataset.v === k);
      if (b.dataset.v === k && !quiet) speak(b.textContent!);
    });
    p.show();
    this.layout();
  }
  private layout(): void {
    const f = this.pages[this.tab]!.free(this.host.clientWidth, this.host.clientHeight);
    this.garage.free.splice(0, 4, ...f);
  }
  private sync(): void {
    const s = this.on.slot;
    const q = (x: string) => this.el.querySelector<HTMLElement>(x)!;
    q('.oe-money b').textContent = short(s.money);
    q('.oe-tk').innerHTML = truckPic(mine(s).m, 38);
    q('.oe-side h2').textContent = this.on.firm;
    q('.oe-lvl b').textContent = t('ouro.level', 'Nível {n}', { n: companyLevel(s.co.xp) });
    q('.oe-lvl u').style.width = `${Math.round(levelPart(s.co.xp) * 100)}%`;
    q('.oe-whl em').hidden = !wheelReady(s);
    q('.oe-ad').hidden = !rewardedAvailable();
    const c = s.co;
    const drv = Math.floor(c.road / 60);
    const parts: [string, string][] = [
      [t('ouro.n.drivers', 'Motoristas'), fmt(c.staff.length)], [t('ouro.n.routes', 'Rotas dos motoristas'), fmt(c.staffTrips)], [t('ouro.n.trucks', 'Caminhões'), fmt(s.fleet.length + c.staff.filter((d) => d.truck).length)],
      [t('ouro.n.trips', 'Suas viagens'), fmt(s.trips)], [t('ouro.n.km', 'Quilômetros'), fmt(s.km + c.staffKm)], [t('ouro.n.time', 'Tempo ao volante'), `${Math.floor(drv / 60)}h${String(drv % 60).padStart(2, '0')}`],
    ];
    const line = parts.map(([a, b]) => `<span>${esc(a)}: <b>${b}</b></span>`).join('');
    const foot = q('.oe-foot p');
    if (foot.dataset.v !== line) {
      foot.dataset.v = line;
      foot.innerHTML = line + line;
    }
    this.goal();
    this.on.save();
  }
  private goal(): void {
    const s = this.on.slot;
    const g = goalNow(s);
    const e = this.el.querySelector<HTMLElement>('.oe-goal')!;
    const gold = this.freights.gold;
    if (this.card && gold && !g.done) {
      e.innerHTML = `<button class="oe-ev" data-k="gold">${cargoPic(gold.cargo, 84)}<b>${esc(cargoName(gold.cargo))}</b><span>${I.car}${esc(t('ouro.double', 'Paga o dobro'))}</span></button>`;
      return;
    }
    e.innerHTML = `<small>${esc(t('ouro.goal', 'Objetivo'))}</small><b>${esc(goalText(g.kind, g.need))}</b><i><u style="width:${(g.have / g.need) * 100}%"></u><s>${fmt(g.have)}/${fmt(g.need)}</s></i>${g.done ? `<button class="oe-claim" data-k="claim">${esc(t('ouro.claim', 'Receber'))} ${fmt(g.prize)}${COIN}</button>` : `<span class="oe-prz">${fmt(g.prize)}${COIN}</span>`}`;
  }
  say(text: string, tone: 'good' | 'bad' = 'good'): void {
    const box = this.el.querySelector('.oe-says')!;
    while (box.childElementCount > 1) box.firstElementChild!.remove();
    const e = h(`oe-say ${tone}`, esc(text));
    box.appendChild(e);
    setTimeout(() => e.remove(), 2600);
  }
  private modal(html: string, cls = '', onClose?: () => void): { el: HTMLElement; close(): void } {
    const el = h(`oe-mod ${cls}`, `<div class="oe-win" data-touch-ignore>${html}</div>`);
    const m = {
      el,
      close: () => {
        const i = this.modals.indexOf(m);
        if (i < 0) return;
        this.modals.splice(i, 1);
        el.remove();
        onClose?.();
      },
    };
    this.modals.push(m);
    this.el.appendChild(el);
    return m;
  }
  /** hora e tempo antes de sair */
  private weather(j: Job): void {
    let hour = '';
    let sky = '';
    const opt = (g: string, v: string, ic: string, name: string) => `<button class="oe-wo" data-k="${g}" data-v="${v}">${ic}<span>${esc(name)}</span></button>`;
    const rnd = t('ouro.w.any', 'Surpresa');
    const m = this.modal(
      `<button class="oe-x" data-k="x" aria-label="${esc(t('ouro.close', 'Fechar'))}">${I.close}</button><h3>${esc(t('ouro.weather', 'Clima'))}</h3>
      <div class="oe-ws2"><div>${opt('hour', 'day', I.sun, t('ouro.w.day', 'Dia'))}${opt('hour', 'night', I.moon, t('ouro.w.night', 'Noite'))}${opt('hour', '', I.dice, rnd)}</div><div>${opt('sky', 'clear', I.sun, t('ouro.w.sun', 'Sol'))}${opt('sky', 'rain', I.rain, t('ouro.w.rain', 'Chuva'))}${opt('sky', '', I.dice, rnd)}</div></div>
      <button class="oe-go" data-k="go">${esc(t('ouro.play', 'Jogar'))}</button>`,
      'oe-wx',
    );
    const mark = () => m.el.querySelectorAll<HTMLElement>('.oe-wo').forEach((b) => b.classList.toggle('on', (b.dataset.k === 'hour' ? hour : sky) === b.dataset.v));
    mark();
    taps(m.el, (k, v, b) => {
      if (k === 'x') return m.close();
      if (k === 'go') {
        const r = Math.random();
        const q: Job = { ...j, hour: hour === 'day' ? 8 + Math.floor(r * 16) / 2 : hour === 'night' ? (20 + Math.floor(r * 14) / 2) % 24 : j.hour, sky: (sky || j.sky) as Sky };
        if (sky === 'clear' && r > 0.7) q.sky = 'cloudy';
        m.close();
        this.start(q);
        return;
      }
      if (k === 'hour') hour = v;
      else sky = v;
      speak(b.textContent!);
      mark();
    });
  }
  private start(j: Job): void {
    this.on.take(j);
  }
  private busy = false;
  private async ad(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      if (await showRewarded('ouro')) {
        this.on.slot.money += AD;
        audio.cash();
        this.say(`+${fmt(AD)}`);
        this.sync();
      }
    } finally {
      this.busy = false;
    }
  }
  private drag(el: HTMLElement): void {
    const pts = new Map<number, [number, number]>();
    const gap = () => {
      const [a, b] = [...pts.values()];
      return Math.hypot(a[0] - b[0], a[1] - b[1]);
    };
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, [e.clientX, e.clientY]);
    });
    el.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const was = pts.size === 2 ? gap() : 0;
      if (pts.size === 1) this.garage.drag(e.clientX - p[0], e.clientY - p[1]);
      p[0] = e.clientX;
      p[1] = e.clientY;
      if (was) this.garage.pinch(was / Math.max(20, gap()));
    });
    const up = (e: PointerEvent) => pts.delete(e.pointerId);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
  }
  /** um quadro: relógios das telas e o caminhão no galpão */
  frame(dt: number): void {
    this.freights.tick(dt);
    if (this.tab !== 'fretes') this.pages[this.tab]?.tick?.(dt);
    this.cardT += dt;
    if (this.cardT > 9) {
      this.cardT = 0;
      this.card ^= 1;
      this.goal();
    }
    this.slowT += dt;
    if (this.slowT > 5) {
      this.slowT = 0;
      if (settle(this.on.slot.co, Date.now()).length) {
        sfx.pop();
        this.sync();
      }
    }
  }
  paint(dt: number, W: number, H: number): void {
    paintThumbs(this.on.renderer, 1);
    this.layout();
    this.garage.render(W, H, dt);
  }
}
function goalText(k: GoalKind, n: number): string {
  const v = { n: fmt(n) };
  if (n === 1 && k === 'trips') return t('ouro.g.trip1', 'Complete 1 viagem');
  if (n === 1 && k === 'auctions') return t('ouro.g.auction1', 'Ganhe 1 leilão');
  if (n === 1 && k === 'staff') return t('ouro.g.staff1', 'Contrate 1 motorista');
  if (n === 1 && k === 'trucks') return t('ouro.g.truck1', 'Dê um caminhão ao motorista');
  return {
    trips: t('ouro.g.trips', 'Complete {n} viagens', v), km: t('ouro.g.km', 'Dirija {n} km', v), auctions: t('ouro.g.auctions', 'Ganhe {n} leilões', v), gold: t('ouro.g.gold', 'Entregue carga especial', v), staff: t('ouro.g.staff', 'Contrate {n} motoristas', v),
    trucks: t('ouro.g.trucks', 'Dê caminhão a {n} motoristas', v), office: t('ouro.g.office', 'Aumente o escritório', v), staffTrips: t('ouro.g.staffTrips', '{n} rotas dos motoristas', v),
  }[k];
}
const WHEEL = `<svg viewBox="0 0 40 40" aria-hidden="true">${[...Array(8)].map((_, i) => {
  const p = (a: number) => `${20 + 16 * Math.cos(a)} ${20 + 16 * Math.sin(a)}`;
  const a = (i / 8) * Math.PI * 2;
  return `<path d="M20 20L${p(a)}A16 16 0 0 1 ${p(a + Math.PI / 4)}z" fill="${['#e23b3b', '#ffcf2e', '#2f9be0', '#3bbf5a'][i % 4]}"/>`;
}).join('')}<circle cx="20" cy="20" r="16.5" fill="none" stroke="#f0a51c" stroke-width="3"/><circle cx="20" cy="20" r="4" fill="#fff" stroke="#a86400" stroke-width="1.5"/><path d="M20 .8l4 6.7h-8z" fill="#fff" stroke="#a86400"/></svg>`;
