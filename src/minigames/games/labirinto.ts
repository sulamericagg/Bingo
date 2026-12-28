/* LABIRINTO — leve a bolinha pelo caminho até a estrela. */
import { INK, ball, sym, tile } from '../draw';
import type { Ctx, Gesture, Mech, MechDef, Pt } from '../types';

const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
const DN = ['up', 'right', 'down', 'left'] as const;
function make(): Mech {
  let cols = 6;
  let rows = 4;
  let cs = 100;
  let ox = 0;
  let oy = 0;
  let open: number[] = []; // bits de passagem por casa
  let pos = 0;
  let goal = 0;
  let trail: number[] = [];
  let drag = false;
  let bx = 0;
  let by = 0;
  const P = (i: number): Pt => ({ x: ox + ((i % cols) + 0.5) * cs, y: oy + (Math.floor(i / cols) + 0.5) * cs });
  const solve = (): number[] => {
    const prev = new Map<number, number>([[pos, -1]]);
    const q = [pos];
    while (q.length) {
      const i = q.shift()!;
      if (i === goal) break;
      for (let d = 0; d < 4; d++) {
        if (!(open[i] & (1 << d))) continue;
        const j = i + DX[d] + DY[d] * cols;
        if (prev.has(j)) continue;
        prev.set(j, i);
        q.push(j);
      }
    }
    const path: number[] = [];
    for (let i = goal; i !== -1 && prev.has(i); i = prev.get(i)!) path.unshift(i);
    return path;
  };
  const go = (j: number, c: Ctx) => {
    if (trail.length > 1 && trail[trail.length - 2] === j) trail.pop();
    else trail.push(j);
    pos = j;
    c.sfx.click();
    if (pos === goal) {
      c.good(P(goal).x, P(goal).y);
      c.win();
    }
  };
  return {
    init(c) {
      [cols, rows] = [[6, 4], [8, 5], [10, 6]][c.diff - 1];
      cs = Math.min(880 / cols, 500 / rows);
      ox = 500 - (cols * cs) / 2;
      oy = 318 - (rows * cs) / 2;
      open = Array(cols * rows).fill(0);
      // labirinto perfeito (busca em profundidade)
      const seen = new Set<number>([0]);
      const st = [0];
      while (st.length) {
        const i = st[st.length - 1];
        const x = i % cols;
        const y = Math.floor(i / cols);
        const opt = [0, 1, 2, 3].filter((d) => {
          const nx = x + DX[d];
          const ny = y + DY[d];
          return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen.has(ny * cols + nx);
        });
        if (!opt.length) {
          st.pop();
          continue;
        }
        const d = c.pick(opt);
        const j = i + DX[d] + DY[d] * cols;
        open[i] |= 1 << d;
        open[j] |= 1 << ((d + 2) & 3);
        seen.add(j);
        st.push(j);
      }
      pos = c.ri(rows) * cols;
      // chegada: a casa mais longe na última coluna
      let best = -1;
      let bl = -1;
      for (let y = 0; y < rows; y++) {
        goal = y * cols + cols - 1;
        const l = solve().length;
        if (l > bl) (bl = l), (best = goal);
      }
      goal = best;
      trail = [pos];
      bx = P(pos).x;
      by = P(pos).y;
    },
    update(dt) {
      const p = P(pos);
      bx += (p.x - bx) * Math.min(1, dt * 22);
      by += (p.y - by) * Math.min(1, dt * 22);
    },
    draw(g, c) {
      tile(g, ox - 14, oy - 14, cols * cs + 28, rows * cs + 28, '#3e8a4a', { r: 22, flat: true });
      // rastro
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(255,255,255,.4)';
      g.lineWidth = cs * 0.2;
      g.beginPath();
      trail.forEach((i, k) => (k ? g.lineTo(P(i).x, P(i).y) : g.moveTo(P(i).x, P(i).y)));
      g.stroke();
      // paredes
      const wall = (lw: number, col: string) => {
        g.lineWidth = lw;
        g.strokeStyle = col;
        g.beginPath();
        for (let i = 0; i < open.length; i++) {
          const x = ox + (i % cols) * cs;
          const y = oy + Math.floor(i / cols) * cs;
          if (!(open[i] & 2) && i % cols < cols - 1) {
            g.moveTo(x + cs, y);
            g.lineTo(x + cs, y + cs);
          }
          if (!(open[i] & 4) && Math.floor(i / cols) < rows - 1) {
            g.moveTo(x, y + cs);
            g.lineTo(x + cs, y + cs);
          }
        }
        g.rect(ox, oy, cols * cs, rows * cs);
        g.stroke();
      };
      wall(cs * 0.2 + 8, INK);
      wall(cs * 0.2, '#1f5a2c');
      wall(cs * 0.07, '#5fc26a');
      const gp = P(goal);
      sym(g, 'star', gp.x, gp.y, cs * 0.3 + Math.sin(c.t * 5) * 2, '#ffcf2e', { rot: Math.sin(c.t * 2) * 0.2 });
      ball(g, bx, by, cs * (drag ? 0.33 : 0.3), '#ff4f6a');
    },
    down(x, y, c) {
      drag = true;
      this.move!(x, y, c);
    },
    move(x, y, c) {
      if (!drag || pos === goal) return;
      // anda casa a casa na direção do dedo, enquanto houver passagem
      for (let n = 0; n < 4; n++) {
        const p = P(pos);
        const dx = x - p.x;
        const dy = y - p.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < cs * 0.55) return;
        const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
        const d2 = Math.abs(dx) > Math.abs(dy) ? (dy > 0 ? 2 : 0) : dx > 0 ? 1 : 3;
        const min = Math.min(Math.abs(dx), Math.abs(dy));
        if (open[pos] & (1 << d)) go(pos + DX[d] + DY[d] * cols, c);
        else if (min > cs * 0.55 && open[pos] & (1 << d2)) go(pos + DX[d2] + DY[d2] * cols, c);
        else return;
        if (pos === goal) return;
      }
    },
    up() {
      drag = false;
    },
    key(k, c) {
      const d = DN.indexOf(k);
      if (pos !== goal && open[pos] & (1 << d)) go(pos + DX[d] + DY[d] * cols, c);
      return true;
    },
    hint(): Gesture | null {
      if (pos === goal) return null;
      return { t: 'drag', path: solve().slice(0, 9).map(P) };
    },
    keyHint() {
      const s = solve();
      if (s.length < 2) return null;
      const d = s[1] - s[0];
      return d === 1 ? 'right' : d === -1 ? 'left' : d > 0 ? 'down' : 'up';
    },
  };
}
export const labirinto: MechDef = { id: 'labirinto', kind: 'traçar', name: 'Labirinto', say: () => '', make };
