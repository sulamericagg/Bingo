/* ============================================================
 *  MAPA POR JOGO: o que cada AÇÃO LÓGICA (./bindings.ts) aciona em cada jogo.
 *
 *  Um "nativo" é:  'KeyE' (tecla que o jogo já escuta — vira um evento de teclado sintético)
 *                · { sel: '.botao' } (botão do HUD do jogo — recebe pointerdown/up + click sintéticos)
 *                · 'pass' (deixa o clique do mouse chegar ao jogo; no controle vira um clique no centro da tela)
 *  Lista = primeira opção disponível (seletor com botão visível; senão a tecla).
 *
 *  O jogo pode dispensar o mapa marcando os botões do próprio HUD:
 *      <button data-act="jump">   jump · primary · secondary · interact · inventory · drop · run · camera · pause
 *  (o padrão DEF já procura `[data-act=…]`). Jogos novos: só marque os botões e escute as teclas padrão.
 *  Guia: docs/CONTROLES.md §"Teclado, mouse e controle".
 * ============================================================ */
import type { Action } from './bindings';

export type Native = string | { sel: string } | 'pass';
export interface GameMap {
  acts?: Partial<Record<Action, Native | Native[] | null>>;
  /** slots da barra de itens (ordem do DOM) e o seletor do slot escolhido — roda do mouse / LB·RB / 1–9 */
  hot?: { sel: string; on: string };
  /** direcional do controle durante o jogo: 'hot' (←→ itens, ↑ câmera, ↓ largar — padrão em jogos de andar) ou 'move' */
  dpad?: 'hot' | 'move';
  /** jogo de apontar/arrastar: o controle usa um cursor na tela durante a partida */
  cursor?: boolean;
  /** false = o jogo já desenha a própria mira (não mostrar o ponto padrão) */
  crosshair?: boolean;
  /** teclado cru: nenhuma tecla é traduzida (jogos de ritmo/editor que usam o teclado inteiro) */
  raw?: boolean;
  /** botões do controle com função própria neste jogo (índice do botão → nativo) */
  pad?: Record<number, Native>;
  /** botões de toque a esconder no modo teclado/controle, além dos mapeados em `acts` */
  hide?: string;
  /** o jogo NÃO escuta teclas de andar (só o Joystick da tela): WASD/setas entram como analógico */
  kbJoy?: boolean;
  /** dica de movimento mostrada no modo PC/controle: 'all' (padrão) · 'lr' (só esquerda/direita) · 'none' */
  moveHint?: 'all' | 'lr' | 'none';
  /** seletor do botão de pulo que a camada reposiciona no lugar padrão (alcance do polegar) */
  ergoJump?: string;
  /** false = o jogo não tem "correr" (a tecla faz outra coisa ou nada): a dica "Correr" não aparece */
  runHint?: boolean;
}

const JUMP = '[data-act=jump],[data-a=jump],[data-k=jump],[data-hold=jump],[data-b=jump]';
const DEF: Required<Pick<GameMap, 'acts'>> = {
  acts: {
    forward: 'KeyW',
    back: 'KeyS',
    left: 'KeyA',
    right: 'KeyD',
    jump: [{ sel: JUMP }, 'Space'],
    run: [{ sel: '[data-act=run]' }, 'ShiftLeft'],
    primary: [{ sel: '[data-act=primary]' }, 'pass'],
    secondary: [{ sel: '[data-act=secondary]' }, 'pass'],
    interact: [{ sel: '[data-act=interact]' }, 'KeyE'],
    inventory: [{ sel: '[data-act=inventory]' }, 'KeyI'],
    drop: [{ sel: '[data-act=drop]' }, 'KeyQ'],
    camera: [{ sel: '[data-act=camera],.camview-btn' }, 'KeyC'],
    pause: [{ sel: '[data-act=pause]' }, 'Escape'],
    hot1: 'Digit1',
    hot2: 'Digit2',
    hot3: 'Digit3',
    hot4: 'Digit4',
    hot5: 'Digit5',
    hot6: 'Digit6',
    hot7: 'Digit7',
    hot8: 'Digit8',
    hot9: 'Digit9',
  },
};

const ARROWS: GameMap['acts'] = { forward: 'ArrowUp', back: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };

const MAPS: Record<string, GameMap> = {
  /* ---------- jogos de andar em 3D ---------- */
  noites: {
    acts: { jump: 'Space', primary: [{ sel: '[data-b=use]' }, 'KeyE'], interact: 'KeyE', secondary: 'KeyG', inventory: [{ sel: '[data-b=bag]' }, 'Tab'], drop: 'KeyQ' },
    hot: { sel: '.nc-slot', on: '.sel' },
  },
  jangada: {
    acts: { primary: [{ sel: '[data-a=act]' }, 'KeyF'], secondary: 'KeyE', interact: 'KeyE', inventory: 'Tab', drop: null, run: [{ sel: '[data-a=sneak]' }, 'ShiftLeft'], pause: [{ sel: '[data-a=pause]' }, 'Escape'], camera: [{ sel: '[data-a=cam]' }, 'KeyC'] },
    hot: { sel: '.jg-slot:not(.craft)', on: '.on' },
    crosshair: false,
    hide: '[data-a=jump],[data-a=dive],[data-a=sneak]',
    runHint: false, // Shift = mergulhar/agachar
  },
  mundo: {
    // teclas do próprio Mundo (whud.ts): X segura = quebrar/usar · C = colocar · E = veículo · I = mochila
    // · Q = ferramenta · F = descer · R = subir. O clique esquerdo/direito vira X/C (vale com o mouse preso).
    acts: { primary: 'KeyX', secondary: 'KeyC', interact: 'KeyE', inventory: 'KeyI', drop: 'KeyQ', run: 'KeyF', camera: null },
    hide: '.fw-crouch',
    hot: { sel: '.mi-hot .mi-slots .mi-s', on: '.sel' },
    crosshair: false,
    runHint: false, // Shift / B = agachar, descer (voo, veículo)
  },
  garimpo: {
    acts: { interact: 'KeyE', jump: 'Space', run: 'ShiftLeft', primary: [{ sel: '[data-act=primary]' }, 'KeyX'], secondary: [{ sel: '[data-act=secondary]' }, 'KeyF'], inventory: [{ sel: '.rp-bag' }, 'KeyI'] },
  },
  disaster: {
    acts: { camera: [{ sel: '.camview-btn' }, 'KeyC'] },
  },
  voo: {
    acts: { jump: 'KeyE', primary: [{ sel: '[data-act]' }, 'KeyE'], interact: 'KeyE', secondary: [{ sel: '[data-thr]' }, 'KeyQ'], drop: 'KeyQ', run: 'KeyZ', inventory: null },
    hide: '[data-crouch]',
  },
  cavafala: {
    acts: { primary: [{ sel: '[data-k=dig]' }, 'KeyQ'], secondary: [{ sel: '[data-k=use]' }, 'KeyE'], interact: 'KeyE', inventory: 'KeyR', drop: null, pause: [{ sel: '.cf-pause' }, 'Escape'] },
    hot: { sel: '.cf-slot', on: '.on' },
    hide: '[data-k=jump]',
  },
  cozinha: {
    acts: { jump: 'Space', primary: [{ sel: '.ix-main' }, 'KeyE'], interact: 'KeyF', secondary: [{ sel: '.ix-alt:not(.hid)' }, 'KeyF'], drop: 'KeyQ', inventory: null, pause: [{ sel: '[data-a=pause]' }, 'Escape'] },
    hide: '.ix-thr',
  },
  pink: {
    acts: { primary: [{ sel: '[data-a=use]' }], interact: [{ sel: '[data-a=use]' }], secondary: [{ sel: '[data-a=rot]:not([hidden])' }, { sel: '[data-a=act2]:not([hidden])' }, { sel: '[data-a=use]' }], drop: [{ sel: '[data-a=cancel]:not([hidden])' }, { sel: '[data-a=drop]:not([hidden])' }], jump: [{ sel: '[data-a=use]' }], run: [{ sel: '[data-a=run]' }], inventory: [{ sel: '[data-a=tablet]' }], pause: [{ sel: '[data-a=pause]' }, 'Escape'] },
    hot: { sel: '.pk-slot', on: '.sel' },
  },
  // mesma HUD do Bloop Pink (src/games/pink/register.ts)
  mercadinho: {
    acts: { primary: [{ sel: '[data-a=use]' }], interact: [{ sel: '[data-a=use]' }], secondary: [{ sel: '[data-a=rot]:not([hidden])' }, { sel: '[data-a=act2]:not([hidden])' }, { sel: '[data-a=use]' }], drop: [{ sel: '[data-a=cancel]:not([hidden])' }, { sel: '[data-a=drop]:not([hidden])' }], jump: [{ sel: '[data-a=use]' }], run: [{ sel: '[data-a=run]' }], inventory: [{ sel: '[data-a=tablet]' }], pause: [{ sel: '[data-a=pause]' }, 'Escape'] },
    hot: { sel: '.pk-slot', on: '.sel' },
  },
  anomalias: {
    acts: { jump: 'KeyF', primary: 'KeyF', secondary: 'KeyQ', interact: [{ sel: '[data-k=use]' }, 'KeyE'], inventory: 'KeyN', drop: 'KeyM' },
  },
  floresta: {
    acts: { jump: 'Space', primary: [{ sel: '.fl-chop' }, 'Space'], interact: 'KeyE', secondary: 'KeyR', drop: 'KeyG' },
  },
  desenho: {
    acts: { jump: [{ sel: '.dv-main' }], primary: [{ sel: '.dv-main' }], interact: [{ sel: '.dv-main' }], secondary: [{ sel: '.dv-throw' }], drop: [{ sel: '.dv-throw' }] },
    cursor: true,
  },
  studio: {
    acts: { jump: [{ sel: '.bs-jump' }, 'Space'], primary: [{ sel: '.bs-act' }, 'KeyE'], interact: [{ sel: '.bs-act' }, 'KeyE'] },
    cursor: true,
  },
  /* ---------- 2D / apontar ---------- */
  // descida no tubo: ←/A e →/D giram (o jogo já escuta)
  tubo: { acts: { jump: null, primary: null, interact: null, back: null, forward: null, left: 'ArrowLeft', right: 'ArrowRight', run: null, pause: [{ sel: '[data-act=pause]' }, 'KeyP'] }, dpad: 'move', moveHint: 'lr', runHint: false },
  // vista de lado: D/→/W acelera, A/←/S freia (o jogo já escuta); gatilhos do controle = acelerar/frear
  rally: { acts: { jump: 'ArrowRight', primary: 'ArrowRight', secondary: 'ArrowLeft', run: 'ArrowLeft' }, dpad: 'move', moveHint: 'lr' },
  ouro: { acts: { ...ARROWS, jump: 'Space', primary: [{ sel: '.ot-go' }, 'KeyE'], interact: [{ sel: '.ot-go' }, 'KeyE'], secondary: 'KeyF', drop: 'KeyH', camera: [{ sel: '.ot-cam' }, 'KeyC'], pause: [{ sel: '.ot-pause' }, 'Escape'] }, moveHint: 'none' },
  band: { raw: true, dpad: 'move', pad: { 14: 'KeyA', 13: 'KeyS', 15: 'KeyD', 2: 'KeyF', 0: 'KeyG', 1: 'KeyH', 3: 'Space', 4: 'KeyA', 5: 'KeyH' } },
  montaleva: { acts: { ...ARROWS, jump: 'Enter', primary: 'pass', interact: 'KeyR', drop: 'Delete' }, dpad: 'move', cursor: true },
  tycoon: { cursor: true, dpad: 'move' },
  cor: { cursor: true, dpad: 'move' },
  lugar: { cursor: true, dpad: 'move' },
  caca: { cursor: true, dpad: 'move' },
  cinema: { cursor: true, dpad: 'move', raw: true },
  orbit: { acts: { jump: 'Space', primary: 'Space', interact: 'Space' }, dpad: 'move', moveHint: 'none' },
};

const cache = new Map<string, GameMap>();
/** Mapa do jogo (com os padrões preenchidos). `id` vazio = fora de jogo do hub (Casa 3D etc.). */
export function gameMap(id: string): GameMap {
  id ||= 'orbit'; // sem jogo aberto no host: o que está em jogo é o Orbit embutido no hub
  let m = cache.get(id);
  if (!m) {
    const g = MAPS[id] ?? {};
    m = { ...g, acts: { ...DEF.acts, ...g.acts } };
    cache.set(id, m);
  }
  return m;
}

/** Mapa cru registrado de um jogo (para trocar por um tempo e devolver depois). */
export const rawGameMap = (id: string): GameMap => MAPS[id] ?? {};

/** Registra/ajusta o mapa de um jogo em tempo de execução (jogos criados no Studio, testes). */
export function setGameMap(id: string, map: GameMap): void {
  MAPS[id] = map;
  cache.delete(id);
}
