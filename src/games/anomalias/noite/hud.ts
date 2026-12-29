/* NOITE — HUD: relógio + fotos que faltam, álbum, botão da foto, lanterna, porta, regra da criatura e painéis. */
import './noite.css';
import { t } from '../../../i18n';
import { bindButton, type BoundButton } from '../../../ui/touch';
import { btn, ensureHudDefs, ring } from '../../../ui/hud3d';
import { NI, iconDefs } from './icones';
import { esc } from '../core/util';
import { say } from '../core/voice';
import type { Kind } from './monstro';

export { NI };
/** troca o desenho de um botão do kit pelo nosso */
export function put(b: HTMLElement, svg: string): void {
  const old = b.querySelector('.h3-ic');
  const d = document.createElement('i');
  d.className = 'h3-ic nt-ic';
  d.innerHTML = svg;
  old ? old.replaceWith(d) : b.prepend(d);
}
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
    iconDefs();
    const e = this.el;
    e.className = 'nt h3-root';
    let n = 0;
    e.innerHTML = `<div class="nt-near"></div><div class="nt-white"></div>
<div class="nt-aim"></div><div class="nt-cap" hidden></div>
<div class="nt-top"><div class="nt-tl">${btn('sm nt-pz', 'pause', t('ano.paused', 'Pausa'))}<div class="nt-rule" hidden><i></i><span></span></div></div><div class="nt-mid"><span class="nt-clk">00:00</span><span class="nt-sl">${waves.map((w) => Array.from({ length: w }, () => `<i data-n="${n++}"></i>`).join('')).join('<b></b>')}</span></div>${btn('sm nt-al', 'film', t('ano3.album', 'Álbum: como era antes'))}</div>
<div class="nt-ba" hidden></div>
<div class="nt-say" hidden></div>
<div class="nt-br">${btn('big nt-foto', 'camera', t('ano3.foto', 'Tirar foto'), ring() + '<em></em>')}${btn('nt-luz', 'light', t('ano3.luz', 'Lanterna'))}${btn('nt-ato', 'door2', t('ano3.porta', 'Porta'), ring())}</div>
<button class="nt-bt go nt-mem" data-touch-ignore>${NI.play}<span>${esc(t('ano3.pronto', 'Já decorei!'))}</span></button><div class="nt-black on"></div>`;
    put(this.q('.nt-pz'), NI.pausa);
    put(this.q('.nt-al'), NI.album);
    put(this.q('.nt-foto'), NI.foto);
    put(this.q('.nt-luz'), NI.luz);
    put(this.q('.nt-ato'), NI.porta);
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
    if (b.dataset.i !== k) (b.dataset.i = k), put(b, k === 'chave' ? NI.chave : k === 'fecha' ? NI.porta : NI.portaAb);
    b.setAttribute('aria-label', k === 'chave' ? t('ano3.chave', 'Ligar a luz') : k === 'fecha' ? t('ano3.fecha', 'Fechar a porta') : t('ano3.abre', 'Abrir a porta'));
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
  say(s: string, ms = 2400, voice = true): void {
    const e = this.q('.nt-say');
    e.textContent = s;
    e.hidden = false;
    clearTimeout(this.sayT);
    // legenda: pequena e curta (o dono pediu a tela livre); a voz diz a frase inteira
    this.sayT = window.setTimeout(() => (e.hidden = true), Math.min(ms, 1100 + s.length * 38));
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
