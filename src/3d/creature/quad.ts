/* ============================================================
 *  BICHOS de quatro patas: lobo, cervo, coelho. Escultura própria de cada um e a mesma máquina de
 *  andar (passo, trote, galope ou salto conforme a velocidade; patas plantadas por IK).
 *  Medidas reais aproximadas; `scale` da espécie leva ao tamanho do jogo.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { Creature, Spring, clamp, smooth, step, type LegDef, type Species } from './rig';
import { Sculpt, type V3 } from './sculpt';

/* ------------------------------ lobo ------------------------------ */
const mix3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** ruído leve e barato para as manchas do pelo */
const wob = (x: number, y: number, z: number, f: number): number => Math.sin(x * f + Math.sin(z * f * 1.3) * 1.3) * Math.sin(y * f * 1.1 + Math.sin(x * f * 0.7) * 1.7) * Math.sin(z * f * 0.9 + 1.1);

/** pata com dedos e unhas */
function paw(s: Sculpt, bone: string, x: number, z: number, r: number, col: string, claw: string, fur: number): void {
  s.ell(bone, [x, r * 0.86, z], [r, r * 0.8, r * 1.35], { col, fur, k: r * 0.8, flow: [0, -0.4, 1] });
  for (let i = 0; i < 4; i++) {
    const a = (i - 1.5) * 0.52;
    const px = x + Math.sin(a) * r * 0.92;
    const pz = z + r * (0.62 + Math.cos(a) * 0.72);
    s.ell(bone, [px, r * 0.56, pz], [r * 0.34, r * 0.5, r * 0.62], { col, fur: fur * 0.5, k: r * 0.16, flow: [0, -0.5, 1] });
    s.spike(bone, [px, r * 0.55, pz + r * 0.5], [px + Math.sin(a) * r * 0.1, r * 0.12, pz + r * 0.98], r * 0.13, claw, { bend: [0, r * 0.1, 0], minor: true, n: 3, seg: 5 });
  }
}

function wolfSculpt(): Sculpt {
  const s = new Sculpt();
  const G = '#7f7a74';
  const D = '#47433f';
  const L = '#cfc2ad';
  const W = '#e6dccb';
  const ZH = { c: [0, 0.96, 0.53] as V3, k: 1.32, d: [0, -0.02, 0.0] as V3 };
  s.bone('root', null, 0, 0, 0).bone('hips', 'root', 0, 0.7, -0.34).bone('spine', 'hips', 0, 0.72, -0.1).bone('chest', 'spine', 0, 0.71, 0.16).bone('neck', 'chest', 0, 0.79, 0.34);
  s.zoom = ZH;
  s.bone('head', 'neck', 0, 0.96, 0.53).bone('jaw', 'head', 0, 0.935, 0.59);
  s.both((q, n) => s.bone('ear' + n, 'head', q * 0.058, 1.05, 0.545).bone('lid' + n, 'head', q * 0.0445, 1.008, 0.6505));
  s.zoom = null;
  s.bone('tail1', 'hips', 0, 0.75, -0.5).bone('tail2', 'tail1', 0, 0.62, -0.62).bone('tail3', 'tail2', 0, 0.47, -0.69);
  s.both((q, n) => {
    s.bone('fu' + n, 'chest', q * 0.105, 0.63, 0.27).bone('fl' + n, 'fu' + n, q * 0.112, 0.46, 0.17).bone('fm' + n, 'fl' + n, q * 0.112, 0.175, 0.21).bone('fp' + n, 'fm' + n, q * 0.112, 0.055, 0.225);
    s.bone('hu' + n, 'hips', q * 0.09, 0.65, -0.36).bone('hl' + n, 'hu' + n, q * 0.115, 0.42, -0.25).bone('hm' + n, 'hl' + n, q * 0.112, 0.22, -0.455).bone('hp' + n, 'hm' + n, q * 0.112, 0.055, -0.41);
  });
  s.flow = [0, -0.35, -1];
  // tronco
  s.ell('chest', [0, 0.655, 0.17], [0.142, 0.195, 0.25], { col: G, fur: 0.62, k: 0.1 });
  s.cap('spine', [0, 0.695, 0.08], [0, 0.71, -0.24], 0.152, 0.134, { col: G, fur: 0.58, k: 0.1 });
  s.ell('hips', [0, 0.685, -0.37], [0.13, 0.15, 0.165], { col: G, fur: 0.6, k: 0.09 });
  s.ell('chest', [0, 0.59, 0.335], [0.1, 0.15, 0.1], { col: W, fur: 1, k: 0.09, flow: [0, -1, 0.1] });
  // pescoço com juba
  s.cap('neck', [0, 0.735, 0.27], [0, 0.915, 0.47], 0.165, 0.135, { col: G, fur: 1, k: 0.09, flow: [0, -0.6, -1] });
  s.both((q) => s.ell('neck', [q * 0.075, 0.86, 0.44], [0.07, 0.11, 0.075], { col: L, fur: 1, k: 0.07, flow: [q * 0.3, -0.8, -0.7] }));
  // cabeça
  s.zoom = ZH;
  s.ell('head', [0, 0.995, 0.565], [0.088, 0.077, 0.1], { col: G, fur: 0.3, k: 0.05, flow: [0, 0.2, -1] });
  s.both((q) => {
    // bochecha peluda, arcada da sobrancelha, lábio
    s.ell('head', [q * 0.066, 0.952, 0.56], [0.05, 0.056, 0.062], { col: L, fur: 0.95, k: 0.045, flow: [q * 0.6, -0.6, -1] });
    s.ell('head', [q * 0.038, 1.034, 0.628], [0.034, 0.016, 0.03], { col: D, fur: 0.12, k: 0.026, rot: [0.25, q * 0.5, q * 0.42] });
    s.ell('head', [q * 0.024, 0.95, 0.735], [0.027, 0.026, 0.055], { col: W, fur: 0.08, k: 0.024 });
  });
  s.cap('head', [0, 0.988, 0.62], [0, 0.968, 0.785], 0.052, 0.031, { col: L, fur: 0.1, k: 0.05, flow: [0, 0.1, -1] });
  s.ell('head', [0, 0.974, 0.813], [0.0245, 0.0195, 0.02], { col: '#1d1a1c', rough: 0.3, k: 0.012 });
  s.both((q) => s.ell('head', [q * 0.012, 0.972, 0.831], [0.0068, 0.0058, 0.008], { cut: true, col: '#050405', k: 0.004 }));
  // queixo: junta fina com o focinho = linha da boca
  s.cap('jaw', [0, 0.927, 0.6], [0, 0.919, 0.765], 0.037, 0.02, { col: W, fur: 0.12, k: 0.008, flow: [0, -0.4, -1] });
  s.both((q) => s.cap('head', [q * 0.041, 0.938, 0.69], [q * 0.015, 0.936, 0.79], 0.0045, 0.0035, { cut: true, col: '#1a1012', k: 0.006 }));
  // órbitas, olhos, pálpebras
  s.both((q, n) => {
    const c: V3 = [q * 0.0445, 1.008, 0.652];
    s.ell('head', c, [0.02, 0.0165, 0.02], { cut: true, col: '#15100e', k: 0.014 });
    s.eye('head', [c[0], c[1], c[2] - 0.0015], 0.0195, [q * 0.36, -0.02, 1], '#d99a2a', 0.86);
    s.lid('lid' + n, [c[0], c[1], c[2] - 0.0015], 0.0208, '#7d756d', 0.62, q * 0.3);
    // orelha: folha de pele com o lado de dentro cavado
    s.cap('ear' + n, [q * 0.052, 1.042, 0.545], [q * 0.076, 1.122, 0.532], 0.05, 0.016, { col: G, fur: 0.045, k: 0.02, flat: [[q * 0.25, 0, 0.968], 0.36], flow: [0, 1, -0.2] });
    s.ell('ear' + n, [q * 0.069, 1.078, 0.558], [0.024, 0.037, 0.0125], { cut: true, col: '#6b5148', k: 0.008, rot: [-0.12, q * 0.25, q * -0.28] });
  });
  s.zoom = null;
  // pernas
  s.both((q, n) => {
    const j = (b: string) => s.at(b + n);
    s.ell('fu' + n, [q * 0.098, 0.63, 0.215], [0.062, 0.13, 0.095], { col: G, fur: 0.5, k: 0.07, flow: [0, -1, -0.5] });
    s.cap('fu' + n, mix3(j('fu'), j('fl'), 0.2), j('fl'), 0.068, 0.05, { col: L, fur: 0.35, k: 0.05, flow: [0, -1, -0.3] });
    s.cap('fl' + n, j('fl'), mix3(j('fl'), j('fm'), 0.94), 0.05, 0.029, { col: L, fur: 0.22, k: 0.03, flow: [0, -1, -0.2] });
    s.cap('fm' + n, j('fm'), j('fp'), 0.03, 0.029, { col: W, fur: 0.14, k: 0.02, flow: [0, -1, 0] });
    paw(s, 'fp' + n, q * 0.112, 0.235, 0.041, W, '#2a2522', 0.12);
    s.ell('hu' + n, [q * 0.085, 0.58, -0.34], [0.078, 0.17, 0.145], { col: G, fur: 0.52, k: 0.08, rot: [-0.35, 0, 0], flow: [0, -1, -0.5] });
    s.cap('hu' + n, mix3(j('hu'), j('hl'), 0.4), j('hl'), 0.085, 0.058, { col: L, fur: 0.4, k: 0.06, flow: [0, -1, -0.4] });
    s.cap('hl' + n, j('hl'), j('hm'), 0.056, 0.028, { col: L, fur: 0.25, k: 0.035, flow: [0, -1, -0.6] });
    s.cap('hm' + n, j('hm'), j('hp'), 0.028, 0.028, { col: W, fur: 0.14, k: 0.02, flow: [0, -1, 0.1] });
    s.ell('hm' + n, [q * 0.112, 0.232, -0.468], [0.019, 0.026, 0.022], { col: L, fur: 0.14, k: 0.016 });
    paw(s, 'hp' + n, q * 0.112, -0.395, 0.039, W, '#2a2522', 0.12);
  });
  // rabo cheio
  s.cap('tail1', [0, 0.745, -0.48], [0, 0.62, -0.62], 0.046, 0.066, { col: G, fur: 0.9, k: 0.05, flow: [0, -0.8, -0.6] });
  s.cap('tail2', [0, 0.62, -0.62], [0, 0.47, -0.69], 0.066, 0.062, { col: G, fur: 1, k: 0.05, flow: [0, -1, -0.4] });
  s.cap('tail3', [0, 0.47, -0.69], [0, 0.31, -0.72], 0.06, 0.014, { col: D, fur: 1, k: 0.05, flow: [0, -1, -0.2] });
  // manto escuro no dorso, flanco cinza, barriga e pernas claras, com borda desfeita
  const dk = new THREE.Color(D);
  const lt = new THREE.Color(L);
  const wt = new THREE.Color(W);
  const pk = new THREE.Color('#a57a68');
  s.paint = (p, n, c, fur) => {
    if (fur < 0.03) return;
    const w = wob(p.x, p.y, p.z, 23) * 0.12 + wob(p.x, p.y, p.z, 61) * 0.07;
    if (p.z < 0.5 && p.y > 0.4) {
      c.lerp(dk, smooth(0.35, 0.95, n.y + w * 1.6 + (p.y - 0.72) * 1.1) * 0.8);
      c.lerp(lt, smooth(0.12, -0.6, n.y + w) * smooth(0.72, 0.5, p.y) * 0.9);
    }
    if (p.z > 0.5) {
      // máscara: testa escura, sobrancelha clara, focinho branco dos lados
      c.lerp(dk, smooth(0.5, 1, n.y + w) * smooth(0.76, 0.62, p.z) * 0.55);
      c.lerp(dk, smooth(0.6, 1, n.y) * smooth(0.66, 0.76, p.z) * 0.4);
      c.lerp(wt, smooth(0.95, 0.9, p.y) * 0.75);
    }
    if (p.y > 1.06 && n.z > 0.2) c.lerp(pk, smooth(0.35, 0.75, n.z) * smooth(1.06, 1.09, p.y) * smooth(1.17, 1.14, p.y) * 0.85);
    if (p.y > 1.13) c.lerp(dk, 0.75 * smooth(1.13, 1.17, p.y));
    // frente da pata com risco escuro
    if (p.y < 0.36 && p.y > 0.1 && p.z > 0.1) c.lerp(dk, smooth(0.6, 1, n.z + w) * 0.3);
  };
  return s;
}


/* ------------------------------ cervo ------------------------------ */
function hoof(s: Sculpt, bone: string, x: number, z: number, r: number): void {
  for (const q of [1, -1]) {
    s.cap(bone, [x + q * r * 0.42, r * 1.25, z - r * 0.15], [x + q * r * 0.46, r * 0.42, z + r * 0.62], r * 0.5, r * 0.44, { col: '#2b2420', rough: 0.35, k: r * 0.22 });
  }
}
/** galhada: haste curva com pontas, dos dois lados */
function antler(s: Sculpt, q: number, c: V3, k: number): void {
  c = s.X(c);
  const zoom = s.zoom;
  s.zoom = null;
  const P: V3[] = [[0.03, 0, 0], [0.075, 0.09, -0.06], [0.15, 0.2, -0.075], [0.185, 0.33, -0.02], [0.165, 0.45, 0.05]];
  const at = (p: V3): V3 => [c[0] + q * p[0] * k, c[1] + p[1] * k, c[2] + p[2] * k];
  const pts = P.map((p) => new THREE.Vector3(...at(p)));
  const cv = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(cv, 16, 0.016 * k, 7, false);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const o = new THREE.Vector3();
  const col: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const t = Math.floor(i / 8) / 16;
    cv.getPointAt(t, o);
    v.fromBufferAttribute(p, i).sub(o).multiplyScalar(1.35 - 1.15 * t + (t < 0.05 ? 0.5 : 0) + Math.sin(i * 2.7) * 0.08);
    p.setXYZ(i, o.x + v.x, o.y + v.y, o.z + v.z);
    const w = 0.55 + 0.45 * t + Math.sin(i * 5.1) * 0.07;
    col.push(w, w, w);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  s.hard('head', g, '#cdb48c', { rough: 0.6 });
  for (const [t, dx, dy, dz, r] of [[0.12, 0.02, 0.07, 0.13, 0.012], [0.42, -0.015, 0.13, 0.1, 0.012], [0.7, 0.05, 0.12, -0.05, 0.01]] as const) {
    cv.getPointAt(t, o);
    s.spike('head', [o.x, o.y, o.z], [o.x + q * dx * k, o.y + dy * k, o.z + dz * k], r * k, '#dcc8a2', { bend: [0, -0.015 * k, 0.012 * k], n: 5, rough: 0.55 });
  }
  s.zoom = zoom;
}
function deerSculpt(): Sculpt {
  const s = new Sculpt();
  const C = '#a5713f';
  const D = '#6d4425';
  const W = '#efe4d0';
  const ZH = { c: [0, 1.36, 0.52] as V3, k: 1.2, d: [0, 0, 0] as V3 };
  s.bone('root', null, 0, 0, 0).bone('hips', 'root', 0, 0.93, -0.36).bone('spine', 'hips', 0, 0.94, -0.1).bone('chest', 'spine', 0, 0.92, 0.18).bone('neck', 'chest', 0, 0.99, 0.33).bone('neck2', 'neck', 0, 1.18, 0.435).bone('head', 'neck2', 0, 1.36, 0.51);
  s.zoom = ZH;
  s.bone('jaw', 'head', 0, 1.33, 0.56);
  s.both((q, n) => s.bone('ear' + n, 'head', q * 0.058, 1.415, 0.5).bone('lid' + n, 'head', q * 0.052, 1.388, 0.592));
  s.zoom = null;
  s.bone('tail1', 'hips', 0, 0.99, -0.53);
  s.both((q, n) => {
    s.bone('fu' + n, 'chest', q * 0.085, 0.82, 0.265).bone('fl' + n, 'fu' + n, q * 0.092, 0.62, 0.185).bone('fm' + n, 'fl' + n, q * 0.088, 0.33, 0.225).bone('fp' + n, 'fm' + n, q * 0.088, 0.065, 0.235);
    s.bone('hu' + n, 'hips', q * 0.08, 0.87, -0.38).bone('hl' + n, 'hu' + n, q * 0.105, 0.61, -0.26).bone('hm' + n, 'hl' + n, q * 0.095, 0.375, -0.49).bone('hp' + n, 'hm' + n, q * 0.095, 0.065, -0.435);
  });
  s.def = { col: C, fur: 0.4 };
  s.ell('chest', [0, 0.865, 0.17], [0.128, 0.175, 0.24], { k: 0.1 });
  s.cap('spine', [0, 0.905, 0.06], [0, 0.915, -0.24], 0.142, 0.135, { k: 0.1 });
  s.ell('hips', [0, 0.9, -0.38], [0.125, 0.14, 0.17], { k: 0.09 });
  s.cap('neck', [0, 0.9, 0.27], [0, 1.17, 0.425], 0.115, 0.078, { k: 0.1, flow: [0, -1, -0.5] });
  s.cap('neck2', [0, 1.17, 0.425], [0, 1.35, 0.5], 0.078, 0.066, { k: 0.05, flow: [0, -1, -0.5] });
  s.zoom = ZH;
  s.def = { col: C, fur: 0.14 };
  s.ell('head', [0, 1.385, 0.545], [0.066, 0.064, 0.09], { k: 0.04, flow: [0, 0.1, -1] });
  s.both((q) => {
    s.ell('head', [q * 0.036, 1.35, 0.575], [0.037, 0.042, 0.06], { k: 0.035 });
    s.ell('head', [q * 0.046, 1.415, 0.585], [0.022, 0.012, 0.03], { k: 0.022, rot: [0.2, q * 0.3, q * -0.3] });
    s.ell('head', [q * 0.018, 1.336, 0.715], [0.021, 0.022, 0.033], { col: W, k: 0.02, fur: 0.06 });
  });
  s.cap('head', [0, 1.368, 0.6], [0, 1.342, 0.72], 0.048, 0.03, { k: 0.045, flow: [0, 0.1, -1] });
  s.ell('head', [0, 1.35, 0.744], [0.027, 0.0215, 0.018], { col: '#191514', rough: 0.25, k: 0.014 });
  s.both((q) => s.ell('head', [q * 0.0145, 1.35, 0.761], [0.0065, 0.0058, 0.007], { cut: true, col: '#040303', k: 0.004 }));
  s.cap('jaw', [0, 1.322, 0.58], [0, 1.31, 0.705], 0.03, 0.018, { col: W, k: 0.008, fur: 0.08 });
  s.both((q) => s.cap('head', [q * 0.031, 1.327, 0.655], [q * 0.013, 1.323, 0.735], 0.0035, 0.003, { cut: true, col: '#1a1012', k: 0.005 }));
  s.both((q, n) => {
    const c: V3 = [q * 0.0505, 1.388, 0.592];
    s.ell('head', c, [0.0215, 0.02, 0.0225], { cut: true, col: '#130d0a', k: 0.012 });
    s.eye('head', c, 0.0225, [q * 0.86, 0.02, 0.62], '#3b2110', 0.98);
    s.lid('lid' + n, c, 0.024, '#8a5c34', 1.0, 0);
    const e: V3 = [q * 0.185, 1.47, 0.47];
    s.cap('ear' + n, [q * 0.058, 1.418, 0.5], mix3([q * 0.058, 1.418, 0.5], e, 0.5), 0.018, 0.031, { fur: 0.045, k: 0.02, flat: [[q * -0.2, 0.1, 0.97], 0.34], flow: [q, 0.5, 0] });
    s.cap('ear' + n, mix3([q * 0.058, 1.418, 0.5], e, 0.5), e, 0.031, 0.008, { fur: 0.045, k: 0.02, flat: [[q * -0.2, 0.1, 0.97], 0.34], flow: [q, 0.5, 0] });
    antler(s, q, [q * 0.012, 1.43, 0.535], 1);
  });
  s.zoom = null;
  s.def = { col: C, fur: 0.25 };
  s.both((q, n) => {
    const j = (b: string) => s.at(b + n);
    const dn: V3 = [0, -1, -0.15];
    s.ell('fu' + n, [q * 0.08, 0.8, 0.22], [0.052, 0.125, 0.085], { fur: 0.35, k: 0.07, flow: dn });
    s.cap('fu' + n, mix3(j('fu'), j('fl'), 0.3), j('fl'), 0.055, 0.041, { k: 0.05, flow: dn });
    s.cap('fl' + n, j('fl'), mix3(j('fl'), j('fm'), 0.95), 0.041, 0.0225, { fur: 0.12, k: 0.03, flow: dn });
    s.ell('fm' + n, [j('fm')[0], j('fm')[1] + 0.005, j('fm')[2] + 0.004], [0.024, 0.033, 0.026], { fur: 0.1, k: 0.02, flow: dn });
    s.cap('fm' + n, j('fm'), j('fp'), 0.0195, 0.0205, { fur: 0.1, k: 0.02, flow: dn });
    hoof(s, 'fp' + n, q * 0.088, 0.24, 0.033);
    s.ell('hu' + n, [q * 0.078, 0.8, -0.355], [0.074, 0.175, 0.145], { fur: 0.35, k: 0.08, rot: [-0.3, 0, 0], flow: dn });
    s.cap('hu' + n, mix3(j('hu'), j('hl'), 0.5), j('hl'), 0.075, 0.048, { k: 0.06, flow: dn });
    s.cap('hl' + n, j('hl'), j('hm'), 0.047, 0.024, { fur: 0.14, k: 0.035, flow: dn });
    s.ell('hm' + n, [q * 0.095, 0.392, -0.505], [0.017, 0.03, 0.022], { fur: 0.1, k: 0.016, flow: dn });
    s.cap('hm' + n, j('hm'), j('hp'), 0.022, 0.0205, { fur: 0.1, k: 0.02, flow: dn });
    hoof(s, 'hp' + n, q * 0.095, -0.428, 0.032);
  });
  s.cap('tail1', [0, 0.985, -0.52], [0, 0.87, -0.585], 0.03, 0.012, { col: C, fur: 1, k: 0.03, flow: [0, -1, -0.2], flat: [[0, 0.45, 0.89], 0.6] });
  const dk = new THREE.Color(D);
  const wt = new THREE.Color(W);
  const pk = new THREE.Color('#a57a68');
  s.paint = (p, n, c, fur) => {
    if (fur < 0.03) return;
    const w = wob(p.x, p.y, p.z, 19) * 0.14;
    c.lerp(dk, smooth(0.55, 1.05, n.y + w) * 0.6);
    // barriga, garganta, queixo e traseiro brancos
    c.lerp(wt, smooth(0.35, -0.55, n.y + w) * smooth(0.95, 0.82, p.y) * smooth(0.6, 0.72, p.y));
    c.lerp(wt, smooth(0.3, 0.8, n.z + w) * smooth(1.0, 1.06, p.y) * smooth(1.32, 1.26, p.y) * (p.z < 0.62 ? 0.85 : 0));
    c.lerp(wt, smooth(0.35, 0.8, -n.z + w) * smooth(0.74, 0.84, p.y) * smooth(0.99, 0.95, p.y) * (p.z < -0.42 ? 0.9 : 0));
    // pintas no lombo e no flanco
    if (p.z < 0.26 && p.z > -0.5 && p.y > 0.82) {
      const a = p.z * 17 + Math.sin(p.y * 31) * 0.5;
      const b = p.y * 21 + (Math.floor(a) % 2) * 0.5 + Math.sin(p.z * 23) * 0.35;
      const d = Math.hypot(a - Math.floor(a) - 0.5, (b - Math.floor(b) - 0.5) * 0.8);
      c.lerp(wt, smooth(0.3, 0.2, d) * smooth(0.98, 0.7, Math.abs(n.y)) * smooth(0.86, 0.92, p.y) * 0.85);
    }
    if (Math.abs(p.x) > 0.095 && p.y > 1.35) c.lerp(pk, smooth(0.3, 0.8, n.z) * 0.8);
    if (p.y > 1.3) {
      c.lerp(dk, smooth(0.6, 1, n.y) * smooth(0.6, 0.78, p.z) * 0.7);
      c.lerp(wt, smooth(1.33, 1.3, p.y) * (p.z > 0.54 ? 0.9 : 0));
    }
  };
  return s;
}

/* ------------------------------ coelho ------------------------------ */
function rabbitSculpt(): Sculpt {
  const s = new Sculpt();
  const C = '#9b8468';
  const D = '#5e4c3a';
  const W = '#ece2d2';
  s.bone('root', null, 0, 0, 0).bone('hips', 'root', 0, 0.165, -0.13).bone('spine', 'hips', 0, 0.185, -0.04).bone('chest', 'spine', 0, 0.155, 0.075).bone('neck', 'chest', 0, 0.185, 0.125).bone('head', 'neck', 0, 0.23, 0.165).bone('tail1', 'hips', 0, 0.15, -0.235);
  s.both((q, n) => {
    s.bone('ear' + n, 'head', q * 0.02, 0.29, 0.155).bone('lid' + n, 'head', q * 0.0345, 0.253, 0.202);
    s.bone('fu' + n, 'chest', q * 0.036, 0.13, 0.115).bone('fl' + n, 'fu' + n, q * 0.041, 0.085, 0.08).bone('fm' + n, 'fl' + n, q * 0.037, 0.035, 0.112).bone('fp' + n, 'fm' + n, q * 0.036, 0.014, 0.13);
    s.bone('hu' + n, 'hips', q * 0.052, 0.15, -0.13).bone('hl' + n, 'hu' + n, q * 0.078, 0.1, -0.02).bone('hm' + n, 'hl' + n, q * 0.073, 0.034, -0.15).bone('hp' + n, 'hm' + n, q * 0.07, 0.015, -0.03);
  });
  s.def = { col: C, fur: 0.8 };
  s.ell('hips', [0, 0.145, -0.12], [0.086, 0.108, 0.115], { k: 0.06 });
  s.ell('spine', [0, 0.155, -0.03], [0.074, 0.092, 0.11], { k: 0.06 });
  s.ell('chest', [0, 0.135, 0.075], [0.058, 0.075, 0.075], { k: 0.05 });
  s.cap('neck', [0, 0.165, 0.105], [0, 0.215, 0.15], 0.052, 0.046, { k: 0.04 });
  s.def = { col: C, fur: 0.4 };
  s.ell('head', [0, 0.246, 0.178], [0.042, 0.044, 0.055], { k: 0.03, flow: [0, 0.3, -1] });
  s.both((q) => {
    s.ell('head', [q * 0.021, 0.222, 0.2], [0.024, 0.025, 0.032], { k: 0.02, fur: 0.35 });
    s.ell('head', [q * 0.0095, 0.219, 0.234], [0.0125, 0.011, 0.012], { col: W, k: 0.008, fur: 0.12 });
  });
  s.cap('head', [0, 0.241, 0.2], [0, 0.23, 0.232], 0.029, 0.016, { k: 0.022, fur: 0.2, flow: [0, 0.4, -1] });
  s.ell('head', [0, 0.2325, 0.2465], [0.0068, 0.0045, 0.005], { col: '#c98a86', rough: 0.35, k: 0.005 });
  s.ell('head', [0, 0.203, 0.216], [0.013, 0.009, 0.016], { col: W, k: 0.004, fur: 0.1 });
  s.both((q, n) => {
    const c: V3 = [q * 0.034, 0.253, 0.2];
    s.ell('head', c, [0.0122, 0.012, 0.0128], { cut: true, col: '#1a100c', k: 0.007 });
    s.eye('head', c, 0.0128, [q * 0.93, 0.05, 0.42], '#2c1a10', 1);
    s.lid('lid' + n, c, 0.0137, '#8b765d', 1.1);
    s.ell('ear' + n, [q * 0.036, 0.36, 0.132], [0.0185, 0.086, 0.0085], { fur: 0.045, k: 0.012, rot: [-0.24, q * 0.32, q * -0.19], flow: [0, 1, 0] });
    s.ell('ear' + n, [q * 0.0392, 0.362, 0.1412], [0.0118, 0.068, 0.0058], { cut: true, col: '#d3a093', k: 0.004, rot: [-0.24, q * 0.32, q * -0.19] });
    // bigodes
    for (let i = 0; i < 3; i++) s.spike('head', [q * 0.015, 0.221 + i * 0.004, 0.235], [q * 0.062, 0.212 + i * 0.012, 0.232 - i * 0.004], 0.0007, '#efe8dc', { n: 2, seg: 3, minor: true, bend: [0, 0.003, 0] });
    const j = (b: string) => s.at(b + n);
    const dn: V3 = [0, -1, 0.1];
    s.cap('fu' + n, j('fu'), j('fl'), 0.03, 0.02, { k: 0.03, fur: 0.45, flow: dn });
    s.cap('fl' + n, j('fl'), j('fm'), 0.018, 0.0125, { k: 0.012, fur: 0.25, flow: dn });
    s.cap('fm' + n, j('fm'), [q * 0.036, 0.0125, 0.14], 0.0125, 0.012, { col: W, k: 0.01, fur: 0.18, flow: dn });
    s.ell('hu' + n, [q * 0.062, 0.115, -0.075], [0.038, 0.072, 0.085], { k: 0.04, fur: 0.6, rot: [-0.35, 0, 0] });
    s.cap('hl' + n, j('hl'), j('hm'), 0.033, 0.019, { k: 0.025, fur: 0.35, flow: dn });
    s.cap('hm' + n, j('hm'), j('hp'), 0.0165, 0.0155, { col: W, k: 0.014, fur: 0.22, flow: [0, 0, 1] });
    s.cap('hp' + n, j('hp'), [q * 0.068, 0.0125, 0.0], 0.0155, 0.0115, { col: W, k: 0.012, fur: 0.18, flow: [0, 0, 1] });
  });
  s.ell('tail1', [0, 0.152, -0.24], [0.028, 0.03, 0.026], { col: W, fur: 1, k: 0.012 });
  const dk = new THREE.Color(D);
  const wt = new THREE.Color(W);
  const pk = new THREE.Color('#a57a68');
  s.paint = (p, n, c, fur) => {
    if (fur < 0.03) return;
    const w = wob(p.x, p.y, p.z, 70) * 0.2;
    c.lerp(dk, smooth(0.3, 1.1, n.y + w) * 0.5);
    c.lerp(wt, smooth(0.0, -0.6, n.y + w) * 0.9);
    if (p.z > 0.15) c.lerp(wt, smooth(0.024, 0.014, Math.hypot(Math.abs(p.x) - 0.036, p.y - 0.253, p.z - 0.203)) * 0.6);
    if (p.y > 0.29) c.lerp(pk, smooth(0.25, 0.7, n.z) * smooth(0.29, 0.31, p.y) * 0.85);
    if (p.y > 0.4) c.lerp(dk, smooth(0.4, 0.43, p.y) * 0.8);
  };
  return s;
}

/* ------------------------------ andar ------------------------------ */
export interface QuadCfg {
  /** meia passada (m) no passo e na corrida; altura do pé */
  walk: number;
  run: number;
  lift: number;
  /** salta (coelho) em vez de trotar */
  hop?: boolean;
  /** quanto o focinho desce para comer */
  graze: number;
  /** altura do quadril deitado */
  lieY: number;
  /** cabeça sobe na corrida (−) ou estica (+) */
  headRun: number;
  tailUp: number;
}
const _T = new THREE.Vector3();
const _M = new THREE.Vector3();
const _Q = new THREE.Quaternion();
const _E = new THREE.Euler();

const DOWN = new THREE.Vector3(0, -0.5, -1);

export class Quad extends Creature {
  private legs: LegDef[];
  private tail = new Spring(0, 45, 6);
  private tailY = new Spring(0, 40, 6);
  private ear = new Spring(0, 90, 9);
  private bob = new Spring(0, 120, 16);
  private o: [number, number, number] = [0, 0, 0];
  constructor(sp: Species, tier: Tier, private cfg: QuadCfg, look?: string) {
    super(sp, tier, look);
    const i = (n: string) => this.rig.i(n);
    this.legs = [
      { b: [i('huL'), i('hlL'), i('hmL'), i('hpL')], front: false, s: 1 },
      { b: [i('fuL'), i('flL'), i('fmL'), i('fpL')], front: true, s: 1 },
      { b: [i('huR'), i('hlR'), i('hmR'), i('hpR')], front: false, s: -1 },
      { b: [i('fuR'), i('flR'), i('fmR'), i('fpR')], front: true, s: -1 },
    ];
  }
  protected pose(dt: number, lx: number, ly: number): void {
    const R = this.rig;
    const c = this.cfg;
    const v = this.speed;
    const t = this.t;
    const dead = this.w('dead');
    const lie = Math.max(this.w('sleep'), dead);
    const mv = smooth(0.08, 0.5, v) * (1 - lie);
    const run = smooth(1.9, 3.6, v);
    const gal = c.hop ? run : smooth(3.4, 5, v);
    // passada cresce com a velocidade; a cadência sai dela (pé não escorrega)
    const duty = c.hop ? 0.34 : 0.64 - 0.17 * smooth(1, 2.6, v) - 0.14 * gal;
    const half = c.walk + (c.run - c.walk) * smooth(0.8, 5.5, v);
    this.cyc += (dt * v * duty) / (2 * half);
    const ph = this.cyc;
    // fases [TE, DE, TD, DD]: passo → trote → galope
    const tr = smooth(1.2, 2.2, v);
    const F = c.hop
      ? [0, 0.42, 0.04, 0.52]
      : [0, 0.25 + 0.25 * tr - 0.02 * gal, 0.5 - 0.38 * gal, 0.75 + 0.25 * tr - 0.36 * gal];
    const wv = Math.cos(ph * Math.PI * 2);
    const ws = Math.sin(ph * Math.PI * 2);
    const breathe = Math.sin(t * 2.1) * (1 - run);
    const eat = this.w('eat');
    const alert = Math.max(this.w('alert'), this.w('guard'));
    const stun = this.w('stun');
    const a = this.atk;
    // bote: recolhe, avança com a boca aberta, volta
    const wind = a >= 0 ? Math.sin(clamp(a / 0.35) * Math.PI) : 0;
    const lunge = a >= 0 ? Math.sin(clamp((a - 0.25) / 0.6) * Math.PI) : 0;
    const flinch = Math.sin(Math.min(1, this.hit) * Math.PI) * (1 - dead);

    /* corpo */
    const root = R.bones[0];
    const lift = c.hop ? Math.max(0, Math.sin((ph + 0.62) * Math.PI * 2)) * (0.05 + 0.11 * run) * mv : 0;
    const bounce = c.hop ? lift : (0.012 * Math.cos(ph * Math.PI * 4) * (1 - gal) + 0.045 * gal * Math.sin((ph + 0.1) * Math.PI * 2)) * mv;
    const hips = R.b('hips');
    const drop = lie * (R.rest[R.i('hips')].y - c.lieY);
    hips.position.y += bounce - drop - wind * 0.05 - flinch * 0.05 + breathe * 0.002;
    hips.position.z += lunge * 0.16 - wind * 0.07 - flinch * 0.1 * this.hz * -1;
    hips.position.x += flinch * 0.06 * this.hx + 0.014 * Math.sin(ph * Math.PI * 2) * mv * (1 - run);
    const sit = this.w('sit') * (1 - mv);
    const pitch = gal * 0.13 * Math.sin((ph + 0.27) * Math.PI * 2) * mv + (c.hop ? -0.22 * Math.cos((ph + 0.62) * Math.PI * 2) * mv * (0.5 + run) : 0) - sit * 0.75 - lunge * 0.12 + wind * 0.1;
    if (sit > 0) hips.position.y -= sit * R.rest[R.i('hips')].y * 0.42;
    R.rot('hips', pitch, 0.05 * ws * mv * (1 - run) + stun * Math.sin(t * 7) * 0.06, 0.03 * wv * mv + stun * Math.sin(t * 9) * 0.08);
    const flex = gal * 0.2 * Math.sin((ph + 0.02) * Math.PI * 2) * mv + (c.hop ? 0.26 * Math.sin((ph + 0.55) * Math.PI * 2) * mv : 0);
    R.rot('spine', flex + sit * 0.12 + breathe * 0.004, clamp(this.turn * 0.1, -0.22, 0.22) - 0.05 * ws * mv, 0);
    R.rot('chest', -flex * 0.9 + sit * 0.18 - pitch * 0.35, clamp(this.turn * 0.1, -0.22, 0.22), flinch * 0.12 * this.hx);
    /* pescoço e cabeça: compensam o corpo e olham para o alvo */
    const by = this.bob.to(bounce * 4 + 0.05 * Math.cos(ph * Math.PI * 4 + 0.6) * mv * (1 - gal), dt);
    const nk = eat * c.graze + run * c.headRun - alert * 0.12 + lie * 0.55 + by + lunge * 0.3 - wind * 0.25 + sit * 0.25 + Math.sin(t * 1.1) * 0.02;
    const nk2 = R.has('neck2') ? nk * 0.55 : 0;
    if (nk2) R.rot('neck2', nk2, lx * 0.2, 0);
    R.rot('neck', nk - nk2, lx * 0.45 + clamp(this.turn * 0.08, -0.25, 0.25) + stun * Math.sin(t * 6) * 0.3, 0);
    const chew = eat * Math.max(0, Math.sin(t * 9)) * 0.16;
    R.rot('head', -nk * 0.55 + sit * 0.22 - pitch * 0.4 - ly * 0.6 + eat * (c.graze * 0.35 + Math.sin(t * 9) * 0.05) - lunge * 0.35 + wind * 0.2 + flinch * -0.3, lx * 0.55 + Math.sin(t * 0.53) * 0.12 * (1 - run) * (1 - eat) * (1 - lie), Math.sin(t * 0.37) * 0.04 + stun * Math.sin(t * 6 + 1) * 0.25);
    if (R.has('jaw')) R.rot('jaw', 0.62 * lunge + 0.2 * wind + chew + run * 0.16 + (0.035 + 0.03 * Math.sin(t * 5.3)) * run + flinch * 0.35 + stun * 0.15, 0, 0);
    R.rot('lidL', 0.12 + this.blink * 1.75 - alert * 0.12 + stun * 0.4, 0, 0);
    R.rot('lidR', 0.12 + this.blink * 1.75 - alert * 0.12 + stun * 0.4, 0, 0);
    /* orelhas: molas; para trás correndo ou com dor, viram para ouvir */
    const er = this.ear.to(run * 0.55 + flinch * 0.9 + lie * 0.35 - by * 1.2, dt);
    const tw = smooth(0.94, 1, Math.sin(t * 0.9)) * 0.4;
    R.rot('earL', -er, tw + lx * 0.2, 0.1 * er);
    R.rot('earR', -er, -tw * 0.6 + lx * 0.2, -0.1 * er);
    /* rabo */
    const wag = this.act === 'eat' ? 0.35 : 0.12 + mv * 0.1;
    const ty = this.tail.to(Math.sin(t * (this.act === 'eat' ? 9 : 2.2)) * wag - clamp(this.turn * 0.16, -0.6, 0.6), dt);
    const tx = this.tailY.to(run * 0.75 * c.tailUp + alert * 0.6 * c.tailUp - flinch * 0.8 + by * 2 + lie * 0.3, dt);
    R.rot('tail1', tx * 0.6, ty * 0.5, 0);
    if (R.has('tail2')) R.rot('tail2', tx * 0.4, ty * 0.8, 0);
    if (R.has('tail3')) R.rot('tail3', tx * 0.2, ty, 0);
    /* caído: tomba de lado e respira/para */
    root.rotation.z = dead * 1.42;
    root.position.set(dead * -0.12, dead * 0.1, 0);
    root.quaternion.setFromEuler(_E.set(0, 0, dead * 1.42));

    R.solve();
    /* patas */
    this.legs.forEach((L, n) => {
      const [i0, i1, i2, i3] = L.b;
      const P3 = R.rest[i3];
      step(ph + F[n], duty, this.o);
      const [ad, up, sw] = this.o;
      _T.set(P3.x, P3.y, P3.z);
      _T.z += ad * half * mv * (L.front ? 0.92 : 1) - (gal * 0.05 + run * 0.03) * mv;
      _T.y += up * (c.lift + run * c.lift * 0.9) * mv + (c.hop ? lift * 0.8 : gal * 0.03 * up);
      _T.x *= 1 - 0.3 * run;
      // canela dobra no ar
      let bend = up * (L.front ? 1.25 : -0.55) * mv * (0.7 + 0.5 * run) + (L.front ? 0.2 : 0.25) * mv * smooth(-0.5, -1, ad) * (1 - (sw > 0 ? 1 : 0));
      if (c.hop && !L.front) bend += lift * 3;
      if (sit > 0) {
        if (!L.front) {
          _T.z += sit * (R.P[i0].z - R.rest[i0].z + 0.12);
          bend += sit * (c.hop ? 1.2 : 0.95);
        } else _T.z -= sit * 0.02;
      }
      if (lie > 0) {
        // deitado: antebraço e pé no chão, para a frente; caído: pernas soltas
        const hipZ = R.rest[i0].z;
        const len = R.rest[i2].distanceTo(P3);
        _T.z += lie * (hipZ + (L.front ? 0.9 : 0.55) * len - P3.z) + (L.front ? lie * R.rest[i1].distanceTo(R.rest[i2]) * 0.85 : 0);
        _T.x += lie * L.s * (dead > 0.5 ? 0 : len * 0.35);
        bend -= lie * 1.45 * (1 - dead * 0.75);
      }
      if (wind + lunge > 0 && L.front) _T.z += lunge * 0.2;
      _T.x += stun * Math.sin(t * 5 + n) * 0.02;
      _M.subVectors(R.rest[i2], P3);
      _Q.setFromEuler(_E.set(bend, 0, 0));
      _M.applyQuaternion(_Q).add(_T);
      R.ik(i0, i1, i2, _M, lie > 0.5 && L.front && dead < 0.5 ? DOWN : undefined);
      R.setQ(i2, _Q);
      R.P[i3].copy(_T);
      _Q.setFromEuler(_E.set(up * 0.7 * mv + (L.front ? 0 : lift * 2), 0, 0));
      R.setQ(i3, _Q);
    });
  }
}

export const WOLF: Species = { id: 'lobo', sculpt: wolfSculpt, cells: [0.026, 0.039, 0.066], fine: [[2, 0.6, 0.94, 1.8], [1, 0.9, 1.15, 1.6], [1, 0, 0.09, 1.5]], skin: { kind: 'fur', scale: 2.6, furLen: 0.055 }, shells: [3, 5], dist: [9, 24], scale: 1.22 };
const WOLFC: QuadCfg = { walk: 0.17, run: 0.42, lift: 0.07, graze: 1.05, lieY: 0.27, headRun: 0.38, tailUp: 1 };
export const wolf = (tier: Tier, look?: string): Quad => new Quad(WOLF, tier, WOLFC, look);

export const DEER: Species = { id: 'cervo', sculpt: deerSculpt, cells: [0.024, 0.038, 0.067], fine: [[2, 0.62, 0.86, 1.7], [1, 1.28, 1.42, 1.4], [1, 0, 0.5, 1.2]], skin: { kind: 'fur', scale: 3, furLen: 0.022 }, shells: [3, 5], dist: [9, 24], scale: 1.12 };
const DEERC: QuadCfg = { walk: 0.19, run: 0.52, lift: 0.09, graze: 1.75, lieY: 0.3, headRun: 0.12, tailUp: 1.9 };
export const deer = (tier: Tier, look?: string): Quad => new Quad(DEER, tier, DEERC, look);

export const RABBIT: Species = { id: 'coelho', sculpt: rabbitSculpt, cells: [0.0108, 0.0158, 0.026], fine: [[2, 0.1, 0.26, 1.5], [1, 0.2, 0.46, 1.55]], skin: { kind: 'fur', scale: 5, furLen: 0.016 }, shells: [3, 5], dist: [6, 15], scale: 1.5 };
const RABBITC: QuadCfg = { walk: 0.09, run: 0.24, lift: 0.03, hop: true, graze: 0.5, lieY: 0.13, headRun: 0.1, tailUp: 0.6 };
export const rabbit = (tier: Tier, look?: string): Quad => new Quad(RABBIT, tier, RABBITC, look);
