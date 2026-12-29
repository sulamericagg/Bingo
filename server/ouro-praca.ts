/**
 * OURO TRUCK — SERVIDORES ABERTOS (Servidor 1, 2, 3…). Cada um é um mundo com o MESMO mural de fretes para quem está nele.
 *   GET /api/ouro/servidores            → { lista: [{ n, gente, max }] }: os que têm gente e sempre um com vaga no fim
 *   WS  /api/ouro/presenca/<servidor>   → segura o lugar enquanto o aplicativo está aberto; recebe { t:'gente', n }
 *   WS  /api/ouro/praca/<servidor>/<cidade> → mural da cidade naquele servidor (server/ouro-mural.ts)
 * Todas as presenças moram num objeto só ('ouro:presenca'), que dorme com as conexões abertas.
 */
import { usaMapa, type Mapa } from './ouro-src/games/ouro/mapa';
import { TOWNS, useTowns } from './ouro-src/games/ouro/freight';
import B from './ouro-brasil.json';

export const POR_SERVIDOR = 100;
export const SERVIDORES = 50;
const km = B.km as number[][];
const BRASIL: Mapa = {
  cidades: B.cidades,
  regiao: (i) => B.regiao[i] ?? 0,
  vitrine: B.vitrine as [number, number][],
  km: (a, b) => km[Math.max(a, b)][Math.min(a, b)],
  dirige: (q) => Math.round((q / 20 + 0.7) * 10) / 10,
  abre: () => null,
};
export const CIDADES = B.cidades.length;
/** faz a conta com as cidades de verdade. O mapa é um só no processo inteiro: entra e sai sem esperar nada no meio */
export function noBrasil<T>(liga: boolean, f: () => T): T {
  if (!liga) return f();
  const antes = [...TOWNS];
  useTowns(BRASIL);
  try {
    return f();
  } finally {
    usaMapa(null);
    TOWNS.splice(0, TOWNS.length, ...antes);
  }
}
const conta = (ctx: DurableObjectState, n: number): number => ctx.getWebSockets('s' + n).filter((w) => w.deserializeAttachment()).length;
export interface Lugar {
  presenca: number;
  id: string;
}
const avisa = (ctx: DurableObjectState, n: number): void => {
  const g = conta(ctx, n);
  for (const w of ctx.getWebSockets('s' + n))
    try {
      if (w.deserializeAttachment()) w.send(JSON.stringify({ t: 'gente', n: g, max: POR_SERVIDOR }));
    } catch {
      /* fechado */
    }
};
export function lista(ctx: DurableObjectState): { n: number; gente: number; max: number }[] {
  const L = Array.from({ length: SERVIDORES }, (_, i) => ({ n: i + 1, gente: conta(ctx, i + 1), max: POR_SERVIDOR }));
  let fim = L.length;
  while (fim > 1 && !L[fim - 1].gente) fim--;
  // sempre sobra um com lugar
  if (L.slice(0, fim).every((q) => q.gente >= q.max * 0.8) && fim < L.length) fim++;
  return L.slice(0, Math.max(3, fim));
}
export function entra(ctx: DurableObjectState, n: number, id: string): Response {
  const par = new WebSocketPair();
  const ws = par[1];
  // a mesma pessoa voltando: a conexão velha dá o lugar
  for (const w of ctx.getWebSockets()) {
    const a = w.deserializeAttachment() as Lugar | null;
    if (a?.id !== id) continue;
    w.serializeAttachment(null);
    w.close(1000, 'replaced');
    if (a.presenca !== n) avisa(ctx, a.presenca);
  }
  const cheio = conta(ctx, n) >= POR_SERVIDOR;
  ctx.acceptWebSocket(ws, ['s' + n]);
  if (cheio) {
    ws.send(JSON.stringify({ t: 'cheio' }));
    ws.close(1008, 'full');
  } else {
    ws.serializeAttachment({ presenca: n, id } satisfies Lugar);
    avisa(ctx, n);
  }
  return new Response(null, { status: 101, webSocket: par[0] });
}
export function sai(ctx: DurableObjectState, ws: WebSocket, a: Lugar): void {
  ws.serializeAttachment(null);
  avisa(ctx, a.presenca);
}
