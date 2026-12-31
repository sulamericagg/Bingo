/* ============================================================
 *  MENU DO APLICATIVO — no lugar de ui/startmenu: mesma porta de entrada (openStartMenu), outra tela.
 *  Fundo com o caminhão do jogo, três empresas (play, editar e excluir em cada uma), comboio e Ajustes. Só cria o que o Ouro Truck usa;
 *  peça do construtor que não existe aqui (carinhas, servidores, amigos) devolve um elemento solto e não aparece.
 * ============================================================ */
import type { SmPage, SmSlot, SmSlotsOpts, SmSpec, StartMenu } from '../../ui/startmenu';
import { audio } from '../../core/audio';
import { tap } from '../../core/haptics';
import { bus } from '../../core/events';
import { t } from '../../i18n';
import { ajustes } from '../ajustes';
import { painelRadio, radio } from '../../games/ouro/radio';
import { G } from '../../games/ouro/glyphs';
import { remoto } from '../../games/ouro/remoto';
import { saiServidor } from '../praca';
import { apelido, busca, daApelido, temRede } from '../servidor';
import { esc, janela, svg, type Janela } from '../pecas';
import arte from '../arte/menu.webp';
import logo from '../arte/logo.webp';
import { host as casa } from '../../games/ouro/host';
import { COLORS, LOGOS, logoSvg, vitrine } from '../../games/ouro/company/firm';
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
    <button class="oa-ib oa-engr" data-touch-ignore>${svg('engrenagem')}</button><button class="oa-ib oa-engr oa-rad" data-touch-ignore aria-label="${esc(t('ouro.r.titulo', 'Minhas rádios'))}">${G.music}</button>`;
  parent.appendChild(el);
  const corpo = el.querySelector<HTMLElement>('.oa-corpo')!;
  const engr = el.querySelector<HTMLButtonElement>('.oa-engr')!;
  let aberta: Janela | null = null;
  const abrir = (j: Janela) => {
    aberta = j;
    j.fim = () => aberta === j && (aberta = null);
  };
  engr.addEventListener('click', () => (toque(), abrir(ajustes(el))));
  // as músicas entram aqui, com calma, antes de sair; na viagem o rádio só toca
  el.querySelector('.oa-rad')!.addEventListener('click', () => {
    toque();
    const j = janela(el, t('ouro.r.titulo', 'Minhas rádios'), '', 'oa-ajustes');
    j.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    abrir(j);
    const fim = j.fim;
    j.fim = () => (radio.desliga(), fim?.());
    painelRadio(j.el.querySelector<HTMLElement>('.oa-cont')!, () => j.fechar(), true);
  });

  /** editar a empresa: nome, símbolo e cor */
  const editar = (i: number, padrao: string, o: SmSlotsOpts) => {
    const j = janela(el, t('otapp.edit', 'Editar empresa'), `<input class="oa-campo" maxlength="${MAX}" autocomplete="off" spellcheck="false" enterkeyhint="done"><label class="oa-rot">${esc(t('otapp.nick', 'Seu apelido'))}<input class="oa-campo" data-eu maxlength="16" autocomplete="off" spellcheck="false" enterkeyhint="done"></label><div class="oa-marcas"><div class="oa-logos"></div><div class="oa-cores"></div></div><div class="oa-bts"><button class="oa-bt" data-ok>${esc(t('otapp.save', 'Salvar'))}</button></div>`);
    j.el.classList.add('oa-edita');
    abrir(j);
    const inp = j.el.querySelector('input')!;
    inp.value = smSlotName('', i) ?? padrao;
    inp.placeholder = padrao;
    const eu = j.el.querySelector<HTMLInputElement>('[data-eu]')!;
    eu.value = apelido() || inp.value.slice(0, 16);
    eu.addEventListener('keydown', (e) => (e.stopPropagation(), e.key === 'Enter' && ok()));
    const m = o.brand ? { logo: o.brand(i).logo, color: o.brand(i).color } : null;
    const pinta = () => {
      if (!m) return;
      const troca = (cls: string, lista: readonly string[], k: 'logo' | 'color', ver: (v: string) => string) => {
        const cx = j.el.querySelector(cls)!;
        cx.textContent = '';
        for (const v of lista) {
          const q = document.createElement('button');
          q.className = v === m[k] ? 'sel' : '';
          q.setAttribute('aria-pressed', String(v === m[k]));
          q.innerHTML = ver(v);
          q.addEventListener('click', () => (toque(), (m[k] = v), pinta()));
          cx.appendChild(q);
        }
      };
      troca('.oa-logos', [...new Set([m.logo, ...LOGOS, ...vitrine()])], 'logo', (v) => logoSvg(v, m.color));
      troca('.oa-cores', COLORS, 'color', (v) => `<i style="background:${v}"></i>`);
    };
    pinta();
    const ok = () => (toque(), dar(i, inp.value), daApelido(eu.value), m && o.onBrand?.(i, m), j.fechar(), desenha());
    j.el.querySelector('[data-ok]')!.addEventListener('click', ok);
    inp.addEventListener('keydown', (e) => (e.stopPropagation(), e.key === 'Enter' && ok()));
  };
  const apagar = (i: number, nome: string, faz: (i: number) => void) => {
    const j = janela(el, t('sm.delete.q', 'Apagar {n}?', { n: nome }), `<div class="oa-bts"><button class="oa-bt frio" data-nao>${esc(t('sm.no', 'Não'))}</button><button class="oa-bt mau" data-ok>${esc(t('sm.delete', 'Apagar'))}</button></div>`);
    abrir(j);
    j.el.querySelector('[data-nao]')!.addEventListener('click', () => (toque(), j.fechar()));
    j.el.querySelector('[data-ok]')!.addEventListener('click', () => (toque(), dar(i, null), j.fechar(), faz(i)));
  };
  /** cada vaga é uma empresa: quando nasceu, quando foi jogada, e play, editar e excluir nela mesma */
  const linha = (s: SmSlot, i: number, o: SmSlotsOpts): HTMLElement => {
    const sel = o.sel === i;
    const padrao = s.name ?? t('ouro.slot', 'Transportadora {n}', { n: i + 1 });
    const nome = s.empty ? t('otapp.criar', 'Criar empresa') : (smSlotName('', i) ?? padrao);
    const b = document.createElement('div');
    b.className = `sm-slot oa-vaga${s.empty ? ' vazia' : ''}${sel ? ' sel' : ''}${s.empty && sel ? ' sm-play' : ''}`;
    const joga = () => (toque(), o.onOpen?.(i));
    if (s.empty) {
      b.setAttribute('role', 'button');
      b.tabIndex = 0;
      b.innerHTML = `<i>${svg('mais')}</i><span><b>${esc(nome)}</b></span>`;
      b.addEventListener('click', joga);
      b.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), joga()));
      return b;
    }
    const dia = s.born ? new Date(s.born).toLocaleDateString(undefined, { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
    b.innerHTML = `<i>${s.icon}</i><span><b>${esc(nome)}</b><small>${s.progressIcon ?? ''}${esc(s.progress ?? '')}<u>${esc(t('otapp.last', 'Jogou: {d}', { d: quando(s.last).toLowerCase() }))}</u></small>${dia ? `<u>${esc(t('otapp.born', 'Criada em {d}', { d: dia }))}</u>` : ''}</span>`;
    // quem dirige nesta empresa
    const rosto = o.brand?.(i)?.face ?? -1;
    if (rosto >= 0) {
      const f = casa().cast.driver(rosto, 46);
      f.classList.add('oa-rosto');
      b.classList.add('com-rosto');
      b.firstElementChild!.after(f);
    }
    const bt = (ic: 'lapis' | 'lixo' | 'ir', cls: string, rot: string, f: () => void) => {
      const q = document.createElement('button');
      q.className = cls;
      q.setAttribute('aria-label', `${rot}: ${nome}`);
      q.innerHTML = svg(ic);
      q.addEventListener('click', f);
      b.appendChild(q);
    };
    bt('lapis', 'oa-mini', t('otapp.edit', 'Editar empresa'), () => (toque(), editar(i, padrao, o)));
    if (o.onDelete) bt('lixo', 'oa-mini', t('sm.delete', 'Apagar'), () => (toque(), apagar(i, nome, o.onDelete!)));
    // sm-play: o controle e os roteiros de teste acham por aqui o botão da última empresa jogada (vaga vazia: a vaga inteira)
    bt('ir', `oa-play${sel ? ' sm-play' : ''}`, t('ouro.play', 'Jogar'), joga);
    return b;
  };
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
      vagas.forEach((s, i) => (s.empty && dar(i, null), box.appendChild(linha(s, i, o))));
      corpo.appendChild(box);
      return box;
    },
    faces: nada,
    // o play mora em cada empresa
    play: botao,
    // online e amigos moram na aba Online da empresa (company/online.ts)
    friends: botao,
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
    recado();
    spec.build(page);
  }
  const offs = [bus.on('lang', () => desenha()), bus.on('ouro-rede', () => aberta || desenha())];
  // voltou à tela inicial: sai do servidor
  saiServidor();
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
