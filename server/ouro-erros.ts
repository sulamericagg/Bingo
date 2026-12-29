/**
 * OURO TRUCK — ERROS DOS JOGADORES. O aplicativo junta sozinho (src/ouro-app/erros.ts) e manda em grupo.
 *   POST /api/ouro/erros               (público, limite por conexão) { v, nivel, itens: [{ t, k, n, x }] }
 *   GET  /api/admin/ouro/erros?dias=7  o ranking, do que atingiu mais gente para o que atingiu menos
 * Só conta: tipo, texto do erro, versão, quantas vezes e em quantas partidas. Nada que diga quem é a pessoa; o endereço
 * da conexão serve só para o limite, na memória, e não é gravado. Some sozinho depois de 60 dias.
 */
import { adminHub } from './admin-hub';
import { HttpError, json, readJson } from './util';

export const TIPOS = ['js', 'promessa', 'grafico', 'arquivo', 'queda', 'conexao', 'ping', 'lento', 'travou', 'fechou'] as const;
export interface Erro {
  t: string;
  k: string;
  n: number;
  x: string;
}
const limpa = (v: unknown, n: number): string =>
  String(v ?? '')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f<>]/g, ' ')
    // endereço de e-mail, número comprido e endereço de página não entram, mesmo que apareçam no texto do erro
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '(email)')
    .replace(/https?:\/\/[^\s)]+\//g, '')
    .replace(/\d{7,}/g, '#')
    .slice(0, n);
export async function ouroErros(req: Request, env: Env): Promise<Response> {
  const ip = req.headers.get('cf-connecting-ip') ?? 'local';
  if (Number(req.headers.get('content-length') ?? 0) > 20_000) throw new HttpError(413, 'too_big', 'Grande demais');
  const hub = adminHub(env);
  if (!(await hub.rate(`ouroerr:${ip}`, 20, 600_000))) throw new HttpError(429, 'rate', 'Muitos envios');
  const b = await readJson(req);
  const itens: Erro[] = (Array.isArray(b.itens) ? b.itens : [])
    .slice(0, 25)
    .map((e: Record<string, unknown>) => ({ t: String(e?.t ?? ''), k: limpa(e?.k, 160), n: Math.min(500, Math.max(1, Math.round(Number(e?.n) || 1))), x: limpa(e?.x, 500) }))
    .filter((e: Erro) => (TIPOS as readonly string[]).includes(e.t) && e.k);
  const v = /^\d{1,2}\.\d{1,2}\.\d{1,3}$/.test(String(b.v)) ? String(b.v) : '?';
  if (itens.length) await hub.ouroErro(v, Math.min(3, Math.max(0, Math.round(Number(b.nivel) || 0))), itens);
  return json({ ok: true, n: itens.length });
}
export async function ouroErrosPainel(env: Env, url: URL): Promise<Response> {
  const dias = Math.min(60, Math.max(1, Math.round(Number(url.searchParams.get('dias')) || 7)));
  return json({ dias, itens: await adminHub(env).ouroErroLista(dias) });
}
