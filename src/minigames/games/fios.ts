/* FIOS — arraste cada fio até a tomada igual (cor + símbolo; no difícil, só o símbolo). */
import { INK, PAL, SYMS, TAU, ball, cable, dist, lamp, rr, shade, sym, tile, type Sym } from '../draw';
import type { Gesture, Mech, MechDef, Pt } from '../types';

function make(): Mech {
  let n = 3;
  let L: Pt[] = [];
  let R: Pt[] = [];
  let order: number[] = []; // order[j] = id do fio que mora na tomada j
  let col: string[] = [];
  let sy: Sym[] = [];
  let done: boolean[] = [];
  let drag: { side: 0 | 1; i: number } | null = null;
  let mono = false;
  let wob = 0;
  const sockOf = (id: number) => order.indexOf(id);
  return {
    init(c) {
      n = c.diff + 2;
      mono = c.diff === 3;
      const pal = c.shuffle(PAL.slice()).slice(0, n);
      const ss = c.shuffle(SYMS.slice()).slice(0, n);
      col = pal;
      sy = ss;
      order = c.shuffle([...Array(n).keys()]);
      if (order.every((v, i) => v === i)) order.reverse();
      const y0 = 130;
      const dy = n > 1 ? (520 - y0) / (n - 1) : 0;
      L = [...Array(n)].map((_, i) => ({ x: 170, y: y0 + i * dy }));
      R = [...Array(n)].map((_, i) => ({ x: 830, y: y0 + i * dy }));
      done = Array(n).fill(false);
    },
    update(dt) {
      wob = Math.max(0, wob - dt);
    },
    draw(g, c) {
      // painéis
      tile(g, 60, 70, 170, 500, '#5a3a8a', { r: 26, flat: true });
      tile(g, 770, 70, 170, 500, '#5a3a8a', { r: 26, flat: true });
      // tomadas
      for (let j = 0; j < n; j++) {
        const id = order[j];
        const p = R[j];
        g.fillStyle = INK;
        g.beginPath();
        g.arc(p.x, p.y, 44, 0, TAU);
        g.fill();
        g.fillStyle = mono ? '#8d86a8' : col[id];
        g.beginPath();
        g.arc(p.x, p.y, 38, 0, TAU);
        g.fill();
        g.fillStyle = '#1c1036';
        g.beginPath();
        g.arc(p.x, p.y, 25, 0, TAU);
        g.fill();
        sym(g, sy[id], p.x, p.y, 15, done[id] ? '#fff' : mono ? '#d8d2ee' : shade(col[id], 0.35), { line: 2.5 });
        lamp(g, p.x + 70, p.y, 15, col[id], done[id] ? 1 : 0);
      }
      // fios ligados
      for (let i = 0; i < n; i++) {
        if (!done[i]) continue;
        const a = L[i];
        const b = R[sockOf(i)];
        cable(g, [a, { x: 420, y: a.y }, { x: 580, y: b.y }, b], 15, col[i], { curve: true, glow: true });
      }
      // fio na mão
      if (drag) {
        const a = drag.side === 0 ? L[drag.i] : R[sockOf(drag.i)];
        const mx = (a.x + c.px) / 2;
        cable(g, [a, { x: mx, y: a.y + 40 }, { x: mx, y: c.py + 40 }, { x: c.px, y: c.py }], 15, col[drag.i], { curve: true });
        ball(g, c.px, c.py, 20, col[drag.i]);
      }
      // plugues
      for (let i = 0; i < n; i++) {
        const p = L[i];
        const sh = wob > 0 && drag === null ? Math.sin(c.t * 60) * 3 * wob : 0;
        g.fillStyle = INK;
        rr(g, p.x - 62, p.y - 22, 50, 44, 10);
        g.fill();
        g.fillStyle = '#8d86a8';
        rr(g, p.x - 58, p.y - 18, 42, 36, 8);
        g.fill();
        ball(g, p.x + sh, p.y, 36, col[i]);
        sym(g, sy[i], p.x + sh, p.y, 17, '#fff', { line: 2.5 });
      }
    },
    down(x, y, c) {
      for (let i = 0; i < n; i++) {
        if (done[i]) continue;
        if (dist(x, y, L[i].x, L[i].y) < 62) drag = { side: 0, i };
        else if (dist(x, y, R[sockOf(i)].x, R[sockOf(i)].y) < 62) drag = { side: 1, i };
        else continue;
        c.sfx.pick();
        return;
      }
    },
    up(x, y, c) {
      if (!drag) return;
      const d = drag;
      drag = null;
      const T = d.side === 0 ? R : L;
      let b = -1;
      let bd = 80;
      T.forEach((p, k) => {
        const q = dist(x, y, p.x, p.y);
        if (q < bd) (bd = q), (b = k);
      });
      if (b < 0) return c.sfx.drop();
      const id = d.side === 0 ? order[b] : b;
      if (id === d.i && !done[id]) {
        done[id] = true;
        const s = R[sockOf(id)];
        c.good(s.x, s.y);
        c.progress(done.filter(Boolean).length / n);
        if (done.every(Boolean)) c.win();
      } else {
        wob = 0.4;
        c.bad(x, y);
      }
    },
    hint(): Gesture | null {
      const i = done.indexOf(false);
      return i < 0 ? null : { t: 'drag', path: [L[i], R[sockOf(i)]] };
    },
    snaps() {
      const o: Pt[] = [];
      for (let i = 0; i < n; i++) if (!done[i]) o.push(L[i]);
      for (let j = 0; j < n; j++) if (!done[order[j]]) o.push(R[j]);
      return o;
    },
  };
}
export const fios: MechDef = { id: 'fios', kind: 'arrastar', name: 'Fios', say: () => '', make };
