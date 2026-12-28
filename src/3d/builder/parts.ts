/* ============================================================
 *  MONTAR MÁQUINAS — catálogo de peças (dados puros: sem three, sem DOM, sem jogo).
 *  Grade 3D com célula de U metros. Tamanho = [largura x, altura y, comprimento z] em células.
 *  Eixos: +z frente, +y cima, +x esquerda de quem dirige (os mesmos de src/3d/vehicle e src/3d/model).
 *  A ORDEM da lista é o formato salvo: peça nova entra no fim, nunca no meio.
 *  O jogo decide preço, nível e quais peças aparecem (ver docs/MONTAR.md).
 * ============================================================ */
import { t } from '../../i18n';

/** tamanho da célula (m) */
export const U = 0.4;

export type PartCat = 'base' | 'forma' | 'roda' | 'motor' | 'cabine' | 'movel' | 'util';
export type PartFn =
  | 'seat' | 'rider' | 'wheel' | 'engine' | 'tank' | 'cargo' | 'lamp' | 'horn' | 'winch'
  | 'spin' | 'hinge' | 'piston' | 'ball' | 'button' | 'saw' | 'claw' | 'turbo';
/** como gruda: any = qualquer face, sempre em pé · face = a base vai contra a face tocada · side = só nas laterais */
export type Mount = 'any' | 'face' | 'side';
export type EnergyKind = 'none' | 'coal' | 'fuel' | 'battery';

export interface PartDef {
  id: string;
  name: () => string;
  cat: PartCat;
  size: [number, number, number];
  mass: number;
  mount: Mount;
  fn?: PartFn;
  /** roda: raio (m) e aderência */
  r?: number;
  grip?: number;
  /** motor: força (N), potência (W), velocidade (m/s), energia, tanque, gasto por segundo */
  force?: number;
  power?: number;
  top?: number;
  energy?: EnergyKind;
  tank?: number;
  burn?: number;
  /** carga: toras que cabem */
  cap?: number;
  /** alcance da luz (m) */
  light?: number;
  /** opções que o toque alterna (m = 0..modes-1); 0 é sempre o automático */
  modes?: number;
  /** cor de fábrica (índice da paleta; 0 = material natural) */
  col?: number;
}

/** 0 = natural (madeira, aço); as outras são tinta */
export const PAINT = [0, 0xe8452c, 0xf59a1b, 0xf7cf2d, 0x4fb848, 0x1fa398, 0x2f80e4, 0x7a4fe0, 0xf07ab8, 0xf4f1e8, 0x7f8a96, 0x34383f] as const;

const D: PartDef[] = [
  { id: 'bloco', name: () => t('mont.p.bloco', 'Bloco'), cat: 'base', size: [1, 1, 1], mass: 8, mount: 'any' },
  { id: 'viga', name: () => t('mont.p.viga', 'Viga'), cat: 'base', size: [1, 1, 4], mass: 24, mount: 'any' },
  { id: 'base', name: () => t('mont.p.base', 'Base'), cat: 'base', size: [2, 1, 4], mass: 45, mount: 'any' },
  { id: 'baseg', name: () => t('mont.p.baseg', 'Base larga'), cat: 'base', size: [4, 1, 4], mass: 90, mount: 'any' },
  { id: 'ferro', name: () => t('mont.p.ferro', 'Bloco de ferro'), cat: 'base', size: [1, 1, 1], mass: 18, mount: 'any' },
  { id: 'vferro', name: () => t('mont.p.vferro', 'Viga de ferro'), cat: 'base', size: [1, 1, 4], mass: 46, mount: 'any' },
  { id: 'tampa', name: () => t('mont.p.tampa', 'Tampa'), cat: 'forma', size: [2, 1, 2], mass: 16, mount: 'any', col: 1 },
  { id: 'cunha', name: () => t('mont.p.cunha', 'Bico'), cat: 'forma', size: [2, 1, 2], mass: 14, mount: 'any', col: 1 },
  { id: 'choque', name: () => t('mont.p.choque', 'Para-choque'), cat: 'forma', size: [4, 1, 1], mass: 18, mount: 'any', col: 10 },
  { id: 'vidro', name: () => t('mont.p.vidro', 'Para-brisa'), cat: 'forma', size: [4, 2, 1], mass: 14, mount: 'any', col: 11 },
  { id: 'teto', name: () => t('mont.p.teto', 'Teto'), cat: 'forma', size: [4, 1, 4], mass: 24, mount: 'any', col: 1 },
  { id: 'banco', name: () => t('mont.p.banco', 'Banco do piloto'), cat: 'cabine', size: [2, 2, 2], mass: 18, mount: 'any', fn: 'seat', col: 1 },
  { id: 'carona', name: () => t('mont.p.carona', 'Banco de carona'), cat: 'cabine', size: [2, 2, 2], mass: 14, mount: 'any', fn: 'rider', col: 6 },
  { id: 'roda', name: () => t('mont.p.roda', 'Roda pequena'), cat: 'roda', size: [1, 2, 2], mass: 14, mount: 'side', fn: 'wheel', r: 0.39, grip: 0.95, modes: 4 },
  { id: 'rodam', name: () => t('mont.p.rodam', 'Roda média'), cat: 'roda', size: [1, 3, 3], mass: 28, mount: 'side', fn: 'wheel', r: 0.58, grip: 1.05, modes: 4 },
  { id: 'rodag', name: () => t('mont.p.rodag', 'Roda de trator'), cat: 'roda', size: [1, 4, 4], mass: 58, mount: 'side', fn: 'wheel', r: 0.78, grip: 1.2, modes: 4 },
  { id: 'pedal', name: () => t('mont.p.pedal', 'Pedal'), cat: 'motor', size: [2, 1, 2], mass: 8, mount: 'any', fn: 'engine', force: 800, power: 2600, top: 6.5, energy: 'none', tank: 0, burn: 0 },
  { id: 'lenha', name: () => t('mont.p.lenha', 'Motor a carvão'), cat: 'motor', size: [2, 2, 2], mass: 90, mount: 'any', fn: 'engine', force: 4600, power: 17000, top: 10, energy: 'coal', tank: 60, burn: 0.24 },
  { id: 'gasolina', name: () => t('mont.p.gasolina', 'Motor a gasolina'), cat: 'motor', size: [2, 1, 2], mass: 70, mount: 'any', fn: 'engine', force: 4200, power: 28000, top: 15, energy: 'fuel', tank: 60, burn: 0.24, col: 1 },
  { id: 'eletrico', name: () => t('mont.p.eletrico', 'Motor elétrico'), cat: 'motor', size: [2, 1, 2], mass: 60, mount: 'any', fn: 'engine', force: 3800, power: 26000, top: 17, energy: 'battery', tank: 75, burn: 0.22, col: 6 },
  { id: 'motorzao', name: () => t('mont.p.motorzao', 'Motorzão'), cat: 'motor', size: [2, 2, 2], mass: 150, mount: 'any', fn: 'engine', force: 9500, power: 52000, top: 14, energy: 'fuel', tank: 90, burn: 0.38, col: 3 },
  { id: 'tanque', name: () => t('mont.p.tanque', 'Tanque extra'), cat: 'motor', size: [2, 1, 1], mass: 10, mount: 'any', fn: 'tank', tank: 60, col: 1 },
  { id: 'carga', name: () => t('mont.p.carga', 'Caçamba'), cat: 'util', size: [4, 2, 4], mass: 46, mount: 'any', fn: 'cargo', cap: 8, col: 10 },
  { id: 'caixa', name: () => t('mont.p.caixa', 'Caixote'), cat: 'util', size: [2, 2, 2], mass: 16, mount: 'any', fn: 'cargo', cap: 2 },
  { id: 'farol', name: () => t('mont.p.farol', 'Farol'), cat: 'util', size: [1, 1, 1], mass: 4, mount: 'any', fn: 'lamp', light: 6 },
  { id: 'buzina', name: () => t('mont.p.buzina', 'Buzina'), cat: 'util', size: [1, 1, 1], mass: 3, mount: 'any', fn: 'horn' },
  { id: 'guincho', name: () => t('mont.p.guincho', 'Guincho'), cat: 'util', size: [2, 1, 1], mass: 20, mount: 'any', fn: 'winch' },
  { id: 'rolamento', name: () => t('mont.p.rolamento', 'Rolamento'), cat: 'movel', size: [1, 1, 1], mass: 10, mount: 'face', fn: 'spin', modes: 4 },
  { id: 'dobradica', name: () => t('mont.p.dobradica', 'Dobradiça'), cat: 'movel', size: [1, 1, 1], mass: 10, mount: 'face', fn: 'hinge', modes: 4 },
  { id: 'pistao', name: () => t('mont.p.pistao', 'Pistão'), cat: 'movel', size: [1, 2, 1], mass: 14, mount: 'face', fn: 'piston', modes: 4 },
  { id: 'engate', name: () => t('mont.p.engate', 'Engate'), cat: 'movel', size: [1, 1, 1], mass: 12, mount: 'face', fn: 'ball' },
  { id: 'botao', name: () => t('mont.p.botao', 'Botão'), cat: 'movel', size: [1, 1, 1], mass: 2, mount: 'face', fn: 'button' },
  { id: 'serra', name: () => t('mont.p.serra', 'Serra'), cat: 'util', size: [2, 1, 2], mass: 30, mount: 'any', fn: 'saw' },
  { id: 'garra', name: () => t('mont.p.garra', 'Garra'), cat: 'util', size: [1, 1, 1], mass: 12, mount: 'face', fn: 'claw' },
  { id: 'turbo', name: () => t('mont.p.turbo', 'Turbo'), cat: 'util', size: [1, 1, 2], mass: 14, mount: 'any', fn: 'turbo', col: 2 },
  { id: 'bandeira', name: () => t('mont.p.bandeira', 'Bandeira'), cat: 'forma', size: [1, 3, 1], mass: 2, mount: 'any', col: 3 },
];
export const PARTS: readonly PartDef[] = D;
const BY = new Map(D.map((p, i) => [p.id, i]));
/** índice da peça pelo id (-1 se não existe) */
export const kind = (id: string): number => BY.get(id) ?? -1;

export const isJoint = (fn: PartFn | undefined): boolean => fn === 'spin' || fn === 'hinge' || fn === 'piston' || fn === 'ball';
/** peças que um botão comanda */
export const isActor = (fn: PartFn | undefined): boolean =>
  fn === 'spin' || fn === 'hinge' || fn === 'piston' || fn === 'lamp' || fn === 'horn' || fn === 'winch' || fn === 'saw' || fn === 'claw' || fn === 'turbo';

/** cursos do pistão (células a mais) e dobradiça (graus) por modo */
export const PISTON_EXT = [2, 1, 2, 3];
export const HINGE_DEG = [60, 30, 60, 90];
