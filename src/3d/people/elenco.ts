/* ============================================================
 *  GENTE — ELENCO DA ESTRADA: quem aparece fora da cabine. Policial, mochileiro, senhor, moça, operário, técnica,
 *  socorrista, passageiros e o motorista do ônibus. Todos inventados por nós; a semente muda pele, cabelo, rosto e cor da roupa.
 *    daEstrada('policial', 7)      a aparência de um deles
 *    passageiros(3, 10)            a turma do ônibus, ninguém repetido, com a bagagem e o jeito de cada um
 *  Regra do dono: nenhum motorista do jogador (cast.ts) aparece na estrada. `parecido()` mede; a prova confere todos.
 * ============================================================ */
import { DRIVERS } from './cast';
import type { Kit } from './kit';
import type { Cloth, Look, Sex, Traits } from './look';
import { sorte } from './tinta';

export const TIPOS = ['policial', 'mochileiro', 'senhor', 'moca', 'operario', 'tecnica', 'socorrista', 'motorista-onibus'] as const;
export type Tipo = (typeof TIPOS)[number];
type R = () => number;
const um = <T>(r: R, l: readonly T[]): T => l[Math.min(l.length - 1, Math.floor(r() * l.length))];
const entre = (r: R, a: number, b: number): number => a + (b - a) * r();
/** panos que são pintados por nós; os outros guardam a foto e só puxam a cor */
const TINGIDO = new Set(['shirt', 'work', 'tee', 'teef', 'jaqueta', 'camisetam', 'calca']);
const w = (id: string, a: string, o: Partial<Cloth> = {}): Cloth => ({ id, a, ...(TINGIDO.has(id) ? { print: 'liso' as const } : {}), ...o });

/** povo do Sul e de passagem: mistura, tom da pele e as cores de cabelo que combinam */
const POVO: { mix: [number, number, number]; tone: [number, number]; cabelo: string[]; crespo: number; olho: Look['eyes'][] }[] = [
  { mix: [0.94, 0.02, 0.04], tone: [0.04, 0.16], cabelo: ['#8a6a44', '#5d432e', '#a5834f', '#3f2d21'], crespo: 0.1, olho: ['castanho', 'verde', 'azul', 'mel'] },
  { mix: [0.7, 0.16, 0.14], tone: [0.2, 0.36], cabelo: ['#3a2a20', '#2a1f19', '#4d3626'], crespo: 0.25, olho: ['castanho', 'castanho', 'mel'] },
  { mix: [0.4, 0.46, 0.14], tone: [0.42, 0.58], cabelo: ['#251b16', '#2e211a'], crespo: 0.6, olho: ['castanho'] },
  { mix: [0.12, 0.84, 0.04], tone: [0.7, 0.92], cabelo: ['#191412', '#1f1815'], crespo: 0.95, olho: ['castanho'] },
  { mix: [0.3, 0.06, 0.64], tone: [0.26, 0.42], cabelo: ['#1f1916', '#29201b'], crespo: 0, olho: ['castanho'] },
];
/** peças de cabeça que não convivem: a prova em confere.ts preenche; a escolha respeita */
export const PROIBIDO: readonly [cabelo: string, oculos: boolean, cabeca: 'nada' | 'bone' | 'capacete'][] = [];
export const combina = (cabelo: string, oculos: boolean, cabeca: 'nada' | 'bone' | 'capacete'): boolean => !PROIBIDO.some((p) => p[0] === cabelo && p[1] === oculos && p[2] === cabeca);

interface Pedido { sex: Sex; idade: [number, number]; altura: [number, number]; peso?: [number, number]; forca?: [number, number]; povo?: number; cabelo?: string[]; oculos?: number; barba?: number; traits?: Traits; wear: Cloth[]; kit?: Kit; cap?: Look['cap'] }
const ROSTO = ['cheekBone', 'cheek', 'jaw', 'chinW', 'chinH', 'noseW', 'noseTip', 'noseHump', 'nosePoint', 'noseFlare', 'lipUp', 'lipLow', 'mouthW', 'eyeSize', 'eyeGap', 'eyeOut', 'browAng', 'browOut', 'foreH', 'earSize', 'headW', 'headH', 'neckW'];
const FORMA = ['oval', 'round', 'square', 'rectangular', 'triangular', 'diamond'];
const TORTO = ['as-brown-1', 'as-cheek-2', 'as-ear-2', 'as-eye-4', 'as-jaw-2', 'as-mouth-2', 'as-nose-4'];

/** a pessoa toda a partir do pedido e da sorte */
function pessoa(r: R, q: Pedido): Look {
  const m = q.sex === 'm', age = Math.round(entre(r, ...q.idade)), kid = age < 15, P = POVO[q.povo ?? um(r, [0, 0, 1, 1, 1, 2, 2, 3, 3, 4])];
  const traits: Traits = {};
  for (const n of ROSTO) traits[n] = +((r() + r() - 1) * (kid ? 0.14 : 0.42)).toFixed(3);
  traits.earSize = Math.min(0.15, traits.earSize);
  traits.noseW += P.mix[1] * 0.3; traits.noseFlare += P.mix[1] * 0.2; traits.lipLow += P.mix[1] * 0.25;
  if (!m) { traits.jaw -= 0.15; traits.neckW -= 0.2; traits.chinW -= 0.1; traits.hipW = entre(r, 0.05, 0.4); }
  traits[um(r, FORMA)] = entre(r, 0.1, 0.32);
  for (const n of [um(r, TORTO), um(r, TORTO)]) traits[n] = 0.16;
  traits.mouthAng = entre(r, 0.08, 0.2);
  if (age > 45) { const o = Math.min(1, (age - 45) / 22); traits.eyeBag = 0.12 + 0.2 * o; traits.laugh = 0.3 * o; traits.neckFat = 0.25 * o; traits.earLobe = 0.35 * o; }
  Object.assign(traits, q.traits);
  const grisa = age < 44 ? 0 : Math.min(0.92, ((age - 44) / 24) * entre(r, 0.8, 1.25)), crespo = r() < P.crespo;
  const oculos = r() < (q.oculos ?? 0), cabeca = q.kit?.capacete ? 'capacete' : q.cap ? 'bone' : 'nada';
  const lista = (q.cabelo ?? (m ? (crespo ? ['raspado', 'crespo', 'cacheado'] : age > 50 ? ['calvo', 'curto', 'lado', 'curto'] : ['curto', 'lado', 'topete', 'cacheado']) : crespo ? ['cacheado', 'coque', 'rabo'] : age > 58 ? ['chanel', 'coque', 'curto'] : ['rabo', 'longo', 'chanel', 'coque'])).filter((h) => combina(h, oculos, cabeca));
  const cor = um(r, P.cabelo), tone = +entre(r, ...P.tone).toFixed(3);
  const o: Look = {
    sex: q.sex, age, height: +entre(r, ...q.altura).toFixed(3), weight: +entre(r, ...(q.peso ?? [0.35, 0.62])).toFixed(3), muscle: +entre(r, ...(q.forca ?? (m ? [0.45, 0.75] : [0.35, 0.5]))).toFixed(3),
    mix: P.mix, tone, traits, eyes: um(r, P.olho),
    hair: { id: um(r, lista), color: cor, grey: +grisa.toFixed(2) || undefined }, brow: { id: um(r, m ? [0, 2] : [1, 3]), color: cor },
    wear: [...q.wear, ...(oculos ? [{ id: 'oculos', a: um(r, ['#2a2422', '#4a3428', '#5b5f66']) }] : [])], sun: entre(r, 0.1, 0.5), arms: m ? entre(r, 0.15, 0.5) : 0.05, smile: entre(r, 0.05, 0.2),
  };
  if (m && !kid && r() < (q.barba ?? 0.5)) {
    const t = r();
    o.beard = { color: cor, grey: grisa, ...(t < 0.45 ? { stubble: entre(r, 0.35, 0.7) } : t < 0.65 ? { mous: 0.95, stubble: 0.3, len: 0.009 } : { mous: 0.9, chin: 0.95, side: 0.85, stubble: 0.85, len: entre(r, 0.006, 0.01) }) };
  }
  if (q.cap) o.cap = q.cap;
  if (q.kit) o.kit = q.kit;
  return o;
}
const LIMAO = '#c3d62e', MARINHO = ['#26304a', '#222c42', '#2b3650'];

const RECEITA: Record<Tipo, (r: R, i: number) => Look> = {
  policial: (r, i) => { const a = um(r, MARINHO), m = i === 0 || r() < 0.65; return pessoa(r, {
    sex: m ? 'm' : 'f', idade: i ? [27, 50] : [36, 36], altura: m ? [1.76, 1.87] : [1.66, 1.75], peso: [0.42, 0.55], forca: [0.6, 0.85], povo: i ? undefined : 1, barba: 0, cabelo: m ? ['curto', 'raspado'] : ['coque', 'rabo'],
    wear: [w('work', a), w(m ? 'calca' : 'jeansf', a), w('bota', '#34322f')], cap: { a, b: a, c: a, escudo: true },
    kit: { colete: { a: LIMAO, vivo: '#23262a', bolsos: true, nome: ['POLÍCIA', 'RODOVIÁRIA'] }, cinto: { a: '#1b1c1f', util: true }, cargo: m } }); },
  mochileiro: (r, i) => { const c = um(r, ['#d39a2c', '#3f7f7a', '#b4583c', '#7b8b46']); return pessoa(r, {
    sex: 'm', idade: i ? [19, 32] : [26, 26], altura: [1.7, 1.84], peso: [0.38, 0.5], povo: i ? undefined : 0, barba: 0.7, cabelo: i ? undefined : ['cacheado'],
    wear: [w('tee', i ? c : '#d39a2c'), w('calca', um(r, ['#8b7d62', '#6f6c58', '#7d6a50'])), w('bota', '#b99a78')],
    kit: { mochila: um(r, [{ a: '#4f6b3a', b: '#34472a' }, { a: '#3f5a74', b: '#26384a' }, { a: '#8a4a34', b: '#4c2c22' }]), bermuda: true, cargo: true, meia: '#6b6a64' } }); },
  senhor: (r, i) => pessoa(r, {
    sex: 'm', idade: i ? [55, 72] : [62, 62], altura: [1.68, 1.8], peso: [0.58, 0.8], povo: i ? undefined : 0, barba: 1, cabelo: i ? undefined : ['lado'], oculos: i ? 0.4 : 0, traits: { belly: 0.35 },
    // xadrez miúdo de outra cor e sem boné: nada que lembre o Anísio
    wear: [w('shirt', um(r, ['#3f6a63', '#4c5f86', '#7a7a48', '#6d6f72']), { b: '#262b30', c: '#b9b6a6', print: 'xadrez', roll: 0.02 }), w('jeans', um(r, ['#b9c4d2', '#93a0b0'])), w('bota', '#a5825e')], kit: { cinto: { a: '#5b3a24' } } }),
  moca: (r, i) => pessoa(r, {
    sex: 'f', idade: i ? [21, 38] : [29, 29], altura: [1.6, 1.74], peso: [0.32, 0.5], povo: i ? undefined : 1, cabelo: i ? undefined : ['rabo'], oculos: i ? 0.25 : 0,
    wear: [w('teef', i ? um(r, ['#6f2438', '#2f5d62', '#a8573f', '#4d4a78', '#8a8f94']) : '#6f2438'), w('jeansf', um(r, ['#55565a', '#6c7a90'])), w('shoes', um(r, ['#5c5f66', '#8f8f8c']))] }),
  operario: (r, i) => { const a = um(r, ['#d9622a', '#cf5a2c']); return pessoa(r, {
    sex: 'm', idade: i ? [25, 55] : [41, 41], altura: [1.7, 1.85], peso: [0.45, 0.65], forca: [0.6, 0.85], povo: i ? undefined : 3, cabelo: ['curto', 'raspado', 'crespo'],
    wear: [w('work', a), w('calca', a), w('bota', '#6a5a4c')], kit: { macacao: true, capacete: um(r, ['#e0b02c', '#e0b02c', '#3a66a0']), luva: '#5d615f', cargo: true, sujo: entre(r, 0.35, 0.7) } }); },
  tecnica: (r, i) => { const a = um(r, MARINHO); return pessoa(r, {
    sex: 'f', idade: i ? [24, 46] : [31, 31], altura: [1.62, 1.74], peso: [0.38, 0.5], povo: i ? undefined : 0, cabelo: ['coque', 'rabo'], oculos: i ? 0.35 : 0,
    wear: [w('work', a), w('jeansf', '#5f7090'), w('botaf', '#7d6a58')], kit: { colete: { a: LIMAO, vivo: '#2d3034' }, capacete: '#e6e7e3', sujo: 0.12 } }); },
  socorrista: (r, i) => { const a = um(r, ['#8c2a2c', '#243252']), m = r() < 0.5; return pessoa(r, {
    sex: m ? 'm' : 'f', idade: i ? [24, 48] : [33, 33], altura: m ? [1.7, 1.84] : [1.6, 1.72], cabelo: m ? ['curto', 'lado', 'raspado'] : ['rabo', 'coque'], barba: 0.4,
    wear: [w('work', a), w('calca', a), w('bota', '#3a3733')], kit: { macacao: true, luva: '#5f86a8', cargo: true, sujo: 0.1 } }); },
  'motorista-onibus': (r, i) => pessoa(r, {
    sex: 'm', idade: i ? [38, 60] : [51, 51], altura: [1.68, 1.8], peso: [0.55, 0.72], povo: i ? undefined : 2, cabelo: ['curto', 'lado', 'calvo'], barba: 0.6, traits: { belly: 0.3 },
    wear: [w('shirt', '#a9bccb', { roll: 0.02 }), w('calca', '#27304a'), w('shoes', '#4a4642')], kit: { cinto: { a: '#1e1c1c' }, gravata: '#27304a' } }),
};
export function daEstrada(t: Tipo, semente = 0): Look {
  const r = sorte(semente * 7919 + t.length * 131 + t.charCodeAt(0) * 17 + 5);
  for (let i = 0; i < 9; i++) r();
  return RECEITA[t](r, semente);
}

export type Jeito = 'braco-cruzado' | 'cintura' | 'aponta' | 'maos-cabeca' | 'e-agora' | 'coca-barriga' | 'ajeita-calca' | 'coca-cabeca' | 'boceja' | 'filma' | 'relogio' | 'abana' | 'pula' | 'conversa' | 'sentado-mala' | 'motor';
export interface Passageiro {
  look: Look;
  /** movimentos que esta pessoa sabe, o primeiro é o preferido */
  jeitos: Jeito[];
  /** o que traz na mão */
  bagagem?: 'mala' | 'bolsa' | 'sacola' | 'violao';
  /** devagar na escada: 1 normal */
  passo: number;
  /** posição na lista de quem leva pela mão */
  mao?: number;
}
/** a turma do ônibus: cada vaga é um tipo de gente bem diferente da outra */
const TURMA: ((r: R) => Omit<Passageiro, 'mao'>)[] = [
  (r) => ({ jeitos: ['braco-cruzado', 'aponta'], passo: 1, look: pessoa(r, { sex: 'm', idade: [33, 40], altura: [1.8, 1.9], peso: [0.5, 0.62], forca: [0.85, 1], povo: 3, barba: 1, cabelo: ['raspado', 'crespo'], wear: [w('tee', um(r, ['#8f2f33', '#3a3d44'])), w('calca', '#6d6a5e'), w('shoes', '#b9b9b4')], kit: { bermuda: true, cargo: true, meia: '#c9c8c2' } }) }),
  (r) => ({ jeitos: ['abana', 'cintura'], bagagem: 'bolsa', passo: 0.62, look: pessoa(r, { sex: 'f', idade: [66, 74], altura: [1.5, 1.57], peso: [0.68, 0.8], povo: 0, cabelo: ['chanel', 'coque'], oculos: 1, wear: [w('shirt', '#a77f92', { b: '#e0cfd4', print: 'listra', roll: 0.05 }), w('calca', '#5b5560'), w('botaf', '#8a7765')] }) }),
  (r) => ({ jeitos: ['filma', 'e-agora'], passo: 1.15, look: pessoa(r, { sex: 'm', idade: [18, 21], altura: [1.74, 1.82], peso: [0.2, 0.32], forca: [0.3, 0.45], povo: 4, barba: 0, cabelo: ['topete'], wear: [w('jaqueta', um(r, ['#4b5b3c', '#3e4c66'])), w('camisetam', '#b9b7ae'), w('jeans', '#6f7a8c'), w('shoes', '#c9c5bb')] }) }),
  (r) => ({ jeitos: ['coca-barriga', 'ajeita-calca'], passo: 0.85, look: pessoa(r, { sex: 'm', idade: [47, 56], altura: [1.66, 1.73], peso: [0.86, 0.98], forca: [0.3, 0.45], povo: 1, cabelo: ['calvo'], barba: 0, traits: { belly: 0.75, neckFat: 0.4 }, wear: [w('shirt', '#c9c2a4', { b: '#6f7a58', print: 'listra', roll: 0.05 }), w('jeans', '#a9b4c4'), w('shoes', '#7a6a58')] }) }),
  (r) => ({ jeitos: ['cintura', 'aponta'], passo: 0.8, look: pessoa(r, { sex: 'f', idade: [30, 36], altura: [1.62, 1.68], peso: [0.45, 0.58], povo: 2, cabelo: ['rabo'], wear: [w('teef', um(r, ['#c7743c', '#3b7a78'])), w('jeansf', '#6b7b94'), w('shoes', '#a9a39a')] }) }),
  (r) => ({ jeitos: ['pula'], passo: 0.8, look: pessoa(r, { sex: r() < 0.5 ? 'f' : 'm', idade: [8, 9], altura: [1.24, 1.32], peso: [0.4, 0.5], forca: [0.3, 0.3], povo: 2, cabelo: ['cacheado'], wear: [w('tee', um(r, ['#d9a83a', '#5a86b0'])), w('jeans', '#7d8aa2'), w('shoes', '#b5654a')] }) }),
  (r) => ({ jeitos: ['relogio', 'boceja'], bagagem: 'mala', passo: 0.6, look: pessoa(r, { sex: 'm', idade: [70, 77], altura: [1.62, 1.7], peso: [0.25, 0.38], forca: [0.2, 0.3], povo: 1, cabelo: ['lado', 'calvo'], oculos: 1, barba: 1, wear: [w('sueter', '#5d6b58'), w('calca', '#77705f'), w('shoes', '#6a5442')] }) }),
  (r) => ({ jeitos: ['maos-cabeca', 'e-agora'], passo: 1.05, look: pessoa(r, { sex: 'f', idade: [22, 27], altura: [1.68, 1.76], peso: [0.28, 0.4], povo: 3, cabelo: ['cacheado'], wear: [w('jaqueta', '#a8924a'), w('camisetam', '#33363c'), w('jeansf', '#4c4f58'), w('botaf', '#5a463a')] }) }),
  (r) => ({ jeitos: ['conversa', 'braco-cruzado'], passo: 0.95, look: pessoa(r, { sex: 'f', idade: [42, 50], altura: [1.6, 1.66], peso: [0.55, 0.66], povo: 0, cabelo: ['longo'], oculos: 1, wear: [w('work', '#e0dcd0'), w('calca', '#3c3a44'), w('botaf', '#3f3632')], kit: { cinto: { a: '#6a452c' } } }) }),
  (r) => ({ jeitos: ['conversa', 'coca-cabeca', 'sentado-mala'], bagagem: 'violao', passo: 1.05, look: pessoa(r, { sex: 'm', idade: [25, 31], altura: [1.7, 1.78], peso: [0.4, 0.5], povo: 0, cabelo: ['longo', 'cacheado'], barba: 1, wear: [w('tee', '#46604f'), w('jeans', '#93a0b4'), w('bota', '#9a7a5c')], kit: { mochila: { a: '#6b5a44', b: '#40352a' } } }) }),
];
/** `n` passageiros e, no fim da lista, o motorista do ônibus */
export function passageiros(semente: number, n = 10): Passageiro[] {
  const r = sorte(semente * 104729 + 77), o: Passageiro[] = [];
  for (let i = 0; i < 12; i++) r();
  for (let i = 0; i < n; i++) { const p = TURMA[i % TURMA.length](r); if (p.jeitos[0] === 'pula') { p.look.eyes = o[i - 1]?.look.eyes ?? p.look.eyes; if (o[i - 1]) p.look.tone = o[i - 1].look.tone; } o.push(p); }
  const k = o.findIndex((p) => p.jeitos[0] === 'pula');
  if (k > 0) o[k].mao = k - 1;
  o.push({ look: daEstrada('motorista-onibus', semente), jeitos: ['motor', 'maos-cabeca'], passo: 1 });
  return o;
}

/** quanto duas pessoas se parecem, de 0 a 1: rosto, corpo, cabelo, cabeça e roupa */
export function parecido(a: Look, b: Look): number {
  const c = (h?: string): number[] => { const n = parseInt((h ?? '#000000').slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const cor = (p?: string, q?: string): number => { const x = c(p), y = c(q); return Math.max(0, 1 - Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) / 90); };
  const perto = (p: number, q: number, d: number): number => Math.max(0, 1 - Math.abs(p - q) / d);
  const rosto = perto(a.tone, b.tone, 0.3) * perto(a.age, b.age, 14) * perto(a.mix[0], b.mix[0], 0.5) * perto(a.mix[1], b.mix[1], 0.5) * (a.sex === b.sex ? 1 : 0);
  const cabelo = (a.hair?.id === b.hair?.id ? 0.5 : 0) + 0.5 * cor(a.hair?.color, b.hair?.color), topo = !a.cap !== !b.cap ? 0 : a.cap && b.cap ? cor(a.cap.b, b.cap.b) : 0.5;
  const top = (l: Look): Cloth => l.wear[0], roupa = (top(a).id === top(b).id ? 0.4 : 0) + (top(a).print === top(b).print ? 0.2 : 0) + 0.4 * cor(top(a).a, top(b).a);
  return rosto * 0.4 + rosto * cabelo * 0.15 + topo * 0.15 + roupa * 0.3;
}
/** o motorista do jogador mais parecido com esta pessoa */
export const pareceMotorista = (l: Look): { id: string; k: number } => DRIVERS.map((d) => ({ id: d.id, k: parecido(l, d.look) })).sort((p, q) => q.k - p.k)[0];
