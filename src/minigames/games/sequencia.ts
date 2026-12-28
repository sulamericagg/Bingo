/* SEQUÊNCIA — as luzes piscam numa ordem; repita igual. */
import { INK, PAL, SYMS, TAU, dist, lamp, rr, sym, type Sym } from '../draw';
import type { Ctx, Gesture, Mech, MechDef, Pt } from '../types';

function make(): Mech {
  let pads: Pt[] = [];
  let cols: string[] = [];
  let ss: Sym[] = [];
  let seq: number[] = [];
  let rounds: number[] = [];
  let round = 0;
  let at = 0;
  let mode: 'show' | 'in' = 'show';
  let st = 0; // relógio da demonstração
  let lit: number[] = [];
  let R = 78;
  const len = () => rounds[round];
  const startShow = (delay: number) => {
    mode = 'show';
    st = -delay;
    at = 0;
  };
  const flash = (i: number, c: Ctx) => {
    lit[i] = 1;
    c.sfx.note(i * 2);
  };
  return {
    init(c) {
      const n = c.diff + 2;
      rounds = [[2, 3], [3, 4], [3, 4, 5]][c.diff - 1];
      cols = c.shuffle(PAL.slice()).slice(0, n);
      ss = c.shuffle(SYMS.slice()).slice(0, n);
      R = n > 4 ? 66 : 78;
      pads = [...Array(n)].map((_, i) => {
        const a = Math.PI + ((i + 0.5) / n) * Math.PI;
        return { x: 500 + Math.cos(a) * 330, y: 470 + Math.sin(a) * 290 };
      });
      lit = Array(n).fill(0);
      seq = [];
      let prev = -1;
      for (let i = 0; i < rounds[rounds.length - 1]; i++) {
        let v = c.ri(n);
        while (v === prev) v = c.ri(n);
        seq.push(v);
        prev = v;
      }
      startShow(0.9);
    },
    update(dt, c) {
      lit = lit.map((v) => Math.max(0, v - dt * 2.6));
      if (mode !== 'show') return;
      const gap = c.diff === 3 ? 0.52 : 0.68;
      const before = Math.floor(st / gap);
      st += dt;
      const now = Math.floor(st / gap);
      if (st > 0 && now !== before && now >= 0) {
        if (now <= len()) {
          if (now >= 1) flash(seq[now - 1], c);
        } else {
          mode = 'in';
          at = 0;
        }
      }
    },
    draw(g, c) {
      // caixa de música
      g.fillStyle = INK;
      rr(g, 316, 392, 368, 150, 30);
      g.fill();
      g.fillStyle = '#4a3d75';
      rr(g, 322, 398, 356, 138, 26);
      g.fill();
      // olho (olhe!) ou bolinhas (sua vez)
      const L = len();
      for (let i = 0; i < L; i++) {
        const x = 500 + (i - (L - 1) / 2) * 52;
        const on = mode === 'in' ? i < at : st > 0 && i < Math.floor(st / (c.diff === 3 ? 0.52 : 0.68));
        g.beginPath();
        g.arc(x, 486, 17, 0, TAU);
        g.fillStyle = INK;
        g.fill();
        g.beginPath();
        g.arc(x, 486, 12, 0, TAU);
        g.fillStyle = on ? (mode === 'in' ? '#7dff9a' : '#ffe45c') : '#2b1b52';
        g.fill();
      }
      // ícone: olho na demonstração, mão na vez da criança
      g.save();
      g.translate(500, 434);
      if (mode === 'show') {
        g.beginPath();
        g.moveTo(-36, 0);
        g.quadraticCurveTo(0, -30, 36, 0);
        g.quadraticCurveTo(0, 30, -36, 0);
        g.fillStyle = '#fff';
        g.lineWidth = 5;
        g.strokeStyle = INK;
        g.stroke();
        g.fill();
        g.beginPath();
        g.arc(Math.sin(c.t * 3) * 8, 0, 11, 0, TAU);
        g.fillStyle = INK;
        g.fill();
      } else {
        const b = Math.sin(c.t * 6) * 3;
        sym(g, 'circle', 0, b, 13, '#7dff9a', { line: 4 });
        sym(g, 'circle', -40, -b, 9, '#7dff9a', { line: 3 });
        sym(g, 'circle', 40, -b, 9, '#7dff9a', { line: 3 });
      }
      g.restore();
      pads.forEach((p, i) => {
        const on = lit[i];
        g.save();
        g.translate(p.x, p.y);
        g.scale(1 + on * 0.1, 1 + on * 0.1);
        g.fillStyle = INK;
        g.beginPath();
        g.arc(0, 8, R + 8, 0, TAU);
        g.fill();
        lamp(g, 0, 0, R, cols[i], 0.25 + on * 0.75);
        sym(g, ss[i], 0, 0, R * 0.36, on > 0.3 ? '#fff' : 'rgba(255,255,255,.75)', { line: 3 });
        g.restore();
      });
    },
    down(x, y, c) {
      if (mode !== 'in') return;
      const i = pads.findIndex((p) => dist(x, y, p.x, p.y) < R + 14);
      if (i < 0) return;
      if (i === seq[at]) {
        flash(i, c);
        at++;
        c.spark(pads[i].x, pads[i].y, cols[i], 8);
        if (at >= len()) {
          round++;
          c.progress(round / rounds.length);
          if (round >= rounds.length) {
            round = rounds.length - 1;
            mode = 'show';
            st = -99;
            c.win();
          } else {
            c.sfx.good();
            startShow(0.9);
          }
        }
      } else {
        c.bad(pads[i].x, pads[i].y);
        startShow(0.8);
      }
    },
    hint(): Gesture | null {
      if (mode !== 'in') return { t: 'wait', ms: 150 };
      return { t: 'tap', ...pads[seq[at]] };
    },
    snaps: () => pads,
  };
}
export const sequencia: MechDef = { id: 'sequencia', kind: 'toque', name: 'Sequência', say: () => '', make };
