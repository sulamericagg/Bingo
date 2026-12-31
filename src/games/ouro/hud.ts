/* OURO TRUCK — HUD deitado: volante à esquerda, pedais pequenos à direita, serviços em botões pequenos nas
 * bordas. Cada estado mostra SÓ os seus controles: um único atributo (data-st) manda em tudo. */
import { desenho } from './cambio';
import { sfx } from '../../3d/common/sfx';
import { t } from '../../i18n';
import { ensureHudDefs, H3I, type H3Icon } from '../../ui/hud3d';
import { Direcao } from './direcao';
import { bindButton, type BoundButton } from '../../ui/touch';
import { surfaceOf, type TouchClaimer } from '../../ui/touch/surface';
import { G, type Glyph } from './glyphs';
import { type Alert, dist } from './phone';

export type Stage = 'patio' | 'carga' | 'dirigir' | 'conta' | 'fim' | 'nada' | 'posto' | 'amarra';
export interface HudOn {
  pause(): void;
  cam(): void;
  photo(): void;
  card(k: 'driver' | 'cargo'): { title: string; rows: [string, string][]; face?: HTMLElement; pic?: string; bars?: [string, number][]; note?: string };
  /** foto pequena de quem dirige */
  face?(size: number): HTMLElement;
  mirror(): void;
  /** −1 ré, 0 neutro, 1 frente; false = ainda está andando, não troca */
  shift(g: -1 | 0 | 1): boolean;
  /** câmbio manual: marcha tocada no desenho */
  gate(g: number): boolean;
  hook(): void;
  hand(): void;
  cruise(k: -1 | 0 | 1): void;
  retarder(): void;
  blink(d: -1 | 1): void;
  hazard(): void;
  lamp(): void;
  wiper(): void;
  horn(on: boolean): void;
  /** chave de partida, vidro da porta, aproximação do navegador */
  key(): void;
  win(): void;
  nav(): void;
  /** o telefone do motorista, na mão */
  tel(): void;
  /** telefone: som, só tela, desligado */
  phone(): void;
  /** peça da cabine debaixo do dedo (só de dentro) e a mão que vai até ela */
  radio(): void;
  air(): void;
  act(): void;
  look(dx: number, dy: number): void;
  /** dois dedos ou roda do mouse: multiplica a distância da câmera */
  zoom(k: number): void;
  map(x: CanvasRenderingContext2D, w: number, h: number): void;
}
export interface Dash {
  kmh: number;
  limit: number;
  /** marcha engatada na caixa */
  gear: string;
  sel: -1 | 0 | 1;
  left: number;
  fuel: number;
  lamp: boolean;
  alto: boolean;
  wipe: number;
  cruise: number;
  ret: number;
  hand: boolean;
  blink: number;
  hazard: boolean;
  radio: boolean;
  air: boolean;
  key: boolean;
  win: boolean;
  mirror: number;
  cab: boolean;
  /** câmbio manual: quantas marchas tem a caixa (0 = automático) e a engatada */
  marchas: number;
  marcha: number;
  /** radar ou posto à frente (de fora da cabine aparece ao lado da régua) */
  alert: Alert | null;
  /** pode engatar ou soltar a carreta agora? null = não mostra */
  hook: 'soltar' | 'engatar' | null;
}
/** pedais chapados: uma cor só, sem contorno, sem brilho (o volante fica em direcao.ts) */
const pedal = (cls: string, aria: string, w: number, h: number, n: number) => `<button class="ot-ped ${cls}" data-touch-ignore aria-label="${aria.replace(/"/g, '&quot;')}"><svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><rect width="${w}" height="${h}" rx="7" fill="currentColor" opacity=".34"/>${Array.from({ length: n }, (_, i) => `<rect x="${w * 0.17}" y="${(h * (i + 0.72)) / (n + 0.44)}" width="${w * 0.66}" height="3.400" rx="1.700" fill="currentColor"/>`).join('')}</svg></button>`;
const bt = (cls: string, g: Glyph, aria: string, extra = '') => `<button class="ot-b ${cls}" data-touch-ignore aria-label="${aria.replace(/"/g, '&quot;')}">${G[g]}${extra}</button>`;
/** nuvem com raio, do mesmo traço dos outros avisos */
const RAIO = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M7 14.5a4.2 4.2 0 0 1-.4-8.4 5.6 5.6 0 0 1 10.7 1.3A3.6 3.6 0 0 1 17.4 14.5h-1.9l1.2-2.6h-4.3L10.900 14.5z"/><path fill="#ffd23e" d="M13 12.600l-3.600 5.400h2.500l-1.200 4.500 4.700-6.200h-2.600l1.600-3.700z"/></svg>';
export class Hud implements TouchClaimer {
  readonly priority = 1;
  readonly el = document.createElement('div');
  readonly held = { gas: false, brake: false };
  private wheel: Direcao;
  private btns: BoundButton[] = [];
  private keys = new Set<string>();
  private last: Record<string, string> = {};
  private pid = -1;
  private px = 0;
  private py = 0;
  private vidaFoi = -1;
  private vidaT = 0;
  /** condição do caminhão: 100 verde, amarelo na metade, vermelho no fim; mostra quanto a batida tirou */
  vida(dano: number): void {
    const n = Math.max(0, 100 - dano);
    const el = this.el.querySelector<HTMLElement>('.ot-vida')!;
    const em = el.querySelector('em')!;
    if (this.vidaFoi - n >= 1) {
      em.textContent = `−${Math.round(this.vidaFoi - n)}%`;
      this.vidaT = 40;
    } else if (this.vidaT > 0 && --this.vidaT === 0) em.textContent = '';
    if (this.vidaFoi < 0 || Math.abs(this.vidaFoi - n) >= 1) {
      this.vidaFoi = n;
      const u = el.querySelector('u')!;
      u.style.width = `${n}%`;
      u.style.background = `hsl(${Math.round(n * 1.2)} 75% 48%)`;
      el.querySelector('b')!.textContent = `${Math.ceil(n)}%`;
    }
  }
  constructor(
    private root: HTMLElement,
    private on: HudOn,
  ) {
    ensureHudDefs();
    this.el.className = 'ot-hud h3-root';
    this.el.innerHTML = `
      <div class="ot-col">
        <div data-in="dirigir patio" class="ot-row">${bt('ot-pause', 'pause', t('gb.paused', 'Pausa'))}${bt('ot-photo', 'photo', t('ouro.photo', 'Foto'))}<span data-in="dirigir">${bt('ot-crg', 'cargo', t('ouro.cargo', 'Carga'))}</span></div>
        <div data-in="dirigir" class="ot-row">${bt('ot-cam', 'view', t('gb.haul.cam', 'Trocar câmera'))}${bt('ot-tel', 'tel', t('ouro.telefone', 'Telefone'), '<em></em>')}${bt('ot-horn', 'horn', t('ouro.horn', 'Buzina'))}</div>
        <div data-in="dirigir" class="ot-row ot-eu"><button class="ot-drv" data-touch-ignore aria-label="${t('ouro.driver', 'Motorista')}"></button><div class="ot-corpo"></div></div>
        <div data-in="dirigir" class="ot-vida">${G.ret}<i><u></u></i><b></b><em></em></div>
      </div>
      <button class="ot-gps" data-in="dirigir" data-touch-ignore aria-label="${t('ouro.zoom', 'Aproximar o mapa')}"><canvas width="264" height="172"></canvas></button>
      <div class="ot-card" hidden></div>
      <div class="ot-rgt" data-in="dirigir">${bt('ot-mir', 'mirror', t('ouro.mirror', 'Espelho'))}
        <button class="ot-box" data-touch-ignore aria-label="${t('ouro.gear', 'Câmbio')}"><span class="ot-rnd"><i>R</i><i>N</i><i>D</i></span><b>D</b><em></em></button>
      </div>
      <div class="ot-gate" data-in="dirigir" hidden></div>
      <div class="ot-hook" data-in="dirigir" hidden>${bt('ot-hk', 'hook', t('ouro.hook', 'Engate da carreta'))}</div>
      <div class="ot-arc" data-in="dirigir">${bt('ot-cruise', 'cruise', t('gb.haul.cruise', 'Piloto automático'), '<b></b>')}${bt('ot-hand', 'hand', t('ouro.handbrake', 'Freio de mão'))}${bt('ot-ret', 'ret', t('ouro.freioMotor', 'Freio-motor'), '<em></em>')}</div>
      <div class="ot-auto" data-in="dirigir"><button class="ot-minus" data-touch-ignore aria-label="${t('ouro.slower', 'Mais devagar')}">−</button><button class="ot-plus" data-touch-ignore aria-label="${t('ouro.faster', 'Mais rápido')}">+</button></div>
      <div class="ot-peds" data-in="dirigir">${pedal('ot-brk', t('gb.brake', 'Freio'), 62, 50, 4)}${pedal('ot-gas', t('gb.gas', 'Acelerar'), 38, 104, 9)}</div>
      <div class="ot-dash" data-in="dirigir">
        <button class="ot-more" data-touch-ignore aria-label="${t('ouro.dash', 'Painel')}"><span class="ot-spd"><b>0</b><small>km/h</small></span><u class="ot-lim">80</u>${G.more}</button>
        <div class="ot-rule">${bt('ot-bl', 'left', t('ouro.leftArrow', 'Seta para a esquerda'))}${bt('ot-wip', 'wiper', t('ouro.wiper', 'Limpador'))}${bt('ot-haz x', 'hazard', t('ouro.hazard', 'Pisca-alerta'))}
          <u class="ot-fuel x">${G.fuel}<i><s></s></i></u>
          ${bt('ot-rad x', 'music', t('ouro.radio', 'Música'))}${bt('ot-air x', 'air', t('ouro.air', 'Ar no vidro'))}${bt('ot-key x', 'key', t('ouro.key', 'Chave de partida'))}${bt('ot-win x', 'window', t('ouro.window', 'Vidro da porta'))}${bt('ot-lamp', 'lamp', t('ouro.lamp', 'Farol'))}${bt('ot-br', 'right', t('ouro.right', 'Seta para a direita'))}</div>
      </div>
      <button class="ot-alert" data-touch-ignore hidden aria-label="${t('ouro.phone', 'Avisos do caminho')}"><i></i><b></b><u class="ot-lim"></u></button>
      <button class="ot-go" data-touch-ignore hidden></button>`;
    root.appendChild(this.el);
    const q = (s: string) => this.el.querySelector(s) as HTMLElement;
    const hold = (s: string, f: (v: boolean) => void) =>
      this.btns.push(bindButton(q(s), { onPress: () => (f(true), q(s).classList.add('dn')), onRelease: () => (f(false), q(s).classList.remove('dn')) }));
    hold('.ot-gas', (v) => (this.held.gas = v));
    hold('.ot-brk', (v) => (this.held.brake = v));
    hold('.ot-horn', (v) => on.horn(v));
    const tap = (s: string, f: () => void) => this.btns.push(bindButton(q(s), { onPress: () => (sfx.click(), f()) }));
    tap('.ot-pause', () => on.pause());
    tap('.ot-photo', () => on.photo());
    tap('.ot-tel', () => on.tel());
    tap('.ot-cam', () => on.cam());
    tap('.ot-drv', () => this.card('driver'));
    tap('.ot-crg', () => this.card('cargo'));
    tap('.ot-mir', () => on.mirror());
    tap('.ot-hk', () => on.hook());
    tap('.ot-hand', () => on.hand());
    tap('.ot-ret', () => on.retarder());
    tap('.ot-cruise', () => on.cruise(0));
    tap('.ot-minus', () => on.cruise(-1));
    tap('.ot-plus', () => on.cruise(1));
    tap('.ot-bl', () => on.blink(-1));
    tap('.ot-br', () => on.blink(1));
    tap('.ot-haz', () => (this.open(), on.hazard()));
    tap('.ot-rad', () => (this.open(), on.radio()));
    tap('.ot-air', () => (this.open(), on.air()));
    tap('.ot-key', () => (this.open(), on.key()));
    tap('.ot-win', () => (this.open(), on.win()));
    tap('.ot-gps', () => on.nav());
    if (on.face) q('.ot-drv').appendChild(on.face(38));
    tap('.ot-lamp', () => on.lamp());
    tap('.ot-wip', () => on.wiper());
    tap('.ot-more', () => (this.dashT > 0 ? this.close() : this.open()));
    tap('.ot-go', () => on.act());
    tap('.ot-alert', () => on.phone());
    this.map = (q('.ot-gps canvas') as HTMLCanvasElement).getContext('2d')!;
    this.box(q('.ot-box'));
    this.wheel = new Direcao(root, () => this.stage === 'dirigir');
    surfaceOf(root).add(this);
    window.addEventListener('keydown', this.kd);
    window.addEventListener('keyup', this.ku);
    window.addEventListener('blur', this.off);
    root.addEventListener('wheel', this.roda, { passive: true });
    this.set('nada');
  }
  stage: Stage = 'nada';
  private map!: CanvasRenderingContext2D;
  private mapT = 0;
  /** segundos até o painel fechar sozinho */
  private dashT = 0;
  private cardT = 0;
  private cardK = '';
  open(sec = 7): void {
    this.dashT = sec;
    this.el.classList.add('ot-open');
    this.mapT = 0;
  }
  close(): void {
    this.dashT = 0;
    this.el.classList.remove('ot-open');
  }
  private card(k: 'driver' | 'cargo'): void {
    const c = this.el.querySelector('.ot-card') as HTMLElement;
    if (this.cardK === k) {
      this.cardK = '';
      this.cardT = 0;
      c.hidden = true;
      return;
    }
    this.cardK = k;
    this.cardT = 7;
    const o = this.on.card(k);
    c.innerHTML = `${o.face || o.pic ? '<div class="ot-ft"></div>' : ''}<b></b>${(o.bars ?? []).map(([, v]) => `<div class="ot-br2${v < 0.3 ? ' baixo' : ''}"><span></span><i><s style="width:${Math.round(v * 100)}%"></s></i></div>`).join('')}${o.rows.map(() => '<p><span></span><em></em></p>').join('')}`;
    c.querySelector('b')!.textContent = o.title;
    const ft = c.querySelector('.ot-ft');
    if (ft && o.face) ft.appendChild(o.face);
    else if (ft && o.pic) ft.innerHTML = o.pic;
    c.querySelectorAll('.ot-br2 span').forEach((e, i) => (e.textContent = o.bars![i][0]));
    c.querySelectorAll('p').forEach((p, i) => {
      p.firstElementChild!.textContent = o.rows[i][0];
      p.lastElementChild!.textContent = o.rows[i][1];
    });
    if (o.note) c.insertAdjacentHTML('beforeend', '<small></small>'), (c.lastElementChild!.textContent = o.note);
    c.hidden = false;
  }
  /** alavanca do câmbio: arrasta entre R, N e D (tocar sem arrastar alterna frente e ré) */
  private sel: -1 | 0 | 1 = 1;
  private marchas = 0;
  private marcha = 0;
  private gateOn = true;
  private nega(b: HTMLElement): void {
    b.classList.remove('no');
    void b.offsetWidth;
    b.classList.add('no');
  }
  /** desenho das marchas do câmbio manual */
  private gate(o: Dash): void {
    const g = this.el.querySelector('.ot-gate') as HTMLElement;
    this.marcha = o.marcha;
    if (this.marchas !== o.marchas) {
      this.marchas = o.marchas;
      g.innerHTML = o.marchas ? desenho(o.marchas) : '';
      g.style.width = `${(Math.ceil(o.marchas / 2) + 1) * (o.marchas > 13 ? 29 : 34)}px`;
      g.querySelectorAll<HTMLElement>('[data-g]').forEach((b) =>
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!this.on.gate(Number(b.dataset.g))) this.nega(b);
        }),
      );
    }
    const hide = !o.marchas || !this.gateOn || this.stage !== 'dirigir';
    if (g.hidden !== hide) g.hidden = hide;
    if (o.marchas) g.querySelectorAll<HTMLElement>('[data-g]').forEach((b) => b.classList.toggle('on', Number(b.dataset.g) === o.marcha));
  }
  private boxOff: (() => void) | null = null;
  private box(b: HTMLElement): void {
    let id = -1;
    let y0 = 0;
    let at: -1 | 0 | 1 = 1;
    let moved = false;
    const mark = (g: number) => b.querySelectorAll('i').forEach((e, i) => e.classList.toggle('on', i - 1 === g));
    const send = (g: -1 | 0 | 1) => {
      if (this.on.shift(g)) sfx.click();
      else this.nega(b);
    };
    const dn = (e: PointerEvent) => {
      if (id >= 0) return;
      e.preventDefault();
      e.stopPropagation();
      id = e.pointerId;
      y0 = e.clientY;
      at = this.sel;
      moved = false;
      if (this.marchas) return;
      b.classList.add('pick');
      mark(at);
    };
    const mv = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      const d = Math.round((e.clientY - y0) / 26);
      if (Math.abs(e.clientY - y0) > 9) moved = true;
      at = Math.max(-1, Math.min(1, this.sel + d)) as -1 | 0 | 1;
      mark(at);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = -1;
      b.classList.remove('pick');
      if (e.type === 'pointercancel') return;
      if (this.marchas) {
        // manual: arrastar para cima sobe uma marcha, para baixo desce; tocar mostra ou esconde o desenho
        if (!moved) return void ((this.gateOn = !this.gateOn), sfx.click());
        const n = Math.max(1, Math.min(this.marchas, Math.max(0, this.marcha) + (e.clientY < y0 ? 1 : -1)));
        if (n !== this.marcha && !this.on.gate(n)) this.nega(b);
        return;
      }
      const g = moved ? at : this.sel === 1 ? -1 : 1;
      if (g !== this.sel) send(g);
    };
    b.addEventListener('pointerdown', dn);
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    this.boxOff = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }
  set(s: Stage): void {
    this.stage = s;
    this.el.dataset.st = s;
    this.el.querySelectorAll<HTMLElement>('[data-in]').forEach((e) => (e.hidden = !e.dataset.in!.split(' ').includes(s)));
    this.wheel.setEnabled(s === 'dirigir');
    this.wheel.el.hidden = s !== 'dirigir';
    if (s !== 'dirigir') {
      (this.el.querySelector('.ot-alert') as HTMLElement).hidden = true;
      this.off();
      this.close();
      this.cardK = '';
      (this.el.querySelector('.ot-card') as HTMLElement).hidden = true;
    }
    this.action(null);
  }
  private off = (): void => {
    this.held.gas = this.held.brake = false;
    this.keys.clear();
    this.on.horn(false);
  };
  /** cor das cintas no botão da carga */
  cintas(c: '' | 'amarelo' | 'vermelho'): void {
    const b = this.el.querySelector<HTMLElement>('.ot-crg')!;
    if (b.dataset.cinta !== c) b.dataset.cinta = c;
  }
  /** etiqueta do lugar (descarregar, abastecer, socorro): uma só, fina, na borda da direita, acima dos pedais */
  action(a: { icon: H3Icon; label: string } | null): void {
    const k = a ? a.icon + a.label : '';
    if (this.last.go === k) return;
    this.last.go = k;
    const b = this.el.querySelector('.ot-go') as HTMLElement;
    b.hidden = !a;
    this.el.classList.toggle('ot-has', !!a);
    if (a) {
      b.innerHTML = `${H3I[a.icon]}<span></span>`;
      b.lastElementChild!.textContent = a.label;
    }
  }
  private txt(sel: string, s: string): void {
    if (this.last[sel] === s) return;
    this.last[sel] = s;
    this.el.querySelector(sel)!.textContent = s;
  }
  private cls(sel: string, c: string, v: boolean): void {
    const k = sel + c;
    if (this.last[k] === String(v)) return;
    this.last[k] = String(v);
    this.el.querySelector(sel)!.classList.toggle(c, v);
  }
  /** o câmbio pisca: é nele que se mexe agora */
  nudge(on: boolean): void {
    this.cls('.ot-box', 'ask', on);
  }
  show(o: Dash, dt: number): void {
    this.sel = o.sel;
    this.txt('.ot-spd b', String(Math.round(o.kmh)));
    this.txt('.ot-box b', o.sel < 0 ? 'R' : !o.sel ? 'N' : o.marchas ? o.gear : 'D');
    this.txt('.ot-box em', o.marchas ? 'M' : o.sel > 0 ? o.gear : '');
    this.gate(o);
    this.txt('.ot-lim', String(o.limit));
    this.txt('.ot-cruise b', o.cruise > 0 ? String(Math.round(o.cruise * 3.6)) : '');
    this.cls('.ot-lim', 'over', o.kmh > o.limit + 6);
    this.cls('.ot-lamp', 'on', o.lamp);
    this.cls('.ot-lamp', 'alto', o.alto);
    this.cls('.ot-wip', 'on', o.wipe > 0);
    this.cls('.ot-cruise', 'on', o.cruise > 0);
    this.txt('.ot-ret em', o.ret ? String(o.ret) : '');
    this.cls('.ot-ret', 'on', o.ret > 0);
    this.cls('.ot-auto', 'on', o.cruise > 0);
    this.cls('.ot-hand', 'stop', o.hand);
    this.cls('.ot-rad', 'on', o.radio);
    this.cls('.ot-air', 'on', o.air);
    this.cls('.ot-key', 'on', o.key);
    this.cls('.ot-win', 'on', o.win);
    this.cls('.ot-mir', 'on', o.mirror > 0);
    this.cls('.ot-haz', 'blk', o.hazard);
    this.cls('.ot-bl', 'blk', o.hazard || o.blink < 0);
    this.cls('.ot-br', 'blk', o.hazard || o.blink > 0);
    this.cls('.ot-fuel', 'low', o.fuel < 0.15);
    const al = this.el.querySelector('.ot-alert') as HTMLElement;
    const a = o.cab || this.stage !== 'dirigir' ? null : o.alert;
    if (al.hidden !== !a) al.hidden = !a;
    if (a) {
      if (this.last.ak !== a.kind) {
        this.last.ak = a.kind;
        al.firstElementChild!.innerHTML = a.kind === 'radar' ? G.radar : a.kind === 'posto' ? G.fuel : a.kind === 'tempestade' ? RAIO : G.hazard;
      }
      this.txt('.ot-alert b', a.falta !== undefined && a.m < 600 ? `${Math.floor(a.falta / 60)}:${String(Math.floor(a.falta % 60)).padStart(2, '0')}` : dist(a.m));
      this.txt('.ot-alert u', a.limit ? String(a.limit) : '');
      this.cls('.ot-alert', 'over', !!a.over);
      this.cls('.ot-alert', 'near', a.m < 250);
    }
    const h = this.el.querySelector('.ot-hook') as HTMLElement;
    if (h.hidden !== !o.hook) h.hidden = !o.hook;
    this.cls('.ot-hk', 'on', o.hook === 'soltar');
    const ph = o.cab ? 'none' : '';
    const pb = this.el.querySelector('.ot-photo') as HTMLElement;
    if (pb.style.display !== ph) pb.style.display = ph;
    this.root.classList.toggle('ot-incab', o.cab);
    if (this.cardT > 0 && (this.cardT -= dt) <= 0) this.card(this.cardK as 'driver');
    // de fora o navegador fica na tela; de dentro é o do painel
    if (this.stage === 'dirigir' && !o.cab && (this.mapT -= dt) <= 0) {
      this.mapT = 0.25;
      this.on.map(this.map, 264, 172);
    }
    if (this.dashT > 0) {
      const k = Math.max(0, Math.min(1, o.fuel));
      (this.el.querySelector('.ot-fuel s') as HTMLElement).style.width = `${Math.round(k * 100)}%`;
      if ((this.dashT -= dt) <= 0) this.close();
    }
  }
  novas(n: number): void {
    this.txt('.ot-tel em', n ? String(n) : '');
  }
  curso(k: number): void {
    this.wheel.curso = k;
  }
  read(): { steer: number; gas: boolean; brake: boolean } {
    const K = this.keys;
    const l = K.has('ArrowLeft') || K.has('KeyA');
    const r = K.has('ArrowRight') || K.has('KeyD');
    const steer = this.wheel.read(l || r ? +r - +l : undefined);
    return { steer, gas: this.held.gas || K.has('ArrowUp') || K.has('KeyW'), brake: this.held.brake || K.has('ArrowDown') || K.has('KeyS') || K.has('Space') };
  }
  private kd = (e: KeyboardEvent): void => {
    if (this.stage !== 'dirigir' || e.repeat) return;
    this.keys.add(e.code);
    if (e.code === 'KeyC') this.on.cam();
    else if (e.code === 'KeyL') this.on.lamp();
    else if (e.code === 'KeyR') this.on.wiper();
    else if (e.code === 'KeyH') this.on.horn(true);
    else if (e.code === 'KeyF') this.on.cruise(0);
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') this.on.cruise(1);
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract') this.on.cruise(-1);
    else if (e.code === 'KeyG') this.on.shift(this.sel === 1 ? -1 : 1);
    else if (e.code === 'KeyN') this.on.shift(0);
    else if ((e.code === 'KeyE' || e.code === 'KeyQ') && this.marchas) this.on.gate(Math.max(1, Math.min(this.marchas, Math.max(0, this.marcha) + (e.code === 'KeyE' ? 1 : -1))));
    else if (e.code === 'KeyB') this.on.hand();
    else if (e.code === 'KeyT') this.on.retarder();
    else if (e.code === 'KeyV') this.on.mirror();
    else if (e.code === 'KeyZ') this.on.blink(-1);
    else if (e.code === 'KeyX') this.on.blink(1);
    else if (e.code === 'KeyM') this.dashT > 0 ? this.close() : this.open();
    else if (e.code === 'KeyE' && this.last.go) this.on.act();
  };
  private ku = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'KeyH') this.on.horn(false);
  };
  /* arrastar no resto da tela = girar a câmera; o segundo dedo aproxima e afasta */
  private p2 = -1;
  private q2 = [0, 0];
  private vao = 0;
  wants(): boolean {
    return (this.pid < 0 || this.p2 < 0) && (this.stage === 'dirigir' || this.stage === 'patio' || this.stage === 'posto');
  }
  down(e: PointerEvent, x: number, y: number): void {
    if (this.pid >= 0) {
      this.p2 = e.pointerId;
      this.q2 = [x, y];
      this.vao = Math.hypot(x - this.px, y - this.py);
      return;
    }
    this.pid = e.pointerId;
    this.px = this.x0 = x;
    this.py = this.y0 = y;
    this.far = false;
  }
  private x0 = 0;
  private y0 = 0;
  /** o dedo já andou: é olhar em volta, não apertar */
  private far = false;
  move(e: PointerEvent, x: number, y: number): void {
    if (this.p2 >= 0) {
      if (e.pointerId === this.p2) this.q2 = [x, y];
      else (this.px = x), (this.py = y);
      const v = Math.max(20, Math.hypot(this.q2[0] - this.px, this.q2[1] - this.py));
      if (this.vao > 0) this.on.zoom(this.vao / v);
      this.vao = v;
      this.far = true;
      return;
    }
    if (!this.far && Math.hypot(x - this.x0, y - this.y0) < 10) return;
    this.far = true;
    this.on.look(x - this.px, y - this.py);
    this.px = x;
    this.py = y;
  }
  up(e: PointerEvent | null): void {
    if (this.p2 >= 0 && e) {
      // ficou um dedo: ele continua girando dali
      if (e.pointerId !== this.p2) (this.pid = this.p2), ([this.px, this.py] = this.q2);
      this.p2 = -1;
      return;
    }
    this.pid = this.p2 = -1;
  }
  private roda = (e: WheelEvent): void => {
    if (this.stage === 'dirigir') this.on.zoom(Math.exp(e.deltaY * 0.001));
  };
  destroy(): void {
    window.removeEventListener('keydown', this.kd);
    window.removeEventListener('keyup', this.ku);
    window.removeEventListener('blur', this.off);
    this.root.removeEventListener('wheel', this.roda);
    for (const b of this.btns) b.destroy();
    this.boxOff?.();
    this.wheel.destroy();
    surfaceOf(this.root).remove(this);
    this.el.remove();
  }
}
