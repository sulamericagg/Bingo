/* ============================================================
 *  FPKIT — som de passo por piso, no ritmo do balanço da câmera (`FpCamera.bob`): o pé bate quando
 *  o olho está mais baixo. O jogo diz o piso; o resto é daqui:
 *    const steps = new FpSteps();
 *    steps.update(cam.bob, body, floor);       // por quadro
 *    steps.land(body.landed);                  // toque no chão depois do pulo
 *  As pisadas são gravações (pacote 'passos'): oito por piso, da mais leve para a mais forte. Nunca repete as
 *  duas últimas; tom e volume variam a cada uma. Agachado usa as leves e baixinho; correndo, as fortes.
 * ============================================================ */
import { play } from '../../audio/sound';
import { aquecePassos } from '../../audio/packs/passos';

export type StepFloor = 'dirt' | 'grass' | 'leaves' | 'sand' | 'mud' | 'stone' | 'gravel' | 'wood' | 'metal' | 'water' | 'tile' | 'carpet' | 'snow';
/** jeito de pisar */
export type StepGait = 'walk' | 'run' | 'crouch';

/** que parte das amostras (leve → forte) vale para cada jeito */
const PARTE: Record<StepGait, [number, number]> = { crouch: [0, 0.5], walk: [0, 0.8], run: [0.4, 1] };
const emDb = (v: number) => 20 * Math.log10(Math.max(0.01, v));

/** uma pisada (vol 0..1) */
export function stepSound(floor: StepFloor, vol = 1, foot: 1 | -1 = 1, gait: StepGait = 'walk'): void {
  if (vol <= 0.01) return;
  play(`passos.${floor}`, { db: emDb(Math.min(1.2, vol)) - (gait === 'crouch' ? 7 : 0), pan: foot * 0.14, parte: PARTE[gait], rate: gait === 'run' ? 1.05 : gait === 'crouch' ? 0.94 : 1 });
}
/** uma braçada (vol 0..1); perto do fim do fôlego ou mergulhado, mais grave */
export function swimSound(vol = 1, side: 1 | -1 = 1, under = false): void {
  if (vol > 0.01) play('passos.swim', { db: emDb(vol) - (under ? 4 : 0), pan: side * 0.25, rate: under ? 0.72 : 1 });
}

export class FpSteps {
  /** volume geral 0..1 */
  vol = 0.55;
  private last = 0;
  private foot: 1 | -1 = 1;
  constructor() {
    aquecePassos();
  }
  /** chame por quadro com a fase do balanço; `swim` = fase da braçada quando nadando */
  update(
    bob: number,
    b: { grounded: boolean; speedK: number; running?: boolean; crouched?: boolean; swim?: { swimming: boolean; stroke: number; depth: number; dive?: number } },
    floor: StepFloor,
  ): void {
    const sw = b.swim;
    const ph = sw?.swimming ? sw.stroke / (Math.PI * 2) : bob / Math.PI;
    const k = Math.floor(ph + 0.25);
    if (k === this.last) return;
    this.last = k;
    if (b.speedK < 0.12) return;
    this.foot = this.foot > 0 ? -1 : 1;
    if (sw?.swimming) return swimSound(this.vol * 0.9, this.foot, (sw.dive ?? 0) > 0.25);
    if (!b.grounded) return;
    const v = this.vol * (0.45 + 0.55 * b.speedK) * (b.running ? 1.35 : 1);
    const jeito: StepGait = b.crouched ? 'crouch' : b.running ? 'run' : 'walk';
    // com o pé na água: respingo e, no raso, o chão ainda se ouve por baixo
    if (sw && sw.depth > 0.06) {
      stepSound('water', v, this.foot, jeito);
      if (sw.depth < 0.25) stepSound(floor, v * 0.4, this.foot, jeito);
    } else stepSound(floor, v, this.foot, jeito);
  }
  /** caiu no chão a `v` m/s: os dois pés e, se a queda foi grande, o baque do corpo */
  land(v: number, floor: StepFloor): void {
    if (v < 1) return;
    play(`passos.${floor}`, { db: emDb(Math.min(1.1, this.vol * (0.7 + v * 0.12))), pan: 0.14, parte: PARTE.run, rate: 0.9, force: true });
    play(`passos.${floor}`, { db: emDb(Math.min(1, this.vol * (0.5 + v * 0.08))), pan: -0.14, parte: PARTE.run, rate: 0.84, delay: 0.03, force: true });
    if (v > 3) play('passos.fall', { db: emDb(Math.min(1, this.vol * v * 0.1)) });
  }
}
