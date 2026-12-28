/**
 * COMEÇAR JUNTO (docs/ONLINE.md): tela de "todos prontos?" com os Bloops de cada um, 3-2-1 com o relógio do
 * servidor e a abertura ao mesmo tempo para todos — com voto para pular.
 *
 *   const go = await startTogether({ match, game, key: 'dia-3', title, load: () => montarJogo(), intro: () => filme() });
 *   if (go.late) ...   // cheguei depois: o jogo já está andando
 *
 * Quem demora mais que `max` segundos não segura ninguém: os outros começam e ele entra em andamento.
 * O hub usa a mesma tela ao abrir qualquer jogo em grupo (groupLaunchIntro, ligado em register.ts).
 */
import { audio } from '../core/audio';
import { bus } from '../core/events';
import { tap } from '../core/haptics';
import { pushBack } from '../core/back';
import { t } from '../i18n';
import { setLaunchIntro } from '../hub/hub';
import { introEnabled, startIntro, type IntroInfo, type IntroRun } from '../hub/intro-hook';
import { icon } from '../ui/icons';
import { setIntroParty, skipNow, type CrewMember } from '../3d/cine/together';
import { partyGame, partySeat } from './contract';
import { bloopFace, myFace } from './face';
import { matchOf, openMatch, type Go, type Match } from './match';
import { squad } from './squad';
import { holdSync } from './sync-state';
import './online.css';

export interface StartOpts {
  match: Match;
  game: string;
  /** nome desta largada (igual para todos, diferente a cada partida): 'hub', 'dia-3'... */
  key: string;
  title: string;
  /** cores do fundo */
  bg?: [string, string];
  /** segundos de contagem (0 = só esperar todos) */
  count?: number;
  /** espera máxima por quem demora (s) */
  max?: number;
  /** monta o jogo por baixo; avise o progresso (0..1) */
  load?(progress: (v: number) => void): Promise<void> | void;
  /** a abertura (só toca para quem começou junto) */
  intro?(): Promise<void>;
  /** tocou em "Ficar aqui" (sem isto o botão não aparece) */
  onStay?(): void;
  /** quem ainda nem conectou aparece com estes dados */
  people?: CrewMember[];
}

interface Screen {
  el: HTMLElement;
  /** redesenha quem está pronto */
  draw(m: Match | null, key: string): void;
  progress(v: number): void;
  countdown(m: Match, at: number): Promise<void>;
  close(): void;
}

function screen(title: string, bg: [string, string], people: CrewMember[], onStay?: () => void): Screen {
  document.querySelector('.on-start')?.remove();
  const el = document.createElement('div');
  el.className = 'on-start';
  el.style.setProperty('--on-a', bg[0]);
  el.style.setProperty('--on-b', bg[1]);
  el.innerHTML = `<b class="on-ttl"></b><div class="on-crew"></div><div class="on-big" aria-live="assertive"></div>
    <div class="on-wait"><i class="on-spin"></i><span></span></div>
    ${onStay ? `<button class="on-stay">${icon('close', { size: 20 })}<span></span></button>` : ''}`;
  (el.querySelector('.on-ttl') as HTMLElement).textContent = title;
  // nada passa para o jogo que está sendo montado por baixo
  for (const ev of ['pointerdown', 'touchstart', 'mousedown', 'wheel', 'click']) el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  document.body.appendChild(el);
  const crew = el.querySelector('.on-crew') as HTMLElement;
  const wait = el.querySelector('.on-wait span') as HTMLElement;
  const slots = new Map<string, HTMLElement>();
  let mine = 0;
  let popBack: (() => void) | null = null;
  if (onStay) {
    (el.querySelector('.on-stay span') as HTMLElement).textContent = t('sq.stay', 'Ficar aqui');
    const stay = () => {
      audio.click();
      onStay();
    };
    el.querySelector('.on-stay')!.addEventListener('click', stay);
    popBack = pushBack(stay);
  }
  const slot = (id: string, name: string, face: () => HTMLCanvasElement, you: boolean): HTMLElement => {
    let s = slots.get(id);
    if (!s) {
      s = document.createElement('div');
      s.className = 'on-p' + (you ? ' me' : '');
      s.innerHTML = `<span class="on-ring"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45"/><circle class="v" cx="50" cy="50" r="45" pathLength="100"/></svg></span><em class="on-ok">${icon('check', { size: 20 })}</em><i class="on-crown">${icon('crown', { size: 24 })}</i><b></b>`;
      s.querySelector('.on-ring')!.appendChild(face());
      (s.lastElementChild as HTMLElement).textContent = you ? t('sq.you', 'Você') : name;
      s.style.setProperty('--d', `${slots.size * -0.17}s`);
      crew.appendChild(s);
      slots.set(id, s);
    }
    return s;
  };
  const scr: Screen = {
    el,
    draw(m, key) {
      const you = m?.you || 'me';
      if (m && slots.has('me')) slots.get('me')!.remove(), slots.delete('me');
      const list: CrewMember[] = [{ id: you, name: '', skin: '' }];
      const need = m?.bar?.k === key ? m.bar.need : null;
      for (const p of m ? m.others() : []) if (p.on || need?.includes(p.id)) list.push({ ...p, name: p.handle ? '@' + p.handle : p.name });
      for (const p of people) if (p.id !== you && !list.some((x) => x.id === p.id) && (!need || need.includes(p.id))) list.push(p);
      for (const [id, s] of slots) if (!list.some((p) => p.id === id)) s.remove(), slots.delete(id);
      const late: string[] = [];
      for (const p of list) {
        const s = slot(p.id, p.name, () => (p.id === you ? myFace(96) : bloopFace(p.skin, p.avatar, 96)), p.id === you);
        const b = m?.bar?.k === key ? m.bar : null;
        const ok = !!b?.ready.includes(p.id);
        const v = ok ? 1 : p.id === you ? mine : (b?.p[p.id] ?? 0);
        s.classList.toggle('ok', ok);
        s.classList.toggle('lead', !!m && m.leader === p.id);
        (s.querySelector('.v') as SVGElement).style.strokeDashoffset = String(100 - Math.round(Math.max(0.04, v) * 100));
        if (!ok && p.id !== you) late.push(p.name);
      }
      wait.textContent = late.length ? t('on.waitFor', 'Esperando {n}…', { n: late.slice(0, 2).join(', ') }) : t('on.almost', 'Quase lá…');
    },
    progress(v) {
      mine = Math.max(mine, v);
    },
    countdown(m, at) {
      el.classList.add('go');
      const big = el.querySelector('.on-big') as HTMLElement;
      return new Promise((res) => {
        let shown = -1;
        const tick = () => {
          const left = at - m.now();
          if (left <= 0 || !el.isConnected) return res();
          const n = Math.ceil(left / 1000);
          // a folga de rede (~0,5 s) fica como "todos prontos" antes do 3
          if (n !== shown && n <= 3 && left <= n * 1000) {
            shown = n;
            big.innerHTML = `<b>${n}</b>`;
            audio.tick?.(3 - n);
            tap('light');
          }
          requestAnimationFrame(tick);
        };
        tick();
      });
    },
    close() {
      popBack?.();
      popBack = null;
      el.classList.add('out');
      window.setTimeout(() => el.remove(), 260);
    },
  };
  return scr;
}

/** faixa da turma por cima da abertura + votos para pular */
function crewBand(m: Match, crew: CrewMember[]): { el: HTMLElement; close(): void } {
  const el = document.createElement('div');
  el.className = 'on-band';
  el.innerHTML = `<div class="on-walk"></div><div class="on-skips" hidden>${icon('play', { size: 16 })}<b></b><span></span></div>`;
  const walk = el.querySelector('.on-walk') as HTMLElement;
  const all: [CrewMember, HTMLCanvasElement][] = [[{ id: m.you, name: t('sq.you', 'Você'), skin: '' }, myFace(84)], ...crew.map((c): [CrewMember, HTMLCanvasElement] => [c, bloopFace(c.skin, c.avatar, 84)])];
  all.forEach(([c, cv], i) => {
    const d = document.createElement('div');
    d.className = 'on-w';
    d.style.setProperty('--i', String(i));
    const b = document.createElement('b');
    b.textContent = c.name;
    d.append(cv, b);
    walk.appendChild(d);
  });
  document.body.appendChild(el);
  const box = el.querySelector('.on-skips') as HTMLElement;
  const off = bus.on('match', () => {
    const s = m.skip;
    if (!s || !s.ids.length) return;
    box.hidden = false;
    (box.querySelector('b') as HTMLElement).textContent = `${s.ids.length}/${s.need}`;
    const f = box.querySelector('span') as HTMLElement;
    f.innerHTML = '';
    for (const id of s.ids) {
      const p = m.players.find((x) => x.id === id);
      f.appendChild(id === m.you ? myFace(26) : bloopFace(p?.skin ?? 'bloop', p?.avatar, 26));
    }
  });
  // o filme (base 2D/3D) tem legendas embaixo: a turma se apresenta e sai de cena
  const film = window.setInterval(() => document.documentElement.classList.contains('cine-on') && el.classList.add('film'), 200);
  return {
    el,
    close() {
      off();
      clearInterval(film);
      el.remove();
    },
  };
}

/** roda a abertura para todos ao mesmo tempo (o "Pular" vira voto; a maioria decide) */
async function introTogether(m: Match, key: string, go: Go, play: () => Promise<void>): Promise<void> {
  const crew: CrewMember[] = m.others().filter((p) => go.in.includes(p.id)).map((p) => ({ id: p.id, name: p.handle ? '@' + p.handle : p.name, skin: p.skin, avatar: p.avatar }));
  if (!crew.length) return play();
  let voted = false;
  setIntroParty({
    crew,
    elapsed: () => Math.max(0, (m.now() - go.at) / 1000),
    requestSkip: () => {
      // sem rede não há quem conte os votos: pula sozinho
      if (!m.online) return skipNow();
      if (!voted) audio.click();
      voted = true;
      m.voteSkip(key);
    },
  });
  m.skip = null;
  m.onSkip = skipNow;
  const band = crewBand(m, crew);
  try {
    await play();
  } finally {
    band.close();
    m.onSkip = null;
    setIntroParty(null);
  }
}

export async function startTogether(o: StartOpts): Promise<Go> {
  const { match: m, key } = o;
  const count = o.count ?? 3;
  const max = o.max ?? 25;
  const free = holdSync();
  const scr = screen(o.title, o.bg ?? ['#6a3ad0', '#1a0b3d'], o.people ?? [], o.onStay);
  const off = bus.on('match', () => scr.draw(m, key));
  let lastP = 0;
  const progress = (v: number) => {
    scr.progress(v);
    scr.draw(m, key);
    if (v - lastP >= 0.1 || v >= 1) (lastP = v), m.load(key, v, max);
  };
  try {
    scr.draw(m, key);
    m.load(key, 0.05, max);
    await o.load?.(progress);
    const go = await m.ready(key, { count, max });
    if (!go.late) {
      await scr.countdown(m, go.at);
      record(m, key, go);
    }
    scr.close();
    if (!go.late && o.intro) await introTogether(m, key, go, o.intro);
    return go;
  } finally {
    off();
    scr.close();
    free();
  }
}

/** para os testes: quando ESTE aparelho largou, no relógio do servidor */
function record(m: Match, key: string, go: Go): void {
  const w = window as unknown as { __sync?: Record<string, unknown>[] };
  (w.__sync ??= []).push({ game: m.game, key, at: go.at, fired: m.now(), wall: performance.timeOrigin + performance.now(), rtt: m.rtt, in: go.in.length });
}

/* ============================== hub: qualquer jogo aberto em grupo ============================== */

/**
 * No lugar da abertura do hub, quando o jogo foi aberto pelo grupo: todos carregam, contam e veem juntos.
 * null = não é do grupo (o hub toca a abertura normal).
 */
export function groupLaunchIntro(parent: HTMLElement, def: IntroInfo, tier: number, leave: () => void): IntroRun | null {
  const seat = partySeat(def.id);
  const v = squad();
  if (!seat || seat.direct || (!v && !matchOf(def.id))) return null;
  // apps antigos (sem `v`) não conhecem esta tela: ninguém espera por eles
  const mates = (v?.members ?? []).filter((x) => x.on && x.id !== v!.you && (x.v ?? 0) >= 1);
  const people: CrewMember[] = mates.map((x) => ({ id: x.id, name: x.handle ? '@' + x.handle : x.name, skin: x.skin, avatar: x.avatar }));
  const pg = partyGame(def.id);
  const own = pg?.start === 'self' || pg?.mode === 'duel';
  let gone = false;
  const loaded = new Promise<void>((res) => {
    const a = bus.on('host-ready', (id: string) => id === def.id && end());
    const b = bus.on('host-close', () => ((gone = true), end()));
    // jogo cujo menu aparece antes de terminar de abrir: menu na tela já é "pronto"
    const c = window.setInterval(() => document.querySelector('#game-host.on .sm, #game-host.on .sv-root') && end(), 500);
    const end = () => (clearInterval(c), a(), b(), res());
  });
  const free = holdSync();
  const early = screen(def.name, def.theme.bg, people);
  early.draw(null, 'hub');
  const run = async (): Promise<void> => {
    const m = await openMatch(def.id, seat.room, { lead: seat.host, expect: [...(v ? [v.you] : []), ...mates.map((x) => x.id)] });
    if (gone) return;
    const play = async () => {
      if (gone || !introEnabled()) return;
      await startIntro(parent, def, tier, false, false)?.done;
    };
    if (!m) {
      // servidor antigo ou sem rede: como sempre foi
      early.close();
      return play();
    }
    await startTogether({
      match: m, game: def.id, key: 'hub', title: def.name, bg: def.theme.bg, people,
      count: own ? 0 : 3,
      load: async (p) => {
        p(0.3);
        // enquanto monta, a barra anda devagar (o jogo não informa o progresso)
        let k = 0.3;
        const iv = window.setInterval(() => p((k += (0.9 - k) * 0.12)), 400);
        await loaded;
        clearInterval(iv);
        p(1);
      },
      intro: play,
      onStay: () => {
        m.out();
        leave();
      },
    });
  };
  const closed = bus.on('host-close', () => document.querySelector('.on-start')?.remove());
  return {
    done: run()
      .catch((e) => console.warn('[começar junto]', e))
      .finally(() => {
        closed();
        early.close();
        free();
      }),
  };
}

// carregado (entrei num grupo ou estou voltando para uma partida): o hub passa a usar a largada em grupo
setLaunchIntro(groupLaunchIntro);
