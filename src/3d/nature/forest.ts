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
import { setNatureTier, takeNatureRenderer } from './tier';
import { natureTree, trunkCollider, type TreeSpec } from './trees';
import { natureMat, type WindOpts } from './wind';

/** a partir de quantos px de altura na tela entra cada malha: [completa, média, simples] (abaixo da última: cartaz) */
const PX: Record<Tier, [number, number, number]> = {
  0: [1e9, 130, 58],
  1: [1e9, 130, 64],
  2: [520, 170, 84],
  3: [420, 150, 96],
};
/** teto de triângulos das árvores por quadro (o resto do orçamento é do jogo) */
const MAXT: Record<Tier, number> = { 0: 45000, 1: 70000, 2: 130000, 3: 200000 };
/** foto de cartaz com o jogo andando: triângulos e desenhos por quadro (na montagem do mundo sai tudo de uma vez) */
const SHOT: Record<Tier, [number, number]> = { 0: [20000, 12], 1: [25000, 16], 2: [40000, 24], 3: [60000, 32] };
const IMPQ: Record<Tier, { n: number; px: number }> = { 0: { n: 6, px: 48 }, 1: { n: 6, px: 64 }, 2: { n: 8, px: 72 }, 3: { n: 8, px: 96 } };

export interface ForestO {
  /** faixa (m) em que a mata entra e sai pontilhada no limite de `far` */
  band?: number;
  far?: number;
  /** quantos modelos (espécies × variantes) com cartaz; padrão 16 */
  models?: number;
  wind?: WindOpts;
  shadowDist?: number;
  block?: number;
  /** teto de triângulos por quadro */
  maxTris?: number;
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
  /** material das plantas baixas (tinge só o que é cinza; abre caminho para quem passa) */
  readonly low: THREE.MeshLambertMaterial;
  private sp: { spec: TreeSpec; ids: number[] }[] = [];
  private geos: THREE.BufferGeometry[] = [];
  /** por modelo do campo: qual detalhe (0..2) é cada nível (miudeza não entra) */
  private det = new Map<number, number[]>();
  /** lugar de cada árvore em `trunks` */
  private at: number[] = [];
  /** colisão dos troncos (x, z, raio, altura) — igual em todo nível e para todos os jogadores */
  readonly trunks: { id: number; x: number; y: number; z: number; r: number; h: number; copa: number; meio: number; sb?: Float32Array }[] = [];
  /** por modelo: raio da copa e altura do meio dela (m, tamanho 1) */
  private copas = new Map<number, [number, number]>();

  constructor(
    parent: THREE.Object3D,
    /** null = descobre no primeiro desenho (com auto()) */
    private r: THREE.WebGLRenderer | null,
    public tier: Tier,
    private o: ForestO = {},
  ) {
    const last = takeNatureRenderer();
    this.r = r ?? last;
    setNatureTier(tier);
    this.mat = natureMat({ amp: 0.0012, y0: 1.5, rustle: 0.03, wrap: 0.35, ...o.wind });
    this.low = natureMat({ amp: 0.02, y0: 0.15, rustle: 0.012, wrap: 0.4, tintGray: true, rock: true });
    this.atlas = new ImpostorAtlas({ ...IMPQ[tier], cap: o.models ?? 16 });
    this.field = new LodField(parent, { atlas: this.atlas, far: o.far, band: o.band, block: o.block ?? 32, shadowDist: tier >= 3 ? (o.shadowDist ?? 45) : 0, receiveShadow: tier >= 3, maxTris: o.maxTris ?? MAXT[tier] });
  }

  /** o campo se atualiza sozinho a cada desenho da cena (não chamar update) */
  auto(sc: THREE.Scene): this {
    this.field.attach(sc, (r) => {
      // outro desenhista (cena refeita): as fotos eram do antigo
      if (this.r && this.r !== r) this.atlas.redo();
      this.r = r;
      this.slice(r);
    });
    return this;
  }

  private slice(r: THREE.WebGLRenderer): void {
    if (!this.atlas.pending) return;
    this.atlas.shoot(r, 1, ...SHOT[this.tier]);
    this.field.invalidate();
  }

  /** o jogador (ou o governador) mudou a qualidade: limites, teto e sombra acompanham sem refazer a mata */
  setTier(t: Tier): void {
    if (t === this.tier) return;
    this.tier = t;
    for (const [i, ds] of this.det) this.field.model(i).levels.forEach((l, k) => (l.px = PX[t][ds[k]]));
    this.field.maxTris = this.o.maxTris ?? MAXT[t];
    this.field.setShadow(t >= 3 ? (this.o.shadowDist ?? 45) : 0, t >= 3);
  }

  /** espécie com `variants` formas diferentes; devolve o número dela */
  species(spec: TreeSpec, variants = 2): number {
    const ids: number[] = [];
    for (let v = 0; v < variants; v++) {
      const sp: TreeSpec = { ...spec, seed: (spec.seed ?? 1) * 17 + v * 5 + 1, h: spec.h * (1 - (v % 3) * 0.09) };
      const geo = [0, 1, 2].map((d) => (d === 0 && this.tier < 2 ? null : natureTree({ ...sp, detail: d as 0 | 1 | 2 })));
      const levels: LodLevel[] = [];
      const ds: number[] = [];
      geo.forEach((g, d) => {
        if (!g) return;
        this.geos.push(g);
        ds.push(d);
        levels.push({ parts: [{ geo: g, mat: this.mat }], px: PX[this.tier][d] });
      });
      const ref = geo[1]!;
      const bb = ref.boundingBox!;
      const c = new THREE.Vector3(0, (Math.max(-0.1, bb.min.y) + bb.max.y) / 2, 0);
      // esfera centrada no eixo do tronco (o cartaz gira em volta dele)
      const pos = ref.attributes.position as THREE.BufferAttribute;
      let r = 0;
      for (let i = 0; i < pos.count; i++) if (pos.getY(i) > -0.15) r = Math.max(r, Math.hypot(pos.getX(i), pos.getY(i) - c.y, pos.getZ(i)));
      // foto de poucos px: a malha média basta (a completa custava ~1 milhão de triângulos por espécie)
      const best = ref;
      const slot = this.atlas.add(c, r, () => new THREE.Mesh(best, this.mat));
      const mid = this.field.addModel({ levels, c, r, slot, shadow: levels.length - 1 });
      this.det.set(mid, ds);
      ids.push(mid);
      // copa: raio que pega 85% dos vértices da metade de cima
      const alto = (bb.max.y + Math.max(0, bb.min.y)) * 0.42;
      const rs: number[] = [];
      let ys = 0;
      for (let i = 0; i < pos.count; i++)
        if (pos.getY(i) > alto) {
          rs.push(Math.hypot(pos.getX(i), pos.getZ(i)));
          ys += pos.getY(i);
        }
      rs.sort((a, b) => a - b);
      this.copas.set(mid, rs.length ? [rs[Math.floor(rs.length * 0.85)], ys / rs.length] : [r * 0.6, c.y]);
    }
    this.sp.push({ spec, ids });
    return this.sp.length - 1;
  }

  /** massa de mata: um punhado de árvores dessas espécies numa foto só (2 triângulos), para o meio e o fundo da vista.
   *  Devolve o modelo do campo; `de`/`ate` = distâncias em que ela vale */
  massa(especies: number[], seed: number, raio: number, de: number, ate: number): number {
    const rnd = (k: number) => {
      const x = Math.sin((seed * 57 + k) * 12.9898) * 43758.5453;
      return x - Math.floor(x);
    };
    const grp = new THREE.Group();
    let alto = 0;
    const n = 9;
    for (let i = 0; i < n; i++) {
      const sp = this.sp[especies[i % especies.length]];
      const lv = this.field.model(sp.ids[i % sp.ids.length]).levels;
      const m = new THREE.Mesh(lv[lv.length - 1].parts[0].geo, this.mat);
      const a = i * 2.4 + rnd(1) * 6;
      const d = Math.sqrt((i + 0.3) / n) * raio;
      const k = 0.78 + rnd(i + 9) * 0.34;
      m.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
      m.rotation.y = rnd(i + 20) * 6.3;
      m.scale.setScalar(k);
      alto = Math.max(alto, (m.geometry.boundingBox?.max.y ?? sp.spec.h) * k);
      grp.add(m);
    }
    const c = new THREE.Vector3(0, alto / 2, 0);
    const r = Math.hypot(raio + 5, alto / 2);
    const slot = this.atlas.add(c, r, () => grp);
    // sem malha: até a foto ficar pronta não aparece nada
    return this.field.addModel({ levels: [], c, r, slot, shadow: -1, de, ate });
  }

  /** malha mais completa da árvore plantada `id` (para a que cai, por exemplo) */
  geometryOf(id: number): THREE.BufferGeometry {
    return this.field.model(this.field.modelOf(id)).levels[0].parts[0].geo;
  }

  materialOf(id: number): THREE.Material {
    return this.field.model(this.field.modelOf(id)).levels[0].parts[0].mat;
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
    _m.compose(_p.set(x, y, z), _q2.multiply(_q), _s.set(s, o.s === undefined ? s * (0.94 + h(5) * 0.12) : s, s));
    if (o.tint) _c.copy(o.tint);
    else {
      const v = 0.84 + h(6) * 0.3;
      const w = (h(7) - 0.5) * 0.2;
      _c.setRGB(v * (1 + w), v * (1 + w * 0.2), v * (1 - w * 0.6));
    }
    const md = S.ids[Math.floor(h(8) * S.ids.length)];
    const id = this.field.add(md, _m, _c);
    const [copa, meio] = this.copas.get(md)!;
    const t = trunkCollider(S.spec);
    this.at[id] = this.trunks.length;
    this.trunks.push({ id, x, y, z, r: t.r * s, h: t.h * s, copa: copa * s, meio: meio * s });
    return id;
  }

  /**
   * Vegetação baixa e miudezas (moita, samambaia, pedra, tronco caído…): malha de perto e de longe, sem cartaz;
   * some quando fica com menos de `min` px na tela. Devolve o número para place().
   */
  prop(near: THREE.BufferGeometry, far: THREE.BufferGeometry | null = null, min = 9): number {
    const levels: LodLevel[] = [];
    if (far) {
      this.geos.push(near, far);
      if (this.tier >= 2) levels.push({ parts: [{ geo: near, mat: this.low }], px: 90 });
      levels.push({ parts: [{ geo: far, mat: this.low }], px: min });
    } else {
      this.geos.push(near);
      levels.push({ parts: [{ geo: near, mat: this.low }], px: min });
    }
    near.computeBoundingSphere();
    const b = near.boundingSphere!;
    return this.field.addModel({ levels, c: b.center.clone(), r: b.radius, minPx: min, shadow: -1 });
  }
  /** põe uma miudeza; `up` = normal do chão (assenta na encosta) */
  place(prop: number, x: number, y: number, z: number, s: number, rot: number, tint: THREE.Color, up?: THREE.Vector3): number {
    _q.setFromAxisAngle(UP, rot);
    if (up) _q.premultiply(_q2.setFromUnitVectors(UP, up));
    _m.compose(_p.set(x, y, z), _q, _s.set(s, s, s));
    return this.field.add(prop, _m, tint);
  }

  /** tira todas as fotos que faltam. Chamar na montagem do mundo, depois das espécies e antes do primeiro quadro */
  ready(): void {
    if (this.r) this.atlas.shoot(this.r);
  }
  setVisible(id: number, v: boolean): void {
    this.field.setVisible(id, v);
  }
  setTint(id: number, r: number, g: number, b: number): void {
    this.field.setColor(id, r, g, b);
  }
  remove(id: number): void {
    this.field.remove(id);
    // troca pelo último: tirar mil árvores não pode varrer a lista mil vezes
    const i = this.at[id] ?? -1;
    if (i < 0) return;
    this.at[id] = -1;
    const t = this.trunks.pop()!;
    if (t.id === id) return;
    this.trunks[i] = t;
    this.at[t.id] = i;
  }
  /** a origem do mundo andou (dx, dz) — ver LodField.shift */
  shift(dx: number, dz: number): void {
    this.field.shift(dx, dz);
    for (const t of this.trunks) {
      t.x -= dx;
      t.z -= dz;
    }
  }
  /** por quadro, com a câmera já no lugar */
  update(cam: THREE.PerspectiveCamera, dt: number): void {
    if (!this.r) return;
    this.slice(this.r);
    this.field.update(cam, this.r.domElement.height, dt);
  }
  dispose(): void {
    this.field.dispose();
    this.atlas.dispose();
    this.mat.dispose();
    this.low.dispose();
    for (const g of this.geos) g.dispose();
  }
}
