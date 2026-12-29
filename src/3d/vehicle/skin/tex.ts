/* ============================================================
 *  ADESIVOS — TEXTURAS prontas para o caminhão, com cache e contagem: o mesmo desenho em dois lugares é uma textura só,
 *  e ela sai da memória quando o último caminhão solta.
 *    const q = take('barro', camadas, 4.6, 1);  material.map = q.map;  …  q.free();
 * ============================================================ */
import * as THREE from 'three';
import { lod } from '../../model/level';
import type { Layer } from './data';
import { paint, ready } from './draw';
import type { Surf } from './surf';

/** largura em pontos no nível completo. Metade no celular fraco; metade de novo no caminhão dos outros */
const WIDE: Record<Surf, number> = { barro: 1024, bauE: 2048, bauD: 2048, bauT: 1024, portaE: 512, portaD: 512, capo: 512, brisa: 1024, tampa: 1024 };
/** cor da peça por baixo do desenho; as outras são transparentes */
export const BASE: Partial<Record<Surf, string>> = { barro: '#17181a' };

export interface Skinned {
  map: THREE.CanvasTexture;
  free(): void;
  /** desenha outras camadas na mesma textura (só na avulsa, do editor) */
  redraw(L: readonly Layer[]): void;
}
interface Entry {
  t: THREE.CanvasTexture;
  n: number;
  draw(): void;
}
const cache = new Map<string, Entry>();
let seq = 0;
export function take(surf: Surf, L: readonly Layer[], ratio: number, far = 0, solo = false, bg = BASE[surf]): Skinned {
  // lateral de ponta a ponta: mais pontos, para a letra ficar tão nítida quanto na lona do meio
  const W = (WIDE[surf] * (ratio > 8 ? 1.5 : 1)) >> Math.min(2, (lod() ? 1 : 0) + far);
  const H = Math.max(16, Math.round(W / ratio));
  const key = solo ? `solo${++seq}` : `${surf}|${W}x${H}|${JSON.stringify(L)}|${bg ?? ''}`;
  let e = cache.get(key);
  let now = L;
  if (!e) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const x = c.getContext('2d')!;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    // sem isto a borda do desenho ganha um contorno preto
    t.premultiplyAlpha = true;
    t.anisotropy = lod() ? 4 : 8;
    const draw = () => {
      x.clearRect(0, 0, W, H);
      paint(x, W, H, now, { bg });
      t.needsUpdate = true;
    };
    draw();
    // letra ainda chegando: desenha de novo quando estiver pronta
    const o: Entry = (e = { t, n: 0, draw });
    void ready(L)?.then(() => o.n > 0 && draw());
    cache.set(key, e);
  }
  const o = e;
  o.n++;
  let mine = true;
  return {
    map: o.t,
    redraw(q) {
      now = q;
      o.draw();
    },
    free() {
      if (!mine) return;
      mine = false;
      if (--o.n > 0) return;
      o.t.dispose();
      const c = o.t.image as HTMLCanvasElement;
      c.width = c.height = 0;
      cache.delete(key);
    },
  };
}
/** quantas texturas e quantos MB estão na memória agora (testes) */
export const usage = (): { n: number; mb: number } => {
  let b = 0;
  for (const e of cache.values()) b += (e.t.image as HTMLCanvasElement).width * (e.t.image as HTMLCanvasElement).height * 4 * 1.33;
  return { n: cache.size, mb: Math.round((b / 1048576) * 10) / 10 };
};
