/* ============================================================
 *  MENU DO APLICATIVO — no lugar de ui/startmenu: mesma porta de entrada (openStartMenu), outra tela.
 *  Fundo com o caminhão do jogo, três transportadoras, Continuar e Ajustes. Só cria o que o Ouro Truck usa;
 *  peça do construtor que não existe aqui (carinhas, servidores, amigos) devolve um elemento solto e não aparece.
 * ============================================================ */
import type { SmPage, SmSlot, SmSlotsOpts, SmSpec, StartMenu } from '../../ui/startmenu';
import { audio } from '../../core/audio';
import { tap } from '../../core/haptics';
import { bus } from '../../core/events';
import { t } from '../../i18n';
import { ajustes } from '../ajustes';
import { remoto } from '../../games/ouro/remoto';
import { abreComboio } from '../comboio';
import { busca, temRede } from '../servidor';
import { esc, janela, svg, type Janela } from '../pecas';
import arte from '../arte/menu.webp';
import logo from '../arte/logo.webp';
import './menu.css';

/* nomes das transportadoras */
const NOMES = 'ouro-nomes';
const MAX = 18;
const lerNomes = (): Record<string, string> => {
  try {
    const o = JSON.parse(localStorage.getItem(NOMES) ?? '{}');
    return o && typeof o === 'object' ? o : {};
  } catch {
    return {};
  }
};
export function smSlotName(_game: string, i: number | string): string | null {
  const v = lerNomes()[i];
  return typeof v === 'string' && v ? v : null;
}
function dar(i: number, nome: string | null): void {
  const o = lerNomes();
  const v = [...(nome ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim()].slice(0, MAX).join('').trim();
  if (v) o[i] = v;
  else delete o[i];
  try {
    localStorage.setItem(NOMES, JSON.stringify(o));
  } catch {
    /* sem espaço */
  }
}
function quando(ms?: number): string {
  if (!ms) return '';
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  const n = Math.max(0, Math.ceil((d.getTime() - ms) / 86400000));
  return n <= 0 ? t('sm.today', 'Hoje') : n === 1 ? t('sm.yesterday', 'Ontem') : t('sm.daysAgo', '{n} dias', { n });
}
const toque = () => (audio.unlock(), audio.click(), tap());

export function openStartMenu(parent: HTMLElement, spec: SmSpec): StartMenu {
  const el = document.createElement('div');
  // sm-root: o som e o teclado reconhecem a tela de início por esta classe
  el.className = 'sm-root oa-menu';
  el.innerHTML = `<div class="oa-foto"><img alt="" src="${arte}" draggable="false"></div><div class="oa-sombra"></div>
    <div class="oa-lado"><h1 class="oa-marca"><img src="${logo}" alt="Ouro Truck" draggable="false"></h1><div class="oa-corpo"></div></div>
    <button class="oa-ib oa-engr" data-touch-ignore>${svg('engrenagem')}</button>`;
  parent.appendChild(el);
  const corpo = el.querySelector<HTMLElement>('.oa-corpo')!;
  const engr = el.querySelector<HTMLButtonElement>('.oa-engr')!;
  let aberta: Janela | null = null;
  const abrir = (j: Janela) => {
    aberta = j;
    j.fim = () => aberta === j && (aberta = null);
  };
  engr.addEventListener('click', () => (toque(), abrir(ajustes(el))));

  const renomear = (i: number, padrao: string) => {
    const j = janela(el, t('sm.rename.q', 'Qual o nome?'), `<input class="oa-campo" maxlength="${MAX}" autocomplete="off" spellcheck="false" enterkeyhint="done"><div class="oa-bts"><button class="oa-bt" data-ok>${esc(t('sm.done', 'Pronto'))}</button></div>`);
    abrir(j);
    const inp = j.el.querySelector('input')!;
    inp.value = smSlotName('', i) ?? '';
    inp.placeholder = padrao;
    const ok = () => (toque(), dar(i, inp.value), j.fechar(), desenha());
    j.el.querySelector('[data-ok]')!.addEventListener('click', ok);
    inp.addEventListener('keydown', (e) => (e.stopPropagation(), e.key === 'Enter' && ok()));
    inp.focus();
  };
  const apagar = (i: number, nome: string, faz: (i: number) => void) => {
    const j = janela(el, t('sm.delete.q', 'Apagar {n}?', { n: nome }), `<div class="oa-bts"><button class="oa-bt frio" data-nao>${esc(t('sm.no', 'Não'))}</button><button class="oa-bt mau" data-ok>${esc(t('sm.delete', 'Apagar'))}</button></div>`);
    abrir(j);
    j.el.querySelector('[data-nao]')!.addEventListener('click', () => (toque(), j.fechar()));
    j.el.querySelector('[data-ok]')!.addEventListener('click', () => (toque(), dar(i, null), j.fechar(), faz(i)));
  };
  const linha = (s: SmSlot, i: number, o: SmSlotsOpts): HTMLElement => {
    const sel = o.sel === i;
    const padrao = s.name ?? t('ouro.slot', 'Transportadora {n}', { n: i + 1 });
    const nome = s.empty ? t('otapp.new', 'Nova transportadora') : (smSlotName('', i) ?? padrao);
    const b = document.createElement('div');
    b.className = `sm-slot oa-vaga${s.empty ? ' vazia' : ''}${sel ? ' sel' : ''}`;
    b.setAttribute('role', 'button');
    b.tabIndex = 0;
    b.innerHTML = `<i>${s.empty ? svg('mais') : s.icon}</i><span><b>${esc(nome)}</b>${s.empty ? '' : `<small>${s.progressIcon ?? ''}${esc(s.progress ?? '')}<u>${esc(quando(s.last))}</u></small>`}</span>`;
    const lado = (ic: 'lapis' | 'lixo', rot: string, f: () => void) => {
      const q = document.createElement('button');
      q.className = 'oa-mini';
      q.setAttribute('aria-label', rot);
      q.innerHTML = svg(ic);
      q.addEventListener('click', (e) => (e.stopPropagation(), toque(), f()));
      b.appendChild(q);
    };
    if (sel && !s.empty) {
      if (o.rename !== false) lado('lapis', t('sm.rename', 'Mudar o nome'), () => renomear(i, padrao));
      if (o.onDelete) lado('lixo', t('sm.delete', 'Apagar'), () => apagar(i, nome, o.onDelete!));
    }
    const faz = () => {
      toque();
      if (sel || !o.onSelect) o.onOpen?.(i);
      else o.onSelect(i);
    };
    b.addEventListener('click', faz);
    b.addEventListener('keydown', (e) => e.target === b && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), faz()));
    return b;
  };
  let temVaga = false;
  /** jogar e, ao lado, o comboio */
  const pe = document.createElement('div');
  pe.className = 'oa-linha';
  const velho = () => __OURO_CODIGO__ < remoto().minimo;
  const nada = () => document.createElement('div');
  const botao = () => document.createElement('button');
  const page: SmPage = {
    get menu() {
      return api;
    },
    refresh: () => desenha(),
    label: () => {},
    cards: nada,
    slots(vagas, o = {}) {
      const box = document.createElement('div');
      box.className = 'oa-vagas';
      temVaga = o.sel !== undefined && !!vagas[o.sel] && !vagas[o.sel].empty;
      vagas.forEach((s, i) => (s.empty && dar(i, null), box.appendChild(linha(s, i, o))));
      corpo.appendChild(box);
      return box;
    },
    faces: nada,
    play(o) {
      const b = botao();
      b.className = 'sm-play oa-ir';
      b.innerHTML = `${svg('ir')}<span><b>${esc(o.label ?? t('ouro.play', 'Jogar'))}</b>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span>`;
      b.addEventListener('click', () => (toque(), o.onTap()));
      pe.prepend(b);
      corpo.appendChild(pe);
      return b;
    },
    friends() {
      const b = botao();
      // só existe com o servidor no ar e uma transportadora escolhida
      if (!temRede() || !temVaga || velho()) return b;
      b.className = 'oa-turma';
      b.textContent = t('otapp.convoy', 'Comboio');
      b.addEventListener('click', () => (toque(), abrir(abreComboio(el))));
      pe.appendChild(b);
      return b;
    },
    servers: botao,
    toggle: nada,
    link: botao,
    hint: nada,
    custom: nada,
  };
  /** pedido para atualizar, ou o recado do dono (cada um aparece até fechar o aplicativo) */
  function recado(): void {
    const txt = velho() ? t('otapp.old', 'Tem versão nova na loja. Atualize para continuar jogando com os amigos.') : remoto().aviso.texto;
    if (!txt) return;
    const p = document.createElement('p');
    p.className = 'oa-aviso';
    p.textContent = txt;
    corpo.appendChild(p);
  }
  function desenha(): void {
    corpo.textContent = '';
    engr.setAttribute('aria-label', t('sm.settings', 'Ajustes'));
    pe.textContent = '';
    recado();
    spec.build(page);
  }
  const offs = [bus.on('lang', () => desenha()), bus.on('ouro-rede', () => aberta || desenha())];
  if (!temRede()) void busca();
  const api: StartMenu = {
    el,
    refresh: desenha,
    push: () => {},
    pop: () => {},
    back: () => (aberta ? aberta.fechar() : spec.onBack?.()),
    depth: () => (aberta ? 1 : 0),
    openSheet: () => {},
    closeSheet: () => {},
    confirm: () => Promise.resolve(true),
    setChips: () => {},
    setTitle: () => {},
    destroy: () => (offs.forEach((f) => f()), el.remove()),
  };
  desenha();
  return api;
}
