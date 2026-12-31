/* PONTOS DE INTERAÇÃO — uma bolinha em cima de cada coisa que dá para usar a pé, vista de longe. Perto, ela cresce e mostra o
 * nome; tocar usa. De longe, tocar mostra o nome e a distância. */
import * as THREE from 'three';

export interface Ponto { id: string; nome: string; p: THREE.Vector3; alto: number; /** daqui para perto dá para usar */ r: number }
const _v = new THREE.Vector3(), VE = 45;
interface Bola { e: HTMLButtonElement; nome: string; vi: number }
export class Pontos {
  private el = document.createElement('div');
  private bolas = new Map<string, Bola>();
  constructor(private wrap: HTMLElement, private usa: (id: string) => void) {
    this.el.className = 'op-pts';
    wrap.append(this.el);
  }
  private bola(q: Ponto): Bola {
    let b = this.bolas.get(q.id);
    if (!b) {
      const e = document.createElement('button');
      e.className = 'op-pt';
      e.innerHTML = '<i></i><b></b>';
      e.addEventListener('pointerdown', (v) => v.stopPropagation());
      const n: Bola = (b = { e, nome: '', vi: 0 });
      e.addEventListener('click', () => (e.classList.contains('on') ? this.usa(q.id) : (n.vi = 2.5)));
      this.el.append(e);
      this.bolas.set(q.id, b);
    }
    return b;
  }
  passo(dt: number, l: Ponto[], eu: THREE.Vector3, cam: THREE.PerspectiveCamera, on: boolean): void {
    this.el.style.display = on ? '' : 'none';
    if (!on) return;
    const W = this.wrap.clientWidth, H = this.wrap.clientHeight, tem = new Set<string>();
    for (const q of l) {
      const d = Math.hypot(q.p.x - eu.x, q.p.z - eu.z);
      _v.copy(q.p);
      _v.y += q.alto;
      _v.project(cam);
      if (d > VE || _v.z > 1 || Math.abs(_v.x) > 0.97 || Math.abs(_v.y) > 0.92) continue;
      tem.add(q.id);
      const b = this.bola(q), perto = d < q.r, k = perto ? 1 : Math.max(0.62, 1 - d / 60), m = perto || (b.vi -= dt) > 0, nome = perto ? q.nome : `${q.nome} · ${Math.round(d)} m`;
      b.e.style.transform = `translate(${((_v.x * 0.5 + 0.5) * W).toFixed(1)}px,${((0.5 - _v.y * 0.5) * H).toFixed(1)}px) translate(-50%,-50%) scale(${k.toFixed(2)})`;
      b.e.classList.toggle('on', perto);
      b.e.classList.toggle('nome', m);
      if (m && b.nome !== nome) b.e.lastElementChild!.textContent = b.nome = nome;
    }
    for (const [id, b] of this.bolas) b.e.style.display = tem.has(id) ? '' : 'none';
  }
  fecha(): void {
    this.el.remove();
  }
}
