/* ============================================================
 *  GENTE — ELENCO: os 50 motoristas, 25 homens e 25 mulheres, com número, código, nome, rosto e corpo fixos. Todos
 *  inventados por nós. A ordem nunca muda: gente nova entra só no fim (o número fica gravado no jogo de quem escolheu).
 *  Mudou o visual de alguém? Refaça as fotos de perfil: scripts/people/retratos.mjs
 * ============================================================ */
import { TIOZAO, type Cloth, type Look, type Sex, type Traits } from './look';

export interface Driver {
  /** posição na lista */
  n: number;
  id: string;
  name: string;
  sex: Sex;
  age: number;
  /** degrau do corpo: 0 bem magro · 1 magro · 2 médio · 3 cheio · 4 gordo · 5 forte · 6 musculoso */
  corpo: number;
  look: Look;
}
const P = (id: string, name: string, corpo: number, look: Look): Omit<Driver, 'n'> => ({ id, name, sex: look.sex, age: look.age, corpo, look });
/** a escada de corpos: peso, força e o que muda na forma */
const CORPO: Record<Sex, [number, number, Traits][]> = {
  m: [
    [0.0, 0.04, { neckW: -0.55, cheek: -0.4, cheekIn: -0.4, fat: -0.35, shoulderW: -0.85, chestW: -0.7, vshape: -0.6, handSize: -0.1 }],
    [0.18, 0.28, { neckW: -0.25, cheek: -0.18, fat: -0.15, shoulderW: -0.45, chestW: -0.35, vshape: -0.25 }],
    [0.46, 0.42, { shoulderW: -0.15 }],
    [0.74, 0.25, { belly: 0.6, shoulderW: -0.15, cheek: 0.25, neckFat: 0.25, fat: 0.2, foreFat: 0.15 }],
    [1, 0.05, { belly: 1, shoulderW: -0.1, vshape: -0.7, hipW: 0.5, cheek: 0.6, neckFat: 0.7, fat: 0.6, foreFat: 0.4, neckW: 0.4, chestD: 0.2, fingerW: 0.35 }],
    [0.56, 0.82, { neckW: 0.35, shoulderW: 0.3, chestW: 0.2, jaw: 0.12, handSize: 0.15 }],
    [0.7, 1, { neckW: 0.85, shoulderW: 0.6, chestW: 0.6, chestD: 0.5, vshape: 0.75, jaw: 0.2, tone: 0.4, foreFat: 0.2, handSize: 0.25 }],
  ],
  f: [
    [0.0, 0.2, { cheek: -0.3, cheekIn: -0.25, fat: -0.25, neckW: -0.3, bust: -0.25 }],
    [0.2, 0.35, { cheek: -0.1, fat: -0.1, neckW: -0.2 }],
    [0.46, 0.42, { neckW: -0.15 }],
    [0.76, 0.25, { belly: 0.4, cheek: 0.28, neckFat: 0.25, fat: 0.2, hipW: 0.2, foreFat: 0.15 }],
    [1, 0.05, { belly: 0.95, vshape: -0.4, cheek: 0.6, neckFat: 0.65, fat: 0.6, hipW: 0.6, foreFat: 0.4, fingerW: 0.25 }],
    [0.5, 0.85, { shoulderW: 0.06, tone: 0.2 }],
    [0.62, 1, { neckW: 0.4, shoulderW: 0.45, chestW: 0.3, vshape: 0.45, tone: 0.45, foreFat: 0.15 }],
  ],
};
/** rosto de cada um a partir da semente da tabela. Esta conta não muda mais: mudar troca o rosto de quem já escolheu */
const TRACO = ['cheekBone', 'jaw', 'chinW', 'chinH', 'chinOut', 'noseW', 'noseTip', 'noseHump', 'nosePoint', 'noseFlare', 'lipUp', 'lipLow', 'mouthW', 'eyeSize', 'eyeGap', 'browAng', 'browOut', 'foreH', 'headW', 'headH'];
const FORMA = ['oval', 'round', 'square', 'rectangular', 'triangular', 'diamond'];
const TORTO = ['as-brown-1', 'as-cheek-2', 'as-eye-4', 'as-jaw-2', 'as-mouth-2', 'as-nose-4'];
function rosto(seed: number, m: boolean, age: number, mix: Look['mix']): Traits {
  let a = (seed * 2654435761) >>> 0;
  const r = (): number => { a = (a + 0x6d2b79f5) >>> 0; let v = Math.imul(a ^ (a >>> 15), 1 | a); v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v; return ((v ^ (v >>> 14)) >>> 0) / 4294967296; };
  const t: Traits = {};
  for (const n of TRACO) t[n] = (r() + r() - 1) * 0.55;
  t.eyeSize *= 0.5; t.headW *= 0.5; t.headH *= 0.6; t.eyeGap *= 0.6;
  t.noseW += mix[1] * 0.3; t.noseFlare += mix[1] * 0.2; t.lipUp += mix[1] * 0.2; t.lipLow += mix[1] * 0.25;
  t.cheekBone += mix[2] * 0.25; t.eyeFold = mix[2] * 0.25;
  if (!m) { t.jaw -= 0.18; t.chinW -= 0.14; t.browOut -= 0.15; t.noseW -= 0.06; t.lipUp += 0.16; t.lipLow += 0.14; t.eyeSize += 0.12; t.cheekBone += 0.1; t.neckW = -0.15; t.shoulderW = -0.12; t.hipW = 0.1 + 0.2 * r(); } else { t.jaw += 0.1; t.browOut += 0.1; }
  t[FORMA[Math.floor(r() * 6)]] = 0.14 + 0.26 * r();
  t[TORTO[Math.floor(r() * 6)]] = 0.17;
  t.mouthAng = 0.1 + 0.2 * r();
  if (age > 42) { const o = Math.min(1, (age - 42) / 24); t.eyeBag = 0.1 + 0.25 * o; t.laugh = 0.35 * o; t.neckFat = 0.22 * o; t.earLobe = 0.4 * o; t.eyeH = 0.15 * o; }
  return t;
}
/** povo: mistura herdada, tom de pele no meio da faixa, olho e cor de cabelo de costume */
const POVO = {
  sul: { mix: [0.95, 0.02, 0.03], tone: 0.07, eyes: 'azul', cor: '#8b6b47' },
  claro: { mix: [0.8, 0.1, 0.1], tone: 0.18, eyes: 'castanho', cor: '#4b3424' },
  moreno: { mix: [0.5, 0.32, 0.18], tone: 0.4, eyes: 'castanho', cor: '#2a1e18' },
  pardo: { mix: [0.34, 0.54, 0.12], tone: 0.56, eyes: 'castanho', cor: '#231914' },
  preto: { mix: [0.1, 0.86, 0.04], tone: 0.86, eyes: 'castanho', cor: '#191311' },
  indio: { mix: [0.22, 0.12, 0.66], tone: 0.42, eyes: 'castanho', cor: '#1d1714' },
  nikkei: { mix: [0.16, 0, 0.84], tone: 0.16, eyes: 'castanho', cor: '#1b1614' },
} satisfies Record<string, { mix: Look['mix']; tone: number; eyes: Look['eyes']; cor: string }>;
interface Ficha {
  /** cabelo (nulo = careca ou raspado), cor e quanto de grisalho */
  h: string | null;
  cor?: string;
  g?: number;
  tone?: number;
  eyes?: Look['eyes'];
  brow?: number;
  beard?: Omit<NonNullable<Look['beard']>, 'color'>;
  cap?: [string, string, string];
  /** cor da armação dos óculos */
  oc?: string;
  wear: Cloth[];
  smile?: number;
  t?: Traits;
}
const escuro = (c: string, k: number): string => '#' + [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
/** uma linha da tabela: código, nome, sexo, idade, degrau do corpo, altura, povo, semente do rosto e a ficha */
function N(id: string, name: string, sex: Sex, age: number, corpo: number, height: number, povo: keyof typeof POVO, seed: number, f: Ficha): Omit<Driver, 'n'> {
  const p = POVO[povo], [weight, muscle, forma] = CORPO[sex][corpo], cor = f.cor ?? p.cor;
  const traits = rosto(seed, sex === 'm', age, p.mix as Look['mix']);
  for (const q of [forma, f.t ?? {}]) for (const n in q) traits[n] = Math.max(-1, Math.min(1, (traits[n] ?? 0) + q[n]));
  return P(id, name, corpo, {
    sex, age, height, weight, muscle, mix: p.mix as Look['mix'], tone: f.tone ?? p.tone, traits, eyes: f.eyes ?? p.eyes,
    hair: f.h ? { id: f.h, color: cor, ...(f.g ? { grey: f.g } : {}) } : null,
    brow: { id: f.brow ?? (sex === 'm' ? seed % 3 : 1 + (seed % 3)), color: escuro(cor, povo === 'sul' ? 0.75 : 0.95) },
    ...(f.beard ? { beard: { color: escuro(cor, 0.88), grey: f.g ?? 0, ...f.beard } } : {}),
    ...(f.cap ? { cap: { a: f.cap[0], b: f.cap[1], c: f.cap[2] } } : {}),
    wear: [...f.wear, ...(f.oc ? [{ id: 'oculos', a: f.oc }] : [])],
    sun: sex === 'm' ? 0.45 : 0.3, smile: f.smile ?? 0.35,
  });
}
/* roupa: peça de cima, calça e calçado */
const camisa = (a: string, b?: string, print: Cloth['print'] = b ? 'xadrez' : 'liso', roll = 0.2, c = '#cfc6b4'): Cloth => ({ id: 'shirt', a, b, c, print, roll });
const top = (id: string, a: string, b?: string): Cloth => ({ id, a, ...(id === 'teef' || id === 'camisetam' ? { b, print: b ? ('listra' as const) : ('liso' as const) } : {}) });
const jeans = (a = '#b4b2ae'): Cloth[] => [{ id: 'jeans', a }, { id: 'bota', a: '#8d7a66' }];
const jeansT = (a = '#a9adb2'): Cloth[] => [{ id: 'jeans', a }, { id: 'shoes', a: '#7f786a' }];
const jeansF = (a = '#8d949c'): Cloth[] => [{ id: 'jeansf', a }, { id: 'botaf', a: '#8a7765' }];
const macacao = (a: string, b: string): Cloth[] => [{ id: 'macacao', a }, { id: 'camisetam', a: b, print: 'liso' }, { id: 'shoes', a: '#7b7468' }];
const RALA = { stubble: 0.4 }, CHEIA = { mous: 0.95, chin: 1, side: 0.95, stubble: 0.9, len: 0.0095 }, CAVA = { mous: 0.9, chin: 0.95, stubble: 0.5, len: 0.008 }, BIGODE = { mous: 1, stubble: 0.2, len: 0.0105 };
export const DRIVERS: Driver[] = [
  P('anisio', 'Anísio Prates', 3, TIOZAO),
  P('jussara', 'Jussara Menezes', 2, {
    sex: 'f', age: 36, height: 1.68, weight: 0.58, muscle: 0.45, mix: [0.42, 0.42, 0.16], tone: 0.42,
    traits: { cheekBone: 0.3, cheek: 0.3, jaw: -0.15, chinW: -0.2, neckW: -0.25, oval: 0.3, noseW: 0.25, noseTip: 0.15, noseFlare: 0.15, lipUp: 0.4, lipLow: 0.45, mouthW: 0.15, eyeSize: 0.15, eyeOut: 0.25, browAng: 0.15, hipW: 0.35, shoulderW: 0.2, bust: 0.2, mouthAng: 0.15, 'as-mouth-2': 0.2, 'as-brown-1': 0.2 },
    eyes: 'castanho', hair: { id: 'ponytail', color: '#4a3323' }, brow: { id: 3, color: '#4a372a' },
    wear: [{ id: 'shirt', a: '#8a7f6e', b: '#5d6468', print: 'listra', roll: 0.2 }, { id: 'jeans', a: '#a9adb2' }, { id: 'botaf', a: '#a08a70' }],
    sun: 0.45,
  }),
  P('wesley', 'Wesley Damasceno', 1, {
    sex: 'm', age: 24, height: 1.83, weight: 0.3, muscle: 0.4, mix: [0.12, 0.82, 0.06], tone: 0.86,
    traits: { headH: 0.2, cheekBone: 0.3, cheekIn: -0.2, jaw: 0.15, chinOut: 0.2, noseW: 0.35, noseFlare: 0.25, lipUp: 0.35, lipLow: 0.35, eyeSize: 0.15, earSize: 0.1, neckW: -0.15, vshape: 0.3, mouthAng: 0.1, 'as-eye-4': 0.15 },
    eyes: 'castanho', hair: null, brow: { id: 2, color: '#2c211b' },
    beard: { color: '#17110e', stubble: 0.22 }, cap: { a: '#5a4a44', b: '#5a4a44', c: '#3a322f' },
    wear: [{ id: 'macacao', a: '#6d7a80' }, { id: 'camisetam', a: '#7f776a', print: 'liso' }, { id: 'shoes', a: '#8b8378' }],
    sun: 0.2, arms: 0.25,
  }),
  P('ilse', 'Ilse Brandt', 3, {
    sex: 'f', age: 63, height: 1.6, weight: 0.62, muscle: 0.35, mix: [1, 0, 0], tone: 0.04,
    traits: { round: 0.35, cheek: 0.35, neckFat: 0.35, eyeBag: 0.25, noseHump: 0.15, nosePoint: 0.15, noseW: 0.1, laugh: 0.35, mouthAng: 0.25, mouthW: 0.1, lipUp: -0.2, earLobe: 0.4, belly: 0.25, hipW: 0.3, eyeH: 0.2, 'as-jaw-2': 0.2, 'as-brown-1': 0.2 },
    eyes: 'azul', hair: { id: 'coque', color: '#8a8177', grey: 0.6 }, brow: { id: 3, color: '#8a7d70' },
    wear: [{ id: 'sueter', a: '#7c8b86' }, { id: 'jeansf', a: '#8d949c' }, { id: 'botaf', a: '#8a7765' }],
    sun: 0.3,
  }),
  P('tobias', 'Tobias Quirino', 5, {
    sex: 'm', age: 45, height: 1.9, weight: 0.78, muscle: 0.85, mix: [0.2, 0.76, 0.04], tone: 0.68,
    traits: { square: 0.4, jaw: 0.35, chinW: 0.3, neckW: 0.5, neckFat: 0.3, foreH: 0.2, noseW: 0.4, noseVol: 0.25, noseFlare: 0.2, lipLow: 0.3, lipUp: 0.2, browOut: 0.35, eyeBag: 0.15, chestW: 0.3, shoulderW: 0.35, belly: 0.3, handSize: 0.3, fingerW: 0.35, foreFat: 0.2, mouthAng: 0.155, 'as-nose-4': 0.2, 'as-ear-2': 0.2 },
    eyes: 'castanho', hair: null, brow: { id: 0, color: '#2e231c' },
    beard: { color: '#2b211b', grey: 0.12, mous: 0.95, chin: 1, side: 0.9, stubble: 0.95, len: 0.0085 },
    wear: [{ id: 'shirt', a: '#55605f', print: 'liso', roll: 0.12 }, { id: 'jeans', a: '#7e8288' }, { id: 'bota', a: '#8d7a66' }],
    sun: 0.2, arms: 0.35,
  }),
  P('janaina', 'Janaína Cardoso', 2, {
    sex: 'f', age: 27, height: 1.56, weight: 0.42, muscle: 0.45, mix: [0.18, 0.12, 0.7], tone: 0.36,
    traits: { round: 0.35, cheekBone: 0.45, cheek: 0.25, noseW: 0.25, noseHump: 0.1, lipLow: 0.25, lipUp: 0.15, eyeSize: 0.12, eyeFold: 0.2, chinW: 0.1, mouthW: 0.1, mouthAng: 0.15, hipW: 0.1, 'as-mouth-2': 0.15, 'as-cheek-2': 0.15 },
    eyes: 'castanho', hair: { id: 'long01', color: '#2e231e' }, brow: { id: 1, color: '#3d2f27' },
    wear: [{ id: 'teef', a: '#7c5f50', print: 'liso' }, { id: 'jeansf', a: '#7d838b' }, { id: 'botaf', a: '#77695f' }],
    sun: 0.4,
  }),
  // homens
  N('genesio', 'Genésio Fialho', 'm', 61, 0, 1.72, 'moreno', 101, { h: 'curto', g: 0.75, beard: BIGODE, oc: '#3a2c22', wear: [camisa('#8d8a7c', '#6a7076', 'listra'), ...jeans('#9a938a')] }),
  N('caique', 'Caíque Rosendo', 'm', 22, 0, 1.79, 'pardo', 102, { h: 'cacheado', beard: { stubble: 0.12 }, wear: [{ id: 'polo', a: '#a86a3c' }, ...jeansT('#8c9198')], smile: 0.7 }),
  N('tadeu', 'Tadeu Vilhena', 'm', 48, 0, 1.85, 'claro', 103, { h: null, g: 0.35, beard: CAVA, wear: [camisa('#8a7a64'), ...jeans()] }),
  N('nivaldo', 'Nivaldo Peçanha', 'm', 39, 1, 1.7, 'preto', 104, { h: null, beard: BIGODE, cap: ['#7a3f34', '#c8bda6', '#43261f'], wear: [camisa('#5f6f7c'), ...jeans('#7e8288')] }),
  N('kenzo', 'Kenzo Arakaki', 'm', 31, 1, 1.74, 'nikkei', 105, { h: 'lado', oc: '#1f1f22', wear: [camisa('#7f8b93'), ...jeansT('#6f747b')] }),
  N('elpidio', 'Elpídio Serrano', 'm', 66, 1, 1.68, 'claro', 106, { h: 'calvo', cor: '#6d6258', g: 0.95, tone: 0.24, beard: { ...CHEIA, len: 0.011 }, wear: [camisa('#8f8a7a', '#5c625f', 'xadrez', 0.2), ...jeans('#8f8b84')] }),
  N('rubens', 'Rubens Távora', 'm', 44, 2, 1.76, 'claro', 107, { h: 'topete', g: 0.2, beard: RALA, wear: [camisa('#4f5f53', '#2b3230', 'xadrez', 0.3), ...jeans()] }),
  N('davi', 'Davi Quintela', 'm', 28, 2, 1.81, 'preto', 108, { h: 'crespo', beard: CAVA, oc: '#2b2422', wear: [{ id: 'polo', a: '#c9a24a' }, ...jeansT('#7d838b')] }),
  N('osmar', 'Osmar Bittar', 'm', 53, 2, 1.73, 'moreno', 109, { h: 'calvo', g: 0.4, beard: BIGODE, wear: [{ id: 'work', a: '#a39a86' }, ...jeans('#8d8a86')], t: { noseHump: 0.4, noseD: 0.3 } }),
  N('iuri', 'Iúri Caldas', 'm', 35, 2, 1.88, 'sul', 110, { h: 'lado', cor: '#a07a4c', eyes: 'verde', beard: { ...CHEIA, len: 0.008 }, wear: [{ id: 'polo', a: '#4a5a66' }, ...jeans('#a9adb2')] }),
  N('valdir', 'Valdir Moreno', 'm', 50, 3, 1.71, 'pardo', 111, { h: 'curto', g: 0.3, cap: ['#c2a35a', '#e1d8c2', '#4a3d22'], beard: RALA, wear: [camisa('#6d8a80'), ...jeans('#83878d')] }),
  N('breno', 'Breno Falcão', 'm', 33, 3, 1.77, 'claro', 112, { h: 'curto', cor: '#8a4a26', tone: 0.06, eyes: 'verde', beard: CHEIA, wear: [camisa('#3f5870', '#22303c', 'xadrez', 0.15), ...jeansT()], smile: 0.6 }),
  N('cicero', 'Cícero Amaral', 'm', 59, 3, 1.66, 'indio', 113, { h: 'curto', g: 0.55, tone: 0.5, wear: [...macacao('#8b7d62', '#c0b7a4')], smile: 0.6 }),
  N('juvenal', 'Juvenal Barreto', 'm', 55, 4, 1.74, 'preto', 114, { h: null, g: 0.6, beard: { ...CHEIA, len: 0.0085 }, wear: [camisa('#a7864a', undefined, 'liso', 0.3), ...jeans('#777a80')], smile: 0.8 }),
  N('leandro', 'Leandro Pestana', 'm', 37, 4, 1.8, 'claro', 115, { h: 'curto', cor: '#33251c', beard: CAVA, cap: ['#3c5a4c', '#d2cab6', '#22332b'], wear: [camisa('#6b6f78'), ...jeansT('#8f949b')] }),
  N('gumercindo', 'Gumercindo Rocha', 'm', 64, 4, 1.69, 'sul', 116, { h: 'lado', cor: '#b9b0a4', g: 0.9, eyes: 'azul', beard: BIGODE, oc: '#6a5a46', wear: [camisa('#b7ae98', '#7d8a90', 'listra', 0.25), ...jeans('#8a8784')] }),
  N('maikon', 'Maikon Duarte', 'm', 29, 4, 1.78, 'pardo', 117, { h: 'raspado', beard: { stubble: 0.55 }, wear: [...macacao('#4e6272', '#b2a895')], smile: 0.5 }),
  N('adailton', 'Adaílton Reis', 'm', 41, 5, 1.79, 'preto', 118, { h: 'crespo', beard: CHEIA, wear: [{ id: 'work', a: '#6c7f6e' }, ...jeans('#85898f')] }),
  N('werner', 'Werner Lauck', 'm', 47, 5, 1.91, 'sul', 119, { h: 'topete', cor: '#c0a071', g: 0.25, beard: { stubble: 0.3 }, wear: [{ id: 'work', a: '#6b7680' }, ...jeans()] }),
  N('jonas', 'Jonas Taborda', 'm', 30, 6, 1.83, 'moreno', 120, { h: 'raspado', beard: RALA, wear: [{ id: 'tee', a: '#d0c8b8' }, ...jeans('#7c8289')] }),
  N('ubirajara', 'Ubirajara Nunes', 'm', 38, 6, 1.76, 'indio', 121, { h: 'curto', wear: [{ id: 'tee', a: '#8a4f42' }, ...jeansT('#8d9299')] }),
  N('zaqueu', 'Zaqueu Cordeiro', 'm', 45, 6, 1.87, 'preto', 122, { h: null, beard: CAVA, oc: '#1d1d1f', wear: [{ id: 'tee', a: '#3e444c' }, ...jeans('#a19c94')] }),
  // mulheres
  N('neide', 'Neide Falcato', 'f', 58, 0, 1.61, 'moreno', 201, { h: 'chanel', g: 0.45, oc: '#5a3a34', wear: [{ id: 'sueter', a: '#96736a' }, ...jeansF()] }),
  N('luana', 'Luana Siqueira', 'f', 23, 0, 1.72, 'pardo', 202, { h: 'cacheado', cor: '#2f2019', wear: [top('teef', '#c39a4e'), ...jeansF('#7d838b')], smile: 0.7 }),
  N('mirtes', 'Mirtes Aragão', 'f', 67, 0, 1.58, 'claro', 203, { h: 'curto', cor: '#a49b90', g: 0.9, eyes: 'verde', wear: [camisa('#8f9aa0', '#c3bba9', 'listra'), ...jeansF('#9a9a98')] }),
  N('cintia', 'Cíntia Bastos', 'f', 34, 1, 1.66, 'claro', 204, { h: 'longo', cor: '#7a4a2c', tone: 0.1, eyes: 'mel', wear: [camisa('#5c7280', '#39464e'), ...jeansF()] }),
  N('yumi', 'Yumi Nakasone', 'f', 29, 1, 1.59, 'nikkei', 205, { h: 'chanel', oc: '#26222a', wear: [top('teef', '#8b8270', '#5b5a56'), ...jeansF('#6f757d')] }),
  N('rosane', 'Rosane Viegas', 'f', 49, 1, 1.7, 'preto', 206, { h: 'cacheado', g: 0.2, wear: [top('teef', '#7a4a52'), ...jeansF('#8b9199')] }),
  N('tais', 'Taís Monteiro', 'f', 26, 1, 1.75, 'sul', 207, { h: 'rabo', cor: '#b08c5a', cap: ['#7e8c93', '#e0dacb', '#454e54'], wear: [top('teef', '#d2cbbd'), ...jeansF('#98a0a8')], smile: 0.6 }),
  N('marli', 'Marli Queirós', 'f', 52, 2, 1.63, 'indio', 208, { h: 'longo', g: 0.3, wear: [...macacao('#7f6a55', '#b8ae9a')] }),
  N('dandara', 'Dandara Lopes', 'f', 31, 2, 1.69, 'preto', 209, { h: 'cacheado', wear: [camisa('#9c5a3c', undefined, 'liso', 0.15), ...jeansF('#787e86')], smile: 0.6 }),
  N('creuza', 'Creuza Batista', 'f', 56, 3, 1.57, 'pardo', 210, { h: 'coque', g: 0.35, oc: '#3a2a24', wear: [top('teef', '#5e7a72'), ...jeansF()], smile: 0.8 }),
  N('helga', 'Helga Steiner', 'f', 44, 3, 1.74, 'sul', 211, { h: 'chanel', cor: '#c2a274', wear: [camisa('#8c4f48', '#4b2f30'), ...jeansF('#8f969e')] }),
  N('priscila', 'Priscila Rangel', 'f', 35, 3, 1.65, 'moreno', 212, { h: 'longo', cor: '#3b271d', wear: [{ id: 'sueter', a: '#6f7f8a' }, ...jeansF('#767c84')] }),
  N('dalva', 'Dalva Pacheco', 'f', 60, 4, 1.6, 'preto', 213, { h: 'crespo', g: 0.8, wear: [camisa('#6b5a78', undefined, 'liso', 0.2), ...jeansF('#83888f')], smile: 0.7 }),
  N('shirley', 'Shirley Barbosa', 'f', 42, 4, 1.67, 'claro', 214, { h: 'chanel', cor: '#7b2f22', eyes: 'mel', wear: [top('teef', '#4d5a68'), ...jeansF()] }),
  N('odete', 'Odete Lacerda', 'f', 65, 4, 1.56, 'claro', 215, { h: 'coque', cor: '#b3aba0', g: 0.9, eyes: 'azul', oc: '#6d5148', wear: [camisa('#a58f74'), ...jeansF('#8f9196')] }),
  N('keila', 'Keila Fontes', 'f', 28, 4, 1.71, 'pardo', 216, { h: 'rabo', cor: '#2b1d18', cap: ['#8a4c3a', '#dccfb8', '#4a2a22'], wear: [...macacao('#5a6b63', '#c4baa6')] }),
  N('fabiana', 'Fabiana Morais', 'f', 37, 5, 1.7, 'moreno', 217, { h: 'rabo', wear: [top('teef', '#586a72'), ...jeansF('#878d95')] }),
  N('taina', 'Tainá Arruda', 'f', 25, 5, 1.64, 'indio', 218, { h: 'longo', wear: [camisa('#77806a', '#474e40'), ...jeansF('#737980')], smile: 0.5 }),
  N('solange', 'Solange Pires', 'f', 50, 5, 1.73, 'preto', 219, { h: 'crespo', g: 0.5, wear: [{ id: 'work', a: '#8d8672' }, ...jeansF('#7e848c')] }),
  N('barbara', 'Bárbara Vilar', 'f', 32, 6, 1.77, 'claro', 220, { h: 'chanel', cor: '#33241c', wear: [top('teef', '#8c3f3a'), ...jeansF('#8a9098')] }),
  N('josiane', 'Josiane Mattos', 'f', 40, 6, 1.68, 'preto', 221, { h: 'longo', wear: [top('teef', '#b7a98e'), ...jeansF('#70767e')], smile: 0.5 }),
  N('ivone', 'Ivone Sampaio', 'f', 46, 6, 1.8, 'sul', 222, { h: 'curto', cor: '#9a7a50', eyes: 'verde', oc: '#2d3440', wear: [camisa('#5d6b5a', undefined, 'liso', 0.1), ...jeansF('#8c929a')] }),
].map((d, n) => ({ ...d, n }));

export const driverOf = (n: number): Driver | undefined => DRIVERS[n];
export const driverById = (id: string): Driver | undefined => DRIVERS.find((d) => d.id === id);
/** quem pode ser contratado: todos menos o personagem do jogador */
export const hireable = (mine: string | null): Driver[] => DRIVERS.filter((d) => d.id !== mine);
/** a grade de escolha: só de um sexo, do mais magro ao gordo e daí ao musculoso */
export const escada = (sex: Sex): Driver[] => DRIVERS.filter((d) => d.sex === sex).sort((a, b) => a.corpo - b.corpo || a.look.weight - b.look.weight || a.n - b.n);
