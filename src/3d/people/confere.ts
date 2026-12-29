/* ============================================================
 *  GENTE — PROVA AUTOMÁTICA (só em desenvolvimento): cabelo × óculos × cabeça coberta, e ninguém da estrada igual a um
 *  motorista do jogador. Mede na malha pronta, sem foto:
 *   olho    fio na frente da íris                      haste   fio que atravessa a haste dos óculos
 *   chapeu  fio para fora do boné ou do capacete       pele    fio que entra na pele e some
 * ============================================================ */
import { DRIVERS } from './cast';
import { loadPack } from './data';
import { combina, daEstrada, parecido, passageiros, TIPOS } from './elenco';
import { penteado, PENTEADOS } from './fios';
import type { Look } from './look';
import { build, pieces, type Part, type Shape } from './shape';

type V3 = [number, number, number];
/** pontos espalhados pelos triângulos de uma peça, a cada `d` metros */
function pontos(p: Part, d: number, ok: (q: V3) => boolean = () => true): V3[] {
  const o: V3[] = [], I = p.ix[0], v = (i: number): V3 => [p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]];
  for (let t = 0; t < I.length; t += 3) {
    const a = v(I[t]), b = v(I[t + 1]), c = v(I[t + 2]), L = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]), Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2])), n = Math.max(1, Math.ceil(L / d));
    for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) { const q = [0, 1, 2].map((k) => a[k] + ((b[k] - a[k]) * i + (c[k] - a[k]) * j) / n) as V3; if (ok(q)) o.push(q); }
  }
  return o;
}
export interface Medida { olho: number; haste: number; chapeu: number; fios: number }
export function mede(sh: Shape, l: Look): Medida {
  const f = sh.parts.find((p) => p.id === 'fios'), J = (n: string): V3 => sh.joints.find((j) => j.n === n)!.at, o: Medida = { olho: 0, haste: 0, chapeu: 0, fios: 0 };
  if (!f || !f.ix[0].length) return o;
  const L = J('eyeL'), R = J('eyeR'), P = pontos(f, 0.004);
  o.fios = f.ix[0].length / 3;
  for (const q of P) for (const e of [L, R]) if (q[2] > e[2] && Math.hypot(q[0] - e[0], (q[1] - e[1]) * 1.15) < 0.0125) o.olho++;
  const c: V3 = [0, L[1] + 0.03, sh.joints.find((j) => j.n === 'head')!.at[2] + 0.01];
  const oc = sh.parts.find((p) => p.id === 'oculos');
  if (oc) {
    // haste: só o que passa do canto do olho para trás; o fio tem de estar por fora (cobre) ou longe
    const cel = new Map<string, V3[]>(), k = (q: V3, a = 0, b = 0, d = 0): string => `${Math.floor(q[0] / 0.004) + a},${Math.floor(q[1] / 0.004) + b},${Math.floor(q[2] / 0.004) + d}`;
    for (const q of pontos(oc, 0.0015, (v) => v[2] < L[2] - 0.012)) { const e = k(q); cel.set(e, [...(cel.get(e) ?? []), q]); }
    for (const q of P) {
      let hit = false;
      for (let i = 0; i < 27 && !hit; i++) for (const h of cel.get(k(q, (i % 3) - 1, (((i / 3) | 0) % 3) - 1, ((i / 9) | 0) - 1)) ?? []) if (Math.hypot(h[0] - q[0], h[1] - q[1], h[2] - q[2]) < 0.0012 && Math.abs(q[0]) <= Math.abs(h[0]) + 0.0003) { hit = true; break; }
      if (hit) o.haste++;
    }
  }
  const ch = sh.parts.find((p) => p.id === 'bone' || p.id === 'k-capacete');
  if (ch) {
    // casco: raio mais de fora em cada direção; fio além dele, acima da borda, aparece
    const NA = 72, NE = 30, g = new Float32Array(NA * NE), i = (q: V3): [number, number] => { const x = q[0] - c[0], y = q[1] - c[1], z = q[2] - c[2], r = Math.hypot(x, y, z); return [Math.floor(((Math.atan2(x, z) / Math.PI + 1) / 2) * (NA - 0.01)) + NA * Math.floor(((Math.asin(y / r) / Math.PI) + 0.5) * (NE - 0.01)), r]; };
    let base = 9;
    for (const q of pontos(ch, 0.003)) { const [a, r] = i(q); g[a] = Math.max(g[a], r); base = Math.min(base, q[1]); }
    for (const q of P) { const [a, r] = i(q); if (g[a] && q[1] > base + 0.02 && r > g[a] + 0.0015) o.chapeu++; }
  }
  void l;
  return o;
}
/** quanto é aceitável antes de proibir */
const LIMITE = { olho: 0, haste: 6, chapeu: 10 };
export interface Caso extends Medida { rosto: string; cabelo: string; oculos: boolean; cabeca: 'nada' | 'bone' | 'capacete'; ok: boolean }
const BONE = { a: '#5b6d62', b: '#a7a08c', c: '#2e3533' };
export const veste = (l: Look, cabelo: string, oculos: boolean, cabeca: Caso['cabeca']): Look => {
  const { cap: _c, ...k } = l;
  return { ...k, hair: { id: cabelo, color: l.hair?.color ?? l.brow.color, grey: l.hair?.grey }, wear: [...l.wear.filter((w) => w.id !== 'oculos'), ...(oculos ? [{ id: 'oculos', a: '#2a2422' }] : [])], ...(cabeca === 'bone' ? { cap: BONE } : {}), kit: cabeca === 'capacete' ? { ...l.kit, capacete: '#e0b02c' } : l.kit && { ...l.kit, capacete: undefined } };
};
/** todas as combinações, em rostos de formas diferentes */
export async function combinacoes(rostos: [string, Look][] = [...DRIVERS.map((d): [string, Look] => [d.id, d.look]), ['mochileiro', daEstrada('mochileiro')], ['tecnica', daEstrada('tecnica')]]): Promise<Caso[]> {
  const P = await loadPack(), o: Caso[] = [];
  for (const [rosto, l] of rostos) for (const cabelo of PENTEADOS) for (const oculos of [false, true]) for (const cabeca of ['nada', 'bone', 'capacete'] as const) {
    const q = veste(l, cabelo, oculos, cabeca);
    await P.need(pieces(q));
    const m = mede(build(P, q), q);
    o.push({ rosto, cabelo, oculos, cabeca, ...m, ok: m.olho <= LIMITE.olho && m.haste <= LIMITE.haste && m.chapeu <= LIMITE.chapeu });
  }
  return o;
}
/** erros de elenco: gente da estrada parecida com motorista do jogador, repetida, ou com combinação proibida */
export function elencoCerto(n = 40): string[] {
  const e: string[] = [];
  const olha = (nome: string, l: Look): void => {
    for (const d of DRIVERS) { const k = parecido(l, d.look); if (k > 0.62) e.push(`${nome} lembra ${d.id} (${k.toFixed(2)})`); }
    if (!combina(penteado(l.hair?.id ?? 'raspado'), l.wear.some((w) => w.id === 'oculos'), l.kit?.capacete ? 'capacete' : l.cap ? 'bone' : 'nada')) e.push(`${nome}: combinação proibida`);
  };
  for (const t of TIPOS) for (let s = 0; s < n; s++) olha(`${t} ${s}`, daEstrada(t, s));
  for (let s = 0; s < n; s++) {
    const L = passageiros(s, 10);
    L.forEach((p, i) => { olha(`passageiro ${s}/${i}`, p.look); for (let j = 0; j < i; j++) { const k = parecido(p.look, L[j].look); if (k > 0.7) e.push(`turma ${s}: ${i} igual a ${j} (${k.toFixed(2)})`); } });
  }
  return e;
}
