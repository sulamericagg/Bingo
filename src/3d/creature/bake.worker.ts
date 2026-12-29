/* esculpe os bichos fora da linha do jogo (ver bake.ts) */
import { bakeNow, pack, type BakeAns, type BakeMsg } from './bake';
import { moldAll } from './plan';
import { SPECIES } from './species';

const me = self as unknown as { onmessage: ((e: MessageEvent<BakeMsg>) => void) | null; postMessage(m: BakeAns, t: Transferable[]): void };
me.onmessage = (e) => {
  const { key, id, o, mold } = e.data;
  const b = mold ? { geo: moldAll(mold), fur: null } : bakeNow(SPECIES[id].sculpt(), o);
  const t: Transferable[] = [];
  const geo = b.geo.map((g) => pack(g, t));
  me.postMessage({ key, geo, fur: b.fur && pack(b.fur, t) }, t);
};
