/* MEMÓRIA — vire as cartas e ache os pares. */
import { INK, PAL, SYMS, rr, sym, tile, type Sym } from '../draw';
import type { Gesture, Mech, MechDef, Pt } from '../types';

interface Card {
  id: number;
  x: number;
  y: number;
  up: number; // 0 fechada … 1 aberta (animação)
  open: boolean;
  done: boolean;
  pop: number;
}
function make(): Mech {
  let cards: Card[] = [];
  let ss: Sym[] = [];
  let cols: string[] = [];
  let cw = 150;
  let ch = 180;
  let wait = 0; // tempo até desvirar o par errado
  let peek = 0;
  let pairs = 3;
  const openOnes = () => cards.filter((q) => q.open && !q.done);
  return {
    init(c) {
      pairs = [3, 4, 6][c.diff - 1];
      const gc = c.diff === 1 ? 3 : 4;
      const gr = (pairs * 2) / gc;
      ss = c.shuffle(SYMS.slice()).slice(0, pairs);
      cols = c.shuffle(PAL.slice()).slice(0, pairs);
      ch = Math.min(200, 470 / gr - 16);
      cw = Math.min(170, ch * 0.86);
      const ids = c.shuffle([...Array(pairs * 2)].map((_, i) => i >> 1));
      const gx = cw + 22;
      const gy = ch + 16;
      cards = ids.map((id, i) => ({ id, x: 500 + ((i % gc) - (gc - 1) / 2) * gx, y: 322 + (Math.floor(i / gc) - (gr - 1) / 2) * gy, up: 0, open: false, done: false, pop: 0 }));
      // fácil: mostra tudo um instante no começo
      if (c.diff === 1) {
        peek = 1.8;
        cards.forEach((q) => (q.open = true));
      }
    },
    update(dt, c) {
      if (peek > 0 && (peek -= dt) <= 0) cards.forEach((q) => (q.open = false));
      if (wait > 0 && (wait -= dt) <= 0) {
        openOnes().forEach((q) => (q.open = false));
        c.sfx.drop();
      }
      cards.forEach((q) => {
        q.up += ((q.open || q.done ? 1 : 0) - q.up) * Math.min(1, dt * 12);
        q.pop = Math.max(0, q.pop - dt * 2);
      });
    },
    draw(g, c) {
      for (const q of cards) {
        const k = Math.abs(q.up * 2 - 1); // largura na virada
        const face = q.up > 0.5;
        const s = 1 + q.pop * 0.12;
        g.save();
        g.translate(q.x, q.y - q.pop * 14);
        g.scale(Math.max(0.04, k) * s, s);
        if (face) {
          tile(g, -cw / 2, -ch / 2, cw, ch, q.done ? '#eafff0' : '#fff', { r: 20, glow: q.done && q.pop > 0 ? '#7dff9a' : undefined });
          sym(g, ss[q.id], 0, -4, cw * 0.27, cols[q.id], { line: 4 });
        } else {
          tile(g, -cw / 2, -ch / 2, cw, ch, '#7a4ad8', { r: 20 });
          g.strokeStyle = 'rgba(255,255,255,.28)';
          g.lineWidth = 5;
          rr(g, -cw / 2 + 14, -ch / 2 + 14, cw - 28, ch - 34, 12);
          g.stroke();
          sym(g, 'star', 0, -6, cw * 0.16, '#b99cff', { line: 0, rot: Math.sin(c.t * 2 + q.x) * 0.2 });
        }
        g.restore();
      }
      if (peek > 0) {
        g.fillStyle = INK;
        rr(g, 300, 574, 400, 14, 7);
        g.fill();
        g.fillStyle = '#ffcf2e';
        rr(g, 303, 577, 394 * (peek / 1.8), 8, 4);
        g.fill();
      }
    },
    down(x, y, c) {
      if (wait > 0 || peek > 0) return;
      const q = cards.find((k) => !k.done && !k.open && Math.abs(x - k.x) < cw / 2 + 6 && Math.abs(y - k.y) < ch / 2 + 6);
      if (!q) return;
      q.open = true;
      c.sfx.tap();
      const o = openOnes();
      if (o.length < 2) return;
      if (o[0].id === o[1].id) {
        o.forEach((k) => ((k.done = true), (k.pop = 1)));
        c.good(q.x, q.y);
        const n = cards.filter((k) => k.done).length / 2;
        c.progress(n / pairs);
        if (n >= pairs) c.win();
      } else wait = 0.85;
    },
    hint(): Gesture | null {
      if (wait > 0 || peek > 0) return { t: 'wait', ms: 150 };
      const o = openOnes()[0];
      const q = o ? cards.find((k) => k !== o && k.id === o.id && !k.done) : cards.find((k) => !k.done);
      return q ? { t: 'tap', x: q.x, y: q.y } : null;
    },
    snaps: (): Pt[] => cards.filter((q) => !q.done).map((q) => ({ x: q.x, y: q.y })),
  };
}
export const memoria: MechDef = { id: 'memoria', kind: 'toque', name: 'Memória', say: () => '', make };
