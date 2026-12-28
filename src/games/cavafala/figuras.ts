/* ============================================================
 *  CAVA & FALA — escolher por FIGURA (e digitar): quem não quer/pode falar tem o catálogo inteiro.
 *  Abas com a figura da categoria → grade com as figuras (desenhadas aos poucos, só as que aparecem).
 *  Digitando, as figuras viram "é isto?": o mesmo reconhecedor tolerante da fala (escuta.ts).
 * ============================================================ */
import { t } from '../../i18n';
import { conceptName, CONCEPTS } from '../../../shared/cavagen';
import type { Concept } from '../../../shared/cavagen/concepts';
import { decide, pedidoDe, type Pedido } from './escuta';
import { fullName } from './gadgets';
import { SVG } from './hud';
import type { World } from './world';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** ideias da 1ª aba (o que criança mais pede) */
const IDEIAS = ['trampolim', 'carro_de_corrida', 'dragao', 'cachorro', 'arma', 'foguete', 'castelo', 'unicornio', 'monster_truck', 'espada', 'sorvete', 'tiranossauro', 'helicoptero', 'sereia', 'robo', 'escorregador', 'pizza', 'gato', 'ponte', 'casa_na_arvore', 'arma_laser', 'barco_pirata', 'arco_iris', 'princesa', 'heroi', 'jetpack', 'baleia', 'piscina', 'disco_voador', 'violao'];
interface Aba {
  id: string;
  /** conceito que vira a figura da aba */
  fig: string;
  nome: () => string;
  tem: (c: Concept) => boolean;
}
const hold = (c: Concept) => c.beh.some((b) => b.type === 'hold');
const ABAS: Aba[] = [
  { id: 'ideias', fig: 'estrela', nome: () => t('cavafala.fig.ideias', 'Ideias'), tem: (c) => IDEIAS.includes(c.id) },
  { id: 'veic', fig: 'carro', nome: () => t('cavafala.fig.veic', 'Andar e voar'), tem: (c) => ['vehicle', 'air', 'water'].includes(c.cat) },
  { id: 'arma', fig: 'arma', nome: () => t('cavafala.fig.arma', 'Na mão'), tem: hold },
  { id: 'bicho', fig: 'cachorro', nome: () => t('cavafala.fig.bicho', 'Bichos'), tem: (c) => ['animal', 'bird', 'sea', 'bug'].includes(c.cat) },
  { id: 'gente', fig: 'menino', nome: () => t('cavafala.fig.gente', 'Gente e magia'), tem: (c) => c.cat === 'fantasy' || c.cat === 'robot' },
  { id: 'comida', fig: 'sorvete', nome: () => t('cavafala.fig.comida', 'Comidas'), tem: (c) => c.cat === 'food' },
  { id: 'casa', fig: 'castelo', nome: () => t('cavafala.fig.casa', 'Lugares'), tem: (c) => c.cat === 'building' || c.cat === 'play' },
  { id: 'coisa', fig: 'cadeira', nome: () => t('cavafala.fig.coisa', 'Coisas'), tem: (c) => ['furniture', 'machine', 'toy', 'thing'].includes(c.cat) && !hold(c) },
  { id: 'nat', fig: 'arvore', nome: () => t('cavafala.fig.nat', 'Natureza'), tem: (c) => c.cat === 'nature' },
];
let ultima = 'ideias';

export function openFiguras(w: World): void {
  if (w.hud.overlay) return;
  w.hud.closeQuis();
  w.paused = true;
  const d = w.hud.panel(`<div class="cf-card cf-fig">
      <div class="cf-input"><input type="text" maxlength="60" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="${esc(t('cavafala.type.title', 'O que você quer criar?'))}" placeholder="${esc(t('cavafala.type.ph', 'ex.: ponte grande de pedra'))}"/><button class="cf-btn g" data-a="go">${esc(t('cavafala.type.go', 'Criar'))}</button><button class="cf-btn w sq" data-a="book" aria-label="${esc(t('cavafala.btn.recipes', 'Receitas'))}">${SVG.book}</button><button class="cf-btn w sq" data-a="gal" aria-label="${esc(t('cavafala.obj.gallery', 'Minhas criações'))}">★</button><button class="cf-btn w sq" data-a="x" aria-label="${esc(t('cavafala.close', 'Fechar'))}">×</button></div>
      <div class="cf-abas">${ABAS.map((a) => `<button class="cf-aba" data-k="${a.id}" aria-label="${esc(a.nome())}"><img alt=""/><small>${esc(a.nome())}</small></button>`).join('')}</div>
      <div class="cf-figs"></div>
    </div>`);
  const inp = d.querySelector('input')!;
  const grade = d.querySelector<HTMLDivElement>('.cf-figs')!;
  const abas = [...d.querySelectorAll<HTMLButtonElement>('.cf-aba')];
  const fechar = () => {
    vivo = false;
    ro.disconnect();
    w.hud.closePanel();
    w.paused = false;
  };
  // figuras desenhadas só quando aparecem, poucas por quadro
  let vivo = true;
  const fila: { img: HTMLImageElement; f: () => string }[] = [];
  const passo = () => {
    if (!vivo) return;
    const t0 = performance.now();
    while (fila.length && performance.now() - t0 < 12) {
      const q = fila.shift()!;
      if (q.img.isConnected) q.img.src = q.f();
    }
    requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
  const fig = (p: Pedido) => (p.k === 'gadget' ? w.thumb(p.g, p.mods) : w.objs.thumbOf(p.texto));
  const pend = new Map<Element, () => string>();
  const ro = new IntersectionObserver(
    (es) => {
      for (const e of es) {
        if (!e.isIntersecting) continue;
        const f = pend.get(e.target);
        ro.unobserve(e.target);
        if (f) fila.push({ img: e.target.querySelector('img')!, f });
      }
    },
    { root: grade, rootMargin: '80px' },
  );
  const mostra = (ops: { nome: string; p: Pedido }[]) => {
    fila.length = 0;
    pend.clear();
    grade.innerHTML = ops.map((o, i) => `<button class="cf-qb" data-i="${i}"><img alt=""/><b>${esc(o.nome)}</b></button>`).join('');
    grade.scrollTop = 0;
    grade.querySelectorAll<HTMLButtonElement>('.cf-qb').forEach((b) => {
      const o = ops[+b.dataset.i!];
      pend.set(b, () => fig(o.p));
      ro.observe(b);
      b.addEventListener('click', () => {
        fechar();
        w.atende(o.p, 'type');
      });
    });
  };
  const nome = (p: Pedido, c?: Concept) => (p.k === 'gadget' ? fullName(p.g, p.mods) : c ? conceptName(c) : p.texto);
  const aba = (id: string) => {
    ultima = id;
    const a = ABAS.find((x) => x.id === id) ?? ABAS[0];
    abas.forEach((b) => b.classList.toggle('on', b.dataset.k === a.id));
    let cs = CONCEPTS.filter(a.tem);
    if (a.id === 'ideias') cs = IDEIAS.map((k) => cs.find((c) => c.id === k)).filter((c): c is Concept => !!c);
    mostra(cs.map((c) => ((p) => ({ nome: nome(p, c), p }))(pedidoDe(c.words[0], c.id))));
  };
  abas.forEach((b) => {
    const a = ABAS.find((x) => x.id === b.dataset.k)!;
    fila.push({ img: b.querySelector('img')!, f: () => w.objs.thumbOf(a.fig.replace(/_/g, ' ')) });
    b.addEventListener('click', () => {
      inp.value = '';
      aba(a.id);
    });
  });
  const figsAba = fila.splice(0);
  aba(ultima);
  fila.unshift(...figsAba);
  // digitando: as figuras viram o que ele entendeu
  let tm = 0;
  const upd = () => {
    const v = inp.value.trim();
    if (v.length < 2) return aba(ultima);
    abas.forEach((b) => b.classList.remove('on'));
    const r = decide([v], true);
    if (r.k === 'vai') mostra([{ nome: nome(r.p), p: r.p }]);
    else if (r.k === 'choose') mostra([...r.opcoes.map((o) => ({ nome: nome(o.p), p: o.p })), { nome: '✨ ' + v, p: { k: 'obj', texto: v } }]);
    else mostra([{ nome: '✨ ' + v, p: { k: 'obj', texto: v } }]);
  };
  inp.addEventListener('input', () => {
    clearTimeout(tm);
    tm = window.setTimeout(upd, 180);
  });
  const go = () => {
    const v = inp.value.trim();
    if (!v) return fechar();
    fechar();
    w.say(v);
  };
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') go();
    if (e.key === 'Escape') fechar();
  });
  d.querySelector('[data-a=go]')!.addEventListener('click', go);
  d.querySelector('[data-a=x]')!.addEventListener('click', fechar);
  d.querySelector('[data-a=gal]')!.addEventListener('click', () => {
    fechar();
    w.objs.openGallery();
  });
  d.querySelector('[data-a=book]')!.addEventListener('click', () => {
    fechar();
    w.openRing();
  });
  d.addEventListener('pointerdown', (e) => {
    if (e.target === d) fechar();
  });
  // no computador o teclado já entra; no toque não abre o teclado por cima das figuras
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) setTimeout(() => inp.focus(), 30);
}
