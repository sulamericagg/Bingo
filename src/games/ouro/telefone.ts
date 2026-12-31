/* TELEFONE DO MOTORISTA — abre em pé à direita, antes dos pedais: dá para mexer com o caminhão andando.
 * Bloqueio com avisos, tela inicial com o tempo, Prosa (conversa e ligação), Truquegram, Câmera, Galeria, Mapa, Tempo, Empresa.
 * Fotos, publicações e conversas ficam só no aparelho (IndexedDB / localStorage) por enquanto. */
import { t } from '../../i18n';
import { sfx } from '../../3d/common/sfx';
import { esc } from '../../ui/dom';
import { notify } from '../../ui/notify';
import { CSS } from './telefone-css';
import { manda } from './photo';

interface Foto {
  id?: number;
  img: Blob;
  lugar: string;
  hora: string;
  quando: number;
  post?: { frase: string; curti: boolean; quando: number };
}
export type Quem = 'empresa' | 'cliente' | 'socorro';
interface Msg {
  q: Quem;
  eu?: boolean;
  txt: string;
  hora: string;
  nova?: boolean;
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
  empresa(): [string, string][];
  /** próximos do caminho: nome e distância */
  caminho(): [string, string][];
  mapa(x: CanvasRenderingContext2D, w: number, h: number): void;
  tempo(): Tempo;
  /** o que a pessoa responde, com os números da viagem de agora */
  responde(q: Quem, txt: string): string;
  fala(txt: string): void;
}
type Tela = 'bloqueio' | 'casa' | 'camera' | 'galeria' | 'foto' | 'edita' | 'gram' | 'perfil' | 'story' | 'prosa' | 'conversa' | 'ligacao' | 'mapa' | 'tempo' | 'empresa' | 'ajustes';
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
  fone: svg('<path d="M6.500 3.500l3 4.500-2 2.500c1 2.500 3 4.500 5.500 5.700l2.500-2.200 4.500 3-1 3.500c-8 1.500-16.500-7-15.500-15.500z" fill="currentColor"/>', 1),
  envia: svg('<path d="M4 12l16-8-5 17-3.500-7z" fill="currentColor"/>', 1.4),
  camera: svg('<path d="M3 8.500h4L8.800 6h6.400L17 8.500h4V19H3z"/><circle cx="12" cy="13.400" r="3.300"/>'),
  casa: svg('<path d="M4 11l8-7 8 7v9h-5.500v-5.500h-5V20H4z"/>'),
  mais: svg('<path d="M12 5v14M5 12h14"/>', 2.3),
  gente: svg('<circle cx="12" cy="8.500" r="4"/><path d="M4.500 20.500c.8-4.300 3.800-6 7.500-6s6.700 1.700 7.500 6"/>'),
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
  gram: app('#f9a825', '#a82f8f', `<path d="M13 33V18c0-4 2.500-6.500 6.500-6.500h9c4 0 6.500 2.500 6.500 6.500v15z" ${L}/><path d="M17.500 23v-4.500c0-1.500 1-2.500 2.500-2.500h8c1.500 0 2.500 1 2.500 2.500V23z" fill="#fff"/><circle cx="18.500" cy="28" r="1.800" fill="#fff"/><circle cx="29.500" cy="28" r="1.800" fill="#fff"/><path d="M17 33v3.500M31 33v3.500" ${L}/>`),
  prosa: app('#56e08a', '#16a34a', '<path d="M9 12.500h22a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H19l-6 5v-5H9a3 3 0 0 1-3-3v-10a3 3 0 0 1 3-3z" fill="#fff"/><path d="M36.500 20H39a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3v4.500L34 35H24.500" fill="none" stroke="#fff" stroke-width="2.600" stroke-linejoin="round"/>'),
  mapa: app('#e8f0dc', '#cfe0bd', '<path d="M0 34L48 14v9L0 43z" fill="#fff"/><path d="M16 48L30 0h7L24 48z" fill="#f7cf5b"/><path d="M24 36s9-8.500 9-15.500a9 9 0 0 0-18 0C15 27.500 24 36 24 36z" fill="#e23c33"/><circle cx="24" cy="20.500" r="3.500" fill="#fff"/>'),
  tempo: app('#2f8fe8', '#7cc4f7', '<circle cx="19" cy="19" r="8" fill="#ffd23e"/><path d="M17 37a7 7 0 0 1-.6-14A9 9 0 0 1 34 22.500 7.300 7.300 0 0 1 33.500 37z" fill="#fff"/>'),
  empresa: app('#f0a13a', '#c0651a', '<path d="M10 37V17l12-6.500V37zM24.500 19.500H38V37H24.500z" fill="#fff"/><path d="M14 20h4M14 26h4M14 32h4M29 25h5M29 31h5" stroke="#c0651a" stroke-width="2.400"/>'),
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
const CHAVE = 'ouro-prosa';
const DIA = 86400000;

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
  }
  get aberto(): boolean {
    return !!this.el;
  }
  private get novas(): number {
    return this.msgs.filter((m) => m.nova).length;
  }
  private quem(q: Quem): { nome: string; cor: string; ini: string } {
    if (q === 'empresa') return { nome: this.l.motorista(), cor: '#c0651a', ini: this.l.motorista().slice(0, 1).toUpperCase() };
    return q === 'cliente' ? { nome: t('ouro.t.cliente', 'Cliente da carga'), cor: '#2f6fb5', ini: 'C' } : { nome: t('ouro.t.socorro', 'Socorro na estrada'), cor: '#b3302a', ini: 'S' };
  }
  private av(q: Quem): string {
    const c = this.quem(q);
    return `<span class="tl-av" style="--c:${c.cor}">${esc(c.ini)}</span>`;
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
  msg(q: Quem, txt: string): void {
    const vendo = !!this.el && this.tela === 'conversa' && this.com === q;
    this.msgs.push({ q, txt, hora: this.relogio(), nova: !vendo });
    this.guarda();
    this.aviso(this.novas);
    if (!this.el) return;
    if (vendo) return this.baloes();
    if (this.tela === 'prosa') return void this.vai('prosa');
    const b = this.t.querySelector('.tl-a[data-app=prosa]');
    if (b) (b.querySelector('u') ?? b.appendChild(document.createElement('u'))).textContent = String(this.novas);
    // faixa no alto do aparelho; o toque abre a conversa
    const f = document.createElement('button');
    f.className = 'tl-nt tl-bn';
    f.innerHTML = `<i>${APP.prosa}</i><p><b>${esc(this.quem(q).nome)}</b>${esc(txt)}</p>`;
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
    n.innerHTML = `<div class="tl-s"><span data-hora>${this.relogio()}</span><span>${I.sinal}${I.pilha}</span></div>${corpo}<div class="tl-n" data-touch-ignore></div>`;
    if (anda === 'fecha' || anda === 'tras') q.prepend(n);
    else q.appendChild(n);
    this.t = n;
    n.querySelectorAll<HTMLElement>('[data-rosto]').forEach((s) => {
      const r = this.l.rosto(96);
      if (r) s.replaceChildren(r);
    });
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
    const vez = ++this.vez;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    let fotos: Foto[] = [];
    if (['galeria', 'gram', 'perfil', 'camera', 'story', 'ajustes'].includes(tela)) {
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
      story: () => this.story(anda, posts),
      prosa: () => this.prosa(anda),
      conversa: () => this.conversa(anda),
      ligacao: () => this.ligacao(anda),
      mapa: () => {
        this.pinta(`${this.topo(t('ouro.t.mapa', 'Mapa'), null)}<canvas width="696" height="453" style="flex:none;display:block;width:100%"></canvas><div class="tl-c" style="padding-top:8px" data-lista></div>`, anda);
        this.tq = 0;
      },
      tempo: () => this.tempo(anda),
      empresa: () => this.pinta(`${this.topo(t('ouro.t.empresa', 'Empresa'), null)}<div class="tl-c">${this.linhas(this.l.empresa())}</div>`, anda),
      ajustes: () => this.ajustes(anda, fotos),
    })[tela]();
    this.toque('[data-volta]', (b) => void this.vai(b.dataset.volta as Tela, 'tras'));
  }
  private bloqueio(anda: Anda): void {
    const n = this.msgs.filter((m) => m.nova).slice(-2).reverse();
    this.pinta(`<div class="tl-lk">${esc(this.l.lugar())}<big>${this.relogio()}</big></div><div style="margin-top:6px">${n.map((m) => `<button class="tl-nt" data-q="${m.q}"><i>${APP.prosa}</i><p><b>${esc(this.quem(m.q).nome)}</b>${esc(m.txt)}</p></button>`).join('')}</div><div class="tl-lb"><button data-app="prosa" aria-label="${esc(t('ouro.t.msgs', 'Mensagens'))}">${I.envia}</button><button data-app="camera" aria-label="${esc(t('ouro.t.camera', 'Câmera'))}">${I.camera}</button></div>`, anda, { fundo: this.fundo() });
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
    const semNome = (k: string, n: string, u = 0) => a(k, n, u).replace(/<span>.*?<\/span>/, '');
    this.pinta(
      `<button class="tl-w" style="${this.ceuCor(w)}" data-app="tempo"><div><span>${esc(w.lugar)}<big>${w.graus}°</big></span><small>${esc(NOMECEU(w.ceu))}</small></div>${this.horas(w)}</button>
<div class="tl-g">${a('galeria', t('ouro.t.fotos', 'Fotos'))}${a('mapa', t('ouro.t.mapa', 'Mapa'))}${a('empresa', t('ouro.t.empresa', 'Empresa'))}${a('radio', t('ouro.t.radio', 'Rádio'))}${a('tempo', t('ouro.t.tempo', 'Tempo'))}${a('ajustes', t('ouro.t.ajustes', 'Ajustes'))}</div>
<div class="tl-d">${semNome('fone', t('ouro.t.ligar', 'Ligar'))}${semNome('prosa', 'Prosa', this.novas)}${semNome('gram', 'Truquegram')}${semNome('camera', t('ouro.t.camera', 'Câmera'))}</div>`,
      anda,
      { fundo: this.fundo() },
    );
    this.toque('[data-app]', (b) => {
      const k = b.dataset.app!;
      this.origem = (b.querySelector('i') && !b.classList.contains('tl-w') ? b.querySelector('i')! : b).getBoundingClientRect();
      if (k === 'radio') return this.fecha(), this.l.radio();
      if (k === 'fone') this.com = 'empresa';
      void this.vai(k === 'fone' ? 'ligacao' : (k as Tela), 'abre');
    });
  }
  // ----- Prosa
  private prosa(anda: Anda): void {
    const l = (['empresa', 'cliente', 'socorro'] as Quem[]).map((q) => ({ q, m: this.msgs.filter((m) => m.q === q) })).sort((a, b) => this.msgs.lastIndexOf(b.m[b.m.length - 1]) - this.msgs.lastIndexOf(a.m[a.m.length - 1]));
    this.pinta(
      `${this.topo('Prosa', null)}<div class="tl-c">${l
        .map(({ q, m }) => {
          const u = m[m.length - 1], n = m.filter((e) => e.nova).length;
          return `<button class="tl-z" data-q="${q}">${this.av(q)}<div><b>${esc(this.quem(q).nome)}</b><p>${esc(u ? (u.eu ? '✓✓ ' : '') + u.txt : t('ouro.t.comeca', 'Toque para conversar'))}</p></div><span>${u?.hora ?? ''}${n ? `<u>${n}</u>` : ''}</span></button>`;
        })
        .join('')}</div>`,
      anda,
    );
    this.toque('[data-q]', (b) => ((this.com = b.dataset.q as Quem), void this.vai('conversa', 'frente')));
  }
  private baloes(digita = false): void {
    const c = this.t.querySelector('.tl-cv');
    if (!c) return;
    const m = this.msgs.filter((e) => e.q === this.com);
    c.innerHTML = m.map((e, i) => `<p class="${e.eu ? 'eu' : ''}" ${i < m.length - 1 ? 'style="animation:none"' : ''}>${esc(e.txt)}<small class="${e.eu && m.slice(i).some((r) => !r.eu) ? 'l' : ''}">${e.hora}${e.eu ? ' ✓✓' : ''}</small></p>`).join('') + (digita ? '<p class="dg">•••</p>' : '');
    c.scrollTop = c.scrollHeight;
  }
  private conversa(anda: Anda): void {
    const q = this.com;
    this.msgs.forEach((m) => m.q === q && delete m.nova);
    this.guarda();
    this.aviso(this.novas);
    const pronto = q === 'empresa' ? [t('ouro.t.q1', 'Quanto falta?'), t('ouro.t.q2', 'Quanto paga?'), t('ouro.t.q3', 'Como está a carga?')] : q === 'cliente' ? [t('ouro.t.q4', 'Estou chegando'), t('ouro.t.q5', 'Vou atrasar'), t('ouro.t.q6', 'A carga está bem')] : [t('ouro.t.q7', 'Onde tem posto?'), t('ouro.t.q8', 'Bati o caminhão')];
    this.pinta(`<div class="tl-h"><button data-volta="prosa" aria-label="${esc(t('ouro.t.volta', 'Voltar'))}">${I.volta}</button><span>${esc(this.quem(q).nome)}</span><button data-liga aria-label="${esc(t('ouro.t.ligar', 'Ligar'))}">${I.fone}</button></div><div class="tl-c tl-cv"></div><div class="tl-ch">${pronto.map((p) => `<button data-p>${esc(p)}</button>`).join('')}</div><form class="tl-in"><input maxlength="140" enterkeyhint="send" placeholder="${esc(t('ouro.t.escreve', 'Mensagem'))}"><button aria-label="${esc(t('ouro.t.envia', 'Enviar'))}">${I.envia}</button></form>`, anda);
    this.baloes();
    const envia = (txt: string) => {
      if (!txt) return;
      this.msgs.push({ q, eu: true, txt, hora: this.relogio() });
      this.guarda();
      this.baloes();
      this.depois(500, () => this.baloes(true));
      const r = this.l.responde(q, txt);
      // a resposta chega mesmo com o aparelho já guardado
      setTimeout(() => this.msg(q, r), 1700);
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
  private ligacao(anda: Anda): void {
    const q = this.com, c = this.quem(q);
    this.pinta(`${this.av(q)}<b style="font-size:16px">${esc(c.nome)}</b><span data-st>${esc(t('ouro.t.chamando', 'Chamando…'))}</span><p></p><button data-fim aria-label="${esc(t('ouro.t.desliga', 'Encerrar'))}"><span style="display:block;transform:rotate(0)">${I.fone}</span></button>`, anda, { classe: 'tl-lg' });
    const st = this.t.querySelector('[data-st]')!, p = this.t.querySelector('p')!;
    const sai = () => void this.vai('casa', 'fecha');
    this.toque('[data-fim]', sai);
    this.depois(2200, () => {
      const r = this.l.responde(q, q === 'empresa' ? 'falta' : q === 'socorro' ? 'posto' : 'chegando');
      p.textContent = r;
      this.l.fala(r);
      let s = 0;
      const anda = () => {
        st.textContent = `00:${String(s++).padStart(2, '0')}`;
        if (s > 9) sai();
        else this.depois(1000, anda);
      };
      anda();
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
    this.pinta(`${this.topo(`${f.lugar} · ${f.hora}`, 'galeria', `<button data-x aria-label="${esc(t('ouro.t.apaga', 'Apagar foto'))}">${I.lixo}</button>`)}<div class="tl-c"><div class="tl-p"><img src="${this.url(f.img)}"><button class="tl-k" data-pub>${esc(t('ouro.t.publica', 'Publicar no Truquegram'))}</button><button class="tl-k f" data-fd>${esc(t('ouro.t.papel', 'Usar de fundo'))}</button><button class="tl-k f" data-env>${esc(t('ouro.t.enviar', 'Enviar para fora do jogo'))}</button></div></div>`, anda);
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
  // ----- Truquegram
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
      `<div class="tl-gh">Truquegram</div><div class="tl-c" style="padding-bottom:58px"><div class="tl-st"><button data-story><span class="tl-an ${novo ? 'n' : ''}">${this.rosto()}</span>${esc(t('ouro.t.seu', 'Seu story'))}</button></div>${
        posts
          .map((q, i) => `<div class="tl-po" data-post="${i}"><header>${this.rosto()}<div><b>${nome}</b><small>${esc(q.lugar)}</small></div><button data-x${i} aria-label="${esc(t('ouro.t.apaga', 'Apagar foto'))}">${I.lixo}</button></header><div class="tl-im" data-im="${i}"><img src="${this.url(q.img)}"></div><div class="tl-ac"><button data-c="${i}" class="${q.post!.curti ? 'on' : ''}" aria-label="${esc(t('ouro.t.curtir', 'Curtir'))}">${I.coracao}</button><button data-e="${i}" aria-label="${esc(t('ouro.t.enviar', 'Enviar para fora do jogo'))}">${I.leva}</button></div>${q.post!.frase ? `<p><b>${nome}</b> ${esc(q.post!.frase)}</p>` : ''}<p><small>${this.quanto(q.post!.quando)}</small></p></div>`)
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
  private perfil(anda: Anda, posts: Foto[]): void {
    this.pinta(
      `${this.topo(this.l.motorista(), null)}<div class="tl-c" style="padding-bottom:40px"><div class="tl-pf"><div>${this.rosto()}<u><b>${posts.length}</b>${esc(t('ouro.t.publicacoes', 'publicações'))}</u></div><p><b>${esc(this.l.motorista())}</b><br>${esc(this.l.lugar())}</p><button class="tl-k f" data-nv="camera">${esc(t('ouro.t.nova', 'Nova publicação'))}</button></div>${this.grade(posts)}</div>${this.naveg('perfil')}`,
      anda,
    );
    this.toque('[data-nv]', (b) => b.dataset.nv !== 'perfil' && void this.vai(b.dataset.nv as Tela));
    this.toque('[data-i]', (b) => void this.vai('gram', 'frente').then(() => this.t.querySelector(`[data-post="${b.dataset.i}"]`)?.scrollIntoView()));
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
  private ajustes(anda: Anda, fotos: Foto[]): void {
    const f = fotos.slice(0, 7);
    this.pinta(`${this.topo(t('ouro.t.papelde', 'Papel de parede'), null)}<div class="tl-c"><div class="tl-pp">${FUNDOS.map((g, i) => `<button data-pp="${i}" class="${this.papel === String(i) ? 'on' : ''}" style="background:${g}"></button>`).join('')}${f.map((q) => `<button data-pp="f${q.id}" class="${this.papel === `f${q.id}` ? 'on' : ''}" style="background-image:url(${this.url(q.img)})"></button>`).join('')}</div></div>`, anda);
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
    } catch {
      notify(t('ouro.r.cheio', 'Não coube: falta espaço no aparelho.'), { icon: 'warning' });
    }
  }
  private relT = 0;
  /** logo depois de desenhar o quadro do jogo: relógio, visor da câmera, clique da foto e o mapa vivo */
  quadro(dt: number, cv: HTMLCanvasElement): void {
    if (!this.el || !this.t) return;
    if ((this.relT -= dt) <= 0) {
      this.relT = 1;
      const h = this.t.querySelector('[data-hora]'), v = this.relogio();
      if (h && h.textContent !== v) h.textContent = v;
      const g = this.t.querySelector('.tl-lk big');
      if (g && g.textContent !== v) g.textContent = v;
    }
    if (this.tela !== 'camera' && this.tela !== 'mapa') return;
    this.tq -= dt;
    if (this.tq > 0 && !this.bate) return;
    this.tq = this.tela === 'mapa' ? 0.25 : 0.08;
    const c = this.t.querySelector('canvas');
    if (!c) return;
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
