/**
 * ESCOLHAS DO LÍDER AO VIVO (docs/ONLINE.md) — usado por ui/startmenu quando o menu tem `live: true`.
 * Líder: o menu dele (cartões, espaços, dificuldade, JOGAR) vai para todos a cada mudança, e os votos aparecem em cima
 * dos cartões. Os outros: veem as mesmas opções, a escolhida pelo líder marcada, e tocam para VOTAR (não jogam).
 */
import { bus } from '../core/events';
import { t } from '../i18n';
import { bloopFace, myFace } from './face';
import { matchOf, type Match, type PickGroup } from './match';

export const liveMatch = (game: string): Match | null => {
  const m = matchOf(game);
  return m && m.online && m.others().some((p) => p.on) ? m : null;
};

const MAX_OPT = 24;
/** recolhe o que está na tela do líder: cada grupo marcado com data-pg e cada opção com data-po */
export class PickBook {
  g: (PickGroup & { o: { id: string; l: string; s?: string; i?: string; c?: string; lock?: boolean }[] })[] = [];
  go = '';
  private title = '';
  label(s: string): void {
    this.title = s;
  }
  add(box: HTMLElement, items: { id: string; l: string; s?: string; i?: string; c?: string; lock?: boolean; sel?: boolean }[], k?: string): void {
    // o título só é destes cartões se está logo acima deles (não de uma lista de nomes no meio)
    if (box.previousElementSibling && !box.previousElementSibling.classList.contains('sm-lbl')) this.title = '';
    const key = (k ?? 'p') + this.g.length;
    box.dataset.pg = key;
    [...box.children].forEach((c, i) => items[i] && ((c as HTMLElement).dataset.po = items[i].id));
    const s = Math.max(0, items.findIndex((x) => x.sel));
    const from = Math.max(0, Math.min(s - 8, items.length - MAX_OPT));
    this.g.push({
      k: key,
      ...(this.title ? { l: this.title.slice(0, 40) } : {}),
      o: items.slice(from, from + MAX_OPT).map((x) => ({ id: x.id, l: x.l.slice(0, 28), ...(x.s ? { s: x.s.slice(0, 32) } : {}), ...(x.i && x.i.length < 5 ? { i: x.i } : {}), ...(x.c ? { c: x.c } : {}), ...(x.lock ? { lock: true } : {}) })),
      sel: items.find((x) => x.sel)?.id ?? '',
    });
    this.title = '';
  }
}

let sent = '';
export function publishPicks(m: Match, b: PickBook): void {
  // muita coisa na tela: manda só os primeiros grupos (o servidor limita o tamanho)
  let g = b.g;
  while (g.length > 1 && JSON.stringify(g).length > 3700) g = g.slice(0, -1);
  const p = { g, go: b.go };
  const s = m.room + JSON.stringify(p);
  if (s === sent && m.pick) return;
  sent = s;
  m.setPick(p);
}

/** fotinhos de quem votou, em cima de cada opção */
export function drawVotes(root: HTMLElement, m: Match): void {
  root.querySelectorAll('.lp-v').forEach((e) => e.remove());
  root.querySelectorAll('.lp-mine').forEach((e) => e.classList.remove('lp-mine'));
  for (const [k, v] of Object.entries(m.votes)) {
    const box = root.querySelector(`[data-pg="${CSS.escape(k)}"]`);
    if (!box) continue;
    const by = new Map<string, string[]>();
    for (const [who, id] of Object.entries(v)) by.set(id, [...(by.get(id) ?? []), who]);
    for (const [id, who] of by) {
      const c = box.querySelector(`[data-po="${CSS.escape(id)}"]`);
      if (!c) continue;
      if (who.includes(m.you)) c.classList.add('lp-mine');
      const e = document.createElement('span');
      e.className = 'lp-v';
      for (const w of who.slice(0, 3)) {
        const p = m.players.find((x) => x.id === w);
        e.appendChild(w === m.you ? myFace(24) : bloopFace(p?.skin ?? 'bloop', p?.avatar, 24));
      }
      const n = document.createElement('b');
      n.textContent = String(who.length);
      e.appendChild(n);
      c.appendChild(e);
    }
  }
}

export const leaderName = (m: Match): string => {
  const l = m.players.find((p) => p.id === m.leader);
  return l ? (l.handle ? '@' + l.handle : l.name) : 'Bloop';
};
/** faixa "♛ Ana está escolhendo · toque para votar" */
export function leaderStrip(m: Match): HTMLElement {
  const d = document.createElement('div');
  d.className = 'lp-lead';
  const l = m.players.find((p) => p.id === m.leader);
  d.appendChild(bloopFace(l?.skin ?? 'bloop', l?.avatar, 44));
  const x = document.createElement('span');
  const b = document.createElement('b');
  b.textContent = t('on.choosing', '{n} está escolhendo', { n: leaderName(m) });
  const s = document.createElement('small');
  s.textContent = t('on.tapVote', 'Toque para votar!');
  x.append(b, s);
  d.appendChild(x);
  return d;
}
/** menu aberto: chama `draw` quando algo muda na partida; `role` quando virei (ou deixei de ser) líder */
export function watchMatch(game: string, el: HTMLElement, votes: (m: Match) => void, redraw: () => void): void {
  let was = '';
  const off = bus.on('match', () => {
    if (!el.isConnected) return off();
    const m = liveMatch(game);
    const now = m ? (m.isLeader ? 'lead' : 'member' + JSON.stringify(m.pick)) : '';
    if (now !== was) {
      was = now;
      redraw();
    }
    if (m) votes(m);
  });
  const m = liveMatch(game);
  was = m ? (m.isLeader ? 'lead' : 'member' + JSON.stringify(m.pick)) : '';
}
