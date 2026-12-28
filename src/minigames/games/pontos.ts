/* PONTOS — ligue os pontos na ordem (1, 2, 3…) para desenhar a figura. */
import { INK, PAL, TAU, dist, label, shade } from '../draw';
import type { Ctx, Gesture, Mech, MechDef, Pt } from '../types';

// figuras em coordenadas -1..1 (y para baixo), contorno fechado
const star = (n: number, inner: number): number[][] => [...Array(n * 2)].map((_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / n;
  const r = i & 1 ? inner : 1;
  return [Math.cos(a) * r, Math.sin(a) * r];
});
const SHAPES: number[][][][] = [
  // fácil (4–6 pontos)
  [
    [[0, -1], [1, 0], [0, 1], [-1, 0]],
    [[0, -1], [0.9, -0.2], [0.9, 1], [-0.9, 1], [-0.9, -0.2]],
    [[0, -1], [1, 0.8], [-1, 0.8]].flatMap((p, i, a) => [p, [(p[0] + a[(i + 1) % 3][0]) / 2, (p[1] + a[(i + 1) % 3][1]) / 2]]),
    [[-1, -0.3], [-0.2, -0.3], [-0.2, -1], [1, 0.1], [-0.2, 1], [-0.2, 0.4], [-1, 0.4]].slice(0, 7).filter((_, i) => i !== 6),
  ],
  // médio (8–10)
  [
    star(5, 0.45),
    [[0, -1], [0.5, -0.5], [1, -0.5], [1, 0.3], [0.4, 1], [-0.4, 1], [-1, 0.3], [-1, -0.5], [-0.5, -0.5]],
    [[-1, 0.2], [-0.5, -0.4], [0.3, -0.5], [0.6, -0.9], [0.6, -0.3], [1, 0.1], [0.5, 0.5], [-0.4, 0.6], [-1, 1], [-0.7, 0.4]],
    [[0, -1], [0.3, -0.3], [1, -0.3], [0.45, 0.15], [0.7, 0.9], [0, 0.45], [-0.7, 0.9], [-0.45, 0.15], [-1, -0.3], [-0.3, -0.3]],
  ],
  // difícil (12–16)
  [
    star(6, 0.55),
    star(8, 0.62),
    [[0, -1], [0.25, -0.55], [0.75, -0.7], [0.6, -0.2], [1, 0.1], [0.55, 0.3], [0.6, 0.85], [0.15, 0.6], [0, 1], [-0.15, 0.6], [-0.6, 0.85], [-0.55, 0.3], [-1, 0.1], [-0.6, -0.2], [-0.75, -0.7], [-0.25, -0.55]],
    [[-0.2, -1], [0.2, -1], [0.2, -0.45], [0.75, -0.75], [1, -0.4], [0.45, -0.1], [1, 0.3], [0.7, 0.7], [0.2, 0.35], [0.2, 1], [-0.2, 1], [-0.2, 0.35], [-0.7, 0.7], [-1, 0.3], [-0.45, -0.1], [-1, -0.4], [-0.75, -0.75], [-0.2, -0.45]].filter((_, i) => i % 9 !== 8),
  ],
];
function make(): Mech {
  let pts: Pt[] = [];
  let k = 0; // quantos pontos já ligados (k = n+1 → fechou)
  let col = '#ffcf2e';
  let tracing = false;
  let fill = 0;
  let easy = true;
  const n = () => pts.length;
  const target = (): Pt | null => (k > n() ? null : pts[k % n()]);
  const reach = (c: Ctx) => {
    const p = target()!;
    k++;
    c.sfx.note(k);
    c.spark(p.x, p.y, col, 8);
    c.progress(k / (n() + 1));
    if (k > n()) {
      c.sfx.good();
      c.win();
    }
  };
  const test = (x: number, y: number, c: Ctx) => {
    for (let g = 0; g < 3; g++) {
      const p = target();
      if (!p || dist(x, y, p.x, p.y) > 46) return;
      reach(c);
    }
  };
  return {
    init(c) {
      easy = c.diff < 3;
      const sh = c.pick(SHAPES[c.diff - 1]);
      const mir = c.rng() < 0.5 ? -1 : 1;
      const rot = c.diff === 1 ? 0 : (c.ri(4) * Math.PI) / 2;
      const start = c.ri(sh.length);
      const rev = c.rng() < 0.5;
      const raw = sh.map(([x, y]) => {
        const X = x * mir;
        return { x: 500 + (X * Math.cos(rot) - y * Math.sin(rot)) * 300, y: 318 + (X * Math.sin(rot) + y * Math.cos(rot)) * 225 };
      });
      const ord = [...Array(raw.length).keys()].map((i) => (start + (rev ? raw.length - i : i)) % raw.length);
      pts = ord.map((i) => raw[i]);
      col = c.pick(PAL);
    },
    update(dt) {
      if (k > n()) fill = Math.min(1, fill + dt * 2.5);
    },
    draw(g, c) {
      const N = n();
      // figura fechada: pinta por dentro
      if (k > N) {
        g.beginPath();
        pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
        g.closePath();
        g.globalAlpha = fill;
        g.fillStyle = shade(col, 0.2);
        g.fill();
        g.globalAlpha = 1;
      }
      // pista pontilhada até o próximo (fácil e médio)
      const tg = target();
      if (easy && tg && k > 0) {
        const a = pts[(k - 1) % N];
        g.setLineDash([4, 16]);
        g.lineCap = 'round';
        g.lineWidth = 6;
        g.strokeStyle = 'rgba(255,255,255,.45)';
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(tg.x, tg.y);
        g.stroke();
        g.setLineDash([]);
      }
      // linhas já feitas
      const line = (lw: number, cc: string) => {
        if (k < 1) return;
        g.lineWidth = lw;
        g.strokeStyle = cc;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.beginPath();
        for (let i = 0; i < Math.min(k, N + 1); i++) {
          const p = pts[i % N];
          if (i) g.lineTo(p.x, p.y);
          else g.moveTo(p.x, p.y);
        }
        if (tracing && tg) g.lineTo(c.px, c.py);
        g.stroke();
      };
      line(20, INK);
      line(11, col);
      // pontos
      pts.forEach((p, i) => {
        const done = i < k;
        const next = tg === p && (i === k % N);
        const r = (N > 12 ? 25 : 29) + (next && easy ? Math.sin(c.t * 7) * 4 + 3 : 0);
        g.beginPath();
        g.arc(p.x, p.y, r + 4, 0, TAU);
        g.fillStyle = INK;
        g.fill();
        g.beginPath();
        g.arc(p.x, p.y, r, 0, TAU);
        g.fillStyle = done ? col : next ? '#fff36b' : '#fff';
        g.fill();
        label(g, String(i + 1), p.x, p.y + 1, r * 1.2, done ? '#fff' : INK, done ? { stroke: INK } : {});
      });
    },
    down(x, y, c) {
      tracing = true;
      test(x, y, c);
    },
    move(x, y, c) {
      if (tracing) test(x, y, c);
    },
    up() {
      tracing = false;
    },
    hint(): Gesture | null {
      const N = n();
      if (k > N) return null;
      if (k === 0) return { t: 'tap', ...pts[0] };
      const path: Pt[] = [pts[(k - 1) % N]];
      for (let i = k; i <= Math.min(N, k + 3); i++) path.push(pts[i % N]);
      return { t: 'drag', path };
    },
    snaps: () => pts,
  };
}
export const pontos: MechDef = { id: 'pontos', kind: 'traçar', name: 'Pontos', say: () => '', make };
