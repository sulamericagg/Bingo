/* ============================================================
 *  OURO TRUCK — CRIAR EMPRESA: sede → motorista → logotipo e cor → nome. Uma tela só, em passos, com a placa da
 *  empresa montada ao lado enquanto a pessoa escolhe. O rosto vem do elenco de quem hospeda (host().cast): quando o
 *  hospedeiro não deixa escolher (cast.pick nulo), o passo do motorista não aparece.
 *    const f = openFirmMake(host, { done: (firm) => ..., back: () => ... });   f.back()  volta um passo ou fecha
 * ============================================================ */
import './firm.css';
import { sfx } from '../../../3d/common/sfx';
import { textOk } from '../../../3d/vehicle/skin/guard';
import { t } from '../../../i18n';
import * as Mapa from '../freight';
import { host as home } from '../host';
import { cleanName, COLORS, type Firm, LOGOS, logoSvg, NAME_MAX, vitrine } from './firm';
import { esc, I } from './ui';

const { TOWNS } = Mapa;
/** estado da cidade; só existe com o mapa grande (freight.ts da equipe Brasil) */
const ufOf = (i: number): string => (Mapa as { ufOf?: (i: number) => string }).ufOf?.(i) ?? '';
/** nomes nossos para quem não quer escrever */
const IDEAS = ['Boa Carga', 'Pé na Estrada', 'Rota Dourada', 'Vento Norte', 'Chão Vermelho', 'Estrela Guia', 'Carga Certa', 'Trem Bão', 'Asa Dourada', 'Rodagem Real', 'Serra Acima', 'Três Irmãos', 'Poeira Fina', 'Lua Cheia', 'Dois Rumos', 'Barra Forte'];
const TODOS = [...LOGOS, ...vitrine()];
type Step = 'sede' | 'gente' | 'logo' | 'nome';

export interface FirmMake {
  el: HTMLElement;
  back(): void;
  close(): void;
}
export function openFirmMake(parent: HTMLElement, on: { done(f: Firm): void; back(): void }): FirmMake {
  const { cast } = home();
  const steps: Step[] = cast.pick ? ['sede', 'gente', 'logo', 'nome'] : ['sede', 'logo', 'nome'];
  const f: Firm = { name: '', home: 0, face: cast.pick ? Math.max(0, cast.mine()) % cast.people : cast.mine(), logo: TODOS[Math.floor(Math.random() * TODOS.length)], color: COLORS[Math.floor(Math.random() * 9)] };
  let at = 0;
  const ufs = [...new Set(TOWNS.map((_, i) => ufOf(i)))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  let uf = ufOf(f.home);
  const name = (s: Step) => ({ sede: t('ouro.cf.home', 'Sede'), gente: t('ouro.driver', 'Motorista'), logo: t('ouro.cf.logo', 'Logotipo'), nome: t('ouro.cf.name', 'Nome') })[s];

  const el = document.createElement('div');
  el.className = 'of-root';
  el.innerHTML = `<header><button class="of-ib" data-back data-touch-ignore aria-label="${esc(t('gb.back', 'Voltar'))}">${I.back}</button><h2>${esc(t('ouro.cf.t', 'Criar empresa'))}</h2><ol></ol></header>
    <main></main>
    <aside><div class="of-palco" hidden><i></i><div></div></div><b class="of-quem"></b><div class="of-sign"><span class="of-mark"></span><b></b></div><p class="of-city">${I.pin}<span></span></p><p class="of-who"><span></span><em>${esc(name('gente'))}</em></p><button class="of-go" data-next data-touch-ignore></button></aside>`;
  const main = el.querySelector('main')!;
  const q = (s: string) => el.querySelector<HTMLElement>(s)!;

  const card = () => {
    q('.of-mark').innerHTML = logoSvg(f.logo, f.color, 62);
    q('.of-sign').style.setProperty('--c', f.color);
    q('.of-sign b').textContent = f.name || t('ouro.cf.noName', 'Sem nome ainda');
    q('.of-sign b').classList.toggle('no', !f.name);
    q('.of-city span').textContent = [TOWNS[f.home], ufOf(f.home)].filter(Boolean).join(' · ');
    q('.of-who').hidden = f.face < 0;
    if (f.face >= 0) q('.of-who>span').replaceChildren(cast.pick ? cast.driver(f.face, 40) : cast.me(40));
    const last = at === steps.length - 1;
    const go = q('.of-go') as HTMLButtonElement;
    go.textContent = last ? t('ouro.cf.create', 'Criar') : t('ouro.cf.next', 'Próximo');
    go.disabled = last && !cleanName(f.name);
  };
  const dots = () => {
    q('ol').innerHTML = steps.map((s, i) => `<li class="${i === at ? 'on' : i < at ? 'ok' : ''}">${i < at ? I.check : `<i>${i + 1}</i>`}<span>${esc(name(s))}</span></li>`).join('');
  };
  /** grade de opções: marca a escolhida sem redesenhar a lista (a rolagem fica onde estava) */
  const grid = (cls: string, items: { v: string; html?: string; el?: HTMLElement; label: string }[], cur: string, pick: (v: string) => void): HTMLElement => {
    const g = document.createElement('div');
    g.className = `of-grid ${cls}`;
    for (const o of items) {
      const b = document.createElement('button');
      b.dataset.v = o.v;
      b.setAttribute('data-touch-ignore', '');
      b.setAttribute('aria-label', o.label);
      if (o.el) b.appendChild(o.el);
      else b.innerHTML = o.html ?? esc(o.label);
      b.classList.toggle('on', o.v === cur);
      b.addEventListener('click', () => {
        sfx.click();
        g.querySelector('.on')?.classList.remove('on');
        b.classList.add('on');
        pick(o.v);
        card();
      });
      g.appendChild(b);
    }
    return g;
  };
  const towns = () => grid('towns', TOWNS.map((n, i) => ({ v: String(i), label: n })).filter((o) => !uf || ufOf(Number(o.v)) === uf), String(f.home), (v) => (f.home = Number(v)));
  /* a pessoa grande: foto na hora, 3D assim que carrega; fecha ao sair do passo */
  let palco: Awaited<ReturnType<NonNullable<typeof cast.palco>>> | null = null;
  let abrindo = false;
  const fechaPalco = () => (palco?.fecha(), (palco = null));
  const pessoa = () => {
    const box = q('.of-palco');
    q('.of-quem').textContent = cast.name?.(f.face) ?? '';
    if (!cast.palco) return;
    box.hidden = false;
    box.classList.remove('pronto');
    q('.of-palco i').replaceChildren(cast.driver(f.face, 180));
    if (palco) return palco.mostra(f.face);
    if (abrindo) return;
    abrindo = true;
    const leve = (Number((navigator as { deviceMemory?: number }).deviceMemory) || 4) < 4;
    cast.palco(q('.of-palco div'), leve, (n) => box.classList.toggle('pronto', n === f.face)).then((p) => {
      abrindo = false;
      if (!el.isConnected || steps[at] !== 'gente') return p.fecha();
      (palco = p).mostra(f.face);
    }).catch(() => (abrindo = false)); // sem 3D fica a foto
  };
  const show: Record<Step, () => void> = {
    sede: () => {
      if (!ufs.length) return main.replaceChildren(towns());
      const states = grid('states', ufs.map((u) => ({ v: u, label: u })), uf, (v) => {
        uf = v;
        f.home = TOWNS.findIndex((_, i) => ufOf(i) === uf);
        main.lastElementChild!.replaceWith(towns());
      });
      main.replaceChildren(states, towns());
    },
    gente: () => {
      const { grade } = cast;
      const faces = (l: number[]) => grid('faces', l.map((i) => ({ v: String(i), el: cast.driver(i, 92), label: cast.name?.(i) || `${name('gente')} ${i + 1}` })), String(f.face), (v) => ((f.face = Number(v)), pessoa()));
      if (!grade) return main.replaceChildren(faces(Array.from({ length: cast.people }, (_, i) => i)));
      let sexo = grade.sexo(f.face);
      const abas = grid('sexo', [{ v: 'm', label: t('ouro.cf.men', 'Homens') }, { v: 'f', label: t('ouro.cf.women', 'Mulheres') }], sexo, (v) => {
        sexo = v as 'm' | 'f';
        const l = grade.lista(sexo);
        if (!l.includes(f.face)) f.face = l[Math.floor(l.length / 2)];
        main.lastElementChild!.replaceWith(faces(l));
        main.querySelector('.faces .on')?.scrollIntoView({ block: 'nearest' });
        pessoa();
      });
      main.replaceChildren(abas, faces(grade.lista(sexo)));
      pessoa();
    },
    logo: () => {
      const logos = () => grid('logos', TODOS.map((l) => ({ v: l, html: logoSvg(l, f.color, 50), label: l })), f.logo, (v) => (f.logo = v));
      const cores = grid('cores', COLORS.map((c) => ({ v: c, html: `<i style="background:${c}"></i>`, label: c })), f.color, (v) => {
        f.color = v;
        main.firstElementChild!.replaceWith(logos());
      });
      main.replaceChildren(logos(), cores);
    },
    nome: () => {
      const d = document.createElement('div');
      d.className = 'of-name';
      d.innerHTML = `<label>${esc(t('ouro.cf.how', 'Qual é o nome da empresa?'))}<span><input maxlength="${NAME_MAX}" autocomplete="off" spellcheck="false" enterkeyhint="done"><button class="of-ib" data-dice data-touch-ignore aria-label="${esc(t('ouro.cf.dice', 'Sortear um nome'))}">${I.dice}</button></span><small></small></label>`;
      const i = d.querySelector('input')!;
      i.value = f.name;
      i.addEventListener('input', () => ((f.name = cleanName(i.value)), card()));
      i.addEventListener('keydown', (e) => (e.stopPropagation(), e.key === 'Enter' && i.blur()));
      d.querySelector('[data-dice]')!.addEventListener('click', () => {
        sfx.click();
        const l = IDEAS.filter((n) => n !== f.name);
        i.value = f.name = l[Math.floor(Math.random() * l.length)];
        card();
      });
      main.replaceChildren(d);
    },
  };
  const draw = () => {
    el.dataset.step = steps[at];
    if (steps[at] !== 'gente') fechaPalco();
    dots();
    show[steps[at]]();
    card();
    main.querySelectorAll('.of-grid .on').forEach((b) => b.scrollIntoView({ block: 'nearest' }));
  };
  const close = () => (fechaPalco(), el.remove());
  const back = () => {
    if (at) return void (at--, draw());
    close();
    on.back();
  };
  q('[data-back]').addEventListener('click', () => (sfx.click(), back()));
  q('[data-next]').addEventListener('click', () => {
    sfx.click();
    if (at < steps.length - 1) return void (at++, draw());
    f.name = cleanName(f.name);
    if (!f.name) return;
    if (textOk(f.name) !== 'ok') {
      main.querySelector('small')!.textContent = t('ouro.cf.bad', 'Escolha outro nome');
      return;
    }
    close();
    on.done(f);
  });
  draw();
  parent.appendChild(el);
  return { el, back, close };
}
