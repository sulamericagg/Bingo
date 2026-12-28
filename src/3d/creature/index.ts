/* BICHOS de pele contínua com ossos. Ver rig.ts (uso) e sculpt.ts (como se esculpe). */
import type { Tier } from '../../core/quality';
import { crab, kingCrab } from './crab';
import { monkey } from './monkey';
import { deer, rabbit, wolf } from './quad';
import type { Creature } from './rig';
import { megalodon, octopus, shark, tentacle } from './sea';

export { Creature, sculptInfo, sculptMs, warm, type Act } from './rig';
export { Crab } from './crab';
export { Monkey } from './monkey';
export { Quad } from './quad';
export { Puppet, SHARK_LEN, SHARK_Z0, sharkGirth } from './sea';
export { megalodon, octopus, shark, tentacle };
export { SPECIES } from './species';
export { crab, deer, kingCrab, monkey, rabbit, wolf };
/** todos, pelo nome (vitrine e testes) */
export const MAKERS: Record<string, (t: Tier) => Creature> = { lobo: wolf, cervo: deer, coelho: rabbit, caranguejo: crab, rei: kingCrab, macaco: (t) => monkey(t), tubarao: (t) => shark(t), tigre: (t) => shark(t, true), mega: megalodon, polvo: octopus, tentaculo: tentacle };
