/* OURO TRUCK — loja de caminhões: usados (anúncio, vistoria, compra) e novos. As contas são de usados.ts. */
import { audio } from '../../../core/audio';
import { success } from '../../../core/haptics';
import { sfx } from '../../../3d/common/sfx';
import { t } from '../../../i18n';
import { speak } from '../../voo/voice';
import { overall, type Wear } from '../wear';
import { truckPic } from './parts3d';
import { haul, repairCost, spareCost } from './staff';
import { addTruck, modelOf, MODELS, type Owned } from './trucks';
import { esc, fmt, I, nope, taps, type Desk } from './ui';
import { anuncios, comprar, custoDef, defFaz, defNome, tabela, vistoria, vistoriaDe } from './usados';

const media = (l: number[]): number => l.reduce((a, b) => a + b, 0) / l.length;
export const tom = (v: number): string => (v < 35 ? 'bad' : v < 65 ? 'mid' : 'ok');
/** desgaste em seis linhas que cabem na tela */
export const barras = (w: Wear): string =>
  `<div class="oe-gr">${([[t('ouro.d.motor', 'Motor'), w.motor], [t('ouro.us.fr', 'Freios'), media(w.freio)], [t('ouro.us.pn', 'Pneus'), media(w.pneu)], [t('ouro.d.susp', 'Suspensão'), w.suspensao], [t('ouro.d.rad', 'Radiador'), w.radiador], [t('ouro.d.alt', 'Alternador'), w.alternador]] as [string, number][])
    .map(([n, v]) => `<span>${esc(n)}<i><u class="${tom(v)}" style="width:${Math.round(v)}%"></u></i><b>${Math.round(v)}%</b></span>`).join('')}</div>`;
export const dinheiro = (n: number): string => `${n < 0 ? '−' : ''}R$ ${fmt(Math.abs(n))}`;

export function openLoja(d: Desk, mudou: () => void): void {
  const { s } = d;
  const m = d.modal('', 'oe-us');
  const box = m.el.firstElementChild as HTMLElement;
  let novos = false;
  let id = anuncios(s)[0]?.id ?? '';
  let mod = MODELS[1].id;
  const pobre = (b: HTMLElement) => (nope(b), sfx.bump(), d.say(t('ouro.noMoney', 'Falta dinheiro. Faça mais um frete!'), 'bad'));
  const draw = () => {
    const L = anuncios(s);
    const a = L.find((q) => q.id === id) ?? L[0];
    const tab = (k: string, n: string, on: boolean) => `<button class="oe-chip${on ? ' on' : ''}" data-k="tab" data-v="${k}">${esc(n)}</button>`;
    const item = (k: string, v: string, on: boolean, pic: string, n: string, x: string, p: number) => `<button class="${on ? 'on' : ''}" data-k="${k}" data-v="${v}">${pic}<span><b>${esc(n)}</b><small>${esc(x)}</small><strong>${dinheiro(p)}</strong></span></button>`;
    let lista = '';
    let ver = '';
    if (novos) {
      const q = modelOf(mod);
      const p = spareCost(mod);
      lista = [...MODELS].sort((x, y) => spareCost(x.id) - spareCost(y.id)).map((o) => item('mod', o.id, o.id === mod, truckPic(o.id, 50), o.name, `${o.cv} cv`, spareCost(o.id))).join('');
      ver = `<div class="oe-uv"><div class="oe-ut">${truckPic(mod, 104)}<div><h3>${esc(q.name)}</h3><small>${esc(t('ouro.us.zero', 'Zero quilômetro'))}</small><small>${q.cv} cv · ${fmt(q.nm)} Nm · ${q.tank} L</small><small class="ok">${esc(t('ouro.haul', 'Frete +{n}%', { n: Math.round((haul({ m: mod } as Owned) - 1) * 100) }))}</small></div></div></div><div class="oe-uf"><b>${dinheiro(p)}</b><button class="oe-buy${p > s.money ? ' poor' : ''}" data-k="novo">${esc(t('ouro.buy', 'Comprar'))}</button></div>`;
    } else if (a) {
      const o = { m: a.m, km: a.km, eng: 0, wear: a.wear, def: a.def } as unknown as Owned;
      const custo = vistoriaDe(s);
      const c = overall(a.wear);
      const defs = a.def.filter((q) => q.v);
      const T = tabela({ ...o, km: a.visto ? a.kmR : a.km });
      lista = L.map((q) => item('ad', q.id, q === a, truckPic(q.m, 50, q.cor), modelOf(q.m).name, `${q.ano} · ${fmt(q.km)} km`, q.preco)).join('');
      const conserto = repairCost(o) + defs.reduce((n, q) => n + custoDef(o, q.k), 0);
      ver = `<div class="oe-uv"><div class="oe-ut">${truckPic(a.m, 104, a.cor)}<div><h3>${esc(modelOf(a.m).name)}</h3><small>${a.ano} · ${fmt(a.km)} km · ${modelOf(a.m).cv} cv</small><small>${esc(a.dono)}: “${esc(a.fala)}”</small><small>${I.clock}${esc(a.dias === 1 ? t('ouro.us.dia1', 'Último dia do anúncio') : t('ouro.us.dias', 'Fica mais {n} dias', { n: a.dias }))}</small></div></div>
        ${defs.map((q) => `<div class="oe-fd">${I.wrench}<span><b>${esc(defNome(q.k))}</b><small>${esc(q.k === 'km' ? t('ouro.us.real', 'Rodou {n} km de verdade', { n: fmt(a.kmR) }) : defFaz(q.k))}</small></span>${q.k === 'km' ? '' : `<strong>${dinheiro(custoDef(o, q.k))}</strong>`}</div>`).join('')}
        ${a.visto ? `${defs.length ? '' : `<p class="oe-bom">${I.check}${esc(t('ouro.us.limpo', 'Vistoria feita: nenhum defeito.'))}</p>`}${barras(a.wear)}<p class="oe-uc"><span>${esc(t('ouro.us.tab', 'Tabela'))} <b>${dinheiro(T)}</b></span><span>${esc(t('ouro.us.arr', 'Deixar novo'))} <b>${dinheiro(conserto)}</b></span></p>` : `<p class="oe-uc"><span>${esc(t('ouro.us.fora', 'Por fora'))} <b class="${tom(c)}">${c > 70 ? esc(t('ouro.us.bom', 'bem cuidado')) : c > 45 ? esc(t('ouro.us.med', 'usado')) : esc(t('ouro.us.ruim', 'judiado'))}</b></span><span>${esc(t('ouro.us.tab', 'Tabela'))} <b>${dinheiro(T)}</b></span></p><button class="oe-dl" data-k="vis">${I.wrench}<span>${esc(t('ouro.us.vis', 'Levar o mecânico para ver'))} · ${custo ? dinheiro(custo) : esc(t('ouro.us.gratis', 'grátis'))}</span></button>`}</div>
        <div class="oe-uf"><b>${dinheiro(a.preco)}</b><button class="oe-buy${a.preco > s.money ? ' poor' : ''}" data-k="usado" data-v="${a.id}">${esc(t('ouro.buy', 'Comprar'))}</button></div>`;
    } else ver = `<p class="oe-p">${esc(t('ouro.us.nada', 'Nenhum anúncio hoje. Entregue um frete e volte.'))}</p>`;
    const y = box.querySelector('.oe-ul')?.scrollTop ?? 0;
    box.innerHTML = `<button class="oe-x" data-k="x" aria-label="${esc(t('ouro.close', 'Fechar'))}">${I.close}</button><div class="oe-tb">${tab('u', t('ouro.us.usados', 'Usados'), !novos)}${tab('n', t('ouro.us.novos', 'Novos'), novos)}<span>${esc(t('ouro.us.tem', 'Você tem'))} ${dinheiro(s.money)}</span></div><div class="oe-ug"><div class="oe-ul">${lista}</div><div class="oe-ud">${ver}</div></div>`;
    box.querySelector('.oe-ul')!.scrollTop = y;
  };
  draw();
  const fim = (x: string) => {
    audio.cash();
    sfx.thunk();
    success();
    d.say(x);
    speak(x);
    m.close();
    mudou();
  };
  taps(m.el, (k, v, b) => {
    if (k === 'x') return m.close();
    if (k === 'tab') novos = v === 'n';
    else if (k === 'ad') id = v;
    else if (k === 'mod') mod = v;
    else if (k === 'vis') {
      const a = anuncios(s).find((q) => q.id === id) ?? anuncios(s)[0];
      if (!vistoria(s, a)) return pobre(b);
      sfx.fix();
      mudou();
    } else if (k === 'usado') {
      if (!comprar(s, v)) return pobre(b);
      return fim(t('ouro.moreOk', 'Mais um caminhão na frota!'));
    } else if (k === 'novo') {
      if (s.money < spareCost(mod)) return pobre(b);
      s.money -= spareCost(mod);
      addTruck(s, mod).km = 0;
      return fim(t('ouro.moreOk', 'Mais um caminhão na frota!'));
    }
    draw();
  });
}
