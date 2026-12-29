/* CONVERSA DO COMBOIO — rádio PX (segurar para falar), frases prontas, texto quando parado, e a segurança: silenciar,
 * bloquear, denunciar, sair. A regra de verdade está no servidor (server/ouro-conversa.ts): aqui é só a tela.
 * A voz começa desligada; liga nos Ajustes ou no primeiro toque do rádio, depois do aviso para os pais. */
import * as THREE from 'three';
import { audio } from '../core/audio';
import { bus } from '../core/events';
import type { Papo, Sala } from '../games/ouro/conteudo';
import type { Drive } from '../games/ouro/drive';
import { t } from '../i18n';
import { noSelo } from './comboio';
import { esc, janela, type Janela } from './pecas';
import { aperta, Falante, Microfone, solta } from './radio-som';
import './conversa.css';

/* ------------------------------ escolhas guardadas ------------------------------ */
const le = (k: string, d: string): string => {
  try {
    return localStorage.getItem(k) ?? d;
  } catch {
    return d;
  }
};
const poe = (k: string, v: string): void => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* sem espaço */
  }
};
export const vozLigada = (): boolean => le('ouro-voz', '0') === '1';
export const textoLigado = (): boolean => le('ouro-texto', '1') === '1';
export const daTexto = (on: boolean): void => (poe('ouro-texto', on ? '1' : '0'), void bus.emit('ouro-conversa'));
export const daVoz = (on: boolean): void => (poe('ouro-voz', on ? '1' : '0'), void bus.emit('ouro-conversa'));
/** aviso para os pais; só liga quando um adulto confirma */
export function pedeVoz(host: HTMLElement, depois: () => void): Janela {
  const j = janela(
    host,
    t('otapp.px.warnT', 'Aviso para os pais'),
    `<p class="oa-txt">${esc(t('otapp.px.warn', 'Com o rádio ligado, quem está na mesma sala ouve a voz de quem joga. Só entra na sala quem tem o código: passe o código só para gente conhecida. Nada é gravado. Combine com a criança: nunca dizer nome completo, endereço, escola ou telefone.'))}</p>
    <div class="oa-bts"><button class="oa-bt frio" data-x>${esc(t('otapp.px.no', 'Agora não'))}</button><button class="oa-bt" data-sim>${esc(t('otapp.px.yes', 'Sou responsável. Ligar'))}</button></div>`,
    'oa-pais',
  );
  j.el.querySelector('[data-sim]')!.addEventListener('click', () => (audio.click(), daVoz(true), j.fechar(), depois()));
  return j;
}

const IC = (d: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const PX = IC('<rect x="6" y="8" width="12" height="13" rx="2.500"/><path d="M9 8V3M9.500 12h5M9.500 15h5M9.500 18h5"/>');
const BALAO = IC('<path d="M4 5h16v11H11l-4.500 4V16H4z"/><path d="M8 9h8M8 12.300h5"/>');
const FRASES = (): string[] => [t('otapp.f.0', 'Tô parando no posto'), t('otapp.f.1', 'Cuidado, animal na pista'), t('otapp.f.2', 'Me espera'), t('otapp.f.3', 'Segue o comboio'), t('otapp.f.4', 'Valeu, parceiro')];
/** o servidor corta em 25 s; aqui solta antes, com o chiado certo */
const TURNO = 20000;
const V = new THREE.Vector3();

export class Conversa implements Papo {
  private el = document.createElement('div');
  private linhas: HTMLElement;
  private bt: HTMLElement;
  private painel: HTMLElement;
  readonly mic = new Microfone();
  readonly som = new Falante();
  /** quem está no ar agora ('' = ninguém) */
  noAr = '';
  private arT = 0;
  private falando = false;
  private aperto = false;
  private falaT = 0;
  private calados = new Set<string>();
  private bloqueados: string[] = [];
  private bloqN = 0;
  private parado = true;
  private jan: Janela | null = null;
  private luz: THREE.Mesh | null = null;
  private naCabine = false;
  private readonly aberta: boolean;
  private offs: (() => void)[] = [];

  constructor(private s: Sala) {
    // sala que nasceu do mural junta gente que não se conhece: só frase pronta
    this.aberta = s.codigo[0] === 'X';
    this.el.className = 'oa-papo';
    this.el.innerHTML = `<div class="oa-linhas" aria-live="polite"></div>
      <button class="oa-fr" data-touch-ignore aria-label="${esc(t('otapp.talk', 'Conversa no comboio'))}">${BALAO}</button>
      ${this.aberta ? '' : `<button class="oa-px" data-touch-ignore aria-label="${esc(t('otapp.px.hold', 'Segure para falar'))}">${PX}</button>`}
      <div class="oa-frases" data-touch-ignore hidden></div>`;
    this.linhas = this.el.querySelector('.oa-linhas')!;
    this.painel = this.el.querySelector('.oa-frases')!;
    this.bt = this.el.querySelector('.oa-px') ?? document.createElement('i');
    document.getElementById('app')!.appendChild(this.el);
    this.el.querySelector('.oa-fr')!.addEventListener('click', () => (audio.click(), this.abreFrases()));
    this.bt.addEventListener('pointerdown', (e) => (e.preventDefault(), this.desce()));
    const sobe = (): void => this.sobe();
    // no rádio do teto da cabine também dá para apertar
    const cabine = (e: PointerEvent): void => {
      if (this.noRadio(e)) this.desce();
    };
    const some = (): void => void (document.hidden && (this.sobe(), this.mic.fecha()));
    addEventListener('pointerup', sobe);
    addEventListener('pointercancel', sobe);
    addEventListener('blur', sobe);
    addEventListener('pointerdown', cabine, true);
    document.addEventListener('visibilitychange', some);
    this.offs = [
      () => removeEventListener('pointerup', sobe),
      () => removeEventListener('pointercancel', sobe),
      () => removeEventListener('blur', sobe),
      () => removeEventListener('pointerdown', cabine, true),
      () => document.removeEventListener('visibilitychange', some),
      bus.on('ouro-conversa', () => this.escuta()),
    ];
    noSelo(() => this.gente());
    this.escuta();
  }
  private escuta(): void {
    const on = vozLigada() && !this.aberta;
    this.bt.classList.toggle('off', !on);
    if (!on) this.sobe(), this.mic.fecha(), this.cala();
    this.s.manda({ t: 'ouve', on });
  }

  /* ------------------------------ falar ------------------------------ */
  private desce(): void {
    if (this.aberta || this.falando || this.aperto) return;
    if (!vozLigada()) {
      if (this.parado) this.jan ??= this.solto(pedeVoz(document.getElementById('app')!, () => this.linha('', t('otapp.px.ready', 'Pronto. Segure para falar.'))));
      else this.linha('', t('otapp.px.offT', 'Rádio desligado. Pare e ligue nos Ajustes.'));
      return;
    }
    if (this.noAr) return this.ocupado();
    this.aperto = true;
    const jaTinha = this.mic.aberto;
    void this.mic.abre().then((ok) => {
      if (!ok) {
        this.aperto = false;
        return this.linha('', t('otapp.px.denied', 'Sem microfone. Libere nas permissões do aparelho.'), 'mau');
      }
      // o dedo já saiu (estava respondendo à pergunta do aparelho)
      if (!this.aperto) return jaTinha ? undefined : this.linha('', t('otapp.px.ready', 'Pronto. Segure para falar.'));
      if (this.noAr) return this.ocupado();
      this.falando = true;
      this.som.chiado(false);
      this.mic.fala((x) => this.falando && this.s.manda({ t: 'px', d: aperta(x) }));
      this.falaT = window.setTimeout(() => this.sobe(), TURNO);
      this.pinta();
    });
  }
  private sobe(): void {
    this.aperto = false;
    if (!this.falando) return;
    this.falando = false;
    clearTimeout(this.falaT);
    this.mic.cala();
    this.s.manda({ t: 'px', fim: 1 });
    this.som.chiado(true);
    this.pinta();
  }
  private ocupado(): void {
    this.aperto = false;
    this.linha('', t('otapp.px.busy', 'Canal ocupado. Espere sua vez.'));
  }
  private solto(j: Janela): Janela {
    j.fim = () => (this.jan = null);
    return j;
  }

  /* ------------------------------ ouvir ------------------------------ */
  recebe(de: string, e: Record<string, unknown> & { t: string }): void {
    if (e.t === 'nao') return this.nao(String(e.why));
    if (e.t === 'rok') return this.linha('', t('otapp.rep.ok', 'Denúncia enviada. Obrigado.'));
    if (e.t === 'blks') {
      this.bloqueados = Array.isArray(e.ids) ? e.ids.map(String) : [];
      this.bloqN = Number(e.n) || 0;
      this.s.esconde(this.bloqueados);
      if (this.jan?.el.classList.contains('oa-gente')) this.gente();
      return;
    }
    if (this.calados.has(de) || this.bloqueados.includes(de)) return;
    if (e.t === 'px') {
      if (!vozLigada() || this.aberta) return;
      if (e.fim) return void (this.noAr === de && this.cala(true));
      const x = typeof e.d === 'string' ? solta(e.d) : null;
      if (!x) return;
      if (this.noAr !== de) {
        this.noAr = de;
        this.som.chiado(false);
        this.pinta();
      }
      this.som.toca(x);
      clearTimeout(this.arT);
      // a rede dele caiu no meio: o canal não fica preso
      this.arT = window.setTimeout(() => this.cala(true), 1500);
    } else if (e.t === 'fr') {
      const f = FRASES()[Number(e.n)];
      if (f) this.linha(de, f);
    } else if (e.t === 'tx' && typeof e.x === 'string' && !this.aberta && textoLigado()) this.linha(de, e.x.slice(0, 80));
  }
  private cala(chia = false): void {
    clearTimeout(this.arT);
    if (!this.noAr) return;
    const ms = chia ? this.som.acaba() : 0;
    const de = this.noAr;
    this.arT = window.setTimeout(() => this.noAr === de && ((this.noAr = ''), this.pinta()), ms);
  }
  private nao(why: string): void {
    if (why === 'busy') return this.sobe(), this.ocupado();
    if (why === 'turno') return this.sobe();
    if (why === 'muted') this.sobe();
    const f: Record<string, string> = {
      muted: t('otapp.no.muted', 'Sua conversa está bloqueada por denúncia.'),
      rate: t('otapp.no.rate', 'Calma! Espere um pouco para mandar outra.'),
      pii: t('otapp.no.pii', 'Não mande telefone, endereço nem link.'),
      pub: t('otapp.pub', 'Comboio do mural: só frases prontas.'),
    };
    this.linha('', f[why] ?? t('otapp.no.bad', 'Essa mensagem não pode. Vamos ser gentis.'), 'mau');
  }

  /* ------------------------------ tela ------------------------------ */
  private linha(de: string, txt: string, classe = ''): void {
    const p = document.createElement('p');
    p.className = classe;
    p.innerHTML = `${de ? `<b>${esc(this.s.nome(de))}</b> ` : ''}${esc(txt)}`;
    this.linhas.appendChild(p);
    while (this.linhas.querySelectorAll('p').length > 2) this.linhas.querySelector('p')!.remove();
    setTimeout(() => p.classList.add('vai'), 5200);
    setTimeout(() => p.remove(), 5800);
  }
  private pinta(): void {
    this.bt.classList.toggle('fala', this.falando);
    this.bt.classList.toggle('ocupado', !!this.noAr && !this.falando);
    let q = this.linhas.querySelector('div');
    const quem = this.falando ? this.s.eu : this.noAr;
    if (!quem) q?.remove();
    else {
      if (!q) this.linhas.prepend((q = document.createElement('div')));
      q.className = this.falando ? 'eu' : '';
      q.innerHTML = `${PX}<b>${esc(this.s.nome(quem))}</b><i></i><i></i><i></i>`;
    }
  }
  private abreFrases(): void {
    if (!this.painel.hidden) return void (this.painel.hidden = true);
    const escreve = this.parado && !this.aberta && textoLigado();
    this.painel.innerHTML = `${FRASES().map((f, i) => `<button data-f="${i}">${esc(f)}</button>`).join('')}${escreve ? `<form><input class="oa-campo" maxlength="80" autocomplete="off" enterkeyhint="send" placeholder="${esc(t('otapp.write', 'Escrever'))}"><button class="oa-bt">${esc(t('otapp.send', 'Enviar'))}</button></form>` : ''}`;
    this.painel.hidden = false;
    this.painel.querySelectorAll<HTMLElement>('[data-f]').forEach((b) => b.addEventListener('click', () => (audio.click(), this.s.manda({ t: 'fr', n: Number(b.dataset.f) }), (this.painel.hidden = true))));
    const i = this.painel.querySelector('input');
    // as teclas são do texto, não do caminhão
    for (const ev of ['keydown', 'keyup'] as const) i?.addEventListener(ev, (e) => e.stopPropagation());
    this.painel.querySelector('form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (i!.value.trim()) this.s.manda({ t: 'tx', x: i!.value });
      i!.blur();
      this.painel.hidden = true;
    });
  }
  /** quem está no comboio: silenciar, bloquear, denunciar e sair */
  private gente(): void {
    this.jan?.fechar();
    const L = this.s.gente();
    const j = (this.jan = this.solto(
      janela(
        document.getElementById('app')!,
        t('otapp.crew', 'Comboio {c}', { c: this.s.codigo }),
        `${this.aberta ? `<p class="oa-txt">${esc(t('otapp.pub', 'Comboio do mural: só frases prontas.'))}</p>` : ''}
        ${L.map((g) => {
          const b = this.bloqueados.includes(g.id);
          return `<div class="oa-pessoa" data-id="${esc(g.id)}"><b>${esc(g.nome)}</b>${g.aqui ? '' : `<small>${esc(t('otapp.left', 'saiu'))}</small>`}${b ? `<small>${esc(t('otapp.blocked', 'bloqueado'))}</small>` : `${g.aqui ? `<button class="oa-bt frio" data-k="cala">${esc(this.calados.has(g.id) ? t('otapp.unmute', 'Ouvir') : t('otapp.mute', 'Silenciar'))}</button>` : ''}<button class="oa-bt frio" data-k="bloq">${esc(t('otapp.block', 'Bloquear'))}</button>`}<button class="oa-bt frio" data-k="den">${esc(t('otapp.report', 'Denunciar'))}</button></div>`;
        }).join('')}
        <div class="oa-bts">${this.bloqN ? `<button class="oa-bt frio" data-k="livre">${esc(t('otapp.unblock', 'Desbloquear todos'))}</button>` : ''}<button class="oa-bt mau" data-k="sai">${esc(t('otapp.exit', 'Sair do comboio'))}</button></div>`,
        'oa-gente',
      ),
    ));
    j.el.querySelector('.oa-cont')!.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-k]');
      if (!b) return;
      audio.click();
      const id = b.closest<HTMLElement>('[data-id]')?.dataset.id ?? '';
      const { k } = b.dataset;
      if (k === 'cala') {
        if (!this.calados.delete(id)) this.calados.add(id), this.noAr === id && this.cala();
        this.gente();
      } else if (k === 'bloq') {
        if (this.noAr === id) this.cala();
        this.s.manda({ t: 'blk', id });
      } else if (k === 'livre') this.s.manda({ t: 'blk0' });
      else if (k === 'den') this.motivo(id);
      else if (k === 'sai') j.fechar(), bus.emit('ouro-refazer');
    });
  }
  private motivo(id: string): void {
    this.jan?.fechar();
    const M: [string, string][] = [['voz', t('otapp.why.voz', 'Falou coisa ruim no rádio')], ['texto', t('otapp.why.texto', 'Escreveu coisa ruim')], ['nome', t('otapp.why.nome', 'Nome impróprio')], ['outro', t('otapp.why.outro', 'Outro motivo')]];
    const j = (this.jan = this.solto(janela(document.getElementById('app')!, `${t('otapp.report', 'Denunciar')}: ${this.s.nome(id)}`, `<div class="oa-motivos">${M.map(([k, n]) => `<button class="oa-bt frio" data-m="${k}">${esc(n)}</button>`).join('')}</div>`, 'oa-den')));
    j.el.querySelectorAll<HTMLElement>('[data-m]').forEach((b) => b.addEventListener('click', () => (audio.click(), this.s.manda({ t: 'rep', id, why: b.dataset.m }), j.fechar())));
  }
  mudou(voltei: boolean): void {
    if (voltei) this.escuta();
    if (this.noAr && !this.s.gente().some((g) => g.id === this.noAr && g.aqui)) this.cala(true);
    if (this.jan?.el.classList.contains('oa-gente')) this.gente();
  }

  /* ------------------------------ rádio da cabine ------------------------------ */
  private peca: THREE.Object3D | null = null;
  private tela = { x: -1, y: -1, r: 0 };
  quadro(d: Drive, parado: boolean): void {
    if (parado !== this.parado) {
      this.parado = parado;
      this.painel.querySelector('form')?.toggleAttribute('hidden', !parado);
    }
    this.naCabine = d.view === 'cabine';
    if (!this.naCabine) return;
    const n = d.truck.nodes.px as THREE.Object3D | undefined;
    if (!n?.children.length) return;
    if (n !== this.peca) this.acende((this.peca = n));
    const m = this.luz!.material as THREE.MeshBasicMaterial;
    const on = this.falando || !!this.noAr;
    this.luz!.visible = on;
    if (on) m.color.setHex(this.falando ? 0xff3a22 : 0x4ee07a).multiplyScalar(1 + 0.6 * Math.min(1, this.som.nivel() * 6));
    // onde o aparelho está na tela, para o dedo
    n.localToWorld(V.set(0.03, 3.28, 5.05)).project(d.camera);
    const b = d.camera.aspect;
    this.tela = V.z < 1 ? { x: (V.x + 1) / 2, y: (1 - V.y) / 2, r: b } : { x: -1, y: -1, r: b };
  }
  /** mostrador e luz de sinal, por cima da frente do rádio (custom/bits.ts, px) */
  private acende(n: THREE.Object3D): void {
    this.luz?.parent?.remove(this.luz);
    this.luz ??= new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, map: brilho() }),
    );
    this.luz.scale.set(0.2, 0.075, 1);
    this.luz.position.set(0.03, 3.285, 5.046);
    this.luz.rotation.y = Math.PI;
    n.add(this.luz);
  }
  private noRadio(e: PointerEvent): boolean {
    if (!this.naCabine || !this.peca || this.jan || (e.target as HTMLElement).closest?.('button,.oa-jan,.oa-papo')) return false;
    const dx = this.tela.x * innerWidth - e.clientX;
    const dy = this.tela.y * innerHeight - e.clientY;
    return this.tela.x >= 0 && Math.hypot(dx, dy) < 40;
  }

  fim(): void {
    this.sobe();
    this.mic.fecha();
    clearTimeout(this.arT);
    this.jan?.fechar();
    for (const f of this.offs) f();
    this.luz?.parent?.remove(this.luz);
    this.el.remove();
  }
}
let bri: THREE.Texture | null = null;
function brilho(): THREE.Texture {
  if (bri) return bri;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 48;
  const x = c.getContext('2d')!;
  // a janelinha do mostrador cheia de luz, a barra de sinal embaixo e o halo em volta
  const g = x.createRadialGradient(64, 22, 2, 64, 22, 60);
  g.addColorStop(0, 'rgba(255,255,255,.55)');
  g.addColorStop(0.35, 'rgba(255,255,255,.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 48);
  x.fillStyle = 'rgba(255,255,255,.7)';
  x.fillRect(47, 12, 34, 14);
  for (let i = 0; i < 6; i++) x.fillRect(48 + i * 5.6, 29, 4, 3);
  bri = new THREE.CanvasTexture(c);
  bri.colorSpace = THREE.SRGBColorSpace;
  return bri;
}
