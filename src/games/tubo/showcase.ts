/**
 * Vitrine do hub: por dentro do tubo — faixas em espiral girando, janelas para o céu, parede vermelha com pontas,
 * arco verde e o Bloop na boia. Canvas 2D leve (só enquanto não há foto do jogo em public/capas).
 */
import { drawPlayer, type PlayerPose } from '../../game/character';
import { skinById } from '../../game/skins';
import { save } from '../../core/storage';

const pose: PlayerPose = { t: 0, blink: 0, lookX: 0, lookY: 0.1, sx: 1, sy: 1, mood: 'happy', lx: -0.55, ly: -0.83 };
const TAU = Math.PI * 2;
const mix = (a: number[], b: number[], k: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join()})`;
const A = [245, 154, 22];
const B = [255, 213, 94];
const LUZ = [255, 236, 200];

export function drawTuboShowcase(x: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  const F = Math.max(w, h) * 0.62;
  const cx = w * 0.5 + Math.sin(t * 0.5) * w * 0.03;
  const cy = h * 0.44;
  // centro de cada profundidade: o tubo faz curva
  const X = (z: number) => cx + (Math.sin(t * 0.35 + z * 0.12) - Math.sin(t * 0.35)) * w * 0.05;
  const Y = (z: number) => cy + z * h * 0.004;
  const R = (z: number) => F / z;
  const roda = Math.sin(t * 0.7) * 0.7;
  x.save();
  x.beginPath();
  x.rect(0, 0, w, h);
  x.clip();
  x.fillStyle = mix(LUZ, LUZ, 0);
  x.fillRect(0, 0, w, h);
  const corre = (t * 3.2) % 1;
  const N = 26;
  for (let i = N; i >= 0; i--) {
    const z = 0.55 + (i + 1 - corre) * 0.42;
    const z1 = Math.max(0.42, z - 0.44);
    const nev = Math.min(1, Math.pow(i / N, 1.2));
    const m = i + Math.floor(t * 3.2);
    for (let k = 0; k < 4; k++) {
      const a0 = roda + m * 0.16 + (k * TAU) / 4;
      x.beginPath();
      x.arc(X(z), Y(z), R(z), a0, a0 + TAU / 4 + 0.02);
      x.arc(X(z1), Y(z1), R(z1), a0 + TAU / 4 + 0.02, a0, true);
      x.closePath();
      x.fillStyle = mix(k % 2 ? A : B, LUZ, nev);
      x.fill();
    }
    // janela no teto a cada 5 fatias
    if (m % 5 < 3) {
      x.beginPath();
      x.arc(X(z), Y(z), R(z) * 0.995, roda - Math.PI / 2 - 0.5, roda - Math.PI / 2 + 0.5);
      x.arc(X(z1), Y(z1), R(z1) * 0.995, roda - Math.PI / 2 + 0.5, roda - Math.PI / 2 - 0.5, true);
      x.closePath();
      x.fillStyle = mix([92, 176, 240], LUZ, nev * 0.8);
      x.fill();
    }
  }
  // dois anéis chegando
  for (let k = 1; k >= 0; k--) {
    const u = (t * 0.3 + k * 0.5) % 1;
    const z = 6.2 - u * 5.3;
    const r = R(z);
    const lado = k ? 1 : -1;
    x.save();
    x.translate(X(z), Y(z));
    x.rotate(roda * 0.6 + lado * 0.5);
    x.globalAlpha = Math.min(1, u * 5) * Math.min(1, (1 - u) * 8);
    for (let g = 0; g < 9; g++) {
      const a0 = Math.PI * 0.92 + g * 0.32;
      x.beginPath();
      x.arc(0, 0, r, a0, a0 + 0.33);
      x.arc(0, 0, r * 0.46, a0 + 0.33, a0, true);
      x.closePath();
      x.fillStyle = g % 2 ? '#fff3ee' : '#e0142f';
      x.fill();
      x.beginPath();
      x.moveTo(Math.cos(a0 + 0.03) * r * 0.47, Math.sin(a0 + 0.03) * r * 0.47);
      x.quadraticCurveTo(Math.cos(a0 + 0.16) * r * 0.3, Math.sin(a0 + 0.16) * r * 0.3, Math.cos(a0 + 0.3) * r * 0.47, Math.sin(a0 + 0.3) * r * 0.47);
      x.fill();
    }
    x.lineWidth = r * 0.085;
    x.lineCap = 'round';
    x.strokeStyle = '#16c455';
    x.beginPath();
    x.moveTo(Math.cos(Math.PI * 0.5 - 0.6) * r, Math.sin(Math.PI * 0.5 - 0.6) * r);
    x.bezierCurveTo(r * 0.62, r * 0.38, -r * 0.62, r * 0.38, Math.cos(Math.PI * 0.5 + 0.6) * r, Math.sin(Math.PI * 0.5 + 0.6) * r);
    x.stroke();
    x.restore();
  }
  // o Bloop na boia
  const P = Math.min(w, h) * 0.13;
  const bx = w * 0.5 - Math.sin(roda) * w * 0.06;
  const by = h * 0.76 + Math.sin(t * 5) * h * 0.006;
  x.fillStyle = 'rgba(90,40,0,.25)';
  x.beginPath();
  x.ellipse(bx, by + P * 1.15, P * 1.6, P * 0.3, 0, 0, TAU);
  x.fill();
  pose.t = t;
  pose.lookX = -Math.sin(roda) * 0.4;
  pose.blink = t % 3.3 > 3.18 ? 1 : 0;
  x.save();
  x.translate(bx, by);
  x.rotate(-Math.cos(t * 0.7) * 0.12);
  drawPlayer(x, skinById(save.skin), P, pose);
  for (let g = 0; g < 8; g++) {
    x.beginPath();
    x.lineWidth = P * 0.5;
    x.strokeStyle = g % 2 ? '#ffffff' : '#1597e6';
    x.ellipse(0, P * 0.72, P * 1.32, P * 0.36, 0, (g / 8) * Math.PI, ((g + 1) / 8) * Math.PI + 0.01);
    x.stroke();
  }
  x.restore();
  x.restore();
}
