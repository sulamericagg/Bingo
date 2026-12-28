/* ============================================================
 *  VÔLEI BLOOP — HUD: placar, câmera, botões grandes, medidor do saque, dicas, replay e painéis.
 * ============================================================ */
import { bindButton, type BoundButton, getControlPrefs, onControlPrefs } from '../../ui/touch';
import { t } from '../../i18n';
import { ic } from './icons';
import type { VInput } from './input';
import type { ServeKind } from './sim/match';

export const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export interface HudTeam {
  name: string;
  color: string;
}
export type ActMode = 'bump' | 'spike' | 'serve';
export class Hud {
  readonly el: HTMLDivElement;
  readonly layer: HTMLDivElement;
  overlay: HTMLDivElement | null = null;
  private q = <T extends HTMLElement>(s: string): T => this.el.querySelector(s) as T;
  private act: HTMLElement;
  private btns: Record<'set' | 'block' | 'dive' | 'jump', HTMLElement>;
  private kinds: HTMLElement;
  private pow: HTMLElement;
  private hintEl: HTMLElement;
  private hintKey = '';
  private msgEl: HTMLElement;
  private bigEl: HTMLElement;
  private mode: ActMode | '' = '';
  private bound: BoundButton[] = [];
  private offPrefs: () => void;
  private chip: HTMLElement | null = null;
  private kind: ServeKind | '' = '';
  private lastK = -1;
  onPause: () => void = () => {};
  onCam: () => void = () => {};
  onKind: (k: 1 | 2 | 3) => void = () => {};
  constructor(
    root: HTMLElement,
    teams: [HudTeam, HudTeam],
    o: { jump: boolean; sets: number; to: number; drill?: boolean },
  ) {
    const el = (this.el = document.createElement('div'));
    el.className = 'vb-hud';
    const tm = (i: 0 | 1) => `<div class="vb-t" data-t="${i}" style="--c:${teams[i].color}">${i ? `<b>0</b><span>${esc(teams[i].name)}</span><i></i>` : `<i></i><span>${esc(teams[i].name)}</span><b>0</b>`}</div>`;
    el.innerHTML = `<div class="vb-layer"></div>
      <button class="vb-ib p" data-a="pause" aria-label="${esc(t('volei.pause', 'Pausa'))}">${ic('pause', 28)}</button>
      <button class="vb-ib c" data-a="cam" aria-label="${esc(t('volei.cam', 'Câmera'))}">${ic('cam', 30)}</button>
      ${o.drill ? '<div class="vb-score vb-ds"></div>' : `<div class="vb-score">${tm(0)}<div class="vb-mid"><span></span><u></u></div>${tm(1)}</div>`}
      <div class="vb-msg"></div><div class="vb-big"></div>
      <button class="vb-btn vb-act"></button>
      <button class="vb-btn vb-set">${ic('set', 40)}<span>${esc(t('volei.b.set', 'Levantar'))}</span></button>
      <button class="vb-btn vb-blk">${ic('block', 40)}<span>${esc(t('volei.b.block', 'Bloqueio'))}</span></button>
      <button class="vb-btn vb-div">${ic('dive', 40)}<span>${esc(t('volei.b.dive', 'Peixinho'))}</span></button>
      <button class="vb-btn vb-jmp" ${o.jump ? '' : 'hidden'}>${ic('jump', 40)}<span>${esc(t('volei.b.jump', 'Pular'))}</span></button>
      <div class="vb-kinds" hidden>
        <button data-k="3">${ic('jserve', 28)}${esc(t('volei.s.jump', 'Viagem'))}</button>
        <button data-k="2">${ic('over', 28)}${esc(t('volei.s.over', 'Por cima'))}</button>
        <button data-k="1">${ic('under', 28)}${esc(t('volei.s.under', 'Por baixo'))}</button>
      </div>
      <div class="vb-pow" hidden><i></i><b></b></div>
      <div class="vb-hint" hidden></div>`;
    root.appendChild(el);
    this.layer = this.q('.vb-layer');
    this.act = this.q('.vb-act');
    this.btns = { set: this.q('.vb-set'), block: this.q('.vb-blk'), dive: this.q('.vb-div'), jump: this.q('.vb-jmp') };
    this.kinds = this.q('.vb-kinds');
    this.pow = this.q('.vb-pow');
    this.hintEl = this.q('.vb-hint');
    this.msgEl = this.q('.vb-msg');
    this.bigEl = this.q('.vb-big');
    this.bound.push(bindButton(this.q('[data-a=pause]'), { onPress: () => this.onPause() }), bindButton(this.q('[data-a=cam]'), { onPress: () => this.onCam() }));
    this.kinds.querySelectorAll<HTMLElement>('[data-k]').forEach((b) => this.bound.push(bindButton(b, { onPress: () => this.onKind(+b.dataset.k! as 1 | 2 | 3) })));
    const lefty = () => el.classList.toggle('vb-lefty', !!getControlPrefs().lefty);
    lefty();
    this.offPrefs = onControlPrefs(lefty);
    this.setAct('bump');
    const mid = el.querySelector('.vb-mid span');
    if (mid) mid.textContent = t('volei.to', 'até {n}', { n: o.to });
    this.sets([0, 0], o.sets);
  }
  bind(inp: VInput): void {
    inp.bind(this.act, 'act');
    inp.bind(this.btns.set, 'set');
    inp.bind(this.btns.block, 'block');
    inp.bind(this.btns.dive, 'dive');
    inp.bind(this.btns.jump, 'jump');
  }
  score(s: [number, number], srv: number): void {
    this.el.querySelectorAll<HTMLElement>('.vb-t').forEach((e, i) => {
      const b = e.querySelector('b')!;
      const v = String(s[i]);
      if (b.textContent !== v) {
        b.textContent = v;
        b.classList.remove('hit');
        void b.offsetWidth;
        if (v !== '0') b.classList.add('hit');
      }
      e.classList.toggle('sv', srv === i);
    });
  }
  sets(s: [number, number], need: number): void {
    const u = this.el.querySelector('.vb-mid u');
    if (!u) return;
    if (need < 2) return void ((u as HTMLElement).hidden = true);
    let h = '';
    for (let i = need - 1; i >= 0; i--) h += `<em class="${i < s[0] ? 'a' : ''}"></em>`;
    for (let i = 0; i < need; i++) h += `<em class="${i < s[1] ? 'b' : ''}"></em>`;
    const cs = [...this.el.querySelectorAll<HTMLElement>('.vb-t')].map((e) => e.style.getPropertyValue('--c'));
    (u as HTMLElement).style.cssText = `--ca:${cs[0]};--cb:${cs[1]}`;
    u.innerHTML = h;
  }
  /** treino: texto no lugar do placar */
  drill(html: string): void {
    const e = this.el.querySelector('.vb-ds') as HTMLElement | null;
    if (e && e.innerHTML !== html) e.innerHTML = html;
  }
  setAct(m: ActMode): void {
    if (m === this.mode) return;
    this.mode = m;
    this.act.classList.toggle('spk', m === 'spike');
    this.act.classList.toggle('srv', m === 'serve');
    const lb = m === 'spike' ? t('volei.b.spike', 'Atacar') : m === 'serve' ? t('volei.b.serve', 'Sacar') : t('volei.b.bump', 'Passe');
    this.act.innerHTML = `${ic(m === 'spike' ? 'spike' : m === 'serve' ? 'ball' : 'bump', 60)}<span>${esc(lb)}</span>`;
  }
  /** anel do tempo em volta do botão grande (0..1) e "agora!" */
  timing(k: number, now: boolean): void {
    const v = Math.round(k * 50) / 50;
    if (v !== this.lastK) {
      this.lastK = v;
      this.act.style.setProperty('--k', String(v));
    }
    this.act.classList.toggle('now', now);
  }
  enable(o: { set: boolean; block: boolean; dive: boolean }): void {
    this.btns.set.classList.toggle('off', !o.set);
    this.btns.block.classList.toggle('off', !o.block);
    this.btns.dive.classList.toggle('off', !o.dive);
  }
  serve(on: boolean, kind: ServeKind, pow: number, holding: boolean): void {
    if (this.kinds.hidden === on) {
      this.kinds.hidden = !on;
      this.btns.set.hidden = this.btns.block.hidden = this.btns.dive.hidden = on;
    }
    if (on && kind !== this.kind) {
      this.kind = kind;
      const n = kind === 'under' ? '1' : kind === 'over' ? '2' : '3';
      this.kinds.querySelectorAll<HTMLElement>('[data-k]').forEach((b) => b.classList.toggle('sel', b.dataset.k === n));
    }
    if (this.pow.hidden === holding) this.pow.hidden = !holding;
    if (holding) this.pow.style.setProperty('--k', pow.toFixed(3));
  }
  hint(key: string, icon = 'whistle', text = ''): void {
    if (key === this.hintKey) return;
    this.hintKey = key;
    this.hintEl.hidden = !key;
    if (key) this.hintEl.innerHTML = `${ic(icon, 30)}<div>${esc(text)}</div>`;
  }
  msg(text: string, icon: string, tone: '' | 'g' | 'b' = ''): void {
    const m = this.msgEl;
    m.className = 'vb-msg ' + tone;
    m.innerHTML = `${ic(icon, 28)}${esc(text)}`;
    void m.offsetWidth;
    m.classList.add('on');
  }
  big(text: string, sub = '', color = '#fff'): void {
    const b = this.bigEl;
    b.classList.remove('on');
    b.style.color = color;
    b.innerHTML = `${esc(text)}${sub ? `<small>${esc(sub)}</small>` : ''}`;
    void b.offsetWidth;
    b.classList.add('on');
  }
  /** "Ver o replay?" por alguns segundos */
  askReplay(fn: () => void): void {
    this.noChip();
    const c = document.createElement('button');
    c.className = 'vb-chip';
    c.innerHTML = `${ic('replay', 32)}${esc(t('volei.replayQ', 'Ver o replay'))}`;
    c.addEventListener('click', () => {
      this.noChip();
      fn();
    });
    this.el.appendChild(c);
    this.chip = c;
  }
  noChip(): void {
    this.chip?.remove();
    this.chip = null;
  }
  private rep: HTMLElement[] = [];
  replay(on: boolean, skip?: () => void): void {
    this.el.classList.toggle('vb-replay', on);
    for (const r of this.rep) r.remove();
    this.rep = [];
    if (!on) return;
    this.noChip();
    const a = document.createElement('div');
    a.className = 'vb-rep';
    a.innerHTML = `${ic('replay', 30)}Replay`;
    const b = document.createElement('button');
    b.className = 'vb-skip';
    b.innerHTML = `${ic('close', 26)}${esc(t('volei.skip', 'Pular'))}`;
    b.addEventListener('click', () => skip?.());
    this.el.append(a, b);
    this.rep = [a, b];
  }
  panel(html: string): HTMLDivElement {
    this.closePanel();
    const o = document.createElement('div');
    o.className = 'vb-ov vb-panel';
    o.setAttribute('data-touch-ignore', '');
    o.innerHTML = `<div class="vb-card">${html}</div>`;
    this.el.appendChild(o);
    this.el.classList.add('vb-modal');
    this.overlay = o;
    return o;
  }
  closePanel(): void {
    this.overlay?.remove();
    this.overlay = null;
    this.el.classList.remove('vb-modal');
  }
  dispose(): void {
    for (const b of this.bound) b.destroy();
    this.offPrefs();
    this.el.remove();
  }
}
