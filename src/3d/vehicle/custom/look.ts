/** APARÊNCIA de um caminhão: só dados (vai no save e na rede). Cada campo é uma peça ou cor trocável. */
import type { Grille } from '../../../games/garimpo/models/semi';
import type { ChassisId, Finish, KitSpec, Pick } from '../kit/spec';
import type { Trinket } from './interior';
import type { FinishKind, FlipKind, Livery } from './paint';
import type { Quilt } from './soft';
import type { SteerModel } from './steer';
import type { InFinish, Layer } from './trim';
import type { NutModel, RimModel, TyreModel } from './tyre';

export interface TruckLook {
  // por fora
  finish: FinishKind;
  body: string;
  trim: string;
  livery: Livery;
  grille: Grille;
  tyre: TyreModel;
  rim: RimModel;
  rimColor: string;
  rimFinish: FinishKind;
  /** cor do farol e das luzes de teto */
  head: string;
  /** carroceria (kit/chassis.ts) */
  chassis: ChassisId;
  /* peças de encaixe do kit: 'id', 'id-c' (c = acabamento: p d c k a) ou 'nada' */
  antena: string;
  buzina: string;
  milha: string;
  parachoque: string;
  defletor: string;
  escape: string;
  tanque: string;
  saia: string;
  retrovisor: string;
  clima: string;
  pala: string;
  luzteto: string;
  paralama: string;
  // por dentro
  steer: SteerModel;
  steerColor: string;
  quilt: Quilt;
  seatMat: Layer;
  seat: string;
  core: string;
  stitch: string;
  piping: string;
  dash: string;
  dash2: string;
  wood: Layer;
  woodColor: string;
  roof: string;
  floor: string;
  curtain: string;
  /** números, ponteiros e luz do painel */
  nums: string;
  needle: string;
  led: string;
  trinket: Trinket;
  /* ---- cor e acabamento de tudo ('natural' = o da própria textura) ---- */
  trimFinish: FinishKind;
  /** segunda cor, que aparece no reflexo conforme o ângulo: por fora e por dentro */
  flip: string;
  flipK: FlipKind;
  inFlip: string;
  inFlipK: FlipKind;
  /** suspensão: altura da dianteira e da traseira em centímetros ('-10' a '42'; '0' = de fábrica) */
  /** carroceria em cima do quadro; 'nada' = cavalo que puxa carreta */
  bed: string;
  susF: string;
  susR: string;
  /** metal dos raios do volante, porta, tapete */
  spoke: string;
  door: string;
  mat: string;
  steerFin: InFinish;
  spokeFin: InFinish;
  stitchFin: InFinish;
  seatFin: InFinish;
  coreFin: InFinish;
  dashFin: InFinish;
  dash2Fin: InFinish;
  doorFin: InFinish;
  roofFin: InFinish;
  woodFin: InFinish;
  /** porca da roda e quebra-mato ('id-acabamento') */
  nut: NutModel;
  guard: string;
  /** texto da placa ('' = a da fila) e do letreiro do para-brisa ('nada' = sem; '_' vale espaço). Já filtrados */
  plate: string;
  sign: string;
  /** cabine: navegador e miudezas (bits.ts), ou 'nada' */
  gps: string;
  mug: string;
  glasses: string;
  dice: string;
  fob: string;
  px: string;
  strip: string;
  /** só dados: luva e pulseira (equipe do corpo), sons da buzina e do motor */
  hands: string;
  band: string;
  hornS: string;
  engS: string;
  /** adesivos e texturas, em código compacto (skin/data.ts); '' = sem nada */
  skin: string;
  /** pintura gasta: '0' nova … '100' queimada, enferrujada e amassada */
  age: string;
}
const PLAIN = { age: '0', bed: 'nada', nut: 'sext', guard: 'nada', plate: '', sign: 'nada', gps: 'fino', mug: 'nada', glasses: 'nada', dice: 'nada', fob: 'couro', px: 'nada', strip: 'nada', hands: 'nada', band: 'nada', hornS: 'padrao', engS: 'padrao', susF: '0', susR: '0', trimFinish: 'brilho', flip: '#7a3cff', flipK: 'nada', inFlip: '#7a3cff', inFlipK: 'nada', spoke: '#5f5e5c', mat: '#1b1c1e', steerFin: 'natural', spokeFin: 'natural', stitchFin: 'natural', seatFin: 'natural', coreFin: 'natural', dashFin: 'natural', dash2Fin: 'natural', doorFin: 'natural', roofFin: 'natural', woodFin: 'natural' } as const;
/** encaixes guardados no visual com o próprio nome (grade, roda e pneu já tinham campo) */
export const FITS = ['antena', 'buzina', 'milha', 'parachoque', 'defletor', 'escape', 'tanque', 'saia', 'retrovisor', 'clima', 'pala', 'luzteto', 'paralama'] as const;
export type Fit = (typeof FITS)[number];
export const FIN: Record<string, Finish> = { p: 'pintado', d: 'detalhe', c: 'cromado', k: 'preto', a: 'aco' };
export function pickOf(v: string): Pick | null {
  if (!v || v === 'nada') return null;
  const [id, f] = v.split('-');
  return { id, finish: FIN[f] };
}
type SusLook = { susF: string; susR: string; chassis?: string; bed?: string };
const high = (v: string, min = -0.1): number => Math.max(min, Math.min(0.42, (Number(v) || 0) / 100));
/** caminhão inteiro (carroceria própria): não puxa carreta */
export const wholeOf = (l: { chassis?: string; bed?: string }): boolean => l.chassis === 'toco' || (!!l.bed && l.bed !== 'nada');
/** visual → altura de cada eixo do caminhão em metros, já nos limites. Caminhão inteiro arqueia na própria traseira;
 *  cavalo fica reto na altura da frente, e quem arqueia é a carreta (cartSus) */
export const susOf = (l: SusLook): [number, number] => {
  const min = l.chassis === 'toco' ? -0.08 : -0.1;
  const f = high(l.susF, min);
  return [f, wholeOf(l) ? high(l.susR, min) : f];
};
/** altura da carreta no pino-rei e nas últimas rodas (m). Bitrem e tritrem (n > 1) não arqueiam */
export const cartSus = (l: SusLook, n = 1): [number, number] => {
  if (wholeOf(l)) return [0, 0];
  const f = high(l.susF);
  return [f, n > 1 ? f : high(l.susR)];
};
/** visual → peças do kit */
export function partsOf(l: TruckLook): KitSpec['parts'] {
  const o: KitSpec['parts'] = { grade: { id: l.grille, finish: 'preto' }, roda: { id: l.rim }, pneu: { id: l.tyre }, porca: { id: l.nut }, guarda: pickOf(l.guard), carroceria: pickOf(l.bed) };
  for (const k of FITS) o[k] = pickOf(l[k]);
  return o;
}
const FACTORY = { chassis: 'avancado', antena: 'chicote', buzina: 'dupla-c', milha: 'nada', parachoque: 'liso-p', defletor: 'alto-p', escape: 'curvo-c', tanque: 'aluminio-a', saia: 'nada', retrovisor: 'duplo-k', clima: 'nada', pala: 'fume-k', luzteto: 'ambar', paralama: 'arco-k' } as const;
export const LOOK_OLD: TruckLook = {
  finish: 'brilho', body: '#2f6f8f', trim: '#efe6d0', livery: 'faixas', grille: 'laminas', tyre: 'estrada', rim: 'aco', rimColor: '#d8d4c8', rimFinish: 'brilho', head: '#ffe2a8',
  steer: 'classico', steerColor: '#1c1d1f', quilt: 'gomos', seatMat: 'tecido', seat: '#4a4640', core: '#8a6a48', stitch: '#d9c9a4', piping: '#c79a4a', dash: '#2c2a28', dash2: '#4d4740', wood: 'plastico', woodColor: '#5c5348',
  roof: '#a89f90', floor: '#26282a', curtain: '#7a4a34', nums: '#f2ead2', needle: '#ff6a2a', led: '#ffb45a', trinket: 'nenhum', door: '#4d4740', skin: '', ...PLAIN, ...FACTORY,
};
export const LOOK_GOLD: TruckLook = {
  finish: 'metalica', body: '#e8a01c', trim: '#101013', livery: 'nobre', grille: 'colmeia', tyre: 'estrada', rim: 'liga', rimColor: '#e9ecee', rimFinish: 'espelho', head: '#fff6e4',
  steer: 'classico', steerColor: '#17181a', quilt: 'losango', seatMat: 'couro', seat: '#1a1a1c', core: '#5a2f18', stitch: '#f0a92a', piping: '#e8a01c', dash: '#242325', dash2: '#3a3735', wood: 'madeira', woodColor: '#b8693a',
  roof: '#c9bda8', floor: '#202224', curtain: '#5a1f18', nums: '#fff1cf', needle: '#ff7a1a', led: '#ffb032', trinket: 'pepita', door: '#3a3735', skin: '', ...PLAIN, ...FACTORY,
};
