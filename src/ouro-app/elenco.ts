/* QUEM APARECE — os 50 motoristas de src/3d/people no lugar das carinhas desenhadas: foto de perfil (um desenho só, sem 3D),
 * grade de escolha, nome e a pessoa grande. O número escolhido continua em bw-ouro-eu, como sempre. */
import { DRIVERS, driverOf, escada } from '../3d/people/cast';
import { daSkin, rosto, skinDe } from '../3d/people/rostos';
import { editor, fotoDe, minhaFoto, sufixo } from './foto';
import { host, useHost } from '../games/ouro/host';

const base = host().cast;
const eu = (): number => {
  const n = base.mine();
  return Number.isInteger(n) && n >= 0 ? n % DRIVERS.length : -1;
};
const hash = (s: string): number => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % DRIVERS.length;
/** gente do escritório: a primeira da lista que não seja o jogador */
const CASA = { secretaria: [3, 41], contador: [21, 10], mecanico: [18, 2] };
useHost({
  cast: {
    ...base,
    people: DRIVERS.length,
    mine: eu,
    me: (z) => minhaFoto(Math.max(0, eu()), z),
    editaFoto: (el) => editor(el, Math.max(0, eu())),
    player: (s, z) => fotoDe(s, z) ?? rosto(daSkin(s) >= 0 ? daSkin(s) : hash(s), z),
    driver: (n, z) => rosto(n, z),
    staff: (r, z) => rosto(CASA[r].find((n) => n !== eu())!, z),
    name: (n) => driverOf(n)?.name ?? '',
    grade: { lista: (sexo) => escada(sexo).map((d) => d.n), sexo: (n) => driverOf(n)?.sex ?? 'm' },
    palco: async (el, leve, pronto) => (await import('../3d/people/palco')).abrePalco(el, leve, pronto),
  },
});
/** a foto que os outros veem na rede: 'm0' a 'm49', com as escolhas da foto depois do traço */
export const minhaSkin = (): string => skinDe(Math.max(0, eu())) + sufixo();
