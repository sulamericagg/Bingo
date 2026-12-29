/* ============================================================
 *  OURO TRUCK — CONCESSIONÁRIA (tela): fileira de caminhões embaixo, ficha com barras e preço à direita, foto e girar.
 *  Duas abas: novos (MODELS) e usados do dia (used.ts). O salão é hall.ts; o dinheiro e a frota são de trucks.ts.
 *    openDealer(desk, truck, () => atualizaQuemChamou());       o botão de voltar do aparelho fecha
 * ============================================================ */
import './dealer.css';
import { audio } from '../../../../core/audio';
import { success } from '../../../../core/haptics';
import type { Hauler } from '../../../../3d/vehicle/custom/hauler';
import { t } from '../../../../i18n';
import { snap } from '../../photo';
import { wearOf } from '../../wear';
import { doorOf } from '../firm';
import { truckPic } from '../parts3d';
import { repairCost, spareCost } from '../staff';
import { addTruck, away, mine, modelOf, MODELS, newTruck, parked, statsOf, TOP, type Owned } from '../trucks';
import { COIN, esc, fmt, I, nope, short, taps, type Desk } from '../ui';
import { Hall } from './hall';
import { buyUsed, usedToday, type Offer } from './used';

const w = (d: string) => `<svg class="oe-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const PHOTO = w('<path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.400"/>');
const TURN = w('<path d="M20 12c0 2.200-3.600 4-8 4s-8-1.800-8-4 3.600-4 8-4c2 0 3.800.4 5.200 1M18 5.500l-.6 3.700-3.700-.5"/>');
/** km por litro com o preparo do motor */
const kml = (o: Owned): number => modelOf(o.m).kml / (1 + 0.05 * o.eng);
const one = (n: number): string => n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function openDealer(d: Desk, truck: Hauler, onClose?: () => void): { close(): void; hall: Hall } {
  const { s, garage } = d;
  const hall = new Hall(garage.renderer, truck, garage.tier);
  let tab: 'novos' | 'usados' = 'novos';
  let pick = 0;
  /** primeiro toque pergunta no próprio botão, o segundo compra */
  let sure = false;
  let sureT = 0;
  let used: Offer[] = usedToday(s);
  const m = d.modal('', 'od-root', () => {
    clearTimeout(sureT);
    garage.over = null;
    root.classList.remove('od-on');
    truck.apply(s.look);
    truck.skins.brand(doorOf(s, d.firm));
    truck.paint.grime(mine(s).dirt ?? 0);
    hall.leave(garage.scene);
    hall.dispose();
    garage.enter();
    onClose?.();
  });
  const el = m.el;
  const root = el.parentElement!;
  root.classList.add('od-on');
  el.innerHTML = `<div class="od-touch"></div>
    <header><button class="od-ib" data-k="x" aria-label="${esc(t('gb.back', 'Voltar'))}">${I.back}</button><h2>${esc(t('ouro.dl.t', 'Concessionária'))}</h2>
      <nav><button data-k="tab" data-v="novos">${esc(t('ouro.dl.new', 'Novos'))}</button><button data-k="tab" data-v="usados">${esc(t('ouro.dl.used', 'Usados'))}</button></nav>
      <span class="od-money"></span></header>
    <div class="od-tools"><button class="od-ib" data-k="photo" aria-label="${esc(t('ouro.photo', 'Foto'))}">${PHOTO}</button><button class="od-ib" data-k="spin" aria-label="${esc(t('ouro.dl.spin', 'Girar'))}">${TURN}</button></div>
    <aside class="od-spec"></aside><div class="od-row"></div>`;
  const q = (x: string) => el.querySelector<HTMLElement>(x)!;

  // aqui conta só o que está na frota (no modo de teste, `owned` diz que tudo é dele)
  const has = (id: string): boolean => s.fleet.some((f) => f.m === id);
  /** passa a dirigir o caminhão nº `i` da frota */
  const drive = (i: number) => {
    mine(s).look = s.look;
    s.cur = i;
    s.look = mine(s).look;
  };
  const list = (): Owned[] => (tab === 'novos' ? MODELS.map((x) => newTruck(x)) : used.map((o) => o.truck));
  const place = () => {
    // em pé a ficha vai para cima da fileira
    const tall = el.clientHeight > el.clientWidth;
    const a = q('.od-spec').getBoundingClientRect();
    const b = q('.od-row').getBoundingClientRect();
    const r = el.getBoundingClientRect();
    hall.free.splice(0, 4, 0, 50, tall ? 0 : r.right - a.left, r.bottom - (tall ? a.top : b.top));
  };
  const show = () => {
    const o = list()[pick];
    if (!o) return;
    truck.apply(o.look);
    truck.paint.grime(o.dirt ?? 0);
    hall.dirty();
  };
  const act = (o: Owned): string => {
    const btn = (k: string, text: string, price: number | null, cls = '') => `<button class="od-go ${cls}${price !== null && price > s.money ? ' poor' : ''}" data-k="${k}">${esc(sure && price !== null ? t('ouro.dl.sure', 'Confirmar') : text)}${price === null ? '' : `<b>${fmt(price)}${COIN}</b>`}</button>`;
    const pay = t('ouro.buy', 'Comprar');
    if (tab === 'usados') return btn('buy', pay, used[pick].price);
    if (!has(o.m)) return btn('buy', pay, modelOf(o.m).price);
    const now = mine(s).m === o.m ? `<p>${I.check}${esc(t('ouro.dl.now', 'Você está usando'))}</p>` : away(s, o.m) ? `<p>${esc(t('ouro.dl.away', 'O seu está na estrada'))}</p>` : btn('use', t('ouro.dl.use', 'Usar este'), null);
    return now + btn('more', t('ouro.dl.more', 'Mais um'), spareCost(o.m), 'thin');
  };
  const spec = () => {
    const o = list()[pick];
    const e = q('.od-spec');
    e.hidden = !o;
    if (!o) return;
    const st = statsOf(o);
    const my = statsOf(mine(s));
    // a marca clara na barra é o caminhão que ele usa hoje
    const bar = (name: string, val: string, k: number, me: number) => `<div><span>${esc(name)}</span><b>${val}</b><i><u style="width:${Math.min(100, k * 100)}%"></u><s style="left:${Math.min(99, me * 100)}%"></s></i></div>`;
    const u = tab === 'usados' ? used[pick] : null;
    const W = u && wearOf(u.truck);
    const avg = (l: number[]) => Math.round(l.reduce((a, b) => a + b, 0) / l.length);
    const cond = W ? avg([W.motor, W.radiador, W.alternador, W.tanque, W.suspensao, avg(W.pneu), avg(W.freio)]) : 0;
    e.innerHTML = `<h3>${esc(modelOf(o.m).name)}</h3>${u ? `<p class="od-km">${fmt(u.km)} km</p>` : ''}
      ${bar(t('ouro.power', 'Potência'), `${fmt(st.cv)} cv`, st.cv / TOP.cv, my.cv / TOP.cv)}${bar(t('ouro.torque', 'Torque'), `${fmt(st.nm)} Nm`, st.nm / TOP.nm, my.nm / TOP.nm)}
      ${bar(t('ouro.tankL', 'Tanque'), `${fmt(st.tank)} L`, st.tank / TOP.tank, my.tank / TOP.tank)}${bar(t('ouro.dl.kml', 'Consumo'), `${one(kml(o))} km/L`, kml(o) / 3, kml(mine(s)) / 3)}
      ${u ? `${bar(t('ouro.dl.cond', 'Conservação'), `${cond}%`, cond / 100, avg([wearOf(mine(s)).motor, wearOf(mine(s)).suspensao, avg(wearOf(mine(s)).pneu), avg(wearOf(mine(s)).freio)]) / 100)}<p class="od-fix">${I.wrench}${esc(t('ouro.dl.fix', 'Conserto'))} <b>${short(repairCost(u.truck))}</b></p>` : ''}
      <div class="od-act">${act(o)}</div>`;
  };
  const row = () => {
    const l = list();
    q('.od-row').innerHTML = l.length
      ? l.map((o, i) => `<button data-k="see" data-v="${i}" class="${i === pick ? 'on' : ''}" aria-label="${esc(modelOf(o.m).name)}">${truckPic(o.m, 74)}<b>${esc(modelOf(o.m).name)}</b><small>${tab === 'usados' ? short(used[i].price) + COIN : has(o.m) ? I.check : short(modelOf(o.m).price) + COIN}</small></button>`).join('')
      : `<p>${esc(t('ouro.dl.none', 'Os usados de hoje acabaram. Amanhã chegam outros!'))}</p>`;
    el.querySelectorAll<HTMLElement>('nav button').forEach((b) => b.classList.toggle('on', b.dataset.v === tab));
    q('.od-money').innerHTML = `${fmt(s.money)}${COIN}`;
  };
  const all = () => {
    row();
    spec();
    place();
  };
  const unsure = () => {
    clearTimeout(sureT);
    sure = false;
  };
  const got = (text: string) => {
    audio.cash();
    success();
    d.sync();
    d.say(text);
    used = usedToday(s);
    pick = Math.min(pick, Math.max(0, list().length - 1));
    show();
    all();
  };
  taps(el, (k, v, b) => {
    if (k === 'x') return m.close();
    if (k === 'photo') {
      const was = [...hall.free];
      hall.free.fill(0);
      hall.render(el.clientWidth, el.clientHeight, 0);
      snap(garage.renderer.domElement, el);
      hall.free.splice(0, 4, ...was);
      return;
    }
    if (k === 'spin') {
      hall.spin = !hall.spin;
      b.classList.toggle('on', hall.spin);
      return;
    }
    if (k === 'tab' || k === 'see') {
      unsure();
      if (k === 'tab') (tab = v as typeof tab), (pick = 0);
      else pick = Number(v);
      show();
      if (k === 'tab') return all();
      el.querySelectorAll<HTMLElement>('.od-row button').forEach((c) => c.classList.toggle('on', c.dataset.v === v));
      spec();
      return place();
    }
    const o = list()[pick];
    if (k === 'use') {
      drive(parked(s, o.m));
      d.sync();
      d.say(t('ouro.dl.took', 'Agora você dirige o {n}', { n: modelOf(o.m).name }));
      return all();
    }
    const price = tab === 'usados' ? used[pick].price : k === 'more' ? spareCost(o.m) : modelOf(o.m).price;
    if (price > s.money) {
      d.say(t('ouro.dl.miss', 'Faltam {n}', { n: fmt(price - s.money) }), 'bad');
      return nope(b);
    }
    if (!sure) {
      sure = true;
      clearTimeout(sureT);
      sureT = window.setTimeout(() => ((sure = false), spec()), 3500);
      return spec();
    }
    unsure();
    if (tab === 'usados') buyUsed(s, used[pick]);
    else {
      s.money -= price;
      const i = s.fleet.indexOf(addTruck(s, o.m));
      if (k === 'buy') drive(i);
    }
    got(k === 'more' ? t('ouro.dl.fleet', 'Mais um {n} na frota!', { n: modelOf(o.m).name }) : t('ouro.dl.yours', 'O {n} é seu!', { n: modelOf(o.m).name }));
  });
  // gira com um dedo, aproxima com dois
  const pts = new Map<number, [number, number]>();
  const gap = () => {
    const [a, b] = [...pts.values()];
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  };
  const pad = q('.od-touch');
  pad.addEventListener('pointerdown', (e) => {
    pad.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, [e.clientX, e.clientY]);
  });
  pad.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    const was = pts.size === 2 ? gap() : 0;
    if (pts.size === 1) {
      hall.drag(e.clientX - p[0], e.clientY - p[1]);
      q('[data-k="spin"]').classList.remove('on');
    }
    p[0] = e.clientX;
    p[1] = e.clientY;
    if (was) hall.pinch(was / Math.max(20, gap()));
  });
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) pad.addEventListener(k, (e) => pts.delete(e.pointerId));
  pad.addEventListener('wheel', (e) => (e.preventDefault(), hall.pinch(e.deltaY > 0 ? 1.06 : 0.94)), { passive: false });

  pick = Math.max(0, MODELS.findIndex((x) => x.id === mine(s).m));
  // caminhão da loja não tem o nome de ninguém na porta
  truck.skins.brand(null);
  garage.leave(hall.scene);
  hall.enter();
  garage.over = { hall, render: (W, H, dt) => (place(), hall.render(W, H, dt)) };
  q('[data-k="spin"]').classList.add('on');
  show();
  all();
  return { close: m.close, hall };
}
