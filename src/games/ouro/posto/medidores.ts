/* OURO TRUCK — ENERGIA E SEDE NA TELA: dois risquinhos discretos e a borda que escurece de sono. A conta é de energia.ts. */
import './posto.css';
import { t } from '../../../i18n';
import { notify } from '../../../ui/notify';
import { speak } from '../../voo/voice';
import { cansaco, gasta, type Corpo } from './energia';
import { IC } from './icones';

export class Medidores {
  readonly el = document.createElement('button');
  private sono = document.createElement('div');
  private t = 0;
  private dito = 0;
  private sede = false;
  constructor(wrap: HTMLElement, public corpo: Corpo, abre?: () => void, lugar?: HTMLElement | null) {
    this.el.className = 'op-corpo';
    this.el.setAttribute('data-touch-ignore', '');
    this.el.setAttribute('aria-label', t('ouro.p.corpo', 'Energia e sede'));
    this.el.innerHTML = `<span class="op-m">${IC.raio}<i><u></u></i></span><span class="op-m">${IC.gota}<i><u></u></i></span>`;
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    if (abre) this.el.addEventListener('click', abre);
    this.sono.className = 'op-sono';
    // ao lado da foto de quem dirige; sem ela, no canto
    wrap.append(this.sono);
    (lugar ?? wrap).append(this.el);
    this.mostra();
  }
  mostra(): void {
    const { corpo: c } = this;
    const [a, b] = this.el.querySelectorAll<HTMLElement>('.op-m');
    for (const [q, v] of [[a, c.e], [b, c.s]] as const) {
      q.querySelector('u')!.style.width = `${Math.round(v * 100)}%`;
      q.classList.toggle('baixo', v < 0.3);
    }
    this.sono.style.opacity = String(Math.min(0.9, cansaco(c) * 0.9));
  }
  /** só chama com o caminhão andando; `noite` de 0 a 1 */
  passo(dt: number, noite: number): void {
    const c = this.corpo;
    gasta(c, dt, noite);
    if ((this.t += dt) < 0.5) return;
    this.t = 0;
    this.mostra();
    const n = c.e < 0.12 ? 2 : c.e < 0.32 ? 1 : 0;
    if (n > this.dito) {
      const s = n === 2 ? t('ouro.p.sono2', 'Muito sono. Pare no posto e descanse.') : t('ouro.p.sono1', 'Bateu o cansaço. Pare no próximo posto.');
      speak(s);
      notify(s, { icon: 'warning' });
    }
    this.dito = n;
    if (c.s < 0.2 && !this.sede) {
      const s = t('ouro.p.sede', 'Sede. Tome uma água.');
      speak(s);
      notify(s, { icon: 'warning' });
    }
    this.sede = c.s < 0.25;
  }
  dispose(): void {
    this.el.remove();
    this.sono.remove();
  }
}
