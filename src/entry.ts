/**
 * Entrada do app: primeiro a conta (quem é o jogador, saves da nuvem se faltarem), depois o jogo.
 * Os módulos do jogo leem o save ao serem importados, por isso o main só é importado no fim.
 */
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import './ui/styles.css';
import { bootAccount } from './account/boot';

void bootAccount()
  .catch((e) => console.error('[conta]', e))
  .then(() => import('./main'));
