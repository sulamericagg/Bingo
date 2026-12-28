/* ============================================================
 *  PALHEIRO MALUCO — o mundo (um só para a turma): palheiro, dinheiro, árvore, achados, carrinhos, fábrica.
 *
 *  Tudo muda por EVENTOS. O dono da sala recebe comandos (cmd), confere, e emite eventos; quem é convidado só
 *  aplica os mesmos eventos na mesma ordem — por isso o palheiro fica igual para todos.
 *    comando  → [op, ...]            (quem pediu vem à parte)
 *    evento   → [op, ...]            (sai em `out`, a vista lê de `seen`)
 *  Fora dos eventos só ficam as posições (jogadores e o que estão empurrando), que cada um manda da sua.
 *  Sem three.js e sem DOM.
 * ============================================================ */
import {
  BARN, CHEST_K, FIND_W, FINDS, GOLD, HEAPS, LOT_VAL, MACH, MOUTH, NODE, PUMPKIN_K, SELL_T, SPAWN, statsOf,
  type FindKind, type HeapDef, type MachId, type NodeId, type Stats, type Ups,
} from '../data';
import { cellsOf, Factory, FD, FW, type Lot, type Part, type PartSave } from './fab';
import { CELL_MM, GX, Heap, NC, OX, OZ, rng } from './heap';

export type Cmd = [string, ...(string | number)[]];
export type Ev = [string, ...(string | number | null)[]];

export interface Item {
  id: number;
  /** 'n12' agulha · 'abobora' · FindKind */
  k: string;
  x: number;
  z: number;
  /** altura (m) em que está enterrado */
  y: number;
  /** já apareceu */
  s: 0 | 1;
}
/** carrinho ou abóbora: coisa que se empurra */
export interface Ent {
  id: number;
  k: 'cart' | 'big';
  x: number;
  z: number;
  yaw: number;
  n: number;
  /** quem leva e quem ajuda */
  a: string;
  b: string;
}
export interface Player {
  id: string;
  name: string;
  skin: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  /** velocidade (m/s) */
  sp: number;
  /** palha na mão/balde */
  n: number;
  /** id do que leva (0 = nada) */
  ent: number;
  on: boolean;
  /** próximo punhado permitido (s) */
  cd: number;
}
export interface WorldSave {
  v: 1;
  t: number;
  hi: number;
  seed: number;
  ups: number;
  u0: number;
  heap: string;
  money: number;
  earned: number;
  up: Ups;
  needles: number[];
  finds: Partial<Record<FindKind, number>>;
  items: Item[];
  wait: number[];
  keys: number;
  dug: number;
  nextF: number;
  nid: number;
  ents: Ent[];
  parts: PartSave[];
  sell: number[];
  done: 0 | 1;
  /** carga de quem saiu e pode voltar */
  hold: Record<string, number>;
  tut: number;
}

export const STEP = 0.05;
/** 'n12' = agulha 12 */
export const isNeedle = (k: string): boolean => /^n\d/.test(k);
const mm = (v: number) => Math.round(v * 1000);
const BLOCKED: [number, number, number, number][] = [
  // rampa, boca e esteira da vovó · baú · armário · board
  [14, 11, 17, 13], [18, 12, 23, 12], [0, 15, 1, 17], [0, 12, 0, 13], [11, 14, 13, 16], [14, 0, 15, 0],
];
const blockedSet = new Set<number>();
for (const [a, b, c, d] of BLOCKED) for (let x = a; x <= c; x++) for (let z = b; z <= d; z++) blockedSet.add(z * FW + x);

export class World {
  readonly heap = new Heap();
  readonly fab = new Factory();
  t = 0;
  /** palheiro atual (0..): depois do último, continua no maior */
  hi = 0;
  seed = 1;
  ups = 16;
  /** unidades no começo deste palheiro */
  u0 = 1;
  money = 0;
  earned = 0;
  up: Ups = {};
  needles: number[] = [];
  finds: Partial<Record<FindKind, number>> = {};
  items: Item[] = [];
  keys = 0;
  dug = 0;
  nextF = 0;
  nid = 1;
  ents: Ent[] = [];
  done = false;
  hold: Record<string, number> = {};
  tut = 0;
  players = new Map<string, Player>();
  combo = 0;
  private lastSale = -99;
  st: Stats = statsOf({}, []);
  /** eventos do passo (para a rede) e a fila que a vista consome */
  out: Ev[] = [];
  seen: Ev[] = [];
  /** só o dono decide */
  auth = true;
  private rnd = rng((Math.random() * 1e9) | 0);
  private acc = 0;
  private frac = 0;
  private autoT = 0;
  private siftN = 0;
  private stock = 0;

  constructor(seed?: number) {
    if (seed !== undefined) this.rnd = rng(seed);
    for (let c = 0; c < NC; c++) {
      const i = c % GX;
      const j = (c - i) / GX;
      const gx = Math.floor((i * CELL_MM) / 1000);
      const gz = Math.floor((j * CELL_MM) / 1000);
      if (blockedSet.has(gz * FW + gx) && !(gx >= 11 && gx <= 13)) this.heap.wall[c] = 1;
    }
  }

  get def(): HeapDef {
    return HEAPS[Math.min(this.hi, HEAPS.length - 1)];
  }
  /** etapa 1..5 (manda no que aparece na árvore) */
  get stage(): number {
    return Math.min(this.hi, HEAPS.length - 1) + 1;
  }
  /** 0..1 — quanto do palheiro já foi */
  get cleared(): number {
    return Math.max(0, Math.min(1, 1 - this.heap.total / Math.max(1, this.u0)));
  }
  get strawLeft(): number {
    return Math.floor(this.heap.total / this.ups);
  }
  /** agulhas que ainda vão entrar neste palheiro (ids) */
  wait: number[] = [];
  /** agulhas dentro do palheiro (ou à vista) */
  get inside(): Item[] {
    return this.items.filter((i) => isNeedle(i.k));
  }
  get missing(): number {
    return this.wait.length + this.inside.length;
  }
  /** achou tudo deste palheiro: pode chamar o próximo (depois do último, só com o monte quase no fim) */
  get canBell(): boolean {
    return !this.missing && (this.hi < HEAPS.length - 1 || this.cleared > 0.75);
  }
  refresh(): void {
    this.st = statsOf(this.up, this.needles);
  }

  /* ------------------------------ começar ------------------------------ */
  newGame(n = 1): void {
    this.makeHeap(0, n);
  }
  /** sorteia o palheiro `hi` e o que tem dentro (só o dono) */
  makeHeap(hi: number, players: number): void {
    const d = HEAPS[Math.min(hi, HEAPS.length - 1)];
    const seed = Math.floor(this.rnd() * 1e9) + 1;
    // mais gente = palha mais apertada (o monte é do mesmo tamanho e rende mais)
    const ups = Math.max(1, Math.round(d.ups / (1 + 0.45 * (players - 1))));
    const left = this.strawLeft;
    const h = new Heap();
    h.wall.set(this.heap.wall);
    h.build(d, seed);
    const r = rng(seed ^ 0x5bd1);
    const items: Item[] = [];
    let id = this.nid;
    const nb = d.big + (players > 1 && d.big ? 1 : 0);
    for (let i = 0; i < nb; i++) {
      const [x, z, y] = this.bury(h, d, r, 0.55);
      items.push({ id: id++, k: 'abobora', x, z, y, s: 0 });
    }
    const wait = hi < HEAPS.length ? d.needles.filter((q) => !this.needles.includes(q)) : [];
    this.emit(['h', hi, seed, ups, h.pack(), JSON.stringify(items), left, wait.join(',')]);
  }
  /** lugar enterrado: `deep` = fração da altura que fica por cima */
  private bury(h: Heap, d: HeapDef, r: () => number, deep: number): [number, number, number] {
    let bx = d.x;
    let bz = d.z;
    let bt = -1;
    for (let k = 0; k < 40; k++) {
      const a = r() * 6.283;
      const q = Math.sqrt(r()) * 0.85;
      const x = d.x + Math.cos(a) * d.rx * q;
      const z = d.z + Math.sin(a) * d.rz * q;
      const top = h.at(x, z);
      if (top > bt && (bt < 0.7 || r() < 0.25) && this.items.every((o) => o.s || Math.hypot(o.x - x, o.z - z) > 0.9)) (bt = top), (bx = x), (bz = z);
    }
    const y = Math.max(0.03, bt * (1 - deep));
    return [Math.round(bx * 100) / 100, Math.round(bz * 100) / 100, Math.round(y * 100) / 100];
  }
  /**
   * As agulhas entram no monte aos poucos, conforme ele diminui (ninguém percebe): assim nunca aparecem
   * todas de uma vez nem fica um tempão sem nenhuma. A última pede o monte quase todo cavado.
   */
  private hide(): void {
    if (!this.wait.length) return;
    const n = this.def.needles.length;
    const i = n - this.wait.length;
    if (this.cleared < ((i + 0.29) / n) * 0.86) return;
    const [x, z, y] = this.bury(this.heap, this.def, this.rnd, 0.4 + this.rnd() * 0.25);
    this.emit(['n', this.nid, this.wait[0], mm(x), mm(z), mm(y)]);
  }

  /* ------------------------------ jogadores ------------------------------ */
  join(id: string, name: string, skin: string): Player {
    let p = this.players.get(id);
    if (!p) {
      p = { id, name, skin, x: SPAWN.x, y: 0, z: SPAWN.z, yaw: 0, pitch: 0, sp: 0, n: this.hold[id] ?? 0, ent: 0, on: true, cd: 0 };
      this.players.set(id, p);
    }
    p.on = true;
    p.name = name;
    p.skin = skin;
    return p;
  }
  /** saiu (ou caiu): solta o que levava e guarda a carga para quando voltar */
  leave(id: string): void {
    const p = this.players.get(id);
    if (!p) return;
    for (const e of this.ents) if (e.a === id || e.b === id) this.emit(['r', e.id, id, mm(e.x), mm(e.z), mm(e.yaw)]);
    this.hold[id] = p.n;
    this.emit(['q', id]);
  }
  get online(): number {
    let n = 0;
    for (const p of this.players.values()) if (p.on) n++;
    return Math.max(1, n);
  }

  /* ------------------------------ eventos ------------------------------ */
  private emit(e: Ev): void {
    this.apply(e);
    this.out.push(e);
  }
  /** aplica um evento (dono e convidados): é o ÚNICO lugar que muda o mundo */
  apply(e: Ev): void {
    const n = (i: number) => Number(e[i]) || 0;
    const s = (i: number) => String(e[i] ?? '');
    switch (e[0]) {
      case 'd': {
        // cavou: [d, quem, x, z, raio, unidades, fundo, destino] destino 0 = na mão · id = carrinho · 'm<id>' = máquina
        const got = this.heap.take(n(2), n(3), n(4), n(5), n(6));
        const straw = Math.round(got / this.ups);
        e[8] = straw;
        e[9] = this.heap.slid;
        e[10] = mm(this.heap.slidX);
        e[11] = mm(this.heap.slidZ);
        this.dug += straw;
        const dst = s(7);
        if (dst[0] === 'm') {
          const p = this.fab.parts.find((q) => q.id === Number(dst.slice(1)));
          if (p) p.b += straw;
        } else if (dst !== '0') {
          const c = this.ents.find((q) => q.id === Number(dst));
          if (c) c.n += straw;
        } else {
          const p = this.players.get(s(1));
          if (p) p.n += straw;
        }
        break;
      }
      case 'p': {
        // despejou: [p, quem, de (0 = mão, id = carrinho), fios, para, x, z] para: 'b' esteira · 'f' chão · id do carrinho · 'm<id>'
        const k = n(3);
        const c = e[2] ? this.ents.find((q) => q.id === e[2]) : null;
        const p = this.players.get(s(1));
        if (e[2]) {
          if (c) c.n = Math.max(0, c.n - k);
        } else if (p) p.n = Math.max(0, p.n - k);
        const to = s(4);
        if (to === 'b') this.fab.sell.push({ k: 0, n: k, s: 0, f: 0 });
        else if (to === 'f') this.heap.put(n(5), n(6), 420, k * this.ups);
        else if (to[0] === 'm') {
          const q = this.fab.parts.find((o) => o.id === Number(to.slice(1)));
          if (q) q.b += k;
        } else {
          const q = this.ents.find((o) => o.id === Number(to));
          if (q) q.n += k;
        }
        break;
      }
      case '$': // vendeu: [$, valor, tipo, combo]
        this.money += n(1);
        this.earned += n(1);
        this.combo = n(3);
        break;
      case 'f': // achado miúdo: [f, id, tipo, x, z]
        this.items.push({ id: n(1), k: s(2), x: n(3) / 1000, z: n(4) / 1000, y: 0, s: 1 });
        this.nid = Math.max(this.nid, n(1) + 1);
        break;
      case 'n': // agulha entrou no monte: [n, id, qual, x, z, y]
        this.items.push({ id: n(1), k: 'n' + n(2), x: n(3) / 1000, z: n(4) / 1000, y: n(5) / 1000, s: 0 });
        this.wait = this.wait.filter((q) => q !== n(2));
        this.nid = Math.max(this.nid, n(1) + 1);
        break;
      case 'x': {
        // apareceu: [x, id]
        const it = this.items.find((q) => q.id === n(1));
        if (it) it.s = 1;
        break;
      }
      case 'k': {
        // pegou: [k, id, quem, moedas]
        const i = this.items.findIndex((q) => q.id === n(1));
        if (i < 0) break;
        const [it] = this.items.splice(i, 1);
        e[4] = it.k;
        e[5] = mm(it.x);
        e[6] = mm(it.z);
        this.money += n(3);
        this.earned += n(3);
        if (isNeedle(it.k)) {
          const q = Number(it.k.slice(1));
          if (!this.needles.includes(q)) this.needles.push(q);
          if (q === GOLD) this.done = true;
          this.refresh();
        } else {
          const k = it.k as FindKind;
          this.finds[k] = (this.finds[k] ?? 0) + 1;
          if (k === 'chave') this.keys++;
        }
        break;
      }
      case 'u': // comprou: [u, melhoria, nível, preço, quem]
        this.up[s(1) as NodeId] = n(2);
        this.money -= n(3);
        this.refresh();
        break;
      case 'c': // carrinho/abóbora nova: [c, id, tipo, x, z, yaw]
        this.ents.push({ id: n(1), k: s(2) as Ent['k'], x: n(3) / 1000, z: n(4) / 1000, yaw: n(5) / 1000, n: 0, a: '', b: '' });
        this.nid = Math.max(this.nid, n(1) + 1);
        break;
      case 'g': {
        // agarrou: [g, id, quem, 'a' | 'b']
        const c = this.ents.find((q) => q.id === n(1));
        const p = this.players.get(s(2));
        if (!c) break;
        if (e[3] === 'b') c.b = s(2);
        else c.a = s(2);
        if (p) p.ent = c.id;
        break;
      }
      case 'r': {
        // soltou: [r, id, quem, x, z, yaw]
        const c = this.ents.find((q) => q.id === n(1));
        const p = this.players.get(s(2));
        if (p && p.ent === n(1)) p.ent = 0;
        if (!c) break;
        if (c.b === s(2)) c.b = '';
        else if (c.a === s(2)) {
          c.x = n(3) / 1000;
          c.z = n(4) / 1000;
          c.yaw = n(5) / 1000;
          // quem ajudava assume
          c.a = c.b;
          c.b = '';
        }
        break;
      }
      case 'z': // sumiu (abóbora vendida): [z, id, moedas]
        {
          const i = this.ents.findIndex((q) => q.id === n(1));
          if (i >= 0) {
            const [c] = this.ents.splice(i, 1);
            for (const w of [c.a, c.b]) {
              const p = this.players.get(w);
              if (p && p.ent === c.id) p.ent = 0;
            }
            e[3] = c.k;
          }
          this.money += n(2);
          this.earned += n(2);
        }
        break;
      case 'b': // baú: [b, moedas, quem]
        this.keys = Math.max(0, this.keys - 1);
        this.money += n(1);
        this.earned += n(1);
        break;
      case 'h': {
        // palheiro novo: [h, qual, semente, unidades por fio, palheiro, itens, sobra]
        const bonus = Math.round(n(6) * 0.15 * this.st.price);
        this.money += bonus;
        this.hi = n(1);
        this.seed = n(2);
        this.ups = Math.max(1, n(3));
        this.heap.unpack(s(4));
        this.u0 = Math.max(1, this.heap.total);
        // achados soltos ficam; agulhas e abóboras são do palheiro novo
        this.items = this.items.filter((i) => i.s && i.k !== 'abobora');
        for (const i of JSON.parse(s(5)) as Item[]) {
          this.items.push(i);
          this.nid = Math.max(this.nid, i.id + 1);
        }
        this.wait = s(7) ? s(7).split(',').map(Number) : [];
        this.nextF = this.dug + Math.round(this.def.every * 0.5);
        this.refresh();
        break;
      }
      case 'm': {
        // montou: [m, id, tipo, gx, gz, r, preço, quem]
        const p: Part = { id: n(1), k: s(2) as MachId, gx: n(3), gz: n(4), r: n(5) & 3, b: 0, t: 0, tb: 0, lots: [] };
        for (const [x, z] of cellsOf(p.k, p.gx, p.gz, p.r)) this.wallCell(x, z, p.k !== 'est');
        this.fab.add(p);
        this.nid = Math.max(this.nid, n(1) + 1);
        this.money -= n(6);
        break;
      }
      case 'w': {
        // desmontou: [w, id, devolve, quem]
        const p = this.fab.remove(n(1));
        if (p) {
          for (const [x, z] of cellsOf(p.k, p.gx, p.gz, p.r)) this.wallCell(x, z, false);
          e[4] = p.gx;
          e[5] = p.gz;
        }
        this.money += n(2);
        break;
      }
      case 't': {
        // turbo na galinha: [t, id, até]
        const p = this.fab.parts.find((q) => q.id === n(1));
        if (p) p.tb = n(2);
        break;
      }
      case 'y': // saiu do palheiro (virou carga): [y, id]
        this.items = this.items.filter((q) => q.id !== n(1));
        break;
      case 'o': // guia: [o, passo]
        this.tut = n(1);
        break;
      case 'q': {
        const p = this.players.get(s(1));
        if (p) p.on = false;
        break;
      }
      // 's' [s, id do item] varredura do detector · 'a' [a, id da máquina] garra/aspirador mexeu — só vista
    }
    this.seen.push(e);
    if (this.seen.length > 400) this.seen.splice(0, 200);
  }
  private wallCell(gx: number, gz: number, on: boolean): void {
    const k = 1000 / CELL_MM;
    for (let i = 0; i < k; i++)
      for (let j = 0; j < k; j++) {
        const c = (gz * k + j) * GX + gx * k + i;
        if (c >= 0 && c < NC) this.heap.block(c, on);
      }
  }

  /* ------------------------------ comandos (só o dono) ------------------------------ */
  cmd(pid: string, c: Cmd): void {
    if (!this.auth) return;
    const p = this.players.get(pid);
    if (!p || !p.on) return;
    const n = (i: number) => Number(c[i]) || 0;
    switch (c[0]) {
      case 'dig':
        return this.dig(p, n(1), n(2));
      case 'pour':
        return this.pour(p, String(c[1]), n(2), n(3));
      case 'pick': {
        const it = this.items.find((q) => q.id === n(1));
        if (!it || !it.s || Math.hypot(it.x - p.x, it.z - p.z) > 4.5) return;
        if (it.k === 'abobora') return this.unearth(it, p);
        return this.take(it, pid);
      }
      case 'grab': {
        const e = this.ents.find((q) => q.id === n(1));
        if (!e || p.ent || Math.hypot(e.x - p.x, e.z - p.z) > 4) return;
        if (!e.a) this.emit(['g', e.id, pid, 'a']);
        else if (!e.b && e.a !== pid) this.emit(['g', e.id, pid, 'b']);
        return;
      }
      case 'rel': {
        const e = this.ents.find((q) => q.id === p.ent);
        if (e) this.emit(['r', e.id, pid, n(1) || mm(e.x), n(2) || mm(e.z), n(3)]);
        return;
      }
      case 'buy': {
        const k = String(c[1]) as NodeId;
        const d = NODE[k];
        const lv = this.up[k] ?? 0;
        if (!d || d.st > this.stage || (d.req && !this.up[d.req]) || lv >= d.cost.length || this.money < d.cost[lv]) return;
        this.emit(['u', k, lv + 1, d.cost[lv], pid]);
        if (k === 'carrinho') this.carts();
        return;
      }
      case 'bell':
        if (!this.canBell) return;
        return this.makeHeap(this.hi + 1, this.online);
      case 'chest': {
        if (!this.keys) return;
        return this.emit(['b', Math.round(this.def.base * CHEST_K * this.st.luck), pid]);
      }
      case 'make':
        return this.place(pid, String(c[1]) as MachId, n(2), n(3), n(4) & 3);
      case 'undo': {
        const q = this.fab.at(n(1), n(2));
        if (q) this.emit(['w', q.id, this.refund(q.k), pid]);
        return;
      }
      case 'corn': {
        const q = this.fab.parts.find((o) => o.id === n(1));
        if (q?.k === 'ger') this.emit(['t', q.id, Math.round(this.t + 45)]);
        return;
      }
      case 'tut':
        if (n(1) > this.tut) this.emit(['o', n(1)]);
        return;
    }
  }

  /** carrinho por perto com espaço: a palha vai direto para ele */
  nearCart(p: { x: number; z: number; ent: number }, max = 2.7): Ent | null {
    let best: Ent | null = null;
    let bd = max;
    for (const e of this.ents) {
      if (e.k !== 'cart' || e.n >= this.st.cart) continue;
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      if (d < bd) (bd = d), (best = e);
    }
    return best;
  }
  private dig(p: Player, x: number, z: number): void {
    if (this.t < p.cd || p.ent) return;
    if (Math.hypot(x / 1000 - p.x, z / 1000 - p.z) > 4.6) return;
    const S = this.st;
    const h = this.heap.at(x / 1000, z / 1000);
    if (h < 0.004) return;
    const cart = this.nearCart(p);
    const room = cart ? S.cart - cart.n : S.cap - p.n;
    const k = Math.min(S.scoop, room);
    if (k < 1) return;
    p.cd = this.t + S.scoopT * 0.7;
    const thin = h < 0.13 && this.up.vassoura;
    const r = thin ? 1150 : S.bite;
    this.emit(['d', p.id, x, z, r, k * this.ups, 330, cart ? cart.id : 0]);
    this.reveal(x / 1000, z / 1000, r / 1000 + S.popR / 1000, S.popD / 1000);
    this.maybeFind(x, z, p);
  }
  /** mostra o que ficou descoberto (perto da mordida vale um pouco enterrado) */
  private reveal(x: number, z: number, r: number, deep: number): void {
    for (const it of this.items) {
      if (it.s) continue;
      const cov = this.heap.at(it.x, it.z) - it.y;
      if (cov <= 0.05 || (Math.hypot(it.x - x, it.z - z) < r && cov < deep)) this.emit(['x', it.id]);
    }
  }
  private maybeFind(x: number, z: number, p: { x: number; z: number }): void {
    if (this.dug < this.nextF) return;
    this.nextF = this.dug + Math.round((this.def.every * (0.6 + this.rnd() * 0.8)) / this.st.luck);
    // pula um pouco para o lado de quem cavou
    const px = x + (p.x * 1000 - x) * 0.3;
    const pz = z + (p.z * 1000 - z) * 0.3;
    this.emit(['f', this.nid, this.drawFind(), Math.round(px), Math.round(pz)]);
  }
  private drawFind(): FindKind {
    let w = 0;
    for (const k of FINDS) w += FIND_W[k][0];
    let r = this.rnd() * w;
    for (const k of FINDS) if ((r -= FIND_W[k][0]) < 0) return k;
    return 'botao';
  }
  private take(it: Item, pid: string): void {
    const needle = isNeedle(it.k);
    const first = needle ? 6 : this.finds[it.k as FindKind] ? 1 : 1.6;
    const v = needle ? first : FIND_W[it.k as FindKind][1] * first;
    this.emit(['k', it.id, pid, Math.round(this.def.base * v * this.st.luck)]);
  }
  private unearth(it: Item, p: Player): void {
    const id = this.nid++;
    this.emit(['c', id, 'big', mm(it.x), mm(it.z), mm(p.yaw)]);
    this.emit(['y', it.id]);
    if (!p.ent) this.emit(['g', id, p.id, 'a']);
  }
  /** quantos fios saem por punhado ao despejar: um balde cheio leva ~4 s */
  chunk(cap: number): number {
    return Math.max(12, Math.ceil(cap / 16));
  }
  private pour(p: Player, to: string, x: number, z: number): void {
    const e = p.ent ? this.ents.find((q) => q.id === p.ent) : null;
    if (e && e.k === 'big') {
      if (to === 'b' && Math.hypot(e.x - MOUTH.x, e.z - MOUTH.z) < 3) this.emit(['z', e.id, Math.round(this.def.base * PUMPKIN_K * this.st.price)]);
      return;
    }
    if (e && e.a !== p.id) return;
    const have = e ? e.n : p.n;
    if (have < 1) return;
    const k = Math.min(have, this.chunk(e ? this.st.cart : this.st.cap));
    if (to === 'b') {
      if (Math.hypot(p.x - MOUTH.x, p.z - MOUTH.z) > 4.6) return;
    } else if (to[0] === 'm') {
      const q = this.fab.parts.find((o) => o.id === Number(to.slice(1)));
      if (!q || q.k !== 'plat' || q.b > 20000) return;
    } else if (to !== 'f') {
      const q = this.ents.find((o) => o.id === Number(to));
      if (!q || q.k !== 'cart' || q === e || q.n + k > this.st.cart) return;
    }
    this.emit(['p', p.id, e ? e.id : 0, k, to, x, z]);
  }
  /** tem carrinho para a turma? 1 sozinho, 2 com três, 3 com cinco */
  private carts(): void {
    if (!this.up.carrinho) return;
    const want = 1 + (this.online >= 3 ? 1 : 0) + (this.online >= 5 ? 1 : 0);
    let have = this.ents.filter((e) => e.k === 'cart').length;
    while (have < want) this.emit(['c', this.nid, 'cart', mm(1.2 + have * 1.3), mm(5.2), mm(Math.PI / 2)]), have++;
  }

  /* ------------------------------ montar ------------------------------ */
  priceOf(k: MachId): number {
    const d = MACH[k];
    return Math.round(d.cost * Math.pow(d.grow, this.fab.count(k)));
  }
  refund(k: MachId): number {
    const d = MACH[k];
    return Math.round(d.cost * Math.pow(d.grow, Math.max(0, this.fab.count(k) - 1)));
  }
  /** pode montar aqui? '' = pode; senão o motivo */
  canPlace(k: MachId, gx: number, gz: number, r: number): '' | 'cheio' | 'palha' | 'dinheiro' | 'limite' | 'trava' {
    const d = MACH[k];
    if (!d || !this.up.esteira || d.st > this.stage || (d.st === 4 && k !== 'ger' && !this.up.gerador)) return 'trava';
    if (this.fab.count(k) >= d.max) return 'limite';
    for (const [x, z] of cellsOf(k, gx, gz, r)) {
      if (x < 0 || z < 0 || x >= FW || z >= FD || blockedSet.has(z * FW + x) || this.fab.at(x, z)) return 'cheio';
      const wx = BARN.x0 + x + 0.5;
      const wz = BARN.z0 + z + 0.5;
      if (this.heap.at(wx, wz) > 0.22) return 'palha';
      for (const e of this.ents) if (Math.abs(e.x - wx) < 0.8 && Math.abs(e.z - wz) < 0.8) return 'cheio';
    }
    return this.money < this.priceOf(k) ? 'dinheiro' : '';
  }
  private place(pid: string, k: MachId, gx: number, gz: number, r: number): void {
    if (!(k in MACH) || this.canPlace(k, gx, gz, r)) return;
    this.emit(['m', this.nid, k, gx, gz, r, this.priceOf(k), pid]);
  }

  /* ------------------------------ passo ------------------------------ */
  /** anda o relógio em passos fixos; devolve quantos passos deu */
  step(dt: number): number {
    this.acc = Math.min(0.5, this.acc + dt);
    let k = 0;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.tick();
      k++;
    }
    return k;
  }
  /** fração do passo que falta (a vista interpola) */
  get alpha(): number {
    return this.acc / STEP;
  }
  private sold = (l: Lot): void => {
    if (!this.auth) return;
    this.combo = this.t - this.lastSale < 2.6 ? this.combo + 1 : 0;
    this.lastSale = this.t;
    const bonus = Math.min(this.st.comboMax, this.combo * this.st.comboStep);
    const v = l.n * LOT_VAL[l.k] * this.st.price * (1 + bonus) + this.frac;
    const i = Math.floor(v);
    this.frac = v - i;
    this.emit(['$', i, l.k, this.combo]);
  };
  private sift = (p: Part, n: number): void => {
    if (!this.auth) return;
    this.siftN += n * this.st.luck;
    if (this.siftN < this.def.every * 0.35) return;
    this.siftN = 0;
    this.drop(p, this.drawFind());
  };
  /** cai ao lado da máquina (do lado que tiver chão livre) */
  private side(p: Part): [number, number] {
    for (const s of [1, 3, 0, 2]) {
      const r = (p.r + s) % 4;
      const gx = p.gx + [1, 0, -1, 0][r];
      const gz = p.gz + [0, 1, 0, -1][r];
      if (gx < 0 || gz < 0 || gx >= FW || gz >= FD || this.fab.at(gx, gz)) continue;
      return [BARN.x0 + gx + 0.5, BARN.z0 + gz + 0.5];
    }
    return [BARN.x0 + p.gx + 0.5, BARN.z0 + p.gz + 0.5];
  }
  private drop(p: Part, k: string): void {
    const [x, z] = this.side(p);
    this.emit(['f', this.nid, k, mm(x), mm(z)]);
  }

  private tick(): void {
    this.t += STEP;
    this.fab.step(STEP, this.t, this.st, SELL_T, this.sold, this.sift);
    if (!this.auth) return;
    if ((this.stock += STEP) > 1) {
      this.stock = 0;
      this.hide();
      this.carts();
    }
    if (this.fab.parts.length) this.auto();
  }

  /** máquinas que mexem no palheiro: garra, aspirador, detector, ímã */
  private auto(): void {
    this.autoT += STEP;
    const every = this.autoT >= 0.5;
    if (every) this.autoT = 0;
    for (const p of this.fab.parts) {
      const cx = BARN.x0 + p.gx + 0.5;
      const cz = BARN.z0 + p.gz + 0.5;
      if (p.k === 'garra' || p.k === 'asp') {
        p.t -= STEP * this.fab.power;
        if (p.t > 0) continue;
        const claw = p.k === 'garra';
        p.t = claw ? 4.2 : 0.5;
        const n = claw ? this.st.claw : this.st.vac * 0.5;
        if (p.b > n * 3) continue;
        const [x, z, h] = this.best(cx, cz, claw ? 5.2 : 3.4, claw);
        if (h < 0.02) continue;
        const r = claw ? 620 : 520;
        this.emit(['d', '', mm(x), mm(z), r, Math.round(n) * this.ups, claw ? 420 : 160, 'm' + p.id]);
        this.reveal(x, z, r / 1000, 0.2);
        this.maybeFind(mm(x), mm(z), { x, z });
      } else if (p.k === 'scan') {
        p.t -= STEP * this.fab.power;
        if (p.t > 0) continue;
        p.t = 26;
        let it: Item | null = null;
        let bd = 1e9;
        for (const q of this.inside) {
          if (q.s) continue;
          const c = this.heap.at(q.x, q.z) - q.y;
          if (c < bd) (bd = c), (it = q);
        }
        if (it) this.emit(['s', p.id, it.id]);
      } else if (p.k === 'sep' && every && this.fab.power > 0.3) {
        for (const q of this.inside) {
          if (Math.hypot(q.x - cx, q.z - cz) > 4.8) continue;
          if (q.s || this.heap.at(q.x, q.z) - q.y < 0.55 * this.fab.power) {
            this.emit(['e', p.id, q.id, mm(q.x), mm(q.z)]);
            this.take(q, '');
            break;
          }
        }
      }
    }
  }
  /** ponto do palheiro ao alcance: garra vai no mais alto; aspirador, no mais perto */
  private best(cx: number, cz: number, reach: number, high: boolean): [number, number, number] {
    let bx = 0;
    let bz = 0;
    let bh = 0;
    let bs = -1e9;
    for (let a = 0; a < 20; a++)
      for (let d = 1; d <= reach; d += 0.5) {
        const x = cx + Math.cos((a * Math.PI) / 10) * d;
        const z = cz + Math.sin((a * Math.PI) / 10) * d;
        const c = this.heap.cell(mm(x), mm(z));
        if (c < 0) continue;
        const h = this.heap.h[c] / 1000;
        if (h < 0.03) continue;
        const s = high ? h - d * 0.03 : -d + Math.min(0.5, h);
        if (s > bs) (bs = s), (bx = x), (bz = z), (bh = h);
      }
    return [bx, bz, bh];
  }

  /* ------------------------------ guardar ------------------------------ */
  save(): WorldSave {
    const hold = { ...this.hold };
    for (const p of this.players.values()) if (p.n > 0 || hold[p.id]) hold[p.id] = Math.round(p.n);
    return {
      v: 1, t: Math.round(this.t), hi: this.hi, seed: this.seed, ups: this.ups, u0: this.u0, heap: this.heap.pack(), money: Math.round(this.money), earned: Math.round(this.earned),
      up: { ...this.up }, needles: [...this.needles], finds: { ...this.finds }, items: this.items.map((i) => ({ ...i })), wait: [...this.wait], keys: this.keys, dug: this.dug, nextF: this.nextF, nid: this.nid,
      ents: this.ents.map((e) => ({ ...e, x: Math.round(e.x * 100) / 100, z: Math.round(e.z * 100) / 100, yaw: Math.round(e.yaw * 100) / 100, n: Math.round(e.n) })),
      parts: this.fab.save(), sell: this.fab.sell.flatMap((l) => [l.k, l.n, Math.round(l.s * 100) / 100]), done: this.done ? 1 : 0, hold, tut: this.tut,
    };
  }
  /** `solo`: abriu do save (ninguém está segurando nada) */
  load(s: WorldSave, solo: boolean): boolean {
    if (!s || s.v !== 1 || typeof s.heap !== 'string') return false;
    this.fab.load(s.parts);
    for (const p of this.fab.parts) for (const [x, z] of cellsOf(p.k, p.gx, p.gz, p.r)) this.wallCell(x, z, p.k !== 'est');
    if (!this.heap.unpack(s.heap)) return false;
    this.t = s.t || 0;
    this.hi = s.hi || 0;
    this.seed = s.seed || 1;
    this.ups = Math.max(1, s.ups || 16);
    this.u0 = Math.max(1, s.u0 || this.heap.total);
    this.money = s.money || 0;
    this.earned = s.earned || 0;
    this.up = { ...s.up };
    this.needles = [...(s.needles ?? [])];
    this.finds = { ...s.finds };
    this.items = (s.items ?? []).map((i) => ({ ...i }));
    this.wait = [...(s.wait ?? [])];
    this.keys = s.keys || 0;
    this.dug = s.dug || 0;
    this.nextF = s.nextF || 0;
    this.nid = s.nid || 1;
    this.ents = (s.ents ?? []).map((e) => (solo ? { ...e, a: '', b: '' } : { ...e }));
    this.done = !!s.done;
    this.hold = { ...s.hold };
    this.tut = s.tut || 0;
    this.fab.sell = [];
    const q = s.sell ?? [];
    for (let i = 0; i + 2 < q.length; i += 3) this.fab.sell.push({ k: q[i], n: q[i + 1], s: q[i + 2], f: 0 });
    this.combo = 0;
    this.lastSale = this.t;
    this.refresh();
    return true;
  }
  /** célula do campo → centro no mundo (m) */
  static cellPos(c: number): [number, number] {
    const i = c % GX;
    return [(OX + i * CELL_MM + 125) / 1000, (OZ + ((c - i) / GX) * CELL_MM + 125) / 1000];
  }
}
