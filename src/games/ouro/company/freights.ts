/* OURO TRUCK — FRETES: mural vivo. Fretes entram, vencem e são levados por outros; leilões correm embaixo.
 * Cada lugar da lista é fixo: quando um frete sai, o lugar esvazia e o próximo entra nele, então nada pula debaixo
 * do dedo. O toque vale pelo frete que estava lá quando o dedo desceu. */
import { conteudo } from '../conteudo';
import { audio } from '../../../core/audio';
import { success } from '../../../core/haptics';
import { sfx } from '../../../3d/common/sfx';
import { t } from '../../../i18n';
import { speak } from '../../voo/voice';
import { aboard } from '../body';
import { CARGO, fora, paperOf, TOWNS, TREM_S, trens, ufOf, type Job } from '../freight';
import { CV_TRI, falta, NV_TREM, trava } from './nivel';
import { nivelTela } from './nivelui';
import { cargoName, cargoPic } from './cargo3d';
import { Feed } from './feed';
import { Auc, CREW_MAX, CREW_SLOTS, GOLD, LIVE, lotAt, lotOf, RIVALS, SLOTS, turnOf, type Lot } from './market';
import { WON_MAX } from './staff';
import { mine } from './trucks';
import { COIN, esc, fmt, h, I, nope, taps, type Desk, type Page } from './ui';

/** o que a linha mostra agora */
interface Row {
  el: HTMLElement;
  key: string;
  /** esvaziando até (ms) */
  hush: number;
}
export class Freights implements Page {
  readonly el = h('oe-page oe-fr');
  readonly feed: Feed;
  private list: HTMLElement;
  private wonEl: HTMLElement;
  private rows: Row[] = [];
  private aucEl: HTMLElement[] = [];
  private aucs: (Auc | null)[] = Array(LIVE).fill(null);
  /** leilões em que eu dei lance: chave → último lance meu */
  private mineBid = new Map<string, number>();
  private lead = new Map<string, string>();
  private paid = new Set<string>();
  private live = false;
  private slow = 0;
  /** chave que estava debaixo do dedo quando ele desceu */
  private down = '';
  private town = -1;

  constructor(
    private d: Desk,
    /** número da transportadora (1 a 3) */
    firm: number,
  ) {
    this.feed = new Feed({ firm, truck: mine(d.s).m });
    this.feed.onNoBid = () => {
      sfx.bump();
      d.say(t('ouro.bidLate', 'Alguém deu lance antes. Tente de novo!'), 'bad');
    };
    this.el.innerHTML = `<div class="oe-list" data-touch-ignore><h4 class="top"></h4><div class="oe-won"></div>${'<div class="oe-row lot"></div>'.repeat(SLOTS)}<h4 class="red">${I.clock}${esc(t('ouro.auction', 'Leilão: quem dá mais leva'))}</h4>${'<div class="oe-row auc"></div>'.repeat(LIVE)}</div>`;
    this.list = this.el.firstElementChild as HTMLElement;
    this.wonEl = this.list.querySelector('.oe-won')!;
    this.rows = [...this.list.querySelectorAll<HTMLElement>('.lot')].map((el) => ({ el, key: '', hush: 0 }));
    this.aucEl = [...this.list.querySelectorAll<HTMLElement>('.auc')];
    const at = (e: Event) => (e.target as HTMLElement).closest<HTMLElement>('[data-k]');
    this.list.addEventListener('pointerdown', (e) => (this.down = at(e)?.dataset.v ?? ''), true);
    taps(this.el, (k, v, b) => {
      // a linha trocou entre o dedo descer e subir: não vale
      if (this.down && this.down !== v) return;
      if (k === 'take') this.take(v);
      else if (k === 'won') {
        const j = d.s.co.won.find((q) => q.id === Number(v));
        if (j) d.leave(j);
      } else if (k === 'fora') {
        const j = this.fora;
        if (j) d.leave(j);
      } else if (k === 'trem') this.trem(v, b);
      else if (k === 'bid') this.bid(v, b);
      else if (k === 'say') {
        const j = this.jobOf(v);
        if (j) speak(`${cargoName(j.leva ?? j.cargo)}. ${TOWNS[j.from]}, ${t('ouro.toTown', 'para {n}', { n: TOWNS[j.to] })}`);
      }
    });
  }
  /** frete na outra região do mapa, com o caminhão da empresa de lá */
  private get fora(): Job | null {
    return fora(Math.floor(this.feed.now() / 86400), this.town);
  }
  /** bitrem e tritrem desta cidade, menos os que já foram */
  private get trens(): Job[] {
    return trens(Math.floor(this.feed.now() / TREM_S), this.town).filter((j) => !this.d.s.co.trens?.includes(j.id));
  }
  private trem(key: string, b: HTMLElement): void {
    const j = this.jobOf(key);
    if (!j) return this.won();
    const w = trava(this.d.s, j);
    if (!w) return this.d.leave(j);
    if (w === 'nivel') return nivelTela(this.d);
    nope(b);
    sfx.bump();
    const x = w === 'toco' ? t('ouro.tr.toco', 'Caminhão inteiro não puxa carreta. Troque por um cavalo!') : t('ouro.tr.motor', 'Tritrem pede motor de {n} cv ou mais.', { n: CV_TRI });
    this.d.say(x, 'bad');
    speak(x);
  }
  private tremHtml(): string {
    const { s } = this.d;
    const L = this.trens;
    if (!L.length) return '';
    return `<div class="oe-trem">${L.map((j) => {
      const n = j.rigs!;
      const f = falta(s, NV_TREM[n]);
      const nome = n === 2 ? t('ouro.tr.bi', 'Bitrem') : t('ouro.tr.tri', 'Tritrem');
      return `<div class="oe-row trem${f ? ' preso' : ''}"><em>${esc(nome)}</em>${this.info(j, `t${j.id}`)}<b class="oe-pay">${this.pay(j)}${COIN}</b><button class="oe-take${f ? ' alt' : ''}" data-k="trem" data-v="t${j.id}">${f ? `${I.lock}<small>${esc(t('ouro.level', 'Nível {n}', { n: NV_TREM[n] }))}</small>` : esc(t('ouro.pick', 'Pegar'))}</button></div>`;
    }).join('')}</div>`;
  }
  private vez = 0;
  private jobOf(key: string): Job | undefined {
    if (key === 'fora') return this.fora ?? undefined;
    if (key[0] === 't') return this.trens.find((q) => `t${q.id}` === key);
    return this.d.s.co.won.find((q) => String(q.id) === key) ?? this.aucs.find((a) => a?.key === key)?.job ?? lotOf(this.town, key, this.feed.now(), this.feed.tookAt)?.job;
  }
  /** a tela abriu, ou o jogador chegou em outra cidade */
  reset(): void {
    this.town = this.d.s.town;
    this.feed.me.truck = mine(this.d.s).m;
    this.feed.open(this.town);
    this.aucs.fill(null);
    this.mineBid.clear();
    for (const r of this.rows) (r.key = ''), (r.hush = 0);
    this.list.querySelector('.top')!.innerHTML = `${I.box}${esc(t('ouro.board', 'Fretes em {n}', { n: TOWNS[this.town] }))}<i></i>`;
    this.step(true);
    this.won();
  }
  close(): void {
    this.feed.close();
  }
  /** entrou em outro servidor (ou saiu): liga de novo, no mural de lá */
  rede(): void {
    this.feed.close();
    this.reset();
  }
  show(): void {
    this.live = true;
    // trocou de caminhão ou de carroceria: os valores mudam
    for (const r of this.rows) r.key = '';
    this.d.garage.focus('capa');
    this.won();
    this.step(true);
  }
  hide(): void {
    this.live = false;
  }
  private take(key: string): void {
    const l = lotOf(this.town, key, this.feed.now(), this.feed.tookAt);
    if (!l) return;
    this.d.leave(l.job, l);
  }
  /** quanto este caminhão recebe pelo frete */
  private pay(j: Job): string {
    return fmt(aboard(this.d.s.look, j).pay);
  }
  private info(j: Job, key: string): string {
    return `<button class="oe-info" data-k="say" data-v="${key}">${cargoPic(j.leva ?? j.cargo, 42)}<span><b>${esc(j.firm ?? '')}</b><small class="oe-way"><i>${I.box}${esc(cargoName(j.leva ?? j.cargo))}</i><i>${I.pin}${fmt(paperOf(j))} km</i><i class="oe-or"><s></s><span>${esc(TOWNS[j.from])}</span></i><i>${(j.via ?? []).map((v) => `<u>${I.arrow}</u>${cargoPic(v.cargo, 16)}${esc(TOWNS[v.town])}`).join('')}<u>${I.arrow}</u>${esc(TOWNS[j.to])}</i></small></span></button>`;
  }
  /** fretes ganhos no leilão: ficam em cima até alguém levar */
  private won(): void {
    const { won } = this.d.s.co;
    const was = this.wonEl.offsetHeight;
    this.wonEl.innerHTML = won.map((j) => `<div class="oe-row won">${this.info(j, String(j.id))}<b class="oe-pay">${this.pay(j)}${COIN}</b><button class="oe-take" data-k="won" data-v="${j.id}">${esc(t('ouro.pick', 'Pegar'))}</button></div>`).join('') + this.longe() + this.tremHtml();
    // a lista cresceu em cima: rola junto para o que está debaixo do dedo não sair do lugar
    if (this.list.scrollTop > 0) this.list.scrollTop += this.wonEl.offsetHeight - was;
  }
  /** convite para a Transamazônica (ou de volta): sempre no alto do mural, para ninguém procurar o caminho */
  private longe(): string {
    const j = this.fora;
    if (!j) return '';
    const la = ufOf(j.from) === 'PA';
    const nome = la ? t('ouro.fora.tx', 'Transamazônica: terra, barro e balsa') : t('ouro.fora.sul', 'De volta ao Sul');
    const como = t('ouro.fora.como', 'O caminhão da empresa espera em {c}', { c: TOWNS[j.from] });
    return `<div class="oe-fora${la ? '' : ' sul'}"><h5><b>${esc(nome)}</b><small>${esc(como)}</small></h5><div class="oe-row won">${this.info(j, 'fora')}<b class="oe-pay">${this.pay(j)}${COIN}</b><button class="oe-take" data-k="fora" data-v="fora">${esc(t('ouro.fora.ir', 'Ir para lá'))}</button></div></div>`;
  }
  private fill(e: HTMLElement, l: Lot): void {
    const j = l.job;
    const tag = j.gold ? `<em class="oe-x2">${I.car}2x</em>` : j.crew && conteudo.aberto?.() ? `<em class="oe-cr">${I.crew}<b></b></em>` : CARGO[j.cargo].escort ? `<em class="oe-x2">${I.car}</em>` : '';
    e.className = `oe-row lot${j.gold ? ' gold' : ''}`;
    e.innerHTML = `${this.info(j, l.key)}<b class="oe-pay">${this.pay(j)}${COIN}</b>${tag}<button class="oe-take" data-k="take" data-v="${l.key}">${esc(t('ouro.pick', 'Pegar'))}</button><i class="oe-life"></i>`;
  }
  /** por que o frete saiu: outra pessoa, outra transportadora, ou o prazo venceu */
  private bye(r: Row): void {
    const [s, n, g] = r.key.split('.').map(Number);
    const human = this.feed.took.get(r.key);
    const l = lotOf(this.town, `${s}.${n}.${g}`, this.feed.now(), this.feed.tookAt);
    const who = human ? (human.id === this.feed.me.id ? '' : human.name) : l && l.who >= 0 ? RIVALS[l.who].name : '';
    const txt = who ? t('ouro.tookBy', '{n} pegou', { n: who }) : human ? '' : t('ouro.expired', 'Prazo acabou');
    r.el.insertAdjacentHTML('beforeend', txt ? `<span class="oe-bye2">${esc(txt)}</span>` : '');
    r.el.classList.add('out');
  }
  private step(first = false): void {
    const now = this.feed.now();
    const vez = Math.floor(now / TREM_S);
    if (vez !== this.vez) {
      this.vez = vez;
      if (!first) this.won();
    }
    const ms = performance.now();
    this.rows.forEach((r, slot) => {
      let l = lotAt(this.town, slot, now, this.feed.tookAt);
      // sala de espera aberta segura o frete no mural até o comboio sair
      if (CREW_SLOTS.includes(slot) && r.key && l?.key !== r.key && this.feed.crew.has(r.key)) l = lotOf(this.town, r.key, now, this.feed.tookAt) ?? l;
      const key = l?.key ?? '';
      if (key !== r.key) {
        if (r.key && !first) {
          this.bye(r);
          r.hush = ms + 1500;
          r.key = '';
          return;
        }
        if (ms < r.hush && !first) return;
        r.key = key;
        if (!l) {
          r.el.className = 'oe-row lot none';
          r.el.innerHTML = '';
          return;
        }
        this.fill(r.el, l);
        if (!first) r.el.classList.add('in');
      }
      if (!l) {
        if (r.el.classList.contains('out') && ms > r.hush) (r.el.className = 'oe-row lot none'), (r.el.innerHTML = '');
        return;
      }
      const left = Math.max(0, Math.min(1, (l.to - now) / 60));
      const bar = r.el.querySelector<HTMLElement>('.oe-life')!;
      bar.style.transform = `scaleX(${left.toFixed(3)})`;
      bar.classList.toggle('hot', left < 0.25);
      if (l.job.crew && conteudo.aberto?.()) {
        const n = this.feed.crew.get(l.key)?.who.length ?? 0;
        const c = r.el.querySelector('.oe-cr b')!;
        const txt = `${n}/${CREW_MAX}`;
        if (c.textContent !== txt) c.textContent = txt;
        r.el.classList.toggle('open', n > 0);
      }
    });
    this.auctions(now);
    const dot = this.list.querySelector('.top i')!;
    dot.className = this.feed.online ? 'on' : '';
  }

  /* ------------------------------ leilão ------------------------------ */
  private auctions(now: number): void {
    const s = this.d.s;
    const me = this.feed.me.id;
    for (let i = 0; i < LIVE; i++) {
      const n = turnOf(this.town, i, now);
      let a = this.aucs[i];
      if (a?.n !== n) {
        a = this.aucs[i] = new Auc(this.town, i, n);
        a.to(now, this.feed.bids.get(a.key) ?? []);
        this.build(this.aucEl[i], a);
      }
      const was = a.done;
      a.to(now, this.feed.bids.get(a.key) ?? []);
      const sig = `${a.lead?.id || a.lead?.r}:${a.lead?.bid}:${a.done}`;
      if (this.lead.get(a.key) !== sig) {
        const old = this.lead.get(a.key);
        this.lead.set(a.key, sig);
        this.fresh(this.aucEl[i], a, !!old);
        if (old?.startsWith(`${me}:`) && a.lead && a.lead.id !== me && !a.done) {
          sfx.boing();
          this.d.say(t('ouro.outbid', '{n} cobriu seu lance!', { n: a.lead.name }), 'bad');
        }
      }
      // espera um instante depois do fim: pode ter lance ainda chegando pela rede
      if (a.done && was && this.mineBid.has(a.key) && !this.paid.has(a.key) && now > a.end + (this.feed.online ? 1.2 : 0)) this.finish(a);
      const c = this.aucEl[i].querySelector<HTMLElement>('.oe-sec')!;
      const txt = String(Math.max(0, Math.ceil(a.end - now)));
      if (c.textContent !== txt) {
        c.textContent = txt;
        c.classList.toggle('hot', a.end - now < 10 && !a.done);
      }
    }
    if (this.lead.size > 60) this.lead.clear();
    void s;
  }
  private finish(a: Auc): void {
    const s = this.d.s;
    this.paid.add(a.key);
    const name = cargoName(a.job.leva ?? a.job.cargo);
    if (a.lead?.id !== this.feed.me.id) return this.d.say(t('ouro.lostJob', '{n} levou o leilão.', { n: a.lead?.name ?? '' }), 'bad');
    s.money -= a.lead.bid;
    s.co.won.push({ ...a.job, bid: a.lead.bid });
    s.co.auctions++;
    audio.cash();
    success();
    const txt = t('ouro.wonJob', 'Leilão ganho: {n}!', { n: name });
    this.d.say(txt);
    speak(txt);
    this.d.sync();
    this.won();
  }
  private build(e: HTMLElement, a: Auc): void {
    e.className = 'oe-row auc in';
    e.innerHTML = `${this.info(a.job, a.key)}<b class="oe-pay">${fmt(a.job.pay)}${COIN}</b><span class="oe-lead"></span><i class="oe-sec"></i><button class="oe-bid" data-k="bid" data-v="${a.key}"></button>`;
    this.lead.delete(a.key);
  }
  private fresh(e: HTMLElement, a: Auc, flash: boolean): void {
    const you = a.lead?.id === this.feed.me.id;
    const lead = e.querySelector<HTMLElement>('.oe-lead')!;
    lead.className = `oe-lead${a.lead ? '' : ' no'}${you ? ' you' : ''}`;
    lead.innerHTML = a.lead ? `<small>${esc(you ? this.d.firm : a.lead.name)}</small><b>${fmt(a.lead.bid)}</b>` : '';
    if (flash) {
      void lead.offsetWidth;
      lead.classList.add('up');
    }
    const b = e.querySelector<HTMLButtonElement>('.oe-bid')!;
    b.disabled = a.done || you;
    b.innerHTML = a.done ? esc(you ? t('ouro.won', 'Ganhou!') : t('ouro.over', 'Acabou')) : you ? I.check : `<small>${esc(t('ouro.bid', 'Dar lance'))}</small><b>${fmt(a.next)}</b>`;
    e.classList.toggle('done', a.done);
    e.classList.toggle('mine', you);
  }
  /** leilões em que estou na frente agora */
  private leading(): Auc[] {
    return this.aucs.filter((a): a is Auc => !!a && a.lead?.id === this.feed.me.id && !this.paid.has(a.key));
  }
  private bid(key: string, b: HTMLElement): void {
    const s = this.d.s;
    const a = this.aucs.find((q) => q?.key === key);
    if (!a || a.done || a.lead?.id === this.feed.me.id) return;
    const L = this.leading();
    if (s.co.won.length + L.length >= WON_MAX) {
      nope(b);
      return this.d.say(t('ouro.wonFull', 'Leve primeiro os fretes que você já ganhou.'), 'bad');
    }
    if (a.next > s.money - L.reduce((n, q) => n + q.lead!.bid, 0)) {
      nope(b);
      sfx.bump();
      return this.d.say(t('ouro.noMoney', 'Falta dinheiro. Faça mais um frete!'), 'bad');
    }
    this.mineBid.set(a.key, a.next);
    this.feed.bid(a.key, a.next);
    sfx.pick();
    this.step();
  }
  tick(dt: number): void {
    this.slow += dt;
    if (this.slow < (this.live ? 0.1 : 0.5)) return;
    this.slow = 0;
    this.step();
  }
  /** o que dá para passar a um motorista agora */
  board(): { job: Job; lot?: Lot }[] {
    const now = this.feed.now();
    return [...this.d.s.co.won.map((job) => ({ job })), ...this.trens.filter((j) => !falta(this.d.s, NV_TREM[j.rigs!])).map((job) => ({ job })), ...Array.from({ length: SLOTS }, (_, i) => lotAt(this.town, i, now, this.feed.tookAt)).flatMap((l) => (l && !this.feed.crew.has(l.key) ? [{ job: l.job, lot: l }] : []))];
  }
  /** a carga especial de agora */
  get gold(): Job | undefined {
    const j = lotAt(this.town, GOLD, this.feed.now(), this.feed.tookAt)?.job;
    return j?.gold ? j : undefined;
  }
  free(W: number, H: number): [number, number, number, number] {
    return W > H ? [W * 0.6, 46, 0, 20] : [0, 170, 0, H * 0.54];
  }
}
