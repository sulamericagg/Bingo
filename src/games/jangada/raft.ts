/* ============================================================
 *  JANGADA BLOOP — a jangada: grade de pisos (CELL m) que cresce
 *  pela beirada, peças por cima (nível 0 = convés, 1… = andares de cima,
 *  até MAX_LV; paredes empilham como blocos; piso/telhado precisam de
 *  parede ou pilar embaixo — ou de um vizinho apoiado — senão caem),
 *  redes na água ao lado, ligações automáticas de cerca/parede
 *  (máscara N/L/S/O, como as cercas de Noites), colisão, chão para
 *  andar (convés, andar de cima, rampa da escada), dano/conserto e
 *  serialização compacta (rede + salvamento). Sem DOM.
 *  RaftView: as malhas (pisos juntos numa malha só; peças com cache).
 * ============================================================ */
import { hasProp2, prop2 } from './props2';
import { buildProp, type Prop, type PropK } from './props';
import * as THREE from 'three';
import { bagAdd, MAX_LV, PIECE, PIECES, type Bag, type ItemId, type PieceDef, type PK } from './data';
import { CELL, DECK, FLOOR_H, MAT, armorGeo, flameTexture, floorGeo, foundationGeo, fasciaGeo, headGeo, initMats, linkGeo, merge, pieceGeo, roofGeo, sph, stairsGeo, box, cyl } from './models';

export interface RPiece {
  id: number;
  k: PK;
  x: number;
  z: number;
  lv: number;
  /** rotação em quartos de volta */
  ro: number;
  hp: number;
  /** estado da peça (fogueira, purificador, horta, baú, rede, vela, âncora, lampião) */
  d?: PieceData;
}
export interface PieceData {
  /** fogueira: nível, combustível (s), assando [item, s restantes], prontos */
  lv?: number;
  fuel?: number;
  cook?: [ItemId, number][];
  done?: ItemId[];
  /** purificador: água pronta */
  w?: number;
  wt?: number;
  /** horta: plantou? crescimento 0..1 */
  g?: number;
  /** baú / rede */
  bag?: Bag;
  /** vela/âncora/lampião ligado; vela: direção (rad) */
  on?: boolean;
  yaw?: number;
  /** piso reforçado (chapa de metal: o tubarão quebra o dente) */
  ar?: number;
  /** estufa: comida pronta; canhão/arpão: espera (s) e direção da cabeça */
  n?: number;
  cd?: number;
}
export type Reason = '' | 'occ' | 'edge' | 'nofloor' | 'support' | 'tier' | 'low' | 'far' | 'max' | 'bench';

const OFF = 64;
export const ck = (x: number, z: number) => (x + OFF) * 256 + (z + OFF);
export const cellOf = (v: number) => Math.round(v / CELL);
const N4: [number, number, number][] = [
  [1, 0, -1],
  [2, 1, 0],
  [4, 0, 1],
  [8, -1, 0],
];
const LIMIT = 24;

export interface Box {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  y0: number;
  y1: number;
  id: number;
}

export class Raft {
  pieces: RPiece[] = [];
  /** superfície por nível: piso (0) / andar (1) / rede (0, água) */
  surf: Map<number, number>[] = Array.from({ length: MAX_LV }, () => new Map<number, number>());
  /** objeto por nível */
  obj: Map<number, number>[] = Array.from({ length: MAX_LV }, () => new Map<number, number>());
  /** paredes/cercas por nível: ficam nas bordas da célula (máscara em `ro`) e convivem com o objeto dela */
  edge: Map<number, number>[] = Array.from({ length: MAX_LV }, () => new Map<number, number>());
  /** peças que caíram por falta de apoio (o mundo esvazia: efeito + devolve material) */
  fell: RPiece[] = [];
  ver = 0;
  hpVer = 0;
  private nextId = 1;
  private byId = new Map<number, RPiece>();
  private boxCache: Box[] = [];
  private boxVer = -1;

  /** jangada inicial: 2×2 pisos */
  static starter(): Raft {
    const r = new Raft();
    for (const [x, z] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ])
      r.add({ id: 0, k: 'found', x, z, lv: 0, ro: 0, hp: PIECE.found.hp });
    return r;
  }

  get(id: number): RPiece | undefined {
    return this.byId.get(id);
  }
  def(p: RPiece): PieceDef {
    return PIECE[p.k];
  }
  surfAt(x: number, z: number, lv: number): RPiece | undefined {
    const id = this.surf[lv]?.get(ck(x, z));
    return id ? this.byId.get(id) : undefined;
  }
  objAt(x: number, z: number, lv: number): RPiece | undefined {
    const id = this.obj[lv]?.get(ck(x, z));
    return id ? this.byId.get(id) : undefined;
  }
  edgeAt(x: number, z: number, lv: number): RPiece | undefined {
    const id = this.edge[lv]?.get(ck(x, z));
    return id ? this.byId.get(id) : undefined;
  }
  isFound(x: number, z: number): boolean {
    return this.surfAt(x, z, 0)?.k === 'found';
  }
  get tiles(): number {
    let n = 0;
    for (const p of this.pieces) if (p.k === 'found') n++;
    return n;
  }
  /** maior nível de fogueira na jangada */
  fireLv(): number {
    let lv = 0;
    for (const p of this.pieces) if (p.k === 'fire') lv = Math.max(lv, p.d?.lv ?? 1);
    return lv;
  }
  count(k: PK): number {
    let n = 0;
    for (const p of this.pieces) if (p.k === k) n++;
    return n;
  }
  /** limites (m) dos pisos: [x0, z0, x1, z1] */
  bounds(): [number, number, number, number] {
    let x0 = 1e9,
      z0 = 1e9,
      x1 = -1e9,
      z1 = -1e9;
    for (const p of this.pieces)
      if (p.k === 'found') {
        x0 = Math.min(x0, p.x);
        z0 = Math.min(z0, p.z);
        x1 = Math.max(x1, p.x);
        z1 = Math.max(z1, p.z);
      }
    if (x0 > x1) return [-1, -1, 1, 1];
    return [(x0 - 0.5) * CELL, (z0 - 0.5) * CELL, (x1 + 0.5) * CELL, (z1 + 0.5) * CELL];
  }
  center(): [number, number] {
    const b = this.bounds();
    return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  }

  private add(p: RPiece): RPiece {
    if (!p.id) p.id = this.nextId++;
    else this.nextId = Math.max(this.nextId, p.id + 1);
    const d = PIECE[p.k];
    this.pieces.push(p);
    this.byId.set(p.id, p);
    if (d.slot === 'found' || d.slot === 'water' || d.slot === 'surf') this.surf[p.lv].set(ck(p.x, p.z), p.id);
    else if (d.slot === 'edge') {
      // jogo salvo antigo (parede no meio da célula): vira parede na borda −z
      if (!(p.ro & 15)) p.ro = 1;
      this.edge[p.lv].set(ck(p.x, p.z), p.id);
    } else this.obj[p.lv].set(ck(p.x, p.z), p.id);
    if (!p.d) p.d = initData(p.k);
    this.ver++;
    return p;
  }

  /** vida cheia da peça (piso reforçado aguenta o dobro) */
  maxHp(p: RPiece): number {
    return PIECE[p.k].hp * (p.d?.ar ? 2 : 1);
  }
  /** parede/pilar: serve de apoio para o que vai em cima */
  private holds(p: RPiece | undefined): boolean {
    return !!p && (p.k === 'wall' || p.k === 'pillar');
  }
  /** tem parede ou pilar nesta célula/andar segurando o que vai em cima? */
  private held(x: number, z: number, lv: number): boolean {
    return this.holds(this.objAt(x, z, lv)) || this.holds(this.edgeAt(x, z, lv));
  }
  /** das bordas pedidas, as que ainda estão livres: tira as que a célula já tem e as que a vizinha já fechou
   *  (a mesma borda vista do outro lado: duas paredes no mesmo lugar piscavam) */
  private edgeNew(x: number, z: number, lv: number, m: number): number {
    const cur = this.edgeAt(x, z, lv);
    if (cur) m &= ~cur.ro;
    for (const [bit, dx, dz] of N4) {
      if (!(m & bit)) continue;
      const n = this.edgeAt(x + dx, z + dz, lv);
      if (n && n.ro & (bit < 4 ? bit << 2 : bit >> 2)) m &= ~bit;
    }
    return m;
  }
  /** andar mais alto com alguma coisa */
  top(): number {
    let m = 0;
    for (const p of this.pieces) if (p.lv > m) m = p.lv;
    return m;
  }
  /** dá para pôr? ('' = sim) */
  canPlace(k: PK, x: number, z: number, lv: number, fireLv: number, ro = 1): Reason {
    const d = PIECE[k];
    if (Math.abs(x) > LIMIT || Math.abs(z) > LIMIT) return 'max';
    if (lv < 0 || lv >= MAX_LV) return 'max';
    if ((d.fire ?? 0) > fireLv) return 'tier';
    if (d.bench && !this.count('bench')) return 'bench';
    const c = ck(x, z);
    if (d.upgrade) {
      // reforço: em cima de um piso que já existe
      const f = this.surfAt(x, z, 0);
      if (lv !== 0 || f?.k !== 'found') return 'nofloor';
      return f.d?.ar ? 'occ' : '';
    }
    if (d.slot === 'found' || d.slot === 'water') {
      if (lv !== 0) return 'nofloor';
      if (this.surf[0].has(c)) return 'occ';
      for (const [, dx, dz] of N4) if (this.isFound(x + dx, z + dz)) return '';
      return 'edge';
    }
    if (d.slot === 'surf') {
      if (lv < 1) return 'nofloor';
      if (this.surf[lv].has(c)) return 'occ';
      const below = this.objAt(x, z, lv - 1);
      if (below && (below.k === 'stairs' || below.k === 'sail')) return 'occ';
      if (this.held(x, z, lv - 1)) return '';
      for (const [, dx, dz] of N4) if (this.surf[lv].has(ck(x + dx, z + dz))) return '';
      return 'support';
    }
    const s = this.surfAt(x, z, lv);
    const base = !!s && (s.k === 'found' || s.k === 'floor');
    if (d.slot === 'edge') {
      // parede/cerca: nas bordas do piso (ou em cima de outra parede); soma bordas à que já existe na célula
      const m = ro & 15;
      if (!m) return 'occ';
      const stackE = k === 'wall' && lv > 0 && this.edgeAt(x, z, lv - 1)?.k === 'wall';
      if (!base && !stackE) return 'nofloor';
      const cur = this.edgeAt(x, z, lv);
      if (cur && cur.k !== k) return 'occ';
      return this.edgeNew(x, z, lv, m) ? '' : 'occ';
    }
    // objeto: em cima de piso (convés ou andar) — pilar também empilha em cima de outro
    const stack = k === 'pillar' && lv > 0 && this.held(x, z, lv - 1);
    if (!base && !stack) return 'nofloor';
    if (lv >= 1 && !d.up) return 'nofloor';
    if (this.obj[lv].has(c)) return 'occ';
    if (lv + 1 < MAX_LV && this.surf[lv + 1].has(c) && (k === 'sail' || k === 'stairs')) return 'low';
    if (lv + 1 >= MAX_LV && k === 'stairs') return 'max';
    return '';
  }
  place(k: PK, x: number, z: number, lv: number, ro: number, id = 0): RPiece {
    if (PIECE[k].upgrade) {
      const f = this.surfAt(x, z, 0)!;
      f.d = { ...(f.d ?? {}), ar: 1 };
      f.hp = this.maxHp(f);
      this.ver++;
      this.hpVer++;
      return f;
    }
    if (PIECE[k].slot === 'edge') {
      const cur = this.edgeAt(x, z, lv);
      const m = this.edgeNew(x, z, lv, ro & 15 || 1) || (ro & 15) || 1;
      if (cur && cur.k === k) {
        cur.ro |= m;
        this.ver++;
        return cur;
      }
      return this.add({ id, k, x, z, lv, ro: m, hp: PIECE[k].hp });
    }
    return this.add({ id, k, x, z, lv, ro: ((ro % 4) + 4) % 4, hp: PIECE[k].hp });
  }
  /** o que está sem apoio agora (uma passada; `remove` repete até assentar) */
  loose(): RPiece[] {
    const bad: RPiece[] = [];
    // andares e telhados: ligados (pelos lados) a um que tem parede/pilar embaixo
    for (let lv = 1; lv < MAX_LV; lv++) {
      const m = this.surf[lv];
      if (!m.size) continue;
      const ok = new Set<number>();
      const q: RPiece[] = [];
      for (const [c, id] of m) {
        const p = this.byId.get(id)!;
        if (this.held(p.x, p.z, lv - 1)) {
          ok.add(c);
          q.push(p);
        }
      }
      while (q.length) {
        const p = q.pop()!;
        for (const [, dx, dz] of N4) {
          const c = ck(p.x + dx, p.z + dz);
          const id = m.get(c);
          if (id && !ok.has(c)) {
            ok.add(c);
            q.push(this.byId.get(id)!);
          }
        }
      }
      for (const [c, id] of m) if (!ok.has(c)) bad.push(this.byId.get(id)!);
    }
    for (const p of this.pieces) {
      const d = PIECE[p.k];
      if (d.slot === 'obj') {
        const s = this.surfAt(p.x, p.z, p.lv);
        const base = !!s && (s.k === 'found' || s.k === 'floor');
        const stack = this.holds(p) && p.lv > 0 && this.held(p.x, p.z, p.lv - 1);
        if (!base && !stack) bad.push(p);
      } else if (d.slot === 'edge') {
        const s = this.surfAt(p.x, p.z, p.lv);
        const base = !!s && (s.k === 'found' || s.k === 'floor');
        if (!base && !(p.lv > 0 && this.edgeAt(p.x, p.z, p.lv - 1)?.k === 'wall')) bad.push(p);
      } else if (d.slot === 'water') {
        // redes e estacas: presas num piso vizinho
        if (!N4.some(([, dx, dz]) => this.isFound(p.x + dx, p.z + dz))) bad.push(p);
      }
    }
    return bad;
  }
  /** tira a peça e tudo o que ficou sem apoio (cai). Devolve as removidas (a 1ª é a pedida);
   *  as que caíram também ficam em `fell` para o mundo mostrar a queda e devolver material */
  remove(id: number): RPiece[] {
    const p = this.byId.get(id);
    if (!p) return [];
    const out: RPiece[] = [];
    const rm = (q: RPiece) => {
      if (!this.byId.has(q.id)) return;
      this.byId.delete(q.id);
      this.pieces.splice(this.pieces.indexOf(q), 1);
      const d = PIECE[q.k];
      const map = d.slot === 'obj' ? this.obj[q.lv] : d.slot === 'edge' ? this.edge[q.lv] : this.surf[q.lv];
      if (map.get(ck(q.x, q.z)) === q.id) map.delete(ck(q.x, q.z));
      out.push(q);
    };
    rm(p);
    for (let guard = 0; guard < 64; guard++) {
      const bad = this.loose();
      if (!bad.length) break;
      for (const q of bad) {
        rm(q);
        this.fell.push(q);
      }
    }
    this.ver++;
    return out;
  }
  /** dano (mordida): true se quebrou */
  damage(id: number, dmg: number): boolean {
    const p = this.byId.get(id);
    if (!p) return false;
    p.hp = Math.max(0, p.hp - dmg);
    this.hpVer++;
    if (p.hp <= 0) {
      this.remove(id);
      return true;
    }
    return false;
  }
  repair(id: number): void {
    const p = this.byId.get(id);
    if (!p) return;
    p.hp = this.maxHp(p);
    this.hpVer++;
  }


  /** pisos da beirada (o tubarão escolhe um) */
  edgeTiles(): RPiece[] {
    return this.pieces.filter((p) => p.k === 'found' && N4.some(([, dx, dz]) => !this.surf[0].has(ck(p.x + dx, p.z + dz))));
  }

  /* ------------------------------ física ------------------------------ */
  /** altura do chão (relativa ao mar parado, sem o balanço) sob (x, z) para quem tem os pés em `y`; null = água */
  groundAt(x: number, z: number, y: number, step = 0.55): number | null {
    const cx = cellOf(x);
    const cz = cellOf(z);
    const c = ck(cx, cz);
    let best: number | null = null;
    const consider = (h: number) => {
      if (h <= y + step && (best === null || h > best)) best = h;
    };
    if (this.isFound(cx, cz)) consider(DECK);
    for (let lv = 1; lv < MAX_LV; lv++) if (this.surf[lv].has(c)) consider(DECK + lv * FLOOR_H);
    for (let lv = 0; lv < MAX_LV - 1; lv++) {
      const o = this.objAt(cx, cz, lv);
      if (o?.k !== 'stairs') continue;
      // rampa: sobe para +Z local girado por ro
      const lx = x - cx * CELL;
      const lz = z - cz * CELL;
      const [ax, az] = rot(lx, lz, -o.ro);
      const tt = Math.max(0, Math.min(1, (az + CELL / 2) / CELL));
      if (Math.abs(ax) < CELL * 0.45) consider(DECK + (lv + tt) * FLOOR_H);
    }
    return best;
  }
  /** teto acima de y (para não atravessar o andar de cima pulando) */
  ceilAt(x: number, z: number, y: number): number {
    const cx = cellOf(x);
    const cz = cellOf(z);
    const c = ck(cx, cz);
    for (let lv = 1; lv < MAX_LV; lv++) {
      const f = DECK + lv * FLOOR_H - 0.12;
      if (this.surf[lv].has(c) && y < f - 0.3 && this.objAt(cx, cz, lv - 1)?.k !== 'stairs') return f;
    }
    return 1e9;
  }
  /** caixas de colisão (cerca, parede, objetos) */
  boxes(): Box[] {
    if (this.boxVer === this.ver) return this.boxCache;
    const out: Box[] = [];
    const add = (p: RPiece, cx: number, cz: number, hx: number, hz: number, y0: number, y1: number) => {
      const by = p.lv * FLOOR_H + DECK;
      out.push({ x0: cx - hx, z0: cz - hz, x1: cx + hx, z1: cz + hz, y0: by + y0, y1: by + y1, id: p.id });
    };
    for (const p of this.pieces) {
      const cx = p.x * CELL;
      const cz = p.z * CELL;
      switch (p.k) {
        case 'rail':
        case 'wall': {
          const t = p.k === 'wall' ? 0.13 : 0.08;
          const hgt = p.k === 'wall' ? 2.3 : 1.05;
          // um painel em cada borda marcada na máscara
          for (const [bit, dx, dz] of N4) {
            if (!(p.ro & bit)) continue;
            const L = CELL / 2;
            add(p, cx + dx * L, cz + dz * L, dx ? t : L, dz ? t : L, 0, hgt);
          }
          break;
        }
        case 'pillar':
          add(p, cx, cz, 0.14, 0.14, 0, FLOOR_H);
          break;
        case 'chest':
        case 'purifier':
        case 'fire':
        case 'anchor': {
          const [hx, hz] = p.ro % 2 ? [0.32, 0.45] : [0.45, 0.32];
          add(p, cx, cz, p.k === 'chest' || p.k === 'anchor' ? hx : 0.36, p.k === 'chest' || p.k === 'anchor' ? hz : 0.36, 0, 0.7);
          break;
        }
        case 'bed': {
          const [hx, hz] = p.ro % 2 ? [0.7, 0.48] : [0.48, 0.7];
          add(p, cx, cz, hx, hz, 0, 0.5);
          break;
        }
        case 'planter':
          add(p, cx, cz, 0.55, 0.55, 0, 0.45);
          break;
        case 'bulwark':
          add(p, cx, cz, 0.74, 0.74, 0, 1.25);
          break;
        case 'greenhouse':
          add(p, cx, cz, 0.62, 0.62, 0, 1.5);
          break;
        case 'bench':
        case 'battery':
        case 'desal':
        case 'solar': {
          const [hx, hz] = p.ro % 2 ? [0.34, 0.6] : [0.6, 0.34];
          add(p, cx, cz, p.k === 'bench' || p.k === 'solar' ? hx : 0.4, p.k === 'bench' || p.k === 'solar' ? hz : 0.4, 0, p.k === 'solar' ? 0.95 : 0.85);
          break;
        }
        case 'cannon':
        case 'turret':
        case 'trap':
          add(p, cx, cz, 0.36, 0.36, 0, 0.9);
          break;
        case 'tower':
          add(p, cx, cz, 0.3, 0.3, 0, 3.4);
          break;
        case 'sail':
        case 'lamp':
        case 'flag':
          add(p, cx, cz, 0.12, 0.12, 0, 2.5);
          break;
      }
    }
    this.boxCache = out;
    this.boxVer = this.ver;
    return out;
  }

  /* ------------------------------ rede/salvar ------------------------------ */
  serialize(): unknown[] {
    return this.pieces.map((p) => [p.id, PIECE[p.k].idx, p.x, p.z, p.lv, PIECE[p.k].slot === 'edge' ? p.ro | 16 : p.ro, Math.round(p.hp), p.d && Object.keys(p.d).length ? p.d : 0]);
  }
  static from(a: unknown): Raft {
    const r = new Raft();
    const old: RPiece[] = [];
    if (!Array.isArray(a)) return Raft.starter();
    for (const e of a) {
      if (!Array.isArray(e)) continue;
      const def = PIECES[Number(e[1])];
      if (!def) continue;
      const p: RPiece = { id: Number(e[0]) | 0, k: def.id, x: Number(e[2]) | 0, z: Number(e[3]) | 0, lv: Math.max(0, Math.min(MAX_LV - 1, Number(e[4]) | 0)), ro: def.slot === 'edge' ? ((Number(e[5]) | 0) & 16 ? (Number(e[5]) | 0) & 15 : 0) : (Number(e[5]) | 0) % 4, hp: Math.max(1, Number(e[6]) || def.hp) };
      if (e[7] && typeof e[7] === 'object') p.d = e[7] as PieceData;
      // peça repetida no mesmo lugar (dado estragado): fica a primeira
      const slot = def.slot === 'obj' ? r.obj[p.lv] : def.slot === 'edge' ? r.edge[p.lv] : r.surf[p.lv];
      if (slot.has(ck(p.x, p.z))) continue;
      if (def.slot === 'edge' && !p.ro) old.push(p);
      r.add(p);
    }
    // jogo salvo antigo (parede no meio da célula): vai para as bordas de fora do piso; no miolo, fica na borda −z
    for (const p of old) {
      let m = 0;
      for (const [bit, dx, dz] of N4) if (!r.surfAt(p.x + dx, p.z + dz, p.lv) && !r.edgeAt(p.x + dx, p.z + dz, p.lv)) m |= bit;
      p.ro = m && m !== 15 ? m : 1;
    }
    if (old.length) r.ver++;
    if (!r.tiles) return Raft.starter();
    return r;
  }
  /** aplica uma lista completa (convidado), mantendo os objetos para a malha comparar */
  load(a: unknown): void {
    const n = Raft.from(a);
    this.pieces = n.pieces;
    this.surf = n.surf;
    this.obj = n.obj;
    this.edge = n.edge;
    this.byId = n.byId;
    this.nextId = n.nextId;
    this.fell = [];
    this.ver++;
    this.hpVer++;
  }
}

function initData(k: PK): PieceData | undefined {
  switch (k) {
    case 'fire':
      return { lv: 1, fuel: 60, cook: [], done: [] };
    case 'purifier':
      return { fuel: 0, w: 0, wt: 0 };
    case 'desal':
      return { w: 0, wt: 0 };
    case 'greenhouse':
      return { g: 0, n: 0 };
    case 'cannon':
    case 'turret':
      return { cd: 0, yaw: 0 };
    case 'trap':
      return { cd: 0 };
    case 'planter':
      return { g: -1 };
    case 'chest':
    case 'net':
      return { bag: {} };
    case 'sail':
      return { on: false, yaw: 0 };
    case 'anchor':
    case 'lamp':
      return { on: k === 'lamp' };
    default:
      return undefined;
  }
}
export function rot(x: number, z: number, ro: number): [number, number] {
  const r = ((ro % 4) + 4) % 4;
  if (r === 0) return [x, z];
  if (r === 1) return [z, -x];
  if (r === 2) return [-x, -z];
  return [-z, x];
}
export const pieceBag = (p: RPiece): Bag => (p.d!.bag ??= {});
export function bagMove(from: Bag, to: Bag, id: ItemId, n: number): number {
  const m = Math.min(n, from[id] ?? 0);
  if (m <= 0) return 0;
  bagAdd(from, { [id]: m }, -1);
  bagAdd(to, { [id]: m });
  return m;
}

/* ============================== malhas ============================== */
interface PV {
  key: string;
  obj: THREE.Object3D;
  /** partes animadas */
  flame?: THREE.Mesh;
  light?: THREE.PointLight;
  cloth?: THREE.Mesh;
  plants?: THREE.Mesh;
  water?: THREE.Mesh;
  chain?: THREE.Mesh;
  glow?: THREE.Mesh;
  flagCloth?: THREE.Mesh;
  items?: THREE.Group;
  /** baú: tampa (dobradiça) */
  lid?: THREE.Object3D;
  /** vela: verga que gira com o vento (modelo novo) */
  swing?: THREE.Object3D;
  /** canhão/arpão: cabeça que gira */
  head?: THREE.Object3D;
}
let glassMat: THREE.MeshLambertMaterial | null = null;
// estacas, placa solar, bateria e lança-rede saíram daqui: agora têm modelo novo com versão de longe (props3)
const STATIC = new Set<PK>(['wall', 'rail', 'floor', 'roof', 'pillar', 'stairs', 'tower', 'bulwark']);
/** um molde por objeto (a geometria é montada uma vez); cada peça recebe um clone com as partes móveis achadas pelo nome */
const propT = new Map<string, Prop>();
function propOf(k: PropK, lv: number): Prop {
  const key = k + lv;
  let t = propT.get(key);
  if (!t) {
    t = buildProp(k, lv);
    if (t.lid) t.lid.name = 'p-lid';
    if (t.water) t.water.name = 'p-water';
    if (t.swing) t.swing.name = 'p-swing';
    if (t.cloth) t.cloth.name = 'p-cloth';
    propT.set(key, t);
  }
  const root = t.root.clone();
  const get = <T extends THREE.Object3D>(n: string, has: unknown) => (has ? (root.getObjectByName(n) as T) : undefined);
  return { root, lid: get<THREE.Group>('p-lid', t.lid), water: get<THREE.Mesh>('p-water', t.water), swing: get<THREE.Group>('p-swing', t.swing), cloth: get<THREE.Mesh>('p-cloth', t.cloth), flame: t.flame };
}
const geoCache = new Map<string, THREE.BufferGeometry>();
function cachedGeo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}
let fMat: THREE.SpriteMaterial | null = null;
function flameMat(): THREE.SpriteMaterial {
  return (fMat ??= new THREE.SpriteMaterial({ map: flameTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
}
let clothGeo: THREE.BufferGeometry | null = null;

export class RaftView {
  readonly group = new THREE.Group();
  private found: THREE.Mesh | null = null;
  private views = new Map<number, PV>();
  private ver = -1;
  private hpBucket = '';
  private lights = 0;
  /** peças paradas (parede, cerca, piso, telhado, pilar, escada, estacas): uma malha só (poucos desenhos mesmo com vários andares) */
  private stat: THREE.Mesh | null = null;
  private statKey = '';
  /** baú aberto agora (painel do baú aberto por mim): a tampa abre */
  openChest = -1;
  constructor(
    private raft: Raft,
    private maxLights: number,
  ) {
    initMats();
  }
  /** refaz o que mudou */
  sync(force = false): void {
    const r = this.raft;
    const bucket = r.pieces
      .filter((p) => p.k === 'found')
      .map((p) => Math.ceil((p.hp / r.maxHp(p)) * 4) + (p.d?.ar ? 'a' : ''))
      .join('');
    if (!force && r.ver === this.ver && bucket === this.hpBucket) return;
    if (force || r.ver !== this.ver || bucket !== this.hpBucket) this.rebuildFound();
    this.hpBucket = bucket;
    if (r.ver === this.ver && !force) return;
    this.ver = r.ver;
    this.rebuildStatic();
    const seen = new Set<number>();
    this.lights = 0;
    for (const p of r.pieces) {
      if (p.k === 'found' || STATIC.has(p.k)) continue;
      seen.add(p.id);
      const key = this.keyOf(p);
      const v = this.views.get(p.id);
      if (v && v.key === key) {
        if (v.light) this.lights++;
        continue;
      }
      if (v) this.drop(v);
      this.views.set(p.id, this.make(p, key));
    }
    for (const [id, v] of this.views)
      if (!seen.has(id)) {
        this.drop(v);
        this.views.delete(id);
      }
  }
  private keyOf(p: RPiece): string {
    let k = `${p.k}|${p.x}|${p.z}|${p.lv}|${p.ro}`;
    if (p.k === 'fire') k += '|' + (p.d?.lv ?? 1);
    return k;
  }
  private drop(v: PV): void {
    this.group.remove(v.obj);
    v.light?.dispose();
  }
  private rebuildStatic(): void {
    const r = this.raft;
    const list = r.pieces.filter((p) => STATIC.has(p.k));
    const key = list.map((p) => this.keyOf(p)).join(';');
    if (key === this.statKey) return;
    this.statKey = key;
    if (this.stat) {
      this.group.remove(this.stat);
      this.stat.geometry.dispose();
      this.stat = null;
    }
    if (!list.length) return;
    const geos = list.map((p) => {
      let g: THREE.BufferGeometry;
      let y = p.lv * FLOOR_H;
      if (p.k === 'wall' || p.k === 'rail') {
        const mask = p.ro & 15;
        g = cachedGeo(`${p.k}${mask}`, () => linkGeo(p.k as 'rail' | 'wall', mask)).clone();
      } else {
        g = cachedGeo(p.k, () => (p.k === 'floor' ? floorGeo() : p.k === 'stairs' ? stairsGeo() : p.k === 'roof' ? roofGeo() : pieceGeo(p.k))).clone();
        if (p.k === 'floor' || p.k === 'roof') y = (p.lv - 1) * FLOOR_H;
        if (p.ro) g.rotateY((-p.ro * Math.PI) / 2);
      }
      return g.translate(p.x * CELL, y, p.z * CELL);
    });
    this.stat = new THREE.Mesh(merge(geos), MAT.wood);
    this.stat.castShadow = this.stat.receiveShadow = true;
    this.group.add(this.stat);
  }
  private rebuildFound(): void {
    if (this.found) {
      this.group.remove(this.found);
      this.found.geometry.dispose();
    }
    const list: THREE.BufferGeometry[] = [];
    for (const p of this.raft.pieces) {
      if (p.k !== 'found') continue;
      const g = foundationGeo(Math.abs(p.x * 7 + p.z * 13) % 11, p.x, p.z);
      const k = p.hp / this.raft.maxHp(p);
      if (k < 0.99) {
        // estragado: mais escuro e avermelhado
        const c = g.getAttribute('color') as THREE.BufferAttribute;
        for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * (0.55 + k * 0.45), c.getY(i) * (0.45 + k * 0.55), c.getZ(i) * (0.45 + k * 0.55));
      }
      g.translate(p.x * CELL, 0, p.z * CELL);
      list.push(g);
      // borda que dá para o mar: tábua de saia até dentro d'água
      const sides: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let s = 0; s < 4; s++) if (!this.raft.isFound(p.x + sides[s][0], p.z + sides[s][1])) list.push(fasciaGeo(s, p.x * 3 + p.z * 5 + s).translate(p.x * CELL, 0, p.z * CELL));
      if (p.d?.ar) list.push(cachedGeo('armor', armorGeo).clone().translate(p.x * CELL, 0, p.z * CELL));
    }
    if (!list.length) return;
    this.found = new THREE.Mesh(merge(list), MAT.wood);
    this.found.castShadow = this.found.receiveShadow = true;
    this.group.add(this.found);
  }
  private make(p: RPiece, key: string): PV {
    const g = new THREE.Group();
    g.position.set(p.x * CELL, p.lv * FLOOR_H, p.z * CELL);
    g.rotation.y = (-p.ro * Math.PI) / 2;
    const v: PV = { key, obj: g };
    let pr: Prop | null = null;
    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material = MAT.wood) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      g.add(m);
      return m;
    };
    switch (p.k) {
      case 'net': {
        const geo = cachedGeo('net', () =>
          merge([box(CELL, 0.1, 0.1, '#a8703a', 0, 0.05, -CELL / 2), box(CELL, 0.1, 0.1, '#a8703a', 0, 0.05, CELL / 2), box(0.1, 0.1, CELL, '#a8703a', -CELL / 2, 0.05, 0), box(0.1, 0.1, CELL, '#a8703a', CELL / 2, 0.05, 0), cyl(0.18, 0.18, 0.5, '#ff8ab8', -CELL / 2, 0, -CELL / 2, 0, 0, Math.PI / 2, 6), cyl(0.18, 0.18, 0.5, '#ffd34a', CELL / 2, 0, CELL / 2, 0, 0, Math.PI / 2, 6)]),
        );
        mesh(geo, MAT.vc);
        const n = new THREE.Mesh(new THREE.PlaneGeometry(CELL, CELL), MAT.net);
        n.rotation.x = -Math.PI / 2;
        n.position.y = 0.02;
        g.add(n);
        v.items = new THREE.Group();
        g.add(v.items);
        break;
      }
      case 'chest':
      case 'purifier':
      case 'fire':
      case 'sail':
      case 'bench': {
        // modelos do lote de objetos (props.ts): de perto o novo, a partir de 13 m o antigo
        pr = propOf(p.k, p.k === 'fire' ? (p.d?.lv ?? 1) : 1);
        g.add(pr.root);
        if (pr.lid) v.lid = pr.lid;
        break;
      }
      default: {
        const lv = p.k === 'fire' ? (p.d?.lv ?? 1) : 0;
        const oldMat = p.k === 'flag' || p.k === 'purifier' || p.k === 'fire' || p.k === 'desal' || p.k === 'greenhouse' || p.k === 'cannon' || p.k === 'turret' ? MAT.vc : MAT.wood;
        // objeto refeito (kit de modelagem comum): de perto o novo; de longe o antigo
        const np = hasProp2(p.k) ? prop2(p.k, () => new THREE.Mesh(cachedGeo(`${p.k}${lv}`, () => pieceGeo(p.k, lv)), oldMat)) : null;
        if (np) g.add(np);
        else mesh(cachedGeo(`${p.k}${lv}`, () => pieceGeo(p.k, lv)), oldMat);
      }
    }
    if (p.k === 'fire') {
      const f = new THREE.Group();
      f.position.y = DECK + 0.06;
      const fm = flameMat();
      for (let i = 0; i < 4; i++) {
        const sp = new THREE.Sprite(fm);
        const k = i === 0 ? 1 : 0.62;
        sp.scale.set(0.5 * k, 0.9 * k, 1);
        sp.center.set(0.5, 0.05);
        sp.position.set(i === 0 ? 0 : Math.cos(i * 2.1) * 0.13, 0, i === 0 ? 0 : Math.sin(i * 2.1) * 0.13);
        f.add(sp);
      }
      g.add(f);
      v.flame = f as unknown as THREE.Mesh;
      if (this.lights < this.maxLights) {
        v.light = new THREE.PointLight('#ff9a40', 0, 9, 1.6);
        v.light.position.y = DECK + 0.9;
        g.add(v.light);
        this.lights++;
      }
      v.items = new THREE.Group();
      g.add(v.items);
    }
    if (p.k === 'lamp') {
      const gl = new THREE.Mesh(cachedGeo('lampglow', () => merge([box(0.12, 0.2, 0.12, '#fff1a0', 0, -0.03, 0), box(0.07, 0.1, 0.07, '#ffffff', 0, -0.04, 0)])), MAT.glow);
      gl.position.set(0.3, DECK + 1.3, 0);
      g.add(gl);
      v.glow = gl;
      if (this.lights < this.maxLights) {
        v.light = new THREE.PointLight('#ffd890', 0, 10, 1.5);
        v.light.position.set(0.3, DECK + 1.3, 0);
        g.add(v.light);
        this.lights++;
      }
    }
    if (p.k === 'sail') {
      clothGeo ??= (() => {
        const c = new THREE.PlaneGeometry(2.5, 3.2, 6, 6);
        const pos = c.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const y = pos.getY(i);
          pos.setZ(i, (1 - (x / 1.25) ** 2) * 0.45 * (1 - ((y - 0.2) / 1.8) ** 2));
        }
        c.computeVertexNormals();
        const col = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) {
          const stripe = Math.floor((pos.getY(i) + 1.6) / 0.8) % 2;
          col.set(stripe ? [1, 0.95, 0.85] : [1, 0.55, 0.7], i * 3);
        }
        c.setAttribute('color', new THREE.BufferAttribute(col, 3));
        return c;
      })();
      if (pr?.cloth && pr.swing) {
        v.cloth = pr.cloth;
        v.swing = pr.swing;
      } else {
        const cl = new THREE.Mesh(clothGeo, MAT.cloth);
        cl.position.set(0, DECK + 2.6, 0.25);
        g.add(cl);
        v.cloth = cl;
      }
    }
    if (p.k === 'greenhouse') {
      glassMat ??= new THREE.MeshLambertMaterial({ color: '#cfeeff', transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
      const dome = new THREE.Mesh(cachedGeo('ghGlass', () => new THREE.SphereGeometry(0.63, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.62, 1)), glassMat);
      dome.position.y = DECK + 0.33;
      dome.renderOrder = 2;
      g.add(dome);
      const pl = new THREE.Mesh(
        cachedGeo('ghPlants', () =>
          merge([
            ...[0, 1, 2, 3, 4].map((i) => sph(0.2, i % 2 ? '#4cc05a' : '#3aa84e', Math.cos(i * 1.26) * 0.3, 0.2, Math.sin(i * 1.26) * 0.3, 1, 1.5, 1, 6)),
            cyl(0.025, 0.03, 0.75, '#3a8a4a', 0, 0.38, 0, 0, 0, 0, 5),
            sph(0.22, '#4cc05a', 0, 0.78, 0, 1.3, 0.6, 1.3, 6),
            ...[0, 1, 2, 3].map((i) => sph(0.075, i % 2 ? '#ff5c6a' : '#ffd34a', Math.cos(i * 1.7 + 0.4) * 0.26, 0.36 + (i % 2) * 0.2, Math.sin(i * 1.7 + 0.4) * 0.26, 1, 1, 1, 6)),
          ]),
        ),
        MAT.vc,
      );
      pl.position.y = DECK + 0.32;
      g.add(pl);
      v.plants = pl;
    }
    if (p.k === 'cannon' || p.k === 'turret') {
      const kk = p.k;
      const oldHead = () => new THREE.Mesh(cachedGeo(kk + 'Head', () => headGeo(kk)), MAT.vc);
      const h = prop2(kk, oldHead, true) ?? oldHead();
      h.position.y = DECK + 0.76;
      h.traverse((o) => (o.castShadow = true));
      g.add(h);
      v.head = h;
    }
    if (p.k === 'planter') {
      const pl = new THREE.Mesh(cachedGeo('plants', () => merge([...[-0.3, 0, 0.3].flatMap((x) => [-0.3, 0.3].map((z) => sph(0.16, '#4cc05a', x, 0.15, z, 1, 1.4, 1, 6))), sph(0.08, '#c89a4a', 0.15, 0.05, 0.15, 1, 0.7, 1, 6)])), MAT.vc);
      pl.position.y = DECK + 0.38;
      g.add(pl);
      v.plants = pl;
    }
    if (p.k === 'purifier') {
      if (pr?.water) v.water = pr.water;
      else {
        const w = new THREE.Mesh(cachedGeo('purw', () => cyl(0.26, 0.26, 0.03, '#7fe8ff', 0, 0, 0, 0, 0, 0, 10)), MAT.water);
        w.position.y = DECK + 0.78;
        g.add(w);
        v.water = w;
      }
      const f = new THREE.Sprite(flameMat());
      f.center.set(0.5, 0.05);
      f.scale.set(0.25, 0.4, 1);
      f.position.y = DECK + 0.03;
      g.add(f);
      v.flame = f as unknown as THREE.Mesh;
    }
    if (p.k === 'anchor') {
      const c = new THREE.Mesh(cachedGeo('chain', () => cyl(0.03, 0.03, 1, '#6a6a7a', 0, -0.5, 0, 0, 0, 0, 4)), MAT.vc);
      c.position.set(0.75, DECK + 0.8, 0);
      g.add(c);
      v.chain = c;
    }
    if (p.k === 'flag') {
      const fc = new THREE.Mesh(
        cachedGeo('flagc', () => {
          const pg = new THREE.PlaneGeometry(1, 0.62, 5, 1).translate(0.5, 0, 0);
          const col = new Float32Array(pg.getAttribute('position').count * 3);
          for (let i = 0; i < col.length / 3; i++) col.set([1, 0.31, 0.64], i * 3);
          pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
          return pg;
        }),
        MAT.cloth,
      );
      fc.position.set(0.04, DECK + 2.25, 0);
      const face = new THREE.Mesh(cachedGeo('flagface', () => merge([sph(0.18, '#ffffff', 0.45, 0, 0.02, 1, 1, 0.15), sph(0.06, '#123a5c', 0.5, 0.03, 0.05, 1, 1, 0.3)])), MAT.vc);
      fc.add(face);
      g.add(fc);
      v.flagCloth = fc;
    }
    this.group.add(g);
    return v;
  }
  /** animação por quadro (fogo, vela, horta, água, rede) */
  animate(time: number, night: number, tier: number): void {
    for (const p of this.raft.pieces) {
      const v = this.views.get(p.id);
      if (!v) continue;
      const d = p.d;
      if (p.k === 'fire' && v.flame) {
        const lit = (d?.fuel ?? 0) > 0;
        const lv = d?.lv ?? 1;
        v.flame.visible = lit;
        const fl = 0.85 + Math.sin(time * 17 + p.id) * 0.08 + Math.sin(time * 29) * 0.05;
        v.flame.scale.set(0.75 + lv * 0.22, (0.75 + lv * 0.28) * (fl + 0.1), 1);
        v.flame.children.forEach((c, i) => {
          c.position.y = i ? Math.abs(Math.sin(time * (5 + i) + i)) * 0.05 : 0;
          (c as THREE.Sprite).scale.y = (i ? 0.56 : 0.9) * (0.85 + Math.sin(time * (13 + i * 4) + i) * 0.15);
        });
        if (v.light) v.light.intensity = lit ? (0.6 + night * 2.2) * (0.85 + lv * 0.2) * fl : 0;
        this.showItems(v, d?.cook?.map((c) => c[0]).concat(d?.done ?? []) ?? [], DECK + 0.62, 0.18);
      }
      if (p.k === 'purifier' && v.water && v.flame) {
        v.flame.visible = (d?.fuel ?? 0) > 0;
        v.water.visible = (d?.w ?? 0) > 0 || (d?.fuel ?? 0) > 0;
        v.water.position.y = DECK + 0.7 + Math.min(3, d?.w ?? 0) * 0.02 + Math.sin(time * 8) * 0.004;
        (v.water.material as THREE.MeshBasicMaterial).color.set((d?.w ?? 0) > 0 ? '#9af4ff' : '#4a9ac8');
      }
      if (p.k === 'lamp') {
        const on = d?.on !== false;
        if (v.light) v.light.intensity = on ? 0.4 + night * 2 : 0;
        if (v.glow) v.glow.visible = on;
      }
      if (p.k === 'sail' && v.cloth) {
        const on = !!d?.on;
        v.cloth.scale.y += ((on ? 1 : 0.18) - v.cloth.scale.y) * 0.1;
        const sy = (d?.yaw ?? 0) + (p.ro * Math.PI) / 2 + Math.sin(time * 1.3) * 0.03;
        if (v.swing) {
          // modelo novo: o pano mora na verga, que gira inteira; a altura é contada do convés
          v.cloth.position.y = 4.3 - v.cloth.scale.y * 1.6;
          v.swing.rotation.y = sy;
        } else {
          v.cloth.position.y = DECK + 4.3 - v.cloth.scale.y * 1.6;
          v.cloth.rotation.y = sy;
        }
        v.cloth.scale.z = on ? 1 + Math.sin(time * 2.1 + p.id) * 0.12 : 0.3;
      }
      if (p.k === 'greenhouse' && v.plants) {
        const s = (d?.n ?? 0) > 0 ? 1 : 0.35 + Math.min(1, d?.g ?? 0) * 0.65;
        v.plants.scale.set(s, s, s);
      }
      if (v.head) {
        const want = (d?.yaw ?? 0) + (p.ro * Math.PI) / 2;
        const cur = v.head.rotation.y;
        v.head.rotation.y = cur + Math.atan2(Math.sin(want - cur), Math.cos(want - cur)) * 0.2;
        // coice do tiro
        v.head.position.z += (0 - v.head.position.z) * 0.15;
      }
      if (p.k === 'planter' && v.plants) {
        const g = d?.g ?? -1;
        v.plants.visible = g >= 0;
        const s = Math.max(0.15, Math.min(1, g));
        v.plants.scale.set(s, s, s);
      }
      if (p.k === 'anchor' && v.chain) {
        const on = !!d?.on;
        v.chain.scale.y += ((on ? 3.5 : 0.4) - v.chain.scale.y) * 0.08;
      }
      if (p.k === 'flag' && v.flagCloth) v.flagCloth.rotation.y = Math.sin(time * 2.4 + p.id) * 0.35 + 0.3;
      if (p.k === 'net' && v.items) this.showItems(v, Object.keys(d?.bag ?? {}) as ItemId[], 0.12, 0.35);
      if (p.k === 'chest' && v.lid) {
        const want = p.id === this.openChest ? -1.75 : 0;
        const r = v.lid.rotation.x;
        if (Math.abs(want - r) > 0.002) v.lid.rotation.x = r + (want - r) * 0.18;
      }
      if (p.k === 'chest' && tier < 0) continue;
    }
  }
  private itemGeo = new Map<string, THREE.BufferGeometry>();
  private showItems(v: PV, ids: ItemId[], y: number, r: number): void {
    const g = v.items;
    if (!g) return;
    const key = ids.join(',');
    if (g.userData.k === key) return;
    g.userData.k = key;
    g.clear();
    ids.slice(0, 6).forEach((id, i) => {
      const col = ITEM_COL[id] ?? '#ffffff';
      let geo = this.itemGeo.get(col);
      if (!geo) {
        geo = merge([sph(0.1, col, 0, 0, 0, 1.6, 0.7, 1)]);
        this.itemGeo.set(col, geo);
      }
      const m = new THREE.Mesh(geo, MAT.vc);
      const a = (i / Math.max(1, ids.length)) * Math.PI * 2;
      m.position.set(Math.cos(a) * r * (ids.length > 1 ? 1 : 0), y, Math.sin(a) * r * (ids.length > 1 ? 1 : 0));
      g.add(m);
    });
  }
  dispose(): void {
    this.found?.geometry.dispose();
    this.stat?.geometry.dispose();
    for (const v of this.views.values()) this.drop(v);
    this.views.clear();
  }
}
const ITEM_COL: Partial<Record<ItemId, string>> = { fish: '#8ad0ff', fishc: '#ffad5a', bigfish: '#6aa8ff', bigfishc: '#ff9a3a', potato: '#d8b06a', potatoc: '#e8963a', wood: '#d8955a', plastic: '#7fd8ff', leaf: '#5cc85a', coco: '#8a5a32', rope: '#e8c27a', scrap: '#b8c4d8', seed: '#c89a4a', water: '#4fd8ff' };
