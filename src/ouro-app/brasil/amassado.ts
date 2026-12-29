/* ============================================================
 *  AMASSADO — chapa que bateu: dobra seca, não massa de modelar.
 *  Cada pancada é um plano: o que passa dele achata contra ele e o encontro vira vinco vivo; o que não passou fica reto,
 *  com a luz de fábrica. A malha é fatiada só na região da pancada. Onde raspou no asfalto a tinta sai até o metal.
 * ============================================================ */
import * as THREE from 'three';
import type { P3 } from '../../3d/model/mb';

export interface Dobra {
  /** x do chão: nada passa dele */
  chao: number;
  /** achata o que passa de n·p > d (k = quanto, ruga = zigue-zague dentro da parte achatada) */
  planos: { n: P3; d: number; k: number; ruga: number }[];
  /** vinco em V ao longo da linha perpendicular a `ao`: afunda no eixo dado; com `raio`, só em volta do ponto */
  vales: { eixo: 0 | 1; p: P3; ao: P3; larg: number; fundo: number; so: (q: THREE.Vector3) => boolean; raio?: number }[];
  /** a caixa entorta de lado: k metros por metro de altura acima de y0 */
  inclina?: { y0: number; k: number };
}
const serra = (x: number) => Math.abs((((x % 1) + 1) % 1) - 0.5) * 4 - 1;
/** desloca o ponto; devolve quanto a chapa dobrou */
export function dobra(p: THREE.Vector3, D: Dobra): number {
  const { x, y, z } = p;
  let f = 0;
  for (const v of D.vales) {
    if (!v.so(p)) continue;
    const q = [x - v.p[0], y - v.p[1], z - v.p[2]];
    let t = 1 - Math.abs(q[0] * v.ao[0] + q[1] * v.ao[1] + q[2] * v.ao[2]) / v.larg;
    if (v.raio) t = Math.min(t, 1 - Math.hypot(...q) / v.raio);
    if (t <= 0) continue;
    if (v.eixo === 0) p.x -= t * v.fundo;
    else p.y -= t * v.fundo;
    f += Math.abs(t * v.fundo) * 0.6;
  }
  for (const h of D.planos) {
    const [a, b, c] = h.n;
    const m = Math.hypot(a, b, c);
    const t = (a * p.x + b * p.y + c * p.z - h.d) / m;
    if (t <= 0) continue;
    // achata e sanfona: dobras que correm no sentido da pancada
    const q = t * h.k + Math.min(t, 0.22) * h.ruga * serra((z * 1.9 + y * 0.8 + x * 0.6) * (1 - 0.3 * Math.abs(c)) + b * 2) * 1.6;
    p.x -= (a / m) * q;
    p.y -= (b / m) * q;
    p.z -= (c / m) * q;
    f += t;
  }
  if (D.inclina && y > D.inclina.y0) p.x -= (y - D.inclina.y0) * D.inclina.k;
  p.x = Math.max(D.chao, p.x);
  return f;
}
const RISCO = new THREE.Color(0x8d8f90);
/** aplica no que o Mb montou: fatia, dobra, refaz a luz só onde mexeu e raspa a tinta */
export function chapa(o: THREE.Object3D, D: Dobra, corte: number): void {
  const mesh = o as THREE.Mesh;
  const g0 = mesh.geometry;
  const nomes = Object.keys(g0.attributes);
  const at = nomes.map((k) => g0.attributes[k] as THREE.BufferAttribute);
  const ip = nomes.indexOf('position');
  const ino = nomes.indexOf('normal');
  const ic = nomes.indexOf('color');
  const im = nomes.indexOf('aM');
  // atributo pode vir intercalado (o normal vem com um byte de sobra)
  const passo = at.map((a) => { const q = a as unknown as THREE.InterleavedBufferAttribute; return q.isInterleavedBufferAttribute ? [q.data.stride, q.offset] : [a.itemSize, 0]; });
  // vértices como números crus de cada atributo (os normalizados seguem na escala do buffer)
  const V: number[][] = [];
  const n0 = at[ip].count;
  for (let i = 0; i < n0; i++) V.push(at.flatMap((a, j) => Array.from({ length: a.itemSize }, (_, k) => (j === ino ? a.getComponent(i, k) : (a.array as unknown as number[])[i * passo[j][0] + passo[j][1] + k]))));
  const pos0 = at.map((_, i) => at.slice(0, i).reduce((s, a) => s + a.itemSize, 0));
  const P = pos0[ip];
  const p = new THREE.Vector3();
  const mexe = (v: number[]) => (p.set(v[P], v[P + 1], v[P + 2]), dobra(p, D) > 0.004);
  let T: [number, number, number][] = [];
  const I = g0.index;
  const n = I ? I.count : n0;
  for (let i = 0; i < n; i += 3) T.push(I ? [I.getX(i), I.getX(i + 1), I.getX(i + 2)] : [i, i + 1, i + 2]);
  // fatia aresta comprida perto da pancada; a conta só olha a aresta, então os vizinhos cortam no mesmo lugar
  const c = corte * corte;
  const longe = (a: number, b: number) => {
    const [u, w] = [V[a], V[b]];
    const d = (u[P] - w[P]) ** 2 + (u[P + 1] - w[P + 1]) ** 2 + (u[P + 2] - w[P + 2]) ** 2;
    if (d <= c) return false;
    if (mexe(u) || mexe(w)) return true;
    return mexe(u.map((q, i) => (q + w[i]) / 2));
  };
  for (let volta = 0; volta < 4 && corte > 0; volta++) {
    const meio = new Map<string, number>();
    const m = (a: number, b: number) => {
      const k = a < b ? a + '_' + b : b + '_' + a;
      let i = meio.get(k);
      if (i === undefined) (i = V.push(V[a].map((q, j) => (q + V[b][j]) / 2)) - 1), meio.set(k, i);
      return i;
    };
    const nova: typeof T = [];
    let fez = false;
    for (const [a, b, d] of T) {
      const [x, y, z] = [longe(a, b), longe(b, d), longe(d, a)];
      const k = +x + +y + +z;
      if (!k) { nova.push([a, b, d]); continue; }
      fez = true;
      if (k === 3) { const [e, f, h] = [m(a, b), m(b, d), m(d, a)]; nova.push([a, e, h], [e, b, f], [h, f, d], [e, f, h]); continue; }
      // gira até a aresta cortada (ou o par) ficar no começo
      const [q, r, s] = k === 1 ? (x ? [a, b, d] : y ? [b, d, a] : [d, a, b]) : !z ? [a, b, d] : !x ? [b, d, a] : [d, a, b];
      const e = m(q, r);
      if (k === 1) nova.push([q, e, s], [e, r, s]);
      else { const f = m(r, s); nova.push([q, e, f], [e, r, f], [q, f, s]); }
    }
    T = nova;
    if (!fez) break;
  }
  // dobra
  const F = V.map((v) => {
    p.set(v[P], v[P + 1], v[P + 2]);
    const f = dobra(p, D);
    const d = Math.abs(p.x - v[P]) + Math.abs(p.y - v[P + 1]) + Math.abs(p.z - v[P + 2]);
    v[P] = p.x; v[P + 1] = p.y; v[P + 2] = p.z;
    return d > 0.004 ? Math.max(f, 0.001) : 0;
  });
  // luz: triângulo parado guarda a de fábrica; o que dobrou junta só vizinho com menos de 24 graus
  const N: THREE.Vector3[] = [];
  const casa = new Map<string, number[]>();
  const [a1, b1] = [new THREE.Vector3(), new THREE.Vector3()];
  const chave = (v: number[]) => `${Math.round(v[P] * 500)},${Math.round(v[P + 1] * 500)},${Math.round(v[P + 2] * 500)}`;
  const nk = V.map(chave);
  T.forEach((t, i) => {
    const [u, w, q] = t.map((k) => V[k]);
    a1.set(w[P] - u[P], w[P + 1] - u[P + 1], w[P + 2] - u[P + 2]);
    b1.set(q[P] - u[P], q[P + 1] - u[P + 1], q[P + 2] - u[P + 2]);
    N.push(new THREE.Vector3().crossVectors(a1, b1));
    if (t.some((k) => F[k])) for (const k of t) { const l = casa.get(nk[k]); if (l) l.push(i); else casa.set(nk[k], [i]); }
  });
  const out: number[][] = at.map(() => []);
  const raspa = im >= 0 && ic >= 0;
  const u8 = im >= 0 && at[im].normalized ? 255 : 1;
  const esc = ic >= 0 ? (at[ic].normalized ? (at[ic].array instanceof Uint16Array ? 65535 : 255) : 1) : 1;
  const nv = new THREE.Vector3();
  T.forEach((t, i) => {
    const mudou = t.some((k) => F[k]);
    const un = mudou ? N[i].clone().normalize() : N[i];
    for (const k of t) {
      const v = V[k];
      at.forEach((a, j) => { for (let q = 0; q < a.itemSize; q++) out[j].push(v[pos0[j] + q]); });
      if (!mudou) continue;
      nv.set(0, 0, 0);
      for (const h of casa.get(nk[k])!) { const m = N[h]; if (m.dot(un) > 0.91 * m.length()) nv.add(m); }
      nv.normalize();
      const o3 = out[ino].length - at[ino].itemSize;
      out[ino][o3] = nv.x; out[ino][o3 + 1] = nv.y; out[ino][o3 + 2] = nv.z;
      if (!raspa) continue;
      const am = out[im].length - at[im].itemSize;
      if (out[im][am] > 0.96 * u8) continue;
      // encostou no chão: metal riscado em listras; dobrou: a tinta lasca na crista
      const chao = v[P] < D.chao + 0.035;
      const listra = 0.5 + 0.5 * serra(v[P + 1] * 5.3 + v[P + 2] * 0.35);
      const f = chao ? 0.55 + 0.4 * listra : Math.min(0.5, Math.max(0, F[k] - 0.05) * 0.9) * (0.4 + 0.6 * listra);
      if (f <= 0) continue;
      const cc = out[ic].length - at[ic].itemSize;
      out[ic][cc] += (RISCO.r * esc - out[ic][cc]) * f; out[ic][cc + 1] += (RISCO.g * esc - out[ic][cc + 1]) * f; out[ic][cc + 2] += (RISCO.b * esc - out[ic][cc + 2]) * f;
      out[im][am + 1] = Math.max(out[im][am + 1], f * 0.8 * u8);
      out[im][am + 2] = Math.min(u8, out[im][am + 2] + f * 0.35 * u8);
    }
  });
  const g = new THREE.BufferGeometry();
  at.forEach((a, j) => {
    const C = (j === ino ? Float32Array : a.array.constructor) as new (l: number[]) => THREE.TypedArray;
    g.setAttribute(nomes[j], new THREE.BufferAttribute(new C(out[j]), a.itemSize, j !== ino && a.normalized));
  });
  g.computeBoundingSphere();
  mesh.geometry = g;
}
