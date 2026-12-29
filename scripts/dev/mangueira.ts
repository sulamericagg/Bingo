// Mangueiras de todo conjunto, de -70 a +70 graus: ponta no engate, engate preso no quadro por peça e nada atravessado.
// Quem roda e reprova: mangueira.mjs. Expõe window.__mang
import * as THREE from 'three';
import { buildHauler } from '../../src/3d/vehicle/custom/hauler';
import { LOOK_GOLD, type TruckLook } from '../../src/3d/vehicle/custom/look';
import { Hoses } from '../../src/3d/vehicle/kit/hoses';
import { HOSE_FLOOR } from '../../src/games/ouro/combos';
import { type Cargo, RIG_OF, type RigKind } from '../../src/games/ouro/freight';
import { buildCart, rakeAll, wagons } from '../../src/games/ouro/loads';

type V = [number, number, number];
const v = new THREE.Vector3();
/** triângulos (referencial `ref`) do nível de perto, sem a carga nem a caçamba que tomba (se `fixo`) */
function tris(root: THREE.Object3D, ref: THREE.Object3D, skip: (o: THREE.Object3D) => boolean): Float32Array {
  root.updateMatrixWorld(true);
  ref.updateWorldMatrix(true, false);
  const inv = ref.matrixWorld.clone().invert();
  const out: number[] = [];
  const go = (o: THREE.Object3D) => {
    if (!o.visible || skip(o) || o.name === 'mangueiras') return;
    const m = o as THREE.Mesh;
    if (m.isMesh && !(o as THREE.InstancedMesh).isInstancedMesh) {
      const M = inv.clone().multiply(m.matrixWorld);
      const p = m.geometry.attributes.position;
      const ix = m.geometry.index;
      const n = ix ? ix.count : p.count;
      for (let i = 0; i < n; i++) (v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(M), out.push(v.x, v.y, v.z));
    }
    if ((o as THREE.LOD).isLOD) return go((o as THREE.LOD).levels[0].object);
    o.children.forEach(go);
  };
  go(root);
  return new Float32Array(out);
}
/** distância do ponto ao triângulo mais perto e se o caminho por peças coladas (malha de 1 cm) chega na longarina */
function preso(T: Float32Array, p: V): { d: number; chega: boolean } {
  const C = 0.01, X = 60, Y = [0.75, 2], Z = 75;
  const ny = Math.ceil((Y[1] - Y[0]) / C), nx = X * 2, nz = Z * 2;
  const g = new Uint8Array(nx * ny * nz);
  let d = 9;
  for (let i = 0; i < T.length; i += 9) {
    const zs = [T[i + 2], T[i + 5], T[i + 8]], ys = [T[i + 1], T[i + 4], T[i + 7]], xs = [T[i], T[i + 3], T[i + 6]];
    if (Math.min(...zs) > p[2] + 0.75 || Math.max(...zs) < p[2] - 0.75 || Math.min(...ys) > Y[1] || Math.max(...ys) < Y[0] || Math.min(...xs) > 0.6 || Math.max(...xs) < -0.6) continue;
    const l = Math.max(Math.hypot(xs[1] - xs[0], ys[1] - ys[0], zs[1] - zs[0]), Math.hypot(xs[2] - xs[0], ys[2] - ys[0], zs[2] - zs[0]), Math.hypot(xs[2] - xs[1], ys[2] - ys[1], zs[2] - zs[1]));
    const n = Math.min(900, Math.ceil(l / 0.005));
    for (let a = 0; a <= n; a++)
      for (let b = 0; b <= n - a; b++) {
        const s = a / n, t = b / n, r = 1 - s - t;
        const x = xs[0] * r + xs[1] * s + xs[2] * t, y = ys[0] * r + ys[1] * s + ys[2] * t, z = zs[0] * r + zs[1] * s + zs[2] * t;
        d = Math.min(d, Math.hypot(x - p[0], y - p[1], z - p[2]));
        const i0 = Math.floor(x / C) + X, i1 = Math.floor((y - Y[0]) / C), i2 = Math.floor((z - p[2]) / C) + Z;
        if (i0 >= 0 && i0 < nx && i1 >= 0 && i1 < ny && i2 >= 0 && i2 < nz) g[(i0 * ny + i1) * nz + i2] = 1;
      }
  }
  const q: number[] = [];
  const at = (a: number, b: number, c: number) => (a * ny + b) * nz + c;
  const c0 = Math.floor(p[0] / C) + X, c1 = Math.floor((p[1] - Y[0]) / C);
  for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (let c = -3; c <= 3; c++) { const k = at(c0 + a, c1 + b, Z + c); if (g[k] === 1) (g[k] = 2), q.push(k); }
  let chega = false;
  while (q.length) {
    const k = q.pop()!;
    const c = k % nz, b = ((k - c) / nz) % ny, a = ((k - c) / nz - b) / ny;
    // longarina: x = ±0,46, na altura do quadro
    if (Math.abs(Math.abs(a - X + 0.5) * C - 0.46) < 0.012 && b * C + Y[0] < 1.31 && b * C + Y[0] > 0.8) { chega = true; break; }
    for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const A = a + x, B = b + y, D = c + z;
      if (A < 0 || A >= nx || B < 0 || B >= ny || D < 0 || D >= nz) continue;
      const w = at(A, B, D);
      if (g[w] === 1) (g[w] = 2), q.push(w);
    }
  }
  return { d, chega };
}
const [e1, e2, H, S0, Q0, D0] = Array.from({ length: 6 }, () => new THREE.Vector3());
function corta(a: THREE.Vector3, b: THREE.Vector3, T: Float32Array, i: number): boolean {
  D0.subVectors(b, a);
  e1.set(T[i + 3] - T[i], T[i + 4] - T[i + 1], T[i + 5] - T[i + 2]);
  e2.set(T[i + 6] - T[i], T[i + 7] - T[i + 1], T[i + 8] - T[i + 2]);
  H.crossVectors(D0, e2);
  const det = e1.dot(H);
  if (Math.abs(det) < 1e-12) return false;
  S0.set(a.x - T[i], a.y - T[i + 1], a.z - T[i + 2]);
  const u = S0.dot(H) / det;
  if (u < 0 || u > 1) return false;
  Q0.crossVectors(S0, e1);
  const w = D0.dot(Q0) / det;
  if (w < 0 || u + w > 1) return false;
  const t = e2.dot(Q0) / det;
  return t >= 0 && t <= 1;
}
const linhas: string[] = [];
let ruim = 0;
const mundo = (T: Float32Array, o: THREE.Object3D): Float32Array => {
  const r = new Float32Array(T.length);
  for (let i = 0; i < T.length; i += 3) (v.fromArray(T, i).applyMatrix4(o.matrixWorld), v.toArray(r, i));
  return r;
};
const NADA = () => false;
const truck = buildHauler({ ...LOOK_GOLD } as TruckLook);
for (const [cargo, L] of Object.entries(RIG_OF) as [Cargo, RigKind[]][])
  for (const rig of L) {
    const c = buildCart(cargo, 2, null, rig);
    rakeAll(c, 0, 0);
    const U = wagons(c);
    // presos no quadro: sem a caçamba, que sai do lugar quando tomba
    U.forEach((u, i) => {
      u.cart.setLoad(1);
      u.boat?.removeFromParent();
      const T = tris(u.cart.root, u.cart.root, (o) => o.name === 'tomba' || o === u.cart.load);
      for (const [nome, p, dir, xs] of [['frente', u.cart.glad, 1, [0.2, 0, -0.2]], ['trás', u.cart.tail, -1, [0.12, 0, -0.12]]] as [string, V | undefined, number, number[]][]) {
        if (!p) { if (!(nome === 'trás' && i === U.length - 1)) (ruim++, linhas.push(`RUIM ${cargo} ${rig} reboque ${i + 1}: sem engate ${nome}`)); continue; }
        for (const x of xs) {
          const r = preso(T, [p[0] + x, p[1], p[2] + dir * 0.03]);
          if (r.d > 0.03 || !r.chega) (ruim++, linhas.push(`RUIM ${cargo} ${rig} reboque ${i + 1} ${nome} x=${x}: peça a ${(r.d * 100).toFixed(1)} cm, ${r.chega ? 'preso' : 'SOLTO do quadro'}`));
        }
      }
    });
    let pior = 0, fura = 0, baixo = 9;
    const onde = new Set<string>();
    for (let k = 0; k < U.length; k++) {
      const u = U[k], host = k ? U[k - 1] : null;
      if (!u.cart.glad) continue;
      const hz = host ? host.hook : 0.35;
      const ho = host ? host.rake.stance : truck.root;
      const h = host ? new Hoses(host.cart.tail!, { floor: HOSE_FLOOR }) : truck.kit().hoses!;
      if (host) ho.add(h.mesh), host.cart.root.position.set(0, 0, 0), (host.cart.root.rotation.y = 0);
      const A = host ? tris(host.cart.root, host.cart.root, NADA) : new Float32Array();
      const B = tris(u.cart.root, u.cart.root, NADA);
      for (let g = -70; g <= 70; g += 10) {
        const a = (g * Math.PI) / 180;
        u.cart.root.rotation.y = a;
        u.cart.root.position.set(-Math.sin(a) * u.len, 0, hz - Math.cos(a) * u.len);
        u.cart.root.updateMatrixWorld(true);
        (host ? host.cart.root : truck.root).updateMatrixWorld(true);
        for (let q = 0; q < 40; q++) h.pull(u.rake.stance, u.cart.glad, 1 / 60, 0, 0, 0);
        const P = h.mesh.geometry.attributes.position;
        const n = P.count / 3;
        let m = 1;
        for (let q = 1; q < n; q++) if (P.getY(q) === undefined) break;
        // lados do tubo: 4 (qualidade alta) ou 3
        m = n % 4 === 0 && (n / 4 - 1) % 8 === 0 ? 4 : 3;
        const mid = (j: number, i: number, to: THREE.Vector3) => { to.set(0, 0, 0); for (let q = 0; q < m; q++) to.add(v.fromBufferAttribute(P, j * n + i * m + q)); return to.divideScalar(m).applyMatrix4(h.mesh.matrixWorld); };
        const N = n / m;
        const p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
        const xa = host ? [0.12, 0, -0.12] : [0.34, 0.24, 0.14];
        const at = host ? host.cart.tail! : null;
        const box = new THREE.Box3();
        for (let j = 0; j < 3; j++) {
          if (at) pior = Math.max(pior, mid(j, 0, p0).distanceTo(v.set(at[0] + xa[j], at[1], at[2] - 0.06).applyMatrix4(ho.matrixWorld)));
          pior = Math.max(pior, mid(j, N - 1, p0).distanceTo(p1.set(u.cart.glad[0] + [0.2, 0, -0.2][j], u.cart.glad[1], u.cart.glad[2] + 0.03).applyMatrix4(u.rake.stance.matrixWorld)));
          for (let i = 0; i < N; i++) (box.expandByPoint(mid(j, i, p0)), host && (baixo = Math.min(baixo, p0.y)));
        }
        if (!host) continue;
        // atravessou alguma peça? (as pontas, dentro do engate, não contam)
        for (const [quem, T] of [['da frente', mundo(A, host.cart.root)], ['de trás', mundo(B, u.cart.root)]] as [string, Float32Array][]) {
          const perto: number[] = [];
          for (let i = 0; i < T.length; i += 9) {
            let ok = true;
            for (let e = 0; e < 3 && ok; e++) { const mn = Math.min(T[i + e], T[i + 3 + e], T[i + 6 + e]), mx = Math.max(T[i + e], T[i + 3 + e], T[i + 6 + e]); ok = mx >= box.min.getComponent(e) && mn <= box.max.getComponent(e); }
            if (ok) perto.push(i);
          }
          for (let j = 0; j < 3; j++) for (let i = 5; i < N - 6; i++) {
            mid(j, i, p0); mid(j, i + 1, p1);
            const hit = perto.find((o) => corta(p0, p1, T, o));
            if (hit !== undefined) { fura++; v.copy(p0); (quem === 'da frente' ? host : u).cart.root.worldToLocal(v); onde.add(`reboque ${quem} de ${k}-${k + 1} a ${g}° em [${v.toArray().map((q) => q.toFixed(2))}]`); }
          }
        }
      }
      if (host) h.mesh.removeFromParent();
    }
    const mal = pior > 0.01 || fura > 0;
    if (mal) ruim++;
    linhas.push(`${mal ? 'RUIM ' : 'ok   '}${(cargo + ' no ' + rig).padEnd(26)} ponta a ${(pior * 1000).toFixed(1)} mm  atravessa ${fura}  barriga mais baixa ${baixo.toFixed(2)} m ${[...onde].slice(0, 4).join('; ')}`);
  }
Object.assign(window, { __mang: { ruim, linhas } });
