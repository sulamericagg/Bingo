/* ============================================================
 *  ABERTURA JUNTO — ponte leve (sem three.js) entre a partida online (src/party/start.ts) e as três bases
 *  de abertura: a curta do hub (src/intro3d), a 3D (cine.ts) e a 2D (src/games/_intro2/stage.ts).
 *
 *  Quando o grupo vê a abertura junto (introParty() != null):
 *   - o filme anda pelo relógio do servidor (elapsed()): quem engasgou alcança os outros;
 *   - "Pular" vira um VOTO (requestSkip); quando a maioria pede, skipNow() encerra em todos os aparelhos;
 *   - `crew` são os outros jogadores: o filme pode pôr os Bloops deles em cena (crew3d.ts / friendSkins).
 * ============================================================ */

export interface CrewMember {
  id: string;
  name: string;
  skin: string;
  avatar?: unknown;
}
export interface IntroParty {
  /** os OUTROS jogadores (sem você) */
  crew: CrewMember[];
  /** segundos desde o "já" (relógio do servidor), contado a partir do começo do 1º filme */
  elapsed(): number;
  requestSkip(): void;
}

let party: IntroParty | null = null;
/** encerra o filme que está tocando agora (cada base registra o seu) */
let ender: (() => void) | null = null;
let skipped = false;

export const introParty = (): IntroParty | null => party;
/** os outros jogadores que aparecem na abertura ([] sozinho) */
export const introCrew = (): CrewMember[] => party?.crew ?? [];

export function setIntroParty(p: IntroParty | null): void {
  party = p;
  skipped = false;
  films = 0;
}
let films = 0;
/**
 * Relógio do filme que está começando. O 1º filme da abertura conta do "já" (quem demorou a carregar entra
 * no ponto certo); um 2º filme na mesma abertura conta de quando começou aqui.
 */
export function filmStart(): number {
  if (!party) return 0;
  return films++ ? party.elapsed() : 0;
}
/** a base registra como encerrar o filme; devolve a função que desregistra */
export function bindIntroEnd(end: () => void): () => void {
  ender = end;
  // a maioria já pulou enquanto este filme carregava
  if (party && skipped) queueMicrotask(() => ender === end && end());
  return () => {
    if (ender === end) ender = null;
  };
}
/** true = estamos em grupo e o pedido virou voto (o filme não deve parar por conta própria) */
export function skipVote(): boolean {
  if (!party) return false;
  party.requestSkip();
  return true;
}
/** a maioria pediu: encerra o filme atual (e o próximo que ainda estiver carregando) */
export function skipNow(): void {
  skipped = true;
  ender?.();
}
/** tempo do filme em grupo: nunca anda para trás; se ficou para trás do relógio comum, alcança */
export function partyTime(time: number, start: number): number {
  if (!party) return time;
  const e = party.elapsed() - start;
  return e - time > 0.25 ? e : time;
}
