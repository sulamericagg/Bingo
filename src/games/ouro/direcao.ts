/* ============================================================
 *  DIREÇÃO NO TOQUE: volante que gira de verdade ou dois botões. A pessoa troca nos Ajustes (vale na hora).
 *  VOLANTE: a bola amarela fica embaixo do dedo, por cima, pelo lado ou por baixo, e o volante gira o mesmo tanto que o
 *  dedo girou em volta do centro: duas voltas inteiras até o batente (ou menos, nos Ajustes). Passou do batente, a mão escorrega no aro: voltou o dedo, já volta a virar.
 *  BOTÕES: segurar vira aos poucos; soltar volta ao centro. Pode escorregar de um botão para o outro sem levantar o dedo.
 *    const d = new Direcao(root, { zona: () => bool });   d.read(teclado?)  −1 (esquerda) … 1 (direita), uma vez por quadro
 * ============================================================ */
import { tap } from '../../core/haptics';
import { edges } from '../../ui/touch';
import { surfaceOf, type TouchClaimer } from '../../ui/touch/surface';
import { padStick, vin } from '../../ui/input/state';

export type Modo = 'volante' | 'botoes';
const KEY = 'bw-ouro-direcao';
export function modoDirecao(): Modo {
  try {
    return localStorage.getItem(KEY) === 'botoes' ? 'botoes' : 'volante';
  } catch {
    return 'volante';
  }
}
export function trocaDirecao(m: Modo): void {
  try {
    localStorage.setItem(KEY, m);
  } catch {
    /* sem memória no aparelho: vale até fechar */
  }
  window.dispatchEvent(new Event(KEY));
}
/** voltas do volante até o batente: 2 = caminhão de verdade (preciso); meia = responde com pouco dedo */
export const VOLTAS = [2, 1, 0.5] as const;
const KV = 'bw-ouro-voltas';
export function voltas(): number {
  try {
    const v = Number(localStorage.getItem(KV));
    return (VOLTAS as readonly number[]).includes(v) ? v : 2;
  } catch {
    return 2;
  }
}
export function trocaVoltas(v: number): void {
  try {
    localStorage.setItem(KV, String(v));
  } catch {
    /* sem memória no aparelho */
  }
  window.dispatchEvent(new Event(KEY));
}
const RAD = 180 / Math.PI;
const volta = (g: number) => ((((g + 180) % 360) + 360) % 360) - 180;
const ARO = `<svg class="ot-aro" viewBox="-70 -70 140 140" fill="none" aria-hidden="true"><circle r="57" stroke="currentColor" stroke-width="13"/><path d="M-51-4C-34-2-28-8-17-10L-15 10C-28 6-38 6-51 6zM51-4C34-2 28-8 17-10L15 10C28 6 38 6 51 6zM-7 14L-5 51H5L7 14z" fill="currentColor"/><circle r="16" fill="currentColor"/><path d="M-2-63h4v12h-4z" fill="#fff"/></svg><i class="ot-bola"></i>`;
const SETA = (d: string, c: string) => `<i class="ot-vira ${c}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg></i>`;

const KC = 'bw-ouro-camera';
/** câmera no dedo: `sens` 0,3..2; `inv` = cima e baixo trocados na cabine, `invF` = por fora. Padrão: dedo para baixo, olhar para baixo, nas duas */
export const camera = ((): { sens: number; inv: boolean; invF: boolean } => {
  try {
    const o = JSON.parse(localStorage.getItem(KC) ?? '{}') as { sens?: unknown; inv?: unknown; invF?: unknown };
    return { sens: typeof o.sens === 'number' && o.sens >= 0.3 && o.sens <= 2 ? o.sens : 1, inv: o.inv === true, invF: o.invF === true };
  } catch {
    return { sens: 1, inv: false, invF: false };
  }
})();
export function guardaCamera(): void {
  try {
    localStorage.setItem(KC, JSON.stringify(camera));
  } catch {
    /* sem memória no aparelho */
  }
}
const KS = 'bw-ouro-setas';
/** setas pintadas no chão: desligadas, a não ser que a pessoa peça nos Ajustes */
let setas = ((): boolean => {
  try {
    return localStorage.getItem(KS) === '1';
  } catch {
    return false;
  }
})();
export const setasNoChao = (): boolean => setas;
export function trocaSetas(): void {
  setas = !setas;
  try {
    localStorage.setItem(KS, setas ? '1' : '0');
  } catch {
    /* sem memória no aparelho */
  }
}
export class Direcao implements TouchClaimer {
  readonly priority = 11;
  readonly el = document.createElement('div');
  private modo = modoDirecao();
  private pid = -1;
  private cx = 0;
  private cy = 0;
  private R = 70;
  /** giro do volante e lugar da bola no aro (graus; 0 = em cima, horário) */
  giro = 0;
  bola = 0;
  private dedo = 0;
  private lado = 0;
  private cur = 0;
  private last = 0;
  private on = true;
  private visto = '';
  private batente = 720;
  /** 0..1: quanto do esterço vale nesta velocidade (o jogo põe por quadro). Correndo, menos volante já vira tudo */
  curso = 1;
  constructor(
    private surface: HTMLElement,
    private pode: () => boolean,
  ) {
    this.el.className = 'h3-wheel ot-dir';
    surface.appendChild(this.el);
    surfaceOf(surface).add(this);
    window.addEventListener('resize', this.layout);
    window.addEventListener(KEY, this.troca);
    this.troca();
  }
  private troca = (): void => {
    this.modo = modoDirecao();
    this.batente = voltas() * 360;
    this.up();
    this.giro = this.bola = 0;
    this.visto = '';
    this.el.dataset.modo = this.modo;
    this.el.innerHTML = this.modo === 'volante' ? ARO : SETA('M15.500 4 7 12l8.500 8z', 'e') + SETA('M8.500 4 17 12l-8.500 8z', 'd');
    this.layout();
  };
  layout = (): void => {
    const E = edges();
    const h = this.surface.clientHeight;
    const m = Math.min(h, this.surface.clientWidth);
    this.R = Math.round(Math.max(60, Math.min(92, m * 0.2)));
    this.cx = E.l + this.R + 10;
    this.cy = h - E.b - this.R - 6;
    this.el.style.transform = `translate(${this.cx}px,${this.cy}px)`;
    this.el.style.setProperty('--r', this.R + 'px');
  };
  wants(e: PointerEvent, x: number, y: number): boolean {
    if (!this.on || this.pid >= 0 || e.pointerType === 'mouse' || !this.pode()) return false;
    const [dx, dy] = [x - this.cx, y - this.cy];
    return this.modo === 'volante' ? Math.hypot(dx, dy) < this.R * 1.55 : Math.abs(dx) < this.R * 1.5 && dy > -this.R * 0.8;
  }
  down(e: PointerEvent, x: number, y: number): void {
    this.pid = e.pointerId;
    this.el.classList.add('on');
    tap('light');
    if (this.modo === 'botoes') return this.aperta(x);
    this.dedo = this.bola = this.angulo(x, y);
  }
  private angulo(x: number, y: number): number {
    return Math.atan2(x - this.cx, this.cy - y) * RAD;
  }
  /** giro que já dá o esterço todo agora */
  private get fim(): number {
    return this.batente * Math.max(0.3, Math.min(1, this.curso));
  }
  private aperta(x: number): void {
    const l = x < this.cx ? -1 : 1;
    if (l !== this.lado) (this.lado = l), tap('light');
  }
  move(_e: PointerEvent, x: number, y: number): void {
    if (this.modo === 'botoes') return this.aperta(x);
    const a = this.angulo(x, y);
    // no miolo um milímetro vira meia volta: ali o dedo quase não gira o volante
    const k = Math.min(1, Math.hypot(x - this.cx, y - this.cy) / (this.R * 0.35));
    const B = this.fim;
    this.giro = Math.max(-B, Math.min(B, this.giro + volta(a - this.dedo) * k * k));
    this.dedo = this.bola = a;
  }
  up(): void {
    if (this.pid >= 0) this.bola = volta(this.bola - this.giro) + this.giro;
    this.pid = -1;
    this.lado = 0;
    this.el.classList.remove('on');
  }
  read(force?: number): number {
    if (!this.on) return 0;
    const now = performance.now();
    vin.joyReadAt = now;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    let fora = force;
    if (this.pid < 0 && force === undefined) {
      const p = padStick('left');
      if (p) fora = Math.abs(p.x) < 0.08 ? 0 : p.x * (0.6 + 0.4 * Math.abs(p.x));
    }
    if (this.modo === 'volante' && fora === undefined) {
      if (this.pid < 0) {
        // solto: o volante volta ao centro e a bola volta para cima dele
        const k = Math.exp(-dt * 7.5);
        this.giro *= k;
        this.bola *= k;
        if (Math.abs(this.giro) < 0.4) this.giro = 0;
        if (Math.abs(this.bola) < 0.4) this.bola = 0;
      }
      this.cur = Math.max(-1, Math.min(1, this.giro / this.fim));
    } else {
      const t = fora ?? this.lado;
      // botão: vira firme e volta mais rápido do que vira; teclado e controle usam o mesmo passo
      const v = dt * (t === 0 || t * this.cur < 0 ? 4.2 : 2.3);
      this.cur = fora !== undefined && !Number.isInteger(fora) ? this.cur + (fora - this.cur) * (1 - Math.exp(-dt * 20)) : this.cur + Math.max(-v, Math.min(v, t - this.cur));
      this.giro = this.bola = this.modo === 'volante' ? this.cur * this.fim : 0;
    }
    this.pinta();
    return this.cur;
  }
  private pinta(): void {
    const v = this.modo === 'volante' ? `${this.giro.toFixed(1)}|${this.bola.toFixed(1)}` : String(this.lado);
    if (v === this.visto) return;
    this.visto = v;
    const [a, b] = this.el.children as unknown as HTMLElement[];
    if (this.modo === 'volante') {
      a.style.transform = `rotate(${this.giro}deg)`;
      b.style.transform = `rotate(${this.bola}deg) translateY(calc(var(--r) * -.864))`;
    } else {
      a.classList.toggle('dn', this.lado < 0);
      b.classList.toggle('dn', this.lado > 0);
    }
  }
  setEnabled(on: boolean): void {
    if (this.on === on) return;
    this.on = on;
    this.el.hidden = !on;
    this.up();
    this.giro = this.bola = this.cur = 0;
    if (on) this.layout();
  }
  destroy(): void {
    window.removeEventListener('resize', this.layout);
    window.removeEventListener(KEY, this.troca);
    surfaceOf(this.surface).remove(this);
    this.el.remove();
  }
}
