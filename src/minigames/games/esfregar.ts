/* ESFREGAR — esfregue a sujeira até a placa dourada aparecer inteira. */
import { INK, PAL, SYMS, TAU, ball, rr, sym, tile, type Sym } from '../draw';
import type { Ctx, Gesture, Mech, MechDef, Pt } from '../types';

const GX = 10;
const GY = 6;
const X0 = 130;
const Y0 = 90;
const CW = 74;
const CH = 74;
function make(): Mech {
  let dirt: number[] = [];
  let jit: number[] = [];
  let hard = 1;
  let scrubbing = false;
  let lx = 0;
  let ly = 0;
  let prize: Sym = 'star';
  let pcol = '#ffcf2e';
  let snd = 0;
  let done = false;
  let bubbles: { x: number; y: number; l: number; r: number }[] = [];
  const P = (i: number): Pt => ({ x: X0 + ((i % GX) + 0.5) * CW, y: Y0 + (Math.floor(i / GX) + 0.5) * CH });
  const left = () => dirt.filter((d) => d > 0.05).length;
  const rub = (x: number, y: number, amt: number) => {
    for (let i = 0; i < dirt.length; i++) {
      if (dirt[i] <= 0) continue;
      const p = P(i);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < 78) dirt[i] = Math.max(0, dirt[i] - (amt * (1 - d / 100)) / hard);
    }
  };
  const stroke = (x: number, y: number, c: Ctx) => {
    const L = Math.hypot(x - lx, y - ly);
    const n = Math.max(1, Math.ceil(L / 22));
    for (let k = 1; k <= n; k++) rub(lx + ((x - lx) * k) / n, ly + ((y - ly) * k) / n, 0.2);
    lx = x;
    ly = y;
    snd += L;
    if (snd > 60) {
      snd = 0;
      c.sfx.swish();
      bubbles.push({ x: x + (Math.random() - 0.5) * 50, y: y + (Math.random() - 0.5) * 50, l: 0.7, r: 6 + Math.random() * 10 });
    }
    const rest = left();
    c.progress(1 - rest / dirt.length);
    if (!done && rest <= 2) {
      done = true;
      dirt.fill(0);
      c.good(500, 310);
      c.win();
    }
  };
  return {
    init(c) {
      hard = [1, 1.8, 2.6][c.diff - 1];
      dirt = [...Array(GX * GY)].map(() => 0.75 + c.rng() * 0.25);
      jit = dirt.map(() => c.rng());
      prize = c.pick(SYMS.filter((s) => s !== 'circle' && s !== 'square'));
      pcol = c.pick(PAL);
    },
    update(dt) {
      bubbles = bubbles.filter((b) => (b.l -= dt) > 0);
    },
    draw(g, c) {
      // placa dourada com o prêmio
      tile(g, X0 - 14, Y0 - 14, GX * CW + 28, GY * CH + 28, '#ffd95a', { r: 30 });
      g.fillStyle = 'rgba(255,255,255,.35)';
      rr(g, X0 + 6, Y0 + 4, GX * CW - 12, 26, 13);
      g.fill();
      sym(g, prize, 500, Y0 + (GY * CH) / 2, 128, pcol, { line: 7, rot: done ? Math.sin(c.t * 6) * 0.12 : 0 });
      for (const [dx, dy] of [[-250, -130], [250, -130], [-250, 130], [250, 130]]) sym(g, 'diamond', 500 + dx, Y0 + (GY * CH) / 2 + dy, 22, '#fff', { line: 3 });
      // sujeira (por cima), recortada na placa
      g.save();
      rr(g, X0 - 8, Y0 - 8, GX * CW + 16, GY * CH + 16, 24);
      g.clip();
      for (let pass = 0; pass < 2; pass++)
        for (let i = 0; i < dirt.length; i++) {
          const d = dirt[i];
          if (d <= 0.02) continue;
          const p = P(i);
          const j = jit[i];
          g.globalAlpha = Math.min(1, d * 1.5);
          g.fillStyle = pass === 0 ? '#3b5a2a' : j > 0.5 ? '#5f8a3a' : '#6a5a3a';
          g.beginPath();
          g.arc(p.x + (j - 0.5) * 16, p.y + (0.5 - j) * 14, (pass === 0 ? 60 : 40) * (0.55 + d * 0.5), 0, TAU);
          g.fill();
        }
      g.globalAlpha = 1;
      g.restore();
      for (const b of bubbles) {
        g.globalAlpha = Math.min(1, b.l * 2);
        g.strokeStyle = '#fff';
        g.lineWidth = 3;
        g.beginPath();
        g.arc(b.x, b.y - (0.7 - b.l) * 40, b.r, 0, TAU);
        g.stroke();
      }
      g.globalAlpha = 1;
      // esponja
      if (scrubbing) {
        g.save();
        g.translate(c.px, c.py);
        g.rotate(Math.sin(c.t * 20) * 0.12);
        tile(g, -46, -34, 92, 62, '#ffe45c', { r: 16 });
        g.fillStyle = '#3ec05a';
        rr(g, -43, -31, 86, 16, 8);
        g.fill();
        g.restore();
      } else void ball;
      void INK;
    },
    down(x, y, c) {
      scrubbing = true;
      lx = x;
      ly = y;
      stroke(x, y, c);
    },
    move(x, y, c) {
      if (scrubbing) stroke(x, y, c);
    },
    up() {
      scrubbing = false;
    },
    hint(): Gesture | null {
      if (done) return null;
      // vai-e-vem pelas casas mais sujas, linha a linha
      const path: Pt[] = [];
      for (let r = 0; r < GY && path.length < 8; r++) {
        const row = [...Array(GX).keys()].map((x) => r * GX + x).filter((i) => dirt[i] > 0.05);
        if (!row.length) continue;
        if (r & 1) row.reverse();
        const pts = row.length > 4 ? [row[0], row[Math.floor(row.length / 3)], row[Math.floor((row.length * 2) / 3)], row[row.length - 1]] : row;
        pts.forEach((i) => path.push(P(i)));
      }
      if (path.length === 1) path.push({ x: path[0].x + 2, y: path[0].y });
      return path.length ? { t: 'drag', path } : null;
    },
    snaps: () => dirt.map((d, i) => (d > 0.05 ? P(i) : null)).filter((p): p is Pt => !!p),
  };
}
export const esfregar: MechDef = { id: 'esfregar', kind: 'traçar', name: 'Esfregar', say: () => '', make };
