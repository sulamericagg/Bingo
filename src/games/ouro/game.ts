/* ============================================================
 *  OURO TRUCK — o jogo: menu com 3 saves → pátio e mural de fretes → carrega → estrada → descarrega → recebe.
 * ============================================================ */
import type { Reaperta } from './reaperta';
import { moldes } from '../../ouro-app/brasil/molde';
import { carregaFrota } from '../../3d/road/frota';
import './ouro.css';
import { Extra } from './sharp';
import * as THREE from 'three';
import { sfx } from '../../3d/common/sfx';
import { music } from '../../audio/music';
import { audio } from '../../core/audio';
import { buzina, chiado } from './buzina';
import { pushBack } from '../../core/back';
import { addCoins } from '../../core/economy';
import { loadMode, QualityGovernor, type Tier } from '../../core/quality';
import { RICO_JOGO, TESTE } from '../../core/teste';
import { reportRun, type MiniGameHandle } from '../../hub/registry';
import { t } from '../../i18n';
import { ensureHudDefs, H3I } from '../../ui/hud3d';
import { clearNotify, notify, resetNotifyTop, setNotifyAlign, setNotifyTop } from '../../ui/notify';
import { openStartMenu, type StartMenu } from '../../ui/startmenu';
import { precoDe } from './precos';
import { motor } from '../garimpo/sound';
import { batida } from './som/batida';
import { cala, toca } from './som/gravado';
import { speak } from '../voo/voice';
import { Drive, type View } from './drive';
import { mira } from './mira';
import { painelRadio, radio } from './radio';
import { Telefone, type Ceu } from './telefone';
import { comMarchas, Driveline } from '../../3d/vehicle/driveline';
import { cargoName, cargoPic } from './company/cargo3d';
import { doorOf, drawLogo, firmOf, logoSvg } from './company/firm';
import { openFirmMake, type FirmMake } from './company/firm-make';
import { Office } from './company/screen';
import { aboard, swaps } from './body';
import { mine, modelOf, marchasOf, statsOf, thirst } from './company/trucks';
import { ficou } from './company/usados';
import { localK } from './company/premises';
import { note } from './company/staff';
import { snap } from './photo';
import { addFine, dirtFx, dockFines, soil } from './care';
import { conteudo } from './conteudo';
import { bill, paperOf, TOWNS, useTowns, type Job } from './freight';
import { mapa } from './mapa';
import { host } from './host';
import { bend, bent, drain, rimCost, tire, trueRims, wearFx, wearOf } from './wear';
import { bus } from '../../core/events';
import { graficoHtml, ouveAjustes, somHtml } from './ajustes';
import { engata, manual, pede } from './cambio';
import { aoTrocarGrafico } from './teste-grafico';
import { camera } from './direcao';
import { Hud, type HudOn, type Stage } from './hud';
import type { Posto } from './posto/parada';
import { cansaco, corpoDe, respostaVolante } from './posto/energia';
import { Medidores } from './posto/medidores';
import { consumePartySeat, partySeat, type PartySeat } from '../../party/contract';
import { Convoy } from './convoy';
import { F, Mates, sayRig } from './mates';
import { remoto } from './remoto';
import { START } from './route';
import type { Stop } from '../../3d/road/road';
import { noteTrip, openTrip } from './trip';
import { fresh, load, store, type SaveFile, type Slot } from './save';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const fmt = (n: number) => Math.round(n).toLocaleString('pt-BR');
/** dinheiro do jogo é real em qualquer idioma: a estrada é no Brasil */
const reais = (n: number) => `R$ ${fmt(n)}`;
const VIEWS: View[] = ['fora', 'cabine', 'longe'];

export async function launch(root: HTMLElement, exit: () => void): Promise<MiniGameHandle> {
  // o mapa grande entra antes do save: é ele que diz que cidade é a de número tal
  if (conteudo.mapa && !mapa()) useTowns((await conteudo.mapa()).mapa);
  const g = new Ouro(root, exit);
  const seat = partySeat('ouro');
  if (seat) {
    consumePartySeat('ouro');
    void g.online(seat);
  } else g.menu();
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
    aoTrocarGrafico(() => this.novoGrafico());
    this.gov = new QualityGovernor({ mode: loadMode(), persist: false, emit: false, minResScale: 0.75, onChange: () => this.fit(), onResScale: (k) => ((this.resK = k), this.fit()) });
    if (location.search.includes('debug')) (window as unknown as { __ouro: Ouro }).__ouro = this;
  }

  /* ------------------------------ comboio ------------------------------ */
  net: Convoy | null = null;
  private netJob = 0;
  /** fração da rota que este jogador vai dirigir (entrou no meio = paga menos) */
  private part = 1;
  /** entra na sala do grupo com o espaço de save atual */
  async online(seat: PartySeat): Promise<void> {
    const f = this.file;
    const s = (f.slots[f.sel] ??= fresh(TESTE ? RICO_JOGO : 0));
    const el = this.overlay(`<div class="ot-clip ot-link"><h2>${esc(t('ouro.join', 'Entrando no comboio…'))}</h2><div class="ot-btns"><button class="ot-take ghost" data-x data-touch-ignore>${esc(t('gb.back', 'Voltar'))}</button></div></div>`);
    let on = true;
    el.querySelector('[data-x]')!.addEventListener('click', () => ((on = false), el.remove(), this.menu()));
    try {
      const net = await Convoy.open(seat.code(5, 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'), seat.direct || !seat.host ? 'join' : 'own', () => s.look, Date.now() + (seat.direct ? 6000 : 60000), () => on && !this.dead);
      if (!on || this.dead) return net.close();
      this.net = net;
    } catch {
      if (!on || this.dead) return;
      el.remove();
      notify(t('ouro.noNet', 'Não deu para entrar no comboio. Tente de novo.'), { icon: 'warning' });
      return this.menu();
    }
    el.remove();
    this.liga(this.net);
    store(f);
    await this.start(s);
  }
  /** o que o jogo faz com cada notícia do comboio */
  private liga(net: Convoy): void {
    // o comboio pode nascer com o pátio já aberto
    if (this.drive) this.drive.mates ??= new Mates(this.drive.scene);
    net.onLook = (id) => this.dressMate(id);
    net.onPix = (de, v) => {
      const n = net.name(de);
      this.anota();
      this.sv!.money += v;
      this.anota(t('ouro.t.pixDe', 'Pix de {n}', { n }));
      this.keep();
      this.telefone().recebeu(n, v);
    };
    net.onOffer = () => this.offer();
    net.onPos = (id, a, fl, job) => {
      const m = this.drive?.mates?.get(id, net.name(id));
      if (!m) return;
      m.track.push(performance.now() / 1000, a);
      m.flags = fl;
      m.job = job;
      this.dressMate(id);
    };
    net.onPath = (id, l) => this.drive?.mates?.all.get(id)?.track.fila(l);
    net.onGone = (id) => this.drive?.mates?.remove(id);
    net.onRoster = (why, name) => notify(why === 'join' ? t('ouro.came', '{n} entrou no comboio.', { n: name }) : t('ouro.gone', '{n} saiu do comboio.', { n: name }), { icon: 'star' });
    net.onEnd = () => {
      if (this.net !== net) return;
      this.net = null;
      const d = this.drive;
      d?.mates?.dispose();
      if (d) d.mates = null;
      notify(t('ouro.alone', 'O comboio acabou. Você segue sozinho.'), { icon: 'warning' });
      if (this.stage === 'patio') this.board();
    };
  }
  /** a sala de espera do servidor aberto encheu ou deu o tempo: todos entram no mesmo comboio e largam juntos.
   *  Se a rede falhar, a pessoa não perde o frete: segue sozinha */
  private solto = false;
  private async junto(j: Job, code: string, lead: boolean, n: number): Promise<void> {
    if (this.stage !== 'patio' || this.net) return;
    const s = this.sv!;
    const fim = Date.now() + 9000;
    const espera = () => new Promise((r) => setTimeout(r, 200));
    try {
      const net = await Convoy.open(code, lead ? 'own' : 'join', () => s.look, fim, () => !this.dead && this.stage === 'patio');
      if (this.dead || this.stage !== 'patio') return net.close();
      this.net = net;
      this.solto = true;
      this.liga(net);
      if (lead) while (this.net === net && net.peers.length < n && Date.now() < fim) await espera();
      else {
        this.offer();
        // quem abriria a estrada sumiu: não prende ninguém
        while (this.net === net && this.stage === 'patio' && !net.lead && Date.now() < fim + 6000) await espera();
      }
    } catch {
      /* sem rede: sozinho */
    }
    if (!this.dead && this.stage === 'patio') void this.take(j);
  }
  private dressMate(id: string): void {
    const d = this.drive;
    const m = d?.mates?.all.get(id);
    const look = this.net?.looks.get(id);
    if (!d || !m || !look || !this.job || (m.pal && m.cargo === this.job.cargo && m.look === look)) return;
    m.look = look;
    m.build(d.scene, look, this.job.cargo);
  }
  /** o líder mudou de ideia, pegou frete ou trocou */
  private offer(): void {
    const { net } = this;
    if (!net || this.stage !== 'patio' || !this.yardReady) return;
    const o = net.offer;
    if (!net.lead && o?.job && o.job.seed !== this.netJob) return void this.take(o.job, o.s > 700 ? o.s - 70 : 0);
    this.board();
  }
  private yardReady = false;

  /* ------------------------------ menu ------------------------------ */
  menu(): void {
    // com o filme de abertura ou o carregamento na tela, a música espera a logo (main.ts toca)
    if (!document.querySelector('.oa-abre,.oa-carga')) music.play('menu');
    this.leave();
    this.menuEl?.destroy();
    const f = this.file;
    let volta = false;
    const go = (i: number) => {
      f.sel = i;
      // espaço vazio: primeiro cria a empresa (os roteiros de teste, com ?debug, pulam; ?carreira mostra)
      if (!f.slots[i] && (!location.search.includes('debug') || location.search.includes('carreira'))) return this.found(i, go);
      const s = (f.slots[i] ??= fresh(TESTE ? RICO_JOGO : 0));
      if (s.trip && !volta && (!location.search.includes('debug') || location.search.includes('carreira'))) return this.retoma(s, () => ((volta = true), go(i)), () => (store(f), sm.refresh()));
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
          f.slots.map((s, i) => (s ? { empty: false, name: s.firm?.name || t('ouro.slot', 'Transportadora {n}', { n: i + 1 }), progress: fmt(s.money), progressIcon: H3I.coin, last: s.last, born: s.born, icon: logoSvg(firmOf(s, i).logo, firmOf(s, i).color), color: '#1d2329' } : { empty: true })),
          {
            sel: f.sel,
            newLabel: t('ouro.new', 'Nova'),
            onSelect: (i) => ((f.sel = i), store(f), sm.refresh()),
            onOpen: go,
            onDelete: (i) => ((f.slots[i] = null), store(f), sm.refresh()),
            brand: (i) => firmOf(f.slots[i], i),
            onBrand: (i, b) => {
              const s = f.slots[i];
              if (s) (s.firm = { ...firmOf(s, i), ...b }), store(f), sm.refresh();
            },
          },
        );
        const s = f.slots[f.sel];
        p.friends({ label: t('ouro.convoy', 'Comboio com amigos'), game: 'ouro' });
        p.play(s ? { label: t('gb.continue', 'Continuar'), sub: s.trip ? `${TOWNS[s.trip.job.to]} · ${t('ouro.left', 'Faltam')} ${Math.round(s.trip.left ?? Math.max(0, s.trip.job.km - s.trip.s / 1000))} km` : `${TOWNS[s.town]} · ${fmt(s.money)}`, tone: 'green', onTap: () => go(f.sel) } : { onTap: () => go(f.sel) });
      },
    });
    this.menuEl = sm;
    this.pop?.();
    const arm = () => {
      this.pop = pushBack(() => {
        arm();
        if (this.volta) this.volta();
        else if (this.making) this.making.back();
        else sm.back();
      });
    };
    arm();
  }

  private volta: (() => void) | null = null;
  /** saiu no meio da viagem: antes de entrar, escolhe continuar de onde parou ou largar o frete */
  private retoma(s: Slot, vai: () => void, largou: () => void): void {
    if (this.volta) return;
    const { trip } = s;
    const j = trip!.job;
    const falta = Math.round(trip!.left ?? Math.max(0, j.km - trip!.s / 1000));
    const k = Math.max(0.03, Math.min(0.97, 1 - falta / Math.max(1, j.km)));
    const el = document.createElement('div');
    el.className = 'ot-volta';
    el.innerHTML = `<button class="of-x" data-x data-touch-ignore aria-label="${esc(t('gb.back', 'Voltar'))}"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <section><p class="q">${esc(t('ouro.v.t', 'Viagem em andamento'))}</p><h2>${esc(TOWNS[j.to])}</h2>
      <div class="via"><div class="feito" style="width:${(k * 100).toFixed(1)}%"></div><svg class="eu" style="left:${(k * 100).toFixed(1)}%" viewBox="0 0 64 34" aria-hidden="true"><path d="M1 3h41v21H1zM44 8h9l8 9v7H44z" fill="#ffbf34"/><path d="M47 11h5l5 6H47z" fill="#12171d"/><g fill="#12171d" stroke="#ffbf34" stroke-width="3"><circle cx="10" cy="26" r="5"/><circle cx="21" cy="26" r="5"/><circle cx="53" cy="26" r="5"/></g></svg></div>
      <div class="pontas"><span>${esc(TOWNS[j.from])}</span><b>${esc(t('ouro.v.left', 'Faltam {n} km', { n: falta }))}</b><span>${esc(TOWNS[j.to])}</span></div>
      <p class="q">${esc(t('ouro.v.pay', 'Frete de {n}', { n: reais(j.pay) }))}</p>
      <button class="ot-take" data-vai data-touch-ignore>${esc(t('ouro.v.go', 'Continuar a viagem'))}</button><button class="larga" data-larga data-touch-ignore>${esc(t('ouro.v.drop', 'Abandonar o frete'))}</button></section>`;
    this.wrap.appendChild(el);
    const some = () => (el.remove(), (this.volta = null));
    this.volta = () => (sfx.click(), some());
    el.querySelector('[data-x]')!.addEventListener('click', this.volta);
    el.querySelector('[data-vai]')!.addEventListener('click', () => (sfx.click(), some(), vai()));
    const b = el.querySelector<HTMLElement>('[data-larga]')!;
    b.addEventListener('click', () => {
      sfx.click();
      // largar pede dois toques: o primeiro diz o que se perde
      if (!b.classList.contains('certeza')) return void (b.classList.add('certeza'), (b.textContent = t('ouro.v.sure', 'Toque de novo: você perde {n}', { n: reais(j.pay) })));
      s.trip = null;
      s.day++;
      some();
      largou();
    });
  }

  private making: FirmMake | null = null;
  /** criar empresa: a cidade da sede é onde a carreira começa */
  private found(i: number, go: (i: number) => void): void {
    if (this.making) return;
    this.making = openFirmMake(this.wrap, {
      back: () => (this.making = null),
      done: (firm) => {
        this.making = null;
        this.file.slots[i] = { ...fresh(TESTE ? RICO_JOGO : 0), firm, town: firm.home };
        go(i);
      },
    });
  }

  /* ------------------------------ entra na cena ------------------------------ */
  private shut(): { set(k: number): Promise<void>; open(): Promise<void> } {
    const tela = conteudo.tela?.(this.wrap);
    if (tela) {
      let visto = performance.now();
      return {
        set: async (k) => {
          tela.set(k);
          // o ponteiro só anda se a tela respirar: um quadro de verdade a cada 100 ms, sem parar o trabalho à toa
          if (performance.now() - visto < 100) return;
          await new Promise((q) => requestAnimationFrame(() => setTimeout(q, 0)));
          visto = performance.now();
        },
        open: async () => {
          for (let i = 0; i < 2 && this.drive; i++) {
            this.paint(1 / 60);
            await new Promise((q) => requestAnimationFrame(q));
          }
          tela.open();
        },
      };
    }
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
    // o motorista é de cada empresa: quem hospeda passa a mostrar o desta
    if (s.firm && s.firm.face >= 0) host().cast.pick?.(s.firm.face);
    const sh = this.shut();
    await Promise.all([sh.set(0.02), carregaFrota(), moldes]);
    const cv = document.createElement('canvas');
    cv.className = 'ot-cv';
    this.wrap.prepend(cv);
    this.cv = cv;
    const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance', stencil: false });
    // conferir cada sombreador obriga a esperar a placa, um por um: só nos roteiros de teste
    r.debug.checkShaderErrors = /debug$/.test(location.search);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.r = r;
    this.fit();
    this.drive = new Drive(r, s.look, this.gov.tier as Tier);
    this.fit();
    // ajuste à distância: força do brilho e da borda escura
    this.drive.efeito(remoto().efeito);
    this.drive.fuel = (s as Slot & { fuel?: number }).fuel ?? 1;
    const firm = firmOf(s, this.file.slots.indexOf(s));
    if (s.firm) this.drive.home = { town: firm.home, sign: { name: firm.name, color: parseInt(firm.color.slice(1), 16), mark: (x, cx, cy, r) => drawLogo(x, firm.logo, firm.color, cx, cy, r) } };
    // nome e selo nas portas do caminhão
    this.drive.truck.skins.brand(doorOf(s, firm.name));
    this.drive.onBuzina = (d, brava, grave) => buzina(d, brava, grave);
    // meme: com a escada no teto ele anda mais que todo mundo
    this.drive.onUno = () => {
      const q = Math.random();
      notify(q < 0.34 ? t('ouro.uno1', 'O Uno com escada te passou. Normal.') : q < 0.67 ? t('ouro.uno2', 'Escada no teto: mais 50 cavalos no Uno.') : t('ouro.uno3', 'Nem adianta acelerar: ele tem escada.'));
    };
    this.drive.onHit = (k) => {
      if (k > 0.12) batida(k);
      else sfx.bump();
    };
    this.drive.onBend = (i, k) => {
      const w = wearOf(mine(this.sv!));
      bend(w, i, k);
      this.lame();
      this.tortaT = 1.4;
    };
    this.drive.onHook = () => this.hooked();
    this.drive.onFlash = (over, limit) => this.flash(over, limit);
    this.drive.onCai = () => this.swap(t('ouro.caiu', 'Caiu mercadoria na pista! Reaperte as cintas.'), 'warning');
    this.drive.onLoad = (k) => (k === 'pouso' ? sfx.thunk() : k === 'terra' ? sfx.thud() : undefined);
    this.drive.onBreak = () => {
      speak(t('ouro.fundiu', 'O motor fundiu.'));
      sfx.thud();
      this.brokeT = 0;
    };
    if (this.net) this.drive.mates = new Mates(this.drive.scene);
    this.drive.truck.glass.onPass = () => sfx.swish();
    this.branco.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;z-index:3';
    this.wrap.append(this.branco);
    this.hud = new Hud(this.wrap, {
      pause: () => this.pause(true),
      cam: () => this.cycle(),
      photo: () => this.photo(),
      card: (k) => this.card(k),
      map: (x, w, h) => this.drive!.map(x, w, h),
      face: (n) => host().cast.me(n),
      mirror: () => {
        const d = this.drive!;
        // na cabine o do motorista já está ali fora: o botão mostra o do carona
        d.mirror = d.view === 'cabine' ? (d.mirror === 2 ? 0 : 2) : [2, 0, 1][d.mirror];
        const b = this.wrap.querySelector('.ot-mir')?.getBoundingClientRect();
        const w = this.wrap.getBoundingClientRect();
        if (b) d.mirrorAt.splice(0, 2, w.right - b.left + 12, b.top - w.top);
      },
      shift: (g) => {
        const d = this.drive!;
        if (!pede(d.rig, g)) return false;
        d.ctl.sel = g;
        d.ctl.cruise = 0;
        return true;
      },
      gate: (g) => {
        const d = this.drive!;
        if (!engata(d.rig, d.engine, g)) return false;
        d.ctl.sel = Math.sign(g) as -1 | 0 | 1;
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
        if (d.ret && !this.retDito) this.swap(t('ouro.freioMotorEx', 'Freio-motor: o motor segura o caminhão na descida e poupa o freio. Toque para mudar a força: 1, 2, 3 ou desligado.'), 'rocket');
        if (d.ret) this.retDito = true;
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
      radio: () => this.radios(),
      tel: () => this.telefone().troca(),
      air: () => {
        const g = this.drive!.truck.glass;
        g.defrost = g.defrost ? 0 : 2;
      },
      lamp: () => {
        const d = this.drive!;
        // apagado → baixo → (baixo e milha, se tiver) → alto → apagado
        const on = d.aceso;
        d.auto = false;
        if (on && d.alto && d.temMilha) {
          d.alto = false;
          d.lamp = d.milha = this.farolVolta = true;
          return;
        }
        if (on && this.farolVolta) {
          this.farolVolta = d.lamp = d.alto = d.milha = false;
          return;
        }
        if (on && !d.alto && !d.milha && d.temMilha) {
          d.lamp = d.milha = true;
          return;
        }
        d.milha = false;
        d.lamp = !on || !d.alto;
        d.alto = on && !d.alto;
      },
      wiper: () => {
        const w = this.drive!.truck.glass;
        w.wipe = (w.wipe + 1) % 4;
      },
      horn: (on) => this.honk(on),
      key: () => this.key(),
      win: () => this.window(),
      phone: () => {
        const p = this.drive!.phone;
        p.mode = ((p.mode + 1) % 3) as 0 | 1 | 2;
      },
      nav: () => {
        const d = this.drive!;
        d.zoom = (d.zoom + 1) % 3;
      },
      cruise: (k) => this.cruise(k),
      act: () => this.act(),
      look: (dx, dy) => {
        const l = this.drive!.look;
        const dentro = this.drive!.view === 'cabine';
        const gx = dx * camera.sens;
        const gy = dy * camera.sens * ((dentro ? camera.inv : camera.invF) ? -1 : 1);
        l.yaw = dentro ? Math.max(-2.6, Math.min(2.6, l.yaw + gx * -0.0055)) : l.yaw + gx * -0.006;
        l.pitch = dentro ? Math.max(-0.5, Math.min(0.9, l.pitch - gy * 0.0028)) : Math.max(-1.6, Math.min(1.6, l.pitch + gy * 0.0045));
        l.t = 0;
      },
      zoom: (k) => {
        const l = this.drive!.look;
        l.zoom = Math.max(0.42, Math.min(2.6, l.zoom * k));
        l.t = 0;
      },
    });
    document.addEventListener('visibilitychange', this.hidden);
    this.ro = new ResizeObserver(() => this.fit());
    this.ro.observe(this.wrap);
    setNotifyTop(12);
    setNotifyAlign('center');
    this.pop?.();
    const arm = () => {
      this.pop = pushBack(() => {
        arm();
        if (this.stage === 'conta') return;
        if (this.stage === 'posto') return this.posto?.recua();
        if (this.stage === 'patio') return this.office?.back() ? undefined : this.menu();
        if (this.pauseBack) this.pauseBack();
        else this.pause(!this.paused);
      });
    };
    arm();
    const trip = this.net ? null : s.trip;
    this.fines = trip?.fines ?? 0;
    if (trip) {
      this.job = trip.job;
      await openTrip(this.drive, trip, (k) => sh.set(k));
      if (this.dead || !this.drive) return;
      this.tune();
      this.sec = trip.sec;
      this.road(!this.drive.rig.coupled, true);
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
  /** lança no extrato o que o saldo mudou desde a última vez; `n` diz do quê */
  private anota(n = ''): void {
    const s = this.sv;
    if (!s) return;
    const e = (s.ext ??= { m: s.money, l: [] }), v = Math.round(s.money - e.m);
    if (!v) return;
    e.m = s.money;
    e.l.unshift({ v, n: n || (v < 0 ? t('ouro.t.despesas', 'Despesas da empresa') : t('ouro.t.entradas', 'Entradas da empresa')), h: t('ouro.t.dia', 'Dia {n}', { n: s.day }) });
    e.l.length = Math.min(40, e.l.length);
    if (this.file) store(this.file);
  }
  private tocaEm = 170;
  private vezLiga = 0;
  private tel: Telefone | null = null;
  private telefone(): Telefone {
    if (this.tel) return this.tel;
    const d = () => this.drive!, eu = this;
    const km = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace(".", ",")} km` : `${Math.max(0, Math.round(m / 10) * 10)} m`);
    const tel = (this.tel = new Telefone(this.wrap, {
      radio: () => this.radios(),
      lugar: () => {
        const q = d().rodovia;
        return q ? `${q.br}, km ${q.km}` : t('ouro.t.estrada', 'Na estrada');
      },
      hora: () => d().hour,
      motorista: () => this.sv?.firm?.name || t('ouro.driver', 'Motorista'),
      empresa: () => {
        const s = this.sv!;
        return [[t('ouro.t.caixa', 'Caixa'), reais(s.money)], [t('ouro.t.viagens', 'Entregas'), String(s.trips)], [t('ouro.t.rodados', 'Rodados'), `${Math.round(s.km)} km`], [t('ouro.t.dano', 'Caminhão'), `${Math.ceil(100 - d().rig.dmg)}%`], [t('ouro.t.carga', 'Carga'), `${Math.ceil(100 - d().goods)}%`]];
      },
      caminho: () => {
        const q = d(), s = q.rig.s, l: [string, string][] = [];
        if (this.job) l.push([TOWNS[this.job.to], `${this.leftKm()} km`]);
        const p = q.road.stops.filter((e) => e.kind === 'station' && e.s > s).sort((a, b) => a.s - b.s)[0];
        if (p) l.push([t('ouro.t.posto', 'Próximo posto'), km(p.s - s)]);
        const r = q.radars.next(s + 5);
        if (r) l.push([t('ouro.t.radar', 'Radar de {n}', { n: r[1] }), km(r[0])]);
        return l;
      },
      mapa: (x, w, h) => d().map(x, w, h),
      rosto: (n) => host().cast.me(n),
      editaFoto: host().cast.editaFoto,
      sinal: () => {
        const q = this.drive;
        if (!q || this.stage !== 'dirigir') return 4;
        // perto das cidades pega cheio; no meio, cada trecho tem o seu, sempre o mesmo, com passagem suave
        const s = q.rig.s, borda = Math.min(s, q.road.L - s);
        if (borda < 2500) return 4;
        const h = (i: number) => Math.abs(Math.sin((i + 7.3) * 91.17) * 4373.7) % 1, k = s / 1400, i = Math.floor(k), f = k - i, u = f * f * (3 - 2 * f);
        const v = h(i) * (1 - u) + h(i + 1) * u;
        return v < 0.2 ? 0 : v < 0.33 ? 1 : v < 0.46 ? 2 : v < 0.6 ? 3 : 4;
      },
      gente: {
        n: host().cast.people,
        eu: () => host().cast.mine(),
        nome: (i) => host().cast.name?.(i) || `${t('ouro.driver', 'Motorista')} ${i + 1}`,
        foto: (i, px) => host().cast.driver(i, px),
      },
      get qr() {
        const net = eu.net;
        if (!net) return undefined;
        return {
          eu: () => net.net.me.id,
          mostra: (on: boolean) => net.mostraQr(on),
          // o primeiro que estiver com o código na tela
          perto: () => {
            const p = net.peers.find((q) => q.id !== net.net.me.id && net.qr.has(q.id));
            return p ? { id: p.id, nome: p.name, foto: (px: number) => host().cast.player(p.skin, px) } : null;
          },
          manda: (id: string, v: number) => net.pix(id, v),
        };
      },
      banco: {
        saldo: () => this.sv!.money,
        extrato: () => (this.anota(), this.sv!.ext!.l),
        paga: (v, nome, rotulo) => {
          const s = this.sv!;
          if (!(v > 0) || v > s.money) return false;
          this.anota();
          s.money -= v;
          this.anota(rotulo ?? t('ouro.t.pixPara', 'Pix para {n}', { n: nome }));
          return true;
        },
      },
      pessoa: (q) => {
        const f = this.sv?.firm, c = host().cast, nome = f?.name || t('ouro.t.empresa', 'Empresa');
        if (q === 'empresa' || q === 'grupo')
          return {
            nome: q === 'grupo' ? t('ouro.t.grupo', 'Motoristas {n}', { n: nome }) : nome,
            foto: (n) => {
              if (!f) return c.staff('contador', n);
              const e = document.createElement('span');
              e.style.cssText = `display:block;background:${q === 'grupo' ? '#26313d' : '#f1efe9'};padding:14%`;
              e.innerHTML = logoSvg(f.logo, f.color, n);
              return e;
            },
          };
        // cada um tem sempre o mesmo rosto; se for o escolhido pelo jogador, entra o vizinho
        let i = { cliente: 29, colega: 6, oficina: 11, socorro: 33 }[q] % c.people;
        if (i === c.mine()) i = (i + 1) % c.people;
        const p = { cliente: t('ouro.t.pCliente', 'Cliente'), colega: '', oficina: t('ouro.t.pOficina', 'Oficina'), socorro: t('ouro.t.pSocorro', 'Socorro') }[q];
        const n = c.name?.(i) || t('ouro.driver', 'Motorista');
        return { nome: p ? `${n} | ${p}` : n, foto: (px) => c.driver(i, px) };
      },
      fala: (s) => speak(s),
      tempo: () => {
        const q = d(), c = q.clima, s = q.rig.s, seg = c.seg(q.hour);
        // a previsão é a do próprio clima da viagem: o que o telefone promete é o que cai
        const ve = (k: number) => {
          const h = (q.hour + k) % 24, r = k ? c.chuva(s, seg + k * 260) : q.rain, st = k ? c.storm(s, seg + k * 260) : q.storm, n = k ? c.nevoa(s, h) : q.nevoa;
          const ceu: Ceu = st > 0.3 ? 'raio' : r > 0.12 ? 'chuva' : n > 0.4 ? 'nevoa' : r > 0.02 ? 'nuvem' : h < 5.8 || h > 18.8 ? 'lua' : 'sol';
          return { h: Math.floor(h), graus: Math.round(20 + 6 * Math.sin(((h - 9) / 24) * Math.PI * 2) - 4 * r - 2 * n), ceu, r, st, n };
        };
        const a = ve(0);
        return { lugar: q.rodovia?.br ?? t('ouro.t.estrada', 'Na estrada'), graus: a.graus, ceu: a.ceu, chuva: a.r, vento: Math.round(8 + 14 * a.r + 38 * a.st), nevoa: a.n, horas: [1, 2, 3, 4, 5].map(ve) };
      },
      responde: (p, txt) => {
        const x = txt.toLowerCase(), q = d(), c = q.clima, j = this.job;
        const posto = q.road.stops.filter((e) => e.kind === 'station' && e.s > q.rig.s).sort((a, b) => a.s - b.s)[0];
        const carga = `${Math.ceil(100 - q.goods)}%`;
        if (/posto|diesel|abastec|combust/.test(x)) return posto ? t('ouro.t.rPosto', 'Tem posto daqui a {n}.', { n: km(posto.s - q.rig.s) }) : t('ouro.t.rSemPosto', 'Não tem mais posto até o destino. Vai com calma.');
        if (/chuv|tempo|clima/.test(x)) return c.chuva(q.rig.s, c.seg(q.hour) + 260) > 0.12 ? t('ouro.t.rChuva', 'Vem chuva na próxima hora. Pista molhada, cuidado.') : t('ouro.t.rSeco', 'Sem chuva na próxima hora.');
        if (/estrada|radar|pista|buraco/.test(x)) {
          const r = q.radars.next(q.rig.s + 5), m = c.chuva(q.rig.s, c.seg(q.hour)) > 0.12 ? t('ouro.t.rMolhada', 'Pista molhada.') : t('ouro.t.rSeca', 'Pista seca.');
          return r ? t('ouro.t.rRadar', '{m} Tem radar de {v} daqui a {n}, tira o pé.', { m, v: r[1], n: km(r[0]) }) : t('ouro.t.rLivre', '{m} Não vi radar por aí.', { m });
        }
        if (p === 'socorro' || p === 'oficina') return q.rig.dmg > 60 ? t('ouro.t.rGrave', 'Pelo que o painel mostra, está feio. Pare no acostamento e chame o guincho.') : t('ouro.t.rLeve', 'O caminhão ainda roda: está em {n}. Passe na oficina do próximo posto.', { n: `${Math.ceil(100 - q.rig.dmg)}%` });
        if (/carga|bem|inteir/.test(x)) return q.goods > 1 ? t('ouro.t.rCargaMal', 'Aqui aparece a carga em {n}. Cuida para não piorar.', { n: carga }) : t('ouro.t.rCargaBem', 'Carga inteira por aqui. Bom trabalho.');
        if (/paga|valor|frete|dinheiro/.test(x) && j) return t('ouro.t.rPaga', 'O frete está em {n}, chegando com a carga inteira.', { n: reais(j.pay) });
        if (/atras|demor/.test(x)) return t('ouro.t.rAtraso', 'Tudo bem, faltam {n} km. Melhor chegar tarde do que bater.', { n: this.leftKm() });
        if (/falta|cheg|longe|onde|km/.test(x) && j) return t('ouro.t.rFalta', 'Faltam {n} km até {c}. Estamos esperando.', { n: this.leftKm(), c: TOWNS[j.to] });
        return t('ouro.t.rOk', 'Recebido. Quando parar, me conta melhor.');
      },
    }));
    this.hud?.novas(0);
    tel.aviso = (n) => this.hud?.novas(n);
    return tel;
  }
  /** as emissoras do jogador; o jogo espera com o painel aberto */
  private radios(): void {
    if (this.stage !== 'dirigir' || this.paused || !this.hud) return;
    this.paused = true;
    motor.stop();
    cala();
    this.honk(false);
    this.hud.held.gas = this.hud.held.brake = false;
    const ov = this.overlay('');
    let aberto = true;
    const fecha = () => {
      if (!aberto) return;
      aberto = false;
      solta();
      ov.remove();
      this.paused = false;
      this.last = performance.now();
    };
    const solta = pushBack(fecha);
    painelRadio(ov, fecha);
  }
  /** foto da cena sem os botões */
  private photo(): void {
    const cv = this.cv;
    if (!cv || !this.drive) return;
    this.paint(0.001);
    snap(cv, this.wrap);
  }
  private card(k: 'driver' | 'cargo'): ReturnType<HudOn['card']> {
    const d = this.drive!;
    const s = this.sv!;
    const j = this.job!;
    const min = Math.floor(this.sec / 60);
    if (k === 'driver')
      return {
        title: s.firm?.name || t('ouro.driver', 'Motorista'),
        face: host().cast.me(46),
        bars: [[t('ouro.c.energia', 'Disposição'), corpoDe(s).e], [t('ouro.c.sede', 'Sede e fome'), corpoDe(s).s]],
        rows: [
          [t('ouro.trips2', 'Entregas feitas'), String(s.trips)],
          [t('ouro.kms2', 'Rodados na vida'), `${fmt(Math.round(s.km + d.rig.s / 1000))} km`],
          [t('ouro.kmnow', 'Rodados hoje'), `${(d.rig.s / 1000).toFixed(1)} km`],
          [t('ouro.wheel', 'Ao volante'), `${min}:${String(Math.floor(this.sec % 60)).padStart(2, '0')}`],
          [t('ouro.damage', 'Avaria'), `${Math.round(d.rig.dmg)}%`],
        ],
        note: t('ouro.trips.why', 'A entrega entra na conta quando a carga é descarregada.'),
      };
    return {
      title: cargoName(j.leva ?? j.cargo),
      pic: cargoPic(j.leva ?? j.cargo, 46),
      ...(d.amarra.tem ? { bars: [[t('ouro.cintas', 'Cintas'), 1 - d.amarra.folga]] as [string, number][] } : {}),
      rows: [
        [t('ouro.weight', 'Peso'), `${d.tons} t`],
        [t('ouro.to', 'Destino'), TOWNS[j.to]],
        [t('ouro.left', 'Faltam'), `${d.leftKm.toFixed(d.leftKm < 100 ? 1 : 0)} km`],
        [t('ouro.whole', 'Carga inteira'), `${100 - Math.round(d.goods)}%`],
        [t('ouro.pays', 'Paga'), reais(j.pay)],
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
    cala();
    this.hud!.set('nada');
    d.ctl.gas = d.ctl.cruise = d.ctl.steer = 0;
    d.jobKey = -1;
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
      convoy: (j, code, lead, n) => void this.junto(j, code, lead, n),
    });
    this.office.open();
    this.stage = 'patio';
    music.play('menu');
    this.wrap.dataset.st = 'patio';
    this.fit();
    await sh.open();
    if (this.dead || this.drive !== d || this.stage !== 'patio') return;
    this.yardReady = true;
    // comboio nascido no mural acaba na entrega: cada um volta a escolher o seu frete
    if (this.solto) {
      this.solto = false;
      const { net } = this;
      this.net = null;
      net?.close();
      d.mates?.dispose();
      d.mates = null;
    }
    // de volta ao pátio com a carroceria dele, vazia e no lugar
    this.drive?.wear(this.sv!.look);
    if (this.net?.lead) this.net.say({ day: s.day, town: s.town, job: null, s: 0 });
    this.offer();
  }
  /** no comboio, quem não lidera espera o frete por cima da tela da empresa */
  private waitEl: HTMLElement | null = null;
  private board(): void {
    const { net } = this;
    this.waitEl?.remove();
    this.waitEl = null;
    if (!net || net.lead) return;
    const el = (this.waitEl = document.createElement('div'));
    el.className = 'ot-ov ot-await';
    el.innerHTML = `<div class="ot-clip"><h2>${esc(t('ouro.wait', '{n} está escolhendo o frete', { n: net.boss?.name ?? '' }))}</h2>${this.crew()}<div class="ot-btns"><button class="ot-take ghost" data-touch-ignore>${esc(t('gb.back', 'Voltar'))}</button></div></div>`;
    el.querySelector('button')!.addEventListener('click', () => this.menu());
    this.wrap.appendChild(el);
  }
  /** quem está no comboio */
  private crew(): string {
    const { net } = this;
    return `<div class="ot-crew">${net!.peers.map((p) => `<span class="${p.id === net!.net.me.id ? 'me' : ''}">${H3I.truck}${esc(p.name)}</span>`).join('')}</div>`;
  }
  get firm(): string {
    return firmOf(this.sv, this.file.slots.indexOf(this.sv)).name;
  }
  /** motor do caminhão em uso */
  private tune(): void {
    const d = this.drive!;
    d.engine = d.rig.engine = new Driveline(comMarchas(marchasOf(mine(this.sv!))), Math.min(1.5, statsOf(mine(this.sv!)).cv / 440) * wearFx(wearOf(mine(this.sv!))).power);
    this.worn = d.rig.s;
    this.burnt = d.fuel;
    this.whole = Math.round(d.goods);
    this.told = -9;
    this.lame();
    this.grime();
  }
  /** até onde da estrada, e com quanto diesel, o desgaste já foi contado */
  private worn = 0;
  /** estrago da carga já avisado */
  private whole = 0;
  private told = -9;
  private burnt = 1;
  private useT = 0;
  /** a estrada suja e gasta o caminhão; sujeira e motor cansado bebem um pouco mais */
  private use(): void {
    const d = this.drive!;
    const o = mine(this.sv!);
    d.pneu = wearOf(o).pneu;
    const km = Math.min(0.5, Math.max(0, d.rig.s - this.worn) / 1000);
    this.worn = Math.max(this.worn, d.rig.s);
    if (km) {
      o.dirt = soil(o.dirt ?? 0, km, d.rain > 0.2 ? 'chuva' : 'seco');
      drain(wearOf(o), km, d.tons / 30);
    }
    const spent = Math.max(0, this.burnt - d.fuel);
    d.fuel = Math.max(0, d.fuel - Math.min(0.02, spent) * (dirtFx(o.dirt ?? 0).fuel * wearFx(wearOf(o)).fuel * thirst(o) - 1));
    this.burnt = d.fuel;
    this.lame();
    this.grime();
  }
  /** roda empenada puxa e segura */
  private lame(): void {
    const fx = wearFx(wearOf(mine(this.sv!)));
    this.drive!.rig.pull = fx.pull;
    this.drive!.rig.drag = fx.drag;
  }
  private grime(): void {
    this.drive!.sujeira = mine(this.sv!).dirt ?? 0;
    this.drive!.truck.paint.grime(mine(this.sv!).dirt ?? 0, this.drive!.rain * 0.8);
  }
  private set(s: Stage): void {
    this.stage = s;
    if (s !== 'dirigir') this.tel?.fecha();
    // na estrada quem manda é o rádio do caminhão; no pátio e nas telas da empresa, a música do jogo
    if (s === 'patio') music.play('menu');
    else if (s === 'dirigir' && !this.radio) music.play(null);
    if (this.drive) this.drive.espelha = s === 'dirigir';
    this.hud?.set(s);
    this.wrap.dataset.st = s;
    this.wrap.classList.remove('ot-incab');
  }
  async take(j: Job, at = 0): Promise<void> {
    if (this.stage !== 'patio') return;
    const d = this.drive!;
    this.set('nada');
    const sh = this.shut();
    this.yardReady = false;
    this.waitEl?.remove();
    this.waitEl = null;
    this.office?.close();
    d.wear(this.sv!.look);
    // carroceria leva menos que a carreta e recebe na mesma proporção
    this.job = aboard(this.sv!.look, j);
    this.sec = 0;
    const { net } = this;
    if (net) {
      this.netJob = j.seed;
      this.part = 1 - at / (j.km * 1000);
      if (net.lead) net.say({ day: this.sv!.day, town: this.sv!.town, job: j, s: START });
    }
    if (swaps(this.sv!.look, j.cargo)) notify(t('ouro.nofit', 'Essa carga não cabe na sua carroceria: você vai com a carreta da empresa.'), { icon: 'warning' });
    await d.open(j, at || null, (k) => sh.set(k), net ? Math.max(0, net.peers.findIndex((p) => p.id === net.net.me.id)) : -1);
    // mãos e cabine prontas com a cortina ainda fechada
    await this.bracos().catch(() => {});
    if (this.drive !== d) return;
    await d.aquece(this.wrap.clientWidth || 1, this.wrap.clientHeight || 1);
    if (this.drive !== d) return;
    if (this.dead || !this.drive) return;
    this.tune();
    if (net) {
      // comboio: todos já carregados e engatados, um do lado do outro
      for (const id of net.looks.keys()) this.dressMate(id);
      d.rig.dmg = 0;
      this.road();
      await sh.open();
      this.last = performance.now();
      return;
    }
    d.setShift(false);
    d.rig.dmg = 0;
    d.view = 'carga';
    d.ctl.brake = 1;
    d.pose(1, true);
    d.loadTo = 1;
    this.set('carga');
    this.keep();
    this.skipBtn();
    await sh.open();
    this.last = performance.now();
    sfx.thunk();
  }
  private skipBtn(): void {
    this.hud!.action({ icon: 'play', label: t('ouro.skip', 'Pular') });
  }
  /** pé na estrada (`loose`: a carreta ficou atrás, falta engatar de ré; `again`: voltou a uma viagem guardada) */
  private road(loose = false, again = false): void {
    const d = this.drive!;
    d.setShift(false);
    this.set('dirigir');
    this.temporal = false;
    this.corpo ??= new Medidores(this.wrap, corpoDe(this.sv!), undefined, this.wrap.querySelector<HTMLElement>('.ot-corpo'));
    if (!d.bracos) void this.bracos();
    d.ctl.brake = 0;
    d.ctl.sel = 1;
    d.hand = d.hazard = false;
    d.blink = d.ret = 0;
    d.view = VIEWS[this.sv!.cam] ?? 'fora';
    d.pose(1, true);
    this.keep();
    this.hintK = '';
    if (loose) return this.hint(99);
    if (again) return void notify(t('ouro.resumed', 'Viagem retomada: faltam {n} km até {c}.', { n: this.leftKm(), c: TOWNS[this.job!.to] }), { icon: 'rocket' });
    // quem saiu antes avisa no grupo o que vem pela frente
    {
      const r = this.drive!.radars.next(this.drive!.rig.s + 5), T = this.telefone();
      if (r) T.msg('grupo', t('ouro.t.gRadar', 'Pessoal, tem radar de {n} logo na saída. Cuidado.', { n: r[1] }), T.nomeDe('colega'));
    }
    this.telefone().msg('empresa', t('ouro.t.saida', 'Carga de {c} liberada para {n}. Paga {v}. Boa viagem.', { c: cargoName(this.job!.cargo), n: TOWNS[this.job!.to], v: reais(this.job!.pay) }));
    speak(t('ouro.go', 'Carregado! Boa viagem até {n}.', { n: TOWNS[this.job!.to] }));
    notify(t('ouro.go', 'Carregado! Boa viagem até {n}.', { n: TOWNS[this.job!.to] }), { icon: 'rocket' });
  }

  private leftKm(): string {
    const d = this.drive!;
    return Math.max(0, (d.road.L - d.rig.s) / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  }

  private hintT = 0;
  private hintK = '';
  /** um recado por vez, trocado quando a manobra muda de passo: setas → pôr a ré → encaixar */
  private hint(dt: number): void {
    const d = this.drive!;
    const a = d.aim;
    const k = d.trava.perto ? 'volte' : !a ? '' : a === 'setas' ? 'setas' : d.ctl.sel! < 0 ? 'pino' : 'marcha';
    this.hud!.nudge(k === 'marcha');
    this.hintT += dt;
    if (k === this.hintK && this.hintT < 14) return;
    this.hintK = k;
    this.hintT = 0;
    if (!k) return;
    const s = k === 'volte' ? t('ouro.needCart', 'Volte: a carreta ficou para trás. Sem ela o frete não sai.') : k === 'setas' ? t('ouro.arrows2', 'Leve o caminhão até a frente da carreta.') : k === 'marcha' ? t('ouro.putR', 'Pare e ponha a marcha em R.') : t('ouro.back', 'Dê ré devagar até a carreta.');
    this.swap(s, 'warning');
  }
  /** aviso que toma o lugar do anterior */
  private swap(s: string, icon: 'warning' | 'rocket'): void {
    clearNotify();
    setNotifyAlign('center');
    speak(s);
    this.noteOff = notify(s, { icon, ms: 5000 });
    this.noteT = 5;
  }
  /** o aviso do meio sai pelo relógio do jogo (com a máquina lenta ele ficava parado na tela) */
  private noteOff: (() => void) | null = null;
  private noteT = 0;
  private retDito = false;
  /** o farol já passou pelo alto: o próximo toque depois da milha apaga */
  private farolVolta = false;
  /** já falou do acidente que vem */
  private avisado = false;
  private temporal = false;
  /** o que o rádio e a experiência avisam sobre o tempo: cada dica aparece uma vez na vida da transportadora */
  private ceu(): void {
    const d = this.drive!;
    const s = this.sv!;
    const uma = (k: string, txt: string) => {
      s.dicas ??= [];
      if (s.dicas.includes(k) || this.noteT > 0) return;
      s.dicas.push(k);
      this.swap(txt, 'warning');
    };
    const q = d.clima.falta(Math.max(0, d.rig.s), d.clima.seg(d.hour));
    if (q !== null && !this.temporal) {
      this.temporal = true;
      chiado(1.8);
      this.swap(t('ouro.temporal', 'Alerta de tempestade a {n} km. Diminua ou espere passar num posto.', { n: (q / 1000).toFixed(1) }), 'warning');
    }
    if (d.nevoa > 0.4 && d.aceso) uma('nevoa', d.alto ? t('ouro.nevoaAlta', 'Farol alto bate na névoa e volta no olho. Use o baixo.') : t('ouro.nevoa', 'Névoa: farol baixo e distância. O de milha ajuda mais.'));
    if (d.boia.perto > 0.35 && d.rig.v > 12) uma('agua', t('ouro.aquaplana', 'Água na pista: tire o pé e segure reto. Não freie forte.'));
  }
  /** o pino encaixou */
  private hooked(): void {
    const d = this.drive!;
    d.ctl.gas = 0;
    d.ctl.sel = 1;
    this.hud!.nudge(false);
    this.hud!.held.gas = false;
    sfx.thunk();
    this.swap(t('ouro.hooked', 'Engatado! Siga a estrada até {n}.', { n: TOWNS[this.job!.to] }), 'rocket');
    this.keep();
  }

  /* ------------------------------ chegada ------------------------------ */
  private antesHeli: View = 'fora';
  private act(): void {
    const d = this.drive!;
    if (this.stage === 'carga' || this.stage === 'fim') return d.skip();
    if (this.stage === 'amarra') return this.aperta?.toque();
    if (this.stage !== 'dirigir') return;
    if (d.lost || this.manca) return this.rescue();
    if (d.fuel <= 0) return this.tank(0.3, 260);
    if (!this.arrived) {
      const vaga = this.vaga;
      if (vaga) return void this.encosta(vaga);
      const g = this.pump;
      if (g) return this.tank(1, g);
      if (this.bamba) return void this.reaperta();
      const p = d.pedido;
      if (!p) {
        if (d.heli) (d.heli = false), (d.view = this.antesHeli);
        else if (d.temHeli) (this.antesHeli = d.view), (d.view = 'fora'), (d.heli = true);
        return;
      }
      // rádio: chiado, legenda com a rodovia e o quilômetro, e o guincho sai da base
      d.comunica();
      chiado(2.4);
      clearNotify();
      setNotifyAlign('center');
      this.noteOff = notify(t('ouro.comunicado', '{br}, km {km}: veículo quebrado no acostamento. Guincho a caminho.', { br: p.br, km: p.km }), { icon: 'warning', ms: 6500 });
      this.noteT = 6.5;
      return;
    }
    this.manobra = d.precisao;
    this.set('fim');
    d.view = 'descarga';
    d.ctl.gas = d.ctl.steer = d.ctl.cruise = 0;
    d.ctl.brake = 1;
    d.unload();
    sfx.thunk();
    this.skipBtn();
  }
  /** quão bem encostou, 0 a 1: paga até 12% a mais */
  private manobra = 0;
  get arrived(): boolean {
    const d = this.drive!;
    return d.park === 1 && Math.abs(d.rig.v) < 0.6;
  }
  /** diesel S10 aqui, em reais por litro */
  private get s10(): number {
    const d = this.drive!;
    const o = d.via?.onde?.(d.rig.s);
    return precoDe(o?.uf ?? '', o?.cidade).s10;
  }
  /** preço para encher, parado num posto (0 = não está num posto ou já está cheio) */
  get pump(): number {
    const d = this.drive!;
    const w = wearOf(mine(this.sv!));
    if ((d.fuel > 0.96 && !bent(w)) || Math.abs(d.rig.v) > 0.6) return 0;
    return d.road.stops.some((q) => q.kind === 'station' && Math.abs(q.s - d.rig.s) < 55) ? Math.ceil((1 - d.fuel) * modelOf(mine(this.sv!).m).tank * this.s10) + rimCost(w) : 0;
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
      this.anota();
      s.money -= pay;
      this.anota(t('ouro.t.posto2', 'Posto de combustível'));
      const w = wearOf(mine(s));
      if (bent(w) && pay >= price) {
        trueRims(w);
        this.lame();
        notify(t('ouro.trued', 'O borracheiro desempenou a roda.'), { icon: 'check' });
      }
      this.keep();
      audio.cash();
      notify(t('ouro.filled', 'Tanque abastecido: −{n}', { n: reais(pay) }), { icon: 'coin' });
    }, 650);
    setTimeout(() => el.remove(), 1500);
  }
  /** fora da pista ou tombado, com o motor bom: endireita barato ou aproveita e conserta tudo */
  /** parado e machucado: pode pedir conserto onde estiver */
  private get manca(): boolean {
    const d = this.drive!;
    return d.rig.dmg >= 100 && Math.abs(d.rig.v) < 0.4 && !this.arrived && !this.vaga;
  }
  private tortaT = 0;
  /** o que a roda empenada faz, em palavras: '' = nenhuma */
  private torta(): string {
    const p = this.drive!.rig.pull;
    if (!bent(wearOf(mine(this.sv!)))) return '';
    return Math.abs(p) < 0.03 ? t('ouro.torta0', 'Roda de trás empenada: o caminhão anda preso.') : p > 0 ? t('ouro.tortaE', 'Roda empenada: o caminhão puxa para a esquerda.') : t('ouro.tortaD', 'Roda empenada: o caminhão puxa para a direita.');
  }
  /** defeito que muda a direção nunca fica sem explicação: avisa na hora e repete enquanto ninguém arruma */
  private avisaTorta(dt: number): void {
    if (!bent(wearOf(mine(this.sv!)))) return void (this.tortaT = 0);
    if (this.tortaT <= 0) this.tortaT = 20;
    if ((this.tortaT -= dt) > 0) return;
    this.tortaT = 75;
    if (this.arrived || this.brokeT >= 0) return;
    const m = `${this.torta()} ${t('ouro.tortaComo', 'Pare e chame o socorro, ou passe no borracheiro do posto.')}`;
    speak(m);
    notify(m, { icon: 'warning' });
  }
  private rescue(): void {
    const d = this.drive!;
    const s = this.sv!;
    const dano = Math.round(d.rig.dmg);
    const torta = this.torta();
    const [so, tudo] = [80, 80 + this.conserto(dano)];
    if (dano < 4 && !torta) return this.reboca(so, false);
    this.hud!.set('nada');
    const ov = this.overlay(`<div class="ot-clip"><h2>${esc(t('ouro.tow', 'Guincho'))}</h2><p class="ot-say">${esc(`${torta} ${dano >= 50 ? t('ouro.dnMuito', 'Lataria amassada e motor fraco, mas ainda anda.') : dano >= 4 ? t('ouro.dnPouco', 'Lataria amassada. O motor está bom.') : ''} ${t('ouro.oque', 'O que o guincho faz?')}`.trim())}</p>
      <div class="ot-btns"><button class="ot-take" data-tudo data-touch-ignore ${s.money < tudo ? 'disabled' : ''}>${esc(t('ouro.towFix', 'Endireitar e consertar'))} ${reais(tudo)}</button><button class="ot-take ghost" data-so data-touch-ignore>${esc(t('ouro.towOnly', 'Só endireitar'))} ${reais(so)}</button></div></div>`);
    ov.classList.add('side');
    const vai = (preco: number, novo: boolean) => (ov.remove(), this.reboca(preco, novo));
    ov.querySelector('[data-tudo]')!.addEventListener('click', () => vai(tudo, true));
    ov.querySelector('[data-so]')!.addEventListener('click', () => vai(so, false));
  }
  /** preço para deixar novo: lataria, vidro, luzes, rodas e, no fim da escala, o motor */
  private conserto(dano: number): number {
    return Math.round((60 + dano * 7 + (dano >= 100 ? 600 : 0) + rimCost(wearOf(mine(this.sv!)))) / 10) * 10;
  }
  /** conserto completo leva as rodas junto: sai andando reto */
  private desempena(): void {
    trueRims(wearOf(mine(this.sv!)));
    this.lame();
  }
  private reboca(preco: number, novo: boolean): void {
    const d = this.drive!;
    this.anota();
    this.sv!.money = Math.max(0, this.sv!.money - preco);
    this.anota(t('ouro.t.guincho', 'Guincho e conserto'));
    sfx.click();
    const el = document.createElement('div');
    el.className = 'ot-fade';
    this.wrap.appendChild(el);
    setTimeout(() => {
      if (this.drive !== d) return;
      if (novo) d.mend(true), this.desempena();
      d.rescue();
      this.lostT = 0;
      this.hud!.set('dirigir');
      this.keep();
      notify(novo ? t('ouro.fixed', 'Caminhão consertado: −{n}', { n: reais(preco) }) : t('ouro.towedN', 'O guincho endireitou o caminhão: −{n}', { n: reais(preco) }), { icon: novo ? 'check' : 'warning' });
    }, 650);
    setTimeout(() => el.remove(), 1500);
  }
  private brokeT = -1;
  private quase = false;
  /** fumaça preta: avisa antes de fundir, para dar tempo de escolher */
  private avisaMotor(): void {
    const q = this.drive!.rig.dmg;
    if (q < 60) this.quase = false;
    else if (!this.quase && q < 100) {
      this.quase = true;
      const m = t('ouro.quase', 'Motor soltando fumaça. Mais batida forte e ele funde. Pare e chame o socorro.');
      speak(m);
      notify(m, { icon: 'warning' });
    }
  }
  /** batida pesada: guincho pago ou por vídeo; sem isso a viagem acaba */
  private broke(): void {
    const d = this.drive!;
    const s = this.sv!;
    // motor condenado: não tem "só endireitar", só anda com o conserto completo
    const price = 250 + this.conserto(100) + Math.round(Math.max(0, d.road.L - d.rig.s) / 1000) * 5;
    const poor = s.money < price;
    this.hud!.set('nada');
    const was = d.view;
    d.showWreck();
    const ov = this.overlay(`<div class="ot-clip"><h2>${esc(t('ouro.fundiu', 'O motor fundiu.'))}</h2><p class="ot-say">${esc(t('ouro.fundiuComo', 'Foram batidas demais e ele parou de vez. O conserto completo troca motor, lataria, vidro, luzes e rodas.'))}</p>
      <div class="ot-btns"><button class="ot-take" data-tow data-touch-ignore ${poor ? 'disabled' : ''}>${esc(t('ouro.towFull', 'Guincho e conserto'))} ${reais(price)}</button>${host().ad?.ready() ? `<button class="ot-take ad" data-ad data-touch-ignore>${esc(t('ouro.towAd', 'Guincho por vídeo'))}</button>` : ''}</div>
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
        d.mend(true);
        this.desempena();
        d.setShift(false);
        d.view = was;
        d.rescue();
        this.brokeT = -1;
        this.hud!.set('dirigir');
        this.keep();
        notify(pay ? t('ouro.fixed', 'Caminhão consertado: −{n}', { n: reais(pay) }) : t('ouro.fixed0', 'Caminhão consertado.'), { icon: 'check' });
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
    const b = bill(this.part < 1 ? { ...j, pay: Math.round(j.pay * this.part), km: j.km * this.part } : j, Math.max(d.rig.dmg, d.goods), this.sec);
    this.set('conta');
    // as multas saem do que o frete pagou
    const fine = Math.min(this.fines, b.total);
    this.fines = 0;
    b.total -= fine;
    this.use();
    const o = mine(s);
    const fx = dirtFx(o.dirt ?? 0);
    // batida também gasta as peças
    if (d.rig.dmg > 3) tire(wearOf(o), d.rig.dmg * 0.12);
    const tip = Math.round(b.base * fx.tip);
    b.total += tip;
    const vagaP = Math.round((b.base * 0.12 * this.manobra) / 10) * 10;
    b.total += vagaP;
    const near = Math.round(b.base * (localK(s.co, -1, j.to) - 1));
    b.total += near;
    const fined = fx.plate && Math.random() < 0.35 ? addFine(s, 'placa', TOWNS[j.to]) : null;
    this.anota();
    s.money += b.total;
    this.anota(t('ouro.t.frete', 'Frete para {n}', { n: TOWNS[j.to] }));
    note(s, 'own', b.total);
    const dock = dockFines(s, b.total);
    s.trips++;
    s.km += j.km;
    if (!this.net || this.net.lead) {
      s.town = j.to;
      s.day++;
    }
    if (!this.net) s.trip = null;
    this.part = 1;
    s.co.xp += b.total;
    o.km = (o.km ?? 0) + paperOf(j);
    o.made = (o.made ?? 0) + b.total;
    ficou(o);
    if (j.rigs) s.co.trens = [...(s.co.trens ?? []).slice(-19), j.id];
    s.co.road += this.sec;
    if (j.gold) s.co.gold++;
    s.co.won = s.co.won.filter((q) => q.id !== j.id);
    this.keep();
    const coins = 20 + Math.round(j.km * 4);
    addCoins(coins);
    reportRun({ game: 'ouro', score: b.total, coins, durationSec: Math.round(this.sec), won: true, stats: { distance: Math.round(j.km * 1000) } });
    audio.cash();
    const line = (a: string, v: number) => (v ? `<div class="ot-line"><span>${esc(a)}</span><span>+${reais(v)}</span></div>` : '');
    const ov = this.overlay(`<div class="ot-clip"><h2>${esc(t('ouro.done', 'Entrega em {n}', { n: TOWNS[j.to] }))}</h2><div class="ot-stars">${[1, 2, 3].map((i) => `<span class="${i <= b.stars ? '' : 'no'}">${H3I.star}</span>`).join('')}</div>
      ${line(`${cargoName(j.cargo)} · ${j.km.toFixed(1)} km`, b.base)}${line(t('ouro.care', 'Carga inteira'), b.care)}${line(t('ouro.time', 'No prazo'), b.time)}${line(t('ouro.manobra', 'Manobra {n}%', { n: Math.round(this.manobra * 100) }), vagaP)}${line(t('ouro.tip', 'Caminhão limpo'), tip)}${line(t('ouro.near', 'Escritório na cidade'), near)}${fine ? `<div class="ot-line"><span>${esc(t('ouro.fines', 'Multas de radar'))}</span><span>−${fmt(fine)}</span></div>` : ''}${dock ? `<div class="ot-line"><span>${esc(t('ouro.f.part', 'Parcela de multa'))}</span><span>−${fmt(dock)}</span></div>` : ''}
      <div class="ot-line sum"><span>${esc(t('ouro.total', 'Total'))}</span><span>${reais(b.total - dock)}</span></div>${fined ? `<p class="ot-say">${esc(t('ouro.f.plate', 'Placa suja: multa de {n}. Lave o caminhão!', { n: fmt(fined.due) }))}</p>` : ''}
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
      this.pauseEl = this.pauseBack = null;
      this.last = performance.now();
      return;
    }
    this.keep();
    motor.stop();
    cala();
    this.honk(false);
    this.hud.held.gas = this.hud.held.brake = false;
    const el = (this.pauseEl = document.createElement('div'));
    el.className = 'ot-pz';
    this.wrap.appendChild(el);
    this.pauseMenu();
  }
  /** Continuar, Ajustes, Menu principal, Salvar e sair */
  private pauseMenu(): void {
    const el = this.pauseEl!;
    const bt = (k: string, c: string, s: string) => `<button class="ot-pb ${c}" data-k="${k}" data-touch-ignore>${esc(s)}</button>`;
    el.innerHTML = `<div><h2>${esc(t('gb.paused', 'Pausa'))}</h2><p>${esc(`${TOWNS[this.job!.to]} · ${this.leftKm()} km`)}</p>${bt('go', 'go', t('gb.continue', 'Continuar'))}${bt('set', '', t('sm.settings', 'Ajustes'))}${bt('home', 'home', t('ouro.mainMenu', 'Menu principal'))}${bt('out', 'out', t('gb.saveExit', 'Salvar e sair'))}</div>`;
    el.querySelectorAll<HTMLElement>('[data-k]').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.click();
        const { k } = b.dataset;
        if (k === 'go') this.pause(false);
        else if (k === 'set') this.pauseSet();
        else {
          // "Salvar e sair" guarda a viagem no ponto exato e volta para as empresas; "Menu principal" larga o frete e abre as cargas
          if (k === 'out' || this.net) return this.menu();
          if (!b.classList.contains('certeza')) return void (b.classList.add('certeza'), (b.textContent = t('ouro.pz.sure', 'Largar o frete? Toque de novo')));
          const s = this.sv!;
          this.leave();
          s.trip = null;
          s.day++;
          store(this.file);
          void this.start(s);
        }
      }),
    );
  }
  private pauseSet(): void {
    const el = this.pauseEl!;
    el.innerHTML = '<div class="aj"></div>';
    const c = el.firstElementChild as HTMLElement;
    const draw = () => (c.innerHTML = `<div class="ot-2c"><div>${somHtml()}</div><div>${graficoHtml()}</div></div><button class="ot-pb" data-back data-touch-ignore>${esc(t('gb.back', 'Voltar'))}</button>`);
    draw();
    ouveAjustes(c, draw);
    const back = (this.pauseBack = () => {
      this.pauseBack = null;
      this.pauseMenu();
    });
    c.addEventListener('click', (e) => (e.target as HTMLElement).closest('[data-back]') && (sfx.click(), back()));
  }
  private pauseBack: (() => void) | null = null;
  /** o gráfico mudou (aplicado, testado ou desfeito): a nitidez na hora; o resto é montado de novo no mesmo ponto da estrada */
  private novoGrafico(): void {
    this.gov.setMode(loadMode());
    this.fit();
    if (this.stage === 'dirigir' && !this.net) return void ((this.pauseBack = null), this.again());
    if (this.stage === 'nada' || this.stage === 'patio') bus.emit('ouro-refazer');
  }
  /** fecha a cena e volta à viagem guardada */
  private async again(): Promise<void> {
    const s = this.sv!;
    this.leave();
    this.gov.setMode(loadMode());
    await this.start(s);
  }

  /* ------------------------------ laço ------------------------------ */
  private loop = (now: number): void => {
    this.raf = requestAnimationFrame(this.loop);
    const el = now - this.last;
    this.last = now;
    const d = this.drive;
    if (!d || this.hold || (this.paused && !this.net) || this.stage === 'nada') return;
    const w0 = performance.now();
    const dt = Math.min(0.1, Math.max(0.001, el / 1000));
    if (d.engine) d.engine.box = manual() ? 'h' : 'auto';
    if (this.stage === 'patio') this.office?.frame(dt);
    else for (let i = 0; i < this.speedup; i++) this.step(dt);
    this.paint(dt);
    // na cabine, a nitidez extra é a primeira a ceder; só sem ela o nível do jogo entra na conta
    if (this.stage !== 'patio' && d.view === 'cabine') this.extra.sample(el);
    if (!this.extra.x || d.view !== 'cabine' || el < 21) this.gov.sample(el, performance.now() - w0);
  };
  /** chave de partida: desliga o motor de verdade; ligar leva um segundo */
  private key(): void {
    const d = this.drive!;
    if (d.engine.running) {
      d.engine.running = false;
      d.ctl.cruise = 0;
      sfx.thunk();
    } else this.crank();
  }
  private crank(): void {
    const d = this.drive!;
    if (d.crank > 0 || d.engine.running || d.fuel <= 0 || d.broken) return;
    d.crank = 0.7;
    toca('partida', 0.7);
  }
  private window(): void {
    const d = this.drive!;
    d.window = d.window > 0.5 ? 0 : 1;
    d.truck.sw.press = 0.3;
    sfx.click();
  }
  /** parado no pátio do posto: descer, abastecer, lavar… (posto/parada.ts) */
  posto: Posto | null = null;
  private branco = document.createElement('div');
  private postoT = 0;
  /** onde saiu do posto: não abre de novo sozinho antes de andar 30 m */
  private postoS = -1e9;
  private get vaga(): Stop | null {
    const { rig, road } = this.drive!;
    if (Math.abs(rig.v) > 0.3 || !rig.coupled || this.arrived || this.job === null) return null;
    return road.stops.find((q) => q.kind === 'station' && Math.abs(q.s - rig.s) < (q.half ?? 62) - 8 && rig.lat * q.side > road.half + 2.2) ?? null;
  }
  private async encosta(stop: Stop): Promise<void> {
    const d = this.drive!;
    this.set('posto');
    d.ctl.gas = d.ctl.steer = d.ctl.cruise = 0;
    d.ctl.brake = 1;
    const { Posto } = await import('./posto/parada');
    if (this.drive !== d || this.stage !== 'posto') return;
    const s = this.sv!;
    this.posto = new Posto({
      drive: d, renderer: this.r!, wrap: this.wrap, slot: s, stop, tier: this.gov.tier,
      sujo: (v) => (v === undefined ? (mine(s).dirt ?? 0) : ((mine(s).dirt = v), this.use(), v)),
      bomba: () => this.pump,
      enche: (g) => this.tank(1, g),
      guarda: () => this.keep(),
      sai: () => this.larga(),
      tel: { troca: () => this.telefone().troca(), guarda: () => this.tel?.aberto && this.tel.fecha(), aberto: () => !!this.tel?.aberto, qr: () => this.tel?.qrVirado ?? null },
    });
  }
  /** energia e sede (posto/energia.ts) */
  private corpo: Medidores | null = null;
  /** mãos do motorista escolhido no volante */
  private async bracos(): Promise<void> {
    const d = this.drive!;
    d.bracos?.dispose();
    d.bracos = null;
    const { Bracos } = await import('./posto/bracos');
    const b = await Bracos.make(d, this.sv?.firm?.face ?? -1, this.gov.tier);
    if (this.drive !== d) return b.dispose();
    d.bracos = b;
  }
  /** cintas (amarra.ts): parado e com folga, dá para descer e reapertar */
  private aperta: Reaperta | null = null;
  private corCinta = 'verde';
  private get bamba(): boolean {
    const d = this.drive!;
    return d.amarra.tem && d.amarra.folga > 0.2 && Math.abs(d.rig.v) < 0.3 && d.rig.coupled && d.load === 1 && !this.net && !d.road.bridgeAt(d.rig.s) && !d.road.bridgeAt(d.rig.s - 14);
  }
  private avisaCinta(): void {
    const a = this.drive!.amarra;
    const c = a.tem ? a.cor : 'verde';
    this.hud!.cintas(c === 'verde' ? '' : c);
    if (c === this.corCinta) return;
    const pior = c === 'vermelho' || (c === 'amarelo' && this.corCinta === 'verde');
    this.corCinta = c;
    if (pior) this.swap(c === 'vermelho' ? t('ouro.cintaV', 'Cintas bambas! A carga está dançando e pode cair. Pare e reaperte.') : t('ouro.cintaA', 'A carga assentou e as cintas afrouxaram. Pare no acostamento e reaperte.'), 'warning');
  }
  private async reaperta(): Promise<void> {
    const d = this.drive!;
    this.set('amarra');
    this.hud!.action(null);
    d.ctl.gas = d.ctl.steer = d.ctl.cruise = 0;
    d.ctl.brake = 1;
    const [{ Reaperta }, { eu }] = await Promise.all([import('./reaperta'), import('./posto/elenco')]);
    const r = await Reaperta.make(d, d.amarra, await eu(this.sv?.firm?.face ?? -1), this.gov.tier < 1);
    if (this.drive !== d || this.stage !== 'amarra') return r.dispose();
    this.aperta = r;
    r.onFim = () => {
      this.fechaCinta();
      this.set('dirigir');
      this.fit();
      d.ctl.brake = 0;
      this.swap(t('ouro.cintaOk', 'Cintas firmes. Pode seguir.'), 'rocket');
    };
  }
  private fechaCinta(): void {
    this.aperta?.dispose();
    this.aperta = null;
  }
  private larga(): void {
    this.posto?.fecha();
    this.posto = null;
    if (this.stage !== 'posto') return;
    this.postoS = this.drive!.rig.s;
    this.postoT = 0;
    this.drive!.ctl.brake = 0;
    this.set('dirigir');
    this.fit();
  }
  paint(dt: number): void {
    const d = this.drive!;
    if (this.stage === 'patio') return this.office?.paint(dt, this.wrap.clientWidth || 1, this.wrap.clientHeight || 1);
    if (this.posto?.pinta(dt, this.wrap.clientWidth || 1, this.wrap.clientHeight || 1)) return;
    d.pose(dt);
    d.render(this.wrap.clientWidth || 1, this.wrap.clientHeight || 1, dt);
    if (this.cv) this.tel?.quadro(dt, this.cv);
    // de tempos em tempos alguém liga no meio da viagem, com assunto de verdade
    if (this.stage === 'dirigir' && this.job && (this.tocaEm -= dt) < 0) {
      this.tocaEm = 420 + Math.random() * 300;
      const q = (['colega', 'cliente', 'empresa'] as const)[this.vezLiga++ % 3], T = this.telefone();
      // o colega de vez em quando liga a cobrar
      T.chama(q, T.assunto(q), q === 'colega' && Math.random() < 0.5);
    }
    // luz alta na cara: a mancha cresce em cima do farol dele e lava a tela
    const q = d.ofusca, b = this.branco;
    if (q.k > 0.01 || b.style.opacity !== '0') {
      b.style.opacity = q.k > 0.01 ? String(Math.min(0.96, q.k)) : '0';
      b.style.background = `radial-gradient(circle at ${(q.x * 100).toFixed(1)}% ${(q.y * 100).toFixed(1)}%, rgba(255,250,232,1) 0, rgba(255,244,214,.86) ${(3 + q.k * 9).toFixed(1)}%, rgba(255,240,205,.42) ${(12 + q.k * 26).toFixed(1)}%, rgba(255,238,200,.12) 78%)`;
    }
  }
  step(dt: number): void {
    const d = this.drive!;
    const hud = this.hud!;
    if (this.stage === 'dirigir') {
      hud.curso(d.rig.curso);
      const i = hud.read();
      const c = d.ctl;
      const ramp = (v: number, on: boolean, up: number) => (on ? Math.min(1, v + dt * up) : Math.max(0, v - dt * 5));
      c.gas = ramp(c.gas, i.gas, 2.2);
      c.brake = ramp(c.brake, i.brake, 2.6);
      // com sono o volante responde devagar, mas responde sempre
      const mole = this.corpo ? cansaco(this.corpo.corpo) : 0;
      c.steer = mole > 0 ? c.steer + (i.steer - c.steer) * Math.min(1, dt * respostaVolante(this.corpo!.corpo)) : i.steer;
      if (Math.abs(d.rig.v) > 0.5 && !this.paused) this.corpo?.passo(dt, d.dark);
      // pisou com o motor desligado: a partida é automática
      if (i.gas && !d.engine.running) this.crank();
      // no comboio a pausa não congela a estrada dos outros: este caminhão freia e vira fantasma
      if (this.paused) {
        c.gas = c.steer = c.cruise = 0;
        c.brake = 1;
      }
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
      } else if (this.wet && d.storm > 0.5 && w.wipe === 2) w.wipe = 3;
      else if (d.rain < 0.05 && this.wet) {
        this.wet = false;
        w.wipe = 0;
      }
    }
    if (d.mates) d.mates.paused = this.paused;
    document.documentElement.dataset.passo = `${this.stage} ${d.view} carga ${d.load.toFixed(1)} ${d.efeitos?.nota ?? ''}`;
    this.radio = d.radio = radio.on;
    radio.som(d.view === 'cabine' ? 0.6 : 0.3);
    d.step(dt);
    this.tell(dt);
    // batida na carga: avisa quanto o frete perdeu
    if (this.job && d.goods > this.whole + 2.5 && this.sec > this.told + 6) {
      this.told = this.sec;
      const lose = bill(this.job, this.whole, 0).total - bill(this.job, d.goods, 0).total;
      this.whole = d.goods;
      if (lose > 0) this.telefone().chama('cliente', t('ouro.t.quebra', 'Fiquei sabendo que a carga bateu. Vou descontar {n} do frete.', { n: reais(lose) }));
      if (lose > 0) notify(t('ouro.hurtLoad', 'Carga danificada: −{n} no frete', { n: reais(lose) }), { icon: 'warning' });
    }
    if (this.stage === 'carga' && d.load === 1) this.road(!d.rig.coupled);
    if (this.stage === 'fim' && d.load === 0) this.pay();
    if (this.stage === 'posto') this.posto?.passo(dt);
    if (this.stage === 'amarra' && this.aperta) {
      this.aperta.passo(dt);
      if (this.aperta) hud.action(this.aperta.pronto ? { icon: 'strap', label: `${t('ouro.apertar', 'Apertar')} ${this.aperta.feito + 1}/3` } : null);
    }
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
    if (this.noteT > 0 && (this.noteT -= dt) <= 0) this.noteOff?.();
    if (!d.rig.coupled) this.hint(dt);
    this.rear();
    this.avisaTorta(dt);
    this.avisaMotor();
    this.beep(dt);
    this.lostT = d.lost ? this.lostT + dt : 0;
    this.wait -= dt;
    if (this.wait <= 0) {
      this.wait = 0.1;
      const help = { icon: 'warning' as const, label: t('gb.rp.callHelp', 'Chamar socorro') };
      mira(d.heli, d.hour, d.heli ? d.rodovia : null, d.rain);
      hud.vida(d.rig.dmg);
      this.ceu();
      this.avisaCinta();
      const vaga = this.vaga;
      this.postoT = vaga && Math.abs(d.rig.s - this.postoS) > 30 && !this.paused ? this.postoT + 0.1 : 0;
      if (vaga && this.postoT > 0.8) return void this.encosta(vaga);
      const gas = vaga ? 0 : this.pump;
      if (vaga) hud.action({ icon: 'fuel', label: t('ouro.p.posto', 'Posto') });
      else hud.action(this.lostT > 2.5 || d.fuel <= 0 || this.manca ? help : this.arrived ? { icon: 'dump', label: t('ouro.unhook', 'Desengatar e descarregar') } : gas ? { icon: 'fuel', label: `${t('ouro.fill', 'Abastecer')} ${reais(gas)}` } : this.bamba ? { icon: 'strap', label: t('ouro.reapertar', 'Reapertar as cintas') } : d.pedido ? { icon: 'radio', label: t('ouro.comunicar', 'Comunicar') } : null);
      if (d.alert?.kind === 'sinistro') {
        if (!this.avisado) this.swap(d.alert.falta === undefined ? t('ouro.sinistro', 'Acidente à frente. Pista com pare e siga: diminua.') : t('ouro.tombado', 'Caminhão tombado à frente. A pista abre em {t}.', { t: `${Math.floor(d.alert.falta / 60)}:${String(Math.floor(d.alert.falta % 60)).padStart(2, '0')}` }), 'warning');
        this.avisado = true;
      } else if (!d.alert) this.avisado = false;
      if (d.fuel < 0.15 && !this.low) {
        this.low = true;
        hud.open(8);
        speak(t('ouro.low', 'Combustível na reserva. Pare no próximo posto.'));
        notify(t('ouro.low', 'Combustível na reserva. Pare no próximo posto.'), { icon: 'warning' });
      } else if (d.fuel > 0.2) this.low = false;
      const g = d.rig.gear < 0 ? 'R' : String(Math.max(1, d.engine.gear));
      const glass = d.truck.glass;
      hud.show(
        { marchas: manual() ? d.engine.o.gears.length : 0, marcha: d.ctl.sel! < 0 ? -1 : d.ctl.sel === 0 ? 0 : d.engine.gear, kmh: d.kmh, limit: d.limit, gear: g, sel: d.ctl.sel ?? 1, left: d.leftKm, fuel: d.fuel, lamp: d.aceso, alto: d.alto && d.aceso, wipe: glass.wipe, cruise: d.ctl.cruise, ret: d.ret, hand: d.hand, blink: d.blink, hazard: d.hazard, radio: this.radio, air: glass.defrost > 0, key: d.engine.running || d.crank > 0, win: d.window > 0.5, mirror: d.mirror, cab: d.view === 'cabine', hook: d.hookable, alert: d.phone.mode === 2 ? null : d.alert },
        0.1,
      );
    }
    this.saveT += dt;
    if (this.saveT > 6) this.keep();
  }
  /** multas desta viagem */
  private fines = 0;
  private flash(over: number, limit: number): void {
    const v = Math.min(400, 40 + Math.round(over) * 6);
    this.fines += v;
    sfx.print();
    const s = t('ouro.fine', 'Radar: passou do limite de {l}. Multa de {v}.', { l: limit, v: reais(v) });
    speak(s);
    this.swap(s, 'warning');
  }
  /** dois apitinhos quando o radar aparece, e outros dois se chegar perto acima do limite */
  private spot = '';
  private beepT = 0;
  private beep(dt: number): void {
    const d = this.drive!;
    const a = d.phone.mode !== 2 ? d.alert : null;
    if (this.beepT > 0 && (this.beepT -= dt) <= 0) sfx.ding();
    if (!a || a.kind !== 'radar' || a.m > 500) {
      if (!a) this.spot = '';
      return;
    }
    const k = a.over && a.m < 220 ? 'perto' : 'longe';
    if (this.spot === 'perto' || this.spot === k) return;
    this.spot = k;
    sfx.ding();
    this.beepT = 0.18;
  }
  /** quadro da câmera de ré, em cima no meio; os avisos descem para baixo dele */
  private rear(): void {
    const d = this.drive!;
    const on = d.reversing;
    if (on === d.backAt[2] > 0) return;
    const W = this.wrap.clientWidth;
    const w = Math.max(150, Math.min(230, W * 0.2));
    d.backAt = on ? [Math.round((W - w) / 2), 10, Math.round(w), Math.round(w / 2.1)] : [0, 0, 0, 0];
    setNotifyTop(on ? 10 + w / 2.1 + 6 : 12);
  }
  /** conta aos amigos onde estou */
  private tell(dt: number): void {
    const { net } = this;
    const d = this.drive!;
    if (!net || !d.mates) return;
    const out = this.stage === 'dirigir' || this.stage === 'posto' || this.stage === 'fim' || this.stage === 'conta';
    const g = d.mates;
    net.pos(dt, out ? d.jobKey : 0, () => sayRig(d.rig, d.road), () => {
      const c = d.ctl;
      const lit = d.lamp || (d.auto && d.dark > 0.12);
      return (lit ? F.lamp : 0) | (c.brake > 0.05 || d.hand ? F.brake : 0) | (d.hazard || d.blink < 0 ? F.left : 0) | (d.hazard || d.blink > 0 ? F.right : 0) | (d.rig.gear < 0 ? F.back : 0) | (d.rig.coupled ? F.cart : 0) | (g.ghost ? F.ghost : 0);
    });
    if (net.lead && net.offer?.job) net.offer.s = d.rig.s;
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
    if (!this.net && this.job && this.drive && (this.stage === 'dirigir' || this.stage === 'posto' || this.stage === 'carga' || this.stage === 'fim')) s.trip = noteTrip(this.drive, this.job, this.sec, this.fines);
    if (this.drive) (s as Slot & { fuel?: number }).fuel = this.drive.fuel;
    s.last = Date.now();
    store(this.file);
  }
  /** pixels por ponto do mundo (nível) e da cabine (o que o aparelho aguenta a mais; troca no próximo quadro) */
  private sharpen(): void {
    const dpr = window.devicePixelRatio || 1;
    const q = this.gov.tier;
    const world = Math.min(dpr, [1, 1.3, 1.6, 1.9][q]) * this.resK;
    const cab = Math.min(dpr, [1.3, 1.7, 2, 2.4][q]);
    if (this.drive) this.drive.res = { world, cab: world + Math.max(0, cab - world) * this.extra.x };
    else this.r?.setPixelRatio(world);
  }
  private extra = new Extra(() => this.sharpen());
  private fit(): void {
    if (!this.r) return;
    this.sharpen();
    this.r.setSize(this.wrap.clientWidth || 1, this.wrap.clientHeight || 1, false);
    // trocar o tamanho apaga a tela: desenha já, sem esperar o próximo quadro (girar o aparelho dava fundo preto)
    if (this.drive && this.stage !== 'nada') this.paint(0.001);
  }
  private leave(): void {
    this.keep();
    this.posto?.fecha();
    this.posto = null;
    this.corpo?.dispose();
    this.corpo = null;
    const { net } = this;
    this.net = null;
    net?.close();
    clearNotify();
    resetNotifyTop();
    setNotifyAlign('left');
    document.getElementById('nt-root')?.remove();
    cancelAnimationFrame(this.raf);
    this.honk(false);
    this.tel?.fecha();
    this.tel = null;
    radio.desliga();
    this.radio = false;
    this.office?.dispose();
    this.office = null;
    this.waitEl = null;
    this.yardReady = false;
    this.pauseEl?.remove();
    this.pauseEl = this.pauseBack = null;
    this.paused = false;
    mira(false);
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
    this.wrap.querySelectorAll('.ot-ov,.ot-pz,.ot-shut').forEach((e) => e.remove());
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
    this.making?.close();
    this.pop?.();
    this.wrap.remove();
  }
}
