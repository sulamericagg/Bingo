/* ============================================================
 *  CHÃO DA OBRA: o motivo de estarem ali. Asfalto trincado em couro de jacaré, o recorte aberto até a terra, entulho levantado
 *  na beira e a massa nova já passada pelo rolo. Tudo desenhado aqui; deitado na faixa, acompanhando a pista.
 * ============================================================ */
import * as THREE from 'three';
import type { Mb } from '../../3d/model/mb';
import { S } from '../../3d/model/mats';
import { type R, sorteio } from './cenario';

type At = (s: number, lat: number) => [number, number, number, number];
const L0 = 0.55, L1 = 5.35;
/** recorte: de `A` a `B` metros no desenho de `COMP` metros */
export const COMP = 26, A = 2.2, B = 12.2;
let velho: THREE.CanvasTexture | null = null, novo: THREE.CanvasTexture | null = null;
function tela(w: number, h: number, f: (x: CanvasRenderingContext2D, r: R) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  f(c.getContext('2d')!, sorteio(41));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function quebrado(): THREE.CanvasTexture {
  const W = 2048, H = 384, m = W / COMP;
  return tela(W, H, (x, r) => {
    const risca = (p: [number, number][], w: number, cor: string): void => {
      x.strokeStyle = cor;
      x.lineWidth = w;
      x.beginPath();
      p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
      x.stroke();
    };
    x.lineJoin = x.lineCap = 'round';
    // couro de jacaré: malha torta de blocos, mais fechada perto do recorte
    const passo = 27, nx = Math.ceil(W / passo), ny = Math.ceil(H / passo) + 1;
    const P = Array.from({ length: nx + 1 }, (_, i) => Array.from({ length: ny + 1 }, (_, j) => [(i + (r() - 0.5) * 0.85) * passo + (j % 2) * passo * 0.5, (j + (r() - 0.5) * 0.85) * passo] as [number, number]));
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
      const [px, py] = P[i][j], s = px / m, beira = Math.min(1, py / 40, (H - py) / 40), longe = Math.max(0, s - B) / (COMP - B), forca = Math.max(0, 1 - longe * 1.15) * Math.max(0, beira) * Math.min(1, s / 1.2);
      for (const [a, b] of [[i + 1, j], [i, j + 1]] as const) {
        if (a > nx || b > ny || r() > 0.35 + forca * 0.6) continue;
        const [qx, qy] = P[a][b], k: [number, number][] = [[px, py], [(px + qx) / 2 + (r() - 0.5) * 9, (py + qy) / 2 + (r() - 0.5) * 9], [qx, qy]];
        risca(k.map(([u, v]) => [u + 1.4, v + 1.6]), 1.2, `rgba(176,170,158,${0.32 * forca})`);
        risca(k, 1 + r() * 2.2 * forca, `rgba(14,13,12,${0.85 * forca})`);
      }
    }
    // trincas compridas que passam do trecho
    for (let i = 0; i < 5; i++) {
      let px = B * m + r() * 60, py = 60 + r() * (H - 120);
      const p: [number, number][] = [[px, py]];
      while (px < W - 30) p.push([(px += 14 + r() * 26), (py = Math.max(12, Math.min(H - 12, py + (r() - 0.5) * 34)))]);
      risca(p, 2.6, 'rgba(12,11,10,.8)');
    }
    // panelas soltas adiante
    const panela = (cx: number, cy: number, ra: number): void => {
      const p = Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * 6.283, k = ra * (0.8 + r() * 0.4); return [cx + Math.cos(a) * k * 1.3, cy + Math.sin(a) * k] as [number, number]; });
      buraco(p);
    };
    const buraco = (p: [number, number][]): void => {
      const f = new Path2D();
      p.forEach(([a, b], i) => (i ? f.lineTo(a, b) : f.moveTo(a, b)));
      f.closePath();
      x.save();
      x.clip(f);
      x.fillStyle = '#6d4a33';
      x.fillRect(0, 0, W, H);
      const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), [ax, bx, ay, by] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const area = (bx - ax) * (by - ay);
      for (let i = 0; i < area / 900; i++) {
        x.fillStyle = ['rgba(70,44,30,.35)', 'rgba(140,98,66,.3)', 'rgba(52,34,25,.35)'][Math.floor(r() * 3)];
        x.beginPath();
        x.ellipse(ax + r() * (bx - ax), ay + r() * (by - ay), 6 + r() * 26, 4 + r() * 12, r() * 3, 0, 7);
        x.fill();
      }
      for (let i = 0; i < area / 38; i++) {
        const u = ax + r() * (bx - ax), v = ay + r() * (by - ay), k = 0.8 + r() ** 3 * 5, g = 95 + r() * 90;
        x.fillStyle = 'rgba(25,16,11,.55)';
        x.fillRect(u + k * 0.3, v + k * 0.4, k * 1.3, k);
        x.fillStyle = `rgb(${g | 0},${(g * 0.93) | 0},${(g * 0.84) | 0})`;
        x.beginPath();
        x.ellipse(u, v, k, k * 0.75, r() * 3, 0, 7);
        x.fill();
      }
      // parede do corte: sombra larga de um lado, camada preta de asfalto em volta
      x.shadowColor = 'rgba(0,0,0,.95)';
      x.shadowBlur = 26;
      x.shadowOffsetX = 5;
      x.shadowOffsetY = 13;
      x.strokeStyle = '#141211';
      x.lineWidth = 11;
      x.stroke(f);
      x.stroke(f);
      x.restore();
      x.strokeStyle = 'rgba(168,162,150,.8)';
      x.lineWidth = 1.8;
      x.stroke(f);
    };
    const borda: [number, number][] = [];
    const lado = (a: [number, number], b: [number, number], n: number): void => { for (let i = 0; i < n; i++) { const k = i / n; borda.push([a[0] + (b[0] - a[0]) * k + (r() - 0.5) * 13, a[1] + (b[1] - a[1]) * k + (r() - 0.5) * 13]); } };
    const [x0, x1, y0, y1] = [A * m, B * m, 46, H - 34];
    lado([x0, y0], [x1, y0], 26);
    lado([x1, y0], [x1, y1], 11);
    lado([x1, y1], [x0, y1], 26);
    lado([x0, y1], [x0, y0], 11);
    buraco(borda);
    panela(16.5 * m, 130, 40);
    panela(20.6 * m, 255, 31);
    // terra pisada e poeira em volta do corte
    for (let i = 0; i < 240; i++) {
      const a = borda[Math.floor(r() * borda.length)], u = a[0] + (r() - 0.5) * 110, v = a[1] + (r() - 0.5) * 70;
      x.fillStyle = `rgba(122,84,58,${0.05 + r() * 0.1})`;
      x.beginPath();
      x.ellipse(u, v, 5 + r() * 22, 3 + r() * 9, r(), 0, 7);
      x.fill();
    }
  });
}
/** massa nova: beirada irregular, emulsão escorrida para fora e brita solta */
const M0 = 0.2, M1 = 5.6;
function massa(): THREE.CanvasTexture {
  const W = 2048, H = 512, my = H / (M1 - M0);
  return tela(W, H, (x, r) => {
    // beirada em três tamanhos de tremor: onda da máquina, dente da massa e grão
    const onda = (n: number, amp: number[]): number[] => {
      const o = new Array<number>(n + 1).fill(0);
      amp.forEach((a, k) => {
        const q = [48, 11, 3][k], v = Array.from({ length: Math.ceil(n / q) + 2 }, () => (r() - 0.5) * 2 * a);
        for (let i = 0; i <= n; i++) { const u = i / q, c = Math.floor(u), f = u - c, e = f * f * (3 - 2 * f); o[i] += v[c] * (1 - e) + v[c + 1] * e; }
      });
      return o;
    };
    const N = 480, K = 120, a = onda(N, [5, 4, 2.6]), b = onda(N, [6, 4, 2.6]), c = onda(K, [9, 6, 3]), d = onda(K, [16, 9, 4]);
    const y0 = (0.44 - M0) * my, y1 = (5.33 - M0) * my, x0 = 26, x1 = W - 34;
    const forma = (fora: number): Path2D => {
      const p = new Path2D();
      for (let i = 0; i <= N; i++) p.lineTo(x0 - fora + ((x1 - x0 + 2 * fora) * i) / N, y0 - fora + a[i] * (1 + fora * 0.06));
      for (let i = 0; i <= K; i++) p.lineTo(x1 + fora + d[i], y0 + ((y1 - y0) * i) / K);
      for (let i = N; i >= 0; i--) p.lineTo(x0 - fora + ((x1 - x0 + 2 * fora) * i) / N, y1 + fora + b[i] * (1 + fora * 0.06));
      for (let i = K; i >= 0; i--) p.lineTo(x0 - fora + c[i], y0 + ((y1 - y0) * i) / K);
      p.closePath();
      return p;
    };
    // emulsão que passou da beira
    for (const [q, al] of [[13, 0.16], [8, 0.24], [4, 0.36]]) (x.fillStyle = `rgba(24,22,22,${al})`), x.fill(forma(q));
    const F = forma(0);
    x.save();
    x.clip(F);
    x.fillStyle = '#3b3b3e';
    x.fillRect(0, 0, W, H);
    for (let i = 0; i < 46000; i++) {
      const g = 38 + r() * 66, k = 0.8 + r() * 1.7;
      x.fillStyle = `rgba(${g | 0},${g | 0},${(g * 1.04) | 0},.8)`;
      x.fillRect(r() * W, r() * H, k, k * 0.9);
    }
    // passadas do rolo: bandas largas quase da mesma cor
    for (let i = 0; i < 6; i++) (x.fillStyle = `rgba(${i % 2 ? '96,96,100' : '14,14,16'},.09)`), x.fillRect(0, y0 + ((y1 - y0) * i) / 6 + r() * 14, W, 40 + r() * 40);
    // quina da massa: some em sombra na beira
    x.strokeStyle = 'rgba(10,10,11,.55)';
    x.lineWidth = 9;
    x.stroke(F);
    x.restore();
    x.strokeStyle = 'rgba(120,118,114,.35)';
    x.lineWidth = 1.2;
    x.stroke(F);
    // brita que rolou para fora
    for (let i = 0; i < 1500; i++) {
      const lado = r(), t = r(), e = r() ** 2.4 * 24, k = 0.9 + r() ** 2 * 2.4, g = 26 + r() * 62;
      const n = Math.round(t * N), m = Math.round(t * K);
      const [u, v] = lado < 0.42 ? [x0 + (x1 - x0) * t, y0 + a[n] - e] : lado < 0.8 ? [x0 + (x1 - x0) * t, y1 + b[n] + e] : lado < 0.9 ? [x0 + c[m] - e, y0 + (y1 - y0) * t] : [x1 + d[m] + e, y0 + (y1 - y0) * t];
      x.fillStyle = `rgb(${g | 0},${g | 0},${g | 0})`;
      x.beginPath();
      x.ellipse(u, v, k, k * 0.8, r() * 3, 0, 7);
      x.fill();
    }
  });
}
/** faixa deitada na pista de s0 a s1 */
function faixa(at: At, org: THREE.Vector3, s0: number, s1: number, map: THREE.Texture, cs: number[], alto: (lat: number) => number): THREE.Mesh {
  const n = Math.ceil((s1 - s0) / 2), e0 = cs[0], e1 = cs[cs.length - 1], P: number[] = [], U: number[] = [], I: number[] = [];
  for (let i = 0; i <= n; i++) cs.forEach((l, c) => {
    const [x, y, z] = at(s0 + ((s1 - s0) * i) / n, l);
    P.push(x - org.x, y + alto(l) - org.y, z - org.z);
    U.push(i / n, (l - e0) / (e1 - e0));
    const v = i * cs.length + c;
    if (i < n && c < cs.length - 1) I.push(v, v + cs.length, v + 1, v + 1, v + cs.length, v + cs.length + 1);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  m.userData.own = true;
  m.receiveShadow = true;
  m.renderOrder = 1;
  return m;
}
/** velho começa em `s`; a massa nova vai de n0 a n1 */
export function chaoDaObra(at: At, s: number, n0: number, n1: number, grupo: THREE.Object3D): () => void {
  const [x, y, z] = at(s, 0), org = new THREE.Vector3(x, y, z), g = new THREE.Group();
  g.position.set(x - grupo.position.x, y - grupo.position.y, z - grupo.position.z);
  const l = [faixa(at, org, s, s + COMP, (velho ??= quebrado()), [L0, 1.8, 3, 4.2, L1], () => 0.02), faixa(at, org, n0, n1, (novo ??= massa()), [M0, 0.4, 0.5, 1.8, 3, 4.2, 5.27, 5.37, M1], (q) => (q > 0.45 && q < 5.3 ? 0.055 : 0.014))];
  g.add(...l);
  grupo.add(g);
  return () => l.forEach((m) => (m.geometry.dispose(), (m.material as THREE.Material).dispose()));
}
/** placa de asfalto arrancada: lasca torta com a brita aparecendo por baixo */
export const lasca = (r: R, k: number) => (b: Mb): void => {
  const n = 6, p = Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283 + r() * 0.5, q = k * (0.6 + r() * 0.45); return [Math.cos(a) * q, Math.sin(a) * q * 0.8]; });
  const h = 0.05 + r() * 0.05;
  b.at(0, 0.05 + r() * 0.08, 0, () => {
    b.use(S.soil, 0x2b2a2a).loft([p.map(([x, z]) => [x * 0.94, 0, z * 0.94]), p.map(([x, z]) => [x, h, z])]);
  }, (r() - 0.5) * 0.6, r() * 6.283, (r() - 0.5) * 0.6);
};
