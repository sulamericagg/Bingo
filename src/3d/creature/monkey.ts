/* ============================================================
 *  MACACO: anda de quatro, senta no galho, sobe no tronco (mãos e pés agarrados), pendura e JOGA
 *  coisas. Rabo comprido que enrola. O que está na mão vai em `hold` (some quando solta).
 *    act: 'live' · 'sit' (no galho ou no chão) · 'climb' · 'hang' · 'eat' · 'guard' (em pé, ameaça) · 'stun' · 'dead'
 *    attack(): no chão bate com os dois braços; sentado ou pendurado, arremessa. `released` fica
 *    verdadeiro por um quadro quando a coisa sai da mão (posição: boneAt('fiR', v)).
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { Creature, Spring, clamp, smooth, step, type Species } from './rig';
import { Sculpt, type V3 } from './sculpt';

const TAILN = 7;
function monkeySculpt(chief: boolean): Sculpt {
  const s = new Sculpt();
  const F = chief ? '#4a3626' : '#6b4527';
  const D = '#2f2018';
  const L = '#c79a63';
  const S = '#d9a987';
  const ZH = { c: [0, 0.98, 0.06] as V3, k: 1.12, d: [0, 0, 0] as V3 };
  s.flow = [0, -1, -0.25];
  s.bone('root', null, 0, 0, 0).bone('hips', 'root', 0, 0.45, 0).bone('spine', 'hips', 0, 0.57, 0).bone('chest', 'spine', 0, 0.73, 0.01).bone('neck', 'chest', 0, 0.88, 0.03).bone('head', 'neck', 0, 0.98, 0.05);
  s.zoom = ZH;
  s.bone('jaw', 'head', 0, 0.965, 0.1);
  s.both((q, n) => s.bone('lid' + n, 'head', q * 0.042, 1.055, 0.152));
  s.zoom = null;
  const tp = (i: number): V3 => {
    const a = i / (TAILN - 1);
    return [0, 0.42 - Math.sin(a * 2.4) * 0.14 + a * a * 0.26, -0.09 - a * 0.62 + a * a * 0.12];
  };
  for (let i = 0; i < TAILN; i++) s.bone('t' + i, i ? 't' + (i - 1) : 'hips', ...tp(i));
  s.both((q, n) => {
    s.bone('au' + n, 'chest', q * 0.135, 0.83, 0.01).bone('al' + n, 'au' + n, q * 0.2, 0.61, -0.02).bone('ah' + n, 'al' + n, q * 0.215, 0.385, 0.05).bone('fi' + n, 'ah' + n, q * 0.217, 0.315, 0.068);
    s.bone('lu' + n, 'hips', q * 0.075, 0.43, 0.01).bone('ll' + n, 'lu' + n, q * 0.115, 0.255, 0.13).bone('lf' + n, 'll' + n, q * 0.105, 0.06, -0.01).bone('lt' + n, 'lf' + n, q * 0.108, 0.025, 0.09);
  });
  // tronco
  s.def = { col: F, fur: 0.7 };
  s.ell('hips', [0, 0.45, -0.005], [0.112, 0.115, 0.105], { k: 0.07 });
  s.ell('spine', [0, 0.575, 0.012], [0.118, 0.13, 0.108], { k: 0.08 });
  s.ell('chest', [0, 0.74, 0.005], [0.132, 0.135, 0.108], { k: 0.08 });
  s.cap('neck', [0, 0.84, 0.01], [0, 0.96, 0.03], 0.082, 0.078, { k: 0.05, fur: 0.8 });
  // cabeça
  s.zoom = ZH;
  s.ell('head', [0, 1.06, 0.035], [0.102, 0.1, 0.102], { k: 0.04, fur: 0.5, flow: [0, 0.3, -1] });
  s.both((q, n) => {
    // tufo dos lados do rosto, testa
    s.ell('head', [q * 0.082, 1.0, 0.055], [0.034, 0.062, 0.045], { col: L, fur: 0.85, k: 0.03, flow: [q * 0.6, -0.7, -0.5] });
    s.cap('head', [q * 0.012, 1.09, 0.133], [q * 0.062, 1.088, 0.118], 0.0145, 0.012, { col: S, k: 0.022, rough: 0.7 });
    s.ell('head', [q * 0.043, 1.022, 0.128], [0.032, 0.03, 0.026], { col: S, k: 0.022, rough: 0.7 });
    // orelha redonda com concha
    s.ell('head', [q * 0.112, 1.05, 0.025], [0.013, 0.037, 0.03], { col: S, k: 0.012, rough: 0.7, rot: [0, q * 0.45, 0] });
    s.ell('head', [q * 0.119, 1.05, 0.036], [0.007, 0.023, 0.018], { cut: true, col: '#9a6450', k: 0.008, rot: [0, q * 0.45, 0] });
    // olho
    const c: V3 = [q * 0.042, 1.055, 0.128];
    s.ell('head', [c[0], c[1], c[2] + 0.008], [0.0265, 0.0225, 0.022], { cut: true, col: '#5e3527', k: 0.01, rough: 0.6 });
    s.eye('head', c, 0.0245, [q * 0.12, 0.0, 1], '#7a4318', 0.92);
    s.bones[s.id('lid' + n)].p = s.X(c);
    s.lid('lid' + n, c, 0.026, '#c08d6e', 0.95, q * -0.12);
  });
  // focinho curto, narinas, lábio
  s.ell('head', [0, 1.003, 0.138], [0.053, 0.036, 0.047], { col: S, k: 0.024, rough: 0.7 });
  s.ell('head', [0, 1.032, 0.162], [0.021, 0.015, 0.017], { col: '#b97f66', k: 0.014, rough: 0.55 });
  s.both((q) => s.ell('head', [q * 0.0095, 1.028, 0.177], [0.0055, 0.005, 0.006], { cut: true, col: '#2b1511', k: 0.004 }));
  s.ell('jaw', [0, 0.966, 0.128], [0.044, 0.021, 0.043], { col: S, k: 0.006, rough: 0.7 });
  s.ell('jaw', [0, 0.955, 0.09], [0.05, 0.03, 0.05], { col: L, fur: 0.4, k: 0.02 });
  s.cap('head', [-0.034, 0.983, 0.158], [0.034, 0.983, 0.158], 0.0048, 0.0048, { cut: true, col: '#4a1a18', k: 0.006 });
  s.zoom = null;
  // braços
  s.def = { col: F, fur: 0.6 };
  s.both((q, n) => {
    const j = (b: string) => s.at(b + n);
    s.ell('au' + n, [q * 0.128, 0.815, 0.008], [0.062, 0.07, 0.062], { k: 0.05 });
    s.cap('au' + n, j('au'), j('al'), 0.053, 0.042, { k: 0.04 });
    s.cap('al' + n, j('al'), j('ah'), 0.043, 0.027, { k: 0.025, fur: 0.65 });
    hand(s, 'ah' + n, 'fi' + n, j('ah'), q, S, D);
    s.ell('lu' + n, [q * 0.085, 0.4, 0.03], [0.068, 0.085, 0.078], { k: 0.05 });
    s.cap('lu' + n, j('lu'), j('ll'), 0.066, 0.045, { k: 0.04 });
    s.cap('ll' + n, j('ll'), j('lf'), 0.045, 0.027, { k: 0.028, fur: 0.45 });
    foot(s, 'lf' + n, 'lt' + n, j('lf'), q, S, D);
  });
  // rabo
  for (let i = 0; i < TAILN - 1; i++) s.cap('t' + i, tp(i), tp(i + 1), 0.034 - i * 0.0022, 0.0318 - i * 0.0022, { k: 0.02, fur: 0.55, flow: [0, 0.3, -1] });
  const last = tp(TAILN - 1);
  s.cap('t' + (TAILN - 1), last, [0, last[1] + 0.07, last[2] - 0.03], 0.0215, 0.012, { k: 0.02, fur: 0.55, col: D, flow: [0, 1, -0.4] });
  const dk = new THREE.Color(D);
  const lt = new THREE.Color(L);
  s.paint = (p, n, c, fur) => {
    if (fur < 0.05) return;
    const w = Math.sin(p.x * 37 + Math.sin(p.y * 29) * 1.4) * Math.sin(p.y * 33 + p.z * 21) * 0.12;
    if (Math.abs(p.x) < 0.16 && p.y > 0.4 && p.y < 0.93 && p.z > -0.05) c.lerp(lt, smooth(0.35, 0.9, n.z + w) * 0.85);
    c.lerp(dk, smooth(0.35, 1, -n.z + w) * 0.45);
    if (p.y > 1.08) c.lerp(dk, smooth(1.1, 1.16, p.y + w * 0.15) * 0.8);
    if (Math.abs(p.x) > 0.16 && p.y < 0.6) c.lerp(dk, smooth(0.6, 0.4, p.y) * 0.5);
  };
  return s;
}
function hand(s: Sculpt, b: string, f: string, w: V3, q: number, S: string, D: string): void {
  const o = { col: S, rough: 0.7, fur: 0 };
  s.ell(b, [w[0], w[1] - 0.04, w[2] + 0.01], [0.021, 0.042, 0.032], { ...o, k: 0.02 });
  for (let i = 0; i < 4; i++) {
    const z = w[2] - 0.018 + i * 0.0185;
    const l = [0.055, 0.066, 0.064, 0.05][i];
    s.cap(f, [w[0], w[1] - 0.066, z], [w[0] - q * 0.006, w[1] - 0.072 - l * 0.6, z + 0.003], 0.0098, 0.009, { ...o, k: 0.006 });
    s.cap(f, [w[0] - q * 0.006, w[1] - 0.072 - l * 0.6, z + 0.003], [w[0] - q * 0.018, w[1] - 0.072 - l, z + 0.005], 0.009, 0.0068, { ...o, k: 0.006 });
    s.ell(f, [w[0] - q * 0.012, w[1] - 0.075 - l, z + 0.005], [0.003, 0.006, 0.005], { col: D, rough: 0.3, k: 0.002 });
  }
  s.cap(b, [w[0] - q * 0.004, w[1] - 0.03, w[2] + 0.03], [w[0] - q * 0.018, w[1] - 0.066, w[2] + 0.058], 0.0105, 0.0075, { ...o, k: 0.01 });
}
function foot(s: Sculpt, b: string, t: string, w: V3, q: number, S: string, D: string): void {
  const o = { col: S, rough: 0.7, fur: 0 };
  s.cap(b, [w[0], w[1] - 0.025, w[2] - 0.015], [w[0] + q * 0.003, 0.022, w[2] + 0.1], 0.03, 0.028, { ...o, k: 0.02, flat: [[0, 1, 0.1], 0.72] });
  for (let i = 0; i < 4; i++) {
    const x = w[0] + q * (-0.014 + i * 0.0165);
    s.cap(t, [x, 0.02, w[2] + 0.108], [x + q * 0.003, 0.0145, w[2] + 0.16 - i * 0.007], 0.0105, 0.0085, { ...o, k: 0.006 });
    s.ell(t, [x + q * 0.003, 0.021, w[2] + 0.165 - i * 0.007], [0.005, 0.003, 0.0055], { col: D, rough: 0.3, k: 0.002 });
  }
  // dedão que agarra
  s.cap(b, [w[0] - q * 0.022, 0.022, w[2] + 0.045], [w[0] - q * 0.052, 0.015, w[2] + 0.098], 0.0125, 0.0095, { ...o, k: 0.012 });
}

const _T = new THREE.Vector3();
const _P = new THREE.Vector3();
const _Q = new THREE.Quaternion();
const _E = new THREE.Euler();
const qe = (x: number, y = 0, z = 0) => _Q.setFromEuler(_E.set(x, y, z, 'YXZ'));

export class Monkey extends Creature {
  /** o que está na mão direita */
  readonly hold = new THREE.Group();
  /** verdadeiro por um quadro: acabou de soltar o que jogou */
  released = false;
  /** raio do tronco/galho que agarra (m do jogo) */
  grip = 0.16;
  /** subida (m/s do jogo) quando act = 'climb' */
  climbV = 0;
  private tl = Array.from({ length: TAILN }, () => new Spring(0, 38, 5));
  private hb = new Spring(0, 90, 11);
  private o: [number, number, number] = [0, 0, 0];
  private a0 = -1;
  constructor(sp: Species, tier: Tier, look?: string) {
    super(sp, tier, look);
    this.rig.b('fiR').add(this.hold);
    this.hold.position.set(0.045, -0.035, 0.01);
  }
  protected pose(dt: number, lx: number, ly: number): void {
    const R = this.rig;
    const t = this.t;
    const dead = this.w('dead');
    const sit = Math.max(this.w('sit'), this.w('sleep'), dead * 0.0);
    const climb = this.w('climb');
    const hang = this.w('hang');
    const guard = Math.max(this.w('guard'), this.w('alert'));
    const eat = this.w('eat');
    const stun = this.w('stun');
    const air = clamp(climb + hang);
    const v = this.speed;
    const mv = smooth(0.08, 0.5, v) * (1 - air) * (1 - dead);
    const run = smooth(1.6, 3.4, v) * mv;
    const a = this.atk;
    // arremesso (sentado/pendurado) ou pancada com os dois braços (no chão)
    const thr = sit > 0.5 || air > 0.5;
    const wind = a >= 0 ? smooth(0, 0.35, a) * (1 - smooth(0.42, 0.56, a)) : 0;
    const go = a >= 0 ? smooth(0.42, 0.56, a) * (1 - smooth(0.72, 1, a)) : 0;
    this.released = thr && this.a0 >= 0 && this.a0 < 0.5 && a >= 0.5;
    if (this.released) this.hold.visible = false;
    if (a < 0 || a < 0.4) this.hold.visible = true;
    this.a0 = a;
    const flinch = Math.sin(Math.min(1, this.hit) * Math.PI) * (1 - dead);
    /* de quatro quando anda; em pé na ameaça e no ataque */
    const up = clamp(guard + (a >= 0 && !thr ? 1 : 0)) * (1 - mv * 0.4);
    const quad = clamp((mv + (1 - mv) * 0.92) * (1 - sit) * (1 - air) * (1 - up) * (1 - dead) * (1 - eat * 0.6));
    const half = 0.12 + 0.2 * run;
    const duty = 0.6 - 0.2 * run;
    this.cyc += climb > 0.5 ? (dt * Math.abs(this.climbV)) / this.scale / 0.44 : (dt * v * duty) / (2 * half);
    const ph = this.cyc;
    const s1 = Math.sin(ph * Math.PI * 2);
    const br = Math.sin(t * 2);

    const root = R.bones[0];
    root.quaternion.copy(qe(dead * -1.5, 0, 0));
    root.position.set(0, dead * 0.1, 0);
    const hips = R.b('hips');
    const squat = eat * (1 - sit) * 0.2;
    hips.position.y += -quad * 0.055 - sit * 0.345 - squat - go * (thr ? 0 : 0.08) + wind * (thr ? 0 : 0.03) + br * 0.004 + mv * (Math.abs(s1) * 0.025 + run * 0.05 * Math.sin(ph * Math.PI * 2 + 1)) - flinch * 0.06;
    hips.position.z += -quad * 0.14 - sit * 0.02 + climb * -0.02 - flinch * 0.05 + (thr ? 0 : go * 0.08);
    if (climb > 0) hips.position.z += climb * 0.0;
    const lean = quad * 0.98 + sit * 0.1 + squat * 1.2 + climb * 0.08 + (thr ? -wind * 0.18 + go * 0.35 : -wind * 0.25 + go * 0.75) + stun * 0.1;
    R.rot('hips', lean * 0.55, 0.06 * s1 * mv, stun * Math.sin(t * 5) * 0.12 + climb * 0.1 * s1);
    R.rot('spine', lean * 0.3 + br * 0.012 + run * 0.18 * Math.sin(ph * Math.PI * 2), thr ? (wind * 0.35 - go * 0.45) : -0.08 * s1 * mv, 0);
    R.rot('chest', lean * 0.15 - br * 0.012 + sit * 0.12, thr ? wind * 0.4 - go * 0.55 : 0, climb * -0.14 * s1);
    const h = this.hb.to(flinch * 0.5 + mv * 0.05 * Math.cos(ph * Math.PI * 4), dt);
    const chew = eat * Math.max(0, Math.sin(t * 11));
    R.rot('neck', -lean * 0.5 - climb * 0.25 - h * 0.5, lx * 0.4 + (thr ? go * 0.5 - wind * 0.4 : 0), 0);
    const peer = Math.sin(t * 0.6) * 0.3 * (1 - mv) * (1 - up) * (1 - eat);
    R.rot('head', -lean * 0.42 - ly * 0.8 - climb * 0.3 + eat * 0.15 - h * 0.4 + this.w('sleep') * 0.5, lx * 0.6 + peer + (thr ? go * 0.4 - wind * 0.3 : 0), Math.sin(t * 0.43) * 0.08 * (1 - mv) + stun * Math.sin(t * 5 + 1) * 0.3);
    R.rot('jaw', chew * 0.18 + guard * (0.18 + 0.14 * Math.max(0, Math.sin(t * 8))) + (wind + go) * 0.35 + flinch * 0.4 + stun * 0.15, 0, 0);
    R.rot('lidL', this.blink * 1.7 + stun * 0.4 - guard * 0.15, 0, 0);
    R.rot('lidR', this.blink * 1.7 + stun * 0.4 - guard * 0.15, 0, 0);
    /* rabo: onda que corre até a ponta; enrola para baixo no galho, sobe andando */
    for (let i = 0; i < TAILN; i++) {
      const f = i / (TAILN - 1);
      const w = Math.sin(t * (1.6 + mv * 3) - i * 0.75) * (0.06 + 0.1 * f) + clamp(this.turn * -0.05, -0.2, 0.2);
      const y = this.tl[i].to(w, dt);
      const x = quad * (i === 0 ? 0.25 : 0.05 * f) - sit * (i === 0 ? -0.9 : i < 3 ? 0.18 : -0.62) + climb * (i === 0 ? 0.35 : -0.22 * f) + hang * (i < 3 ? -0.1 : 0.7) + Math.sin(t * 0.9 - i * 0.5) * 0.05;
      R.rot('t' + i, x, y, 0);
    }
    R.solve();

    const g = this.grip / this.scale;
    (['L', 'R'] as const).forEach((n, i) => {
      const q = i ? -1 : 1;
      const au = R.i('au' + n);
      const al = R.i('al' + n);
      const ah = R.i('ah' + n);
      const lu = R.i('lu' + n);
      const ll = R.i('ll' + n);
      const lf = R.i('lf' + n);
      /* ---- mão ---- */
      const S = R.P[au];
      const T = _T.copy(R.rest[ah]);
      let hx = 0;
      let hy = 0;
      let hz = 0;
      let curl = 0.25;
      // solto ao lado do corpo, balançando
      T.y += R.P[au].y - R.rest[au].y;
      T.z += R.P[au].z - R.rest[au].z + Math.sin(t * 1.3 + i * 2) * 0.012;
      if (quad > 0) {
        step(ph + (i ? 0.5 : 0) + 0.25 + 0.2 * run, duty, this.o);
        const gz = 0.36 + this.o[0] * half * mv;
        T.lerp(_P.set(q * 0.135, 0.085 + this.o[1] * (0.07 + run * 0.07) * mv, gz), quad);
        hx = quad * (-0.35 + this.o[1] * 0.9 * mv);
        curl = 0.25 - quad * 0.1;
      }
      if (sit > 0) {
        T.lerp(_P.set(q * (0.135 + 0.01 * Math.sin(t + i)), 0.19, 0.2), sit * (1 - eat));
        hx += sit * -0.9;
        curl += sit * 0.4;
      }
      if (eat > 0 && (i === 1 || Math.sin(t * 0.7) > 0)) {
        // leva a comida à boca
        const u = smooth(-0.3, 0.6, Math.sin(t * 2.4 + i));
        _P.copy(R.P[R.i('jaw')]);
        _P.x += q * 0.035;
        _P.z += 0.1 - (1 - u) * -0.06;
        _P.y -= 0.02 + (1 - u) * 0.16;
        T.lerp(_P, eat);
        hx += eat * -2.1;
        curl += eat * 0.7;
      }
      if (guard > 0) {
        T.lerp(_P.set(q * (0.27 + 0.03 * Math.sin(t * 9 + i * Math.PI)), S.y + 0.12 + 0.1 * Math.sin(t * 9 + i * Math.PI), 0.16), guard * (a >= 0 ? 0 : 1));
        hx += guard * -2.4;
        curl += guard * 0.6;
      }
      if (climb > 0) {
        const c = ph + (i ? 0.5 : 0);
        const u = c - Math.floor(c);
        // sobe a mão rápido e puxa devagar
        const y = u < 0.35 ? Math.sin((u / 0.35 - 0.5) * Math.PI) : 1 - ((u - 0.35) / 0.65) * 2;
        T.lerp(_P.set(q * g * 0.75, S.y + 0.14 + y * 0.13, 0.3 - g * 0.2 - (u < 0.35 ? Math.sin((u / 0.35) * Math.PI) * 0.06 : 0)), climb);
        hx += climb * -2.6;
        hz += climb * q * 0.5;
        curl += climb * 0.55;
      }
      if (hang > 0) {
        T.lerp(_P.set(q * 0.09, S.y + 0.42, 0.02), hang * (thr && i === 1 && a >= 0 ? 1 - wind - go : 1));
        hx += hang * 3.0;
        curl += hang * 1.1;
      }
      if (a >= 0) {
        if (thr) {
          if (i === 1) {
            T.lerp(_P.set(-0.24, S.y + 0.2, S.z - 0.2), wind);
            T.lerp(_P.set(-0.1, S.y + 0.1, S.z + 0.42), go);
            hx = -2.6 * wind - 1.1 * go;
            curl = 1.1 * wind + 0.05 * go;
          }
        } else {
          T.lerp(_P.set(q * 0.12, S.y + 0.4, S.z + 0.02), wind);
          T.lerp(_P.set(q * 0.1, 0.32, S.z + 0.34), go);
          hx = -2.9 * wind - 0.9 * go;
          curl = 1.2;
        }
      }
      if (dead > 0) T.lerp(_P.set(q * 0.34, 0.74, -0.02), dead);
      if (stun > 0) T.y += stun * 0.02 * Math.sin(t * 7 + i);
      R.ik(au, al, ah, T, _P.set(q * 0.55, -0.25, -0.9).normalize());
      R.setQ(ah, qe(hx, hy, hz));
      R.rot('fi' + n, 0, 0, -q * curl * -1);
      /* ---- pé ---- */
      const P = _T.copy(R.rest[lf]);
      let fx = 0;
      step(ph + (i ? 0 : 0.5), duty, this.o);
      P.z += this.o[0] * half * mv - quad * 0.1;
      P.y += this.o[1] * (0.07 + run * 0.06) * mv;
      P.x += q * 0.02 * quad;
      fx = this.o[1] * 0.8 * mv;
      if (sit > 0) {
        // no galho: pés agarrados na frente, joelhos altos
        P.lerp(_P.set(q * 0.12, 0.055, 0.2), sit);
      }
      if (climb > 0) {
        const c = ph + (i ? 0 : 0.5);
        const u = c - Math.floor(c);
        const y = u < 0.35 ? Math.sin((u / 0.35 - 0.5) * Math.PI) : 1 - ((u - 0.35) / 0.65) * 2;
        P.lerp(_P.set(q * g * 0.8, 0.17 + y * 0.12, 0.2 - g * 0.2), climb);
        fx += climb * -1.15;
      }
      if (hang > 0) {
        P.lerp(_P.set(q * 0.08, 0.12, 0.1 + Math.sin(t * 1.4 + i) * 0.03), hang);
        fx += hang * 0.6;
      }
      if (dead > 0) P.lerp(_P.set(q * 0.13, 0.07, 0.0), dead);
      R.ik(lu, ll, lf, P, _P.set(q * (0.3 + sit * 0.35 + climb * 0.6 + quad * 0.15), 0.25, 1).normalize());
      R.setQ(lf, qe(fx, q * (0.15 + climb * 0.4), 0));
      R.rot('lt' + n, -fx * 0.4 + sit * 0.35 + climb * 0.5, 0, 0);
    });
  }
}
const mb = { cells: [0.0165, 0.026, 0.045] as [number, number, number], skin: { kind: 'fur' as const, scale: 3.6, furLen: 0.03 }, shells: [6, 10] as [number, number], dist: [8, 20] as [number, number], fine: [[2, 0.09, 0.22, 1.5], [1, 0.95, 1.12, 1.4], [1, -0.02, 0.05, 1.7], [1, 0.22, 0.36, 1.7]] as Species['fine'] };
export const MONKEY: Species = { id: 'macaco', sculpt: () => monkeySculpt(false), ...mb, scale: 1.12 };
export const MONKEY_CHIEF: Species = { id: 'macaco-chefe', sculpt: () => monkeySculpt(true), ...mb, scale: 1.35 };
export const monkey = (tier: Tier, chief = false, look?: string): Monkey => new Monkey(chief ? MONKEY_CHIEF : MONKEY, tier, look);
