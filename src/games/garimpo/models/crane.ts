/* ============================================================
 *  GARIMPO — CAMINHÃO-GUINDASTE: quatro patas de apoio que abrem e descem, torre que gira, lança
 *  telescópica de quatro lances com cilindro, cabo de duas pernas, moitão com gancho e cintas.
 *  A física manda em CraneState; pose() só desenha. Pontos de encaixe: ver 3d/model/rig.ts.
 *  Torre atrás da cabine; em repouso a lança deita para trás, por cima da carroceria (swing = π).
 * ============================================================ */
import * as THREE from 'three';
import { S } from '../../../3d/model/mats';
import { type Mb, part, type P2, type P3, rpoly } from '../../../3d/model/mb';
import { beacon, K, lamp, Ram, seat } from '../../../3d/model/parts';
import { anchor, buildSling, Rope, stretch } from '../../../3d/model/rig';
import { Cockpit } from './cockpit';
import { buildSemi, type SemiParts } from './semi';

export const CRANE = {
  /** eixo de giro no caminhão */
  turret: [0, 1.42, 2.3] as P3,
  /** pino da lança na torre */
  pivot: [0, 1.62, -0.5] as P3,
  /** cada lance e quanto sai do anterior */
  len: 5.0,
  ext: 4.2,
  /** da raiz da lança à polia: recolhida; + 3·ext aberta */
  reach0: 5.86,
  luff: [-0.03, 1.32],
  /** patas: [lado, z]; saída lateral e descida até o chão (pneu a 0) */
  legs: [[1, 1.02], [-1, 1.02], [1, -2.1], [-1, -2.1]] as P2[],
  out: 1.45,
  /** girando para a frente, a lança só passa da cabine com esta elevação */
  clearLuff: 0.62,
  /** cabo mínimo entre a polia e o moitão */
  ropeMin: 0.45,
};
export interface CraneState {
  /** giro da torre (0 = frente, + = esquerda) */
  swing: number;
  /** elevação da lança (rad) */
  luff: number;
  /** telescópio 0..1 */
  ext: number;
  /** cabo da polia ao moitão (m) */
  rope: number;
  /** patas FE, FD, TE, TD: saída lateral e descida, 0..1 */
  out: [number, number, number, number];
  down: [number, number, number, number];
}
export const craneRest = (): CraneState => ({ swing: Math.PI, luff: 0, ext: 0, rope: CRANE.ropeMin, out: [0, 0, 0, 0], down: [0, 0, 0, 0] });

export interface CraneParts extends SemiParts {
  turret: THREE.Object3D;
  boom: THREE.Object3D;
  tip: THREE.Object3D;
  /** moitão com gancho (filho do caminhão) */
  block: THREE.Object3D;
  /** sheave gira em x com o cabo */
  feet: THREE.Object3D[];
  slings: THREE.Object3D[];
  /** posto do operador na torre (alavancas, telinha, mãos) */
  operator: Cockpit;
  /** block = posição do moitão no caminhão quando a física balança o cabo (senão pende reto) */
  pose: (s: CraneState, block?: THREE.Vector3) => void;
  /** cintas do gancho a até 4 pontos no referencial do caminhão; vazio = guardadas */
  sling: (pts: THREE.Vector3[]) => void;
}
const YEL = 0xf0b01a;
const CH = 0x26292d;
const SEC: [number, number][] = [[0.46, 0.56], [0.375, 0.465], [0.3, 0.38], [0.232, 0.3]];

/** lance da lança: perfil em U com fundo redondo, colarinho e placas de desgaste */
function section(b: Mb, i: number): void {
  const [w, h] = SEC[i];
  const n = b.lo ? 1 : 5;
  const prof = (k: number): P2[] => rpoly([[-w / 2 - k, h / 2 + k, 0.03], [w / 2 + k, h / 2 + k, 0.03], [w / 2 + k, -h * 0.12, 0.05], [w * 0.27 + k, -h / 2 - k, 0.09], [-w * 0.27 - k, -h / 2 - k, 0.09], [-w / 2 - k, -h * 0.12, 0.05]], 0.03, n);
  const L = CRANE.len;
  const ring = (z: number, k = 0): P3[] => prof(k).map(([x, y]) => [x, y, z] as P3);
  b.use(S.paint, i % 2 ? 0xf5f1e6 : YEL);
  b.loft([ring(0), ring(L)], 30);
  b.use(S.paintMatte, CH);
  b.loft([ring(L - 0.14, 0.004), ring(L - 0.13, 0.03), ring(L + 0.015, 0.03), ring(L + 0.02, 0.012)], 30);
  if (i === 0) {
    b.use(S.paint, YEL);
    b.loft([ring(1.1, 0.02), ring(1.12, 0.03), ring(1.5, 0.03), ring(1.52, 0.02)], 30);
    // raiz e orelhas do pino e do cilindro
    b.both(() => {
      b.use(S.paintMatte, CH).plate(rpoly([[-0.34, -0.12, 0.1], [-0.34, 0.14, 0.1], [0.35, 0.27, 0.05], [0.35, -0.25, 0.05]], 0.05, 5), 0.05, w / 2 + 0.03, 0, 0, 0.01);
      b.plate(rpoly([[1.95, -0.2, 0.03], [2.6, -0.2, 0.03], [2.36, -0.5, 0.07], [2.18, -0.5, 0.07]], 0.05, 4), 0.045, 0.15, 0, 0, 0.01);
    });
    b.use(S.chrome, K.chrome).cyl(0.07, w + 0.3, 'x', 0, 0, -0.12, 18, 0.01).cyl(0.05, 0.44, 'x', 0, -0.42, 2.27, 16, 0.008);
    b.decal('logoWide', 2.1, 0.35, w / 2 + 0.003, 0.09, 3.35, Math.PI / 2);
    b.decal('logoWide', 2.1, 0.35, -w / 2 - 0.003, 0.09, 3.35, -Math.PI / 2);
    b.fine(() => {
      // mangueiras e escala de ângulo
      b.use(S.rubber, 0x141517);
      for (const y of [0.0, 0.05]) b.tube([[-w / 2 - 0.03, y, 0.4], [-w / 2 - 0.035, y, 1.0], [-w / 2 - 0.05, y, 1.3], [-w / 2 - 0.035, y - 0.02, 2.3]], 0.014, 7, 3);
      b.use(S.steel, 0xe8e2d2).cyl(0.13, 0.012, 'x', w / 2 + 0.06, 0.03, 0.75, 24, 0.002);
    });
  }
  if (i === 3) {
    // cabeça com duas polias
    b.use(S.paintMatte, CH);
    b.both(() => b.plate(rpoly([[L - 0.05, 0.15, 0.03], [L + 0.24, 0.2, 0.06], [L + 0.34, 0.04, 0.05], [L + 0.3, -0.24, 0.08], [L + 0.12, -0.26, 0.06], [L - 0.05, -0.12, 0.03]], 0.05, 4), 0.022, 0.125, 0, 0, 0.005));
    b.use([0.35, 0.8, 0.15, 0.1], 0x8b9196);
    for (const x of [0.055, -0.055]) {
      const sh: P2[] = [[0.02, -0.03], [0.13, -0.03], [0.13, -0.024], [0.105, -0.006], [0.105, 0.006], [0.13, 0.024], [0.13, 0.03], [0.02, 0.03]];
      b.lathe(sh, 'x', x, -0.12, L + 0.2, b.lo ? 14 : 28).lathe(sh.map(([r, q]) => [r * 0.85, q] as P2), 'x', x, 0.11, L + 0.16, b.lo ? 12 : 24);
    }
    b.use(S.chrome, K.chrome).cyl(0.026, 0.32, 'x', 0, -0.12, L + 0.2, 12, 0.004).cyl(0.022, 0.3, 'x', 0, 0.11, L + 0.16, 12, 0.004);
    lamp(b, 0.17, 0.02, L + 0.12, 0.055, { rx: 0.9 });
    b.fine(() => b.use(S.plastic, 0xd2311f).box(0.05, 0.05, 0.08, -0.16, -0.05, L + 0.15, 0.01));
  }
}
function turretMesh(b: Mb): void {
  // mesa de giro, coluna em duas chapas, tambor do cabo atrás, contrapeso curto
  b.use(S.paintMatte, CH).cyl(0.62, 0.07, 'y', 0, 0.1, 0, b.lo ? 20 : 40, 0.012);
  b.use(S.paint, YEL);
  const side: P2[] = rpoly([[-0.72, 0.13, 0.04], [0.56, 0.13, 0.05], [0.6, 0.5, 0.12], [0.16, 0.86, 0.2], [-0.24, 1.76, 0.12], [-0.74, 1.82, 0.12], [-0.86, 0.9, 0.16]], 0.05, 5);
  b.both(() => b.plate(side, 0.05, 0.32, 0, 0, 0.012, b.lo ? [] : [rpoly([[-0.5, 0.95, 0.06], [-0.2, 0.95, 0.06], [-0.36, 1.34, 0.06], [-0.52, 1.34, 0.06]], 0.05, 4)]));
  b.box(0.6, 0.05, 1.26, 0, 0.16, -0.08, 0.01).box(0.6, 0.66, 0.05, 0, 0.55, -0.72, 0.01).box(0.6, 0.05, 0.5, 0, 0.62, 0.3, 0.01, 0.62);
  b.use(S.chrome, K.chrome).cyl(0.07, 0.84, 'x', 0, CRANE.pivot[1], CRANE.pivot[2], 18, 0.01).cyl(0.06, 0.8, 'x', 0, 0.42, 0.34, 16, 0.01);
  b.use(S.paintMatte, CH).box(0.92, 0.42, 0.26, 0, 0.42, -0.9, 0.05);
  b.decal('hazard', 0.88, 0.14, 0, 0.42, -1.033, Math.PI);
  // tambor do cabo
  b.use(S.iron, 0x54585c).cyl(0.2, 0.52, 'x', 0, 1.14, -0.98, 24, 0.0);
  for (const s of [1, -1]) b.cyl(0.27, 0.025, 'x', s * 0.25, 1.14, -0.98, 28, 0.004);
  b.fine(() => {
    b.use([0.5, 0.7, 0.1, 0.1], 0x8b9094);
    for (let i = 0; i < 17; i++) b.lathe([[0.2, -0.014], [0.218, 0], [0.2, 0.014]], 'x', -0.224 + i * 0.028, 1.14, -0.98, 24);
  });
  b.use(S.paintMatte, CH).both(() => b.plate(rpoly([[-0.72, 1.0], [-0.72, 1.3], [-1.02, 1.24], [-1.02, 1.04]], 0.04, 3), 0.03, 0.3, 0, 0, 0.006));
  // posto do operador do lado esquerdo: plataforma, banco, console, grade
  b.use(S.paintMatte, CH).box(0.78, 0.05, 1.2, 0.74, 0.28, 0.16, 0.012);
  b.use([0.42, 0.8, 0.1, 0.15], 0xa4a8ac).box(0.72, 0.012, 1.14, 0.74, 0.311, 0.16, 0.003);
  seat(b, 0.74, 0.31, -0.18, { color: 0x2e3136, base: 0.32 });
  b.use(S.plastic, 0x2c2f34);
  for (const s of [1, -1]) b.box(0.13, 0.1, 0.36, 0.74 + s * 0.29, 0.84, 0.06, 0.03).bar([0.74 + s * 0.29, 0.31, 0.02], [0.74 + s * 0.29, 0.8, 0.04], 0.03, 8);
  b.bar([0.5, 0.31, 0.62], [0.5, 1.12, 0.66], 0.022, 8);
  b.use(S.plastic, 0x101214).box(0.29, 0.21, 0.035, 0.5, 1.2, 0.66, 0.014, 0, -0.35);
  b.use(S.paint, YEL).tube([[1.1, 0.3, 0.72], [1.1, 1.0, 0.74], [1.1, 1.08, 0.66], [1.1, 1.08, -0.2], [1.1, 1.0, -0.36], [1.1, 0.3, -0.4]], 0.02, 8, 4).tube([[1.1, 0.95, 0.74], [0.9, 1.0, 0.76], [0.62, 1.0, 0.76], [0.5, 0.95, 0.75], [0.45, 0.33, 0.73]], 0.018, 8, 3);
  // toldo
  b.use(S.paintMatte, CH).bar([0.42, 0.31, -0.42], [0.42, 2.02, -0.46], 0.022, 8).bar([1.08, 0.31, -0.42], [1.08, 2.02, -0.46], 0.022, 8);
  b.use(S.paint, YEL).box(0.8, 0.045, 1.05, 0.75, 2.05, -0.04, 0.02, 0.05);
  beacon(b, 0.9, 2.08, -0.36, 0.06);
}
/** chassi: base da torre, carroceria de chapa xadrez, caixas das patas, caixa de cintas */
function bodyMesh(b: Mb): void {
  const [, ty, tz] = CRANE.turret;
  b.mud = { y0: 0.7, y1: 1.5, k: 0.45 };
  b.use(S.paintMatte, CH).both(() => b.box(0.12, 0.12, 5.7, 0.4, 1.14, 0.1, 0.012));
  b.use(S.paint, YEL).box(1.5, 0.2, 1.5, 0, 1.24, tz, 0.03);
  b.use(S.paintMatte, CH).cyl(0.66, 0.1, 'y', 0, ty - 0.02, tz, b.lo ? 20 : 40, 0.012);
  b.fine(() => {
    b.use(S.steel, K.steel);
    for (let i = 0; i < 20; i++) b.cyl(0.018, 0.03, 'y', Math.cos(i * 0.31416) * 0.7, 1.35, tz + Math.sin(i * 0.31416) * 0.7, 6, 0);
  });
  // carroceria
  const z0 = -2.72;
  const z1 = 1.42;
  const zc = (z0 + z1) / 2;
  b.use(S.paintMatte, CH);
  for (let z = z0 + 0.15; z < z1; z += 0.6) b.box(2.3, 0.1, 0.07, 0, 1.25, z, 0.008);
  b.use([0.4, 0.8, 0.14, 0.3], 0x9a9ea2).box(2.44, 0.035, z1 - z0, 0, 1.318, zc, 0.006);
  b.fine(() => {
    for (let i = 0; i < 26; i++) for (let j = 0; j < 44; j++) b.box(0.05, 0.005, 0.012, -1.18 + (i + 0.5) * 0.0908, 1.3375, z0 + 0.05 + (j + 0.5) * 0.0918, 0, 0, (i + j) % 2 ? 0.78 : -0.78);
  });
  b.use(S.paint, YEL).both(() => b.box(0.06, 0.13, z1 - z0, 1.24, 1.29, zc, 0.012));
  b.box(2.5, 0.13, 0.06, 0, 1.29, z0, 0.012);
  // testeira tubular e berço da lança
  b.both(() => b.bar([0.3, 1.34, -2.5], [0.24, 2.6, -2.5], 0.04, 10));
  b.use(S.rubber, 0x1c1d1f).box(0.6, 0.06, 0.2, 0, 2.63, -2.5, 0.015);
  b.use(S.paint, YEL).both(() => b.box(0.05, 0.2, 0.2, 0.31, 2.7, -2.5, 0.012));
  // caixas das patas (viga dupla que atravessa o chassi)
  for (const z of [CRANE.legs[0][1], CRANE.legs[2][1]]) {
    b.use(S.paint, YEL).box(2.36, 0.22, 0.46, 0, 0.66, z, 0.02);
    b.both(() => {
      b.use(S.paintMatte, CH).box(0.05, 0.27, 0.5, 1.17, 0.66, z, 0.01);
      b.bar([0.42, 0.72, z], [0.42, 1.05, z], 0.05, 8);
      b.decal('hazard', 0.44, 0.08, 1.1985, 0.79, z, Math.PI / 2);
    });
  }
  // caixa de cintas
  b.both(() => {
    b.use([0.34, 0.85, 0.1, 0.1], 0xb9bdc1).box(0.4, 0.42, 0.62, 0.98, 1.02, 1.72, 0.025);
    b.use(S.iron, K.black).box(0.02, 0.05, 0.16, 1.185, 1.08, 1.72, 0.006);
  });
  b.mud = null;
}
export function buildCraneTruck(color = 0xe0701c): CraneParts {
  const s0 = buildSemi(color, true);
  const root = s0.root;
  root.add(part(bodyMesh, 36));
  const turret = part(turretMesh, 36);
  turret.position.set(...CRANE.turret);
  root.add(turret);
  const boom = part((b) => section(b, 0), 40);
  boom.position.set(...CRANE.pivot);
  // o pino fica 12 cm à frente da raiz: a lança gira nele
  const secs: THREE.Object3D[] = [];
  let par: THREE.Object3D = boom;
  for (let i = 1; i < 4; i++) {
    const s = part((b) => section(b, i), 40);
    par.add(s);
    secs.push(s);
    par = s;
  }
  turret.add(boom);
  const tip = anchor(par, 'boom_tip', [0, -0.24, CRANE.len + 0.2]);
  const ram = new Ram(0.1, 1.5, CH, 0.1, 1.5);
  turret.add(ram);
  // patas
  const beams: THREE.Object3D[] = [];
  const feet: THREE.Object3D[] = [];
  CRANE.legs.forEach(([s, z], i) => {
    const beam = part((b) => {
      b.use(S.paint, 0xf5f1e6).box(1.3, 0.17, 0.17, s * 0.55, 0, 0, 0.012);
      b.use(S.paint, YEL).box(0.2, 0.62, 0.21, s * 1.22, 0.02, 0, 0.02);
      b.use(S.paintMatte, CH).cyl(0.075, 0.12, 'y', s * 1.22, -0.32, 0, 16, 0.01);
      b.decal('hazard', 0.4, 0.1, s * 1.3215, 0.05, 0, (s * Math.PI) / 2, 0, Math.PI / 2);
    }, 34);
    beam.position.set(0, 0.66, z + (i % 2 ? -0.1 : 0.1));
    root.add(beam);
    beams.push(beam);
    const foot = part((b) => {
      b.mud = { y0: 0, y1: 0.12, k: 0.8 };
      b.use(S.chrome, K.chrome).cyl(0.05, 0.62, 'y', 0, 0.36, 0, 16, 0);
      b.use(S.iron, 0x4a4d50).ball(0.075, 0, 0.09, 0, 12).lathe([[0, 0], [0.24, 0], [0.24, 0.03], [0.1, 0.075], [0, 0.08]], 'y', 0, 0, 0, 22);
    }, 34);
    foot.position.x = s * 1.22;
    beam.add(foot);
    foot.name = ['foot_fl', 'foot_fr', 'foot_rl', 'foot_rr'][i];
    feet.push(foot);
  });
  // moitão: duas chapas, polias, bola de peso e gancho grande
  const block = part((b) => {
    b.use(S.paint, YEL);
    b.both(() => b.plate(rpoly([[-0.12, 0.05, 0.05], [0.12, 0.05, 0.05], [0.17, -0.14, 0.06], [0.1, -0.33, 0.05], [-0.1, -0.33, 0.05], [-0.17, -0.14, 0.06]], 0.05, 5), 0.03, 0.105, 0, 0, 0.006));
    b.use([0.35, 0.8, 0.15, 0.1], 0x8b9196).lathe([[0.02, -0.035], [0.125, -0.035], [0.1, -0.006], [0.1, 0.006], [0.125, 0.035], [0.02, 0.035]], 'x', 0, -0.13, 0, b.lo ? 14 : 28);
    b.use(S.chrome, K.chrome).cyl(0.03, 0.27, 'x', 0, -0.13, 0, 14, 0.005);
    b.use(S.paintMatte, CH).box(0.2, 0.08, 0.16, 0, -0.34, 0, 0.02).cyl(0.055, 0.08, 'y', 0, -0.4, 0, 16, 0.008);
    b.decal('hazard', 0.2, 0.06, 0.1215, -0.24, 0, Math.PI / 2);
    b.decal('hazard', 0.2, 0.06, -0.1215, -0.24, 0, -Math.PI / 2);
    // gancho forjado
    const p: P3[] = [[0, -0.42, 0], [0, -0.5, -0.01]];
    const n = b.lo ? 7 : 16;
    for (let i = 0; i <= n; i++) {
      const a = 1.9 + (i / n) * 3.9;
      p.push([0, -0.66 + Math.sin(a) * 0.115, Math.cos(a) * 0.115]);
    }
    b.use(S.paint, 0xd2311f).tube(p, 0.036, b.lo ? 7 : 12, b.lo ? 1 : 2);
    b.fine(() => b.use(S.steel, 0xc3c8cc).bar([0, -0.52, 0.02], [0, -0.65, 0.1], 0.01, 7));
  }, 34, 0.06);
  block.name = 'block';
  root.add(block);
  const hookAt = anchor(block, 'block_hook', [0, -0.775, 0]);
  const slings = Array.from({ length: 4 }, () => {
    const s = buildSling();
    s.visible = false;
    root.add(s);
    return s;
  });
  // cabo: tambor → polia de cima → duas pernas até o moitão
  const back = new Rope(4, 0.011);
  const falls = [new Rope(2, 0.011), new Rope(2, 0.011)];
  root.add(back, ...falls);
  const operator = new Cockpit(turret, {
    eye: [0.74, 1.5, -0.08],
    pitch: 0.02,
    fov: 70,
    sticks: { l: [1.03, 0.89, 0.16], r: [0.45, 0.89, 0.16], h: 0.14 },
    screen: { at: [0.5 + 0.0065, 1.2, 0.6415], w: 0.26, h: 0.18, rx: 0, ry: Math.PI - 0.35 },
  });
  anchor(root, 'sling_box', [1.2, 1.0, 1.72]);
  const P = Array.from({ length: 8 }, () => new THREE.Vector3());
  const inv = new THREE.Matrix4();
  const local = (o: THREE.Object3D, x: number, y: number, z: number, out: THREE.Vector3) => out.set(x, y, z).applyMatrix4(o.matrixWorld).applyMatrix4(inv);
  const pose = (s: CraneState, at?: THREE.Vector3): void => {
    turret.rotation.y = s.swing;
    boom.rotation.x = -s.luff;
    for (const [i, q] of secs.entries()) q.position.z = 0.2 + Math.max(0, Math.min(1, s.ext)) * CRANE.ext - (i ? 0 : 0);
    // cilindro: pino da torre → orelha da lança
    const c = Math.cos(s.luff);
    const n = Math.sin(s.luff);
    const [, py, pz] = CRANE.pivot;
    ram.set(0, 0.42, 0.34, 0, py + -0.42 * c + 2.27 * n, pz + 2.27 * c + 0.42 * n);
    CRANE.legs.forEach(([sx], i) => {
      beams[i].position.x = sx * s.out[i] * CRANE.out;
      feet[i].position.y = -0.4 - s.down[i] * 0.26;
    });
    root.updateMatrixWorld(true);
    inv.copy(root.matrixWorld).invert();
    const last = secs[2];
    const L = CRANE.len;
    local(last, 0, -0.24, L + 0.2, P[0]);
    if (at) block.position.copy(at);
    else block.position.set(P[0].x, P[0].y - s.rope, P[0].z);
    block.rotation.y = s.swing;
    block.updateMatrixWorld(true);
    local(turret, 0, 1.33, -0.98, P[1]);
    local(boom, 0, 0.36, 0.2, P[2]);
    local(last, 0, 0.225, L + 0.1, P[3]);
    local(last, 0, 0.1, L + 0.27, P[4]);
    back.lay([P[1], P[2], P[3], P[4]]);
    for (const [i, x] of [0.055, -0.055].entries()) {
      local(last, x, -0.12, L + 0.31, P[5]);
      local(block, x * 0.4, -0.1, i ? -0.1 : 0.1, P[6]);
      falls[i].lay([P[5], P[6]]);
    }
  };
  const hk = new THREE.Vector3();
  const sling = (pts: THREE.Vector3[]): void => {
    root.updateMatrixWorld(true);
    inv.copy(root.matrixWorld).invert();
    hookAt.getWorldPosition(hk).applyMatrix4(inv);
    slings.forEach((s, i) => {
      s.visible = i < pts.length;
      if (s.visible) stretch(s, hk, pts[i]);
    });
  };
  pose(craneRest());
  return { ...s0, turret, boom, tip, block, feet, slings, operator, pose, sling };
}
