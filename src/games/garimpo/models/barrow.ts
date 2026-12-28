/* ============================================================
 *  GARIMPO — CARRINHO DE MÃO (desenho próprio): caçamba de chapa estampada com cantos redondos,
 *  funda atrás e rasa na frente, borda enrolada; dois tubos contínuos do eixo até os punhos;
 *  pés em U com sapata; roda de borracha com aro furado e suporte do eixo.
 *  Origem = onde a roda toca o chão, +z = frente. Parado, roda e pés tocam y = 0.
 * ============================================================ */
import * as THREE from 'three';
import { clamp, mix, Mb, part, rrect, type P2, type P3 } from '../../../3d/model/mb';
import { S } from '../../../3d/model/mats';
import { heapMesh, K, pile } from '../../../3d/model/parts';

/** medidas que a física usa (não mudar sem conferir holdPose/restPose em machines.ts) */
export const BW = {
  /** raio da roda (eixo fica nesta altura) */
  wheelR: 0.26,
  /** pegadores (centro entre as duas mãos) */
  grip: new THREE.Vector3(0, 0.5, -1.7),
  /** meia distância entre os pegadores */
  gripX: 0.3,
  /** pé de apoio (parado no chão) */
  leg: new THREE.Vector3(0, 0, -1.15),
  /** fundo da caçamba */
  tray: new THREE.Vector3(0, 0.46, -0.7),
  /** boca da caçamba (onde a terra cai ao despejar) */
  lip: new THREE.Vector3(0, 0.82, 0.12),
};
const RED = 0xb8281b;
const PIPE = 0x33363a;
/** caçamba: fundo (0) e boca (1): [z de trás, z da frente, meia largura atrás, na frente, canto, y atrás, y na frente] */
const T0 = [-1.0, -0.47, 0.215, 0.19, 0.085, 0.468, 0.47];
const T1 = [-1.18, 0.12, 0.365, 0.315, 0.15, 0.775, 0.835];

/** nível da caçamba onde a terra encosta quando está cheia, e o meio dela ali */
const HT = 0.86;
const HZ = (mix(T0[0], T1[0], HT) + mix(T0[1], T1[1], HT)) / 2;

/** anel da caçamba no nível t (0 fundo … 1 boca), aumentado de `g` para fora */
function ring(t: number, g: number, n: number, dy = 0): P3[] {
  const v = T0.map((a, i) => mix(a, T1[i], t));
  const z0 = v[0] - g;
  const z1 = v[1] + g;
  const hw = Math.max(v[2], v[3]) + g;
  return rrect(0, (z0 + z1) / 2, hw * 2, z1 - z0, Math.max(0.012, v[4] + g), n).map(([x, z]) => {
    const k = clamp((z - z0) / (z1 - z0), 0, 1);
    // boca de frente levemente abaulada
    const w = mix(v[2] + g, v[3] + g, k) / hw;
    return [x * w, mix(v[5], v[6], k * k * (3 - 2 * k)) + dy, z] as P3;
  });
}

function tray(b: Mb): void {
  const n = b.lo ? 2 : 6;
  // [nível, folga] do meio do fundo até a borda: canto de baixo redondo, degrau estampado perto da boca
  const lv: P2[] = b.lo
    ? [[0, -0.2], [0, -0.03], [0.07, 0], [0.7, 0], [1, 0.01]]
    : [[0, -0.2], [0, -0.12], [0, -0.045], [0.012, -0.016], [0.05, -0.002], [0.2, 0], [0.42, 0.002], [0.62, 0], [0.655, 0.004], [0.68, 0.014], [0.82, 0.013], [0.97, 0.012], [1, 0.018]];
  const shell = (off: number) => lv.map(([t, g]) => ring(t, g + off, n, t < 0.03 ? -off : 0));
  const put = (R: P3[][], flip: boolean, wear: (x: number, y: number, z: number) => number) => {
    const N = R[0].length;
    b.surf((u, v) => R[Math.round(v * (R.length - 1))][Math.round(u * N) % N], N, R.length - 1, { flip, crease: 50, wear });
  };
  // por dentro: a terra raspou a tinta do fundo e dos cantos
  b.use([0.4, 0, 0, 0.22], RED);
  put(shell(0), false, (x, y, z) => {
    // fundo raspado, subindo pelos cantos e pela rampa da frente; paredes quase inteiras; beira batida
    const h = clamp((y - 0.468) / 0.3, 0, 1);
    const front = clamp((z + 0.5) / 0.55, 0, 1);
    const cor = clamp((Math.abs(x) - 0.17) / 0.14, 0, 1) * Math.max(clamp((z + 0.12) / 0.2, 0, 1), clamp((-1.0 - z) / 0.12, 0, 1));
    const floor = Math.pow(1 - clamp(h * (1.75 - front * 0.75), 0, 1), 1.6);
    return clamp(0.1 + 0.88 * floor + 0.26 * cor * (1 - h * 0.6) + 0.34 * clamp((h - 0.93) / 0.07, 0, 1), 0, 1);
  });
  // tampa do miolo do fundo
  b.use([0.4, 0, 0, 0.3], RED);
  const mid = shell(0)[0];
  const c = b.vert(0, T0[5], (T0[0] + T0[1]) / 2, 0, 1, 0, 1);
  const vs = mid.map((p) => b.vert(p[0], p[1], p[2], 0, 1, 0, 1));
  // por fora: pintura com pancadas e barro embaixo
  b.mud = { y0: 0.4, y1: 0.72, k: 0.42 };
  b.use(S.paint, RED);
  put(shell(0.007), true, (_x, y) => 0.12 + 0.2 * clamp((0.54 - y) / 0.08, 0, 1) + 0.2 * clamp((y - 0.76) / 0.05, 0, 1));
  const c2 = b.vert(0, T0[5] - 0.007, (T0[0] + T0[1]) / 2, 0, -1, 0);
  const vo = shell(0.007)[0].map((p) => b.vert(p[0], p[1], p[2], 0, -1, 0));
  const up = (P3a: P3, P3b: P3) => P3a[2] * P3b[0] - P3a[0] * P3b[2];
  const m0: P3 = [mid[0][0], 0, mid[0][2] - (T0[0] + T0[1]) / 2];
  const m1: P3 = [mid[1][0], 0, mid[1][2] - (T0[0] + T0[1]) / 2];
  const ccw = up(m0, m1) > 0;
  for (let i = 0; i < vs.length; i++) {
    const j = (i + 1) % vs.length;
    ccw ? b.tri(c, vs[i], vs[j]) : b.tri(c, vs[j], vs[i]);
    ccw ? b.tri(c2, vo[j], vo[i]) : b.tri(c2, vo[i], vo[j]);
  }
  b.mud = null;
  // borda enrolada em volta de tudo
  const rim = ring(1, 0.024, n, -0.002);
  b.use([0.38, 0, 0.34, 0], RED).tube([...rim, rim[0], rim[1]], 0.0135, b.lo ? 5 : 9, 1, false);
  // cabeças dos parafusos no fundo
  b.fine(() => {
    b.use(S.steel, K.steel);
    for (const z of [-0.93, -0.6]) for (const s of [1, -1]) b.ball(0.016, s * 0.15, T0[5] + 0.002, z, 10, 1, 0.45, 1);
  });
}

function frame(b: Mb): void {
  const pipe = [0.42, 0.1, 0.16, 0] as const;
  b.mud = { y0: 0.02, y1: 0.3, k: 0.75 };
  const sub = b.lo ? 2 : 6;
  const q = b.lo ? 6 : 10;
  b.both(() => {
    b.use(pipe, PIPE);
    // braço: um tubo só, do eixo ao punho, passando por baixo da caçamba
    b.tube([[0.098, 0.262, 0.035], [0.104, 0.283, -0.1], [0.14, 0.36, -0.3], [0.185, 0.432, -0.5], [0.212, 0.441, -0.85], [0.236, 0.446, -1.12], [0.288, 0.488, -1.42], [0.3, 0.5, -1.58], [0.3, 0.5, -1.79]], 0.019, q, sub);
    // pé em U
    b.tube([[0.222, 0.44, -0.86], [0.25, 0.23, -0.985], [0.268, 0.045, -1.075], [0.271, 0.017, -1.12], [0.271, 0.017, -1.19], [0.27, 0.05, -1.235], [0.266, 0.25, -1.3], [0.276, 0.476, -1.36]], 0.0145, q, b.lo ? 1 : 4);
    b.use([0.45, 0.7, 0.3, 0.3], 0x74777b).box(0.052, 0.01, 0.15, 0.271, 0.006, -1.155, 0.004);
    // punho de borracha com frisos e aba
    b.mud = null;
    b.use(S.rubber, 0x1b1c1e);
    const g: P2[] = b.lo ? [[0.019, 0.1], [0.029, 0.1], [0.027, -0.12], [0, -0.124]] : [[0.019, 0.1], [0.034, 0.098], [0.036, 0.09], [0.029, 0.08]];
    if (!b.lo) {
      for (let i = 0; i < 9; i++) {
        const z = 0.07 - i * 0.019;
        g.push([0.0268, z], [0.0302, z - 0.005], [0.0302, z - 0.012], [0.0268, z - 0.017]);
      }
      g.push([0.031, -0.112], [0.03, -0.122], [0.02, -0.128], [0, -0.129]);
    }
    b.lathe(g.reverse(), 'z', BW.gripX, 0.5, -1.68, b.lo ? 8 : 14);
    b.mud = { y0: 0.02, y1: 0.3, k: 0.75 };
    // mancal do eixo: chapa dobrada parafusada no tubo
    b.use([0.42, 0.75, 0.2, 0.2], 0x7d8186).plate([[-0.075, 0.24], [0.06, 0.225], [0.075, 0.27], [0.05, 0.305], [-0.075, 0.302]], 0.008, 0.079, 0, 0, 0.002);
    b.use(S.steel, K.steel).cyl(0.021, 0.016, 'x', 0.121, 0.26, 0, 6, 0.003).cyl(0.011, 0.03, 'x', 0.128, 0.26, 0, 8, 0.002);
    b.fine(() => {
      for (const z of [-0.055]) b.cyl(0.011, 0.012, 'x', 0.071, 0.279, z, 6, 0.002);
      // parafusos dos pés e do apoio da caçamba
      for (const [x, y, z] of [[0.238, 0.44, -0.87], [0.29, 0.476, -1.36]] as P3[]) b.cyl(0.011, 0.014, 'x', x + 0.008, y, z, 6, 0.002);
      // solda da mão-francesa
      b.use(pipe, PIPE).bar([0.216, 0.43, -0.72], [0.253, 0.2, -1.0], 0.009, 7);
    });
  });
  // quebra-peito: um tubo só sobe do eixo, segura o bico da caçamba e desce do outro lado
  b.use(pipe, PIPE);
  b.tube([[0.1, 0.262, 0.03], [0.112, 0.4, 0.105], [0.13, 0.6, 0.12], [0.135, 0.71, 0.075], [0.11, 0.745, 0.05], [0, 0.75, 0.045], [-0.11, 0.745, 0.05], [-0.135, 0.71, 0.075], [-0.13, 0.6, 0.12], [-0.112, 0.4, 0.105], [-0.1, 0.262, 0.03]], 0.0135, q, sub - 1);
  // travessas em cantoneira debaixo da caçamba e entre os pés
  b.use([0.45, 0.6, 0.25, 0.1], 0x55595e);
  for (const z of [-0.93, -0.6]) b.box(0.43, 0.012, 0.045, 0, 0.4545, z, 0.003).box(0.43, 0.03, 0.006, 0, 0.443, z - 0.02, 0.002);
  b.bar([-0.262, 0.13, -1.03], [0.262, 0.13, -1.03], 0.011, 8);
  b.fine(() => {
    for (const s of [1, -1]) b.loft([[-0.25, 0.4], [0.262, 0.14]].map(([x, y]) => rrect(0, 0, 0.022, 0.005, 0.002, 1).map(([p, r]) => [x * s, y + p, -0.96 - (0.4 - y) * 0.27 + r + s * 0.004] as P3)));
  });
  b.use(S.steel, K.steel).cyl(0.0105, 0.25, 'x', 0, 0.26, 0, 10, 0.002);
  b.mud = null;
}

function wheel(b: Mb): void {
  b.mud = { y0: -9, y1: 9, k: 0.16 };
  // pneu gordo de câmara: ombro redondo e garras em espinha
  b.use(S.rubber, 0x1d1e20);
  const pr: P2[] = [[0.142, -0.03], [0.15, -0.043], [0.17, -0.053], [0.198, -0.057], [0.222, -0.053], [0.24, -0.042], [0.25, -0.024], [0.253, 0], [0.25, 0.024], [0.24, 0.042], [0.222, 0.053], [0.198, 0.057], [0.17, 0.053], [0.15, 0.043], [0.142, 0.03]];
  b.lathe(b.lo ? [pr[0], pr[3], pr[5], pr[7], pr[9], pr[11], pr[14]] : pr, 'x', 0, 0, 0, b.lo ? 30 : 36);
  b.fine(() => {
    for (let i = 0; i < 24; i++)
      for (const s of [1, -1])
        b.at(0, 0, 0, () => {
          b.at(s * 0.021, 0.2505, 0, () => b.box(0.036, 0.014, 0.017, 0, 0, 0, 0.003), 0, s * 0.5, -s * 0.18);
          b.at(s * 0.046, 0.232, 0.012, () => b.box(0.014, 0.024, 0.016, 0, 0, 0, 0.003), 0, 0, s * 0.62);
        }, ((i + (s > 0 ? 0 : 0.5)) / 24) * Math.PI * 2);
  });
  // aro: barril + disco com furos redondos, cubo com graxeira e porcas
  const rim = 0xd8d4c6;
  b.use([0.4, 0, 0.3, 0.2], rim);
  b.lathe([[0.126, -0.02], [0.132, -0.034], [0.146, -0.044], [0.152, -0.041], [0.143, -0.03], [0.13, 0], [0.143, 0.03], [0.152, 0.041], [0.146, 0.044], [0.132, 0.034], [0.126, 0.02], [0.122, 0]].slice(0, 11) as P2[], 'x', 0, 0, 0, b.lo ? 26 : 28);
  b.lathe([[0.126, 0.02], [0.12, 0], [0.126, -0.02]], 'x', 0, 0, 0, b.lo ? 26 : 28);
  const circ = (cx: number, cy: number, r: number, n: number): P2[] => Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * 6.2832) * r, cy + Math.sin((i / n) * 6.2832) * r]);
  if (b.lo) b.cyl(0.128, 0.014, 'x', 0, 0, 0, 26, 0);
  else b.plate(circ(0, 0, 0.128, 32), 0.012, 0, 0, 0, 0.002, Array.from({ length: 5 }, (_, i) => circ(Math.cos(i * 1.2566) * 0.083, Math.sin(i * 1.2566) * 0.083, 0.025, 14)));
  b.use([0.42, 0.7, 0.15, 0.1], 0x8a8e93).cyl(0.036, 0.1, 'x', 0, 0, 0, 16, 0.006);
  b.cyl(0.052, 0.024, 'x', 0, 0, 0, 18, 0.004);
  b.fine(() => {
    b.use(S.steel, K.steel);
    for (let i = 0; i < 5; i++) b.cyl(0.0085, 0.032, 'x', 0, Math.cos(i * 1.2566 + 0.63) * 0.046, Math.sin(i * 1.2566 + 0.63) * 0.046, 6, 0.002);
    b.use(S.rubber, K.black).bar([0.012, 0.128, 0], [0.034, 0.108, 0], 0.005, 6);
  });
  b.mud = null;
}

export interface BarrowParts {
  root: THREE.Group;
  heap: THREE.Object3D;
  /** roda (gira em x) */
  wheel: THREE.Object3D;
}
export function buildBarrow(): BarrowParts {
  const root = part((b) => {
    tray(b);
    frame(b);
  }, 15, 0.05);
  const w = part(wheel, 13, 0.05);
  w.position.y = BW.wheelR;
  root.add(w);
  const heap = heapMesh((b) => {
    const y = mix(T0[5], T1[5], HT);
    const lp = ring(HT, 0.001, b.lo ? 3 : 8).map((p) => [p[0], p[1] - y, p[2] - HZ] as P3);
    pile(b, lp, 0.2, { seed: 7, skirt: 0.07, taper: 0.9, clods: 70, size: 0.036 });
  }, 12, 0.05);
  root.add(heap);
  poseBarrowHeap(heap, 0.5);
  heap.visible = false;
  root.userData.wheel = w;
  return { root, heap, wheel: w };
}
/** a terra sobe acompanhando as paredes (nunca fura a chapa) e, cheia, passa da borda */
export function poseBarrowHeap(heap: THREE.Object3D, f: number): void {
  heap.visible = f > 0.025;
  const k = clamp(f, 0, 1);
  const t = 0.08 + (HT - 0.08) * k;
  const at = (i: number, q: number) => mix(T0[i], T1[i], q);
  heap.scale.set((at(2, t) + at(3, t)) / (at(2, HT) + at(3, HT)), 0.4 + 0.6 * k, (at(1, t) - at(0, t)) / (at(1, HT) - at(0, HT)));
  heap.position.set(0, at(5, t), (at(0, t) + at(1, t)) / 2);
}
