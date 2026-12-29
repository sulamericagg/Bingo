/* ============================================================
 *  CAIXA-COZINHA DA CARRETA: a caixa preta que vai pendurada na LATERAL da carreta, embaixo da carga, entre o pé de apoio e as
 *  rodas. 1,2 m ao longo da carreta (z) × 0,6 m de alto × 0,55 m de fundo. Origem no canto de cima encostado no chassi;
 *  abre para +x (para o lado −x, girar meia volta em y).
 *    const c = caixaCozinha(0, false);  pai.add(c);  c.userData.abre(0..1)
 *  `longe` = fechada e lisa, só a silhueta (para quem passa na estrada).
 * ============================================================ */
import * as THREE from 'three';
import { S } from '../../model/mats';
import { part } from '../../model/mb';

export const CAIXA = { z: 1.2, y: 0.6, x: 0.55, tampa: 0.58 };
const PRETO = 0x17191c;
const CLARO = 0xe6e2d6;
const ELOS = 26;
export function caixaCozinha(aberta = 0, longe = false): THREE.Group {
  const g = new THREE.Group();
  g.name = 'caixa-cozinha';
  const { z: L, y: H, x: P, tampa: T } = CAIXA;
  if (longe) {
    g.add(part((b) => void b.use(S.paintMatte, PRETO).box(P, H, L, P / 2, -H / 2, 0, 0.012)));
    g.userData.abre = () => 0;
    return g;
  }
  const e = 0.02;
  g.add(part((b) => {
    // casca de aço
    b.use(S.paintMatte, PRETO);
    b.box(P, e, L, P / 2, -e / 2, 0, 0.004).box(P, e, L, P / 2, -H + e / 2, 0, 0.004).box(e, H, L, e / 2, -H / 2, 0, 0.004);
    for (const s of [1, -1]) b.box(P, H, e, P / 2, -H / 2, s * (L / 2 - e / 2), 0.004).box(0.025, H - 0.05, 0.02, P - 0.02, -H / 2, s * (L / 2 - 0.03), 0.004);
    for (const s of [0.42, -0.42]) b.use(S.iron, 0x24272a).box(P * 0.8, 0.05, 0.05, P * 0.45, 0.024, s, 0.006);
    // forro claro
    b.use(S.paintMatte, CLARO);
    b.box(0.008, H - 0.05, L - 0.05, 0.026, -H / 2, 0, 0.002).box(P - 0.05, 0.008, L - 0.05, P / 2, -0.026, 0, 0.002).box(P - 0.05, 0.008, L - 0.05, P / 2, -H + 0.026, 0, 0.002);
    for (const s of [1, -1]) b.box(P - 0.06, H - 0.05, 0.008, P / 2 - 0.01, -H / 2, s * (L / 2 - 0.026), 0.002);
    // divisória da geladeira, prateleiras, armário de cima
    b.box(P - 0.09, H - 0.06, 0.016, P / 2 - 0.02, -H / 2, -0.03, 0.003).box(P - 0.12, 0.016, 0.59, P / 2 - 0.03, -0.41, 0.275, 0.003).box(P - 0.14, 0.12, 0.42, P / 2 - 0.05, -0.095, 0.17, 0.004);
    b.box(P - 0.14, 0.165, 0.016, P / 2 - 0.05, -0.49, 0.2, 0.003);
    b.use(S.paintMatte, 0xb9b4a6).box(0.004, 0.11, 0.004, P - 0.118, -0.095, 0.17, 0);
    // duas gavetas com puxador
    for (const y of [-0.222, -0.335]) {
      b.use(S.paintMatte, 0xd9d4c6).box(P - 0.15, 0.104, 0.15, P / 2 - 0.045, y, 0.06, 0.006);
      b.use(S.rubber, 0x1d1f22).cyl(0.013, 0.022, 'x', P - 0.11, y, 0.06, 18, 0.004);
    }
    // geladeira: porta cinza com vincos, fecho e risco azul
    b.use(S.plastic, 0x3b3f44).box(P - 0.08, H - 0.075, 0.51, P / 2 - 0.01, -H / 2, -0.3, 0.018);
    b.use(S.plastic, 0x4a4f55);
    for (let i = 0; i < 3; i++) b.box(0.014, 0.012, 0.42 - i * 0.05, P - 0.046, -0.1 - i * 0.03, -0.3, 0.004).box(0.014, 0.012, 0.3 + i * 0.05, P - 0.046, -0.41 - i * 0.03, -0.3, 0.004);
    b.use(S.plastic, 0x2a62a8).box(0.004, 0.035, 0.3, P - 0.049, -0.25, -0.25, 0.001).use(S.plastic, 0xdfe3e6).box(0.005, 0.02, 0.1, P - 0.049, -0.25, -0.17, 0.001);
    b.use(S.rubber, 0x16181a).cyl(0.034, 0.03, 'x', P - 0.045, -0.26, -0.47, 24, 0.006).use(S.steel, 0xb9bec2).cyl(0.012, 0.034, 'x', P - 0.043, -0.26, -0.47, 14, 0.003);
    // garrafa térmica
    b.use(S.paint, 0x1d49a8).cyl(0.047, 0.2, 'y', P - 0.17, -0.3, 0.47, 28, 0.012).use(S.plastic, 0x14357c).cyl(0.036, 0.05, 'y', P - 0.17, -0.18, 0.47, 24, 0.01).use(S.steel, 0xb9bec2).cyl(0.0478, 0.008, 'y', P - 0.17, -0.21, 0.47, 28, 0.002);
    // potes azuis com tampa
    for (const [z, y, c] of [[0.31, -0.375, 0xaebfd0], [0.2, -0.375, 0x3f7fd0], [0.2, -0.315, 0x3f7fd0], [0.3, -0.545, 0x3f7fd0], [0.42, -0.545, 0xc9553a]] as const)
      b.use(S.plastic, c).box(0.13, 0.045, 0.092, P - 0.18, y, z, 0.01).use(S.plastic, 0xdfe8f0).box(0.136, 0.01, 0.098, P - 0.18, y + 0.026, z, 0.004);
    // luz de led na beira de cima
    b.light(0xfff0d0, 0.8).box(0.012, 0.006, 0.5, P - 0.07, -0.034, 0.27, 0.002);
  }, 14, 0.05));
  /* ---- tampa que vira mesa ---- */
  const t = new THREE.Group();
  t.name = 'tampa';
  t.position.set(P, -H, 0);
  t.add(part((b) => {
    b.use(S.paintMatte, PRETO).box(T, 0.016, L - 0.004, T / 2, -0.012, 0, 0.004);
    b.use([0.42, 0, 0.03, 0.02], 0xcbc5b6).box(T - 0.02, 0.008, L - 0.03, T / 2, -0.004, 0, 0.002);
    b.use(S.steel, 0x9aa0a4);
    for (const s of [0.4, 0, -0.4]) b.cyl(0.008, 0.09, 'z', 0, -0.012, s, 12, 0.002);
    b.box(0.03, 0.012, 0.09, T - 0.03, -0.025, 0, 0.004);
  }, 14, 0.05));
  g.add(t);
  /* ---- correntes ---- */
  const el = new THREE.InstancedMesh(new THREE.TorusGeometry(0.0072, 0.0019, 7, 14).scale(1.55, 1, 1), new THREE.MeshStandardMaterial({ color: 0xc2c6c9, metalness: 0.9, roughness: 0.35 }), ELOS * 2);
  el.castShadow = true;
  el.frustumCulled = false;
  g.add(el);
  const a = new THREE.Vector3(), c = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), m = new THREE.Matrix4(), r = new THREE.Quaternion(), w = new THREE.Quaternion(), um = new THREE.Vector3(1, 1, 1);
  const comp = Math.hypot(0.44, 0.36) * 1.01;
  g.userData.abre = (k: number): void => {
    t.rotation.z = (1 - k) * (Math.PI / 2);
    t.updateMatrix();
    for (const [n, s] of [[0, 1], [1, -1]]) {
      a.set(P - 0.025, -0.24, s * (L / 2 - 0.035));
      c.set(0.44, 0.004, s * (L / 2 - 0.035)).applyMatrix4(t.matrix);
      const folga = Math.sqrt(Math.max(0, comp * comp - a.distanceToSquared(c))) * 0.5;
      const em = (u: number, o: THREE.Vector3): THREE.Vector3 => o.lerpVectors(a, c, u).setY(a.y + (c.y - a.y) * u - 4 * u * (1 - u) * folga);
      for (let i = 0; i < ELOS; i++) {
        em((i + 0.5) / ELOS, p);
        q.copy(em((i + 0.9) / ELOS, new THREE.Vector3())).sub(p).normalize();
        r.setFromUnitVectors(X, q).multiply(w.setFromAxisAngle(X, i % 2 ? Math.PI / 2 : 0));
        el.setMatrixAt(n * ELOS + i, m.compose(p, r, um));
      }
    }
    el.instanceMatrix.needsUpdate = true;
  };
  (g.userData.abre as (k: number) => void)(aberta);
  return g;
}
