/**
 * PAINEL ONLINE — a mesma gaveta em todos os jogos e no hub: Turma · Falar · Chamar (docs/ONLINE.md).
 * Feita para quem ainda não lê: abas e botões com desenho, figurinhas e frases prontas.
 * Conversa: figurinhas/frases para quem está comigo; texto livre SÓ no grupo e só para quem já podia
 * (canTypeFree: 13+, chat ligado, sem modo seguro), pelo mesmo chat filtrado do servidor.
 */
import { audio } from '../core/audio';
import { pushBack } from '../core/back';
import { bus } from '../core/events';
import type { FriendInfo } from '../home/api';
import { hubVisible } from '../hub/hub';
import { t } from '../i18n';
import { cachedSocial, refreshFriendsNow } from '../services/home';
import { emoteThumb, skinThumb, toast } from '../social/sheet';
import { EMOTE_CODES, emoteLabel } from '../social/emotes';
import { QUICK_PHRASES } from '../social/chat-ui';
import { canTypeFree } from '../social/store';
import { icon, type IconName } from '../ui/icons';
import { FRIENDS_SVG } from './duel-link';
import { bloopFace, myFace } from './face';
import { joinInvite, openJoin, parseJoin } from './join';
import { memberMenu, msgText } from './lobby';
import { currentMatch, type Match } from './match';
import { chatLog, createSquad, inviteToSquad, isLeader, launchHouseParty, leaveSquad, sayQuick, sayText, sendEmote, setReady, squad, type SquadMember } from './squad';
import './online.css';

export type OnlineTab = 'team' | 'say' | 'call';
export interface PanelOpts {
  tab?: OnlineTab;
  game?: string;
  /** sala do jogo para onde o convite leva ("<jogo>.<CÓDIGO>"); sem ela o convite é para o grupo */
  j?: string;
  /** "Entrar com código / QR" */
  onCode?: () => void;
  root?: HTMLElement;
}

let cur: { el: HTMLElement; close(): void } | null = null;

const CHAT_SVG = `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M4 4h16a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 16h-9l-5 5v-5H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 4z" fill="#fff" stroke="#2a0b5c" stroke-width="1.8" stroke-linejoin="round"/><circle cx="8" cy="10" r="1.4" fill="#7a4cff"/><circle cx="12" cy="10" r="1.4" fill="#ff5cae"/><circle cx="16" cy="10" r="1.4" fill="#ffb81f"/></svg>`;
const PLUS_SVG = `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M12 4v16M4 12h16" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/></svg>`;
const btn = (label: string, ic: IconName | 'plus' | null, cls = ''): HTMLButtonElement => {
  const b = document.createElement('button');
  b.className = 'on-b ' + cls;
  b.innerHTML = (ic === 'plus' ? PLUS_SVG : ic ? icon(ic, { size: 22 }) : '') + '<span></span>';
  (b.lastElementChild as HTMLElement).textContent = label;
  return b;
};

export function openOnlinePanel(o: PanelOpts = {}): void {
  cur?.close();
  const el = document.createElement('div');
  el.className = 'on-panel';
  el.id = 'sq-panel';
  const TABS: [OnlineTab, string, string][] = [
    ['team', icon('user', { size: 26 }), t('on.team', 'Turma')],
    ['say', CHAT_SVG, t('on.say', 'Falar')],
    ['call', FRIENDS_SVG, t('on.call', 'Chamar')],
  ];
  el.innerHTML = `<div class="on-draw" role="dialog"><header><nav>${TABS.map(([id, ic, l]) => `<button data-t="${id}">${ic}<b>${l}</b></button>`).join('')}</nav><button class="on-x" aria-label="${t('on.close', 'Fechar')}">${icon('close', { size: 22 })}</button></header><div class="on-body"></div></div>`;
  (o.root ?? document.body).appendChild(el);
  const body = el.querySelector('.on-body') as HTMLElement;
  let tab: OnlineTab = o.tab ?? (squad() || currentMatch() ? 'team' : 'call');
  const offs = [
    bus.on('squad', () => draw()),
    bus.on('match', () => tab === 'team' && draw()),
    bus.on('squad-chat', () => tab === 'say' && drawLog()),
  ];
  const popB = pushBack(() => close());
  const close = (): void => {
    if (cur?.el !== el) return;
    cur = null;
    popB();
    offs.forEach((f) => f());
    el.classList.add('out');
    window.setTimeout(() => el.remove(), 180);
  };
  cur = { el, close };
  for (const ev of ['pointerdown', 'touchstart', 'mousedown', 'wheel']) el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target === el || (e.target as HTMLElement).closest('.on-x')) close();
    const n = (e.target as HTMLElement).closest<HTMLElement>('[data-t]');
    if (n) {
      audio.click();
      tab = n.dataset.t as OnlineTab;
      draw();
    }
  });
  // digitando no chat: as teclas não vão para o jogo
  for (const ev of ['keydown', 'keyup']) el.addEventListener(ev, (e) => e.stopPropagation());

  /* ---------- turma ---------- */
  const team = (): void => {
    const v = squad();
    const m = currentMatch();
    if (!v && !m) return noGroup();
    const you = v?.you ?? m!.you;
    const list = v ? v.members : m!.players.filter((p) => !p.out).map((p): SquadMember => ({ ...p, handle: p.handle, ready: false }));
    const lead = v?.leader ?? m!.leader;
    const g = document.createElement('div');
    g.className = 'on-team';
    for (const p of list) {
      const c = document.createElement('button');
      c.className = 'on-mem' + (p.on ? '' : ' off') + (p.id === lead ? ' lead' : '') + (p.ready ? ' ok' : '');
      c.appendChild(p.id === you ? myFace(72) : bloopFace(p.skin, p.avatar, 72));
      c.insertAdjacentHTML('beforeend', `<i class="on-crown">${icon('crown', { size: 24 })}</i><em class="on-ok">${icon('check', { size: 18 })}</em><b></b>`);
      (c.lastElementChild as HTMLElement).textContent = p.id === you ? t('sq.you', 'Você') : p.on ? (p.handle ? '@' + p.handle : p.name) : t('on.lost', 'Voltando…');
      if (p.id !== you) c.onclick = () => memberMenu(p, c);
      g.appendChild(c);
    }
    if (list.length < 4) {
      const c = document.createElement('button');
      c.className = 'on-mem add';
      c.dataset.t = 'call';
      c.innerHTML = `<span>${PLUS_SVG}</span><b></b>`;
      (c.lastElementChild as HTMLElement).textContent = t('on.call', 'Chamar');
      g.appendChild(c);
    }
    body.appendChild(g);
    if (!v) return;
    const acts = document.createElement('div');
    acts.className = 'on-acts';
    if (hubVisible()) {
      const rdy = !!v.members.find((x) => x.id === v.you)?.ready;
      const rd = btn(rdy ? t('sq.ready', 'Pronto!') : t('sq.setready', 'Pronto?'), 'check', rdy ? 'green' : '');
      rd.onclick = () => setReady(!rdy);
      acts.appendChild(rd);
      if (isLeader()) {
        const hp = btn(t('sq.houseparty', 'Festa na minha casa'), 'party');
        hp.onclick = () => {
          close();
          void launchHouseParty();
        };
        acts.appendChild(hp);
      }
    }
    const out = btn(t('sq.leave', 'Sair do grupo'), 'close', 'ghost');
    out.onclick = () => {
      leaveSquad();
      close();
    };
    acts.appendChild(out);
    body.appendChild(acts);
    hint(isLeader() ? t('sq.hint.leader', 'Você é o líder: escolha um jogo e aperte JOGAR — o grupo entra junto.') : t('on.hint.member', 'O líder aperta JOGAR. Você vota no que quer!'));
  };
  const hint = (s: string): void => {
    const p = document.createElement('p');
    p.className = 'on-hint';
    p.textContent = s;
    body.appendChild(p);
  };
  const noGroup = (): void => {
    const f = document.createElement('div');
    f.className = 'on-alone';
    f.appendChild(myFace(96));
    body.appendChild(f);
    hint(t('on.intro', 'Junte até 4 amigos e joguem no mesmo jogo!'));
    const c = btn(t('sq.create', 'Criar grupo'), 'party', 'gold');
    c.onclick = async () => {
      c.disabled = true;
      if (!(await createSquad())) {
        c.disabled = false;
        toast(t('friends.offline', 'Sem conexão. Tente de novo.'), 'refresh');
      } else tab = 'call';
      draw();
    };
    const s = btn(t('scan.title', 'Escanear'), 'camera');
    s.onclick = () => void import('./panel').then((p) => p.scanGroup());
    body.append(c, s);
  };

  /* ---------- falar ---------- */
  let log: HTMLElement | null = null;
  const said = (kind: 'q' | 'e', code: string): void => {
    audio.click();
    if (squad()) (kind === 'e' ? sendEmote : sayQuick)(code);
    else currentMatch()?.say(kind, code);
    if (!hubVisible() && window.innerHeight < 500) close();
  };
  const say = (): void => {
    if (!squad() && !(currentMatch() as Match | null)?.others().length) {
      hint(t('on.noOne', 'Chame um amigo para conversar!'));
      const b = btn(t('on.call', 'Chamar'), 'plus', 'gold');
      b.dataset.t = 'call';
      body.appendChild(b);
      return;
    }
    const st = document.createElement('div');
    st.className = 'on-stk';
    for (const code of EMOTE_CODES) {
      const b = document.createElement('button');
      b.setAttribute('aria-label', emoteLabel(code));
      b.appendChild(emoteThumb(code, 46));
      b.onclick = () => said('e', code);
      st.appendChild(b);
    }
    const ph = document.createElement('div');
    ph.className = 'on-phr';
    for (const q of QUICK_PHRASES) {
      const b = document.createElement('button');
      b.textContent = msgText({ id: '', from: '', name: '', q, at: 0 });
      b.onclick = () => said('q', q);
      ph.appendChild(b);
    }
    body.append(st, ph);
    if (!squad()) return;
    log = document.createElement('div');
    log.className = 'on-log';
    body.appendChild(log);
    drawLog();
    if (!canTypeFree()) return;
    const f = document.createElement('form');
    f.className = 'on-type';
    f.innerHTML = `<input maxlength="80" autocomplete="off" enterkeyhint="send"><button class="on-b gold">${icon('play', { size: 22 })}</button>`;
    const inp = f.querySelector('input')!;
    inp.placeholder = t('sq.say', 'Mensagem para o grupo');
    f.onsubmit = (e) => {
      e.preventDefault();
      const s = inp.value.trim();
      if (s) sayText(s);
      inp.value = '';
    };
    body.appendChild(f);
  };
  const drawLog = (): void => {
    if (!log?.isConnected) return;
    const v = squad();
    log.innerHTML = '';
    for (const m of chatLog.slice(-12)) {
      const p = v?.members.find((x) => x.id === m.from);
      const d = document.createElement('div');
      d.className = 'on-msg' + (m.from === v?.you ? ' me' : '');
      d.appendChild(m.from === v?.you ? myFace(30) : bloopFace(p?.skin ?? 'bloop', p?.avatar, 30));
      const s = document.createElement('span');
      s.textContent = msgText(m);
      d.appendChild(s);
      if (p && m.from !== v?.you) d.onclick = () => memberMenu(p, d);
      log.appendChild(d);
    }
    log.scrollTop = log.scrollHeight;
  };

  /* ---------- chamar ---------- */
  const call = (): void => {
    const box = document.createElement('div');
    box.className = 'on-list';
    body.appendChild(box);
    let shown = '';
    const fill = (): void => {
      const inGroup = squad()?.members.map((m) => m.id) ?? [];
      const here = (f: FriendInfo) => {
        const r = parseJoin(f.playing);
        return !!r && !!o.game && (r.game === o.game || r.duel === o.game);
      };
      const fr = cachedSocial()
        .friends.filter((f) => !inGroup.includes(f.id))
        .sort((a, b) => Number(b.online && here(b)) - Number(a.online && here(a)) || Number(b.online) - Number(a.online));
      // igual ao que já está na tela: não troca os botões (um toque no meio da troca se perdia)
      const key = JSON.stringify(fr.slice(0, 30).map((f) => [f.id, f.handle, f.name, f.skin, f.avatar, f.online, f.online && here(f)]));
      if (key === shown) return;
      shown = key;
      box.innerHTML = '';
      if (!fr.length) {
        const p = document.createElement('p');
        p.className = 'on-hint';
        p.textContent = t('sq.nofriends', 'Adicione amigos pelo @ (Social > Amigos) ou mande o link do grupo.');
        box.appendChild(p);
      }
      for (const f of fr.slice(0, 30)) {
        const row = document.createElement('div');
        row.className = 'on-fr' + (f.online ? ' on' : '');
        row.appendChild(skinThumb(f.skin, 48, f.avatar));
        const b = document.createElement('b');
        b.textContent = f.handle ? '@' + f.handle : f.name;
        row.appendChild(b);
        const join = f.online && here(f);
        const c = btn(join ? t('fp.enter', 'ENTRAR') : t('on.call', 'Chamar'), join ? 'play' : 'plus', join || f.online ? 'gold' : 'ghost');
        c.onclick = () => {
          audio.click();
          if (join) {
            close();
            const r = parseJoin(f.playing);
            if (r) void openJoin(r);
          } else void invite(f, c);
        };
        row.appendChild(c);
        box.appendChild(row);
      }
    };
    fill();
    void refreshFriendsNow().then(() => box.isConnected && fill(), () => {});
    const foot = document.createElement('div');
    foot.className = 'on-acts';
    const qr = btn(t('sq.link', 'Link/QR do grupo'), 'link', 'ghost');
    qr.onclick = async () => {
      if (squad() || (await createSquad())) void import('./panel').then((p) => p.openGroupQr());
      else toast(t('friends.offline', 'Sem conexão. Tente de novo.'), 'refresh');
    };
    foot.appendChild(qr);
    if (o.onCode) {
      const c = btn(t('fp.code', 'Entrar com código / QR'), 'camera', 'ghost');
      c.onclick = () => {
        close();
        o.onCode!();
      };
      foot.appendChild(c);
    }
    body.appendChild(foot);
  };
  const invite = async (f: FriendInfo, b: HTMLButtonElement): Promise<void> => {
    b.disabled = true;
    let r: string;
    try {
      if (o.j) {
        const net = await import('../social/net');
        r = (await net.api<{ result: string }>('/friends/invite', { id: (await net.me()).id, to: f.id, kind: 'game', game: joinInvite(o.j) })).result;
      } else r = await inviteToSquad(f.id);
    } catch {
      r = 'network';
    }
    const h = f.handle || f.name;
    const msg: Record<string, string> = {
      sent: t('fr.inv.sent', 'Convite enviado para @{h}!', { h }),
      wait: t('fr.inv.wait', 'Você acabou de convidar. Espere um pouquinho.'),
      off: t('sq.inv.off', '@{h} não está aceitando convites agora.', { h }),
      full: t('sq.full', 'Esse grupo está cheio (máx. 4).'),
      already: t('sq.already', '@{h} já está no grupo.', { h }),
      not_friend: t('fr.inv.nf', 'Vocês precisam ser amigos.'),
      network: t('friends.offline', 'Sem conexão. Tente de novo.'),
    };
    toast(msg[r] ?? msg.not_friend, r === 'sent' ? 'party' : 'warning');
    if (r === 'sent') {
      b.classList.add('green');
      b.innerHTML = icon('check', { size: 22 });
    } else b.disabled = false;
  };

  const draw = (): void => {
    // digitando: não apaga o que a criança está escrevendo
    if (tab === 'say' && document.activeElement?.closest('.on-type')) return drawLog();
    const keep = body.scrollTop;
    body.innerHTML = '';
    el.querySelectorAll<HTMLElement>('nav [data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    if (tab === 'team') team();
    else if (tab === 'say') say();
    else call();
    body.scrollTop = keep;
  };
  draw();
}
export const closeOnlinePanel = (): void => cur?.close();
