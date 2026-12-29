/* OURO TRUCK — o motor de quem dirige: põe o nucleo.ts num AudioWorklet (fora da linha do desenho) e filtra as três
 * saídas (escape, bloco, turbina) conforme de onde se ouve: cabine, fora ou atrás do escape. */
import { type Comando, type Motor, nucleo } from './nucleo';

/** quem ouve: 0..1 dentro da cabine fechada, e 0..1 atrás do escape */
export interface Ouvinte {
  dentro: number;
  atras: number;
}
const CHAVES = ['rpm', 'gas', 'carga', 'freio', 'liga', 'vel'] as const;
const codigo = (): string => `const nucleo=${String(nucleo)};
registerProcessor('ouro-motor',class extends AudioWorkletProcessor{
static get parameterDescriptors(){return ${JSON.stringify(CHAVES)}.map((name)=>({name,defaultValue:0,automationRate:'k-rate'}))}
constructor(o){super();const p=o.processorOptions;this.n=nucleo(sampleRate,p.m,p.semente);if(p.giro)this.n.pronto(p.giro);this.c={};this.v=true;
this.port.onmessage=(e)=>{const d=e.data;if(d.m)this.n.muda(d.m);if(d.fim)this.v=false}}
process(_,o,p){for(const k in p)this.c[k]=p[k][0];this.n.roda(this.c,o[0][0],o[1][0],o[2][0],o[0][0].length);return this.v}});`;

const prontos = new WeakMap<BaseAudioContext, Promise<boolean>>();
/** registra o processador neste contexto (uma vez); falso = aparelho sem AudioWorklet */
export function carrega(c: BaseAudioContext): Promise<boolean> {
  let p = prontos.get(c);
  if (!p) {
    const poe = async (): Promise<boolean> => {
      if (!c.audioWorklet) return false;
      const u = URL.createObjectURL(new Blob([codigo()], { type: 'text/javascript' }));
      try {
        await c.audioWorklet.addModule(u);
        return true;
      } catch (e) {
        console.warn('[som] sem worklet', e);
        return false;
      } finally {
        URL.revokeObjectURL(u);
      }
    };
    prontos.set(c, (p = poe()));
  }
  return p;
}

/** ganho e filtro de cada saída em cada lugar: [ganho, corte em Hz] */
const LUGAR = {
  fora: [[1, 11000], [1, 11000], [1, 12000]],
  atras: [[1.45, 13000], [0.42, 3800], [0.4, 5200]],
  dentro: [[0.82, 420], [0.85, 950], [0.55, 2900]],
} as const;

export class MotorSom {
  private no: AudioWorkletNode;
  private filtro: BiquadFilterNode[] = [];
  /** ganhos dos canais da mesa do dono: escape, bloco, turbina */
  readonly nivel: GainNode[] = [];
  private vista: GainNode[] = [];
  private casca: BiquadFilterNode;
  readonly saida: GainNode;
  constructor(readonly c: BaseAudioContext, destino: AudioNode, m: Motor, giro = 0) {
    this.no = new AudioWorkletNode(c, 'ouro-motor', { numberOfInputs: 0, numberOfOutputs: 3, outputChannelCount: [1, 1, 1], processorOptions: { m, giro, semente: Math.round(m.litros * 10) } });
    this.saida = c.createGain();
    this.casca = c.createBiquadFilter();
    this.casca.type = 'peaking';
    this.casca.frequency.value = 92;
    this.casca.Q.value = 0.9;
    this.casca.gain.value = 0;
    this.casca.connect(this.saida).connect(destino);
    for (let i = 0; i < 3; i++) {
      const n = c.createGain();
      const f = c.createBiquadFilter();
      const g = c.createGain();
      f.type = 'lowpass';
      f.Q.value = 0.5;
      f.frequency.value = LUGAR.fora[i][1];
      this.no.connect(n, i).connect(f).connect(g).connect(this.casca);
      this.nivel.push(n);
      this.filtro.push(f);
      this.vista.push(g);
    }
  }
  muda(m: Motor): void {
    this.no.port.postMessage({ m });
  }
  /** comandos a partir do instante `t`; `seguro` > 0: sem novo comando nesse tempo, o som some sozinho */
  comanda(t: number, k: Partial<Comando>, o?: Ouvinte, seguro = 0): void {
    for (const q of CHAVES) {
      const v = k[q];
      if (v === undefined) continue;
      const p = this.no.parameters.get(q)!;
      if (q === 'liga') p.setValueAtTime(v, t);
      else p.setTargetAtTime(v, t, 0.025);
    }
    if (o)
      for (let i = 0; i < 3; i++) {
        const [f, a, d] = [LUGAR.fora[i], LUGAR.atras[i], LUGAR.dentro[i]];
        const mix = (q: 0 | 1) => (f[q] + (a[q] - f[q]) * o.atras) * (1 - o.dentro) + d[q] * o.dentro;
        this.vista[i].gain.setTargetAtTime(mix(0), t, 0.08);
        this.filtro[i].frequency.setTargetAtTime(f[1] * (d[1] / f[1]) ** o.dentro * (a[1] / f[1]) ** (o.atras * (1 - o.dentro)), t, 0.08);
        this.casca.gain.setTargetAtTime(5 * o.dentro, t, 0.1);
      }
    if (seguro) {
      const g = this.saida.gain;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(1, t, 0.05);
      g.setTargetAtTime(0, t + seguro, 0.15);
    }
  }
  fim(t = this.c.currentTime): void {
    this.saida.gain.cancelScheduledValues(t);
    this.saida.gain.setTargetAtTime(0, t, 0.08);
    setTimeout(() => {
      this.no.port.postMessage({ fim: 1 });
      this.no.disconnect();
      this.saida.disconnect();
    }, 600);
  }
}
