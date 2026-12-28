/* ============================================================
 *  BLOOP PINK — vitrines 2D do Mercadinho e da Fábrica (carta do hub e palco do menu).
 *  Leve: só canvas 2D (entra no bundle do hub).
 * ============================================================ */
const TAU = Math.PI * 2;
const INK = '#1f3a1c';
type X = CanvasRenderingContext2D;

const dot = (x: X, cx: number, cy: number, r: number, c: string) => {
  x.fillStyle = c;
  x.beginPath();
  x.arc(cx, cy, r, 0, TAU);
  x.fill();
};
const box = (x: X, a: number, b: number, w: number, h: number, r: number, c: string) => {
  x.fillStyle = c;
  x.beginPath();
  x.roundRect(a, b, w, h, r);
  x.fill();
};

/** frutas e legumes desenhados (r = raio) */
export function drawFood(x: X, k: 'apple' | 'orange' | 'carrot' | 'banana' | 'pine' | 'melon' | 'tomato' | 'corn' | 'milk' | 'bread', cx: number, cy: number, r: number): void {
  x.save();
  x.translate(cx, cy);
  x.lineCap = 'round';
  if (k === 'apple' || k === 'tomato' || k === 'orange') {
    const c = k === 'apple' ? '#e8343a' : k === 'tomato' ? '#ff5a3c' : '#ff9a2a';
    const g = x.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.18, c);
    g.addColorStop(1, k === 'orange' ? '#e87a10' : '#b81e2a');
    x.fillStyle = g;
    x.beginPath();
    x.ellipse(0, 0, r, r * (k === 'tomato' ? 0.86 : 0.96), 0, 0, TAU);
    x.fill();
    x.strokeStyle = '#6a4a2a';
    x.lineWidth = r * 0.13;
    x.beginPath();
    x.moveTo(0, -r * 0.8);
    x.lineTo(r * 0.08, -r * 1.12);
    x.stroke();
    x.fillStyle = '#4fae3a';
    x.beginPath();
    x.ellipse(r * 0.34, -r * 1.0, r * 0.34, r * 0.15, -0.4, 0, TAU);
    x.fill();
  } else if (k === 'carrot') {
    x.fillStyle = '#ff8a2a';
    x.beginPath();
    x.moveTo(-r * 0.42, -r * 0.5);
    x.quadraticCurveTo(0, -r * 0.9, r * 0.42, -r * 0.5);
    x.quadraticCurveTo(r * 0.3, r * 0.6, 0, r * 1.2);
    x.quadraticCurveTo(-r * 0.3, r * 0.6, -r * 0.42, -r * 0.5);
    x.fill();
    x.strokeStyle = '#4fae3a';
    x.lineWidth = r * 0.2;
    for (const a of [-0.5, 0, 0.5]) {
      x.beginPath();
      x.moveTo(0, -r * 0.65);
      x.lineTo(Math.sin(a) * r * 0.8, -r * 0.65 - Math.cos(a) * r * 0.75);
      x.stroke();
    }
  } else if (k === 'banana') {
    x.strokeStyle = '#ffd62e';
    x.lineWidth = r * 0.5;
    for (const d of [0, 0.36]) {
      x.beginPath();
      x.arc(-r * 0.2 + d * r, -r * 0.75, r * 1.15, 0.35, 1.75);
      x.stroke();
    }
    x.strokeStyle = '#7a5a20';
    x.lineWidth = r * 0.2;
    x.beginPath();
    x.moveTo(r * 0.95, -r * 0.45);
    x.lineTo(r * 1.0, -r * 0.7);
    x.stroke();
  } else if (k === 'pine') {
    x.fillStyle = '#4fae3a';
    for (let i = -2; i <= 2; i++) {
      x.beginPath();
      x.moveTo(-r * 0.2, -r * 0.6);
      x.quadraticCurveTo(i * r * 0.3, -r * 1.2, i * r * 0.42, -r * (1.75 - Math.abs(i) * 0.22));
      x.quadraticCurveTo(i * r * 0.2 + r * 0.1, -r, r * 0.2, -r * 0.6);
      x.fill();
    }
    x.fillStyle = '#f2b42a';
    x.beginPath();
    x.ellipse(0, r * 0.2, r * 0.72, r * 0.98, 0, 0, TAU);
    x.fill();
    x.save();
    x.clip();
    x.strokeStyle = '#b8741a';
    x.lineWidth = r * 0.08;
    for (let i = -4; i <= 4; i++) {
      x.beginPath();
      x.moveTo(-r + i * r * 0.36, -r);
      x.lineTo(r + i * r * 0.36, r * 1.4);
      x.moveTo(r + i * r * 0.36, -r);
      x.lineTo(-r + i * r * 0.36, r * 1.4);
      x.stroke();
    }
    x.restore();
  } else if (k === 'melon') {
    x.fillStyle = '#2f8a3a';
    x.beginPath();
    x.arc(0, -r * 0.3, r * 1.15, 0, Math.PI);
    x.fill();
    x.fillStyle = '#f2ffe0';
    x.beginPath();
    x.arc(0, -r * 0.3, r * 1.0, 0, Math.PI);
    x.fill();
    x.fillStyle = '#ff4a58';
    x.beginPath();
    x.arc(0, -r * 0.3, r * 0.88, 0, Math.PI);
    x.fill();
    for (let i = 0; i < 5; i++) dot(x, (i - 2) * r * 0.32, r * (0.02 + (i % 2) * 0.24), r * 0.06, '#2a1414');
  } else if (k === 'corn') {
    x.fillStyle = '#ffd34a';
    x.beginPath();
    x.ellipse(0, 0, r * 0.42, r * 1.05, 0, 0, TAU);
    x.fill();
    for (let i = -4; i < 5; i++) for (let j = -1; j < 2; j++) dot(x, j * r * 0.22, i * r * 0.2, r * 0.07, '#e8a81a');
    x.fillStyle = '#5fb84a';
    for (const s of [-1, 1]) {
      x.beginPath();
      x.moveTo(0, r * 1.15);
      x.quadraticCurveTo(s * r * 0.9, r * 0.6, s * r * 0.5, -r * 0.35);
      x.quadraticCurveTo(s * r * 0.3, r * 0.5, 0, r * 1.15);
      x.fill();
    }
  } else if (k === 'milk') {
    box(x, -r * 0.55, -r * 0.6, r * 1.1, r * 1.7, r * 0.08, '#fff');
    x.fillStyle = '#6aa8ff';
    x.beginPath();
    x.moveTo(-r * 0.55, -r * 0.6);
    x.lineTo(-r * 0.25, -r * 1.05);
    x.lineTo(r * 0.25, -r * 1.05);
    x.lineTo(r * 0.55, -r * 0.6);
    x.fill();
    x.fillRect(-r * 0.55, r * 0.5, r * 1.1, r * 0.3);
    dot(x, -r * 0.1, 0, r * 0.22, '#2a2a30');
    dot(x, r * 0.24, r * 0.2, r * 0.13, '#2a2a30');
  } else {
    x.fillStyle = '#d8923a';
    x.beginPath();
    x.ellipse(0, 0, r * 1.25, r * 0.6, -0.25, 0, TAU);
    x.fill();
    x.strokeStyle = '#ffe2b0';
    x.lineWidth = r * 0.14;
    for (const d of [-0.6, 0, 0.6]) {
      x.beginPath();
      x.moveTo(d * r - r * 0.14, -r * 0.24 - d * r * 0.25);
      x.lineTo(d * r + r * 0.16, r * 0.2 - d * r * 0.25);
      x.stroke();
    }
  }
  x.restore();
}

function bloop(x: X, px: number, py: number, R: number, col: string, dir = 1): void {
  dot(x, px, py, R + 2, INK);
  dot(x, px, py, R, col);
  for (const [ox, rr, c] of [[0.25, 0.24, '#fff'], [0.68, 0.24, '#fff'], [0.32, 0.12, INK], [0.75, 0.12, INK]] as const) dot(x, px + R * ox * dir, py - R * 0.15, R * rr, c);
}

/** Mercadinho: fachada verde com toldo, caixotes de feira cheios na calçada e o Bloop com o carrinho */
export function drawMarket(x: X, w: number, h: number, time: number): void {
  const sky = x.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#bfe9ff');
  sky.addColorStop(1, '#f4ffe6');
  x.fillStyle = sky;
  x.fillRect(0, 0, w, h);
  const s = Math.min(w / 1.5, h);
  const cx = w / 2;
  const gy = h * 0.84;
  dot(x, cx + s * 0.62, h * 0.13, s * 0.07, '#ffe27a');
  x.fillStyle = '#e4d9c6';
  x.fillRect(0, gy, w, h - gy);
  x.fillStyle = 'rgba(80,60,30,.12)';
  for (let i = 0; i < 14; i++) x.fillRect((i / 14) * w, gy, 1.5, h - gy);
  // prédio
  const bw = s * 1.24;
  const bx = cx - bw / 2;
  const by = h * 0.12;
  box(x, bx, by, bw, gy - by, s * 0.02, '#fff3d6');
  x.fillStyle = 'rgba(190,120,60,.22)';
  for (let r = 0; r * s * 0.05 < gy - by; r++) for (let k = 0; k < 12; k++) if ((r * 7 + k * 5) % 9 === 0) x.fillRect(bx + (k + (r % 2) * 0.5) * (bw / 12), by + r * s * 0.05, bw / 13, s * 0.036);
  box(x, bx - s * 0.03, by - s * 0.03, bw + s * 0.06, s * 0.05, s * 0.02, '#2f8a3a');
  // placa com cesta
  box(x, cx - s * 0.36, by + s * 0.05, s * 0.72, s * 0.15, s * 0.05, '#2f8a3a');
  box(x, cx - s * 0.345, by + s * 0.063, s * 0.69, s * 0.124, s * 0.04, '#4cb050');
  const fs: Parameters<typeof drawFood>[1][] = ['apple', 'carrot', 'milk', 'bread', 'orange'];
  fs.forEach((f, i) => drawFood(x, f, cx + (i - 2) * s * 0.125, by + s * 0.13 + Math.sin(time * 2.4 + i) * s * 0.006, s * 0.038));
  // vitrines e porta
  const vy = by + s * 0.33;
  const vh = gy - vy;
  for (const side of [-1, 1]) {
    const vx = cx + side * s * 0.36 - s * 0.21;
    box(x, vx, vy, s * 0.42, vh * 0.72, 6, INK);
    const g = x.createLinearGradient(vx, vy, vx + s * 0.4, vy + vh);
    g.addColorStop(0, '#fffbe6');
    g.addColorStop(1, '#cdeaf5');
    x.fillStyle = g;
    x.fillRect(vx + 4, vy + 4, s * 0.42 - 8, vh * 0.72 - 8);
    for (let k = 0; k < 6; k++) box(x, vx + s * 0.03 + k * s * 0.063, vy + vh * 0.12, s * 0.046, vh * 0.16, 3, ['#e8343a', '#ffd34a', '#6aa8ff', '#8a5a3a', '#5fb84a', '#ff8a2a'][k]);
    x.fillStyle = '#b8824a';
    x.fillRect(vx + 4, vy + vh * 0.28, s * 0.42 - 8, 4);
  }
  box(x, cx - s * 0.12, vy, s * 0.24, vh, 6, INK);
  box(x, cx - s * 0.105, vy + 5, s * 0.21, vh - 5, 4, '#d6f2ff');
  x.fillStyle = 'rgba(255,255,255,.7)';
  x.beginPath();
  x.moveTo(cx - s * 0.08, vy + vh * 0.5);
  x.lineTo(cx + s * 0.02, vy + 8);
  x.lineTo(cx + s * 0.06, vy + 8);
  x.lineTo(cx - s * 0.08, vy + vh * 0.7);
  x.fill();
  // toldo
  const n = 11;
  const ay = by + s * 0.24;
  for (let i = 0; i < n; i++) {
    const a = bx - s * 0.02 + (i / n) * (bw + s * 0.04);
    const ww = (bw + s * 0.04) / n;
    x.fillStyle = i % 2 ? '#fff' : '#3fa34a';
    x.beginPath();
    x.moveTo(a, ay);
    x.lineTo(a + ww, ay);
    x.lineTo(a + ww, ay + s * 0.09);
    x.arc(a + ww / 2, ay + s * 0.09, ww / 2, 0, Math.PI);
    x.fill();
  }
  // caixotes na calçada
  const crate = (px: number, k: Parameters<typeof drawFood>[1], r: number) => {
    const cw = s * 0.25;
    for (let row = 0; row < 2; row++) for (let i = 0; i < 4 - row; i++) drawFood(x, k, px - cw * 0.36 + (i + row * 0.5) * cw * 0.24, gy - s * 0.115 - row * r * 1.1, r);
    x.fillStyle = '#c98a48';
    x.fillRect(px - cw / 2, gy - s * 0.11, cw, s * 0.12);
    x.fillStyle = '#a86a2e';
    for (let i = 0; i < 3; i++) x.fillRect(px - cw / 2, gy - s * 0.11 + i * s * 0.042, cw, s * 0.007);
    x.fillRect(px - cw / 2, gy - s * 0.11, s * 0.014, s * 0.12);
    x.fillRect(px + cw / 2 - s * 0.014, gy - s * 0.11, s * 0.014, s * 0.12);
  };
  crate(cx - s * 0.5, 'orange', s * 0.036);
  crate(cx - s * 0.23, 'tomato', s * 0.036);
  crate(cx + s * 0.27, 'apple', s * 0.036);
  crate(cx + s * 0.54, 'carrot', s * 0.034);
  // Bloop com carrinho
  const t = (time % 7) / 7;
  const R = s * 0.075;
  const px = cx - s * 0.75 + t * s * 1.35;
  const py = gy + s * 0.07 - R - Math.abs(Math.sin(time * 5)) * s * 0.025;
  x.fillStyle = 'rgba(0,0,0,.14)';
  x.beginPath();
  x.ellipse(px + R, gy + s * 0.07, R * 2.6, R * 0.25, 0, 0, TAU);
  x.fill();
  const kx = px + R * 1.5;
  const ky = gy + s * 0.07 - R * 1.35;
  drawFood(x, 'pine', kx + R * 0.7, ky - R * 0.1, R * 0.5);
  drawFood(x, 'milk', kx + R * 1.5, ky + R * 0.05, R * 0.5);
  drawFood(x, 'banana', kx + R * 1.05, ky + R * 0.05, R * 0.42);
  x.strokeStyle = '#5a6470';
  x.lineWidth = Math.max(2, R * 0.1);
  x.beginPath();
  x.moveTo(kx - R * 0.45, ky - R * 0.25);
  x.lineTo(kx + R * 0.05, ky);
  x.lineTo(kx + R * 0.3, ky + R * 0.9);
  x.lineTo(kx + R * 1.8, ky + R * 0.9);
  x.lineTo(kx + R * 2.1, ky);
  x.lineTo(kx + R * 0.05, ky);
  for (let i = 1; i < 5; i++) {
    x.moveTo(kx + R * (0.05 + i * 0.41), ky);
    x.lineTo(kx + R * (0.3 + i * 0.3), ky + R * 0.9);
  }
  x.moveTo(kx + R * 0.18, ky + R * 0.45);
  x.lineTo(kx + R * 1.95, ky + R * 0.45);
  x.stroke();
  for (const o of [0.45, 1.65]) dot(x, kx + R * o, ky + R * 1.18, R * 0.16, '#2a2a30');
  bloop(x, px, py, R, '#ffb13a');
}

/** Fábrica: galpão lilás, esteira andando com caixas e caminhão rosa */
export function drawFactory(x: X, w: number, h: number, time: number): void {
  const g0 = x.createLinearGradient(0, 0, 0, h);
  g0.addColorStop(0, '#bfe0ff');
  g0.addColorStop(1, '#f6fbff');
  x.fillStyle = g0;
  x.fillRect(0, 0, w, h);
  const s = Math.min(w / 1.5, h);
  const cx = w / 2;
  const gy = h * 0.84;
  x.fillStyle = '#c3ccd6';
  x.fillRect(0, gy, w, h - gy);
  // galpão
  box(x, cx - s * 0.7, h * 0.24, s * 0.92, gy - h * 0.24, 6, '#eef5fc');
  x.fillStyle = '#5f95d0';
  for (let i = 0; i < 4; i++) {
    x.beginPath();
    x.moveTo(cx - s * 0.7 + i * s * 0.23, h * 0.24);
    x.lineTo(cx - s * 0.7 + i * s * 0.23, h * 0.13);
    x.lineTo(cx - s * 0.7 + (i + 1) * s * 0.23, h * 0.24);
    x.fill();
  }
  for (let i = 0; i < 4; i++) box(x, cx - s * 0.65 + i * s * 0.21, h * 0.32, s * 0.15, s * 0.09, 4, '#8fdcff');
  // estante com caixas
  for (let r = 0; r < 2; r++) {
    const y = h * 0.6 + r * s * 0.01 - s * 0.02 - (1 - r) * s * 0.1;
    x.fillStyle = '#2f6bb0';
    x.fillRect(cx - s * 0.65, y, s * 0.8, 5);
    for (let k = 0; k < 7; k++) box(x, cx - s * 0.63 + k * s * 0.112, y - s * 0.07, s * 0.085, s * 0.07, 3, ['#d9a865', '#ffb867', '#8fc0f0'][(k + r) % 3]);
  }
  // esteira
  const by = gy - s * 0.12;
  box(x, cx - s * 0.68, by, s * 0.86, s * 0.045, s * 0.02, '#2f3a48');
  for (let i = 0; i < 9; i++) dot(x, cx - s * 0.65 + i * s * 0.1, by + s * 0.022, s * 0.013, '#7f8ea0');
  for (let k = 0; k < 4; k++) {
    const f = (k / 4 + time * 0.1) % 1;
    const bx = cx - s * 0.68 + f * s * 0.76;
    box(x, bx, by - s * 0.1, s * 0.11, s * 0.1, 4, '#d9a865');
    x.fillStyle = '#ff9a2e';
    x.fillRect(bx, by - s * 0.062, s * 0.11, s * 0.02);
  }
  // caminhão
  const tx = cx + s * 0.27 + Math.sin(time * 1.6) * s * 0.006;
  box(x, tx, gy - s * 0.3, s * 0.34, s * 0.26, 8, '#ff9a2e');
  box(x, tx + s * 0.03, gy - s * 0.27, s * 0.28, s * 0.03, 4, '#ffd09a');
  box(x, tx + s * 0.34, gy - s * 0.21, s * 0.14, s * 0.17, 10, '#fff');
  box(x, tx + s * 0.38, gy - s * 0.19, s * 0.09, s * 0.07, 6, '#8fdcff');
  for (const o of [0.08, 0.25, 0.41]) {
    dot(x, tx + s * o, gy - s * 0.03, s * 0.04, '#2a2436');
    dot(x, tx + s * o, gy - s * 0.03, s * 0.017, '#d8d0e6');
  }
  bloop(x, cx - s * 0.36 + Math.sin(time) * s * 0.05, gy - s * 0.0 - Math.abs(Math.sin(time * 4)) * s * 0.03, s * 0.075, '#ffd34a');
}
