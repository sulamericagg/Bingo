/* ============================================================
 *  GARIMPO BRUTO — CABINE DA ESCAVADEIRA: moldura (1ª pessoa) + MONITOR.
 *  O monitor é um CORTE da terra na frente da máquina (como se cortasse o chão com uma faca):
 *   • o chão de agora por cima das camadas de terra; pontilhado = como o chão era antes;
 *   • a faixa dourada = onde está o ouro (quanto mais forte, mais rico);
 *   • linha verde = fundo da área marcada com estacas; a caçambinha amarela = a de verdade;
 *   • o número = profundidade da ponta (m) e, com área marcada, quanto já está pronto.
 *  Fica pequeno num canto de cima: quem manda na tela é a caçamba.
 * ============================================================ */
import { t } from '../../../i18n';
import { V, type Terrain } from '../terrain';
import type { DigSite } from './site';

export interface MonData {
  site: DigSite | null;
  T: Terrain;
  /** centro da máquina (mundo) */
  ox: number;
  oy: number;
  oz: number;
  /** ponta da caçamba (mundo) */
  tx: number;
  ty: number;
  tz: number;
  /** superfície original embaixo da ponta */
  ground0: number;
  fill: number;
  /** direção da casa (rad) */
  yaw: number;
  /** progresso da área 0..1 */
  prog: number;
}
/** corte mostrado: de N0 a N0+LEN metros à frente do centro da máquina */
const N0 = 1.2;
const LEN = 9.2;
const COLS = 46;

const STAKE = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 27V9M26 27V9" stroke="#e2b071" stroke-width="3" stroke-linecap="round"/><path d="M6 12h20" stroke="#ff7a2a" stroke-width="2.6" stroke-dasharray="4 2.4"/><path d="M6 6l7 3-7 3zM26 6l-7 3 7 3z" fill="#ff5a1f"/><path d="M10 27h12l-2-6h-8z" fill="#c9843c" stroke="#5a3210" stroke-width="1.6"/></svg>';

export class CabUi {
  private cab: HTMLDivElement;
  private mon: HTMLDivElement;
  private cv: HTMLCanvasElement;
  private x: CanvasRenderingContext2D;
  private btn: HTMLButtonElement;
  private accT = 0;
  private uv: [number, number] = [0, 0];
  constructor(root: HTMLElement, onStake: () => void, private slow: boolean) {
    const cab = document.createElement('div');
    cab.className = 'gbx-cab';
    cab.hidden = true;
    cab.innerHTML = '<i class="gbx-glass"></i><i class="gbx-roof"></i><i class="gbx-pl"></i><i class="gbx-pr"></i><i class="gbx-dash"></i>';
    const mon = document.createElement('div');
    mon.className = 'gbx-mon';
    mon.hidden = true;
    mon.innerHTML = `<div class="gbx-scr"><canvas></canvas></div><button class="gbx-stake" data-touch-ignore aria-label="${t('gb.x.stake', 'Marcar área para cavar')}">${STAKE}</button>`;
    root.append(cab, mon);
    this.cab = cab;
    this.mon = mon;
    this.cv = mon.querySelector('canvas')!;
    this.x = this.cv.getContext('2d')!;
    this.btn = mon.querySelector('.gbx-stake')!;
    const stop = (e: Event) => e.stopPropagation();
    this.btn.addEventListener('pointerdown', stop);
    this.btn.addEventListener('touchstart', stop, { passive: true });
    this.btn.addEventListener('click', (e) => {
      e.stopPropagation();
      // teclado: Espaço = CAVAR — o botão não pode ficar com o foco (senão a tecla desmarcava a área)
      this.btn.blur();
      if (e.detail === 0) return;
      onStake();
    });
  }
  /** mostra/esconde: moldura só na cabine (1ª pessoa); monitor sempre que o braço está ativo */
  show(frame: boolean, monitor: boolean): void {
    if (this.cab.hidden === frame) this.cab.hidden = !frame;
    if (this.mon.hidden === monitor) this.mon.hidden = !monitor;
  }
  get monitorOn(): boolean {
    return !this.mon.hidden;
  }
  draw(dt: number, d: MonData): void {
    if (this.mon.hidden) return;
    this.accT -= dt;
    if (this.accT > 0) return;
    this.accT = this.slow ? 0.2 : 0.09;
    this.btn.classList.toggle('hot', !d.site);
    this.btn.classList.toggle('on', !!d.site && !d.site.done);
    const cv = this.cv;
    const cw = cv.clientWidth || 200;
    const ch = cv.clientHeight || 104;
    const k = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(cw * k) || cv.height !== Math.round(ch * k)) {
      cv.width = Math.round(cw * k);
      cv.height = Math.round(ch * k);
    }
    const x = this.x;
    x.setTransform(k, 0, 0, k, 0, 0);
    const T = d.T;
    const px = cw / LEN; // px por metro (mesma escala nos dois eixos)
    const sx = Math.sin(d.yaw);
    const sz = Math.cos(d.yaw);
    // a janela desce junto com a caçamba
    const want = d.oy + 1.5 + Math.min(0, d.ty - d.oy + ch / px - 2.6);
    this.top += (want - this.top) * (Math.abs(want - this.top) > 6 ? 1 : 0.25);
    const Y = (y: number) => (this.top - y) * px;
    const g = this.gy;
    const o = this.oy0;
    for (let i = 0; i <= COLS; i++) {
      const r = N0 + (LEN * i) / COLS;
      const wx = d.ox + sx * r;
      const wz = d.oz + sz * r;
      g[i] = T.heightAt(wx, wz);
      const c = Math.max(0, Math.min(V - 1, Math.round(wz * 2))) * V + Math.max(0, Math.min(V - 1, Math.round(wx * 2)));
      o[i] = Math.max(T.h0[c], g[i] - 0.05);
      this.ore[i] = T.oreR[c] > 1 ? T.oreR[c] : 0;
      this.oreY[i] = T.h0[c] - T.oreD[c];
    }
    const sky = x.createLinearGradient(0, 0, 0, ch);
    sky.addColorStop(0, '#0d2a33');
    sky.addColorStop(1, '#1f4d52');
    x.fillStyle = sky;
    x.fillRect(0, 0, cw, ch);
    // terra: recorte pelo chão de agora, camadas acompanhando o chão antigo
    const line = (f: (i: number) => number) => {
      for (let i = 0; i <= COLS; i++) x.lineTo((cw * i) / COLS, Y(f(i)));
    };
    x.save();
    x.beginPath();
    x.moveTo(0, ch);
    line((i) => g[i]);
    x.lineTo(cw, ch);
    x.closePath();
    x.clip();
    for (const [dep, col] of [[-3, '#7a4a22'], [0.45, '#b3602c'], [1.3, '#c98a4a'], [2.3, '#8d6a4e'], [3.6, '#5d544c']] as [number, string][]) {
      x.fillStyle = col;
      x.beginPath();
      x.moveTo(0, ch + 40);
      line((i) => o[i] - dep + Math.sin(i * 0.7 + dep * 5) * 0.05);
      x.lineTo(cw, ch + 40);
      x.closePath();
      x.fill();
    }
    // faixa do ouro
    for (let i = 0; i < COLS; i++) {
      if (!this.ore[i]) continue;
      const a = Math.min(0.95, 0.25 + this.ore[i] / 45);
      const y = Y(this.oreY[i]);
      const h = 0.62 * px;
      const gg = x.createLinearGradient(0, y - h, 0, y + h);
      gg.addColorStop(0, 'rgba(255,214,60,0)');
      gg.addColorStop(0.5, `rgba(255,220,70,${a})`);
      gg.addColorStop(1, 'rgba(255,214,60,0)');
      x.fillStyle = gg;
      x.fillRect((cw * i) / COLS, y - h, cw / COLS + 0.6, h * 2);
    }
    x.restore();
    // chão de antes (pontilhado) e chão de agora
    x.lineJoin = 'round';
    x.setLineDash([3, 3]);
    x.strokeStyle = 'rgba(255,255,255,.45)';
    x.lineWidth = 1.2;
    x.beginPath();
    line((i) => o[i]);
    x.stroke();
    x.setLineDash([]);
    x.strokeStyle = '#ffe2b8';
    x.lineWidth = 2;
    x.beginPath();
    line((i) => g[i]);
    x.stroke();
    // fundo da área marcada
    const s = d.site;
    if (s) {
      x.strokeStyle = '#4dff7c';
      x.lineWidth = 3;
      x.beginPath();
      let on = false;
      for (let i = 0; i <= COLS; i++) {
        const r = N0 + (LEN * i) / COLS;
        s.local(d.ox + sx * r, d.oz + sz * r, this.uv);
        const inside = Math.abs(this.uv[0]) <= 1 && Math.abs(this.uv[1]) <= 1;
        if (inside && !on) x.moveTo((cw * i) / COLS, Y(s.floorY));
        else if (inside) x.lineTo((cw * i) / COLS, Y(s.floorY));
        on = inside;
      }
      x.stroke();
    }
    // caçamba
    const bx = Math.max(8, Math.min(cw - 8, ((d.tx - d.ox) * sx + (d.tz - d.oz) * sz - N0) * px));
    const by = Math.max(12, Math.min(ch - 4, Y(d.ty)));
    x.fillStyle = d.fill > 0.95 ? '#5fe04a' : '#ffc21c';
    x.strokeStyle = '#1b1008';
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(bx, by);
    x.quadraticCurveTo(bx + 12, by - 2, bx + 11, by - 14);
    x.lineTo(bx - 5, by - 13);
    x.quadraticCurveTo(bx + 1, by - 7, bx, by);
    x.closePath();
    x.fill();
    x.stroke();
    // números: profundidade (direita) e pronto (esquerda)
    const tag = (txt: string, right: boolean, col: string) => {
      x.font = '800 17px Fredoka, system-ui, sans-serif';
      const w = x.measureText(txt).width + 12;
      const l = right ? cw - w - 4 : 4;
      x.fillStyle = 'rgba(8,6,4,.72)';
      x.beginPath();
      x.roundRect(l, 4, w, 22, 8);
      x.fill();
      x.fillStyle = col;
      x.textAlign = 'left';
      x.textBaseline = 'middle';
      x.fillText(txt, l + 6, 16);
    };
    const dep = Math.max(0, d.ground0 - d.ty);
    tag(dep.toFixed(1).replace('.', ',') + ' m', true, dep > 0.05 ? '#fff' : '#b9ada0');
    if (s) tag(Math.round(d.prog * 100) + '%', false, s.done ? '#7dffa0' : '#ffd23a');
  }
  private top = 0;
  private gy = new Float32Array(COLS + 1);
  private oy0 = new Float32Array(COLS + 1);
  private ore = new Float32Array(COLS + 1);
  private oreY = new Float32Array(COLS + 1);
  dispose(): void {
    this.cab.remove();
    this.mon.remove();
  }
}
