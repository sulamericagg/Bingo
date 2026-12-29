/**
 * Preferências de controle (compartilhadas por todos os jogos).
 * Guardadas à parte do save principal (chave própria) para não mexer no esquema do save.
 */
import { save, persist } from '../../core/storage';

export type JoySize = 'S' | 'M' | 'L';
export type JoyMode = 'float' | 'fixed';
/** Faixa de idade do jogador ('' = ainda não perguntada). Dimensiona e posiciona os controles — ver ./ergo.ts */
export type AgeBand = '' | 'a5' | 'a7' | 'a10' | 'a13' | 'adult';
export const AGE_BANDS: Exclude<AgeBand, ''>[] = ['a5', 'a7', 'a10', 'a13', 'adult'];
/** Desenhos dos botões do controle: automático (pelo controle ligado) ou forçado */
export type PadGlyphs = 'auto' | 'xbox' | 'ps' | 'switch';

export interface ControlPrefs {
  /** sensibilidade do olhar (multiplicador; 1 = padrão, 0.4..2.5) */
  lookSens: number;
  /** 'float' (padrão): a base aparece onde o polegar toca; 'fixed': base parada em joyPos */
  joyMode: JoyMode;
  /**
   * posição de descanso/fixa do joystick, em fração da tela (x medido a partir da borda do lado
   * do joystick — espelha sozinho no modo canhoto). Padrão {x:.2, y:.78}: bem dentro da tela.
   */
  joyPos: { x: number; y: number };
  /** inverter eixo vertical do olhar */
  invertY: boolean;
  /** tamanho do joystick */
  joySize: JoySize;
  /** canhoto: joystick à direita, botões à esquerda */
  lefty: boolean;
  /** mira por giroscópio (1ª pessoa) */
  gyro: boolean;
  /** faixa de idade (tamanho/posição dos controles e tolerâncias) */
  age: AgeBand;
  /** a pergunta da idade já apareceu (respondida ou pulada) */
  ageAsked: boolean;
  /** sensibilidade do mouse preso na mira (multiplicador 0.2..3) */
  mouseSens: number;
  /** sensibilidade do analógico direito do controle (multiplicador 0.4..2.5) */
  padSens: number;
  /** vibração do controle */
  rumble: boolean;
  /** desenhos dos botões do controle */
  padGlyphs: PadGlyphs;
  /** câmera calma: sem balanço de aceleração, curva, lombada e tranco (quem enjoa) */
  calmCam: boolean;
}

const KEY = 'bw-controls';
const DEF: ControlPrefs = { lookSens: 1, joyMode: 'float', joyPos: { x: 0.2, y: 0.78 }, invertY: false, joySize: 'M', lefty: false, gyro: false, age: '', ageAsked: false, mouseSens: 1, padSens: 1, rumble: true, padGlyphs: 'auto', calmCam: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches };

function load(): ControlPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const o = JSON.parse(raw) as Partial<ControlPrefs> & { sens?: 'low' | 'mid' | 'high' };
      // versão antiga: sensibilidade em 3 degraus
      if (o.lookSens == null && o.sens) o.lookSens = { low: 0.6, mid: 1, high: 1.6 }[o.sens];
      delete o.sens;
      const p = { ...DEF, ...o };
      p.lookSens = Math.max(0.4, Math.min(2.5, Number(p.lookSens) || 1));
      if (!p.joyPos || !(p.joyPos.x >= 0 && p.joyPos.x <= 1 && p.joyPos.y >= 0 && p.joyPos.y <= 1)) p.joyPos = { ...DEF.joyPos };
      p.mouseSens = Math.max(0.2, Math.min(3, Number(p.mouseSens) || 1));
      p.padSens = Math.max(0.4, Math.min(2.5, Number(p.padSens) || 1));
      if (!['', ...AGE_BANDS].includes(p.age)) p.age = '';
      if (!['auto', 'xbox', 'ps', 'switch'].includes(p.padGlyphs)) p.padGlyphs = 'auto';
      return p;
    }
  } catch {
    /* sem storage */
  }
  return { ...DEF, joyPos: { ...DEF.joyPos } };
}
export const CONTROL_DEFAULTS: Readonly<ControlPrefs> = DEF;

export const controls: ControlPrefs = load();
const subs = new Set<(p: ControlPrefs) => void>();

export function setControl<K extends keyof ControlPrefs>(k: K, v: ControlPrefs[K]): void {
  controls[k] = v;
  try {
    localStorage.setItem(KEY, JSON.stringify(controls));
  } catch {
    /* sem storage */
  }
  subs.forEach((f) => f(controls));
}

/** Avisa quando alguma preferência mudar. Retorna função para cancelar. */
export function onControlsChange(f: (p: ControlPrefs) => void): () => void {
  subs.add(f);
  return () => subs.delete(f);
}

/** API simples para os jogos: lê as preferências atuais (objeto vivo — não altere). */
export function getControlPrefs(): Readonly<ControlPrefs> {
  return controls;
}
/** Igual a onControlsChange (nome alternativo citado na documentação). */
export const onControlPrefs = onControlsChange;
export const JOY_MUL: Record<JoySize, number> = { S: 0.82, M: 1, L: 1.22 };

export function hapticsOn(): boolean {
  return !!save.haptics;
}
export function setHaptics(on: boolean): void {
  save.haptics = on;
  persist();
}

/* ---------------- "Jogar sozinho" (sem bots), lembrado por jogo ---------------- */
const SOLO_KEY = 'bw-solo';
function soloMap(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(SOLO_KEY) || '{}') as Record<string, boolean>;
  } catch {
    return {};
  }
}
/** O jogador escolheu jogar sozinho (sem bots/fantasmas) neste jogo? */
export function isSolo(game: string): boolean {
  return !!soloMap()[game];
}
export function setSolo(game: string, on: boolean): void {
  const m = soloMap();
  m[game] = on;
  try {
    localStorage.setItem(SOLO_KEY, JSON.stringify(m));
  } catch {
    /* sem storage */
  }
}
