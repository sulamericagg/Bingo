/* ============================================================
 *  FRENTE DA CIDADE — desenha o trecho real (cidade.ts): a outra pista onde a BR se abre, alças e bocas de rua,
 *  canteiros com meio-fio caiado, faixas, setas, zebrado, PARE e Dê a preferência, viaduto, letreiro, marco e postes.
 *  Só a frente: a primeira fila de casas é de verdade e o resto da cidade é um cartaz leve ao fundo.
 *  Tudo o que é chão e tinta vai numa malha só por pedaço, com o material da rodovia.
 * ============================================================ */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash2 } from '../../3d/nature';
import { NL, setSplat, splatAttributes, TL } from '../../3d/nature/textures';
import { geom, type Mb } from '../../3d/model/mb';
import { S, solidMat } from '../../3d/model/mats';
import { PECA, type Put } from '../../3d/road/look';
import { HALF, type Road } from '../../3d/road/road';
import type { Solids } from '../../3d/road/solids';
import type { RoadWorld } from '../../3d/road/world';
import { CASAS } from './casario';
import type { Ilha, Urb } from './cidade';
import { largura, linhas, nome3d } from './letras3d';
import { MARCOS, marco3d } from './marcos';
import { aviso } from './placas';
import type { Ponto } from './rota';

const O = [0, 0, 0, 0, 0];
const W = new Float32Array(NL);
/** altura livre debaixo de viaduto (a carga mais alta, com a carreta arqueada, dá 4,92) */
export const VAO = 5.6;

/** altura do que é construído em (s, lado): a da pista encostado nela, a do chão mais longe */
function base(road: Road, land: RoadWorld, u: Urb, s: number, lat: number): number {
  road.sample(s, O);
  const y = O[1];
  const d = u.perto(s, lat) - 5.4;
  if (d <= 0) return y;
  const a = Math.abs(lat);
  const t = a < 122 ? road.terrain(s, lat, y) : land.far.height(O[0] + Math.cos(O[3]) * lat, O[2] - Math.sin(O[3]) * lat, s)[0];
  return y + (Math.max(t + 0.05, y - 1.2) - y) * Math.min(1, d / 7);
}
type Chao = 'asfalto' | 'tinta' | 'amarela' | 'pedra' | 'terra' | 'grama';
/** malha única do pedaço */
class Malha {
  private p: number[] = [];
  private a: number[] = [];
  private c: number[] = [];
  private k: Chao[] = [];
  private i: number[] = [];
  constructor(readonly road: Road, readonly land: RoadWorld, readonly u: Urb) {}
  v(s: number, lat: number, up: number, la: number, run: number, w: number, k: Chao, y?: number): number {
    const h = y ?? base(this.road, this.land, this.u, s, lat);
    this.road.sample(s, O);
    this.p.push(O[0] + Math.cos(O[3]) * lat, h + up, O[2] - Math.sin(O[3]) * lat);
    if (k === 'terra' || k === 'grama') this.a.push(999, 0, 0, 0);
    else this.a.push(k === 'pedra' ? 20 : la, run, k === 'pedra' ? 1.65 : 0, w);
    const t = 0.92 + 0.16 * hash2(this.k.length, 5);
    if (k === 'grama') this.c.push(0.21 * t, 0.262 * t, 0.095 * t);
    else if (k === 'terra') this.c.push(0.42, 0.27, 0.16);
    else this.c.push(0.36, 0.3, 0.22);
    this.k.push(k);
    return this.k.length - 1;
  }
  /** triângulo com a frente para cima, seja qual for a ordem */
  t(a: number, b: number, c: number): void {
    const p = this.p;
    const ax = p[b * 3] - p[a * 3];
    const az = p[b * 3 + 2] - p[a * 3 + 2];
    const bx = p[c * 3] - p[a * 3];
    const bz = p[c * 3 + 2] - p[a * 3 + 2];
    if (az * bx - ax * bz > 0) this.i.push(a, b, c);
    else this.i.push(a, c, b);
  }
  q(a: number, b: number, c: number, d: number): void {
    this.t(a, b, c);
    this.t(a, c, d);
  }
  /** pedaço de tinta: quatro cantos em (s, lado) */
  tinta(c: [number, number][], cor: 'tinta' | 'amarela' = 'tinta', up = 0.085): void {
    const v = c.map(([s, l]) => this.v(s, l, up, 3.85, 0, -1, cor));
    if (v.length === 3) this.t(v[0], v[1], v[2]);
    else this.q(v[0], v[1], v[2], v[3]);
  }
  mesh(): THREE.Mesh | null {
    const n = this.k.length;
    if (!n) return null;
    const g = new THREE.BufferGeometry();
    const sp = splatAttributes(g, n);
    const N = new Float32Array(n * 3);
    this.k.forEach((k, i) => {
      N[i * 3 + 1] = 1;
      W.fill(0);
      W[k === 'grama' ? TL.grass : k === 'terra' ? TL.dirt : TL.gravel] = 1;
      setSplat(sp, i, W);
    });
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3));
    g.setAttribute('aRoad', new THREE.BufferAttribute(new Float32Array(this.a), 4));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.land.mat);
    m.userData.own = true;
    return m;
  }
}
/** a outra pista da BR no pedaço, com a amarela dupla andando entre as duas enquanto se separam */
function contraria(m: Malha, sA: number, sB: number): void {
  const { u } = m;
  const a = Math.max(sA, u.s0);
  const b = Math.min(sB, u.s1);
  let ant: number[] | null = null;
  let amA: number[] | null = null;
  for (let s = a; s <= b + 0.01; s = s < b ? Math.min(b, s + 5) : b + 1) {
    const D = u.sep(s);
    if (D < 0.35) {
      ant = amA = null;
      continue;
    }
    const e = Math.max(3.3, D - 5.25);
    const junto = D < 7.7;
    // a borda de dentro só leva linha branca quando as duas já se soltaram
    const la = (l: number) => (junto ? Math.max(l - D, -3.3) : l - D);
    const cols = [e - (junto ? 0 : 0.5), Math.max(e, D - 3.85), D, D + 3.85, D + 5.25, D + 6];
    const run = -(s - u.s0);
    const y = (road(m, s), O[1]);
    const v = cols.map((l, k) => m.v(s, l, k === 5 || (k === 0 && !junto) ? -0.35 : 0.05, la(l), run, D > 7.7 ? -3 : -1, 'asfalto', y));
    if (ant) for (let k = 0; k < 5; k++) m.q(ant[k], v[k], v[k + 1], ant[k + 1]);
    ant = v;
    // a dupla amarela, no meio das duas mãos
    if (D > 0.3 && D < 8.6) {
      const w = [-0.32, 0.32].map((x) => m.v(s, D / 2 + x, 0.075, x, run, 2, 'amarela', y));
      if (amA) m.q(amA[0], w[0], w[1], amA[1]);
      amA = w;
    } else amA = null;
  }
  // zebrado até a ponta do canteiro
  for (let s = Math.ceil(a / 2.6) * 2.6; s < b; s += 2.6) {
    const D = u.sep(s);
    if (D < 8.9 || D > 16 || u.ocupa(s, D / 2) & 4 || u.ocupa(s + 4, D / 2) & 4) continue;
    m.tinta([[s, 4.1], [s + 0.55, 4.1], [s + 2.6, D - 4.1], [s + 2.05, D - 4.1]]);
  }
}
const road = (m: Malha, s: number) => m.road.sample(s, O);
/** alças e bocas de rua cujo pedaço cai em [sA, sB) */
function vias(m: Malha, sA: number, sB: number): void {
  const { u } = m;
  for (const v of u.vias) {
    const n = v.f.length;
    const h = v.w / 2;
    const kd: Chao = v.cl === 4 ? 'terra' : v.cl === 3 ? 'pedra' : 'asfalto';
    const up = v.cl <= 1 ? 0.045 : 0.035 - v.cl * 0.004;
    const li = v.cl <= 1;
    const k1 = Math.max(0.3, 1 - 0.32 / h);
    const C = [-1 - 0.5 / h, -1, -k1, 0, k1, 1, 1 + 0.5 / h];
    let ant: number[] | null = null;
    let run = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      const l = Math.hypot(v.S[b] - v.S[a], v.L[b] - v.L[a]) || 1;
      const ns = -(v.L[b] - v.L[a]) / l;
      const nd = (v.S[b] - v.S[a]) / l;
      if (i) run += Math.hypot(v.S[i] - v.S[i - 1], v.L[i] - v.L[i - 1]);
      const cabe = (q: number) => {
        const s = (v.S[q] + v.S[Math.max(0, q - 1)]) / 2;
        return s >= sA && s < sB;
      };
      // só monta a fileira se ela fecha algum pedaço daqui
      if (!cabe(i) && !(i < n - 1 && cabe(i + 1))) {
        ant = null;
        continue;
      }
      const ys = [-1, 0, 1].map((c) => base(m.road, m.land, u, v.S[i] + ns * c * h, v.L[i] + nd * c * h));
      const y = Math.max(...ys);
      const linha = v.cl === 2 && !v.mao && v.w >= 7 ? 0 : -1;
      const row = C.map((c, k) => {
        const fora = k === 0 || k === 6;
        const dentro = v.f[i] & (c > 0 ? 1 : 2);
        const la = Math.sign(c) * (dentro ? (Math.abs(k - 3) > 1 ? 3.3 : 2.6) : li ? [6.2, 5.25, 3.85, 0][3 - Math.abs(k - 3)] ?? 0 : [6.2, 3.6, 3, 0][3 - Math.abs(k - 3)] ?? 0);
        return m.v(v.S[i] + ns * c * h, v.L[i] + nd * c * h, up - (fora ? (dentro ? 0.02 : 0.3) : 0), la, run, linha, kd, y);
      });
      if (ant && cabe(i)) for (let k = 0; k < 6; k++) m.q(ant[k], row[k], row[k + 1], ant[k + 1]);
      ant = row;
    }
    tintaVia(m, v, sA, sB);
  }
}
type V = Urb['vias'][number];
/** ponto a `d` metros da ponta (0 = começo, 1 = fim) da via, com o rumo de quem chega nela */
function daPonta(v: V, fim: 0 | 1, d: number): { s: number; lat: number; ds: number; dl: number } | null {
  const n = v.f.length;
  const at = (k: number) => (fim ? n - 1 - k : k);
  let run = 0;
  for (let k = 1; k < n; k++) {
    const a = at(k - 1);
    const b = at(k);
    const l = Math.hypot(v.S[b] - v.S[a], v.L[b] - v.L[a]) || 0.01;
    if (run + l >= d) {
      const t = (d - run) / l;
      return { s: v.S[a] + (v.S[b] - v.S[a]) * t, lat: v.L[a] + (v.L[b] - v.L[a]) * t, ds: (v.S[a] - v.S[b]) / l, dl: (v.L[a] - v.L[b]) / l };
    }
    run += l;
  }
  return null;
}
/** onde se espera: a ponta da via já fora do asfalto da BR */
function espera(u: Urb, v: V, fim: 0 | 1): ReturnType<typeof daPonta> {
  for (let d = 0.5; d < 30; d += 0.7) {
    const q = daPonta(v, fim, d);
    if (!q) return null;
    if (u.perto(q.s, q.lat) > 6.5) return q;
  }
  return null;
}
const seta = (m: Malha, s: number, lat: number, ds: number, dl: number, vira = 0) => {
  const P = (a: number, b: number): [number, number] => [s + ds * a - dl * b, lat + dl * a + ds * b];
  m.tinta([P(-2.2, -0.08), P(vira ? 0.9 : 0.6, -0.08), P(vira ? 0.9 : 0.6, 0.08), P(-2.2, 0.08)]);
  if (vira) {
    m.tinta([P(0.72, 0), P(0.9, 0), P(0.9, vira * 0.75), P(0.72, vira * 0.75)]);
    m.tinta([P(0.35, vira * 0.72), P(1.27, vira * 0.72), P(0.81, vira * 1.3)]);
  } else m.tinta([P(0.55, -0.4), P(0.55, 0.4), P(2.1, 0)]);
};
function tintaVia(m: Malha, v: V, sA: number, sB: number): void {
  const { u } = m;
  for (const f of [0, 1] as const) {
    if (!v.fim[f] || v.cl > 3) continue;
    const q = espera(u, v, f);
    if (!q || q.s < sA || q.s >= sB) continue;
    // linha de retenção: atravessa a mão de quem chega
    const h = v.w / 2 - 0.4;
    const P = (a: number, b: number): [number, number] => [q.s + q.ds * a - q.dl * b, q.lat + q.dl * a + q.ds * b];
    const b0 = -h;
    const b1 = v.mao ? h : -0.12;
    if (v.fim[f] === 2) m.tinta([P(-0.45, b0), P(0, b0), P(0, b1), P(-0.45, b1)]);
    else for (let b = b0; b < b1 - 0.4; b += 0.95) m.tinta([P(-0.4, b), P(0, b), P(0, b + 0.55), P(-0.4, b + 0.55)]);
    if (v.cl === 1) {
      const g = daPonta(v, f, 13);
      if (g && u.perto(g.s, g.lat) > 6) seta(m, g.s, g.lat, g.ds, g.dl);
    }
  }
}
function canteiro(m: Malha, i: Ilha): void {
  const n = i.S.length;
  // chapado: a altura do meio-fio acompanha a pista do lado
  const v = Array.from({ length: n }, (_, k) => m.v(i.S[k], i.L[k], 0.17, 0, 0, 0, 'grama'));
  const c = Array.from({ length: n }, (_, k) => new THREE.Vector2(i.S[k], i.L[k]));
  for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(c, [])) m.t(v[a], v[b], v[d]);
}
/** pontos do contorno de um canteiro a cada `p` metros no máximo */
function anel(i: Ilha, p: number): [number, number, number, number][] {
  const o: [number, number, number, number][] = [];
  const n = i.S.length;
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n;
    const l = Math.hypot(i.S[j] - i.S[k], i.L[j] - i.L[k]);
    const q = Math.max(1, Math.ceil(l / p));
    for (let t = 0; t < q; t++) o.push([i.S[k] + ((i.S[j] - i.S[k]) * t) / q, i.L[k] + ((i.L[j] - i.L[k]) * t) / q, i.S[k] + ((i.S[j] - i.S[k]) * (t + 1)) / q, i.L[k] + ((i.L[j] - i.L[k]) * (t + 1)) / q]);
  }
  return o;
}
const xyz = (road: Road, land: RoadWorld, u: Urb, s: number, lat: number): [number, number, number] => {
  const y = base(road, land, u, s, lat);
  road.sample(s, O);
  return [O[0] + Math.cos(O[3]) * lat, y, O[2] - Math.sin(O[3]) * lat];
};
/** viaduto por cima da BR: vão livre em toda a largura do asfalto, encontros de concreto e aterro dos dois lados */
interface Vd {
  s: number;
  /** rumo do viaduto em relação à pista (rad) */
  g: number;
  w: number;
  trem: boolean;
  /** onde o vão começa e acaba (lado) */
  a: number;
  b: number;
}
export function viadutos(u: Urb): Vd[] {
  return u.eixo.trilho.filter((t) => t[2]).map((t) => {
    const s = u.s(t[0]);
    let g = (t[1] * Math.PI) / 180;
    if (g > Math.PI) g -= Math.PI;
    const D = u.sep(s);
    return { s, g: Math.max(0.6, Math.min(Math.PI - 0.6, g)), w: t[2] === 1 ? 5.2 : Math.max(8, t[3] / 10 + 1), trem: t[2] === 1, a: -(HALF + 3.4), b: (D > 1 ? D : 0) + HALF + 3.4 };
  });
}
function* viaduto(road: Road, land: RoadWorld, u: Urb, q: Vd, grp: THREE.Group): Generator<void, void> {
  road.sample(q.s, O);
  const Y = O[1];
  // corre ao longo do viaduto: lado l → s
  const S_ = (l: number) => q.s + (l * Math.cos(q.g)) / Math.sin(q.g);
  const topo = Y + VAO;
  const g = geom((b) => {
    const p0 = xyz(road, land, u, S_(q.a), q.a);
    const p1 = xyz(road, land, u, S_(q.b), q.b);
    const dx = p1[0] - p0[0];
    const dz = p1[2] - p0[2];
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    b.at((p0[0] + p1[0]) / 2, topo, (p0[2] + p1[2]) / 2, () => {
      // vigas e laje; concreto velho, manchado embaixo
      b.use(S.concrete, 0x8f897c);
      for (const x of q.w > 6 ? [-0.36, 0, 0.36] : [-0.3, 0.3]) b.box(0.55, 1.15, len + 2.4, x * q.w, 0.58, 0, 0.03);
      b.use(S.concrete, 0x9c968a).box(q.w, 0.32, len + 2.4, 0, 1.3, 0, 0.03);
      for (const x of [-1, 1]) {
        b.use(S.concrete, 0x86806f).box(0.22, q.trem ? 0.45 : 0.9, len + 3, x * (q.w / 2 - 0.1), 1.6, 0, 0.03);
        b.use([0.95, 0, 0, 0.3], 0x3a362f).box(0.02, 0.5, len * 0.8, x * (q.w / 2 + 0.012), 1.15, 0, 0);
        if (q.trem) {
          b.use(S.steel, 0x7b8084);
          for (let z = -len / 2; z <= len / 2; z += b.lo ? 4 : 2) b.box(0.05, 1, 0.05, x * (q.w / 2 - 0.1), 2.2, z, 0);
          for (const y of [2.1, 2.7]) b.box(0.05, 0.05, len, x * (q.w / 2 - 0.1), y, 0, 0);
          b.use(S.steel, 0x5e4a3c).box(0.08, 0.16, len + 3, x * 0.55, 1.55, 0, 0);
        }
      }
      // encontros: parede de concreto que alarga embaixo
      for (const e of [-1, 1]) {
        b.use(S.concrete, 0x99927f).box(q.w + 0.8, VAO + 1.6, 1.1, 0, -VAO / 2 + 0.2, e * (len / 2 + 0.75), 0.04);
        b.use(S.concrete, 0x8c8676).box(q.w + 2.4, 1.6, 1.7, 0, -VAO + 0.4, e * (len / 2 + 0.9), 0.05);
      }
    }, 0, yaw, 0);
  }, land.tier >= 2 ? 0 : 1);
  const m = new THREE.Mesh(g, solidMat());
  m.userData.own = true;
  grp.add(m);
  yield;
  // aterro com capim, descendo dos dois lados e no comprimento
  const M = new Malha(road, land, u);
  for (const e of [-1, 1] as const) {
    let ant: number[] | null = null;
    const ini = e < 0 ? q.a - 0.6 : q.b + 0.6;
    for (let k = 0; k <= 9; k++) {
      const l = ini + e * k * (q.trem ? 11 : 8);
      const alto = (VAO + 1.35) * (1 - (k / 9) ** (q.trem ? 5 : 1.25));
      const s = S_(l);
      const pe = (x: number) => base(road, land, u, s + x, l) - 0.2;
      const t = Math.max(pe(0), Y - 1.2) + alto;
      const w = q.w / 2 / Math.sin(q.g);
      const xs = [-w - alto * 1.5, -w * 0.98, w * 0.98, w + alto * 1.5];
      const asf = !q.trem;
      const row = xs.map((x, i) => M.v(s + x, l, 0, 0, 0, 0, 'grama', i === 0 || i === 3 ? pe(x) : t));
      if (ant) for (let i = 0; i < 3; i++) M.q(ant[i], row[i], row[i + 1], ant[i + 1]);
      if (asf || q.trem) {
        // leito: brita do trem ou asfalto da rua
        const r2 = [-w * 0.86, w * 0.86].map((x) => M.v(s + x, l, 0.05, x > 0 ? 3 : -3, k * 8, -1, q.trem ? 'terra' : 'asfalto', t));
        if (ant) M.q(ant[4], r2[0], r2[1], ant[5]);
        row.push(...r2);
      }
      ant = row;
    }
  }
  const at = M.mesh();
  if (at) {
    // o talude é inclinado: normal de verdade
    at.geometry.computeVertexNormals();
    grp.add(at);
  }
  yield;
  for (const d of [-1, 1]) land.place(grp, aviso('altura', 55), q.s - d * 9, d > 0 ? -(HALF + 2.1) : q.b - 2, d > 0 ? Math.PI : 0);
}
/** postes, meio-fio e o que mais é sólido e miúdo no pedaço */
function miudos(b: Mb, road: Road, land: RoadWorld, u: Urb, sA: number, sB: number): void {
  for (const i of u.ilhas) {
    if (i.s < sA || i.s >= sB) continue;
    b.use([0.92, 0, 0.12, 0.2], 0xd2cdbf);
    for (const [s0, l0, s1, l1] of anel(i, 7)) {
      const p = xyz(road, land, u, s0, l0);
      const q = xyz(road, land, u, s1, l1);
      const len = Math.hypot(q[0] - p[0], q[2] - p[2]);
      if (len < 0.05) continue;
      b.at((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, () => b.box(0.17, 0.42, len + 0.1, 0, 0, 0, 0), 0, Math.atan2(q[0] - p[0], q[2] - p[2]), 0);
    }
  }
  for (const [s, l, ry] of postes(u)) {
    if (s < sA || s >= sB) continue;
    const p = xyz(road, land, u, s, l);
    b.at(p[0], p[1], p[2], () => {
      b.use(S.concrete, 0xaaa598).cyl(0.13, 9.8, 'y', 0, 4.6, 0, b.lo ? 6 : 10, 0.02);
      for (const e of [1, -1]) {
        b.use(S.steel, 0x8d9296).bar([0, 9.1, 0], [e * 2.1, 9.6, 0], 0.04, 6).box(0.6, 0.12, 0.26, e * 2.3, 9.62, 0, 0);
        b.use(S.plastic, 0xd9d6c4).box(0.48, 0.04, 0.2, e * 2.3, 9.54, 0, 0);
      }
    }, 0, O[3] + ry, 0);
  }
}
const guardaP = new WeakMap<Urb, [number, number, number][]>();
function postes(u: Urb): [number, number, number][] {
  let l = guardaP.get(u);
  if (l) return l;
  guardaP.set(u, (l = []));
  const tr = u.trevos.length ? u.trevos : ([[u.centro - 70, u.centro + 70]] as [number, number][]);
  for (const [a, b] of tr)
    for (let s = a - 60; s <= b + 60; s += 38) {
      const D = u.sep(s);
      // no canteiro do meio, se cabe; senão na beira
      const lat = D > 13 && u.ocupa(s, D / 2) & 4 ? D / 2 : u.vago(s, -(HALF + 2.4), 1) ? -(HALF + 2.4) : 0;
      if (lat && !u.reservado(s, lat) && u.dentro(s)) l.push([s, lat, 0]);
    }
  return l;
}
/* ------------------------------ letreiro ------------------------------ */
const ALEGRE = [0xb8322a, 0xe9e5d8, 0xd9a61f, 0x2c5fa3, 0x2f8a48, 0xb8322a, 0xd4702a, 0x2c5fa3, 0x2f8a48];
interface Lt {
  s: number;
  lat: number;
  r: number;
}
/** no maior canteiro do trevo principal; sem canteiro, na beira da pista */
export function letreiro(u: Urb): Lt {
  const c = u.centro;
  const boa = u.ilhas.filter((i) => Math.abs(i.s - c) < 320 && Math.abs(i.lat) < 48 && i.area > 330).sort((a, b) => b.area - a.area)[0];
  if (boa) {
    // o ponto do canteiro mais longe das bordas
    let best: Lt = { s: boa.s, lat: boa.lat, r: 0 };
    const a = anel(boa, 5);
    const S0 = Math.min(...boa.S);
    const S1 = Math.max(...boa.S);
    const L0 = Math.min(...boa.L);
    const L1 = Math.max(...boa.L);
    for (let i = 1; i < 24; i++)
      for (let j = 1; j < 10; j++) {
        const s = S0 + ((S1 - S0) * i) / 24;
        const lat = L0 + ((L1 - L0) * j) / 10;
        if (!(u.ocupa(s, lat) & 4) || u.ocupa(s, lat) & 1) continue;
        const r = Math.min(...a.map((q) => Math.hypot(q[0] - s, q[1] - lat)));
        if (r > best.r + 0.2) best = { s, lat, r };
      }
    if (best.r > 4) return best;
  }
  for (const sg of [-1, 1]) for (let d = 0; d < 300; d += 12) for (const s of [c - d, c + d]) if (u.dentro(s, -120) && !u.reservado(s, sg * 17, 6) && u.vago(s, sg * (u.sep(s) > 1 && sg > 0 ? u.sep(s) + 17 : 17), 8)) return { s, lat: sg * (u.sep(s) > 1 && sg > 0 ? u.sep(s) + 17 : 17), r: 9 };
  return { s: c, lat: -20, r: 7 };
}
function* poeLetreiro(road: Road, land: RoadWorld, u: Urb, p: Ponto, grp: THREE.Group): Generator<void, void> {
  const q = letreiro(u);
  const [x, y, z] = xyz(road, land, u, q.s, q.lat);
  const est = MARCOS[p.id]?.letra ?? 'cor';
  const ls = est === 'muro' ? linhas(p.nome) : [p.nome.toLocaleUpperCase('pt-BR')];
  const w = Math.max(...ls.map(largura));
  const h = Math.min(est === 'muro' ? 1.7 : 1.9, Math.max(13, Math.min(24, q.r * 3.2)) / w);
  const L = w * h;
  const G = new THREE.Group();
  const cor = MARCOS[p.id]?.cor ?? 0x2f6b41;
  const y0 = est === 'muro' ? 0.9 : est === 'pedra' ? 0.75 : 0.5;
  const alto = ls.length * h * 1.22;
  const g = geom((b) => {
    if (est === 'cor') b.use([0.85, 0, 0.1, 0.1], cor).box(L + 1.2, 0.55, 1.3, 0, 0.25, 0, 0.05);
    if (est === 'pedra') {
      b.use(S.concrete, 0x8d8272).box(L + 1.6, 0.95, 1.5, 0, 0.35, 0, 0.08);
      b.use(S.concrete, 0xa79a86).box(L + 1.9, 0.14, 1.8, 0, 0.8, 0, 0.03);
    }
    if (est === 'muro') {
      b.use(S.concrete, 0xb9b3a6).box(L + 2, 0.7, 1.6, 0, 0.3, 0, 0.05);
      b.use([0.85, 0, 0.08, 0.08], 0xe3ddcd).box(L + 1.1, alto + 0.7, 0.35, 0, 0.6 + (alto + 0.7) / 2, -0.3, 0.05);
      b.use([0.8, 0, 0.1, 0.08], cor).box(L + 1.12, 0.28, 0.37, 0, 0.8, -0.3, 0.02).box(0.8, alto + 1.7, 0.6, -L / 2 - 0.9, (alto + 1.7) / 2 + 0.3, -0.3, 0.04);
    }
    for (let i = 0; i < (b.lo ? 14 : 34); i++) {
      const X = (hash2(i, 1) - 0.5) * (L + 1);
      const Z = 1.1 + hash2(i, 2) * 0.8;
      const r = 0.14 + hash2(i, 3) * 0.12;
      b.use([0.8, 0, 0, 0], 0x4a6433).ball(r * 1.3, X, 0.18, Z, 6, 1, 0.7, 1);
      b.use([0.8, 0, 0, 0], [0xb0607a, 0xc9a94a, 0xd9d4c4, 0xa8483c][i % 4]).ball(r * 0.65, X + 0.05, 0.18 + r * 0.7, Z + 0.08, 5, 1, 0.6, 1);
    }
  }, land.tier >= 2 ? 0 : 1);
  yield;
  const bm = new THREE.Mesh(g, solidMat());
  bm.userData.own = true;
  G.add(bm);
  const partes: THREE.BufferGeometry[] = [];
  ls.forEach((l, k) => {
    let X = -(largura(l) * h) / 2;
    [...l].forEach((ch, i) => {
      const wl = largura(ch) * h;
      if (ch !== ' ') {
        const c = est === 'cor' ? ALEGRE[i % ALEGRE.length] : est === 'muro' ? cor : 0xe6e2d6;
        const t = nome3d(ch, h, c, est === 'cor' ? c : 0xb9b3a6);
        t.translate(X + wl / 2, y0 + (ls.length - 1 - k) * h * 1.2, est === 'muro' ? -0.12 : 0);
        partes.push(t);
      }
      X += wl;
    });
  });
  const lm = new THREE.Mesh(mergeGeometries(partes)!, solidMat());
  for (const t of partes) t.dispose();
  lm.userData.own = true;
  G.add(lm);
  yield;
  road.sample(q.s, O);
  G.position.set(x, y + 0.15, z);
  // virado para quem vem pela rodovia, um pouco aberto para a pista
  G.rotation.y = O[3] + Math.PI + (q.lat > 0 ? 0.42 : -0.42);
  grp.add(G);
}
/** lugar do marco: grande e livre, à vista de quem chega no trevo */
const guardaM = new WeakMap<Urb, Lt | null>();
export function lugarMarco(u: Urb): Lt | null {
  let q = guardaM.get(u);
  if (q !== undefined) return q;
  q = null;
  const k = MARCOS[u.id];
  const l = letreiro(u);
  if (k) {
    const r = k.r;
    busca: for (let d = 30; d < 420; d += 12)
      for (const s of [u.centro + d, u.centro - d])
        for (const lat of [-(HALF + r + 7), HALF + r + 7, -(HALF + r + 20), HALF + r + 20, HALF + r + 34]) {
          const D = u.sep(s);
          if (!u.dentro(s, -60) || Math.hypot(s - l.s, lat - l.lat) < r + 15 || u.reservado(s, lat, r) || !u.vago(s, lat + (lat > 0 && D > 1 ? D : 0), r)) continue;
          q = { s, lat: lat + (lat > 0 && D > 1 ? D : 0), r };
          break busca;
        }
  }
  guardaM.set(u, q);
  return q;
}
/* ------------------------------ primeira fila de casas ------------------------------ */
const idx = (n: string) => PECA + CASAS.findIndex((c) => c.id === n);
const BAIXAS = ['terrea1', 'plati1', 'terrea2', 'loja1', 'terrea3', 'plati2', 'loja2', 'sobrado1', 'sobrado2'];
export function fila(u: Urb, pop: number, put: Put): void {
  const feito: [number, number, number][] = [];
  const lt = letreiro(u);
  const mc = lugarMarco(u);
  const cabe = (s: number, lat: number, m: number) => {
    if (u.perto(s, lat) < HALF + m + 2 || u.reservado(s, lat, m) || !u.dentro(s, -8) || Math.hypot(s - lt.s, lat - lt.lat) < m + lt.r + 4 || (mc && Math.hypot(s - mc.s, lat - mc.lat) < m + mc.r + 3)) return false;
    if (!u.vago(s, lat, m * 0.72)) return false;
    return !feito.some((q) => Math.hypot(q[0] - s, q[1] - lat) < (q[2] + m) * 0.92);
  };
  const poe = (id: string, s: number, lat: number, tam: number, g: number, n: number) => {
    const m = CASAS.find((c) => c.id === id)!.meia * tam;
    if (!cabe(s, lat, m)) return false;
    feito.push([s, lat, m]);
    // a frente fica virada para a pista, no esquadro do lote
    const quer = -Math.sign(lat) * (Math.PI / 2);
    let best = g;
    for (let k = 0; k < 4; k++) {
      const a = g + (k * Math.PI) / 2;
      const d = (x: number) => Math.abs(x - quer - Math.PI * 2 * Math.round((x - quer) / (Math.PI * 2)));
      if (d(a) < d(best)) best = a;
    }
    put(idx(id), s, lat, tam, best, 0.8 + hash2(n, 5) * 0.2);
    return true;
  };
  u.predios.forEach((p, i) => {
    const a = p.l * p.w;
    const r = hash2(i + 3, 17);
    const e = Math.max(0.85, Math.min(1.15, Math.sqrt(a) / 11.5));
    if (p.tipo === 1) poe(a > 420 ? 'igreja2' : 'igreja1', p.s, p.lat, a > 420 ? 1.1 : 0.85, p.g, i);
    else if (p.tipo === 2) poe('silos', p.s, p.lat, 0.9, p.g, i);
    else if (p.tipo === 4) poe('predio3', p.s, p.lat, 1, p.g, i);
    else if (p.andares > 7) poe(p.andares > 11 ? 'predio14' : 'predio9', p.s, p.lat, 1, p.g, i);
    else if (p.andares > 2) poe(p.andares > 4 ? 'predio6' : 'predio4', p.s, p.lat, 1, p.g, i);
    else if (a > 380 || p.tipo === 3) poe(r < 0.5 ? 'galpao1' : 'galpao2', p.s, p.lat, Math.max(0.9, Math.min(1.5, Math.sqrt(a) / 18)), p.g, i);
    else poe(p.andares === 2 ? (r < 0.5 ? 'sobrado1' : 'sobrado2') : BAIXAS[Math.floor(r * 7)], p.s, p.lat, e, p.g, i);
  });
  // onde o mapa não tem as casas desenhadas mas diz que há cidade: loja, oficina e casa na beira
  const beira = ['galpao1', 'loja1', 'terrea2', 'plati1', 'galpao2', 'loja2', 'terrea1', 'sobrado1', 'plati2'];
  for (const sg of [1, -1] as const)
    for (let s = u.s0 + 20, i = 0; s < u.s1 - 20; i++) {
      const k = i * 2 + (sg > 0 ? 1 : 0);
      const f = u.fundo(s, sg) + (pop > 200000 ? 1 : 0);
      const perto = Math.abs(s - u.centro) < 520 ? 0.3 : 0;
      if (hash2(k, 81) < Math.min(0.92, f * 0.16 + (f ? perto : 0))) {
        const id = pop > 230000 && hash2(k, 82) > 0.86 ? 'predio6' : pop > 60000 && hash2(k, 82) > 0.85 ? 'predio4' : beira[Math.floor(hash2(k, 83) * beira.length)];
        const D = sg > 0 ? u.sep(s) : 0;
        for (const d of [24, 32, 42]) if (poe(id, s, sg * (D + d + hash2(k, 84) * 3), 0.92 + hash2(k, 85) * 0.16, sg * (Math.PI / 2) + (hash2(k, 86) - 0.5) * 0.06, k + 500)) break;
      }
      s += 15 + hash2(k, 87) * 12;
    }
  if (pop > 12000 && u.fundo(u.centro, u.lado) > 0) for (const d of [150, -170, 230, -260]) if (poe('caixa', u.centro + d, u.lado * 62, 1, 0, 9)) break;
}
/* ------------------------------ cartaz: o resto da cidade ------------------------------ */
const CART = 200;
const CART_H = 30;
const cartazes: (THREE.MeshLambertMaterial | null)[] = [null, null, null];
function cartaz(k: number): THREE.MeshLambertMaterial {
  if (cartazes[k]) return cartazes[k]!;
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 256;
  const x = c.getContext('2d')!;
  const E = 2048 / CART;
  const R = (i: number, j: number) => hash2(i + k * 991, j + 300);
  const PAR = ['#b7a88f', '#a9a79c', '#c4b9a3', '#b39c86', '#9fa8a3', '#c9c3b4', '#ad9a90'];
  const TEL = ['#7a4a38', '#865644', '#6f6a63', '#8a5a45', '#5f625f'];
  const caixa = (cx: number, w: number, h: number, i: number) => {
    // repete na emenda
    for (const d of [-2048, 0, 2048]) {
      const X = cx * E + d;
      x.fillStyle = PAR[Math.floor(R(i, 1) * PAR.length)];
      x.fillRect(X, 256 - h * 8, w * E, h * 8);
      x.fillStyle = 'rgba(0,0,0,.16)';
      x.fillRect(X + w * E * 0.72, 256 - h * 8, w * E * 0.28, h * 8);
      if (h < 9) {
        x.fillStyle = TEL[Math.floor(R(i, 2) * TEL.length)];
        x.beginPath();
        x.moveTo(X - 4, 256 - h * 8 + 1);
        x.lineTo(X + w * E * 0.2, 256 - h * 8 - 13);
        x.lineTo(X + w * E * 0.8, 256 - h * 8 - 13);
        x.lineTo(X + w * E + 4, 256 - h * 8 + 1);
        x.fill();
      }
      x.fillStyle = 'rgba(38,44,48,.62)';
      for (let y = 1.2; y < h - 0.8; y += 2.9) for (let a = 0.9; a < w - 0.9; a += 2.1) x.fillRect(X + a * E, 256 - (y + 1.3) * 8, 9, 9);
    }
  };
  const mato = (cx: number, r: number, i: number) => {
    for (const d of [-2048, 0, 2048]) for (let q = 0; q < 9; q++) {
      const v = 38 + R(i * 9 + q, 8) * 30;
      x.fillStyle = `rgb(${v * 0.95},${v * 1.25},${v * 0.62})`;
      x.beginPath();
      x.ellipse(cx * E + d + (R(i * 9 + q, 9) - 0.5) * r * E * 1.7, 256 - r * 8 * (0.45 + R(i * 9 + q, 10) * 0.75), r * E * 0.5, r * 8 * 0.52, 0, 0, 7);
      x.fill();
    }
  };
  // fundo → frente
  for (let i = 0; i < [0, 9, 26][k]; i++) caixa(R(i, 3) * CART, 9 + R(i, 4) * 8, [0, 9 + R(i, 5) * 8, 11 + R(i, 5) ** 1.6 * 19][k], i);
  for (let i = 0; i < 26; i++) mato(R(i, 6) * CART, 4 + R(i, 7) * 3.5, i);
  for (let i = 0; i < 34; i++) caixa(R(i + 90, 3) * CART, 7 + R(i + 90, 4) * 6, 4 + R(i + 90, 5) * 4, i + 90);
  for (let i = 40; i < 78; i++) mato(R(i, 6) * CART, 2 + R(i, 7) * 2.6, i);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return (cartazes[k] = new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.45, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.12 }));
}
function fundo(road: Road, land: RoadWorld, u: Urb, pop: number, sA: number, sB: number): THREE.Mesh | null {
  const P: number[] = [];
  const N: number[] = [];
  const U: number[] = [];
  const I: number[] = [];
  for (const sg of [1, -1]) {
    let ant = false;
    const passo = 40;
    for (let s = sA; s <= sB; s += passo) {
      const m = Math.min(u.s1 - 5, Math.max(u.s0 + 5, s));
      const f = Math.max(u.fundo(m - 40, sg), u.fundo(m + 40, sg));
      const k = u.dentro(s, 60) && f > 0 && !u.eixo.pontes.some((p) => s > u.s(p[0]) - 30 && s < u.s(p[1]) + 30) && !u.reservado(s, sg * 40, 20) ? Math.min(1, 0.45 + f * 0.14) : 0;
      const lat = sg * (104 + (sg > 0 ? Math.min(30, u.sep(m)) : 0));
      road.sample(s, O);
      const X = O[0] + Math.cos(O[3]) * lat;
      const Z = O[2] - Math.sin(O[3]) * lat;
      const y = land.far.height(X, Z, s)[0] - 1.2;
      const v = P.length / 3;
      const h = CART_H * Math.max(0.02, k);
      P.push(X, y, Z, X, y + h, Z);
      N.push(0, 1, 0, 0, 1, 0);
      const uu = (((s % (CART * 40)) + CART * 40) / CART) * sg;
      U.push(uu, 0, uu, 1);
      if (ant || k) if (s > sA) I.push(v - 2, v, v - 1, v - 1, v, v + 1);
      ant = k > 0;
    }
  }
  if (!I.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  const m = new THREE.Mesh(g, cartaz(pop > 230000 ? 2 : pop > 60000 ? 1 : 0));
  m.userData.own = true;
  return m;
}
/* ------------------------------ montagem ------------------------------ */
export function* entrada(road: Road, land: RoadWorld, u: Urb, p: Ponto, sA: number, sB: number, grp: THREE.Group): Generator<void, void> {
  if (sB < u.s0 - 60 || sA > u.s1 + 60) return;
  const m = new Malha(road, land, u);
  contraria(m, sA, sB);
  yield;
  vias(m, sA, sB);
  yield;
  for (const i of u.ilhas) if (i.s >= sA && i.s < sB) (canteiro(m, i), yield);
  // seta em frente antes de cada trevo e onde a mão se divide
  for (const [a, b] of u.trevos) for (const s of [a - 70, a - 30, (a + b) / 2]) if (s >= sA && s < sB) seta(m, s, -1.9, 1, 0);
  const q = m.mesh();
  if (q) grp.add(q);
  yield;
  const g = geom((b) => miudos(b, road, land, u, sA, sB), land.tier >= 2 ? 0 : 1);
  if (g.attributes.position?.count) {
    const s = new THREE.Mesh(g, solidMat());
    s.userData.own = true;
    grp.add(s);
  }
  yield;
  const f = fundo(road, land, u, p.pop, sA, sB);
  if (f) grp.add(f);
  for (const v of u.vias)
    for (const e of [0, 1] as const) {
      if (!v.fim[e]) continue;
      const w = espera(u, v, e);
      if (!w || w.s < sA || w.s >= sB) continue;
      yield;
      // à direita de quem chega, de frente para ele
      const r = v.w / 2 + 0.9;
      land.place(grp, aviso(v.fim[e] === 2 ? 'pare' : 'pref'), w.s - w.ds * 0.5 + w.dl * r, w.lat - w.dl * 0.5 - w.ds * r, Math.PI + Math.atan2(w.dl, w.ds));
    }
  for (const v of viadutos(u)) if (v.s >= sA && v.s < sB) yield* viaduto(road, land, u, v, grp);
  const l = letreiro(u);
  if (l.s >= sA && l.s < sB) yield* poeLetreiro(road, land, u, p, grp);
  const k = lugarMarco(u);
  if (k && k.s >= sA && k.s < sB) {
    yield;
    const o = marco3d(u.id, land.tier);
    if (o) {
      const c = xyz(road, land, u, k.s, k.lat);
      road.sample(k.s, O);
      o.position.set(c[0], c[1], c[2]);
      o.rotation.y = O[3] + Math.PI + (k.lat > 0 ? 0.7 : -0.7);
      grp.add(o);
    }
  }
}
/** o que segura o caminhão: meio-fio dos canteiros, encontros do viaduto, letreiro, marco e postes */
export function solidosUrb(road: Road, u: Urb, p: Solids): void {
  const cx = (s: number, lat: number, giro: number, w: number, l: number) => {
    road.sample(s, O);
    p.add(O[0] + Math.cos(O[3]) * lat, O[2] - Math.sin(O[3]) * lat, O[3] + giro, w, l, s);
  };
  for (const i of u.ilhas) {
    if (Math.abs(i.lat) > 60) continue;
    for (const [s0, l0, s1, l1] of anel(i, 9)) {
      const L = Math.hypot(s1 - s0, l1 - l0);
      if (L > 0.3 && u.perto((s0 + s1) / 2, (l0 + l1) / 2) > 5.5) cx((s0 + s1) / 2, (l0 + l1) / 2, Math.atan2(l1 - l0, s1 - s0), 0.12, L / 2);
    }
  }
  for (const v of viadutos(u)) for (const l of [v.a - 1.2, v.b + 1.2]) cx(v.s + (l * Math.cos(v.g)) / Math.sin(v.g), l, 0, 0.9, v.w / 2 + 1.2);
  for (const [s, l] of postes(u)) cx(s, l, 0, 0.14, 0.14);
  const l = letreiro(u);
  cx(l.s, l.lat, 0, Math.min(9, l.r), 0.8);
  const k = lugarMarco(u);
  if (k) cx(k.s, k.lat, 0, k.r * 0.6, k.r * 0.6);
}
