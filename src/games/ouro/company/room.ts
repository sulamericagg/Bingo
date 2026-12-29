/* ============================================================
 *  OURO TRUCK — SALA DE ESPERA do comboio: carga, destino, km e ganho à esquerda; à direita os jogadores entrando
 *  um a um (rosto, nome, empresa, caminhão); em cima o relógio e Cancelar. Encheu, sai na hora; senão, no fim
 *  dos 45 s. Só desenha: quem manda é o mural (feed.ts). Nunca inventa jogador.
 *    const r = new Room(host, { job, me, sub, cancel });  r.set(quem);  r.clock(s);  r.close();
 * ============================================================ */
import { sfx } from '../../../3d/common/sfx';
import { t } from '../../../i18n';
import { paperOf, TOWNS, type Job } from '../freight';
import { host } from '../host';
import { cargoName, cargoPic } from './cargo3d';
import { CREW_MAX, type Mate } from './market';
import { truckPic } from './parts3d';
import { modelOf } from './trucks';
import { COIN, esc, fmt, h, I, taps } from './ui';

export interface RoomOn {
  job: Job;
  /** meu id no mural */
  me: string;
  cancel(): void;
}
export class Room {
  readonly el: HTMLElement;
  private rows = new Map<string, HTMLElement>();
  private list: HTMLElement;
  private shown = '';
  constructor(
    host: HTMLElement,
    private o: RoomOn,
  ) {
    const j = o.job;
    const line = (a: string, b: string) => `<dt>${esc(a)}:</dt><dd>${b}</dd>`;
    this.el = h(
      'oe-room',
      `<div class="oe-rw" data-touch-ignore><div class="oe-rt"><b>${esc(t('ouro.r.wait', 'Esperando outros jogadores'))}</b><div>${I.clock}<i>45</i><button data-k="cancel">${esc(t('ouro.r.cancel', 'Cancelar'))}</button></div></div>
      <div class="oe-rl"><div class="oe-rc">${cargoPic(j.leva ?? j.cargo, 128)}</div><dl>${line(t('ouro.r.firm', 'Empresa'), esc(j.firm ?? ''))}${line(t('ouro.r.to', 'Entrega'), `${esc(TOWNS[j.to])} / ${fmt(paperOf(j))} km`)}${line(t('ouro.r.cargo', 'Carga'), esc(cargoName(j.leva ?? j.cargo)))}${line(t('ouro.r.pay', 'Ganho'), `${fmt(j.pay)}${COIN}`)}</dl></div>
      <div class="oe-rr"><p>${esc(t('ouro.r.total', 'Total de jogadores'))}<b>0</b></p><div class="oe-rp"></div></div></div>`,
    );
    this.list = this.el.querySelector('.oe-rp')!;
    taps(this.el, (k) => k === 'cancel' && o.cancel());
    host.appendChild(this.el);
  }
  /** quem está na sala, em ordem de chegada: os novos entram um de cada vez */
  set(who: Mate[]): void {
    for (const [id, e] of this.rows)
      if (!who.some((w) => w.id === id)) {
        this.rows.delete(id);
        e.classList.add('out');
        setTimeout(() => e.remove(), 260);
      }
    let late = 0;
    for (const w of who.slice(0, CREW_MAX)) {
      if (this.rows.has(w.id)) continue;
      const mine = w.id === this.o.me;
      const m = modelOf(w.truck);
      const e = h('oe-rm', `<span class="oe-fc"></span><em></em><div><b></b><small>${esc(t('ouro.slot', 'Transportadora {n}', { n: w.firm }))}</small></div>${truckPic(m.id, 44)}<div class="tk"><small>${esc(MAKER[m.id] ?? '')}</small><span>${esc(m.name)}</span></div>`);
      e.querySelector('b')!.textContent = w.name || t('ouro.r.you', 'Você');
      e.querySelector('.oe-fc')!.appendChild(mine ? host().cast.me(34) : host().cast.player(w.skin, 34));
      e.classList.toggle('me', mine);
      e.style.animationDelay = `${late}ms`;
      this.rows.set(w.id, e);
      this.list.appendChild(e);
      setTimeout(() => e.isConnected && (sfx.pop(), (this.list.scrollTop = e.offsetTop)), late + 60);
      late += 220;
    }
    this.el.querySelector('.oe-rr p b')!.textContent = String(who.length);
  }
  clock(s: number): void {
    const n = String(Math.max(0, Math.ceil(s)));
    if (n === this.shown) return;
    this.shown = n;
    const e = this.el.querySelector('.oe-rt i')!;
    e.textContent = n;
    e.classList.toggle('hot', Number(n) <= 5);
    if (Number(n) <= 3 && Number(n) > 0) sfx.click();
  }
  /** encheu ou o tempo acabou: trava os botões e avisa */
  leave(text: string, lock = true): void {
    this.el.querySelector('.oe-rt>b')!.textContent = text;
    this.el.querySelector<HTMLButtonElement>('.oe-rt button')!.disabled = lock;
  }
  close(): void {
    this.el.remove();
  }
}
/** fábricas inventadas */
const MAKER: Record<string, string> = { carcara: 'Gavião', bicudo: 'Serrana', cometa: 'Estelar', trovao: 'Gavião', coronel: 'Serrana', toco: 'Estelar' };
