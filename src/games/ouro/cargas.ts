/* ============================================================
 *  CARGAS SECAS — sacaria, caixaria, fruta, sofá, tijolo, caixote, geladeira e brinquedo, com foto de verdade em tudo.
 *  Uma textura só (16 quadros: papelão, juta, ráfia, tábua, tijolo, fruta, tecido, isopor) e uma malha só por carga.
 *  Fotos CC0: Poly Haven (hessian_230, rough_linen, plywood, wood_table, wooden_rough_planks) e ambientCG (Cardboard002).
 * ============================================================ */
import * as THREE from 'three';
import { S } from '../../3d/model/mats';
import { levels, type Mb, part } from '../../3d/model/mb';
import cor from './carga-cor.webp';
import relevo from './carga-relevo.webp';

const Q = { papelao: 0, remedio: 1, farmacia: 2, brinquedo: 3, tampa: 4, juta: 5, rafia: 6, tabua: 7, ripa: 8, compensado: 9, furos: 10, lado: 11, fruta: 12, tecido: 13, isopor: 14, filme: 15 } as const;
type Quadro = keyof typeof Q;
let MAT: THREE.Material | null = null;
function mat(): THREE.Material {
  if (MAT) return MAT;
  const l = new THREE.TextureLoader();
  const map = l.load(cor);
  const normalMap = l.load(relevo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = normalMap.anisotropy = 4;
  const m = new THREE.MeshLambertMaterial({ map, normalMap, vertexColors: true });
  m.normalScale.set(1.3, 1.3);
  return (MAT = m);
}
const h = (n: number): number => { const v = Math.sin(n * 12.9898 + 4.137) * 43758.5453; return v - Math.floor(v); };
type V3 = [number, number, number];
const _c = new THREE.Color();
const BRANCO: V3 = [1, 1, 1];
const tinta = (hex: number, k = 1): V3 => (_c.setHex(hex), [_c.r * k, _c.g * k, _c.b * k]);
const tom = (t: V3, k: number): V3 => [t[0] * k, t[1] * k, t[2] * k];

export class Obra {
  private p: number[] = [];
  private n: number[] = [];
  private u: number[] = [];
  private c: number[] = [];
  private i: number[] = [];
  /** chão da peça e altura toda, para escurecer embaixo */
  topo = 1.6;
  constructor(readonly lvl: 0 | 1 | 2) {}
  private v(x: number, y: number, z: number, n: V3, q: Quadro, u: number, w: number, t: V3): number {
    const k = Q[q];
    const e = 0.018;
    const luz = 0.6 + 0.4 * Math.min(1, y / this.topo + 0.25);
    this.p.push(x, y, z);
    this.n.push(...n);
    this.u.push(((k % 4) + e + u * (1 - 2 * e)) / 4, 1 - (Math.floor(k / 4) + e + (1 - w) * (1 - 2 * e)) / 4);
    this.c.push(t[0] * luz, t[1] * luz, t[2] * luz);
    return this.p.length / 3 - 1;
  }
  /** caixa girada `g` em volta de y; `fr` = quadro das faces ±z, `la` = das ±x, `to` = de cima; `q` = quina quebrada (m) */
  caixa(x: number, y: number, z: number, w: number, a: number, d: number, fr: Quadro, la: Quadro = fr, to: Quadro = fr, t: V3 = BRANCO, g = 0, corte: [number, number, number, number] = [0, 0, 1, 1]): void {
    const c = Math.cos(g);
    const s = Math.sin(g);
    const face = (n: V3, o: V3, ux: V3, uy: V3, q: Quadro) => {
      const N: V3 = [n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c];
      const id = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
        const lx = o[0] + (ux[0] * i + uy[0] * j);
        const ly = o[1] + (ux[1] * i + uy[1] * j);
        const lz = o[2] + (ux[2] * i + uy[2] * j);
        return this.v(x + lx * c + lz * s, y + ly, z - lx * s + lz * c, N, q, corte[0] + ((i + 1) / 2) * (corte[2] - corte[0]), corte[1] + ((j + 1) / 2) * (corte[3] - corte[1]), t);
      });
      this.i.push(id[0], id[1], id[2], id[0], id[2], id[3]);
    };
    const [W, H, D] = [w / 2, a / 2, d / 2];
    face([0, 0, 1], [0, 0, D], [W, 0, 0], [0, H, 0], fr);
    face([0, 0, -1], [0, 0, -D], [-W, 0, 0], [0, H, 0], fr);
    face([1, 0, 0], [W, 0, 0], [0, 0, -D], [0, H, 0], la);
    face([-1, 0, 0], [-W, 0, 0], [0, 0, D], [0, H, 0], la);
    face([0, 1, 0], [0, H, 0], [W, 0, 0], [0, 0, -D], to);
  }
  /** bloco estofado: cantos redondos, faces estufadas. Serve para saco, almofada e braço de sofá */
  fofo(x: number, y: number, z: number, w: number, a: number, d: number, q: Quadro, t: V3, o: { g?: number; canto?: number; semente?: number; mole?: number; tomba?: number } = {}): void {
    const nu = [20, 12, 8][this.lvl];
    const nv = [10, 6, 4][this.lvl];
    const e = o.canto ?? 0.32;
    const m = o.mole ?? 0;
    const k = o.semente ?? 0;
    const sg = (v: number, p: number) => Math.sign(v) * Math.abs(v) ** p;
    const c = Math.cos(o.g ?? 0);
    const s = Math.sin(o.g ?? 0);
    const ponto = (i: number, j: number): V3 => {
      const A = (i / nu) * Math.PI * 2;
      const B = (j / nv - 0.5) * Math.PI;
      const cb = Math.abs(Math.cos(B)) ** e;
      let lx = sg(Math.cos(A), e) * cb;
      let ly = sg(Math.sin(B), e * 1.15);
      let lz = sg(Math.sin(A), e) * cb;
      if (m) {
        // saco: cheio no meio, murcho nas pontas costuradas, e cada um cedeu de um lado
        const murcha = 1 - 0.42 * m * Math.abs(lx) ** 5;
        ly *= murcha;
        lz *= 1 - 0.1 * m * Math.abs(lx) ** 4 + 0.07 * m * Math.sin(lx * 3 + k);
        ly += m * 0.16 * Math.sin(lx * 2.3 + k * 1.7) * (0.5 + 0.5 * ly) + m * 0.09 * Math.cos(lz * 3.1 + k * 2.3);
        lx *= 1 + 0.05 * m * Math.sin(lz * 2.7 + k * 3.1);
      }
      lx *= w / 2;
      ly *= a / 2;
      lz *= d / 2;
      ly += lx * (o.tomba ?? 0);
      return [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
    };
    const base = this.p.length / 3;
    const P: V3[][] = [];
    for (let j = 0; j <= nv; j++) P.push(Array.from({ length: nu + 1 }, (_, i) => ponto(i, j)));
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const a0 = P[j][(i + 1) % nu];
        const a1 = P[j][(i - 1 + nu) % nu];
        const b0 = P[Math.min(nv, j + 1)][i];
        const b1 = P[Math.max(0, j - 1)][i];
        const ex = [a0[0] - a1[0], a0[1] - a1[1], a0[2] - a1[2]];
        const ey = [b0[0] - b1[0], b0[1] - b1[1], b0[2] - b1[2]];
        let N: V3 = [ey[1] * ex[2] - ey[2] * ex[1], ey[2] * ex[0] - ey[0] * ex[2], ey[0] * ex[1] - ey[1] * ex[0]];
        const l = Math.hypot(...N);
        N = j === 0 ? [0, -1, 0] : j === nv ? [0, 1, 0] : l > 1e-9 ? [N[0] / l, N[1] / l, N[2] / l] : [0, 1, 0];
        const p = P[j][i];
        // a estampa cai por cima, no sentido do comprimento
        const dx = p[0] - x;
        const dz = p[2] - z;
        const lx = (dx * c - dz * s) / w + 0.5;
        const lz = (dx * s + dz * c) / d + 0.5;
        const lado = Math.min(1, Math.max(0, 0.5 + (p[1] - y) / a));
        const u = Math.min(1, Math.max(0, m ? lx : Math.abs(N[0] * c - N[2] * s) > 0.7 ? lz : lx));
        // no saco o pano dá a volta inteira: conta o ângulo em torno do comprimento, sem amontoar trama no lado
        const volta = 0.5 - Math.atan2((lz - 0.5) * d, p[1] - y + a * 0.12) / (Math.PI * 2);
        const v = Math.min(1, Math.max(0, m ? volta : Math.abs(N[1]) > 0.7 ? lz : lado));
        // a dobra de baixo e o encontro com o vizinho ficam escuros
        const f = 0.55 + 0.45 * Math.min(1, lado * 1.7);
        this.v(p[0], p[1], p[2], N, q, u, v, tom(t, f));
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        // a emenda do pano fica embaixo do saco, escondida
        const a0 = base + j * (nu + 1) + i;
        const b0 = a0 + nu + 1;
        this.i.push(a0, b0, b0 + 1, a0, b0 + 1, a0 + 1);
      }
  }
  /** ponta de tijolo virada para ±x: seis furos fundos (2 × 3). `w` ao longo de z, `a` de altura, `f` de fundura */
  furado(x: number, y: number, z: number, s: number, w: number, a: number, f: number, t: V3): void {
    const q = (p: V3[], n: V3, c: V3, u0 = 0.55, v0 = 0.06, u1 = 0.95, v1 = 0.3) => {
      const uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
      const id = p.map((k, i) => this.v(k[0], k[1], k[2], n, 'lado', uv[i][0], uv[i][1], c));
      s > 0 ? this.i.push(id[0], id[1], id[2], id[0], id[2], id[3]) : this.i.push(id[0], id[2], id[1], id[0], id[3], id[2]);
    };
    // no plano: `k` corre no sentido que deixa a face para fora
    const P = (k: number, v: number, d = 0): V3 => [x - s * d, y + v, z - k];
    const face: V3 = [s, 0, 0];
    const m = w * 0.085;
    const fw = (w - m * 3) / 2;
    const fa = (a - m * 4) / 3;
    const W = w / 2;
    const H = a / 2;
    for (let i = 0; i < 3; i++) { const k = -W + i * (fw + m); q([P(k, -H), P(k + m, -H), P(k + m, H), P(k, H)], face, t); }
    for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) { const k = -W + m + i * (fw + m); const v = -H + j * (fa + m); q([P(k, v), P(k + fw, v), P(k + fw, v + m), P(k, v + m)], face, t); }
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) {
      const k0 = -W + m + i * (fw + m);
      const k1 = k0 + fw;
      const v0 = -H + m + j * (fa + m);
      const v1 = v0 + fa;
      q([P(k0, v0), P(k1, v0), P(k1, v0, f), P(k0, v0, f)], [0, 1, 0], tom(t, 0.55));
      q([P(k0, v1, f), P(k1, v1, f), P(k1, v1), P(k0, v1)], [0, -1, 0], tom(t, 0.22));
      q([P(k0, v0), P(k0, v0, f), P(k0, v1, f), P(k0, v1)], [0, 0, -1], tom(t, 0.4));
      q([P(k1, v0, f), P(k1, v0), P(k1, v1), P(k1, v1, f)], [0, 0, 1], tom(t, 0.4));
      q([P(k0, v0, f), P(k1, v0, f), P(k1, v1, f), P(k0, v1, f)], face, tom(t, 0.09));
    }
    // lados do tijolo que saiu do alinhamento
    q([P(W, -H), P(W, -H, f), P(W, H, f), P(W, H)], [0, 0, -1], tom(t, 0.5));
    q([P(-W, -H, f), P(-W, -H), P(-W, H), P(-W, H, f)], [0, 0, 1], tom(t, 0.5));
    q([P(-W, H), P(W, H), P(W, H, f), P(-W, H, f)], [0, 1, 0], tom(t, 0.9));
  }
  /** palete de ripa */
  palete(x: number, z: number, w: number, d: number): void {
    const t = (k: number) => tom([0.92, 0.88, 0.82], 0.75 + h(x * 7 + z * 3 + k) * 0.4);
    if (this.lvl === 2) return this.caixa(x, 0.07, z, w, 0.14, d, 'ripa', 'ripa', 'tabua', t(0));
    for (let i = 0; i < 6; i++) this.caixa(x, 0.128, z - d / 2 + (d / 6) * (i + 0.5), w, 0.024, d / 6 - 0.03, 'ripa', 'ripa', 'ripa', t(i), 0, [0, 0.1 * i, 1, 0.1 * i + 0.25]);
    for (const q of [-1, 0, 1]) for (const r of [-1, 0, 1]) this.caixa(x + q * (w / 2 - 0.06), 0.07, z + r * (d / 2 - 0.07), 0.11, 0.09, 0.13, 'compensado', 'compensado', 'compensado', t(9 + q + r * 3));
    for (const q of [-1, 0, 1]) this.caixa(x + q * (w / 2 - 0.06), 0.013, z, 0.11, 0.024, d, 'ripa', 'ripa', 'ripa', t(20 + q), 0, [0, 0.4, 1, 0.6]);
  }
  faz(): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat());
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}
/** cinta de carga: fita com as duas listras, quina protegida, catraca com alavanca e gancho na longarina da carreta */
function cinta(b: Mb, z: number, hw: number, a: number, dentro = false, c = 0xd9641e): void {
  const e = 0.05;
  // na carga seca prende na longarina por fora; no baú, na ripa da parede
  const px = dentro ? 1.215 : 1.332;
  const py = dentro ? 0.44 : -0.2;
  // sobe pela beira da carreta, dobra por cima da tampa de ripa e só então vai para a carga
  const volta: [number, number][] = dentro ? [[px, py]] : [[px, py], [px, 0.585], [px - 0.012, 0.602], [1.236, 0.602], [1.228, 0.612]];
  const arco: [number, number][] = [...volta, [hw + 0.012, a - e - 0.02], [hw - e * 0.4, a + 0.004], [hw - e * 2, a + 0.014], [-hw + e * 2, a + 0.014], [-hw + e * 0.4, a + 0.004], [-hw - 0.012, a - e - 0.02], ...volta.map(([x, y]) => [-x, y] as [number, number]).reverse()];
  // a perna que sobe leva dobras no meio: frouxa, ela faz barriga
  if (!b.far) for (const i of [arco.length - volta.length, volta.length]) arco.splice(i, 0, ...[1, 2, 3, 4].map((q): [number, number] => [arco[i - 1][0] + ((arco[i][0] - arco[i - 1][0]) * q) / 5, arco[i - 1][1] + ((arco[i][1] - arco[i - 1][1]) * q) / 5]));
  const fita = (z0: number, z1: number, cor: number, fora: number) => {
    b.use([0.78, 0, 0.12, 0.1], cor);
    for (let i = 1; i < arco.length; i++) {
      const [xa, ya] = arco[i - 1];
      const [xb, yb] = arco[i];
      const l = Math.hypot(xb - xa, yb - ya) || 1;
      const nx = ((yb - ya) / l) * fora * (xa + xb > 0 ? 1 : 1);
      const ny = (-(xb - xa) / l) * fora;
      b.surf((u, v) => [xa + (xb - xa) * u + Math.abs(nx) * Math.sign(xa + xb), ya + (yb - ya) * u + Math.abs(ny), z + z0 + v * (z1 - z0)], 1, 1, { two: 0.003 });
    }
  };
  fita(-0.03, 0.03, c, 0);
  b.fine(() => {
    for (const q of [-0.017, 0.011]) fita(q, q + 0.006, 0x2a1a12, 0.002);
    // protetor de quina
    b.use(S.plastic, 0x25282b).both(() => b.box(0.045, 0.13, 0.14, hw - 0.012, a - 0.055, z, 0.006).box(0.13, 0.018, 0.14, hw - 0.05, a + 0.004, z, 0.004));
    // catraca: corpo em U, carretel, alavanca aberta e a ponta da fita sobrando
    const t = 0.3;
    const x = dentro ? px + (hw + 0.012 - px) * t + 0.022 : px + 0.02;
    const y = dentro ? py + (a - 0.07 - py) * t : 0.26;
    b.use(S.steel, 0xb7bcc0).box(0.012, 0.2, 0.014, x, y, z - 0.041, 0.002).box(0.012, 0.2, 0.014, x, y, z + 0.041, 0.002).box(0.03, 0.05, 0.096, x, y - 0.085, z, 0.006);
    b.cyl(0.026, 0.09, 'z', x + 0.012, y + 0.02, z, 10, 0.003).bar([x + 0.012, y + 0.02, z - 0.04], [x + 0.075, y + 0.17, z - 0.04], 0.007, 6).bar([x + 0.012, y + 0.02, z + 0.04], [x + 0.075, y + 0.17, z + 0.04], 0.007, 6).cyl(0.012, 0.09, 'z', x + 0.077, y + 0.172, z, 8, 0.003);
    b.use([0.78, 0, 0.12, 0.1], c).box(0.004, 0.34, 0.05, x + 0.02, y - 0.24, z, 0, 0.04);
    // gancho dos dois lados
    b.use(S.steel, 0xa9aeb2).both(() => b.tube([[px, py + 0.05, z], [px + 0.004, py - 0.02, z], [px - 0.012, py - 0.055, z], [px - 0.045, py - 0.05, z], [px - 0.05, py - 0.015, z]], 0.008, 6, 3));
  });
}
/** corda de amarrar nas ripas do baú: segura a última fileira */
function trava(b: Mb, z: number, ys: number[]): void {
  for (const y of ys) b.use([0.78, 0, 0.12, 0.1], 0xd9641e).box(2.46, 0.05, 0.006, 0, y, z, 0.001).use(S.steel, 0xb7bcc0).box(0.2, 0.07, 0.03, 0.4, y, z - 0.012, 0.006);
}
/** carga em fileiras soltas (filhos com userData.fila): a empilhadeira traz uma por vez */
const monta = (n: number, faz: (o: Obra, i: number) => void, amarra: (b: Mb) => void, topo = 1.6) => (): THREE.Object3D => {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const f = levels((l) => {
      const o = new Obra(l);
      o.topo = topo;
      faz(o, i);
      return [o.faz()];
    }, 30);
    f.userData.fila = i;
    g.add(f);
  }
  const a = part(amarra, 30, 0.05);
  a.userData.amarra = true;
  a.scale.x = -1; // catraca do lado do acostamento
  g.add(a);
  return g;
};
/** só este lado da fileira (0 = +x, 1 = −x; −1 = os dois) */
let so = -1;
/** um palete por viagem: cada fileira vira duas levas, uma de cada lado */
const avulsa = (n: number, faz: (o: Obra, i: number) => void, amarra: (b: Mb) => void, topo = 1.6) => {
  const m = monta(n * 2, (o, i) => {
    so = i & 1 ? 0 : 1;
    faz(o, i >> 1);
    so = -1;
  }, amarra, topo);
  return (): THREE.Object3D => {
    const g = m();
    for (const c of g.children) if (c.userData.fila !== undefined) c.userData.lado = c.userData.fila & 1 ? 1 : -1;
    return g;
  };
};
/** sete fileiras de dois paletes */
const NF = 7;
const filaZ = (r: number) => (r - (NF - 1) / 2) * 1.62;
const paletes = (o: Obra, r: number, fn: (x: number, z: number, i: number) => void): void => {
  for (const q of so < 0 ? [0, 1] : [so]) {
    const x = q ? -0.61 : 0.61;
    const z = filaZ(r);
    o.palete(x, z, 1.18, 1.42);
    fn(x, z, r * 2 + q);
  }
};
const cintas = (hw: number, a: number, dois = false, cor?: number) => (b: Mb): void => {
  for (let r = 0; r < NF; r++) for (const d of dois ? [-0.36, 0.36] : [0]) cinta(b, filaZ(r) + d, hw, a, false, cor);
};

/** sacaria: cinco por camada, trançados (três de um lado, dois do outro), como se empilha de verdade */
export const racao = avulsa(NF, (o, r) => paletes(o, r, (x, z, i) => {
  const A = 0.185;
  const tipo: Quadro = Math.floor(i / 2) % 3 === 1 ? 'rafia' : 'juta';
  for (let l = 0; l < 8; l++) {
    const vira = l % 2 ? 1 : -1;
    for (let k = 0; k < 5; k++) {
      const n = i * 91 + l * 7 + k;
      const tres = k < 3;
      const px = tres ? (k - 1) * 0.385 : (k === 3 ? -1 : 1) * 0.29;
      const pz = (tres ? -0.33 : 0.41) * vira;
      const g = (tres ? Math.PI / 2 : 0) + (h(n) - 0.5) * 0.1 + (h(n + 0.5) > 0.5 ? Math.PI : 0);
      o.fofo(x + px + (h(n + 0.1) - 0.5) * 0.05, 0.235 + l * A, z + pz + (h(n + 0.2) - 0.5) * 0.05, tres ? 0.72 : 0.6, A * 1.28, 0.42, tipo, tom([1, 0.99, 0.97], 0.84 + h(n + 0.3) * 0.3), { g, canto: 0.5, mole: 1, semente: n % 17, tomba: (h(n + 0.4) - 0.5) * 0.07 });
    }
  }
}), cintas(1.2, 1.7, true), 1.7);
/** caixaria no palete: cada caixa com a sua folga; o rótulo sai para fora */
const caixaria = (fr: Quadro, cores: number[], outra: Quadro, nl: number, a: number, chance = 0.8) => (o: Obra, r: number): void => {
  paletes(o, r, (x, z, i) => {
    const s = x > 0 ? 1 : -1;
    if (o.lvl === 2) return o.caixa(x, 0.14 + (nl * a) / 2, z, 1.14, nl * a, 1.38, outra, fr, 'tampa', tinta(cores[i % cores.length]));
    for (let l = 0; l < nl; l++)
      for (let k = 0; k < 6; k++) {
        const n = i * 53 + l * 11 + k;
        const c = tom(tinta(cores[Math.floor((fr === 'brinquedo' ? h(i + l * 0.37 + (k >> 1) * 0.11) : h(n)) * cores.length)]), 0.86 + h(n + 0.7) * 0.22);
        const q = h(n + 0.4) < chance ? fr : outra;
        o.caixa(x + (k % 2 ? 0.285 : -0.285) + (h(n + 0.1) - 0.5) * 0.016, 0.14 + (l + 0.5) * a, z + ((k >> 1) - 1) * 0.462 + (h(n + 0.2) - 0.5) * 0.016, 0.562, a - 0.006, 0.452, q, q, 'tampa', c, (h(n + 0.3) - 0.5) * 0.02 * s);
      }
  });
};
export const remedio = avulsa(NF, caixaria('remedio', [0xffffff, 0xf4ece0, 0xffffff], 'papelao', 5, 0.35, 0.84), (b) => trava(b, filaZ(0) - 0.72, [0.86, 1.5]), 1.9);
export const brinquedo = avulsa(NF, caixaria('brinquedo', [0xe8a33a, 0x4f9fce, 0xd96a55, 0x76b562, 0xffffff, 0xb28ac9], 'papelao', 4, 0.43, 0.86), (b) => trava(b, filaZ(0) - 0.72, [0.86, 1.5]), 1.9);
/** fruta em caixa de ripa: quatro andares, vão entre as ripas mostrando a fruta, monte por cima */
export const fruta = avulsa(NF, (o, r) => {
  const F = [0xf08a24, 0xd43a2a, 0x8fbf3c, 0xf2c83a, 0xe8632a, 0xf08a24];
  paletes(o, r, (x, z, i) => {
    const c = F[(Math.floor(i / 2) * 2 + (i % 2)) % F.length];
    const A = 0.29;
    const N = 5;
    for (let l = 0; l < N; l++)
      for (let k = 0; k < 4; k++) {
        const n = i * 37 + l * 5 + k;
        const px = x + (k % 2 ? 0.29 : -0.29) + (h(n) - 0.5) * 0.02;
        const pz = z + (k > 1 ? 0.345 : -0.345) + (h(n + 0.1) - 0.5) * 0.02;
        const y = 0.14 + l * A;
        const t = tom(tinta(c), 0.9 + h(n + 0.2) * 0.25);
        const q = h(n + 0.6) * 0.3;
        o.caixa(px, y + A * 0.44, pz, 0.53, A * 0.82, 0.64, 'fruta', 'fruta', 'fruta', tom(t, l === N - 1 ? 1 : 0.62), 0, [q, q, q + 0.62, q + (l === N - 1 ? 0.7 : 0.3)]);
        const lin = h(n + 0.3) * 0.7;
        const w = tom([1.05, 1, 0.92], 0.82 + h(n + 0.5) * 0.36);
        if (o.lvl < 2) {
          for (const yy of [0.05, 0.145, 0.235]) {
            for (const s of [1, -1]) {
              if (s * z > -9) o.caixa(px, y + yy, pz + s * 0.333, 0.56, 0.066, 0.012, 'ripa', 'ripa', 'ripa', w, 0, [0, lin, 1, lin + 0.2]);
              o.caixa(px + s * 0.274, y + yy, pz, 0.012, 0.066, 0.67, 'ripa', 'ripa', 'ripa', w, 0, [0, lin, 1, lin + 0.2]);
            }
          }
          for (const sx of [1, -1]) for (const sz of [1, -1]) o.caixa(px + sx * 0.262, y + A / 2, pz + sz * 0.318, 0.03, A - 0.004, 0.03, 'ripa', 'ripa', 'ripa', tom(w, 0.8), 0, [0, 0, 0.2, 1]);
        }
        // monte por cima
        if (l === N - 1) o.fofo(px, y + A * 0.84, pz, 0.51, 0.13, 0.62, 'fruta', tom(t, 1.05), { canto: 0.7 });
      }
  });
}, cintas(1.2, 1.62), 1.6);
/** sofás de dois e três lugares, com braço, encosto e almofada soltos, em cima de papelão, em dois andares */
export const sofas = monta(9, (o, r) => {
  const C = [0x8d8a84, 0x5c4634, 0xc9b79a, 0x3f4a5a, 0x9a5a40, 0xb4aca0, 0x59634f];
    for (let l = 0; l < 2; l++) {
      const n = r * 2 + l;
      const z = (r - 4) * 1.19;
      const y = l * 0.99;
      const c = tinta(C[(r * 3 + l * 2) % C.length], 1.25);
      // estrado de compensado entre os andares
      o.caixa(0, y + 0.03, z, 2.36, 0.05, 1.14, 'compensado', 'compensado', 'compensado', tom([1, 0.96, 0.9], 0.9 + h(n) * 0.15));
      const Y = y + 0.055;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) o.caixa(sx * 0.98, Y + 0.05, z + sz * 0.38, 0.06, 0.1, 0.06, 'ripa', 'ripa', 'ripa', [0.4, 0.32, 0.26]);
      o.fofo(0, Y + 0.22, z, 2.12, 0.26, 0.92, 'tecido', tom(c, 0.82), { canto: 0.12 });
      o.fofo(0, Y + 0.52, z - 0.36, 2.0, 0.7, 0.22, 'tecido', tom(c, 0.9), { canto: 0.2 });
      for (const s of [1, -1]) o.fofo(s * 0.98, Y + 0.36, z, 0.24, 0.56, 0.94, 'tecido', tom(c, 0.95), { canto: 0.22 });
      const lug = (r + l) % 2 ? 3 : 2;
      const lw = 1.7 / lug;
      for (let k = 0; k < lug; k++) {
        const x = (k - (lug - 1) / 2) * lw;
        o.fofo(x, Y + 0.41, z + 0.09, lw - 0.012, 0.18, 0.72, 'tecido', c, { canto: 0.28, g: (h(n * 5 + k) - 0.5) * 0.02 });
        o.fofo(x, Y + 0.67, z - 0.2, lw - 0.016, 0.42, 0.2, 'tecido', tom(c, 1.04), { canto: 0.36, g: (h(n * 7 + k) - 0.5) * 0.04 });
      }
      // papelão protegendo a quina de fora
      for (const s of [1, -1]) if ((r + l) % 3 !== 1) o.caixa(s * 1.115, Y + 0.33, z + 0.25, 0.012, 0.5, 0.46, 'papelao', 'papelao', 'papelao', tom(BRANCO, 0.9 + h(n + s) * 0.15), h(n) * 0.02);
    }
}, (b) => { for (let r = 0; r < 9; r++) cinta(b, (r - 4) * 1.19 + 0.1, 1.12, 1.87, true); }, 1.9);
/** tijolo furado, paletizado e cintado. Na face de fora o furo é furo: moldura, quatro paredes e o fundo escuro */
export const tijolo = avulsa(NF, (o, r) => paletes(o, r, (x, z, i) => {
  const t = tom([1.35, 1.22, 1.12], 0.9 + h(i) * 0.22);
  const s = Math.sign(x);
  const A = 1.26;
  const D = 1.38;
  for (let l = 0; l < 3; l++) {
    const n = i * 9 + l;
    for (const q of [-1, 0, 1]) o.caixa(x - s * (o.lvl < 2 ? 0.05 : 0), 0.14 + (l + 0.5) * (A / 3), z + q * (D / 3), o.lvl < 2 ? 1.0 : 1.1, A / 3, D / 3, 'lado', 'furos', 'lado', tom(t, 0.92 + h(n + q) * 0.16));
  }
  if (o.lvl < 2) {
    const nc = 6;
    const nl = 6;
    for (let l = 0; l < nl; l++) for (let c = 0; c < nc; c++) {
      const n = i * 71 + l * 13 + c;
      const fora = (h(n) - 0.5) * 0.022;
      o.furado(x + s * (0.55 + fora), 0.14 + (l + 0.5) * (A / nl), z + (c + 0.5 - nc / 2) * (D / nc), s, D / nc - 0.005, A / nl - 0.005, 0.105, tom(t, 0.8 + h(n + 0.3) * 0.36));
    }
  }
  // uns soltos por cima
  if (h(i + 0.7) > 0.4) for (let k = 0; k < 3; k++) o.caixa(x + (h(i + k) - 0.5) * 0.6, 1.47, z + (h(i * 3 + k) - 0.5) * 0.9, 0.29, 0.14, 0.19, 'lado', 'furos', 'lado', t, h(i * 7 + k) * 3, [0, 0, 0.5, 0.333]);
}), cintas(1.17, 1.41, true, 0xe9e4d6), 1.4);
/** caixotes de máquina: tábua de verdade, moldura pregada e travessa em diagonal */
const ALT = [1.75, 1.5, 1.85, 1.6, 1.7];
export const caixotes = monta(5, (o, i) => {
  {
    const z = (i - 2) * 2.32;
    const A = ALT[i];
    const t = tom([1, 0.97, 0.92], 0.9 + h(i) * 0.22);
    const m = tom(t, 0.82);
    for (const x of [-0.8, 0, 0.8]) o.caixa(x, 0.06, z, 0.14, 0.12, 2.06, 'ripa', 'ripa', 'ripa', m, 0, [0, 0, 0.3, 1]);
    for (const e of [-1, 0, 1]) for (const l of [0, 1]) o.caixa(0, 0.12 + (l + 0.5) * (A / 2), z + e * 0.66, 2.1, A / 2, 0.66, 'tabua', 'tabua', 'tabua', tom(t, 0.94 + h(i * 7 + e + l) * 0.12));
    if (o.lvl === 2) return;
    const Y = 0.12 + A / 2;
    for (const s of [1, -1]) {
      for (const y of [0.17, A + 0.05]) (o.caixa(s * 1.065, y, z, 0.035, 0.13, 2.02, 'ripa', 'ripa', 'ripa', m, 0, [0, 0.2, 1, 0.5]), o.caixa(0, y, z + s * 1.005, 2.16, 0.13, 0.035, 'ripa', 'ripa', 'ripa', m, 0, [0, 0.2, 1, 0.5]));
      for (const q of [-0.94, -0.03, 0.94]) o.caixa(s * 1.066, Y, z + q, 0.032, A, 0.13, 'compensado', 'compensado', 'ripa', m, 0, [0, 0, 0.3, 1]);
      for (const q of [-0.98, 0, 0.98]) o.caixa(q, Y, z + s * 1.006, 0.13, A, 0.032, 'compensado', 'compensado', 'ripa', m, 0, [0, 0, 0.3, 1]);
    }
  }
}, (b) => { for (let i = 0; i < 5; i++) for (const d of [-0.5, 0.5]) cinta(b, (i - 2) * 2.32 + d, 1.085, 0.12 + ALT[i]); }, 1.8);
/** geladeira vai em pé na embalagem: papelão, base e tampa de isopor e fita */
export const geladeiras = monta(13, (o, r) => {
    for (let c = 0; c < 3; c++) {
      const n = r * 3 + c;
      const z = (r - 6) * 0.84;
      const x = (c - 1) * 0.79 + (h(n) - 0.5) * 0.012;
      const a = r % 4 === 2 ? 1.62 : 1.82;
      const t = tom(BRANCO, 0.88 + h(n + 0.2) * 0.2);
      o.caixa(x, 0.06, z, 0.76, 0.1, 0.76, 'isopor', 'isopor', 'isopor', [0.93, 0.95, 0.97]);
      o.caixa(x, 0.11 + (a - 0.11) / 2, z, 0.75, a - 0.11, 0.74, n % 5 === 1 ? 'papelao' : 'remedio', n % 5 === 1 ? 'papelao' : 'farmacia', 'tampa', t, (h(n + 0.4) - 0.5) * 0.015);
    }
}, (b) => trava(b, -6 * 0.84 - 0.39, [0.7, 1.35]), 1.9);
