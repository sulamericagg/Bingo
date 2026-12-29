/* ============================================================
 *  BLOOP PINK — HUD (DOM), com as peças do kit src/ui/hud3d (docs/PADRAO-VISUAL.md §4).
 *  Em cima só três blocos: pausa · placa da loja (dinheiro, hora, nível; tocar abre as metas) ·
 *  plaquinha da porta com tablet e câmera. Embaixo a barra de itens; à direita USAR, CORRER,
 *  SOLTAR. Medidores e botões que não servem agora somem. O meio da tela é da mira.
 * ============================================================ */
import { t } from '../../i18n';
import { ensureHudDefs } from '../../ui/hud3d';
import { bindButton, type BoundButton } from '../../ui/touch';
import { ic } from './icons';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface HudCb {
  pause(): void;
  tablet(): void;
  toggleOpen(): void;
  use(down: boolean): void;
  act2(): void;
  run(down: boolean): void;
  drop(): void;
  rotate(): void;
  cancel(): void;
  slot(i: number): void;
  goals(): void;
}
export interface RingItem {
  id: string;
  icon: string;
  name: string;
}
export interface HotSlot {
  icon: string;
  n?: number;
  label: string;
}

interface Bub {
  el: HTMLDivElement;
  until: number;
}

export class Hud {
  readonly el: HTMLDivElement;
  readonly top: HTMLDivElement;
  private q = <T extends HTMLElement>(s: string) => this.el.querySelector(s) as T;
  private binds: BoundButton[] = [];
  private keys: Record<string, string> = {};
  private bubs = new Map<string | number, Bub>();
  private bubLayer: HTMLDivElement;
  private goalT = 0;
  private bannerT = 0;
  overlay: HTMLDivElement | null = null;
  constructor(root: HTMLElement, cb: HudCb) {
    const d = document.createElement('div');
    d.className = 'pk-hud';
    d.innerHTML = `
      <div class="pk-bubbles"></div>
      <div class="pk-flash"></div>
      <div class="pk-top">
        <button class="h3-b sm pk-pause" data-a="pause" aria-label="${esc(t('pink.pause', 'Pausa'))}">${ic('pause', 28)}</button>
        <button class="h3-cap pk-cap" data-a="goals" aria-label="${esc(t('pink.goals', 'Metas'))}">
          <span class="money">${ic('coin', 28)}<b></b></span>
          <span class="pk-day"><i class="i"></i><b class="tx"></b></span>
          <span class="pk-lvl">${ic('star', 28)}<b></b><i class="xp"><u></u></i></span>
        </button>
        <div class="pk-sp"></div>
        <div class="pk-right">
          <button class="pk-open closed" data-a="open"></button>
          <button class="h3-b sm pk-tabb" data-a="tablet" aria-label="${esc(t('pink.tablet', 'Tablet'))}">${ic('tablet', 32)}</button>
        </div>
      </div>
      <div class="pk-goal pk-pe mini"></div>
      <div class="pk-combo" hidden>${ic('combo', 22)}<span></span></div>
      <div class="pk-ret"></div>
      <div class="pk-hint h3-tag"></div>
      <div class="pk-banner h3-tag" role="status"></div>
      <div class="pk-bot">
        <div class="pk-meters">
          <button class="h3-m" data-m="beauty" aria-label="${esc(t('pink.m.beauty', 'Beleza da loja'))}" hidden>${ic('sparkle', 22)}</button>
          <button class="h3-m" data-m="clean" aria-label="${esc(t('pink.m.clean', 'Limpeza'))}" hidden>${ic('mop', 22)}</button>
          <button class="h3-m" data-m="stock" aria-label="${esc(t('pink.m.stock', 'Prateleiras cheias'))}" hidden>${ic('shelf', 22)}</button>
        </div>
        <div class="pk-hot pk-pe"></div>
      </div>
      <div class="pk-mcard" role="status" hidden></div>
      <button class="h3-b pk-btn pk-act2 green" data-a="act2" hidden></button>
      <button class="h3-b pk-btn pk-drop" data-a="drop" aria-label="${esc(t('pink.drop', 'Soltar'))}" hidden>${ic('drop', 38)}</button>
      <button class="h3-b pk-btn pk-run blue" data-a="run" aria-label="${esc(t('pink.run', 'Correr'))}">${ic('run', 40)}</button>
      <button class="h3-b big pk-btn pk-use amber" data-a="use"></button>
      <button class="h3-b pk-btn pk-rot blue" data-a="rot" aria-label="${esc(t('pink.rotate', 'Girar'))}" hidden>${ic('rotate', 38)}</button>
      <button class="h3-b pk-btn pk-cancel red" data-a="cancel" aria-label="${esc(t('pink.cancel', 'Cancelar'))}" hidden>${ic('close', 36)}</button>
      <div class="pk-fade"></div>`;
    root.appendChild(d);
    this.el = d;
    ensureHudDefs();
    root.classList.add('h3-root');
    this.top = this.q('.pk-right');
    this.bubLayer = this.q('.pk-bubbles');
    const b = (sel: string, o: Parameters<typeof bindButton>[1]) => this.binds.push(bindButton(this.q(sel), o));
    b('[data-a=pause]', { onPress: () => cb.pause() });
    b('[data-a=tablet]', { onPress: () => cb.tablet() });
    b('[data-a=open]', { onPress: () => cb.toggleOpen() });
    b('[data-a=use]', { onPress: () => cb.use(true), onRelease: () => cb.use(false) });
    b('[data-a=act2]', { onPress: () => cb.act2() });
    b('[data-a=run]', { onPress: () => cb.run(true), onRelease: () => cb.run(false) });
    b('[data-a=drop]', { onPress: () => cb.drop() });
    b('[data-a=rot]', { onPress: () => cb.rotate() });
    b('[data-a=cancel]', { onPress: () => cb.cancel() });
    b('[data-a=goals]', { onPress: () => cb.goals() });
    for (const m of ['beauty', 'clean', 'stock']) b(`[data-m=${m}]`, { onPress: () => this.meterCard(m) });
    this.q('.pk-mcard').addEventListener('pointerdown', () => this.meterCard(null));
    this.q('.pk-hot').addEventListener('pointerdown', (e) => {
      const s = (e.target as HTMLElement).closest<HTMLElement>('[data-i]');
      if (!s) return;
      e.preventDefault();
      e.stopPropagation();
      cb.slot(+s.dataset.i!);
    });
  }
  private once(k: string, v: string, f: () => void): void {
    if (this.keys[k] === v) return;
    this.keys[k] = v;
    f();
  }
  /** Bloops na loja (grupo): mais uma casa na placa; null/1 some */
  players(n: number | null): void {
    let c = this.el.querySelector('.pk-cap .pk-pl') as HTMLElement | null;
    if (!n || n < 1) {
      c?.remove();
      return;
    }
    if (!c) {
      c = document.createElement('span');
      c.className = 'pk-pl';
      this.q('.pk-lvl').after(c);
    }
    c.innerHTML = `${ic('people', 26)}<b>${n}</b>`;
    c.setAttribute('aria-label', t('pink.net.inStore', '{n} na loja', { n }));
  }
  /** conta no banco + dinheiro vivo no caixa (só aparece quando tem) */
  money(txt: string, bump = false, till = ''): void {
    this.once('money', txt + '|' + till, () => {
      const c = this.q('.pk-cap .money');
      (c.querySelector('b') as HTMLElement).textContent = txt;
      let tl = c.querySelector('.till') as HTMLElement | null;
      if (!till) tl?.remove();
      else {
        if (!tl) {
          tl = document.createElement('em');
          tl.className = 'till';
          c.appendChild(tl);
        }
        tl.innerHTML = `${ic('register', 20)}${esc(till)}`;
      }
      if (bump) {
        c.classList.remove('bump');
        void c.offsetWidth;
        c.classList.add('bump');
      }
    });
  }
  day(icon: string, txt: string, season: string): void {
    this.once('day', icon + txt + season, () => {
      const c = this.q('.pk-day');
      (c.querySelector('.i') as HTMLElement).innerHTML = ic(icon, 26);
      (c.querySelector('.tx') as HTMLElement).innerHTML = esc(txt) + (season ? `<em class="season">${esc(season)}</em>` : '');
    });
  }
  level(lv: number, k: number): void {
    this.once('lvl', lv + ':' + Math.round(k * 50), () => {
      const c = this.q('.pk-lvl');
      (c.querySelector('b') as HTMLElement).textContent = String(lv);
      (c.querySelector('u') as HTMLElement).style.width = Math.round(k * 100) + '%';
    });
  }
  open(on: boolean, pulse: boolean): void {
    this.once('open', on + ':' + pulse, () => {
      const b = this.q('[data-a=open]');
      b.classList.toggle('closed', !on);
      b.classList.toggle('pulse', pulse);
      b.innerHTML = `<i></i><span>${esc(on ? t('pink.isOpen', 'Aberta') : t('pink.isClosed', 'Fechada'))}</span>`;
      b.setAttribute('aria-label', on ? t('pink.closeShop', 'Fechar loja') : t('pink.openShop', 'Abrir loja'));
    });
  }
  hint(icon: string, txt: string): void {
    this.once('hint', icon + txt, () => {
      this.q('.pk-hint').innerHTML = txt ? `${icon ? ic(icon, 18) : ''}${esc(txt)}` : '';
    });
    this.q('.pk-ret').classList.toggle('on', !!txt);
  }
  use(icon: string, label: string, on: boolean): void {
    this.once('use', icon + label + on, () => {
      const b = this.q('[data-a=use]');
      b.innerHTML = `${ic(icon || 'hand', 54)}${on && label ? `<small>${esc(label)}</small>` : ''}`;
      // sem nada para fazer agora: o botão descansa (sem rótulo, quase apagado)
      b.classList.toggle('off', !on);
      b.setAttribute('aria-label', label || t('pink.use', 'Usar'));
    });
  }
  act2(icon: string | null, label = ''): void {
    this.once('act2', (icon ?? '') + label, () => {
      const b = this.q('[data-a=act2]');
      b.hidden = !icon;
      if (icon) {
        b.innerHTML = `${ic(icon, 38)}<small>${esc(label)}</small>`;
        b.setAttribute('aria-label', label);
      }
    });
  }
  run(on: boolean): void {
    this.q('[data-a=run]').classList.toggle('on', on);
  }
  carrying(on: boolean): void {
    this.once('carry', String(on), () => {
      this.q('[data-a=drop]').hidden = !on;
      this.el.classList.toggle('cr', on);
    });
  }
  /** botões redondos em volta do dedo (segurar num móvel); devolve como fechar */
  ring(x: number, y: number, title: string, items: RingItem[], pick: (id: string) => void): () => void {
    const b = this.el.getBoundingClientRect();
    const d = document.createElement('div');
    d.className = 'pk-ring';
    // rótulos nunca se encostam: o passo cabe na tela e o texto quebra dentro dele
    const step = Math.min(108, (b.width - 24) / items.length);
    const W = items.length * step;
    const cx = Math.max(W / 2 + 12, Math.min(b.width - W / 2 - 12, x - b.left));
    // acima do dedo; perto do topo, abaixo dele
    const up = y - b.top > 170;
    const cy = up ? y - b.top - 74 : y - b.top + 78;
    d.innerHTML = `<i class="p" style="left:${x - b.left}px;top:${y - b.top}px"></i><span class="t h3-tag" style="left:${cx}px;top:${cy + (up ? -62 : 62)}px">${esc(title)}</span>${items.map((it, i) => `<button class="h3-b sm" data-id="${it.id}" aria-label="${esc(it.name)}" style="left:${cx + (i - (items.length - 1) / 2) * step}px;top:${cy}px">${ic(it.icon, 30)}</button><span class="n" style="left:${cx + (i - (items.length - 1) / 2) * step}px;top:${cy + 29}px;max-width:${step - 22}px">${esc(it.name)}</span>`).join('')}`;
    this.el.classList.add('rg');
    const close = () => {
      d.remove();
      this.el.classList.remove('rg');
    };
    // o próprio toque que abriu ainda está na tela: só vale um toque novo
    d.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-id]')?.dataset.id;
      close();
      if (id) pick(id);
    });
    this.el.appendChild(d);
    return close;
  }
  private undoT = 0;
  /** produto jogado fora: botão de desfazer por alguns segundos */
  undo(name: string, n: number, back: () => void): void {
    this.el.querySelector('.pk-undo')?.remove();
    clearTimeout(this.undoT);
    const b = document.createElement('button');
    b.className = 'pk-undo';
    b.innerHTML = `${ic('rotate', 24)}<span><b>${esc(t('pink.undo', 'Desfazer'))}</b><small>${n}× ${esc(name)}</small></span><i></i>`;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      clearTimeout(this.undoT);
      b.remove();
      back();
    });
    this.el.appendChild(b);
    this.undoT = window.setTimeout(() => b.remove(), 9000);
  }
  /** no caixa: some tudo que não é do atendimento */
  desk(on: boolean): void {
    this.el.classList.toggle('ck', on);
  }
  build(on: boolean): void {
    this.once('build', String(on), () => {
      this.q('[data-a=rot]').hidden = !on;
      this.q('[data-a=cancel]').hidden = !on;
      this.q('[data-a=run]').hidden = on;
      if (on) this.q('[data-a=drop]').hidden = true;
      this.q('.pk-bot').style.visibility = on ? 'hidden' : '';
    });
  }
  private mt: Record<string, { v: number; at: number }> = {};
  private mcT = 0;
  private mcOn: string | null = null;
  /** o que é o medidor e como melhorar; tocar de novo (ou no cartão) fecha */
  private meterCard(m: string | null): void {
    const c = this.q('.pk-mcard');
    clearTimeout(this.mcT);
    if (!m || m === this.mcOn) {
      this.mcOn = null;
      c.hidden = true;
      return;
    }
    const I: Record<string, [string, string, string]> = {
      beauty: ['sparkle', t('pink.m.beauty', 'Beleza da loja'), t('pink.m.beautyHow', 'Pinte as paredes, troque o piso e coloque enfeites pelo tablet.')],
      clean: ['mop', t('pink.m.clean', 'Limpeza'), t('pink.m.cleanHow', 'Pegue o esfregão na barra e segure Limpar nas manchas. Saco de lixo vai na lixeira.')],
      stock: ['shelf', t('pink.m.stock', 'Prateleiras cheias'), t('pink.m.stockHow', 'Peça produtos no tablet, abra a caixa, mire na prateleira e segure Repor.')],
    };
    const [icon, name, how] = I[m];
    const v = this.mt[m]?.v ?? 0;
    this.mcOn = m;
    c.innerHTML = `${ic(icon, 30)}<div><b>${esc(name)}<span>${v}%</span></b><i><u style="width:${v}%;background:${v < 35 ? '#ff5a6e' : v < 65 ? '#ffd34a' : '#5ee08a'}"></u></i><p>${esc(how)}</p></div>`;
    c.hidden = false;
    this.mcT = window.setTimeout(() => this.meterCard(null), 6500);
  }
  /** medidores redondos: aparecem quando estão baixos ou por uns segundos quando mudam */
  meters(beauty: number, clean: number, stock: number): void {
    const now = performance.now();
    const set = (m: string, v: number) => {
      const k = Math.round(Math.max(0, Math.min(100, v)) / 5) * 5;
      const old = this.mt[m];
      if (!old) this.mt[m] = { v: k, at: -1e9 };
      else if (Math.abs(old.v - k) >= 10) this.mt[m] = { v: k, at: now };
      const vis = k < 35 || this.mcOn === m || now - this.mt[m].at < 4000;
      this.once('m' + m, k + '|' + vis, () => {
        const e = this.q(`[data-m=${m}]`);
        e.hidden = !vis;
        e.classList.toggle('low', k < 20);
        e.style.setProperty('--v', String(k / 100));
        e.style.setProperty('--c', k < 35 ? '#ff5a6e' : k < 65 ? '#ffd34a' : '#5ee08a');
      });
    };
    set('beauty', beauty);
    set('clean', clean);
    set('stock', stock);
  }
  hot(slots: HotSlot[], sel: number): void {
    this.once('hot', JSON.stringify(slots) + sel, () => {
      this.q('.pk-hot').innerHTML = slots.map((s, i) => `<div class="pk-slot${i === sel ? ' sel' : ''}" data-i="${i}" role="button" aria-label="${esc(s.label)}">${ic(s.icon, 38)}${s.n !== undefined ? `<small>${s.n}</small>` : ''}</div>`).join('');
    });
  }
  goals(html: string, show: boolean): void {
    const g = this.q('.pk-goal');
    this.once('goalsHtml', html, () => (g.innerHTML = html));
    if (show) {
      g.classList.remove('mini');
      clearTimeout(this.goalT);
      this.goalT = window.setTimeout(() => {
        g.classList.add('mini');
      }, 4200);
    }
  }
  combo(n: number): void {
    const c = this.q('.pk-combo');
    c.hidden = n < 2;
    if (n >= 2) {
      (c.querySelector('span') as HTMLElement).textContent = '×' + n;
      c.classList.remove('bump');
      void c.offsetWidth;
      c.classList.add('bump');
    }
  }
  banner(icon: string, txt: string, ms = 2200): void {
    const b = this.q('.pk-banner');
    b.innerHTML = `${ic(icon, 28)}<span>${esc(txt)}</span>`;
    b.classList.add('on');
    this.el.classList.add('ban');
    clearTimeout(this.bannerT);
    this.bannerT = window.setTimeout(() => {
      b.classList.remove('on');
      this.el.classList.remove('ban');
    }, ms);
  }
  flash(): void {
    const f = this.q('.pk-flash');
    f.classList.add('on');
    requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove('on')));
  }
  fade(on: boolean): void {
    this.q('.pk-fade').classList.toggle('on', on);
  }
  /** número/ícone voando a partir de um ponto da tela */
  float(x: number, y: number, html: string, color?: string): void {
    const e = document.createElement('div');
    e.className = 'pk-float';
    e.style.left = x + 'px';
    e.style.top = y + 'px';
    if (color) e.style.color = color;
    e.innerHTML = html;
    this.bubLayer.appendChild(e);
    window.setTimeout(() => e.remove(), 1150);
  }
  /** balão de fala preso a uma posição de tela (atualize com moveBubble) */
  bubble(key: string | number, icon: string, txt: string, kind: '' | 'good' | 'bad' = '', ms = 3000): void {
    let b = this.bubs.get(key);
    if (!b) {
      const el = document.createElement('div');
      el.className = 'pk-bub';
      this.bubLayer.appendChild(el);
      b = { el, until: 0 };
      this.bubs.set(key, b);
    }
    b.el.className = 'pk-bub ' + kind;
    b.el.innerHTML = `${ic(icon, 22)}${txt ? `<span>${esc(txt)}</span>` : ''}`;
    b.until = performance.now() + ms;
  }
  hasBubble(key: string | number): boolean {
    return this.bubs.has(key);
  }
  moveBubble(key: string | number, x: number, y: number, vis: boolean): void {
    const b = this.bubs.get(key);
    if (!b) return;
    if (performance.now() > b.until) {
      b.el.remove();
      this.bubs.delete(key);
      return;
    }
    b.el.style.display = vis ? '' : 'none';
    b.el.style.left = Math.round(x) + 'px';
    b.el.style.top = Math.round(y) + 'px';
  }
  dropBubble(key: string | number): void {
    const b = this.bubs.get(key);
    if (b) {
      b.el.remove();
      this.bubs.delete(key);
    }
  }
  bubbleKeys(): (string | number)[] {
    return [...this.bubs.keys()];
  }
  /** painel por cima (pausa, resumo...) */
  panel(html: string): HTMLDivElement {
    this.closePanel();
    const o = document.createElement('div');
    o.className = 'pk-ov';
    o.innerHTML = `<div class="pk-card">${html}</div>`;
    this.el.appendChild(o);
    this.overlay = o;
    return o;
  }
  closePanel(): void {
    this.overlay?.remove();
    this.overlay = null;
  }
  /** painel por cima (tablet, caixa, menus): esconde botões de jogo */
  modal(on: boolean): void {
    this.el.classList.toggle('modal', on);
  }
  show(on: boolean): void {
    this.el.style.visibility = on ? '' : 'hidden';
  }
  dispose(): void {
    for (const b of this.binds) b.destroy();
    this.el.remove();
  }
}
