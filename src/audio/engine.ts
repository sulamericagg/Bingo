/* ============================================================
 *  BLOOP AUDIO — motor compartilhado (WebAudio, 100% sintetizado).
 *
 *  UM AudioContext para o app inteiro. Barramentos:
 *    music (Música)  ─► porta (lugares.ts) ─► musicDuck ─┐
 *    sfx   (Efeitos) ─► surdo ─────┼─► master (Volume) ─► limitador ─► saída
 *    voice (vozes, segue Efeitos) ─┘
 *    fora (amb e sons com posição) ─► filtro + volume ─► sfx; sfx ─► eco do lugar (src/audio/escuta.ts)
 *    ui (botões) entra depois do "surdo": não muda com o lugar
 *  Cada barramento tem um envio de reverb próprio (o reverb fica ANTES do
 *  ganho do barramento: desligar Música/Efeitos desliga o eco junto).
 *
 *  - Ajustes: save.sound / save.music (liga/desliga) × mixer local
 *    (Volume / Música / Efeitos, 0..1, salvo no aparelho em 'bw-audio-mix').
 *  - Destrava no 1º toque (mobile) e pausa com o app em segundo plano
 *    (visibilitychange; o main.ts também chama suspend/resume no pause do Capacitor).
 *  - duck(): abaixa a música por um instante (efeitos importantes / voz).
 *  - Ouvinte 3D: setListener() para os sons posicionais (PannerNode).
 * ============================================================ */
import { save } from '../core/storage';

export interface Mix {
  /** volume geral */
  vol: number;
  music: number;
  sfx: number;
}
const MIX_KEY = 'bw-audio-mix';
/** ganho de referência dos barramentos (estrutura de ganho: música fica abaixo dos efeitos) */
export const MUSIC_REF = 1.0;
export const SFX_REF = 1.0;
export const AMB_REF = 0.55;

function loadMix(): Mix {
  const d: Mix = { vol: 1, music: 0.8, sfx: 1 };
  try {
    const o = JSON.parse(localStorage.getItem(MIX_KEY) || 'null');
    if (o && typeof o === 'object') {
      for (const k of ['vol', 'music', 'sfx'] as const) if (typeof o[k] === 'number' && o[k] >= 0 && o[k] <= 1) d[k] = o[k];
    }
  } catch {
    /* sem storage */
  }
  return d;
}

/** curva perceptiva do slider (0..1 → ganho) */
const curve = (v: number) => (v <= 0 ? 0 : v * v);

/** linear até 0,7 e dobra suave até 0,98 */
function softClip(): Float32Array<ArrayBuffer> {
  const n = 2049;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const a = Math.abs(x);
    out[i] = Math.sign(x) * (a <= 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28));
  }
  return out;
}

/** limpa o que estava agendado SEM salto: cancelar no meio de uma rampa faz o ganho pular (estalo) */
export function holdParam(p: AudioParam, t: number): void {
  if (typeof p.cancelAndHoldAtTime === 'function') p.cancelAndHoldAtTime(t);
  else {
    const v = p.value;
    p.cancelScheduledValues(t);
    p.setValueAtTime(v, t);
  }
}

export function makeImpulse(c: BaseAudioContext, sec: number, decay = 2.8, bright = 0.5): AudioBuffer {
  const len = Math.floor(c.sampleRate * sec);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      // ruído levemente filtrado (cauda menos chiada = mais agradável)
      lp += (w - lp) * bright;
      d[i] = lp * Math.pow(1 - i / len, decay);
    }
  }
  return buf;
}

export class Engine {
  ctx: AudioContext | null = null;
  master!: GainNode;
  limiter!: DynamicsCompressorNode;
  /** entrada do barramento de música (a música sintetizada entra aqui) */
  musicIn!: GainNode;
  musicRev!: GainNode;
  private musicGain!: GainNode;
  /** aberta só nas telas de música (src/audio/lugares.ts) */
  private musicGate!: GainNode;
  private musicDuck!: GainNode;
  /** entrada do barramento de efeitos */
  sfxIn!: GainNode;
  sfxRev!: GainNode;
  private sfxGain!: GainNode;
  /** interface (cliques) — entra nos efeitos */
  uiIn!: GainNode;
  /** ambiente (grilos, vento…) — entra nos efeitos, abaixa sob voz */
  ambIn!: GainNode;
  private ambDuck!: GainNode;
  /** o que acontece longe do ouvinte: abafa quando há parede, vidro ou água no meio (src/audio/escuta.ts) */
  foraIn!: GainNode;
  foraLp!: BiquadFilterNode;
  foraVol!: GainNode;
  /** embaixo da água: corta o agudo de todos os efeitos */
  surdo!: BiquadFilterNode;
  eco!: ConvolverNode;
  ecoVol!: GainNode;
  private ecoOn = false;
  voiceIn!: GainNode;
  private voiceGain!: GainNode;

  mix: Mix = loadMix();
  private readyCbs: ((c: AudioContext) => void)[] = [];
  private bound = false;
  private duckUntil = 0;

  /** cria o contexto (se possível). Não destrava sozinho: chame unlock() num gesto. */
  ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    let c: AudioContext;
    try {
      // celular: buffer maior (~60 ms). Com 'interactive' qualquer quadro pesado do 3D esvazia o buffer e o som estala.
      c = new AC({ latencyHint: matchMedia('(pointer: coarse)').matches ? 0.06 : 'interactive' });
    } catch {
      return null;
    }
    this.ctx = c;
    const g = () => c.createGain();
    this.master = g();
    this.limiter = c.createDynamicsCompressor();
    this.limiter.threshold.value = -10;
    this.limiter.knee.value = 8;
    this.limiter.ratio.value = 8;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.22;
    // o compressor do navegador devolve ganho (makeup) e deixa passar o ataque: a curva suave no fim
    // garante que a soma nunca passa de 1 (passar de 1 = estouro no alto-falante).
    const clip = c.createWaveShaper();
    clip.curve = softClip();
    this.master.connect(this.limiter).connect(clip).connect(c.destination);

    // música
    this.musicIn = g();
    this.musicGain = g();
    this.musicDuck = g();
    this.musicIn.connect(this.musicGain);
    this.musicGate = g();
    this.musicGate.gain.value = this.gateOpen ? 1 : 0;
    this.musicGain.connect(this.musicGate).connect(this.musicDuck).connect(this.master);
    this.musicRev = g();
    const mConv = c.createConvolver();
    mConv.buffer = makeImpulse(c, 2.0, 2.6, 0.35);
    const mWet = g();
    mWet.gain.value = 0.32;
    this.musicRev.connect(mConv).connect(mWet).connect(this.musicGain);

    // efeitos
    this.sfxIn = g();
    this.sfxGain = g();
    this.surdo = c.createBiquadFilter();
    this.surdo.type = 'lowpass';
    this.surdo.Q.value = 0.5;
    this.surdo.frequency.value = c.sampleRate * 0.45;
    this.sfxIn.connect(this.surdo).connect(this.sfxGain).connect(this.master);
    this.foraIn = g();
    this.foraLp = c.createBiquadFilter();
    this.foraLp.type = 'lowpass';
    this.foraLp.Q.value = 0.4;
    this.foraLp.frequency.value = c.sampleRate * 0.45;
    this.foraVol = g();
    this.foraIn.connect(this.foraLp).connect(this.foraVol).connect(this.sfxIn);
    this.eco = c.createConvolver();
    this.eco.normalize = false;
    this.ecoVol = g();
    this.ecoVol.gain.value = 0;
    this.eco.connect(this.ecoVol).connect(this.surdo);
    this.sfxRev = g();
    const sConv = c.createConvolver();
    sConv.buffer = makeImpulse(c, 1.4, 3, 0.45);
    const sWet = g();
    sWet.gain.value = 0.35;
    this.sfxRev.connect(sConv).connect(sWet).connect(this.surdo);
    this.uiIn = g();
    this.uiIn.connect(this.sfxGain);
    this.ambIn = g();
    this.ambDuck = g();
    this.ambIn.connect(this.ambDuck).connect(this.foraIn);
    this.ambIn.gain.value = AMB_REF;

    // vozes
    this.voiceIn = g();
    this.voiceGain = g();
    this.voiceIn.connect(this.voiceGain).connect(this.master);

    this.applySettings(true);
    this.bindLifecycle();
    const cbs = this.readyCbs.splice(0);
    for (const cb of cbs) {
      try {
        cb(c);
      } catch (e) {
        console.warn('[audio] ready', e);
      }
    }
    return c;
  }

  /** chame num gesto do usuário (toque/tecla): cria e destrava o contexto */
  unlock(): void {
    const c = this.ensure();
    if (c && c.state === 'suspended' && !document.hidden) c.resume().catch(() => {});
  }

  /** roda cb quando o contexto existir (já existe = agora) */
  onReady(cb: (c: AudioContext) => void): void {
    if (this.ctx) cb(this.ctx);
    else this.readyCbs.push(cb);
  }

  get running(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  setMix(m: Partial<Mix>): void {
    Object.assign(this.mix, m);
    try {
      localStorage.setItem(MIX_KEY, JSON.stringify(this.mix));
    } catch {
      /* sem storage */
    }
    this.applySettings();
  }

  applySettings(now = false): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    const tc = now ? 0.001 : 0.05;
    this.master.gain.setTargetAtTime(curve(this.mix.vol), t, tc);
    this.musicGain.gain.setTargetAtTime(save.music ? MUSIC_REF * curve(this.mix.music) : 0, t, now ? 0.001 : 0.25);
    this.sfxGain.gain.setTargetAtTime(save.sound ? SFX_REF * curve(this.mix.sfx) : 0, t, tc);
    this.voiceGain.gain.setTargetAtTime(save.sound ? Math.max(0.35, curve(this.mix.sfx)) : 0, t, tc);
    // jogos antigos zeram musicIn para silenciar a trilha do app (Monta & Leva); aqui volta ao normal
    this.musicIn.gain.setTargetAtTime(1, t, tc);
  }

  private gateOpen = true;
  /** abre ou fecha a Música inteira (inclusive o eco) em ~`sec` segundos */
  musicOpen(on: boolean, sec = 1): void {
    this.gateOpen = on;
    const c = this.ctx;
    if (!c) return;
    const p = this.musicGate.gain;
    const t = c.currentTime;
    holdParam(p, t);
    p.setTargetAtTime(on ? 1 : 0, t, sec / 4);
    if (!on) p.setValueAtTime(0, t + sec * 2);
  }
  /** nível da porta da Música (testes): 0 = nada passa */
  get musicLevel(): number {
    return this.ctx ? this.musicGate.gain.value : +this.gateOpen;
  }

  private tap: AnalyserNode | null = null;
  /** quanto de música está saindo mesmo agora (volume médio 0..1, medido depois da porta) — testes */
  musicRms(): number {
    const c = this.ctx;
    if (!c) return 0;
    if (!this.tap) {
      this.tap = c.createAnalyser();
      this.tap.fftSize = 32768;
      this.musicGate.connect(this.tap);
    }
    const d = new Float32Array(this.tap.fftSize);
    this.tap.getFloatTimeDomainData(d);
    let s = 0;
    for (const x of d) s += x * x;
    return Math.sqrt(s / d.length);
  }

  /** o eco só gasta processador em lugar fechado */
  ecoLiga(on: boolean): void {
    if (on === this.ecoOn || !this.ctx) return;
    this.ecoOn = on;
    if (on) this.sfxIn.connect(this.eco);
    else this.sfxIn.disconnect(this.eco);
  }

  /** abaixa a música (e o ambiente) por `hold` s; amount 0..1 = quanto tira */
  duck(amount = 0.45, hold = 0.35, release = 0.5): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    const lvl = Math.max(0.05, 1 - amount);
    const p = this.musicDuck.gain;
    const until = t + hold;
    holdParam(p, t);
    p.setTargetAtTime(lvl, t, 0.03);
    p.setTargetAtTime(1, Math.max(until, this.duckUntil), release / 3);
    const a = this.ambDuck.gain;
    holdParam(a, t);
    a.setTargetAtTime(Math.max(0.3, lvl), t, 0.05);
    a.setTargetAtTime(1, Math.max(until, this.duckUntil), release / 3);
    this.duckUntil = Math.max(until, this.duckUntil);
  }

  suspend(): void {
    this.ctx?.suspend().catch(() => {});
  }
  resume(): void {
    if (this.ctx && !document.hidden) this.ctx.resume().catch(() => {});
  }

  /** posição/orientação do ouvinte (câmera) para sons 3D */
  setListener(x: number, y: number, z: number, fx = 0, fy = 0, fz = -1, ux = 0, uy = 1, uz = 0): void {
    const c = this.ctx;
    if (!c) return;
    const l = c.listener;
    if (l.positionX) {
      const t = c.currentTime;
      l.positionX.setTargetAtTime(x, t, 0.02);
      l.positionY.setTargetAtTime(y, t, 0.02);
      l.positionZ.setTargetAtTime(z, t, 0.02);
      l.forwardX.setTargetAtTime(fx, t, 0.02);
      l.forwardY.setTargetAtTime(fy, t, 0.02);
      l.forwardZ.setTargetAtTime(fz, t, 0.02);
      l.upX.setTargetAtTime(ux, t, 0.02);
      l.upY.setTargetAtTime(uy, t, 0.02);
      l.upZ.setTargetAtTime(uz, t, 0.02);
    } else {
      (l as unknown as { setPosition(a: number, b: number, c: number): void }).setPosition(x, y, z);
      (l as unknown as { setOrientation(...a: number[]): void }).setOrientation(fx, fy, fz, ux, uy, uz);
    }
  }

  private bindLifecycle(): void {
    if (this.bound) return;
    this.bound = true;
    // pausa em segundo plano (o Capacitor dispara visibilitychange no WebView; main.ts cobre o 'pause' nativo)
    document.addEventListener('visibilitychange', () => (document.hidden ? this.suspend() : this.resume()));
    // Ligação, alarme, fone que desconecta: o sistema tira o áudio e ninguém devolvia (a música "morria").
    this.ctx!.addEventListener('statechange', () => {
      if (!document.hidden && this.ctx?.state !== 'running') window.setTimeout(() => this.resume(), 300);
    });
    // Saída travada: diz que está tocando, mas o relógio não anda. Suspender e retomar religa a saída.
    let last = -1;
    window.setInterval(() => {
      const c = this.ctx;
      if (!c || document.hidden) {
        last = -1;
        return;
      }
      if (c.state !== 'running') this.resume();
      else if (c.currentTime === last) void c.suspend().then(() => this.resume(), () => {});
      last = c.currentTime;
    }, 2000);
  }

  /** 1º toque/tecla em qualquer lugar destrava o áudio (Android/iOS exigem gesto) */
  bindUnlock(): void {
    const go = () => {
      if (!this.running) this.unlock(); // fica ligado: o sistema pode suspender o áudio de novo a qualquer hora
    };
    const EVS = ['pointerdown', 'touchend', 'keydown'] as const;
    for (const ev of EVS) window.addEventListener(ev, go, { capture: true, passive: true });
  }
}

export const engine = new Engine();
