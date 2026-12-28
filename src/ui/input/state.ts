/* ============================================================
 *  ESTADO DA CAMADA DE ENTRADA — sem dependências (quem importa: toque, teclado/mouse, controle, foco).
 *  `vin` é o "controle virtual" que o Joystick e o LookDrag de src/ui/touch leem além dos dedos:
 *  analógicos do controle e o mouse preso na mira (pointer lock). Assim todo jogo que já usa os
 *  controles compartilhados ganha teclado/mouse/controle sem mudar nada.
 * ============================================================ */

/** Último aparelho usado. */
export type InputMode = 'touch' | 'kbm' | 'pad';
/** Família do controle (decide os desenhos dos botões na tela). */
export type PadFamily = 'xbox' | 'ps' | 'switch' | 'generic';

export const vin = {
  mode: 'touch' as InputMode,
  family: 'generic' as PadFamily,
  /** analógico esquerdo do controle, já com zona morta: x direita +, y para BAIXO + (como o Joystick) */
  lx: 0,
  ly: 0,
  /** analógico direito */
  rx: 0,
  ry: 0,
  /** mouse preso: pixels ainda não entregues ao olhar */
  mdx: 0,
  mdy: 0,
  /** mouse preso na mira agora */
  locked: false,
  /** o jogo está "valendo" (sem menu/inventário por cima)? Fora disso os analógicos navegam o foco. */
  play: false,
  /** cursor virtual do controle ligado: o analógico esquerdo move o cursor, não o personagem */
  cursor: false,
  /** performance.now() da última leitura de um Joystick compartilhado (esquerdo / direito) e do olhar */
  joyReadAt: 0,
  rightJoyAt: 0,
  lookReadAt: 0,
  /** teclado como analógico (jogos sem teclas próprias — gamemap `kbJoy`): −1..1 */
  kx: 0,
  ky: 0,
  /** última saída do Joystick esquerdo compartilhado (toque) — lida pelo InputSource do Studio */
  jx: 0,
  jy: 0,
  /** arrasto de olhar no toque ainda não lido pelo InputSource (px); só acumula com `taps` > 0 */
  tdx: 0,
  tdy: 0,
  taps: 0,
};

const subs = new Set<(m: InputMode) => void>();

export function getInputMode(): InputMode {
  return vin.mode;
}

/** Troca o modo (quem chama: src/ui/input/mode.ts). Marca `html[data-input]` e avisa os inscritos. */
export function setInputMode(m: InputMode): void {
  if (m === vin.mode) return;
  vin.mode = m;
  if (m !== 'pad') vin.lx = vin.ly = vin.rx = vin.ry = 0;
  if (m !== 'kbm') vin.kx = vin.ky = 0;
  if (typeof document !== 'undefined') document.documentElement.dataset.input = m;
  subs.forEach((f) => {
    try {
      f(m);
    } catch (e) {
      console.warn('[input] onMode', e);
    }
  });
}

/** Avisa quando o aparelho muda (toque ⇄ teclado+mouse ⇄ controle). Devolve "desinscrever". */
export function onInputMode(fn: (m: InputMode) => void): () => void {
  subs.add(fn);
  return () => subs.delete(fn);
}

/** Analógico do controle para um Joystick compartilhado (null = sem controle / em menu / cursor ligado). */
export function padStick(side: 'left' | 'right'): { x: number; y: number } | null {
  if (vin.mode === 'kbm' && vin.play && side === 'left' && (vin.kx !== 0 || vin.ky !== 0)) return { x: vin.kx, y: vin.ky };
  if (vin.mode !== 'pad' || !vin.play) return null;
  if (side === 'left') return vin.cursor ? null : { x: vin.lx, y: vin.ly };
  return { x: vin.rx, y: vin.ry };
}
