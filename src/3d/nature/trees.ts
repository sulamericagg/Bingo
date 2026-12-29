/* ============================================================
 *  NATUREZA — árvores que CRESCEM: tronco torto com casca e raiz aparente,
 *  galhos que se dividem até a borda da copa, tufos de folha com recorte,
 *  sombra dentro da copa (quem está coberto fica escuro) e cor por idade.
 *
 *  O esqueleto é um só por espécie+semente; cada nível de detalhe desenha o
 *  MESMO esqueleto com menos: a silhueta não muda na troca.
 *   nível 0 completo  ~3–6 mil tri   (perto, Alto)
 *   nível 1 médio     ~0,6–1,2 mil   (perto nos níveis baixos, meio nos altos)
 *   nível 2 simples   ~120–250       (longe / quem ainda não usa cartaz)
 *   cartaz            2              (src/3d/vis/impostor.ts)
 *
 *  API de sempre: natureTree({ kind, h, trunk, leaf, leaf2, seed, lod }) →
 *  uma geometria para InstancedMesh com natureMat(). lod 0 = médio, lod 1 =
 *  simples; detail escolhe direto (0 | 1 | 2).
 * ============================================================ */
import * as THREE from 'three';
import type { BarkName, CellName } from './atlas';
import { rng } from './noise';
import { PlantMesh, type RGB3, type V3 } from './plant';

export type TreeKind =
  // nomes de sempre (os jogos pedem por eles)
  | 'oak' | 'broad' | 'blossom' | 'cloud' | 'pine' | 'snowpine' | 'birch' | 'acacia' | 'palm' | 'willow' | 'twisty' | 'bamboo'
  // espécies reconhecíveis
  | 'mango' | 'ipe' | 'eucalyptus' | 'rubber' | 'coconut' | 'acai' | 'cherry' | 'dead' | 'mangrove';

export interface TreeSpec {
  kind: TreeKind;
  /** altura total aproximada (m) */
  h: number;
  trunk?: string;
  trunkDark?: string;
  leaf?: string;
  leaf2?: string;
  seed?: number;
  /** 0 = perto (malha média), 1 = longe (malha simples) */
  lod?: 0 | 1;
  /** escolhe a malha direto: 0 completa, 1 média, 2 simples (ganha de lod) */
  detail?: 0 | 1 | 2;
  /** frutos/flores pequenas (cor) — só de perto */
  fruit?: string;
  /** salpicos claros na copa (flores) */
  speck?: string;
  /** planta modelada fora daqui (o resto da mata não sabe a diferença) */
  make?: (detail: 0 | 1 | 2, seed: number, h: number) => THREE.BufferGeometry;
  /** 0 nova … 1 velha: tronco, inclinação, falhas na copa (padrão: pela semente) */
  age?: number;
}

const TAU = Math.PI * 2;
const GOLD = 2.399963;

/* ------------------------------ espécies ------------------------------ */

interface Broad {
  bark: BarkName;
  leaf: CellName;
  /** raio do pé (fração da altura) */
  r0: number;
  /** topo do tronco (fração) e onde sai o 1º galho */
  top: number;
  first: number;
  /** copa: centro (fração), raio, para cima, para baixo */
  cy: number;
  rx: number;
  ru: number;
  rd: number;
  /** forma: 2 = elipse, >2 = caixa, <2 = cone */
  pw: number;
  nB: number;
  nS: number;
  /** tufos por galho fino */
  nL: number;
  /** tamanho do tufo (fração da altura) */
  sz: number;
  /** quanto o tufo pende (0..1) */
  hang: number;
  /** subida do galho antes de abrir (0 deitado … 1 em pé) */
  rise: number;
  lean: number;
  wob: number;
  /** raízes: força do alargamento e raízes soltas */
  flare: number;
  roots: number;
  /** raízes-escora (mangue): altura de onde saem, fração da altura */
  stilt?: number;
  /** falhas entre galhos (0 = copa fechada) */
  gap: number;
  asp?: number;
  trunk: string;
  leafA: string;
  leafB: string;
}

const B: Record<string, Broad> = {
  oak: { bark: 'furrow', leaf: 'oval', r0: 0.036, top: 0.72, first: 0.3, cy: 0.64, rx: 0.36, ru: 0.34, rd: 0.26, pw: 2.3, nB: 14, nS: 6, nL: 6, sz: 0.13, hang: 0.15, rise: 0.4, lean: 0.03, wob: 0.03, flare: 1.1, roots: 5, gap: 0.2, trunk: '#6e5a44', leafA: '#6f9a3c', leafB: '#38601f' },
  // mangueira: baixa, redonda, fechada até perto do chão, folha comprida escura
  mango: { bark: 'furrow', leaf: 'mango', r0: 0.046, top: 0.62, first: 0.2, cy: 0.58, rx: 0.45, ru: 0.4, rd: 0.33, pw: 2.5, nB: 15, nS: 7, nL: 7, sz: 0.125, hang: 0.3, rise: 0.35, lean: 0.03, wob: 0.03, flare: 1, roots: 5, gap: 0.08, trunk: '#5c4c3c', leafA: '#5d8a34', leafB: '#24481c' },
  // ipê-amarelo: florido e quase sem folha, galho à mostra
  ipe: { bark: 'furrow', leaf: 'ipe', r0: 0.03, top: 0.74, first: 0.36, cy: 0.7, rx: 0.33, ru: 0.28, rd: 0.24, pw: 2, nB: 13, nS: 6, nL: 5, sz: 0.115, hang: 0.05, rise: 0.55, lean: 0.03, wob: 0.045, flare: 0.8, roots: 4, gap: 0.26, trunk: '#6a5a4a', leafA: '#ffd21c', leafB: '#d99a08' },
  // eucalipto: fuste alto e liso, copa rala lá em cima, folha pendurada
  eucalyptus: { bark: 'peel', leaf: 'euca', r0: 0.022, top: 0.93, first: 0.5, cy: 0.77, rx: 0.17, ru: 0.24, rd: 0.26, pw: 2, nB: 15, nS: 4, nL: 4, sz: 0.092, hang: 0.75, rise: 0.75, lean: 0.03, wob: 0.02, flare: 0.5, roots: 0, gap: 0.4, trunk: '#b8a68e', leafA: '#7d9a68', leafB: '#466246' },
  // seringueira / tropical alta: fuste limpo, sapopemas, copa em guarda-chuva
  rubber: { bark: 'peel', leaf: 'glossy', r0: 0.032, top: 0.84, first: 0.56, cy: 0.8, rx: 0.34, ru: 0.18, rd: 0.18, pw: 2.4, nB: 15, nS: 6, nL: 6, sz: 0.112, hang: 0.28, rise: 0.45, lean: 0.03, wob: 0.02, flare: 2.1, roots: 6, gap: 0.22, trunk: '#8a7f6e', leafA: '#5c8f38', leafB: '#244c22' },
  cherry: { bark: 'furrow', leaf: 'cherry', r0: 0.038, top: 0.6, first: 0.24, cy: 0.62, rx: 0.42, ru: 0.32, rd: 0.24, pw: 2.2, nB: 14, nS: 6, nL: 6, sz: 0.122, hang: 0.18, rise: 0.4, lean: 0.06, wob: 0.06, flare: 0.8, roots: 4, gap: 0.24, trunk: '#5e463e', leafA: '#ffc6dc', leafB: '#ee9dbd' },
  birch: { bark: 'birch', leaf: 'small', r0: 0.021, top: 0.95, first: 0.28, cy: 0.64, rx: 0.19, ru: 0.36, rd: 0.34, pw: 1.8, nB: 17, nS: 4, nL: 4, sz: 0.088, hang: 0.55, rise: 0.65, lean: 0.03, wob: 0.03, flare: 0.5, roots: 0, gap: 0.3, trunk: '#e6e0d4', leafA: '#9ab848', leafB: '#5c8030' },
  acacia: { bark: 'furrow', leaf: 'small', r0: 0.036, top: 0.66, first: 0.42, cy: 0.83, rx: 0.52, ru: 0.12, rd: 0.09, pw: 3, nB: 13, nS: 7, nL: 8, sz: 0.115, hang: 0, rise: 0.6, lean: 0.07, wob: 0.06, flare: 0.8, roots: 4, gap: 0.2, trunk: '#6a543e', leafA: '#84a044', leafB: '#46662a' },
  willow: { bark: 'furrow', leaf: 'willow', r0: 0.048, top: 0.6, first: 0.36, cy: 0.66, rx: 0.4, ru: 0.32, rd: 0.16, pw: 2.2, nB: 12, nS: 5, nL: 5, sz: 0.24, hang: 1.6, rise: 0.6, lean: 0.05, wob: 0.05, flare: 1.1, roots: 5, gap: 0.12, asp: 0.62, trunk: '#62523e', leafA: '#8eae4c', leafB: '#4a7030' },
  // retorcida: folhagem rala, tronco velho
  twisty: { bark: 'furrow', leaf: 'oval', r0: 0.05, top: 0.62, first: 0.3, cy: 0.66, rx: 0.4, ru: 0.28, rd: 0.24, pw: 2, nB: 9, nS: 5, nL: 3, sz: 0.12, hang: 0.1, rise: 0.3, lean: 0.12, wob: 0.13, flare: 1.4, roots: 6, gap: 0.5, trunk: '#4e4238', leafA: '#6c8450', leafB: '#36482e' },
  // mangue: copa baixa e fechada em cima de um arco de raízes-escora
  mangrove: { bark: 'furrow', leaf: 'glossy', r0: 0.026, top: 0.72, first: 0.38, cy: 0.7, rx: 0.4, ru: 0.26, rd: 0.2, pw: 2.4, nB: 13, nS: 6, nL: 6, sz: 0.12, hang: 0.12, rise: 0.4, lean: 0.06, wob: 0.06, flare: 0.3, roots: 13, stilt: 0.24, gap: 0.16, trunk: '#7a6450', leafA: '#6a9238', leafB: '#2c5224' },
  dead: { bark: 'furrow', leaf: 'twig', r0: 0.04, top: 0.74, first: 0.28, cy: 0.64, rx: 0.34, ru: 0.32, rd: 0.22, pw: 2, nB: 9, nS: 4, nL: 2, sz: 0.19, hang: -0.1, rise: 0.5, lean: 0.08, wob: 0.08, flare: 1.2, roots: 5, gap: 0.2, trunk: '#8a8178', leafA: '#847e78', leafB: '#5a5450' },
};
const ALIAS: Partial<Record<TreeKind, string>> = { broad: 'mango', cloud: 'rubber', blossom: 'cherry' };

/* ------------------------------ cor ------------------------------ */

const _hsl = { h: 0, s: 0, l: 0 };
const _c = new THREE.Color();
/** puxa a cor pedida pelo jogo para uma cor de planta real (verde de folha tem pouca saturação e é escuro) */
function natural(hex: string, bark = false): RGB3 {
  _c.set(hex).getHSL(_hsl, THREE.SRGBColorSpace);
  let { h, s, l } = _hsl;
  const deg = h * 360;
  if (bark) {
    s *= 0.72;
    l = Math.min(0.88, l * 1.2 + 0.17);
  } else if (deg > 62 && deg < 172) {
    // verdes: um pouco para o oliva, menos vivos
    h = (deg + (92 - deg) * 0.34) / 360;
    s = Math.min(0.56, s * 0.82);
    l = Math.min(0.44, l * 1.02 + 0.02);
  } else {
    s *= 0.92;
    l = Math.min(0.92, l * 1.04);
  }
  _c.setHSL(h, s, l, THREE.SRGBColorSpace);
  return [_c.r, _c.g, _c.b];
}
const mix = (a: RGB3, b: RGB3, t: number): RGB3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/* ------------------------------ esqueleto ------------------------------ */

interface Limb {
  pts: THREE.Vector3[];
  r: number[];
  /** 0 tronco, 1 galho, 2 galho fino, −1 raiz */
  lv: number;
  phase: number;
  f0: number;
  f1: number;
}
interface Tuft {
  p: V3;
  dir: V3;
  side: V3;
  L: number;
  W: number;
  n: V3;
  ao: number;
  tone: number;
  phase: number;
  flex: number;
  flip: boolean;
  /** ordem de importância (amostragem do ponto mais longe) */
  rank: number;
}
interface Skel {
  limbs: Limb[];
  tufts: Tuft[];
  flareR: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
function bez(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, t: number, out: THREE.Vector3): THREE.Vector3 {
  const u = 1 - t;
  return out.set(0, 0, 0).addScaledVector(a, u * u).addScaledVector(b, 2 * u * t).addScaledVector(c, t * t);
}
function limb(a: THREE.Vector3, ctl: THREE.Vector3, e: THREE.Vector3, seg: number, r0: number, r1: number, jit: number, R: () => number): { pts: THREE.Vector3[]; r: number[] } {
  const pts: THREE.Vector3[] = [];
  const r: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const p = bez(a, ctl, e, t, new THREE.Vector3());
    if (i && i < seg) p.add(new THREE.Vector3((R() - 0.5) * jit, (R() - 0.5) * jit * 0.7, (R() - 0.5) * jit));
    pts.push(p);
    r.push(lerp(r0, r1, Math.pow(t, 0.8)));
  }
  return { pts, r };
}

function growBroad(s: TreeSpec, q: Broad, R: () => number): Skel {
  const h = s.h;
  const age = s.age ?? 0.25 + R() * 0.6;
  const limbs: Limb[] = [];
  const tufts: Tuft[] = [];
  const la = R() * TAU;
  const lean = h * q.lean * (0.4 + age * 1.2);
  const top = h * q.top * (0.95 + R() * 0.1);
  const r0 = h * q.r0 * (0.82 + age * 0.4);
  const rTop = r0 * 0.22;
  // tronco: inclina e ondula
  const n = 11;
  const tp: THREE.Vector3[] = [];
  const tr: number[] = [];
  const w1 = R() * 6;
  const w2 = R() * 6;
  for (let i = 0; i <= n; i++) {
    const t = i === 0 ? 0 : Math.pow(i / n, 1.25);
    const y = i === 0 ? -0.35 : t * top;
    const wv = h * q.wob * Math.min(1, t * 2.2);
    tp.push(new THREE.Vector3(Math.cos(la) * lean * t * t + Math.sin(t * 4.2 + w1) * wv - Math.sin(w1) * wv * (1 - t), y, Math.sin(la) * lean * t * t + Math.cos(t * 3.6 + w2) * wv - Math.cos(w2) * wv * (1 - t)));
    const fork = t > q.first / q.top ? 1 - 0.35 * ((t - q.first / q.top) / (1 - q.first / q.top)) : 1;
    tr.push(lerp(r0, rTop, Math.pow(t, 0.9)) * fork);
  }
  limbs.push({ pts: tp, r: tr, lv: 0, phase: 0, f0: 0, f1: 0 });
  const atT = (y: number, out: THREE.Vector3): number => {
    let i = 1;
    while (i < n && tp[i].y < y) i++;
    const k = Math.min(1, Math.max(0, (y - tp[i - 1].y) / (tp[i].y - tp[i - 1].y)));
    out.lerpVectors(tp[i - 1], tp[i], k);
    return lerp(tr[i - 1], tr[i], k);
  };
  // raízes que saem do pé e entram no chão
  for (let k = 0; k < q.roots; k++) {
    const a = (k / q.roots) * TAU + R() * 0.7;
    if (q.stilt) {
      // arco: sai do tronco, sobe um tico, desce em curva e finca longe
      const hy = h * q.stilt * (0.35 + 0.65 * (((k * 5) % q.roots) / q.roots));
      const far = h * (0.09 + hy / h * 0.62) * (0.85 + R() * 0.4);
      const s0 = new THREE.Vector3();
      const sr = atT(hy, s0);
      s0.x += Math.cos(a) * sr * 0.4;
      s0.z += Math.sin(a) * sr * 0.4;
      const s2 = new THREE.Vector3(Math.cos(a) * far, -0.35, Math.sin(a) * far);
      const sc = new THREE.Vector3(Math.cos(a) * far * 0.85, hy * 0.95, Math.sin(a) * far * 0.85);
      limbs.push({ ...limb(s0, sc, s2, 6, r0 * 0.36, r0 * 0.2, r0 * 0.25, R), lv: -1, phase: 0, f0: 0, f1: 0 });
      continue;
    }
    const L = r0 * (2.6 + R() * 2.8) * (0.7 + q.flare * 0.3);
    const p0 = new THREE.Vector3(Math.cos(a) * r0 * 0.55, r0 * (0.9 + R() * 0.7) * (0.6 + q.flare * 0.4), Math.sin(a) * r0 * 0.55);
    const a2 = a + (R() - 0.5) * 0.8;
    const p2 = new THREE.Vector3(Math.cos(a2) * L, -0.3, Math.sin(a2) * L);
    const c = new THREE.Vector3(Math.cos(a) * L * 0.5, r0 * 0.12, Math.sin(a) * L * 0.5);
    limbs.push({ ...limb(p0, c, p2, 5, r0 * 0.42, r0 * 0.12, r0 * 0.12, R), lv: -1, phase: 0, f0: 0, f1: 0 });
  }
  // galhos: cada um mira um ponto da borda da copa
  const C = new THREE.Vector3();
  atT(Math.min(top, h * q.cy), C);
  C.y = h * q.cy;
  const rx = h * q.rx * (0.9 + R() * 0.2);
  const ex = 0.88 + R() * 0.24;
  const a0 = R() * TAU;
  const A = new THREE.Vector3();
  const E = new THREE.Vector3();
  const K = new THREE.Vector3();
  const lobes: THREE.Vector3[] = [];
  const nB = q.nB;
  for (let i = 0; i < nB; i++) {
    const f = (i + 0.5) / nB;
    const az = a0 + i * GOLD + (R() - 0.5) * 0.5;
    const ph = lerp(-0.72, 0.94, Math.pow(f, 0.85)) + (R() - 0.5) * 0.12;
    const rad = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(ph), q.pw)), 1 / q.pw) * rx * (0.82 + R() * 0.3);
    E.set(C.x + Math.cos(az) * rad * ex, C.y + ph * h * (ph > 0 ? q.ru : q.rd), C.z + (Math.sin(az) * rad) / ex);
    const ya = Math.min(top * 0.985, lerp(h * q.first, top, Math.pow(f, 1.15)));
    const ra = atT(ya, A);
    // a base do galho nunca fica acima da ponta demais: galho cai de cima só no chorão
    const d = E.clone().sub(A);
    const L = d.length();
    K.copy(A).addScaledVector(d, 0.42);
    K.y += L * (q.rise * 0.42 - 0.1);
    const br = Math.min(ra * 0.72, r0 * 0.1 + L * 0.02 + ra * 0.22);
    const g = limb(A, K, E, 6, br, br * 0.24, L * 0.045 * (1 + q.wob * 12), R);
    const phase = R();
    limbs.push({ ...g, lv: 1, phase, f0: 0, f1: 0.55 });
    lobes.push(E.clone().lerp(A, 0.22));
    // galhos finos: alternados, enchem o lóbulo
    for (let k = 0; k <= q.nS; k++) {
      const last = k === q.nS;
      const t = last ? 0.97 : lerp(0.36, 0.95, (k + R() * 0.6) / q.nS);
      const si = Math.min(5, Math.floor(t * 6));
      const P = new THREE.Vector3().lerpVectors(g.pts[si], g.pts[si + 1], t * 6 - si);
      const T = new THREE.Vector3().subVectors(g.pts[si + 1], g.pts[si]).normalize();
      const Sd = new THREE.Vector3().crossVectors(T, new THREE.Vector3(0, 1, 0)).normalize();
      if (!Number.isFinite(Sd.x) || Sd.lengthSq() < 0.1) Sd.set(1, 0, 0);
      const Up = new THREE.Vector3().crossVectors(Sd, T);
      const roll = k * 2.4 + R() * 1.1;
      const D = T.clone()
        .multiplyScalar(last ? 1 : 0.62)
        .addScaledVector(Sd, last ? 0 : Math.cos(roll) * 0.85)
        .addScaledVector(Up, last ? 0.1 : Math.sin(roll) * 0.7 + 0.15)
        .normalize();
      const SL = (last ? 0.16 : lerp(0.34, 0.2, t)) * rx * (0.8 + R() * 0.45) * (q.gap > 0.3 ? 1.12 : 1);
      const e2 = P.clone().addScaledVector(D, SL);
      e2.y -= SL * Math.max(0, q.hang) * 0.25;
      const c2 = P.clone().addScaledVector(D, SL * 0.5);
      c2.y += SL * 0.1;
      const g2 = limb(P, c2, e2, 3, br * lerp(0.42, 0.26, t), br * 0.08, SL * 0.08, R);
      limbs.push({ ...g2, lv: 2, phase, f0: 0.3 * t, f1: 0.8 });
      if (R() < q.gap * 0.42) continue;
      for (let m = 0; m < q.nL; m++) {
        const u = q.nL === 1 ? 1 : lerp(0.3, 1, m / (q.nL - 1));
        const p = bez(P, c2, e2, u, new THREE.Vector3());
        const out = p.clone().sub(C);
        out.y *= 0.8;
        out.normalize();
        const dir = D.clone().multiplyScalar(0.55).addScaledVector(out, 0.6);
        dir.x += (R() - 0.5) * 1.15;
        dir.y += (R() - 0.5) * 0.9 + 0.12 - q.hang;
        dir.z += (R() - 0.5) * 1.15;
        dir.normalize();
        const sd = new THREE.Vector3((R() - 0.5) * 2, (R() - 0.5) * 1.2, (R() - 0.5) * 2);
        sd.addScaledVector(dir, -sd.dot(dir)).normalize();
        const z = h * q.sz * (0.8 + R() * 0.45);
        tufts.push({ p: [p.x - dir.x * z * 0.18, p.y - dir.y * z * 0.18, p.z - dir.z * z * 0.18], dir: [dir.x, dir.y, dir.z], side: [sd.x, sd.y, sd.z], L: z, W: z * (q.asp ?? 1), n: [0, 1, 0], ao: 1, tone: R(), phase, flex: 0.5 + u * 0.4, flip: R() < 0.5, rank: 0 });
      }
    }
  }
  shade(tufts, C, rx, h * q.ru, h * q.rd, lobes);
  rank(tufts);
  return { limbs, tufts, flareR: q.flare };
}

/** normal de volume (lóbulo + copa) e sombra de dentro: conta folhagem no caminho do céu */
function shade(ts: Tuft[], C: THREE.Vector3, rx: number, ru: number, rd: number, lobes: THREE.Vector3[]): void {
  const c = ts.map((t): V3 => [t.p[0] + t.dir[0] * t.L * 0.5, t.p[1] + t.dir[1] * t.L * 0.5, t.p[2] + t.dir[2] * t.L * 0.5]);
  const step = ts.length > 420 ? 2 : 1;
  const reach = rx * 0.75;
  ts.forEach((t, i) => {
    const [x, y, z] = c[i];
    let lb = lobes[0];
    let bd = 1e9;
    for (const l of lobes) {
      const d = (l.x - x) ** 2 + (l.y - y) ** 2 + (l.z - z) ** 2;
      if (d < bd) {
        bd = d;
        lb = l;
      }
    }
    const qx = (x - C.x) / rx;
    const qy = (y - C.y) / (y > C.y ? ru : rd);
    const qz = (z - C.z) / rx;
    const ql = Math.hypot(qx, qy, qz) || 1;
    const lx = x - (lb?.x ?? C.x);
    const ly = y - (lb?.y ?? C.y);
    const lz = z - (lb?.z ?? C.z);
    const ll = Math.hypot(lx, ly, lz) || 1;
    const nx = (qx / ql) * 0.72 + (lx / ll) * 0.45;
    // folha de baixo olha para o lado, não para o chão: recebe a luz do céu e a rebatida, não vira mancha preta
    const ny = Math.max(-0.12, (qy / ql) * 0.62 + (ly / ll) * 0.42 + 0.3);
    const nz = (qz / ql) * 0.72 + (lz / ll) * 0.45;
    const nl = Math.hypot(nx, ny, nz) || 1;
    t.n = [nx / nl, ny / nl, nz / nl];
    // para cima e para fora
    const ox = (qx / ql) * 0.6;
    const oy = 0.8;
    const oz = (qz / ql) * 0.6;
    let occ = 0;
    for (let j = 0; j < c.length; j += step) {
      const dx = c[j][0] - x;
      const dy = c[j][1] - y;
      const dz = c[j][2] - z;
      const d = Math.hypot(dx, dy, dz);
      if (d < 1e-3 || d > reach) continue;
      const k = (dx * ox + dy * oy + dz * oz) / d;
      if (k > 0.25) occ += (k - 0.25) * (1 - d / reach);
    }
    occ *= step;
    t.ao = Math.min(1, 0.54 + 0.46 * Math.exp((-occ * 0.09 * 300) / Math.max(300, ts.length))) * (0.8 + 0.2 * Math.min(1, ql));
  });
}

/** ordem em que os tufos entram nos níveis: sempre o mais distante dos já escolhidos (cobre a copa por igual) */
function rank(ts: Tuft[], weight?: (t: Tuft) => number): void {
  const n = ts.length;
  if (!n) return;
  const d = new Float32Array(n).fill(1e9);
  const w = weight ? ts.map(weight) : null;
  const used = new Uint8Array(n);
  let cur = 0;
  const lim = Math.min(n, 260);
  for (let k = 0; k < lim; k++) {
    used[cur] = 1;
    ts[cur].rank = k;
    let best = -1;
    let bi = 0;
    const p = ts[cur].p;
    for (let i = 0; i < n; i++) {
      if (used[i]) continue;
      const q = ts[i].p;
      const v = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
      if (v < d[i]) d[i] = v;
      const g = w ? d[i] * w[i] : d[i];
      if (g > best) {
        best = g;
        bi = i;
      }
    }
    cur = bi;
  }
  let r = lim;
  for (let i = 0; i < n; i++) if (!used[i]) ts[i].rank = r++;
}

/* ------------------------------ malha do esqueleto ------------------------------ */

interface Look {
  bark: BarkName;
  leaf: CellName;
  trunk: RGB3;
  a: RGB3;
  b: RGB3;
  speck?: RGB3;
  /** cor clara nos tufos de cima (neve) */
  snow?: boolean;
}

function every<T>(a: T[], k: number): T[] {
  // guarda as pontas; pega ~k pontos
  if (a.length <= k) return a;
  const o: T[] = [];
  for (let i = 0; i < k; i++) o.push(a[Math.round((i / (k - 1)) * (a.length - 1))]);
  return o;
}

/** quantos tufos em cada nível */
const TUFTS = [1e9, 150, 50];
/** o pinheiro mostra o tronco entre os ramos: precisa de mais tufos ao simplificar */
const TUFTS_PINE = [1e9, 210, 66];

function meshSkel(m: PlantMesh, sk: Skel, lk: Look, d: 0 | 1 | 2): void {
  const tr = sk.limbs[0];
  const h1 = tr.pts[tr.pts.length - 1].y;
  const lobeA = 0.7;
  const nl = 5;
  let nb = 0;
  for (const L of sk.limbs) {
    if (L.lv === 0) {
      const seg = [14, 8, 5][d];
      const pts = d === 0 ? tr.pts : every(tr.pts, d === 1 ? 7 : 4);
      const r = d === 0 ? tr.r : every(tr.r, d === 1 ? 7 : 4);
      // anéis extras no pé para o alargamento da raiz
      if (d < 2) {
        const r0 = r[0];
        const p = pts.slice();
        const q = r.slice();
        const dir = new THREE.Vector3().subVectors(pts[1], pts[0]);
        const ys = d === 0 ? [0.02, 0.35, 0.9, 1.9] : [0.3, 1.4];
        let ins = 1;
        for (const y of ys) {
          const yy = y * r0 * 1.8;
          const t = (yy - pts[0].y) / Math.max(0.01, dir.y);
          if (t >= 1 || t <= 0) continue;
          p.splice(ins, 0, pts[0].clone().addScaledVector(dir, t));
          q.splice(ins, 0, lerp(r[0], r[1], t));
          ins++;
        }
        m.tube(p, q, seg, lk.bark, d === 0 ? 3 : 2, lk.trunk, {
          ao: (j) => (0.5 + 0.5 * Math.min(1, Math.max(0, p[j].y) / (r0 * 5))) * (lk.leaf === 'pine' ? (p[j].y > h1 * 0.22 ? 0.5 : 1) : p[j].y > h1 * 0.55 ? 0.82 : 1),
          flare: (j, a) => {
            const k = Math.max(0, 1 - Math.max(0, p[j].y) / (r0 * 4.2));
            return 1 + k * k * k * sk.flareR * (0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.cos(a * nl + lobeA), 1.6)) + 0.05 * Math.sin(a * 3 + p[j].y * 1.7);
          },
          cap: false,
        });
      } else m.tube(pts, r.map((v, i) => (i ? v : v * (1 + sk.flareR * 0.35))), seg, lk.bark, 1, lk.trunk, { ao: (j) => (j ? (lk.leaf === 'pine' ? 0.45 : 0.85) : 0.55) });
      continue;
    }
    if (L.lv === -1) {
      if (d < 1) m.tube(L.pts, L.r, 7, lk.bark, 1, lk.trunk, { ao: (j) => 0.72 - j * 0.05 });
      continue;
    }
    if (L.lv === 1) {
      nb++;
      if (d === 2 && nb % 2) continue;
      const np = [7, 4, 2][d];
      const pts = every(L.pts, np);
      const r = every(L.r, np);
      m.tube(pts, r, [7, 4, 3][d], lk.bark, 1, lk.trunk, { phase: L.phase, ao: (j) => lerp(0.82, 0.66, j / pts.length), flex: (j) => lerp(L.f0, L.f1, j / (pts.length - 1)) });
      continue;
    }
    if (d === 0) m.tube(L.pts, L.r, 4, lk.bark, 1, lk.trunk, { phase: L.phase, ao: () => 0.62, flex: (j) => lerp(L.f0, L.f1, j / (L.pts.length - 1)) });
  }
  const want = Math.min(sk.tufts.length, (lk.leaf === 'pine' ? TUFTS_PINE : TUFTS)[d]);
  const grow = Math.pow(sk.tufts.length / want, 0.36);
  for (const t of sk.tufts) {
    if (t.rank >= want) continue;
    let c = mix(lk.b, lk.a, Math.min(1, t.ao * 0.75 + t.tone * 0.4));
    // um tufo ou outro mais amarelo / mais velho
    if (t.tone > 0.92 && !lk.speck && lk.a[1] > lk.a[0]) c = [c[0] * 1.25, c[1] * 1.08, c[2] * 0.8];
    if (lk.speck && t.tone < 0.22) c = lk.speck;
    if (lk.snow && t.n[1] > 0.35 && t.ao > 0.42) c = mix(c, [0.92, 0.95, 1], Math.min(0.92, (t.n[1] - 0.2) * 1.5));
    const k = t.ao * (0.86 + t.tone * 0.22);
    const g = grow;
    const L = t.L * g;
    const W = t.W * g;
    const off = (g - 1) * t.L * 0.3;
    m.card(lk.leaf, [t.p[0] - t.dir[0] * off, t.p[1] - t.dir[1] * off, t.p[2] - t.dir[2] * off], t.dir, t.side, L, W, t.n, c, k * 0.8, k, t.phase, t.flex, d === 0 ? 2 : 1, 0.14, t.flip, 1);
  }
}

/* ------------------------------ pinheiro ------------------------------ */

function growPine(s: TreeSpec, R: () => number): Skel {
  const h = s.h;
  const limbs: Limb[] = [];
  const tufts: Tuft[] = [];
  const age = s.age ?? R();
  const r0 = h * 0.023 * (0.9 + age * 0.3);
  const la = R() * TAU;
  const ln = h * 0.02 * R();
  const tp: THREE.Vector3[] = [];
  const tr: number[] = [];
  for (let i = 0; i <= 9; i++) {
    const t = i / 9;
    tp.push(new THREE.Vector3(Math.cos(la) * ln * t, i ? t * h * 0.97 : -0.35, Math.sin(la) * ln * t));
    tr.push(lerp(r0, r0 * 0.1, Math.pow(t, 0.9)));
  }
  limbs.push({ pts: tp, r: tr, lv: 0, phase: 0, f0: 0, f1: 0 });
  const first = 0.13 + age * 0.13;
  const rows = 21;
  const lobes: THREE.Vector3[] = [];
  for (let i = 0; i < rows; i++) {
    const f = i / (rows - 1);
    const y = h * lerp(first, 0.965, Math.pow(f, 0.94));
    const Lr = h * 0.27 * Math.pow(1 - f, 0.82) * (0.88 + R() * 0.2) + h * 0.022;
    const cnt = Math.round(lerp(7, 4, f));
    const a0 = i * 1.13 + R();
    for (let k = 0; k < cnt; k++) {
      if (R() < 0.05) continue;
      const a = a0 + (k / cnt) * TAU + (R() - 0.5) * 0.45;
      const L = Lr * (0.78 + R() * 0.36);
      const dr = lerp(0.36, -0.55, f) + (R() - 0.5) * 0.16;
      const A = new THREE.Vector3(Math.cos(la) * ln * (y / h), y, Math.sin(la) * ln * (y / h));
      const E = new THREE.Vector3(A.x + Math.cos(a) * L, y - L * dr, A.z + Math.sin(a) * L);
      const K = A.clone().lerp(E, 0.5);
      K.y += L * 0.12;
      const g = limb(A, K, E, 4, Math.max(0.012, L * 0.02), 0.006, 0, R);
      const phase = R();
      limbs.push({ ...g, lv: f > 0.7 || k % 2 ? 2 : 1, phase, f0: 0, f1: 0.5 });
      lobes.push(E);
      const m = Math.max(2, Math.round(lerp(6, 2, f)));
      for (let j = 0; j < m; j++) {
        const t = m === 1 ? 0.25 : lerp(0.18, 0.78, j / (m - 1));
        const p = bez(A, K, E, t, new THREE.Vector3());
        const yaw = a + (j % 2 ? 0.5 : -0.5) * (j === m - 1 ? 0.1 : 1.25) + (R() - 0.5) * 0.3;
        const dir = new THREE.Vector3(Math.cos(yaw), -dr * 0.75 - 0.04, Math.sin(yaw)).normalize();
        const roll = (j % 2 ? 1 : -1) * (0.25 + R() * 0.75);
        const sd = new THREE.Vector3(-Math.sin(yaw) * Math.cos(roll), Math.sin(roll), Math.cos(yaw) * Math.cos(roll));
        const z = lerp(h * 0.098, h * 0.06, f) * (0.8 + R() * 0.4);
        tufts.push({ p: [p.x, p.y, p.z], dir: [dir.x, dir.y, dir.z], side: [sd.x, sd.y, sd.z], L: z * 1.3, W: z * 0.8, n: [0, 1, 0], ao: 1, tone: R(), phase, flex: 0.2 + t * 0.5, flip: R() < 0.5, rank: 0 });
      }
    }
  }
  // ponteiro
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1;
    tufts.push({ p: [tp[9].x, h * 0.92, tp[9].z], dir: [Math.cos(a) * 0.12, 1, Math.sin(a) * 0.12], side: [Math.cos(a + 1.57), 0, Math.sin(a + 1.57)], L: h * 0.11, W: h * 0.045, n: [0, 1, 0], ao: 1, tone: 0.6, phase: 0, flex: 0.3, flip: false, rank: 0 });
  }
  const C = new THREE.Vector3(tp[5].x, h * 0.5, tp[5].z);
  shade(tufts, C, h * 0.26, h * 0.5, h * 0.38, lobes);
  for (const t of tufts) {
    // camadas: em cima do galho claro, debaixo escuro
    const ra = Math.hypot(t.p[0] - C.x, t.p[2] - C.z) / (h * 0.28 * Math.max(0.12, 1 - t.p[1] / h));
    t.ao = Math.min(1, t.ao * 0.8 + 0.28 * Math.min(1, ra));
  }
  // o cone afina: sem peso, a ponta (tufos juntinhos) ficaria careca nos níveis simples
  rank(tufts, (t) => 1 / (0.12 + Math.max(0, 1 - t.p[1] / h)) ** 1.6);
  // o ponteiro entra em todos os níveis
  tufts.slice(-3).forEach((t) => (t.rank = 0));
  return { limbs, tufts, flareR: 0.7 };
}

/* ------------------------------ palmeiras ------------------------------ */

function palm(m: PlantMesh, s: TreeSpec, R: () => number, d: 0 | 1 | 2, kind: 'palm' | 'coconut' | 'acai'): THREE.Vector3[] {
  const h = s.h;
  const thin = kind === 'acai';
  const c = natural(s.trunk ?? '#8f8270', true);
  const la = R() * TAU;
  const lean = h * (kind === 'coconut' ? 0.14 + R() * 0.16 : thin ? 0.04 + R() * 0.05 : 0.06 + R() * 0.08);
  const stems = thin ? 3 : 1;
  let axis: THREE.Vector3[] = [];
  const A = natural(s.leaf ?? '#7a9c40');
  const Bc = natural(s.leaf2 ?? '#3c6426');
  for (let q = 0; q < stems; q++) {
    const hh = h * (q ? 0.62 + R() * 0.22 : 0.84);
    const a = la + q * 2.2;
    const ln = q ? h * 0.13 : lean;
    const r0 = h * (thin ? 0.0085 : 0.0175);
    const seg = [12, 6, 4][d];
    const n = [13, 7, 4][d];
    const pts: THREE.Vector3[] = [];
    const r: number[] = [];
    const bx = q ? Math.cos(a) * r0 * 4 : 0;
    const bz = q ? Math.sin(a) * r0 * 4 : 0;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const u = kind === 'coconut' ? Math.pow(t, 1.5) * 1.25 - t * t * 0.25 : t * t;
      pts.push(new THREE.Vector3(bx + Math.cos(a) * ln * u, i ? hh * t : -0.3, bz + Math.sin(a) * ln * u));
      const foot = Math.exp(-t * 14) * (thin ? 0.4 : 0.85);
      r.push(r0 * (1 - t * 0.32 + foot));
    }
    m.tube(pts, r, seg, 'rings', d === 0 ? 2 : 1, c, { ao: (j) => (j < 1 ? 0.55 : j > n - 1 ? 0.6 : 0.95), cap: true });
    if (!q) axis = pts;
    const T = pts[n];
    // palmito (açaí) — bainha verde lisa
    if (thin && d < 2) m.tube([T.clone(), T.clone().add(new THREE.Vector3(0, h * 0.075, 0))], [r0 * 1.15, r0 * 0.8], seg, 'peel', 1, mix(A, [0.4, 0.5, 0.2], 0.3), {});
    const y0 = T.y + (thin ? h * 0.07 : 0);
    const nf = Math.round([thin ? 11 : 26, thin ? 8 : 18, thin ? 6 : 14][d] * (q ? 0.8 : 1));
    const segs = [8, 4, 3][d];
    const fl = h * (thin ? 0.24 : 0.36);
    for (let i = 0; i < nf; i++) {
      const f = i / nf;
      const yaw = i * GOLD + R() * 0.3;
      // novas em pé, velhas caindo
      const el = lerp(1.3, thin ? -0.1 : -0.62, Math.pow(f, 0.85)) + (R() - 0.5) * 0.14;
      const L = fl * (0.82 + 0.25 * Math.sin(Math.PI * Math.min(1, f + 0.25))) * (0.92 + R() * 0.16);
      const old = !thin && f > 0.9 && d < 2;
      const cc = old ? ([0.33, 0.24, 0.13] as RGB3) : mix(Bc, A, 1 - f * 0.72 + R() * 0.12);
      const p: V3 = [T.x + Math.cos(yaw) * r0 * 0.6, y0 + 0.02, T.z + Math.sin(yaw) * r0 * 0.6];
      m.blade('frond', p, yaw, el, L, L * (thin ? 0.42 : 0.36) * (d === 2 ? 1.12 : 1), 1.45 + (1 - f) * 0.55, -0.55 - f * 0.35, segs, cc, 0.5 + 0.2 * (1 - f), 0.86 + 0.14 * (1 - f), R(), 0.9, { along: 'u' });
    }
    if (!thin && d < 2) {
      const nut = kind === 'coconut' ? natural('#8a9a3c') : natural('#7a5a30', true);
      const k = kind === 'coconut' ? 9 : 5;
      for (let i = 0; i < (d ? 4 : k); i++) {
        const a2 = i * 2.4;
        const rr = r0 * (1.25 + (i % 3) * 0.35);
        m.ball(T.x + Math.cos(a2) * rr, y0 - r0 * (0.7 + (i % 3) * 0.55), T.z + Math.sin(a2) * rr, h * 0.0125, i % 4 === 3 ? [0.32, 0.22, 0.12] : nut, d ? 5 : 8);
      }
    }
  }
  return axis;
}

/* ------------------------------ bambu ------------------------------ */

function bamboo(m: PlantMesh, s: TreeSpec, R: () => number, d: 0 | 1 | 2): void {
  const h = s.h;
  const c = natural(s.trunk ?? '#8a9a4a');
  const A = natural(s.leaf ?? '#8ab04a');
  const Bc = natural(s.leaf2 ?? '#4a7030');
  const n = [9, 6, 4][d];
  for (let i = 0; i < n; i++) {
    const a = i * GOLD + R();
    const rr = i ? 0.16 + Math.sqrt(i / n) * h * 0.06 : 0;
    const hh = h * (0.66 + R() * 0.34);
    const ln = h * (0.06 + R() * 0.14);
    const pts: THREE.Vector3[] = [];
    const r: number[] = [];
    const sg = [9, 5, 3][d];
    for (let k = 0; k <= sg; k++) {
      const t = k / sg;
      pts.push(new THREE.Vector3(Math.cos(a) * (rr + ln * t * t), k ? hh * t : -0.25, Math.sin(a) * (rr + ln * t * t)));
      r.push(lerp(h * 0.0072, h * 0.002, t));
    }
    const ph = R();
    m.tube(pts, r, [7, 4, 3][d], 'rings', 1, mix(c, [0.55, 0.52, 0.2], R() * 0.4), { ao: (j) => (j ? 0.9 : 0.5), phase: ph, flex: (j) => (j / sg) * 0.8 });
    const nl = [15, 8, 4][d];
    for (let k = 0; k < nl; k++) {
      const t = lerp(0.36, 1, (k + 0.5) / nl);
      const i0 = Math.min(sg - 1, Math.floor(t * sg));
      const p = new THREE.Vector3().lerpVectors(pts[i0], pts[i0 + 1], t * sg - i0);
      const ya = k * GOLD + R();
      const dir = new THREE.Vector3(Math.cos(ya), 0.1 - R() * 0.7, Math.sin(ya)).normalize();
      const sd = new THREE.Vector3(-Math.sin(ya), (R() - 0.5) * 0.9, Math.cos(ya)).normalize();
      const z = h * 0.13 * (0.8 + R() * 0.5) * [1, 1.3, 1.8][d];
      const ao = 0.55 + 0.45 * t;
      m.card('bamboo', [p.x, p.y, p.z], [dir.x, dir.y, dir.z], [sd.x, sd.y, sd.z], z, z, [dir.x * 0.6, 0.8, dir.z * 0.6], mix(Bc, A, 0.3 + t * 0.5 + R() * 0.2), ao * 0.7, ao, ph, 0.8 * t, d === 0 ? 2 : 1, 0.16, R() < 0.5);
    }
  }
}

/* ------------------------------ API ------------------------------ */

const SK = new Map<string, Skel>();

/** geometria da árvore (origem na base do tronco, +Y para cima) */
export function natureTree(s: TreeSpec): THREE.BufferGeometry {
  const d = s.detail ?? ((s.lod ?? 0) ? 2 : 1);
  const seed = (s.seed ?? 1) * 7919 + Math.round(s.h * 100);
  if (s.make) return s.make(d, seed, s.h);
  const m = new PlantMesh();
  const k = s.kind;
  if (k === 'palm' || k === 'coconut' || k === 'acai') {
    const axis = palm(m, s, rng(seed), d, k);
    const g = m.build();
    // eixo do tronco, para quem sobe nele (macaco, gente)
    g.userData.trunk = axis;
    return g;
  }
  if (k === 'bamboo') {
    bamboo(m, s, rng(seed), d);
    return m.build();
  }
  const pine = k === 'pine' || k === 'snowpine';
  const name = ALIAS[k] ?? k;
  const q = B[name] ?? B.oak;
  const key = `${k}|${s.h}|${seed}|${s.age ?? ''}`;
  let sk = SK.get(key);
  if (!sk) {
    sk = pine ? growPine(s, rng(seed)) : growBroad(s, q, rng(seed));
    if (SK.size > 48) SK.clear();
    SK.set(key, sk);
  }
  const lk: Look = pine
    ? { bark: 'plates', leaf: 'pine', trunk: natural(s.trunk ?? '#6e4c36', true), a: natural(s.leaf ?? '#5c8a4a'), b: natural(s.leaf2 ?? '#24482c'), snow: k === 'snowpine' }
    : { bark: q.bark, leaf: q.leaf, trunk: natural(s.trunk ?? q.trunk, true), a: natural(s.leaf ?? q.leafA), b: natural(s.leaf2 ?? q.leafB), speck: s.speck ? natural(s.speck) : undefined };
  // casca de cerejeira/bétula pede cor clara ou escura conforme a espécie; copa clara demais nunca fica mais escura que a sombra
  if (lk.a[1] + lk.a[0] < lk.b[1] + lk.b[0]) [lk.a, lk.b] = [lk.b, lk.a];
  meshSkel(m, sk, lk, d);
  if (s.fruit && d < 2) {
    const fc = natural(s.fruit);
    const R = rng(seed + 5);
    const low = sk.tufts.filter((t) => t.ao > 0.45);
    for (let i = 0; i < (d ? 6 : 14) && low.length; i++) {
      const t = low[Math.floor(R() * low.length)];
      m.ball(t.p[0] + t.dir[0] * t.L * 0.4, t.p[1] - t.L * 0.25, t.p[2] + t.dir[2] * t.L * 0.4, s.h * 0.014, fc, 6);
    }
  }
  return m.build();
}

/** colisão do tronco: cilindro simples, igual em todo nível de detalhe e para todos os jogadores */
export function trunkCollider(s: Pick<TreeSpec, 'kind' | 'h'>): { r: number; h: number } {
  const q = B[ALIAS[s.kind] ?? s.kind];
  if (q) return { r: s.h * q.r0 * 1.05, h: s.h * q.first };
  if (s.kind === 'pine' || s.kind === 'snowpine') return { r: s.h * 0.026, h: s.h * 0.5 };
  if (s.kind === 'bamboo') return { r: s.h * 0.05, h: s.h * 0.6 };
  return { r: s.h * (s.kind === 'acai' ? 0.012 : 0.022), h: s.h * 0.8 };
}
