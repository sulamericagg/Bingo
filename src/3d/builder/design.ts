/* ============================================================
 *  MONTAR MÁQUINAS — o PROJETO: peças na grade 3D, encaixe em todas as faces, espelho, corpos
 *  separados por peças móveis, validação e formato curto para salvar e mandar pela rede.
 *  Puro (sem three, sem DOM, sem jogo): roda igual no navegador, no servidor e em teste.
 *
 *  Corpo (b): as peças do corpo 0 são o chassi; o que nasce em cima de um rolamento, dobradiça,
 *  pistão ou engate ganha outro número e se mexe sozinho. Peças de corpos diferentes não grudam,
 *  mesmo encostadas: é o que deixa um braço dormir deitado sobre a caçamba sem travar.
 * ============================================================ */
import { aimUp, apply, dirOf, DIRS, mirrorRot, opp, ROT, rotSize, type V3 } from './grid';
import { isActor, isJoint, kind, PAINT, PARTS, type PartDef } from './parts';

export interface Part {
  /** índice em PARTS */
  k: number;
  /** canto menor da caixa (células; o plano do espelho é x = 0) */
  x: number;
  y: number;
  z: number;
  /** giro 0..23 (grid.ts) */
  r: number;
  /** cor (PAINT) */
  c: number;
  /** modo da peça (0 = automático) */
  m: number;
  /** canal: 0 = automático; 1..7 = botão que comanda (no botão: o canal dele) */
  ch: number;
  /** corpo */
  b: number;
}
export interface Design {
  v: 2;
  id: string;
  name: string;
  parts: Part[];
}

export const LIM = { x0: -8, x1: 8, y0: 0, y1: 16, z0: -16, z1: 16 } as const;
export const MAX_PARTS = 120;
export const MAX_BODIES = 8;

export const def = (p: { k: number }): PartDef => PARTS[p.k];
export const sizeOf = (p: { k: number; r: number }): V3 => rotSize(p.r, PARTS[p.k].size);
export const cloneDesign = (d: Design): Design => ({ ...d, parts: d.parts.map((p) => ({ ...p })) });
export const newDesign = (id = 'd' + Math.floor(Math.random() * 1e9).toString(36), name = ''): Design => ({ v: 2, id, name, parts: [] });

/** direção do "cima" da peça (índice de DIRS) */
export const upDir = (p: { r: number }): number => dirOf(apply(p.r, [0, 1, 0]));
/** lado de dentro da roda (encosta no chassi) */
export const innerDir = (p: { r: number }): number => dirOf(apply(p.r, [-1, 0, 0]));

const key = (x: number, y: number, z: number): number => (x + 32) | ((y + 32) << 7) | ((z + 64) << 14);

/** ocupação da grade; refeita a cada mudança (≤ 120 peças: barato) */
export class Grid {
  private m = new Map<number, number>();
  constructor(readonly d: Design) {
    d.parts.forEach((p, i) => this.put(p, i));
  }
  private put(p: Part, i: number): void {
    const s = sizeOf(p);
    for (let x = 0; x < s[0]; x++) for (let y = 0; y < s[1]; y++) for (let z = 0; z < s[2]; z++) this.m.set(key(p.x + x, p.y + y, p.z + z), i);
  }
  at(x: number, y: number, z: number): number {
    return this.m.get(key(x, y, z)) ?? -1;
  }
  /** vizinhos encostados na caixa: índice da peça e direção (da caixa para ela) */
  touching(p: { k: number; x: number; y: number; z: number; r: number }): { i: number; dir: number }[] {
    const s = sizeOf(p);
    const o = [p.x, p.y, p.z];
    const out: { i: number; dir: number }[] = [];
    const seen = new Set<number>();
    for (let dir = 0; dir < 6; dir++) {
      const v = DIRS[dir];
      const ax = v[0] ? 0 : v[1] ? 1 : 2;
      const u = (ax + 1) % 3;
      const w = (ax + 2) % 3;
      const c = [0, 0, 0];
      c[ax] = v[ax] > 0 ? o[ax] + s[ax] : o[ax] - 1;
      for (let a = 0; a < s[u]; a++)
        for (let b = 0; b < s[w]; b++) {
          c[u] = o[u] + a;
          c[w] = o[w] + b;
          const i = this.at(c[0], c[1], c[2]);
          if (i < 0 || seen.has(i * 6 + dir)) continue;
          seen.add(i * 6 + dir);
          out.push({ i, dir });
        }
    }
    return out;
  }
}

export type Why = 'full' | 'bounds' | 'busy' | 'side' | 'loose' | 'moving' | 'twoseats';

/** a face `dir` da peça aceita grudar? 0 = não, 1 = no mesmo corpo, 2 = é o lado que se mexe */
function face(p: { k: number; r: number }, dir: number): 0 | 1 | 2 {
  const d = PARTS[p.k];
  if (d.fn === 'wheel') return dir === innerDir(p) ? 1 : 0;
  if (isJoint(d.fn)) return dir === upDir(p) ? 2 : dir === opp(upDir(p)) ? 1 : 0;
  if (d.mount === 'face') return dir === upDir(p) ? 0 : 1;
  return 1;
}
/** corpo que o lado móvel da junta i carrega (-1 = nada ainda) */
export function childOf(g: Grid, i: number): number {
  const p = g.d.parts[i];
  const up = upDir(p);
  for (const t of g.touching(p)) {
    if (t.dir !== up) continue;
    const q = g.d.parts[t.i];
    if (q.b !== p.b && face(q, opp(up)) === 1) return q.b;
  }
  return -1;
}
const freeBody = (d: Design): number => {
  for (let b = 1; b < MAX_BODIES; b++) if (!d.parts.some((p) => p.b === b)) return b;
  return -1;
};

/** corpo preferido na hora de grudar: número do corpo, ANY = o que der, NEW = o lado que se mexe de uma junta */
export const ANY = -1;
export const NEW = -2;
/** corpo que a peça ganha quando é posta em cima da peça i, na face `dir` dela */
export function bodyOn(g: Grid, i: number, dir: number): number {
  const p = g.d.parts[i];
  if (!p) return ANY;
  if (face(p, dir) !== 2) return p.b;
  const c = childOf(g, i);
  return c < 0 ? NEW : c;
}
/** confere se a peça cabe e gruda; grava em `p.b` o corpo em que ela entrou */
export function check(g: Grid, p: Part, want = ANY): Why | null {
  const d = g.d;
  if (d.parts.length >= MAX_PARTS) return 'full';
  const s = sizeOf(p);
  if (p.x < LIM.x0 || p.y < LIM.y0 || p.z < LIM.z0 || p.x + s[0] > LIM.x1 || p.y + s[1] > LIM.y1 || p.z + s[2] > LIM.z1) return 'bounds';
  for (let x = 0; x < s[0]; x++) for (let y = 0; y < s[1]; y++) for (let z = 0; z < s[2]; z++) if (g.at(p.x + x, p.y + y, p.z + z) >= 0) return 'busy';
  const pd = PARTS[p.k];
  if (pd.fn === 'wheel' && innerDir(p) >> 1 !== 1) return 'side';
  if (pd.fn === 'seat' && d.parts.some((q) => PARTS[q.k].fn === 'seat')) return 'twoseats';
  if (!d.parts.length) {
    p.b = 0;
    return pd.fn === 'wheel' || isJoint(pd.fn) ? 'loose' : null;
  }
  const can: number[] = [];
  let mv = false;
  for (const t of g.touching(p)) {
    const q = d.parts[t.i];
    if (face(p, t.dir) !== 1) continue;
    const his = face(q, opp(t.dir));
    if (his === 1) can.push(q.b);
    else if (his === 2) {
      const c = childOf(g, t.i);
      if (c >= 0) can.unshift(c);
      else mv = true;
    }
  }
  if (want >= 0 && can.includes(want)) p.b = want;
  else if (mv && (want === NEW || want === ANY || !can.length)) {
    const b = freeBody(d);
    if (b < 0) return 'moving';
    p.b = b;
  } else if (can.length) p.b = can[0];
  else return pd.fn === 'wheel' ? 'side' : 'loose';
  return null;
}

/** cópia espelhada em x = 0 (null = a peça é o próprio espelho) */
export function mirrorPart(p: Part): Part | null {
  const s = sizeOf(p);
  const q = { ...p, x: -p.x - s[0], r: mirrorRot(p.r, PARTS[p.k].fn === 'wheel') };
  return q.x === p.x ? null : q;
}

/** posição da peça k encostada na face `dir` da célula (cx,cy,cz), centrada nela. r = giro escolhido */
export function snap(k: number, cx: number, cy: number, cz: number, dir: number, r: number): Part {
  const pd = PARTS[k];
  let rr = r;
  if (pd.mount === 'face') rr = aimUp(r, dir);
  else if (pd.mount === 'side') rr = dir === 3 ? 2 : 0;
  const s = rotSize(rr, pd.size);
  const v = DIRS[dir];
  const c = [cx, cy, cz];
  const o: V3 = [0, 0, 0];
  for (let a = 0; a < 3; a++) o[a] = v[a] > 0 ? c[a] + 1 : v[a] < 0 ? c[a] - s[a] : c[a] - ((s[a] - 1) >> 1);
  return { k, x: o[0], y: o[1], z: o[2], r: rr, c: pd.col ?? 0, m: 0, ch: 0, b: 0 };
}

/** peças que ficam sem ligação com o chassi (somem junto quando se tira uma) */
export function loose(d: Design): Set<number> {
  const g = new Grid(d);
  const root = d.parts.findIndex((p) => PARTS[p.k].fn === 'seat' && p.b === 0);
  const start = root >= 0 ? root : d.parts.findIndex((p) => p.b === 0);
  const ok = new Set<number>();
  if (start >= 0) {
    const st = [start];
    ok.add(start);
    while (st.length) {
      const i = st.pop()!;
      const p = d.parts[i];
      for (const t of g.touching(p)) {
        if (ok.has(t.i)) continue;
        const q = d.parts[t.i];
        const a = face(p, t.dir);
        const b = face(q, opp(t.dir));
        const link = a === 1 && b === 1 ? p.b === q.b : (a === 2 && b === 1) || (a === 1 && b === 2) ? p.b !== q.b : false;
        if (!link) continue;
        ok.add(t.i);
        st.push(t.i);
      }
    }
  }
  const out = new Set<number>();
  d.parts.forEach((_, i) => !ok.has(i) && out.add(i));
  return out;
}

const freeCh = (d: Design): number => {
  for (let c = 1; c < 8; c++) if (!d.parts.some((p) => PARTS[p.k].fn === 'button' && p.ch === c)) return c;
  return 0;
};
/** coloca (com o par espelhado, se `sym` e couber). Devolve quantas entraram; o motivo em `err` */
export function place(d: Design, p: Part, sym: boolean, err?: { e: Why | null }, want = ANY): number {
  const e = check(new Grid(d), p, want);
  if (err) err.e = e;
  if (e) return 0;
  if (PARTS[p.k].fn === 'button' && !p.ch) p.ch = freeCh(d);
  d.parts.push({ ...p });
  if (!sym) return 1;
  const q = mirrorPart(p);
  if (!q || PARTS[p.k].fn === 'seat' || check(new Grid(d), q, want)) return 1;
  if (PARTS[p.k].fn === 'button') q.ch = freeCh(d);
  d.parts.push(q);
  return 2;
}
/** par espelhado da peça i (-1 = não tem) */
export function twin(d: Design, i: number): number {
  const m = mirrorPart(d.parts[i]);
  return m ? d.parts.findIndex((q) => q.k === m.k && q.x === m.x && q.y === m.y && q.z === m.z) : -1;
}
/** tira a peça i, o par espelhado e tudo o que ficou solto. Devolve as peças retiradas */
export function removeAt(d: Design, i: number, sym: boolean): Part[] {
  const kill = new Set([i]);
  if (sym) {
    const j = twin(d, i);
    if (j >= 0) kill.add(j);
  }
  const out = d.parts.filter((_, n) => kill.has(n));
  d.parts = d.parts.filter((_, n) => !kill.has(n));
  const lo = loose(d);
  out.push(...d.parts.filter((_, n) => lo.has(n)));
  d.parts = d.parts.filter((_, n) => !lo.has(n));
  return out;
}

/** liga uma peça a um botão (ou solta, se já estava nele) */
export function link(d: Design, button: number, target: number): boolean {
  const b = d.parts[button];
  const q = d.parts[target];
  if (!b || !q || PARTS[b.k].fn !== 'button' || !isActor(PARTS[q.k].fn)) return false;
  if (!b.ch) b.ch = freeCh(d);
  q.ch = q.ch === b.ch ? 0 : b.ch;
  return true;
}
/** conta de peças por id */
export function bill(d: Design): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of d.parts) m.set(PARTS[p.k].id, (m.get(PARTS[p.k].id) ?? 0) + 1);
  return m;
}

/* ---------------- formato curto: 5 bytes por peça, em base64 ---------------- */
const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export function pack(d: Design): string {
  const by: number[] = [];
  for (const p of d.parts) {
    const lo = p.k | (p.r << 6) | (p.c << 11) | (p.m << 15) | (p.ch << 17);
    const hi = (p.x - LIM.x0) | (p.y << 4) | ((p.z - LIM.z0) << 8) | (p.b << 13);
    by.push(lo & 255, (lo >> 8) & 255, ((lo >> 16) & 15) | ((hi & 15) << 4), (hi >> 4) & 255, (hi >> 12) & 255);
  }
  let s = '';
  for (let i = 0; i < by.length; i += 3) {
    const n = by[i] | ((by[i + 1] ?? 0) << 8) | ((by[i + 2] ?? 0) << 16);
    const c = Math.min(4, Math.ceil(((by.length - i) * 8) / 6));
    for (let q = 0; q < c; q++) s += A64[(n >> (q * 6)) & 63];
  }
  return s;
}
export function unpack(s: string): Part[] {
  const by: number[] = [];
  for (let i = 0; i < s.length; i += 4) {
    let n = 0;
    const c = Math.min(4, s.length - i);
    for (let q = 0; q < c; q++) {
      const v = A64.indexOf(s[i + q]);
      if (v < 0) return [];
      n |= v << (q * 6);
    }
    for (let q = 0; q < Math.floor((c * 6) / 8); q++) by.push((n >> (q * 8)) & 255);
  }
  const out: Part[] = [];
  for (let i = 0; i + 4 < by.length; i += 5) {
    const lo = by[i] | (by[i + 1] << 8) | ((by[i + 2] & 15) << 16);
    const hi = (by[i + 2] >> 4) | (by[i + 3] << 4) | (by[i + 4] << 12);
    out.push({ k: lo & 63, r: (lo >> 6) & 31, c: (lo >> 11) & 15, m: (lo >> 15) & 3, ch: (lo >> 17) & 7, x: (hi & 15) + LIM.x0, y: (hi >> 4) & 15, z: ((hi >> 8) & 31) + LIM.z0, b: (hi >> 13) & 7 });
  }
  return out;
}
/** projeto como viaja e é salvo */
export interface Packed {
  v: 2;
  id: string;
  name: string;
  p: string;
}
export const toWire = (d: Design): Packed => ({ v: 2, id: d.id, name: d.name, p: pack(d) });
/** lê um projeto de fora (rede, memória do aparelho): peça inválida, sobreposta ou solta é jogada fora */
export function fromWire(o: unknown): Design | null {
  if (!o || typeof o !== 'object') return null;
  const w = o as Record<string, unknown>;
  if (w.v !== 2 || typeof w.p !== 'string' || w.p.length > MAX_PARTS * 7) return null;
  const d: Design = {
    v: 2,
    id: typeof w.id === 'string' && /^[a-z0-9-]{1,24}$/.test(w.id) ? w.id : 'd' + Math.floor(Math.random() * 1e6),
    name: typeof w.name === 'string' ? w.name.replace(/[<>&"]/g, '').slice(0, 18) : '',
    parts: [],
  };
  const raw = unpack(w.p).slice(0, MAX_PARTS);
  for (const p of raw) {
    if (p.k >= PARTS.length || p.r >= ROT.length || p.c >= PAINT.length) continue;
    const s = sizeOf(p);
    if (p.x + s[0] > LIM.x1 || p.y + s[1] > LIM.y1 || p.z + s[2] > LIM.z1) continue;
    if (PARTS[p.k].fn === 'wheel' && innerDir(p) >> 1 !== 1) continue;
    if (PARTS[p.k].fn === 'seat' && d.parts.some((q) => PARTS[q.k].fn === 'seat')) continue;
    d.parts.push(p);
  }
  const g = new Set<number>();
  d.parts = d.parts.filter((p) => {
    const s = sizeOf(p);
    const ks: number[] = [];
    for (let x = 0; x < s[0]; x++) for (let y = 0; y < s[1]; y++) for (let z = 0; z < s[2]; z++) ks.push(key(p.x + x, p.y + y, p.z + z));
    if (ks.some((k) => g.has(k))) return false;
    ks.forEach((k) => g.add(k));
    return true;
  });
  const lo = loose(d);
  d.parts = d.parts.filter((_, i) => !lo.has(i));
  return d.parts.length ? d : null;
}

/** monta um projeto escrito à mão: cada linha passa pela mesma regra de quem monta no dedo */
export type Line = [id: string, x: number, y: number, z: number, o?: { r?: number; c?: number; m?: number; ch?: number; one?: boolean; b?: number }];
export function fromLines(id: string, lines: Line[]): Design {
  const d = newDesign(id);
  for (const [pid, x, y, z, o] of lines) {
    const k = kind(pid);
    if (k < 0) throw new Error('peça desconhecida: ' + pid);
    const p: Part = { k, x, y, z, r: o?.r ?? 0, c: o?.c ?? PARTS[k].col ?? 0, m: o?.m ?? 0, ch: o?.ch ?? 0, b: 0 };
    const err = { e: null as Why | null };
    if (!place(d, p, !o?.one, err, o?.b ?? ANY)) throw new Error(`${id}: ${pid} em ${x},${y},${z} não encaixa (${err.e})`);
  }
  return d;
}
