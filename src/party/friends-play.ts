/**
 * COMPONENTE COMPARTILHADO "JOGAR COM AMIGOS" — o caminho principal de todo menu online (sem códigos):
 *   - playingStrip(el, jogo): "Fulano está jogando — ENTRAR" para amigos com sala aberta desse jogo
 *   - openCallFriends({ jogo, j }): lista de amigos (bolinha online) com "Chamar" em um toque → o amigo recebe
 *     o convite NA HORA (party/invite-pop.ts) e cai direto na sala. "Entrar com código / QR" fica pequeno no rodapé.
 * Usado pelos jogos com sala própria (voo, noites, garimpo, mundo) e pelo duelo.
 */
import { t } from '../i18n';
import { openJoin, parseJoin } from './join';
import type { FriendInfo } from '../home/api';
import './party.css';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

async function friends(refresh = false): Promise<FriendInfo[]> {
  const h = await import('../services/home');
  if (refresh) await h.refreshFriendsNow().catch(() => false);
  return h.cachedSocial().friends;
}
const playingHere = (f: FriendInfo, game: string) => {
  const r = parseJoin(f.playing);
  return !!r && (r.game === game || r.duel === game);
};

/**
 * Faixa "Fulano está jogando — Entrar" (some sozinha quando não há ninguém). Atualiza a cada 20 s
 * enquanto `el` estiver na tela.
 */
export function playingStrip(el: HTMLElement, game: string): void {
  el.classList.add('fp-strip');
  const fill = async (refresh: boolean) => {
    const list = (await friends(refresh)).filter((f) => f.online && playingHere(f, game)).slice(0, 3);
    if (!el.isConnected && refresh) return;
    const sheet = await import('../social/sheet');
    el.innerHTML = '';
    el.hidden = !list.length;
    for (const f of list) {
      const row = document.createElement('button');
      row.className = 'fp-play';
      row.innerHTML = `<span class="fp-ava"></span><span class="fp-txt"><b></b><small>${esc(t('fp.playing', 'está jogando agora'))}</small></span><span class="fp-go">${esc(t('fp.enter', 'ENTRAR'))}</span>`;
      row.querySelector('.fp-ava')!.appendChild(sheet.skinThumb(f.skin, 40, f.avatar));
      (row.querySelector('b') as HTMLElement).textContent = f.handle ? '@' + f.handle : f.name;
      row.onclick = () => {
        const r = parseJoin(f.playing);
        if (r) void openJoin(r);
      };
      el.appendChild(row);
    }
  };
  void fill(false);
  void fill(true);
  const timer = window.setInterval(() => (el.isConnected ? void fill(true) : clearInterval(timer)), 20_000);
}

export interface CallOpts {
  game: string;
  /** sala para onde o convite leva ("<jogo>.<CÓDIGO>"); sem ela, o botão só mostra quem está jogando */
  j?: string;
  /** "Entrar com código / QR" (pequeno, para quem ainda não é amigo) */
  onCode?: () => void;
  /** onde montar (padrão: body) */
  root?: HTMLElement;
}
/** Lista de amigos com "Chamar" (um toque) e "Entrar" para quem já está jogando: a aba Chamar do painel único. */
export async function openCallFriends(o: CallOpts): Promise<void> {
  const { openOnlinePanel } = await import('./online-panel');
  openOnlinePanel({ tab: 'call', ...o });
}
