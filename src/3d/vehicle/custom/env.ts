/** O QUE A LATARIA REFLETE: céu com nuvens macias, linha de mata e morro, asfalto. Nítido (o cromado é espelho). */
import * as THREE from 'three';
import { detectInitialTier } from '../../../core/quality';
import { skyEnv } from '../../model/mats';

let T: THREE.Texture | null = null;
export function roadEnv(): THREE.Texture {
  if (T) return T;
  if (detectInitialTier() < 2) return (T = skyEnv());
  const W = 2048;
  const H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  let s = 11;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  let g = x.createLinearGradient(0, 0, 0, H / 2);
  for (const [k, q] of [[0, '#4f86c6'], [0.45, '#86b4de'], [0.8, '#c4dbea'], [1, '#f1f0e6']] as [number, string][]) g.addColorStop(k, q);
  x.fillStyle = g;
  x.fillRect(0, 0, W, H / 2);
  g = x.createLinearGradient(0, H / 2, 0, H);
  for (const [k, q] of [[0, '#8d8a80'], [0.12, '#6c6a66'], [0.5, '#4c4b4a'], [1, '#2f2e2e']] as [number, string][]) g.addColorStop(k, q);
  x.fillStyle = g;
  x.fillRect(0, H / 2, W, H / 2);
  const puff = (px: number, py: number, r: number, a: number) => {
    for (const o of [-W, 0, W]) {
      const h = x.createRadialGradient(px + o, py, 0, px + o, py, r);
      h.addColorStop(0, `rgba(255,255,255,${a})`);
      h.addColorStop(0.55, `rgba(255,255,255,${a * 0.5})`);
      h.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = h;
      x.fillRect(px + o - r, py - r, r * 2, r * 2);
    }
  };
  for (let i = 0; i < 24; i++) {
    const cx = rnd() * W;
    const cy = H * (0.16 + rnd() * 0.26);
    const w = 90 + rnd() * 190;
    for (let q = 0; q < 26; q++) {
      const t = rnd() * 2 - 1;
      puff(cx + t * w, cy - (1 - t * t) * 26 * rnd() + rnd() * 8, 16 + (1 - t * t) * 44 * rnd(), 0.3);
    }
  }
  // sol difuso: o brilho grande que corre pela chapa
  puff(W * 0.3, H * 0.2, 150, 1);
  puff(W * 0.3, H * 0.2, 60, 1);
  // morros e mata
  for (const [col, y, a, f] of [['#8fa6a8', 0.488, 26, 0.004], ['#6b8168', 0.497, 15, 0.011], ['#3f5138', 0.503, 9, 0.05]] as [string, number, number, number][]) {
    x.fillStyle = col;
    x.beginPath();
    x.moveTo(0, H * 0.51);
    const k = Math.round((f * W) / 6.2832) * 6.2832 / W;
    for (let i = 0; i <= W; i += 3) x.lineTo(i, H * y - a * (0.5 + 0.5 * Math.sin(i * k + a)) * (0.6 + 0.4 * Math.sin(i * k * 3 + 1)) - (f > 0.02 ? 3 * Math.sin(i * 0.05) + 2 * Math.sin(i * 0.13 + 1) : 0));
    x.lineTo(W, H * 0.51);
    x.fill();
  }
  x.fillStyle = '#b9b19a';
  x.fillRect(0, H * 0.509, W, 5);
  T = new THREE.CanvasTexture(c);
  T.colorSpace = THREE.SRGBColorSpace;
  T.mapping = THREE.EquirectangularReflectionMapping;
  return T;
}
