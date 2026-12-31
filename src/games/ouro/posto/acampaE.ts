/* ============================================================
 *  OURO TRUCK — ESTADO DO ACAMPAMENTO ao lado da carreta. Só dados e uma função pura: `aplica(estado, ação)` devolve o estado novo,
 *  ou nulo se a ação não vale (banco ocupado, panela vazia). Serve igual para quem joga sozinho e para o comboio: cada aparelho
 *  aplica as mesmas ações na mesma ordem. Posições no referencial da carreta do dono (x, z em metros; giro em rad).
 * ============================================================ */
export const LUGARES = 6;
export const RECEITAS = ['arroz', 'carreteiro', 'torrada'] as const;
export type Receita = (typeof RECEITAS)[number];
/** x, z, giro, quem está sentado ('' = vazio) */
export type Banco = [number, number, number, string];
export interface Acampamento {
  aberta: boolean;
  /** o banquinho i mora sempre no vão i da grade; nulo = guardado */
  bancos: (Banco | null)[];
  panela: { receita: Receita; porcoes: number } | null;
}
export type Acao =
  | { a: 'abre' }
  | { a: 'fecha' }
  | { a: 'poe'; i: number; x: number; z: number; g: number }
  | { a: 'tira'; i: number }
  | { a: 'senta'; i: number; q: string }
  | { a: 'levanta'; q: string }
  | { a: 'cozinha'; r: Receita; n: number }
  | { a: 'serve' };
export const vazio = (): Acampamento => ({ aberta: false, bancos: Array.from({ length: LUGARES }, () => null), panela: null });
export function aplica(e: Acampamento, o: Acao): Acampamento | null {
  const com = (i: number, b: Banco | null): Acampamento => ({ ...e, bancos: e.bancos.map((q, k) => (k === i ? b : q)) });
  const b = 'i' in o ? e.bancos[o.i] : null;
  switch (o.a) {
    case 'abre': return e.aberta ? null : { ...e, aberta: true };
    case 'fecha': return e.aberta ? { ...e, aberta: false } : null;
    case 'poe': return b ? null : com(o.i, [o.x, o.z, o.g, '']);
    case 'tira': return b && !b[3] ? com(o.i, null) : null;
    case 'senta': return b && !b[3] && !e.bancos.some((q) => q?.[3] === o.q) ? com(o.i, [b[0], b[1], b[2], o.q]) : null;
    case 'levanta': {
      const i = e.bancos.findIndex((q) => q?.[3] === o.q);
      return i < 0 ? null : com(i, [e.bancos[i]![0], e.bancos[i]![1], e.bancos[i]![2], '']);
    }
    case 'cozinha': return { ...e, panela: { receita: o.r, porcoes: o.n } };
    case 'serve': return e.panela && e.panela.porcoes > 0 ? { ...e, panela: { ...e.panela, porcoes: e.panela.porcoes - 1 } } : null;
  }
}
const n = (v: unknown, a: number, b: number): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b ? v : null);
/** ação que chegou de fora, conferida; nulo = descarta */
export function leAcao(u: unknown): Acao | null {
  if (!u || typeof u !== 'object') return null;
  const o = u as Record<string, unknown>;
  const i = Number.isInteger(o.i) ? n(o.i, 0, LUGARES - 1) : null;
  const q = typeof o.q === 'string' && o.q.length > 0 && o.q.length <= 40 ? o.q : null;
  switch (o.a) {
    case 'abre': case 'fecha': case 'serve': return { a: o.a };
    case 'poe': {
      const x = n(o.x, -12, 12), z = n(o.z, -12, 24), g = n(o.g, -7, 7);
      return i === null || x === null || z === null || g === null ? null : { a: 'poe', i, x, z, g };
    }
    case 'tira': return i === null ? null : { a: 'tira', i };
    case 'senta': return i === null || !q ? null : { a: 'senta', i, q };
    case 'levanta': return q ? { a: 'levanta', q } : null;
    case 'cozinha': {
      const k = n(o.n, 1, LUGARES), r = RECEITAS.find((v) => v === o.r);
      return k === null || !Number.isInteger(k) || !r ? null : { a: 'cozinha', r, n: k };
    }
  }
  return null;
}
/* ---------------- o que tem na caixa (vai no save) ---------------- */
export interface Estoque {
  /** 1 = o banquinho do vão i existe */
  bancos: number[];
  pratos: number;
  copos: number;
  /** modelo do banquinho e cor do pano */
  modelo?: number;
  cor?: number;
}
export const LOUCA = 6;
export function estoqueDe(sl: { caixa?: Partial<Estoque> | null }): Estoque {
  const c = sl.caixa, k = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(LOUCA, Math.floor(v))) : LOUCA);
  const q = (v: unknown, n: number): number => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < n ? v : 0);
  return (sl.caixa = { bancos: Array.from({ length: LUGARES }, (_, i) => (Array.isArray(c?.bancos) && !c.bancos[i] ? 0 : 1)), pratos: k(c?.pratos), copos: k(c?.copos), modelo: q(c?.modelo, 3), cor: q(c?.cor, 6) });
}
/** foi embora: o que ficou fora se perde, e com a tampa aberta a louça cai na estrada. Enquanto a oficina não vende
 *  reposição, sobra sempre um banquinho e um prato: ninguém fica sem poder comer na carreta */
export function parte(s: Estoque, e: Acampamento, pratoFora: boolean, bancoNaMao: number): Estoque {
  const bancos = s.bancos.map((v, i) => (e.bancos[i] || i === bancoNaMao ? 0 : v));
  if (!bancos.some((v) => v)) bancos[0] = 1;
  return { ...s, bancos, pratos: Math.max(1, e.aberta ? 0 : s.pratos - (pratoFora ? 1 : 0)), copos: e.aberta ? 0 : s.copos };
}
