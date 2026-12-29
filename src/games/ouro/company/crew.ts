/* OURO TRUCK — EMPRESA: o escritório em 3D visto de cima (house.ts) e, na coluna da esquerda, equipe, frota, escritórios
 * e contas. Tocar numa sala abre os móveis dela. */
import type * as THREE from 'three';
import type { Tier } from '../../../core/quality';
import type { Hauler } from '../../../3d/vehicle/custom/hauler';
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
import { House } from './house';
import { bookPic, housePic, itemPic, stylePic } from './office3d';
import { branchPrice, buyItem, comfort, hasStyle, IN, investedIn, LOCAL, levelOf, moodK, openBranch, premisesOf, itemPrice, roomPart, ROOMS, setStyle, STYLES, stylePrice, topOf, type ItemId, type Premises, type RoomId, type Side } from './premises';
import { truckPic } from './parts3d';
import { face, faces, openSend, span, stars, whyText } from './send';
import { auxOf, candidates, collect, condOf, due, fire, fireAux, freeDrivers, freeTrucks, haul, hire, hireAux, holder, OFFICE, progress, repairCost, ROLE_PRICE, settleAux, slotsOf, spareCost, starsOf, STOPPED, track, trainAux, whyNot, type Driver, type Receipt, type Role } from './staff';
import { addTruck, modelOf, MODELS, type Owned } from './trucks';
import { COIN, esc, fmt, h, I, nope, short, taps, type Desk, type Page } from './ui';

const SAFE = '<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="4" y="4" width="32" height="30" rx="4" fill="#5d7487" stroke="#22323f" stroke-width="1.6"/><rect x="8" y="8" width="24" height="22" rx="2.5" fill="#8ba4b6"/><circle cx="19" cy="19" r="6.5" fill="#d9e4ec" stroke="#22323f" stroke-width="1.5"/><path d="M19 13.5v11M13.5 19h11" stroke="#22323f" stroke-width="1.6"/><rect x="28" y="14" width="2.6" height="10" rx="1.2" fill="#ffc93f"/><path d="M9 34v3M31 34v3" stroke="#22323f" stroke-width="3"/></svg>';
const TICKET = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M9 4h22v32l-3.700-2.500L23.700 36 20 33.500 16.300 36l-3.600-2.500L9 36z" fill="#fff6e0" stroke="#8e1f18" stroke-width="1.600"/><path d="M13 11h14M13 16h14M13 21h8" stroke="#8a7a60" stroke-width="2"/><circle cx="26" cy="25" r="5.500" fill="#e0362b"/><path d="M26 22v3.500M26 28v.1" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/></svg>';
const oops = (e: Receipt): string => ({ '': '', atraso: t('ouro.o.late', 'atrasou'), multa: t('ouro.o.fine', 'levou multa'), avaria: t('ouro.o.crash', 'amassou') })[e.oops];

const free = (n: number): string => (n === 1 ? t('ouro.y.free1', '1 livre') : t('ouro.y.freeN', '{n} livres', { n }));
type Part = '' | 'equipe' | 'frota' | 'locais' | 'contas';
const roomName = (r: RoomId): string => ({ recepcao: t('ouro.rm.rec', 'Recepção'), chefe: t('ouro.rm.boss', 'Sala do chefe'), trabalho: t('ouro.rm.work', 'Sala de trabalho'), copa: t('ouro.rm.copa', 'Copa'), banheiro: t('ouro.rm.bath', 'Banheiro') })[r];
const itemName = (i: ItemId): string =>
  ({
    balcao: t('ouro.f.balcao', 'Balcão'), sofa: t('ouro.f.sofa', 'Sofá de espera'), bebida: t('ouro.f.bebida', 'Bebidas'), tv: t('ouro.f.tv', 'Televisão'), planta: t('ouro.f.planta', 'Plantas'),
    mesa: t('ouro.f.mesa', 'Mesa do chefe'), estante: t('ouro.f.estante', 'Estante'), poltrona: t('ouro.f.poltrona', 'Sofá'), quadro: t('ouro.f.quadro', 'Quadro'),
    mesas: t('ouro.f.mesas', 'Mesas de trabalho'), arquivo: t('ouro.f.arquivo', 'Arquivo'), impressora: t('ouro.f.impressora', 'Impressora'), mapa: t('ouro.f.mapa', 'Mapa das rotas'), ar: t('ouro.f.ar', 'Ar-condicionado'),
    geladeira: t('ouro.f.geladeira', 'Geladeira'), fogao: t('ouro.f.fogao', 'Cozinha'), jantar: t('ouro.f.jantar', 'Mesa de almoço'), cafe: t('ouro.f.cafe', 'Café'),
    vaso: t('ouro.f.vaso', 'Vaso'), pia: t('ouro.f.pia', 'Pia'), chuveiro: t('ouro.f.chuveiro', 'Chuveiro'),
  })[i];
const ROLE_FACE: Record<Role, 'sec' | 'conta'> = { assistente: 'sec', contador: 'conta' };
const roleName = (r: Role): string => (r === 'contador' ? t('ouro.r1.count', 'Contador') : t('ouro.r1.help', 'Assistente'));
/** a vantagem em uma linha */
const perk = (r: Role, l: number): string => (r === 'contador' ? t('ouro.pk.count', 'Despesas −{n}%', { n: l * 4 }) : l === 1 ? t('ouro.pk.help1', 'Manda o motorista mais 1 vez') : t('ouro.pk.help', 'Manda o motorista mais {n} vezes', { n: l }));
export class Crew implements Page {
  readonly el = h('oe-page oe-cw');
  private list: HTMLElement;
  private tags: HTMLElement;
  private panel: HTMLElement;
  private live = false;
  private t = 0;
  private sig = '';
  /** o que a coluna abriu; '' = só o escritório */
  private part: Part = '';
  private house: House | null = null;
  /** escritório na tela */
  private at = 0;
  private room: RoomId | null = null;
  private pickd: ItemId | Side = 'balcao';

  constructor(
    private d: Desk,
    private gl: { renderer: THREE.WebGLRenderer; truck: Hauler; tier: Tier },
  ) {
    this.el.innerHTML = '<div class="oe-tags"></div><div class="oe-grp"></div><div class="oe-list" data-touch-ignore></div><div class="oe-fur" data-touch-ignore></div><button class="oe-box" data-k="done" hidden></button>';
    [this.tags, , this.list, this.panel] = [...this.el.children] as HTMLElement[];
    taps(this.el, (k, v, b) => {
      const w = d.s.co.staff.find((q) => q.id === Number(v));
      if (k === 'part') this.go(v as Part);
      else if (k === 'room') this.enter(v as RoomId);
      else if (k === 'shut') this.enter(null);
      else if (k === 'item') this.look(v as ItemId | Side);
      else if (k === 'buy') this.furnish(b);
      else if (k === 'style') this.style(Number(v), b);
      else if (k === 'place') this.visit(Number(v));
      else if (k === 'branch') this.branches();
      else if (k === 'done') this.receipts();
      else if (k === 'hire') this.hiring();
      else if (k === 'send' && w) this.send(w, b);
      else if (k === 'who' && w) this.driver(w);
      else if (k === 'aux') this.helper(v as Role);
      else if (k === 'rig') this.rig(d.s.fleet.find((q) => q.id === Number(v))!, b);
      else if (k === 'more') this.shop();
      else if (k === 'fines') this.fines();
    });
  }
  private get here(): Premises {
    const L = premisesOf(this.d.s);
    return L[this.at] ?? L[(this.at = 0)];
  }
  show(): void {
    this.live = true;
    settleAux(this.d.s.co);
    this.house ??= new House(this.gl.renderer, this.gl.truck, this.gl.tier);
    this.d.garage.leave(this.house.scene);
    this.house.enter(this.d.s.co, this.here, this.d.firm);
    this.go(this.part);
  }
  hide(): void {
    this.live = false;
    if (!this.house?.on) return;
    this.enter(null, true);
    this.house.leave();
    this.d.garage.enter();
  }
  dispose(): void {
    this.house?.dispose();
    this.house = null;
  }
  /* ------------------------------ escritório ------------------------------ */
  view = {
    render: (W: number, H: number, dt: number): void => {
      const v = this.house!;
      v.free.splice(0, 4, ...this.free(W, H));
      v.render(W, H, dt);
      if (this.tags.hidden) return;
      for (const e of this.tags.children as unknown as HTMLElement[]) {
        const [x, y] = v.spot(e.dataset.v as RoomId, W, H);
        e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
      }
    },
    drag: (dx: number, dy: number, H: number): void => this.house?.drag(dx, dy, H),
    pinch: (k: number): void => this.house?.pinch(k),
    tap: (x: number, y: number): void => {
      if (this.part) return this.go('');
      const r = this.house?.pick(x, y) ?? null;
      if (r !== this.room) {
        sfx.click();
        this.enter(r);
      }
    },
  };
  private go(k: Part): void {
    this.part = k === this.part && k ? '' : k;
    if (this.part) this.enter(null, true);
    this.paint();
    this.list.scrollTop = 0;
  }
  private enter(r: RoomId | null, quiet = false): void {
    this.room = r;
    this.house?.room(r);
    if (r) {
      this.part = '';
      // começa pelo que dá para comprar agora, do mais barato
      const { s } = this.d;
      const L = IN[r].filter((i) => itemPrice(s.co, this.here, i)).sort((a, b) => itemPrice(s.co, this.here, a) - itemPrice(s.co, this.here, b));
      this.pickd = L[0] ?? 'floor';
      if (!quiet) speak(roomName(r));
    }
    this.paint();
  }
  private look(k: ItemId | Side): void {
    this.pickd = k;
    if (k !== 'floor' && k !== 'wall') speak(itemName(k));
    this.furniture();
  }
  private poor(b: HTMLElement): void {
    nope(b);
    sfx.bump();
    this.d.say(t('ouro.noMoney', 'Falta dinheiro. Faça mais um frete!'), 'bad');
  }
  private bought(): void {
    audio.cash();
    sfx.thunk();
    success();
  }
  private furnish(b: HTMLElement): void {
    const i = this.pickd as ItemId;
    if (!buyItem(this.d.s, this.here, i)) return this.poor(b);
    this.bought();
    this.house?.ghosted(null);
    this.house?.sync(i);
    if (i === 'mesas') this.d.say(t('ouro.offUp2', 'Mais mesas: {n} motoristas!', { n: slotsOf(this.d.s.co) }));
    this.done();
  }
  private style(n: number, b: HTMLElement): void {
    const k = this.pickd as Side;
    const had = hasStyle(this.here, this.room!, k, n);
    if (!setStyle(this.d.s, this.here, this.room!, k, n)) return this.poor(b);
    if (!had) this.bought();
    this.house?.sync();
    this.done();
  }
  /** etiquetas das salas */
  private label(): void {
    this.tags.hidden = !!this.part || !!this.room;
    const { s } = this.d;
    const p = this.here;
    this.tags.innerHTML = ROOMS.map((r) => {
      const n = Math.round(roomPart(s.co, p, r) * 100);
      const can = IN[r].some((i) => itemPrice(s.co, p, i) > 0 && itemPrice(s.co, p, i) <= s.money);
      return `<button class="oe-tag${can ? ' can' : ''}" data-k="room" data-v="${r}"><span>${esc(roomName(r))}<i><u style="width:${n}%"></u></i></span></button>`;
    }).join('');
  }
  /** móveis da sala aberta */
  private furniture(): void {
    const r = this.room;
    this.panel.hidden = !r;
    if (!r) return void this.house?.ghosted(null);
    const { s } = this.d;
    const p = this.here;
    const k = this.pickd;
    const flat = k === 'floor' || k === 'wall';
    const pips = (l: number, n: number) => `<span class="oe-pips">${[...Array(n)].map((_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</span>`;
    let top: string;
    if (flat) {
      const cur = p[k][r] ?? 0;
      top = `<div class="oe-sty">${[...Array(STYLES)].map((_, n) => {
        const has = hasStyle(p, r, k, n);
        return `<button data-k="style" data-v="${n}" class="${cur === n ? 'on' : ''}" aria-label="${esc(k === 'floor' ? t('ouro.of.floor', 'Piso') : t('ouro.of.wall', 'Parede'))} ${n + 1}">${stylePic(k, n, r === 'copa' || r === 'banheiro')}<span>${cur === n ? I.check : has ? esc(t('ouro.use', 'Usar')) : `${short(stylePrice(n))}${COIN}`}</span></button>`;
      }).join('')}</div>`;
      this.house?.ghosted(null);
    } else {
      const l = levelOf(s.co, p, k);
      const n = itemPrice(s.co, p, k);
      const next = Math.min(l + 1, topOf(k));
      top = `<div class="oe-it">${itemPic(k, next, 62)}<div><b>${esc(itemName(k))}</b>${pips(l, topOf(k))}${k === 'mesas' && n ? `<small>${esc(t('ouro.slotsN', 'vai para {n} vagas', { n: OFFICE[next].slots }))}</small>` : ''}</div>${n ? `<button class="oe-buy${n > s.money ? ' poor' : ''}" data-k="buy">${short(n)}${COIN}</button>` : `<span class="oe-max">${I.check}</span>`}</div>`;
      this.house?.ghosted(n ? k : null, next);
    }
    const cell = (id: ItemId | Side, pic: string, l: number, can: boolean) => `<button class="oe-fi${id === k ? ' on' : ''}${l ? '' : ' no'}" data-k="item" data-v="${id}" aria-label="${esc(id === 'floor' ? t('ouro.of.floor', 'Piso') : id === 'wall' ? t('ouro.of.wall', 'Parede') : itemName(id))}">${pic}${can ? `<em>${I.plus}</em>` : ''}</button>`;
    const n = Math.round(roomPart(s.co, p, r) * 100);
    this.panel.innerHTML = `<button class="oe-x" data-k="shut" aria-label="${esc(t('ouro.close', 'Fechar'))}">${I.close}</button><h3>${esc(roomName(r))}</h3><div class="oe-rp"><i><u style="width:${n}%"></u></i><b>${n}%</b></div>${top}<div class="oe-fis">${IN[r].map((i) => {
      const c = itemPrice(s.co, p, i);
      return cell(i, itemPic(i, Math.max(1, levelOf(s.co, p, i)), 38), levelOf(s.co, p, i), c > 0 && c <= s.money);
    }).join('')}${(['floor', 'wall'] as Side[]).map((q) => cell(q, stylePic(q, p[q][r] ?? 0, r === 'copa' || r === 'banheiro'), 1, false)).join('')}</div>`;
  }
  private visit(n: number): void {
    this.at = n;
    this.house?.open(this.here);
    this.go('');
    speak(TOWNS[this.here.town]);
  }
  /** filial: escolhe a cidade */
  private branches(): void {
    const { s } = this.d;
    const had = new Set(premisesOf(s).map((p) => p.town));
    const n = branchPrice(s.co);
    const m = this.d.modal(`<button class="oe-x" data-k="x" aria-label="${esc(t('ouro.close', 'Fechar'))}">${I.close}</button><h3>${esc(t('ouro.of.new', 'Abrir escritório'))} · ${fmt(n)}${COIN}</h3><p class="oe-p">${esc(t('ouro.of.newP', 'Mais 1 vaga e +{n}% nas entregas da cidade', { n: LOCAL * 100 }))}</p><div class="oe-cty">${TOWNS.map((c, i) => (had.has(i) ? '' : `<button data-k="ok" data-v="${i}"${i === s.town ? ' class="on"' : ''}>${I.pin}${esc(c)}</button>`)).join('')}</div>`, 'oe-hr');
    taps(m.el, (k, v, b) => {
      if (k === 'x') return m.close();
      const p = openBranch(s, Number(v));
      if (!p) return this.poor(b);
      this.bought();
      m.close();
      this.d.sync();
      this.visit(premisesOf(s).indexOf(p));
      this.d.say(t('ouro.of.open', 'Escritório aberto em {c}!', { c: TOWNS[p.town] }));
    });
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
  /** assistente e contador: um de cada */
  private helper(r: Role): void {
    const { s } = this.d;
    const a = auxOf(s.co, r);
    if (!a) return this.hiring(r);
    const n = ROLE_PRICE[r][a.lvl + 1] ?? 0;
    const m = this.d.modal(
      `<button class="oe-x" data-k="x" aria-label="${esc(t('ouro.close', 'Fechar'))}">${I.close}</button><div class="oe-cd">${face(ROLE_FACE[r], 62)}<b>${esc(a.name)}</b><small>${esc(roleName(r))} · ${esc(t('ouro.level', 'Nível {n}', { n: a.lvl }))}</small><small class="ok">${esc(perk(r, a.lvl))}</small><small class="sl">${fmt(a.sal)}${COIN} ${esc(t('ouro.perTrip', 'por viagem'))}</small>${n ? `<button class="oe-buy" data-k="up">${esc(t('ouro.train', 'Treinar'))} ${short(n)}${COIN}</button>` : ''}<button class="oe-bye" data-k="bye">${esc(t('ouro.fire', 'Demitir'))}</button></div>`,
      'oe-hr',
    );
    faces(m.el);
    let sure = false;
    taps(m.el, (k, _v, b) => {
      if (k === 'x') return m.close();
      if (k === 'up') {
        if (!this.spend(n, b)) return;
        trainAux(a);
        success();
        this.d.say(perk(r, a.lvl));
      } else if (!sure) {
        sure = true;
        b.textContent = t('ouro.sure', 'Tem certeza?');
        return;
      } else fireAux(s.co, a);
      m.close();
      this.done();
    });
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
    const cash = due(c);
    const box = this.el.querySelector<HTMLElement>('.oe-box')!;
    box.hidden = !c.done.length || !!this.room;
    if (c.done.length) box.innerHTML = `<span class="oe-safe">${SAFE}</span><span>${esc(c.done.length === 1 ? t('ouro.rc.1', '1 viagem concluída') : t('ouro.rc.n', '{n} viagens concluídas', { n: c.done.length }))}</span><b class="${cash < 0 ? 'neg' : ''}">${cash < 0 ? '−' : '+'}${fmt(Math.abs(cash))}${COIN}</b>`;
    const nav: [Part, string, string, boolean][] = [
      ['', t('ouro.office', 'Escritório'), housePic(Math.min(4, Math.floor(comfort(c, this.here) * 4.99)), 40), false],
      ['equipe', t('ouro.team', 'Equipe'), face('sec', 34), !c.staff.length || !whyNot(s) || s.fines.length > 0],
      ['frota', t('ouro.fleet', 'Caminhões'), truckPic(s.fleet[0].m, 40), false],
      ['locais', t('ouro.offices', 'Escritórios'), `<span class="oe-gpin">${I.pin}</span>`, false],
      ['contas', t('ouro.books', 'Contas'), bookPic(38), false],
    ];
    const g = this.el.querySelector<HTMLElement>('.oe-grp')!;
    g.innerHTML = nav.map(([k, n, pic, hot]) => `<button class="oe-gb${k === this.part ? ' on' : ''}" data-k="part" data-v="${k}" aria-label="${esc(n)}">${pic}${hot ? '<em></em>' : ''}</button>`).join('');
    faces(g);
    this.label();
    this.furniture();
    const y = this.list.scrollTop;
    const x = this.list.querySelector('.oe-fleet')?.scrollLeft ?? 0;
    this.list.hidden = !this.part;
    this.list.innerHTML = this.part === 'equipe' ? this.team() : this.part === 'frota' ? this.fleet() : this.part === 'locais' ? this.places() : this.part === 'contas' ? this.books() : '';
    faces(this.list);
    this.list.scrollTop = y;
    const f = this.list.querySelector('.oe-fleet');
    if (f) f.scrollLeft = x;
    this.sig = this.mark();
    this.house?.folks();
  }
  private team(): string {
    const { s } = this.d;
    const c = s.co;
    const why = whyNot(s);
    const noRig = why === 'caminhao' || why === 'quebrado';
    const aux = (r: Role) => {
      const a = auxOf(c, r);
      return `<button class="oe-row" data-k="aux" data-v="${r}">${face(ROLE_FACE[r])}<span class="oe-inf2"><b>${esc(a ? a.name : roleName(r))}</b><small>${esc(a ? `${roleName(r)} · ${perk(r, a.lvl)}` : perk(r, 1))}</small></span>${a ? `<span class="oe-pips">${[1, 2, 3].map((n) => `<i class="${n <= a.lvl ? 'on' : ''}"></i>`).join('')}</span>` : `<span class="oe-take">${esc(t('ouro.hireS', 'Contratar'))}</span>`}</button>`;
    };
    return `${s.fines.length ? `<button class="oe-row fin" data-k="fines"><span class="oe-safe">${TICKET}</span><span class="oe-inf2"><b>${esc(t('ouro.fines', 'Multas'))} (${s.fines.length})</b><small>${esc(blocking(s).length ? t('ouro.finesP', 'Pague ou parcele para passar da divisa') : t('ouro.finesOk', 'Parceladas: tudo em dia'))}</small></span><b class="oe-pay neg">${fmt(owed(s))}${COIN}</b>${I.arrow}</button>` : ''}
      <h4>${I.crew}${esc(t('ouro.drivers', 'Motoristas'))} ${c.staff.length}/${slotsOf(c)}<span>${esc(free(freeDrivers(c).length))}</span></h4>
      ${noRig ? `<p class="oe-why">${I.car}${esc(whyText(this.d, why))}</p>` : ''}
      ${c.staff.map((w) => this.row(w, noRig)).join('')}
      ${slotsOf(c) > c.staff.length ? `<button class="oe-row add" data-k="hire">${I.plus}<b>${esc(t('ouro.hire', 'Contratar motorista'))}</b></button>` : `<button class="oe-row add" data-k="room" data-v="trabalho">${I.plus}<b>${esc(t('ouro.of.more', 'Compre mais mesas para contratar'))}</b></button>`}
      <h4>${I.box}${esc(t('ouro.office', 'Escritório'))}</h4>${aux('assistente')}${aux('contador')}`;
  }
  private fleet(): string {
    const { s } = this.d;
    return `<h4>${I.car}${esc(t('ouro.fleet', 'Caminhões'))} ${s.fleet.length}<span>${esc(free(freeTrucks(s).length))}</span></h4>
      <div class="oe-fleet wrap">${s.fleet.map((o) => this.truck(o)).join('')}<button class="oe-tkc add" data-k="more">${I.plus}<span>${esc(t('ouro.buy', 'Comprar'))}</span></button></div>`;
  }
  private places(): string {
    const { s } = this.d;
    const L = premisesOf(s);
    return `<h4>${I.pin}${esc(t('ouro.offices', 'Escritórios'))} ${L.length}</h4>${L.map((p, i) => {
      const k = comfort(s.co, p);
      const n = i ? OFFICE[p.lv.mesas ?? 0].slots : OFFICE[s.co.office].slots;
      return `<button class="oe-row tall" data-k="place" data-v="${i}">${housePic(Math.min(4, Math.floor(k * 4.99)), 66)}<span class="oe-inf2"><b>${esc(TOWNS[p.town])}</b><small>${esc(n === 1 ? t('ouro.slot1', '1 vaga de motorista') : t('ouro.slots', '{n} vagas de motorista', { n }))}</small><i class="oe-pg"><u style="width:${Math.round(k * 100)}%"></u></i></span>${i === this.at ? `<span class="oe-max">${I.check}</span>` : I.arrow}</button>`;
    }).join('')}<button class="oe-row add" data-k="branch">${I.plus}<b>${esc(t('ouro.of.new', 'Abrir escritório'))} · ${short(branchPrice(s.co))}</b></button>`;
  }
  private books(): string {
    const { s } = this.d;
    const b = track(s);
    const worth = s.money + investedIn(s.co) + s.fleet.reduce((n, o) => n + modelOf(o.m).price * 0.7 * (0.5 + condOf(o) / 200), 0) - owed(s);
    const line = (n: string, v: number, cls = '') => `<div class="oe-ln ${cls}"><span>${esc(n)}</span><b>${v < 0 ? '−' : ''}${fmt(Math.abs(v))}${COIN}</b></div>`;
    const max = Math.max(1, ...b.days.flatMap((d) => [d[1], d[2]]));
    const chart = b.days.length ? `<div class="oe-days">${b.days.map((d) => `<div><i style="height:${Math.max(2, (d[1] / max) * 100)}%"></i><i class="o" style="height:${Math.max(2, (d[2] / max) * 100)}%"></i></div>`).join('')}</div>` : '';
    return `<h4>${I.box}${esc(t('ouro.books', 'Contas'))}<span>${esc(t('ouro.bk.mood', 'Conforto: +{n}%', { n: Math.round((moodK(s.co) - 1) * 100) }))}</span></h4><div class="oe-bk"><div>${line(t('ouro.bk.own', 'Seus fretes'), b.own)}${line(t('ouro.drivers', 'Motoristas'), b.staff)}${line(t('ouro.bk.other', 'Outras entradas'), b.other)}${line(t('ouro.bk.out', 'Despesas'), -b.out, 'neg')}${line(t('ouro.bk.sum', 'Saldo'), s.money, 'sum')}${line(t('ouro.bk.worth', 'Valor da empresa'), worth, 'sum')}</div>${chart}</div>`;
  }
  private mark(): string {
    const { s } = this.d;
    const c = s.co;
    return `${this.part}|${(c.aux ?? []).map((a) => a.role + a.lvl).join()}|${s.fines.map((f) => f.due + f.part).join()}|${c.done.length}|${s.cur}|${s.fleet.map((o) => `${o.id}:${Math.round(condOf(o))}`).join()}|${c.staff.map((w) => `${w.id}:${w.lvl}:${w.run?.t1 ?? 0}`).join()}`;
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

  /** candidatos: motoristas, contador e assistente, com filtro por cargo */
  private hiring(only: Role | 'todos' = 'todos'): void {
    const { s } = this.d;
    const { cast } = host();
    const L = candidates(s.co, cast.people, cast.mine(), cast.name);
    let show: Role | 'todos' | 'motorista' = only;
    const m = this.d.modal('', 'oe-hr oe-hl');
    const draw = () => {
      const tab = (k: typeof show, n: string) => `<button class="oe-chip${k === show ? ' on' : ''}" data-k="tab" data-v="${k}">${esc(n)}</button>`;
      const full = s.co.staff.length >= slotsOf(s.co);
      m.el.firstElementChild!.innerHTML = `<button class="oe-x" data-k="x" aria-label="${esc(t('ouro.close', 'Fechar'))}">${I.close}</button><h3>${esc(t('ouro.hireT', 'Contratar'))}</h3><div class="oe-tb">${tab('todos', t('ouro.all', 'Todos'))}${tab('motorista', t('ouro.r1.driver', 'Motorista'))}${tab('contador', roleName('contador'))}${tab('assistente', roleName('assistente'))}</div><div class="oe-hrs">${L.map((o, i) => {
        if (show !== 'todos' && (o.role ?? 'motorista') !== show) return '';
        const txt = o.role ? perk(o.role, 1) : `${t('ouro.level', 'Nível {n}', { n: o.lvl })}`;
        return `<div class="oe-row">${face(o.role ? ROLE_FACE[o.role] : o.face, 42)}<span class="oe-inf2"><b>${esc(o.name)}</b><small class="ln">${esc(o.role ? roleName(o.role) : t('ouro.r1.driver', 'Motorista'))} · <em>${esc(txt)}</em>${o.role ? '' : stars(starsOf(o.care))}</small></span><small class="sl"><b>${fmt(o.sal)}${COIN}</b>${esc(o.role ? t('ouro.perTrip', 'por viagem') : t('ouro.perHour', 'por hora'))}</small><button class="oe-buy${!o.role && full ? ' poor' : ''}" data-k="ok" data-v="${i}">${fmt(o.fee)}${COIN}</button></div>`;
      }).join('')}</div>`;
      faces(m.el);
    };
    draw();
    taps(m.el, (k, v, b) => {
      if (k === 'x') return m.close();
      if (k === 'tab') {
        show = v as typeof show;
        return draw();
      }
      const o = L[Number(v)];
      if (!o.role && s.co.staff.length >= slotsOf(s.co)) return this.no(b, t('ouro.of.more', 'Compre mais mesas para contratar'));
      if (!this.spend(o.fee, b)) return;
      if (o.role) hireAux(s.co, { ...o, role: o.role });
      else hire(s.co, o);
      m.close();
      this.done();
      const hi = t('ouro.hired', '{n} entrou na empresa!', { n: o.name });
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
    if (W > H) return [this.part ? W * 0.5 : 50, 44, this.room ? 262 : 0, 26];
    return [0, 96, 0, this.room ? 300 : this.part ? H * 0.52 : 60];
  }
}
