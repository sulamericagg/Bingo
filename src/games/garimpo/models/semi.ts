/* ============================================================
 *  GARIMPO — CAVALO MECÂNICO 6×4 de cabine avançada com leito (desenho próprio, Bloop Máquinas)
 *  e o mesmo caminhão com chassi longo (baú e pipa). Origem: centro do tandem no chão, frente em +z;
 *  eixo dianteiro em z 4,3; 5ª roda em z 0,35 (medidas de haul/rig.ts).
 * ============================================================ */
import * as THREE from 'three';
import type { GlassSpec } from '../../../3d/gfx/windshield';
import { newPlate } from '../../../3d/model/decals';
import { wing } from '../../../3d/model/auto';
import { hull } from '../../../3d/model/hull';
import { S } from '../../../3d/model/mats';
import { addHooks } from '../../../3d/model/rig';
import { Cockpit } from './cockpit';
import { clamp, mix, type Mb, part, rpoly, rrect, type P2, type P3 } from '../../../3d/model/mb';
import { K, lamp, seam, seat, tailLamp, wheelMesh } from '../../../3d/model/parts';

export const SEMI = {
  r: 0.52,
  front: 4.3,
  rear: [0.65, -0.65],
  /** olho do motorista e centro do volante */
  eye: [0.56, 2.8, 4.5] as P3,
  steer: [0.56, 2.27, 5.08] as P3,
};
const CREAM = 0xf3ead6;
const CH = 0x1d1f22;

export interface SemiParts {
  root: THREE.Group;
  /** rodas: [objeto, dianteira?] */
  wheels: { o: THREE.Object3D; steer: boolean }[];
  cockpit: Cockpit;
  /** palhetas dos limpadores, cada uma no seu pivô */
  wipers?: THREE.Object3D[];
  /** vidro da frente (chuva, embaçado) */
  screen?: GlassSpec;
}
/** vidro da frente do cavalo, um dedo para fora da chapa */
export const SCREEN: GlassSpec = {
  hw: 1.12,
  y0: 2.24,
  y1: 3.25,
  z: (x, y) => 5.935 - (y - 2.2) * 0.213 - 0.2 * Math.min(1, Math.abs(x) / 1.245) ** 3 + 0.02,
  arms: [
    { x: 0.98, y: 2.2, r0: 0.16, r1: 0.93, a0: 0.1, a1: 1.62 },
    { x: 0.02, y: 2.2, r0: 0.16, r1: 0.93, a0: 0.1, a1: 1.62 },
  ],
};

export function deck(b: Mb, x: number, y: number, z: number, w: number, d: number): void {
  b.use([0.4, 0.8, 0.12, 0.2], 0xa4a8ac).box(w, 0.03, d, x, y, z, 0.006);
  b.fine(() => {
    const nx = Math.max(2, Math.round(w / 0.085));
    const nz = Math.max(2, Math.round(d / 0.085));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) b.box(0.05, 0.005, 0.012, x - w / 2 + ((i + 0.5) * w) / nx, y + 0.017, z - d / 2 + ((j + 0.5) * d) / nz, 0, 0, (i + j) % 2 ? 0.78 : -0.78);
  });
}

export function chassis(b: Mb, long: boolean): void {
  const back = long ? -2.75 : -1.35;
  const L = 5.5 - back;
  const zc = (5.5 + back) / 2;
  b.mud = { y0: 0.2, y1: 1.15, k: 0.6 };
  b.use(S.paintMatte, CH);
  b.both(() => {
    b.box(0.03, 0.3, L, 0.43, 0.93, zc, 0.006).box(0.11, 0.025, L, 0.38, 1.07, zc, 0.006).box(0.11, 0.025, L, 0.38, 0.785, zc, 0.006);
    // ponta em cunha (rampa da 5ª roda)
    if (!long) b.box(0.13, 0.03, 0.55, 0.38, 0.98, back - 0.2, 0.006, -0.35);
  });
  for (let z = back + 0.1; z < 5.4; z += 0.95) b.box(0.84, 0.2, 0.1, 0, 0.93, z, 0.012);
  // eixos, diferenciais, bolsas de ar, cardã
  for (const z of [SEMI.front, ...SEMI.rear]) {
    const f = z > 2;
    b.use(S.iron, 0x3a3d41).cyl(f ? 0.06 : 0.1, 1.5, 'x', 0, 0.52, z, 14, 0.01);
    if (!f) b.ball(0.24, 0, 0.53, z, 16).cyl(0.12, 0.3, 'z', 0, 0.55, z + 0.28, 14, 0.02);
    b.both(() => {
      b.use(S.rubber, 0x17181a);
      const ay = f ? 0.62 : 0.6;
      b.lathe([[0.02, 0], [0.12, 0.01], [0.15, 0.05], [0.12, 0.1], [0.15, 0.15], [0.12, 0.2], [0.02, 0.21]], 'y', 0.52, ay, z + (f ? 0.3 : 0.32), 16);
      b.use(S.iron, 0x4a4d52).bar([0.52, 0.42, z - 0.35], [0.5, 0.8, z - 0.12], 0.03, 8);
      b.fine(() => b.use(S.paint, 0x2a63b8).bar([0.6, 0.45, z + 0.12], [0.52, 1.0, z + 0.05], 0.034, 10));
    });
  }
  b.use(S.iron, 0x55585c).bar([0, 0.6, 1.0], [0, 0.85, 3.2], 0.05, 12);
  b.use(S.iron, 0x4a4d50).box(0.7, 0.6, 1.5, 0, 0.95, 4.35, 0.06);
  // tanque de alumínio (motorista) e caixa de ferramentas + tanque de ar (direita)
  b.use([0.22, 0.95, 0, 0.05], 0xccd0d4);
  const tk: P2[] = rrect(0, 0, 0.62, 0.62, 0.2, b.lo ? 2 : 6);
  const z0 = 1.42;
  const z1 = 3.1;
  b.loft([[z0, 0.94], [z0 + 0.03, 1], [z1 - 0.03, 1], [z1, 0.94]].map(([z, k]) => tk.map(([x, y]) => [0.89 + x * k, 0.74 + y * k, z] as P3)), 40);
  b.use(S.iron, K.black);
  const st: P2[] = rrect(0, 0, 0.65, 0.65, 0.21, b.lo ? 2 : 6);
  for (const z of [1.7, 2.8]) b.loft([z - 0.035, z + 0.035].map((q) => st.map(([x, y]) => [0.89 + x, 0.74 + y, q] as P3)), 40);
  b.use(S.chrome, K.chrome).cyl(0.07, 0.05, 'y', 0.95, 1.07, 1.98, 18, 0.01);
  deck(b, 0.95, 1.075, 2.55, 0.4, 0.72);
  b.use([0.34, 0.85, 0.1, 0.1], 0xb9bdc1).box(0.6, 0.6, 0.8, -0.89, 0.76, 2.68, 0.03);
  b.use(S.iron, K.black).box(0.02, 0.05, 0.2, -1.195, 0.86, 2.68, 0.006);
  b.fine(() => b.use(S.rubber, 0x111214).box(0.006, 0.52, 0.72, -1.1905, 0.76, 2.68, 0).use([0.34, 0.85, 0.1, 0.1], 0xb9bdc1).box(0.012, 0.5, 0.7, -1.19, 0.76, 2.68, 0.01));
  b.use(S.paintMatte, K.char).cyl(0.14, 0.7, 'z', -0.78, 0.86, 1.78, 18, 0.05).cyl(0.14, 0.7, 'z', -1.04, 0.62, 1.78, 18, 0.05);
  // para-lamas traseiros em três arcos e lameiras
  b.both(() => {
    b.use(S.plastic, 0x26282b);
    const prof: P2[] = [[0.68, 0], [0.95, 0.006], [1.19, 0], [1.235, -0.014], [1.245, -0.05]];
    wing(b, [[1.36, 0.6], [1.3, 0.86], [1.06, 1.08], [0.65, 1.135], [0, 1.14], [-0.65, 1.135], [-1.06, 1.08], [-1.3, 0.86], [-1.36, 0.6]], prof, { sub: 3, two: 0.012 });
    b.use(S.paintMatte, CH).box(0.32, 0.04, 0.05, 0.56, 1.06, 0.65, 0.008).box(0.32, 0.04, 0.05, 0.56, 1.06, -0.65, 0.008);
    b.use(S.rubber, 0x17181a).box(0.52, 0.5, 0.016, 0.96, 0.42, -1.4, 0.005, 0.04);
    b.decal('gearW', 0.24, 0.24, 0.96, 0.42, -1.414, Math.PI, 0.04);
  });
  if (!long) {
    // 5ª roda: prato com boca em V, mancais e graxa
    const f: P2[] = rpoly([[-0.52, 0.18, 0.2], [-0.46, 0.55, 0.3], [0.46, 0.55, 0.3], [0.52, 0.18, 0.2], [0.42, -0.5, 0.06], [0.2, -0.56, 0.03], [0.06, -0.02, 0.05], [-0.06, -0.02, 0.05], [-0.2, -0.56, 0.03], [-0.42, -0.5, 0.06]], 0.05, b.lo ? 1 : 4);
    b.use([0.38, 0.85, 0.2, 0.3], 0x53565a).plan(f.map(([x, z]) => [x, z] as P2), 0.06, 0, 1.25, 0.35, 0.012);
    b.use(S.iron, CH);
    b.both(() => b.plate([[0.05, 1.07], [0.65, 1.07], [0.45, 1.24], [0.25, 1.24]], 0.06, 0.46, 0, 0, 0.01));
    b.fine(() => b.use([0.25, 0.1, 0, 0], 0x1a1613).cyl(0.2, 0.012, 'y', 0, 1.284, 0.42, 20, 0.004));
    // passarela e mangueiras espirais (ar e luz)
    deck(b, 0, 1.1, 2.0, 0.8, 1.3);
    b.fine(() => {
      for (const [x, c] of [[-0.24, 0xc8281e], [0, 0x1a1b1d], [0.24, 0x2458b0]] as [number, number][]) {
        const p: P3[] = [];
        for (let i = 0; i <= 90; i++) {
          const q = i / 90;
          const a = q * Math.PI * 2 * 9;
          p.push([x + Math.cos(a) * 0.05, 2.05 - Math.sin(q * Math.PI) * 0.35 + Math.sin(a) * 0.05, 3.25 - q * 0.95]);
        }
        b.use(S.plastic, c).tube(p, 0.011, 5, 1);
        b.use(S.iron, c).box(0.05, 0.07, 0.05, x, 2.05, 3.29, 0.01);
      }
      b.use(S.iron, 0x3a3d41).bar([-0.35, 2.05, 2.3], [0.35, 2.05, 2.3], 0.014, 8);
    });
  }
  // traseira: lanternas e placa
  const zb = back - (long ? 0.05 : 0.06);
  b.use(S.paintMatte, CH).box(long ? 2.3 : 0.86, 0.2, 0.07, 0, 0.9, zb, 0.012);
  b.both(() => {
    const x = long ? 0.95 : 0.3;
    tailLamp(b, x, 0.9, zb - 0.055, 0.15, 0.12, K.red);
    if (long) tailLamp(b, x - 0.2, 0.9, zb - 0.055, 0.12, 0.12, K.amber, 0.25);
  });
  b.decal('plate', 0.4, 0.15, 0, 0.9, zb - 0.0385, Math.PI);
  if (long) {
    // para-choque baixo de aço
    b.use(S.paint, CREAM).box(2.3, 0.13, 0.08, 0, 0.5, zb, 0.02);
    b.both(() => {
      b.use(S.paintMatte, CH).bar([0.6, 0.52, zb + 0.02], [0.5, 0.85, zb + 0.1], 0.03, 8);
      b.decal('reflect', 1.0, 0.085, 0.58, 0.5, zb - 0.0415, Math.PI);
    });
  }
}

/* ------------------------------ cabine ------------------------------ */
const HW = 1.245;
/** frente em arco, teto abaulado, vidros laterais levemente inclinados */
const curve = (v: THREE.Vector3) => {
  const k = Math.min(1, Math.abs(v.x) / HW);
  const y = v.y;
  if (v.z > 4.9) v.z -= 0.2 * k ** 3 * clamp((v.z - 4.9) / 0.6, 0, 1);
  if (y > 3.6) v.y -= 0.1 * k * k * clamp((y - 3.6) / 0.4, 0, 1);
  if (y > 2.3) v.x *= 1 - 0.028 * (y - 2.3) ** 1.3;
};
/** meia-lua da frente (z em função de x) para grade e para-choque */
const bow = (x: number, z: number) => z - 0.2 * Math.min(1, Math.abs(x) / HW) ** 3;

export type Grille = 'laminas' | 'colmeia' | 'barras';
/** grade com barra e emblema */
export function grille(b: Mb, color: number, kind: Grille): void {
  // grade: moldura preta com lâminas, barra cromada com emblema
  const gr = (y0: number, y1: number, w: number, z: number, c: number, sf: typeof S.plastic | typeof S.chrome, th = 0.03) => {
    b.use(sf, c);
    b.surf((u, v) => [(v * 2 - 1) * w, mix(y1, y0, u), bow((v * 2 - 1) * w, z)], 1, b.lo ? 6 : 16, { two: th, crease: 40 });
  };
  if (kind === 'laminas') gr(1.2, 2.02, 0.92, 5.985, 0x111315, S.plastic);
  else {
    gr(1.2, 2.02, 0.92, 5.975, 0x08090a, S.plastic);
    // moldura cromada
    for (const y of [1.2, 2.02]) gr(y - 0.018, y + 0.018, 0.94, 6.012, K.chrome, S.chrome, 0.035);
    for (const x of [-0.925, 0.925]) b.use(S.chrome, K.chrome).box(0.036, 0.85, 0.045, x, 1.61, bow(x, 6.0), 0.01);
  }
  if (kind === 'colmeia') {
    // malha hexagonal em pé
    const q = 0.052;
    b.use(S.chrome, 0xc9ced2);
    if (!b.far) for (let j = 0; j < 9; j++) for (let i = -11; i <= 11; i++) {
      const x = (i + (j % 2) * 0.5) * q * 1.5;
      const y = 1.25 + j * q * 1.72;
      if (Math.abs(x) > 0.87 || (Math.abs(y - 1.625) < 0.13 && Math.abs(x) < 0.17)) continue;
      const p: P3[] = Array.from({ length: 7 }, (_, k) => [x + Math.cos((k / 6) * 6.2832) * q * 0.88, y + Math.sin((k / 6) * 6.2832) * q * 0.95, bow(x, 5.995)] as P3);
      for (let k = 0; k < (b.lo ? 3 : 6); k++) b.bar(p[k], p[k + 1], 0.0062, 6);
    }
  } else if (kind === 'barras') for (let i = -12; i <= 12; i++) {
    const x = i * 0.071;
    b.use(S.chrome, K.chrome).box(0.03, 0.79, 0.03, x, 1.61, bow(x, 6.0), 0.012);
  }
  const nb = b.lo ? 3 : 6;
  if (kind === 'laminas') for (let i = 0; i < nb; i++) {
    const y = 1.27 + ((i + 0.5) / nb) * 0.68;
    gr(y - 0.028, y + 0.028, 0.87, 6.008, 0x3a3e43, S.plastic, 0.02);
  }
  if (kind !== 'colmeia') gr(1.585, 1.665, 0.9, 6.02, K.chrome, S.chrome, 0.02);
  b.use(S.paint, color).cyl(0.13, 0.03, 'z', 0, 1.625, 6.03, 26, 0.008);
  b.use(S.chrome, K.chrome).lathe([[0.13, 0], [0.145, 0], [0.145, 0.024], [0.13, 0.03]], 'z', 0, 1.625, 6.025, 26);
  b.decal('gearW', 0.21, 0.21, 0, 1.625, 6.0465);
  b.decal('logoWideW', 0.96, 0.16, 0, 2.115, 5.985);
}

/** casca da cabine com portas, emendas e vidro; os acessórios vêm de fora (src/3d/vehicle/kit) */
export function shell(b: Mb, color: number, bare = false): void {
  b.mud = { y0: 0.5, y1: 1.5, k: 0.4 };
  b.warp = curve;
  const sill = 2.24;
  const door: P2[] = rpoly([[4.42, sill + 0.06, 0.06], [5.2, sill + 0.02, 0.1], [5.7, sill - 0.02, 0.08], [5.6, 3.2, 0.1], [4.42, 3.22, 0.08]], 0.08, b.lo ? 2 : 5);
  hull(b, {
    sil: rpoly([[3.42, 1.16, 0.08], [5.92, 1.16, 0.06], [5.965, 1.7, 0.5], [5.93, 2.2, 0.12], [5.7, 3.28, 0.2], [5.2, 3.95, 0.35], [4.2, 4.18, 0.5], [3.42, 4.1, 0.16]], 0.1, b.lo ? 3 : 7),
    hw: HW,
    r: 0.15,
    t: 0.06,
    color,
    inner: bare ? 0x34312f : 0x8b7f70,
    ...(bare && { innerSurf: [0.85, 0, 0, 0] as const }),
    cz: 4.4,
    left: [door],
    right: [door],
    open: [{ by: 'y', a: 2.24, b: 3.26, side: 'f', hx: 1.13 }],
  });
  b.fine(() => {
    // emenda da porta e bagageiro do leito
    seam(b, HW + 0.002, 1, rpoly([[4.3, 1.36, 0.06], [5.62, 1.36, 0.1], [5.68, 2.1, 0.2], [5.6, 3.28, 0.12], [4.3, 3.34, 0.08]], 0.08, 5), 0.015);
    seam(b, HW + 0.002, -1, rpoly([[4.3, 1.36, 0.06], [5.62, 1.36, 0.1], [5.68, 2.1, 0.2], [5.6, 3.28, 0.12], [4.3, 3.34, 0.08]], 0.08, 5), 0.015);
    for (const s of [1, -1]) seam(b, HW + 0.002, s, rpoly([[3.56, 1.3], [4.18, 1.3], [4.18, 1.82], [3.56, 1.82]], 0.05, 4), 0.012);
    b.use(S.rubber, K.black);
    for (const s of [1, -1]) b.bar([s * (HW - 0.002), sill + 0.04, 5.2], [s * (HW - 0.002), 3.2, 5.15], 0.014, 6);
  });
  // faixas pintadas (acompanham a chapa)
  if (!bare) for (const s of [1, -1])
    for (const [y, h, c] of [[1.98, 0.13, CREAM], [1.86, 0.045, 0xf2a51e]] as [number, number, number][]) {
      b.use([0.3, 0, 0.06, 0], c);
      b.surf((u, v) => [s * (HW + 0.0035), y - h / 2 + v * h + u * u * 0.1, mix(3.48, 5.62, u)], 10, 1, { flip: s > 0 });
    }
  b.warp = null;
  if (!bare) b.decals2('logoW', 0.66, 0.33, HW + 0.004, 2.75, 3.86);
}
/** farol embutido no para-choque (lado +x) */
export function headlamp(b: Mb): void {
  // farol: alojamento preto, dois canhões e filete de luz
  b.at(0.86, 0.88, bow(0.86, 6.055), () => {
    b.use(S.plastic, 0x101214).box(0.46, 0.26, 0.07, 0, 0, -0.01, 0.04);
    lamp(b, -0.1, 0.0, 0.03, 0.088);
    lamp(b, 0.11, 0.0, 0.02, 0.07);
    b.light(0xf2f8ff, 0.6).box(0.4, 0.018, 0.014, 0, 0.11, 0.027, 0.004);
    b.glass(0xe8f4ff, 0.12).box(0.44, 0.24, 0.01, 0, 0, 0.04, 0.004);
  }, 0, 0.3);
}
/** para-lama dianteiro, degraus e alças (lado +x) */
export function access(b: Mb): void {
  // para-lama dianteiro e degraus de acesso atrás da roda
  b.use(S.plastic, 0x1f2124);
  wing(b, [[4.98, 0.6], [4.93, 0.88], [4.7, 1.1], [4.3, 1.17], [3.9, 1.1], [3.68, 0.88], [3.62, 0.55]], [[0.66, 0.0], [1.0, 0.005], [1.2, 0], [1.245, -0.016], [1.25, -0.06]], { sub: 4, two: 0.014 });
  b.use(S.plastic, 0x1f2124).box(0.3, 0.72, 0.26, 1.09, 0.84, 3.46, 0.04);
  deck(b, 1.12, 0.62, 3.44, 0.3, 0.3);
  deck(b, 1.12, 0.92, 3.44, 0.3, 0.3);
  b.use(S.chrome, K.chrome).tube([[1.25, 1.4, 4.24], [1.31, 1.44, 4.24], [1.31, 2.5, 4.24], [1.235, 2.54, 4.24]], 0.017, 8, 4);
  b.use(S.chrome, K.chrome).box(0.03, 0.04, 0.2, 1.262, 2.08, 4.5, 0.012);
}
/** bare = só a lataria (interior e enfeites são de quem monta) */
export function cab(b: Mb, color: number, bare = false): void {
  shell(b, color, bare);
  // defletor de teto varrido
  b.use(S.paint, color);
  const nu = b.lo ? 5 : 12;
  const nv = b.lo ? 5 : 14;
  b.surf(
    (u, v) => {
      const s = v * 2 - 1;
      const w = 1.0 - 0.06 * u;
      const e = 1 - Math.abs(s) ** 6;
      return [s * w, 3.9 + (0.0 + 0.52 * Math.pow(Math.sin(Math.min(1, u * 1.02) * Math.PI * 0.5), 1.3)) * Math.max(0.0, e) - 0.1 * s * s, mix(4.98, 3.5, u)];
    },
    nu,
    nv,
    { two: 0.02, crease: 40, flip: false },
  );
  
  if (!bare) grille(b, color, 'laminas');
  // para-choque inteiriço que abraça a frente, com faróis embutidos
  const bp = (y0: number, y1: number, d: number, c: number, sf: typeof S.paint | typeof S.plastic) => {
    b.use(sf, c);
    const n = b.lo ? 10 : 26;
    b.surf(
      (u, v) => {
        const s = v * 2 - 1;
        const a = Math.abs(s);
        // frente até x = 1.12; depois dobra para trás
        const k = clamp((a - 0.72) / 0.28, 0, 1);
        const x = a < 0.72 ? (a / 0.72) * 1.05 : 1.05 + 0.2 * Math.sin((k * Math.PI) / 2);
        const z = a < 0.72 ? bow(x, 6.0) : bow(1.05, 6.0) - 0.62 * k * k;
        return [Math.sign(s) * x, mix(y1, y0, u), z + d * Math.sin(u * Math.PI)];
      },
      b.lo ? 2 : 5,
      n,
      { two: 0.03, crease: 45 },
    );
  };
  bp(0.5, 1.16, 0.05, color, S.paint);
  bp(0.42, 0.5, 0.0, 0x17191b, S.plastic);
  b.use(S.plastic, 0x0f1012).box(0.9, 0.2, 0.03, 0, 0.72, 6.045, 0.02);
  b.decal('plate', 0.42, 0.155, 0, 0.96, 6.053);
  b.both(() => {
    headlamp(b);
    b.light(K.amber, 0.3).box(0.03, 0.16, 0.12, 1.245, 0.9, 5.5, 0.012);
    lamp(b, 0.72, 0.6, bow(0.72, 6.045), 0.055);
    access(b);
    // espelhos: haste, carcaça dupla
    b.use(S.plastic, 0x151719).tube([[1.2, 3.22, 5.5], [1.42, 3.26, 5.72], [1.46, 3.2, 5.76]], 0.024, 7, 4).tube([[1.22, 2.3, 5.56], [1.42, 2.34, 5.72], [1.46, 2.4, 5.76]], 0.02, 7, 4);
    b.box(0.26, 0.6, 0.11, 1.47, 2.88, 5.78, 0.05).box(0.25, 0.2, 0.1, 1.47, 2.43, 5.78, 0.045);
    b.use([0.05, 1, 0, 0], 0xbfd4e2).box(0.22, 0.54, 0.006, 1.47, 2.88, 5.722, 0).box(0.21, 0.16, 0.006, 1.47, 2.43, 5.727, 0);
    // chaminés
    b.use(S.chrome, 0xd0d3d6).cyl(0.095, 1.5, 'y', 1.0, 2.35, 3.22, 22, 0.02).tube([[1.0, 3.1, 3.22], [1.0, 3.8, 3.22], [1.0, 4.1, 3.2], [1.0, 4.28, 3.08]], 0.055, 14, 5, false);
    b.use(S.iron, 0x33363a).cyl(0.06, 0.6, 'y', 1.0, 1.32, 3.22, 12, 0);
    // extensor de cabine (aba lateral)
    b.use(S.paint, color).box(0.03, 2.3, 0.34, 1.215, 2.42, 3.27, 0.012);
  });
  // pala do para-brisa e luzes de teto
  b.use(S.plastic, 0x16181a);
  b.surf((u, v) => [(v * 2 - 1) * 1.1, 3.42 - u * 0.09, bow((v * 2 - 1) * 1.1, 5.66) + u * 0.27], 3, b.lo ? 6 : 14, { two: 0.018, crease: 50 });
  for (let i = 0; i < 5; i++) {
    const x = -0.8 + i * 0.4;
    b.light(K.amber, 0.4).box(0.13, 0.05, 0.05, x, 3.5, bow(x, 5.565), 0.016, -0.7);
  }
  b.fine(() => {
    // cortininha e pingentes no alto do para-brisa
    b.use(S.leather, 0x8a1f18);
    if (!bare) for (let i = 0; i < 13; i++) b.box(0.12, 0.09 + (i % 2) * 0.02, 0.012, -0.84 + i * 0.14, 3.19 - (i % 2) * 0.01, bow(-0.84 + i * 0.14, 5.62), 0.004, 0.2);
    // buzinas
    b.use(S.chrome, K.chrome);
    for (const x of [0.5, -0.5]) b.lathe([[0, -0.4], [0.024, -0.4], [0.026, 0.1], [0.04, 0.2], [0.08, 0.28], [0.085, 0.29], [0.035, 0.18], [0, 0.16]], 'z', x, 4.12, 5.1, 14);
  });
}

export function inside(b: Mb): void {
  if (b.far) return;
  // piso, túnel, painel em L com telas, console, cama do leito
  b.use(S.rubber, 0x26282b).box(2.3, 0.05, 2.3, 0, 1.3, 4.62, 0.01);
  b.use(S.plastic, 0x35322f).box(0.62, 0.42, 1.5, 0, 1.52, 4.9, 0.08);
  b.use([0.6, 0, 0, 0.05], 0x2b2a2b);
  b.loft([[-1.15, 0], [1.15, 0]].map(([x]) => [[x, 1.35, 5.72], [x, 2.12, 5.72], [x, 2.2, 5.5], [x, 2.16, 5.3], [x, 1.9, 5.24], [x, 1.7, 5.4], [x, 1.35, 5.45]] as P3[]), 30);
  // painel curvo com madeira, mostradores e saídas de ar
  b.use([0.35, 0, 0.02, 0], 0x7a4722).box(2.24, 0.07, 0.03, 0, 1.955, 5.247, 0.01, 0.22);
  b.use(S.plastic, 0x17181a).loft([[0.25, 2.33], [0.32, 2.41], [0.8, 2.41], [0.87, 2.33]].map(([x, y]) => [[x, 2.08, 5.3], [x, y, 5.36], [x, y - 0.02, 5.58], [x, 2.1, 5.6]] as P3[]), 30);
  b.use(S.plastic, 0x101214).box(0.36, 0.27, 0.05, 0.04, 2.3, 5.26, 0.02, 0.05, -0.32);
  b.fine(() => {
    b.use(S.plastic, 0x0f1012);
    for (const x of [1.02, -0.32, -1.0]) {
      b.box(0.2, 0.1, 0.03, x, 2.06, 5.262, 0.012);
      b.use(S.plastic, 0x3b3e43);
      for (let i = 0; i < 3; i++) b.box(0.17, 0.008, 0.012, x, 2.032 + i * 0.028, 5.243, 0);
      b.use(S.plastic, 0x0f1012);
    }
    // botões coloridos do freio e chaves
    b.use(S.plastic, 0xc8281e).box(0.05, 0.05, 0.04, 0.24, 1.9, 5.225, 0.012);
    b.use(S.plastic, 0xf0b21c).box(0.05, 0.05, 0.04, 0.32, 1.9, 5.225, 0.012);
    for (let i = 0; i < 6; i++) b.use(S.plastic, i % 2 ? 0x2e3136 : 0x17181a).box(0.045, 0.03, 0.02, -0.22 - i * 0.055, 1.96, 5.225, 0.004);
    // porta-treco: caneca e bichinho
    b.use(S.paint, 0x2f8ae0).cyl(0.035, 0.09, 'y', -0.12, 1.77, 4.98, 14, 0.006);
    b.use(S.leather, 0xe8a62a).ball(0.05, -0.6, 2.25, 5.44, 12, 1, 1.05, 0.9).ball(0.035, -0.6, 2.32, 5.42, 10);
  });
  // coluna do volante, pedais, câmbio
  b.use(S.plastic, 0x17181a).bar([0.56, 1.6, 5.42], [0.56, 2.29, 5.14], 0.045, 10);
  b.fine(() => {
    b.use(S.steel, K.steel);
    for (const x of [0.4, 0.58, 0.74]) b.box(0.07, 0.13, 0.015, x, 1.5, 5.32, 0.004, -0.6);
  });
  seat(b, 0.56, 1.32, 4.5, { color: 0x6a3f26, w: 0.56, base: 0.44, arms: false });
  seat(b, -0.56, 1.32, 4.5, { color: 0x6a3f26, w: 0.56, base: 0.44, arms: false });
  // leito: colchão, travesseiro, colcha
  b.use(S.plastic, 0x55504a).box(2.24, 0.5, 0.72, 0, 1.6, 3.86, 0.03);
  b.use(S.leather, 0x9a2f24).box(2.2, 0.16, 0.7, 0, 1.92, 3.87, 0.06);
  b.use(S.leather, 0xf2ead8).box(0.5, 0.13, 0.52, 0.8, 2.04, 3.86, 0.06);
  // alças nas colunas
  b.both(() => b.use(S.rubber, 0x1c1d1f).tube([[1.12, 2.5, 5.48], [1.07, 2.53, 5.44], [1.05, 2.95, 5.32], [1.09, 2.99, 5.33]], 0.015, 8, 3));
  // forro e porta-luvas de teto
  b.use(S.plastic, 0x57514b).box(2.0, 0.2, 0.34, 0, 3.46, 5.12, 0.06);
}

function rolling(root: THREE.Group): SemiParts['wheels'] {
  const wheels: SemiParts['wheels'] = [];
  const rim = 0xcfd3d6;
  for (const s of [1, -1]) {
    const f = wheelMesh(SEMI.r, 0.33, rim, 'road');
    f.position.set(s * 1.05, SEMI.r, SEMI.front);
    wheels.push({ o: f, steer: true });
    for (const z of SEMI.rear) {
      const w = wheelMesh(SEMI.r, 0.52, rim, 'roadDual');
      w.position.set(s * 0.95, SEMI.r, z);
      wheels.push({ o: w, steer: false });
    }
  }
  for (const w of wheels) root.add(w.o);
  return wheels;
}

/** cavalo (long = false) ou caminhão de chassi longo para baú/pipa */
export function buildSemi(color = 0xc2261c, long = false): SemiParts {
  newPlate();
  const root = new THREE.Group();
  root.add(part((b) => chassis(b, long), 36), part((b) => cab(b, color), 36), part(inside, 16, 0.3));
  addHooks(root, [[0.42, 0.62, 6.12], [-0.42, 0.62, 6.12]], long ? [[0.34, 0.66, -2.9], [-0.34, 0.66, -2.9]] : [[0.3, 0.78, -1.5]], 1.2);
  const cockpit = new Cockpit(root, {
    eye: SEMI.eye,
    pitch: 0.25,
    yaw: -0.02,
    fov: 66,
    mirror: { at: [1.455, 2.88, 5.7], w: 0.22, h: 0.54, ry: Math.PI + 0.3, from: [1.78, 2.95, 5.6], out: -0.1, fov: 46 },
    wheel: { at: SEMI.steer, r: 0.23, rx: 0.62, turn: 6 },
    lever: { at: [0.2, 1.73, 4.78], h: 0.36, color: 0x101112 },
    dash: { at: [0.56, 2.275, 5.316], w: 0.52, h: 0.2, rx: -0.34 },
    screen: { at: [0.0482, 2.3, 5.2325], w: 0.32, h: 0.23, rx: -0.05, ry: Math.PI - 0.32 },
  });
  const wipers = SCREEN.arms.map((a) => {
    const g = part((b) => {
      if (b.far) return;
      b.use(S.rubber, K.black).cyl(0.026, 0.05, 'z', 0, 0, 0.01, 12, 0.006);
      b.use(S.plastic, 0x141517).bar([0, 0, 0.035], [-a.r0 - 0.25, 0, 0.04], 0.012, 6).bar([-a.r0 - 0.2, 0.012, 0.04], [-(a.r0 + a.r1) / 2, 0, 0.032], 0.008, 6);
      b.use(S.rubber, 0x0c0c0d).box(a.r1 - a.r0, 0.022, 0.02, -(a.r0 + a.r1) / 2, 0, 0.016, 0.004);
    }, 12, 0.02);
    const pivot = new THREE.Group();
    pivot.position.set(a.x, a.y, SCREEN.z(a.x, a.y));
    pivot.rotation.x = -0.21;
    g.rotation.z = -a.a0;
    pivot.add(g);
    root.add(pivot);
    return g;
  });
  return { root, wheels: rolling(root), cockpit, wipers, screen: SCREEN };
}
