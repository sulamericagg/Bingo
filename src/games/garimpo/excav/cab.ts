/* ============================================================
 *  GARIMPO BRUTO — CABINE DA ESCAVADEIRA: moldura (1ª pessoa) + MONITOR.
 *  O monitor mostra, como nas máquinas de verdade com guia de escavação:
 *   • a ÁREA marcada com estacas vista de cima: laranja = falta cavar, verde = no nível,
 *     azul = fundo demais; a cruz branca é a caçamba;
 *   • a régua de PROFUNDIDADE: onde a ponta da caçamba está, a linha do alvo e a faixa rica (ouro);
 *   • o TEOR da terra na profundidade da caçamba (moedinhas) e a caçamba enchendo;
 *   • quanto da área já está pronta (%).
 *  Sem área marcada: régua + teor (procure a faixa dourada) e o botão das estacas piscando.
 * ============================================================ */
import { t } from '../../../i18n';
import { SITE_TOL, type DigSite } from './site';

export interface MonData {
  site: DigSite | null;
  /** ponta da caçamba (mundo) e chão embaixo dela */
  tx: number;
  ty: number;
  tz: number;
  ground: number;
  /** superfície original embaixo da ponta */
  ground0: number;
  /** profundidade (m) do pico de ouro embaixo da ponta e teor lá (g/m³); 0 = sem ouro */
  oreD: number;
  oreG: number;
  /** teor (g/m³) na profundidade da ponta */
  grade: number;
  fill: number;
  /** direção da casa (rad) */
  yaw: number;
  /** progresso da área 0..1 */
  prog: number;
}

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
    mon.innerHTML = `<button class="gbx-stake" data-touch-ignore aria-label="${t('gb.x.stake', 'Marcar área para cavar')}">${STAKE}</button><div class="gbx-scr"><canvas></canvas></div>`;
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
    x.fillStyle = '#07140f';
    x.fillRect(0, 0, cw, ch);
    // ---------- mapa (esquerda) ----------
    const mh = ch - 8;
    const mw = Math.min(cw * 0.56, mh * 1.34);
    const mx = 4;
    const my = 4;
    x.fillStyle = '#0d2219';
    x.fillRect(mx, my, mw, mh);
    const s = d.site;
    if (s) {
      const nx = 12;
      const nz = 9;
      const cwid = mw / nx;
      const chei = mh / nz;
      for (let b = 0; b < nz; b++)
        for (let a = 0; a < nx; a++) {
          // frente da área (longe da máquina) em cima
          const u = ((a + 0.5) / nx) * 2 - 1;
          const v = 1 - ((b + 0.5) / nz) * 2;
          const dd = s.above(u, v);
          x.fillStyle = dd > SITE_TOL ? `hsl(${Math.max(8, 34 - dd * 16)},92%,${Math.min(62, 44 + dd * 9)}%)` : dd < -0.3 ? '#3c8df0' : '#3fd46a';
          x.fillRect(mx + a * cwid + 0.5, my + b * chei + 0.5, cwid - 1, chei - 1);
        }
      // caçamba
      s.local(d.tx, d.tz, this.uv);
      const bx = mx + ((this.uv[0] + 1) / 2) * mw;
      const by = my + ((1 - this.uv[1]) / 2) * mh;
      if (bx > mx - 6 && bx < mx + mw + 6 && by > my - 6 && by < my + mh + 6) {
        x.strokeStyle = '#000';
        x.lineWidth = 4;
        x.beginPath();
        x.moveTo(bx - 7, by);
        x.lineTo(bx + 7, by);
        x.moveTo(bx, by - 7);
        x.lineTo(bx, by + 7);
        x.stroke();
        x.strokeStyle = '#fff';
        x.lineWidth = 2;
        x.stroke();
      }
      // progresso
      const pc = Math.round(d.prog * 100);
      x.font = '800 15px Fredoka, system-ui, sans-serif';
      x.textBaseline = 'bottom';
      x.textAlign = 'left';
      x.lineWidth = 3;
      x.strokeStyle = 'rgba(0,0,0,.75)';
      x.strokeText(pc + '%', mx + 4, my + mh - 2);
      x.fillStyle = s.done ? '#7dffa0' : '#fff';
      x.fillText(pc + '%', mx + 4, my + mh - 2);
    } else {
      // sem área: mira + estacas pontilhadas (toque no botão das estacas)
      x.strokeStyle = 'rgba(120,255,170,.35)';
      x.lineWidth = 1;
      for (let q = 1; q < 4; q++) {
        x.beginPath();
        x.moveTo(mx + (mw * q) / 4, my);
        x.lineTo(mx + (mw * q) / 4, my + mh);
        x.moveTo(mx, my + (mh * q) / 4);
        x.lineTo(mx + mw, my + (mh * q) / 4);
        x.stroke();
      }
      const pul = 0.55 + Math.sin(performance.now() / 260) * 0.35;
      x.strokeStyle = `rgba(255,140,60,${pul})`;
      x.lineWidth = 2;
      x.setLineDash([5, 4]);
      x.strokeRect(mx + mw * 0.2, my + mh * 0.22, mw * 0.6, mh * 0.56);
      x.setLineDash([]);
      x.fillStyle = `rgba(255,140,60,${pul})`;
      for (const [fx, fy] of [[0.2, 0.22], [0.8, 0.22], [0.2, 0.78], [0.8, 0.78]]) x.fillRect(mx + mw * fx - 3, my + mh * fy - 3, 6, 6);
    }
    // ---------- régua de profundidade (direita) ----------
    const gx = mx + mw + 12;
    const gw = 16;
    const gy0 = 8;
    const gh = ch - 30;
    const MAXD = 3;
    const yOf = (dep: number) => gy0 + (Math.max(-0.4, Math.min(MAXD, dep)) + 0.4) / (MAXD + 0.4) * gh;
    // céu / terra
    x.fillStyle = '#17384a';
    x.fillRect(gx, gy0, gw, yOf(0) - gy0);
    const gr = x.createLinearGradient(0, yOf(0), 0, gy0 + gh);
    gr.addColorStop(0, '#8a5a2c');
    gr.addColorStop(1, '#3a2412');
    x.fillStyle = gr;
    x.fillRect(gx, yOf(0), gw, gy0 + gh - yOf(0));
    // faixa rica (camada do ouro)
    if (d.oreG > 1) {
      const y0 = yOf(Math.max(0, d.oreD - 0.6));
      const y1 = yOf(d.oreD + 0.6);
      const gg = x.createLinearGradient(0, y0, 0, y1);
      gg.addColorStop(0, 'rgba(255,210,58,0)');
      gg.addColorStop(0.5, `rgba(255,210,58,${Math.min(0.95, 0.35 + d.oreG / 60)})`);
      gg.addColorStop(1, 'rgba(255,210,58,0)');
      x.fillStyle = gg;
      x.fillRect(gx, y0, gw, y1 - y0);
    }
    // já escavado (buraco)
    const dug = d.ground0 - d.ground;
    if (dug > 0.03) {
      x.fillStyle = 'rgba(6,20,15,.8)';
      x.fillRect(gx + 2, yOf(0), gw - 4, yOf(dug) - yOf(0));
    }
    // marcas de metro
    x.strokeStyle = 'rgba(255,255,255,.4)';
    x.lineWidth = 1;
    x.font = '700 9px Fredoka, system-ui, sans-serif';
    x.textAlign = 'left';
    x.textBaseline = 'middle';
    x.fillStyle = 'rgba(255,255,255,.7)';
    for (let mtr = 0; mtr <= MAXD; mtr++) {
      const yy = yOf(mtr);
      x.beginPath();
      x.moveTo(gx + gw, yy);
      x.lineTo(gx + gw + 4, yy);
      x.stroke();
      x.fillText(String(mtr), gx + gw + 6, yy);
    }
    // alvo da área
    if (s) {
      const yy = yOf(d.ground0 - s.floorY);
      x.strokeStyle = '#3fe06a';
      x.lineWidth = 2.5;
      x.beginPath();
      x.moveTo(gx - 4, yy);
      x.lineTo(gx + gw + 4, yy);
      x.stroke();
    }
    // ponta da caçamba
    const tipD = d.ground0 - d.ty;
    const ty = yOf(tipD);
    x.fillStyle = '#fff';
    x.strokeStyle = '#000';
    x.lineWidth = 1.5;
    x.beginPath();
    x.moveTo(gx - 9, ty - 5);
    x.lineTo(gx + 1, ty);
    x.lineTo(gx - 9, ty + 5);
    x.closePath();
    x.fill();
    x.stroke();
    // números à direita: profundidade, teor, caçamba
    const rx = gx + gw + 18;
    const rw = cw - rx - 4;
    x.textAlign = 'left';
    x.textBaseline = 'top';
    x.font = '800 14px Fredoka, system-ui, sans-serif';
    x.fillStyle = tipD > 0.05 ? '#fff' : 'rgba(255,255,255,.6)';
    x.fillText((tipD > 0.05 ? '−' + tipD.toFixed(1).replace('.', ',') : '0,0') + ' m', rx, 6);
    // teor: 5 pepitas
    const lvl = Math.max(0, Math.min(5, Math.round(d.grade / 8)));
    for (let q = 0; q < 5; q++) {
      x.beginPath();
      x.arc(rx + 5 + q * Math.min(11, rw / 5), 34, 4, 0, Math.PI * 2);
      x.fillStyle = q < lvl ? '#ffd23a' : 'rgba(255,255,255,.16)';
      x.fill();
    }
    // caçamba enchendo
    const bh = 9;
    const byy = ch - 30 - bh;
    x.fillStyle = 'rgba(255,255,255,.14)';
    x.fillRect(rx, byy, rw, bh);
    x.fillStyle = d.fill > 0.95 ? '#3fe06a' : '#c9843c';
    x.fillRect(rx, byy, rw * Math.min(1, d.fill), bh);
    // barra de progresso embaixo da régua
    if (s) {
      x.fillStyle = 'rgba(255,255,255,.14)';
      x.fillRect(gx - 6, ch - 14, cw - gx + 2, 8);
      x.fillStyle = s.done ? '#3fe06a' : '#ff9a3a';
      x.fillRect(gx - 6, ch - 14, (cw - gx + 2) * d.prog, 8);
    }
  }
  dispose(): void {
    this.cab.remove();
    this.mon.remove();
  }
}
