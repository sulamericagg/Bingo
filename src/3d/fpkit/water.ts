/* ============================================================
 *  FPKIT — água para o FpController: vadear, nadar e SAIR.
 *  O jogo só diz onde fica a superfície (`surfaceAt`; seco = −1e9) e, se quiser, a correnteza.
 *   - raso: anda mais devagar quanto mais fundo;
 *   - fundo: boia com a cabeça de fora, nada para onde aponta, sobe na margem ou no cais sozinho;
 *   - agachar nadando mergulha; soltando (ou sem fôlego) sobe de volta;
 *   - preso (empurra e não sai do lugar) ou fora do mundo: volta ao último chão seco.
 *  Sem THREE, sem DOM. Ver docs/FPKIT.md.
 * ============================================================ */

export interface FpWater {
  /** altura da superfície em (x, z); −1e9 (ou menor que o chão) onde é seco */
  surfaceAt(x: number, z: number): number;
  /** velocidade da corrente (m/s) */
  currentAt?(x: number, z: number, out: [number, number]): void;
}

export interface FpSwimState {
  /** nadando agora (não dá pé) */
  swimming: boolean;
  /** profundidade da água no corpo (m) */
  depth: number;
  /** 0..1 — quanto a água segura o passo */
  wade: number;
  /** fase da braçada (rad), para animar braços e som */
  stroke: number;
  /** s acumulados empurrando sem sair do lugar */
  stuck: number;
  /** quanto afundou de propósito (m abaixo de boiar) e fôlego 1..0 */
  dive: number;
  air: number;
  /** último chão seco */
  dryX: number;
  dryZ: number;
  dryY: number;
  hasDry: boolean;
}

export function newSwim(): FpSwimState {
  return { swimming: false, depth: 0, wade: 0, stroke: 0, stuck: 0, dive: 0, air: 1, dryX: 0, dryZ: 0, dryY: 0, hasDry: false };
}
