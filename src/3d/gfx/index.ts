/* GFX — módulo gráfico compartilhado dos jogos 3D. Guia: docs/GFX.md */
export * from './quality';
export * from './noise';
export { Atmosphere, sunDirection, moonDirection } from './atmosphere';
export * from './sky';
export * from './clouds';
export * from './pbr';
export * from './particles';
export * from './post';
export * from './procgeo';
export * from './water';
export * from './env';
export * from './fade';
export * from './fire';
export * from './underwater';
export * from './wet';
export * from './shallow';
export * from './surface';
export * from './glass';
// mapas antigos (casa/cozinha) continuam valendo e podem ser misturados com os novos
export { woodTex, stoneTex, tileTex, brushedTex, barkTex, fabricTex, roomEnv } from '../common/pbr';

import { disposeNoise } from './noise';
import { disposeParticleAtlas } from './particles';
import { disposePbr } from './pbr';
import { disposeWater } from './water';
/**
 * Solta os caches compartilhados (texturas PBR, ruídos, atlas de partículas, normais da água).
 * Chame ao fechar o jogo, DEPOIS de `env.dispose()` e de soltar os materiais. Quem abrir depois refaz o que usar.
 */
export function disposeGfxCaches(): void {
  disposePbr();
  disposeNoise();
  disposeParticleAtlas();
  disposeWater();
}
export * from './mud';
export * from './surf';
