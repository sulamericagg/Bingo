/* ============================================================
 *  BLOOP PINK — catálogo de produtos (todos INVENTADOS).
 *  Nomes são nomes próprios fictícios (não traduzidos, como as músicas da Banda);
 *  categorias e estações passam por t().
 *  Ano do jogo = 120 dias. Cada produto: nível (licença), custo, preço de mercado,
 *  estação (multiplica a procura) e curva de popularidade (sino com pico num dia).
 * ============================================================ */
import { livre } from '../../core/teste';
import { t } from '../../i18n';
import type { Shape } from './forms';
export type { Shape } from './forms';

export type CatId = 'splash' | 'perfume' | 'lips' | 'face' | 'nails' | 'skin' | 'hair' | 'supl' | 'acc' | 'gift' | 'fruit' | 'veg' | 'meat' | 'dairy' | 'bakery' | 'drinks' | 'pantry' | 'clean' | 'frozen';
export type SeasonId = 'maes' | 'namorados' | 'verao' | 'black' | 'natal' | 'junina';
/** família do cheiro (perfumes e body splash) */
export type Fam = 'floral' | 'fruit' | 'sweet' | 'fresh' | 'wood' | 'powder';

export interface Category {
  id: CatId;
  name: string;
  /** nível da licença */
  lvl: number;
  /** preço da licença */
  price: number;
  color: string;
  icon: string;
}

export const CATS: Category[] = [
  { id: 'splash', get name() { return t('pink.cat.splash', 'Body splash'); }, lvl: 1, price: 0, color: '#ff8cc0', icon: 'splash' },
  { id: 'lips', get name() { return t('pink.cat.lips', 'Batom e gloss'); }, lvl: 1, price: 0, color: '#e8336f', icon: 'lips' },
  { id: 'nails', get name() { return t('pink.cat.nails', 'Unhas'); }, lvl: 1, price: 0, color: '#c54bd6', icon: 'nails' },
  { id: 'face', get name() { return t('pink.cat.face', 'Maquiagem'); }, lvl: 3, price: 400, color: '#f2a07b', icon: 'face' },
  { id: 'skin', get name() { return t('pink.cat.skin', 'Skincare'); }, lvl: 5, price: 900, color: '#7fd1c7', icon: 'skin' },
  { id: 'hair', get name() { return t('pink.cat.hair', 'Cabelo'); }, lvl: 12, price: 2400, color: '#b48cff', icon: 'hair' },
  { id: 'perfume', get name() { return t('pink.cat.perfume', 'Perfumes'); }, lvl: 1, price: 0, color: '#f5c46b', icon: 'perfume' },
  { id: 'supl', get name() { return t('pink.cat.supl', 'Suplementos'); }, lvl: 18, price: 4200, color: '#8fd16a', icon: 'supl' },
  { id: 'acc', get name() { return t('pink.cat.acc', 'Acessórios'); }, lvl: 24, price: 6000, color: '#6aa8ff', icon: 'acc' },
  { id: 'gift', get name() { return t('pink.cat.gift', 'Kits presente'); }, lvl: 28, price: 8000, color: '#ff6b6b', icon: 'gift' },
];
export const CAT: Record<CatId, Category> = Object.fromEntries(CATS.map((c) => [c.id, c])) as Record<CatId, Category>;

export interface Season {
  id: SeasonId;
  name: string;
  /** dias (0..119) inclusivos */
  from: number;
  to: number;
  /** categorias que bombam e quanto */
  boost: Partial<Record<CatId, number>>;
  /** todas as vendas × (Black Friday) */
  all?: number;
  color: string;
}
export const SEASONS: Season[] = [
  { id: 'verao', get name() { return t('pink.season.verao', 'Verão'); }, from: 0, to: 14, boost: { splash: 1.8, skin: 1.6, hair: 1.2 }, color: '#ffb84a' },
  { id: 'maes', get name() { return t('pink.season.maes', 'Dia das Mães'); }, from: 20, to: 27, boost: { perfume: 2.2, gift: 2.5, skin: 1.4, acc: 1.4 }, color: '#ff7aa8' },
  { id: 'namorados', get name() { return t('pink.season.namorados', 'Dia dos Namorados'); }, from: 34, to: 40, boost: { perfume: 2, lips: 1.8, gift: 2 }, color: '#ff4f6d' },
  { id: 'black', get name() { return t('pink.season.black', 'Black Friday'); }, from: 88, to: 92, boost: {}, all: 2, color: '#2a2a2a' },
  { id: 'natal', get name() { return t('pink.season.natal', 'Natal'); }, from: 95, to: 104, boost: { gift: 3, perfume: 1.8, acc: 1.6 }, color: '#2fa35a' },
  { id: 'verao', get name() { return t('pink.season.verao', 'Verão'); }, from: 105, to: 119, boost: { splash: 1.8, skin: 1.6, hair: 1.2 }, color: '#ffb84a' },
];
/** estações do Mercadinho (mesmas épocas, outras categorias) */
const G_SEASONS: Season[] = [
  { id: 'verao', get name() { return t('pink.season.verao', 'Verão'); }, from: 0, to: 14, boost: { drinks: 1.9, fruit: 1.6, frozen: 1.6 }, color: '#ffb84a' },
  { id: 'maes', get name() { return t('pink.season.maes', 'Dia das Mães'); }, from: 20, to: 27, boost: { bakery: 2, meat: 1.4 }, color: '#ff7aa8' },
  { id: 'junina', get name() { return t('pink.season.junina', 'Festa Junina'); }, from: 40, to: 52, boost: { veg: 1.6, pantry: 1.6, bakery: 1.5 }, color: '#ff8a1e' },
  { id: 'black', get name() { return t('pink.season.black', 'Black Friday'); }, from: 88, to: 92, boost: {}, all: 2, color: '#2a2a2a' },
  { id: 'natal', get name() { return t('pink.season.natal', 'Natal'); }, from: 95, to: 104, boost: { meat: 2.2, bakery: 1.8, drinks: 1.6 }, color: '#2fa35a' },
  { id: 'verao', get name() { return t('pink.season.verao', 'Verão'); }, from: 105, to: 119, boost: { drinks: 1.9, fruit: 1.6, frozen: 1.6 }, color: '#ffb84a' },
];
const B_SEASONS = [...SEASONS];
export const YEAR = 120;
export function seasonAt(day: number): Season | null {
  const d = ((day % YEAR) + YEAR) % YEAR;
  return SEASONS.find((s) => d >= s.from && d <= s.to) ?? null;
}

export interface Product {
  id: string;
  /** nome próprio fictício */
  name: string;
  cat: CatId;
  shape: Shape;
  /** 1 básico · 2 médio · 3 premium */
  tier: 1 | 2 | 3;
  /** custo por unidade (pedido) */
  cost: number;
  /** preço de mercado (referência do cliente) */
  mkt: number;
  /** cor principal (frasco/embalagem) e da tampa */
  color: string;
  cap: string;
  /** frasco de vidro (quebra ao cair) */
  glass: boolean;
  /** nível mínimo (licença da categoria e/ou tier) */
  lvl: number;
  /** unidades por caixa */
  box: number;
  /** procura base 0..1 */
  pop: number;
  /** dia de pico da moda (0..119) e largura do sino */
  peak: number;
  width: number;
  /** estação favorita (extra) */
  season?: SeasonId;
  /** precisa de frio: 1 geladeira, 2 freezer/açougue (Mercadinho) */
  cold?: 1 | 2;
  /** família do cheiro */
  fam?: Fam;
  /** catálogo e posição nele (célula do rótulo no atlas) */
  kind: 'beauty' | 'grocery';
  n: number;
}

/* [nome, tier, custo, cor, tampa, estação?] — por categoria; forma escolhida por linha */
interface RowX {
  /** forma própria (padrão: a da linha) */
  s?: Shape;
  f?: Fam;
}
type Row = [string, 1 | 2 | 3, number, string, string, (SeasonId | null)?, RowX?];
const ROWS: { cat: CatId; shape: Shape; glass?: boolean; box: number; cold?: 1 | 2; rows: Row[] }[] = [
  { cat: 'splash', shape: 'splash', box: 12, rows: [
    ['Nuvem de Algodão', 1, 9, '#ff8fc6', '#ffffff', null, { f: 'powder' }],
    ['Chuva de Morango', 1, 9, '#ff6b8f', '#ffffff', 'verao', { f: 'fruit' }],
    ['Pêssego Dourado', 1, 10, '#ffb27a', '#f7e3c5', 'verao', { f: 'fruit' }],
    ['Melancia Gelada', 1, 10, '#ff5a6e', '#7fd16a', 'verao', { f: 'fresh' }],
    ['Baunilha Bolha', 1, 9, '#f6e2b8', '#ffffff', null, { f: 'sweet' }],
    ['Coco Praiano', 1, 11, '#f4efe6', '#c89a6a', 'verao', { f: 'sweet' }],
    ['Lichia Neon', 2, 14, '#ff4fbf', '#ffffff', null, { f: 'fruit' }],
    ['Maracujá Brisa', 2, 14, '#ffd84a', '#8bc34a', 'verao', { f: 'fruit' }],
    ['Flor de Algodão-Doce', 2, 15, '#d7b8ff', '#ffffff', null, { f: 'sweet' }],
    ['Pitaya Glow', 2, 16, '#ff3f9e', '#fff0f6', null, { f: 'fruit' }],
    ['Céu Lilás', 2, 15, '#b9a2ff', '#ffffff', null, { f: 'floral' }],
    ['Brilho de Verão', 3, 22, '#ffcf6b', '#e8b86a', 'verao', { f: 'fresh' }],
    ['Rosé Sorvete', 3, 22, '#ffb3cf', '#e8b86a', 'namorados', { f: 'sweet' }],
  ] },
  { cat: 'perfume', shape: 'perfume', glass: true, box: 6, rows: [
    ['Colônia Primavera', 1, 16, '#ffb3d1', '#d9a9c0', null, { s: 'pfRound', f: 'floral' }],
    ['Colônia Brisa do Mar', 1, 16, '#8fd6ff', '#a9c4d9', null, { s: 'pfTall', f: 'fresh' }],
    ['Água de Rosas Bloop', 1, 18, '#ff9fc0', '#e8b86a', 'maes', { s: 'pfDrop', f: 'floral' }],
    ['Jasmim da Tarde', 2, 34, '#ffe27a', '#e8b86a', 'maes', { s: 'pfFlower', f: 'floral' }],
    ['Segredo Rosa', 2, 38, '#ff6fae', '#c99a5a', 'namorados', { s: 'pfHeart', f: 'powder' }],
    ['Âmbar Lunar', 2, 40, '#f2a03a', '#6a4a2a', null, { s: 'pfMoon', f: 'wood' }],
    ['Peônia Real', 2, 42, '#ff7fb2', '#e8b86a', 'maes', { s: 'pfFlower', f: 'floral' }],
    ['Noite em Paris-Bloop', 3, 70, '#6a2a9a', '#e8b86a', 'namorados', { s: 'pfMoon', f: 'wood' }],
    ['Cristal de Orquídea', 3, 76, '#c79aff', '#c0c0c8', null, { s: 'pfGem', f: 'floral' }],
    ['Ouro Rosé Eau', 3, 82, '#f7a58a', '#e8b86a', 'natal', { s: 'perfume', f: 'sweet' }],
    ['Veludo Cereja', 3, 74, '#c4124a', '#e8b86a', 'namorados', { s: 'pfHeart', f: 'fruit' }],
    ['Flor de Laranjeira Nobre', 3, 68, '#ffb84a', '#e8b86a', 'maes', { s: 'pfRound', f: 'floral' }],
    ['Musgo Branco', 2, 36, '#a8d8a0', '#9ab08a', null, { s: 'pfTall', f: 'wood' }],
    ['Diamante Pink', 3, 96, '#ff3f92', '#f2f2f2', 'natal', { s: 'pfGem', f: 'sweet' }],
    ['Bolinha de Sabão', 1, 15, '#a8f0ff', '#ffffff', null, { s: 'pfRound', f: 'powder' }],
    ['Estrelinha Doce', 1, 17, '#ffd34a', '#ff8cc0', null, { s: 'pfStar', f: 'sweet' }],
    ['Limonada no Pomar', 1, 16, '#d8f06a', '#5fb04a', 'verao', { s: 'pfDrop', f: 'fresh' }],
    ['Pirulito de Framboesa', 2, 33, '#ff4f7a', '#ffffff', null, { s: 'pfStar', f: 'fruit' }],
    ['Lagoa Azul', 2, 36, '#3aa8ff', '#e4e6ec', 'verao', { s: 'perfume', f: 'fresh' }],
    ['Cedro do Bosque', 2, 39, '#b8742a', '#4a2a1a', null, { s: 'pfTall', f: 'wood' }],
    ['Talquinho de Nuvem', 2, 32, '#dcd0ff', '#ffffff', null, { s: 'pfRound', f: 'powder' }],
    ['Caramelo Estrelado', 3, 72, '#e88a2a', '#e8b86a', 'natal', { s: 'pfStar', f: 'sweet' }],
    ['Jardim da Rainha', 3, 88, '#ff5f8f', '#e8b86a', 'maes', { s: 'pfFlower', f: 'floral' }],
    ['Esmeralda da Mata', 3, 90, '#2fb47a', '#e8b86a', null, { s: 'pfGem', f: 'fresh' }],
  ] },
  { cat: 'lips', shape: 'lipstick', box: 24, rows: [
    ['Batom Beijinho', 1, 6, '#e8336f', '#ffd3e6', 'namorados'],
    ['Batom Cereja Mate', 1, 6, '#b5123a', '#2a2a2a'],
    ['Batom Nude Pêssego', 1, 6, '#d98f7a', '#f2d6c8'],
    ['Batom Uva Vibe', 1, 7, '#7a2a6a', '#2a2a2a'],
    ['Batom Coral Sol', 1, 7, '#ff6f61', '#ffd3e6', 'verao'],
    ['Batom Rosa Chiclete', 1, 7, '#ff6fb5', '#ffffff'],
    ['Batom Vermelho Paixão', 2, 11, '#d0102a', '#e8b86a', 'namorados'],
    ['Batom Malva Seda', 2, 11, '#b07a8a', '#e8b86a'],
    ['Batom Cacau Cremoso', 2, 11, '#7a4a3a', '#e8b86a'],
    ['Batom Ouro Rosé', 3, 19, '#c96a7a', '#e8b86a', 'natal'],
  ] },
  { cat: 'lips', shape: 'gloss', box: 24, rows: [
    ['Gloss Cristal', 1, 5, '#ffe6f0', '#ffffff'],
    ['Gloss Morango Glitter', 1, 6, '#ff7aa8', '#ffffff'],
    ['Gloss Melzinho', 1, 6, '#f2b45a', '#ffffff'],
    ['Gloss Volume Pink', 2, 10, '#ff3f9e', '#e8b86a'],
    ['Gloss Óleo de Cereja', 2, 10, '#c2185b', '#e8b86a', 'namorados'],
    ['Gloss Holográfico', 3, 15, '#d7b8ff', '#c0c0c8'],
  ] },
  { cat: 'nails', shape: 'polish', glass: true, box: 24, rows: [
    ['Esmalte Algodão', 1, 4, '#fff0f6', '#2a2a2a'],
    ['Esmalte Pink Pop', 1, 4, '#ff3f9e', '#2a2a2a'],
    ['Esmalte Vermelho Clássico', 1, 4, '#c2102a', '#2a2a2a'],
    ['Esmalte Lavanda', 1, 4, '#c3a6ff', '#2a2a2a'],
    ['Esmalte Menta', 1, 4, '#9fe6c8', '#2a2a2a', 'verao'],
    ['Esmalte Céu Azul', 1, 4, '#8ccfff', '#2a2a2a', 'verao'],
    ['Esmalte Nude Café', 1, 4, '#c8a08a', '#2a2a2a'],
    ['Esmalte Glitter Estrela', 2, 7, '#e8d8ff', '#e8b86a', 'natal'],
    ['Esmalte Preto Rock', 1, 4, '#1f1a24', '#2a2a2a'],
    ['Esmalte Coral Tropical', 1, 4, '#ff7f66', '#2a2a2a', 'verao'],
    ['Esmalte Holo Unicórnio', 2, 8, '#ffc6ef', '#c0c0c8'],
    ['Esmalte Gel Efeito Vidro', 3, 12, '#ff9ac4', '#e8b86a'],
  ] },
  { cat: 'nails', shape: 'giftbox', box: 6, rows: [
    ['Kit Manicure Fofa', 2, 18, '#ffb3d1', '#ffffff'],
    ['Kit Unhas Arco-Íris', 2, 20, '#c3a6ff', '#ffffff'],
    ['Kit Nail Art Studio', 3, 34, '#ff5fa2', '#e8b86a', 'natal'],
  ] },
  { cat: 'face', shape: 'compact', box: 12, rows: [
    ['Blush Bochechinha', 1, 9, '#ff8fa8', '#2a2a2a'],
    ['Blush Pêssego Luz', 1, 9, '#ffad8a', '#2a2a2a', 'verao'],
    ['Pó Solto Nuvem', 1, 10, '#f2d6c8', '#ffffff'],
    ['Sombra Paleta Sunset', 2, 22, '#ff9a5a', '#2a2a2a', null, { s: 'palette' }],
    ['Sombra Paleta Galáxia', 2, 24, '#6a4aa8', '#2a2a2a', null, { s: 'palette' }],
    ['Sombra Paleta Rosé', 2, 24, '#e8a0b4', '#e8b86a', 'maes', { s: 'palette' }],
    ['Iluminador Pérola', 2, 18, '#fff3e6', '#e8b86a'],
    ['Contorno Mágico', 2, 16, '#a8786a', '#2a2a2a', null, { s: 'palette' }],
    ['Paleta Festa Dourada', 3, 38, '#e8b86a', '#2a2a2a', 'natal', { s: 'palette' }],
  ] },
  { cat: 'face', shape: 'tube', box: 12, rows: [
    ['Base Leve Tom 1', 1, 12, '#f6dcc8', '#ffffff'],
    ['Base Leve Tom 2', 1, 12, '#e2b896', '#ffffff'],
    ['Base Leve Tom 3', 1, 12, '#b98463', '#ffffff'],
    ['Base Leve Tom 4', 1, 12, '#8a5a3e', '#ffffff'],
    ['Base Matte Pro', 2, 24, '#d9a986', '#2a2a2a'],
    ['Primer Glow', 2, 20, '#ffe6f0', '#e8b86a'],
    ['Corretivo Disfarça', 1, 10, '#f2c8a8', '#ffffff'],
  ] },
  { cat: 'face', shape: 'mascara', box: 24, rows: [
    ['Máscara Cílios de Boneca', 1, 10, '#2a2a2a', '#ff5fa2'],
    ['Máscara Volume Bomba', 2, 16, '#1a1a1a', '#e8b86a'],
    ['Máscara À Prova d\'Água', 2, 17, '#1a1a2a', '#8ccfff', 'verao'],
    ['Delineador Gatinho', 1, 9, '#111111', '#ff5fa2'],
  ] },
  { cat: 'skin', shape: 'dropper', glass: true, box: 12, rows: [
    ['Sérum Vitamina Sol', 2, 26, '#ffcf6b', '#2a2a2a'],
    ['Sérum Hialurônico Gota', 2, 28, '#c8ecff', '#ffffff'],
    ['Sérum Noite Calma', 3, 44, '#6a4aa8', '#e8b86a'],
    ['Óleo Facial Rosa Mosqueta', 2, 24, '#ffb3a8', '#e8b86a', 'maes'],
  ] },
  { cat: 'skin', shape: 'jar', box: 12, rows: [
    ['Hidratante Nuvem', 1, 14, '#ffffff', '#ff8cc0'],
    ['Creme Mãos de Fada', 1, 8, '#ffe6f0', '#e8b86a', 'maes'],
    ['Máscara Facial Argila Rosa', 2, 18, '#ffb3c8', '#ffffff'],
    ['Creme Noturno Lua', 3, 42, '#3a3a6a', '#e8b86a'],
    ['Esfoliante Açúcar Mel', 2, 16, '#f2b45a', '#ffffff'],
  ] },
  { cat: 'skin', shape: 'tube', box: 12, rows: [
    ['Protetor Solar FPS 50', 1, 16, '#ffe14a', '#ff8a3a', 'verao'],
    ['Protetor Solar Toque Seco', 2, 22, '#ffffff', '#ff8a3a', 'verao'],
    ['Gel Limpeza Pepino', 1, 12, '#9fe6a8', '#ffffff'],
    ['Hidratante Labial Morango', 1, 5, '#ff6b8f', '#ffffff'],
    ['Pós-Sol Aloe Gelado', 1, 12, '#8fd16a', '#ffffff', 'verao'],
  ] },
  { cat: 'hair', shape: 'pump', box: 8, rows: [
    ['Shampoo Brilho de Seda', 1, 14, '#ffd6ec', '#ffffff'],
    ['Condicionador Seda', 1, 14, '#ff9ac4', '#ffffff'],
    ['Shampoo Cachos Felizes', 2, 18, '#b48cff', '#ffffff'],
    ['Leave-in Nuvem de Cachos', 2, 20, '#d7b8ff', '#e8b86a'],
    ['Óleo Capilar Ouro Líquido', 3, 34, '#f2b45a', '#2a2a2a'],
    ['Shampoo Verão Salgado', 1, 15, '#8ccfff', '#ffffff', 'verao'],
  ] },
  { cat: 'hair', shape: 'jar', box: 8, rows: [
    ['Máscara Capilar Banana', 1, 16, '#ffe14a', '#ffffff'],
    ['Máscara Reconstrução', 2, 24, '#ff8cc0', '#e8b86a'],
    ['Pomada Penteado Fofo', 1, 12, '#c3a6ff', '#2a2a2a'],
  ] },
  { cat: 'supl', shape: 'tub', box: 6, rows: [
    ['Colágeno Rosa Fit', 2, 38, '#ff8cc0', '#ffffff'],
    ['Whey Morango Pote', 2, 48, '#ff6b8f', '#2a2a2a'],
    ['Whey Baunilha Pote', 2, 48, '#f6e2b8', '#2a2a2a'],
    ['Whey Chocolate Pote', 2, 48, '#7a4a3a', '#2a2a2a'],
    ['Colágeno Verão Limão', 2, 38, '#ffe14a', '#ffffff', 'verao'],
  ] },
  { cat: 'supl', shape: 'pills', box: 12, rows: [
    ['Vitamina C Gotinha', 1, 14, '#ffb84a', '#ffffff'],
    ['Biotina Cabelo & Unha', 2, 22, '#d7b8ff', '#ffffff'],
    ['Multivitamínico Bloop', 2, 24, '#8fd16a', '#ffffff'],
    ['Ômega Beleza', 2, 26, '#8ccfff', '#ffffff'],
  ] },
  { cat: 'acc', shape: 'brush', box: 12, rows: [
    ['Pincel Kabuki Fofo', 1, 10, '#ff8cc0', '#e8b86a'],
    ['Kit Pincéis Nuvem', 2, 24, '#ffd6ec', '#e8b86a', null, { s: 'brushset' }],
    ['Escova Desembaraça', 1, 12, '#b48cff', '#ffffff', null, { s: 'hairbrush' }],
    ['Esponja Gota Mágica', 1, 5, '#ff5fa2', '#ff5fa2', null, { s: 'sponge' }],
    ['Curvex Rosé', 1, 9, '#c0c0c8', '#ff8cc0', null, { s: 'curler' }],
  ] },
  { cat: 'acc', shape: 'pouch', box: 8, rows: [
    ['Necessaire Coração', 1, 14, '#ff8cc0', '#e8b86a'],
    ['Necessaire Viagem', 2, 22, '#6aa8ff', '#e8b86a', 'verao'],
    ['Bolsinha Glitter', 2, 18, '#e8d8ff', '#c0c0c8', 'natal'],
    ['Kit Presilhas Laço', 1, 8, '#ffb3d1', '#ffffff', null, { s: 'clips' }],
    ['Espelhinho Bolso', 1, 7, '#ffd6ec', '#c0c0c8', null, { s: 'hmirror' }],
  ] },
  { cat: 'gift', shape: 'giftbox', box: 4, rows: [
    ['Kit Mãe Rainha', 2, 58, '#ff7aa8', '#e8b86a', 'maes'],
    ['Kit Amor de Namorados', 2, 56, '#e8336f', '#e8b86a', 'namorados'],
    ['Kit Natal Encantado', 2, 60, '#2fa35a', '#e83a3a', 'natal'],
    ['Kit Verão na Praia', 1, 36, '#ffcf6b', '#8ccfff', 'verao'],
    ['Kit Spa em Casa', 2, 52, '#9fe6c8', '#ffffff'],
    ['Kit Primeira Maquiagem', 1, 34, '#ffd6ec', '#ff5fa2'],
    ['Caixa Surpresa Bloop', 3, 80, '#ff5fa2', '#e8b86a', 'black'],
    ['Kit Luxo Dourado', 3, 120, '#2a1a2a', '#e8b86a', 'natal'],
  ] },
];

/** hash determinístico simples (para popularidade/pico por produto) */
function h(s: string, k: number): number {
  let x = 2166136261 ^ k;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619);
  return ((x >>> 0) % 10000) / 10000;
}
const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function buildRows(rows: typeof ROWS, cats: Category[], kind: 'beauty' | 'grocery'): Product[] {
  const PRODUCTS: Product[] = [];
for (const grp of rows) {
  const cat = cats.find((c) => c.id === grp.cat)!;
  for (const [name, tier, cost, color, cap, season, x] of grp.rows) {
    const id = slug(name);
    const markup = 1.6 + h(id, 1) * 0.6;
    const lvl = Math.max(cat.lvl, tier === 1 ? 1 : tier === 2 ? 4 : 15, grp.cat === 'perfume' && tier === 3 ? 15 : 0, grp.shape === 'giftbox' && grp.cat === 'nails' ? 7 : 0);
    PRODUCTS.push({
      id,
      name,
      cat: grp.cat,
      shape: x?.s ?? grp.shape,
      tier,
      cost,
      mkt: Math.round(cost * markup) - 0.1,
      color,
      cap,
      glass: !!grp.glass,
      lvl,
      box: grp.box,
      pop: 0.4 + h(id, 2) * 0.6 - (tier - 1) * 0.08,
      peak: Math.floor(h(id, 3) * YEAR),
      width: 10 + h(id, 4) * 25,
      season: season ?? undefined,
      cold: grp.cold,
      fam: x?.f,
      kind,
      n: PRODUCTS.length,
    });
  }
}
  return PRODUCTS;
}
const BEAUTY = buildRows(ROWS, CATS, 'beauty');
const BEAUTY_CATS = [...CATS];
export const PRODUCTS: Product[] = [...BEAUTY];
export const PROD: Record<string, Product> = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));

/* ------------------------------ MERCADINHO (mesmo motor, outro catálogo) ------------------------------ */
export const G_CATS: Category[] = [
  { id: 'fruit', get name() { return t('pink.cat.fruit', 'Frutas'); }, lvl: 1, price: 0, color: '#ff6b6b', icon: 'apple' },
  { id: 'veg', get name() { return t('pink.cat.veg', 'Verduras e legumes'); }, lvl: 1, price: 0, color: '#5aa056', icon: 'carrot' },
  { id: 'pantry', get name() { return t('pink.cat.pantry', 'Mercearia'); }, lvl: 1, price: 0, color: '#e8b46a', icon: 'box' },
  { id: 'drinks', get name() { return t('pink.cat.drinks', 'Bebidas'); }, lvl: 1, price: 0, color: '#6aa8ff', icon: 'splash' },
  { id: 'dairy', get name() { return t('pink.cat.dairy', 'Laticínios'); }, lvl: 2, price: 300, color: '#8fdcff', icon: 'milk' },
  { id: 'bakery', get name() { return t('pink.cat.bakery', 'Padaria'); }, lvl: 4, price: 700, color: '#e8b46a', icon: 'bread' },
  { id: 'meat', get name() { return t('pink.cat.meat', 'Açougue'); }, lvl: 5, price: 1200, color: '#ff7a7a', icon: 'meat' },
  { id: 'frozen', get name() { return t('pink.cat.frozen', 'Congelados'); }, lvl: 6, price: 1000, color: '#8fc8ff', icon: 'fridge' },
  { id: 'clean', get name() { return t('pink.cat.clean', 'Limpeza'); }, lvl: 8, price: 1800, color: '#9fe6c8', icon: 'mop' },
];
const G_ROWS: typeof ROWS = [
  { cat: 'fruit', shape: 'apple', box: 20, rows: [
    ['Maçã Vermelhinha', 1, 0.6, '#e0262e', '#5aa056'],
    ['Laranja Suco Bom', 1, 0.5, '#ff8c1a', '#5aa056', 'verao', { s: 'orange' }],
    ['Limão Azedinho', 1, 0.4, '#7cc42e', '#4a8a2a', 'verao', { s: 'lemon' }],
    ['Pêssego Aveludado', 2, 1.2, '#ffab6a', '#5aa056', null, { s: 'peach' }],
    ['Maçã Verde Crocante', 1, 0.7, '#8fd03a', '#5a3a2a'],
    ['Tomate Rubi', 1, 0.5, '#e02a1e', '#4a8a2a', null, { s: 'tomato' }],
    ['Banana Macaquinho', 1, 0.8, '#ffd21e', '#8a6a1e', null, { s: 'banana' }],
    ['Uva Roxinha', 1, 1.4, '#6a2a8a', '#5aa056', null, { s: 'grape' }],
    ['Uva Verde Docinha', 2, 1.6, '#a8d04a', '#5aa056', 'verao', { s: 'grape' }],
    ['Pera Sininho', 1, 0.9, '#c8d84a', '#5a3a2a', null, { s: 'pear' }],
    ['Manga Sol Poente', 2, 1.3, '#ffa82a', '#5aa056', 'verao', { s: 'mango' }],
    ['Abacate Cremoso', 2, 1.5, '#4a7a2e', '#5a3a2a', null, { s: 'avocado' }],
  ] },
  { cat: 'fruit', shape: 'pineapple', box: 8, rows: [
    ['Abacaxi Coroado', 1, 2.4, '#f0a82a', '#4a8a2a', 'verao'],
    ['Morango na Caixinha', 1, 2.6, '#e8243a', '#4a8a2a', null, { s: 'berries' }],
  ] },
  { cat: 'fruit', shape: 'melon', box: 4, rows: [
    ['Melancia Geladinha', 2, 4.2, '#2f8a3a', '#4a8a2a', 'verao'],
  ] },
  { cat: 'veg', shape: 'carrot', box: 16, rows: [
    ['Cenoura Laranjinha', 1, 0.4, '#ff7a1a', '#5aa056'],
    ['Pepino Fresquinho', 1, 0.5, '#3a7a32', '#6ab04a', 'verao', { s: 'cucumber' }],
    ['Abobrinha da Horta', 1, 0.6, '#8ac05a', '#3a6a2a', null, { s: 'cucumber' }],
    ['Milho Dourado', 2, 0.9, '#ffc92e', '#7ab04a', 'junina', { s: 'corn' }],
    ['Berinjela Roxinha', 2, 1.0, '#4a1f5e', '#5aa056', null, { s: 'eggplant' }],
    ['Batata da Terra', 1, 0.4, '#d8a868', '#8a6a3a', null, { s: 'potato' }],
    ['Batata-Doce Rosada', 2, 0.7, '#b8586a', '#8a6a3a', 'junina', { s: 'potato' }],
    ['Cebola Chorona', 1, 0.5, '#d88a3a', '#8a6a3a', null, { s: 'onion' }],
    ['Pimentão Vermelho', 1, 0.8, '#d8221e', '#4a8a2a', null, { s: 'pepper' }],
    ['Pimentão Amarelo', 2, 0.9, '#ffc21a', '#4a8a2a', null, { s: 'pepper' }],
  ] },
  { cat: 'veg', shape: 'lettuce', box: 8, rows: [
    ['Alface Crespinha', 1, 0.9, '#7cc84a', '#4a8a2a'],
    ['Brócolis Arvorezinha', 1, 1.3, '#3f8a3a', '#4a8a2a', null, { s: 'broccoli' }],
    ['Abóbora da Bruxinha', 2, 2.8, '#f0801e', '#4a8a2a', 'junina', { s: 'pumpkin' }],
  ] },
  { cat: 'pantry', shape: 'sack', box: 8, rows: [
    ['Arroz Soltinho 1kg', 1, 3, '#fbf6ea', '#e8343a'],
    ['Feijão Caseiro 1kg', 1, 4, '#7a3a2a', '#ffb52a'],
    ['Farinha Nuvem', 1, 2.5, '#eaf4ff', '#4a90e8', null, { s: 'brick' }],
    ['Açúcar Cristalzinho', 1, 2.8, '#ffe3ef', '#ff5fa2', null, { s: 'brick' }],
    ['Macarrão Parafuso', 1, 2.2, '#ffcf4a', '#2a5aa8', null, { s: 'pasta' }],
    ['Café Bom Dia', 1, 4.6, '#6a2f1a', '#e8b86a', null, { s: 'brick' }],
    ['Pipoca Estourada', 1, 1.6, '#e8243a', '#ffd34a', 'junina', { s: 'snack' }],
    ['Salgadinho Croc Croc', 1, 2.1, '#ff9a1e', '#e8343a', null, { s: 'snack' }],
  ] },
  { cat: 'pantry', shape: 'can', box: 12, rows: [
    ['Milho em Lata Sol', 1, 1.8, '#ffc92e', '#c0c0c8'],
    ['Ervilha Verdinha', 1, 1.8, '#4a9a3a', '#c0c0c8'],
    ['Molho de Tomate Nona', 1, 2.0, '#d8281e', '#c0c0c8'],
    ['Sardinha do Mar', 2, 3.2, '#2a6ac8', '#c0c0c8', null, { s: 'tin' }],
    ['Biscoito Recheado Lua', 1, 1.5, '#5a3ac8', '#ffd34a', null, { s: 'cookies' }],
    ['Chocolate Barrinha', 1, 2.2, '#8a1e3a', '#e8b86a', null, { s: 'choc' }],
  ] },
  { cat: 'pantry', shape: 'cereal', box: 8, rows: [
    ['Cereal Argolinha', 1, 4.4, '#ff8a1e', '#2a8ae8'],
    ['Óleo Dourado', 1, 3.4, '#ffd84a', '#e8b01e', null, { s: 'oil' }],
    ['Geleia de Morango', 2, 3.9, '#d81e3a', '#ffffff', null, { s: 'jam' }],
  ] },
  { cat: 'drinks', shape: 'pet', box: 6, rows: [
    ['Água Cristalina 1,5L', 1, 1.2, '#bfe8ff', '#2a7ae8'],
    ['Refri Guaraná Bloop', 1, 2.8, '#2fa35a', '#e8343a', 'verao', { s: 'soda' }],
    ['Refri Cola Bolha', 1, 2.8, '#4a1a10', '#e8343a', 'verao', { s: 'soda' }],
    ['Suco de Uva Vinhedo', 2, 4.5, '#6a1f7a', '#ffd34a', null, { s: 'juice' }],
    ['Chá Gelado Pêssego', 2, 3.6, '#ff9a4a', '#ffffff', 'verao', { s: 'juice' }],
  ] },
  { cat: 'drinks', shape: 'tetra', box: 12, rows: [
    ['Suquinho de Laranja', 1, 1.4, '#ff9a1e', '#3fa34a'],
    ['Água de Coco Praia', 1, 1.8, '#8ad8a0', '#2f8a4a', 'verao'],
    ['Lata Guaraná Bloop', 1, 1.5, '#2fa35a', '#c0c0c8', 'verao', { s: 'sodacan' }],
    ['Lata Limão Trovão', 1, 1.5, '#c8e01e', '#c0c0c8', null, { s: 'sodacan' }],
  ] },
  { cat: 'dairy', shape: 'carton', box: 12, cold: 1, rows: [
    ['Leite Vaquinha 1L', 1, 1.8, '#ffffff', '#3a8ae8'],
    ['Leite Chocolate Mu', 1, 2.4, '#7a4a3a', '#5a2a1a'],
    ['Iogurte Morango Pote', 2, 3.0, '#ffb3d1', '#ff5fa2', null, { s: 'yogurt' }],
    ['Requeijão Cremosinho', 2, 3.8, '#fff3c4', '#2a5aa8', null, { s: 'cup' }],
    ['Queijo Furadinho', 1, 4.8, '#ffc93a', '#e8641e', null, { s: 'cheese' }],
    ['Manteiga Fazendinha', 1, 3.4, '#ffe27a', '#3fa34a', null, { s: 'butter' }],
    ['Ovos da Galinha Cocó', 1, 3.6, '#b8a890', '#ffffff', null, { s: 'eggs' }],
  ] },
  { cat: 'bakery', shape: 'loaf', box: 10, rows: [
    ['Pão de Forma Fofinho', 1, 3.2, '#ffcf6a', '#ffffff'],
    ['Bolo de Cenoura Vovó', 2, 6.5, '#ff9a3a', '#5a2a18', 'maes', { s: 'cake' }],
    ['Pão Integral Grãos', 2, 4.2, '#b8804a', '#ffffff'],
    ['Pão Francês Quentinho', 1, 0.5, '#e0a04e', '#f6dca8', null, { s: 'bun' }],
    ['Baguete Crocante', 1, 1.6, '#d8923e', '#f6dca8', null, { s: 'baguette' }],
    ['Croissant Folhadinho', 2, 1.9, '#d88a34', '#f6dca8', null, { s: 'croissant' }],
    ['Rosquinha Glacê Rosa', 1, 1.4, '#ff7fb8', '#ffffff', null, { s: 'donut' }],
    ['Rosquinha Chocolate', 2, 1.6, '#5a2a18', '#ffffff', null, { s: 'donut' }],
    ['Bolo Formigueiro', 2, 6.8, '#f0dcb8', '#5a2a18', 'junina', { s: 'cake' }],
  ] },
  { cat: 'meat', shape: 'steak', box: 8, cold: 2, rows: [
    ['Bife Bovino Macio', 1, 9, '#c4262e', '#f4f4f4'],
    ['Frango Coxinha', 1, 6, '#f2b090', '#f4f4f4', null, { s: 'drum' }],
    ['Linguiça Caipira', 1, 7, '#b8402e', '#f4f4f4', null, { s: 'sausage' }],
    ['Picanha de Domingo', 3, 22, '#b01e2a', '#f4f4f4', null, { s: 'roast' }],
    ['Peixe Fresco Filé', 2, 12, '#9ab8cc', '#f4f4f4', null, { s: 'fish' }],
    ['Carne Moída Fina', 1, 8, '#c8403e', '#f4f4f4', null, { s: 'mince' }],
    ['Frango Inteiro Fresco', 1, 8, '#f6c8a0', '#f4f4f4', 'natal', { s: 'chicken' }],
  ] },
  { cat: 'frozen', shape: 'frozenbox', box: 8, cold: 2, rows: [
    ['Pizza Congelada Bolha', 1, 7, '#d8281e', '#3fa34a'],
    ['Lasanha da Nona', 2, 9, '#c84a1e', '#ffd34a'],
    ['Sorvete Napolitano', 1, 8, '#ff9ac4', '#ffffff', 'verao', { s: 'icetub' }],
    ['Sorvete Flocos de Neve', 2, 9, '#bfe8ff', '#3a6ae8', 'verao', { s: 'icetub' }],
    ['Batata Palito Gelada', 1, 6, '#ffc21a', '#d8281e', null, { s: 'snack' }],
  ] },
  { cat: 'clean', shape: 'cleaner', box: 8, rows: [
    ['Detergente Brilha Prato', 1, 1.6, '#7ae08a', '#ffffff', null, { s: 'detergent' }],
    ['Amaciante Nuvem Azul', 2, 5.5, '#6ab8ff', '#ffffff', null, { s: 'softener' }],
    ['Desinfetante Lavanda', 1, 3.2, '#a884ff', '#ffffff'],
    ['Limpa-Vidro Espelhinho', 1, 3.8, '#4ac8ff', '#ff8a1e', null, { s: 'trigger' }],
    ['Sabão em Pó Espuminha', 1, 5.2, '#2a7ae8', '#ffd34a', null, { s: 'cereal' }],
    ['Sabonete Florzinha', 1, 1.2, '#ff9ac4', '#ffffff', null, { s: 'soapbar' }],
    ['Papel Higiênico Fofura', 1, 4.8, '#a8d8ff', '#ffffff', null, { s: 'tp' }],
    ['Esponja Esfrega-Esfrega', 1, 1.8, '#2fa35a', '#ffd34a', null, { s: 'scourer' }],
  ] },
];
const GROCERY = buildRows(G_ROWS, G_CATS, 'grocery');
/** troca o catálogo ativo (Minha Loja/Fábrica = beleza; Mercadinho = mercado) — mesmos arrays/mapas */
export function useCatalog(kind: 'beauty' | 'grocery'): void {
  const list = kind === 'grocery' ? GROCERY : BEAUTY;
  const cats = kind === 'grocery' ? G_CATS : BEAUTY_CATS;
  PRODUCTS.length = 0;
  PRODUCTS.push(...list);
  for (const k of Object.keys(PROD)) delete PROD[k];
  for (const p of list) PROD[p.id] = p;
  SEASONS.length = 0;
  SEASONS.push(...(kind === 'grocery' ? G_SEASONS : B_SEASONS));
  CATS.length = 0;
  CATS.push(...cats);
  for (const k of Object.keys(CAT)) delete (CAT as Record<string, Category>)[k];
  for (const c of cats) (CAT as Record<string, Category>)[c.id] = c;
}

/** procura relativa do produto num dia (0.15..~5) */
export function demand(p: Product, day: number): number {
  const d = ((day % YEAR) + YEAR) % YEAR;
  let dd = Math.abs(d - p.peak);
  dd = Math.min(dd, YEAR - dd);
  const bell = Math.exp(-(dd * dd) / (2 * p.width * p.width));
  let k = p.pop * (0.65 + 0.7 * bell);
  const s = seasonAt(day);
  if (s) {
    k *= s.boost[p.cat] ?? 1;
    if (s.all) k *= s.all;
    if (p.season === s.id) k *= 1.5;
  }
  return Math.max(0.15, k);
}

/** nível do jogo: o produto está liberado (com a licença da categoria comprada)? */
export function unlocked(p: Product, level: number, licenses: string[]): boolean {
  const c = CAT[p.cat];
  return level >= p.lvl && (c.price === 0 || licenses.includes(c.id));
}

/** preço formatado em "moedinhas Bloop" (B$) */
export function money(n: number): string {
  const neg = n < 0;
  const v = Math.abs(n);
  const s = v >= 1000 ? Math.round(v).toLocaleString('pt-BR') : v.toFixed(2).replace('.', ',');
  return (neg ? '-' : '') + 'B$ ' + s;
}

for (const tab of [CATS, BEAUTY_CATS, G_CATS, PRODUCTS, GROCERY]) livre(tab, 'lvl', 1);
