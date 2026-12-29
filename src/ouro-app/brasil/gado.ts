/* ============================================================
 *  BICHO NO CAMPO — rebanhos em volta da estrada, do que vive em cada lugar: Hereford, Angus, ovelha, cavalo crioulo
 *  e ema no Pampa; leiteiro no planalto; bode e jumento no sertão; capivara, garça e tuiuiú no Pantanal; búfalo no Norte. Sorteio preso no lugar: quem volta encontra o mesmo rebanho.
 *  Uma chamada de desenho por raça e nível; quem está longe usa a malha leve.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { BlobShadows, hash2 } from '../../3d/nature';
import { BeastMesh, beastMat, mobTime, shareGeo, skinOf, stand } from '../../3d/creature/flock';
import { bakeMold } from '../../3d/creature/bake';
import { moldAll, type BodyPlan } from '../../3d/creature/plan';
import type { Road } from '../../3d/road/road';
import type { Bichinho } from './acontece';
import type { Look } from './bioma';
import type { Bio } from './dados';

const boi = (o: { col: string; pat?: string; belly: string; face: string; perna: string; rabo: string }): BodyPlan =>
  ({
    form: 'quad', body: [1.95, 0.98, 1.08], col: o.col, ...(o.pat ? { pattern: 'patch', patCol: o.pat } : {}), belly: o.belly,
    head: { r: 0.29, col: o.face, snout: 1.25, snoutCol: '#8f7468', ears: 'tiny', earCol: o.col }, neck: { len: 0.42, w: 0.3, tilt: 0.95 },
    legs: { n: 4, len: 0.62, w: 0.17, col: o.perna }, tail: { kind: 'thin', len: 0.9, col: o.rabo },
  }) as BodyPlan;
const RACA: Record<string, BodyPlan> = {
  hereford: boi({ col: '#7a3f26', belly: '#cbbda6', face: '#ddd2bf', perna: '#8a5236', rabo: '#cbbda6' }),
  angus: boi({ col: '#6a5a4c', belly: '#75655a', face: '#5c4e42', perna: '#54473c', rabo: '#40372f' }),
  nelore: boi({ col: '#d6cfc2', belly: '#e0dace', face: '#cfc7ba', perna: '#b9b0a4', rabo: '#4a433d' }),
  ovelha: {
    form: 'quad', coat: 'la', body: [0.95, 0.72, 0.75], col: '#d8d0bf', belly: '#c9bfab', head: { r: 0.2, col: '#c9bfae', snout: 0.8, ears: 'tiny' }, legs: { n: 4, len: 0.32, w: 0.1, col: '#8f8475' }, tail: { kind: 'puff', len: 0.16 },
  } as unknown as BodyPlan,
  holandes: boi({ col: '#cfcac0', pat: '#3b3532', belly: '#d8d3c8', face: '#46403c', perna: '#c9c3b8', rabo: '#cfcac0' }),
  bufalo: boi({ col: '#4c4540', belly: '#574f49', face: '#453e39', perna: '#4a433e', rabo: '#332e2a' }),
  bode: {
    form: 'quad', body: [0.85, 0.56, 0.5], col: '#a08468', pattern: 'patch', patCol: '#d5cbb8', belly: '#c9bda8', head: { r: 0.17, col: '#7a604a', snout: 1.05, ears: 'tiny', earCol: '#7a604a' }, neck: { len: 0.3, w: 0.14, tilt: 0.7 }, legs: { n: 4, len: 0.42, w: 0.09, col: '#7a604a' }, tail: { kind: 'puff', len: 0.12 },
  } as unknown as BodyPlan,
  jumento: {
    form: 'quad', body: [1.35, 0.72, 0.66], col: '#8d8177', belly: '#b5aa9c', head: { r: 0.23, col: '#857a70', snout: 1.3, snoutCol: '#c2b8aa', ears: 'long', earCol: '#756a60' }, neck: { len: 0.5, w: 0.2, tilt: 0.6 }, legs: { n: 4, len: 0.62, w: 0.12, col: '#9a8f83' }, tail: { kind: 'thin', len: 0.6, col: '#4a433d' },
  } as unknown as BodyPlan,
  cavalo: {
    form: 'quad', body: [1.75, 0.9, 0.82], col: '#7c5134', belly: '#85593b', head: { r: 0.26, col: '#73492f', snout: 1.45, ears: 'tiny', earCol: '#5c3a26' }, neck: { len: 0.85, w: 0.27, tilt: 0.55 }, legs: { n: 4, len: 0.85, w: 0.14, col: '#4b3324' }, tail: { kind: 'fluffy', len: 0.7, col: '#2b211b' },
  } as unknown as BodyPlan,
  capivara: {
    form: 'quad', body: [1.0, 0.62, 0.58], col: '#86633f', belly: '#94734e', head: { r: 0.24, col: '#7d5b3a', snout: 1.15, ears: 'tiny' }, legs: { n: 4, len: 0.24, w: 0.11, col: '#6a4c30' },
  } as unknown as BodyPlan,
  ema: {
    form: 'bird', body: [0.95, 0.72, 0.62], col: '#8b8175', belly: '#a89e91', head: { r: 0.12, col: '#9b9184', beak: '#8a7a62' }, neck: { len: 0.85, w: 0.075, tilt: 0.12 }, legs: { n: 2, len: 0.85, w: 0.08, col: '#a3967f' }, wings: { span: 0.7, kind: 'stub', col: '#7d7367' },
  } as unknown as BodyPlan,
  tuiuiu: {
    form: 'bird', body: [0.72, 0.5, 0.46], col: '#dedad0', belly: '#e4e0d6', head: { r: 0.13, col: '#2b2725', beak: '#2b2725' }, neck: { len: 0.6, w: 0.09, tilt: 0.1 }, legs: { n: 2, len: 0.8, w: 0.05, col: '#2f2b29' }, wings: { span: 0.6, kind: 'stub', col: '#dedad0' },
  } as unknown as BodyPlan,
  garca: {
    form: 'bird', body: [0.46, 0.28, 0.26], col: '#e2dfd6', head: { r: 0.075, col: '#e2dfd6', beak: '#c9a14a' }, neck: { len: 0.45, w: 0.045, tilt: 0.12 }, legs: { n: 2, len: 0.42, w: 0.03, col: '#3b3733' }, wings: { span: 0.4, kind: 'stub', col: '#e2dfd6' },
  } as unknown as BodyPlan,
};
/** o que vive em cada bioma, com peso */
const VIVE: Record<Bio, [string, number][]> = {
  pampa: [['hereford', 3], ['angus', 2.4], ['ovelha', 2.2], ['cavalo', 1.2], ['ema', 0.7]],
  araucaria: [['holandes', 3], ['nelore', 1.6], ['ovelha', 1], ['cavalo', 0.6]],
  mata: [['nelore', 2], ['holandes', 2.4], ['cavalo', 0.8]],
  cerrado: [['nelore', 4], ['ema', 1.1], ['cavalo', 0.5]],
  pantanal: [['nelore', 1.6], ['capivara', 1.6], ['tuiuiu', 1.5], ['garca', 1.8], ['cavalo', 0.7]],
  caatinga: [['bode', 3.4], ['jumento', 1.5], ['nelore', 0.8]],
  cocais: [['nelore', 2], ['bufalo', 1.6], ['jumento', 0.5], ['garca', 0.8]],
  amazonia: [['nelore', 3], ['bufalo', 1.4], ['garca', 0.6]],
  lavrado: [['cavalo', 2], ['nelore', 2.2]],
  restinga: [['garca', 1.4], ['cavalo', 0.5]],
};
/** [quantos no mínimo, quantos a mais, sombra, distância entre um e outro] */
const BANDO: Record<string, [number, number, number, number]> = {
  ovelha: [9, 11, 0.75, 1.6], bode: [7, 10, 0.6, 1.5], jumento: [1, 3, 0.95, 2.4], cavalo: [2, 5, 1.2, 2.6], capivara: [4, 7, 0.7, 1.3], ema: [2, 4, 0.7, 2.4], tuiuiu: [2, 4, 0.5, 2.6], garca: [4, 9, 0.3, 1.8],
};
type Raca = keyof typeof RACA;
interface Bicho {
  r: Raca;
  x: number;
  y: number;
  z: number;
  yaw: number;
  k: number;
  seed: number;
  /** 0 pastando · 1 de cabeça erguida · 2 deitado */
  jeito: number;
  tom: number;
}
const CELA = 120;
const O = [0, 0, 0, 0, 0];
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
export class Gado {
  private malha = new Map<Raca, BeastMesh[]>();
  private celas = new Map<number, Bicho[]>();
  private sombra: BlobShadows;
  private t = 9;
  constructor(private cena: THREE.Object3D, private road: Road, private look: Look, private tier: Tier) {
    this.sombra = new BlobShadows(cena, 64, 0.6);
    this.fila = [...new Set(look.rota.biomas().flatMap((b) => VIVE[b].map((q) => q[0])))];
  }
  /** raças que ainda não têm malha: cada uma é esculpida fora do quadro quando o primeiro bando se aproxima */
  private fila: string[];
  /** bicho de acontecimento (boiada na pista, cavalo do peão): quem manda no lugar dele é acontece.ts */
  readonly extra = new Map<object, Bichinho[]>();
  private acabou = false;
  /** esculpe todas já (página de fotos) */
  tudo(): void {
    for (const r of [...this.fila]) this.veste(r, moldAll({ plan: RACA[r], tri: this.tri, monster: false }));
    this.fila = [];
  }
  private get tri(): number[] {
    return [this.tier >= 2 ? 2600 : 1400, 420];
  }
  private pedidos = new Set<string>();
  private modela(r: string): void {
    if (!this.fila.includes(r)) return;
    this.pedidos.add(r);
    this.fila = this.fila.filter((q) => q !== r);
    void bakeMold(`campo-${r}-${this.tier}`, { plan: RACA[r], tri: this.tri, monster: false }).then((b) => {
      if (this.acabou) b.geo.forEach((g) => g.dispose());
      else this.veste(r, b.geo);
    });
  }
  private veste(r: string, l: THREE.BufferGeometry[]): void {
    const bb = l[0].boundingBox ?? (l[0].computeBoundingBox(), l[0].boundingBox!);
    const mat = beastMat({ neck: new THREE.Vector4().fromArray((l[0].userData as { neck: number[] }).neck), height: bb.max.y, halfW: Math.max(bb.max.x, bb.max.z, -bb.min.z) }, 0, skinOf(RACA[r])).mat;
    this.malha.set(r, [0, 1].map((n) => new BeastMesh(shareGeo(l[Math.min(n, l.length - 1)]), mat, this.cena)));
  }
  private cela(i: number): Bicho[] {
    let l = this.celas.get(i);
    if (l) return l;
    if (this.celas.size > 40) this.celas.clear();
    l = [];
    this.celas.set(i, l);
    const { road, look } = this;
    for (const sg of [1, -1] as const) {
      const R = (k: number) => hash2(i * 2 + (sg > 0 ? 0 : 1) + 5000, k);
      const c = (i + 0.5) * CELA;
      if (R(1) > 0.5 || c < 260 || c > road.L - 200) continue;
      const f = look.belt(c, sg);
      if (f !== 'campo' && f !== 'pasto') continue;
      if (road.stops.some((q) => Math.abs(q.s - c) < (q.half ?? 45) + 130) || road.bridges.some((b) => c > b.s0 - 120 && c < b.s1 + 120)) continue;
      const b = look.rota.bio(c);
      const h = R(2);
      const v = VIVE[b];
      let w = h * v.reduce((a, q) => a + q[1], 0);
      const raca: Raca = (v.find((q) => (w -= q[1]) <= 0) ?? v[0])[0];
      const [n0, n1, , junto] = BANDO[raca] ?? [5, 11, 0, 2.3];
      const n = Math.round(n0 + R(3) * n1);
      const at = 27 + R(4) ** 1.4 * 46;
      const rumo = R(5) * 6.28;
      for (let k = 0; k < n; k++) {
        const s = c + (R(k * 7 + 10) + R(k * 7 + 11) - 1) * 52;
        const a = Math.max(18.5, at + (R(k * 7 + 12) + R(k * 7 + 13) - 1) * 26);
        const lat = sg * a;
        const ac = look.acude(s);
        if ((ac && Math.hypot(ac.s - s, ac.lat - lat) < ac.r * 1.2) || look.ocupado(s, lat)) continue;
        road.sample(s, O);
        const x = O[0] + Math.cos(O[3]) * lat;
        const z = O[2] - Math.sin(O[3]) * lat;
        if (l.some((q) => Math.hypot(q.x - x, q.z - z) < junto) || look.woods(x + road.ox, z + road.oz, s) > 0.4) continue;
        const g = R(k * 7 + 14);
        l.push({ r: raca, x, y: road.terrain(s, lat, O[1]) - 0.02, z, yaw: rumo + (R(k * 7 + 15) - 0.5) * 2.4, k: (k % 5 === 4 ? 0.62 : 0.94) + R(k * 7 + 16) * 0.12, seed: R(k + 90), jeito: g < 0.62 ? 0 : g < 0.86 || raca === 'ema' || raca === 'tuiuiu' || raca === 'garca' ? 1 : 2, tom: 0.82 + R(k + 120) * 0.24 });
      }
    }
    return l;
  }
  /** a origem do desenho andou */
  shift(): void {
    this.celas.clear();
    this.t = 9;
  }
  /** `s` = onde está quem dirige */
  update(cam: THREE.Camera, dt: number, s: number, tempo: number): void {
    mobTime.value = tempo;
    if ((this.t += dt) < 0.3 && !this.extra.size) return;
    this.t = 0;
    const perto = [26, 34, 48, 64][this.tier];
    const longe = [200, 270, 340, 430][this.tier];
    for (const l of this.malha.values()) for (const b of l) b.begin();
    this.sombra.begin();
    const c = cam.position;
    let novo: [string, number] | null = null;
    for (let i = Math.floor((s - 160) / CELA); i <= Math.floor((s + longe) / CELA); i++)
      for (const q of this.cela(i)) {
        const d = Math.hypot(q.x - c.x, q.z - c.z);
        if (d > longe) continue;
        const m = this.malha.get(q.r);
        if (!m) {
          // modela uma raça por passada: o bando está longe e entra um instante depois
          if (!novo || novo[1] > d) novo = [q.r, d];
          continue;
        }
        const b = m[d < perto ? 0 : 1];
        b.ensure();
        const dorme = q.jeito === 2;
        // cabeça no pasto; de vez em quando um ergue e olha a estrada
        b.write(b.n++, _m.compose(_p.set(q.x, q.y, q.z), _q.setFromAxisAngle(UP, q.yaw), _s.setScalar(q.k)), q.tom, stand({ neck: q.jeito === 0 ? 1.25 : 0, sleep: dorme ? 0.85 : 0, headYaw: q.jeito === 1 ? (q.seed - 0.5) * 1.2 : (q.seed - 0.5) * 0.4, seed: q.seed }));
        if (d < 120) this.sombra.push(q.x, q.y + 0.06, q.z, (BANDO[q.r]?.[2] ?? 1.25) * q.k);
      }
    for (const l of this.extra.values())
      for (const q of l) {
        const m = this.malha.get(q.r);
        if (!m) {
          novo = [q.r, 0];
          if (!this.fila.includes(q.r) && !this.pedidos.has(q.r)) this.fila.push(q.r);
          continue;
        }
        const b = m[Math.hypot(q.x - c.x, q.z - c.z) < perto ? 0 : 1];
        b.ensure();
        b.write(b.n++, _m.compose(_p.set(q.x, q.y, q.z), _q.setFromAxisAngle(UP, q.yaw), _s.setScalar(q.k)), q.tom, stand({ cycle: q.ciclo, gait: q.passo, neck: q.passo ? 0.25 : 0.9, headYaw: (q.seed - 0.5) * 0.4, seed: q.seed * 50 }));
        this.sombra.push(q.x, q.y + 0.06, q.z, (BANDO[q.r]?.[2] ?? 1.25) * q.k);
      }
    for (const l of this.malha.values())
      l.forEach((b, n) => {
        b.end();
        b.mesh.castShadow = n === 0 && this.tier >= 2;
      });
    this.sombra.end();
    if (novo) this.modela((novo as [string, number])[0]);
  }
  dispose(): void {
    this.acabou = true;
    for (const l of this.malha.values())
      for (const b of l) {
        b.dispose();
        b.geo.dispose();
      }
    this.cena.remove(this.sombra.mesh);
  }
}
