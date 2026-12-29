/* ============================================================
 *  OURO TRUCK — OFICINA: o caminhão no pátio, girando no dedo; à esquerda, a grade de categorias e, dentro de cada
 *  uma, a lista com preço. Tocar mostra a peça no caminhão na hora e a câmera vai até ela; `Comprar` ou `Usar` fica.
 *  Sair sem comprar devolve o que estava. Lavar, diagnóstico e adesivos abrem daqui e voltam para cá.
 * ============================================================ */
import './workshop.css';
import { audio } from '../../../core/audio';
import { success } from '../../../core/haptics';
import { sfx } from '../../../3d/common/sfx';
import type { TruckLook } from '../../../3d/vehicle/custom/look';
import type { Hauler } from '../../../3d/vehicle/custom/hauler';
import { t } from '../../../i18n';
import { speak } from '../../voo/voice';
import { partPic, truckPic, toolPic } from './parts3d';
import { away, buy, catName, catOf, current, dressed, finsOf, mine, modelOf, newTruck, optName, options, owned, priceOf, statsOf, TOP, type Cat, type CatId, type Stats } from './trucks';
import { openSkin, type SkinEditor } from '../skin/editor';
import { Check } from './check';
import { Wash } from './wash';
import { COIN, esc, fmt, h, I, nope, taps, type Desk, type Page } from './ui';

type Tool = 'wash' | 'check';
/** categoria da grade: as abas dela e a peça que serve de figura */
const GROUPS: { id: string; cats: CatId[]; pic: CatId }[] = [
  { id: 'truck', cats: ['truck'], pic: 'truck' },
  { id: 'paint', cats: ['body', 'trim', 'livery', 'finish'], pic: 'livery' },
  { id: 'wheel', cats: ['rim', 'rimColor', 'tyre', 'paralama'], pic: 'rim' },
  { id: 'front', cats: ['parachoque', 'grille', 'pala', 'retrovisor'], pic: 'parachoque' },
  { id: 'light', cats: ['milha', 'luzteto', 'led'], pic: 'milha' },
  { id: 'horn', cats: ['buzina'], pic: 'buzina' },
  { id: 'engine', cats: ['engine'], pic: 'engine' },
  { id: 'side', cats: ['escape', 'tanque', 'saia'], pic: 'tanque' },
  { id: 'roof', cats: ['defletor', 'clima', 'antena'], pic: 'defletor' },
  { id: 'steer', cats: ['steer'], pic: 'steer' },
  { id: 'seat', cats: ['seat', 'quilt', 'stitch'], pic: 'quilt' },
  { id: 'desk', cats: ['trinket'], pic: 'trinket' },
];
const groupName = (id: string): string =>
  ({
    truck: t('ouro.k.truck', 'Caminhões'), engine: t('ouro.k.engine', 'Motor'), paint: t('ouro.k.body', 'Pintura'), wheel: t('ouro.k.rim', 'Rodas'), front: t('ouro.g.front', 'Frente'), light: t('ouro.g.light', 'Luzes'), horn: t('ouro.k.horn', 'Buzina'),
    roof: t('ouro.g.roof', 'Teto'), side: t('ouro.g.side', 'Lateral'), steer: t('ouro.k.wheel', 'Volante'), seat: t('ouro.g.seat', 'Bancos'), desk: t('ouro.g.desk', 'Enfeites'), skin: t('ouro.g.skin', 'Adesivos'), wash: t('ouro.g.wash', 'Lavar'), check: t('ouro.g.check', 'Diagnóstico'),
  })[id] ?? id;
/** cores que aceitam qualquer tom, além das prontas */
const FREE: CatId[] = ['body', 'trim', 'rimColor'];
const FINC: Record<string, string> = { p: 'var(--oe-body)', d: 'var(--oe-trim)', c: 'linear-gradient(135deg,#fff,#8e979e 45%,#f4f7f9 60%,#6d757c)', k: '#17181b', a: 'linear-gradient(135deg,#c9cfd4,#8b9298)' };

export class Workshop implements Page {
  readonly el = h('oe-page oe-ws');
  /** categoria aberta; nula = a grade */
  private g: (typeof GROUPS)[number] | null = null;
  private cat: CatId = 'truck';
  /** opção mostrada (pode não ser sua ainda) */
  private pick = '';
  private fin = '';
  /** réguas da cor livre abertas: matiz 0..359, força e claridade 0..100 */
  private mix: [number, number, number] | null = null;
  private shown: TruckLook | null = null;
  private wash: Wash;
  private check: Check;
  /** ferramenta aberta no lugar das peças */
  private mode: '' | Tool = '';
  private skin: SkinEditor | null = null;

  constructor(
    private d: Desk,
    private truck: Hauler,
  ) {
    this.el.innerHTML = `<div class="ow-pn" data-touch-ignore></div><button class="ow-out oe-ib" data-k="home" aria-label="${esc(t('ouro.t.shop', 'Oficina'))}">${I.back}</button><div class="oe-spec"></div>`;
    this.wash = new Wash(d, truck);
    this.check = new Check(d, truck);
    this.el.append(this.wash.el, this.check.el);
    taps(this.el, (k, v, b) => {
      if (k === 'group') this.open(v);
      else if (k === 'home') this.home();
      else if (k === 'cat') this.see(v as CatId);
      else if (k === 'opt') this.choose(v);
      else if (k === 'fin') this.choose(this.pick, v);
      else if (k === 'mix') this.blend();
      else if (k === 'buy') this.buy(b);
    });
    this.el.addEventListener('input', (e) => this.slide(e.target as HTMLInputElement));
  }
  private get s() {
    return this.d.s;
  }
  private q(x: string): HTMLElement {
    return this.el.querySelector<HTMLElement>(x)!;
  }
  show(): void {
    this.home(true);
  }
  hide(): void {
    this.skin?.close();
    this.dry();
    this.revert();
    this.d.garage.focus(null);
  }
  /** botão de voltar do aparelho: um passo de cada vez até a grade */
  back(): boolean {
    if (this.skin) this.skin.close();
    else if (this.mode || this.g) this.home();
    else return false;
    return true;
  }
  /** guarda a ferramenta */
  private dry(): void {
    const m = this.mode;
    if (!m) return;
    this.mode = '';
    this.el.classList.remove(m);
    this[m].close();
  }
  tick(dt: number): void {
    this.skin?.tick(dt);
    if (this.mode) this[this.mode].tick(dt, this.el.clientWidth, this.el.clientHeight);
  }
  /** volta ao que está gravado */
  private revert(): void {
    if (this.shown && this.shown !== this.s.look) this.wear(this.s.look);
    this.shown = null;
  }
  private wear(l: TruckLook): void {
    this.truck.apply(l);
    this.truck.paint.grime(this.s.fleet.find((f) => f.look === l)?.dirt ?? (this.shown ? 0 : (mine(this.s).dirt ?? 0)));
    this.d.garage.dirty();
    this.el.style.setProperty('--oe-body', l.body);
    this.el.style.setProperty('--oe-trim', l.trim);
  }
  /** o caminhão se ajeita no espaço que sobrou */
  private room(): void {
    this.d.garage.free.splice(0, 4, ...this.free(this.el.clientWidth || innerWidth, this.el.clientHeight || innerHeight));
  }
  /** grade de categorias */
  private home(quiet = false): void {
    this.dry();
    this.revert();
    this.g = null;
    this.mix = null;
    this.cat = 'truck';
    this.pick = mine(this.s).m;
    this.wear(this.s.look);
    this.d.garage.focus(null);
    if (!quiet) speak(t('ouro.t.shop', 'Oficina'));
    const m = mine(this.s);
    const tile = (id: string, pic: string) => `<button class="ow-t" data-k="group" data-v="${id}">${pic}<span>${esc(groupName(id))}</span></button>`;
    const L = GROUPS.map((g) => {
      const c = catOf(g.pic);
      let v = current(m, c);
      if (v === 'nada' || v === 'nenhum') v = options(c)[1];
      return tile(g.id, this.pic(g.pic, v, g.id === 'truck' ? 52 : 44));
    });
    // adesivos logo no começo; cuidar do caminhão fecha a grade
    L.splice(2, 0, tile('skin', SKIN_PIC));
    L.push(tile('wash', toolPic('balde', 44)), tile('check', toolPic('chave', 44)));
    this.q('.ow-pn').innerHTML = `<div class="ow-g">${L.join('')}</div>`;
    this.spec();
    this.room();
  }
  private open(id: string): void {
    if (id === 'skin') return this.stick();
    if (id === 'wash' || id === 'check') {
      if (this.mode === id) return;
      this.dry();
      this.revert();
      this.mode = id;
      this.el.classList.add(id);
      this[id].open();
      speak(groupName(id));
      return this.room();
    }
    this.g = GROUPS.find((q) => q.id === id)!;
    speak(groupName(id));
    this.see(this.g.cats[0], true);
  }
  /** editor de adesivos por cima da oficina */
  private stick(): void {
    if (this.skin) return;
    this.dry();
    this.revert();
    this.skin = openSkin(this.d, this.truck, () => {
      this.skin = null;
      this.el.classList.remove('skin');
      this.home(true);
    });
    this.el.classList.add('skin');
    this.el.appendChild(this.skin.el);
    this.room();
    speak(groupName('skin'));
  }
  private see(id: CatId, quiet = false): void {
    this.revert();
    this.cat = id;
    this.mix = null;
    const c = catOf(id);
    const m = mine(this.s);
    this.pick = current(m, c);
    this.fin = c.kind === 'part' ? (String(m.look[id as keyof TruckLook]).split('-')[1] ?? '') : '';
    this.wear(this.s.look);
    this.d.garage.focus(c.at, 0.9);
    if (!quiet) speak(catName(id));
    this.list();
    this.room();
  }
  /** só mostra no caminhão; quem grava é o botão */
  private choose(id: string, fin = ''): void {
    const c = catOf(this.cat);
    const m = mine(this.s);
    const same = id === this.pick && !fin;
    this.pick = id;
    const base = c.kind === 'truck' ? (this.s.fleet.find((f) => f.m === id) ?? newTruck(modelOf(id))).look : dressed(this.s.look, c, id, fin || (current(m, c) === id ? this.fin : ''));
    if (c.kind === 'part') this.fin = String(base[c.id as keyof TruckLook]).split('-')[1] ?? '';
    this.shown = base;
    this.wear(base);
    const name = optName(c, id);
    if (name && !same) speak(name);
    if (c.kind === 'truck' && away(this.s, id)) {
      sfx.bump();
      this.d.say(t('ouro.y.away', 'Esse caminhão está na estrada com um motorista.'), 'bad');
    } else sfx.pick();
    this.marks();
  }
  private buy(b: HTMLElement): void {
    const c = catOf(this.cat);
    const had = owned(this.s, c, this.pick);
    if (!buy(this.s, c, this.pick, this.fin)) {
      nope(b);
      sfx.bump();
      this.d.say(t('ouro.noMoney', 'Falta dinheiro. Faça mais um frete!'), 'bad');
      speak(t('ouro.noMoney', 'Falta dinheiro. Faça mais um frete!'));
      return;
    }
    this.shown = this.s.look;
    this.wear(this.s.look);
    this.d.sync();
    if (had) sfx.thunk();
    else {
      audio.cash();
      success();
      this.d.say(t('ouro.yours', 'É seu!'));
      speak(t('ouro.yours', 'É seu!'));
    }
    this.marks();
  }
  private pic(c: CatId, id: string, size: number): string {
    if (id === 'nada' || id === 'nenhum') return `<i class="oe-none">${I.close}</i>`;
    const k = catOf(c);
    if (k.kind === 'truck') return truckPic(id, size);
    if (k.kind === 'color') return c === 'rimColor' ? partPic(c, id, size) : `<i class="oe-dot" style="--c:${id}"></i>`;
    if (k.kind === 'part') return partPic(c, [id, finsOf(k, id)[0]].filter(Boolean).join('-'), size);
    return partPic(c, id, size);
  }
  /** lista da categoria aberta */
  private list(): void {
    const c = catOf(this.cat);
    const g = this.g!;
    const color = c.kind === 'color';
    const tabs = g.cats.length > 1 ? `<div class="ow-tabs">${g.cats.map((k) => `<button class="oe-chip${k === this.cat ? ' on' : ''}" data-k="cat" data-v="${k}">${esc(catName(k))}</button>`).join('')}</div>` : '';
    const items = this.wares(c)
      .map((id) =>
        color
          ? `<button class="ow-c" data-k="opt" data-v="${id}" style="--c:${id}" aria-label="${id}"><em></em></button>`
          : `<div class="ow-r" data-k="opt" data-v="${id}" role="button" tabindex="0"><span class="ow-pc">${this.pic(c.id, id, c.kind === 'truck' ? 62 : 44)}</span><div><b>${esc(optName(c, id) || catName(c.id))}</b><span class="ow-fs"></span></div><span class="ow-do"></span></div>`,
      )
      .join('');
    this.q('.ow-pn').innerHTML = `<div class="ow-h"><button class="oe-ib" data-k="home" aria-label="${esc(t('ouro.t.shop', 'Oficina'))}">${I.back}</button><h3>${esc(groupName(g.id))}</h3></div>${tabs}<div class="ow-l${color ? ' dots' : ''}${c.kind === 'truck' ? ' big' : ''}">${items}${color && FREE.includes(c.id) ? `<button class="ow-c any" data-k="mix" aria-label="${esc(t('ouro.o.mix', 'Outra cor'))}">${I.plus}</button>` : ''}</div>${color ? '<div class="ow-mx" hidden></div><div class="ow-ft"><i class="oe-dot"></i><span class="ow-do"></span></div>' : ''}`;
    this.marks();
    this.q('.ow-l .on')?.scrollIntoView({ block: 'nearest' });
    this.q('.ow-tabs .on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }
  /** opções prontas e, nas cores, também os tons que ele já misturou */
  private wares(c: Cat): string[] {
    const L = options(c);
    if (!FREE.includes(c.id)) return L;
    const own = this.s.own.filter((o) => o.startsWith(`${c.id}:#`)).map((o) => o.slice(c.id.length + 1));
    return [...new Set([...L, current(mine(this.s), c), ...own])];
  }
  /** abre ou fecha as réguas da cor livre */
  private blend(): void {
    this.mix = this.mix ? null : hsl(this.pick);
    this.marks();
    if (this.mix) speak(t('ouro.o.mix', 'Outra cor'));
  }
  private slide(e: HTMLInputElement): void {
    const i = Number(e.dataset.m);
    if (!this.mix || !(i >= 0)) return;
    this.mix[i] = Number(e.value);
    this.pick = hex(...this.mix);
    this.shown = dressed(this.s.look, catOf(this.cat), this.pick);
    this.wear(this.shown);
    this.marks(true);
  }
  /** botão de comprar ou usar da opção mostrada */
  private deal(c: Cat): string {
    const s = this.s;
    const id = this.pick;
    const m = mine(s);
    if (c.kind === 'truck' && away(s, id)) return `<small>${esc(t('ouro.o.away', 'Na estrada'))}</small>`;
    const worn = c.kind === 'part' ? String(m.look[c.id as keyof TruckLook]).split('-')[1] ?? '' : '';
    if (id === current(m, c) && (c.kind !== 'part' || worn === this.fin)) return `<small class="ok">${I.check}${esc(t('ouro.o.using', 'Em uso'))}</small>`;
    if (owned(s, c, id)) return c.kind === 'engine' && Number(id) < m.eng ? '' : `<button class="ow-b use" data-k="buy">${esc(t('ouro.use', 'Usar'))}</button>`;
    const p = priceOf(c, id);
    return `<button class="ow-b${p > s.money ? ' poor' : ''}" data-k="buy"><b>${esc(t('ouro.buy', 'Comprar'))}</b><span>${fmt(p)}${COIN}</span></button>`;
  }
  /** marca a opção mostrada, a em uso e os preços, sem refazer a lista */
  private marks(sliding = false): void {
    const c = catOf(this.cat);
    const s = this.s;
    const m = mine(s);
    const cur = current(m, c);
    const color = c.kind === 'color';
    this.q('.ow-pn').querySelectorAll<HTMLElement>('.ow-l [data-k=opt]').forEach((b) => {
      const id = b.dataset.v!;
      const on = id === this.pick;
      b.classList.toggle('on', on);
      if (color) return void (b.querySelector('em')!.innerHTML = id === cur ? I.check : '');
      b.querySelector('.ow-do')!.innerHTML = on ? this.deal(c) : id === cur ? `<small class="ok">${I.check}</small>` : c.kind === 'truck' && away(s, id) ? `<small>${esc(t('ouro.o.away', 'Na estrada'))}</small>` : owned(s, c, id) ? '' : `<small>${fmt(priceOf(c, id))}${COIN}</small>`;
      const fins = on && c.kind === 'part' && id !== 'nada' ? finsOf(c, id) : [];
      b.querySelector('.ow-fs')!.innerHTML = fins.length > 1 ? fins.map((f) => `<button class="ow-f${f === this.fin ? ' on' : ''}" data-k="fin" data-v="${f}" aria-label="${esc(finName(f))}"><i style="background:${FINC[f]}"></i></button>`).join('') : '';
    });
    if (color) {
      this.q('.ow-ft .oe-dot').style.setProperty('--c', this.pick);
      this.q('.ow-ft .ow-do').innerHTML = this.deal(c);
      const x = this.q('.ow-mx');
      x.hidden = !this.mix;
      this.el.querySelector('.ow-c.any')?.classList.toggle('on', !!this.mix);
      if (this.mix) {
        const [a, f, l] = this.mix;
        if (!sliding) x.innerHTML = [[359, a, t('ouro.o.hue', 'Cor')], [100, f, t('ouro.o.sat', 'Força')], [100, l, t('ouro.o.lum', 'Claridade')]].map(([mx, v, n], i) => `<label><span>${esc(String(n))}</span><input type="range" min="0" max="${mx}" value="${v}" data-m="${i}"></label>`).join('');
        x.style.setProperty('--h', `hsl(${a} 90% 50%)`);
        x.style.setProperty('--hs', `hsl(${a} ${f}% 50%)`);
      }
    }
    this.spec();
  }
  /** potência, torque e tanque: só onde isso muda */
  private spec(): void {
    const c = catOf(this.cat);
    const e = this.q('.oe-spec');
    e.hidden = !!this.g && c.kind !== 'truck' && c.kind !== 'engine';
    if (e.hidden) return;
    const s = this.s;
    const m = mine(s);
    const show = c.kind === 'truck' ? (s.fleet.find((f) => f.m === this.pick) ?? newTruck(modelOf(this.pick))) : { ...m, eng: Number(this.pick) };
    const now = statsOf(m);
    const st = statsOf(show);
    const bar = (k: keyof Stats, name: string, unit: string) => {
      const a = (now[k] / TOP[k]) * 100;
      const b = (st[k] / TOP[k]) * 100;
      return `<div class="oe-bar"><span>${esc(name)}</span><b>${fmt(st[k])} ${unit}</b><i><u style="width:${Math.min(a, b)}%"></u><s class="${b < a ? 'dn' : ''}" style="left:${Math.min(a, b)}%;width:${Math.abs(b - a)}%"></s></i></div>`;
    };
    e.innerHTML = `<h3>${esc(modelOf(show.m).name)}</h3>${bar('cv', t('ouro.power', 'Potência'), 'cv')}${bar('nm', t('ouro.torque', 'Torque'), 'Nm')}${bar('tank', t('ouro.tankL', 'Tanque'), 'L')}`;
  }
  free(W: number, H: number): [number, number, number, number] {
    if (this.skin) return this.skin.free(W, H);
    if (this.mode === 'wash') return W > H ? [30, 40, 0, 20] : [40, 140, 0, 60];
    if (this.mode === 'check') return W > H ? [50, 74, 0, 96] : [50, 150, 0, 210];
    const spec = this.g && catOf(this.cat).kind !== 'truck' && catOf(this.cat).kind !== 'engine' ? 0 : 1;
    return W > H ? [(W >= 1100 ? 350 : 280) + 14, 46, spec * 130, 14] : [0, 96, 0, H * 0.46];
  }
}
/** folha de adesivo com a ponta descolando */
const SKIN_PIC = '<svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true"><path d="M7 3h20a4 4 0 0 1 4 4v14L21 31H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z" fill="#fff"/><path d="M7 5h20a2 2 0 0 1 2 2v13H22a2 2 0 0 0-2 2v7H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" fill="#e2382c"/><path d="M15.500 8l2.300 4.800 5.200.700-3.800 3.700.9 5.200-4.600-2.500-4.700 2.500.9-5.200L8 13.500l5.200-.700z" fill="#ffd23f"/><path d="M31 21 21 31v-7a3 3 0 0 1 3-3z" fill="#cfd8de"/></svg>';
const finName = (f: string): string => ({ p: t('ouro.f.body', 'Da cor do caminhão'), d: t('ouro.f.trim', 'Da segunda cor'), c: t('ouro.f.chrome', 'Cromado'), k: t('ouro.f.black', 'Preto'), a: t('ouro.f.steel', 'Aço') })[f] ?? f;
/** '#rrggbb' → [matiz, força, claridade] */
function hsl(c: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b);
  const d = mx - Math.min(r, g, b);
  const l = mx - d / 2;
  const a = !d ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.round(a * 60) % 360, Math.round(d ? (d / (1 - Math.abs(2 * l - 1))) * 100 : 0), Math.round(l * 100)];
}
function hex(a: number, f: number, l: number): string {
  const k = (n: number) => {
    const q = (n + a / 30) % 12;
    const v = l / 100 - (f / 100) * Math.min(l / 100, 1 - l / 100) * Math.max(-1, Math.min(q - 3, 9 - q, 1));
    return Math.round(v * 255).toString(16).padStart(2, '0');
  };
  return `#${k(0)}${k(8)}${k(4)}`;
}
