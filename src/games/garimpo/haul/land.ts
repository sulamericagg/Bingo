/* ============================================================
 *  GARIMPO — PAISAGEM DA ESTRADA: asfalto gasto (remendo, trinca, trilho de pneu, borda comida),
 *  acostamento de cascalho, valeta, pasto e barranco com texturas da natureza comum, mata com
 *  níveis de detalhe, cerca de arame, postes com fio, defensa de metal, ponte de concreto com rio
 *  de verdade e serras ao longe (o fim da pista nunca é um paredão branco).
 *  Uma malha de chão, uma de asfalto e uma de miudezas por pedaço de 160 m.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../../core/quality';
import { fbm2, Forest, lerpSplat, natureBoulder, natureBush, natureFern, natureTuft, NL, setSplat, splatAttributes, terrainMaterial, TL } from '../../../3d/nature';
import { Water, type Environment } from '../../../3d/gfx';
import { DS, HALF, SHOULDER, type Bridge, type Road } from './road';

type P2 = [number, number];
const P = [0, 0, 0, 0, 0];
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _c = new THREE.Color();
const W = new Float32Array(NL);
/** largura da malha do asfalto (a borda comida fica dentro dela) */
const RW = HALF + 0.3;
const TEXL = 24;
const ss = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/* ------------------------------ asfalto ------------------------------ */
const roadTex = new Map<number, THREE.CanvasTexture>();
function asphalt(tier: Tier): THREE.CanvasTexture {
  const w = tier <= 1 ? 256 : 512;
  let tx = roadTex.get(w);
  if (tx) return tx;
  const h = w * 2;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d')!;
  // ruído que emenda no comprimento
  const per = (n: number, sd: number) => {
    const g = new Float32Array(n * n);
    let s = sd;
    for (let i = 0; i < g.length; i++) g[i] = (s = (s * 16807) % 2147483647) / 2147483647;
    return (u: number, v: number) => {
      const a = u * n;
      const b = v * n;
      const ai = Math.floor(a);
      const bi = Math.floor(b);
      const f = a - ai;
      const e = b - bi;
      const q = f * f * (3 - 2 * f);
      const r = e * e * (3 - 2 * e);
      const i0 = ((ai % n) + n) % n;
      const i1 = (i0 + 1) % n;
      const j0 = (((bi % n) + n) % n) * n;
      const j1 = ((((bi + 1) % n) + n) % n) * n;
      return (g[j0 + i0] * (1 - q) + g[j0 + i1] * q) * (1 - r) + (g[j1 + i0] * (1 - q) + g[j1 + i1] * q) * r;
    };
  };
  const big = per(5, 77);
  const mid = per(23, 191);
  const fine = per(97, 811);
  const wear = per(61, 4021);
  const img = x.createImageData(w, h);
  const D = img.data;
  let sd = 90210;
  const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const line = (d: number, hw: number) => 1 - ss(hw, hw + 0.03, Math.abs(d));
  for (let j = 0; j < h; j++) {
    const v = j / h;
    const s = v * TEXL;
    for (let i = 0; i < w; i++) {
      const u = i / w;
      const lat = (u - 0.5) * 2 * RW;
      const al = Math.abs(lat);
      const m = mid(u, v);
      let k = 92 + (big(u, v) - 0.5) * 20 + (m - 0.5) * 16 + (R() - 0.5) * 26;
      if (R() > 0.985) k += 38;
      // trilho polido dos pneus e pingado de óleo no meio da faixa
      const t = Math.min(Math.abs(al - 1.55), Math.abs(al - 3.55));
      k += 9 * (1 - ss(0.15, 0.55, t));
      k -= 15 * (1 - ss(0.1, 0.5, Math.abs(al - 2.55))) * (0.4 + m);
      // acostamento mais claro, sujo de terra
      const dirt = ss(5.0, HALF, al) * (0.35 + fine(u, v) * 0.65);
      let r = k;
      let g = k * 0.99;
      let b = k * 0.985;
      // tinta com falhas
      const wr = wear(u, v) * 0.6 + fine(u, v) * 0.4 + (R() - 0.5) * 0.25;
      const pk = ss(0.2, 0.36, wr);
      const wl = line(al - 4.95, 0.055) * pk;
      const dash = s % 12 < 4 ? 1 : 0;
      const yl = line(lat, 0.06) * dash * pk;
      r = mix(mix(r, 205, wl), 206, yl);
      g = mix(mix(g, 202, wl), 152, yl);
      b = mix(mix(b, 192, wl), 34, yl);
      r = mix(r, 128, dirt * 0.8);
      g = mix(g, 84, dirt * 0.8);
      b = mix(b, 56, dirt * 0.8);
      // borda comida
      const lim = HALF - 0.1 + (mid(0.2, v) - 0.5) * 0.34 + (fine(0.6, v) - 0.5) * 0.12;
      const o = (j * w + i) * 4;
      D[o] = r;
      D[o + 1] = g;
      D[o + 2] = b;
      D[o + 3] = al < lim ? 255 : 0;
    }
  }
  x.putImageData(img, 0, 0);
  x.globalCompositeOperation = 'source-atop';
  const px = (lat: number) => ((lat / RW) * 0.5 + 0.5) * w;
  const py = (s: number) => (s / TEXL) * h;
  // remendos: retângulo torto, massa mais nova, emenda selada
  for (const [lat, s, a, b, k] of [[2.9, 3.4, 1.5, 2.6, 0.34], [-1.7, 9.2, 1.1, 1.5, 0.28], [-3.6, 16.4, 1.7, 3.1, 0.3], [1.5, 19.6, 0.9, 1.2, 0.36]]) {
    x.beginPath();
    const n = 22;
    for (let i = 0; i <= n; i++) {
      const q = (i / n) * Math.PI * 2;
      const e = 1 / Math.max(Math.abs(Math.cos(q)), Math.abs(Math.sin(q))) ** 0.8;
      const j2 = 0.96 + R() * 0.08;
      x.lineTo(px(lat + Math.cos(q) * a * 0.5 * e * j2), py(s + Math.sin(q) * b * 0.5 * e * j2));
    }
    x.closePath();
    x.fillStyle = `rgba(28,28,30,${k})`;
    x.fill();
    x.strokeStyle = 'rgba(16,16,17,.6)';
    x.lineWidth = w * 0.005;
    x.stroke();
  }
  // trincas: finas, algumas seladas com piche
  const crack = (lat: number, s: number, dl: number, ds: number, n: number, seal: boolean) => {
    x.beginPath();
    x.moveTo(px(lat), py(s));
    for (let i = 0; i < n; i++) {
      lat += dl + (R() - 0.5) * 0.22;
      s += ds + (R() - 0.5) * 0.22;
      x.lineTo(px(lat), py(s));
      if (!seal && R() > 0.8) {
        x.lineTo(px(lat + (R() - 0.5) * 0.5), py(s + (R() - 0.5) * 0.5));
        x.moveTo(px(lat), py(s));
      }
    }
    x.strokeStyle = seal ? 'rgba(15,15,16,.72)' : 'rgba(12,11,11,.62)';
    x.lineWidth = seal ? w * 0.011 : Math.max(1, w * 0.0035);
    x.lineJoin = 'round';
    x.stroke();
  };
  crack(-4.8, 1.5, 0.32, 0.03, 16, true);
  crack(0.5, 12.6, 0.24, 0.1, 18, true);
  crack(-0.35, 0.2, 0.0, 0.42, 26, false);
  crack(4.2, 6.2, -0.03, 0.3, 24, false);
  crack(-2.6, 11, 0.02, 0.26, 18, false);
  crack(1.2, 14.6, 0.16, -0.12, 14, false);
  crack(-4.9, 20.4, 0.2, 0.05, 15, false);
  tx = new THREE.CanvasTexture(c);
  tx.wrapS = THREE.ClampToEdgeWrapping;
  tx.wrapT = THREE.RepeatWrapping;
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.anisotropy = tier <= 1 ? 4 : 8;
  roadTex.set(w, tx);
  return tx;
}

/* ------------------------------ miudezas numa malha só ------------------------------ */
/** junta peças simples com cor por vértice, seguindo a pista */
export class Bits {
  private p: number[] = [];
  private n: number[] = [];
  private c: number[] = [];
  private i: number[] = [];
  /** fios (linhas) */
  readonly wire: number[] = [];
  constructor(private road: Road) {}

  geo(g: THREE.BufferGeometry, m: THREE.Matrix4, color: number): void {
    const b = this.p.length / 3;
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    _c.setHex(color);
    const q = g.attributes.position;
    for (let k = 0; k < q.count; k++) {
      _v.fromBufferAttribute(q, k).applyMatrix4(m);
      _n.fromBufferAttribute(g.attributes.normal, k).applyMatrix3(nm).normalize();
      this.p.push(_v.x, _v.y, _v.z);
      this.n.push(_n.x, _n.y, _n.z);
      this.c.push(_c.r, _c.g, _c.b);
    }
    if (g.index) for (let k = 0; k < g.index.count; k++) this.i.push(b + g.index.getX(k));
    else for (let k = 0; k < q.count; k++) this.i.push(b + k);
  }
  /** perfil [lat, y][] varrido ao longo da pista de s0 a s1 (y a partir do greide) */
  strip(prof: P2[], s0: number, s1: number, color: number, step = 4): void {
    const n = Math.max(1, Math.ceil((s1 - s0) / step));
    _c.setHex(color);
    for (let q = 0; q + 1 < prof.length; q++) {
      const dl = prof[q + 1][0] - prof[q][0];
      const dy = prof[q + 1][1] - prof[q][1];
      const l = Math.hypot(dl, dy) || 1;
      const b = this.p.length / 3;
      for (let k = 0; k <= n; k++) {
        this.road.sample(s0 + ((s1 - s0) * k) / n, P);
        const cx = Math.cos(P[3]);
        const sz = -Math.sin(P[3]);
        for (const [a, y] of [prof[q], prof[q + 1]]) {
          this.p.push(P[0] + cx * a, P[1] + y, P[2] + sz * a);
          this.n.push(cx * (-dy / l), dl / l, sz * (-dy / l));
          this.c.push(_c.r, _c.g, _c.b);
        }
        if (k < n) {
          const t = b + k * 2;
          this.i.push(t, t + 2, t + 1, t + 1, t + 2, t + 3);
        }
      }
    }
  }
  build(solid: THREE.Material, line: THREE.Material, out: THREE.Group): void {
    if (this.i.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
      g.setIndex(this.i);
      out.add(new THREE.Mesh(g, solid));
    }
    if (this.wire.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.wire, 3));
      out.add(new THREE.LineSegments(g, line));
    }
  }
}

const POST = new THREE.CylinderGeometry(0.055, 0.075, 1.5, 6);
const POLE = new THREE.CylinderGeometry(0.11, 0.19, 9.4, 7);
const ARM = new THREE.BoxGeometry(2.1, 0.12, 0.1);
const INS = new THREE.CylinderGeometry(0.05, 0.07, 0.2, 6);
const MARK = new THREE.CylinderGeometry(0.06, 0.065, 0.95, 7);
const CAT = new THREE.BoxGeometry(0.09, 0.14, 0.13);
const RP = new THREE.BoxGeometry(0.12, 0.85, 0.16);
const PIL = new THREE.CylinderGeometry(0.62, 0.7, 8.2, 12);
const CAP = new THREE.BoxGeometry(HALF * 2 + 0.6, 0.9, 1.5);
const ABUT = new THREE.BoxGeometry(HALF * 2 + 2, 4.4, 1.1);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export interface LandChunk {
  ids: number[];
  water: Water | null;
}

export class Land {
  readonly wood: Forest;
  private roadMat: THREE.MeshLambertMaterial | THREE.MeshStandardMaterial;
  private ground: THREE.MeshLambertMaterial;
  private solid = new THREE.MeshLambertMaterial({ vertexColors: true });
  private line = new THREE.LineBasicMaterial({ color: 0x2a2826 });
  private wet = { value: 0 };
  private env: Environment | null = null;
  private waters: Water[] = [];
  private late: { c: LandChunk; br: Bridge; grp: THREE.Group }[] = [];
  private ridge: THREE.Mesh;
  private ridgeU = { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() } };
  private sp: number[];
  private low: number[];

  constructor(
    private scene: THREE.Scene,
    private road: Road,
    private tier: Tier,
    far: number,
  ) {
    const map = asphalt(tier);
    this.roadMat = tier >= 2 ? new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.93, metalness: 0, envMapIntensity: 0.6 }) : new THREE.MeshLambertMaterial({ map, alphaTest: 0.5 });
    this.ground = terrainMaterial({ tier });
    const f = new Forest(scene, null, tier, { models: 14, far, wind: { amp: 0.0016, y0: 2, rustle: 0.03, wrap: 0.4 } }).auto(scene);
    this.wood = f;
    const v = tier < 2 ? 1 : 2;
    this.sp = [
      f.species({ kind: 'mango', h: 9, seed: 71 }, v),
      f.species({ kind: 'rubber', h: 14, seed: 72 }, v),
      f.species({ kind: 'acai', h: 10, seed: 73 }, 1),
      f.species({ kind: 'ipe', h: 9.5, seed: 74 }, 1),
      f.species({ kind: 'oak', h: 8, seed: 75 }, v),
      f.species({ kind: 'coconut', h: 11, seed: 76 }, 1),
    ];
    this.low = [
      f.prop(natureBush(77), natureBush(77, 1), 10),
      f.prop(natureTuft('#8a8a8a', '#ffffff', tier <= 1 ? 7 : 11, 0.7, undefined, 5), null, 12),
      f.prop(natureFern(78), natureFern(78, 1), 14),
      f.prop(natureBoulder(79, { stone: '#a8a49a' }), natureBoulder(79, { stone: '#a8a49a', lod: 1 }), 9),
    ];
    this.ridge = this.makeRidge();
    scene.add(this.ridge);
  }

  /** o céu nasceu: a água dos rios já pode refletir */
  attach(env: Environment): void {
    this.env = env;
    for (const l of this.late) this.river(l.c, l.br, l.grp);
    this.late.length = 0;
  }

  /* ---------------- um pedaço ---------------- */
  chunk(sA: number, len: number, grp: THREE.Group, R: () => number): LandChunk {
    const road = this.road;
    const out: LandChunk = { ids: [], water: null };
    this.asphaltMesh(sA, len, grp);
    this.groundMesh(sA, len, grp);
    const b = new Bits(road);
    this.furniture(b, sA, len);
    b.build(this.solid, this.line, grp);
    for (const br of road.bridges) {
      const m = (br.s0 + br.s1) / 2;
      if (m < sA || m >= sA + len) continue;
      if (this.env) this.river(out, br, grp);
      else this.late.push({ c: out, br, grp });
    }
    this.plants(out, sA, len, R);
    return out;
  }
  drop(c: LandChunk): void {
    for (const id of c.ids) this.wood.remove(id);
    this.late = this.late.filter((l) => l.c !== c);
    if (c.water) {
      const i = this.waters.indexOf(c.water);
      if (i >= 0) this.waters.splice(i, 1);
      c.water.dispose();
    }
  }

  private asphaltMesh(sA: number, len: number, grp: THREE.Group): void {
    const rows = len / DS + 1;
    const cols = 3;
    const pos = new Float32Array(rows * cols * 3);
    const uv = new Float32Array(rows * cols * 2);
    const idx: number[] = [];
    for (let r = 0; r < rows; r++) {
      const s = sA + r * DS;
      this.road.sample(s, P);
      const cx = Math.cos(P[3]);
      const sz = -Math.sin(P[3]);
      for (let k = 0; k < cols; k++) {
        const lat = (1 - k) * RW;
        pos.set([P[0] + cx * lat, P[1] + (k === 1 ? 0.06 : 0.02), P[2] + sz * lat], (r * cols + k) * 3);
        uv.set([(lat / RW) * 0.5 + 0.5, s / TEXL], (r * cols + k) * 2);
        if (r < rows - 1 && k < cols - 1) {
          const a = r * cols + k;
          idx.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    grp.add(new THREE.Mesh(g, this.roadMat));
  }

  private groundMesh(sA: number, len: number, grp: THREE.Group): void {
    const road = this.road;
    const half = [0, HALF - 0.8, HALF + 0.1, HALF + 0.9, SHOULDER, SHOULDER + 1.5, SHOULDER + 3.2, 13, 16, 20, 25, 31, 38, 47, 58, 71, 86, 103, 122];
    const L = [...half.slice(1).reverse(), ...half.map((v) => -v)];
    const nc = L.length;
    const st = this.tier <= 0 ? DS * 2 : DS;
    const rows = Math.round(len / st) + 1;
    const nv = rows * nc;
    const pos = new Float32Array(nv * 3);
    const col = new Float32Array(nv * 3);
    const nor = new Float32Array(nv * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const SP = splatAttributes(g, nv);
    const idx: number[] = [];
    // alturas primeiro (uma fileira a mais em cada ponta: a normal não quebra na emenda dos pedaços)
    const Y = new Float32Array((rows + 2) * nc);
    for (let r = -1; r <= rows; r++) {
      const s = sA + r * st;
      road.sample(s, P);
      for (let k = 0; k < nc; k++) Y[(r + 1) * nc + k] = road.land(s, L[k], P[1]);
    }
    for (let r = 0; r < rows; r++) {
      const s = sA + r * st;
      road.sample(s, P);
      const [x0, y0, z0, h] = P;
      const cx = Math.cos(h);
      const sz = -Math.sin(h);
      for (let k = 0; k < nc; k++) {
        const lat = L[k];
        const a = Math.abs(lat);
        const vi = r * nc + k;
        const yi = (r + 1) * nc + k;
        const y = Y[yi];
        const x = x0 + cx * lat;
        const z = z0 + sz * lat;
        pos[vi * 3] = x;
        pos[vi * 3 + 1] = y - (a < HALF ? 0.05 : 0);
        pos[vi * 3 + 2] = z;
        const kl = k > 0 ? k - 1 : k;
        const kr = k < nc - 1 ? k + 1 : k;
        const dl = (Y[yi - k + kl] - Y[yi - k + kr]) / (L[kl] - L[kr]);
        const ds = (Y[yi + nc] - Y[yi - nc]) / (2 * st);
        const inv = 1 / Math.sqrt(1 + dl * dl + ds * ds);
        nor[vi * 3] = (-dl * cx - ds * Math.sin(h)) * inv;
        nor[vi * 3 + 1] = inv;
        nor[vi * 3 + 2] = (-dl * sz - ds * Math.cos(h)) * inv;
        // ---- o que cobre o chão ----
        W.fill(0);
        const n1 = fbm2(x * 0.03, z * 0.03, 3, 3);
        const n2 = fbm2(x * 0.14 + 9, z * 0.14, 4, 2);
        W[TL.grass] = 1;
        const dry = ss(0.42, 0.68, n1);
        const wood = ss(0.5, 0.7, this.woodAt(x, z)) * ss(16, 30, a);
        lerpSplat(W, TL.dryGrass, dry * 0.85);
        lerpSplat(W, TL.forestFloor, wood * 0.8);
        let cr = mix(0.3, 0.52, dry);
        let cg = mix(0.44, 0.47, dry);
        let cb = mix(0.13, 0.19, dry);
        const dim = (0.84 + n2 * 0.34) * (1 - wood * 0.35);
        const earth = (f: number, layer: number, q: [number, number, number]) => {
          lerpSplat(W, layer, f);
          cr = mix(cr, q[0], f);
          cg = mix(cg, q[1], f);
          cb = mix(cb, q[2], f);
        };
        // barranco: terra vermelha aparece onde é íngreme; pelada em manchas
        earth(Math.max(ss(0.9, 0.78, inv), ss(0.7, 0.8, n2) * 0.8 * (1 - wood)), TL.redDirt, [0.72, 0.34, 0.17]);
        earth(ss(0.74, 0.6, inv) * 0.7, TL.stone, [0.5, 0.42, 0.36]);
        // acostamento e valeta
        earth((1 - ss(SHOULDER + 0.6, SHOULDER + 3, a + (n2 - 0.5) * 2.4)) * 0.95, TL.redDirt, [0.8, 0.43, 0.23]);
        earth(1 - ss(HALF + 0.7, SHOULDER + 0.4, a + (n2 - 0.5) * 1.2), TL.gravel, [0.72, 0.6, 0.48]);
        // pátio das paradas: terra batida com brita
        let pad = s < 30 ? (1 - ss(4, 30, s)) * (1 - ss(20, 25, a + (n2 - 0.5) * 6)) : 0;
        for (const q of road.stops) {
          const d = Math.abs(s - q.s);
          if (d > 70) continue;
          const l = q.kind === 'town' ? a : lat * q.side;
          if (l < 0) continue;
          pad = Math.max(pad, (1 - ss(46, 56, d + (n2 - 0.5) * 12)) * (1 - ss(28, 35, l + (n2 - 0.5) * 8)));
        }
        if (pad > 0) {
          earth(pad, TL.redDirt, [0.74, 0.46, 0.28]);
          earth(pad * (0.35 + n1 * 0.7) * 0.8, TL.gravel, [0.66, 0.56, 0.46]);
        }
        // beira do rio: areia e lama
        for (const br of road.bridges) {
          const d = Math.abs(s - road.riverAt(br, lat));
          if (d > 40) continue;
          const up = y - (y0 - 6.6);
          earth((1 - ss(1.2, 3.2, up + (n2 - 0.5) * 1.6)) * 0.95, TL.sand, [0.72, 0.56, 0.38]);
          earth(1 - ss(-0.2, 0.6, up), TL.mud, [0.34, 0.24, 0.15]);
        }
        if (road.rampAt(s, lat) >= 0) earth(1, TL.gravel, [0.76, 0.66, 0.52]); // CONSERTOS
        setSplat(SP, vi, W);
        // sombra de canto na valeta e no pé do barranco
        const ao = 1 - 0.28 * ss(SHOULDER + 0.2, SHOULDER + 1.5, a) * (1 - ss(SHOULDER + 1.6, SHOULDER + 3.4, a)) * (1 - pad);
        col[vi * 3] = cr * dim * ao;
        col[vi * 3 + 1] = cg * dim * ao;
        col[vi * 3 + 2] = cb * dim * ao;
        if (r < rows - 1 && k < nc - 1) idx.push(vi, vi + 1, vi + nc, vi + 1, vi + nc + 1, vi + nc);
      }
    }
    g.setIndex(idx);
    const m = new THREE.Mesh(g, this.ground);
    m.receiveShadow = true;
    grp.add(m);
  }

  /** onde tem mata (0..1) */
  private woodAt(x: number, z: number): number {
    return fbm2(x * 0.0125 + 60, z * 0.0125 + 20, 8, 2);
  }

  private free(s: number, lat: number, m = 0): boolean {
    const road = this.road;
    if (s < 40 && Math.abs(lat) < 30 + m) return false;
    for (const st of road.stops) {
      if (Math.abs(st.s - s) > 62 + m) continue;
      if (st.kind === 'town' ? Math.abs(lat) < 38 + m : lat * st.side > 0 && Math.abs(lat) < 38 + m) return false;
    }
    if (road.rampAt(s, lat) >= 0 || road.rampAt(s, lat * 0.8) >= 0) return false;
    for (const br of road.bridges) if (Math.abs(s - road.riverAt(br, lat)) < 17 + m || (s > br.s0 - 8 && s < br.s1 + 8 && Math.abs(lat) < 14)) return false;
    return true;
  }

  private plants(out: LandChunk, sA: number, len: number, R: () => number): void {
    const road = this.road;
    const put = (lat: number, s: number, fn: (x: number, y: number, z: number) => number) => {
      road.sample(s, P);
      const y = road.land(s, lat, P[1]);
      out.ids.push(fn(P[0] + Math.cos(P[3]) * lat, y, P[2] - Math.sin(P[3]) * lat));
    };
    const N = [90, 170, 300, 420][this.tier];
    for (let i = 0; i < N; i++) {
      const s = sA + R() * len;
      const lat = (R() < 0.5 ? 1 : -1) * (14 + Math.pow(R(), 1.2) * 104);
      const pick = R();
      const s0 = R();
      if (!this.free(s, lat)) continue;
      road.sample(s, P);
      const x = P[0] + Math.cos(P[3]) * lat;
      const z = P[2] - Math.sin(P[3]) * lat;
      const w = this.woodAt(x, z);
      const far = ss(40, 90, Math.abs(lat));
      // mata fechada em manchas; no pasto, só árvore solta
      if (s0 > ss(0.44, 0.62, w) * 0.95 + 0.07 + far * 0.35) continue;
      const k = w > 0.52 ? (pick < 0.36 ? 0 : pick < 0.62 ? 1 : pick < 0.78 ? 2 : pick < 0.82 ? 3 : 4) : pick < 0.4 ? 0 : pick < 0.55 ? 3 : pick < 0.7 ? 5 : 4;
      put(lat, s, (a, y, c) => this.wood.plant(this.sp[k], a, y - 0.12, c));
    }
    // capim alto na beira da valeta e da cerca, moita, samambaia na mata, pedra no barranco
    const M = [70, 170, 380, 560][this.tier];
    for (let i = 0; i < M; i++) {
      const s = sA + R() * len;
      const q = R();
      const lat = (R() < 0.5 ? 1 : -1) * (q < 0.6 ? SHOULDER + 2.2 + R() * 7 : 12 + R() * 30);
      const kind = q < 0.55 ? 1 : q < 0.82 ? 0 : q < 0.93 ? 2 : 3;
      const sc = R();
      const rot = R() * 6.28;
      const v = 0.8 + R() * 0.4;
      if (!this.free(s, lat, kind === 1 ? -4 : 0)) continue;
      if (kind === 1) _c.setRGB(0.3 * v, 0.33 * v, 0.1 * v);
      else if (kind === 3) _c.setRGB(v, v, v);
      else _c.setRGB(0.24 * v, 0.38 * v, 0.1 * v);
      const tint = _c.clone();
      put(lat, s, (x, y, z) => this.wood.place(this.low[kind], x, y - (kind === 3 ? 0.2 : 0.04), z, kind === 3 ? 0.4 + sc * 1.1 : kind === 1 ? 0.7 + sc * 0.8 : 0.7 + sc * 0.9, rot, tint));
    }
  }

  /** balizas, cerca de arame, postes com fio, defensa nas curvas, ponte */
  private furniture(b: Bits, sA: number, len: number): void {
    const road = this.road;
    const at = (s: number, lat: number, dy: number, onLand: boolean): THREE.Vector3 => {
      road.sample(s, P);
      return new THREE.Vector3(P[0] + Math.cos(P[3]) * lat, (onLand ? road.land(s, lat, P[1]) : P[1]) + dy, P[2] - Math.sin(P[3]) * lat);
    };
    const put = (g: THREE.BufferGeometry, s: number, lat: number, dy: number, color: number, land = true, ry = 0) => {
      const p = at(s, lat, dy, land);
      b.geo(g, _m.compose(p, _q.setFromAxisAngle(UP, P[3] + ry), _s.set(1, 1, 1)), color);
    };
    const step = (d: number) => Math.ceil(sA / d) * d;
    const curve = (s: number) => {
      road.sample(s, P);
      return P[4];
    };
    // balizas brancas com olho de gato
    for (let s = step(25); s < sA + len; s += 25) {
      if (s < 10 || road.bridgeAt(s) || road.stopAt(s, 60)) continue;
      for (const sd of [1, -1]) {
        if (Math.abs(curve(s)) > 0.0032 && Math.sign(curve(s)) !== sd) continue;
        if (road.rampAt(s, sd * (HALF + 1.5)) >= 0) continue;
        put(MARK, s, sd * (SHOULDER - 0.5), 0.46, 0xf0ede4);
        put(CAT, s, sd * (SHOULDER - 0.5), 0.76, sd > 0 ? 0xffb02e : 0xd23a2a);
      }
    }
    // cerca de mourão com 4 fios
    for (const sd of [1, -1]) {
      const lat = sd * 14.5;
      let prev: THREE.Vector3 | null = null;
      for (let s = step(4) - 4; s < sA + len + 0.1; s += 4) {
        const ok = s > 90 && !road.stopAt(s, 100) && !road.bridges.some((q) => s > q.s0 - 26 && s < q.s1 + 26) && road.rampAt(s, lat) < 0 && road.rampAt(s, sd * 10) < 0;
        if (!ok) {
          prev = null;
          continue;
        }
        const p = at(s, lat, 0, true);
        if (s >= sA && s < sA + len) {
          _q.setFromEuler(new THREE.Euler(Math.sin(s * 3.1) * 0.05, s, Math.sin(s * 1.7) * 0.06));
          b.geo(POST, _m.compose(_p.copy(p).setY(p.y + 0.6), _q, _s.set(1, 0.95 + Math.sin(s * 5.3) * 0.07, 1)), Math.sin(s * 2.3) > 0 ? 0x6f5b46 : 0x857260);
        }
        if (prev && s > sA - 0.1) for (const y of [0.32, 0.62, 0.92, 1.2]) b.wire.push(prev.x, prev.y + y, prev.z, p.x, p.y + y, p.z);
        prev = p;
      }
    }
    // postes de concreto com três fios, de um lado só
    {
      const lat = -11.6;
      const D = 40;
      let prev: THREE.Vector3 | null = null;
      for (let s = step(D) - D; s < sA + len + 0.1; s += D) {
        if (s < 40) continue;
        let q = s;
        for (const br of road.bridges) if (Math.abs(s - road.riverAt(br, lat)) < 16) q = s + (s > (br.s0 + br.s1) / 2 ? 14 : -14);
        const p = at(q, lat, 0, true);
        const h = P[3];
        if (s >= sA && s < sA + len) {
          b.geo(POLE, _m.compose(_p.copy(p).setY(p.y + 4.3), _q.setFromAxisAngle(UP, h), _s.set(1, 1, 1)), 0xa8a296);
          b.geo(ARM, _m.compose(_p.copy(p).setY(p.y + 8.55), _q, _s), 0x7d7466);
          for (const o of [-0.92, 0.1, 0.92]) b.geo(INS, _m.compose(_p.set(p.x + Math.cos(h) * o, p.y + 8.72, p.z - Math.sin(h) * o), _q, _s), 0xe8e4da);
        }
        const c = p.clone();
        c.y += 8.8;
        if (prev && s > sA - 0.1)
          for (const o of [-0.92, 0.1, 0.92]) {
            const ox = Math.cos(h) * o;
            const oz = -Math.sin(h) * o;
            let lx = prev.x + ox;
            let ly = prev.y;
            let lz = prev.z + oz;
            for (let k = 1; k <= 8; k++) {
              const u = k / 8;
              const nx = mix(prev.x, c.x, u) + ox;
              const nz = mix(prev.z, c.z, u) + oz;
              const ny = mix(prev.y, c.y, u) - 1.5 * 4 * u * (1 - u);
              b.wire.push(lx, ly, lz, nx, ny, nz);
              lx = nx;
              ly = ny;
              lz = nz;
            }
          }
        prev = c;
      }
    }
    // defensa metálica (perfil W): por fora das curvas e nas cabeceiras das pontes
    const rail = (sd: number, s0: number, s1: number) => {
      s0 = Math.max(s0, sA);
      s1 = Math.min(s1, sA + len);
      if (s1 - s0 < 1) return;
      const l = HALF + 1.0;
      const pr: P2[] = [[l + 0.02, 0.44], [l - 0.07, 0.49], [l - 0.07, 0.56], [l, 0.61], [l - 0.07, 0.66], [l - 0.07, 0.73], [l + 0.02, 0.78]];
      b.strip(sd > 0 ? pr : pr.map(([a, y]) => [-a, y] as P2).reverse(), s0, s1, 0xb9bdc0, 2);
      b.strip(sd > 0 ? [[l + 0.03, 0.78], [l + 0.03, 0.44]] : [[-l - 0.03, 0.44], [-l - 0.03, 0.78]], s0, s1, 0x8b8f92, 4);
      for (let s = Math.ceil(s0 / 4) * 4; s < s1; s += 4) put(RP, s, sd * (l + 0.13), 0.33, 0x8f9396, false);
    };
    for (let s = Math.floor(sA / 8) * 8; s < sA + len; s += 8) {
      const k = curve(s + 4);
      if (Math.abs(k) < 0.0032 || road.stopAt(s, 70)) continue;
      const sd = k > 0 ? -1 : 1;
      if (road.rampAt(s, sd * (HALF + 2)) >= 0 || road.rampAt(s + 8, sd * (HALF + 2)) >= 0) continue;
      rail(sd, s, s + 8);
    }
    for (const br of road.bridges) {
      for (const sd of [1, -1]) {
        rail(sd, br.s0 - 28, br.s0 - 4);
        rail(sd, br.s1 + 4, br.s1 + 28);
      }
      const a = Math.max(sA, br.s0 - 4);
      const z = Math.min(sA + len, br.s1 + 4);
      if (z > a) {
        // tabuleiro (laje e vigas) e barreira de concreto com corrimão
        const e = HALF + 0.95;
        b.strip([[e, 0], [e, -0.42], [e - 0.9, -0.55], [e - 1.3, -1.5], [e - 2, -1.5], [e - 2.2, -0.6], [-e + 2.2, -0.6], [-e + 2, -1.5], [-e + 1.3, -1.5], [-e + 0.9, -0.55], [-e, -0.42], [-e, 0]].reverse() as P2[], a, z, 0xa29c90, 8);
        for (const sd of [1, -1]) {
          const q: P2[] = [[HALF + 0.12, 0.0], [HALF + 0.2, 0.1], [HALF + 0.42, 0.36], [HALF + 0.52, 0.86], [HALF + 0.74, 0.86], [e, -0.05]];
          b.strip(sd > 0 ? q : q.map(([l, y]) => [-l, y] as P2).reverse(), a, z, 0xc2bcae, 8);
          const r = HALF + 0.63;
          const rr: P2[] = [[-0.05, 1.12], [0.05, 1.12], [0.05, 1.22], [-0.05, 1.22], [-0.05, 1.12]].map(([l, y]) => [sd * r + l, y] as P2).reverse();
          b.strip(rr, a, z, 0x8f9396, 8);
          for (let s = Math.ceil(a / 4) * 4; s < z; s += 4) {
            const p = at(s, sd * r, 1.0, false);
            b.geo(CAT, _m.compose(p, _q.setFromAxisAngle(UP, P[3]), _s.set(0.8, 2.2, 0.8)), 0x8f9396);
          }
        }
      }
      for (let s = br.s0 + 9; s < br.s1 - 4; s += 15) {
        if (s < sA || s >= sA + len) continue;
        put(CAP, s, 0, -1.92, 0x9b9588, false);
        put(PIL, s, 3.4, -6.3, 0x938d80, false);
        put(PIL, s, -3.4, -6.3, 0x938d80, false);
      }
      for (const s of [br.s0 - 0.6, br.s1 + 0.6]) if (s >= sA && s < sA + len) put(ABUT, s, 0, -2.3, 0x9b9588, false);
    }
  }

  private river(out: LandChunk, br: Bridge, grp: THREE.Group): void {
    const env = this.env!;
    const road = this.road;
    const path: THREE.Vector3[] = [];
    const m = (br.s0 + br.s1) / 2;
    road.sample(m, P);
    const [mx, y0, mz, h] = P;
    for (let lat = -132; lat <= 132.1; lat += 22) {
      const s = road.riverAt(br, lat);
      road.sample(s, P);
      path.push(new THREE.Vector3(P[0] + Math.cos(P[3]) * lat, y0 - 6.6, P[2] - Math.sin(P[3]) * lat));
    }
    const w = Water.river(env.quality, env.sky, path, 34, { look: 'water', depth: 2.4, shore: 0.8, rough: 0.6 });
    // profundidade pelo próprio terreno: raso transparente, espuma na margem e nos pilares
    const fx = Math.sin(h);
    const fz = Math.cos(h);
    w.setDepth(
      (x, z) => {
        const dx = x - mx;
        const dz = z - mz;
        const s = m + dx * fx + dz * fz;
        const lat = dx * fz - dz * fx;
        let d = y0 - 6.6 - road.land(s, lat, y0);
        for (let q = br.s0 + 9; q < br.s1 - 4; q += 15) d = Math.min(d, Math.hypot(s - q, Math.abs(lat) - 3.4) - 0.75);
        return d;
      },
      { x0: mx - 80, z0: mz - 80, x1: mx + 80, z1: mz + 80 },
      this.tier <= 1 ? 96 : 160,
    );
    grp.add(w.mesh);
    out.water = w;
    this.waters.push(w);
  }

  /** serras ao longe: duas camadas em volta da câmera, cor misturada com a névoa da hora */
  private makeRidge(): THREE.Mesh {
    const pos: number[] = [];
    const lay: number[] = [];
    const idx: number[] = [];
    const n = 150;
    for (let q = 0; q < 2; q++) {
      const b = pos.length / 3;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const u = [Math.cos(a) * 3 + 10 + q * 9, Math.sin(a) * 3 + 10];
        const f = fbm2(u[0], u[1], 31 + q, 5);
        const sharp = 1 - Math.abs(fbm2(u[0] * 1.7, u[1] * 1.7, 51 + q, 4) * 2 - 1);
        const y = q ? 0.012 + Math.max(0, f - 0.32) * 0.16 + sharp * 0.012 : 0.03 + Math.max(0, f - 0.25) * 0.3 + sharp * 0.03;
        pos.push(Math.cos(a), -0.08, Math.sin(a), Math.cos(a), y, Math.sin(a));
        lay.push(q, 0, q, 1);
        if (i < n) idx.push(b + i * 2, b + i * 2 + 1, b + i * 2 + 2, b + i * 2 + 1, b + i * 2 + 3, b + i * 2 + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aL', new THREE.Float32BufferAttribute(lay, 2));
    g.setIndex(idx);
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        depthWrite: false,
        uniforms: this.ridgeU,
        vertexShader: 'attribute vec2 aL; varying vec2 vL; varying vec3 vP; void main(){ vL = aL; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `uniform vec3 uA; uniform vec3 uB; varying vec2 vL; varying vec3 vP;
          float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
          void main(){
            float a = atan(vP.z, vP.x);
            float t = n(vec2(a * 46.0, vP.y * 150.0)) * 0.5 + n(vec2(a * 130.0, vP.y * 420.0)) * 0.5;
            // o pé da serra se dissolve na névoa
            float k = (vL.x > 0.5 ? 0.8 : 0.45) * smoothstep(-0.03, 0.05, vP.y) * (0.75 + t * 0.5);
            gl_FragColor = vec4(mix(uA, uB, k), 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = -9;
    return m;
  }

  /** por quadro */
  update(dt: number, cam: THREE.PerspectiveCamera, rain: number): void {
    for (const w of this.waters) w.update(dt, cam);
    this.ridge.position.copy(cam.position);
    this.ridge.scale.setScalar(cam.far * 0.9);
    const L = this.env?.sky.light;
    if (L) {
      this.ridgeU.uA.value.copy(L.fogColor);
      const lum = L.hemiIntensity * 0.3 + L.sunIntensity * Math.max(0.1, L.dir.y) * 0.25;
      this.ridgeU.uB.value.setRGB(0.05, 0.11, 0.075).multiplyScalar(lum);
    }
    // asfalto molhado: escurece e brilha
    this.wet.value += (Math.min(1, rain * 1.6) - this.wet.value) * Math.min(1, dt * (rain > this.wet.value ? 0.4 : 0.06));
    const k = this.wet.value;
    this.roadMat.color.setScalar(1 - k * 0.42);
    if (this.roadMat instanceof THREE.MeshStandardMaterial) {
      this.roadMat.roughness = 0.93 - k * 0.66;
      this.roadMat.envMapIntensity = 0.6 + k * 0.5;
    }
    this.ground.color.setScalar(1 - k * 0.25);
  }

  dispose(): void {
    this.wood.dispose();
    for (const w of this.waters) w.dispose();
    this.waters.length = 0;
    this.scene.remove(this.ridge);
    this.ridge.geometry.dispose();
    (this.ridge.material as THREE.Material).dispose();
    this.roadMat.dispose();
    this.ground.dispose();
    this.solid.dispose();
    this.line.dispose();
  }
}
