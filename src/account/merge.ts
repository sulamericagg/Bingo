/**
 * Juntar dois saves que mudaram em aparelhos diferentes (módulo puro: testado em scripts/test-merge.mjs).
 *
 *  - com a versão em comum (base): junta campo a campo; moedas e consumíveis somam o que cada um ganhou/gastou.
 *  - partidas inteiras (uma jangada, uma mina, um mundo) não se misturam: fica a mais avançada e a outra
 *    volta em `lost`, para virar cópia guardada. Nada some em silêncio.
 */
type J = null | boolean | number | string | J[] | { [k: string]: J };
type O = { [k: string]: J };
export interface Side {
  raw: string;
  /** última mudança (ms) */
  t: number;
}
export interface Merged {
  raw: string;
  /** versões inteiras que não entraram no resultado */
  lost: ('local' | 'cloud')[];
}

const isO = (v: unknown): v is O => !!v && typeof v === 'object' && !Array.isArray(v);
const eq = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);
const parse = (s: string | null | undefined): J | undefined => {
  try {
    return s === null || s === undefined ? undefined : (JSON.parse(s) as J);
  } catch {
    return undefined;
  }
};

/** Saldos: contam o que cada aparelho ganhou E gastou desde a base. */
const COUNTER = /^(coins|gems|tickets|fichas|shield|magnet|headstart|totalPlanets|totalPerfects|runs|gears|cash)$/;
/** aqui o menor é o certo */
const MIN = /^(firstSeen|created|bestInk)$/;
/** blocos que só fazem sentido inteiros: fica o do lado com o "dia/temporada" maior */
const BLOCK: [string, string[]][] = [
  ['dailyDay', ['dailyDay', 'dailyStreak', 'dailyScore', 'dailyTime']],
  ['missionsDay', ['missionsDay', 'missions']],
];

function merge(b: J | undefined, l: J | undefined, c: J | undefined, newer: 'l' | 'c', key = '', inBox = false): J | undefined {
  if (eq(l, c)) return l;
  if (b !== undefined && eq(l, b)) return c;
  if (b !== undefined && eq(c, b)) return l;
  if (l === undefined) return c;
  if (c === undefined) return l;
  if (typeof l === 'number' && typeof c === 'number') {
    if (MIN.test(key)) return Math.min(l, c);
    if (typeof b === 'number' && (COUNTER.test(key) || inBox)) return Math.max(0, b + (l - b) + (c - b));
    return Math.max(l, c);
  }
  if (typeof l === 'boolean' && typeof c === 'boolean') return b === undefined ? l || c : newer === 'l' ? l : c;
  if (Array.isArray(l) && Array.isArray(c)) {
    const prim = (a: J[]) => a.every((x) => x === null || typeof x !== 'object');
    if (prim(l) && prim(c)) {
      // listas de "tenho": união, menos o que um dos lados tirou de propósito. Listas de tamanho fixo (estrelas): maior de cada
      if (l.length === c.length && [...l, ...c].every((x) => typeof x === 'number') && !inList(l) && !/^(free|prem|seen|packs)$/.test(key)) return l.map((x, i) => Math.max(x as number, c[i] as number));
      const bs = new Set(Array.isArray(b) ? b : []);
      const cs = new Set(c);
      const ls = new Set(l);
      return [...new Set([...l, ...c])].filter((x) => !bs.has(x) || (ls.has(x) && cs.has(x)));
    }
    const idOf = (x: J) => (isO(x) ? (x.id ?? x.uid) : undefined);
    if ([...l, ...c].every((x) => idOf(x) !== undefined)) {
      const bm = new Map((Array.isArray(b) ? b : []).map((x) => [idOf(x), x]));
      const cm = new Map(c.map((x) => [idOf(x), x]));
      const lm = new Map(l.map((x) => [idOf(x), x]));
      const out: J[] = [];
      for (const id of new Set([...lm.keys(), ...cm.keys()])) {
        const bx = bm.get(id);
        const lx = lm.get(id);
        const cx = cm.get(id);
        if ((!lx || !cx) && bx !== undefined && eq(lx ?? cx, bx)) continue; // apagado de um lado e intocado do outro
        const m = merge(bx, lx, cx, newer);
        if (m !== undefined) out.push(m);
      }
      return out;
    }
    return l.length === c.length ? (newer === 'l' ? l : c) : l.length > c.length ? l : c;
  }
  if (isO(l) && isO(c)) {
    const bo = isO(b) ? b : undefined;
    // passes: temporadas diferentes não se misturam
    if (typeof l.season === 'number' && typeof c.season === 'number' && l.season !== c.season) return l.season > c.season ? l : c;
    const out: O = {};
    for (const k of new Set([...Object.keys(l), ...Object.keys(c)])) {
      const m = merge(bo?.[k], l[k], c[k], newer, k, key === 'boosts' || key === 'pantry');
      if (m !== undefined) out[k] = m;
    }
    for (const [lead, fields] of BLOCK) {
      const ln = l[lead];
      const cn = c[lead];
      if (typeof ln === 'number' && typeof cn === 'number' && ln !== cn) {
        const w = ln > cn ? l : c;
        for (const f of fields) if (w[f] !== undefined) out[f] = w[f];
      }
    }
    return out;
  }
  return newer === 'l' ? l : c;
}
/** ids/temporadas em lista (níveis resgatados etc.): valores crescentes e sem repetição */
const inList = (a: J[]): boolean => a.length > 0 && new Set(a).size === a.length && a.some((x) => (x as number) > 3);

/* ---------------- partidas inteiras ---------------- */

const PROG = /^(day|dia|night|noite|days|played|time|t|sold|vendido|xp|level|lvl|best|money|coins|cash|gold|ouro|done|stars|wins|mis|clock)$/i;
/** Quão avançada está uma partida: dias/ouro/nível contam mais; o tamanho desempata. */
export function progress(v: J | undefined): number {
  if (v === undefined || v === null) return -1;
  let s = 0;
  const walk = (x: J, d: number): void => {
    if (!isO(x) || d > 2) return;
    for (const [k, y] of Object.entries(x)) {
      if (typeof y === 'number' && PROG.test(k) && y > 0 && y < 1e11) s += Math.log2(1 + y) * (d === 0 ? 100 : 30);
      else if (isO(y)) walk(y, d + 1);
    }
  };
  walk(v, 0);
  return s + Math.log2(1 + JSON.stringify(v).length) * 20;
}
function pick(b: J | undefined, l: J | undefined, c: J | undefined): 'l' | 'c' {
  if (eq(l, c)) return 'l';
  if (b !== undefined && eq(l, b)) return 'c';
  if (b !== undefined && eq(c, b)) return 'l';
  if (vac(l)) return 'c';
  if (vac(c)) return 'l';
  return progress(l) >= progress(c) ? 'l' : 'c';
}
/** vaga vazia: null, ou { data: null } no Bloop Pink */
const vac = (x: J | undefined): boolean => x === undefined || x === null || (isO(x) && 'data' in x && x.data === null);
const real = (b: J | undefined, x: J | undefined): boolean => !vac(x) && !(b !== undefined && eq(x, b));

const WHOLE = /^(bw-garimpo-|bw-mundo-w:|bw-mundo-s|bw-floresta|noites-run$|db:)/;
/** chaves com vagas: caminho até as listas */
const SLOTS: Record<string, string[]> = { 'bw-pink': ['shop', 'factory', 'grocery'], 'bw-garimpo': [''], 'bw-ouro': ['slots'] };

/** Bloop Jangada: `world` é a vaga ativa repetida fora da lista, e `meta` acompanha cada vaga. */
function jangada(b: J | undefined, l: O, c: O, newer: 'l' | 'c'): Merged {
  const slotsOf = (o: J | undefined): J[] => {
    if (!isO(o)) return [];
    const a = Array.isArray(o.slots) ? [...o.slots] : [null, null, null];
    a[typeof o.slot === 'number' ? o.slot : 0] = o.world ?? null;
    return a;
  };
  const metaOf = (o: O, i: number): J => (Array.isArray(o.meta) ? (o.meta[i] ?? null) : null);
  const [bs, ls, cs] = [slotsOf(b), slotsOf(l), slotsOf(c)];
  const lost = new Set<'local' | 'cloud'>();
  const slots: J[] = [];
  const meta: J[] = [];
  for (let i = 0; i < 3; i++) {
    const w = pick(bs[i], ls[i], cs[i]);
    if (!eq(ls[i], cs[i]) && real(bs[i], w === 'l' ? cs[i] : ls[i])) lost.add(w === 'l' ? 'cloud' : 'local');
    slots.push((w === 'l' ? ls[i] : cs[i]) ?? null);
    meta.push(metaOf(w === 'l' ? l : c, i));
  }
  const strip = (o: J | undefined): O => (isO(o) ? Object.fromEntries(Object.entries(o).filter(([x]) => !/^(slots|meta|world|slot|diff)$/.test(x))) : {});
  const out = merge(isO(b) ? strip(b) : undefined, strip(l), strip(c), newer) as O;
  const n = newer === 'l' ? l : c;
  const at = typeof n.slot === 'number' ? n.slot : 0;
  const m = meta[at];
  return { raw: JSON.stringify({ ...out, slot: at, slots, meta, world: slots[at] ?? null, diff: (isO(m) ? m.diff : undefined) ?? n.diff ?? 1 }), lost: [...lost] };
}

/** `slot`: no resumo do Garimpo, a vaga acompanha o arquivo que venceu. */
export function mergeSave(k: string, baseRaw: string | null, local: Side, cloud: Side, slot?: (i: number) => 'l' | 'c' | undefined): Merged {
  const newer = local.t >= cloud.t ? 'l' : 'c';
  const l = parse(local.raw);
  const c = parse(cloud.raw);
  const b = parse(baseRaw);
  if (l === undefined || c === undefined) {
    if (l === undefined && c === undefined) return { raw: newer === 'l' ? local.raw : cloud.raw, lost: [newer === 'l' ? 'cloud' : 'local'] };
    return l === undefined ? { raw: cloud.raw, lost: [] } : { raw: local.raw, lost: [] };
  }
  if (WHOLE.test(k)) {
    const w = pick(b, l, c);
    return w === 'l' ? { raw: local.raw, lost: real(b, c) ? ['cloud'] : [] } : { raw: cloud.raw, lost: real(b, l) ? ['local'] : [] };
  }
  const lost = new Set<'local' | 'cloud'>();
  if (k === 'bw-jangada' && isO(l) && isO(c)) return jangada(b, l, c, newer);
  const lists = SLOTS[k];
  if (lists) {
    const slots = (bl: J | undefined, ll: J | undefined, cl: J | undefined): J[] => {
      const [ba, la, ca] = [bl, ll, cl].map((x) => (Array.isArray(x) ? x : []));
      return Array.from({ length: Math.max(la.length, ca.length) }, (_, i) => {
        const w = slot?.(i) ?? pick(ba[i], la[i], ca[i]);
        const other = w === 'l' ? ca[i] : la[i];
        if (!slot && real(ba[i], other) && !eq(la[i], ca[i])) lost.add(w === 'l' ? 'cloud' : 'local');
        return (w === 'l' ? la[i] : ca[i]) ?? null;
      });
    };
    if (lists[0] === '') return { raw: JSON.stringify(slots(b, l, c)), lost: [...lost] };
    if (isO(l) && isO(c)) {
      const strip = (o: J | undefined): O => (isO(o) ? Object.fromEntries(Object.entries(o).filter(([x]) => !lists.includes(x))) : {});
      const out = merge(isO(b) ? strip(b) : undefined, strip(l), strip(c), newer) as O;
      for (const f of lists) if (l[f] !== undefined || c[f] !== undefined) out[f] = slots(isO(b) ? b[f] : undefined, l[f], c[f]);
      return { raw: JSON.stringify(out), lost: [...lost] };
    }
  }
  const m = merge(b, l, c, newer);
  return { raw: typeof m === 'string' && l === m ? local.raw : JSON.stringify(m), lost: [] };
}
