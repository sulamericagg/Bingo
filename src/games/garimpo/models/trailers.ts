/* ============================================================
 *  GARIMPO — CARRETAS E IMPLEMENTOS (desenho próprio, Bloop Máquinas): graneleira com arcos para a
 *  lona, prancha rebaixada com rampas, baú de alumínio com portas e rampa, tanque-pipa, e as cargas.
 *  Carretas: origem no centro do tandem, no chão; pino-rei em z = len; frente em +z (haul/rig.ts).
 *  Baú e pipa vão em cima do caminhão de chassi longo (models/semi.ts, buildSemi(cor, true)).
 * ============================================================ */
import * as THREE from 'three';
import { newPlate } from '../../../3d/model/decals';
import { wing } from '../../../3d/model/auto';
import { S } from '../../../3d/model/mats';
import { clamp, mix, type Mb, part, rpoly, rrect, type P2, type P3 } from '../../../3d/model/mb';
import { cartPanel } from '../../../3d/vehicle/kit/hoses';
import { heapMesh, K, pile, tailLamp, wheelMesh } from '../../../3d/model/parts';
import { buildSemi, type SemiParts } from './semi';

const CH = 0x1d1f22;
const RIM = 0xcfd3d6;
/** assoalho das carretas graneleiras e altura da caixa */
export const GRAIN = { floor: 1.36, h: 1.5, hw: 1.19 };
export const TRAILER_COLORS = [0x1f5fae, 0xd9d2c0, 0x2f8f43, 0xe0a51a];

export interface TrailerParts {
  root: THREE.Group;
  /** pilha de concentrado (graneleira); null nas outras */
  load: THREE.Object3D;
  wheels: THREE.Object3D[];
  /** carga 0..1 */
  setLoad(f: number): void;
  /** caixa de carga no referencial da carreta: meia-largura, z de trás, z da frente, altura da borda */
  bay: { hw: number; z0: number; z1: number; top: number; floor: number };
  /** painel das mangueiras da próxima carreta, atrás (só nas do meio) */
  tail?: P3;
  /** basculante: 0 deitada … 1 tombada para o lado direito */
  tip?: (k: number) => void;
  /** ganchos da lona do lado +x (z de cada um); o lado −x é espelhado */
  hooks: number[];
  /** pés de apoio (sobem ao engatar) */
  legs: THREE.Object3D;
  /** suspensão a ar (só com `air`): eixos, braços e bolsas ficam no chão; `air(h)` estica até o quadro, h = quanto ele subiu em cada z (m) */
  axle?: THREE.Object3D;
  /** painel das mangueiras, na frente */
  glad?: P3;
  air?: (h: (z: number) => number) => void;
}

/* ------------------------------ chassi comum ------------------------------ */
export function rolling(root: THREE.Group, axles: number[], r: number, w = 0.52, x = 0.95, far = 26): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  for (const z of axles)
    for (const s of [1, -1]) {
      const m = wheelMesh(r, w, RIM, 'roadDual', far);
      m.position.set(s * x, r, z);
      root.add(m);
      out.push(m);
    }
  return out;
}
/** vigas I com alma furada, travessas, eixos com molas, para-lamas e lameiras */
export function frame(b: Mb, z0: number, z1: number, top: number, axles: number[], r: number, mudAt: number, air = false, cross = 2.3): void {
  b.mud = { y0: 0.2, y1: 1.2, k: 0.62 };
  b.use(S.paintMatte, CH);
  const kp = z1 - 1.6; // depois daqui a viga afina (pescoço)
  b.both(() => {
    const web: P2[] = [[z0, top - 0.34], [kp - 0.7, top - 0.34], [kp, top - 0.17], [z1, top - 0.17], [z1, top], [z0, top]];
    const holes: P2[][] = [];
    b.fine(() => {
      for (let z = Math.max(2, axles[0] + 1.3); z < kp - 1.2; z += 0.8) holes.push(Array.from({ length: 14 }, (_, i) => [z + Math.cos(-(i / 14) * 6.2832) * 0.1, top - 0.17 + Math.sin(-(i / 14) * 6.2832) * 0.1] as P2));
    });
    b.plate(web, 0.022, 0.46, 0, 0, 0.002, holes);
    b.box(0.13, 0.022, z1 - z0, 0.46, top - 0.011, (z0 + z1) / 2, 0.004).box(0.13, 0.022, kp - 0.7 - z0, 0.46, top - 0.335, (z0 + kp - 0.7) / 2, 0.004);
  });
  const n = Math.max(3, Math.round((z1 - z0) / 1.05));
  for (let i = 0; i <= n; i++) b.box(cross, 0.1, 0.07, 0, top - 0.08, mix(z0 + 0.1, z1 - 0.1, i / n), 0.01);
  if (!air) for (const z of axles) {
    b.use(S.iron, 0x3a3d41).cyl(0.075, 1.55, 'x', 0, r, z, 14, 0.01);
    b.both(() => {
      const m = b.lo ? 2 : 4;
      for (let i = 0; i < m; i++) {
        const L = 0.52 - i * 0.08;
        b.loft([-1, -0.5, 0, 0.5, 1].map((t) => rrect(0.5, r + 0.17 - i * 0.024 + 0.07 * t * t, 0.085, 0.02, 0.004, 1).map(([p, q]) => [p, q, z + t * L] as P3)));
      }
      b.fine(() => b.use(S.paintMatte, K.char).cyl(0.09, 0.16, 'z', 0.36, r + 0.12, z + 0.22, 14, 0.02).use(S.iron, 0x3a3d41));
      b.box(0.06, 0.3, 0.14, 0.5, r + 0.34, z + 0.62, 0.01);
    });
  }
  fenders(b, axles, r, mudAt);
  b.mud = null;
}
/** para-lama corrido por cima dos eixos, com as lameiras */
export function fenders(b: Mb, axles: number[], r: number, mudAt: number): void {
  const a0 = Math.min(...axles);
  const a1 = Math.max(...axles);
  const e = r + 0.12;
  if (mudAt > 0)
    b.both(() => {
      b.use(S.plastic, 0x26282b);
      wing(b, [[a1 + e, r * 1.05], [a1 + e * 0.92, r + e * 0.55], [a1 + e * 0.5, mudAt - 0.05], [a1, mudAt], [a0, mudAt], [a0 - e * 0.5, mudAt - 0.05], [a0 - e * 0.92, r + e * 0.55], [a0 - e, r * 1.05]], [[0.68, 0], [0.95, 0.005], [1.18, 0], [1.225, -0.014], [1.235, -0.05]], { sub: 3, two: 0.012 });
      b.use(S.rubber, 0x17181a).box(0.52, 0.46, 0.016, 0.95, 0.4, a0 - e - 0.03, 0.005, 0.04);
    });
  if (mudAt > 0) for (const s of [1, -1]) b.decal('gearW', 0.22, 0.22, s * 0.95, 0.4, a0 - e - 0.043, Math.PI, 0.04);
}
/** eixos com bolsa de ar, braço, amortecedor e suporte; o que passa de `y0` estica quando a traseira sobe */
export function airAxles(axles: number[], r: number, top: number, x: number): { axle: THREE.Group; air: (h: (z: number) => number) => void } {
  const y0 = r + 0.12;
  const axle = part((b) => {
    b.mud = { y0: 0.2, y1: 1.2, k: 0.62 };
    for (const z of axles) {
      b.use(S.iron, 0x3a3d41).cyl(0.075, 1.6, 'x', 0, r, z, 14, 0.01);
      b.both(() => {
        // suporte no quadro, braço até atrás do eixo e o prato da bolsa
        b.use(S.iron, 0x4a4d52).box(0.07, top - r + 0.06, 0.12, x, (top + r + 0.02) / 2, z + 0.44, 0.012);
        b.bar([x, r + 0.04, z + 0.44], [x, r + 0.09, z - 0.02], 0.038, 8).box(0.1, 0.06, 0.42, x, r + 0.08, z - 0.2, 0.012);
        // feixe em arco preso no eixo pelos grampos, com as pontas nos suportes do quadro: é o que se vê esticar
        const q = x + 0.14;
        const rise = (top - y0) * 0.6;
        const m = b.lo ? 2 : 4;
        b.use(S.iron, 0x565b61);
        for (let i = 0; i < m; i++) b.loft([-1, -0.6, 0, 0.6, 1].map((t) => rrect(q, r + 0.17 - i * 0.026 + rise * t * t, 0.09, 0.022, 0.004, 1).map(([p, w]) => [p, w, z + t * (0.6 - i * 0.09)] as P3)));
        b.use(S.iron, 0x3a3d41);
        for (const e of [0.09, -0.09]) b.box(0.12, 0.2, 0.03, q, r + 0.11, z + e, 0.006);
        b.use(S.iron, 0x4a4d52);
        for (const e of [0.63, -0.63]) b.box(0.05, (top - y0) * 0.55, 0.13, q + 0.02, top - (top - y0) * 0.24, z + e, 0.01).cyl(0.045, 0.14, 'x', q, y0 + (top - y0) * 0.52, z + e, b.lo ? 8 : 14, 0.006);
        const g = top - y0;
        const n = 3;
        const prof: P2[] = [[0.02, 0]];
        for (let i = 0; i < n; i++) prof.push([0.1, (g * (i + 0.06)) / n], [0.132, (g * (i + 0.5)) / n], [0.1, (g * (i + 0.94)) / n]);
        prof.push([0.02, g]);
        b.use(S.rubber, 0x17181a).lathe(prof, 'y', x, y0, z - 0.24, b.lo ? 10 : 16);
        b.fine(() => b.use(S.chrome, K.chrome).bar([x + 0.1, r - 0.02, z + 0.12], [x + 0.1, (r + top) / 2 + 0.02, z + 0.2], 0.016, 8).use(S.paint, 0xd8a01c).bar([x + 0.1, (r + top) / 2 - 0.04, z + 0.18], [x + 0.04, top, z + 0.26], 0.028, 10));
      });
    }
    b.mud = null;
  }, 30);
  const rest: [THREE.BufferAttribute, Float32Array][] = [];
  axle.traverse((o) => {
    const p = (o as THREE.Mesh).geometry?.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (p) rest.push([p, Float32Array.from({ length: p.count }, (_, i) => p.getY(i))]);
  });
  return {
    axle,
    air: (h) => {
      for (const [p, y] of rest) {
        for (let i = 0; i < p.count; i++) if (y[i] > y0) p.setY(i, y0 + ((y[i] - y0) * (top + h(p.getZ(i)) - y0)) / (top - y0));
        p.needsUpdate = true;
      }
    },
  };
}
/** traseira: para-choque baixo, lanternas, placa, faixa refletiva */
export function rear(b: Mb, z: number, y: number): void {
  b.use(S.paintMatte, CH).box(2.36, 0.2, 0.07, 0, y, z, 0.012);
  b.both(() => {
    tailLamp(b, 1.02, y, z - 0.05, 0.16, 0.12, K.red);
    tailLamp(b, 0.82, y, z - 0.05, 0.12, 0.12, K.amber, 0.25);
    tailLamp(b, 0.66, y, z - 0.05, 0.1, 0.12, 0xffffff, 0.12);
    b.use(S.paintMatte, CH).bar([0.62, 0.5, z + 0.04], [0.52, y, z + 0.12], 0.03, 8);
  });
  b.use(S.paint, 0xe9e2d0).box(2.36, 0.13, 0.08, 0, 0.5, z + 0.03, 0.02);
  for (const s of [1, -1]) b.decal('reflect', 1.05, 0.09, s * 0.6, 0.5, z - 0.0115, Math.PI);
  b.decal('plate', 0.42, 0.155, 0, y, z - 0.0365, Math.PI);
}
export function kingpin(b: Mb, z: number, top: number): void {
  b.use([0.45, 0.7, 0.2, 0.2], 0x5a5d61).box(1.5, 0.03, 1.3, 0, top - 0.01, z, 0.006).cyl(0.045, 0.14, 'y', 0, top - 0.09, z, 12, 0.01).cyl(0.07, 0.02, 'y', 0, top - 0.155, z, 12, 0.004);
}
/** pés de apoio com manivela (descem quando desengata) */
export function landing(z: number, top: number): THREE.Object3D {
  const g = part((b) => {
    b.use(S.paint, 0x8d9296);
    b.both(() => {
      b.box(0.13, 0.62, 0.13, 0.62, top - 0.42, z, 0.012).use(S.chrome, 0xb9bdc1).box(0.095, 0.5, 0.095, 0.62, 0.32, z, 0.008).use(S.iron, 0x4a4d50).box(0.3, 0.035, 0.3, 0.62, 0.03, z, 0.01).use(S.paint, 0x8d9296);
      b.bar([0.62, top - 0.25, z], [0.5, top - 0.1, z - 0.5], 0.022, 6);
    });
    b.bar([-0.62, top - 0.3, z], [0.62, top - 0.3, z], 0.018, 6);
    b.fine(() => b.use(S.steel, K.steel).tube([[0.7, top - 0.3, z], [0.95, top - 0.3, z], [0.95, top - 0.52, z], [1.06, top - 0.52, z]], 0.013, 6, 2));
  }, 26, 0.12);
  return g;
}

/** chassi pronto de outro lugar (ouro/combos.ts): a caixa vai por cima dele */
export interface Base {
  len: number;
  front: number;
  back: number;
  axles: number[];
  /** desenha quadro, mesa e traseira */
  draw(b: Mb): void;
  legs: number;
  /** face de baixo do quadro em cima dos eixos */
  top: number;
  /** painel das mangueiras de trás, quando puxa outra */
  tail?: P3;
}
/* ------------------------------ graneleira ------------------------------ */
/** carreta graneleira: caixa de chapa ondulada com colunas, arcos para a lona e ganchos */
export function buildGrain(len: number, last: boolean, idx: number, air = false, base: Base | null = null): TrailerParts {
  newPlate();
  const root = new THREE.Group();
  const r = 0.5;
  const front = base?.front ?? len + 0.55;
  const back = base?.back ?? (last ? -1.6 : 0.95);
  const L = front - back;
  const col = TRAILER_COLORS[idx % 4];
  const { floor: F, h: H, hw: W } = GRAIN;
  const axles = base ? base.axles : len > 9 ? [1.3, 0, -1.3] : [0.65, -0.65];
  // o comboio inteiro aparece de uma vez: só a 1ª carreta fica no completo até longe
  const near = idx ? 9 : 24;
  const nP = Math.max(3, Math.round(L / 1.35));
  const zP = (i: number) => back + 0.05 + (i / nP) * (L - 0.1);
  root.add(
    part((b) => {
      if (base) base.draw(b);
      else {
        frame(b, last ? -1.6 : -1.35, front - 0.05, 1.3, axles, r, 1.13, air);
        kingpin(b, len, 1.14);
        if (air) cartPanel(b, [0, 1.75, front + 0.1]);
      }
      b.mud = { y0: 1.0, y1: 1.9, k: 0.32 };
      // assoalho de madeira com barra de aço
      b.use(S.wood, 0x7a5533).box(W * 2, 0.06, L - 0.06, 0, F - 0.03, (front + back) / 2, 0.004);
      // laterais de chapa ondulada (por fora pintada, por dentro raspada)
      const waves = b.far ? 1 : Math.round(L * (b.lo ? 1.6 : 3.4));
      const pr = b.lo ? [0, 1] : [0, 0.12, 0.42, 0.58, 0.88, 1];
      const dep = b.lo ? [0, 0.022] : [0, 0, 0.03, 0.03, 0, 0];
      const zs: P2[] = [];
      if (b.far) zs.push([back, 0], [front, 0]);
      else for (let i = 0; i < waves; i++) for (let j = 0; j < pr.length - 1; j++) zs.push([back + ((i + pr[j]) / waves) * L, dep[j]]);
      if (!b.far) zs.push([front, 0]);
      for (const s of [1, -1]) {
        b.use(S.paint, col).surf((u, v) => {
          const k = zs[Math.round(u * (zs.length - 1))];
          return [s * (W + 0.03 + k[1]), F - 0.06 + v * H, k[0]];
        }, zs.length - 1, 1, { flip: s > 0, crease: 20 });
        b.use([0.45, 0.5, 0.35, 0.3], 0x8b8f92).surf((u, v) => {
          const k = zs[Math.round(u * (zs.length - 1))];
          return [s * (W + k[1]), F + v * (H - 0.06), k[0]];
        }, zs.length - 1, 1, { flip: s < 0, crease: 20 });
      }
      // cabeceiras com reforço
      for (const [z, s] of [[front, 1], [back, -1]] as P2[]) {
        b.use(S.paint, col).box(W * 2 + 0.12, H, 0.05, 0, F - 0.06 + H / 2, z - s * 0.025, 0.01);
        for (const x of [-0.8, -0.27, 0.27, 0.8]) b.box(0.08, H - 0.1, 0.05, x, F - 0.06 + H / 2, z + s * 0.02, 0.012);
        b.box(W * 2 + 0.1, 0.09, 0.06, 0, F + H * 0.52, z + s * 0.022, 0.014);
      }
      // colunas e perfil de cima/baixo
      b.edge = 0.6;
      b.use(S.paint, new THREE.Color(col).multiplyScalar(0.72).getHex());
      for (let i = 0; i <= nP; i++) b.both(() => b.box(0.07, H + 0.02, 0.1, W + 0.075, F - 0.05 + H / 2, zP(i), 0.014));
      b.both(() => b.box(0.13, 0.1, L + 0.06, W + 0.04, F + H - 0.04, (front + back) / 2, 0.02).box(0.12, 0.14, L + 0.04, W + 0.05, F - 0.1, (front + back) / 2, 0.016));
      b.box(W * 2 + 0.2, 0.1, 0.12, 0, F + H - 0.04, front - 0.02, 0.02).box(W * 2 + 0.2, 0.1, 0.12, 0, F + H - 0.04, back + 0.02, 0.02);
      b.edge = 0.42;
      // ganchos da lona embaixo do perfil
      b.fine(() => {
        b.use(S.iron, 0x2a2c2f);
        for (let i = 0; i <= nP; i++) b.both(() => b.tube([[W + 0.12, F - 0.08, zP(i)], [W + 0.17, F - 0.1, zP(i)], [W + 0.18, F - 0.15, zP(i)], [W + 0.14, F - 0.17, zP(i)]], 0.012, 6, 2));
      });
      b.mud = null;
      // letreiro, faixas refletivas, luzes laterais
      for (const s of [1, -1]) {
        // pintado direto na chapa, dentro de um vão entre colunas
        b.decal(idx % 4 === 1 ? 'logo' : 'logoW', 1.08, 0.54, s * (W + 0.062), F + 0.8, (front + back) / 2 + (nP % 2 ? 0 : L / nP / 2), (s * Math.PI) / 2);
        for (let z = back + 0.6; z < front - 0.4; z += 1.5) {
          b.decal('reflect', 0.6, 0.06, s * (W + 0.1115), F - 0.1, z, (s * Math.PI) / 2);
          b.light(K.amber, 0.3).box(0.02, 0.035, 0.07, s * (W + 0.115), F - 0.1, z + 0.6, 0.006);
        }
      }
      if (base) return;
      if (last) {
        rear(b, back - 0.03, 1.12);
        b.decal('hazard', 2.2, 0.16, 0, F + 0.2, back - 0.052, Math.PI);
      } else {
        // 5ª roda da próxima carreta
        const f: P2[] = rpoly([[-0.52, 0.18, 0.2], [-0.46, 0.55, 0.3], [0.46, 0.55, 0.3], [0.52, 0.18, 0.2], [0.42, -0.5, 0.06], [0.2, -0.56, 0.03], [0.06, -0.02, 0.05], [-0.06, -0.02, 0.05], [-0.2, -0.56, 0.03], [-0.42, -0.5, 0.06]], 0.05, b.lo ? 1 : 4);
        b.use([0.38, 0.85, 0.2, 0.3], 0x53565a).plan(f, 0.06, 0, 1.26, 0, 0.012);
        b.use(S.iron, CH);
        b.both(() => b.plate([[-0.35, 1.1], [0.35, 1.1], [0.15, 1.25], [-0.15, 1.25]], 0.06, 0.46, 0, 0, 0.01));
        b.use(S.paintMatte, CH).box(0.9, 0.18, 0.07, 0, 1.18, -1.36, 0.012);
        b.both(() => tailLamp(b, 0.36, 1.18, -1.41, 0.13, 0.11, K.red));
      }
    }, near === 9 ? 9 : 36),
  );
  // arcos de tubo galvanizado
  root.add(
    part((b) => {
      b.use([0.35, 0.8, 0.05, 0], 0xaeb3b7);
      for (let i = 0; i <= nP; i++) b.tube(arcPts(W + 0.02, F + H, 0.4, b.lo ? 5 : 9).map(([x, y]) => [x, y, zP(i)] as P3), 0.018, 6, 2);
    }, near, 0.1),
  );
  const wheels = rolling(root, axles, r, 0.52, 0.95, near);
  const legs = landing(len - (base?.legs ?? 1.7), 1.3);
  root.add(legs);
  const low = air ? airAxles(axles, r, base?.top ?? 0.97, 0.46) : null;
  if (low) root.add(low.axle);
  const hz = (L - 0.16) / 2;
  const load = heapMesh((b) => {
    const lp = rrect(0, 0, (W - 0.01) * 2, hz * 2, 0.05, b.lo ? 1 : 3).map(([x, z]) => [x, 0, z] as P3);
    pile(b, lp, 0.5, { seed: 11 + idx, skirt: 0.4, taper: 0.8, clods: Math.round(L * 14), size: 0.09, color: 0x8a5a36 });
  }, near, 0.2);
  root.add(load);
  const setLoad = (f: number) => {
    load.visible = f > 0.01;
    const k = clamp(f, 0, 1);
    load.scale.set(1, 0.35 + 0.65 * k, 1);
    load.position.set(0, F + 0.04 + (H - 0.32) * k, (front + back) / 2);
  };
  setLoad(0);
  return { root, load, wheels, setLoad, legs, tail: base?.tail, ...low, glad: [0, 1.75, front + 0.1], bay: { hw: W + 0.1, z0: back, z1: front, top: F + H, floor: F }, hooks: Array.from({ length: nP + 1 }, (_, i) => zP(i)) };
}
/** arco da lona em corte (de +x a −x) */
export function arcPts(hw: number, y: number, h: number, n: number): P2[] {
  return Array.from({ length: n }, (_, i) => {
    const t = (i / (n - 1)) * 2 - 1;
    return [-t * hw, y + h * (1 - Math.abs(t) ** 2.6)] as P2;
  });
}

/* ------------------------------ prancha ------------------------------ */
export const LOW = { deck: 0.86, hw: 1.32 };
export interface LowboyParts extends TrailerParts {
  /** rampas (rotation.x: 0 = levantada, −2 ≈ no chão) */
  ramps: THREE.Object3D[];
}
/** prancha rebaixada de 3 eixos com pescoço de ganso, piso de madeira e rampas de mola */
export function buildLowboy(len: number, air = false): LowboyParts {
  newPlate();
  const root = new THREE.Group();
  const r = 0.4;
  const D = LOW.deck;
  const W = LOW.hw;
  const back = -1.9;
  const nk = len - 1.75; // onde o pescoço começa a subir
  const col = 0xe25a16;
  const axles = [1.0, 0, -1.0];
  root.add(
    part((b) => {
      b.mud = { y0: 0.2, y1: 1.3, k: 0.6 };
      // vigas principais e pescoço de ganso
      b.use(S.paint, col);
      b.both(() => {
        const g: P2[] = rpoly([[back, 0.5], [nk - 0.2, 0.42, 0.3], [nk + 0.62, 1.06, 0.3], [len + 0.75, 1.1, 0.08], [len + 0.75, 1.32, 0.08], [nk + 0.35, 1.34, 0.25], [nk - 0.35, D - 0.04, 0.25], [back, D - 0.04]], 0.05, b.lo ? 2 : 5);
        b.plate(g, 0.05, 0.5, 0, 0, 0.008);
        b.box(0.17, 0.028, nk - 0.4 - back, 0.5, D - 0.03, (nk - 0.4 + back) / 2, 0.006).box(0.17, 0.028, 1.9, 0.5, 1.33, len - 0.12, 0.006);
        // longarina de borda com argolas
        b.box(0.07, 0.17, nk - 0.3 - back, W, D - 0.07, (nk - 0.3 + back) / 2, 0.014);
        b.fine(() => {
          b.use(S.iron, 0x2a2c2f);
          for (let z = back + 0.6; z < nk - 0.5; z += 1.2) b.lathe([[0.04, 0], [0.05, 0.01], [0.06, 0], [0.05, -0.01], [0.04, 0]], 'z', W + 0.05, D - 0.08, z, 14);
          b.use(S.paint, col);
        });
      });
      for (let z = back + 0.1; z < nk; z += 0.8) b.box(W * 2, 0.1, 0.07, 0, D - 0.13, z, 0.01);
      for (const z of [nk + 0.8, len, len + 0.7]) b.box(1.05, 0.2, 0.08, 0, 1.22, z, 0.012);
      // piso de tábuas grossas gastas pelas esteiras
      const nb = b.far ? 1 : b.lo ? 4 : 11;
      for (let i = 0; i < nb; i++) {
        const w = (W * 2 - 0.1) / nb;
        const x = -W + 0.05 + (i + 0.5) * w;
        const t = 0.86 + ((i * 37) % 11) * 0.018;
        b.use([0.85, 0, 0.12 + (Math.abs(x) > 0.6 && Math.abs(x) < 1.15 ? 0.16 : 0), 0.35], new THREE.Color(0x8a6238).multiplyScalar(t).getHex());
        b.box(w - (b.far ? 0 : 0.012), 0.06, nk - 0.32 - back, x, D + 0.0, (nk - 0.32 + back) / 2, 0.006);
      }
      // cabeceira da rampa do pescoço com faixa zebrada
      b.use(S.paint, col).box(W * 2, 0.5, 0.05, 0, 1.12, nk + 0.02, 0.01, -0.35);
      b.decal('hazard', 2.4, 0.26, 0, 1.13, nk - 0.012, Math.PI, 0.35);
      kingpin(b, len, 1.14);
      if (air) cartPanel(b, [0, 1.56, len + 0.73]);
      // eixos e bolsas
      if (!air) for (const z of axles) {
        b.use(S.iron, 0x3a3d41).cyl(0.07, 1.7, 'x', 0, r, z, 14, 0.01);
        b.both(() => b.box(0.08, 0.07, 0.7, 0.6, r + 0.06, z + 0.2, 0.012).use(S.rubber, 0x17181a).lathe([[0.02, 0], [0.1, 0.01], [0.12, 0.04], [0.1, 0.08], [0.12, 0.12], [0.02, 0.15]], 'y', 0.6, r + 0.08, z - 0.2, 14).use(S.iron, 0x3a3d41));
      }
      // placa "carga larga" (zebrado) e traseira
      b.mud = null;
      rear(b, back - 0.03, D - 0.12);
      for (let z = back + 0.5; z < nk - 0.6; z += 1.5) b.decals2('reflect', 0.7, 0.07, W + 0.0365, D - 0.07, z);
      b.use([0.34, 0.85, 0.1, 0.1], 0xb9bdc1).box(0.95, 0.36, 0.5, 0, 1.53, len + 0.42, 0.03);
      b.use(S.iron, K.black).box(0.2, 0.05, 0.02, 0, 1.6, len + 0.165, 0.006);
      b.decals2('logoWideW', 1.5, 0.25, 0.529, 1.215, len - 0.2);
      b.fine(() => {
        // correntes enroladas
        b.use(S.iron, 0x5a5d61);
        for (let i = 0; i < 26; i++) b.lathe([[0.03, 0], [0.038, 0.008], [0.046, 0], [0.038, -0.008], [0.03, 0]], i % 2 ? 'z' : 'x', -0.3 + (i % 9) * 0.075, 1.37 + Math.floor(i / 9) * 0.045, len - 0.45 + ((i * 7) % 5) * 0.03, 8);
      });
    }, 36),
  );
  const ramps: THREE.Object3D[] = [];
  for (const s of [1, -1]) {
    const g = part((b) => {
      b.mud = { y0: 0.2, y1: 2.4, k: 0.35 };
      b.use(S.paint, col).both(() => b.box(0.06, 1.55, 0.1, 0.32, 0.78, 0, 0.012));
      for (let i = 0; i < 7; i++) b.use([0.45, 0.6, 0.35, 0.3], 0x74777a).box(0.6, 0.05, 0.09, 0, 0.12 + i * 0.22, 0.02, 0.01, 0.4);
      b.use(S.iron, 0x3a3d41).cyl(0.04, 0.72, 'x', 0, 0, 0, 12, 0.006);
      b.decal('hazard', 0.6, 0.075, 0, 1.5, -0.051, Math.PI);
    }, 28);
    g.position.set(s * 0.9, D - 0.02, back - 0.1);
    g.rotation.x = -0.12;
    root.add(g);
    ramps.push(g);
  }
  const wheels = rolling(root, axles, r, 0.5, 0.98);
  const legs = landing(nk + 0.75, 1.3);
  root.add(legs);
  const low = air ? airAxles(axles, r, D - 0.1, 0.62) : null;
  if (low) root.add(low.axle);
  const load = new THREE.Group();
  load.position.set(0, D + 0.03, (nk + back) / 2 - 0.1);
  root.add(load);
  return { root, load, wheels, legs, ramps, ...low, glad: [0, 1.56, len + 0.73], setLoad: (f) => (load.visible = f > 0.01), bay: { hw: W, z0: back, z1: nk - 0.3, top: D + 0.03, floor: D + 0.03 }, hooks: [] };
}

/* ------------------------------ baú ------------------------------ */
export const BOXV = { z0: -2.72, z1: 3.16, floor: 1.3, hw: 1.22, h: 2.62 };
export interface BoxTruckParts extends SemiParts {
  /** portas: rotation.y (esquerda +, direita −): 0 = fechada, ±4,3 ≈ encostada na lateral */
  doors: [THREE.Object3D, THREE.Object3D];
  /** rampa: position.z desliza (0 = guardada … −2,4) e rotation.x inclina até o chão */
  ramp: THREE.Object3D;
  bay: { hw: number; z0: number; z1: number; floor: number; h: number };
  cargo: THREE.Group;
}
export function buildBoxTruck(color = 0x1f7a4a): BoxTruckParts {
  const s0 = buildSemi(color, true);
  const { z0, z1, floor: F, hw: W, h: H } = BOXV;
  const zc = (z0 + z1) / 2;
  const L = z1 - z0;
  const T = F + H;
  const white = 0xeef0ee;
  s0.root.add(
    part((b) => {
      // quadro do assoalho
      b.mud = { y0: 0.9, y1: 1.9, k: 0.32 };
      b.use(S.paintMatte, CH);
      b.both(() => b.box(0.1, 0.13, L, 0.42, F - 0.14, zc, 0.012));
      for (let z = z0 + 0.15; z < z1; z += 0.62) b.box(W * 2 - 0.04, 0.09, 0.06, 0, F - 0.09, z, 0.008);
      // piso de compensado naval
      b.use([0.62, 0, 0.2, 0.18], 0x6b4a2e).box(W * 2 - 0.06, 0.05, L - 0.06, 0, F - 0.02, zc, 0.004);
      // paredes: chapa por fora com rebites e nervura, forro por dentro
      const panel = (x: number, s: number) => {
        const n = b.far ? 1 : b.lo ? 6 : 12;
        const zs: P2[] = [];
        for (let i = 0; i < n; i++) zs.push([z0 + (i / n) * L, 0], ...(b.lo ? [] : ([[z0 + ((i + 0.06) / n) * L, 0.012], [z0 + ((i + 0.94) / n) * L, 0.012]] as P2[])));
        zs.push([z1, 0]);
        b.use([0.36, 0.15, 0.04, 0], white).surf((u, v) => {
          const k = zs[Math.round(u * (zs.length - 1))];
          return [s * (x + k[1]), F - 0.02 + v * (H - 0.02), k[0]];
        }, zs.length - 1, 1, { flip: s > 0, crease: 20 });
      };
      for (const s of [1, -1]) {
        panel(W, s);
        b.use([0.6, 0, 0.1, 0.1], 0xcfcabb).surf((u, v) => [s * (W - 0.035), F + v * (H - 0.05), mix(z0, z1 - 0.05, u)], 1, 1, { flip: s < 0 });
        b.fine(() => {
          // trilhos de amarração e ripas por dentro
          b.use(S.steel, K.steel);
          for (const y of [0.62, 1.35, 2.05]) b.box(0.02, 0.07, L - 0.2, s * (W - 0.045), F + y, zc, 0.004);
          b.use(S.rubber, 0x1a1b1d);
          for (const y of [0.62, 1.35, 2.05]) for (let z = z0 + 0.3; z < z1 - 0.2; z += 0.3) b.box(0.004, 0.035, 0.09, s * (W - 0.057), F + y, z, 0);
          b.use([0.35, 0.6, 0, 0], 0xc9ccce);
          for (let i = 0; i <= 12; i++) for (const y of [0.12, 0.7, 1.3, 1.9, 2.48]) b.ball(0.009, s * (W + 0.002), F + y, z0 + 0.012 + (i / 12) * (L - 0.024), 6, 0.6, 1, 1);
        });
      }
      // teto com caimento, frente, quinas de alumínio
      b.use([0.4, 0.15, 0.05, 0.05], white).surf((u, v) => [(1 - v * 2) * W, T - 0.02 + 0.035 * (1 - (v * 2 - 1) ** 2), mix(z0, z1, u)], b.lo ? 1 : 2, b.lo ? 2 : 8, { two: 0.03, crease: 50, flip: true });
      b.box(W * 2, H, 0.05, 0, F + H / 2 - 0.02, z1 - 0.02, 0.01);
      b.edge = 0.3;
      b.use([0.3, 0.9, 0.05, 0], 0xc4c8cb);
      b.both(() => {
        b.box(0.075, 0.09, L + 0.05, W + 0.005, T - 0.04, zc, 0.022).box(0.06, 0.16, L + 0.05, W + 0.008, F - 0.03, zc, 0.014).box(0.09, H, 0.09, W - 0.02, F + H / 2 - 0.02, z1 + 0.0, 0.03).box(0.075, H + 0.06, 0.1, W + 0.0, F + H / 2 - 0.01, z0 + 0.03, 0.018);
      });
      b.box(W * 2, 0.09, 0.09, 0, T - 0.03, z1, 0.03).box(W * 2, 0.11, 0.1, 0, T - 0.02, z0 + 0.03, 0.02).box(W * 2, 0.12, 0.1, 0, F - 0.05, z0 + 0.03, 0.016);
      b.mud = null;
      b.edge = 0.42;
      // faixa colorida e letreiro grande
      for (const s of [1, -1]) {
        b.use([0.3, 0, 0.05, 0], color).surf((u, v) => [s * (W + 0.016), F + 0.28 + v * (0.3 + 0.9 * u ** 2.2), mix(z0 + 0.12, z1 - 0.12, u)], b.lo ? 4 : 14, 1, { flip: s > 0, crease: 60 });
        b.use([0.3, 0, 0.05, 0], 0xf2a51e).surf((u, v) => [s * (W + 0.016), F + 0.62 + 0.9 * u ** 2.2 + v * 0.08, mix(z0 + 0.12, z1 - 0.12, u)], b.lo ? 4 : 14, 1, { flip: s > 0, crease: 60 });
        b.decal('logoWide', 3.6, 0.6, s * (W + 0.018), F + 2.05, zc - 0.35, (s * Math.PI) / 2);
        for (let z = z0 + 0.5; z < z1; z += 1.1) {
          b.decal('reflect', 0.55, 0.055, s * (W + 0.0395), F - 0.03, z, (s * Math.PI) / 2);
          b.light(K.amber, 0.35).box(0.014, 0.03, 0.06, s * (W + 0.043), T - 0.04, z, 0.004);
        }
      }
      for (const x of [-0.9, -0.3, 0.3, 0.9]) b.light(K.red, 0.4).box(0.1, 0.03, 0.02, x, T - 0.02, z0 - 0.026, 0.006);
      // proteção lateral de tubo entre os eixos
      b.use([0.3, 0.9, 0.05, 0.1], 0xc4c8cb);
      // trilho da rampa
      b.use(S.iron, 0x3a3d41);
      b.both(() => b.box(0.06, 0.09, 2.5, 0.68, F - 0.24, z0 + 1.25, 0.008));
    }, 36),
  );
  // portas de batente com varões, trincos e dobradiças
  const door = (s: number): THREE.Object3D => {
    const g = part((b) => {
      const w = W - 0.045;
      b.at(-s * (w / 2), 0, 0, () => {
        b.mud = { y0: -0.2, y1: 0.7, k: 0.3 };
        b.use([0.36, 0.15, 0.05, 0], white).box(w - 0.012, H - 0.13, 0.045, 0, H / 2 - 0.02, 0, 0.012);
        b.use([0.62, 0, 0.12, 0.1], 0xcfcabb).box(w - 0.08, H - 0.2, 0.012, 0, H / 2 - 0.02, 0.026, 0.003);
        b.mud = null;
        b.fine(() => b.use(S.rubber, 0x1a1b1d).box(w + 0.004, H - 0.115, 0.018, 0, H / 2 - 0.02, 0.008, 0.004));
        b.use([0.28, 0.9, 0.05, 0], 0xc4c8cb);
        for (const x of [-0.22, 0.26]) {
          b.cyl(0.018, H - 0.14, 'y', x * s, H / 2 - 0.02, -0.055, 10, 0.004);
          b.fine(() => {
            for (const y of [0.12, 0.85, 1.7, H - 0.2]) b.box(0.08, 0.05, 0.035, x * s, y, -0.042, 0.008);
          });
          b.use(S.iron, 0xb3261a).box(0.26, 0.035, 0.022, x * s + s * 0.1, 1.05, -0.078, 0.008);
          b.use([0.28, 0.9, 0.05, 0], 0xc4c8cb);
        }
        b.decal('hazard', w * 0.9, 0.11, 0, 0.2, -0.0235, Math.PI);
        b.decal('reflect', w * 0.86, 0.07, 0, H - 0.3, -0.0235, Math.PI);
      });
      b.use([0.3, 0.9, 0.05, 0], 0xc4c8cb);
      for (const y of [0.25, 0.95, 1.7, H - 0.3]) b.cyl(0.02, 0.12, 'y', 0, y, -0.012, 10, 0.004).box(0.16, 0.05, 0.012, -s * 0.08, y, -0.029, 0.003);
    }, 30, 0.12);
    g.position.set(s * (W - 0.03), F, z0 - 0.045);
    s0.root.add(g);
    return g;
  };
  const doors: [THREE.Object3D, THREE.Object3D] = [door(1), door(-1)];
  // rampa de alumínio que desliza de baixo do assoalho
  const ramp = new THREE.Group();
  const rm = part((b) => {
    b.use([0.35, 0.85, 0.1, 0.15], 0xb4b8bc);
    b.both(() => b.box(0.05, 0.09, 2.5, 0.6, 0, 1.25, 0.01));
    b.box(1.16, 0.02, 2.48, 0, 0.03, 1.25, 0.004);
    b.fine(() => {
      for (let i = 0; i < 20; i++) b.box(1.1, 0.014, 0.022, 0, 0.044, 0.12 + i * 0.12, 0.004);
    });
    b.decal('hazard', 1.1, 0.14, 0, 0.0505, 0.09, 0, -Math.PI / 2);
  }, 26);
  ramp.add(rm);
  ramp.position.set(0, F - 0.24, z0);
  s0.root.add(ramp);
  const cargo = new THREE.Group();
  cargo.position.set(0, F + 0.005, 0);
  s0.root.add(cargo);
  return { ...s0, doors, ramp, cargo, bay: { hw: W - 0.06, z0: z0 + 0.05, z1: z1 - 0.08, floor: F, h: H - 0.1 } };
}
/** abre portas (0..1) e tira a rampa (0..1) */
export function poseBox(p: BoxTruckParts, door: number, ramp: number): void {
  const e = door * door * (3 - 2 * door) * 4.5;
  p.doors[0].rotation.y = -e;
  p.doors[1].rotation.y = e;
  const out = clamp(ramp * 1.7, 0, 1);
  const dn = clamp((ramp - 0.55) / 0.45, 0, 1);
  p.ramp.position.z = BOXV.z0 - out * 2.42;
  p.ramp.position.y = BOXV.floor - 0.24;
  // ponta de dentro fica no assoalho; a de fora desce ao chão
  const a = Math.asin(clamp((BOXV.floor - 0.06) / 2.5, 0, 1)) * dn;
  p.ramp.rotation.x = -a * 1.0;
  p.ramp.position.y = mix(BOXV.floor - 0.24, 0.05, dn);
  p.ramp.position.z = mix(BOXV.z0 - out * 2.42, BOXV.z0 - 0.02 - Math.cos(a) * 2.5, dn);
}

/* ------------------------------ pipa ------------------------------ */
export interface TankTruckParts extends SemiParts {
  /** tampa da boca de enchimento (rotation.x: 0 fechada, −1,9 aberta) */
  lid: THREE.Object3D;
  /** bicos do espargidor (posição no caminhão) */
  jets: P3[];
}
export function buildTankTruck(color = 0x1f6fb8): TankTruckParts {
  const s0 = buildSemi(color, true);
  const z0 = -2.55;
  const z1 = 3.0;
  const cy = 2.13;
  const rx = 1.14;
  const ry = 0.88;
  const white = 0xf0f1ee;
  const jets: P3[] = [];
  for (let i = 0; i < 9; i++) jets.push([-1.1 + i * 0.275, 0.68, z0 - 0.42]);
  s0.root.add(
    part((b) => {
      const n = b.far ? 10 : b.lo ? 18 : 40;
      const el = (k: number, z: number): P3[] => Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        // superelipse: tanque baixo e largo
        const c = Math.cos(a);
        const s = Math.sin(a);
        return [Math.sign(c) * Math.abs(c) ** 0.86 * rx * k, cy + Math.sign(s) * Math.abs(s) ** 0.86 * ry * k, z] as P3;
      });
      const caps: P2[] = b.far ? [[0.9, 0.12], [1, 0]] : [[0.02, 0.27], [0.35, 0.255], [0.62, 0.215], [0.82, 0.15], [0.94, 0.075], [1, 0]];
      b.mud = { y0: 1.0, y1: 1.9, k: 0.35 };
      b.use([0.22, 0.05, 0.05, 0], white);
      b.loft([...caps.map(([k, d]) => el(k, z0 - d)), ...caps.slice().reverse().map(([k, d]) => el(k, z1 + d))], 40);
      // cintas, faixa azul e berço
      b.use([0.3, 0, 0.08, 0], color);
      for (const z of [z0 + 0.12, z0 + 1.45, z1 - 1.45, z1 - 0.12]) b.loft([[1.0, z - 0.06], [1.022, z - 0.055], [1.022, z + 0.055], [1.0, z + 0.06]].map(([k, z2]) => el(k, z2)), 30, false);
      for (const s of [1, -1])
        b.surf((u, v) => {
          const a = mix(-0.16, 0.05, v);
          return [s * (Math.abs(Math.cos(a)) ** 0.86 * rx + 0.004), cy + Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.86 * ry - 0.12, mix(z0 + 0.2, z1 - 0.2, u)];
        }, 1, 4, { flip: s > 0 });
      b.mud = { y0: 0.6, y1: 1.5, k: 0.5 };
      b.use(S.paintMatte, CH);
      for (const z of [z0 + 0.3, -0.6, 1.2, z1 - 0.3]) b.both(() => b.face(rpoly([[0.3, 1.08], [0.62, 1.08], [1.02, 1.7, 0.06], [0.86, 1.52, 0.2], [0.3, 1.27]], 0.03, 3), 0.08, 0, 0, z, 0.008));
      b.both(() => b.box(0.12, 0.1, z1 - z0 + 0.1, 0.4, 1.13, (z0 + z1) / 2, 0.012));
      b.mud = null;
      // passarela em cima com corrimão
      b.use([0.42, 0.8, 0.1, 0.15], 0xa4a8ac).box(0.72, 0.03, z1 - z0 - 0.5, 0, cy + ry + 0.05, (z0 + z1) / 2, 0.008);
      b.use(S.paint, 0xf2b20f);
      b.both(() => {
        const zz = [z0 + 0.3, z0 + 1.9, z1 - 1.9, z1 - 0.3];
        b.tube([[0.4, cy + ry + 0.05, zz[0]], [0.42, cy + ry + 0.42, zz[0] + 0.02], [0.42, cy + ry + 0.46, zz[0] + 0.12], [0.42, cy + ry + 0.46, zz[3] - 0.12], [0.42, cy + ry + 0.42, zz[3] - 0.02], [0.4, cy + ry + 0.05, zz[3]]], 0.018, 8, 3);
        for (const z of [zz[1], zz[2]]) b.bar([0.4, cy + ry + 0.05, z], [0.42, cy + ry + 0.46, z], 0.015, 7);
      });
      // boca de enchimento
      b.use([0.3, 0.85, 0.08, 0], 0xb9bdc1).lathe([[0.27, 0], [0.27, 0.13], [0.3, 0.14], [0.3, 0.17], [0.24, 0.17], [0.24, 0]], 'y', 0, cy + ry + 0.05, 0.4, 28);
      // escada traseira
      b.use(S.paint, 0xf2b20f);
      b.at(0.62, 0, z0 - 0.33, () => {
        for (const x of [-0.19, 0.19]) b.tube([[x, 0.85, 0], [x, 2.6, 0], [x, 3.05, 0.1], [x, 3.12, 0.4]], 0.018, 8, 3);
        for (let y = 1.0; y < 3.0; y += 0.27) b.bar([-0.19, y, y > 2.6 ? 0.04 : 0], [0.19, y, y > 2.6 ? 0.04 : 0], 0.015, 7);
      });
      // bomba, registros, mangueira enrolada e espargidor
      b.use(S.iron, 0xb3261a).cyl(0.17, 0.3, 'x', -0.55, 1.22, z0 - 0.33, 20, 0.03).cyl(0.08, 0.3, 'y', -0.55, 1.45, z0 - 0.33, 14, 0.01);
      b.use(S.steel, K.steel).tube([[-0.4, 1.22, z0 - 0.33], [-0.1, 1.2, z0 - 0.34], [0, 1.0, z0 - 0.36], [0, 0.72, z0 - 0.38]], 0.05, 12, 4);
      b.cyl(0.05, 2.36, 'x', 0, 0.7, z0 - 0.38, 14, 0.012);
      b.fine(() => {
        for (const [x, , z] of jets) b.use(S.chrome, 0xd8b45a).lathe([[0, 0], [0.022, 0], [0.03, -0.03], [0.05, -0.05], [0, -0.05]].reverse() as P2[], 'y', x, 0.65, z + 0.04, 12);
        b.use(S.paint, 0xf2b20f).tube([[-0.55, 1.62, z0 - 0.33], [-0.55, 1.68, z0 - 0.33]], 0.012, 6, 1);
        b.lathe([[0.07, -0.008], [0.085, 0], [0.07, 0.008], [0.06, 0]], 'y', -0.55, 1.66, z0 - 0.33, 16);
        b.use(S.plastic, 0x1a4f8a);
        const hp: P3[] = [];
        for (let i = 0; i <= 80; i++) {
          const a = (i / 80) * Math.PI * 2 * 5;
          const q = 0.2 + (i / 80) * 0.09;
          hp.push([1.06 + Math.sin(a * 0.5) * 0.015, 1.12 + Math.sin(a) * q, 1.7 + Math.cos(a) * q]);
        }
        b.tube(hp, 0.024, 7, 1);
      });
      for (const s of [1, -1]) {
        b.decal('logoWide', 2.5, 0.417, s * (rx + 0.012), cy + 0.2, 0.1, (s * Math.PI) / 2);
        b.decal('drop', 0.62, 0.62, s * (rx + 0.012), cy + 0.14, -1.72, (s * Math.PI) / 2);
        b.decal('drop', 0.62, 0.62, s * (rx + 0.012), cy + 0.14, 1.95, (s * Math.PI) / 2);
      }
      b.decal('reflect', 1.6, 0.08, 0, 1.72, z0 - 0.262, Math.PI);
    }, 36),
  );
  const lid = part((b) => {
    b.use([0.3, 0.85, 0.08, 0], 0xb9bdc1).lathe([[0, 0.0], [0.31, 0], [0.31, 0.03], [0.2, 0.06], [0, 0.07]], 'y', 0, 0, 0.3, 28);
    b.use(S.iron, 0xb3261a).tube([[-0.1, 0.06, 0.3], [-0.08, 0.13, 0.3], [0.08, 0.13, 0.3], [0.1, 0.06, 0.3]], 0.014, 7, 3);
    b.fine(() => {
      for (let i = 0; i < 6; i++) b.cyl(0.022, 0.05, 'y', Math.cos(i * 1.047) * 0.27, 0.035, 0.3 + Math.sin(i * 1.047) * 0.27, 8, 0.004);
    });
  }, 22, 0.1);
  lid.position.set(0, cy + ry + 0.22, 0.1);
  s0.root.add(lid);
  return { ...s0, lid, jets };
}

/* ------------------------------ cargas ------------------------------ */
export type CargoKind = 'caixote' | 'sacos' | 'tambor' | 'gerador' | 'fragil';
/** medidas (largura, altura, comprimento) de cada volume */
export const CARGO: Record<CargoKind, P3> = {
  caixote: [0.96, 0.9, 0.96],
  sacos: [0.96, 0.78, 0.96],
  tambor: [0.62, 0.92, 0.62],
  gerador: [0.96, 1.05, 1.4],
  fragil: [0.7, 0.62, 0.7],
};
function pallet(b: Mb, w: number, d: number): void {
  b.use(S.wood, 0xa07a4a);
  for (const x of [-1, 0, 1]) b.box(0.09, 0.08, d, x * (w / 2 - 0.05), 0.04, 0, 0.004);
  const n = b.lo ? 3 : 6;
  for (let i = 0; i < n; i++) b.box(w, 0.022, (d / n) * 0.8, 0, 0.092, -d / 2 + ((i + 0.5) * d) / n, 0.003);
}
export function buildCargo(kind: CargoKind): THREE.Group {
  const [w, h, d] = CARGO[kind];
  return part((b) => {
    if (kind === 'caixote' || kind === 'fragil') {
      const c = kind === 'fragil' ? 0xc9a06a : 0xa97b48;
      if (kind === 'caixote') pallet(b, w, d);
      const y0 = kind === 'caixote' ? 0.104 : 0;
      const H = h - y0;
      const nb = b.far ? 1 : b.lo ? 3 : 6;
      const wall = (rot: number, ww: number, dd: number) =>
        b.at(0, y0, 0, () => {
          for (let i = 0; i < nb; i++) {
            const t = 0.86 + ((i * 29 + rot * 13) % 9) * 0.026;
            b.use([0.82, 0, 0.12, 0.05], new THREE.Color(c).multiplyScalar(t).getHex()).box(ww - 0.05, H / nb - 0.006, 0.024, 0, ((i + 0.5) * H) / nb, dd / 2 - 0.03, 0.004);
          }
          b.use([0.82, 0, 0.16, 0.05], new THREE.Color(c).multiplyScalar(0.92).getHex());
          for (const s of [1, -1]) b.box(0.09, H, 0.022, s * (ww / 2 - 0.05), H / 2, dd / 2 - 0.009, 0.004);
          b.box(ww - 0.19, 0.08, 0.02, 0, 0.045, dd / 2 - 0.009, 0.004).box(ww - 0.19, 0.08, 0.02, 0, H - 0.045, dd / 2 - 0.009, 0.004);
          b.fine(() => {
            b.box(Math.hypot(ww - 0.22, H - 0.18), 0.075, 0.018, 0, H / 2, dd / 2 - 0.01, 0.004, 0, 0, Math.atan2(H - 0.18, ww - 0.22));
            b.use(S.steel, K.steel);
            for (const s of [1, -1]) for (const y of [0.04, H - 0.04]) for (const q of [-0.02, 0.02]) b.cyl(0.006, 0.006, 'z', s * (ww / 2 - 0.05) + q, y, dd / 2 + 0.002, 6, 0.001);
          });
        }, 0, (rot * Math.PI) / 2);
      wall(0, w, d);
      wall(2, w, d);
      wall(1, d, w);
      wall(3, d, w);
      for (let i = 0; i < nb; i++) b.use([0.82, 0, 0.14, 0.12], new THREE.Color(c).multiplyScalar(0.9 + (i % 3) * 0.05).getHex()).box(w / nb - 0.006, 0.024, d - 0.02, -w / 2 + ((i + 0.5) * w) / nb, h - 0.012, 0, 0.004);
      if (kind === 'fragil') b.decals2('warn', 0.26, 0.26, w / 2 + 0.004, h * 0.5, 0);
      else b.decals2('gear', 0.3, 0.3, w / 2 + 0.004, y0 + H * 0.5, 0.0);
    } else if (kind === 'sacos') {
      pallet(b, w, d);
      for (let l = 0; l < 4; l++)
        for (let i = 0; i < 4; i++) {
          const o = l % 2;
          const x = (i % 2 ? 1 : -1) * (o ? 0.225 : 0.24);
          const z = (i < 2 ? 1 : -1) * (o ? 0.24 : 0.225);
          b.use([0.9, 0, 0, 0.1], [0xd9c9a4, 0xcdbb92, 0xe2d4b2][(l * 4 + i * 5) % 3]);
          b.at(x, 0.104 + 0.083 + l * 0.163, z, () => {
            const n = b.lo ? 6 : 12;
            const pr = (k: number) => Array.from({ length: n }, (_, q) => {
              const a = (q / n) * Math.PI * 2;
              return [Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.6 * 0.235 * k, Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.75 * 0.084 * (0.35 + 0.65 * k)] as P2;
            });
            const ks: P2[] = b.lo ? [[0.7, -0.25], [1, -0.16], [1, 0.16], [0.7, 0.25]] : [[0.55, -0.255], [0.84, -0.235], [0.97, -0.17], [1, -0.05], [0.985, 0.06], [0.97, 0.17], [0.84, 0.235], [0.55, 0.255]];
            b.loft(ks.map(([k, z2]) => pr(k).map(([p, q]) => [p, q, z2 * 0.94] as P3)), 60);
          }, 0, o ? Math.PI / 2 : 0);
        }
    } else if (kind === 'tambor') {
      b.use([0.35, 0.1, 0.16, 0.12], 0x1f63a8);
      const R = 0.29;
      b.lathe([[0, 0.012], [R * 0.94, 0.012], [R * 0.95, 0], [R, 0.004], [R, 0.02], [R * 0.975, 0.035], [R * 0.975, 0.27], [R * 1.015, 0.29], [R * 0.975, 0.31], [R * 0.975, 0.6], [R * 1.015, 0.62], [R * 0.975, 0.64], [R * 0.975, 0.865], [R, 0.88], [R, 0.897], [R * 0.95, 0.9], [R * 0.94, 0.885], [0, 0.885]], 'y', 0, 0, 0, 30);
      b.use(S.steel, K.steel).cyl(0.035, 0.03, 'y', 0.17, 0.895, 0, 10, 0.004).cyl(0.02, 0.025, 'y', -0.18, 0.895, 0.03, 10, 0.003);
      b.decals2('drop', 0.3, 0.3, 0.29, 0.455, 0);
    } else {
      // gerador: base, capô amarelo ventilado, painel, escapamento, alças
      b.use(S.paintMatte, CH).both(() => b.box(0.09, 0.12, d, 0.38, 0.06, 0, 0.012));
      b.box(w - 0.06, 0.05, d - 0.06, 0, 0.14, 0, 0.008);
      b.use(S.paint, 0xf0a818);
      b.loft([-d / 2 + 0.03, -d / 2 + 0.06, d / 2 - 0.06, d / 2 - 0.03].map((z, i) => rrect(0, 0.55, (w - 0.1) * (i % 3 ? 1 : 0.96), 0.78 * (i % 3 ? 1 : 0.96), 0.07, b.lo ? 2 : 4).map(([x, y]) => [x, y, z] as P3)), 40);
      b.fine(() => {
        b.use(S.plastic, 0x17191b);
        for (const s of [1, -1]) for (let i = 0; i < 9; i++) b.box(0.012, 0.028, 0.5, s * (w / 2 - 0.05), 0.35 + i * 0.05, 0.25, 0.004, 0, 0, s * 0.5);
      });
      b.use(S.plastic, 0x1b1d20).box(0.6, 0.36, 0.03, 0, 0.62, -d / 2 + 0.02, 0.012);
      b.decal('dash', 0.5, 0.2, 0, 0.66, -d / 2 + 0.0035, Math.PI);
      b.use(S.iron, 0x3a3d41).cyl(0.06, 0.34, 'z', 0.2, 0.99, 0.3, 14, 0.02).tube([[0.2, 0.99, 0.46], [0.2, 0.99, 0.55], [0.2, 1.04, 0.58]], 0.025, 8, 3);
      b.decals2('logo', 0.5, 0.25, w / 2 - 0.0465, 0.6, -0.3);
    }
  }, 18, 0.1);
}
