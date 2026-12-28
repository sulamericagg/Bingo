/* MANIVELA — gire a manivela no sentido da seta para levantar o portão. */
import { INK, TAU, angd, arrow, ball, cable, clamp, dist, rr, sym, tile } from '../draw';
import type { Ctx, Gesture, Mech, MechDef, Pt } from '../types';

const CX = 310;
const CY = 340;
const RA = 125;
function make(): Mech {
  let ang = 0;
  let dir = 1;
  let need = TAU * 2;
  let got = 0;
  let grab = false;
  let last = 0;
  let clickA = 0;
  let leak = 0;
  let wrong = 0;
  const turn = (d: number, c: Ctx) => {
    ang += d;
    if (d * dir > 0) {
      got = Math.min(need, got + Math.abs(d));
      clickA += Math.abs(d);
      if (clickA > 0.5) {
        clickA = 0;
        c.sfx.click();
      }
      c.progress(got / need);
      if (got >= need) {
        c.sfx.unlock2();
        c.win();
      }
    } else if (Math.abs(d) > 0.01) wrong = 0.5;
  };
  return {
    init(c) {
      dir = c.rng() < 0.5 ? 1 : -1;
      need = TAU * (c.diff + 1);
      leak = c.diff === 1 ? 0 : c.diff === 2 ? 0.25 : 0.5;
      ang = c.rng() * TAU;
    },
    update(dt, c) {
      wrong = Math.max(0, wrong - dt);
      if (!grab && !c.pressed && got < need && got > 0) {
        got = Math.max(0, got - leak * dt);
        c.progress(got / need);
      }
    },
    draw(g, c) {
      const k = got / need;
      // portão à direita
      const gx = 610;
      const gy = 120;
      const gw = 290;
      const gh = 400;
      g.fillStyle = '#1c1036';
      rr(g, gx, gy, gw, gh, 18);
      g.fill();
      // tesouro atrás
      g.save();
      rr(g, gx, gy, gw, gh, 18);
      g.clip();
      const gl = g.createRadialGradient(gx + gw / 2, gy + gh * 0.62, 10, gx + gw / 2, gy + gh * 0.62, 190);
      gl.addColorStop(0, 'rgba(255,230,120,.9)');
      gl.addColorStop(1, 'rgba(255,230,120,0)');
      g.fillStyle = gl;
      g.fillRect(gx, gy, gw, gh);
      sym(g, 'star', gx + gw / 2, gy + gh * 0.62, 62, '#ffcf2e', { rot: Math.sin(c.t * 2) * 0.15 });
      // grade
      const lift = k * (gh - 30);
      for (let i = 0; i < 5; i++) {
        const bx = gx + 28 + i * 58;
        g.fillStyle = INK;
        g.fillRect(bx - 4, gy - lift - 10, 28, gh + 10);
        g.fillStyle = i % 2 ? '#8d86a8' : '#a9a3c4';
        g.fillRect(bx, gy - lift - 10, 20, gh + 4);
        g.beginPath();
        g.moveTo(bx - 4, gy + gh - lift);
        g.lineTo(bx + 10, gy + gh - lift + 22);
        g.lineTo(bx + 24, gy + gh - lift);
        g.fillStyle = INK;
        g.fill();
      }
      for (let j = 0; j < 3; j++) {
        g.fillStyle = INK;
        g.fillRect(gx, gy + 70 + j * 120 - lift - 4, gw, 24);
        g.fillStyle = '#77709a';
        g.fillRect(gx, gy + 70 + j * 120 - lift, gw, 16);
      }
      g.restore();
      g.lineWidth = 8;
      g.strokeStyle = INK;
      rr(g, gx, gy, gw, gh, 18);
      g.stroke();
      // corda: guincho → roldana → portão
      const top: Pt = { x: gx + gw / 2, y: 84 };
      cable(g, [{ x: CX, y: CY - 60 }, { x: CX + 40, y: 84 }, top], 7, '#d9b98a');
      cable(g, [top, { x: top.x, y: gy + 20 - Math.min(lift, 20) }], 7, '#d9b98a');
      ball(g, top.x, top.y, 20, '#8d86a8');
      ball(g, CX + 40, 84, 14, '#8d86a8');
      // guincho
      tile(g, CX - 150, CY + 110, 300, 60, '#8a5a2e', { r: 16 });
      g.save();
      g.translate(CX, CY);
      g.fillStyle = INK;
      g.beginPath();
      g.arc(0, 0, 96, 0, TAU);
      g.fill();
      g.fillStyle = '#c98b4a';
      g.beginPath();
      g.arc(0, 0, 88, 0, TAU);
      g.fill();
      g.fillStyle = '#a86e36';
      g.beginPath();
      g.arc(0, 0, 60, 0, TAU);
      g.fill();
      g.rotate(ang);
      g.strokeStyle = INK;
      g.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        g.rotate(TAU / 6);
        g.lineWidth = 14;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(84, 0);
        g.stroke();
        g.lineWidth = 7;
        g.strokeStyle = '#e8b87a';
        g.stroke();
        g.strokeStyle = INK;
      }
      // braço da manivela
      g.lineWidth = 26;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(RA, 0);
      g.stroke();
      g.lineWidth = 16;
      g.strokeStyle = '#d8d2ee';
      g.stroke();
      g.restore();
      ball(g, CX, CY, 20, '#8d86a8');
      const hx = CX + Math.cos(ang) * RA;
      const hy = CY + Math.sin(ang) * RA;
      ball(g, hx, hy, grab ? 40 : 36 + Math.sin(c.t * 4) * 2, '#ff4f6a');
      // seta do sentido
      const a0 = -Math.PI / 2 - dir * 0.9;
      g.save();
      g.globalAlpha = wrong > 0 ? 1 : 0.75 + Math.sin(c.t * 5) * 0.2;
      g.lineWidth = 14;
      g.lineCap = 'round';
      g.strokeStyle = INK;
      g.beginPath();
      g.arc(CX, CY, 190, a0, a0 + dir * 1.5, dir < 0);
      g.stroke();
      g.lineWidth = 8;
      g.strokeStyle = wrong > 0 ? '#ff8a9a' : '#7dff9a';
      g.stroke();
      const a1 = a0 + dir * 1.5;
      const ex = CX + Math.cos(a1) * 190;
      const ey = CY + Math.sin(a1) * 190;
      arrow(g, ex - Math.cos(a1 + (dir * Math.PI) / 2) * 6, ey - Math.sin(a1 + (dir * Math.PI) / 2) * 6, ex + Math.cos(a1 + (dir * Math.PI) / 2) * 34, ey + Math.sin(a1 + (dir * Math.PI) / 2) * 34, 10, wrong > 0 ? '#ff8a9a' : '#7dff9a');
      g.restore();
    },
    down(x, y, c) {
      if (dist(x, y, CX, CY) > 260) return;
      grab = true;
      last = Math.atan2(y - CY, x - CX);
      c.sfx.pick();
    },
    move(x, y, c) {
      if (!grab || dist(x, y, CX, CY) < 28) return;
      const a = Math.atan2(y - CY, x - CX);
      const d = clamp(angd(a, last), -0.9, 0.9);
      last = a;
      turn(d, c);
    },
    up() {
      grab = false;
    },
    key(k, c) {
      turn(k === 'right' || k === 'down' ? 0.45 : -0.45, c);
      return true;
    },
    hint(): Gesture | null {
      if (got >= need) return null;
      const path: Pt[] = [];
      for (let i = 0; i <= 14; i++) {
        const a = ang + (dir * i * TAU) / 14;
        path.push({ x: CX + Math.cos(a) * RA, y: CY + Math.sin(a) * RA });
      }
      return { t: 'drag', path };
    },
    keyHint: () => (dir > 0 ? 'right' : 'left'),
  };
}
export const manivela: MechDef = { id: 'manivela', kind: 'girar', name: 'Manivela', say: () => '', make };
