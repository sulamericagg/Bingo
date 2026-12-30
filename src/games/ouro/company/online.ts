/* OURO TRUCK — ONLINE: comboios saindo desta cidade (quem já espera) e amigos jogando. */
import { t } from '../../../i18n';
import { paperOf, TOWNS } from '../freight';
import { conteudo } from '../conteudo';
import { host } from '../host';
import { cargoName, cargoPic } from './cargo3d';
import type { Freights } from './freights';
import { CREW_MAX, CREW_SLOTS, CREW_WAIT, lotAt, lotOf } from './market';
import { COIN, esc, fmt, h, I, taps, type Desk, type Page } from './ui';

export class Online implements Page {
  readonly el = h('oe-page oe-on');
  private box: HTMLElement;
  private strip: HTMLElement | null = null;
  private live = false;
  private t = 0;
  private sig = '';
  constructor(
    private d: Desk,
    private f: Freights,
    troca: () => void,
  ) {
    this.el.innerHTML = `<div class="oe-list" data-touch-ignore><h4>${I.crew}${'<span class="tw"></span>'}<i></i></h4><div class="oe-onb"><button data-k="troca">${I.pin}<b class="onde"></b></button>${conteudo.chama || host().friends ? `<button data-k="call">${I.plus}<b>${esc(t('ouro.on.call', 'Chamar amigos'))}</b></button>` : ''}</div><div class="oe-cc"></div><div class="oe-fp"></div></div>`;
    this.box = this.el.querySelector('.oe-cc')!;
    taps(this.el, (k, v) => {
      if (k === 'call') return conteudo.chama ? conteudo.chama(this.el.closest<HTMLElement>('.oe-root')!, d.firm) : host().friends?.call();
      if (k === 'troca') return troca();
      const l = lotOf(d.s.town, v, f.feed.now(), f.feed.tookAt);
      if (k === 'in' && l) d.leave(l.job, l);
    });
  }
  show(): void {
    this.live = true;
    this.d.garage.focus('capa');
    this.el.querySelector('.tw')!.textContent = t('ouro.on.go2', 'Fretes para fazer junto, saindo de {n}', { n: TOWNS[this.d.s.town] });
    this.el.querySelector('.onde')!.textContent = conteudo.onde?.() ?? '';
    this.strip ??= (() => {
      const e = this.el.querySelector<HTMLElement>('.oe-fp')!;
      host().friends?.strip(e);
      return e;
    })();
    this.sig = '';
    this.paint();
  }
  hide(): void {
    this.live = false;
  }
  private paint(): void {
    const { feed } = this.f;
    const now = feed.now();
    const L = CREW_SLOTS.flatMap((i) => {
      const l = lotAt(this.d.s.town, i, now, feed.tookAt);
      return l ? [l] : [];
    });
    for (const k of feed.crew.keys()) {
      const l = !L.some((q) => q.key === k) && lotOf(this.d.s.town, k, now, feed.tookAt);
      if (l) L.unshift(l);
    }
    const sig = `${feed.online}|${L.map((l) => `${l.key}:${feed.crew.get(l.key)?.who.map((w) => w.id).join() ?? ''}`).join('|')}`;
    if (sig !== this.sig) {
      this.sig = sig;
      this.el.querySelector('h4 i')!.className = feed.online ? 'on' : '';
      this.box.innerHTML = `${feed.online ? '' : `<p class="oe-off">${esc(t('ouro.on.off', 'Sem internet agora. Você pode ir sozinho.'))}</p>`}${L.map((l) => {
        const j = l.job;
        const n = feed.crew.get(l.key)?.who.length ?? 0;
        return `<div class="oe-row tall cv" data-c="${l.key}">${cargoPic(j.leva ?? j.cargo, 62)}<div class="oe-inf2"><b>${esc(cargoName(j.leva ?? j.cargo))}</b><small>${I.pin}${fmt(paperOf(j))} km ${I.arrow}${esc(TOWNS[j.to])}</small><span class="oe-seats">${'<i></i>'.repeat(CREW_MAX)}</span></div><span class="oe-sec" hidden></span><b class="oe-pay">${fmt(j.pay)}${COIN}</b><button class="oe-take" data-k="in" data-v="${l.key}"${n >= CREW_MAX ? ' disabled' : ''}>${esc(t('ouro.on.in', 'Entrar'))}</button></div>`;
      }).join('')}`;
      for (const l of L) {
        const seats = this.box.querySelectorAll(`[data-c="${l.key}"] .oe-seats i`);
        feed.crew.get(l.key)?.who.forEach((w, i) => {
          seats[i]?.classList.add('on');
          seats[i]?.appendChild(host().cast.player(w.skin, 22));
        });
      }
    }
    for (const l of L) {
      const c = feed.crew.get(l.key);
      const e = this.box.querySelector<HTMLElement>(`[data-c="${l.key}"] .oe-sec`)!;
      e.hidden = !c;
      if (c) e.textContent = String(Math.max(0, Math.ceil(c.t0 + CREW_WAIT - now)));
    }
  }
  tick(dt: number): void {
    this.t += dt;
    if (!this.live || this.t < 0.25) return;
    this.t = 0;
    this.paint();
  }
  free(W: number, H: number): [number, number, number, number] {
    return W > H ? [W * 0.6, 46, 0, 20] : [0, 170, 0, H * 0.54];
  }
}
