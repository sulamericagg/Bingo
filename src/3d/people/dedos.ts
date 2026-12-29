/* ============================================================
 *  GENTE — DEDOS COM COLISÃO. Nenhuma pega é gravada: cada falange é uma cápsula com a grossura medida naquela pessoa, o
 *  objeto entrega uma distância com sinal (`Sdf`, em metros, negativo = dentro) e a mão fecha da base para a ponta até
 *  encostar. O que estiver dentro abre até sair; se for a palma, a mão inteira recua (`palma`). Junta não dobra ao contrário.
 *    const d = new Dedos(pessoa, maos);            uma vez
 *    d.fecha('L', punho, giro, sdf, {...});        a cada quadro, só para mão vista de perto
 *    Volante.de(malha, aro)                        aro (toro) + raios e botões (caixas), tirados do próprio volante
 * ============================================================ */
import * as THREE from 'three';
import type { Person } from './person';

/** distância com sinal até a superfície, no chão da pessoa */
export type Sdf = (x: number, y: number, z: number) => number;
type V3 = [number, number, number];
/** o que o Rig já sabe de cada mão no repouso */
export interface MaoR {
  w: THREE.Vector3;
  dir: THREE.Vector3;
  palm: THREE.Vector3;
  fin: { n: string; ax: THREE.Vector3; at: THREE.Vector3; d: THREE.Vector3 }[][];
}
/* ---------------- formas ---------------- */
/** cabo reto sem fim (ou com meio comprimento `l` e ponta redonda) */
export function cabo(c: V3, t: V3, r: number, l = 1e3): Sdf {
  const k = 1 / Math.hypot(...t), tx = t[0] * k, ty = t[1] * k, tz = t[2] * k;
  return (x, y, z) => {
    const a = x - c[0], b = y - c[1], d = z - c[2];
    const u = Math.max(-l, Math.min(l, a * tx + b * ty + d * tz));
    return Math.hypot(a - tx * u, b - ty * u, d - tz * u) - r;
  };
}
/** caixa de cantos redondos: meio tamanho e raio do canto */
export const caixa = (x: number, y: number, z: number, hx: number, hy: number, hz: number, r: number): number => {
  const a = Math.abs(x) - hx + r, b = Math.abs(y) - hy + r, c = Math.abs(z) - hz + r;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r;
};
/** forma presa a um objeto: `m` leva do chão da pessoa para o espaço do objeto (sem escala) */
export function presa(m: THREE.Matrix4, f: Sdf): Sdf {
  const e = m.elements;
  return (x, y, z) => f(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
}
const TAU = Math.PI * 2;
const NA = 256;
interface Raio {
  a: number;
  c: number;
  s: number;
  u: number;
  w: number;
  z: number;
  hu: number;
  hw: number;
  hz: number;
}
/** volante: aro de qualquer desenho e o que vem do cubo até perto dele, medido uma vez na malha */
export class Volante {
  private R = new Float32Array(NA + 1);
  private K = new Float32Array(NA + 1);
  private T = new Float32Array(NA + 1);
  readonly raios: Raio[] = [];
  /** ângulo do aro ocupado (raio, botão) perto de onde a mão pega */
  private cheio: [number, number][] = [];
  static de(spin: THREE.Object3D, grip: (a: number) => { at: number[]; dir: number[]; r: number }): Volante {
    const v = new Volante();
    for (let i = 0; i <= NA; i++) {
      const a = (i / NA) * TAU - Math.PI, g = grip(a);
      v.R[i] = Math.hypot(g.at[0], g.at[1]);
      v.K[i] = Math.abs(g.dir[1] * Math.cos(a) - g.dir[0] * Math.sin(a));
      v.T[i] = g.r;
    }
    v.mede(spin);
    return v;
  }
  private i(a: number): number {
    return Math.max(0, Math.min(NA, Math.round(((a + Math.PI) / TAU) * NA)));
  }
  private mede(spin: THREE.Object3D): void {
    spin.updateWorldMatrix(true, true);
    const inv = spin.matrixWorld.clone().invert(), M = new THREE.Matrix4();
    const P: number[] = []; // a, ρ, z
    const [a, b, c, q] = [0, 0, 0, 0].map(() => new THREE.Vector3());
    let maior = 0;
    const L: THREE.Mesh[] = [];
    spin.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry.attributes.position) L.push(m);
    });
    // só o nível de detalhe mais fino de cada conjunto
    for (const m of L) maior = Math.max(maior, m.geometry.attributes.position.count);
    for (const m of L) {
      const p = m.geometry.attributes.position, ix = m.geometry.index;
      if (p.count < maior * 0.5 && (m.parent as THREE.LOD | null)?.isLOD) continue;
      M.multiplyMatrices(inv, m.matrixWorld);
      const n = ix ? ix.count : p.count;
      for (let i = 0; i + 2 < n; i += 3) {
        const g = (k: number, o: THREE.Vector3) => o.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(M);
        g(0, a); g(1, b); g(2, c);
        const s = Math.min(12, Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), a.distanceTo(c)) / 0.006)));
        for (let u = 0; u <= s; u++) for (let w = 0; w <= s - u; w++) {
          q.copy(a).multiplyScalar((s - u - w) / s).addScaledVector(b, u / s).addScaledVector(c, w / s);
          const an = Math.atan2(q.y, q.x), ro = Math.hypot(q.x, q.y), k = this.i(an);
          const f = this.R[k] - ro;
          if (f < this.T[k] + 0.0035 || f > 0.095 || Math.abs(q.z) > 0.07) continue;
          P.push(an, ro, q.z);
        }
      }
    }
    const N = 360, bin = new Uint8Array(N), perto = new Uint8Array(N);
    for (let i = 0; i < P.length; i += 3) {
      const k = Math.min(N - 1, Math.floor(((P[i] + Math.PI) / TAU) * N));
      bin[k] = 1;
      if (this.R[this.i(P[i])] - P[i + 1] < 0.045) perto[k] = 1;
    }
    const arcos = (B: Uint8Array): [number, number][] => {
      const o: [number, number][] = [];
      let z = 0;
      while (z < N && B[z]) z++;
      if (z === N) z = 0;
      for (let k = 0; k < N; k++) {
        const i = (z + k) % N;
        if (!B[i]) continue;
        const l = o[o.length - 1];
        if (l && z + k - l[1] <= 2) l[1] = z + k;
        else o.push([z + k, z + k]);
      }
      return o.map(([p, r]) => [(p / N) * TAU - Math.PI, ((r + 1) / N) * TAU - Math.PI]);
    };
    this.cheio = arcos(perto);
    for (const [a0, a1] of arcos(bin)) {
      const n = Math.max(1, Math.ceil((a1 - a0) / 0.4));
      for (let k = 0; k < n; k++) {
        const s0 = a0 + ((a1 - a0) * k) / n, s1 = a0 + ((a1 - a0) * (k + 1)) / n, am = (s0 + s1) / 2, cc = Math.cos(am), ss = Math.sin(am);
        // três fatias do aro para o cubo: raio que afina não vira tijolo
        for (const [f0, f1] of [[0, 0.03], [0.03, 0.06], [0.06, 0.095]]) {
          const B = [9, -9, 9, -9, 9, -9];
          for (let i = 0; i < P.length; i += 3) {
            let d = P[i] - am;
            d -= Math.round(d / TAU) * TAU;
            if (Math.abs(d) > (s1 - s0) / 2 + 1e-4) continue;
            const f = this.R[this.i(P[i])] - P[i + 1];
            if (f < f0 || f > f1) continue;
            const u = Math.cos(d) * P[i + 1], w = Math.sin(d) * P[i + 1];
            B[0] = Math.min(B[0], u); B[1] = Math.max(B[1], u);
            B[2] = Math.min(B[2], w); B[3] = Math.max(B[3], w);
            B[4] = Math.min(B[4], P[i + 2]); B[5] = Math.max(B[5], P[i + 2]);
          }
          if (B[1] < B[0]) continue;
          this.raios.push({ a: am, c: cc, s: ss, u: (B[0] + B[1]) / 2, w: (B[2] + B[3]) / 2, z: (B[4] + B[5]) / 2, hu: Math.max(0.003, (B[1] - B[0]) / 2), hw: Math.max(0.003, (B[3] - B[2]) / 2), hz: Math.max(0.002, (B[5] - B[4]) / 2) });
        }
      }
    }
  }
  /** ponto livre do aro mais perto do ângulo pedido (referencial do volante): a mão não pousa em cima do raio */
  livre(a: number): number {
    const R = this.R[this.i(Math.atan2(Math.sin(a), Math.cos(a)))], folga = 0.046 / R;
    const bate = (q: number): boolean => this.cheio.some(([p, r]) => {
      const m = (p + r) / 2;
      let d = q - m;
      d -= Math.round(d / TAU) * TAU;
      return Math.abs(d) < (r - p) / 2 + folga;
    });
    for (let k = 0; k < 60; k++) for (const s of [1, -1]) if (!bate(a + s * k * 0.02)) return a + s * k * 0.02;
    return a;
  }
  /** no chão da pessoa: centro, inclinação e giro (rad, + = relógio visto do banco) */
  sdf(at: V3, tilt: number, turn: number): Sdf {
    const vy = Math.cos(tilt), vz = Math.sin(tilt), c = Math.cos(turn), s = Math.sin(turn);
    const { R, K, T, raios } = this;
    return (px, py, pz) => {
      const X = at[0] - px, dy = py - at[1], dz = pz - at[2];
      const Y = dy * vy + dz * vz, z = dy * vz - dz * vy;
      const x = X * c - Y * s, y = X * s + Y * c;
      const ro = Math.hypot(x, y), i = ((Math.atan2(y, x) + Math.PI) / TAU) * NA, j = Math.min(NA - 1, i | 0), f = i - j;
      const q = (ro - R[j] - (R[j + 1] - R[j]) * f) * K[j];
      let d = Math.sqrt(q * q + z * z) - T[j] - (T[j + 1] - T[j]) * f;
      if (ro < R[j] + 0.03) for (const b of raios) {
        const u = x * b.c + y * b.s;
        if (u < 0) continue;
        d = Math.min(d, caixa(u - b.u, y * b.c - x * b.s - b.w, z - b.z, b.hu, b.hw, b.hz, Math.min(0.004, b.hz, b.hw)));
      }
      return d;
    };
  }
}
/* ---------------- a mão ---------------- */
interface Falange {
  n: string;
  ax: THREE.Vector3;
  /** da junta de trás até esta, no repouso */
  de: THREE.Vector3;
  /** pontos do miolo da cápsula a partir da junta */
  pts: THREE.Vector3[];
  r: number;
  L: number;
}
interface Mao {
  h: MaoR;
  dedo: Falange[][];
  palma: THREE.Vector3[];
  /** ângulos mostrados agora: [dedo][junta]; o polegar tem abertura + três */
  a: number[][];
  pol: number[];
  novo: boolean;
}
/** quanto cada junta abre e fecha (rad): base, meio, ponta */
const ABRE = [-0.3, 0.02, 0.0];
const FECHA = [1.5, 1.78, 1.2];
const SOLTO = [0.2, 0.34, 0.22];
const MOLE = [0.24, 0.34, 0.2];
/** polegar: abertura em volta da palma e três juntas */
const PA = [-0.75, -0.2, -0.12, -0.15];
const PF = [1.0, 0.85, 0.9, 1.1];
const PS = [0, 0.12, 0.15, 0.18];
/** a carne cede um pouco: contato é a cápsula 0,6 mm dentro */
const CEDE = 0.0006;
const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _o = new THREE.Vector3(), _g = new THREE.Vector3();
const _r = new THREE.Quaternion(), _k = new THREE.Quaternion();
export interface PegaO {
  /** 0 mão solta … 1 fechada até encostar */
  hold: number;
  /** leque dos quatro dedos para cruzar um cabo inclinado */
  fan: number;
  /** para onde o polegar gosta de apontar (ao longo do cabo) */
  polegar?: THREE.Vector3;
}
export class Dedos {
  private m: Record<'L' | 'R', Mao>;
  /** contas da última pega, para medir custo */
  contas = 0;
  constructor(private p: Person, maos: Record<'L' | 'R', MaoR>) {
    this.m = { L: this.mede('L', maos.L), R: this.mede('R', maos.R) };
  }
  /** grossura de cada falange e a superfície da palma, tiradas da malha desta pessoa */
  private mede(s: 'L' | 'R', h: MaoR): Mao {
    const { joints, parts } = this.p.shape;
    const hm = parts.find((q) => q.id === 'hands');
    const idx = new Map(joints.map((j, i) => [i, j.n]));
    const por = new Map<string, THREE.Vector3[]>();
    if (hm) for (let i = 0; i < hm.pos.length / 3; i++) {
      if (hm.sw[i * 4] < 150) continue;
      const n = idx.get(hm.si[i * 4])!;
      let l = por.get(n);
      if (!l) por.set(n, (l = []));
      l.push(new THREE.Vector3(hm.pos[i * 3], hm.pos[i * 3 + 1], hm.pos[i * 3 + 2]));
    }
    const dedo = h.fin.map((fin) => fin.map((j, k): Falange => {
      const L = j.d.length(), u = j.d.clone().normalize();
      const off = new THREE.Vector3(), ds: number[] = [];
      const vs = (por.get(j.n) ?? []).map((q) => {
        const e = q.clone().sub(j.at);
        const t = e.dot(u);
        return t > L * 0.1 && t < L * 0.92 ? e.addScaledVector(u, -t) : null;
      }).filter((q): q is THREE.Vector3 => !!q);
      for (const e of vs) off.addScaledVector(e, 1 / vs.length);
      for (const e of vs) ds.push(e.distanceTo(off));
      ds.sort((a, b) => a - b);
      const r = vs.length > 5 ? ds[Math.floor(ds.length * 0.62)] : 0.0085;
      const n = Math.max(2, Math.ceil(L / 0.011));
      const pts = Array.from({ length: n }, (_, i) => {
        // a ponta redonda termina onde a carne termina
        const t = k === 2 ? (0.15 + (0.85 * (i + 1)) / n) * Math.max(0.3, L - r * 0.45) : ((i + 0.7) / n) * L;
        return u.clone().multiplyScalar(t).add(off);
      });
      return { n: j.n, ax: j.ax, de: k ? j.at.clone().sub(fin[k - 1].at) : j.at.clone().sub(h.w), pts, r, L };
    }));
    // palma: o ponto mais saltado em cada casa de uma grade 4×4
    const across = new THREE.Vector3().crossVectors(h.palm, h.dir).normalize();
    const casa = new Map<number, { v: THREE.Vector3; k: number }>();
    const len = h.fin[2][0].at.clone().sub(h.w).dot(h.dir);
    for (const q of por.get(`hand${s}`) ?? []) {
      const e = q.clone().sub(h.w), t = e.dot(h.dir) / len, c = e.dot(across);
      if (t < 0.18 || t > 1.05) continue;
      const id = Math.min(3, Math.floor(t * 4)) * 8 + Math.max(0, Math.min(5, Math.floor(c / 0.018) + 3)), k = e.dot(h.palm);
      const o = casa.get(id);
      if (!o || o.k < k) casa.set(id, { v: e, k });
    }
    return { h, dedo, palma: [...casa.values()].filter((q) => q.k > 0.002).map((q) => q.v), a: [0, 1, 2, 3, 4].map(() => SOLTO.slice()), pol: PS.slice(), novo: true };
  }
  /** quanto a mão inteira precisa andar para a palma só encostar (fora o que já está bom) */
  palma(s: 'L' | 'R', at: THREE.Vector3, q: THREE.Quaternion, f: Sdf, puxa: number, out: THREE.Vector3): number {
    let pior = 9;
    for (const v of this.m[s].palma) {
      _p.copy(v).applyQuaternion(q).add(at);
      const d = f(_p.x, _p.y, _p.z);
      if (d < pior) {
        pior = d;
        _g.copy(_p);
      }
    }
    const alvo = 0.0004;
    out.set(0, 0, 0);
    if (pior > alvo && puxa <= 0) return pior;
    const e = 0.0015, { x, y, z } = _g;
    out.set(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e));
    if (out.lengthSq() < 1e-12) out.copy(this.m[s].h.palm).applyQuaternion(q).negate();
    out.normalize().multiplyScalar(pior > alvo ? -Math.min(0.015, pior - alvo) * puxa : alvo - pior);
    return pior;
  }
  /** menor folga das falanges `k0`.. com estes ângulos; `P`/`Q` = base do dedo no mundo */
  private folga(D: Falange[], a: number[], k0: number, P: THREE.Vector3, Q: THREE.Quaternion, f: Sdf): number {
    let m = 9;
    _o.copy(P);
    _k.copy(Q);
    for (let k = 0; k < 3; k++) {
      const F = D[k];
      if (k) _o.add(_d.copy(F.de).applyQuaternion(_k));
      _k.multiply(_r.setFromAxisAngle(F.ax, a[k]));
      if (k < k0) continue;
      for (const v of F.pts) {
        _d.copy(v).applyQuaternion(_k).add(_o);
        m = Math.min(m, f(_d.x, _d.y, _d.z) - F.r);
        this.contas++;
      }
    }
    return m + CEDE;
  }
  /** fecha os dedos no que estiver na mão e grava nos ossos */
  fecha(s: 'L' | 'R', at: THREE.Vector3, q: THREE.Quaternion, f: Sdf, o: PegaO): void {
    const M = this.m[s], { h, dedo } = M;
    this.contas = 0;
    const fan = new THREE.Quaternion().setFromAxisAngle(h.palm, o.fan);
    const Q = q.clone().multiply(fan), P = new THREE.Vector3();
    const alvo: number[][] = [], pega: boolean[] = [true];
    for (let i = 1; i < 5; i++) {
      const D = dedo[i];
      P.copy(D[0].de).applyQuaternion(q).add(at);
      const a = MOLE.slice();
      let g = 9;
      for (let k = 0; k < 3; k++) {
        let vao = 0;
        for (let n = k; n < 3; n++) vao += D[n].L;
        a[k] = ABRE[k];
        g = this.folga(D, a, k, P, Q, f);
        // anda o quanto a folga garante que não fura; perto, passo curto e uma volta atrás
        for (let n = 0; n < 16 && g > 0.0003 && a[k] < FECHA[k]; n++) {
          const antes = a[k];
          a[k] = Math.min(FECHA[k], a[k] + Math.max(0.018, g / vao));
          g = this.folga(D, a, k, P, Q, f);
          if (g < -0.0002) {
            let lo = antes, hi = a[k];
            for (let z = 0; z < 4; z++) {
              const m = (lo + hi) / 2;
              a[k] = m;
              if (this.folga(D, a, k, P, Q, f) < 0) hi = m;
              else lo = m;
            }
            a[k] = lo;
            g = 0;
          }
        }
      }
      alvo[i] = a;
      pega[i] = this.folga(D, a, 0, P, Q, f) < 0.004;
    }
    // dedo que não achou nada acompanha o vizinho, em vez de virar punho fechado
    for (const i of [2, 3, 4, 1]) if (!pega[i]) {
      const v = [i - 1, i + 1].filter((j) => j > 0 && j < 5 && pega[j]);
      for (let k = 0; k < 3; k++) alvo[i][k] = Math.min(alvo[i][k], v.length ? v.reduce((c, j) => c + alvo[j][k], 0) / v.length + 0.06 : SOLTO[k] + 0.25);
    }
    for (let i = 1; i < 5; i++) for (let k = 0; k < 3; k++) {
      const c = alvo[i][k], t = Math.min(c, SOLTO[k] + (c - SOLTO[k]) * o.hold), v = M.a[i][k];
      // abre na hora, fecha com mola curta
      M.a[i][k] = M.novo || t < v ? t : v + (t - v) * 0.34;
    }
    this.polegar(M, at, q, f, o, Q);
    M.novo = false;
    const B = this.p.bone;
    for (let i = 1; i < 5; i++) dedo[i].forEach((F, k) => {
      const b = B[F.n].quaternion.setFromAxisAngle(F.ax, M.a[i][k]);
      if (k === 0) b.premultiply(fan);
    });
    const t = M.pol;
    dedo[0].forEach((F, k) => {
      const b = B[F.n].quaternion.setFromAxisAngle(F.ax, t[k + 1]);
      if (k === 0) b.premultiply(_r.setFromAxisAngle(h.palm, t[0]));
    });
  }
  private idx: { p: THREE.Vector3; r: number }[] = [];
  /** polegar: procura perto de onde estava a posição que encosta, sem furar o objeto nem o indicador */
  private polegar(M: Mao, at: THREE.Vector3, q: THREE.Quaternion, f: Sdf, o: PegaO, Q: THREE.Quaternion): void {
    const D = M.dedo[0], { h } = M;
    const P = D[0].de.clone().applyQuaternion(q).add(at);
    // indicador já no lugar
    this.idx.length = 0;
    for (const i of [1, 2]) {
      _o.copy(M.dedo[i][0].de).applyQuaternion(q).add(at);
      _k.copy(Q);
      M.dedo[i].forEach((F, k) => {
        if (k) _o.add(_d.copy(F.de).applyQuaternion(_k));
        _k.multiply(_r.setFromAxisAngle(F.ax, M.a[i][k]));
        for (const v of F.pts) this.idx.push({ p: v.clone().applyQuaternion(_k).add(_o), r: F.r });
      });
    }
    const u = o.polegar;
    const custo = (t: number[]): number => {
      let e = 0.02 * (t[0] * t[0] + (t[1] - 0.15) ** 2) + 0.05 * ((t[2] - 0.25) ** 2 + (t[3] - 0.3) ** 2);
      _o.copy(P);
      _k.copy(q).multiply(_r.setFromAxisAngle(h.palm, t[0]));
      for (let k = 0; k < 3; k++) {
        const F = D[k];
        if (k) _o.add(_d.copy(F.de).applyQuaternion(_k));
        _k.multiply(_r.setFromAxisAngle(F.ax, t[k + 1]));
        let g = 9, n = 0;
        for (const v of F.pts) {
          _d.copy(v).applyQuaternion(_k).add(_o);
          const d = f(_d.x, _d.y, _d.z) - F.r + CEDE;
          g = Math.min(g, d);
          this.contas++;
          if (k) for (const j of this.idx) n = Math.max(n, j.r + F.r - 0.0015 - j.p.distanceTo(_d));
        }
        if (g < 0) e += 420 * -g;
        else if (k) e += (k === 2 ? 46 : 12) * g;
        e += 260 * n;
        if (k && u) e += 0.05 * k * (1 - _d.copy(F.pts[F.pts.length - 1]).sub(F.pts[0]).normalize().applyQuaternion(_k).dot(u));
      }
      return e;
    };
    const busca = (p: number[], passos: number[]): number => {
      let best = custo(p);
      for (const st of passos) for (let n = 0; n < 2; n++) {
        let mudou = false;
        for (let k = 0; k < 4; k++) for (const g of [st, -st]) {
          const w = p[k];
          p[k] = Math.max(PA[k], Math.min(PF[k], w + g));
          const e = p[k] === w ? 1e9 : custo(p);
          if (e < best - 1e-7) (best = e), (mudou = true);
          else p[k] = w;
        }
        if (!mudou) break;
      }
      return best;
    };
    let pick = M.pol.slice();
    if (o.hold < 0.25) {
      M.novo = true;
      pick = PS.slice();
      busca(pick, [0.12, 0.04]);
    } else if (M.novo) {
      let top = 1e9;
      for (const a of [0, 0.7, -0.6]) for (const b of [0.1, 0.5]) {
        const p = [a, b, 0.2, 0.25];
        const e = busca(p, [0.32, 0.16, 0.08, 0.04, 0.02, 0.01]);
        if (e < top) (top = e), (pick = p);
      }
    } else busca(pick, [0.07, 0.025, 0.009]);
    if (M.novo && o.hold >= 0.25) M.novo = false;
    // anda no máximo um tanto por quadro, a não ser que esteja furando
    M.pol = pick;
  }
  /** solta: a próxima pega procura do zero */
  solta(s: 'L' | 'R'): void {
    this.m[s].novo = true;
  }
  /** confere no osso, do jeito que está na tela: fundo de cada falange (m, negativo = dentro) e a folga de cada dedo */
  confere(s: 'L' | 'R', f: Sdf): { falange: number[][]; dedo: number[]; entre: number } {
    const J = this.p.joint, S = this.p.shape.joints, B = this.p.bone;
    const pts: { i: number; p: THREE.Vector3; r: number }[] = [];
    const falange = this.m[s].dedo.map((D, i) => D.map((F) => {
      let m = 9;
      for (const v of F.pts) {
        const o = v.clone();
        for (let j = J[F.n] as (typeof S)[number] | undefined; j; j = S[j.p]) o.applyQuaternion(B[j.n].quaternion).add(B[j.n].position);
        m = Math.min(m, f(o.x, o.y, o.z) - F.r);
        pts.push({ i, p: o, r: F.r });
      }
      return m;
    }));
    let entre = 9;
    for (const a of pts) if (a.i === 0) for (const b of pts) if (b.i > 0 && b.i < 3) entre = Math.min(entre, a.p.distanceTo(b.p) - a.r - b.r);
    return { falange, dedo: falange.map((q) => Math.min(...q)), entre };
  }
}
