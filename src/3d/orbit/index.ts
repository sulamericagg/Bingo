/* Câmera comum de 3ª pessoa: ver docs/CAMERA.md */
export * from './core';
export { OrbitTouch, type OrbitTouchOptions } from './touch';
/** objeto que não puxa a câmera (copa, poste): some em pontilhado quando fica colado nela */
export { nearFade } from '../gfx/fade';
export { addObject, addTrees, localBox } from './mesh';
export { veil, veilAll } from './veil';
