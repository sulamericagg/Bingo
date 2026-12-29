/* ============================================================
 *  BLOOP PINK — caixa (atendimento manual), o momento mais gostoso da loja:
 *  1) os itens estão na esteira 3D: tocar passa o da frente no leitor (luz, bip, sacola);
 *  2) CARTÃO: arrastar até a maquininha (o velho passa na fenda);  PIX: levar o celular ao QR;
 *  3) DINHEIRO: a nota do cliente vai para a gaveta; você toca nas notas/moedas da gaveta
 *     e elas VOAM e EMPILHAM no balcão; quando o balcão = troco, ENTREGAR.
 *     A gaveta é de verdade (conta quantas tem): às vezes falta troco → "Tem trocado?".
 *  Cartão e Pix caem na conta do banco; dinheiro vivo fica no caixa.
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../i18n';
import { gameFont } from '../../i18n/font';
import { themed } from './brand';
import { sfx } from '../../audio';
import { money, type Product } from './catalog';
import { ic } from './icons';
import { addTo, customerNote, DENOMS, isCoin, makeChange, type Drawer } from './money';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const fmtC = (c: number) => money(c / 100);
const lab = (c: number) => (c >= 100 ? String(c / 100) : (c / 100).toFixed(2).replace('0.', ','));

export type PayKind = 'card' | 'cash' | 'pix';
export interface CheckoutResult {
  wrongChange: number;
  secs: number;
  pay: PayKind;
  /** pediu trocado / sem troco */
  noChange?: boolean;
}
export interface CheckoutJob {
  items: { p: Product; price: number }[];
  pay: PayKind;
  /** leitor automático (caixa com leitor) */
  auto: boolean;
  /** gaveta do caixa (mexe nela de verdade) */
  drawer: Drawer;
  onScan?(n: number): void;
  /** mudou de etapa (card, pix, cash): a câmera acompanha */
  onStage?: (st: string, info: { old: boolean; notes: number[] }) => void;
  /** pegou (ou soltou) o cartão/celular da mão do cliente */
  onGrab?: (on: boolean) => void;
  /** pagamento aprovado ou troco certo */
  onPaid?: () => void;
  onDone(r: CheckoutResult): void;
  onCancel(): void;
}

export class CheckoutUI {
  readonly el: HTMLDivElement;
  private scanned = 0;
  /** peças tiradas da gaveta (no balcão) */
  private given: number[] = [];
  private paid: number[] = [];
  private stage: 'scan' | 'pay' = 'scan';
  private t0 = performance.now();
  private wrong = 0;
  private timer = 0;
  private total: number;
  private pay: PayKind;
  private askedChange = false;
  private noChange = false;
  private cardStep = 0;
  /** cartão de tarja: passa na fenda em vez de aproximar */
  private oldCard = Math.random() < 0.4;
  private drag: { x: number; y: number; id: number; moved: number } | null = null;
  constructor(
    parent: HTMLElement,
    private job: CheckoutJob,
  ) {
    this.total = Math.round(job.items.reduce((a, b) => a + b.price, 0) * 100);
    this.pay = job.pay;
    const d = document.createElement('div');
    d.className = 'pk-ck';
    parent.appendChild(d);
    this.el = d;
    d.addEventListener('pointerdown', (e) => e.stopPropagation());
    if (this.pay === 'cash') this.paid = customerNote(this.total);
    this.render();
    if (job.auto) this.autoScan();
  }
  /** onde está a mão do cliente (0..1 da tela): o cartão sai dela */
  handAt(x: number, y: number): void {
    const p = this.el.querySelector<HTMLElement>('.pos2');
    if (!p || this.drag) return;
    const W = this.el.clientWidth;
    const H = this.el.clientHeight;
    const hx = Math.round(x * W);
    const hy = Math.round(y * H);
    const g = p.querySelector<HTMLElement>('.goal')!;
    const gx = g.offsetLeft + g.offsetWidth / 2;
    const gy = g.offsetTop + g.offsetHeight / 2;
    p.style.setProperty('--hx', hx + 'px');
    p.style.setProperty('--hy', hy + 'px');
    p.style.setProperty('--ax', Math.round(hx + (gx - hx) * 0.45) + 'px');
    p.style.setProperty('--ay', Math.round(hy + (gy - hy) * 0.45) + 'px');
    p.style.setProperty('--ar', Math.atan2(gy - hy, gx - hx).toFixed(2) + 'rad');
  }
  /** itens que já passaram no leitor (a esteira 3D acompanha) */
  get done(): number {
    return this.scanned;
  }
  /** gaveta aberta: está no troco */
  get drawerOpen(): boolean {
    return this.stage === 'pay' && this.pay === 'cash';
  }
  private get paidSum(): number {
    return this.paid.reduce((a, b) => a + b, 0);
  }
  private get change(): number {
    return this.paidSum - this.total;
  }
  private get givenSum(): number {
    return this.given.reduce((a, b) => a + b, 0);
  }
  private autoScan(): void {
    const step = () => {
      if (this.stage !== 'scan') return;
      this.scanOne();
      if (this.stage === 'scan') this.timer = window.setTimeout(step, 260);
    };
    this.timer = window.setTimeout(step, 300);
  }
  private scanOne(): void {
    if (this.scanned >= this.job.items.length) return;
    this.scanned++;
    window.setTimeout(() => sfx.play('beep'), 170);
    this.job.onScan?.(this.scanned);
    if (this.scanned >= this.job.items.length) {
      this.stage = 'pay';
      if (this.pay === 'cash') {
        // a nota do cliente entra na gaveta
        sfx.play('drawer');
        for (const n of this.paid) addTo(this.job.drawer, n);
      }
    }
    this.render();
  }
  private money1(c: number, cls = ''): string {
    return isCoin(c) ? `<i class="cn c${c} ${cls}">${lab(c)}</i>` : `<i class="bill b${c} ${cls}">${lab(c)}</i>`;
  }
  private render(): void {
    const j = this.job;
    let body = '';
    const n = j.items.length;
    if (this.stage === 'scan')
      // a tela inteira é o balcão: tocar passa o produto da frente
      body = `<div class="tap${j.auto ? '' : ' go1'}" role="button" aria-label="${esc(t('pink.ck.scan', 'Toque nos produtos para passar'))}">${j.auto || this.scanned ? '' : `<span class="go">${ic('hand', 40)}</span>`}</div>`;
    else if (this.pay === 'card' || this.pay === 'pix') {
      const pix = this.pay === 'pix';
      const swipe = !pix && this.oldCard;
      const phone = `<div class="phone"><i></i><b>${ic('pix', 26)}</b></div>`;
      const card = `<div class="ccard${swipe ? ' old' : ''}"><i></i><u></u></div>`;
      body = `<div class="pos2${swipe ? ' swipe' : ''}"><div class="mv" data-a="card" role="button" aria-label="${esc(pix ? t('pink.ck.pix', 'Mostrar o QR do Pix') : t('pink.ck.tap', 'Aproximar o cartão'))}">${pix ? phone : card}</div><span class="arr">${ic('right', 34)}</span>
        ${pix ? `<div class="qr goal ${this.cardStep ? 'ok' : ''}">${this.cardStep ? ic('check', 44) : qrSvg(this.total)}</div>` : `<div class="mach goal ${this.cardStep ? 'ok' : ''}"><div class="scr">${this.cardStep ? ic('check', 30) : `<b>${esc(fmtC(this.total))}</b>`}</div><div class="keys">${'<i></i>'.repeat(9)}</div>${swipe ? '<span class="slot"></span>' : ''}</div>`}</div>`;
    }
    else {
      const ch = this.change;
      const g = this.givenSum;
      const ok = g === ch;
      const can = !!makeChange(j.drawer, ch - g) || ok;
      // pilhas por valor: moedas sobem em torre, notas fazem leque
      const piles = new Map<number, number>();
      for (const c of this.given) piles.set(c, (piles.get(c) ?? 0) + 1);
      const lastC = this.given[this.given.length - 1];
      const stack = [...piles.entries()]
        .sort((a, b) => b[0] - a[0])
        .map(([c, n]) => `<span class="pile${isCoin(c) ? ' coins' : ''}">${Array.from({ length: n }, (_, i) => this.money1(c, i === n - 1 && c === lastC ? 'last' : '').replace('<i ', `<i style="--k:${i}" `)).join('')}</span>`)
        .join('');
      body = `<div class="cpan"><div class="cash">
        <div class="cl"><div class="lbl">${esc(t('pink.ck.paid', 'Recebido'))}<span class="rcv">${this.paid.map((c) => this.money1(c)).join('')}</span></div><div class="lbl">${esc(t('pink.ck.change', 'Troco'))} <b class="big">${esc(fmtC(ch))}</b></div></div>
        <div class="counter ${g > ch ? 'bad' : ok ? 'ok' : ''}"><div class="stk">${stack}</div><b>${esc(fmtC(g))}</b></div>
        <div class="acts"><button class="pk-b w" data-a="undo" aria-label="${esc(t('pink.ck.undo', 'Devolver'))}">${ic('rotate', 22)}</button>
          <button class="pk-b g" data-a="give" ${g > 0 || ch === 0 ? '' : 'disabled'}>${ic('check', 24)}${esc(t('pink.ck.give', 'Entregar'))}</button></div></div>
        <div class="drawer">${DENOMS.map((c) => {
          const n = j.drawer[c] ?? 0;
          return `<button class="tray${n ? '' : ' empty'}" data-m="${c}" aria-label="${esc(fmtC(c))}">${this.money1(c)}<small>${n}</small></button>`;
        }).join('')}${!can && !this.askedChange ? `<button class="pk-b o nochg" data-a="ask">${ic('question', 22)}${esc(t('pink.ck.ask', 'Sem troco! Tem trocado?'))}</button>` : ''}</div></div>`;
    }
    const soFar = j.items.slice(0, this.scanned).reduce((a, b) => a + b.price, 0);
    const st = this.stage === 'scan' ? 'scan' : this.pay;
    if (this.el.dataset.st !== st) {
      this.el.dataset.st = st;
      if (st !== 'scan') j.onStage?.(st, { old: this.oldCard, notes: this.paid });
    }
    this.el.innerHTML = `<div class="hd">${ic(this.stage === 'scan' ? 'cart' : this.pay === 'cash' ? 'cash' : this.pay, 24)}${this.stage === 'scan' ? `<small>${this.scanned}/${n}</small>` : ''}<span class="tot">${esc(money(soFar))}</span>
      <button class="h3-b sm red" data-a="x" aria-label="${esc(t('pink.cancel', 'Cancelar'))}">${ic('close', 24)}</button></div>${body}`;
    this.bind();
  }
  private bind(): void {
    const j = this.job;
    this.el.querySelectorAll<HTMLElement>('.go1').forEach((e) =>
      e.addEventListener('click', () => {
        if (this.stage === 'scan' && !j.auto) this.scanOne();
      }),
    );
    this.el.querySelector('[data-a=x]')?.addEventListener('click', () => this.cancel());
    const mv = this.el.querySelector<HTMLElement>('.mv');
    mv?.addEventListener('pointerdown', (e) => {
      this.drag = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: 0 };
      try {
        mv.setPointerCapture(e.pointerId);
      } catch {
        /* sem captura: segue pelo movimento */
      }
      mv.classList.add('on');
      j.onGrab?.(true);
    });
    mv?.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d || d.id !== e.pointerId || this.cardStep) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      d.moved = Math.max(d.moved, Math.hypot(dx, dy));
      mv.style.transform = `translate(${dx}px,${dy}px)`;
      const g = this.el.querySelector('.goal')!.getBoundingClientRect();
      const m = mv.getBoundingClientRect();
      const cx = m.left + m.width / 2;
      const cy = m.top + m.height / 2;
      // aproximar: chegou em cima; tarja: atravessou a fenda
      if (cy > g.top - 40 && cy < g.bottom + 40 && cx > (this.oldCard && this.pay === 'card' ? g.right - 14 : g.left + 6)) this.approve();
    });
    const up = () => {
      const d = this.drag;
      this.drag = null;
      mv?.classList.remove('on');
      if (!d || d.moved < 12 || this.cardStep || !mv) return;
      // soltou no caminho: volta para a mão do cliente
      mv.classList.add('bk');
      mv.animate([{ transform: mv.style.transform }, { transform: 'none' }], { duration: 220, easing: 'ease-out' }).onfinish = () => {
        mv.classList.remove('bk');
        if (!this.drag && !this.cardStep) j.onGrab?.(false);
      };
      mv.style.transform = '';
    };
    mv?.addEventListener('pointerup', up);
    mv?.addEventListener('pointercancel', up);
    // só tocar também vale: o cartão vai sozinho
    mv?.addEventListener('click', () => {
      if (this.cardStep || mv.style.transform) return;
      const g = this.el.querySelector('.goal')!.getBoundingClientRect();
      const m = mv.getBoundingClientRect();
      const dx = g.left + g.width * (this.oldCard && this.pay === 'card' ? 1.1 : 0.5) - m.left - m.width / 2;
      const dy = g.top + g.height / 2 - m.top - m.height / 2;
      mv.classList.add('bk');
      j.onGrab?.(true);
      mv.animate([{ transform: 'none' }, { transform: `translate(${dx}px,${dy}px)` }], { duration: 380, easing: 'ease-in-out', fill: 'forwards' });
      window.setTimeout(() => this.approve(), 360);
    });
    this.el.querySelectorAll<HTMLElement>('[data-m]').forEach((b) =>
      b.addEventListener('click', () => {
        const c = +b.dataset.m!;
        if (!(j.drawer[c] > 0)) {
          sfx.play('wrong');
          b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }], { duration: 200 });
          return;
        }
        j.drawer[c]--;
        this.given.push(c);
        sfx.play(isCoin(c) ? 'coinDrop' : 'note', { rate: 0.9 + Math.min(0.6, this.given.length * 0.05) });
        const from = b.getBoundingClientRect();
        this.render();
        this.fly(from);
      }),
    );
    this.el.querySelector('[data-a=undo]')?.addEventListener('click', () => {
      const c = this.given.pop();
      if (c === undefined) return;
      addTo(j.drawer, c);
      sfx.play('tap');
      this.render();
    });
    this.el.querySelector('[data-a=ask]')?.addEventListener('click', () => this.askSmall());
    this.el.querySelector('[data-a=give]')?.addEventListener('click', () => {
      if (this.givenSum === this.change) {
        j.onPaid?.();
        this.finish();
      }
      else {
        this.wrong++;
        sfx.play('wrong');
        const cnt = this.el.querySelector('.counter') as HTMLElement | null;
        cnt?.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }], { duration: 260 });
      }
    });
  }
  /** maquininha aprovou / QR lido */
  private approve(): void {
    if (this.cardStep || this.stage !== 'pay') return;
    this.cardStep = 1;
    this.drag = null;
    sfx.play(this.pay === 'pix' ? 'sparkle' : 'card');
    this.render();
    // aprovado: o cartão volta para a mão
    this.job.onGrab?.(false);
    this.job.onPaid?.();
    this.timer = window.setTimeout(() => this.finish(), 750);
  }
  /** a peça voa da gaveta e cai no topo da pilha do balcão */
  private fly(from: DOMRect): void {
    const last = this.el.querySelector('.stk i.last') as HTMLElement | null;
    if (!last) return;
    const to = last.getBoundingClientRect();
    last.animate(
      [
        { transform: `translate(${from.left - to.left}px,${from.top - to.top}px) scale(1.25) rotate(-20deg)`, offset: 0 },
        { transform: `translate(${(from.left - to.left) * 0.4}px,${(from.top - to.top) * 0.4 - 50}px) scale(1.2) rotate(10deg)`, offset: 0.55 },
        { transform: 'translate(0,0) scale(1) rotate(0)', offset: 1 },
      ],
      { duration: 330, easing: 'cubic-bezier(.3,.7,.4,1)' },
    );
  }
  /** "tem trocado?": às vezes o cliente acha moedinhas, às vezes passa no cartão */
  private askSmall(): void {
    this.askedChange = true;
    this.noChange = true;
    // devolve o que estava no balcão
    for (const c of this.given) addTo(this.job.drawer, c);
    this.given = [];
    const r = Math.random();
    if (r < 0.5) {
      // dá certinho: a nota volta para ele e ele paga trocado
      for (const n of this.paid) this.job.drawer[n] = Math.max(0, (this.job.drawer[n] ?? 0) - 1);
      const exact: number[] = [];
      let rem = this.total;
      for (const k of DENOMS) while (rem >= k) (rem -= k), exact.push(k);
      this.paid = exact;
      for (const n of this.paid) addTo(this.job.drawer, n);
      sfx.play('coinDrop');
    } else {
      for (const n of this.paid) this.job.drawer[n] = Math.max(0, (this.job.drawer[n] ?? 0) - 1);
      this.paid = [];
      this.pay = r < 0.8 ? 'card' : 'pix';
      sfx.play('tap');
    }
    this.render();
  }
  private finish(): void {
    clearTimeout(this.timer);
    sfx.play('cash');
    this.el.remove();
    this.job.onDone({ wrongChange: this.wrong, secs: (performance.now() - this.t0) / 1000, pay: this.pay, noChange: this.noChange });
  }
  cancel(): void {
    clearTimeout(this.timer);
    // desfaz o que mexeu na gaveta
    for (const c of this.given) addTo(this.job.drawer, c);
    if (this.stage === 'pay' && this.pay === 'cash') for (const n of this.paid) this.job.drawer[n] = Math.max(0, (this.job.drawer[n] ?? 0) - 1);
    this.el.remove();
    this.job.onCancel();
  }
  /** testes: completa tudo */
  autoComplete(): void {
    while (this.stage === 'scan') this.scanOne();
    if (this.pay === 'cash') {
      const ch = makeChange(this.job.drawer, this.change);
      if (ch) {
        for (const c of ch) this.job.drawer[c]--;
        this.given = ch;
      } else this.pay = 'card';
    }
    this.finish();
  }
  /** testes: tira peças da gaveta (como tocar) */
  tapMoney(c: number): void {
    const b = this.el.querySelector(`[data-m="${c}"]`) as HTMLElement | null;
    b?.click();
  }
}

/** QR "de mentirinha" (desenho estável a partir do valor) */
function qrSvg(seed: number): string {
  let s = seed * 9301 + 49297;
  const R = () => ((s = (s * 16807) % 2147483647), s / 2147483647);
  let r = '';
  const N = 15;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const fin = (x < 4 && y < 4) || (x > N - 5 && y < 4) || (x < 4 && y > N - 5);
      if (fin) continue;
      if (R() < 0.48) r += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
    }
  const finder = (x: number, y: number) => `<rect x="${x}" y="${y}" width="3.4" height="3.4" fill="none" stroke="#111" stroke-width=".8"/><rect x="${x + 1}" y="${y + 1}" width="1.4" height="1.4"/>`;
  return `<svg viewBox="-1 -1 ${N + 2} ${N + 2}" width="92" height="92"><rect x="-1" y="-1" width="${N + 2}" height="${N + 2}" fill="#fff"/><g fill="#111">${r}${finder(0, 0)}${finder(N - 3.4, 0)}${finder(0, N - 3.4)}</g></svg>`;
}

/** tela da registradora viva: itens passados e total, reta e colada na carcaça */
export class PosTela {
  readonly mesh: THREE.Mesh;
  private cv = document.createElement('canvas');
  private tex: THREE.CanvasTexture;
  constructor() {
    this.cv.width = 768;
    this.cv.height = 492;
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 8;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.186), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }));
    this.mesh.rotation.set(0.22, Math.PI, 0);
    // 5 mm à frente da tela do móvel (colado nela, as duas imagens se misturam)
    this.mesh.position.set(-0.52, 1.31 + 0.0045, -0.0502);
  }
  /** só o total, grande: é o que dá para ler no monitor de verdade */
  draw(items: { p: Product; price: number }[], done: number): void {
    const x = this.cv.getContext('2d')!;
    const W = this.cv.width;
    const H = this.cv.height;
    x.fillStyle = '#0c1217';
    x.fillRect(0, 0, W, H);
    x.fillStyle = themed('#a3275f');
    x.fillRect(0, 0, W, 116);
    x.textBaseline = 'middle';
    x.textAlign = 'left';
    x.fillStyle = '#fff';
    x.font = gameFont(800, 76);
    x.fillText(t('pink.ck.total', 'Total'), 34, 62);
    x.textAlign = 'right';
    x.fillText(`${done}/${items.length}`, W - 34, 62);
    const v = money(items.slice(0, done).reduce((a, b) => a + b.price, 0));
    x.fillStyle = '#7dff9a';
    let z = 210;
    do x.font = gameFont(800, z);
    while (x.measureText(v).width > W - 56 && (z -= 8) > 60);
    x.textAlign = 'center';
    x.fillText(v, W / 2, 116 + (H - 116) / 2 + 8);
    this.tex.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.tex.dispose();
  }
}
