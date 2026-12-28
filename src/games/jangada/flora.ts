/* ============================================================
 *  JANGADA BLOOP — PLANTAS num ponto só (par do env.ts).
 *  As ilhas pedem coqueiro e árvore por aqui; quando o módulo comum
 *  de natureza (`wip/natureza`) entrar, basta trocar estas duas funções
 *  por geradores dele (mesma assinatura: devolvem UMA geometria com cor
 *  por vértice, pé na origem, +Y para cima) — a ilha junta tudo numa
 *  malha só e solta a árvore quando alguém bate nela.
 * ============================================================ */
import type * as THREE from 'three';
import { palmGeo } from './models';
import { treeGeo } from './models2';
import type { TreeK } from './biomes';

export const FLORA: {
  /** coqueiro: altura (m), inclinação (m no topo), lod 0 = aparelho fraco */
  palm: (h: number, lean: number, lod: number) => THREE.BufferGeometry;
  /** árvore do bioma (tipo, escala) */
  tree: (k: TreeK, s: number) => THREE.BufferGeometry;
} = { palm: palmGeo, tree: treeGeo };

/** os três coqueiros das ilhas [altura, inclinação] (o nó usa id % 3) */
export const PALMS: [number, number][] = [[4.6, 0.8], [5.4, 1.2], [4.2, 0.5]];
/** meio do tronco do coqueiro `v` na altura `y`: deslocamento em x (antes de girar) */
export const palmX = (v: number, y: number): number => Math.sin(Math.min(1, Math.max(0, y / PALMS[v][0] - 0.07)) * 1.2) * PALMS[v][1];
