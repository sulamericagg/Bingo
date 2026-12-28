/* Ícones coloridos do COMEÇO DO ZERO e da abertura (legíveis em 20–96 px, sem texto nem emoji). */
import { H3I } from '../../../ui/hud3d/icons';

const K = '#3a2410';
const S = (body: string) => `<svg viewBox="0 0 24 24" stroke="${K}" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${body}</svg>`;

export const SI = {
  hammer: H3I.hammer,
  sell: S('<path d="M2 15h20l-3 5H5z" fill="#2f8fbf"/><path d="M11 4v11M11 5l7 8h-7z" fill="#f3efe6"/><circle cx="6" cy="9" r="3.2" fill="#ffcf2e"/><path d="M6 7.4v3.2" stroke="#9a6400"/>'),
  tent: S('<path d="M2 20L12 4l10 16z" fill="#d9893a"/><path d="M12 4v16M9 20l3-6 3 6z" fill="#3a2414"/>'),
  barrow: H3I.barrow,
  sluice: H3I.sluice,
  shed: S('<path d="M2 11l10-7 10 7v10H2z" fill="#c9852e"/><path d="M2 11l10-7 10 7" fill="none" stroke-width="2"/><rect x="7" y="13" width="10" height="8" fill="#5a3a20"/><path d="M8 19l1.5-3h5L16 19z" fill="#ffcf2e"/>'),
  plant: H3I.plant,
  garage: S('<path d="M2 10l10-6 10 6v11H2z" fill="#b5462e"/><rect x="5" y="12" width="14" height="9" fill="#e8e0d0"/><path d="M5 14h14M5 16.5h14M5 19h14" stroke-width="1"/>'),
  house: S('<path d="M3 11l9-7 9 7v10H3z" fill="#f3efe6"/><path d="M2 11.5l10-8 10 8" fill="none" stroke="#b5462e" stroke-width="2.4"/><rect x="10" y="14" width="4" height="7" fill="#7a5232"/><rect x="5.5" y="13" width="3" height="3" fill="#8fd2ff"/><rect x="15.5" y="13" width="3" height="3" fill="#8fd2ff"/>'),
  pickup: H3I.pickup,
  excavator: H3I.excavator,
  portal: S('<path d="M3 21V10a9 7 0 0 1 18 0v11z" fill="#8b7a68"/><path d="M7 21v-9a5 4 0 0 1 10 0v9z" fill="#1a120c"/><path d="M8 21l2-5M16 21l-2-5" stroke="#bfc6cf"/>'),
  pan: H3I.pan,
  shovel: H3I.shovel,
  bag: H3I.bag,
  letter: S('<path d="M3 6h18v13H3z" fill="#f4e6b8"/><path d="M3 6l9 7 9-7" fill="none"/><circle cx="17" cy="16" r="2.4" fill="#d23a2a"/>'),
  map: S('<path d="M2 5l6-2 8 2 6-2v16l-6 2-8-2-6 2z" fill="#f4e6b8"/><path d="M4 13c3-2 6 2 9 0s4-3 6-2" stroke="#d23a2a" stroke-dasharray="1.5 1.5" fill="none"/><path d="M17 8l2 2M19 8l-2 2" stroke="#d23a2a" stroke-width="1.8"/>'),
  film: H3I.film,
  skip: H3I.skip,
  lock: H3I.lock,
  check: S('<circle cx="12" cy="12" r="10" fill="#3fbf5a"/><path d="M7 12.5l3.5 3.5 6.5-7" stroke="#fff" stroke-width="2.6" fill="none"/>'),
  gold: H3I.gold,
  nugget: S('<path d="M5 14l3-6 6-2 5 4-1 6-7 3z" fill="#ffcf2e"/><path d="M9 10l3 1 2-2" fill="none" stroke="#c88a00"/>'),
  sun: S('<circle cx="12" cy="14" r="5" fill="#ffb84a"/><path d="M2 20h20" stroke-width="2"/><path d="M12 4v3M4.5 8l2 2M19.5 8l-2 2M2 14h3M19 14h3" stroke="#f0a21a" stroke-width="1.8"/>'),
  mountain: S('<path d="M1 20l7-12 4 6 3-4 8 10z" fill="#c4632e"/><path d="M8 8l2 3-2-1-2 1z" fill="#fff"/>'),
  grandpa: S('<circle cx="12" cy="10" r="7" fill="#ffd34a"/><path d="M5 9h14l-2-5H7z" fill="#c87a2a"/><path d="M8 14c2 2 6 2 8 0" fill="#f3efe6"/><circle cx="9.5" cy="10.5" r="1" fill="#222"/><circle cx="14.5" cy="10.5" r="1" fill="#222"/><path d="M7 21c1-3 3-4 5-4s4 1 5 4" fill="#3a6a8a"/>'),
  canoe: S('<path d="M2 13h20c-2 4-5 6-10 6S4 17 2 13z" fill="#8a5a32"/><path d="M16 3l-4 13" stroke-width="1.8"/><path d="M11 15l-1 3 2.6-.6z" fill="#b8875a"/><path d="M1 21c3-1.5 6-1.5 11 0s8 1.5 11 0" fill="none" stroke="#5ab8ff" stroke-width="1.6"/>'),
  light: S('<path d="M12 2a6 6 0 0 1 4 10.5V16H8v-3.5A6 6 0 0 1 12 2z" fill="#ffe680"/><rect x="8.5" y="16" width="7" height="3" fill="#8b9096"/><path d="M10 21h4" stroke-width="1.8"/>'),
  heart: S('<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z" fill="#ff5a7a"/>'),
  star: H3I.star,
  coin: H3I.coin,
};
export type SIcon = keyof typeof SI;
