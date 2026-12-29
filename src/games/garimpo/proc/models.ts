/* ============================================================
 *  GARIMPO BRUTO — beneficiamento: modelos 3D.
 *  Calha (sluice) de campo com riffles, tapete e água correndo; peças da lavadora que
 *  aparecem com as melhorias (grelha, calhas extras, mesa vibratória com a linha de ouro,
 *  sala do ouro com balança); tambor d'água; estaca do rejeito; placas (sprites) com
 *  números (recuperação %, gramas no rejeito).
 * ============================================================ */
import * as THREE from 'three';
import { Kit } from '../kit';
import { C, waterTexture } from '../models';
import { S, type Surf } from '../../../3d/model/mats';
import { type Mb, part, type P3 } from '../../../3d/model/mb';
import { iBeam, rnd, roofSlope, tone } from '../../../3d/model/build';

const GAL: Surf = [0.36, 0.85, 0.3, 0.05];
const WD: Surf = [0.86, 0, 0.25, 0.08];
const sg = (b: Mb, n: number): number => (b.far ? 6 : b.lo ? Math.max(6, n >> 1) : n);

/** água que escorre (textura própria: o deslocamento é desta peça) */
export function runningWater(w: number, l: number): THREE.Mesh {
  const tx = waterTexture().clone();
  tx.needsUpdate = true;
  tx.repeat.set(1, Math.max(1, l / 2.5));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshPhongMaterial({ map: tx, color: 0xb9d3d2, transparent: true, opacity: 0.42, shininess: 110, specular: 0xffffff, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 2;
  return m;
}

export interface SluiceMesh {
  root: THREE.Group;
  /** parte que inclina (gira em x no pé da cabeça) */
  tilt: THREE.Group;
  water: THREE.Mesh;
  /** concentrado no tapete (escala/opacidade com a carga) */
  conc: THREE.Mesh;
  /** terra na moega */
  heap: THREE.Mesh;
  legs: THREE.Object3D[];
}

/** calha de campo: 3,2 m, cabeça (moega) em z=+1.6, cauda em z=-1.6 */
export function buildSluice(): SluiceMesh {
  const root = new THREE.Group();
  const tilt = new THREE.Group();
  tilt.position.set(0, 0.95, 1.6);
  root.add(tilt);
  const L = 3.2;
  tilt.add(
    part((b) => {
      const e = b.lo ? 0 : 0.004;
      // canal de chapa dobrada: fundo, abas com borda virada, cintas e parafusos
      b.use(GAL, 0xa3abb0).box(0.76, 0.012, L, 0, -0.035, -L / 2, e);
      for (const s of [1, -1]) {
        b.use(GAL, 0xa3abb0).box(0.012, 0.27, L, s * 0.374, 0.095, -L / 2, e).box(0.05, 0.012, L, s * 0.392, 0.23, -L / 2, e);
        b.use([0.5, 0.6, 0.4, 0.15], 0x4e565b);
        for (let i = 0; i < 5; i++) b.box(0.028, 0.29, 0.04, s * 0.39, 0.09, -0.25 - i * 0.68, e);
        b.fine(() => {
          b.use(S.steel, 0xd0d5d8);
          for (let i = 0; i < 5; i++) for (const y of [0, 0.17]) b.cyl(0.011, 0.014, 'x', s * 0.408, y, -0.25 - i * 0.68, 6, 0.002);
        });
      }
      b.use([0.5, 0.6, 0.4, 0.15], 0x4e565b);
      for (let i = 0; i < 5; i++) b.box(0.8, 0.03, 0.04, 0, -0.055, -0.25 - i * 0.68, e);
      // tapete de fibra felpudo e a grade de taliscas inclinadas por cima
      b.use([1, 0, 0.3, 0], 0x33502c).box(0.72, 0.022, L - 0.25, 0, -0.016, -L / 2 - 0.08, 0);
      b.fine(() => {
        for (let i = 0; i < 260; i++) b.use([1, 0, 0.2, 0], tone(0x3d6034, 0.7 + 0.6 * rnd(i))).box(0.05, 0.012, 0.008, (rnd(i + 1) - 0.5) * 0.64, 0, -0.35 - rnd(i + 2) * (L - 0.55), 0, 0, rnd(i + 5) * 3, 0.2);
      });
      b.use([0.4, 0.8, 0.35, 0.12], 0x7c8488);
      for (const s of [1, -1]) b.box(0.02, 0.05, L - 0.65, s * 0.345, 0.04, -L / 2 - 0.2, e);
      const n = b.far ? 6 : 14;
      for (let i = 0; i < n; i++) b.box(0.69, 0.062, 0.007, 0, 0.032, -0.52 - i * ((L - 0.8) / n), b.lo ? 0 : 0.002, -0.42);
      // moega de tábuas com cantoneira e chapa furada
      const tab = (x: number, y: number, z: number, w: number, h: number, d: number, i: number, rx = 0) => b.use(WD, tone(0x94694a, 0.8 + 0.35 * rnd(i))).box(w, h, d, x, y, z, b.lo ? 0 : 0.006, rx);
      for (let i = 0; i < 4; i++) tab(-0.36 + i * 0.24, 0.3, 0.05, 0.232, 0.03, 0.82, i, -0.25);
      for (const s of [1, -1]) for (let i = 0; i < 3; i++) tab(s * 0.475, 0.35 + i * 0.125, 0.05, 0.03, 0.12, 0.84, i + 7 + s);
      for (let i = 0; i < 3; i++) tab(0, 0.35 + i * 0.125, 0.47, 0.95, 0.12, 0.03, i + 14);
      b.use([0.5, 0.6, 0.4, 0.15], 0x4e565b);
      for (const s of [1, -1]) for (const z of [0.44, -0.33]) b.box(0.045, 0.42, 0.045, s * 0.468, 0.46, z, e);
      b.use(GAL, 0x868e92);
      for (let i = 0; i < (b.far ? 3 : 9); i++) b.bar([-0.45, 0.4 - (0.4 - i * 0.09) * 0.25, 0.4 - i * 0.09], [0.45, 0.4 - (0.4 - i * 0.09) * 0.25, 0.4 - i * 0.09], 0.009, sg(b, 8));
      // alças de vergalhão
      if (!b.far) for (const s of [1, -1]) b.use([0.45, 0.7, 0.3, 0.1], 0x3c4246).tube([[s * 0.41, 0.1, -L + 0.45], [s * 0.5, 0.12, -L + 0.45], [s * 0.5, 0.12, -L + 0.2], [s * 0.41, 0.1, -L + 0.2]], 0.011, sg(b, 9), b.lo ? 1 : 4);
    }, 26, 0.04),
  );
  // água correndo
  const water = runningWater(0.64, L - 0.2);
  water.position.set(0, 0.068, -L / 2 - 0.05);
  tilt.add(water);
  // concentrado preto/dourado atrás dos riffles
  const conc = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.5), new THREE.MeshLambertMaterial({ color: 0x24201c, transparent: true, opacity: 0, depthWrite: false }));
  conc.rotation.x = -Math.PI / 2;
  conc.position.set(0, 0.06, -1.0);
  conc.renderOrder = 1;
  tilt.add(conc);
  const heap = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x7a4a26 }));
  heap.position.set(0, 0.35, 0.05);
  heap.scale.set(1, 0.01, 1);
  tilt.add(heap);
  // pernas: 4, cada uma do comprimento que o chão embaixo dela pede (fitSluice) + sapata
  const legs: THREE.Object3D[] = [];
  const lg = part((b) => b.use(WD, 0x7a5638).box(0.09, 1, 0.09, 0, -0.5, 0, b.lo ? 0 : 0.01), 26, 0.04);
  const foot = part((b) => b.use(WD, 0x8f6a48).box(0.28, 0.05, 0.24, 0, 0.022, 0, b.lo ? 0 : 0.008).use(WD, 0x7a5638).box(0.12, 0.05, 0.2, 0, 0.065, 0, b.lo ? 0 : 0.008), 26, 0.04);
  for (const z of [1.5, -1.5])
    for (const s of [1, -1]) {
      const leg = lg.clone();
      leg.position.set(s * 0.36, 0.95, z);
      leg.userData.sx = s * 0.36;
      leg.userData.sz = z;
      const ft = foot.clone();
      ft.userData.foot = true;
      leg.userData.foot = ft;
      root.add(leg, ft);
      legs.push(leg);
    }
  // travessas (a armação fica firme, não "voando")
  const brace = part((b) => b.use(WD, 0x86603f).box(0.86, 0.09, 0.03, 0, 0, 0.05, b.lo ? 0 : 0.006), 26, 0.04);
  const braces: THREE.Object3D[] = [];
  for (const z of [1.5, -1.5]) {
    const b = brace.clone();
    b.position.set(0, 0.3, z);
    b.userData.sz = z;
    root.add(b);
    braces.push(b);
  }
  root.userData.braces = braces;
  return { root, tilt, water, conc, heap, legs };
}

/**
 * ASSENTA a calha no terreno: põe a raiz no chão mais baixo embaixo dela, a calha na altura certa
 * (cabeça 0,6 m acima do chão mais alto; a cauda nunca enterra) com a inclinação `tiltA` (rad) e
 * estica cada uma das 4 pernas até o chão que está embaixo DELA (margem inclinada, leito do rio).
 * `groundAt` = altura do chão (terreno). Antes as pernas tinham tamanho fixo e a calha "flutuava".
 */
export function fitSluice(m: SluiceMesh, groundAt: (x: number, z: number) => number, x: number, z: number, yaw: number, tiltA: number): void {
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const at = (lx: number, lz: number) => groundAt(x + cy * lx + sy * lz, z - sy * lx + cy * lz);
  let lo = 1e9;
  let hiHead = -1e9;
  let hiTail = -1e9;
  const gs: number[] = [];
  for (const l of m.legs) {
    const g = at(l.userData.sx as number, l.userData.sz as number);
    gs.push(g);
    if (g < lo) lo = g;
    if ((l.userData.sz as number) > 0) hiHead = Math.max(hiHead, g);
    else hiTail = Math.max(hiTail, g);
  }
  const L = 3.2;
  const drop = Math.sin(tiltA) * L;
  // altura do fundo da calha na cabeça (acima do chão mais alto da cabeça; a cauda livra o chão dela)
  const head = Math.max(hiHead + 0.62, hiTail + 0.2 + drop, at(0, 0) + 0.3 + drop * 0.5);
  m.root.position.set(x, lo, z);
  m.root.rotation.y = yaw;
  m.tilt.position.y = head - lo;
  m.tilt.rotation.x = -tiltA;
  m.legs.forEach((l, i) => {
    const lz = l.userData.sz as number;
    // topo da perna encosta no fundo da calha naquele ponto (cabeça em z=+1.6)
    const top = head - Math.sin(tiltA) * (1.6 - lz) - lo;
    const g = gs[i] - lo;
    l.position.y = top;
    l.scale.y = Math.max(0.08, top - g + 0.04);
    const ft = l.userData.foot as THREE.Object3D | undefined;
    if (ft) ft.position.set(l.userData.sx as number, g, lz);
  });
  for (const b of (m.root.userData.braces as THREE.Object3D[] | undefined) ?? []) {
    const lz = b.userData.sz as number;
    const top = head - Math.sin(tiltA) * (1.6 - lz) - lo;
    b.position.y = Math.max(0.12, top - 0.28);
  }
}

/** tambor d'água (bateia sem rio) */
export function buildBarrel(): THREE.Group {
  return part((b) => {
    b.use([0.45, 0, 0.35, 0.05], 0x2b6fa8).lathe([[0, 0.02], [0.4, 0.02], [0.43, 0], [0.44, 0.03], [0.44, 0.3], [0.458, 0.32], [0.458, 0.35], [0.44, 0.37], [0.44, 0.68], [0.458, 0.7], [0.458, 0.73], [0.44, 0.75], [0.44, 1.0], [0.455, 1.01], [0.455, 1.045], [0.425, 1.045], [0.42, 1.0], [0.42, 0.5]], 'y', 0, 0, 0, sg(b, 36));
    b.use([0.08, 0, 0, 0], 0x3d6f78).cyl(0.42, 0.02, 'y', 0, 0.94, 0, sg(b, 32), 0);
    // bateia encostada no tambor
    b.at(0.6, 0.3, 0.2, () => b.use([0.4, 0.8, 0.35, 0.08], 0x5f666a).lathe([[0, 0], [0.13, 0.002], [0.3, 0.085], [0.306, 0.09], [0.295, 0.093], [0.13, 0.012], [0, 0.01]], 'y', 0, 0, 0, sg(b, 34)), 0, 0, 1.15);
    // banquinho de tábua com pés abertos
    for (let i = 0; i < 3; i++) b.use(WD, tone(0x94694a, 0.8 + 0.3 * rnd(i))).box(0.52, 0.03, 0.125, -0.72, 0.37, -0.03 + i * 0.13, b.lo ? 0 : 0.006);
    b.use(WD, 0x74502f);
    for (const x of [-0.92, -0.52]) for (const z of [-0.02, 0.22]) b.bar([x, 0.36, z], [x + (x < -0.7 ? -0.05 : 0.05), 0, z + (z > 0.1 ? 0.05 : -0.05)], 0.021, sg(b, 8));
  }, 26, 0.05);
}

/* ---------------- peças da lavadora (no referencial de plant.root) ---------------- */
/** grelha (grizzly) pesada sobre a moega + pedras grandes rejeitadas ao lado */
export function buildGrizzly(): THREE.Group {
  return part((b) => {
    const yel: Surf = [0.4, 0.15, 0.4, 0.2];
    // vigas em I, barras de trilho gastas pelo atrito, travessas
    iBeam(b, 0, 1.75, 8.0, 0.22, 0.16, 4.7, 0xd9971a, 'x');
    iBeam(b, 0, 2.15, 4.0, 0.22, 0.16, 4.7, 0xd9971a, 'x');
    for (let i = 0; i < 9; i++) {
      const x = -2 + i * 0.5;
      b.use([0.38, 0.85, 0.35, 0.25], tone(0x6c6a66, 0.85 + 0.3 * rnd(i))).at(x, 1.99, 6.0, () => {
        b.box(0.09, 0.04, 4.35, 0, 0.07, 0, b.lo ? 0 : 0.012).box(0.03, 0.12, 4.35, 0, 0, 0, 0).box(0.1, 0.025, 4.35, 0, -0.06, 0, 0);
      }, 0.1);
    }
    b.use(yel, 0xb87c12);
    for (const [y, z] of [[2.0, 5.0], [1.88, 7.0]]) b.bar([-2.15, y, z], [2.15, y, z], 0.045, sg(b, 10));
    // bica das pedras com abas
    b.at(2.9, 1.2, 7.4, () => {
      b.use([0.45, 0.8, 0.4, 0.3], 0x646a6d).box(1.3, 0.03, 1.5, 0, 0, 0, b.lo ? 0 : 0.008);
      for (const s of [1, -1]) b.box(1.3, 0.26, 0.03, 0, 0.12, s * 0.75, b.lo ? 0 : 0.008);
      b.use(yel, 0xd9971a);
      for (const x of [-0.45, 0.3]) b.box(0.07, 0.07, 1.6, x, -0.05, 0, b.lo ? 0 : 0.01);
    }, 0, 0, -0.5);
    if (!b.far) for (const s of [1, -1]) b.bar([3.2, 1.0, 7.4 + s * 0.65], [3.25, 0, 7.4 + s * 0.65], 0.045, sg(b, 9));
    // monte de pedra rejeitada
    const n = b.far ? 7 : b.lo ? 16 : 34;
    for (let i = 0; i < n; i++) {
      const a = rnd(i) * 6.2832;
      const d = Math.sqrt(rnd(i + 7)) * 1.15;
      const r = 0.12 + rnd(i + 11) * 0.17;
      b.use([0.95, 0, 0.4, 0.1], tone(i % 3 ? 0x8d857a : 0x94705a, 0.75 + 0.45 * rnd(i + 4)));
      b.at(3.75 + Math.cos(a) * d, r * 0.55 + 0.5 * Math.max(0, 1 - d) * rnd(i + 3), 7.6 + Math.sin(a) * d, () => b.surf((u, v) => {
        const t = u * 6.2832;
        const p = v * Math.PI;
        const k = r * (1 + 0.2 * Math.sin(t * 2 + i) * Math.sin(p) + 0.14 * Math.cos(p * 3 + i * 2) + 0.08 * Math.sin(t * 5 + p * 3 + i));
        return [Math.sin(p) * Math.cos(t) * k * 1.15, Math.cos(p) * k * 0.8, -Math.sin(p) * Math.sin(t) * k];
      }, b.lo ? 6 : 12, b.lo ? 4 : 8, { crease: 28 }), rnd(i + 1), rnd(i + 2) * 3, 0);
    }
  }, 40, 0.12);
}

/** duas calhas extras ao lado da calha original (x = -2.55) */
export function buildRuns(): { root: THREE.Group; waters: THREE.Mesh[] } {
  const root = new THREE.Group();
  const waters: THREE.Mesh[] = [];
  for (const x of [-3.85, -5.15]) {
    root.add(
      part((b) => {
        const e = b.lo ? 0 : 0.008;
        b.at(x, 0.75, -0.5, () => {
          b.use(GAL, 0x9da5aa).box(1.25, 0.03, 5.2, 0, -0.05, 0, e);
          for (const s of [1, -1]) b.box(0.03, 0.3, 5.2, s * 0.62, 0.09, 0, e).box(0.08, 0.025, 5.2, s * 0.645, 0.24, 0, e);
          b.use([1, 0, 0.3, 0], 0x33502c).box(1.18, 0.03, 5.0, 0, -0.02, 0, 0);
          b.use([0.4, 0.8, 0.35, 0.12], 0x7c8488);
          const n = b.far ? 8 : 20;
          for (let i = 0; i < n; i++) b.box(1.18, 0.09, 0.01, 0, 0.03, 2.3 - i * (4.7 / n), 0, -0.42);
          b.use([0.4, 0.15, 0.4, 0.2], 0xc98812);
          for (let i = 0; i < 4; i++) b.box(1.36, 0.06, 0.07, 0, -0.1, 2 - i * 1.3, e);
        }, 0.12);
        b.use([0.4, 0.15, 0.4, 0.2], 0xc98812);
        for (const z of [-2.6, 1.6]) {
          const h = z > 0 ? 0.42 : 0.92;
          for (const s of [0.6, -0.6]) b.box(0.08, h, 0.08, x + s, h / 2, z, e).box(0.22, 0.03, 0.22, x + s, 0.015, z, e);
          if (!b.far) b.bar([x - 0.6, h * 0.3, z], [x + 0.6, h * 0.85, z], 0.022, sg(b, 8));
        }
        // caixa que divide a água
        b.use(GAL, 0x7c8488);
        b.box(1.3, 0.03, 0.45, x, 1.4, 2.2, e);
        for (const s of [1, -1]) b.box(0.03, 0.34, 0.45, x + s * 0.64, 1.56, 2.2, e).box(1.3, s > 0 ? 0.34 : 0.2, 0.03, x, s > 0 ? 1.56 : 1.49, 2.2 + s * 0.22, e);
      }, 40, 0.1),
    );
    const w = runningWater(1.0, 5.0);
    w.rotation.x = -Math.PI / 2 + 0.12;
    w.position.set(x, 0.9, -0.5);
    root.add(w);
    waters.push(w);
  }
  // cano distribuidor da calha original até as novas
  root.add(part((b) => {
    b.use([0.45, 0, 0.2, 0.05], 0x2f6fa6).tube([[-2.2, 1.75, 2.3], [-3.85, 1.8, 2.3], [-5.0, 1.8, 2.3], [-5.15, 1.72, 2.3], [-5.15, 1.55, 2.3]], 0.09, sg(b, 16), b.lo ? 2 : 6);
    b.cyl(0.06, 0.3, 'y', -3.85, 1.66, 2.3, sg(b, 14), 0);
    if (!b.far) b.use([0.4, 0.8, 0.2, 0.05], 0xb63a24).lathe([[0.075, -0.012], [0.09, 0], [0.075, 0.012], [0.06, 0]], 'y', -3.3, 1.96, 2.3, 18).cyl(0.014, 0.16, 'y', -3.3, 1.9, 2.3, 8, 0);
  }, 40, 0.1));
  return { root, waters };
}

/** mesa vibratória: deque inclinado com a linha de ouro; `deck` sacode */
export function buildShaker(): { root: THREE.Group; deck: THREE.Group; water: THREE.Mesh } {
  const root = new THREE.Group();
  const e = (b: Mb): number => (b.lo ? 0 : 0.01);
  root.add(
    part((b) => {
      b.mud = { y0: 0, y1: 0.4, k: 0.4 };
      const teal = 0x24685f;
      const P: Surf = [0.42, 0.15, 0.35, 0.12];
      b.use(P, teal);
      for (const s of [1, -1]) b.box(2.7, 0.14, 0.09, 0, 0.12, s * 0.6, e(b));
      for (const x of [-1.2, 0, 1.2]) b.box(0.09, 0.12, 1.2, x, 0.13, 0, e(b));
      for (const x of [-1.05, 1.0]) for (const s of [1, -1]) {
        b.use(P, teal).box(0.12, 0.34, 0.12, x, 0.36, s * 0.55, e(b));
        // coxins de borracha
        b.use(S.rubber, 0x1b1c1d).lathe([[0, 0], [0.06, 0], [0.075, 0.04], [0.06, 0.08], [0.06, 0.1], [0.075, 0.14], [0.06, 0.17], [0, 0.17]], 'y', x, 0.53, s * 0.55, sg(b, 16));
      }
      // cabeçote com motor aletado, polias e correia
      b.use(P, teal).box(0.5, 0.4, 0.66, 1.6, 0.42, 0, e(b) * 3);
      b.use([0.5, 0.3, 0.3, 0.05], 0x3d5f78).cyl(0.15, 0.42, 'z', 1.62, 0.8, 0.14, sg(b, 22), 0.02);
      b.fine(() => {
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * 6.2832;
          b.at(1.62 + Math.cos(a) * 0.155, 0.8 + Math.sin(a) * 0.155, 0.14, () => b.box(0.025, 0.008, 0.36, 0, 0, 0, 0), 0, 0, a);
        }
      });
      b.use([0.4, 0.8, 0.2, 0], 0x5c6367).cyl(0.08, 0.05, 'z', 1.62, 0.8, -0.16, sg(b, 18), 0.006).cyl(0.17, 0.05, 'z', 1.62, 0.42, -0.38, sg(b, 26), 0.006);
      b.use(S.rubber, 0x161718);
      for (const s of [1, -1]) b.bar([1.62 + s * 0.08, 0.8, -0.18], [1.62 + s * 0.17, 0.42, -0.38], 0.012, sg(b, 6));
      b.use(S.chrome, 0xc5cacd).cyl(0.035, 0.3, 'x', 1.3, 0.72, 0, sg(b, 14), 0.004);
      // potes de coleta
      const pot = (x: number, z: number, c: number, f: number, gold: boolean) => {
        b.use([0.38, 0.85, 0.2, 0.03], 0xb4bbbf).lathe([[0, 0], [0.17, 0], [0.2, 0.26], [0.208, 0.268], [0.192, 0.27], [0.165, 0.02], [0, 0.02]], 'y', x, 0, z, sg(b, 26));
        b.use(gold ? [0.3, 1, 0.3, 0] : S.soil, c).cyl(0.18, 0.02, 'y', x, f, z, sg(b, 22), 0);
      };
      pot(1.0, -1.0, 0xe3a92a, 0.17, true);
      pot(0.2, -1.05, 0x2b2622, 0.2, false);
    }, 30, 0.06),
  );
  const deck = new THREE.Group();
  deck.position.set(0, 0.85, 0);
  deck.rotation.z = 0.06;
  deck.add(
    part((b) => {
      b.use([0.35, 0, 0.12, 0.02], 0xd6dcd8).box(2.5, 0.05, 1.5, 0, 0, 0, e(b));
      b.use([0.45, 0.6, 0.3, 0.08], 0x4d565b);
      for (const x of [-1.0, 0, 1.0]) b.box(0.08, 0.1, 1.45, x, -0.07, 0, e(b));
      b.box(2.55, 0.12, 0.03, 0, 0.04, 0.76, e(b));
      // estrias que morrem em diagonal
      const m = b.lo ? 9 : 26;
      if (!b.far) for (let i = 0; i < m; i++) {
        const len = 2.05 - (i / m) * 1.15;
        b.use([0.4, 0, 0.1, 0], 0xb9c3c0).box(len, 0.012, 0.012, -1.05 + len / 2, 0.03, -0.68 + (i * 1.35) / m, 0);
      }
      // leque de separação: ouro, areia preta, areia clara (grãos)
      const fan = (n: number, c: number, sf: Surf, z0: number, slope: number, w: number, r: number) => {
        for (let i = 0; i < n; i++) {
          const x = -0.85 + rnd(i + z0 * 50) * 1.95;
          b.use(sf, tone(c, 0.75 + 0.5 * rnd(i + 3))).ball(r * (0.6 + rnd(i + 8)), x, 0.032, z0 + (x + 0.85) * slope + (rnd(i + 5) - 0.5) * w * (0.4 + (x + 0.85) * 0.5), 5, 1.4, 0.5, 1);
        }
      };
      b.fine(() => {
        fan(130, 0xf0b62c, [0.25, 1, 0, 0], -0.62, 0.05, 0.06, 0.009);
        fan(170, 0x26211d, [0.7, 0.2, 0, 0], -0.45, 0.17, 0.2, 0.011);
        fan(170, 0xa68f70, [0.95, 0, 0, 0], -0.2, 0.32, 0.4, 0.011);
      });
      if (b.lo) b.use([0.25, 1, 0, 0], 0xf0b62c).box(1.9, 0.01, 0.05, 0.1, 0.03, -0.57, 0, 0, -0.05).use(S.soil, 0x2e2823).box(1.8, 0.01, 0.14, 0.1, 0.03, -0.3, 0, 0, -0.17);
      // calha de alimentação e chuveirinho
      b.use(GAL, 0x9da5aa).box(0.24, 0.02, 1.5, -1.3, 0.06, 0, e(b)).box(0.02, 0.14, 1.5, -1.42, 0.12, 0, e(b)).box(0.02, 0.08, 1.5, -1.19, 0.09, 0, e(b));
      b.use([0.45, 0, 0.1, 0], 0x2f6fa6).tube([[-1.3, 0.22, 0.72], [-0.6, 0.24, 0.72], [1.15, 0.24, 0.72]], 0.026, sg(b, 12), 2);
    }, 30, 0.05),
  );
  const water = runningWater(2.3, 1.3);
  water.position.set(0, 0.048, 0);
  (water.material as THREE.MeshPhongMaterial).opacity = 0.22;
  deck.add(water);
  root.add(deck);
  return { root, deck, water };
}

/** sala do ouro: casinha de alvenaria com porta de ferro, janela e balança na bancada */
export function buildGoldRoom(): THREE.Group {
  return part((b) => {
    b.mud = { y0: 0.1, y1: 0.6, k: 0.35 };
    const e = b.lo ? 0 : 0.02;
    b.use(S.concrete, 0xa39d92).box(3.4, 0.2, 3.2, 0, 0.1, 0, e);
    // blocos de concreto pintados: fiadas com junta
    const cor = 0xd8ccb0;
    const wall = (w: number, x: number, z: number, ry: number, holes: boolean) =>
      b.at(x, 0.2, z, () => {
        if (b.far) return void b.use(S.concrete, cor).box(w, 2.3, 0.16, 0, 1.15, 0, 0);
        b.use(S.concrete, tone(cor, 0.72)).box(w - 0.02, 2.3, 0.13, 0, 1.15, 0, 0);
        const rows = b.lo ? 6 : 12;
        const h = 2.3 / rows;
        for (let r = 0; r < rows; r++) {
          const n = Math.round(w / (b.lo ? 0.8 : 0.4));
          const bw = w / n;
          for (let i = r % 2 ? -1 : 0; i < n; i++) {
            const x0 = Math.max(-w / 2, -w / 2 + (i + (r % 2 ? 0.5 : 0)) * bw);
            const x1 = Math.min(w / 2, -w / 2 + (i + (r % 2 ? 1.5 : 1)) * bw);
            const cx = (x0 + x1) / 2;
            const cy = (r + 0.5) * h;
            if (holes && ((Math.abs(cx - 0.62) < 0.5 && cy < 1.95) || (Math.abs(cx + 0.72) < 0.5 && cy > 0.85 && cy < 1.75))) continue;
            b.use([0.9, 0, 0.3, 0.05], tone(cor, 0.9 + 0.16 * rnd(r * 17 + i * 3 + w * 5))).box(x1 - x0 - 0.012, h - 0.012, 0.17, cx, cy, 0, b.lo ? 0 : 0.008);
          }
        }
      }, 0, ry, 0);
    wall(3.0, 0, 1.4, 0, true);
    wall(3.0, 0, -1.4, Math.PI, false);
    wall(2.7, 1.42, 0, Math.PI / 2, false);
    wall(2.7, -1.42, 0, -Math.PI / 2, false);
    b.use(S.concrete, 0xb9b1a2).box(3.12, 0.16, 3.0, 0, 2.56, 0, e);
    b.at(0, 2.86, -1.75, () => roofSlope(b, 3.7, 3.6, 'zinc', 0x8f979a, 5), 0.07);
    // requadros de concreto da porta e do guichê (fecham os dentes dos blocos)
    b.use(S.concrete, 0xb9b1a2);
    for (const [x, y, w, h] of [[0.62, 1.2, 1.0, 2.0], [-0.72, 1.5, 1.0, 0.9]]) {
      for (const s of [1, -1]) b.box(0.16, h + 0.3, 0.13, x + s * (w / 2 + 0.06), y, 1.45, b.lo ? 0 : 0.012);
      for (const s of y > 1.3 ? [1, -1] : [1]) b.box(w, 0.16, 0.13, x, y + s * (h / 2 + 0.07), 1.45, b.lo ? 0 : 0.012);
    }
    // porta de aço com dobradiças, trinco e cadeado
    b.use([0.42, 0.5, 0.35, 0.12], 0x46525a).box(0.98, 2.0, 0.05, 0.62, 1.2, 1.46, e);
    b.use([0.42, 0.5, 0.35, 0.12], 0x36414a);
    for (const y of [0.55, 1.2, 1.85]) b.box(0.92, 0.07, 0.03, 0.62, y, 1.5, b.lo ? 0 : 0.006);
    for (const x of [0.2, 1.04]) b.box(0.07, 1.95, 0.03, x, 1.2, 1.5, b.lo ? 0 : 0.006);
    b.fine(() => {
      b.use(S.steel, 0xb7bdc0);
      for (const y of [0.6, 1.8]) b.cyl(0.022, 0.16, 'y', 1.12, y, 1.52, 12, 0.004);
      b.cyl(0.014, 0.3, 'x', 0.3, 1.25, 1.54, 10, 0.003);
      b.use([0.3, 0.9, 0.1, 0], 0xc9962f).box(0.07, 0.07, 0.035, 0.32, 1.17, 1.56, 0.008);
    });
    // guichê com grade, balcão e a balança de dois pratos
    b.use([0.2, 0.1, 0, 0], 0x1d2a2e).box(0.96, 0.86, 0.02, -0.72, 1.5, 1.47, 0);
    b.use([0.42, 0.5, 0.3, 0.1], 0x36414a);
    for (let i = 0; i < (b.far ? 3 : 7); i++) b.bar([-1.14 + i * (b.far ? 0.42 : 0.14), 1.08, 1.52], [-1.14 + i * (b.far ? 0.42 : 0.14), 1.94, 1.52], 0.013, sg(b, 8));
    for (const y of [1.08, 1.94]) b.box(1.02, 0.05, 0.05, -0.72, y, 1.52, b.lo ? 0 : 0.008);
    b.use(WD, 0x8a6240).box(1.15, 0.05, 0.46, -0.72, 1.0, 1.72, b.lo ? 0 : 0.012);
    if (!b.far) for (const x of [-1.15, -0.29]) b.bar([x, 0.98, 1.87], [x, 0.62, 1.52], 0.022, sg(b, 8));
    b.fine(() => {
      const br: Surf = [0.28, 0.95, 0.1, 0];
      b.use(WD, 0x5b3a22).box(0.36, 0.035, 0.16, -0.72, 1.043, 1.74, 0.008);
      b.use(br, 0xc79a3c).lathe([[0, 0], [0.035, 0], [0.03, 0.02], [0.01, 0.04], [0.01, 0.3], [0.018, 0.31], [0, 0.34]], 'y', -0.72, 1.06, 1.74, 16);
      b.bar([-0.93, 1.35, 1.74], [-0.51, 1.37, 1.74], 0.007, 8);
      for (const [x, y] of [[-0.93, 1.35], [-0.51, 1.37]]) {
        for (let i = 0; i < 3; i++) b.bar([x, y, 1.74], [x + Math.cos(i * 2.09) * 0.07, y - 0.18, 1.74 + Math.sin(i * 2.09) * 0.07] as P3, 0.0025, 5);
        b.lathe([[0, 0], [0.05, 0.004], [0.078, 0.022], [0.074, 0.024], [0.05, 0.008], [0, 0.004]], 'y', x, y - 0.2, 1.74, 22);
      }
      b.use([0.25, 1, 0.1, 0], 0xeab332);
      for (let i = 0; i < 9; i++) b.ball(0.012 + 0.01 * rnd(i), -0.93 + (rnd(i + 2) - 0.5) * 0.08, 1.168, 1.74 + (rnd(i + 5) - 0.5) * 0.08, 8, 1.2, 0.8, 1);
    });
    // luz vermelha de segurança
    b.use([0.5, 0.4, 0.2, 0.05], 0x2f3438).cyl(0.075, 0.04, 'y', 1.3, 2.46, 1.56, sg(b, 16), 0.006);
    b.light(0xff3a24, 0.8).ball(0.06, 1.3, 2.4, 1.56, sg(b, 14));
  }, 40, 0.1);
}

/** estaca do rejeito (bandeirinha cinza) */
export function buildStake(): THREE.Group {
  const k = new Kit();
  k.box(0.08, 1.6, 0.08, C.wood, 0, 0.8, 0);
  k.box(0.6, 0.4, 0.03, 0x9a9488, 0.32, 1.35, 0);
  k.box(0.6, 0.08, 0.035, C.yellow, 0.32, 1.2, 0);
  return k.build();
}

/** placa flutuante com ícone + texto (canvas → sprite); redesenha só quando o texto muda */
export class Badge {
  readonly sprite: THREE.Sprite;
  private cv = document.createElement('canvas');
  private tex: THREE.CanvasTexture;
  private key = '';
  constructor(
    private kind: 'gold' | 'tail',
    w = 1.6,
  ) {
    this.cv.width = 256;
    this.cv.height = 96;
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    // tamanho fixo na tela (legível de longe, não cobre a tela de perto)
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false, fog: false, sizeAttenuation: false }));
    this.sprite.scale.set(w * 0.06, w * 0.06 * 0.375, 1);
    this.sprite.renderOrder = 15;
  }
  /** some colada na câmera e longe demais */
  near(cam: THREE.Vector3, max: number): void {
    const d = cam.distanceTo(this.sprite.position);
    this.sprite.visible = this.sprite.visible && d > 4 && d < max;
  }
  set(text: string): void {
    if (text === this.key) return;
    this.key = text;
    const x = this.cv.getContext('2d')!;
    x.clearRect(0, 0, 256, 96);
    x.font = '800 46px Fredoka, system-ui, sans-serif';
    const tw = Math.min(170, x.measureText(text).width);
    const W = tw + 96;
    const x0 = 128 - W / 2;
    x.fillStyle = this.kind === 'gold' ? 'rgba(40,24,6,.82)' : 'rgba(40,40,40,.78)';
    x.beginPath();
    x.roundRect(x0, 10, W, 76, 38);
    x.fill();
    x.lineWidth = 5;
    x.strokeStyle = this.kind === 'gold' ? '#ffcf2e' : '#c9c3b6';
    x.stroke();
    // ícone
    const ix = x0 + 40;
    if (this.kind === 'gold') {
      x.fillStyle = '#ffcf2e';
      x.strokeStyle = '#9a6400';
      x.lineWidth = 3;
      x.beginPath();
      x.moveTo(ix - 22, 64);
      x.lineTo(ix - 14, 34);
      x.lineTo(ix + 14, 34);
      x.lineTo(ix + 22, 64);
      x.closePath();
      x.fill();
      x.stroke();
    } else {
      x.fillStyle = '#9a9488';
      x.strokeStyle = '#fff';
      x.lineWidth = 3;
      x.beginPath();
      x.moveTo(ix - 24, 66);
      x.quadraticCurveTo(ix, 18, ix + 24, 66);
      x.closePath();
      x.fill();
      x.stroke();
      x.fillStyle = '#ffcf2e';
      x.beginPath();
      x.arc(ix + 6, 54, 5, 0, Math.PI * 2);
      x.fill();
    }
    x.fillStyle = '#fff';
    x.textAlign = 'left';
    x.textBaseline = 'middle';
    x.fillText(text, x0 + 72, 50, 170);
    this.tex.needsUpdate = true;
  }
  dispose(): void {
    this.tex.dispose();
    this.sprite.material.dispose();
  }
}
