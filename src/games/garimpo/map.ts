/* ============================================================
 *  GARIMPO BRUTO — MAPA: o terreno de verdade visto de cima (sombra do relevo, chão, água), com os
 *  lugares por desenho. Assado uma vez por abertura; tocar num lugar põe a seta da tela apontando para ele.
 * ============================================================ */
import type { World } from './world';
import { MAT_GRASS, MAT_MUD, MAT_ROAD, MAT_SAND, SIZE as WORLD } from './terrain';

export interface Pin {
  x: number;
  z: number;
  svg: string;
  label: string;
  /** cor do aro */
  col: string;
  /** pulsa: é para lá que tem de ir agora */
  hot?: boolean;
}
const N = 256;

/** desenha o terreno no canvas (N×N) */
export function bakeMap(w: World, cv: HTMLCanvasElement): void {
  cv.width = cv.height = N;
  const c = cv.getContext('2d')!;
  const im = c.createImageData(N, N);
  const T = w.T;
  const k = WORLD / N;
  const H = new Float32Array((N + 1) * (N + 1));
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[j * (N + 1) + i] = T.heightAt(Math.min(WORLD - 0.6, i * k), Math.min(WORLD - 0.6, j * k));
  const COL: Record<number, [number, number, number]> = { [MAT_GRASS]: [104, 134, 62], [MAT_SAND]: [206, 184, 134], [MAT_MUD]: [112, 82, 56], [MAT_ROAD]: [186, 158, 114] };
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const h = H[j * (N + 1) + i];
      const dx = (H[j * (N + 1) + i + 1] - h) / k;
      const dz = (H[(j + 1) * (N + 1) + i] - h) / k;
      // luz de noroeste + curvas de nível de 2 em 2 m
      let l = 0.98 - dx * 0.55 - dz * 0.55;
      const lv = Math.floor(h / 2);
      if (lv !== Math.floor(H[j * (N + 1) + i + 1] / 2) || lv !== Math.floor(H[(j + 1) * (N + 1) + i] / 2)) l *= 0.86;
      l = Math.max(0.45, Math.min(1.35, l));
      const x = i * k;
      const z = j * k;
      let [r, g, b] = COL[T.mat[T.idx(x, z)]] ?? [158, 108, 70];
      const wy = w.waterY(x, z);
      if (wy > h + 0.04) {
        const d = Math.min(1, (wy - h) / 2.2);
        r = 92 - d * 52;
        g = 164 - d * 62;
        b = 178 - d * 34;
        l = 1;
      }
      const o = (j * N + i) * 4;
      im.data[o] = r * l;
      im.data[o + 1] = g * l;
      im.data[o + 2] = b * l;
      im.data[o + 3] = 255;
    }
  c.putImageData(im, 0, 0);
}

/** html do mapa: papel com o terreno, marcos e o jogador (yaw em rad). z do mundo cresce para baixo */
export function mapHtml(pins: Pin[], me: { x: number; z: number; yaw: number }, esc: (s: string) => string): string {
  const at = (p: { x: number; z: number }) => `left:${((p.x / WORLD) * 100).toFixed(2)}%;top:${((p.z / WORLD) * 100).toFixed(2)}%`;
  return `<div class="gbm-map"><canvas></canvas>${pins
    .map((p, i) => `<button class="gbm-pin${p.hot ? ' hot' : ''}" data-pin="${i}" data-touch-ignore aria-label="${esc(p.label)}" style="${at(p)};--c:${p.col}"><i>${p.svg}</i></button>`)
    .join('')}<div class="gbm-me" style="${at(me)}"><svg viewBox="0 0 24 24" style="transform:rotate(${(180 - (me.yaw * 180) / Math.PI).toFixed(0)}deg)"><path d="M12 2l8 19-8-5-8 5z" fill="#ffcf2e" stroke="#16100b" stroke-width="2" stroke-linejoin="round"/></svg></div></div>`;
}

/** afasta marcos que caem um em cima do outro (px na tela) */
export function spreadPins(root: HTMLElement): void {
  const box = root.querySelector<HTMLElement>('.gbm-map')!.getBoundingClientRect();
  const els = [...root.querySelectorAll<HTMLElement>('.gbm-pin')];
  const P = els.map((e) => ({ x: (parseFloat(e.style.left) / 100) * box.width, y: (parseFloat(e.style.top) / 100) * box.height }));
  const D = 47;
  for (let it = 0; it < 60; it++)
    for (let a = 0; a < P.length; a++) {
      for (let b = a + 1; b < P.length; b++) {
        let dx = P[b].x - P[a].x;
        let dy = P[b].y - P[a].y;
        let d = Math.hypot(dx, dy);
        if (d >= D) continue;
        if (d < 0.01) (dx = Math.cos(a * 2.4 + b)), (dy = Math.sin(a * 2.4 + b)), (d = 1);
        const m = (D - d) / 2 / d;
        P[a].x -= dx * m;
        P[a].y -= dy * m;
        P[b].x += dx * m;
        P[b].y += dy * m;
      }
      P[a].x = Math.max(24, Math.min(box.width - 24, P[a].x));
      P[a].y = Math.max(24, Math.min(box.height - 24, P[a].y));
    }
  els.forEach((e, i) => {
    e.style.left = P[i].x + 'px';
    e.style.top = P[i].y + 'px';
  });
}
