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
