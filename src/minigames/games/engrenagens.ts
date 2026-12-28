/* ENGRENAGENS — escolha a engrenagem do tamanho certo para cada eixo e faça tudo girar. */
import { INK, ball, dist, gear, rr, sym } from '../draw';
import type { Gesture, Mech, MechDef, Pt } from '../types';

const SIZES = [38, 52, 66, 80];
const COLS = ['#3a8aff', '#3ec05a', '#ff8a2a', '#b06aff'];
interface Ax {
  x: number;
  y: number;
  r: number; // raio certo
  put: number; // índice da engrenagem colocada (-1 = vazio; -2 = fixa)
}
interface Gr {
  r: number;
  home: Pt;
  x: number;
  y: number;
  at: number; // eixo onde está (-1 = bandeja)
  col: string;
  shake: number;
}
function make(): Mech {
  let ax: Ax[] = [];
  let gs: Gr[] = [];
  let drag = -1;
  let spin = 0;
  let ghost = true;
  let done = false;
  const teeth = (r: number) => Math.max(6, Math.round(r / 6.4));
  return {
    init(c) {
      const k = c.diff; // eixos vazios
      ghost = c.diff < 3;
      const need = c.shuffle(SIZES.slice()).slice(0, k);
      const rs = [52, ...need, 52];
      // eixos em zigue-zague, cada par encostado (distância = soma dos raios)
      let x = 0;
      let y = 250;
      const pts: Pt[] = [{ x, y }];
      for (let i = 1; i < rs.length; i++) {
        const d = rs[i - 1] + rs[i] - 5;
        const a = (i & 1 ? 1 : -1) * (0.25 + c.rng() * 0.4);
        x += Math.cos(a) * d;
        y += Math.sin(a) * d;
        pts.push({ x, y });
      }
      const minY = Math.min(...pts.map((p, i) => p.y - rs[i]));
      const maxY = Math.max(...pts.map((p, i) => p.y + rs[i]));
      // aumenta tudo até ocupar o quadro (poucas engrenagens = engrenagens grandes)
      const f = Math.min(1.3, 780 / (x + rs[0] + rs[rs.length - 1]), 272 / (maxY - minY));
      const offX = 500 - (x * f) / 2;
      const offY = 204 - ((minY + maxY) / 2) * f;
      ax = pts.map((p, i) => ({ x: p.x * f + offX, y: p.y * f + offY, r: rs[i] * f, put: i === 0 || i === rs.length - 1 ? -2 : -1 }));
      const tray = c.diff === 1 ? c.shuffle([need[0], ...c.shuffle(SIZES.filter((s) => s !== need[0])).slice(0, 2)]) : c.shuffle(SIZES.slice());
      gs = tray.map((r, i) => {
        const home = { x: 500 + (i - (tray.length - 1) / 2) * (tray.length > 3 ? 200 : 240), y: 474 };
        return { r: r * f, home, x: home.x, y: home.y, at: -1, col: COLS[SIZES.indexOf(r)], shake: 0 };
      });
    },
    update(dt) {
      if (done) spin += dt * 2.4;
      gs.forEach((q, i) => {
        q.shake = Math.max(0, q.shake - dt);
        if (i === drag) return;
        const t = q.at >= 0 ? ax[q.at] : q.home;
        q.x += (t.x - q.x) * Math.min(1, dt * 14);
        q.y += (t.y - q.y) * Math.min(1, dt * 14);
      });
    },
    draw(g, c) {
      // placa de trás e bandeja
      g.fillStyle = INK;
      rr(g, 70, 50, 860, 310, 28);
      g.fill();
      g.fillStyle = '#3a2f66';
      rr(g, 76, 56, 848, 298, 24);
      g.fill();
      g.fillStyle = INK;
      rr(g, 70, 370, 860, 216, 26);
      g.fill();
      g.fillStyle = '#5a3a8a';
      rr(g, 76, 376, 848, 204, 22);
      g.fill();
      // rotação de cada eixo (engrenadas: sentidos alternados, velocidade pelo raio)
      let w = 1;
      ax.forEach((a, i) => {
        if (i) w = (-w * ax[i - 1].r) / a.r;
        const rot = spin * w + (i & 1 ? Math.PI / teeth(a.r) : 0);
        if (a.put === -2) gear(g, a.x, a.y, a.r, teeth(a.r), i === 0 && !done ? c.t * 0.6 : rot, i === 0 ? '#ff4f6a' : '#ffcf2e');
        else if (a.put < 0) {
          if (ghost) gear(g, a.x, a.y, a.r, teeth(a.r), 0, '#fff', { ghost: true });
          ball(g, a.x, a.y, 13, '#d8d2ee');
        } else if (a.put !== drag) {
          const q = gs[a.put];
          gear(g, q.x, q.y, q.r, teeth(q.r), rot, q.col);
        }
      });
      const out = ax[ax.length - 1];
      sym(g, 'star', out.x, out.y, 20, done ? '#fff' : '#8a6a1e', { rot: done ? spin * w : 0 });
      sym(g, 'bolt', ax[0].x, ax[0].y, 18, '#fff');
      gs.forEach((q, i) => {
        if (q.at >= 0 || i === drag) return;
        gear(g, q.x + (q.shake > 0 ? Math.sin(c.t * 60) * 6 * q.shake : 0), q.y, q.r, teeth(q.r), 0, q.col);
      });
      if (drag >= 0) gear(g, c.px, c.py, gs[drag].r * 1.06, teeth(gs[drag].r), c.t, gs[drag].col);
    },
    down(x, y, c) {
      if (done) return;
      const i = gs.findIndex((q) => dist(x, y, q.x, q.y) < q.r + 14);
      if (i < 0) return;
      if (gs[i].at >= 0) ax[gs[i].at].put = -1;
      gs[i].at = -1;
      drag = i;
      c.sfx.pick();
    },
    up(x, y, c) {
      if (drag < 0) return;
      const q = gs[drag];
      const i = drag;
      drag = -1;
      q.x = x;
      q.y = y;
      const a = ax.findIndex((k) => k.put === -1 && dist(x, y, k.x, k.y) < 80);
      if (a < 0) return c.sfx.drop();
      if (Math.abs(q.r - ax[a].r) > 0.5) {
        q.shake = 0.5;
        return c.bad(ax[a].x, ax[a].y);
      }
      q.at = a;
      ax[a].put = i;
      c.sfx.click();
      c.good(ax[a].x, ax[a].y);
      const left = ax.filter((k) => k.put === -1).length;
      c.progress(1 - left / (ax.length - 2));
      if (!left) {
        done = true;
        c.win();
      }
    },
    hint(): Gesture | null {
      const a = ax.find((k) => k.put === -1);
      if (!a || done) return null;
      const q = gs.find((k) => k.at < 0 && Math.abs(k.r - a.r) < 0.5)!;
      return { t: 'drag', path: [q.home, { x: a.x, y: a.y }] };
    },
    snaps: () => [...gs.filter((q) => q.at < 0).map((q) => q.home), ...ax.filter((k) => k.put === -1).map((k) => ({ x: k.x, y: k.y }))],
  };
}
export const engrenagens: MechDef = { id: 'engrenagens', kind: 'arrastar', name: 'Engrenagens', say: () => '', make };
