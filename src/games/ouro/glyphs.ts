/* Desenhos do painel de dirigir: traço branco simples (24×24), feitos para este jogo. */
const w = (d: string, extra = '') => `<svg class="ot-g" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}${extra}</svg>`;
const f = (d: string) => `<path d="${d}" fill="currentColor" stroke="none"/>`;
const dot = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;
export const G = {
  pause: w(f('M7 5h3.600v14H7zM13.400 5H17v14h-3.600z')),
  photo: w('<path d="M3 8.500h4L8.800 6h6.400L17 8.500h4V19H3z"/><circle cx="12" cy="13.400" r="3.300"/>'),
  view: w('<rect x="2.500" y="7" width="12.500" height="10" rx="2.200"/><path d="M15 11l6-3v8l-6-3z"/>'),
  driver: w('<circle cx="12" cy="8" r="3.800"/><path d="M4.500 20c.6-4.300 3.400-6.200 7.500-6.200s6.900 1.900 7.500 6.200z"/>'),
  cargo: w('<path d="M3.500 8.200L12 4l8.500 4.200v8L12 20.400l-8.500-4.200zM3.500 8.200L12 12.400l8.500-4.200M12 12.400v8"/>'),
  mirror: w('<path d="M8 3.500h7.500c1.400 0 2 .8 2 2.200l-1.200 9.500c-.2 1.300-1 2-2.300 2H9.500c-1.300 0-2-.7-2-2L6.500 5.700c0-1.400.300-2.200 1.500-2.200z"/><path d="M11 17.200V20.500M10 7l-.2 4"/>'),
  hand: w('<circle cx="12" cy="12" r="6.200"/><path d="M4.200 6.500a9.600 9.600 0 0 0 0 11M19.800 6.500a9.600 9.600 0 0 1 0 11M12 8.800v3.700"/>', dot(12, 15.3, 1.1)),
  cruise: w('<path d="M4.600 17.500a9 9 0 1 1 14.800 0M12 14l4-5"/><path d="M4.500 13h1.800M12 5.300v1.800M17.700 13h1.800"/>', dot(12, 14.2, 1.5)),
  ret: w('<circle cx="11.500" cy="5.500" r="2.300"/><path d="M10.700 7.800L7.300 18.500M3 20.500h9M15.500 13l2.500 2.500 2.500-2.500M18 15.500V8"/>'),
  left: w(f('M10.500 5v4H20v6h-9.500v4L3 12z')),
  right: w(f('M13.500 5v4H4v6h9.500v4L21 12z')),
  wiper: w('<path d="M3 10.500C5.500 7 8.500 5.500 12 5.500S18.500 7 21 10.500l-3.200 3C16 11.300 14.200 10.400 12 10.400s-4 .9-5.800 3.100zM12 18.500L8.700 8"/>', dot(12, 18.7, 1.5)),
  lamp: w('<path d="M12.500 5.500h1c4.500 0 7.500 2.600 7.500 6.500s-3 6.500-7.500 6.500h-1c1.400-4.300 1.400-8.700 0-13zM9 7.500H3.500M9.700 10.500H4M9.700 13.500H4M9 16.500H3.500"/>'),
  hazard: w('<path d="M12 4L21.500 20h-19zM12 10l4 6.800H8z"/>'),
  music: w('<path d="M9 17.500V5.500l10-2v12"/>', dot(6.7, 17.5, 2.5) + dot(16.7, 15.5, 2.5)),
  air: w('<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M12 6.500L9.700 4.300M12 6.500l2.300-2.200M12 17.500l-2.300 2.200M12 17.500l2.300 2.200"/>'),
  horn: w('<path d="M4 9.500v5h3l7.500 4.500V5L7 9.500zM17.500 9a4.300 4.300 0 0 1 0 6M20 6.500a8 8 0 0 1 0 11"/>'),
  fuel: w('<path d="M5 20V5.500C5 4.700 5.700 4 6.500 4h6c.8 0 1.500.7 1.500 1.500V20M3.500 20h12M7.300 7h4.400v4H7.300zM14 11h1.500c1 0 1.500.6 1.500 1.500V16a1.700 1.700 0 0 0 3.400 0V9l-3-3"/>'),
  hook: w('<path d="M2.500 6h7v9h-7zM14.500 6h7v9h-7zM9.500 12h5"/>', dot(6, 17.7, 1.9) + dot(18, 17.7, 1.9)),
  radar: w(f('M4 5h9.500a1.200 1.200 0 0 1 1.200 1.200v4.600A1.200 1.200 0 0 1 13.500 12H4a1.200 1.200 0 0 1-1.200-1.200V6.200A1.200 1.200 0 0 1 4 5zM15.800 7.600L21 5v7l-5.200-2.600zM7.800 12h2v9h-2z')),
  key: w('<circle cx="7.500" cy="12" r="4"/><path d="M11.500 12H21v3.500M17 12v2.800"/>'),
  window: w('<path d="M4 19V11l6-6.500h10V19zM4 11.500h16M12 14v4M10.300 16.500l1.700 1.700 1.700-1.700"/>'),
  more: w('<path d="M6 14.500l6-5.500 6 5.500"/>'),
} as const;
export type Glyph = keyof typeof G;
