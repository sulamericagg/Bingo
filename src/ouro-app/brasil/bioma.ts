/* ============================================================
 *  BIOMAS — a cara de cada pedaço do Brasil: relevo, mata, lavoura, cor da terra e árvores.
 *  Um bioma vira outro ao longo de meio quilômetro (média do que há em volta), nunca numa linha.
 *  O relevo grande dos lados é o de verdade (altitude medida); o miúdo é ruído preso no mundo.
 * ============================================================ */
import type * as THREE from 'three';
import { fbm2, hash2, vnoise2, type TreeSpec } from '../../3d/nature';
import type { Belt, Crop } from '../../3d/road/belts';
import { PECA, type Put, type RoadLook, type Soil, type Tree } from '../../3d/road/look';
import { solidMat } from '../../3d/model/mats';
import { HALF, type Road } from '../../3d/road/road';
import { CASAS, malhaCasa } from './casario';
import { casas } from './trevo';
import type { Bio } from './dados';
import type { Ponto, Rota } from './rota';

type RGB = [number, number, number];
interface Cara {
  /** ondinha, barranco, colina e serra (m) */
  rel: [number, number, number, number];
  /** quanto do relevo medido entra */
  real: number;
  /** mata: 0 campo aberto … 1 fechada; e o tamanho das manchas (m) */
  mata: number;
  mancha: number;
  solo: Soil;
  denso: [number, number, number];
  /** capim de perto: cor, quanto varia para seco, altura */
  capim: [RGB, RGB, number];
  faixas: Belt[];
  /** espécie, peso na mata, peso no aberto */
  arv: [string, number, number][];
  /** névoa: 1 = a de sempre; menor = enxerga mais longe */
  ar: number;
}
const chao = (grass: RGB, dry: RGB, dryK: number, dirt: RGB, bald: number, litter: RGB, far: RGB, farK: number, beira = 0.8, parda = false, palha = dryK): Soil => ({ grass, dry, dryK, dirt, bald, litter, far, farK, beira, parda, palha });

/** árvores que o jogo sabe modelar, com o porte de cada lugar */
const ARV: Record<string, TreeSpec> = {
  eucalipto: { kind: 'eucalyptus', h: 19 },
  aroeira: { kind: 'broad', h: 6.4, leaf: '#6d8a45', leaf2: '#31481f' },
  espinilho: { kind: 'oak', h: 4.4, leaf: '#8a9a55', leaf2: '#4d5c30' },
  salso: { kind: 'willow', h: 8.5 },
  copada: { kind: 'broad', h: 13 },
  ipe: { kind: 'ipe', h: 10 },
  mangueira: { kind: 'mango', h: 9 },
  jeriva: { kind: 'palm', h: 11 },
  coqueiro: { kind: 'coconut', h: 11 },
  acai: { kind: 'acai', h: 13 },
  gigante: { kind: 'rubber', h: 27 },
  mataAlta: { kind: 'rubber', h: 17 },
  torta: { kind: 'twisty', h: 5.2, leaf: '#7f9150', leaf2: '#44562c' },
  cinza: { kind: 'twisty', h: 3.6, leaf: '#9a9a72', leaf2: '#6a6a4a', trunk: '#8a8074' },
  juazeiro: { kind: 'oak', h: 6.5, leaf: '#7da042', leaf2: '#3f5f22' },
  seca: { kind: 'dead', h: 4.2 },
  pinheiro: { kind: 'pine', h: 15 },
};
const CARA: Record<Bio, Cara> = {
  // coxilha suave, campo limpo até o horizonte, terra arenosa avermelhada
  pampa: {
    rel: [0.9, 3.4, 58, 70], real: 0.9, mata: 0.16, mancha: 210,
    solo: chao([0.225, 0.305, 0.088], [0.46, 0.42, 0.2], 0.62, [0.4, 0.265, 0.165], 0.3, [0.17, 0.2, 0.075], [0.25, 0.32, 0.115], 0.4, 0.4, true, 0.3),
    denso: [0.5, 0.36, 0.9], capim: [[0.26, 0.35, 0.095], [0.2, 0.08, 0.05], 0.72],
    faixas: ['campo', 'pasto', 'arroz', 'campo', 'pasto', 'soja', 'campo', 'pasto'],
    arv: [['aroeira', 1, 0.5], ['espinilho', 0.35, 0.8], ['salso', 0.45, 0.1], ['eucalipto', 0.12, 0.2]], ar: 0.3,
  },
  araucaria: {
    rel: [1.6, 5, 44, 130], real: 0.8, mata: 0.5, mancha: 190,
    solo: chao([0.2, 0.34, 0.08], [0.45, 0.43, 0.18], 0.35, [0.43, 0.18, 0.1], 0.4, [0.15, 0.19, 0.07], [0.17, 0.29, 0.1], 0.6),
    denso: [0.9, 0.8, 0.9], capim: [[0.22, 0.35, 0.09], [0.18, 0.06, 0.04], 0.8],
    faixas: ['mata', 'soja', 'campo', 'mata', 'milho', 'pasto'],
    arv: [['pinheiro', 0.8, 0.6], ['copada', 1, 0.4], ['aroeira', 0.5, 0.5], ['eucalipto', 0.2, 0.4]], ar: 0.6,
  },
  mata: {
    rel: [2.6, 9, 60, 300], real: 0.9, mata: 0.86, mancha: 260,
    solo: chao([0.17, 0.34, 0.075], [0.42, 0.43, 0.16], 0.35, [0.55, 0.27, 0.14], 0.5, [0.14, 0.18, 0.065], [0.14, 0.28, 0.085], 0.85),
    denso: [1.1, 1.1, 1], capim: [[0.18, 0.34, 0.085], [0.16, 0.06, 0.03], 0.95],
    faixas: ['mata', 'mata', 'pasto', 'mata', 'milho', 'campo'],
    arv: [['copada', 1, 0.5], ['mataAlta', 0.9, 0.2], ['jeriva', 0.5, 0.5], ['ipe', 0.35, 0.7], ['mangueira', 0.5, 0.6]], ar: 0.75,
  },
  cerrado: {
    rel: [1.4, 4, 26, 150], real: 0.75, mata: 0.4, mancha: 240,
    solo: chao([0.27, 0.34, 0.095], [0.53, 0.45, 0.18], 0.8, [0.62, 0.28, 0.13], 0.9, [0.24, 0.21, 0.09], [0.3, 0.32, 0.12], 0.5),
    denso: [0.8, 0.8, 1.1], capim: [[0.36, 0.36, 0.11], [0.22, 0.06, 0.04], 0.95],
    faixas: ['campo', 'soja', 'mata', 'pasto', 'milho', 'soja', 'campo', 'girassol'],
    arv: [['torta', 0.8, 1], ['ipe', 0.4, 0.7], ['copada', 0.7, 0.15], ['jeriva', 0.35, 0.3], ['mangueira', 0.3, 0.3]], ar: 0.45,
  },
  pantanal: {
    rel: [0.6, 1.2, 5, 20], real: 0.4, mata: 0.36, mancha: 170,
    solo: chao([0.2, 0.36, 0.09], [0.48, 0.45, 0.17], 0.45, [0.4, 0.29, 0.18], 0.4, [0.15, 0.19, 0.07], [0.2, 0.33, 0.1], 0.5),
    denso: [0.8, 0.9, 1.2], capim: [[0.24, 0.37, 0.1], [0.18, 0.05, 0.03], 1],
    faixas: ['campo', 'pasto', 'mata', 'campo'],
    arv: [['jeriva', 0.8, 0.9], ['ipe', 0.7, 0.7], ['copada', 1, 0.3], ['salso', 0.4, 0.2]], ar: 0.4,
  },
  caatinga: {
    rel: [1.5, 4, 22, 170], real: 0.8, mata: 0.5, mancha: 140,
    solo: chao([0.4, 0.36, 0.18], [0.56, 0.45, 0.24], 0.9, [0.6, 0.37, 0.21], 1.1, [0.36, 0.29, 0.17], [0.38, 0.33, 0.19], 0.6),
    denso: [0.75, 0.9, 0.7], capim: [[0.5, 0.42, 0.2], [0.12, 0.05, 0.04], 0.55],
    faixas: ['mata', 'campo', 'mata', 'pasto'],
    arv: [['cinza', 1, 1], ['seca', 0.4, 0.45], ['juazeiro', 0.35, 0.5]], ar: 0.45,
  },
  cocais: {
    rel: [1.4, 4, 24, 80], real: 0.8, mata: 0.6, mancha: 200,
    solo: chao([0.22, 0.36, 0.09], [0.5, 0.44, 0.17], 0.5, [0.6, 0.32, 0.16], 0.7, [0.18, 0.2, 0.075], [0.19, 0.31, 0.1], 0.6),
    denso: [0.9, 0.9, 1], capim: [[0.26, 0.37, 0.1], [0.2, 0.05, 0.03], 0.95],
    faixas: ['mata', 'pasto', 'mata', 'campo'],
    arv: [['jeriva', 1, 1], ['copada', 0.6, 0.2], ['mangueira', 0.4, 0.4]], ar: 0.6,
  },
  amazonia: {
    rel: [1.8, 5, 22, 60], real: 0.7, mata: 0.94, mancha: 420,
    solo: chao([0.17, 0.35, 0.07], [0.42, 0.42, 0.15], 0.25, [0.62, 0.27, 0.13], 0.5, [0.13, 0.17, 0.06], [0.12, 0.26, 0.075], 0.9),
    denso: [1.25, 1.25, 1], capim: [[0.18, 0.36, 0.08], [0.14, 0.05, 0.03], 1.05],
    faixas: ['mata', 'mata', 'mata', 'pasto', 'mata', 'campo'],
    arv: [['gigante', 0.8, 0.25], ['copada', 1, 0.4], ['acai', 0.8, 0.4], ['mataAlta', 0.9, 0.3], ['jeriva', 0.4, 0.4]], ar: 0.85,
  },
  lavrado: {
    rel: [0.7, 1.6, 9, 60], real: 0.6, mata: 0.16, mancha: 260,
    solo: chao([0.3, 0.36, 0.11], [0.54, 0.47, 0.2], 0.8, [0.58, 0.32, 0.17], 0.8, [0.22, 0.21, 0.09], [0.34, 0.36, 0.14], 0.4),
    denso: [0.55, 0.4, 1], capim: [[0.38, 0.38, 0.12], [0.2, 0.05, 0.03], 0.85],
    faixas: ['campo', 'campo', 'pasto', 'campo'],
    arv: [['torta', 0.7, 1], ['jeriva', 0.9, 0.35]], ar: 0.32,
  },
  restinga: {
    rel: [1, 2.4, 20, 240], real: 0.9, mata: 0.55, mancha: 150,
    solo: chao([0.24, 0.36, 0.1], [0.55, 0.5, 0.28], 0.5, [0.62, 0.52, 0.36], 0.6, [0.17, 0.2, 0.075], [0.15, 0.28, 0.09], 0.7),
    denso: [0.9, 1, 0.9], capim: [[0.25, 0.37, 0.1], [0.2, 0.07, 0.05], 0.8],
    faixas: ['mata', 'campo', 'mata'],
    arv: [['coqueiro', 1, 1], ['copada', 0.8, 0.4], ['jeriva', 0.4, 0.4]], ar: 0.55,
  },
};
const ss = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const VAO = 460;
/** açude: um a cada tanto de campo, do lado que o sorteio der */
export interface Acude {
  s: number;
  lat: number;
  r: number;
}
const CADA = 1240;

export class Look implements RoadLook {
  readonly species: Tree[] = [];
  readonly crops: Crop[] = [];
  readonly ownSigns = true;
  readonly pecas = CASAS.map((c, i) => ({ id: c.id, mat: solidMat() as THREE.Material, malha: (n: 0 | 1 | 2) => malhaCasa(i, n) }));
  private bairros = new Map<Ponto, Parameters<Put>[]>();
  /** preenchido depois que a estrada existe: precisa do rumo dela para saber o lado */
  road: Road | null = null;
  private mixes = new Map<number, [Cara, number][]>();
  private solos = new Map<number, Soil>();
  private arvs: Map<Cara, [number, number, number][]> = new Map();
  /** Cerro Palomas, o morro de topo chato na saída de Livramento (lugar aproximado) */
  private cerro: Acude | null = null;
  constructor(readonly rota: Rota) {
    const liv = rota.pontos.find((p) => p.id === 'livramento');
    if (liv && rota.real.nos.some((q) => q.id === 'rosario')) {
      const dir = liv.s < rota.L / 2 ? 1 : -1;
      let s = liv.s + dir * 760;
      while (Math.abs(rota.km(s) - liv.r) < 17000 && s > 800 && s < rota.L - 800) s += dir * 50;
      this.cerro = { s, lat: -liv.lado * 330, r: 88 };
    }
    for (const b of rota.biomas()) {
      const c = CARA[b];
      const l: [number, number, number][] = [];
      for (const [id, wet, open] of [...c.arv, ...(b === 'pampa' ? [] : [])]) {
        let i = this.species.findIndex((t) => t.id === id);
        if (i < 0) i = this.species.push({ id, spec: ARV[id], wet, open }) - 1;
        l.push([i, wet, open]);
      }
      this.arvs.set(c, l);
      for (const f of c.faixas) if ((f === 'milho' || f === 'girassol' || f === 'arroz' || f === 'soja') && !this.crops.includes(f)) this.crops.push(f);
    }
  }
  /** quem manda no lugar s, com peso */
  private mix(s: number): [Cara, number][] {
    const k = Math.round(s / 50);
    let m = this.mixes.get(k);
    if (m) return m;
    if (this.mixes.size > 4000) this.mixes.clear();
    m = [];
    for (let i = -4; i <= 4; i++) {
      const c = CARA[this.rota.bio(k * 50 + i * 60)];
      const q = m.find((e) => e[0] === c);
      if (q) q[1] += 1 / 9;
      else m.push([c, 1 / 9]);
    }
    m.sort((a, b) => b[1] - a[1]);
    this.mixes.set(k, m);
    return m;
  }
  /** lado (com sinal) de um ponto do mundo em relação à pista */
  private side(x: number, z: number, s: number): number {
    const R = this.road!;
    const i = R.idx(s);
    return (x - R.ox - R.X[i]) * Math.cos(R.H[i]) - (z - R.oz - R.Z[i]) * Math.sin(R.H[i]);
  }
  /** perto de trevo o terreno é de cidade: quase plano */
  private urbano(s: number, a: number): number {
    let k = 0;
    for (const st of this.road!.stops) if (st.kind === 'trevo' && st.deep! > 40) k = Math.max(k, 1 - ss(150, 420, Math.abs(s - st.s)));
    return k ? k * (1 - ss(260, 620, a)) : 0;
  }
  relief(x: number, z: number, a: number, s: number): number {
    let g = 0;
    const u = 1 - 0.93 * this.urbano(s, a);
    let real = 0;
    let n: number[] | null = null;
    for (const [c, w] of this.mix(s)) {
      n ??= [(vnoise2(x / 34, z / 34, 5) - 0.5) * ss(9, 30, a), (vnoise2(x / 105, z / 105, 6) - 0.42) * ss(9.5, 46, a), a > 30 ? (fbm2(x / 340, z / 340, 7, 3) - 0.42) * ss(30, 210, a) : 0, a > 170 ? Math.max(0, fbm2(x / 820, z / 820, 8, 3) - 0.36) * ss(170, 900, a) : 0];
      for (let i = 0; i < 4; i++) g += c.rel[i] * n[i] * w;
      real += c.real * w;
    }
    if (a > 25) {
      const l = this.side(x, z, s) > 0;
      const p = this.rota.lado(s, l ? 1 : 2);
      const q = this.rota.lado(s, l ? 0 : 3);
      const h = a < 450 ? p * ss(0, 1, a / 450) : p + (q - p) * Math.min(1, (a - 450) / 1050);
      g += Math.max(-46, Math.min(190, h)) * real * ss(25, 160, a);
    }
    g *= u;
    const c = this.cerro;
    if (c && a > 90 && Math.abs(s - c.s) < 340) g += 74 * (1 - ss(c.r, c.r * 2.5, Math.hypot(s - c.s, (this.side(x, z, s) - c.lat) * 0.8)));
    if (a > 20 && a < 118 && !this.seco) {
      const q = this.acude(s);
      if (q) {
        const d = Math.hypot(s - q.s, this.side(x, z, s) - q.lat) / q.r;
        // cova funda e larga: a beira que se vê é a malha própria do açude (acude.ts), posta por cima
        if (d < 1.25) g -= 6 * (1 - ss(0.95, 1.25, d));
      }
    }
    return g;
  }
  /** ligado, o relevo responde como se não houvesse açude (para montar a beira dele) */
  seco = false;
  ocupado(s: number, lat: number): boolean {
    const q = this.acude(s);
    if (q && Math.hypot(s - q.s, lat - q.lat) < q.r * 1.3) return true;
    for (const p of this.rota.pontos) {
      if ((p.tipo !== 'cidade' && p.tipo !== 'passa') || Math.abs(p.s - s) > 480) continue;
      for (const c of this.bairro(p)) if (c[0] >= PECA && Math.abs(c[1] - s) < 14 && Math.abs(c[2] - lat) < 14) return true;
    }
    return false;
  }
  acude(s: number): Acude | null {
    for (const i of [Math.floor(s / CADA), Math.floor(s / CADA) - 1, Math.floor(s / CADA) + 1]) {
      const h = hash2(i, 77);
      const at = (i + 0.25 + h * 0.5) * CADA;
      if (Math.abs(at - s) > 45) continue;
      const lat = (hash2(i, 78) < 0.5 ? 1 : -1) * (48 + hash2(i, 79) * 18);
      const b = this.rota.bio(at);
      if (h > 0.62 || (b !== 'pampa' && b !== 'pantanal' && b !== 'cerrado' && b !== 'lavrado') || at < 900 || at > this.rota.L - 1200) return null;
      const f = this.belt(at, Math.sign(lat));
      if ((f !== 'campo' && f !== 'pasto') || this.belt(at - 40, Math.sign(lat)) !== f || this.belt(at + 40, Math.sign(lat)) !== f) return null;
      if (this.rota.pontos.some((p) => Math.abs(p.s - at) < 330) || this.rota.pontes.some((p) => at > p.s0 - 220 && at < p.s1 + 220) || this.road?.stops.some((p) => Math.abs(p.s - at) < 190)) return null;
      return { s: at, lat, r: 17 + hash2(i, 80) * 9 };
    }
    return null;
  }
  woods(x: number, z: number, s: number): number {
    let w = 0;
    for (const [c, k] of this.mix(s)) {
      const n = fbm2(x / c.mancha, z / c.mancha, 30, 3) * 0.72 + vnoise2(x / 41, z / 41, 13) * 0.28;
      // `mata` é a fração do chão coberta
      const t = 0.76 - c.mata * 0.5;
      w += ss(t - 0.07, t + 0.17, n) * k;
    }
    // mata de beira de rio
    for (const b of this.road!.bridges) {
      const m = (b.s0 + b.s1) / 2;
      const d = Math.abs(s - m) - (b.s1 - b.s0) / 2;
      if (d < 70) w = Math.max(w, 0.95 * (1 - ss(18, 70, d)));
    }
    return w * (1 - this.urbano(s, 0) * 0.8);
  }
  belt(s: number, side: number): Belt {
    const c = this.mix(s)[0][0];
    const l = c.faixas;
    const i = Math.floor((s + (side > 0 ? 0 : VAO * 0.45)) / VAO);
    let k = Math.floor(hash2(i >> 3, side > 0 ? 3 : 4) * l.length);
    for (let q = (i >> 3) << 3; q <= i; q++) k = (k + 1 + Math.floor(hash2(q, side, 9) * 2)) % l.length;
    const f = l[k];
    // lavoura não encosta na cidade nem no rio
    if (f !== 'mata' && f !== 'campo' && f !== 'pasto') {
      if (this.rota.pontos.some((p) => Math.abs(p.s - s) < 320) || this.rota.pontes.some((b) => s > b.s0 - 90 && s < b.s1 + 90)) return 'campo';
    }
    return f;
  }
  readonly cerca = true;
  roca(s: number, lat: number): number {
    const a = Math.abs(lat);
    const sd = Math.sign(lat);
    const n = vnoise2(s / 13, sd * 31 + a / 19, 17);
    // some perto da pista e no fundo em linha torta, e nas pontas da roça
    let k = ss(0, 2.4, a - 13.2 - n * 2.6) * (1 - ss(0, 7, a - 57 - n * 15));
    const f = this.belt(s, sd);
    for (const d of [5, 11, 18]) {
      const j = d * (0.6 + n * 0.8);
      if (this.belt(s + j, sd) !== f) k = Math.min(k, (d - 5) / 18);
      if (this.belt(s - j, sd) !== f) k = Math.min(k, (d - 5) / 18);
    }
    const ac = this.acude(s);
    if (ac && ac.lat * lat > 0) k = 0;
    return k;
  }
  dense(s: number): { tree: number; shrub: number; tuft: number } {
    let a = 0;
    let b = 0;
    let c = 0;
    for (const [q, w] of this.mix(s)) {
      a += q.denso[0] * w;
      b += q.denso[1] * w;
      c += q.denso[2] * w;
    }
    return { tree: a, shrub: b, tuft: c };
  }
  soil(s: number): Soil {
    const m = this.mix(s);
    if (m.length === 1) return m[0][0].solo;
    const k = Math.round(s / 50);
    let o = this.solos.get(k);
    if (o) return o;
    if (this.solos.size > 2000) this.solos.clear();
    o = chao([0, 0, 0], [0, 0, 0], 0, [0, 0, 0], 0, [0, 0, 0], [0, 0, 0], 0, 0, !!m[0][0].solo.parda, 0);
    for (const [c, w] of m) {
      for (const q of ['grass', 'dry', 'dirt', 'litter', 'far'] as const) for (let i = 0; i < 3; i++) o[q][i] += c.solo[q][i] * w;
      for (const q of ['dryK', 'bald', 'farK', 'beira', 'palha'] as const) o[q] = (o[q] ?? 0) + c.solo[q]! * w;
    }
    this.solos.set(k, o);
    return o;
  }
  trees(s: number, wet: Float32Array, open: Float32Array): void {
    wet.fill(0);
    open.fill(0);
    for (const [c, w] of this.mix(s))
      for (const [i, a, b] of this.arvs.get(c)!) {
        wet[i] += a * w;
        open[i] += b * w;
      }
  }
  blade(s: number, n: number, d: number, out: Float32Array): void {
    out.fill(0);
    for (const [c, w] of this.mix(s)) {
      const [a, b, h] = c.capim;
      for (let i = 0; i < 3; i++) out[i] += (a[i] + b[i] * d) * w;
      out[3] += (0.6 + n * 0.8) * h * w;
    }
  }
  /** todas as casas da viagem (para quem precisa delas como parede) */
  construcoes(put: Put): void {
    for (const p of this.rota.pontos) if (p.tipo === 'cidade' || p.tipo === 'passa') for (const q of this.bairro(p)) put(...q);
  }
  private bairro(p: Ponto): Parameters<Put>[] {
    let l = this.bairros.get(p);
    if (!l) {
      l = [];
      casas(p, (...q) => void l!.push(q));
      const ponte = (s: number) => this.rota.pontes.some((b) => s > b.s0 - 60 && s < b.s1 + 60);
      l = l.filter((q) => !ponte(q[1]) && !this.rota.pontos.some((o) => o !== p && Math.abs(o.s - q[1]) < 210));
      // a pista que passa por trás da cidade (laço de serra) não ganha casa em cima
      const longe = (q: Parameters<Put>, r: number) => !this.rota.perto(...this.rota.ponto(q[1], q[2]), r);
      l = l.filter((q) => longe(q, HALF + 1 + CASAS[q[0] - PECA].meia));
      this.quintais(p, l);
      l = l.filter((q) => q[0] >= PECA || longe(q, HALF + 2));
      this.bairros.set(p, l);
    }
    return l;
  }
  /** árvore de quintal e de calçada: cidade brasileira é verde por cima dos telhados */
  private quintais(p: Ponto, l: Parameters<Put>[]): void {
    const casa = l.filter((q) => q[0] >= PECA);
    const open = new Float32Array(this.species.length);
    const wet = new Float32Array(this.species.length);
    this.trees(p.s, wet, open);
    const boas = this.species.map((t, i) => [i, open[i] * ((t.spec.h ?? 9) < 14 ? 1 : 0.2)]).filter((q) => q[1] > 0.05 && this.species[q[0]].id !== 'eucalipto');
    casa.forEach(([, s, lat], i) => {
      const r = hash2(i + Math.round(p.s), 41);
      if (!boas.length || r > 0.62) return;
      const sg = Math.sign(lat);
      const fundo = sg * (Math.abs(lat) + 11);
      const x = s + (hash2(i, 42) - 0.5) * 9;
      if (casa.some((q) => Math.hypot(q[1] - x, q[2] - fundo) < 6.5) || Math.abs(x - p.s) < 9) return;
      l.push([boas[Math.floor(hash2(i, 43) * boas.length)][0], x, fundo, 0.7 + r * 0.6]);
    });
  }
  /** fileira de eucalipto: quebra-vento de fazenda, atravessando o campo ou na linha da cerca */
  rows(s0: number, s1: number, put: Put): void {
    for (const p of this.rota.pontos) {
      if ((p.tipo !== 'cidade' && p.tipo !== 'passa') || p.s < s0 - 480 || p.s > s1 + 480) continue;
      const l = this.bairro(p);
      for (const q of l) if (q[1] >= s0 && q[1] < s1) put(...q);
    }
    const e = this.species.findIndex((t) => t.id === 'eucalipto');
    if (e < 0) return;
    const C = 760;
    for (let i = Math.floor((s0 - 400) / C); i <= Math.floor((s1 + 400) / C); i++) {
      const at = (i + 0.2 + hash2(i, 90) * 0.6) * C;
      const b = this.rota.bio(at);
      if ((b !== 'pampa' && b !== 'araucaria') || hash2(i, 91) > 0.72 || this.rota.pontos.some((p) => Math.abs(p.s - at) < 420)) continue;
      const sd = hash2(i, 92) < 0.5 ? 1 : -1;
      const longa = hash2(i, 93) < 0.45;
      const n = 14 + Math.floor(hash2(i, 94) * 16);
      for (let q = 0; q < n; q++) {
        const r = hash2(i * 64 + q, 95);
        // ao longo da pista, ou de atravessado morro acima
        const s = longa ? at + (q - n / 2) * 5.2 + r : at + (r - 0.5) * 1.6 + q * 1.1;
        const lat = sd * (longa ? 23 + (r - 0.5) * 1.4 + (q % 2) * 3.4 : 34 + q * 6.2);
        if (s < s0 || s >= s1 || r < 0.07) continue;
        if (this.rota.pontes.some((p) => s > p.s0 - 70 && s < p.s1 + 70) || this.road?.stops.some((p) => Math.abs(p.s - s) < (p.half ?? 45) + 30)) continue;
        const ac = this.acude(s);
        if (ac && Math.hypot(ac.s - s, ac.lat - lat) < ac.r + 8) continue;
        put(e, s, lat, 0.82 + r * 0.4);
      }
    }
  }
  /** quanto a névoa encolhe aqui (1 = a de sempre) */
  ar(s: number): number {
    return this.mix(s).reduce((a, [c, w]) => a + c.ar * w, 0);
  }
}
