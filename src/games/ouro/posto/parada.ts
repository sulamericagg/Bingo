/* ============================================================
 *  OURO TRUCK — PARADA NO POSTO. O caminhão encostou no pátio: aparecem poucos botões grandes e o resto da tela some.
 *  Tudo é medido a partir da parada (`Stop`): serve para qualquer posto, em qualquer cidade.
 *    game.ts cria com `new Posto({...})`, chama passo(dt) e pinta(dt, W, H) (verdadeiro = já desenhou) e fecha().
 * ============================================================ */
import './posto.css';
import * as THREE from 'three';
import { sfx } from '../../../3d/common/sfx';
import type { Tier } from '../../../core/quality';
import type { Stop } from '../../../3d/road/road';
import { t } from '../../../i18n';
import type { Drive } from '../drive';
import type { Slot } from '../save';
import { estoqueDe, parte } from './acampaE';
import { almoca, comeTorrada, LANCHE, corpoDe, PF, PF_CARRETA, type Corpo } from './energia';
import { eu } from './elenco';
import { IC } from './icones';
import { Pe } from './pe';
import type { Acampa, Botao } from './acampa';
import { FoneMao } from './fone';
import { Pontos } from './pontos';
import type { Lavagem } from './lavagem';

export interface PostoO {
  drive: Drive;
  renderer: THREE.WebGLRenderer;
  wrap: HTMLElement;
  slot: Slot;
  stop: Stop;
  tier: Tier;
  /** sujeira do cavalo: ler e gravar */
  sujo(v?: number): number;
  /** preço para completar (0 = tanque cheio) e encher */
  bomba(): number;
  enche(preco: number): void;
  guarda(): void;
  /** voltou para o volante */
  sai(): void;
  /** o telefone, também a pé; `qr` = código na tela virada para a outra pessoa */
  tel?: { troca(): void; guarda(): void; aberto(): boolean; qr(): HTMLCanvasElement | null };
}
type Modo = 'menu' | 'pe' | 'lavar' | 'tela' | 'espera';
/** uma tela que desenha por conta própria (lavagem, balcão, cozinha, sono) */
export interface Tela {
  quadro(dt: number, W: number, H: number): void;
  fecha(): void;
}
const fmt = (n: number): string => Math.round(n).toLocaleString('pt-BR');
/** ponto da porta da loja no posto: ao longo e para fora do eixo (places.ts) */
export const LOJA = { along: -2.2, lat: 21.4 };

export class Posto {
  modo: Modo = 'menu';
  pe: Pe | null = null;
  lav: Lavagem | null = null;
  acampa: Acampa | null = null;
  tela: Tela | null = null;
  readonly corpo: Corpo;
  private menu = document.createElement('div');
  private toque = document.createElement('div');
  private acao = document.createElement('button');
  /** segunda ação do mesmo objeto (sentar no banquinho ou pegar) */
  private outra = document.createElement('button');
  private terceira = document.createElement('button');
  private volta = document.createElement('button');
  private fone = document.createElement('button');
  private naMao: FoneMao | null = null;
  private pontos: Pontos | null = null;
  private morto = false;
  private fazendo = false;
  private visto = '';

  constructor(readonly o: PostoO) {
    this.corpo = corpoDe(o.slot);
    this.menu.className = 'op-menu';
    this.toque.className = 'op-joy';
    this.toque.style.display = 'none';
    this.toque.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.acao.className = 'op-b op-acao vai';
    this.outra.className = 'op-b op-acao dois';
    this.terceira.className = 'op-b op-acao tres';
    this.acao.style.display = this.outra.style.display = this.terceira.style.display = 'none';
    this.volta.className = 'op-b op-volta';
    this.volta.innerHTML = `${IC.seguir}<span>${t('ouro.p.seguir', 'Seguir viagem')}</span>`;
    this.fone.className = 'op-b op-volta op-fone';
    this.fone.setAttribute('aria-label', t('ouro.telefone', 'Telefone'));
    this.fone.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="6.5" y="2.5" width="11" height="19" rx="2.6"/><path d="M10.5 5h3"/></svg>';
    this.fone.style.display = 'none';
    this.fone.addEventListener('click', () => {
      sfx.click();
      this.o.tel?.troca();
    });
    for (const b of [this.fone, this.menu, this.acao, this.outra, this.terceira, this.volta]) b.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.volta.addEventListener('click', () => {
      sfx.click();
      this.recua();
    });
    this.menu.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-k]');
      if (!b || b.disabled) return;
      sfx.click();
      void this.faz(b.dataset.k!);
    });
    for (const b of [this.acao, this.outra, this.terceira])
      b.addEventListener('click', () => {
        sfx.click();
        void this.usa(b.dataset.k ?? '');
      });
    o.wrap.append(this.toque, this.menu, this.acao, this.outra, this.terceira, this.volta, this.fone);
    this.botoes();
    // o corpo do motorista já vem vindo: "Descer" responde na hora
    void this.chama();
  }
  private vindo: Promise<Pe | null> | null = null;
  private chama(): Promise<Pe | null> {
    this.vindo ??= (async () => {
      const { drive, stop, tier } = this.o;
      const p = await Pe.make(drive, stop, await eu(this.o.slot.firm?.face ?? -1), tier, this.toque);
      if (this.morto) return p.dispose(), null;
      return (this.pe = p);
    })();
    return this.vindo;
  }
  /** "Comer" abriu as duas escolhas: na carreta ou na lanchonete */
  private onde = false;
  private escolhe(): void {
    this.onde = true;
    const m = this.o.slot.money, b = (k: string, n: string, p: number): string => `<button class="op-b" data-k="${k}"${m < p ? ' disabled' : ''}>${k === 'carreta' ? IC.servir : IC.comer}<span>${n}</span><small>R$ ${p}</small></button>`;
    this.menu.innerHTML = b('carreta', t('ouro.p.naCarreta', 'Na carreta'), PF_CARRETA) + b('lanchonete', t('ouro.p.naLanchonete', 'Na lanchonete'), PF);
    this.volta.innerHTML = `${IC.voltar}<span>${t('ouro.p.voltar', 'Voltar')}</span>`;
  }
  private botoes(): void {
    this.onde = false;
    const g = this.o.bomba();
    const l: [keyof typeof IC, string, string?, boolean?][] = [
      ['descer', t('ouro.p.descer', 'Descer')],
      ['abastecer', t('ouro.fill', 'Abastecer'), g ? `R$ ${fmt(g)}` : t('ouro.p.cheio', 'cheio'), !g],
      ['lavar', t('ouro.p.lavar', 'Lavar')],
    ];
    this.menu.innerHTML = l.map(([k, n, sub, off]) => `<button class="op-b" data-k="${k}"${off ? ' disabled' : ''}>${IC[k]}<span>${n}</span>${sub ? `<small>${sub}</small>` : ''}</button>`).join('');
  }
  private poe(m: Modo): void {
    this.modo = m;
    this.menu.classList.toggle('some', m !== 'menu');
    this.toque.style.display = m === 'pe' ? '' : 'none';
    this.fone.style.display = m === 'pe' && this.o.tel ? '' : 'none';
    if (m !== 'pe') this.o.tel?.guarda(), this.pontos?.fecha(), (this.pontos = null);
    this.acao.style.display = this.outra.style.display = this.terceira.style.display = 'none';
    this.visto = '';
    this.volta.style.display = m === 'espera' || m === 'tela' ? 'none' : '';
    const rot = m === 'menu' ? t('ouro.p.seguir', 'Seguir viagem') : t('ouro.p.voltar', 'Voltar');
    this.volta.innerHTML = `${m === 'menu' ? IC.seguir : IC.voltar}${m === 'lavar' ? '' : `<span>${rot}</span>`}`;
    this.volta.setAttribute('aria-label', rot);
    if (m === 'pe') this.volta.style.display = 'none';
    if (m === 'menu') this.botoes();
  }
  async faz(k: string): Promise<void> {
    if (this.fazendo || this.modo !== 'menu') return;
    if (k === 'abastecer') {
      const g = this.o.bomba();
      if (g) this.o.enche(g);
      setTimeout(() => !this.morto && this.modo === 'menu' && this.botoes(), 900);
      return;
    }
    this.fazendo = true;
    try {
      if (k === 'descer') await this.desce();
      else if (k === 'lavar') await this.lava();
      else if (k === 'comer') this.escolhe();
      else if (k === 'lanchonete') await this.come('menu');
      else if (k === 'carreta') await this.come('menu', true);
    } finally {
      this.fazendo = false;
    }
  }
  /* ---------------- a pé ---------------- */
  private async desce(): Promise<void> {
    this.poe('espera');
    const p = await this.chama();
    if (!p || this.morto) return;
    const { drive: d, stop } = this.o;
    if (!this.acampa) {
      const { Acampa } = await import('./acampa');
      this.acampa = await Acampa.abre(d, p, estoqueDe(this.o.slot));
      const a = this.acampa, { slot } = this.o;
      if (a) {
        a.preco = PF_CARRETA;
        a.paga = () => slot.money >= PF_CARRETA && ((slot.money -= PF_CARRETA), this.o.guarda(), true);
        a.engoliu = (f) => almoca(this.corpo, f, 0.5, 0);
      }
      if (this.morto) return this.acampa?.dispose();
    }
    // desceu: tira a chave
    d.engine.running = false;
    d.view = 'fora';
    d.olho = p.olho;
    p.alvos = [
      { id: 'subir', p: p.portaChao, r: 1.9 },
      { id: 'loja', p: Pe.ponto(d, stop, LOJA.along, LOJA.lat), r: 2.4 },
    ];
    this.poe('pe');
    p.desce();
  }
  private async usa(k: string): Promise<void> {
    const p = this.pe;
    if (!p || p.estado !== 'pe') return;
    if (k === 'a:come') await this.come('pe', true, true);
    else if (k === 'a:lanche') await this.lancha();
    else if (k.startsWith('a:')) this.acampa?.usa(k.slice(2));
    else if (k === 'subir') {
      this.acao.style.display = 'none';
      p.sobe();
    } else if (k === 'loja' && !this.fazendo) {
      this.fazendo = true;
      await this.come('pe').finally(() => (this.fazendo = false));
    }
  }
  /* ---------------- comer na lanchonete ---------------- */
  private async come(de: 'menu' | 'pe', carreta = false, naMao = false): Promise<void> {
    const { renderer, tier, wrap, slot, drive } = this.o;
    const preco = naMao ? 0 : carreta ? PF_CARRETA : PF;
    if (slot.money < preco) return;
    this.poe('espera');
    try {
      const { Comer } = await import('./comer');
      const tela = await Comer.abre({
        renderer, tier, wrap,
        look: await eu(slot.firm?.face ?? -1),
        lado: carreta ? { cor: drive.truck.look.body, hora: drive.hour, sentado: naMao } : undefined,
        som: (nome, forca) => window.dispatchEvent(new CustomEvent('ouro:som', { detail: { nome, forca } })),
        fim: (comeu, capricho, bebeu) => {
          this.tela = null;
          almoca(this.corpo, comeu, capricho, bebeu);
          if (naMao) this.acampa?.comido(comeu);
          this.o.guarda();
          if (!this.morto) this.poe(de);
        },
      });
      if (this.morto) return tela.fecha();
      slot.money -= preco;
      this.o.guarda();
      this.tela = tela;
      this.poe('tela');
    } catch (e) {
      // não abriu: ninguém fica preso nem paga
      console.error(e);
      if (!this.morto) this.poe(de);
    }
  }
  /** faz a torrada na chapa, na tampa da caixa da carreta */
  private async lancha(): Promise<void> {
    const { renderer, tier, wrap, slot, drive } = this.o;
    if (slot.money < LANCHE || this.fazendo) return;
    this.fazendo = true;
    this.poe('espera');
    try {
      const { Lanche } = await import('./lanche');
      const tela = await Lanche.abre({
        renderer, tier, wrap,
        look: await eu(slot.firm?.face ?? -1),
        lado: { cor: drive.truck.look.body, hora: drive.hour, sentado: true },
        som: (nome, forca) => window.dispatchEvent(new CustomEvent('ouro:som', { detail: { nome, forca } })),
        fim: (r) => {
          this.tela = null;
          // desistiu sem mexer em nada: o dinheiro volta
          if (r) comeTorrada(this.corpo, r.ponto, r.partes, r.comeu, r.bebeu);
          else slot.money += LANCHE;
          this.o.guarda();
          if (!this.morto) this.poe('pe');
        },
      });
      slot.money -= LANCHE;
      if (this.morto) return tela.fecha();
      this.o.guarda();
      this.tela = tela;
      this.poe('tela');
    } catch (e) {
      console.error(e);
      if (!this.morto) this.poe('pe');
    } finally {
      this.fazendo = false;
    }
  }
  /* ---------------- lavagem ---------------- */
  private async lava(): Promise<void> {
    this.poe('espera');
    const { drive: d, renderer, tier, wrap, slot } = this.o;
    const { Lavagem } = await import('./lavagem');
    if (this.morto) return;
    const c = d.carreta;
    const sh = d.scene;
    this.lav = await Lavagem.abre({
      renderer, tier, wrap,
      truck: d.truck,
      cart: d.rig.coupled ? { root: c.root, len: c.len, topo: 3.3 } : null,
      look: await eu(slot.firm?.face ?? -1),
      sujo: this.o.sujo(),
      preco: 300,
      paga: () => {
        if (slot.money < 300) return false;
        slot.money -= 300;
        this.o.guarda();
        return true;
      },
      fim: (s) => {
        this.lav = null;
        this.o.sujo(s);
        this.o.guarda();
        if (!this.morto) this.poe('menu');
      },
    });
    void sh;
    if (this.morto) return this.lav.fecha();
    this.poe('lavar');
  }
  /** um passo para trás: do que estiver aberto até o volante */
  recua(): void {
    if (this.modo === 'menu' && this.onde) return this.poe('menu');
    if (this.modo === 'menu') {
      const a = this.acampa;
      if (a) this.o.slot.caixa = parte(a.est, a.e, a.resto >= 0, a.mao);
      return this.o.sai();
    }
    if (this.lav) return this.lav.fecha();
    if (this.tela) return this.tela.fecha();
    if (this.modo === 'pe') void this.usa('subir');
  }
  /* ---------------- quadro ---------------- */
  passo(dt: number): void {
    const { pe } = this;
    if (this.modo !== 'pe' || !pe) return;
    const antes = pe.estado;
    pe.passo(dt);
    this.acampa?.passo(dt);
    const T = this.o.tel;
    if (T) {
      if (T.aberto() && pe.estado !== 'pe') T.guarda();
      if (T.aberto()) this.naMao ??= new FoneMao(pe, this.o.drive.scene);
      this.naMao?.passo(dt, T.aberto(), T.qr());
    }
    // a bolinha do que está na mira usa o mesmo botão da tela
    this.pontos ??= new Pontos(this.o.wrap, () => this.acao.style.display !== 'none' && !(this.acao as HTMLButtonElement).disabled && this.acao.click());
    const nomes: Record<string, string> = { subir: t('ouro.pt.caminhao', 'Seu caminhão'), loja: t('ouro.pt.loja', 'Restaurante') };
    this.pontos.passo(dt, [...pe.alvos.map((a) => ({ id: a.id, nome: nomes[a.id] ?? '', p: a.p, alto: a.id === 'subir' ? 2.2 : 1.35, r: a.r })), ...(this.acampa?.pontos() ?? [])], pe.pos, this.o.drive.camera, pe.estado === 'pe' && !T?.aberto() && !this.acampa?.ocupado);
    if (antes === 'sobe' && pe.estado === 'dentro') {
      this.o.drive.olho = null;
      return this.poe('menu');
    }
    const p = pe.estado === 'pe' && !this.acampa?.ocupado ? (pe.perto?.id ?? '') : '', l = ACOES[p];
    // o caminhão e a loja vêm antes; no resto do pátio valem as coisas da caixa-cozinha
    const bs: Botao[] = l ? [{ id: p, ic: l[0] as Botao['ic'], rot: l[1]() }] : (this.acampa?.botoes() ?? []).map((b) => ({ ...b, id: `a:${b.id}` }));
    const k = bs.map((b) => b.id + (b.nao ? '!' : '')).join();
    if (k !== this.visto) {
      this.visto = k;
      [this.acao, this.outra, this.terceira].forEach((e, i) => {
        const b = bs[i];
        e.style.display = b ? '' : 'none';
        e.dataset.k = b?.id ?? '';
        (e as HTMLButtonElement).disabled = !!b?.nao;
        if (b) e.innerHTML = `${IC[b.ic]}<span>${b.rot}</span>${b.sub ? `<small>${b.sub}</small>` : ''}`;
      });
    }
  }
  /** verdadeiro quando a tela já foi desenhada (cena própria) */
  pinta(dt: number, W: number, H: number): boolean {
    const l = this.lav ?? this.tela;
    if (!l) return false;
    l.quadro(dt, W, H);
    return true;
  }
  fecha(): void {
    this.morto = true;
    this.lav?.fecha();
    this.tela?.fecha();
    this.acampa?.dispose();
    this.naMao?.dispose();
    this.pontos?.fecha();
    this.fone.remove();
    this.pe?.dispose();
    this.o.drive.olho = null;
    for (const e of [this.menu, this.toque, this.acao, this.outra, this.terceira, this.volta]) e.remove();
  }
}
const ACOES: Record<string, [keyof typeof IC, () => string]> = {
  subir: ['subir', () => t('ouro.p.subir', 'Subir')],
  loja: ['comer', () => `${t('ouro.p.comer', 'Comer')}<small>R$ ${PF}</small>`],
};
