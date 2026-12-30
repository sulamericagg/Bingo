/* ============================================================
 *  VEÍCULO COMUM — CAVALO MECÂNICO + CARRETAS ARTICULADAS (física leve, sem alocação).
 *  Cavalo: modelo de bicicleta (entre-eixos, esterço que diminui com a velocidade,
 *  subesterço), força do motor por potência, freio, freio-motor, rampa, rolamento e ar.
 *  Carretas: cada uma presa no pino-rei (5ª roda do da frente): o eixo de trás não
 *  escorrega de lado → θ̇ = (V_pino · n) / L. Isso dá o "corte de curva" (off-tracking)
 *  de verdade. Engavetamento: frear forte descendo pesado empurra a articulação.
 * ============================================================ */
import type { Driveline } from './driveline';

/** estrada por onde o conjunto anda (s = distância, lat = lado; sample → [x, y, z, rumo, curvatura]) */
export interface RigRoad {
  /** meia-largura do asfalto */
  readonly half: number;
  project(x: number, z: number, guess: number, out: { s: number; lat: number }): void;
  sample(s: number, out: Float32Array | number[]): void;
  grade(s: number): number;
  ground(s: number, lat: number, y0: number): number;
  /** barreira do lado: |lat| máximo ali (0 = sem barreira) */
  wall?(s: number, lat: number): number;
  /** faixa que o assistente segue: lado desejado em s para quem vai no sentido dir (sem isto, a da direita) */
  lane?(s: number, lat: number, dir: 1 | -1): number;
  /** piso firme fora da pista (pátio, posto): não segura nem estraga o caminhão */
  pad?(s: number, lat: number): boolean;
}
/** o que segura o caminhão: devolve normal para fora e profundidade */
export interface RigSolids {
  hit(x: number, z: number, r: number, guess: number, out: { nx: number; nz: number; d: number }): boolean;
}
/** batida: força (m/s contra o obstáculo), corpo (−1 cavalo, 0… carretas) e onde pegou, no referencial dele */
export interface Bump {
  v: number;
  body: number;
  x: number;
  z: number;
}

const G = 9.81;
export interface Unit {
  /** eixo traseiro (cavalo) / eixo da carreta */
  x: number;
  z: number;
  y: number;
  yaw: number;
  pitch: number;
  /** comprimento pino-rei → eixo (carretas) */
  len: number;
  spin: number;
  /** inclinação do chão para os lados (+ = esquerda mais alta) */
  roll: number;
}
export interface RigInput {
  steer: number;
  gas: number;
  brake: number;
  /** modo simples: assistente de faixa + câmbio/freio ABS */
  simple: boolean;
  /** velocidade do piloto automático (m/s, 0 = desligado) */
  cruise: number;
  /** alavanca na mão de quem dirige: 1 frente, 0 neutro, −1 ré (sem isto, a ré entra sozinha ao segurar o freio) */
  sel?: -1 | 0 | 1;
}

/** esterço da roda da frente com o volante no batente (rad) */
export const LOCK = 0.68;
/** giro do volante do centro ao batente (rad): 3 voltas de ponta a ponta */
export const WHEEL_TURN = Math.PI * 3;
const WB = 4.3; // entre-eixos do cavalo
const FW = 0.35; // 5ª roda à frente do eixo traseiro
/** meia-largura do cavalo */
const HALF_W = 1.28;
export const LANE = -1.9; // faixa da direita (lat + = esquerda)

export class Rig {
  readonly tr: Unit = { x: 0, z: 0, y: 0, yaw: 0, pitch: 0, len: WB, spin: 0, roll: 0 };
  /** caminhão livre: só obedece ao volante, sobe e desce com o chão de verdade e bate no que é sólido */
  free = false;
  /** caminhão com carroceria: a carga vai em cima dele; a "carreta" é só um ponto no eixo de trás. Valor = peso da carroceria (t) */
  whole = 0;
  solids: RigSolids | null = null;
  onBump: ((b: Bump) => void) | null = null;
  readonly tl: Unit[] = [];
  coupled = false;
  v = 0;
  gear = 1;
  steer = 0;
  /** ângulo da roda da frente (rad, + = esquerda) */
  delta = 0;
  s = 0;
  lat = 0;
  loadT = 0;
  dmg = 0;
  /** 0..1 risco de engavetar (HUD) */
  risk = 0;
  jack = false;
  offroad = 0;
  rpm = 0;
  /** motor e câmbio de verdade (sem isto, força simples por potência) */
  engine: Driveline | null = null;
  clutch = 0;
  /** freio do conjunto vazio (m/s²) e aderência do pneu (1 = seco, novo) */
  bite = 6.4;
  gripK = 1;
  /** boiando na água (aquaplana.ts), 0..1: frente = volante leve, tração = freio e força, carreta = quer passar o cavalo */
  boia = { frente: 0, tracao: 0, carreta: 0 };
  /** pé no acelerador neste passo (0..1), já com o piloto automático */
  pe = 0;
  /** roda de tração patinando: quanto ela gira a mais (m/s) e o ângulo já somado */
  patina = 0;
  giro = 0;
  /** rajada de lado: rad/s que ela gira a carreta */
  rajada = 0;
  /** roda empenada: puxa para um lado (−1 direita … 1 esquerda) e segura o caminhão (0..1) */
  pull = 0;
  drag = 0;
  /** aceleração do último passo: para a frente e para a esquerda (m/s²) */
  ax = 0;
  ay = 0;
  /** potência (W): cada caminhão tem a sua */
  power = 330000;
  /** 1 = no sentido da estrada, −1 = voltando */
  dir: 1 | -1 = 1;
  /** velocidade máxima (m/s) */
  vmax = 40;
  private revT = 0;
  private proj = { s: 0, lat: 0 };
  private tmp = [0, 0, 0, 0, 0];
  /** chamado ao bater/sacudir (intensidade) */
  onHit: ((k: number) => void) | null = null;

  constructor(
    private road: RigRoad,
    n: number,
    len: number,
  ) {
    for (let i = 0; i < n; i++) this.tl.push({ x: 0, z: 0, y: 0, yaw: 0, pitch: 0, len, spin: 0, roll: 0 });
  }

  get massT(): number {
    if (this.whole) return 9 + this.whole + this.loadT;
    return 9 + this.tl.length * 6.5 * (this.coupled ? 1 : 0) + (this.coupled ? this.loadT : 0);
  }

  /** põe o cavalo em s (lat) e as carretas alinhadas atrás (gap = vão até o 1º pino) */
  placeAt(s: number, lat: number, gap = 0): void {
    const o = this.tmp;
    this.road.sample(s, o);
    const h = o[3];
    this.tr.x = o[0] + Math.cos(h) * lat;
    this.tr.z = o[2] - Math.sin(h) * lat;
    this.tr.yaw = h;
    this.v = this.steer = 0;
    this.s = s;
    // carretas em fila atrás, seguindo a linha da estrada
    let ps = s + FW - gap;
    for (const u of this.tl) {
      const as = ps - u.len;
      this.road.sample(as, o);
      const kx = o[0] + Math.cos(o[3]) * lat;
      const kz = o[2] - Math.sin(o[3]) * lat;
      this.road.sample(ps, o);
      const px = o[0] + Math.cos(o[3]) * lat;
      const pz = o[2] - Math.sin(o[3]) * lat;
      u.x = kx;
      u.z = kz;
      u.yaw = Math.atan2(px - kx, pz - kz);
      ps = as;
    }
    this.jack = false;
    this.risk = 0;
    this.heights();
  }

  /** distância 5ª roda ↔ pino da 1ª carreta e diferença de ângulo (para engatar) */
  hitchGap(): [number, number] {
    const t = this.tr;
    const fx = t.x + Math.sin(t.yaw) * FW;
    const fz = t.z + Math.cos(t.yaw) * FW;
    const u = this.tl[0];
    if (!u) return [99, 0];
    const kx = u.x + Math.sin(u.yaw) * u.len;
    const kz = u.z + Math.cos(u.yaw) * u.len;
    let d = t.yaw - u.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    // sinal: + = 5ª roda ainda à frente do pino
    const along = (fx - kx) * Math.sin(u.yaw) + (fz - kz) * Math.cos(u.yaw);
    return [Math.hypot(fx - kx, fz - kz) * Math.sign(along || 1), d];
  }

  step(dt: number, inp: RigInput): void {
    const t = this.tr;
    const road = this.road;
    if (this.solids) this.keep();
    road.project(t.x, t.z, this.s, this.proj);
    this.s = this.proj.s;
    this.lat = this.proj.lat;
    const grade = this.free ? -Math.tan(t.pitch) : road.grade(this.s) * Math.cos(this.relYaw());
    const m = this.massT * 1000;
    // ---- direção (assistente de faixa no simples) ----
    let st = inp.steer;
    const ry = Math.cos(this.relYaw());
    if (Math.abs(ry) > 0.25) this.dir = ry < 0 ? -1 : 1;
    if (!this.free && inp.simple && this.v > 3 && (this.s > 5 || road.lane)) {
      const D = this.dir;
      const go = Math.max(8, this.v * 1.2);
      road.sample(this.s + go * D, this.tmp);
      const l0 = road.lane ? road.lane(this.s, this.lat, D) : LANE * D;
      const l1 = road.lane ? road.lane(this.s + go * D, this.lat, D) : l0;
      const errLat = ((l0 + l1) / 2 - this.lat) * D;
      // rumo da pista (na volta, ao contrário) mais o da faixa que muda de lado
      let he = this.tmp[3] + (D < 0 ? Math.PI : 0) + Math.atan(((l1 - l0) * D) / go) - t.yaw;
      he = Math.atan2(Math.sin(he), Math.cos(he));
      let assist = -errLat * 0.07 - he * 2.2 - this.tmp[4] * 40 * D;
      if (this.engine) {
        // esterço exato da curva logo ali (com o subesterço da velocidade) + correção: fica no meio da faixa em qualquer curva
        road.sample(this.s + (0.8 + this.v * 0.2) * D, this.tmp);
        const e = this.tmp[3] + (D < 0 ? Math.PI : 0) + Math.atan(((l1 - l0) * D) / go) - t.yaw;
        assist = -errLat * 0.11 - Math.atan2(Math.sin(e), Math.cos(e)) * 2.7 - (Math.atan(WB * this.tmp[4] * D * (1 + (this.v * this.v) / 900)) * (1 + this.v * 0.09)) / 0.62;
      }
      assist = Math.max(-1, Math.min(1, assist));
      st = st + (1 - Math.min(1, Math.abs(st) * 1.6)) * assist;
    }
    if (this.free) {
      // volante de 3 voltas: o braço gira umas 2,2 voltas/s parado (pesado) e 3,6 andando, para seguir o dedo de perto. Em velocidade o curso útil é curto, então responde logo.
      // Soltou: quem traz ao centro é a roda andando; parado, o volante fica onde está
      const a = Math.abs(this.v);
      const course = this.lock() / LOCK;
      const arm = Math.min(4.5, (1.5 + 0.9 * Math.min(1, a / 4)) / course);
      const w = dt * (Math.abs(st) < 0.02 ? Math.min(2.2, (0.3 * a) / Math.max(0.35, course)) : arm);
      this.steer += Math.max(-w, Math.min(w, st - this.steer));
    } else this.steer += (st - this.steer) * Math.min(1, dt * (inp.simple ? 4 : 6));
    const maxA = this.free ? this.lock() : 0.62 / (1 + Math.max(0, this.v) * 0.09);
    // freou: o peso vai para o eixo da frente e o volante morde mais; arrancou pesado: fica leve
    const bitef = this.free ? Math.max(0.82, Math.min(1.12, 1 - this.ax * 0.025)) : 1;
    const delta = -(this.free ? Math.sign(this.steer) * Math.abs(this.steer) ** 1.25 : this.steer) * maxA * bitef;
    this.delta = delta;
    const track = delta + (this.pull ? this.pull * 0.11 * maxA * Math.min(1, Math.abs(this.v) / 5) : 0);
    // ---- motor / freio ----
    let gas = inp.gas;
    let brake = inp.brake;
    if (inp.cruise > 0 && gas < 0.05 && brake < 0.05) {
      const e = inp.cruise - this.v;
      gas = Math.max(0, Math.min(1, e * 0.5));
      if (this.free) {
        // segura a velocidade escolhida também na subida e na descida
        gas = Math.max(0, Math.min(1, 0.18 + e * 0.6 + grade * 9));
        if (e < -0.9) brake = Math.min(0.55, (-e - 0.9) * 0.16 + 0.05);
      } else if (e < -1.5) brake = Math.min(0.5, -e * 0.1);
    }
    if (inp.sel !== undefined) {
      // o câmbio decide na hora do pedido se a marcha entra (cambio.ts); aqui ela já entrou
      this.gear = inp.sel < 0 ? -1 : Math.max(1, this.gear);
      if (inp.sel === 0 && !this.engine) gas = 0;
    }
    // ré automática: parado + freio segurado
    else if (this.gear > 0 && brake > 0.1 && gas < 0.1 && this.v < 0.3) {
      this.revT += dt;
      if (this.revT > 0.35) this.gear = -1;
    } else if (this.gear < 0 && gas > 0.1 && this.v > -0.3) {
      this.revT += dt;
      if (this.revT > 0.2) this.gear = 1;
    } else this.revT = 0;
    if (this.gear < 0 && inp.sel === undefined) {
      const g2 = gas;
      gas = brake;
      brake = g2;
    }
    this.pe = inp.cruise > 0 && inp.gas < 0.05 ? Math.min(0.6, gas) : gas;
    const dir = this.gear < 0 ? -1 : 1;
    const av = Math.abs(this.v);
    let F = 0;
    if (this.engine) {
      const E = this.engine;
      if (inp.sel === 0) E.select(0);
      else if (dir < 0) E.select(-1);
      else if (E.box === 'auto' ? E.gear < 1 && (gas > 0.05 || av > 1) : E.gear < 0 || (E.gear === 0 && !E.shifting)) E.select(E.para(av));
      F = E.step(dt, { gas: dir < 0 && av > 3 ? 0 : gas, brake, clutch: this.clutch, v: this.v, mass: m, grade });
      brake = E.air;
      // roda de tração só agarra o que tem de peso em cima
      const mu = (this.free && this.offroad > 0 ? 0.5 : 0.78) * this.gripK * (9000 * 0.55 + (this.whole ? Math.min(18000, (this.whole + this.loadT) * 820) : this.coupled ? Math.min(18000, this.loadT * 420 + this.tl.length * 2400) : 0)) * G;
      F = Math.max(-mu, Math.min(mu, F)) * (1 - 0.75 * this.boia.tracao);
      if (av > this.vmax && F * this.v > 0) F = 0;
    } else if (gas > 0) {
      const P = this.power * gas * (av > this.vmax ? 0 : 1);
      F = Math.min(95000 * gas, P / Math.max(3, av)) * dir;
      if (dir < 0 && av > 3.2) F = 0;
    }
    // marcha engatada contra o movimento: a transmissão segura até parar
    const contra = !!inp.sel && this.v * dir < -0.05;
    // resistências
    const roll = (0.008 + 0.012 * this.drag) * m * G;
    F *= 1 - 0.22 * this.drag;
    const aero = 0.5 * 1.2 * (6 + this.tl.length * 0.8 * (this.coupled ? 1 : 0)) * this.v * Math.abs(this.v);
    let a = (F - Math.sign(this.v) * roll - aero) / m - G * grade;
    // freio (ABS no simples) + freio-motor
    const bk = Math.max(brake, !this.engine && gas < 0.05 && av > 1 ? 0.06 : 0);
    if (bk > 0) {
      // com motor de verdade, carregado para mais devagar
      const dec = this.engine ? bk * Math.min(this.bite, 0.72 * this.gripK * G) * (1 - 0.3 * Math.min(1, (this.massT - 9) / 34)) * (1 - 0.22 * (this.boia.frente + this.boia.tracao + this.boia.carreta)) : bk * (inp.simple ? 6.5 : 7.5);
      if (av < dec * dt) {
        if (a * this.v <= 0 || av < 0.2) {
          this.v = 0;
          a = Math.abs(G * grade) < bk * 6 ? 0 : a;
        }
      } else a -= Math.sign(this.v) * dec;
    }
    if (contra) a -= Math.sign(this.v) * Math.min(2.4, av / dt);
    // fora da pista: grama segura
    this.offroad = road.pad?.(this.s, this.lat) ? 0 : Math.max(0, Math.abs(this.lat) - this.road.half - 0.6);
    if (this.offroad > 0) a -= Math.sign(this.v) * (this.free ? Math.min(1, av) * (Math.min(0.9, 0.25 + this.offroad * 0.12) + Math.max(0, av - 6) * 0.2 * Math.min(1, this.offroad / 2.5)) : Math.min(4, this.offroad * 1.2));
    // segura parado sem pedal (ladeira não arrasta o caminhão)
    // em neutro não há nada segurando: na ladeira ele desce (banguela)
    if ((gas < 0.05 || inp.sel === 0) && brake < 0.05 && Math.abs(this.v) < 0.6 && inp.cruise <= 0 && !(inp.sel === 0 && Math.abs(grade) > 0.012)) {
      this.v = 0;
      a = 0;
    }
    const v0 = this.v;
    this.v += a * dt;
    this.ax = (this.v - v0) / dt;
    if (this.jack && !this.free) this.v *= 1 - Math.min(1, dt * 2.5);
    // marcha (só para mostrar) e giro
    const sp = Math.abs(this.v) * 3.6;
    this.gear = this.gear < 0 ? -1 : Math.max(1, Math.min(12, 1 + Math.floor(sp / 9)));
    if (this.engine) this.rpm = this.engine.rpm / 3000;
    else {
      const band = (sp % 9) / 9;
      this.rpm += (Math.min(1, 0.25 + band * 0.6 + gas * 0.15) - this.rpm) * Math.min(1, dt * 5);
    }
    // ---- cinemática ----
    let yr = (this.v / WB) * Math.tan(track) / (1 + (this.v * this.v) / 900);
    if (this.free && av > 4) {
      // o pneu da frente escorrega antes de o caminhão virar além do que agarra
      yr *= 1 - 0.7 * this.boia.frente;
      const top = (5.2 * (1 - 0.6 * this.boia.frente) * this.gripK * (this.offroad > 0 ? 0.6 : 1)) / av;
      yr = Math.max(-top, Math.min(top, yr));
    }
    this.ay = yr * this.v;
    t.yaw += yr * dt;
    const sx = Math.sin(t.yaw);
    const cz = Math.cos(t.yaw);
    t.x += sx * this.v * dt;
    t.z += cz * this.v * dt;
    t.spin += (this.v / 0.52) * dt;
    this.giro += ((this.patina * dir) / 0.52) * dt;
    // guarda-corpo e barreira de ponte: raspa, perde velocidade e endireita
    const w = road.wall?.(this.s, this.lat) ?? 0;
    if (w > 0) {
      road.project(t.x, t.z, this.s, this.proj);
      const over = Math.abs(this.proj.lat) + HALF_W - w;
      if (over > 0 && over < 4) {
        road.sample(this.proj.s, this.tmp);
        const sg = Math.sign(this.proj.lat);
        t.x -= Math.cos(this.tmp[3]) * sg * over;
        t.z += Math.sin(this.tmp[3]) * sg * over;
        const rel = Math.atan2(Math.sin(t.yaw - this.tmp[3]), Math.cos(t.yaw - this.tmp[3]));
        if (rel * sg > 0) t.yaw -= rel * Math.min(1, dt * 6);
        this.v *= 1 - Math.min(0.5, dt * 1.1);
      }
    }
    if (this.whole) {
      this.risk = 0;
      for (const u of this.tl) (u.x = t.x), (u.z = t.z), (u.yaw = t.yaw), (u.spin = t.spin);
    } else if (this.coupled) {
      // velocidade da 5ª roda: v·frente + ω × (FW·frente)
      let vx = sx * this.v + cz * yr * FW;
      let vz = cz * this.v - sx * yr * FW;
      let px = t.x + sx * FW;
      let pz = t.z + cz * FW;
      let prevYaw = t.yaw;
      // risco de engavetar: freio forte + descida + peso + velocidade
      const down = Math.max(0, -road.grade(this.s) - 0.025);
      const heavy = Math.min(1, this.loadT / 40 + this.tl.length * 0.12);
      this.risk = Math.max(0, Math.min(1, (brake - 0.55) * 2.2)) * Math.min(1, down * 30) * heavy * Math.min(1, (av - 8) / 10) * (inp.simple ? 0.6 : 1);
      for (let i = 0; i < this.tl.length; i++) {
        const u = this.tl[i];
        const nx = Math.cos(u.yaw);
        const nz = -Math.sin(u.yaw);
        let w = (vx * nx + vz * nz) / u.len;
        let art = prevYaw - u.yaw;
        art = Math.atan2(Math.sin(art), Math.cos(art));
        // a carreta empurra o cavalo: articulação cresce (instável) com risco alto
        if (i === 0 && this.risk > 0.15) w -= art * this.risk * 2.2 + (this.risk > 0.6 ? Math.sign(art || 1) * this.risk * 0.12 : 0);
        // boiando, o eixo dela não segura de lado: freada brusca deixa a carreta sair; pé leve e reto, ela volta
        const bo = this.boia.carreta;
        if (i === 0 && (bo > 0 || this.rajada)) w += this.rajada - bo * Math.min(1, av / 14) * (art * (0.9 + 4.2 * brake) + Math.sign(art + this.rajada || 1) * 0.05 * brake);
        u.yaw += w * dt;
        // eixo segue o pino
        u.x = px - Math.sin(u.yaw) * u.len;
        u.z = pz - Math.cos(u.yaw) * u.len;
        // velocidade do eixo (sem escorregar de lado) = próxima 5ª roda
        const ux = Math.sin(u.yaw);
        const uz = Math.cos(u.yaw);
        const along = vx * ux + vz * uz;
        vx = ux * along;
        vz = uz * along;
        u.spin += (along / 0.5) * dt;
        px = u.x;
        pz = u.z;
        if (Math.abs(art) > 1.05 && !this.jack) {
          this.jack = true;
          if (!this.free) this.dmg = Math.max(this.dmg, Math.min(85, this.dmg + 22));
          else if (av > 5) this.onBump?.({ v: av * 0.5, body: -1, x: Math.sign(art), z: -1 });
          if (!this.free || av > 5) this.onHit?.(1);
        } else if (this.jack && Math.abs(art) < 0.8) this.jack = false;
        // limite físico da articulação (ré apertada)
        if (Math.abs(art) > 1.3) {
          u.yaw = prevYaw - Math.sign(art) * 1.3;
          u.x = (i === 0 ? t.x + sx * FW : this.tl[i - 1].x) - Math.sin(u.yaw) * u.len;
          u.z = (i === 0 ? t.z + cz * FW : this.tl[i - 1].z) - Math.cos(u.yaw) * u.len;
          if (this.v < 0) this.v *= 0.5;
        }
        prevYaw = u.yaw;
      }
    } else this.risk = 0;
    if (this.solids) this.press(this.solids);
    // batida no barranco fora da pista
    if (!this.free && this.offroad > 2.5 && av > 6) {
      // mato e barranco arranham; não fundem o motor
      this.dmg = Math.max(this.dmg, Math.min(45, this.dmg + dt * av * 0.08));
      this.onHit?.(0.3);
    }
    this.heights();
  }

  /** esterço máximo: manobra com a roda toda virada; na estrada, só o que a curva pede (nunca tomba do nada) */
  private lock(): number {
    const v = Math.max(3, Math.abs(this.v));
    return Math.min(LOCK, Math.atan((WB * 4.3 * (1 + (v * v) / 900)) / (v * v)));
  }
  private hitAt = { nx: 0, nz: 0, d: 0 };
  private hush = 0;
  /** encosta no que é sólido: de frente para na hora, de raspão escorrega pelo lado */
  private press(S: RigSolids): void {
    const h = this.hitAt;
    const dir = this.v < 0 ? -1 : 1;
    this.hush = Math.max(0, this.hush - 1);
    for (let i = -1; i < (this.coupled && !this.whole ? this.tl.length : 0); i++) {
      const u = i < 0 ? this.tr : this.tl[i];
      const [a, b, n] = i < 0 ? [this.whole ? -2.6 : -0.35, 4.75, this.whole ? 5 : 4] : [-0.9, u.len - 0.9, 5];
      for (let k = 0; k < n; k++) {
        const z = a + ((b - a) * k) / (n - 1);
        const sx = Math.sin(u.yaw);
        const cz = Math.cos(u.yaw);
        if (!S.hit(u.x + sx * z, u.z + cz * z, 1.27, this.s - (i < 0 ? 0 : u.len) + z, h)) continue;
        const face = -(sx * h.nx + cz * h.nz) * dir;
        const v = Math.abs(this.v);
        const side = cz * h.nx - sx * h.nz;
        if (v > 1.2 && !this.hush) {
          this.hush = 60;
          this.onBump?.({ v: v * Math.max(0.12, face), body: i, x: -side, z: z + (Math.abs(face) > 0.6 ? dir * 1.2 : 0) });
        }
        if (face > 0.45 || h.d > 0.5) {
          // de frente: volta para onde estava e devolve um pouco da batida
          const back = this.v;
          this.back();
          this.v = v > 1.5 && face > 0.45 ? -back * 0.1 : 0;
          return;
        }
        // de raspão: empurra para fora, gira de leve e perde velocidade no atrito
        const arm = i < 0 ? z : z - u.len;
        u.yaw += (side * h.d * arm) / (arm * arm + 6);
        if (i < 0) {
          u.x += h.nx * h.d;
          u.z += h.nz * h.d;
        }
        this.v *= 0.985;
      }
    }
  }

  private bak: number[] = [];
  /** guarda a pose (antes do passo); `back()` volta para ela quando algo sólido segura */
  /** 0..1: parte do esterço que vale nesta velocidade */
  get curso(): number {
    return this.free ? this.lock() / LOCK : 1;
  }
  keep(): void {
    const b = this.bak;
    let i = 0;
    for (const u of [this.tr, ...this.tl]) {
      b[i++] = u.x;
      b[i++] = u.z;
      b[i++] = u.yaw;
    }
  }
  back(): void {
    const b = this.bak;
    let i = 0;
    for (const u of [this.tr, ...this.tl]) {
      u.x = b[i++];
      u.z = b[i++];
      u.yaw = b[i++];
    }
    this.v = 0;
    this.heights();
  }

  /** ângulo do cavalo relativo à estrada */
  relYaw(): number {
    this.road.sample(this.s, this.tmp);
    const d = this.tr.yaw - this.tmp[3];
    return Math.atan2(Math.sin(d), Math.cos(d));
  }

  /** chão de verdade embaixo de cada eixo: sobe o morro, entra na valeta e inclina para o lado */
  private lie(u: Unit, fwd: number): void {
    const { road } = this;
    const p = this.proj;
    const sx = Math.sin(u.yaw);
    const cz = Math.cos(u.yaw);
    const g = (x: number, z: number, q: number) => {
      road.project(x, z, q, p);
      road.sample(p.s, this.tmp);
      return Math.max(road.ground(p.s, p.lat, this.tmp[1]), this.tmp[1] - 3);
    };
    const s = this.s - fwd;
    const l = g(u.x + cz, u.z - sx, s);
    const r = g(u.x - cz, u.z + sx, s);
    u.y = (l + r) / 2;
    u.roll = Math.atan((l - r) / 2);
    u.pitch = -Math.atan((g(u.x + sx * u.len, u.z + cz * u.len, s + u.len) - u.y) / u.len);
  }
  private heights(): void {
    const road = this.road;
    const p = this.proj;
    if (this.free) {
      this.lie(this.tr, 0);
      let q = 0;
      for (const u of this.tl) {
        this.lie(u, (q += u.len));
        // a frente da carreta apoia na 5ª roda, não no chão
        if (this.coupled && u === this.tl[0]) u.pitch = -Math.atan((this.tr.y - Math.tan(this.tr.pitch) * FW - u.y) / u.len);
      }
      road.project(this.tr.x, this.tr.z, this.s, p);
      return;
    }
    const set = (u: Unit, fwd: number) => {
      road.project(u.x, u.z, this.s - fwd, p);
      road.sample(p.s, this.tmp);
      const yc = road.ground(p.s, p.lat, this.tmp[1]);
      u.y = Math.max(yc, this.tmp[1] - 3);
      const c = Math.cos(u.yaw - this.tmp[3]);
      const y0 = this.tmp[1];
      road.sample(p.s + u.len * c, this.tmp);
      // altura nos dois apoios: contínua (a rampa de cada pedaço de pista dava degrau)
      u.pitch = -Math.atan((this.tmp[1] - y0) / u.len);
    };
    set(this.tr, 0);
    let back = 0;
    for (const u of this.tl) {
      back += u.len;
      set(u, back);
    }
    road.project(this.tr.x, this.tr.z, this.s, p);
  }
}
