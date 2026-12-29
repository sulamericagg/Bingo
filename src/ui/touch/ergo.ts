/**
 * ERGONOMIA POR FAIXA DE IDADE — tamanho, posição e tolerâncias dos controles de toque.
 *
 * Fontes e o que foi adotado: docs/CONTROLES.md §"Ergonomia e idade". Resumo:
 *  - alvos frequentes ≥ 44 pt (Apple HIG) / 48 dp (Material); controles de jogo na tela ≈ 15 mm (Xbox Accessibility
 *    Guidelines, via Unity) → mínimo 56 px, maior para os pequenos (crianças erram mais alvos pequenos:
 *    Anthony/Brown/Woodward — 23–46 % de erros contra 17–32 % dos adultos, piores nos alvos menores);
 *  - ações frequentes perto do polegar, nos cantos de baixo, fora das zonas de andar/olhar (Apple HIG, Fortnite);
 *  - o alcance do polegar acompanha o tamanho do braço/mão: antebraço 16,7 cm aos 5 anos → 25,6 cm aos 13
 *    (PMC7543216) ⇒ fator de alcance 0,68 (5–6) · 0,78 (7–9) · 0,92 (10–12) · 1 (13+).
 */
import { controls, onControlsChange, type AgeBand } from './settings';

export interface Ergo {
  band: AgeBand;
  /** alcance relativo do polegar (1 = 13+) */
  reach: number;
  /** multiplicador de tamanho dos controles (joystick, botões que usam --tc-scale) */
  scale: number;
  /** menor alvo de toque (px CSS) */
  minTarget: number;
  /** espaço mínimo entre controles (px) */
  gap: number;
  /** multiplicador da mira assistida (AimPicker.assist, caixas infladas) */
  aimAssist: number;
  /** multiplicador do tempo de "segurar" (menor = mais fácil) */
  holdMul: number;
  /** zona morta do joystick (fração do raio) */
  deadZone: number;
  /** multiplicador da sensibilidade do olhar */
  lookMul: number;
  /** lado do botão de pulo padrão (px) */
  jumpSize: number;
  /** quanto o pulo sobe acima da margem de baixo (px) — nunca colado no canto */
  jumpLift: number;
  /** maior distância confortável do centro de um botão frequente ao canto de baixo do lado da mão (px) */
  reachMax: number;
  /** menor distância (mais perto que isso o polegar tem que dobrar: "no canto") */
  reachMin: number;
}

const T: Record<AgeBand, [reach: number, scale: number, minTarget: number, gap: number, aim: number, hold: number, dead: number, look: number]> = {
  a5: [0.68, 1.18, 64, 14, 2, 0.75, 0.16, 0.85],
  a7: [0.78, 1.1, 60, 12, 1.5, 0.85, 0.13, 0.92],
  a10: [0.92, 1, 56, 10, 1.15, 1, 0.1, 1],
  a13: [1, 1, 56, 8, 1, 1, 0.1, 1],
  adult: [1.06, 1, 56, 8, 1, 1, 0.1, 1],
  // ainda não perguntou: meio-termo bom para 7–12 (público principal)
  '': [0.9, 1.05, 56, 10, 1.25, 1, 0.1, 1],
};

/**
 * TAMANHO DO DESENHO NA TELA. Medido nos vídeos de referência do dono (jogos de celular deitado): botão pequeno ≈ 8 %
 * da altura da tela, botão comum ≈ 11 %, ação principal ≈ 14 %. Os nossos passavam de 20 %. O desenho encolhe aqui, uma
 * vez, para todos os jogos; a ÁREA DE TOQUE continua ≥ --tc-min (halo invisível em hud3d.css/css.ts).
 */
export const HUD_DRAW = 0.72;

/** px CSS de referência do alcance confortável (13+) num celular deitado; telas maiores (tablet) alargam um pouco */
const REACH_PX = 215;

export function ergoFor(band: AgeBand, shortSide = typeof window === 'undefined' ? 400 : Math.min(window.innerWidth, window.innerHeight)): Ergo {
  const [reach, scale, minTarget, gap, aimAssist, holdMul, deadZone, lookMul] = T[band] ?? T[''];
  // tablet: a mão segura mais para dentro e os alvos podem crescer um pouco (até +25 %)
  const tab = Math.max(1, Math.min(1.25, shortSide / 430));
  return {
    band,
    reach,
    scale: scale * tab * HUD_DRAW,
    minTarget: Math.round(minTarget * tab),
    gap,
    aimAssist,
    holdMul,
    deadZone,
    lookMul,
    jumpSize: Math.round(74 * scale * tab * HUD_DRAW),
    jumpLift: Math.round(34 * reach * tab),
    reachMax: Math.round(REACH_PX * reach * tab),
    reachMin: Math.round(78 * tab),
  };
}

let cur: Ergo | null = null;
/** Ergonomia atual (faixa escolhida + tamanho da tela). Objeto novo só quando algo muda. */
export function ergo(): Ergo {
  return (cur ??= ergoFor(controls.age));
}

/**
 * Variáveis CSS em :root para os HUDs:
 *   --tc-scale       multiplicador de tamanho           --tc-min   menor alvo (px)
 *   --tc-gap         espaço entre controles             --tc-jump-size / --tc-jump-lift  botão de pulo padrão
 * e `html[data-age]` com a faixa. O pulo padrão: `right: calc(var(--edge-r) + 6px); bottom: calc(var(--edge-b) + var(--tc-jump-lift))`.
 */
export function applyErgoVars(): void {
  if (typeof document === 'undefined') return;
  cur = null;
  const e = ergo();
  const st = document.documentElement.style;
  st.setProperty('--tc-scale', e.scale.toFixed(3));
  st.setProperty('--tc-min', e.minTarget + 'px');
  st.setProperty('--tc-gap', e.gap + 'px');
  st.setProperty('--tc-jump-size', e.jumpSize + 'px');
  st.setProperty('--tc-jump-lift', e.jumpLift + 'px');
  document.documentElement.dataset.age = e.band || 'auto';
}

let started = false;
/** Liga as variáveis e as mantém em dia (preferência mudou, tela girou). Idempotente. */
export function initErgo(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  applyErgoVars();
  onControlsChange(applyErgoVars);
  window.addEventListener('resize', applyErgoVars);
}
