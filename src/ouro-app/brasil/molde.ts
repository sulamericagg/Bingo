/* ============================================================
 *  MOLDE — as pessoas realistas do elenco (src/3d/people) em versão leve, dobradas na pose pedida e escritas direto na peça.
 *  O arquivo sai de scripts/people/molde.mjs. Enquanto ele não chega, `molda` devolve falso e quem chama desenha o antigo.
 * ============================================================ */
import * as THREE from 'three';
import type { Surf } from '../../3d/model/mats';
import { geom, type Mb, type P3 } from '../../3d/model/mb';
import type { Gente } from './gente';
import url from './molde.bin?url';

interface Molde {
  alt: number;
  j: THREE.Vector3[];
  palma: THREE.Vector3[];
  /** para onde apontam os dedos */
  dedo: THREE.Vector3[];
  p: Int16Array;
  b: Uint8Array;
  c: Uint8Array;
  i: Uint16Array;
}
let M: Molde[] = [];
function abre(a: ArrayBuffer): Molde[] {
  let o = 4;
  const pula = (n: number) => (o += n + ((4 - (n % 4)) % 4));
  return Array.from({ length: new Int32Array(a, 0, 1)[0] }, () => {
    const [nv, ni] = new Int32Array(a, o, 2);
    pula(8);
    const f = new Float32Array(a, o, 1 + 45 + 12);
    pula(f.byteLength);
    const p = new Int16Array(a, o, nv * 3);
    pula(p.byteLength);
    const b = new Uint8Array(a, o, nv * 3);
    pula(b.byteLength);
    const c = new Uint8Array(a, o, nv * 4);
    pula(c.byteLength);
    const i = new Uint16Array(a, o, ni);
    pula(i.byteLength);
    const v = (k: number) => new THREE.Vector3(f[k], f[k + 1], f[k + 2]);
    return { alt: f[0], j: Array.from({ length: 15 }, (_, k) => v(1 + k * 3)), palma: [v(46), v(52)], dedo: [v(49), v(55)], p, b, c, i };
  });
}
export const moldes: Promise<void> = fetch(url).then((r) => r.arrayBuffer()).then((a) => void (M = abre(a))).catch(() => undefined);

const PELE: Surf = [0.6, 0, 0, 0], PANO: Surf = [0.93, 0, 0, 0], COISA: Surf = [0.7, 0, 0, 0.1];
/** quem serve para o que se pede (ordem de LISTA em src/3d/people/molde-dev.ts) */
const TIPO = { bone: [0, 1, 2, 3], livre: [4, 5, 6, 7, 8, 9, 10], mulher: [11, 12, 13, 14, 15], careca: [16, 17, 18, 5] };
function escolhe(g: Gente): Molde {
  const l = g.mulher || g.saia || g.chapeu === 'lenco' ? TIPO.mulher : g.chapeu === 'capacete' || g.chapeu === 'palha' ? TIPO.careca : g.chapeu === 'bone' ? TIPO.bone : TIPO.livre;
  return M[l[(Math.imul((g.camisa ^ (g.calca << 3) ^ (g.pele ?? 0)) + 77, 2654435761) >>> 16) % l.length]];
}
/** versão de atrás do vidro: vértices juntados em cubos de 4,5 cm (cabeça: 1,7), sem perna do joelho para baixo */
const LEVES = new Map<Molde, Molde>();
function leve(m: Molde): Molde {
  const velho = LEVES.get(m);
  if (velho) return velho;
  const n = m.p.length / 3, de = new Uint16Array(n), chave = new Map<string, number>(), soma: number[][] = [], b: number[] = [], c: number[] = [];
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]], T = m.b[i * 3] === 2 ? 170 : 450, k = `${Math.floor(x / T)},${Math.floor(y / T)},${Math.floor(z / T)},${m.c[i * 4 + 3]}`;
    let e = chave.get(k);
    if (e === undefined) {
      chave.set(k, (e = soma.length));
      soma.push([0, 0, 0, 0]);
      b.push(m.b[i * 3], m.b[i * 3 + 1], m.b[i * 3 + 2]);
      c.push(...m.c.subarray(i * 4, i * 4 + 4));
    }
    de[i] = e;
    [x, y, z, 1].forEach((v, q) => (soma[e][q] += v));
  }
  const ix: number[] = [];
  for (let t = 0; t < m.i.length; t += 3) {
    const f = [de[m.i[t]], de[m.i[t + 1]], de[m.i[t + 2]]];
    if (f[0] !== f[1] && f[1] !== f[2] && f[0] !== f[2] && !f.every((e) => [10, 11, 13, 14].includes(b[e * 3]))) ix.push(...f);
  }
  const o: Molde = { ...m, p: Int16Array.from(soma.flatMap((a) => [a[0] / a[3], a[1] / a[3], a[2] / a[3]])), b: Uint8Array.from(b), c: Uint8Array.from(c), i: Uint16Array.from(ix) };
  LEVES.set(m, o);
  return o;
}
const X = new THREE.Vector3(1, 0, 0);
/** giro que leva o par (direção, dobradiça) do repouso para o novo */
function giro(d0: THREE.Vector3, h0: THREE.Vector3, d1: THREE.Vector3, h1: THREE.Vector3): THREE.Quaternion {
  const base = (d: THREE.Vector3, h: THREE.Vector3) => {
    const y = d.clone().normalize(), x = h.clone().addScaledVector(y, -h.dot(y)).normalize();
    return new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y));
  };
  return new THREE.Quaternion().setFromRotationMatrix(base(d1, h1).multiply(base(d0, h0).transpose()));
}
interface Osso {
  q: THREE.Quaternion;
  /** onde o osso começa no repouso e agora */
  a: THREE.Vector3;
  n: THREE.Vector3;
}
/** dois ossos do ombro (ou quadril) até o alvo, com o meio puxado para `polo` */
function membro(A: THREE.Vector3, B: THREE.Vector3, C: THREE.Vector3, n: THREE.Vector3, alvo: THREE.Vector3, polo: THREE.Vector3, padrao: THREE.Vector3 | null): [Osso, Osso, THREE.Vector3] {
  const d1 = B.clone().sub(A), d2 = C.clone().sub(B), l1 = d1.length(), l2 = d2.length();
  let h = new THREE.Vector3().crossVectors(d1, d2);
  if (padrao && (h.length() < 0.06 * l1 * l2 || h.dot(padrao) < 0)) h = padrao.clone();
  const r = alvo.clone().sub(n), L = Math.min(l1 + l2 - 0.004, Math.max(Math.abs(l1 - l2) + 0.03, r.length()));
  r.normalize();
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const p = polo.clone().addScaledVector(r, -polo.dot(r)).normalize();
  const m = n.clone().addScaledVector(r, x).addScaledVector(p, y), f = n.clone().addScaledVector(r, L);
  const e1 = m.clone().sub(n), e2 = f.clone().sub(m), h1 = new THREE.Vector3().crossVectors(e1, e2);
  return [{ q: giro(d1, h, e1, h1), a: A, n }, { q: giro(d2, h, e2, h1), a: B, n: m }, f];
}
const lin = new Float32Array(256).map((_, i) => ((i / 255 + 0.055) / 1.055) ** 2.4);
const _c = new THREE.Color();
/** dedos fechados em volta do que a mão segura: dobra a mão do repouso para a palma, a partir dos nós */
function fecha(m: Molde, i: number, p: THREE.Vector3, mao: 5 | 8): void {
  if (m.b[i * 3] !== mao) return;
  const s = mao === 5 ? 0 : 1, w = m.j[mao], d = m.dedo[s], q = m.palma[s];
  const l = (p.x - w.x) * d.x + (p.y - w.y) * d.y + (p.z - w.z) * d.z, a0 = 0.078, r = 0.026;
  if (l <= a0) return;
  const h = (p.x - w.x) * q.x + (p.y - w.y) * q.y + (p.z - w.z) * q.z, a = Math.min(2.7, (l - a0) / r), R = r - h;
  p.addScaledVector(d, a0 + Math.sin(a) * R - l).addScaledVector(q, r - Math.cos(a) * R - h);
}
/** colete refletivo por cima da camisa, com as faixas cortadas retas na altura certa */
function colete(b: Mb, m: Molde, P: Float32Array, k: number, cor: number): void {
  const n = P.length / 3, y0 = m.j[0].y - 0.01, y1 = m.j[2].y - 0.055, H = y1 - y0;
  const cortes = [y0, y0 + H * 0.2, y0 + H * 0.31, y0 + H * 0.52, y0 + H * 0.63, y1 + 0.2], cores = [cor, 0xd9dccf, cor, 0xd9dccf, cor];
  const N = new Float32Array(n * 3), larg = Math.abs(m.j[3].x) - 0.012, L: number[] = [];
  for (let t = 0; t < m.i.length; t += 3) {
    const f = [m.i[t], m.i[t + 1], m.i[t + 2]];
    if (!f.every((i) => m.c[i * 4 + 3] === 1 && ![4, 5, 7, 8].includes(m.b[i * 3]))) continue;
    const [i, j, q] = f.map((e) => e * 3);
    const ux = P[j] - P[i], uy = P[j + 1] - P[i + 1], uz = P[j + 2] - P[i + 2], vx = P[q] - P[i], vy = P[q + 1] - P[i + 1], vz = P[q + 2] - P[i + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const e of [i, j, q]) (N[e] += x), (N[e + 1] += y), (N[e + 2] += z);
    L.push(...f);
  }
  // [altura no repouso, lado no repouso para cada cava (abre para baixo do ombro), ponto, normal]
  const yo = m.j[3].y;
  type V = number[];
  const junto = (a: V, c: V, t: number): V => a.map((e, i) => e + (c[i] - e) * t);
  const corta = (p: V[], e: number, lim: number, acima: boolean): V[] => {
    const o: V[] = [];
    p.forEach((a, i) => {
      const c = p[(i + 1) % p.length], da = acima ? a[e] - lim : lim - a[e], dc = acima ? c[e] - lim : lim - c[e];
      if (da >= 0) o.push(a);
      if (da >= 0 !== dc >= 0) o.push(junto(a, c, da / (da - dc)));
    });
    return o;
  };
  for (let t = 0; t < L.length; t += 3) {
    const base = [L[t], L[t + 1], L[t + 2]].map((i) => {
      const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1, u = [0, 1, 2].map((e) => N[i * 3 + e] / l);
      return [m.p[i * 3 + 1] / 10000, ...[1, -1].map((s) => (s * m.p[i * 3] - 0.42 * Math.max(0, yo * 10000 - m.p[i * 3 + 1])) / 10000), ...u.map((e, c) => P[i * 3 + c] + e * 0.014 * k), ...u];
    });
    const lados = corta(corta(base, 1, larg, false), 2, larg, false);
    for (let f = 0; f < 5; f++) {
      if (lados.length < 3) break;
      const p = corta(corta(lados, 0, cortes[f], true), 0, cortes[f + 1], false);
      if (p.length < 3) continue;
      _c.setHex(cores[f]);
      const id = p.map((a) => b.ponto(f % 2 ? [0.45, 0, 0, 0] : PANO, _c, a[3], a[4], a[5], a[6], a[7], a[8]));
      for (let e = 2; e < id.length; e++) b.tri(id[0], id[e - 1], id[e]);
    }
  }
}
/** escreve os triângulos da pessoa em `b` */
function escreve(b: Mb, m: Molde, g: Gente, P: Float32Array): void {
  const n = P.length / 3, N = new Float32Array(n * 3), idx = m.i;
  for (let t = 0; t < idx.length; t += 3) {
    const [i, j, k] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
    const ux = P[j] - P[i], uy = P[j + 1] - P[i + 1], uz = P[j + 2] - P[i + 2], vx = P[k] - P[i], vy = P[k + 1] - P[i + 1], vz = P[k + 2] - P[i + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const q of [i, j, k]) (N[q] += x), (N[q + 1] += y), (N[q + 2] += z);
  }
  const cor = (h: number): number[] => (_c.setHex(h), [_c.r, _c.g, _c.b]);
  const tinta = [null, cor(g.camisa), cor(g.calca), null, cor(g.corChapeu ?? 0x3d5168)];
  const id = new Int32Array(n).fill(-1);
  const poe = (i: number): number => {
    if (id[i] >= 0) return id[i];
    const c = m.c[i * 4 + 3], T = tinta[c], r = m.c[i * 4], l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1;
    if (T) {
      const k = Math.max(0.42, Math.min(1.45, (r / 128) ** 1.6));
      _c.setRGB(Math.min(1, T[0] * k), Math.min(1, T[1] * k), Math.min(1, T[2] * k));
    } else _c.setRGB(lin[r], lin[m.c[i * 4 + 1]], lin[m.c[i * 4 + 2]]);
    return (id[i] = b.ponto(c === 0 ? PELE : c === 3 ? COISA : PANO, _c, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3] / l, N[i * 3 + 1] / l, N[i * 3 + 2] / l));
  };
  for (let t = 0; t < idx.length; t += 3) {
    b.tri(poe(idx[t]), poe(idx[t + 1]), poe(idx[t + 2]));
  }
}
const v = (p: P3, k = 1): THREE.Vector3 => new THREE.Vector3(p[0] / k, p[1] / k, p[2] / k);
const leva = (o: Osso, p: THREE.Vector3) => p.clone().sub(o.a).applyQuaternion(o.q).add(o.n);
/** a pose pedida, osso por osso; `aberto` = cotovelo para o lado (0 a 1) em cada braço */
function ossos(m: Molde, g: Gente, k: number, aberto?: [number, number]): Osso[] {
  const J = m.j, cur = g.curva ?? 0, fase = g.passo ?? -1, anda = fase >= 0;
  // quadril: baixa um pouco no passo, no sentado fica na altura do banco
  const alto = g.sentado || g.montado ? 0.93 / k : J[9].y - (anda ? 0.035 : 0.012);
  const sobe = new THREE.Vector3(0, alto - J[9].y, 0);
  const O: Osso[] = [];
  const reto = new THREE.Quaternion();
  O[0] = { q: reto, a: J[0], n: J[0].clone().add(sobe) };
  const bal = anda ? Math.sin(fase * Math.PI * 2) : 0;
  const tr = new THREE.Quaternion().setFromEuler(new THREE.Euler(cur + (anda ? 0.05 : 0.01), bal * 0.1, 0));
  O[1] = { q: tr, a: J[1], n: J[1].clone().add(sobe) };
  O[2] = { q: new THREE.Quaternion().setFromEuler(new THREE.Euler(cur * 0.72, 0, 0)), a: J[2], n: leva(O[1], J[2]) };
  for (const s of [1, -1] as const) {
    const a = s > 0 ? 3 : 6, c = s > 0 ? 9 : 12, f = (fase + (s > 0 ? 0 : 0.5)) * Math.PI * 2;
    // braço: mão pedida, ou solta ao lado do corpo com o balanço do passo
    const ped = s > 0 ? g.maoE : g.maoD, om = leva(O[1], J[a]);
    const solta = new THREE.Vector3(s * (Math.abs(J[a].x) + 0.075), J[a].y - 0.5, 0.05 + (anda ? -Math.sin(f) * 0.2 : 0));
    const alvo = ped ? v(ped, k) : leva(O[1], solta);
    // o alvo é a palma; o punho fica uns 8 cm antes
    if (ped) alvo.addScaledVector(alvo.clone().sub(om).normalize(), -0.08);
    const [q1, q2, fim] = membro(J[a], J[a + 1], J[a + 2], om, alvo, ped && aberto ? new THREE.Vector3(s * (0.25 + aberto[s > 0 ? 0 : 1]), -1 + aberto[s > 0 ? 0 : 1] * 0.75, -0.35) : new THREE.Vector3(s * (ped ? 0.55 : 0.25), -0.5, ped ? -0.5 : -1), null);
    O[a] = q1;
    O[a + 1] = q2;
    O[a + 2] = { q: q2.q, a: J[a + 2], n: fim };
    // perna: os mesmos pés da figura antiga
    const qd = leva(O[0], J[c]);
    let pe = new THREE.Vector3(s * 0.12, J[c + 2].y, s > 0 ? 0.01 : 0.05), jo = new THREE.Vector3(s * 0.12, 0, 1), ponta = 0;
    if (g.montado) (pe = v([s * 0.42, 0.22, 0.08], k)), (jo = new THREE.Vector3(s * 0.7, 0.2, 1));
    else if (g.sentado) (pe = v([s * 0.12, 0.5, 0.44], k)), (jo = new THREE.Vector3(s * 0.1, 0.6, 1));
    else if (anda) {
      const z = Math.sin(f) * 0.29, y = Math.max(0, Math.cos(f)) * 0.12;
      ponta = z < 0 ? -z * 1.9 : -z * 0.75;
      pe = new THREE.Vector3(s * 0.09, J[c + 2].y + y + Math.max(0, ponta) * 0.12, z);
    }
    const [p1, p2, tz] = membro(J[c], J[c + 1], J[c + 2], qd, pe, jo, X);
    O[c] = p1;
    O[c + 1] = p2;
    O[c + 2] = { q: new THREE.Quaternion().setFromEuler(new THREE.Euler(ponta, s * 0.05, 0)), a: J[c + 2], n: tz };
  }
  return O;
}
const UM = new THREE.Vector3(1, 1, 1), _t = new THREE.Matrix4();
const matriz = (o: Osso, em = new THREE.Matrix4()) => em.compose(o.n, o.q, UM).multiply(_t.makeTranslation(-o.a.x, -o.a.y, -o.a.z));
/** `solto` = no repouso e em tamanho natural, para o esqueleto dobrar depois; `fechada` = que mãos seguram alguma coisa */
export function molda(b: Mb, g: Gente, solto?: { fechada: [boolean, boolean] }): boolean {
  if (!M.length || b.far) return false;
  const m = g.leve ? leve(escolhe(g)) : escolhe(g), J = m.j, k = solto ? 1 : ((g.alt ?? 1) * 1.72) / m.alt, cur = solto ? 0 : (g.curva ?? 0);
  const O: Osso[] = solto ? J.map((a) => ({ q: new THREE.Quaternion(), a, n: a.clone() })) : ossos(m, g, k);
  const mats = O.map((o) => matriz(o).elements), [fE, fD] = solto?.fechada ?? [!!g.maoE, !!g.maoD];
  const n = m.p.length / 3, P = new Float32Array(n * 3), pt = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    pt.set(m.p[i * 3] / 10000, m.p[i * 3 + 1] / 10000, m.p[i * 3 + 2] / 10000);
    if (fE) fecha(m, i, pt, 5);
    if (fD) fecha(m, i, pt, 8);
    const { x, y, z } = pt, w = m.b[i * 3 + 2] / 255;
    const A = mats[m.b[i * 3]], B = mats[m.b[i * 3 + 1]];
    for (let e = 0; e < 3; e++) P[i * 3 + e] = k * ((A[e] * x + A[e + 4] * y + A[e + 8] * z + A[e + 12]) * w + (B[e] * x + B[e + 4] * y + B[e + 8] * z + B[e + 12]) * (1 - w));
  }
  escreve(b, m, g, P);
  if (g.colete) colete(b, m, P, k, 0xe0641a);
  if (g.chapeu === 'capacete') {
    const c = leva(O[2], new THREE.Vector3(J[2].x, m.alt - 0.088, J[2].z + 0.022)).multiplyScalar(k), e = b.lo ? 14 : 20;
    b.at(c.x, c.y, c.z, () => {
      b.use([0.38, 0, 0, 0], g.corChapeu ?? 0xd9a520).lathe([[0.118, 0], [0.121, 0.012], [0.117, 0.05], [0.1, 0.086], [0.062, 0.11], [0, 0.118]], 'y', 0, 0, 0, e);
      b.box(0.15, 0.012, 0.075, 0, 0.007, 0.128, 0.005).box(0.03, 0.02, 0.17, 0, 0.108, -0.004, 0.008);
    }, cur * 0.72 - 0.05, 0, 0);
  }
  if (g.chapeu === 'palha') {
    // chapéu de palha assentado na cabeça, inclinado com ela
    const c = leva(O[2], new THREE.Vector3(J[2].x, m.alt - 0.085, J[2].z + 0.012)).multiplyScalar(k);
    b.at(c.x, c.y, c.z, () => b.use([0.95, 0, 0, 0], g.corChapeu ?? 0xb79a63).lathe([[0.2, 0.012], [0.19, 0.0], [0.112, 0.012], [0.106, 0.1], [0.07, 0.122], [0, 0.108]], 'y', 0, 0, 0, b.lo ? 14 : 22).use([0.8, 0, 0, 0], 0x4a3626).lathe([[0.1135, 0.012], [0.1125, 0.04]], 'y', 0, 0, 0, b.lo ? 14 : 22), cur * 0.72 - 0.04, 0, 0);
  }
  return true;
}
/** a mesma pessoa com esqueleto, para quem se mexe o tempo todo: uma malha só, dobrada na placa de vídeo */
export class Vivo {
  readonly malha: THREE.SkinnedMesh;
  private m: Molde;
  private k: number;
  private osso: THREE.Bone[];
  static tem(): boolean {
    return M.length > 0;
  }
  constructor(private g: Gente, mat: THREE.Material, fechada: [boolean, boolean]) {
    const m = (this.m = escolhe(g)), geo = geom((b) => molda(b, g, { fechada })), p = geo.attributes.position, n = m.p.length / 3;
    this.k = ((g.alt ?? 1) * 1.72) / m.alt;
    // cada ponto da peça copia o osso do vértice mais perto do molde (colete e capacete vão junto)
    const si = new Uint8Array(p.count * 4), sw = new Uint8Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) * 10000, y = p.getY(i) * 10000, z = p.getZ(i) * 10000;
      let e = 0, d = 1e18;
      for (let q = 0; q < n; q++) {
        const a = m.p[q * 3] - x, b = m.p[q * 3 + 1] - y, c = m.p[q * 3 + 2] - z, l = a * a + b * b + c * c;
        if (l < d) (d = l), (e = q);
      }
      si.set([m.b[e * 3], m.b[e * 3 + 1]], i * 4);
      sw.set([m.b[e * 3 + 2], 255 - m.b[e * 3 + 2]], i * 4);
    }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
    this.osso = m.j.map(() => Object.assign(new THREE.Bone(), { matrixAutoUpdate: false }));
    this.malha = new THREE.SkinnedMesh(geo, mat);
    this.malha.add(...this.osso);
    this.malha.bind(new THREE.Skeleton(this.osso, this.osso.map(() => new THREE.Matrix4())), new THREE.Matrix4());
    this.malha.scale.setScalar(this.k);
    this.malha.frustumCulled = false;
    this.poe({});
  }
  poe(o: Partial<Gente>, aberto?: [number, number]): void {
    ossos(this.m, { ...this.g, ...o }, this.k, aberto).forEach((q, i) => {
      matriz(q, this.osso[i].matrix);
      this.osso[i].matrixWorldNeedsUpdate = true;
    });
  }
}
