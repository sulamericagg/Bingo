/* ============================================================
 *  RESGATE — GENTE: as pessoas realistas do jogo (src/3d/people) fazendo o serviço da pista. A pose sai só do que a pessoa
 *  está fazendo e dos metros andados, então vale em qualquer instante. Quando o elenco da estrada chegar, é só trocar QUEM.
 * ============================================================ */
import * as THREE from 'three';
import { makePerson, Rig, type Look, type Person, type Pose } from '../../3d/people';
import { mix, type HandP, type Metrics, type V3 } from '../../3d/people/pose';

const { sin: S, cos: C, PI, max, min } = Math;
export type Faz = 'parado' | 'carrega' | 'cabo' | 'prende' | 'varre' | 'abaixa' | 'pare' | 'chama' | 'cintura' | 'cata' | 'carona' | 'alto';
export interface Estado {
  faz: Faz;
  /** metros andados e velocidade (0 = parado no lugar) */
  d: number;
  v: number;
  t: number;
  /** alvo das mãos, no mundo */
  mao?: THREE.Vector3;
}

const solta = (m: Metrics, g: number, z = 0.03): HandP => ({ at: [g * (m.side + 0.055), m.shoulder[1] - m.arm * 0.965, z], dir: [-g * 0.1, -1, 0.2], palm: [-g, -0.05, -0.32], elbow: [g * 0.42, 0, -1], curl: [0.12, 0.2, 0.28, 0.34, 0.38], fan: 0, hold: 0 });
const segura = (at: V3, dir: V3, palm: V3, elbow: V3): HandP => ({ at, dir, palm, elbow, curl: [0.5, 0.72, 0.76, 0.8, 0.82], fan: 0, hold: 0 });
function emPe(m: Metrics, t: number): Pose {
  const w = S(t * 0.5) * 0.5 + S(t * 0.23 + 1) * 0.5;
  return {
    hips: [0.014 + w * 0.012, -0.012, 0], hipR: [0, 0.03, 0.02 + w * 0.008], spine: [0.02, -0.02, -0.03], neck: [-0.02, 0, 0], head: [0.02, 0, 0],
    shL: [0.012, 0.02], shR: [0, 0.02], L: solta(m, 1), R: solta(m, -1),
    fL: { at: [0.1 * m.k, m.ankle, 0.005], yaw: 0.2, tip: 0, knee: [0.2, 0, 1] },
    fR: { at: [-0.125 * m.k, m.ankle, 0.045], yaw: -0.3, tip: 0, knee: [-0.28, 0, 1] },
  };
}
/** passada: andando 60% do ciclo no chão, correndo 36%. O pé apoiado fica parado no asfalto */
function passada(m: Metrics, d: number, v: number): Pose {
  const corre = min(1, max(0, (v - 1.9) / 1.4));
  const st = min(0.44, 0.17 + v * 0.13) * m.k;
  const chao = 0.6 - 0.22 * corre;
  const ph = (d * chao) / (2 * st);
  const p = emPe(m, 0);
  const pe = (a: number, g: number): Pose['fL'] => {
    const u = ((a % 1) + 1) % 1;
    let z: number;
    let y = 0;
    let tip: number;
    if (u < chao) {
      const k = u / chao;
      z = st * (1 - 2 * k);
      tip = k < 0.18 ? -0.28 * (1 - k / 0.18) * (1 - corre) : k > 0.6 ? ((k - 0.6) / 0.4) ** 1.5 * 0.85 : 0;
    } else {
      const k = (u - chao) / (1 - chao);
      const e = k * k * (3 - 2 * k);
      z = st * (-1 + 2 * e) - S(k * PI) * 0.16 * corre;
      y = S(k * PI) * (0.055 + 0.3 * corre * (1 - 0.45 * k)) + (1 - k) * 0.12 * k;
      tip = 0.85 * (1 - k) ** 1.6 + 0.6 * corre * S(k * PI) - 0.28 * k ** 3;
    }
    return { at: [g * (0.082 - 0.03 * corre) * m.k, m.ankle + y + max(0, tip) * 0.13 + max(0, -tip) * 0.03, z + max(0, tip) * 0.03], yaw: g * 0.1, tip, knee: [g * 0.08, 0, 1] };
  };
  p.fL = pe(ph, 1);
  p.fR = pe(ph + 0.5, -1);
  const a = ph * PI * 2;
  const c = C(a - 0.35);
  p.hips = [S(a - 0.3) * 0.016, -0.035 - 0.05 * corre + C(a * 2 - 3.77) * (0.017 + 0.025 * corre), 0.01];
  p.hipR = [0.04 + 0.1 * corre, -c * 0.12, S(a - 0.2) * 0.03];
  p.spine = [0.05 + 0.12 * corre, c * 0.24, -S(a - 0.2) * 0.04];
  p.neck = [-0.05 - 0.12 * corre, -c * 0.09, 0];
  const braco = (g: number, w: number): HandP => {
    if (corre > 0.5) {
      const f = 0.5 + 0.5 * w;
      return { at: [g * (m.side + 0.02 - 0.08 * f), m.shoulder[1] - 0.42 + 0.17 * f, -0.13 + 0.46 * f], dir: [-g * 0.25, -0.1 + 0.5 * f, 1], palm: [-g, 0, 0], elbow: [g * 0.4, -0.3, -1], curl: [0.4, 0.62, 0.66, 0.7, 0.72], fan: 0, hold: 0 };
    }
    const q = w * 0.42 + 0.06;
    const L = m.arm * 0.965;
    return { ...solta(m, g), at: [g * (m.side + 0.06), m.shoulder[1] + p.hips[1] - L * C(q), 0.02 + L * S(q)], dir: [-g * 0.08, -C(q - 0.1), S(q + 0.25)] };
  };
  p.L = braco(1, -c);
  p.R = braco(-1, c);
  return p;
}
const _v = new THREE.Vector3();
export class Homem {
  readonly rig: Rig;
  /** ponto entre as mãos, no mundo (o cabo, o cone e a caixa se prendem aqui) */
  readonly pega = new THREE.Vector3();
  private de: Pose | null = null;
  private quer = '';
  private cur: Pose | null = null;
  private muda = -9;
  constructor(readonly p: Person, readonly seed: number) {
    this.rig = new Rig(p);
    for (const n of ['blinkL', 'blinkR'] as const) p.face[n] = 0.06;
    p.face.smile = 0.1;
  }
  get raiz(): THREE.Group {
    return this.p.root;
  }
  /** pose do instante; `raiz` já está no lugar */
  faz(e: Estado, cam: THREE.Vector3): void {
    const { m } = this.rig;
    const T = e.t + this.seed * 3.1;
    const q = e.v > 0.25 ? passada(m, e.d, e.v) : emPe(m, T);
    this.p.root.updateMatrixWorld(true);
    const alvo = e.mao ? this.p.root.worldToLocal(_v.copy(e.mao)).clone() : null;
    const Y = m.shoulder[1];
    if (e.faz === 'carrega') {
      const y = Y - 0.44 + (e.v > 0.25 ? C(e.d * 5) * 0.012 : 0);
      for (const g of [1, -1] as const) q[g > 0 ? 'L' : 'R'] = segura([g * 0.25, y, 0.36], [-g * 0.35, -0.1, 1], [-g, 0.25, 0], [g * 0.8, -0.6, -0.3]);
      q.spine[0] -= 0.1;
    } else if (e.faz === 'cabo') {
      // o cabo vem por cima do ombro: uma mão na frente do peito, a outra puxando atrás do quadril
      q.R = segura([-0.17, Y - 0.12, 0.2], [0.35, 0.2, 0.6], [0.6, 0.3, -0.6], [-0.7, -0.8, 0]);
      q.L = segura([0.3, Y - 0.5, 0.12], [0, -0.2, 1], [-1, 0, 0], [0.6, 0, -1]);
      q.spine[0] += 0.16;
      q.hipR[0] += 0.05;
    } else if (e.faz === 'prende' && alvo) {
      const b = S(T * 9) * 0.025;
      const y = max(0.28, min(Y + 0.35, alvo.y));
      const z = min(0.62, max(0.3, alvo.z));
      if (y < 0.85) this.agacha(q, m, 1 - (y - 0.28) / 0.6);
      q.L = segura([0.1 + b, y + 0.03, z - 0.09], [-0.2, 0.1, 1], [-0.8, -0.4, 0.1], [0.8, -0.6, -0.3]);
      q.R = segura([-0.1, y - 0.03 + b, z - 0.1], [0.2, 0.1, 1], [0.8, -0.4, 0.1], [-0.8, -0.6, -0.3]);
      q.spine[0] += 0.12;
      q.head[0] += y < 1 ? 0.25 : -0.1;
    } else if (e.faz === 'varre') {
      const b = S(T * 5.2);
      q.spine = [0.3, b * 0.28, 0.02];
      q.hipR = [0.12, b * 0.1, 0];
      q.neck[0] += 0.12;
      q.head[0] += 0.2;
      q.R = segura([-0.02 + b * 0.05, Y - 0.2, 0.36], [0.6, 0.1, 0.7], [0.2, -0.7, 0.5], [-0.9, -0.3, -0.3]);
      q.L = segura([0.12 + b * 0.17, Y - 0.56, 0.52], [-0.7, 0.1, 0.7], [-0.2, 0.7, 0.5], [0.8, -0.4, -0.3]);
    } else if (e.faz === 'abaixa') {
      this.agacha(q, m, 0.62);
      q.R = segura([-0.12, 0.42, 0.42], [0.1, -0.9, 0.5], [0.9, 0, 0], [-0.8, 0, -0.6]);
      q.L = segura([0.12, 0.42, 0.42], [-0.1, -0.9, 0.5], [-0.9, 0, 0], [0.8, 0, -0.6]);
    } else if (e.faz === 'cata') {
      // cata o cone sem parar de correr: tronco dobrado, mão esquerda no bico
      q.spine = [0.75, q.spine[1] * 0.4, 0];
      q.hipR[0] += 0.42;
      q.hips[1] -= 0.16 * m.k;
      q.hips[2] -= 0.1;
      q.neck[0] -= 0.35;
      q.L = segura([0.2, 0.62, 0.52], [0, -1, 0.35], [-1, 0, 0], [0.8, 0, -0.6]);
      q.R = segura([-0.06, 0.6, 0.56], [0, -1, 0.35], [1, 0, 0], [-0.8, 0, -0.6]);
    } else if (e.faz === 'carona') {
      this.agacha(q, m, 0.7);
      q.L = segura([0.44, 0.62, 0.12], [0.2, -0.6, 0.7], [0, -1, 0], [0.8, 0.2, -0.5]);
      q.R = segura([-0.44, 0.62, 0.12], [-0.2, -0.6, 0.7], [0, -1, 0], [-0.8, 0.2, -0.5]);
    } else if (e.faz === 'alto') {
      q.L = segura([0.12, Y + 0.44, 0.28], [0, 1, 0.2], [-1, 0, 0.2], [0.8, 0, -0.4]);
      q.R = segura([-0.1, Y + 0.3, 0.3], [0, 1, 0.2], [1, 0, 0.2], [-0.8, 0, -0.4]);
      q.neck[0] -= 0.25;
      q.head[0] -= 0.2;
    } else if (e.faz === 'pare') {
      const b = S(T * 1.7) * 0.03;
      q.R = { at: [-0.34, Y + 0.16 + b, 0.34], dir: [0.05, 1, 0.08], palm: [0, -0.05, 1], elbow: [-0.7, -0.8, 0], curl: [0.1, 0.02, 0, 0.02, 0.06], fan: 0.3, hold: 0 };
    } else if (e.faz === 'chama') {
      const b = 0.5 + 0.5 * S(T * 5.6);
      q.L = { at: [0.42 - 0.1 * b, Y - 0.08 + 0.2 * b, 0.42 - 0.16 * b], dir: [0.1 - 0.5 * b, 0.4 + 0.6 * b, 0.9 - b], palm: [-0.6, 0.2, -0.8], elbow: [0.8, -0.8, 0], curl: [0.1, 0.08, 0.08, 0.1, 0.14], fan: 0.1, hold: 0 };
    } else if (e.faz === 'cintura') {
      for (const g of [1, -1] as const) q[g > 0 ? 'L' : 'R'] = { at: [g * (m.side + 0.0), m.hipY + 0.1, 0.06], dir: [-g * 0.5, -0.4, 0.75], palm: [-g, -0.1, -0.3], elbow: [g, 0.05, -0.55], curl: [0.1, 0.2, 0.25, 0.3, 0.35], fan: 0, hold: 0 };
    }
    // troca macia de um serviço para o outro; quem chega no meio já encontra a pose certa
    if (e.faz + (e.v > 0.25) !== this.quer) {
      this.de = Math.abs(e.t - this.ult) < 0.5 ? this.cur : null;
      this.quer = e.faz + (e.v > 0.25);
      this.muda = e.t;
    }
    this.ult = e.t;
    const k = min(1, max(0, (e.t - this.muda) / 0.28));
    this.cur = this.de && k < 1 ? mix(this.de, q, k * k * (3 - 2 * k)) : q;
    this.rig.apply(this.cur);
    this.p.root.updateMatrixWorld(true);
    this.pega.setFromMatrixPosition(this.p.bone.handL.matrixWorld).add(_v.setFromMatrixPosition(this.p.bone.handR.matrixWorld)).multiplyScalar(0.5);
    const longe = this.raiz.position.distanceTo(cam);
    this.p.setLevel?.(longe < 14 ? 0 : longe < 34 ? 1 : 2);
    this.p.flush();
  }
  private ult = -9;
  private agacha(q: Pose, m: Metrics, k: number): void {
    k = max(0, min(1, k));
    q.hips = [0, -0.46 * k * m.k, -0.12 * k];
    q.hipR = [0.42 * k, 0, 0];
    q.spine[0] += 0.4 * k;
    q.neck[0] -= 0.2 * k;
    q.fL = { at: [0.12, m.ankle, 0.2 * k], yaw: 0.2, tip: 0, knee: [0.35, 0.2, 1] };
    q.fR = { at: [-0.13, m.ankle + 0.1 * k, -0.16 * k], yaw: -0.2, tip: 0.7 * k, knee: [-0.35, 0, 1] };
  }
}

const laranja = '#b0602c';
const base = (o: Partial<Look>): Look => ({
  sex: 'm', age: 38, height: 1.76, weight: 0.5, muscle: 0.55, mix: [0.5, 0.35, 0.15], tone: 0.45, traits: { jaw: 0.2, noseW: 0.2, mouthAng: 0.1, neckW: 0.2, handSize: 0.2 },
  eyes: 'castanho', hair: null, brow: { id: 0, color: '#33271f' }, beard: { color: '#241c17', stubble: 0.5 }, cap: { a: '#3b4045', b: '#3b4045', c: '#262a2e' }, sun: 0.7, arms: 0.5, smile: 0.1,
  wear: [{ id: 'macacao', a: laranja }, { id: 'camisetam', a: '#a7ad4a', print: 'liso' }, { id: 'bota', a: '#6f604e' }], ...o,
});
const farda: Look['wear'] = [{ id: 'shirt', a: '#2c3848', print: 'liso', roll: 0.1 }, { id: 'jeans', a: '#a39a86' }, { id: 'bota', a: '#3a332c' }];
/** guincheiro 1, guincheiro 2, ajudante, o dos cones, e as duas pontas da pista */
export const QUEM: Look[] = [
  base({}),
  base({ age: 51, weight: 0.72, height: 1.72, tone: 0.25, mix: [0.75, 0.15, 0.1], traits: { belly: 0.5, neckFat: 0.4, cheek: 0.3, noseW: 0.3, jaw: 0.2 }, beard: { color: '#5a4c40', grey: 0.5, mous: 0.9, stubble: 0.5, len: 0.01 }, wear: [{ id: 'macacao', a: '#4b5a66' }, { id: 'camisetam', a: '#b3b653', print: 'liso' }, { id: 'bota', a: '#6f604e' }] }),
  base({ age: 27, weight: 0.32, height: 1.81, tone: 0.75, mix: [0.2, 0.74, 0.06], beard: { color: '#17110e', stubble: 0.25 } }),
  base({ age: 24, weight: 0.3, height: 1.74, tone: 0.55, cap: { a: '#8d7a2c', b: '#8d7a2c', c: '#57491a' }, beard: undefined, wear: [{ id: 'shirt', a: '#a5a93f', b: '#d2d3cb', print: 'listra', roll: 0.05 }, { id: 'jeans', a: '#8b9098' }, { id: 'bota', a: '#6f604e' }] }),
  base({ age: 35, height: 1.8, weight: 0.45, muscle: 0.7, cap: { a: '#1f2835', b: '#1f2835', c: '#161c26' }, beard: undefined, wear: farda }),
  base({ age: 42, height: 1.77, weight: 0.58, tone: 0.3, cap: { a: '#1f2835', b: '#1f2835', c: '#161c26' }, wear: farda }),
];
/** quem estava passando e desceu para ajudar: o caminhoneiro da carreta e dois da fila */
QUEM.push(
  base({ age: 46, weight: 0.66, height: 1.75, tone: 0.35, traits: { belly: 0.45, neckFat: 0.3 }, beard: { color: '#4b4038', grey: 0.3, mous: 0.8, stubble: 0.6 }, cap: { a: '#5c2f2a', b: '#d9d4c4', c: '#3c201d' }, wear: [{ id: 'shirt', a: '#54708c', b: '#d8d6cc', print: 'listra', roll: 0.12 }, { id: 'jeans', a: '#4a5a70' }, { id: 'bota', a: '#6f4f38' }] }),
  base({ age: 30, weight: 0.4, height: 1.79, tone: 0.8, mix: [0.2, 0.74, 0.06], cap: undefined, hair: null, wear: [{ id: 'camisetam', a: '#8f3f3a', print: 'liso' }, { id: 'jeans', a: '#39465a' }, { id: 'bota', a: '#4e463c' }] }),
  base({ age: 55, weight: 0.55, height: 1.7, tone: 0.3, beard: { color: '#8a8278', grey: 0.8, stubble: 0.4 }, wear: [{ id: 'camisetam', a: '#c9c4b2', print: 'liso' }, { id: 'jeans', a: '#7a7462' }, { id: 'bota', a: '#6f604e' }] }),
);
/** a operação pequena usa só os seis primeiros */
export const EQUIPE = 6;
export async function chama(i: number): Promise<Homem> {
  return new Homem(await makePerson(QUEM[i], { size: 512 }), i + 1);
}
