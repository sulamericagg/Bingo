/* ============================================================
 *  VÔLEI BLOOP — entrada (chunk sob demanda): menu padrão com 3 times salvos, amistoso, treino,
 *  casa do treinador (temporada), partida, resultado e pausa.
 * ============================================================ */
import { enterGame, music, sfx } from '../../audio';
import { audio } from '../../core/audio';
import { pushBack } from '../../core/back';
import { addCoins } from '../../core/economy';
import { detectInitialTier, type Tier } from '../../core/quality';
import { introGate, introLabel } from '../../3d/cine/gate';
import { reportRun, type MiniGameHandle } from '../../hub/registry';
import { t } from '../../i18n';
import { ajudantesControl, ajudantesCount, setAjudantes } from '../../ui/ajudantes';
import { clearNotify, notify, resetNotifyTop, setNotifyTop } from '../../ui/notify';
import { openStartMenu, smDrawBloop, type SmDraw, type SmPage, smSlotName } from '../../ui/startmenu';
import './audio';
import { submitRank } from './rank';
import { VENUES, venueById, YARD } from './arena/venues';
import { ballById, ballCanvas, DIVS, divName, TEAMS, type TeamDef, teamById, uniById } from './data';
import { shirtPattern } from './athlete';
import type { House } from './house';
import { esc } from './hud';
import { ic } from './icons';
import { boardHtml, paintShirt, resultHtml, seasonEndHtml } from './panels';
import { type DrillId, Training } from './training';
import { Play, type PlayResult, type PlaySetup } from './play';
import { closeSeason, levelOf, newSave, putSave, recordSeason, rival, rivalLevel, ROUNDS, seasonLen, seasonVenue, selSlot, setSel, slots, stars, unlockedVenue, type VSave } from './save';
import { injectCss } from './style';

const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const HL = [0.25, 0.5, 0.8];
const LENS: { to: number; sets: number }[] = [
  { to: 5, sets: 1 },
  { to: 11, sets: 1 },
  { to: 15, sets: 2 },
];
/** tamanhos de time da quadra: 1, 2, 3 ou 6 (4 e 5 também valem pelos Ajudantes) */
const SIZES = [1, 2, 3, 6];
type Ctx = { kind: 'season' } | { kind: 'quick' } | { kind: 'drill'; id: DrillId };

export async function launch(root: HTMLElement, exit: () => void): Promise<MiniGameHandle> {
  injectCss();
  enterGame('volei');
  const el = document.createElement('div');
  el.className = 'vb-root';
  root.appendChild(el);
  setNotifyTop(64);
  const forced = /[?&]vbtier=(\d)/.exec(location.search);
  const tier: Tier = forced ? (Math.min(3, +forced[1]) as Tier) : detectInitialTier();
  let slot = selSlot();
  let sv: VSave | null = null;
  let play: Play | null = null;
  let train: Training | null = null;
  let house: House | null = null;
  let menuEl: HTMLElement | null = null;
  let popBack: (() => void) | null = null;
  let dead = false;
  let busy = 0;
  let ctx: Ctx = { kind: 'quick' };

  const setBack = (fn: (() => void) | null) => {
    popBack?.();
    popBack = fn ? pushBack(fn) : null;
  };
  const save = () => sv && putSave(slot, sv);
  const clear = () => {
    busy++;
    train?.dispose();
    train = null;
    play?.dispose();
    play = null;
    house?.dispose();
    house = null;
    menuEl?.remove();
    menuEl = null;
    clearNotify();
  };
  const quit = () => {
    save();
    clear();
    setBack(null);
    exit();
  };

  /* ------------------------------ menu ------------------------------ */
  const thumb = (s: VSave): SmDraw => (x, w, h, time) => {
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, DIVS[s.div].color);
    g.addColorStop(1, '#ffffff');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    const u = uniById(s.uni);
    x.save();
    x.translate(w * 0.5, h * 0.72);
    const S = h * 0.0072;
    x.scale(S, S);
    x.translate(-34, -34);
    paintShirt(x, u);
    x.fillStyle = '#fff';
    x.strokeStyle = '#2a1650';
    x.lineWidth = 6;
    x.lineJoin = 'round';
    x.font = '900 26px "Lilita One",system-ui,sans-serif';
    x.textAlign = 'center';
    x.strokeText(String(s.num), 34, 48);
    x.fillText(String(s.num), 34, 48);
    x.restore();
    smDrawBloop(x, w / 2, h * 0.3 + Math.sin(time * 3) * 2, h * 0.17, time, 1);
  };
  const faces = (p: SmPage, s: VSave, i: number) =>
    p.faces(
      [
        { id: 0, level: 0, label: t('volei.d.easy', 'Fácil') },
        { id: 1, level: 1, label: t('volei.d.normal', 'Normal') },
        { id: 2, level: 2, label: t('volei.d.hard', 'Difícil') },
      ],
      s.diff,
      (id) => {
        s.diff = +id as 0 | 1 | 2;
        putSave(i, s);
        p.refresh();
      },
    );
  /** save do espaço escolhido (cria um na hora para amistoso/treino sem temporada) */
  const ensure = (): VSave => {
    slot = selSlot();
    const s = slots()[slot] ?? newSave();
    putSave(slot, s);
    sv = s;
    return s;
  };
  function menu(): void {
    clear();
    audio.applySettings();
    enterGame('volei');
    music.setState('calm');
    const sm = openStartMenu(el, {
      game: 'volei',
      onBack: quit,
      build: (p: SmPage) => {
        const list = slots();
        const cur = (slot = selSlot());
        p.slots(
          list.map((s, i) => ({
            empty: !s,
            name: s ? t('volei.slot', 'Time {n}', { n: i + 1 }) : undefined,
            progress: s ? `${divName(s.div)} · ${Math.min(ROUNDS, s.round + 1)}/${ROUNDS}` : undefined,
            progressIcon: ic('trophy', 16),
            last: s?.last,
            thumb: s ? thumb(s) : undefined,
            color: '#a8dcff',
            diff: s?.diff,
          })),
          {
            sel: cur,
            newLabel: t('volei.new', 'Novo time'),
            nameIdeas: [
              { text: t('volei.idea.1', 'Super Saque'), icon: ic('over', 20) },
              { text: t('volei.idea.2', 'Feras da Rede'), icon: ic('block', 20) },
              { text: t('volei.idea.3', 'Cortada Total'), icon: ic('spike', 20) },
              { text: t('volei.idea.4', 'Turma da Praia'), icon: ic('ball', 20) },
              { text: t('volei.idea.5', 'Estrelas do Vôlei'), icon: ic('star', 20) },
            ],
            onSelect: (i) => (setSel(i), sm.refresh()),
            onOpen: (i) => (setSel(i), void openSeason(i)),
            onDelete: (i) => (putSave(i, null), sm.refresh()),
          },
        );
        const s = list[cur];
        if (s) p.play({ label: t('volei.cont', 'Continuar'), sub: `${divName(s.div)} · ${t('volei.round', 'Rodada {n}', { n: Math.min(ROUNDS, s.round + 1) })}`, tone: 'green', onTap: () => void openSeason(cur) });
        else p.play({ say: t('volei.new', 'Novo time'), onTap: () => void openSeason(cur) });
        p.cards(
          [
            { id: 'quick', icon: ic('ball', 52), label: t('volei.quick', 'Amistoso'), color: '#ffe3a8', onTap: () => (ensure(), sm.push(quickPage, t('volei.quick', 'Amistoso'))) },
            { id: 'train', icon: ic('target', 52), label: t('volei.train', 'Treino'), color: '#c8f0b8', onTap: () => (ensure(), sm.push(trainPage, t('volei.train', 'Treino'))) },
          ],
          { size: 'wide', cols: 2 },
        );
        if (s) faces(p, s, cur);
        p.link(introLabel(), () => void replayIntro());
      },
    });
    menuEl = sm.el;
    setBack(() => sm.back());
  }
  async function replayIntro(): Promise<void> {
    clear();
    setBack(null);
    try {
      await (await import('./intro/cinematic')).playIntro(el);
    } catch (e) {
      console.warn('[volei] abertura', e);
    }
    if (!dead) menu();
  }
  const teamArt = (tm: TeamDef): SmDraw => (x, w, h, time) => {
    x.fillStyle = tm.uni.a === '#ffffff' ? tm.uni.b : tm.uni.a;
    x.fillRect(0, 0, w, h);
    x.globalAlpha = 0.9;
    shirtPattern(x, tm.uni, w, h);
    x.globalAlpha = 1;
    tm.cols.forEach((c, i) => {
      const cx = w * (0.26 + i * 0.24);
      const cy = h * (i === 1 ? 0.52 : 0.6) + Math.sin(time * 3 + i) * 1.5;
      const r = h * 0.2;
      x.fillStyle = '#2a1650';
      x.beginPath();
      x.arc(cx, cy, r + 2.5, 0, 7);
      x.fill();
      x.fillStyle = c;
      x.beginPath();
      x.arc(cx, cy, r, 0, 7);
      x.fill();
      x.fillStyle = '#2a1650';
      for (const e of [-0.32, 0.32]) {
        x.beginPath();
        x.arc(cx + e * r, cy - r * 0.05, r * 0.15, 0, 7);
        x.fill();
      }
    });
  };
  const venueArt = (id: string): SmDraw => (x, w, h) => {
    const v = venueById(id);
    const g = x.createLinearGradient(0, 0, 0, h * 0.6);
    const night = v.hour > 19 || v.hour < 6;
    const sky = v.sky ?? (v.wall ? [v.roof ?? v.wall, v.wall] : night ? ['#141a48', '#3a3a78'] : v.hour > 17 ? ['#5a50a8', '#ff9a6a'] : ['#4aa0f0', '#d8f0ff']);
    g.addColorStop(0, sky[0]);
    g.addColorStop(1, sky[1]);
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    x.fillStyle = v.groundCol;
    x.fillRect(0, h * 0.5, w, h * 0.5);
    const q = (a: number, b: number, c: string) => {
      x.fillStyle = c;
      x.beginPath();
      x.moveTo(w * (0.5 - a), h * 0.5);
      x.lineTo(w * (0.5 + a), h * 0.5);
      x.lineTo(w * (0.5 + b), h);
      x.lineTo(w * (0.5 - b), h);
      x.fill();
    };
    q(0.34, 0.66, v.out);
    q(0.22, 0.46, v.court);
    x.strokeStyle = v.line ?? '#fff';
    x.lineWidth = 2;
    x.stroke();
    x.fillStyle = v.accent;
    x.fillRect(w * 0.2, h * 0.32, 3, h * 0.36);
    x.fillRect(w * 0.8 - 3, h * 0.32, 3, h * 0.36);
    x.fillStyle = 'rgba(255,255,255,.55)';
    x.fillRect(w * 0.2, h * 0.36, w * 0.6, h * 0.13);
    x.fillStyle = '#fff';
    x.fillRect(w * 0.2, h * 0.35, w * 0.6, 3);
  };
  function quickPage(p: SmPage): void {
    const s = sv ?? ensure();
    const q = s.q;
    // sozinho é 1×1; maior que isso precisa dos Ajudantes (desligados por padrão)
    const n = 1 + ajudantesCount('volei', 5);
    // JOGAR primeiro: dá para começar sem rolar a página
    p.play({ sub: `${n}×${n} · ${teamById(q.team).name}`, onTap: () => void startMatch({ kind: 'quick' }) });
    p.label(t('volei.q.foe', 'Contra quem?'), ic('people', 22));
    p.cards(
      TEAMS.slice(0, s.best + 1)
        .flat()
        .map((tm) => ({ id: tm.id, art: teamArt(tm), label: tm.name, sub: '★'.repeat(stars(tm.id)), sel: q.team === tm.id, onTap: () => ((q.team = tm.id), save(), p.refresh()) })),
      { size: 'big', scroll: true },
    );
    p.label(t('volei.q.size', 'Tamanho do time'), ic('shirt', 22));
    p.cards(
      SIZES.map((k) => ({ id: 's' + k, icon: `<svg viewBox="0 0 64 40" width="60" height="38"><text x="32" y="30" text-anchor="middle" font-family="'Lilita One',sans-serif" font-size="30" fill="#2a1650">${k}×${k}</text></svg>`, label: k === 1 ? t('volei.q.solo', 'Só eu') : t('volei.q.plus', '+{n} ajudantes', { n: k - 1 }), color: '#e6dcff', sel: n === k, onTap: () => (setAjudantes('volei', k - 1), p.refresh()) })),
      { size: 'small' },
    );
    p.custom(ajudantesControl('volei', { max: 5, onChange: () => p.refresh() }));
    if (n > 1)
      p.cards(
        [t('volei.hl.0', 'Aprendizes'), t('volei.hl.1', 'Bons'), t('volei.hl.2', 'Craques')].map((l, i) => ({ id: 'h' + i, icon: ic('robot', 34), label: l, color: '#d8f0ff', sel: s.hlvl === i, onTap: () => ((s.hlvl = i as 0 | 1 | 2), save(), p.refresh()) })),
        { size: 'small' },
      );
    p.label(t('volei.q.where', 'Onde?'), ic('map', 22));
    p.cards(
      VENUES.map((v) => ({ id: v.id, art: venueArt(v.id), label: v.name, lock: !unlockedVenue(s, v.div) && `★ ${v.div + 1}`, sel: q.venue === v.id, onTap: () => ((q.venue = v.id), save(), p.refresh()) })),
      { size: 'big', scroll: true },
    );
    p.cards(
      [t('volei.len.0', 'Rápida · 5'), t('volei.len.1', 'Set · 11'), t('volei.len.2', 'Completa · 2×15')].map((l, i) => ({ id: 'l' + i, icon: ic('whistle', 30), label: l, color: '#ffe3a8', sel: q.len === i, onTap: () => ((q.len = i as 0 | 1 | 2), save(), p.refresh()) })),
      { size: 'small' },
    );
    faces(p, s, slot);
  }
  function trainPage(p: SmPage): void {
    const s = sv ?? ensure();
    const D: [DrillId, string, string, string][] = [
      ['serve', 'target', t('volei.t.serve', 'Saque no alvo'), '#ffe3a8'],
      ['recv', 'bump', t('volei.t.recv', 'Recepção'), '#c8f0b8'],
      ['atk', 'spike', t('volei.t.atk', 'Ataque'), '#ffd0c0'],
    ];
    p.cards(
      D.map(([id, i, l, c]) => ({ id, icon: ic(i, 60), label: l, color: c, sub: s.drills[id] ? '★ ' + s.drills[id] : undefined, onTap: () => void startMatch({ kind: 'drill', id }) })),
      { cols: 3 },
    );
  }

  /* ------------------------------ temporada: abertura → casa do treinador ------------------------------ */
  async function openSeason(i: number): Promise<void> {
    slot = i;
    setSel(i);
    let s = slots()[i];
    const fresh = !s;
    if (!s) putSave(i, (s = newSave()));
    sv = s;
    clear();
    setBack(null);
    if (fresh) await introGate('volei', () => import('./intro/cinematic').then((m) => m.playIntro(el)), { fresh: true });
    if (!dead) await openHouse(fresh);
  }
  async function openHouse(fresh = false): Promise<void> {
    clear();
    const id = busy;
    const ld = loading(t('volei.ld.house', 'Entrando na casa do treinador…'));
    await frame();
    await frame();
    try {
      const { House } = await import('./house');
      if (dead || id !== busy) return ld.el.remove();
      ld.set(0.5);
      await frame();
      house = new House({
        root: el,
        tier,
        save: sv!,
        fresh,
        name: smSlotName('volei', slot) ?? t('volei.slot', 'Time {n}', { n: slot + 1 }),
        onSave: save,
        onPlay: () => void startMatch({ kind: 'season' }),
        onDrill: (d) => void startMatch({ kind: 'drill', id: d }),
        onPause: pause,
      });
      setBack(() => {
        if (!house?.back()) pause();
      });
    } catch (e) {
      console.error('[volei]', e);
      notify(t('volei.err', 'Ops! Não deu para abrir a quadra.'), { kind: 'bad' });
      menu();
    }
    ld.el.remove();
  }

  /* ------------------------------ partida ------------------------------ */
  function loading(text: string): { el: HTMLElement; set(v: number): void } {
    const l = document.createElement('div');
    l.className = 'vb-ld';
    l.innerHTML = `<i>${ic('ball', 74)}</i><div>${esc(text)}</div><u><b></b></u>`;
    el.appendChild(l);
    return { el: l, set: (v) => ((l.querySelector('b') as HTMLElement).style.width = Math.round(v * 100) + '%') };
  }
  function setupFor(c: Ctx): PlaySetup {
    const s = sv!;
    const season = c.kind === 'season';
    const drill = c.kind === 'drill';
    const foe = season ? rival(s) : teamById(s.q.team);
    const vid = season ? seasonVenue(s) : s.q.venue;
    const len = season ? seasonLen(s) : LENS[s.q.len];
    return {
      tier,
      venue: drill ? YARD : venueById(vid),
      ball: ballById(s.ball),
      uni: uniById(s.uni),
      num: s.num,
      foe,
      foeLvl: season ? rivalLevel(s) : levelOf(foe.id, s.diff),
      helpers: drill ? 0 : ajudantesCount('volei', 5),
      helperLvl: HL[s.hlvl],
      diff: s.diff,
      to: len.to,
      sets: len.sets,
      seed: (Date.now() & 0x7fffffff) | 1,
      bonus: { speed: s.skill.speed / 5, jump: s.skill.jump / 5, power: s.skill.power / 5 },
      cam: s.cam,
      tut: s.tut,
      drill,
    };
  }
  async function startMatch(c: Ctx): Promise<void> {
    const s = sv ?? ensure();
    ctx = c;
    clear();
    const id = busy;
    setBack(null);
    const o = setupFor(c);
    const ld = loading(o.venue.name);
    ld.set(0.25);
    await frame();
    await frame();
    if (dead || id !== busy) return ld.el.remove();
    try {
      enterGame('volei');
      music.play('volei');
      const p = (play = new Play(el, o));
      ld.set(1);
      p.onPause = pause;
      p.onCam = (m) => ((s.cam = m), save());
      if (c.kind === 'drill')
        train = new Training(p, c.id, (stars2, pts) => {
          const best = s.drills[c.id] ?? 0;
          const got = Math.max(0, stars2 - best) * 8 + stars2 * 2;
          s.drills[c.id] = Math.max(best, stars2);
          s.medals += got;
          save();
          sfx.play('volei.win');
          drillEnd(stars2, pts, got);
        });
      else {
        p.onEnd = finish;
        const [, sub] = [0, `${divName(c.kind === 'season' ? s.div : stars(o.foe.id) - 1)} · ${o.venue.name}`];
        p.hud.big(`${1 + o.helpers}×${1 + o.helpers}`, sub);
      }
      setBack(pause);
    } catch (e) {
      console.error('[volei]', e);
      notify(t('volei.err', 'Ops! Não deu para abrir a quadra.'), { kind: 'bad' });
      menu();
    }
    await frame();
    ld.el.remove();
  }
  function panel(html: string, acts: Record<string, () => void>): HTMLElement {
    const d = play!.hud.panel(html);
    d.querySelectorAll<HTMLElement>('[data-a]').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.play('volei.click');
        acts[b.dataset.a!]?.();
      }),
    );
    return d;
  }
  function finish(r: PlayResult): void {
    const s = sv!;
    const p = play!;
    p.setPaused(true);
    s.tut++;
    s.st.games++;
    if (r.won) s.st.wins++;
    s.st.pts += r.me.pts;
    s.st.atk += r.me.atk;
    s.st.ace += r.me.ace;
    s.st.blk += r.me.blk;
    s.st.dig += r.me.dig;
    s.st.sec += r.sec;
    s.st.rally = Math.max(s.st.rally, r.longest);
    const lvl = stars(p.o.foe.id);
    const medals = (r.won ? 8 + lvl * 3 : 3 + lvl) + r.me.ace + r.me.blk;
    const coins = (r.won ? 10 + lvl * 2 : 4) + Math.min(6, r.me.pts);
    s.medals += medals;
    const season = ctx.kind === 'season';
    if (season) {
      // placar que vai para a tabela: o do último set
      recordSeason(s, r.won ? Math.max(...r.score) : Math.min(...r.score), r.won ? Math.min(...r.score) : Math.max(...r.score));
    }
    save();
    addCoins(coins);
    // o ranking premia ponto, capricho, vitória e o nível escolhido
    const score = Math.round((r.me.pts * 10 + r.me.ace * 5 + r.me.blk * 5 + r.me.perf * 2 + (r.won ? 50 : 0)) * [1, 1.5, 2][s.diff]);
    void submitRank(score, r.sec);
    reportRun({ game: 'volei', score, coins, durationSec: r.sec, won: r.won, stats: { pontos: r.me.pts, aces: r.me.ace, bloqueios: r.me.blk, rali: r.longest } });
    panel(resultHtml(r, p.o, medals, coins, season), {
      again: () => void startMatch(ctx),
      next: () => (season ? seasonBoard() : menu()),
      menu,
    });
    setBack(() => (season ? seasonBoard() : menu()));
  }
  /** depois do jogo de temporada: tabela; na 5ª rodada, sobe/campeão */
  function seasonBoard(): void {
    const s = sv!;
    if (s.round < ROUNDS) {
      panel(`<h2>${ic('table', 32)}${esc(divName(s.div))}</h2>${boardHtml(s, smSlotName('volei', slot) ?? t('volei.slot', 'Time {n}', { n: slot + 1 }))}<div class="vb-row"><button class="vb-b g" data-a="ok">${ic('check', 24)}${esc(t('volei.ok', 'Certo!'))}</button></div>`, { ok: () => void openHouse() });
      setBack(() => void openHouse());
      return;
    }
    const table = boardHtml(s, smSlotName('volei', slot) ?? t('volei.slot', 'Time {n}', { n: slot + 1 }));
    const div = s.div;
    const e = closeSeason(s);
    save();
    if (e.end !== 'again') {
      sfx.play('volei.win');
      for (const x of [-3, 0, 3]) play?.view.confetti(x, 4, 40);
    }
    panel(seasonEndHtml(div, e, table), { ok: () => void openHouse() });
    setBack(() => void openHouse());
  }
  function drillEnd(n: number, pts: number, got: number): void {
    play!.setPaused(true);
    panel(
      `<h2>${ic('target', 32)}${esc(t('volei.t.done', 'Treino completo!'))}</h2><div class="vb-row">${[1, 2, 3].map((i) => `<span style="opacity:${i <= n ? 1 : 0.22}">${ic('star', 62)}</span>`).join('')}</div>
      <div class="vb-stats"><div class="vb-stat">${ic('target', 24)}${pts}</div><div class="vb-stat">${ic('medal', 24)}+${got}</div></div>
      <div class="vb-row"><button class="vb-b" data-a="menu">${ic('house', 24)}${esc(t('volei.back', 'Voltar'))}</button><button class="vb-b g" data-a="again">${ic('replay', 24)}${esc(t('volei.again', 'De novo'))}</button></div>`,
      { again: () => void startMatch(ctx), menu: () => void openHouse() },
    );
    setBack(() => void openHouse());
  }

  /* ------------------------------ pausa ------------------------------ */
  function pause(): void {
    const host = play ? play.hud : house?.hud;
    if (!host) return;
    if (host.overlay || (play && play.over)) return;
    play?.view.stopReplay();
    play?.setPaused(true);
    house?.setPaused(true);
    const d = host.panel(`<h2>${ic('pause', 32)}${esc(t('volei.paused', 'Pausa'))}</h2>
      <div class="vb-row"><button class="vb-b g" data-a="go">${ic('check', 24)}${esc(t('volei.resume', 'Continuar'))}</button>
      ${play ? `<button class="vb-b" data-a="cam">${ic('cam', 24)}${esc(t('volei.cam', 'Câmera'))}</button>` : ''}
      <button class="vb-b" data-a="menu">${ic('house', 24)}${esc(t('volei.menu', 'Menu'))}</button>
      <button class="vb-b o" data-a="exit">${ic('close', 24)}${esc(t('volei.saveExit', 'Salvar e sair'))}</button></div>`);
    const go = () => {
      host.closePanel();
      play?.setPaused(false);
      house?.setPaused(false);
      setBack(play ? pause : () => !house?.back() && pause());
    };
    const on = (a: string, f: () => void) => d.querySelector(`[data-a=${a}]`)?.addEventListener('click', () => (sfx.play('volei.click'), f()));
    on('go', go);
    on('cam', () => (go(), play?.cycleCam()));
    on('menu', () => (save(), menu()));
    on('exit', quit);
    setBack(go);
  }

  if (location.search.includes('debug'))
    (window as unknown as Record<string, unknown>).__volei = {
      play: () => play,
      house: () => house,
      train: () => train,
      save: () => sv ?? ensure(),
      quick: (q: Partial<VSave['q']> = {}, helpers = 0) => {
        const s = ensure();
        Object.assign(s.q, q);
        setAjudantes('volei', helpers);
        return startMatch({ kind: 'quick' });
      },
      season: () => (ensure(), startMatch({ kind: 'season' })),
      drill: (id: DrillId) => (ensure(), startMatch({ kind: 'drill', id })),
      openHouse: () => (ensure(), openHouse()),
      menu,
      intro: replayIntro,
      ballCanvas,
    };
  menu();
  return {
    destroy() {
      dead = true;
      save();
      clear();
      setBack(null);
      resetNotifyTop();
      el.remove();
      audio.applySettings();
    },
    pause() {
      if ((play && !play.paused) || (house && !house.paused)) pause();
    },
    resume() {
      /* continua pela tela de pausa */
    },
    inMatch: () => !!play || !!house,
  };
}
