/* SOM DO FILME — três pedaços disparados pelo tempo da cena (gerados por scripts/ouro-app/som-abertura.ts). Respeita o "Som" dos ajustes. */
import { audio } from '../../core/audio';
import letras from '../arte/som/letras.mp3';
import marca from '../arte/som/marca.mp3';
import pista from '../arte/som/pista.mp3';

const PARTES: [number, string, number][] = [[0, pista, 0.85], [2.45, letras, 0.8], [4.75, marca, 0.62]];

export class SomFilme {
  private buf: Promise<ArrayBuffer | null>[] = PARTES.map(([, u]) => fetch(u).then((r) => r.arrayBuffer(), () => null));
  private som: (AudioBuffer | null)[] = [];
  private foi = 0;
  private soa: { g: GainNode; s: AudioBufferSourceNode }[] = [];

  /** abre os arquivos antes do primeiro quadro; aparelho sem som segue mudo */
  async pronto(): Promise<void> {
    audio.unlock();
    const c = audio.fxOut()?.ctx;
    if (c) this.som = await Promise.all(this.buf.map(async (b) => { const a = await b; return a ? c.decodeAudioData(a).catch(() => null) : null; }));
  }
  passo(t: number): void {
    while (this.foi < PARTES.length && t >= PARTES[this.foi][0]) {
      const [t0, , v] = PARTES[this.foi];
      const b = this.som[this.foi++];
      const o = audio.fxOut();
      if (!b || !o || o.ctx.state !== 'running') continue;
      const g = o.ctx.createGain();
      const s = o.ctx.createBufferSource();
      g.gain.value = v;
      s.buffer = b;
      s.connect(g).connect(o.out);
      s.start(0, Math.max(0, t - t0));
      this.soa.push({ g, s });
    }
  }
  /** pulou o filme: some depressa, sem estalo. No fim natural a vinheta termina por cima da tela inicial */
  cala(): void {
    this.foi = PARTES.length;
    for (const { g, s } of this.soa) {
      const c = g.context.currentTime;
      g.gain.setTargetAtTime(0, c, 0.09);
      s.stop(c + 0.6);
    }
    this.soa = [];
  }
}
