/* ============================================================
 *  TORAS — dois feixes de eucalipto entre fueiros, como sai do mato: cada tora com a sua grossura, o seu tom, um pouco torta,
 *  a ponta serrada em outro lugar. Casca, relevo da casca e corte são fotos (Poly Haven e ambientCG, CC0).
 *  Só quem está por fora tem a casca inteira; do miolo aparece só a ponta. Tudo sai em duas malhas.
 * ============================================================ */
import * as THREE from 'three';
import { S } from '../../3d/model/mats';
import { levels, type Mb, part } from '../../3d/model/mb';
import casca from './tora-casca.webp';
import relevo from './tora-relevo.webp';
import ponta from './tora-ponta.webp';

let MAT: [THREE.Material, THREE.Material] | null = null;
function mats(): [THREE.Material, THREE.Material] {
  if (MAT) return MAT;
  const l = new THREE.TextureLoader();
  const tx = (u: string, cor: boolean) => {
    const t = l.load(u);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    if (cor) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const c = new THREE.MeshLambertMaterial({ map: tx(casca, true), normalMap: tx(relevo, false), vertexColors: true });
  c.normalScale.set(1.5, 1.5);
  return (MAT = [c, new THREE.MeshLambertMaterial({ map: tx(ponta, true), vertexColors: true })]);
}
const h = (n: number): number => { const v = Math.sin(n * 91.7 + 13.1) * 43758.5; return v - Math.floor(v); };
class Malha {
  p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = []; i: number[] = [];
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number, r: number, g: number, b: number): number {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, w); this.c.push(r, g, b);
    return this.p.length / 3 - 1;
  }
  faz(m: THREE.Material): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    const o = new THREE.Mesh(g, m);
    o.castShadow = o.receiveShadow = true;
    return o;
  }
}
const HW = 1.13;
const ALTO = 2.2;
const FEIXES = [-2.36, 2.36];
function toras(lvl: 0 | 1 | 2): THREE.Mesh[] {
  const A = new Malha();
  const B = new Malha();
  const N = [10, 7, 5][lvl];
  const K = [3, 2, 1][lvl];
  const passo = lvl === 2 ? 0.36 : 0.205;
  const L = 4.3;
  FEIXES.forEach((zc, f) => {
    let n = f * 500;
    const nr = Math.floor(ALTO / (passo * 0.86));
    for (let l = 0; l < nr; l++) {
      const topo = l / (nr - 1);
      const w = HW * (topo > 0.7 ? 1 - (topo - 0.7) * 1.5 : 1);
      const k = Math.max(1, Math.floor((w * 2 - (l % 2 ? passo / 2 : 0)) / passo));
      for (let i = 0; i < k; i++) {
        n++;
        const r = passo * (0.42 + h(n) * 0.12);
        const x0 = (i - (k - 1) / 2) * passo + (h(n + 0.3) - 0.5) * 0.04;
        const y0 = 0.13 + passo * 0.5 + l * passo * 0.86 + (h(n + 0.6) - 0.5) * 0.03;
        const fim = [zc - L / 2 + (h(n + 0.1) - 0.5) * 0.5, zc + L / 2 + (h(n + 0.8) - 0.5) * 0.5];
        const fora = l === 0 || i === 0 || i === k - 1 || topo > 0.62;
        const tom = 0.75 + h(n + 0.7) * 0.75;
        const quente = 1.04 + h(n + 0.4) * 0.2;
        // a cor entra já no espaço linear da conta
        const cor = [tom * quente, tom, tom / quente];
        const bx = (h(n + 0.45) - 0.5) * 0.07;
        const by = (h(n + 0.52) - 0.5) * 0.035;
        const gira = h(n + 0.33) * 6.28;
        // contorno não é redondo perfeito
        const raio = (a: number, t: number) => r * (1.03 - t * 0.12) * (1 + 0.045 * Math.sin(a * 2 + gira) + 0.03 * Math.sin(a * 3 + n + t * 2));
        const meio = (t: number): [number, number] => [x0 + bx * Math.sin(t * Math.PI), y0 + by * Math.sin(t * Math.PI)];
        const tubo = (t0: number, t1: number, seg: number) => {
          for (let s = 0; s <= seg; s++) {
            const t = t0 + ((t1 - t0) * s) / seg;
            const [cx, cy] = meio(t);
            const z = fim[0] + (fim[1] - fim[0]) * t;
            for (let j = 0; j <= N; j++) {
              const a = (j / N) * Math.PI * 2;
              const q = raio(a, t);
              const c = Math.cos(a);
              const e = Math.sin(a);
              // o vão entre as toras é escuro
              const luz = (fora ? 1 : 0.5) * (0.62 + 0.38 * Math.min(1, Math.max(0, e * 0.6 + 0.6)));
              const v = A.v(cx + c * q, cy + e * q, z, c, e, 0, j / N + n * 0.37, t * 3.4 + n * 0.71, cor[0] * luz, cor[1] * luz, cor[2] * luz);
              if (s && j) A.i.push(v, v - 1, v - N - 2, v, v - N - 2, v - N - 1);
            }
          }
        };
        if (fora) tubo(0, 1, K);
        else (tubo(0, 0.09, 1), tubo(0.91, 1, 1));
        // pontas serradas: uma das quatro fotos, girada
        const qual = Math.floor(h(n + 0.21) * 4);
        const claro = 0.78 + h(n + 0.57) * 0.34;
        for (const t of [0, 1]) {
          const [cx, cy] = meio(t);
          const nz = t ? 1 : -1;
          const uv = (d: number, a: number): [number, number] => [((qual % 2) + 0.5 + Math.cos(a + gira) * d * 0.485) / 2, ((qual >> 1) + 0.5 + Math.sin(a + gira) * d * 0.485) / 2];
          const c0 = B.v(cx, cy, fim[t], 0, 0, nz, ...uv(0, 0), claro, claro, claro);
          for (let j = 0; j <= N; j++) {
            const a = (j / N) * Math.PI * 2;
            const q = raio(a, t);
            const v = B.v(cx + Math.cos(a) * q, cy + Math.sin(a) * q, fim[t], 0, 0, nz, ...uv(1, a), claro * 0.86, claro * 0.86, claro * 0.86);
            if (j) t ? B.i.push(c0, v - 1, v) : B.i.push(c0, v, v - 1);
          }
        }
      }
    }
  });
  const [ma, mb] = mats();
  return [A.faz(ma), B.faz(mb)];
}
/** fueiros verdes de ponta amarela, travessas, cintas com catraca e a grade alta que protege a cabine */
function ferragem(b: Mb): void {
  const VERDE = 0x1f7d4c;
  for (const zc of FEIXES) {
    for (const z of [zc - 1.35, zc + 1.35]) {
      b.use(S.paint, 0x23457c).box(2.52, 0.13, 0.18, 0, 0.065, z, 0.012);
      b.both(() => b.box(0.13, 0.34, 0.2, 1.24, 0.17, z, 0.014));
      b.use(S.paint, VERDE).both(() => b.box(0.07, 2.5, 0.11, 1.225, 1.27, z, 0.01).box(0.02, 2.5, 0.15, 1.262, 1.27, z, 0.003));
      b.use(S.paint, 0xe0b024).both(() => b.box(0.076, 0.2, 0.156, 1.232, 2.55, z, 0.004));
    }
    for (const dz of [-0.45, 0.45]) {
      const z = zc + dz;
      const arco: [number, number][] = [[1.26, 0.02], [1.17, 1.55], [0.95, 2.12], [0.4, 2.36], [-0.4, 2.36], [-0.95, 2.12], [-1.17, 1.55], [-1.26, 0.02]];
      b.use(S.plastic, 0xd9601c);
      for (let i = 1; i < arco.length; i++) {
        const [xa, ya] = arco[i - 1];
        const [xb, yb] = arco[i];
        b.surf((u, v) => [xa + (xb - xa) * u, ya + (yb - ya) * u, z - 0.035 + v * 0.07], 1, 1, { two: 0.004 });
      }
      b.fine(() => b.use(S.steel, 0xb4b9bd).box(0.05, 0.2, 0.09, 1.25, 0.42, z, 0.01).box(0.09, 0.03, 0.11, 1.27, 0.5, z, 0.006));
    }
  }
  b.use(S.paint, VERDE);
  b.both(() => b.box(0.09, 2.72, 0.09, 1.16, 1.36, 4.98, 0.01).bar([1.16, 1.7, 4.98], [1.16, 0.03, 5.36], 0.03, 8));
  b.box(0.07, 2.66, 0.07, 0, 1.36, 4.98, 0.01);
  for (const y of [0.1, 0.96, 1.82, 2.68]) b.box(2.4, 0.075, 0.075, 0, y, 4.98, 0.01);
  if (!b.far) for (let i = -8; i <= 8; i++) if (i) b.box(0.018, 2.54, 0.018, i * 0.135, 1.38, 4.98, 0);
}
export function buildToras(): THREE.Group {
  const g = part(ferragem, 30, 0.12);
  g.add(levels((l) => toras(l), 30));
  return g;
}
