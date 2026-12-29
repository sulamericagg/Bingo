/* ============================================================
 *  GENTE — ELENCO PARA O JOGO: veste o elenco de quem hospeda (Cast de src/games/ouro/host.ts) com as pessoas realistas.
 *    useHost({ ...host, cast: realCast(host.cast) })
 *  Troca só o que já existe pronto: escolha do jogador, motoristas, nomes e corpos. O resto continua sendo o de `base`.
 * ============================================================ */
import type * as THREE from 'three';
import { DRIVERS, driverById, driverOf } from './cast';
import { Actor } from './motion';
import { makePerson } from './person';
import { portrait } from './portrait';

/** igual ao Body de host.ts: origem no chão, frente para +z, em metros */
export interface Walker {
  root: THREE.Object3D;
  act(a: 'parado' | 'andar' | 'digitar' | 'sentar' | 'falar'): void;
  tick(dt: number): void;
  dispose(): void;
}
interface Base {
  me(size: number): HTMLElement;
}
const KEY = 'ouro.motorista';
const read = (): string | null => {
  try { return localStorage.getItem(KEY); } catch { return null; }
};
let mine: string | null | undefined;
/** código do personagem do jogador; nulo = ainda não escolheu */
export const myDriver = (): string | null => (mine === undefined ? (mine = driverById(read() ?? '')?.id ?? null) : mine);
export function pickDriver(id: string | null): void {
  mine = id;
  try { if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY); } catch { /* sem armazenamento: vale até fechar */ }
}

/** retrato quadrado de `size` px */
export function face(id: string, size: number): HTMLElement {
  const i = document.createElement('img');
  i.width = i.height = size;
  i.decoding = 'async';
  i.alt = driverById(id)?.name ?? '';
  i.style.cssText = `width:${size}px;height:${size}px;object-fit:cover;object-position:50% 18%;display:block`;
  portrait(id).then((u) => { i.src = u; }).catch(() => 0);
  return i;
}
/** corpo para o escritório; nulo se o personagem não existe */
export async function walker(n: number): Promise<Walker | null> {
  const d = driverOf(n);
  if (!d) return null;
  const p = await makePerson(d.look, { size: 512 });
  const a = new Actor(p, n + 1);
  return { root: p.root, act: (k) => a.play(k, { seat: 0.47, desk: 0.75 }), tick: (dt) => a.update(dt), dispose: () => p.dispose() };
}
export function realCast<T extends Base>(base: T) {
  return {
    ...base,
    people: DRIVERS.length,
    mine: (): number => driverById(myDriver() ?? '')?.n ?? -1,
    pick: (n: number): void => pickDriver(driverOf(n)?.id ?? null),
    me: (size: number): HTMLElement => { const m = myDriver(); return m ? face(m, size) : base.me(size); },
    driver: (n: number, size: number): HTMLElement => face((driverOf(n) ?? DRIVERS[0]).id, size),
    name: (n: number): string => driverOf(n)?.name ?? '',
    body: (who: number | 'secretaria' | 'mecanico' | 'contador'): Promise<Walker | null> => (typeof who === 'number' ? walker(who) : Promise.resolve(null)),
  };
}
