/* ============================================================
 *  VÔLEI BLOOP — progresso: 3 espaços em localStorage['bw-volei'] e as regras da temporada.
 *  Temporada: 6 divisões; em cada uma, 5 jogos (todos contra todos). Os outros times também jogam
 *  entre si a cada rodada (resultado sorteado pela força, semente guardada). 1º ou 2º lugar = sobe.
 * ============================================================ */
import { TESTE } from '../../core/teste';
import { BALLS, DIVS, oppLevel, TEAMS, type TeamDef, UNIFORMS } from './data';
import { VENUES } from './arena/venues';

export interface Row {
  w: number;
  l: number;
  /** pontos feitos e sofridos */
  pf: number;
  pa: number;
}
export type Skill = 'speed' | 'jump' | 'power';
export interface VSave {
  v: 1;
  created: number;
  last: number;
  diff: 0 | 1 | 2;
  /** divisão e rodada atuais (0..5 / 0..4; rodada 5 = tabela fechada) */
  div: number;
  round: number;
  /** maior divisão alcançada (libera lugares) */
  best: number;
  season: number;
  seed: number;
  table: Record<string, Row>;
  /** troféus por divisão (quantas vezes ficou em 1º) */
  trophies: number[];
  medals: number;
  skill: Record<Skill, number>;
  balls: string[];
  unis: string[];
  ball: string;
  uni: string;
  num: number;
  tut: number;
  cam: 'tp' | 'tv' | 'fp';
  hlvl: 0 | 1 | 2;
  /** recordes dos desafios do treino */
  drills: Record<string, number>;
  st: { games: number; wins: number; pts: number; atk: number; ace: number; blk: number; dig: number; rally: number; sec: number };
  /** amistoso lembrado */
  q: { team: string; venue: string; len: 0 | 1 | 2 };
}
const KEY = 'bw-volei';
interface File {
  sel: number;
  s: (VSave | null)[];
}
export const newSave = (now = Date.now()): VSave => ({
  v: 1,
  created: now,
  last: now,
  diff: 0,
  div: 0,
  round: 0,
  best: 0,
  season: 1,
  seed: (now % 2147483000) | 1,
  table: {},
  trophies: [0, 0, 0, 0, 0, 0],
  medals: 0,
  skill: { speed: 0, jump: 0, power: 0 },
  balls: BALLS.filter((b) => !b.price).map((b) => b.id),
  unis: UNIFORMS.filter((b) => !b.price).map((b) => b.id),
  ball: 'classica',
  uni: 'faixa',
  num: 7,
  tut: 0,
  cam: 'tp',
  hlvl: 1,
  drills: {},
  st: { games: 0, wins: 0, pts: 0, atk: 0, ace: 0, blk: 0, dig: 0, rally: 0, sec: 0 },
  q: { team: 'gelatina', venue: 'praia', len: 0 },
});
const num = (v: unknown, a: number, b: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, Math.floor(v))) : d);
/** aceita save velho/estragado sem quebrar */
function fix(o: unknown): VSave | null {
  if (!o || typeof o !== 'object') return null;
  const r = o as Partial<VSave>;
  const n = newSave(num(r.created, 0, 4e12, Date.now()));
  const s: VSave = { ...n, ...r, v: 1, skill: { ...n.skill, ...r.skill }, st: { ...n.st, ...r.st }, q: { ...n.q, ...r.q }, drills: { ...r.drills }, table: { ...r.table } };
  s.diff = num(r.diff, 0, 2, 0) as 0 | 1 | 2;
  s.div = num(r.div, 0, 5, 0);
  s.round = num(r.round, 0, 5, 0);
  s.best = Math.max(s.div, num(r.best, 0, 5, 0));
  s.season = num(r.season, 1, 9999, 1);
  s.medals = num(r.medals, 0, 1e7, 0);
  s.num = num(r.num, 0, 99, 7);
  s.trophies = [0, 1, 2, 3, 4, 5].map((i) => num(r.trophies?.[i], 0, 9999, 0));
  for (const k of ['speed', 'jump', 'power'] as Skill[]) s.skill[k] = num(s.skill[k], 0, 5, 0);
  s.balls = BALLS.filter((b) => !b.price || r.balls?.includes(b.id)).map((b) => b.id);
  s.unis = UNIFORMS.filter((b) => !b.price || r.unis?.includes(b.id)).map((b) => b.id);
  if (!s.balls.includes(s.ball)) s.ball = 'classica';
  if (!s.unis.includes(s.uni)) s.uni = 'faixa';
  return s;
}
let mem: File | null = null;
function load(): File {
  if (mem) return mem;
  let f: Partial<File> = {};
  try {
    f = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<File>;
  } catch {
    /* estragado: começa limpo */
  }
  return (mem = { sel: num(f.sel, 0, 2, 0), s: [0, 1, 2].map((i) => fix(f.s?.[i])) });
}
function store(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(mem));
  } catch {
    /* sem espaço: segue na memória */
  }
}
export const slots = (): (VSave | null)[] => load().s;
export const selSlot = (): number => load().sel;
export function setSel(i: number): void {
  load().sel = i;
  store();
}
export function putSave(i: number, s: VSave | null): void {
  if (s) s.last = Date.now();
  load().s[i] = s;
  store();
}

/* ------------------------------ temporada ------------------------------ */
export const ME = 'eu';
export const ROUNDS = 5;
export const row = (s: VSave, id: string): Row => (s.table[id] ??= { w: 0, l: 0, pf: 0, pa: 0 });
/** adversário da rodada: do mais fraco ao mais forte */
export const rival = (s: VSave): TeamDef => TEAMS[s.div][Math.min(ROUNDS - 1, s.round)];
export function teamLevel(div: number, i: number): number {
  const [a, b] = DIVS[div].lvl;
  return a + ((b - a) * i) / (ROUNDS - 1);
}
export const rivalLevel = (s: VSave): number => oppLevel(teamLevel(s.div, Math.min(ROUNDS - 1, s.round)), s.diff);
/** nível de um time qualquer (amistoso) */
export function levelOf(id: string, diff: 0 | 1 | 2): number {
  for (let d = 0; d < 6; d++) {
    const i = TEAMS[d].findIndex((x) => x.id === id);
    if (i >= 0) return oppLevel(teamLevel(d, i), diff);
  }
  return 0.1;
}
export const stars = (id: string): number => 1 + Math.max(0, TEAMS.findIndex((d) => d.some((x) => x.id === id)));
function rng(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** lugar da rodada: um cenário da divisão (ou anterior) por rodada, sem repetir */
export function seasonVenue(s: VSave): string {
  const L = VENUES.filter((v) => v.div === s.div);
  // a final do Mundo é sempre na Grande Final
  if (s.div === 5 && s.round >= 4) return 'mundial';
  const M = s.div === 5 ? L.filter((v) => v.id !== 'mundial') : L;
  return M[(s.round * 2 + s.season * 3 + (s.seed % 7)) % M.length].id;
}
/** pontos por set em jogo de temporada */
export const seasonLen = (s: VSave): { to: number; sets: number } => (s.div >= 5 ? { to: 11, sets: 2 } : s.div >= 3 ? { to: 11, sets: 1 } : { to: s.div === 0 ? 7 : 9, sets: 1 });

function add(s: VSave, a: string, b: string, pa: number, pb: number): void {
  const A = row(s, a);
  const B = row(s, b);
  A.pf += pa;
  A.pa += pb;
  B.pf += pb;
  B.pa += pa;
  if (pa > pb) A.w++, B.l++;
  else B.w++, A.l++;
}
/** jogos entre os outros cinco nesta rodada (método do círculo com 6 vagas) */
function others(s: VSave, foe: number): [number, number][] {
  const o = [0, 1, 2, 3, 4].filter((i) => i !== foe);
  const k = s.round % 3;
  return k === 0 ? [[o[0], o[1]], [o[2], o[3]]] : k === 1 ? [[o[0], o[2]], [o[1], o[3]]] : [[o[0], o[3]], [o[1], o[2]]];
}
export function recordSeason(s: VSave, my: number, his: number): void {
  const T = TEAMS[s.div];
  const f = Math.min(ROUNDS - 1, s.round);
  add(s, ME, T[f].id, my, his);
  const r = rng(s.seed + s.season * 977 + s.div * 131 + s.round * 17);
  const { to } = seasonLen(s);
  for (const [a, b] of others(s, f)) {
    const pA = 1 / (1 + Math.exp((b - a) * 0.75));
    const w = r() < pA;
    const lo = Math.floor(to * (0.35 + r() * 0.5));
    add(s, T[a].id, T[b].id, w ? to : lo, w ? lo : to);
  }
  s.round++;
}
export interface Standing {
  id: string;
  r: Row;
}
export function standings(s: VSave): Standing[] {
  const L: Standing[] = [{ id: ME, r: row(s, ME) }, ...TEAMS[s.div].map((t) => ({ id: t.id, r: row(s, t.id) }))];
  return L.sort((a, b) => b.r.w - a.r.w || b.r.pf - b.r.pa - (a.r.pf - a.r.pa) || (a.id === ME ? -1 : 1));
}
export type SeasonEnd = 'up' | 'champ' | 'world' | 'again';
/** fecha a tabela: sobe (1º/2º), campeão da divisão (1º), campeão do mundo, ou tenta de novo */
export function closeSeason(s: VSave): { place: number; end: SeasonEnd; medals: number } {
  const place = standings(s).findIndex((x) => x.id === ME) + 1;
  const d = s.div;
  let end: SeasonEnd = 'again';
  let medals = 10;
  if (place === 1) {
    s.trophies[d]++;
    end = d === 5 ? 'world' : 'champ';
    medals = 40 + d * 20;
  } else if (place === 2 && d < 5) {
    end = 'up';
    medals = 25 + d * 12;
  }
  if (end !== 'again') {
    s.div = Math.min(5, d + 1);
    s.best = Math.max(s.best, s.div);
  }
  s.medals += medals;
  s.table = {};
  s.round = 0;
  s.season++;
  return { place, end, medals };
}
export const skillPrice = (lv: number): number => 25 + lv * 25;
export const unlockedVenue = (s: VSave, div: number): boolean => TESTE || div <= s.best;
