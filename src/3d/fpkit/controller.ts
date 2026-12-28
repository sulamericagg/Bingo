/* ============================================================
 *  FPKIT — FpController: entrada → velocidade (aceleração/frenagem exponencial da Cozinha)
 *  → movimento com colisão plugável (grade: desliza eixo a eixo; caixas/malha: sweep).
 *  Opcional: corrida, pulo, gravidade, chão por altura (HeightGround) e empurrão entre jogadores.
 *  Sem THREE, sem DOM: só números (dá para rodar no servidor/bot).
 * ============================================================ */
import type { FpCollider, SweepResult } from './collide';
import type { HeightGround } from './ground';
import { fpTuning, type FpTuning } from './tuning';
import { newSwim, type FpWater } from './water';

export interface FpMoveInput {
  /** direcional: x = direita, y = FRENTE (−1..1, módulo ≤ 1) — FpsControls.dir() */
  x: number;
  y: number;
  sprint?: boolean;
  /** pulo (borda de subida é tratada pelo chamador ou use jump()) */
  jump?: boolean;
  /** agachar (nadando: mergulhar) */
  crouch?: boolean;
}

const SW: SweepResult = { x: 0, z: 0, hitX: false, hitZ: false };
const CUR: [number, number] = [0, 0];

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
  /** água do mundo (null = não existe): vadear, nadar, sair e resgate */
  water: FpWater | null = null;
  readonly swim = newSwim();
  /** correndo de verdade neste quadro (corrida pedida, andando e fora da água funda) */
  running = false;
  /** velocidade (m/s, positiva) do último toque no chão ou na água; o chamador lê e zera */
  landed = 0;
  /** o resgate levou o corpo de volta ao seco; o chamador lê e zera (aviso, som, som de respingo) */
  rescued = false;
  private want = 0;
  /** pedido de agachar (botão segurado ou `toggleDuck()`); no ar, na água e no voo o jogo pode ler à vontade */
  duck = false;
  /** agachado de verdade: continua agachado enquanto não cabe em pé */
  crouched = false;
  /** 0..1 suave (a câmera desce por ele) */
  crouchK = 0;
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
    const w = this.swim;
    const mag = Math.hypot(mx, my);
    this.want = mag;
    // de costas não corre; nadando, correr = braçada forte
    this.running = sprint && mag > 0.5 && my > 0.2;
    let sp = this.running ? t.speed * (w.swimming ? 1 + (t.sprintMul - 1) * 0.6 : t.sprintMul) : t.speed;
    if (this.crouched && !w.swimming) {
      this.running = false;
      sp = t.speed * t.crouchMul;
    }
    if (this.water) sp *= w.swimming ? t.swimMul : 1 - 0.5 * w.wade;
    this.curSpeed = sp;
    const tvx = (fx * my + rx * mx) * sp;
    const tvz = (fz * my + rz * mx) * sp;
    let k = this.accelOverride ?? (mx || my ? t.accel : t.decel);
    if (w.swimming) k = Math.min(k, 3.2); // a água solta e segura devagar
    if (!this.grounded && t.gravity > 0) k *= t.airControl;
    this.vx += (tvx - this.vx) * Math.min(1, dt * k);
    this.vz += (tvz - this.vz) * Math.min(1, dt * k);
  }
  /** botão de toque: um toque agacha, outro levanta */
  toggleDuck(): boolean {
    this.duck = !this.duck;
    return this.duck;
  }
  /** cabe um corpo de altura `h` em (x, z) com os pés onde estão? */
  private fits(x: number, z: number, h: number): boolean {
    const c = this.collider;
    return !c?.ceilingAt || c.ceilingAt(x, z, this.tune.radius, this.y) - this.y >= h;
  }
  /** pula se estiver no chão (precisa de tuning.jumpV > 0); agachado, levanta e pula se couber */
  jump(): boolean {
    if (this.duck || this.crouched) {
      this.duck = false;
      if (!this.swim.swimming && !this.fits(this.x, this.z, this.tune.height)) return false;
      this.crouched = false;
    }
    if (!this.grounded || !(this.tune.jumpV > 0)) return false;
    // na água: impulso curto para fora (sobe em cais e barranco)
    this.vy = this.tune.jumpV * (this.swim.swimming ? 0.8 : 1);
    this.grounded = false;
    return true;
  }
  private free(x: number, z: number): boolean {
    const c = this.collider;
    if (c?.isFree && !c.isFree(x, z, this.tune.radius)) return false;
    return this.canStep(x, z);
  }
  /** o chão deixa pisar em (x, z)? Nadando, sobe em margem até `climbOut` acima da superfície */
  private canStep(x: number, z: number): boolean {
    const g = this.ground;
    const t = this.tune;
    if (this.collider?.ceilingAt && !this.fits(x, z, this.crouched ? t.crouchHeight : t.height) && this.fits(this.x, this.z, this.crouched ? t.crouchHeight : t.height)) return false;
    if (!g) return true;
    if (this.crouched && this.grounded && !this.swim.swimming && this.y - g.heightAt(x, z) > t.ledge) return false;
    if (this.swim.swimming && this.water) {
      const top = Math.max(this.y, this.water.surfaceAt(this.x, this.z));
      return g.heightAt(x, z) <= top + this.tune.climbOut;
    }
    return g.canWalk(this.x, this.z, x, z, this.y);
  }
  /** fase 2: aplica a velocidade com colisão (+ gravidade/chão) e atualiza speedK */
  move(dt: number): void {
    const t = this.tune;
    this.crouched = this.duck || (this.crouched && !this.swim.swimming && !this.fits(this.x, this.z, t.height));
    this.crouchK += ((this.crouched && !this.swim.swimming ? 1 : 0) - this.crouchK) * Math.min(1, dt * 12);
    const px = this.x;
    const pz = this.z;
    let dx = this.vx * dt;
    let dz = this.vz * dt;
    if (this.water?.currentAt && this.swim.depth > 0.25) {
      this.water.currentAt(this.x, this.z, CUR);
      const f = Math.min(1, (this.swim.depth - 0.25) * 2) * 0.55 * dt;
      dx += CUR[0] * f;
      dz += CUR[1] * f;
    }
    const c = this.collider;
    if (c && !c.isFree && c.sweep) {
      c.sweep(this.x, this.z, this.x + dx, this.z + dz, t.radius, SW);
      if (SW.hitX) this.vx *= -t.bounce;
      if (SW.hitZ) this.vz *= -t.bounce;
      const { x, z } = SW;
      if (this.canStep(x, z)) {
        this.x = x;
        this.z = z;
      } else if (Math.abs(x - this.x) > 1e-5 && this.canStep(x, this.z)) {
        // barranco no caminho: escorrega ao longo dele em vez de travar
        this.x = x;
        this.vz = 0;
      } else if (Math.abs(z - this.z) > 1e-5 && this.canStep(this.x, z)) {
        this.z = z;
        this.vx = 0;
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
    const vy0 = this.vy;
    const air = !this.grounded;
    if (this.water && this.swimStep(dt, px, pz)) {
      if (air && this.grounded && vy0 < -1) this.landed = -vy0;
    } else if (this.ground) {
      this.ground.settle(this, dt, t.gravity, this.x, this.z);
      if (air && this.grounded && vy0 < -1) this.landed = -vy0;
    }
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
  /** água neste quadro: devolve true se ela cuidou da altura do corpo (boiando) */
  private swimStep(dt: number, px: number, pz: number): boolean {
    const t = this.tune;
    const s = this.swim;
    const h = this.ground ? this.ground.heightAt(this.x, this.z) : 0;
    const surf = this.water!.surfaceAt(this.x, this.z);
    const depth = Math.max(0, surf - h);
    s.depth = Math.max(0, Math.min(depth, surf - this.y));
    s.wade = Math.min(1, s.depth / t.swimDepth);
    // último lugar seco (ou que dá pé), para o resgate
    if (depth < 0.12 && this.grounded && Math.abs(this.y - h) < 0.4) {
      s.dryX = this.x;
      s.dryZ = this.z;
      s.dryY = h;
      s.hasDry = true;
      s.stuck = 0;
    }
    const was = s.swimming;
    // histerese: começa a nadar em swimDepth, volta a andar um palmo antes
    s.swimming = depth > t.swimDepth - (was ? 0.18 : 0) && this.y < surf - t.swimDepth * 0.5 + (was ? 0.6 : 0);
    if (depth > 0.5) {
      // empurra e não anda: conta; saindo do lugar, esquece aos poucos
      const got = Math.hypot(this.x - px, this.z - pz);
      const ask = this.want * this.curSpeed * dt;
      if (this.want > 0.3 && got < ask * 0.22 && s.dive < 0.3) s.stuck += dt;
      else if (got > ask * 0.5) s.stuck = Math.max(0, s.stuck - dt * 0.5);
      if (s.stuck > t.rescueAfter) this.rescue();
    }
    if (!(this.x === this.x && this.y === this.y && this.z === this.z)) this.rescue();
    if (!s.swimming) {
      s.dive = 0;
      s.air = Math.min(1, s.air + dt * 0.5);
      return false;
    }
    // mergulho: agachar desce até o fundo; soltar, pular ou ficar sem fôlego sobe
    if (s.dive > 0.45) {
      s.air -= dt / t.breath;
      if (s.air <= 0) this.duck = this.crouched = false;
    } else s.air = Math.min(1, s.air + dt * 0.5);
    if (this.crouched) s.dive = Math.min(s.dive + t.diveV * dt, Math.max(0, surf - t.swimDepth - h - 0.15));
    else s.dive = Math.max(0, s.dive - t.diveV * 1.3 * dt);
    s.stroke += dt * (1.6 + this.speedK * 3.4);
    const fl = Math.max(h, surf - t.swimDepth - s.dive + Math.sin(s.stroke) * 0.035);
    if (this.vy > 0) {
      // impulso para fora da água
      this.vy -= t.gravity * dt;
      this.y += this.vy * dt;
      this.grounded = false;
      return true;
    }
    if (s.dive < 0.05 && this.y > fl + 0.05 && !this.grounded) {
      this.vy -= t.gravity * dt;
      this.y += this.vy * dt;
      if (this.y > surf - t.swimDepth * 0.4) return true;
    }
    // mergulha um pouco com o embalo da queda e volta a boiar
    this.vy *= Math.max(0, 1 - dt * 6);
    this.y += this.vy * dt + (fl - this.y) * Math.min(1, dt * 5);
    if (this.y < h) this.y = h;
    if (this.vy > -0.4) this.vy = 0;
    this.grounded = true;
    return true;
  }
  /** volta ao último chão seco (preso na água, caiu do mundo). Também serve para um botão do jogo */
  rescue(): void {
    const s = this.swim;
    s.stuck = 0;
    if (!s.hasDry) return;
    this.place(s.dryX, s.dryZ, s.dryY);
    this.grounded = true;
    s.swimming = false;
    s.dive = 0;
    this.duck = this.crouched = false;
    s.depth = s.wade = 0;
    this.rescued = true;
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
    if (inp.crouch !== undefined) this.duck = inp.crouch;
    if (inp.jump) this.jump();
    this.move(dt);
  }
}
