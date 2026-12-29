/* NOITE — ÍCONES: coisas velhas do hospital (metal riscado, ferrugem, osso, luz fraca). Nada de cor de brinquedo.
 * Desenho nosso. Silhueta grande e clara em cima do botão escuro: continua legível em 24 px. */
const DEFS = `<defs>
<linearGradient id="ntM" x1="0" y1="0" x2=".5" y2="1"><stop stop-color="#c9c6b6"/><stop offset=".45" stop-color="#8d8c80"/><stop offset="1" stop-color="#4b4a43"/></linearGradient>
<linearGradient id="ntK" x1="0" y1="0" x2=".3" y2="1"><stop stop-color="#5a554b"/><stop offset="1" stop-color="#26231f"/></linearGradient>
<linearGradient id="ntO" x1="0" y1="0" x2=".3" y2="1"><stop stop-color="#efe6cb"/><stop offset="1" stop-color="#a89a78"/></linearGradient>
<linearGradient id="ntF" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#8a4a2c"/><stop offset="1" stop-color="#4a2416"/></linearGradient>
<linearGradient id="ntP" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#75877d"/><stop offset="1" stop-color="#3a4741"/></linearGradient>
<radialGradient id="ntG" cx=".4" cy=".35" r=".8"><stop stop-color="#8fa6a4"/><stop offset=".45" stop-color="#2c3b3d"/><stop offset="1" stop-color="#0a0e0f"/></radialGradient>
<radialGradient id="ntL"><stop stop-color="#fff3cf"/><stop offset=".5" stop-color="#e0bd74" stop-opacity=".8"/><stop offset="1" stop-color="#c08a3a" stop-opacity="0"/></radialGradient>
</defs>`;
export function iconDefs(): void {
  if (document.getElementById('nt-defs')) return;
  const d = document.createElement('div');
  d.id = 'nt-defs';
  d.setAttribute('aria-hidden', 'true');
  d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  d.innerHTML = `<svg width="0" height="0">${DEFS}</svg>`;
  document.body.appendChild(d);
}
const S = (b: string, c = '') => `<svg class="${c}" viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
const K = '#0b0a08';
/** riscos e lascas por cima da peça */
const risco = (d: string, c = 'rgba(240,232,208,.5)', w = 1.1) => `<path d="${d}" stroke="${c}" stroke-width="${w}"/>`;
const ferr = (d: string) => `<path d="${d}" fill="#7a3d22" opacity=".85"/>`;

const FOTO = `<path d="M17 14h12l3 6H14z" fill="url(#ntK)" stroke="${K}" stroke-width="2.500"/><rect x="38" y="9" width="17" height="12" rx="1.500" fill="url(#ntM)" stroke="${K}" stroke-width="2.500"/><path d="M41 12h11v6H41z" fill="#e6d9ae"/><path d="M44 12v6M48 12v6" stroke="#8a7a4c" stroke-width="1.200"/>
<path d="M6 21h52l-1 33-50 1z" fill="url(#ntM)" stroke="${K}" stroke-width="2.800"/><path d="M6 29h52v17H7z" fill="url(#ntK)"/>${risco('M9 32l5 8M50 31l6 11M47 43l5 1', 'rgba(210,200,170,.35)')}${ferr('M7 46l7 1-2 4 3 3-8 1zM52 22l5 0 0 5-3 0z')}
<circle cx="31" cy="38" r="14.500" fill="url(#ntM)" stroke="${K}" stroke-width="2.600"/><circle cx="31" cy="38" r="10" fill="url(#ntG)" stroke="${K}" stroke-width="2"/><path d="M24 34c2-4 5-5 8-5" stroke="#dfeae4" stroke-width="2" opacity=".85"/><path d="M27 46l3-6-3-3 5-7" stroke="#cfd8d2" stroke-width=".9" opacity=".7"/>${risco('M10 25l9 1M38 24l12 1', 'rgba(20,16,10,.5)')}`;
/** lanterna de ferro com o vidro rachado; o facho só aparece ligada (.on) */
const LUZ = `<g class="facho"><path d="M36 25L63 3v52L36 40z" fill="url(#ntL)" opacity=".75"/></g><path d="M3 26h22l9-8h6v29h-6l-9-8H3z" fill="url(#ntM)" stroke="${K}" stroke-width="2.800"/><path d="M3 26h7v13H3z" fill="url(#ntF)" stroke="${K}" stroke-width="2"/><path d="M34 18h7v29h-7z" fill="url(#ntK)" stroke="${K}" stroke-width="2.200"/><path d="M41 21c4 6 4 17 0 23z" class="vidro" fill="#8e8a78" stroke="${K}" stroke-width="2"/><rect x="15" y="22" width="8" height="5" rx="1.500" fill="#a5442c" stroke="${K}" stroke-width="1.800"/>${risco('M13 32h9M12 35l12 1M29 24l2 14', 'rgba(20,16,10,.55)')}${ferr('M24 36l6 4-1 3-7-4z')}`;
const PORTA = (aberta: boolean) => `<path d="M12 6h40v52H12z" fill="#0a0c0c" stroke="url(#ntM)" stroke-width="4"/>${
  aberta
    ? `<path d="M15 9h0l19 7v45l-19-6z" fill="url(#ntP)" stroke="${K}" stroke-width="2.200"/><path d="M19 18l10 3v13l-10-3z" fill="#131a18" stroke="${K}" stroke-width="1.600"/><circle cx="30" cy="42" r="2.200" fill="#cdb573" stroke="${K}" stroke-width="1.200"/><path d="M42 26c0-3 5-3 5 0l0 5c2 1 2 4 2 7v14H40V38c0-3 0-6 2-7z" fill="#1c2322"/><path d="M42.800 27.500h.8M45.600 27.500h.8" stroke="#e9ddb4" stroke-width="1.800"/>`
    : `<path d="M15 9h34v49H15z" fill="url(#ntP)" stroke="${K}" stroke-width="2.200"/><path d="M22 15h20v15H22z" fill="#131a18" stroke="${K}" stroke-width="2"/><path d="M25 27l8-10M31 28l6-7" stroke="#8fa39b" stroke-width="1.400" opacity=".7"/><path d="M41 38h7" stroke="#cdb573" stroke-width="3.500"/><path d="M41 38h7" stroke="${K}" stroke-width="1" opacity=".4"/>`
}${ferr('M15 52l6 0 1 6-7 0zM45 9l4 0 0 6-3-2z')}${risco('M24 40l-3 9M27 41l-3 9M30 42l-3 9', 'rgba(225,220,196,.6)', 1.3)}`;
const ALBUM = `<path d="M9 15l36-6 9 42-36 7z" fill="url(#ntF)" stroke="${K}" stroke-width="2.600"/><path d="M14 15h38v41H14z" fill="url(#ntO)" stroke="${K}" stroke-width="2.600"/><path d="M19 20h28v23H19z" fill="#141a1a"/><path d="M19 43V32l8-2V20h9v9l11 3v11z" fill="#39443f"/><path d="M31.500 25a3 3 0 0 1 3 3v3l2 3v9h-10v-9l2-3v-3a3 3 0 0 1 3-3z" fill="#0b0d0d"/><path d="M30.300 28.300h.4M33 28.300h.4" stroke="#f1e6c2" stroke-width="1.700"/><path d="M20 49h15" stroke="#6b5f47" stroke-width="2"/>${risco('M22 22l9 8M42 21l3 9', 'rgba(255,255,255,.28)')}<path d="M9 10l14 4-3 6-13-4z" fill="#cbbd8f" opacity=".8" stroke="${K}" stroke-width="1"/>`;

/** regra das criaturas: olho, porta, mão, lanterna — gravados em placa de metal gasta */
const PLACA = `<path d="M6 8L57 5l2 51-52 3z" fill="url(#ntO)" stroke="${K}" stroke-width="2.600"/><path d="M8 47l9 3-3 7-7 1zM50 6l7 0 1 7-5-1z" fill="#7a3d22" opacity=".75"/>${risco('M12 14l7 9M46 49l8-5M24 9l4 4', 'rgba(60,40,20,.45)')}`;
export const NI = {
  comprido: S(`${PLACA}<path d="M10 33C19 18 45 17 55 32 45 47 19 48 10 33z" fill="#f4eed8" stroke="${K}" stroke-width="3.500"/><circle cx="32.500" cy="32" r="9.500" fill="#2a2620"/><circle cx="32.500" cy="32" r="3" fill="#f4eed8"/><path d="M12 32l9-1M53 31l-8 1M17 39l6-4M48 38l-5-3" stroke="#8a2f20" stroke-width="1.300"/>`),
  espreita: S(`${PLACA}<path d="M21 11h24v43H21z" fill="#3e4c46" stroke="${K}" stroke-width="3.500"/><path d="M27 17h12v12H27z" fill="#101514" stroke="${K}" stroke-width="2"/><circle cx="40" cy="35" r="2.600" fill="#d8c07a" stroke="${K}" stroke-width="1.500"/><path d="M4 34h13M11 27l7 7-7 7" stroke="#8a2f20" stroke-width="4.500"/>`),
  escuta: S(`${PLACA}<path d="M22 35V20a3.500 3.500 0 0 1 7 0v-4a3.500 3.500 0 0 1 7 0v4a3.500 3.500 0 0 1 7 0v20c0 9-5 14-12 14-6 0-9-3-12-8l-6-10c-2-4 3-7 6-4z" fill="#2a2620" stroke="${K}" stroke-width="2"/><path d="M29 20v12M36 20v12" stroke="#cfc4a0" stroke-width="2"/>`),
  mariposa: S(`${PLACA}<g transform="rotate(-35 32 32)"><path d="M13 27h23l7-5h6v20h-6l-7-5H13z" fill="#4b4a43" stroke="${K}" stroke-width="3.200"/></g><path d="M13 13l38 38" stroke="#8a2f20" stroke-width="6.500"/>`),
  foto: S(FOTO),
  luz: S(LUZ, 'nt-lz'),
  porta: S(PORTA(false)),
  portaAb: S(PORTA(true)),
  chave: S(`<path d="M10 8h44v48H10z" fill="url(#ntM)" stroke="${K}" stroke-width="2.800"/><path d="M27 14h10v36H27z" fill="#15140f" stroke="${K}" stroke-width="2"/><path d="M29 17h6v18h-6z" fill="url(#ntF)" stroke="${K}" stroke-width="1.800"/>${ferr('M10 48l9 2-2 6-7 0z')}`),
  pausa: S(`<path d="M15 11l12-1 1 43-12 1zM37 10l12 1-1 43-12-1z" fill="url(#ntO)" stroke="${K}" stroke-width="2.600"/>${risco('M18 18l6 12M41 40l5 9M40 15l5 6', 'rgba(60,40,20,.55)', 1.5)}${ferr('M16 47l6 1 0 6-6 0z')}`),
  album: S(ALBUM),
  estrela: (on: boolean) => S(`<path d="M32 5l8 18 19 2-14 13 4 19-17-10-17 10 4-19L5 25l19-2z" fill="${on ? 'url(#ntO)' : '#1d1b18'}" stroke="${on ? K : '#5a554b'}" stroke-width="3"/>${on ? risco('M24 27l5 8M39 40l5 7M30 13l2 5', 'rgba(60,40,20,.5)', 1.5) : ''}`),
  moeda: S(`<circle cx="32" cy="32" r="25" fill="url(#ntO)" stroke="${K}" stroke-width="3"/><circle cx="32" cy="32" r="17" stroke="#7d6a40" stroke-width="3"/>${risco('M20 24l8 5M38 44l6 4', 'rgba(60,40,20,.5)', 1.5)}`),
  play: S(`<path d="M19 11l34 21-34 21z" fill="currentColor"/>`),
  casa: S(`<path d="M10 32L32 12l22 20M16 28v24h32V28" stroke="currentColor" stroke-width="6"/>`),
  voz: (on: boolean) => S(`<path d="M8 24h10l14-12v40L18 40H8z" fill="currentColor"/>${on ? '<path d="M42 22c6 6 6 14 0 20M48 15c10 10 10 24 0 34" stroke="currentColor" stroke-width="5"/>' : '<path d="M42 24l14 16M56 24L42 40" stroke="#c25a3e" stroke-width="6"/>'}`),
  seta: S(`<path d="M8 33h42M36 17l16 16-16 15" stroke="#d9cfb4" stroke-width="7"/>`),
  /** Recepção */
  entra: S(`${PORTA(true)}`),
  barra: S(`<path d="M7 8h50v48H7z" fill="#0c0f0f" stroke="url(#ntM)" stroke-width="4"/>${[0, 1, 2, 3, 4].map((i) => `<path d="M9 ${14 + i * 9}h46" stroke="url(#ntM)" stroke-width="5.500"/><path d="M9 ${17.2 + i * 9}h46" stroke="${K}" stroke-width="1.400"/>`).join('')}<path d="M24 51h16" stroke="#cdb573" stroke-width="4"/>${ferr('M9 10l9 2-3 9-6 0zM46 40l9 0 0 8-7-1z')}`),
  fala: S(`<path d="M8 11h48v31H33L20 55V42H8z" fill="url(#ntO)" stroke="${K}" stroke-width="3"/><path d="M26 22c0-8 13-8 13 0 0 5-6 5-6 10" stroke="#2a2620" stroke-width="4.500"/><path d="M33 37.500v.4" stroke="#2a2620" stroke-width="5"/>`),
  ficha: S(`<path d="M10 7h44v51H10z" fill="url(#ntO)" stroke="${K}" stroke-width="2.800"/><path d="M24 4h16v8H24z" fill="url(#ntM)" stroke="${K}" stroke-width="2.200"/><path d="M16 17h17v20H16z" fill="#20241f"/><path d="M24.500 20a4 4 0 0 1 4 4c0 3-1 4-1 5l4 3v5H17v-5l4-3c0-1-1-2-1-5a4 4 0 0 1 4.500-4z" fill="#a89a78"/><path d="M38 20h11M38 27h11M38 34h7M16 44h33M16 51h24" stroke="#6b5f47" stroke-width="2.400"/>`),
  volta: S(`<path d="M20 52V26a13 13 0 0 1 26 0v9" stroke="#0b0a08" stroke-width="13"/><path d="M20 52V26a13 13 0 0 1 26 0v9" stroke="#d9cfb4" stroke-width="8"/><path d="M34 33l12 15 12-15z" fill="#d9cfb4" stroke="#0b0a08" stroke-width="2.500"/>`),
};
