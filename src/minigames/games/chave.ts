/* CHAVE — olhe o desenho da fechadura e arraste a chave que encaixa. */
import { INK, PAL, TAU, dist, keyShape, rr, tile } from '../draw';
import type { Ctx, Gesture, Mech, MechDef, Pt } from '../types';

const LOCK: Pt = { x: 740, y: 330 };
function make(): Mech {
  let keys: { teeth: number[]; home: Pt; x: number; y: number; col: string; shake: number }[] = [];
  let right = 0;
  let drag = -1;
  let rounds = 1;
  let round = 0;
  let inT = -1; // animação da chave entrando e girando
  const H = [0.25, 0.6, 1];
  const build = (c: Ctx) => {
    const n = c.diff + 2;
    const nt = c.diff + 2;
    const base = [...Array(nt)].map(() => c.pick(H));
    if (base.every((v) => v === base[0])) base[0] = base[0] === 1 ? 0.25 : 1;
    const sets: number[][] = [base];
    let guard = 0;
    while (sets.length < n && guard++ < 200) {
      const t = base.slice();
      // difícil: muda só um dente; fácil: muda quase tudo
      const changes = c.diff === 3 ? 1 : c.diff === 2 ? 2 : nt;
      for (let k = 0; k < changes; k++) {
        const i = c.ri(nt);
        t[i] = c.pick(H.filter((v) => v !== t[i]));
      }
      if (!sets.some((s) => s.every((v, i) => v === t[i]))) sets.push(t);
    }
    const idx = c.shuffle([...Array(sets.length).keys()]);
    const cols = c.shuffle(PAL.slice());
    keys = idx.map((si, i) => {
      const home = { x: 230, y: 330 + (i - (sets.length - 1) / 2) * (sets.length > 4 ? 98 : 112) };
      return { teeth: sets[si], home, x: home.x, y: home.y, col: cols[i % cols.length], shake: 0 };
    });
    right = idx.indexOf(0);
    drag = -1;
    inT = -1;
  };
  return {
    init(c) {
      rounds = c.diff === 1 ? 1 : 2;
      build(c);
    },
    update(dt, c) {
      keys.forEach((k, i) => {
        k.shake = Math.max(0, k.shake - dt);
        if (i !== drag && inT < 0) {
          k.x += (k.home.x - k.x) * Math.min(1, dt * 10);
          k.y += (k.home.y - k.y) * Math.min(1, dt * 10);
        }
      });
      if (inT >= 0) {
        inT += dt;
        const k = keys[right];
        k.x += (LOCK.x - 40 - k.x) * Math.min(1, dt * 12);
        k.y += (LOCK.y - k.y) * Math.min(1, dt * 12);
        if (inT > 0.9) {
          round++;
          c.progress(round / rounds);
          if (round >= rounds) {
            inT = -2;
            c.win();
          } else build(c);
        }
      }
    },
    draw(g, c) {
      // fechadura
      tile(g, LOCK.x - 170, LOCK.y - 190, 340, 380, '#8d86a8', { r: 40 });
      g.fillStyle = INK;
      rr(g, LOCK.x - 140, LOCK.y - 62, 280, 124, 26);
      g.fill();
      g.fillStyle = '#1c1036';
      rr(g, LOCK.x - 134, LOCK.y - 56, 268, 112, 22);
      g.fill();
      for (const [dx, dy] of [[-130, -150], [130, -150], [-130, 150], [130, 150]]) {
        g.beginPath();
        g.arc(LOCK.x + dx, LOCK.y + dy, 13, 0, TAU);
        g.fillStyle = INK;
        g.fill();
        g.beginPath();
        g.arc(LOCK.x + dx, LOCK.y + dy, 8, 0, TAU);
        g.fillStyle = '#d8d2ee';
        g.fill();
      }
      // molde da chave (silhueta clara)
      if (inT < 0.25) keyShape(g, LOCK.x - 6, LOCK.y, 1.12, keys[right].teeth, '#fff6c8', { hole: true });
      // prateleira
      g.fillStyle = INK;
      rr(g, 60, 60, 340, 520, 28);
      g.fill();
      g.fillStyle = '#5a3a8a';
      rr(g, 66, 66, 328, 508, 24);
      g.fill();
      keys.forEach((k, i) => {
        if (i === drag || (i === right && inT >= 0)) return;
        g.fillStyle = 'rgba(0,0,0,.22)';
        rr(g, k.home.x - 130, k.home.y - 42, 260, 84, 20);
        g.fill();
        keyShape(g, k.x + (k.shake > 0 ? Math.sin(c.t * 60) * 6 * k.shake : 0), k.y, 1.12, k.teeth, k.col);
      });
      const top = drag >= 0 ? keys[drag] : inT >= 0 ? keys[right] : null;
      if (top) {
        g.save();
        g.translate(top.x, top.y);
        if (inT > 0.35) g.scale(1, Math.cos(Math.min(1, (inT - 0.35) / 0.4) * Math.PI));
        keyShape(g, 0, 0, 1.18, top.teeth, top.col);
        g.restore();
      }
    },
    down(x, y, c) {
      if (inT !== -1) return;
      const i = keys.findIndex((k) => Math.abs(x - k.x) < 135 && Math.abs(y - k.y) < 48);
      if (i < 0) return;
      drag = i;
      c.sfx.pick();
    },
    move(x, y) {
      if (drag < 0) return;
      keys[drag].x = x;
      keys[drag].y = y;
    },
    up(x, y, c) {
      if (drag < 0) return;
      const i = drag;
      drag = -1;
      if (dist(x, y, LOCK.x, LOCK.y) > 210) return c.sfx.drop();
      if (i === right) {
        inT = 0;
        c.sfx.unlock2();
        c.good(LOCK.x, LOCK.y);
      } else {
        keys[i].shake = 0.5;
        c.bad(LOCK.x, LOCK.y);
      }
    },
    hint(): Gesture | null {
      if (inT !== -1) return inT === -2 ? null : { t: 'wait', ms: 150 };
      return { t: 'drag', path: [keys[right].home, LOCK] };
    },
    snaps: () => [...keys.map((k) => k.home), LOCK],
  };
}
export const chave: MechDef = { id: 'chave', kind: 'arrastar', name: 'Chave', say: () => '', make };
