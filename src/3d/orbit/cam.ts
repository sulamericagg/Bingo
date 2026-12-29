/* ============================================================
 *  CÂMERA COMUM — 3ª pessoa que gira 360° em volta de alguém ou de um veículo.
 *
 *    const cam = new OrbitCam('carreta', world);          // presets: pe, carro, carreta
 *    const touch = new OrbitTouch(root, cam);             // um dedo gira, dois aproximam (touch.ts)
 *    // a cada quadro, depois de posicionar o personagem/veículo:
 *    touch.update(dt);
 *    cam.update(dt, camera, sujeito);
 *
 *  Como ela não entra em nada: a câmera é uma bola (maior que o plano próximo). Todo quadro o braço sai do
 *  sujeito na direção final e para onde a bola encosta; as molas só escolhem ATÉ onde ir, nunca passam desse limite.
 *  Ela começa a encolher ANTES de encostar, conforme o obstáculo chega perto do braço: por isso não pula.
 *  Rumo: 0 olha para +z (sin, cos), igual aos veículos. No fpkit (0 olha para −z) use `cam.fpYaw`.
 *  Sem DOM e sem alocação por quadro.
 * ============================================================ */
import type * as THREE from 'three';
import type { CamWorld } from './solids';
import { clamp, Spring, ss, Wobble, wrap } from './spring';
import { veilU } from './veil';

export interface OrbitTune {
  /** distância de descanso até a lataria (veículo) ou até a pessoa (m) */
  dist: number;
  /** altura de descanso do olhar (rad, + = câmera de cima) e limites do dedo */
  pitch: number;
  pitchMin: number;
  pitchMax: number;
  zoomMin: number;
  zoomMax: number;
  /** raio mínimo da bola da câmera (cresce sozinho com o plano próximo e a largura da tela) */
  radius: number;
  /** quanto o sujeito fica abaixo do meio da tela (rad) */
  tilt: number;
  /** pressa com que acompanha o rumo do veículo (1/s) */
  follow: number;
  /** segundos sem toque até voltar para trás (andando) */
  wait: number;
  /** obstáculo atrás: sobe para ver por cima até sobrar esta fração da distância (0 = só chega perto) */
  lift: number;
  /** peso da aceleração, da curva e da lombada (0 = nenhum) */
  feel: number;
}
export const ORBIT = {
  /** a pé */
  pe: { dist: 5, pitch: 0.3, pitchMin: -0.55, pitchMax: 1.2, zoomMin: 0.45, zoomMax: 1.9, radius: 0.24, tilt: 0.09, follow: 0, wait: 0, lift: 0.3, feel: 0 },
  /** carro, barco, máquina */
  carro: { dist: 6.2, pitch: 0.3, pitchMin: -0.06, pitchMax: 1.25, zoomMin: 0.6, zoomMax: 2.4, radius: 0.35, tilt: 0.1, follow: 5, wait: 2.4, lift: 0.8, feel: 1 },
  /** caminhão com carreta */
  carreta: { dist: 11, pitch: 0.36, pitchMin: -0.05, pitchMax: 1.25, zoomMin: 0.6, zoomMax: 2.4, radius: 0.4, tilt: 0.1, follow: 4, wait: 2.6, lift: 0.8, feel: 1 },
} satisfies Record<string, OrbitTune>;
export type OrbitKind = keyof typeof ORBIT;

/** quem a câmera segue */
export interface OrbitSubject {
  /** a pé: peito/cabeça. Veículo sem `spine`: meio do veículo, na altura do para-brisa */
  x: number;
  y: number;
  z: number;
  /** rumo do veículo; ausente = a pé (a câmera só gira com o dedo) */
  yaw?: number;
  /** velocidade com sinal (m/s): de ré, a câmera alinha com a traseira */
  v?: number;
  /** aceleração para a frente e para a esquerda (m/s²) */
  ax?: number;
  ay?: number;
  /** comprimento todo, da frente para trás: x,y,z de cada ponta e articulação */
  spine?: ArrayLike<number>;
}

const STEPS = 60;
/** o braço nunca muda mais depressa que isto (m/s): 0,45 m num quadro de 1/60 */
const RATE = 27;
/** até onde olha adiante no giro (s) e em quantas sondas */
const AHEAD = [0.05, 0.1, 0.16, 0.24, 0.34, 0.46, 0.6];

export class OrbitCam {
  readonly tune: OrbitTune;
  /** reduzir movimento (a chave do jogador; OrbitTouch mantém em dia) */
  calm = false;
  /** vista perto/longe do jogo: multiplica a distância, chega com suavidade */
  scale = 1;
  /** desvio do enquadramento (rad): + = sujeito mais para a direita. Para o HUD não tapar */
  frameX = 0;
  /** 0..1 quanto do próprio personagem aparece (câmera colada nele: esmaeça) */
  seen = 1;
  /** rumo e altura para onde ela olha neste quadro */
  yaw = 0;
  pitch: number;
  /** distância real até o ponto olhado e a que ela queria */
  len = 0;
  want = 0;
  /** ponto olhado */
  px = 0;
  py = 0;
  pz = 0;
  /** dedo na tela: a volta sozinha espera */
  touching = false;
  /** medição: quadros em que precisou saltar para não entrar em nada */
  jumps = 0;

  private off = new Spring();
  private base = new Spring();
  private pit = new Spring();
  private lift = new Spring();
  private frac = new Spring();
  private zs = new Spring();
  private sc = new Spring();
  private sy = new Spring();
  private dd = new Spring();
  private mix = new Spring();
  private acc = new Spring();
  private rol = new Spring();
  private wob = new Wobble();
  private wobX = new Wobble(19, 0.28);
  private zoomK = 0;
  private idle = 0;
  private hold = 0;
  private back = false;
  /** segundos entre soltar o dedo e este quadro (OrbitTouch preenche) */
  up = 0;
  /** giro que ainda não coube (rad): perto de parede a câmera segura o giro em vez de pular */
  lagY = 0;
  lagP = 0;
  private stuck = 0;
  /** folga com que o braço passa rente (negativa enquanto segura o giro: roçar a quina não corta o braço de uma vez) */
  private tol = 0.004;
  private held = false;
  private lp = 0;
  private homeYaw = 0;
  private homePitch: number;
  private vehicle = false;
  private rev = 0;
  private fresh = true;
  private lx = 0;
  private ly = 0;
  private lz = 0;
  private vy = 0;
  // resultado do braço (cast)
  private r = 0.3;
  private dx = 0;
  private dy = 0;
  private dz = 0;
  private hard = 0;
  private soft = 0;
  private body = 0;
  /** olhar adiante: giro (rad/s) e deslocamento (m/s) do quadro, filtrados, e o desvio da sonda atual */
  private spin = new Spring();
  private tip = new Spring();
  private mx = new Spring();
  private my = new Spring();
  private mz = new Spring();
  private lastYaw = 0;
  private ox = 0;
  private oy = 0;
  private oz = 0;
  private ax = 0;
  private ay = 0;
  private az = 0;

  constructor(
    kind: OrbitKind | OrbitTune,
    readonly world: CamWorld,
    over?: Partial<OrbitTune>,
  ) {
    this.tune = { ...(typeof kind === 'string' ? ORBIT[kind] : kind), ...over };
    this.pitch = this.homePitch = this.tune.pitch;
    this.pit.set(this.pitch);
    this.sc.set(1);
    this.frac.set(1);
  }

  /** próximo quadro corta direto para o lugar (troca de vista, teletransporte) */
  snap(): void {
    this.fresh = true;
  }
  /** volta para trás já (botão) */
  recenter(): void {
    this.idle = 1e3;
    this.back = false;
  }
  /** veículo: para onde ela volta sozinha (0 = atrás). Mudou = vai para lá, macia (engate, manobra, descarga) */
  home(yaw = 0, pitch = this.tune.pitch): void {
    if (yaw === this.homeYaw && pitch === this.homePitch) return;
    this.homeYaw = yaw;
    this.homePitch = pitch;
    this.recenter();
  }
  /** a pé: aponta a câmera */
  aim(yaw: number, pitch = this.tune.pitch): void {
    this.off.set(this.vehicle ? wrap(yaw - this.base.x) : yaw);
    this.pit.set(pitch);
  }
  /** rumo no costume do fpkit (0 = −z) */
  get fpYaw(): number {
    return this.yaw + Math.PI;
  }
  /** giro do dedo em rad: + = direita, + = baixo (LookDrag.consume) */
  orbit(dx: number, dy: number, glide = false): void {
    if (dx === 0 && dy === 0) return;
    // o deslize depois de soltar não conta como toque: a espera corre desde a hora em que soltou
    if (!glide) this.idle = 0;
    else if (this.back) return;
    this.back = false;
    this.off.set(this.off.x - dx);
    let p = this.pit.x + dy;
    // ela subiu sozinha por causa de um muro e o dedo pede para subir: o dedo assume dali, sem zona morta
    if (dy > 0 && this.lift.x > 0.01) {
      const q = Math.min(this.lift.x, dy * 2);
      p += q;
      this.lift.shift(-q);
    }
    this.pit.set(clamp(p, this.tune.pitchMin, this.tune.pitchMax));
  }
  /** dois dedos ou roda do mouse: k > 1 afasta */
  zoom(k: number): void {
    const t = this.tune;
    this.zoomK = clamp(this.zoomK + Math.log(k), Math.log(t.zoomMin), Math.log(t.zoomMax));
    this.idle = 0;
  }
  /** batida, estalo: 0..1 */
  jolt(k: number): void {
    if (this.calm) return;
    this.wob.hit(-k * 0.7);
    this.wobX.hit(k * 0.55 * (this.wobX.x > 0 ? -1 : 1));
  }

  /* ------------------------------ braço ------------------------------ */
  private aimArm(yaw: number, pitch: number): void {
    const c = Math.cos(pitch);
    this.dx = -Math.sin(yaw) * c;
    this.dy = Math.sin(pitch);
    this.dz = -Math.cos(yaw) * c;
  }
  /** leva a bola pelo braço até D: `hard` = onde encosta; `soft` = até onde convém ir (encolhe conforme algo se aproxima) */
  private cast(D: number): void {
    const w = this.world;
    const { dx, dy, dz, r } = this;
    const px = this.px + this.ax;
    const py = this.py + this.ay;
    const pz = this.pz + this.az;
    // por fora do próprio veículo
    let out = 0;
    const own = w.own;
    for (let i = 0; i < own.length; i++) {
      const o = own[i];
      const x = this.px - o.x;
      const y = this.py - o.y;
      const z = this.pz - o.z;
      const lz = x * o.sy + z * o.cy;
      const vz = dx * o.sy + dz * o.cy;
      let t0 = -1e9;
      let t1 = 1e9;
      for (let k = 0; k < 3; k++) {
        const p = k === 0 ? x * o.cy - z * o.sy : k === 1 ? y * o.cp + lz * o.sp : lz * o.cp - y * o.sp;
        const v = k === 0 ? dx * o.cy - dz * o.sy : k === 1 ? dy * o.cp + vz * o.sp : vz * o.cp - dy * o.sp;
        const h = (k === 0 ? o.hx : k === 1 ? o.hy : o.hz) + r;
        if (Math.abs(v) < 1e-6) {
          if (Math.abs(p) > h) t1 = -1e9;
          continue;
        }
        const u = (-p - h) / v;
        const n = (-p + h) / v;
        t0 = Math.max(t0, Math.min(u, n));
        t1 = Math.min(t1, Math.max(u, n));
      }
      if (t1 > 0 && t1 > t0 && t1 > out) out = t1;
    }
    this.body = out;
    // nunca mais curto que a própria lataria
    const E = Math.max(D, out + 0.3);
    const min = E / STEPS;
    const tol = this.tol;
    let s = 0;
    let soft = E;
    let hard = E;
    const m = w.q;
    let last = w.dist(px, py, pz, r) - r;
    let a = Math.max(min, last * 0.7);
    for (let i = 0; i < STEPS + 8; i++) {
      const e = a < E ? a : E;
      m[0] = px + dx * e;
      m[1] = py + dy * e;
      m[2] = pz + dz * e;
      w.measure();
      const c = m[4] - r;
      if (c < tol && c < last) {
        // encostou entre s e e: acha o ponto
        let lo = s;
        let hi = e;
        for (let k = 0; k < 7; k++) {
          const h = (lo + hi) / 2;
          if (w.dist(px + dx * h, py + dy * h, pz + dz * h, r) - r < tol) hi = h;
          else lo = h;
        }
        hard = lo;
        break;
      }
      const q = Math.min(1.3, e * 0.17);
      if (c < q && e < E) soft = Math.min(soft, e + (E - e) * ss(c / q));
      if (e >= E) break;
      s = e;
      last = c;
      // perto de algo, passo miúdo: o ponto mais apertado não escapa
      a = e + Math.max(min, c < q * 2 ? c * 0.45 : c * 0.8);
    }
    this.hard = hard;
    this.soft = Math.min(soft, hard);
  }
  /** aponta a sonda para onde o braço estará daqui a T segundos (0 = agora) */
  private probe(T: number, pitch: number, side = 0): void {
    this.ax = this.mx.x * T;
    this.ay = this.my.x * T;
    this.az = this.mz.x * T;
    this.aimArm(this.yaw + side + clamp(this.spin.x * T, -1.7, 1.7), pitch);
  }
  /** menor altura extra que deixa ver o conjunto daqui a T segundos */
  private rise(T: number, side: number, pit: number, D: number): number {
    this.probe(T, pit, side);
    this.cast(D);
    if (this.clear(D)) return 0;
    const top = 1.45 - pit;
    let lo = 0;
    let hi = -1;
    let best = 0;
    let bs = this.soft - this.body;
    for (let q = 0.14; q < top + 0.13; q += 0.14) {
      const u = Math.min(q, top);
      this.probe(T, pit + u, side);
      this.cast(D);
      if (this.clear(D)) {
        hi = u;
        break;
      }
      if (this.soft - this.body > bs + 0.05) {
        bs = this.soft - this.body;
        best = u;
      }
      lo = u;
    }
    if (hi < 0) return best;
    for (let k = 0; k < 4; k++) {
      const m = (lo + hi) / 2;
      this.probe(T, pit + m, side);
      this.cast(D);
      if (this.clear(D)) hi = m;
      else lo = m;
    }
    return hi;
  }
  /** tira o ponto olhado de perto da parede (personagem encostado nela) */
  private settle(): void {
    const w = this.world;
    const g = 0.05;
    for (let i = 0; i < 4; i++) {
      const d = w.dist(this.px, this.py, this.pz, this.r);
      if (d >= this.r) return;
      const x = w.dist(this.px + g, this.py, this.pz, this.r) - w.dist(this.px - g, this.py, this.pz, this.r);
      const y = w.dist(this.px, this.py + g, this.pz, this.r) - w.dist(this.px, this.py - g, this.pz, this.r);
      const z = w.dist(this.px, this.py, this.pz + g, this.r) - w.dist(this.px, this.py, this.pz - g, this.r);
      const l = Math.hypot(x, y, z);
      if (l < 1e-6) return;
      const k = (this.r - d + 0.01) / l;
      this.px += x * k;
      this.py += y * k;
      this.pz += z * k;
    }
  }

  /* ------------------------------ quadro ------------------------------ */
  update(dt: number, cam: THREE.PerspectiveCamera, s: OrbitSubject): void {
    const t = this.tune;
    const w = this.world;
    dt = clamp(dt, 0, 0.1);
    // a bola cobre os cantos do plano próximo
    const th = Math.tan((cam.fov * Math.PI) / 360) / (cam.zoom || 1);
    const r = (this.r = Math.max(t.radius, cam.near * Math.sqrt(1 + th * th * (1 + cam.aspect * cam.aspect)) * 1.04 + 0.03));
    const veh = s.yaw !== undefined;
    const head = s.yaw ?? 0;
    const v = s.v ?? 0;
    const sp = s.spine;
    const n = sp ? Math.floor(sp.length / 3) : 0;
    let cut = this.fresh;
    if (!cut && Math.hypot(s.x - this.lx, s.y - this.ly, s.z - this.lz) > 6 + Math.abs(v) * dt * 3) cut = true;
    // comprimento e rumo do conjunto
    let len = 0;
    let line = head;
    if (sp && n > 1) {
      for (let i = 1; i < n; i++) len += Math.hypot(sp[i * 3] - sp[i * 3 - 3], sp[i * 3 + 2] - sp[i * 3 - 1]);
      line = Math.atan2(sp[0] - sp[n * 3 - 3], sp[2] - sp[n * 3 - 1]);
    }
    if (veh !== this.vehicle) {
      // subiu ou desceu: a câmera continua olhando para o mesmo lado
      const y = this.yaw;
      this.vehicle = veh;
      this.base.set(veh ? head : 0);
      this.off.set(veh ? wrap(y - head) : y);
      this.back = false;
      this.idle = 0;
    }
    /* rumo: acompanha o veículo; de ré, a traseira manda (só depois de engatar de vez) */
    if (veh) {
      this.rev = v < -0.35 ? Math.min(1, this.rev + dt * 2.5) : v > 0.35 ? 0 : this.rev;
      const m = this.mix.to(this.rev >= 1 ? 1 : 0.5, cut ? 1e3 : 2.5, dt);
      const goal = head + wrap(line - head) * m;
      if (cut) this.base.set(goal);
      else this.base.to(this.base.x + wrap(goal - this.base.x), t.follow, dt);
    }
    if (cut) {
      this.off.set(veh ? this.homeYaw : this.off.x);
      if (veh) this.pit.set(this.homePitch);
      this.back = false;
      this.idle = 0;
      this.lift.set(0);
      this.sc.set(this.scale);
      this.zs.set(this.zoomK);
      this.frac.set(1);
      this.acc.set(0);
      this.rol.set(0);
      this.wob.clear();
      this.wobX.clear();
      this.hold = 0;
    }
    /* sem toque: volta para trás com peso (parado, demora mais) */
    if (veh && !this.touching) {
      // soltou neste quadro: conta só o que passou desde a hora em que o dedo saiu, não o quadro inteiro
      const t1 = this.held ? Math.min(dt, this.up) : dt;
      this.idle += t1 * (Math.abs(v) > 0.8 ? 1 : 0.3);
      if (this.idle > t.wait) {
        let h = dt;
        if (!this.back) {
          this.back = true;
          // só o pedaço do quadro depois da espera: igual a 30 e a 60
          h = Math.min(dt, (this.idle - t.wait) / (Math.abs(v) > 0.8 ? 1 : 0.3));
          this.off.start(this.homeYaw + wrap(this.off.x - this.homeYaw), this.homeYaw);
          this.pit.start(this.pit.x, this.homePitch);
        }
        this.off.to(this.homeYaw, 1.9, h);
        this.pit.to(this.homePitch, 1.9, h);
      }
    } else if (this.touching) this.idle = 0;
    this.held = this.touching;
    const from = this.yaw;
    const goalY = this.base.x + this.off.x;
    this.yaw = wrap(goalY);
    const pit = this.pit.x;

    /* sente aceleração, curva e lombada */
    const feel = this.calm || !veh ? 0 : t.feel;
    const vy = dt > 1e-4 && !cut ? (s.y - this.ly) / dt : 0;
    if (feel && !cut) this.wob.hit(clamp((vy - this.vy) * 0.05, -0.12, 0.12) * feel);
    this.vy = vy;
    const acc = this.acc.to(clamp((s.ax ?? 0) * 0.16, -0.8, 1) * feel, 3.2, dt);
    const roll = this.rol.to(clamp((s.ay ?? 0) * 0.0035, -0.022, 0.022) * feel, 3.6, dt);
    this.lx = s.x;
    this.ly = s.y;
    this.lz = s.z;

    /* ponto olhado: atrás, a cabine; de lado, o meio; de frente, o nariz */
    const c = Math.cos(this.yaw - line);
    const bk = c > 0 ? c * c : 0;
    const fr = c < 0 ? c * c : 0;
    const sd = 1 - c * c;
    let x = s.x;
    let y = s.y;
    let z = s.z;
    let at = 0;
    if (sp && n > 1) {
      at = len * (0.1 * bk + 0.5 * sd + 0.06 * fr);
      let q = at;
      for (let i = 1; i < n; i++) {
        const a = i * 3 - 3;
        const l = Math.hypot(sp[a + 3] - sp[a], sp[a + 5] - sp[a + 2]);
        const k = l > 1e-6 ? Math.min(1, q / l) : 1;
        x = sp[a] + (sp[a + 3] - sp[a]) * k;
        y = sp[a + 1] + (sp[a + 4] - sp[a + 1]) * k;
        z = sp[a + 2] + (sp[a + 5] - sp[a + 2]) * k;
        q -= l;
        if (q <= 0) break;
      }
    }
    if (cut) this.sy.set(y);
    else this.sy.to(y, this.calm ? 6 : 10, dt);
    this.px = x;
    this.py = clamp(this.sy.x, y - 0.6, y + 0.6);
    this.pz = z;

    /* distância pedida: a lataria inteira cabe na tela em qualquer ângulo */
    const z0 = Math.exp(this.zs.to(this.zoomK, 26, dt)) * this.sc.to(this.scale, 3.5, dt);
    // de lado o conjunto já ocupa a tela: aproximar pesa menos ali (e o braço muda pouco de um ângulo para o outro)
    const z1 = len > 0 ? Math.pow(z0, 0.6) : z0;
    const tall = cam.aspect < 1 ? 1.2 : 1;
    const fit = len > 0 ? Math.min(t.dist + len * 0.7, (len * 0.72) / (th * cam.aspect) + 1.5) : 0;
    let D = t.dist * tall * (1 - sd) * z0 + Math.max(t.dist * tall, fit) * sd * z1 + (len - at) * bk + at * fr;
    // o conjunto comprido pede distâncias bem diferentes de lado e de trás: muda com peso
    if (cut) this.dd.set(D);
    else if (len > 0) D = this.dd.to(D, 5, dt);
    D += acc * (D / 14);
    this.want = D;

    /* o que vem aí */
    if (cut || dt <= 0) {
      this.spin.set(0);
      this.mx.set(0);
      this.my.set(0);
      this.mz.set(0);
    } else {
      this.spin.to(wrap(this.yaw - this.lastYaw) / dt, 30, dt);
      this.mx.to((this.px - this.ox) / dt, 20, dt);
      this.my.to((this.py - this.oy) / dt, 20, dt);
      this.mz.to((this.pz - this.oz) / dt, 20, dt);
    }
    this.lastYaw = this.yaw;
    this.ox = this.px;
    this.oy = this.py;
    this.oz = this.pz;

    w.gather(this.px, this.pz, D + r + 3 + Math.hypot(this.mx.x, this.mz.x) * 0.28);
    this.settle();

    /* sobe para ver por cima do muro e do barranco, e já conta com o que vem aí */
    const up = t.lift ? Math.max(this.rise(0, 0, pit, D), this.rise(0.12, 0.13, pit, D), this.rise(0.12, -0.13, pit, D), this.rise(0.42, 0, pit, D), this.rise(0.8, 0, pit, D)) : 0;
    if (cut) this.lift.set(up);
    else this.lift.to(up, up > this.lift.x ? 16 : 2.4, dt);
    let p = clamp(pit + this.lift.x, -1.4, 1.48);
    if (cut || dt <= 0) this.tip.set(0);
    else this.tip.to((p - this.lp) / dt, 30, dt);
    const top = RATE * dt;
    let reach = 9e9;
    let skin = 0;
    // o arco para onde ela gira: já começa a encurtar a tempo de chegar lá no comprimento certo
    for (let k = AHEAD.length - 1; k >= 0; k--) {
      const T = AHEAD[k];
      this.probe(T, p + clamp(this.tip.x * T, -0.3, 0.3));
      this.cast(D);
      reach = Math.min(reach, this.soft + RATE * 0.62 * Math.max(0, T - 0.06));
      skin = Math.max(skin, this.body - RATE * 0.62 * Math.max(0, T - 0.06));
    }
    this.probe(0, p);
    this.cast(D);
    // apertado entre o próprio veículo e a parede: não há lugar nesse ângulo, sobe já
    if (this.body > this.hard) p = this.squeeze(p, D);
    if (this.lift.x !== p - pit && p > pit + this.lift.x) this.lift.set(p - pit);

    /* comprimento do braço: chega rápido, volta devagar, nunca passa do limite */
    const out = Math.min(Math.max(skin, this.body) + 0.1, this.hard);
    const goal = clamp(Math.max(Math.min(reach, this.soft), out) / D, 0, 2.5);
    if (cut) this.frac.set(goal);
    else if (goal < this.frac.x - 1e-4) {
      this.hold = this.frac.x - goal > 0.02 ? 0.16 : this.hold;
      this.frac.to(goal, 24, dt);
    } else if (out > this.frac.x * D) this.frac.to(Math.min(goal, out / D), 24, dt);
    else if (this.hold > 0) {
      this.hold -= dt;
      this.frac.to(Math.min(goal, this.frac.x), 24, dt);
    } else this.frac.to(goal, 3.4, dt);
    let L = clamp(this.frac.x * D, Math.min(this.body, this.hard), this.hard);
    L = this.nudge(L);

    /* não coube no quadro: segura o giro (peso contra a parede) enquanto o braço muda no passo máximo */
    if (cut || dt <= 0) this.lagY = this.lagP = this.stuck = 0;
    else {
      const P = this.len;
      const fromP = this.lp;
      const dy = wrap(this.yaw - from);
      const jump = this.shift(P, fromP, L, p);
      if (jump > top) {
        const ty = this.yaw;
        const tp = p;
        const toward = P + clamp(L - P, -top, top);
        let best = -1;
        // comprimento que o próximo pedacinho de giro pede
        let need = L;
        this.tol = -0.2 * r;
        for (let q = 0; q < 11; q++) {
          // 8 pedaços de giro; depois só a altura; depois só o braço; por fim, parada
          const f = q < 8 ? 1 - q / 8 : 0;
          const y1 = from + dy * f;
          const p1 = fromP + clamp(tp - fromP, -(top * 0.8) / Math.max(1, P), (top * 0.8) / Math.max(1, P)) * (q < 9 ? 1 : 0);
          this.aimArm(y1, p1);
          this.cast(Math.max(D, P));
          let l = clamp(f > 0 ? toward : q > 9 ? P : P + clamp(need - P, -top, top), Math.min(this.body, this.hard), this.hard);
          if (this.shift(P, fromP, l, p1) > top * 1.02) {
            // no mesmo lugar sempre cabe: ainda assim anda para o comprimento que o próximo passo pede
            if (f > 0) {
              need = l;
              continue;
            }
            if (q < 10) continue;
            l = clamp(P, Math.min(this.body, this.hard), this.hard);
          }
          if (!this.fits(l)) continue;
          best = f;
          this.yaw = wrap(y1);
          p = p1;
          L = l;
          break;
        }
        this.tol = 0.004;
        this.stuck += best > 0.01 || Math.abs(L - P) > top * 0.3 ? 0 : dt;
        if (best < 0 || this.stuck > 0.6) {
          // sem saída a tempo (teletransporte de parede, porta que fechou): melhor pular do que entrar
          this.yaw = ty;
          p = tp;
          this.aimArm(ty, p);
          this.cast(D);
          if (this.body > this.hard) p = this.squeeze(p, D);
          L = this.nudge(clamp(this.frac.x * D, Math.min(this.body, this.hard), this.hard));
          this.jumps++;
          this.stuck = 0;
        }
      } else this.stuck = 0;
      this.lagY = wrap(goalY - this.yaw);
    }
    this.pitch = this.lp = p;
    if (Math.abs(L - this.frac.x * D) > 1e-5) {
      const q = L / D;
      this.frac.start(q, q);
    }
    this.len = L;
    this.seen = ss((L - 0.5) / 0.7);
    this.fresh = false;

    cam.position.set(this.px + this.dx * L, this.py + this.dy * L, this.pz + this.dz * L);
    cam.rotation.order = 'YXZ';
    cam.rotation.set(-p + t.tilt * Math.cos(p) - acc * 0.012 + this.wob.step(dt), this.yaw + Math.PI + this.frameX + this.wobX.step(dt) * 0.5, roll);
    cam.updateMatrixWorld();
    // véu: o vão até o alvo, no espaço da câmera
    const u = veilU.value;
    const e = cam.matrixWorldInverse.elements;
    u.x = e[0] * this.px + e[4] * this.py + e[8] * this.pz + e[12];
    u.y = e[1] * this.px + e[5] * this.py + e[9] * this.pz + e[13];
    u.z = e[2] * this.px + e[6] * this.py + e[10] * this.pz + e[14];
    u.w = veh ? 2.6 : 0.8;
  }
  /** quanto a ponta do braço anda além do giro pedido (braço + altura) */
  private shift(l0: number, p0: number, l1: number, p1: number): number {
    const a = l1 * Math.cos(p1) - l0 * Math.cos(p0);
    const b = l1 * Math.sin(p1) - l0 * Math.sin(p0);
    return Math.sqrt(a * a + b * b);
  }
  /** sobe até haver lugar entre o próprio veículo e a parede (deixa o braço apontado e medido) */
  private squeeze(p: number, D: number): number {
    for (let q = p + 0.04; q <= 1.5; q += 0.04) {
      this.aimArm(this.yaw, q);
      this.cast(D);
      p = q;
      if (this.body <= this.hard) break;
    }
    return p;
  }
  /** garantia: barranco em pé, quina */
  private nudge(L: number): number {
    if (this.fits(L)) return L;
    for (let q = L - 0.08; q > 0; q -= 0.08) if (this.fits(q)) return q;
    for (let q = L + 0.08; q < this.hard; q += 0.08) if (this.fits(q)) return q;
    return L;
  }
  /** há lugar folgado neste ângulo? */
  private clear(D: number): boolean {
    return this.soft >= Math.max(this.body + 0.35, Math.min(D * this.tune.lift, this.body + this.tune.dist * 0.9));
  }
  private fits(L: number): boolean {
    const { px, py, pz, dx, dy, dz } = this;
    return L >= Math.min(this.body, this.hard) - 1e-6 && this.world.free(px + dx * L, py + dy * L, pz + dz * L, this.r * 0.985, false);
  }
}
