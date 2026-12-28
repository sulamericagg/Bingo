/* ============================================================
 *  CAVA & FALA — o que fazer com o que a criança falou (sem 3D, sem DOM: dá para testar).
 *  alternativas do reconhecedor → entende() (fonética pt-BR + distância com pesos da fala infantil)
 *   → 'gadget'  engenhoca da vila (ponte, trampolim, ventilador...): tem função própria nas missões
 *   → 'obj'     qualquer outra coisa: o gerador de objetos monta
 *   → 'choose'  não teve certeza: até 3 figuras "você quis dizer?" (e "✨ inventar" com o que ouviu)
 *   → 'nada'    não veio nada que se aproveite
 * ============================================================ */
import { entende, type Entendido } from '../../../shared/cavagen/fala';
import { acentua, isCommand } from '../../../shared/cavagen';
import type { GDef, Mods } from './gadgets';
import { parseBest } from './parser';

/** conceito do catálogo → engenhoca com função própria (o resto vira objeto falado) */
const GADGET_DE: Record<string, string> = {
  ponte: 'ponte', escada: 'escada', rampa: 'rampa', trampolim: 'trampolim', muro: 'muralha', torre: 'torre', bloco: 'bloco', plataforma: 'plataforma', catapulta: 'catapulta',
  ventilador: 'ventilador', portal: 'teleportador', bomba_dagua: 'bomba', escorregador: 'escorregador', gelatina: 'geleia', poste: 'poste', elevador: 'elevador', cerca: 'cerca',
  guarda_chuva: 'guardachuva', paraquedas: 'guardachuva', jetpack: 'jetpack', gancho: 'gancho', escudo: 'escudo', ima: 'ima', bota_de_mola: 'mola', lanterna: 'lanterna', regador: 'regador',
  canhao: 'canhao', lancador_de_espuma: 'canhao', tornado: 'tornado',
};

export type Pedido =
  | { k: 'gadget'; g: GDef; mods: Mods; texto: string }
  | { k: 'obj'; texto: string };
export interface Opcao {
  texto: string;
  p: Pedido;
}
export type Decisao =
  | { k: 'vai'; p: Pedido; ouvido: string; texto: string }
  | { k: 'choose'; ouvido: string; opcoes: Opcao[]; /** 0..1: quanto a melhor opção soa parecida */ nota: number }
  | { k: 'nada'; ouvido: string };

/** frase já corrigida → engenhoca (pedido curto) ou objeto */
export function pedidoDe(texto: string, id?: string): Pedido {
  const alvo = id ? GADGET_DE[id] : undefined;
  if (alvo && isCommand(texto)) {
    const p = parseBest([texto]);
    if (p.g?.id === alvo && p.rest.length === 0) return { k: 'gadget', g: p.g, mods: p.mods, texto };
  }
  return { k: 'obj', texto };
}

/** decide o que fazer. `digitado`: o texto é confiável (só pergunta se quase acertou uma palavra do catálogo) */
export function decide(alts: string[], digitado = false): Decisao {
  const e: Entendido = entende(alts);
  const ouvido = e.ouvido || (alts[0] ?? '').trim();
  if (!ouvido) return { k: 'nada', ouvido };
  const texto = acentua(e.texto || ouvido);
  if (e.certo) return { k: 'vai', p: pedidoDe(texto, e.melhor?.id), ouvido, texto };
  const nota = e.opcoes[0]?.nota ?? 0;
  // digitou uma palavra que o catálogo não conhece e que não lembra nenhuma: o gerador inventa a forma
  if (digitado && nota < 0.74) return { k: 'vai', p: { k: 'obj', texto: ouvido }, ouvido, texto: ouvido };
  if (!e.opcoes.length) return { k: 'nada', ouvido };
  return {
    k: 'choose',
    ouvido,
    nota,
    opcoes: e.opcoes.map((o) => {
      const tx = acentua(o.texto);
      return { texto: tx, p: pedidoDe(tx, o.id) };
    }),
  };
}
