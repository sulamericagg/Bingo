/* SERVIDOR — endereço, quem sou eu lá (visitante, sem cadastro) e os ajustes à distância. Sem resposta, o jogo segue
 * sozinho e nada de internet aparece na tela. O endereço vem de versao.json (`servidor`) ou de OURO_API no build. */
import { bus } from '../core/events';
import { le, usaRemoto } from '../games/ouro/remoto';
import type { Me } from '../games/jangada/net';

const BASE = __OURO_API__.replace(/\/+$/, '');
const COPIA = 'ouro-remoto';
const SEGREDO = 'ouro-visitante';
const NOME = 'ouro-apelido';
const PRAZO = 3000;

const ls = (k: string, v?: string): string | null => {
  try {
    if (v !== undefined) localStorage.setItem(k, v);
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
let vivo = false;
/** o servidor respondeu e o comboio está ligado lá */
export const temRede = (): boolean => vivo;
export const wsUrl = (path: string): string => BASE.replace(/^http/, 'ws') + '/api' + path;

let pedindo: Promise<void> | null = null;
/** busca os ajustes; nunca falha nem segura ninguém */
export function busca(): Promise<void> {
  if (!BASE) return Promise.resolve();
  return (pedindo ??= (async () => {
    const era = vivo;
    try {
      const c = new AbortController();
      const t = setTimeout(() => c.abort(), PRAZO);
      const r = await fetch(`${BASE}/api/ouro/config`, { signal: c.signal, credentials: 'omit' });
      const o = r.ok ? le(await r.json()) : null;
      clearTimeout(t);
      if (o) {
        usaRemoto(o);
        ls(COPIA, JSON.stringify(o));
      }
      vivo = !!o && o.online;
    } catch {
      vivo = false;
    }
    pedindo = null;
    if (vivo !== era) bus.emit('ouro-rede', vivo);
  })());
}
/** na abertura: vale a cópia guardada na hora, e a nova quando chegar */
export function liga(): void {
  try {
    const c = ls(COPIA);
    if (c) usaRemoto(le(JSON.parse(c)));
  } catch {
    /* cópia estragada: de fábrica */
  }
  void busca();
  addEventListener('online', () => void busca());
  addEventListener('offline', () => vivo && ((vivo = false), bus.emit('ouro-rede', false)));
}

export const apelido = (): string => ls(NOME) ?? '';
export const daApelido = (s: string): string => ls(NOME, [...s.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('')) ?? '';

/** identidade de visitante: um segredo sorteado no aparelho. Cada sala vê um número diferente, então ninguém segue a pessoa de sala em sala */
export async function visitante(sala: string): Promise<Me> {
  let s = ls(SEGREDO);
  if (!s || !/^[0-9a-f]{32}$/.test(s)) {
    s = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    ls(SEGREDO, s);
  }
  const conta = async (x: string): Promise<string> => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${s}:${x}`))).slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
  // `dev` é sempre o mesmo, mas só o servidor vê: é nele que valem o bloqueio e a denúncia
  return { id: 'v' + (await conta(sala)), name: apelido(), skin: 'ouro', dev: await conta('servidor/aparelho') };
}
