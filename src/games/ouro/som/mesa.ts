/* ============================================================
 *  OURO TRUCK — MESA DE SOM. Enquanto o jogo está aberto, ela entra entre o volume geral e o limitador do motor de
 *  áudio comum (src/audio/engine.ts, que não muda):
 *    motor · estrada ┐
 *    efeitos · rádio ┴► volume geral ► equalizador de 5 faixas ► + harmônicos do grave ► limitador ► saída
 *  Harmônicos: alto-falante de celular não toca abaixo de uns 200 Hz. O grave é dobrado para cima (uma cópia
 *  distorcida, só entre 180 e 1100 Hz) e o ouvido reconstrói a nota que falta.
 *  sai() devolve tudo como estava: os outros jogos do mesmo programa não ouvem diferença.
 * ============================================================ */
import { engine } from '../../../audio/engine';
import { save } from '../../../core/storage';
import { fala } from '../../voo/voice';

export type Canal = 'motor' | 'estrada' | 'efeitos' | 'radio' | 'voz';
export type Pronto = 'normal' | 'grave' | 'fone' | 'celular';
export const FAIXAS = [60, 160, 500, 1800, 6000] as const;
/** ganho (dB) de cada faixa, harmônicos 0..1 e corte do subgrave (Hz) */
export const PRONTOS: Record<Pronto, { eq: number[]; harm: number; corte: number }> = {
  normal: { eq: [0, 0, 0, 0, 0], harm: 0.4, corte: 28 },
  grave: { eq: [6, 4, -1, -1, 0], harm: 0.55, corte: 26 },
  fone: { eq: [2, 1, -1, 0, 1.5], harm: 0.12, corte: 22 },
  celular: { eq: [-6, 2, 3, 1, 0], harm: 1, corte: 95 },
};
interface Guardado {
  vol: Record<Canal, number>;
  /** o pronto escolhido; mexer numa faixa à mão mantém dele só os harmônicos e o corte */
  pronto: Pronto;
  mao: boolean;
  eq: number[];
}
const CHAVE = 'ot-mesa';
function le(): Guardado {
  const d: Guardado = { vol: { motor: 0.9, estrada: 0.8, efeitos: 1, radio: 0.8, voz: 1 }, pronto: 'normal', mao: false, eq: [0, 0, 0, 0, 0] };
  // rádio e efeitos já tinham barra própria: quem mexeu nela continua com o que escolheu
  d.vol.radio = engine.mix.music;
  d.vol.efeitos = engine.mix.sfx;
  try {
    const o = JSON.parse(localStorage.getItem(CHAVE) || 'null') as Partial<Guardado> | null;
    if (o) {
      for (const k of Object.keys(d.vol) as Canal[]) if (typeof o.vol?.[k] === 'number') d.vol[k] = Math.max(0, Math.min(1, o.vol[k]));
      if (Array.isArray(o.eq) && o.eq.length === 5) d.eq = o.eq.map((v) => Math.max(-12, Math.min(12, Number(v) || 0)));
      if (o.pronto && o.pronto in PRONTOS) d.pronto = o.pronto;
      d.mao = !!o.mao;
    }
  } catch {
    /* sem armazenamento */
  }
  return d;
}

export interface Cadeia {
  entrada: AudioNode;
  saida: AudioNode;
  ajusta(eq: readonly number[], harm: number, corte: number, agora?: boolean): void;
}
/** dobra para cima sem mudar de caráter com o volume: retifica (oitavas) e soma o corte (quintas e terças) */
function dobra(): Float32Array<ArrayBuffer> {
  const n = 2049;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.abs(x) * 0.9 + Math.tanh(x * 9) * 0.22 * Math.min(1, Math.abs(x) * 6);
  }
  c[n >> 1] = 0;
  return c;
}
/** equalizador e harmônicos num contexto qualquer (a prova sem tela usa o mesmo) */
export function cadeia(c: BaseAudioContext): Cadeia {
  const f = (type: BiquadFilterType, hz: number, q = 0.707): BiquadFilterNode => {
    const b = c.createBiquadFilter();
    b.type = type;
    b.frequency.value = hz;
    b.Q.value = q;
    return b;
  };
  const entrada = c.createGain();
  const saida = c.createGain();
  const corte = f('highpass', 28);
  const eq = FAIXAS.map((hz, i) => f(i === 0 ? 'lowshelf' : i === 4 ? 'highshelf' : 'peaking', i === 0 ? 90 : hz, 0.9));
  let p: AudioNode = entrada.connect(corte);
  for (const b of eq) p = p.connect(b);
  p.connect(saida);
  const w = c.createWaveShaper();
  w.curve = dobra();
  const g = c.createGain();
  g.gain.value = 0;
  entrada.connect(f('lowpass', 170)).connect(w).connect(f('highpass', 180)).connect(f('highpass', 180)).connect(f('lowpass', 1100)).connect(g).connect(saida);
  return {
    entrada,
    saida,
    ajusta(v, harm, hz, agora) {
      const t = c.currentTime;
      const k = agora ? 0.001 : 0.04;
      eq.forEach((b, i) => b.gain.setTargetAtTime(v[i] ?? 0, t, k));
      g.gain.setTargetAtTime(harm * 1.7, t, k);
      corte.frequency.setTargetAtTime(hz, t, k);
    },
  };
}

const curva = (v: number): number => v * v;
class Mesa {
  readonly est = le();
  private c: Cadeia | null = null;
  private ctx: AudioContext | null = null;
  private canais = {} as Record<'motor' | 'estrada', GainNode>;
  private ligado = false;
  private som = true;
  /** entra na saída do programa; falso = o áudio ainda não destravou */
  liga(): boolean {
    const c = engine.ctx;
    if (!c) return false;
    if (this.som !== save.sound) this.aplica();
    if (this.ligado) return true;
    if (this.ctx !== c) {
      this.ctx = c;
      this.c = cadeia(c);
      this.canais = { motor: c.createGain(), estrada: c.createGain() };
      this.canais.motor.connect(engine.master);
      this.canais.estrada.connect(engine.master);
    }
    engine.master.disconnect();
    engine.master.connect(this.c!.entrada);
    this.c!.saida.connect(engine.limiter);
    this.ligado = true;
    this.aplica(true);
    return true;
  }
  sai(): void {
    if (!this.ligado) return;
    this.ligado = false;
    engine.master.disconnect();
    this.c!.saida.disconnect();
    engine.master.connect(engine.limiter);
    fala.vol = 0.9;
  }
  /** onde ligar um som; null = sem áudio */
  canal(k: 'motor' | 'estrada' | 'efeitos'): AudioNode | null {
    if (!save.sound || !this.liga()) return null;
    return k === 'efeitos' ? engine.sfxIn : this.canais[k];
  }
  /** volume de 0 a 1 (a conversa por voz do comboio deve ler vol('voz')) */
  vol(k: Canal): number {
    return this.est.vol[k];
  }
  poe(k: Canal, v: number): void {
    this.est.vol[k] = v;
    if (k === 'radio') engine.setMix({ music: v });
    if (k === 'efeitos') engine.setMix({ sfx: v });
    this.aplica();
  }
  escolhe(p: Pronto): void {
    this.est.pronto = p;
    this.est.mao = false;
    this.est.eq = [...PRONTOS[p].eq];
    this.aplica();
  }
  faixa(i: number, db: number): void {
    this.est.eq[i] = db;
    this.est.mao = true;
    this.aplica();
  }
  private guarda(): void {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(this.est));
    } catch {
      /* sem armazenamento */
    }
  }
  private aplica(agora = false): void {
    this.guarda();
    this.som = save.sound;
    if (!this.ligado) return;
    const { est } = this;
    const t = this.ctx!.currentTime;
    const s = save.sound ? 1 : 0;
    for (const k of ['motor', 'estrada'] as const) this.canais[k].gain.setTargetAtTime(curva(est.vol[k]) * s, t, agora ? 0.001 : 0.05);
    fala.vol = est.vol.voz * 0.9;
    const p = PRONTOS[est.pronto];
    this.c!.ajusta(est.eq, p.harm, p.corte, agora);
  }
}
export const mesa = new Mesa();
