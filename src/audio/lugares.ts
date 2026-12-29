/* ============================================================
 *  BLOOP AUDIO — ONDE a música pode tocar (regra única do app).
 *
 *  Ordem do dono: música só na tela de início, na sala de espera e na abertura, cada jogo com a sua.
 *  Jogando: só efeito e ruído de fundo. Quem decide é este arquivo, olhando a TELA — nenhum jogo precisa
 *  avisar que começou, e nenhum jogo consegue tocar música no meio da partida sem querer:
 *   - tela da lista abaixo aparecendo  → a música do jogo aberto toca (entra em ~1 s);
 *   - nenhuma delas na tela            → a música sai em ~1 s e o maestro para de escrever notas;
 *   - rádio do veículo ligado          → a música cala na hora, em qualquer tela (src/audio/radio.ts).
 *  A trava fica no barramento de Música: vale também para jogo com trilha própria (Jangada, Monta & Leva).
 *
 *  Tela nova que deve ter música (uma sala de espera, uma loja): ponha data-musica="sala" no elemento.
 *  Exceção: a Banda é jogo de música e toca as canções por fora deste barramento.
 * ============================================================ */
import { bus } from '../core/events';
import { engine } from './engine';
import { music } from './music';

export type Lugar = 'abertura' | 'sala' | 'menu';

const LUGARES: [Lugar, string][] = [
  // vinheta do hub, aberturas 3D e 2D, a do Garimpo, a do aplicativo e o "carregando" que vem logo depois
  ['abertura', '.i3-root, .cine-root:not(.out), .i2-root:not(.out), .gbi-root:not(.out), .bo-intro, .gh-loading, [data-musica="abertura"]'],
  // "todos prontos?", sala do grupo, corrida, duelo, Garimpo, Voo, Jangada, Noites, Cava & Fala, Banda
  ['sala', '.on-start, .pl-lobby, .rc-lobby:not(.hidden), .dl-scr, .gb-lobbyscr, .vr-wait, .voo-scr.vr, .jg-menu, .nc-menu, .cf-menu, .bb-s-lobby, [data-musica="sala"]'],
  // menu do aplicativo, tela de início dos jogos, garagem do Rally, mesa do Voo e a casa do Vôlei (menu com botões)
  ['menu', '#menu.on, .sm-root, .rl-garage.on, .voo-desk, .vb-hub, [data-musica="menu"]'],
];
/** jogo ou filme aberto POR CIMA do menu do aplicativo: aqui também não há música */
const MUDO = '.h3, .mg-root, .tv-root, [data-musica="nao"]';

const shown = (q: string): boolean => {
  for (const el of document.querySelectorAll(q)) if (el.getClientRects().length) return true;
  return false;
};

/** em que tela de música estamos agora (null = jogando) */
export function lugarAgora(): Lugar | null {
  if (shown(LUGARES[0][1])) return 'abertura';
  if (shown(LUGARES[1][1])) return 'sala';
  if (shown(LUGARES[2][1]) && !shown(MUDO)) return 'menu';
  return null;
}

let radio = 0;
let away = 0;
let last: Lugar | null = 'abertura';

/** rádio ligado: a música do app cala na hora; desligado: volta se a tela for de música */
export function calarPorRadio(on: boolean): void {
  radio = Math.max(0, radio + (on ? 1 : -1));
  olhar(true);
}
function olhar(now = false): void {
  if (document.hidden) return;
  const l = lugarAgora();
  last = l;
  // entre uma tela e outra há um instante sem nenhuma: só conta como "jogando" na segunda olhada
  away = l ? 0 : away + 1;
  const open = !radio && (!!l || (away < 2 && !now && !music.held));
  if (open === !music.held) return;
  music.hold(!open, radio ? 0.25 : 1);
  engine.musicOpen(open, radio ? 0.25 : 1);
}

/** para os testes e a página de audição */
export const musicaAgora = (): { lugar: Lugar | null; radio: boolean; tocando: boolean; tema: string | null } => ({ lugar: last, radio: radio > 0, tocando: !music.held, tema: music.theme });

export function vigiarLugares(): void {
  window.setInterval(olhar, 200);
  if (location.search.includes('debug')) (window as unknown as { __musica: unknown }).__musica = () => ({ ...musicaAgora(), quem: LUGARES.flatMap(([, q]) => q.split(', ')).filter(shown).join(' '), porta: engine.musicLevel, rms: engine.musicRms(), audio: engine.running });
  for (const ev of ['host-open', 'host-close', 'hub-show']) bus.on(ev, () => olhar());
}
