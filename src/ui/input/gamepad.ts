/* ============================================================
 *  CONTROLE (Gamepad API) — PlayStation / Xbox / Switch / genérico.
 *  Lê o controle a cada quadro, aplica zona morta, detecta a família (para os desenhos dos botões),
 *  entrega bordas de botão ao roteador (./router.ts) e os analógicos ao `vin` (./state.ts).
 *  Vibração: `padRumble()` (dual-rumble quando o controle/navegador tem).
 *  Mapa "standard" do W3C: 0 A/✕ · 1 B/○ · 2 X/□ · 3 Y/△ · 4 LB · 5 RB · 6 LT · 7 RT · 8 Select · 9 Start
 *  · 10 L3 · 11 R3 · 12–15 direcional (cima, baixo, esquerda, direita).
 * ============================================================ */
import { controls } from '../touch/settings';
import type { Action } from './bindings';
import { setInputMode, vin, type PadFamily } from './state';

export const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, SELECT: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 } as const;

/** Botão do controle → ação lógica durante o jogo (padrão de console; o direcional vem de ./gamemap `dpad`). */
export const PAD_ACTIONS: Readonly<Record<number, Action>> = {
  [PAD.A]: 'jump',
  [PAD.B]: 'run',
  [PAD.X]: 'interact',
  [PAD.Y]: 'inventory',
  [PAD.LB]: 'hotPrev',
  [PAD.RB]: 'hotNext',
  [PAD.LT]: 'secondary',
  [PAD.RT]: 'primary',
  [PAD.SELECT]: 'players',
  [PAD.START]: 'pause',
  [PAD.L3]: 'run',
};
/** Ação → botão do controle (para as dicas na tela). */
export function padButtonOf(a: Action): number {
  switch (a) {
    case 'jump':
      return PAD.A;
    case 'run':
      return PAD.B;
    case 'interact':
      return PAD.X;
    case 'inventory':
      return PAD.Y;
    case 'hotPrev':
      return PAD.LB;
    case 'hotNext':
      return PAD.RB;
    case 'secondary':
      return PAD.LT;
    case 'primary':
      return PAD.RT;
    case 'players':
      return PAD.SELECT;
    case 'pause':
      return PAD.START;
    case 'camera':
      return PAD.UP;
    case 'drop':
      return PAD.DOWN;
    default:
      return -1;
  }
}

export function familyOf(id: string): PadFamily {
  const s = id.toLowerCase();
  // marcas explícitas primeiro: "Xbox Wireless Controller" não é o "Wireless Controller" genérico do PS4/PS5
  if (/045e|xbox|xinput|microsoft|x-box/.test(s)) return 'xbox';
  if (/057e|nintendo|switch|joy-?con|pro controller/.test(s)) return 'switch';
  if (/054c|dualsense|dualshock|playstation|ps[345]\b|sony|^wireless controller/.test(s)) return 'ps';
  return 'generic';
}
/** Família usada nos desenhos (preferência dos Ajustes ou a do controle ligado). */
export function glyphFamily(): PadFamily {
  return controls.padGlyphs === 'auto' ? vin.family : controls.padGlyphs;
}

/* ------------------------------ desenhos dos botões ------------------------------ */
const XB: Record<number, [string, string]> = { 0: ['A', '#3fbf5a'], 1: ['B', '#e8442e'], 2: ['X', '#2f8fe8'], 3: ['Y', '#f2b01e'] };
const SW: Record<number, string> = { 0: 'B', 1: 'A', 2: 'Y', 3: 'X' };
const PS_SHAPE: Record<number, string> = {
  0: '<path d="M7 7l10 10M17 7L7 17" stroke="#7fb2ff" stroke-width="2.6" stroke-linecap="round"/>',
  1: '<circle cx="12" cy="12" r="5.6" fill="none" stroke="#ff6f6f" stroke-width="2.6"/>',
  2: '<rect x="6.8" y="6.8" width="10.4" height="10.4" rx="1" fill="none" stroke="#ff9be0" stroke-width="2.6"/>',
  3: '<path d="M12 6l6 10.6H6z" fill="none" stroke="#5fe0b0" stroke-width="2.6" stroke-linejoin="round"/>',
};
const DPAD = (dir: number) =>
  `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z" fill="#3a3550" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/><path d="${
    ['M12 3.6l2.6 3.6H9.4z', 'M12 20.4l2.6-3.6H9.4z', 'M3.6 12l3.6-2.6v5.2z', 'M20.4 12l-3.6-2.6v5.2z'][dir]
  }" fill="#ffd34a"/></svg>`;
const pill = (txt: string) => `<i class="in-pad in-pill">${txt}</i>`;

/** Desenho (HTML) do botão `b` do controle na família `fam`. */
export function padGlyph(b: number, fam: PadFamily = glyphFamily()): string {
  if (b >= 0 && b <= 3) {
    if (fam === 'ps') return `<i class="in-pad"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#23202f" stroke="#fff" stroke-width="1.4"/>${PS_SHAPE[b]}</svg></i>`;
    if (fam === 'switch') return `<i class="in-pad in-face" style="--c:#3a3550">${SW[b]}</i>`;
    return `<i class="in-pad in-face" style="--c:${XB[b][1]}">${XB[b][0]}</i>`;
  }
  if (b >= 12 && b <= 15) return `<i class="in-pad">${DPAD(b - 12)}</i>`;
  const ps = fam === 'ps';
  const sw = fam === 'switch';
  switch (b) {
    case PAD.LB:
      return pill(ps ? 'L1' : sw ? 'L' : 'LB');
    case PAD.RB:
      return pill(ps ? 'R1' : sw ? 'R' : 'RB');
    case PAD.LT:
      return pill(ps ? 'L2' : sw ? 'ZL' : 'LT');
    case PAD.RT:
      return pill(ps ? 'R2' : sw ? 'ZR' : 'RT');
    case PAD.SELECT:
      return pill(ps ? '▭' : sw ? '−' : '⧉');
    case PAD.START:
      return pill(ps ? '≡' : sw ? '+' : '☰');
    case PAD.L3:
      return pill(ps ? 'L3' : 'LS');
    case PAD.R3:
      return pill(ps ? 'R3' : 'RS');
    default:
      return '';
  }
}

/* ------------------------------ leitura ------------------------------ */
export interface PadEvents {
  down(button: number): void;
  up(button: number): void;
  /** 1× por quadro com controle ligado, depois de atualizar o `vin` */
  frame(dt: number): void;
}

const DEAD = 0.18;
/** zona morta radial + reescala (sem "degrau" na borda) */
function stick(x: number, y: number): [number, number] {
  const m = Math.hypot(x, y);
  if (m < DEAD) return [0, 0];
  const k = Math.min(1, (m - DEAD) / (1 - DEAD)) / m;
  return [x * k, y * k];
}

let ev: PadEvents | null = null;
let raf = 0;
let slow = 0;
let active = -1;
let prev: boolean[] = [];
let last = 0;
let padName = '';

function pads(): (Gamepad | null)[] {
  try {
    return navigator.getGamepads ? [...navigator.getGamepads()] : [];
  } catch {
    return []; // política de permissões bloqueou
  }
}
/** Nome do controle em uso ('' = nenhum). */
export function padId(): string {
  return padName;
}
export function padConnected(): boolean {
  return active >= 0;
}

function pressed(b: GamepadButton | undefined): boolean {
  return !!b && (b.pressed || b.value > 0.45);
}

function tick(ts: number): void {
  raf = 0;
  const list = pads();
  let gp = active >= 0 ? list[active] : null;
  // o controle "ativo" é o último que teve algum botão/analógico mexido
  for (const g of list) {
    if (!g || !g.connected || g === gp) continue;
    if (g.buttons.some(pressed) || g.axes.some((a) => Math.abs(a) > 0.5)) {
      gp = g;
      active = g.index;
      prev = [];
      break;
    }
  }
  if (!gp || !gp.connected) {
    if (active >= 0) release();
    active = -1;
    padName = '';
    // sem controle: confere de vez em quando (alguns navegadores só mostram o controle depois de um botão)
    if (list.some((g) => g && g.connected)) raf = requestAnimationFrame(tick);
    return;
  }
  const dt = Math.min(0.05, last ? (ts - last) / 1000 : 1 / 60);
  last = ts;
  if (gp.id !== padName) {
    padName = gp.id;
    vin.family = familyOf(gp.id);
    document.documentElement.dataset.pad = glyphFamily();
  }
  const [lx, ly] = stick(gp.axes[0] || 0, gp.axes[1] || 0);
  const [rx, ry] = stick(gp.axes[2] || 0, gp.axes[3] || 0);
  let any = lx !== 0 || ly !== 0 || rx !== 0 || ry !== 0;
  const n = Math.min(17, gp.buttons.length);
  const now: boolean[] = [];
  for (let i = 0; i < n; i++) {
    now[i] = pressed(gp.buttons[i]);
    if (now[i]) any = true;
  }
  if (any && vin.mode !== 'pad') setInputMode('pad');
  if (vin.mode === 'pad') {
    vin.lx = lx;
    vin.ly = ly;
    vin.rx = rx;
    vin.ry = ry;
    for (let i = 0; i < n; i++) {
      if (now[i] && !prev[i]) ev?.down(i);
      else if (!now[i] && prev[i]) ev?.up(i);
    }
    prev = now;
    ev?.frame(dt);
  } else prev = now;
  raf = requestAnimationFrame(tick);
}

/** Botão do controle ativo apertado agora? (índices de `PAD`; leitura do último quadro) */
export function padHeld(b: number): boolean {
  return vin.mode === 'pad' && !!prev[b];
}

function release(): void {
  for (let i = 0; i < prev.length; i++) if (prev[i]) ev?.up(i);
  prev = [];
  vin.lx = vin.ly = vin.rx = vin.ry = 0;
}

function kick(): void {
  if (!raf) {
    last = 0;
    raf = requestAnimationFrame(tick);
  }
}

/** Liga a leitura do controle. Idempotente. */
export function initGamepad(e: PadEvents): void {
  ev = e;
  if (slow || typeof window === 'undefined') return;
  window.addEventListener('gamepadconnected', kick);
  window.addEventListener('gamepaddisconnected', kick);
  // WebView/navegadores sem o evento (e testes que injetam navigator.getGamepads): olha a cada 0,7 s
  slow = window.setInterval(() => {
    if (!raf && !document.hidden && pads().some((g) => g && g.connected)) kick();
  }, 700);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) release();
  });
}

/**
 * Vibra o controle em uso (se o modo atual é controle, a preferência está ligada e o aparelho tem motor).
 * `strength` 0..1, `ms` duração.
 */
export function padRumble(strength = 0.5, ms = 60): void {
  if (vin.mode !== 'pad' || !controls.rumble || active < 0) return;
  const gp = pads()[active] as (Gamepad & { vibrationActuator?: { playEffect?(type: string, p: Record<string, number>): Promise<unknown>; pulse?(v: number, ms: number): Promise<unknown> }; hapticActuators?: { pulse(v: number, ms: number): Promise<unknown> }[] }) | null;
  if (!gp) return;
  const s = Math.max(0, Math.min(1, strength));
  try {
    const va = gp.vibrationActuator;
    if (va?.playEffect) void va.playEffect('dual-rumble', { startDelay: 0, duration: ms, weakMagnitude: s, strongMagnitude: s * 0.8 }).catch(() => {});
    else if (va?.pulse) void va.pulse(s, ms).catch(() => {});
    else if (gp.hapticActuators?.[0]) void gp.hapticActuators[0].pulse(s, ms).catch(() => {});
  } catch {
    /* sem motor */
  }
}
