/* VÔLEI BLOOP — ícones próprios (SVG 48×48, contorno roxo escuro). */
const K = '#2a1650';
const sw = `stroke="${K}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
const ball = (x: number, y: number, r: number) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffd34a" ${sw}/><path d="M${x - r * 0.9} ${y - r * 0.2}q${r * 0.9} ${-r * 0.6} ${r * 1.7} ${r * 0.5}M${x - r * 0.3} ${y + r * 0.9}q${-r * 0.2} ${-r} ${r * 0.5} ${-r * 1.7}" fill="none" stroke="${K}" stroke-width="2"/>`;
const L = (d: string, w = 5) => `<path d="${d}" fill="none" stroke="${K}" stroke-width="${w + 4}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const head = (x: number, y: number, r = 6) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" ${sw}/>`;
const P: Record<string, string> = {
  pause: `<rect x="12" y="10" width="8" height="28" rx="3" fill="#fff" ${sw}/><rect x="28" y="10" width="8" height="28" rx="3" fill="#fff" ${sw}/>`,
  cam: `<rect x="5" y="14" width="27" height="22" rx="6" fill="#fff" ${sw}/><path d="M32 22l10-6v18l-10-6z" fill="#8fdcff" ${sw}/><circle cx="18" cy="25" r="6" fill="#8fdcff" ${sw}/>`,
  // manchete: braços juntos à frente e a bola em cima
  bump: `${ball(34, 13, 8)}${head(12, 13)}${L('M12 21v11l-4 9M12 32l7 9M13 23l12 5 9-1')}`,
  set: `${ball(26, 9, 7)}${head(22, 24, 5.5)}${L('M22 31v7l-5 6M22 38l5 6M16 30l-2-9 5-5M28 30l5-8-2-6', 4)}`,
  spike: `${ball(38, 14, 7)}${head(18, 15)}${L('M17 23l-2 9-8 5M15 32l7 6M18 24l8-4 5-9M16 24L8 20', 4.5)}<path d="M33 24l-4 6M39 25l-1 7" stroke="#ff6a3a" stroke-width="3.4" stroke-linecap="round"/>`,
  block: `<path d="M4 30h40" stroke="${K}" stroke-width="4"/><path d="M4 36h40M10 30v12M20 30v12M30 30v12M40 30v12" stroke="${K}" stroke-width="2"/>${L('M16 30V12M32 30V12', 6)}<path d="M11 12c0-5 2-7 5-7s5 2 5 7zM27 12c0-5 2-7 5-7s5 2 5 7z" fill="#fff" ${sw}/>`,
  dive: `${ball(41, 33, 6)}${head(27, 24, 5.5)}${L('M21 27L10 24 4 19M11 25l-6 7M28 31l8 5', 4.5)}<path d="M4 42h40" stroke="${K}" stroke-width="3" stroke-linecap="round"/>`,
  jump: `${head(24, 11)}${L('M24 19v10l-6 7M24 29l7 5M24 21l-9-6M24 21l9-6', 4.5)}<path d="M13 44h22" stroke="${K}" stroke-width="3.4" stroke-linecap="round"/>`,
  under: `${ball(34, 32, 7)}${head(17, 11)}${L('M17 19v13l-5 10M17 32l7 10M17 21l8 8 6 6', 4.5)}`,
  over: `${ball(32, 9, 7)}${head(16, 14)}${L('M16 22v11l-5 9M16 33l6 9M16 24l8-3 4-8', 4.5)}`,
  jserve: `${ball(36, 9, 6.5)}${head(18, 13, 5.5)}${L('M17 20l-1 9-8 4M16 29l7 4M17 21l9-3 5-6', 4.5)}<path d="M10 43h22M18 38v-3M26 40v-3" stroke="#ff8a2a" stroke-width="3.4" stroke-linecap="round"/>`,
  ball: ball(24, 24, 17),
  trophy: `<path d="M14 7h20v11a10 10 0 0 1-20 0z" fill="#ffd34a" ${sw}/><path d="M14 11H6c0 8 4 11 9 11M34 11h8c0 8-4 11-9 11" fill="none" ${sw}/><path d="M24 28v7M15 41h18l-3-6H18z" fill="#e8a817" ${sw}/>`,
  medal: `<path d="M15 5l9 13 9-13" fill="#ff5a7a" ${sw}/><circle cx="24" cy="30" r="12" fill="#ffd34a" ${sw}/><path d="M24 23l2 4.4 4.6.5-3.4 3.2.9 4.6-4.1-2.3-4.1 2.3.9-4.6-3.4-3.2 4.6-.5z" fill="#fff"/>`,
  shirt: `<path d="M16 8l-11 7 5 9 5-3v19h18V21l5 3 5-9-11-7c-2 5-14 5-16 0z" fill="#ff5a7a" ${sw}/><path d="M22 20h6l-4 12" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`,
  star: `<path d="M24 6l5.3 11 12 1.6-8.8 8.3 2.2 11.9L24 33.1l-10.7 5.7 2.2-11.9-8.8-8.3 12-1.6z" fill="#ffd34a" ${sw}/>`,
  check: `<path d="M10 25l9 9 19-20" fill="none" stroke="${K}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 25l9 9 19-20" fill="none" stroke="#fff" stroke-width="5.4" stroke-linecap="round" stroke-linejoin="round"/>`,
  close: `<path d="M13 13l22 22M35 13L13 35" stroke="${K}" stroke-width="10" stroke-linecap="round"/><path d="M13 13l22 22M35 13L13 35" stroke="#fff" stroke-width="5.4" stroke-linecap="round"/>`,
  replay: `<path d="M37 24a13 13 0 1 1-4-9" fill="none" stroke="${K}" stroke-width="8" stroke-linecap="round"/><path d="M37 24a13 13 0 1 1-4-9" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M36 6v11H25z" fill="#fff" ${sw}/><path d="M20 18v12l10-6z" fill="#fff" ${sw}/>`,
  table: `<rect x="7" y="8" width="34" height="32" rx="4" fill="#fff" ${sw}/><path d="M7 18h34M7 28h34M20 8v32" stroke="${K}" stroke-width="2.4"/><rect x="8.5" y="9.5" width="31" height="7" fill="#5ac8f0"/>`,
  house: `<path d="M6 23L24 8l18 15v18H6z" fill="#ffd9a0" ${sw}/><path d="M3 24L24 6l21 18" fill="none" stroke="#e8483e" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><rect x="19" y="27" width="10" height="14" fill="#8a5a3a" ${sw}/>`,
  whistle: `<path d="M6 18h24v6a11 11 0 1 1-18-2H6z" fill="#ff8a2a" ${sw}/><circle cx="21" cy="28" r="4.5" fill="#fff" ${sw}/><path d="M36 10l5-4M38 17h6M34 5l1-3" stroke="${K}" stroke-width="3" stroke-linecap="round"/>`,
  people: `<circle cx="17" cy="16" r="6.5" fill="#8fdcff" ${sw}/><circle cx="32" cy="18" r="5.5" fill="#ffd34a" ${sw}/><path d="M5 39c0-9 5-13 12-13s12 4 12 13zM28 39c0-6-1-8-2-10 9-4 16 1 17 10z" fill="#ff8ac0" ${sw}/>`,
  target: `<circle cx="24" cy="24" r="18" fill="#fff" ${sw}/><circle cx="24" cy="24" r="11.5" fill="#ff5a5a" ${sw}/><circle cx="24" cy="24" r="4.6" fill="#ffd34a" ${sw}/>`,
  lock: `<path d="M15 22v-6a9 9 0 0 1 18 0v6" fill="none" ${sw}/><rect x="10" y="21" width="28" height="20" rx="5" fill="#ffd34a" ${sw}/><circle cx="24" cy="31" r="3.4" fill="${K}"/>`,
  speed: `<path d="M8 32l9-10h12l9 6v7H8z" fill="#5ac8f0" ${sw}/><path d="M8 35h32" stroke="${K}" stroke-width="5" stroke-linecap="round"/><path d="M4 17h11M8 11h12" stroke="#ff8a2a" stroke-width="3.6" stroke-linecap="round"/>`,
  power: `<path d="M27 4L11 27h11l-3 17 18-25H25z" fill="#ffd34a" ${sw}/>`,
  map: `<path d="M6 12l12-5 12 5 12-5v29l-12 5-12-5-12 5z" fill="#a8e07a" ${sw}/><path d="M18 7v29M30 12v29" stroke="${K}" stroke-width="2.4"/><circle cx="30" cy="20" r="4" fill="#ff5a5a" ${sw}/>`,
  door: `<rect x="11" y="6" width="26" height="36" rx="3" fill="#c8843a" ${sw}/><circle cx="31" cy="25" r="2.6" fill="#ffd34a" ${sw}/><rect x="16" y="11" width="16" height="10" rx="2" fill="#8fdcff" ${sw}/>`,
  film: `<rect x="6" y="11" width="36" height="26" rx="4" fill="#5a4ae0" ${sw}/><path d="M20 18v12l11-6z" fill="#fff" ${sw}/>`,
  robot: `<rect x="10" y="15" width="28" height="22" rx="6" fill="#8fdcff" ${sw}/><circle cx="19" cy="25" r="3.4" fill="${K}"/><circle cx="29" cy="25" r="3.4" fill="${K}"/><path d="M19 32h10M24 15V8" ${sw}/><circle cx="24" cy="7" r="3" fill="#ff5a7a" ${sw}/>`,
  up: `<circle cx="24" cy="24" r="17" fill="#3ac48a" ${sw}/><path d="M24 34V15M15 23l9-9 9 9" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`,
};
export const ic = (n: string, s = 28): string => `<svg viewBox="0 0 48 48" width="${s}" height="${s}" aria-hidden="true">${P[n] ?? P.ball}</svg>`;
