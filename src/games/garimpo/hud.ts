/* ============================================================
 *  GARIMPO BRUTO — HUD de toque (peças de src/ui/hud3d, guia em docs/HUD3D.md).
 *  Em cima, no máximo três blocos: pausa + dinheiro/ouro · seta do caminho · loja, mochila, detector, câmera.
 *  A pé: alavanca + ações em arco na mão direita. Com rodas: volante + pedais + painel.
 *  Esteira e braço: alavancas. Modo DIFÍCIL: o botão do câmbio abre o console (H 1-6 + R, 4x4,
 *  bloqueio, freio de mão, pneus) no lugar do painel.
 *  Arrastar no meio da tela gira a câmera (createLook).
 * ============================================================ */
import { t } from '../../i18n';
import { bindButton, createJoystick, createLook, edges, type BoundButton, type Joystick, type LookDrag } from '../../ui/touch';
import { btn, Dash, ensureHudDefs, H3I, pedals, ring, setIcon, SteerWheel, type H3Icon } from '../../ui/hud3d';
import { IC, type IconKey } from './icons';
import { newCtl, type Ctl, type Kind } from './machines';

export interface HudCb {
  pause(): void;
  shop(): void;
  enterExit(): void;
  cam(): void;
  detector(): void;
  /** CARRINHO: largar / pegar */
  barrow(): void;
  map(): void;
}
export interface HudState {
  money: number;
  stock: number;
  fill: number;
  cargoGold: number;
  rpm: number;
  /** km/h */
  speed: number;
  gear: number;
  auto: boolean;
  /** 0..1 sinal do detector (null = desligado) */
  det: number | null;
  /** seta de objetivo: ângulo na tela (rad, 0 = para cima) */
  arrow: { a: number; icon: IconKey; dist: number } | null;
  canEnter: boolean;
  /** dica do botão de ação 2 (ex.: perto da moega) */
  hot2: boolean;
  /** água ao alcance ou na mão: aparece o botão dela (a pá continua no botão da pá) */
  water: boolean;
  /** quanto leva de água 0..1 */
  waterK: number;
  /** nadando: some cavar/carrinho */
  swim: boolean;
  /** água funda embaixo: aparece o botão de mergulhar */
  dive: boolean;
  /** fôlego 1..0 (mergulhado) */
  air: number;
  /** CARRINHO: botão largar/pegar (null = longe: escondido) */
  barrow: 'drop' | 'grab' | null;
}

const LBL = {
  gas: () => t('gb.gas', 'Acelerar'),
  brake: () => t('gb.brake', 'Freio'),
  dig: () => t('gb.dig', 'Cavar'),
  dump: () => t('gb.dump', 'Despejar'),
  enter: () => t('gb.enter', 'Entrar'),
  exit: () => t('gb.exit', 'Sair'),
  bed: () => t('gb.bed', 'Caçamba'),
  water: () => t('gb.water', 'Soltar água'),
  lock: () => t('gb.lock', 'Bloqueio'),
  hand: () => t('gb.handbrake', 'Freio'),
  tire: () => t('gb.tires', 'Pneus'),
  unload: () => t('gb.unload', 'Descarregar'),
  barDrop: () => t('gb.bar.drop', 'Largar carrinho'),
  barGrab: () => t('gb.bar.grab', 'Pegar carrinho'),
  jump: () => t('gb.jump', 'Pular'),
  duck: () => t('gb.dive', 'Mergulhar'),
  scoop: () => t('gb.scoop', 'Pegar água'),
};

/** desenho da seta do caminho: os alvos do jogo → ícones do kit (o que não tem par usa o antigo) */
const ARROW: Partial<Record<IconKey, H3Icon>> = { arrow: 'compass',  fire: 'fire', plant: 'plant', detector: 'detector', coin: 'coin', bar: 'gold', dig: 'shovel', shovel: 'shovel', water: 'drop' };
/** fundo de escala do velocímetro (km/h) */
const VMAX: Partial<Record<Kind, number>> = { pickup: 72, truck: 60, dozer: 24, excavator: 12, heli: 120 };

const fmtN = (n: number) => Math.floor(n).toLocaleString('pt-BR');

export class Hud {
  readonly el: HTMLDivElement;
  readonly ctl: Ctl = newCtl();
  private joy: Joystick;
  private joyR: Joystick;
  private wheel: SteerWheel;
  private dash = new Dash();
  readonly look: LookDrag;
  /** combustível 0..1 (rp/index.ts; null = não gasta) */
  fuel: number | null = null;
  private btns: BoundButton[] = [];
  private kind: Kind = 'worker';
  private q = <T extends HTMLElement = HTMLElement>(s: string) => this.el.querySelector(s) as T;
  private leds: HTMLElement[] = [];
  private lastLed = -1;
  private lastTxt = '';
  private panelOpen = false;
  /** console: em vez da alavanca, mostra automático, bloqueio, freio de mão e pneus */
  private more = false;
  private on = true;
  private keys = new Set<string>();
  private held = { gas: false, brake: false, act: false, act2: false, up: false, down: false, wat: false, duck: false };
  private jumpTap = false;

  constructor(
    private root: HTMLElement,
    private cb: HudCb,
  ) {
    ensureHudDefs();
    root.classList.add('h3-root');
    const el = document.createElement('div');
    el.className = 'gb-hud';
    el.innerHTML = `
      <div class="gb-top">
        ${btn('sm gb-pause', 'pause', t('gb.paused', 'Pausa'))}
        <div class="h3-cap"><span class="gb-money">${H3I.coin}<b>0</b></span><span class="gb-stock">${H3I.gold}<b>0</b></span></div>
      </div>
      <div class="gb-tr">
        ${btn('sm gb-map', 'map', t('gb.map', 'Mapa'))}${btn('sm gb-shop', 'shop', t('gb.shop', 'Loja'))}${btn('sm gb-det', 'detector', t('gb.detector', 'Detector de ouro'), ring('gb-detring'))}${btn('sm gb-cam', 'camera', '')}
      </div>
      <div class="gb-arrow h3-tag" hidden><div class="gb-arr">${H3I.compass}</div><span></span></div>
      <div class="gb-right">
        ${btn('gb-ent', 'enter', LBL.enter())}
        ${btn('gb-drv', 'arm', LBL.dig())}
        ${btn('gb-up', 'up', t('gb.up', 'Subir'))}
        ${btn('gb-dn', 'down', t('gb.down', 'Descer'))}
        ${btn('gb-jmp', 'jump', LBL.jump())}
        ${btn('gb-duck', 'crouch', LBL.duck(), ring('gb-air'))}
        ${btn('gb-wat blue', 'scoop', LBL.scoop(), ring('gb-wring'))}
        ${btn('gb-bar', 'barrowDrop', LBL.barDrop())}
        ${btn('gb-a2', 'dump', LBL.dump(), ring('gb-load'))}
        ${btn('gb-gst', 'gearstick', t('gb.shift', 'Câmbio'))}
        ${btn('big amber gb-a1', 'shovel', LBL.dig())}
        <div class="h3-peds gb-pedals">${pedals('gb-brk', 'gb-gas', LBL.brake(), LBL.gas())}</div>
      </div>
      <div class="gb-dash"></div>
      <div class="gb-panel" data-touch-ignore>
        <div class="gb-tacho"><div class="gb-leds"></div><b class="gb-gear">1</b><b class="gb-kmh">0</b></div>
        <div class="gb-prow">
          <div class="gb-hgrid"><svg viewBox="0 0 100 70"><path d="M14 12v46M38 12v46M62 12v46M86 12v46M14 35h72" stroke="#0b0907" stroke-width="13" stroke-linecap="round" fill="none"/><path d="M14 13v44M38 13v44M62 13v44M86 13v44M14 36h72" stroke="#5a5048" stroke-width="2" stroke-linecap="round" fill="none"/></svg>
            <em style="left:14%;top:-1%">R</em><em style="left:38%;top:-1%">1</em><em style="left:62%;top:-1%">3</em><em style="left:86%;top:-1%">5</em><em style="left:38%;top:101%">2</em><em style="left:62%;top:101%">4</em><em style="left:86%;top:101%">6</em>
            <div class="gb-knob"></div></div>
          <div class="gb-togs">
            <button class="gb-auto on" data-touch-ignore>AUTO</button>
            <button class="gb-tog gb-diff" data-touch-ignore aria-label="${LBL.lock()}">${H3I.diff}<i></i></button>
            <button class="gb-tog gb-hand" data-touch-ignore aria-label="${LBL.hand()}">${H3I.handbrake}<i></i></button>
            <button class="gb-tog gb-tire" data-touch-ignore aria-label="${LBL.tire()}">${H3I.tire}<div class="gb-psi"><i></i><i></i><i></i></div></button>
          </div>
          <div class="gb-side">
            <button class="gb-tog gb-4x4" data-touch-ignore aria-label="4x4">${H3I.drive4}<small>4H</small></button>
            <button class="gb-tog gb-more" data-touch-ignore aria-label="${t('gb.shift', 'Câmbio')}">${H3I.gear}</button>
          </div>
        </div>
      </div>`;
    root.appendChild(el);
    this.el = el;
    this.q('.gb-dash').appendChild(this.dash.el);
    const leds = this.q('.gb-leds');
    for (let i = 0; i < 12; i++) {
      const d = document.createElement('i');
      d.className = i < 7 ? 'g' : i < 10 ? 'y' : 'r';
      leds.appendChild(d);
      this.leds.push(d);
    }
    // esquerda: alavanca (a pé, esteira, braço, helicóptero) ou volante (rodas); direita: 2ª alavanca só no braço
    // só o canto do polegar: o resto da tela olha em volta e os botões ao lado nunca perdem o toque
    const leftZone = (x: number, y: number, r: DOMRect) => x < Math.min(r.width * 0.42, edges().l + 236 * this.s) && y > r.height - edges().b - 236 * this.s;
    this.joy = createJoystick(root, { deadZone: 0.12, run: true });
    this.wheel = new SteerWheel(root, { zone: leftZone, lift: () => this.lift() });
    const rightX = (r: DOMRect) => r.width - edges().r - 104 * this.s;
    this.joyR = createJoystick(root, {
      side: 'right',
      zone: (x, y, r) => this.kind === 'excavator' && !this.ctl.drive && x > r.width * 0.5 && y > r.height * 0.3 && x < rightX(r),
      homeAt: (r, R) => ({ x: rightX(r) - R - 6, y: r.height - R - edges().b - 8 }),
    });
    this.joyR.setEnabled(false);
    this.look = createLook(root, { zone: (x, y, r) => y < r.height * 0.85 && x < r.width * 0.86 && !leftZone(x, y, r) });
    // botões
    const click = (s: string, f: () => void) => this.btns.push(bindButton(this.q(s), { onPress: f }));
    const hold = (s: string, k: keyof Hud['held']) => this.btns.push(bindButton(this.q(s), { onPress: () => (this.held[k] = true), onRelease: () => (this.held[k] = false) }));
    click('.gb-pause', () => cb.pause());
    click('.gb-shop', () => cb.shop());
    click('.gb-map', () => cb.map());
    click('.gb-ent', () => cb.enterExit());
    click('.gb-cam', () => cb.cam());
    click('.gb-det', () => cb.detector());
    click('.gb-bar', () => cb.barrow());
    hold('.gb-gas', 'gas');
    hold('.gb-brk', 'brake');
    this.btns.push(bindButton(this.q('.gb-jmp'), { onPress: () => (this.jumpTap = true) }));
    hold('.gb-wat', 'wat');
    hold('.gb-duck', 'duck');
    hold('.gb-a1', 'act');
    hold('.gb-a2', 'act2');
    hold('.gb-up', 'up');
    hold('.gb-dn', 'down');
    click('.gb-drv', () => {
      this.ctl.drive = !this.ctl.drive;
      this.layout();
    });
    // console do modo difícil
    click('.gb-gst', () => {
      this.panelOpen = !this.panelOpen;
      this.layout();
    });
    click('.gb-more', () => {
      this.more = !this.more;
      this.layout();
    });
    click('.gb-auto', () => {
      this.ctl.auto = !this.ctl.auto;
      if (!this.ctl.auto && this.ctl.gearSel === 0) this.ctl.gearSel = 1;
      this.paint();
    });
    click('.gb-4x4', () => {
      this.ctl.mode4 = ((this.ctl.mode4 + 1) % 3) as 0 | 1 | 2;
      this.paint();
    });
    click('.gb-diff', () => {
      this.ctl.diff = !this.ctl.diff;
      this.paint();
    });
    click('.gb-hand', () => {
      this.ctl.hand = !this.ctl.hand;
      this.paint();
    });
    click('.gb-tire', () => {
      this.ctl.pressure = ((this.ctl.pressure + 2) % 3) as 0 | 1 | 2;
      this.paint();
    });
    this.shifter();
    window.addEventListener('keydown', this.kd);
    window.addEventListener('keyup', this.ku);
    window.addEventListener('resize', this.relayout);
    this.layout();
    this.paint();
  }
  /** tamanho dos controles (mesma conta do --s de hud3d.css) */
  private get s(): number {
    const k = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tc-scale')) || 1;
    return Math.max(0.6, Math.min(1.1, k));
  }
  /** em pé, o painel fica no rodapé e os controles sobem */
  private lift(): number {
    const tall = this.root.clientHeight > this.root.clientWidth;
    return tall ? (this.kind === 'worker' ? 46 : this.panelOpen ? 162 : 84) * this.s : 0;
  }
  private relayout = () => this.layout();

  /** câmbio H: arrasta a bola pelas canaletas; solta → engata a marcha mais perto */
  private shifter(): void {
    const grid = this.q('.gb-hgrid');
    const knob = this.q('.gb-knob');
    const cols = [0.14, 0.38, 0.62, 0.86];
    const slots: [number, number, number][] = [
      [0, 0, -1],
      [1, 0, 1],
      [1, 1, 2],
      [2, 0, 3],
      [2, 1, 4],
      [3, 0, 5],
      [3, 1, 6],
    ];
    let pid = -1;
    const place = (fx: number, fy: number) => {
      knob.style.left = fx * 100 + '%';
      knob.style.top = fy * 100 + '%';
    };
    const move = (e: PointerEvent) => {
      const r = grid.getBoundingClientRect();
      let fx = (e.clientX - r.left) / r.width;
      let fy = (e.clientY - r.top) / r.height;
      fx = Math.max(0.14, Math.min(0.86, fx));
      fy = Math.max(0.12, Math.min(0.88, fy));
      // fora do corredor neutro só anda na vertical da coluna
      if (Math.abs(fy - 0.5) > 0.1) {
        let best = cols[0];
        for (const c of cols) if (Math.abs(c - fx) < Math.abs(best - fx)) best = c;
        fx = best;
      }
      place(fx, fy);
      return [fx, fy];
    };
    grid.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      pid = e.pointerId;
      grid.setPointerCapture(pid);
      this.ctl.auto = false;
      move(e);
    });
    grid.addEventListener('pointermove', (e) => {
      if (e.pointerId === pid) move(e);
    });
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pid) return;
      pid = -1;
      const [fx, fy] = move(e);
      let g = 0;
      if (Math.abs(fy - 0.5) > 0.16) {
        let bd = 9;
        for (const [ci, row, gear] of slots) {
          const d = Math.abs(cols[ci] - fx) + Math.abs((row ? 0.88 : 0.12) - fy);
          if (d < bd) {
            bd = d;
            g = gear;
          }
        }
      }
      this.ctl.gearSel = g;
      this.paint();
    };
    grid.addEventListener('pointerup', up);
    grid.addEventListener('pointercancel', up);
  }

  private paint(): void {
    const c = this.ctl;
    this.q('.gb-auto').classList.toggle('on', c.auto);
    this.q('.gb-diff').classList.toggle('on', c.diff);
    this.q('.gb-hand').classList.toggle('on', c.hand);
    const l = this.q('.gb-4x4');
    l.dataset.m = String(c.mode4);
    l.classList.toggle('on', c.mode4 > 0);
    l.querySelector('small')!.textContent = ['2H', '4H', '4L'][c.mode4];
    this.q('.gb-tire').dataset.p = String(c.pressure);
    const knob = this.q('.gb-knob');
    const pos: Record<number, [number, number]> = { [-1]: [0.14, 0.12], 0: [0.38, 0.5], 1: [0.38, 0.12], 2: [0.38, 0.88], 3: [0.62, 0.12], 4: [0.62, 0.88], 5: [0.86, 0.12], 6: [0.86, 0.88] };
    if (!c.auto) {
      const p = pos[c.gearSel] ?? pos[0];
      knob.style.left = p[0] * 100 + '%';
      knob.style.top = p[1] * 100 + '%';
    }
    this.q('.gb-hgrid').classList.toggle('dim', c.auto);
  }

  /** troca os controles conforme a máquina e o modo */
  setKind(kind: Kind, expert: boolean): void {
    this.kind = kind;
    this.ctl.expert = expert;
    if (kind !== 'excavator') this.ctl.drive = true;
    this.layout();
  }
  get root3d(): HTMLElement {
    return this.root;
  }
  unlockRun(): void {
    this.joy.unlock();
  }
  /** 1ª pessoa na cabine: painel, mapa e volante são os do veículo; na tela ficam pedais e o essencial */
  setCab(on: boolean): void {
    if (on === this.cab) return;
    this.cab = on;
    this.root.classList.toggle('gb-incab', on);
  }
  private cab = false;
  private show(s: string, on: boolean): void {
    this.q(s).hidden = !on;
  }
  layout(): void {
    const k = this.kind;
    const el = this.el;
    const exArm = k === 'excavator' && !this.ctl.drive;
    const wheeled = k === 'pickup' || k === 'truck';
    const expert = wheeled && this.ctl.expert;
    if (!expert) this.panelOpen = false;
    const tall = this.root.clientHeight > this.root.clientWidth;
    el.dataset.kind = exArm ? 'arm' : k;
    this.root.dataset.gbk = el.dataset.kind;
    el.classList.toggle('tall', tall);
    this.root.classList.toggle('gb-tall', tall);
    el.classList.toggle('expert', expert);
    el.classList.toggle('foot', k === 'worker');
    this.show('.gb-pedals', wheeled);
    this.show('.gb-gst', expert);
    this.q('.gb-gst').classList.toggle('on', this.panelOpen);
    this.show('.gb-panel', expert && this.panelOpen);
    this.q('.gb-panel').classList.toggle('more', this.more);
    this.q('.gb-more').classList.toggle('on', this.more);
    this.show('.gb-dash', k !== 'worker' && !exArm && !this.panelOpen);
    this.show('.gb-shop', k === 'worker');
    // a pé, câmera e detector moram no mapa: menos botões no alto
    this.show('.gb-det', false);
    this.show('.gb-cam', k !== 'worker');
    this.show('.gb-drv', k === 'excavator');
    setIcon(this.q('.gb-drv'), this.ctl.drive ? 'arm' : 'tracks', this.ctl.drive ? LBL.dig() : LBL.gas());
    this.show('.gb-up', k === 'dozer' || k === 'heli');
    this.show('.gb-dn', k === 'dozer' || k === 'heli');
    setIcon(this.q('.gb-up'), k === 'dozer' ? 'bladeUp' : 'up');
    setIcon(this.q('.gb-dn'), k === 'dozer' ? 'bladeDown' : 'down');
    const a1 = this.q('.gb-a1');
    const a2 = this.q('.gb-a2');
    if (k !== 'worker') this.show('.gb-duck', false);
    for (const c of ['.gb-jmp', '.gb-wat']) this.show(c, k === 'worker');
    this.show('.gb-a1', k === 'worker' || exArm || k === 'heli');
    this.show('.gb-a2', exArm || wheeled);
    if (k !== 'worker') this.show('.gb-bar', false);
    if (k === 'worker') {
      setIcon(a1, 'shovel', LBL.dig());
      setIcon(a2, 'dump', LBL.dump());
    } else if (k === 'excavator') {
      setIcon(a1, 'bucket', LBL.dig());
      setIcon(a2, 'bucketOpen', LBL.dump());
    } else if (k === 'heli') setIcon(a1, 'bucketWater', LBL.water());
    else if (wheeled) setIcon(a2, 'bed', k === 'truck' ? LBL.bed() : LBL.unload());
    const ent = this.q('.gb-ent');
    this.lastTxt = '';
    ent.hidden = k === 'worker';
    setIcon(ent, k === 'worker' ? 'enter' : 'exit', k === 'worker' ? LBL.enter() : LBL.exit());
    this.dash.setup(VMAX[k] ?? 60, k === 'heli' ? 'drop' : k === 'dozer' ? 'bladeDown' : 'dirt');
    this.root.style.setProperty('--gb-lift', this.lift() + 'px');
    this.joyR.setEnabled(this.on && exArm);
    this.wheel.setEnabled(this.on && wheeled);
    this.joy.setEnabled(this.on && !wheeled);
    this.wheel.layout();
    const s = this.s;
    const w = this.root.clientWidth;
    const E = edges();
    // tela baixa: a coluna do braço encolhe para não encostar na bandeja de cima
    const room = this.root.clientHeight - E.t - E.b - 74 - this.lift();
    this.q('.gb-right').style.setProperty('--s', exArm ? Math.min(s, room / 304).toFixed(3) : '');
    // painel e console: no vão entre os dois polegares
    const l = E.l + 150 * s;
    const r = E.r + (wheeled ? 246 : k === 'heli' ? 190 : k === 'dozer' ? 178 : 150) * s;
    const bar = this.panelOpen ? 190 : 204;
    // em pé com rodas: porta e caçamba ficam no rodapé, uma de cada lado do painel
    const foot = E.l + E.r + (wheeled ? 2 * (60 * s + 12) : 0);
    const fit = Math.min(1, ((tall ? w - foot : w - l - r) || 1) / (bar * s));
    const half = (bar * s * Math.max(0.6, fit)) / 2;
    el.style.setProperty('--fit', Math.max(0.6, fit).toFixed(3));
    // deitado, o console encosta no volante: o caminhão fica à mostra no meio
    el.style.setProperty('--mid', tall ? '50%' : Math.round(this.panelOpen ? l + half : Math.max(l + half, Math.min(w - r - half, w / 2))) + 'px');
    el.style.setProperty('--rw', w - E.l - E.r - 12 + 'px');
  }

  private kd = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if (e.code === 'KeyE') this.cb.enterExit();
    if (e.code === 'KeyM') this.cb.map();
    if (e.code === 'KeyG') this.cb.barrow();
    if (e.code === 'KeyC') this.cb.cam();
    if (e.code === 'KeyT') {
      this.ctl.drive = !this.ctl.drive;
      this.layout();
    }
  };
  private ku = (e: KeyboardEvent) => this.keys.delete(e.code);

  /** lê toques/teclado para this.ctl (uma vez por quadro) */
  read(dt: number): Ctl {
    const c = this.ctl;
    const K = this.keys;
    const lk = K.has('ArrowLeft') || K.has('KeyA');
    const rk = K.has('ArrowRight') || K.has('KeyD');
    const wheeled = this.kind === 'pickup' || this.kind === 'truck';
    const j = wheeled ? { x: this.wheel.read(lk ? -1 : rk ? 1 : undefined), y: 0 } : this.joy.read();
    let mx = j.x;
    let my = j.y;
    if (lk) mx = -1;
    if (rk) mx = 1;
    const gk = K.has('ArrowUp') || K.has('KeyW');
    const bk = K.has('ArrowDown') || K.has('KeyS');
    const veh = this.kind !== 'worker' && this.kind !== 'heli';
    if (!veh || (this.kind === 'excavator' && !c.drive)) {
      if (gk) my = -1;
      if (bk) my = 1;
    }
    c.mx = mx;
    c.my = my;
    const jr = this.joyR.read();
    c.rx = jr.x + (K.has('KeyL') ? 1 : 0) - (K.has('KeyJ') ? 1 : 0);
    c.ry = jr.y + (K.has('KeyK') ? 1 : 0) - (K.has('KeyI') ? 1 : 0);
    const ramp = (v: number, on: boolean) => (on ? Math.min(1, v + dt * 3.5) : Math.max(0, v - dt * 6));
    c.gas = ramp(c.gas, this.held.gas || (veh && gk));
    c.brake = ramp(c.brake, this.held.brake || (veh && bk));
    // esteira: uma alavanca só — para a frente anda, para trás dá ré
    if (veh && !wheeled && c.drive) {
      c.gas = Math.max(c.gas, -my > 0.12 ? -my : 0);
      c.brake = Math.max(c.brake, my > 0.12 ? my : 0);
    }
    const foot = this.kind === 'worker';
    c.act = this.held.act || K.has('KeyX') || (!foot && K.has('Space'));
    c.jump = foot && (this.jumpTap || (K.has('Space') && !this.spaceWas));
    this.spaceWas = K.has('Space');
    this.jumpTap = false;
    c.run = foot && (!!(j as { run?: boolean }).run || K.has('ShiftLeft') || K.has('ShiftRight'));
    c.duck = foot && (this.held.duck || K.has('ControlLeft') || K.has('KeyZ'));
    c.wat = foot && (this.held.wat || K.has('KeyR'));
    c.act2 = this.held.act2 || K.has('KeyF');
    c.up = this.held.up || K.has('KeyQ') || K.has('PageUp');
    c.down = this.held.down || K.has('KeyZ') || K.has('PageDown');
    return c;
  }

  private spaceWas = false;

  update(s: HudState): void {
    const wk = this.kind === 'worker';
    const txt = `${fmtN(s.money)}|${fmtN(s.stock)}|${Math.round(s.fill * 50)}|${s.canEnter}|${s.hot2}|${s.water}|${Math.round(s.waterK * 24)}|${s.swim}|${s.dive}|${Math.round(s.air * 24)}|${s.barrow}|${this.kind}`;
    if (txt !== this.lastTxt) {
      this.lastTxt = txt;
      this.q('.gb-money b').textContent = fmtN(s.money);
      this.q('.gb-stock b').textContent = fmtN(s.stock);
      const a2 = this.q('.gb-a2');
      a2.classList.toggle('hot', s.hot2);
      const ent = this.q('.gb-ent');
      if (wk) {
        this.q('.gb-a1').hidden = s.swim;
        this.q('.gb-duck').hidden = !s.dive;
        const ar = this.q('.gb-air');
        ar.hidden = s.air > 0.97;
        ar.style.setProperty('--v', s.air.toFixed(2));
        ar.style.setProperty('--c', s.air < 0.3 ? '#ff5a3c' : '#9fe4ff');
        const wb = this.q('.gb-wat');
        wb.hidden = !s.water || s.swim;
        if (s.water) setIcon(wb, s.waterK > 0.02 ? 'drop' : 'scoop', s.waterK > 0.02 ? LBL.water() : LBL.scoop());
        const wr = this.q('.gb-wring');
        wr.hidden = s.waterK <= 0.02;
        wr.style.setProperty('--v', s.waterK.toFixed(2));
        wr.style.setProperty('--c', '#6fd0ff');
        ent.hidden = !s.canEnter;
        ent.classList.toggle('hot', s.canEnter);
        // despejar: só com terra na mão (o anel mostra o quanto encheu)
        a2.hidden = s.swim || !(s.hot2 || (s.fill > 0.01 && s.barrow === 'drop'));
        // carrinho: largar / pegar, só com ele na mão ou ao lado
        const bb = this.q('.gb-bar');
        bb.hidden = !s.barrow || s.swim;
        if (s.barrow) setIcon(bb, s.barrow === 'drop' ? 'barrowDrop' : 'barrowGrab', s.barrow === 'drop' ? LBL.barDrop() : LBL.barGrab());
      } else ent.classList.remove('hot');
      const ld = this.q('.gb-load');
      ld.hidden = !wk || s.fill <= 0.01;
      ld.style.setProperty('--v', s.fill.toFixed(2));
      ld.style.setProperty('--c', s.fill > 0.97 ? '#5fe04a' : '#ffb02e');
    }
    if (!wk) this.dash.set({ speed: s.speed, fuel: this.fuel, load: s.fill, gear: s.gear < 0 ? 'R' : s.gear === 0 ? 'N' : this.ctl.expert ? String(s.gear) : 'D', hand: this.ctl.expert && this.ctl.hand });
    // console: conta-giros e marcha
    if (this.panelOpen) {
      const n = Math.round(Math.max(0, Math.min(1, s.rpm)) * 12);
      if (n !== this.lastLed) {
        this.lastLed = n;
        this.leds.forEach((d, i) => d.classList.toggle('on', i < n));
      }
      const gt = s.gear < 0 ? 'R' : s.gear === 0 ? 'N' : String(s.gear);
      const ge = this.q('.gb-gear');
      if (ge.textContent !== gt) ge.textContent = gt;
      const km = String(Math.round(Math.abs(s.speed)));
      const ke = this.q('.gb-kmh');
      if (ke.textContent !== km) ke.textContent = km;
    }
    // detector: o anel enche e esquenta perto do ouro
    const dr = this.q('.gb-detring');
    dr.hidden = s.det === null;
    if (s.det !== null) {
      dr.style.setProperty('--v', s.det.toFixed(3));
      dr.style.setProperty('--c', `hsl(${Math.round(200 - s.det * 200)},95%,58%)`);
    }
    this.q('.gb-det').classList.toggle('hot', s.det !== null && s.det > 0.6);
    this.q('.gb-det').classList.toggle('on', s.det !== null);
    const ar = this.q('.gb-arrow');
    ar.hidden = !s.arrow;
    if (s.arrow) {
      (ar.firstElementChild as HTMLElement).style.transform = `rotate(${s.arrow.a.toFixed(2)}rad)`;
      const sp = ar.querySelector('span')!;
      const tx = Math.round(s.arrow.dist) + ' m';
      if (sp.dataset.k !== s.arrow.icon + tx) {
        sp.dataset.k = s.arrow.icon + tx;
        const ic = ARROW[s.arrow.icon];
        sp.innerHTML = (ic ? H3I[ic] : IC[s.arrow.icon]) + tx;
      }
    }
  }
  /** nome da vista da câmera (para leitor de tela) */
  setCamBadge(_txt: string, title: string): void {
    this.q('.gb-cam').setAttribute('aria-label', title);
  }
  /** pisca um botão para chamar atenção (dica) */
  flash(sel: 'diff' | 'tire' | '4x4' | 'a2' | 'ent' | 'shop'): void {
    const m: Record<string, string> = { diff: '.gb-diff', tire: '.gb-tire', '4x4': '.gb-4x4', a2: '.gb-a2', ent: '.gb-ent', shop: '.gb-shop' };
    // console fechado: quem pisca é o botão que o abre
    const inMore = sel === 'diff' || sel === 'tire';
    const e = this.q(!this.panelOpen && (inMore || sel === '4x4') ? '.gb-gst' : inMore && !this.more ? '.gb-more' : m[sel]);
    e.classList.remove('flash');
    void e.offsetWidth;
    e.classList.add('flash');
  }
  setVisible(on: boolean): void {
    this.on = on;
    this.el.hidden = !on;
    this.layout();
    this.look.setEnabled?.(on);
    if (!on) for (const k of Object.keys(this.held) as (keyof Hud['held'])[]) this.held[k] = false;
  }
  destroy(): void {
    window.removeEventListener('keydown', this.kd);
    window.removeEventListener('keyup', this.ku);
    window.removeEventListener('resize', this.relayout);
    this.wheel.destroy();
    for (const b of this.btns) b.destroy();
    this.joy.destroy();
    this.joyR.destroy();
    this.look.destroy?.();
    this.el.remove();
  }
}
