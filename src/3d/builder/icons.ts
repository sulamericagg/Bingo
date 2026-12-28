/** Ícones do modo de montar (mesma mão do HUD3D: luz de cima à esquerda, contorno grosso, corpo em degradê) */
const g = (n: string) => `url(#h3-${n})`;
const K = '#24150c';
const S = (b: string) => `<svg class="h3-ic" viewBox="0 0 64 64" fill="none" stroke="${K}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${b}</svg>`;
/** traço gordo com contorno e brilho */
const pipe = (d: string, c: string, w = 9) => `<path d="${d}" stroke-width="${w + 5}"/><path d="${d}" stroke="${c}" stroke-width="${w}"/><path d="${d}" stroke="#fff" stroke-width="${w * 0.22}" opacity=".55" transform="translate(-1.200 -1.600)"/>`;

export const MI = {
  undo: S(`${pipe('M20 24h20c9 0 15 6 15 14s-6 14-15 14H24', '#ffc928')}<path d="M24 8L6 24l18 16z" fill="${g('gold')}"/>`),
  turn: S(`${pipe('M50 40A20 20 0 1 1 46 18', '#3b93ea')}<path d="M38 26l18 3 1-19z" fill="${g('blue')}"/>`),
  tilt: S(`<path d="M10 40l18-9 18 9-18 10z" fill="${g('wood')}"/><path d="M10 40v10l18 9V50zM46 40v10l-18 9V50z" fill="${g('wood')}"/>${pipe('M22 20c6-10 20-12 29-2 4 5 5 10 4 16', '#46b83c', 6)}<path d="M46 32l8 12 8-13z" fill="${g('green')}"/>`),
  mirror: S(`<path d="M32 4v56" stroke-width="7"/><path d="M32 4v56" stroke="#ffc928" stroke-width="3" stroke-dasharray="5 6"/><path d="M25 14v36L5 50z" fill="${g('blue')}"/><path d="M39 14v36l20 0z" fill="${g('green')}"/>`),
  wrench: S(`<path d="M44 6c-8-1-15 5-14 14L9 41c-4 4-4 9-1 12s8 3 12-1l21-21c9 1 15-6 14-14l-9 8-8-2-2-8z" fill="${g('steel')}"/><circle cx="14" cy="47" r="3" fill="${K}"/>`),
  brush: S(`<path d="M55 6c4 3 3 7 0 11L37 38l-9-8L46 9c3-4 6-5 9-3z" fill="${g('wood')}"/><path d="M28 30l9 8-4 5-10-9z" fill="${g('steel')}"/><path d="M23 34l10 9c1 9-8 15-26 14 6-4 5-8 6-13 1-6 5-9 10-10z" fill="${g('pink')}"/>`),
  wire: S(`${pipe('M12 50C12 26 30 46 32 30S46 12 52 16', '#ff5a3c', 6)}<circle cx="12" cy="50" r="8.500" fill="${g('red')}"/><circle cx="52" cy="15" r="8.500" fill="${g('gold')}"/>`),
  dial: S(`<circle cx="32" cy="32" r="22" fill="${g('iron')}"/><circle cx="32" cy="32" r="13" fill="${g('steel')}"/><path d="M32 32L43 19" stroke="#ff5a3c" stroke-width="5"/><path d="M32 4v6M32 54v6M4 32h6M54 32h6" stroke="#ffc928" stroke-width="5"/>`),
  book: S(`<path d="M8 12c9-3 17-2 24 3v42c-7-5-15-6-24-3z" fill="${g('white')}"/><path d="M56 12c-9-3-17-2-24 3v42c7-5 15-6 24-3z" fill="${g('white')}"/><path d="M14 38h12l-2-6h-7zM38 24h13M38 32h13M38 40h9" stroke-width="2.400"/><circle cx="16.500" cy="40" r="2.600" fill="${K}"/><circle cx="24" cy="40" r="2.600" fill="${K}"/>`),
  hand: S(`<path d="M22 34V14c0-6 8-6 8 0v14-18c0-6 8-6 8 0v18-13c0-5 7-5 7 0v16-8c0-5 7-5 7 0v18c0 12-7 19-17 19-9 0-13-4-17-11L10 38c-3-5 3-9 7-5z" fill="#ffd3a6"/>`),
  wand: S(`<path d="M10 54L38 26" stroke-width="11"/><path d="M10 54L38 26" stroke="#7a4fe0" stroke-width="6"/><path d="M44 5l4 11 11 4-11 4-4 11-4-11-11-4 11-4z" fill="${g('gold')}"/><path d="M14 12l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="${g('gold')}" stroke-width="2"/>`),
  save: S(`<path d="M10 8h36l10 10v38H10z" fill="${g('blue')}"/><path d="M18 8h22v16H18z" fill="${g('white')}"/><path d="M18 56V36h28v20z" fill="${g('white')}"/><path d="M32 11v9" stroke-width="4"/>`),
  speed: S(`<path d="M6 44a26 26 0 0 1 52 0z" fill="${g('white')}"/><path d="M32 44L46 26" stroke="#e23c2c" stroke-width="5"/><circle cx="32" cy="44" r="5" fill="${g('iron')}"/><path d="M13 40l4 1M20 26l3 3M32 20v4" stroke-width="3"/>`),
  tip: S(`<path d="M32 6l27 48H5z" fill="${g('gold')}"/><g transform="rotate(-24 32 40)"><path d="M20 34h22l3 8H18z" fill="${g('red')}" stroke-width="2.200"/><circle cx="24" cy="45" r="4" fill="${K}"/><circle cx="39" cy="45" r="4" fill="${K}"/></g>`),
  weak: S(`<path d="M32 6l27 48H5z" fill="${g('gold')}"/><path d="M34 20l-9 16h7l-3 13 11-17h-7z" fill="${g('white')}" stroke-width="2.200"/>`),
} as const;
export type MIcon = keyof typeof MI;
