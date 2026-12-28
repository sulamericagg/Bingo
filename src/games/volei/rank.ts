/* VÔLEI BLOOP — ranking do jogo (o mesmo servidor do ranking geral, com `game=volei`). Sem rede: fica quieto e tenta na próxima. */
import type { LbResponse, LbScope } from '../../../shared/leaderboard';
import { isoWeek } from '../../../shared/leaderboard';
import { ONLINE } from '../../config';
import { save } from '../../core/storage';
import { t } from '../../i18n';
import { apiBase, displayName, ensurePlayer } from '../../services/leaderboard';
import { esc } from './hud';
import { ic } from './icons';

const KEY = 'bo-volei-lb';
interface Local {
  all: number;
  week: number;
  wk: string;
  /** melhor envio que ainda não chegou no servidor */
  p?: { s: number; d: number };
}
function local(): Local {
  let v: Local | null = null;
  try {
    v = JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch {
    /* */
  }
  const wk = isoWeek();
  if (!v || typeof v.all !== 'number') v = { all: 0, week: 0, wk };
  if (v.wk !== wk) (v.week = 0), (v.wk = wk);
  return v;
}
function put(v: Local): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    /* */
  }
}
async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const c = new AbortController();
  const tm = setTimeout(() => c.abort(), ONLINE.timeoutMs);
  try {
    const r = await fetch(`${apiBase()}/api${path}`, { ...init, signal: c.signal });
    if (!r.ok) throw Object.assign(new Error(String(r.status)), { status: r.status });
    return (await r.json()) as T;
  } finally {
    clearTimeout(tm);
  }
}
/** manda só quando melhora o recorde (geral ou da semana) */
export async function submitRank(score: number, sec: number): Promise<void> {
  const v = local();
  if (v.p && v.p.s > score) (score = v.p.s), (sec = v.p.d);
  if (score <= 0 || (score <= v.all && score <= v.week)) return;
  try {
    const me = await ensurePlayer();
    if (!me.id) return;
    await req('/score', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: me.id, name: me.name || displayName(), score, skin: save.skin, duration: Math.round(sec * 1000), game: 'volei' }) });
    v.all = Math.max(v.all, score);
    v.week = Math.max(v.week, score);
    delete v.p;
  } catch (e) {
    const st = (e as { status?: number }).status ?? 0;
    if (st < 400 || st >= 500) v.p = { s: score, d: sec };
  }
  put(v);
}
/** desenha o placar dentro de `el` (semana ou de sempre) */
export function mountRank(el: HTMLElement): void {
  let sc: LbScope = 'week';
  const draw = async () => {
    const my = sc;
    el.innerHTML = `<div class="vb-row"><button class="vb-b ${sc === 'week' ? 'y' : ''}" data-s="week">${esc(t('volei.rk.week', 'Semana'))}</button><button class="vb-b ${sc === 'all' ? 'y' : ''}" data-s="all">${esc(t('volei.rk.all', 'De sempre'))}</button></div><div data-l style="min-height:120px;width:100%;font-weight:800;text-align:center">…</div>`;
    el.querySelectorAll<HTMLElement>('[data-s]').forEach((b) =>
      b.addEventListener('click', () => {
        sc = b.dataset.s as LbScope;
        void draw();
      }),
    );
    let r: LbResponse | null = null;
    try {
      const me = await ensurePlayer(600);
      r = await req<LbResponse>(`/leaderboard?scope=${sc}&game=volei${me.id ? `&me=${encodeURIComponent(me.id)}` : ''}`);
    } catch {
      /* sem rede */
    }
    const box = el.querySelector('[data-l]');
    if (!box || my !== sc) return;
    if (!r) return void (box.textContent = t('volei.rk.off', 'Sem internet agora. Tente mais tarde!'));
    if (!r.entries.length) return void (box.textContent = t('volei.rk.empty', 'Ninguém ainda. Seja o primeiro!'));
    const row = (n: number, name: string, s: number, me = false) => `<tr class="${me ? 'me' : ''}"><td>${n}</td><td class="n">${esc(name)}</td><td>${ic('star', 16)} ${s}</td></tr>`;
    const top = r.entries.slice(0, 20);
    box.innerHTML = `<table class="vb-tb">${top.map((x) => row(x.rank, x.name, x.score, x.me)).join('')}${r.me && r.me.rank > top.length ? row(r.me.rank, r.me.name, r.me.score, true) : ''}</table>`;
  };
  void draw();
}
