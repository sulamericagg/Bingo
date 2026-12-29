/**
 * OURO TRUCK — ajustes à distância. GET /api/ouro/config (público, só leitura): também é como o aplicativo sabe que o
 * servidor está no ar. Quem muda é o dono: PUT /api/admin/ouro/config (server/admin-api.ts), guardado no KV.
 * Campos e limites: src/games/ouro/remoto.ts, o mesmo arquivo do aplicativo.
 */
import { le } from '../src/games/ouro/remoto';
import { json } from './util';

const KEY = 'ouro:config';
export async function ouroConfig(env: Env): Promise<Response> {
  const r = json(le(await env.DATA.get(KEY, { type: 'json', cacheTtl: 60 }).catch(() => null)));
  r.headers.set('cache-control', 'public, max-age=60');
  return r;
}
export async function ouroConfigPut(env: Env, body: unknown): Promise<Response> {
  const v = le(body);
  await env.DATA.put(KEY, JSON.stringify(v));
  return json(v);
}
