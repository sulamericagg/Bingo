/* ============================================================
 *  NOITES — online (até 4) pelo Durable Object `NightsRoom`
 *  (/api/nights/<código>). Host-autoritativo: o host simula e manda
 *  instantâneos ~12/s; convidados mandam posição (~12/s) e ações.
 *  Código da sala = 6 dígitos derivados do id do anfitrião, então
 *  amigos entram pela lista de amigos sem digitar nada.
 * ============================================================ */
import { dropOnOffline } from '../../party/backoff';
import { wsUrl } from '../../social/net';
import { lootPhys, type Action, type Bag, type Player, type Sim } from './sim';
import { packSlots, unpackSlots } from './items';
import { toWire } from '../../3d/builder';
import { validDesign } from './vehicles';

/** código numérico estável de 6 dígitos para um id de jogador */
export function roomCode(id: string): string {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return String(100000 + (h % 900000));
}

export interface Peer {
  id: string;
  name: string;
  skin: string;
  hat: string;
}

type Msg = Record<string, unknown> & { t: string };

export class NightsNet {
  ws: WebSocket | null = null;
  isHost = false;
  myId = '';
  hostId = '';
  open = false;
  closed = false;
  onMsg: ((m: Msg, from?: string) => void) | null = null;
  onClose: ((why: string) => void) | null = null;

  connect(code: string, me: Peer, host: boolean): Promise<'ok' | 'full' | 'no_host' | 'busy' | 'offline'> {
    this.isHost = host;
    this.myId = me.id;
    return new Promise((res) => {
      let done = false;
      const fin = (r: 'ok' | 'full' | 'no_host' | 'busy' | 'offline') => {
        if (done) return;
        done = true;
        clearTimeout(to);
        res(r);
      };
      const to = setTimeout(() => {
        fin('offline');
        try {
          this.ws?.close();
        } catch {
          /* */
        }
      }, 7000);
      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl('/nights/' + code));
      } catch {
        return fin('offline');
      }
      this.ws = ws;
      ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', ...me, host }));
      ws.onmessage = (e) => {
        let m: Msg;
        try {
          m = JSON.parse(String(e.data));
        } catch {
          return;
        }
        if (m.t === 'welcome') {
          this.hostId = String(m.host ?? '');
          this.open = true;
          fin('ok');
        } else if (m.t === 'reject') fin((m.reason as 'full' | 'no_host' | 'busy') ?? 'offline');
        else if (m.t === 'g') this.onMsg?.(m.m as Msg, String(m.f));
        else this.onMsg?.(m);
      };
      dropOnOffline(ws);
      ws.onclose = () => {
        this.open = false;
        fin('offline');
        if (!this.closed) this.onClose?.('lost');
      };
      ws.onerror = () => fin('offline');
    });
  }
  send(m: unknown): void {
    if (this.ws && this.open && this.ws.readyState === 1) {
      try {
        this.ws.send(JSON.stringify(m));
      } catch {
        /* */
      }
    }
  }
  close(): void {
    this.closed = true;
    try {
      this.ws?.close();
    } catch {
      /* */
    }
    this.ws = null;
  }
}

/* ------------------------------ instantâneos ------------------------------ */
const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

type PRow = [string, string, string, string, number, number, number, number, number, number, number, number, (0 | [string, number])[], number, Record<string, string>, number, number, number, number, number, string, number];

export interface SnapState {
  verV: number;
  evSent: number;
  verT: number;
  verS: number;
  verC: number;
  verL: number;
  full: number;
}
export function newSnapState(): SnapState {
  return { verV: -1, evSent: 0, verT: -1, verS: -1, verC: -1, verL: -1, full: 0 };
}

export function encode(s: Sim, st: SnapState, full: boolean, extra?: Record<string, unknown>): Record<string, unknown> {
  const o: Record<string, unknown> = {
    t: 's',
    sd: s.seed,
    n: s.night,
    ph: s.phase === 'night' ? 1 : 0,
    c: r1(s.clock),
    tm: r1(s.time),
    f: [r1(s.fire.fuel), s.fire.max, +s.fire.ring, +s.fire.bellows, +s.fire.big, r1(s.fire.outT), s.fire.lv, Math.round(s.fire.xp), r2(s.fire.flare)],
    df: s.diff,
    st: s.stash,
    b: s.bench,
    cp: +s.compass,
    sv: s.survived,
    rs: s.rescued,
    pf: s.poofs,
    ov: +s.over,
    w: +s.won,
    pl: s.players.map((p): PRow => [p.id, p.name, p.skin, p.hat, +p.bot, r2(p.x), r2(p.z), r2(p.yaw), r2(p.aim), p.hearts, Math.round(p.hunger), Math.round(p.warmth), packSlots(p.slots), p.sel, p.wear as Record<string, string>, +p.lightOn, r1(p.faint), p.carry, r2(p.swing), p.seat, p.cmd, r1(p.scared)]),
    cr: s.creatures.map((c) => [c.id, c.k, r2(c.x), r2(c.z), r1(c.hp), r1(c.max), r2(c.lit), r1(c.drain), r1(c.t), r2(c.sz)]),
    fl: s.flashes.map((f) => [f.id, r1(f.x), r1(f.z), f.r, r1(f.t), f.k]),
    bb: s.babies.map((b) => [b.st, r2(b.x), r2(b.z), b.by, b.q]),
    wf: s.rescue.wolves.map((w) => [w.id, w.b, r2(w.x), r2(w.z), r2(w.yaw), w.st, r1(w.t), w.hp]),
    ev: s.events.filter((e) => e.s > st.evSent),
  };
  st.evSent = s.evHead;
  if (full || st.verT !== s.verTrees) {
    st.verT = s.verTrees;
    const tr: number[] = [];
    s.treeT.forEach((v, i) => v && tr.push(i, v));
    const nd: number[] = [];
    s.nodeT.forEach((v, i) => v && nd.push(i, v));
    o.tr = tr;
    o.nd = nd;
    o.th = [...s.treeHit].flatMap(([i, h]) => [i, r1(h), r2(s.treeSide.get(i) ?? 0)]);
    // corte de cada árvore tocada: golpes no toco e em quem está em pé
    o.tb = [...s.treeBites].map(([i, L]) => [i, ...L.flatMap((b) => [r2(b[0]), r2(b[1]), r2(b[2])])]);
    o.sk = [...s.stumps].map(([i, q]) => [i, r1(q.hit), +q.low, ...(q.b[0] ?? []).map(r2)]);
    o.vt = s.verTrees;
  }
  if (full || st.verL !== s.verLoot) {
    st.verL = s.verLoot;
    o.lt = s.loot.map((l) => [l.id, l.k, l.n, r2(l.x), r2(l.y), r2(l.z), r1(l.vx), r1(l.vy), r1(l.vz), +l.rest, r2(l.d), l.by, +l.fire, l.sp ?? -1]);
    o.fe = s.felled.map((f) => [f.id, f.i, r2(f.a), r1(f.hp), r1(f.age), f.hp0, r1(f.at)]);
  } else {
    const mv = s.loot.filter((l) => !l.rest && l.d <= 0);
    if (mv.length) o.lm = mv.map((l) => [l.id, r2(l.x), r2(l.y), r2(l.z), r1(l.vx), r1(l.vy), r1(l.vz)]);
  }
  if (full || st.verS !== s.verStruct || s.structs.some((q) => q.by)) {
    st.verS = s.verStruct;
    o.sc = s.structs.map((q) => [q.id, q.k, r2(q.x), r2(q.z), r2(q.r), r1(q.hp), r1(q.burn), q.a, q.b, r1(q.t), q.by ?? '', q.load ?? 0]);
    o.vs = s.verStruct;
  }
  if (full || st.verC !== s.verChest) {
    st.verC = s.verChest;
    const ch: number[] = [];
    s.chestOpen.forEach((v, i) => v && ch.push(i));
    o.ch = ch;
    o.vc = s.verChest;
  }
  if (s.vehView.length || s.looseView.length) {
    o.vh = s.vehView.map((v) => [v.id, v.dk, r2(v.x), r2(v.y), r2(v.z), v.b.map((n, i) => (i % 7 < 3 ? r2(n) : r3(n))), r1(v.fuel), v.driver, v.riders, r2(v.steer), r1(v.speed), v.logs, v.on, v.rope ? v.rope.map(r1) : 0, v.owner]);
    o.lo = s.looseView.map((l) => [l.id, r1(l.x), r1(l.z)]);
  }
  if (full || st.verV !== s.verVeh) {
    st.verV = s.verVeh;
    const used = new Set(s.vehView.map((v) => v.dk));
    o.vd = Object.fromEntries([...s.designs].filter(([k]) => used.has(k)).map(([k, d]) => [k, toWire(d)]));
  }
  Object.assign(o, s.build.netOut(st, full)); // BUILD: peças construídas (bd = lista, bh = vidas)
  if (extra) Object.assign(o, extra);
  return o;
}

/** aplica um instantâneo no Sim espelho do convidado. Mantém posição/olhar do próprio boneco. */
export function apply(s: Sim, o: Record<string, any>, myId: string): void {
  s.night = o.n;
  s.phase = o.ph ? 'night' : 'day';
  s.clock = o.c;
  s.time = o.tm;
  const f = o.f as number[];
  s.fire.fuel = f[0];
  s.fire.max = f[1];
  s.fire.ring = !!f[2];
  s.fire.bellows = !!f[3];
  s.fire.big = !!f[4];
  s.fire.outT = f[5];
  s.fire.lv = f[6] ?? 1;
  s.fire.xp = f[7] ?? 0;
  s.fire.flare = Math.max(s.fire.flare, f[8] ?? 0);
  s.diff = o.df ?? 1;
  s.stash = o.st;
  s.bench = o.b;
  s.compass = !!o.cp;
  s.survived = o.sv;
  s.rescued = o.rs;
  s.poofs = o.pf;
  s.over = !!o.ov;
  s.won = !!o.w;
  const keep = new Map(s.players.map((p) => [p.id, p]));
  s.players = (o.pl as PRow[]).map((r) => {
    let p = keep.get(r[0]);
    if (!p) p = s.addPlayer(r[0], r[1], r[2], r[3], !!r[4]);
    const mine = r[0] === myId;
    p.name = r[1];
    p.skin = r[2];
    p.hat = r[3];
    p.bot = !!r[4];
    if (!mine) {
      p.x = r[5];
      p.z = r[6];
      p.yaw = r[7];
      p.aim = r[8];
    }
    p.hearts = r[9];
    p.hunger = r[10];
    p.warmth = r[11];
    p.slots = unpackSlots(r[12]);
    if (!mine) p.sel = r[13];
    p.wear = r[14] as Player['wear'];
    if (!mine) p.lightOn = !!r[15];
    p.faint = r[16];
    p.carry = r[17];
    if (!mine) p.swing = r[18];
    p.seat = r[19];
    p.cmd = r[20] as Player['cmd'];
    p.scared = r[21] ?? 0;
    return p;
  });
  s.creatures = (o.cr as number[][]).map((r) => ({ id: r[0], k: r[1], x: r[2], z: r[3], hp: r[4], max: r[5], lit: r[6], drain: r[7], vx: 0, vz: 0, t: r[8], summonT: 0, sz: r[9] ?? 1 }));
  s.flashes = (o.fl as any[]).map((r) => ({ id: r[0], x: r[1], z: r[2], r: r[3], t: r[4], dmg: 0, k: r[5] }));
  (o.bb as any[]).forEach((r, i) => {
    const b = s.babies[i];
    if (!b) return;
    b.st = r[0];
    b.x = r[1];
    b.z = r[2];
    b.by = r[3];
    b.q = r[4] ?? 0;
  });
  if (o.wf) s.rescue.wolves = (o.wf as number[][]).map((r) => ({ id: r[0], b: r[1], x: r[2], z: r[3], yaw: r[4], st: r[5], t: r[6], hp: r[7], cd: 0, tx: r[2], tz: r[3] }));
  s.vehView = ((o.vh as any[]) ?? []).map((r) => ({ id: r[0], dk: r[1], x: r[2], y: r[3], z: r[4], b: r[5], fuel: r[6], driver: r[7], riders: r[8], steer: r[9], speed: r[10], logs: r[11], on: r[12], rope: r[13] || null, owner: r[14] }));
  s.looseView = ((o.lo as any[]) ?? []).map((r) => ({ id: r[0], x: r[1], z: r[2] }));
  if (o.vd) for (const k in o.vd) {
    const d = validDesign(o.vd[k]);
    if (d) s.designs.set(k, d);
  }
  if (o.tr) {
    s.treeT.fill(0);
    const tr = o.tr as number[];
    for (let i = 0; i < tr.length; i += 2) s.treeT[tr[i]] = tr[i + 1];
    s.nodeT.fill(0);
    const nd = o.nd as number[];
    for (let i = 0; i < nd.length; i += 2) s.nodeT[nd[i]] = nd[i + 1];
    s.treeHit.clear();
    s.treeSide.clear();
    const th = (o.th as number[]) ?? [];
    for (let i = 0; i + 2 < th.length; i += 3) {
      s.treeHit.set(th[i], th[i + 1]);
      s.treeSide.set(th[i], th[i + 2]);
    }
    s.treeBites.clear();
    for (const r of (o.tb as number[][]) ?? []) {
      const L: [number, number, number][] = [];
      for (let q = 1; q + 2 < r.length; q += 3) L.push([r[q], r[q + 1], r[q + 2]]);
      s.treeBites.set(r[0], L);
    }
    s.stumps.clear();
    for (const r of (o.sk as number[][]) ?? []) s.stumps.set(r[0], { hit: r[1], low: !!r[2], b: r.length > 5 ? [[r[3], r[4], r[5]]] : [] });
    s.verTrees = o.vt + 1e6; // força a vista a reconstruir
  }
  if (o.lt) {
    const old = new Map(s.loot.map((l) => [l.id, l]));
    s.loot = (o.lt as any[]).map((r) => {
      const l = old.get(r[0]);
      // já estava aqui e ainda voando: segue a física local (sem tranco)
      if (l && !l.rest && !r[9]) return l;
      return { id: r[0], k: r[1], n: r[2], x: r[3], y: r[4], z: r[5], vx: r[6], vy: r[7], vz: r[8], rest: !!r[9], age: 1, d: r[10], by: r[11], fire: !!r[12], ...(r[13] >= 0 ? { sp: r[13] as number } : {}) };
    });
    s.felled = (o.fe as any[]).map((r) => ({ id: r[0], i: r[1], a: r[2], hp: r[3], age: r[4], hp0: r[5], at: r[6] }));
    s.verLoot = (s.verLoot | 0) + 1;
  }
  if (o.lm) {
    const m = new Map(s.loot.map((l) => [l.id, l]));
    for (const r of o.lm as number[][]) {
      const l = m.get(r[0]);
      if (!l) continue;
      // corrige suave para a posição do anfitrião
      l.x += (r[1] - l.x) * 0.5;
      l.y += (r[2] - l.y) * 0.5;
      l.z += (r[3] - l.z) * 0.5;
      [l.vx, l.vy, l.vz] = [r[4], r[5], r[6]];
      l.rest = false;
    }
  }
  if (o.sc) {
    s.structs = (o.sc as any[]).map((r) => ({ id: r[0], k: r[1], x: r[2], z: r[3], r: r[4], hp: r[5], burn: r[6], a: r[7], b: r[8], t: r[9], ...(r[11] ? { by: r[10] as string, load: r[11] as Bag } : {}) }));
    s.verStruct = o.vs + 1e6;
  }
  s.build.netIn(o); // BUILD
  if (o.ch) {
    s.chestOpen.fill(0);
    for (const i of o.ch as number[]) s.chestOpen[i] = 1;
    s.verChest = o.vc + 1e6;
  }
}

export type GuestMsg = { t: 'i'; x: number; z: number; yaw: number; aim: number; l: number; th?: number; sr?: number; h?: number } | ({ t: 'a' } & Action);

/** convidado: avança as coisas voando entre um instantâneo e outro */
export function guestLoot(s: Sim, dt: number): void {
  const g = (x: number, z: number) => s.w.height(x, z);
  for (const l of s.loot) lootPhys(l, dt, g);
  for (const f of s.felled) f.age += dt;
}
