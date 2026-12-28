/* ============================================================
 *  FIGURINHA DE ITEM — o ícone é o próprio modelo 3D do jogo, desenhado uma vez e guardado.
 *    defineThumbs('noites', 3, (id) => modelo3D(id));   // 1x; suba o número quando mudar o modelo
 *    html += itemThumb('noites', 'axe1', 36);           // <img> (some numa fila até ficar pronta)
 *    paintThumbs(renderer);                             // 1x por quadro: desenha até 2 da fila
 *  Uma versão por item: o mesmo id tem sempre a mesma figurinha em todas as telas do jogo.
 *  O modelo entra numa cena própria (não pode estar em outra) e é solto depois de fotografado.
 * ============================================================ */
import * as THREE from 'three';
import { thumb } from './render';

export { thumb } from './render';

type Maker = (id: string) => THREE.Object3D | null;
const makers = new Map<string, { v: number; make: Maker; wide: boolean }>();
const cache = new Map<string, string>();
const queue: string[] = [];
const VOID = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/** `wide`: enquadra mais de lado (coisa comprida, veículo) */
export function defineThumbs(ns: string, version: number, make: Maker, wide = false): void {
  const o = makers.get(ns);
  if (o && o.v === version) return void (o.make = make);
  makers.set(ns, { v: version, make, wide });
  for (const k of [...cache.keys()]) if (k.startsWith(ns + '/')) cache.delete(k);
}
const keyOf = (ns: string, id: string) => `${ns}/${id}@${makers.get(ns)?.v ?? 0}`;

export function itemThumb(ns: string, id: string, size = 36): string {
  const k = keyOf(ns, id);
  const src = cache.get(k);
  if (src === undefined && !queue.includes(k)) queue.push(k);
  return `<img class="it-th" data-thumb="${k}" width="${size}" height="${size}" alt="" draggable="false" src="${src || VOID}" style="display:block;pointer-events:none;object-fit:contain;width:${size}px;height:${size}px">`;
}
/** desenha as que estão na fila. Devolve quantas faltam */
export function paintThumbs(R: THREE.WebGLRenderer, max = 2): number {
  for (let n = 0; n < max && queue.length; n++) {
    const k = queue.shift()!;
    const i = k.indexOf('/');
    const ns = k.slice(0, i);
    const m = makers.get(ns);
    const id = k.slice(i + 1, k.lastIndexOf('@'));
    if (!m || keyOf(ns, id) !== k || cache.has(k)) continue;
    const o = m.make(id);
    let src = '';
    if (o) {
      const c = document.createElement('canvas');
      thumb(R, o, c, m.wide);
      src = c.toDataURL('image/png');
      o.traverse((q) => {
        const h = q as THREE.Mesh;
        if (h.userData.own) h.geometry.dispose();
      });
    }
    cache.set(k, src);
    if (src) document.querySelectorAll<HTMLImageElement>(`img[data-thumb="${CSS.escape(k)}"]`).forEach((e) => (e.src = src));
  }
  return queue.length;
}
