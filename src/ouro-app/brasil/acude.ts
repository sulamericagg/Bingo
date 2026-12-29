/* ============================================================
 *  AÇUDE — a beira é malha própria, fina: barranco cortado, barro pisado pelo gado, lama molhada, junco em
 *  moitas e a lâmina d'água no nível do lado mais baixo. A cova grossa do terreno fica escondida embaixo.
 * ============================================================ */
import * as THREE from 'three';
import { hash2, natureMat, natureTuft, vnoise2 } from '../../3d/nature';
import { NL, setSplat, splatAttributes, TL } from '../../3d/nature/textures';
import type { Road } from '../../3d/road/road';
import { tinta } from '../../3d/road/ground';
import type { RoadWorld } from '../../3d/road/world';
import type { Acude, Look } from './bioma';
import { chao } from './trevo';

let junco: [THREE.BufferGeometry, THREE.BufferGeometry, THREE.Material] | null = null;
const ss = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const TOM = [0, 0, 0];
/** anéis: fração do raio */
const U = [0, 0.4, 0.66, 0.8, 0.88, 0.93, 0.97, 1, 1.04, 1.1, 1.2, 1.34, 1.5, 1.56];

export function* acude(road: Road, land: RoadWorld, look: Look, q: Acude, grp: THREE.Group): Generator<void, void> {
  const T = land.tier >= 2 ? 64 : 40;
  const k0 = Math.round(q.s);
  const raio = (a: number) => q.r * (0.9 + 0.3 * vnoise2(Math.cos(a) * 1.9 + k0, Math.sin(a) * 1.9, 5));
  const nat = (u: number, a: number) => {
    look.seco = true;
    const p = chao(road, land, q.s + Math.cos(a) * raio(a) * u, q.lat + Math.sin(a) * raio(a) * u);
    look.seco = false;
    return p;
  };
  let nivel = 1e9;
  for (let i = 0; i < T; i++) nivel = Math.min(nivel, nat(1.02, (i / T) * 6.28318)[1]);
  nivel -= 0.42;
  q.nivel = nivel;
  yield;
  // ------------------------------ beira
  const n = 1 + (U.length - 1) * T;
  const g = new THREE.BufferGeometry();
  const P = new Float32Array(n * 3);
  const C = new Float32Array(n * 3);
  const A = new Float32Array(n * 4);
  const sp = splatAttributes(g, n);
  const W = new Float32Array(NL);
  const so = look.soil(q.s);
  const idx: number[] = [];
  const margem: [number, number, number, number][] = [];
  const put = (v: number, r: number, a: number) => {
    const u = U[r];
    const p = nat(u, a);
    const h = vnoise2(p[0] / 2.1, p[2] / 2.1, 9);
    const m = vnoise2(p[0] / 6, p[2] / 6, 4);
    const seco = p[1] + 0.06 + 0.22 * ss(1.3, 1.08, u) * h;
    // do alto do barranco à água: corte curto e inclinado, depois raso até o fundo
    const y = u >= 1.04 ? seco - (r === U.length - 1 ? 0.5 : 0) : nivel + (seco - nivel) * ss(0.92, 1.04, u) ** 1.4 - (u < 0.93 ? 0.05 + (0.93 - u) * 2.6 : 0);
    P.set([p[0], y, p[2]], v * 3);
    const barro = ss(1.34, 1.04, u + (m - 0.5) * 0.34);
    const lama = 1 - ss(0.05, 0.4, y - nivel);
    // fora do barro é o mesmo pasto em volta, na mesma tinta: a emenda não aparece
    tinta(road, p[0], p[2], p[1], Math.abs(q.lat + Math.sin(a) * raio(a) * u), q.s + Math.cos(a) * raio(a) * u, W, TOM);
    for (let i = 0; i < NL; i++) W[i] *= 1 - barro;
    W[TL.dirt] += barro * (1 - lama);
    W[TL.mud] += barro * lama;
    setSplat(sp, v, W);
    const t = 0.86 + h * 0.3;
    const cor = [0, 1, 2].map((i) => {
      const c = so.dirt[i] * 0.86 * t;
      return TOM[i] * (1 - barro) + (c + ([0.15, 0.112, 0.074][i] - c) * lama) * barro;
    });
    C.set(cor, v * 3);
    A.set([999, 0, 0, 0], v * 4);
    if (u === 0.97) margem.push([p[0], nivel, p[2], a]);
  };
  put(0, 0, 0);
  for (let r = 1; r < U.length; r++) {
    if (r % 3 === 0) yield;
    for (let i = 0; i < T; i++) {
      const v = 1 + (r - 1) * T + i;
      put(v, r, (i / T) * 6.28318);
      const j = 1 + (r - 1) * T + ((i + 1) % T);
      if (r === 1) idx.push(0, v, j);
      else idx.push(v - T, v, j - T, j - T, v, j);
    }
  }
  // s cresce para a frente e lado para a esquerda: confere o lado da face pela primeira volta
  const [ax, az, bx, bz] = [P[3] - P[0], P[5] - P[2], P[6] - P[0], P[8] - P[2]];
  if (az * bx - ax * bz < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setAttribute('aRoad', new THREE.BufferAttribute(A, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  const beira = new THREE.Mesh(g, land.mat);
  beira.userData.own = true;
  beira.receiveShadow = true;
  grp.add(beira);
  yield;
  // ------------------------------ água
  const N = 6;
  const wn = 1 + N * T;
  const wP = new Float32Array(wn * 3);
  const wN = new Float32Array(wn * 3);
  const wC = new Float32Array(wn * 3);
  const wF = new Float32Array(wn * 3);
  const [cx, , cz] = nat(0, 0);
  const wi: number[] = [];
  for (let v = 0; v < wn; v++) {
    const r = v ? Math.floor((v - 1) / T) + 1 : 0;
    const i = v ? (v - 1) % T : 0;
    const e = v ? margem[i] : [cx, nivel, cz, 0];
    const f = (r / N) ** 0.65;
    wP.set([cx + (e[0] - cx) * f, nivel, cz + (e[2] - cz) * f], v * 3);
    wN[v * 3 + 1] = 1;
    const d = Math.max(0, (0.96 - f) * 2.6);
    wC.set([0, r === N ? 1 : 0, 0], v * 3);
    wF.set([0.04, 0.03, 1 - Math.min(1, d / 1.3) * 0.75], v * 3);
    if (!v) continue;
    const j = 1 + (r - 1) * T + ((i + 1) % T);
    if (r === 1) wi.push(0, v, j);
    else wi.push(v - T, v, j - T, j - T, v, j);
  }
  if (az * bx - ax * bz < 0) for (let i = 0; i < wi.length; i += 3) [wi[i + 1], wi[i + 2]] = [wi[i + 2], wi[i + 1]];
  const w = new THREE.BufferGeometry();
  w.setAttribute('position', new THREE.BufferAttribute(wP, 3));
  w.setAttribute('normal', new THREE.BufferAttribute(wN, 3));
  w.setAttribute('color', new THREE.BufferAttribute(wC, 3));
  w.setAttribute('aFlow', new THREE.BufferAttribute(wF, 3));
  w.setIndex(wi);
  const agua = new THREE.Mesh(w, land.water);
  agua.userData.own = true;
  grp.add(agua);
  yield;
  // ------------------------------ junco em moitas, mais alto que o capim
  junco ??= [natureTuft('#5a6b30', '#a39a55', 13, 1.7, undefined, 21), natureTuft('#4b6130', '#8d9150', 10, 1.35, undefined, 33), natureMat({ amp: 0.02, y0: 0.15 })];
  const pts: [number, number, number, number, number][] = [];
  for (let i = 0; i < T * 5; i++) {
    const a = (i / (T * 5)) * 6.28318;
    if (vnoise2(Math.cos(a) * 3.1 + k0, Math.sin(a) * 3.1, 8) < 0.52) continue;
    const r = hash2(i, k0);
    const p = nat(0.86 + r * 0.17, a + (hash2(i, k0 + 1) - 0.5) * 0.05);
    pts.push([p[0], p[2], 0.55 + hash2(i, k0 + 2) * 0.75, r, i & 1]);
  }
  const m4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const cor = new THREE.Color();
  for (const s of [0, 1]) {
    const l = pts.filter((p) => p[4] === s);
    if (!l.length) continue;
    const im = new THREE.InstancedMesh(junco[s] as THREE.BufferGeometry, junco[2], l.length);
    l.forEach(([x, z, h, r], i) => {
      im.setMatrixAt(i, m4.compose(new THREE.Vector3(x, nivel - 0.12, z), quat.setFromAxisAngle(up, r * 40), new THREE.Vector3(h * 0.8, h * 1.15, h * 0.8)));
      const v = 0.75 + r * 0.4;
      im.setColorAt(i, cor.setRGB(v, v, v * 0.88));
    });
    im.computeBoundingSphere();
    grp.add(im);
  }
}
