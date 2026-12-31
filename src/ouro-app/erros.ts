/* ERROS — o jogo anota sozinho o que deu errado (erro de código, queda, ping alto, travada, lentidão, fechou do nada), junta os
 * iguais e manda em grupo quando tem internet: POST /api/ouro/erros (server/ouro-erros.ts), visto no painel, aba Ouro Truck.
 * Vai só: tipo, texto do erro, versão, nível gráfico e modelo do aparelho. Nenhum nome, número de visitante ou lugar. */
import { loadedTier } from './nivel';

const BASE = __OURO_API__.replace(/\/+$/, '');
const FILA = 'ouro-erros';
const VIVO = 'ouro-aberto';
type Tipo = 'js' | 'promessa' | 'grafico' | 'arquivo' | 'queda' | 'conexao' | 'ping' | 'lento' | 'travou' | 'fechou';
interface Item {
  t: Tipo;
  k: string;
  n: number;
  x: string;
}
const guarda = (k: string, v: string | null): void => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* sem armazenamento */
  }
};
const le = (k: string): string | null => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
let fila: Item[] = [];
let suja = false;
/** onde a pessoa estava */
const onde = (): string => ((document.querySelector('.oa-abre') ? 'abertura' : document.querySelector('.oa-menu') ? 'menu' : document.querySelector('.oa-carga') ? 'carregando' : 'jogo')) + ' ' + (document.documentElement.dataset.passo ?? '');
const modelo = (): string => /\(([^)]*)\)/.exec(navigator.userAgent)?.[1].replace(/Linux; |; wv| Build\/[^;)]*/g, '') ?? '';

export function anota(t: Tipo, k: string, x = ''): void {
  k = k.slice(0, 160);
  const e = fila.find((q) => q.t === t && q.k === k);
  if (e) e.n = Math.min(500, e.n + 1);
  else if (fila.length < 25) fila.push({ t, k, n: 1, x: `${onde()}; ${modelo()}; ${x}`.slice(0, 480) });
  suja = true;
}
const salva = (): void => {
  if (!suja) return;
  suja = false;
  guarda(FILA, JSON.stringify(fila));
};
let indo = false;
async function manda(): Promise<void> {
  salva();
  if (!BASE || indo || !fila.length || !navigator.onLine) return;
  indo = true;
  const vai = fila;
  fila = [];
  try {
    const r = await fetch(`${BASE}/api/ouro/erros`, { method: 'POST', credentials: 'omit', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ v: __APP_VERSION__, nivel: loadedTier(), itens: vai }) });
    // recusado de vez não volta para a fila; servidor fora do ar ou cheio, tenta depois
    if (!r.ok && (r.status === 429 || r.status >= 500)) throw new Error(String(r.status));
  } catch {
    fila = [...vai, ...fila].slice(0, 25);
  }
  suja = true;
  salva();
  indo = false;
}
/** toda conexão ao vivo passa por aqui: anota a que não abriu e a que caiu */
function vigiaRede(): void {
  const W = window.WebSocket;
  window.WebSocket = new Proxy(W, {
    construct(alvo, args: [string, string?]) {
      const ws = new alvo(...args);
      const t0 = performance.now();
      let abriu = 0;
      ws.addEventListener('open', () => {
        abriu = performance.now();
        if (abriu - t0 > 4000) anota('conexao', 'demorou mais de 4 s para conectar');
      });
      ws.addEventListener('close', (e) => {
        if (document.hidden || !navigator.onLine) return;
        if (!abriu) anota('conexao', `não conectou (código ${e.code})`);
        else if (e.code !== 1000 && e.code !== 1005 && e.reason !== 'full') anota('queda', `caiu (código ${e.code})`, `${Math.round((performance.now() - abriu) / 1000)} s de sala; ${e.reason}`);
      });
      return ws;
    },
  });
}
/** a demora do comboio, a cada medida */
let altos = 0;
export function ping(ms: number): void {
  altos = ms > 250 ? altos + 1 : 0;
  // três medidas seguidas: um soluço só não conta
  if (altos === 3) anota('ping', ms > 600 ? 'acima de 600 ms' : 'de 250 a 600 ms', `${ms} ms`);
}
function vigiaQuadros(): void {
  let ant = 0;
  let n = 0;
  let soma = 0;
  const passo = (t: number): void => {
    requestAnimationFrame(passo);
    const d = t - ant;
    ant = t;
    if (document.hidden || d > 60000) return void (n = soma = 0);
    if (onde() !== 'jogo') return void (n = soma = 0);
    if (d > 1500) return void (anota('travou', d > 5000 ? 'mais de 5 s parado' : 'de 1,5 a 5 s parado', `${Math.round(d)} ms`), (n = soma = 0));
    n++;
    soma += d;
    if (soma < 20000) return;
    const q = (n * 1000) / soma;
    if (q < 22) anota('lento', `${q < 12 ? 'menos de 12' : 'de 12 a 22'} quadros por segundo, nível ${loadedTier()}`, `${q.toFixed(1)}`);
    n = soma = 0;
  };
  requestAnimationFrame(passo);
}
export function vigia(): void {
  try {
    const v = JSON.parse(le(FILA) ?? '[]');
    if (Array.isArray(v)) fila = v.filter((e) => e && typeof e.t === 'string' && typeof e.k === 'string').slice(0, 25);
  } catch {
    /* fila estragada */
  }
  // fechou sem passar por "saiu da tela": o sistema matou ou o jogo quebrou
  const era = le(VIVO);
  if (era) anota('fechou', `fechou sozinho: ${era}`);
  const marca = (): void => guarda(VIVO, document.hidden ? null : `${onde()}, nível ${loadedTier()}`);
  marca();
  setInterval(() => (marca(), salva()), 5000);
  setInterval(() => void manda(), 180000);
  setTimeout(() => void manda(), 15000);
  addEventListener('online', () => void manda());
  addEventListener('pagehide', () => (guarda(VIVO, null), salva()));
  document.addEventListener('visibilitychange', () => (marca(), document.hidden && void manda()));
  addEventListener('error', (e) => {
    const a = e.target as HTMLElement | null;
    if (a && a !== (window as unknown) && 'tagName' in a) return anota('arquivo', `${a.tagName} não abriu`, ((a as HTMLImageElement).src || '').split('/').pop());
    anota('js', e.message || 'erro sem texto', `${(e.filename || '').split('/').pop()}:${e.lineno}:${e.colno} ${(e.error as Error | null)?.stack ?? ''}`);
  }, true);
  addEventListener('unhandledrejection', (e) => anota('promessa', String((e.reason as Error | null)?.message ?? e.reason), String((e.reason as Error | null)?.stack ?? '')));
  document.addEventListener('webglcontextlost', () => anota('grafico', 'o vídeo do aparelho caiu'), true);
  vigiaRede();
  vigiaQuadros();
}
