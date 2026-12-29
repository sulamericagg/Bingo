/** nível de detalhe na montagem: 0 = completo (com médio e silhueta de longe) · 1 = só médio e silhueta.
 *  Chamar setLod(tier <= 1 ? 1 : 0) ANTES de montar qualquer modelo. */
let LOD: 0 | 1 = 0;
export function setLod(l: 0 | 1): void {
  LOD = l;
}
export const lod = (): 0 | 1 => LOD;

/** montagem de um nível só (caminhão dos outros): 1 = só o médio, 2 = só a silhueta, 0 = todos, como sempre */
let FIXO: 0 | 1 | 2 = 0;
export const fixo = (): 0 | 1 | 2 => FIXO;
/** roda `f` montando só este nível (sempre com os materiais leves) e devolve tudo como estava */
export function comNivel<T>(n: 0 | 1 | 2, f: () => T): T {
  const was = [LOD, FIXO] as const;
  LOD = 1;
  FIXO = n;
  try {
    return f();
  } finally {
    [LOD, FIXO] = was;
  }
}
