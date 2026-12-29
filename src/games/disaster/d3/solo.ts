/** DESASTRES 3 — o que aparece quando o chão de cada mapa é furado (camadas, terra jogada e placas soltas). */
import type { Solo } from '../../../3d/break/hole';

const TERRA: Solo = { cam: [0x4c5a2c, 0x5a4030, 0x6e4c32, 0x5d4433, 0x4b4640], terra: 0x6a4a32, placa: 0x5c6c34 };
const AREIA: Solo = { cam: [0xd9b87c, 0xcfa868, 0xbd9358, 0xa07a4a, 0x7c6040], terra: 0xd3b078, placa: 0xc4a066 };
const NEVE: Solo = { cam: [0xeef3f8, 0xdde7ef, 0xb4c6d4, 0x8a8078, 0x5a5048], terra: 0xe4ecf2, placa: 0xd8e4ee };
const BRITA: Solo = { cam: [0x9a9488, 0x8a8478, 0x7a6650, 0x6a5644, 0x4b4640], terra: 0x857c6c, placa: 0x8c877c };
const DOCE: Solo = { cam: [0xffb4dc, 0xf08ab8, 0xa85a3c, 0x8a4630, 0x6a3424], terra: 0xa85a3c, placa: 0xe89ac4 };
const METAL: Solo = { cam: [0x5a6488, 0x3c4460, 0x2c3248, 0x242a3c, 0x1c2030], terra: 0x3c4460, placa: 0x5a6488 };

export function soloOf(b: { top: string; paths: string; ring: string }): Solo {
  if (b.ring === 'candy') return DOCE;
  if (b.paths === 'metal') return METAL;
  if (b.top === 'sand') return AREIA;
  if (b.top === 'snow') return NEVE;
  if (b.top === 'gravel') return BRITA;
  return TERRA;
}
