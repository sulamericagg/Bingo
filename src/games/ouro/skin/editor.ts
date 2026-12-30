/* ============================================================
 *  OURO TRUCK — EDITOR DE ADESIVOS: caminhão em 3D de um lado, a peça em tamanho grande do outro.
 *    const e = openSkin(desk, truck, () => …);  page.appendChild(e.el);  e.tick(dt);  e.free(W, H);  e.close();
 *  Um dedo arrasta; dois dedos (ou a bolinha do canto) mudam tamanho e giro. Tudo aparece no caminhão na hora.
 *  Fecha gravando em `desk.s.look.skin`; texto reprovado pelo filtro não é gravado.
 * ============================================================ */
import './editor.css';
import type * as THREE from 'three';
import { sfx } from '../../../3d/common/sfx';
import { tap } from '../../../core/haptics';
import type { Hauler } from '../../../3d/vehicle/custom/hauler';
import { FLAP_RATIO } from '../../../3d/vehicle/skin/apply';
import { clampI, cleanText, COLORS, COUNT, fromCode, layer, type Kind, type Layer, MAX, mirrored, OTHER, posOf, readSkin, sizeOf, type Skin, stretchOf, toCode, toPos, toSize, toStretch, writeSkin } from '../../../3d/vehicle/skin/data';
import { type Box, box, paint, ready } from '../../../3d/vehicle/skin/draw';
import { FONTS } from '../../../3d/vehicle/skin/fonts';
import { safeSkin, surfaceOk, textOk, type Verdict } from '../../../3d/vehicle/skin/guard';
import { type Spot, SURFS, type Surf, TARP } from '../../../3d/vehicle/skin/surf';
import { BASE } from '../../../3d/vehicle/skin/tex';
import { t } from '../../../i18n';
import { speak } from '../../voo/voice';
import { mine } from '../company/trucks';
import { esc, h, I, nope, taps, type Desk } from '../company/ui';
import { buildGrain } from '../../garimpo/models/trailers';
import { Skins } from '../../../3d/vehicle/skin/apply';
import { cartOf } from './cart';
import { PACKS } from './packs';
import { PHRASES } from './phrases';
/** cada adesivo colado, em reais */
const PRECO_ADESIVO = 90;

export interface SkinEditor {
  el: HTMLElement;
  tick(dt: number): void;
  free(W: number, H: number): [number, number, number, number];
  close(): void;
}
const L = (d: string) => `<svg class="oe-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  undo: L('<path d="M8.500 5 4 9.500 8.500 14M4.500 9.500H14a5.500 5.500 0 0 1 0 11h-3"/>'),
  redo: L('<path d="M15.500 5 20 9.500 15.500 14M19.500 9.500H10a5.500 5.500 0 0 0 0 11h3"/>'),
  dup: L('<rect x="8.500" y="8.500" width="12" height="12" rx="2.500"/><path d="M15.500 5.500V5A1.500 1.500 0 0 0 14 3.500H5A1.500 1.500 0 0 0 3.500 5v9A1.500 1.500 0 0 0 5 15.500h.5"/>'),
  flip: L('<path d="M12 3v18" stroke-dasharray="2.500 3"/><path d="M8.500 7v10L3 17zM15.500 7v10l5.500 0z"/>'),
  del: L('<path d="M4.500 6.500h15M9.500 6V4h5v2M6.500 6.500l1 13.500h9l1-13.500M10.200 10.500v5.500M13.800 10.500v5.500"/>'),
  front: L('<rect x="9" y="9" width="11" height="11" rx="2" fill="currentColor"/><path d="M15 5V4H4v11h1"/>'),
  back: L('<rect x="4" y="4" width="11" height="11" rx="2"/><path d="M19 9h1v11H9v-1" stroke-width="2.600"/>'),
  side: L('<path d="M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4"/>'),
  wide: L('<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/>'),
  fade: L('<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500v17M12 7h5.500M12 12h8.500M12 17h5.500"/>'),
  edge: L('<path d="M12 3.500 20 20h-4.300l-1.300-3.200H9.600L8.300 20H4zM10.800 13.300h2.400L12 9.800z"/>'),
  arc: L('<path d="M3.500 16.500a9.500 9.500 0 0 1 17 0"/><path d="M7 20.500a5.800 5.800 0 0 1 10 0" stroke-width="1.400"/>'),
  pen: L('<path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19z"/>'),
  pack: L('<rect x="3.500" y="4" width="17" height="7" rx="1.500"/><rect x="3.500" y="13.500" width="7" height="7" rx="1.500"/><rect x="13.500" y="13.500" width="7" height="7" rx="1.500"/>'),
  swap: L('<path d="M4 8.500h14M14.500 5l3.500 3.500-3.500 3.500M20 15.500H6M9.500 12 6 15.500 9.500 19"/>'),
  one: L('<rect x="3" y="8" width="18" height="8" rx="1.500"/>'),
  mid: L('<rect x="3" y="8" width="18" height="8" rx="1.500" opacity=".4"/><rect x="7" y="8" width="10" height="8"/>'),
  two: L('<rect x="3" y="7" width="7" height="10" rx="1.500"/><rect x="14" y="7" width="7" height="10" rx="1.500"/>'),
};
const surfName = (s: Surf): string =>
  ({ barro: t('ouro.sk.barro', 'Para-barro'), bauE: t('ouro.sk.bauE', 'Lado esquerdo'), bauD: t('ouro.sk.bauD', 'Lado direito'), bauT: t('ouro.sk.bauT', 'Portas do baú'), portaE: t('ouro.sk.portaE', 'Porta esquerda'), portaD: t('ouro.sk.portaD', 'Porta direita'), capo: t('ouro.sk.capo', 'Capô'), brisa: t('ouro.sk.brisa', 'Para-brisa'), tampa: t('ouro.sk.tampa', 'Atrás') })[s];
/** rumo, altura e distância da câmera em cada peça */
const VIEW: Record<Surf, [number, number, number]> = {
  barro: [Math.PI + 0.3, 0.09, 4.4], bauE: [1.66, 0.05, 7.4], bauD: [-1.66, 0.05, 7.4], bauT: [Math.PI + 0.2, 0.08, 7], portaE: [1.4, 0.05, 3.6], portaD: [-1.4, 0.05, 3.6], capo: [0.3, 0.16, 5], brisa: [0.2, 0.08, 4.4], tampa: [Math.PI + 0.35, 0.06, 6.2],
};
/** cores que já nascem bonitas em cada textura e degradê: [cor, segunda] */
const TEX: [number, number][] = [[9, 0], [17, 7], [0, 7], [6, 4], [58, 56], [3, 0], [29, 56], [41, 0], [17, 6], [37, 40], [2, 0], [0, 57], [1, 41], [28, 30], [41, 17], [62, 57]];
const DEG: [number, number][] = [[17, 9], [40, 0], [41, 37], [18, 13], [7, 0], [9, 0], [44, 54], [37, 0]];
/** meio da garagem (company/garage.ts) */
const CZ = 2.1;
const cap = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

export function openSkin(d: Desk, truck: Hauler, onClose: () => void): SkinEditor {
  return new Editor(d, truck, onClose);
}
type Grab = { how: 'move' | 'turn' | 'wide' | 'two'; x: number; y: number; h: number; k: number; r: number; px: number; py: number; a: number; len: number; moved: boolean };

class Editor implements SkinEditor {
  readonly el = h('sk');
  private skin: Skin;
  private readonly was: string;
  private surf: Surf = 'barro';
  private sel = -1;
  /** bandeja aberta: o que ela troca */
  private tray = '';
  private hist: string[] = [];
  private at = 0;
  private cv: HTMLCanvasElement;
  private W = 0;
  private H = 0;
  private stale = true;
  private live = true;
  private wait = 0;
  private closed = false;
  private guide = { x: -1, y: -1 };
  private readonly root: HTMLElement | null;

  constructor(
    private d: Desk,
    private truck: Hauler,
    private onClose: () => void,
  ) {
    this.was = d.s.look.skin;
    this.skin = readSkin(this.was);
    // quem nunca mexeu começa pela faixa inteira, que é a que mais aparece
    if (!this.was) this.skin.flap = this.skin.full = 1;
    this.hist = [this.pack()];
    this.el.innerHTML = `<div class="sk-top"><button class="oe-ib" data-k="done" aria-label="${esc(t('ouro.sk.back', 'Voltar'))}">${I.back}</button><div class="sk-surfs"></div><button class="oe-ib" data-k="undo" aria-label="${esc(t('ouro.sk.undo', 'Desfazer'))}">${IC.undo}</button><button class="oe-ib" data-k="redo" aria-label="${esc(t('ouro.sk.redo', 'Refazer'))}">${IC.redo}</button><button class="sk-ok" data-k="done">${esc(t('ouro.sk.done', 'Pronto'))}</button></div><canvas class="sk-st" data-touch-ignore></canvas><div class="sk-lay" data-touch-ignore></div><div class="sk-low" data-touch-ignore></div>`;
    this.cv = this.el.querySelector('canvas')!;
    this.root = document.querySelector('.oe-root');
    this.root?.classList.add('sk-on');
    document.documentElement.classList.add('sk-edit');
    taps(this.el, (k, v, b) => this.act(k, v, b));
    this.touch();
    this.el.addEventListener('input', (e) => this.slide(e.target as HTMLInputElement, false));
    this.el.addEventListener('change', (e) => this.slide(e.target as HTMLInputElement, true));
    // limpo enquanto se enfeita: barro esconde a arte
    truck.paint.grime(0);
    this.see(this.surfs()[0] ?? 'barro');
  }
  /** lugares do caminhão e, quando ele não tem, os da carreta */
  private spots(s: Surf): Spot[] {
    const own = this.truck.kit().skins.filter((q) => q.surf === s);
    return own.length ? own : cartOf(this.skin).filter((q) => q.surf === s);
  }
  private surfs(): Surf[] {
    return SURFS.filter((s) => this.spots(s).length);
  }
  /** a peça aberta fica na carreta */
  private get towed(): boolean {
    return this.onCart(this.surf);
  }
  private onCart(s: Surf): boolean {
    return !this.truck.kit().skins.some((q) => q.surf === s);
  }
  /** carreta no lugar do caminhão enquanto se enfeita ela */
  private cart: { root: ReturnType<typeof buildGrain>['root']; k: Skins } | null = null;
  private stand(): void {
    const on = this.towed;
    if (on && !this.cart) {
      const c = buildGrain(10.5, true, 3);
      c.setLoad(1);
      c.root.position.z = CZ - 4.7;
      this.d.garage.scene.add(c.root);
      c.root.traverse((o) => (o.castShadow = o.receiveShadow = true));
      this.cart = { root: c.root, k: new Skins() };
    }
    if (this.cart) this.cart.root.visible = on;
    this.truck.root.visible = !on;
  }
  private get list(): Layer[] {
    return (this.skin.s[this.surf] ??= []);
  }
  private get cur(): Layer | undefined {
    return this.list[this.sel];
  }
  private pack = (): string => writeSkin(this.skin);
  /** proporção da peça aberta */
  private ratio(): number {
    if (this.surf === 'barro') return FLAP_RATIO[this.skin.flap];
    const q = this.spots(this.surf)[0];
    return q ? q.w / q.h : 2;
  }
  /** peça comprida: fica embaixo, na largura toda, e a carreta em cima */
  private get long(): boolean {
    return this.towed && this.ratio() > 5;
  }
  private get pair(): boolean {
    return this.surf === 'barro' && !this.skin.flap;
  }

  /* ------------------------------ histórico ------------------------------ */
  private push(): void {
    const c = this.pack();
    if (c === this.hist[this.at]) return;
    if (c.length > MAX.code) {
      this.load(this.hist[this.at]);
      return this.full();
    }
    this.hist.splice(this.at + 1, 99, c);
    if (this.hist.length > 60) this.hist.shift();
    this.at = this.hist.length - 1;
    this.redraw();
  }
  private load(c: string): void {
    this.skin = readSkin(c);
    this.sel = Math.min(this.sel, this.list.length - 1);
    this.redraw();
  }
  private full(): void {
    sfx.bump();
    this.d.say(t('ouro.sk.full', 'Não cabe mais nada. Apague alguma coisa antes.'), 'bad');
  }
  private redraw(): void {
    this.stale = this.live = true;
    this.wait = 0;
    this.ui();
  }

  /* ------------------------------ telas ------------------------------ */
  private see(s: Surf): void {
    this.surf = s;
    this.sel = -1;
    this.tray = '';
    this.stand();
    this.el.classList.toggle('long', this.long);
    this.root?.classList.toggle('sk-long', this.long);
    const [W, H] = [this.el.clientWidth || innerWidth, this.el.clientHeight || innerHeight];
    this.d.garage.free.splice(0, 4, ...this.free(W, H));
    const Q = this.spots(s);
    const far = this.towed ? CZ - 4.7 : 0;
    const [y, p, z] = VIEW[s];
    const m = [0, 1, 2].map((i) => Q.reduce((n, q) => n + q.p[i], 0) / Math.max(1, Q.length));
    this.d.garage.look(y, p, z, m[0], m[1] + (s === 'barro' ? 0.25 : s === 'tampa' ? -0.55 : this.long ? -0.35 : 0), m[2] + far);
    this.d.garage.dirty();
    this.redraw();
  }
  private pic(l: Layer[], w: number, ht: number, bg = ''): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = w * 2;
    c.height = ht * 2;
    c.style.cssText = `width:${w}px;height:${ht}px`;
    const x = c.getContext('2d')!;
    const go = () => (x.clearRect(0, 0, c.width, c.height), paint(x, c.width, c.height, l, { bg }));
    go();
    void ready(l)?.then(go);
    return c;
  }
  /** miniatura de uma camada, enquadrada nela */
  private mini(l: Layer, s: number): HTMLCanvasElement {
    if (l.k === 'tex' || l.k === 'deg') return this.pic([{ ...l, x: 512, y: 512, s: l.k === 'tex' ? toSize(1.2) : l.s }], s, s);
    // texto comprido vira um risco: mostra as três primeiras letras
    const q = { ...l, x: 512, y: 512, s: toSize(l.k === 'fx' ? 0.7 : 0.82), a: 7, w: 16, ...(l.k === 'txt' ? { t: [...l.t].slice(0, 3).join('').trim(), b: 3 } : {}) };
    const b = box(q, 100, 100);
    return this.pic([{ ...q, s: toSize(sizeOf(q.s) * Math.min(1, 92 / (l.k === 'fx' ? 92 : b.w))) }], s, s);
  }
  private ui(): void {
    const q = (x: string) => this.el.querySelector<HTMLElement>(x)!;
    const S = this.surfs();
    // primeiro qual dos dois, depois a parte: assim todas cabem sem rolar
    const cart = this.towed;
    q('.sk-surfs').innerHTML = `<div class="sk-wh">${[false, true].map((c) => `<button class="${c === cart ? 'on' : ''}" data-k="which" data-v="${c ? 1 : 0}">${esc(c ? t('ouro.sk.cart', 'Carreta') : t('ouro.sk.truck', 'Caminhão'))}</button>`).join('')}</div>` + S.filter((s) => this.onCart(s) === cart).map((s) => `<button class="oe-chip${s === this.surf ? ' on' : ''}" data-k="surf" data-v="${s}">${esc(surfName(s))}</button>`).join('');
    q('.sk-surfs .on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
    q('[data-k=undo]').toggleAttribute('disabled', !this.at);
    q('[data-k=redo]').toggleAttribute('disabled', this.at >= this.hist.length - 1);
    const lay = q('.sk-lay');
    const top = lay.scrollTop;
    lay.replaceChildren(
      ...this.list.map((l, i) => {
        const b = document.createElement('button');
        b.className = 'sk-th' + (i === this.sel ? ' on' : '');
        b.dataset.k = 'sel';
        b.dataset.v = String(i);
        b.setAttribute('aria-label', l.t || kindName(l.k));
        b.appendChild(this.mini(l, 36));
        return b;
      }).reverse(),
    );
    lay.scrollTop = top;
    this.low();
  }
  private low(): void {
    const low = this.el.querySelector<HTMLElement>('.sk-low')!;
    const l = this.cur;
    if (this.tray) return this.shelf(low, l);
    const b = (k: string, ic: string, name: string, cls = '', v = '') => `<button class="sk-b ${cls}" data-k="${k}" data-v="${v}">${ic}<span>${esc(name)}</span></button>`;
    const dot = (c: number) => `<i class="sk-dot" style="background:${COLORS[c]}"></i>`;
    if (!l) {
      low.innerHTML = `<div class="sk-row">${
        this.surf === 'barro' ? b('flap', this.skin.flap ? IC.one : IC.two, this.skin.flap ? t('ouro.sk.one', 'Faixa inteira') : t('ouro.sk.two', 'Um par'), 'alt') : this.long ? b('full', this.skin.full ? IC.one : IC.mid, this.skin.full ? t('ouro.sk.full1', 'Lado inteiro') : t('ouro.sk.full0', 'Só o meio'), 'alt') : ''
      }${b('text', '<i class="sk-t">Aa</i>', t('ouro.sk.text', 'Texto'))}${(['emo', 'adv', 'fig', 'fx', 'tex'] as Kind[]).filter((k) => COUNT[k]).map((k) => b('add', `<i class="sk-p" data-p="${k}"></i>`, kindName(k), '', k)).join('')}<hr>${b('add', IC.pack, t('ouro.sk.packs', 'Prontos'), 'alt', 'pack')}${b('code', IC.swap, t('ouro.sk.trade', 'Trocar'), 'alt')}</div>`;
      const S: Partial<Record<Kind, Layer>> = { emo: layer('emo', { i: 0 }), adv: layer('adv', { i: 0, c: 17 }), fig: layer('fig', { i: 6, c: 17 }), fx: layer('fx', { i: 6, c: 13, g: 3 }), tex: layer('tex', { i: 6, c: 29, d: 56 }) };
      low.querySelectorAll<HTMLElement>('[data-p]').forEach((e) => e.appendChild(this.mini(S[e.dataset.p as Kind]!, 30)));
      return;
    }
    const full = l.k === 'tex' || l.k === 'deg';
    const two = full || (l.k === 'fx' && [3, 4, 12].includes(l.i));
    low.innerHTML = `<div class="sk-row">${l.k === 'txt' ? b('text', IC.pen, t('ouro.sk.write', 'Escrever'), '', 'edit') + b('tray', '<i class="sk-t">Aa</i>', t('ouro.sk.font', 'Letra'), '', 'font') : b('tray', '<i class="sk-p"></i>', t('ouro.sk.swap', 'Trocar'), '', 'item')}${
      l.k === 'emo' ? '' : b('tray', dot(l.c), t('ouro.sk.color', 'Cor'), '', 'c')
    }${two ? b('tray', dot(l.d), t('ouro.sk.color2', 'Outra cor'), '', 'd') : ''}${l.k === 'emo' || full ? '' : b('tray', `<i class="sk-ink g${l.g}"></i>`, t('ouro.sk.ink', 'Tinta'), '', 'g')}${
      l.k === 'emo' || two ? '' : b('tray', IC.edge, t('ouro.sk.edge', 'Contorno'), '', 'e')
    }${l.k === 'txt' ? b('tray', IC.arc, t('ouro.sk.arc', 'Curva'), '', 'b') : ''}${full ? '' : b('tray', IC.wide, t('ouro.sk.wide', 'Largura'), '', 'w')}${b('tray', IC.fade, t('ouro.sk.fade', 'Transparente'), '', 'a')}<hr>${
      full ? '' : b('dup', IC.dup, t('ouro.sk.dup', 'Duplicar'))
    }${l.k === 'txt' ? '' : b('flip', IC.flip, t('ouro.sk.flip', 'Espelhar'))}${this.list.length > 1 ? b('up', IC.front, t('ouro.sk.front', 'Para frente')) + b('down', IC.back, t('ouro.sk.behind', 'Para trás')) : ''}${
      OTHER[this.surf] ? b('side', IC.side, t('ouro.sk.other', 'Outro lado')) : ''
    }${b('del', IC.del, t('ouro.sk.del', 'Apagar'), 'red')}</div>`;
    low.querySelector('.sk-p')?.appendChild(this.mini(l, 30));
  }
  /** bandeja de opções */
  private shelf(low: HTMLElement, l?: Layer): void {
    const k = this.tray;
    const head = `<button class="sk-bk" data-k="untray" aria-label="${esc(t('ouro.sk.back', 'Voltar'))}">${I.back}</button>`;
    const range = (f: keyof Layer, max: number, name: string) => {
      low.innerHTML = `${head}<label class="sk-rg"><span>${esc(name)}</span><input type="range" min="0" max="${max}" step="1" value="${l![f] as number}" data-f="${f}"></label>${f === 'e' ? `<div class="sk-opts dots">${dots('d')}</div>` : ''}`;
    };
    const dots = (f: 'c' | 'd') => COLORS.map((c, i) => `<button class="sk-c${l![f] === i ? ' on' : ''}" data-k="${f}" data-v="${i}" style="--c:${c}" aria-label="${c}"></button>`).join('');
    if (l && k === 'a') return range('a', 7, t('ouro.sk.fade', 'Transparente'));
    if (l && k === 'w') return range('w', 31, t('ouro.sk.wide', 'Largura'));
    if (l && k === 'b') return range('b', 6, t('ouro.sk.arc', 'Curva'));
    if (l && k === 'e') return range('e', 7, t('ouro.sk.edge', 'Contorno'));
    if (l && (k === 'c' || k === 'd')) {
      low.innerHTML = `${head}<div class="sk-opts dots">${dots(k)}</div>`;
      return;
    }
    low.innerHTML = `${head}<div class="sk-opts"></div>`;
    const box = low.querySelector('.sk-opts')!;
    const put = (key: string, v: string, pic: HTMLElement, on: boolean, name = '') => {
      const b = document.createElement('button');
      b.className = 'sk-o' + (on ? ' on' : '');
      b.dataset.k = key;
      b.dataset.v = v;
      if (name) b.setAttribute('aria-label', name);
      b.appendChild(pic);
      box.appendChild(b);
    };
    if (l && k === 'font') {
      box.classList.add('wide');
      const s = l.t.length > 9 ? l.t.slice(0, 8).trim() : l.t;
      FONTS.forEach((f, i) => put('i', String(i), this.pic([fit(layer('txt', { t: s, i, c: 0 }), 3.1, 0.86, 0.62)], 112, 36), l.i === i, f.nome()));
      return;
    }
    if (l && k === 'g') {
      box.classList.add('wide');
      for (let g = 0; g < 8; g++) put('g', String(g), this.pic([l.k === 'txt' ? fit({ ...l, x: 512, y: 512, g, a: 7, r: 0, w: 16, b: 3 }, 3.1, 0.86, 0.66) : { ...l, x: 512, y: 512, g, a: 7, r: 0, w: 16, s: toSize(0.8) }], 112, 36), l.g === g);
      return;
    }
    if (k === 'pack') {
      box.classList.add('packs');
      PACKS.forEach((p, i) => {
        const q = p.make();
        put('pack', String(i), this.pic(q.s[this.surf] ?? q.s.tampa ?? [], 118, 58, q.s[this.surf]?.length ? undefined : TARP), false);
        box.lastElementChild!.appendChild(h('sk-nm', esc(p.name())));
      });
      return;
    }
    const kind = (l && k === 'item' ? l.k : k) as Kind;
    const S = Math.max(34, Math.floor((low.clientHeight - 14) / 2) - 4);
    if (kind === 'tex' || kind === 'deg') {
      TEX.forEach(([c, e], i) => put('bg', `tex${i}`, this.pic([layer('tex', { i, c, d: e, s: toSize(1.1) })], S * 1.6, S), l?.k === 'tex' && l.i === i));
      DEG.forEach(([c, e], i) => put('bg', `deg${i}`, this.pic([layer('deg', { i, c, d: e, s: toSize(1), r: i === 3 || i === 4 ? 0 : 64 })], S * 1.6, S), l?.k === 'deg' && l.i === i));
      return;
    }
    if (kind === 'fx') box.classList.add('wide');
    for (let i = 0; i < COUNT[kind]; i++) put(k === 'item' ? 'i' : 'new', String(i), kind === 'fx' ? this.pic([layer('fx', { i, c: l?.c ?? 17, d: l?.d ?? 6, s: toSize(0.7) })], 112, S * 0.9) : this.mini(layer(kind, { i, c: l?.c ?? 17, d: 7 }), S), k === 'item' && l?.i === i);
  }

  /* ------------------------------ ações ------------------------------ */
  private act(k: string, v: string, b: HTMLElement): void {
    const l = this.cur;
    const n = Number(v);
    if (k === 'done') return this.finish();
    if (k === 'which') {
      const s = this.surfs().find((q) => this.onCart(q) === !!n);
      if (s && !!n !== this.towed) speak(b.textContent!), this.see(s);
      return;
    }
    if (k === 'surf') return speak(surfName(v as Surf)), this.see(v as Surf);
    if (k === 'undo' || k === 'redo') {
      this.at = cap(this.at + (k === 'undo' ? -1 : 1), 0, this.hist.length - 1);
      this.tray = '';
      return this.load(this.hist[this.at]);
    }
    if (k === 'sel') {
      this.sel = this.sel === n && !this.tray ? -1 : n;
      this.tray = '';
      return this.redraw();
    }
    if (k === 'full') {
      if (this.skin.full) delete this.skin.full;
      else this.skin.full = 1;
      // o miolo é mais curto: tudo encolhe junto, para nada encostar no vizinho
      if (!this.skin.full)
        for (const s of ['bauE', 'bauD'] as const) for (const l of this.skin.s[s] ?? []) if (l.k !== 'fx' && !isFull(l)) l.s = toSize(sizeOf(l.s) * 0.68);
      speak(this.skin.full ? t('ouro.sk.full1', 'Lado inteiro') : t('ouro.sk.full0', 'Só o meio'));
      this.push();
      return this.see(this.surf);
    }
    if (k === 'flap') {
      this.skin.flap ^= 1;
      return this.push();
    }
    if (k === 'text') return this.write(v === 'edit' ? l : undefined);
    if (k === 'add' || k === 'tray') {
      this.tray = v;
      speak(b.textContent!.trim());
      return this.low();
    }
    if (k === 'untray') {
      this.tray = '';
      return this.low();
    }
    if (k === 'code') return this.trade();
    if (k === 'pack') {
      const p = PACKS[n];
      this.skin = p.make();
      this.tray = '';
      this.sel = -1;
      speak(p.name());
      return this.push();
    }
    if (k === 'new') return this.add(this.place(this.fresh(this.tray as Kind, n)));
    if (k === 'bg') return this.ground(v.slice(0, 3) as Kind, Number(v.slice(3)));
    if (!l) return;
    if (k === 'i' || k === 'c' || k === 'd' || k === 'g') {
      l[k] = n;
      if (k === 'd' && !l.e && this.tray === 'e') l.e = 3;
      this.push();
      return void this.el.querySelectorAll('.sk-low .on').forEach((q) => q.scrollIntoView({ inline: 'nearest', block: 'nearest' }));
    }
    if (k === 'dup') {
      const x = this.pair ? toPos(posOf(l.x) + (posOf(l.x) < 0.5 ? 0.5 : -0.5)) : clampI(l.x + 45, 0, 1023);
      const free = this.room({ ...l }, [1]);
      return this.add(free ?? { ...l, x, y: this.pair ? l.y : clampI(l.y + 60, 0, 1023) });
    }
    if (k === 'flip') l.m ^= 1;
    else if (k === 'del') {
      this.list.splice(this.sel, 1);
      this.sel = -1;
    } else if (k === 'up' || k === 'down') {
      const to = cap(this.sel + (k === 'up' ? 1 : -1), 0, this.list.length - 1);
      this.list.splice(to, 0, ...this.list.splice(this.sel, 1));
      this.sel = to;
    } else if (k === 'side') {
      const o = OTHER[this.surf]!;
      this.skin.s[o] = mirrored(this.list);
      this.d.say(t('ouro.sk.copied', 'Copiado para o outro lado!'));
    }
    this.push();
  }
  /** lugar para a peça nova: a metade mais vazia do par, ou o meio */
  private spot(): number {
    if (!this.pair) return 512;
    const L = this.list.filter((l) => l.k !== 'tex' && l.k !== 'deg');
    return toPos(L.filter((l) => posOf(l.x) < 0.5).length > L.filter((l) => posOf(l.x) >= 0.5).length ? 0.75 : 0.25);
  }
  /** lugar livre para uma peça nova, o mais perto do meio possível; encolhe um pouco se precisar. Nulo = não há */
  private room(l: Layer, sizes = [1, 0.84, 0.7, 0.58]): Layer | null {
    const W = this.ratio() * 100;
    const [x0, x1] = this.half();
    const T = this.solids().map(([, b]) => b);
    const h = sizeOf(l.s);
    for (const k of sizes) {
      const q = { ...l, s: toSize(h * k) };
      const b = wide(box(q, W, 100));
      const m = (x0 + x1) / 2;
      const dx = (x1 - x0 - b.w) / 2 - 2;
      const dy = Math.max(0, (100 - b.h) / 2 - 2);
      if (dx < 0) continue;
      let best = 1e9;
      let at: [number, number] | null = null;
      for (let i = -16; i <= 16; i++)
        for (let j = -4; j <= 4; j++) {
          const x = m + (dx * i) / 16;
          const y = 50 + (dy * j) / 4;
          const far = Math.abs(x - m) + Math.abs(y - 50) * 1.6;
          if (far < best && !T.some((r) => Math.abs(r.x - x) < (r.w + b.w) / 2 + 2 && Math.abs(r.y - y) < (r.h + b.h) / 2 + 1)) (best = far), (at = [x, y]);
        }
      if (at) return { ...q, x: toPos(at[0] / W), y: toPos(at[1] / 100) };
    }
    return null;
  }
  /** metade do par onde a peça nova cai, ou a largura toda (em centésimos da altura) */
  private half(): [number, number] {
    const W = this.ratio() * 100;
    if (!this.pair) return [0, W];
    return this.spot() < 512 ? [0, W / 2] : [W / 2, W];
  }
  /** o que já ocupa lugar (fundo e faixa ficam por baixo e não contam) */
  private solids(): [Layer, Box][] {
    const W = this.ratio() * 100;
    const [x0, x1] = this.half();
    return this.list.filter((l) => !isFull(l) && l.k !== 'fx').map((l): [Layer, Box] => [l, wide(box(l, W, 100))]).filter(([, b]) => b.x > x0 && b.x < x1);
  }
  /** peça nova sem cair em cima das outras. Tudo cheio: o que já estava encolhe junto para a esquerda e ela entra do lado */
  private place(l: Layer): Layer {
    if (l.k === 'fx' || isFull(l)) return l;
    const free = this.room(l);
    if (free) return free;
    const S = this.solids();
    if (!S.length) return l;
    const W = this.ratio() * 100;
    const [x0, x1] = this.half();
    const L = x1 - x0;
    const a = Math.min(...S.map(([, b]) => b.x - b.w / 2));
    const z = Math.max(...S.map(([, b]) => b.x + b.w / 2));
    const h = Math.min(sizeOf(l.s), 0.62);
    let q = { ...l, s: toSize(h) };
    let b = wide(box(q, W, 100));
    // texto comprido fica com no máximo metade do lugar
    if (b.w > L * 0.48) (q = { ...l, s: toSize((h * L * 0.48) / b.w) }), (b = wide(box(q, W, 100)));
    const k = Math.min(1, (L * 0.94 - b.w) / Math.max(1, z - a));
    const g = x0 + L * 0.02;
    for (const [o] of S) {
      o.x = toPos((g + (posOf(o.x) * W - a) * k) / W);
      o.y = toPos(0.5 + (posOf(o.y) - 0.5) * k);
      o.s = toSize(sizeOf(o.s) * k);
    }
    const end = g + (z - a) * k;
    return { ...q, x: toPos((end + (x1 - L * 0.02 - end) / 2) / W), y: 512 };
  }
  private fresh(k: Kind, i: number): Layer {
    if (k === 'fx') return layer('fx', { i, c: 17, d: 6, s: toSize(0.3), y: toPos(0.8) });
    // na lataria, adesivo ganha a beirada branca do recorte: aparece em caminhão de qualquer cor
    const cut = k === 'adv' && !this.towed && !BASE[this.surf] && this.surf !== 'brisa';
    return layer(k, { i, c: k === 'fig' ? 17 : 0, d: cut ? 0 : 7, e: cut ? 2 : 0, s: toSize(k === 'emo' ? 0.62 : 0.7), x: this.spot() });
  }
  private add(l: Layer, at = this.list.length): void {
    if (this.list.length >= MAX.layers || Object.values(this.skin.s).reduce((n, q) => n + q.length, 0) >= MAX.total) return this.load(this.hist[this.at]), this.full();
    this.list.splice(at, 0, l);
    this.sel = at;
    this.tray = '';
    tap();
    this.push();
  }
  /** fundo: um só por peça, embaixo de tudo */
  private ground(k: Kind, i: number): void {
    const [c, e] = (k === 'tex' ? TEX : DEG)[i];
    const l = layer(k, { i, c, d: e, s: toSize(1), r: k === 'deg' && i !== 3 && i !== 4 ? 64 : 0 });
    const was = this.list.findIndex((q) => q.k === 'tex' || q.k === 'deg');
    if (was < 0) return this.add(l, 0);
    this.list[was] = l;
    this.sel = was;
    this.push();
  }
  private slide(e: HTMLInputElement, end: boolean): void {
    const f = e.dataset.f as 'a' | undefined;
    if (!f || !this.cur) return;
    this.cur[f] = Number(e.value);
    this.stale = this.live = true;
    if (end) this.push();
  }
  /** janela de escrever, com as frases prontas */
  private write(l?: Layer): void {
    const m = this.d.modal(
      `<button class="oe-x" data-k="x" aria-label="${esc(t('ouro.close', 'Fechar'))}">${I.close}</button><div class="sk-in"><input type="text" maxlength="${MAX.text}" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="${esc(t('ouro.sk.ph', 'Escreva aqui'))}" aria-label="${esc(t('ouro.sk.text', 'Texto'))}"><button class="sk-ok" data-k="ok">${esc(t('ouro.sk.put', 'Colocar'))}</button></div><p class="sk-no" hidden></p><div class="sk-ph">${PHRASES.map((p) => `<button data-k="ph">${esc(p)}</button>`).join('')}</div>`,
      'sk-wr',
    );
    const inp = m.el.querySelector('input')!;
    const no = m.el.querySelector<HTMLElement>('.sk-no')!;
    inp.value = l?.t ?? '';
    const ok = () => {
      const s = cleanText(inp.value).trim();
      const probe = this.list.map((q) => (q === l ? { ...q, t: s } : q));
      if (!l) probe.push(layer('txt', { t: s }));
      const v: Verdict = s ? (textOk(s) !== 'ok' ? textOk(s) : surfaceOk(probe)) : 'bad';
      if (v !== 'ok') {
        nope(m.el.querySelector<HTMLElement>('.sk-ok')!);
        sfx.bump();
        no.hidden = !s;
        no.textContent = refuse(v);
        if (s) speak(no.textContent);
        return;
      }
      m.close();
      if (l) {
        l.t = s;
        return this.push();
      }
      const q = fit(layer('txt', { t: s, i: 1, c: 0, x: this.spot() }), this.ratio(), this.pair ? 0.44 : 0.92, 0.56);
      const p = ready([q]);
      if (p) void p.then(() => !this.closed && this.add(this.place(fit(q, this.ratio(), this.pair ? 0.44 : 0.92, 0.56))));
      else this.add(this.place(q));
    };
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') ok();
    });
    inp.addEventListener('input', () => (no.hidden = true));
    taps(m.el, (k, _v, b) => {
      if (k === 'x') m.close();
      else if (k === 'ok') ok();
      else {
        inp.value = b.textContent!;
        no.hidden = true;
        ok();
      }
    });
    inp.focus();
  }

  /** troca com amigo: copiar o meu código, colar o dele */
  private trade(): void {
    const mine = toCode(safeSkin(this.skin).skin);
    const m = this.d.modal(
      `<button class="oe-x" data-k="x" aria-label="${esc(t('ouro.close', 'Fechar'))}">${I.close}</button><h3>${esc(t('ouro.sk.tradeT', 'Trocar adesivos com um amigo'))}</h3><div class="sk-in"><textarea readonly rows="1" aria-label="${esc(t('ouro.sk.mine', 'Meu código'))}">${mine}</textarea><button class="sk-ok" data-k="copy"${mine ? '' : ' disabled'}>${esc(t('ouro.sk.copy', 'Copiar o meu'))}</button></div><div class="sk-in"><textarea rows="1" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(t('ouro.sk.paste', 'Cole aqui o código do amigo'))}" aria-label="${esc(t('ouro.sk.paste', 'Cole aqui o código do amigo'))}"></textarea><button class="sk-ok" data-k="use">${esc(t('ouro.sk.use', 'Usar'))}</button></div><p class="sk-no" hidden></p>`,
      'sk-wr',
    );
    const [out, inp] = m.el.querySelectorAll('textarea');
    const no = m.el.querySelector<HTMLElement>('.sk-no')!;
    for (const e of [out, inp]) e.addEventListener('keydown', (q) => q.stopPropagation());
    inp.addEventListener('input', () => (no.hidden = true));
    taps(m.el, (k, _v, b) => {
      if (k === 'x') return m.close();
      if (k === 'copy') {
        const done = () => this.d.say(t('ouro.sk.copiedC', 'Código copiado! Mande para o seu amigo.'));
        const old = () => (out.focus(), out.select(), document.execCommand('copy') && done());
        if (navigator.clipboard?.writeText) navigator.clipboard.writeText(mine).then(done, old);
        else old();
        return;
      }
      const got = fromCode(inp.value);
      if (!got) {
        no.hidden = false;
        no.textContent = t('ouro.sk.noCode', 'Esse código não funciona. Peça para o amigo copiar de novo.');
        sfx.bump();
        return nope(b);
      }
      const { skin, hit } = safeSkin(got);
      m.close();
      this.skin = skin;
      this.sel = -1;
      this.tray = '';
      this.push();
      this.d.say(hit.length ? t('ouro.sk.gotCut', 'Pronto! Tiramos um texto que não pode ir para a estrada.') : t('ouro.sk.got', 'Adesivos do amigo no seu caminhão!'));
    });
  }

  /* ------------------------------ dedo ------------------------------ */
  private touch(): void {
    const c = this.cv;
    const P = new Map<number, [number, number]>();
    let g: Grab | null = null;
    const at = (e: PointerEvent): [number, number] => {
      const b = c.getBoundingClientRect();
      return [((e.clientX - b.left) / b.width) * c.clientWidth, ((e.clientY - b.top) / b.height) * c.clientHeight];
    };
    const start = (how: Grab['how'], p: [number, number]) => {
      const l = this.cur!;
      const b = this.bx(l);
      const [q] = [...P.values()].filter((z) => z !== p);
      const o = how === 'two' && q ? q : [b.x, b.y];
      g = { how, x: posOf(l.x), y: posOf(l.y), h: sizeOf(l.s), k: stretchOf(l.w), r: l.r, px: p[0], py: p[1], a: Math.atan2(p[1] - o[1], p[0] - o[0]), len: Math.max(12, Math.hypot(p[0] - o[0], p[1] - o[1])), moved: false };
    };
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      const p = at(e);
      P.set(e.pointerId, p);
      if (P.size === 2 && this.cur) return start('two', p);
      if (P.size > 1) return;
      const l = this.cur;
      if (l && !isFull(l)) {
        const H = this.handles(l);
        const near = (q: [number, number]) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 24;
        if (near(H.turn)) return start('turn', p);
        if (near(H.wide)) return start('wide', p);
      }
      const hit = this.pick(p[0], p[1]);
      if (hit !== this.sel) {
        this.sel = hit;
        this.tray = '';
        if (hit >= 0) tap();
        this.redraw();
      }
      if (this.cur) start('move', p);
    });
    c.addEventListener('pointermove', (e) => {
      const p = P.get(e.pointerId);
      const l = this.cur;
      if (!p) return;
      [p[0], p[1]] = at(e);
      if (!g || !l) return;
      const R = this.rect();
      if (g.how === 'move') {
        const dx = p[0] - g.px;
        const dy = p[1] - g.py;
        if (!g.moved && Math.hypot(dx, dy) < 5) return;
        g.moved = true;
        const snap = (v: number, to: number[], px: number) => to.find((q) => Math.abs(q - v) * px < 6);
        const x = g.x + dx / R.w;
        const y = g.y + dy / R.h;
        const sx = snap(x, this.pair ? [0.25, 0.5, 0.75] : [0.5], R.w);
        const sy = snap(y, [0.5], R.h);
        if ((sx !== undefined && this.guide.x < 0) || (sy !== undefined && this.guide.y < 0)) tap();
        this.guide = { x: sx ?? -1, y: sy ?? -1 };
        l.x = toPos(sx ?? cap(x, -0.2, 1.2));
        l.y = toPos(sy ?? cap(y, -0.2, 1.2));
      } else {
        g.moved = true;
        const o = g.how === 'two' ? ([...P.entries()].find(([i]) => i !== e.pointerId)?.[1] ?? p) : [this.bx(l).x, this.bx(l).y];
        const len = Math.max(12, Math.hypot(p[0] - o[0], p[1] - o[1]));
        let a = Math.atan2(p[1] - o[1], p[0] - o[0]) - g.a;
        // no gesto de dois dedos o ângulo vale para qualquer um deles
        if (g.how === 'two') a = Math.atan2(Math.sin(a * 2), Math.cos(a * 2)) / 2;
        if (g.how === 'wide') l.w = toStretch(cap((g.k * len) / g.len, 0.26, 3.6));
        else {
          l.s = toSize(cap((g.h * len) / g.len, 0.06, 4));
          let r = (((g.r + (a / (Math.PI * 2)) * 256) % 256) + 256) % 256;
          const near = Math.round(r / 32) * 32;
          if (Math.abs(near - r) < 3) r = near;
          l.r = Math.round(r) & 255;
        }
      }
      this.stale = this.live = true;
    });
    const up = (e: PointerEvent) => {
      P.delete(e.pointerId);
      const did = g?.moved;
      g = null;
      this.guide = { x: -1, y: -1 };
      this.stale = true;
      if (did && !P.size) this.push();
      else if (P.size === 1 && this.cur) {
        if (did) this.push();
        start('move', [...P.values()][0]);
      }
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('dblclick', () => this.cur?.k === 'txt' && this.write(this.cur));
  }
  /** peça dentro do quadro, em pontos da tela */
  private rect(): { x: number; y: number; w: number; h: number } {
    const k = this.ratio();
    const m = 18;
    const w = Math.min(this.W - m * 2, (this.H - m * 2) * k);
    return { x: (this.W - w) / 2, y: (this.H - w / k) / 2, w, h: w / k };
  }
  private bx(l: Layer) {
    const R = this.rect();
    const b = box(l, R.w, R.h);
    return { ...b, x: b.x + R.x, y: b.y + R.y };
  }
  private handles(l: Layer): { turn: [number, number]; wide: [number, number] } {
    const b = this.bx(l);
    const to = (x: number, y: number): [number, number] => {
      const a = Math.cos(b.r);
      const s = Math.sin(b.r);
      return [cap(b.x + x * a - y * s, 15, this.W - 15), cap(b.y + x * s + y * a, 15, this.H - 15)];
    };
    const w = Math.max(16, b.w / 2) + 7;
    const q = Math.max(12, b.h / 2) + 7;
    const turn = to(w, q);
    let wide = to(w, 0);
    // peça pequena: a bolinha do lado não pode cair em cima da do canto
    if (Math.hypot(turn[0] - wide[0], turn[1] - wide[1]) < 34) wide = to(w, -q);
    return { turn, wide };
  }
  private pick(x: number, y: number): number {
    const L = this.list;
    const hit = (l: Layer) => {
      if (isFull(l)) return false;
      const b = this.bx(l);
      const a = Math.cos(-b.r);
      const s = Math.sin(-b.r);
      const dx = x - b.x;
      const dy = y - b.y;
      return Math.abs(dx * a - dy * s) < Math.max(20, b.w / 2 + 4) && Math.abs(dx * s + dy * a) < Math.max(20, b.h / 2 + 4);
    };
    if (this.cur && (hit(this.cur) || isFull(this.cur))) {
      // outro toque no mesmo lugar não troca: quem está na mão continua na mão
      const top = isFull(this.cur) ? last(L, hit) : this.sel;
      return top < 0 ? this.sel : top;
    }
    return last(L, hit);
  }

  /* ------------------------------ desenho ------------------------------ */
  private draw(): void {
    const c = this.cv;
    const k = Math.min(2, devicePixelRatio || 1);
    this.W = c.clientWidth;
    this.H = c.clientHeight;
    if (!this.W) return void (this.stale = true);
    const w = Math.round(this.W * k);
    const ht = Math.round(this.H * k);
    if (c.width !== w || c.height !== ht) (c.width = w), (c.height = ht);
    const x = c.getContext('2d')!;
    x.setTransform(1, 0, 0, 1, 0, 0);
    // o tracejado do quadro anterior não pode vazar para o contorno das letras
    x.setLineDash([]);
    x.lineDashOffset = 0;
    x.clearRect(0, 0, w, ht);
    const R = this.rect();
    const RW = Math.round(R.w * k);
    const RH = Math.round(R.h * k);
    const clip = (fn: () => void) => {
      x.save();
      x.translate(Math.round(R.x * k), Math.round(R.y * k));
      x.beginPath();
      if (this.pair) for (const i of [0, 1]) x.roundRect((RW / 2) * i + i * 2 * k, 0, RW / 2 - 2 * k, RH, 5 * k);
      else x.roundRect(0, 0, RW, RH, 5 * k);
      x.clip();
      fn();
      x.restore();
    };
    const L = this.list;
    void ready(L)?.then(() => !this.closed && (this.stale = this.live = true));
    // o que passa da borda aparece fraquinho só enquanto a peça está na mão
    if (this.cur && !isFull(this.cur)) {
      x.save();
      x.globalAlpha = 1;
      x.translate(Math.round(R.x * k), Math.round(R.y * k));
      paint(x, RW, RH, [{ ...this.cur, a: 1 }]);
      x.restore();
    }
    clip(() => {
      const bg = this.towed ? TARP : BASE[this.surf];
      if (bg) paint(x, RW, RH, L, { bg });
      else {
        // chapa do caminhão embaixo, na cor dele
        x.fillStyle = this.surf === 'brisa' ? '#26313a' : this.d.s.look.body;
        x.fillRect(0, 0, RW, RH);
        paint(x, RW, RH, L);
      }
    });
    x.setTransform(k, 0, 0, k, 0, 0);
    x.lineWidth = 1.2;
    x.strokeStyle = 'rgba(255,255,255,.3)';
    x.beginPath();
    if (this.pair) for (const i of [0, 1]) x.roundRect(R.x + (R.w / 2) * i + i * 2, R.y, R.w / 2 - 2, R.h, 5);
    else x.roundRect(R.x, R.y, R.w, R.h, 5);
    x.stroke();
    x.strokeStyle = '#4fd0ff';
    x.setLineDash([5, 4]);
    x.beginPath();
    if (this.guide.x >= 0) x.moveTo(R.x + R.w * this.guide.x, R.y - 8), x.lineTo(R.x + R.w * this.guide.x, R.y + R.h + 8);
    if (this.guide.y >= 0) x.moveTo(R.x - 8, R.y + R.h * this.guide.y), x.lineTo(R.x + R.w + 8, R.y + R.h * this.guide.y);
    x.stroke();
    const l = this.cur;
    if (l && !isFull(l)) {
      const b = this.bx(l);
      const bw = Math.max(16, b.w / 2) + 5;
      const bh = Math.max(12, b.h / 2) + 5;
      x.save();
      x.translate(b.x, b.y);
      x.rotate(b.r);
      for (const [q, o] of [['rgba(0,0,0,.6)', 0], ['#ffc93f', 5]] as const) {
        x.strokeStyle = q;
        x.lineDashOffset = o;
        x.strokeRect(-bw, -bh, bw * 2, bh * 2);
      }
      x.restore();
      x.setLineDash([]);
      const H = this.handles(l);
      for (const [p, q] of [[H.turn, 'turn'], [H.wide, 'wide']] as const) {
        x.fillStyle = '#ffc93f';
        x.beginPath();
        x.arc(p[0], p[1], 10, 0, 7);
        x.fill();
        x.strokeStyle = '#2a1803';
        x.lineWidth = 1.8;
        x.lineCap = 'round';
        x.save();
        x.translate(p[0], p[1]);
        x.rotate(b.r);
        x.beginPath();
        if (q === 'turn') {
          x.arc(0, 0, 4.6, -0.5, 4.2);
          x.moveTo(6.4, -4.4);
          x.lineTo(4.1, -2.0);
          x.lineTo(1.6, -4.0);
        } else {
          x.moveTo(-5.5, 0);
          x.lineTo(5.5, 0);
          for (const s of [1, -1]) x.moveTo(3 * s, -2.6), x.lineTo(5.6 * s, 0), x.lineTo(3 * s, 2.6);
        }
        x.stroke();
        x.restore();
      }
    }
    if (!L.length) {
      x.setLineDash([]);
      x.fillStyle = 'rgba(255,255,255,.6)';
      x.font = "600 14px Fredoka, sans-serif";
      x.textAlign = 'center';
      x.fillText(t('ouro.sk.hint', 'Escolha embaixo o que colocar aqui'), this.W / 2, R.y + R.h / 2 + 5);
    }
  }
  tick(dt: number): void {
    if (this.closed) return;
    this.etiqueta();
    this.cart?.k.sway(dt);
    if (this.cv.clientWidth !== this.W || this.cv.clientHeight !== this.H) this.stale = true;
    if (this.stale) {
      this.stale = false;
      this.draw();
    }
    this.wait -= dt;
    if (this.live && this.wait <= 0) {
      this.live = false;
      this.wait = 0.07;
      if (this.towed && this.cart) {
        const r = this.cart.root;
        const n = r.children.length;
        this.cart.k.edit(this.skin, this.surf, cartOf(this.skin), { cab: r, chassis: r });
        if (n !== r.children.length) this.d.garage.dirty();
        return;
      }
      const k = this.truck.kit();
      const n = k.chassis.children.length + k.cab.children.length;
      this.truck.skins.edit(this.skin, this.surf, k.skins, { cab: k.cab, chassis: k.chassis });
      if (n !== k.chassis.children.length + k.cab.children.length) this.d.garage.dirty();
    }
  }
  free(W: number, H: number): [number, number, number, number] {
    if (W <= H) return [0, 90, 0, H * 0.6];
    return this.long ? [0, 46, 0, H * 0.31 + 98] : [0, 44, W * 0.64, 96];
  }
  private finish(): void {
    const bad = safeSkin(this.skin).hit[0];
    if (bad) {
      this.see(bad);
      this.d.say(refuse(surfaceOk(this.list)), 'bad');
      sfx.bump();
      return;
    }
    const custo = this.custo();
    if (custo > this.d.s.money) {
      this.d.say(t('ouro.noMoney', 'Falta dinheiro. Faça mais um frete!'), 'bad');
      sfx.bump();
      return;
    }
    this.close();
  }
  /** cada adesivo a mais do que já tinha é pago ao sair */
  private antes = -1;
  private pago = -1;
  private custo(): number {
    const n = Object.values(this.skin.s).reduce((q, l) => q + (l?.length ?? 0), 0);
    if (this.antes < 0) this.antes = n;
    return Math.max(0, n - this.antes) * PRECO_ADESIVO;
  }
  /** o preço aparece no botão enquanto monta */
  private etiqueta(): void {
    const c = this.custo();
    if (c === this.pago) return;
    this.pago = c;
    this.el.querySelector('.sk-ok')!.textContent = c ? `${t('ouro.sk.done', 'Pronto')} · R$ ${c.toLocaleString('pt-BR')}` : t('ouro.sk.done', 'Pronto');
  }
  close(): void {
    if (this.closed) return;
    this.closed = true;
    for (const s of SURFS) if (!this.skin.s[s]?.length) delete this.skin.s[s];
    // só abriu e saiu: nada muda
    const blank = !this.was && !Object.keys(this.skin.s).length;
    const code = blank ? '' : writeSkin(safeSkin(this.skin).skin);
    this.root?.classList.remove('sk-on', 'sk-long');
    document.documentElement.classList.remove('sk-edit');
    this.el.remove();
    if (code !== this.was) {
      const s = this.d.s;
      s.look = s.fleet[s.cur].look = { ...s.look, skin: code };
      s.money -= Math.min(s.money, this.custo());
      this.d.sync();
    }
    this.truck.root.visible = true;
    if (this.cart) {
      this.cart.k.dispose();
      this.cart.root.removeFromParent();
      this.cart.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      this.cart = null;
    }
    this.truck.apply(this.d.s.look);
    this.truck.paint.grime(mine(this.d.s).dirt ?? 0);
    this.d.garage.dirty();
    this.onClose();
  }
}
const last = (L: Layer[], f: (l: Layer) => boolean): number => {
  let i = L.length - 1;
  while (i >= 0 && !f(L[i])) i--;
  return i;
};
/** caixa em pé que cobre a peça girada */
const wide = (b: Box): Box => {
  const [c, s] = [Math.abs(Math.cos(b.r)), Math.abs(Math.sin(b.r))];
  return { ...b, w: b.w * c + b.h * s, h: b.w * s + b.h * c };
};
const isFull = (l: Layer): boolean => l.k === 'tex' || l.k === 'deg';
const refuse = (v: Verdict): string => (v === 'pii' ? t('ouro.sk.pii', 'Nada de telefone, link ou rede social no caminhão.') : t('ouro.sk.bad', 'Essa palavra não pode ir para a estrada. Tente outra!'));
const kindName = (k: Kind): string => ({ txt: t('ouro.sk.text', 'Texto'), emo: t('ouro.sk.emo', 'Emoji'), adv: t('ouro.sk.adv', 'Adesivo'), fig: t('ouro.sk.fig', 'Forma'), fx: t('ouro.sk.fx', 'Faixa'), deg: t('ouro.sk.bg', 'Fundo'), tex: t('ouro.sk.bg', 'Fundo') })[k];
/** maior tamanho que cabe em `mw` da largura e `mh` da altura */
function fit(l: Layer, ratio: number, mw: number, mh: number): Layer {
  const b = box({ ...l, s: toSize(1) }, ratio * 100, 100);
  return { ...l, s: toSize(Math.max(0.06, Math.min(mh, (mw * ratio * 100) / b.w) * 0.985)) };
}
