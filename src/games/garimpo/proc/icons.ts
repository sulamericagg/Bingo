/* Beneficiamento: nomes usados pelas telas → ícones do kit (src/ui/hud3d). */
import { H3I } from '../../../ui/hud3d/icons';

export const PIC = {
  pan: H3I.pan,
  sieve: H3I.sieve,
  sluice: H3I.sluice,
  trommel: H3I.trommel,
  shaker: H3I.shaker,
  grizzly: H3I.grizzly,
  goldroom: H3I.scales,
  tailings: H3I.tailings,
  hand: H3I.glove,
  auto: H3I.gear,
  barrel: H3I.barrel,
  vial: H3I.vial,
  tilt: H3I.tilt,
  skip: H3I.skip,
  ok: H3I.check,
  close: H3I.close,
  slopeUp: H3I.slopeUp,
  slopeDn: H3I.slopeDown,
  clean: H3I.matClean,
  toPlant: H3I.plant,
  place: H3I.down,
  slow: H3I.slow,
  star: H3I.star,
  flame: H3I.fire,
};
export type PicKey = keyof typeof PIC;
