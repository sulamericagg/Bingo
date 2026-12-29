/* ============================================================
 *  ENFEITES DOS BIOMAS — peças presas na parede do tubo, o bicho (ou coisa) que passa junto e o portal da troca.
 *  Cada forma é feita uma vez ao abrir o jogo e desenhada por instância. Pedras vêm de src/3d/gfx e plantas de src/3d/nature.
 *  Medidas: base em y = 0, cresce para o centro do tubo; -z = para onde o Bloop vai.
 * ============================================================ */
import * as THREE from 'three';
import { rockGeometry } from '../../3d/gfx/procgeo';
import type { ParticleKind } from '../../3d/gfx/particles';
import { natureBanana, natureFern, natureVine } from '../../3d/nature/deco';
import { junta, pinta } from './pecas';
import { RAIO } from './regras';

type G = THREE.BufferGeometry;
export interface Peca {
  geo: G;
  /** planta de src/3d/nature: usa o material dela (folhas, vento) */
  planta?: boolean;
  brilho?: string;
  forca?: number;
  /** tamanho sorteado */
  esc: [number, number];
}
export interface Enfeite {
  pecas: Peca[];
  /** passa voando na hora do acontecimento */
  bicho: Peca;
  /** voa junto com o Bloop ou vem de frente, pelo lado oposto ao dele */
  jeito: 'junto' | 'vem';
  /** poeira do ar: tipo, cor, por segundo, tamanho */
  ar: { k: ParticleKind; cor?: string; n: number; tam: number };
  /** no acontecimento e no portal */
  festa: { k: ParticleKind; cor?: string };
  /** altura do pulo no acontecimento e se o chão treme */
  pulo: number;
  treme?: number;
}

const V2 = (l: number[][]): THREE.Vector2[] => l.map(([x, y]) => new THREE.Vector2(x, y));
/** clareia para cima: dá volume mesmo na luz simples do nível Mínimo */
function sombreia(g: G, cor: string, topo: string): G {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const p = g.getAttribute('position');
  const a = new THREE.Color(cor);
  const b = new THREE.Color(topo);
  const c = new THREE.Color();
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    c.copy(a).lerp(b, (p.getY(i) - min.y) / Math.max(1e-3, max.y - min.y));
    out.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return g;
}

export function fazEnfeites(det: number, tier: number): Enfeite[] {
  const n = (k: number) => Math.max(6, Math.round(k * det));
  const esf = (r: number, s = 18): G => new THREE.SphereGeometry(r, n(s), n(s * 0.7));
  const cil = (a: number, b: number, h: number, s = 14): G => new THREE.CylinderGeometry(a, b, h, n(s)).translate(0, h / 2, 0);
  const torno = (l: number[][], s = 20): G => new THREE.LatheGeometry(V2(l), n(s));
  const tubo = (l: number[][], r: number, seg = 14): G => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(l.map((p) => new THREE.Vector3(p[0], p[1], p[2]))), n(seg), r, n(8), false);
  /** prisma pontudo de cristal, com faces de tons diferentes */
  const cristal = (h: number, r: number, cor: string, topo: string, rx: number, rz: number, x: number, z: number): G => {
    const g = new THREE.LatheGeometry(V2([[r * 0.8, 0], [r, h * 0.68], [0.001, h]]), 6).toNonIndexed();
    g.computeVertexNormals();
    sombreia(g, cor, topo);
    const c = g.getAttribute('color');
    for (let i = 0; i < c.count; i++) {
      const k = 0.7 + 0.45 * ((Math.floor(i / 3) * 7) % 5) / 4;
      c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
    }
    return g.rotateX(rx).rotateZ(rz).translate(x, 0, z);
  };
  const pedra = (r: number, seed: number, a: string, b: string, rough = 0.6): G => {
    const g = rockGeometry({ radius: r, detail: det >= 1 ? 2 : 1, seed, roughness: rough });
    const c = g.getAttribute('color');
    const ao = c ? Array.from({ length: c.count }, (_, i) => c.getX(i)) : null;
    sombreia(g, a, b);
    if (ao) {
      const k = g.getAttribute('color');
      for (let i = 0; i < k.count; i++) k.setXYZ(i, k.getX(i) * ao[i], k.getY(i) * ao[i], k.getZ(i) * ao[i]);
    }
    return g.translate(0, r * 0.4, 0);
  };
  const olho = (x: number, y: number, z: number, r = 0.07): G[] => [pinta(esf(r, 10).translate(x, y, z), '#ffffff'), pinta(esf(r * 0.6, 8).translate(x * 1.06, y, z + Math.sign(z || 1) * r * 0.62), '#10131f')];

  /* ---------- caramelo ---------- */
  const bala = junta([
    sombreia(esf(0.36).scale(1.15, 0.85, 0.85), '#a8520a', '#ffb52e'),
    ...[-1, 1].map((l) => pinta(new THREE.ConeGeometry(0.27, 0.34, n(12), 1, true).rotateZ(l * (Math.PI / 2)).translate(l * 0.52, 0, 0), '#ffe9b8')),
  ]);
  const pudim = junta([
    sombreia(torno([[0.001, 0], [0.5, 0], [0.52, 0.06], [0.4, 0.5], [0.34, 0.56]]), '#e8a93a', '#ffd978'),
    pinta(torno([[0.43, 0.38], [0.42, 0.46], [0.37, 0.58], [0.001, 0.6]]), '#7a3006'),
    ...[0, 1.6, 2.9, 4.4].map((a, i) => pinta(esf(0.07, 8).scale(1, 2 + (i % 2), 0.7).translate(0, 0.36 - (i % 2) * 0.05, 0.42).rotateY(a), '#7a3006')),
  ]);
  /* ---------- lagoa ---------- */
  const vitoria = junta([
    sombreia(torno([[0.001, 0.04], [0.56, 0.04], [0.62, 0.15], [0.6, 0.16], [0.54, 0.075], [0.001, 0.075]], 24), '#0d5a58', '#2f8f86'),
    ...[...Array(8)].map((_, i) => sombreia(esf(0.15, 8).scale(0.55, 0.4, 1.5).rotateX(-0.75).translate(0, 0.2, 0.15).rotateY((i * Math.PI) / 4), '#e06ab4', '#ffd6ee')),
    pinta(esf(0.09, 10).translate(0, 0.22, 0), '#ffd23a'),
  ]);
  const taboa = junta([0, 1, 2].flatMap((i) => {
    const h = 0.8 + i * 0.22;
    const x = (i - 1) * 0.17;
    const g = i * 0.12 - 0.12;
    return [pinta(cil(0.022, 0.03, h, 6).rotateZ(-g).translate(x, 0, 0), '#4d8f6a'), pinta(cil(0.065, 0.065, 0.3, 10).translate(0, h * 0.78, 0).rotateZ(-g).translate(x, 0, 0), '#7a4620')];
  }));
  const pato = junta([
    sombreia(esf(0.34).scale(1, 0.72, 1.2), '#f0a800', '#ffe04a'),
    sombreia(esf(0.21).translate(0, 0.32, -0.2), '#ffc81e', '#ffe768'),
    pinta(esf(0.1, 10).scale(1.1, 0.5, 1.2).translate(0, 0.29, -0.42), '#ff7a12'),
    pinta(new THREE.ConeGeometry(0.14, 0.26, n(8)).rotateX(1.1).translate(0, 0.12, 0.42), '#ffc81e'),
    ...olho(0.1, 0.38, -0.34, 0.04), ...olho(-0.1, 0.38, -0.34, 0.04),
  ]);
  /* ---------- selva ---------- */
  const borboleta = junta([
    pinta(new THREE.CapsuleGeometry(0.05, 0.34, 3, n(8)).rotateX(Math.PI / 2), '#2b1c14'),
    ...[-1, 1].flatMap((l) => [
      sombreia(esf(0.3, 12).scale(1, 0.07, 0.8).translate(l * 0.3, 0, -0.14).rotateZ(l * 0.55), '#1767e0', '#49c6ff'),
      sombreia(esf(0.2, 12).scale(1, 0.07, 0.9).translate(l * 0.24, 0, 0.18).rotateZ(l * 0.45), '#0f48b8', '#2ba0f5'),
      pinta(esf(0.09, 8).scale(1, 0.2, 1).translate(l * 0.38, 0.018, -0.16).rotateZ(l * 0.55), '#ffd84a'),
    ]),
  ]);
  /* ---------- doces ---------- */
  const disco = new THREE.CylinderGeometry(0.38, 0.38, 0.13, n(32), 1).rotateX(Math.PI / 2).toNonIndexed();
  {
    const p = disco.getAttribute('position');
    const c = new Float32Array(p.count * 3);
    const [a, b] = [new THREE.Color('#3f7bff'), new THREE.Color('#fff4e2')];
    for (let i = 0; i < p.count; i += 3) {
      const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
      const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
      const k = Math.floor(((Math.atan2(y, x) / (Math.PI * 2) + 1) * 8) % 8) % 2 ? a : b;
      for (let j = 0; j < 3; j++) c.set([k.r, k.g, k.b], (i + j) * 3);
    }
    disco.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  const pirulito = junta([pinta(cil(0.035, 0.035, 0.75, 8), '#ffffff'), disco.translate(0, 0.98, 0), pinta(new THREE.TorusGeometry(0.38, 0.06, n(8), n(26)).translate(0, 0.98, 0), '#ffc83a')]);
  const casquinha = junta([
    pinta(torno([[0.2, 0], [0.24, 0.05], [0.36, 0.4], [0.33, 0.42], [0.001, 0.4]]), '#d99a4a'),
    sombreia(esf(0.34).translate(0, 0.52, 0), '#b77cf0', '#e2c0ff'),
    sombreia(esf(0.25).translate(0.03, 0.86, 0), '#ffe2a8', '#fff6de'),
    pinta(esf(0.08, 10).translate(0.05, 1.12, 0), '#2f6cf0'),
  ]);
  const rosca = junta([
    pinta(new THREE.TorusGeometry(0.32, 0.165, n(12), n(26)).rotateX(Math.PI / 2), '#d9964a'),
    pinta(new THREE.TorusGeometry(0.32, 0.17, n(12), n(26)).scale(1, 1, 0.8).rotateX(Math.PI / 2).translate(0, 0.045, 0), '#8a5cf0'),
    ...[...Array(9)].map((_, i) => pinta(new THREE.CapsuleGeometry(0.02, 0.07, 2, 6).rotateZ(Math.PI / 2).rotateY(i * 2.1).translate(0.32 + (i % 3) * 0.05 - 0.05, 0.19, 0).rotateY(i * 0.7), ['#ffd23a', '#ffffff', '#3fc0ff'][i % 3])),
  ]);
  /* ---------- gelo ---------- */
  const estalag = junta([[0, 1.15, 0.2, 0, 0], [0.3, 0.7, 0.14, 0.12, 0.1], [-0.27, 0.85, 0.15, -0.1, -0.06], [0.08, 0.5, 0.12, 0.05, 0.3]].map(([x, h, r, g, z]) => sombreia(torno([[r, 0], [r * 0.72, h * 0.3], [r * 0.4, h * 0.65], [0.001, h]], 9).rotateZ(-g).translate(x, 0, z), '#4f9fdc', '#f2fbff')));
  const neve = junta([
    sombreia(esf(0.36).translate(0, 0.28, 0), '#c4dcf0', '#ffffff'),
    sombreia(esf(0.25).translate(0, 0.74, 0), '#d2e6f6', '#ffffff'),
    pinta(new THREE.ConeGeometry(0.045, 0.24, n(8)).rotateX(Math.PI / 2).translate(0, 0.74, 0.34), '#ff8a1e'),
    ...olho(0.09, 0.82, 0.21, 0.035), ...olho(-0.09, 0.82, 0.21, 0.035),
    pinta(new THREE.TorusGeometry(0.22, 0.055, n(8), n(18)).rotateX(Math.PI / 2).translate(0, 0.56, 0), '#2a62d8'),
    pinta(cil(0.27, 0.27, 0.04).translate(0, 0.93, 0), '#1d2b50'), pinta(cil(0.17, 0.18, 0.22).translate(0, 0.95, 0), '#1d2b50'),
  ]);
  const pinguim = junta([
    sombreia(esf(0.3).scale(1, 0.85, 1.35), '#1a2748', '#34508c'),
    pinta(esf(0.27).scale(0.86, 0.8, 1.3).translate(0, -0.055, -0.03), '#f6fbff'),
    pinta(new THREE.ConeGeometry(0.08, 0.18, n(8)).rotateX(-Math.PI / 2).translate(0, 0.05, -0.47), '#ff9a1e'),
    ...[-1, 1].map((l) => pinta(esf(0.18, 10).scale(1.2, 0.18, 0.55).translate(l * 0.36, -0.02, 0.04).rotateZ(l * 0.3), '#1a2748')),
    ...olho(0.12, 0.13, -0.32, 0.045), ...olho(-0.12, 0.13, -0.32, 0.045),
  ]);
  /* ---------- cidade ---------- */
  const poste = junta([
    pinta(torno([[0.16, 0], [0.14, 0.1], [0.045, 0.16], [0.04, 0.95], [0.001, 0.96]], 10), '#3a4a7c'),
    pinta(tubo([[0, 0.9, 0], [0.04, 1.1, 0], [0.2, 1.2, 0], [0.36, 1.14, 0]], 0.035), '#3a4a7c'),
    pinta(torno([[0.001, 0.12], [0.08, 0.1], [0.17, 0], [0.15, 0]], 12).translate(0.38, 1.03, 0), '#3a4a7c'),
    pinta(esf(0.11, 10).translate(0.38, 1.0, 0), '#fff2b0'),
  ]);
  const predio = junta([0, 1].flatMap((k) => {
    const w = k ? 0.34 : 0.46;
    const h = k ? 0.75 : 1.15;
    const x = k ? 0.34 : -0.1;
    const l: G[] = [sombreia(new THREE.BoxGeometry(w, h, w).translate(x, h / 2, k * 0.12), '#1b2450', '#46589c')];
    for (let j = 0; j < (k ? 3 : 5); j++) for (let i = 0; i < 2; i++) if ((i + j * 3 + k) % 4) l.push(pinta(new THREE.PlaneGeometry(w * 0.3, 0.11).translate(x + (i - 0.5) * w * 0.46, 0.18 + j * 0.2, k * 0.12 + w / 2 + 0.006), j % 3 ? '#ffd35a' : '#7fe0ff'));
    return l;
  }));
  const carro = junta([
    sombreia(new THREE.CapsuleGeometry(0.2, 0.5, 4, n(12)).rotateX(Math.PI / 2).scale(1.35, 0.8, 1), '#d88a00', '#ffd22e'),
    pinta(esf(0.22, 14).scale(1.05, 0.75, 1.3).translate(0, 0.14, 0.02), '#9fe6ff'),
    pinta(new THREE.TorusGeometry(0.33, 0.045, n(8), n(22)).rotateX(Math.PI / 2).scale(1, 1, 1.4).translate(0, -0.13, 0), '#38d0ff'),
    ...[-1, 1].map((l) => pinta(esf(0.06, 8).translate(l * 0.15, 0, -0.44), '#fffbe0')),
  ]);
  /* ---------- mar ---------- */
  const coral = junta([
    ...[[0, 0, 0.95], [0.5, 0.6, 0.7], [-0.45, 1.7, 0.75], [0.3, 3.2, 0.55]].flatMap(([x, a, h], i) => {
      const t: G[] = [sombreia(tubo([[0, 0, 0], [x * 0.35, h * 0.5, 0.03], [x * 0.7, h, 0]], 0.085).rotateY(a), '#c2551a', '#ffb14a'), pinta(esf(0.1, 9).translate(x * 0.7, h, 0).rotateY(a), '#ffc872')];
      if (i < 3) t.push(sombreia(tubo([[x * 0.35, h * 0.5, 0.03], [x * 0.35 + 0.2, h * 0.68, 0.1], [x * 0.35 + 0.24, h * 0.88, 0.12]], 0.06, 8).rotateY(a), '#c2551a', '#ffb14a'), pinta(esf(0.07, 8).translate(x * 0.35 + 0.24, h * 0.88, 0.12).rotateY(a), '#ffc872'));
      return t;
    }),
  ]);
  const anemona = junta([
    sombreia(torno([[0.26, 0], [0.22, 0.15], [0.27, 0.3], [0.001, 0.33]]), '#5b2aa8', '#8d55e0'),
    ...[...Array(11)].map((_, i) => {
      const a = i * 2.4;
      const r = 0.05 + (i / 11) * 0.17;
      const l = [[Math.cos(a) * r, 0.3, Math.sin(a) * r], [Math.cos(a) * r * 1.6, 0.52, Math.sin(a) * r * 1.6], [Math.cos(a + 0.4) * r * 2.4, 0.7, Math.sin(a + 0.4) * r * 2.4]];
      return sombreia(tubo(l, 0.04, 6), '#a869f0', '#ffd0f6');
    }),
  ]);
  const peixe = junta([
    sombreia(esf(0.3).scale(0.5, 0.8, 1.2), '#f07800', '#ffc030'),
    pinta(esf(0.305).scale(0.52, 0.8, 0.2).translate(0, 0, -0.08), '#ffffff'),
    pinta(new THREE.ConeGeometry(0.2, 0.28, n(8)).scale(0.25, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.42), '#ff9a18'),
    pinta(esf(0.14, 8).scale(0.2, 1, 1).translate(0, 0.24, 0.05), '#ff9a18'),
    ...olho(0.12, 0.06, -0.24, 0.05), ...olho(-0.12, 0.06, -0.24, 0.05),
  ]);
  /* ---------- vulcão ---------- */
  const basalto = junta([pedra(0.5, 4, '#1a1211', '#5a423a', 0.8), pedra(0.3, 9, '#1a1211', '#4c3730', 0.8).translate(0.48, 0, 0.12), pedra(0.24, 13, '#1a1211', '#4c3730').translate(-0.42, 0, 0.2)]);
  const vulcao = junta([
    sombreia(torno([[0.62, 0], [0.44, 0.24], [0.28, 0.58], [0.2, 0.76], [0.14, 0.72], [0.1, 0.62]], 14), '#241614', '#6a4a3c'),
    pinta(torno([[0.001, 0.7], [0.15, 0.7]].reverse(), 12), '#ffd23a'),
    ...[0.3, 2.3, 4.4].map((a, i) => pinta(tubo([[0, 0.76, 0.18], [0.03, 0.58, 0.3], [-0.03, 0.34, 0.41], [0.02, 0.12 + i * 0.05, 0.53]], 0.045, 8).rotateY(a), '#ff8c12')),
  ]);
  const bomba = junta([pedra(0.34, 21, '#2a1512', '#6a4030', 0.9).translate(0, -0.14, 0), pinta(new THREE.TorusGeometry(0.28, 0.05, n(6), n(16)).rotateX(1.1), '#ffa01e'), pinta(new THREE.TorusGeometry(0.27, 0.04, n(6), n(16)).rotateY(1.2), '#ffcf3a')]);
  /* ---------- cristais ---------- */
  const grupo = (c1: string, c2: string, d1: string, d2: string) => junta([cristal(1.25, 0.17, c1, c2, 0, 0.05, 0, 0), cristal(0.85, 0.13, d1, d2, 0.2, -0.4, 0.16, 0.06), cristal(0.75, 0.12, c1, c2, -0.15, 0.5, -0.16, 0.03), cristal(0.5, 0.1, d1, d2, 0.6, 0.1, 0.02, 0.18)]);
  const gema = junta([cristal(0.42, 0.24, '#1fa8e8', '#d8fbff', 0, 0, 0, 0), cristal(0.42, 0.24, '#1fa8e8', '#7fe4ff', Math.PI, 0, 0, 0)]);
  /* ---------- espaço ---------- */
  const antena = junta([
    pinta(torno([[0.22, 0], [0.2, 0.12], [0.05, 0.18], [0.045, 0.6], [0.001, 0.62]], 12), '#8fa0c4'),
    sombreia(torno([[0.001, 0], [0.24, 0.05], [0.42, 0.2], [0.4, 0.21], [0.22, 0.08], [0.001, 0.03]], 20).rotateX(0.7).translate(0, 0.62, 0.02), '#dfe7f8', '#ffffff'),
    pinta(cil(0.015, 0.02, 0.36, 6).rotateX(0.7).translate(0, 0.63, 0.02), '#8fa0c4'),
    pinta(esf(0.06, 8).translate(0, 0.91, 0.26), '#ffc23a'),
  ]);
  const disc = junta([
    sombreia(torno([[0.001, -0.14], [0.22, -0.13], [0.5, 0], [0.24, 0.1], [0.001, 0.12]], 26), '#7f8fb8', '#e8eefb'),
    sombreia(esf(0.22, 16).scale(1, 0.85, 1).translate(0, 0.1, 0), '#2fb0ff', '#c8f6ff'),
    ...[...Array(8)].map((_, i) => pinta(esf(0.045, 8).translate(0.38, 0.03, 0).rotateY((i * Math.PI) / 4), i % 2 ? '#ffd23a' : '#b06aff')),
  ]);

  const P = (geo: G, esc: [number, number], brilho?: string, forca?: number): Peca => ({ geo, esc, brilho, forca });
  const lod = tier >= 2 ? 0 : 1;
  return [
    { pecas: [P(pudim, [0.9, 1.25]), P(bala, [0.9, 1.2])], bicho: P(bala, [1.1, 1.1]), jeito: 'vem', ar: { k: 'sparks', cor: '#ffcf6a', n: 5, tam: 1 }, festa: { k: 'debris', cor: '#ffb040' }, pulo: 5 },
    { pecas: [P(vitoria, [0.9, 1.3]), P(taboa, [0.9, 1.25])], bicho: P(pato, [1.15, 1.15]), jeito: 'junto', ar: { k: 'splash', n: 7, tam: 0.8 }, festa: { k: 'splash' }, pulo: 6 },
    { pecas: [{ geo: natureFern(9, lod), planta: true, esc: [0.9, 1.3] }, { geo: natureVine(0.9, 1.7, 3, '#4c6a2c').rotateX(Math.PI), planta: true, esc: [0.8, 1.1] }, { geo: natureBanana(1.7, 3, lod), planta: true, esc: [0.6, 0.85] }], bicho: P(borboleta, [1.2, 1.2], '#0a2c66', 0.5), jeito: 'junto', ar: { k: 'leaves', cor: '#d8b860', n: 6, tam: 0.9 }, festa: { k: 'leaves', cor: '#ffd070' }, pulo: 4 },
    { pecas: [P(pirulito, [0.9, 1.25]), P(casquinha, [0.85, 1.2])], bicho: P(rosca, [1.2, 1.2]), jeito: 'vem', ar: { k: 'debris', cor: '#ffd0f4', n: 4, tam: 0.6 }, festa: { k: 'debris', cor: '#ffe6ff' }, pulo: 7 },
    { pecas: [P(estalag, [0.9, 1.4], '#0c3a66', 0.4), P(neve, [0.9, 1.15])], bicho: P(pinguim, [1.2, 1.2]), jeito: 'junto', ar: { k: 'snowpuff', n: 9, tam: 0.3 }, festa: { k: 'snowpuff' }, pulo: 4 },
    { pecas: [P(poste, [0.95, 1.2], '#2a2410', 0.6), P(predio, [0.85, 1.25], '#141a30', 0.8)], bicho: P(carro, [1.15, 1.15], '#3a2600', 0.7), jeito: 'junto', ar: { k: 'sparks', cor: '#7fd8ff', n: 4, tam: 0.9 }, festa: { k: 'sparks', cor: '#ffd860' }, pulo: 4 },
    { pecas: [P(coral, [0.85, 1.25]), P(anemona, [1, 1.4])], bicho: P(peixe, [1.15, 1.15], '#3a1600', 0.5), jeito: 'junto', ar: { k: 'foam', cor: '#bfeaff', n: 8, tam: 0.22 }, festa: { k: 'foam', cor: '#d8f6ff' }, pulo: 5 },
    { pecas: [P(basalto, [0.8, 1.2], '#1c0a04', 0.6), P(vulcao, [0.9, 1.25], '#4a1c04', 0.7)], bicho: P(bomba, [1.1, 1.1], '#6a2a04', 0.9), jeito: 'vem', ar: { k: 'ember', n: 10, tam: 1.3 }, festa: { k: 'fire' }, pulo: 7, treme: 0.55 },
    { pecas: [P(grupo('#4a22c8', '#c8a8ff', '#1470c8', '#a8f0ff'), [0.8, 1.25], '#2a1470', 0.8), P(grupo('#0f86c0', '#c0fbff', '#7a30d8', '#f0c8ff'), [0.7, 1.1], '#0c3a66', 0.8)], bicho: P(gema, [1, 1], '#0a5a90', 0.9), jeito: 'junto', ar: { k: 'sparks', cor: '#9f8cff', n: 6, tam: 1 }, festa: { k: 'sparks', cor: '#9fe8ff' }, pulo: 4 },
    { pecas: [P(junta([pedra(0.46, 31, '#3a3d5c', '#a6abc8', 0.45)]), [0.8, 1.3]), P(antena, [0.95, 1.3])], bicho: P(disc, [1.15, 1.15], '#1a2450', 0.6), jeito: 'junto', ar: { k: 'sparks', cor: '#cfe2ff', n: 5, tam: 1 }, festa: { k: 'sparks', cor: '#c8b0ff' }, pulo: 8 },
  ];
}

/** o anel da troca de bioma: rosca gorda com lâmpadas, tapa o encontro das duas paredes */
export function geoPortal(det: number): G {
  const s = Math.round(48 * det) + 24;
  const l: G[] = [pinta(new THREE.TorusGeometry(RAIO - 0.06, 0.52, Math.max(10, Math.round(16 * det)), s).scale(1, 1, 1.5), '#f4f7ff')];
  for (const z of [0.42, -0.42]) l.push(pinta(new THREE.TorusGeometry(RAIO - 0.5, 0.07, 8, s).translate(0, 0, z), '#ffc83a'));
  for (let i = 0; i < 16; i++) l.push(pinta(new THREE.SphereGeometry(0.17, Math.max(8, Math.round(14 * det)), 8).translate(0, RAIO - 0.6, 0).rotateZ((i * Math.PI) / 8), i % 2 ? '#ffe27a' : '#7fdcff'));
  return junta(l);
}
/** película do portal: ondas claras com a cor do próximo bioma, mais forte na borda (o miolo deixa ver o caminho) */
export function matPelicula(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uC: { value: new THREE.Color() }, uT: { value: 0 }, uF: { value: 0 } },
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 p; uniform vec3 uC; uniform float uT; uniform float uF;
void main(){ float r = length(p) / ${RAIO.toFixed(2)}; float a = atan(p.y, p.x);
float o = 0.5 + 0.5 * sin(r * 26.0 - uT * 7.0 + sin(a * 5.0 + uT * 1.6) * 0.9);
float k = smoothstep(0.35, 1.0, r) * 0.55 + o * 0.22 * smoothstep(0.1, 0.7, r) + 0.05;
gl_FragColor = vec4(mix(uC, vec3(1.0), o * 0.35), k * uF);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
}
