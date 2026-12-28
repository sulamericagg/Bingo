/* COFRE — gire o disco até o símbolo pedido parar embaixo da seta; faça a sequência toda. */
import { INK, PAL, SYMS, TAU, angd, clamp, dist, shade, sym, tile, type Sym } from '../draw';
import type { Gesture, Mech, MechDef, Pt } from '../types';

const CX = 500;
const CY = 356;
const R = 176;
const TOP = -Math.PI / 2;
function make(): Mech {
  let n = 6;
  let ss: Sym[] = [];
  let cols: string[] = [];
  let seq: number[] = [];
  let at = 0;
  let rot = 0; // ângulo do disco
  let goal = 0; // ângulo-alvo (quando solto, encaixa num passo)
  let grab = false;
  let last = 0;
  let dwell = 0;
  let flash = 0;
  let tick = 0;
  const step = () => TAU / n;
  const symAng = (i: number, r = rot) => r + i * step() + TOP;
  /** índice do símbolo embaixo da seta para um ângulo de disco */
  const atTop = (r: number) => (((Math.round(-r / step()) % n) + n) % n);
  return {
    init(c) {
      n = [6, 8, 10][c.diff - 1];
      ss = c.shuffle(SYMS.slice()).slice(0, n);
      cols = [...Array(n)].map((_, i) => PAL[i % PAL.length]);
      const len = c.diff + 1;
      let prev = 0;
      seq = [];
      for (let i = 0; i < len; i++) {
        let v = c.ri(n);
        while (v === prev) v = c.ri(n);
        seq.push(v);
        prev = v;
      }
      rot = goal = 0;
    },
    update(dt, c) {
      flash = Math.max(0, flash - dt);
      if (!grab) {
        const d = angd(goal, rot);
        rot += d * Math.min(1, dt * 16);
        if (at < seq.length && Math.abs(d) < 0.03 && atTop(goal) === seq[at]) {
          dwell += dt;
          if (dwell > 0.5) {
            dwell = 0;
            at++;
            flash = 0.5;
            c.sfx.unlock2();
            c.good(CX, CY - R - 30);
            c.progress(at / seq.length);
            if (at >= seq.length) c.win();
          }
        } else dwell = 0;
      } else dwell = 0;
    },
    draw(g, c) {
      // sequência pedida
      const w = 78;
      const x0 = CX - (seq.length * (w + 12) - 12) / 2;
      seq.forEach((s, i) => {
        const cur = i === at;
        const bob = cur ? Math.sin(c.t * 5) * 3 : 0;
        tile(g, x0 + i * (w + 12), 52 + bob, w, 70, i < at ? '#3ec05a' : cur ? '#fff' : '#77709a', { r: 18, glow: cur ? '#fff36b' : undefined });
        sym(g, ss[s], x0 + i * (w + 12) + w / 2, 84 + bob, 22, i < at ? '#fff' : cols[s], { line: 3 });
      });
      // corpo do cofre
      g.fillStyle = INK;
      g.beginPath();
      g.arc(CX, CY, R + 36, 0, TAU);
      g.fill();
      const mg = g.createLinearGradient(0, CY - R, 0, CY + R);
      mg.addColorStop(0, '#b9b3d6');
      mg.addColorStop(1, '#6d668f');
      g.fillStyle = mg;
      g.beginPath();
      g.arc(CX, CY, R + 28, 0, TAU);
      g.fill();
      // disco
      g.save();
      g.translate(CX, CY);
      g.rotate(rot);
      g.fillStyle = INK;
      g.beginPath();
      g.arc(0, 0, R + 4, 0, TAU);
      g.fill();
      const dg = g.createRadialGradient(-40, -60, 20, 0, 0, R);
      dg.addColorStop(0, '#fff8dc');
      dg.addColorStop(1, '#e2c98a');
      g.fillStyle = dg;
      g.beginPath();
      g.arc(0, 0, R - 2, 0, TAU);
      g.fill();
      for (let i = 0; i < n; i++) {
        const a = i * step() + TOP;
        g.strokeStyle = 'rgba(42,11,92,.35)';
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(Math.cos(a + step() / 2) * (R - 70), Math.sin(a + step() / 2) * (R - 70));
        g.lineTo(Math.cos(a + step() / 2) * (R - 6), Math.sin(a + step() / 2) * (R - 6));
        g.stroke();
        sym(g, ss[i], Math.cos(a) * (R - 44), Math.sin(a) * (R - 44), n > 8 ? 19 : 23, cols[i], { line: 3, rot: a - TOP });
      }
      g.fillStyle = INK;
      g.beginPath();
      g.arc(0, 0, 62, 0, TAU);
      g.fill();
      g.fillStyle = grab ? '#ffe45c' : '#ffcf2e';
      g.beginPath();
      g.arc(0, 0, 54, 0, TAU);
      g.fill();
      for (let i = 0; i < 12; i++) {
        g.rotate(TAU / 12);
        g.fillStyle = shade('#ffcf2e', -0.25);
        g.fillRect(40, -4, 12, 8);
      }
      g.restore();
      // seta (marcador) no topo
      const ok = at < seq.length && atTop(goal) === seq[at] && !grab;
      g.save();
      g.translate(CX, CY - R - 34 + (flash > 0 ? Math.sin(flash * 30) * 4 : 0));
      g.beginPath();
      g.moveTo(-30, -26);
      g.lineTo(30, -26);
      g.lineTo(0, 26);
      g.closePath();
      g.fillStyle = ok || flash > 0 ? '#7dff9a' : '#ff4f6a';
      g.lineWidth = 6;
      g.strokeStyle = INK;
      g.lineJoin = 'round';
      g.stroke();
      g.fill();
      g.restore();
      if (dwell > 0) {
        g.strokeStyle = '#7dff9a';
        g.lineWidth = 9;
        g.lineCap = 'round';
        g.beginPath();
        g.arc(CX, CY, R + 16, TOP - 0.5 * (dwell / 0.5), TOP + 0.5 * (dwell / 0.5));
        g.stroke();
      }
    },
    down(x, y, c) {
      if (dist(x, y, CX, CY) > R + 60) return;
      grab = true;
      last = Math.atan2(y - CY, x - CX);
      c.sfx.pick();
    },
    move(x, y, c) {
      if (!grab || dist(x, y, CX, CY) < 24) return;
      const a = Math.atan2(y - CY, x - CX);
      const d = clamp(angd(a, last), -0.8, 0.8);
      last = a;
      rot += d;
      tick += Math.abs(d);
      if (tick > step()) {
        tick = 0;
        c.sfx.click();
      }
    },
    up(_x, _y, c) {
      if (!grab) return;
      grab = false;
      goal = Math.round(rot / step()) * step();
      c.sfx.drop();
    },
    key(k, c) {
      goal = Math.round(goal / step()) * step() + (k === 'right' || k === 'down' ? step() : -step());
      c.sfx.click();
      return true;
    },
    hint(): Gesture | null {
      if (at >= seq.length) return null;
      const a0 = symAng(seq[at], goal);
      const d = angd(TOP, a0);
      if (Math.abs(d) < 0.05) return { t: 'wait', ms: 120 };
      const path: Pt[] = [];
      for (let i = 0; i <= 10; i++) {
        const a = a0 + (d * i) / 10;
        path.push({ x: CX + Math.cos(a) * (R - 44), y: CY + Math.sin(a) * (R - 44) });
      }
      return { t: 'drag', path };
    },
    keyHint() {
      if (at >= seq.length) return null;
      const d = angd(TOP, symAng(seq[at], goal));
      return Math.abs(d) < 0.05 ? 'wait' : d > 0 ? 'right' : 'left';
    },
  };
}
export const cofre: MechDef = { id: 'cofre', kind: 'girar', name: 'Cofre', say: () => '', make };
