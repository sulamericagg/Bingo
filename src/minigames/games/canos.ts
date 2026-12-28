/* CANOS — toque nos canos para girar e levar a água da torneira até a flor. */
import { INK, TAU, rr, shade, sym, tile } from '../draw';
import type { Gesture, Mech, MechDef, Pt } from '../types';

// bits: 1=N 2=L 4=S 8=O
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
const rotM = (m: number, k: number): number => {
  for (let i = 0; i < (k & 3); i++) m = ((m << 1) & 15) | (m >> 3);
  return m;
};
interface Cell {
  base: number; // máscara na rotação 0 (0 = pedra)
  rot: number;
  sol: number; // máscara certa (só no caminho)
  path: boolean;
  vis: number; // rotação desenhada (animação)
}
function make(): Mech {
  let cols = 3;
  let rows = 3;
  let cs = 120;
  let ox = 0;
  let oy = 0;
  let cells: Cell[] = [];
  let srcRow = 0;
  let endRow = 0;
  let order: number[] = [];
  let wet = new Set<number>();
  let flow = 0;
  let solved = false;
  const at = (x: number, y: number) => cells[y * cols + x];
  const mask = (q: Cell) => rotM(q.base, q.rot);
  const center = (i: number): Pt => ({ x: ox + ((i % cols) + 0.5) * cs, y: oy + (Math.floor(i / cols) + 0.5) * cs });
  const flood = () => {
    wet = new Set();
    let reached = false;
    const start = srcRow * cols;
    if (!(mask(cells[start]) & 8)) return false;
    const st = [start];
    wet.add(start);
    while (st.length) {
      const i = st.pop()!;
      const x = i % cols;
      const y = Math.floor(i / cols);
      const m = mask(cells[i]);
      if (x === cols - 1 && y === endRow && m & 2) reached = true;
      for (let d = 0; d < 4; d++) {
        if (!(m & (1 << d))) continue;
        const nx = x + DX[d];
        const ny = y + DY[d];
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const j = ny * cols + nx;
        if (wet.has(j) || !(mask(cells[j]) & (1 << ((d + 2) & 3)))) continue;
        wet.add(j);
        st.push(j);
      }
    }
    return reached;
  };
  return {
    init(c) {
      [cols, rows] = [[3, 3], [4, 3], [5, 4]][c.diff - 1];
      cs = Math.min(760 / cols, 470 / rows);
      ox = 500 - (cols * cs) / 2;
      oy = 320 - (rows * cs) / 2;
      // caminho: passeio sem cruzar da coluna 0 até a última
      for (let tries = 0; tries < 60; tries++) {
        srcRow = c.ri(rows);
        const seen = new Set<number>();
        const p: number[] = [];
        let x = 0;
        let y = srcRow;
        seen.add(y * cols);
        p.push(y * cols);
        let ok = true;
        while (x < cols - 1 || p.length < cols + (c.diff > 1 ? 2 : 0)) {
          const opt = [0, 1, 1, 2, 3].filter((d) => {
            const nx = x + DX[d];
            const ny = y + DY[d];
            return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen.has(ny * cols + nx) && (d !== 3 || c.diff === 3);
          });
          if (!opt.length || p.length > cols * rows - 2) {
            ok = x === cols - 1;
            break;
          }
          if (x === cols - 1 && p.length >= cols + (c.diff > 1 ? 2 : 0)) break;
          const d = c.pick(opt);
          x += DX[d];
          y += DY[d];
          seen.add(y * cols + x);
          p.push(y * cols + x);
        }
        if (!ok || x !== cols - 1) continue;
        order = p;
        endRow = y;
        break;
      }
      if (!order.length) {
        srcRow = endRow = 0;
        order = [...Array(cols).keys()];
      }
      cells = [...Array(cols * rows)].map(() => ({ base: 0, rot: 0, sol: 0, path: false, vis: 0 }));
      order.forEach((i, k) => {
        const x = i % cols;
        const y = Math.floor(i / cols);
        let m = 0;
        const link = (j: number) => {
          const jx = j % cols;
          const jy = Math.floor(j / cols);
          for (let d = 0; d < 4; d++) if (x + DX[d] === jx && y + DY[d] === jy) m |= 1 << d;
        };
        if (k === 0) m |= 8;
        else link(order[k - 1]);
        if (k === order.length - 1) m |= 2;
        else link(order[k + 1]);
        const q = cells[i];
        q.sol = m;
        q.path = true;
        q.base = m === 5 || m === 10 ? 5 : 3; // reto ou curva
      });
      // enfeites: canos soltos nas outras casas (médio/difícil)
      cells.forEach((q) => {
        if (!q.path && c.diff > 1 && c.rng() < 0.6) q.base = c.rng() < 0.5 ? 5 : 3;
      });
      for (let tries = 0; tries < 20; tries++) {
        cells.forEach((q) => {
          if (q.base) q.rot = q.vis = c.ri(4);
        });
        const wrong = order.filter((i) => mask(cells[i]) !== cells[i].sol).length;
        if (wrong >= Math.min(order.length, 2 + c.diff) && !flood()) break;
      }
      flood();
    },
    update(dt) {
      cells.forEach((q) => {
        if (q.vis !== q.rot) q.vis = Math.min(q.rot, q.vis + dt * 9);
      });
      flow += dt;
    },
    draw(g, c) {
      // torneira e flor
      const sy = oy + (srcRow + 0.5) * cs;
      const ey = oy + (endRow + 0.5) * cs;
      const pw = cs * 0.3;
      g.fillStyle = INK;
      g.fillRect(ox - 74, sy - pw / 2 - 4, 80, pw + 8);
      g.fillStyle = '#3a8aff';
      g.fillRect(ox - 74, sy - pw / 2, 80, pw);
      tile(g, ox - 118, sy - 46, 62, 92, '#ff4f6a', { r: 16 });
      sym(g, 'drop', ox - 87, sy, 20, '#bfe4ff', { line: 3 });
      g.fillStyle = INK;
      g.fillRect(ox + cols * cs - 6, ey - pw / 2 - 4, 70, pw + 8);
      g.fillStyle = solved ? '#3a8aff' : '#8d86a8';
      g.fillRect(ox + cols * cs - 6, ey - pw / 2, 70, pw);
      sym(g, 'flower', ox + cols * cs + 92, ey, solved ? 40 + Math.sin(c.t * 6) * 3 : 32, solved ? '#ff7ad0' : '#8d86a8', { rot: solved ? c.t : 0 });
      // casas
      for (let i = 0; i < cells.length; i++) {
        const q = cells[i];
        const p = center(i);
        tile(g, p.x - cs / 2 + 4, p.y - cs / 2 + 4, cs - 8, cs - 8, q.base ? '#6a5a9a' : '#4a3d75', { r: 16, flat: !q.base });
        if (!q.base) {
          g.fillStyle = 'rgba(255,255,255,.07)';
          g.beginPath();
          g.arc(p.x - cs * 0.15, p.y + cs * 0.08, cs * 0.12, 0, TAU);
          g.arc(p.x + cs * 0.18, p.y - cs * 0.12, cs * 0.08, 0, TAU);
          g.fill();
          continue;
        }
        const w = wet.has(i);
        g.save();
        g.translate(p.x, p.y);
        g.rotate((q.vis * Math.PI) / 2);
        const body = (lw: number, col: string) => {
          g.lineWidth = lw;
          g.strokeStyle = col;
          g.lineCap = 'butt';
          g.lineJoin = 'round';
          g.beginPath();
          const h = cs / 2 - 4;
          if (q.base === 5) {
            g.moveTo(0, -h);
            g.lineTo(0, h);
          } else {
            g.moveTo(0, -h);
            g.lineTo(0, 0);
            g.lineTo(h, 0);
          }
          g.stroke();
        };
        body(pw + 10, INK);
        body(pw, w ? '#3a8aff' : '#a9a3c4');
        body(pw * 0.32, w ? '#9fd0ff' : '#d8d2ee');
        if (w) {
          // bolhas correndo
          g.fillStyle = 'rgba(255,255,255,.8)';
          const k = (flow * 1.4 + i * 0.37) % 1;
          const h = cs / 2 - 8;
          const bx = q.base === 5 ? 0 : k < 0.5 ? 0 : (k - 0.5) * 2 * h;
          const by = q.base === 5 ? -h + k * 2 * h : k < 0.5 ? -h + k * 2 * h : 0;
          g.beginPath();
          g.arc(bx, by, pw * 0.14, 0, TAU);
          g.fill();
        }
        g.restore();
      }
      g.lineWidth = 6;
      g.strokeStyle = shade('#4a3d75', -0.4);
      rr(g, ox - 2, oy - 2, cols * cs + 4, rows * cs + 4, 22);
      g.stroke();
    },
    down(x, y, c) {
      if (solved) return;
      const cx = Math.floor((x - ox) / cs);
      const cy = Math.floor((y - oy) / cs);
      if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return;
      const q = at(cx, cy);
      if (!q.base) return;
      q.rot++;
      c.sfx.click();
      const before = wet.size;
      if (flood()) {
        solved = true;
        c.sfx.swish();
        c.win();
      } else if (wet.size > before) c.sfx.swish();
      c.progress(Math.min(1, wet.size / order.length));
    },
    hint(): Gesture | null {
      if (solved) return null;
      for (const i of order) if (mask(cells[i]) !== cells[i].sol) return { t: 'tap', ...center(i) };
      return null;
    },
    snaps: () => cells.map((q, i) => (q.base ? center(i) : null)).filter((p): p is Pt => !!p),
  };
}
export const canos: MechDef = { id: 'canos', kind: 'toque', name: 'Canos', say: () => '', make };
