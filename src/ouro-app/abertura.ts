/* ABERTURA — o filme de 7 segundos (logo/cena.ts) por cima do jogo que carrega embaixo. Um toque ou uma tecla pula.
 * Nada aqui prende a pessoa: aparelho que demora a montar a cena, ou que não consegue, vai direto para o carregamento. */
import * as THREE from 'three';
import type { Tier } from '../core/quality';
import './abertura.css';
import { carrega, type Tela } from './carrega';
import { Cena, FIM } from './logo/cena';
import { SomFilme } from './logo/som';

/** o filme só passa se a cena ficar pronta neste tempo */
const PRAZO = 6000;
/** aparelho que não deu conta uma vez não espera de novo na próxima (até trocar de versão) */
const LENTO = 'ouro-sem-filme';
const PIXEL = [1, 1.25, 1.5, 2];

export class Abertura {
  readonly el = document.createElement('div');
  /** o filme acabou (ou foi pulado) */
  readonly fim: Promise<void>;
  private acaba!: () => void;
  private acabou = false;
  private tela: Tela | null = null;
  private solta = () => {};

  constructor() {
    const { el } = this;
    el.className = 'oa-abre';
    el.dataset.musica = 'abertura';
    document.body.appendChild(el);
    this.fim = new Promise((r) => (this.acaba = () => ((this.acabou = true), r())));
    const pula = () => this.acaba();
    el.addEventListener('pointerdown', pula, { once: true });
    addEventListener('keydown', pula, { once: true });
    void this.fim.then(() => removeEventListener('keydown', pula));
  }

  /** monta a cena e toca o filme; `pronta` avisa que o primeiro quadro está na tela */
  async filme(nivel: Tier, pronta: () => void): Promise<void> {
    try {
      if (localStorage.getItem(LENTO) === __APP_VERSION__) return pronta(), this.acaba();
    } catch {
      /* sem armazenamento */
    }
    const t0 = performance.now();
    let cena: Cena | null = null;
    let r: THREE.WebGLRenderer | null = null;
    let raf = 0;
    const som = new SomFilme();
    const soa = som.pronto().catch(() => {});
    const cv = document.createElement('canvas');
    const limpa = () => {
      this.solta = () => {};
      cancelAnimationFrame(raf);
      cena?.dispose();
      r?.dispose();
      r?.forceContextLoss();
      cv.remove();
    };
    this.solta = limpa;
    try {
      r = new THREE.WebGLRenderer({ canvas: cv, antialias: nivel >= 1, powerPreference: 'high-performance', stencil: false });
      r.debug.checkShaderErrors = /debug$/.test(location.search);
      r.setPixelRatio(Math.min(devicePixelRatio, PIXEL[nivel]));
      const mede = () => {
        r!.setSize(innerWidth, innerHeight);
        cena?.tamanho(innerWidth, innerHeight);
      };
      mede();
      cena = new Cena(r, nivel);
      await cena.monta(async () => {
        if (this.acabou) throw new Error('pulou');
        if (performance.now() - t0 > PRAZO) {
          localStorage.setItem(LENTO, __APP_VERSION__);
          throw new Error('sem tempo');
        }
        await new Promise((q) => setTimeout(q, 0));
      });
      mede();
      this.el.appendChild(cv);
      cena.desenha(0);
      await Promise.race([soa, new Promise((q) => setTimeout(q, 400))]);
      pronta();
      const c = cena;
      await new Promise<void>((ok) => {
        let ini = -1;
        let ant = 0;
        let t = 0;
        const passo = (agora: number) => {
          if (this.acabou) return som.cala(), ok();
          raf = requestAnimationFrame(passo);
          if (ini < 0) ini = ant = agora;
          // engasgo não pula o filme: no máximo 1/12 s por quadro
          t += Math.min(1 / 12, (agora - ant) / 1000);
          ant = agora;
          if (t >= FIM || agora - ini > 9000) return ok();
          const b = c.borrao(t);
          cv.style.filter = b > 0.03 ? `blur(${(b * innerHeight * 0.013).toFixed(1)}px)` : '';
          som.passo(t);
          c.desenha(t);
        };
        raf = requestAnimationFrame(passo);
        addEventListener('resize', mede);
        void this.fim.then(() => removeEventListener('resize', mede));
      });
      cancelAnimationFrame(raf);
    } catch (e) {
      console.info('[abertura] sem filme:', (e as Error).message);
      pronta();
    }
    this.acaba();
  }

  /** ainda falta carregar: mostra a tela de carregamento no lugar do filme */
  espera(): Tela {
    return (this.tela ??= carrega(this.el));
  }
  sai(): void {
    this.tela?.set(1);
    this.el.classList.add('sai');
    setTimeout(() => (this.solta(), this.el.remove()), 480);
  }
}
