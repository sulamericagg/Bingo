/* ============================================================
 *  FPKIT — FpController: entrada → velocidade (aceleração/frenagem exponencial da Cozinha)
 *  → movimento com colisão plugável (grade: desliza eixo a eixo; caixas/malha: sweep).
 *  Opcional: corrida, pulo, gravidade, chão por altura (HeightGround) e empurrão entre jogadores.
 *  Sem THREE, sem DOM: só números (dá para rodar no servidor/bot).
 * ============================================================ */
import type { FpCollider, SweepResult } from './collide';
import type { HeightGround } from './ground';
import { fpTuning, type FpTuning } from './tuning';

export interface FpMoveInput {
  /** direcional: x = direita, y = FRENTE (−1..1, módulo ≤ 1) — FpsControls.dir() */
  x: number;
  y: number;
  sprint?: boolean;
  /** pulo (borda de subida é tratada pelo chamador ou use jump()) */
  jump?: boolean;
}

const SW: SweepResult = { x: 0, z: 0, hitX: false, hitZ: false };

export class FpController {
  x = 0;
  z = 0;
  /** altura dos PÉS (0 em mundo plano) */
  y = 0;
  vx = 0;
  vz = 0;
  vy = 0;
  grounded = true;
  /** 0..1 — |v| / velocidade-alvo do quadro (alimenta balanço da câmera, mão, passos) */
  speedK = 0;
  /** força a resposta (1/s) neste quadro (piso escorregadio, gravidade zero...). null = accel/decel */
  accelOverride: number | null = null;
  /** velocidade-alvo usada no último steer() */
  curSpeed = 0;
  tune: FpTuning;
  constructor(
    tune: FpTuning | Readonly<FpTuning> = fpTuning(),
    public collider: FpCollider | null = null,
    public ground: HeightGround | null = null,
  ) {
    this.tune = { ...tune };
  }
  place(x: number, z: number, y = this.y): void {
    this.x = x;
    this.z = z;
    this.y = y;
    this.vx = this.vz = this.vy = 0;
  }
  stop(): void {
    this.vx = this.vz = this.vy = 0;
    this.speedK = 0;
  }
  /** fase 1: direcional + yaw → velocidade horizontal (sem mover) */
  steer(dt: number, mx: number, my: number, yaw: number, sprint = false): void {
    const t = this.tune;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const sp = sprint ? t.speed * t.sprintMul : t.speed;
    this.curSpeed = sp;
    const tvx = (fx * my + rx * mx) * sp;
    const tvz = (fz * my + rz * mx) * sp;
    let k = this.accelOverride ?? (mx || my ? t.accel : t.decel);
    if (!this.grounded && t.gravity > 0) k *= t.airControl;
    this.vx += (tvx - this.vx) * Math.min(1, dt * k);
    this.vz += (tvz - this.vz) * Math.min(1, dt * k);
  }
  /** pula se estiver no chão (precisa de tuning.jumpV > 0) */
  jump(): boolean {
    if (!this.grounded || !(this.tune.jumpV > 0)) return false;
    this.vy = this.tune.jumpV;
    this.grounded = false;
    return true;
  }
  private free(x: number, z: number): boolean {
    const c = this.collider;
    if (c?.isFree && !c.isFree(x, z, this.tune.radius)) return false;
    const g = this.ground;
    return !g || g.canWalk(this.x, this.z, x, z, this.y);
  }
  /** fase 2: aplica a velocidade com colisão (+ gravidade/chão) e atualiza speedK */
  move(dt: number): void {
    const t = this.tune;
    const dx = this.vx * dt;
    const dz = this.vz * dt;
    const c = this.collider;
    if (c && !c.isFree && c.sweep) {
      c.sweep(this.x, this.z, this.x + dx, this.z + dz, t.radius, SW);
      if (SW.hitX) this.vx *= -t.bounce;
      if (SW.hitZ) this.vz *= -t.bounce;
      if (!this.ground || this.ground.canWalk(this.x, this.z, SW.x, SW.z, this.y)) {
        this.x = SW.x;
        this.z = SW.z;
      } else this.vx = this.vz = 0;
    } else {
      // desliza eixo a eixo (moveGrid da Cozinha)
      const x0 = this.x;
      const z0 = this.z;
      const vx0 = this.vx;
      const vz0 = this.vz;
      let hit = false;
      if (this.free(this.x + dx, this.z)) this.x += dx;
      else {
        this.vx *= -t.bounce;
        hit = true;
      }
      if (this.free(this.x, this.z + dz)) this.z += dz;
      else {
        this.vz *= -t.bounce;
        hit = true;
      }
      // eixo a eixo só desliza em parede alinhada à grade: num tronco redondo (ou caixa girada) os dois
      // eixos batem e o corpo travava. Se quase não andou, desliza pela tangente do obstáculo.
      if (hit) {
        const want = dx * dx + dz * dz;
        const got = (this.x - x0) * (this.x - x0) + (this.z - z0) * (this.z - z0);
        if (want > 1e-10 && got < want * 0.3) this.slideAround(x0, z0, dx, dz, vx0, vz0, got);
      }
    }
    // vertical
    if (this.ground) this.ground.settle(this, dt, t.gravity, this.x, this.z);
    else if (t.gravity > 0 || this.y > 0) {
      if (!this.grounded || this.vy > 0) {
        this.vy -= t.gravity * dt;
        this.y += this.vy * dt;
        if (this.y <= 0) {
          this.y = 0;
          this.vy = 0;
          this.grounded = true;
        }
      }
    }
    this.speedK = Math.min(1, Math.hypot(this.vx, this.vz) / (this.curSpeed || t.speed));
  }
  /**
   * Corpo preso num obstáculo que o "eixo a eixo" não contorna (redondo ou em diagonal): amostra em volta
   * do corpo para achar o arco bloqueado (a normal é o meio dele) e anda pela tangente. Parede reta de
   * frente dá tangente zero (não escorrega de lado). Só roda nos quadros em que o corpo bateu.
   */
  private slideAround(x0: number, z0: number, dx: number, dz: number, vx0: number, vz0: number, got: number): void {
    const ax = this.x;
    const az = this.z;
    const len = Math.hypot(dx, dz);
    const e = len + 0.04;
    this.x = x0;
    this.z = z0;
    const blocked = (a: number) => !this.free(x0 + Math.cos(a) * e, z0 + Math.sin(a) * e);
    const a0 = Math.atan2(dz, dx);
    const STEP = Math.PI / 8;
    /** borda do arco bloqueado para o lado `s` (±1), refinada por bisseção; NaN = cercado */
    const edge = (s: number): number => {
      let lo = 0;
      let hi = NaN;
      for (let k = 1; k <= 8; k++) {
        if (!blocked(a0 + s * k * STEP)) {
          hi = k * STEP;
          break;
        }
        lo = k * STEP;
      }
      if (hi !== hi) return NaN;
      for (let i = 0; i < 6; i++) {
        const m = (lo + hi) / 2;
        if (blocked(a0 + s * m)) lo = m;
        else hi = m;
      }
      return (lo + hi) / 2;
    };
    let ok = false;
    if (blocked(a0)) {
      const l = edge(1);
      const r = edge(-1);
      if (l === l && r === r) {
        const am = a0 + (l - r) / 2;
        const nx = -Math.cos(am);
        const nz = -Math.sin(am);
        const dn = dx * nx + dz * nz;
        const tx = dx - dn * nx;
        const tz = dz - dn * nz;
        const tl = Math.hypot(tx, tz);
        if (dn < 0 && tl * tl > got * 1.1 + 1e-10 && tl > len * 0.002) {
          // a normal amostrada tem erro de poucos graus: se a tangente ainda raspar, abre um pouco para fora
          for (const k of [0, 0.2, 0.5]) {
            const cx = x0 + tx + nx * tl * k;
            const cz = z0 + tz + nz * tl * k;
            if (!this.free(cx, cz)) continue;
            this.x = cx;
            this.z = cz;
            const vn = vx0 * nx + vz0 * nz;
            this.vx = vn < 0 ? vx0 - vn * nx : vx0;
            this.vz = vn < 0 ? vz0 - vn * nz : vz0;
            ok = true;
            break;
          }
        }
      }
    }
    if (!ok) {
      this.x = ax;
      this.z = az;
    }
  }
  /** empurrão suave de outro corpo em (ox, oz) — chame para cada colega depois de move() */
  pushAway(ox: number, oz: number): void {
    const t = this.tune;
    const dx = this.x - ox;
    const dz = this.z - oz;
    const d = Math.hypot(dx, dz);
    if (d > 0.01 && d < t.pushRadius) {
      const push = (t.pushRadius - d) * t.pushK;
      const ax = this.x + (dx / d) * push;
      const az = this.z + (dz / d) * push;
      if (this.free(ax, this.z)) this.x = ax;
      if (this.free(this.x, az)) this.z = az;
    }
  }
  /** tudo de uma vez: direcional → velocidade → pulo → movimento */
  update(dt: number, inp: FpMoveInput, yaw: number): void {
    this.steer(dt, inp.x, inp.y, yaw, !!inp.sprint);
    if (inp.jump) this.jump();
    this.move(dt);
  }
}
