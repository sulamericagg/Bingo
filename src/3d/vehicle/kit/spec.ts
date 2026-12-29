/* ============================================================
 *  PEÇAS DE CAMINHÃO — dados: encaixes, catálogo e escolha.
 *  Uma peça serve em todo chassi que tenha o encaixe; tamanho e acabamento são números/nomes.
 *  O que está aqui vai no save e na rede. Malhas em parts.ts, chassis em chassis.ts.
 * ============================================================ */
export type ChassisId = 'avancado' | 'bicudo' | 'toco' | 'vovo' | 'caixote' | 'gota' | 'tita' | 'redondo' | 'quadrado';
export const SLOTS = ['antena', 'buzina', 'milha', 'parachoque', 'defletor', 'escape', 'tanque', 'saia', 'retrovisor', 'clima', 'pala', 'grade', 'luzteto', 'paralama', 'guarda', 'carroceria', 'roda', 'pneu', 'porca'] as const;
export type Slot = (typeof SLOTS)[number];
/** presas na cabine (balançam com ela); as outras ficam no chassi */
export const ON_CAB: ReadonlySet<Slot> = new Set<Slot>(['antena', 'buzina', 'defletor', 'retrovisor', 'clima', 'pala', 'grade', 'luzteto']);
export type Finish = 'pintado' | 'detalhe' | 'cromado' | 'preto' | 'aco';
export interface Pick {
  id: string;
  /** 1 = tamanho de fábrica */
  size?: number;
  finish?: Finish;
}
export interface KitSpec {
  chassis: ChassisId;
  parts: Partial<Record<Slot, Pick | null>>;
  /** suspensão: altura extra na dianteira e na traseira (m) */
  sus?: [number, number];
}
export interface PartInfo {
  id: string;
  nome: string;
  /** menor e maior tamanho; vazio = tamanho único */
  tam?: [number, number];
  /** acabamentos que combinam; o primeiro é o de fábrica. Vazio = o material da peça não muda */
  fin?: Finish[];
}
const F: Finish[] = ['pintado', 'detalhe', 'cromado', 'preto', 'aco'];
export const PARTS: Record<Slot, PartInfo[]> = {
  antena: [
    { id: 'chicote', nome: 'Chicote', tam: [0.6, 1.5] },
    { id: 'px', nome: 'Rádio PX', tam: [0.6, 1.4] },
    { id: 'satelite', nome: 'Satélite', tam: [0.7, 1.4], fin: ['detalhe', 'pintado', 'preto'] },
    { id: 'barbatana', nome: 'Barbatana', tam: [0.7, 1.4], fin: ['pintado', 'detalhe', 'preto', 'cromado'] },
  ],
  buzina: [
    { id: 'dupla', nome: 'Corneta dupla', tam: [0.7, 1.4], fin: ['cromado', 'preto', 'pintado'] },
    { id: 'trio', nome: 'Corneta tripla', tam: [0.7, 1.4], fin: ['cromado', 'preto', 'pintado'] },
    { id: 'comboio', nome: 'Buzina de trem', tam: [0.7, 1.3], fin: ['pintado', 'cromado', 'preto'] },
  ],
  milha: [
    { id: 'redondo', nome: 'Milha redondo', tam: [0.7, 1.3], fin: ['cromado', 'preto', 'pintado'] },
    { id: 'amarelo', nome: 'Neblina amarelo', tam: [0.7, 1.3], fin: ['preto', 'cromado', 'pintado'] },
    { id: 'led', nome: 'Milha de LED', tam: [0.7, 1.3], fin: ['preto', 'aco'] },
  ],
  parachoque: [
    { id: 'liso', nome: 'De fábrica', fin: F },
    { id: 'lamina', nome: 'Lâmina larga', tam: [0.85, 1.25], fin: ['cromado', 'aco', 'preto', 'pintado', 'detalhe'] },
    { id: 'quebramato', nome: 'Quebra-mato', tam: [0.85, 1.15], fin: ['preto', 'aco', 'cromado', 'pintado', 'detalhe'] },
  ],
  defletor: [
    { id: 'baixo', nome: 'Baixo', tam: [0.7, 1.3], fin: F },
    { id: 'alto', nome: 'Alto', tam: [0.7, 1.2], fin: F },
    { id: 'asa', nome: 'Asa', tam: [0.8, 1.2], fin: ['preto', 'pintado', 'detalhe', 'cromado'] },
  ],
  escape: [
    { id: 'curvo', nome: 'Chaminé curva', tam: [0.7, 1.4], fin: ['cromado', 'preto', 'aco'] },
    { id: 'canhao', nome: 'Canhão', tam: [0.8, 1.3], fin: ['cromado', 'preto', 'aco'] },
    { id: 'lateral', nome: 'Saída lateral', tam: [0.8, 1.3], fin: ['cromado', 'preto', 'aco'] },
  ],
  tanque: [
    { id: 'aluminio', nome: 'Alumínio', tam: [0.7, 1.15], fin: ['aco', 'cromado', 'pintado', 'preto'] },
    { id: 'cilindro', nome: 'Cilindro', tam: [0.7, 1.1], fin: ['cromado', 'aco', 'pintado', 'detalhe'] },
    { id: 'caixa', nome: 'Tanque com caixa', tam: [0.7, 1.1], fin: ['preto', 'aco', 'pintado'] },
  ],
  saia: [
    { id: 'lisa', nome: 'Saia lisa', fin: F },
    { id: 'luzes', nome: 'Saia com luzes', fin: F },
    { id: 'tubo', nome: 'Estribo de tubo', fin: ['cromado', 'preto', 'aco'] },
  ],
  retrovisor: [
    { id: 'duplo', nome: 'Duplo', tam: [0.85, 1.15], fin: ['preto', 'pintado', 'detalhe', 'cromado'] },
    { id: 'bracos', nome: 'Braços longos', tam: [0.85, 1.2], fin: ['cromado', 'preto', 'pintado'] },
    { id: 'camera', nome: 'Câmera', tam: [0.8, 1.2], fin: ['preto', 'pintado', 'detalhe'] },
  ],
  clima: [
    { id: 'caixa', nome: 'Climatizador', tam: [0.75, 1.2], fin: ['detalhe', 'pintado', 'preto'] },
    { id: 'baixo', nome: 'Climatizador baixo', tam: [0.75, 1.2], fin: ['preto', 'detalhe', 'pintado'] },
  ],
  pala: [
    { id: 'fume', nome: 'Fumê', tam: [0.7, 1.4], fin: ['preto', 'pintado', 'detalhe', 'cromado'] },
    { id: 'longa', nome: 'Longa com luzes', tam: [0.8, 1.3], fin: ['pintado', 'detalhe', 'cromado', 'preto'] },
  ],
  grade: [
    { id: 'laminas', nome: 'Lâminas', fin: ['preto', 'cromado', 'pintado'] },
    { id: 'colmeia', nome: 'Colmeia', fin: ['cromado', 'preto', 'aco'] },
    { id: 'barras', nome: 'Barras em pé', fin: ['cromado', 'preto', 'aco'] },
  ],
  luzteto: [
    { id: 'ambar', nome: 'Cinco âmbar', tam: [0.8, 1.3] },
    { id: 'barra', nome: 'Barra de LED', tam: [0.7, 1.2], fin: ['preto', 'aco'] },
    { id: 'farois', nome: 'Faróis no tubo', tam: [0.7, 1.2], fin: ['cromado', 'preto', 'aco'] },
  ],
  paralama: [
    { id: 'arco', nome: 'De fábrica', fin: ['preto', 'pintado', 'detalhe', 'aco', 'cromado'] },
    { id: 'gomo', nome: 'Um por roda', fin: ['cromado', 'aco', 'pintado', 'detalhe', 'preto'] },
    { id: 'quarto', nome: 'Quarto de arco', fin: ['cromado', 'preto', 'aco'] },
  ],
  guarda: [
    { id: 'baixa', nome: 'Barra baixa', tam: [0.85, 1.15], fin: ['cromado', 'preto', 'aco', 'pintado', 'detalhe'] },
    { id: 'alta', nome: 'Grade alta', tam: [0.85, 1.15], fin: ['preto', 'cromado', 'aco', 'pintado', 'detalhe'] },
    { id: 'faroleira', nome: 'Barra com faróis', tam: [0.85, 1.15], fin: ['cromado', 'preto', 'aco', 'detalhe'] },
  ],
  carroceria: [
    { id: 'madeira', nome: 'Madeira com grade', fin: ['detalhe', 'pintado', 'preto'] },
    { id: 'amarrada', nome: 'Madeira com sacaria', fin: ['detalhe', 'pintado', 'preto'] },
    { id: 'cacamba', nome: 'Caçamba', fin: ['pintado', 'detalhe', 'aco', 'preto'] },
    { id: 'cheia', nome: 'Caçamba com brita', fin: ['pintado', 'detalhe', 'aco', 'preto'] },
    { id: 'bau', nome: 'Baú de alumínio', fin: ['detalhe', 'pintado', 'preto', 'aco'] },
    { id: 'graneleiro', nome: 'Graneleiro, lona preta', fin: ['detalhe', 'pintado', 'aco'] },
    { id: 'lonada', nome: 'Graneleiro, lona laranja', fin: ['detalhe', 'pintado', 'aco'] },
    { id: 'prancha', nome: 'Prancha', fin: ['preto', 'pintado', 'detalhe'] },
    { id: 'trator', nome: 'Prancha com trator', fin: ['preto', 'pintado', 'detalhe'] },
    { id: 'guincho', nome: 'Guincho', fin: ['preto', 'pintado', 'detalhe'] },
  ],
  porca: [
    { id: 'sext', nome: 'De fábrica' },
    { id: 'capa', nome: 'Com capa' },
    { id: 'espeto', nome: 'Ponta longa' },
    { id: 'dourada', nome: 'Dourada' },
  ],
  roda: [
    { id: 'aco', nome: 'Aço' },
    { id: 'liga', nome: 'Liga' },
    { id: 'raiada', nome: 'Raiada' },
    { id: 'estrela', nome: 'Estrela' },
  ],
  pneu: [
    { id: 'estrada', nome: 'Estrada' },
    { id: 'misto', nome: 'Misto' },
    { id: 'barro', nome: 'Barro' },
  ],
};
/** peças de fábrica: o caminhão sai da loja assim */
export const STOCK: KitSpec['parts'] = {
  parachoque: { id: 'liso' }, retrovisor: { id: 'duplo' }, grade: { id: 'laminas' }, tanque: { id: 'aluminio' }, paralama: { id: 'arco' }, escape: { id: 'curvo', size: 0.8 }, roda: { id: 'aco' }, pneu: { id: 'estrada' }, porca: { id: 'sext' },
};
export const info = (s: Slot, id: string): PartInfo | undefined => PARTS[s].find((p) => p.id === id);
/** escolha dentro do que a peça aceita (save antigo, rede, dado mexido) */
export function clean(s: Slot, p: Pick | null | undefined): Required<Pick> | null {
  if (!p) return null;
  const q = info(s, p.id) ?? PARTS[s][0];
  const n = Number(p.size ?? 1);
  const size = q.tam && Number.isFinite(n) ? Math.min(q.tam[1], Math.max(q.tam[0], n)) : 1;
  const fin = q.fin ?? ['aco'];
  return { id: q.id, size, finish: p.finish && fin.includes(p.finish) ? p.finish : fin[0] };
}
