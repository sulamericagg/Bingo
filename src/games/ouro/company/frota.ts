/* OURO TRUCK — FROTA: a linha e a ficha de cada caminhão: onde anda, quanto rende, desgaste, conserto, motorista,
 * mandar em frete, dirigir e vender. As contas ficam em staff.ts, trucks.ts e usados.ts. */
import { audio } from '../../../core/audio';
import { success } from '../../../core/haptics';
import { sfx } from '../../../3d/common/sfx';
import { t } from '../../../i18n';
import { speak } from '../../voo/voice';
import { paperOf, TOWNS } from '../freight';
import { mapa } from '../mapa';
import { fixAll, wearOf } from '../wear';
import { truckPic } from './parts3d';
import { face, faces, openSend, span, stars } from './send';
import { condOf, donoDe, entrega, holder, progress, repairCost, starsOf, STOPPED, type Driver, type Run } from './staff';
import { assume, mine, modelOf, statsOf, type DefK, type Owned } from './trucks';
import { esc, fmt, I, nope, taps, type Desk } from './ui';
import { custoDef, defFaz, defNome, sara, venda, vende, vender } from './usados';
import { barras, dinheiro, tom } from './usadosui';

const foto = (o: Owned, z: number): string => truckPic(o.m, z, o.look.body);
/** cidade mais perto do ponto da viagem em que ele está */
function perto(r: Run, k: number): string {
  const C = mapa()?.cidades ?? [];
  const [a, b] = [C[r.job.from], C[r.job.to]];
  if (a?.x === undefined || b?.x === undefined) return TOWNS[k < 0.5 ? r.job.from : r.job.to];
  const [x, y] = [a.x + (b.x - a.x) * k, a.y! + (b.y! - a.y!) * k];
  const d = C.map((c) => (c.x === undefined ? 1e9 : Math.hypot(c.x - x, c.y! - y)));
  return TOWNS[d.indexOf(Math.min(...d))];
}
/** uma linha: com quem está e onde */
function situacao(d: Desk, o: Owned): string {
  const { s } = d;
  const w = holder(s, o);
  if (w === 'eu') return t('ouro.ft.eu', 'Com você em {c}', { c: TOWNS[s.town] });
  if (w?.run) return t('ouro.ft.rua', '{n}, perto de {c}', { n: w.name, c: perto(w.run, progress(s.co, w.run).part) });
  if (condOf(o) < STOPPED) return t('ouro.ft.quebrado', 'Quebrado: conserte para rodar');
  const m = donoDe(s, o);
  return m ? t('ouro.ft.dele', 'Parado, é de {n}', { n: m.name }) : t('ouro.ft.livre', 'Parado, sem motorista');
}
export function linhaFrota(d: Desk, o: Owned): string {
  const { s } = d;
  const w = holder(s, o);
  const r = w && w !== 'eu' ? w.run : null;
  const n = repairCost(o) + (o.def ?? []).reduce((q, f) => q + (f.v ? custoDef(o, f.k) : 0), 0);
  const c = condOf(o);
  return `<button class="oe-row oe-tr${o === mine(s) ? ' eu' : ''}" data-k="rig" data-v="${o.id}">${foto(o, 56)}<span class="oe-inf2"><b>${esc(modelOf(o.m).name)}</b><small>${esc(situacao(d, o))}</small><i class="oe-pg">${r ? `<u style="width:${progress(s.co, r).part * 100}%"></u>` : `<u class="${tom(c)}" style="width:${c}%"></u>`}</i></span><span class="oe-tv"><b class="${(o.made ?? 0) < 0 ? 'neg' : 'pos'}">${dinheiro(o.made ?? 0)}</b><small>${n > 100 && !r ? `${I.wrench}${dinheiro(n)}` : `${fmt(o.km ?? 0)} km`}</small></span></button>`;
}
/** `troca` = passou a dirigir outro: veste o 3D. `mudou` = grava e redesenha */
export function openFicha(d: Desk, o: Owned, on: { troca(): void; mudou(): void }): void {
  const { s } = d;
  const m = d.modal('', 'oe-us oe-fx');
  const box = m.el.firstElementChild as HTMLElement;
  let certo = false;
  let quem = false;
  const nao = (b: HTMLElement, x: string): void => (nope(b), sfx.bump(), d.say(x, 'bad'), speak(x));
  const paga = (n: number, b: HTMLElement): boolean => {
    if (s.money < n) return nao(b, t('ouro.noMoney', 'Falta dinheiro. Faça mais um frete!')), false;
    s.money -= n;
    o.cost = (o.cost ?? 0) + n;
    audio.cash();
    sfx.fix();
    success();
    return true;
  };
  const draw = () => {
    const w = holder(s, o);
    const r = w && w !== 'eu' ? w.run : null;
    const p = r && progress(s.co, r);
    const c = repairCost(o);
    const [made, cost] = [o.made ?? 0, o.cost ?? 0];
    const dono = donoDe(s, o);
    const off = r ? ' off' : '';
    const num = (a: string, v: number, cls = '') => `<div><small>${esc(a)}</small><b class="${cls}">${dinheiro(v)}</b></div>`;
    const op = (x: Driver | null) => `<button class="oe-sw${(x ?? undefined) === dono ? ' on' : ''}" data-k="dar" data-v="${x?.id ?? 0}">${x ? face(x.face, 34) : I.close}<span><b>${esc(x ? x.name : t('ouro.ft.ninguem', 'Ninguém'))}</b>${x ? stars(starsOf(x.care)) : ''}</span></button>`;
    const km = r ? paperOf(r.job) : 0;
    box.innerHTML = `<button class="oe-x" data-k="x" aria-label="${esc(t('ouro.close', 'Fechar'))}">${I.close}</button>
      <div class="oe-ug"><div class="oe-fa">${foto(o, 112)}<h3>${esc(modelOf(o.m).name)}</h3><small>${fmt(o.km ?? 0)} km · ${statsOf(o).cv} cv</small><small class="s">${esc(situacao(d, o))}</small>${r && p ? `<i class="oe-pg"><u style="width:${p.part * 100}%"></u></i><small>${esc(TOWNS[r.job.from])} → ${esc(TOWNS[r.job.to])}</small><small>${fmt(km * p.part)} / ${fmt(km)} km · ${esc(t('ouro.s.back2', 'Volta em {n}', { n: span(p.left / 60000) }))}</small>` : ''}</div>
      <div class="oe-ud"><div class="oe-uv"><div class="oe-fn">${num(t('ouro.ft.rendeu', 'Rendeu'), made, made < 0 ? 'neg' : 'pos')}${num(t('ouro.ft.gastou', 'Consertos'), cost)}${num(t('ouro.ft.sobra', 'Sobrou'), made - cost, made < cost ? 'neg' : 'pos')}${num(t('ouro.ft.vale', 'Vale'), venda(o))}</div>
      <button class="oe-fm2" data-k="quem">${dono ? face(dono.face, 28) : I.crew}<span>${esc(dono ? t('ouro.ft.mot', 'Motorista: {n}', { n: dono.name }) : t('ouro.ft.semMot', 'Sem motorista fixo'))}</span><b>${esc(quem ? t('ouro.d.done', 'Pronto') : t('ouro.ft.trocar', 'Trocar'))}</b></button>
      ${quem ? `<div class="oe-fq">${op(null)}${s.co.staff.map(op).join('')}</div>` : `${barras(wearOf(o))}${(o.def ?? []).filter((q) => q.v).map((q) => `<div class="oe-fd">${I.wrench}<span><b>${esc(defNome(q.k))}</b><small>${esc(defFaz(q.k))}</small></span>${q.k === 'km' || r ? '' : `<button class="oe-take fix" data-k="def" data-v="${q.k}">${dinheiro(custoDef(o, q.k))}</button>`}</div>`).join('')}`}</div>
      <div class="oe-uf">${w === 'eu' ? `<span class="oe-bom">${I.check}${esc(t('ouro.ft.voce', 'Você dirige este'))}</span>` : `<button class="oe-buy${r ? ' poor' : ''}" data-k="dirigir">${esc(t('ouro.ft.dirigir', 'Dirigir'))}</button><button class="oe-dl${off}" data-k="mandar"><span>${esc(t('ouro.ft.mandar', 'Mandar em frete'))}</span></button>`}${c ? `<button class="oe-dl${off}" data-k="fix">${I.wrench}<span>${dinheiro(c)}</span></button>` : ''}<button class="oe-dl${vende(s, o) ? ' off' : ''}" data-k="vende"><span>${esc(certo ? t('ouro.sure', 'Tem certeza?') : t('ouro.ft.vender', 'Vender'))}</span></button></div></div></div>`;
    faces(box);
  };
  draw();
  const tic = setInterval(() => {
    if (!box.isConnected) return clearInterval(tic);
    const w = holder(s, o);
    if (w && w !== 'eu' && !quem) draw();
  }, 2000);
  const mudou = () => (on.mudou(), draw());
  taps(m.el, (k, v, b) => {
    const w = holder(s, o);
    if (k !== 'vende') certo = false;
    if (k === 'x') return m.close();
    if (k === 'quem') {
      if (!s.co.staff.length) return nao(b, t('ouro.y.staff', 'Contrate um motorista primeiro.'));
      quem = !quem;
      return draw();
    }
    if (k === 'dar') {
      const q = s.co.staff.find((x) => x.id === Number(v)) ?? null;
      entrega(s, o, q);
      quem = false;
      sfx.pick();
      if (q) speak(q.name);
      return mudou();
    }
    if (w && w !== 'eu') return nao(b, t('ouro.y.with', 'Está na estrada com {n}.', { n: w.name }));
    if (k === 'dirigir') {
      if (!assume(s, o)) return;
      sfx.thunk();
      on.troca();
      d.say(t('ouro.ft.agora', 'Agora você dirige o {n}!', { n: modelOf(o.m).name }));
      return mudou();
    }
    if (k === 'mandar') {
      if (condOf(o) < STOPPED) return nao(b, t('ouro.y.broken', 'O caminhão livre está quebrado. Conserte!'));
      if (!s.co.staff.some((x) => !x.run)) return nao(b, s.co.staff.length ? t('ouro.y.busy', 'Todos os motoristas estão na estrada.') : t('ouro.y.staff', 'Contrate um motorista primeiro.'));
      m.close();
      return openSend(d, { rig: o, who: donoDe(s, o) });
    }
    if (k === 'fix') return paga(repairCost(o), b) ? (fixAll(o), mudou()) : undefined;
    if (k === 'def') return paga(custoDef(o, v as DefK), b) ? (sara(o, v as DefK), mudou()) : undefined;
    if (k === 'vende') {
      const y = vende(s, o);
      if (y) return nao(b, y === 'unico' ? t('ouro.ft.unico', 'É o seu único caminhão. Compre outro antes.') : t('ouro.ft.seu', 'Você está com ele. Passe a dirigir outro antes.'));
      if (!certo) return (certo = true), draw();
      const n = vender(s, o);
      if (!n) return;
      audio.cash();
      success();
      d.say(t('ouro.ft.vendeu', 'Vendido por {n}', { n: dinheiro(n) }));
      m.close();
      on.mudou();
    }
  });
}
