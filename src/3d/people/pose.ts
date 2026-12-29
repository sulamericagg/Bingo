/* ============================================================
 *  GENTE — POSE: poucos números (onde estão mãos, pés, tronco e olhar) viram a rotação de todos os ossos.
 *  Braço e perna se resolvem sozinhos por cinemática inversa, em qualquer altura e barriga. Misturar duas poses é
 *  misturar os números, então a troca de movimento sai macia.
 *  Espaço: metros, no chão entre os pés, frente em +z, esquerda da pessoa em +x.
 * ============================================================ */
import * as THREE from 'three';
import { cabo, Dedos, type Sdf } from './dedos';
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
  /** quanto cada dedo fecha até encostar na barra (0 usa `curl`) */
  hold: number;
  /** barra na mão (aro do volante): ponto do meio, sentido do polegar e raio. A mão gira em volta dela até o pulso ficar em linha com o braço */
  bar?: { c: V3; t: V3; rim: number };
  /** o que a mão toca, para o dedo parar na superfície (dedos.ts). Sem isso, vale a barra */
  forma?: Sdf;
  /** dedão posto à mão em vez de procurado: giro em volta da palma e dobra das três juntas */
  dedao?: [number, number, number, number];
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
    if (typeof p === 'function') return p;
    if (typeof p === 'number') return p + ((q as number) - p) * k;
    if (Array.isArray(p)) return p.map((v, i) => go(v, (q as Tree[])[i]));
    const o: { [k: string]: Tree } = {};
    const r = q as { [k: string]: Tree };
    for (const n in { ...p, ...r }) o[n] = p[n] === undefined ? r[n] : r[n] === undefined ? p[n] : go(p[n], r[n]);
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
  /** do punho ao meio dos nós dos dedos: ao longo da mão e para a palma */
  kn: [number, number];
}
interface HandR {
  /** punho no repouso e grossura do dedo */
  w: THREE.Vector3;
  rf: number;
  dir: THREE.Vector3;
  palm: THREE.Vector3;
  fin: { n: string; ax: THREE.Vector3; fan: THREE.Vector3; at: THREE.Vector3; d: THREE.Vector3 }[][];
}
/** até onde cada junta do polegar dobra */
const TOP = [0.8, 0.7, 0.8];
interface Grip {
  curl: number[][];
  /** abertura do polegar */
  thumb: THREE.Quaternion;
  /** os outros quatro viram um pouco de lado para cruzar o aro */
  fan: number;
}
export class Rig {
  readonly m: Metrics;
  /** mão vista de perto: dedo com colisão (dedos.ts). Desligado, a pega é a de sempre, guardada por ângulo */
  dedos: Dedos | null = null;
  /** acerta só o braço (quem chama vai mexer no corpo e pedir de novo) */
  rascunho = false;
  tatil(): void {
    this.dedos ??= new Dedos(this.p, this.hand);
  }
  private w: Record<string, THREE.Quaternion> = {};
  private arm: Record<'L' | 'R', Limb>;
  private leg: Record<'L' | 'R', Limb>;
  hand: Record<'L' | 'R', HandR>;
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
          return { n: j.n, ax: new THREE.Vector3().crossVectors(d, to).normalize(), fan: palm.clone(), at: v(j.at), d: v(j.tip).sub(v(j.at)) };
        }),
      );
      // grossura do dedo medida na malha
      let sum = 0, cnt = 0;
      const hm = p.shape.parts.find((q) => q.id === 'hands');
      const bones = new Map([2, 3, 4, 5].map((f) => [p.shape.joints.indexOf(p.joint[`f${f}2${s}`]), fin[f - 1][1]]));
      if (hm) for (let i = 0; i < hm.pos.length / 3; i++) {
        const b = bones.get(hm.si[i * 4]);
        if (!b || hm.sw[i * 4] < 230) continue;
        const e = new THREE.Vector3(hm.pos[i * 3], hm.pos[i * 3 + 1], hm.pos[i * 3 + 2]).sub(b.at);
        sum += e.cross(b.d).length() / b.d.length();
        cnt++;
      }
      return { dir, palm, fin, w, rf: cnt ? sum / cnt : 0.009 };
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
    const w = J('handL');
    const mid = [2, 3, 4, 5].reduce((a, f) => a.add(J(`f${f}1L`).sub(w)), new THREE.Vector3()).multiplyScalar(0.25);
    this.m = { kn: [mid.dot(this.hand.L.dir), mid.dot(this.hand.L.palm)], hipY: J('hips').y, side, front, shoulder: p.joint.armL.at, arm: this.arm.L.l1 + this.arm.L.l2, leg: this.leg.L.l1 + this.leg.L.l2, ankle: J('footL').y, k: p.look.height / 1.75 };
  }
  /** último punho resolvido e dobra do pulso (rad), por lado */
  readonly last: Record<'L' | 'R', { at: V3; dir: V3; palm: V3; bend: number }> = { L: { at: [0, 0, 0], dir: [0, 0, 1], palm: [0, -1, 0], bend: 0 }, R: { at: [0, 0, 0], dir: [0, 0, 1], palm: [0, -1, 0], bend: 0 } };
  /** segurar uma barra: gira a mão em volta dela até alinhar com o antebraço; o que sobra vira inclinação da mão, não dobra de pulso */
  private onBar(s: 'L' | 'R', H: HandP, from: THREE.Vector3): { at: THREE.Vector3; dir: THREE.Vector3; palm: THREE.Vector3 } {
    const b = H.bar!, R = this.hand[s];
    const T = v(b.t).normalize(), c = v(b.c);
    const nom = v(H.dir);
    nom.addScaledVector(T, -nom.dot(T)).normalize();
    const side = Math.sign(new THREE.Vector3().crossVectors(T, nom).dot(v(H.palm))) || 1;
    const on = this.m.kn[0] + 0.01, off = this.m.kn[1] + b.rim + R.rf * 1.25;
    const dir = nom.clone(), palm = new THREE.Vector3(), at = new THREE.Vector3(), flat = nom.clone();
    let lean = 0;
    for (let n = 0; ; n++) {
      palm.crossVectors(T, flat).multiplyScalar(side);
      dir.copy(flat).multiplyScalar(Math.cos(lean)).addScaledVector(T, Math.sin(lean));
      at.copy(c).addScaledVector(dir, -on).addScaledVector(palm, -off);
      if (n === 5) break;
      const f = this.solve(this.arm[s], from, at, v(H.elbow))[1];
      const fd = this.arm[s].d2.clone().applyQuaternion(f);
      const lat = Math.asin(Math.max(-1, Math.min(1, fd.dot(T))));
      lean = Math.max(-0.58, Math.min(0.58, lat * 0.92));
      fd.addScaledVector(T, -fd.dot(T)).normalize();
      // no máximo uns 50 graus em volta do aro a partir da pega normal
      const a = Math.atan2(new THREE.Vector3().crossVectors(nom, fd).dot(T), nom.dot(fd));
      flat.copy(nom).applyAxisAngle(T, Math.max(-0.9, Math.min(0.9, a)));
    }
    return { at, dir, palm };
  }
  private kept = new Map<string, Grip>();
  private grip: Record<'L' | 'R', Grip | null> = { L: null, R: null };
  /** fecha cada dedo, junta por junta, até a carne encostar na barra */
  private wrap(s: 'L' | 'R', c: THREE.Vector3, t: THREE.Vector3, rim: number): Grip {
    const R = this.hand[s];
    // só muda com a inclinação da mão no aro: guarda pronto
    const key = `${s}${Math.round(t.dot(R.dir) * 40)}|${Math.round(rim * 2000)}`;
    const old = this.kept.get(key);
    if (old) return old;
    const pt = new THREE.Vector3(), q = new THREE.Quaternion(), r = new THREE.Quaternion(), d = new THREE.Vector3();
    const gap = (p0: THREE.Vector3, dd: THREE.Vector3, from = 1): number => {
      let m = 9;
      for (let i = from; i <= 6; i++) {
        pt.copy(p0).addScaledVector(dd, i / 6).sub(c);
        m = Math.min(m, Math.sqrt(Math.max(0, pt.lengthSq() - pt.dot(t) ** 2)));
      }
      return m;
    };
    // mão inclinada no aro: os dedos viram de lado para dar a volta nele, não para correr por cima
    const across = new THREE.Vector3().crossVectors(t, R.palm).normalize();
    if (across.dot(R.dir) < 0) across.negate();
    const fan = Math.max(-0.28, Math.min(0.28, 0.55 * Math.atan2(d.crossVectors(R.dir, across).dot(R.palm), R.dir.dot(across))));
    const curl = R.fin.map((fin, i) => {
      if (i === 0) return [0, 0, 0];
      // a polpa do dedo cede uns 4 mm; quem segura nunca deixa dedo esticado
      const need = rim + R.rf * (i === 4 ? 0.86 : 0.96) - 0.004;
      const least = [0.12, 0.6, 0.42];
      const top = [1.45, 1.75, 1.2];
      const P = fin[0].at.clone();
      q.setFromAxisAngle(R.palm, fan);
      return fin.map((j, k) => {
        const g = (a: number): number => gap(P, d.copy(j.d).applyQuaternion(r.setFromAxisAngle(j.ax, a)).applyQuaternion(q), 3);
        let a = -0.15;
        const st = 0.07;
        while (a < top[k] && g(a + st) > need) a += st;
        if (a < top[k]) { let lo = a, hi = a + st; for (let n = 0; n < 5; n++) { const m = (lo + hi) / 2; if (g(m) > need) lo = m; else hi = m; } a = lo; }
        a = Math.max(least[k], Math.min(a, top[k]));
        q.multiply(r.setFromAxisAngle(j.ax, a));
        if (fin[k + 1]) P.add(d.copy(fin[k + 1].at).sub(j.at).applyQuaternion(q));
        return a;
      });
    });
    // polegar: deitado no aro pelo lado do motorista, quase reto. Procura a posição que encosta sem furar
    const th = R.fin[0], need = rim + R.rf * 1.02;
    const up = t.clone().multiplyScalar(Math.sign(t.dot(th[1].d)) || 1);
    const dn = th.map((j) => j.d.length());
    const q0 = new THREE.Quaternion(), P = new THREE.Vector3();
    const cost = ([sw, a0, a1, a2]: number[]): number => {
      q0.setFromAxisAngle(R.palm, sw);
      P.copy(th[0].at);
      let e = 0.15 * sw * sw + 0.15 * a0 * a0 + 0.4 * (a1 - 0.25) ** 2 + 0.4 * (a2 - 0.35) ** 2;
      [a0, a1, a2].forEach((a, k) => {
        e += 40 * (Math.max(0, a - TOP[k]) ** 2 + Math.max(0, -0.2 - a) ** 2);
        q0.multiply(r.setFromAxisAngle(th[k].ax, a));
        d.copy(th[k].d).applyQuaternion(q0);
        // a base do polegar é a carne da palma: pode apertar o aro
        const g = gap(P, d) - need;
        P.add(d);
        if (k === 0) return;
        e += g < 0 ? 260 * -g : (k === 2 ? 190 : 60) * g;
        e += (k === 2 ? 0.7 : 0.3) * (1 - d.dot(up) / dn[k]);
      });
      return e;
    };
    let pick: number[] = [], top = 1e9;
    // três partidas: com a mão inclinada, a procura a partir do repouso para num lugar ruim
    for (const s0 of [0, 0.7, -0.7]) {
      const p = [s0, 0.1, 0.18, 0.2];
      let best = cost(p);
      for (let st = 0.4; st > 0.02; st *= 0.6)
        for (let n = 0; n < 2; n++)
          for (let k = 0; k < 4; k++)
            for (const g of [st, -st]) {
              p[k] += g;
              const e = cost(p);
              if (e < best) best = e; else p[k] -= g;
            }
      if (best < top) { top = best; pick = p; }
    }
    curl[0] = [pick[1], pick[2], pick[3]];
    const o = { curl, thumb: new THREE.Quaternion().setFromAxisAngle(R.palm, pick[0]), fan };
    this.kept.set(key, o);
    return o;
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
      const from = this.point('arm' + s);
      const G = H.bar ? this.onBar(s, H, from) : { at: v(H.at), dir: v(H.dir).normalize(), palm: v(H.palm) };
      let [u, f] = this.solve(l, from, G.at, v(H.elbow));
      const dd = this.dedos;
      const forma = dd ? (H.forma ?? (H.bar ? cabo(H.bar.c, H.bar.t, H.bar.rim) : null)) : null;
      if (dd && forma && H.hold > 0.001) {
        // a palma encosta e nunca entra: quem cede é a mão inteira
        const q0 = turn(this.hand[s].dir, this.hand[s].palm, G.dir, G.palm), e = new THREE.Vector3();
        for (let n = 0; n < 4; n++) {
          if (Math.abs(dd.palma(s, G.at, q0, forma, H.hold > 0.95 ? 0.9 : 0, e)) < 0.0009 || e.lengthSq() < 1e-8) break;
          G.at.add(e);
        }
        [u, f] = this.solve(l, from, G.at, v(H.elbow));
      }
      // a carne do ombro gira menos que o osso
      const rel = cq.clone().invert().multiply(u);
      const tw = twist(rel, l.d1);
      const half = rel.clone().multiply(tw.clone().invert()).multiply(new THREE.Quaternion().slerp(tw, 0.35));
      this.set('arm' + s, 'clav' + s, cq.clone().multiply(half));
      this.set('armT' + s, 'arm' + s, u);
      const hw = turn(this.hand[s].dir, this.hand[s].palm, G.dir, G.palm);
      const fd = l.d2.clone().applyQuaternion(f);
      this.last[s] = { at: G.at.toArray(), dir: G.dir.toArray(), palm: G.palm.toArray(), bend: fd.angleTo(G.dir) };
      let W: Grip | null = null;
      if (H.bar && H.hold > 0.001 && !forma) {
        const iv = hw.clone().invert();
        // a barra vista pela mão no repouso; o punho de verdade pode ter parado antes do alvo
        W = this.wrap(s, v(H.bar.c).sub(G.at).applyQuaternion(iv).add(this.hand[s].w), v(H.bar.t).normalize().applyQuaternion(iv), H.bar.rim);
        // a pega muda aos poucos: sem pulo de dedo quando a mão inclina
        const w0 = this.grip[s];
        if (w0 && H.hold > 0.3) {
          for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) w0.curl[i][k] += (W.curl[i][k] - w0.curl[i][k]) * 0.2;
          w0.thumb.slerp(W.thumb, 0.2);
          w0.fan += (W.fan - w0.fan) * 0.2;
          W = w0;
        } else this.grip[s] = W = { curl: W.curl.map((c) => c.slice()), thumb: W.thumb.clone(), fan: W.fan };
      } else this.grip[s] = null;
      // o antebraço torce aos poucos do cotovelo ao punho
      const ft = twist(f.clone().invert().multiply(hw), l.d2);
      this.set('fore' + s, 'arm' + s, f.clone().multiply(new THREE.Quaternion().slerp(ft, 0.18)));
      // a posição do antebraço nasce de `arm`, que gira menos: corrige para o cotovelo ficar no lugar
      this.set('foreT' + s, 'fore' + s, f.clone().multiply(new THREE.Quaternion().slerp(ft, 0.68)));
      this.set('hand' + s, 'fore' + s, hw);
      if (dd && forma) {
        if (!this.rascunho) {
          let fan = 0;
          const T = H.bar ? v(H.bar.t).normalize() : undefined;
          if (T) {
            const ac = new THREE.Vector3().crossVectors(T, G.palm).normalize();
            if (ac.dot(G.dir) < 0) ac.negate();
            fan = Math.max(-0.28, Math.min(0.28, 0.55 * Math.atan2(new THREE.Vector3().crossVectors(G.dir, ac).dot(G.palm), G.dir.dot(ac))));
          }
          dd.fecha(s, this.point('hand' + s), hw, forma, { hold: H.hold, fan, polegar: T });
          if (H.dedao) this.hand[s].fin[0].forEach((j, k) => {
            const b = B[j.n].quaternion.setFromAxisAngle(j.ax, H.dedao![k + 1]);
            if (k === 0) b.premultiply(new THREE.Quaternion().setFromAxisAngle(this.hand[s].palm, H.dedao![0]));
          });
        }
      } else this.hand[s].fin.forEach((fin, i) =>
        fin.forEach((j, k) => {
          const c0 = H.curl[i];
          let a = i === 0 ? c0 * [0.5, 0.75, 0.9][k] : c0 * [1.35, 1.65, 1.1][k];
          if (W) a += (W.curl[i][k] - a) * H.hold;
          const b = B[j.n].quaternion.setFromAxisAngle(j.ax, a);
          if (W && i + k === 0) b.premultiply(new THREE.Quaternion().slerp(W.thumb, H.hold));
          if (W && k === 0 && i > 0) b.premultiply(new THREE.Quaternion().setFromAxisAngle(this.hand[s].palm, W.fan * H.hold));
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
