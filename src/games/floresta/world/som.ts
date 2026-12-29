/* ============================================================
 *  MUNDO — de que é feito o que se pisa, bate, quebra e coloca (para os sons gravados).
 * ============================================================ */
import type { StepFloor } from '../../../3d/fpkit';
import type { Material } from '../../../audio';
import { blockDef } from './content/blocks';
import { M } from './vox';
import type { WorldGame } from './worldgame';

/** bloco → material sonoro */
export function somDoBloco(num: number): Material {
  const { id, cat } = blockDef(num);
  if (/^(vidro|vidraca|lampada|bloco_cristal|gelo)/.test(id)) return 'glass';
  if (/^(la|tapete|cama)(_|$)/.test(id)) return 'cloth';
  if (/^bloco_(cobre|ferro|prata|ouro)|_ferro$|metal|^(trilho|poste|lanterna|lampiao|elev)/.test(id) && !/^min_/.test(id)) return 'metal';
  switch (cat) {
    case 'solo':
      return id === 'cascalho' ? 'gravel' : 'dirt';
    case 'areia':
      return /^arenito/.test(id) ? 'stone' : 'sand';
    case 'gelo':
      return id === 'permafrost' ? 'dirt' : 'snow';
    case 'madeira':
      return 'wood';
    case 'planta':
    case 'folhagem':
      return 'leaves';
    case 'decoracao':
    case 'funcional':
      return /pedra|fornalha/.test(id) ? 'stone' : 'wood';
    default:
      return 'stone';
  }
}
/** terreno liso → material sonoro */
export function somDoChao(mat: number): Material {
  if (mat === M.Topo || mat === M.Terra || mat === M.Argila) return 'dirt';
  if (mat === M.Areia) return 'sand';
  if (mat === M.Neve) return 'snow';
  return mat === M.Cristal || mat === M.Gema ? 'glass' : 'stone';
}
const PISO: Record<Material, StepFloor> = { dirt: 'dirt', stone: 'stone', wood: 'wood', sand: 'sand', glass: 'tile', leaves: 'leaves', snow: 'snow', metal: 'metal', gravel: 'gravel', cloth: 'carpet' };

/** piso embaixo do pé do jogador */
export function pisoDe(g: WorldGame): StepFloor {
  const { px: x, py: y, pz: z } = g;
  const n = g.sb?.blocks.getBlock(x, y - 0.1, z) ?? 0;
  if (n > 0) {
    const id = blockDef(n).id;
    return /^(grama|musgo)/.test(id) ? 'grass' : id === 'lama' ? 'mud' : PISO[somDoBloco(n)];
  }
  const m = g.world.vox.matAt(x, y - 0.25, z);
  if (m === M.Topo) return 'grass';
  // nem bloco nem terreno embaixo: ponte, piso ou escada de construção
  return m === M.Air ? 'wood' : PISO[somDoChao(m)];
}
