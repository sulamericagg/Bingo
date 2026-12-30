/* SERVIDORES ABERTOS — Servidor 1, 2, 3…: entra com a empresa escolhida, vê o mesmo mural de fretes que todo mundo de lá e
 * larga junto com quem quiser (sala de espera de até 6). Lá: server/ouro-praca.ts. Sem conversa escrita. */
import { audio } from '../core/audio';
import { useHost } from '../games/ouro/host';
import { remoto } from '../games/ouro/remoto';
import { t } from '../i18n';
import { makeRetry, type Retry } from '../party/backoff';
import { linkState, reportPlaying, sinal, stopPlaying } from './comboio';
import { esc, janela, type Janela } from './pecas';
import { api, apelido, daApelido, visitante, wsUrl } from './servidor';

let atual = 0;
let ws: WebSocket | null = null;
let volta: Retry | null = null;
/** servidor em que a pessoa está; 0 = jogando sozinha */
export const servidor = (): number => atual;
export const onde = (): string => (atual ? nome(atual) : '');
const nome = (n: number): string => t('otapp.srv', 'Servidor {n}', { n });

useHost({
  who: async () => {
    if (!atual) return null;
    const m = await visitante('praca');
    return { ...m, name: m.name || t('otapp.driver', 'Motorista') };
  },
  // o jogo pede o mural da cidade; aqui vira o mural da cidade NESTE servidor
  ws: (p) => wsUrl(p.replace('/ouro/mural/', `/ouro/praca/${atual}/`)),
});

export function saiServidor(): void {
  if (!atual) return;
  atual = 0;
  volta?.stop();
  volta = null;
  ws?.close();
  ws = null;
  stopPlaying();
}
/** segura o lugar; responde se entrou, estava cheio ou a rede falhou */
function entra(n: number): Promise<'ok' | 'cheio' | 'rede'> {
  saiServidor();
  return new Promise((fim) => {
    let dentro = false;
    const liga = async (): Promise<void> => {
      const m = await visitante('praca');
      if (volta !== r) return;
      const w = new WebSocket(wsUrl(`/ouro/presenca/${n}?id=${m.id}`));
      ws = w;
      const corta = setTimeout(() => dentro || w.close(), 8000);
      w.onmessage = (e) => {
        let q: { t?: string; n?: number; max?: number } = {};
        try {
          q = JSON.parse(String(e.data));
        } catch {
          return;
        }
        if (q.t === 'cheio') return falha('cheio');
        if (q.t !== 'gente') return;
        r.ok();
        if (!dentro) {
          dentro = true;
          atual = n;
          fim('ok');
        }
        if (!document.querySelector('.oa-selo')) reportPlaying('ouro', nome(n));
        linkState('');
        sinal(Number(q.n) || 1, Number(q.max) || 100, 0);
      };
      w.onclose = () => {
        clearTimeout(corta);
        if (ws !== w) return;
        ws = null;
        if (!dentro) return falha('rede');
        linkState(t('otapp.back', 'voltando…'));
        r.next();
      };
    };
    const r = (volta = makeRetry(() => void liga()));
    const falha = (por: 'cheio' | 'rede'): void => {
      if (volta === r) volta = null;
      r.stop();
      ws = null;
      fim(por);
    };
    void liga().catch(() => falha('rede'));
  });
}

export function abreServidores(host: HTMLElement, firma: string, joga: () => void): Janela {
  const j = janela(
    host,
    t('otapp.online', 'Jogar online'),
    `<p class="oa-eu">${esc(t('otapp.as', 'Você entra como {n}', { n: apelido() || firma.slice(0, 16) }))}</p><div class="oa-srvs" aria-live="polite"><p>${esc(t('otapp.srvs', 'Procurando servidores…'))}</p></div>`,
    'oa-comboio',
  );
  const L = j.el.querySelector<HTMLElement>('.oa-srvs')!;
  const diz = (s: string): void => {
    L.innerHTML = `<p>${esc(s)}</p><button class="oa-bt">${esc(t('otapp.again', 'Tentar de novo'))}</button>`;
    L.querySelector('button')!.addEventListener('click', () => void busca());
  };
  async function busca(): Promise<void> {
    try {
      const c = new AbortController();
      const k = setTimeout(() => c.abort(), 6000);
      const q = await fetch(api('/ouro/servidores'), { signal: c.signal, credentials: 'omit' });
      const o = (await q.json()) as { lista: { n: number; gente: number; max: number }[] };
      clearTimeout(k);
      L.textContent = '';
      for (const s of o.lista) {
        const b = document.createElement('button');
        b.className = 'oa-srv';
        b.dataset.n = String(s.n);
        b.disabled = s.gente >= s.max;
        b.innerHTML = `<b>${esc(nome(s.n))}</b><span>${s.gente >= s.max ? esc(t('otapp.full', 'Cheio')) : `${s.gente}/${s.max}`}</span>`;
        b.addEventListener('click', () => void vai(s.n, b));
        L.appendChild(b);
      }
    } catch {
      if (j.el.isConnected) diz(t('otapp.nosrv', 'Não achei os servidores. Confira a internet.'));
    }
  }
  let indo = false;
  async function vai(n: number, b: HTMLElement): Promise<void> {
    if (indo) return;
    indo = true;
    audio.click();
    // o nome vem da empresa: ninguém digita de novo para jogar
    if (!apelido()) daApelido(firma);
    b.classList.add('indo');
    const r = await entra(n);
    indo = false;
    if (!j.el.isConnected) return saiServidor();
    if (r !== 'ok') return diz(r === 'cheio' ? t('otapp.fullnow', 'Esse servidor acabou de encher. Escolha outro.') : t('otapp.nosrv', 'Não achei os servidores. Confira a internet.'));
    j.fechar();
    joga();
  }
  if (__OURO_CODIGO__ < remoto().minimo) L.innerHTML = `<p>${esc(t('otapp.old', 'Tem versão nova na loja. Atualize para continuar jogando com os amigos.'))}</p>`;
  else void busca();
  return j;
}
