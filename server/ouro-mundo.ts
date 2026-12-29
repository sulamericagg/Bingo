/**
 * OURO TRUCK — EM QUE MAPA O MURAL FAZ A CONTA. O mural é a mesma função no aparelho e aqui, e ela usa as cidades e
 * distâncias do momento (src/games/ouro/freight.ts). O Bloop World tem as 24 cidades da demonstração; o aplicativo
 * próprio, as do Brasil. As tabelas são geradas do mapa do jogo por scripts/ouro-app/cidades.mjs.
 * Cidade nova no aplicativo = tabela nova, SEM apagar a antiga: quem ainda não atualizou continua com o mural dele.
 * Chame `mundo` logo antes da conta, sem `await` no meio: a troca vale para o servidor inteiro naquele instante.
 */
import { useTowns } from '../src/games/ouro/freight';
import type { Mapa } from '../src/games/ouro/mapa';
import { FABRICA, usaRemoto } from '../src/games/ouro/remoto';
import br31 from './ouro-br31.json';

interface Tabela {
  cidades: string[];
  regiao: number[];
  km: number[][];
}
const TAB: Record<number, Tabela> = { 31: br31 };
export const temMundo = (n: number): boolean => n in TAB;
const feito = (t: Tabela): Mapa => ({
  cidades: t.cidades.map((nome) => ({ nome, uf: '' })),
  regiao: (i) => t.regiao[i] ?? 0,
  km: (a, b) => t.km[a][b],
  // a mesma conta de src/ouro-app/brasil/mapa.ts
  dirige: (km) => Math.round((km / 20 + 0.7) * 10) / 10,
  abre: () => null,
});
let cur = 0;
/** n = quantas cidades (0 = a demonstração); frete = o ajuste à distância que multiplica o pagamento */
export function mundo(n: number, frete = 1): void {
  usaRemoto({ ...FABRICA, frete: n ? frete : 1 });
  if (n === cur) return;
  useTowns(n ? feito(TAB[n]) : null);
  cur = n;
}
