/** VOLANTES: clássico de quatro raios, esportivo de base reta e o de madeira com raios furados. */
import * as THREE from 'three';
import { MARCA } from '../../model/marca';
import { type Mb, part, type P3 } from '../../model/mb';
import { smooth, stitch, torus } from './soft';
import { type Layer, tr } from './trim';

export type SteerModel = 'classico' | 'esporte' | 'madeira';
const TAU = Math.PI * 2;
/** diferença de ângulo −π..π */
const da = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const bump = (x: number, w: number) => Math.exp(-((x / w) ** 2));

/** emblema: engrenagem com a letra da marca em relevo (B no Bloop World, R no aplicativo próprio) */
function badge(b: Mb, z: number, r: number): void {
  b.use(tr('liso', 'direto', 0.14, 1), 0xe3c06a);
  b.lathe([[r * 0.74, z], [r * 0.78, z + r * 0.12], [r * 0.94, z + r * 0.12], [r, z]].reverse() as [number, number][], 'z', 0, 0, 0, 40);
  b.fine(() => {
    for (let i = 0; i < 12; i++) b.at(0, 0, 0, () => b.box(r * 0.13, r * 0.17, r * 0.12, r * 1.02, 0, z + r * 0.05, r * 0.03), 0, 0, (i / 12) * TAU);
    const y = r * 0.42;
    const x = -r * 0.2;
    b.tube([[x, -y, z + r * 0.06], [x, y, z + r * 0.06]], r * 0.075, 8, 1);
    const R = MARCA.letra === 'R';
    if (R) b.tube([[x + r * 0.2, 0, z + r * 0.06], [x + r * 0.5, -y, z + r * 0.06]], r * 0.075, 8, 1);
    for (const s of R ? [1] : [1, -1]) b.tube([[x, s > 0 ? y : 0, z + r * 0.06], [x + r * 0.34, s > 0 ? y : 0, z + r * 0.06], [x + r * 0.5, s * y * 0.5, z + r * 0.06], [x + r * 0.34, s > 0 ? 0 : -y, z + r * 0.06], [x, s > 0 ? 0 : -y, z + r * 0.06]], r * 0.072, 8, 5);
  });
}
/** comandos no raio: base brilhante com 4 botões e rolete */
function pods(b: Mb, x: number, y: number, z: number, rz: number): void {
  b.at(x, y, z, () => {
    b.use(tr('liso', 'direto', 0.18), 0x0c0d0f).box(0.05, 0.058, 0.012, 0, 0, 0, 0.005);
    for (const [i, c] of [[-1, 0xd8dde2], [1, 0xd8dde2]] as [number, number][]) {
      b.use(tr('plastico'), 0x23262a).box(0.04, 0.015, 0.007, 0, i * 0.0185, 0.007, 0.0025);
      b.use(tr('liso', 'direto', 0.5), c, 0.35);
      if (i > 0) b.box(0.007, 0.0016, 0.001, -0.009, i * 0.0185, 0.0109, 0).box(0.007, 0.0016, 0.001, 0.009, i * 0.0185, 0.0109, 0).box(0.0016, 0.007, 0.001, 0.009, i * 0.0185, 0.0109, 0);
      else b.box(0.0014, 0.006, 0.001, -0.01, i * 0.0185, 0.0109, 0).box(0.0014, 0.006, 0.001, -0.006, i * 0.0185, 0.0109, 0).box(0.008, 0.0016, 0.001, 0.009, i * 0.0185, 0.0109, 0);
    }
    b.use(tr('escovado'), 0xaeb4ba).cyl(0.0085, 0.016, 'x', 0, 0, 0.0055, 18, 0.002);
  }, 0, 0, rz);
}
/** placa de raio: contorno [x, y] com barriga; do cubo ao aro */
function spoke(b: Mb, a: number, r0: number, r1: number, w0: number, w1: number, z0: number, z1: number, layer: Layer, col: number, holes = 0): void {
  b.at(0, 0, 0, () => {
    b.use(tr(layer, 'direto', holes ? 0.12 : 0.3, 1), col);
    const W = (u: number) => (w0 + (w1 - w0) * u) * (1 - 0.18 * Math.sin(u * Math.PI));
    for (const f of [1, -1])
      smooth(b, (u, v) => {
        const s = v * 2 - 1;
        return [r0 + (r1 - r0) * u, s * W(u), z0 + (z1 - z0) * u * u + f * 0.0042 * Math.sqrt(Math.max(0, 1 - s ** 4))];
      }, 22, 12, f < 0);
    b.fine(() => {
      for (let i = 0; i < holes; i++) {
        const u = (i + 0.7) / (holes + 0.4);
        const q = W(u) * (0.62 - 0.08 * i);
        b.use(tr('liso', 'direto', 0.9), 0x050506).cyl(q, 0.0004, 'z', r0 + (r1 - r0) * u, 0, z0 + (z1 - z0) * u * u + 0.0044, 26, 0);
        b.use(tr('liso', 'direto', 0.1, 1), 0xe6e9ec).lathe([[q, 0.004], [q + 0.0012, 0.0056], [q + 0.0026, 0.0042]].reverse() as [number, number][], 'z', r0 + (r1 - r0) * u, 0, z0 + (z1 - z0) * u * u, 26);
      }
    });
  }, 0, 0, a);
}

function rim(b: Mb, r: number, m: SteerModel): void {
  const flat = m === 'esporte';
  const R = (a: number): number => {
    if (!flat) return r;
    // base reta: corta embaixo com quina macia
    const c = -Math.sin(a);
    if (c < 0.55) return r;
    const cut = (r * 0.82) / c;
    const k = 14;
    return -Math.log(Math.exp(-k * (r / 0.05)) + Math.exp(-k * (cut / 0.05))) * (0.05 / k);
  };
  const t0 = m === 'madeira' ? 0.0138 : 0.0158;
  const tube = (a: number, t: number): number => {
    let q = t0;
    if (m === 'madeira') q += 0.0012 * Math.max(0, Math.cos(t * 1 + Math.PI)) * Math.abs(Math.sin(a * 14));
    if (m === 'classico') q += 0.0016 * Math.max(0, -Math.sin(t)) * Math.sin(a * 22) ** 2;
    if (flat) for (const s of [0.42, Math.PI - 0.42]) q += 0.0045 * bump(da(a, s), 0.16) * (0.4 + 0.6 * Math.max(0, Math.cos(t + Math.PI)));
    return q;
  };
  const arc = (a0: number, a1: number, l: Layer, slot: 'volante' | 'friso' | 'direto', col = 0xffffff, n = 40) => {
    b.use(tr(l, slot), col);
    torus(b, R, tube, a0, a1, n, 18);
  };
  if (m === 'madeira') {
    b.use(tr('madeira', 'direto', 0.2), 0x9a4a1c);
    torus(b, R, tube, 0, TAU, 130, 18);
    b.use(tr('liso', 'direto', 0.12, 1), 0xe6e9ec);
    // filete de metal incrustado na frente
    torus(b, (a) => R(a), () => 0.0022, 0, TAU, 110, 8, t0 + 0.0006);
  } else if (flat) {
    const q = 0.72;
    arc(-0.95, q, 'furado', 'volante');
    arc(Math.PI - q, Math.PI + 0.95, 'furado', 'volante');
    arc(q, Math.PI - q, 'fibra', 'friso');
    arc(Math.PI + 0.95, TAU - 0.95, 'fibra', 'friso');
    // marca do meio
    b.use(tr('couro', 'vivo'), 0xffffff);
    torus(b, R, () => t0 + 0.0006, Math.PI / 2 - 0.035, Math.PI / 2 + 0.035, 4, 18);
    b.use(tr('liso', 'direto', 0.7), 0x060607);
    for (const a of [q, Math.PI - q, Math.PI + 0.95, TAU - 0.95]) torus(b, R, () => tube(a, 0) + 0.0003, a - 0.006, a + 0.006, 2, 18);
  } else {
    arc(0, TAU, 'couro', 'volante', 0xffffff, 150);
  }
  if (m !== 'madeira') {
    // costura por dentro do aro, em ponto cruzado
    const N = 170;
    const zig: P3[] = [];
    const nn: P3[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU;
      if (flat && ((a > 0.72 && a < Math.PI - 0.72) || (a > Math.PI + 0.95 && a < TAU - 0.95))) continue;
      const a2 = ((i + 0.72) / N) * TAU;
      const s = i % 2 ? 1 : -1;
      const P = (w: number, f: number): P3 => {
        const t = Math.PI + f * 0.26;
        const k = R(w) + Math.cos(t) * (tube(w, t) + 0.0002);
        return [Math.cos(w) * k, Math.sin(w) * k, Math.sin(t) * (tube(w, t) + 0.0002)];
      };
      zig.length = 0;
      zig.push(P(a, s), P(a2, -s));
      nn[0] = [-Math.cos(a), -Math.sin(a), 0];
      const L = Math.hypot(zig[1][0] - zig[0][0], zig[1][1] - zig[0][1], zig[1][2] - zig[0][2]);
      stitch(b, zig, () => nn[0], L * 0.99, 1, 0.0009);
    }
  }
}
function hub(b: Mb, r: number, m: SteerModel): void {
  const zh = -0.024;
  if (m === 'madeira') {
    for (const a of [Math.PI / 2 + Math.PI, 0.26, Math.PI - 0.26]) spoke(b, a, 0.03, r - 0.006, 0.026, 0.017, zh + 0.006, 0, 'liso', 0xe6e9ec, 3);
    b.use(tr('liso', 'direto', 0.1, 1), 0xe6e9ec).lathe([[0, 0.02], [0.03, 0.018], [0.045, 0.008], [0.05, -0.008], [0.05, -0.03]].reverse() as [number, number][], 'z', 0, 0, zh, 48);
    b.use(tr('liso', 'direto', 0.12), 0x101113).lathe([[0, 0.0245], [0.026, 0.0225], [0.031, 0.0175]].reverse() as [number, number][], 'z', 0, 0, zh, 40);
    b.at(0, 0, zh + 0.024, () => badge(b, 0, 0.02));
    return;
  }
  const S = m === 'esporte' ? [0.12, Math.PI - 0.12, -Math.PI / 2] : [0.2, Math.PI - 0.2, -0.95, Math.PI + 0.95];
  for (const a of S) spoke(b, a, 0.05, r - 0.005, m === 'esporte' ? 0.026 : 0.021, m === 'esporte' ? 0.017 : 0.015, zh + 0.004, 0, 'escovado', m === 'esporte' ? 0x8f959b : 0xc9ced2, 0);
  // almofada da buzina: superelipse abaulada em couro com costura em volta
  const hx = m === 'esporte' ? 0.074 : 0.092;
  const hy = m === 'esporte' ? 0.066 : 0.071;
  const P = 3.4;
  const at = (q: number, a: number): P3 => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    const k = q / Math.pow(Math.abs(c) ** P + Math.abs(s) ** P, 1 / P);
    // embaixo mais estreito
    const y = k * s * hy;
    return [k * c * hx * (1 + (y / hy) * 0.1), y, zh + 0.012 + 0.022 * Math.sqrt(Math.max(0, 1 - q ** 5)) + 0.004 * (1 - q * q)];
  };
  b.use(tr('couro', 'volante'), 0xffffff);
  smooth(b, (u, v) => at(Math.sin(u * Math.PI * 0.5), v * TAU), 20, 64, false, true);
  b.use(tr('plastico'), 0x111214);
  smooth(b, (u, v) => {
    const p = at(1, v * TAU);
    return [p[0] * (1 - 0.2 * u), p[1] * (1 - 0.2 * u), zh + 0.012 - u * 0.04];
  }, 4, 64, false, true);
  const ring: P3[] = Array.from({ length: 121 }, (_, i) => at(0.86, (i / 120) * TAU));
  stitch(b, ring.map(([x, y, z]) => [x, y, z + 0.0003]), () => [0, 0, 1]);
  b.at(0, 0, zh + 0.0375, () => badge(b, 0, 0.022));
  b.fine(() => {
    pods(b, 0.131, 0.024, zh + 0.021, 0.16);
    pods(b, -0.131, 0.024, zh + 0.021, -0.16);
    if (m === 'esporte') {
      // borboletas de marcha atrás do aro
      b.use(tr('fibra', 'friso'), 0xffffff);
      for (const s of [1, -1]) b.at(s * 0.15, 0.06, zh - 0.018, () => b.box(0.052, 0.09, 0.004, 0, 0, 0, 0.002), 0, 0, s * -0.3);
    }
  });
}
/** volante no lugar: userData.spin gira em z (interface do Cockpit) */
export function steerWheel(m: SteerModel, r = 0.225, rx = 0.62, mat?: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.rotation.set(rx, 0, 0);
  const spin = part((b) => {
    if (b.far) return;
    b.edge = 0;
    rim(b, r, m);
    hub(b, r, m);
  }, 14, 0.02);
  if (mat) spin.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).material = mat) : 0));
  const turn = new THREE.Group();
  turn.rotation.y = Math.PI;
  turn.add(spin);
  g.add(turn);
  g.userData.spin = spin;
  return g;
}
