/* ============================================================
 *  POSTO E LANCHERIA DE CADA ESTADO — nomes e recados inventados, no jeito de falar do lugar. Nenhum lembra
 *  marca de verdade. Estado novo: acrescente a lista dele; sem lista, vale a geral.
 * ============================================================ */
export interface Jeito {
  posto: string[];
  lanche: string[];
  /** recado da faixa */
  fala: string[];
  /** fundo e detalhe do letreiro do posto */
  cor: [string, string];
}
export const JEITO: Record<string, Jeito> = {
  RS: {
    posto: ['Posto Querência do Mate', 'Posto Cusco Amigo', 'Posto Pago Velho', 'Posto Minuano Brabo'],
    lanche: ['Lancheria Barbaridade', 'Lancheria do Índio Véio', 'Lancheria Xis do Gaudério', 'Lancheria Bah, Que Fome'],
    fala: ['Buenas, tchê! Te aprochega!', 'Xis tri bom e mate quente', 'Mas capaz que tu vai passar reto?', 'Aqui o chimarrão é por conta'],
    cor: ['#1d5a37', '#e0b23a'],
  },
  SC: {
    posto: ['Posto Ô Querido', 'Posto Boca da Serra', 'Posto Rendeira do Sul', 'Posto Tainha Ligeira'],
    lanche: ['Lanchonete da Nona Zefa', 'Lanchonete Manezinho da Curva', 'Casa da Cuca Quentinha', 'Lanchonete Istepô'],
    fala: ['Tás com fome? Então para, ó!', 'Cuca e café passado na hora', 'Dázumbanho de sabor!', 'Segue toda vida e volta aqui, ó'],
    cor: ['#1f4f86', '#f0e6cf'],
  },
  PR: {
    posto: ['Posto Pinhão Assado', 'Posto Piá do Volante', 'Posto Gralha Madrugadeira', 'Posto Geada Preta'],
    lanche: ['Lanchonete Duas Vinas', 'Lanchonete Capaz Que Não', 'Lanchonete Araucária Torta', 'Lanchonete Japona Quente'],
    fala: ['Entra aí, piá, daí a gente conversa', 'Pão com vina caprichado', 'Loco de bom, daí!', 'Tá frio? Tem quentão de pinhão'],
    cor: ['#7a2f1d', '#efd9a0'],
  },
  PA: {
    posto: ['Posto Égua da Estrada', 'Posto Boto Acelerado', 'Posto Castanheira Só', 'Posto Poeira Alta'],
    lanche: ["Tapiocaria Pai d'Égua", 'Lanchonete do Maninho', 'Açaí da Dona Socorro', 'Lanchonete Tá Brocado'],
    fala: ['Égua, mano, para aqui!', 'Açaí do grosso, com farinha', "Só o filé, pai d'égua!", 'Tá brocado? Te abanca!'],
    cor: ['#5b2560', '#f1c34a'],
  },
};
const GERAL: Jeito = { posto: ['Posto Beira de Estrada', 'Posto Lua Cheia'], lanche: ['Lanchonete do Compadre', 'Lanchonete Fogão a Lenha'], fala: ['Entre sem bater', 'Comida de verdade'], cor: ['#38505c', '#f0e6cf'] };
/** o nome da parada: o mesmo lugar tem sempre o mesmo nome, nos dois sentidos da viagem */
export function parada(uf: string, km: number, posto: boolean): { nome: string; fala: string; cor: [string, string] } {
  const j = JEITO[uf] ?? GERAL;
  const n = Math.round(km / 7);
  const l = posto ? j.posto : j.lanche;
  return { nome: l[((n * 7 + 3) >>> 0) % l.length], fala: j.fala[((n * 5 + 1) >>> 0) % j.fala.length], cor: posto ? j.cor : [j.cor[1], j.cor[0]] };
}
