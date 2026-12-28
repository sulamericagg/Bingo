/* ============================================================
 *  JANGADA BLOOP — o que vem BOIANDO no mar. Cada item tem silhueta própria
 *  (dá para saber o que é a 15 m), 2 ou 3 variações e o seu jeito de boiar:
 *
 *    tábua quebrada (lascas, veio, prego) · garrafa PET transparente (gargalo,
 *    tampa, rótulo) · galão · barril de aduelas com aros · caixote de ripas ·
 *    folha de coqueiro · coco com fibra · rolo de corda trançada
 *
 *  Tudo gerado no aparelho, cores no vértice, 1 desenho por item (a garrafa tem
 *  +1 para a parte transparente). `lod` 0 = Mínimo (menos lados), 1 = normal.
 * ============================================================ */
import * as THREE from 'three';
import { box, clean, cone, cyl, merge, paint, place, sph } from './models';
import type { DK } from './data';

export interface DebrisModel {
  geo: THREE.BufferGeometry;
  /** parte transparente (plástico da garrafa) */
  glass?: THREE.BufferGeometry;
}
/** jeito de boiar de cada item */
export interface FloatStyle {
  /** quanto fica afundado (m abaixo da linha d'água) */
  sink: number;
  /** sobe-desce próprio (m) e ritmo (rad/s) */
  bob: number;
  rate: number;
  /** acompanha a inclinação da onda (0…1) */
  tilt: number;
  /** balanço próprio (rad) */
  rock: number;
  /** rola no próprio eixo x (rad/s): barril */
  roll: number;
  /** raio do anel de espuma (m) */
  foam: number;
}

const _a = new THREE.Color();
const _b = new THREE.Color();
const hsh = (a: number, b = 0) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
/** malha indexada → normais suaves → pronta para juntar */
function smooth(pos: number[], col: number[], idx: number[], flat = false): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  if (flat) {
    const n = g.toNonIndexed();
    g.dispose();
    n.computeVertexNormals();
    return clean(n);
  }
  g.computeVertexNormals();
  return clean(g);
}
interface Ring {
  /** posição no eixo e raio */
  t: number;
  r: number;
  c: string;
}
/** peça de torno (eixo y): anéis com cor; `tone(s)` varia a cor por gomo (aduela, fibra, listra) */
function lathe(rings: Ring[], seg: number, o: { flat?: boolean; tone?: (s: number, ring: number) => number; sx?: number; sz?: number; caps?: boolean } = {}): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const n = seg + 1;
  for (let i = 0; i < rings.length; i++) {
    const R = rings[i];
    _a.set(R.c);
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      pos.push(Math.cos(a) * R.r * (o.sx ?? 1), R.t, Math.sin(a) * R.r * (o.sz ?? 1));
      const k = o.tone ? o.tone(s % seg, i) : 1;
      col.push(_a.r * k, _a.g * k, _a.b * k);
    }
  }
  for (let i = 0; i < rings.length - 1; i++)
    for (let s = 0; s < seg; s++) {
      const a = i * n + s;
      idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  if (o.caps !== false) {
    for (const end of [0, rings.length - 1]) {
      const c = pos.length / 3;
      pos.push(0, rings[end].t, 0);
      _a.set(rings[end].c);
      col.push(_a.r * 0.9, _a.g * 0.9, _a.b * 0.9);
      for (let s = 0; s < seg; s++) {
        if (end === 0) idx.push(c, end * n + s, end * n + s + 1);
        else idx.push(c, end * n + s + 1, end * n + s);
      }
    }
  }
  return smooth(pos, col, idx, o.flat);
}
/** tubo ao longo de pontos (corda, alça): cor em espiral = corda trançada */
function tube(pts: THREE.Vector3[], r: number, seg: number, c0: string, c1: string, twist = 0): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const n = seg + 1;
  const T = new THREE.Vector3();
  const U = new THREE.Vector3();
  const V = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const A = new THREE.Color(c0);
  const B = new THREE.Color(c1);
  for (let i = 0; i < pts.length; i++) {
    T.subVectors(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
    U.crossVectors(up, T);
    if (U.lengthSq() < 1e-5) U.set(1, 0, 0);
    U.normalize();
    V.crossVectors(T, U);
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      pos.push(pts[i].x + (U.x * Math.cos(a) + V.x * Math.sin(a)) * r, pts[i].y + (U.y * Math.cos(a) + V.y * Math.sin(a)) * r, pts[i].z + (U.z * Math.cos(a) + V.z * Math.sin(a)) * r);
      // fios torcidos: a cor troca em espiral
      const k = twist ? (Math.floor(((s % seg) / seg) * 3 + i * twist) % 2 === 0 ? 0 : 1) : 0;
      const c = k ? B : A;
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < pts.length - 1; i++)
    for (let s = 0; s < seg; s++) {
      const a = i * n + s;
      idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
    }
  return smooth(pos, col, idx);
}
/** caixa de cantos arredondados (galão) */
function rbox(w: number, h: number, d: number, r: number, c: string, seg = 4): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
  const p = g.getAttribute('position');
  const v = new THREE.Vector3();
  const q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    q.set(Math.max(-w / 2 + r, Math.min(w / 2 - r, v.x)), Math.max(-h / 2 + r, Math.min(h / 2 - r, v.y)), Math.max(-d / 2 + r, Math.min(d / 2 - r, v.z)));
    v.sub(q);
    if (v.lengthSq() > 1e-9) v.setLength(r);
    v.add(q);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return clean(paint(g, c, 0));
}

/* ------------------------------ tábua ------------------------------ */
/** tábua com as pontas quebradas em lasca, veio no comprimento e prego enferrujado */
function board(len: number, wid: number, th: number, seed: number, base: string, breakL: number, breakR: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const NX = 10;
  const NZ = 5;
  const light = new THREE.Color(base);
  const dark = new THREE.Color(base).multiplyScalar(0.62);
  const raw = new THREE.Color('#f0d8a8');
  // contorno: cada fiapo (faixa em z) quebra num ponto diferente
  const endL: number[] = [];
  const endR: number[] = [];
  for (let j = 0; j <= NZ; j++) {
    endL.push(-len / 2 + breakL * (0.15 + hsh(seed, j) * 0.85) * (j % 2 ? 1 : 0.35));
    endR.push(len / 2 - breakR * (0.15 + hsh(seed + 9, j) * 0.85) * (j % 2 ? 0.35 : 1));
  }
  for (const y of [th / 2, -th / 2]) {
    for (let j = 0; j <= NZ; j++) {
      const z = -wid / 2 + (wid * j) / NZ;
      const grain = 0.82 + 0.3 * hsh(seed + 3, j);
      for (let i = 0; i <= NX; i++) {
        const f = i / NX;
        const x = endL[j] + (endR[j] - endL[j]) * f;
        // empenada de leve
        pos.push(x, y + Math.sin(f * 3 + seed) * 0.012, z + Math.sin(f * 2.2 + seed) * 0.01);
        const knot = 1 - 0.3 * Math.max(0, 1 - Math.hypot((f - 0.3 - hsh(seed) * 0.4) * len, z - (hsh(seed + 1) - 0.5) * wid * 0.5) / 0.06);
        // lasca: madeira clara nas pontas quebradas; embaixo mais escuro (molhado)
        const tip = Math.max((i === 0 ? 1 : 0) * Math.min(1, breakL * 6), (i === NX ? 1 : 0) * Math.min(1, breakR * 6));
        _a.copy(light).multiplyScalar(grain * knot * (y > 0 ? 1 : 0.7));
        _a.lerp(y > 0 ? raw : dark, tip * 0.6);
        col.push(_a.r, _a.g, _a.b);
      }
    }
  }
  const W = NX + 1;
  const layer = W * (NZ + 1);
  for (let j = 0; j < NZ; j++)
    for (let i = 0; i < NX; i++) {
      const a = j * W + i;
      idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1);
      const b = layer + a;
      idx.push(b, b + 1, b + W, b + 1, b + W + 1, b + W);
    }
  // beiradas
  for (let i = 0; i < NX; i++) {
    const t0 = i;
    const b0 = layer + i;
    idx.push(t0, t0 + 1, b0, t0 + 1, b0 + 1, b0);
    const t1 = NZ * W + i;
    const b1 = layer + NZ * W + i;
    idx.push(t1, b1, t1 + 1, t1 + 1, b1, b1 + 1);
  }
  for (let j = 0; j < NZ; j++) {
    const t0 = j * W;
    const b0 = layer + j * W;
    idx.push(t0, b0, t0 + W, t0 + W, b0, b0 + W);
    const t1 = j * W + NX;
    const b1 = layer + j * W + NX;
    idx.push(t1, t1 + W, b1, t1 + W, b1 + W, b1);
  }
  return smooth(pos, col, idx, true);
}
function nail(x: number, y: number, z: number, lean = 0.3): THREE.BufferGeometry[] {
  return [cyl(0.012, 0.012, 0.13, '#7a5a48', x, y + 0.05, z, lean, 0, lean * 0.5, 5), cyl(0.028, 0.028, 0.012, '#8a4a30', x + lean * 0.02, y + 0.115, z + lean * 0.05, lean, 0, lean * 0.5, 6)];
}
function plank(v: number): THREE.BufferGeometry {
  const L: THREE.BufferGeometry[] = [];
  if (v === 0) {
    // tábua comprida quebrada numa ponta, com prego torto
    L.push(place(board(1.25, 0.24, 0.06, 1, '#cf9c62', 0.05, 0.42), 0, 0.01, 0));
    L.push(...nail(-0.45, 0.03, 0.03), ...nail(-0.38, 0.03, -0.06, -0.2));
  } else if (v === 1) {
    // duas tábuas pregadas em cruz (pedaço de palete)
    L.push(place(board(1.05, 0.2, 0.055, 2, '#c08a52', 0.3, 0.1), 0, 0, 0));
    L.push(place(board(0.78, 0.18, 0.055, 3, '#d8a870', 0.08, 0.3), 0.08, 0.055, 0.02, 0, 1.25, 0.04));
    L.push(...nail(0.08, 0.085, 0.02, 0.15));
  } else {
    // sarrafo curto partido na diagonal + lasca solta presa por um fiapo
    L.push(place(board(0.8, 0.3, 0.07, 5, '#b8824a', 0.36, 0.36), 0, 0.01, 0));
    L.push(place(board(0.42, 0.09, 0.03, 7, '#e0b47c', 0.2, 0.05), 0.42, 0.05, 0.1, 0.2, 0.5, 0.25));
    L.push(...nail(-0.1, 0.03, -0.07, 0.4));
  }
  return merge(L);
}

/* ------------------------------ garrafa PET e galão ------------------------------ */
function bottle(v: number, lod: number): DebrisModel {
  const seg = lod ? 14 : 9;
  const R = 0.105;
  const H = 0.5;
  const label = ['#ff5a7a', '#3aa0ff', '#ffb62e'][v % 3];
  const cap = ['#2a6ad8', '#e83a3a', '#2aa84a'][v % 3];
  const body = v === 2 ? '#bfeecb' : '#cfeaff';
  // casca transparente: fundo de gomos, corpo, cintura, ombro, gargalo
  const prof: Ring[] = [
    { t: 0.0, r: R * 0.55, c: body },
    { t: 0.02, r: R * 0.92, c: body },
    { t: 0.06, r: R, c: body },
    { t: H * 0.34, r: R, c: body },
    { t: H * 0.4, r: R * 0.9, c: body },
    { t: H * 0.46, r: R, c: body },
    { t: H * 0.66, r: R, c: body },
    { t: H * 0.8, r: R * 0.62, c: body },
    { t: H * 0.88, r: R * 0.3, c: body },
    { t: H * 0.95, r: R * 0.28, c: body },
  ];
  // amassada (variação 1): cintura torta
  const glass = lathe(prof, seg, { tone: (s) => 0.92 + 0.08 * ((s % 2) as number), sx: v === 1 ? 0.86 : 1 });
  const L: THREE.BufferGeometry[] = [];
  // rótulo de papel em volta, tampa com friso, anel do lacre e um resto de água dentro
  L.push(lathe([{ t: H * 0.47, r: R * 1.012, c: label }, { t: H * 0.56, r: R * 1.012, c: '#ffffff' }, { t: H * 0.585, r: R * 1.012, c: '#ffffff' }, { t: H * 0.655, r: R * 1.012, c: label }], seg, { caps: false, sx: v === 1 ? 0.86 : 1 }));
  L.push(lathe([{ t: H * 0.94, r: R * 0.36, c: cap }, { t: H * 1.0, r: R * 0.36, c: cap }, { t: H * 1.01, r: R * 0.3, c: cap }], lod ? 10 : 7, { tone: (s) => (s % 2 ? 0.78 : 1) }));
  L.push(lathe([{ t: H * 0.9, r: R * 0.37, c: '#ffffff' }, { t: H * 0.925, r: R * 0.37, c: '#ffffff' }], lod ? 10 : 7, { caps: false }));
  L.push(lathe([{ t: 0.03, r: R * 0.86, c: '#5ab4e8' }, { t: H * 0.26, r: R * 0.9, c: '#8ad4f8' }], seg, {}));
  const geo = merge(L);
  // deitada: o eixo vira x, gargalo um pouco para cima
  for (const g of [geo, glass]) g.translate(0, -H * 0.45, 0).rotateZ(-Math.PI / 2 + 0.22).translate(0, 0.02, 0);
  return { geo, glass };
}
function jerry(v: number, lod: number): THREE.BufferGeometry {
  const col = ['#3f7fd0', '#e0b02a', '#d8503a'][v % 3];
  const faded = _b.set(col).lerp(_a.set('#e8e4d8'), 0.28).getStyle();
  const L: THREE.BufferGeometry[] = [];
  const W = 0.36;
  const Hh = 0.46;
  const D = 0.2;
  const g = rbox(W, Hh, D, 0.045, faded, lod ? 5 : 3);
  // desbotado em cima (sol), sujo embaixo (limo)
  const c = g.getAttribute('color');
  const p = g.getAttribute('position');
  for (let i = 0; i < c.count; i++) {
    const k = 0.82 + 0.26 * (p.getY(i) / Hh + 0.5) + (hsh(i, v) - 0.5) * 0.06;
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * (k + (p.getY(i) < -Hh * 0.2 ? 0.05 : 0)), c.getZ(i) * k);
  }
  L.push(g);
  // X em relevo nos lados, alça, bico com tampa
  for (const s of [1, -1])
    for (const r of [0.62, -0.62]) L.push(box(0.34, 0.035, 0.018, _b.set(col).multiplyScalar(0.8).getStyle(), 0, -0.02, (s * D) / 2, 0, 0, r, 0));
  const hp: THREE.Vector3[] = [];
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI;
    hp.push(new THREE.Vector3(-0.02 - Math.cos(a) * 0.11, Hh / 2 - 0.02 + Math.sin(a) * 0.075, 0));
  }
  L.push(tube(hp, 0.022, lod ? 6 : 4, faded, faded));
  L.push(cyl(0.036, 0.042, 0.07, faded, 0.125, Hh / 2 + 0.03, 0, 0, 0, -0.35, lod ? 9 : 6));
  L.push(cyl(0.046, 0.046, 0.04, '#2a2a30', 0.137, Hh / 2 + 0.07, 0, 0, 0, -0.35, lod ? 9 : 6));
  const m = merge(L);
  // boia de lado, meio torto
  m.rotateX(Math.PI / 2 - 0.25).rotateZ(0.18).translate(0, 0.02, 0);
  return m;
}

/* ------------------------------ barril e caixote ------------------------------ */
function barrel(v: number, lod: number): THREE.BufferGeometry {
  const staves = lod ? 16 : 10;
  const Hh = 0.86;
  const R = 0.3;
  const wood = v === 1 ? '#8a5a34' : '#b47a42';
  const bulge = (t: number) => R * (0.82 + 0.18 * (1 - Math.pow((t / Hh) * 2 - 1, 2)));
  const rings: Ring[] = [];
  const NR = lod ? 8 : 5;
  for (let i = 0; i <= NR; i++) {
    const t = (i / NR) * Hh;
    rings.push({ t, r: bulge(t), c: wood });
  }
  const L: THREE.BufferGeometry[] = [];
  // aduelas: cada gomo é uma tábua (tom próprio, sem alisar a quina)
  L.push(lathe(rings, staves, { flat: true, tone: (s, i) => (0.8 + 0.3 * hsh(s, v)) * (0.92 + 0.1 * (i / NR)), caps: false }));
  // tampos rebaixados
  for (const e of [0, 1]) {
    const y = e ? Hh - 0.035 : 0.035;
    L.push(place(lathe([{ t: 0, r: bulge(0.035) * 0.93, c: _b.set(wood).multiplyScalar(0.8).getStyle() }, { t: 0.001, r: 0.001, c: _b.set(wood).multiplyScalar(0.92).getStyle() }], staves, { caps: false, tone: (s) => 0.85 + 0.2 * hsh(Math.floor(s / 3), e) }), 0, y, 0, e ? 0 : Math.PI, 0, 0));
  }
  // aros de ferro com ferrugem
  for (const [t, w] of [[0.1, 0.05], [0.3, 0.04], [Hh - 0.3, 0.04], [Hh - 0.1, 0.05]] as const) {
    L.push(lathe([{ t: t - w / 2, r: bulge(t - w / 2) + 0.008, c: '#4a4a52' }, { t: t + w / 2, r: bulge(t + w / 2) + 0.008, c: '#5a5560' }], staves, { caps: false, tone: (s) => (hsh(s, t * 10) > 0.62 ? 1.25 : 1) * (hsh(s, t * 7) > 0.7 ? 0.85 : 1) }));
    // manchas de ferrugem
    for (let k = 0; k < (lod ? 3 : 1); k++) {
      const a = hsh(t * 31, k) * 6.28;
      L.push(box(0.07, w * 0.9, 0.012, '#a8582a', Math.cos(a) * (bulge(t) + 0.012), t, Math.sin(a) * (bulge(t) + 0.012), 0, -a + Math.PI / 2, 0, 0));
    }
  }
  // batoque (rolha) na barriga
  L.push(cyl(0.035, 0.04, 0.05, '#e8d2a0', R * 1.0, Hh * 0.5, 0, 0, 0, Math.PI / 2, 6));
  if (v === 2) L.push(...ropeLoop(R * 0.98, Hh * 0.62, 0.02));
  const m = merge(L);
  // deitado: eixo em x
  m.translate(0, -Hh / 2, 0).rotateZ(Math.PI / 2);
  return m;
}
function ropeLoop(r: number, y: number, th: number): THREE.BufferGeometry[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * r, y + Math.sin(a * 2) * 0.01, Math.sin(a) * r));
  }
  return [tube(pts, th, 5, '#e4cc94', '#bfa064', 0.9)];
}
function crate(v: number, lod: number): THREE.BufferGeometry {
  const S = 0.52;
  const h = S / 2;
  const L: THREE.BufferGeometry[] = [];
  const cols = ['#c89858', '#b8864a', '#d4a868', '#a87840'];
  const slat = (w: number, hh: number, d: number, x: number, y: number, z: number, i: number, rx = 0, ry = 0, rz = 0) => L.push(box(w, hh, d, cols[(i + v) % 4], x, y, z, rx, ry, rz, 0.08));
  // 4 lados de ripas com fresta, fundo fechado, cantoneiras e uma travessa em diagonal
  for (let i = 0; i < 4; i++) {
    const y = -h + 0.07 + i * ((S - 0.14) / 3);
    slat(S, 0.1, 0.022, 0, y, h, i);
    slat(S, 0.1, 0.022, 0, y, -h, i + 1);
    slat(0.022, 0.1, S, h, y, 0, i + 2);
    slat(0.022, 0.1, S, -h, y, 0, i + 3);
  }
  for (let i = 0; i < 4; i++) slat(S / 4 - 0.01, 0.022, S, -h + (S / 4) * (i + 0.5), -h, 0, i);
  for (const sx of [1, -1]) for (const sz of [1, -1]) L.push(box(0.05, S + 0.02, 0.05, '#8a5c30', sx * h, 0, sz * h, 0, 0, 0, 0.05));
  slat(S * 1.3, 0.07, 0.024, 0, 0, h + 0.022, 1, 0, 0, 0.72);
  if (v !== 1) slat(S * 1.3, 0.07, 0.024, 0, 0, -h - 0.022, 2, 0, 0, -0.72);
  // tampa meio aberta (variação 0) ou sem tampa com a carga aparecendo (1, 2)
  if (v === 0) for (let i = 0; i < 3; i++) slat(S / 3 - 0.02, 0.022, S, -h + (S / 3) * (i + 0.5), h + 0.01 + i * 0.02, 0.03 * i, i + 1, 0, 0.06 * i, 0);
  else {
    L.push(sph(0.12, '#8a5a32', -0.08, h - 0.12, 0.06, 1, 0.95, 1.05, lod ? 8 : 6));
    L.push(sph(0.11, '#7a4a28', 0.1, h - 0.14, -0.08, 1, 1, 1, lod ? 8 : 6));
    L.push(box(0.3, 0.05, 0.2, '#e8d8b0', 0, h - 0.24, 0.05, 0, 0.3, 0, 0.03));
  }
  // marca pintada (carimbo) num lado
  L.push(box(0.2, 0.12, 0.004, ['#d8503a', '#2a6ad8', '#2a8a4a'][v % 3], -0.06, 0.02, h + 0.014, 0, 0, 0, 0));
  // pregos nas cantoneiras
  if (lod) for (const sx of [1, -1]) for (const y of [-0.16, 0.0, 0.16]) L.push(cyl(0.012, 0.012, 0.01, '#3a3a40', sx * (h - 0.02), y, h + 0.014, Math.PI / 2, 0, 0, 5));
  const m = merge(L);
  // boia de canto: um vértice mais fundo
  m.rotateX(0.2).rotateZ(-0.14);
  return m;
}

/* ------------------------------ folha, coco, corda ------------------------------ */
function leaf(v: number, lod: number): THREE.BufferGeometry {
  // folha de coqueiro caída: nervura grossa (pecíolo) e folíolos dos dois lados, uns quebrados
  const len = v === 2 ? 1.25 : 1.7;
  const green = v === 1 ? '#b0a040' : '#4fb04a';
  const green2 = v === 1 ? '#8a7a30' : '#2f8a3a';
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const N = lod ? 15 : 9;
  const A = new THREE.Color(green);
  const B = new THREE.Color(green2);
  for (let i = 0; i < N; i++) {
    const f = (i + 0.5) / N;
    const x = -len / 2 + 0.22 + f * (len - 0.24);
    // folíolo: triângulo comprido saindo da nervura, caindo um pouco para trás; alguns curtos (rasgados)
    const L0 = (0.2 + 0.42 * Math.sin(Math.min(1, f * 1.25) * Math.PI * 0.82)) * (hsh(i, v) < 0.14 ? 0.45 : 1);
    const w = ((len - 0.24) / N) * 0.46;
    for (const s of [1, -1]) {
      const b = pos.length / 3;
      const back = 0.1 + 0.1 * hsh(i, s);
      // folíolos em V raso: as pontas ficam fora d'água (senão a onda cobre e só sobra a nervura)
      const dip = 0.035 + 0.05 * hsh(i + 5, s);
      pos.push(x - w, 0.012, s * 0.015, x + w, 0.012, s * 0.015, x + back + w * 0.3, dip, s * L0, x + back - w * 0.5, 0.01 + dip * 0.5, s * L0 * 0.6);
      const k = 0.8 + 0.35 * hsh(i * 3, s);
      _a.copy(A).lerp(B, hsh(i, s * 2)).multiplyScalar(k);
      for (let q = 0; q < 4; q++) col.push(_a.r * (q >= 2 ? 0.86 : 1), _a.g * (q >= 2 ? 0.86 : 1), _a.b * (q >= 2 ? 0.8 : 1));
      if (s > 0) idx.push(b, b + 2, b + 1, b, b + 3, b + 2, b, b + 1, b + 2, b, b + 2, b + 3);
      else idx.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 2, b + 1, b, b + 3, b + 2);
    }
  }
  const L: THREE.BufferGeometry[] = [smooth(pos, col, idx, true)];
  // nervura: grossa e clara no pé (onde soltou do coqueiro), afinando até a ponta
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 8; i++) pts.push(new THREE.Vector3(-len / 2 + (len * i) / 8, 0.012 + Math.sin((i / 8) * Math.PI) * 0.02, 0));
  const rib = tube(pts, 0.022, lod ? 5 : 4, v === 1 ? '#c8b068' : '#a8c060', v === 1 ? '#c8b068' : '#a8c060');
  const rp = rib.getAttribute('position');
  for (let i = 0; i < rp.count; i++) {
    const f = (rp.getX(i) + len / 2) / len;
    const k = 1.9 - 1.5 * f;
    rp.setXYZ(i, rp.getX(i), 0.012 + (rp.getY(i) - 0.012) * k, rp.getZ(i) * k);
  }
  L.push(rib);
  L.push(lathe([{ t: 0, r: 0.05, c: '#8a6a3a' }, { t: 0.1, r: 0.036, c: '#b89858' }], lod ? 7 : 5, { sz: 0.6 }).rotateZ(-Math.PI / 2).translate(-len / 2 - 0.02, 0.014, 0));
  return merge(L);
}
function coco(v: number, lod: number): THREE.BufferGeometry {
  const seg = lod ? 14 : 9;
  const L: THREE.BufferGeometry[] = [];
  const nut = (r: number, x: number, z: number, green: boolean, rot: number) => {
    const c0 = green ? '#6aa83a' : '#7a4c28';
    const c1 = green ? '#8ac050' : '#a8744a';
    const rings: Ring[] = [];
    const NR = lod ? 8 : 6;
    for (let i = 0; i <= NR; i++) {
      const a = (i / NR) * Math.PI;
      // ovo: mais pontudo em cima (onde prendia no cacho)
      const rr = Math.sin(a) * r * (1 - 0.12 * Math.cos(a));
      rings.push({ t: -Math.cos(a) * r * 1.15, r: Math.max(0.003, rr), c: i > NR * 0.6 ? c1 : c0 });
    }
    // fibra: riscos escuros e claros do topo à base
    const g = lathe(rings, seg, { tone: (s, i) => (green ? 0.92 + 0.12 * hsh(s, 1) : 0.72 + 0.5 * hsh(s * 7 + (i > 3 ? 2 : 0), 3)), caps: false, flat: !green });
    const parts = [g];
    if (!green) {
      // os três "olhos" e um tufo de fibra solta
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * 6.28;
        parts.push(sph(r * 0.11, '#2e1c10', Math.cos(a) * r * 0.2, r * 1.07, Math.sin(a) * r * 0.2, 1, 0.5, 1, 6));
      }
      for (let k = 0; k < (lod ? 7 : 4); k++) {
        const a = (k / 7) * 6.28 + 0.3;
        parts.push(cone(0.012, r * 0.55, '#c8a070', Math.cos(a) * r * 0.5, -r * 1.05, Math.sin(a) * r * 0.5, Math.PI + Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5, 3));
      }
    } else {
      // chapeuzinho do cabo
      parts.push(cyl(r * 0.3, r * 0.42, r * 0.14, '#5a4424', 0, r * 1.12, 0, 0, 0, 0, 7));
      parts.push(cyl(0.012, 0.016, r * 0.3, '#7a6034', 0, r * 1.3, 0, 0.3, 0, 0, 5));
    }
    const m = merge(parts);
    m.rotateZ(rot).rotateY(rot * 2.1).translate(x, 0, z);
    L.push(m);
  };
  if (v === 0) nut(0.17, 0, 0, false, 1.2);
  else if (v === 1) {
    // dois presos pelo cabo
    nut(0.16, -0.17, 0.02, false, 0.9);
    nut(0.15, 0.17, -0.03, false, -1.1);
    L.push(tube([new THREE.Vector3(-0.1, 0.12, 0.02), new THREE.Vector3(0, 0.17, 0), new THREE.Vector3(0.1, 0.12, -0.02)], 0.014, 4, '#7a6034', '#7a6034'));
  } else nut(0.2, 0, 0, true, 0.7);
  return merge(L);
}
function rope(v: number, lod: number): THREE.BufferGeometry {
  const L: THREE.BufferGeometry[] = [];
  const seg = lod ? 6 : 4;
  const c0 = '#e6cf98';
  const c1 = '#b99a5e';
  if (v !== 1) {
    // rolo: voltas empilhadas, um pouco desalinhadas, com a ponta solta e desfiada
    const turns = v === 0 ? 4 : 3;
    const pts: THREE.Vector3[] = [];
    const N = (lod ? 14 : 9) * turns;
    for (let i = 0; i <= N; i++) {
      const f = i / N;
      const a = f * turns * Math.PI * 2;
      const r = 0.25 + Math.sin(a * 0.5) * 0.02 - f * 0.03;
      pts.push(new THREE.Vector3(Math.cos(a) * r, 0.03 + f * turns * 0.05 + Math.sin(a * 3) * 0.006, Math.sin(a) * r));
    }
    // ponta que sai do rolo
    const e = pts[pts.length - 1];
    for (let i = 1; i <= 5; i++) pts.push(new THREE.Vector3(e.x + i * 0.07, e.y - i * 0.035, e.z + i * 0.02 + Math.sin(i) * 0.02));
    L.push(tube(pts, 0.036, seg, c0, c1, 0.55));
    const t = pts[pts.length - 1];
    for (let k = 0; k < 3; k++) L.push(cone(0.012, 0.09, '#f0deb0', t.x + 0.04, t.y - 0.01, t.z + (k - 1) * 0.025, 0, 0, -1.4 + (k - 1) * 0.3, 3));
    // amarração que segura o rolo
    L.push(tube([new THREE.Vector3(-0.25, 0.0, 0), new THREE.Vector3(-0.3, 0.12, 0), new THREE.Vector3(-0.24, 0.26, 0), new THREE.Vector3(-0.19, 0.12, 0), new THREE.Vector3(-0.25, 0.0, 0)], 0.018, 4, '#8a6a3a', '#8a6a3a'));
  } else {
    // meada em oito, amarrada no meio
    const pts: THREE.Vector3[] = [];
    const N = lod ? 40 : 24;
    for (let l = 0; l < 2; l++)
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.sin(a) * (0.36 - l * 0.03), 0.035 + l * 0.05 + Math.cos(a * 2) * 0.012, Math.sin(a * 2) * (0.13 - l * 0.012)));
      }
    L.push(tube(pts, 0.034, seg, c0, c1, 0.55));
    L.push(lathe([{ t: -0.05, r: 0.06, c: '#8a6a3a' }, { t: 0.05, r: 0.06, c: '#a8844a' }], lod ? 8 : 6, { caps: false, tone: (s) => (s % 2 ? 0.8 : 1) }).rotateZ(Math.PI / 2).translate(0, 0.06, 0));
  }
  return merge(L);
}

/** quantas variações cada tipo tem (a variação sai do id do item: igual para todos no online) */
export const DEBRIS_VARS: Record<DK, number> = { plank: 3, plastic: 5, leaf: 3, barrel: 5, coco: 3, rope: 3 };
/** nome do que está boiando (o barril pode ser caixote; o plástico, garrafa ou galão) */
export function debrisName(k: DK, v: number): 'plank' | 'bottle' | 'jerry' | 'barrel' | 'crate' | 'leaf' | 'coco' | 'rope' {
  if (k === 'plastic') return v >= 3 ? 'jerry' : 'bottle';
  if (k === 'barrel') return v >= 3 ? 'crate' : 'barrel';
  return k;
}
export function debrisModel(k: DK, v: number, lod: number): DebrisModel {
  switch (k) {
    case 'plank':
      return { geo: plank(v % 3) };
    case 'plastic':
      return v >= 3 ? { geo: jerry(v - 3, lod) } : bottle(v, lod);
    case 'barrel':
      return { geo: v >= 3 ? crate(v - 3, lod) : barrel(v, lod) };
    case 'leaf':
      return { geo: leaf(v % 3, lod) };
    case 'coco':
      return { geo: coco(v % 3, lod) };
    case 'rope':
      return { geo: rope(v % 3, lod) };
  }
}
export function floatStyle(k: DK, v: number): FloatStyle {
  switch (debrisName(k, v)) {
    case 'plank':
      return { sink: -0.012, bob: 0.01, rate: 1.3, tilt: 1, rock: 0.03, roll: 0, foam: 0.75 };
    case 'bottle':
      return { sink: 0.03, bob: 0.035, rate: 2.9, tilt: 0.5, rock: 0.16, roll: 0, foam: 0.5 };
    case 'jerry':
      return { sink: 0.05, bob: 0.025, rate: 2.1, tilt: 0.6, rock: 0.1, roll: 0, foam: 0.6 };
    case 'barrel':
      return { sink: 0.1, bob: 0.02, rate: 1.1, tilt: 0.7, rock: 0.04, roll: 0.35, foam: 0.95 };
    case 'crate':
      return { sink: 0.06, bob: 0.02, rate: 1.2, tilt: 0.7, rock: 0.07, roll: 0, foam: 0.85 };
    case 'leaf':
      return { sink: -0.03, bob: 0.004, rate: 1, tilt: 1, rock: 0.015, roll: 0, foam: 0.9 };
    case 'coco':
      return { sink: 0.07, bob: 0.03, rate: 2.4, tilt: 0.3, rock: 0.2, roll: 0, foam: 0.45 };
    case 'rope':
      return { sink: 0.035, bob: 0.008, rate: 1.2, tilt: 1, rock: 0.02, roll: 0, foam: 0.7 };
  }
}

let _ring: THREE.CanvasTexture | null = null;
/** anel de espuma em volta do item: aro irregular e furado, some para fora (quadrado de 2×2 m, raio 1 = borda) */
export function foamRingTex(): THREE.CanvasTexture {
  if (_ring) return _ring;
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d')!;
  const im = x.createImageData(S, S);
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const u = ((i + 0.5) / S) * 2 - 1;
      const v = ((j + 0.5) / S) * 2 - 1;
      const r = Math.hypot(u, v);
      const a = Math.atan2(v, u);
      // aro que ondula e bolhas
      const rr = 0.56 + 0.07 * Math.sin(a * 5 + 1) + 0.04 * Math.sin(a * 11 + 2.3);
      const band = Math.max(0, 1 - Math.abs(r - rr) / 0.2);
      const n = 0.55 + 0.45 * Math.sin(u * 23 + Math.sin(v * 17) * 2) * Math.sin(v * 21 + Math.sin(u * 13) * 2);
      const inner = Math.max(0, 1 - r / rr) * 0.16;
      const al = Math.min(1, band * band * (0.45 + 0.75 * n) + inner) * Math.max(0, 1 - Math.pow(r, 6));
      const k = (j * S + i) * 4;
      im.data[k] = im.data[k + 1] = im.data[k + 2] = 255;
      im.data[k + 3] = Math.round(255 * al);
    }
  x.putImageData(im, 0, 0);
  _ring = new THREE.CanvasTexture(c);
  return _ring;
}
