/* ============================================================
 *  OURO TRUCK — o jogo: menu com 3 saves → pátio e mural de fretes → carrega → estrada → descarrega → recebe.
 * ============================================================ */
import './ouro.css';
import * as THREE from 'three';
import { sfx } from '../../3d/common/sfx';
import { music } from '../../audio/music';
import { audio } from '../../core/audio';
import { pushBack } from '../../core/back';
import { addCoins } from '../../core/economy';
import { loadMode, QualityGovernor, type Tier } from '../../core/quality';
import { RICO_JOGO, TESTE } from '../../core/teste';
import { reportRun, type MiniGameHandle } from '../../hub/registry';
import { t } from '../../i18n';
import { ensureHudDefs, H3I } from '../../ui/hud3d';
import { clearNotify, notify, resetNotifyTop, setNotifyAlign, setNotifyTop } from '../../ui/notify';
import { openStartMenu, type StartMenu } from '../../ui/startmenu';
import { motor } from '../garimpo/sound';
import { speak } from '../voo/voice';
import { Drive, type View } from './drive';
import { TRUCK_ENGINE, Driveline } from '../../3d/vehicle/driveline';
import { smSlotName } from '../../ui/startmenu';
import { cargoName } from './company/cargo3d';
import { Office } from './company/screen';
import { mine, statsOf } from './company/trucks';
import { localK } from './company/premises';
import { note } from './company/staff';
import { addFine, dirtFx, dockFines, soil } from './care';
import { bill, TOWNS, type Job } from './freight';
import { host } from './host';
import { drain, tire, wearFx, wearOf } from './wear';
import { Hud, type Stage } from './hud';
import { fresh, load, store, type SaveFile, type Slot } from './save';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const fmt = (n: number) => Math.round(n).toLocaleString('pt-BR');
const VIEWS: View[] = ['fora', 'cabine', 'longe'];

export async function launch(root: HTMLElement, exit: () => void): Promise<MiniGameHandle> {
  const g = new Ouro(root, exit);
  g.menu();
  return g;
}

export class Ouro implements MiniGameHandle {
  readonly wrap = document.createElement('div');
  file: SaveFile = load();
  sv: Slot | null = null;
  drive: Drive | null = null;
  hud: Hud | null = null;
  job: Job | null = null;
  stage: Stage = 'nada';
  /** segundos de estrada deste frete */
  sec = 0;
  private menuEl: StartMenu | null = null;
  private r: THREE.WebGLRenderer | null = null;
  private cv: HTMLCanvasElement | null = null;
  private gov: QualityGovernor;
  private resK = 1;
  private raf = 0;
  private last = 0;
  private paused = false;
  private pop: (() => void) | null = null;
  private dead = false;
  private ro: ResizeObserver | null = null;
  private wait = 0;
  private saveT = 0;
  private lostT = 0;
  private horn: { stop(): void } | null = null;
  private radio = false;
  /** testes: o próprio teste anda e desenha */
  hold = false;
  /** testes: quantos passos por quadro */
  speedup = 1;

  constructor(
    root: HTMLElement,
    private exit: () => void,
  ) {
    this.wrap.className = 'ot-root h3-root';
    ensureHudDefs();
    root.appendChild(this.wrap);
    this.gov = new QualityGovernor({ mode: loadMode(), persist: false, emit: false, onChange: () => this.fit(), onResScale: (k) => ((this.resK = k), this.fit()) });
    if (location.search.includes('debug')) (window as unknown as { __ouro: Ouro }).__ouro = this;
  }

  /* ------------------------------ menu ------------------------------ */
  menu(): void {
    this.leave();
    this.menuEl?.destroy();
    const f = this.file;
    const go = (i: number) => {
      f.sel = i;
      const s = (f.slots[i] ??= fresh(TESTE ? RICO_JOGO : 0));
      s.last = Date.now();
      store(f);
      sm.destroy();
      this.menuEl = null;
      this.pop?.();
      this.pop = null;
      void this.start(s);
    };
    const sm = openStartMenu(this.wrap, {
      game: 'ouro',
      onBack: () => this.exit(),
      build: (p) => {
        p.slots(
          f.slots.map((s, i) => (s ? { empty: false, name: t('ouro.slot', 'Transportadora {n}', { n: i + 1 }), progress: fmt(s.money), progressIcon: H3I.coin, last: s.last, icon: H3I.truck, color: '#e8a01c' } : { empty: true })),
          {
            sel: f.sel,
            newLabel: t('ouro.new', 'Nova'),
            onSelect: (i) => ((f.sel = i), store(f), sm.refresh()),
            onOpen: go,
            onDelete: (i) => ((f.slots[i] = null), store(f), sm.refresh()),
          },
        );
        const s = f.slots[f.sel];
        p.play(s ? { label: t('gb.continue', 'Continuar'), sub: `${TOWNS[s.town]} · ${fmt(s.money)}`, tone: 'green', onTap: () => go(f.sel) } : { onTap: () => go(f.sel) });
      },
    });
    this.menuEl = sm;
    this.pop?.();
    const arm = () => {
      this.pop = pushBack(() => {
        arm();
        sm.back();
      });
    };
    arm();
  }

  /* ------------------------------ entra na cena ------------------------------ */
  private shut(): { set(k: number): Promise<void>; open(): Promise<void> } {
    const d = document.createElement('div');
    d.className = 'ot-shut';
    d.innerHTML = `${H3I.truck}<div class="ot-bar"><i></i></div>`;
    this.wrap.appendChild(d);
    const bar = d.querySelector('i')!;
    return {
      set: async (k) => {
        bar.style.width = `${Math.round(k * 100)}%`;
        await new Promise((q) => setTimeout(q, 0));
      },
      // só abre com a cena já desenhada na tela (dois quadros: o primeiro compila os materiais)
      open: async () => {
        bar.parentElement!.remove();
        for (let i = 0; i < 2 && this.drive; i++) {
          this.paint(1 / 60);
          await new Promise((q) => requestAnimationFrame(q));
        }
        d.style.opacity = '0';
        d.style.pointerEvents = 'none';
        setTimeout(() => d.remove(), 420);
      },
    };
  }
  private async start(s: Slot): Promise<void> {
    this.sv = s;
    const sh = this.shut();
    await sh.set(0.02);
    const cv = document.createElement('canvas');
    cv.className = 'ot-cv';
    this.wrap.prepend(cv);
    this.cv = cv;
    const r = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.r = r;
    this.fit();
    this.drive = new Drive(r, s.look, this.gov.tier as Tier);
    this.drive.fuel = (s as Slot & { fuel?: number }).fuel ?? 1;
    this.drive.onHit = (k) => {
      if (k > 0.45) sfx.crash();
      else sfx.bump();
    };
    this.drive.onBreak = () => {
      speak(t('ouro.broke', 'O caminhão quebrou.'));
      this.brokeT = 0;
    };
    this.drive.truck.glass.onPass = () => sfx.swish();
    this.hud = new Hud(this.wrap, {
      pause: () => this.pause(true),
      cam: () => this.cycle(),
      photo: () => this.photo(),
      card: (k) => this.card(k),
      map: (x, w, h) => this.drive!.map(x, w, h),
      mirror: () => {
        const d = this.drive!;
        d.mirror = (d.mirror + 1) % 3;
        const b = this.wrap.querySelector('.ot-mir')?.getBoundingClientRect();
        const w = this.wrap.getBoundingClientRect();
        if (b) d.mirrorAt.splice(0, 2, w.right - b.left + 12, b.top - w.top);
      },
      shift: (g) => {
        const d = this.drive!;
        if (Math.abs(d.rig.v) > 1.5 && g !== 0) return false;
        d.ctl.sel = g;
        d.ctl.cruise = 0;
        return true;
      },
      hook: () => {
        this.drive!.hook();
        sfx.thunk();
      },
      hand: () => {
        const d = this.drive!;
        d.hand = !d.hand;
        d.ctl.cruise = 0;
        audio.click();
      },
      retarder: () => {
        const d = this.drive!;
        d.ret = (d.ret + 1) % 4;
        d.ctl.cruise = 0;
      },
      blink: (k) => {
        const d = this.drive!;
        d.blink = d.blink === k ? 0 : k;
      },
      hazard: () => {
        const d = this.drive!;
        d.hazard = !d.hazard;
      },
      radio: () => this.music(!this.radio),
      air: () => {
        const g = this.drive!.truck.glass;
        g.defrost = g.defrost ? 0 : 2;
      },
      lamp: () => {
        const d = this.drive!;
        const on = d.lamp || (d.auto && d.dark > 0.12);
        d.auto = false;
        d.lamp = !on;
      },
      wiper: () => {
        const w = this.drive!.truck.glass;
        w.wipe = (w.wipe + 1) % 4;
      },
      horn: (on) => this.honk(on),
      cruise: (k) => this.cruise(k),
      act: () => this.act(),
      look: (dx, dy) => {
        const l = this.drive!.look;
        l.yaw = Math.max(-2.6, Math.min(2.6, l.yaw + dx * -0.006));
        l.pitch = Math.max(-0.5, Math.min(0.9, l.pitch + dy * 0.003));
        l.t = 0;
      },
    });
    document.addEventListener('visibilitychange', this.hidden);
    this.ro = new ResizeObserver(() => this.fit());
    this.ro.observe(this.wrap);
    setNotifyTop(58);
    setNotifyAlign('center');
    this.pop?.();
    const arm = () => {
      this.pop = pushBack(() => {
        arm();
        if (this.stage === 'conta') return;
        if (this.stage === 'patio') return this.office?.back() ? undefined : this.menu();
        this.pause(!this.paused);
      });
    };
    arm();
    const trip = s.trip;
    if (trip) {
      this.job = trip.job;
      await this.drive.open(trip.job, trip.s, (k) => sh.set(k));
      if (this.dead || !this.drive) return;
      this.tune();
      this.drive.rig.dmg = trip.dmg;
      this.sec = trip.sec;
      this.drive.hour = trip.hour ?? this.drive.hour;
      this.drive.rain = trip.rain ?? 0;
      this.road();
      await sh.open();
    } else {
      await sh.set(0.8);
      await this.yard(sh);
    }
    if (this.dead || !this.drive) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }
  private cycle(): void {
    const d = this.drive!;
    if (this.stage !== 'dirigir') return;
    this.sv!.cam = (this.sv!.cam + 1) % VIEWS.length;
    d.view = VIEWS[this.sv!.cam];
    d.look.yaw = d.look.pitch = 0;
    d.pose(1, true);
  }
  private music(on: boolean): void {
    this.radio = on;
    music.play(on ? 'ouro' : null, 0.5);
  }
  /** foto da cena sem os botões */
  private photo(): void {
    const cv = this.cv;
    if (!cv || !this.drive) return;
    this.paint(0.001);
    cv.toBlob((b) => {
      if (!b) return;
      const f = new File([b], 'ouro-truck.jpg', { type: 'image/jpeg' });
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (nav.canShare?.({ files: [f] })) void nav.share({ files: [f], title: 'Ouro Truck' }).catch(() => {});
      else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = f.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }
    }, 'image/jpeg', 0.92);
    const fl = document.createElement('div');
    fl.className = 'ot-flash';
    this.wrap.appendChild(fl);
    setTimeout(() => fl.remove(), 500);
    sfx.click();
  }
  private card(k: 'driver' | 'cargo'): { title: string; rows: [string, string][] } {
    const d = this.drive!;
    const s = this.sv!;
    const j = this.job!;
    const min = Math.floor(this.sec / 60);
    if (k === 'driver')
      return {
        title: t('ouro.driver', 'Motorista'),
        rows: [
          [t('ouro.trips', 'Viagens'), String(s.trips)],
          [t('ouro.kms', 'Quilômetros'), fmt(s.km)],
          [t('ouro.wheel', 'Ao volante'), `${min}:${String(Math.floor(this.sec % 60)).padStart(2, '0')}`],
          [t('ouro.damage', 'Avaria'), `${Math.round(d.rig.dmg)}%`],
        ],
      };
    return {
      title: cargoName(j.cargo),
      rows: [
        [t('ouro.weight', 'Peso'), `${d.tons} t`],
        [t('ouro.to', 'Destino'), TOWNS[j.to]],
        [t('ouro.left', 'Faltam'), `${Math.max(0, (d.road.L - d.rig.s) / 1000).toFixed(1)} km`],
        [t('ouro.pays', 'Paga'), fmt(j.pay)],
      ],
    };
  }
  private honk(on: boolean): void {
    this.horn?.stop();
    this.horn = null;
    const f = on ? audio.fxOut() : null;
    if (!f) return;
    // buzina a ar: três notas graves com ataque de sopro
    const { ctx } = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, ctx.currentTime);
    g.gain.linearRampToValueAtTime(0.16, ctx.currentTime + 0.05);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1500;
    lp.Q.value = 1.2;
    g.connect(lp).connect(f.out);
    const os = [185, 233, 277].map((h, i) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(h * 0.94, ctx.currentTime);
      o.frequency.linearRampToValueAtTime(h, ctx.currentTime + 0.09 + i * 0.01);
      o.connect(g);
      o.start();
      return o;
    });
    this.horn = {
      stop: () => {
        const n = ctx.currentTime;
        g.gain.cancelScheduledValues(n);
        g.gain.setTargetAtTime(0, n, 0.05);
        for (const o of os) o.stop(n + 0.4);
      },
    };
  }
  /** automático só de velocidade: 0 liga na velocidade de agora ou desliga; ±1 muda de 5 em 5 km/h */
  private cruise(k: -1 | 0 | 1 = 0): void {
    const d = this.drive!;
    const c = d.ctl;
    if (k && c.cruise > 0) c.cruise = Math.max(20, Math.min(110, Math.round((c.cruise * 3.6) / 5) * 5 + k * 5)) / 3.6;
    else if (c.cruise > 0) c.cruise = 0;
    else if (d.rig.v > 2 && !d.hand && c.sel === 1) {
      c.cruise = Math.max(20, Math.round(d.kmh / 5) * 5) / 3.6;
    }
  }

  /* ------------------------------ pátio ------------------------------ */
  /** a tela da empresa (company/screen.ts) fica no lugar do pátio enquanto não há viagem */
  office: Office | null = null;
  private async yard(sh: { open(): Promise<void> }): Promise<void> {
    const s = this.sv!;
    const d = this.drive!;
    motor.stop();
    this.hud!.set('nada');
    this.office ??= new Office(this.wrap, {
      slot: s,
      firm: this.firm,
      no: this.file.sel + 1,
      truck: d.truck,
      renderer: this.r!,
      tier: this.gov.tier as Tier,
      road: d.scene,
      save: () => this.keep(),
      back: () => this.menu(),
      take: (j) => void this.take(j),
      // TODO viagem: abrir Convoy com o código e largar juntos; por enquanto cada um segue sozinho
      convoy: (j) => void this.take(j),
    });
    this.office.open();
    this.stage = 'patio';
    this.wrap.dataset.st = 'patio';
    this.fit();
    await sh.open();
  }
  get firm(): string {
    const i = this.file.slots.indexOf(this.sv);
    return smSlotName('ouro', i) ?? t('ouro.slot', 'Transportadora {n}', { n: i + 1 });
  }
  /** motor do caminhão em uso */
  private tune(): void {
    const d = this.drive!;
    d.engine = d.rig.engine = new Driveline(TRUCK_ENGINE, Math.min(1.5, statsOf(mine(this.sv!)).cv / 440) * wearFx(wearOf(mine(this.sv!))).power);
    this.seen = d.rig.s;
    this.burnt = d.fuel;
    this.grime();
  }
  /** até onde da estrada, e com quanto diesel, o desgaste já foi contado */
  private seen = 0;
  private burnt = 1;
  private useT = 0;
  /** a estrada suja e gasta o caminhão; sujeira e motor cansado bebem um pouco mais */
  private use(): void {
    const d = this.drive!;
    const o = mine(this.sv!);
    const km = Math.min(0.5, Math.max(0, d.rig.s - this.seen) / 1000);
    this.seen = Math.max(this.seen, d.rig.s);
    if (km) {
      o.dirt = soil(o.dirt ?? 0, km, d.rain > 0.2 ? 'chuva' : 'seco');
      drain(wearOf(o), km, d.tons / 30);
    }
    const spent = Math.max(0, this.burnt - d.fuel);
    d.fuel = Math.max(0, d.fuel - Math.min(0.02, spent) * (dirtFx(o.dirt ?? 0).fuel * wearFx(wearOf(o)).fuel - 1));
    this.burnt = d.fuel;
    this.grime();
  }
  private grime(): void {
    this.drive!.truck.paint.grime(mine(this.sv!).dirt ?? 0, this.drive!.rain * 0.8);
  }
  private set(s: Stage): void {
    this.stage = s;
    this.hud?.set(s);
    this.wrap.dataset.st = s;
    this.wrap.classList.remove('ot-incab');
  }
  async take(j: Job): Promise<void> {
    if (this.stage !== 'patio') return;
    const d = this.drive!;
    this.set('nada');
    const sh = this.shut();
    this.office?.close();
    d.truck.apply(this.sv!.look);
    this.job = j;
    this.sec = 0;
    await d.open(j, null, (k) => sh.set(k));
    if (this.dead || !this.drive) return;
    this.tune();
    d.setShift(false);
    d.rig.dmg = 0;
    d.view = 'carga';
    d.ctl.brake = 1;
    d.pose(1, true);
    d.loadTo = 1;
    this.set('carga');
    await sh.open();
    this.last = performance.now();
    sfx.thunk();
  }
  /** pé na estrada */
  private road(): void {
    const d = this.drive!;
    d.setShift(false);
    this.set('dirigir');
    d.ctl.brake = 0;
    d.ctl.sel = 1;
    d.hand = d.hazard = false;
    d.blink = d.ret = 0;
    d.view = VIEWS[this.sv!.cam] ?? 'fora';
    d.pose(1, true);
    this.keep();
    speak(t('ouro.go', 'Carregado! Boa viagem até {n}.', { n: TOWNS[this.job!.to] }));
    notify(t('ouro.go', 'Carregado! Boa viagem até {n}.', { n: TOWNS[this.job!.to] }), { icon: 'rocket' });
  }

  /* ------------------------------ chegada ------------------------------ */
  private act(): void {
    const d = this.drive!;
    if (this.stage !== 'dirigir') return;
    if (d.lost) return this.rescue();
    if (d.fuel <= 0) return this.tank(0.3, 260);
    if (!this.arrived) {
      const g = this.pump;
      if (g) this.tank(1, g);
      return;
    }
    this.set('fim');
    d.view = 'carga';
    d.ctl.gas = d.ctl.steer = d.ctl.cruise = 0;
    d.ctl.brake = 1;
    d.loadTo = 0;
    sfx.thunk();
  }
  get arrived(): boolean {
    const d = this.drive!;
    return d.park === 1 && Math.abs(d.rig.v) < 0.6;
  }
  /** preço para encher, parado num posto (0 = não está num posto ou já está cheio) */
  get pump(): number {
    const d = this.drive!;
    if (d.fuel > 0.96 || Math.abs(d.rig.v) > 0.6) return 0;
    return d.road.stops.some((q) => q.kind === 'station' && Math.abs(q.s - d.rig.s) < 55) ? Math.ceil((1 - d.fuel) * 420) : 0;
  }
  /** enche até `to`: a tela escurece e volta com o tanque cheio; sem dinheiro, põe o que der */
  private tank(to: number, price: number): void {
    const d = this.drive!;
    const s = this.sv!;
    if (this.wrap.querySelector('.ot-fade')) return;
    const pay = Math.min(price, s.money);
    const el = document.createElement('div');
    el.className = 'ot-fade';
    this.wrap.appendChild(el);
    d.ctl.gas = d.ctl.cruise = 0;
    setTimeout(() => {
      if (this.drive !== d) return;
      // sem dinheiro nunca trava a viagem: sai com o bastante para o próximo posto
      d.fuel = Math.max(d.fuel, 0.3, d.fuel + (to - d.fuel) * (price ? pay / price : 1));
      s.money -= pay;
      this.keep();
      audio.cash();
      notify(t('ouro.filled', 'Tanque abastecido: −{n}', { n: fmt(pay) }), { icon: 'coin' });
    }, 650);
    setTimeout(() => el.remove(), 1500);
  }
  private rescue(): void {
    this.drive!.rescue();
    this.lostT = 0;
    this.sv!.money = Math.max(0, this.sv!.money - 80);
    notify(t('ouro.towed', 'O guincho endireitou o caminhão.'), { icon: 'warning' });
  }
  private brokeT = -1;
  /** batida pesada: guincho pago ou por vídeo; sem isso a viagem acaba */
  private broke(): void {
    const d = this.drive!;
    const s = this.sv!;
    const price = 250 + Math.round(Math.max(0, d.road.L - d.rig.s) / 1000) * 30;
    const poor = s.money < price;
    this.hud!.set('nada');
    const was = d.view;
    d.showWreck();
    const ov = this.overlay(`<div class="ot-clip"><h2>${esc(t('ouro.broke', 'O caminhão quebrou.'))}</h2><p class="ot-say">${esc(t('ouro.brokeHow', 'Chame o guincho para seguir viagem.'))}</p>
      <div class="ot-btns"><button class="ot-take" data-tow data-touch-ignore ${poor ? 'disabled' : ''}>${esc(t('ouro.tow', 'Guincho'))} ${fmt(price)}</button>${host().ad?.ready() ? `<button class="ot-take ad" data-ad data-touch-ignore>${esc(t('ouro.towAd', 'Guincho por vídeo'))}</button>` : ''}</div>
      <button class="ot-end" data-end data-touch-ignore>${esc(t('ouro.giveUp', 'Encerrar a viagem'))}</button></div>`);
    ov.classList.add('side');
    const go = (pay: number) => {
      ov.remove();
      s.money -= pay;
      const el = document.createElement('div');
      el.className = 'ot-fade';
      this.wrap.appendChild(el);
      setTimeout(() => {
        if (this.drive !== d) return;
        d.mend(false);
        d.setShift(false);
        d.view = was;
        d.rescue();
        this.brokeT = -1;
        this.hud!.set('dirigir');
        this.keep();
        notify(t('ouro.towed', 'O guincho endireitou o caminhão.'), { icon: 'warning' });
      }, 650);
      setTimeout(() => el.remove(), 1500);
    };
    ov.querySelector('[data-tow]')!.addEventListener('click', () => !poor && go(price));
    ov.querySelector('[data-ad]')?.addEventListener('click', () => void host().ad?.show().then((ok) => ok && ov.isConnected && go(0)));
    ov.querySelector('[data-end]')!.addEventListener('click', () => {
      ov.remove();
      sfx.click();
      s.trip = null;
      s.day++;
      this.brokeT = -1;
      void this.next();
    });
  }
  private pay(): void {
    const s = this.sv!;
    const j = this.job!;
    const d = this.drive!;
    const b = bill(j, d.rig.dmg, this.sec);
    this.set('conta');
    this.use();
    const o = mine(s);
    const fx = dirtFx(o.dirt ?? 0);
    // batida também gasta as peças
    if (d.rig.dmg > 3) tire(wearOf(o), d.rig.dmg * 0.12);
    const tip = Math.round(b.base * fx.tip);
    b.total += tip;
    const near = Math.round(b.base * (localK(s.co, -1, j.to) - 1));
    b.total += near;
    const fined = fx.plate && Math.random() < 0.35 ? addFine(s, 'placa', TOWNS[j.to]) : null;
    s.money += b.total;
    note(s, 'own', b.total);
    const dock = dockFines(s, b.total);
    s.trips++;
    s.km += j.km;
    s.co.xp += b.total;
    s.co.road += this.sec;
    if (j.gold) s.co.gold++;
    s.co.won = s.co.won.filter((q) => q.id !== j.id);
    s.town = j.to;
    s.day++;
    s.trip = null;
    this.keep();
    const coins = 20 + Math.round(j.km * 4);
    addCoins(coins);
    reportRun({ game: 'ouro', score: b.total, coins, durationSec: Math.round(this.sec), won: true, stats: { distance: Math.round(j.km * 1000) } });
    audio.cash();
    const line = (a: string, v: number) => (v ? `<div class="ot-line"><span>${esc(a)}</span><span>+${fmt(v)}</span></div>` : '');
    const ov = this.overlay(`<div class="ot-clip"><h2>${esc(t('ouro.done', 'Entrega em {n}', { n: TOWNS[j.to] }))}</h2><div class="ot-stars">${[1, 2, 3].map((i) => `<span class="${i <= b.stars ? '' : 'no'}">${H3I.star}</span>`).join('')}</div>
      ${line(`${cargoName(j.cargo)} · ${j.km.toFixed(1)} km`, b.base)}${line(t('ouro.care', 'Carga inteira'), b.care)}${line(t('ouro.time', 'No prazo'), b.time)}${line(t('ouro.tip', 'Caminhão limpo'), tip)}${line(t('ouro.near', 'Escritório na cidade'), near)}${dock ? `<div class="ot-line"><span>${esc(t('ouro.f.part', 'Parcela de multa'))}</span><span>−${fmt(dock)}</span></div>` : ''}
      <div class="ot-line sum"><span>${esc(t('ouro.total', 'Total'))}</span><span>${fmt(b.total - dock)}</span></div>${fined ? `<p class="ot-say">${esc(t('ouro.f.plate', 'Placa suja: multa de {n}. Lave o caminhão!', { n: fmt(fined.due) }))}</p>` : ''}
      <div class="ot-btns"><button class="ot-take" data-ok data-touch-ignore>${esc(t('ouro.next', 'Próximo frete'))}</button></div></div>`);
    ov.querySelector('[data-ok]')!.addEventListener('click', () => {
      ov.remove();
      sfx.click();
      void this.next();
    });
  }
  private async next(): Promise<void> {
    this.set('nada');
    const sh = this.shut();
    this.job = null;
    this.drive!.mend(true);
    await sh.set(0.8);
    await this.yard(sh);
    this.last = performance.now();
  }

  /* ------------------------------ pausa ------------------------------ */
  private overlay(html: string): HTMLElement {
    const d = document.createElement('div');
    d.className = 'ot-ov';
    d.innerHTML = html;
    this.wrap.appendChild(d);
    return d;
  }
  private pauseEl: HTMLElement | null = null;
  pause(on = true): void {
    if (!this.sv || !this.hud) return;
    if (on === this.paused) return;
    if (on && (this.stage === 'conta' || this.stage === 'nada' || this.stage === 'patio')) return;
    this.paused = on;
    if (!on) {
      this.pauseEl?.remove();
      this.pauseEl = null;
      this.last = performance.now();
      return;
    }
    this.keep();
    motor.stop();
    this.honk(false);
    this.hud.held.gas = this.hud.held.brake = false;
    const d = (this.pauseEl = this.overlay(`<div class="ot-clip"><h2>${esc(t('gb.paused', 'Pausa'))}</h2><div class="ot-btns"><button class="ot-take ghost" data-x data-touch-ignore>${esc(t('gb.saveExit', 'Salvar e sair'))}</button><button class="ot-take" data-c data-touch-ignore>${esc(t('gb.continue', 'Continuar'))}</button></div></div>`));
    d.querySelector('[data-c]')!.addEventListener('click', () => (sfx.click(), this.pause(false)));
    d.querySelector('[data-x]')!.addEventListener('click', () => (sfx.click(), this.menu()));
  }

  /* ------------------------------ laço ------------------------------ */
  private loop = (now: number): void => {
    this.raf = requestAnimationFrame(this.loop);
    const el = now - this.last;
    this.last = now;
    const d = this.drive;
    if (!d || this.hold || this.paused || this.stage === 'nada') return;
    const w0 = performance.now();
    const dt = Math.min(0.1, Math.max(0.001, el / 1000));
    if (this.stage === 'patio') this.office?.frame(dt);
    else for (let i = 0; i < this.speedup; i++) this.step(dt);
    this.paint(dt);
    this.gov.sample(el, performance.now() - w0);
  };
  paint(dt: number): void {
    const d = this.drive!;
    if (this.stage === 'patio') return this.office?.paint(dt, this.wrap.clientWidth || 1, this.wrap.clientHeight || 1);
    d.pose(dt);
    d.render(this.wrap.clientWidth || 1, this.wrap.clientHeight || 1, dt);
  }
  step(dt: number): void {
    const d = this.drive!;
    const hud = this.hud!;
    if (this.stage === 'dirigir') {
      const i = hud.read();
      const c = d.ctl;
      const ramp = (v: number, on: boolean, up: number) => (on ? Math.min(1, v + dt * up) : Math.max(0, v - dt * 5));
      c.gas = ramp(c.gas, i.gas, 2.2);
      c.brake = ramp(c.brake, i.brake, 2.6);
      c.steer = i.steer;
      if (c.brake > 0.15) c.cruise = 0;
      this.sec += dt;
      this.useT += dt;
      if (this.useT > 0.5) {
        this.useT = 0;
        this.use();
      }
      // chuva: o limpador liga sozinho na primeira vez
      const w = d.truck.glass;
      if (d.rain > 0.25 && !this.wet) {
        this.wet = true;
        if (!w.wipe) w.wipe = 2;
      } else if (d.rain < 0.05 && this.wet) {
        this.wet = false;
        w.wipe = 0;
      }
    }
    d.step(dt);
    if (this.stage === 'carga' && d.load === 1) this.road();
    if (this.stage === 'fim' && d.load === 0) this.pay();
    if (this.stage !== 'dirigir') return;
    // viagem retomada com o caminhão já quebrado
    if (d.rig.dmg >= 100 && !d.broken) {
      d.broken = true;
      this.brokeT = 0;
    }
    if (this.brokeT >= 0 && this.brokeT < 9) {
      this.brokeT += dt;
      if (this.brokeT > 2.2 || Math.abs(d.rig.v) < 0.2) {
        if (this.brokeT > 1) {
          this.brokeT = 99;
          this.broke();
        }
      }
    }
    this.lostT = d.lost ? this.lostT + dt : 0;
    this.wait -= dt;
    if (this.wait <= 0) {
      this.wait = 0.1;
      const help = { icon: 'warning' as const, label: t('gb.rp.callHelp', 'Chamar socorro') };
      const gas = this.pump;
      hud.action(this.lostT > 2.5 || d.fuel <= 0 ? help : this.arrived ? { icon: 'dump', label: t('ouro.unload', 'Descarregar') } : gas ? { icon: 'fuel', label: `${t('ouro.fill', 'Abastecer')} ${fmt(gas)}` } : null);
      if (d.fuel < 0.15 && !this.low) {
        this.low = true;
        hud.open(8);
        speak(t('ouro.low', 'Combustível na reserva. Pare no próximo posto.'));
        notify(t('ouro.low', 'Combustível na reserva. Pare no próximo posto.'), { icon: 'warning' });
      } else if (d.fuel > 0.2) this.low = false;
      const g = d.rig.gear < 0 ? 'R' : String(Math.max(1, d.engine.gear));
      const glass = d.truck.glass;
      hud.show(
        { kmh: d.kmh, limit: d.limit, gear: g, sel: d.ctl.sel ?? 1, left: Math.max(0, (d.road.L - d.rig.s) / 1000), fuel: d.fuel, lamp: d.lamp || (d.auto && d.dark > 0.12), wipe: glass.wipe, cruise: d.ctl.cruise, ret: d.ret, hand: d.hand, blink: d.blink, hazard: d.hazard, radio: this.radio, air: glass.defrost > 0, mirror: d.mirror, cab: d.view === 'cabine', hook: d.hookable },
        0.1,
      );
    }
    this.saveT += dt;
    if (this.saveT > 6) this.keep();
  }
  private low = false;
  private wet = false;
  /** aplicativo indo para o fundo: o Android pode matar sem avisar */
  private hidden = (): void => {
    if (document.visibilityState === 'hidden') this.keep();
  };
  private keep(): void {
    const s = this.sv;
    if (!s) return;
    this.saveT = 0;
    if (this.job && this.drive && (this.stage === 'dirigir' || this.stage === 'carga' || this.stage === 'fim')) s.trip = { job: this.job, s: this.drive.rig.s, dmg: this.drive.rig.dmg, sec: this.sec, hour: this.drive.hour, rain: this.drive.rain };
    if (this.drive) (s as Slot & { fuel?: number }).fuel = this.drive.fuel;
    s.last = Date.now();
    store(this.file);
  }
  private fit(): void {
    if (!this.r) return;
    this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, [0.75, 0.95, 1.2, 1.6][this.gov.tier]) * this.resK);
    this.r.setSize(this.wrap.clientWidth || 1, this.wrap.clientHeight || 1, false);
    // trocar o tamanho apaga a tela: desenha já, sem esperar o próximo quadro (girar o aparelho dava fundo preto)
    if (this.drive && this.stage !== 'nada') this.paint(0.001);
  }
  private leave(): void {
    this.keep();
    clearNotify();
    resetNotifyTop();
    setNotifyAlign('left');
    document.getElementById('nt-root')?.remove();
    cancelAnimationFrame(this.raf);
    this.honk(false);
    this.radio = false;
    this.office?.dispose();
    this.office = null;
    this.pauseEl?.remove();
    this.pauseEl = null;
    this.paused = false;
    this.hud?.destroy();
    this.hud = null;
    this.drive?.dispose();
    this.drive = null;
    this.ro?.disconnect();
    document.removeEventListener('visibilitychange', this.hidden);
    this.r?.dispose();
    this.r?.forceContextLoss();
    this.r = null;
    this.cv?.remove();
    this.cv = null;
    this.sv = null;
    this.job = null;
    this.stage = 'nada';
    this.wrap.querySelectorAll('.ot-ov,.ot-shut').forEach((e) => e.remove());
    this.wrap.classList.remove('ot-incab');
  }
  saveNow(): void {
    this.keep();
  }
  inMatch(): boolean {
    return !!this.sv;
  }
  /** voltou ao aplicativo: continua na pausa até a pessoa tocar em continuar */
  resume(): void {
    this.last = performance.now();
  }
  destroy(): void {
    this.dead = true;
    this.leave();
    this.menuEl?.destroy();
    this.pop?.();
    this.wrap.remove();
  }
}
