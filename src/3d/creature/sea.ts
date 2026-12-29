/* ============================================================
 *  BICHOS DO MAR: tubarão (e o tigre, listrado), megalodonte e o polvo gigante (cabeça e tentáculo).
 *  Aqui só o corpo com ossos; quem nada, morde e agarra é o jogo, girando os ossos (`Puppet`).
 *  Tubarão: corrente 'b0'(focinho)…'bN'(rabo), 'jaw', 'pfL/R'. Tentáculo: 'b0'(raiz)…'b9'(ponta), reto
 *  para cima em repouso; ventosas do lado +z (giro +x deita com as ventosas para baixo).
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { Creature, smooth, type Species } from './rig';
import { Sculpt, type V3 } from './sculpt';

/** corpo com ossos movido de fora */
export class Puppet extends Creature {
  protected pose(): void {}
  /** ossos da corrente b0, b1… */
  chain(): THREE.Bone[] {
    const out: THREE.Bone[] = [];
    for (let i = 0; this.rig.has('b' + i); i++) out.push(this.rig.b('b' + i));
    return out;
  }
}

/** meia-altura do corpo do tubarão em t (0 focinho → 1 começo do rabo); comprimento 3,15 */
export const SHARK_Z0 = 1.6;
export const SHARK_LEN = 3.15;
const PROF: [number, number][] = [[0, 0.035], [0.035, 0.1], [0.08, 0.165], [0.14, 0.235], [0.21, 0.295], [0.3, 0.35], [0.4, 0.372], [0.5, 0.35], [0.6, 0.3], [0.7, 0.235], [0.8, 0.165], [0.9, 0.105], [1, 0.075]];
export function sharkGirth(t: number): number {
  for (let i = 1; i < PROF.length; i++)
    if (t <= PROF[i][0]) {
      const [a, ra] = PROF[i - 1];
      const [b, rb] = PROF[i];
      return ra + ((rb - ra) * (t - a)) / (b - a);
    }
  return 0.075;
}
/** eixo do corpo: o focinho é baixo, o lombo arqueia */
const axisY = (t: number): number => -0.035 + 0.05 * Math.sin(Math.min(1, t / 0.45) * Math.PI * 0.5);

function sharkSculpt(kind: 'comum' | 'tigre' | 'mega'): Sculpt {
  const s = new Sculpt();
  const mega = kind === 'mega';
  const NB = mega ? 9 : 8;
  const T = kind === 'tigre' ? '#6d766f' : mega ? '#4c5661' : '#5a6b80';
  const W = '#e4e7e6';
  const F = kind === 'tigre' ? '#59625c' : mega ? '#414a55' : '#4d5d71';
  const z = (t: number) => SHARK_Z0 - t * SHARK_LEN;
  if (mega) s.zoom = { c: [0, 0, SHARK_Z0], k: 11 / SHARK_LEN, d: [0, 0, -SHARK_Z0] };
  const near = (t: number) => 'b' + Math.max(0, Math.min(NB - 1, Math.round(t * (NB - 1))));
  for (let i = 0; i < NB; i++) s.bone('b' + i, i ? 'b' + (i - 1) : null, 0, 0, z(i / (NB - 1)));
  s.bone('jaw', 'b0', 0, -0.165, 0.74);
  s.both((q, n) => s.bone('pf' + n, 'b2', q * 0.27, -0.15, 0.55));
  s.flow = [0, 0, -1];
  s.def = { col: T, rough: 0.55 };
  // tronco: anéis de músculo seguindo o perfil
  const M = NB * 3 - 3;
  for (let i = 0; i < M; i++) {
    const a = i / M;
    const b = (i + 1) / M;
    s.cap(near((a + b) / 2), [0, axisY(a), z(a)], [0, axisY(b), z(b)], sharkGirth(a), sharkGirth(b), { k: 0.09, flat: [[1, 0, 0], 0.9] });
  }
  // focinho achatado e queixo; céu da boca escavado
  s.ell('b0', [0, -0.03, 1.36], [0.155, 0.095, 0.25], { k: 0.09 });
  s.ell('b1', [0, -0.13, 0.95], [0.215, 0.12, 0.3], { k: 0.08, col: W });
  s.ell('b1', [0, -0.232, 1.0], [0.2, 0.05, 0.27], { cut: true, col: '#6e2430', rough: 0.3, k: 0.03 });
  s.ell('jaw', [0, -0.262, 0.92], [0.2, 0.052, 0.25], { k: 0.012, col: W, rough: 0.5 });
  s.ell('b1', [0, -0.25, 0.66], [0.2, 0.1, 0.18], { k: 0.09, col: W });
  // dentes: triângulos em duas fileiras, em cima e embaixo
  const tooth = (bone: string, x: number, y: number, zz: number, h: number, up: number, a: number, row: number) => {
    const g = new THREE.ConeGeometry(h * 0.42, h, 4, 1).scale(1, 1, 0.36).rotateY(Math.PI / 4 * 0);
    g.rotateX(up > 0 ? 0 : Math.PI).rotateX(up * row * 0.25).rotateY(a).translate(x, y + up * h * 0.32, zz);
    const c = s.X([0, 0, 0]);
    g.scale(s.zk, s.zk, s.zk).translate(c[0], c[1], c[2]);
    s.hard(bone, g.toNonIndexed(), '#f4f1e6', { rough: 0.2, minor: row > 0 });
  };
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < 15; i++) {
      const a = (i / 14 - 0.5) * 2.5;
      const h = (0.062 - Math.abs(a) * 0.014) * (row ? 0.7 : 1);
      const r = 1 - row * 0.12;
      tooth('b1', Math.sin(a) * 0.168 * r, -0.208, 1.0 + Math.cos(a) * 0.225 * r, h, -1, a, row);
      tooth('jaw', Math.sin(a + 0.09) * 0.158 * r, -0.228, 0.925 + Math.cos(a + 0.09) * 0.205 * r, h * 0.85, 1, a, row);
    }
  s.both((q, n) => {
    // olho escuro com órbita, narina, guelras
    const e: V3 = [q * 0.196, 0.058, 1.15];
    s.ell('b1', e, [0.035, 0.036, 0.04], { cut: true, col: '#1b2026', k: 0.03 });
    s.eye('b1', [e[0] + q * 0.001, e[1], e[2]], mega ? 0.036 : 0.041, [q * 0.94, 0.06, 0.34], mega ? '#4a1a12' : '#2a3038', 0.9);
    s.ell('b1', [q * 0.19, 0.108, 1.15], [0.03, 0.022, 0.07], { k: 0.03, rot: [0.15, 0, q * -0.4], col: F });
    s.cap('b0', [q * 0.085, -0.095, 1.42], [q * 0.125, -0.085, 1.385], 0.011, 0.011, { cut: true, col: '#14181c', k: 0.012 });
    for (let i = 0; i < 5; i++) {
      const zz = 0.68 - i * 0.075;
      const t = (SHARK_Z0 - zz) / SHARK_LEN;
      const x = sharkGirth(t) * 0.9;
      s.cap(near(t), [q * (x * 0.95 + 0.012), -0.12, zz + 0.012], [q * (x * 0.97 + 0.012), 0.1 - i * 0.008, zz - 0.02], 0.018, 0.013, { cut: true, col: '#2a1c20', k: 0.018, rough: 0.4 });
    }
    // peitorais largas, pélvicas
    s.def = { col: F, rough: 0.5 };
    const nn: V3 = [q * -0.3, 0.954, 0];
    s.cap('pf' + n, [q * 0.24, -0.14, 0.5], [q * 0.62, -0.262, 0.26], 0.2, 0.125, { k: 0.05, flat: [nn, 0.2] });
    s.cap('pf' + n, [q * 0.62, -0.262, 0.26], [q * 0.94, -0.362, 0.02], 0.13, 0.025, { k: 0.03, flat: [nn, 0.2] });
    s.cap('b5', [q * 0.12, -0.2, -0.5], [q * 0.27, -0.31, -0.7], 0.085, 0.022, { k: 0.04, flat: [[q * 0.6, 0.8, 0], 0.26] });
  });
  // dorsal, segunda dorsal, anal
  s.cap('b3', [0, 0.27, 0.26], [0, 0.52, 0.09], 0.25, 0.15, { k: 0.05, flat: [[1, 0, 0], 0.14] });
  s.cap('b3', [0, 0.52, 0.09], [0, 0.86, -0.17], 0.15, 0.018, { k: 0.04, flat: [[1, 0, 0], 0.16] });
  s.cap('b' + (NB - 3), [0, 0.17, -0.82], [0, 0.3, -0.94], 0.08, 0.02, { k: 0.03, flat: [[1, 0, 0], 0.24] });
  s.cap('b' + (NB - 3), [0, -0.13, -0.88], [0, -0.26, -1.0], 0.075, 0.018, { k: 0.03, flat: [[1, 0, 0], 0.24] });
  // rabo em meia-lua, lobo de cima maior
  const tb = 'b' + (NB - 1);
  s.cap(tb, [0, 0.0, -1.5], [0, 0.36, -1.76], 0.13, 0.11, { k: 0.05, flat: [[1, 0, 0], 0.22] });
  s.cap(tb, [0, 0.36, -1.76], [0, 0.84, -2.14], 0.11, 0.018, { k: 0.04, flat: [[1, 0, 0], 0.22] });
  s.cap(tb, [0, -0.02, -1.5], [0, -0.44, -1.86], 0.115, 0.025, { k: 0.05, flat: [[1, 0, 0], 0.22] });
  s.def = {};
  const wt = new THREE.Color(W);
  const dk = new THREE.Color(kind === 'tigre' ? '#2f3633' : '#2f3947');
  const o = s.X([0, 0, 0]);
  const k = s.zk;
  s.paint = (p, n, c) => {
    const x = p.x / k;
    const y = (p.y - o[1]) / k;
    const zz = (p.z - o[2]) / k;
    if (c.r > c.b * 1.3) return; // boca e guelra
    if (y < -0.19 && zz > 0.7 && zz < 1.3 && Math.abs(x) < 0.19 && n.y > 0.25) {
      c.set('#8a3440');
      return;
    }
    const t = (SHARK_Z0 - zz) / SHARK_LEN;
    const w = Math.sin(zz * 13 + Math.sin(zz * 5) * 2) * 0.018 + Math.sin(zz * 31) * 0.007;
    const body = Math.abs(y) < sharkGirth(Math.max(0, Math.min(1, t))) * 1.12;
    // lombo escuro, barriga branca, linha de encontro ondulada
    if (body) {
      c.lerp(dk, smooth(0.35, 1, n.y) * 0.62);
      c.lerp(wt, smooth(-0.045 + w, -0.105 + w, y) * (Math.abs(x) > 0.42 ? 0 : 1));
    }
    if (Math.abs(x) > 0.38) c.lerp(wt, smooth(-0.2, -0.75, n.y) * 0.85); // por baixo da peitoral
    // pontas gastas
    c.lerp(dk, smooth(0.62, 0.84, y) * 0.75 + smooth(0.74, 0.95, Math.abs(x)) * 0.7);
    if (kind === 'tigre' && y > -0.08) {
      const st = Math.sin(zz * 19 + Math.sin(y * 9) * 1.1 + Math.sin(zz * 3) * 1.2);
      c.lerp(dk, smooth(0.35, 0.75, st) * smooth(-0.06, 0.06, y) * smooth(1.05, 0.7, zz) * 0.75);
    }
    if (mega) {
      // cicatrizes claras
      const a = Math.abs(Math.sin(zz * 4.3 + y * 7 + Math.sign(x) * 1.3));
      if (a < 0.03 && Math.sin(zz * 2.1 + y * 3) > 0.55) c.lerp(wt, 0.4);
    }
  };
  return s;
}
const sf: Species['fine'] = [[0, -0.045, 0.045, 2.2], [2, 0.84, 1.3, 1.6], [2, 0.34, 0.72, 1.35], [1, -0.4, -0.1, 1.35]];
const skin = { kind: 'wet' as const, scale: 1.5 };
export const SHARK: Species = { id: 'tubarao', sculpt: () => sharkSculpt('comum'), cells: [0.036, 0.055, 0.09], fine: sf, skin, dist: [10, 26], scale: 1 };
export const TIGER: Species = { ...SHARK, id: 'tubarao-tigre', sculpt: () => sharkSculpt('tigre') };
const km = 11 / SHARK_LEN;
const zm = (v: number) => (v - SHARK_Z0) * km;
export const MEGA: Species = { id: 'mega', sculpt: () => sharkSculpt('mega'), cells: [0.115, 0.18, 0.3], fine: [[0, -0.16, 0.16, 2.2], [2, zm(0.84), zm(1.3), 1.6], [2, zm(0.34), zm(0.72), 1.3], [1, -1.4, -0.35, 1.3]], skin: { kind: 'wet', scale: 0.5 }, dist: [30, 70], scale: 1 };
export const shark = (tier: Tier, tiger = false): Puppet => new Puppet(tiger ? TIGER : SHARK, tier);
export const megalodon = (tier: Tier): Puppet => new Puppet(MEGA, tier);

/* ------------------------------ polvo gigante ------------------------------ */
const OC = '#74384f';
const OD = '#3c1a2c';
const OL = '#e9b7b0';
/** manchas de pele de polvo */
function mottle(s: Sculpt, f: number): void {
  const dk = new THREE.Color(OD);
  const lt = new THREE.Color('#b8665f');
  s.paint = (p, _n, c) => {
    if (c.g > 0.32) return;
    const a = Math.sin(p.x * f + Math.sin(p.y * f * 0.7) * 2) * Math.sin(p.y * f * 0.9 + Math.sin(p.z * f * 0.8) * 2) * Math.sin(p.z * f * 1.1 + 1);
    c.lerp(dk, smooth(0.05, 0.45, a) * 0.7);
    c.lerp(lt, smooth(0.08, 0.5, -a) * 0.6);
  };
}
export const TENT_LEN = 10;
export const tentR = (t: number): number => 0.6 * Math.pow(1 - t, 0.85) + 0.05;
function tentacleSculpt(): Sculpt {
  const s = new Sculpt();
  const N = 10;
  for (let i = 0; i < N; i++) s.bone('b' + i, i ? 'b' + (i - 1) : null, 0, (i / (N - 1)) * TENT_LEN, 0);
  s.flow = [0, 1, 0];
  s.def = { col: OC, rough: 0.6 };
  for (let i = 0; i < 27; i++) {
    const a = i / 27;
    const b = (i + 1) / 27;
    s.cap('b' + Math.round(((a + b) / 2) * (N - 1)), [0, a * TENT_LEN, 0], [0, b * TENT_LEN, 0], tentR(a), tentR(b), { k: 0.12, flat: [[0, 0, 1], 0.88] });
  }
  s.cap('b9', [0, TENT_LEN, 0], [0, TENT_LEN + 0.22, 0.02], 0.05, 0.015, { k: 0.05 });
  // face de baixo clara, com duas fileiras de ventosas em copo
  for (let i = 0; i < 27; i++) {
    const a = i / 27;
    s.cap('b' + Math.round((a + 0.018) * (N - 1)), [0, a * TENT_LEN, tentR(a) * 0.42], [0, (a + 1 / 27) * TENT_LEN, tentR(a + 1 / 27) * 0.42], tentR(a) * 0.56, tentR(a + 1 / 27) * 0.56, { k: 0.05, col: OL, rough: 0.45 });
  }
  let y = 0.55;
  let q = 1;
  while (y < TENT_LEN - 0.5) {
    const t = y / TENT_LEN;
    const r = tentR(t);
    const b = 'b' + Math.round(t * (N - 1));
    const sr = r * 0.36;
    const c: V3 = [q * r * 0.4, y, r * 0.86];
    s.cap(b, [c[0] * 0.9, y, r * 0.55], c, sr * 0.75, sr, { k: r * 0.1, col: OL, rough: 0.35 });
    s.ell(b, [c[0] * 1.03, y, c[2] + sr * 1.02], [sr * 0.66, sr * 0.66, sr * 0.62], { cut: true, col: '#a8566a', rough: 0.3, k: r * 0.09 });
    y += r * 0.44;
    q = -q;
  }
  mottle(s, 3.3);
  return s;
}
function octoSculpt(): Sculpt {
  const s = new Sculpt();
  s.bone('root', null, 0, 0, 0).bone('mantle', 'root', 0, 3, -0.6);
  s.both((q, n) => s.bone('ey' + n, 'root', q * 1.02, 1.62, 1.3).bone('lid' + n, 'ey' + n, q * 1.02, 1.62, 1.3));
  s.flow = [0, -1, 0];
  s.def = { col: OC, rough: 0.7 };
  // manto: saco grande, pesado, caído para trás
  s.ell('mantle', [0, 3.5, -0.95], [2.1, 2.55, 2.0], { k: 0.9, rot: [-0.35, 0, 0] });
  s.ell('root', [0, 1.5, 0.0], [1.75, 1.35, 1.6], { k: 0.9 });
  s.ell('root', [0, 0.15, 0], [2.4, 0.9, 2.4], { k: 0.8 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    s.cap('root', [Math.cos(a) * 1.5, 0.35, Math.sin(a) * 1.5], [Math.cos(a) * 3.5, -0.75, Math.sin(a) * 3.5], 0.85, 0.66, { k: 0.75 });
  }
  s.both((q, n) => {
    const e: V3 = [q * 1.02, 1.62, 1.22];
    s.ell('ey' + n, [e[0], e[1] + 0.05, e[2] - 0.12], [0.78, 0.74, 0.62], { k: 0.4 });
    s.cap('ey' + n, [q * 0.45, 2.28, 1.42], [q * 1.62, 2.42, 1.0], 0.2, 0.17, { k: 0.3, col: OD });
    s.ell('ey' + n, [e[0], e[1], e[2] + 0.22], [0.56, 0.5, 0.5], { cut: true, col: '#1a0c1c', k: 0.16 });
    s.eye('ey' + n, [e[0], e[1], e[2] + 0.08], 0.56, [q * 0.2, -0.02, 1], '#e8a52a', 0.8);
    s.lid('lid' + n, [e[0], e[1], e[2] + 0.08], 0.6, '#683246', 0.8, q * -0.2);
    // sifão
    s.cap('root', [q * 1.5, 0.9, 0.2], [q * 2.15, 0.75, 0.75], 0.42, 0.33, { k: 0.3 });
    s.ell('root', [q * 2.32, 0.73, 0.88], [0.24, 0.24, 0.3], { cut: true, col: OD, k: 0.12 });
  });
  // rugas e verrugas do manto
  let h = 5;
  const rnd = () => (h = (h * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI;
    const b = 0.25 + rnd() * 1.5;
    const r = 0.1 + rnd() * 0.16;
    const x = Math.cos(a) * Math.sin(b) * 2.05;
    const p: V3 = [x, 3.45 + Math.cos(b) * 2.45, -0.9 + Math.sin(a) * Math.sin(b) * 1.95];
    for (const q of [1, -1]) s.ell('mantle', [p[0] * q, p[1], p[2]], [r, r, r], { k: 0.14, col: '#8d4a5a' });
  }
  mottle(s, 1.9);
  return s;
}
export const TENTACLE: Species = { id: 'tentaculo', sculpt: tentacleSculpt, cells: [0.085, 0.13, 0.21], skin: { kind: 'wet', scale: 0.55 }, dist: [16, 40], scale: 1 };
export const OCTO: Species = { id: 'polvo', sculpt: octoSculpt, cells: [0.15, 0.24, 0.4], fine: [[2, 1.0, 1.9, 1.5], [1, 0.9, 2.5, 1.3]], skin: { kind: 'wet', scale: 0.4 }, dist: [30, 70], scale: 1 };
export const tentacle = (tier: Tier): Puppet => new Puppet(TENTACLE, tier);
export const octopus = (tier: Tier): Puppet => new Puppet(OCTO, tier);
