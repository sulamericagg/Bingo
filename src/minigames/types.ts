/* ============================================================
 *  MINIJOGOS — tipos da biblioteca compartilhada.
 *  Veja docs/MINIGAMES.md (API, como criar uma mecânica nova).
 * ============================================================ */
import type { Sfx } from './sfx';

/** 1 = 5–6 anos · 2 = 7–9 anos · 3 = 10–15 anos */
export type Diff = 1 | 2 | 3;
export type Theme = 'wood' | 'stone' | 'metal' | 'magic';
export interface Pt {
  x: number;
  y: number;
}

export interface MinigameOpts {
  /** mesma semente + mesma dificuldade = mesmo desafio (multiplayer: todos veem o mesmo) */
  seed?: number;
  difficulty?: Diff;
  /** onde montar (padrão: document.body, tela cheia) */
  host?: HTMLElement;
  /** moldura (padrão: escolhida pelo id) */
  theme?: Theme;
  /** voz do jogo que chamou (recebe a frase curta de instrução, já traduzida) */
  say?: (text: string) => void;
  /** botão de fechar (padrão: true). Fechar resolve { ok: false } */
  canClose?: boolean;
  /** mostra a mãozinha de exemplo ao abrir (padrão: true na dificuldade 1 e 2) */
  demo?: boolean;
}
export interface MinigameResult {
  id: string;
  ok: boolean;
  /** segundos até resolver (ou até fechar) */
  time: number;
  /** quantas vezes a dica (mãozinha) foi pedida ou apareceu sozinha */
  hints: number;
}

/** gesto que resolve o próximo passo: usado na dica (mãozinha) e no teste automático */
export type Gesture = { t: 'tap'; x: number; y: number } | { t: 'drag'; path: Pt[] } | { t: 'hold'; x: number; y: number; ms: number } | { t: 'wait'; ms: number };

/** o que a mecânica recebe do palco. Coordenadas lógicas: W=1000 × H=600 */
export interface Ctx {
  W: number;
  H: number;
  diff: Diff;
  /** segundos desde que abriu */
  t: number;
  /** ponteiro (ou cursor do teclado/controle) em coordenadas lógicas */
  px: number;
  py: number;
  pressed: boolean;
  rng: () => number;
  /** inteiro 0..n-1 */
  ri: (n: number) => number;
  pick: <T>(a: readonly T[]) => T;
  shuffle: <T>(a: T[]) => T[];
  sfx: Sfx;
  /** resolveu! (o palco toca a festa e fecha) */
  win: () => void;
  /** passo certo: som + brilho */
  good: (x?: number, y?: number) => void;
  /** tentativa errada: som + tremidinha (nunca pune) */
  bad: (x?: number, y?: number) => void;
  spark: (x: number, y: number, col?: string, n?: number) => void;
  /** 0..1 — pontinhos de progresso no topo */
  progress: (k: number) => void;
}

export interface Mech {
  init(c: Ctx): void;
  draw(g: CanvasRenderingContext2D, c: Ctx): void;
  update?(dt: number, c: Ctx): void;
  down?(x: number, y: number, c: Ctx): void;
  move?(x: number, y: number, c: Ctx): void;
  up?(x: number, y: number, c: Ctx): void;
  /** teclado/controle direto (setas / direcional) para mecânicas em que apontar é ruim. true = usou a tecla */
  key?(k: 'left' | 'right' | 'up' | 'down', c: Ctx): boolean;
  /** próximo gesto que avança (null = nada a fazer agora) */
  hint(c: Ctx): Gesture | null;
  /** dica do teste de teclado para mecânicas com key(): 'left'|'right'|'up'|'down'|'wait'|'tab'|'press'|'release'|'tap' (null = derivar de hint()+snaps()) */
  keyHint?(c: Ctx): string | null;
  /** pontos de interesse: o cursor do teclado/controle pula entre eles */
  snaps?(c: Ctx): Pt[];
}

export interface MechDef {
  /** id do minijogo (cada id é uma mecânica de verdade; o desafio varia pela semente e pela dificuldade) */
  id: string;
  /** tipo de interação (para o relatório/página de teste) */
  kind: 'toque' | 'arrastar' | 'girar' | 'traçar' | 'tempo' | 'segurar';
  /** nome de trabalho (só aparece na página de teste) */
  name: string;
  /** instrução curta, falada ao abrir */
  say: () => string;
  make: () => Mech;
}
