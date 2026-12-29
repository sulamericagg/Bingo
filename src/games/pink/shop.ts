/* ============================================================
 *  BLOOP PINK — modo "Minha Loja" (franquia).
 *  Loop: tablet (pedir, móveis, reforma, equipe, preços) → caminhão → caixas →
 *  carregar/abrir/repor → abrir a loja → clientes (olham, provam, compram, falam) →
 *  caixa (troco) → sujeira/esfregão → fim do dia (resumo, metas, nível).
 *  ?debug expõe window.__pink.
 * ============================================================ */
import { Lixeira } from './lixeira';
import * as THREE from 'three';
import type * as CANNON from 'cannon-es';
import { fmt, t } from '../../i18n';
import { sfx, music } from '../../audio';
import { npcSpec } from '../../3d/paper';
import type { FpBox } from '../../3d/fpkit';
import type { Tier } from '../../core/quality';
import { CAT, CATS, demand, money, PRODUCTS, PROD, seasonAt, unlocked, type CatId, type Product } from './catalog';
import { capOf, FIX_DOOR, FIX_WINDOW, FLOORS, FURN, LIGHTS, PAINTS, SIGNS, SLOT_W, STAFF, STAFF_NAMES, TABLET_UP, xpNeed, type FurnDef, type FurnKind, type Goal, type StaffKind } from './data';
import { Engine } from './engine';
import type { WallHit } from './pele';
import { displayItems } from './moveis2';
import { buildFurniture, type FurnModel } from './furniture';
import { Hud, type RingItem } from './hud';
import { holdTouch } from './segurar';
import { ClienteBalcao } from './balcao';
import { BOX_D, BOX_H, BOX_W } from './caixas';
import { furnThumb, Vitrine } from './vitrine';
import { Vagas, type Vaga } from './vagas';
import { ic } from './icons';
import { Nav, STEP, STEP_H, Walker } from './npc';
import type { Loose } from './phys';
import { ProductField, type PlacedItem } from './products';
import type { FurnSave, ShopSave } from './save';
import { APT_DOOR, floorBounds, LAY, Store3D } from './store3d';
import { PlaceGuide } from './posicionar';
import { accepts, cellPos, cellsOf, gridOf, isDisplay, overlaps, placesFor, rescue, resale, settleDay, takeLoan, whatsMissing, zonesOf, type Area, type Grid, type Need, type Zone } from './regras';
import { BUILDING_LVL, BUILDING_PRICE, nextStage, pendingWall, rentOf, salesArea, stageOf, stagePrice } from './grow';
import { Tablet, type TabletHost, type TabletTab } from './tablet';
import { Security, guardSpec } from './security';
import { Office } from './office';
import { GENERATOR, NOBREAK, Power } from './power';
import { Home, showerGame } from './home';
import { makeReview, publishWeek, rating, reviewsHtml, storefrontPhoto } from './reviews';
import { FAMS, famOf, NAIL_COLS, nailsGame, perfumeGame, type TestResult } from './testers';
import { CheckoutUI, PosTela, type CheckoutResult, type PayKind } from './checkout';
import { addTo, robberyRisk, SECURITY, CHANGE_KIT, CHANGE_KIT_VALUE, customerNote, drawerTotal, makeChange, takeBag } from './money';
import { Builder, rbox } from './shapes';
import { slotItems } from './stack';
import { PriceTags, tagSpecs, type TagItem } from './etiquetas';
import { Vivos } from './vivos';
import { Salas } from './salas';
import { Lotes } from './lotes';
import { buildTruck, type Truck } from './veiculos';
import { BRAND_NAME, brandName, themed } from './brand';
import { BoxViews, boxRow, chunks, Ghosts, r2, Remotes, type BoxRow, type GhostRow, type ShopNet, type ShopSpot } from './coop';
import type { NetEvent } from '../jangada/net';

const BANK = { x: 0, z: 15.2 };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const DAY_LEN = 540; // s de 8h às 20h
const OPEN_H = 8;
const CLOSE_H = 20;
const LATE_H = 23;
const DIRT_K = ['dirt', 'spill', 'glass', 'mud'] as const;

interface SlotW {
  pos: THREE.Vector3;
  yaw: number;
  i: number;
}
/** motivo de o móvel não caber ali */
export type PlaceWhy = '' | 'wall' | 'door' | 'busy' | 'staff' | 'cust' | 'me' | 'path';
export interface Furn {
  sv: FurnSave;
  def: FurnDef;
  model: FurnModel;
  g: THREE.Group;
  box: FpBox;
  body: CANNON.Body | null;
  slots: SlotW[];
  queue: Cust[];
  staff: Staff | null;
  busy: number;
}
type CustSt = 'walkIn' | 'enter' | 'shop' | 'look' | 'tester' | 'testing' | 'toQueue' | 'queue' | 'paying' | 'leave' | 'gone' | 'sneak' | 'escape' | 'caught';
export interface Cust {
  id: number;
  w: Walker;
  st: CustSt;
  wants: Product[];
  basket: Product[];
  mood: number;
  patience: number;
  t: number;
  target: { f: Furn; si: number } | null;
  tester: Furn | null;
  ck: Furn | null;
  tried: boolean;
  said: Set<string>;
  pay: PayKind;
  exitX: number;
  /** ladrãozinho (esconde um produto e sai andando reto pelo meio) */
  thief?: boolean;
  loot?: Product | null;
  /** cliente no provador pedindo ajuda (perfume: família; unhas: cor) */
  help?: { fam: number; color: string } | null;
  /** pagou: sai com a sacola */
  bought?: boolean;
}
export interface Staff {
  i: number;
  k: StaffKind;
  name: string;
  w: Walker;
  st: string;
  t: number;
  box: Loose | null;
  task: { f: Furn; si: number } | null;
  ck: Furn | null;
}
/** contas de encaixe de um móvel (ver fitCtx) */
interface Fit {
  k: FurnKind;
  move: Furn | null;
  nav: Nav;
  reach: Uint8Array;
  grids: Grid[];
}
interface Fly {
  p: Product;
  from: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  mesh: THREE.Object3D;
  /** vaga para onde vai (o lugar já está reservado) */
  f: Furn;
  si: number;
  q: THREE.Quaternion;
  done: () => void;
}

export interface ShopOpts {
  root: HTMLElement;
  tier: Tier;
  save: ShopSave;
  onPause(): void;
  onSave(s: ShopSave): void;
  onCoins(n: number): void;
  /** nome que a criança deu ao save (perfil de avaliações) */
  name?: string;
  /** loja em grupo (coop.ts): anfitrião = dono do save; convidado = só a vista + pedidos ao anfitrião */
  net?: ShopNet | null;
}
/** paredes de dentro que contam para a reforma */
const INNER = ['L', 'R', 'B'];
export type RenovAct = 'walls' | 'window' | 'door' | 'paint' | 'floor' | 'sign' | 'light' | 'grow' | 'own';
const UP = new THREE.Vector3(0, 1, 0);
type ActO = 'order' | 'renov' | 'hit' | 'sec' | 'hire' | 'fire' | 'lic' | 'tab' | 'price' | 'auto' | 'open' | 'place' | 'move' | 'mop' | 'wipe' | 'roll';

export class Shop implements TabletHost {
  readonly e: Engine;
  readonly hud: Hud;
  readonly s: ShopSave;
  store: Store3D;
  private field: ProductField;
  private tags: PriceTags;
  vivos: Vivos;
  nav: Nav;
  furn: Furn[] = [];
  custs: Cust[] = [];
  staff: Staff[] = [];
  private flies: Fly[] = [];
  tablet: Tablet | null = null;
  private ck: CheckoutUI | null = null;
  private ckCust: Cust | null = null;
  private build: ({ k: FurnKind; ghost: THREE.Group; r: number; move: Furn | null; ok: boolean; x: number; z: number; paid: number; auto: boolean; kept: boolean; why: PlaceWhy; key: string; guide: PlaceGuide } & Fit) | null = null;
  fieldDirty = true;
  private navDirty = true;
  private wallBodies: CANNON.Body[] = [];
  /** hora do dia (h) */
  hour = OPEN_H;
  phase: 'prep' | 'open' | 'closing' | 'summary' = 'prep';
  private spawnT = 3;
  private nextCust = 1;
  private useHeld = false;
  private useRep = 0;
  private tool = 0; // 0 mãos/caixa · 1 esfregão
  private mopT = 0;
  private aimInfo: { kind: string; f?: Furn; si?: number; l?: Loose; d?: { x: number; z: number }; w?: WallHit; cu?: Cust } | null = null;
  day = { rev: 0, cost: 0, cust: 0, happy: 0, sold: 0, cash: 0, card: 0, stolen: 0, caught: 0, robbed: 0 };
  readonly sec: Security;
  readonly office: Office;
  readonly home: Home;
  readonly power: Power;
  get stageZB(): number {
    return stageOf(this.s.renov).zB;
  }
  combo = 0;
  private comboT = 0;
  private truck: { g: THREE.Group; t: number; boxes: [string, number][]; wrong: boolean; phase: number; dropped: number; tk: Truck } | null = null;
  private pendingOrders: { boxes: [string, number][]; eta: number; wrong: boolean }[] = [];
  private saveT = 0;
  scores = { beauty: 0, clean: 100, stock: 0 };
  private lixo!: Lixeira;
  private trashL: Loose[] = [];
  private dirtT = 0;
  private bin: THREE.Group;
  /** a lixeira vista como móvel (segurar o dedo: mover e girar) */
  private binF!: Furn;
  private binBody: CANNON.Body | null = null;
  /** lixeira de caixas: no estoque (com doca) ou no canto do fundo da garagem */
  readonly binPos = new THREE.Vector2(4.35, -15.3);
  destroyed = false;
  /* grupo */
  private net: ShopNet | null;
  private remotes: Remotes | null = null;
  private ghosts: Ghosts | null = null;
  private boxViews: BoxViews | null = null;
  private netOffs: (() => void)[] = [];
  private netT = { p: 0, st: 0, sync: 0, bx: 0, dirt: 0 };
  private lastFu = '';
  private lastMt = '';
  private fuSeq = 0;
  private fuIn: { q: number; parts: FurnSave[][]; got: number } | null = null;
  private mopAcc: { x: number; z: number; a: number } | null = null;
  private lastCoins = 0;
  /* ---------------- voltar com as mesmas coisas (docs/ONLINE.md) ---------------- */
  spot(): ShopSpot {
    const e = this.e;
    const c = e.carry;
    return {
      x: r2(e.fp.x), z: r2(e.fp.z), yaw: r2(e.fpc.yaw), tool: this.tool, h: r2(this.hour), ph: this.phase,
      ...(c && !this.guest ? { c: { k: c.kind, p: String(c.data.p ?? c.data.bag ?? ''), n: Number(c.data.n) || 0 } } : {}),
    };
  }
  /** volta para o lugar de antes, com a mesma coisa na mão (a caixa está na loja salva: não cria nada novo) */
  restore(s: ShopSpot): void {
    const e = this.e;
    if (![s.x, s.z, s.yaw].every(Number.isFinite)) return;
    e.fp.place(s.x, s.z);
    e.fpc.yaw = s.yaw;
    this.tool = s.tool;
    if (!this.guest && Number.isFinite(s.h) && s.ph !== 'summary') {
      this.hour = s.h;
      this.phase = s.ph;
    }
    if (s.c && !this.guest) {
      const c = s.c;
      const same = e.phys.items.filter((l) => l.kind === c.k && (c.k === 'trash' || (String(l.data.p ?? l.data.bag ?? '') === c.p && (Number(l.data.n) || 0) === c.n)));
      const d = (l: (typeof same)[number]) => Math.hypot(l.body.position.x - s.x, l.body.position.z - s.z);
      const l = same.sort((a, b) => d(a) - d(b))[0];
      if (l) {
        this.trashL = this.trashL.filter((q) => q !== l);
        e.pickUp(l);
      }
    }
    this.updateHudStatic();
  }
  /** minha internet voltou: convidado pede a loja de novo; dono manda para todos */
  relink(): void {
    if (this.guest) this.net?.net.send({ t: 'rdy' });
    else this.sendInit();
  }
  /** convidado na loja de outra pessoa */
  get guest(): boolean {
    return !!this.net && !this.net.host;
  }
  private wasNear = false;
  private fpsT = 0;
  /** portas, gaveta e esteira acompanham quem está usando */
  private vivosTick(dt: number): void {
    const a = this.aimInfo;
    if (a && (a.kind === 'stock' || a.kind === 'take') && !this.tablet) this.vivos.use(a.f!, 0.35);
    for (const ck of this.furn) {
      if (!ck.model.belt) continue;
      const c = ck.queue[0];
      const on = c && (c.st === 'queue' || c.st === 'paying') ? c : null;
      const per = ck.sv.k === 'checkout2' ? 0.8 : 1.3;
      const mine = !!on && this.ckCust === on && !!this.ck;
      this.vivos.belt(ck, on, on?.basket ?? [], mine ? this.ck!.done : Math.floor((ck.busy - 0.6) / per));
      if (mine && this.ck!.drawerOpen) this.vivos.use(ck, 0.3);
    }
    this.vivos.update(dt, this.furn);
  }
  private lastLock = false;
  private holdOff: () => void = () => {};

  constructor(private o: ShopOpts) {
    this.s = o.save;
    this.net = o.net ?? null;
    this.sec = new Security(this);
    this.office = new Office(this);
    this.power = new Power(this);
    const e = new Engine(o.root, o.tier, 'pink');
    this.e = e;
    this.store = new Store3D(e.kit);
    e.scene.add(this.store.root);
    this.home = new Home(e.kit);
    e.scene.add(this.home.root);
    this.home.sync(this.s.home);
    this.field = new ProductField(e.kit);
    this.vivos = new Vivos(e.kit, e.scene, (f) => Math.hypot(f.sv.x - e.fp.x, f.sv.z - e.fp.z) < 7 && sfx.play(f.model.belt ? 'drawer' : 'pick', { db: -8 }));
    e.scene.add(this.field.group);
    this.vagas = new Vagas(e.scene);
    this.tags = new PriceTags(e.kit);
    e.scene.add(this.tags.mesh);
    this.nav = new Nav(-16, -17, 16, 4.2);
    // lixeira de caixas (no estoque, ou no fundo da garagem enquanto não tem estoque)
    this.lixo = new Lixeira(e.kit);
    this.bin = this.lixo.group;
    e.scene.add(this.bin);
    this.binF = { sv: { id: -1, k: 'bin', x: 0, z: 0, r: 0, s: [] }, def: FURN.bin, model: { group: this.bin, slots: [] } as unknown as FurnModel, g: this.bin, box: { x0: 0, x1: 0, z0: 0, z1: 0 }, body: null, slots: [], queue: [], staff: null, busy: 0 };
    this.store.onRebuilt = () => this.rebuildColliders();
    this.store.apply(this.s.renov);
    e.pele = this.store.pele;
    e.pele.watch(() => e.dirt);
    if (this.s.sk) e.pele.decode(this.s.sk);
    if (this.s.pk) e.pele.decode(this.s.pk, 2);
    this.checkWork();
    this.field.sees = (x, y, z, r) => this.salas.sees(x, y, z, r);
    e.scene.add(this.lotes.group);
    e.cull = { before: () => this.cullRooms(), after: () => this.salas.after() };
    // móveis salvos
    for (const f of this.s.furn) this.addFurn(f, false);
    if (!this.guest) this.fixCheckouts();
    // caixas salvas e sacos de lixo
    for (const b of this.s.boxes) e.spawnBox(b.p, b.n, b.x, Math.max(0.2, b.y), b.z, { open: b.open });
    for (const tr of this.s.trash) {
      const l = tr.r ? e.spawnRubble(tr.x, tr.z) : e.spawnTrash(tr.x, tr.z);
      if (this.home.inside(tr.x, tr.z)) l.data.home = true;
      this.trashL.push(l);
    }
    for (const b of this.s.bags) e.spawnBag(b.k, b.v, b.x, 0.4, b.z);
    for (const d of this.s.dirt) e.addDirt(d.x, d.z, d.k, d.a);
    if (this.guest) {
      /* convidado: sujeira, equipe e caixas vêm do anfitrião */
    } else if (!this.s.dirt.length && !this.s.renov.walls && this.s.day === 1) {
      // loja abandonada: poeira e pegadas
      const fb = floorBounds(this.s.renov);
      for (let i = 0; i < 7; i++) e.addDirt(fb.x0 + 0.6 + Math.random() * (fb.x1 - fb.x0 - 1.2), -1.2 - Math.random() * (-fb.zB - 2), i % 3 ? 'dirt' : 'mud', 0.5 + Math.random() * 0.6);
    }
    if (!this.guest) for (const m of this.s.staff) this.spawnStaff(m.k, m.name, m.c);
    if (!this.s.goals.length && !this.guest) this.newGoals();
    // jogador: na calçada olhando a loja
    e.fp.place(0.4, 4.0);
    e.fpc.yaw = 0;
    e.fpc.pitch = 0.08;
    e.onTrip = (l, vx, vz) => this.spill(l, vx, vz);
    e.phys.onHit = (l, v) => this.onImpact(l, v);
    e.phys.outside = (x, _y, z) => this.outOfMap(x, z);
    this.hud = new Hud(o.root, {
      pause: () => o.onPause(),
      tablet: () => this.openTablet(),
      toggleOpen: () => this.toggleOpen(),
      use: (d) => this.use(d),
      act2: () => this.act2(),
      run: (d) => {
        e.running = d ? !e.running : e.running;
        this.hud.run(e.running);
      },
      drop: () => this.drop(),
      rotate: () => this.rotateBuild(),
      cancel: () => this.cancelBuild(),
      slot: (i) => this.selTool(i),
      goals: () => {
        this.refreshGoals(true);
      },
    });
    this.holdOff = holdTouch(o.root, (x, y) => this.holdAt(x, y), (f, x, y) => this.openRing(f, x, y));
    e.camv.mountButton(this.hud.top, { label: t('pink.cam', 'Câmera') });
    this.hud.run(false);
    e.frame = (dt) => this.frame(dt);
    this.refreshGoals(true);
    this.updateHudStatic();
    if (this.net) this.netInit();
    e.start();
    if (location.search.includes('debug')) {
      (window as unknown as Record<string, unknown>).__pink = this.debugApi();
      (window as unknown as Record<string, unknown>).__pinkCat = PRODUCTS;
    }
  }

  /* =============================== mundo / colisão =============================== */
  private rebuildColliders(): void {
    {
      const O = stageOf(this.s.renov);
      this.salas.setPlan({ x0: O.x0, x1: O.x1, zB: O.zB, zBack: LAY.zBack, stock: O.stock, part: LAY.part, back: LAY.backDoor });
    }
    const e = this.e;
    this.syncCams();
    // lixeira acompanha o tamanho da loja
    const fb = floorBounds(this.s.renov);
    if (fb.stock) this.binPos.set(4.35, -15.3);
    else {
      // canto do fundo que não atrapalha a próxima parede a quebrar
      const pw = pendingWall(this.s.renov)?.wall ?? nextStage(this.s.renov)?.wall ?? null;
      const far = (x: number, z: number) => !pw || Math.hypot(x - Math.max(pw.x0, Math.min(pw.x1, x)), z - Math.max(Math.min(pw.z0, pw.z1), Math.min(Math.max(pw.z0, pw.z1), z))) > 1.2;
      const cand: [number, number][] = [
        [fb.x1 - 0.5, fb.zB + 0.5],
        [fb.x0 + 0.5, fb.zB + 0.5],
      ];
      const [bx, bz] = cand.find(([x, z]) => far(x, z)) ?? cand[0];
      this.binPos.set(bx, bz);
    }
    // onde o jogador deixou (dentro ou na calçada), se ainda couber
    let br = 0;
    const sb = this.s.bin;
    if (sb && this.placeWhy('bin', this.furnBox('bin', sb.x, sb.z, sb.r), [], this.binF)) delete this.s.bin;
    else if (sb) {
      this.binPos.set(sb.x, sb.z);
      br = sb.r;
    }
    Object.assign(this.binF.sv, { x: this.binPos.x, z: this.binPos.y, r: br });
    Object.assign(this.binF.box, this.furnBox('bin', this.binPos.x, this.binPos.y, br));
    this.bin.position.set(this.binPos.x, 0, this.binPos.y);
    this.bin.rotation.y = (br * Math.PI) / 2;
    this.syncContact();
    if (this.binBody) e.phys.removeStatic(this.binBody);
    this.binBody = e.phys.addStatic(this.binPos.x, 0.5, this.binPos.y, 0.35, 0.5, 0.35);
    // caixas/lixo que ficaram dentro da parede nova não existem (a parede só some)
    for (const b of this.wallBodies) e.phys.removeStatic(b);
    this.wallBodies = [];
    for (const [x, y, z, hx, hy, hz] of this.store.physBoxes) this.wallBodies.push(e.phys.addStatic(x, y, z, hx, hy, hz));
    this.navDirty = true;
  }
  private colliders(): FpBox[] {
    const out = [...this.store.colliders, ...this.store.outsideColliders, ...this.home.colliders];
    for (const f of this.furn) if (!f.def.flat) out.push(f.box);
    out.push(this.binF.box);
    // porta de enrolar fechada
    if (!this.store.backOpen && floorBounds(this.s.renov).stock) out.push({ x0: -LAY.backDoor, z0: LAY.zBack - 0.15, x1: LAY.backDoor, z1: LAY.zBack + 0.05 });
    return out;
  }
  private refreshCollision(): void {
    const c = this.colliders();
    // degrau do caixa: o jogador esbarra, o cliente sobe
    this.steps = this.furn.filter((f) => f.sv.k === 'checkout' || f.sv.k === 'checkout2').map((f) => {
      const a = this.frontOf(f, f.def.d / 2 + (STEP.z0 + STEP.z1) / 2);
      const hd = (STEP.z1 - STEP.z0) / 2;
      const [hx, hz] = f.sv.r % 2 ? [hd, STEP.w / 2] : [STEP.w / 2, hd];
      return { x0: a[0] - hx, x1: a[0] + hx, z0: a[1] - hz, z1: a[1] + hz };
    });
    this.e.setColliders([...c, ...this.steps]);
    this.nav.rebuild(c.filter((b) => b.x1 - b.x0 < 30), 0.26);
    this.reachC = null;
    this.lines.clear();
    this.navDirty = false;
  }

  /* =============================== móveis =============================== */
  private furnBox(k: FurnKind, x: number, z: number, r: number): FpBox {
    const d = FURN[k];
    const w = r % 2 ? d.d : d.w;
    const dd = r % 2 ? d.w : d.d;
    return { x0: x - w / 2, z0: z - dd / 2, x1: x + w / 2, z1: z + dd / 2 };
  }
  private addFurn(sv: FurnSave, fresh: boolean): Furn {
    const def = FURN[sv.k];
    const model = buildFurniture(this.e.kit, sv.k);
    const g = model.group;
    g.position.set(sv.x, 0, sv.z);
    g.rotation.y = (sv.r * Math.PI) / 2;
    this.e.scene.add(g);
    g.updateMatrixWorld(true);
    if (!sv.s || sv.s.length !== model.slots.length) sv.s = model.slots.map((_, i) => sv.s?.[i] ?? null);
    const yaw = (sv.r * Math.PI) / 2;
    const slots: SlotW[] = model.slots.map((sp, i) => {
      const p = new THREE.Vector3(sp.x, sp.y, sp.z).applyMatrix4(g.matrixWorld);
      let sy = yaw + (sp.face > 0 ? 0 : Math.PI);
      if (sv.k === 'tableRound') sy = yaw + Math.atan2(sp.x, sp.z);
      return { pos: p, yaw: sy, i };
    });
    const box = this.furnBox(sv.k, sv.x, sv.z, sv.r);
    const body = def.flat ? null : this.e.phys.addStatic(sv.x, def.h / 2, sv.z, (box.x1 - box.x0) / 2, def.h / 2, (box.z1 - box.z0) / 2);
    const f: Furn = { sv, def, model, g, box, body, slots, queue: [], staff: null, busy: 0 };
    this.furn.push(f);
    if (fresh) this.s.furn.push(sv);
    this.fieldDirty = true;
    this.navDirty = true;
    return f;
  }
  private removeFurn(f: Furn): void {
    f.g.removeFromParent();
    if (f.body) this.e.phys.removeStatic(f.body);
    this.furn.splice(this.furn.indexOf(f), 1);
    this.s.furn.splice(this.s.furn.indexOf(f.sv), 1);
    for (const c of f.queue) this.custLeave(c, false);
    this.fieldDirty = true;
    this.navDirty = true;
  }
  /** posições dos produtos nas vagas */
  private rebuildField(): void {
    const items: PlacedItem[] = [];
    const tags: TagItem[] = [];
    for (const f of this.furn)
      for (const sl of f.slots) {
        const v = f.sv.s[sl.i];
        if (!v || v[1] <= 0) continue;
        const p = PROD[v[0]];
        if (!p) continue;
        items.push(...slotItems(f.sv.k, { x: sl.pos.x, y: sl.pos.y, z: sl.pos.z, face: 1, yaw: sl.yaw }, p, v[1]));
        tags.push({ p, price: this.price(p), m: new THREE.Matrix4().multiplyMatrices(f.g.matrixWorld, tagSpecs(f.sv.k)[sl.i]) });
      }
    // frascos, batons e esmaltes de prova em cima dos provadores
    for (const f of this.furn) for (const it of displayItems(f.sv.k)) items.push({ p: it.p, shape: it.shape, m: new THREE.Matrix4().multiplyMatrices(f.g.matrixWorld, it.m) });
    this.field.rebuild(items);
    this.syncContact();
    this.lotes.sync(this.furn);
    this.tags.rebuild(tags);
    this.fieldDirty = false;
  }
  /* ------------------------------ oclusão por salas (salas.ts) ------------------------------ */
  readonly salas = new Salas();
  private lotes = new Lotes();
  private vagas!: Vagas;
  /** foto da fachada: outra câmera, então produtos e móveis são escolhidos para ela */
  private photoPrep(c: THREE.PerspectiveCamera): void {
    const S = this.salas;
    const on = S.on;
    S.on = false;
    S.look(c, 0, false);
    this.field.update(c);
    this.lotes.update(null, () => true);
    S.on = on;
  }
  private lookRooms(): void {
    const c = this.e.camera.position;
    this.salas.look(this.e.camera, this.store.backGap, this.home.inside(c.x, c.z));
  }
  private cullRooms(): void {
    const S = this.salas;
    this.lookRooms();
    const ve = (f: Furn) => !S.on || S.sees(f.sv.x, f.def.h / 2, f.sv.z, Math.hypot(f.def.w, f.def.d, f.def.h) / 2 + 0.3);
    this.lotes.update(this.e.camera, ve);
    if (!S.on) return;
    for (const f of this.furn) if (!ve(f)) S.hide(f.g);
    const c = this.e.camera.position;
    const casa = this.home.inside(c.x, c.z);
    if (!casa) S.hide(this.home.root);
    if (S.sala === 'livre') return;
    if (!S.rua) S.hide(this.store.outside);
    if (!S.dentro) for (const o of [this.field.group, this.tags.mesh, this.contact, this.store.lightsG, this.store.floorG]) if (o) S.hide(o);
    const solto = (o: THREE.Object3D, x: number, y: number, z: number, r: number) => {
      if (z > 0.35 || z < LAY.zBack - 0.6 ? !S.rua : !S.sees(x, y, z, r)) S.hide(o);
    };
    for (const l of [this.custs, this.staff]) for (const w of l) solto(w.w.char.root, w.w.x, 0.8, w.w.z, 1.2);
    for (const l of this.e.phys.items) if (l.mesh.visible) solto(l.mesh, l.mesh.position.x, l.mesh.position.y, l.mesh.position.z, 0.7);
    if (this.truck) solto(this.truck.g, 0, 1.5, this.truck.g.position.z, 5);
  }
  /** caixa solta visível daqui (salas do quadro anterior; ligar ou desligar uma sala dura um quadro) */
  private seesLoose(l: Loose): boolean {
    const S = this.salas;
    if (!S.on || S.sala === 'livre') return true;
    const p = l.mesh.position;
    return p.z > 0.35 || p.z < LAY.zBack - 0.6 ? S.rua : S.sees(p.x, p.y, p.z, 0.7);
  }
  /** fora da loja, da casa e da rua: nada pode ficar lá */
  private outOfMap(x: number, z: number): boolean {
    if (this.home.inside(x, z)) return false;
    if (Math.abs(x) > 23.5 || z > 15.2 || z < LAY.zBack - 9) return true;
    if (z > -0.3) return false;
    const fb = floorBounds(this.s.renov);
    if (z >= fb.zB) return x < fb.x0 - 0.06 || x > fb.x1 + 0.06;
    if (!fb.stock) return true;
    return z > LAY.zBack && (x < fb.x0 || x > fb.x1);
  }
  /** sombra de contato: uma mancha macia debaixo de cada móvel que apoia no chão (1 chamada de desenho) */
  private contact: THREE.InstancedMesh | null = null;
  private syncContact(): void {
    const l = [...this.furn, this.binF].filter((f) => f.def.h > 0.2 && !['rug', 'neon', 'art', 'balloons', 'mirror'].includes(f.sv.k));
    if (!this.contact || this.contact.instanceMatrix.count < l.length) {
      this.contact?.removeFromParent();
      this.contact?.dispose();
      const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.e.kit.contactMat(), l.length + 24);
      m.renderOrder = -1;
      m.frustumCulled = false;
      this.contact = m;
      this.e.scene.add(m);
    }
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    l.forEach((f, i) => this.contact!.setMatrixAt(i, m.compose(new THREE.Vector3(f.sv.x, 0.0075, f.sv.z), q.setFromAxisAngle(UP, (f.sv.r * Math.PI) / 2), new THREE.Vector3(f.def.w * 1.36 + 0.1, 1, f.def.d * 1.36 + 0.12))));
    this.contact.count = l.length;
    this.contact.instanceMatrix.needsUpdate = true;
  }
  furnCount(k: FurnKind): number {
    return this.furn.filter((f) => f.sv.k === k).length;
  }

  /* =============================== tablet (host) =============================== */
  price(p: Product): number {
    return Math.max(0.5, Math.round(p.mkt * (this.s.prices[p.id] ?? 1) * 10) / 10);
  }
  pay(n: number): boolean {
    if (this.s.money < n) {
      sfx.play('wrong');
      this.hud.banner('coin', t('pink.noMoney', 'Dinheiro insuficiente!'), 1500);
      return false;
    }
    this.s.money -= n;
    this.day.cost += n;
    this.updateHudStatic();
    return true;
  }
  order(cart: Record<string, number>): boolean {
    if (this.guest) {
      const tot = Object.entries(cart).reduce((a, [id, n]) => a + (PROD[id] && n > 0 ? PROD[id].cost * PROD[id].box * n : 0), 0);
      return tot > 0 && this.ask('order', [cart], tot - Math.min(this.s.coupons, tot * 0.5), 'truck', t('pink.ordered', 'Pedido feito! O caminhão já vem.'));
    }
    let tot = 0;
    const boxes: [string, number][] = [];
    for (const [id, n] of Object.entries(cart)) {
      const p = PROD[id];
      if (!p || n <= 0) continue;
      tot += p.cost * p.box * n;
      for (let i = 0; i < n; i++) boxes.push([id, p.box]);
    }
    if (!boxes.length) return false;
    // cupom de desconto (veio errado antes)
    const disc = Math.min(this.s.coupons, tot * 0.5);
    if (!this.pay(tot - disc)) return false;
    this.s.coupons -= disc;
    const up = TABLET_UP[this.s.tab];
    const wrong = boxes.length >= 2 && Math.random() < up.bo * 0.6 && this.s.day > 1;
    this.pendingOrders.push({ boxes, eta: 6 + Math.random() * 5, wrong });
    sfx.play('cash');
    this.hud.banner('truck', t('pink.ordered', 'Pedido feito! O caminhão já vem.'), 2000);
    if (this.s.tut === 3) this.setTut(4);
    return true;
  }
  /** o que falta para a loja vender (regras.ts) e quanto o banco empresta para resolver */
  missing(): Need | null {
    const shelved: string[] = [];
    const loose: string[] = [];
    for (const f of this.furn) for (const v of f.sv.s) if (v && v[1] > 0) shelved.push(v[0]);
    for (const l of this.e.phys.items) if (l.data.p && (l.kind === 'item' || (l.data.n as number) > 0)) loose.push(l.data.p as string);
    const c = this.e.carry;
    if (c?.data.p && (c.data.n as number) > 0) loose.push(c.data.p as string);
    for (const st of this.staff) if (st.box?.data.p) loose.push(st.box.data.p as string);
    for (const o of this.pendingOrders) for (const [p] of o.boxes) loose.push(p);
    if (this.truck) for (const [p] of this.truck.boxes) loose.push(p);
    return whatsMissing(this.s, shelved, loose);
  }
  /** oferta do banco agora (0 = o jogador ainda se vira sozinho) */
  loanOffer(): number {
    // cliente com compra na mão ainda vai pagar: espera
    if (this.guest || this.build || this.custs.some((c) => c.basket.length)) return 0;
    return rescue(this.s, this.missing());
  }
  borrow(): boolean {
    const n = this.loanOffer();
    if (!n) return false;
    takeLoan(this.s, n);
    sfx.play('cash');
    this.hud.banner('bank', t('pink.loan.got', 'O banco emprestou {v}!', { v: money(n) }), 2200);
    this.updateHudStatic(true);
    this.save();
    this.refreshGoals(true);
    return true;
  }
  private loanWas = false;
  /** sem dinheiro para o básico: o aviso fica no canto até resolver */
  private rescueTick(): void {
    const on = this.s.tut !== 0 && !this.tablet && this.loanOffer() > 0;
    if (on === this.loanWas) return;
    this.loanWas = on;
    this.refreshGoals(true);
  }
  buyFurniture(k: FurnKind): void {
    if (this.build) return;
    const d = FURN[k];
    if (this.guest) {
      // convidado: paga quando o anfitrião colocar o móvel (o dinheiro é um só)
      if (!this.canPay(d.price)) return;
      this.closeTablet();
      this.startBuild(k, null, 0);
      return;
    }
    const kept = this.keptCount(k) > 0;
    if (!kept && !this.pay(d.price)) return;
    this.closeTablet();
    this.startBuild(k, null, kept ? 0 : d.price, kept);
  }
  renov(action: RenovAct, v?: string | number): boolean {
    if (this.guest) return this.ask('renov', [action, v ?? null], 0, 'paint', t('pink.net.sent', 'Feito! A loja é de todo mundo.'));
    const r = this.s.renov;
    let price = 0;
    const lv = this.s.lvl;
    switch (action) {
      case 'walls':
        // parede não se compra: limpa com o esfregão e pinta com o rolo
        return false;
      case 'window':
        price = FIX_WINDOW;
        break;
      case 'door':
        price = FIX_DOOR;
        break;
      case 'paint':
        if (r.paint === v || !PAINTS.some((p) => p.id === v)) return false;
        price = r.walls ? 80 : 0;
        break;
      case 'floor': {
        const f = FLOORS.find((x) => x.id === v);
        if (!f || lv < f.lvl) return false;
        price = f.price;
        break;
      }
      case 'sign': {
        const f = SIGNS.find((x) => x.id === v);
        if (!f || lv < f.lvl) return false;
        price = f.price;
        break;
      }
      case 'light': {
        const f = LIGHTS[v as number];
        if (!f || lv < f.lvl) return false;
        price = f.price;
        break;
      }
      case 'grow': {
        // comprar a sala do lado: depois é quebrar a parede com a marreta
        const st = nextStage(r);
        if (!st || lv < st.lvl) return false;
        price = stagePrice(r, st);
        break;
      }
      case 'own':
        if (r.own || lv < BUILDING_LVL) return false;
        price = BUILDING_PRICE;
        break;
    }
    if (!this.pay(price)) return false;
    if (action === 'window') r.window = true;
    else if (action === 'door') r.door = true;
    else if (action === 'paint') {
      if (r.walls) r.old ??= r.paint;
      r.paint = v as string;
    }
    else if (action === 'floor') r.floor = v as typeof r.floor;
    else if (action === 'sign') r.sign = v as typeof r.sign;
    else if (action === 'light') r.light = v as number;
    else if (action === 'grow') {
      r.sz++;
      r.hits = 0;
    } else if (action === 'own') r.own = true;
    this.store.waveFrom.set(this.e.fp.x, 1.4, this.e.fp.z);
    this.store.apply(r);
    sfx.play('sparkle');
    this.hud.flash();
    this.addXp(Math.round(price / 25));
    if (action === 'paint') this.takeTool(r.walls || this.workLeft()[0] < 0.25 ? 3 : 1);
    if (action === 'grow') {
      this.closeTablet();
      this.tool = 2;
      this.syncTool();
      this.updateHudStatic();
      this.hud.banner('hammer', t('pink.grow.smash', 'Sala comprada! Pegue a marreta e quebre a parede!'), 3200);
    } else if (action === 'own') {
      this.closeTablet();
      sfx.play('levelup');
      confetti(this.hud.el);
      this.hud.banner('key', t('pink.grow.owned', 'O prédio é seu! Acabou o aluguel.'), 3600);
    }
    this.save();
    return true;
  }
  /* ------------------------------ reforma à mão ------------------------------ */
  private left: [number, number] = [0, 0];
  private leftT = 0;
  /** parede de dentro: quanto falta limpar e pintar (0..1) */
  workLeft(): [number, number] {
    const r = this.s.renov;
    if (r.walls && !r.old) return [0, 0];
    const P = this.store.pele;
    return [P.wallDirt(INNER), P.unpainted(INNER)];
  }
  /** pega a ferramenta (1 esfregão/vassoura · 3 rolo) e fecha o tablet */
  takeTool(id: number): void {
    this.closeTablet();
    if (this.e.carry) return;
    this.tool = id;
    this.syncTool();
    this.updateHudStatic();
  }
  private frontTodo = false;
  /** tem parede para pintar? (o rolo só aparece na barra quando serve) */
  private get toPaint(): boolean {
    const r = this.s.renov;
    return !r.walls || !!r.old || this.frontTodo;
  }
  /** a última parede ficou pronta: teto, toldo e decoração novos, festa */
  private checkWork(): void {
    const r = this.s.renov;
    this.left = this.workLeft();
    const F = this.store.front;
    this.frontTodo = this.store.pele.frontLeft(F.x0, F.x1) > 0.05;
    if (this.guest || (r.walls && !r.old) || this.left[1] > 0.02) return;
    const first = !r.walls;
    r.walls = true;
    delete r.old;
    this.store.waveFrom.set(this.e.fp.x, 1.4, this.e.fp.z);
    this.store.apply(r);
    if (!first) this.store.pele.mask.settle(2, 0, this.store.waveFrom, 2, { ids: ['N', 'K'] });
    this.left = [0, 0];
    sfx.play('levelup');
    confetti(this.hud.el);
    this.hud.flash();
    this.addXp(first ? 40 : 10);
    this.hud.banner('paint', first ? t('pink.work.done', 'Paredes novinhas! Você mesmo reformou!') : t('pink.work.color', 'Cor nova na loja!'), 2600);
    this.syncTool();
    this.updateHudStatic();
    this.save();
  }
  private cleanLook: 'broom' | 'mop' = 'mop';
  /** a ferramenta certa aparece na mão e encosta onde a mira está */
  private syncMao(on: boolean): void {
    const a = this.aimInfo;
    const e = this.e;
    const mop = on && a?.kind === 'mop';
    if (mop && a.w) this.cleanLook = 'mop';
    else if (mop && a.d) this.cleanLook = e.dirt.reduce((b, d) => (Math.hypot(d.x - a.d!.x, d.z - a.d!.z) < Math.hypot(b.x - a.d!.x, b.z - a.d!.z) ? d : b), e.dirt[0] ?? { x: 0, z: 0, k: 'dirt' }).k === 'spill' ? 'mop' : 'broom';
    e.mao.set(!on ? null : this.tool === 1 ? this.cleanLook : this.tool === 3 ? 'roller' : null, this.tool === 3 ? (PAINTS.find((p) => p.id === this.s.renov.paint)?.c ?? '#ffffff') : undefined);
    const roll = on && a?.kind === 'roll';
    e.toolAt = (mop || roll) && a.w ? a.w : mop && a.d ? { p: new THREE.Vector3(a.d.x, 0.004, a.d.z), n: UP } : null;
    e.toolUse = this.useHeld;
  }
  /** onde a cabeça da ferramenta está mesmo encostando */
  private tipOn(w: WallHit): THREE.Vector3 {
    const m = this.e.mao;
    return m.root.visible && m.tip.distanceToSquared(w.p) < 0.5 ? m.tip : w.p;
  }
  private rollT = 0;
  /** passa o rolo na parede */
  private rollWall(w: WallHit, dt: number): void {
    const P = this.store.pele;
    const p = this.tipOn(w);
    P.roll(p, w.n, dt);
    this.mopT += dt;
    this.rollT += dt;
    if (this.rollT > 0.71) {
      this.rollT = 0;
      sfx.play('roller');
      this.e.mao.splash(PAINTS.find((q) => q.id === this.s.renov.paint)?.c ?? '#ffffff', 4, w.n);
    }
    if (this.mopT > 0.3) {
      this.mopT = 0;
      if (this.guest) this.rolls.push([r2(p.x), r2(p.y), r2(p.z)]);
      if (P.finishPaint(w.id, w.p)) {
        sfx.play('sparkle');
        this.addXp(8);
        this.hud.flash();
      }
    }
  }
  hire(k: StaffKind): boolean {
    const d = STAFF[k];
    if (this.guest) return this.ask('hire', [k], d.hire, d.icon, t('pink.net.sent', 'Feito! A loja é de todo mundo.'));
    if (!this.pay(d.hire)) return false;
    const used = new Set(this.s.staff.map((m) => m.name));
    const name = STAFF_NAMES.find((n) => !used.has(n)) ?? 'Bloop';
    const c = d.robot ? '#c0c8d8' : d.color;
    this.s.staff.push({ k, name, c });
    this.spawnStaff(k, name, c);
    sfx.play('ding');
    this.hud.banner(d.icon, t('pink.hired', '{n} chegou para trabalhar!', { n: name }), 2000);
    this.save();
    return true;
  }
  fire(i: number): void {
    const m = this.s.staff[i];
    if (!m) return;
    if (this.guest) {
      this.ask('fire', [i], 0);
      this.s.staff.splice(i, 1);
      return;
    }
    this.s.staff.splice(i, 1);
    const st = this.staff.find((x) => x.name === m.name && x.k === m.k);
    if (st) {
      if (st.box) this.staffDropBox(st);
      if (st.ck) st.ck.staff = null;
      st.w.dispose();
      this.staff.splice(this.staff.indexOf(st), 1);
    }
    this.save();
  }
  buyLicense(c: CatId): boolean {
    const cat = CAT[c];
    if (this.s.lic.includes(c) || this.s.lvl < cat.lvl) return false;
    if (this.guest) {
      if (!this.ask('lic', [c], cat.price, cat.icon, t('pink.license', 'Nova licença: {n}!', { n: cat.name }))) return false;
      this.s.lic.push(c);
      return true;
    }
    if (!this.pay(cat.price)) return false;
    this.s.lic.push(c);
    sfx.play('levelup');
    this.hud.banner(cat.icon, t('pink.license', 'Nova licença: {n}!', { n: cat.name }), 2400);
    this.save();
    return true;
  }
  upgradeSec(): boolean {
    const nx = SECURITY[this.s.sec + 1];
    if (!nx || this.s.lvl < nx.lvl) return false;
    if (this.guest) {
      if (!this.ask('sec', [], nx.price, 'cctv')) return false;
      this.s.sec++;
      return true;
    }
    if (!this.pay(nx.price)) return false;
    this.s.sec++;
    sfx.play('sparkle');
    this.hud.banner('cctv', t('pink.secUp', 'Segurança nível {n}!', { n: this.s.sec }), 2000);
    this.syncCams();
    this.save();
    return true;
  }
  private cams: THREE.Group | null = null;
  /** câmeras de segurança nos cantos do teto (nível ≥ 1) */
  syncCams(): void {
    this.cams?.removeFromParent();
    this.cams = null;
    if (this.s.sec < 1) return;
    const k = this.e.kit;
    const fb = floorBounds(this.s.renov);
    const b = new Builder();
    const body = k.plain('cctv', '#f0f0f4', 0.35, 0.2);
    const lens = k.plain('cctvLens', '#202028', 0.2, 0.5, { envK: 1.4 });
    const red = k.plain('cctvRed', '#ff3050', 0.4, 0, { emissive: '#ff2040', ei: 2 });
    const spots: [number, number, number][] = [
      [fb.x0 + 0.3, -0.4, -0.7],
      [fb.x1 - 0.3, fb.zB + 0.4, 2.4],
    ];
    if (this.s.sec >= 3) spots.push([fb.x1 - 0.3, -0.4, 0.7], [fb.x0 + 0.3, fb.zB + 0.4, -2.4]);
    for (const [x, z, ry] of spots) {
      b.add(rbox(0.1, 0.1, 0.24, 0.03, 2), body, x, LAY.H - 0.22, z, -0.4, ry, 0);
      b.add(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 12).rotateX(Math.PI / 2), lens, x - Math.sin(ry) * 0.12, LAY.H - 0.27, z - Math.cos(ry) * 0.12, -0.4, ry, 0);
      b.add(new THREE.SphereGeometry(0.012, 6, 4), red, x, LAY.H - 0.15, z);
      b.add(new THREE.CylinderGeometry(0.015, 0.015, 0.14, 6), body, x, LAY.H - 0.07, z);
    }
    this.cams = b.build();
    this.e.scene.add(this.cams);
  }
  private photo = { key: '', url: '' };
  /** página de avaliações para o tablet (foto da fachada atual) */
  reviewsPage(): string {
    const r = this.s.renov;
    const key = JSON.stringify({ ...r, hits: 0 }) + Math.floor(this.hour);
    if (key !== this.photo.key) {
      try {
        const fx = this.store.front;
        this.photo = { key, url: storefrontPhoto(this.e.r, this.e.scene, (Math.max(-5, fx.x0) + Math.min(5, fx.x1)) / 2, Math.min(10, fx.x1 - fx.x0), (c) => this.photoPrep(c)) };
      } catch {
        this.photo = { key, url: '' };
      }
    }
    return reviewsHtml(this.s.rev, this.o.name ?? brandName(), this.photo.url, this.s.day, this.s.kind === 'grocery' ? t('pink.rv.catG', 'Mercadinho') : t('pink.rv.cat', 'Loja de cosméticos'));
  }
  upgradeTablet(): boolean {
    const nx = TABLET_UP[this.s.tab + 1];
    if (this.guest) {
      if (!nx || !this.ask('tab', [], nx.price, 'tablet')) return false;
      this.s.tab++;
      return true;
    }
    if (!nx || !this.pay(nx.price)) return false;
    this.s.tab++;
    sfx.play('sparkle');
    this.save();
    return true;
  }
  setPrice(id: string, mult: number): void {
    this.s.prices[id] = Math.round(mult * 100) / 100;
    this.fieldDirty = true;
    if (this.guest) this.ask('price', [id, mult], 0);
  }
  setAuto(on: boolean): void {
    this.s.auto = on;
    if (this.guest) this.ask('auto', [on], 0);
  }
  stockOf(id: string): number {
    let n = 0;
    for (const f of this.furn) for (const v of f.sv.s) if (v && v[0] === id) n += v[1];
    for (const l of this.e.phys.items) if (l.kind === 'box' && l.data.p === id) n += (l.data.n as number) ?? 0;
    if (this.e.carry?.data.p === id) n += (this.e.carry.data.n as number) ?? 0;
    return n;
  }
  openTablet(tab?: TabletTab): void {
    if (this.tablet || this.build) return;
    this.ck?.cancel();
    sfx.play('click');
    this.tablet = new Tablet(this.o.root, this, tab ?? (this.s.tut <= 2 ? 'furn' : 'shop'));
    if (this.s.tut === 1) this.setTut(2);
  }
  /** vitrine 3D da loja de móveis (só existe com o tablet aberto) */
  vitrine(): Vitrine {
    const v = new Vitrine(this.e.r, this.e.kit, this.e.scene.environment, this.s.kind === 'grocery', this.s.lvl);
    this.e.before = (dt) => v.draw(dt || 1 / 60);
    return v;
  }
  furnThumb(k: FurnKind): string {
    return furnThumb(this.e.kit, k, this.s.kind === 'grocery');
  }
  closeTablet(): void {
    this.e.before = null;
    this.tablet?.dispose();
    this.tablet = null;
  }
  close(): void {
    this.closeTablet();
  }
  get panelOpen(): boolean {
    return !!this.tablet || !!this.hud.overlay;
  }
  /** fecha painéis (botão voltar): true se fechou algo */
  back(): boolean {
    if (this.tablet) {
      if (!this.tablet.back()) this.closeTablet();
      return true;
    }
    if (this.ck) {
      this.ck.cancel();
      return true;
    }
    if (this.build) {
      this.cancelBuild();
      return true;
    }
    return false;
  }

  /* =============================== construção =============================== */
  private startBuild(k: FurnKind, move: Furn | null, paid: number, kept = false): void {
    if (this.build) return;
    const ghost = k === 'bin' ? new Lixeira(this.e.kit).group : buildFurniture(this.e.kit, k).group;
    ghost.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.userData.mat = m.material;
    });
    this.e.scene.add(ghost);
    if (move) move.g.visible = false;
    const d = FURN[k];
    const fit = this.fitCtx(k, move);
    const probe = (x: number, z: number) => !d.wall && !this.placeWhy('plant', { x0: x - 0.12, x1: x + 0.12, z0: z - 0.12, z1: z + 0.12 }, [], move, !!d.stock);
    const guide = new PlaceGuide(this.e.scene, d.wall ? [] : fit.grids, probe, [d.w, d.d], zonesOf(k, 0, 0, 0));
    this.build = { ...fit, ghost, r: move?.sv.r ?? 0, ok: false, x: 0, z: 0, paid, auto: !move, kept, why: '', key: '', guide };
    this.hud.build(true);
    this.hud.act2(move && k !== 'bin' ? 'coin' : null, move && k !== 'bin' ? money(resale(k)) : '');
  }
  /** contas de encaixe de um móvel: grade do chão e caminhos com os outros móveis (sem o que está sendo mexido) */
  private fitCtx(k: FurnKind, move: Furn | null): Fit {
    const d = FURN[k];
    const nav = new Nav(-16, -17, 16, 4.2);
    const box = move?.box;
    nav.rebuild(this.colliders().filter((b) => b !== box && b.x1 - b.x0 < 30), 0.22);
    const fb = floorBounds(this.s.renov);
    const m = 0.09; // rodapé
    const grids = [gridOf({ x0: fb.x0 + m, x1: fb.x1 - m, z0: fb.zB + m, z1: -0.3 })];
    if (d.stock && fb.stock) grids.push(gridOf({ x0: fb.x0 + m, x1: fb.x1 - m, z0: LAY.zBack + m, z1: fb.zB - 0.12 }));
    if (k === 'bin') grids.push(...this.sidewalk().map(gridOf));
    return { k, move, nav, reach: nav.flood(0, 1.3, null), grids };
  }
  /** calçada rente à vitrine, dos dois lados da porta: a lixeira pode ficar fora da loja */
  private sidewalk(): Area[] {
    const fb = floorBounds(this.s.renov);
    const dw = fb.garage ? 2.4 : LAY.door + 1.1;
    const e = Math.max(fb.x1, dw + 0.9) + 0.6;
    const w = Math.max(-fb.x0, dw + 0.9) + 0.6;
    return [
      { x0: -w, x1: -dw, z0: 0.3, z1: 1.5 },
      { x0: dw, x1: e, z0: 0.3, z1: 1.5 },
    ];
  }
  /** grade de quadradinhos embaixo de um ponto */
  private gridAt(b: Fit, x: number, z: number): Grid {
    if (z > 0 && b.k === 'bin') return b.grids[b.grids.length - (x < 0 ? 2 : 1)];
    return z < floorBounds(this.s.renov).zB && b.grids[1]?.z0 < b.grids[0].z0 - 0.5 ? b.grids[1] : b.grids[0];
  }
  /** por que este lugar não serve ('' = serve). `zones` = chão do atendente e do cliente deste móvel */
  private placeWhy(k: FurnKind, box: Area, zones: Zone[], move: Furn | null, stockOk = !!FURN[k].stock): PlaceWhy {
    const fb = floorBounds(this.s.renov);
    if (k === 'bin' && box.z0 > 0.1) {
      if (!this.sidewalk().some((a) => box.x0 >= a.x0 - 0.01 && box.x1 <= a.x1 + 0.01 && box.z0 >= a.z0 - 0.01 && box.z1 <= a.z1 + 0.01)) return 'door';
      return [...this.store.colliders, ...this.store.outsideColliders].some((o) => overlaps(box, o)) ? 'busy' : '';
    }
    const wall = !!FURN[k].wall;
    const m = wall ? 0 : 0.08; // folga do rodapé e do lambri
    // escritório/estoque (mesa, porta-pallet, cofre) podem ir nos fundos
    const inStock = stockOk && fb.stock && box.z1 < fb.zB;
    const inRoom = (b: Area, e: number) => b.x0 >= fb.x0 + e - 1e-3 && b.x1 <= fb.x1 - e + 1e-3 && (inStock ? b.z0 >= LAY.zBack + e - 1e-3 && b.z1 <= fb.zB - 0.12 : b.z0 >= fb.zB + e - 1e-3 && b.z1 <= -0.12);
    if (!inRoom(box, m) || (!inStock && box.z1 > -0.3)) return 'wall';
    if (inStock && box.z0 < LAY.zBack + 2.8 && box.x1 > -2.2 && box.x0 < 2.2) return 'door';
    // não tapa a porta (portão inteiro na garagem) nem o vão do estoque
    const dw = fb.garage ? 2.4 : LAY.door + 0.4;
    if (!FURN[k].flat && box.z1 > -1.6 && box.x1 > -dw && box.x0 < dw) return 'door';
    if (fb.stock && !inStock && box.z0 < fb.zB + 1.3 && box.x1 > LAY.part[0] - 0.2 && box.x0 < LAY.part[1] + 0.2) return 'door';
    // o que já ocupa o chão: parede a quebrar, lixeira, colunas, outros móveis
    const solid: Area[] = move === this.binF ? [] : [this.binF.box];
    const bw = this.store.brk?.box;
    if (bw) solid.push({ x0: bw.min.x - 0.25, x1: bw.max.x + 0.25, z0: bw.min.z - 0.25, z1: bw.max.z + 0.25 });
    for (const c of this.store.colliders) if (c.x1 - c.x0 < 0.6 && c.z1 - c.z0 < 0.6) solid.push(c);
    if (!FURN[k].flat) for (const f of this.furn) if (f !== move && !f.def.flat) solid.push(f.box);
    if (solid.some((o) => overlaps(box, o))) return 'busy';
    if (FURN[k].flat) return '';
    // ninguém tapa o lugar do atendente nem a frente de uma prateleira
    for (const f of this.furn) if (f !== move) for (const z of zonesOf(f.sv.k, f.sv.x, f.sv.z, f.sv.r)) if (overlaps(box, z, z.who === 'staff' ? 0.04 : 0.14)) return z.who;
    for (const z of zones) if (!inRoom(z, z.who === 'staff' ? -0.02 : FURN[k].group === 'checkout' ? 0 : -0.25) || solid.some((o) => overlaps(z, o, z.who === 'staff' ? 0.05 : 0.14))) return z.who;
    return '';
  }
  /** lugar que serve mais perto da mira (o móvel "encosta" sozinho e nunca entra na parede) */
  private fitBuild(b: Fit, ax: number, az: number, r: number): { x: number; z: number; why: PlaceWhy } {
    const d = FURN[b.k];
    const fb = floorBounds(this.s.renov);
    const w = r % 2 ? d.d : d.w;
    const dd = r % 2 ? d.w : d.d;
    const solid = !d.flat && !d.wall;
    const test = (x: number, z: number) => this.placeWhy(b.k, this.furnBox(b.k, x, z, r), zonesOf(b.k, x, z, r), b.move);
    const cut = (x: number, z: number) => solid && this.cutsPath(b, this.furnBox(b.k, x, z, r), zonesOf(b.k, x, z, r));
    // enfeite de parede desliza de 10 em 10 cm; o resto encaixa nos quadradinhos do chão
    const g = d.wall ? null : this.gridAt(b, ax, az);
    const n = g ? cellsOf(g, w, dd) : ([1, 1] as [number, number]);
    const i0 = g ? Math.round((ax - g.x0) / g.cx - n[0] / 2) : 0;
    const j0 = g ? Math.round((az - g.z0) / g.cz - n[1] / 2) : 0;
    const cl = (v: number, a: number, c: number) => (a > c ? (a + c) / 2 : Math.max(a, Math.min(c, v)));
    const snap = (v: number) => Math.round(v * 10) / 10;
    const at = (i: number, j: number): [number, number] => (g ? cellPos(g, i0 + i, j0 + j, n) : [cl(snap(ax) + i * 0.1, fb.x0 + w / 2 + 0.005, fb.x1 - w / 2 - 0.005), cl(snap(az) + j * 0.1, fb.zB + dd / 2 + 0.005, -0.3 - dd / 2)]);
    const [x0, z0] = at(0, 0);
    let why = test(x0, z0);
    if (!why && cut(x0, z0)) why = 'path';
    if (!why) return { x: x0, z: z0, why };
    const far = g ? 7 : 15;
    for (let R = 1; R <= far; R++) {
      const c: [number, number, number][] = [];
      for (let i = -R; i <= R; i++)
        for (let j = -R; j <= R; j += Math.abs(i) === R ? 1 : 2 * R) {
          const [x, z] = at(i, j);
          c.push([x, z, Math.hypot(x - ax, z - az)]);
        }
      c.sort((p, q) => p[2] - q[2]);
      let cuts = 0;
      for (const [x, z] of c) {
        if (test(x, z)) continue;
        if (!cut(x, z)) return { x, z, why: '' };
        if (++cuts > 2) break;
      }
    }
    return { x: x0, z: z0, why };
  }
  private updateBuild(): void {
    const b = this.build!;
    const d = FURN[b.k];
    const e = this.e;
    const yaw = e.fpc.yaw;
    // mira no chão; olhando para cima ou longe, o móvel fica a um braço de distância
    const hit = e.floorHit(9);
    let x = e.fp.x - Math.sin(yaw) * 2.4;
    let z = e.fp.z - Math.cos(yaw) * 2.4;
    if (hit && Math.hypot(hit.x - e.fp.x, hit.z - e.fp.z) < 4.2) {
      x = hit.x;
      z = hit.z;
    }
    const fb = floorBounds(this.s.renov);
    if (b.auto || d.wall) {
      // costas para a parede mais perto; no meio da loja, de frente para quem coloca
      const w: [number, number][] = [
        [Math.abs(z - fb.zB), 0],
        [Math.abs(x - fb.x0), 1],
        [Math.abs(x - fb.x1), 3],
      ];
      w.sort((p, q) => p[0] - q[0]);
      if (d.wall || (d.group !== 'checkout' && w[0][0] < 1.1)) b.r = w[0][1];
      else if (d.group === 'checkout') b.r = 0;
      else b.r = ((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4;
      if (d.wall) {
        if (b.r === 0) z = fb.zB;
        else x = b.r === 1 ? fb.x0 : fb.x1;
      }
    }
    const key = `${x.toFixed(1)}|${z.toFixed(1)}|${b.r}|${e.fp.x.toFixed(1)}|${e.fp.z.toFixed(1)}`;
    if (key !== b.key) {
      b.key = key;
      let f = this.fitBuild(b, x, z, b.r);
      // caixa novo escolhe sozinho um lado em que o cliente consegue chegar
      if (f.why && b.auto && d.group === 'checkout')
        for (const r of [1, 3, 2]) {
          const g = this.fitBuild(b, x, z, r);
          if (g.why) continue;
          f = g;
          b.r = r;
          break;
        }
      let why = f.why;
      const box = this.furnBox(b.k, f.x, f.z, b.r);
      const solid = !d.flat && !d.wall;
      // não em cima do jogador
      if (!why && solid && e.fp.x > box.x0 - 0.3 && e.fp.x < box.x1 + 0.3 && e.fp.z > box.z0 - 0.3 && e.fp.z < box.z1 + 0.3) why = 'me';
      b.why = why;
      b.ok = !why;
      b.x = f.x;
      b.z = f.z;
      const [w, dd] = b.r % 2 ? [d.d, d.w] : [d.w, d.d];
      const g = this.gridAt(b, f.x, f.z);
      const n = cellsOf(g, w, dd);
      if (d.wall) b.guide.fit(w, dd);
      else b.guide.fit(n[0] * g.cx, n[1] * g.cz);
    }
    const ok = b.ok;
    b.ghost.position.set(b.x, 0, b.z);
    b.ghost.rotation.y = (b.r * Math.PI) / 2;
    const bad = this.e.kit.plain('ghostBad', '#ff5a6e', 0.5, 0, { transparent: true, opacity: 0.55, emissive: '#8a1a2a', ei: 0.4 });
    b.ghost.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.material = ok ? m.userData.mat : bad;
    });
    b.guide.update(b.x, b.z, b.r, ok, zonesOf(b.k, b.x, b.z, b.r), e.time);
    this.hud.use(ok ? 'check' : 'close', t('pink.place', 'Colocar'), ok);
    const W: Record<PlaceWhy, [string, string]> = {
      '': [d.icon, d.name],
      wall: ['wall', t('pink.why.wall', 'Não cabe aqui')],
      door: ['door', t('pink.why.door', 'Deixe a porta livre')],
      busy: ['close', t('pink.why.busy', 'Já tem coisa aqui')],
      staff: ['register', t('pink.why.staff', 'Aqui fica o atendente')],
      cust: ['people', d.group === 'checkout' ? t('pink.why.custCk', 'O cliente não chega na frente') : t('pink.why.cust', 'Aqui passa o cliente')],
      me: ['run', t('pink.why.me', 'Dê um passo para trás')],
      path: ['door', t('pink.why.path', 'Isso fecha a passagem')],
    };
    this.hud.hint(W[b.why][0], W[b.why][1]);
  }
  /** o móvel novo deixaria alguém (cliente, atendente, você) sem caminho até a porta? */
  private cutsPath(b: Fit, box: Area, zones: Zone[]): boolean {
    const after = b.nav.flood(0, 1.3, box, 0.22);
    const mid = (a: Area): [number, number] => [(a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2];
    if (zones.some((z) => !b.nav.near(after, ...mid(z)))) return true;
    const pts: [number, number][] = [[this.e.fp.x, this.e.fp.z]];
    if (b.move !== this.binF) pts.push([this.binPos.x, this.binPos.y]);
    for (const f of this.furn) if (f !== b.move) for (const z of zonesOf(f.sv.k, f.sv.x, f.sv.z, f.sv.r)) pts.push(mid(z));
    return pts.some(([x, z]) => b.nav.near(b.reach, x, z, 0.6) && !b.nav.near(after, x, z, 0.6));
  }
  /** vende o móvel que está na mão (60% do preço); o que estava nele volta em caixas */
  private sellBuild(): void {
    const b = this.build;
    if (!b?.move || b.move === this.binF) return;
    const f = b.move;
    if (this.guest) return;
    f.g.visible = true;
    const v = resale(f.sv.k);
    this.endBuild();
    this.sellFurn(f, v);
  }
  sellFurn(f: Furn, v = resale(f.sv.k)): void {
    this.boxUp(f);
    if (f.staff) f.staff.ck = null;
    this.removeFurn(f);
    this.s.money += v;
    this.day.cost -= v;
    sfx.play('cash');
    this.hud.banner('coin', t('pink.sold', 'Móvel vendido: +{v}', { v: money(v) }), 1800);
    this.updateHudStatic(true);
    this.save();
  }
  /** tira tudo de um móvel e põe em caixas abertas na frente dele */
  private boxUp(f: Furn): void {
    const by = new Map<string, number>();
    f.sv.s.forEach((v, i) => {
      if (v && v[1] > 0) by.set(v[0], (by.get(v[0]) ?? 0) + v[1]);
      f.sv.s[i] = null;
    });
    const [x, z] = this.frontOf(f, f.def.d / 2 + 0.35);
    let i = 0;
    for (const [p, n] of by) {
      this.e.spawnBox(p, n, x + ((i % 3) - 1) * 0.42, 0.4 + Math.floor(i / 3) * 0.4, z, { open: true });
      i++;
    }
    this.fieldDirty = true;
  }
  private placeBuild(): void {
    const b = this.build;
    if (!b || !b.ok) {
      sfx.play('wrong');
      return;
    }
    if (this.guest) {
      // o anfitrião coloca (e paga); a lista de móveis volta já com ele
      if (b.move) {
        this.ask('move', [b.move.sv.id, b.x, b.z, b.r], 0);
        b.move.g.visible = true;
      } else if (!this.ask('place', [b.k, b.x, b.z, b.r], FURN[b.k].price)) return;
      sfx.play('place');
      sfx.play('sparkle');
      this.endBuild();
      return;
    }
    if (b.move) {
      const f = b.move;
      this.relocate(f, b.x, b.z, b.r);
    } else {
      if (b.kept) this.keptAdd(b.k, -1);
      const nf = this.addFurn({ id: this.s.nextId++, k: b.k, x: b.x, z: b.z, r: b.r, s: [] }, true);
      this.addXp(5);
      if (!b.kept) this.unboxFurn(nf);
    }
    sfx.play('place');
    sfx.play('sparkle');
    this.endBuild();
    if (this.s.tut === 2 && this.furn.some((f) => isDisplay(f.sv.k)) && this.furn.some((f) => f.def.group === 'checkout')) this.setTut(3);
    this.save();
  }
  /** móvel novo chega encaixotado: a caixa abre no lugar e ele aparece */
  private unboxFurn(f: Furn): void {
    const d = f.def;
    if (d.wall || d.h < 0.3) return;
    const g = this.e.boxMesh(null, true, 0);
    const sx = (d.w + 0.06) / BOX_W;
    const sy = (d.h + 0.04) / BOX_H;
    const sz = (d.d + 0.06) / BOX_D;
    g.scale.set(sx, sy, sz);
    g.position.set(f.sv.x, (sy * BOX_H) / 2, f.sv.z);
    g.rotation.y = (f.sv.r * Math.PI) / 2;
    this.e.scene.add(g);
    f.g.visible = false;
    this.e.animBox(g, 'open', () => {
      f.g.visible = true;
      // as laterais descem e o móvel fica
      let k = 0;
      this.fx.push((dt) => {
        k = Math.min(1, k + dt / 0.35);
        const e = 1 - k * k;
        g.scale.y = Math.max(0.001, sy * e);
        g.position.y = (g.scale.y * BOX_H) / 2;
        if (k < 1) return true;
        g.removeFromParent();
        return false;
      });
    });
  }
  /** troca o móvel de lugar sem perder o que está nele */
  private relocate(f: Furn, x: number, z: number, r: number): Furn {
    if (f === this.binF) {
      this.s.bin = { x, z, r };
      this.bin.visible = true;
      this.rebuildColliders();
      return f;
    }
    const st = f.staff;
    const sv = f.sv;
    this.removeFurn(f);
    const n = this.addFurn({ id: sv.id, k: sv.k, x, z, r, s: sv.s }, true);
    if (st) {
      n.staff = st;
      st.ck = n;
    }
    return n;
  }
  private keptAdd(k: FurnKind, n: number): void {
    const m = (this.s.kept ??= {});
    m[k] = Math.max(0, (m[k] ?? 0) + n);
    if (!m[k]) delete m[k];
  }
  keptCount(k: FurnKind): number {
    return this.s.kept?.[k] ?? 0;
  }
  /** próxima virada que serve, sem sair do lugar (folga de 75 cm); null = nenhuma */
  private nextTurn(b: Fit, x: number, z: number, r: number, far = 0.75): { x: number; z: number; r: number } | null {
    for (let k = 1; k < 4; k++) {
      const nr = (r + k) % 4;
      const f = this.fitBuild(b, x, z, nr);
      if (!f.why && Math.hypot(f.x - x, f.z - z) <= far) return { x: f.x, z: f.z, r: nr };
    }
    return null;
  }
  private rotateBuild(): void {
    const b = this.build;
    if (!b) return;
    // pula os lados que não servem aqui (caixa de cara para a parede)
    b.r = (FURN[b.k].wall ? null : this.nextTurn(b, b.x, b.z, b.r))?.r ?? (b.r + 1) % 4;
    b.auto = false;
    sfx.play('tap');
  }

  /* ------------------------------ segurar o dedo num móvel ------------------------------ */
  private ringOff: (() => void) | null = null;
  /** o dedo ficou parado em (x, y) da tela: menu do móvel que está ali */
  private holdAt(x: number, y: number): Furn | null {
    const e = this.e;
    if (this.build || e.carry || this.ck || this.tablet || this.hud.overlay || this.phase === 'summary') return null;
    const c = e.canvasRay(x, y);
    const f = this.aimFurn(5, c);
    if (!f) return null;
    const l = e.phys.pick(c, 5, (o) => o.kind !== 'shard');
    if (l && l.mesh.position.distanceTo(c.origin) < Math.hypot(f.sv.x - c.origin.x, f.sv.z - c.origin.z) - 0.5) return null;
    return f;
  }
  private openRing(f: Furn, x: number, y: number): void {
    const items: RingItem[] = [
      { id: 'move', icon: 'sofa', name: t('pink.u.move', 'Mover') },
      { id: 'turn', icon: 'rotate', name: t('pink.rotate', 'Girar') },
    ];
    const bin = f === this.binF;
    if (isDisplay(f.sv.k)) items.push({ id: 'price', icon: 'tag', name: t('pink.t.prices', 'Preços') });
    if (!this.guest && !bin) {
      items.push({ id: 'keep', icon: 'box', name: t('pink.u.keep', 'Guardar') });
      items.push({ id: 'sell', icon: 'coin', name: t('pink.u.sell', 'Vender {v}', { v: money(resale(f.sv.k)).replace(/,00$/, '').replace(' ', '\u00a0') }) });
    }
    sfx.play('tap');
    navigator.vibrate?.(18);
    this.ringOff?.();
    this.ringOff = this.hud.ring(x, y, f.def.name, items, (id) => {
      this.ringOff = null;
      if (!bin && !this.furn.includes(f)) return;
      if (id === 'price') return this.openTablet('prices');
      if (!this.canMove(f)) {
        sfx.play('wrong');
        this.hud.banner('people', t('pink.why.inUse', 'Tem cliente aqui'), 1500);
        return;
      }
      if (id === 'move') this.startBuild(f.sv.k, f, 0);
      else if (id === 'turn') this.turnFurn(f);
      else if (id === 'keep') this.keepFurn(f);
      else if (id === 'sell') this.sellFurn(f);
    });
  }
  /** gira no lugar; não vira o caixa para a parede nem tapa passagem */
  private turnFurn(f: Furn): void {
    const n = f.def.wall ? null : this.nextTurn(this.fitCtx(f.sv.k, f), f.sv.x, f.sv.z, f.sv.r);
    if (!n) {
      sfx.play('wrong');
      this.hud.banner('rotate', t('pink.why.turn', 'Não dá para girar aqui'), 1600);
      return;
    }
    sfx.play('place');
    if (this.guest) {
      this.ask('move', [f.sv.id, n.x, n.z, n.r], 0);
      return;
    }
    this.relocate(f, n.x, n.z, n.r);
    this.save();
  }
  /** guarda o móvel no depósito (volta pela loja do tablet, sem pagar) */
  private keepFurn(f: Furn): void {
    this.boxUp(f);
    if (f.staff) f.staff.ck = null;
    this.removeFurn(f);
    this.keptAdd(f.sv.k, 1);
    sfx.play('boxOpen');
    this.hud.banner(f.def.icon, t('pink.kept', 'Guardado! Está no tablet.'), 1800);
    this.updateHudStatic(true);
    this.save();
  }
  /** caixa de um jogo antigo virado para a parede: vira sozinho para onde o cliente chega */
  private fixCheckouts(): void {
    for (const f of [...this.furn]) {
      if (f.def.group !== 'checkout') continue;
      const c = this.fitCtx(f.sv.k, f);
      const z = zonesOf(f.sv.k, f.sv.x, f.sv.z, f.sv.r);
      const why = this.placeWhy(f.sv.k, f.box, z, f);
      if (why !== 'cust' && why !== 'staff' && !this.cutsPath(c, f.box, z)) continue;
      const n = this.nextTurn(c, f.sv.x, f.sv.z, f.sv.r, 2);
      if (n) this.relocate(f, n.x, n.z, n.r);
    }
  }
  private cancelBuild(): void {
    const b = this.build;
    if (!b) return;
    if (b.move) b.move.g.visible = true;
    else if (!b.kept) this.s.money += b.paid;
    this.endBuild();
    this.updateHudStatic();
  }
  private endBuild(): void {
    const b = this.build;
    if (!b) return;
    b.ghost.removeFromParent();
    b.ghost.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    b.guide.dispose();
    this.build = null;
    this.hud.build(false);
  }

  /* =============================== ações do jogador =============================== */
  /** o que cada quadradinho da barra é (0 mãos · 1 limpar · 2 marreta · 3 rolo) */
  private hotIds: number[] = [0, 1];
  private selTool(slot: number): void {
    const i = this.hotIds[slot];
    if (i === undefined) return;
    // tocar de novo na mesma ferramenta não muda nada (a mão vazia é o primeiro quadradinho)
    if (i === this.tool) return;
    if (i === 2 && !pendingWall(this.s.renov)) return;
    if (i && this.e.carry) {
      this.hud.banner('drop', t('pink.handsFull', 'Solte o que está carregando primeiro'), 1500);
      return;
    }
    this.tool = i;
    sfx.play('tap');
    this.syncTool();
  }
  private hammer: THREE.Object3D | null = null;
  /** marreta na mão (1ª pessoa) quando a ferramenta 2 está escolhida */
  private syncTool(): void {
    if (this.tool === 2 && !pendingWall(this.s.renov)) this.tool = 0;
    if (this.tool === 3 && !this.toPaint) this.tool = 0;
    if (this.tool === 2) {
      if (!this.hammer) {
        const k = this.e.kit;
        const b = new Builder();
        b.add(new THREE.CylinderGeometry(0.022, 0.026, 0.62, 10), k.surf('hammerWood', 'wood', { rough: 0.7, color: '#c8905a' }), 0, 0, 0);
        b.add(rbox(0.2, 0.09, 0.09, 0.015, 2), k.plain('hammerHead', '#5a6070', 0.35, 0.8, { envK: 1.2 }), 0, 0.3, 0);
        b.add(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 10), k.plain('hammerGrip', '#ff5fa2', 0.6), 0, -0.24, 0);
        const g = b.build();
        g.rotation.set(-0.5, 0, 0.35);
        const w = new THREE.Group();
        w.add(g);
        this.hammer = w;
      }
      this.e.setTool(this.hammer);
    } else this.e.setTool(null);
  }
  private smashCd = 0;
  /** uma marretada na parede: rachadura, lascas, poeira; na última a parede cai */
  private smash(): void {
    if (this.smashCd > 0) return;
    const r = this.s.renov;
    const P = pendingWall(r);
    const w = this.store.brk;
    if (!P || !w) return;
    this.smashCd = 0.5;
    this.e.swingTool();
    const hit = this.e.ray.intersectBox(w.box, new THREE.Vector3()) ?? w.box.getCenter(new THREE.Vector3());
    window.setTimeout(() => {
      if (this.destroyed) return;
      sfx.play('smash');
      this.e.fpc.addShake(0.35);
      this.e.fpc.kick(0.6);
      const back = this.e.ray.direction.clone().multiplyScalar(-0.15);
      this.e.chips(hit.x + back.x, hit.y, hit.z + back.z, '#d8cfc4', 5);
      this.e.chips(hit.x + back.x, hit.y, hit.z + back.z, '#b0644a', 3);
      this.puff(hit.x + back.x, hit.y, hit.z + back.z, '#e8e0d4', 6, 0.12);
      if (this.guest) {
        this.ask('hit', [], 0);
        return;
      }
      this.wallHit();
    }, 150);
  }
  /** anfitrião: conta a marretada (do dono ou de um amigo) */
  private wallHit(): void {
    const r = this.s.renov;
    const P = pendingWall(r);
    if (!P) return;
    r.hits++;
    if (r.hits < P.hits) {
      this.store.apply(r);
      if (r.hits === Math.ceil(P.hits / 2)) this.hud.banner('hammer', t('pink.grow.half', 'Tá quase! Continua!'), 1400);
      return;
    }
    // caiu!
    const w = this.store.brk!;
    const seg = w.seg;
    r.op++;
    r.hits = 0;
    this.store.apply(r);
    this.syncTool();
    sfx.play('crumble');
    sfx.play('sparkle');
    this.e.fpc.addShake(1.2);
    this.hud.flash();
    confetti(this.hud.el);
    const len = Math.hypot(seg.x1 - seg.x0, seg.z1 - seg.z0);
    const n = Math.min(9, 3 + Math.floor(len / 2));
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      const x = seg.x0 + (seg.x1 - seg.x0) * k + (Math.random() - 0.5) * 0.6;
      const z = seg.z0 + (seg.z1 - seg.z0) * k + (Math.random() - 0.5) * 0.6;
      this.trashL.push(this.e.spawnRubble(x, z, new THREE.Vector3((Math.random() - 0.5) * 2, 1 + Math.random(), (Math.random() - 0.5) * 2)));
      this.e.addDirt(x + (Math.random() - 0.5), z + (Math.random() - 0.5), 'dirt', 0.8);
      this.puff(x, 1 + Math.random() * 1.5, z, '#e8e0d4', 10, 0.3);
    }
    this.addXp(40 + r.op * 20);
    this.hud.banner('sparkle', t('pink.grow.done', 'A loja cresceu! Leve o entulho para a lixeira.'), 3600);
    this.save();
  }
  /** poeira (bolinhas que crescem e somem) */
  private dustTex: THREE.Texture | null = null;
  puff(x: number, y: number, z: number, color: string, n: number, sz: number): void {
    if (!this.dustTex) {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d')!;
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,.9)');
      gr.addColorStop(0.5, 'rgba(255,255,255,.35)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
      this.dustTex = new THREE.CanvasTexture(c);
    }
    for (let i = 0; i < n; i++) {
      const mat = new THREE.SpriteMaterial({ map: this.dustTex, color, transparent: true, depthWrite: false, opacity: 0.55 });
      const m = new THREE.Sprite(mat);
      const s0 = sz * (1.2 + Math.random() * 1.2);
      m.scale.setScalar(s0);
      m.position.set(x + (Math.random() - 0.5) * sz, y + (Math.random() - 0.5) * sz, z + (Math.random() - 0.5) * sz);
      this.e.scene.add(m);
      const v = new THREE.Vector3((Math.random() - 0.5) * 1.2, Math.random() * 0.5 - 0.1, (Math.random() - 0.5) * 1.2);
      const life0 = 1.2 + Math.random() * 0.8;
      let life = life0;
      this.fx.push((dt) => {
        life -= dt;
        m.position.addScaledVector(v, dt);
        v.multiplyScalar(1 - dt * 1.5);
        m.scale.setScalar(s0 * (1 + (1 - life / life0) * 1.6));
        mat.opacity = 0.55 * Math.min(1, life / life0 * 1.5);
        if (life <= 0) {
          m.removeFromParent();
          mat.dispose();
          return false;
        }
        return true;
      });
    }
  }
  private use(down: boolean): void {
    this.useHeld = down;
    if (!down) return;
    this.useRep = 0.3;
    this.doUse(true);
  }
  private doUse(first: boolean): void {
    if (this.build) {
      if (first) this.placeBuild();
      return;
    }
    // caixa abrindo: tocar de novo pula para o fim
    if (this.e.unpacking) {
      if (first) this.e.skipUnpack();
      return;
    }
    const a = this.aimInfo;
    const e = this.e;
    const c = e.carry;
    if (!a) {
      if (first && c && (c.kind === 'box' || c.kind === 'parcel') && !c.data.open) this.openBox(c);
      return;
    }
    switch (a.kind) {
      case 'pick':
        if (first && a.l) {
          e.pickUp(a.l);
          if (a.l.kind === 'trash') this.trashL.splice(this.trashL.indexOf(a.l), 1);
        }
        break;
      case 'open':
        if (first && c) this.openBox(c);
        break;
      case 'stock':
        if (a.f && a.si !== undefined) this.stockOne(a.f, a.si);
        break;
      case 'unstock':
        if (first && a.f && a.si !== undefined) this.unstock(a.f, a.si);
        break;
      case 'bin':
        if (first && c) this.toBin();
        break;
      case 'refill':
        if (a.l && c) this.refillFromLoose(a.l);
        break;
      case 'serve':
        if (first && a.f) this.serve(a.f);
        break;
      case 'mop':
        break;
      case 'tester':
        if (first && a.f) this.playerTest(a.f, null);
        break;
      case 'help':
        if (first && a.f && a.cu) this.playerTest(a.f, a.cu);
        break;
      case 'smash':
        this.smash();
        break;
      case 'sign':
        if (first) this.toggleOpen();
        break;
      case 'closeTill':
        if (first) this.closeTill();
        break;
      case 'putChange':
        if (first && c?.data.bag === 'change') {
          for (const [k, n] of CHANGE_KIT) addTo(this.s.till, k, n);
          e.consumeCarry();
          sfx.play('drawer');
          sfx.play('coinDrop');
          this.hud.banner('coin', t('pink.changeIn', 'Troco na gaveta!'), 1600);
          this.updateHudStatic(true);
          this.save();
        }
        break;
      case 'bank':
        if (first) this.openBank();
        break;
      case 'office':
        if (first) this.office.openPanel();
        break;
      case 'homeEnter':
        if (first) this.goHome(false);
        break;
      case 'homeExit':
        if (first) this.leaveHome();
        break;
      case 'sleep':
        if (first) this.sleep();
        break;
      case 'makeBed':
        if (first) {
          this.s.home.bed = true;
          this.home.sync(this.s.home);
          sfx.play('sparkle');
          this.addXp(3);
        }
        break;
      case 'shower':
        if (first)
          showerGame(this.hud, (ok) => {
            if (!ok) return;
            this.s.home.fresh = 100;
            this.stinkSaid = false;
            this.addXp(5);
            this.hud.banner('sparkle', t('pink.home.clean', 'Cheirosa! Pronta para a loja.'), 2000);
            this.save();
          });
        break;
      case 'dishes':
        if (this.dishT <= 0) {
          this.dishT = 0.7;
          sfx.play('splat');
          e.fpc.kick(0.2);
          this.puff(this.home.spots.find((x) => x.k === 'sink')!.p.x, 1.05, this.home.spots.find((x) => x.k === 'sink')!.p.z, '#ffffff', 4, 0.06);
          this.s.home.dishes = Math.max(0, this.s.home.dishes - 1);
          this.home.sync(this.s.home);
          if (!this.s.home.dishes) {
            sfx.play('sparkle');
            this.addXp(4);
          }
        }
        break;
      case 'catch':
        if (first && a.cu) this.sec.catchThief(a.cu, null);
        break;
    }
  }
  /** dá para mexer no móvel? (só não dá com cliente nele) */
  private canMove(f: Furn): boolean {
    return !f.queue.length && !this.custs.some((c) => c.target?.f === f || c.tester === f);
  }
  private act2(): void {
    if (this.build) return this.sellBuild();
    const a = this.aimInfo;
    if (a?.kind === 'take' && a.f && a.si !== undefined) return this.takeOne(a.f, a.si);
    const cb = this.e.carry;
    if (cb && !a && (cb.kind === 'box' || cb.kind === 'parcel')) {
      if (cb.data.open && (cb.data.n as number) > 0) this.e.closeCarry();
      return;
    }
    // mover móvel (mãos vazias, loja fechada)
    const f = a?.kind === 'move-ok' ? a.f : this.moveTarget;
    if (f && !this.e.carry && this.canMove(f)) this.startBuild(f.sv.k, f, 0);
  }
  /** notas que vão no malote (fica o fundo de troco) */
  private bagValue(): number {
    const d = { ...this.s.till };
    return takeBag(d);
  }
  private closeTill(): void {
    const v = takeBag(this.s.till);
    if (v <= 0 || this.e.carry) return;
    const l = this.e.spawnBag('cash', v, this.e.fp.x, 1, this.e.fp.z);
    this.e.pickUp(l);
    sfx.play('drawer');
    sfx.play('note');
    this.hud.banner('bank', t('pink.tillClosed', 'Malote com {v}! Leve ao banco.', { v: money(v / 100) }), 2400);
    this.updateHudStatic();
  }
  /** banco: depositar o malote, pegar kit de troco */
  private openBank(): void {
    sfx.play('door');
    const c = this.e.carry;
    const bagV = c?.data.bag === 'cash' ? (c.data.v as number) : 0;
    const till = drawerTotal(this.s.till);
    const d = this.hud.panel(`<h2>${ic('bank', 34)}${esc(t('pink.bank.title', 'Banco Bloop'))}</h2>
      <div class="pk-stats">
        <div class="pk-stat">${ic('card', 30)}<span>${esc(t('pink.bank.acc', 'Conta da loja'))}<b>${esc(money(this.s.money))}</b></span></div>
        <div class="pk-stat">${ic('register', 30)}<span>${esc(t('pink.bank.till', 'No caixa da loja'))}<b>${esc(money(till / 100))}</b></span></div>
      </div>
      <div class="pk-row">
        ${bagV ? `<button class="pk-b g" data-a="dep">${ic('safe', 26)}${esc(t('pink.bank.deposit', 'Depositar'))} ${esc(money(bagV / 100))}</button>` : `<div class="pk-note">${ic('safe', 22)}${esc(t('pink.bank.noBag', 'Feche o caixa e traga o malote para depositar'))}</div>`}
      </div>
      <div class="pk-row">
        <button class="pk-b o" data-a="kit" ${!c && this.s.money >= CHANGE_KIT_VALUE / 100 ? '' : 'disabled'}>${ic('coin', 26)}${esc(t('pink.bank.kit', 'Pegar troco'))} ${esc(money(CHANGE_KIT_VALUE / 100))}</button>
        <button class="pk-b w" data-a="x">${ic('close', 22)}</button>
      </div>`);
    d.querySelector('[data-a=x]')!.addEventListener('click', () => this.hud.closePanel());
    d.querySelector('[data-a=dep]')?.addEventListener('click', () => {
      const cc = this.e.carry;
      if (cc?.data.bag !== 'cash') return;
      this.e.consumeCarry();
      this.s.money += (cc.data.v as number) / 100;
      sfx.play('cash');
      sfx.play('sparkle');
      this.addXp(5);
      this.hud.closePanel();
      this.hud.banner('bank', t('pink.deposited', 'Depositado! Dinheiro seguro no banco.'), 2200);
      this.updateHudStatic(true);
      this.save();
    });
    d.querySelector('[data-a=kit]')?.addEventListener('click', () => {
      if (this.e.carry || !this.pay(CHANGE_KIT_VALUE / 100)) return;
      this.day.cost -= CHANGE_KIT_VALUE / 100;
      const l = this.e.spawnBag('change', CHANGE_KIT_VALUE, this.e.fp.x, 1, this.e.fp.z);
      this.e.pickUp(l);
      sfx.play('coinDrop');
      this.hud.closePanel();
      this.hud.banner('coin', t('pink.gotKit', 'Troco na mão! Guarde na gaveta do caixa.'), 2200);
    });
  }
  private drop(): void {
    const c = this.e.carry;
    if (!c) return;
    this.e.dropCarry();
    if (c.kind === 'trash') this.trashL.push(c);
  }
  private openBox(l: Loose): void {
    if (this.e.carry === l) this.e.openCarry();
  }
  private stockOne(f: Furn, si: number): void {
    const e = this.e;
    const c = e.carry;
    if (!c || !c.data.open) return;
    const pid = c.data.p as string;
    const p = PROD[pid];
    const n = (c.data.n as number) ?? 0;
    if (!p || n <= 0) return;
    const v = f.sv.s[si];
    if (v && v[0] !== pid && v[1] > 0) {
      sfx.play('wrong');
      return;
    }
    if (!accepts(p, f.sv.k)) {
      sfx.play('wrong');
      return;
    }
    const cap = capOf(p.shape, f.sv.k);
    // o que já está voando para esta vaga também conta (o lugar fica reservado)
    const idx = this.haveIn(f, si);
    if (idx >= cap) {
      sfx.play('wrong');
      return;
    }
    c.data.n = n - 1;
    // lugar fixo deste item na vaga: ele pousa exatamente onde o fantasma mostrava
    const at = this.itemsAt(f, si, p, idx + 1)[idx].m;
    const to = new THREE.Vector3();
    const tq = new THREE.Quaternion();
    at.decompose(to, tq, new THREE.Vector3());
    const mesh = productMeshCached(this, p);
    const from = new THREE.Vector3();
    e.camera.getWorldPosition(from);
    from.y -= 0.35;
    from.x += -Math.sin(e.fpc.yaw) * 0.5;
    from.z += -Math.cos(e.fpc.yaw) * 0.5;
    e.scene.add(mesh);
    this.flies.push({
      p,
      from,
      to,
      f,
      si,
      q: tq,
      t: 0,
      mesh,
      done: () => {
        const vv = f.sv.s[si];
        if (vv && vv[0] === pid) vv[1]++;
        else f.sv.s[si] = [pid, 1];
        this.fieldDirty = true;
        sfx.play('place', { rate: 1 + Math.min(0.5, (f.sv.s[si]?.[1] ?? 0) * 0.03) });
      },
    });
    if (c.kind === 'item') {
      e.consumeCarry();
    } else if ((c.data.n as number) % 3 === 0 || (c.data.n as number) === 0) e.refreshBox(c);
    if (this.s.tut === 4) this.setTut(5);
  }
  private takeOne(f: Furn, si: number): void {
    const c = this.e.carry;
    const v = f.sv.s[si];
    if (!c || !v || v[1] <= 0 || !c.data.open) return;
    if (c.data.p && c.data.p !== v[0] && (c.data.n as number) > 0) return;
    c.data.p = v[0];
    c.data.n = ((c.data.n as number) ?? 0) + 1;
    v[1]--;
    if (v[1] <= 0) f.sv.s[si] = null;
    this.fieldDirty = true;
    this.e.refreshBox(c);
    sfx.play('pick');
  }
  private refillFromLoose(l: Loose): void {
    const c = this.e.carry!;
    if (l.kind !== 'item') return;
    c.data.p ??= l.data.p;
    c.data.n = ((c.data.n as number) ?? 0) + 1;
    this.e.removeLoose(l);
    this.e.refreshBox(c);
    sfx.play('pick');
  }
  private toBin(): void {
    const c = this.e.carry;
    if (!c) return;
    const wasTrash = c.kind === 'trash';
    if (c.data.home) this.s.home.trash = false;
    const leftover = (c.data.n as number) ?? 0;
    const undo = !wasTrash && leftover > 0 && c.data.p ? { p: c.data.p as string, n: leftover, open: !!c.data.open } : null;
    // voa da mão para dentro da lixeira (com um em cada mão, vão os dois)
    const two = wasTrash && this.e.carry2 ? 2 : 1;
    if (this.e.carry2?.data.home) this.s.home.trash = false;
    const byBin = Math.hypot(this.e.fp.x - this.binPos.x, this.e.fp.z - this.binPos.y) < 2.4;
    for (let i = 0; i < two; i++) {
      if (!byBin) {
        this.e.consumeCarry();
        continue;
      }
      const m = this.e.releaseCarry();
      // a caixa voa para a lixeira já fechando as abas
      if (m?.userData.flaps) this.e.animBox(m, 'fold');
      if (m) this.lixo.toss(m);
    }
    sfx.play('swoosh');
    if (wasTrash) {
      sfx.play('sparkle');
      this.addXp(4 * two);
      this.hud.banner('sparkle', t('pink.trashGone', 'Lixo fora! A loja ficou mais bonita.'), 1600);
    } else if (undo) {
      // jogou produto bom fora: dá para voltar atrás
      this.hud.undo(PROD[undo.p]?.name ?? '', undo.n, () => {
        const p = this.e.frontSpot();
        const l = this.e.spawnBox(undo.p, undo.n, p.x, p.y, p.z, { open: undo.open });
        if (!this.e.carry) this.e.pickUp(l);
        sfx.play('pick');
        this.save();
      });
    }
    this.save();
  }
  /** provador: minigame (perfume / unhas); com cliente pedindo ajuda vale venda */
  private playerTest(f: Furn, cu: Cust | null): void {
    if (f.sv.k === 'testMakeup') {
      sfx.play('spray');
      this.sprayFx(f);
      this.hud.bubble('me', 'sparkle', t('pink.smell', 'Hmm, que cheirinho!'), 'good', 1600);
      return;
    }
    const help = cu?.help ?? null;
    if (cu) cu.t = 0;
    const after = (r: TestResult | null) => {
      if (!cu) {
        if (r?.ok) this.hud.bubble('me', 'love', t('pink.smell', 'Hmm, que cheirinho!'), 'good', 1400);
        return;
      }
      cu.help = null;
      cu.t = 2.2;
      if (!r) return;
      if (r.ok) {
        cu.mood += 25;
        this.say(cu, 'helped', 'love', t('pink.say.helped', 'Amei! Vou levar!'), 'good', 2200);
        this.addXp(10);
        // passa a querer o produto certo (se a loja tiver na prateleira)
        if (r.p && this.findProduct(r.p, cu.w)) cu.wants.unshift(r.p);
        sfx.play('sparkle');
      } else {
        cu.mood -= 6;
        this.say(cu, 'helped', 'sad', t('pink.say.notThis', 'Hmm, esse não...'), 'bad', 1800);
      }
    };
    sfx.play('click');
    if (f.sv.k === 'testPerfume') {
      const stocked: string[] = [];
      for (const ff of this.furn) for (const v of ff.sv.s) if (v && v[1] > 0) stocked.push(v[0]);
      perfumeGame(this.hud, stocked, help ? help.fam : null, after);
    } else nailsGame(this.hud, help ? help.color : null, after);
  }
  /** borrifo saindo do móvel em direção a quem prova */
  private sprayFx(f: Furn, w?: Walker, color = '#ffb3d1'): void {
    const pos = new THREE.Vector3(0, 1.12, 0.05).applyMatrix4(f.g.matrixWorld);
    if (w) pos.set(w.x + Math.sin(w.yaw) * 0.42, 0.8, w.z + Math.cos(w.yaw) * 0.42);
    const to = w ? new THREE.Vector3(w.x, 0.95, w.z) : new THREE.Vector3(this.e.fp.x, 1.25, this.e.fp.z);
    this.vivos.spray(pos, to.sub(pos).normalize().multiplyScalar(0.7), color);
  }
  fx: ((dt: number) => boolean)[] = [];

  /* =============================== tropeço / vidro =============================== */
  private spill(l: Loose, vx: number, vz: number): void {
    // caixa aberta: produtos voam para fora
    const n = (l.data.n as number) ?? 0;
    const pid = l.data.p as string | null;
    if (!pid || n <= 0) return;
    const out = Math.min(n, l.data.open ? 8 : 3);
    if (!l.data.open) {
      l.data.open = true;
      this.e.refreshBox(l);
    }
    l.data.n = n - out;
    this.e.refreshBox(l);
    const p = l.body.position;
    for (let i = 0; i < out; i++) {
      const v = new THREE.Vector3(vx * (0.6 + Math.random() * 0.6) + (Math.random() - 0.5) * 2, 1.5 + Math.random() * 2.5, vz * (0.6 + Math.random() * 0.6) + (Math.random() - 0.5) * 2);
      this.e.spawnItem(pid, p.x + (Math.random() - 0.5) * 0.3, p.y + 0.25, p.z + (Math.random() - 0.5) * 0.3, v);
    }
    this.hud.banner('dirty', t('pink.oops', 'Opa! Tropeçou!'), 1400);
  }
  private onImpact(l: Loose, v: number): void {
    if (l.kind !== 'item') return;
    const p = PROD[l.data.p as string];
    if (!p) return;
    if (p.glass && v > 2.4) {
      // quebrou!
      const pos = l.body.position;
      const x = pos.x;
      const z = pos.z;
      this.e.removeLoose(l);
      sfx.play('glassBreak');
      this.e.shards(x, z, '#e8f6ff');
      this.e.addDirt(x, z, 'glass', 1);
      this.e.addDirt(x + 0.1, z + 0.1, 'spill', 1);
      this.e.fpc.addShake(0.2);
      this.day.cost += p.cost;
      const sc = this.e.toScreen(x, 0.3, z);
      if (sc) this.hud.float(sc[0], sc[1], `−${esc(money(p.cost))}`, '#ff5a6e');
    } else if (v > 1.5) sfx.play('drop', { db: -6, rate: 1.5 });
  }

  /* =============================== mira / dica =============================== */
  private aimUpdate(): void {
    const e = this.e;
    this.moveTarget = null;
    const ray = e.ray;
    const c = e.carry;
    let info: Shop['aimInfo'] = null;
    let hint = '';
    let hicon = '';
    let use: [string, string, boolean] = ['hand', '', false];
    let act2: [string | null, string] = [null, ''];
    const R = 2.6;
    // 0) marreta: parede rachada
    if (this.tool === 2 && !c) {
      const w = this.store.brk;
      const P = pendingWall(this.s.renov);
      const hp = w ? ray.intersectBox(w.box, new THREE.Vector3()) : null;
      if (w && P && hp && hp.distanceTo(ray.origin) < 2.8) {
        info = { kind: 'smash' };
        hint = `${P.name} ${this.s.renov.hits}/${P.hits}`;
        hicon = 'hammer';
        use = ['hammer', t('pink.u.smash', 'Quebrar'), true];
      } else {
        hint = t('pink.h.smashAim', 'Mire na parede rachada');
        hicon = 'hammer';
        use = ['hammer', t('pink.u.smash', 'Quebrar'), false];
      }
    } else if (this.tool === 3 && !c) {
      const h = this.store.pele.aimPaint(ray);
      if (h?.dirty) {
        hint = t('pink.h.cleanFirst', 'Limpe a parede antes');
        hicon = 'mop';
        use = ['paint', t('pink.u.paint', 'Pintar'), false];
      } else {
        if (h) {
          info = { kind: 'roll', w: h.w };
          hint = this.left[1] > 0 ? `${Math.round((1 - this.left[1]) * 100)}%` : t('pink.u.paint', 'Pintar');
          hicon = 'paint';
        }
        use = ['paint', t('pink.u.paint', 'Pintar'), !!h];
      }
    } else if (this.tool === 1 && !c) {
      const h = e.floorHit(3);
      const d = h ? e.dirtAt(h.x, h.z) ?? this.nearDirt(h.x, h.z) : null;
      if (h && d) {
        info = { kind: 'mop', d: { x: h.x, z: h.z } };
        hint = t('pink.h.clean', 'Segure para limpar');
        hicon = 'mop';
        use = ['mop', t('pink.u.clean', 'Limpar'), true];
      } else {
        const w = this.store.pele.aim(ray);
        if (w) {
          info = { kind: 'mop', w };
          hint = this.left[0] > 0.02 && this.left[0] < 0.97 ? `${Math.round((1 - this.left[0]) * 100)}%` : t('pink.h.clean', 'Segure para limpar');
          hicon = 'mop';
        }
        use = ['mop', t('pink.u.clean', 'Limpar'), !!w];
      }
    } else {
      // 2) vaga de produto (repor / tirar)
      const best = c && c.data.open ? this.aimVaga(ray, R + 0.4, c) : null;
      // 3) objeto solto
      const l = e.phys.pick(ray, R, (x) => x.kind !== 'shard');
      const lDist = l ? l.mesh.position.distanceTo(ray.origin) : 99;
      if (best && (!l || best.d < lDist)) {
        const v = best.f.sv.s[best.si];
        const pid = c!.data.p as string;
        const p = PROD[pid];
        const n = (c!.data.n as number) ?? 0;
        if (p) {
          const cap = capOf(p.shape, best.f.sv.k);
          if (v && v[0] !== pid && v[1] > 0) {
            hint = t('pink.h.other', 'Aqui já tem outro produto');
            hicon = 'close';
            use = ['boxOpen', t('pink.u.stock', 'Repor'), false];
          } else if (n <= 0) {
            hint = t('pink.h.empty', 'Caixa vazia! Jogue na lixeira');
            hicon = 'bin';
            use = ['boxOpen', t('pink.u.stock', 'Repor'), false];
          } else if (!accepts(p, best.f.sv.k)) {
            // cada produto no móvel dele: mostra qual é
            const to = FURN[placesFor(p)[0]];
            hint = t('pink.goesIn', '{p}: guarde em {f}', { p: p.name, f: to.name });
            hicon = to.icon;
            use = ['boxOpen', t('pink.u.stock', 'Repor'), false];
          } else {
            const have = this.haveIn(best.f, best.si);
            info = { kind: 'stock', f: best.f, si: best.si };
            hint = `${p.name} ${have}/${cap}`;
            hicon = 'shelf';
            use = ['boxOpen', t('pink.u.stock', 'Repor'), have < cap];
          }
          if (v && v[0] === pid && v[1] > 0) {
            if (!info) info = { kind: 'take', f: best.f, si: best.si };
            act2 = ['up', t('pink.u.take', 'Tirar')];
          }
        } else if (v && v[1] > 0 && n === 0) {
          // caixa vazia e aberta: pode tirar produtos de uma vaga
          info = { kind: 'take', f: best.f, si: best.si };
          hint = PROD[v[0]]?.name ?? '';
          hicon = 'shelf';
          act2 = ['up', t('pink.u.take', 'Tirar')];
        }
      } else if (l && (!c || (c.kind === 'trash' && l.kind === 'trash' && !e.carry2))) {
        info = { kind: 'pick', l };
        const lp = l.data.p ? PROD[l.data.p as string] : null;
        hint = l.data.bag ? (l.data.bag === 'cash' ? t('pink.h.cashBag', 'Malote') : t('pink.h.changeBag', 'Troco')) : l.data.rubble ? t('pink.h.rubble', 'Entulho') : l.kind === 'trash' ? t('pink.h.trash', 'Saco de lixo') : lp ? `${lp.name}${l.kind === 'box' ? ` · ${l.data.n}` : ''}` : t('pink.h.box', 'Caixa');
        hicon = l.kind === 'trash' ? 'trash' : l.kind === 'item' ? 'hand' : 'box';
        use = ['hand', t('pink.u.pick', 'Pegar'), true];
      } else if (l && c && c.data.open && l.kind === 'item' && (!c.data.p || c.data.p === l.data.p) && c.kind === 'box') {
        info = { kind: 'refill', l };
        hint = PROD[l.data.p as string]?.name ?? '';
        hicon = 'boxOpen';
        use = ['boxOpen', t('pink.u.putBack', 'Guardar'), true];
      }
      // 4) lixeira
      if (!info && c && !c.data.bag && Math.hypot(e.fp.x - this.binPos.x, e.fp.z - this.binPos.y) < 1.8) {
        info = { kind: 'bin' };
        hint = t('pink.h.bin', 'Lixeira de caixas');
        hicon = 'bin';
        use = ['bin', t('pink.u.bin', 'Jogar fora'), true];
      }
      // 4-) ladrão escapando: pegar!
      if (!info && !c) {
        const th = this.sec.aimThief(ray);
        if (th) {
          info = { kind: 'catch', cu: th };
          hint = t('pink.h.thief', 'Ladrão! Toque para barrar');
          hicon = 'thief';
          use = ['guard', t('pink.u.catch', 'Barrar'), true];
        }
      }
      // 4h) casa: portaria do prédio, escada, cama, chuveiro, pia, lixeira do prédio
      if (!info && Math.hypot(e.fp.x - APT_DOOR.x, e.fp.z - APT_DOOR.z) < 2.4 && ray.direction.z < -0.2 && !c) {
        info = { kind: 'homeEnter' };
        hint = t('pink.h.home', 'Minha casa (prédio)');
        hicon = 'house';
        use = ['stairs', t('pink.u.enter', 'Entrar'), true];
      }
      if (!info && this.home.inside(e.fp.x, e.fp.z)) {
        const sp = this.home.aim(ray, e.fp.x, e.fp.z);
        const h = this.s.home;
        if (sp === 'stairs' && !c) {
          info = { kind: 'homeExit' };
          hint = t('pink.h.stairs', 'Descer para a rua');
          hicon = 'stairs';
          use = ['stairs', t('pink.u.down', 'Descer'), true];
        } else if (sp === 'bed' && !c) {
          if (this.phase === 'summary' && !this.guest) {
            info = { kind: 'sleep' };
            hint = t('pink.h.sleep', 'Dormir (termina o dia)');
            hicon = 'zzz';
            use = ['zzz', t('pink.u.sleep', 'Dormir'), true];
          } else if (!h.bed) {
            info = { kind: 'makeBed' };
            hint = t('pink.h.makeBed', 'Arrumar a cama');
            hicon = 'bed';
            use = ['bed', t('pink.u.makeBed', 'Arrumar'), true];
          } else {
            hint = t('pink.h.bedLater', 'Dormir só depois de fechar a loja');
            hicon = 'bed';
          }
        } else if (sp === 'shower' && !c) {
          info = { kind: 'shower' };
          hint = t('pink.h.shower', 'Tomar banho');
          hicon = 'shower';
          use = ['shower', t('pink.u.shower', 'Banho'), true];
        } else if (sp === 'sink' && !c) {
          if (h.dishes > 0) {
            info = { kind: 'dishes' };
            hint = t('pink.h.dishes', 'Lavar a louça ({n})', { n: h.dishes });
            hicon = 'chores';
            use = ['chores', t('pink.u.wash', 'Lavar'), true];
          } else {
            hint = t('pink.h.dishesDone', 'Louça limpinha!');
            hicon = 'check';
          }
        } else if (sp === 'chute' && c?.kind === 'trash') {
          info = { kind: 'bin' };
          hint = t('pink.h.chute', 'Lixeira do prédio');
          hicon = 'bin';
          use = ['bin', t('pink.u.bin', 'Jogar fora'), true];
        }
      }
      // 4a) banco do outro lado da rua
      if (!info && Math.hypot(e.fp.x - BANK.x, e.fp.z - BANK.z) < 3.2 && ray.direction.z > 0.3) {
        info = { kind: 'bank' };
        hint = t('pink.h.bank', 'Banco Bloop');
        hicon = 'bank';
        use = ['bank', t('pink.u.bank', 'Banco'), true];
      }
      // 4b) plaquinha da porta: virar = abrir/fechar a loja
      if (!info && !c) {
        const sp = this.store.doorSignPos;
        const v = sp.clone().sub(ray.origin);
        const along = v.dot(ray.direction);
        if (along > 0.2 && along < 2.6 && v.lengthSq() - along * along < 0.3 * 0.3) {
          info = { kind: 'sign' };
          const open = this.phase === 'open';
          hint = open ? t('pink.h.signClose', 'Virar para FECHADO') : t('pink.h.signOpen', 'Virar para ABERTO');
          hicon = open ? 'closed' : 'open';
          use = [open ? 'closed' : 'open', t('pink.u.flip', 'Virar'), this.phase === 'prep' || this.phase === 'open'];
        }
      }
      // 5) caixa (atender) / provador / mover móvel
      if (!info) {
        const fb = this.aimFurn(R);
        if (fb) {
          const g = fb.def.group;
          if (g === 'checkout' && fb.sv.k !== 'selfcheck' && c?.data.bag === 'change') {
            info = { kind: 'putChange', f: fb };
            hint = t('pink.h.putChange', 'Guardar o troco na gaveta');
            hicon = 'coin';
            use = ['coin', t('pink.u.putChange', 'Guardar'), true];
          } else if (g === 'checkout' && fb.sv.k !== 'selfcheck' && !c) {
            const head = fb.queue[0];
            const waiting = head && head.st === 'queue' && head.w.arrived;
            const bagV = this.bagValue();
            if (!fb.queue.length && !this.ck && bagV >= (this.phase === 'open' || this.phase === 'closing' ? 30000 : 1000)) {
              // fechar o caixa: notas grandes vão num malote para o banco
              info = { kind: 'closeTill', f: fb };
              hint = t('pink.h.closeTill', 'Fechar o caixa: {v} no malote', { v: money(bagV / 100) });
              hicon = 'safe';
              use = ['safe', t('pink.u.closeTill', 'Fechar caixa'), true];
            } else if (fb.staff) {
              hint = t('pink.h.staffed', '{n} está no caixa', { n: fb.staff.name });
              hicon = 'register';
            } else if (waiting) {
              info = { kind: 'serve', f: fb };
              hint = t('pink.h.serve', 'Cliente esperando!');
              hicon = 'register';
              use = ['register', t('pink.u.serve', 'Atender'), true];
            } else {
              hint = t('pink.h.noCust', 'Nenhum cliente na fila');
              hicon = 'register';
            }
          } else if (g === 'office' && fb.sv.k === 'desk' && !c) {
            info = { kind: 'office', f: fb };
            hint = t('pink.h.office', 'Computador do escritório');
            hicon = 'office';
            use = ['office', t('pink.u.office', 'Finanças'), true];
          } else if (g === 'tester' && !c) {
            const hc = this.custs.find((x) => x.help && x.tester === fb && x.st === 'testing');
            if (hc) {
              info = { kind: 'help', f: fb, cu: hc };
              hint = t('pink.h.help', 'Cliente quer ajuda!');
              hicon = 'smile';
              use = ['smile', t('pink.u.help', 'Ajudar'), true];
            } else {
              info = { kind: 'tester', f: fb };
              hint = fb.def.name;
              hicon = fb.def.icon;
              use = [fb.sv.k === 'testNails' ? 'nails' : 'spray', t('pink.u.try', 'Provar'), true];
            }
          } else if (!c) {
            hint = fb.def.name;
            hicon = fb.def.icon;
            // mão vazia numa vaga com produto: tira tudo dali numa caixa
            const si = isDisplay(fb.sv.k) ? this.aimSlot(fb) : -1;
            const v = si >= 0 ? fb.sv.s[si] : null;
            if (v && v[1] > 0 && PROD[v[0]]) {
              info = { kind: 'unstock', f: fb, si };
              hint = `${PROD[v[0]].name} · ${v[1]}`;
              use = ['boxOpen', t('pink.u.take', 'Tirar'), true];
            }
          }
          if (!c && this.canMove(fb) && (this.phase !== 'open' || g !== 'shelf' || !info)) {
            info ??= { kind: 'move-ok', f: fb };
            if (info.kind !== 'move-ok') this.moveTarget = fb;
            act2 = ['sofa', t('pink.u.move', 'Mover')];
          }
        }
      }
      if (!info && c) {
        if ((c.kind === 'box' || c.kind === 'parcel') && !c.data.open) {
          info = { kind: 'open' };
          use = ['boxOpen', t('pink.u.open', 'Abrir'), true];
          hint = PROD[c.data.p as string]?.name ?? '';
          hicon = 'box';
        } else if (c.data.bag === 'cash') {
          hint = t('pink.h.toBank', 'Leve o malote ao banco (do outro lado da rua)');
          hicon = 'bank';
          use = ['bank', t('pink.u.bank', 'Banco'), false];
        } else if (c.data.bag === 'change') {
          hint = t('pink.h.toRegister', 'Leve o troco para o caixa');
          hicon = 'register';
          use = ['coin', t('pink.u.putChange', 'Guardar'), false];
        } else if (c.kind === 'trash') {
          hint = t('pink.h.toBin', 'Leve para a lixeira dos fundos');
          hicon = 'bin';
          use = ['bin', t('pink.u.bin', 'Jogar fora'), false];
        } else if (c.data.open) {
          const p = (c.data.n as number) > 0 ? PROD[c.data.p as string] : null;
          hint = p ? t('pink.h.aimShelf', 'Mire numa prateleira para repor') : t('pink.h.empty', 'Caixa vazia! Jogue na lixeira');
          hicon = p ? 'shelf' : 'bin';
          use = ['boxOpen', t('pink.u.stock', 'Repor'), false];
        }
      }
    }
    // caixa aberta com produto, longe da prateleira: dá para fechar de novo
    if (c && !act2[0] && !info && (c.kind === 'box' || c.kind === 'parcel') && c.data.open && (c.data.n as number) > 0) act2 = ['box', t('pink.u.close', 'Fechar')];
    if (e.unpacking) {
      hint = '';
      act2 = [null, ''];
    }
    this.aimInfo = info;
    if (info?.kind === 'move-ok') this.moveTarget = info.f ?? null;
    if (act2[0] === 'sofa' && info?.kind !== 'move-ok') {
      // mover com outra ação no botão grande
      const mt = this.moveTarget;
      if (mt) this.aimInfo = info;
    }
    this.hud.hint(hicon, hint);
    this.hud.use(use[0], use[1], use[2]);
    this.hud.act2(act2[0], act2[1]);
  }
  /** vaga com produto mais perto da mira (-1 = nenhuma) */
  /** unidades na vaga contando as que ainda estão voando para ela */
  private haveIn(f: Furn, si: number): number {
    const v = f.sv.s[si];
    let n = v ? v[1] : 0;
    for (const x of this.flies) if (x.f === f && x.si === si) n++;
    return n;
  }
  private pidIn(f: Furn, si: number): string | null {
    const v = f.sv.s[si];
    return v && v[1] > 0 ? v[0] : this.flies.find((x) => x.f === f && x.si === si)?.p.id ?? null;
  }
  /** cabe mais um deste produto nesta vaga? */
  private roomIn(f: Furn, si: number, p: Product): boolean {
    const id = this.pidIn(f, si);
    return accepts(p, f.sv.k) && (!id || id === p.id) && this.haveIn(f, si) < capOf(p.shape, f.sv.k);
  }
  /** vaga da mira: a do raio; se ela não serve, a mais perto do mesmo lado do móvel em que cabe */
  private aimVaga(ray: THREE.Ray, R: number, c: Loose): { f: Furn; si: number; d: number } | null {
    const p = (c.data.n as number) > 0 ? PROD[c.data.p as string] : null;
    const v = new THREE.Vector3();
    const fwd = new THREE.Vector3();
    let best: { f: Furn; si: number; d: number } | null = null;
    let bs = 1e9;
    for (const f of this.furn) {
      if (!f.slots.length || v.copy(f.g.position).sub(ray.origin).lengthSq() > 16) continue;
      const on = f === this.aimFurn(R, ray);
      for (const sl of f.slots) {
        // só as vagas viradas para você
        fwd.set(Math.sin(sl.yaw), 0, Math.cos(sl.yaw));
        v.copy(sl.pos).setY(sl.pos.y + 0.1).sub(ray.origin);
        if (f.sv.k !== 'tableRound' && fwd.dot(v) > 0.15) continue;
        const along = v.dot(ray.direction);
        if (along < 0.2 || along > R) continue;
        const perp = Math.sqrt(Math.max(0, v.lengthSq() - along * along));
        const room = !p || this.roomIn(f, sl.i, p);
        if (perp > (on ? (room ? 0.55 : 0.17) : 0.2)) continue;
        const sc = perp + (room ? 0 : 0.12) + along * 0.05;
        if (sc < bs) {
          bs = sc;
          best = { f, si: sl.i, d: along };
        }
      }
    }
    return best;
  }
  /** contornos e fantasmas da prateleira enquanto há uma caixa aberta na mão */
  private syncVagas(): void {
    const a = this.aimInfo;
    const c = this.e.carry;
    const p = c?.data.open && (c.data.n as number) > 0 ? PROD[c.data.p as string] : null;
    const f = p && !this.build ? (a?.f && (a.kind === 'stock' || a.kind === 'take') ? a.f : this.aimFurn(3)) : null;
    if (!p || !f || !f.slots.length || !accepts(p, f.sv.k)) return this.vagas.hide();
    const cap = capOf(p.shape, f.sv.k);
    const si = a?.f === f && a.kind === 'stock' ? (a.si ?? -1) : -1;
    const eye = this.e.ray.origin;
    const list: Vaga[] = [];
    let key = `${f.sv.id}|${p.id}|${si}|${f.sv.x}|${f.sv.z}|${f.sv.r}`;
    const pile = f.sv.k === 'crate' || f.sv.k === 'bakery';
    const wd = pile ? 0.4 : f.sv.k === 'fridge' || f.sv.k === 'freezer' || f.sv.k === 'butcher' ? 0.33 : f.sv.k === 'tableRound' ? 0.26 : SLOT_W - 0.012;
    for (const sl of f.slots) {
      if (f.sv.k !== 'tableRound' && (eye.x - sl.pos.x) * Math.sin(sl.yaw) + (eye.z - sl.pos.z) * Math.cos(sl.yaw) < -0.15) continue;
      const id = this.pidIn(f, sl.i);
      const n = this.haveIn(f, sl.i);
      const st = id && id !== p.id ? 'other' : n >= cap ? 'full' : id ? 'same' : 'free';
      key += `|${sl.i}${st}${sl.i === si ? n : ''}`;
      list.push({ pos: sl.pos, yaw: sl.yaw, w: wd, d: pile || f.sv.k === 'tableRound' ? 0.3 : 0.34, st, aim: sl.i === si });
    }
    const items = si >= 0 ? this.itemsAt(f, si, p, cap).slice(this.haveIn(f, si)) : [];
    this.vagas.show(key, p, list, items, this.e.time);
  }
  private itemsAt(f: Furn, si: number, p: Product, n: number): PlacedItem[] {
    const sl = f.slots[si];
    return slotItems(f.sv.k, { x: sl.pos.x, y: sl.pos.y, z: sl.pos.z, face: 1, yaw: sl.yaw }, p, n);
  }
  private aimSlot(f: Furn): number {
    const { origin: o, direction: d } = this.e.ray;
    let best = -1;
    let bd = 0.24 * 0.24;
    const v = new THREE.Vector3();
    for (const sl of f.slots) {
      if (!f.sv.s[sl.i]) continue;
      v.copy(sl.pos).setY(sl.pos.y + 0.1).sub(o);
      const along = v.dot(d);
      const p2 = v.lengthSq() - along * along;
      if (along > 0.1 && p2 < bd) {
        bd = p2;
        best = sl.i;
      }
    }
    return best;
  }
  /** esvazia a vaga numa caixa aberta que já vai para a mão */
  private unstock(f: Furn, si: number): void {
    const v = f.sv.s[si];
    if (!v || this.e.carry) return;
    f.sv.s[si] = null;
    this.fieldDirty = true;
    this.e.pickUp(this.e.spawnBox(v[0], v[1], this.e.fp.x, 1, this.e.fp.z, { open: true }));
    sfx.play('pick');
  }
  private moveTarget: Furn | null = null;
  private nearDirt(x: number, z: number): { x: number; z: number } | null {
    for (const d of this.e.dirt) if (Math.hypot(d.x - x, d.z - z) < d.r * 0.8 + 0.3) return d;
    return null;
  }
  private aimFurn(R: number, ray = this.e.ray): Furn | null {
    const b3 = new THREE.Box3();
    const hit = new THREE.Vector3();
    let best: Furn | null = null;
    let bd = R;
    // convidado não muda a lixeira do dono da loja
    for (const f of this.guest ? this.furn : [...this.furn, this.binF]) {
      if (!f.g.visible) continue;
      b3.min.set(f.box.x0, 0, f.box.z0);
      b3.max.set(f.box.x1, Math.max(0.3, f.def.h), f.box.z1);
      const r = ray.intersectBox(b3, hit);
      if (!r) continue;
      const d = hit.distanceTo(ray.origin);
      if (d < bd) {
        bd = d;
        best = f;
      }
    }
    return best;
  }

  /* =============================== loja aberta / dia =============================== */
  private toggleOpen(): void {
    if (this.phase === 'summary') return;
    if (this.guest) {
      if (this.phase === 'prep' && !this.furn.some((f) => f.def.group === 'checkout')) {
        sfx.play('wrong');
        this.hud.banner('register', t('pink.needCheckout', 'Compre um caixa antes de abrir!'), 2000);
        return;
      }
      this.ask('open', [], 0);
      sfx.play('door');
      return;
    }
    if (this.phase === 'prep') {
      if (!this.furn.some((f) => f.def.group === 'checkout')) {
        sfx.play('wrong');
        this.hud.banner('register', t('pink.needCheckout', 'Compre um caixa antes de abrir!'), 2000);
        this.openTablet('furn');
        return;
      }
      this.phase = 'open';
      if (!this.guest) {
        this.sec.rollDay();
        this.power.rollDay();
      }
      sfx.play('door');
      music.setState('calm');
      this.hud.banner('open', t('pink.opened', 'Loja aberta!'), 1600);
      this.spawnT = 2;
      if (this.s.tut === 5) this.setTut(6);
    } else if (this.phase === 'open') {
      this.phase = 'closing';
      this.hud.banner('closed', t('pink.closing', 'Fechando... atenda quem ficou.'), 1800);
    }
    this.updateHudStatic();
  }
  private skyAt(h: number): void {
    const e = this.e;
    // o céu do gfx anda com o relógio da loja (às 20h já é noite de lua)
    e.env.setTime(h, 0.4);
    const w = ((this.s.day * 7) % 10) / 10;
    e.env.setWeather({ cover: 0.25 + w * 0.4, density: 0.9 + w * 0.3, haze: 1.4 }, 3);
    this.store.setNight(e.env.sky.light.night);
    const lv = this.s.renov.light;
    const gro = this.s.kind === 'grocery';
    const o = e.room;
    const inside = (e.fp.z < -0.15 && e.fp.z > -16.2 && Math.abs(e.fp.x) < 9.2) || this.home.inside(e.fp.x, e.fp.z);
    o.k = inside ? 1 : 0;
    // perfumaria: luz quente; mercado: luz mais branca e fria
    o.color.set(lv === 0 ? '#ffe0b0' : gro ? '#f2f7ff' : lv === 1 ? '#fff3ea' : '#ffe9d4');
    o.ground.set(gro ? '#cfd3d2' : '#e2ccc4');
    o.hemi = 0.72 + lv * 0.16;
    o.lamp = 0.7 + lv * 0.14;
    o.power = this.power.on ? 1 : 0.26;
    e.r.toneMappingExposure = this.power.on ? 0.95 : 0.7;
  }
  private closeT = 0;
  private dayTick(dt: number): void {
    if (this.phase === 'open') {
      const was = this.hour;
      this.hour += (dt / DAY_LEN) * (CLOSE_H - OPEN_H);
      if (was < CLOSE_H && this.hour >= CLOSE_H) {
        // pode ficar aberto até tarde (mais vendas, mais risco de assalto)
        this.hud.banner('moon', t('pink.lateClose2', 'Hora de fechar! Vire a plaquinha (aberto até tarde é arriscado)'), 3000);
        if (!this.guest && this.sec.robAt < 0 && Math.random() < robberyRisk(drawerTotal(this.s.till), this.s.day, this.s.sec, this.sec.guards, 1)) this.sec.robAt = CLOSE_H + 0.5 + Math.random() * 2;
      }
      if (this.hour >= LATE_H) {
        this.hour = LATE_H;
        this.phase = 'closing';
        this.updateHudStatic();
      }
      // clientes
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        const beauty = this.scores.beauty;
        const base = 16 - this.s.rep * 0.06 - beauty * 0.05 - Math.min(20, this.s.lvl) * 0.2;
        const s = seasonAt(this.s.day);
        this.spawnT = Math.max(3.2, base) * (s?.all ? 0.6 : s ? 0.8 : 1) * (0.7 + Math.random() * 0.6) * (this.hour >= CLOSE_H ? 2.2 : 1);
        const maxC = Math.min(4 + Math.min(10, Math.floor(this.s.lvl / 2)), 2 + Math.floor(salesArea(this.s.renov) / 9));
        if (this.custs.length < maxC) this.spawnCust();
      }
    } else if (this.phase === 'closing') {
      // ninguém prende o fim do dia: quem se perdeu no caminho sai de cena
      this.closeT += dt;
      if (this.closeT > 100) for (const c of this.custs) if (c !== this.ckCust && c.st !== 'paying' && c.st !== 'gone') c.ck ? this.custLeave(c, false) : (c.st = 'gone');
      if (!this.custs.length) this.endDay();
    } else this.closeT = 0;
    if (this.phase === 'open') this.closeT = 0;
    if (this.phase === 'prep') this.hour = OPEN_H;
  }
  private endDay(): void {
    this.phase = 'summary';
    const s = this.s;
    const wages = s.staff.reduce((a, m) => a + STAFF[m.k].wage, 0);
    const rent = rentOf(s.renov, s.lvl);
    const paidLoan = settleDay(s, wages + rent, this.day.rev);
    this.day.cost += wages + rent;
    const prof = this.day.rev - this.day.cost;
    s.hist.push({ d: s.day, rev: Math.round(this.day.rev), prof: Math.round(prof), cust: this.day.cust, happy: this.day.happy });
    if (s.hist.length > 60) s.hist.shift();
    // moedas do app: 1 a cada B$ 40 vendidos (mín. 5)
    const coins = Math.max(5, Math.round(this.day.rev / 40));
    this.lastCoins = coins;
    this.o.onCoins(coins);
    music.setState('victory', { bars: 4 });
    sfx.play('levelup');
    const goals = s.goals;
    const g = goals.map((x) => `<div class="pk-stat">${ic(x.done ? 'check' : 'goal', 26)}<span>${esc(this.goalText(x))}</span></div>`).join('');
    const d = this.hud.panel(`<h2>${ic('moon', 30)}${esc(t('pink.dayEnd', 'Fim do dia {n}', { n: s.day }))}</h2>
      <div class="pk-stats pk-sum">
        <div class="pk-stat">${ic('cash', 30)}<span>${esc(t('pink.sum.rev', 'Vendas'))}<b>${esc(money(this.day.rev))}</b></span></div>
        <div class="pk-stat">${ic('people', 30)}<span>${esc(t('pink.sum.cust', 'Clientes'))}<b>${this.day.cust} · ${ic('smile', 16)}${this.day.happy}</b></span></div>
        <div class="pk-stat">${ic('house', 30)}<span>${esc(t('pink.sum.rent', 'Aluguel + equipe'))}<b>−${esc(money(wages + rent))}</b></span></div>
        ${paidLoan || s.loan ? `<div class="pk-stat">${ic('bank', 30)}<span>${esc(t('pink.sum.loan', 'Banco (falta {v})', { v: money(s.loan ?? 0) }))}<b>−${esc(money(paidLoan))}</b></span></div>` : ''}
        <div class="pk-stat">${ic('card', 30)}<span>${esc(t('pink.sum.card', 'Cartão e Pix (conta)'))}<b>${esc(money(this.day.card))}</b></span></div>
        <div class="pk-stat">${ic('note', 30)}<span>${esc(t('pink.sum.cash', 'Dinheiro no caixa'))}<b style="color:${drawerTotal(s.till) > 80000 ? 'var(--ke8336f)' : 'inherit'}">${esc(money(drawerTotal(s.till) / 100))}</b></span></div>
        ${this.day.stolen || this.day.caught || this.day.robbed ? `<div class="pk-stat">${ic('thief', 30)}<span>${esc(t('pink.sum.sec', 'Furtos / barrados'))}<b>${this.day.stolen} / ${this.day.caught}${this.day.robbed ? ` · −${esc(money(this.day.robbed))}` : ''}</b></span></div>` : ''}
        <div class="pk-stat">${ic(prof >= 0 ? 'up' : 'sad', 30)}<span>${esc(t('pink.sum.profit', 'Lucro'))}<b style="color:${prof >= 0 ? '#2fa35a' : 'var(--ke8336f)'}">${esc(money(prof))}</b></span></div>
        <div class="pk-stat">${ic('coin', 30)}<span>${esc(t('pink.sum.coins', 'Moedas Bloop'))}<b>+${coins}</b></span></div>
        <div class="pk-stat">${ic('heart', 30)}<span>${esc(t('pink.t.rep', 'Reputação'))}<b>${Math.round(s.rep)}%</b></span></div>
      </div>
      <div class="pk-row"><button class="pk-b g" data-a="home">${ic('house', 26)}${esc(t('pink.goHome', 'Ir pra casa'))}</button><button class="pk-b w" data-a="next">${ic('zzz', 26)}${esc(t('pink.sleepNow', 'Dormir já'))}</button></div>
      <div class="pk-sec">${ic('goal', 22)}${esc(t('pink.goals', 'Metas'))}</div><div class="pk-stats pk-sum">${g}</div>`);
    d.querySelector('[data-a=next]')!.addEventListener('click', () => this.sleep());
    d.querySelector('[data-a=home]')!.addEventListener('click', () => {
      this.hud.closePanel();
      this.goHome(true);
    });
  }
  stinkSaid = false;
  /** sem banho o cheirinho cai (loja aberta); abaixo de 35 os clientes perto reclamam */
  private stinkTick(): void {
    const h = this.s.home;
    if (this.guest) return;
    if (this.phase === 'open' || this.phase === 'closing') h.fresh = Math.max(0, h.fresh - (0.25 * 100) / (DAY_LEN * 1.5));
    if (h.fresh >= 35) return;
    if (!this.stinkSaid) {
      this.stinkSaid = true;
      this.hud.banner('stink', t('pink.home.stinky', 'Eca! Você precisa de um banho (em casa).'), 2600);
    }
    const e = this.e;
    if (e.camv.mode !== 'fp' && Math.random() < 0.5) this.puff(e.fp.x + (Math.random() - 0.5) * 0.4, 1.6 + Math.random() * 0.4, e.fp.z + (Math.random() - 0.5) * 0.4, '#9ac84a', 1, 0.12);
    for (const c of this.custs) {
      if (c.said.has('stink') || Math.hypot(c.w.x - e.fp.x, c.w.z - e.fp.z) > 2.2) continue;
      this.say(c, 'stink', 'stink', t('pink.say.stink', 'Tá fedendo!'), 'bad', 2400);
      c.mood -= 10;
    }
  }
  private dishT = 0;
  /** vai para o apartamento (fade): sobe a escada e chega no corredor */
  goHome(night: boolean): void {
    if (this.e.carry && this.e.carry.kind !== 'trash') {
      this.hud.banner('drop', t('pink.handsFull', 'Solte o que está carregando primeiro'), 1500);
      return;
    }
    this.hud.fade(true);
    sfx.play('door');
    window.setTimeout(() => {
      if (this.destroyed) return;
      const a = this.home.arrive;
      this.e.fp.place(a.x, a.z);
      this.e.fpc.yaw = a.yaw;
      this.e.fpc.pitch = 0;
      this.hud.fade(false);
      if (night) this.hud.banner('zzz', t('pink.home.night', 'Hora de dormir: vá até a cama!'), 2600);
    }, 450);
  }
  /** desce a escada e sai na portaria (rua) */
  leaveHome(): void {
    this.hud.fade(true);
    sfx.play('door');
    window.setTimeout(() => {
      if (this.destroyed) return;
      this.e.fp.place(APT_DOOR.x, 0.9);
      this.e.fpc.yaw = Math.PI / 2;
      this.e.fpc.pitch = 0;
      this.hud.fade(false);
    }, 450);
  }
  /** dormir: termina o dia (só o dono do save) e acorda no quarto */
  sleep(): void {
    if (this.guest || this.phase !== 'summary') return;
    sfx.play('snore');
    this.nextDay(true);
  }
  private nextDay(wakeHome = false): void {
    const s = this.s;
    this.hud.closePanel();
    this.hud.fade(true);
    window.setTimeout(() => {
      if (this.destroyed) return;
      this.sec.overnight();
      s.day++;
      this.day = { rev: 0, cost: 0, cust: 0, happy: 0, sold: 0, cash: 0, card: 0, stolen: 0, caught: 0, robbed: 0 };
      this.phase = 'prep';
      this.hour = OPEN_H;
      this.combo = 0;
      this.hud.combo(0);
      this.newGoals();
      this.office.morningOrder();
      const nr = publishWeek(s.rev, s.day);
      if (nr) window.setTimeout(() => this.hud.banner('review', t('pink.rv.new', '{n} novas avaliações! Nota {r}', { n: nr, r: rating(s.rev).toFixed(1).replace('.', ',') }), 3200), 2600);
      // casa: louça do jantar, cama desarrumada, lixinho do dia
      const h = s.home;
      h.dishes = Math.min(4, h.dishes + 2);
      h.bed = false;
      if (!h.trash) {
        h.trash = true;
        const tl = this.e.spawnTrash(this.home.trashAt.x, this.home.trashAt.z);
        tl.data.home = true;
        this.trashL.push(tl);
      }
      this.home.sync(h);
      if (wakeHome) {
        const w = this.home.wake;
        this.e.fp.place(w.x, w.z);
        this.e.fpc.yaw = w.yaw;
        this.e.fpc.pitch = 0;
      }
      // pedido automático: repõe o que vendeu e acabou
      if (s.auto && s.lvl >= 22) {
        const cart: Record<string, number> = {};
        for (const f of this.furn) for (const v of f.sv.s) if (v && v[1] <= 2 && PROD[v[0]]) cart[v[0]] = 1;
        if (Object.keys(cart).length) this.order(cart);
      }
      // sujeira de um dia para o outro (pó)
      if (Math.random() < 0.5) this.e.addDirt(-2 + Math.random() * 4, -0.8, 'mud', 0.4);
      const ss = seasonAt(s.day);
      this.hud.banner(ss ? 'sparkle' : 'sun', ss ? ss.name : t('pink.dayN', 'Dia {n}', { n: s.day }), 2200);
      this.save();
      this.hud.fade(false);
      this.updateHudStatic();
      this.refreshGoals(true);
    }, 650);
  }

  /* =============================== metas =============================== */
  private newGoals(): void {
    const s = this.s;
    const lv = s.lvl;
    const R = () => Math.random();
    const cats = CATS.filter((c) => lv >= c.lvl && (c.price === 0 || s.lic.includes(c.id)));
    const pool: Goal[] = [
      { k: 'serve', n: 4 + Math.floor(lv * 0.8 + R() * 3), have: 0, xp: 30 + lv * 5, cash: 60 + lv * 10 },
      { k: 'earn', n: Math.round((150 + lv * 60) / 10) * 10, have: 0, xp: 40 + lv * 6, cash: 80 + lv * 12 },
      { k: 'clean', n: 80, have: 0, xp: 25 + lv * 4, cash: 50 + lv * 8 },
      { k: 'combo', n: 3 + Math.min(6, Math.floor(lv / 4)), have: 0, xp: 35 + lv * 5, cash: 70 + lv * 10 },
    ];
    if (cats.length) {
      const c = cats[Math.floor(R() * cats.length)];
      pool.push({ k: 'cat', n: 3 + Math.floor(lv * 0.4), have: 0, cat: c.id, xp: 30 + lv * 5, cash: 60 + lv * 10 });
    }
    if (this.furn.some((f) => f.def.group === 'tester')) pool.push({ k: 'tester', n: 3 + Math.floor(lv / 5), have: 0, xp: 30 + lv * 4, cash: 50 + lv * 8 });
    pool.sort(() => R() - 0.5);
    s.goals = pool.slice(0, 3);
  }
  private goalText(g: Goal): string {
    switch (g.k) {
      case 'serve':
        return t('pink.g.serve', 'Atender {n} clientes', { n: g.n }) + ` (${Math.min(g.have, g.n)}/${g.n})`;
      case 'earn':
        return t('pink.g.earn', 'Vender {n}', { n: money(g.n) }) + ` (${Math.round(Math.min(g.have, g.n))})`;
      case 'clean':
        return t('pink.g.clean', 'Fechar com a loja {n}% limpa', { n: g.n });
      case 'combo':
        return t('pink.g.combo', 'Fazer combo ×{n}', { n: g.n });
      case 'cat':
        return t('pink.g.cat', 'Vender {n} de {c}', { n: g.n, c: CAT[g.cat as CatId]?.name ?? '' }) + ` (${Math.min(g.have, g.n)}/${g.n})`;
      case 'tester':
        return t('pink.g.tester', '{n} clientes usarem os provadores', { n: g.n }) + ` (${Math.min(g.have, g.n)}/${g.n})`;
      default:
        return '';
    }
  }
  goalProgress(k: Goal['k'], add: number, cat?: string): void {
    for (const g of this.s.goals) {
      if (g.done || g.k !== k || (g.cat && g.cat !== cat)) continue;
      if (k === 'combo') g.have = Math.max(g.have, add);
      else g.have += add;
      if (g.have >= g.n) {
        g.done = true;
        this.s.money += g.cash;
        this.addXp(g.xp);
        sfx.play('goal');
        this.hud.banner('goal', t('pink.goalDone', 'Meta cumprida! +{c}', { c: money(g.cash) }), 2200);
        this.hud.flash();
      }
    }
    this.refreshGoals(false);
  }
  private tutText(): [string, string] | null {
    if (this.loanWas) return ['bank', t('pink.loan.hint', 'Sem dinheiro? O banco empresta: abra o tablet')];
    switch (this.s.tut) {
      case 0:
        return ['door', t('pink.tut.0', 'Entre na sua loja!')];
      case 1:
        return ['tablet', t('pink.tut.1', 'Abra o tablet (botão no topo)')];
      case 2:
        return ['sofa', t('pink.tut.2', 'Compre uma prateleira e um caixa no tablet')];
      case 3:
        return ['cart', t('pink.tut.3', 'Peça produtos no tablet (Pedidos)')];
      case 4:
        return ['box', floorBounds(this.s.renov).stock ? t('pink.tut.4', 'Pegue a caixa nos fundos, abra e reponha a prateleira') : t('pink.tut.4f', 'Pegue a caixa na calçada, abra e reponha a prateleira')];
      case 5:
        return ['open', t('pink.tut.5', 'Toque em ABRIR a loja!')];
      default:
        return null;
    }
  }
  private setTut(n: number): void {
    if (n <= this.s.tut) return;
    this.s.tut = n;
    sfx.play('goal');
    this.refreshGoals(true);
  }
  private refreshGoals(show: boolean): void {
    const tut = this.tutText();
    let html = '';
    if (tut) html += `<div class="row tut">${ic(tut[0], 22)}<span>${esc(tut[1])}</span></div>`;
    else
      for (const g of this.s.goals) {
        const pct = g.k === 'clean' ? '' : `${Math.min(100, Math.round((g.have / g.n) * 100))}%`;
        html += `<div class="row${g.done ? ' done' : ''}">${ic(g.done ? 'check' : g.k === 'cat' ? CAT[g.cat as CatId]?.icon ?? 'goal' : g.k === 'serve' ? 'people' : g.k === 'earn' ? 'cash' : g.k === 'clean' ? 'mop' : g.k === 'combo' ? 'combo' : 'sparkle', 20)}<span>${esc(this.goalText(g))}</span><b>${pct}</b></div>`;
      }
    this.hud.goals(html, show || !!tut);
  }

  /* =============================== XP / nível =============================== */
  addXp(n: number): void {
    const s = this.s;
    s.xp += n;
    while (s.lvl < 100 && s.xp >= xpNeed(s.lvl)) {
      s.xp -= xpNeed(s.lvl);
      s.lvl++;
      this.levelUp(s.lvl);
    }
    this.updateHudStatic();
  }
  private levelUp(lv: number): void {
    sfx.play('levelup');
    this.hud.flash();
    const news: string[] = [];
    for (const k of Object.keys(FURN) as FurnKind[]) if (FURN[k].lvl === lv) news.push(ic(FURN[k].icon, 30));
    for (const k of Object.keys(STAFF) as StaffKind[]) if (STAFF[k].lvl === lv) news.push(ic(STAFF[k].icon, 30));
    for (const c of CATS) if (c.lvl === lv && c.price) news.push(ic(c.icon, 30));
    const d = this.hud.panel(`<h2>${ic('star', 34)}${esc(t('pink.levelUp', 'Nível {n}!', { n: lv }))}</h2>${news.length ? `<div>${esc(t('pink.unlocked', 'Liberado:'))}</div><div class="pk-row">${news.join('')}</div>` : ''}<div class="pk-row"><button class="pk-b g">${ic('check', 24)}${esc(t('pink.ok', 'Oba!'))}</button></div>`);
    confetti(d);
    d.querySelector('button')!.addEventListener('click', () => this.hud.closePanel());
    window.setTimeout(() => d.isConnected && this.hud.overlay === d && this.hud.closePanel(), 5000);
  }

  /* =============================== clientes =============================== */
  private spawnCust(): void {
    const side = Math.random() < 0.5 ? -1 : 1;
    // no Mercadinho ninguém vem de rosa: as roupas puxam para verde, azul e amarelo
    const cols = this.s.kind === 'grocery' ? ['#e8604a', '#5f8fd0', '#8fdcff', '#ffd34a', '#9fe6c8', '#ffb27a', '#6aa84f', '#4f6fa8', '#7fd1c7', '#e8b46a'] : ['#ff8cc0', '#c3a6ff', '#8fdcff', '#ffd34a', '#9fe6c8', '#ffb27a', '#ff6b8f', '#b48cff', '#7fd1c7', '#f7c1a8'];
    const pri = cols[Math.floor(Math.random() * cols.length)];
    const sec = cols[Math.floor(Math.random() * cols.length)];
    const heads = ['h_none', 'h_bow', 'h_flower', 'h_crown', 'h_cap', 'h_bunny'];
    const thief = Math.random() < this.sec.thiefChance();
    // ladrão: sorrisinho de canto e olhar desconfiado (dá para reparar!)
    const spec = npcSpec(pri, sec, thief ? { head: 'h_beanie' as never, mouth: 'mo_grin' as never, eyes: 'e_sleepy' as never } : { head: heads[Math.floor(Math.random() * heads.length)] as never });
    const w = new Walker(spec, side * 10, 2.4 + Math.random() * 1.2, 0.36);
    w.look = `${pri}|${sec}|${(spec.avatar as { parts: { head: string } }).parts.head}`;
    w.speed = 1.1 + Math.random() * 0.4;
    this.e.scene.add(w.char.root);
    // desejos: produtos liberados (alguns que a loja não tem — "cadê?")
    const avail = PRODUCTS.filter((p) => unlocked(p, this.s.lvl, this.s.lic));
    const weights = avail.map((p) => demand(p, this.s.day));
    const stocked = new Set<string>();
    for (const f of this.furn) for (const v of f.sv.s) if (v && v[1] > 0) stocked.add(v[0]);
    const nw = 1 + (Math.random() < 0.45 ? 1 : 0) + (Math.random() < 0.15 ? 1 : 0);
    const wants: Product[] = [];
    for (let i = 0; i < nw; i++) {
      // 75%: algo que a loja vende (se tiver), 25%: qualquer coisa liberada
      let p: Product | null = null;
      if (stocked.size && Math.random() < 0.75) {
        const list = avail.filter((x) => stocked.has(x.id));
        p = pickW(list, list.map((x) => demand(x, this.s.day)));
      } else p = pickW(avail, weights);
      if (p && !wants.includes(p)) wants.push(p);
    }
    const c: Cust = { id: this.nextCust++, w, st: 'walkIn', wants, basket: [], mood: 60, patience: 55 + Math.random() * 20, t: 0, target: null, tester: null, ck: null, tried: false, said: new Set(), pay: payKind(), exitX: -side * 11, thief };
    w.go(this.nav, 0.3 * side, 1.3);
    this.custs.push(c);
  }
  say(c: Cust | Staff, key: string, icon: string, txt: string, kind: '' | 'good' | 'bad' = '', ms = 2600): void {
    const id = 'id' in c ? 'c' + c.id : 's' + c.i;
    if ('said' in c) {
      if (c.said.has(key)) return;
      c.said.add(key);
    }
    this.hud.bubble(id, icon, txt, kind, ms);
  }
  findProduct(p: Product, near: Walker): { f: Furn; si: number } | null {
    let best: { f: Furn; si: number } | null = null;
    let bd = 1e9;
    for (const f of this.furn)
      for (const sl of f.slots) {
        const v = f.sv.s[sl.i];
        if (!v || v[0] !== p.id || v[1] <= 0) continue;
        const d = Math.hypot(sl.pos.x - near.x, sl.pos.z - near.z);
        if (d < bd) {
          bd = d;
          best = { f, si: sl.i };
        }
      }
    return best;
  }
  approach(f: Furn, si: number): [number, number] {
    const sl = f.slots[si];
    const off = f.sv.k === 'tableRound' ? 0.75 : f.sv.k === 'table' ? 0.65 : 0.6;
    return [sl.pos.x + Math.sin(sl.yaw) * off, sl.pos.z + Math.cos(sl.yaw) * off];
  }
  frontOf(f: Furn, d: number): [number, number] {
    const yaw = (f.sv.r * Math.PI) / 2;
    return [f.sv.x + Math.sin(yaw) * d, f.sv.z + Math.cos(yaw) * d];
  }
  private testerFor(cat: CatId): FurnKind | null {
    if (cat === 'perfume' || cat === 'splash') return 'testPerfume';
    if (cat === 'lips' || cat === 'face' || cat === 'skin') return 'testMakeup';
    if (cat === 'nails') return 'testNails';
    return null;
  }
  /** cliente pega um frasco (o segundo é o que veio buscar) e borrifa */
  private tryBottle(c: Cust, f: Furn, n: number): void {
    const like = c.wants[0];
    if (f.sv.k !== 'testPerfume') {
      if (like) this.vivos.hold(c.w, like, 1.8);
      return this.sprayFx(f, c.w, like?.color);
    }
    const all = PRODUCTS.filter((p) => p.cat === 'perfume' && p !== like);
    const p = n && like ? like : all[Math.floor(Math.random() * all.length)];
    this.vivos.hold(c.w, p, 1.3);
    this.sprayFx(f, c.w, FAMS[famOf(p)].c);
  }
  private custUpdate(c: Cust, dt: number): void {
    const w = c.w;
    c.t += dt;
    if (c.thief && this.sec.update(c, dt)) return;
    const nav = this.nav;
    switch (c.st) {
      case 'walkIn':
        if (w.arrived) {
          if (this.phase !== 'open') return this.custLeave(c, false);
          c.st = 'enter';
          w.go(nav, (Math.random() - 0.5) * 1.2, -1.6);
          sfx.play('door', { db: -6 });
        }
        break;
      case 'enter':
        if (w.arrived) {
          // primeira impressão
          const b = this.scores.beauty;
          const cl = this.scores.clean;
          c.mood += (b - 50) * 0.35 + (cl - 60) * 0.3;
          if (cl < 40) this.say(c, 'dirty', 'dirty', t('pink.say.dirty', 'Loja suja!'), 'bad');
          else if (b > 68) this.say(c, 'pretty', 'love', t('pink.say.pretty', 'Que loja linda!'), 'good');
          else if (b < 30) this.say(c, 'ugly', 'sad', t('pink.say.ugly', 'Que loja feia...'), 'bad');
          c.st = 'shop';
          c.t = 0;
        }
        break;
      case 'shop': {
        const p = c.wants[0];
        if (!p) {
          // terminou: vai ao caixa (ou embora)
          if (!c.basket.length) {
            c.mood -= 8;
            this.say(c, 'nothing', 'sad', t('pink.say.nothing', 'Não achei nada...'), 'bad');
            return this.custLeave(c, true);
          }
          return this.goQueue(c);
        }
        const tg = this.findProduct(p, w);
        if (!tg) {
          c.wants.shift();
          c.mood -= 12;
          this.say(c, 'miss' + p.id, 'question', t('pink.say.where', 'Cadê o {p}?', { p: p.name }), 'bad', 3200);
          w.wait = 1.2;
          return;
        }
        // provador antes (se tiver um da categoria)
        const tk = this.testerFor(p.cat);
        const tf = tk && !c.tried ? this.furn.find((f) => f.sv.k === tk) : null;
        if (tf && Math.random() < 0.65) {
          c.tried = true;
          c.tester = tf;
          const [x, z] = this.frontOf(tf, 0.75);
          w.go(nav, x, z);
          c.st = 'tester';
          return;
        }
        c.target = tg;
        const [x, z] = this.approach(tg.f, tg.si);
        w.go(nav, x, z);
        c.st = 'look';
        c.t = 0;
        break;
      }
      case 'tester':
        if (w.arrived) {
          const f = c.tester!;
          w.face(f.sv.x, f.sv.z);
          c.st = 'testing';
          c.t = 0;
          w.act = 0;
          this.goalProgress('tester', 1);
          // com o dono por perto, às vezes pede ajuda (minigame); senão prova sozinha
          const near = Math.hypot(this.e.fp.x - w.x, this.e.fp.z - w.z) < 9;
          if ((f.sv.k === 'testPerfume' || f.sv.k === 'testNails') && near && Math.random() < 0.55 && !this.guest) {
            c.help = { fam: Math.floor(Math.random() * FAMS.length), color: NAIL_COLS[Math.floor(Math.random() * 6)] };
            this.say(c, 'help', f.sv.k === 'testPerfume' ? FAMS[c.help.fam].icon : 'nails', t('pink.say.help', 'Me ajuda?'), '', 6000);
          } else {
            sfx.play('spray', { db: -4 });
            this.tryBottle(c, f, 0);
            c.mood += 10;
            if (f.sv.k === 'testPerfume') this.say(c, 'test1', 'sad', t('pink.say.notThis', 'Hmm, esse não...'), 'bad', 1300);
            else this.say(c, 'test', 'sparkle', f.sv.k === 'testNails' ? t('pink.say.nails', 'Amei essa cor!') : t('pink.say.makeup', 'Ficou lindo em mim!'), 'good');
          }
        }
        break;
      case 'testing': {
        const f = c.tester;
        if (c.help) {
          // esperando o dono ajudar (até 12 s)
          w.act = -1;
          if (c.t > 12) {
            c.help = null;
            c.mood -= 4;
            this.say(c, 'noHelp', 'clock', '', 'bad', 1500);
            c.st = 'shop';
          }
          break;
        }
        w.act = c.t < 1.2 ? (c.t * 0.8) % 1 : -1;
        if (f?.sv.k === 'testPerfume' && c.t > 1.4 && !c.said.has('test2')) {
          // borrifa o segundo: esse sim!
          sfx.play('spray', { db: -4 });
          this.tryBottle(c, f, 1);
          this.say(c, 'test2', 'love', t('pink.say.smell', 'Que cheiro bom!'), 'good', 1600);
          c.mood += 6;
        }
        if (c.t > (f?.sv.k === 'testPerfume' ? 3 : 2.2)) {
          w.act = -1;
          c.st = 'shop';
        }
        break;
      }
      case 'look': {
        if (!c.target) {
          c.st = 'shop';
          break;
        }
        if (!w.arrived) {
          if (c.t > 25) {
            c.st = 'shop';
            c.t = 0;
          }
          break;
        }
        const { f, si } = c.target;
        const sl = f.slots[si];
        w.face(sl.pos.x, sl.pos.z);
        this.vivos.use(f, 0.9);
        if (c.t < 1.0) break;
        const p = c.wants.shift()!;
        const v = f.sv.s[si];
        c.target = null;
        if (!v || v[0] !== p.id || v[1] <= 0) {
          c.wants.unshift(p);
          c.st = 'shop';
          break;
        }
        const pf = this.price(p) / p.mkt;
        let prob = 1.18 - Math.max(0, pf - 1) * 2.2 + (c.tried ? 0.15 : 0) + (c.mood - 60) * 0.004;
        if (pf < 0.95) prob += 0.15;
        if (pf > 1.32) {
          this.say(c, 'exp' + p.id, 'expensive', t('pink.say.expensive', 'Muito caro!'), 'bad');
          c.mood -= 8;
          prob = Math.min(prob, 0.12);
        }
        if (c.thief && !c.loot) {
          // ladrão: pega, esconde e vai embora sem pagar
          v[1]--;
          if (v[1] <= 0) f.sv.s[si] = null;
          this.fieldDirty = true;
          this.sec.startSneak(c, p);
          return;
        }
        if (Math.random() < prob) {
          v[1]--;
          if (v[1] <= 0) f.sv.s[si] = null;
          this.fieldDirty = true;
          c.basket.push(p);
          w.act = 0.6;
          window.setTimeout(() => (w.act = -1), 350);
          if (pf < 0.9 && Math.random() < 0.4) this.say(c, 'cheap', 'love', t('pink.say.cheap', 'Que barato!'), 'good');
        }
        c.st = 'shop';
        c.t = 0;
        break;
      }
      case 'toQueue':
      case 'queue': {
        const ck = c.ck;
        if (!ck || !this.furn.includes(ck)) return this.goQueue(c);
        const qi = ck.queue.indexOf(c);
        // posição na fila
        const [x, z] = this.queueSpot(ck, qi);
        const lastT = w.path[w.path.length - 1];
        if (!lastT || Math.hypot(lastT.x - x, lastT.y - z) > 0.3) {
          if (w.arrived && Math.hypot(w.x - x, w.z - z) > 0.3) w.go(nav, x, z);
        }
        if (w.arrived) {
          c.st = 'queue';
          w.face(ck.sv.x, ck.sv.z);
          c.patience -= dt * (qi === 0 ? 0.7 : 1);
          if (c.patience < 18) this.say(c, 'slow', 'clock', t('pink.say.slow', 'Tá demorando...'), 'bad');
          if (c.patience <= 0) {
            c.mood -= 30;
            this.say(c, 'gave', 'sad', t('pink.say.gaveUp', 'Desisti!'), 'bad', 3000);
            this.returnBasket(c);
            return this.custLeave(c, true);
          }
          // atendimento automático (funcionária ou autoatendimento)
          if (qi === 0 && (ck.staff || ck.sv.k === 'selfcheck') && ck.staff?.st !== 'away') {
            if (ck.staff && Math.hypot(ck.staff.w.x - this.cashierSpot(ck)[0], ck.staff.w.z - this.cashierSpot(ck)[1]) > 0.5) break;
            ck.busy += dt;
            const per = ck.sv.k === 'selfcheck' ? 1.6 : ck.sv.k === 'checkout2' ? 0.8 : 1.3;
            if (ck.busy > 1.5 + c.basket.length * per) {
              ck.busy = 0;
              sfx.play('beep');
              this.autoPay(c, ck);
            }
          }
        }
        break;
      }
      case 'paying':
        break;
      case 'leave':
        if (w.arrived) {
          if (c.t < 100 && w.z > 1) {
            // na calçada: anda até a esquina
            c.t = 100;
            w.go(nav, c.exitX, 2.6 + Math.random());
          } else if (c.t >= 100) {
            c.st = 'gone';
          }
        }
        break;
    }
  }
  /** chão a que se chega a pé pela porta; refeito com a grade */
  private reachC: Uint8Array | null = null;
  private steps: FpBox[] = [];
  private floorAt(x: number, z: number): number {
    return this.steps.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) ? STEP_H : 0;
  }
  private lines = new Map<Furn, [number, number][]>();
  /** chão alcançável mais perto de um ponto (nunca do outro lado da parede) */
  private reachNear(x: number, z: number): [number, number] {
    const n = this.nav;
    const seen = (this.reachC ??= n.flood(0, 1.3, null));
    const i = n.ci(x);
    const j = n.cj(z);
    const at = (a: number, b: number): [number, number] => [n.x0 + (a + 0.5) * n.cell, n.z0 + (b + 0.5) * n.cell];
    const ok = (a: number, b: number) => n.free(a, b) && !!seen[b * n.nx + a];
    if (ok(i, j)) return [x, z];
    for (let R = 1; R < 14; R++) {
      let best: [number, number] | null = null;
      let bd = 1e9;
      for (let b = -R; b <= R; b++)
        for (let a = -R; a <= R; a++) {
          if (Math.max(Math.abs(a), Math.abs(b)) !== R || !ok(i + a, j + b)) continue;
          const p = at(i + a, j + b);
          const d = Math.hypot(p[0] - x, p[1] - z);
          if (d < bd) {
            bd = d;
            best = p;
          }
        }
      if (best) return best;
    }
    return [x, z];
  }
  /** a fila anda reta e dobra antes da parede ou do móvel; todos os lugares são alcançáveis */
  private queueLine(ck: Furn): [number, number][] {
    let l = this.lines.get(ck);
    if (l) return l;
    const n = this.nav;
    const yaw = (ck.sv.r * Math.PI) / 2;
    l = [this.reachNear(ck.sv.x + Math.sin(yaw) * 0.85, ck.sv.z + Math.cos(yaw) * 0.85)];
    const seen = this.reachC ?? n.flood(0, 1.3, null);
    let dir = yaw + 0.2;
    for (let i = 1; i < 8; i++) {
      const [px, pz] = l[i - 1];
      let next: [number, number] | null = null;
      for (const da of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.57, -1.57, 2.1, -2.1]) {
        const a = dir + da;
        const x = px + Math.sin(a) * 0.7;
        const z = pz + Math.cos(a) * 0.7;
        const free = [0.35, 0.7, 1].every((k) => {
          const u = n.ci(px + (x - px) * k);
          const v = n.cj(pz + (z - pz) * k);
          return n.free(u, v) && !!seen[v * n.nx + u];
        });
        if (!free || z > -0.4 || l.some((q) => Math.hypot(q[0] - x, q[1] - z) < 0.55)) continue;
        next = [x, z];
        dir = a;
        break;
      }
      if (!next) break;
      l.push(next);
    }
    this.lines.set(ck, l);
    return l;
  }
  private queueSpot(ck: Furn, i: number): [number, number] {
    const l = this.queueLine(ck);
    return l[Math.max(0, Math.min(i, l.length - 1))];
  }
  cashierSpot(ck: Furn): [number, number] {
    const [x, z] = this.frontOf(ck, -0.78);
    // caixa antigo colado na parede: fica no chão livre mais perto (nunca dentro nem atrás da parede)
    return this.nav.freeAt(x, z) ? [x, z] : this.reachNear(x, z);
  }
  /** ficou dentro de um móvel ou da parede? volta para o chão livre mais perto */
  private unstick(): void {
    const { x, z } = this.e.fp;
    if (this.navDirty || this.build || this.home.inside(x, z) || Math.abs(x) > 15.5 || z < -16.5 || z > 4) return;
    const e = 0.06;
    if (!this.e.boxes.some((b) => x > b.x0 + e && x < b.x1 - e && z > b.z0 + e && z < b.z1 - e)) return;
    const [i, j] = this.nav.nearestFree(x, z);
    this.e.fp.place(this.nav.x0 + (i + 0.5) * this.nav.cell, this.nav.z0 + (j + 0.5) * this.nav.cell);
  }
  private goQueue(c: Cust): void {
    const cks = this.furn.filter((f) => f.def.group === 'checkout');
    if (!cks.length) {
      this.say(c, 'nock', 'register', t('pink.say.noCheckout', 'Cadê o caixa?'), 'bad');
      this.returnBasket(c);
      return this.custLeave(c, true);
    }
    // menor fila (autoatendimento e caixas com gente andam mais rápido)
    cks.sort((a, b) => a.queue.length - (a.staff || a.sv.k === 'selfcheck' ? 0.5 : 0) - (b.queue.length - (b.staff || b.sv.k === 'selfcheck' ? 0.5 : 0)));
    const ck = cks[0];
    if (c.ck) c.ck.queue.splice(c.ck.queue.indexOf(c), 1);
    c.ck = ck;
    ck.queue.push(c);
    c.st = 'toQueue';
    const [x, z] = this.queueSpot(ck, ck.queue.length - 1);
    c.w.go(this.nav, x, z);
    if (ck.queue.length >= 4) this.say(c, 'line', 'queue', t('pink.say.line', 'Que fila!'), 'bad');
  }
  returnBasket(c: Cust): void {
    if (!c.basket.length) return;
    // devolução: os itens voltam numa caixinha perto do caixa
    const p = c.basket[0];
    const same = c.basket.filter((x) => x === p).length;
    const at = c.ck ? this.frontOf(c.ck, 1.4) : [c.w.x, c.w.z];
    this.e.spawnBox(p.id, same, at[0], 0.4, at[1], { open: true });
    c.basket = [];
  }
  custLeave(c: Cust, served: boolean): void {
    if (c.ck) {
      const i = c.ck.queue.indexOf(c);
      if (i >= 0) c.ck.queue.splice(i, 1);
      c.ck = null;
    }
    if (this.ckCust === c) this.ck?.cancel();
    if (served) {
      // às vezes deixa uma avaliação (sai na atualização da semana)
      if (Math.random() < 0.35 && !this.guest) this.s.rev.pend.push(makeReview(this.s.day, c.mood, c.said, c.w.look));
      this.day.cust++;
      this.s.totalCust++;
      if (c.mood >= 55) this.day.happy++;
      this.s.rep = Math.max(5, Math.min(100, this.s.rep * 0.94 + Math.max(0, Math.min(100, c.mood)) * 0.06));
    }
    c.st = 'leave';
    c.t = 0;
    c.w.go(this.nav, (Math.random() - 0.5) * 0.8, 1.4);
  }
  private pos: PosTela | null = null;
  /** câmera do atendimento: por cima do balcão, com a esteira, a registradora e o rosto do cliente */
  private deskView(ck: Furn, st: string): void {
    const m = ck.g.matrixWorld;
    const fb = floorBounds(this.s.renov);
    // a câmera recua até onde a parede de trás deixa
    const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(m);
    const cam = (x: number, y: number, z: number) => {
      const p = at(x, y, z);
      p.x = Math.max(fb.x0 + 0.12, Math.min(fb.x1 - 0.12, p.x));
      if (p.z < 0 && p.z > fb.zB - 0.3) p.z = Math.max(fb.zB + 0.12, p.z);
      return p;
    };
    const tall = this.e.camera.aspect < 1;
    // cliente do peito para cima e o balcão inteiro; com a gaveta aberta, ela fica acima do painel do dinheiro
    if (st === 'cash') this.e.view = tall ? { p: cam(-0.12, 2.3, -1.2), look: at(-0.12, 0.45, -0.1), fov: 82 } : { p: cam(-0.12, 2.22, -1.14), look: at(-0.12, 0.6, 0.02), fov: 59 };
    else this.e.view = tall ? { p: cam(-0.06, 2.1, -1.2), look: at(-0.06, 0.9, 0.35) } : { p: cam(-0.06, 1.98, -0.96), look: at(-0.06, 0.96, 0.53) };
  }
  private balcao: ClienteBalcao | null = null;
  private serve(ck: Furn): void {
    const c = ck.queue[0];
    if (!c || this.ck) return;
    // vai para trás do balcão
    const [sx, sz] = this.cashierSpot(ck);
    this.e.fp.place(sx, sz);
    this.e.fpc.lookAt(sx, 1.5, sz, ck.sv.x + Math.sin((ck.sv.r * Math.PI) / 2) * 1.2, 0.9, ck.sv.z + Math.cos((ck.sv.r * Math.PI) / 2) * 1.2);
    c.st = 'paying';
    this.ckCust = c;
    const list = c.basket.map((p) => ({ p, price: this.price(p) }));
    this.pos?.dispose();
    this.pos = new PosTela();
    this.pos.draw(list, 0);
    ck.g.add(this.pos.mesh);
    this.hud.desk(true);
    // de perto o cliente ganha rosto nítido e braços (o boneco da loja some enquanto isso)
    const NOTA: Record<number, string> = { 200: '#6aa6e4', 500: '#ab7fd6', 1000: '#e6807a', 2000: '#e6c042', 5000: '#ea9a42', 10000: '#36a6d6' };
    const face = (this.balcao = new ClienteBalcao(this.e.kit, c.w.spec, ck.def.d));
    ck.g.add(face.group);
    c.w.char.setVisible(false);
    const leave = () => {
      this.balcao = null;
      face.dispose();
      c.w.char.setVisible(true);
      this.e.view = null;
      this.hud.desk(false);
    };
    this.deskView(ck, 'scan');
    this.ck = new CheckoutUI(this.o.root, {
      onStage: (st, info) => {
        this.deskView(ck, st);
        if (st === 'cash') face.notes(this.e.kit, info.notes.filter((n) => n >= 200).map((n) => NOTA[n] ?? '#7cc45e'));
        face.give(st === 'cash' ? 'cash' : st === 'pix' ? 'pix' : info.old ? 'old' : 'card');
        // as notas vão para a gaveta; a mão volta para o balcão
        if (st === 'cash') window.setTimeout(() => this.balcao === face && face.give(null), 1500);
      },
      onGrab: (on) => (face.taken = on),
      onPaid: () => face.smile(),
      items: list,
      onScan: (n) => {
        window.setTimeout(() => this.pos?.draw(list, n), 170);
        this.vivos.scan(ck);
      },
      pay: c.pay,
      drawer: this.s.till,
      auto: ck.sv.k === 'checkout2',
      onDone: (r) => {
        this.ck = null;
        leave();
        this.pos?.dispose();
        this.pos = null;
        this.ckCust = null;
        this.finishSale(c, r);
      },
      onCancel: () => {
        this.ck = null;
        leave();
        this.pos?.dispose();
        this.pos = null;
        this.ckCust = null;
        if (c.st === 'paying') c.st = 'queue';
      },
    });
  }
  /** funcionária / autoatendimento: dinheiro entra na gaveta e o troco sai dela (sem troco → cartão) */
  private autoPay(c: Cust, ck: Furn): void {
    let pay = c.pay;
    if (ck.sv.k === 'selfcheck' && pay === 'cash') pay = Math.random() < 0.6 ? 'card' : 'pix';
    if (pay === 'cash') {
      const tot = Math.round(c.basket.reduce((a, p) => a + this.price(p), 0) * 100);
      const paid = customerNote(tot);
      const d = this.s.till;
      for (const n of paid) addTo(d, n);
      const ch = makeChange(d, paid.reduce((a, b) => a + b, 0) - tot);
      if (ch) for (const k of ch) d[k]--;
      else {
        for (const n of paid) d[n]--;
        pay = 'card';
        if (Math.random() < 0.5) this.say(c, 'nochg', 'card', t('pink.say.noChange', 'Sem troco? Passa no cartão!'));
      }
    }
    if (pay === 'cash') this.vivos.use(ck, 1.1);
    this.finishSale(c, { wrongChange: 0, secs: 6, pay });
  }
  private finishSale(c: Cust, r: CheckoutResult): void {
    let tot = 0;
    let cost = 0;
    c.bought = c.basket.length > 0;
    for (const p of c.basket) {
      const pr = this.price(p);
      tot += pr;
      cost += p.cost;
      this.s.sold[p.id] = (this.s.sold[p.id] ?? 0) + 1;
      this.goalProgress('cat', 1, p.cat);
      this.day.sold++;
    }
    c.mood += 10 - r.wrongChange * 8 - Math.max(0, r.secs - 20) * 0.5;
    const happy = c.mood >= 55;
    // combo: clientes felizes seguidos
    if (happy) {
      this.combo = this.comboT > 0 || this.combo === 0 ? this.combo + 1 : 1;
      this.comboT = 40;
    } else this.combo = 0;
    this.s.bestCombo = Math.max(this.s.bestCombo, this.combo);
    this.hud.combo(this.combo);
    if (this.combo >= 2) sfx.play('combo', { rate: 1 + Math.min(10, this.combo) * 0.04 });
    const mult = 1 + Math.min(1, Math.max(0, this.combo - 1) * 0.1);
    // cartão/Pix caem na conta; dinheiro vivo ficou na gaveta
    if (r.pay === 'cash') this.day.cash += tot;
    else {
      this.s.money += tot;
      this.day.card += tot;
    }
    this.day.rev += tot;
    this.updateHudStatic(true);
    const xp = Math.round(c.basket.reduce((a, p) => a + 1 + this.price(p) / 10, 0) * mult);
    this.addXp(xp);
    this.goalProgress('serve', 1);
    this.goalProgress('earn', tot);
    this.goalProgress('combo', this.combo);
    const sc = this.e.toScreen(c.w.x, 1.6, c.w.z);
    if (sc) this.hud.float(sc[0], sc[1], `+${esc(money(tot))}`);
    sfx.play('bag');
    if (happy) this.say(c, 'bye', c.mood > 85 ? 'love' : 'smile', c.mood > 85 ? t('pink.say.love', 'Amei! Volto amanhã!') : t('pink.say.thanks', 'Obrigada!'), 'good');
    else this.say(c, 'bye', 'sad', t('pink.say.meh', 'Hmm...'), 'bad');
    void cost;
    c.basket = [];
    this.custLeave(c, true);
  }

  /* =============================== equipe =============================== */
  spawnStaff(k: StaffKind, name: string, color: string): void {
    const d = STAFF[k];
    const spec = d.robot ? npcSpec('#c0c8d8', '#6a7a8a', { eyes: 'e_cute' as never }) : k === 'guard' ? guardSpec() : npcSpec(color, '#ffffff', { head: (k === 'finance' ? 'h_none' : k === 'stockMgr' ? 'h_cap' : 'h_bow') as never, face: (k === 'finance' ? 'f_glasses' : 'f_blush') as never });
    // chega pela calçada e entra pela porta
    const side = Math.random() < 0.5 ? -1 : 1;
    const w = new Walker(spec, side * (8 + Math.random() * 2), 2.6 + Math.random() * 0.8, 0.36);
    w.look = d.robot ? '#c0c8d8|#6a7a8a|r' : k === 'guard' ? '#2c3e6a|#1a2440|h_cap' : `${color}|#ffffff|h_bow`;
    w.speed = d.robot ? 1.9 : 1.45;
    this.e.scene.add(w.char.root);
    this.staff.push({ i: this.staff.length + 100, k, name, w, st: 'idle', t: 0, box: null, task: null, ck: null });
  }
  staffDropBox(st: Staff): void {
    if (!st.box) return;
    const l = st.box;
    st.box = null;
    l.mesh.removeFromParent();
    this.e.scene.add(l.mesh);
    l.body.position.set(st.w.x, 0.5, st.w.z);
    l.body.velocity.setZero();
    this.e.phys.world.addBody(l.body);
    this.e.phys.items.push(l);
  }
  spawnTrashAt(x: number, z: number): void {
    this.trashL.push(this.e.spawnTrash(x, z));
  }
  /** Mercadinho: no-break / gerador */
  buyPower(k: 'nb' | 'gen'): boolean {
    const d = k === 'nb' ? NOBREAK : GENERATOR;
    const pw = (this.s.pw ??= { nb: false, gen: false });
    if (pw[k] || this.s.lvl < d.lvl || this.guest || !this.pay(d.price)) return false;
    pw[k] = true;
    sfx.play('powerUp');
    this.hud.banner(k === 'nb' ? 'bolt' : 'generator', k === 'nb' ? t('pink.pw.nbOk', 'No-break instalado!') : t('pink.pw.genOk', 'Gerador instalado!'), 2200);
    this.save();
    return true;
  }
  /** canto dos fundos (estoque, ou o fundo da garagem) */
  backSpot(): [number, number] {
    const fb = floorBounds(this.s.renov);
    if (fb.stock) return [-1.5 + Math.random() * 3, -13.8];
    return [fb.x0 + 0.8 + Math.random() * 1.2, fb.zB + 0.9];
  }
  private staffUpdate(st: Staff, dt: number): void {
    const w = st.w;
    st.t += dt;
    const nav = this.nav;
    if (st.k === 'guard') return this.sec.guardUpdate(st, dt, this.staff.filter((x) => x.k === 'guard').indexOf(st));
    if (st.k === 'finance' || st.k === 'stockMgr') return this.office.staffUpdate(st, dt);
    if (st.k === 'cashier') {
      if (!st.ck || !this.furn.includes(st.ck)) {
        st.ck = this.furn.find((f) => (f.sv.k === 'checkout' || f.sv.k === 'checkout2') && !f.staff) ?? null;
        if (st.ck) {
          st.ck.staff = st;
          const [x, z] = this.cashierSpot(st.ck);
          w.go(nav, x, z);
        }
      } else if (w.arrived) {
        w.face(st.ck.sv.x, st.ck.sv.z);
        // o jogador está atendendo neste caixa? então espera
      }
      return;
    }
    if (st.k === 'cleaner' || st.k === 'robotClean') {
      if (st.st === 'idle' || (st.st === 'go' && w.arrived)) {
        const d = this.e.dirt.length ? this.e.dirt.reduce((a, b) => (b.a * 2 - Math.hypot(b.x - w.x, b.z - w.z) * 0.1 > a.a * 2 - Math.hypot(a.x - w.x, a.z - w.z) * 0.1 ? b : a)) : null;
        if (st.st === 'go' && d && Math.hypot(d.x - w.x, d.z - w.z) < 0.9) {
          st.st = 'clean';
          st.t = 0;
        } else if (d && st.st === 'idle') {
          w.go(nav, d.x, d.z);
          st.st = 'go';
        } else if (!d && st.t > 4) {
          st.t = 0;
          w.go(nav, ...this.backSpot());
        } else if (st.st === 'go') st.st = 'idle';
      }
      if (st.st === 'clean') {
        w.act = (st.t * 1.5) % 1;
        const got = this.e.cleanAt(w.x, w.z, dt * (st.k === 'robotClean' ? 1.4 : 0.8));
        if (st.t > 0.4 && Math.floor(st.t / 0.6) !== Math.floor((st.t - dt) / 0.6)) sfx.play('mop', { db: -10 });
        if (!got) {
          w.act = -1;
          st.st = 'idle';
          st.t = 0;
        }
      }
      return;
    }
    // repositor(a): caixa do estoque → vaga vazia do mesmo produto
    if (st.st === 'idle' && st.t > 1) {
      st.t = 0;
      // vaga com espaço cujo produto tem caixa no chão
      const boxes = this.e.phys.items.filter((l) => l.kind === 'box' && (l.data.n as number) > 0 && l.data.p);
      let pick: { l: Loose; f: Furn; si: number } | null = null;
      for (const f of this.furn)
        for (const sl of f.slots) {
          const v = f.sv.s[sl.i];
          const pid = v?.[0];
          const have = v?.[1] ?? 0;
          if (pid) {
            if (have >= capOf(PROD[pid].shape, f.sv.k) * 0.6) continue;
            const l = boxes.find((b) => b.data.p === pid);
            if (l) {
              pick = { l, f, si: sl.i };
              break;
            }
          }
        }
      if (!pick) {
        // vaga vazia + qualquer caixa sem lugar
        for (const l of boxes) {
          const has = this.furn.some((f) => f.sv.s.some((v) => v && v[0] === l.data.p));
          if (has) continue;
          for (const f of this.furn) {
            const lp = PROD[l.data.p as string];
            const sl = lp && accepts(lp, f.sv.k) ? f.slots.find((x) => !f.sv.s[x.i]) : undefined;
            if (sl) {
              pick = { l, f, si: sl.i };
              break;
            }
          }
          if (pick) break;
        }
      }
      if (pick) {
        st.task = { f: pick.f, si: pick.si };
        st.box = pick.l;
        this.e.phys.remove(pick.l);
        st.st = 'toBox';
        const p = pick.l.mesh.position;
        w.go(nav, p.x, p.z);
        (st as Staff & { bx: number; bz: number }).bx = p.x;
      }
    } else if (st.st === 'toBox' && w.arrived) {
      st.st = 'carry';
      const tk = st.task!;
      const [x, z] = this.approach(tk.f, tk.si);
      w.go(nav, x, z);
    } else if (st.st === 'carry') {
      // caixa acima da cabeça
      if (st.box) {
        st.box.mesh.position.set(w.x, 1.05, w.z);
        st.box.mesh.rotation.set(0, w.yaw, 0);
      }
      if (w.arrived) {
        st.st = 'fill';
        st.t = 0;
      }
    } else if (st.st === 'fill') {
      const tk = st.task;
      const l = st.box;
      if (!tk || !l || !this.furn.includes(tk.f)) {
        if (l) this.staffDropBox(st);
        st.st = 'idle';
        return;
      }
      w.face(tk.f.slots[tk.si].pos.x, tk.f.slots[tk.si].pos.z);
      this.vivos.use(tk.f, 0.9);
      if (st.box) st.box.mesh.position.set(w.x + Math.sin(w.yaw) * 0.3, 0.9, w.z + Math.cos(w.yaw) * 0.3);
      const rate = st.k === 'robotStock' ? 0.18 : 0.32;
      if (st.t > rate) {
        st.t = 0;
        const pid = l.data.p as string;
        const v = tk.f.sv.s[tk.si];
        const cap = capOf(PROD[pid].shape, tk.f.sv.k);
        if ((v && v[0] !== pid) || (v && v[1] >= cap) || (l.data.n as number) <= 0) {
          // terminou: caixa vazia → lixo; sobrando → devolve ao chão do estoque
          if ((l.data.n as number) <= 0) {
            l.mesh.removeFromParent();
            st.box = null;
          } else {
            st.st = 'return';
            w.go(nav, ...this.backSpot());
            return;
          }
          st.st = 'idle';
          st.task = null;
          return;
        }
        l.data.n = (l.data.n as number) - 1;
        if (v) v[1]++;
        else tk.f.sv.s[tk.si] = [pid, 1];
        this.fieldDirty = true;
        sfx.play('place', { db: -8 });
      }
    } else if (st.st === 'return' && w.arrived) {
      this.staffDropBox(st);
      st.st = 'idle';
      st.task = null;
    }
  }

  /* =============================== caminhão =============================== */
  private truckUpdate(dt: number): void {
    for (const o of this.pendingOrders) o.eta -= dt;
    if (!this.truck && this.pendingOrders.length && this.pendingOrders[0].eta <= 0) {
      const o = this.pendingOrders.shift()!;
      const tk = buildTruck(this.e.kit, { shadow: this.e.tier >= 3 });
      const g = tk.g;
      this.e.scene.add(g);
      this.truck = { g, tk, t: 0, boxes: o.boxes, wrong: o.wrong, phase: 0, dropped: 0 };
      sfx.play('truck');
    }
    const tr = this.truck;
    if (!tr) return;
    tr.t += dt;
    const g = tr.g;
    const gx = g.position.x;
    const gz = g.position.z;
    tr.tk.doors(tr.phase === 2 ? Math.min(1, tr.t / 0.8) : tr.phase === 3 ? Math.max(0, 1 - tr.t / 0.5) : 0);
    const dock = floorBounds(this.s.renov).stock;
    // COM ESTOQUE (beco): 0 chega pelo beco, 1 dá ré até a porta de enrolar, 2 descarrega, 3 vai embora
    // GARAGEM/SEM ESTOQUE (rua): 0 vem pela rua, 1 encosta de ré no meio-fio, 2 joga as caixas na calçada, 3 vai embora
    if (tr.phase === 0) {
      const k = Math.min(1, tr.t / 3.2);
      const e = 1 - Math.pow(1 - k, 3);
      if (dock) g.position.set(-22 + e * 22, 0, -21.5);
      else g.position.set(-24 + e * 22, 0, 6.4);
      g.rotation.y = Math.PI / 2;
      if (k >= 1) {
        tr.phase = 1;
        tr.t = 0;
        sfx.play('backup');
      }
    } else if (tr.phase === 1) {
      const k = Math.min(1, tr.t / 2.4);
      const e = k * k * (3 - 2 * k);
      if (dock) {
        g.rotation.y = (Math.PI / 2) * (1 - Math.min(1, k * 1.4)) + Math.PI * Math.min(1, k * 1.4);
        g.position.set(0, 0, -21.5 + e * 2.3);
      } else {
        g.rotation.y = (Math.PI / 2) * (1 - Math.min(1, k * 1.3));
        g.position.set(-2 + e * 2, 0, 6.4 + Math.sin(e * Math.PI) * 0.6 + e * 0.5);
      }
      if (k >= 1) {
        tr.phase = 2;
        tr.t = 0;
        sfx.play('shutter');
      }
    } else if (tr.phase === 2) {
      // porta abre, caixas "pulam" para fora com física
      const due = Math.floor((tr.t - 1.0) / 0.35);
      if (due >= tr.dropped && tr.boxes.length) {
        tr.dropped++;
        let [pid, cnt] = tr.boxes.shift()!;
        if (tr.wrong && tr.boxes.length === 0) {
          // "deu BO": veio produto errado
          const alts = PRODUCTS.filter((p) => p.id !== pid && p.lvl <= this.s.lvl + 3);
          const alt = alts[Math.floor(Math.random() * alts.length)];
          this.s.coupons += PROD[pid].cost * PROD[pid].box;
          pid = alt.id;
          cnt = alt.box;
          this.hud.banner('bug', t('pink.wrongItem', 'Deu BO! Veio produto errado. Ganhou cupom de desconto.'), 3200);
        }
        const x = (Math.random() - 0.5) * 1.6;
        if (dock) this.e.spawnBox(pid, cnt, x, 1.2 + Math.random() * 0.4, LAY.zBack + 0.3, { vel: new THREE.Vector3((Math.random() - 0.5) * 1.2, 1.2, 2.2 + Math.random() * 1.6) });
        else this.e.spawnBox(pid, cnt, x, 1.3 + Math.random() * 0.3, 4.4, { vel: new THREE.Vector3(x * 1.4 + (Math.random() - 0.5), 1.4, -2.4 - Math.random() * 1.2) });
        sfx.play('drop', { db: -4 });
      }
      if (!tr.boxes.length && tr.t > 2.5) {
        tr.phase = 3;
        tr.t = 0;
        sfx.play('truck');
        sfx.play('shutter');
        this.hud.banner('box', dock ? t('pink.arrived', 'Chegou o estoque! Caixas nos fundos.') : t('pink.arrivedFront', 'Chegou o estoque! Caixas na calçada.'), 2200);
        if (this.s.tut === 3) this.setTut(4);
      }
    } else if (tr.phase === 3) {
      const k = Math.min(1, tr.t / 3);
      if (dock) {
        g.position.set(-k * k * 24, 0, -19.2 - k * 2.3);
        g.rotation.y = Math.PI + Math.min(1, k * 2) * (Math.PI / 2);
      } else {
        g.position.set(k * k * 26, 0, 6.9 - Math.min(1, k * 2) * 0.5);
        g.rotation.y = Math.min(1, k * 2) * (Math.PI / 2);
      }
      if (k >= 1) {
        g.removeFromParent();
        g.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
        this.truck = null;
      }
    }
    // rodas giram com o quanto andou (de ré, ao contrário)
    const mx = g.position.x - gx;
    const mz = g.position.z - gz;
    tr.tk.roll(Math.min(0.6, Math.hypot(mx, mz)) * (mx * Math.sin(g.rotation.y) + mz * Math.cos(g.rotation.y) < 0 ? -1 : 1));
  }

  /** passa o pano na parede: limpa onde a mão passou, escorre e seca (pele.ts) */
  private scrubWall(w: WallHit, dt: number): void {
    const P = this.store.pele;
    const at = this.tipOn(w);
    P.scrub(at, w.n, dt);
    this.mopT += dt;
    if (this.mopT > 0.45) {
      this.mopT = 0;
      sfx.play('mop');
      this.e.mao.splash('#dff2ff', 5, w.n);
      if (this.guest) this.wipes.push([r2(at.x), r2(at.y), r2(at.z)]);
      if (P.finish(w.id, w.p)) {
        sfx.play('sparkle');
        this.addXp(8);
        this.hud.flash();
      }
    }
  }
  private wipes: [number, number, number][] = [];
  private rolls: [number, number, number][] = [];
  private lastSk = -1;
  private lateSk = '';
  private latePk = '';

  /* =============================== pontuações =============================== */
  private computeScores(): void {
    const s = this.s;
    const r = s.renov;
    let b = 8;
    b += r.walls ? 18 : 9 * (1 - this.left[0]) + 7 * (1 - this.left[1]);
    b += r.window ? 8 : 0;
    b += r.door ? 4 : 0;
    b += FLOORS.find((f) => f.id === r.floor)?.beauty ?? 0;
    b += SIGNS.find((f) => f.id === r.sign)?.beauty ?? 0;
    b += LIGHTS[r.light]?.beauty ?? 0;
    let fb = 0;
    for (const f of this.furn) fb += f.def.beauty;
    const area = salesArea(r);
    const zB = stageOf(r).zB;
    b += Math.min(40, fb * (120 / area) * 0.9);
    b -= this.trashL.length * 5;
    // caixas largadas no salão
    for (const l of this.e.phys.items) if ((l.kind === 'box' || l.kind === 'item') && l.mesh.position.z > zB && l.mesh.position.z < 0) b -= 1.5;
    this.scores.beauty = Math.max(0, Math.min(100, b));
    let dirt = 0;
    for (const d of this.e.dirt) dirt += d.a * (d.k === 'spill' || d.k === 'glass' ? 2.5 : 1);
    this.scores.clean = Math.max(0, Math.min(100, 100 - dirt * (100 / area) * 4.5 - this.trashL.length * 6));
    let tot = 0;
    let full = 0;
    for (const f of this.furn)
      for (const v of f.sv.s) {
        tot++;
        if (v && v[1] > 0) full += Math.min(1, v[1] / Math.max(1, capOf(PROD[v[0]].shape, f.sv.k) * 0.5));
      }
    this.scores.stock = tot ? (full / tot) * 100 : 0;
    this.hud.meters(this.scores.beauty, this.scores.clean, this.scores.stock);
  }

  /* =============================== HUD =============================== */
  updateHudStatic(bump = false): void {
    const s = this.s;
    const till = drawerTotal(s.till) / 100;
    this.hud.money(money(s.money), bump, till >= 1 ? money(till) : '');
    const hh = Math.floor(this.hour);
    const mm = Math.floor((this.hour - hh) * 6) * 10;
    const night = this.hour >= 18.5;
    const ss = seasonAt(s.day);
    this.hud.day(night ? 'moon' : 'sun', `${t('pink.dayShort', 'Dia {n}', { n: s.day })} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, ss?.name ?? '');
    this.hud.level(s.lvl, s.xp / xpNeed(s.lvl));
    this.hud.open(this.phase === 'open', this.phase === 'prep' && s.tut >= 5);
    const c = this.e.carry;
    const slot0 = c ? { icon: c.data.bag ? (c.data.bag === 'cash' ? 'safe' : 'coin') : c.kind === 'trash' ? 'trash' : c.data.open ? 'boxOpen' : 'box', n: c.kind === 'box' ? ((c.data.n as number) ?? 0) : this.e.carry2 ? 2 : undefined, label: t('pink.hand', 'Mãos') } : { icon: 'hand', label: t('pink.hand', 'Mãos') };
    const hot = [slot0, { icon: 'mop', label: t('pink.mop', 'Esfregão') }];
    this.hotIds = [0, 1];
    if (this.toPaint) {
      hot.push({ icon: 'paint', label: t('pink.roller', 'Rolo de tinta') });
      this.hotIds.push(3);
    }
    if (pendingWall(s.renov)) {
      hot.push({ icon: 'hammer', label: t('pink.hammer', 'Marreta') });
      this.hotIds.push(2);
    }
    this.hud.hot(hot, this.hotIds.indexOf(this.tool));
    this.hud.carrying(!!c);
  }

  /* =============================== quadro =============================== */
  private frame(dt: number): void {
    const e = this.e;
    if (this.navDirty) this.refreshCollision();
    const lock = !!this.tablet || !!this.ck || !!this.hud.overlay;
    // escorregar em poça/cacos correndo
    const d = e.dirtAt(e.fp.x, e.fp.z);
    const wet = d && (d.k === 'spill' || d.k === 'glass');
    e.movePlayer(dt, lock, wet ? 1 : 0);
    if (e.running && !lock && e.fp.speedK > 0.6 && e.carry && e.carry.kind !== 'trash') {
      const risk = (wet ? 1.6 : d ? 0.5 : 0.07) * dt;
      if (Math.random() < risk) e.trip();
    } else if (e.running && wet && e.fp.speedK > 0.7 && Math.random() < dt * 0.8) e.trip();
    // tutorial: entrou
    if (this.s.tut === 0 && e.fp.z < -1) {
      this.setTut(1);
      // entrou na loja caindo aos pedaços: já com o esfregão na mão
      if (!this.s.renov.walls && !e.carry && this.tool === 0) this.takeTool(1);
    }
    this.leftT -= dt;
    if (this.leftT <= 0) {
      this.leftT = 0.6;
      this.checkWork();
    }
    // ações contínuas (segurar)
    if (this.build) this.updateBuild();
    else if (!lock) {
      this.aimUpdate();
      if (this.useHeld) {
        const a = this.aimInfo;
        if (a?.kind === 'roll' && a.w) this.rollWall(a.w, dt);
        else if (a?.kind === 'mop' && a.w) this.scrubWall(a.w, dt);
        else if (a?.kind === 'mop' && a.d) {
          this.mopT += dt;
          e.cleanAt(a.d.x, a.d.z, dt * 1.6);
          if (this.guest) {
            const m = (this.mopAcc ??= { x: a.d.x, z: a.d.z, a: 0 });
            m.x = a.d.x;
            m.z = a.d.z;
            m.a += dt * 1.6;
          }
          if (this.mopT > 0.45) {
            this.mopT = 0;
            const broom = this.cleanLook === 'broom';
            sfx.play(broom ? 'broom' : 'mop');
            e.mao.splash(broom ? '#8a7350' : '#cfe9f7', broom ? 7 : 4, UP);
            if (broom) this.puff(e.mao.tip.x, 0.06, e.mao.tip.z, '#cdbb9a', 2, 0.12);
          }
          if (!e.dirtAt(a.d.x, a.d.z) && !this.nearDirt(a.d.x, a.d.z)) {
            sfx.play('sparkle');
            this.useHeld = false;
          }
        } else if (a?.kind === 'smash') this.smash();
        else if (a?.kind === 'dishes') this.doUse(false);
        else if (a?.kind === 'stock') {
          this.useRep -= dt;
          if (this.useRep <= 0) {
            this.useRep = 0.16;
            this.doUse(false);
          }
        }
      }
    }
    this.syncVagas();
    this.syncMao(!lock && !this.build);
    if (this.balcao) {
      this.balcao.update(dt, e.camera);
      const v = this.balcao.tip(new THREE.Vector3()).project(e.camera);
      this.ck?.handAt((v.x + 1) / 2, (1 - v.y) / 2);
    }
    this.lixo.update(dt, !!e.carry && !e.carry.data.bag && Math.hypot(e.fp.x - this.binPos.x, e.fp.z - this.binPos.y) < 1.9);
    if (this.smashCd > 0) this.smashCd -= dt;
    if (this.dishT > 0) this.dishT -= dt;
    // produtos voando para a prateleira
    for (let i = this.flies.length - 1; i >= 0; i--) {
      const f = this.flies[i];
      f.t += dt / 0.22;
      const k = Math.min(1, f.t);
      f.mesh.position.lerpVectors(f.from, f.to, k);
      f.mesh.position.y += Math.sin(k * Math.PI) * 0.25;
      f.mesh.quaternion.slerpQuaternions(this.e.camera.quaternion, f.q, k * k * (3 - 2 * k));
      if (k >= 1) {
        f.mesh.removeFromParent();
        f.done();
        this.flies.splice(i, 1);
      }
    }
    for (let i = this.fx.length - 1; i >= 0; i--) if (!this.fx[i](dt)) this.fx.splice(i, 1);
    if (this.fieldDirty) this.rebuildField();
    this.lookRooms();
    this.field.update(e.camera);
    this.vivosTick(dt);
    e.phys.step(dt);
    e.looseDraw((l) => this.seesLoose(l));
    // clientes e equipe
    const walkers = [...this.custs.map((c) => c.w), ...this.staff.map((s) => s.w)];
    for (let i = this.custs.length - 1; i >= 0; i--) {
      const c = this.custs[i];
      this.custUpdate(c, dt);
      c.w.floor = this.floorAt(c.w.x, c.w.z);
      c.w.update(dt, e.camera, walkers);
      this.vivos.carry(c.w, c.thief ? null : c.st === 'leave' ? (c.bought ? 'bag' : null) : c.st === 'shop' || c.st === 'look' || c.st === 'toQueue' || (c.st === 'queue' && c.ck?.queue[0] !== c) ? 'basket' : null, c.basket, Math.hypot(c.w.x - e.fp.x, c.w.z - e.fp.z) < 9);
      if (c.st === 'gone') {
        this.vivos.forget(c.w);
        c.w.dispose();
        this.hud.dropBubble('c' + c.id);
        this.custs.splice(i, 1);
      }
    }
    for (const st of this.staff) {
      this.staffUpdate(st, dt);
      st.w.update(dt, e.camera, walkers);
    }
    // balões seguem as cabeças: só os 4 mais perto, sem um tampar o outro
    const vis: { id: string; x: number; y: number; d: number }[] = [];
    for (const c of this.custs) {
      const id = 'c' + c.id;
      if (!this.hud.hasBubble(id)) continue;
      const sc = e.toScreen(c.w.x, 1.35, c.w.z);
      const d = Math.hypot(c.w.x - e.fp.x, c.w.z - e.fp.z);
      if (!sc || d > 14) this.hud.moveBubble(id, 0, 0, false);
      else vis.push({ id, x: sc[0], y: sc[1], d });
    }
    vis.sort((a, b) => a.d - b.d);
    const placed: { x: number; y: number }[] = [];
    for (const [i, v] of vis.entries()) {
      if (i >= 4) {
        this.hud.moveBubble(v.id, 0, 0, false);
        continue;
      }
      let y = v.y;
      for (let k = 0; k < 4; k++) {
        const hit = placed.find((p) => Math.abs(p.x - v.x) < 130 && Math.abs(p.y - y) < 30);
        if (!hit) break;
        y = hit.y - 32;
      }
      placed.push({ x: v.x, y });
      this.hud.moveBubble(v.id, v.x, y, true);
    }
    if (lock !== this.lastLock) {
      this.lastLock = lock;
      e.input.show(!lock);
      this.hud.modal(lock);
    }
    if (this.hud.hasBubble('me')) {
      const sc = e.toScreen(e.fp.x - Math.sin(e.fpc.yaw) * 1.2, 1.5, e.fp.z - Math.cos(e.fpc.yaw) * 1.2);
      this.hud.moveBubble('me', sc?.[0] ?? 0, sc?.[1] ?? 0, !!sc);
    }
    // portas automáticas: alguém perto da porta
    // loja fechada = porta fechada: só abre para o dono que está indo passar por ela
    const shut = this.phase !== 'open' && this.phase !== 'closing';
    const dd = Math.hypot(e.fp.x, e.fp.z);
    const toDoor = e.fp.vx * -e.fp.x + e.fp.vz * -e.fp.z > 0.25 * dd;
    let near = shut ? dd < 0.7 || (dd < (this.store.isGarage ? 2.4 : 1.7) && (toDoor || (this.wasNear && Math.hypot(e.fp.vx, e.fp.vz) > 0.3))) : dd < (this.store.isGarage ? 3.2 : 2);
    if (!near) for (const w of walkers) if (Math.abs(w.x) < 1.6 && Math.abs(w.z) < 1.8) near = true;
    if (!near && this.net) for (const w of [...(this.remotes?.positions() ?? []), ...(this.ghosts?.positions() ?? [])]) if (Math.abs(w.x) < 1.6 && Math.abs(w.z) < 1.8) near = true;
    if (near && !this.wasNear && this.phase === 'open') sfx.play('door', { db: -8 });
    this.wasNear = near;
    const wantShutter = this.truck && this.truck.phase >= 2 && this.truck.phase < 3 && floorBounds(this.s.renov).stock ? 1 : 0;
    const wasOpen = this.store.backOpen;
    this.store.signOpen = this.phase === 'open';
    const garageOpen = this.store.isGarage && (this.phase === 'open' || (this.phase === 'closing' && this.custs.length > 0) || (!!this.truck && this.truck.phase === 2));
    this.store.update(dt, e.time, near || garageOpen, wantShutter);
    if (wasOpen !== this.store.backOpen) this.navDirty = true;
    if (!this.guest) {
      this.dayTick(dt);
      this.truckUpdate(dt);
      this.sec.tick(dt, this.hour);
      this.power.tick(this.hour);
    }
    if (this.net) this.netTick(dt);
    // sujeira trazida pelos clientes (pegadas)
    this.dirtT -= dt;
    if (this.dirtT <= 0) {
      this.dirtT = 2.5;
      for (const c of this.custs) {
        if (c.w.z < -0.5 && c.w.z > stageOf(this.s.renov).zB && c.w.vel > 0.3 && Math.random() < 0.06) e.addDirt(c.w.x, c.w.z, Math.random() < 0.3 ? 'mud' : 'dirt', 0.25);
      }
    }
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0 && this.combo) {
        this.combo = 0;
        this.hud.combo(0);
      }
    }
    // relógio, céu, pontuações (a cada ~0,25 s)
    this.fpsT += dt;
    if (this.fpsT > 0.25) {
      this.fpsT = 0;
      this.skyAt(this.hour);
      this.computeScores();
      this.stinkTick();
      this.unstick();
      this.rescueTick();
      this.updateHudStatic();
      if (this.phase === 'open' && this.custs.length > 5) music.setState('tension');
      else if (this.phase === 'open') music.setState('calm');
      // meta de limpeza: confere ao fechar
      if (this.phase === 'closing' && !this.guest) for (const g of this.s.goals) if (g.k === 'clean' && !g.done && this.scores.clean >= g.n) this.goalProgress('clean', g.n);
    }
    this.saveT += dt;
    if (this.saveT > 30 && !this.guest) {
      this.saveT = 0;
      this.save();
    }
    sfx.listener?.(e.camera.position.x, e.camera.position.y, e.camera.position.z, 0, 0, -1);
  }

  /* =============================== grupo (coop.ts) =============================== */
  private canPay(n: number): boolean {
    if (this.s.money >= n) return true;
    sfx.play('wrong');
    this.hud.banner('coin', t('pink.noMoney', 'Dinheiro insuficiente!'), 1500);
    return false;
  }
  /** convidado: pede ao anfitrião (confere o dinheiro aqui para responder na hora; o anfitrião confirma) */
  private ask(o: ActO, a: unknown[], cost: number, icon?: string, msg?: string): boolean {
    if (cost > 0 && !this.canPay(cost)) return false;
    this.net?.net.send({ t: 'act', o, a });
    if (cost > 0) {
      this.s.money -= cost;
      this.updateHudStatic(true);
      sfx.play('cash');
    }
    if (icon && msg) this.hud.banner(icon, msg, 1600);
    return true;
  }
  private netInit(): void {
    const n = this.net!;
    const net = n.net;
    this.remotes = new Remotes(this.e.scene, this.hud.el, net);
    if (!n.host) {
      this.ghosts = new Ghosts(this.e.scene);
      this.boxViews = new BoxViews(this.e.scene, (p, k, open) => this.e.boxMesh(PROD[p] ?? null, open, k));
    }
    this.netOffs.push(net.onEvent((from, ev) => this.onNet(from, ev)));
    this.netOffs.push(
      net.onRoster((why, id) => {
        if (why === 'leave') this.remotes?.remove(id);
        if (why === 'join' && this.net?.host) this.sendInit(id);
        this.hud.players(net.peers.length);
      }),
    );
    this.hud.players(net.peers.length);
    if (n.host) this.sendInit();
    else net.send({ t: 'rdy' });
  }
  /** anfitrião → quem entrou (ou todos): a loja sem móveis/caixas (vêm logo depois, em 'fu'/'bx') */
  private sendInit(to?: string): void {
    const lite: ShopSave = { ...this.s, furn: [], boxes: [], trash: [], dirt: [], hist: [], sold: {} };
    this.net?.net.send({ t: 'init', s: lite, h: this.hour, ph: this.phase }, to);
    this.lastFu = '';
    this.lastMt = '';
    this.netT.sync = 0.8;
    this.netT.dirt = 1;
    this.lastSk = -1; // quem entrou (ou voltou de uma queda) recebe a parede como está agora
  }
  private onNet(from: string, ev: NetEvent): void {
    const n = this.net;
    if (!n || this.destroyed) return;
    if (ev.t === 'p') {
      this.remotes?.set(from, ev);
      return;
    }
    if (n.host) {
      if (ev.t === 'rdy') {
        this.lastFu = '';
        this.lastMt = '';
        this.netT.sync = 1;
        this.netT.dirt = 1;
        this.lastSk = -1;
      } else if (ev.t === 'want') this.sendInit(from);
      else if (ev.t === 'act') this.doAct(from, ev);
      return;
    }
    if (from !== n.net.hostId) return;
    if (ev.t === 'st') this.applySt(ev);
    else if (ev.t === 'fu') this.applyFu(ev);
    else if (ev.t === 'mt') this.applyMt(ev);
    else if (ev.t === 'bx' && Array.isArray(ev.l)) this.boxViews?.sync(ev.l as BoxRow[]);
  }
  /** anfitrião: executa o pedido de um convidado (validado como se fosse o próprio jogador) */
  private doAct(from: string, ev: NetEvent): void {
    const a = Array.isArray(ev.a) ? (ev.a as unknown[]) : [];
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
    const who = this.net?.net.peers.find((p) => p.id === from)?.name ?? 'Bloop';
    const note = (icon: string, what: string) => this.hud.banner(icon, t('pink.net.did', '{n}: {w}', { n: who, w: what }), 1800);
    switch (ev.o as ActO) {
      case 'order': {
        const cart: Record<string, number> = {};
        if (a[0] && typeof a[0] === 'object') for (const [k, v] of Object.entries(a[0] as Record<string, unknown>)) if (PROD[k] && Number.isFinite(num(v))) cart[k] = Math.max(0, Math.min(30, Math.floor(num(v))));
        if (this.order(cart)) note('cart', t('pink.net.ordered', 'pediu produtos'));
        break;
      }
      case 'renov':
        if (['walls', 'window', 'door', 'paint', 'floor', 'sign', 'light', 'grow', 'own'].includes(String(a[0])) && this.renov(String(a[0]) as Parameters<Shop['renov']>[0], (a[1] ?? undefined) as string | number | undefined)) note('paint', t('pink.net.renov', 'reformou a loja'));
        break;
      case 'hire':
        if (STAFF[a[0] as StaffKind]) this.hire(a[0] as StaffKind);
        break;
      case 'fire':
        this.fire(num(a[0]));
        break;
      case 'lic':
        if (CAT[a[0] as CatId]) this.buyLicense(a[0] as CatId);
        break;
      case 'tab':
        this.upgradeTablet();
        break;
      case 'sec':
        this.upgradeSec();
        break;
      case 'price':
        if (PROD[String(a[0])] && Number.isFinite(num(a[1]))) this.setPrice(String(a[0]), Math.max(0.5, Math.min(1.5, num(a[1]))));
        break;
      case 'auto':
        this.setAuto(!!a[0]);
        break;
      case 'open':
        this.toggleOpen();
        break;
      case 'place':
      case 'move': {
        const x = num(a[1]);
        const z = num(a[2]);
        const r = ((Math.round(num(a[3])) % 4) + 4) % 4;
        if (!Number.isFinite(x + z + r) || Math.abs(x) > 20 || z > 0 || z < -20) break;
        if (ev.o === 'place') {
          const k = a[0] as FurnKind;
          const d = FURN[k];
          if (!d || this.s.lvl < d.lvl || !this.pay(d.price)) break;
          this.addFurn({ id: this.s.nextId++, k, x, z, r, s: [] }, true);
          this.addXp(5);
          sfx.play('place');
          note(d.icon, d.name);
        } else {
          const f = this.furn.find((q) => q.sv.id === num(a[0]));
          if (!f || this.build?.move === f) break;
          const slots = f.sv.s;
          this.removeFurn(f);
          this.addFurn({ id: f.sv.id, k: f.sv.k, x, z, r, s: slots }, true);
          sfx.play('place');
        }
        this.save();
        break;
      }
      case 'hit':
        this.wallHit();
        break;
      case 'mop': {
        const x = num(a[0]);
        const z = num(a[1]);
        const am = num(a[2]);
        if (Number.isFinite(x + z + am)) this.e.cleanAt(x, z, Math.min(2, Math.max(0, am)));
        break;
      }
      case 'roll':
        for (let i = 0; i + 2 < a.length && i < 24; i += 3) {
          const p = new THREE.Vector3(num(a[i]), num(a[i + 1]), num(a[i + 2]));
          if (Number.isFinite(p.x + p.y + p.z)) this.store.pele.roll(p, null, 0.4);
        }
        break;
      case 'wipe':
        for (let i = 0; i + 2 < a.length && i < 24; i += 3) {
          const p = new THREE.Vector3(num(a[i]), num(a[i + 1]), num(a[i + 2]));
          if (Number.isFinite(p.x + p.y + p.z)) this.store.pele.scrub(p, null, 0.4);
        }
        break;
    }
  }
  private applySt(ev: NetEvent): void {
    const s = this.s;
    const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
    const before = s.money;
    s.money = num(ev.m, s.money);
    // convidado só mostra o total do caixa (a gaveta é do anfitrião)
    const tl = num(ev.tl, -1);
    if (tl >= 0) s.till = { 10: tl / 10 };
    s.xp = num(ev.xp, s.xp);
    const lv = num(ev.lv, s.lvl);
    if (lv > s.lvl && s.lvl > 0) {
      sfx.play('levelup');
      this.hud.banner('star', t('pink.levelUp', 'Nível {n}!', { n: lv }), 2200);
    }
    s.lvl = lv;
    s.day = num(ev.d, s.day);
    s.rep = num(ev.r, s.rep);
    this.hour = num(ev.h, this.hour);
    const ph = String(ev.ph) as Shop['phase'];
    if (['prep', 'open', 'closing', 'summary'].includes(ph) && ph !== this.phase) this.guestPhase(ph, num(ev.cn, 5));
    if (Array.isArray(ev.w)) this.ghosts?.sync(ev.w as GhostRow[]);
    if (typeof ev.sk === 'string' && ev.sk.length < 12000) this.lateSk = ev.sk;
    if (typeof ev.pk === 'string' && ev.pk.length < 12000) this.latePk = ev.pk;
    // esfregando agora: não desfaz o que acabei de limpar; aplica assim que eu soltar
    if ((this.lateSk || this.latePk) && !((this.aimInfo?.kind === 'mop' || this.aimInfo?.kind === 'roll') && this.useHeld)) {
      if (this.lateSk) this.store.pele.decode(this.lateSk);
      if (this.latePk) this.store.pele.decode(this.latePk, 2);
      this.lateSk = this.latePk = '';
    }
    if (Array.isArray(ev.dt)) this.e.syncDirt(ev.dt as [number, number, number, number][]);
    this.updateHudStatic(s.money > before + 0.5);
  }
  private sumPanel: HTMLDivElement | null = null;
  private guestPhase(ph: Shop['phase'], coins: number): void {
    const was = this.phase;
    this.phase = ph;
    if (ph === 'open') {
      sfx.play('door');
      music.setState('calm');
      this.hud.banner('open', t('pink.opened', 'Loja aberta!'), 1600);
    } else if (ph === 'closing') this.hud.banner('closed', t('pink.closing', 'Fechando... atenda quem ficou.'), 1800);
    else if (ph === 'summary') {
      this.o.onCoins(coins);
      music.setState('victory', { bars: 4 });
      sfx.play('levelup');
      if (!this.hud.overlay && !this.tablet) {
        const d = this.hud.panel(`<h2>${ic('moon', 30)}${esc(t('pink.dayEnd', 'Fim do dia {n}', { n: this.s.day }))}</h2>
          <div class="pk-stats"><div class="pk-stat">${ic('coin', 30)}<span>${esc(t('pink.sum.coins', 'Moedas Bloop'))}<b>+${coins}</b></span></div></div>
          <div style="font-weight:700">${esc(t('pink.net.waitNext', 'O líder começa o próximo dia.'))}</div>
          <div class="pk-row"><button class="pk-b g">${ic('check', 24)}${esc(t('pink.ok', 'Oba!'))}</button></div>`);
        this.sumPanel = d;
        d.querySelector('button')!.addEventListener('click', () => {
          if (this.hud.overlay === d) this.hud.closePanel();
        });
      }
    } else if (ph === 'prep' && was === 'summary') {
      if (this.sumPanel && this.hud.overlay === this.sumPanel) this.hud.closePanel();
      this.sumPanel = null;
      const ss = seasonAt(this.s.day);
      this.hud.banner(ss ? 'sparkle' : 'sun', ss ? ss.name : t('pink.dayN', 'Dia {n}', { n: this.s.day }), 2200);
    }
  }
  private applyFu(ev: NetEvent): void {
    const q = Number(ev.q);
    const i = Number(ev.i);
    const n = Number(ev.n);
    if (!Number.isInteger(i) || !Number.isInteger(n) || n < 1 || n > 40 || i < 0 || i >= n || !Array.isArray(ev.l)) return;
    if (!this.fuIn || this.fuIn.q !== q) this.fuIn = { q, parts: new Array(n), got: 0 };
    if (!this.fuIn.parts[i]) {
      this.fuIn.parts[i] = ev.l as FurnSave[];
      this.fuIn.got++;
    }
    if (this.fuIn.got < n) return;
    const list = this.fuIn.parts.flat().filter((f) => f && FURN[f.k] && Number.isFinite(f.x) && Number.isFinite(f.z));
    this.fuIn = null;
    const byId = new Map(list.map((f) => [f.id, f]));
    for (const f of [...this.furn]) {
      const nf = byId.get(f.sv.id);
      if (nf && nf.k === f.sv.k && nf.x === f.sv.x && nf.z === f.sv.z && nf.r === f.sv.r) continue;
      if (this.build?.move === f) this.cancelBuild();
      this.removeFurn(f);
    }
    const cell = (v: unknown): [string, number] | null => (Array.isArray(v) && PROD[v[0]] ? [v[0], Number(v[1]) || 0] : null);
    for (const nf of list) {
      const f = this.furn.find((x) => x.sv.id === nf.id);
      const st = Array.isArray(nf.s) ? nf.s : [];
      if (f) f.sv.s = f.slots.map((_, k) => cell(st[k]));
      else this.addFurn({ id: nf.id, k: nf.k, x: nf.x, z: nf.z, r: nf.r, s: st.map(cell) }, true);
    }
    this.fieldDirty = true;
    this.navDirty = true;
  }
  private applyMt(ev: NetEvent): void {
    const s = this.s;
    const m = ev as unknown as Partial<ShopSave>;
    if (m.renov && typeof m.renov === 'object' && JSON.stringify(m.renov) !== JSON.stringify(s.renov)) {
      s.renov = { ...s.renov, ...m.renov };
      this.store.apply(s.renov);
    }
    if (JSON.stringify(m.bin ?? null) !== JSON.stringify(s.bin ?? null)) {
      s.bin = m.bin ?? undefined;
      this.rebuildColliders();
    }
    if (Array.isArray(m.lic)) s.lic = m.lic.filter((c) => typeof c === 'string');
    if (Array.isArray(m.staff)) s.staff = m.staff;
    if (m.prices && typeof m.prices === 'object') {
      if (JSON.stringify(m.prices) !== JSON.stringify(s.prices)) this.fieldDirty = true;
      s.prices = m.prices;
    }
    if (typeof m.tab === 'number') s.tab = m.tab;
    if (typeof m.auto === 'boolean') s.auto = m.auto;
    if (Array.isArray(m.goals)) s.goals = m.goals;
    if (typeof m.coupons === 'number') s.coupons = m.coupons;
    if (typeof m.tut === 'number') s.tut = m.tut;
    if (typeof m.sec === 'number' && m.sec !== s.sec) {
      s.sec = m.sec;
      this.syncCams();
    }
    this.refreshGoals(false);
    this.updateHudStatic();
  }
  private netLast = 0;
  private netTick(frameDt: number): void {
    const n = this.net!;
    const net = n.net;
    const e = this.e;
    const T = this.netT;
    this.remotes?.update(frameDt, e.camera, (x, y, z) => e.toScreen(x, y, z));
    this.ghosts?.update(frameDt, e.camera);
    // ritmo da rede em tempo real (o dt do quadro é limitado a 50 ms: em aparelho lento o jogo anda devagar, a rede não)
    const now = performance.now();
    const dt = this.netLast ? Math.min(1, (now - this.netLast) / 1000) : frameDt;
    this.netLast = now;
    if (net.closed) return;
    const alone = net.peers.length < 2;
    T.p += dt;
    if (T.p >= 0.1 && !alone) {
      T.p = 0;
      net.send({ t: 'p', x: r2(e.fp.x), z: r2(e.fp.z), y: r2(e.fp.y), a: r2(e.fpc.yaw + Math.PI), s: r2(Math.hypot(e.fp.vx, e.fp.vz)) });
    }
    if (!n.host) {
      T.st += dt;
      const m = this.mopAcc;
      if (m && T.st >= 0.25) {
        T.st = 0;
        net.send({ t: 'act', o: 'mop', a: [r2(m.x), r2(m.z), r2(m.a)] });
        this.mopAcc = null;
      } else if (this.wipes.length && T.st >= 0.25) {
        T.st = 0;
        net.send({ t: 'act', o: 'wipe', a: this.wipes.splice(0, 8).flat() });
      } else if (this.rolls.length && T.st >= 0.25) {
        T.st = 0;
        net.send({ t: 'act', o: 'roll', a: this.rolls.splice(0, 8).flat() });
      }
      return;
    }
    if (alone) return;
    const s = this.s;
    T.st += dt;
    if (T.st >= 0.2) {
      T.st = 0;
      const w: GhostRow[] = [];
      for (const c of this.custs) w.push(['c' + c.id, r2(c.w.x), r2(c.w.z), r2(c.w.yaw), r2(c.w.vel), c.w.look]);
      for (const st of this.staff) w.push(['s' + st.i, r2(st.w.x), r2(st.w.z), r2(st.w.yaw), r2(st.w.vel), st.w.look]);
      const rb = this.sec.robber;
      if (rb) w.push(['r0', r2(rb.w.x), r2(rb.w.z), r2(rb.w.yaw), r2(rb.w.vel), rb.w.look]);
      const msg: NetEvent = { t: 'st', m: r2(s.money), xp: s.xp, lv: s.lvl, d: s.day, h: r2(this.hour), ph: this.phase, r: r2(s.rep), w, tl: drawerTotal(s.till) };
      if (this.phase === 'summary') msg.cn = this.lastCoins;
      T.dirt += 0.2;
      if (T.dirt >= 1) {
        T.dirt = 0;
        const sk = this.store.pele.wallRev;
        if (sk !== this.lastSk && this.toPaint) {
          this.lastSk = sk;
          msg.sk = this.store.pele.encode(0.5);
          msg.pk = this.store.pele.encode(0.5, 2);
        }
        msg.dt = e.dirt.slice(0, 80).map((d) => [r2(d.x), r2(d.z), r2(d.a), DIRT_K.indexOf(d.k)]);
      }
      net.send(msg);
    }
    T.sync += dt;
    if (T.sync >= 1) {
      T.sync = 0;
      const fu = JSON.stringify(s.furn);
      if (fu !== this.lastFu) {
        this.lastFu = fu;
        const q = ++this.fuSeq;
        const parts = chunks(s.furn, 10);
        parts.forEach((l, i) => net.send({ t: 'fu', q, i, n: parts.length, l }));
      }
      const mt = { bin: s.bin ?? null, renov: s.renov, lic: s.lic, staff: s.staff, prices: s.prices, tab: s.tab, auto: s.auto, goals: s.goals, coupons: s.coupons, tut: s.tut, sec: s.sec };
      const ms = JSON.stringify(mt);
      if (ms !== this.lastMt) {
        this.lastMt = ms;
        net.send({ t: 'mt', ...mt });
      }
    }
    T.bx += dt;
    if (T.bx >= 0.5) {
      T.bx = 0;
      const l: BoxRow[] = [];
      for (const it of e.phys.items) if (it.kind === 'box' && l.length < 40) l.push(boxRow(String(it.data.p ?? ''), Number(it.data.n) || 0, !!it.data.open, it.body.position, it.body.quaternion));
      net.send({ t: 'bx', l });
    }
  }
  /** quantos Bloops na loja (grupo) */
  get players(): number {
    return this.net ? this.net.net.peers.length : 1;
  }

  /* =============================== salvar =============================== */
  toSave(): ShopSave {
    const s = this.s;
    s.boxes = [];
    for (const l of this.e.phys.items) if (l.kind === 'box' && l.data.p) s.boxes.push({ p: l.data.p as string, n: (l.data.n as number) ?? 0, x: l.body.position.x, y: l.body.position.y, z: l.body.position.z, open: !!l.data.open });
    const c = this.e.carry;
    if (c && c.kind === 'box' && c.data.p) s.boxes.push({ p: c.data.p as string, n: (c.data.n as number) ?? 0, x: this.e.fp.x, y: 0.5, z: this.e.fp.z, open: !!c.data.open });
    for (const st of this.staff) if (st.box && st.box.data.p) s.boxes.push({ p: st.box.data.p as string, n: (st.box.data.n as number) ?? 0, x: st.w.x, y: 0.5, z: st.w.z, open: true });
    // produtos soltos voltam numa caixa aberta (não some estoque)
    for (const l of this.e.phys.items) if (l.kind === 'item' && l.data.p) s.boxes.push({ p: l.data.p as string, n: 1, x: l.body.position.x, y: 0.3, z: l.body.position.z, open: true });
    s.trash = this.trashL.map((l) => ({ x: l.body.position.x, z: l.body.position.z, r: l.data.rubble ? 1 : 0 }));
    s.bags = [];
    for (const l of this.e.phys.items) if (l.data.bag) s.bags.push({ k: l.data.bag as 'cash' | 'change', v: l.data.v as number, x: l.body.position.x, z: l.body.position.z });
    if (c?.data.bag) s.bags.push({ k: c.data.bag as 'cash' | 'change', v: c.data.v as number, x: this.e.fp.x, z: this.e.fp.z });
    if (c?.kind === 'trash') s.trash.push({ x: this.e.fp.x, z: this.e.fp.z });
    if (this.e.carry2) s.trash.push({ x: this.e.fp.x + 0.3, z: this.e.fp.z });
    s.sk = this.toPaint ? this.store.pele.encode() : undefined;
    s.pk = this.toPaint ? this.store.pele.encode(0.35, 2) : undefined;
    s.dirt = this.e.dirt.map((d) => ({ x: d.x, z: d.z, a: d.a, k: d.k }));
    // pedidos ainda não entregues viram caixas na próxima vez
    const [bx, bz] = this.backSpot();
    for (const o of this.pendingOrders) for (const [p, n] of o.boxes) s.boxes.push({ p, n, x: bx + Math.random() * 0.6, y: 0.5, z: bz, open: false });
    if (this.truck && this.truck.phase < 3) for (const [p, n] of this.truck.boxes) s.boxes.push({ p, n, x: bx + Math.random() * 0.6, y: 0.5, z: bz, open: false });
    return s;
  }
  save(): void {
    if (this.guest) return;
    this.o.onSave(this.toSave());
  }

  setPaused(p: boolean): void {
    this.e.paused = p;
    this.e.input.show(!p);
    this.hud.modal(p);
    this.lastLock = p;
  }

  /* =============================== testes =============================== */
  private debugApi(): Record<string, unknown> {
    return {
      shop: this,
      s: this.s,
      money: (n: number) => {
        this.s.money += n;
        this.updateHudStatic();
      },
      level: (n: number) => {
        this.s.lvl = n;
        this.updateHudStatic();
      },
      tut: (n: number) => (this.s.tut = n),
      place: (k: FurnKind, x: number, z: number, r = 0) => this.addFurn({ id: this.s.nextId++, k, x, z, r, s: [] }, true),
      fill: (pid?: string) => {
        const list = PRODUCTS.filter((p) => unlocked(p, this.s.lvl, this.s.lic));
        const at: Record<string, number> = {};
        for (const f of this.furn) {
          const fit = list.filter((p) => placesFor(p)[0] === f.sv.k || (accepts(p, f.sv.k) && !['crate', 'bakery', 'fridge', 'freezer', 'butcher'].includes(f.sv.k)));
          const l = fit.length ? fit : list;
          f.slots.forEach((sl) => {
            const p = pid ? PROD[pid] : l[(at[f.sv.k] = (at[f.sv.k] ?? -1) + 1) % l.length];
            f.sv.s[sl.i] = [p.id, capOf(p.shape, f.sv.k)];
          });
        }
        this.fieldDirty = true;
      },
      renov: (r: Partial<ShopSave['renov']>) => {
        Object.assign(this.s.renov, r);
        this.store.apply(this.s.renov);
      },
      open: () => this.toggleOpen(),
      cust: (n = 1) => {
        for (let i = 0; i < n; i++) this.spawnCust();
      },
      tablet: (tab?: TabletTab) => this.openTablet(tab),
      closeTablet: () => this.closeTablet(),
      tp: (x: number, z: number, yaw = 0, pitch = 0) => {
        this.e.fp.place(x, z);
        this.e.fpc.yaw = yaw;
        this.e.fpc.pitch = pitch;
      },
      box: (pid: string, x: number, z: number, open = false) => this.e.spawnBox(pid, PROD[pid].box, x, 0.5, z, { open }),
      carry: (pid: string, open = true) => {
        const l = this.e.spawnBox(pid, PROD[pid].box, this.e.fp.x, 0.5, this.e.fp.z, { open });
        this.e.pickUp(l);
      },
      trip: () => this.e.trip(),
      run: (on: boolean) => (this.e.running = on),
      hour: (h: number) => {
        this.hour = h;
        this.skyAt(h);
      },
      phase: () => this.phase,
      custs: () => this.custs.map((c) => ({ st: c.st, x: c.w.x, z: c.w.z, basket: c.basket.length })),
      serveNow: () => {
        const ck = this.furn.find((f) => f.queue[0]?.w.arrived);
        if (ck) this.serve(ck);
        return !!ck;
      },
      ckAuto: () => this.ck?.autoComplete(),
      scores: () => ({ ...this.scores }),
      hire: (k: StaffKind) => this.hire(k),
      order: (cart: Record<string, number>) => this.order(cart),
      dirt: (x: number, z: number, k: 'dirt' | 'spill' | 'glass' | 'mud' = 'spill') => this.e.addDirt(x, z, k, 1),
      cam: (m: 'fp' | 'tp' | 'front') => this.e.camv.set(m),
      endDay: () => this.endDay(),
      save: () => this.toSave(),
      /** simula N segundos sem desenhar (testes em GPU por software) */
      sim: (sec: number) => {
        for (let i = 0; i < sec * 30; i++) {
          this.e.time += 1 / 30;
          this.frame(1 / 30);
        }
      },
    };
  }

  dispose(): void {
    this.holdOff();
    this.vagas.dispose();
    this.destroyed = true;
    for (const f of this.netOffs) f();
    this.netOffs = [];
    this.remotes?.dispose();
    this.ghosts?.dispose();
    this.boxViews?.dispose();
    this.closeTablet();
    this.ck?.cancel();
    this.endBuild();
    for (const c of this.custs) c.w.dispose();
    for (const s of this.staff) s.w.dispose();
    this.sec.dispose();
    this.hud.dispose();
    this.field.dispose();
    this.tags.dispose();
    this.vivos.dispose();
    this.store.dispose();
    this.e.dispose();
  }
}

/* ------------------------------ util ------------------------------ */
function payKind(): PayKind {
  const r = Math.random();
  return r < 0.42 ? 'cash' : r < 0.78 ? 'card' : 'pix';
}
function pickW<T>(list: T[], w: number[]): T | null {
  if (!list.length) return null;
  const tot = w.reduce((a, b) => a + b, 0);
  let r = Math.random() * tot;
  for (let i = 0; i < list.length; i++) {
    r -= w[i];
    if (r <= 0) return list[i];
  }
  return list[list.length - 1];
}
import { productMesh } from './products';
function productMeshCached(sh: Shop, p: Product): THREE.Object3D {
  return productMesh(sh.e.kit, p);
}
/** confete em DOM (barato) */
export function confetti(host: HTMLElement): void {
  const cols = [themed('#ff5fa2'), '#ffd34a', '#8fdcff', '#c3a6ff', '#5ee08a', '#ffffff'];
  for (let i = 0; i < 40; i++) {
    const p = document.createElement('i');
    p.style.cssText = `position:absolute;left:${50 + (Math.random() - 0.5) * 20}%;top:40%;width:8px;height:12px;background:${cols[i % cols.length]};border-radius:2px;pointer-events:none;z-index:30`;
    host.appendChild(p);
    const a = Math.random() * Math.PI * 2;
    const v = 120 + Math.random() * 260;
    p.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${Math.cos(a) * v}px,${Math.sin(a) * v + 240}px) rotate(${Math.random() * 720}deg)`, opacity: 0 }], { duration: 1400 + Math.random() * 600, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'forwards' });
    window.setTimeout(() => p.remove(), 2100);
  }
}
export { BRAND_NAME, PAINTS, SLOT_W, fmt };
