/* LUZES — cada toque troca a luz tocada e as vizinhas; acenda todas. */
import { INK, PAL, dist, lamp, rr, tile } from '../draw';
import type { Gesture, Mech, MechDef, Pt } from '../types';

function make(): Mech {
  let cols = 2;
  let rows = 2;
  let on: boolean[] = [];
  let need: boolean[] = []; // toques que ainda faltam (solução)
  let glow: number[] = [];
  let pos: Pt[] = [];
  let R = 70;
  let col = '#ffcf2e';
  const nb = (i: number): number[] => {
    const x = i % cols;
    const y = Math.floor(i / cols);
    const o = [i];
    if (x > 0) o.push(i - 1);
    if (x < cols - 1) o.push(i + 1);
    if (y > 0) o.push(i - cols);
    if (y < rows - 1) o.push(i + cols);
    return o;
  };
  const press = (i: number) => {
    nb(i).forEach((j) => (on[j] = !on[j]));
    need[i] = !need[i];
  };
  return {
    init(c) {
      [cols, rows] = [[3, 1], [3, 2], [3, 3]][c.diff - 1];
      const n = cols * rows;
      const gap = c.diff === 1 ? 250 : 200;
      R = c.diff === 3 ? 58 : c.diff === 2 ? 76 : 92;
      const gy = c.diff === 3 ? 150 : 200;
      pos = [...Array(n)].map((_, i) => ({ x: 500 + ((i % cols) - (cols - 1) / 2) * gap, y: 322 + (Math.floor(i / cols) - (rows - 1) / 2) * gy }));
      on = Array(n).fill(true);
      need = Array(n).fill(false);
      glow = Array(n).fill(1);
      const k = [1, 2, 4][c.diff - 1] + (c.diff > 1 ? c.ri(2) : 0);
      for (let tries = 0; tries < 20; tries++) {
        on.fill(true);
        need.fill(false);
        c.shuffle([...Array(n).keys()]).slice(0, k).forEach(press);
        if (on.some((v) => !v)) break;
      }
      col = c.pick(PAL);
    },
    update(dt) {
      glow = glow.map((v, i) => v + ((on[i] ? 1 : 0) - v) * Math.min(1, dt * 10));
    },
    draw(g, c) {
      const pad = R + 28;
      const x0 = pos[0].x - pad;
      const y0 = pos[0].y - pad;
      const w = pos[pos.length - 1].x - pos[0].x + pad * 2;
      const h = pos[pos.length - 1].y - pos[0].y + pad * 2;
      tile(g, x0, y0, w, h, '#4a3d75', { r: 34 });
      // fios entre vizinhas
      g.lineCap = 'round';
      pos.forEach((p, i) => {
        for (const j of nb(i)) {
          if (j <= i) continue;
          g.strokeStyle = INK;
          g.lineWidth = 16;
          g.beginPath();
          g.moveTo(p.x, p.y);
          g.lineTo(pos[j].x, pos[j].y);
          g.stroke();
          g.strokeStyle = on[i] && on[j] ? col : '#77709a';
          g.lineWidth = 8;
          g.stroke();
        }
      });
      const hov = pos.findIndex((p) => dist(c.px, c.py, p.x, p.y) < R + 8);
      pos.forEach((p, i) => {
        g.fillStyle = INK;
        g.beginPath();
        g.arc(p.x, p.y + 6, R + 8, 0, Math.PI * 2);
        g.fill();
        lamp(g, p.x, p.y, R, col, glow[i]);
        if (hov >= 0 && c.pressed && nb(hov).includes(i)) {
          g.strokeStyle = '#fff';
          g.lineWidth = 5;
          g.beginPath();
          g.arc(p.x, p.y, R + 12, 0, Math.PI * 2);
          g.stroke();
        }
      });
      void rr;
    },
    down(x, y, c) {
      if (on.every(Boolean)) return;
      const i = pos.findIndex((p) => dist(x, y, p.x, p.y) < R + 12);
      if (i < 0) return;
      press(i);
      c.sfx.note(i);
      const lit = on.filter(Boolean).length;
      c.progress(lit / on.length);
      if (lit === on.length) c.win();
    },
    hint(): Gesture | null {
      const i = need.indexOf(true);
      return i < 0 || on.every(Boolean) ? null : { t: 'tap', ...pos[i] };
    },
    snaps: () => pos,
  };
}
export const luzes: MechDef = { id: 'luzes', kind: 'toque', name: 'Luzes', say: () => '', make };
