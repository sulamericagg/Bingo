/* ============================================================
 *  OURO TRUCK — TELA DA EMPRESA: Fretes · Oficina · Empresa · Online, com o caminhão do jogador em 3D atrás.
 *    const o = new Office(host, { slot, truck, renderer, tier, ... });  o.open();  o.frame(dt, W, H);  o.close();
 * ============================================================ */
import './company.css';
import './frota.css';
import type * as THREE from 'three';
import { sfx } from '../../../3d/common/sfx';
import type { Hauler } from '../../../3d/vehicle/custom/hauler';
import { audio } from '../../../core/audio';
import type { Tier } from '../../../core/quality';
import { t } from '../../../i18n';
import { paintThumbs } from '../../../ui/itemthumb';
import { speak } from '../../voo/voice';
import { TOWNS, type Job, type Sky } from '../freight';
import { host as home } from '../host';
import type { Slot } from '../save';
import { cargoName, cargoPic } from './cargo3d';
import { Crew } from './crew';
import { Freights } from './freights';
import { Garage } from './garage';
import { claimGoal, goalNow, type GoalKind } from './goals';
import { defineParts, dropParts, truckPic } from './parts3d';
import { clock, companyLevel, levelPart, settle, track, type Receipt } from './staff';
import { mine } from './trucks';
import { conteudo } from '../conteudo';
import { falta, nivelDe, subiu } from './nivel';
import { nivelTela, nivelNovo } from './nivelui';
import { CREW_WAIT, type Lot, type Mate } from './market';
import { Online } from './online';
import { Room } from './room';
import { COIN, esc, fmt, h, I, short, taps, type Desk, type Page, type Tab } from './ui';
import { openWheel, wheelReady } from './wheel';
import { openSend } from './send';
import { Workshop } from './workshop';

export interface OfficeOn {
  slot: Slot;
  firm: string;
  /** número da transportadora (1 a 3) */
  no: number;
  truck: Hauler;
  renderer: THREE.WebGLRenderer;
  tier: Tier;
  /** cena para onde o caminhão volta */
  road: THREE.Object3D;
  save(): void;
  back(): void;
  take(j: Job): void;
  /** comboio: todos da sala abrem a mesma estrada pelo código; o primeiro da lista lidera */
  convoy(j: Job, code: string, lead: boolean, n: number): void;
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
      sync: (again) => {
        if (again) this.plan = '';
        this.sync();
      },
      modal: (html, cls, onClose) => this.modal(html, cls, onClose),
      say: (x, tone) => this.say(x, tone),
      go: (k) => this.go(k),
      board: () => this.freights.board(),
      grab: (l) => this.grab(l),
      // hospedeiro sem amigos (aplicativo próprio): frete de comboio é um frete comum, sem sala de espera
      leave: (j, l) => (l?.job.crew && this.freights.feed.online ? void this.sit(l) : this.weather(j, l)),
    };
    const tabs: [Tab, string][] = [['fretes', t('ouro.t.jobs', 'Fretes')], ['oficina', t('ouro.t.shop', 'Oficina')], ['empresa', t('ouro.t.firm', 'Empresa')], ...(conteudo.entra ? [['online', t('ouro.t.online', 'Online')] as [Tab, string]] : [])];
    this.el.innerHTML = `<div class="oe-touch"></div>
      <div class="oe-top"><button class="oe-ib" data-k="back" aria-label="${esc(t('gb.saveExit', 'Salvar e sair'))}">${I.back}</button><span class="oe-face"></span><button class="oe-tk" data-k="tab" data-v="oficina" aria-label="${esc(t('ouro.t.shop', 'Oficina'))}"></button>
      <span class="oe-gap"></span><button class="oe-whl" data-k="wheel" aria-label="${esc(t('ouro.wheelP', 'Roleta de prêmios'))}">${WHEEL}<em hidden></em></button>
      <nav>${tabs.map(([k, n]) => `<button data-k="tab" data-v="${k}">${esc(n)}</button>`).join('')}</nav>
      <span class="oe-gap"></span><button class="oe-money" data-k="wheel" aria-label="${esc(t('ouro.money', 'Dinheiro'))}">${COIN}<b></b></button></div>
      <div class="oe-side"><h2></h2><button class="oe-lvl" data-k="nivel"><b></b><i><u></u></i><small></small></button><div class="oe-goal"></div></div>
      <div class="oe-pages"></div>
      <div class="oe-foot"><p></p></div>
      <button class="oe-ad" data-k="ad" hidden>${I.video}<span>${esc(t('ouro.ad', 'Ver vídeo'))}</span><b>+${fmt(AD)}${COIN}</b></button>
      <div class="oe-says" aria-live="polite"></div>`;
    this.el.querySelector('.oe-face')!.appendChild(home().cast.me(34));
    taps(this.el.querySelector('.oe-top')!, (k, v) => this.act(k, v));
    taps(this.el.querySelector('.oe-side')!, (k, v) => this.act(k, v));
    this.el.querySelector('.oe-ad')!.addEventListener('click', () => void this.ad());
    this.freights = new Freights(this.desk, on.no);
    this.pages.fretes = this.freights;
    this.pages.oficina = new Workshop(this.desk, on.truck);
    this.pages.empresa = new Crew(this.desk, { renderer: on.renderer, truck: on.truck, tier: on.tier });
    if (conteudo.entra) this.pages.online = new Online(this.desk, this.freights, () => this.servidores());
    this.drag(this.el.querySelector('.oe-touch')!);
  }
  private act(k: string, v: string): void {
    if (k === 'back') this.on.back();
    else if (k === 'tab') this.go(v as Tab);
    else if (k === 'wheel') openWheel(this.desk);
    else if (k === 'nivel') nivelTela(this.desk);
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
    this.on.truck.paint.grime(mine(this.on.slot).dirt ?? 0);
    this.time();
    this.freights.reset();
    this.go(this.tab, true);
    this.sync();
  }
  close(): void {
    this.room?.r.close();
    this.room = null;
    this.freights.close();
    for (const m of [...this.modals]) m.close();
    this.pages[this.tab]?.hide();
    this.garage.leave(this.on.road);
    this.el.remove();
  }
  dispose(): void {
    this.close();
    for (const p of Object.values(this.pages)) p.dispose?.();
    this.garage.dispose();
    dropParts();
  }
  /** botão de voltar do aparelho: fecha a janela aberta. Falso = não havia nada para fechar */
  back(): boolean {
    if (this.room) {
      this.stand();
      return true;
    }
    const m = this.modals.at(-1);
    m?.close();
    return !!m || !!this.pages[this.tab]?.back?.();
  }
  /** janela dos servidores; entrou = o mural passa a ser o de lá e a aba Online abre */
  servidores(): void {
    conteudo.entra?.(this.el, this.on.firm, () => {
      this.freights.rede();
      this.go('online');
    });
  }
  go(k: Tab, quiet = false): void {
    if (!this.pages[k]) return;
    if (k === 'online' && !conteudo.aberto?.()) {
      if (quiet) return this.go('fretes', true);
      return this.servidores();
    }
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
    track(s);
    const q = (x: string) => this.el.querySelector<HTMLElement>(x)!;
    q('.oe-money b').textContent = short(s.money);
    q('.oe-tk').innerHTML = truckPic(mine(s).m, 38);
    q('.oe-side h2').textContent = this.on.firm;
    q('.oe-lvl b').textContent = t('ouro.level', 'Nível {n}', { n: companyLevel(s.co.xp) });
    q('.oe-lvl u').style.width = `${Math.round(levelPart(s.co.xp) * 100)}%`;
    q('.oe-lvl small').textContent = t('ouro.nv.falta', 'Faltam R$ {n}', { n: fmt(falta(s, nivelDe(s) + 1)) });
    if (!this.modals.length) {
      const n = subiu(s);
      if (n) nivelNovo(this.desk, n.nv, n.l), this.pages[this.tab]?.show();
    }
    q('.oe-whl em').hidden = !wheelReady(s);
    q('.oe-ad').hidden = !home().ad?.ready();
    const c = s.co;
    const drv = Math.floor(c.road / 60);
    const parts: [string, string][] = [
      [t('ouro.n.drivers', 'Motoristas'), fmt(c.staff.length)], [t('ouro.n.routes', 'Rotas dos motoristas'), fmt(c.staffTrips)], [t('ouro.n.trucks', 'Caminhões'), fmt(s.fleet.length)],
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
    this.remind();
  }
  /** põe a hora da empresa em dia e fecha as viagens que acabaram */
  private awake = performance.now();
  private time(): Receipt[] {
    const { slot } = this.on;
    const { feed } = this.freights;
    const ms = performance.now();
    clock(slot.co, Date.now(), feed.online ? feed.now() * 1000 : null, ms - this.awake);
    this.awake = ms;
    return settle(slot);
  }
  private plan = '';
  /** aviso no celular para cada motorista que volta com o jogo fechado */
  private remind(): void {
    const { co } = this.on.slot;
    const L = co.staff.filter((d) => d.run);
    const sig = L.map((d) => `${d.id}:${d.run!.t1}`).join();
    if (sig === this.plan) return;
    this.plan = sig;
    home().remind?.plan(L.map((d) => ({ at: Date.now() + d.run!.t1 - co.at, title: t('ouro.no.t', 'Viagem concluída!'), body: t('ouro.no.b', '{n} chegou em {c}. Venha receber!', { n: d.name, c: TOWNS[d.run!.job.to] }) })));
  }
  private goal(): void {
    const s = this.on.slot;
    const g = goalNow(s);
    const e = this.el.querySelector<HTMLElement>('.oe-goal')!;
    const gold = this.freights.gold;
    if (this.card && gold && !g.done) {
      e.innerHTML = `<button class="oe-ev" data-k="gold">${cargoPic(gold.leva ?? gold.cargo, 84)}<b>${esc(cargoName(gold.leva ?? gold.cargo))}</b><span>${I.car}${esc(t('ouro.double', 'Paga o dobro'))}</span></button>`;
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
  private weather(j: Job, lot?: Lot): void {
    let hour = '';
    let sky = '';
    const opt = (g: string, v: string, ic: string, name: string) => `<button class="oe-wo" data-k="${g}" data-v="${v}">${ic}<span>${esc(name)}</span></button>`;
    const rnd = t('ouro.w.any', 'Surpresa');
    const m = this.modal(
      `<button class="oe-x" data-k="x" aria-label="${esc(t('ouro.close', 'Fechar'))}">${I.close}</button><h3>${esc(t('ouro.weather', 'Clima'))}</h3>
      <div class="oe-ws2"><div>${opt('hour', 'day', I.sun, t('ouro.w.day', 'Dia'))}${opt('hour', 'night', I.moon, t('ouro.w.night', 'Noite'))}${opt('hour', '', I.dice, rnd)}</div><div>${opt('sky', 'clear', I.sun, t('ouro.w.sun', 'Sol'))}${opt('sky', 'rain', I.rain, t('ouro.w.rain', 'Chuva'))}${opt('sky', '', I.dice, rnd)}</div></div>
      <div class="oe-gos"><button class="oe-dl" data-k="send">${I.crew}<span>${esc(t('ouro.s.send1', 'Mandar motorista'))}</span></button><button class="oe-go" data-k="go">${esc(t('ouro.play', 'Jogar'))}</button></div>`,
      'oe-wx',
    );
    const mark = () => m.el.querySelectorAll<HTMLElement>('.oe-wo').forEach((b) => b.classList.toggle('on', (b.dataset.k === 'hour' ? hour : sky) === b.dataset.v));
    mark();
    taps(m.el, (k, v, b) => {
      if (k === 'x') return m.close();
      if (k === 'send') {
        m.close();
        return openSend(this.desk, { job: j, lot });
      }
      if (k === 'go') {
        const r = Math.random();
        const q: Job = { ...j, hour: hour === 'day' ? 8 + Math.floor(r * 16) / 2 : hour === 'night' ? (20 + Math.floor(r * 14) / 2) % 24 : j.hour, sky: (sky || j.sky) as Sky };
        if (sky === 'clear' && r > 0.7) q.sky = 'cloudy';
        m.close();
        void this.start(q, lot);
        return;
      }
      if (k === 'hour') hour = v;
      else sky = v;
      speak(b.textContent!);
      mark();
    });
  }
  private going = false;
  private async start(j: Job, lot?: Lot): Promise<void> {
    if (this.going) return;
    this.going = true;
    const ok = await this.grab(lot);
    this.going = false;
    if (ok) this.on.take(j);
  }
  private async grab(lot?: Lot): Promise<boolean> {
    const r = lot ? await this.freights.feed.take(lot.key) : 'ok';
    if (!this.el.isConnected) return false;
    if (r === 'ok') return true;
    sfx.bump();
    const who = lot && this.freights.feed.took.get(lot.key)?.name;
    this.say(who ? t('ouro.r.took', '{n} pegou antes. Escolha outro!', { n: who }) : t('ouro.r.gone', 'Esse frete já foi. Escolha outro!'), 'bad');
    return false;
  }

  /* ------------------------------ sala de espera ------------------------------ */
  private room: { r: Room; lot: Lot; t0: number; wait: number; went: boolean } | null = null;
  private async sit(lot: Lot): Promise<void> {
    if (this.going || this.room) return;
    this.going = true;
    const { feed } = this.freights;
    const a = await feed.sit(lot.key);
    this.going = false;
    if (!this.el.isConnected) return feed.up(lot.key);
    const c = feed.crew.get(lot.key);
    if (a !== 'ok' || !c) {
      sfx.bump();
      return this.say(a === 'full' ? t('ouro.r.full', 'Essa sala encheu. Escolha outra!') : t('ouro.r.left', 'Esse comboio já saiu. Escolha outro!'), 'bad');
    }
    const r = new Room(this.el, { job: lot.job, me: feed.me.id, cancel: () => this.stand() });
    // sem internet não há quem esperar: conta curta e vai sozinho
    this.room = { r, lot, t0: c.t0, wait: feed.online ? CREW_WAIT : 6, went: false };
    if (!feed.online) r.leave(t('ouro.r.off', 'Sem internet: você vai sozinho'), false);
    r.set(c.who);
    speak(t('ouro.r.wait', 'Esperando outros jogadores'));
    feed.onCrew = () => {
      const q = this.room && feed.crew.get(this.room.lot.key);
      if (q && !this.room!.went) (this.room!.t0 = q.t0), this.room!.r.set(q.who);
    };
    feed.onGo = (k, code, who) => k === this.room?.lot.key && this.depart(who, code);
  }
  /** cancelou: sai da sala, os outros continuam */
  private stand(): void {
    const q = this.room;
    if (!q || q.went) return;
    this.freights.feed.up(q.lot.key);
    q.r.close();
    this.room = null;
  }
  private depart(who: Mate[], code: string): void {
    const q = this.room!;
    if (q.went) return;
    q.went = true;
    q.r.set(who);
    q.r.leave(t('ouro.r.go', 'Todos prontos. Vamos!'));
    q.r.clock(0);
    audio.cash();
    const me = this.freights.feed.me.id;
    setTimeout(() => {
      if (this.room !== q) return;
      if (code && who.length > 1) this.on.convoy(q.lot.job, code, who[0].id === me, who.length);
      else this.on.take(q.lot.job);
    }, 1300);
  }
  private busy = false;
  private async ad(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      if (await home().ad?.show()) {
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
    // dedo que está usando a ferramenta (jato) não gira a garagem
    let held = -1;
    let moved = 0;
    const view = () => this.pages[this.tab]!.view;
    const tool = (e: PointerEvent): boolean => {
      const b = el.getBoundingClientRect();
      return !!this.garage.tool?.(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2);
    };
    const gap = () => {
      const [a, b] = [...pts.values()];
      return Math.hypot(a[0] - b[0], a[1] - b[1]);
    };
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      if (held < 0 && !pts.size && tool(e)) return void (held = e.pointerId);
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      moved = pts.size > 1 ? 99 : 0;
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId === held) return void tool(e);
      const p = pts.get(e.pointerId);
      if (!p) return;
      const was = pts.size === 2 ? gap() : 0;
      const [dx, dy] = [e.clientX - p[0], e.clientY - p[1]];
      moved += Math.hypot(dx, dy);
      if (pts.size === 1) (view() ? view()!.drag(dx, dy, el.clientHeight) : this.garage.drag(dx, dy));
      p[0] = e.clientX;
      p[1] = e.clientY;
      if (was) (view() ?? this.garage).pinch(was / Math.max(20, gap()));
    });
    const up = (e: PointerEvent) => {
      if (e.pointerId === held) {
        held = -1;
        this.garage.tool?.(null);
      }
      if (pts.delete(e.pointerId) && !pts.size && moved < 8 && e.type === 'pointerup') {
        const b = el.getBoundingClientRect();
        view()?.tap(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2);
      }
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
  }
  /** um quadro: relógios das telas e o caminhão no galpão */
  frame(dt: number): void {
    this.freights.tick(dt);
    const q = this.room;
    if (q && !q.went) {
      const { feed } = this.freights;
      const left = q.t0 + q.wait - feed.now();
      q.r.clock(left);
      // a internet caiu com a sala aberta (ou é só você): sai sozinho em vez de ficar preso
      if (left < (feed.online && q.wait === CREW_WAIT ? -4 : 0)) this.depart([feed.me], '');
    }
    if (this.tab !== 'fretes') this.pages[this.tab]?.tick?.(dt);
    this.cardT += dt;
    if (this.cardT > 9) {
      this.cardT = 0;
      this.card ^= 1;
      this.goal();
    }
    this.slowT += dt;
    if (this.slowT > 1) {
      this.slowT = 0;
      const L = this.time();
      if (L.length) {
        sfx.pop();
        this.say(t('ouro.s.back', '{n} chegou! Veja o recibo.', { n: L[L.length - 1].who }));
        this.sync();
      }
    }
  }
  paint(dt: number, W: number, H: number): void {
    paintThumbs(this.on.renderer, 1);
    this.layout();
    const { view } = this.pages[this.tab]!;
    if (view) view.render(W, H, dt);
    else this.garage.render(W, H, dt);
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
