/* ============================================================
 *  PUXAR E IÇAR: ganchos de reboque, guincho de tambor, roldana, âncora de chão, tora solta,
 *  cabo e corrente, macaco, chave de roda e calço. Só forma: a física é de quem usa.
 *  PONTOS DE ENCAIXE são Object3D com nome, achados por point(obj, nome):
 *    hook_front, hook_rear    ganchos do veículo
 *    winch_out                saída do cabo no guia-roletes
 *    eye                      olhal da peça (roldana, âncora, gancho)
 *    boom_tip, block          ponta da lança e moitão (guindaste)
 *    foot_fl/fr/rl/rr         sapatas das patas de apoio
 *    sling_0..3               pontos de cinta (no volume a içar e no moitão)
 *    chain_0..1               pontas da tora
 *  Eixos: +z frente, +y cima, +x esquerda. Metros.
 * ============================================================ */
import * as THREE from 'three';
import { S, solidMat } from './mats';
import { geom, type Mb, part, type P2, type P3, rpoly } from './mb';
import { aim, K } from './parts';

const HOOK = 0xd2311f;

/** cria (ou move) um ponto de encaixe com nome */
export function anchor(o: THREE.Object3D, name: string, p: P3): THREE.Object3D {
  let a = o.children.find((c) => c.name === name);
  if (!a) {
    a = new THREE.Object3D();
    a.name = name;
    o.add(a);
  }
  a.position.set(...p);
  return a;
}
/** ponto de encaixe em qualquer nível da peça */
export function point(o: THREE.Object3D, name: string): THREE.Object3D | null {
  return o.getObjectByName(name) ?? null;
}

/* ------------------------------ ganchos ------------------------------ */
/** olhal de reboque com manilha: chapa saindo em `dir` (+1 frente, −1 trás), centro do pino em (x,y,z) */
export function towEye(b: Mb, x: number, y: number, z: number, dir: 1 | -1, k = 1): void {
  b.at(x, y, z, () => {
    b.use(S.paintMatte, K.char).plate(rpoly([[-0.17 * k, -0.07 * k], [0.02 * k, -0.06 * k], [0.05 * k, 0], [0.02 * k, 0.06 * k], [-0.17 * k, 0.07 * k]], 0.03 * k, 3), 0.035 * k, 0, 0, 0, 0.006);
    // manilha em U com pino
    b.use(S.paint, HOOK);
    const u: P3[] = [];
    const n = b.lo ? 5 : 12;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI;
      u.push([Math.cos(a) * 0.052 * k, -0.03 * k - Math.sin(a) * 0.085 * k, 0.06 * k + Math.sin(a) * 0.035 * k]);
    }
    b.tube([[0.045 * k, 0, 0.005 * k], ...u, [-0.045 * k, 0, 0.005 * k]], 0.0165 * k, b.lo ? 6 : 9, b.lo ? 1 : 2);
    b.use(S.steel, 0xc3c8cc).cyl(0.016 * k, 0.15 * k, 'x', 0, 0, 0.005 * k, 12, 0.003).cyl(0.026 * k, 0.018 * k, 'x', 0.076 * k, 0, 0.005 * k, 6, 0.003);
  }, 0, dir > 0 ? 0 : Math.PI);
}
/** ganchos de reboque num veículo: olhais e os pontos hook_front (_2) / hook_rear (_2) onde o cabo prende */
export function addHooks(o: THREE.Object3D, front: P3[], rear: P3[], k = 1, far = 26): void {
  o.add(part((b) => {
    for (const [x, y, z] of front) towEye(b, x, y, z, 1, k);
    for (const [x, y, z] of rear) towEye(b, x, y, z, -1, k);
  }, far, 0.06));
  for (const [n, l, d] of [['hook_front', front, 1], ['hook_rear', rear, -1]] as [string, P3[], number][])
    l.forEach(([x, y, z], i) => anchor(o, i ? `${n}_${i + 1}` : n, [x, y - 0.1 * k, z + d * 0.09 * k]));
}
/** gancho de cabo com trava; olhal em cima (0,0,0), boca para +z, desce em −y */
function hookShape(b: Mb, k: number): void {
  const pts: P3[] = [];
  const n = b.lo ? 7 : 18;
  for (let i = 0; i <= n; i++) {
    const a = 1.75 + (i / n) * 4.0;
    pts.push([0, -0.155 * k + Math.sin(a) * 0.066 * k, Math.cos(a) * 0.066 * k * -1 - 0.004 * k]);
  }
  b.use(S.paint, HOOK).tube([[0, -0.03 * k, 0], [0, -0.075 * k, -0.004 * k], ...pts.reverse()], 0.0185 * k, b.lo ? 6 : 10, b.lo ? 1 : 2);
  b.lathe(([[0.03, -0.02], [0.05, -0.02], [0.05, 0.02], [0.03, 0.02]] as P2[]).map(([r, x]) => [r * k, x * k] as P2), 'x', 0, 0, 0, b.lo ? 10 : 20);
  b.fine(() => b.use(S.steel, 0xc3c8cc).bar([0, -0.075 * k, 0.012 * k], [0, -0.16 * k, 0.06 * k], 0.006 * k, 6));
}
export function buildHook(k = 1): THREE.Group {
  const g = part((b) => hookShape(b, k), 12, 0.02);
  anchor(g, 'eye', [0, 0, 0]);
  anchor(g, 'hook', [0, -0.21 * k, 0]);
  return g;
}

/* ------------------------------ guincho de tambor ------------------------------ */
export interface WinchParts {
  root: THREE.Group;
  /** gira em x quando o cabo corre */
  drum: THREE.Object3D;
  /** gancho recolhido no guia-roletes: some quando o cabo está fora */
  hook: THREE.Object3D;
  out: THREE.Object3D;
}
/** origem no centro do tambor; o cabo sai para +z. w = largura total */
export function buildWinch(w = 0.56): WinchParts {
  const root = part((b) => {
    const h = w / 2;
    b.use(S.paintMatte, K.charD);
    b.box(w + 0.06, 0.018, 0.26, 0, -0.095, 0.02, 0.005);
    b.both(() => b.plate(rpoly([[-0.1, -0.09], [0.1, -0.09], [0.1, 0.03], [0.05, 0.09], [-0.05, 0.09], [-0.1, 0.03]], 0.025, 3), 0.02, h * 0.56, 0, 0, 0.004));
    b.bar([-h * 0.56, 0.078, -0.03], [h * 0.56, 0.078, -0.03], 0.012, 8);
    // motor (esquerda) e redutor (direita)
    b.use([0.4, 0.3, 0.1, 0.1], 0x2a2d30).cyl(0.075, h * 0.42, 'x', h * 0.79, 0, 0, 20, 0.014).cyl(0.082, h * 0.4, 'x', -h * 0.78, 0, 0, 20, 0.018);
    b.fine(() => {
      for (let i = 0; i < 6; i++) b.use(S.paintMatte, 0x3a3e42).lathe([[0.074, -0.004], [0.084, -0.003], [0.084, 0.003], [0.074, 0.004]], 'x', h * (0.66 + i * 0.05), 0, 0, 20);
      b.use(S.steel, K.steel);
      for (let i = 0; i < 6; i++) b.cyl(0.007, 0.01, 'x', -h * 0.985, Math.cos(i * 1.047) * 0.058, Math.sin(i * 1.047) * 0.058, 6, 0);
      b.use(S.paint, HOOK).bar([-h * 0.7, 0.07, 0.02], [-h * 0.7, 0.125, 0.05], 0.007, 6).ball(0.014, -h * 0.7, 0.13, 0.052, 8);
      b.use(S.rubber, 0x141516).tube([[h * 0.85, 0.06, -0.04], [h * 0.9, 0.11, -0.1], [h * 0.6, 0.06, -0.16]], 0.009, 6, 3);
    });
    // guia-roletes: moldura e quatro roletes
    b.use(S.paintMatte, K.char).face(rpoly([[-h * 0.62, -0.075], [h * 0.62, -0.075], [h * 0.62, 0.075], [-h * 0.62, 0.075]], 0.02, 2), 0.012, 0, 0, 0.15, 0.003, [rpoly([[-h * 0.5, -0.048], [h * 0.5, -0.048], [h * 0.5, 0.048], [-h * 0.5, 0.048]], 0.012, 2)]);
    b.use([0.3, 0.9, 0.1, 0.1], 0xaeb3b7);
    for (const s of [1, -1]) b.cyl(0.016, h * 1.02, 'x', 0, s * 0.038, 0.172, 12, 0.003).cyl(0.016, 0.12, 'y', s * h * 0.44, 0, 0.188, 12, 0.003);
  }, 14, 0.04);
  const drum = part((b) => {
    const h = w * 0.27;
    b.use(S.iron, 0x5a5e62).cyl(0.036, h * 2, 'x', 0, 0, 0, 14, 0);
    for (const s of [1, -1]) b.cyl(0.078, 0.01, 'x', s * h, 0, 0, 22, 0.002);
    // cabo enrolado, volta a volta
    b.use([0.55, 0.7, 0.1, 0.1], 0x8b9094);
    const n = b.lo ? 1 : 13;
    if (b.lo) b.cyl(0.062, h * 1.9, 'x', 0, 0, 0, 12, 0);
    else for (let i = 0; i < n; i++) b.lathe([[0.05, -h / n], [0.0665, -h / n / 2], [0.0665, h / n / 2], [0.05, h / n]], 'x', -h * 0.92 + ((i + 0.5) / n) * h * 1.84, 0, 0, 20);
  }, 14, 0.02);
  root.add(drum);
  const hook = buildHook(0.62);
  hook.rotation.x = -Math.PI / 2;
  hook.position.set(0, 0, 0.2);
  root.add(hook);
  return { root, drum, hook, out: anchor(root, 'winch_out', [0, 0, 0.2]) };
}

/* ------------------------------ roldana, âncora, tora ------------------------------ */
/** roldana (patesca) de abrir; olhal em (0,0,0), polia embaixo. sheave gira em x */
export function buildSnatch(): { root: THREE.Group; sheave: THREE.Object3D } {
  const root = part((b) => {
    const p = rpoly([[-0.03, 0.02], [0.03, 0.02], [0.105, -0.13], [0.105, -0.23], [0.03, -0.3], [-0.03, -0.3], [-0.105, -0.23], [-0.105, -0.13]], 0.035, 4);
    b.use(S.paint, 0xf0a81c);
    for (const s of [1, -1]) b.plate(p, 0.014, s * 0.033, 0, 0, 0.004);
    b.use(S.steel, 0xb9bec2).cyl(0.024, 0.1, 'x', 0, -0.18, 0, 12, 0.004).cyl(0.014, 0.12, 'x', 0, -0.02, 0, 10, 0.003);
    b.use(S.paint, HOOK);
    const n = b.lo ? 5 : 12;
    b.tube([[0.03, -0.02, 0], ...Array.from({ length: n + 1 }, (_, i) => [Math.cos((i / n) * Math.PI) * 0.045, 0.03 + Math.sin((i / n) * Math.PI) * 0.06, 0] as P3), [-0.03, -0.02, 0]], 0.012, b.lo ? 6 : 9, b.lo ? 1 : 2);
    b.decal('hazard', 0.13, 0.03, 0.0412, -0.255, 0, Math.PI / 2);
  }, 12, 0.03);
  const sheave = part((b) => b.use([0.35, 0.85, 0.15, 0.1], 0x8f959a).lathe([[0.02, -0.022], [0.088, -0.022], [0.088, -0.016], [0.066, -0.004], [0.066, 0.004], [0.088, 0.016], [0.088, 0.022], [0.02, 0.022]], 'x', 0, 0, 0, b.lo ? 14 : 30), 12, 0.02);
  sheave.position.y = -0.18;
  root.add(sheave);
  anchor(root, 'eye', [0, 0.09, 0]);
  anchor(root, 'sheave_out', [0, -0.18, 0.066]);
  return { root, sheave };
}
/** âncora de chão: viga com três estacas cravadas; deep 0..1 = quanto as estacas entraram. O cabo puxa para +z */
export function buildStake(): { root: THREE.Group; pose: (deep: number) => void } {
  const root = part((b) => {
    b.mud = { y0: 0, y1: 0.14, k: 0.8 };
    b.use(S.paint, 0xf0a81c);
    b.both(() => b.box(0.035, 0.09, 0.92, 0.075, 0.075, 0, 0.008));
    for (const z of [-0.36, 0, 0.36]) b.box(0.19, 0.03, 0.12, 0, 0.125, z, 0.006);
    b.use(S.paintMatte, K.char).plan(rpoly([[-0.12, 0.38], [0.12, 0.38], [0.05, 0.62], [-0.05, 0.62]], 0.03, 3), 0.03, 0, 0.085, 0, 0.005);
    b.decal('hazard', 0.5, 0.06, 0.0935, 0.075, 0, Math.PI / 2);
    b.decal('hazard', 0.5, 0.06, -0.0935, 0.075, 0, -Math.PI / 2);
    b.mud = null;
    towEye(b, 0, 0.1, 0.62, 1, 0.9);
  }, 18, 0.05);
  const st = [-0.36, 0, 0.36].map((z) => {
    const s = part((b) => {
      b.mud = { y0: -0.75, y1: -0.05, k: 0.9 };
      b.use([0.45, 0.75, 0.2, 0.2], 0x9a9fa3).lathe([[0, -0.8], [0.021, -0.7], [0.021, 0.0], [0.04, 0.002], [0.043, 0.02], [0.034, 0.034], [0, 0.036]], 'y', 0, 0, 0, b.lo ? 8 : 14);
    }, 18, 0.05);
    s.position.set(0, 0.14, z);
    s.rotation.x = -0.32;
    root.add(s);
    return s;
  });
  anchor(root, 'eye', [0, 0.02, 0.68]);
  const pose = (deep: number) => st.forEach((s, i) => (s.position.y = 0.14 + 0.62 * Math.max(0, Math.min(1, 1 - (deep * 3 - i)))));
  pose(1);
  return { root, pose };
}
/** tora deitada ao longo de z, centro na origem: casca sulcada, topos com anéis, tocos de galho */
export function buildLog(len = 4.2, r = 0.21, seed = 1): THREE.Group {
  const rnd = (i: number) => {
    const s = Math.sin(seed * 91.7 + i * 47.3) * 43758.5453;
    return s - Math.floor(s);
  };
  const g = part((b) => {
    const nu = b.lo ? 9 : 26;
    const nv = b.lo ? 4 : Math.round(len * 7);
    const at = (a: number, z: number): P3 => {
      const f = b.lo ? 0 : 0.055 * Math.abs(Math.sin(a * 6.5 + Math.sin(z * 2.1 + seed) * 1.4 + rnd(3))) + 0.02 * Math.sin(z * 9 + a * 5);
      const q = r * (1 + 0.05 * Math.sin(a * 2 + seed) + 0.04 * Math.sin(z * 1.3 + seed) - f - (z / len) * 0.1);
      return [Math.cos(a) * q + 0.03 * Math.sin(z * 0.8 + seed), Math.sin(a) * q, z];
    };
    b.use([0.95, 0, 0.1, 0.1], 0x8a6546);
    b.surf((u, v) => at(u * Math.PI * 2, (v - 0.5) * len), nu, nv, { crease: 50 });
    for (const s of [1, -1]) {
      // topo serrado: alburno, cerne e anéis
      const z = (s * len) / 2;
      const ring = (k0: number, k1: number, c: number) => {
        b.use([0.85, 0, 0.12, 0.08], c);
        b.surf((u, v) => {
          const p = at(u * Math.PI * 2, z);
          const k = k0 + (k1 - k0) * v;
          return [p[0] * k, p[1] * k, z + s * 0.004 * (1 - k)];
        }, nu, 1, { flip: s > 0 });
      };
      if (b.lo) ring(0, 1, 0xc79a62);
      else for (const [k0, k1, c] of [[0, 0.3, 0xa86f3c], [0.3, 0.34, 0x8f5a2e], [0.34, 0.55, 0xb98048], [0.55, 0.58, 0x9a6534], [0.58, 0.76, 0xc9995e], [0.76, 0.78, 0xa97440], [0.78, 0.92, 0xd8b07a], [0.92, 1, 0x5a3d28]] as [number, number, number][]) ring(k0, k1, c);
    }
    for (let i = 0; i < 4; i++) {
      const a = rnd(i + 10) * Math.PI * 2;
      const z = (rnd(i + 20) - 0.5) * len * 0.8;
      const p = at(a, z);
      const d: P3 = [Math.cos(a), Math.sin(a), 0.35];
      const L = 0.05 + rnd(i + 30) * 0.07;
      const q = 0.03 + rnd(i + 40) * 0.025;
      b.use([0.95, 0, 0.1, 0.1], 0x5f422c).bar([p[0] * 0.8, p[1] * 0.8, z - 0.03], [p[0] + d[0] * L, p[1] + d[1] * L, z + d[2] * L], q, b.lo ? 5 : 9);
    }
  }, 34, 0.12);
  anchor(g, 'chain_0', [0, r * 0.4, len / 2 - 0.35]);
  anchor(g, 'chain_1', [0, r * 0.4, -len / 2 + 0.35]);
  return g;
}

/* ------------------------------ troca de pneu ------------------------------ */
/** macaco garrafa: lift em metros (0..0.26); alavanca em lever.rotation.x (−0.5..0.4) */
export function buildJack(): { root: THREE.Group; lever: THREE.Object3D; top: THREE.Object3D; pose: (lift: number) => void } {
  const root = part((b) => {
    b.use(S.paint, HOOK);
    b.plan(rpoly([[-0.1, -0.11], [0.1, -0.11], [0.1, 0.11], [-0.1, 0.11]], 0.025, 3), 0.025, 0, 0.0125, 0, 0.005);
    b.lathe([[0.062, 0.02], [0.062, 0.17], [0.054, 0.19], [0.054, 0.215], [0.034, 0.22]], 'y', 0, 0, 0, 22);
    b.cyl(0.026, 0.12, 'y', 0, 0.085, 0.085, 14, 0.006).box(0.05, 0.05, 0.06, 0, 0.055, 0.055, 0.01);
    b.fine(() => b.use(S.steel, K.steel).cyl(0.009, 0.05, 'x', 0.055, 0.05, 0.06, 8, 0.002));
    b.decal('hazard', 0.09, 0.03, 0, 0.12, -0.0635, Math.PI);
  }, 10, 0.02);
  const mid = part((b) => b.use(S.chrome, K.chrome).cyl(0.032, 0.17, 'y', 0, -0.085, 0, 16, 0.002), 10, 0.02);
  const head = part((b) => b.use(S.chrome, K.chrome).cyl(0.022, 0.18, 'y', 0, -0.09, 0, 14, 0.002).use(S.iron, 0x5b5f63).lathe([[0, 0], [0.024, 0], [0.036, 0.012], [0.036, 0.024], [0.028, 0.026], [0, 0.022]], 'y', 0, 0, 0, 16), 10, 0.02);
  const lever = part((b) => b.use(S.steel, 0x8d9297).bar([0, 0, 0], [0, 0.08, 0.55], 0.0115, 10).use(S.rubber, 0x1b1c1e).bar([0, 0.062, 0.43], [0, 0.082, 0.565], 0.017, 10).use(S.iron, 0x3a3d41).box(0.04, 0.05, 0.05, 0, 0, 0, 0.008), 10, 0.02);
  lever.position.set(0, 0.155, 0.085);
  root.add(mid, head, lever);
  anchor(head, 'jack_top', [0, 0.026, 0]);
  const pose = (l: number) => {
    const k = Math.max(0, Math.min(0.26, l));
    mid.position.y = 0.221 + k * 0.5;
    head.position.y = 0.222 + k;
  };
  pose(0);
  return { root, lever, top: head, pose };
}
/** chave de roda em cruz: origem no soquete que entra na porca (eixo x, cabo sai para +x); gira em x */
export function buildWrench(): THREE.Group {
  return part((b) => {
    b.use(S.chrome, 0xc6cbd0);
    b.cyl(0.02, 0.05, 'x', 0.025, 0, 0, 12, 0.003).bar([0.03, 0, 0], [0.24, 0, 0], 0.0105, 10);
    for (const [y, z] of [[1, 0], [0, 1]]) b.bar([0.19, -y * 0.2, -z * 0.2], [0.19, y * 0.2, z * 0.2], 0.0105, 10);
    b.cyl(0.019, 0.045, 'y', 0.19, 0.2, 0, 12, 0.003).cyl(0.017, 0.045, 'y', 0.19, -0.2, 0, 12, 0.003).cyl(0.0205, 0.045, 'z', 0.19, 0, 0.2, 12, 0.003).cyl(0.018, 0.045, 'z', 0.19, 0, -0.2, 12, 0.003).ball(0.021, 0.19, 0, 0, 10);
  }, 9, 0.015);
}
/** calço de roda, encosta em +z */
export function buildChock(): THREE.Group {
  return part((b) => {
    b.use(S.rubber, 0xe8a51a).plate(rpoly([[-0.16, 0], [0.12, 0], [0.12, 0.05, 0.02], [0.0, 0.17, 0.03], [-0.04, 0.17, 0.02]], 0.012, 3), 0.17, 0, 0, 0, 0.012);
    b.decal('hazard', 0.16, 0.05, 0.0855, 0.045, 0, Math.PI / 2);
    b.use(S.steel, K.steel).tube([[-0.05, 0.16, -0.05], [-0.05, 0.21, -0.05], [0.05, 0.21, -0.05], [0.05, 0.16, -0.05]], 0.007, 6, 3);
  }, 12, 0.02);
}

/* ------------------------------ cabo e corrente ------------------------------ */
const _t = new THREE.Vector3();
const _u = new THREE.Vector3();
const _v = new THREE.Vector3();
/** cabo de aço por pontos (a física dá os pontos); uma malha, sem alocar por quadro */
export class Rope extends THREE.Mesh {
  constructor(readonly n: number, private r = 0.013, private seg = 6, color = 0x7d8388) {
    const g = new THREE.BufferGeometry();
    const k = n * seg;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(k * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(k * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const ix: number[] = [];
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) {
      const a = i * seg + j;
      const c = i * seg + ((j + 1) % seg);
      ix.push(a, a + seg, c, c, a + seg, c + seg);
    }
    g.setIndex(ix);
    super(g, new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.55 }));
    this.frustumCulled = false;
    this.castShadow = true;
  }
  /** pontos no referencial do pai; menos que n = os que sobram repetem o último */
  lay(p: readonly THREE.Vector3[]): void {
    const P = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    const N = this.geometry.getAttribute('normal') as THREE.BufferAttribute;
    const last = p.length - 1;
    for (let i = 0; i < this.n; i++) {
      const c = p[Math.min(i, last)];
      _t.subVectors(p[Math.min(i + 1, last)], p[Math.max(0, Math.min(i, last) - 1)]);
      if (_t.lengthSq() < 1e-12) _t.set(0, 1, 0);
      _t.normalize();
      _u.set(Math.abs(_t.y) > 0.9 ? 1 : 0, Math.abs(_t.y) > 0.9 ? 0 : 1, 0).cross(_t).normalize();
      _v.crossVectors(_t, _u);
      for (let j = 0; j < this.seg; j++) {
        const a = (j / this.seg) * Math.PI * 2;
        const x = _u.x * Math.cos(a) + _v.x * Math.sin(a);
        const y = _u.y * Math.cos(a) + _v.y * Math.sin(a);
        const z = _u.z * Math.cos(a) + _v.z * Math.sin(a);
        P.setXYZ(i * this.seg + j, c.x + x * this.r, c.y + y * this.r, c.z + z * this.r);
        N.setXYZ(i * this.seg + j, x, y, z);
      }
    }
    P.needsUpdate = N.needsUpdate = true;
  }
}
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _k = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _roll = new THREE.Quaternion();
const Y = new THREE.Vector3(0, 1, 0);
/** corrente de elos por uma linha de pontos (instâncias: um desenho só) */
export class Chain extends THREE.InstancedMesh {
  constructor(max: number, readonly k = 1, color = 0xa9aeb2) {
    super(geom((b) => {
      const p: P3[] = [];
      const n = b.lo ? 8 : 16;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        p.push([Math.cos(a) * 0.018, Math.sin(a) * 0.018 + Math.sign(Math.sin(a)) * 0.014, 0]);
      }
      b.use([0.4, 0.85, 0.15, 0.1], color).tube(p, 0.0068, b.lo ? 4 : 6, 1, false);
    }, 0, 0.005), solidMat(), max);
    this.frustumCulled = false;
    this.castShadow = true;
    this.count = 0;
  }
  lay(p: readonly THREE.Vector3[]): void {
    const step = 0.05 * this.k;
    const max = this.instanceMatrix.count;
    let i = 0;
    let s = step / 2;
    for (let q = 0; q < p.length - 1 && i < max; q++) {
      _dir.subVectors(p[q + 1], p[q]);
      const L = _dir.length();
      if (L < 1e-6) continue;
      _dir.multiplyScalar(1 / L);
      _q.setFromUnitVectors(Y, _dir);
      for (; s < L && i < max; s += step, i++) {
        _roll.setFromAxisAngle(Y, i % 2 ? Math.PI / 2 : 0);
        _m.compose(_t.copy(p[q]).addScaledVector(_dir, s), _roll.premultiply(_q), _k.setScalar(this.k));
        this.setMatrixAt(i, _m);
      }
      s -= L;
    }
    this.count = i;
    this.instanceMatrix.needsUpdate = true;
  }
}
/** cinta de içar: fita reta de A a B (unidade em y; usar aim + escala y) */
export function buildSling(color = 0xf07a1c): THREE.Group {
  return part((b) => {
    b.use([0.9, 0, 0, 0.05], color).box(0.055, 1, 0.007, 0, 0.5, 0, 0.002);
    b.fine(() => b.use([0.9, 0, 0, 0], 0x2a2c30).box(0.006, 1, 0.0085, 0.012, 0.5, 0, 0).box(0.006, 1, 0.0085, -0.012, 0.5, 0, 0));
  }, 16, 0.02);
}
/** estica a cinta (ou qualquer peça de 1 m em y) entre dois pontos do pai */
export function stretch(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3): void {
  aim(o, a.x, a.y, a.z, b.x, b.y, b.z);
  o.scale.y = Math.max(0.01, a.distanceTo(b));
}
