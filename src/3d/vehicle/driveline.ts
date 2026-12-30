/* ============================================================
 *  MOTOR E CÂMBIO DE CAMINHÃO — torque por rotação, 12 marchas com relação própria, embreagem, inércia do
 *  motor, freio motor e ar do freio que demora a encher. Automático, sequencial ou em H (com pedal de
 *  embreagem se a pessoa quiser). Não desenha nada: `step()` devolve a força nas rodas.
 * ============================================================ */
export type Box = 'auto' | 'seq' | 'h';
export interface EngineSpec {
  /** torque máximo (N·m) na faixa boa */
  torque: number;
  /** relações 1ª…12ª, ré e diferencial */
  gears: number[];
  rev: number;
  final: number;
  /** marcha lenta, faixa boa e corte (rpm) */
  idle: number;
  band: [number, number];
  max: number;
  /** freio motor no corte (N·m) */
  drag: number;
}
export const TRUCK_ENGINE: EngineSpec = {
  torque: 2500,
  gears: [11.7, 9.2, 7.1, 5.55, 4.3, 3.4, 2.7, 2.12, 1.66, 1.3, 1.0, 0.8],
  rev: 11.2,
  final: 3.42,
  idle: 600,
  band: [1050, 1450],
  max: 2300,
  drag: 900,
};
/** a mesma máquina com outra caixa: `n` marchas espalhadas em degraus iguais (as primeiras, curtas; a última, longa) */
export function comMarchas(n: number, e: EngineSpec = TRUCK_ENGINE): EngineSpec {
  if (n === e.gears.length) return e;
  const a = n <= 6 ? 8.4 : n <= 10 ? 10.6 : n <= 14 ? 12.2 : 13.8;
  return { ...e, gears: Array.from({ length: n }, (_, i) => +(a * (0.8 / a) ** (i / (n - 1))).toFixed(2)) };
}
const WHEEL = 0.52;
const RPM = 60 / (Math.PI * 2);
const cl = (a: number, b: number, x: number) => Math.max(a, Math.min(b, x));

export interface DriveIn {
  gas: number;
  brake: number;
  /** pedal da embreagem 0..1 (1 = pisado); só vale com `pedal` */
  clutch: number;
  /** velocidade das rodas (m/s, com sinal) */
  v: number;
  /** massa total (kg) e subida */
  mass: number;
  grade: number;
}
export class Driveline {
  box: Box = 'auto';
  /** a pessoa cuida da embreagem */
  pedal = false;
  /** −1 ré · 0 ponto morto · 1…12 */
  gear = 0;
  rpm = 600;
  /** roda de tração patinando (0..1): o giro sobe sem o caminhão andar mais */
  patina = 0;
  running = true;
  /** freio motor escolhido 0..3 */
  retarder = 0;
  /** 0..1 embreagem colada */
  grip = 0;
  /** pressão do freio que chegou nas rodas 0..1 */
  air = 0;
  /** saiu tranco na troca (som, balanço) */
  onShift: ((up: boolean) => void) | null = null;
  onStall: (() => void) | null = null;
  /** arranhou: trocou sem embreagem */
  onGrind: (() => void) | null = null;
  private next = 0;
  private shiftT = 0;
  private hold = 0;
  constructor(readonly o: EngineSpec = TRUCK_ENGINE, readonly tune = 1) {}

  ratio(g = this.gear): number {
    return g === 0 ? 0 : g < 0 ? -this.o.rev * this.o.final : this.o.gears[g - 1] * this.o.final;
  }
  /** giro (rpm) que o motor teria na marcha g a esta velocidade (m/s) */
  giro(g: number, v: number): number {
    return (v / WHEEL) * RPM * Math.abs(this.ratio(g));
  }
  /** marcha certa para engatar a esta velocidade (saindo do neutro andando) */
  para(v: number): number {
    let g = 1;
    while (g < this.o.gears.length && this.giro(g, v) > 1450) g++;
    return g;
  }
  get shifting(): boolean {
    return this.shiftT > 0;
  }
  /** curva: sobe até a faixa boa, segura, e cai até o corte */
  torqueAt(rpm: number): number {
    const { band, max, torque } = this.o;
    const k = rpm < band[0] ? 0.62 + 0.38 * cl(0, 1, (rpm - 500) / (band[0] - 500)) : rpm < band[1] ? 1 : 1 - 0.42 * ((rpm - band[1]) / (max - band[1])) ** 1.4;
    return rpm > max ? 0 : Math.max(0, k) * torque * this.tune;
  }
  /** pede marcha (sequencial: gear ± 1; H: a que a pessoa escolheu) */
  select(g: number, clutch = 0): void {
    g = cl(-1, this.o.gears.length, g);
    if (g === (this.shiftT > 0 ? this.next : this.gear)) return;
    if (this.pedal && this.box !== 'auto' && clutch < 0.6 && g !== 0 && this.gear !== 0) {
      this.onGrind?.();
      return;
    }
    this.next = g;
    // a troca corta a força um instante: é isso que balança a cabine
    this.shiftT = this.pedal && this.box !== 'auto' ? 0.12 : 0.42;
    this.onShift?.(g > this.gear);
  }
  private auto(i: DriveIn, dt: number): void {
    this.hold = Math.max(0, this.hold - dt);
    if (this.shiftT > 0 || this.hold > 0 || this.gear < 1) return;
    const wheel = (Math.abs(i.v) / WHEEL) * RPM;
    const at = (g: number) => wheel * this.o.gears[g - 1] * this.o.final;
    const n = this.o.gears.length;
    const heavy = cl(0, 1, (i.mass - 9000) / 30000 + Math.max(0, i.grade) * 12);
    const up = 1250 + 420 * heavy + 380 * i.gas - (i.gas < 0.05 && i.grade > -0.02 ? 200 : 0);
    const down = 850 + 230 * heavy + 260 * Math.max(0, i.gas - 0.6);
    let g = this.gear;
    if (i.grade < -0.03 && i.gas < 0.05 && this.retarder === 0) {
      // descendo sem acelerar: segura a marcha para o motor frear
      if (at(g) < 1300 && g > 1 && at(g - 1) < 2050) g--;
      else if (at(g) > 2150 && g < n) g++;
    } else if (at(g) > up && g < n) {
      // sobe quantas marchas couberem sem cair da faixa, e só se a próxima ainda vencer a rampa
      do g++;
      while (g < n && at(g) > up && g - this.gear < 3);
      const F = (this.torqueAt(at(g)) * this.ratio(g)) / WHEEL;
      if (F < i.mass * 9.81 * Math.max(0, i.grade) * 1.05 && i.gas > 0.5 && at(this.gear) < this.o.max - 80) g = this.gear;
    } else if (at(g) < down && g > 1) {
      do g--;
      while (g > 1 && at(g) < down);
    }
    if (g !== this.gear) {
      this.select(g);
      this.hold = 1.1;
    }
  }
  /** força nas rodas de tração (N); o freio sai em `air` */
  step(dt: number, i: DriveIn): number {
    const want = cl(0, 1, i.brake);
    this.air += cl(-dt * 5, dt * (3.2 + 2.5 * want), want - this.air);
    if (this.box === 'auto') this.auto(i, dt);
    if (this.shiftT > 0) {
      this.shiftT -= dt;
      this.grip = Math.max(0, this.grip - dt * 9);
      if (this.shiftT <= 0.2 || this.pedal) this.gear = this.next;
    }
    const o = this.o;
    const r = this.ratio();
    const wheelRpm = (i.v / WHEEL) * RPM * r * (1 + 0.22 * this.patina * i.gas);
    if (!this.running) {
      this.rpm = Math.max(0, this.rpm - dt * 900);
      if (this.pedal && i.clutch > 0.6) this.running = true;
      return 0;
    }
    // embreagem: automática fecha conforme o giro; com pedal, é o pé que manda
    let grip: number;
    if (r === 0 || this.shiftT > 0) grip = 0;
    else if (this.pedal && this.box !== 'auto') grip = 1 - cl(0, 1, (i.clutch - 0.25) / 0.5);
    else if (wheelRpm > o.idle * 0.98) grip = 1;
    else grip = i.gas > 0.02 ? cl(0.12, 1, (this.rpm - o.idle + 60) / 380) : 0;
    this.grip += cl(-dt * 9, dt * 3.4, grip - this.grip);
    const g = this.grip;
    const gov = this.rpm < o.idle ? (o.idle - this.rpm) * 6 : 0;
    const drive = this.torqueAt(this.rpm) * (this.shiftT > 0 ? 0 : i.gas);
    const dragK = i.gas < 0.03 ? cl(0, 1, (this.rpm - 500) / (o.max - 500)) : 0;
    const drag = dragK * o.drag * (0.55 + this.retarder * 0.75);
    if (r !== 0 && g > 0.96 && wheelRpm > o.idle * 0.8) {
      // colada: motor e roda giram juntos
      this.rpm += (wheelRpm - this.rpm) * Math.min(1, dt * 16);
      if (this.pedal && this.box !== 'auto' && wheelRpm < 380) this.stall();
      const lim = this.rpm > o.max ? 0 : 1;
      return ((drive * lim + gov - drag) * r * 0.9) / WHEEL;
    }
    // patinando: o disco passa torque conforme a pressão; o motor gira pela própria inércia
    const cap = g * o.torque * 1.25 * this.tune;
    const pass = r === 0 ? 0 : cl(-cap, cap, (this.rpm - wheelRpm) * 9);
    this.rpm += ((drive + gov - drag * 0.5 - pass) / 3.6) * RPM * dt * 0.42;
    this.rpm = Math.min(this.rpm, o.max + 40);
    const auto = !(this.pedal && this.box !== 'auto');
    if (auto) this.rpm = Math.max(this.rpm, o.idle * 0.75);
    else if (this.rpm < 330) this.stall();
    return (pass * r * 0.9) / WHEEL;
  }
  private stall(): void {
    this.running = false;
    this.grip = 0;
    this.onStall?.();
  }
}
