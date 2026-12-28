/* BALANÇA — coloque pesos no prato até ficar igual ao outro lado. */
import { INK, TAU, ball, clamp, dist, label, rr, shade, tile } from '../draw';
import type { Gesture, Mech, MechDef, Pt } from '../types';

const PIV: Pt = { x: 500, y: 118 };
const ARM = 250;
interface Wt {
  v: number;
  home: Pt;
  x: number;
  y: number;
  on: boolean;
  col: string;
}
const COLS = ['#3a8aff', '#3ec05a', '#ff8a2a', '#b06aff', '#2ed0c8', '#ff7ad0', '#ff4f6a'];
function make(): Mech {
  let ws: Wt[] = [];
  let target = 5;
  let tilt = 0;
  let drag = -1;
  let hold = 0;
  let pips = false;
  const sum = () => ws.reduce((s, w) => s + (w.on ? w.v : 0), 0);
  const size = (v: number) => 58 + Math.min(v, 9) * 4.5;
  const pan = (side: number): Pt => ({ x: PIV.x + side * ARM * Math.cos(tilt), y: PIV.y + side * ARM * Math.sin(tilt) + 180 });
  /** melhor conjunto que dá o alvo, mantendo o máximo do que já está no prato */
  const plan = (): number => {
    let best = -1;
    let bs = -1;
    for (let m = 1; m < 1 << ws.length; m++) {
      let s = 0;
      let keep = 0;
      for (let i = 0; i < ws.length; i++)
        if (m & (1 << i)) {
          s += ws[i].v;
          if (ws[i].on) keep += 2;
        } else if (!ws[i].on) keep++;
      if (s === target && keep > bs) (bs = keep), (best = m);
    }
    return best;
  };
  const drawWt = (g: CanvasRenderingContext2D, w: Wt, x: number, y: number, lift: boolean) => {
    const s = size(w.v);
    g.save();
    g.translate(x, y);
    if (lift) g.scale(1.1, 1.1);
    g.beginPath();
    g.moveTo(-s * 0.36, -s);
    g.lineTo(s * 0.36, -s);
    g.lineTo(s * 0.56, 0);
    g.lineTo(-s * 0.56, 0);
    g.closePath();
    g.lineJoin = 'round';
    g.lineWidth = 7;
    g.strokeStyle = INK;
    g.stroke();
    const gr = g.createLinearGradient(0, -s, 0, 0);
    gr.addColorStop(0, shade(w.col, 0.25));
    gr.addColorStop(1, shade(w.col, -0.2));
    g.fillStyle = gr;
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = INK;
    g.beginPath();
    g.arc(0, -s - 6, 9, 0, TAU);
    g.stroke();
    if (pips) {
      // bolinhas para contar (fácil)
      const n = w.v;
      const per = n > 3 ? Math.ceil(n / 2) : n;
      for (let i = 0; i < n; i++) {
        const r = Math.floor(i / per);
        const k = i % per;
        const inRow = r === 0 ? per : n - per;
        g.beginPath();
        g.arc((k - (inRow - 1) / 2) * 19, -s * 0.5 + (n > 3 ? (r - 0.5) * 21 : 0), 7.5, 0, TAU);
        g.fillStyle = '#fff';
        g.fill();
      }
    } else label(g, String(w.v), 0, -s * 0.44, s * 0.6, '#fff', { stroke: INK });
    g.restore();
  };
  return {
    init(c) {
      pips = c.diff === 1;
      const pool = c.diff === 1 ? [1, 2, 3, 4, 5] : c.diff === 2 ? [1, 2, 3, 4, 5, 6, 7] : [2, 3, 4, 5, 6, 7, 8, 9];
      const n = c.diff === 1 ? 4 : c.diff === 2 ? 5 : 6;
      const vals = c.shuffle(pool.slice()).slice(0, n);
      const use = c.diff === 1 ? 2 : c.diff === 2 ? 2 + c.ri(2) : 3;
      target = c.shuffle(vals.slice()).slice(0, use).reduce((a, b) => a + b, 0);
      vals.sort((a, b) => a - b);
      ws = vals.map((v, i) => {
        const home = { x: 500 + (i - (n - 1) / 2) * 124, y: 574 };
        return { v, home, x: home.x, y: home.y, on: false, col: COLS[i % COLS.length] };
      });
    },
    update(dt, c) {
      const diff = clamp((sum() - target) / Math.max(3, target * 0.5), -1, 1);
      tilt += (diff * 0.26 - tilt) * Math.min(1, dt * 4);
      if (sum() === target && drag < 0) {
        hold += dt;
        if (hold > 0.9 && Math.abs(tilt) < 0.02) c.win();
      } else hold = 0;
      const p = pan(1);
      const on = ws.filter((w) => w.on);
      ws.forEach((w, i) => {
        if (i === drag) return;
        const k = on.indexOf(w);
        const tx = w.on ? p.x + (k - (on.length - 1) / 2) * Math.min(58, 190 / Math.max(1, on.length)) : w.home.x;
        const ty = w.on ? p.y - 8 : w.home.y;
        w.x += (tx - w.x) * Math.min(1, dt * 14);
        w.y += (ty - w.y) * Math.min(1, dt * 14);
      });
    },
    draw(g, c) {
      // prateleira dos pesos
      g.fillStyle = INK;
      rr(g, 100, 452, 800, 136, 24);
      g.fill();
      g.fillStyle = '#5a3a8a';
      rr(g, 106, 458, 788, 124, 20);
      g.fill();
      // coluna
      tile(g, PIV.x - 20, PIV.y, 40, 290, '#8d86a8', { r: 10, flat: true });
      tile(g, PIV.x - 110, PIV.y + 276, 220, 34, '#8d86a8', { r: 14 });
      // travessão
      g.save();
      g.translate(PIV.x, PIV.y);
      g.rotate(tilt);
      g.fillStyle = INK;
      rr(g, -ARM - 16, -14, ARM * 2 + 32, 28, 14);
      g.fill();
      g.fillStyle = sum() === target ? '#7dff9a' : '#ffcf2e';
      rr(g, -ARM - 11, -9, ARM * 2 + 22, 18, 9);
      g.fill();
      g.restore();
      ball(g, PIV.x, PIV.y, 22, sum() === target ? '#7dff9a' : '#ff4f6a');
      for (const side of [-1, 1]) {
        const p = pan(side);
        const top = { x: PIV.x + side * ARM * Math.cos(tilt), y: PIV.y + side * ARM * Math.sin(tilt) };
        g.strokeStyle = INK;
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(top.x, top.y);
        g.lineTo(p.x - 110, p.y);
        g.moveTo(top.x, top.y);
        g.lineTo(p.x + 110, p.y);
        g.stroke();
        g.beginPath();
        g.moveTo(p.x - 124, p.y - 4);
        g.quadraticCurveTo(p.x, p.y + 56, p.x + 124, p.y - 4);
        g.closePath();
        g.fillStyle = side > 0 && drag >= 0 ? '#fff3a0' : '#d8d2ee';
        g.lineWidth = 6;
        g.stroke();
        g.fill();
      }
      // caixa misteriosa (alvo) no prato esquerdo
      const lp = pan(-1);
      tile(g, lp.x - 62, lp.y - 118, 124, 112, '#c98b4a', { r: 16 });
      if (pips) {
        for (let i = 0; i < target; i++) {
          const per = Math.ceil(target / 2);
          g.beginPath();
          g.arc(lp.x + ((i % per) - (Math.min(per, target - Math.floor(i / per) * per) - 1) / 2) * 22, lp.y - 78 + Math.floor(i / per) * 26, 8, 0, TAU);
          g.fillStyle = '#fff';
          g.fill();
          g.lineWidth = 2.5;
          g.strokeStyle = INK;
          g.stroke();
        }
      } else label(g, String(target), lp.x, lp.y - 66, 58, '#fff', { stroke: INK });
      // total do prato direito
      const rp = pan(1);
      if (!pips && sum() > 0) label(g, String(sum()), rp.x, rp.y + 62, 34, sum() === target ? '#7dff9a' : '#fff', { stroke: INK });
      ws.forEach((w, i) => i !== drag && drawWt(g, w, w.x, w.y, false));
      if (drag >= 0) drawWt(g, ws[drag], c.px, c.py + 30, true);
    },
    down(x, y, c) {
      const i = ws.findIndex((w) => Math.abs(x - w.x) < size(w.v) * 0.62 && y < w.y + 12 && y > w.y - size(w.v) - 22);
      if (i < 0) return;
      drag = i;
      c.sfx.pick();
    },
    up(x, y, c) {
      if (drag < 0) return;
      const w = ws[drag];
      const p = pan(1);
      const was = w.on;
      const moved = dist(x, y, w.x, w.y - size(w.v) / 2) > 46;
      // soltar no prato põe; soltar fora tira; toque simples troca de lugar
      w.on = moved ? Math.abs(x - p.x) < 170 && y < p.y + 80 && y > p.y - 240 : !was;
      w.x = x;
      w.y = y + 30;
      drag = -1;
      c.sfx.drop();
      if (w.on !== was && sum() === target) c.good(p.x, p.y - 40);
      c.progress(Math.max(0, 1 - Math.abs(sum() - target) / target));
    },
    hint(): Gesture | null {
      if (sum() === target) return { t: 'wait', ms: 200 };
      const m = plan();
      if (m < 0) return null;
      const p = pan(1);
      const off = ws.find((w, i) => w.on && !(m & (1 << i)));
      if (off) return { t: 'tap', x: off.x, y: off.y - size(off.v) / 2 };
      const w = ws.find((q, i) => !q.on && m & (1 << i))!;
      return { t: 'drag', path: [{ x: w.home.x, y: w.home.y - size(w.v) / 2 }, { x: p.x, y: p.y - 50 }] };
    },
    snaps: () => [...ws.map((w) => ({ x: w.on ? w.x : w.home.x, y: (w.on ? w.y : w.home.y) - size(w.v) / 2 })), { x: pan(1).x, y: pan(1).y - 50 }],
  };
}
export const balanca: MechDef = { id: 'balanca', kind: 'arrastar', name: 'Balança', say: () => '', make };
