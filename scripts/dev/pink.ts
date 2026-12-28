/* Bloop Pink / Mercadinho direto, sem o hub (dev). Use ?debug&pktier=0..3 — __pinkGame / __pink.
 * Prints e medições: scripts/dev/pink-loja.mjs */
import '../../src/ui/styles.css';
import '../../src/hub/hub.css';
import { registerPink } from '../../src/games/pink/register';
import { launch } from '../../src/games/pink/game';

registerPink();
const m = /[?&]modo=(\w+)/.exec(location.search)?.[1];
void launch(document.getElementById('app')!, () => {}, m as never);
