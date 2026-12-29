/** CARROCERIAS, só os números (sem three): peso, quanto leva, quais fretes cabem e como descarrega. Regras em docs/OURO-CARROCERIA.md */
export type BedKind = 'madeira' | 'cacamba' | 'bau' | 'graneleiro' | 'prancha';
export interface BedInfo {
  /** peso da carroceria vazia e carga máxima (t) */
  tara: number;
  cap: number;
  /** ids de frete que cabem (src/games/ouro/freight.ts) */
  leva: string[];
  descarga: 'garfo' | 'bascula' | 'rampa';
  /** altura do centro da carga acima do assoalho (m) e recuo dele a partir da frente da carroceria (0..1) */
  alto: number;
  centro: number;
}
export const BED_INFO: Record<BedKind, BedInfo> = {
  madeira: { tara: 1.7, cap: 14, leva: ['tijolo', 'madeira', 'racao', 'adubo', 'cafe', 'motor'], descarga: 'garfo', alto: 0.65, centro: 0.5 },
  cacamba: { tara: 3.1, cap: 15, leva: ['areia', 'brita', 'minerio', 'adubo'], descarga: 'bascula', alto: 0.6, centro: 0.5 },
  bau: { tara: 2.6, cap: 11, leva: ['racao', 'brinquedo', 'movel', 'geladeira'], descarga: 'garfo', alto: 1.05, centro: 0.5 },
  graneleiro: { tara: 2.1, cap: 14, leva: ['graos', 'adubo', 'cafe', 'racao'], descarga: 'garfo', alto: 0.7, centro: 0.5 },
  prancha: { tara: 2.4, cap: 13, leva: ['trator', 'tijolo', 'tubo', 'motor'], descarga: 'rampa', alto: 0.9, centro: 0.52 },
};
/** o desenho com carga em cima é a mesma carroceria */
const SAME: Record<string, BedKind> = { amarrada: 'madeira', cheia: 'cacamba', lonada: 'graneleiro', trator: 'prancha' };
/** do campo `bed` da aparência ('cheia-p', 'nada'...) para a carroceria; null = cavalo, puxa carreta */
export function bedKind(bed: string | undefined): BedKind | null {
  const id = (bed ?? 'nada').split('-')[0];
  const k = SAME[id] ?? id;
  return k in BED_INFO ? (k as BedKind) : null;
}
/** cabe? Cavalo leva tudo na carreta; caminhão com carroceria só o que ela carrega */
export const fits = (bed: string | undefined, cargo: string): boolean => {
  const k = bedKind(bed);
  return !k || BED_INFO[k].leva.includes(cargo);
};
/** toneladas de uma viagem: o frete grande vai em parte, e paga na mesma proporção */
export const tonsOn = (bed: string | undefined, t: number): number => {
  const k = bedKind(bed);
  return k ? Math.min(t, BED_INFO[k].cap) : t;
};
