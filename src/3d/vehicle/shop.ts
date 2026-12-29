/* ============================================================
 *  LOJA DA OFICINA — o que dá para trocar no caminhão. Só dados (sem malha): cada peça é um VALOR de um campo da
 *  aparência (custom/look.ts). A tela põe o valor no campo e chama hauler.apply(look); a câmera vem de hauler.where(campo)
 *  e a miniatura de custom/item.ts.
 *  Valor gravado: `id` ou `id-acabamento` (p pintado, d detalhe, c cromado, k preto, a aço).
 * ============================================================ */
import { t } from '../../i18n';
import type { TruckLook } from './custom/look';
import { type ChassisId, type Finish, PARTS, type Slot } from './kit/spec';

export type ShopGroup = 'rodas' | 'pintura' | 'parachoque' | 'luzes' | 'cabine' | 'gps' | 'bancos' | 'volante' | 'motorista' | 'buzina' | 'motor' | 'placa' | 'teto' | 'lateral' | 'suspensao';
export interface ShopItem {
  /** nunca muda depois de publicado */
  id: string;
  name: () => string;
  price: number;
  /** acabamentos; o primeiro é o de fábrica */
  fin?: Finish[];
  /** vazio = serve em todos */
  only?: ChassisId[];
}
export interface ShopCat {
  /** campo da aparência que a peça troca */
  id: keyof TruckLook;
  group: ShopGroup;
  name: () => string;
  /** peça com malha, cor da paleta ou escolha sem malha (acabamento, som, texto) */
  kind: 'part' | 'color' | 'look' | 'text';
  view: 'fora' | 'dentro' | 'banco';
  /** aceita ficar sem a peça ('nada') */
  none?: boolean;
  /** número em centímetros [menor, maior, passo] */
  range?: [number, number, number];
  items: ShopItem[];
}
type Row = [id: string, nome: string, price: number, fin?: Finish[]];
const list = (cat: string, rows: Row[]): ShopItem[] => rows.map(([id, nome, price, fin]) => ({ id, name: () => t(`ouro.shop.${cat}.${id}`, nome), price, fin }));
/** peças do kit: nome e acabamentos de kit/spec.ts, preço em ordem */
const kit = (cat: string, s: Slot, ...price: number[]): ShopItem[] => list(cat, PARTS[s].map((p, i) => [p.id, p.nome, price[i] ?? price[price.length - 1], p.fin]));
const cat = (id: keyof TruckLook, group: ShopGroup, nome: string, kind: ShopCat['kind'], view: ShopCat['view'], items: ShopItem[] = [], more: Partial<ShopCat> = {}): ShopCat => ({ id, group, name: () => t(`ouro.shop.${id}`, nome), kind, view, items, ...more });
const cor = (id: keyof TruckLook, group: ShopGroup, nome: string, view: ShopCat['view']): ShopCat => cat(id, group, nome, 'color', view);
const NONE = { none: true };

export const SHOP: ShopCat[] = [
  // rodas
  cat('rim', 'rodas', 'Roda', 'part', 'fora', kit('rim', 'roda', 0, 1800, 2600, 3400)),
  cat('tyre', 'rodas', 'Pneu', 'part', 'fora', kit('tyre', 'pneu', 0, 1200, 1900)),
  cat('nut', 'rodas', 'Porca', 'part', 'fora', kit('nut', 'porca', 0, 300, 700, 900)),
  cor('rimColor', 'rodas', 'Cor da roda', 'fora'),
  cat('paralama', 'rodas', 'Para-lama', 'part', 'fora', kit('paralama', 'paralama', 0, 1400, 1100), NONE),
  // frente
  cat('parachoque', 'parachoque', 'Para-choque', 'part', 'fora', kit('parachoque', 'parachoque', 0, 2200, 3600)),
  cat('guard', 'parachoque', 'Quebra-mato', 'part', 'fora', kit('guard', 'guarda', 1500, 2800, 3200), NONE),
  cat('grille', 'parachoque', 'Grade', 'part', 'fora', list('grille', [['laminas', 'Lâminas', 0], ['colmeia', 'Colmeia', 1200], ['barras', 'Barras em pé', 1500]])),
  // luzes
  cat('milha', 'luzes', 'Farol auxiliar', 'part', 'fora', kit('milha', 'milha', 900, 1100, 1600), NONE),
  cat('luzteto', 'luzes', 'Luzes do teto', 'part', 'fora', kit('luzteto', 'luzteto', 600, 1800, 2400), NONE),
  cor('head', 'luzes', 'Cor da luz', 'fora'),
  cat('sign', 'luzes', 'Letreiro do para-brisa', 'text', 'fora', list('sign', [['letreiro', 'Letreiro de luz', 1900]]), NONE),
  cat('strip', 'luzes', 'Luz do painel', 'part', 'dentro', list('strip', [['linha', 'Um fio', 500], ['dupla', 'Dois fios', 900]]), NONE),
  cor('led', 'luzes', 'Cor da luz de dentro', 'dentro'),
  // teto e lateral
  cat('defletor', 'teto', 'Defletor', 'part', 'fora', kit('defletor', 'defletor', 1500, 0, 1900), NONE),
  cat('pala', 'teto', 'Quebra-sol', 'part', 'fora', kit('pala', 'pala', 0, 1300), NONE),
  cat('clima', 'teto', 'Climatizador', 'part', 'fora', kit('clima', 'clima', 1700, 1900), NONE),
  cat('antena', 'teto', 'Antena', 'part', 'fora', kit('antena', 'antena', 0, 400, 1500, 600), NONE),
  cat('escape', 'lateral', 'Escapamento', 'part', 'fora', kit('escape', 'escape', 0, 2100, 1600)),
  cat('tanque', 'lateral', 'Tanque', 'part', 'fora', kit('tanque', 'tanque', 0, 1800, 2300)),
  cat('saia', 'lateral', 'Saia lateral', 'part', 'fora', kit('saia', 'saia', 2000, 2900, 1500), NONE),
  cat('retrovisor', 'lateral', 'Retrovisor', 'part', 'fora', kit('retrovisor', 'retrovisor', 0, 1200, 2600)),
  // suspensão
  cat('susF', 'suspensao', 'Altura da frente', 'look', 'fora', [], { range: [-10, 42, 1] }),
  cat('susR', 'suspensao', 'Altura da traseira', 'look', 'fora', [], { range: [-10, 42, 1] }),
  // buzina, motor, placa
  cat('buzina', 'buzina', 'Buzina', 'part', 'fora', kit('buzina', 'buzina', 0, 900, 2200), NONE),
  cat('hornS', 'buzina', 'Som da buzina', 'look', 'fora', list('hornS', [['padrao', 'Padrão', 0]])),
  cat('engS', 'motor', 'Som do motor', 'look', 'fora', list('engS', [['padrao', 'Padrão', 0]])),
  cat('plate', 'placa', 'Placa', 'text', 'fora', list('plate', [['placa', 'Placa com texto', 2500]])),
  // volante
  cat('steer', 'volante', 'Volante', 'part', 'dentro', list('steer', [['classico', 'Estradeiro', 0], ['esporte', 'Base reta', 2400], ['madeira', 'Madeira', 2100], ['antigo', 'Aro fino', 1500], ['luxo', 'Luxo', 3600], ['trabalho', 'Trabalho', 900], ['corrida', 'Corrida', 2800], ['futuro', 'Manche', 4800], ['corda', 'Couro trançado', 1900], ['corrente', 'Corrente', 3200]])),
  cor('steerColor', 'volante', 'Cor do aro', 'dentro'),
  cor('spoke', 'volante', 'Cor dos raios', 'dentro'),
  // navegador e miudezas
  cat('gps', 'gps', 'Navegador', 'part', 'dentro', list('gps', [['fino', 'Fino', 0], ['robusto', 'Emborrachado', 900], ['viseira', 'Com viseira', 700], ['ventosa', 'Na ventosa', 500], ['madeira', 'Moldura de madeira', 1600]])),
  cat('mug', 'cabine', 'Caneca', 'part', 'dentro', list('mug', [['esmalte', 'Esmaltada', 150], ['preta', 'Preta', 150], ['termica', 'Térmica', 300], ['copo', 'Copo de café', 80]]), NONE),
  cat('glasses', 'cabine', 'Óculos', 'part', 'dentro', list('glasses', [['aviador', 'Aviador', 350], ['quadrado', 'Quadrado', 250], ['redondo', 'Redondo', 250]]), NONE),
  cat('dice', 'cabine', 'Dados de pelúcia', 'part', 'dentro', list('dice', [['vermelho', 'Vermelhos', 200], ['preto', 'Pretos', 200], ['branco', 'Brancos', 200]]), NONE),
  cat('fob', 'cabine', 'Chaveiro', 'part', 'dentro', list('fob', [['couro', 'Couro', 0], ['engrenagem', 'Engrenagem', 180], ['dado', 'Dado', 120], ['ferradura', 'Ferradura', 150]]), NONE),
  cat('trinket', 'cabine', 'Enfeite do painel', 'part', 'dentro', list('trinket', [['pepita', 'Pepita', 900], ['pinheiro', 'Cheirinho', 60], ['boneco', 'Boneco', 250], ['bandeirolas', 'Bandeirolas', 180]]), NONE),
  cat('px', 'cabine', 'Rádio PX', 'part', 'dentro', list('px', [['preto', 'Preto', 800], ['cromado', 'Cromado', 1300]]), NONE),
  // bancos e cores de dentro
  cat('quilt', 'bancos', 'Costura do banco', 'look', 'banco', list('quilt', [['liso', 'Liso', 0], ['gomos', 'Gomos', 600], ['losango', 'Losango', 900]])),
  cat('seatMat', 'bancos', 'Tecido do banco', 'look', 'banco', list('seatMat', [['tecido', 'Tecido', 0], ['couro', 'Couro', 1500], ['camurca', 'Camurça', 1300]])),
  cor('seat', 'bancos', 'Banco', 'banco'), cor('core', 'bancos', 'Miolo', 'banco'), cor('stitch', 'bancos', 'Costura', 'banco'), cor('piping', 'bancos', 'Vivo', 'banco'),
  cor('dash', 'cabine', 'Painel', 'dentro'), cor('dash2', 'cabine', 'Console', 'dentro'),
  cat('wood', 'cabine', 'Faixa do painel', 'look', 'dentro', list('wood', [['plastico', 'Lisa', 0], ['madeira', 'Madeira', 700], ['fibra', 'Fibra', 900], ['escovado', 'Metal escovado', 800]])),
  cor('woodColor', 'cabine', 'Cor da faixa', 'dentro'), cor('door', 'cabine', 'Porta', 'dentro'), cor('roof', 'cabine', 'Forro', 'dentro'), cor('floor', 'cabine', 'Piso', 'dentro'), cor('mat', 'cabine', 'Tapete', 'dentro'), cor('curtain', 'cabine', 'Cortina', 'dentro'), cor('nums', 'cabine', 'Números do painel', 'dentro'), cor('needle', 'cabine', 'Ponteiros', 'dentro'),
  // motorista: a malha é do corpo de verdade; aqui só o campo
  cat('hands', 'motorista', 'Luva', 'look', 'dentro', [], NONE),
  cat('band', 'motorista', 'Pulseira', 'look', 'dentro', [], NONE),
];
/** prontas no código e fora da venda: carroceria tira a carreta, e a viagem ainda não trata esse caminhão */
export const LATER: ShopCat[] = [
  cat('bed', 'lateral', 'Carroceria', 'part', 'fora', kit('bed', 'carroceria', 9000, 9500, 16000, 16500, 18000, 14000, 14000, 12000, 26000, 0).filter((q) => q.id !== 'guincho'), NONE),
];
export const shopCat = (id: keyof TruckLook): ShopCat | undefined => SHOP.find((c) => c.id === id) ?? LATER.find((c) => c.id === id);
