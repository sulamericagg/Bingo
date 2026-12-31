/* ============================================================
 *  CARRETAS RETAS — cada carga na carreta certa:
 *    bau        alumínio de onda deitada, duas portas com varão de girar, ripas de amarrar por dentro
 *    grade      carga seca: assoalho de tábua, tampas de ripa e a cabeceira alta
 *    florestal  sem assoalho: travessas com fueiro alto, para tora
 *    porta      porta-container: só o esqueleto, com trava giratória nos quatro cantos
 *  Mesma origem das outras (garimpo/models/trailers.ts): centro dos eixos no chão, pino-rei em z = len, frente em +z.
 * ============================================================ */
import * as THREE from 'three';
import { newPlate } from '../../3d/model/decals';
import { S } from '../../3d/model/mats';
import { levels, type Mb, part, type P2 } from '../../3d/model/mb';
import { K } from '../../3d/model/parts';
import { cartPanel } from '../../3d/vehicle/kit/hoses';
import { Obra } from './cargas';
import { airAxles, frame, kingpin, landing, rear, rolling, type TrailerParts } from '../garimpo/models/trailers';

export type Reta = 'bau' | 'grade' | 'florestal' | 'porta';
export interface RetaParts extends TrailerParts {
  /** portas do baú: 0 fechada … 1 encostada na lateral. O varão gira antes de a folha andar */
  portas?: (f: number) => void;
}
const F = 1.36;
const R = 0.5;
const AXLES = [1.3, 0, -1.3];
const BACK = -1.6;
const ALU: [number, number, number, number] = [0.38, 0.72, 0.14, 0.12];
export const FEIXES = [-2.98, 2.98];
/** altura do baú por fora */
const H = 2.66;

/** chapa de onda deitada: [altura, saliência] de baixo até em cima */
function ondas(b: Mb, y0: number, y1: number): P2[] {
  if (b.far) return [[y0, 0.012], [y1, 0.012]];
  const n = Math.round((y1 - y0) / (b.lo ? 0.14 : 0.088));
  const q = b.lo ? [[0, 0], [0.34, 0], [0.5, 0.016], [0.84, 0.016]] : [[0, 0], [0.3, 0], [0.45, 0.02], [0.85, 0.02]];
  const o: P2[] = [];
  for (let i = 0; i < n; i++) for (const [t, d] of q) o.push([y0 + ((i + t) / n) * (y1 - y0), d]);
  o.push([y1, 0]);
  return o;
}
function guarda(b: Mb): void {
  // proteção lateral: duas barras entre o pé e os eixos, com a caixa de cozinha e o estepe atrás
  b.use(ALU, 0xc4c8cb).both(() => {
    for (const y of [0.62, 0.9]) b.box(0.03, 0.13, 4.6, 1.2, y, 4.85, 0.008);
    b.use(S.iron, 0x2b2e31);
    for (const z of [2.75, 4.85, 6.95]) b.box(0.05, 0.62, 0.06, 1.16, 0.94, z, 0.006);
  });
  for (const s of [1, -1]) for (const z of [3.4, 4.85, 6.3]) b.decal('reflect', 0.5, 0.05, s * 1.217, 0.9, z, (s * Math.PI) / 2);
}
function bau(b: Mb, front: number, cor: number): void {
  const L = front - BACK;
  const zc = (front + BACK) / 2;
  const T = F + H;
  const W = 1.27;
  const pf = ondas(b, F + 0.06, T - 0.1);
  for (const s of [1, -1])
    b.use(ALU, 0xcfd3d5).surf((u, v) => {
      const k = pf[Math.round(u * (pf.length - 1))];
      return [s * (W + k[1]), k[0], BACK + 0.05 + v * (L - 0.1)];
    }, pf.length - 1, 1, { flip: s < 0, crease: 20 });
  // frente também de onda, com cantoneira
  b.use(ALU, 0xc2c6c9).surf((u, v) => {
    const k = pf[Math.round(u * (pf.length - 1))];
    return [-W + v * W * 2, k[0], front - 0.02 + k[1]];
  }, pf.length - 1, 1, { flip: true, crease: 20 });
  // teto, cantoneiras de cima, de baixo e em pé
  b.use([0.5, 0.4, 0.2, 0.1], 0xdfe2e3).box(W * 2, 0.03, L, 0, T - 0.03, zc, 0.004);
  b.use(ALU, 0xe0e3e5).both(() => b.box(0.07, 0.12, L, W + 0.005, T - 0.05, zc, 0.022).box(0.05, 0.16, L, W + 0.012, F - 0.01, zc, 0.012).box(0.075, H, 0.09, W + 0.005, F + H / 2 - 0.02, front - 0.02, 0.022));
  b.box(W * 2 + 0.06, 0.12, 0.07, 0, T - 0.05, front, 0.02).box(W * 2 + 0.06, 0.16, 0.06, 0, F - 0.01, front, 0.012);
  // batente da porta: moldura pintada
  b.use(S.paint, cor).both(() => b.box(0.1, H, 0.12, W - 0.02, F + H / 2 - 0.02, BACK + 0.05, 0.014));
  b.box(W * 2 + 0.06, 0.14, 0.13, 0, T - 0.05, BACK + 0.05, 0.014).box(W * 2 + 0.06, 0.18, 0.13, 0, F - 0.05, BACK + 0.05, 0.014);
  // por dentro: assoalho de tábua, parede clara, ripas de amarrar e travessas do teto
  b.use(S.wood, 0x8a6238).box(W * 2 - 0.02, 0.05, L - 0.1, 0, F - 0.02, zc, 0.003);
  if (!b.far) {
    for (const s of [1, -1]) b.use([0.75, 0, 0.1, 0.2], 0xc6c9b4).surf((u, v) => [s * (W - 0.012), F + u * (H - 0.09), BACK + 0.12 + v * (L - 0.16)], 1, 1, { flip: s > 0 });
    b.surf((u, v) => [-W + v * W * 2, F + u * (H - 0.09), front - 0.045], 1, 1, { flip: false });
    b.use([0.8, 0, 0.05, 0.1], 0xd9d3c0).surf((u, v) => [-W + u * W * 2, T - 0.06, BACK + 0.12 + v * (L - 0.16)], 1, 1, { flip: false });
    b.use(S.wood, 0xb98d58).both(() => {
      for (const y of [0.42, 0.86, 1.3, 1.74, 2.18]) b.box(0.028, 0.12, L - 0.24, W - 0.03, F + y, zc, 0.004);
    });
    b.fine(() => {
      b.use(ALU, 0xaeb3b6);
      for (let z = BACK + 0.7; z < front - 0.3; z += 1.1) (b.box(W * 2 - 0.02, 0.05, 0.05, 0, T - 0.09, z, 0.006), b.both(() => b.box(0.02, H - 0.1, 0.05, W - 0.022, F + H / 2 - 0.05, z, 0.004)));
    });
  }
  for (const s of [1, -1])
    for (let z = BACK + 0.6; z < front - 0.4; z += 1.5) {
      b.decal('reflect', 0.6, 0.06, s * (W + 0.0385), F - 0.01, z, (s * Math.PI) / 2);
      b.light(K.amber, 0.3).box(0.02, 0.035, 0.07, s * (W + 0.045), F - 0.01, z + 0.7, 0.006);
    }
  for (const x of [-1.1, -0.2, 0, 0.2, 1.1]) b.light(K.red, 0.3).box(0.08, 0.035, 0.02, x, T - 0.05, BACK - 0.02, 0.006);
}
/** folha da porta com dobradiça, borracha e onda; origem na dobradiça, fechada = para dentro (−s) */
function folha(s: number, cor: number): { g: THREE.Group; varoes: THREE.Object3D[] } {
  const g = new THREE.Group();
  // cobre o batente em cima (F + 2,54) e a soleira embaixo (F + 0,04): fechada, não sobra fresta
  const w = 1.297;
  const h = 2.555;
  g.add(part((b) => {
    const pf = ondas(b, 0, h);
    b.use([0.8, 0, 0.1, 0.1], 0x1a1b1d).box(w, h, 0.034, (-s * w) / 2, h / 2, 0.004, 0.004);
    // borracha do meio: a folha da direita passa por cima da junta
    if (s > 0) b.box(0.05, h, 0.012, -w, h / 2, -0.034, 0.003);
    b.use(ALU, 0xcfd3d5).surf((u, v) => {
      const k = pf[Math.round(u * (pf.length - 1))];
      return [-s * (0.03 + v * (w - 0.06)), k[0], -0.02 - k[1] * 0.7];
    }, pf.length - 1, 1, { flip: s > 0, crease: 20 });
    b.use([0.75, 0, 0.1, 0.2], 0xc6c9b4).box(w - 0.04, h - 0.04, 0.012, (-s * w) / 2, h / 2, 0.026, 0);
    b.use(ALU, 0xe0e3e5);
    for (const x of [0.02, w - 0.02]) b.box(0.05, h, 0.03, -s * x, h / 2, -0.024, 0.006);
    for (const y of [0.025, h - 0.025]) b.box(w, 0.05, 0.03, (-s * w) / 2, y, -0.024, 0.006);
    // quatro dobradiças
    b.use(S.steel, 0xb4b9bd);
    for (const y of [0.2, 0.9, 1.6, h - 0.2]) b.box(0.24, 0.07, 0.014, -s * 0.12, y, -0.042, 0.003).cyl(0.02, 0.12, 'y', 0, y, -0.026, 10, 0.004);
    b.decal('reflect', w - 0.12, 0.09, (-s * w) / 2, 0.12, -0.0425, Math.PI);
    void cor;
  }, 34, 0.05));
  const varoes = [0.36, 0.98].map((x, i) => {
    // as alavancas ficam deitadas entre os dois varões, uma acima da outra
    const d = i ? s : -s;
    const ya = i ? 0.94 : 0.78;
    const v = part((b) => {
      b.use([0.3, 0.8, 0.1, 0.1], 0xb9bec2).cyl(0.017, h - 0.05, 'y', 0, h / 2, 0, b.lo ? 6 : 10, 0.003);
      // came nas duas pontas e a alavanca chata, presa no gatilho
      b.use(S.steel, 0x9a9fa3);
      for (const y of [0.045, h - 0.045]) b.box(0.075, 0.04, 0.045, 0, y, 0.008, 0.006);
      b.use([0.35, 0.7, 0.2, 0.1], 0xc9ced2).box(0.44, 0.045, 0.016, d * 0.2, ya, -0.03, 0.005);
      b.fine(() => b.use(S.paint, 0xb3261d).box(0.12, 0.052, 0.02, d * 0.38, ya, -0.031, 0.006));
    }, 20, 0.03);
    v.position.set(-s * x, 0, -0.062);
    g.add(v);
    return v;
  });
  g.add(part((b) => {
    b.use(S.steel, 0x8a8f93);
    for (const x of [0.36, 0.98]) for (const y of [0.35, 1.25, 2.0]) b.box(0.09, 0.05, 0.05, -s * x, y, -0.05, 0.006);
  }, 16, 0.04));
  return { g, varoes };
}
/** altura da tampa de madeira da carga seca */
const TAMPA = 0.6;
const lin = (c: number, k = 1): [number, number, number] => { const q = new THREE.Color(c); return [q.r * k * 2.1, q.g * k * 2.1, q.b * k * 2.1]; };
const sorte = (n: number): number => { const v = Math.sin(n * 91.7 + 13.1) * 43758.5; return v - Math.floor(v); };
/** pranchas de madeira de foto, pintadas: fileiras ao longo de x, com emenda, folga e uma mais gasta que a outra */
function pranchas(comp: number, alt: number, n: number, esp: number, cor: (k: number) => [number, number, number], semente: number, emenda = 3.1): THREE.Object3D {
  return levels((lvl) => {
    const o = new Obra(lvl);
    o.topo = 0.01;
    const m = Math.max(1, Math.round(comp / emenda));
    for (let k = 0; k < n; k++) for (let i = 0; i < m; i++) {
      const h = alt / n;
      const c = cor(k);
      const g = 0.82 + sorte(semente + k * 7 + i) * 0.36;
      const v = Math.floor(sorte(semente + k * 3 + i * 5) * 7) / 7;
      const u = sorte(semente + k + i * 11) * 0.12;
      o.caixa(-comp / 2 + ((i + 0.5) * comp) / m, (k + 0.5) * h, 0, comp / m - 0.008, h - (lvl === 2 ? 0 : 0.018), esp, 'tabua', 'tabua', 'tabua', [c[0] * g, c[1] * g, c[2] * g], 0, [u, v, u + 0.86, v + 0.13]);
    }
    return [o.faz()];
  }, 30);
}
/** tampa inteira de um lado: `n` folhas com ferragem, dobradiça embaixo e trinco. Origem na dobradiça; x ao longo, face de fora em +z */
function tampa(comp: number, n: number, cor: number, semente: number): THREE.Group {
  const g = new THREE.Group();
  const claro = 0xe6dfca;
  const m = pranchas(comp, TAMPA - 0.02, 4, 0.03, (k) => lin(k % 2 ? claro : cor, 0.85), semente, comp / n);
  m.position.y = 0.012;
  g.add(m);
  g.add(part((b) => {
    const w = comp / n;
    for (let i = 0; i < n; i++) {
      const x0 = -comp / 2 + i * w;
      // quadro de ferro de cada folha e as chapas que seguram as pranchas, com parafuso
      b.use(S.paint, cor);
      for (const x of [x0 + 0.03, x0 + w - 0.03]) b.box(0.052, TAMPA, 0.05, x, TAMPA / 2, 0, 0.006);
      b.use(S.iron, 0x33363a);
      for (const t of [0.27, 0.5, 0.73]) {
        const x = x0 + w * t;
        b.box(0.05, TAMPA - 0.03, 0.007, x, TAMPA / 2, 0.019, 0.002);
        b.fine(() => { b.use(S.steel, 0xa7acb0); for (let k = 0; k < 4; k++) b.cyl(0.011, 0.008, 'z', x, 0.085 + k * 0.145, 0.026, 8, 0.002); b.use(S.iron, 0x33363a); });
        // dobradiça: o olhal gira no pino da longarina
        b.cyl(0.016, 0.11, 'x', x, -0.012, 0.012, 8, 0.002);
      }
      // trinco de alavanca na emenda com a folha seguinte
      b.fine(() => b.use(S.steel, 0xb9bec2).box(0.09, 0.05, 0.02, x0 + w - 0.03, TAMPA - 0.12, 0.034, 0.004).bar([x0 + w - 0.06, TAMPA - 0.12, 0.05], [x0 + w - 0.06, TAMPA - 0.26, 0.052], 0.008, 6).ball(0.014, x0 + w - 0.06, TAMPA - 0.27, 0.052, 8));
    }
  }, 30, 0.05));
  return g;
}
function grade(b: Mb, front: number, cor: number): void {
  const L = front - BACK;
  const zc = (front + BACK) / 2;
  const W = 1.27;
  const claro = 0xe6dfca;
  b.use(S.paint, cor).both(() => b.box(0.07, 0.18, L, W + 0.005, F - 0.09, zc, 0.012));
  b.box(W * 2 + 0.08, 0.18, 0.07, 0, F - 0.09, front, 0.012).box(W * 2 + 0.08, 0.18, 0.07, 0, F - 0.09, BACK, 0.012);
  const ripa = (k: number) => b.use([0.62, 0, 0.14, 0.3], new THREE.Color(k % 2 ? claro : cor).multiplyScalar(0.92).getHex());
  // cantoneira onde a tampa trava atrás e na frente
  b.use(S.paint, cor).both(() => b.box(0.07, TAMPA + 0.06, 0.07, W + 0.005, F + TAMPA / 2, BACK + 0.02, 0.008).box(0.07, TAMPA + 0.06, 0.07, W + 0.005, F + TAMPA / 2, front - 0.02, 0.008));
  // cabeceira alta que protege a cabine
  b.use(S.paint, cor);
  for (const x of [-W + 0.02, -0.42, 0.42, W - 0.02]) b.box(0.08, 1.95, 0.08, x, F + 0.95, front - 0.03, 0.01);
  for (let k = 0; k < 11; k++) (ripa(k), b.box(W * 2 + 0.02, 0.115, 0.03, 0, F + 0.1 + k * 0.17, front - 0.085, 0.004));
  b.use(S.paint, cor).box(W * 2 + 0.06, 0.07, 0.1, 0, F + 1.94, front - 0.04, 0.012);
  b.fine(() => {
    b.use(S.iron, 0x2a2c2f);
    for (let i = 0; i < 16; i++) { const z = BACK + 0.4 + (i / 15) * (L - 0.8); b.both(() => b.tube([[W + 0.03, F - 0.17, z], [W + 0.08, F - 0.19, z], [W + 0.09, F - 0.24, z], [W + 0.05, F - 0.26, z]], 0.011, 6, 2)); }
  });
  for (const s of [1, -1])
    for (let z = BACK + 0.7; z < front - 0.4; z += 1.5) {
      b.decal('reflect', 0.6, 0.06, s * (W + 0.0415), F - 0.09, z, (s * Math.PI) / 2);
      b.light(K.amber, 0.3).box(0.02, 0.035, 0.07, s * (W + 0.045), F - 0.09, z + 0.7, 0.006);
    }
}
function florestal(b: Mb, front: number, cor: number): void {
  const zc = (front + BACK) / 2;
  const VERDE = 0x1f7d4c;
  // viga central de caixão e travessas com sapata: aqui não tem assoalho
  b.use(S.paint, cor).box(0.42, 0.13, front - BACK - 0.1, 0, F - 0.03, zc, 0.012);
  b.both(() => b.box(0.06, 0.12, front - BACK - 0.1, 1.17, F - 0.09, zc, 0.01));
  for (const f of FEIXES)
    for (const d of [-1.9, 0, 1.9]) {
      const z = zc + f + d;
      b.use(S.paint, cor).box(2.6, 0.15, 0.2, 0, F + 0.02, z, 0.014);
      b.both(() => b.box(0.15, 0.4, 0.24, 1.26, F + 0.17, z, 0.016).bar([1.2, F + 0.02, z - 0.34], [1.24, F + 0.4, z - 0.08], 0.028, 6));
      // dente que segura a tora
      b.fine(() => { b.use(S.iron, 0x3a3d41); for (const x of [-0.7, -0.35, 0.35, 0.7]) b.box(0.03, 0.05, 0.18, x, F + 0.115, z, 0.004); });
      if (!d) continue;
      b.use(S.paint, VERDE).both(() => b.box(0.075, 2.5, 0.11, 1.245, F + 1.4, z, 0.01).box(0.02, 2.5, 0.155, 1.284, F + 1.4, z, 0.003));
      b.use(S.paint, 0xe0b024).both(() => b.box(0.082, 0.22, 0.16, 1.252, F + 2.56, z, 0.004));
    }
  // grade alta atrás da cabine
  const zf = front - 0.12;
  b.use(S.paint, VERDE).both(() => b.box(0.1, 2.72, 0.1, 1.2, F + 1.32, zf, 0.01));
  b.box(0.08, 2.66, 0.08, 0, F + 1.32, zf, 0.01);
  for (const y of [0.05, 0.93, 1.8, 2.66]) b.box(2.48, 0.08, 0.08, 0, F + y, zf, 0.01);
  if (!b.far) for (let i = -8; i <= 8; i++) if (i) b.box(0.02, 2.6, 0.02, i * 0.138, F + 1.34, zf, 0);
  for (const s of [1, -1]) for (let z = BACK + 0.6; z < front - 0.4; z += 1.5) b.decal('reflect', 0.6, 0.06, s * 1.2015, F - 0.09, z, (s * Math.PI) / 2);
}
/** porta-container: viga, quatro travessas e as travas que entram no canto do container */
export const TRAVAS = [-6.02, 6.02];
function porta(b: Mb, front: number, cor: number): void {
  const zc = (front + BACK) / 2;
  b.use(S.paint, cor).both(() => b.box(0.14, 0.16, front - BACK - 0.05, 0.46, F - 0.03, zc, 0.01));
  for (const q of [...TRAVAS, -2.1, 2.1]) {
    b.use(S.paint, cor).box(2.42, 0.17, 0.2, 0, F - 0.03, zc + q, 0.014);
    if (Math.abs(q) < 5) continue;
    b.both(() => {
      b.use(S.paint, 0xe0b024).box(0.24, 0.2, 0.26, 1.12, F - 0.03, zc + q, 0.012);
      b.use(S.steel, 0xb4b9bd).cyl(0.035, 0.09, 'y', 1.12, F + 0.09, zc + q, 10, 0.012).bar([1.12, F - 0.1, zc + q], [1.3, F - 0.14, zc + q], 0.013, 6);
    });
  }
  for (const s of [1, -1]) for (const q of [...TRAVAS, -2.1, 2.1]) b.decal('reflect', 0.18, 0.06, s * (Math.abs(q) < 5 ? 1.2115 : 1.2415), F - 0.03, zc + q, (s * Math.PI) / 2);
}
const COR: Record<Reta, number> = { porta: 0x2a3d57,  bau: 0xd9dcdd, grade: 0x9c2f22, florestal: 0x23457c };
export function buildReta(tipo: Reta, len: number, cor = COR[tipo]): RetaParts {
  newPlate();
  const root = new THREE.Group();
  const front = len + 0.55;
  root.add(part((b) => {
    frame(b, BACK, front - 0.05, 1.3, AXLES, R, 1.13, true);
    kingpin(b, len, 1.14);
    cartPanel(b, [0, 1.75, front + 0.1]);
    b.mud = { y0: 1.0, y1: 1.9, k: 0.28 };
    (tipo === 'bau' ? bau : tipo === 'grade' ? grade : tipo === 'porta' ? porta : florestal)(b, front, cor);
    b.mud = null;
    guarda(b);
    rear(b, BACK - 0.03, 1.12);
    b.decal('hazard', 2.3, 0.12, 0, 0.5, BACK - 0.043, Math.PI);
  }, 36));
  const wheels = rolling(root, AXLES, R, 0.52, 0.95, 24);
  const legs = landing(len - 1.7, 1.3);
  root.add(legs);
  const low = airAxles(AXLES, R, 0.97, 0.46);
  root.add(low.axle);
  const load = new THREE.Group();
  load.position.set(0, F + (tipo === 'florestal' ? 0.1 : tipo === 'porta' ? 0.06 : 0.005), (front + BACK) / 2);
  root.add(load);
  const out: RetaParts = {
    root, load, wheels, legs, ...low, glad: [0, 1.75, front + 0.1],
    setLoad: (f) => (load.visible = f > 0.01),
    bay: { hw: 1.27, z0: BACK, z1: front, top: F + 0.03, floor: F }, hooks: [],
  };
  if (tipo === 'grade') {
    const L = front - BACK;
    const piso = pranchas(L - 0.08, 2.5, 9, 0.06, () => [1.05, 0.95, 0.85], 40, 3.3);
    piso.rotation.x = -Math.PI / 2;
    piso.position.set(0, F - 0.03, 0);
    const po = new THREE.Group();
    po.add(piso);
    // pranchas ao longo da carreta
    po.rotation.y = Math.PI / 2;
    po.position.set(1.25, 0, (front + BACK) / 2);
    root.add(po);
    const lados = [1, -1].map((s) => {
      const g = tampa(L - 0.12, 4, cor, s * 9 + 20);
      const e = new THREE.Group();
      e.add(g);
      e.rotation.y = (s * Math.PI) / 2;
      e.position.set(s * 1.292, F + 0.012, (front + BACK) / 2);
      root.add(e);
      return g;
    });
    const tras = tampa(2.5, 1, cor, 77);
    const et = new THREE.Group();
    et.add(tras);
    et.rotation.y = Math.PI;
    et.position.set(0, F + 0.012, BACK - 0.03);
    root.add(et);
    lados.push(tras);
    let foi = -1;
    // 0 fechada … 1 caída, encostada embaixo da longarina. Traseira primeiro, depois um lado e o outro
    out.portas = (f) => {
      if (Math.abs(f - foi) < 1e-3) return;
      foi = f;
      lados.forEach((g, i) => {
        const q = Math.max(0, Math.min(1, (f - [0.12, 0.3, 0][i]) / 0.68));
        g.rotation.x = 3.06 * q * q;
      });
    };
    out.portas(0);
  }
  if (tipo === 'bau') {
    const fs = [1, -1].map((s) => {
      const p = folha(s, cor);
      p.g.position.set(s * 1.3, F + 0.02, BACK - 0.037);
      root.add(p.g);
      return { s, ...p };
    });
    let foi = -1;
    let cheio = false;
    const ve = () => (load.visible = cheio && foi > 0.01);
    out.setLoad = (f) => ((cheio = f > 0.01), ve());
    out.portas = (f) => {
      if (Math.abs(f - foi) < 1e-3) return;
      foi = f;
      const solta = Math.min(1, f / 0.16);
      // a folha da direita trava por cima da esquerda: abre primeiro
      fs.forEach(({ s, g, varoes }, i) => {
        const q = Math.max(0, Math.min(1, (f - 0.16 - i * 0.1) / 0.74));
        g.rotation.y = -s * 4.62 * q * q * (3 - 2 * q);
        for (const v of varoes) v.rotation.y = s * 1.45 * solta * (1 - Math.max(0, Math.min(1, (q - 0.55) / 0.3)));
      });
      ve();
    };
    out.portas(0);
  }
  return out;
}
