/* ============================================================
 *  NOITE — CRIATURAS: pele contínua com ossos (src/3d/creature), finas, altas, quietas demais.
 *  Nenhuma tem ferida, sangue, arma ou dente: o medo vem da forma e do jeito de se mexer.
 *    comprido  — só anda quando NÃO está sendo olhado          → olhe para ele
 *    espreita  — pescoço que entra pela porta                  → feche a porta
 *    escuta    — sem olhos, quatro braços, mãos em concha      → fique parado
 *    mariposa  — asas de pano, vai atrás de luz                → apague a lanterna
 * ============================================================ */
import * as THREE from 'three';
import { Rig, Spring, clamp, smooth } from '../../../3d/creature/rig';
import { Sculpt, type V3 } from '../../../3d/creature/sculpt';
import { dynMat, type DynU } from './mat';

export type Kind = 'comprido' | 'espreita' | 'escuta' | 'mariposa';
export const KINDS: Kind[] = ['comprido', 'espreita', 'escuta', 'mariposa'];
const BONE = '#978d7a',
  DARK = '#121418',
  DEEP = '#0b0c10';

const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** mão comprida: palma estreita, quatro dedos de três partes e polegar; dedos presos em 2 ossos */
function mao(s: Sculpt, wr: string, f1: string, f2: string, w: V3, d: V3, side: V3, q: number, len: number, col: string): void {
  const o = { col, rough: 0.62, k: 0.016 };
  const P = (a: number, b: number, c = 0): V3 => [w[0] + d[0] * a + side[0] * b, w[1] + d[1] * a + side[1] * b, w[2] + d[2] * a + side[2] * b + c];
  s.cap(wr, w, P(0.1, 0), 0.026, 0.034, { ...o, flat: [[q, 0, 0], 0.6] });
  for (let i = 0; i < 4; i++) {
    const b = (i - 1.5) * 0.021,
      l = len * [0.86, 1, 0.96, 0.78][i];
    const a0 = P(0.115, b),
      a1 = P(0.115 + l * 0.42, b * 1.25, 0.004),
      a2 = P(0.115 + l * 0.76, b * 1.4, 0.004),
      a3 = P(0.115 + l, b * 1.45, 0);
    s.cap(f1, a0, a1, 0.0125, 0.0105, { ...o, k: 0.007 }).ell(f1, a1, [0.0135, 0.0135, 0.0135], { ...o, k: 0.006 });
    s.cap(f2, a1, a2, 0.0105, 0.009, { ...o, k: 0.006 }).cap(f2, a2, a3, 0.009, 0.0052, { ...o, k: 0.005, col: '#6f675a' });
  }
  const t0 = P(0.03, 0.03),
    t1 = P(0.1, 0.075, 0.012),
    t2 = P(0.1 + len * 0.4, 0.085, 0.016);
  s.cap(wr, t0, t1, 0.013, 0.0115, { ...o, k: 0.012 }).cap(f1, t1, t2, 0.0105, 0.006, { ...o, k: 0.006 });
}
/** cabeça de ovo comprido, rosto murcho: órbitas caídas e fundas com um pontinho de luz, boca pequena entreaberta */
function cabeca(s: Sculpt, c: V3, o: { h?: number; eyes?: boolean; mouth?: number; col?: string } = {}): void {
  const h = o.h ?? 0.19,
    col = o.col ?? BONE;
  const R = { col, rough: 0.5 };
  s.ell('head', [c[0], c[1] + h * 0.18, c[2] - 0.016], [0.086, h * 0.98, 0.108], { ...R, k: 0.05 });
  s.ell('jaw', [c[0], c[1] - h * 0.62, c[2] + 0.02], [0.044, h * 0.56, 0.058], { ...R, k: 0.06 });
  s.both((q) => {
    // maçã alta e bochecha funda
    s.ell('head', [q * 0.052, c[1] - h * 0.24, c[2] + 0.056], [0.024, 0.02, 0.026], { ...R, k: 0.03 });
    s.ell('head', [q * 0.064, c[1] - h * 0.55, c[2] + 0.052], [0.024, h * 0.26, 0.03], { cut: true, col: '#5b5345', k: 0.035 });
    // arcada caída para fora
    s.cap('head', [q * 0.01, c[1] + h * 0.4, c[2] + 0.09], [q * 0.07, c[1] + h * 0.2, c[2] + 0.06], 0.013, 0.01, { ...R, k: 0.026 });
    s.ell('head', [q * 0.0075, c[1] - h * 0.3, c[2] + 0.106], [0.0035, 0.01, 0.01], { cut: true, col: '#1d1914', k: 0.004 });
  });
  s.cap('head', [0, c[1] + h * 0.24, c[2] + 0.088], [0, c[1] - h * 0.26, c[2] + 0.094], 0.0095, 0.0105, { ...R, k: 0.03 });
  if (o.eyes !== false)
    s.both((q) => {
      const e: V3 = [q * 0.043, c[1] + h * 0.05, c[2] + 0.078];
      s.ell('head', [e[0], e[1], e[2] + 0.014], [0.0255, 0.044, 0.05], { cut: true, col: '#050506', k: 0.012, rough: 0.95, rot: [0, 0, q * 0.32] });
      s.eye('head', [e[0], e[1] - 0.004, e[2] - 0.022], 0.0052, [0, 0, 1], '#ffffff', 1);
    });
  const m = o.mouth ?? 0.052;
  s.ell('jaw', [0, c[1] - h * 0.74, c[2] + 0.085], [m * 0.36, m * 0.72, 0.045], { cut: true, col: '#050405', k: 0.012, rough: 0.9 });
}
const _bk = new THREE.Color('#0a0908');
/** `y1`: onde a roupa/pele escura vira pálida; `c` = centro do rosto (escorridos e sombra nas órbitas) */
const enrugar = (s: Sculpt, y1: number, f: V3, h = 0.19) => {
  const dk = new THREE.Color(DEEP);
  s.paint = (p, n, c) => {
    const v = Math.sin(p.x * 61 + Math.sin(p.y * 9) * 2.2 + p.z * 43) * 0.5 + 0.5;
    if (p.y < y1) c.lerp(dk, 0.25 + v * 0.35);
    else {
      c.multiplyScalar(0.92 - smooth(0.2, 1, -n.y) * 0.4 - v * 0.12);
      const ax = Math.abs(p.x);
      const y = (p.y - f[1]) / h;
      if (p.z > f[2]) {
        const d = Math.hypot((ax - 0.043) / 0.042, (y - 0.05) / 0.4);
        c.lerp(_bk, (1 - smooth(0.6, 1.25, d)) * 0.8);
        // escorrido das órbitas até o queixo
        const w = Math.abs(ax - 0.046 - Math.sin(p.y * 60) * 0.004);
        c.lerp(_bk, (1 - smooth(0.004, 0.016, w)) * smooth(-1.4, 0, y) * (y < 0.05 ? 0.6 : 0));
      }
      c.lerp(_bk, smooth(0.55, 1.15, y) * 0.35);
    }
  };
};

function comprido(): Sculpt {
  const s = new Sculpt();
  s.flow = [0, -1, 0];
  s.bone('root', null, 0, 0, 0).bone('hips', 'root', 0, 1.2, 0).bone('spine', 'hips', 0, 1.42, -0.005).bone('chest', 'spine', 0, 1.68, -0.01).bone('neck', 'chest', 0, 1.97, -0.005).bone('neck2', 'neck', 0, 2.1, 0.012).bone('head', 'neck2', 0, 2.22, 0.02).bone('jaw', 'head', 0, 2.18, 0.05);
  s.both((q, n) => {
    s.bone('au' + n, 'chest', q * 0.165, 1.9, -0.01).bone('al' + n, 'au' + n, q * 0.275, 1.4, -0.03).bone('ah' + n, 'al' + n, q * 0.34, 0.87, 0.015).bone('f1' + n, 'ah' + n, q * 0.35, 0.755, 0.02).bone('f2' + n, 'f1' + n, q * 0.355, 0.645, 0.022);
    s.bone('lu' + n, 'hips', q * 0.085, 1.17, 0).bone('ll' + n, 'lu' + n, q * 0.1, 0.62, 0.03).bone('lf' + n, 'll' + n, q * 0.105, 0.075, -0.02).bone('lt' + n, 'lf' + n, q * 0.112, 0.03, 0.11);
  });
  s.def = { col: DARK, rough: 0.82 };
  // tronco estreito com costelas que se adivinham, cintura fina, ombros caídos
  s.ell('hips', [0, 1.18, -0.005], [0.115, 0.1, 0.082], { k: 0.06 });
  s.cap('spine', [0, 1.24, -0.005], [0, 1.5, -0.005], 0.07, 0.076, { k: 0.06, flat: [[0, 0, 1], 0.86] });
  s.ell('chest', [0, 1.72, -0.008], [0.125, 0.2, 0.092], { k: 0.07 });
  for (let i = 0; i < 5; i++) s.both((q) => s.cap('chest', [q * 0.02, 1.6 + i * 0.05, 0.078 - i * 0.004], [q * 0.105, 1.575 + i * 0.05, 0.028], 0.008, 0.008, { k: 0.014 }));
  s.cap('chest', [-0.15, 1.89, -0.012], [0.15, 1.89, -0.012], 0.046, 0.046, { k: 0.07 });
  for (let i = 0; i < 6; i++) s.ell('spine', [0, 1.32 + i * 0.085, -0.083 - (i > 2 ? 0.008 : 0)], [0.013, 0.02, 0.016], { k: 0.014 });
  s.cap('neck', [0, 1.9, -0.012], [0, 2.1, 0.01], 0.045, 0.034, { k: 0.05, col: '#4a453b' }).cap('neck2', [0, 2.08, 0.008], [0, 2.22, 0.012], 0.034, 0.038, { k: 0.03, col: BONE });
  s.both((q) => s.cap('neck', [q * 0.05, 1.93, 0.045], [q * 0.018, 2.16, 0.045], 0.009, 0.007, { k: 0.018, col: BONE }));
  cabeca(s, [0, 2.31, 0.03]);
  s.both((q, n) => {
    const j = (b: string) => s.at(b + n);
    s.cap('au' + n, j('au'), mix(j('au'), j('al'), 0.96), 0.043, 0.028, { k: 0.035 }).ell('al' + n, j('al'), [0.033, 0.04, 0.034], { k: 0.02 });
    s.cap('al' + n, j('al'), mix(j('al'), j('ah'), 0.62), 0.03, 0.026, { k: 0.02 }).cap('al' + n, mix(j('al'), j('ah'), 0.55), j('ah'), 0.025, 0.02, { k: 0.02, col: '#5e584c' });
    mao(s, 'ah' + n, 'f1' + n, 'f2' + n, j('ah'), [q * 0.06, -1, 0.02], [0, 0, 1], q, 0.27, BONE);
    s.cap('lu' + n, j('lu'), j('ll'), 0.062, 0.038, { k: 0.04 }).ell('ll' + n, [j('ll')[0], j('ll')[1], j('ll')[2] + 0.012], [0.04, 0.05, 0.04], { k: 0.025 });
    s.cap('ll' + n, j('ll'), mix(j('ll'), j('lf'), 0.45), 0.036, 0.037, { k: 0.03 }).cap('ll' + n, mix(j('ll'), j('lf'), 0.4), j('lf'), 0.034, 0.024, { k: 0.03 });
    s.cap('lf' + n, [q * 0.105, 0.06, -0.045], [q * 0.112, 0.03, 0.1], 0.03, 0.024, { k: 0.02, col: DEEP }).cap('lt' + n, [q * 0.112, 0.028, 0.1], [q * 0.118, 0.02, 0.21], 0.024, 0.014, { k: 0.02, col: DEEP });
  });
  enrugar(s, 1.98, [0, 2.31, 0.03]);
  return s;
}
/** a que se ajoelha e escuta: sem olhos, orelhas de mãos */
function escuta(): Sculpt {
  const s = new Sculpt();
  s.flow = [0, -1, 0];
  s.bone('root', null, 0, 0, 0).bone('hips', 'root', 0, 0.62, -0.12).bone('spine', 'hips', 0, 0.86, -0.1).bone('chest', 'spine', 0, 1.12, 0).bone('neck', 'chest', 0, 1.36, 0.1).bone('neck2', 'neck', 0, 1.44, 0.17).bone('head', 'neck2', 0, 1.52, 0.24).bone('jaw', 'head', 0, 1.48, 0.28);
  s.both((q, n) => {
    s.bone('au' + n, 'chest', q * 0.16, 1.28, 0.05).bone('al' + n, 'au' + n, q * 0.42, 0.84, 0.16).bone('ah' + n, 'al' + n, q * 0.46, 0.26, 0.4).bone('f1' + n, 'ah' + n, q * 0.47, 0.15, 0.44).bone('f2' + n, 'f1' + n, q * 0.475, 0.06, 0.49);
    s.bone('bu' + n, 'chest', q * 0.14, 1.2, -0.02).bone('bl' + n, 'bu' + n, q * 0.52, 1.28, 0.0).bone('bh' + n, 'bl' + n, q * 0.36, 1.56, 0.2).bone('g1' + n, 'bh' + n, q * 0.3, 1.66, 0.225).bone('g2' + n, 'g1' + n, q * 0.255, 1.75, 0.25);
    s.bone('lu' + n, 'hips', q * 0.09, 0.6, -0.12).bone('ll' + n, 'lu' + n, q * 0.24, 0.5, 0.32).bone('lf' + n, 'll' + n, q * 0.2, 0.07, -0.02).bone('lt' + n, 'lf' + n, q * 0.21, 0.03, 0.1);
  });
  s.def = { col: '#1d1d20', rough: 0.8 };
  s.ell('hips', [0, 0.62, -0.12], [0.11, 0.1, 0.095], { k: 0.06 });
  s.cap('spine', [0, 0.66, -0.13], [0, 1.0, -0.06], 0.068, 0.075, { k: 0.06 });
  s.ell('chest', [0, 1.16, 0.015], [0.13, 0.17, 0.1], { k: 0.07, rot: [0.45, 0, 0] });
  for (let i = 0; i < 7; i++) s.ell(i < 4 ? 'spine' : 'chest', [0, 0.72 + i * 0.095, -0.2 + i * 0.024 - Math.sin(i * 0.5) * 0.02], [0.014, 0.026, 0.026], { k: 0.014 });
  s.cap('neck', [0, 1.3, 0.06], [0, 1.46, 0.18], 0.042, 0.034, { k: 0.05, col: '#8a806f' }).cap('neck2', [0, 1.45, 0.17], [0, 1.54, 0.22], 0.035, 0.038, { k: 0.03, col: BONE });
  cabeca(s, [0, 1.6, 0.25], { h: 0.16, eyes: false, mouth: 0.036 });
  // onde seriam os olhos: pele lisa afundada
  s.both((q) => s.ell('head', [q * 0.04, 1.615, 0.36], [0.026, 0.018, 0.018], { cut: true, col: '#a3987f', k: 0.03 }));
  s.both((q, n) => {
    const j = (b: string) => s.at(b + n);
    s.cap('au' + n, j('au'), j('al'), 0.042, 0.029, { k: 0.035 }).cap('al' + n, j('al'), j('ah'), 0.03, 0.02, { k: 0.02, col: '#6b6557' });
    mao(s, 'ah' + n, 'f1' + n, 'f2' + n, j('ah'), [q * 0.05, -0.75, 0.42], [q, 0, 0], q, 0.2, BONE);
    s.cap('bu' + n, j('bu'), j('bl'), 0.036, 0.026, { k: 0.03 }).cap('bl' + n, j('bl'), j('bh'), 0.027, 0.019, { k: 0.02, col: '#6b6557' });
    mao(s, 'bh' + n, 'g1' + n, 'g2' + n, j('bh'), [-q * 0.42, 0.86, 0.2], [0, -0.2, 1], q, 0.19, BONE);
    s.cap('lu' + n, j('lu'), j('ll'), 0.062, 0.042, { k: 0.04 }).cap('ll' + n, j('ll'), j('lf'), 0.042, 0.025, { k: 0.03 });
    s.cap('lf' + n, [q * 0.2, 0.06, -0.05], [q * 0.21, 0.025, 0.12], 0.028, 0.018, { k: 0.02, col: DEEP });
  });
  enrugar(s, 1.36, [0, 1.6, 0.25], 0.16);
  return s;
}
/** pescoço comprido e dedos que abraçam o batente */
function espreita(): Sculpt {
  const s = new Sculpt();
  const NK = 7;
  s.flow = [0, -1, 0];
  s.bone('root', null, 0, 0, 0).bone('hips', 'root', 0, 1.0, 0).bone('spine', 'hips', 0, 1.2, 0).bone('chest', 'spine', 0, 1.42, 0);
  for (let i = 0; i < NK; i++) s.bone('n' + i, i ? 'n' + (i - 1) : 'chest', 0, 1.62 + i * 0.13, 0.0);
  s.bone('head', 'n' + (NK - 1), 0, 2.53, 0.01).bone('jaw', 'head', 0, 2.49, 0.04);
  s.both((q, n) => {
    s.bone('au' + n, 'chest', q * 0.15, 1.56, 0).bone('al' + n, 'au' + n, q * 0.3, 1.1, -0.03).bone('ah' + n, 'al' + n, q * 0.36, 0.62, 0.02).bone('f1' + n, 'ah' + n, q * 0.37, 0.5, 0.02).bone('f2' + n, 'f1' + n, q * 0.375, 0.36, 0.022);
    s.bone('lu' + n, 'hips', q * 0.08, 0.98, 0).bone('ll' + n, 'lu' + n, q * 0.095, 0.52, 0.03).bone('lf' + n, 'll' + n, q * 0.1, 0.07, -0.02).bone('lt' + n, 'lf' + n, q * 0.105, 0.03, 0.1);
  });
  s.def = { col: '#17130f', rough: 0.85 };
  s.ell('hips', [0, 0.99, 0], [0.1, 0.09, 0.075], { k: 0.06 }).cap('spine', [0, 1.03, 0], [0, 1.28, 0], 0.062, 0.07, { k: 0.05 }).ell('chest', [0, 1.45, 0], [0.12, 0.16, 0.085], { k: 0.07 });
  for (let i = 0; i < NK; i++) {
    const y = 1.62 + i * 0.13;
    s.cap('n' + i, [0, y - 0.03, 0], [0, y + 0.13, 0], 0.041 - i * 0.0012, 0.04 - i * 0.0012, { k: 0.025, col: i < 2 ? '#6d6252' : BONE });
    s.ell('n' + i, [0, y + 0.05, 0.002], [0.046 - i * 0.001, 0.012, 0.047 - i * 0.001], { k: 0.014, col: '#7d7463' });
  }
  cabeca(s, [0, 2.62, 0.02], { h: 0.2, mouth: 0.062 });
  s.both((q, n) => {
    const j = (b: string) => s.at(b + n);
    s.cap('au' + n, j('au'), j('al'), 0.038, 0.026, { k: 0.035 }).cap('al' + n, j('al'), j('ah'), 0.028, 0.019, { k: 0.02, col: '#6d6252' });
    mao(s, 'ah' + n, 'f1' + n, 'f2' + n, j('ah'), [q * 0.06, -1, 0.02], [0, 0, 1], q, 0.34, BONE);
    s.cap('lu' + n, j('lu'), j('ll'), 0.055, 0.036, { k: 0.04 }).cap('ll' + n, j('ll'), j('lf'), 0.036, 0.022, { k: 0.03 }).cap('lf' + n, [q * 0.1, 0.055, -0.04], [q * 0.105, 0.022, 0.15], 0.027, 0.014, { k: 0.02, col: DEEP });
  });
  enrugar(s, 1.6, [0, 2.62, 0.02], 0.2);
  return s;
}
/** asas de pano fechadas em capa, antenas de pena e dois olhos grandes que refletem a lanterna */
function mariposa(): Sculpt {
  const s = new Sculpt();
  const F = '#5b4e3e';
  s.flow = [0, -1, 0];
  s.bone('root', null, 0, 0, 0).bone('hips', 'root', 0, 1.0, 0).bone('spine', 'hips', 0, 1.2, 0).bone('chest', 'spine', 0, 1.45, 0).bone('neck', 'chest', 0, 1.72, 0).bone('neck2', 'neck', 0, 1.78, 0.01).bone('head', 'neck2', 0, 1.86, 0.02).bone('jaw', 'head', 0, 1.82, 0.05);
  s.both((q, n) => {
    s.bone('w1' + n, 'chest', q * 0.13, 1.6, -0.05).bone('w2' + n, 'w1' + n, q * 0.5, 1.72, -0.08).bone('w3' + n, 'w2' + n, q * 0.95, 1.66, -0.1);
    s.bone('v1' + n, 'w1' + n, q * 0.32, 1.05, -0.07).bone('v2' + n, 'v1' + n, q * 0.42, 0.55, -0.07);
    s.bone('an' + n, 'head', q * 0.035, 2.0, 0.06).bone('am' + n, 'an' + n, q * 0.14, 2.2, 0.08);
    s.bone('au' + n, 'chest', q * 0.13, 1.58, 0.05).bone('al' + n, 'au' + n, q * 0.2, 1.3, 0.12).bone('ah' + n, 'al' + n, q * 0.12, 1.1, 0.26).bone('f1' + n, 'ah' + n, q * 0.1, 1.03, 0.33).bone('f2' + n, 'f1' + n, q * 0.09, 0.98, 0.4);
    s.bone('lu' + n, 'hips', q * 0.075, 0.98, 0).bone('ll' + n, 'lu' + n, q * 0.09, 0.5, 0.03).bone('lf' + n, 'll' + n, q * 0.095, 0.07, -0.02).bone('lt' + n, 'lf' + n, q * 0.1, 0.03, 0.1);
  });
  s.def = { col: F, rough: 0.95 };
  s.ell('hips', [0, 0.9, -0.03], [0.1, 0.26, 0.09], { k: 0.07 }).cap('spine', [0, 1.05, 0], [0, 1.3, 0], 0.07, 0.09, { k: 0.06 }).ell('chest', [0, 1.5, 0], [0.15, 0.18, 0.12], { k: 0.07 });
  // gola de penugem
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    s.cap('chest', [Math.sin(a) * 0.075, 1.7, Math.cos(a) * 0.07], [Math.sin(a) * 0.155, 1.61 - (i % 2) * 0.03, Math.cos(a) * 0.135], 0.032, 0.012, { k: 0.02, col: '#8a7d66' });
  }
  s.ell('head', [0, 1.88, 0.02], [0.098, 0.115, 0.1], { k: 0.04, col: '#574c3d' });
  s.both((q, n) => {
    s.ell('head', [q * 0.062, 1.9, 0.075], [0.046, 0.056, 0.036], { cut: true, col: DEEP, k: 0.014 });
    s.eye('head', [q * 0.058, 1.9, 0.064], 0.042, [q * 0.4, 0, 1], '#050303', 1);
    s.cap('an' + n, [q * 0.035, 1.97, 0.06], [q * 0.14, 2.2, 0.08], 0.008, 0.006, { k: 0.01, col: '#5f5240' }).cap('am' + n, [q * 0.14, 2.2, 0.08], [q * 0.3, 2.36, 0.05], 0.006, 0.003, { k: 0.006, col: '#5f5240' });
    for (let i = 0; i < 9; i++) {
      const t = i / 9;
      const b: V3 = t < 0.45 ? mix([q * 0.05, 2.0, 0.06], [q * 0.14, 2.2, 0.08], t / 0.45) : mix([q * 0.14, 2.2, 0.08], [q * 0.3, 2.36, 0.05], (t - 0.45) / 0.55);
      const l = 0.075 * Math.sin(0.5 + t * 2.4);
      for (const g of [-1, 1]) s.cap((t < 0.45 ? 'an' : 'am') + n, b, [b[0] + g * l * 0.75 * q, b[1] - g * l * 0.55 + 0.02, b[2]], 0.0042, 0.0022, { k: 0.003, col: '#8a7a60' });
    }
    // asas: três nervuras com pano entre elas
    const wing = (bone: string, a: V3, b: V3, r: number, r2: number) => s.cap(bone + n, a, b, r, r2, { k: 0.05, flat: [[0, 0.05, 1], 0.14], col: F });
    wing('w1', [q * 0.12, 1.56, -0.06], [q * 0.5, 1.66, -0.09], 0.1, 0.16);
    wing('w2', [q * 0.46, 1.62, -0.09], [q * 0.92, 1.58, -0.11], 0.18, 0.2);
    wing('w3', [q * 0.86, 1.58, -0.11], [q * 1.12, 1.44, -0.11], 0.2, 0.1);
    wing('w2', [q * 0.5, 1.45, -0.09], [q * 0.8, 1.22, -0.1], 0.2, 0.16);
    wing('v1', [q * 0.2, 1.35, -0.07], [q * 0.4, 0.95, -0.08], 0.17, 0.2);
    wing('v1', [q * 0.42, 1.2, -0.08], [q * 0.6, 0.95, -0.09], 0.19, 0.15);
    wing('v2', [q * 0.36, 0.95, -0.08], [q * 0.44, 0.45, -0.08], 0.18, 0.09);
    s.cap('w2' + n, [q * 0.48, 1.75, -0.08], [q * 1.05, 1.68, -0.1], 0.013, 0.008, { k: 0.014, col: '#5c4d3a' });
    const j = (b: string) => s.at(b + n);
    s.cap('au' + n, j('au'), j('al'), 0.026, 0.02, { k: 0.03, col: '#5f5240' }).cap('al' + n, j('al'), j('ah'), 0.02, 0.014, { k: 0.02, col: '#5f5240' });
    for (let i = -1; i <= 1; i++) s.cap('f1' + n, [j('ah')[0] + i * 0.012, j('ah')[1], j('ah')[2]], [j('f2')[0] + i * 0.03, j('f2')[1], j('f2')[2]], 0.009, 0.004, { k: 0.006, col: '#2c241b' });
    s.cap('lu' + n, j('lu'), j('ll'), 0.045, 0.028, { k: 0.04 }).cap('ll' + n, j('ll'), j('lf'), 0.028, 0.017, { k: 0.03, col: '#5f5240' }).cap('lf' + n, [q * 0.095, 0.05, -0.04], [q * 0.1, 0.018, 0.14], 0.02, 0.008, { k: 0.02, col: '#2c241b' });
  });
  const ring = new THREE.Color('#2a1d14'),
    pale = new THREE.Color('#b08d55'),
    edge = new THREE.Color('#1c1611');
  s.paint = (p, n, c) => {
    const ax = Math.abs(p.x);
    if (p.z < -0.02 && ax > 0.16) {
      // olho desenhado na asa: aro claro, miolo escuro
      const d = Math.hypot(ax - 0.78, (p.y - 1.48) * 1.1);
      c.lerp(pale, smooth(0.15, 0.13, d) * 0.9);
      c.lerp(ring, smooth(0.105, 0.09, d));
      c.lerp(pale, smooth(0.03, 0.02, d));
      const v = Math.abs(Math.sin(Math.atan2(p.y - 1.6, ax) * 13));
      c.lerp(edge, (1 - smooth(0.02, 0.12, v)) * 0.6);
      c.multiplyScalar(0.8 + 0.25 * Math.sin(ax * 40 + p.y * 23));
      c.lerp(edge, smooth(1.0, 1.22, ax) * 0.8);
    }
    void n;
  };
  return s;
}

interface Kit {
  s: Sculpt;
  g: THREE.BufferGeometry;
  h: number;
}
const kits = new Map<string, Kit>();
const MK: Record<Kind, [() => Sculpt, number, [number, number]]> = { comprido: [comprido, 2.5, [2.1, 2.55]], espreita: [espreita, 2.85, [2.4, 2.9]], escuta: [escuta, 1.8, [1.38, 1.85]], mariposa: [mariposa, 2.4, [1.72, 2.05]] };
/** esculpe (uma vez; ~0,2–0,6 s) — chame no carregamento */
export function assar(k: Kind, tier: number): Kit {
  const id = k + (tier < 1 ? 0 : 1);
  let q = kits.get(id);
  if (!q) {
    const s = MK[k][0]();
    const g = s.build({ cell: tier < 1 ? 0.03 : 0.02, fine: [[1, MK[k][2][0], MK[k][2][1], 2.4], [0, -0.13, 0.13, 1.6]], far: tier < 1 });
    kits.set(id, (q = { s, g, h: MK[k][1] }));
  }
  return q;
}
export function disposeKits(): void {
  for (const k of kits.values()) k.g.dispose();
  kits.clear();
}

export type Pose = 'pe' | 'torto' | 'alcanca' | 'corre' | 'espia' | 'cobre' | 'escuta' | 'bote' | 'asas';
/** corpo com ossos: cada quadro escolhe uma pose-alvo e o esqueleto vai até lá */
export class Vulto {
  readonly root = new THREE.Group();
  readonly rig: Rig;
  readonly u: DynU;
  readonly mat: THREE.ShaderMaterial;
  readonly h: number;
  pose: Pose = 'pe';
  /** muda a cada vez que ninguém olha: outra inclinação, outra mão */
  seed = 0;
  /** passo (rad) e velocidade 0..1 */
  ph = 0;
  v = 0;
  /** cabeça mira este ponto (mundo) */
  look = new THREE.Vector3();
  lookK = 1;
  /** 0..1: quanto estica o pescoço (espreita) / abre as asas (mariposa) */
  ext = 0;
  private cur = new Map<string, [number, number, number]>();
  private ty = new Spring(0, 40, 9);
  private tx = new Spring(0, 40, 9);
  private t = Math.random() * 9;
  constructor(
    readonly kind: Kind,
    tier: number,
  ) {
    const k = assar(kind, tier);
    this.h = k.h;
    this.rig = new Rig(k.s);
    const m = dynMat(true);
    this.mat = m;
    this.u = m.u;
    const mesh = new THREE.SkinnedMesh(k.g, m);
    mesh.add(this.rig.bones[0]);
    mesh.bind(this.rig.skeleton, new THREE.Matrix4());
    mesh.frustumCulled = false;
    this.root.add(mesh);
    (m.uniforms.uEye.value as THREE.Vector3).set(...((kind === 'mariposa' ? [0.5, 0.16, 0.05] : [1.5, 1.4, 1.1]) as V3));
  }
  /** um quadro; `snap` = já na pose (quando ninguém está vendo) */
  update(dt: number, snap = false): void {
    const r = this.rig,
      p = this.pose;
    this.t += dt;
    const T = new Map<string, [number, number, number]>();
    const set = (n: string, x: number, y = 0, z = 0) => T.set(n, [x, y, z]);
    const S = (i: number) => {
      const v = Math.sin((this.seed + 1) * 12.9898 + i * 78.233) * 43758.5453;
      return (v - Math.floor(v)) * 2 - 1;
    };
    const w = Math.sin(this.ph),
      c = Math.cos(this.ph);
    const br = Math.sin(this.t * 1.1) * 0.012;
    let hy = 0,
      hz = 0;
    const L = (n: string) => (n === 'L' ? 1 : -1);
    set('chest', 0.05 + br, 0, 0);
    if (this.kind === 'escuta') {
      for (const n of ['L', 'R']) {
        const q = L(n);
        const k = this.v * Math.sin(this.ph + (q > 0 ? 0 : Math.PI));
        set('au' + n, -k * 0.5, 0, 0);
        set('al' + n, Math.max(0, k) * -0.5);
        set('lu' + n, k * 0.35);
        set('bh' + n, 0, Math.sin(this.t * 0.8 + q) * 0.05, q * Math.sin(this.t * 0.63) * 0.09);
        set('g2' + n, 0, 0, q * (0.12 + Math.max(0, Math.sin(this.t * 2.1 + q)) * 0.25));
        if (p === 'bote') (set('au' + n, -1.5, 0, q * 0.2), set('al' + n, -0.5), set('bu' + n, -0.6, -q * 0.7, 0), set('bl' + n, 0, -q * 0.5, -q * 0.7));
        if (p === 'cobre') (set('bu' + n, 0.2, 0, -q * 0.35), set('bl' + n, 0, 0, q * 0.5), set('chest', 0.5));
      }
      set('head', Math.sin(this.t * 0.7) * 0.05, Math.sin(this.t * 0.5) * 0.5 * (1 - this.v * 0.5), Math.sin(this.t * 0.9) * 0.24);
      hy = this.v * Math.abs(w) * 0.03;
    } else {
      const mov = p === 'corre' ? 1 : 0;
      for (const n of ['L', 'R']) {
        const q = L(n);
        const k = q > 0 ? w : -w;
        // pernas
        set('lu' + n, mov ? -k * 0.62 : -0.03 + S(q + 3) * 0.03, 0, q * 0.02);
        set('ll' + n, mov ? Math.max(0, q > 0 ? -c : c) * 0.95 + 0.08 : 0.06);
        set('lf' + n, mov ? k * 0.25 : -0.03);
        // braços pendurados, um pouco para a frente
        set('au' + n, mov ? k * 0.5 - 0.15 : -0.06 + S(q + 7) * 0.06, 0, -q * 0.1);
        set('al' + n, -0.12 - (mov ? Math.max(0, k) * 0.5 : 0));
        set('f1' + n, 0, 0, -q * 0.12);
        set('f2' + n, 0, 0, -q * (0.2 + Math.max(0, Math.sin(this.t * 1.7 + q * 2)) * 0.12));
        if (p === 'torto') (set('au' + n, q * S(1) > 0 ? -0.5 : 0.08, 0, q > 0 ? -0.1 : 0.1), set('al' + n, q * S(1) > 0 ? -1.25 : -0.1));
        if (p === 'alcanca') {
          const main = q * (S(2) >= 0 ? 1 : -1) > 0;
          set('au' + n, main ? -1.42 : -0.75, 0, q * (main ? -0.12 : 0.12));
          set('al' + n, main ? -0.22 : -0.85);
          set('ah' + n, main ? 0.35 : 0.2);
          set('f1' + n, main ? -0.35 : 0, 0, -q * 0.1);
        }
        if (p === 'bote') (set('au' + n, -1.75, q * 0.1, q * 0.28), set('al' + n, -0.55), set('ah' + n, 0.5), set('f1' + n, 0.35), set('f2' + n, 0.5));
        if (p === 'cobre') (set('au' + n, -1.15, 0, q * 0.1), set('al' + n, -2.1, -q * 0.35, 0), set('ah' + n, 0.2));
        if (p === 'espia' && q > 0) (set('au' + n, 0.1), set('al' + n, -0.2), set('lu' + n, -0.75), set('ll' + n, 1.35), set('lf' + n, -0.6));
        else if (p === 'espia') (set('au' + n, -1.2, 0, q * 0.25), set('al' + n, -1.3), set('f1' + n, 0.8), set('f2' + n, 0.9), set('lu' + n, -0.75), set('ll' + n, 1.35), set('lf' + n, -0.6));
        if (this.kind === 'mariposa') {
          const e = clamp(this.ext),
            fl = Math.sin(this.t * (2 + this.v * 16)) * (0.04 + this.v * 0.35);
          set('w1' + n, 0, q * (1.15 - e * 1.0) + q * fl, -q * (0.55 - e * 0.65));
          set('w2' + n, 0, q * (0.55 - e * 0.5), -q * (0.75 - e * 0.75));
          set('w3' + n, 0, q * (0.35 - e * 0.35), -q * (0.6 - e * 0.55));
          set('v1' + n, 0, q * (0.1 - e * 0.1), q * e * 0.35);
          set('an' + n, Math.sin(this.t * 1.9 + q) * 0.1, 0, -q * 0.12 + Math.sin(this.t * 1.3) * 0.05);
          set('au' + n, -0.1 + Math.sin(this.t * 3 + q) * 0.05);
          set('al' + n, 0);
          set('lu' + n, 0.25);
          set('ll' + n, 0.5);
        }
      }
      if (p === 'torto') (set('spine', 0.06, S(4) * 0.2, S(5) * 0.13), set('chest', 0.12, 0, S(6) * 0.12));
      if (p === 'alcanca') (set('spine', 0.18), set('chest', 0.22), (hz = 0.05));
      if (p === 'espia') (set('spine', 0.12 + this.ext * 0.3), (hy = -0.26));
      if (p === 'bote') (set('spine', 0.3), set('chest', 0.4), (hy = -0.1));
      if (p === 'cobre') (set('spine', -0.12), set('chest', 0.35), (hy = -0.05));
      if (mov) (set('spine', 0.22, w * 0.1, 0), set('chest', 0.18, -w * 0.16, w * 0.04), (hy = -0.07 + Math.abs(c) * 0.045));
      if (this.kind === 'mariposa') hy = 0.12 + Math.sin(this.t * 2.2) * 0.05;
      if (this.kind === 'espreita') {
        // pescoço em arco: sobe, dobra para o lado e entra pela porta
        const e = this.ext;
        for (let i = 0; i < 7; i++) set('n' + i, 0, 0, e * (i < 3 ? 0.36 : i < 5 ? 0.12 : -0.3) + Math.sin(this.t * 0.9 + i * 0.6) * 0.02);
      }
    }
    // cabeça procura o jogador
    const y = Math.atan2(this.look.x - this.root.position.x, this.look.z - this.root.position.z) - this.root.rotation.y;
    const yy = clamp(Math.atan2(Math.sin(y), Math.cos(y)), -1.2, 1.2);
    const dd = Math.hypot(this.look.x - this.root.position.x, this.look.z - this.root.position.z);
    const xx = clamp(Math.atan2(this.h * 0.93 - this.look.y, Math.max(0.6, dd)), -0.3, 0.75);
    const ky = snap ? ((this.ty.x = yy), yy) : this.ty.to(yy, dt),
      kx = snap ? ((this.tx.x = xx), xx) : this.tx.to(xx, dt);
    if (this.kind !== 'escuta') {
      const tl = p === 'torto' ? S(9) * 0.55 : p === 'alcanca' ? S(9) * 0.3 : p === 'espia' ? 0.45 : 0.06;
      const base = T.get('spine')?.[0] ?? 0,
        b2 = T.get('chest')?.[0] ?? 0;
      set('head', (kx - (base + b2) * 0.9) * this.lookK, ky * 0.65 * this.lookK, tl);
      if (r.has('neck')) set('neck', kx * 0.2, ky * 0.25 * this.lookK, 0);
    }
    const f = snap ? 1 : 1 - Math.exp(-dt * (p === 'bote' ? 13 : p === 'corre' ? 18 : 7));
    for (const [n, q] of T) {
      let k = this.cur.get(n);
      if (!k) this.cur.set(n, (k = [q[0], q[1], q[2]]));
      for (let i = 0; i < 3; i++) k[i] += (q[i] - k[i]) * f;
      if (r.has(n)) r.rot(n, k[0], k[1], k[2]);
    }
    const hb = r.b('hips');
    const i = r.i('hips');
    hb.position.y = r.rest[i].y + hy;
    hb.position.z = r.rest[i].z + hz;
  }
  headAt(out: THREE.Vector3): THREE.Vector3 {
    return this.rig.b('head').getWorldPosition(out);
  }
  dispose(): void {
    this.root.removeFromParent();
    this.mat.dispose();
    this.rig.skeleton.dispose();
  }
}
