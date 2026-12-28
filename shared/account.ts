/**
 * CONTA — constantes que o app (src/account) e o servidor (server/account.ts) dividem. Ver docs/CONTA.md.
 *
 * As 48 FIGURAS do código de recuperação. A ORDEM É PARA SEMPRE: o servidor guarda o hash dos índices.
 * Pode trocar o desenho (src/account/figures.ts), nunca a posição.
 */
export const FIGURES = [
  'gato', 'cachorro', 'peixe', 'passaro', 'tartaruga', 'borboleta', 'abelha', 'caracol',
  'maca', 'banana', 'morango', 'uva', 'melancia', 'cenoura', 'cogumelo', 'milho',
  'sol', 'lua', 'estrela', 'nuvem', 'arcoiris', 'raio', 'floco', 'fogo',
  'carro', 'barco', 'aviao', 'foguete', 'trem', 'balao', 'bicicleta', 'onibus',
  'casa', 'arvore', 'flor', 'cacto', 'castelo', 'barraca', 'ponte', 'montanha',
  'bola', 'chave', 'coroa', 'presente', 'tambor', 'guardachuva', 'pipa', 'sorvete',
] as const;

/** figuras do código de recuperação: 2 localizam o "balde" + 7 secretas (48^9 ≈ 2^50) */
export const REC_LEN = 9;
export const REC_LOC = 2;
/** figuras do código curto de "ligar outro aparelho" (48^6 ≈ 2^33, vale 5 minutos e uma vez só) */
export const LINK_LEN = 6;
export const LINK_TTL_MS = 5 * 60_000;

/** cabeçalho HTTP com o passe da sessão (nos WebSockets vai em ?ak=, que o Worker tira antes de repassar) */
export const AUTH_HEADER = 'x-bloop-auth';
export const AUTH_PARAM = 'ak';

/** chave de save que o servidor confere (itens pagos): src/core/storage.ts */
export const MAIN_KEY = 'bloop-orbit-save-v1';

export const DID_RE = /^[a-z0-9]{20}$/;
export const SECRET_RE = /^[A-Za-z0-9_-]{43}$/;
export const SAVE_KEY_RE = /^[\w.:\-]{1,96}$/;

/** um item do cofre na rede */
export interface VaultItem {
  k: string;
  /** versão do servidor em que esta mudança se baseia (0 = nunca vi) */
  b: number;
  /** base64; null = apagado */
  d: string | null;
  /** 1 = gzip */
  z: 0 | 1;
  /** hora do aparelho */
  t: number;
  /** guardar a versão que está no servidor antes de trocar, e por quê */
  keep?: 'conflict' | 'drop';
}
export interface VaultHead {
  k: string;
  v: number;
  del?: 1;
  t: number;
}
export type PushResult = { k: string; ok: true; v: number } | { k: string; ok: false; why: 'conflict' | 'size' | 'full' | 'bad'; v: number };

export interface SessionInfo {
  pid: string;
  token: string;
  /** fim do passe (ms) */
  exp: number;
  /** quantos aparelhos usam a conta (1 = só este) */
  devices: number;
  /** já tem figuras de recuperação */
  code: boolean;
  /** só quando a sessão veio do cookie: devolve a credencial para o aparelho guardar de novo */
  cred?: { did: string; secret: string };
}
