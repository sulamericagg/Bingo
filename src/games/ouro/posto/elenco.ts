/* OURO TRUCK — quem é o motorista escolhido, com o corpo de src/3d/people (carregado só quando aparece). */
import { host } from '../host';
import type { Look } from '../../../3d/people/look';

/** o personagem do jogador; sem escolha, o primeiro do elenco */
export async function eu(face = -1): Promise<Look> {
  const { DRIVERS } = await import('../../../3d/people/cast');
  const m = host().cast.mine();
  const n = m >= 0 ? m : face;
  return DRIVERS[n >= 0 ? n % DRIVERS.length : 0].look;
}
/** outra pessoa qualquer (balconista, frentista): nunca é o jogador */
export async function outro(face: number, k: number): Promise<Look> {
  const { DRIVERS } = await import('../../../3d/people/cast');
  const m = host().cast.mine();
  const n = (m >= 0 ? m : Math.max(0, face)) % DRIVERS.length;
  return DRIVERS[(n + 1 + (k % (DRIVERS.length - 1))) % DRIVERS.length].look;
}
export const gente = () => import('../../../3d/people');
