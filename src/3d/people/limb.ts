/* ============================================================
 *  GENTE — BRAÇO E MÃO DE QUEM TRABALHA: sol, veia, nó de dedo e pelo. Tudo é calculado no lugar em 3D de cada ponto
 *  do desenho, por isso atravessa a emenda do pulso sem degrau e serve em qualquer corpo. Não cria triângulo.
 * ============================================================ */
import * as THREE from 'three';
import type { Look } from './look';
import type { Joint, Shape } from './shape';

const cl = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
const st = (a: number, b: number, v: number): number => {
  const k = cl((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};
const bump = (d: number, w: number): number => Math.exp(-((d / w) ** 2));
const v3 = (a: number[]): THREE.Vector3 => new THREE.Vector3(a[0], a[1], a[2]);

/** manchas sem desenho repetido, de -1 a 1 (`f` por metro) */
const hash = (x: number, y: number, z: number): number => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
};
const cloud = (p: THREE.Vector3, f: number): number => {
  const x = p.x * f, y = p.y * f, z = p.z * f, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const s = (v: number): number => v * v * (3 - 2 * v), a = s(x - X), b = s(y - Y), c = s(z - Z);
  let o = 0;
  for (let i = 0; i < 8; i++) o += hash(X + (i & 1), Y + ((i >> 1) & 1), Z + (i >> 2)) * (i & 1 ? a : 1 - a) * (i & 2 ? b : 1 - b) * (i & 4 ? c : 1 - c);
  return o;
};
interface Side {
  elbow: THREE.Vector3;
  wrist: THREE.Vector3;
  /** eixo do antebraço, lado do polegar e costas da mão */
  ax: THREE.Vector3;
  thumb: THREE.Vector3;
  back: THREE.Vector3;
  L: number;
  /** eixo da mão e a largura dela */
  hand: THREE.Vector3;
  across: THREE.Vector3;
  palmL: number;
  half: number;
  mid: THREE.Vector3;
  /** nós: lugar, eixo do dedo, tamanho */
  knots: { at: THREE.Vector3; d: THREE.Vector3; w: number }[];
}
function side(J: Joint[], s: string): Side {
  const at = (n: string): THREE.Vector3 => v3(J.find((j) => j.n === n + s)!.at);
  const elbow = at('fore'), wrist = at('hand'), k2 = at('f21'), k5 = at('f51');
  const mid = at('f31').add(at('f41')).multiplyScalar(0.5);
  const hand = mid.clone().sub(wrist);
  const palmL = hand.length();
  hand.normalize();
  const across = k2.clone().sub(k5);
  across.addScaledVector(hand, -across.dot(hand));
  const half = across.length() / 2;
  across.normalize();
  const back = new THREE.Vector3().crossVectors(across, hand).normalize();
  if (back.y < 0) back.negate(); // no repouso a palma olha para baixo
  const ax = wrist.clone().sub(elbow);
  const L = ax.length();
  ax.normalize();
  const bk = back.clone().addScaledVector(ax, -back.dot(ax)).normalize();
  const thumb = across.clone().addScaledVector(ax, -across.dot(ax)).addScaledVector(bk, -across.dot(bk)).normalize();
  const knots: Side['knots'] = [];
  for (const f of [1, 2, 3, 4, 5]) for (const k of [1, 2, 3]) {
    const j = J.find((q) => q.n === `f${f}${k}${s}`)!;
    if (f === 1 && k === 1) continue;
    knots.push({ at: v3(j.at), d: v3(j.tip).sub(v3(j.at)).normalize(), w: k === 1 ? 1.25 : k === 2 ? 1 : 0.7 });
  }
  return { elbow, wrist, ax, thumb, back: bk, L, hand, across, palmL, half, mid, knots };
}
/** veias das costas da mão (de um lado ao outro da mão, ao longo dela) e do antebraço (ângulo, ao longo dele) */
const HAND: ((u: number) => number)[] = [
  (u) => 0.52 - 0.3 * (1 - u) + 0.07 * Math.sin(u * 7),
  (u) => 0.02 + 0.2 * (1 - u) * st(0.75, 0.1, u) + 0.05 * Math.sin(u * 8 + 1),
  (u) => -0.48 + 0.34 * (1 - u) + 0.06 * Math.sin(u * 6 + 2),
];
const FORE: [f: (t: number) => number, w: number][] = [
  [(t) => 0.95 - 0.75 * (1 - t) + 0.12 * Math.sin(t * 9), 1],
  [(t) => 0.15 + 0.85 * st(1, 0.35, t) + 0.1 * Math.sin(t * 8 + 2), 0.8],
  [(t) => -0.75 + 0.5 * t + 0.12 * Math.sin(t * 7 + 4), 0.65],
  [(t) => 2.75 - 0.45 * t + 0.1 * Math.sin(t * 10), 0.7],
];

/** pinta o desenho `c` (pele já pronta) e, se houver, o relevo `n` */
export function limb(sh: Shape, id: string, c: HTMLCanvasElement, l: Look, n: HTMLCanvasElement | null): void {
  const p = sh.parts.find((q) => q.id === id);
  if (!p) return;
  const w = c.width, h = c.height;
  const x = c.getContext('2d')!;
  const im = x.getImageData(0, 0, w, h);
  const d = im.data;
  const H = n ? new Float32Array(w * h) : null;
  const S = [side(sh.joints, 'L'), side(sh.joints, 'R')];
  const man = l.sex === 'm';
  const age = cl((l.age - 25) / 35);
  const dark = l.tone;
  // sol de estrada: quem é claro muda mais
  const sun = (l.sun ?? (man ? 0.55 : 0.3)) * (1 - dark * 0.65);
  const vein = (man ? 0.55 + 0.45 * age : 0.2 + 0.4 * age) * (1 - cl(l.weight - 0.5) * 0.5);
  const hairy = man ? (l.arms ?? 0.6) : 0;
  const P = new THREE.Vector3(), N = new THREE.Vector3(), q = new THREE.Vector3();
  let seed = 91;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  /** fios: raiz e ponta no desenho */
  const strands: [number, number, number, number, number][] = [];
  const done = new Uint8Array(w * h);
  const { pos, nor, uv } = p;
  const I = p.ix[0];
  // primeiro o miolo de todos os triângulos; depois a folga em volta, só onde ninguém pintou
  for (const pass of [0, 1]) for (let t = 0; t < I.length; t += 3) {
    const [a, b, e] = [I[t], I[t + 1], I[t + 2]];
    const ax = uv[a * 2] * w, ay = uv[a * 2 + 1] * h, bx = uv[b * 2] * w, by = uv[b * 2 + 1] * h, ex = uv[e * 2] * w, ey = uv[e * 2 + 1] * h;
    const det = (bx - ax) * (ey - ay) - (ex - ax) * (by - ay);
    if (Math.abs(det) < 1e-6) continue;
    const s = S[pos[a * 3] > 0 ? 0 : 1];
    // sentido do pelo no desenho: desce o braço e puxa para o lado do dedo mínimo
    const m = (k: number, u: number): number => pos[u * 3 + k] - pos[a * 3 + k];
    const flow = s.ax.clone().addScaledVector(s.thumb, -0.45).normalize();
    const e1 = new THREE.Vector3(m(0, b), m(1, b), m(2, b)), e2 = new THREE.Vector3(m(0, e), m(1, e), m(2, e));
    const g11 = e1.dot(e1), g12 = e1.dot(e2), g22 = e2.dot(e2), f1 = e1.dot(flow), f2 = e2.dot(flow), G = g11 * g22 - g12 * g12 || 1;
    const c1 = (f1 * g22 - f2 * g12) / G, c2 = (f2 * g11 - f1 * g12) / G;
    const fx = (bx - ax) * c1 + (ex - ax) * c2, fy = (by - ay) * c1 + (ey - ay) * c2; // pixels por metro
    // um pixel de folga: a borda da ilha também recebe a cor
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, ex) - 1.5)), x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx, ex) + 1.5));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, ey) - 1.5)), y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by, ey) + 1.5));
    const pad = 1.5 * Math.max(Math.hypot(bx - ax, by - ay), Math.hypot(ex - ax, ey - ay), Math.hypot(ex - bx, ey - by)) / Math.abs(det);
    for (let yy = y0; yy <= y1; yy++)
      for (let xx = x0; xx <= x1; xx++) {
        const o = yy * w + xx;
        const u = ((xx + 0.5 - ax) * (ey - ay) - (ex - ax) * (yy + 0.5 - ay)) / det, v = ((bx - ax) * (yy + 0.5 - ay) - (xx + 0.5 - ax) * (by - ay)) / det;
        const r = 1 - u - v;
        const inn = u >= 0 && v >= 0 && r >= 0;
        if (done[o] || (pass ? Math.min(u, v, r) < -pad : !inn)) continue;
        done[o] = 1;
        P.set(pos[a * 3] * r + pos[b * 3] * u + pos[e * 3] * v, pos[a * 3 + 1] * r + pos[b * 3 + 1] * u + pos[e * 3 + 1] * v, pos[a * 3 + 2] * r + pos[b * 3 + 2] * u + pos[e * 3 + 2] * v);
        N.set(nor[a * 3] * r + nor[b * 3] * u + nor[e * 3] * v, nor[a * 3 + 1] * r + nor[b * 3 + 1] * u + nor[e * 3 + 1] * v, nor[a * 3 + 2] * r + nor[b * 3 + 2] * u + nor[e * 3 + 2] * v).normalize();
        q.copy(P).sub(s.elbow);
        const T = q.dot(s.ax) / s.L; // 0 cotovelo · 1 pulso
        if (T < -0.6) continue;
        if (id !== 'hands' && (T > 1.25 || q.addScaledVector(s.ax, -T * s.L).length() > 0.1)) continue; // tronco e perna ficam como estão
        const nb = N.dot(s.back);
        const top = st(-0.35, 0.6, nb * 0.85 + N.dot(s.thumb) * 0.35);
        const no = cloud(P, 60) * 0.6 + cloud(P, 170) * 0.4;
        // cor
        const tan = sun * (0.22 + 0.78 * top) * st(-0.5, 0.1, T) * (1 + no * 0.14);
        let R = 1 - 0.17 * tan, Gr = 1 - 0.3 * tan, B = 1 - 0.38 * tan;
        // altura em milímetros
        let z = 0;
        const hx = q.copy(P).sub(s.wrist).dot(s.hand) / s.palmL; // 0 pulso · 1 nós
        const hy = q.dot(s.across) / s.half;
        if (hx > -0.12 && hx < 1.02 && nb > 0.1) {
          const f = st(-0.12, 0.12, hx) * st(1.02, 0.8, hx) * st(0.1, 0.5, nb);
          let e0 = 0;
          for (const g of HAND) e0 = Math.max(e0, bump(hy - g(hx), 0.085));
          // ligação entre as veias
          e0 = Math.max(e0, 0.7 * bump(hx - 0.5 - 0.22 * hy, 0.045) * st(0.62, 0.4, Math.abs(hy)));
          z += e0 * f * vein * 0.75;
          // tendões que vão para os nós
          for (const c0 of [0.72, 0.24, -0.24, -0.7]) z += bump(hy - c0 * (0.35 + 0.65 * hx), 0.1) * st(0.35, 0.9, hx) * f * 0.35 * (0.5 + 0.5 * age);
          R -= e0 * f * vein * 0.1; Gr -= e0 * f * vein * 0.045; B -= e0 * f * vein * 0.015;
        }
        if (T > 0.02 && T < 1.06) {
          q.copy(P).sub(s.elbow).addScaledVector(s.ax, -T * s.L);
          const an = Math.atan2(q.dot(s.thumb), q.dot(s.back)); // 0 costas · + polegar · ±π por dentro
          const rad = q.length();
          let e0 = 0;
          for (const [g, k] of FORE) {
            let dd = an - g(T);
            dd -= Math.round(dd / (2 * Math.PI)) * 2 * Math.PI;
            e0 = Math.max(e0, k * bump(dd * rad, 0.0021));
          }
          const f = st(0.02, 0.3, T) * st(1.06, 0.94, T) * vein * (0.75 + 0.25 * Math.sin(T * 23 + an * 3));
          z += e0 * f * 0.8;
          R -= e0 * f * 0.09; Gr -= e0 * f * 0.035; B -= e0 * f * 0.01;
          // músculo do antebraço: sulco comprido de leve
          z += Math.sin(an * 3 + 0.6) * 0.25 * st(0, 0.3, T) * st(0.9, 0.5, T);
        }
        if (id === 'hands' && hx > 0.7) for (const k of s.knots) {
          q.copy(P).sub(k.at);
          const dd = q.dot(k.d);
          if (Math.abs(dd) > 0.014) continue;
          const g = q.addScaledVector(k.d, -dd).length();
          if (g > 0.02) continue;
          const f = bump(dd, 0.0072 * k.w) * st(0.05, 0.55, nb) * st(0.02, 0.013, g);
          // dobras atravessadas e pele mais escura e avermelhada
          z += f * (0.28 * Math.sin(dd * 2600 + no * 1.6) + 0.35 * k.w) * (0.5 + 0.5 * age);
          R -= f * 0.09; Gr -= f * 0.2; B -= f * 0.19;
        }
        // mancha miúda e sarda
        const fk = top > 0.35 ? cloud(P, 420) : 0;
        const sp = fk > 0.62 ? (fk - 0.62) * (0.25 + age) * 0.9 * (1 - dark) * top : 0;
        R *= 1 + no * 0.03 - sp * 0.6; Gr *= 1 + no * 0.05 - sp; B *= 1 + no * 0.05 - sp;
        const i = o * 4;
        d[i] *= R; d[i + 1] *= Gr; d[i + 2] *= B;
        if (H) H[o] = z;
        // pelos: antebraço por cima, poucos nas costas da mão e no começo dos dedos
        if (inn && hairy) {
          const mm2 = Math.sqrt(G) / Math.abs(det) * 1e6; // milímetros quadrados por pixel
          const den = T < 1.02 ? 0.26 * st(-0.05, 0.25, T) * (0.25 + 0.75 * top) * (1 - 0.55 * st(0.75, 1.02, T)) : hx < 0.75 && nb > 0.2 ? 0.05 * st(0.3, -0.7, hy) : 0;
          if (rnd() < den * mm2 * hairy) strands.push([xx + rnd(), yy + rnd(), fx, fy, T]);
        }
      }
  }
  x.putImageData(im, 0, 0);
  // fio fino, com curva e ponta clara
  x.lineCap = 'round';
  const hc = l.hair ? v3([...new THREE.Color(l.hair.color).convertLinearToSRGB().toArray()]) : new THREE.Vector3(0.2, 0.14, 0.1);
  const grey = (l.hair?.grey ?? 0) * 0.55;
  for (const [sx, sy, fx, fy] of strands) {
    const L = 0.006 + rnd() * 0.008, a = (rnd() - 0.5) * 0.9;
    const ca = Math.cos(a), sa = Math.sin(a);
    const ux = (fx * ca - fy * sa) * L, uy = (fx * sa + fy * ca) * L;
    const g = rnd() < grey ? 0.62 : 0;
    const t3 = [hc.x, hc.y, hc.z].map((v) => Math.round((g || v * 0.55) * 255));
    // fio de 0,1 mm: onde o ponto do desenho é maior que isso, o fio fica mais transparente em vez de mais grosso
    const real = Math.hypot(fx, fy) * 0.0001, wd = Math.max(0.5, real);
    x.strokeStyle = `rgba(${t3[0]},${t3[1]},${t3[2]},${(0.55 + rnd() * 0.4) * (real / wd)})`;
    x.lineWidth = wd;
    x.beginPath();
    x.moveTo(sx, sy);
    x.quadraticCurveTo(sx + ux * 0.5 - uy * 0.14, sy + uy * 0.5 + ux * 0.14, sx + ux, sy + uy);
    x.stroke();
  }
  if (!H || !n) return;
  const y = n.getContext('2d')!;
  const rm = y.getImageData(0, 0, w, h);
  const r = rm.data;
  // pixels por milímetro, pelo tamanho médio da peça
  let A2 = 0, A3 = 0;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, e] = [I[t], I[t + 1], I[t + 2]];
    A2 += Math.abs((uv[b * 2] - uv[a * 2]) * (uv[e * 2 + 1] - uv[a * 2 + 1]) - (uv[e * 2] - uv[a * 2]) * (uv[b * 2 + 1] - uv[a * 2 + 1])) * w * h;
    P.set(pos[b * 3] - pos[a * 3], pos[b * 3 + 1] - pos[a * 3 + 1], pos[b * 3 + 2] - pos[a * 3 + 2]);
    q.set(pos[e * 3] - pos[a * 3], pos[e * 3 + 1] - pos[a * 3 + 1], pos[e * 3 + 2] - pos[a * 3 + 2]);
    A3 += P.cross(q).length() * 1e6;
  }
  const k = Math.sqrt(A2 / A3) * 0.5 * 127;
  for (let yy = 1; yy < h - 1; yy++)
    for (let xx = 1; xx < w - 1; xx++) {
      const o = yy * w + xx;
      if (!done[o] || !done[o - 1] || !done[o + 1] || !done[o - w] || !done[o + w]) continue;
      r[o * 4] = cl(r[o * 4] - (H[o + 1] - H[o - 1]) * k, 0, 255);
      r[o * 4 + 1] = cl(r[o * 4 + 1] + (H[o + w] - H[o - w]) * k, 0, 255);
    }
  y.putImageData(rm, 0, 0);
}
