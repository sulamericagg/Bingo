/* ANÉIS — toque nos anéis para girar até o desenho ficar inteiro de novo. */
import { INK, PAL, SYMS, TAU, dist, sym, type Sym } from '../draw';
import type { Gesture, Mech, MechDef, Pt } from '../types';

const CX = 500;
const CY = 312;
function make(): Mech {
  let n = 2; // anéis que giram
  let steps = 4;
  let off: number[] = []; // passos fora do lugar (0 = certo)
  let vis: number[] = [];
  let linked = false;
  let pics: Sym[] = [];
  let cols: string[] = [];
  let R0 = 70;
  let RW = 62;
  let done = false;
  const rin = (i: number) => R0 + i * RW;
  const turn = (i: number) => {
    off[i] = (off[i] + 1) % steps;
  };
  /** desenho inteiro: fatias de cores diferentes, cada uma com o seu símbolo repetido do miolo até a borda */
  const picture = (g: CanvasRenderingContext2D, R: number) => {
    for (let k = 0; k < steps; k++) {
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, R, (k / steps) * TAU - Math.PI / 2, ((k + 1) / steps) * TAU - Math.PI / 2);
      g.closePath();
      g.fillStyle = cols[k];
      g.fill();
    }
    g.strokeStyle = 'rgba(42,11,92,.55)';
    g.lineWidth = 5;
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * TAU - Math.PI / 2;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos(a) * R, Math.sin(a) * R);
      g.stroke();
    }
    for (let k = 0; k < steps; k++) {
      const a = ((k + 0.5) / steps) * TAU - Math.PI / 2;
      for (let i = 0; i <= n; i++) {
        const r = i === 0 ? R0 * 0.62 : (rin(i - 1) + rin(i)) / 2;
        const sz = Math.min(RW * 0.3, (r * TAU) / steps / 3.2, 22);
        sym(g, pics[k], Math.cos(a) * r, Math.sin(a) * r, sz, '#ffffff', { line: 3, rot: a + Math.PI / 2 });
      }
    }
  };
  return {
    init(c) {
      n = c.diff + 1;
      steps = [4, 6, 8][c.diff - 1];
      linked = c.diff === 3;
      RW = n > 3 ? 48 : n > 2 ? 60 : 78;
      R0 = n > 3 ? 62 : 74;
      pics = c.shuffle(SYMS.slice()).slice(0, steps);
      cols = c.shuffle(PAL.slice()).slice(0, steps);
      off = [...Array(n)].map(() => 1 + c.ri(steps - 1));
      vis = off.map((v) => -v);
    },
    update(dt) {
      vis = vis.map((v, i) => {
        const tgt = -off[i];
        // sempre anima para frente (sentido horário)
        let d = tgt - v;
        while (d > 0.001) d -= steps;
        while (d < -steps) d += steps;
        return Math.abs(d) < 0.002 ? tgt : v + d * Math.min(1, dt * 12);
      });
    },
    draw(g, c) {
      const RO = rin(n);
      g.fillStyle = INK;
      g.beginPath();
      g.arc(CX, CY + 8, RO + 20, 0, TAU);
      g.fill();
      g.fillStyle = '#8d86a8';
      g.beginPath();
      g.arc(CX, CY, RO + 14, 0, TAU);
      g.fill();
      for (let i = n; i >= 0; i--) {
        // i = 0 é o miolo (fixo); 1..n são os anéis
        const ro = i === 0 ? R0 : rin(i);
        const ri = i === 0 ? 0 : rin(i - 1);
        g.save();
        g.beginPath();
        g.arc(CX, CY, ro - 2, 0, TAU);
        if (ri) g.arc(CX, CY, ri + 2, 0, TAU, true);
        g.clip('evenodd');
        g.translate(CX, CY);
        if (i > 0) g.rotate((-vis[i - 1] / steps) * TAU);
        picture(g, RO);
        g.restore();
        g.lineWidth = 6;
        g.strokeStyle = INK;
        g.beginPath();
        g.arc(CX, CY, ro, 0, TAU);
        g.stroke();
        if (i > 0 && !done && off[i - 1] === 0) {
          g.strokeStyle = 'rgba(125,255,154,.9)';
          g.lineWidth = 4;
          g.beginPath();
          g.arc(CX, CY, ro - 6, 0, TAU);
          g.stroke();
        }
      }
      // setinhas de girar
      if (!done) {
        const a = c.t * 1.5;
        for (let i = 0; i < n; i++) {
          if (off[i] === 0) continue;
          const r = (rin(i) + rin(i + 1)) / 2;
          g.strokeStyle = 'rgba(255,255,255,.8)';
          g.lineWidth = 5;
          g.lineCap = 'round';
          g.beginPath();
          g.arc(CX, CY, r, a + i, a + i + 0.5);
          g.stroke();
        }
      }
    },
    down(x, y, c) {
      if (done) return;
      const d = dist(x, y, CX, CY);
      const i = Math.floor((d - R0) / RW);
      if (d < R0 || i < 0 || i >= n) return;
      turn(i);
      if (linked && i > 0) turn(i - 1);
      c.sfx.click();
      const ok = off.filter((v) => v === 0).length;
      c.progress(ok / n);
      if (ok === n) {
        done = true;
        c.good(CX, CY);
        c.win();
      }
    },
    hint(): Gesture | null {
      if (done) return null;
      // de fora para dentro (no difícil, cada anel arrasta o de dentro junto)
      for (let i = n - 1; i >= 0; i--) if (off[i] !== 0) return { t: 'tap', x: CX, y: CY - (rin(i) + rin(i + 1)) / 2 };
      return null;
    },
    snaps: (): Pt[] => [...Array(n)].map((_, i) => ({ x: CX, y: CY - (rin(i) + rin(i + 1)) / 2 })),
  };
}
export const aneis: MechDef = { id: 'aneis', kind: 'toque', name: 'Anéis', say: () => '', make };
