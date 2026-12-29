/* ============================================================
 *  GENTE — POSE: poucos números (onde estão mãos, pés, tronco e olhar) viram a rotação de todos os ossos.
 *  Braço e perna se resolvem sozinhos por cinemática inversa, em qualquer altura e barriga. Misturar duas poses é
 *  misturar os números, então a troca de movimento sai macia.
 *  Espaço: metros, no chão entre os pés, frente em +z, esquerda da pessoa em +x.
 * ============================================================ */
import * as THREE from 'three';
import type { Person } from './person';

export type V3 = [number, number, number];
export interface HandP {
  /** punho */
  at: V3;
  /** para onde apontam os dedos */
  dir: V3;
  /** para onde olha a palma */
  palm: V3;
  /** para onde aponta o cotovelo */
  elbow: V3;
  /** dobra de polegar, indicador, médio, anelar, mínimo (0 esticado · 1 fechado) */
  curl: [number, number, number, number, number];
  /** dedos abertos em leque */
  fan: number;
}
export interface FootP {
  at: V3;
  /** giro e ponta (positivo = ponta para baixo) */
  yaw: number;
  tip: number;
  knee: V3;
}
export interface Pose {
  /** deslocamento do quadril */
  hips: V3;
  /** inclinação (frente), giro e tombo do quadril, do tronco, do pescoço e da cabeça */
  hipR: V3;
  spine: V3;
  neck: V3;
  head: V3;
  /** ombro para cima e para a frente */
  shL: [number, number];
  shR: [number, number];
  L: HandP;
  R: HandP;
  fL: FootP;
  fR: FootP;
}
type Tree = number | Tree[] | { [k: string]: Tree };
/** a ← mistura de a com b */
export function mix<T>(a: T, b: T, k: number): T {
  const go = (p: Tree, q: Tree): Tree => {
    if (typeof p === 'number') return p + ((q as number) - p) * k;
    if (Array.isArray(p)) return p.map((v, i) => go(v, (q as Tree[])[i]));
    const o: { [k: string]: Tree } = {};
    for (const n in p) o[n] = go(p[n], (q as { [k: string]: Tree })[n]);
    return o;
  };
  return go(a as unknown as Tree, b as unknown as Tree) as unknown as T;
}

const X = new THREE.Vector3(1, 0, 0);
const v = (a: V3): THREE.Vector3 => new THREE.Vector3(a[0], a[1], a[2]);
const _m = new THREE.Matrix4();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
/** base com x = d e y ≈ h */
function frame(d: THREE.Vector3, h: THREE.Vector3): THREE.Quaternion {
  _a.copy(d).normalize();
  _c.crossVectors(_a, h).normalize();
  _b.crossVectors(_c, _a);
  return new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(_a, _b, _c));
}
/** rotação que leva (d0,h0) em (d1,h1) */
const turn = (d0: THREE.Vector3, h0: THREE.Vector3, d1: THREE.Vector3, h1: THREE.Vector3): THREE.Quaternion => frame(d1, h1).multiply(frame(d0, h0).invert());
/** parte do giro em volta do próprio osso */
function twist(q: THREE.Quaternion, ax: THREE.Vector3): THREE.Quaternion {
  const p = q.x * ax.x + q.y * ax.y + q.z * ax.z;
  const t = new THREE.Quaternion(ax.x * p, ax.y * p, ax.z * p, q.w);
  return t.lengthSq() < 1e-8 ? t.identity() : t.normalize();
}
const I = new THREE.Quaternion();

interface Limb {
  l1: number;
  l2: number;
  d1: THREE.Vector3;
  d2: THREE.Vector3;
  h: THREE.Vector3;
}
/** medidas da pessoa que as poses usam */
export interface Metrics {
  hipY: number;
  /** meia largura por fora, na altura das mãos */
  side: number;
  /** barriga: até onde vai para a frente */
  front: number;
  shoulder: V3;
  arm: number;
  leg: number;
  ankle: number;
  k: number;
}
interface HandR {
  dir: THREE.Vector3;
  palm: THREE.Vector3;
  fin: { n: string; ax: THREE.Vector3; fan: THREE.Vector3 }[][];
}
export class Rig {
  readonly m: Metrics;
  private w: Record<string, THREE.Quaternion> = {};
  private arm: Record<'L' | 'R', Limb>;
  private leg: Record<'L' | 'R', Limb>;
  private hand: Record<'L' | 'R', HandR>;
  constructor(private p: Person) {
    const J = (n: string): THREE.Vector3 => v(p.joint[n].at);
    const limb = (a: string, b: string, c: string, fallback: THREE.Vector3): Limb => {
      const [A, B, C] = [J(a), J(b), J(c)];
      const d1 = B.clone().sub(A), d2 = C.clone().sub(B);
      const l1 = d1.length(), l2 = d2.length();
      d1.normalize();
      d2.normalize();
      const h = new THREE.Vector3().crossVectors(d1, d2);
      if (h.length() < 0.06 || h.dot(fallback) < 0) h.copy(fallback);
      h.addScaledVector(d1, -h.dot(d1));
      return { l1, l2, d1, d2, h: h.normalize() };
    };
    // eixo do cotovelo no repouso: antebraço dobra para a frente
    this.arm = { L: limb('armL', 'foreL', 'handL', new THREE.Vector3(-0.6, -0.7, 0)), R: limb('armR', 'foreR', 'handR', new THREE.Vector3(-0.6, 0.7, 0)) };
    this.leg = { L: limb('legL', 'calfL', 'footL', X), R: limb('legR', 'calfR', 'footR', X) };
    const hd = (s: 'L' | 'R'): HandR => {
      const w = J('hand' + s);
      const dir = J('f31' + s).sub(w).normalize();
      const across = J('f21' + s).sub(J('f51' + s)).normalize(); // do mínimo ao indicador
      const palm = new THREE.Vector3().crossVectors(across, dir).normalize();
      if (palm.y > 0) palm.negate(); // no repouso a palma olha para baixo
      const fin = [1, 2, 3, 4, 5].map((f) =>
        [1, 2, 3].map((k) => {
          const j = p.joint[`f${f}${k}${s}`];
          const d = v(j.tip).sub(v(j.at)).normalize();
          // polegar fecha atravessando a palma; os outros, para a palma
          const to = f === 1 ? palm.clone().multiplyScalar(k === 1 ? 0.55 : 0.35).addScaledVector(across, -0.75).normalize() : palm;
          return { n: j.n, ax: new THREE.Vector3().crossVectors(d, to).normalize(), fan: palm.clone() };
        }),
      );
      return { dir, palm, fin };
    };
    this.hand = { L: hd('L'), R: hd('R') };
    // largura e barriga medidas na malha
    const hipY = J('legL').y;
    let side = 0.1, front = 0.05;
    for (const q of p.shape.parts) {
      if (q.kind !== 0 || q.id === 'cap' || q.id === 'shoes') continue;
      for (let i = 0; i < q.pos.length; i += 3) {
        const y = q.pos[i + 1];
        const x = Math.abs(q.pos[i]);
        if (y > hipY - 0.12 && y < hipY + 0.08 && x < 0.32) side = Math.max(side, x);
        if (y > hipY - 0.02 && y < hipY + 0.35 && x < 0.1) front = Math.max(front, q.pos[i + 2]);
      }
    }
    this.m = { hipY: J('hips').y, side, front, shoulder: p.joint.armL.at, arm: this.arm.L.l1 + this.arm.L.l2, leg: this.leg.L.l1 + this.leg.L.l2, ankle: J('footL').y, k: p.look.height / 1.75 };
  }
  private set(n: string, par: string, world: THREE.Quaternion): void {
    this.w[n] = world;
    this.p.bone[n].quaternion.copy(this.w[par] ?? I).invert().multiply(world);
  }
  private eul(r: V3, k = 1): THREE.Quaternion {
    return new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * k, r[1] * k, r[2] * k, 'YXZ'));
  }
  /** dois ossos até o alvo, com o cotovelo (ou joelho) virado para `pole` */
  private solve(l: Limb, from: THREE.Vector3, to: THREE.Vector3, pole: THREE.Vector3): [THREE.Quaternion, THREE.Quaternion] {
    const d = to.clone().sub(from);
    const L = Math.min(l.l1 + l.l2 - 0.002, Math.max(Math.abs(l.l1 - l.l2) + 0.01, d.length()));
    d.normalize();
    const al = Math.acos(Math.min(1, Math.max(-1, (l.l1 * l.l1 + L * L - l.l2 * l.l2) / (2 * l.l1 * L))));
    const side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    const u = d.clone().multiplyScalar(Math.cos(al)).addScaledVector(side, Math.sin(al));
    const f = from.clone().addScaledVector(d, L).sub(from.clone().addScaledVector(u, l.l1)).normalize();
    // eixo da dobra: o mesmo mesmo com o braço quase esticado
    const h = new THREE.Vector3().crossVectors(side, d).normalize();
    return [turn(l.d1, l.h, u, h), turn(l.d2, l.h, f, h)];
  }
  apply(q: Pose): void {
    const p = this.p;
    const B = p.bone;
    B.hips.position.copy(v(p.joint.hips.at)).add(v(q.hips));
    const h = this.eul(q.hipR);
    this.w = { hips: h };
    B.hips.quaternion.copy(h);
    const s1 = h.clone().multiply(this.eul(q.spine, 0.36));
    this.set('spine', 'hips', s1);
    const s2 = s1.clone().multiply(this.eul(q.spine, 0.34));
    this.set('spine2', 'spine', s2);
    const s3 = s2.clone().multiply(this.eul(q.spine, 0.3));
    this.set('chest', 'spine2', s3);
    const n1 = s3.clone().multiply(this.eul(q.neck, 0.5));
    this.set('neck', 'chest', n1);
    const n2 = n1.clone().multiply(this.eul(q.neck, 0.5));
    this.set('neck2', 'neck', n2);
    this.set('head', 'neck2', n2.clone().multiply(this.eul(q.head)));
    for (const s of ['L', 'R'] as const) {
      const g = s === 'L' ? 1 : -1;
      const c = q[`sh${s}`];
      const cq = s3.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -c[1] * g, c[0] * g)));
      this.set('clav' + s, 'chest', cq);
      const H = q[s];
      const l = this.arm[s];
      const [u, f] = this.solve(l, this.point('arm' + s), v(H.at), v(H.elbow));
      // a carne do ombro gira menos que o osso
      const rel = cq.clone().invert().multiply(u);
      const tw = twist(rel, l.d1);
      const half = rel.clone().multiply(tw.clone().invert()).multiply(new THREE.Quaternion().slerp(tw, 0.35));
      this.set('arm' + s, 'clav' + s, cq.clone().multiply(half));
      this.set('armT' + s, 'arm' + s, u);
      const hw = turn(this.hand[s].dir, this.hand[s].palm, v(H.dir), v(H.palm));
      // o antebraço torce aos poucos do cotovelo ao punho
      const ft = twist(f.clone().invert().multiply(hw), l.d2);
      this.set('fore' + s, 'arm' + s, f.clone().multiply(new THREE.Quaternion().slerp(ft, 0.18)));
      // a posição do antebraço nasce de `arm`, que gira menos: corrige para o cotovelo ficar no lugar
      this.set('foreT' + s, 'fore' + s, f.clone().multiply(new THREE.Quaternion().slerp(ft, 0.68)));
      this.set('hand' + s, 'fore' + s, hw);
      this.hand[s].fin.forEach((fin, i) =>
        fin.forEach((j, k) => {
          const c0 = H.curl[i];
          const b = B[j.n].quaternion.setFromAxisAngle(j.ax, i === 0 ? c0 * [0.5, 0.75, 0.9][k] : c0 * [1.35, 1.65, 1.1][k]);
          if (k === 0 && i > 0) b.premultiply(new THREE.Quaternion().setFromAxisAngle(j.fan, H.fan * (i - 2.4) * 0.09 * -g));
        }),
      );
      const F = q[`f${s}`];
      const [t, k2] = this.solve(this.leg[s], this.point('leg' + s), v(F.at), v(F.knee));
      this.set('leg' + s, 'hips', t);
      this.set('calf' + s, 'leg' + s, k2);
      this.set('foot' + s, 'calf' + s, new THREE.Quaternion().setFromEuler(new THREE.Euler(F.tip, F.yaw, 0, 'YXZ')));
      // dedos do pé ficam no chão quando o calcanhar sobe
      this.set('toe' + s, 'foot' + s, new THREE.Quaternion().setFromEuler(new THREE.Euler(F.tip > 0 ? F.tip * 0.2 : F.tip, F.yaw, 0, 'YXZ')));
    }
  }
  /** onde está a junta agora (no chão da pessoa) */
  point(n: string): THREE.Vector3 {
    const o = new THREE.Vector3();
    for (let j = this.p.joint[n]; j; j = this.p.shape.joints[j.p]) {
      if (j.n !== n) o.applyQuaternion(this.p.bone[j.n].quaternion);
      o.add(this.p.bone[j.n].position);
    }
    return o;
  }
}
