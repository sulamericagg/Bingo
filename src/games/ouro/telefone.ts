/* TELEFONE DO MOTORISTA — abre em pé à direita, antes dos pedais: dá para mexer com o caminhão andando.
 * Bloqueio com avisos, tela inicial com o tempo, Prosa (conversa e ligação), TruckGran, Câmera, Galeria, Mapa, Tempo, Empresa.
 * Fotos, publicações e conversas ficam só no aparelho (IndexedDB / localStorage) por enquanto. */
import { t } from '../../i18n';
import { sfx } from '../../3d/common/sfx';
import { tap } from '../../core/haptics';
import { engine } from '../../audio/engine';
import { prepara, toca } from './som/gravado';
import { esc } from '../../ui/dom';
import { notify } from '../../ui/notify';
import { CSS } from './telefone-css';
import { manda } from './photo';
import caminhao from './arte/truck.webp';
import letra from './arte/truckgran.webp';

interface Foto {
  id?: number;
  img: Blob;
  lugar: string;
  hora: string;
  quando: number;
  post?: { frase: string; curti: boolean; quando: number };
}
export type Quem = 'empresa' | 'grupo' | 'cliente' | 'colega' | 'oficina' | 'socorro';
const TODOS: Quem[] = ['empresa', 'grupo', 'cliente', 'colega', 'oficina', 'socorro'];
interface Msg {
  q: Quem;
  eu?: boolean;
  txt: string;
  hora: string;
  nova?: boolean;
  /** no grupo: quem escreveu */
  de?: string;
  /** escrita sem sinal: sai quando ele voltar */
  presa?: boolean;
  /** foi uma ligação, e não um texto */
  fone?: boolean;
}
export type Ceu = 'sol' | 'lua' | 'nuvem' | 'chuva' | 'raio' | 'nevoa';
export interface Tempo {
  lugar: string;
  graus: number;
  ceu: Ceu;
  chuva: number;
  vento: number;
  nevoa: number;
  horas: { h: number; graus: number; ceu: Ceu }[];
}
export interface Liga {
  radio(): void;
  lugar(): string;
  /** hora do jogo, 0..24 */
  hora(): number;
  motorista(): string;
  rosto(px: number): HTMLElement | null;
  editaFoto?: (el: HTMLElement) => void;
  /** cada contato tem nome e foto de verdade do elenco (a empresa e o grupo, o símbolo dela) */
  pessoa(q: Quem): { nome: string; foto(px: number): HTMLElement };
  empresa(): [string, string][];
  /** próximos do caminho: nome e distância */
  caminho(): [string, string][];
  mapa(x: CanvasRenderingContext2D, w: number, h: number): void;
  tempo(): Tempo;
  /** barras de sinal onde o caminhão está: 0 (nada) a 4 */
  sinal(): number;
  /** o elenco inteiro, para a rede: quem segue, quem é seguido */
  gente: { n: number; eu(): number; nome(i: number): string; foto(i: number, px: number): HTMLElement };
  /** Pix por QR com quem está no comboio: mostra o meu, lê o de quem está perto, manda */
  qr?: { eu(): string; mostra(on: boolean): void; perto(): { id: string; nome: string; foto(px: number): HTMLElement } | null; manda(id: string, v: number): Promise<boolean> };
  banco: { saldo(): number; extrato(): { v: number; n: string; h: string }[]; paga(v: number, nome: string, rotulo?: string): boolean };
  /** o que a pessoa responde, com os números da viagem de agora */
  responde(q: Quem, txt: string): string;
  fala(txt: string): void;
}
type Tela = 'bloqueio' | 'casa' | 'camera' | 'galeria' | 'foto' | 'edita' | 'gram' | 'perfil' | 'bio' | 'avatar' | 'pessoas' | 'alguem' | 'banco' | 'extrato' | 'pix' | 'receber' | 'ler' | 'valor' | 'recibo' | 'story' | 'prosa' | 'ligacoes' | 'teclado' | 'naoexiste' | 'conversa' | 'ligacao' | 'mapa' | 'tempo' | 'empresa' | 'ajustes' | 'papel';
type Anda = 'abre' | 'fecha' | 'frente' | 'tras' | 'nada';

let banco: Promise<IDBDatabase> | null = null;
const abre = (): Promise<IDBDatabase> =>
  (banco ??= new Promise((ok, no) => {
    const r = indexedDB.open('ouro-fotos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('fotos', { keyPath: 'id', autoIncrement: true });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ((banco = null), no(r.error));
  }));
async function usa<T>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await abre()).transaction('fotos', modo);
  const q = f(tx.objectStore('fotos'));
  return new Promise((ok, no) => ((tx.oncomplete = () => ok(q.result)), (tx.onabort = tx.onerror = () => no(tx.error))));
}
const svg = (d: string, w = 1.9) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  volta: svg('<path d="M15 5l-7 7 7 7"/>', 2.4),
  relogio: svg('<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3.200 2"/>', 2),
  lido: svg('<path d="M2.500 12.500l4 4 8-9M10.500 15.500l1.200 1 8.300-9"/>', 2),
  apaga: svg('<path d="M9 5.500h11v13H9L3 12zM11.500 9.500l5 5M16.500 9.500l-5 5"/>', 2),
  teclas: svg('<circle cx="6" cy="6" r="1.900" fill="currentColor"/><circle cx="12" cy="6" r="1.900" fill="currentColor"/><circle cx="18" cy="6" r="1.900" fill="currentColor"/><circle cx="6" cy="12" r="1.900" fill="currentColor"/><circle cx="12" cy="12" r="1.900" fill="currentColor"/><circle cx="18" cy="12" r="1.900" fill="currentColor"/><circle cx="6" cy="18" r="1.900" fill="currentColor"/><circle cx="12" cy="18" r="1.900" fill="currentColor"/><circle cx="18" cy="18" r="1.900" fill="currentColor"/>', 0),
  mic: svg('<rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5.500 11.500a6.500 6.500 0 0013 0M12 18v3"/>', 2),
  som: svg('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor"/><path d="M15.500 9a4.500 4.500 0 010 6M18 6.500a8 8 0 010 11"/>', 2),
  fone: svg('<path d="M6.500 3.500l3 4.500-2 2.500c1 2.500 3 4.500 5.500 5.700l2.500-2.200 4.500 3-1 3.500c-8 1.500-16.500-7-15.500-15.500z" fill="currentColor"/>', 1),
  envia: svg('<path d="M4 12l16-8-5 17-3.500-7z" fill="currentColor"/>', 1.4),
  camera: svg('<path d="M3 8.500h4L8.800 6h6.400L17 8.500h4V19H3z"/><circle cx="12" cy="13.400" r="3.300"/>'),
  casa: svg('<path d="M4 11l8-7 8 7v9h-5.500v-5.500h-5V20H4z"/>'),
  mais: svg('<path d="M12 5v14M5 12h14"/>', 2.3),
  gente: svg('<circle cx="12" cy="8.500" r="4"/><path d="M4.500 20.500c.8-4.300 3.800-6 7.500-6s6.700 1.700 7.500 6"/>'),
  busca: svg('<circle cx="10.500" cy="10.500" r="6"/><path d="M15.200 15.200L20 20"/>', 2.2),
  balao: svg('<path d="M4 5h16v11H11l-5 4v-4H4z" fill="currentColor"/>', 1.4),
  olho: svg('<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>'),
  lista: svg('<path d="M4 6.500h1M4 12h1M4 17.500h1M9 6.500h11M9 12h11M9 17.500h11"/>'),
  pix: svg('<path d="M12 3.500l8.500 8.500-8.500 8.500L3.500 12zM12 9v6M9 12h6"/>'),
  certo: svg('<circle cx="12" cy="12" r="9"/><path d="M8 12.500l3 3 5.500-6"/>'),
  entra: svg('<path d="M7 7l10 10M17 9v8H9"/>'),
  sai: svg('<path d="M17 17L7 7M7 15V7h8"/>'),
  coracao: svg('<path d="M12 20S3.500 15 3.500 9A4.600 4.600 0 0 1 12 6.700 4.600 4.600 0 0 1 20.500 9C20.500 15 12 20 12 20z"/>'),
  leva: svg('<path d="M12 15V4M8 7.500L12 3.500l4 4M5 13v7h14v-7"/>'),
  fecha: svg('<path d="M5.500 5.500l13 13M18.500 5.500l-13 13"/>'),
  lixo: svg('<path d="M5 7h14M9.500 7V4.500h5V7M7 7l1 13h8l1-13"/>'),
  sinal: '<svg viewBox="0 0 16 12" fill="currentColor"><rect y="8" width="3" height="4" rx="1"/><rect x="4.300" y="5.500" width="3" height="6.500" rx="1"/><rect x="8.600" y="3" width="3" height="9" rx="1"/><rect x="12.900" width="3" height="12" rx="1"/></svg>',
  pilha: '<svg viewBox="0 0 24 12"><rect x=".7" y=".7" width="20" height="10.600" rx="3.300" fill="none" stroke="currentColor" opacity=".5"/><rect x="2.300" y="2.300" width="14" height="7.400" rx="2" fill="currentColor"/><path d="M22.200 4v4c1-.4 1.500-1.200 1.500-2s-.5-1.600-1.500-2z" fill="currentColor" opacity=".5"/></svg>',
};
const SOL = '<circle cx="12" cy="12" r="5" fill="#ffd23e"/><g stroke="#ffd23e" stroke-width="2" stroke-linecap="round"><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400"/></g>';
const NUV = (c: string, y = 0) => `<path transform="translate(0 ${y})" d="M7 18a4.300 4.300 0 0 1-.4-8.600A5.600 5.600 0 0 1 17.400 9 4.500 4.500 0 0 1 17 18z" fill="${c}"/>`;
const CEU: Record<Ceu, string> = {
  sol: SOL,
  lua: '<path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z" fill="#f4ecc4"/>',
  nuvem: NUV('#f2f5f9'),
  chuva: `${NUV('#dfe6ee', -3)}<path d="M8.500 17l-1 3.500M12.500 17l-1 3.500M16.500 17l-1 3.500" stroke="#7cc6ff" stroke-width="1.900" stroke-linecap="round"/>`,
  raio: `${NUV('#c9d1db', -3)}<path d="M13 13l-3.500 5H12l-1 4 4-5.500h-2.500z" fill="#ffd23e"/>`,
  nevoa: '<path d="M4 8h16M6 12h14M4 16h13" stroke="#e4e9ee" stroke-width="2.200" stroke-linecap="round"/>',
};
const ceu = (c: Ceu) => `<svg viewBox="0 0 24 24">${CEU[c]}</svg>`;
const NOMECEU = (c: Ceu): string => ({ sol: t('ouro.t.sol', 'Ensolarado'), lua: t('ouro.t.limpo', 'Céu limpo'), nuvem: t('ouro.t.nublado', 'Nublado'), chuva: t('ouro.t.chuva', 'Chuva'), raio: t('ouro.t.temporal', 'Temporal'), nevoa: t('ouro.t.nevoa', 'Neblina') })[c];
/** ícone de aplicativo: fundo em degradê e desenho cheio, 48×48 */
let gid = 0;
const app = (a: string, b: string, d: string): string => {
  const g = `tlg${gid++}`;
  return `<svg viewBox="0 0 48 48"><defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="48" height="48" rx="12.500" fill="url(#${g})"/>${d}</svg>`;
};
const L = 'fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"';
const APP: Record<string, string> = {
  camera: app('#dfe2e6', '#9da3ab', '<circle cx="24" cy="24" r="14.500" fill="#17191d"/><circle cx="24" cy="24" r="10.500" fill="#2a3240"/><circle cx="24" cy="24" r="6.500" fill="#0c1626"/><circle cx="20.500" cy="20" r="3" fill="#7fb4e8" opacity=".8"/><circle cx="38.500" cy="10" r="2.200" fill="#f5c542"/>'),
  galeria: app('#ffffff', '#e9ecef', '<g opacity=".92"><ellipse cx="24" cy="14.500" rx="5" ry="8" fill="#f6a623"/><ellipse cx="33.500" cy="24" rx="8" ry="5" fill="#49b85a"/><ellipse cx="24" cy="33.500" rx="5" ry="8" fill="#3d86e0"/><ellipse cx="14.500" cy="24" rx="8" ry="5" fill="#d9467a"/></g>'),
  // sol nascendo atrás do caminhão e a estrada embaixo: desenho nosso, sem moldura de câmera
  gram: app('#ffb01f', '#d4213d', `<circle cx="24" cy="23" r="15.500" fill="#fff" opacity=".2"/><image href="${caminhao}" x="7.500" y="9" width="33" height="24.400"/><path d="M7 40.500C16 36.500 29 35 42 36c-12 .6-23 2-35 4.500z" fill="#fff"/>`),
  prosa: app('#5ee67f', '#12a84a', '<path d="M24 7.500c-9.700 0-17 6.600-17 15 0 4.100 1.800 7.700 4.700 10.300L9.500 40.500l8.600-3.700c1.900.5 3.800.8 5.900.8 9.700 0 17-6.700 17-15.100s-7.300-15-17-15z" fill="#fff"/><path d="M13.500 17h12.500v10H13.500zM27.300 19.500h4.200l3.500 4V27h-7.700z" fill="#12a84a"/><circle cx="18" cy="28.300" r="2.700" fill="#12a84a" stroke="#fff" stroke-width="1.200"/><circle cx="30.500" cy="28.300" r="2.700" fill="#12a84a" stroke="#fff" stroke-width="1.200"/>'),
  mapa: app('#e8f0dc', '#cfe0bd', '<path d="M0 34L48 14v9L0 43z" fill="#fff"/><path d="M16 48L30 0h7L24 48z" fill="#f7cf5b"/><path d="M24 36s9-8.500 9-15.500a9 9 0 0 0-18 0C15 27.500 24 36 24 36z" fill="#e23c33"/><circle cx="24" cy="20.500" r="3.500" fill="#fff"/>'),
  tempo: app('#2f8fe8', '#7cc4f7', '<circle cx="19" cy="19" r="8" fill="#ffd23e"/><path d="M17 37a7 7 0 0 1-.6-14A9 9 0 0 1 34 22.500 7.300 7.300 0 0 1 33.500 37z" fill="#fff"/>'),
  empresa: app('#f0a13a', '#c0651a', '<path d="M10 37V17l12-6.500V37zM24.500 19.500H38V37H24.500z" fill="#fff"/><path d="M14 20h4M14 26h4M14 32h4M29 25h5M29 31h5" stroke="#c0651a" stroke-width="2.400"/>'),
  banco: app('#1f4f86', '#0e2747', '<path d="M24 9l16 8.500v3H8v-3z" fill="#f3c14b"/><path d="M13 24v10M20.300 24v10M27.700 24v10M35 24v10" stroke="#fff" stroke-width="3.600"/><path d="M9 38h30" stroke="#f3c14b" stroke-width="3.600" stroke-linecap="round"/>'),
  radio: app('#ff5a76', '#c81f45', `<path d="M19 33V14l15-3v19" ${L}/><circle cx="15" cy="33" r="4.500" fill="#fff"/><circle cx="30" cy="30" r="4.500" fill="#fff"/>`),
  ajustes: app('#b7bcc4', '#7b828c', '<g fill="#e9ecef"><circle cx="24" cy="24" r="11"/><g stroke="#e9ecef" stroke-width="5" stroke-linecap="round"><path d="M24 9.500v29M9.500 24h29M13.700 13.700l20.600 20.600M34.300 13.700L13.700 34.300"/></g></g><circle cx="24" cy="24" r="6" fill="#6b727c"/>'),
  fone: app('#66e58f', '#1fae4f', '<path d="M15 9.500l5.500 8-3.500 4.500c1.800 4 5 7 9 9l4.500-3.500 8 5.500-2 6c-14 2.500-28.500-12-27-27.500z" fill="#fff"/>'),
};
const FUNDOS = [
  'radial-gradient(120% 60% at 80% 8%,#ffc873 0,transparent 60%),radial-gradient(90% 60% at 10% 45%,#d65a5a 0,transparent 70%),linear-gradient(170deg,#f08a4b,#7c3563 55%,#1d1838)',
  'radial-gradient(110% 50% at 20% 5%,#d6f0ff 0,transparent 60%),linear-gradient(175deg,#69b6e6,#3f8f76 58%,#12352a)',
  'radial-gradient(90% 50% at 85% 20%,#34507e 0,transparent 70%),linear-gradient(170deg,#1b2942,#0a0e18 60%,#1c1330)',
  'radial-gradient(100% 50% at 15% 10%,#fff0c9 0,transparent 60%),linear-gradient(170deg,#e4bd78,#a66a35 55%,#3b2110)',
  'radial-gradient(100% 60% at 90% 90%,#7c2bd9 0,transparent 60%),radial-gradient(90% 60% at 0 20%,#0fb5c9 0,transparent 65%),linear-gradient(#153a8a,#241058)',
];
const FILTROS: [string, string][] = [['Original', 'none'], ['Fim de tarde', 'sepia(.35) saturate(1.5) hue-rotate(-12deg)'], ['Vivo', 'saturate(1.55) contrast(1.1)'], ['Frio', 'saturate(.85) hue-rotate(14deg) brightness(1.06)'], ['Preto e branco', 'grayscale(1) contrast(1.15)']];
const FORMAS: [string, number][] = [['16:9', 16 / 9], ['1:1', 1], ['9:16', 9 / 16]];
const CHAVE = 'ouro-prosa', CHAVE_G = 'ouro-gram';
/** a bio é montada com frases prontas: ninguém escreve o que não deve no perfil que os outros veem */
const CATS = ['Motorista de caminhão', 'Transportadora', 'Carga pesada', 'Viagem longa', 'Carga viva', 'Cegonheiro'];
const BIOS = ['Vivendo na boleia', 'BR é minha casa', 'Saio antes do sol', 'Movido a café preto', 'Chimarrão na mão, pé na tábua', 'Deus me guia na estrada', 'Tudo pela família', 'Carga entregue é palavra cumprida', 'Safra na carreta, sorriso no rosto', 'Do pampa para o Brasil', 'Quem cuida, chega', 'Modão no volume certo', 'Paro só para churrasco', 'Com chuva ou com sol', 'Hoje aqui, amanhã no Pará', 'Frete honesto, amizade certa', 'Devagar também se chega', 'Na estrada desde sempre'];
const reais = (v: number, sinal = false): string => `${v < 0 ? '−' : sinal ? '+' : ''}R$ ${Math.abs(Math.round(v)).toLocaleString('pt-BR')}`;
const GRADE = ['galeria', 'mapa', 'empresa', 'banco', 'radio', 'tempo', 'ajustes'];
/** apito de telefone feito na hora: chamando no Brasil é 425 Hz, 1 s tocando e 4 s quieto; ocupado, 0,25 s e 0,25 s */
function apito(freqs: number[], dur: number, vol = 0.07): void {
  engine.unlock();
  const c = engine.ensure();
  if (!c) return;
  const g = c.createGain(), n = c.currentTime;
  g.gain.setValueAtTime(0, n);
  g.gain.linearRampToValueAtTime(vol, n + 0.012);
  g.gain.setValueAtTime(vol, n + dur - 0.02);
  g.gain.linearRampToValueAtTime(0, n + dur);
  g.connect(engine.sfxIn);
  for (const f of freqs) {
    const o = c.createOscillator();
    o.frequency.value = f;
    o.connect(g);
    o.start(n);
    o.stop(n + dur);
  }
}
/** cada tecla tem os dois tons dela, como no telefone de verdade */
/** chiado de sinal ruim */
function chiado(dur: number, vol = 0.05): void {
  engine.unlock();
  const c = engine.ensure();
  if (!c) return;
  const b = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0);
  // corta e volta, como ligação picotando
  let a = 1;
  for (let i = 0; i < d.length; i++) {
    if (i % 1800 === 0) a = Math.random() < 0.35 ? 0.05 : 0.5 + Math.random() * 0.5;
    d[i] = (Math.random() * 2 - 1) * a;
  }
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = b;
  f.type = 'bandpass';
  f.frequency.value = 1700;
  f.Q.value = 0.6;
  g.gain.value = vol;
  s.connect(f).connect(g).connect(engine.sfxIn);
  s.start();
}
const tecla = (k: string): void => {
  const i = '123456789*0#'.indexOf(k);
  if (i >= 0) apito([[697, 770, 852, 941][Math.floor(i / 3)], [1209, 1336, 1477][i % 3]], 0.12, 0.04);
};
/** uma silhueta nossa para cada frase da bio, na mesma ordem */
const BIOI = [
  svg('<path d="M2 6h12v10H2zM15 9h4l3 4v3h-7z" fill="currentColor"/><circle cx="6.500" cy="17.500" r="2.200" fill="currentColor"/><circle cx="17.500" cy="17.500" r="2.200" fill="currentColor"/>', 1.8),
  svg('<path d="M9 4L4 20M15 4l5 16M12 5v2.500M12 11v3M12 17.500V20"/>', 1.8),
  svg('<path d="M6 16a6 6 0 0112 0z" fill="currentColor"/><path d="M2 19.500h20M12 4v3M4.500 8l2 2M19.500 8l-2 2"/>', 1.8),
  svg('<path d="M5 9h11v6a4 4 0 01-4 4H9a4 4 0 01-4-4z" fill="currentColor"/><path d="M16 10.500h2a2 2 0 010 4.500h-2M8.500 3.500v2.500M12.500 3.500v2.500"/>', 1.8),
  svg('<path d="M6 10h11c1.500 6-1.500 10.500-5.500 10.500S4.500 16 6 10z" fill="currentColor"/><path d="M13 10l5-6.500h2.500"/>', 1.8),
  svg('<path d="M12 3v18M6.500 8.500h11" stroke-width="3"/>', 1.8),
  svg('<circle cx="7" cy="7" r="2.800" fill="currentColor"/><circle cx="17" cy="7" r="2.800" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M2.500 19c0-5 2-7 4.500-7M21.500 19c0-5-2-7-4.500-7M8.500 20c0-3 1.500-4.500 3.500-4.500s3.500 1.500 3.500 4.500"/>', 1.8),
  svg('<path d="M3.500 8L12 3.500 20.500 8v8.500L12 21l-8.500-4.500zM3.500 8l8.500 4.500L20.500 8M12 12.500V21"/>', 1.8),
  svg('<path d="M12 21V6"/><path d="M12 7c-2-1-2-3 0-4.500C14 4 14 6 12 7zM12 12c-3 0-4.500-2-4.500-4.500C10.500 7.500 12 9 12 12zM12 12c3 0 4.500-2 4.500-4.500C13.500 7.500 12 9 12 12zM12 17c-3 0-4.500-2-4.500-4.500 3 0 4.500 1.500 4.500 4.500zM12 17c3 0 4.500-2 4.500-4.500-3 0-4.500 1.500-4.500 4.500z" fill="currentColor" stroke-width="0.500"/>', 1.8),
  svg('<path d="M8 9c-3 0-5-2-5-5 1.500 1.500 3 2 5.500 2h7C18 6 19.500 5.500 21 4c0 3-2 5-5 5l-1 8c-.500 3-5.500 3-6 0z" fill="currentColor"/>', 1.8),
  svg('<path d="M20 7a5 5 0 01-6.500 5.500L7 19a2.100 2.100 0 01-3-3l6.500-6.500A5 5 0 0116 3l-2.500 3 1 2.500 2.500 1z" fill="currentColor"/>', 1.8),
  svg('<path d="M9 17.500V5l10-2v12.500"/><circle cx="6.500" cy="17.500" r="2.700" fill="currentColor"/><circle cx="16.500" cy="15.500" r="2.700" fill="currentColor"/>', 1.8),
  svg('<path d="M3 21L21 3" /><rect x="5.500" y="11" width="6" height="6" rx="1.500" transform="rotate(-45 8.500 14)" fill="currentColor"/><rect x="11.500" y="5" width="6" height="6" rx="1.500" transform="rotate(-45 14.500 8)" fill="currentColor"/>', 1.8),
  svg('<path d="M7 14.500a4 4 0 010-8 5.500 5.500 0 0110.500 1.500 3.300 3.300 0 01-.500 6.500z" fill="currentColor"/><path d="M8 17.500l-1 3M12.500 17.500l-1 3M17 17.500l-1 3"/>', 1.8),
  svg('<path d="M12 21.500C7 16 5 13 5 9.500a7 7 0 0114 0c0 3.500-2 6.500-7 12zM12 7a2.600 2.600 0 100 5.200A2.600 2.600 0 0012 7z" fill="currentColor" fill-rule="evenodd" stroke="none"/>', 1.8),
  svg('<path d="M12 20C5 15 3 12 3 8.500A4.500 4.500 0 0112 7a4.500 4.500 0 019 1.500C21 12 19 15 12 20z" fill="currentColor"/>', 1.8),
  svg('<path d="M8 2.500h8v19H8zM12 5a1.900 1.900 0 100 3.800A1.900 1.900 0 0012 5zM12 10.100a1.900 1.900 0 100 3.800 1.900 1.900 0 000-3.800zM12 15.200a1.900 1.900 0 100 3.800 1.900 1.900 0 000-3.800z" fill="currentColor" fill-rule="evenodd" stroke="none"/>', 1.8),
  svg('<path d="M12 2.500l2.900 6.200 6.800.800-5 4.600 1.300 6.700L12 17.500l-6 3.300 1.300-6.700-5-4.600 6.800-.800z" fill="currentColor"/>', 1.8),
];
const bioLinha = (i: number): string => (BIOS[i] ? `<p class="tl-bl2"><i>${BIOI[i]}</i>${esc(BIOS[i])}</p>` : '');
interface Jeito {
  est: 'padrao' | 'escuro' | 'vidro' | 'tinta';
  cor: number;
  ordem: string[];
  faixa: boolean;
}
interface Rede {
  cat: number;
  bio: number[];
  sigo: number[];
  seg: number[];
}
const DIA = 86400000;
const QRI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.5v2.5H14zM18 18h2v2h-2zM18.5 13.5v1.5M14 19.5h1"/></svg>';
const LEI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5M7 12h10"/></svg>';

export class Telefone {
  private el: HTMLElement | null = null;
  private t!: HTMLElement;
  private tela: Tela = 'casa';
  private foto: Foto | null = null;
  private com: Quem = 'empresa';
  private msgs: Msg[] = [];
  private forma = 1;
  private filtro = 0;
  private zoom = 1;
  private bate = false;
  private tq = 0;
  private urls: string[] = [];
  private vez = 0;
  private origem: DOMRect | null = null;
  private papel = localStorage.getItem('ouro-tel-fundo') ?? '0';
  private papelUrl = '';
  private timers: number[] = [];
  /** mudou o número de mensagens por ler */
  aviso = (_n: number): void => {};
  constructor(private wrap: HTMLElement, private l: Liga) {
    try {
      this.msgs = (JSON.parse(localStorage.getItem(CHAVE) ?? '[]') as Msg[]).filter((m) => m && m.q && m.txt);
    } catch {
      this.msgs = [];
    }
    this.leRede();
    this.leJeito();
  }
  /** como a tela inicial fica: estilo dos ícones, cor da tinta e a ordem deles */
  private j: Jeito = { est: 'padrao', cor: 28, ordem: [...GRADE], faixa: true };
  private leJeito(): void {
    try {
      this.j = { ...this.j, ...(JSON.parse(localStorage.getItem('ouro-tel-jeito') ?? '{}') as Partial<Jeito>) };
    } catch {
      /* de fábrica */
    }
    // aplicativo novo entra no fim; o que saiu some
    this.j.ordem = [...new Set([...this.j.ordem.filter((k) => GRADE.includes(k)), ...GRADE])];
  }
  private gravaJeito(): void {
    try {
      localStorage.setItem('ouro-tel-jeito', JSON.stringify(this.j));
    } catch {
      /* sem espaço */
    }
  }
  private veste(): void {
    this.t.classList.remove('ic-escuro', 'ic-vidro', 'ic-tinta');
    if (this.j.est !== 'padrao') this.t.classList.add(`ic-${this.j.est}`);
    this.t.style.setProperty('--h', String(this.j.cor));
  }
  private r: Rede = { cat: 0, bio: [0, 1], sigo: [], seg: [] };
  private leRede(): void {
    try {
      this.r = { ...this.r, ...(JSON.parse(localStorage.getItem(CHAVE_G) ?? '{}') as Partial<Rede>) };
    } catch {
      /* rede nova */
    }
    if (!this.r.seg.length) this.chega(3);
    const some = (l: number[]) => l.filter((i) => i !== this.l.gente.eu() && i < this.l.gente.n);
    this.r.seg = some(this.r.seg);
    this.r.sigo = some(this.r.sigo);
  }
  private gravaRede(): void {
    try {
      localStorage.setItem(CHAVE_G, JSON.stringify(this.r));
    } catch {
      /* sem espaço */
    }
  }
  /** chegam `n` seguidores novos; devolve quem */
  private chega(n: number): number[] {
    const fora = Array.from({ length: this.l.gente.n }, (_, i) => i).filter((i) => i !== this.l.gente.eu() && !this.r.seg.includes(i));
    const l: number[] = [];
    while (l.length < n && fora.length) l.push(fora.splice(Math.floor(Math.random() * fora.length), 1)[0]);
    this.r.seg.unshift(...l);
    this.gravaRede();
    return l;
  }
  private arroba(nome: string): string {
    return nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '');
  }
  private rg(i: number): string {
    return `<span class="tl-av" data-rg="${i}"></span>`;
  }
  get aberto(): boolean {
    return !!this.el;
  }
  private get novas(): number {
    return this.msgs.filter((m) => m.nova).length;
  }
  private quem(q: Quem): string {
    return this.l.pessoa(q).nome;
  }
  nomeDe(q: Quem): string {
    return this.quem(q);
  }
  private av(q: Quem): string {
    return `<span class="tl-av" data-av="${q}"></span>`;
  }
  private relogio(): string {
    const m = Math.floor(this.l.hora() * 60);
    return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  }
  private guarda(): void {
    if (this.msgs.length > 120) this.msgs.splice(0, this.msgs.length - 120);
    try {
      localStorage.setItem(CHAVE, JSON.stringify(this.msgs));
    } catch {
      /* sem espaço: a conversa fica só na memória */
    }
  }
  private s4 = 4;
  private fila: { q: Quem; txt: string; de?: string }[] = [];
  /** o que ficou esperando o sinal voltar anda agora */
  private voltou(): void {
    const f = this.fila;
    this.fila = [];
    this.pixFila.splice(0).forEach((q, i) => setTimeout(() => {
      const foi = this.l.banco.paga(q.v, q.nome);
      notify(foi ? t('ouro.t.pixAgora', 'Sinal de volta: Pix de {v} para {n} enviado', { v: reais(q.v), n: q.nome }) : t('ouro.t.pixNao', 'O Pix para {n} não saiu: saldo insuficiente', { n: q.nome }), foi ? {} : { icon: 'warning' });
    }, 900 + i * 1200));
    f.forEach((m, i) => setTimeout(() => this.msg(m.q, m.txt, m.de), 700 + i * 900));
    const p = this.msgs.filter((m) => m.presa);
    p.forEach((m, i) => {
      delete m.presa;
      this.pergunta(m.q, m.txt, i * 900);
    });
    if (p.length) {
      this.guarda();
      if (this.el && this.tela === 'conversa') this.baloes();
    }
  }
  /** a pessoa responde; com sinal fraco demora bem mais, e chega mesmo com o aparelho guardado */
  private pergunta(q: Quem, txt: string, mais = 0): void {
    const ms = (this.s4 > 2 ? 1700 : 7000) + mais;
    const de = q === 'grupo' ? this.l.pessoa('colega').nome : undefined;
    setTimeout(() => this.msg(q, this.l.responde(q, txt), de), ms);
  }
  msg(q: Quem, txt: string, de?: string): void {
    if (!this.l.sinal()) return void this.fila.push({ q, txt, de });
    const vendo = !!this.el && this.tela === 'conversa' && this.com === q;
    this.msgs.push({ q, txt, hora: this.relogio(), nova: !vendo, de });
    this.guarda();
    this.aviso(this.novas);
    if (!this.el) return;
    if (vendo) return this.baloes();
    if (this.tela === 'prosa') return void this.vai('prosa');
    const b = this.t.querySelector('.tl-a[data-app=prosa]');
    if (b) (b.querySelector('u') ?? b.appendChild(document.createElement('u'))).textContent = String(this.novas);
    if (!this.j.faixa) return;
    // faixa no alto do aparelho; o toque abre a conversa
    const f = document.createElement('button');
    f.className = 'tl-nt tl-bn';
    f.innerHTML = `<i>${APP.prosa}</i><p><b>${esc(this.quem(q))}</b>${esc(txt)}</p>`;
    f.onclick = () => (f.remove(), (this.com = q), void this.vai('conversa', 'frente'));
    this.el.querySelector('.tl-bn')?.remove();
    this.el.querySelector('.tl-q')!.appendChild(f);
    setTimeout(() => f.remove(), 4200);
  }
  troca(): void {
    if (this.el) return this.fecha();
    const el = (this.el = document.createElement('div'));
    el.className = 'tl';
    el.setAttribute('data-touch-ignore', '');
    el.innerHTML = `<style>${CSS}</style><div class="tl-q"><div class="tl-i"></div></div>`;
    // o dedo no telefone não gira a câmera nem o volante; a letra digitada não dirige
    for (const e of ['pointerdown', 'pointermove', 'touchstart', 'touchmove', 'wheel', 'keydown', 'keyup']) el.addEventListener(e, (q) => q.stopPropagation(), { passive: true });
    // desenhado em 204×392 e encolhido para caber no alto, à esquerda do automático e acima dos pedais
    el.style.setProperty('--k', String(Math.min(1.1, (this.wrap.clientHeight * 0.79) / 392)));
    this.wrap.appendChild(el);
    void this.vai(this.novas ? 'bloqueio' : 'casa');
    if (this.papel.startsWith('f')) void this.carregaPapel();
  }
  private async carregaPapel(): Promise<void> {
    const f = (await usa('readonly', (s) => s.get(+this.papel.slice(1))).catch(() => undefined)) as Foto | undefined;
    if (!f || !this.el) return void (f ? 0 : (this.papel = '0'));
    this.papelUrl ||= URL.createObjectURL(f.img);
    if (this.tela === 'casa' || this.tela === 'bloqueio') this.t.style.background = this.fundo();
  }
  private fundo(): string {
    return this.papel.startsWith('f') && this.papelUrl ? `linear-gradient(rgba(0,0,0,.12),rgba(0,0,0,.3)),url(${this.papelUrl}) center/cover` : FUNDOS[+this.papel || 0] ?? FUNDOS[0];
  }
  fecha(): void {
    if (this.qrVirado) (this.qrVirado = null), this.l.qr?.mostra(false);
    this.corta?.();
    this.corta = undefined;
    // guardou o aparelho com ele tocando: conta como recusada
    if (this.toca && this.el && this.tela === 'ligacao') this.recusa(false);
    this.vez++;
    this.timers.forEach(clearTimeout);
    this.solta(this.urls);
    this.urls = [];
    if (this.papelUrl) URL.revokeObjectURL(this.papelUrl);
    this.papelUrl = '';
    this.el?.remove();
    this.el = null;
  }
  private solta(l: string[]): void {
    l.forEach((u) => URL.revokeObjectURL(u));
  }
  private url(b: Blob): string {
    const u = URL.createObjectURL(b);
    this.urls.push(u);
    return u;
  }
  private depois(ms: number, f: () => void): void {
    const v = this.vez;
    this.timers.push(window.setTimeout(() => v === this.vez && this.el && f(), ms));
  }
  /** põe a tela nova e anima a passagem */
  private pinta(corpo: string, anda: Anda, o: { classe?: string; fundo?: string } = {}): void {
    const q = this.el!.querySelector('.tl-q') as HTMLElement;
    const velha = q.querySelector<HTMLElement>('.tl-t:not(.sai)');
    const n = document.createElement('div');
    n.className = `tl-t ${o.classe ?? ''}`;
    if (o.fundo) n.style.background = o.fundo;
    n.innerHTML = `<div class="tl-s"><span data-hora>${this.relogio()}</span><span><i class="tl-si" data-s="${this.s4}">${I.sinal}</i>${I.pilha}</span></div>${corpo}<div class="tl-n" data-touch-ignore></div>`;
    if (anda === 'fecha' || anda === 'tras') q.prepend(n);
    else q.appendChild(n);
    this.t = n;
    n.querySelectorAll<HTMLElement>('[data-rosto]').forEach((s) => {
      const r = this.l.rosto(96);
      if (r) s.replaceChildren(r);
    });
    n.querySelectorAll<HTMLElement>('[data-rg]').forEach((s) => s.replaceChildren(this.l.gente.foto(+s.dataset.rg!, 96)));
    n.querySelectorAll<HTMLElement>('[data-av]').forEach((s) => s.replaceChildren(this.l.pessoa(s.dataset.av as Quem).foto(96)));
    this.gesto(n.querySelector('.tl-n')!);
    if (!velha) return;
    velha.classList.add('sai');
    velha.style.pointerEvents = 'none';
    const r = q.getBoundingClientRect(), i = this.origem, k = r.width / q.offsetWidth;
    const pos = i ? `translate(${(i.x + i.width / 2 - r.x - r.width / 2) / k}px,${(i.y + i.height / 2 - r.y - r.height / 2) / k}px) scale(${i.width / r.width},${i.height / r.height})` : 'scale(.5)';
    const op = { duration: 300, easing: 'cubic-bezier(.3,.85,.25,1)' };
    let a: Animation | null = null;
    if (anda === 'abre') a = n.animate([{ transform: pos, borderRadius: '60px', opacity: 0.2 }, { opacity: 1, offset: 0.35 }, { transform: 'none', borderRadius: '25px' }], op);
    else if (anda === 'fecha') a = velha.animate([{ transform: 'none', borderRadius: '25px' }, { opacity: 1, offset: 0.6 }, { transform: pos, borderRadius: '60px', opacity: 0 }], op);
    else if (anda === 'frente') a = n.animate([{ transform: 'translateX(100%)' }, { transform: 'none' }], op);
    else if (anda === 'tras') a = velha.animate([{ transform: 'none' }, { transform: 'translateX(100%)' }], op);
    if (a) a.onfinish = () => velha.remove();
    else velha.remove();
  }
  /** barra de baixo: toque ou puxada para cima volta ao início; no início, guarda o aparelho */
  private gesto(b: HTMLElement): void {
    let y = 0, on = false;
    b.onpointerdown = (e) => {
      on = true;
      y = e.clientY;
      b.setPointerCapture(e.pointerId);
    };
    b.onpointermove = (e) => {
      if (!on || this.tela === 'casa') return;
      const k = Math.min(1, Math.max(0, (y - e.clientY) / 160));
      this.t.style.transform = `translateY(${-k * 40}px) scale(${1 - k * 0.35})`;
      this.t.style.borderRadius = `${k * 60}px`;
    };
    b.onpointerup = b.onpointercancel = () => {
      if (!on) return;
      on = false;
      sfx.click();
      this.t.style.transform = '';
      if (this.tela === 'casa') this.fecha();
      else void this.vai('casa', 'fecha');
    };
  }
  private toque(s: string, f: (b: HTMLElement) => void): void {
    this.t.querySelectorAll<HTMLElement>(s).forEach((b) => (b.onclick = () => (sfx.click(), f(b))));
  }
  private topo(titulo: string, volta: Tela | null, extra = ''): string {
    return `<div class="tl-h">${volta ? `<button data-volta="${volta}" aria-label="${esc(t('ouro.t.volta', 'Voltar'))}">${I.volta}</button>` : ''}<span>${esc(titulo)}</span>${extra}</div>`;
  }
  private async vai(tela: Tela, anda: Anda = 'nada'): Promise<void> {
    if (!this.el) return;
    this.falando = false;
    this.corta?.();
    this.corta = undefined;
    const vez = ++this.vez;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    let fotos: Foto[] = [];
    if (['galeria', 'gram', 'perfil', 'camera', 'story', 'papel'].includes(tela)) {
      fotos = ((await usa('readonly', (s) => s.getAll()).catch(() => [])) as Foto[]).reverse();
      if (vez !== this.vez || !this.el) return;
    }
    const velhas = this.urls;
    this.urls = [];
    setTimeout(() => this.solta(velhas), 500);
    this.tela = tela;
    const posts = fotos.filter((q) => q.post).sort((a, b) => b.post!.quando - a.post!.quando);
    ({
      bloqueio: () => this.bloqueio(anda),
      casa: () => this.casa(anda),
      camera: () => this.camera(anda, fotos[0]),
      galeria: () => this.galeria(anda, fotos),
      foto: () => this.vefoto(anda),
      edita: () => this.edita(anda),
      gram: () => this.gram(anda, posts),
      perfil: () => this.perfil(anda, posts),
      bio: () => this.bio(anda),
      avatar: () => (this.pinta(`${this.topo(t('ouro.t.suaFoto', 'Sua foto'), 'bio')}<div class="tl-c" data-ef></div>`, anda), this.l.editaFoto!(this.t.querySelector<HTMLElement>('[data-ef]')!)),
      pessoas: () => this.pessoas(anda),
      alguem: () => this.alguem(anda),
      banco: () => this.banco(anda),
      extrato: () => this.extrato(anda),
      pix: () => this.pix(anda),
      receber: () => this.receber(anda),
      ler: () => this.ler(anda),
      valor: () => this.valor(anda),
      recibo: () => this.recibo(anda),
      story: () => this.story(anda, posts),
      prosa: () => this.prosa(anda),
      ligacoes: () => this.ligacoes(anda),
      teclado: () => this.teclado(anda),
      naoexiste: () => this.naoExiste(anda),
      conversa: () => this.conversa(anda),
      ligacao: () => this.ligacao(anda),
      mapa: () => {
        this.pinta(`${this.topo(t('ouro.t.mapa', 'Mapa'), null)}<canvas width="696" height="453" style="flex:none;display:block;width:100%"></canvas><div class="tl-c" style="padding-top:8px" data-lista></div>`, anda);
        this.tq = 0;
      },
      tempo: () => this.tempo(anda),
      empresa: () => this.pinta(`${this.topo(t('ouro.t.empresa', 'Empresa'), null)}<div class="tl-c">${this.linhas(this.l.empresa())}</div>`, anda),
      ajustes: () => this.ajustes(anda),
      papel: () => this.papeis(anda, fotos),
    })[tela]();
    this.toque('[data-volta]', (b) => void this.vai(b.dataset.volta as Tela, 'tras'));
  }
  private bloqueio(anda: Anda): void {
    const n = this.msgs.filter((m) => m.nova).slice(-2).reverse();
    this.pinta(`<div class="tl-lk">${esc(this.l.lugar())}<big>${this.relogio()}</big></div><div style="margin-top:6px">${n.map((m) => `<button class="tl-nt" data-q="${m.q}"><i>${APP.prosa}</i><p><b>${esc(this.quem(m.q))}</b>${esc(m.txt)}</p></button>`).join('')}</div><div class="tl-lb"><button data-app="prosa" aria-label="${esc(t('ouro.t.msgs', 'Mensagens'))}">${I.envia}</button><button data-app="camera" aria-label="${esc(t('ouro.t.camera', 'Câmera'))}">${I.camera}</button></div>`, anda, { fundo: this.fundo() });
    this.toque('[data-q]', (b) => ((this.com = b.dataset.q as Quem), (this.origem = b.getBoundingClientRect()), void this.vai('conversa', 'abre')));
    this.toque('[data-app]', (b) => ((this.origem = b.getBoundingClientRect()), void this.vai(b.dataset.app as Tela, 'abre')));
  }
  private ceuCor(w: Tempo): string {
    const noite = this.l.hora() < 5.8 || this.l.hora() > 18.8;
    const [a, b] = noite ? ['#1b2a4d', '#3a4a74'] : w.ceu === 'sol' ? ['#2b86dd', '#7cc0f3'] : ['#5f7488', '#9db0bf'];
    return `--c1:${a};--c2:${b}`;
  }
  private horas(w: Tempo): string {
    return `<div class="tl-hs">${w.horas.map((h) => `<div>${String(h.h).padStart(2, '0')}h<i>${ceu(h.ceu)}</i>${h.graus}°</div>`).join('')}</div>`;
  }
  private casa(anda: Anda): void {
    const w = this.l.tempo();
    const a = (k: string, n: string, u = 0) => `<button class="tl-a" data-app="${k}" aria-label="${esc(n)}"><i>${APP[k]}</i>${n ? `<span>${esc(n)}</span>` : ''}${u ? `<u>${u}</u>` : ''}</button>`;
    const nomes: Record<string, string> = { galeria: t('ouro.t.fotos', 'Fotos'), mapa: t('ouro.t.mapa', 'Mapa'), empresa: t('ouro.t.empresa', 'Empresa'), banco: 'TruckBank', radio: t('ouro.t.radio', 'Rádio'), tempo: t('ouro.t.tempo', 'Tempo'), ajustes: t('ouro.t.ajustes', 'Ajustes') };
    const semNome = (k: string, n: string, u = 0) => a(k, n, u).replace(/<span>.*?<\/span>/, '');
    this.pinta(
      `<button class="tl-w" style="${this.ceuCor(w)}" data-app="tempo"><div><span>${esc(w.lugar)}<big>${w.graus}°</big></span><small>${esc(NOMECEU(w.ceu))}</small></div>${this.horas(w)}</button>
<div class="tl-g">${this.j.ordem.map((k) => a(k, nomes[k])).join('')}</div>
<div class="tl-d">${semNome('fone', t('ouro.t.ligar', 'Ligar'))}${semNome('prosa', 'TruckZap', this.novas)}${semNome('gram', 'TruckGran')}${semNome('camera', t('ouro.t.camera', 'Câmera'))}</div>`,
      anda,
      { fundo: this.fundo() },
    );
    this.veste();
    // segurar em qualquer ponto da tela inicial abre a arrumação
    {
      let h = 0, x = 0, y = 0;
      const T = this.t, solta = () => clearTimeout(h);
      T.onpointerdown = (e) => ((x = e.clientX), (y = e.clientY), solta(), (h = window.setTimeout(() => this.t === T && this.arruma(), 520)));
      T.onpointermove = (e) => Math.hypot(e.clientX - x, e.clientY - y) > 9 && solta();
      T.onpointerup = T.onpointercancel = solta;
    }
    this.toque('[data-app]', (b) => {
      const k = b.dataset.app!;
      if (this.t.classList.contains('ed')) return;
      this.origem = (b.querySelector('i') && !b.classList.contains('tl-w') ? b.querySelector('i')! : b).getBoundingClientRect();
      if (k === 'radio') return this.fecha(), this.l.radio();
      void this.vai(k === 'fone' ? 'ligacoes' : (k as Tela), 'abre');
    });
  }
  // ----- Prosa
  private filtroP = 'todas';
  private abas(k: 'prosa' | 'ligacoes'): string {
    const n = this.novas;
    return `<div class="tl-nv tl-ab"><button data-ab="ligacoes" class="${k === 'ligacoes' ? 'on' : ''}">${I.fone}<span>${esc(t('ouro.t.ligacoes', 'Ligações'))}</span></button><button data-ab="prosa" class="${k === 'prosa' ? 'on' : ''}">${I.balao}<span>${esc(t('ouro.t.conversas', 'Conversas'))}</span>${n ? `<u>${n}</u>` : ''}</button><button data-ab="perfil"><span class="tl-av" data-rosto></span><span>${esc(t('ouro.t.voce', 'Você'))}</span></button></div>`;
  }
  private trocaAba(k: Tela): void {
    this.toque('[data-ab]', (b) => b.dataset.ab !== k && void this.vai(b.dataset.ab as Tela));
  }
  private prosa(anda: Anda): void {
    this.pinta(
      `<div class="tl-h tl-hc"><button data-cam aria-label="${esc(t('ouro.t.camera', 'Câmera'))}">${I.camera}</button><span class="tl-zp">TruckZap</span><button class="v" data-nova aria-label="${esc(t('ouro.t.novaC', 'Nova conversa'))}">${I.mais}</button></div><label class="tl-bu"><i>${I.busca}</i><input placeholder="${esc(t('ouro.t.busca', 'Pesquisar'))}"></label><div class="tl-ch tl-fi"></div><div class="tl-c tl-li" style="padding-bottom:58px"></div>${this.abas('prosa')}`,
      anda,
    );
    const campo = this.t.querySelector('input')!, lista = this.t.querySelector('.tl-li')!, fi = this.t.querySelector('.tl-fi')!;
    const mostra = () => {
      const l = TODOS.map((q) => {
        const m = this.msgs.filter((e) => e.q === q);
        return { q, u: m[m.length - 1], n: m.filter((e) => e.nova).length, nome: this.quem(q), i: this.msgs.lastIndexOf(m[m.length - 1]) };
      }).sort((a, b) => b.i - a.i);
      const lidas = l.filter((e) => e.n).length, b = campo.value.trim().toLowerCase();
      if (this.filtroP === 'novas' && !lidas) this.filtroP = 'todas';
      fi.innerHTML = [['todas', t('ouro.t.todas', 'Todas')], ['novas', `${t('ouro.t.naoLidas', 'Não lidas')}${lidas ? ` ${lidas}` : ''}`], ['grupos', t('ouro.t.grupos', 'Grupos')]].map(([k, n]) => `<button data-fp="${k}" class="${k === this.filtroP ? 'vd' : ''}">${esc(n)}</button>`).join('');
      const v = l.filter((e) => (this.filtroP === 'novas' ? e.n : this.filtroP === 'grupos' ? e.q === 'grupo' : true) && (!b || `${e.nome} ${this.msgs.filter((m) => m.q === e.q).map((m) => m.txt).join(' ')}`.toLowerCase().includes(b)));
      lista.innerHTML = v.map(({ q, u, n, nome }) => `<button class="tl-z" data-q="${q}">${this.av(q)}<div><b>${esc(nome)}</b><p>${u ? `${u.fone ? `<i>${I.fone}</i>` : u.eu ? `<i class="ld">${u.presa ? I.relogio : I.lido}</i>` : ''}${esc(`${u.de ? `${u.de}: ` : ''}${u.txt}`)}` : esc(t('ouro.t.comeca', 'Toque para conversar'))}</p></div><span class="${n ? 'n' : ''}">${u?.hora ?? ''}${n ? `<u>${n}</u>` : ''}</span></button>`).join('') || `<p class="tl-x">${esc(t('ouro.t.nada', 'Nada encontrado.'))}</p>`;
      lista.querySelectorAll<HTMLElement>('[data-av]').forEach((s) => s.replaceChildren(this.l.pessoa(s.dataset.av as Quem).foto(96)));
      this.toque('[data-q]', (e) => ((this.com = e.dataset.q as Quem), void this.vai('conversa', 'frente')));
      this.toque('[data-fp]', (e) => ((this.filtroP = e.dataset.fp!), mostra()));
    };
    mostra();
    campo.oninput = mostra;
    this.toque('[data-cam]', () => void this.vai('camera', 'frente'));
    this.toque('[data-nova]', () => ((this.filtroP = 'todas'), (campo.value = ''), mostra(), campo.focus()));
    this.trocaAba('prosa');
  }
  private ligacoes(anda: Anda): void {
    const l = this.msgs.filter((m) => m.fone).reverse().slice(0, 12);
    const linha = (q: Quem, s: string, h = '') => `<button class="tl-z" data-q="${q}">${this.av(q)}<div><b>${esc(this.quem(q))}</b><p>${s}</p></div><span>${h}<i class="tl-fo">${I.fone}</i></span></button>`;
    this.pinta(
      `<div class="tl-h tl-hc"><span>${esc(t('ouro.t.ligacoes', 'Ligações'))}</span><button class="v" data-tec aria-label="${esc(t('ouro.t.teclado', 'Teclado'))}">${I.teclas}</button></div><div class="tl-c tl-li" style="padding-bottom:58px">${l.length ? `<h4>${esc(t('ouro.t.recentes', 'Recentes'))}</h4>${l.map((m) => linha(m.q, esc(m.txt), m.hora)).join('')}` : ''}<h4>${esc(t('ouro.t.contatos', 'Contatos'))}</h4>${TODOS.filter((q) => q !== 'grupo').map((q) => linha(q, this.numero(q))).join('')}</div>${this.abas('ligacoes')}`,
      anda,
    );
    this.toque('[data-q]', (b) => ((this.com = b.dataset.q as Quem), void this.vai('ligacao', 'frente')));
    this.toque('[data-tec]', () => void this.vai('teclado', 'frente'));
    this.trocaAba('ligacoes');
  }
  private numero(q: Quem): string {
    return `9970-10${String(12 + TODOS.indexOf(q) * 13).padStart(2, '0')}`;
  }
  private discado = '';
  private teclado(anda: Anda): void {
    this.discado = '';
    prepara('fone-errado');
    this.pinta(`${this.topo(t('ouro.t.teclado', 'Teclado'), 'ligacoes')}<div class="tl-nd"><b></b><small></small></div><div class="tl-td">${'123456789*0#'.split('').map((k) => `<button data-k="${k}">${k}</button>`).join('')}<i></i><button class="a" data-lg aria-label="${esc(t('ouro.t.ligar', 'Ligar'))}">${I.fone}</button><button class="x" data-ap aria-label="${esc(t('ouro.t.apaga', 'Apagar'))}">${I.apaga}</button></div>`, anda);
    const b = this.t.querySelector('.tl-nd b')!, n = this.t.querySelector('.tl-nd small')!;
    const dono = () => TODOS.find((q) => q !== 'grupo' && this.numero(q).replace('-', '') === this.discado) ?? (/^19[0-3]$/.test(this.discado) ? 'socorro' : undefined);
    const poe = () => {
      const d = this.discado, q = dono();
      b.textContent = d.length > 4 ? `${d.slice(0, d.length > 8 ? 5 : 4)}-${d.slice(d.length > 8 ? 5 : 4)}` : d;
      n.textContent = q ? this.quem(q) : '';
    };
    this.t.querySelectorAll<HTMLElement>('[data-k]').forEach((k) => (k.onpointerdown = () => {
      if (this.discado.length >= 11) return;
      tecla(k.dataset.k!);
      this.discado += k.dataset.k!;
      poe();
    }));
    this.toque('[data-ap]', () => ((this.discado = this.discado.slice(0, -1)), poe()));
    this.toque('[data-lg]', () => {
      if (!this.discado) return;
      const q = dono();
      if (q) return void ((this.com = q), void this.vai('ligacao', 'frente'));
      void this.vai('naoexiste', 'frente');
    });
  }
  /** discou errado: a gravação da operadora */
  private naoExiste(anda: Anda): void {
    this.pinta(`<span class="tl-av" style="--c:#39414a">${I.gente}</span><b style="font-size:16px">${esc(this.discado)}</b><span data-st>${esc(t('ouro.t.chamando', 'Chamando…'))}</span><p></p><div class="tl-bl"><div><button class="r" data-fim>${I.fone}</button>${esc(t('ouro.t.desliga', 'Encerrar'))}</div></div>`, anda, { classe: 'tl-lg' });
    const r = t('ouro.t.numErrado', 'O número que você ligou não recebe chamadas ou não existe.');
    this.toque('[data-fim]', () => void this.vai('teclado', 'tras'));
    this.depois(1800, () => {
      this.t.querySelector('[data-st]')!.textContent = t('ouro.t.gravacao', 'Mensagem da operadora');
      this.t.querySelector('p')!.textContent = r;
      // os três tons que vêm antes da gravação
      [950, 1400, 1800].forEach((f, i) => this.depois(i * 330, () => apito([f], 0.32, 0.05)));
      this.depois(1150, () => this.clipe('fone-errado'));
    });
    this.depois(9500, () => void this.vai('teclado', 'tras'));
  }
  private baloes(digita = false): void {
    const c = this.t.querySelector('.tl-cv');
    if (!c) return;
    const m = this.msgs.filter((e) => e.q === this.com);
    c.innerHTML = m.map((e, i) => `<p class="${e.eu ? 'eu' : ''}" ${i < m.length - 1 ? 'style="animation:none"' : ''}>${e.de ? `<b>${esc(e.de)}</b>` : ''}${e.fone ? `<i>${I.fone}</i>` : ''}${esc(e.txt)}<small class="${e.eu && m.slice(i).some((r) => !r.eu) ? 'l' : ''}">${e.hora}${e.eu ? (e.presa ? I.relogio : I.lido) : ''}</small></p>`).join('') + (digita ? '<p class="dg">•••</p>' : '');
    if (!this.s4) c.insertAdjacentHTML('beforeend', `<div class="tl-ss">${esc(t('ouro.t.semSinalMsg', 'Sem sinal neste trecho. A mensagem sai quando voltar. O PX continua funcionando.'))}</div>`);
    c.scrollTop = c.scrollHeight;
  }
  private conversa(anda: Anda): void {
    const q = this.com;
    this.msgs.forEach((m) => m.q === q && delete m.nova);
    this.guarda();
    this.aviso(this.novas);
    const pronto = q === 'empresa' ? [t('ouro.t.q1', 'Quanto falta?'), t('ouro.t.q2', 'Quanto paga?'), t('ouro.t.q3', 'Como está a carga?')] : q === 'cliente' ? [t('ouro.t.q4', 'Estou chegando'), t('ouro.t.q5', 'Vou atrasar'), t('ouro.t.q6', 'A carga está bem')] : q === 'grupo' || q === 'colega' ? [t('ouro.t.q9', 'Como está a estrada?'), t('ouro.t.q10', 'Vai chover?'), t('ouro.t.q7', 'Onde tem posto?')] : q === 'oficina' ? [t('ouro.t.q8', 'Bati o caminhão'), t('ouro.t.q11', 'Como está o caminhão?')] : [t('ouro.t.q7', 'Onde tem posto?'), t('ouro.t.q8', 'Bati o caminhão')];
    this.pinta(`<div class="tl-h"><button data-volta="prosa" aria-label="${esc(t('ouro.t.volta', 'Voltar'))}">${I.volta}</button>${this.av(q)}<span>${esc(this.quem(q))}</span>${q === 'grupo' ? '' : `<button data-liga aria-label="${esc(t('ouro.t.ligar', 'Ligar'))}">${I.fone}</button>`}</div><div class="tl-c tl-cv"></div><div class="tl-ch">${pronto.map((p) => `<button data-p>${esc(p)}</button>`).join('')}</div><form class="tl-in"><input maxlength="140" enterkeyhint="send" placeholder="${esc(t('ouro.t.escreve', 'Mensagem'))}"><button aria-label="${esc(t('ouro.t.envia', 'Enviar'))}">${I.envia}</button></form>`, anda);
    this.baloes();
    const envia = (txt: string) => {
      if (!txt) return;
      const presa = !this.l.sinal();
      this.msgs.push({ q, eu: true, txt, hora: this.relogio(), presa });
      this.guarda();
      this.baloes();
      if (presa) return;
      this.depois(500, () => this.baloes(true));
      this.pergunta(q, txt);
    };
    this.toque('[data-p]', (b) => envia(b.textContent!));
    this.toque('[data-liga]', () => void this.vai('ligacao', 'frente'));
    const f = this.t.querySelector('form')!;
    f.onsubmit = (e) => {
      e.preventDefault();
      const i = f.querySelector('input')!;
      envia(i.value.trim());
      i.value = '';
    };
  }
  // ----- ligação: a que a pessoa faz e a que chega
  private cobrar = false;
  private toca: { q: Quem; txt: string; fim(): void } | null = null;
  private atendeu = '';
  /** alguém liga. Com o aparelho guardado sobe um cartão; aberto, vira a tela de chamada */
  chama(q: Quem, txt: string, cobrar = false): void {
    if (!this.l.sinal()) return void this.msg(q, txt);
    if (this.toca || (this.el && this.tela === 'ligacao')) return void this.msg(q, txt);
    this.cobrar = cobrar;
    let n = 0;
    const toque = () => {
      sfx.ding();
      setTimeout(() => this.toca && sfx.ding(), 260);
      tap('heavy');
      // 8 toques sem ninguém atender: vira chamada perdida
      if (++n > 8) this.recusa(true);
    };
    const id = window.setInterval(toque, 2000);
    const botoes = `<button class="r" data-nao aria-label="${esc(t('ouro.t.recusar', 'Recusar'))}">${I.fone}</button><button class="a" data-sim aria-label="${esc(t('ouro.t.aceitar', 'Aceitar'))}">${I.fone}</button>`;
    const c = document.createElement('div');
    c.className = 'tl-cl';
    c.setAttribute('data-touch-ignore', '');
    c.innerHTML = `<style>${CSS}</style>${this.av(q)}<div><b>${esc(this.quem(q))}</b><span>${esc(t('ouro.t.ligando', 'Ligando para você…'))}</span></div>${botoes}`;
    c.querySelector('.tl-av')!.replaceChildren(this.l.pessoa(q).foto(96));
    for (const e of ['pointerdown', 'pointermove', 'touchstart', 'touchmove']) c.addEventListener(e, (x) => x.stopPropagation(), { passive: true });
    c.querySelector<HTMLElement>('[data-nao]')!.onclick = () => this.recusa(false);
    c.querySelector<HTMLElement>('[data-sim]')!.onclick = () => this.atende();
    this.toca = { q, txt, fim: () => (clearInterval(id), c.remove()) };
    if (this.el) {
      this.com = q;
      void this.vai('ligacao', 'abre');
    } else this.wrap.appendChild(c);
    toque();
  }
  /** o que cada um tem a dizer agora */
  assunto(q: Quem): string {
    return this.l.responde(q, q === 'empresa' ? 'falta' : q === 'colega' ? 'estrada' : 'chegando');
  }
  private recusa(perdida: boolean): void {
    const c = this.toca;
    if (!c) return;
    c.fim();
    this.toca = null;
    this.msgs.push({ q: c.q, fone: true, txt: perdida ? t('ouro.t.perdida', 'Ligação perdida') : t('ouro.t.recusada', 'Ligação recusada'), hora: this.relogio(), nova: perdida });
    this.guarda();
    if (this.el && this.tela === 'ligacao') void this.vai('casa', 'fecha');
    // quem não foi atendido escreve o que queria dizer
    setTimeout(() => this.msg(c.q, c.txt), 2500);
  }
  private atende(): void {
    const c = this.toca;
    if (!c) return;
    c.fim();
    this.toca = null;
    this.com = c.q;
    this.atendeu = c.txt;
    if (!this.el) this.troca();
    void this.vai('ligacao', 'nada');
  }
  private falando = false;
  private corta: (() => void) | undefined;
  /** gravação de telefone: para na hora quando desliga */
  private clipe(n: string): void {
    this.corta?.();
    this.corta = toca(n, 0.8, 1);
  }
  private cai(): void {
    this.falando = false;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    const st = this.t.querySelector('[data-st]'), p = this.t.querySelector('p');
    if (st) st.textContent = t('ouro.t.caiu', 'A ligação caiu');
    if (p) p.textContent = t('ouro.t.semNet2', 'Sem sinal neste trecho.');
    this.depois(2600, () => void this.vai('casa', 'fecha'));
  }
  private destino = Math.floor(Math.random() * 5);
  private semResposta(q: Quem, st: Element, p: Element): void {
    const acaba = (seg: number) => this.depois(seg, () => void this.vai('casa', 'fecha'));
    const muda = (ms: number, a: string, b = '') => this.depois(ms, () => ((st.textContent = a), (p.textContent = b)));
    const poe = (txt: string) => ((this.msgs[this.msgs.length - 1].txt = txt), this.guarda());
    const escreve = (l: string[], ms: number) => setTimeout(() => this.msg(q, l[Math.floor(Math.random() * l.length)]), ms);
    const tu = (vezes: number) => {
      for (let i = 0; i < vezes; i++) this.depois(700 + i * 5000, () => this.clipe('fone-toque'));
    };
    muda(1500, t('ouro.t.tocando', 'Tocando…'));
    switch (this.l.sinal() ? [0, 1, 3, 4][this.destino++ % 4] : 2) {
      case 0:
        // toca até cair
        tu(4);
        poe(t('ouro.t.naoAtendeu', 'Não atendeu'));
        muda(18500, t('ouro.t.naoAtendeu', 'Não atendeu'));
        return acaba(20500);
      case 1:
        // recusa e manda uma desculpa por escrito
        tu(2);
        poe(t('ouro.t.recusou', 'Recusou a chamada'));
        muda(7200, t('ouro.t.recusou', 'Recusou a chamada'));
        escreve([t('ouro.t.d1', 'Agora não posso falar, estou em reunião. Escreve aí.'), t('ouro.t.d2', 'Estou dirigindo, depois te ligo.'), t('ouro.t.d3', 'Estou no meio do almoço, me manda por escrito.'), t('ouro.t.d4', 'Aqui está um barulho danado, escreve que eu leio.')], 11000);
        return acaba(9200);
      case 2:
        // some o sinal no meio do nada
        this.depois(3200, () => chiado(2.6));
        muda(3200, t('ouro.t.conectando', 'Conectando…'));
        muda(6200, t('ouro.t.reconecta', 'Reconectando…'), t('ouro.t.fraco', 'Sinal fraco neste trecho.'));
        muda(10200, t('ouro.t.caiu', 'A ligação caiu'), t('ouro.t.semNet', 'Sem conexão com a internet.'));
        poe(t('ouro.t.semSinal', 'Sem sinal'));
        return acaba(12600);
      case 3: {
        tu(2);
        const r = t('ouro.t.caixa', 'Sua chamada está sendo encaminhada para a caixa postal e estará sujeita a cobrança após o sinal.');
        muda(9000, t('ouro.t.caixaP', 'Caixa postal'), r);
        this.depois(9000, () => this.clipe('fone-caixa'));
        poe(t('ouro.t.caixaP', 'Caixa postal'));
        this.depois(15100, () => apito([1000], 0.5));
        return acaba(16500);
      }
      default:
        muda(2600, t('ouro.t.ocupado', 'Ocupado'), t('ouro.t.outraLig', 'Está em outra ligação.'));
        for (let i = 0; i < 7; i++) this.depois(2600 + i * 500, () => apito([425], 0.25));
        poe(t('ouro.t.ocupado', 'Ocupado'));
        return acaba(6200);
    }
  }
  private ligacao(anda: Anda): void {
    prepara('fone-toque', 'fone-cobrar', 'fone-caixa', 'fone-errado');
    const q = this.com, c = this.quem(q), topo = (s: string) => `${this.av(q)}<b style="font-size:16px">${esc(c)}</b><span data-st>${esc(s)}</span>`;
    if (this.toca) {
      this.pinta(`${topo(t('ouro.t.ligando', 'Ligando para você…'))}<div class="tl-bl"><div><button class="r" data-nao>${I.fone}</button>${esc(t('ouro.t.recusar', 'Recusar'))}</div><div><button class="a" data-sim>${I.fone}</button>${esc(t('ouro.t.aceitar', 'Aceitar'))}</div></div>`, anda, { classe: 'tl-lg toca' });
      this.toque('[data-nao]', () => this.recusa(false));
      this.toque('[data-sim]', () => this.atende());
      return;
    }
    const recebida = this.atendeu;
    this.atendeu = '';
    this.msgs.push({ q, eu: !recebida, fone: true, txt: recebida ? t('ouro.t.recebida', 'Ligação recebida') : t('ouro.t.voz', 'Ligação de voz'), hora: this.relogio() });
    this.guarda();
    const F = q === 'empresa' ? [t('ouro.t.q1', 'Quanto falta?'), t('ouro.t.q3', 'Quanto vai pagar?')] : q === 'cliente' ? [t('ouro.t.q4', 'Estou chegando'), t('ouro.t.q6', 'A carga está bem')] : q === 'colega' ? [t('ouro.t.q9', 'Como está a estrada?'), t('ouro.t.q10', 'Vai chover?')] : [t('ouro.t.q8', 'Bati o caminhão'), t('ouro.t.q7', 'Onde tem posto?')];
    this.pinta(
      `${topo(recebida ? '00:00' : t('ouro.t.chamando', 'Chamando…'))}<p></p><div class="tl-fr">${F.map((f) => `<button data-f>${esc(f)}</button>`).join('')}</div><div class="tl-bl"><div><button class="m" data-viva>${I.som}</button>${esc(t('ouro.t.vivaVoz', 'Viva-voz'))}</div><div><button class="r" data-fim>${I.fone}</button>${esc(t('ouro.t.desliga', 'Encerrar'))}</div><div><button class="m on" data-mic>${I.mic}</button>${esc(t('ouro.t.mic', 'Microfone'))}</div></div>`,
      anda,
      { classe: 'tl-lg' },
    );
    const T = this.t, st = T.querySelector('[data-st]')!, p = T.querySelector('p')!, fr = T.querySelector<HTMLElement>('.tl-fr')!;
    let mic = true, voz = true, ligado = false;
    const diz = (s: string) => {
      p.textContent = s;
      if (voz) this.l.fala(s);
    };
    T.querySelector('[data-viva]')!.classList.add('on');
    fr.style.visibility = 'hidden';
    this.toque('[data-fim]', () => void this.vai('casa', 'fecha'));
    this.toque('[data-viva]', (b) => b.classList.toggle('on', (voz = !voz)));
    this.toque('[data-mic]', (b) => {
      b.classList.toggle('on', (mic = !mic));
      b.classList.toggle('off', !mic);
      fr.classList.toggle('mudo', !mic);
      if (!mic && ligado) this.depois(1800, () => !mic && diz(t('ouro.t.naoOuco', 'Alô? Não estou te ouvindo.')));
    });
    // com o microfone ligado, o toque na frase é a sua fala
    this.toque('[data-f]', (b) => {
      if (!mic) return;
      p.textContent = '…';
      this.depois(1100, () => diz(this.l.responde(q, b.textContent!)));
    });
    // personagem quase nunca atende: cada ligação dá num destino; oficina e socorro sempre atendem
    if (!this.l.sinal()) return this.semResposta(q, st, p);
    if (!recebida && q !== 'oficina' && q !== 'socorro' && (q !== 'colega' || Math.random() < 0.7)) return this.semResposta(q, st, p);
    const cobrar = !!recebida && this.cobrar;
    this.cobrar = false;
    if (cobrar) {
      // música e aviso; só depois a pessoa fala, e desligar antes não custa nada
      st.textContent = t('ouro.t.aCobrar', 'Chamada a cobrar');
      this.depois(300, () => this.clipe('fone-cobrar'));
      this.depois(7200, () => (p.textContent = t('ouro.t.cobrarTxt', 'Após o sinal, diga o seu nome e a cidade de onde está falando.')));
      this.depois(12600, () => this.l.banco.paga(4, '', t('ouro.t.cobrarExt', 'Ligação a cobrar')));
    }
    this.depois(cobrar ? 12600 : recebida ? 500 : 2200, () => {
      ligado = this.falando = true;
      fr.style.visibility = '';
      diz(recebida || t('ouro.t.alo', 'Alô, pode falar.'));
      let s = 0;
      const conta = () => {
        st.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s++ % 60).padStart(2, '0')}`;
        this.depois(1000, conta);
      };
      conta();
    });
  }
  // ----- fotos
  private camera(anda: Anda, ultima?: Foto): void {
    this.pinta(
      `<div class="tl-v"><div><canvas></canvas><div class="tl-gr"></div></div><div class="tl-zo">${[1, 2, 3].map((z) => `<button data-z="${z}" class="${z === this.zoom ? 'on' : ''}">${z}×</button>`).join('')}</div></div><div class="tl-md">${FORMAS.map(([n], i) => `<button data-fo="${i}" class="${i === this.forma ? 'on' : ''}">${n}</button>`).join('')}</div><div class="tl-b"><button class="f" data-ir aria-label="${esc(t('ouro.t.fotos', 'Fotos'))}" ${ultima ? `style="background-image:url(${this.url(ultima.img)})"` : ''}></button><button class="tl-ob" data-foto aria-label="${esc(t('ouro.t.tira', 'Tirar foto'))}"></button><span></span></div>`,
      anda,
      { classe: 'tl-cam', fundo: '#000' },
    );
    const um = (s: string, f: (n: number) => void) =>
      this.toque(`[data-${s}]`, (b) => {
        f(+b.dataset[s]!);
        this.t.querySelectorAll(`[data-${s}]`).forEach((q) => q.classList.toggle('on', q === b));
      });
    um('z', (n) => (this.zoom = n));
    um('fo', (n) => (this.forma = n));
    this.toque('[data-ir]', () => void this.vai('galeria', 'frente'));
    this.toque('[data-foto]', () => (this.bate = true));
    this.tq = 0;
  }
  private grade(l: Foto[]): string {
    return `<div class="tl-f">${l.map((q, i) => `<button data-i="${i}" style="background-image:url(${this.url(q.img)})"></button>`).join('')}</div>`;
  }
  private galeria(anda: Anda, fotos: Foto[]): void {
    this.pinta(`${this.topo(t('ouro.t.fotos', 'Fotos'), null)}<div class="tl-c">${fotos.length ? this.grade(fotos) : `<p class="tl-x">${esc(t('ouro.t.semFoto', 'Nenhuma foto ainda. Tire a primeira na Câmera.'))}</p>`}</div>`, anda);
    this.toque('[data-i]', (b) => ((this.foto = fotos[+b.dataset.i!]), void this.vai('foto', 'frente')));
  }
  private vefoto(anda: Anda): void {
    const f = this.foto!;
    this.pinta(`${this.topo(`${f.lugar} · ${f.hora}`, 'galeria', `<button data-x aria-label="${esc(t('ouro.t.apaga', 'Apagar foto'))}">${I.lixo}</button>`)}<div class="tl-c"><div class="tl-p"><img src="${this.url(f.img)}"><button class="tl-k" data-pub>${esc(t('ouro.t.publica', 'Publicar no TruckGran'))}</button><button class="tl-k f" data-fd>${esc(t('ouro.t.papel', 'Usar de fundo'))}</button><button class="tl-k f" data-env>${esc(t('ouro.t.enviar', 'Enviar para fora do jogo'))}</button></div></div>`, anda);
    this.toque('[data-pub]', () => ((this.filtro = 0), void this.vai('edita', 'frente')));
    this.toque('[data-env]', () => void manda(f.img).catch(() => {}));
    this.toque('[data-fd]', () => this.poePapel(`f${f.id}`));
    this.apaga(f, 'galeria');
  }
  private poePapel(v: string): void {
    this.papel = v;
    localStorage.setItem('ouro-tel-fundo', v);
    if (this.papelUrl) URL.revokeObjectURL(this.papelUrl);
    this.papelUrl = '';
    void (v.startsWith('f') ? this.carregaPapel() : Promise.resolve()).then(() => this.vai('casa', 'fecha'));
  }
  private apaga(f: Foto, volta: Tela, s = '[data-x]'): void {
    this.toque(s, (b) => {
      if (!b.dataset.ok) return void ((b.dataset.ok = '1'), (b.style.color = '#ff5a4f'), notify(t('ouro.t.denovo', 'Toque de novo para apagar.')));
      void usa('readwrite', (q) => q.delete(f.id!)).then(() => this.vai(volta, volta === this.tela ? 'nada' : 'tras'));
    });
  }
  private edita(anda: Anda): void {
    const f = this.foto!, u = this.url(f.img);
    this.pinta(`${this.topo(t('ouro.t.nova', 'Nova publicação'), 'foto')}<div class="tl-c"><div class="tl-p tl-ed"><img src="${u}"><div class="tl-r">${FILTROS.map(([n, c], i) => `<button data-fi="${i}" class="${i === this.filtro ? 'on' : ''}"><span style="background-image:url(${u});filter:${c}"></span>${esc(n)}</button>`).join('')}</div><input maxlength="90" placeholder="${esc(t('ouro.t.frase', 'Escreva uma frase'))}"><button class="tl-k" data-ok>${esc(t('ouro.t.postar', 'Publicar'))}</button></div></div>`, anda);
    const img = this.t.querySelector('img')!;
    this.toque('[data-fi]', (b) => {
      this.filtro = +b.dataset.fi!;
      img.style.filter = FILTROS[this.filtro][1];
      this.t.querySelectorAll('[data-fi]').forEach((q) => q.classList.toggle('on', q === b));
    });
    this.toque('[data-ok]', () => void this.publica(f, img, this.t.querySelector('input')!.value.trim()));
  }
  // ----- TruckGran
  private naveg(k: 'gram' | 'perfil'): string {
    return `<div class="tl-nv"><button data-nv="gram" class="${k === 'gram' ? 'on' : ''}">${I.casa}</button><button data-nv="camera">${I.mais}</button><button data-nv="perfil" class="${k === 'perfil' ? 'on' : ''}">${I.gente}</button></div>`;
  }
  private rosto(): string {
    return `<span class="tl-av" style="--c:#c0651a" data-rosto>${esc(this.l.motorista().slice(0, 1).toUpperCase())}</span>`;
  }
  private quanto(ms: number): string {
    const h = Math.floor((Date.now() - ms) / 3600000);
    return h < 1 ? t('ouro.t.agora', 'Agora') : h < 24 ? t('ouro.t.haH', 'Há {n} h', { n: h }) : t('ouro.t.haD', 'Há {n} d', { n: Math.floor(h / 24) });
  }
  private gram(anda: Anda, posts: Foto[]): void {
    const nome = esc(this.l.motorista()), novo = posts.some((q) => Date.now() - q.post!.quando < DIA);
    this.pinta(
      `<div class="tl-gh"><img src="${letra}" alt="TruckGran"></div><div class="tl-c" style="padding-bottom:58px"><div class="tl-st"><button data-story><span class="tl-an ${novo ? 'n' : ''}">${this.rosto()}</span>${esc(t('ouro.t.seu', 'Seu story'))}</button></div>${
        posts
          .map((q, i) => `<div class="tl-po" data-post="${i}"><header>${this.rosto()}<div><b>${nome}</b><small>${esc(q.lugar)}</small></div><button data-x${i} aria-label="${esc(t('ouro.t.apaga', 'Apagar foto'))}">${I.lixo}</button></header><div class="tl-im" data-im="${i}"><img src="${this.url(q.img)}"></div><div class="tl-ac"><button data-c="${i}" class="${q.post!.curti ? 'on' : ''}" aria-label="${esc(t('ouro.t.curtir', 'Curtir'))}">${I.coracao}</button><button data-e="${i}" aria-label="${esc(t('ouro.t.enviar', 'Enviar para fora do jogo'))}">${I.leva}</button></div>${this.curtidas(q)}${q.post!.frase ? `<p><b>${nome}</b> ${esc(q.post!.frase)}</p>` : ''}<p><small>${this.quanto(q.post!.quando)}</small></p></div>`)
          .join('') || `<p class="tl-x">${esc(t('ouro.t.semPost', 'Ainda não tem nada aqui. Publique uma foto da estrada.'))}</p>`
      }</div>${this.naveg('gram')}`,
      anda,
    );
    const curte = (i: number, v: boolean) => {
      const q = posts[i];
      q.post!.curti = v;
      this.t.querySelector(`[data-c="${i}"]`)!.classList.toggle('on', v);
      void usa('readwrite', (s) => s.put(q));
    };
    this.toque('[data-c]', (b) => curte(+b.dataset.c!, !posts[+b.dataset.c!].post!.curti));
    this.toque('[data-e]', (b) => void manda(posts[+b.dataset.e!].img).catch(() => {}));
    posts.forEach((q, i) => this.apaga(q, 'gram', `[data-x${i}]`));
    // dois toques na foto: curte, com o coração saltando
    this.t.querySelectorAll<HTMLElement>('[data-im]').forEach((m) => {
      let u = 0;
      m.onclick = () => {
        const agora = performance.now();
        if (agora - u < 330) {
          curte(+m.dataset.im!, true);
          const h = document.createElement('i');
          h.innerHTML = I.coracao;
          m.appendChild(h);
          h.animate([{ transform: 'scale(0) rotate(-14deg)' }, { transform: 'scale(1.25) rotate(4deg)', offset: 0.35 }, { transform: 'scale(1)', offset: 0.7 }, { transform: 'scale(1.1) translateY(-30px)', opacity: 0 }], 800).onfinish = () => h.remove();
        }
        u = agora;
      };
    });
    this.toque('[data-story]', () => void this.vai(novo ? 'story' : 'camera', 'abre'));
    this.toque('[data-nv]', (b) => b.dataset.nv !== 'gram' && void this.vai(b.dataset.nv as Tela));
  }
  /** curtidas de quem segue, chegando aos poucos nos primeiros minutos */
  private curtidas(q: Foto): string {
    const seg = this.r.seg, x = ((q.id ?? 1) * 0.377) % 1;
    const n = Math.min(seg.length, Math.floor(seg.length * (0.45 + 0.55 * x) * Math.min(1, (Date.now() - q.post!.quando) / 150000)));
    if (!n) return q.post!.curti ? `<p>${esc(t('ouro.t.curtiuVoce', 'Curtido por você'))}</p>` : '';
    const quem = this.l.gente.nome(seg[Math.floor(x * seg.length)]);
    const tot = n + (q.post!.curti ? 1 : 0);
    return `<p>${tot > 1 ? t('ouro.t.curtiuN', 'Curtido por {a} e outras {n} pessoas', { a: `<b>${esc(quem)}</b>`, n: tot - 1 }) : t('ouro.t.curtiu1', 'Curtido por {a}', { a: `<b>${esc(quem)}</b>` })}</p>`;
  }
  private perfil(anda: Anda, posts: Foto[]): void {
    const nome = this.l.motorista(), r = this.r, g = this.l.gente;
    const num = (n: number, k: string, aba = '') => `<button ${aba ? `data-lp="${aba}"` : ''}><b>${n}</b>${esc(k)}</button>`;
    this.pinta(
      `<div class="tl-h"><span>${esc(this.arroba(nome))}</span></div><div class="tl-c" style="padding-bottom:50px"><div class="tl-pf"><div class="tl-pt"><button class="tl-an ${posts.some((q) => Date.now() - q.post!.quando < DIA) ? 'n' : ''}" data-story>${this.rosto()}</button><div><b>${esc(nome)}</b><div class="tl-nu">${num(posts.length, t('ouro.t.posts', 'posts'))}${num(r.seg.length, t('ouro.t.seguidores', 'seguidores'), 'seg')}${num(r.sigo.length, t('ouro.t.seguindo', 'seguindo'), 'sigo')}</div></div></div>
<small>${esc(CATS[r.cat] ?? CATS[0])}</small>${r.bio.map(bioLinha).join('')}
${r.seg.length > 2 ? `<button class="tl-sp" data-lp="seg"><span>${r.seg.slice(0, 3).map((i) => this.rg(i)).join('')}</span><span>${t('ouro.t.seguidoPor', 'Seguido por {a}, {b} e mais {n}', { a: `<b>${esc(g.nome(r.seg[0]))}</b>`, b: `<b>${esc(g.nome(r.seg[1]))}</b>`, n: r.seg.length - 2 })}</span></button>` : ''}
<div class="tl-du"><button class="tl-k f" data-ed>${esc(t('ouro.t.editar', 'Editar perfil'))}</button><button class="tl-k f" data-lp="sug">${esc(t('ouro.t.achar', 'Achar amigos'))}</button></div></div>${posts.length ? this.grade(posts) : `<p class="tl-x">${esc(t('ouro.t.semPost', 'Ainda não tem nada aqui. Publique uma foto da estrada.'))}</p>`}</div>${this.naveg('perfil')}`,
      anda,
    );
    this.toque('[data-nv]', (b) => b.dataset.nv !== 'perfil' && void this.vai(b.dataset.nv as Tela));
    this.toque('[data-i]', (b) => void this.vai('gram', 'frente').then(() => this.t.querySelector(`[data-post="${b.dataset.i}"]`)?.scrollIntoView()));
    this.toque('[data-lp]', (b) => ((this.lista = b.dataset.lp as 'seg'), void this.vai('pessoas', 'frente')));
    this.toque('[data-ed]', () => void this.vai('bio', 'frente'));
    this.toque('[data-story]', () => posts.some((q) => Date.now() - q.post!.quando < DIA) && void this.vai('story', 'frente'));
  }
  private bio(anda: Anda): void {
    const r = this.r;
    this.pinta(`${this.topo(t('ouro.t.editar', 'Editar perfil'), 'perfil')}<div class="tl-c tl-bi">${this.l.editaFoto ? `<button class="tl-z tl-eu" data-av2>${this.rosto()}<div><b>${esc(t('ouro.t.trocaFoto', 'Mudar a foto'))}</b><p>${esc(t('ouro.t.trocaFoto2', 'Fundo, boné, óculos, cabelo, roupa'))}</p></div></button>` : ''}<h4>${esc(t('ouro.t.voceE', 'Você é'))}</h4><div class="tl-es">${CATS.map((c, i) => `<button data-ca="${i}" class="${r.cat === i ? 'on' : ''}">${esc(c)}</button>`).join('')}</div><h4>${esc(t('ouro.t.suaBio', 'Sua bio (até 4 frases)'))}</h4><div class="tl-es um">${BIOS.map((c, i) => `<button data-bi="${i}" class="${r.bio.includes(i) ? 'on' : ''}"><i>${BIOI[i]}</i>${esc(c)}</button>`).join('')}</div></div>`, anda);
    this.toque('[data-av2]', () => void this.vai('avatar', 'frente'));
    this.toque('[data-ca]', (b) => {
      r.cat = +b.dataset.ca!;
      this.t.querySelectorAll('[data-ca]').forEach((q) => q.classList.toggle('on', q === b));
      this.gravaRede();
    });
    this.toque('[data-bi]', (b) => {
      const i = +b.dataset.bi!, k = r.bio.indexOf(i);
      if (k >= 0) r.bio.splice(k, 1);
      else if (r.bio.length < 4) r.bio.push(i);
      else return notify(t('ouro.t.quatro', 'Cabem 4 frases. Tire uma para pôr outra.'));
      b.classList.toggle('on', k < 0);
      this.gravaRede();
    });
  }
  private lista: 'seg' | 'sigo' | 'sug' = 'seg';
  private alvo = 0;
  /** seguir e deixar de seguir; quem é seguido às vezes segue de volta */
  private segue(i: number): boolean {
    const k = this.r.sigo.indexOf(i);
    if (k >= 0) this.r.sigo.splice(k, 1);
    else {
      this.r.sigo.unshift(i);
      if (!this.r.seg.includes(i) && Math.random() < 0.6)
        setTimeout(() => {
          if (this.r.seg.includes(i) || !this.r.sigo.includes(i)) return;
          this.r.seg.unshift(i);
          this.gravaRede();
          notify(t('ouro.t.deVolta', '{n} seguiu você de volta', { n: this.l.gente.nome(i) }));
        }, 5000);
    }
    this.gravaRede();
    return k < 0;
  }
  private botaoSegue(i: number): string {
    const s = this.r.sigo.includes(i);
    return `<button class="tl-se ${s ? 'on' : ''}" data-se="${i}">${esc(s ? t('ouro.t.seguindoB', 'Seguindo') : t('ouro.t.seguir', 'Seguir'))}</button>`;
  }
  private ligaSegue(): void {
    this.toque('[data-se]', (b) => {
      const s = this.segue(+b.dataset.se!);
      b.classList.toggle('on', s);
      b.textContent = s ? t('ouro.t.seguindoB', 'Seguindo') : t('ouro.t.seguir', 'Seguir');
    });
  }
  private pessoas(anda: Anda): void {
    const r = this.r, g = this.l.gente;
    const l = this.lista === 'seg' ? r.seg : this.lista === 'sigo' ? r.sigo : Array.from({ length: g.n }, (_, i) => i).filter((i) => i !== g.eu() && !r.sigo.includes(i));
    const aba = (k: string, n: string) => `<button data-li="${k}" class="${k === this.lista ? 'on' : ''}">${esc(n)}</button>`;
    this.pinta(
      `${this.topo(this.arroba(this.l.motorista()), 'perfil')}<div class="tl-ta">${aba('seg', `${r.seg.length} ${t('ouro.t.seguidores', 'seguidores')}`)}${aba('sigo', `${r.sigo.length} ${t('ouro.t.seguindo', 'seguindo')}`)}${aba('sug', t('ouro.t.achar2', 'Achar'))}</div><div class="tl-c" style="padding-bottom:22px">${l.map((i) => `<div class="tl-z"><button class="tl-pe" data-pe="${i}">${this.rg(i)}<span><b>${esc(g.nome(i))}</b><p>${esc(r.seg.includes(i) && r.sigo.includes(i) ? t('ouro.t.amigos', 'Amigos: um segue o outro') : this.arroba(g.nome(i)))}</p></span></button>${this.botaoSegue(i)}</div>`).join('') || `<p class="tl-x">${esc(t('ouro.t.ninguem', 'Ninguém por aqui ainda. Ache gente na aba do lado.'))}</p>`}</div>`,
      anda,
    );
    this.toque('[data-li]', (b) => ((this.lista = b.dataset.li as 'seg'), void this.vai('pessoas')));
    this.toque('[data-pe]', (b) => ((this.alvo = +b.dataset.pe!), void this.vai('alguem', 'frente')));
    this.ligaSegue();
  }
  private alguem(anda: Anda): void {
    const i = this.alvo, g = this.l.gente, nome = g.nome(i), h = (k: number, m: number) => ((i + 3) * 7919 * k) % m;
    const num = (n: number, k: string) => `<button><b>${n}</b>${esc(k)}</button>`;
    this.pinta(
      `${this.topo(this.arroba(nome), 'pessoas')}<div class="tl-c"><div class="tl-pf"><div class="tl-pt"><span class="tl-an">${this.rg(i)}</span><div><b>${esc(nome)}</b><div class="tl-nu">${num(0, t('ouro.t.posts', 'posts'))}${num(3 + h(3, 44), t('ouro.t.seguidores', 'seguidores'))}${num(2 + h(5, 40), t('ouro.t.seguindo', 'seguindo'))}</div></div></div><small>${esc(CATS[h(2, CATS.length)])}</small>${bioLinha(h(3, BIOS.length))}${bioLinha((h(3, BIOS.length) + 5) % BIOS.length)}${this.r.seg.includes(i) ? `<small>${esc(t('ouro.t.segueVoce', 'Segue você'))}</small>` : ''}<div class="tl-du">${this.botaoSegue(i)}</div></div><p class="tl-x">${esc(t('ouro.t.semFotos', 'Ainda não publicou nada.'))}</p></div>`,
      anda,
    );
    this.ligaSegue();
  }
  // ----- banco: o dinheiro é o do jogo, o mesmo da empresa
  private ve = true;
  private para = '';
  private paraI = -1;
  private quantia = '';
  /** Pix feito sem sinal: sai do aparelho quando a internet voltar */
  private pixFila: { v: number; nome: string }[] = [];
  private bancoAte = 0;
  /** sem sinal o banco não abre; com sinal fraco ele demora. Devolve se já pode mostrar */
  private carregaBanco(anda: Anda): boolean {
    const n = this.l.sinal(), agora = performance.now();
    if (n > 2 || agora < this.bancoAte) return ((this.bancoAte = agora + 60000), true);
    const nada = !n;
    this.pinta(`<div class="tl-cg ${nada ? 'nada' : ''}"><i>${APP.banco}</i><b>TruckBank</b><span class="gira"></span><p>${esc(nada ? t('ouro.t.semInternet', 'Sem internet neste trecho. Abre sozinho quando o sinal voltar.') : t('ouro.t.fracoCarrega', 'Sinal fraco. Carregando…'))}</p></div>`, anda, { classe: 'tl-bk' });
    const tenta = (espera: number) => this.depois(espera, () => {
      if (!this.l.sinal()) return tenta(900);
      this.bancoAte = performance.now() + 60000;
      this.banco('nada');
    });
    tenta(nada ? 900 : n === 1 ? 4500 : 2600);
    return false;
  }
  private banco(anda: Anda): void {
    if (!this.carregaBanco(anda)) return;
    const b = this.l.banco, nome = this.l.motorista();
    this.pinta(
      `<div class="tl-bt">${this.rosto()}<div><b>${esc(nome)}</b><small>${esc(t('ouro.t.conta', 'Conta da empresa'))}</small></div><i class="tl-tb">TruckBank</i></div><div class="tl-c tl-bc"><div class="tl-sa"><div><small>${esc(t('ouro.t.saldo', 'Saldo atual'))}</small><big></big></div><button data-ve aria-label="${esc(t('ouro.t.mostra', 'Mostrar ou esconder o saldo'))}">${I.olho}</button></div><div class="tl-at"><button data-ex>${I.lista}<span>${esc(t('ouro.t.extrato', 'Extrato'))}</span></button><button data-px>${I.pix}<span>${esc(t('ouro.t.pagarPix', 'Pagar Pix'))}</span></button></div><div class="tl-at"><button data-qr="receber">${QRI}<span>${esc(t('ouro.t.receberB', 'Receber'))}</span></button><button data-qr="ler">${LEI}<span>${esc(t('ouro.t.lerB', 'Ler QR'))}</span></button></div><h4>${esc(t('ouro.t.ultimos', 'Últimos lançamentos'))}</h4>${this.lanc(b.extrato().slice(0, 4))}</div>`,
      anda,
      { classe: 'tl-bk' },
    );
    const s = this.t.querySelector('.tl-sa big')!;
    const poe = () => (s.textContent = this.ve ? reais(b.saldo()) : 'R$ ••••••');
    poe();
    this.toque('[data-ve]', () => ((this.ve = !this.ve), poe()));
    this.toque('[data-ex]', () => void this.vai('extrato', 'frente'));
    this.toque('[data-px]', () => ((this.alvoQr = null), void this.vai('pix', 'frente')));
    this.toque('[data-qr]', (b) => void this.vai(b.dataset.qr as Tela, 'frente'));
  }
  private lanc(l: { v: number; n: string; h: string }[]): string {
    return l.map((e) => `<div class="tl-lc"><i class="${e.v < 0 ? 's' : 'e'}">${e.v < 0 ? I.sai : I.entra}</i><div>${esc(e.n)}<small>${esc(e.h)}</small></div><b class="${e.v < 0 ? '' : 'e'}">${reais(e.v, true)}</b></div>`).join('') || `<p class="tl-x">${esc(t('ouro.t.semLanc', 'Nada por aqui ainda. O próximo frete já aparece.'))}</p>`;
  }
  private extrato(anda: Anda): void {
    this.pinta(`${this.topo(t('ouro.t.extrato', 'Extrato'), 'banco')}<div class="tl-c tl-bc"><div class="tl-sa"><div><small>${esc(t('ouro.t.saldo', 'Saldo atual'))}</small><big>${reais(this.l.banco.saldo())}</big></div></div>${this.lanc(this.l.banco.extrato())}</div>`, anda, { classe: 'tl-bk' });
  }
  private pix(anda: Anda): void {
    const g = this.l.gente, l = [...this.r.sigo.filter((i) => this.r.seg.includes(i)), ...this.r.sigo.filter((i) => !this.r.seg.includes(i)), ...this.r.seg.filter((i) => !this.r.sigo.includes(i))];
    this.pinta(`${this.topo(t('ouro.t.paraQuem', 'Pix para quem?'), 'banco')}<div class="tl-c tl-bc">${l.map((i) => `<button class="tl-z" data-pq="${i}">${this.rg(i)}<div><b>${esc(g.nome(i))}</b><p>${esc(this.arroba(g.nome(i)))}</p></div></button>`).join('')}</div>`, anda, { classe: 'tl-bk' });
    this.toque('[data-pq]', (b) => ((this.paraI = +b.dataset.pq!), (this.para = g.nome(this.paraI)), (this.quantia = ''), void this.vai('valor', 'frente')));
  }
  /* ---- Pix por QR ---- */
  /** pagando alguém de verdade, pelo código dele */
  private alvoQr: { id: string; nome: string; foto(px: number): HTMLElement } | null = null;
  /** o código na tela virada para a outra pessoa; o aparelho na mão (posto/fone.ts) mostra o mesmo */
  qrVirado: HTMLCanvasElement | null = null;
  private receber(anda: Anda): void {
    this.pinta(`${this.topo(t('ouro.t.receber', 'Receber Pix'), 'banco')}<div class="tl-qr">${this.rosto()}<b>${esc(this.l.motorista())}</b><div><canvas></canvas></div><p>${esc(t('ouro.t.qrDica', 'Vire o telefone para quem vai pagar. A pessoa lê, põe o valor e pronto.'))}</p></div><div class="tl-p"><button class="tl-k" data-vira>${esc(t('ouro.t.vira', 'Virar para a pessoa'))}</button></div>`, anda, { classe: 'tl-bk' });
    const c = this.t.querySelector('canvas')!, v = this.vez;
    void import('qrcode').then((q) => q.toCanvas(c, `truckbank:${this.l.qr?.eu() ?? 'eu'}`, { width: 240, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0f2036', light: '#ffffff' } })).then(() => v === this.vez && (c.style.cssText = 'width:100%;height:auto'));
    this.toque('[data-vira]', () => this.vira(c));
  }
  /** meia volta do aparelho: aparecem as costas dele; tocar vira de novo */
  private vira(c: HTMLCanvasElement | null): void {
    const el = this.el, q = el?.querySelector<HTMLElement>('.tl-q');
    if (!el || !q || !!c === !!this.qrVirado) return;
    this.qrVirado = c;
    this.l.qr?.mostra(!!c);
    sfx.click();
    const g = (a: number) => `perspective(900px) rotateY(${a}deg)`;
    q.animate([{ transform: g(0) }, { transform: g(c ? 90 : -90) }], { duration: 190, easing: 'ease-in', fill: 'forwards' }).onfinish = (e) => {
      q.querySelector('.tl-co')?.remove();
      if (this.qrVirado) {
        const b = document.createElement('button');
        b.className = 'tl-co';
        b.innerHTML = `<i><u></u><u></u></i><b>${esc(t('ouro.t.mostrando', 'Mostrando o QR'))}</b><small>${esc(this.l.qr ? t('ouro.t.esperaPix', 'Esperando o pagamento…') : t('ouro.t.semComboio', 'Só recebe de quem está no seu comboio.'))}</small><em>${esc(t('ouro.t.desvira', 'Toque para virar de volta'))}</em>`;
        b.addEventListener('click', () => this.vira(null));
        q.appendChild(b);
      }
      (e.target as Animation).cancel();
      q.animate([{ transform: g(c ? -90 : 90) }, { transform: g(0) }], { duration: 240, easing: 'cubic-bezier(.2,.8,.3,1)' });
    };
  }
  /** chegou dinheiro de alguém do comboio */
  recebeu(nome: string, v: number): void {
    toca('fone-caixa');
    tap();
    notify(t('ouro.t.recebeu', 'Pix de {v} recebido de {n}', { v: reais(v), n: nome }), { icon: 'check' });
    if (this.qrVirado) this.vira(null), this.depois(700, () => void this.vai('banco', 'tras'));
  }
  private ler(anda: Anda): void {
    this.pinta(`${this.topo(t('ouro.t.lerQr', 'Pagar com QR'), 'banco')}<div class="tl-le"><canvas></canvas><i></i><p></p></div>`, anda);
    const p = this.t.querySelector('.tl-le p')!, i = this.t.querySelector('.tl-le i')!;
    const olha = (n: number): void => {
      const q = this.l.qr?.perto() ?? null;
      p.textContent = q ? t('ouro.t.achouQr', 'QR de {n}', { n: q.nome }) : !this.l.qr ? t('ouro.t.semComboio2', 'Entre em um comboio para pagar alguém pelo QR.') : t('ouro.t.apontaQr', 'Aponte para o QR da outra pessoa');
      i.classList.toggle('on', !!q);
      if (q && n > 2) {
        tap();
        sfx.click();
        (this.alvoQr = q), (this.para = q.nome), (this.quantia = '');
        return void this.vai('valor', 'frente');
      }
      this.depois(350, () => olha(q ? n + 1 : 0));
    };
    olha(0);
  }
  private valor(anda: Anda): void {
    const deQr = this.alvoQr;
    this.pinta(`${this.topo(t('ouro.t.quantoPix', 'Quanto?'), 'pix')}<div class="tl-vl">${deQr ? '<span class="tl-av" data-dq></span>' : this.rg(this.paraI)}<b>${esc(this.para)}</b><big>R$ 0</big><small>${esc(t('ouro.t.tem', 'Saldo'))} ${reais(this.l.banco.saldo())}</small></div><div class="tl-tc">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫'].map((k) => `<button data-k="${k}">${k === '⌫' ? I.apaga : k}</button>`).join('')}</div><div class="tl-p"><button class="tl-k" data-ok>${esc(t('ouro.t.enviaPix', 'Enviar Pix'))}</button></div>`, anda, { classe: 'tl-bk' });
    if (deQr) this.t.querySelector('[data-dq]')!.replaceChildren(deQr.foto(96));
    const big = this.t.querySelector('.tl-vl big')!, ok = this.t.querySelector<HTMLElement>('[data-ok]')!;
    let certo = false;
    const poe = () => {
      certo = false;
      big.textContent = reais(+this.quantia || 0);
      ok.textContent = t('ouro.t.enviaPix', 'Enviar Pix');
    };
    poe();
    this.toque('[data-k]', (b) => {
      const k = b.dataset.k!;
      this.quantia = k === '⌫' ? this.quantia.slice(0, -1) : (this.quantia + k).replace(/^0+/, '').slice(0, 7);
      poe();
    });
    this.toque('[data-ok]', () => {
      const v = +this.quantia || 0;
      if (!v) return;
      if (v > this.l.banco.saldo()) return notify(t('ouro.t.semSaldo', 'Saldo insuficiente.'), { icon: 'warning' });
      // segundo toque confirma
      if (!certo) return void ((certo = true), (ok.textContent = t('ouro.t.confirma', 'Confirmar {n}', { n: reais(v) })));
      if (ok.classList.contains('esp')) return;
      if (deQr) {
        ok.classList.add('esp');
        ok.innerHTML = `<span class="gira"></span>${esc(t('ouro.t.enviando', 'Enviando…'))}`;
        // só sai do saldo depois que o outro aparelho confirma
        return void this.l.qr?.manda(deQr.id, v).then((foi) => {
          ok.classList.remove('esp');
          if (!foi) return poe(), notify(t('ouro.t.qrNao', 'O Pix não chegou. Nada foi descontado.'), { icon: 'warning' });
          this.l.banco.paga(v, deQr.nome);
          this.espera = false;
          if (this.el && this.tela === 'valor') void this.vai('recibo', 'frente');
        });
      }
      const n = this.l.sinal();
      if (!n) {
        if (this.pixFila.reduce((a, e) => a + e.v, v) > this.l.banco.saldo()) return notify(t('ouro.t.semSaldo', 'Saldo insuficiente.'), { icon: 'warning' });
        this.pixFila.push({ v, nome: this.para });
        this.espera = true;
        return void this.vai('recibo', 'frente');
      }
      this.espera = false;
      const vai = () => this.l.banco.paga(v, this.para) && void this.vai('recibo', 'frente');
      if (n > 2) return void vai();
      ok.classList.add('esp');
      ok.innerHTML = `<span class="gira"></span>${esc(t('ouro.t.fracoEnvia', 'Sinal fraco. Enviando…'))}`;
      this.depois(n === 1 ? 4200 : 2400, () => {
        if (this.l.sinal()) return void vai();
        this.pixFila.push({ v, nome: this.para });
        this.espera = true;
        void this.vai('recibo', 'frente');
      });
    });
  }
  private espera = false;
  private recibo(anda: Anda): void {
    const e = this.espera;
    this.pinta(`<div class="tl-rc ${e ? 'esp' : ''}"><i>${e ? I.relogio : I.certo}</i><b>${esc(e ? t('ouro.t.pixEsp', 'Aguardando sinal') : t('ouro.t.pixFoi', 'Pix enviado'))}</b><big>${reais(+this.quantia)}</big></div><div class="tl-c">${this.linhas([[t('ouro.t.para', 'Para'), this.para], [t('ouro.t.de', 'De'), this.l.motorista()], [t('ouro.t.horaP', 'Hora'), this.relogio()], ...(e ? [[t('ouro.t.chega', 'Chega'), t('ouro.t.chegaQ', 'quando o sinal voltar')] as [string, string]] : []), [t('ouro.t.saldo', 'Saldo atual'), reais(this.l.banco.saldo())]])}<div class="tl-p"><button class="tl-k" data-fi2>${esc(t('ouro.t.pronto', 'Pronto'))}</button></div></div>`, anda, { classe: 'tl-bk' });
    const i = this.t.querySelector('.tl-rc i')!;
    i.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.2)', offset: 0.6 }, { transform: 'none' }], 420);
    this.toque('[data-fi2]', () => void this.vai('banco', 'tras'));
  }
  private story(anda: Anda, posts: Foto[], i = 0): void {
    const l = posts.filter((q) => Date.now() - q.post!.quando < DIA).reverse();
    const f = l[i];
    if (!f) return void this.vai('gram', 'fecha');
    const p = f.post!;
    this.pinta(
      `<div class="tl-sy" style="background-image:url(${this.url(f.img)})"><button class="tl-sl" data-st="-1" aria-label="${esc(t('ouro.t.volta', 'Voltar'))}"></button><button class="tl-sl" data-st="1" aria-label="${esc(t('ouro.t.segue', 'Próximo'))}"></button><div class="tl-sg">${l.map((_, k) => `<i class="${k < i ? 'f' : k === i ? 'v' : ''}"></i>`).join('')}</div><div class="tl-sh">${this.rosto()}<b>${esc(this.l.motorista())}</b><span>${this.quanto(p.quando)}</span><button data-fe aria-label="${esc(t('ouro.t.fechar', 'Fechar'))}">${I.fecha}</button></div>${p.frase ? `<p>${esc(p.frase)}</p>` : ''}</div>
<div class="tl-sb"><span>${esc(f.lugar)}</span><button data-c class="${p.curti ? 'on' : ''}" aria-label="${esc(t('ouro.t.curtir', 'Curtir'))}">${I.coracao}</button><button data-e aria-label="${esc(t('ouro.t.enviar', 'Enviar para fora do jogo'))}">${I.leva}</button></div>`,
      anda,
    );
    const vai = (n: number) => {
      this.timers.forEach(clearTimeout);
      this.timers = [];
      this.story('nada', posts, Math.max(0, i + n));
    };
    this.toque('[data-st]', (b) => vai(+b.dataset.st!));
    this.toque('[data-fe]', () => void this.vai('gram', 'fecha'));
    this.toque('[data-c]', (b) => ((p.curti = b.classList.toggle('on')), void usa('readwrite', (s) => s.put(f))));
    this.toque('[data-e]', () => void manda(f.img).catch(() => {}));
    this.depois(4000, () => vai(1));
  }
  // ----- tempo, empresa, ajustes
  private tempo(anda: Anda): void {
    const w = this.l.tempo();
    const c = (k: string, v: string, classe = '') => `<div class="${classe}"><small>${esc(k)}</small><b>${esc(v)}</b></div>`;
    this.pinta(
      `<div class="tl-c"><div style="text-align:center;padding:8px 0 10px">${esc(w.lugar)}<div style="font:200 52px/1 system-ui,sans-serif;padding-left:12px">${w.graus}°</div>${esc(NOMECEU(w.ceu))}</div><div class="tl-ca"><div class="w"><small>${esc(t('ouro.t.proximas', 'Próximas horas'))}</small>${this.horas(w)}</div>${c(t('ouro.t.chuva', 'Chuva'), `${Math.round(w.chuva * 100)}%`)}${c(t('ouro.t.vento', 'Vento'), `${w.vento} km/h`)}${c(t('ouro.t.visao', 'Visibilidade'), w.nevoa > 0.6 ? t('ouro.t.pouca', 'Baixa') : w.nevoa > 0.25 ? t('ouro.t.media', 'Média') : t('ouro.t.boa', 'Boa'))}${c(t('ouro.t.pista', 'Pista'), w.chuva > 0.15 ? t('ouro.t.molhada', 'Molhada') : t('ouro.t.seca', 'Seca'))}</div></div>`,
      anda,
      { fundo: 'linear-gradient(var(--c1),var(--c2))' },
    );
    this.t.style.cssText += this.ceuCor(w);
  }
  private ajustes(anda: Anda): void {
    const l = (k: string, n: string, v: string) => `<button class="tl-l" data-aj="${k}">${esc(n)}<b>${v}</b></button>`;
    const est = { padrao: t('ouro.t.padrao', 'Padrão'), escuro: t('ouro.t.escuro', 'Escuro'), vidro: t('ouro.t.vidro', 'Transparente'), tinta: t('ouro.t.tinta', 'Tingido') }[this.j.est];
    this.pinta(`${this.topo(t('ouro.t.ajustes', 'Ajustes'), null)}<div class="tl-c"><button class="tl-z tl-eu" data-aj="perfil">${this.rosto()}<div><b>${esc(this.l.motorista())}</b><p>${esc(t('ouro.t.verPerfil', 'Ver perfil no TruckGran'))}</p></div></button><div>${l('papel', t('ouro.t.papelde', 'Papel de parede'), '›')}${l('jeito', t('ouro.t.icones', 'Ícones da tela inicial'), `${esc(est)} ›`)}${l('faixa', t('ouro.t.avisos', 'Avisos no alto da tela'), `<i class="tl-ch2 ${this.j.faixa ? 'on' : ''}"></i>`)}</div></div>`, anda);
    this.toque('[data-aj]', (b) => {
      const k = b.dataset.aj!;
      if (k === 'faixa') {
        this.j.faixa = !this.j.faixa;
        this.gravaJeito();
        return void b.querySelector('i')!.classList.toggle('on', this.j.faixa);
      }
      if (k === 'jeito') return void this.vai('casa', 'fecha').then(() => this.arruma());
      void this.vai(k as Tela, 'frente');
    });
  }
  /** ícones tremendo: arrasta para trocar de lugar; embaixo, o estilo deles */
  private arruma(): void {
    if (this.tela !== 'casa' || this.t.classList.contains('ed')) return;
    const T = this.t, E: [Jeito['est'], string][] = [['padrao', t('ouro.t.padrao', 'Padrão')], ['escuro', t('ouro.t.escuro', 'Escuro')], ['vidro', t('ouro.t.vidro2', 'Vidro')], ['tinta', t('ouro.t.tinta', 'Tingido')]];
    T.classList.add('ed');
    const p = document.createElement('div');
    p.className = 'tl-ps';
    p.innerHTML = `<div class="tl-ph"><button data-pf>${esc(t('ouro.t.fundo', 'Fundo'))}</button><b>${esc(t('ouro.t.personaliza', 'Personalizar'))}</b><button data-pk>OK</button></div><div class="tl-pe4">${E.map(([k, n]) => `<button data-es="${k}" class="${this.j.est === k ? 'on' : ''}"><i class="ic-${k}"><span class="tl-a"><i>${APP.tempo}</i></span></i>${esc(n)}</button>`).join('')}</div><input type="range" min="0" max="359" value="${this.j.cor}" aria-label="${esc(t('ouro.t.cor', 'Cor'))}">`;
    T.appendChild(p);
    const cor = p.querySelector('input')!, poe = () => {
      this.veste();
      cor.style.display = this.j.est === 'tinta' ? '' : 'none';
      p.querySelectorAll<HTMLElement>('[data-es]').forEach((b) => b.classList.toggle('on', b.dataset.es === this.j.est));
      this.gravaJeito();
    };
    poe();
    cor.oninput = () => ((this.j.cor = +cor.value), poe());
    this.toque('[data-es]', (b) => ((this.j.est = b.dataset.es as Jeito['est']), poe()));
    this.toque('[data-pf]', () => void this.vai('papel', 'frente'));
    this.toque('[data-pk]', () => void this.vai('casa'));
    const k = () => this.el!.querySelector('.tl-q')!.getBoundingClientRect().width / (this.el!.querySelector('.tl-q') as HTMLElement).offsetWidth;
    T.querySelectorAll<HTMLElement>('.tl-g .tl-a').forEach((b) => {
      let x = 0, y = 0, on = false;
      b.onpointerdown = (e) => ((on = true), (x = e.clientX), (y = e.clientY), b.setPointerCapture(e.pointerId), b.classList.add('pg'));
      b.onpointermove = (e) => on && (b.style.translate = `${(e.clientX - x) / k()}px ${(e.clientY - y) / k()}px`);
      b.onpointerup = b.onpointercancel = (e) => {
        if (!on) return;
        on = false;
        b.classList.remove('pg');
        b.style.translate = '';
        const alvo = [...T.querySelectorAll<HTMLElement>('.tl-g .tl-a')].find((q) => {
          const r = q.getBoundingClientRect();
          return q !== b && e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
        });
        if (!alvo) return;
        const o = this.j.ordem, i = o.indexOf(b.dataset.app!), f = o.indexOf(alvo.dataset.app!);
        o.splice(f, 0, o.splice(i, 1)[0]);
        this.gravaJeito();
        const g = b.parentElement!;
        o.forEach((n) => g.appendChild(g.querySelector(`[data-app="${n}"]`)!));
      };
    });
  }
  private papeis(anda: Anda, fotos: Foto[]): void {
    const f = fotos.slice(0, 7);
    this.pinta(`${this.topo(t('ouro.t.papelde', 'Papel de parede'), 'ajustes')}<div class="tl-c"><div class="tl-pp">${FUNDOS.map((g, i) => `<button data-pp="${i}" class="${this.papel === String(i) ? 'on' : ''}" style="background:${g}"></button>`).join('')}${f.map((q) => `<button data-pp="f${q.id}" class="${this.papel === `f${q.id}` ? 'on' : ''}" style="background-image:url(${this.url(q.img)})"></button>`).join('')}</div></div>`, anda);
    this.toque('[data-pp]', (b) => this.poePapel(b.dataset.pp!));
  }
  private linhas(l: [string, string][]): string {
    return l.map(([a, b]) => `<div class="tl-l">${esc(a)}<b>${esc(b)}</b></div>`).join('');
  }
  private async publica(f: Foto, img: HTMLImageElement, frase: string): Promise<void> {
    try {
      if (this.filtro) {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const x = c.getContext('2d')!;
        x.filter = FILTROS[this.filtro][1];
        x.drawImage(img, 0, 0);
        f = { ...f, img: await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('foto'))), 'image/jpeg', 0.88)) };
      }
      // a publicação é uma cópia: a foto da galeria continua como foi tirada
      const { id: _, ...resto } = f;
      await usa('readwrite', (s) => s.add({ ...resto, post: { frase, curti: false, quando: Date.now() } }));
      void this.vai('gram', 'frente');
      // publicar traz gente: os nomes entram na lista de seguidores
      setTimeout(() => {
        const l = this.chega(1 + Math.floor(Math.random() * 3));
        if (l.length) notify(l.length > 1 ? t('ouro.t.seguiuN', '{n} e mais {k} começaram a seguir você', { n: this.l.gente.nome(l[0]), k: l.length - 1 }) : t('ouro.t.seguiu', '{n} começou a seguir você', { n: this.l.gente.nome(l[0]) }));
      }, 7000);
    } catch {
      notify(t('ouro.r.cheio', 'Não coube: falta espaço no aparelho.'), { icon: 'warning' });
    }
  }
  private sinT = 0;
  private relT = 0;
  /** logo depois de desenhar o quadro do jogo: relógio, visor da câmera, clique da foto e o mapa vivo */
  quadro(dt: number, cv: HTMLCanvasElement): void {
    if ((this.sinT -= dt) <= 0) {
      this.sinT = 0.7;
      const n = this.l.sinal(), antes = this.s4;
      this.s4 = n;
      if (n && (!antes || this.fila.length)) this.voltou();
      if (this.el && this.t) {
        const i = this.t.querySelector<HTMLElement>('.tl-si');
        if (i) i.dataset.s = String(n);
        if (n !== antes && !n && this.tela === 'conversa') this.baloes();
        // entrou na sombra falando: chia e cai
        if (this.falando && n < 2) {
          chiado(n ? 0.6 : 2.2);
          if (!n) this.cai();
        }
      }
    }
    if (!this.el || !this.t) return;
    if ((this.relT -= dt) <= 0) {
      this.relT = 1;
      const h = this.t.querySelector('[data-hora]'), v = this.relogio();
      if (h && h.textContent !== v) h.textContent = v;
      const g = this.t.querySelector('.tl-lk big');
      if (g && g.textContent !== v) g.textContent = v;
    }
    if (this.tela !== 'camera' && this.tela !== 'mapa' && this.tela !== 'ler') return;
    this.tq -= dt;
    if (this.tq > 0 && !this.bate) return;
    this.tq = this.tela === 'mapa' ? 0.25 : 0.08;
    const c = this.t.querySelector('canvas');
    if (!c) return;
    if (this.tela === 'ler') {
      const w = 196, h = 300, k = Math.min(cv.width / w, cv.height / h);
      if (c.width !== w) (c.width = w), (c.height = h);
      return void c.getContext('2d')!.drawImage(cv, (cv.width - w * k) / 2, (cv.height - h * k) / 2, w * k, h * k, 0, 0, w, h);
    }
    if (this.tela === 'mapa') {
      this.l.mapa(c.getContext('2d')!, c.width, c.height);
      const h = this.linhas(this.l.caminho());
      const q = this.t.querySelector('[data-lista]')!;
      if (q.innerHTML !== h) q.innerHTML = h;
      return;
    }
    const a = FORMAS[this.forma][1];
    const sw = Math.min(cv.width, cv.height * a) / this.zoom, sh = sw / a;
    const corta = (d: HTMLCanvasElement, w: number) => {
      const h = Math.round(w / a);
      if (d.width !== w || d.height !== h) (d.width = w), (d.height = h);
      d.getContext('2d')!.drawImage(cv, (cv.width - sw) / 2, (cv.height - sh) / 2, sw, sh, 0, 0, w, h);
    };
    const v = c.parentElement!, m = a < 1 ? `aspect-ratio:${a};height:100%` : `aspect-ratio:${a};width:100%`;
    if (v.dataset.m !== m) (v.dataset.m = m), (v.style.cssText = m);
    corta(c, a < 1 ? 220 : 348);
    if (!this.bate) return;
    this.bate = false;
    const g = document.createElement('canvas');
    corta(g, Math.round(Math.min(1080, sw)));
    c.animate([{ opacity: 0 }, { opacity: 1 }], 260);
    g.toBlob((b) => {
      if (!b) return;
      void usa('readwrite', (s) => s.add({ img: b, lugar: this.l.lugar(), hora: this.relogio(), quando: Date.now() } satisfies Foto)).then(
        () => {
          const f = this.el && this.tela === 'camera' ? this.t.querySelector<HTMLElement>('.tl-b .f') : null;
          if (!f) return;
          f.style.backgroundImage = `url(${this.url(b)})`;
          f.animate([{ transform: 'scale(.3)' }, { transform: 'scale(1.15)', offset: 0.7 }, { transform: 'none' }], 300);
        },
        () => notify(t('ouro.r.cheio', 'Não coube: falta espaço no aparelho.'), { icon: 'warning' }),
      );
    }, 'image/jpeg', 0.88);
  }
}
