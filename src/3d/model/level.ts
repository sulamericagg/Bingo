/** nível de detalhe na montagem: 0 = completo (com médio e silhueta de longe) · 1 = só médio e silhueta.
 *  Chamar setLod(tier <= 1 ? 1 : 0) ANTES de montar qualquer modelo. */
let LOD: 0 | 1 = 0;
export function setLod(l: 0 | 1): void {
  LOD = l;
}
export const lod = (): 0 | 1 => LOD;
