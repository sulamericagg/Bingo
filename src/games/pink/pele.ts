/* ============================================================
 *  PELE — a sujeira da loja, do Mercadinho e da fábrica como UMA máscara contínua por prédio
 *  (src/3d/surface). Parede, quina, fachada e chão leem a mesma máscara: limpar é passar a mão,
 *  a borda é macia, a água escorre e seca, e nada muda "por bloco".
 *  Canais: 0 sujeira · 1 molhado · 2 cor antiga (pintura nova chega em onda) · 3 poça de produto.
 * ============================================================ */
import { theme, themed } from './brand';
import * as THREE from 'three';
import { type BlendHandle, type ChartDef, layerBlend, SurfaceMask, worldNoise } from '../../3d/surface';
import type { Kit } from './mats';
import type { TexId } from './tex';

export interface SpotLike {
  x: number;
  z: number;
  a: number;
  r: number;
  k: string;
}
export interface WallHit {
  p: THREE.Vector3;
  n: THREE.Vector3;
  id: string;
}
const _v = new THREE.Vector3();
/** 0..1 suave em volta de um trecho [a, b] do eixo x: 1 dentro, cai em ~1 m com borda irregular */
export function around(x: number, y: number, a: number, b: number, w = 1.5): number {
  const n = (worldNoise(x * 1.1, y * 1.1, 3) - 0.5) * 1.1 + (worldNoise(x * 6, y * 6, 9) - 0.5) * 0.35;
  const d = Math.max(a - x, x - b) + n * w;
  const t = Math.max(0, Math.min(1, 1 - d / w));
  return t * t * (3 - 2 * t);
}

export class Pele {
  mask!: SurfaceMask;
  private handles = new Map<THREE.Material, BlendHandle>();
  private walls: string[] = [];
  private later: { t: number; f: () => void }[] = [];
  private spots: () => SpotLike[] = () => [];
  /** muda quando alguém limpa parede (salvar/mandar) */
  wallRev = 0;
  private dripT = 0;

  constructor(private kit: Kit) {}

  /** (re)faz a máscara do prédio; o que já estava limpo continua limpo */
  layout(defs: ChartDef[], walls: string[], first: (p: THREE.Vector3, id: string) => number): void {
    const old = this.mask as SurfaceMask | undefined;
    const m = new SurfaceMask(defs, this.kit.tier >= 1 ? 512 : 384);
    m.wetCh = 1;
    m.dry = 6;
    m.paint(0, first);
    if (old) {
      m.inherit(old, [0, 1, 2, 3]);
      old.dispose();
    }
    this.mask = m;
    this.walls = walls;
    for (const h of this.handles.values()) h.setMask(m);
  }
  private over(id: TexId, color?: string, cover = 1) {
    const t = this.kit.tex(id);
    return { map: t.map, normal: this.kit.tier >= 1 ? t.normal : null, repeat: 1 / t.meters, color, rough: 0.95, cover };
  }
  /** parede: por baixo a pintura; por cima o reboco encardido. Buraco no reboco só some com a reforma */
  wall(m: THREE.MeshStandardMaterial, oldColor: string, dirt = '#ffffff'): BlendHandle {
    let h = this.handles.get(m);
    if (!h) this.handles.set(m, (h = layerBlend(m, { mask: this.mask, ch: 0, over: this.over('plasterDirty', dirt), soft: 0.2, grain: 0.5, wet: 1, old: 2, oldColor: themed(oldColor), keepHoles: true })));
    return h;
  }
  floor(m: THREE.MeshStandardMaterial): void {
    if (!this.handles.has(m)) this.handles.set(m, layerBlend(m, { mask: this.mask, ch: 0, over: this.over('grime', '#cfc2b0', 0.8), soft: 0.34, grain: 0.7, wet: 1, stain: 3, stainColor: theme() === 'shop' ? '#f06aa6' : theme() === 'grocery' ? '#8a4a22' : '#3a3f48' }));
  }
  /** liga todas as malhas de um grupo que usam materiais desta pele */
  bind(root: THREE.Object3D): void {
    root.updateWorldMatrix(true, true);
    root.traverse((o) => {
      const me = o as THREE.Mesh;
      if (!me.isMesh || me.geometry.getAttribute('aMask')) return;
      const l = Array.isArray(me.material) ? me.material : [me.material];
      if (l.some((x) => this.handles.has(x))) this.mask.bind(me);
    });
  }

  /* ------------------------------ chão ------------------------------ */
  watch(spots: () => SpotLike[]): void {
    this.spots = spots;
  }
  /** mancha no chão: pinta na máscara; false = fora do prédio (a mancha usa o decalque antigo) */
  spot(d: SpotLike): boolean {
    if (d.k === 'glass' || !this.mask || this.mask.sample(_v.set(d.x, 0, d.z), 0, 'P') === null) return false;
    const a = Math.min(1, d.a);
    this.mask.brush(_v.set(d.x, 0, d.z), { ch: d.k === 'spill' ? 3 : 0, to: d.k === 'spill' ? 0.55 + a * 0.4 : d.k === 'mud' ? 0.6 + a * 0.35 : 0.4 + a * 0.35, r: d.r * (0.62 + a * 0.35), hard: 0.12, rough: 0.95, grow: true, ids: ['P'] });
    return true;
  }
  /** este ponto do chão está na máscara? */
  inside(x: number, z: number): boolean {
    return !!this.mask && this.mask.sample(_v.set(x, 0, z), 0, 'P') !== null;
  }
  /** pano no chão: limpa onde passou e deixa molhado */
  wipeFloor(x: number, z: number, amt: number): void {
    const p = _v.set(x, 0, z);
    const k = Math.min(1, amt * 2.4);
    for (const ch of [0, 3] as const) this.mask.brush(p, { ch, to: 0, amt: k, r: 0.46, hard: 0.3, rough: 0.6, ids: ['P'] });
    this.mask.brush(p, { ch: 1, to: 0.8, amt: Math.min(1, amt * 5), r: 0.44, hard: 0.2, rough: 0.5, ids: ['P'] });
  }
  /** a mancha acabou: o que sobrou some em onda e as vizinhas continuam */
  spotGone(d: SpotLike): void {
    const p = new THREE.Vector3(d.x, 0, d.z);
    for (const ch of [0, 3] as const) this.mask.settle(ch, 0, p, 0.7, { ids: ['P'], r: d.r * 1.3 });
    this.later.push({
      t: 0.75,
      f: () => {
        for (const q of this.spots()) if (Math.hypot(q.x - d.x, q.z - d.z) < q.r + d.r * 1.3) this.spot(q);
      },
    });
  }

  /* ------------------------------ parede ------------------------------ */
  /** parede suja sob a mira */
  aim(ray: THREE.Ray, max = 2.7): WallHit | null {
    const h = this.mask.raycast(ray, max, this.walls);
    return h && this.mask.meanAt(h.p, 0, 0.3) > 0.05 ? h : null;
  }
  /** parede com tinta velha (ou reboco cru) sob a mira; `dirty` = precisa limpar antes */
  aimPaint(ray: THREE.Ray, max = 3): { w: WallHit; dirty: boolean } | null {
    const h = this.mask.raycast(ray, max, this.walls);
    return h && this.mask.meanAt(h.p, 2, 0.32) > 0.06 ? { w: h, dirty: this.mask.meanAt(h.p, 0, 0.3) > 0.4 } : null;
  }
  /** rolo de tinta: tapa buraco, cobre a cor velha e fica molhado; não pega em cima de sujeira grossa */
  roll(p: THREE.Vector3, n: THREE.Vector3 | null, dt: number): void {
    const m = this.mask;
    const k = m.meanAt(p, 0, 0.2) > 0.5 ? 0.12 : 1;
    const o = { r: 0.33, hard: 0.6, rough: 0.35, normal: n ?? undefined, ids: this.walls };
    m.brush(p, { ...o, ch: 2, to: 0, amt: (1 - Math.exp(-dt * 11)) * k });
    if (k === 1) m.brush(p, { ...o, ch: 0, to: 0, amt: 1 - Math.exp(-dt * 11) });
    m.brush(p, { ...o, ch: 1, to: 0.6, amt: (1 - Math.exp(-dt * 8)) * k });
    this.wallRev++;
  }
  /** pintou quase tudo desta parede: o resto some em onda */
  finishPaint(id: string, from: THREE.Vector3): boolean {
    if (this.mask.settling) return false;
    const F = id === 'F';
    const k = F ? this.mask.meanAt(from, 2, 2) : this.mask.mean(2, [id]);
    if (k > 0.22 || k < 0.004) return false;
    for (const ch of [0, 2] as const) this.mask.settle(ch, 0, from, 1.3, { ids: [id], ...(F ? { r: 2.6 } : {}) });
    this.wallRev++;
    return true;
  }
  /** quanto falta pintar (0..1) */
  unpainted(ids: string[]): number {
    return this.mask.mean(2, ids);
  }
  /** fachada da loja (até onde o braço alcança): quanto falta limpar/pintar */
  frontLeft(x0: number, x1: number): number {
    let s = 0;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) s += this.mask.sample(_v.set(x0 + ((i + 0.5) / 6) * (x1 - x0), 0.5 + j * 0.65, 0.1), 2, 'F') ?? 0;
    return s / 24;
  }
  /** esfrega a parede; devolve m² limpos */
  scrub(p: THREE.Vector3, n: THREE.Vector3 | null, dt: number): number {
    const m = this.mask;
    const c = m.brush(p, { ch: 0, to: 0, amt: 1 - Math.exp(-dt * 9), r: 0.42, hard: 0.35, rough: 0.6, normal: n ?? undefined, ids: this.walls });
    m.brush(p, { ch: 1, to: 0.95, amt: 1 - Math.exp(-dt * 8), r: 0.39, hard: 0.25, rough: 0.5, normal: n ?? undefined, ids: this.walls });
    this.dripT -= dt;
    if (this.dripT <= 0) {
      this.dripT = 0.22 + Math.random() * 0.3;
      m.drip(_v.copy(p).add(new THREE.Vector3((Math.random() - 0.5) * 0.4, -0.2, (Math.random() - 0.5) * 0.4).projectOnPlane(n ?? new THREE.Vector3(0, 0, 1))), 0.25 + Math.random() * 0.6);
    }
    if (c > 0) this.wallRev++;
    return c;
  }
  /** quase tudo limpo? o resto some em onda (true = acabou agora) */
  finish(id: string, from: THREE.Vector3): boolean {
    if (this.mask.settling) return false;
    // fachada: só o pedaço da loja que o braço alcança
    const k = id === 'F' ? this.mask.meanAt(from, 0, 2.2) : this.mask.mean(0, [id]);
    if (k > 0.22 || k < 0.004) return false;
    if (id === 'F') {
      this.mask.settle(0, 0, from, 1.2, { ids: [id], r: 3 });
      this.wallRev++;
      return true;
    }
    this.mask.settle(0, 0, from, 1.3, { ids: [id] });
    this.wallRev++;
    return true;
  }
  /** quanto das paredes de dentro ainda está sujo (0..1) */
  wallDirt(ids: string[]): number {
    return this.mask.mean(0, ids);
  }
  encode(cell = 0.35, ch: 0 | 2 = 0): string {
    return this.mask.encode(ch, this.walls, cell);
  }
  decode(s: string, ch: 0 | 2 = 0): void {
    this.mask.decode(ch, s);
  }
  update(dt: number): void {
    this.mask?.update(dt);
    for (let i = this.later.length - 1; i >= 0; i--)
      if ((this.later[i].t -= dt) <= 0) {
        const [l] = this.later.splice(i, 1);
        l.f();
      }
  }
  dispose(): void {
    this.mask?.dispose();
    this.handles.clear();
    this.later = [];
  }
}
