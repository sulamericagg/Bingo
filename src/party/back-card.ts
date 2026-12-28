/**
 * "VOLTAR PARA A PARTIDA" no hub (docs/ONLINE.md): cartão grande se caí (app fechou, bateria), chip pequeno se saí pelo botão.
 * Só aparece se ainda dá para voltar (server/match.ts guarda lugar e coisas por ~10 min).
 */
import { audio } from '../core/audio';
import { pushBack } from '../core/back';
import { bus } from '../core/events';
import { tap } from '../core/haptics';
import { hubIdle } from '../hub/hub';
import { listGames } from '../hub/registry';
import { t } from '../i18n';
import { icon } from '../ui/icons';
import { bloopFace, myFace } from './face';
import { forgetRejoin, goBack, peekRejoin, readRejoin } from './rejoin';
import './online.css';

let el: HTMLElement | null = null;
let pop: (() => void) | null = null;
let seq = 0;

function close(): void {
  pop?.();
  pop = null;
  el?.remove();
  el = null;
}

async function check(tries = 0): Promise<void> {
  const my = ++seq;
  const r = readRejoin();
  if (!r) return close();
  if (!hubIdle()) {
    if (tries < 40) window.setTimeout(() => my === seq && void check(tries + 1), 1500);
    return;
  }
  // acabei de sair: dá um tempo para o servidor perceber
  if (r.left && Date.now() - r.at < 1200) await new Promise((k) => setTimeout(k, 1200));
  const info = await peekRejoin(r);
  const def = listGames().find((g) => g.id === r.game);
  if (my !== seq || !hubIdle()) return;
  if (!info || !def) return close();
  close();
  const small = !!r.left;
  el = document.createElement('div');
  el.className = 'on-back' + (small ? ' small' : '');
  el.innerHTML = `<div class="on-bcard"><span class="on-bfaces"></span><b></b><small></small>
    <button class="on-go">${icon('play', { size: 28 })}<span></span></button><button class="on-no" aria-label="${t('on.noBack', 'Agora não')}">${icon('close', { size: 20 })}</button></div>`;
  const q = (s: string) => el!.querySelector(s) as HTMLElement;
  const faces = q('.on-bfaces');
  for (const p of info.players.slice(0, 3)) faces.appendChild(bloopFace(p.skin, null, small ? 34 : 76));
  if (!info.players.length) faces.appendChild(myFace(small ? 34 : 76));
  q('b').textContent = def.name;
  q('small').textContent = info.players.length ? t('on.stillThere', '{n} continua lá!', { n: info.players[0].name }) : t('on.saved', 'Suas coisas estão guardadas');
  q('.on-go span').textContent = small ? t('on.back', 'Voltar') : t('on.backTo', 'Voltar para a partida');
  q('.on-go').onclick = () => {
    audio.unlock();
    audio.click();
    tap('medium');
    close();
    void goBack(r);
  };
  const no = () => {
    audio.click();
    forgetRejoin();
    close();
  };
  q('.on-no').onclick = no;
  document.body.appendChild(el);
  if (!small) pop = pushBack(no);
  else window.setTimeout(() => my === seq && close(), 25_000);
}

export function startBackCard(): void {
  bus.on('host-open', () => (seq++, close()));
  bus.on('rejoin', (r) => (r ? void check() : close()));
  window.setTimeout(() => void check(), 1200);
}
