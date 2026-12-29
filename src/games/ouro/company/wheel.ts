/* OURO TRUCK — ganhar dinheiro: roleta grátis uma vez por dia (outra com vídeo) e troca de moedas Bloop. */
import { sfx } from '../../../3d/common/sfx';
import { audio } from '../../../core/audio';
import { success } from '../../../core/haptics';
import { spend } from '../../../core/economy';
import { dayNumber, save } from '../../../core/storage';
import { t } from '../../../i18n';
import { rewardedAvailable, showRewarded } from '../../../services/ads';
import { H3I } from '../../../ui/hud3d';
import { speak } from '../../voo/voice';
import type { Slot } from '../save';
import { COIN, esc, fmt, I, nope, taps, type Desk } from './ui';

const PRIZE = [1000, 4000, 1500, 8000, 1000, 3000, 2000, 20000];
/** chance de cada fatia (em 100): a de 20 mil é rara */
const ODDS = [20, 10, 18, 6, 20, 12, 12, 2];
const COL = ['#e23b3b', '#ffb81e', '#2f8fd8', '#3bb55a', '#e8622a', '#8a55d8', '#1fa8a0', '#ff4f9a'];
/** moedas Bloop → dinheiro da empresa */
const SWAP: [number, number][] = [[50, 2000], [200, 9000], [500, 25000]];
export const wheelReady = (s: Slot): boolean => (s.co.spin ?? 0) !== dayNumber();

export function openWheel(d: Desk): void {
  const s = d.s;
  let busy = false;
  let turn = 0;
  const seg = 360 / PRIZE.length;
  const m = d.modal(
    `<button class="oe-x" data-k="x" aria-label="${esc(t('ouro.close', 'Fechar'))}">${I.close}</button><div class="oe-wl"><div class="oe-disc" style="background:conic-gradient(${COL.map((c, i) => `${c} ${i * seg}deg ${(i + 1) * seg}deg`).join(',')})">${PRIZE.map((p, i) => `<span style="transform:rotate(${(i + 0.5) * seg}deg)"><b>${p >= 1000 ? `${p / 1000}${t('ouro.mil', ' mil')}` : p}</b></span>`).join('')}</div><i class="oe-ptr"></i><button class="oe-spin" data-k="spin"></button></div>
    <div class="oe-swap"><h3>${esc(t('ouro.swap', 'Trocar moedas Bloop'))}</h3>${SWAP.map(([a, b], i) => `<button data-k="swap" data-v="${i}"><span>${H3I.coin}${fmt(a)}</span>${I.arrow}<b>${fmt(b)}${COIN}</b></button>`).join('')}<small></small></div>`,
    'oe-prize',
  );
  const btn = m.el.querySelector<HTMLButtonElement>('.oe-spin')!;
  const disc = m.el.querySelector<HTMLElement>('.oe-disc')!;
  const mark = () => {
    const free = wheelReady(s);
    btn.innerHTML = free ? esc(t('ouro.spin', 'Girar')) : I.video;
    btn.disabled = busy || (!free && !rewardedAvailable());
    m.el.querySelector('small')!.textContent = t('ouro.have', 'Você tem {n}', { n: fmt(save.coins) });
  };
  mark();
  const spin = async () => {
    if (busy) return;
    busy = true;
    const free = wheelReady(s);
    mark();
    if (!free && !(await showRewarded('ouro-roleta'))) {
      busy = false;
      return mark();
    }
    if (free) s.co.spin = dayNumber();
    let r = Math.random() * 100;
    let i = 0;
    while (i < ODDS.length - 1 && (r -= ODDS[i]) > 0) i++;
    // o prêmio já é dele, mesmo se fechar no meio do giro
    s.money += PRIZE[i];
    d.sync();
    turn += 360 * 5 + ((360 - ((i + 0.5) * seg + (turn % 360))) % 360);
    disc.style.transform = `rotate(${turn}deg)`;
    sfx.whoosh();
    setTimeout(() => {
      busy = false;
      audio.cash();
      success();
      d.say(`+${fmt(PRIZE[i])}`);
      speak(t('ouro.wonN', 'Você ganhou {n}!', { n: fmt(PRIZE[i]) }));
      mark();
    }, 3300);
  };
  taps(m.el, (k, v, b) => {
    if (k === 'x') m.close();
    else if (k === 'spin') void spin();
    else if (k === 'swap') {
      const [a, n] = SWAP[Number(v)];
      if (!spend({ coins: a })) return nope(b);
      s.money += n;
      audio.cash();
      d.sync();
      mark();
    }
  });
}
