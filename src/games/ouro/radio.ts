/* RÁDIO DO JOGADOR — cada pasta de músicas vira uma emissora com o nome dela. Os arquivos saem do próprio aparelho e ficam só
 * nele (IndexedDB): nada sobe para o servidor e ninguém mais ouve. Banco apagado se recria sozinho. */
import { t } from '../../i18n';
import { esc } from '../../ui/dom';
import { notify } from '../../ui/notify';

interface Faixa {
  id?: number;
  radio: string;
  nome: string;
  som: Blob;
}
let banco: Promise<IDBDatabase> | null = null;
const abre = (): Promise<IDBDatabase> =>
  (banco ??= new Promise((ok, no) => {
    const r = indexedDB.open('ouro-jogador', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('radios', { keyPath: 'nome' });
      r.result.createObjectStore('faixas', { keyPath: 'id', autoIncrement: true }).createIndex('radio', 'radio');
    };
    r.onsuccess = () => {
      r.result.onclose = r.result.onversionchange = () => (r.result.close(), (banco = null));
      ok(r.result);
    };
    r.onerror = () => ((banco = null), no(r.error));
  }));
async function usa<T>(loja: string, modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await abre()).transaction(loja, modo);
  const q = f(tx.objectStore(loja));
  return new Promise((ok, no) => {
    tx.oncomplete = () => ok(q.result);
    tx.onabort = tx.onerror = () => no(tx.error);
  });
}
const radios = async (): Promise<string[]> => (await usa('radios', 'readonly', (s) => s.getAll())).map((r: { nome: string }) => r.nome);
const chaves = (r: string): Promise<IDBValidKey[]> => usa('faixas', 'readonly', (s) => s.index('radio').getAllKeys(r));
const limpo = (n: string): string => n.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_]+/g, ' ').trim().slice(0, 60);

/** toca uma emissora: ordem embaralhada, só repete depois de passar todas */
class Toca {
  private a: HTMLAudioElement | null = null;
  private url = '';
  private fila: IDBValidKey[] = [];
  private ultima: IDBValidKey | null = null;
  private vez = 0;
  nome = '';
  faixa = '';
  muda = (): void => {};
  volume = 0.6;
  get on(): boolean {
    return !!this.nome;
  }
  async liga(nome: string): Promise<boolean> {
    this.desliga();
    this.nome = nome;
    this.fila = [];
    return this.proxima();
  }
  async proxima(erros = 0): Promise<boolean> {
    const vez = ++this.vez, nome = this.nome;
    try {
      if (!this.fila.length) {
        const l = await chaves(nome);
        for (let i = l.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [l[i], l[j]] = [l[j], l[i]];
        }
        if (l.length > 1 && l[l.length - 1] === this.ultima) l.unshift(l.pop()!);
        this.fila = l;
      }
      const id = this.fila.pop();
      if (id === undefined || erros > 5) return this.desliga(), false;
      const f: Faixa | undefined = await usa('faixas', 'readonly', (s) => s.get(id));
      if (vez !== this.vez) return false;
      if (!f) return this.proxima(erros + 1);
      this.ultima = id;
      this.solta();
      const a = (this.a = new Audio((this.url = URL.createObjectURL(f.som))));
      a.volume = this.volume;
      a.onended = () => void this.proxima();
      this.faixa = f.nome;
      await a.play();
      this.muda();
      return true;
    } catch {
      // arquivo que o aparelho não sabe tocar: passa para o próximo
      return vez === this.vez && this.nome ? this.proxima(erros + 1) : false;
    }
  }
  pausa(on: boolean): void {
    if (!this.a) return;
    if (on) this.a.pause();
    else void this.a.play().catch(() => {});
  }
  som(v: number): void {
    this.volume = v;
    if (this.a && Math.abs(this.a.volume - v) > 0.01) this.a.volume = v;
  }
  private solta(): void {
    if (this.a) (this.a.onended = null), this.a.pause(), this.a.removeAttribute('src');
    if (this.url) URL.revokeObjectURL(this.url);
    this.a = null;
    this.url = '';
  }
  desliga(): void {
    this.vez++;
    this.solta();
    this.nome = this.faixa = '';
    this.muda();
  }
}
export const radio = new Toca();
document.addEventListener('visibilitychange', () => radio.pausa(document.hidden));

const CSS = `.or-l{display:flex;flex-direction:column;gap:7px;margin:8px 0;max-height:42vh;overflow:auto}
.or-r{display:flex;align-items:center;gap:7px;padding:7px 9px;border-radius:10px;background:#efe4cb}
.or-m{color:#33261a}.or-m .or-v{color:inherit}.or-r{color:#33261a}
.or-r.on{background:#ffd978}
.or-r>div{flex:1;min-width:0}.or-r b,.or-r small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.or-r b{font:700 16px/1.2 var(--font,'Fredoka',sans-serif)}.or-r small{font:500 12px/1.3 var(--font,'Fredoka',sans-serif);color:#6d5638}
.or-r button,.or-n button{flex:none;height:36px;padding:0 11px;border:0;border-radius:9px;background:#5a4128;color:#fff;font:700 13px/1 var(--font,'Fredoka',sans-serif)}
.or-r button.x{background:none;color:#a8331f}
.or-n{display:flex;gap:7px}.or-n input{flex:1;min-width:0;height:36px;box-sizing:border-box;border:1.5px solid #bfa97f;border-radius:9px;padding:0 10px;background:#fff;color:#33261a;font:500 16px/1 var(--font,'Fredoka',sans-serif)}
.or-v{margin:4px 0;text-align:center;font:500 14px/1.35 var(--font,'Fredoka',sans-serif)}`;
/** painel da rádio dentro de um quadro do jogo */
/** `monta`: no menu, onde se cria e se põe música; na viagem só toca, troca e desliga */
export function painelRadio(ov: HTMLElement, fecha: () => void, monta = false): void {
  const escolhe = (nome: string) => {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = 'audio/*';
    i.multiple = true;
    i.onchange = async () => {
      let n = 0;
      for (const f of Array.from(i.files ?? [])) {
        try {
          await usa('faixas', 'readwrite', (s) => s.add({ radio: nome, nome: limpo(f.name), som: f } satisfies Faixa));
          n++;
        } catch {
          notify(t('ouro.r.cheio', 'Não coube: falta espaço no aparelho.'), { icon: 'warning' });
          break;
        }
      }
      if (n) notify(t('ouro.r.mais', '{n} músicas na {r}', { n, r: nome }));
      void mostra();
    };
    i.click();
  };
  const mostra = async (): Promise<void> => {
    let l: { nome: string; n: number }[] = [];
    try {
      l = await Promise.all((await radios()).map(async (nome) => ({ nome, n: (await chaves(nome)).length })));
    } catch {
      /* banco recriado na próxima */
    }
    ov.innerHTML = `<style>${CSS}</style><div class="${monta ? 'or-m' : 'ot-clip'}">${monta ? '' : `<h2>${esc(t('ouro.r.titulo', 'Minhas rádios'))}</h2>`}
${l.length ? '' : `<p class="or-v">${esc(monta ? t('ouro.r.vazio', 'Crie uma rádio com o nome que quiser e coloque as músicas do seu aparelho. Só você ouve.') : t('ouro.r.antes', 'Nenhuma rádio ainda. Crie a sua no menu principal, no botão da nota musical, antes de sair.'))}</p>`}
<div class="or-l">${l.map((r, i) => `<div class="or-r ${radio.nome === r.nome ? 'on' : ''}"><div><b>${esc(r.nome)}</b><small>${esc(radio.nome === r.nome && radio.faixa ? radio.faixa : t('ouro.r.n', '{n} músicas', { n: r.n }))}</small></div>${r.n ? `<button data-t="${i}">${esc(radio.nome === r.nome ? t('ouro.r.prox', 'Próxima') : t('ouro.r.toca', 'Tocar'))}</button>` : ''}${monta ? `<button data-m="${i}">${esc(t('ouro.r.add', 'Pôr músicas'))}</button><button class="x" data-x="${i}">${esc(t('ouro.r.tira', 'Apagar'))}</button>` : ''}</div>`).join('')}</div>
${monta ? `<div class="or-n"><input maxlength="24" placeholder="${esc(t('ouro.r.nome', 'Nome da rádio'))}"><button data-n>${esc(t('ouro.r.cria', 'Criar'))}</button></div>` : ''}
<div class="ot-btns">${radio.on ? `<button class="ot-take ghost" data-off>${esc(t('ouro.r.off', 'Desligar'))}</button>` : ''}<button class="ot-take" data-f>${esc(t('ouro.r.volta', 'Voltar'))}</button></div></div>`;
    const cada = (k: string, f: (nome: string, b: HTMLButtonElement) => void) => ov.querySelectorAll<HTMLButtonElement>(`[data-${k}]`).forEach((b) => (b.onclick = () => f(l[+b.dataset[k]!].nome, b)));
    cada('t', (nome) => void (radio.nome === nome ? radio.proxima() : radio.liga(nome)).then((ok) => {
      if (!ok) notify(t('ouro.r.erro', 'Não consegui tocar esses arquivos.'), { icon: 'warning' });
      void mostra();
    }));
    cada('m', escolhe);
    cada('x', async (nome, b) => {
      // segundo toque confirma
      if (!b.dataset.ok) return void ((b.dataset.ok = '1'), (b.textContent = t('ouro.r.certeza', 'Apagar mesmo?')));
      if (radio.nome === nome) radio.desliga();
      for (const k of await chaves(nome)) await usa('faixas', 'readwrite', (s) => s.delete(k));
      await usa('radios', 'readwrite', (s) => s.delete(nome));
      void mostra();
    });
    const campo = ov.querySelector('input');
    const off = ov.querySelector<HTMLElement>('[data-off]');
    if (off) off.onclick = () => (radio.desliga(), void mostra());
    ov.querySelector<HTMLElement>('[data-f]')!.onclick = fecha;
    if (!campo) return;
    const cria = async () => {
      const nome = campo.value.trim();
      if (!nome) return campo.focus();
      if (!l.some((r) => r.nome === nome)) await usa('radios', 'readwrite', (s) => s.put({ nome }));
      void mostra();
    };
    ov.querySelector<HTMLElement>('[data-n]')!.onclick = () => void cria();
    campo.onkeydown = (e) => (e.stopPropagation(), e.key === 'Enter' && void cria());
  };
  ov.addEventListener('pointerdown', (e) => e.stopPropagation());
  void mostra();
}
