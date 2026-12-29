/* CARGAS — forno industrial: tambor de aço com anéis de rolamento, coroa dentada, flanges com parafusos, boca forrada de
 * tijolo e berços soldados numa base. Referencial da carga: y = 0 no piso, frente em +z. */
import { S } from '../../model/mats';
import { type Mb, mix, type P2, type P3 } from '../../model/mb';
import { chain, RING, strap, wedge, wide } from './tie';

const R = 1.42;
const Y = 1.8;
const L = 3.75;
const BARE: [number, number, number, number] = [0.32, 0.9, 0.1, 0.15];
const SKIN: [number, number, number, number] = [0.42, 0.6, 0.07, 0.04];
export function kiln(b: Mb): void {
  const n = 72; // o torno já corta pela metade de longe
  // casca em quatro virolas, com solda no meio
  const N = b.far ? 1 : 4;
  for (let i = 0; i < N; i++) b.use(SKIN, [0x7f8a94, 0x87929b, 0x7b8690, 0x858f98][i]).lathe([[R, mix(-L, L, i / N)], [R, mix(-L, L, (i + 1) / N)]], 'z', 0, Y, 0, n);
  const hoop = (z: number, w: number, r: number, bev = 0.02) => b.lathe([[R - 0.02, z - w], [r - bev, z - w], [r, z - w + bev], [r, z + w - bev], [r - bev, z + w], [R - 0.02, z + w]], 'z', 0, Y, 0, n);
  b.use(SKIN, 0x6a747d);
  if (!b.far) for (const z of [-L / 2, 0, L / 2]) hoop(z, 0.012, R + 0.006, 0.004);
  // anéis de rolamento usinados e as sapatas em volta
  for (const z of [-2.35, 2.35]) {
    b.use(BARE, 0xc2c7cb);
    hoop(z, 0.17, R + 0.17, 0.025);
    b.fine(() => {
      b.use(S.iron, 0x4d5359);
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * 6.283;
        for (const s of [1, -1]) b.at(0, Y, z + s * 0.25, () => b.box(0.16, 0.06, 0.14, 0, R + 0.02, 0, 0.008), 0, 0, a);
      }
    });
  }
  // coroa dentada
  b.use(S.iron, 0x3f454b);
  hoop(0.55, 0.12, R + 0.1, 0.01);
  if (!b.far) {
    const m = b.lo ? 44 : 64;
    for (let i = 0; i < m; i++) b.at(0, Y, 0.55, () => b.box(b.lo ? 0.1 : 0.07, 0.09, 0.2, 0, R + 0.125, 0, b.lo ? 0 : 0.012), 0, 0, (i / m) * 6.283);
  }
  // flanges das pontas, com parafusos
  b.use(BARE, 0xa9b0b5);
  for (const z of [-L + 0.05, L - 0.05]) hoop(z, 0.05, R + 0.13, 0.012);
  if (!b.lo && !b.far)
    for (const [z, s] of [[-L - 0.012, -1], [L + 0.012, 1]] as const)
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * 6.283;
        b.use(S.steel, 0x757c82).cyl(0.026, 0.04, 'z', Math.cos(a) * (R + 0.07), Y + Math.sin(a) * (R + 0.07), z + s * 0.012, 6, 0.004);
      }
  // boca de trás aberta: parede grossa de tijolo e o escuro lá dentro
  const back = -L;
  b.use([0.95, 0, 0.1, 0.2], 0xb9774a).lathe([[R - 0.02, back + 0.02], [R - 0.3, back + 0.02], [R - 0.3, back + 2.2]].reverse() as P2[], 'z', 0, Y, 0, n);
  if (!b.far) {
    b.use([0.95, 0, 0.2, 0.2], 0x7c4a2c);
    for (let i = 0; i < 44; i++) b.at(0, Y, back + 0.014, () => b.box(0.016, 0.27, 0.012, 0, R - 0.16, 0, 0), 0, 0, (i / 44) * 6.283);
    for (let k = 1; k < 6; k++) b.lathe([[R - 0.301, back + k * 0.26 + 0.016], [R - 0.304, back + k * 0.26 + 0.008], [R - 0.301, back + k * 0.26]], 'z', 0, Y, 0, n);
  }
  b.use([1, 0, 0, 0], 0x17120f).cyl(R - 0.28, 0.02, 'z', 0, Y, back + 2.1, n, 0);
  // frente fechada: tampa abaulada e a boca do queimador
  b.use(SKIN, 0x76818a).lathe([[R + 0.02, L], [R - 0.12, L + 0.05], [0.8, L + 0.12], [0.34, L + 0.14]], 'z', 0, Y, 0, n);
  b.use(BARE, 0xa9b0b5).lathe([[0.34, L + 0.12], [0.34, L + 0.3], [0.44, L + 0.3], [0.44, L + 0.35], [0.24, L + 0.35], [0.24, L + 0.2], [0, L + 0.2]], 'z', 0, Y, 0, b.lo ? 16 : 32);
  // bocal de cima, alças de içar
  b.use(BARE, 0x9ea5aa).lathe([[0.2, 0], [0.2, 0.16], [0.28, 0.16], [0.28, 0.2], [0, 0.2]], 'y', 0, Y + R - 0.02, -0.75, b.lo ? 12 : 26);
  b.use(S.paint, 0xf0b01a);
  for (const z of [-1.5, 1.6]) for (const s of [1, -1]) b.at(0, Y, z, () => b.plate([[-0.13, 0], [0.13, 0], [0.06, 0.17], [-0.06, 0.17]], 0.035, 0, R - 0.01, 0, 0.006), 0, 0, s * 0.42);
  // base: duas vigas, travessas e quatro berços que abraçam o tambor
  const col = 0xe2621a;
  b.use(S.paint, col).both(() => b.box(0.24, 0.03, 7.1, 0.85, 0.215, 0, 0.004).box(0.24, 0.03, 7.1, 0.85, 0.015, 0, 0.004).box(0.05, 0.2, 7.1, 0.85, 0.115, 0, 0.004));
  for (const z of [-3.35, -1.55, 1.55, 3.35]) {
    b.use(S.paint, col).box(2.5, 0.16, 0.16, 0, 0.115, z, 0.01);
    b.both(() => {
      const c: P2[] = [];
      for (let k = 0; k <= 8; k++) {
        const a = Math.PI * 1.5 + 0.04 + (k / 8) * 0.92;
        c.push([Math.cos(a) * (R + 0.008), Y + Math.sin(a) * (R + 0.008)]);
      }
      const e = c[8];
      b.face([...c, [e[0] + 0.14, e[1] + 0.02], [1.24, 0.23], [c[0][0], 0.23]].reverse() as P2[], 0.12, 0, 0, z, 0.01);
      b.use(S.iron, 0x2f3338).box(0.05, 0.12, 0.12, e[0] + 0.14, e[1] - 0.1, z, 0.01).use(S.paint, col);
    });
  }
  // amarração: correntes cruzadas nos berços, cintas por cima e calços nas pontas
  b.both(() => {
    for (const [z, q] of [[-3.35, -1], [-1.55, 1], [1.55, -1], [3.35, 1]]) chain(b, [RING[0], RING[1], z + q * -1.0], [1.26, 0.72, z - q * 0.08], !b.lo);
    for (const s of [1, -1] as const) wedge(b, 0.85, s * 3.56, s === 1 ? 1 : -1, 0.3, 0.2);
  });
  const over: P2[] = [];
  for (let k = 0; k <= 16; k++) {
    const a = Math.PI + 0.1 - (k / 16) * (Math.PI + 0.2);
    over.push([Math.cos(a) * (R + 0.012), Y + Math.sin(a) * (R + 0.012)]);
  }
  for (const z of [-0.6 - 1.25, 1.25]) strap(b, z, over, 0xf07a1c, 0.1);
  // zebrado na base, atrás e na frente, e nas quinas
  b.use(S.paint, col).box(2.5, 0.2, 0.03, 0, 0.34, -3.44, 0.004);
  b.decal('hazard', 2.44, 0.18, 0, 0.34, -3.4565, Math.PI);
  b.both(() => {
    b.use(S.paintMatte, 0x1b1c1e).box(0.02, 0.18, 2.2, 0.985, 0.115, 0, 0.002);
  });
  b.decals2('hazard', 2.1, 0.16, 0.9965, 0.115, 0);
  wide(b, R + 0.13, 1.02, -L - 0.3, L + 0.42);
  const at = (z: number): P3 => [0, Y + R + 0.155, z];
  b.light(0xffa21a, 0.5).cyl(0.05, 0.07, 'y', ...at(L - 0.05), 12, 0.01);
}
