/* SOM DO RÁDIO PX — microfone → 8 kHz → 4 bits por amostra (IMA ADPCM) → texto, e o caminho de volta.
 * Por que assim: rádio de caminhão é voz estreita mesmo (300 a 2.800 Hz), então 8 kHz basta; são 4 KB por segundo, cada
 * pedaço de 0,2 s se decifra sozinho (perdeu um, o próximo toca) e não depende do que o celular sabe gravar.
 * Nada é gravado: o pedaço sai daqui, passa pelo servidor e toca nos outros. */
import { engine } from '../audio/engine';

export const HZ = 8000;
/** 0,2 s */
export const PEDACO = 1600;

/* ------------------------------ ADPCM ------------------------------ */
const IDX = [-1, -1, -1, -1, 2, 4, 6, 8];
const PASSOS = Int32Array.from({ length: 89 }, (_, i) => [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767][i]);
const cap = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
function anda(e: { p: number; i: number }, n: number): number {
  const q = PASSOS[e.i];
  let d = q >> 3;
  if (n & 4) d += q;
  if (n & 2) d += q >> 1;
  if (n & 1) d += q >> 2;
  e.p = cap(e.p + (n & 8 ? -d : d), -32768, 32767);
  e.i = cap(e.i + IDX[n & 7], 0, 88);
  return e.p;
}
let passo = 0;
/** começo do pedaço: valor (2 bytes) e passo (1 byte); depois duas amostras por byte */
export function aperta(x: Float32Array): string {
  const n = x.length & ~1;
  const b = new Uint8Array(3 + n / 2);
  const e = { p: Math.round(cap(x[0], -1, 1) * 32767), i: passo };
  b[0] = e.p & 255;
  b[1] = (e.p >> 8) & 255;
  b[2] = e.i;
  for (let k = 0; k < n; k++) {
    let d = Math.round(cap(x[k], -1, 1) * 32767) - e.p;
    let q = PASSOS[e.i];
    let c = 0;
    if (d < 0) (c = 8), (d = -d);
    if (d >= q) (c |= 4), (d -= q);
    q >>= 1;
    if (d >= q) (c |= 2), (d -= q);
    q >>= 1;
    if (d >= q) c |= 1;
    anda(e, c);
    b[3 + (k >> 1)] |= k & 1 ? c << 4 : c;
  }
  passo = e.i;
  return btoa(String.fromCharCode(...b));
}
export function solta(t: string): Float32Array<ArrayBuffer> | null {
  try {
    const s = atob(t);
    if (s.length < 5 || s.length > 1300) return null;
    const v = s.charCodeAt(0) | (s.charCodeAt(1) << 8);
    const e = { p: v > 32767 ? v - 65536 : v, i: cap(s.charCodeAt(2), 0, 88) };
    const x = new Float32Array((s.length - 3) * 2);
    for (let k = 0; k < x.length; k++) x[k] = anda(e, (s.charCodeAt(3 + (k >> 1)) >> (k & 1 ? 4 : 0)) & 15) / 32768;
    return x;
  } catch {
    return null;
  }
}

/* ------------------------------ microfone ------------------------------ */
/** junta as amostras do aparelho (44,1 ou 48 kHz) em 8 kHz, fora da linha do desenho: jogo engasgado não corta a voz */
const OBRA = `registerProcessor('px',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(${PEDACO});this.n=0;this.s=0;this.c=0;this.f=0;this.k=${HZ}/sampleRate}
process(i){const x=i[0][0];if(x)for(let j=0;j<x.length;j++){this.s+=x[j];this.c++;this.f+=this.k;if(this.f>=1){this.f-=1;this.b[this.n++]=this.s/this.c;this.s=this.c=0;if(this.n===this.b.length){this.port.postMessage(this.b.slice());this.n=0}}}return true}})`;
/** depois de falar, o microfone fica aberto um pouco (para responder na hora) e fecha sozinho */
const MORNO = 20000;
let modulo: Promise<void> | null = null;

export class Microfone {
  private faixa: MediaStream | null = null;
  private nos: AudioNode[] = [];
  private frio = 0;
  private abrindo: Promise<boolean> | null = null;
  private manda: ((d: Float32Array) => void) | null = null;
  get aberto(): boolean {
    return !!this.faixa;
  }
  /** só aqui o aparelho pergunta pelo microfone, no primeiro toque; falso = negado ou não tem */
  abre(): Promise<boolean> {
    clearTimeout(this.frio);
    if (this.faixa) return Promise.resolve(true);
    return (this.abrindo ??= this.liga().finally(() => (this.abrindo = null)));
  }
  private async liga(): Promise<boolean> {
    engine.unlock();
    const c = engine.ctx;
    if (!c?.audioWorklet || !navigator.mediaDevices?.getUserMedia) return false;
    let f: MediaStream | null = null;
    try {
      f = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      modulo ??= (async () => {
        const u = URL.createObjectURL(new Blob([OBRA], { type: 'text/javascript' }));
        await c.audioWorklet.addModule(u).finally(() => URL.revokeObjectURL(u));
      })();
      await modulo;
    } catch {
      modulo = f ? null : modulo;
      f?.getTracks().forEach((q) => q.stop());
      return false;
    }
    const fio = c.createMediaStreamSource(f);
    const a = filtro(c, 'highpass', 300);
    const b = filtro(c, 'lowpass', 2800);
    const w = new AudioWorkletNode(c, 'px', { numberOfInputs: 1, numberOfOutputs: 1 });
    w.port.onmessage = (e) => this.manda?.(e.data as Float32Array);
    // sem saída ligada o navegador não puxa o som; a saída é muda
    const z = c.createGain();
    z.gain.value = 0;
    fio.connect(a).connect(b).connect(w).connect(z).connect(c.destination);
    this.nos = [fio, a, b, w, z];
    this.faixa = f;
    return true;
  }
  fala(f: (d: Float32Array) => void): void {
    clearTimeout(this.frio);
    this.manda = f;
  }
  cala(): void {
    this.manda = null;
    clearTimeout(this.frio);
    this.frio = window.setTimeout(() => this.fecha(), MORNO);
  }
  fecha(): void {
    clearTimeout(this.frio);
    this.manda = null;
    this.faixa?.getTracks().forEach((q) => q.stop());
    this.faixa = null;
    for (const n of this.nos) n.disconnect();
    this.nos = [];
  }
}

/* ------------------------------ alto-falante ------------------------------ */
const filtro = (c: BaseAudioContext, type: BiquadFilterType, f: number, q = 0.8): BiquadFilterNode => {
  const n = c.createBiquadFilter();
  n.type = type;
  n.frequency.value = f;
  n.Q.value = q;
  return n;
};
/** folga antes de tocar o primeiro pedaço: engole o tremido da rede de celular */
const FOLGA = 0.32;
export class Falante {
  private entra: GainNode | null = null;
  private olho: AnalyserNode | null = null;
  private chia: AudioBuffer | null = null;
  private quando = 0;
  /** pedaços tocados (testes) */
  n = 0;
  private monta(): AudioContext | null {
    const c = engine.ctx;
    if (!c) return null;
    if (this.entra) return c;
    const g = (this.entra = c.createGain());
    const dist = c.createWaveShaper();
    dist.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh(((i - 128) / 128) * 2.2) / Math.tanh(2.2));
    const pico = filtro(c, 'peaking', 1700, 0.9);
    pico.gain.value = 5;
    const sai = c.createGain();
    sai.gain.value = 0.85;
    this.olho = c.createAnalyser();
    this.olho.fftSize = 1024;
    g.connect(filtro(c, 'highpass', 340)).connect(pico).connect(dist);
    dist.connect(filtro(c, 'lowpass', 2900)).connect(sai).connect(engine.master);
    sai.connect(this.olho);
    const b = (this.chia = c.createBuffer(1, Math.round(c.sampleRate * 0.4), c.sampleRate));
    const x = b.getChannelData(0);
    for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1;
    return c;
  }
  /** chiado curto: ao abrir o canal e ao fechar (o fim é um pouco mais longo, com o estalo) */
  chiado(fim: boolean, em = 0): void {
    const c = this.monta();
    if (!c) return;
    const t = Math.max(c.currentTime, em);
    const s = c.createBufferSource();
    s.buffer = this.chia;
    const g = c.createGain();
    const d = fim ? 0.2 : 0.09;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(fim ? 0.34 : 0.26, t + 0.008);
    g.gain.setValueAtTime(fim ? 0.3 : 0.2, t + d * 0.7);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    s.connect(g).connect(this.entra!);
    s.start(t, Math.random() * 0.15, d + 0.02);
  }
  /** toca um pedaço logo depois do anterior */
  toca(x: Float32Array<ArrayBuffer>): void {
    const c = this.monta();
    if (!c) return;
    const agora = c.currentTime;
    // rede que engasgou e mandou tudo junto: pula o velho em vez de conversar com atraso
    if (this.quando > agora + 1.6) return;
    if (this.quando < agora + 0.02) this.quando = agora + FOLGA;
    const b = c.createBuffer(1, x.length, HZ);
    b.copyToChannel(x, 0);
    const s = c.createBufferSource();
    s.buffer = b;
    s.connect(this.entra!);
    s.start(this.quando);
    this.quando += x.length / HZ;
    this.n++;
    engine.duck(0.6, this.quando - agora, 0.5);
  }
  /** fecha com o chiado depois do último pedaço; devolve quantos ms faltam */
  acaba(): number {
    const c = engine.ctx;
    if (!c) return 0;
    const t = Math.max(c.currentTime, this.quando);
    this.chiado(true, t);
    this.quando = 0;
    return (t - c.currentTime) * 1000;
  }
  /** força do que está tocando agora, 0 a 1 */
  nivel(): number {
    if (!this.olho) return 0;
    const x = new Float32Array(this.olho.fftSize);
    this.olho.getFloatTimeDomainData(x);
    return Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);
  }
}
