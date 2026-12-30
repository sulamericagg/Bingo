/* GENTE — FOTO DE PERFIL dos motoristas: um desenho só com os 50 rostos (retratos/elenco.webp), sem abrir 3D. */
import { DRIVERS } from './cast';
import atlas from './retratos/elenco.webp';

export const COLS = 10;
export const LADO = 208;
/** retrato quadrado de `size` px do motorista `n` */
export function rosto(n: number, size: number): HTMLElement {
  const i = ((n % DRIVERS.length) + DRIVERS.length) % DRIVERS.length, e = document.createElement('span');
  e.setAttribute('role', 'img');
  e.setAttribute('aria-label', DRIVERS[i].name);
  // em porcentagem: a foto acompanha o tamanho que o estilo der
  const L = Math.ceil(DRIVERS.length / COLS);
  e.style.cssText = `display:block;width:${size}px;height:${size}px;background:#1d2631 url("${atlas}") ${((i % COLS) / (COLS - 1)) * 100}% ${(Math.floor(i / COLS) / (L - 1)) * 100}%/${COLS * 100}% ${L * 100}%`;
  return e;
}
/** como a foto viaja pela rede: 'm0' a 'm49' */
export const skinDe = (n: number): string => `m${n}`;
export const daSkin = (s: string): number => (/^m\d{1,3}$/.test(s) && Number(s.slice(1)) < DRIVERS.length ? Number(s.slice(1)) : -1);
