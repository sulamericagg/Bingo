/* NOITE — HUD: relógio + fotos que faltam, álbum, botão da foto, lanterna, porta, regra da criatura e painéis. */
import './noite.css';
import { t } from '../../../i18n';
import { bindButton, type BoundButton } from '../../../ui/touch';
import { btn, ensureHudDefs, ring, setIcon } from '../../../ui/hud3d';
import { esc } from '../core/util';
import { say } from '../core/voice';
import type { Kind } from './monstro';

const S = (b: string) => `<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
const I = '#0c1016';
export const NI = {
  /** olhe para ele */
  comprido: S(`<circle cx="32" cy="32" r="30" fill="#ffd34a" stroke="${I}" stroke-width="3"/><path d="M8 32C17 17 47 17 56 32 47 47 17 47 8 32z" fill="#fff" stroke="${I}" stroke-width="3.500"/><circle cx="32" cy="32" r="9.500" fill="#2f6f8f" stroke="${I}" stroke-width="3"/><circle cx="32" cy="32" r="4" fill="${I}"/><circle cx="35.500" cy="28.500" r="2" fill="#fff"/>`),
  /** feche a porta */
  espreita: S(`<circle cx="32" cy="32" r="30" fill="#ffd34a" stroke="${I}" stroke-width="3"/><path d="M19 11h26v42H19z" fill="#4d7d77" stroke="${I}" stroke-width="3.500"/><path d="M25 17h14v13H25z" fill="#8fc0b8" stroke="${I}" stroke-width="2.500"/><circle cx="40" cy="36" r="2.800" fill="#ffe9a0" stroke="${I}" stroke-width="2"/><path d="M4 33h11M10 27l6 6-6 6" stroke="${I}" stroke-width="4"/>`),
  /** fique parado */
  escuta: S(`<circle cx="32" cy="32" r="30" fill="#ffd34a" stroke="${I}" stroke-width="3"/><path d="M22 34V19a3.500 3.500 0 0 1 7 0v-4a3.500 3.500 0 0 1 7 0v4a3.500 3.500 0 0 1 7 0v20c0 9-5 14-12 14-6 0-9-3-12-8l-6-10c-2-4 3-7 6-4z" fill="#f2c9a2" stroke="${I}" stroke-width="3.500"/><path d="M29 19v12M36 19v12" stroke="${I}" stroke-width="2.500"/>`),
  /** apague a lanterna */
  mariposa: S(`<circle cx="32" cy="32" r="30" fill="#ffd34a" stroke="${I}" stroke-width="3"/><g transform="rotate(-35 32 32)"><path d="M14 27h22l7-5h6v20h-6l-7-5H14z" fill="#5a6876" stroke="${I}" stroke-width="3.500"/><path d="M22 27h7v3h-7z" fill="#ffb03a"/></g><path d="M14 14l36 36" stroke="#d6301f" stroke-width="6"/>`),
  foto: S(`<rect x="7" y="18" width="50" height="35" rx="8" fill="#39434e" stroke="${I}" stroke-width="3.500"/><path d="M22 18l4-8h12l4 8" fill="#56626e" stroke="${I}" stroke-width="3.500"/><circle cx="32" cy="35" r="12" fill="#9fc6d6" stroke="${I}" stroke-width="3.500"/><circle cx="32" cy="35" r="5" fill="${I}"/>`),
  estrela: (on: boolean) => S(`<path d="M32 5l8 18 19 2-14 13 4 19-17-10-17 10 4-19L5 25l19-2z" fill="${on ? '#ffd34a' : '#2c3642'}" stroke="${I}" stroke-width="3.500"/>`),
  moeda: S(`<circle cx="32" cy="32" r="26" fill="#ffcf2e" stroke="${I}" stroke-width="3.500"/><circle cx="32" cy="32" r="16" stroke="#c97c00" stroke-width="4"/>`),
  album: S(`<g stroke="${I}" stroke-width="3.500"><path d="M14 14l30-4 5 38-30 4z" fill="#cfc4a8"/><path d="M18 12h32v40H18z" fill="#f3ecd8"/><path d="M23 17h22v22H23z" fill="#5a86a0"/></g><path d="M24 38l7-10 5 6 4-5 4 9z" fill="#2f5a3e"/><circle cx="39" cy="23" r="3" fill="#ffe9a0"/>`),
  play: S(`<path d="M20 12l32 20-32 20z" fill="currentColor"/>`),
  casa: S(`<path d="M10 32L32 12l22 20M16 28v24h32V28" stroke="currentColor" stroke-width="6"/>`),
  voz: (on: boolean) => S(`<path d="M8 24h10l14-12v40L18 40H8z" fill="currentColor"/>${on ? '<path d="M42 22c6 6 6 14 0 20M48 15c10 10 10 24 0 34" stroke="currentColor" stroke-width="5"/>' : '<path d="M42 24l14 16M56 24L42 40" stroke="#ff7a5a" stroke-width="6"/>'}`),
  seta: S(`<path d="M10 32h40M36 16l16 16-16 16" stroke="#ffd34a" stroke-width="8"/>`),
};
export const ruleText = (k: Kind): string =>
  k === 'comprido' ? t('ano3.rule.comprido', 'Só anda se você NÃO olha. Fique de olho nele!') : k === 'espreita' ? t('ano3.rule.espreita', 'Ele entra pela porta. Feche a porta!') : k === 'escuta' ? t('ano3.rule.escuta', 'Ela não vê, só escuta. Fique parado!') : t('ano3.rule.mariposa', 'Ela segue a luz. Apague a lanterna!');
export const ruleShort = (k: Kind): string => (k === 'comprido' ? t('ano3.do.comprido', 'Olhe para ele!') : k === 'espreita' ? t('ano3.do.espreita', 'Feche a porta!') : k === 'escuta' ? t('ano3.do.escuta', 'Fique parado!') : t('ano3.do.mariposa', 'Apague a luz!'));
export const whoName = (k: Kind): string => (k === 'comprido' ? t('ano3.n.comprido', 'O Comprido') : k === 'espreita' ? t('ano3.n.espreita', 'O Espreita') : k === 'escuta' ? t('ano3.n.escuta', 'A Escuta') : t('ano3.n.mariposa', 'A Mariposa'));

export interface HudCb {
  foto(): void;
  luz(): void;
  ato(down: boolean): void;
  album(): void;
  pausa(): void;
  pronto(): void;
}
export class Hud {
  readonly el = document.createElement('div');
  private q = <T extends HTMLElement>(s: string): T => this.el.querySelector<T>(s)!;
  private bs: BoundButton[] = [];
  private pan: HTMLElement | null = null;
  private onClose: (() => void) | null = null;
  private sayT = 0;
  private capT = 0;
  constructor(root: HTMLElement, cb: HudCb, waves: number[]) {
    ensureHudDefs();
    const e = this.el;
    e.className = 'nt h3-root';
    let n = 0;
    e.innerHTML = `<div class="nt-near"></div><div class="nt-white"></div>
<div class="nt-aim"></div><div class="nt-cap" hidden></div>
<div class="nt-top">${btn('sm nt-pz', 'pause', t('ano.paused', 'Pausa'))}<div class="nt-mid"><span class="nt-clk">00:00</span><span class="nt-sl">${waves.map((w) => Array.from({ length: w }, () => `<i data-n="${n++}"></i>`).join('')).join('<b></b>')}</span></div>${btn('sm blue nt-al', 'film', t('ano3.album', 'Álbum: como era antes'))}</div>
<div class="nt-rule" hidden><i></i><span></span></div><div class="nt-ba" hidden></div>
<div class="nt-say" hidden></div>
<div class="nt-br">${btn('big amber nt-foto', 'camera', t('ano3.foto', 'Tirar foto'), ring() + '<em></em>')}${btn('nt-luz', 'light', t('ano3.luz', 'Lanterna'))}${btn('green nt-ato', 'door2', t('ano3.porta', 'Porta'), ring())}</div>
<button class="nt-bt go nt-mem" data-touch-ignore>${NI.play}<span>${esc(t('ano3.pronto', 'Já decorei!'))}</span></button><div class="nt-black on"></div>`;
    this.q('.nt-al').innerHTML = NI.album.replace('<svg', '<svg class="h3-ic"');
    root.appendChild(e);
    const b = (s: string, o: Parameters<typeof bindButton>[1], k = '') => {
      const x = this.q(s);
      if (k) x.dataset.k = k;
      this.bs.push(bindButton(x, o));
    };
    b('.nt-foto', { onPress: cb.foto, haptic: 'medium' }, 'F');
    b('.nt-luz', { onPress: cb.luz }, 'Q');
    b('.nt-ato', { onPress: () => cb.ato(true), onRelease: () => cb.ato(false) }, 'E');
    b('.nt-pz', { onPress: cb.pausa });
    b('.nt-al', { onPress: cb.album });
    b('.nt-mem', { onPress: cb.pronto });
    this.act(null);
  }
  get open(): boolean {
    return !!this.pan;
  }
  phase(mem: boolean): void {
    this.q('.nt-mem').hidden = !mem;
    this.q('.nt-br').hidden = mem;
    this.q('.nt-aim').hidden = mem;
  }
  black(on: boolean, ms = 500): void {
    const b = this.q('.nt-black');
    b.style.transitionDuration = ms + 'ms';
    b.classList.toggle('on', on);
  }
  white(soft: boolean): void {
    const w = this.q('.nt-white');
    w.classList.toggle('soft', soft);
    w.classList.add('on');
    void w.offsetWidth;
    setTimeout(() => w.classList.remove('on'), 60);
  }
  clock(k: number): void {
    const m = Math.round(k * 360);
    this.q('.nt-clk').textContent = `${String((m / 60) | 0).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  }
  slot(n: number, img: string | null, now = false): void {
    const i = this.q(`.nt-sl i[data-n="${n}"]`);
    if (!i) return;
    i.classList.toggle('on', !!img);
    i.classList.toggle('now', now);
    i.style.backgroundImage = img ? `url(${img})` : '';
  }
  charge(n: number, max: number, k: number): void {
    const b = this.q('.nt-foto');
    b.classList.toggle('no', n < 1);
    b.querySelector('em')!.textContent = String(n);
    const r = b.querySelector<HTMLElement>('.h3-ring')!;
    r.hidden = n >= max;
    r.style.setProperty('--v', k.toFixed(2));
  }
  aim(on: boolean): void {
    this.q('.nt-aim').classList.toggle('on', on);
  }
  hot(on: boolean): void {
    this.q('.nt-foto').classList.toggle('hot', on);
  }
  light(on: boolean, hot = false): void {
    this.q('.nt-luz').classList.toggle('on', on);
    this.q('.nt-luz').classList.toggle('hot', hot);
  }
  act(k: 'fecha' | 'abre' | 'chave' | null, hold = 0, hot = false): void {
    const b = this.q('.nt-ato');
    b.hidden = !k;
    if (!k) return;
    setIcon(b, k === 'chave' ? 'bolt' : 'door2', k === 'chave' ? t('ano3.chave', 'Ligar a luz') : k === 'fecha' ? t('ano3.fecha', 'Fechar a porta') : t('ano3.abre', 'Abrir a porta'));
    b.classList.toggle('hot', hot);
    const r = b.querySelector<HTMLElement>('.h3-ring')!;
    r.hidden = hold <= 0;
    r.style.setProperty('--v', hold.toFixed(2));
  }
  rule(k: Kind | null, bad = false): void {
    const r = this.q('.nt-rule');
    r.hidden = !k;
    if (!k) return;
    r.classList.toggle('bad', bad);
    if (r.dataset.k !== k) {
      r.dataset.k = k;
      r.querySelector('i')!.innerHTML = NI[k];
      r.querySelector('span')!.textContent = ruleShort(k);
    }
  }
  near(k: number): void {
    this.q('.nt-near').style.opacity = k.toFixed(2);
  }
  say(s: string, ms = 4200, voice = true): void {
    const e = this.q('.nt-say');
    e.textContent = s;
    e.hidden = false;
    clearTimeout(this.sayT);
    this.sayT = window.setTimeout(() => (e.hidden = true), ms);
    if (voice) say(s, { urgent: true });
  }
  /** legenda do som: aparece do lado de onde vem */
  cap(s: string, side: number): void {
    const e = this.q('.nt-cap');
    e.textContent = s;
    e.className = 'nt-cap ' + (side < -0.35 ? 'l' : side > 0.35 ? 'r' : '');
    e.hidden = false;
    clearTimeout(this.capT);
    this.capT = window.setTimeout(() => (e.hidden = true), 1700);
  }
  beforeAfter(a: string | null, b = ''): void {
    const e = this.q('.nt-ba');
    e.hidden = !a;
    if (a) e.innerHTML = `<div class="nt-pol"><img src="${a}" alt="">${esc(t('ano3.antes', 'Antes'))}</div><i style="width:38px;height:38px;display:block">${NI.seta}</i><div class="nt-pol b"><img src="${b}" alt="">${esc(t('ano3.agora', 'Agora'))}</div>`;
  }
  fly(img: string, n: number): void {
    const f = document.createElement('div');
    f.className = 'nt-pol nt-fly';
    f.innerHTML = `<img src="${img}" alt="">`;
    this.el.appendChild(f);
    const to = this.q(`.nt-sl i[data-n="${n}"]`)?.getBoundingClientRect(),
      fr = f.getBoundingClientRect();
    setTimeout(() => {
      if (to) f.style.transform = `translate(${to.left + to.width / 2 - fr.left - fr.width / 2}px,${to.top + to.height / 2 - fr.top - fr.height / 2}px) scale(.12) rotate(-12deg)`;
      f.style.opacity = '.4';
    }, 720);
    setTimeout(() => {
      f.remove();
      this.slot(n, img);
    }, 1480);
  }
  /** painel por cima de tudo; botões com data-a="x" chamam act.x e fecham */
  panel(html: string, act: Record<string, (() => void) | undefined>, onClose?: () => void, cls = ''): HTMLElement {
    this.close(true);
    const p = document.createElement('div');
    p.className = 'nt-pan';
    p.setAttribute('data-touch-ignore', '');
    p.innerHTML = `<div class="nt-card ${cls}">${html}</div>`;
    p.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
      if (!b) return;
      const f = act[b.dataset.a!];
      if (b.dataset.keep === undefined) this.close();
      f?.();
    });
    this.el.appendChild(p);
    this.pan = p;
    this.onClose = onClose ?? null;
    return p;
  }
  close(silent = false): void {
    if (!this.pan) return;
    this.pan.remove();
    this.pan = null;
    const f = this.onClose;
    this.onClose = null;
    if (!silent) f?.();
  }
  dispose(): void {
    clearTimeout(this.sayT);
    clearTimeout(this.capT);
    this.bs.forEach((b) => b.destroy());
    this.el.remove();
  }
}
