// Sorteio de fretes: nenhum sai e chega na mesma cidade, toda cidade manda e recebe. npx esbuild … | node
import { board, fora, TOWNS, useTowns, ligadas } from '../../src/games/ouro/freight';
import { lotAt, SLOTS } from '../../src/games/ouro/company/market';
import { mapa } from '../../src/ouro-app/brasil/mapa';
useTowns(mapa);
const n = TOWNS.length; let total = 0, igual = 0, solto = 0, zero = 0; const chega = new Array(n).fill(0);
const ve = (j: { from: number; to: number; paper: number } | null | undefined, onde: string) => { if (!j) return; total++; if (j.from === j.to) (igual++, console.log('IGUAL', onde, TOWNS[j.from])); if (!(j.to >= 0 && j.to < n)) console.log('SEM CIDADE', onde, j.to); if (!ligadas(j.from, j.to)) solto++; if (!(j.paper > 0)) zero++; chega[j.to]++; };
for (let d = 0; d < 400; d++) for (let t = 0; t < n; t++) { for (const j of board(d, t)) ve(j, 'mural'); ve(fora(d, t), 'fora'); }
let lotes = 0; try { for (let t = 0; t < n; t++) for (let s = 0; s < SLOTS; s++) for (let k = 0; k < 60; k++) { const l = lotAt(t, s, 1.79e9 + k * 900, () => undefined); if (l) (lotes++, ve(l.job, 'leilão')); } } catch (e) { console.log('leilão', (e as Error).message); process.exitCode = 1; }
console.log({ cidades: n, total, lotes, igual, semEstrada: solto, kmZero: zero, nuncaRecebe: TOWNS.filter((_, i) => !chega[i]) });
if (igual || solto || zero || !lotes) process.exit(1);
