/* ============================================================
 *  GARIMPO BRUTO — vegetação e decoração usando o módulo compartilhado src/3d/nature
 *  (mata com níveis de detalhe e cartaz de longe, arbustos, samambaias, pedras,
 *  grama de lâminas na GPU e sombras de contato). Tudo instanciado.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { BlobShadows, Forest, GrassField, natureBoulder, setNatureSoil, natureBush, natureFern, natureQ, windTime, type GrassSource, type TreeSpec } from '../../3d/nature';
import type { MapInfo } from './gen';
import { MAT_GRASS, V, type Terrain } from './terrain';

/** espécies por tipo do gerador: 0 copa larga, 1 açaizeiro, 2 emergente alta (3 arbusto, 4 pedra, 5 samambaia são miudezas) */
const SPECIES: TreeSpec[][] = [
  [{ kind: 'mango', h: 8.5, seed: 41 }, { kind: 'ipe', h: 9, seed: 47 }, { kind: 'oak', h: 8.5, seed: 48 }],
  [{ kind: 'acai', h: 9.5, seed: 42 }],
  [{ kind: 'rubber', h: 14, seed: 43 }, { kind: 'eucalyptus', h: 14, seed: 49 }],
];

const _p = new THREE.Vector3();
const _c = new THREE.Color();

export class Vegetation {
  /** por item do mapa: tipo, número na mata, queima, cor viva */
  ref: { kind: number; id: number; burn: number; c: [number, number, number]; cut: boolean }[] = [];
  private wood: Forest;
  private grass: GrassField;
  private blobs: BlobShadows;
  private hidden = new Set<number>();
  private hideNow = new Set<number>();
  private trees: MapInfo['trees'];
  private gc = new Float32Array(4);

  constructor(
    scene: THREE.Scene,
    map: MapInfo,
    private T: Terrain,
    tier: Tier,
  ) {
    this.trees = map.trees;
    this.wood = new Forest(scene, null, tier, { models: 14, wind: { amp: 0.0016, y0: 2, rustle: 0.03, wrap: 0.4 } }).auto(scene);
    const sp = SPECIES.map((l) => l.map((q, i) => this.wood.species(q, i || tier < 2 ? 1 : 2)));
    const prop = [this.wood.prop(natureBush(43), natureBush(43, 1)), this.wood.prop(natureBoulder(45, { stone: '#a8a49a' }), natureBoulder(45, { stone: '#a8a49a', lod: 1 })), this.wood.prop(natureFern(46), natureFern(46, 1), 14)];
    // barro do garimpo subindo no pé das pedras
    setNatureSoil('#9a5a30', 0.9);
    const nq = natureQ(tier);
    this.blobs = new BlobShadows(scene, 1024, nq.blobAlpha);
    this.blobs.begin();
    map.trees.forEach((t) => {
      const idx = this.ref.length;
      const y = T.heightAt(t.x, t.z);
      // variação de tom por planta
      const v = 0.86 + ((idx * 37) % 23) / 80;
      const c: [number, number, number] = t.kind === 3 || t.kind === 5 ? [0.13 * v, 0.24 * v, 0.055 * v] : [v, v, v];
      _c.setRGB(c[0], c[1], c[2]);
      let id: number;
      if (t.kind <= 2) {
        const l = sp[t.kind];
        // uma em cada nove copas largas é ipê florido
        const q = (idx * 7) % 9;
        id = this.wood.plant(l[l.length === 3 ? (q === 4 ? 1 : q % 3 === 2 ? 2 : 0) : q % l.length], t.x, y - 0.05, t.z, { s: t.s, rot: t.rot, tint: _c });
      } else {
        const up = t.kind === 4 ? T.normalAt(t.x, t.z, _p).clone() : undefined;
        id = this.wood.place(prop[t.kind - 3], t.x, y - (t.kind === 4 ? 0.25 * t.s : 0.05), t.z, t.kind === 4 ? t.s * 1.3 : t.s, t.rot, _c, up);
      }
      this.ref.push({ kind: t.kind, id, burn: 0, c, cut: false });
      if (t.kind <= 2) this.blobs.push(t.x, y, t.z, 1.6 * t.s);
      else if (t.kind === 4) this.blobs.push(t.x, y, t.z, 0.9 * t.s);
    });
    this.blobs.end();
    this.wood.ready(); // cartazes prontos antes do primeiro quadro
    // grama de lâminas onde o chão é grama e não foi cavado
    const src: GrassSource = {
      height: (x, z) => T.heightAt(x, z),
      cell: (x, z, out) => {
        const k = T.idx(x, z);
        if (T.mat[k] !== MAT_GRASS) return 0;
        if (Math.abs(T.h[k] - T.h0[k]) > 0.04) return 0;
        if (map.lake && Math.hypot(x - map.lake.x, z - map.lake.z) < map.lake.r + 3) return 0;
        const tn = T.tint[k];
        out[0] = 0.125 * (1 + tn * 3);
        out[1] = 0.2 * (1 + tn * 2);
        out[2] = 0.045;
        out[3] = 0.75 + Math.max(0, tn) * 4;
        // menos grama perto das árvores e nas encostas
        const sl = Math.abs(T.h[k + 1] - T.h[k - 1]) + Math.abs(T.h[k + V] - T.h[k - V]);
        return Math.max(0, 0.95 - sl * 0.9);
      },
    };
    this.grass = new GrassField(scene, src, nq.grass, { width: 0.9, height: 0.75, contrast: 0.6 });
    // o capim fecha em volta do pé de cada árvore e pedra
    this.grass.setAnchors(map.trees.filter((t) => t.kind <= 2 || t.kind === 4).map((t) => [t.x, t.z, t.kind === 4 ? t.s * 1.2 : 0.4 * t.s] as const));
    // escavação: refaz os canteiros tocados
    T.onEdit = (x0, z0, x1, z1) => this.grass.invalidate(x0, z0, x1, z1);
    this.setTier(tier);
  }

  /** pinta uma planta conforme a queima (0 = verde, 1 = carvão) */
  burn(n: number, b: number): void {
    const r = this.ref[n];
    if (!r || Math.abs(r.burn - b) < 0.05) return;
    r.burn = b;
    const k = 1 - b * 0.82;
    this.wood.setTint(r.id, r.c[0] * k + b * 0.06, r.c[1] * k, r.c[2] * k * (1 - b * 0.3));
  }

  /**
   * Esconde as árvores que tapam a vista: perto do segmento câmera→alvo (a,b).
   * Chamar por quadro; só reescreve as instâncias que mudaram.
   */
  occlude(ax: number, az: number, bx: number, bz: number, pad = 0): void {
    const dx = bx - ax;
    const dz = bz - az;
    const L2 = dx * dx + dz * dz || 1;
    const now = this.hideNow;
    now.clear();
    const T = this.trees;
    for (let n = 0; n < T.length; n++) {
      const t = T[n];
      if (t.kind > 3) continue;
      let u = ((t.x - ax) * dx + (t.z - az) * dz) / L2;
      if (u < -0.1 || u > 0.92) continue;
      u = u < 0 ? 0 : u;
      const px = ax + dx * u - t.x;
      const pz = az + dz * u - t.z;
      const rr = (t.kind === 3 ? 1.2 : 2.6 * t.s) + pad;
      if (px * px + pz * pz < rr * rr) now.add(n);
    }
    let dirty = false;
    for (const n of this.hidden)
      if (!now.has(n)) {
        this.setVis(n, true);
        dirty = true;
      }
    for (const n of now)
      if (!this.hidden.has(n)) {
        this.setVis(n, false);
        dirty = true;
      }
    if (dirty) {
      this.hidden.clear();
      for (const n of now) this.hidden.add(n);
    }
  }
  /** água: planta derrubada pela enchente / sob um cano — some de vez (a oclusão não a traz de volta) */
  fell(n: number): void {
    const r = this.ref[n];
    if (!r) return;
    r.cut = true;
    this.setVis(n, false);
  }
  private setVis(n: number, on: boolean): void {
    const r = this.ref[n];
    this.wood.setVisible(r.id, on && !r.cut && !this.thin(n));
  }
  /** níveis baixos: menos miudeza (moita, pedra, samambaia); árvore fica toda, porque de longe é cartaz */
  private keep = 1;
  private thin(n: number): boolean {
    return this.ref[n].kind >= 3 && ((n * 61) % 100) / 100 >= this.keep;
  }

  setTier(t: Tier): void {
    this.wood.setTier(t);
    this.keep = [0.45, 0.7, 1, 1][t];
    this.ref.forEach((_r, n) => this.setVis(n, !this.hidden.has(n)));
    const nq = natureQ(t);
    this.grass.setQuality(nq.grass);
    this.blobs.opacity = nq.blobAlpha;
  }

  update(time: number, cx: number, cy: number, cz: number, px: number, pz: number, pushR: number): void {
    windTime.value = time;
    this.grass.update(cx, cy, cz, px, pz, pushR);
    void this.gc;
  }

  dispose(): void {
    this.T.onEdit = null;
    this.wood.dispose();
    this.grass.dispose();
    this.blobs.dispose();
  }
}
