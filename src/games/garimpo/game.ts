/* ============================================================
 *  GARIMPO BRUTO — entrada do jogo (chunk sob demanda).
 *  Fluxo: espaços de save (novo / continuar / apagar, dificuldade) → mapa da semente →
 *  laço: procurar (detector) → cavar → carregar → levar até a lavadora → ouro no ESTOQUE →
 *  caminhão de exportação leva parte e paga → comprar máquinas e melhorias.
 * ============================================================ */
import './garimpo.css';
import * as THREE from 'three';
import { motor } from './sound';
import { t } from '../../i18n';
import { ajudantesControl, ajudantesCount, onAjudantes, setAjudantes } from '../../ui/ajudantes';
import { ExcavSystem } from './excav';
import { rico } from '../../core/teste';
import { addCoins } from '../../core/economy';
import { pushBack } from '../../core/back';
import { audio } from '../../core/audio';
import { tap } from '../../core/haptics';
import { QualityGovernor, loadMode, type Tier } from '../../core/quality';
import { sfx } from '../../3d/common/sfx';
import { reportRun, type MiniGameHandle } from '../../hub/registry';
import { bigMoment, notify, setNotifyAlign, setNotifyTop, resetNotifyTop } from '../../ui/notify';
import { hush, speak } from '../voo/voice';
import { Driver, MinerBot, type BotHost } from './bots';
import { Fire } from './fire';
import { Underground, UG_PRICE, CS as UGCS, WALL_H, type Tool } from './underground';
import { Hud } from './hud';
import { btn, ensureHudDefs, H3I, type H3Icon } from '../../ui/hud3d';
import { camBadge, camLabel, CamViews, type CamCtx, type CamMode as CamView } from './camview';
// FPKIT: 1ª pessoa a pé (câmera da Cozinha: balanço, olho suave em rampa) + pá na mão
import { FpCamera, FpSteps, fpTuning, HeldItem, Reticle, type StepFloor } from '../../3d/fpkit';
import { S as SURF } from '../../3d/model/mats';
import { MAT_GRASS, MAT_MUD, MAT_ROAD, MAT_SAND } from './terrain';
import { IC, type IconKey } from './icons';
import { Arms, gripTo } from '../../3d/model/hands';
import { part, rpoly } from '../../3d/model/mb';
import { pile } from '../../3d/model/parts';
import { drawMap } from './models/cockpit';
import { bakeMap, mapHtml, spreadPins, type Pin } from './map';
import { RI } from './rp/icons';
import { collide, Dozer, Excavator, Heli, makeMachine, newCtl, Pickup, Truck, Worker, type Ctl, type Env, type Kind, type Machine, type Receiver } from './machines';
import { buildExportTruck, buildShovel } from './models';
import { runThumbs, setShopTab, shopBody, TAB_NAME, thingIcon, type ShopTab } from './shop';
import { setLod } from './kit';
import { natureAnisotropy } from '../../3d/nature';
import { decodeTerrain, deleteSlot, encodeTerrain, EXPORT_EVERY, FIRE_EVERY, freshSlot, GOLD_PRICE, loadMeta, loadSlot, writeSlot, type Diff, type SlotSave } from './save';
import { World } from './world';
import { disposeGfxCaches } from './atmos';
import { WaterSystem } from './water/system';
import { ProcSystem } from './proc/system';
import { RpLayer } from './rp'; // RP: vida de garimpeiro (clima, necessidades, diesel, eventos, estrada)
import { Repairs } from './repair'; // CONSERTOS: quebras raras + minijogos de oficina
import { GbNet, newCode, type Me } from './net';
import { awaitInit, KINDS, MpGuest, MpHost, myAvatar, PCOL, type GuestInit } from './mp';
import { fillJoin, fillLobby, inviteCard, pollInvites, type LobbyHandle } from './lobby';
import { openStartMenu } from '../../ui/startmenu';
import { icon } from '../../ui/icons';
import { takePendingGarimpo } from './pending';
import { BAG, CAMP_MONEY, CampBuild, freshCamp } from './start/camp'; // CAMP: começo do zero + obras
import { consumePartySeat, partySeat } from '../../party/contract';
import { reportPlaying, stopPlaying } from '../../party/join';
import { me as socialMe } from '../../social/net';
import { displayName } from '../../services/leaderboard';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const DIFF_NAMES = () => [t('gb.d0', 'Fácil'), t('gb.d1', 'Normal'), t('gb.d2', 'Difícil'), t('gb.d3', 'Muito difícil')];

export interface ShopItem {
  id: string;
  kind?: Kind;
  icon: IconKey;
  name: () => string;
  price: number[];
  max?: number;
}
export const MACHINES: ShopItem[] = [
  { id: 'pickup', kind: 'pickup', icon: 'enter', name: () => t('gb.m.pickup', 'Pickup 4x4'), price: [750], max: 2 },
  { id: 'excavator', kind: 'excavator', icon: 'dig', name: () => t('gb.m.excavator', 'Escavadeira'), price: [6500], max: 2 },
  { id: 'truck', kind: 'truck', icon: 'tip', name: () => t('gb.m.truck', 'Caminhão basculante'), price: [5000], max: 3 },
  { id: 'dozer', kind: 'dozer', icon: 'bladeDown', name: () => t('gb.m.dozer', 'Trator de esteira'), price: [9000], max: 1 },
  { id: 'heli', kind: 'heli', icon: 'water', name: () => t('gb.m.heli', 'Helicóptero com balde'), price: [16000], max: 1 },
];
/** AJUDANTES: chaves da escolha guardada (0 = desligado; máximo = quantos foram contratados) */
const AJ = { drivers: 'garimpo-motoristas', miners: 'garimpo-garimpeiros', ug: 'garimpo-mineiros' } as const;
export const HELPERS: ShopItem[] = [
  { id: 'driver', icon: 'tip', name: () => t('gb.h.driver', 'Motorista (caminhão)'), price: [2500, 3500, 5000] },
  { id: 'miner', icon: 'shovel', name: () => t('gb.h.miner', 'Garimpeiro ajudante'), price: [800, 1400, 2200, 3200] },
];
export const MINE: ShopItem[] = [
  { id: 'mine', icon: 'tracks', name: () => t('gb.mine.open', 'Abrir a mina subterrânea'), price: [UG_PRICE.mine] },
  { id: 'cart', icon: 'tracks', name: () => t('gb.mine.cart', 'Vagoneta'), price: [UG_PRICE.cart, UG_PRICE.cart, UG_PRICE.cart, UG_PRICE.cart] },
  { id: 'ugbot', icon: 'user', name: () => t('gb.mine.bot', 'Mineiro (mina)'), price: [UG_PRICE.bot, UG_PRICE.bot, UG_PRICE.bot, UG_PRICE.bot, UG_PRICE.bot, UG_PRICE.bot] },
];
export const UPGRADES: ShopItem[] = [
  { id: 'shovel', icon: 'shovel', name: () => t('gb.u.shovel', 'Pá melhor'), price: [180, 700, 2200] },
  { id: 'barrow', icon: 'dump', name: () => t('gb.u.barrow', 'Carrinho maior'), price: [140, 600, 1900] },
  { id: 'plant', icon: 'plant', name: () => t('gb.u.plant', 'Lavadora mais rápida'), price: [900, 3500, 11000] },
];
const SHOVEL = [1, 1.4, 1.8, 2.3];
const BARROW = [0.12, 0.18, 0.26, 0.36];
const PLANT_RATE = [0.1, 0.18, 0.3, 0.5];

export function webglOk(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export async function launch(root: HTMLElement, exit: () => void): Promise<MiniGameHandle> {
  const g = new Garimpo(root, exit);
  const code = takePendingGarimpo();
  // grupo (docs/PARTY.md) — gancho do grupo: o líder abre a sala com o código do grupo, os outros entram nela
  const seat = code ? null : partySeat('garimpo');
  if (seat) consumePartySeat('garimpo');
  if (code) g.joinRoom(code);
  else if (seat && seat.host) {
    g.partyCode = seat.code(5, 'ABCDEFGHJKMNPQRSTUVWXYZ23456789');
    g.menu(true);
  } else if (seat) g.joinRoom(seat.code(5, 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'), 50);
  else g.menu();
  return g;
}

const _v = new THREE.Vector3();
/** pá na mão: direção do cabo (do punho para a lâmina) no referencial da câmera */
const HELD_D = new THREE.Vector3(-0.2, -0.22, -0.95).normalize();
const _dg = new THREE.Vector3();
const _dg2 = new THREE.Vector3();
const _dq = new THREE.Quaternion();
const _dd = new THREE.Vector3();
const _dd2 = new THREE.Vector3();
/** quadros do golpe: fase, posição, direção do cabo, 1 = posição do bico no alvo / 0 = do punho no olho */
type DigKey = [number, number, number, number, number, number, number, 0 | 1];
const DIG_FRONT: DigKey[] = [
  [0, 0.27, -0.27, -0.4, -0.2, -0.22, -0.95, 0],
  [0.18, 0.26, -0.26, -0.28, -0.16, -0.42, -0.89, 0],
  [0.42, 0, -0.07, 0, -0.14, -0.72, -0.68, 1],
  [0.56, 0, -0.03, -0.03, -0.14, -0.55, -0.82, 1],
  [0.78, 0.26, -0.42, -0.36, -0.42, -0.2, -0.88, 0],
  [1, 0.27, -0.27, -0.4, -0.2, -0.22, -0.95, 0],
];
const DIG_SIDE: DigKey[] = [
  [0, 0.5, -0.85, -0.2, 0.2, -0.4, -0.88, 0],
  [0.18, 0.5, -0.45, -0.22, 0.26, -0.4, -0.88, 0],
  [0.42, 0, -0.07, 0, -0.34, -0.66, -0.67, 1],
  [0.56, 0, -0.03, -0.03, -0.34, -0.5, -0.8, 1],
  [0.78, 0.55, -0.4, -0.3, -0.38, -0.16, -0.91, 0],
  [1, 0.5, -0.85, -0.2, 0.2, -0.4, -0.88, 0],
];
const _fpv = { x: 0, y: 0, z: 0, speedK: 0, grounded: true, crouchK: 0 };
const _v2 = new THREE.Vector3();
const _ndc = new THREE.Vector2();
const _ray = new THREE.Raycaster();
const _floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

export class Garimpo implements MiniGameHandle, BotHost {
  private wrap: HTMLDivElement;
  private cv: HTMLCanvasElement | null = null;
  private r: THREE.WebGLRenderer | null = null;
  w: World | null = null;
  hud: Hud | null = null;
  sv: SlotSave | null = null;
  slot = -1;
  ms: Machine[] = [];
  worker: Worker | null = null;
  cur: Machine | null = null;
  fire: Fire | null = null;
  /** água: represa, enchente, bombas (water/) */
  water: WaterSystem | null = null;
  /** beneficiamento: bateia, calhas, melhorias da lavadora, rejeitos (proc/) */
  proc: ProcSystem | null = null;
  drivers: Driver[] = [];
  ug: Underground | null = null;
  inMine = false;
  private ugBar: HTMLDivElement | null = null;
  miners: MinerBot[] = [];
  private raf = 0;
  private last = 0;
  private acc = 0;
  private paused = false;
  private destroyed = false;
  private gov: QualityGovernor;
  private resK = 1;
  private popB: (() => void) | null = null;
  private popOv: (() => void) | null = null;
  private ro: ResizeObserver | null = null;
  time = 0;
  // câmera
  private camPos = new THREE.Vector3();
  private camYaw = 0;
  get camYawNow(): number {
    return this.camYaw;
  }
  private lookYaw = 0;
  private lookPitch = 0;
  private lookIdle = 0;
  private camMode = 0;
  /** vista da câmera (1ª pessoa / 3ª atrás / de frente), salva por jogo */
  private views = new CamViews('garimpo');
  /** FPKIT: câmera de 1ª pessoa a pé + pá na mão (viewmodel) */
  private fpc = new FpCamera(fpTuning('survival', { eye: 1.3, pitchMin: -1.25, pitchMax: 0.95 }));
  private fpOn = false;
  private held: HeldItem | null = null;
  private heldRoot: THREE.Group | null = null;
  private fpGrade = 0;
  private fpDump = 0;
  private viewKey = '';
  /** cache: caixa local das máquinas (vista do capô) */
  private hood = new WeakMap<Machine, THREE.Box3>();
  // lavadora / exportação
  private plantSpin = 0;
  get plantSpinK(): number {
    return this.plantSpin;
  }
  private tail = 0;
  private goldToast = 0;
  private goldToastT = 0;
  private exp = { st: 0 as 0 | 1 | 2 | 3, t: 0, seg: 0, d: 0, mesh: null as THREE.Group | null };
  private detOn = true;
  private detBeep = 0;
  private detV = 0;
  private saveT = 0;
  private earned = 0;
  private soldSession = 0;
  private startAt = 0;
  rainOn = false;
  private rainK = 0;
  private hintT = 0;
  private toastEl: HTMLDivElement | null = null;
  private alertEl: HTMLDivElement | null = null;
  env!: Env;
  /* ---------------- online ---------------- */
  /** anfitrião (roda tudo e manda retratos) ou convidado (só mostra e manda entrada) */
  mp: MpHost | MpGuest | null = null;
  /** RP: camada da vida de garimpeiro (rp/index.ts) */
  rp: RpLayer | null = null;
  /** CONSERTOS: quebras, desgaste, peças e minijogos (repair/index.ts) */
  repairs: Repairs | null = null;
  /** CAMP: começo do zero (save novo): objetivos, construções e obras (start/camp.ts) */
  camp: CampBuild | null = null;
  /** CAMP: construção pronta? (save antigo = tudo pronto; carrinho e calha contam) */
  has(id: string): boolean {
    return !this.camp || this.camp.has(id);
  }
  get renderer(): THREE.WebGLRenderer | null {
    return this.r;
  }
  /** abertura tocando (o jogo espera) */
  private introOn = false;
  /** módulo da abertura carregado (para encerrá-la se o jogador sair no meio) */
  private cineMod: typeof import('./start/cinematic') | null = null;
  private lobby: LobbyHandle | null = null;
  private netChip: HTMLDivElement | null = null;
  /** convidado: carrinhos/mineiros da mina do anfitrião (só para a loja) */
  netUg = { carts: 0, bots: 0 };
  private mineNoteT = 0;
  private meP: Promise<Me> | null = null;
  get guest(): boolean {
    return this.mp instanceof MpGuest;
  }
  get host(): MpHost | null {
    return this.mp instanceof MpHost ? this.mp : null;
  }

  constructor(
    root: HTMLElement,
    private exitCb: () => void,
  ) {
    this.wrap = document.createElement('div');
    this.wrap.className = 'gb-root h3-root';
    ensureHudDefs();
    root.appendChild(this.wrap);
    this.gov = new QualityGovernor({
      mode: loadMode(),
      persist: false,
      emit: false,
      onChange: (tier) => this.applyTier(tier),
      onResScale: (k) => {
        this.resK = k;
        this.applyPR();
      },
    });
    if (location.search.includes('debug')) (window as unknown as { __garimpo: Garimpo }).__garimpo = this;
  }

  /* ============================== menu de saves ============================== */
  menu(online = false): void {
    this.closeOverlays();
    this.wrap.querySelectorAll(':scope > .sm').forEach((e) => e.remove());
    const subs = [t('gb.d0s', 'mais dinheiro'), t('gb.d1s', 'o jeito certo'), t('gb.d2s', 'ouro barato'), t('gb.d3s', 'fogo e pouco dinheiro')];
    let diff: Diff = 1;
    const meta0 = loadMeta();
    let sel = Math.max(0, meta0.findIndex((m) => !!m));
    const go = (i: number, s: SlotSave, net: boolean) => {
      sm.destroy();
      void this.start(i, s).then(() => {
        if (net) void this.goOnline();
      });
    };
    const newPage = (i: number, net: boolean) =>
      sm.push((p) => {
        p.faces(
          DIFF_NAMES().map((n, k) => ({ id: k, level: k, label: n, say: `${n}: ${subs[k]}` })),
          diff,
          (v) => (diff = +v as Diff),
        );
        p.play({
          sub: net ? t('gb.mp.withFriends', 'Com amigos') : undefined,
          onTap: () => {
            const s = freshSlot((Math.random() * 1e9) | 0, diff);
            // CAMP: começo do zero — acampamento vazio, pouco dinheiro
            s.camp = freshCamp();
            s.money = rico(CAMP_MONEY[diff]);
            writeSlot(i, s);
            go(i, s, net);
          },
        });
      }, t('gb.newGame', 'Novo jogo'));
    const open = (i: number, net: boolean) => {
      const s = loadSlot(i);
      if (s) go(i, s, net);
      else newPage(i, net);
    };
    const sm = openStartMenu(this.wrap, {
      game: 'garimpo',
      sub: online ? t('gb.mp.pick', 'Escolha o garimpo: seus amigos jogam nele com você') : undefined,
      onBack: online ? () => (sm.destroy(), this.menu()) : () => this.finish(),
      build: (p) => {
        const meta = loadMeta();
        p.slots(
          meta.map((m) =>
            m
              ? { empty: false, name: t('gb.slotS', 'Garimpo {n}', { n: meta.indexOf(m) + 1 }), progress: Math.floor(m.money).toLocaleString('pt-BR'), progressIcon: IC.coin, last: m.at, diff: m.diff, icon: IC.bar, color: '#e0a040' }
              : { empty: true },
          ),
          {
            sel,
            newLabel: t('gb.newGame', 'Novo jogo'),
            nameIdeas: [
              { text: t('gb.idea.1', 'Mina de Ouro'), icon: icon('coin', { size: 20 }) },
              { text: t('gb.idea.2', 'Garimpo da Sorte'), icon: icon('star', { size: 20 }) },
              { text: t('gb.idea.3', 'Pepita Gigante'), icon: icon('coins', { size: 20 }) },
              { text: t('gb.idea.4', 'Caverna do Tesouro'), icon: icon('chest', { size: 20 }) },
              { text: t('gb.idea.5', 'Rei do Ouro'), icon: icon('crown', { size: 20 }) },
              { text: t('gb.idea.6', 'Escavação Mágica'), icon: icon('sparkle', { size: 20 }) },
              { text: t('gb.idea.7', 'Diamante Raro'), icon: icon('gem', { size: 20 }) },
              { text: t('gb.idea.8', 'Máquina Turbo'), icon: icon('bolt', { size: 20 }) },
            ],
            onSelect: (i) => {
              sel = i;
              sm.refresh();
            },
            onOpen: (i) => open(i, online),
            onDelete: (i) => {
              deleteSlot(i);
              sm.refresh();
            },
          },
        );
        const m = meta[sel];
        if (m) p.play({ label: online ? t('gb.mp.withFriends', 'Com amigos') : t('gb.cont', 'Continuar'), sub: `${DIFF_NAMES()[m.diff]} · ${Math.round(m.played / 60)} min`, tone: 'green', onTap: () => open(sel, online) });
        else p.play({ sub: t('gb.newGame', 'Novo jogo'), onTap: () => newPage(sel, online) });
        if (online) return;
        p.friends({ game: 'garimpo', onTap: () => open(sel, true) });
        p.cards([{ icon: IC.film, label: t('gb.c.intro', 'Abertura'), color: '#ffd08a', onTap: () => {
          sm.destroy();
          void import('./start/cinematic').then((c) => c.playStandalone(this.wrap, this.gov.tier, () => this.menu()));
        } }], { size: 'small', cols: 1 });
        // convites de amigos chegam aqui também
        const box = p.custom(document.createElement('div'));
        box.className = 'gb-menuinv';
        pollInvites(
          () => this.myself().catch(() => null),
          (inv) =>
            inviteCard(box, inv, () => {
              sm.destroy();
              this.joinRoom(inv.code);
            }),
          () => box.isConnected && !this.sv,
        );
        p.link(t('fp.code', 'Entrar com código / QR'), () => {
          sm.destroy();
          this.joinUi();
        });
      },
    });
  }

  /* ============================== online ============================== */
  private myself(): Promise<Me> {
    if (!this.meP)
      this.meP = socialMe()
        .then((m) => ({ id: m.id, name: m.name || displayName() || 'Bloop', skin: m.skin }))
        .catch((e) => {
          this.meP = null;
          throw e;
        });
    return this.meP;
  }
  /** anfitrião: abre a sala com o jogo atual (o save dele) e mostra o código/QR */
  async goOnline(): Promise<void> {
    if (!this.sv || this.mp) {
      if (this.mp) this.openLobby();
      return;
    }
    const offline = () => {
      notify(t('gb.mp.offline', 'Sem internet agora: jogando sozinho'), { icon: 'cloud-off', kind: 'warn' });
    };
    let me: Me;
    try {
      me = await this.myself();
    } catch {
      return offline();
    }
    if (!me.id) return offline();
    let net: GbNet | null = null;
    for (let i = 0; i < 3 && !net; i++) {
      try {
        // grupo: 1ª tentativa com o código do grupo (os amigos já estão esperando nele)
        net = await GbNet.open(this.partyCode && i === 0 ? this.partyCode : newCode(), true, me);
      } catch (e) {
        if ((e as Error).message !== 'taken') break;
      }
    }
    if (!net) return offline();
    if (!this.sv || this.mp) {
      net.leave();
      return;
    }
    const mp = new MpHost(this, net);
    this.mp = mp;
    reportPlaying('garimpo', net.code); // amigos veem "Fulano está jogando — Entrar"
    mp.onPeers = () => this.onPeersChanged();
    this.fire!.onEvent = (k, n) => mp.event(n === undefined ? [k] : [k, Math.round(n)]);
    net.onClose(() => {
      if (this.mp !== mp) return;
      notify(t('gb.mp.lost', 'A conexão caiu: jogando sozinho'), { icon: 'cloud-off', kind: 'warn' });
      this.dropNet();
    });
    this.onPeersChanged();
    this.openLobby();
  }
  /** desliga a rede (o anfitrião continua jogando sozinho) */
  private dropNet(): void {
    stopPlaying();
    this.lobby?.dispose();
    this.lobby = null;
    if (this.fire) this.fire.onEvent = null;
    this.mp?.dispose();
    this.mp = null;
    this.onPeersChanged();
  }
  /** tela da sala (código, QR, quem está, chamar amigos) */
  openLobby(): void {
    const mp = this.mp;
    if (!mp) return;
    const d = this.overlay('', 'gb-lobbyscr');
    this.lobby?.dispose();
    this.lobby = fillLobby(d, {
      code: mp.net.code,
      host: !this.guest,
      me: mp.net.me,
      players: () => mp.list(),
      close: () => this.closeOverlays(),
      leave: () => {
        this.closeOverlays();
        this.leave();
        this.menu();
      },
    });
  }
  onPeersChanged(): void {
    this.lobby?.refresh();
    const n = this.mp ? this.mp.list().length : 0;
    if (!this.mp || !this.hud) {
      this.netChip?.remove();
      this.netChip = null;
      return;
    }
    if (!this.netChip) {
      const b = document.createElement('button');
      b.className = 'h3-tag gb-netc';
      b.setAttribute('data-touch-ignore', '');
      b.addEventListener('click', () => {
        sfx.click();
        this.openLobby();
      });
      this.hud.el.querySelector('.gb-top')?.appendChild(b);
      this.netChip = b as unknown as HTMLDivElement;
    }
    this.netChip.innerHTML = `${H3I.friends}<b>${n}/4</b>`;
  }
  /** tela "entrar na sala de um amigo" */
  private joinUi(): void {
    this.closeOverlays();
    const d = document.createElement('div');
    d.className = 'gb-scr';
    this.wrap.appendChild(d);
    const pop = pushBack(() => back());
    let off = () => {};
    const back = () => {
      off();
      pop();
      d.remove();
      this.menu();
    };
    off = fillJoin(d, {
      me: () => this.myself().catch(() => null),
      join: (code) => {
        off();
        pop();
        d.remove();
        this.joinRoom(code);
      },
      back,
    });
    window.setTimeout(() => (d.querySelector('input') as HTMLInputElement | null)?.focus(), 50);
  }
  /** convidado: conecta, espera o mundo do anfitrião e entra no jogo */
  /** código do grupo (o líder abre a sala com ele; ver launch) */
  partyCode = '';
  joinRoom(code: string, tries = 1): void {
    this.closeOverlays();
    const d = document.createElement('div');
    d.className = 'gb-scr';
    d.innerHTML = `<h1>${IC.friends}${esc(t('gb.mp.joining', 'Entrando na sala {c}…', { c: code }))}</h1><div class="gb-spin"></div><button class="gb-btn ghost" data-c>${esc(t('gb.back', 'Voltar'))}</button>`;
    this.wrap.appendChild(d);
    let cancelled = false;
    let net: GbNet | null = null;
    const fail = (msg: string) => {
      if (cancelled) return;
      cancelled = true;
      net?.leave();
      d.remove();
      notify(msg, { icon: 'cloud-off', kind: 'bad' });
      this.menu();
    };
    d.querySelector('[data-c]')!.addEventListener('click', () => {
      sfx.click();
      net?.leave();
      cancelled = true;
      d.remove();
      this.menu();
    });
    void (async () => {
      let me: Me;
      try {
        me = await this.myself();
      } catch {
        return fail(t('gb.mp.offline2', 'Sem internet agora'));
      }
      if (cancelled) return;
      if (!me.id) return fail(t('gb.mp.offline2', 'Sem internet agora'));
      try {
        for (let k = 0; ; k++) {
          try {
            net = await GbNet.open(code, false, me);
            break;
          } catch (e) {
            // grupo: o líder ainda está escolhendo o jogo salvo — espera a sala abrir
            if ((e as Error).message !== 'no_room' || k >= tries - 1 || cancelled) throw e;
            await new Promise((r) => setTimeout(r, 1500));
          }
        }
      } catch (e) {
        const r = (e as Error).message;
        return fail(r === 'no_room' || r === 'bad_code' ? t('gb.mp.noRoom', 'Sala não encontrada. Confira o código!') : r === 'full' ? t('gb.mp.full', 'A sala está cheia (4 garimpeiros)') : t('gb.mp.offline2', 'Sem internet agora'));
      }
      if (cancelled) {
        net.leave();
        return;
      }
      let init: GuestInit;
      try {
        init = await awaitInit(net);
      } catch {
        return fail(t('gb.mp.lost2', 'A conexão caiu'));
      }
      if (cancelled) {
        net.leave();
        return;
      }
      d.remove();
      this.startGuest(net, init);
    })();
  }
  private startGuest(net: GbNet, init: GuestInit): void {
    const s = freshSlot(init.seed, init.diff);
    s.money = init.money;
    s.upg = init.upg;
    s.terrain = init.terrain;
    s.rain = !!init.rain;
    s.fireT = 1e9;
    s.exportT = 1e9;
    s.tips = ['gold1'];
    // CAMP: o acampamento do anfitrião (começo do zero) — ausente = tudo pronto
    if (init.cb) s.camp = { v: 1, built: init.cb, log: {}, intro: true };
    s.machines = init.ms.filter((a) => KINDS[a[0]]).map((a) => ({ kind: KINDS[a[0]], x: a[1], z: a[2], yaw: a[3], vol: a[4], gold: a[5] }));
    s.worker = { x: init.x, z: init.z, yaw: init.yaw, vol: 0, gold: 0 };
    const mp = new MpGuest(this, net);
    this.mp = mp;
    mp.setPeers(init.peers);
    const myAv = myAvatar(); // PAPER: meu avatar montado para os outros verem
    if (myAv) mp.action('av', { a: myAv });
    net.onClose((why) => {
      if (this.mp !== mp) return;
      notify(why === 'hostLeft' ? t('gb.mp.hostLeft', 'O anfitrião saiu') : t('gb.mp.lost2', 'A conexão caiu'), { icon: 'cloud-off', kind: 'bad', ms: 4000 });
      this.closeOverlays();
      this.leave();
      this.menu();
    });
    void this.start(-1, s, init.slot).then(() => {
      for (const [n, b] of init.burn) this.w?.burnTree(n, b);
      this.onPeersChanged();
      notify(t('gb.mp.welcome', 'Você entrou no garimpo do amigo! O dinheiro é do time.'), { icon: 'user', kind: 'good', ms: 4000 });
    });
  }
  /** convidado: o anfitrião confirmou o lugar nesta máquina */
  enterNet(m: Machine): void {
    if (this.cur !== this.worker) return;
    this.enter(m);
  }
  /** convidado: desce da máquina (send = avisa o anfitrião) */
  exitNet(send: boolean): void {
    const m = this.cur;
    if (!m || m === this.worker) return;
    if (send && m instanceof Heli && m.alt > 0.6) {
      notify(t('gb.landFirst', 'Pouse primeiro!'), { icon: 'warning', kind: 'warn' });
      return;
    }
    if (m instanceof Heli) m.alt = 0;
    if (send) (this.mp as MpGuest).action('exit');
    this.exit();
  }
  barrowCap(): number {
    if (this.camp && !this.camp.has('barrow')) return BAG; // CAMP: baldinho
    return BARROW[this.sv?.upg.barrow ?? 0];
  }
  shovelPow(): number {
    return SHOVEL[this.sv?.upg.shovel ?? 0];
  }
  get hopperRecv(): Receiver {
    return this.hopper;
  }
  /** caminhão de exportação: [x, z, rumo] quando está na estrada */
  exportPose(): number[] | null {
    const e = this.exp;
    if (!e.st || !e.mesh) return null;
    const r = (v: number) => Math.round(v * 100) / 100;
    return [r(e.mesh.position.x), r(e.mesh.position.z), r(e.mesh.rotation.y)];
  }
  itemName(id: string): string {
    const it = [...MACHINES, ...HELPERS, ...UPGRADES, ...MINE].find((x) => x.id === id);
    return it ? it.name() : this.proc?.itemName(id) ?? '';
  }
  /** máquina com alguém dentro (eu ou um amigo online) */
  busy(m: Machine): boolean {
    return m === this.cur || !!this.host?.taken(m);
  }
  private nearPortalPos(): boolean {
    const p = this.w!.portal;
    const g = this.worker!.group.position;
    return Math.hypot(g.x - p.x, g.z - p.z) < 4;
  }

  /* ============================== partida ============================== */
  async start(slot: number, s: SlotSave, color = 0): Promise<void> {
    if (!webglOk()) {
      notify(t('gb.noGL', 'Este aparelho não tem 3D'), { kind: 'bad' });
      this.menu();
      return;
    }
    this.slot = slot;
    this.sv = s;
    const tier = this.gov.tier;
    const guest0 = this.guest;
    const cv = document.createElement('canvas');
    cv.className = 'gb-cv';
    this.wrap.appendChild(cv);
    this.cv = cv;
    const r = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    natureAnisotropy(r);
    this.r = r;
    const w = new World();
    this.w = w;
    w.build(s.seed, tier);
    decodeTerrain(w.T, s.terrain);
    w.T.markAll();
    w.T.flush();
    w.attachGfx(r);
    this.applyTier(tier);
    this.env = {
      world: w,
      camYaw: 0,
      receiverAt: (x, y, z, self, slack, drop) => this.receiverAt(x, y, z, self, slack ?? 0, !!drop),
      sfx: (n) => this.sound(n),
      water: (x, z, v) => this.water?.pour(x, z, v) ?? 0,
      others: this.ms,
    };
    // ESCAVAÇÃO: terra solta com física, poeira, área com estacas, cabine com monitor, som hidráulico
    this.excav?.dispose();
    const ex = new ExcavSystem({
      scene: w.scene,
      T: w.T,
      tier,
      root: this.wrap,
      receiverAt: (x, y, z) => this.receiverAt(x, y, z, null, 0.3, false),
      waterY: (x, z) => w.waterY(x, z),
      splash: () => this.sound('splash'),
      crumb: (x, y, z) => w.clods.spawn(x, y, z, (Math.random() - 0.5) * 0.7, -0.6 - Math.random(), (Math.random() - 0.5) * 0.7, 0.05 + Math.random() * 0.07, 0.42, 0.2, 0.1),
      reward: (coins) => {
        if (!this.sv) return;
        this.sv.money += coins;
        this.earned += coins;
        this.persist();
      },
      guest: guest0,
    });
    this.excav = ex;
    this.env.pour = ex.pour;
    this.env.dust = ex.dust;
    this.env.digFloor = ex.digFloor;
    this.env.digAim = ex.digAim;
    // CAMP: começo do zero (save novo) — esconde o que ainda não foi construído
    if (s.camp) this.camp = new CampBuild(this, s, s.camp, guest0);
    // BASE DAS CONSTRUÇÕES: o que já existe assenta numa plataforma nivelada e trancada (pad.ts)
    w.seatBuilt();
    // máquinas do save
    const m = w.map;
    for (const ms of s.machines) {
      const mc = this.addMachine(ms.kind, ms.x, ms.z, ms.yaw);
      mc.cargo.vol = ms.vol;
      mc.cargo.gold = ms.gold;
    }
    setLod(tier <= 1 ? 1 : 0);
    const guest = this.guest;
    const wk = new Worker(guest ? PCOL[color] : undefined, 'me'); // PAPER: 'me' = meu Bloop
    wk.ghost = guest;
    wk.canSwim = true;
    this.worker = wk;
    // CAMP: sem carrinho ainda (pá + baldinho)
    if (this.camp && !this.camp.has('barrow')) wk.setNoBarrow(true);
    wk.cargo.cap = this.barrowCap();
    wk.digPow = SHOVEL[s.upg.shovel];
    if (s.worker.x < 0 && this.camp) {
      const sp = this.camp.site.lay.spawn;
      wk.place(sp.x, sp.z, sp.yaw, w);
    } else if (s.worker.x < 0) {
      const d0 = m.deposits[0];
      const a = Math.atan2(d0.x - m.camp.x, d0.z - m.camp.z);
      wk.place(m.camp.x + Math.sin(a) * 8, m.camp.z + Math.cos(a) * 8, a, w);
    }
    else {
      // save feito dentro da água ou fora do mapa: volta para a terra firme (nunca prende a partida)
      const q = s.worker;
      const bad = !(q.x > 9 && q.z > 9 && q.x < 183 && q.z < 183) || w.waterY(q.x, q.z) - w.T.heightAt(q.x, q.z) > 0.5;
      const sp = this.camp ? this.camp.site.lay.spawn : { x: m.camp.x, z: m.camp.z, yaw: q.yaw };
      if (bad) wk.place(sp.x, sp.z, sp.yaw, w);
      else wk.place(q.x, q.z, q.yaw, w);
    }
    wk.cargo.vol = s.worker.vol;
    wk.cargo.gold = s.worker.gold;
    w.scene.add(wk.group);
    if (s.barrow && s.barrow.length >= 3 && !guest && !wk.noBarrow) {
      wk.dropAt(s.barrow[0], s.barrow[1], s.barrow[2]); // CARRINHO largado
      // TRAVA DO CARRINHO (saves já travados destravam sozinhos): largado longe de onde o garimpeiro está,
      // dentro d'água ou fora do mapa → volta para as mãos ao carregar
      const [bx, bz] = s.barrow;
      const lost = !(bx > 8 && bz > 8 && bx < 184 && bz < 184) || w.waterY(bx, bz) - w.T.heightAt(bx, bz) > 0.5 || wk.barrowDist() > 6;
      if (lost && wk.callBarrow(w)) delete s.barrow;
    }
    this.cur = wk;
    if (s.driving >= 0 && this.ms[s.driving] && !guest) this.enter(this.ms[s.driving]);
    this.fire = new Fire(w, s);
    this.water = new WaterSystem(this, s);
    this.proc = new ProcSystem(this, s);
    this.repairs = new Repairs(this, s); // CONSERTOS
    if (!guest) {
      // convidado: mina, ajudantes e fogo rodam no anfitrião
      if (s.mineOpen) this.openMine();
      // AJUDANTES (regra do dono): contratados ficam DESLIGADOS até o jogador ligar e escolher quantos
      this.syncHelpers();
      this.offHelpers?.();
      this.offHelpers = onAjudantes((game) => {
        if (game.startsWith('garimpo-')) this.syncHelpers();
      });
    }
    this.rainOn = s.rain;
    this.rainK = s.rain ? 1 : 0;
    // HUD
    const hud = new Hud(this.wrap, {
      pause: () => this.openPause(),
      shop: () => this.openShop(),
      enterExit: () => this.enterExit(),
      cam: () => this.cycleView(),
      map: () => this.openMap(),
      barrow: () => this.toggleBarrow(),
      detector: () => {
        this.detOn = !this.detOn;
        sfx.click();
      },
    });
    this.hud = hud;
    this.camp?.attachUi(); // CAMP
    this.rp = new RpLayer(this); // RP
    hud.setKind(this.cur.kind, s.expert);
    this.topNote();
    setNotifyAlign('center');
    this.reticle = new Reticle(this.wrap);
    this.toastEl = document.createElement('div');
    this.toastEl.className = 'gb-toast';
    this.wrap.appendChild(this.toastEl);
    this.wrap.addEventListener('pointerdown', this.mineTap);
    this.ro = new ResizeObserver(() => (this.resize(), this.topNote()));
    this.ro.observe(this.wrap);
    this.resize();
    this.snapCam();
    this.popB = pushBack(() => this.openPause());
    this.startAt = performance.now();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
    // CAMP: abertura (1ª vez) — depois os objetivos falam
    if (this.camp && !this.camp.st.intro && !guest) {
      this.camp.st.intro = true;
      void this.playIntro();
    } else if (!this.camp && !s.tips.includes('start')) {
      s.tips.push('start');
      window.setTimeout(() => this.say(t('gb.tip.start', 'Ache ouro com o detector, cave com a pá e leve até a lavadora!'), 'detector'), 1200);
    }
  }

  /** CAMP: abertura usando o próprio mundo do save (o jogo espera; HUD escondido) */
  private async playIntro(): Promise<void> {
    if (!this.w || !this.r || !this.camp) return;
    this.introOn = true;
    this.paused = true;
    this.hud?.setVisible(false);
    try {
      const c = await import('./start/cinematic');
      this.cineMod = c;
      if (!this.w || !this.r || !this.camp) return;
      await c.playInGame(this.wrap, this.r, this.w, this.camp.site, this.gov.tier, [...(this.worker ? [this.worker.group] : []), ...(this.heldRoot ? [this.heldRoot] : [])]);
    } catch (e) {
      console.warn('[garimpo] abertura', e);
    }
    this.introOn = false;
    if (!this.w || !this.sv) return;
    this.paused = !!this.wrap.querySelector('[data-ov]');
    this.last = performance.now();
    this.hud?.setVisible(true);
    this.resize();
    this.snapCam();
    this.persist();
  }

  addMachine(kind: Kind, x: number, z: number, yaw: number): Machine {
    const w = this.w!;
    setLod(this.gov.tier <= 1 ? 1 : 0);
    const mc = makeMachine(kind);
    if (mc instanceof Heli) {
      mc.place(x, z, yaw, w);
      mc.attach(w.scene);
    } else mc.veh?.place(x, z, yaw, w.T);
    mc.veh && (mc.veh.onSpray = (px, py, pz, k, dx, dz) => {
      if (Math.random() < 0.35) w.clods.spawn(px, py + 0.15, pz, dx * (2 + k) + (Math.random() - 0.5), 1.5 + Math.random() * 2 * k, dz * (2 + k) + (Math.random() - 0.5), 0.06 + Math.random() * 0.08, 0.35, 0.2, 0.1);
    });
    mc.group.traverse((o) => (o.castShadow = true));
    w.scene.add(mc.group);
    mc.sync(0);
    this.ms.push(mc);
    return mc;
  }

  /** ESCAVAÇÃO (excav/) */
  excav: ExcavSystem | null = null;
  private offHelpers: (() => void) | null = null;
  /** AJUDANTES: liga/desliga motoristas, garimpeiros e mineiros conforme a escolha guardada (src/ui/ajudantes) */
  private syncHelpers(): void {
    const s = this.sv;
    if (!s || !this.w || this.guest) return;
    const nd = ajudantesCount(AJ.drivers, s.bots.drivers);
    while (this.drivers.length < nd) this.drivers.push(new Driver(this));
    while (this.drivers.length > nd) {
      this.drivers.pop(); // o caminhão fica onde está, parado (sem motorista a física usa o controle parado)
    }
    const nm = ajudantesCount(AJ.miners, s.bots.miners);
    while (this.miners.length < nm) this.addMiner();
    while (this.miners.length > nm) {
      const b = this.miners.pop()!;
      b.worker.group.removeFromParent();
      b.worker.dispose();
    }
    this.ug?.setActiveBots(ajudantesCount(AJ.ug, this.ug.botsOwned));
  }
  /** AJUDANTES: controles "− N +" (um por tipo contratado) para a Pausa */
  private helpersUi(host: HTMLElement): void {
    const s = this.sv!;
    const rows: [string, number, string][] = [
      [AJ.drivers, s.bots.drivers, t('gb.aj.drivers', 'motoristas de caminhão')],
      [AJ.miners, s.bots.miners, t('gb.aj.miners', 'garimpeiros')],
      [AJ.ug, this.ug?.botsOwned ?? 0, t('gb.aj.ug', 'mineiros da mina')],
    ];
    for (const [key, own, sub] of rows) {
      if (own <= 0) continue;
      host.appendChild(ajudantesControl(key, { max: own, sub }));
    }
    if (!host.childElementCount) host.remove();
  }
  private addMiner(): void {
    const b = new MinerBot(this, this.miners.length);
    b.worker.cargo.cap = 0.14;
    b.place();
    this.w!.scene.add(b.worker.group);
    this.miners.push(b);
  }
  loadSpot(): { x: number; z: number; yaw: number } {
    const m = this.w!.map;
    const r1 = m.road[m.road.length - 2];
    const yaw = Math.atan2(r1.x - m.mine.x, r1.z - m.mine.z);
    return { x: m.mine.x, z: m.mine.z, yaw };
  }
  /* ---------------- mina subterrânea ---------------- */
  private openMine(): void {
    const s = this.sv!;
    setLod(this.gov.tier <= 1 ? 1 : 0);
    const ug = new Underground(s.seed);
    if (s.ug) ug.load(s.ug);
    ug.cargo.cap = BARROW[s.upg.barrow] * 1.6;
    // o que sobe pela esteira cai na baia: caminhão parado embaixo, ou um monte rico no chão
    ug.onHopper = (vol, gold) => {
      const b = this.w!.bay;
      const y = this.w!.T.heightAt(b.x, b.z) + 1.5;
      const rc = this.receiverAt(b.x, y, b.z, null, 1.0);
      let took = 0;
      if (rc && rc !== this.hopper) took = rc.take(vol, gold);
      if (took < vol) {
        this.w!.T.deposit(b.x, b.z, vol - took, 1.8, gold / vol);
        this.w!.T.relax(b.x, b.z, 3);
      }
      this.toast('+' + gold.toFixed(1) + ' g');
    };
    this.ug = ug;
  }
  private nearPortal(): boolean {
    const p = this.w!.portal;
    const g = this.worker!.group.position;
    return !!this.ug && Math.hypot(g.x - p.x, g.z - p.z) < 4;
  }
  private enterMine(): void {
    const ug = this.ug!;
    ug.enterAt();
    ug.cargo.vol = this.worker!.cargo.vol;
    ug.cargo.gold = this.worker!.cargo.gold;
    this.worker!.cargo.vol = this.worker!.cargo.gold = 0;
    this.inMine = true;
    this.camYaw = 0;
    this.mineCamera(0, true);
    sfx.door();
    this.mineBar(true);
    if (!this.sv!.tips.includes('mine')) {
      this.sv!.tips.push('mine');
      this.say(t('gb.tip.mine', 'Cave a rocha com a picareta. Ponha trilhos, vagonetas, gerador e lâmpadas!'));
    }
  }
  private leaveMine(): void {
    const ug = this.ug!;
    this.worker!.cargo.vol = Math.min(this.worker!.cargo.cap, ug.cargo.vol);
    this.worker!.cargo.gold = ug.cargo.vol > 0 ? (ug.cargo.gold * this.worker!.cargo.vol) / ug.cargo.vol : 0;
    ug.cargo.vol = ug.cargo.gold = 0;
    this.inMine = false;
    const p = this.w!.portal;
    this.worker!.place(p.x + Math.sin(p.yaw) * 3, p.z + Math.cos(p.yaw) * 3, p.yaw, this.w!);
    ug.tool = 'none';
    ug.showGhost(-1);
    this.mineBar(false);
    this.snapCam();
  }
  /** barra de ferramentas da mina: trilho, lâmpada, gerador (toque na célula = fantasma; toque de novo = coloca) */
  private mineBar(on: boolean): void {
    this.ugBar?.remove();
    this.ugBar = null;
    if (!on) return;
    const d = document.createElement('div');
    d.className = 'gb-ugbar';
    d.setAttribute('data-touch-ignore', '');
    const tools: [Tool, H3Icon, number][] = [
      ['rail', 'rail', UG_PRICE.rail],
      ['lamp', 'lamp', UG_PRICE.lamp],
      ['gen', 'bolt', UG_PRICE.gen],
    ];
    d.innerHTML = tools.map(([k, ic, pr]) => `<button class="gb-b" data-tool="${k}">${H3I[ic]}<em>${pr}</em></button>`).join('');
    d.addEventListener('pointerdown', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-tool]');
      if (!b) return;
      e.stopPropagation();
      const ug = this.ug!;
      ug.tool = ug.tool === b.dataset.tool ? 'none' : (b.dataset.tool as Tool);
      d.querySelectorAll('[data-tool]').forEach((x) => x.classList.toggle('on', (x as HTMLElement).dataset.tool === ug.tool));
      ug.showGhost(-1);
      sfx.click();
    });
    this.wrap.appendChild(d);
    this.ugBar = d;
  }
  /** toque na mina com ferramenta: 1º toque mostra o fantasma, 2º na mesma célula coloca */
  private mineTap = (e: PointerEvent): void => {
    const ug = this.ug;
    if (!this.inMine || !ug || ug.tool === 'none' || e.target !== this.cv) return;
    const r = this.cv!.getBoundingClientRect();
    _ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    _ray.setFromCamera(_ndc, this.w!.camera);
    const hit = _ray.ray.intersectPlane(_floor, _v);
    if (!hit) return;
    const k = ug.cellAt(hit.x, hit.z);
    if (k < 0) return;
    if (ug.ghostCell === k) {
      const price = UG_PRICE[ug.tool as 'rail' | 'lamp' | 'gen'];
      if (this.sv!.money < price) {
        notify(t('gb.noMoney', 'Sem dinheiro'), { icon: 'coin', kind: 'warn' });
        return;
      }
      if (ug.place(k)) {
        this.sv!.money -= price;
        sfx.thunk();
        ug.showGhost(-1);
      } else sfx.knob();
    } else ug.showGhost(k);
  };
  /** câmera da mina: 3ª pessoa atrás do mineiro, dentro do túnel (braço-mola não entra na rocha) */
  private mineCamera(dt: number, snap = false): void {
    const ug = this.ug!;
    const cam = this.w!.camera;
    const [dYaw, dPitch] = this.hud!.look.consume(dt);
    if (dYaw || dPitch) {
      this.camYaw -= dYaw;
      this.lookPitch = Math.max(-0.3, Math.min(0.5, this.lookPitch + dPitch));
      this.lookIdle = 0;
    } else this.lookIdle += dt;
    ug.cam = cam;
    const view = this.curView();
    if (view === 'fp') {
      // FPKIT — 1ª pessoa na mina: arrastar gira o mineiro; FpCamera põe os olhos (balanço de passo)
      const fpc = this.fpc;
      this.fpEnter(snap);
      fpc.yaw = ug.yaw + Math.PI;
      fpc.look(dYaw, dPitch);
      ug.yaw = fpc.yaw - Math.PI;
      this.camYaw = ug.yaw;
      fpc.extraPitch = 0;
      const p = ug.pos;
      _fpv.x = p.x - Math.sin(ug.yaw) * 0.1;
      _fpv.z = p.z - Math.cos(ug.yaw) * 0.1;
      _fpv.y = 0;
      _fpv.speedK = ug.body.speedK;
      _fpv.grounded = true;
      fpc.apply(cam, dt, _fpv, null);
      if (cam.position.y > WALL_H - 0.3) cam.position.y = WALL_H - 0.3;
      this.camPos.copy(cam.position);
      ug.setView(cam.position, _v.set(p.x + Math.sin(ug.yaw) * 2, 1.1, p.z + Math.cos(ug.yaw) * 2));
      return;
    }
    this.footFpOff();
    if (view === 'front') {
      // de frente: a câmera fica na frente do mineiro, olhando para ele
      const want = ug.yaw + Math.PI;
      const d = Math.atan2(Math.sin(want - this.camYaw), Math.cos(want - this.camYaw));
      this.camYaw += snap ? d : d * Math.min(1, dt * 3);
    }
    // andando: a câmera volta devagar para trás do mineiro
    else if (ug.moving && this.lookIdle > 1.2) {
      const d = Math.atan2(Math.sin(ug.yaw - this.camYaw), Math.cos(ug.yaw - this.camYaw));
      this.camYaw += d * Math.min(1, dt * 1.4);
    }
    const p = ug.pos;
    const k = [1, 1.35, 0.75][this.camMode];
    const dist = 3.7 * k;
    const tx = p.x;
    const ty = 1.4;
    const tz = p.z;
    const sx = Math.sin(this.camYaw);
    const sz = Math.cos(this.camYaw);
    const f = ug.armClamp(tx, tz, tx - sx * dist, tz - sz * dist);
    const d2 = Math.max(0.7, dist * f);
    const want = new THREE.Vector3(tx - sx * d2, Math.min(WALL_H - 0.38, ty + 0.85 + (1 - d2 / dist) * 0.7 + this.lookPitch * 1.2), tz - sz * d2);
    // aproxima suave; encolher o braço (parede chegando) é imediato
    if (snap || this.camPos.distanceTo(want) > 6) this.camPos.copy(want);
    else {
      const curD = Math.hypot(this.camPos.x - tx, this.camPos.z - tz);
      const kk = Math.min(1, dt * 7);
      this.camPos.lerp(want, kk);
      if (curD > d2 + 0.05) {
        const nd = Math.hypot(this.camPos.x - tx, this.camPos.z - tz) || 1;
        const m = Math.min(1, d2 / nd);
        this.camPos.x = tx + (this.camPos.x - tx) * m;
        this.camPos.z = tz + (this.camPos.z - tz) * m;
      }
    }
    cam.position.copy(this.camPos);
    cam.lookAt(tx, ty + 0.05, tz);
    ug.setView(cam.position, _v.set(tx, 1.1, tz));
  }

  /** onde uma máquina nova aparece (na frente da garagem, sem bater em ninguém) */
  private spawnSpot(kind: Kind): [number, number, number] {
    const m = this.w!.map;
    if (kind === 'heli') return [m.camp.x, m.camp.z, 0];
    const w = this.w!;
    // livre de outras máquinas e de prédios/árvores (a lavadora às vezes fica perto da garagem)
    const free = (x: number, z: number) => {
      if (x < 12 || z < 12 || x > 180 || z > 180) return false;
      if (!this.ms.every((o) => o.pos.distanceTo(_v.set(x, o.pos.y, z)) > 6)) return false;
      let ok = true;
      w.near(x, z, (c) => {
        if (Math.hypot(c.x - x, c.z - z) < c.r + 3.2) ok = false;
      });
      for (const b of w.blockers) if (!b.off && Math.hypot(b.x - x, b.z - z) < b.r + 2.5) ok = false;
      return ok && w.waterY(x, z) < w.T.heightAt(x, z);
    };
    for (const oz of [13, 21, 29])
      for (const ox of [-6, 0, 6, -12, 12, 18, -18])
        if (free(m.garage.x + ox, m.garage.z + oz)) return [m.garage.x + ox, m.garage.z + oz, 0];
    return [m.garage.x, m.garage.z + 24, 0];
  }

  /* ---------------- moega, caçambas ---------------- */
  hopperPos(out: THREE.Vector3): THREE.Vector3 {
    out.set(0, 1.4, 6);
    return this.w!.plant.root.localToWorld(out);
  }
  private hopper: Receiver = {
    take: (vol, gold) => {
      const s = this.sv!;
      s.plantVol += vol;
      s.plantGold += gold;
      return vol;
    },
  };
  receiverAt(x: number, y: number, z: number, self: Machine | null, slack: number, drop = false): Receiver | null {
    const hp = this.hopperPos(_v2);
    if (this.w!.built('plant') && Math.hypot(x - hp.x, z - hp.z) < 2.4 + slack && y > hp.y - 2 && y < hp.y + 7) return this.hopper;
    const pr = this.proc?.receiverAt(x, y, z, slack);
    if (pr) return pr;
    for (const m of this.ms) {
      if (m === self) continue;
      // drop: a terra cai — conta a altura da caçamba (acima ou um pouco abaixo da boca da caçamba da escavadeira)
      const py = drop ? m.pos.y + 1.2 : y;
      if ((m instanceof Truck || m instanceof Pickup) && m.inBed(_v.set(x, py, z), slack * 0.5)) {
        return {
          take: (vol, gold) => {
            const room = Math.max(0, m.cargo.cap * 1.08 - m.cargo.vol);
            const v = Math.min(vol, room);
            m.cargo.vol += v;
            m.cargo.gold += vol > 0 ? (gold * v) / vol : 0;
            return v;
          },
        };
      }
    }
    return null;
  }

  /* ---------------- entrar / sair ---------------- */
  private nearMachine(): Machine | null {
    const wk = this.worker!;
    let best: Machine | null = null;
    let bd = 1e9;
    const mp = this.mp;
    for (const m of this.ms) {
      // com amigo dentro não dá para entrar
      if (mp instanceof MpGuest ? mp.taken.has(this.ms.indexOf(m)) : mp?.taken(m)) continue;
      const d = m.pos.distanceTo(wk.group.position) - m.rad;
      if (d < 2.6 && d < bd) {
        bd = d;
        best = m;
      }
    }
    return best;
  }
  enterExit(): void {
    if (this.mp instanceof MpGuest) {
      const mp = this.mp;
      if (this.cur === this.worker) {
        const m = this.nearMachine();
        if (m) {
          mp.asking = this.ms.indexOf(m);
          mp.action('enter', { m: mp.asking });
        } else if (this.sv!.mineOpen && this.nearPortalPos()) notify(t('gb.mp.mineHost', 'A mina subterrânea é só do anfitrião por enquanto'), { icon: 'warning' });
      } else this.exitNet(true);
      return;
    }
    if (this.inMine) {
      const ug = this.ug!;
      if (Math.hypot(ug.pos.x - ug.cx(ug.entrance), ug.pos.z - ug.cz(ug.entrance)) < UGCS * 2.3) this.leaveMine();
      return;
    }
    if (this.cur === this.worker && this.nearPortal()) {
      if (!this.worker!.held) {
        notify(t('gb.bar.mine', 'Pegue o carrinho antes de entrar na mina'), { icon: 'warning', kind: 'warn' });
        return;
      }
      this.enterMine();
      return;
    }
    if (this.cur === this.worker) {
      const m = this.nearMachine();
      if (m) this.enter(m);
    } else this.exit();
  }
  private enter(m: Machine): void {
    const wk = this.worker!;
    wk.group.visible = false;
    this.cur = m;
    m.veh?.wake();
    if (m.veh) m.veh.input.hand = false;
    this.hud?.setKind(m.kind, this.sv!.expert);
    sfx.door();
    tap('light');
    this.lookYaw = 0;
    if (!this.sv!.tips.includes('k-' + m.kind)) {
      this.sv!.tips.push('k-' + m.kind);
      const tips: Partial<Record<Kind, string>> = {
        excavator: t('gb.tip.exc', 'Segure CAVAR para encher a caçamba. Gire e DESPEJE no caminhão!'),
        truck: t('gb.tip.truck', 'Leve a terra até a lavadora e levante a CAÇAMBA de ré na moega.'),
        dozer: t('gb.tip.dozer', 'Abaixe a lâmina e empurre a terra de cima para chegar no ouro.'),
        heli: t('gb.tip.heli', 'Suba, encha o balde no lago e solte a água no fogo!'),
        pickup: t('gb.tip.pickup', 'Encha a caçamba com a pá e descarregue na lavadora.'),
      };
      const tp = tips[m.kind];
      if (tp) window.setTimeout(() => this.say(tp), 400);
    }
  }
  private exit(): void {
    const m = this.cur!;
    if (m instanceof Heli && m.alt > 0.6) {
      notify(t('gb.landFirst', 'Pouse primeiro!'), { icon: 'warning', kind: 'warn' });
      return;
    }
    const wk = this.worker!;
    m.group.updateMatrixWorld();
    _v.copy(m.door);
    m.group.localToWorld(_v);
    wk.place(_v.x, _v.z, m.yaw(), this.w!);
    wk.group.visible = true;
    if (m.veh) {
      m.veh.input.gas = m.veh.input.brake = m.veh.input.steer = 0;
      m.veh.input.hand = true;
    }
    this.cur = wk;
    this.hud?.setKind('worker', this.sv!.expert);
    sfx.door();
    this.drivers.find((d) => d.truck === m)?.resume();
  }

  private toggleExpert(): void {
    const s = this.sv!;
    s.expert = !s.expert;
    this.hud?.setKind(this.cur!.kind, s.expert);
    notify(s.expert ? t('gb.expertOn', 'Modo DIFÍCIL: câmbio, 4x4, bloqueio e pneus') : t('gb.expertOff', 'Modo SIMPLES: só acelerar, frear e virar'), { icon: 'gear' });
    sfx.click();
  }

  /* ============================== laço ============================== */
  private loop = (now: number): void => {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.loop);
    const el = now - this.last;
    this.last = now;
    if (this.w && this.mp) this.host?.tick(Math.min(0.25, el / 1000));
    // online o mundo não para por causa de uma tela (loja, sala, pausa): só o meu controle solta
    // RP: a estrada (fase própria) toma o quadro
    if (this.w && this.r && this.rp?.takeover(Math.min(0.066, Math.max(0, el / 1000)))) return;
    if ((this.paused && !this.mp) || !this.w || !this.r) return;
    const w0 = performance.now();
    const dt = Math.min(0.066, Math.max(0, el / 1000));
    for (let i = 0; i < this.speedup; i++) this.step(dt);
    const w1 = performance.now();
    this.render(dt);
    const w2 = performance.now();
    this.prof.step += (w1 - w0 - this.prof.step) * 0.05;
    this.prof.render += (w2 - w1 - this.prof.render) * 0.05;
    this.gov.sample(el, performance.now() - w0);
  };

  private idleCtl = newCtl();
  step(dt: number): void {
    if (this.guest) return this.stepGuest(dt);
    const w = this.w!;
    const s = this.sv!;
    const hud = this.hud!;
    this.time += dt;
    s.played += dt;
    const ctl = this.paused || this.camp?.busy ? this.idleCtl : hud.read(dt);
    this.rp?.pre(dt, ctl); // RP
    this.syncView();
    this.env.camYaw = this.camYaw;
    const cur = this.cur!;
    // ferramentas e entradas (por quadro)
    if (this.inMine)
      this.ug!.step(dt, ctl, this.camYaw, (k) => {
        if (k === 'full') this.sound('full');
        else if (k === 'hit') sfx.knob();
        else if (k === 'ore') sfx.thud();
        else sfx.splat();
      });
    else this.worker!.update(dt, cur === this.worker ? ctl : null, this.env);
    this.host?.step(dt);
    for (const d of this.drivers) {
      d.claim(this.drivers);
      d.update(dt);
    }
    for (const b of this.miners) b.update(dt, this.env);
    for (const m of this.ms) {
      const seat = m === cur ? null : this.host?.seat(m) ?? null;
      const drv = m === cur || seat ? null : this.drivers.find((d) => d.truck === m);
      // amigo dirigindo: a câmera dele vale (garimpeiro/helicóptero andam relativos à tela)
      if (seat) this.env.camYaw = seat.cy;
      const mc = m === cur ? ctl : seat ? seat.ctl : drv ? drv.ctl : null;
      m.update(dt, this.repairs ? this.repairs.ctl(m, mc) : mc, this.env); // CONSERTOS: efeitos da quebra no controle
      this.env.camYaw = this.camYaw;
    }
    // física em passos fixos de 1/120 s
    this.acc += dt;
    const h = 1 / 120;
    let n = 0;
    const p0 = performance.now();
    while (this.acc >= h && n < 8) {
      for (const m of this.ms) m.physics(h, this.env, m === cur || this.drivers.some((d) => d.truck === m) || !!this.host?.seat(m));
      this.acc -= h;
      n++;
    }
    if (n >= 8) this.acc = 0;
    this.prof.phys += (performance.now() - p0 - this.prof.phys) * 0.05;
    collide(this.ms, w);
    for (const m of this.ms) m.sync(dt);
    this.repairs?.step(dt); // CONSERTOS: desgaste, quebras, emergência do freio, HUD
    // fuga: virou? desvira sozinho depois de 2 s
    if (cur.veh && cur.veh.flipped() && Math.abs(cur.veh.speed) < 1) {
      this.hintT += dt;
      if (this.hintT > 2) {
        this.hintT = 0;
        const v = cur.veh;
        v.place(v.pos.x, v.pos.z, v.yaw(), w.T);
        notify(t('gb.unflip', 'Desvirado!'), { icon: 'refresh' });
      }
    }
    // máquinas dos ajudantes também se desviram sozinhas
    for (const m of this.ms) {
      const v = m.veh;
      if (!v || m === cur || v.asleep) continue;
      if (v.flipped()) {
        this.flipT.set(m, (this.flipT.get(m) ?? 0) + dt);
        if ((this.flipT.get(m) ?? 0) > 2) {
          v.place(v.pos.x, v.pos.z, v.yaw(), w.T);
          this.flipT.delete(m);
        }
      }
    }
    this.plantStep(dt);
    this.proc?.step(dt);
    this.exportStep(dt);
    this.fire!.step(dt, this);
    this.rainStep(dt);
    // som do motor
    this.motorSound(dt, cur.veh ? Math.max(cur.veh.input.gas, cur.veh.input.brake) : ctl.gas);
    this.camp?.step(dt); // CAMP: objetivos e obra
    if (this.camp?.camera(dt, w.camera)) this.footFpOff();
    else if (this.camOverride && this.curView() === 'fp') {
      // testes: câmera livre também na 1ª pessoa
      this.footFpOff();
      const o = this.camOverride;
      w.camera.position.set(o[0], o[1], o[2]);
      w.camera.lookAt(o[3], o[4], o[5]);
      w.follow(o[3], o[5]);
    } else if (this.inMine) this.mineCamera(dt);
    else this.camera(dt);
    // pickup descarregando na moega
    if (cur instanceof Pickup && ctl.act2 && w.built('plant') && cur.pos.distanceTo(this.hopperPos(_v)) < 9) cur.unload(dt, this.hopper);
    this.present(dt);
    // autosave
    this.saveT += dt;
    if (this.saveT > 45) {
      this.saveT = 0;
      this.persist();
    }
  }

  /** motor pela rotação e pela força: subida, carga, terra na lâmina ou na caçamba (sound.ts) */
  private motorSound(dt: number, gas: number): void {
    const cur = this.cur!;
    const v = cur.veh;
    if (this.inMine || cur === this.worker) return motor.set(dt, null, 0, 0, 0, 0);
    if (!v) return motor.set(dt, cur.kind, 1, gas, 0, 0);
    const up = Math.max(0, _v.set(0, 0, 1).applyQuaternion(v.q).y * Math.sign(v.speed || 1));
    let rpm = this.guest ? 0.25 + Math.abs(v.speed) / 9 : v.rpm;
    let load = gas * (0.42 + up * 2.2 + cur.fill * 0.3);
    if (cur instanceof Excavator) {
      rpm = Math.max(rpm, 0.34 + cur.hyd * 0.42) - cur.strain * 0.14;
      load = Math.max(load, cur.hyd * 0.35 + cur.strain * 0.75);
    }
    motor.set(dt, cur.kind, rpm, gas, load, v.speed);
  }

  private rainStep(dt: number): void {
    const w = this.w!;
    this.rainK += ((this.rainOn ? 1 : 0) - this.rainK) * Math.min(1, dt * 0.4);
    w.T.rain = Math.max(w.T.rain * (1 - dt * 0.01), this.rainK * Math.min(1, w.T.rain + dt * 0.02));
    if (!this.rainOn) w.T.rain = Math.max(0, w.T.rain - dt * 0.004);
    w.T.uRain.value = w.T.rain;
    w.setRain(this.rainK);
    this.sv!.rain = this.rainOn;
    this.water?.step(dt);
  }

  /** convidado: não simula — mostra o que o anfitrião manda, anda o próprio garimpeiro e manda a entrada */
  private stepGuest(dt: number): void {
    const s = this.sv!;
    const mp = this.mp as MpGuest;
    this.time += dt;
    s.played += dt;
    const ctl = this.paused ? this.idleCtl : this.hud!.read(dt);
    this.rp?.pre(dt, ctl); // RP
    this.syncView();
    this.env.camYaw = this.camYaw;
    const cur = this.cur!;
    mp.frame(dt);
    this.repairs?.stepGuest(dt); // CONSERTOS
    if (cur === this.worker) this.worker.update(dt, ctl, this.env);
    else if (cur instanceof Excavator) cur.cam.yawOff = cur.swing + (ctl.drive ? 0 : 0.38);
    mp.sendInput(ctl, dt);
    this.rainStep(dt);
    this.motorSound(dt, Math.max(ctl.gas, ctl.brake));
    this.camp?.step(dt); // CAMP (convidado: só o visual das obras)
    if (this.camp?.camera(dt, this.w!.camera)) this.footFpOff();
    else this.camera(dt);
    this.plantSpin = mp.plantSpin;
    this.plantVisual(dt);
    this.proc?.step(dt);
    // a mina subterrânea é só do anfitrião nesta versão
    this.mineNoteT -= dt;
    if (s.mineOpen && cur === this.worker && this.nearPortalPos() && this.mineNoteT <= 0) {
      this.mineNoteT = 10;
      notify(t('gb.mp.mineHost', 'A mina subterrânea é só do anfitrião por enquanto'), { icon: 'warning' });
    }
    this.present(dt);
  }

  /** o que todo mundo vê: detector, seta, HUD, partículas e terreno */
  private present(dt: number): void {
    const w = this.w!;
    const s = this.sv!;
    const hud = this.hud!;
    const cur = this.cur!;
    if (cur === this.worker && !this.inMine) this.bodyFx(dt, this.worker);
    // detector
    const det = !this.inMine && this.detOn && (cur === this.worker || cur.kind === 'excavator' || cur.kind === 'pickup') ? this.detect(cur.pos.x, cur.pos.z) : null;
    if (det !== null) {
      this.detV += (det - this.detV) * Math.min(1, dt * 4);
      this.detBeep -= dt;
      if (this.detV > 0.15 && this.detBeep <= 0) {
        this.detBeep = 1.3 - this.detV * 1.15;
        audio.tick(Math.min(4, Math.floor(this.detV * 5)));
      }
    }
    // seta para o objetivo
    let arrow: { a: number; icon: IconKey; dist: number } | null = null;
    const fp = this.mp instanceof MpGuest ? this.mp.fireTgt : this.fire!.target();
    const ca = fp ? undefined : this.camp?.arrow(); // CAMP: objetivo do começo do zero
    const mk = this.mapPin;
    if (mk && Math.hypot(mk.x - cur.pos.x, mk.z - cur.pos.z) < 4) this.mapPin = null;
    const ad = this.rp?.aidAt;
    if (fp) arrow = this.arrowTo(fp.x, fp.z, 'fire');
    else if (ad && Math.hypot(ad.x - cur.pos.x, ad.z - cur.pos.z) < 14) arrow = null; // já está no vizinho: uma seta só
    else if (this.mapPin) arrow = this.arrowTo(this.mapPin.x, this.mapPin.z, 'arrow');
    else if (ca !== undefined) arrow = ca ? this.arrowTo(ca.x, ca.z, ca.icon) : null;
    else if (cur.fill > 0.9 && w.built('plant')) {
      this.hopperPos(_v);
      arrow = this.arrowTo(_v.x, _v.z, 'plant');
    } else if (!s.tips.includes('gold1') && cur === this.worker) {
      // primeira vez: leva até a jazida rasa perto do acampamento
      const d0 = w.map.deposits[0];
      if (Math.hypot(d0.x - cur.pos.x, d0.z - cur.pos.z) > 5) arrow = this.arrowTo(d0.x, d0.z, 'detector');
    }
    if (!s.tips.includes('gold1') && s.stock > 0) s.tips.push('gold1');
    const hp = this.hopperPos(_v);
    const nearHopper = w.built('plant') && cur.pos.distanceTo(hp) < 9;
    hud.update({
      money: s.money,
      stock: s.stock,
      fill: this.inMine ? this.ug!.cargo.vol / this.ug!.cargo.cap : cur.fill,
      cargoGold: this.inMine ? this.ug!.cargo.gold : cur.cargo.gold,
      rpm: cur.veh ? cur.veh.rpm : 0,
      speed: 3.6 * (cur.veh ? cur.veh.speed : cur instanceof Heli ? cur.vel.length() : 0),
      gear: cur.veh ? cur.veh.gear : 1,
      auto: cur.veh ? cur.veh.input.auto : true,
      det: det === null ? null : this.detV,
      arrow,
      canEnter: this.inMine ? Math.hypot(this.ug!.pos.x - this.ug!.cx(this.ug!.entrance), this.ug!.pos.z - this.ug!.cz(this.ug!.entrance)) < UGCS * 2.3 : cur === this.worker ? !!this.nearMachine() || this.nearPortal() : false,
      hot2: (nearHopper && cur.fill > 0.01 && (cur !== this.worker || this.worker.held)) || (cur === this.worker && this.worker.held && cur.fill > 0.01 && !!this.bedNear()),
      water: cur === this.worker && !this.inMine && (this.worker!.water > 0 || !!this.worker!.waterNear(this.w!)),
      barrow: cur === this.worker && !this.inMine && !this.worker!.noBarrow ? (this.worker!.held ? 'drop' : this.worker!.canGrab() ? 'grab' : null) : null,
      waterK: cur === this.worker ? this.worker!.water : 0,
      swim: cur === this.worker && this.worker!.body.swim.swimming,
      dive: cur === this.worker && this.worker!.body.swim.swimming && (this.worker!.body.swim.dive > 0.05 || this.deepHere()),
      air: this.worker!.body.swim.air,
    });
    // partículas, terreno
    w.clods.update(dt, w.T, w.waterY);
    w.drops.update(dt, w.T, w.waterY);
    // ESCAVAÇÃO: torrões/poeira + cabine, monitor e som da escavadeira que o jogador opera
    if (this.excav) {
      const ex = this.excav;
      ex.step(dt);
      const e = cur instanceof Excavator ? cur : null;
      ex.present(dt, e, !!e && !this.hud!.ctl.drive && this.views.get(this.camCtx()) !== 'fp', false, this.paused || !!this.camp?.busy, this.r?.domElement.clientHeight ?? 600);
    }
    this.cabTick(dt, cur);
    w.rain.update(this.time, this.camPos, this.rainK);
    w.veg?.update(this.time, this.camPos.x, this.camPos.y, this.camPos.z, cur.pos.x, cur.pos.z, cur === this.worker ? 0.6 : cur.veh ? cur.rad * 1.2 : 0);
    const f0 = performance.now();
    w.T.flush();
    this.prof.flush += (performance.now() - f0 - this.prof.flush) * 0.05;
    this.rp?.post(dt); // RP
  }

  private bedNear(): Machine | null {
    const wk = this.worker!;
    // boca da caçamba do carrinho de mão
    const fx = wk.lipW.x;
    const fz = wk.lipW.z;
    for (const m of this.ms) if ((m instanceof Truck || m instanceof Pickup) && m.inBed(_v.set(fx, Math.max(wk.lipW.y + 0.3, wk.group.position.y + 1), fz), 0.9)) return m;
    return null;
  }

  /* ---------------- CARRINHO: largar / pegar ---------------- */
  private toggleBarrow(): void {
    const wk = this.worker;
    if (!wk || this.cur !== wk || this.inMine || wk.noBarrow) return;
    if (wk.held) {
      wk.dropBarrow();
      sfx.thunk();
      tap('light');
      if (!this.sv!.tips.includes('bar-drop')) {
        this.sv!.tips.push('bar-drop');
        this.say(t('gb.bar.tipDrop', 'Carrinho no chão! Ande livre. Perto dele, toque de novo para pegar.'));
      }
    } else if (wk.canGrab()) {
      wk.grabBarrow(this.w);
      sfx.click();
      tap('light');
    } else return;
    if (this.mp instanceof MpGuest) this.mp.action('barrow', { b: wk.netBarrow() });
  }

  /* ---------------- vista da câmera ---------------- */
  private camCtx(): CamCtx {
    const c = this.cur;
    if (this.inMine || !c || c === this.worker) return 'foot';
    return c instanceof Heli ? 'heli' : 'veh';
  }
  private curView(): CamView {
    return this.views.get(this.camCtx());
  }
  /** aplica a vista: 1ª pessoa esconde o Bloop; 1ª e de frente usam controle "tanque" */
  private syncView(): void {
    const v = this.curView();
    const wk = this.worker;
    const foot = this.cur === wk;
    if (wk) {
      wk.fp = foot && v === 'fp' && !this.inMine && !this.camp?.busy;
      wk.tank = foot && v !== 'tp';
    }
    if (this.ug) {
      this.ug.fp = this.inMine && v === 'fp';
      this.ug.tank = this.inMine && v !== 'tp';
    }
    const k = v + this.camCtx();
    if (k !== this.viewKey) {
      this.viewKey = k;
      this.hud?.setCamBadge(camBadge(v), camLabel(v));
    }
  }
  /** FPKIT — 1ª pessoa a pé: arrastar gira o corpo (o carrinho vai junto) e olha para cima/baixo;
   *  FpCamera põe os olhos (balanço de passo, olho suave na rampa); a pá é um HeldItem */
  private footFp(dt: number, wk: Worker, dYaw: number, dPitch: number, snap: boolean): void {
    const w = this.w!;
    const cam = w.camera;
    const fpc = this.fpc;
    const g = wk.group;
    this.fpEnter(snap);
    fpc.yaw = g.rotation.y + Math.PI;
    fpc.look(dYaw, dPitch);
    g.rotation.y = fpc.yaw - Math.PI;
    this.camYaw = g.rotation.y;
    // rampa: o olhar acompanha o morro (subindo olha para cima, descendo para baixo), suave
    const gp = g.position;
    const sy = Math.sin(g.rotation.y);
    const cy = Math.cos(g.rotation.y);
    const T = w.T;
    const gr = Math.max(-0.8, Math.min(0.8, (T.heightAt(gp.x + sy * 1.2, gp.z + cy * 1.2) - T.heightAt(gp.x - sy * 0.4, gp.z - cy * 0.4)) / 1.6));
    this.fpGrade += (gr - this.fpGrade) * Math.min(1, snap ? 1 : dt * 3);
    // despejando: ergue os pegadores — o olhar sobe junto para ver a terra cair na moega/caçamba
    this.fpDump += ((wk.dumping ? 0.32 : 0) - this.fpDump) * Math.min(1, dt * 4);
    fpc.extraPitch = Math.atan(this.fpGrade) * 0.55 + this.fpDump - this.fpDig * (wk.held ? 0.26 : 0.2);
    const b = wk.body;
    // olhos um pouco atrás do centro do corpo: pegadores e mãos embaixo, a caçamba na frente
    const fx = Math.sin(g.rotation.y);
    const fz = Math.cos(g.rotation.y);
    // empurrando o carrinho: olhos mais atrás e um pouco mais altos — a caçamba desce para o terço de
    // baixo da tela (borda + pegadores + mãos) e o caminho fica visível (antes tapava ~60% do centro)
    // cavando: o olhar desce para onde a lâmina entra
    const dg = wk.digK >= 0 ? 1 : 0;
    this.fpDig += (dg - this.fpDig) * Math.min(1, dt * (dg ? 9 : 5));
    const back = wk.held ? 0.54 : 0.12;
    _fpv.x = g.position.x - fx * back;
    _fpv.z = g.position.z - fz * back;
    _fpv.y = g.position.y + (wk.held ? 0.22 : 0);
    _fpv.speedK = b.speedK;
    _fpv.grounded = b.grounded;
    _fpv.crouchK = b.crouchK;
    fpc.apply(cam, dt, _fpv, null);
    // cavando ao lado do carrinho: o rosto vira para o buraco
    if (wk.held && this.fpDig > 0.001) cam.quaternion.premultiply(_dq.setFromAxisAngle(_dg.set(0, 1, 0), -0.38 * this.fpDig));
    // nunca dentro do morro (descendo de costas, borda de buraco)
    const floor = Math.max(w.T.heightAt(cam.position.x, cam.position.z) + 0.35, b.swim.dive > 0.12 ? -1e9 : w.waterY(cam.position.x, cam.position.z) + 0.16);
    if (cam.position.y < floor) cam.position.y = floor;
    this.camPos.copy(cam.position);
    this.heldTick(dt, wk, true);
    w.follow(g.position.x, g.position.z);
    w.veg?.occlude(cam.position.x, cam.position.z, g.position.x + fx * 3, g.position.z + fz * 3);
    this.aimStep(wk, cam);
    this.underFx(w.waterY(cam.position.x, cam.position.z) - cam.position.y);
    this.water?.camFx(cam, dt);
  }
  /** mira: onde o centro da tela bate no chão ou na água (a pá corta e a água cai exatamente ali) */
  private aimStep(wk: Worker, cam: THREE.PerspectiveCamera): void {
    const w = this.w!;
    const A = wk.aim;
    A.ok = false;
    const o = cam.position;
    const d = cam.getWorldDirection(_dg2);
    const p = wk.group.position;
    let pt = 0;
    for (let t = 0.3; t < 5.2; t += 0.12) {
      const x = o.x + d.x * t;
      const z = o.z + d.z * t;
      const y = o.y + d.y * t;
      const h = w.T.heightAt(x, z);
      const wy = w.waterY(x, z);
      if (y > Math.max(h, wy)) {
        pt = t;
        continue;
      }
      // refina entre os dois últimos passos
      let lo = pt;
      let hi = t;
      for (let i = 0; i < 5; i++) {
        const m = (lo + hi) / 2;
        const mx = o.x + d.x * m;
        const mz = o.z + d.z * m;
        if (o.y + d.y * m > Math.max(w.T.heightAt(mx, mz), w.waterY(mx, mz))) lo = m;
        else hi = m;
      }
      A.x = o.x + d.x * hi;
      A.z = o.z + d.z * hi;
      A.y = o.y + d.y * hi;
      A.wet = wy > h + 0.05;
      const r = Math.hypot(A.x - p.x, A.z - p.z);
      A.ok = r < 3.1;
      break;
    }
    // empurrando o carrinho a pá corta ao lado: sem mira na caçamba
    const cart = wk.held && !wk.noBarrow;
    const st = this.paused || this.camp?.busy ? 'off' : !A.ok ? 'idle' : A.wet || (wk.water > 0 && wk.pouring > 0.1) ? 'hot' : 'aim';
    this.reticle?.set(cart && !A.wet && wk.water <= 0 ? 'off' : st, A.wet || wk.water > 0 ? '#8fdcff' : '#fff');
  }
  /** 1ª pessoa a pé agora */
  get inFoot(): boolean {
    return this.fpOn;
  }
  private reticle: Reticle | null = null;
  private steps = new FpSteps();
  /** piso embaixo do pé */
  private floorKind(x: number, z: number, y: number): StepFloor {
    const T = this.w!.T;
    if (y > T.heightAt(x, z) + 0.25) return 'wood';
    const m = T.mat[T.idx(x, z)];
    if (m === MAT_GRASS) return 'grass';
    if (m === MAT_SAND) return 'sand';
    if (m === MAT_MUD || T.wetAt(x, z) > 0.55) return 'mud';
    return m === MAT_ROAD ? 'gravel' : 'dirt';
  }
  /** passo, pouso, resgate e trava de corrida do garimpeiro do jogador */
  private bodyFx(dt: number, wk: Worker): void {
    const b = wk.body;
    const p = wk.group.position;
    const fk = this.floorKind(p.x, p.z, p.y);
    if (!this.fpOn) this.walkBob += dt * 8 * b.speedK;
    this.steps.update(this.fpOn ? this.fpc.bob : this.walkBob, b, fk);
    if (b.landed > 0) {
      this.steps.land(b.landed, b.swim.depth > 0.1 ? 'water' : fk);
      if (this.fpOn) this.fpc.kick(Math.min(1, b.landed / 9));
      b.landed = 0;
    }
    if (b.rescued) {
      b.rescued = false;
      p.set(b.x, b.y, b.z);
      this.hud?.unlockRun();
      sfx.whoosh();
      notify(t('gb.w.outWater', 'De volta à margem!'), { icon: 'refresh' });
      this.snapCam();
    }
    const hud = this.hud!;
    hud.root3d.classList.toggle('gb-swim', b.swim.swimming);
  }
  /** olho debaixo da água: turva e esverdeia; `d` = metros abaixo da superfície */
  private underFx(d: number): void {
    const on = d > 0.02 && d < 60;
    if (on && !this.underEl) {
      this.underEl = document.createElement('div');
      this.underEl.className = 'gb-under';
      this.r!.domElement.after(this.underEl);
    }
    if (!this.underEl) return;
    this.underEl.classList.toggle('on', on);
    if (on) this.underEl.style.setProperty('--d', Math.min(1, 0.35 + d * 0.3).toFixed(2));
  }
  private underEl: HTMLDivElement | null = null;
  /** dá para mergulhar aqui? */
  private deepHere(): boolean {
    const p = this.worker!.group.position;
    return this.w!.waterY(p.x, p.z) - this.w!.T.heightAt(p.x, p.z) > 1.55;
  }
  private walkBob = 0;
  /** entrando na 1ª pessoa: olhando um pouco para baixo (a caçamba e os pegadores aparecem) */
  private fpEnter(snap: boolean): void {
    if (this.fpOn && !snap) return;
    this.fpOn = true;
    // plano near curto: mãos/pá perto do olho não cortam
    const cam = this.w!.camera;
    cam.near = 0.12;
    cam.updateProjectionMatrix();
    this.fpc.reset();
    this.fpc.pitch = this.inMine ? -0.2 : this.worker?.held ? -0.33 : -0.2;
    this.lookYaw = this.lookPitch = 0;
  }
  private footFpOff(): void {
    if (!this.fpOn) return;
    this.fpOn = false;
    this.lookYaw = this.lookPitch = 0;
    const cam = this.w!.camera;
    cam.near = 0.3;
    cam.updateProjectionMatrix();
    if (this.heldRoot) this.heldRoot.visible = false;
    this.underEl?.classList.remove('on');
    this.reticle?.set('off');
    if (this.worker) this.worker.aim.ok = false;
    for (const h of this.worker?.hands ?? []) h.children[0].visible = true;
  }
  /** cavar: a lâmina entra no chão no MESMO ponto em que o jogo tira a terra (à frente; empurrando o
   *  carrinho, à direita dele), faz alavanca, ergue a terra e joga no carrinho. Eixos: guinada do corpo */
  private digPose(wk: Worker, dk: number, cam: THREE.PerspectiveCamera): void {
    const root = this.heldRoot!;
    const item = this.heldItem!;
    const g = wk.group;
    const yaw = g.rotation.y;
    const cart = wk.held && !wk.noBarrow;
    // alvo no chão, no referencial da câmera sem inclinação (x = direita, −z = frente)
    const wx = wk.digX;
    const wz = wk.digZ;
    const dx = wx - cam.position.x;
    const dz = wz - cam.position.z;
    const tx = -dx * Math.cos(yaw) + dz * Math.sin(yaw);
    const tz = -(dx * Math.sin(yaw) + dz * Math.cos(yaw));
    const ty = this.w!.T.heightAt(wx, wz) - cam.position.y;
    const L = 1.44;
    const K = cart ? DIG_SIDE : DIG_FRONT;
    let i = 0;
    while (i < K.length - 2 && dk > K[i + 1][0]) i++;
    const u = Math.max(0, Math.min(1, (dk - K[i][0]) / (K[i + 1][0] - K[i][0])));
    const e = u * u * (3 - 2 * u);
    const at = (k: DigKey, G: THREE.Vector3, D: THREE.Vector3) => {
      D.set(k[4], k[5], k[6]).normalize();
      // chão = 1: a posição dada é a do bico, relativa ao alvo; 0: a do punho, relativa ao olho
      if (k[7]) G.set(tx + k[1], ty + k[2], tz + k[3]).addScaledVector(D, -L);
      else G.set(k[1], k[2], k[3]);
    };
    at(K[i], _dg, _dd);
    at(K[i + 1], _dg2, _dd2);
    item.position.copy(_dg).lerp(_dg2, e);
    _dd.lerp(_dd2, e).normalize();
    // o item foi montado com a pá na direção HELD_D
    item.quaternion.setFromUnitVectors(HELD_D, _dd);
    root.quaternion.setFromAxisAngle(_dg.set(0, 1, 0), yaw + Math.PI);
    this.heldSoil!.visible = dk > 0.5 && dk < 0.84;
  }
  private fpDig = 0;
  private heldSoil: THREE.Object3D | null = null;
  private heldHue = -1;
  private heldItem: THREE.Group | null = null;
  private heldGrips: THREE.Object3D[] = [];
  private heldArms: Arms | null = null;
  private openArms: Arms | null = null;
  /** pá na mão em 1ª pessoa (segue a câmera; balança no passo; golpe ao cavar). Sem o carrinho
   *  ela fica sempre na mão; empurrando o carrinho só aparece cavando */
  private heldTick(dt: number, wk: Worker, on: boolean): void {
    const w = this.w!;
    const hue = wk.handColor.getHex();
    if (!this.heldRoot || this.heldHue !== hue) {
      this.heldHue = hue;
      if (this.heldRoot) w.scene.remove(this.heldRoot);
      const root = new THREE.Group();
      const item = new THREE.Group();
      const sh = buildShovel();
      // pá em diagonal: punho em D na mão direita (perto do quadril), a esquerda no meio do cabo,
      // a lâmina à frente e para baixo ("entra" no chão no golpe)
      const d = HELD_D;
      sh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d);
      sh.position.copy(d).multiplyScalar(0.2);
      const gr = [new THREE.Object3D(), new THREE.Object3D()];
      gripTo(gr[0], 1, [0, 0.006, 0.3], [-0.35, 0.1, 1], [0.5, 0.45, -0.6]);
      gripTo(gr[1], -1, [0, 0.002, -0.2], [1, 0, 0], [0, 0.28, -1]);
      sh.add(...gr);
      // terra na lâmina
      const soil = part((b) => pile(b, rpoly([[-0.09, -0.15], [0.09, -0.15], [0.105, 0.03], [0.05, 0.13], [-0.05, 0.13], [-0.105, 0.03]], 0.03, 2).map(([x, z]) => [x, 0, z] as [number, number, number]), 0.085, { seed: 7, skirt: 0.02, taper: 0.7, clods: 26, size: 0.03 }), 9, 0.01);
      soil.position.set(0, -0.045, 1.07);
      sh.add(soil);
      this.heldSoil = soil;
      item.add(sh);
      // braços no referencial da cabeça (+z = para a frente, +x = esquerda)
      const arms = new Arms(hue, [[0.21, -0.34, -0.12], [-0.21, -0.34, -0.12]], 0.31, 0.29);
      arms.group.rotation.y = Math.PI;
      const open = new Arms(hue, [[0.21, -0.34, -0.12], [-0.21, -0.34, -0.12]], 0.31, 0.29, 1.1, 0.012, true);
      open.group.rotation.y = Math.PI;
      this.openArms = open;
      this.cupObj = this.buildCup();
      root.add(item, arms.group, open.group, this.cupObj, ...this.freeGrips);
      root.traverse((o) => {
        o.frustumCulled = false;
      });
      w.scene.add(root);
      this.heldRoot = root;
      this.heldItem = item;
      this.heldGrips = gr;
      this.heldArms = arms;
      this.held = new HeldItem(item, { base: [0.27, -0.27, -0.4], rot: [0, 0, 0] });
    }
    const root = this.heldRoot;
    const dk = wk.digK;
    const swim = on && wk.body.swim.swimming;
    // com água nas mãos ela aparece; cavar traz a pá de volta na hora
    const cup = on && !swim && dk < 0 && wk.water > 0 && wk.vessel !== 'barrow' && (!wk.held || wk.noBarrow);
    const shovel = on && !swim && !cup && (!wk.held || wk.noBarrow || dk >= 0);
    // empurrando o carrinho: os braços vão até os punhos dele
    const cart = on && wk.held && !wk.noBarrow && !shovel && !cup && !swim;
    root.visible = shovel || cart || cup || swim;
    this.heldItem!.visible = shovel;
    // em 1ª pessoa quem segura são os braços da câmera
    for (const h of wk.hands) h.children[0].visible = !on;
    if (!root.visible) {
      return;
    }
    const cam = w.camera;
    root.position.copy(cam.position);
    this.held!.update(dt, wk.body.speedK, this.fpc.lookDX, this.fpc.lookDY);
    if (dk >= 0 && shovel) this.digPose(wk, dk, cam);
    else {
      root.quaternion.copy(cam.quaternion);
      this.heldSoil!.visible = false;
    }
    if (cup || swim) this.handPose(wk, swim);
    this.cupObj!.visible = cup;
    root.updateMatrixWorld(true);
    const from = cart ? wk.hands : cup || swim ? this.freeGrips : this.heldGrips;
    // nadando ou com água em concha as mãos são abertas; no balde e no cabo, fechadas
    const free = swim || (cup && wk.vessel === 'hand');
    this.openArms!.group.visible = free;
    this.heldArms!.group.visible = !free;
    const arms = free ? this.openArms! : this.heldArms!;
    arms.follow(0, from[0]);
    arms.follow(1, from[1]);
    arms.solve();
  }
  /** mãos livres: braçada nadando; em concha (ou com o balde) levando água */
  private freeGrips = [new THREE.Object3D(), new THREE.Object3D()];
  private cupObj: THREE.Group | null = null;
  private cupWater: THREE.Mesh | null = null;
  private cupPail: THREE.Object3D | null = null;
  private handPose(wk: Worker, swim: boolean): void {
    const [L, R] = this.freeGrips;
    if (swim) {
      // peito: estica juntas na frente, abre para os lados empurrando a água e recolhe
      const ph = wk.body.swim.stroke;
      const k = 0.35 + wk.body.speedK * 0.65;
      const open = Math.max(0, Math.sin(ph)) * k;
      const z = -0.5 - 0.13 * Math.cos(ph) * k;
      const x = 0.1 + open * 0.26;
      const y = -0.2 - open * 0.05 + Math.sin(ph * 2) * 0.012;
      // palmas para baixo; ao abrir elas viram para fora e para trás
      gripTo(L, 1, [-x, y, z], [1, -0.15 - open * 0.8, -open * 0.3], [0.1 + open * 0.35, -0.22, 1]);
      gripTo(R, -1, [x, y, z], [-1, -0.15 - open * 0.8, -open * 0.3], [-0.1 - open * 0.35, -0.22, 1]);
      return;
    }
    const b = Math.sin(this.fpc.bob * 2) * 0.008 * wk.body.speedK;
    const p = wk.pouring;
    const c = this.cupObj!;
    const pail = wk.vessel === 'bucket';
    this.cupPail!.visible = pail;
    c.position.set(0.02, (pail ? -0.27 : -0.19) + b + p * 0.05, -0.5 - p * 0.05);
    c.rotation.set(-p * (pail ? 1.05 : 0.5), 0, 0);
    const lv = 0.25 + wk.water * 0.75;
    this.cupWater!.scale.set(pail ? 1.75 : lv, 1, pail ? 1.75 : lv);
    this.cupWater!.position.y = pail ? -0.1 + wk.water * 0.13 : 0.004 + wk.water * 0.012;
    this.cupWater!.visible = wk.water > 0.03;
    if (pail) {
      // uma mão de cada lado da borda, polegar por cima
      gripTo(L, 1, [-0.115, -0.26 + b + p * 0.08, -0.47], [0.1, 1, -0.15], [-0.3, -0.25, 1]);
      gripTo(R, -1, [0.155, -0.26 + b + p * 0.08, -0.47], [-0.1, 1, -0.15], [0.3, -0.25, 1]);
    } else {
      // concha: palmas para cima, mindinhos encostados
      gripTo(L, 1, [-0.027, -0.2 + b + p * 0.05, -0.47], [-1, 0.42, -0.1], [-0.28, -0.35, 1]);
      gripTo(R, -1, [0.067, -0.2 + b + p * 0.05, -0.47], [1, 0.42, -0.1], [0.28, -0.35, 1]);
    }
  }
  private buildCup(): THREE.Group {
    const c = new THREE.Group();
    const w = new THREE.Mesh(new THREE.CircleGeometry(0.062, 20).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0x7fc4e0, specular: 0xffffff, shininess: 140, transparent: true, opacity: 0.82 }));
    w.renderOrder = 3;
    this.cupWater = w;
    const pail = part((b) => {
      b.use(SURF.steel, 0xaab4ba);
      b.lathe([[0, -0.13], [0.088, -0.13], [0.094, -0.126], [0.108, -0.03], [0.112, -0.026], [0.111, -0.02], [0.119, 0.055], [0.126, 0.06], [0.125, 0.068], [0.118, 0.069], [0.111, 0.058], [0.088, -0.118], [0, -0.118]], 'y', 0, 0, 0, 28);
    }, 9, 0.004);
    this.cupPail = pail;
    c.add(w, pail);
    return c;
  }
  private cabIn: Machine | null = null;
  private cabGear = 1;
  private cabFov = 58;
  private cabShift = 0;
  /** posto do motorista: volante, alavancas, painel e mãos da máquina que o jogador dirige */
  private cabTick(dt: number, cur: Machine): void {
    const cam = this.w!.camera;
    const fp = !this.inMine && !this.camOverride && this.views.get(this.camCtx()) === 'fp' && !!cur.cockpit;
    this.hud!.setCab(fp);
    if (this.cabIn && (this.cabIn !== cur || !fp)) {
      this.cabIn.cockpit!.show(false);
      this.cabIn = null;
      cam.near = 0.3;
      cam.fov = this.cabFov;
      cam.updateProjectionMatrix();
    }
    if (fp && !this.cabIn) {
      this.cabIn = cur;
      cur.cockpit!.show(true, this.worker!.handColor.getHex());
      cam.near = 0.09;
      this.cabFov = cam.fov;
      cam.fov = Math.max(cam.fov, cur.cockpit!.o.fov ?? 64);
      cam.updateProjectionMatrix();
    }
    const cp = cur.cockpit;
    if (!cp) return;
    const v = cur.veh;
    const ctl = this.hud!.ctl;
    const gear = v ? v.gear : 1;
    if (gear !== this.cabGear) {
      this.cabGear = gear;
      this.cabShift = 0.75;
    }
    this.cabShift = Math.max(0, this.cabShift - dt);
    const dump = cur instanceof Truck && Math.abs((cur.raise ? 1 : 0) - Math.min(1, cur.tilt * 2)) > 0.05 && cur.raise;
    const doz = cur instanceof Dozer;
    cp.tick(dt, {
      steer: v ? v.input.steer : 0,
      gauges: { kmh: v ? Math.abs(v.speed) * 3.6 : 0, max: 100, rpm: v ? v.rpm : 0, gear: gear < 0 ? 'R' : String(gear), fuel: this.rp?.fuelK(cur) ?? null, temp: 0.5, load: cur.fill },
      lever: this.cabShift > 0.12 || dump ? 1 : 0,
      lz: dump ? -1 : gear % 2 ? 0.7 : -0.7,
      lx: dump ? 0 : ((gear >> 1) % 3) - 1,
      sl: doz ? [ctl.mx, ctl.brake - ctl.gas] : [ctl.mx, ctl.my],
      sr: doz ? [0, (ctl.up ? 1 : 0) - (ctl.down ? 1 : 0)] : ctl.act ? [Math.sin(this.time * 2.3), Math.cos(this.time * 1.7)] : [ctl.rx, ctl.ry],
      map: !fp ? undefined : cur instanceof Excavator || cur instanceof Dozer ? (x, w, h) => cur.drawMonitor(x, w, h) : this.yardMap,
    });
  }
  /** mapa do pátio no painel: rumo à lavadora */
  private yardMap = (x: CanvasRenderingContext2D, w: number, h: number): void => {
    const c = this.cur!;
    const m = this.w!.map;
    const y = c.yaw();
    const dx = m.plant.x - c.pos.x;
    const dz = m.plant.z - c.pos.z;
    const a = dx * Math.cos(y) - dz * Math.sin(y);
    const b = dx * Math.sin(y) + dz * Math.cos(y);
    const d = Math.hypot(dx, dz);
    const k = d > 260 ? 260 / d : 1;
    drawMap(x, w, h, [[0, 0, 0], [a * k * 0.35, 0, b * k * 0.45], [a * k, 0, b * k]], t('gb.plant', 'Lavadora'), `${Math.round(d)} m`);
  };
  /** 1ª pessoa nas máquinas: capô/cabine */
  private fpCamera(dt: number, c: Machine): void {
    const cam = this.w!.camera;
    // CABINE: no banco, com painel, volante, alavancas e mãos (models/cockpit.ts)
    if (c.cockpit) {
      if (this.lookIdle > 2.5) this.lookYaw *= 1 - Math.min(1, dt * 1.5);
      c.cockpit.camera(cam, this.lookYaw, -this.lookPitch * 0.8);
      this.camPos.copy(cam.position);
      this.w!.follow(c.pos.x, c.pos.z);
      this.water?.camFx(cam, dt);
      return;
    }
    // máquina: em cima do capô/cabine, olhando para a frente da máquina (+ o arrasto)
    let box = this.hood.get(c);
    if (!box) {
      const g = c.group;
      const pp = g.position.clone();
      const qq = g.quaternion.clone();
      g.position.set(0, 0, 0);
      g.quaternion.identity();
      g.updateMatrixWorld(true);
      box = new THREE.Box3().setFromObject(g);
      g.position.copy(pp);
      g.quaternion.copy(qq);
      g.updateMatrixWorld(true);
      this.hood.set(c, box);
    }
    if (this.lookIdle > 2.5) this.lookYaw *= 1 - Math.min(1, dt * 1.5);
    c.group.updateMatrixWorld();
    const exc = c instanceof Excavator;
    // escavadeira: cabine gira com a casa
    const yaw = (exc ? (c as Excavator).headYaw() : c.yaw() + c.cam.yawOff) + this.lookYaw;
    // CABINE: olho do operador logo à frente do vidro (não dentro da lataria — antes a tela ficava preta);
    // a moldura da cabine e o monitor são desenhados por cima (excav/cab.ts)
    if (exc) (c as Excavator).cabEye(_v);
    else _v.set(0, box.max.y + 0.3, box.max.z * 0.3).applyMatrix4(c.group.matrixWorld);
    this.camPos.copy(_v);
    _v2.set(0, 0, 1).applyQuaternion(c.group.quaternion);
    const slope = Math.max(-0.5, Math.min(0.5, _v2.y));
    // escavadeira: olha mais para baixo (a caçamba trabalha no chão, à frente)
    const pd = (exc ? 0.36 : 0.12) + this.lookPitch * 0.8 - slope;
    cam.position.copy(this.camPos);
    cam.lookAt(_v.x + Math.sin(yaw) * Math.cos(pd), _v.y - Math.sin(pd), _v.z + Math.cos(yaw) * Math.cos(pd));
    this.w!.follow(c.pos.x, c.pos.z);
    this.water?.camFx(cam, dt);
  }

  private arrowTo(x: number, z: number, icon: IconKey): { a: number; icon: IconKey; dist: number } {
    const p = this.cur!.pos;
    const a = Math.atan2(x - p.x, z - p.z);
    const rel = a - this.camYaw;
    return { a: -rel, icon, dist: Math.hypot(x - p.x, z - p.z) };
  }

  /** sinal do detector 0..1: teor alcançável perto (fundo demais quase não apita) */
  private detect(x: number, z: number): number {
    const T = this.w!.T;
    let best = 0;
    for (let a = -2; a <= 2; a++)
      for (let b = -2; b <= 2; b++) {
        const px = x + a * 1.6;
        const pz = z + b * 1.6;
        const k = T.idx(px, pz);
        const dug = Math.max(0, T.h0[k] - T.h[k]);
        const reach = Math.max(0, T.oreD[k] - dug - 1.2);
        const v = T.oreR[k] * Math.exp(-(a * a + b * b) * 0.32) * Math.exp(-reach / 2.2);
        if (v > best) best = v;
      }
    return 1 - Math.exp(-best / 18);
  }

  /* ---------------- lavadora ---------------- */
  private plantStep(dt: number): void {
    const s = this.sv!;
    const w = this.w!;
    const pl = w.plant;
    if (s.plantVol > 1e-4) {
      const v0 = Math.min(s.plantVol, PLANT_RATE[s.upg.plant] * (this.proc ? this.proc.rateMul() : 1) * dt);
      const v = this.water ? this.water.wash(v0) : v0;
      const g = (s.plantGold * v) / s.plantVol;
      s.plantVol -= v;
      s.plantGold -= g;
      if (s.plantVol < 1e-4) s.plantVol = s.plantGold = 0;
      // beneficiamento: só a parte recuperada vira ouro (o resto sai no rejeito)
      const got = this.proc ? this.proc.plantFeed(v, g) : g;
      s.stock += got;
      this.goldToast += got;
      this.tail += v;
      this.plantSpin = Math.min(1, this.plantSpin + dt * 2);
      // água na calha
      if (Math.random() < 0.6) {
        _v.set(2.6, 1.3, 1.6);
        pl.root.localToWorld(_v);
        w.drops.spawn(_v.x, _v.y, _v.z, (Math.random() - 0.5) * 0.4, 0.5, (Math.random() - 0.5) * 0.4, 0.08, 0.6, 0.8, 1);
      }
    } else this.plantSpin = Math.max(0, this.plantSpin - dt);
    // rejeito sai pela esteira e forma um monte atrás
    if (this.tail > 0.15) {
      _v.set(0, 0, -10.2);
      pl.root.localToWorld(_v);
      w.T.deposit(_v.x, _v.z, this.tail, 1.8, this.proc ? this.proc.tailGrade(this.tail, _v.x, _v.z) : 0.05);
      w.T.relax(_v.x, _v.z, 3);
      this.tail = 0;
    }
    this.goldToastT -= dt;
    if (this.goldToast > 0.05 && this.goldToastT <= 0 && s.plantVol < 1e-3) {
      this.toast('+' + (this.goldToast < 10 ? this.goldToast.toFixed(1) : Math.round(this.goldToast)) + ' g');
      audio.coin(2);
      this.goldToast = 0;
      this.goldToastT = 1.5;
    }
    this.plantVisual(dt);
  }
  /** trommel girando, água na calha e barras no estoque (anfitrião e convidado) */
  private plantVisual(dt: number): void {
    const s = this.sv!;
    const pl = this.w!.plant;
    pl.trommel.rotation.x += dt * 2.2 * this.plantSpin;
    const wm = pl.water.material as THREE.MeshPhongMaterial;
    if (wm.map) wm.map.offset.y -= dt * (0.4 + this.plantSpin * 1.6);
    // barras no estoque
    const bars = this.w!.stock.bars;
    const n = Math.min(200, Math.ceil(s.stock / 20));
    if (n !== bars.count) {
      const m4 = new THREE.Matrix4();
      for (let i = bars.count; i < n; i++) {
        const layer = Math.floor(i / 40);
        const k = i % 40;
        m4.makeTranslation(-2.6 + (k % 10) * 0.55, 1.03 + layer * 0.15, -2.4 + Math.floor(k / 10) * 0.45);
        bars.setMatrixAt(i, m4);
      }
      bars.count = n;
      bars.instanceMatrix.needsUpdate = true;
    }
  }

  /* ---------------- caminhão de exportação ---------------- */
  private exportStep(dt: number): void {
    const s = this.sv!;
    const w = this.w!;
    const e = this.exp;
    const path = w.map.gateRoad;
    if (e.st === 0) {
      // CAMP: sem galpão do ouro o caminhão não vem (vende-se no barco)
      if (!w.built('stock')) return;
      s.exportT -= dt;
      if (s.exportT <= 0) {
        s.exportT = EXPORT_EVERY[s.diff];
        if (s.stock < 0.5) return;
        e.st = 1;
        e.seg = 0;
        e.d = 0;
        if (!e.mesh) {
          e.mesh = buildExportTruck();
          w.scene.add(e.mesh);
        }
        e.mesh.visible = true;
        notify(t('gb.exportComing', 'O caminhão do ouro está chegando!'), { icon: 'bag' });
      }
      return;
    }
    const m = e.mesh!;
    const sp = 7;
    const move = (dir: 1 | -1) => {
      // anda ao longo da polilinha (ida 1, volta -1)
      const pts = dir === 1 ? path : [...path].reverse();
      const a = pts[e.seg];
      const b = pts[e.seg + 1];
      const L = Math.hypot(b.x - a.x, b.z - a.z);
      e.d += sp * dt;
      if (e.d >= L) {
        e.d -= L;
        e.seg++;
        if (e.seg >= pts.length - 1) return true;
      }
      const a2 = pts[e.seg];
      const b2 = pts[Math.min(pts.length - 1, e.seg + 1)];
      const L2 = Math.hypot(b2.x - a2.x, b2.z - a2.z) || 1;
      const k = Math.min(1, e.d / L2);
      const x = a2.x + (b2.x - a2.x) * k;
      const z = a2.z + (b2.z - a2.z) * k;
      m.position.set(x, w.T.heightAt(x, z), z);
      m.rotation.y = Math.atan2(b2.x - a2.x, b2.z - a2.z);
      return false;
    };
    if (e.st === 1) {
      if (move(1)) {
        e.st = 2;
        e.t = 4;
      }
    } else if (e.st === 2) {
      e.t -= dt;
      if (e.t <= 0) {
        const take = s.stock <= 60 ? s.stock : Math.max(60, s.stock * 0.35);
        const pay = Math.round(take * GOLD_PRICE[s.diff]);
        s.stock -= take;
        s.sold += take;
        s.money += pay;
        this.earned += pay;
        this.soldSession += take;
        bigMoment(t('gb.sold', 'Vendido! +{n}', { n: pay.toLocaleString('pt-BR') }), { side: true, icon: 'coins', sub: Math.round(take) + ' g' });
        this.host?.event(['sold', pay, Math.round(take)]);
        audio.cash();
        this.say(t('gb.soldSay', 'O caminhão levou o ouro. Dinheiro na conta!'));
        e.st = 3;
        e.seg = 0;
        e.d = 0;
      }
    } else if (e.st === 3) {
      if (move(-1)) {
        e.st = 0;
        m.visible = false;
      }
    }
  }

  /* ---------------- câmera ---------------- */
  private snapCam(): void {
    const c = this.cur!;
    this.camYaw = c.yaw() + c.cam.yawOff;
    this.camera(1, true);
  }
  private camera(dt: number, snap = false): void {
    const w = this.w!;
    const c = this.cur!;
    const cam = w.camera;
    const [dYaw, dPitch] = this.hud!.look.consume(dt);
    const view = this.curView();
    if (view === 'fp' && c instanceof Worker) {
      this.footFp(dt, c, dYaw, dPitch, snap);
      return;
    }
    this.footFpOff();
    if (dYaw || dPitch) {
      this.lookYaw -= dYaw;
      this.lookPitch = Math.max(-0.35, Math.min(0.6, this.lookPitch + dPitch));
      this.lookIdle = 0;
    } else this.lookIdle += dt;
    if (view === 'fp' && !(c instanceof Heli)) {
      this.fpCamera(dt, c);
      return;
    }
    const front = view === 'front';
    const moving = c.veh ? Math.abs(c.veh.speed) > 1.5 : c instanceof Worker ? c.speedNow > 0.5 : false;
    if (this.lookIdle > 2.5 && moving) {
      this.lookYaw *= 1 - Math.min(1, dt * 1.5);
      this.lookPitch *= 1 - Math.min(1, dt * 1.5);
    }
    // o garimpeiro e o helicóptero: câmera só segue devagar (andam relativos à tela)
    const free = (c instanceof Worker || c instanceof Heli) && !front;
    // de frente a pé: na diagonal (o carrinho na frente do Bloop não tapa o rosto)
    let want = c.yaw() + c.cam.yawOff + (front ? Math.PI - (c instanceof Worker ? 0.72 : 0) : 0);
    // dando ré até a moega: câmera de lado mostra caminhão e moega juntos
    if (c instanceof Truck && c.veh && (c.veh.gear < 0 || c.tilt > 0.1) && c.pos.distanceTo(this.hopperPos(_v2)) < 22) want += 1.15;
    if (free) {
      if (!moving) want = this.camYaw - this.lookYaw;
      else want = this.camYaw - this.lookYaw + Math.atan2(Math.sin(want - this.camYaw), Math.cos(want - this.camYaw)) * 0.5;
    }
    // ré: câmera não gira para frente do caminhão de repente
    let d = want - this.camYaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.camYaw += snap ? d : d * Math.min(1, dt * (free ? 2.2 : 3));
    const yaw = this.camYaw + (free ? 0 : this.lookYaw);
    if (free) {
      this.camYaw += this.lookYaw;
      this.lookYaw = 0;
    }
    const mul = [1, 1.6, 0.72][this.camMode];
    // a pé atrás: câmera baixa, nas costas do Bloop (corpo em pé, mãos no pegador, caminho à vista)
    const foot = c instanceof Worker && !front;
    const dist = (foot ? (cam.aspect < 1 ? 5.8 : 4.6) : c.cam.dist) * mul * (front && c instanceof Worker ? 0.8 : 1) * (c instanceof Excavator && cam.aspect < 1 ? 1.35 : 1);
    // de frente a pé: um pouco mais alto (olha por cima do carrinho e vê o Bloop)
    const hgt = (foot ? 2.1 : c.cam.height) * mul * (front ? (c instanceof Worker ? 0.62 : 0.55) : 1) * (1 + this.lookPitch * 1.4);
    const p = c.pos;
    // a pé: mira um pouco à frente (o carrinho de mão aparece na tela)
    const arm = c instanceof Excavator && !front && !this.hud!.ctl.drive;
    const fwd = c instanceof Worker ? (front ? 0.3 : 1.6) : arm ? 4.6 : 0;
    const fy = arm ? (c as Excavator).headYaw() : c.yaw();
    const tx = p.x + Math.sin(fy) * fwd;
    const ty = p.y + (foot ? 0.95 : c.cam.look) - (arm ? 1.5 : 0);
    const tz = p.z + Math.cos(fy) * fwd;
    let cx = tx - Math.sin(yaw) * dist;
    let cz = tz - Math.cos(yaw) * dist;
    // braço: câmera de lado e do alto, mirando onde a caçamba cava (a cabine não tapa a ponta)
    if (arm) {
      cx -= Math.cos(yaw) * 5;
      cz += Math.sin(yaw) * 5;
    }
    // a pé atrás: câmera "por cima do ombro" (o carrinho aparece ao lado do Bloop, não atrás dele)
    if (c instanceof Worker && !front) {
      cx += Math.cos(yaw) * 1.25;
      cz -= Math.sin(yaw) * 1.25;
    }
    let cy = ty + hgt;
    // nunca dentro do terreno: sobe acima do chão na câmera e no meio do caminho
    const T = w.T;
    for (let i = 1; i <= 3; i++) {
      const k = i / 3;
      const gx = tx + (cx - tx) * k;
      const gz = tz + (cz - tz) * k;
      const need = T.heightAt(gx, gz) + 1.1 - (ty + (cy - ty) * k);
      if (need > 0) cy += need / k;
    }
    cx = Math.max(2, Math.min(190, cx));
    cz = Math.max(2, Math.min(190, cz));
    const kk = snap ? 1 : Math.min(1, dt * 6);
    this.camPos.x += (cx - this.camPos.x) * kk;
    this.camPos.y += (cy - this.camPos.y) * kk;
    this.camPos.z += (cz - this.camPos.z) * kk;
    const floor = T.heightAt(this.camPos.x, this.camPos.z) + 0.9;
    if (this.camPos.y < floor) this.camPos.y = floor;
    // prédios: câmera não entra — encurta até a parede e, se ficar perto demais, sobe por cima do telhado
    {
      let tMin = 1;
      let roof = 0;
      let under = Infinity;
      const dx = this.camPos.x - tx;
      const dz = this.camPos.z - tz;
      const L2 = dx * dx + dz * dz || 1;
      for (const b of w.blockers) {
        if (b.off) continue;
        // entrada do segmento alvo→câmera no círculo do prédio
        const fx = tx - b.x;
        const fz = tz - b.z;
        const bb = fx * dx + fz * dz;
        const cc = fx * fx + fz * fz - b.r * b.r;
        if (cc >= 0 && this.camPos.y > b.y + 0.5) continue;
        if (cc < 0) {
          // alvo embaixo do telhado (galpão/garagem): a câmera fica embaixo dele, não em cima vendo só o telhado
          if (b.y >= 2.2) under = Math.min(under, b.y);
          continue;
        }
        const disc = bb * bb - L2 * cc;
        if (disc < 0) continue;
        const t0 = (-bb - Math.sqrt(disc)) / L2;
        if (t0 > 0 && t0 < tMin) {
          tMin = t0;
          roof = b.y;
        }
      }
      if (foot) {
        // a pé: em vez de grudar nas costas do Bloop, a câmera sobe e olha por cima do prédio
        const up = tMin < 1 ? Math.max(0, roof + 1 - this.camPos.y) : 0;
        this.footUp += (up - this.footUp) * (snap ? 1 : Math.min(1, dt * 4));
      } else if (tMin < 1) {
        const k = Math.max(0.35, tMin - 0.06);
        this.camPos.x = tx + dx * k;
        this.camPos.z = tz + dz * k;
        if (tMin < 0.5) this.camPos.y = Math.max(this.camPos.y, roof + 1);
      }
      if (under < Infinity && this.camPos.y > under - 0.35) {
        this.camPos.x = tx + (this.camPos.x - tx) * 0.6;
        this.camPos.z = tz + (this.camPos.z - tz) * 0.6;
        this.camPos.y = Math.max(T.heightAt(this.camPos.x, this.camPos.z) + 0.6, under - 0.35);
      }
    }
    cam.position.copy(this.camPos);
    if (foot) cam.position.y += this.footUp;
    cam.lookAt(tx, ty, tz);
    if (this.camOverride) {
      const o = this.camOverride;
      cam.position.set(o[0], o[1], o[2]);
      cam.lookAt(o[3], o[4], o[5]);
    }
    w.follow(tx, tz);
    // árvores entre a câmera e o jogador somem (nunca tapam a vista)
    w.veg?.occlude(cam.position.x, cam.position.z, tx, tz);
    this.water?.camFx(cam, dt);
  }
  camOverride: number[] | null = null;
  private footUp = 0;
  /** testes: passos de simulação por quadro */
  speedup = 1;
  private flipT = new Map<Machine, number>();
  prof = { step: 0, render: 0, phys: 0, flush: 0 };

  private render(dt = 1 / 60): void {
    if (this.mp && this.w) this.mp.tags(this.w.camera);
    if (!this.inMine) this.cabIn?.cockpit?.mirrorPass(this.r!, this.w!.scene, this.gov.tier);
    const r = this.r!;
    if (this.inMine && this.ug) {
      const tm = r.toneMapping;
      r.toneMapping = THREE.NoToneMapping;
      r.render(this.ug.scene, this.w!.camera);
      r.toneMapping = tm;
    } else {
      this.w!.atmos?.eye(this.cabIn ? 'cabine' : this.cur ? 'fora' : 'pe');
      this.w!.draw(r, dt);
    }
  }

  /* ---------------- qualidade ---------------- */
  private applyTier(tier: Tier): void {
    this.w?.setTier(tier);
    this.water?.setTier(tier);
    this.applyPR();
  }
  private applyPR(): void {
    if (!this.r) return;
    this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, [0.75, 0.9, 1.1, 1.5][this.gov.tier]) * this.resK);
    this.resize();
  }
  private resize(): void {
    if (!this.r || !this.w) return;
    const W = this.wrap.clientWidth || 1;
    const H = this.wrap.clientHeight || 1;
    this.r.setSize(W, H, false);
    this.w.camera.aspect = W / H;
    this.w.camera.fov = W / H < 1.2 ? 70 : 58;
    this.w.camera.updateProjectionMatrix();
  }

  /* ---------------- sons / falas / avisos ---------------- */
  private sound(n: 'dig' | 'dump' | 'splash' | 'full' | 'clank' | 'call'): void {
    if (n === 'call') {
      // TRAVA DO CARRINHO: o carrinho veio sozinho para as mãos
      sfx.whoosh();
      tap('light');
      if (this.mp instanceof MpGuest && this.worker) this.mp.action('barrow', { b: this.worker.netBarrow() });
    } else if (n === 'dig') sfx.thud();
    else if (n === 'dump') sfx.splat();
    else if (n === 'splash') sfx.splash();
    else if (n === 'clank') sfx.knob();
    else if (n === 'full') {
      if (this.time - this.fullAt > 4) {
        this.fullAt = this.time;
        sfx.ding();
        notify(t('gb.full', 'Cheio! Leve para a lavadora'), { icon: 'arrow-up', kind: 'good' });
      }
    }
  }
  private fullAt = -10;
  say(text: string, icon: 'detector' | 'fire' | null = null): void {
    notify(text, { icon: icon === 'fire' ? 'fire' : 'target', ms: 4500 });
    speak(text, { gap: 600 });
  }
  toast(text: string): void {
    this.host?.event(['toast', text]);
    const el = this.toastEl;
    if (!el) return;
    el.textContent = text;
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
    window.setTimeout(() => el.classList.remove('on'), 900);
  }
  alert(text: string | null): void {
    if (!text) {
      this.alertEl?.remove();
      this.alertEl = null;
      return;
    }
    if (!this.alertEl) {
      this.alertEl = document.createElement('div');
      this.alertEl.className = 'gb-alert';
      this.wrap.appendChild(this.alertEl);
    }
    this.alertEl.innerHTML = IC.fire + esc(text);
  }

  /** avisos: deitado, na faixa livre do alto; em pé, abaixo do dinheiro */
  private topNote(): void {
    setNotifyTop(this.wrap.clientHeight > this.wrap.clientWidth ? 118 : 6);
  }

  /* ============================== telas por cima ============================== */
  overlay(html: string, cls = ''): HTMLDivElement {
    this.closeOverlays();
    this.paused = true;
    this.hud?.setVisible(false);
    const d = document.createElement('div');
    d.className = 'gb-scr ' + cls;
    d.innerHTML = html;
    d.dataset.ov = '1';
    this.wrap.appendChild(d);
    this.popOv = pushBack(() => this.closeOverlays());
    return d;
  }
  closeOv(): void {
    this.closeOverlays();
  }
  private closeOverlays(): void {
    this.lobby?.dispose();
    this.lobby = null;
    this.wrap.querySelectorAll('[data-ov]').forEach((e) => e.remove());
    this.popOv?.();
    this.popOv = null;
    if (this.w && this.paused) {
      this.paused = false;
      this.last = performance.now();
      this.hud?.setVisible(true);
    }
  }
  openPause(): void {
    if (!this.sv) return;
    if (this.introOn) {
      // CAMP: "voltar" na abertura = pular
      void import('./start/cinematic').then((c) => c.skipIntro());
      return;
    }
    this.persist();
    const s = this.sv;
    const d = this.overlay(
      `<h1>${esc(t('gb.paused', 'Pausa'))}</h1>
      <div class="gb-row"><button class="gb-btn" data-c>${IC.play}${esc(t('gb.continue', 'Continuar'))}</button></div>
      <div class="gb-row"><button class="gb-btn ghost" data-m>${IC.wheel}${esc(s.expert ? t('gb.modeHard', 'Direção: DIFÍCIL') : t('gb.modeSimple', 'Direção: SIMPLES'))}</button>
      <button class="gb-btn blue" data-f>${IC.friends}${esc(this.mp ? t('gb.mp.room', 'Sala ({n}/4)', { n: this.mp.list().length }) : t('gb.mp.invite', 'Chamar amigos'))}</button>
      <button class="gb-btn ghost" data-s>${IC.home}${esc(this.guest ? t('gb.mp.leave', 'Sair da sala') : t('gb.saveExit', 'Salvar e sair'))}</button></div>
      ${this.guest ? '' : '<div class="gb-aju"></div>'}`,
      'clear',
    );
    const aj = d.querySelector<HTMLElement>('.gb-aju');
    if (aj) this.helpersUi(aj);
    d.addEventListener('click', (e) => {
      const el = e.target as HTMLElement;
      if (el.closest('[data-c]')) this.closeOverlays();
      else if (el.closest('[data-m]')) {
        this.toggleExpert();
        this.openPause();
      } else if (el.closest('[data-f]')) {
        sfx.click();
        if (this.mp) this.openLobby();
        else {
          this.closeOverlays();
          void this.goOnline();
        }
      } else if (el.closest('[data-s]')) {
        this.closeOverlays();
        this.leave();
        this.menu();
      }
    });
  }

  /** mapa: relevo de verdade, lugares por desenho; tocar num lugar marca o caminho */
  openMap(): void {
    const w = this.w;
    const cur = this.cur;
    if (!w || !cur || this.inMine) return;
    const m = w.map;
    const pins: Pin[] = [];
    const add = (p: { x: number; z: number } | null | undefined, svg: string, label: string, col: string, hot = false) => p && pins.push({ x: p.x, z: p.z, svg, label, col, hot });
    const lay = this.camp?.site.lay;
    const go = this.camp?.arrow();
    if (go) add(go, IC[go.icon], t('gb.map.goal', 'Objetivo'), '#ffcf2e', true);
    add(this.rp?.aidAt, RI.hiker, t('gb.ev.neighbor.t', 'Vizinho atolado'), '#ff7a4a', true);
    add(this.rp?.rumorAt, RI.nugget, t('gb.map.rumor', 'Boato de ouro'), '#ffcf2e');
    add(this.mapPin, RI.pin, t('gb.map.pin', 'Marcado'), '#fff');
    add(lay ? lay.tent : m.camp, RI.bed, t('gb.map.camp', 'Acampamento'), '#9fd0ff');
    if (lay) add(lay.buyer, RI.boat, t('gb.map.boat', 'Barco do comprador'), '#8fe08a');
    if (w.built('plant')) add(m.plant, H3I.plant, t('gb.plant', 'Lavadora'), '#6fd0ff');
    if (w.built('stock')) add(m.stock, H3I.gold, t('gb.map.stock', 'Galpão do ouro'), '#ffcf2e');
    add(m.gate, RI.road, t('gb.haul.road', 'Estrada'), '#d9c6a4');
    const wk = this.worker!;
    if (!wk.held && !wk.noBarrow) add(wk.barrowAtPos, H3I.barrowGrab, t('gb.bar.name', 'Carrinho de mão'), '#ff8a70');
    for (const q of this.ms) if (q !== cur) add(q.pos, H3I[q.kind === 'excavator' ? 'arm' : q.kind === 'heli' ? 'heli' : q.kind === 'dozer' ? 'bladeDown' : 'truck'], q.kind, '#ffb04a');
    const yaw = cur === wk ? wk.group.rotation.y : cur.yaw();
    const d = this.overlay(
      `<button class="gb-b gb-x" data-x>${IC.close}</button>${mapHtml(pins, { x: cur.pos.x, z: cur.pos.z, yaw }, esc)}
      <div class="gbm-side">${btn('sm gbm-cam', 'camera', t('gb.cam', 'Câmera'))}${btn('sm gbm-det' + (this.detOn ? ' on' : ''), 'detector', t('gb.detector', 'Detector de ouro'))}</div><div class="gbm-tip" hidden></div>`,
      'clear gbm',
    );
    bakeMap(w, d.querySelector('canvas')!);
    spreadPins(d);
    const tip = d.querySelector<HTMLElement>('.gbm-tip')!;
    let sel = -1;
    d.addEventListener('click', (e) => {
      const el = e.target as HTMLElement;
      const pin = el.closest<HTMLElement>('[data-pin]');
      if (el.closest('[data-x]')) return this.closeOverlays();
      if (el.closest('.gbm-cam')) {
        this.closeOverlays();
        this.cycleView();
        return;
      }
      if (el.closest('.gbm-det')) {
        this.detOn = !this.detOn;
        el.closest('.gbm-det')!.classList.toggle('on', this.detOn);
        sfx.click();
        return;
      }
      if (pin) {
        const i = Number(pin.dataset.pin);
        const P = pins[i];
        sfx.click();
        // 1º toque diz o nome; 2º toque marca o caminho e volta ao jogo
        if (sel === i) {
          this.mapPin = { x: P.x, z: P.z };
          this.closeOverlays();
          return;
        }
        sel = i;
        d.querySelectorAll('.gbm-pin.sel').forEach((q) => q.classList.remove('sel'));
        pin.classList.add('sel');
        tip.hidden = false;
        tip.innerHTML = `${RI.pin}<b>${esc(P.label)}</b>${Math.round(Math.hypot(P.x - cur.pos.x, P.z - cur.pos.z))} m`;
        speak(P.label);
      }
    });
    tip.addEventListener('click', () => {
      if (sel >= 0) this.mapPin = { x: pins[sel].x, z: pins[sel].z };
      this.closeOverlays();
    });
  }
  /** lugar que o jogador marcou no mapa (some ao chegar) */
  private mapPin: { x: number; z: number } | null = null;
  private cycleView(): void {
    const v = this.views.cycle(this.camCtx());
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.syncView();
    this.toast(camLabel(v));
    if (this.inMine) this.mineCamera(0, true);
    else this.snapCam();
    sfx.click();
  }

  openShop(): void {
    const s = this.sv;
    if (!s) return;
    const owned = (k: Kind) => this.ms.filter((m) => m.kind === k).length;
    const item = (it: ShopItem, isUp: boolean) => {
      const lvl = isUp ? (it.id === 'driver' ? s.bots.drivers : it.id === 'miner' ? s.bots.miners : it.id === 'mine' ? (s.mineOpen ? 1 : 0) : it.id === 'cart' ? (this.ug?.carts.length ?? this.netUg.carts) : it.id === 'ugbot' ? (this.ug?.botsOwned ?? this.netUg.bots) : s.upg[it.id as 'shovel']) : owned(it.kind!);
      const max = isUp ? it.price.length : it.max ?? 1;
      const price = isUp ? it.price[lvl] : it.price[0];
      const done = lvl >= max;
      const can = !done && s.money >= price;
      const lv = isUp ? `<div class="gb-lvl">${it.price.map((_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</div>` : lvl ? `<small>×${lvl}</small>` : '<small>&nbsp;</small>';
      return `<div class="gb-item ${done ? 'owned' : ''}"><div class="gb-ico">${thingIcon(it.id)}</div><span>${esc(it.name())}</span>${lv}<button class="gb-price" data-buy="${it.id}" ${can ? '' : 'disabled'}>${done ? IC.star : IC.coin}${done ? esc(t('gb.max', 'Máximo')) : price.toLocaleString('pt-BR')}</button></div>`;
    };
    const body = () => shopBody(this.shopTabs(item), IC.coin + Math.floor(s.money).toLocaleString('pt-BR'), IC.close);
    const d = this.overlay(body(), 'gbs');
    const paint = () => runThumbs(() => this.r, d);
    // comprou ou trocou de aba: refaz a lista no lugar, sem piscar nem perder a rolagem
    const redraw = (keep: boolean) => {
      const y = keep ? d.querySelector('.gbs-list')!.scrollTop : 0;
      d.innerHTML = body();
      d.querySelector('.gbs-list')!.scrollTop = y;
      paint();
    };
    paint();
    d.addEventListener('click', (e) => {
      const el = e.target as HTMLElement;
      if (el.closest('[data-x]')) return this.closeOverlays();
      const tb = el.closest<HTMLElement>('[data-tab]');
      if (tb) {
        setShopTab(tb.dataset.tab!);
        sfx.click();
        return redraw(false);
      }
      const b = el.closest<HTMLElement>('[data-buy]');
      if (!b || (b as HTMLButtonElement).disabled) return;
      const id = b.dataset.buy!;
      if (this.buy(id)) {
        if (this.host) this.host.event(['buy', id, this.host.net.me.name]);
        else if (this.guest) {
          sfx.click();
          // o anfitrião confirma no próximo retrato; fecha a loja
          this.closeOverlays();
          return;
        }
      }
      redraw(true);
    });
  }
  /** loja: CAMP — no começo do zero, cada coisa aparece quando o prédio dela existe */
  private shopTabs(item: (it: ShopItem, isUp: boolean) => string): ShopTab[] {
    const s = this.sv!;
    const gar = this.has('garage');
    const pl = this.has('plant');
    const ups = UPGRADES.filter((u) => u.id === 'shovel' || (u.id === 'barrow' && this.has('barrow')) || (u.id === 'plant' && pl));
    const helpers = HELPERS.filter((h) => (h.id === 'driver' ? gar : pl));
    const tabs: ShopTab[] = [];
    const add = (id: keyof typeof TAB_NAME, icon: string, html: string) => void (html && tabs.push({ id, icon, name: esc(TAB_NAME[id]()), html }));
    add('mach', 'excavator', gar ? MACHINES.map((m) => item(m, false)).join('') : '');
    add('tool', 'shovel', ups.map((u) => item(u, true)).join('') + (!gar && this.camp ? `<div class="gb-item owned"><div class="gb-ico">${IC.lock}</div><span>${esc(t('gb.c.needGarage', 'Máquinas: construa a garagem'))}</span></div>` : ''));
    add('team', 'miner', helpers.map((u) => item(u, true)).join(''));
    if (this.water && !this.guest && pl) add('water', 'pump', this.water.shopHtml(s.money));
    if (this.proc) add('wash', 'sluice', this.proc.shopHtml(s.money));
    add('mine', 'cart', gar ? MINE.map((u) => item(u, true)).join('') : '');
    if (this.repairs && gar) add('fix', 'service', this.repairs.shopHtml(s.money));
    return tabs;
  }
  buy(id: string): boolean {
    const s = this.sv!;
    if (this.mp instanceof MpGuest) {
      // convidado: pede ao anfitrião (o dinheiro é do time, no save dele)
      this.mp.action('buy', { id });
      return true;
    }
    if (this.water?.isItem(id)) return this.water.buy(id) && (this.persist(), true);
    if (this.proc?.isItem(id)) return this.proc.buy(id) && (this.persist(), true);
    if (this.repairs?.isItem(id)) return this.repairs.buy(id) && (this.persist(), true); // CONSERTOS
    const mi = MACHINES.find((m) => m.id === id);
    if (mi) {
      const n = this.ms.filter((m) => m.kind === mi.kind).length;
      if (n >= (mi.max ?? 1) || s.money < mi.price[0]) return false;
      s.money -= mi.price[0];
      const [x, z, yaw] = this.spawnSpot(mi.kind!);
      this.addMachine(mi.kind!, x, z, yaw);
      audio.cash();
      bigMoment(t('gb.bought', 'Comprou: {n}', { n: mi.name() }), { side: true, icon: 'gift' });
      this.persist();
      return true;
    }
    const mi2 = MINE.find((u) => u.id === id);
    if (mi2) {
      const lvl = id === 'mine' ? (s.mineOpen ? 1 : 0) : id === 'cart' ? (this.ug?.carts.length ?? 0) : (this.ug?.botsOwned ?? 0);
      if (lvl >= mi2.price.length || s.money < mi2.price[lvl]) return false;
      if (id !== 'mine' && !this.ug) {
        notify(t('gb.needMine', 'Abra a mina primeiro'), { icon: 'warning', kind: 'warn' });
        return false;
      }
      s.money -= mi2.price[lvl];
      if (id === 'mine') {
        s.mineOpen = true;
        this.openMine();
        this.camp?.portalFx(); // CAMP: obra do portal da mina
        this.say(t('gb.mineOpen', 'A mina abriu! A entrada fica no pátio da mina, na montanha.'));
      } else if (id === 'cart') this.ug!.addCart();
      else {
        // contratou agora (escolha do jogador): este já entra trabalhando
        this.ug!.rest++;
        setAjudantes(AJ.ug, ajudantesCount(AJ.ug, this.ug!.botsOwned) + 1);
        this.syncHelpers();
      }
      audio.cash();
      this.persist();
      return true;
    }
    const hi = HELPERS.find((u) => u.id === id);
    if (hi) {
      const k = hi.id === 'driver' ? 'drivers' : 'miners';
      const lvl = s.bots[k];
      if (lvl >= hi.price.length || s.money < hi.price[lvl]) return false;
      if (k === 'drivers' && this.ms.filter((m) => m instanceof Truck).length <= lvl) {
        notify(t('gb.needTruck', 'Compre um caminhão para o motorista'), { icon: 'warning', kind: 'warn' });
        return false;
      }
      s.money -= hi.price[lvl];
      s.bots[k] = lvl + 1;
      // contratou agora (escolha do jogador): este já entra trabalhando; os outros seguem como estavam
      setAjudantes(AJ[k], ajudantesCount(AJ[k], lvl) + 1);
      this.syncHelpers();
      audio.cash();
      bigMoment(t('gb.hired', 'Contratou: {n}', { n: hi.name() }), { side: true, icon: 'user' });
      this.persist();
      return true;
    }
    const ui = UPGRADES.find((u) => u.id === id);
    if (ui) {
      const k = ui.id as 'shovel' | 'barrow' | 'plant';
      const lvl = s.upg[k];
      if (lvl >= ui.price.length || s.money < ui.price[lvl]) return false;
      s.money -= ui.price[lvl];
      s.upg[k] = lvl + 1;
      this.worker!.cargo.cap = this.barrowCap();
      this.worker!.digPow = SHOVEL[s.upg.shovel];
      this.host?.applyUpgrades();
      audio.cash();
      this.persist();
      return true;
    }
    return false;
  }

  /* ============================== save / saída ============================== */
  persist(): void {
    const s = this.sv;
    const w = this.w;
    if (!s || !w || this.slot < 0) return;
    s.machines = this.ms.map((m) => ({ kind: m.kind, x: m.pos.x, z: m.pos.z, yaw: m.yaw(), vol: m.cargo.vol, gold: m.cargo.gold }));
    const wk = this.worker!;
    s.worker = { x: wk.group.position.x, z: wk.group.position.z, yaw: wk.group.rotation.y, vol: wk.cargo.vol, gold: wk.cargo.gold };
    if (wk.held) delete s.barrow;
    else s.barrow = [wk.bx, wk.bz, wk.by].map((v) => Math.round(v * 100) / 100);
    s.driving = this.cur && this.cur !== wk ? this.ms.indexOf(this.cur) : -1;
    if (this.inMine) {
      const p = this.w!.portal;
      s.worker = { x: p.x + Math.sin(p.yaw) * 3, z: p.z + Math.cos(p.yaw) * 3, yaw: p.yaw, vol: 0, gold: 0 };
    }
    s.terrain = encodeTerrain(w.T);
    if (this.water) s.water = this.water.save();
    if (this.proc) s.proc = this.proc.save();
    if (this.repairs) s.repair = this.repairs.save(); // CONSERTOS
    this.fire?.save(s);
    if (this.ug) s.ug = this.ug.save();
    this.rp?.save(s); // RP
    if (!writeSlot(this.slot, s)) notify(t('gb.saveFail', 'Sem espaço para salvar'), { kind: 'bad' });
  }

  /** sai da partida (volta ao menu de saves ou ao hub): salva, relata e libera tudo */
  private leave(): void {
    // saiu no meio da abertura: para o laço dela ANTES de liberar o renderizador (senão ela seguia
    // desenhando num contexto perdido: "Cannot read properties of null (reading 'trim')" a cada quadro)
    if (this.introOn) this.cineMod?.skipIntro();
    if (!this.sv) return;
    this.persist();
    const secs = Math.round((performance.now() - this.startAt) / 1000);
    const coins = Math.min(60, Math.floor(this.earned / 400));
    if (coins > 0) addCoins(coins);
    if (secs > 20 && !this.guest)
      reportRun({ game: 'garimpo', score: Math.round(this.soldSession), coins, durationSec: secs, stats: { sold: Math.round(this.soldSession), earned: Math.round(this.earned) } });
    this.earned = 0;
    this.soldSession = 0;
    this.teardown();
    disposeGfxCaches();
  }
  private teardown(): void {
    cancelAnimationFrame(this.raf);
    this.lobby?.dispose();
    this.lobby = null;
    const mp = this.mp;
    this.mp = null;
    mp?.dispose();
    this.netChip?.remove();
    this.netChip = null;
    this.popB?.();
    this.popB = null;
    this.alert(null);
    motor.stop();
    hush();
    resetNotifyTop();
    setNotifyAlign('left');
    this.ro?.disconnect();
    this.wrap.removeEventListener('pointerdown', this.mineTap);
    this.mineBar(false);
    this.ug?.dispose();
    this.ug = null;
    this.inMine = false;
    this.rp?.dispose(); // RP
    this.rp = null;
    this.hud?.destroy();
    this.hud = null;
    for (const m of this.ms) {
      if (m instanceof Heli) m.detach();
      m.dispose();
    }
    this.ms.length = 0;
    for (const b of this.miners) b.worker.dispose();
    this.offHelpers?.();
    this.offHelpers = null;
    this.excav?.dispose();
    this.excav = null;
    this.miners = [];
    this.drivers = [];
    this.worker?.dispose();
    this.worker = null;
    this.cur = null;
    this.fire = null;
    this.water?.dispose();
    this.water = null;
    this.proc?.dispose();
    this.proc = null;
    this.repairs?.dispose(); // CONSERTOS
    this.repairs = null;
    this.camp?.dispose(); // CAMP
    this.camp = null;
    this.w?.dispose();
    this.w = null;
    this.r?.dispose();
    this.r?.forceContextLoss();
    this.r = null;
    this.cv?.remove();
    this.cv = null;
    this.toastEl?.remove();
    this.underEl?.remove();
    this.underEl = null;
    this.sv = null;
    this.exp = { st: 0, t: 0, seg: 0, d: 0, mesh: null };
  }

  inMatch(): boolean {
    return !!this.sv;
  }
  saveNow(): void {
    this.persist();
  }
  pause(): void {
    this.paused = true;
    motor.stop();
    this.water?.hush();
  }
  resume(): void {
    if (this.wrap.querySelector('[data-ov]') || this.introOn) return;
    this.paused = false;
    this.last = performance.now();
  }
  finish(): void {
    this.destroy();
    this.exitCb();
  }
  destroy(): void {
    if (this.destroyed) return;
    this.leave();
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.popOv?.();
    this.wrap.remove();
  }
  /** testes: atalhos */
  debug = {
    money: (n: number) => this.sv && (this.sv.money += n),
    give: (k: Kind) => {
      const [x, z, y] = this.spawnSpot(k);
      return this.addMachine(k, x, z, y);
    },
    ctl: (): Ctl => this.hud!.ctl,
    excavator: (): Excavator | undefined => this.ms.find((m) => m instanceof Excavator) as Excavator | undefined,
    tp: (x: number, z: number, yaw = 0) => {
      const c = this.cur!;
      if (c.veh) c.veh.place(x, z, yaw, this.w!.T);
      else if (c instanceof Worker) c.place(x, z, yaw, this.w!);
      else if (c instanceof Heli) c.place(x, z, yaw, this.w!);
      this.snapCam();
    },
    enter: (m: Machine) => this.enter(m),
    exit: () => this.exit(),
    exportNow: () => this.sv && (this.sv.exportT = 0),
    fireNow: () => this.sv && (this.sv.fireT = 0),
  };
}
export { FIRE_EVERY };
