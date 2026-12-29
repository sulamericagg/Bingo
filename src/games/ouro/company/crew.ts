/* OURO TRUCK — EMPRESA: recibos, motoristas (cada viagem ocupa um motorista e um caminhão), frota, escritório e secretária. */
import { audio } from '../../../core/audio';
import { success } from '../../../core/haptics';
import { sfx } from '../../../3d/common/sfx';
import { t } from '../../../i18n';
import { speak } from '../../voo/voice';
import { blocking, owed, payFine, splitFines, type FineWhy } from '../care';
import { TOWNS } from '../freight';
import { host } from '../host';
import { fixAll } from '../wear';
import { cargoPic } from './cargo3d';
import { housePic } from './office3d';
import { truckPic } from './parts3d';
import { face, faces, openSend, span, stars, whyText } from './send';
import { candidates, collect, condOf, due, fire, freeDrivers, freeTrucks, haul, hire, holder, OFFICE, progress, repairCost, SECRETARY, slotsOf, spareCost, starsOf, STOPPED, whyNot, type Driver, type Receipt } from './staff';
import { addTruck, modelOf, MODELS, type Owned } from './trucks';
import { COIN, esc, fmt, h, I, nope, short, taps, type Desk, type Page } from './ui';

const SAFE = '<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="4" y="4" width="32" height="30" rx="4" fill="#5d7487" stroke="#22323f" stroke-width="1.6"/><rect x="8" y="8" width="24" height="22" rx="2.5" fill="#8ba4b6"/><circle cx="19" cy="19" r="6.5" fill="#d9e4ec" stroke="#22323f" stroke-width="1.5"/><path d="M19 13.5v11M13.5 19h11" stroke="#22323f" stroke-width="1.6"/><rect x="28" y="14" width="2.6" height="10" rx="1.2" fill="#ffc93f"/><path d="M9 34v3M31 34v3" stroke="#22323f" stroke-width="3"/></svg>';
const TICKET = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M9 4h22v32l-3.700-2.500L23.700 36 20 33.500 16.300 36l-3.600-2.500L9 36z" fill="#fff6e0" stroke="#8e1f18" stroke-width="1.600"/><path d="M13 11h14M13 16h14M13 21h8" stroke="#8a7a60" stroke-width="2"/><circle cx="26" cy="25" r="5.500" fill="#e0362b"/><path d="M26 22v3.500M26 28v.1" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/></svg>';
const oops = (e: Receipt): string => ({ '': '', atraso: t('ouro.o.late', 'atrasou'), multa: t('ouro.o.fine', 'levou multa'), avaria: t('ouro.o.crash', 'amassou') })[e.oops];

const free = (n: number): string => (n === 1 ? t('ouro.y.free1', '1 livre') : t('ouro.y.freeN', '{n} livres', { n }));
export class Crew implements Page {
  readonly el = h('oe-page oe-cw');
  private list: HTMLElement;
  private live = false;
  private t = 0;
  private sig = '';

  constructor(private d: Desk) {
    this.el.innerHTML = '<div class="oe-list" data-touch-ignore></div>';
    this.list = this.el.firstElementChild as HTMLElement;
    taps(this.el, (k, v, b) => {
      const w = d.s.co.staff.find((q) => q.id === Number(v));
      if (k === 'done') this.receipts();
      else if (k === 'hire') this.hiring();
      else if (k === 'send' && w) this.send(w, b);
      else if (k === 'who' && w) this.driver(w);
      else if (k === 'rig') this.rig(d.s.fleet.find((q) => q.id === Number(v))!, b);
      else if (k === 'more') this.shop();
      else if (k === 'office') this.office(b);
      else if (k === 'sec') this.secretary(b);
      else if (k === 'fines') this.fines();
    });
  }
  show(): void {
    this.live = true;
    this.d.garage.focus('capa');
    this.paint();
  }
  hide(): void {
    this.live = false;
  }
  /** paga; sem dinheiro, treme e avisa */
  private spend(n: number, b: HTMLElement): boolean {
    const s = this.d.s;
    if (s.money < n) {
      nope(b);
      sfx.bump();
      this.d.say(t('ouro.noMoney', 'Falta dinheiro. Faça mais um frete!'), 'bad');
      return false;
    }
    s.money -= n;
    if (n) audio.cash();
    return true;
  }
  private done(): void {
    this.d.sync();
    if (this.live) this.paint();
  }
  /** não dá: treme e diz por quê */
  private no(b: HTMLElement, text: string): void {
    nope(b);
    sfx.bump();
    this.d.say(text, 'bad');
    speak(text);
  }
  private send(w: Driver, b: HTMLElement): void {
    const why = whyNot(this.d.s);
    if (why) return this.no(b, whyText(this.d, why));
    openSend(this.d, { who: w });
  }
  private rig(o: Owned, b: HTMLElement): void {
    const s = this.d.s;
    const n = repairCost(o);
    const w = holder(s, o);
    if (w && w !== 'eu') return this.no(b, t('ouro.y.with', 'Está na estrada com {n}.', { n: w.name }));
    if (!n) return void speak(modelOf(o.m).name);
    if (!this.spend(n, b)) return;
    fixAll(o);
    sfx.thunk();
    this.done();
  }
  private office(b: HTMLElement): void {
    const c = this.d.s.co;
    const n = OFFICE[c.office + 1];
    if (!n || !this.spend(n.price, b)) return;
    c.office++;
    this.d.say(t('ouro.offUp', 'Escritório maior: {n} vagas!', { n: n.slots }));
    this.done();
  }
  private fines(): void {
    const { s } = this.d;
    const why: Record<FineWhy, string> = { radar: t('ouro.fi.radar', 'Velocidade'), sinal: t('ouro.fi.sinal', 'Sinal vermelho'), placa: t('ouro.fi.placa', 'Placa suja'), peso: t('ouro.fi.peso', 'Peso'), pedagio: t('ouro.fi.pedagio', 'Pedágio'), batida: t('ouro.fi.batida', 'Batida') };
    const m = this.d.modal('', 'oe-fm');
    const draw = () => {
      if (!s.fines.length) return m.close();
      m.el.firstElementChild!.innerHTML = `<button class="oe-x" data-k="x" aria-label="${esc(t('ouro.close', 'Fechar'))}">${I.close}</button><h3>${esc(t('ouro.fines', 'Multas'))}</h3><div class="oe-fl">${s.fines.map((f) => `<div><span><b>${esc(why[f.why])}</b><small>${esc(f.at)}${f.part ? ` · ${esc(t('ouro.fi.part', '{n} por entrega', { n: fmt(f.part) }))}` : ''}</small></span><b>${fmt(f.due)}${COIN}</b><button class="oe-take" data-k="pay" data-v="${f.id}">${esc(t('ouro.payUp', 'Pagar'))}</button></div>`).join('')}</div>${blocking(s).length ? `<button class="oe-buy" data-k="split">${esc(t('ouro.fi.split', 'Parcelar tudo em 4 entregas'))}</button>` : ''}`;
    };
    draw();
    taps(m.el, (k, v, b) => {
      if (k === 'x') return m.close();
      if (k === 'split') splitFines(s);
      else {
        const f = s.fines.find((q) => q.id === Number(v));
        if (!f) return;
        if (!payFine(s, f)) {
          nope(b);
          sfx.bump();
          return this.d.say(t('ouro.fi.poor', 'Falta dinheiro. Você pode parcelar!'), 'bad');
        }
      }
      audio.cash();
      draw();
      this.done();
    });
  }
  private secretary(b: HTMLElement): void {
    const c = this.d.s.co;
    const n = SECRETARY[c.sec + 1];
    if (!n || !this.spend(n, b)) return;
    c.sec++;
    this.d.say(t('ouro.secUp2', 'Cada motorista vai mais {n} vezes sozinho!', { n: c.sec }));
    this.done();
  }
  /** recibos das viagens que acabaram: o que entrou e o que saiu, linha por linha */
  private receipts(): void {
    const { s } = this.d;
    const L = [...s.co.done].reverse();
    if (!L.length) return;
    const cell = (n: string, v: number) => (v ? `<span>${esc(n)}<b class="${v < 0 ? 'neg' : ''}">${v < 0 ? '−' : ''}${fmt(Math.abs(v))}</b></span>` : '');
    const all = due(s.co);
    const m = this.d.modal(
      `<button class="oe-x" data-k="x" aria-label="${esc(t('ouro.close', 'Fechar'))}">${I.close}</button><h3>${esc(t('ouro.rc', 'Viagens concluídas'))}</h3><div class="oe-rcs">${L.map((r) => `<div>${face(r.face, 40)}<div><b>${esc(r.who)}</b><small>${cargoPic(r.cargo, 20)}${esc(TOWNS[r.from] ?? '')} ${I.arrow} ${esc(TOWNS[r.to] ?? '')}${r.oops ? ` · <em>${esc(oops(r))}</em>` : ''}</small><p>${cell(t('ouro.rc.job', 'Frete'), r.gross)}${cell(t('ouro.rc.fuel', 'Diesel'), -r.fuel)}${cell(t('ouro.rc.wage', 'Salário'), -r.wage)}${cell(t('ouro.rc.loss', 'Prejuízo'), -r.loss)}</p></div><b class="oe-pay${r.net < 0 ? ' neg' : ''}">${r.net < 0 ? '−' : '+'}${fmt(Math.abs(r.net))}</b></div>`).join('')}</div><button class="oe-go" data-k="ok">${esc(t('ouro.claim', 'Receber'))} ${fmt(all)}${COIN}</button>`,
      'oe-rcm',
    );
    faces(m.el);
    taps(m.el, (k) => {
      m.close();
      if (k !== 'ok') return;
      const n = collect(s);
      audio.cash();
      success();
      this.d.say(`${n < 0 ? '−' : '+'}${fmt(Math.abs(n))}`, n < 0 ? 'bad' : 'good');
      this.done();
    });
  }

  private row(w: Driver, why: boolean): string {
    const { s } = this.d;
    const r = w.run;
    const o = r && s.fleet.find((q) => q.id === r.truck);
    const p = r && progress(s.co, r);
    const info = `<button class="oe-info" data-k="who" data-v="${w.id}">${face(w.face)}<span><b>${esc(w.name)}</b><small><i>${esc(t('ouro.lv', 'Nv {n}', { n: w.lvl }))}</i>${stars(starsOf(w.care))}</small></span></button>`;
    if (!r || !p) return `<div class="oe-row drv" data-id="${w.id}">${info}<div class="oe-run"><small class="${why ? 'bad' : 'ok'}">${esc(why ? t('ouro.y.wait', 'Sem caminhão livre') : t('ouro.y.free', 'Livre'))}</small></div><button class="oe-take${why ? ' off' : ''}" data-k="send" data-v="${w.id}">${esc(t('ouro.s.go', 'Mandar'))}</button></div>`;
    return `<div class="oe-row drv" data-id="${w.id}">${info}<div class="oe-run"><small>${cargoPic(r.job.cargo, 18)}${esc(TOWNS[r.job.from])}<u>${I.arrow}</u>${esc(TOWNS[r.job.to])}</small><i class="oe-pg"><u style="width:${p.part * 100}%"></u></i><small class="t">${I.clock}<s>${span(p.left / 60000)}</s>${r.left ? `<em>+${r.left}×</em>` : ''}</small></div>${o ? `<span class="oe-rig">${truckPic(o.m, 48)}</span>` : ''}<b class="oe-pay">${fmt(r.gross - r.fuel - r.wage)}${COIN}</b></div>`;
  }
  private truck(o: Owned): string {
    const w = holder(this.d.s, o);
    const bad = condOf(o) < STOPPED;
    const n = repairCost(o);
    const txt = w === 'eu' ? t('ouro.y.you', 'com você') : w ? w.name : bad ? t('ouro.y.fix', 'quebrado') : t('ouro.y.freeT', 'livre');
    return `<button class="oe-tkc${w ? '' : bad ? ' bad' : ' free'}" data-k="rig" data-v="${o.id}" aria-label="${esc(modelOf(o.m).name)}">${truckPic(o.m, 60)}<span>${esc(txt)}</span><i><u style="width:${condOf(o)}%" class="${condOf(o) < 45 ? 'low' : ''}"></u></i>${!w || w === 'eu' ? (n > 200 || bad ? `<em>${I.wrench}${short(n)}</em>` : '') : ''}</button>`;
  }
  private paint(): void {
    const { s } = this.d;
    const c = s.co;
    const y = this.list.scrollTop;
    const x = this.list.querySelector('.oe-fleet')?.scrollLeft ?? 0;
    const room = slotsOf(c) - c.staff.length;
    const up = OFFICE[c.office + 1];
    const sec = SECRETARY[c.sec + 1];
    const price = (n: number) => `<b>${short(n)}</b>`;
    const why = whyNot(s);
    const noRig = why === 'caminhao' || why === 'quebrado';
    const cash = due(c);
    this.list.innerHTML = `${c.done.length ? `<button class="oe-row box" data-k="done"><span class="oe-safe">${SAFE}</span><span class="oe-inf2"><b>${esc(c.done.length === 1 ? t('ouro.rc.1', '1 viagem concluída') : t('ouro.rc.n', '{n} viagens concluídas', { n: c.done.length }))}</b><small>${esc(t('ouro.rc.p', 'Veja o recibo e receba'))}</small></span><b class="oe-pay${cash < 0 ? ' neg' : ''}">${cash < 0 ? '−' : '+'}${fmt(Math.abs(cash))}${COIN}</b><span class="oe-take">${esc(t('ouro.claim', 'Receber'))}</span></button>` : ''}
      ${s.fines.length ? `<button class="oe-row fin" data-k="fines"><span class="oe-safe">${TICKET}</span><span class="oe-inf2"><b>${esc(t('ouro.fines', 'Multas'))} (${s.fines.length})</b><small>${esc(blocking(s).length ? t('ouro.finesP', 'Pague ou parcele para passar da divisa') : t('ouro.finesOk', 'Parceladas: tudo em dia'))}</small></span><b class="oe-pay neg">${fmt(owed(s))}${COIN}</b>${I.arrow}</button>` : ''}
      <h4>${I.crew}${esc(t('ouro.drivers', 'Motoristas'))} ${c.staff.length}/${slotsOf(c)}<span>${esc(free(freeDrivers(c).length))}</span></h4>
      ${noRig ? `<p class="oe-why">${I.car}${esc(whyText(this.d, why))}</p>` : ''}
      ${c.staff.map((w) => this.row(w, noRig)).join('')}
      ${room > 0 ? `<button class="oe-row add" data-k="hire">${I.plus}<b>${esc(t('ouro.hire', 'Contratar motorista'))}</b></button>` : ''}
      <h4>${I.car}${esc(t('ouro.fleet', 'Caminhões'))} ${s.fleet.length}<span>${esc(free(freeTrucks(s).length))}</span></h4>
      <div class="oe-fleet">${s.fleet.map((o) => this.truck(o)).join('')}<button class="oe-tkc add" data-k="more">${I.plus}<span>${esc(t('ouro.buy', 'Comprar'))}</span></button></div>
      <h4>${I.box}${esc(t('ouro.office', 'Escritório'))}</h4>
      <div class="oe-row tall">${housePic(c.office, 74)}<div class="oe-inf2"><b>${esc(t('ouro.lv', 'Nv {n}', { n: c.office + 1 }))}</b><small>${esc(slotsOf(c) === 1 ? t('ouro.slot1', '1 vaga de motorista') : t('ouro.slots', '{n} vagas de motorista', { n: slotsOf(c) }))}</small>${up ? `<small class="nx">${I.up}${esc(t('ouro.slotsN', 'vai para {n} vagas', { n: up.slots }))}</small>` : ''}</div>${up ? `<button class="oe-take" data-k="office">${esc(t('ouro.grow', 'Aumentar'))}${price(up.price)}</button>` : `<span class="oe-max">${I.check}</span>`}</div>
      <div class="oe-row">${face('sec')}<div class="oe-inf2"><b>${esc(t('ouro.sec', 'Secretária'))}</b><small>${esc(c.sec ? t('ouro.secN2', 'Manda cada motorista mais {n} vezes e gasta menos diesel', { n: c.sec }) : t('ouro.secP2', 'Manda o motorista de novo sozinha e gasta menos diesel'))}</small></div>${sec ? `<button class="oe-take" data-k="sec">${esc(c.sec ? t('ouro.train', 'Treinar') : t('ouro.hireS', 'Contratar'))}${price(sec)}</button>` : `<span class="oe-max">${I.check}</span>`}</div>`;
    faces(this.list);
    this.list.scrollTop = y;
    this.list.querySelector('.oe-fleet')!.scrollLeft = x;
    this.sig = this.mark();
  }
  private mark(): string {
    const { s } = this.d;
    const c = s.co;
    return `${s.fines.map((f) => f.due + f.part).join()}|${c.done.length}|${s.cur}|${s.fleet.map((o) => `${o.id}:${Math.round(condOf(o))}`).join()}|${c.staff.map((w) => `${w.id}:${w.lvl}:${w.run?.t1 ?? 0}`).join()}`;
  }
  tick(dt: number): void {
    this.t += dt;
    if (!this.live || this.t < 1) return;
    this.t = 0;
    if (this.mark() !== this.sig) return this.paint();
    for (const w of this.d.s.co.staff) {
      const e = w.run && this.list.querySelector<HTMLElement>(`.drv[data-id="${w.id}"]`);
      if (!e || !w.run) continue;
      const p = progress(this.d.s.co, w.run);
      e.querySelector<HTMLElement>('.oe-pg u')!.style.width = `${p.part * 100}%`;
      e.querySelector('.t s')!.textContent = span(p.left / 60000);
    }
  }

  private hiring(): void {
    const { s } = this.d;
    const { cast } = host();
    const L = candidates(s.co, cast.people, cast.mine());
    const m = this.d.modal(
      `<button class="oe-x" data-k="x" aria-label="${esc(t('ouro.close', 'Fechar'))}">${I.close}</button><h3>${esc(t('ouro.hire', 'Contratar motorista'))}</h3><div class="oe-cds">${L.map((o, i) => `<div class="oe-cd">${face(o.face, 62)}<b>${esc(o.name)}</b>${stars(starsOf(o.care))}<small>${esc(t('ouro.level', 'Nível {n}', { n: o.lvl }))}</small><small class="sl">${I.clock}${fmt(o.sal)}${COIN}/h</small><button class="oe-buy" data-k="ok" data-v="${i}">${fmt(o.fee)}${COIN}</button></div>`).join('')}</div>`,
      'oe-hr',
    );
    faces(m.el);
    taps(m.el, (k, v, b) => {
      if (k === 'x') return m.close();
      const o = L[Number(v)];
      if (!this.spend(o.fee, b)) return;
      const w = hire(s.co, o);
      m.close();
      this.done();
      if (!w) return;
      const hi = t('ouro.hired', '{n} entrou na empresa!', { n: w.name });
      this.d.say(hi);
      speak(hi);
    });
  }
  /** mais um caminhão para os motoristas */
  private shop(): void {
    const { s } = this.d;
    const m = this.d.modal(
      `<button class="oe-x" data-k="x" aria-label="${esc(t('ouro.close', 'Fechar'))}">${I.close}</button><h3>${esc(t('ouro.moreT', 'Mais um caminhão'))}</h3><div class="oe-cds">${MODELS.map((q) => `<div class="oe-cd tk">${truckPic(q.id, 78)}<b>${esc(q.name)}</b><small>${esc(t('ouro.haul', 'Frete +{n}%', { n: Math.round((haul({ m: q.id } as Owned) - 1) * 100) }))}</small><button class="oe-buy${spareCost(q.id) > s.money ? ' poor' : ''}" data-k="ok" data-v="${q.id}">${short(spareCost(q.id))}${COIN}</button></div>`).join('')}</div>`,
      'oe-hr',
    );
    taps(m.el, (k, v, b) => {
      if (k === 'x') return m.close();
      if (!this.spend(spareCost(v), b)) return;
      addTruck(s, v);
      sfx.thunk();
      m.close();
      const txt = t('ouro.moreOk', 'Mais um caminhão na frota!');
      this.d.say(txt);
      speak(txt);
      this.done();
    });
  }
  private driver(w: Driver): void {
    const { s } = this.d;
    const m = this.d.modal(
      `<button class="oe-x" data-k="x" aria-label="${esc(t('ouro.close', 'Fechar'))}">${I.close}</button><div class="oe-cd">${face(w.face, 62)}<b>${esc(w.name)}</b>${stars(starsOf(w.care))}<small>${esc(t('ouro.level', 'Nível {n}', { n: w.lvl }))}</small><small class="sl">${I.clock}${fmt(w.sal)}${COIN}/h</small><small>${esc(t('ouro.dvTrips', '{n} rotas', { n: fmt(w.trips) }))} · ${fmt(w.km)} km</small><small>${esc(t('ouro.made', 'Trouxe {n}', { n: fmt(w.made) }))}</small>${w.run ? `<small class="ok">${esc(t('ouro.s.back2', 'Volta em {n}', { n: span(progress(s.co, w.run).left / 60000) }))}</small>` : `<button class="oe-buy" data-k="send">${esc(t('ouro.s.go', 'Mandar'))}</button><button class="oe-bye" data-k="bye">${esc(t('ouro.fire', 'Demitir'))}</button>`}</div>`,
      'oe-hr',
    );
    faces(m.el);
    let sure = false;
    taps(m.el, (k, _v, b) => {
      if (k === 'x') return m.close();
      if (k === 'send') {
        if (!whyNot(s)) m.close();
        return this.send(w, b);
      }
      if (!sure) {
        sure = true;
        b.textContent = t('ouro.sure', 'Tem certeza?');
        return;
      }
      if (!fire(s.co, w)) return nope(b);
      m.close();
      this.done();
    });
  }
  free(W: number, H: number): [number, number, number, number] {
    return W > H ? [W * 0.6, 46, 0, 20] : [0, 170, 0, H * 0.54];
  }
}
