/* ============================================================
 *  CERRO PALOMAS — morro-testemunho de arenito perto de Livramento: saia de capim suave, mata nas grotas,
 *  paredão de pedra em camadas e topo chato irregular. Malha própria (a do horizonte é grossa e fazia um cone).
 *  Lugar aproximado; forma nossa, só pela ideia do morro.
 * ============================================================ */
import * as THREE from 'three';
import { fbm2, vnoise2 } from '../../3d/nature';
import { NL, setSplat, splatAttributes, TL } from '../../3d/nature/textures';
import type { Road } from '../../3d/road/road';
import type { RoadWorld } from '../../3d/road/world';
import type { Acude, Look } from './bioma';

const ss = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** raio de cada anel (fração da saia) e altura (fração do cume) */
const ANEL: [number, number][] = [
  [0, 1], [0.12, 1.005], [0.22, 0.995], [0.29, 0.985], [0.325, 0.965], [0.338, 0.9], [0.35, 0.83], [0.362, 0.74], [0.378, 0.68], [0.41, 0.63], [0.47, 0.52], [0.54, 0.41], [0.62, 0.3], [0.71, 0.2], [0.8, 0.115], [0.9, 0.045], [1, 0], [1.08, -0.06],
];
export function* cerro(road: Road, land: RoadWorld, look: Look, q: Acude, grp: THREE.Group): Generator<void, void> {
  const T = land.tier >= 2 ? 112 : 72;
  const O = [0, 0, 0, 0, 0];
  road.sample(q.s, O);
  const cx = O[0] + Math.cos(O[3]) * q.lat;
  const cz = O[2] - Math.sin(O[3]) * q.lat;
  const ALT = 62;
  const SAIA = 205;
  const n = ANEL.length * T;
  const g = new THREE.BufferGeometry();
  const P = new Float32Array(n * 3);
  const C = new Float32Array(n * 3);
  const A = new Float32Array(n * 4);
  const sp = splatAttributes(g, n);
  const W = new Float32Array(NL);
  const so = look.soil(q.s);
  const topo = land.far.height(cx, cz, q.s)[0];
  for (let r = 0; r < ANEL.length; r++) {
    yield;
    const [u, v] = ANEL[r];
    for (let i = 0; i < T; i++) {
      const a = (i / T) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      // contorno alongado e recortado; as grotas descem do paredão e abrem embaixo
      const forma = 1 + 0.2 * Math.cos(2 * a + 0.7) + 0.17 * (fbm2(c * 1.7 + 11, s * 1.7 + 4, 3, 3) - 0.5) * 2;
      const grota = (vnoise2(c * 5 + 20, s * 5 + 9, 8) - 0.5) * 2 * ss(0.3, 0.5, u) * ss(1.02, 0.7, u);
      const talho = (vnoise2(a * 9, u * 14, 6) - 0.5) * 0.02 * ss(0.3, 0.34, u) * ss(0.42, 0.37, u);
      const R = SAIA * (u * forma * (1 - grota * 0.09) + talho);
      const x = cx + c * R;
      const z = cz + s * R;
      const base = land.far.height(x, z, q.s)[0];
      const irreg = (fbm2(x / 46, z / 46, 5, 3) - 0.5) * (u < 0.33 ? 5 : 9 * ss(1, 0.6, u));
      const y = v <= 0 ? base + v * 40 - 0.6 : topo * v + base * (1 - v) + ALT * v + irreg + grota * -4 * v;
      const j = r * T + i;
      P.set([x, y, z], j * 3);
      A.set([999, 0, 0, 0], j * 4);
      const m = vnoise2(x / 9, z / 9, 4);
      const pedra = ss(0.318, 0.336, u + (m - 0.5) * 0.02) * ss(0.42, 0.372, u + (m - 0.5) * 0.05);
      const mato = (1 - pedra) * ss(0.36, 0.42, u) * ss(0.78, 0.5, u + grota * 0.16 + (m - 0.5) * 0.3);
      const seco = fbm2(x / 60, z / 60, 12, 2);
      W.fill(0);
      W[TL.stone] = pedra;
      W[TL.forestFloor] = mato * 0.8;
      W[TL.dryGrass] = (1 - pedra) * (1 - mato * 0.8) * seco * 0.6;
      W[TL.grass] = (1 - pedra) * (1 - mato * 0.8) * (1 - seco * 0.6);
      setSplat(sp, j, W);
      // camadas do arenito: faixas claras e escuras
      const faixa = 0.82 + 0.3 * vnoise2(y / 2.3, a * 3, 15);
      const cor = [0, 1, 2].map((k) => {
        const capim = so.grass[k] * (1 - seco * 0.55) + so.dry[k] * seco * 0.55;
        const mt = [0.1, 0.17, 0.05][k];
        const pd = [0.47, 0.35, 0.26][k] * faixa;
        return (capim * (1 - mato) + mt * mato) * (1 - pedra) + pd * pedra;
      });
      C.set(cor, j * 3);
    }
  }
  const idx: number[] = [];
  for (let r = 0; r < ANEL.length - 1; r++)
    for (let i = 0; i < T; i++) {
      const a = r * T + i;
      const b = r * T + ((i + 1) % T);
      idx.push(a, b, a + T, b, b + T, a + T);
    }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setAttribute('aRoad', new THREE.BufferAttribute(A, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  yield;
  // a normal tem que olhar para cima
  const N = g.attributes.normal as THREE.BufferAttribute;
  if (N.getY(ANEL.length * T - T * 3) < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  const m = new THREE.Mesh(g, land.mat);
  m.userData.own = true;
  grp.add(m);
}
