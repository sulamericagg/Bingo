/* ============================================================
 *  BLOOP PINK — ícones (SVG próprios, contorno escuro, cores fofas).
 *  Toda cor chapada vira um degradê (luz de cima, à esquerda), igual aos do kit src/ui/hud3d:
 *  quem desenha escreve só a cor do meio; o claro e o escuro são calculados em `ic()`.
 * ============================================================ */
import { theme, themed } from './brand';
const K = '#3a0d2a';
const sw = 'stroke="' + K + '" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';

const P: Record<string, string> = {
  pause: `<rect x="13" y="11" width="8" height="26" rx="3" fill="#fff" ${sw}/><rect x="27" y="11" width="8" height="26" rx="3" fill="#fff" ${sw}/>`,
  coin: `<circle cx="24" cy="24" r="17" fill="#ffd34a" ${sw}/><circle cx="24" cy="24" r="11" fill="none" stroke="#e8a817" stroke-width="3"/><path d="M24 17v14M20 20h6a3 3 0 0 1 0 6h-4a3 3 0 0 0 0 6h6" fill="none" stroke="#b07a10" stroke-width="2.6" stroke-linecap="round"/>`,
  sun: `<circle cx="24" cy="24" r="9" fill="#ffd34a" ${sw}/><g stroke="#ffb020" stroke-width="3.4" stroke-linecap="round"><path d="M24 6v5M24 37v5M6 24h5M37 24h5M11 11l3.5 3.5M33.5 33.5L37 37M37 11l-3.5 3.5M14.5 33.5L11 37"/></g>`,
  moon: `<path d="M30 8a16 16 0 1 0 10 26A13 13 0 0 1 30 8z" fill="#ffe680" ${sw}/>`,
  star: `<path d="M24 6l5.3 11 12 1.6-8.8 8.3 2.2 11.9L24 33.1l-10.7 5.7 2.2-11.9-8.8-8.3 12-1.6z" fill="#ffd34a" ${sw}/>`,
  tablet: `<rect x="8" y="7" width="32" height="34" rx="5" fill="#fff" ${sw}/><rect x="12" y="11" width="24" height="24" rx="2" fill="#ffc6de"/><path d="M15 17h12M15 22h18M15 27h8" stroke="#ff5fa2" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="38" r="1.6" fill="${K}"/>`,
  hand: `<path d="M17 25V12a3 3 0 0 1 6 0v10V9a3 3 0 0 1 6 0v13V12a3 3 0 0 1 6 0v15c0 9-5 14-12 14-5 0-8-3-10-7l-5-8a3 3 0 0 1 5-3z" fill="#ffd9c0" ${sw}/>`,
  mop: `<path d="M33 5L20 28" stroke="${K}" stroke-width="8.5" stroke-linecap="round"/><path d="M33 5L20 28" stroke="#c98a48" stroke-width="4.4" stroke-linecap="round"/><path d="M12 27h18l5 15c-9 3-19 3-28 0z" fill="#8fdcff" ${sw}/><path d="M14 33l-2 9M20 33l-1 10M26 33l1 10" stroke="#3a8ad8" stroke-width="2.4" stroke-linecap="round"/><circle cx="40" cy="30" r="3" fill="#fff" ${sw}/>`,
  box: `<path d="M8 17l16-8 16 8v17l-16 8-16-8z" fill="#d9a865" ${sw}/><path d="M8 17l16 8 16-8M24 25v17" fill="none" ${sw}/><path d="M16 13l16 8" stroke="#f3e2c0" stroke-width="4"/>`,
  boxOpen: `<path d="M8 21l16 8 16-8v15l-16 8-16-8z" fill="#d9a865" ${sw}/><path d="M8 21l-4-7 16-6 4 7M40 21l4-7-16-6-4 7" fill="#e8bd80" ${sw}/><circle cx="20" cy="18" r="4" fill="#ff8cc0" ${sw}/><rect x="25" y="12" width="6" height="10" rx="2" fill="#c3a6ff" ${sw}/>`,
  run: `<path d="M5 17h8M3 24h7M5 31h6" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M5 17h8M3 24h7M5 31h6" stroke="#8fdcff" stroke-width="3.4" stroke-linecap="round"/><path d="M17 10l8 3c1 5 4 9 10 11l6 2c3 1 4 4 4 8H15c-2-8-2-16 2-24z" fill="#ff5fa2" ${sw}/><path d="M14 33h31c1 5-1 7-4 7H18c-3 0-4-3-4-7z" fill="#ffffff" ${sw}/><path d="M24 19l5-3M27 24l5-3" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M18 27c4 1 7 0 10-2" fill="none" stroke="#ffd0e4" stroke-width="3" stroke-linecap="round"/>`,
  drop: `<path d="M19 4h10v11h7L24 28 12 15h7z" fill="#8fdcff" ${sw}/><path d="M9 31l15-5 15 5v8l-15 6-15-6z" fill="#d9a865" ${sw}/><path d="M9 31l15 5 15-5M24 36v9" fill="none" ${sw}/>`,
  check: `<path d="M10 25l9 9 19-20" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 25l9 9 19-20" fill="none" stroke="#2fa35a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`,
  close: `<path d="M13 13l22 22M35 13L13 35" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M13 13l22 22M35 13L13 35" stroke="#e8336f" stroke-width="4" stroke-linecap="round"/>`,
  rotate: `<path d="M38 25a14 14 0 1 1-5-11.5" fill="none" stroke="${K}" stroke-width="10" stroke-linecap="round"/><path d="M40.5 21.5L26.5 20.5L39.5 6.5z" fill="#6cc8ff" ${sw}/><path d="M38 25a14 14 0 1 1-5-11.5" fill="none" stroke="#6cc8ff" stroke-width="5" stroke-linecap="round"/>`,
  cart: `<path d="M4 8h6l6 23h21" fill="none" stroke="${K}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 8h6l6 23h21" fill="none" stroke="#e4e9f0" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 13h31l-5 15H16z" fill="#ff8cc0" ${sw}/><path d="M20 14l2 13M28 14v13M36 14l-2 13" stroke="#c2407c" stroke-width="2"/><circle cx="19" cy="39" r="4.5" fill="#5a5a66" ${sw}/><circle cx="34" cy="39" r="4.5" fill="#5a5a66" ${sw}/>`,
  sofa: `<rect x="7" y="20" width="34" height="14" rx="5" fill="#ff9ac4" ${sw}/><rect x="11" y="12" width="26" height="12" rx="5" fill="#ffc6de" ${sw}/><path d="M11 34v5M37 34v5" ${sw}/>`,
  right: `<path d="M6 19h20V8l17 16-17 16V29H6z" fill="#ffd34a" ${sw}/>`,
  paint: `<rect x="9" y="8" width="26" height="12" rx="4" fill="#ff8cc0" ${sw}/><path d="M35 14h4v9H24v6" fill="none" ${sw}/><rect x="20" y="29" width="8" height="12" rx="3" fill="#a8743a" ${sw}/>`,
  people: `<circle cx="17" cy="17" r="6" fill="#ffc6de" ${sw}/><circle cx="32" cy="19" r="5" fill="#c3a6ff" ${sw}/><path d="M6 38c0-8 5-12 11-12s11 4 11 12zM24 38c1-6 4-10 8-10s9 4 9 10z" fill="#ff8cc0" ${sw}/>`,
  tag: `<path d="M8 10h15l17 17-13 13L10 23z" fill="#ffd34a" ${sw}/><circle cx="16" cy="17" r="3" fill="#fff" ${sw}/>`,
  chart: `<path d="M8 40h32" ${sw}/><rect x="11" y="26" width="6" height="14" rx="1.5" fill="#8fdcff" ${sw}/><rect x="21" y="16" width="6" height="24" rx="1.5" fill="#ff8cc0" ${sw}/><rect x="31" y="9" width="6" height="31" rx="1.5" fill="#ffd34a" ${sw}/>`,
  album: `<rect x="9" y="7" width="30" height="34" rx="4" fill="#c3a6ff" ${sw}/><rect x="14" y="12" width="9" height="11" rx="2" fill="#fff"/><rect x="26" y="12" width="9" height="11" rx="2" fill="#fff"/><rect x="14" y="26" width="9" height="11" rx="2" fill="#fff"/><path d="M28 31l2 2 4-5" stroke="#2fa35a" stroke-width="3" fill="none"/>`,
  up: `<circle cx="24" cy="24" r="17" fill="#3ac48a" ${sw}/><path d="M24 34V15M15 23l9-9 9 9" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  truck: `<rect x="4" y="14" width="24" height="18" rx="2" fill="#ff8cc0" ${sw}/><path d="M28 19h8l6 7v6H28z" fill="#fff" ${sw}/><circle cx="13" cy="35" r="4" fill="#555" ${sw}/><circle cx="34" cy="35" r="4" fill="#555" ${sw}/>`,
  register: `<rect x="8" y="22" width="32" height="16" rx="3" fill="#ff8cc0" ${sw}/><rect x="13" y="9" width="22" height="13" rx="2" fill="#fff" ${sw}/><path d="M17 14h14M17 18h8" stroke="#ff5fa2" stroke-width="2.5"/><rect x="18" y="29" width="12" height="4" rx="1" fill="#fff"/>`,
  card: `<rect x="5" y="12" width="38" height="25" rx="4" fill="#6aa8ff" ${sw}/><rect x="5" y="17" width="38" height="6" fill="${K}"/><rect x="10" y="28" width="12" height="4" rx="1" fill="#fff"/>`,
  cash: `<rect x="5" y="12" width="38" height="24" rx="3" fill="#8fd16a" ${sw}/><circle cx="24" cy="24" r="6" fill="#d8f5c4" ${sw}/><circle cx="11" cy="18" r="2" fill="#5a9a3a"/><circle cx="37" cy="30" r="2" fill="#5a9a3a"/>`,
  perfume: `<rect x="12" y="18" width="24" height="23" rx="6" fill="#ffc6de" ${sw}/><rect x="19" y="8" width="10" height="10" rx="2" fill="#e8b86a" ${sw}/><circle cx="24" cy="30" r="4" fill="#ff5fa2"/>`,
  splash: `<path d="M16 16c0-4 3-6 8-6s8 2 8 6v22a3 3 0 0 1-3 3H19a3 3 0 0 1-3-3z" fill="#ffb3d1" ${sw}/><rect x="20" y="4" width="8" height="6" rx="2" fill="#fff" ${sw}/><path d="M33 8l5-2M33 12h6" stroke="#8fdcff" stroke-width="3" stroke-linecap="round"/>`,
  lips: `<path d="M5 24c6-8 12-10 15-7 2-2 6-2 8 0 3-3 9-1 15 7-6 9-13 13-19 13S11 33 5 24z" fill="#e8336f" ${sw}/><path d="M5 24c8 2 30 2 38 0" fill="none" stroke="${K}" stroke-width="2.5"/>`,
  nails: `<rect x="16" y="22" width="16" height="19" rx="5" fill="#c54bd6" ${sw}/><rect x="20" y="8" width="8" height="14" rx="2" fill="#2a2a2a" ${sw}/><path d="M20 28h3" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
  face: `<circle cx="24" cy="24" r="15" fill="#f2c8a8" ${sw}/><circle cx="17" cy="27" r="3.5" fill="#ff8fa8"/><circle cx="31" cy="27" r="3.5" fill="#ff8fa8"/><path d="M17 20h3M28 20h3M20 31q4 3 8 0" fill="none" stroke="${K}" stroke-width="2.6" stroke-linecap="round"/>`,
  skin: `<rect x="13" y="16" width="22" height="23" rx="5" fill="#9fe6c8" ${sw}/><rect x="11" y="10" width="26" height="8" rx="3" fill="#fff" ${sw}/><path d="M20 28c0-3 4-6 4-6s4 3 4 6a4 4 0 0 1-8 0z" fill="#3a9a8a"/>`,
  hair: `<path d="M24 7c-9 0-15 7-15 16v16h6V24c0-5 4-9 9-9s9 4 9 9v15h6V23C39 14 33 7 24 7z" fill="#b48cff" ${sw}/><circle cx="24" cy="26" r="7" fill="#f2c8a8" ${sw}/>`,
  supl: `<rect x="13" y="13" width="22" height="28" rx="5" fill="#8fd16a" ${sw}/><rect x="15" y="7" width="18" height="7" rx="2" fill="#fff" ${sw}/><path d="M19 27h10M24 22v10" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`,
  acc: `<path d="M10 18h28l-3 22H13z" fill="#6aa8ff" ${sw}/><path d="M17 18c0-6 3-9 7-9s7 3 7 9" fill="none" ${sw}/><circle cx="24" cy="28" r="3" fill="#ffd34a"/>`,
  gift: `<rect x="8" y="19" width="32" height="21" rx="2" fill="#ff6b6b" ${sw}/><rect x="6" y="13" width="36" height="8" rx="2" fill="#ff8a8a" ${sw}/><path d="M24 13v27" stroke="#ffd34a" stroke-width="5"/><path d="M24 13c-4-7-12-6-10-1 1 2 6 2 10 1zM24 13c4-7 12-6 10-1-1 2-6 2-10 1z" fill="#ffd34a" ${sw}/>`,
  heart: `<path d="M24 40C10 30 6 23 6 17c0-5 4-9 9-9 4 0 7 2 9 5 2-3 5-5 9-5 5 0 9 4 9 9 0 6-4 13-18 23z" fill="#ff5fa2" ${sw}/>`,
  sparkle: `<path d="M24 5l4 13 13 4-13 4-4 13-4-13-13-4 13-4z" fill="#ffd34a" ${sw}/>`,
  open: `<rect x="7" y="13" width="34" height="20" rx="4" fill="#3ac48a" ${sw}/><path d="M17 13l7-7 7 7" fill="none" ${sw}/><circle cx="24" cy="23" r="5" fill="#fff"/>`,
  closed: `<rect x="7" y="13" width="34" height="20" rx="4" fill="#e8336f" ${sw}/><path d="M17 13l7-7 7 7" fill="none" ${sw}/><path d="M16 23h16" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`,
  clock: `<circle cx="24" cy="24" r="16" fill="#fff" ${sw}/><path d="M24 14v10l7 5" fill="none" ${sw}/>`,
  bug: `<ellipse cx="24" cy="27" rx="10" ry="12" fill="#ff8a3a" ${sw}/><circle cx="24" cy="13" r="5" fill="#ff8a3a" ${sw}/><path d="M14 22l-6-3M14 30H7M14 36l-5 4M34 22l6-3M34 30h7M34 36l5 4M24 16v22" stroke="${K}" stroke-width="2.6" stroke-linecap="round"/>`,
  lock: `<rect x="11" y="21" width="26" height="19" rx="4" fill="#ffd34a" ${sw}/><path d="M16 21v-5a8 8 0 0 1 16 0v5" fill="none" ${sw}/>`,
  shelf: `<rect x="9" y="6" width="30" height="36" rx="3" fill="#fff" ${sw}/><path d="M9 18h30M9 30h30" ${sw}/><rect x="13" y="10" width="5" height="8" fill="#ff8cc0"/><rect x="21" y="11" width="5" height="7" fill="#c3a6ff"/><rect x="14" y="22" width="5" height="8" fill="#8fdcff"/><rect x="29" y="33" width="5" height="9" fill="#ffd34a"/>`,
  shelfLux: `<rect x="9" y="5" width="30" height="38" rx="3" fill="#ffe9f2" stroke="#d6ad6a" stroke-width="3"/><path d="M9 17h30M9 29h30" stroke="#d6ad6a" stroke-width="3"/><path d="M13 8h22" stroke="#fff6a0" stroke-width="3"/><rect x="15" y="20" width="5" height="9" fill="#ff8cc0"/><rect x="25" y="32" width="5" height="9" fill="#c3a6ff"/>`,
  gondola: `<path d="M6 36l18-9 18 9-18 8z" fill="#fff" ${sw}/><path d="M6 36V20l18-9 18 9v16" fill="none" ${sw}/><path d="M24 11v33" ${sw}/>`,
  table: `<rect x="5" y="17" width="38" height="6" rx="2" fill="#e8cfae" ${sw}/><rect x="10" y="23" width="28" height="16" rx="2" fill="#fff" ${sw}/><circle cx="15" cy="13" r="3" fill="#ff8cc0"/><rect x="28" y="9" width="5" height="8" fill="#c3a6ff"/>`,
  tableRound: `<ellipse cx="24" cy="19" rx="18" ry="6" fill="#eee" ${sw}/><path d="M12 22v14c0 3 5 5 12 5s12-2 12-5V22" fill="#ffc6de" ${sw}/>`,
  scanner: `<rect x="8" y="22" width="32" height="16" rx="3" fill="#ff8cc0" ${sw}/><rect x="13" y="9" width="22" height="13" rx="2" fill="#fff" ${sw}/><path d="M12 28h24" stroke="#ff2020" stroke-width="3"/>`,
  kiosk: `<rect x="13" y="6" width="22" height="18" rx="3" fill="#fff" ${sw}/><rect x="16" y="9" width="16" height="12" fill="#ffc6de"/><rect x="11" y="27" width="26" height="15" rx="3" fill="#ff8cc0" ${sw}/><path d="M24 24v3" ${sw}/>`,
  mirror: `<ellipse cx="24" cy="20" rx="12" ry="15" fill="#dff4ff" stroke="#d6ad6a" stroke-width="4"/><path d="M18 14l5-4M17 20l9-8" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M18 42h12M24 35v7" ${sw}/>`,
  plant: `<path d="M15 30h18l-3 12H18z" fill="#e8a080" ${sw}/><path d="M24 30C24 20 14 18 10 10c8 0 14 6 14 14 0-10 6-16 14-16-2 10-14 12-14 22z" fill="#5aa056" ${sw}/>`,
  pouf: `<ellipse cx="24" cy="28" rx="16" ry="10" fill="#ffb3d1" ${sw}/><ellipse cx="24" cy="23" rx="16" ry="6" fill="#ffc6de" ${sw}/>`,
  rug: `<ellipse cx="24" cy="26" rx="19" ry="11" fill="#ffc6de" ${sw}/><ellipse cx="24" cy="26" rx="12" ry="6" fill="none" stroke="#ff5fa2" stroke-width="3"/>`,
  flowers: `<path d="M17 30h14l-2 12H19z" fill="#dff4ff" ${sw}/><circle cx="18" cy="16" r="6" fill="#ff9ac4" ${sw}/><circle cx="30" cy="14" r="6" fill="#fff" ${sw}/><circle cx="24" cy="22" r="6" fill="#ff5fa2" ${sw}/>`,
  balloon: `<ellipse cx="17" cy="16" rx="8" ry="10" fill="#ff9ac4" ${sw}/><ellipse cx="31" cy="18" rx="8" ry="10" fill="#ffd34a" ${sw}/><path d="M17 26c0 6 4 10 7 16M31 28c0 6-4 9-7 14" fill="none" stroke="${K}" stroke-width="2"/>`,
  lamp: `<path d="M15 6h18l5 14H10z" fill="#fff3d6" ${sw}/><path d="M24 20v18M16 42h16" ${sw}/>`,
  bin: `<path d="M12 14h24l-2 26H14z" fill="#3a7ad8" ${sw}/><path d="M9 14h30M19 9h10" ${sw}/>`,
  robot: `<rect x="11" y="13" width="26" height="20" rx="6" fill="#c0c8d8" ${sw}/><circle cx="19" cy="23" r="3" fill="#3a8aff"/><circle cx="29" cy="23" r="3" fill="#3a8aff"/><path d="M24 13V7" ${sw}/><circle cx="24" cy="6" r="2.5" fill="#ff5fa2"/><path d="M15 33v6M33 33v6" ${sw}/>`,
  trash: `<path d="M14 18c-3 4-4 11-1 18 3 5 19 5 22 0 3-7 2-14-1-18z" fill="#3a3a44" ${sw}/><path d="M18 18l3-7 3 4 3-4 3 7" fill="#4a4a56" ${sw}/>`,
  wall: `<rect x="6" y="9" width="36" height="30" rx="2" fill="#f2b3a0" ${sw}/><path d="M6 19h36M6 29h36M18 9v10M30 19v10M18 29v10" stroke="${K}" stroke-width="2.4"/>`,
  window: `<rect x="8" y="8" width="32" height="32" rx="3" fill="#bfe8ff" ${sw}/><path d="M24 8v32M8 24h32" ${sw}/><path d="M13 13l6-3" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
  door: `<rect x="12" y="6" width="24" height="36" rx="2" fill="#bfe8ff" ${sw}/><path d="M24 6v36" ${sw}/><path d="M20 24h0M28 24h0" stroke="${K}" stroke-width="4" stroke-linecap="round"/>`,
  floor: `<path d="M4 34l20-10 20 10-20 10z" fill="#e8cfae" ${sw}/><path d="M14 29l20 10M24 24v20M34 29L14 39" stroke="${K}" stroke-width="2"/>`,
  sign: `<rect x="5" y="10" width="38" height="18" rx="4" fill="#ff8cc0" ${sw}/><path d="M14 28v12M34 28v12" ${sw}/><circle cx="16" cy="19" r="4" fill="#fff"/><path d="M23 17h14M23 22h10" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
  bulb: `<path d="M24 6a12 12 0 0 0-7 22v5h14v-5A12 12 0 0 0 24 6z" fill="#ffe680" ${sw}/><path d="M18 37h12M20 41h8" ${sw}/>`,
  full: `<path d="M8 18V8h10M30 8h10v10M40 30v10H30M18 40H8V30" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
  back: `<path d="M27 9L12 24l15 15M13 24h26" fill="none" stroke="currentColor" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  ruler: `<path d="M5 16h38v16H5z" fill="#ffd98a" ${sw}/><path d="M12 16v7M19 16v5M26 16v7M33 16v5" fill="none" ${sw}/>`,
  expand: `<rect x="6" y="12" width="20" height="26" rx="2" fill="#ffc6de" ${sw}/><path d="M30 25h12M36 19l6 6-6 6" fill="none" ${sw}/>`,
  ticket: `<path d="M8 12h32v8a4 4 0 0 0 0 8v8H8v-8a4 4 0 0 0 0-8z" fill="#fff3a0" ${sw}/><path d="M15 18h18M15 24h12M15 30h16" stroke="#c89a3a" stroke-width="2.6" stroke-linecap="round"/>`,
  tape: `<circle cx="22" cy="24" r="14" fill="#e8d8b0" ${sw}/><circle cx="22" cy="24" r="6" fill="#fff" ${sw}/><path d="M34 31l9 4-3 5-10-4" fill="#e8d8b0" ${sw}/>`,
  factory: `<path d="M5 41V22l10-6v6l10-6v6l10-6v-8h7v33z" fill="#ff8cc0" ${sw}/><rect x="10" y="30" width="6" height="6" fill="#fff"/><rect x="22" y="30" width="6" height="6" fill="#fff"/>`,
  store: `<path d="M6 18l4-10h28l4 10z" fill="#ff8cc0" ${sw}/><rect x="8" y="18" width="32" height="23" rx="2" fill="#fff" ${sw}/><rect x="20" y="27" width="8" height="14" fill="#bfe8ff" ${sw}/><path d="M6 18q4 5 9 0 4 5 9 0 4 5 9 0 4 5 9 0" fill="#ffc6de" ${sw}/>`,
  grocery: `<path d="M8 16h32l-4 24H12z" fill="#8fd16a" ${sw}/><circle cx="18" cy="12" r="5" fill="#ff6b6b" ${sw}/><path d="M28 6c4 2 6 6 4 10-4-1-6-5-4-10z" fill="#5aa056" ${sw}/>`,
  smile: `<circle cx="24" cy="24" r="17" fill="#ffd34a" ${sw}/><circle cx="18" cy="20" r="2.5" fill="${K}"/><circle cx="30" cy="20" r="2.5" fill="${K}"/><path d="M16 28q8 8 16 0" fill="none" ${sw}/>`,
  love: `<circle cx="24" cy="24" r="17" fill="#ffd34a" ${sw}/><path d="M18 22l-4-4a2.5 2.5 0 0 1 4-2 2.5 2.5 0 0 1 4 2zM34 22l-4-4a2.5 2.5 0 0 1 4-2 2.5 2.5 0 0 1 4 2z" fill="#ff3f7f"/><path d="M16 28q8 8 16 0" fill="none" ${sw}/>`,
  candy: `<path d="M13 17L5 12l1 11zM35 31l8 5-1-11z" fill="#ff8cc0" ${sw}/><circle cx="24" cy="24" r="12" fill="#ff5fa2" ${sw}/><path d="M17 19c6 1 11 5 12 14M24 13c5 2 9 6 10 12" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/>`,
  tree: `<path d="M21 29h6v13h-6z" fill="#8a5a2c" ${sw}/><path d="M24 4l11 14h-6l8 12H11l8-12h-6z" fill="#5aa056" ${sw}/>`,
  cloud: `<path d="M14 36a8 8 0 0 1-1-16 11 11 0 0 1 21-3 9.5 9.5 0 0 1 1 19z" fill="#e6dcff" ${sw}/><path d="M17 27q3-3 6 0M27 29q3-3 6 0" fill="none" stroke="#b8a0f0" stroke-width="2.6" stroke-linecap="round"/>`,
  sad: `<circle cx="24" cy="24" r="17" fill="#8fdcff" ${sw}/><circle cx="18" cy="20" r="2.5" fill="${K}"/><circle cx="30" cy="20" r="2.5" fill="${K}"/><path d="M16 33q8-7 16 0" fill="none" ${sw}/>`,
  dirty: `<circle cx="24" cy="26" r="15" fill="#a8906a" ${sw}/><circle cx="17" cy="22" r="3" fill="#7a6040"/><circle cx="29" cy="30" r="4" fill="#7a6040"/><path d="M34 8l3 6M40 12l-5 3M12 9l2 5" stroke="#7a6040" stroke-width="3" stroke-linecap="round"/>`,
  question: `<circle cx="24" cy="24" r="17" fill="#c3a6ff" ${sw}/><path d="M18 19a6 6 0 1 1 9 5c-2 1-3 2-3 5" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="24" cy="35" r="2.5" fill="#fff"/>`,
  expensive: `<path d="M8 10h15l17 17-13 13L10 23z" fill="#ff6b6b" ${sw}/><path d="M24 18v9M24 31v.5" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`,
  queue: `<circle cx="12" cy="18" r="5" fill="#ffc6de" ${sw}/><circle cx="24" cy="18" r="5" fill="#c3a6ff" ${sw}/><circle cx="36" cy="18" r="5" fill="#8fdcff" ${sw}/><path d="M5 38c0-7 3-11 7-11s7 4 7 11M17 38c0-7 3-11 7-11s7 4 7 11M29 38c0-7 3-11 7-11s7 4 7 11" fill="#fff" ${sw}/>`,
  bag: `<path d="M10 16h28l-2 25H12z" fill="#ff5fa2" ${sw}/><path d="M18 16c0-5 2-8 6-8s6 3 6 8" fill="none" ${sw}/><circle cx="24" cy="28" r="4" fill="#fff"/>`,
  combo: `<path d="M26 4L10 27h12l-3 17 18-25H25z" fill="#ffd34a" ${sw}/>`,
  goal: `<circle cx="24" cy="24" r="17" fill="#fff" ${sw}/><circle cx="24" cy="24" r="11" fill="#ff8cc0" ${sw}/><circle cx="24" cy="24" r="5" fill="#fff" ${sw}/>`,
  wifiOff: `<path d="M8 19a23 23 0 0 1 32 0M14 26a14 14 0 0 1 20 0M20 32a6 6 0 0 1 8 0" fill="none" stroke="#bbb" stroke-width="3.5" stroke-linecap="round"/><path d="M10 9l28 30" stroke="#e8336f" stroke-width="4" stroke-linecap="round"/>`,
  house: `<rect x="10" y="20" width="28" height="22" rx="2" fill="#ffe9d2" ${sw}/><path d="M4 24L24 6l20 18-4 4L24 14 8 28z" fill="#ff5fa2" ${sw}/><rect x="19" y="28" width="10" height="14" rx="1.5" fill="#a8743a" ${sw}/><circle cx="26" cy="35" r="1.4" fill="#ffd34a"/>`,
  laptop: `<rect x="10" y="10" width="28" height="20" rx="2" fill="#fff" ${sw}/><rect x="13" y="13" width="22" height="14" fill="#ffc6de"/><path d="M5 34h38l-3 5H8z" fill="#ddd" ${sw}/>`,
  think: `<circle cx="28" cy="18" r="13" fill="#fff" ${sw}/><circle cx="13" cy="35" r="4" fill="#fff" ${sw}/><circle cx="7" cy="42" r="2.5" fill="#fff" ${sw}/><path d="M28 24l-5-5a3 3 0 0 1 5-3 3 3 0 0 1 5 3z" fill="#ff5fa2"/>`,
  stamp: `<rect x="9" y="30" width="30" height="9" rx="2" fill="#ff5fa2" ${sw}/><path d="M19 30v-8a5 5 0 1 1 10 0v8" fill="#ffc6de" ${sw}/><path d="M7 43h34" ${sw}/>`,
  speed: `<path d="M8 32a16 16 0 1 1 32 0" fill="none" ${sw}/><path d="M24 32l9-10" stroke="#e8336f" stroke-width="4" stroke-linecap="round"/><circle cx="24" cy="32" r="3" fill="${K}"/>`,
  conveyor: `<rect x="5" y="24" width="38" height="10" rx="5" fill="#888" ${sw}/><circle cx="11" cy="29" r="3" fill="#fff"/><circle cx="24" cy="29" r="3" fill="#fff"/><circle cx="37" cy="29" r="3" fill="#fff"/><rect x="14" y="12" width="12" height="12" fill="#d9a865" ${sw}/>`,
  hammer: `<path d="M27 21L11 41" stroke="${K}" stroke-width="9.5" stroke-linecap="round"/><path d="M27 21L11 41" stroke="#c98a48" stroke-width="5" stroke-linecap="round"/><rect x="19" y="5" width="24" height="15" rx="3.500" fill="#8a96a8" ${sw} transform="rotate(38 31 12)"/>`,
  bank: `<path d="M6 18L24 7l18 11z" fill="#c3d8ff" ${sw}/><path d="M11 20v14M19 20v14M29 20v14M37 20v14" stroke="${K}" stroke-width="4"/><rect x="6" y="35" width="36" height="6" rx="1.5" fill="#c3d8ff" ${sw}/><circle cx="24" cy="14" r="2.5" fill="#ffd34a"/>`,
  safe: `<rect x="7" y="8" width="34" height="32" rx="4" fill="#8a96a8" ${sw}/><circle cx="24" cy="24" r="8" fill="#dfe6f0" ${sw}/><path d="M24 18v6l4 3" stroke="${K}" stroke-width="2.6" stroke-linecap="round"/><path d="M12 40v3M36 40v3" ${sw}/>`,
  note: `<rect x="5" y="13" width="38" height="22" rx="3" fill="#9fe6a0" ${sw}/><circle cx="24" cy="24" r="6" fill="#d8f8d8" ${sw}/><path d="M10 18h4M34 30h4" stroke="${K}" stroke-width="2.4"/>`,
  pix: `<path d="M24 5l8 8-8 8-8-8zM24 27l8 8-8 8-8-8zM5 24l8-8 8 8-8 8zM27 24l8-8 8 8-8 8z" fill="#3ec9b4" ${sw}/>`,
  eye: `<path d="M3 24C10 13 38 13 45 24 38 35 10 35 3 24z" fill="#ffffff" ${sw}/><circle cx="24" cy="24" r="8" fill="#8f6af0" ${sw}/><circle cx="24" cy="24" r="3.4" fill="${K}"/><circle cx="21" cy="21" r="2" fill="#fff"/>`,
  thief: `<circle cx="24" cy="22" r="14" fill="#c3a6ff" ${sw}/><rect x="10" y="17" width="28" height="8" rx="4" fill="#2a1a30"/><circle cx="18" cy="21" r="2.4" fill="#fff"/><circle cx="30" cy="21" r="2.4" fill="#fff"/><path d="M18 31q6-3 12 0" fill="none" ${sw}/><path d="M33 36l7 6" ${sw}/><rect x="34" y="38" width="9" height="7" rx="2" fill="#ff8cc0" ${sw}/>`,
  guard: `<circle cx="24" cy="26" r="14" fill="#ffd9c0" ${sw}/><path d="M9 18q15-12 30 0v3H9z" fill="#2c3e6a" ${sw}/><rect x="20" y="11" width="8" height="5" rx="1" fill="#ffd34a"/><rect x="13" y="22" width="9" height="5" rx="2" fill="#1a1a22"/><rect x="26" y="22" width="9" height="5" rx="2" fill="#1a1a22"/><path d="M22 24h4" stroke="#1a1a22" stroke-width="2"/><path d="M19 33q5 3 10 0" fill="none" ${sw}/>`,
  cctv: `<path d="M8 14l26 6-3 9-26-6z" fill="#dfe6f0" ${sw}/><circle cx="30" cy="24" r="2.5" fill="#e8336f"/><path d="M32 29l4 8h6" fill="none" ${sw}/>`,
  bed: `<rect x="5" y="24" width="38" height="10" rx="3" fill="#ffc6de" ${sw}/><rect x="7" y="17" width="12" height="8" rx="3" fill="#fff" ${sw}/><path d="M5 34v6M43 34v6M5 24V14" ${sw}/>`,
  shower: `<path d="M11 43V13a8 8 0 0 1 16-2" fill="none" stroke="${K}" stroke-width="7.5" stroke-linecap="round"/><path d="M11 43V13a8 8 0 0 1 16-2" fill="none" stroke="#dfe6f0" stroke-width="3.2" stroke-linecap="round"/><path d="M18 20a9 9 0 0 1 18 0z" fill="#c3d8ff" ${sw}/><path d="M21 26l-2 6M27 26v7M33 26l2 6M24 37l-1 5M31 37l1 5" stroke="#3a9ae8" stroke-width="3.4" stroke-linecap="round"/>`,
  zzz: `<path d="M8 14h11L8 28h12M24 22h9l-9 11h10M34 7h7l-7 9h8" fill="none" stroke="${K}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 14h11L8 28h12M24 22h9l-9 11h10M34 7h7l-7 9h8" fill="none" stroke="#c3a6ff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`,
  stink: `<path d="M14 40c-4-6 4-8 0-14s4-8 0-14M24 40c-4-6 4-8 0-14s4-8 0-14M34 40c-4-6 4-8 0-14s4-8 0-14" fill="none" stroke="#8ab83a" stroke-width="3.6" stroke-linecap="round"/>`,
  office: `<rect x="6" y="24" width="36" height="5" rx="1.5" fill="#c8a070" ${sw}/><path d="M10 29v12M38 29v12" ${sw}/><rect x="14" y="8" width="20" height="14" rx="2" fill="#fff" ${sw}/><path d="M18 18l4-4 3 3 5-5" fill="none" stroke="#2fa35a" stroke-width="2.6"/><path d="M24 22v2" ${sw}/>`,
  bolt: `<path d="M27 4L11 27h11l-3 17 18-24H26z" fill="#ffd34a" ${sw}/>`,
  boltOff: `<path d="M27 4L11 27h11l-3 17 18-24H26z" fill="#bbb" ${sw}/><path d="M8 8l32 32" stroke="#e8336f" stroke-width="4" stroke-linecap="round"/>`,
  generator: `<rect x="6" y="14" width="36" height="22" rx="4" fill="#ffb84a" ${sw}/><rect x="11" y="19" width="12" height="12" rx="2" fill="#5a5a66" ${sw}/><path d="M31 18l-4 7h5l-3 7" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M10 36v5M38 36v5" ${sw}/>`,
  fridge: `<rect x="11" y="5" width="26" height="38" rx="4" fill="#dff4ff" ${sw}/><path d="M11 19h26M16 10v5M16 24v8" ${sw}/>`,
  meat: `<path d="M10 28c-4-10 6-20 18-18 10 2 14 12 8 20-6 9-22 8-26-2z" fill="#ff7a7a" ${sw}/><ellipse cx="25" cy="22" rx="7" ry="5" fill="#ffd9d0"/><path d="M34 33l7 7" stroke="#f4eee0" stroke-width="5" stroke-linecap="round"/>`,
  apple: `<path d="M24 14c-8-5-17 0-15 11 1 9 8 17 15 13 7 4 14-4 15-13 2-11-7-16-15-11z" fill="#ff5a5a" ${sw}/><path d="M24 14c0-4 2-7 5-8" fill="none" ${sw}/><path d="M26 10c4-3 8-2 9 0-3 3-7 3-9 0z" fill="#5aa056" ${sw}/>`,
  carrot: `<path d="M30 12L8 40l26-18z" fill="#ff9a3a" ${sw}/><path d="M30 12c2-5 6-7 9-6-1 3-3 5-6 6 4-1 7 0 9 3-4 2-8 1-10-1" fill="#5aa056" ${sw}/>`,
  bread: `<path d="M6 30c0-12 36-12 36 0v6H6z" fill="#e8b46a" ${sw}/><path d="M15 24l3 6M23 22l2 7M31 23l1 7" stroke="#a8743a" stroke-width="2.6" stroke-linecap="round"/>`,
  milk: `<path d="M16 6h16v6l4 6v24H12V18l4-6z" fill="#fff" ${sw}/><rect x="12" y="24" width="24" height="10" fill="#8fdcff"/><path d="M16 12h16" ${sw}/>`,
  star5: `<path d="M24 6l5.3 11 12 1.6-8.8 8.3 2.2 11.9L24 33.1l-10.7 5.7 2.2-11.9-8.8-8.3 12-1.6z" fill="#fbbc04" ${sw}/>`,
  review: `<rect x="6" y="8" width="36" height="26" rx="6" fill="#fff" ${sw}/><path d="M14 34l-2 8 9-8" fill="#fff" ${sw}/><path d="M14 21l2.2 4.4 4.8.6-3.5 3.3.9 4.7L14 31.7 9.6 34l.9-4.7L7 26l4.8-.6z" fill="#fbbc04" transform="translate(6 -6) scale(.8)"/><path d="M25 18h11M25 24h8" stroke="#bbb" stroke-width="3" stroke-linecap="round"/>`,
  spray: `<rect x="15" y="18" width="16" height="24" rx="5" fill="#ffc6de" ${sw}/><rect x="19" y="10" width="8" height="8" rx="2" fill="#fff" ${sw}/><path d="M31 13h4M36 9l3-2M36 17l3 2M37 13h4" stroke="#ff5fa2" stroke-width="2.6" stroke-linecap="round"/>`,
  whistle: `<path d="M8 22h22a9 9 0 1 1-9 9H8z" fill="#ffd34a" ${sw}/><circle cx="30" cy="31" r="3" fill="${K}"/><path d="M36 14l4-4M40 20h4M30 10l1-5" stroke="${K}" stroke-width="2.6" stroke-linecap="round"/>`,
  alarm: `<path d="M14 36V24a10 10 0 0 1 20 0v12z" fill="#ff5a6e" ${sw}/><rect x="10" y="36" width="28" height="6" rx="2" fill="#5a5a66" ${sw}/><path d="M6 14l5 4M42 14l-5 4M24 4v6" stroke="#ffd34a" stroke-width="3.4" stroke-linecap="round"/>`,
  key: `<circle cx="16" cy="24" r="9" fill="#ffd34a" ${sw}/><circle cx="16" cy="24" r="3" fill="#fff" ${sw}/><path d="M25 24h17M36 24v7M41 24v5" ${sw}/>`,
  stairs: `<path d="M5 42V34h10v-8h10v-8h10v-8h8v32z" fill="#e8b984" ${sw}/><path d="M7 34h8M17 26h8M27 18h8M37 10h6" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
  chores: `<path d="M14 40l14-28" stroke="#a8743a" stroke-width="4" stroke-linecap="round"/><path d="M8 36c4-4 10-3 14 1l-3 5H8z" fill="#ffd34a" ${sw}/><circle cx="34" cy="14" r="3" fill="#8fdcff"/><circle cx="38" cy="22" r="2.5" fill="#8fdcff"/>`,
  pallet: `<rect x="6" y="30" width="36" height="5" fill="#c8a070" ${sw}/><rect x="6" y="38" width="36" height="4" fill="#c8a070" ${sw}/><rect x="10" y="14" width="13" height="16" fill="#d9a865" ${sw}/><rect x="25" y="14" width="13" height="16" fill="#d9a865" ${sw}/>`,
};

/* ------- volume: a cor chapada do desenho vira degradê (criado uma vez por cor) ------- */
let defs: Element | null = null;
const made = new Set<string>();
const shade = (h: string, k: number): string => {
  const n = [0, 1, 2].map((i) => parseInt(h.length === 3 ? h[i] + h[i] : h.slice(i * 2, i * 2 + 2), 16));
  // claro puxa para o creme; escuro puxa para o vinho do contorno (não fica cinza)
  const to = k > 0 ? [255, 250, 240] : [70, 14, 56];
  return `rgb(${n.map((v, i) => Math.round(v + (to[i] - v) * Math.abs(k))).join(' ')})`;
};
function vol(hex: string): string {
  const h = hex.toLowerCase();
  if (typeof document === 'undefined') return '#' + h;
  if (!defs?.isConnected) {
    // largura 0 (e não display:none): há navegador que ignora degradê de SVG escondido
    const d = document.createElement('div');
    d.setAttribute('aria-hidden', 'true');
    d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
    d.innerHTML = '<svg width="0" height="0"><defs></defs></svg>';
    document.body.appendChild(d);
    defs = d.querySelector('defs');
    made.clear();
  }
  if (!made.has(h)) {
    made.add(h);
    defs!.insertAdjacentHTML('beforeend', `<linearGradient id="pki-${h}" x1=".2" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="${shade(h, 0.62)}"/><stop offset=".42" stop-color="#${h}"/><stop offset="1" stop-color="${shade(h, -0.3)}"/></linearGradient>`);
  }
  return `url(#pki-${h})`;
}
const INK = K.slice(1).toLowerCase();
/** ícone SVG por nome (tamanho em px) */
export function ic(name: string, size = 28): string {
  // cada jogo com a cor dele (o rosa vira verde no Mercadinho e azul na Fábrica; coração continua vermelho)
  const red = name === 'heart' || name === 'love' || name === 'lips';
  const src = theme() === 'shop' ? (P[name] ?? P.question) : (P[name] ?? P.question).replace(/#[0-9a-fA-F]{6}\b/g, (h) => (red ? h.toLowerCase().replace(/^#(ff5fa2|e8336f|ff8cc0|d63384)$/, '#e8413a') : h.slice(1).toLowerCase() === INK ? h : themed(h)));
  const p = src.replace(/fill="#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})"/g, (m, h: string) => (h === INK || h.startsWith('1a') || h.startsWith('2a') ? m : `fill="${vol(h)}"`));
  return `<svg viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true">${p}</svg>`;
}
export const HAS_ICON = (n: string) => n in P;
