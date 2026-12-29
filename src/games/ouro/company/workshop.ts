/* OURO TRUCK — OFICINA: escolhe o caminhão e troca cada peça vendo na hora. Tocar mostra; o que é seu já fica. */
import { audio } from '../../../core/audio';
import { success } from '../../../core/haptics';
import { sfx } from '../../../3d/common/sfx';
import type { TruckLook } from '../../../3d/vehicle/custom/look';
import type { Hauler } from '../../../3d/vehicle/custom/hauler';
import { t } from '../../../i18n';
import { speak } from '../../voo/voice';
import { partPic, truckPic, toolPic } from './parts3d';
import { away, buy, catName, catOf, current, dressed, finsOf, mine, modelOf, newTruck, optName, options, owned, priceOf, statsOf, TOP, type CatId, type Stats } from './trucks';
import { openSkin, type SkinEditor } from '../skin/editor';
import { Check } from './check';
import { Wash } from './wash';
import { COIN, esc, fmt, h, I, nope, taps, type Desk, type Page } from './ui';

const GROUPS: { id: string; cats: CatId[] }[] = [
  { id: 'truck', cats: ['truck'] },
  { id: 'engine', cats: ['engine'] },
  { id: 'paint', cats: ['body', 'livery', 'trim', 'finish'] },
  { id: 'wheel', cats: ['rim', 'rimColor', 'tyre', 'paralama'] },
  { id: 'front', cats: ['parachoque', 'grille', 'milha', 'pala', 'retrovisor'] },
  { id: 'roof', cats: ['luzteto', 'buzina', 'antena', 'defletor', 'clima'] },
  { id: 'side', cats: ['escape', 'tanque', 'saia'] },
  { id: 'cabin', cats: ['steer', 'seat', 'quilt', 'stitch', 'led', 'trinket'] },
];
const groupName = (id: string): string =>
  ({ truck: t('ouro.k.truck', 'Caminhões'), engine: t('ouro.k.engine', 'Motor'), paint: t('ouro.k.body', 'Pintura'), wheel: t('ouro.k.rim', 'Rodas'), front: t('ouro.g.front', 'Frente'), roof: t('ouro.g.roof', 'Teto'), side: t('ouro.g.side', 'Lateral'), cabin: t('ouro.g.cabin', 'Cabine') })[id] ?? id;
const FINC: Record<string, string> = { p: 'var(--oe-body)', d: 'var(--oe-trim)', c: 'linear-gradient(135deg,#fff,#8e979e 45%,#f4f7f9 60%,#6d757c)', k: '#17181b', a: 'linear-gradient(135deg,#c9cfd4,#8b9298)' };

export class Workshop implements Page {
  readonly el = h('oe-page oe-ws');
  private g = GROUPS[0];
  private cat: CatId = 'truck';
  /** opção mostrada (pode não ser sua ainda) */
  private pick = '';
  private fin = '';
  private shown: TruckLook | null = null;
  private wash: Wash;
  private check: Check;
  /** ferramenta aberta no lugar das peças */
  private mode: '' | 'wash' | 'check' = '';
  private skin: SkinEditor | null = null;

  constructor(
    private d: Desk,
    private truck: Hauler,
  ) {
    this.el.innerHTML = `<div class="oe-grp" data-touch-ignore></div><div class="oe-spec"></div><div class="oe-act"></div><div class="oe-low"><div class="oe-cats"></div><div class="oe-strip"></div></div>`;
    this.wash = new Wash(d, truck);
    this.check = new Check(d, truck);
    this.el.append(this.wash.el, this.check.el);
    taps(this.el, (k, v, b) => {
      if (k === 'group') this.open(v);
      else if (k === 'cat') this.see(v as CatId);
      else if (k === 'opt') this.choose(v);
      else if (k === 'fin') this.choose(this.pick, v);
      else if (k === 'buy') this.buy(b);
    });
  }
  private get s() {
    return this.d.s;
  }
  show(): void {
    this.open(this.g.id, true);
  }
  hide(): void {
    this.skin?.close();
    this.dry();
    this.revert();
    this.d.garage.focus(null);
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
  private open(id: string, quiet = false): void {
    if (id === 'skin') return this.stick();
    if (id === 'wash' || id === 'check') {
      if (this.mode === id) return;
      this.dry();
      this.revert();
      this.mode = id;
      this.el.classList.add(id);
      this[id].open();
      speak(toolName(id));
      return this.paint(true);
    }
    this.dry();
    this.g = GROUPS.find((q) => q.id === id)!;
    if (!quiet) speak(groupName(id));
    this.see(this.g.cats.includes(this.cat) ? this.cat : this.g.cats[0], true);
  }
  /** editor de adesivos por cima da oficina */
  private stick(): void {
    if (this.skin) return;
    this.dry();
    this.revert();
    const room = () => this.d.garage.free.splice(0, 4, ...this.free(this.el.clientWidth, this.el.clientHeight));
    this.skin = openSkin(this.d, this.truck, () => {
      this.skin = null;
      this.el.classList.remove('skin');
      this.open(this.g.id, true);
      room();
    });
    this.el.classList.add('skin');
    this.el.appendChild(this.skin.el);
    room();
    speak(t('ouro.g.skin', 'Adesivos'));
  }
  private see(id: CatId, quiet = false): void {
    this.revert();
    this.cat = id;
    const c = catOf(id);
    const m = mine(this.s);
    this.pick = current(m, c);
    this.fin = c.kind === 'part' ? (String(m.look[id as keyof TruckLook]).split('-')[1] ?? '') : '';
    this.wear(this.s.look);
    this.d.garage.focus(c.at, id === 'truck' ? 1 : 0.86);
    if (!quiet) speak(catName(id));
    this.paint(true);
  }
  private choose(id: string, fin = ''): void {
    const c = catOf(this.cat);
    const m = mine(this.s);
    this.pick = id;
    const base = c.kind === 'truck' ? (this.s.fleet.find((f) => f.m === id) ?? newTruck(modelOf(id))).look : dressed(this.s.look, c, id, fin || (current(m, c) === id ? this.fin : ''));
    if (c.kind === 'part') this.fin = String(base[c.id as keyof TruckLook]).split('-')[1] ?? '';
    this.shown = base;
    this.wear(base);
    const name = optName(c, id);
    if (name) speak(name);
    if (c.kind === 'truck' && away(this.s, id)) {
      sfx.bump();
      this.d.say(t('ouro.y.away', 'Esse caminhão está na estrada com um motorista.'), 'bad');
      return this.paint(false);
    }
    // o que já é dele veste na hora
    if (owned(this.s, c, id) && c.kind !== 'engine') {
      buy(this.s, c, id, this.fin);
      this.shown = this.s.look;
      this.d.sync();
      sfx.thunk();
    } else if (c.kind === 'engine' && owned(this.s, c, id)) {
      buy(this.s, c, id);
      this.d.sync();
    } else sfx.pick();
    this.paint(false);
  }
  private buy(b: HTMLElement): void {
    const c = catOf(this.cat);
    if (!buy(this.s, c, this.pick, this.fin)) {
      nope(b);
      sfx.bump();
      this.d.say(t('ouro.noMoney', 'Falta dinheiro. Faça mais um frete!'), 'bad');
      speak(t('ouro.noMoney', 'Falta dinheiro. Faça mais um frete!'));
      return;
    }
    this.shown = this.s.look;
    this.wear(this.s.look);
    audio.cash();
    success();
    this.d.sync();
    this.d.say(t('ouro.yours', 'É seu!'));
    speak(t('ouro.yours', 'É seu!'));
    this.paint(false);
  }
  private pic(c: CatId, id: string, size: number): string {
    if (id === 'nada' || id === 'nenhum') return `<i class="oe-none">${I.close}</i>`;
    const k = catOf(c);
    if (k.kind === 'truck') return truckPic(id, size);
    if (k.kind === 'color') return c === 'rimColor' ? partPic(c, id, size) : `<i class="oe-dot" style="--c:${id}"></i>`;
    if (k.kind === 'part') return partPic(c, [id, finsOf(k, id)[0]].filter(Boolean).join('-'), size);
    return partPic(c, id, size);
  }
  private paint(all: boolean): void {
    const c = catOf(this.cat);
    const s = this.s;
    const m = mine(s);
    const q = (x: string) => this.el.querySelector<HTMLElement>(x)!;
    if (all) {
      const L = GROUPS.map((g) => {
        const k = ({ truck: 'truck', engine: 'engine', paint: 'livery', wheel: 'rim', front: 'parachoque', roof: 'buzina', side: 'tanque', cabin: 'steer' } as Record<string, CatId>)[g.id];
        let v = current(m, catOf(k));
        if (v === 'nada') v = options(catOf(k))[1];
        return `<button class="oe-gb${g === this.g && !this.mode ? ' on' : ''}" data-k="group" data-v="${g.id}" aria-label="${esc(groupName(g.id))}">${this.pic(k, v, 38)}</button>`;
      });
      const tool = (k: 'wash' | 'check', pic: string) => `<button class="oe-gb${this.mode === k ? ' on' : ''}" data-k="group" data-v="${k}" aria-label="${esc(toolName(k))}">${pic}</button>`;
      // cuidar do caminhão vem logo depois dele
      L.splice(1, 0, tool('wash', toolPic('balde', 38)), tool('check', toolPic('chave', 38)));
      L.push(`<button class="oe-gb" data-k="group" data-v="skin" aria-label="${esc(t('ouro.g.skin', 'Adesivos'))}">${SKIN_PIC}</button>`);
      q('.oe-grp').innerHTML = L.join('');
      q('.oe-cats').innerHTML = this.g.cats.length > 1 ? this.g.cats.map((k) => `<button class="oe-chip${k === this.cat ? ' on' : ''}" data-k="cat" data-v="${k}">${esc(catName(k))}</button>`).join('') : '';
      q('.oe-strip').innerHTML = options(c)
        .map((id) => `<button class="oe-opt${c.kind === 'color' ? ' dot' : c.kind === 'truck' ? ' big' : ''}" data-k="opt" data-v="${id}" aria-label="${esc(optName(c, id) || catName(c.id))}">${this.pic(c.id, id, c.kind === 'truck' ? 64 : 46)}${c.kind === 'color' ? '' : `<span>${esc(optName(c, id))}</span>`}<em></em></button>`)
        .join('');
      const on = q('.oe-strip').querySelector<HTMLElement>(`[data-v="${CSS.escape(this.pick)}"]`);
      q('.oe-strip').scrollLeft = on ? on.offsetLeft - 60 : 0;
    }
    const cur = current(m, c);
    q('.oe-strip').querySelectorAll<HTMLElement>('.oe-opt').forEach((b) => {
      const id = b.dataset.v!;
      const has = owned(s, c, id);
      b.classList.toggle('on', id === this.pick);
      b.classList.toggle('use', id === cur);
      const e = b.querySelector('em')!;
      e.className = has ? '' : 'pr';
      e.innerHTML = id === cur ? I.check : has ? '' : fmt(priceOf(c, id));
    });
    // caminhão e potência
    const show = c.kind === 'truck' ? (s.fleet.find((f) => f.m === this.pick) ?? newTruck(modelOf(this.pick))) : c.kind === 'engine' ? { ...m, eng: Number(this.pick) } : m;
    const now = statsOf(m);
    const st = statsOf(show);
    const bar = (k: keyof Stats, name: string, unit: string) => {
      const a = (now[k] / TOP[k]) * 100;
      const b = (st[k] / TOP[k]) * 100;
      return `<div class="oe-bar"><span>${esc(name)}</span><b>${fmt(st[k])} ${unit}</b><i><u style="width:${Math.min(a, b)}%"></u><s class="${b < a ? 'dn' : ''}" style="left:${Math.min(a, b)}%;width:${Math.abs(b - a)}%"></s></i></div>`;
    };
    q('.oe-spec').innerHTML = `<h3>${esc(modelOf(show.m).name)}</h3>${bar('cv', t('ouro.power', 'Potência'), 'cv')}${bar('nm', t('ouro.torque', 'Torque'), 'Nm')}${bar('tank', t('ouro.tankL', 'Tanque'), 'L')}`;
    const has = owned(s, c, this.pick);
    const fins = c.kind === 'part' && this.pick !== 'nada' ? finsOf(c, this.pick) : [];
    const p = priceOf(c, this.pick);
    const gone = c.kind === 'truck' && away(s, this.pick);
    q('.oe-act').innerHTML = `${fins.length > 1 ? `<div class="oe-fins">${fins.map((f) => `<button class="oe-fin${f === this.fin ? ' on' : ''}" data-k="fin" data-v="${f}" aria-label="${esc(finName(f))}"><i style="background:${FINC[f]}"></i></button>`).join('')}</div>` : ''}${has || gone ? '' : `<button class="oe-buy${p > s.money ? ' poor' : ''}" data-k="buy">${esc(t('ouro.buy', 'Comprar'))}<b>${fmt(p)}${COIN}</b></button>`}`;
  }
  free(W: number, H: number): [number, number, number, number] {
    if (this.skin) return this.skin.free(W, H);
    if (this.mode === 'wash') return W > H ? [30, 40, 0, 20] : [40, 140, 0, 60];
    if (this.mode === 'check') return W > H ? [50, 74, 0, 96] : [50, 150, 0, 210];
    return W > H ? [62, 46, 170, 112] : [58, 190, 8, 170];
  }
}
const toolName = (k: 'wash' | 'check'): string => (k === 'wash' ? t('ouro.g.wash', 'Lavar') : t('ouro.g.check', 'Diagnóstico'));
/** folha de adesivo com a ponta descolando */
const SKIN_PIC = '<svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true"><path d="M7 3h20a4 4 0 0 1 4 4v14L21 31H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z" fill="#fff"/><path d="M7 5h20a2 2 0 0 1 2 2v13H22a2 2 0 0 0-2 2v7H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" fill="#e2382c"/><path d="M15.500 8l2.300 4.800 5.200.700-3.800 3.700.9 5.200-4.600-2.500-4.700 2.500.9-5.200L8 13.500l5.200-.700z" fill="#ffd23f"/><path d="M31 21 21 31v-7a3 3 0 0 1 3-3z" fill="#cfd8de"/></svg>';
const finName = (f: string): string => ({ p: t('ouro.f.body', 'Da cor do caminhão'), d: t('ouro.f.trim', 'Da segunda cor'), c: t('ouro.f.chrome', 'Cromado'), k: t('ouro.f.black', 'Preto'), a: t('ouro.f.steel', 'Aço') })[f] ?? f;
