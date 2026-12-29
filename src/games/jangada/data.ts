/* ============================================================
 *  JANGADA BLOOP — dados puros (sem three/DOM): itens, peças,
 *  receitas, comida, dificuldade e missões.
 *  Índices numéricos (idx) são estáveis (rede/salvamento): só acrescentar.
 * ============================================================ */
import { t } from '../../i18n';

/* ------------------------------ itens ------------------------------ */
export type Mat = 'wood' | 'plastic' | 'leaf' | 'rope' | 'scrap' | 'stone' | 'clay' | 'seaweed' | 'shell' | 'seed' | 'bamboo' | 'hardwood' | 'iron' | 'ice' | 'obsidian' | 'gold' | 'pearl' | 'fuel' | 'tooth' | 'ink' | 'fang' | 'engpart';
export type Food = 'fish' | 'fishc' | 'bigfish' | 'bigfishc' | 'potato' | 'potatoc' | 'coco' | 'berry' | 'water' | 'banana' | 'mango' | 'caju' | 'snowberry' | 'pepper' | 'starfruit' | 'sharkmeat' | 'sharkmeatc';
export type Tool = 'hook' | 'hook2' | 'hammer' | 'spear' | 'spear2' | 'axe' | 'rod' | 'lantern' | 'spear3' | 'harpoon' | 'harpoon2' | 'spearf';
export type ItemId = Mat | Food | Tool;
export type Bag = Partial<Record<ItemId, number>>;

export interface ItemDef {
  id: ItemId;
  kind: 'mat' | 'food' | 'tool';
  col: string;
  n: () => string;
}
const I = (id: ItemId, kind: ItemDef['kind'], col: string, n: () => string): ItemDef => ({ id, kind, col, n });
export const ITEMS: ItemDef[] = [
  I('wood', 'mat', '#c88a4a', () => t('jangada.i.wood', 'Tábua')),
  I('plastic', 'mat', '#5ec8ff', () => t('jangada.i.plastic', 'Plástico')),
  I('leaf', 'mat', '#5cc85a', () => t('jangada.i.leaf', 'Folha')),
  I('rope', 'mat', '#e8c27a', () => t('jangada.i.rope', 'Corda')),
  I('scrap', 'mat', '#aab4c8', () => t('jangada.i.scrap', 'Sucata')),
  I('stone', 'mat', '#9a98a8', () => t('jangada.i.stone', 'Pedra')),
  I('clay', 'mat', '#d8865a', () => t('jangada.i.clay', 'Argila')),
  I('seaweed', 'mat', '#3aa86a', () => t('jangada.i.seaweed', 'Alga')),
  I('shell', 'mat', '#ffb8d0', () => t('jangada.i.shell', 'Concha')),
  I('seed', 'mat', '#b88a3a', () => t('jangada.i.seed', 'Semente de batata')),
  I('bamboo', 'mat', '#a8d860', () => t('jangada.i.bamboo', 'Bambu')),
  I('hardwood', 'mat', '#8a4a2a', () => t('jangada.i.hardwood', 'Madeira-de-lei')),
  I('iron', 'mat', '#c87a5a', () => t('jangada.i.iron', 'Ferro')),
  I('ice', 'mat', '#bff0ff', () => t('jangada.i.ice', 'Cristal de gelo')),
  I('obsidian', 'mat', '#5a3a8a', () => t('jangada.i.obsidian', 'Obsidiana')),
  I('gold', 'mat', '#ffcf2e', () => t('jangada.i.gold', 'Ouro')),
  I('pearl', 'mat', '#f4f0ff', () => t('jangada.i.pearl', 'Pérola')),
  I('fuel', 'mat', '#ff7a3a', () => t('jangada.i.fuel', 'Combustível')),
  I('engpart', 'mat', '#9aa4b8', () => t('jangada.i.engpart', 'Peça de motor')),
  I('tooth', 'mat', '#fffbe8', () => t('jangada.i.tooth', 'Dente de Megalodonte')),
  I('ink', 'mat', '#7a4ad8', () => t('jangada.i.ink', 'Tinta mágica de polvo')),
  I('fang', 'mat', '#fff6e0', () => t('jangada.i.fang', 'Dente de tubarão')),
  I('fish', 'food', '#8ad0ff', () => t('jangada.i.fish', 'Peixe cru')),
  I('fishc', 'food', '#ffb05a', () => t('jangada.i.fishc', 'Peixe assado')),
  I('bigfish', 'food', '#6aa8ff', () => t('jangada.i.bigfish', 'Peixão cru')),
  I('bigfishc', 'food', '#ff9a3a', () => t('jangada.i.bigfishc', 'Peixão assado')),
  I('potato', 'food', '#d8b06a', () => t('jangada.i.potato', 'Batata')),
  I('potatoc', 'food', '#e89a3a', () => t('jangada.i.potatoc', 'Batata assada')),
  I('coco', 'food', '#8a5a32', () => t('jangada.i.coco', 'Coco')),
  I('berry', 'food', '#ff4f8a', () => t('jangada.i.berry', 'Frutinha')),
  I('water', 'food', '#4fd8ff', () => t('jangada.i.water', 'Água doce')),
  I('banana', 'food', '#ffe04a', () => t('jangada.i.banana', 'Banana')),
  I('mango', 'food', '#ffa83a', () => t('jangada.i.mango', 'Manga')),
  I('caju', 'food', '#ff6a4a', () => t('jangada.i.caju', 'Caju')),
  I('snowberry', 'food', '#8ab8ff', () => t('jangada.i.snowberry', 'Amora-da-neve')),
  I('pepper', 'food', '#ff3a2a', () => t('jangada.i.pepper', 'Pimenta-de-fogo')),
  I('starfruit', 'food', '#ffe86a', () => t('jangada.i.starfruit', 'Fruta-estrela')),
  I('sharkmeat', 'food', '#ff9aa8', () => t('jangada.i.sharkmeat', 'Carne de tubarão')),
  I('sharkmeatc', 'food', '#e8884a', () => t('jangada.i.sharkmeatc', 'Bife de tubarão')),
  I('hook', 'tool', '#c8d0e0', () => t('jangada.i.hook', 'Gancho')),
  I('hook2', 'tool', '#7fe0ff', () => t('jangada.i.hook2', 'Gancho de metal')),
  I('hammer', 'tool', '#ffb03a', () => t('jangada.i.hammer', 'Martelo')),
  I('spear', 'tool', '#c8a070', () => t('jangada.i.spear', 'Lança')),
  I('spear2', 'tool', '#9ae0ff', () => t('jangada.i.spear2', 'Lança de metal')),
  I('axe', 'tool', '#ff7a5a', () => t('jangada.i.axe', 'Machado')),
  I('rod', 'tool', '#7ad86a', () => t('jangada.i.rod', 'Vara de pesca')),
  I('lantern', 'tool', '#ffe45c', () => t('jangada.i.lantern', 'Lanterna')),
  I('spear3', 'tool', '#8a5ae8', () => t('jangada.i.spear3', 'Lança de obsidiana')),
  I('harpoon', 'tool', '#9aa8c8', () => t('jangada.i.harpoon', 'Arpão')),
  I('harpoon2', 'tool', '#fff4c8', () => t('jangada.i.harpoon2', 'Arpão lendário')),
  I('spearf', 'tool', '#fff6e0', () => t('jangada.i.spearf', 'Lança de dente')),
];
export const ITEM = Object.fromEntries(ITEMS.map((d) => [d.id, d])) as Record<ItemId, ItemDef>;
export const isTool = (id: ItemId) => ITEM[id]?.kind === 'tool';
export const isFood = (id: ItemId) => ITEM[id]?.kind === 'food';
export const itemName = (id: ItemId) => ITEM[id]?.n() ?? id;
/** ordem da barra de atalhos: ferramentas primeiro, depois comida */
export const HOT_ORDER: ItemId[] = ['hook2', 'hook', 'hammer', 'harpoon2', 'harpoon', 'spear3', 'spear2', 'spearf', 'spear', 'axe', 'rod', 'lantern', 'water', 'starfruit', 'coco', 'banana', 'mango', 'caju', 'snowberry', 'pepper', 'berry', 'sharkmeatc', 'fishc', 'bigfishc', 'potatoc', 'fish', 'bigfish', 'potato', 'sharkmeat'];
/** quantos espaços cabem na barra de atalhos */
export const HOT_MAX = 9;
/** dano das armas (tubarão, guardas, chefes) */
/** martelo e gancho só dão um susto (bonk): espantam, quase não machucam */
export const WEAPON: Partial<Record<ItemId, number>> = { spear: 1, spearf: 2, spear2: 2, spear3: 3, harpoon: 3, harpoon2: 5, axe: 0.5, hammer: 0.34, hook: 0.25, hook2: 0.34 };
export const isHarpoon = (id: ItemId) => id === 'harpoon' || id === 'harpoon2';
export const isSpear = (id: ItemId) => id === 'spear' || id === 'spear2' || id === 'spear3' || id === 'spearf';

/** comida: [fome, sede, vida] */
export const FOOD: Record<Food, [number, number, number]> = {
  fish: [8, -2, 0],
  fishc: [30, 0, 5],
  bigfish: [12, -3, 0],
  bigfishc: [52, 0, 10],
  potato: [8, 0, 0],
  potatoc: [28, 2, 5],
  coco: [12, 18, 0],
  berry: [8, 5, 2],
  water: [0, 38, 0],
  banana: [16, 4, 2],
  mango: [18, 10, 2],
  caju: [12, 14, 2],
  snowberry: [10, 12, 4],
  pepper: [14, -4, 6],
  starfruit: [40, 30, 40],
  sharkmeat: [10, -3, 0],
  sharkmeatc: [46, 0, 12],
};
/** cru → assado (fogueira) */
export const COOK: Partial<Record<ItemId, ItemId>> = { fish: 'fishc', bigfish: 'bigfishc', potato: 'potatoc', sharkmeat: 'sharkmeatc' };
/** combustível (segundos de fogo por unidade) */
export const FUEL: Partial<Record<ItemId, number>> = { wood: 45, leaf: 15, seaweed: 20 };

/* ------------------------------ peças da jangada ------------------------------ */
export type PK = 'found' | 'net' | 'floor' | 'pillar' | 'wall' | 'rail' | 'stairs' | 'chest' | 'bed' | 'fire' | 'purifier' | 'planter' | 'sail' | 'anchor' | 'lamp' | 'flag' | 'roof' | 'armor' | 'spikes' | 'bench' | 'solar' | 'battery' | 'desal' | 'greenhouse' | 'tower' | 'bulwark' | 'cannon' | 'turret' | 'trap';
export interface PieceDef {
  id: PK;
  idx: number;
  cost: Bag;
  hp: number;
  /** onde fica: 'found' piso (nível 0), 'water' na água ao lado, 'surf' piso de cima (nível 1), 'obj' objeto sobre um piso,
   *  'edge' nas BORDAS do piso (parede, cerca): `ro` é a máscara das bordas ocupadas (1 −z, 2 +x, 4 +z, 8 −x); não ocupa o lugar do objeto */
  slot: 'found' | 'water' | 'surf' | 'obj' | 'edge';
  /** liga com vizinhos iguais (cerca/parede) */
  link?: boolean;
  /** nível mínimo da fogueira para construir */
  fire?: number;
  /** gira (escada, vela) */
  rot?: boolean;
  /** pode ficar no piso de cima também */
  up?: boolean;
  /** melhoria de um piso que já existe (reforço) */
  upgrade?: boolean;
  /** peça de base: só com uma Bancada na jangada */
  bench?: boolean;
  col: string;
  n: () => string;
  say: () => string;
}
const P = (d: PieceDef) => d;
export const PIECES: PieceDef[] = [
  P({ id: 'found', idx: 0, cost: { wood: 2, plastic: 2 }, hp: 100, slot: 'found', col: '#c88a4a', n: () => t('jangada.p.found', 'Piso'), say: () => t('jangada.s.found', 'Aumente a jangada pela beirada!') }),
  P({ id: 'net', idx: 1, cost: { rope: 3, wood: 2 }, hp: 60, slot: 'water', col: '#e8c27a', n: () => t('jangada.p.net', 'Rede'), say: () => t('jangada.s.net', 'A rede pega o que passar boiando.') }),
  P({ id: 'floor', idx: 2, cost: { wood: 4, rope: 1 }, hp: 80, slot: 'surf', col: '#d89a5a', n: () => t('jangada.p.floor', 'Andar de cima'), say: () => t('jangada.s.floor2', 'Precisa de parede ou pilar embaixo. Dá para subir vários andares!') }),
  P({ id: 'pillar', idx: 3, cost: { wood: 2, rope: 1 }, hp: 80, slot: 'obj', up: true, col: '#a8703a', n: () => t('jangada.p.pillar', 'Pilar'), say: () => t('jangada.s.pillar', 'Segura o andar de cima.') }),
  P({ id: 'wall', idx: 4, cost: { wood: 4 }, hp: 90, slot: 'edge', link: true, rot: true, up: true, col: '#b87a42', n: () => t('jangada.p.wall', 'Parede'), say: () => t('jangada.s.wall2', 'Mire em cima de outra parede para subir, como blocos!') }),
  P({ id: 'rail', idx: 5, cost: { wood: 2, rope: 1 }, hp: 60, slot: 'edge', link: true, rot: true, up: true, col: '#d8a060', n: () => t('jangada.p.rail', 'Cerca'), say: () => t('jangada.s.rail', 'Cerca na beirada: ninguém cai!') }),
  P({ id: 'stairs', idx: 6, cost: { wood: 6, rope: 2 }, hp: 80, slot: 'obj', rot: true, up: true, col: '#c08048', n: () => t('jangada.p.stairs', 'Escada'), say: () => t('jangada.s.stairs', 'Sobe para o andar de cima.') }),
  P({ id: 'chest', idx: 7, cost: { wood: 6, plastic: 2 }, hp: 60, slot: 'obj', up: true, rot: true, col: '#b0703a', n: () => t('jangada.p.chest', 'Baú'), say: () => t('jangada.s.chest', 'Guarde coisas. Cuidado com o fantasminha!') }),
  P({ id: 'bed', idx: 8, cost: { wood: 6, leaf: 6 }, hp: 60, slot: 'obj', up: true, rot: true, col: '#7ac8ff', n: () => t('jangada.p.bed', 'Cama'), say: () => t('jangada.s.bed', 'Durma à noite e acorde aqui.') }),
  P({ id: 'fire', idx: 9, cost: { wood: 5, rope: 2, leaf: 3 }, hp: 70, slot: 'obj', col: '#ff8a3a', n: () => t('jangada.p.fire', 'Fogueira'), say: () => t('jangada.s.fire', 'Assa comida. Fogo maior = mais receitas!') }),
  P({ id: 'purifier', idx: 10, cost: { plastic: 6, leaf: 4, rope: 1 }, hp: 60, slot: 'obj', col: '#4fd8ff', n: () => t('jangada.p.purifier', 'Purificador'), say: () => t('jangada.s.purifier', 'Ferve a água do mar: vira água doce.') }),
  P({ id: 'planter', idx: 11, cost: { wood: 4, rope: 2, plastic: 2 }, hp: 60, slot: 'obj', up: true, col: '#7ad86a', n: () => t('jangada.p.planter', 'Horta'), say: () => t('jangada.s.planter', 'Plante sementes de batata.') }),
  P({ id: 'sail', idx: 12, cost: { wood: 8, rope: 6, plastic: 4, leaf: 4 }, hp: 80, slot: 'obj', col: '#fff3d6', n: () => t('jangada.p.sail', 'Vela'), say: () => t('jangada.s.sail2', 'Abra a vela: o vento traz mais coisas boiando!') }),
  P({ id: 'anchor', idx: 13, cost: { wood: 4, rope: 4, scrap: 2 }, hp: 90, slot: 'obj', col: '#8a94a8', n: () => t('jangada.p.anchor', 'Âncora'), say: () => t('jangada.s.anchor2', 'Baixe a âncora: a jangada balança menos.') }),
  P({ id: 'lamp', idx: 14, cost: { wood: 2, leaf: 2, scrap: 1 }, hp: 40, slot: 'obj', up: true, fire: 2, col: '#ffd34a', n: () => t('jangada.p.lamp', 'Lampião'), say: () => t('jangada.s.lamp', 'Luz à noite: o fantasminha não gosta!') }),
  P({ id: 'flag', idx: 15, cost: { wood: 2, plastic: 2 }, hp: 30, slot: 'obj', up: true, col: '#ff4fa3', n: () => t('jangada.p.flag', 'Bandeira Bloop'), say: () => t('jangada.s.flag', 'A bandeira da sua jangada!') }),
  P({ id: 'roof', idx: 16, cost: { leaf: 4, wood: 2 }, hp: 60, slot: 'surf', col: '#d8b45a', n: () => t('jangada.p.roof', 'Telhado'), say: () => t('jangada.s.roof', 'Telhado de palha em cima das paredes.') }),
  P({ id: 'armor', idx: 17, cost: { scrap: 2, wood: 2 }, hp: 100, slot: 'found', upgrade: true, col: '#8a94a8', n: () => t('jangada.p.armor', 'Reforço'), say: () => t('jangada.s.armor', 'Reforce um piso da beirada: o Mordelão quebra o dente!') }),
  P({ id: 'spikes', idx: 18, cost: { wood: 5, rope: 2 }, hp: 60, slot: 'water', col: '#c8a070', n: () => t('jangada.p.spikes', 'Estacas'), say: () => t('jangada.s.spikes', 'Ponha na água: o Mordelão se espeta e vai embora.') }),
  // ---------- base flutuante (precisam da Bancada) ----------
  P({ id: 'bench', idx: 19, cost: { wood: 8, scrap: 4, rope: 2 }, hp: 80, slot: 'obj', up: true, rot: true, col: '#b8824a', n: () => t('jangada.p.bench', 'Bancada'), say: () => t('jangada.s.bench', 'A oficina da base: libera placas, estufa, defesas…') }),
  P({ id: 'solar', idx: 20, cost: { scrap: 5, plastic: 4, rope: 1 }, hp: 50, slot: 'obj', up: true, rot: true, bench: true, col: '#3a6ad8', n: () => t('jangada.p.solar', 'Placa solar'), say: () => t('jangada.s.solar', 'Faz energia de dia. De noite só com bateria.') }),
  P({ id: 'battery', idx: 21, cost: { scrap: 6, plastic: 2, stone: 2 }, hp: 60, slot: 'obj', up: true, bench: true, col: '#5ad86a', n: () => t('jangada.p.battery', 'Bateria'), say: () => t('jangada.s.battery', 'Guarda a energia das placas para a noite.') }),
  P({ id: 'desal', idx: 22, cost: { plastic: 8, scrap: 6, rope: 2 }, hp: 70, slot: 'obj', up: true, bench: true, col: '#4fd8ff', n: () => t('jangada.p.desal', 'Dessalinizador'), say: () => t('jangada.s.desal', 'Com energia, faz água doce sozinho.') }),
  P({ id: 'greenhouse', idx: 23, cost: { wood: 6, plastic: 8, scrap: 2 }, hp: 70, slot: 'obj', up: true, bench: true, col: '#7ad86a', n: () => t('jangada.p.greenhouse', 'Estufa'), say: () => t('jangada.s.greenhouse', 'Dá comida sozinha. Com energia, cresce de noite também.') }),
  P({ id: 'tower', idx: 24, cost: { wood: 10, rope: 4, scrap: 2 }, hp: 90, slot: 'obj', up: true, bench: true, col: '#c8935a', n: () => t('jangada.p.tower', 'Torre de vigia'), say: () => t('jangada.s.tower', 'Avisa do Mordelão antes e mostra ilhas no mapa.') }),
  P({ id: 'bulwark', idx: 25, cost: { stone: 4, scrap: 2, wood: 2 }, hp: 220, slot: 'obj', bench: true, col: '#8a94a8', n: () => t('jangada.p.bulwark', 'Muralha'), say: () => t('jangada.s.bulwark', 'Na beirada: mordida quase não estraga o piso.') }),
  P({ id: 'cannon', idx: 26, cost: { scrap: 8, plastic: 6, rope: 2 }, hp: 80, slot: 'obj', up: true, bench: true, col: '#4fb8ff', n: () => t('jangada.p.cannon', 'Canhão de água'), say: () => t('jangada.s.cannon', 'Com energia, esguicha no Mordelão sozinho.') }),
  P({ id: 'turret', idx: 27, cost: { wood: 8, rope: 6, scrap: 4 }, hp: 80, slot: 'obj', up: true, bench: true, col: '#d8a060', n: () => t('jangada.p.turret', 'Arpão de torre'), say: () => t('jangada.s.turret', 'Chegue perto e toque em ATIRAR quando ele rondar.') }),
  P({ id: 'trap', idx: 28, cost: { rope: 8, wood: 4, scrap: 3 }, hp: 70, slot: 'obj', up: true, rot: true, bench: true, col: '#f0e0b0', n: () => t('jangada.p.trap', 'Lança-rede'), say: () => t('jangada.s.trap', 'Joga uma rede no Mordelão quando ele vem morder.') }),
];
export const PIECE = Object.fromEntries(PIECES.map((d) => [d.id, d])) as Record<PK, PieceDef>;
export const BUILD_ORDER: PK[] = ['found', 'rail', 'wall', 'floor', 'stairs', 'roof', 'pillar', 'fire', 'purifier', 'chest', 'bed', 'net', 'spikes', 'armor', 'planter', 'sail', 'anchor', 'lamp', 'flag', 'bench', 'solar', 'battery', 'desal', 'greenhouse', 'tower', 'bulwark', 'cannon', 'turret', 'trap'];
/* ------------------------------ base flutuante: energia e etapas ------------------------------ */
export const POWER = {
  /** sem bateria quase não guarda nada */
  base: 6,
  perBattery: 30,
  /** energia por segundo de cada placa, com sol */
  solar: 1 / 5,
  desal: 3,
  cannon: 2,
  grow: 1,
};
/** quanto a estufa/dessalinizador guardam */
export const GREEN_MAX = 4;
export const DESAL_MAX = 6;
export interface StageGoal {
  icon: string;
  /** peças contadas */
  k: PK[];
  n: number;
}
export interface StageDef {
  icon: string;
  n: () => string;
  goals: StageGoal[];
  reward: Bag;
  coins: number;
}
/** a jangada vira base em etapas; cada etapa mostra o que falta por ícone e dá um prêmio que abre a próxima */
export const STAGES: StageDef[] = [
  { icon: 'found', n: () => t('jangada.st.1', 'Jangada firme'), goals: [{ icon: 'found', k: ['found'], n: 12 }, { icon: 'fire', k: ['fire'], n: 1 }, { icon: 'purifier', k: ['purifier'], n: 1 }, { icon: 'chest', k: ['chest'], n: 1 }], reward: { scrap: 8, plastic: 8, rope: 4 }, coins: 30 },
  { icon: 'roof', n: () => t('jangada.st.2', 'Abrigo'), goals: [{ icon: 'wall', k: ['wall'], n: 6 }, { icon: 'roof', k: ['roof', 'floor'], n: 2 }, { icon: 'bed', k: ['bed'], n: 1 }, { icon: 'bench', k: ['bench'], n: 1 }], reward: { scrap: 10, plastic: 10, stone: 6 }, coins: 60 },
  { icon: 'solar', n: () => t('jangada.st.3', 'Base'), goals: [{ icon: 'solar', k: ['solar'], n: 2 }, { icon: 'battery', k: ['battery'], n: 1 }, { icon: 'desal', k: ['desal'], n: 1 }, { icon: 'greenhouse', k: ['greenhouse'], n: 1 }], reward: { scrap: 14, stone: 10, rope: 8, fang: 1 }, coins: 120 },
  { icon: 'tower', n: () => t('jangada.st.4', 'Fortaleza'), goals: [{ icon: 'bulwark', k: ['bulwark'], n: 6 }, { icon: 'tower', k: ['tower'], n: 1 }, { icon: 'cannon', k: ['cannon'], n: 1 }, { icon: 'turret', k: ['turret'], n: 1 }], reward: { gold: 3, iron: 6, fuel: 4 }, coins: 300 },
];
/** ajudantes: máximo que o jogador pode escolher (padrão 0 = desligado) */
export const HELP_MAX = 3;

/** andares: 0 = convés … MAX_LV − 1 */
export const MAX_LV = 5;

/** níveis da fogueira (custo para subir PARA o nível n) */
export const FIRE_UP: Record<number, Bag> = {
  2: { scrap: 3, stone: 4 },
  3: { scrap: 5, clay: 4, stone: 4 },
};
export const FIRE_MAX = 3;

/* ------------------------------ receitas ------------------------------ */
export type Cat = 'mat' | 'tool' | 'build' | 'food' | 'boat';
export interface Recipe {
  id: string;
  out: ItemId;
  n: number;
  cost: Bag;
  fire?: number;
  cat: Cat;
}
export const RECIPES: Recipe[] = [
  { id: 'rope', out: 'rope', n: 1, cost: { leaf: 2 }, cat: 'mat' },
  { id: 'rope2', out: 'rope', n: 1, cost: { seaweed: 2 }, cat: 'mat' },
  { id: 'spear', out: 'spear', n: 1, cost: { wood: 4, rope: 2 }, cat: 'tool' },
  { id: 'rod', out: 'rod', n: 1, cost: { wood: 4, rope: 4 }, cat: 'tool' },
  { id: 'axe', out: 'axe', n: 1, cost: { wood: 3, rope: 2, scrap: 2 }, cat: 'tool' },
  { id: 'hook2', out: 'hook2', n: 1, cost: { scrap: 4, rope: 3 }, fire: 2, cat: 'tool' },
  { id: 'spear2', out: 'spear2', n: 1, cost: { scrap: 4, wood: 2, rope: 2 }, fire: 2, cat: 'tool' },
  { id: 'lantern', out: 'lantern', n: 1, cost: { scrap: 2, wood: 1, leaf: 2 }, fire: 2, cat: 'tool' },
  { id: 'hammer', out: 'hammer', n: 1, cost: { wood: 3, rope: 1 }, cat: 'tool' },
  { id: 'hook', out: 'hook', n: 1, cost: { wood: 2, plastic: 2, rope: 2 }, cat: 'tool' },
  { id: 'fuel', out: 'fuel', n: 1, cost: { seaweed: 3, coco: 1 }, fire: 2, cat: 'mat' },
  { id: 'melt', out: 'water', n: 2, cost: { ice: 1 }, cat: 'mat' },
  { id: 'rope3', out: 'rope', n: 3, cost: { bamboo: 2 }, cat: 'mat' },
  { id: 'harpoon', out: 'harpoon', n: 1, cost: { iron: 2, bamboo: 3, rope: 2 }, fire: 2, cat: 'tool' },
  { id: 'spear3', out: 'spear3', n: 1, cost: { obsidian: 3, hardwood: 2, rope: 2 }, fire: 3, cat: 'tool' },
  { id: 'harpoon2', out: 'harpoon2', n: 1, cost: { tooth: 1, gold: 2, iron: 3 }, fire: 3, cat: 'tool' },
  { id: 'spearf', out: 'spearf', n: 1, cost: { fang: 2, wood: 3, rope: 2 }, cat: 'tool' },
];

/* ------------------------------ barcos ------------------------------ */
export type BoatK = 0 | 1 | 2 | 3;
export interface BoatDef {
  k: BoatK;
  icon: string;
  cost: Bag;
  fire?: number;
  /** velocidade máx (m/s) */
  speed: number;
  hp: number;
  /** precisa de combustível (lancha) */
  fuel?: boolean;
  /** usa o vento (veleiro) */
  wind?: boolean;
  /** barco de montar: começa só o casco; as peças entram no Estaleiro (USAR no casco) */
  custom?: boolean;
  n: () => string;
  say: () => string;
}
export const BOATS: BoatDef[] = [
  { k: 0, icon: 'canoe', cost: { wood: 10, rope: 4, leaf: 4 }, speed: 5.5, hp: 60, n: () => t('jangada.b.canoe', 'Canoa'), say: () => t('jangada.b.canoeD', 'Remo devagar até as ilhas perto.') },
  { k: 1, icon: 'sailboat', cost: { hardwood: 8, bamboo: 6, rope: 8, leaf: 8 }, fire: 2, speed: 9.5, hp: 90, wind: true, n: () => t('jangada.b.sail', 'Veleiro'), say: () => t('jangada.b.sailD', 'Rápido com o vento a favor. Bom para ilhas do meio.') },
  { k: 2, icon: 'motorboat', cost: { iron: 8, hardwood: 6, scrap: 10, fuel: 2, engpart: 1 }, fire: 3, speed: 15, hp: 140, fuel: true, n: () => t('jangada.b.motor', 'Lancha'), say: () => t('jangada.b.motorD', 'Muito rápida, gasta combustível. Chega nas ilhas lendárias.') },
  { k: 3, icon: 'hull', cost: { wood: 8, rope: 3 }, speed: 4.2, hp: 50, custom: true, n: () => t('jangada.b.hull', 'Barco de montar'), say: () => t('jangada.b.hullD', 'Começa só o casco. Depois monte vela, leme, flutuadores, motor… e até hélice para voar!') },
];
/** peças do barco de montar (Estaleiro). `bit` é guardado no barco; `need` = peça que precisa vir antes */
export type BoatPartId = 'ribs' | 'planks' | 'seat' | 'float' | 'sail' | 'rudder' | 'motor' | 'rotor';
export interface BoatPart {
  id: BoatPartId;
  bit: number;
  icon: string;
  cost: Bag;
  fire?: number;
  need?: number;
  n: () => string;
  say: () => string;
}
export const BOAT_PARTS: BoatPart[] = [
  // o casco, peça por peça: a quilha já vem; cavernas → tábuas (fecha e já navega a remo... depois dos bancos) → bancos e remos
  { id: 'ribs', bit: 32, icon: 'bribs', cost: { wood: 6, rope: 2 }, n: () => t('jangada.bp.ribs', 'Cavernas'), say: () => t('jangada.bp.ribsD', 'As costelas do barco, presas na quilha.') },
  { id: 'planks', bit: 64, icon: 'hull', cost: { wood: 12, rope: 2 }, need: 32, n: () => t('jangada.bp.planks', 'Tábuas do casco'), say: () => t('jangada.bp.planksD', 'Fecha o casco: agora ele boia e não entra água.') },
  { id: 'seat', bit: 128, icon: 'bseat', cost: { wood: 5, rope: 1 }, need: 64, n: () => t('jangada.bp.seat', 'Bancos e remos'), say: () => t('jangada.bp.seatD', 'Lugar para sentar e remos para sair navegando.') },
  { id: 'float', bit: 1, icon: 'bfloat', cost: { plastic: 6, rope: 2 }, need: 64, n: () => t('jangada.bp.float', 'Flutuadores'), say: () => t('jangada.bp.floatD', 'Balança menos e aguenta mais batidas.') },
  { id: 'sail', bit: 2, icon: 'sail', cost: { wood: 4, leaf: 6, rope: 3 }, need: 128, n: () => t('jangada.bp.sail', 'Vela'), say: () => t('jangada.bp.sailD', 'Rápido com o vento a favor.') },
  { id: 'rudder', bit: 4, icon: 'rudder', cost: { wood: 3, scrap: 1 }, need: 64, n: () => t('jangada.bp.rudder', 'Leme'), say: () => t('jangada.bp.rudderD', 'Vira muito melhor.') },
  { id: 'motor', bit: 8, icon: 'motor', cost: { scrap: 8, iron: 4, fuel: 1, engpart: 1 }, fire: 2, need: 64, n: () => t('jangada.bp.motor', 'Motor'), say: () => t('jangada.bp.motorD', 'Muito rápido. Gasta combustível.') },
  { id: 'rotor', bit: 16, icon: 'rotor', cost: { iron: 6, bamboo: 6, scrap: 6 }, fire: 3, need: 8, n: () => t('jangada.bp.rotor', 'Hélice'), say: () => t('jangada.bp.rotorD', 'Com motor vira girocóptero: acelere e voe por cima das ilhas!') },
];
/** números do barco de montar conforme as peças */
export function customBoat(parts: number): { speed: number; hp: number; turn: number; fuel: boolean; wind: boolean; fly: boolean } {
  const motor = !!(parts & 8);
  const sail = !!(parts & 2);
  return { speed: motor ? 13 : sail ? 8.5 : 4.2, hp: 50 + (parts & 1 ? 40 : 0) + (motor ? 20 : 0), turn: parts & 4 ? 1.4 : 0.85, fuel: motor, wind: sail, fly: motor && !!(parts & 16) };
}
/** segundos de motor por combustível */
export const FUEL_SEC = 70;
/** cozinhar (informativo na aba Comida: assa na fogueira) */
export const COOK_LIST: [ItemId, ItemId, number][] = [
  ['fish', 'fishc', 1],
  ['potato', 'potatoc', 1],
  ['bigfish', 'bigfishc', 2],
  ['sharkmeat', 'sharkmeatc', 1],
];

/* ------------------------------ dificuldade ------------------------------ */
export type Diff = 0 | 1 | 2;
export interface DiffDef {
  /** fome/sede por segundo */
  hunger: number;
  thirst: number;
  /** dano por segundo com fome/sede zerada (0 = só deixa lento) */
  starve: number;
  /** dano da mordida no piso por mordida */
  bite: number;
  /** dano no jogador nadando */
  biteMe: number;
  /** espera do tubarão entre visitas (s) */
  shark: [number, number];
  /** paz no começo: segundos de jogo antes da 1ª visita */
  sharkStart: number;
  /** vida do Mordelão (lança de madeira = 1) */
  sharkHp: number;
  /** mordidas por visita (depois ele cansa e vai embora sozinho) */
  sharkBites: number;
  /** pancadas numa visita para ele fugir */
  sharkFlee: number;
  /** depois de derrotado: quanto demora para aparecer outro (s) */
  sharkBack: [number, number];
  /** espera entre mordidas em quem nada (s) */
  sharkCd: number;
  /** chance de tempestade por dia */
  storm: number;
  /** quanto o fantasma rouba */
  steal: number;
  /** perde metade dos materiais ao desmaiar */
  lose: boolean;
}
/* Tranquilo: o Mordelão quase não incomoda (chega no 3º dia, 1–2 mordidinhas, foge na 1ª pancada).
 * Normal: paz no 1º dia, visitas espaçadas. Aventura: chega cedo, morde mais e aguenta mais. */
export const DIFFS: Record<Diff, DiffDef> = {
  0: { hunger: 0.12, thirst: 0.16, starve: 0, bite: 6, biteMe: 3, shark: [260, 380], sharkStart: 780, sharkHp: 2, sharkBites: 2, sharkFlee: 2, sharkBack: [720, 960], sharkCd: 4, storm: 0.25, steal: 1, lose: false },
  1: { hunger: 0.2, thirst: 0.28, starve: 1.2, bite: 12, biteMe: 5, shark: [150, 230], sharkStart: 400, sharkHp: 6, sharkBites: 3, sharkFlee: 3, sharkBack: [420, 600], sharkCd: 2.2, storm: 0.4, steal: 2, lose: false },
  2: { hunger: 0.28, thirst: 0.38, starve: 2.2, bite: 20, biteMe: 7, shark: [80, 130], sharkStart: 170, sharkHp: 10, sharkBites: 5, sharkFlee: 4, sharkBack: [240, 360], sharkCd: 1.4, storm: 0.6, steal: 3, lose: true },
};
export const diffName = (d: Diff) => [t('jangada.diff.0', 'Tranquilo'), t('jangada.diff.1', 'Normal'), t('jangada.diff.2', 'Aventura')][d];

/* ------------------------------ tempo ------------------------------ */
/** duração do dia completo (s) */
export const DAY_LEN = 360;
/** 0 = amanhecer; noite entre NIGHT0 e NIGHT1 */
export const NIGHT0 = 0.74;
export const NIGHT1 = 0.96;
export const isNight = (tod: number) => tod > NIGHT0 + 0.03 && tod < NIGHT1 - 0.01;

/* ------------------------------ missões ------------------------------ */
export type MisKind = 'hook' | 'found' | 'craft' | 'build' | 'drink' | 'catch' | 'cook' | 'shark' | 'island' | 'night' | 'ghost' | 'fireLv' | 'harvest' | 'tiles' | 'up' | 'eat' | 'dive' | 'boat' | 'disc' | 'chest' | 'cave' | 'trade' | 'boss' | 'tier' | 'kill' | 'yard' | 'fly';
export interface Mission {
  k: MisKind;
  /** item/peça alvo (craft/build) */
  a?: string;
  n: number;
  coins: number;
  icon: string;
  txt: () => string;
  /** acrescentada depois da 1ª versão da lista (migração do índice salvo) */
  nw?: boolean;
}
const M = (k: MisKind, n: number, coins: number, icon: string, txt: () => string, a?: string): Mission => ({ k, n, coins, icon, txt, a });
const N = (m: Mission): Mission => ({ ...m, nw: true });
export const MISSIONS: Mission[] = [
  M('hook', 3, 10, 'hook', () => t('jangada.m.hook', 'Pesque 3 coisas com o gancho')),
  M('found', 2, 10, 'found', () => t('jangada.m.found', 'Aumente a jangada: 2 pisos novos')),
  M('craft', 2, 10, 'rope', () => t('jangada.m.rope', 'Faça 2 cordas'), 'rope'),
  M('build', 1, 15, 'fire', () => t('jangada.m.fire', 'Construa uma fogueira'), 'fire'),
  M('build', 1, 15, 'purifier', () => t('jangada.m.purifier', 'Construa um purificador'), 'purifier'),
  M('drink', 1, 10, 'water', () => t('jangada.m.drink', 'Beba água doce')),
  M('craft', 1, 10, 'rod', () => t('jangada.m.rod', 'Faça uma vara de pesca'), 'rod'),
  M('catch', 1, 15, 'fish', () => t('jangada.m.catch', 'Pesque um peixe com a vara')),
  M('cook', 1, 15, 'fishc', () => t('jangada.m.cook', 'Asse comida na fogueira')),
  M('craft', 1, 10, 'spear', () => t('jangada.m.spear', 'Faça uma lança'), 'spear'),
  M('shark', 1, 25, 'spear', () => t('jangada.m.shark2', 'Espante o Mordelão: bata nele com a lança')),
  M('build', 1, 20, 'sail', () => t('jangada.m.sail', 'Construa uma vela'), 'sail'),
  M('island', 1, 25, 'island', () => t('jangada.m.island', 'Pise numa ilha')),
  M('dive', 3, 15, 'stone', () => t('jangada.m.dive', 'Mergulhe e pegue 3 coisas do fundo')),
  M('build', 1, 15, 'anchor', () => t('jangada.m.anchor', 'Construa uma âncora'), 'anchor'),
  M('build', 1, 10, 'chest', () => t('jangada.m.chest', 'Construa um baú'), 'chest'),
  M('night', 1, 20, 'moon', () => t('jangada.m.night', 'Sobreviva a uma noite')),
  M('ghost', 1, 25, 'ghost', () => t('jangada.m.ghost', 'Espante o Capitão Bu')),
  M('fireLv', 2, 25, 'fire', () => t('jangada.m.fireLv', 'Fogueira nível 2')),
  M('harvest', 1, 20, 'potato', () => t('jangada.m.harvest', 'Plante e colha batatas')),
  M('tiles', 16, 25, 'found', () => t('jangada.m.tiles', 'Jangada com 16 pisos')),
  M('up', 1, 25, 'stairs', () => t('jangada.m.up', 'Construa um andar de cima')),
  N(M('build', 1, 25, 'roof', () => t('jangada.m.roof', 'Construa um telhado'), 'roof')),
  N(M('kill', 1, 60, 'shark', () => t('jangada.m.kill', 'Derrote o Mordelão (carne e dente!)'))),
  M('fireLv', 3, 40, 'fire', () => t('jangada.m.fireLv3', 'Fogueira nível 3')),
  M('boat', 1, 30, 'canoe', () => t('jangada.m.canoe', 'Faça uma canoa (Oficina › Barcos)')),
  N(M('yard', 1, 50, 'yard', () => t('jangada.m.yard', 'Monte um barco no Estaleiro'))),
  M('disc', 3, 25, 'map', () => t('jangada.m.disc', 'Descubra 3 ilhas no mapa')),
  M('trade', 1, 25, 'crab', () => t('jangada.m.trade', 'Troque com um dono de ilha')),
  M('chest', 2, 25, 'chestR', () => t('jangada.m.chest2', 'Abra 2 baús de ilha')),
  M('tier', 2, 40, 'jungle', () => t('jangada.m.tier2', 'Pise numa ilha do meio (perigo 2)')),
  M('cave', 1, 30, 'cave', () => t('jangada.m.cave', 'Explore uma caverna (leve luz!)')),
  M('boat', 2, 40, 'sailboat', () => t('jangada.m.sailboat', 'Faça um veleiro')),
  M('boat', 3, 50, 'motorboat', () => t('jangada.m.motor', 'Faça uma lancha')),
  M('tier', 3, 60, 'legend', () => t('jangada.m.tier3', 'Chegue numa ilha lendária')),
  N(M('fly', 1, 80, 'rotor', () => t('jangada.m.fly', 'Voe com o girocóptero'))),
  M('boss', 1, 100, 'mega', () => t('jangada.m.boss', 'Derrote um chefe: Megalodonte ou Polvo Gigante')),
];
/** índice salvo na 1ª versão da lista → índice de hoje (quem já tinha terminado continua terminado) */
export function misFromV1(i: number): number {
  const map = MISSIONS.map((m, j) => (m.nw ? -1 : j)).filter((j) => j >= 0);
  return i >= map.length ? MISSIONS.length : map[Math.max(0, i)];
}
/** versão da lista de missões (salva junto) */
export const MIS_V = 2;
/** missões do dia (depois da lista principal): sorteadas a cada amanhecer */
export const DAILY: Mission[] = [
  M('hook', 12, 12, 'hook', () => t('jangada.d.hook', 'Pesque 12 coisas com o gancho')),
  M('cook', 3, 12, 'fishc', () => t('jangada.d.cook', 'Asse 3 comidas')),
  M('catch', 3, 12, 'fish', () => t('jangada.d.catch', 'Pesque 3 peixes')),
  M('found', 4, 12, 'found', () => t('jangada.d.found', 'Construa 4 pisos')),
  M('shark', 1, 15, 'spear', () => t('jangada.d.shark', 'Espante o Mordelão')),
  M('night', 1, 15, 'moon', () => t('jangada.d.night', 'Sobreviva à noite')),
  M('dive', 4, 12, 'stone', () => t('jangada.d.dive', 'Pegue 4 coisas do fundo do mar')),
  M('eat', 4, 10, 'coco', () => t('jangada.d.eat', 'Coma ou beba 4 vezes')),
];

/* ------------------------------ restos boiando ------------------------------ */
export type DK = 'plank' | 'plastic' | 'leaf' | 'barrel' | 'coco' | 'rope';
export const DEBRIS: DK[] = ['plank', 'plastic', 'leaf', 'barrel', 'coco', 'rope'];
/** pesos do sorteio */
export const DEBRIS_W: Record<DK, number> = { plank: 34, plastic: 28, leaf: 24, barrel: 6, coco: 5, rope: 3 };
/** o que cada um dá (barril sorteia) */
export function debrisLoot(k: DK, r: () => number): Bag {
  switch (k) {
    case 'plank':
      return { wood: r() < 0.25 ? 2 : 1 };
    case 'plastic':
      return { plastic: r() < 0.25 ? 2 : 1 };
    case 'leaf':
      return { leaf: r() < 0.3 ? 3 : 2 };
    case 'coco':
      return { coco: 1 };
    case 'rope':
      return { rope: 1, leaf: 1 };
    case 'barrel': {
      const b: Bag = {};
      const pool: [ItemId, number, number][] = [
        ['wood', 2, 4],
        ['plastic', 2, 4],
        ['scrap', 1, 3],
        ['rope', 1, 2],
        ['seed', 1, 2],
        ['potato', 1, 2],
        ['water', 1, 1],
        ['coco', 1, 2],
        ['leaf', 2, 3],
      ];
      const n = 3 + Math.floor(r() * 2);
      for (let i = 0; i < n; i++) {
        const [id, a, z] = pool[Math.floor(r() * pool.length)];
        b[id] = (b[id] ?? 0) + a + Math.floor(r() * (z - a + 1));
      }
      if (r() < 0.6) b.scrap = (b.scrap ?? 0) + 1;
      return b;
    }
  }
}

export function bagAdd(b: Bag, add: Bag, k = 1): void {
  for (const key in add) {
    const id = key as ItemId;
    b[id] = Math.max(0, (b[id] ?? 0) + (add[id] ?? 0) * k);
    if (!b[id]) delete b[id];
  }
}
export function bagHas(b: Bag, need: Bag): boolean {
  for (const key in need) if ((b[key as ItemId] ?? 0) < (need[key as ItemId] ?? 0)) return false;
  return true;
}
export const bagCount = (b: Bag) => Object.values(b).reduce((a, v) => a + (v ?? 0), 0);
