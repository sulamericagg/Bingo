/* ============================================================
 *  NATUREZA — mata pronta para usar: espécies com variantes por semente,
 *  níveis de detalhe, cartaz de longe, sombra, vento e colisão simples.
 *
 *    const mata = new Forest(scene, renderer, tier);
 *    const ipe = mata.species({ kind: 'ipe', h: 9 }, 3);
 *    const id = mata.plant(ipe, x, y, z);           // tamanho, giro, inclinação e tom saem da posição
 *    mata.ready();                                   // fotografa os cartazes (no carregamento)
 *    por quadro: mata.update(camera, dt);
 *
 *  O número devolvido serve para mata.setVisible(id), setTint, remove…
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { ImpostorAtlas, LodField, type LodLevel } from '../vis';
import { hash3 } from './noise';
import { setNatureTier } from './tier';
import { natureTree, trunkCollider, type TreeSpec } from './trees';
import { natureMat, type WindOpts } from './wind';

/** a partir de quantos px de altura na tela entra cada malha: [completa, média, simples] (abaixo da última: cartaz) */
const PX: Record<Tier, [number, number, number]> = {
  0: [1e9, 130, 58],
  1: [1e9, 130, 64],
  2: [430, 140, 80],
  3: [330, 120, 96],
};
const IMPQ: Record<Tier, { n: number; px: number }> = { 0: { n: 6, px: 48 }, 1: { n: 6, px: 64 }, 2: { n: 8, px: 72 }, 3: { n: 8, px: 96 } };

export interface ForestO {
  far?: number;
  /** quantos modelos (espécies × variantes) com cartaz; padrão 16 */
  models?: number;
  wind?: WindOpts;
  shadowDist?: number;
  block?: number;
}
export interface PlantO {
  /** escala (padrão: 0,78–1,25 pela posição) */
  s?: number;
  rot?: number;
  /** inclinação em radianos (padrão: até ~4°) */
  lean?: number;
  /** cor da folha (multiplica) */
  tint?: THREE.Color;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _a = new THREE.Vector3();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

export class Forest {
  readonly field: LodField;
  readonly atlas: ImpostorAtlas;
  readonly mat: THREE.MeshLambertMaterial;
  private sp: { spec: TreeSpec; ids: number[] }[] = [];
  private geos: THREE.BufferGeometry[] = [];
  /** colisão dos troncos (x, z, raio, altura) — igual em todo nível e para todos os jogadores */
  readonly trunks: { id: number; x: number; y: number; z: number; r: number; h: number }[] = [];

  constructor(
    parent: THREE.Object3D,
    private r: THREE.WebGLRenderer,
    readonly tier: Tier,
    o: ForestO = {},
  ) {
    setNatureTier(tier);
    this.mat = natureMat({ amp: 0.0012, y0: 1.5, rustle: 0.03, wrap: 0.35, ...o.wind });
    this.atlas = new ImpostorAtlas({ ...IMPQ[tier], cap: o.models ?? 16 });
    this.field = new LodField(parent, { atlas: this.atlas, far: o.far, block: o.block ?? 32, shadowDist: tier >= 3 ? (o.shadowDist ?? 45) : 0, receiveShadow: tier >= 3 });
  }

  /** espécie com `variants` formas diferentes; devolve o número dela */
  species(spec: TreeSpec, variants = 2): number {
    const ids: number[] = [];
    for (let v = 0; v < variants; v++) {
      const sp: TreeSpec = { ...spec, seed: (spec.seed ?? 1) * 17 + v * 5 + 1, h: spec.h * (1 - (v % 3) * 0.09) };
      const geo = [0, 1, 2].map((d) => (d === 0 && this.tier < 2 ? null : natureTree({ ...sp, detail: d as 0 | 1 | 2 })));
      const levels: LodLevel[] = [];
      geo.forEach((g, d) => {
        if (!g) return;
        this.geos.push(g);
        levels.push({ parts: [{ geo: g, mat: this.mat }], px: PX[this.tier][d] });
      });
      const ref = geo[1]!;
      const bb = ref.boundingBox!;
      const c = new THREE.Vector3(0, (Math.max(-0.1, bb.min.y) + bb.max.y) / 2, 0);
      // esfera centrada no eixo do tronco (o cartaz gira em volta dele)
      const pos = ref.attributes.position as THREE.BufferAttribute;
      let r = 0;
      for (let i = 0; i < pos.count; i++) if (pos.getY(i) > -0.15) r = Math.max(r, Math.hypot(pos.getX(i), pos.getY(i) - c.y, pos.getZ(i)));
      const best = levels[0].parts[0].geo;
      const slot = this.atlas.add(c, r, () => new THREE.Mesh(best, this.mat));
      ids.push(this.field.addModel({ levels, c, r, slot, shadow: Math.min(levels.length - 1, this.tier >= 3 ? 1 : 2) }));
    }
    this.sp.push({ spec, ids });
    return this.sp.length - 1;
  }

  /** planta uma árvore. Tamanho, giro, inclinação, tom e variante vêm da posição: iguais em todos os aparelhos. */
  plant(species: number, x: number, y: number, z: number, o: PlantO = {}): number {
    const S = this.sp[species];
    const h = (k: number) => hash3(Math.round(x * 100), Math.round(z * 100), k + species * 31);
    const s = o.s ?? 0.78 + h(1) * 0.47;
    const rot = o.rot ?? h(2) * Math.PI * 2;
    const lean = o.lean ?? h(3) * h(3) * 0.075;
    const la = h(4) * Math.PI * 2;
    _q.setFromAxisAngle(UP, rot);
    _q2.setFromAxisAngle(_a.set(Math.cos(la), 0, Math.sin(la)), lean);
    _m.compose(_p.set(x, y, z), _q2.multiply(_q), _s.set(s, s * (0.94 + h(5) * 0.12), s));
    if (o.tint) _c.copy(o.tint);
    else {
      const v = 0.84 + h(6) * 0.3;
      const w = (h(7) - 0.5) * 0.2;
      _c.setRGB(v * (1 + w), v * (1 + w * 0.2), v * (1 - w * 0.6));
    }
    const id = this.field.add(S.ids[Math.floor(h(8) * S.ids.length)], _m, _c);
    const t = trunkCollider(S.spec);
    this.trunks.push({ id, x, y, z, r: t.r * s, h: t.h * s });
    return id;
  }

  /** tira as fotos dos cartazes que faltam (carregamento) */
  ready(): void {
    this.atlas.shoot(this.r);
  }
  setVisible(id: number, v: boolean): void {
    this.field.setVisible(id, v);
  }
  setTint(id: number, r: number, g: number, b: number): void {
    this.field.setColor(id, r, g, b);
  }
  remove(id: number): void {
    this.field.remove(id);
    const i = this.trunks.findIndex((t) => t.id === id);
    if (i >= 0) this.trunks.splice(i, 1);
  }
  /** por quadro, com a câmera já no lugar */
  update(cam: THREE.PerspectiveCamera, dt: number): void {
    if (this.atlas.pending) this.atlas.shoot(this.r, 1);
    this.field.update(cam, this.r.domElement.height, dt);
  }
  dispose(): void {
    this.field.dispose();
    this.atlas.dispose();
    this.mat.dispose();
    for (const g of this.geos) g.dispose();
  }
}
