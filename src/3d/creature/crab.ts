/* ============================================================
 *  CARANGUEJO (e o Rei, com coroa): casca larga de borda serrilhada e granulada, olhos em haste,
 *  pinças que abrem e fecham, oito pernas articuladas. Anda DE LADO, com as patas plantadas.
 *    act: 'live' · 'wave' (acena com a pinça grande) · 'eat' · 'guard' (pinças erguidas) · 'stun' · 'dead'
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { Creature, Spring, clamp, smooth, step, type Species } from './rig';
import { Sculpt, type V3 } from './sculpt';

const AZ = [0.34, -0.02, -0.44, -0.95];
const LL = [1, 1.08, 1.02, 0.86];
function legPts(i: number, q: number): [V3, V3, V3, V3] {
  const a = AZ[i];
  const dx = Math.cos(a) * q;
  const dz = Math.sin(a);
  const L = LL[i];
  const h: V3 = [dx * 0.37, 0.3, dz * 0.27 + 0.02];
  const at = (r: number, y: number): V3 => [h[0] + dx * r * L, y, h[2] + dz * r * L];
  return [h, at(0.27, 0.47), at(0.47, 0.215), at(0.55, 0.012)];
}

function crabSculpt(king: boolean): Sculpt {
  const s = new Sculpt();
  const R = king ? '#a8200f' : '#c4441a';
  const O = king ? '#d8481c' : '#ea7f35';
  const D = king ? '#5c0d0a' : '#7a2410';
  const CR = '#f0d9b4';
  s.flow = [0, 0, -1];
  s.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 0.36, 0);
  s.both((q, n) => {
    s.bone('es' + n, 'body', q * 0.12, 0.44, 0.29).bone('mx' + n, 'body', q * 0.06, 0.345, 0.33);
    s.bone('ca' + n, 'body', q * 0.27, 0.335, 0.27).bone('cb' + n, 'ca' + n, q * 0.56, 0.35, 0.38).bone('cc' + n, 'cb' + n, q * 0.54, 0.38, 0.53).bone('cd' + n, 'cc' + n, q * 0.5, 0.45, 0.73);
    for (let i = 0; i < 4; i++) {
      const p = legPts(i, q);
      s.bone('la' + i + n, 'body', ...p[0]).bone('lb' + i + n, 'la' + i + n, ...p[1]).bone('lc' + i + n, 'lb' + i + n, ...p[2]).bone('ld' + i + n, 'lc' + i + n, ...p[3]);
    }
  });
  // casca de cima: larga na frente, mais estreita atrás, com calombos e quilha
  s.def = { col: R, rough: 0.85 };
  s.ell('body', [0, 0.385, 0.045], [0.475, 0.148, 0.3], { k: 0.05 });
  s.ell('body', [0, 0.39, -0.1], [0.36, 0.13, 0.24], { k: 0.1 });
  s.both((q) => {
    s.ell('body', [q * 0.19, 0.468, 0.06], [0.13, 0.07, 0.12], { k: 0.07 });
    s.ell('body', [q * 0.13, 0.45, -0.15], [0.1, 0.055, 0.09], { k: 0.06 });
    // serrilha da borda
    for (let i = 0; i < 9; i++) {
      const a = 1.12 - i * 0.19;
      const x = Math.cos(a) * 0.468;
      const z = Math.sin(a) * 0.3 + 0.045;
      const r = 0.03 - Math.abs(i - 4) * 0.0022;
      s.cap('body', [q * x * 0.96, 0.388, z * 0.97], [q * (x + Math.cos(a) * 0.055), 0.405, z + Math.sin(a) * 0.045 + 0.022], r, 0.006, { col: O, rough: 0.5, k: 0.02 });
    }
  });
  s.ell('body', [0, 0.455, 0.18], [0.09, 0.055, 0.13], { k: 0.06 });
  // rosto: testa com três dentes, órbitas
  for (const x of [-0.045, 0, 0.045]) s.cap('body', [x, 0.42, 0.31], [x * 1.2, 0.425, 0.372 - Math.abs(x) * 0.3], 0.022, 0.007, { col: O, rough: 0.5, k: 0.02 });
  s.both((q) => s.ell('body', [q * 0.125, 0.428, 0.335], [0.055, 0.042, 0.05], { cut: true, col: D, rough: 0.4, k: 0.02 }));
  // barriga clara em placas
  s.def = { col: CR, rough: 0.35 };
  s.ell('body', [0, 0.285, 0.03], [0.4, 0.098, 0.275], { k: 0.018 });
  for (let i = 0; i < 4; i++) s.cap('body', [-0.12 + i * 0.012, 0.193, -0.14 + i * 0.065], [0.12 - i * 0.012, 0.193, -0.14 + i * 0.065], 0.024, 0.024, { k: 0.012 });
  s.both((q, n) => {
    // peças da boca
    s.cap('mx' + n, [q * 0.042, 0.345, 0.312], [q * 0.036, 0.235, 0.315], 0.04, 0.026, { col: O, rough: 0.4, k: 0.01, flat: [[0, 0.2, 0.98], 0.55] });
    s.cap('mx' + n, [q * 0.085, 0.33, 0.3], [q * 0.062, 0.24, 0.318], 0.022, 0.012, { col: CR, rough: 0.35, k: 0.008 });
    // haste do olho
    s.cap('es' + n, [q * 0.118, 0.43, 0.31], [q * 0.133, 0.56, 0.352], 0.026, 0.03, { col: O, rough: 0.4, k: 0.014 });
    s.ell('es' + n, [q * 0.134, 0.578, 0.356], [0.044, 0.04, 0.042], { col: R, rough: 0.4, k: 0.016 });
    const e: V3 = [q * 0.136, 0.598, 0.368];
    s.ell('es' + n, e, [0.045, 0.045, 0.045], { cut: true, col: D, k: 0.008 });
    s.eye('es' + n, e, 0.0475, [q * 0.18, 0.1, 1], king ? '#c98a1a' : '#6a3a16', 0.72);
    // antenas
    s.spike('body', [q * 0.052, 0.415, 0.34], [q * 0.15, 0.5, 0.54], 0.007, O, { bend: [0, 0.05, 0], n: 6, seg: 5, minor: true });
    s.spike('body', [q * 0.03, 0.405, 0.345], [q * 0.05, 0.47, 0.44], 0.005, O, { bend: [0, 0.02, 0.01], n: 4, seg: 5, minor: true });
  });
  // pinças
  s.both((q, n) => {
    const a = s.at('ca' + n);
    const b = s.at('cb' + n);
    const c = s.at('cc' + n);
    s.def = { col: R, rough: 0.7 };
    s.cap('ca' + n, a, [b[0] - q * 0.03, b[1], b[2] - 0.02], 0.052, 0.074, { k: 0.03 });
    for (let i = 0; i < 3; i++) s.cap('ca' + n, [q * (0.4 + i * 0.05), 0.4, 0.31 + i * 0.03], [q * (0.4 + i * 0.05), 0.448, 0.355 + i * 0.03], 0.018, 0.005, { col: O, k: 0.015 });
    s.ell('cb' + n, [b[0] + q * 0.005, b[1] + 0.005, b[2] + 0.055], [0.078, 0.076, 0.082], { k: 0.012 });
    s.cap('cb' + n, [b[0] - q * 0.05, b[1] + 0.03, b[2] + 0.09], [b[0] - q * 0.11, b[1] + 0.05, b[2] + 0.12], 0.02, 0.005, { col: O, k: 0.015 });
    // palma inchada e dedo fixo (de baixo)
    s.ell('cc' + n, [c[0] - q * 0.008, c[1] + 0.012, c[2] + 0.12], [0.088, 0.125, 0.145], { k: 0.012 });
    s.cap('cc' + n, [c[0] - q * 0.012, c[1] - 0.04, c[2] + 0.2], [c[0] - q * 0.05, c[1] - 0.052, c[2] + 0.33], 0.064, 0.04, { k: 0.05, col: O });
    s.cap('cc' + n, [c[0] - q * 0.05, c[1] - 0.052, c[2] + 0.33], [c[0] - q * 0.095, c[1] - 0.005, c[2] + 0.425], 0.04, 0.01, { k: 0.03, col: '#241512', rough: 0.15 });
    for (let i = 0; i < 4; i++) s.ell('cc' + n, [c[0] - q * (0.028 + i * 0.013), c[1] - 0.006 - i * 0.003, c[2] + 0.23 + i * 0.043], [0.02, 0.019 - i * 0.002, 0.021], { col: CR, rough: 0.15, k: 0.008 });
    for (let i = 0; i < 5; i++) s.cap('cc' + n, [c[0] + q * 0.015, c[1] + 0.105 + Math.sin(i * 0.7) * 0.02, c[2] + 0.04 + i * 0.038], [c[0] + q * 0.018, c[1] + 0.15 + Math.sin(i * 0.7) * 0.02, c[2] + 0.052 + i * 0.038], 0.017, 0.005, { col: O, k: 0.014 });
    // dedo que abre (de cima)
    const d = s.at('cd' + n);
    s.cap('cd' + n, [d[0], d[1] + 0.005, d[2] - 0.01], [d[0] - q * 0.025, d[1] + 0.028, d[2] + 0.12], 0.05, 0.038, { k: 0.01, col: O });
    s.cap('cd' + n, [d[0] - q * 0.025, d[1] + 0.028, d[2] + 0.12], [d[0] - q * 0.055, d[1] + 0.008, d[2] + 0.222], 0.038, 0.009, { k: 0.03, col: '#241512', rough: 0.15 });
    for (let i = 0; i < 3; i++) s.ell('cd' + n, [d[0] - q * (0.012 + i * 0.012), d[1] - 0.026 + i * 0.006, d[2] + 0.045 + i * 0.042], [0.018, 0.017, 0.019], { col: CR, rough: 0.15, k: 0.008 });
    // pernas
    for (let i = 0; i < 4; i++) {
      const p = legPts(i, q);
      const m = (u: V3, v: V3, t: number): V3 => [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, u[2] + (v[2] - u[2]) * t];
      s.def = { col: i % 2 ? R : O, rough: 0.55 };
      const fl: [V3, number] = [[Math.sin(AZ[i]) * -q, 0, Math.cos(AZ[i])], 0.62];
      s.cap('la' + i + n, p[0], m(p[0], p[1], 0.9), 0.042, 0.055, { k: 0.02, flat: fl, col: R });
      s.cap('lb' + i + n, m(p[1], p[2], 0.02), m(p[1], p[2], 0.42), 0.043, 0.04, { k: 0.01, flat: fl, col: O });
      s.cap('lb' + i + n, m(p[1], p[2], 0.5), m(p[1], p[2], 0.95), 0.036, 0.031, { k: 0.008, flat: fl, col: R });
      s.cap('lc' + i + n, p[2], m(p[2], p[3], 0.6), 0.029, 0.017, { k: 0.01, col: O });
      s.cap('lc' + i + n, m(p[2], p[3], 0.6), p[3], 0.016, 0.004, { k: 0.01, col: '#2a1712', rough: 0.15 });
    }
  });
  if (king) crown(s);
  const dk = new THREE.Color(D);
  const or = new THREE.Color(O);
  const ye = new THREE.Color('#ffc46a');
  s.paint = (p, n, c) => {
    if (c.g > 0.55 || c.r < 0.05) return;
    const w = Math.sin(p.x * 31 + Math.sin(p.z * 27) * 2) * Math.sin(p.z * 37 + Math.sin(p.x * 19) * 2);
    const top = smooth(0.2, 0.9, n.y);
    if (Math.abs(p.x) < 0.5 && p.y > 0.36 && p.z < 0.36) {
      c.lerp(dk, smooth(0.1, 0.6, w) * top * 0.6);
      c.lerp(or, smooth(0.5, 0.0, n.y) * 0.55);
      // pintas claras espalhadas
      const a = p.x * 15 + Math.sin(p.z * 21);
      const b = p.z * 15 + Math.sin(p.x * 17) + 9;
      c.lerp(ye, smooth(0.2, 0.1, Math.hypot(a - Math.floor(a) - 0.5, b - Math.floor(b) - 0.5)) * top * 0.5);
    } else c.lerp(dk, smooth(0.25, 0.8, w) * 0.4);
  };
  return s;
}
/** coroa de ouro batido, com pedras; encaixada na casca, um pouco torta */
function crown(s: Sculpt): void {
  const M = new THREE.Matrix4().compose(new THREE.Vector3(0.0, 0.505, 0.0), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1, 0.2, 0.05)), new THREE.Vector3(1, 1, 1));
  const N = 40;
  const pos: number[] = [];
  const ix: number[] = [];
  const pr = (i: number, out: boolean): number[][] => {
    const a = (i / N) * Math.PI * 2;
    // sete pontas redondas
    const w = Math.abs(((i / N) * 7) % 1 - 0.5) * 2;
    const top = 0.075 + 0.105 * (1 - w) ** 1.25;
    const r = out ? 0.155 : 0.143;
    return [[0, 0.004], [0.016, 0.01], [0.03, 0.004], [0.05, 0], [top * 0.75, 0.006], [top, 0.02]].map(([y, d]) => [Math.sin(a) * (r + (out ? d : d * 0.6)), y, Math.cos(a) * (r + (out ? d : d * 0.6))]);
  };
  for (const out of [true, false]) {
    const b = pos.length / 3;
    for (let i = 0; i <= N; i++) for (const p of pr(i, out)) pos.push(...p);
    for (let i = 0; i < N; i++)
      for (let j = 0; j < 5; j++) {
        const q = b + i * 6 + j;
        if (out) ix.push(q, q + 6, q + 1, q + 1, q + 6, q + 7);
        else ix.push(q, q + 1, q + 6, q + 1, q + 7, q + 6);
      }
  }
  // beirada de cima
  const M2 = (N + 1) * 6;
  for (let i = 0; i < N; i++) ix.push(i * 6 + 5, (i + 1) * 6 + 5, M2 + i * 6 + 5, (i + 1) * 6 + 5, M2 + (i + 1) * 6 + 5, M2 + i * 6 + 5);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  s.hard('body', g.applyMatrix4(M), '#ffb028', { rough: 0.24, metal: 1 });
  for (let i = 0; i < 7; i++) {
    const a = ((i + 0.5) / 7) * Math.PI * 2;
    s.hard('body', new THREE.SphereGeometry(0.0165, 10, 8).translate(Math.sin(a) * 0.176, 0.19, Math.cos(a) * 0.176).applyMatrix4(M), '#ffd766', { rough: 0.2, metal: 1 });
    const b = (i / 7) * Math.PI * 2;
    s.hard('body', new THREE.SphereGeometry(0.02, 10, 8).scale(1, 1.15, 0.55).rotateY(b).translate(Math.sin(b) * 0.158, 0.045, Math.cos(b) * 0.158).applyMatrix4(M), ['#c21f3a', '#1f8ad0', '#22a05a'][i % 3], { rough: 0.06, metal: 0 });
  }
}

const _T = new THREE.Vector3();
const _M = new THREE.Vector3();
const _Q = new THREE.Quaternion();
const _E = new THREE.Euler();

export class Crab extends Creature {
  private ix: number[][] = [];
  private side = 0;
  private open = [new Spring(0, 160, 14), new Spring(0, 160, 14)];
  private ey = [new Spring(0, 70, 7), new Spring(0, 70, 7)];
  private o: [number, number, number] = [0, 0, 0];
  constructor(sp: Species, tier: Tier, look?: string) {
    super(sp, tier, look);
    for (const n of ['L', 'R']) for (let i = 0; i < 4; i++) this.ix.push(['la', 'lb', 'lc', 'ld'].map((b) => this.rig.i(b + i + n)));
    // uma pinça maior que a outra
    this.big = this.rig.b('ccR');
  }
  private big: THREE.Bone;
  protected pose(dt: number, lx: number, ly: number): void {
    const R = this.rig;
    const t = this.t;
    const dead = this.w('dead');
    const v = this.speed;
    const mv = smooth(0.05, 0.35, v) * (1 - dead);
    const run = smooth(1.2, 3, v);
    const wave = this.w('wave');
    const eat = this.w('eat');
    const guard = Math.max(this.w('guard'), this.w('alert'));
    const stun = this.w('stun');
    const a = this.atk;
    const wind = a >= 0 ? Math.sin(clamp(a / 0.4) * Math.PI) : 0;
    const hitA = a >= 0 ? Math.sin(clamp((a - 0.3) / 0.6) * Math.PI) : 0;
    const flinch = Math.sin(Math.min(1, this.hit) * Math.PI) * (1 - dead);
    /* vira de lado para andar: a direção do passo é o +x do corpo */
    this.side += ((mv > 0.5 && a < 0 ? 1 : 0) - this.side) * Math.min(1, dt * 5);
    const yaw = -this.side * Math.PI * 0.42;
    const dx = Math.sin(-yaw);
    const dz = Math.cos(-yaw);
    const half = 0.1 + 0.12 * run;
    const duty = 0.55;
    this.cyc += (dt * v * duty) / (2 * half);
    const ph = this.cyc;
    const root = R.bones[0];
    root.quaternion.setFromEuler(_E.set(0, yaw, dead * Math.PI * 0.94));
    root.position.set(0, dead * 0.52, 0);
    const b = R.b('body');
    const br = Math.sin(t * 1.8);
    b.position.y += (Math.abs(Math.sin(ph * Math.PI * 2)) * 0.02 - 0.01) * mv + br * 0.004 - flinch * 0.12 - wind * 0.05 + hitA * 0.06 + guard * 0.05 - eat * 0.04;
    b.position.z += hitA * 0.12 - wind * 0.08 - flinch * 0.08;
    R.rot('body', -guard * 0.2 - wind * 0.2 + hitA * 0.12 + 0.02 * Math.sin(ph * Math.PI * 4) * mv - wave * 0.12, stun * Math.sin(t * 5) * 0.12, 0.05 * Math.sin(ph * Math.PI * 2) * mv + wave * -0.07 + stun * Math.sin(t * 6) * 0.1);
    /* olhos em haste: olham em volta, recolhem no susto */
    (['L', 'R'] as const).forEach((n, i) => {
      const q = i ? -1 : 1;
      const e = this.ey[i].to(0.12 * Math.sin(t * 0.8 + i * 1.7) + flinch * 1.2 + stun * Math.sin(t * 8 + i * 2) * 0.5, dt);
      R.rot('es' + n, -ly * 0.5 + flinch * 0.9 + e * 0.4, lx * 0.8 - yaw * 0.6, q * (-0.12 - e * 0.25 + wave * 0.05));
      R.b('es' + n).scale.y = 1 - 0.35 * this.blink - 0.4 * flinch;
      /* boca mexendo sempre */
      const m = Math.sin(t * (4 + eat * 6) + i * Math.PI);
      R.rot('mx' + n, 0.05 + m * (0.05 + eat * 0.16), 0, q * m * 0.05);
      /* pinças */
      const big = i === 1;
      const up = guard * 0.85 + (big ? wave * (1.35 + Math.sin(t * 7) * 0.12) : 0) + wind * 0.7;
      const feed = eat * (Math.sin(t * 3.2 + i * Math.PI) * 0.5 + 0.5);
      const idle = Math.sin(t * 1.1 + i * 2) * 0.05;
      R.rot('ca' + n, -up * 0.75 - feed * 0.25 + idle + hitA * 0.1, q * (0.12 * mv - hitA * 0.15 + (big ? wave * 0.35 : 0)), q * (-0.05 + up * 0.45 + (big ? wave * Math.sin(t * 7) * 0.22 : 0)));
      R.rot('cb' + n, -up * 0.4 + hitA * 0.3 + feed * 0.1, q * (-0.15 - feed * 1.05 + hitA * 0.55 + guard * 0.3), 0);
      R.rot('cc' + n, -up * 0.45 + 0.12 + feed * -0.35, q * (-0.25 - feed * 0.8 + hitA * 0.3 + guard * 0.2), 0);
      const clack = big ? wave * Math.max(0, Math.sin(t * 9)) * 0.5 : 0;
      const o = this.open[i].to(0.1 + 0.06 * Math.sin(t * 0.7 + i) + guard * (0.35 + 0.2 * Math.max(0, Math.sin(t * 6 + i))) + clack + (a >= 0 ? (a < 0.62 ? 0.75 : -0.05) : 0) + feed * 0.15 + dead * 0.3, dt);
      R.rot('cd' + n, 0.2 - Math.max(-0.02, o), 0, 0);
    });
    this.big.scale.setScalar(1.2);
    R.solve();
    /* pernas: a ponta fica no chão; pares alternados */
    this.ix.forEach((L, k) => {
      const i = k % 4;
      const q = k < 4 ? 1 : -1;
      step(ph + ((i + (k < 4 ? 0 : 1)) % 2) * 0.5 + i * 0.05, duty, this.o);
      const tip = R.rest[L[3]];
      _T.copy(tip);
      _T.x += this.o[0] * half * dx * mv + stun * Math.sin(t * 5 + k) * 0.03;
      _T.z += this.o[0] * half * dz * mv;
      _T.y += this.o[1] * (0.07 + 0.05 * run) * mv;
      if (dead) {
        // de barriga para cima: pernas encolhidas, uma ou outra ainda mexe
        _T.x -= dead * q * 0.32;
        _T.y += dead * (0.02 + 0.02 * Math.sin(t * 3 + k * 1.7) * Math.max(0, 1 - this.t * 0));
        _T.z *= 1 - dead * 0.4;
      }
      _M.subVectors(R.rest[L[2]], tip).applyQuaternion(_Q.setFromEuler(_E.set(0, 0, this.o[1] * q * -0.25 * mv + dead * q * 0.9))).add(_T);
      R.ik(L[0], L[1], L[2], _M);
      // a unha aponta para o alvo
      _M.copy(_T).sub(R.P[L[2]]).normalize();
      _T.subVectors(tip, R.rest[L[2]]).normalize();
      R.setQ(L[2], _Q.setFromUnitVectors(_T, _M));
    });
  }
}
const base = { cells: [0.0195, 0.033, 0.055] as [number, number, number], skin: { kind: 'shell' as const, scale: 2.2 }, dist: [8, 22] as [number, number], fine: [[2, 0.22, 0.44, 1.35], [1, -0.02, 0.2, 1.3]] as Species['fine'] };
export const CRAB: Species = { id: 'caranguejo', sculpt: () => crabSculpt(false), ...base, scale: 0.95 };
export const KING_CRAB: Species = { id: 'rei-caranguejo', sculpt: () => crabSculpt(true), ...base, scale: 1.55 };
export const crab = (tier: Tier, look?: string): Crab => new Crab(CRAB, tier, look);
export const kingCrab = (tier: Tier): Crab => new Crab(KING_CRAB, tier);
