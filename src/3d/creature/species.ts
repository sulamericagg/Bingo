/* tabela de espécies pelo nome: quem esculpe em segundo plano (bake.worker) acha a receita aqui */
import { CRAB, KING_CRAB } from './crab';
import { MONKEY, MONKEY_CHIEF } from './monkey';
import { DEER, RABBIT, WOLF } from './quad';
import type { Species } from './rig';
import { MEGA, OCTO, SHARK, TENTACLE, TIGER } from './sea';

export const SPECIES: Record<string, Species> = Object.fromEntries([CRAB, KING_CRAB, MONKEY, MONKEY_CHIEF, WOLF, DEER, RABBIT, SHARK, TIGER, MEGA, OCTO, TENTACLE].map((s) => [s.id, s]));
