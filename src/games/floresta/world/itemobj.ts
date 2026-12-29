/* ============================================================
 *  MUNDO — O OBJETO DE CADA ITEM, um só para a mão, o chão, a mão dos outros jogadores e as casas:
 *   - bloco, peça e móvel aparecem como BLOCO: miniatura 3D da própria malha que vai para o mundo;
 *   - ferramenta, comida, matéria e roupa são a miniatura 2D de pixel (pixelart.ts), com 1 pixel de espessura.
 *  Origem = onde a mão segura; ferramenta sobe em +Y com o fio em +X.
 * ============================================================ */
import * as THREE from 'three';
import { defineThumbs, itemThumb } from '../../../ui/itemthumb';
import { PDEFS } from './build';
import { blockForItem } from './content/blocks/registry';
import { createBlockMaterials, type BlockMaterials } from './content/blocks/material';
import { CS, meshChunk, P, P3 as VOL, PAD } from './content/blocks/mesher';
import type { BlockDef } from './content/blocks/types';
import { ITEM, type ItemDef } from './items';
import { spriteGeo, spriteURL } from './pixelart';

/** ferramenta: segurada pelo cabo, no tamanho real */
export const isTool3 = (it: ItemDef | undefined): boolean => !!it?.tool;
/** bloco ou peça de montar = 3D; o resto = miniatura de pixel */
const solidBlock = (it: ItemDef): BlockDef | null => (!it.place && !it.tool ? blockForItem(it.id) ?? null : null);
const isSprite = (it: ItemDef): boolean => !(it.place && PDEFS.has(it.place)) && !solidBlock(it);

/* ------------------------------ blocos ------------------------------ */
let bm: BlockMaterials | null = null;
const LAYER = [0, 1, 2];
function blockObj(d: BlockDef): THREE.Group {
  const g = new THREE.Group();
  bm ??= createBlockMaterials(true, true);
  const ids = new Uint16Array(VOL);
  const m = (CS >> 1) + PAD;
  ids[m + P * (m + P * m)] = d.num;
  const r = meshChunk({ ids, meta: new Uint8Array(VOL), terr: null, terrId: null, ox: 0, oy: 0, oz: 0, opt: { bevel: true, smooth: 0, ao: false, greedy: false } });
  for (const i of LAYER) {
    const q = r.groups[i];
    if (!q) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(q.pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(q.nrm, 3, true));
    geo.setAttribute('color', new THREE.BufferAttribute(q.col, 3, true));
    geo.setAttribute('buv', new THREE.BufferAttribute(q.uv, 2));
    geo.setAttribute('bmat', new THREE.BufferAttribute(q.mat, 2));
    geo.setIndex(new THREE.BufferAttribute(q.idx, 1));
    const me = new THREE.Mesh(geo, bm.list[i]);
    me.position.set(-(CS >> 1) - 0.5, -(CS >> 1), -(CS >> 1) - 0.5);
    g.add(me);
  }
  return g;
}

/* ------------------------------ montagem ------------------------------ */
let paintMat: THREE.MeshStandardMaterial | null = null;
const cache = new Map<string, THREE.BufferGeometry>();
/** metros de um pixel da ferramenta (a diagonal inteira dá ~0,8 m) */
const PX = 0.035;

/** objeto do item no tamanho natural do desenho; null = item desconhecido */
export function itemObject(id: string): THREE.Group | null {
  const it = ITEM.get(id);
  if (!it) return null;
  const g = new THREE.Group();
  const bd = solidBlock(it);
  if (bd) {
    g.add(blockObj(bd));
    return g;
  }
  paintMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 });
  let geo = cache.get(id);
  if (!geo) {
    if (isSprite(it)) {
      geo = spriteGeo(it);
      if (it.tool) {
        // punho na origem, cabo em pé, fio para a frente
        if (it.ic.s === 'sling') geo.translate(0, 5.5, 0);
        else if (it.ic.s === 'boomerang') geo.translate(-4.5, 4, 0);
        else geo.translate(4.5, 4.5, 0).rotateZ(Math.PI / 4).rotateY(Math.PI);
        geo.scale(PX, PX, PX);
      }
    } else geo = PDEFS.get(it.place!)!.geo();
    cache.set(id, geo);
  }
  g.add(new THREE.Mesh(geo, paintMat));
  return g;
}
/** encaixado na mão ou no chão: `size` = maior lado em metros (ferramenta fica no tamanho real) */
export function itemHeld(id: string, size: number): THREE.Group | null {
  const it = ITEM.get(id);
  const o = itemObject(id);
  if (!o || !it) return null;
  if (it.tool) return o;
  const b = new THREE.Box3().setFromObject(o);
  const s = b.getSize(new THREE.Vector3());
  const k = size / Math.max(s.x, s.y, s.z, 0.01);
  const w = new THREE.Group();
  o.scale.setScalar(k);
  o.position.set((-(b.min.x + b.max.x) / 2) * k, -b.min.y * k, (-(b.min.z + b.max.z) / 2) * k);
  w.add(o);
  return w;
}

defineThumbs('mundo', 2, (id) => itemObject(id));
/** <img> do item para casas, receitas e botões */
export function itemImg(id: string, size = 36): string {
  const it = ITEM.get(id);
  if (!it) return '';
  if (!isSprite(it)) return itemThumb('mundo', id, size);
  return `<img class="it-px" src="${spriteURL(id)}" width="${size}" height="${size}" alt="" draggable="false" style="display:block;pointer-events:none;width:${size}px;height:${size}px;image-rendering:auto">`;
}

/** solta a memória da placa de vídeo ao sair do Mundo */
export function disposeItemObjects(): void {
  bm?.dispose();
  bm = null;
  paintMat?.dispose();
  paintMat = null;
  for (const o of cache.values()) o.dispose();
  cache.clear();
}
