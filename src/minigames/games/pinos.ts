/* PINOS — o ponteiro gira; aperte o botão quando ele passar na parte verde. */
import { INK, TAU, angd, ball, lamp, rr, tile } from '../draw';
import type { Ctx, Gesture, Mech, MechDef, Pt } from '../types';

const CX = 500;
const CY = 300;
const R = 170;
const BTN: Pt = { x: 500, y: 300 };
function make(): Mech {
  let n = 3;
  let got = 0;
  let a = 0;
  let sp = 1.6;
  let dir = 1;
  let za = 0; // centro da zona verde
  let zw = 0.9; // largura
  let pulse = 0;
  let miss = 0;
  let flip = false;
  const inside = (m = 1) => Math.abs(angd(a, za)) < (zw / 2) * m;
  const newZone = (c: Ctx) => {
    za = a + dir * (1.6 + c.rng() * 2.6);
  };
  return {
    init(c) {
      n = c.diff + 2;
      sp = [1.5, 2.1, 2.6][c.diff - 1];
      zw = [0.95, 0.7, 0.56][c.diff - 1];
      flip = c.diff > 1;
      dir = c.rng() < 0.5 ? 1 : -1;
      a = c.rng() * TAU;
      newZone(c);
    },
    update(dt) {
      if (got < n) a += dir * sp * dt;
      pulse = Math.max(0, pulse - dt * 3);
      miss = Math.max(0, miss - dt * 3);
    },
    draw(g, c) {
      // pinos (luzes) no topo
      for (let i = 0; i < n; i++) {
        const x = CX + (i - (n - 1) / 2) * 64;
        g.fillStyle = INK;
        rr(g, x - 22, 40, 44, 58, 12);
        g.fill();
        lamp(g, x, 66, 16, '#3ec05a', i < got ? 1 : 0);
      }
      // aro
      g.lineWidth = 58;
      g.strokeStyle = INK;
      g.beginPath();
      g.arc(CX, CY + 26, R, 0, TAU);
      g.stroke();
      g.lineWidth = 46;
      g.strokeStyle = '#4a3d75';
      g.beginPath();
      g.arc(CX, CY + 26, R, 0, TAU);
      g.stroke();
      if (got < n) {
        g.strokeStyle = inside() ? '#b6ffc6' : '#3ec05a';
        g.lineCap = 'round';
        g.lineWidth = 38;
        g.beginPath();
        g.arc(CX, CY + 26, R, za - zw / 2 + 0.1, za + zw / 2 - 0.1);
        g.stroke();
        g.lineCap = 'butt';
      }
      // ponteiro
      const px = CX + Math.cos(a) * R;
      const py = CY + 26 + Math.sin(a) * R;
      g.strokeStyle = INK;
      g.lineWidth = 12;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(CX + Math.cos(a) * 96, CY + 26 + Math.sin(a) * 96);
      g.lineTo(px, py);
      g.stroke();
      ball(g, px, py, 24, miss > 0 ? '#ff8a9a' : '#fff');
      // botão
      const pr = c.pressed ? 0.7 : 0;
      tile(g, BTN.x - 84, BTN.y + 26 - 84, 168, 168, miss > 0 ? '#ff8a9a' : inside() ? '#7dff9a' : '#ffcf2e', { r: 84, press: pr, glow: pulse > 0 ? '#7dff9a' : undefined });
      g.fillStyle = 'rgba(255,255,255,.5)';
      g.beginPath();
      g.arc(BTN.x, BTN.y + 22 + pr * 6, 30, 0, TAU);
      g.fill();
    },
    down(_x, _y, c) {
      if (got >= n) return;
      if (inside()) {
        got++;
        pulse = 1;
        c.sfx.unlock2();
        c.good(CX + Math.cos(a) * R, CY + 26 + Math.sin(a) * R);
        c.progress(got / n);
        if (got >= n) return c.win();
        if (flip) dir = -dir;
        newZone(c);
      } else {
        miss = 1;
        c.bad();
      }
    },
    hint(): Gesture | null {
      if (got >= n) return null;
      // aperta assim que o ponteiro entra na zona (sobra tempo para o dedo)
      const d = angd(za, a) * dir; // quanto falta até o centro (positivo = ainda vai chegar)
      return d > -zw * 0.15 && d < zw * 0.42 ? { t: 'tap', x: BTN.x, y: BTN.y + 26 } : { t: 'wait', ms: 16 };
    },
    keyHint() {
      const h = this.hint(null as never);
      return !h ? null : h.t === 'tap' ? 'tap' : 'wait';
    },
    snaps: () => [{ x: BTN.x, y: BTN.y + 26 }],
  };
}
export const pinos: MechDef = { id: 'pinos', kind: 'tempo', name: 'Pinos', say: () => '', make };
