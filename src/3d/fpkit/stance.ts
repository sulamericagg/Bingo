/* ============================================================
 *  FPKIT — postura do corpo: AGACHAR e VOAR (modo criativo), por cima do FpController.
 *  O controlador não muda: o jogo pergunta aqui a altura do corpo, do olho e a velocidade, e usa
 *  `edgeOk` dentro do próprio colisor.
 *
 *    stance.update(dt, querAgachar, folga)   folga = altura livre acima dos pés (m)
 *      .height   altura do corpo para a colisão       .eyeDrop  quanto o olho desce (→ FpCamera.extraY)
 *      .mul      velocidade (× a de andar)            .crouched agachado (por vontade ou por falta de teto)
 *    stance.edgeOk(chãoAtual, chãoNovo)      agachado de propósito não sai da beirada
 *    fly.step(dt, corpo, sobe, desce)        gravidade desligada; true = pousou (voo encerrado)
 *    DoubleTap.press(ms)                     true no 2º toque dentro da janela
 *  Sem THREE, sem DOM. Os botões (toque, teclado, controle) são do jogo.
 * ============================================================ */

/** dois toques rápidos; o par é gasto (3 toques = 1 par + 1 toque novo) */
export class DoubleTap {
  private last = -1e9;
  constructor(public windowMs = 300) {}
  press(ms: number): boolean {
    const hit = ms - this.last <= this.windowMs;
    this.last = hit ? -1e9 : ms;
    return hit;
  }
}

export interface FpStanceOptions {
  /** altura do corpo em pé e agachado (m) */
  stand?: number;
  crouch?: number;
  /** altura do olho em pé e agachado com teto livre (m) */
  eye?: number;
  crouchEye?: number;
  /** velocidade agachado (× andar) */
  crouchMul?: number;
  /** maior descida (m) que o agachado aceita num passo: mais que isso é beirada */
  edgeDrop?: number;
}

export class FpStance {
  readonly o: Required<FpStanceOptions>;
  /** pediu para agachar (é o que segura na beirada) */
  want = false;
  crouched = false;
  eyeDrop = 0;
  constructor(o: FpStanceOptions = {}) {
    this.o = { stand: 1.8, crouch: 0.95, eye: 1.6, crouchEye: 1.2, crouchMul: 0.38, edgeDrop: 0.6, ...o };
  }
  get height(): number {
    return this.crouched ? this.o.crouch : this.o.stand;
  }
  get mul(): number {
    return this.crouched ? this.o.crouchMul : 1;
  }
  update(dt: number, want: boolean, clear: number): void {
    const o = this.o;
    this.want = want;
    // soltou o botão embaixo de um teto baixo: continua agachado até caber em pé
    this.crouched = want || (this.crouched && clear < o.stand);
    const eye = this.crouched ? Math.min(o.crouchEye, Math.max(o.crouch, clear) - 0.17) : o.eye;
    const to = o.eye - eye;
    this.eyeDrop += (to - this.eyeDrop) * Math.min(1, dt * (to > this.eyeDrop ? 20 : 12));
  }
  edgeOk(y: number, next: number): boolean {
    return !this.want || next >= y - this.o.edgeDrop;
  }
}

export interface FpFlyBody {
  vy: number;
  grounded: boolean;
}

export class FpFly {
  on = false;
  constructor(
    /** velocidade na horizontal (× andar) */
    public mul = 1.9,
    /** subir e descer (m/s) */
    public climb = 6.5,
  ) {}
  start(b: FpFlyBody): void {
    this.on = true;
    b.grounded = false;
    b.vy = Math.max(b.vy, 4); // um empurrãozinho: dá para ver que saiu do chão
  }
  /** antes do movimento (o chamador zera a gravidade): velocidade vertical do quadro */
  step(dt: number, b: FpFlyBody, up: boolean, down: boolean): void {
    const to = (up ? this.climb : 0) - (down ? this.climb : 0);
    b.vy += (to - b.vy) * Math.min(1, dt * 9);
    if (!to && Math.abs(b.vy) < 0.05) b.vy = 0;
    b.grounded = false;
  }
  /** depois do movimento: encostou no chão descendo = pousou; raspar no morro indo para a frente não pousa */
  settle(b: FpFlyBody, down: boolean): boolean {
    if (!b.grounded) return false;
    if (down) this.on = false;
    else b.grounded = false;
    return down;
  }
}
