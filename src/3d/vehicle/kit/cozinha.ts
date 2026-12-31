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

/* ---------------- banquinho dobrável e o suporte dele ---------------- */
export const BANCOS = 6;
/** altura do assento aberto */
export const ASSENTO = 0.45;
const PERNA = 0.5, MADEIRA = 0xc08a4e;
/** cores do pano: principal e listra */
export const LISTRAS: [number, number][] = [[0xb3262b, 0xe8e4d8], [0x1f4d9a, 0xe8e4d8], [0x1d7a45, 0xe0b52c], [0x1c1d20, 0xb3262b], [0x2a8fb5, 0x17191c], [0xd9731f, 0x2b2e33]];
/** ripa (0), estofado (1) e cadeira de abrir e fechar com encosto (2): dobram na mesma grossura, cabem no mesmo vão */
export const MODELOS = 3;
/** banquinho de ripa: origem no chão, no meio; quem senta olha para +z. `userData.abre(0..1)`: 0 dobrado, 1 armado */
export function banquinho(modelo = 0, cor = 0): THREE.Group {
  const g = new THREE.Group(), [c1, c2] = LISTRAS[cor] ?? LISTRAS[0];
  g.name = 'banquinho';
  const perna = (x: number, tinta: number): THREE.Group => {
    const f = new THREE.Group();
    f.add(part((b) => {
      b.use(S.wood, tinta);
      for (const s of [1, -1]) b.box(0.022, PERNA, 0.034, s * x, 0, 0, 0.005);
      b.box(x * 2, 0.03, 0.018, 0, -PERNA / 2 + 0.09, 0, 0.004);
      b.use(S.steel, 0xa9adb0).cyl(0.011, x * 2 + 0.03, 'x', 0, PERNA / 2 - 0.012, 0, 12, 0.002).cyl(0.007, x * 2 + 0.03, 'x', 0, 0, 0, 10, 0.002);
    }, 14, 0.05));
    g.add(f);
    return f;
  };
  const A = perna(0.158, MADEIRA), B = perna(0.13, 0xb07c42), T = new THREE.Group();
  T.add(part((b) => {
    if (modelo === 1) {
      // estofado: base de madeira, almofada de couro com vivo e botões
      b.use(S.wood, MADEIRA).box(0.37, 0.014, 0.29, 0, 0.008, -0.109, 0.004);
      b.use([0.55, 0, 0, 0], c1).box(0.36, 0.034, 0.28, 0, 0.03, -0.109, 0.016);
      b.use([0.6, 0, 0, 0], c2).box(0.366, 0.006, 0.286, 0, 0.026, -0.109, 0.003);
      for (const x of [-0.1, 0, 0.1]) for (const z of [-0.055, -0.165]) b.ball(0.008, x, 0.047, z, 8);
      return;
    }
    if (modelo === 2) {
      // lona listrada esticada entre os dois canos
      for (let i = 0; i < 7; i++) b.use([0.92, 0, 0, 0], i % 2 ? c2 : c1).box(0.36 / 7, 0.008, 0.27, -0.18 + (i + 0.5) * (0.36 / 7), 0.012, -0.109, 0);
      b.use(S.steel, 0xb4b8bb).cyl(0.011, 0.38, 'x', 0, 0.01, 0.026, 12, 0.002).cyl(0.011, 0.38, 'x', 0, 0.01, -0.244, 12, 0.002);
      return;
    }
    b.use(S.wood, 0xcf9a5c);
    for (let i = 0; i < 5; i++) b.box(0.37, 0.016, 0.05, 0, 0.012, 0.012 - i * 0.0605, 0.004);
    b.use(S.wood, MADEIRA);
    for (const s of [1, -1]) b.box(0.02, 0.016, 0.27, s * 0.1, -0.003, -0.115, 0.003);
  }, 14, 0.05));
  g.add(T);
  // encosto da cadeira: sobe junto com o assento e deita por cima dele ao fechar
  const E = new THREE.Group();
  if (modelo === 2) {
    E.position.set(0, 0.014, -0.25);
    E.add(part((b) => {
      b.use(S.steel, 0xb4b8bb);
      for (const s of [1, -1]) b.bar([s * 0.185, 0, 0], [s * 0.185, 0.4, 0], 0.011, 10);
      for (let i = 0; i < 7; i++) b.use([0.92, 0, 0, 0], i % 2 ? c2 : c1).box(0.36 / 7, 0.24, 0.008, -0.18 + (i + 0.5) * (0.36 / 7), 0.27, 0, 0);
    }, 14, 0.05));
    T.add(E);
  }
  g.userData.abre = (k: number): void => {
    E.rotation.x = k * -0.2 + (1 - k) * 1.5;
    const a = 0.03 + (0.52 - 0.03) * k, h = PERNA * Math.cos(a), z = (PERNA / 2) * Math.sin(a);
    A.position.y = B.position.y = h / 2;
    A.rotation.x = a;
    B.rotation.x = -a;
    T.position.set(0, h, z + 0.026 * (1 - k));
    T.rotation.x = (-Math.PI / 2) * (1 - k);
    (g.userData.alca as THREE.Vector3).set(0, h - 0.012, z);
  };
  g.userData.alca = new THREE.Vector3();
  (g.userData.abre as (k: number) => void)(0);
  return g;
}
/** lugar do banquinho `i` dobrado, no referencial da caixa */
export const vaoBanco = (i: number, out = new THREE.Vector3()): THREE.Vector3 => out.set(CAIXA.x - 0.2, -CAIXA.y + 0.035, -CAIXA.z / 2 - 0.075 - i * 0.068);
/** grade ao lado da caixa onde os seis banquinhos ficam em pé, um em cada vão */
export function suporte(longe = false): THREE.Group {
  const g = new THREE.Group(), { x: P, y: H, z: L } = CAIXA;
  const w = 0.09 + BANCOS * 0.068, z0 = -L / 2 - 0.02, zm = z0 - w / 2;
  g.add(part((b) => {
    if (longe) return void b.use(S.paintMatte, PRETO).box(P * 0.8, H, w, P * 0.6, -H / 2, zm, 0.012);
    b.use(S.paintMatte, PRETO).box(P, 0.02, w, P / 2, -H + 0.01, zm, 0.004).box(P, 0.02, w, P / 2, -0.01, zm, 0.004).box(0.015, H, w, 0.12, -H / 2, zm, 0.003).box(P, H, 0.015, P / 2, -H / 2, z0 - w, 0.004);
    // travessa da frente e os separadores de cada vão
    b.use(S.steel, 0x9aa0a4).cyl(0.008, w, 'z', P - 0.012, -H + 0.09, zm, 12, 0.002);
    for (let i = 0; i <= BANCOS; i++) b.box(P - 0.2, 0.05, 0.004, P / 2 + 0.08, -H + 0.042, -L / 2 - 0.041 - i * 0.068, 0.001);
  }, 26, 0.05));
  return g;
}
/** onde a caixa vai pendurada: x do fundo, altura do topo e z, no referencial da carreta. Sempre do lado direito, longe da pista */
export function lugarCaixa(h: { len: number; grain: boolean; tank?: unknown; body?: unknown }): [number, number, number] | null {
  if (h.body) return null;
  return h.grain || h.tank ? [-0.71, 1.25, h.len * 0.56] : [-0.72, 0.84, h.len * 0.46];
}
/** pendura (carreta engatada ou não); na estrada vai a versão lisa */
export function pendura(pai: THREE.Object3D, h: Parameters<typeof lugarCaixa>[0], longe: boolean): THREE.Group | null {
  const l = lugarCaixa(h);
  if (!l) return null;
  const g = new THREE.Group();
  g.name = longe ? 'cozinha-longe' : 'cozinha';
  g.position.set(...l);
  g.rotation.y = Math.PI;
  const c = caixaCozinha(0, longe);
  g.add(c, suporte(longe));
  g.userData.abre = c.userData.abre;
  pai.add(g);
  return g;
}
/** prato feito visto de longe, na mão de alguém. Origem no meio do prato; `userData.resto(0..1)` baixa a comida */
export function pratoFeito(): THREE.Group {
  const g = new THREE.Group(), c = new THREE.Group();
  g.add(part((b) => void b.use([0.16, 0, 0, 0], 0xf3efe6).lathe([[0, 0.002], [0.08, 0.001], [0.125, 0.014], [0.137, 0.02], [0.137, 0.024], [0.12, 0.018], [0.085, 0.007], [0, 0.006]], 'y', 0, 0, 0, 36), 14, 0.02));
  const monte = (x: number, z: number, r: number, h: number, cor: number): void => {
    c.add(part((b) => void b.use([0.6, 0, 0.5, 0], cor).lathe([[r, 0], [r * 0.92, h * 0.45], [r * 0.6, h * 0.86], [0, h]], 'y', x, 0.006, z, 22), 14, 0.02));
  };
  monte(-0.045, -0.035, 0.054, 0.032, 0xeee5cd);
  monte(-0.046, 0.044, 0.05, 0.018, 0x5a2c16);
  monte(0.01, 0.083, 0.033, 0.015, 0xc79243);
  monte(0.05, 0.02, 0.05, 0.013, 0x6b3a20);
  monte(0.045, -0.055, 0.044, 0.02, 0x4f8a32);
  monte(0.02, -0.03, 0.026, 0.03, 0xfaf6ea);
  monte(0.02, -0.03, 0.012, 0.037, 0xf2a51c);
  g.add(c);
  g.userData.resto = (k: number): void => {
    c.visible = k > 0.01;
    c.scale.set(0.55 + 0.45 * k, 0.25 + 0.75 * k, 0.55 + 0.45 * k);
  };
  return g;
}
