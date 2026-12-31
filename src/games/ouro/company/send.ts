/* OURO TRUCK — MANDAR MOTORISTA: escolhe o frete, quem vai e com qual caminhão. Quem não pode ir aparece apagado,
 * com o motivo. Serve para a janela do clima (frete já escolhido) e para a aba Empresa (motorista já escolhido). */
import { audio } from '../../../core/audio';
import { success } from '../../../core/haptics';
import { sfx } from '../../../3d/common/sfx';
import { t } from '../../../i18n';
import { speak } from '../../voo/voice';
import { paperOf, TOWNS, type Job } from '../freight';
import { host } from '../host';
import { cargoName, cargoPic } from './cargo3d';
import type { Lot } from './market';
import { truckPic } from './parts3d';
import { NV_MOT, puxa, sabe } from './nivel';
import { condOf, doDe, freeDrivers, freeTrucks, holder, progress, quote, runMin, send, starsOf, STOPPED, whyNot, type Driver, type Why } from './staff';
import { modelOf, type Owned } from './trucks';
import { COIN, esc, fmt, I, nope, taps, type Desk } from './ui';

/** 95 min → 1h35 */
export const span = (min: number): string => {
  const m = Math.max(1, Math.ceil(min));
  return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m} min`;
};
/** o motivo, em palavras de quem acabou de aprender a ler */
export function whyText(d: Desk, w: Why): string {
  const n = d.s.fleet.length;
  return {
    '': '',
    equipe: t('ouro.y.staff', 'Contrate um motorista primeiro.'),
    ocupados: t('ouro.y.busy', 'Todos os motoristas estão na estrada.'),
    caminhao: n === 1 ? t('ouro.y.truck1', 'Falta caminhão: o seu está com você.') : t('ouro.y.truck', 'Falta caminhão: os {n} estão em uso.', { n }),
    quebrado: t('ouro.y.broken', 'O caminhão livre está quebrado. Conserte!'),
  }[w];
}
export const stars = (n: number): string => `<span class="oe-st">${I.star.repeat(n)}</span>`;
export const face = (n: number | 'sec' | 'conta', sz = 38): string => `<span class="oe-fc" data-face="${n}" data-sz="${sz}" style="width:${sz}px;height:${sz}px"></span>`;
/** põe os rostos onde o texto deixou lugar */
export const faces = (el: HTMLElement): void =>
  el.querySelectorAll<HTMLElement>('[data-face]').forEach((e) => {
    const z = Number(e.dataset.sz);
    e.replaceChildren(e.dataset.face === 'sec' ? host().cast.staff('secretaria', z) : e.dataset.face === 'conta' ? host().cast.staff('contador', z) : host().cast.driver(Number(e.dataset.face), z));
  });

export function openSend(d: Desk, o: { job?: Job; lot?: Lot; who?: Driver; rig?: Owned }): void {
  const { s } = d;
  const jobs = o.job ? [{ job: o.job, lot: o.lot }] : d.board();
  let pick = jobs[0];
  let who: Driver | undefined = o.who && !o.who.run ? o.who : freeDrivers(s.co)[0];
  const livre = (q?: Owned) => (q && freeTrucks(s).includes(q) ? q : undefined);
  // cada motorista sai no caminhão dele, se estiver parado
  let rig: Owned | undefined = livre(o.rig) ?? livre(who && doDe(s, who)) ?? freeTrucks(s).find((q) => !q.drv) ?? freeTrucks(s)[0];
  let busy = false;
  const m = d.modal('', 'oe-sd');
  const state = (q: Owned): string => {
    const w = holder(s, q);
    return w === 'eu' ? t('ouro.y.you', 'com você') : w ? w.name : condOf(q) < STOPPED ? t('ouro.y.fix', 'quebrado') : '';
  };
  const draw = () => {
    const why = whyNot(s);
    const free = freeTrucks(s);
    // bitrem e tritrem: carteira do motorista e caminhão que puxe
    const no = !pick || !who || !rig ? '' : !sabe(who, pick.job) ? t('ouro.tr.mot', '{n} precisa do nível {k} para este frete.', { n: who.name, k: NV_MOT[pick.job.rigs!] }) : !puxa(rig, pick.job) ? t('ouro.tr.nao', 'Este caminhão não puxa este frete.') : '';
    const q = who && rig && pick && !no ? quote(s.co, who, rig, pick.job) : null;
    const box = m.el.firstElementChild as HTMLElement;
    const keep = [...box.querySelectorAll<HTMLElement>('.oe-ln')].map((e) => e.scrollLeft);
    box.innerHTML = `<button class="oe-x" data-k="x" aria-label="${esc(t('ouro.close', 'Fechar'))}">${I.close}</button><h3>${esc(t('ouro.s.send1', 'Mandar motorista'))}</h3>
      <div class="oe-sg"><div class="oe-sl">
      <div class="oe-ln">${jobs.map((j, i) => `<button class="oe-sj${j === pick ? ' on' : ''}" data-k="job" data-v="${i}"${o.job ? ' disabled' : ''}>${cargoPic(j.job.leva ?? j.job.cargo, 40)}<span><b>${esc(j.job.rigs ? (j.job.rigs === 2 ? t('ouro.tr.bi', 'Bitrem') : t('ouro.tr.tri', 'Tritrem')) : cargoName(j.job.leva ?? j.job.cargo))}</b><small>${esc(TOWNS[j.job.to])}</small><small>${fmt(paperOf(j.job))} km</small></span></button>`).join('')}</div>
      <div class="oe-ln">${s.co.staff.map((w) => `<button class="oe-sw${w === who ? ' on' : ''}" data-k="who" data-v="${w.id}"${w.run ? ' disabled' : ''}>${face(w.face, 36)}<span><b>${esc(w.name)}</b>${w.run ? `<small>${I.clock}${span(progress(s.co, w.run).left / 60000)}</small>` : stars(starsOf(w.care))}</span></button>`).join('')}${s.co.staff.length ? '' : `<p>${esc(whyText(d, 'equipe'))}</p>`}</div>
      <div class="oe-ln">${s.fleet.map((q) => `<button class="oe-opt big${q === rig ? ' on' : ''}" data-k="rig" data-v="${q.id}"${free.includes(q) ? '' : ' disabled'}>${truckPic(q.m, 58)}<span>${esc(state(q) || modelOf(q.m).name)}</span></button>`).join('')}</div></div>
      <div class="oe-sr">${q ? `<p>${I.clock}<b>${span(runMin(pick.job))}</b></p><p class="big">+${fmt(q.net)}${COIN}</p><small>${esc(t('ouro.s.x2', 'Leva o dobro do seu tempo, mesmo com o jogo fechado.'))}</small><button class="oe-go" data-k="go">${esc(t('ouro.s.go', 'Mandar'))}</button>` : `<small class="oe-yy">${esc(no || whyText(d, why) || t('ouro.y.job', 'Nenhum frete agora. Espere um pouco.'))}</small><button class="oe-go" data-k="firm">${esc(t('ouro.y.go', 'Resolver'))}</button>`}</div></div>`;
    faces(box);
    box.querySelectorAll<HTMLElement>('.oe-ln').forEach((e, i) => (e.scrollLeft = keep[i] ?? 0));
  };
  draw();
  taps(m.el, (k, v, b) => {
    if (k === 'x') return m.close();
    if (k === 'firm') {
      m.close();
      return d.go('empresa');
    }
    if (k === 'job') pick = jobs[Number(v)];
    else if (k === 'who') {
      who = s.co.staff.find((w) => w.id === Number(v));
      if (who) (speak(who.name), (rig = livre(doDe(s, who)) ?? rig));
    } else if (k === 'rig') rig = s.fleet.find((q) => q.id === Number(v));
    else if (k === 'go') {
      if (busy || !who || !rig) return;
      busy = true;
      void d.grab(pick.lot).then((ok) => {
        busy = false;
        if (!ok) return m.close();
        if (!send(s, who!, rig!, pick.job)) {
          sfx.bump();
          return nope(b);
        }
        audio.cash();
        success();
        m.close();
        const txt = t('ouro.s.went', '{n} saiu para {c}!', { n: who!.name, c: TOWNS[pick.job.to] });
        d.say(txt);
        speak(txt);
        d.sync();
        d.go('empresa');
        ask(d);
      });
      return;
    }
    draw();
  });
}
const ASKED = 'bw-ouro-aviso';
/** uma vez só, depois do primeiro envio: quer ser avisado no celular? */
function ask(d: Desk): void {
  const r = host().remind;
  try {
    if (!r || localStorage.getItem(ASKED)) return;
    localStorage.setItem(ASKED, '1');
  } catch {
    return;
  }
  const m = d.modal(`<h3>${esc(t('ouro.no.q', 'Avisar no celular quando o motorista voltar?'))}</h3><div class="oe-gos"><button class="oe-dl" data-k="no"><span>${esc(t('ouro.no.n', 'Agora não'))}</span></button><button class="oe-go" data-k="yes">${esc(t('ouro.no.y', 'Avisar'))}</button></div>`);
  taps(m.el, (k) => {
    m.close();
    if (k === 'yes') void r.ask().then((ok) => ok && d.sync(true));
  });
}
