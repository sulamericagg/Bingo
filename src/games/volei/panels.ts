/* VÔLEI BLOOP — painéis (HTML + ligações): resultado, tabela, fim de temporada, armário, treino de força. */
import { sfx } from '../../audio';
import { t } from '../../i18n';
import { shirtPattern } from './athlete';
import { BALLS, ballCanvas, DIVS, divName, TEAMS, teamById, UNIFORMS } from './data';
import { esc } from './hud';
import { ic } from './icons';
import type { PlayResult, PlaySetup } from './play';
import { ME, type Skill, skillPrice, standings, type SeasonEnd, type VSave } from './save';

const chip = (i: string, v: string | number, l = '') => `<div class="vb-stat">${ic(i, 26)}${v}${l ? ` <small>${esc(l)}</small>` : ''}</div>`;
export function resultHtml(r: PlayResult, o: PlaySetup, medals: number, coins: number, season: boolean): string {
  const S = o.sets > 1 ? r.sets : r.score;
  return `<h2>${ic(r.won ? 'trophy' : 'ball', 36)}${esc(r.won ? t('volei.win', 'Vitória!') : t('volei.r.lost', 'Quase! Bom jogo!'))}</h2>
    <div class="vb-res"><div>${S[0]}<span>${esc(o.helpers ? t('volei.myTeam', 'Meu time') : t('volei.you', 'Você'))}</span></div>×<div>${S[1]}<span>${esc(o.foe.name)}</span></div></div>
    <div class="vb-stats">${chip('spike', r.me.pts, t('volei.st.pts', 'pontos'))}${chip('over', r.me.ace, t('volei.st.ace', 'aces'))}${chip('block', r.me.blk, t('volei.st.blk', 'bloqueios'))}${chip('star', r.me.perf, t('volei.st.perf', 'perfeitos'))}${chip('ball', r.longest, t('volei.st.rally', 'maior rali'))}</div>
    <div class="vb-stats">${chip('medal', '+' + medals)}<div class="vb-stat">${ic('star', 26)}+${coins}</div></div>
    <div class="vb-row">${season ? '' : `<button class="vb-b" data-a="menu">${ic('house', 24)}${esc(t('volei.menu', 'Menu'))}</button><button class="vb-b y" data-a="again">${ic('replay', 24)}${esc(t('volei.again', 'De novo'))}</button>`}
    ${season ? `<button class="vb-b g" data-a="next">${ic('table', 24)}${esc(t('volei.table', 'Ver a tabela'))}</button>` : ''}</div>`;
}
export function boardHtml(s: VSave, myName: string): string {
  const L = standings(s);
  const rows = L.map((x, i) => {
    const me = x.id === ME;
    const tm = me ? null : teamById(x.id);
    const col = tm ? (tm.uni.a === '#ffffff' ? tm.uni.b : tm.uni.a) : '#ffd34a';
    return `<tr class="${me ? 'me' : ''} ${i < (s.div < 5 ? 2 : 1) ? 'up' : ''}"><td>${i + 1}</td><td class="n"><i style="background:${col}"></i>${esc(me ? myName : tm!.name)}</td><td>${x.r.w}</td><td>${x.r.l}</td><td>${x.r.pf - x.r.pa > 0 ? '+' : ''}${x.r.pf - x.r.pa}</td></tr>`;
  }).join('');
  return `<table class="vb-tb"><tr><th>#</th><th></th><th>${esc(t('volei.tb.w', 'Vitórias'))}</th><th>${esc(t('volei.tb.l', 'Derrotas'))}</th><th>${esc(t('volei.tb.d', 'Saldo'))}</th></tr>${rows}</table>`;
}
export function seasonEndHtml(div: number, e: { place: number; end: SeasonEnd; medals: number }, table: string): string {
  const head = e.end === 'world' ? t('volei.e.world', 'CAMPEÃO DO MUNDO!') : e.end === 'champ' ? t('volei.e.champ', 'Campeão: {d}!', { d: divName(div) }) : e.end === 'up' ? t('volei.e.up', 'Subiu de divisão!') : t('volei.e.again', '{n}º lugar', { n: e.place });
  const sub = e.end === 'world' ? t('volei.e.world2', 'Defenda o título na próxima temporada!') : e.end === 'again' ? t('volei.e.again2', 'Treine e tente de novo: os 2 primeiros sobem!') : t('volei.e.up2', 'Próxima parada: {d}!', { d: divName(div + 1) });
  return `<h2>${ic(e.end === 'again' ? 'medal' : 'trophy', 44)}${esc(head)}</h2><div style="font-weight:800">${esc(sub)}</div>${table}<div class="vb-stats">${chip('medal', '+' + e.medals)}</div>
    <div class="vb-row"><button class="vb-b g" data-a="ok">${ic('check', 24)}${esc(t('volei.ok', 'Certo!'))}</button></div>`;
}
/** quadro tático: próximo jogo + tabela + caminho das divisões */
export function nextHtml(s: VSave, myName: string, foe: string, venue: string, n: number, to: number, sets: number): string {
  const path = DIVS.map((d, i) => `<span class="vb-stat" style="background:${i === s.div ? d.color : '#fff'};opacity:${i <= s.best ? 1 : 0.45}">${i < s.div || s.trophies[i] ? ic('trophy', 20) : i > s.best ? ic('lock', 18) : ''}${esc(divName(i))}</span>`).join('');
  return `<h2>${ic('table', 32)}${esc(t('volei.round', 'Rodada {n}', { n: s.round + 1 }))}</h2><div class="vb-stats">${path}</div>
    <div class="vb-row" style="font-weight:800;font-size:18px">${esc(myName)} × ${esc(foe)}</div><div style="font-weight:700">${n}×${n} · ${ic('map', 20)} ${esc(venue)} · ${esc(t('volei.to', 'até {n}', { n: to }))}${sets > 1 ? ` · ${sets} sets` : ''}</div>
    ${boardHtml(s, myName)}
    <div class="vb-row"><button class="vb-b" data-a="close">${ic('house', 24)}${esc(t('volei.back', 'Voltar'))}</button><button class="vb-b g" data-a="play">${ic('ball', 26)}${esc(t('volei.goPlay', 'Entrar em quadra!'))}</button></div>`;
}

const cv = (w = 132, h = 132) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
/** camisa em 68×70 (contorno próprio: o estampado usa o caminho do canvas) */
export function paintShirt(x: CanvasRenderingContext2D, u: { a: string; b: string; pat: (typeof UNIFORMS)[number]['pat'] }): void {
  const P = new Path2D('M22 4L2 16l8 16 8-4v40h32V28l8 4 8-16L46 4Q34 14 22 4z');
  x.save();
  x.clip(P);
  shirtPattern(x, u, 68, 70);
  x.restore();
  x.lineJoin = 'round';
  x.strokeStyle = '#2a1650';
  x.lineWidth = 3;
  x.stroke(P);
}
export function drawShirt(c: HTMLCanvasElement, u: (typeof UNIFORMS)[number], num: number): void {
  const x = c.getContext('2d')!;
  const S = c.width / 72;
  x.setTransform(S, 0, 0, S, S * 2, 0);
  paintShirt(x, u);
  x.font = '900 25px "Lilita One",system-ui,sans-serif';
  x.textAlign = 'center';
  x.lineWidth = 6;
  x.strokeText(String(num), 34, 50);
  x.fillStyle = '#fff';
  x.fillText(String(num), 34, 50);
}
function drawBall(c: HTMLCanvasElement, b: (typeof BALLS)[number]): void {
  const x = c.getContext('2d')!;
  const t2 = ballCanvas(b, 128);
  const R = c.width * 0.43;
  const o = c.width / 2;
  const d = t2.getContext('2d')!.getImageData(0, 0, 256, 128).data;
  const im = x.createImageData(c.width, c.height);
  // esfera de verdade: cada ponto lê a textura pela normal
  for (let j = 0; j < c.height; j++)
    for (let i = 0; i < c.width; i++) {
      const nx = (i - o) / R;
      const ny = (j - o) / R;
      const r2 = nx * nx + ny * ny;
      if (r2 > 1) continue;
      const nz = Math.sqrt(1 - r2);
      const ty = ny * 0.92 + nz * 0.38;
      const tz = nz * 0.92 - ny * 0.38;
      const u = Math.floor((((Math.atan2(nx, tz) / (Math.PI * 2) + 0.28) % 1) + 1) * 256) % 256;
      const w = Math.min(127, Math.floor((Math.acos(Math.max(-1, Math.min(1, -ty))) / Math.PI) * 128));
      const k = (w * 256 + u) * 4;
      const l = Math.min(1.12, 0.62 + Math.max(0, -nx * 0.35 - ny * 0.6 + nz * 0.65) * 0.6);
      const q = (j * c.width + i) * 4;
      im.data[q] = Math.min(255, d[k] * l);
      im.data[q + 1] = Math.min(255, d[k + 1] * l);
      im.data[q + 2] = Math.min(255, d[k + 2] * l);
      im.data[q + 3] = 255;
    }
  x.putImageData(im, 0, 0);
  x.lineWidth = c.width * 0.045;
  x.strokeStyle = '#2a1650';
  x.beginPath();
  x.arc(o, o, R, 0, 7);
  x.stroke();
}
type Host = { panel(html: string): HTMLDivElement };
const medals = (s: VSave) => `<div class="vb-stat">${ic('medal', 26)}<b data-m>${s.medals}</b></div>`;
/** armário: uniformes e número · bolas */
export function openLocker(h: Host, s: VSave, kind: 'uni' | 'ball', done: () => void, change: () => void): void {
  const title = kind === 'uni' ? t('volei.lk.uni', 'Uniforme') : t('volei.lk.ball', 'Bolas');
  const d = h.panel(`<h2>${ic(kind === 'uni' ? 'shirt' : 'ball', 32)}${esc(title)} ${medals(s)}</h2>
    ${kind === 'uni' ? `<div class="vb-row"><button class="vb-b" data-n="-1">−</button><div class="vb-stat" style="font-size:24px;min-width:64px;justify-content:center"><b data-num>${s.num}</b></div><button class="vb-b" data-n="1">+</button></div>` : ''}
    <div class="vb-grid"></div><div class="vb-row"><button class="vb-b g" data-a="close">${ic('check', 24)}${esc(t('volei.ok', 'Certo!'))}</button></div>`);
  const grid = d.querySelector('.vb-grid')!;
  const draw = () => {
    grid.innerHTML = '';
    (d.querySelector('[data-m]') as HTMLElement).textContent = String(s.medals);
    for (const it of kind === 'uni' ? UNIFORMS : BALLS) {
      const own = (kind === 'uni' ? s.unis : s.balls).includes(it.id);
      const sel = (kind === 'uni' ? s.uni : s.ball) === it.id;
      const b = document.createElement('button');
      b.className = `vb-it${sel ? ' sel' : ''}${own ? '' : ' lk'}`;
      const c = cv();
      if (kind === 'uni') drawShirt(c, it as (typeof UNIFORMS)[number], s.num);
      else drawBall(c, it as (typeof BALLS)[number]);
      b.append(c);
      b.insertAdjacentHTML('beforeend', own ? `<em>${sel ? ic('check', 20) : '&nbsp;'}</em>` : `<em>${ic('medal', 18)}${it.price}</em>`);
      b.addEventListener('click', () => {
        if (!own) {
          if (s.medals < it.price) {
            sfx.play('volei.lost');
            b.animate([{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], 200);
            return;
          }
          s.medals -= it.price;
          (kind === 'uni' ? s.unis : s.balls).push(it.id);
          sfx.play('volei.coin');
        }
        if (kind === 'uni') s.uni = it.id;
        else s.ball = it.id;
        sfx.play('volei.wear');
        change();
        draw();
      });
      grid.append(b);
    }
  };
  draw();
  d.querySelectorAll<HTMLElement>('[data-n]').forEach((b) =>
    b.addEventListener('click', () => {
      s.num = (s.num + +b.dataset.n! + 100) % 100;
      (d.querySelector('[data-num]') as HTMLElement).textContent = String(s.num);
      sfx.play('volei.click');
      change();
      draw();
    }),
  );
  d.querySelector('[data-a=close]')!.addEventListener('click', done);
}
/** sala vermelha: treino de força com medalhas */
export function openGym(h: Host, s: VSave, done: () => void, change: () => void): void {
  const d = h.panel(`<h2>${ic('power', 32)}${esc(t('volei.gym', 'Treino de força'))} ${medals(s)}</h2><div class="vb-grid" style="grid-template-columns:repeat(3,1fr);max-width:480px"></div><div class="vb-row"><button class="vb-b g" data-a="close">${ic('check', 24)}${esc(t('volei.ok', 'Certo!'))}</button></div>`);
  const g = d.querySelector('.vb-grid')!;
  const K: [Skill, string, string][] = [['speed', 'speed', t('volei.sk.speed', 'Corrida')], ['jump', 'jump', t('volei.sk.jump', 'Salto')], ['power', 'power', t('volei.sk.power', 'Força')]];
  const draw = () => {
    g.innerHTML = '';
    (d.querySelector('[data-m]') as HTMLElement).textContent = String(s.medals);
    for (const [k, i, l] of K) {
      const lv = s.skill[k];
      const pr = skillPrice(lv);
      const b = document.createElement('button');
      b.className = 'vb-it' + (lv >= 5 ? ' sel' : '');
      b.innerHTML = `${ic(i, 58)}<span>${esc(l)}</span><span style="display:flex;gap:3px">${[0, 1, 2, 3, 4].map((q) => `<i style="width:13px;height:9px;border-radius:4px;border:2px solid #2a1650;background:${q < lv ? '#3ac468' : '#fff'}"></i>`).join('')}</span><em>${lv >= 5 ? ic('star', 20) : `${ic('medal', 18)}${pr}`}</em>`;
      b.addEventListener('click', () => {
        if (lv >= 5) return;
        if (s.medals < pr) {
          sfx.play('volei.lost');
          b.animate([{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], 200);
          return;
        }
        s.medals -= pr;
        s.skill[k]++;
        sfx.play('volei.perfect');
        change();
        draw();
      });
      g.append(b);
    }
  };
  draw();
  d.querySelector('[data-a=close]')!.addEventListener('click', done);
}
export function trophyHtml(s: VSave): string {
  const w = s.st.games ? Math.round((s.st.wins / s.st.games) * 100) : 0;
  return `<h2>${ic('trophy', 34)}${esc(t('volei.shelf', 'Troféus'))}</h2><div class="vb-grid" style="grid-template-columns:repeat(6,1fr)">${DIVS.map((d, i) => `<div class="vb-it" style="cursor:default;background:${s.trophies[i] ? d.color : '#eee'}"><span style="opacity:${s.trophies[i] ? 1 : 0.25}">${ic('trophy', 46)}</span><span>${esc(divName(i))}</span><em>${s.trophies[i] ? '×' + s.trophies[i] : '&nbsp;'}</em></div>`).join('')}</div>
    <div class="vb-stats">${chip('ball', s.st.games, t('volei.st.games', 'jogos'))}${chip('trophy', w + '%', t('volei.st.wins', 'vitórias'))}${chip('spike', s.st.pts, t('volei.st.pts', 'pontos'))}${chip('over', s.st.ace, t('volei.st.ace', 'aces'))}${chip('block', s.st.blk, t('volei.st.blk', 'bloqueios'))}${chip('ball', s.st.rally, t('volei.st.rally', 'maior rali'))}</div>
    <div class="vb-row"><button class="vb-b y" data-a="rank">${ic('table', 24)}${esc(t('volei.rk', 'Ranking'))}</button><button class="vb-b g" data-a="close">${ic('check', 24)}${esc(t('volei.ok', 'Certo!'))}</button></div>`;
}
export const drillHtml = (s: VSave): string => {
  const D: [string, string, string][] = [['serve', 'target', t('volei.t.serve', 'Saque no alvo')], ['recv', 'bump', t('volei.t.recv', 'Recepção')], ['atk', 'spike', t('volei.t.atk', 'Ataque')]];
  return `<h2>${ic('target', 32)}${esc(t('volei.train', 'Treino'))}</h2><div class="vb-grid" style="grid-template-columns:repeat(3,1fr);max-width:520px">${D.map(([id, i, l]) => `<button class="vb-it" data-d="${id}">${ic(i, 64)}<span>${esc(l)}</span><em>${[1, 2, 3].map((k) => `<span style="opacity:${(s.drills[id] ?? 0) >= k ? 1 : 0.2}">${ic('star', 22)}</span>`).join('')}</em></button>`).join('')}</div>
    <div class="vb-row"><button class="vb-b" data-a="close">${ic('house', 24)}${esc(t('volei.back', 'Voltar'))}</button></div>`;
};
export { TEAMS };
