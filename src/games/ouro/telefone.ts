/* TELEFONE DO MOTORISTA — abre em pé à direita, antes dos pedais: dá para mexer com o caminhão andando. Fotos, Truquegram,
 * mensagens da viagem, mapa, empresa e rádio. Fotos e publicações ficam só no aparelho (IndexedDB) por enquanto. */
import { t } from '../../i18n';
import { sfx } from '../../3d/common/sfx';
import { esc } from '../../ui/dom';
import { notify } from '../../ui/notify';

interface Foto {
  id?: number;
  img: Blob;
  lugar: string;
  hora: string;
  quando: number;
  post?: { frase: string; curti: boolean; quando: number };
}
interface Msg {
  de: string;
  txt: string;
  hora: string;
}
export interface Liga {
  radio(): void;
  lugar(): string;
  /** hora do jogo, 0..24 */
  hora(): number;
  motorista(): string;
  empresa(): [string, string][];
  /** próximos do caminho: nome e distância */
  caminho(): [string, string][];
  mapa(x: CanvasRenderingContext2D, w: number, h: number): void;
}
type Tela = 'casa' | 'camera' | 'galeria' | 'foto' | 'edita' | 'gram' | 'post' | 'msgs' | 'mapa' | 'empresa' | 'ajustes';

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
const svg = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  camera: svg('<path d="M3 8.500h4L8.800 6h6.400L17 8.500h4V19H3z"/><circle cx="12" cy="13.400" r="3.300"/>'),
  galeria: svg('<rect x="3.500" y="4.500" width="17" height="15" rx="2.500"/><circle cx="9" cy="10" r="1.700"/><path d="M4 17l5-4 3.500 2.500L16.500 11l4 4"/>'),
  gram: svg('<path d="M5 17V8.500C5 5.800 6.800 4 9.500 4h5C17.200 4 19 5.800 19 8.500V17zM7.500 11.500h9V8.300c0-1-.6-1.600-1.600-1.600H9.100c-1 0-1.600.6-1.600 1.600zM10 14.500h4M7 17v2.500M17 17v2.500M3 9.500v3M21 9.500v3"/>'),
  msgs: svg('<path d="M4 5h16v11H10l-4.500 3.500V16H4zM8 9h8M8 12h5"/>'),
  mapa: svg('<path d="M12 21s6.500-6 6.500-11A6.500 6.500 0 0 0 5.500 10C5.500 15 12 21 12 21z"/><circle cx="12" cy="10" r="2.300"/>'),
  empresa: svg('<path d="M4 20V8l6-3.500V20M10 9h10v11H4M13.500 12.500h3M13.500 16h3"/>'),
  radio: svg('<path d="M9 17.500V6l10-2v11"/><circle cx="6.500" cy="17.500" r="2.500"/><circle cx="16.500" cy="15" r="2.500"/>'),
  ajustes: svg('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 15l5-5 4 4 2.500-2.500L20 16"/>'),
};
const FUNDOS = ['linear-gradient(160deg,#f0a040,#a83c4c 55%,#2c2450)', 'linear-gradient(160deg,#7cc4e8,#3f7f56 60%,#1f3d2a)', 'linear-gradient(160deg,#2b3a55,#0d121c)', 'linear-gradient(160deg,#e9d9b0,#b98a4a 60%,#5b3a1c)'];
const FILTROS: [string, string][] = [['Original', 'none'], ['Fim de tarde', 'sepia(.35) saturate(1.5) hue-rotate(-12deg)'], ['Vivo', 'saturate(1.55) contrast(1.1)'], ['Frio', 'saturate(.85) hue-rotate(14deg) brightness(1.06)'], ['Preto e branco', 'grayscale(1) contrast(1.15)']];
const FORMAS: [string, number][] = [['1:1', 1], ['16:9', 16 / 9], ['9:16', 9 / 16]];
const CSS = `.tl{position:absolute;z-index:30;right:calc(var(--edge-r,10px) + 136px);top:calc(var(--edge-t,8px) + 2px);bottom:calc(var(--edge-b,12px) + 2px);width:176px;box-sizing:border-box;padding:6px;border-radius:24px;background:#0c0d0f;box-shadow:0 0 0 1.5px #4a4e55,0 10px 26px rgba(0,0,0,.45);pointer-events:auto;touch-action:pan-y;animation:tlSobe .28s cubic-bezier(.2,.9,.3,1);font:500 13px/1.3 var(--font,'Fredoka',sans-serif);color:#1c1f24}
@keyframes tlSobe{from{transform:translateY(105%)}}
.tl-t{position:relative;display:flex;flex-direction:column;height:100%;border-radius:18px;overflow:hidden;background:#f5f4f1}
.tl button{min-width:0;min-height:0;border:0;padding:0;background:none;color:inherit;font:inherit;cursor:pointer;touch-action:manipulation}
.tl-s{flex:none;display:flex;justify-content:space-between;padding:5px 13px 2px;font-weight:600;font-size:12px}
.tl-c{flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch}
.tl-n{flex:none;height:30px;display:flex;align-items:center;justify-content:center}
.tl-n button{width:90px;height:30px}.tl-n button::after{content:'';display:block;width:64px;height:5px;margin:auto;border-radius:3px;background:currentColor;opacity:.75}
.tl-h{flex:none;display:flex;align-items:center;gap:6px;min-height:36px;padding:0 10px;font-weight:700;font-size:16px}
.tl-h button{width:32px;height:36px;font-size:22px;line-height:32px;margin-left:-8px}
.tl-casa{color:#fff}.tl-g{display:grid;grid-template-columns:repeat(3,1fr);gap:13px 6px;padding:12px 9px}
.tl-g button{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;font-size:11px;font-weight:600;text-shadow:0 1px 2px rgba(0,0,0,.5)}
.tl-g i{display:grid;place-items:center;width:42px;height:42px;border-radius:12px;color:#fff}.tl-g svg{width:26px;height:26px}
.tl-g u{position:absolute;right:3px;top:-5px;min-width:17px;height:17px;border-radius:9px;background:#e0301f;color:#fff;font:700 11px/17px system-ui;text-decoration:none;text-align:center}
.tl-cam{background:#000;color:#fff}.tl-v{flex:1;min-height:0;display:grid;place-items:center;overflow:hidden}.tl-v canvas,.tl-v img{display:block;max-width:100%;max-height:100%}
.tl-b{flex:none;display:flex;align-items:center;justify-content:space-between;padding:5px 12px}.tl-b button{width:44px;height:44px;font-weight:700}.tl-b svg{width:26px;height:26px}
.tl .tl-d{width:50px;height:50px;border-radius:50%;background:#fff;box-shadow:inset 0 0 0 3px #fff,inset 0 0 0 5px #000}
.tl-f{display:grid;grid-template-columns:repeat(3,1fr);gap:2px}.tl-f button{aspect-ratio:1;background:#ddd center/cover}
.tl-p{padding:8px 11px}.tl-p img{display:block;width:100%;border-radius:8px}
.tl-k{display:block;width:100%;height:38px;margin-top:7px;border-radius:10px!important;background:#e07a12!important;color:#fff!important;font-weight:700!important}
.tl-k.f{background:#e6e2da!important;color:#5a2b20!important}
.tl-r{display:flex;gap:6px;overflow:auto;padding:7px 0}.tl-r button{flex:none;height:32px;padding:0 10px;border-radius:9px;background:#e6e2da}.tl-r button.on{background:#e07a12;color:#fff}
.tl input{width:100%;box-sizing:border-box;height:36px;padding:0 9px;border:1.5px solid #cfc8ba;border-radius:9px;background:#fff;color:#1c1f24;font:500 16px/1 var(--font,'Fredoka',sans-serif)}
.tl-m{padding:8px 11px;border-bottom:1px solid #e2ded5}.tl-m b{display:flex;justify-content:space-between}.tl-m b span{font-weight:500;color:#6b675f}
.tl-l{display:flex;justify-content:space-between;gap:8px;padding:8px 11px;border-bottom:1px solid #e2ded5}.tl-l b{text-align:right}
.tl-x{padding:16px 12px;text-align:center;color:#5f5a52}
.tl-e{display:flex;align-items:center;gap:9px;padding:9px 11px}.tl-e>span{flex:none;display:grid;place-items:center;width:46px;height:46px;border-radius:50%;background:#e07a12;color:#fff;font-weight:700;font-size:21px}`;

export class Telefone {
  private el: HTMLElement | null = null;
  private tela: Tela = 'casa';
  private foto: Foto | null = null;
  private msgs: Msg[] = [];
  private novas = 0;
  private forma = 0;
  private filtro = 0;
  private bate = false;
  private tq = 0;
  private urls: string[] = [];
  private vez = 0;
  private fundo = +(localStorage.getItem('ouro-tel-fundo') ?? 0) || 0;
  /** mudou o número de mensagens por ler */
  aviso = (_n: number): void => {};
  constructor(private wrap: HTMLElement, private l: Liga) {}
  get aberto(): boolean {
    return !!this.el;
  }
  private relogio(): string {
    const m = Math.floor(this.l.hora() * 60);
    return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  }
  msg(de: string, txt: string): void {
    this.msgs.unshift({ de, txt, hora: this.relogio() });
    this.msgs.length = Math.min(30, this.msgs.length);
    if (this.el && this.tela === 'msgs') return void this.vai('msgs');
    this.aviso(++this.novas);
    // só o numerinho: refazer a tela aqui engolia o toque de quem já estava com o dedo nela
    const b = this.el?.querySelector('[data-app=msgs]');
    if (b) (b.querySelector('u') ?? b.appendChild(document.createElement('u'))).textContent = String(this.novas);
  }
  troca(): void {
    if (this.el) return this.fecha();
    const el = (this.el = document.createElement('div'));
    el.className = 'tl';
    el.setAttribute('data-touch-ignore', '');
    el.innerHTML = `<style>${CSS}</style>`;
    // o dedo no telefone não gira a câmera nem o volante; a letra digitada não dirige
    for (const e of ['pointerdown', 'pointermove', 'touchstart', 'touchmove', 'wheel', 'keydown', 'keyup']) el.addEventListener(e, (q) => q.stopPropagation(), { passive: true });
    this.wrap.appendChild(el);
    void this.vai('casa');
  }
  fecha(): void {
    this.vez++;
    this.solta();
    this.el?.remove();
    this.el = null;
  }
  private solta(): void {
    this.urls.forEach((u) => URL.revokeObjectURL(u));
    this.urls = [];
  }
  private url(b: Blob): string {
    const u = URL.createObjectURL(b);
    this.urls.push(u);
    return u;
  }
  /** `q.volta` = tela da seta; sem ela não tem barra de título */
  private pinta(q: { titulo?: string; volta?: Tela; corpo: string; classe?: string; fundo?: string }): void {
    const el = this.el!;
    // o estilo fica fora do que é trocado: refeito junto, a animação de subir recomeçava a cada tela
    el.querySelector('.tl-t')?.remove();
    el.insertAdjacentHTML('beforeend', `<div class="tl-t ${q.classe ?? ''}" ${q.fundo ? `style="background:${q.fundo}"` : ''}><div class="tl-s"><span data-hora>${this.relogio()}</span><span>${esc(this.l.lugar().split(',')[0])}</span></div>
${q.titulo ? `<div class="tl-h"><button data-volta aria-label="${esc(t('ouro.t.volta', 'Voltar'))}">‹</button>${esc(q.titulo)}</div>` : ''}${q.corpo}<div class="tl-n"><button data-casa aria-label="${esc(t('ouro.t.casa', 'Início'))}"></button></div></div>`);
    this.toque('[data-volta]', () => void this.vai(q.volta ?? 'casa'));
    this.toque('[data-casa]', () => (this.tela === 'casa' ? this.fecha() : void this.vai('casa')));
  }
  private toque(s: string, f: (b: HTMLElement) => void): void {
    this.el?.querySelectorAll<HTMLElement>(s).forEach((b) => (b.onclick = () => (sfx.click(), f(b))));
  }
  private async vai(tela: Tela): Promise<void> {
    if (!this.el) return;
    const vez = ++this.vez;
    this.tela = tela;
    let fotos: Foto[] = [];
    if (tela === 'galeria' || tela === 'gram') {
      fotos = ((await usa('readonly', (s) => s.getAll()).catch(() => [])) as Foto[]).reverse();
      if (vez !== this.vez || !this.el) return;
    }
    this.solta();
    const f = this.foto;
    if (tela === 'casa') {
      const app = (k: string, n: string, cor: string, u = 0) => `<button data-app="${k}"><i style="background:${cor}">${I[k as keyof typeof I]}</i>${esc(n)}${u ? `<u>${u}</u>` : ''}</button>`;
      this.pinta({ classe: 'tl-casa', fundo: FUNDOS[this.fundo % FUNDOS.length], corpo: `<div class="tl-c"><div class="tl-g">${app('camera', t('ouro.t.camera', 'Câmera'), '#3c4148')}${app('galeria', t('ouro.t.galeria', 'Galeria'), '#2f7fc4')}${app('gram', 'Truquegram', 'linear-gradient(45deg,#f2a51c,#d8432e 55%,#8e2f86)')}${app('msgs', t('ouro.t.msgs', 'Mensagens'), '#2a9a56', this.novas)}${app('mapa', t('ouro.t.mapa', 'Mapa'), '#1261b8')}${app('empresa', t('ouro.t.empresa', 'Empresa'), '#8a5a1c')}${app('radio', t('ouro.t.radio', 'Rádio'), '#b03a5b')}${app('ajustes', t('ouro.t.fundo', 'Fundo'), '#5b6472')}</div></div>` });
      this.toque('[data-app]', (b) => {
        const k = b.dataset.app!;
        if (k === 'radio') return this.fecha(), this.l.radio();
        if (k === 'ajustes') {
          this.fundo = (this.fundo + 1) % FUNDOS.length;
          localStorage.setItem('ouro-tel-fundo', String(this.fundo));
          return void this.vai('casa');
        }
        void this.vai(k as Tela);
      });
    } else if (tela === 'camera') {
      this.pinta({ classe: 'tl-cam', corpo: `<div class="tl-v"><canvas></canvas></div><div class="tl-b"><button data-ir>${I.galeria}</button><button class="tl-d" data-foto aria-label="${esc(t('ouro.t.tira', 'Tirar foto'))}"></button><button data-forma>${FORMAS[this.forma][0]}</button></div>` });
      this.toque('[data-ir]', () => void this.vai('galeria'));
      this.toque('[data-foto]', () => (this.bate = true));
      this.toque('[data-forma]', (b) => (b.textContent = FORMAS[(this.forma = (this.forma + 1) % FORMAS.length)][0]));
      this.tq = 0;
    } else if (tela === 'galeria') {
      this.pinta({ titulo: t('ouro.t.galeria', 'Galeria'), corpo: `<div class="tl-c">${fotos.length ? `<div class="tl-f">${fotos.map((q, i) => `<button data-i="${i}" style="background-image:url(${this.url(q.img)})"></button>`).join('')}</div>` : `<p class="tl-x">${esc(t('ouro.t.semFoto', 'Nenhuma foto ainda. Tire a primeira na Câmera.'))}</p>`}</div>` });
      this.toque('[data-i]', (b) => ((this.foto = fotos[+b.dataset.i!]), void this.vai('foto')));
    } else if (tela === 'foto' && f) {
      this.pinta({ titulo: t('ouro.t.foto', 'Foto'), volta: 'galeria', corpo: `<div class="tl-c"><div class="tl-p"><img src="${this.url(f.img)}"><div style="margin-top:6px">${esc(f.lugar)} · ${esc(f.hora)}</div><button class="tl-k" data-pub>${esc(t('ouro.t.publica', 'Publicar no Truquegram'))}</button><button class="tl-k f" data-x>${esc(t('ouro.t.apaga', 'Apagar foto'))}</button></div></div>` });
      this.toque('[data-pub]', () => ((this.filtro = 0), void this.vai('edita')));
      this.apaga('galeria');
    } else if (tela === 'edita' && f) {
      this.pinta({ titulo: t('ouro.t.nova', 'Nova publicação'), volta: 'foto', corpo: `<div class="tl-c"><div class="tl-p"><img src="${this.url(f.img)}"><div class="tl-r">${FILTROS.map(([n], i) => `<button data-fi="${i}" class="${i === this.filtro ? 'on' : ''}">${esc(n)}</button>`).join('')}</div><input maxlength="90" placeholder="${esc(t('ouro.t.frase', 'Escreva uma frase'))}"><button class="tl-k" data-ok>${esc(t('ouro.t.postar', 'Publicar'))}</button></div></div>` });
      const img = this.el.querySelector('img')!;
      this.toque('[data-fi]', (b) => {
        this.filtro = +b.dataset.fi!;
        img.style.filter = FILTROS[this.filtro][1];
        this.el!.querySelectorAll('[data-fi]').forEach((q) => q.classList.toggle('on', q === b));
      });
      this.toque('[data-ok]', () => void this.publica(f, img, this.el!.querySelector('input')!.value.trim()));
    } else if (tela === 'gram') {
      const p = fotos.filter((q) => q.post).sort((a, b) => b.post!.quando - a.post!.quando);
      const n = this.l.motorista();
      this.pinta({ titulo: 'Truquegram', corpo: `<div class="tl-c"><div class="tl-e"><span>${esc(n.slice(0, 1).toUpperCase())}</span><div><b>${esc(n)}</b><br>${esc(t('ouro.t.posts', '{n} publicações', { n: p.length }))}</div></div><div class="tl-p" style="padding-top:0"><button class="tl-k" style="margin:0" data-ir>${esc(t('ouro.t.nova', 'Nova publicação'))}</button></div>${p.length ? `<div class="tl-f">${p.map((q, i) => `<button data-i="${i}" style="background-image:url(${this.url(q.img)})"></button>`).join('')}</div>` : `<p class="tl-x">${esc(t('ouro.t.semPost', 'Seu perfil está vazio. Publique uma foto da estrada.'))}</p>`}</div>` });
      this.toque('[data-ir]', () => void this.vai('camera'));
      this.toque('[data-i]', (b) => ((this.foto = p[+b.dataset.i!]), void this.vai('post')));
    } else if (tela === 'post' && f?.post) {
      const p = f.post;
      this.pinta({ titulo: this.l.motorista(), volta: 'gram', corpo: `<div class="tl-c"><div class="tl-p"><div style="margin-bottom:5px">${esc(f.lugar)}</div><img src="${this.url(f.img)}">${p.frase ? `<div style="margin-top:7px">${esc(p.frase)}</div>` : ''}<button class="tl-k ${p.curti ? '' : 'f'}" data-c>${esc(p.curti ? t('ouro.t.curtiu', 'Curtido') : t('ouro.t.curtir', 'Curtir'))}</button><button class="tl-k f" data-x>${esc(t('ouro.t.apaga', 'Apagar foto'))}</button></div></div>` });
      this.toque('[data-c]', () => {
        p.curti = !p.curti;
        void usa('readwrite', (s) => s.put(f)).then(() => this.vai('post'));
      });
      this.apaga('gram');
    } else if (tela === 'msgs') {
      this.novas = 0;
      this.aviso(0);
      this.pinta({ titulo: t('ouro.t.msgs', 'Mensagens'), corpo: `<div class="tl-c">${this.msgs.length ? this.msgs.map((m) => `<div class="tl-m"><b>${esc(m.de)}<span>${m.hora}</span></b>${esc(m.txt)}</div>`).join('') : `<p class="tl-x">${esc(t('ouro.t.semMsg', 'Nenhuma mensagem nesta viagem.'))}</p>`}</div>` });
    } else if (tela === 'mapa') {
      this.pinta({ titulo: t('ouro.t.mapa', 'Mapa'), corpo: `<canvas width="492" height="330" style="flex:none;display:block;width:100%"></canvas><div class="tl-c" data-lista></div>` });
      this.tq = 0;
    } else if (tela === 'empresa') {
      this.pinta({ titulo: t('ouro.t.empresa', 'Empresa'), corpo: `<div class="tl-c">${this.linhas(this.l.empresa())}</div>` });
    } else void this.vai('casa');
  }
  private linhas(l: [string, string][]): string {
    return l.map(([a, b]) => `<div class="tl-l">${esc(a)}<b>${esc(b)}</b></div>`).join('');
  }
  private apaga(volta: Tela): void {
    this.toque('[data-x]', (b) => {
      if (!b.dataset.ok) return void ((b.dataset.ok = '1'), (b.textContent = t('ouro.r.certeza', 'Apagar mesmo?')));
      void usa('readwrite', (s) => s.delete(this.foto!.id!)).then(() => this.vai(volta));
    });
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
      void this.vai('gram');
    } catch {
      notify(t('ouro.r.cheio', 'Não coube: falta espaço no aparelho.'), { icon: 'warning' });
    }
  }
  /** logo depois de desenhar o quadro do jogo: visor da câmera, clique da foto e o mapa vivo */
  quadro(dt: number, cv: HTMLCanvasElement): void {
    if (!this.el || (this.tela !== 'camera' && this.tela !== 'mapa')) return;
    this.tq -= dt;
    if (this.tq > 0 && !this.bate) return;
    this.tq = this.tela === 'mapa' ? 0.25 : 0.08;
    const c = this.el.querySelector('canvas');
    if (!c) return;
    if (this.tela === 'mapa') {
      this.l.mapa(c.getContext('2d')!, c.width, c.height);
      const h = this.linhas(this.l.caminho());
      const q = this.el.querySelector('[data-lista]')!;
      if (q.innerHTML !== h) q.innerHTML = h;
      return;
    }
    const a = FORMAS[this.forma][1];
    const sw = Math.min(cv.width, cv.height * a), sh = sw / a;
    const corta = (d: HTMLCanvasElement, w: number) => {
      const h = Math.round(w / a);
      if (d.width !== w || d.height !== h) (d.width = w), (d.height = h);
      d.getContext('2d')!.drawImage(cv, (cv.width - sw) / 2, (cv.height - sh) / 2, sw, sh, 0, 0, w, h);
    };
    corta(c, a < 1 ? 220 : 320);
    if (!this.bate) return;
    this.bate = false;
    const g = document.createElement('canvas');
    corta(g, Math.round(Math.min(1080, sw)));
    c.animate([{ opacity: 0 }, { opacity: 1 }], 260);
    g.toBlob((b) => {
      if (!b) return;
      void usa('readwrite', (s) => s.add({ img: b, lugar: this.l.lugar(), hora: this.relogio(), quando: Date.now() } satisfies Foto)).then(
        () => notify(t('ouro.t.salva', 'Foto na galeria')),
        () => notify(t('ouro.r.cheio', 'Não coube: falta espaço no aparelho.'), { icon: 'warning' }),
      );
    }, 'image/jpeg', 0.88);
  }
}
