/* os fretes que o aplicativo mostra numa hora, para comparar com o servidor (praca.mjs) */
import { mapa } from '../../src/ouro-app/brasil/mapa';
import { useTowns } from '../../src/games/ouro/freight';
import { CREW_SLOTS, lotAt, SLOTS } from '../../src/games/ouro/company/market';
useTowns(mapa);
const L = (c: number, now: number) => Array.from({ length: SLOTS }, (_, i) => lotAt(c, i, now, () => undefined)).filter((l) => !!l);
export const lotes = (c: number, now: number): string[] => L(c, now).filter((l) => !l.job.crew).map((l) => l.key);
export const sala = (c: number, now: number): string | undefined => CREW_SLOTS.map((i) => lotAt(c, i, now, () => undefined)).find((l) => l?.job.crew)?.key;
