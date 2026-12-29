/* ============================================================
 *  JANGADA BLOOP — plantas e pedras das ilhas, vindas da natureza comum
 *  (src/3d/nature): coqueiro, mata, mangue, pinheiro (só na ilha de neve),
 *  moitas, samambaias, flores e pedras. Uma mata só para o mundo inteiro:
 *  perto é malha com vento, longe é cartaz; ilha que ainda não foi
 *  carregada também tem as árvores dela no horizonte.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { Forest, hash3, natureBoulder, natureBerryBush, natureBush, natureFern, natureFlowers, setNatureSoil, type TreeSpec } from '../../3d/nature';
import type { Biome, TreeK } from './biomes';

const _m = new THREE.Matrix4();
const _c = new THREE.Color();
const _p = new THREE.Vector3();
const _q = new THREE.Vector3();

/** o que cada bioma planta quando pede uma árvore "genérica" */
function specOf(b: Biome, k: TreeK | 'palm' | 'bamboo'): TreeSpec {
  switch (k) {
    case 'palm':
      return { kind: 'coconut', h: 7.4, seed: 3 };
    case 'jungle':
      return { kind: 'rubber', h: 8.6, seed: 5 };
    case 'mangrove':
      return { kind: 'mangrove', h: 5.6, seed: 7 };
    // pinheiro nevado é da ilha de neve; na pedreira quente nasce árvore de copa rala e baixa
    case 'pine':
      return b === 'snowy' ? { kind: 'snowpine', h: 7.2, seed: 9 } : { kind: 'acacia', h: 5.2, seed: 11 };
    case 'crystal':
      return { kind: 'blossom', h: 5.6, seed: 13, leaf: '#d8c2ff', leaf2: '#8f78d8' };
    case 'bamboo':
      return { kind: 'bamboo', h: 5.4, seed: 17 };
    default:
      return { kind: 'dead', h: 5, seed: 15, trunk: '#6a625c' };
  }
}
export type LowK = 'rock0' | 'rock1' | 'bush0' | 'bush1' | 'berry' | 'bare' | 'fern' | 'flower';

export class IsleWood {
  readonly f: Forest;
  private sp = new Map<string, number>();
  private pr = new Map<string, number>();
  constructor(
    scene: THREE.Scene,
    r: THREE.WebGLRenderer,
    private tier: Tier,
  ) {
    this.f = new Forest(scene, r, tier, { models: 14, far: 900, block: 48, shadowDist: 40 }).auto(scene);
    setNatureSoil('#c9ab72', 0.85, '#64802f');
  }
  private species(b: Biome, k: TreeK | 'palm' | 'bamboo'): number {
    const s = specOf(b, k);
    let i = this.sp.get(s.kind);
    if (i === undefined) this.sp.set(s.kind, (i = this.f.species(s, k === 'palm' ? (this.tier >= 2 ? 3 : 2) : this.tier >= 2 ? 2 : 1)));
    return i;
  }
  /** todas as espécies do mapa de uma vez, com as fotos tiradas ainda no carregamento */
  prepare(list: Iterable<{ biome: Biome; trees: readonly TreeK[] }>): void {
    for (const q of list) for (const k of q.trees) this.species(q.biome, k);
    this.f.ready();
  }
  tree(b: Biome, k: TreeK | 'palm' | 'bamboo', x: number, y: number, z: number): number {
    const h = hash3(Math.round(x * 10), Math.round(z * 10), 41);
    return this.f.plant(this.species(b, k), x, y, z, { s: 0.8 + h * 0.4 });
  }
  private prop(k: LowK, berry: string): number {
    const key = k === 'berry' ? k + berry : k;
    let i = this.pr.get(key);
    if (i !== undefined) return i;
    const f = this.f;
    if (k === 'rock0' || k === 'rock1') {
      const s = k === 'rock0' ? 4 : 9;
      i = f.prop(natureBoulder(s, { mossK: 0.75 }), natureBoulder(s, { mossK: 0.75, lod: 1 }), 5);
    } else if (k === 'berry') i = f.prop(natureBerryBush(berry, 3, { lod: 0 }), natureBerryBush(berry), 6);
    else if (k === 'bare') i = f.prop(natureBerryBush('#ffffff', 3, { lod: 0, ripe: false }), natureBerryBush('#ffffff', 3, { ripe: false }), 6);
    else if (k === 'fern') i = f.prop(natureFern(9), natureFern(9, 1), 12);
    else if (k === 'flower') i = f.prop(natureFlowers(5), null, 12);
    else i = f.prop(natureBush(k === 'bush0' ? 1 : 2), natureBush(k === 'bush0' ? 1 : 2, 1), 7);
    this.pr.set(key, i);
    return i;
  }
  low(k: LowK, x: number, y: number, z: number, s: number, tint: THREE.Color, up?: THREE.Vector3, berry = ''): number {
    return this.f.place(this.prop(k, berry), x, y, z, s, hash3(Math.round(x * 10), Math.round(z * 10), 43) * 6.283, tint, up);
  }
  /** meio do tronco do coqueiro na altura `y` acima do pé (deslocamento em x, z; y = altura do topo do tronco) */
  trunkAt(id: number, y: number, out: THREE.Vector3): THREE.Vector3 {
    const ax = this.f.geometryOf(id).userData.trunk as THREE.Vector3[] | undefined;
    if (!ax) return out.set(0, 5, 0);
    this.f.field.matrixOf(id, _m).setPosition(0, 0, 0);
    const top = _p.copy(ax[ax.length - 1]).applyMatrix4(_m).y;
    out.copy(ax[ax.length - 1]).applyMatrix4(_m);
    for (let i = 1; i < ax.length; i++) {
      _p.copy(ax[i]).applyMatrix4(_m);
      if (_p.y < y && i < ax.length - 1) continue;
      _q.copy(ax[i - 1]).applyMatrix4(_m);
      out.lerpVectors(_q, _p, Math.min(1, Math.max(0, (y - _q.y) / Math.max(0.01, _p.y - _q.y))));
      break;
    }
    out.y = top;
    return out;
  }
  /** troca o arbusto maduro pelo mesmo sem frutas; devolve o número novo */
  picked(id: number): number {
    this.f.field.matrixOf(id, _m);
    this.f.remove(id);
    return this.f.field.add(this.prop('bare', ''), _m, _c.setRGB(1, 1, 1));
  }
  /** solta a planta da mata: um pivô no pé dela com a malha igual (para balançar e cair) */
  loose(id: number, pivot: THREE.Object3D): void {
    this.f.setVisible(id, false);
    const o = new THREE.Mesh(this.f.geometryOf(id), this.f.materialOf(id));
    this.f.field.matrixOf(id, _m).decompose(o.position, o.quaternion, o.scale);
    o.position.set(0, 0, 0);
    o.castShadow = true;
    o.userData.shared = true;
    const c = this.f.field.colorOf(id, _c);
    // cor da planta: a malha solta não tem cor de instância
    o.material = (o.material as THREE.MeshLambertMaterial).clone();
    (o.material as THREE.MeshLambertMaterial).onBeforeCompile = (this.f.materialOf(id) as THREE.Material).onBeforeCompile;
    (o.material as THREE.MeshLambertMaterial).customProgramCacheKey = (this.f.materialOf(id) as THREE.Material).customProgramCacheKey;
    (o.material as THREE.MeshLambertMaterial).color.copy(c);
    pivot.add(o);
  }
  remove(ids: Iterable<number>): void {
    for (const id of ids) this.f.remove(id);
  }
  setTier(t: Tier): void {
    this.tier = t;
    this.f.setTier(t);
  }
  dispose(): void {
    this.f.dispose();
  }
}
