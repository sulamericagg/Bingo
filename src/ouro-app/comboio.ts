/* COMBOIO COM AMIGOS — até 6, por código de 5 letras. "Criar" mostra o código; "Entrar" digita. Sem conversa escrita.
 * A sala, o frete do líder e os caminhões são do jogo (games/ouro/convoy.ts); aqui é a porta e o selo do canto. */
import type { PartySeat } from '../party/contract';
import { audio } from '../core/audio';
import { bus } from '../core/events';
import { t } from '../i18n';
import { esc, janela, type Janela } from './pecas';
import { apelido, daApelido } from './servidor';
import './comboio.css';

/* o alfabeto que o servidor aceita (server/raft.ts): sem I, O, 0 e 1, que se confundem */
const CODE_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_OK = /^[A-HJ-NP-Z2-9]{5}$/;
/** X na frente é dos comboios do mural, onde não há voz nem texto livre (server/ouro-conversa.ts) */
const newCode = (): string => {
  const c = [...crypto.getRandomValues(new Uint8Array(5))].map((b) => CODE_ALPHA[b % 32]).join('');
  return c[0] === 'X' ? newCode() : c;
};

let lugar: PartySeat | null = null;
export const partySeat = (): PartySeat | null => lugar;
export const consumePartySeat = (): void => void (lugar = null);

function vai(code: string, dono: boolean): void {
  lugar = { room: code, host: dono, leader: '', n: 0, fresh: true, direct: !dono, code: () => code };
  bus.emit('ouro-refazer');
}

export function abreComboio(host: HTMLElement): Janela {
  const j = janela(
    host,
    t('ouro.convoy', 'Comboio com amigos'),
    `<label class="oa-rot">${esc(t('otapp.nick', 'Seu apelido'))}<input class="oa-campo" data-nome maxlength="16" autocomplete="off" spellcheck="false" enterkeyhint="done"></label>
    <button class="oa-bt oa-cria" data-cria>${esc(t('otapp.create', 'Criar comboio'))}</button>
    <label class="oa-rot">${esc(t('otapp.code', 'Código do amigo'))}<span class="oa-entra"><input class="oa-campo" data-code maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" inputmode="text" enterkeyhint="go"><button class="oa-bt frio" data-entra disabled>${esc(t('otapp.join', 'Entrar'))}</button></span></label>`,
    'oa-comboio',
  );
  const q = <T extends HTMLElement>(s: string): T => j.el.querySelector<T>(s)!;
  const nome = q<HTMLInputElement>('[data-nome]');
  const code = q<HTMLInputElement>('[data-code]');
  const entra = q<HTMLButtonElement>('[data-entra]');
  nome.value = apelido();
  for (const i of [nome, code]) i.addEventListener('keydown', (e) => (e.stopPropagation(), e.key === 'Enter' && (i === code ? ir() : i.blur())));
  code.addEventListener('input', () => {
    code.value = [...code.value.toUpperCase()].filter((c) => CODE_ALPHA.includes(c)).join('');
    entra.disabled = !CODE_OK.test(code.value);
  });
  const ir = (): void => {
    if (!CODE_OK.test(code.value)) return;
    audio.click();
    daApelido(nome.value);
    vai(code.value, false);
  };
  entra.addEventListener('click', ir);
  q('[data-cria]').addEventListener('click', () => {
    audio.click();
    daApelido(nome.value);
    vai(newCode(), true);
  });
  return j;
}

/* selo do canto: código da sala, quantos estão nela e a demora da rede */
let selo: HTMLElement | null = null;
export function linkState(texto: string): void {
  if (!selo) return;
  selo.classList.toggle('caiu', !!texto);
  selo.querySelector('i')!.textContent = texto;
}
export const stopPlaying = (): void => (selo?.remove(), void (selo = null));
export function reportPlaying(_jogo: string, code: string): void {
  stopPlaying();
  selo = document.createElement('button');
  selo.dataset.touchIgnore = '';
  selo.className = 'oa-selo';
  selo.innerHTML = `<b>${esc(code)}</b><span></span><i></i>`;
  document.getElementById('app')!.appendChild(selo);
}
/** tocar no selo abre a lista de quem está no comboio */
export const noSelo = (f: () => void): void => selo?.addEventListener('click', f);
export function sinal(gente: number, max: number, ms: number): void {
  if (!selo) return;
  selo.querySelector('span')!.textContent = `${gente}/${max}${ms > 0 ? ` · ${ms} ms` : ''}`;
  selo.dataset.q = ms > 400 ? 'ruim' : ms > 180 ? 'meio' : 'bom';
}
