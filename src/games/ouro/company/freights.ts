/* OURO TRUCK — FRETES: mural do dia, fretes ganhos no leilão e o leilão correndo embaixo. */
import { audio } from '../../../core/audio';
import { success } from '../../../core/haptics';
import { sfx } from '../../../3d/common/sfx';
import { t } from '../../../i18n';
import { speak } from '../../voo/voice';
import { board, CARGO, paperOf, TOWNS, type Job } from '../freight';
import { Hall, RIVALS, type Auction } from './auction';
import { cargoName, cargoPic } from './cargo3d';
import { WON_MAX } from './staff';
import { COIN, esc, fmt, h, I, nope, taps, type Desk, type Page } from './ui';

export class Freights implements Page {
  readonly el = h('oe-page oe-fr');
  private jobs: Job[] = [];
  private hall: Hall;
  private list: HTMLElement;
  private rows = new Map<number, HTMLElement>();
  private live = false;

  constructor(private d: Desk) {
    this.el.innerHTML = '<div class="oe-list" data-touch-ignore></div>';
    this.list = this.el.firstElementChild as HTMLElement;
    this.hall = new Hall(d.s.co.aucN, d.s.town);
    taps(this.el, (k, v, b) => {
      if (k === 'take') {
        const j = this.jobs.find((q) => q.id === Number(v)) ?? d.s.co.won.find((q) => q.id === Number(v));
        if (j) d.leave(j);
      } else if (k === 'bid') this.bid(Number(v), b);
      else if (k === 'say') {
        const j = [...this.jobs, ...d.s.co.won, ...this.hall.list.map((a) => a.job)].find((q) => q.id === Number(v));
        if (j) speak(`${cargoName(j.cargo)}. ${TOWNS[j.from]}, ${t('ouro.toTown', 'para {n}', { n: TOWNS[j.to] })}`);
      }
    });
  }
  /** cidade ou dia novo */
  reset(): void {
    const s = this.d.s;
    this.jobs = board(s.day, s.town);
    this.hall = new Hall(s.co.aucN, s.town);
  }
  show(): void {
    this.live = true;
    this.d.garage.focus('capa');
    if (!this.jobs.length) this.reset();
    this.paint();
  }
  hide(): void {
    this.live = false;
  }
  private info(j: Job): string {
    return `<button class="oe-info" data-k="say" data-v="${j.id}">${cargoPic(j.cargo, 42)}<span><b>${esc(j.firm ?? '')}</b><small><i>${I.box}${esc(cargoName(j.cargo))}</i><i>${I.pin}${fmt(paperOf(j))} km</i><i>${esc(TOWNS[j.from])}<u>${I.arrow}</u>${esc(TOWNS[j.to])}</i></small></span></button>`;
  }
  private row(j: Job, mine = false): string {
    const tag = j.gold ? `<em class="oe-x2">${I.car}2x</em>` : j.crew ? `<em class="oe-cr">${I.crew}6</em>` : CARGO[j.cargo].escort ? `<em class="oe-x2">${I.car}</em>` : '';
    return `<div class="oe-row${j.gold ? ' gold' : ''}${mine ? ' won' : ''}">${this.info(j)}<b class="oe-pay">${fmt(j.pay)}${COIN}</b>${tag}<button class="oe-take" data-k="take" data-v="${j.id}">${esc(t('ouro.pick', 'Pegar'))}</button></div>`;
  }
  private paint(): void {
    const s = this.d.s;
    const y = this.list.scrollTop;
    this.list.innerHTML = `<h4>${I.box}${esc(t('ouro.board', 'Fretes em {n}', { n: TOWNS[s.town] }))}</h4>${s.co.won.map((j) => this.row(j, true)).join('')}${this.jobs.map((j) => this.row(j)).join('')}<h4 class="red">${I.clock}${esc(t('ouro.auction', 'Leilão: quem dá mais leva'))}</h4>${this.hall.list.map(() => '<div class="oe-row auc"></div>').join('')}`;
    this.list.scrollTop = y;
    this.rows.clear();
    const l = this.list.querySelectorAll<HTMLElement>('.auc');
    this.hall.list.forEach((a, i) => this.build(l[i], a));
  }
  private build(e: HTMLElement, a: Auction): void {
    this.rows.set(a.id, e);
    e.className = 'oe-row auc';
    e.innerHTML = `${this.info(a.job)}<b class="oe-pay">${fmt(a.job.pay)}${COIN}</b><span class="oe-lead"></span><i class="oe-sec"></i><button class="oe-bid" data-k="bid" data-v="${a.id}"></button>`;
    this.fresh(e, a);
  }
  private fresh(e: HTMLElement, a: Auction): void {
    const you = a.lead?.who === -1;
    const lead = e.querySelector('.oe-lead')!;
    lead.className = `oe-lead${a.lead ? '' : ' no'}${you ? ' you' : ''}`;
    lead.innerHTML = a.lead ? `<small>${esc(you ? this.d.firm : RIVALS[a.lead.who].name)}</small><b>${fmt(a.lead.bid)}</b>` : '';
    const b = e.querySelector<HTMLButtonElement>('.oe-bid')!;
    b.disabled = a.done || you;
    b.innerHTML = a.done ? esc(you ? t('ouro.won', 'Ganhou!') : t('ouro.over', 'Acabou')) : you ? I.check : `<small>${esc(t('ouro.bid', 'Dar lance'))}</small><b>${fmt(this.hall.next(a))}</b>`;
    e.classList.toggle('done', a.done);
    e.classList.toggle('mine', you);
  }
  private bid(id: number, b: HTMLElement): void {
    const s = this.d.s;
    const a = this.hall.list.find((q) => q.id === id);
    if (!a) return;
    if (s.co.won.length + this.hall.leading() >= WON_MAX) {
      nope(b);
      return this.d.say(t('ouro.wonFull', 'Leve primeiro os fretes que você já ganhou.'), 'bad');
    }
    if (!this.hall.bid(a, s.money)) {
      nope(b);
      sfx.bump();
      return this.d.say(t('ouro.noMoney', 'Falta dinheiro. Faça mais um frete!'), 'bad');
    }
    sfx.pick();
    this.fresh(this.rows.get(id)!, a);
  }
  tick(dt: number): void {
    const s = this.d.s;
    const ids = this.hall.list.map((a) => a.id);
    for (const e of this.hall.tick(dt)) {
      const el = this.rows.get(e.a.id);
      if (el) this.fresh(el, e.a);
      const name = cargoName(e.a.job.cargo);
      if (e.kind === 'out') {
        sfx.boing();
        this.d.say(t('ouro.outbid', '{n} cobriu seu lance!', { n: RIVALS[e.a.lead!.who].name }), 'bad');
      } else if (e.kind === 'won') {
        s.money -= e.a.lead!.bid;
        s.co.won.push(e.a.job);
        s.co.auctions++;
        audio.cash();
        success();
        this.d.say(t('ouro.wonJob', 'Leilão ganho: {n}!', { n: name }));
        speak(t('ouro.wonJob', 'Leilão ganho: {n}!', { n: name }));
        this.d.sync();
        if (this.live) this.paint();
      } else if (e.kind === 'lost') this.d.say(t('ouro.lostJob', '{n} levou o leilão.', { n: RIVALS[e.a.lead!.who].name }), 'bad');
    }
    s.co.aucN = this.hall.n;
    if (!this.live) return;
    this.hall.list.forEach((a, i) => {
      let el = this.rows.get(a.id);
      if (!el) {
        // acabou o tempo do resultado: outro leilão entra no lugar
        el = this.rows.get(ids[i]);
        this.rows.delete(ids[i]);
        if (!el) return;
        this.build(el, a);
      }
      const c = el.querySelector<HTMLElement>('.oe-sec')!;
      const n = String(Math.ceil(a.left));
      if (c.textContent !== n) {
        c.textContent = n;
        c.classList.toggle('hot', a.left < 10 && !a.done);
      }
    });
  }
  /** a carga especial de hoje */
  get gold(): Job | undefined {
    return this.jobs.find((j) => j.gold);
  }
  get auctions(): Hall {
    return this.hall;
  }
  free(W: number, H: number): [number, number, number, number] {
    return W > H ? [W * 0.6, 46, 0, 20] : [0, 170, 0, H * 0.54];
  }
}
