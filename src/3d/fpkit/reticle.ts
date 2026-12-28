/* ============================================================
 *  FPKIT — mira no centro da tela: um ponto pequeno com contorno (aparece em céu claro e em mato).
 *    'off'  escondida · 'idle' ponto fraco (nada ao alcance) · 'aim' ponto cheio (a ação cai aqui)
 *    'hot'  aro em volta (alvo que responde: pegar, encher, abrir)
 *  Só opacidade e escala: não desloca nada na tela e não recebe toque.
 * ============================================================ */
export type ReticleState = 'off' | 'idle' | 'aim' | 'hot';

const CSS = `
.fp-ret{position:absolute;left:50%;top:50%;width:0;height:0;pointer-events:none;z-index:12;transition:opacity .12s}
.fp-ret i,.fp-ret b{position:absolute;box-sizing:border-box;border-radius:50%;transition:transform .12s,opacity .12s}
.fp-ret i{width:7px;height:7px;margin:-3.5px 0 0 -3.5px;background:#fff;box-shadow:0 0 0 1.6px rgba(10,8,6,.72)}
.fp-ret b{width:26px;height:26px;margin:-13px 0 0 -13px;border:2.5px solid var(--c,#fff);box-shadow:0 0 0 1.5px rgba(10,8,6,.55),inset 0 0 0 1.5px rgba(10,8,6,.55);opacity:0;transform:scale(.55)}
.fp-ret[data-s=off]{opacity:0}
.fp-ret[data-s=idle] i{opacity:.5;transform:scale(.72)}
.fp-ret[data-s=hot] b{opacity:.95;transform:none}
html:not([data-input=touch]) .fp-ret~.in-xhair,html:has(.fp-ret:not([data-s=off])) .in-xhair{display:none!important}
`;
let css = false;
export class Reticle {
  readonly el: HTMLDivElement;
  private s = '';
  constructor(root: HTMLElement) {
    if (!css) {
      css = true;
      const st = document.createElement('style');
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    this.el = document.createElement('div');
    this.el.className = 'fp-ret';
    this.el.innerHTML = '<b></b><i></i>';
    root.appendChild(this.el);
    this.set('off');
  }
  set(s: ReticleState, color = '#fff'): void {
    const k = s + color;
    if (k === this.s) return;
    this.s = k;
    this.el.dataset.s = s;
    this.el.style.setProperty('--c', color);
  }
  destroy(): void {
    this.el.remove();
  }
}
