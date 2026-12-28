/* ============================================================
 *  VEÍCULO COMUM — corpo rígido com rodas por raio (módulo src/3d/vehicle, guia em docs/VEICULO.md).
 *  Corpo rígido (posição, quaternion, velocidade, velocidade angular) + molas por roda,
 *  atrito com círculo de aderência, diferencial aberto/bloqueado, 2H/4H/4L, câmbio
 *  automático ou H manual, calibragem e tipo de pneu. Esteiras = várias rodas com direção por
 *  diferença de velocidade. O chão entra por `DriveGround`: o módulo não conhece jogo nenhum.
 *  Passo em fases (força → velocidade → vínculos → posição) para engatar reboque e guincho (train.ts).
 *  Sem alocações por quadro: vetores temporários do módulo.
 * ============================================================ */
import * as THREE from 'three';

/** resposta do chão para uma roda apoiada */
export interface WheelHit {
  /** atrito já com material, água e pneu */
  mu: number;
  /** 0..1 barro (rolamento, sulco, respingo) */
  wet: number;
  /** resistência do afundamento (fração do peso na roda), aplicada como freio que não depende de atrito */
  sink: number;
}
/** o que o veículo precisa saber do chão */
export interface DriveGround {
  /** altura do apoio em (x,z); y = altura do cubo da roda (para plataformas: passa por baixo ou por cima) */
  heightAt(x: number, z: number, y?: number): number;
  normalAt(x: number, z: number, out: THREE.Vector3, y?: number): THREE.Vector3;
  /** roda i do veículo v apoiada: atrito e resistência */
  touch(v: Vehicle, i: number, x: number, z: number, out: WheelHit, dt: number): void;
  /** vai calcular as forças de v (plataforma do próprio veículo não conta) */
  begin?(v: Vehicle): void;
  /** depois do atrito: marca, sulco (vl = velocidade ao longo da roda; sx,sz = lado) */
  rolled?(v: Vehicle, i: number, x: number, z: number, vl: number, sx: number, sz: number, dt: number): void;
}

export interface WheelDef {
  x: number;
  y: number;
  z: number;
  r: number;
  /** fator de esterço (1 dianteira, 0 fixa) */
  steer: number;
  axle: number;
  /** +1 = lado +x (esquerda do motorista), -1 = direita */
  side: 1 | -1;
}
export interface VehSpec {
  mass: number;
  /** largura, altura, comprimento (inércia e colisão) */
  dims: [number, number, number];
  wheels: WheelDef[];
  rest: number;
  travel: number;
  /** compressão estática desejada (m) */
  sag: number;
  tracked: boolean;
  steerMax: number;
  /** força de tração na 1ª marcha (N) */
  force: number;
  /** potência no chão (W): limita a força conforme a velocidade sobe (padrão: sem limite) */
  power?: number;
  /** velocidade máxima por marcha (m/s): [ré, 1ª..6ª] */
  tops: number[];
  /** eixos tracionados em 2H e em 4H/4L */
  drive2: number[];
  drive4: number[];
  grip: number;
  /** pontos do chassi que batem no chão (locais) */
  belly: [number, number, number][];
  /** raio de colisão entre veículos e centros (z) */
  rad: number;
  circles: number[];
  /** massa para a qual as molas foram feitas (padrão: a do próprio veículo) */
  springMass?: number;
  /** meia-largura do pneu e, na esteira, meio comprimento de apoio por rolete (m) */
  tyre?: number;
  shoe?: number;
}

export interface DriveInput {
  steer: number;
  gas: number;
  brake: number;
  hand: boolean;
  /** câmbio: true = automático */
  auto: boolean;
  /** marcha escolhida no H (manual): -1 ré, 0 neutro, 1..6 */
  gearSel: number;
  diff: boolean;
  /** 0 = 2H, 1 = 4H, 2 = 4L */
  mode4: 0 | 1 | 2;
  /** 0 baixa, 1 normal, 2 alta */
  pressure: 0 | 1 | 2;
  /** pneu: 0 estrada, 1 misto, 2 lama, 3 lama com corrente (só chão que olha para isso) */
  tyre?: 0 | 1 | 2 | 3;
}

const G = 9.81;
const HIT: WheelHit = { mu: 0.8, wet: 0, sink: 0 };
const _up = new THREE.Vector3();
const _fw = new THREE.Vector3();
const _m = new THREE.Vector3();
const _n = new THREE.Vector3();
const _r = new THREE.Vector3();
const _v = new THREE.Vector3();
const _f = new THREE.Vector3();
const _s = new THREE.Vector3();
const _F = new THREE.Vector3();
const _T = new THREE.Vector3();
const _tmp = new THREE.Vector3();
const _qi = new THREE.Quaternion();
const _dq = new THREE.Quaternion();

export class Vehicle {
  readonly pos = new THREE.Vector3();
  readonly q = new THREE.Quaternion();
  readonly vel = new THREE.Vector3();
  readonly ang = new THREE.Vector3();
  readonly spec: VehSpec;
  /** massa extra (carga) */
  load = 0;
  /** força de resistência da ferramenta (N), contra o movimento */
  toolDrag = 0;
  readonly input: DriveInput = { steer: 0, gas: 0, brake: 0, hand: false, auto: true, gearSel: 1, diff: false, mode4: 1, pressure: 1 };
  /** marcha engatada: -1 ré, 0 neutro, 1..6 */
  gear = 1;
  rpm = 0;
  speed = 0;
  asleep = false;
  private sleepT = 0;
  private revT = 0;
  private shiftT = 0;
  private k: number;
  private c: number;
  private invI = new THREE.Vector3();
  // por roda
  readonly comp: Float32Array;
  private prev: Float32Array;
  readonly contact: Uint8Array;
  readonly Fn: Float32Array;
  readonly spin: Float32Array;
  readonly slip: Float32Array;
  readonly susp: Float32Array;
  readonly cpx: Float32Array;
  readonly cpy: Float32Array;
  readonly cpz: Float32Array;
  private nx: Float32Array;
  private ny: Float32Array;
  private nz: Float32Array;
  private avail: Float32Array;
  private drive: Float32Array;
  readonly wetW: Float32Array;
  /** resistência do barro por roda (N) */
  private rs: Float32Array;
  /** força de fora (guincho, vento) somada no próximo passo e o torque dela */
  readonly extF = new THREE.Vector3();
  readonly extT = new THREE.Vector3();
  /** maior afundamento entre as rodas (HUD, som, robô) — preenchido pelo chão */
  sunk = 0;
  /** raspando a barriga: força normal total (N) */
  bellyF = 0;
  /** chamado quando uma roda patina na lama (x,y,z, intensidade) */
  onSpray: ((x: number, y: number, z: number, k: number, dx: number, dz: number) => void) | null = null;

  constructor(spec: VehSpec) {
    this.spec = spec;
    const n = spec.wheels.length;
    this.comp = new Float32Array(n);
    this.prev = new Float32Array(n);
    this.contact = new Uint8Array(n);
    this.Fn = new Float32Array(n);
    this.spin = new Float32Array(n);
    this.slip = new Float32Array(n);
    this.susp = new Float32Array(n).fill(spec.rest);
    this.cpx = new Float32Array(n);
    this.cpy = new Float32Array(n);
    this.cpz = new Float32Array(n);
    this.nx = new Float32Array(n);
    this.ny = new Float32Array(n);
    this.nz = new Float32Array(n);
    this.avail = new Float32Array(n);
    this.drive = new Float32Array(n);
    this.wetW = new Float32Array(n);
    this.rs = new Float32Array(n);
    const sm = spec.springMass ?? spec.mass;
    const per = (sm * G) / n;
    this.k = per / spec.sag;
    this.c = 2 * 0.55 * Math.sqrt(this.k * (sm / n));
    this.setInertia();
  }

  private setInertia(): void {
    const [w, h, l] = this.spec.dims;
    const m = (this.spec.mass + this.load) * 1.6;
    this.invI.set(12 / (m * (h * h + l * l)), 12 / (m * (w * w + l * l)), 12 / (m * (w * w + h * h)));
  }

  place(x: number, z: number, yaw: number, T: DriveGround): void {
    this.q.setFromAxisAngle(_tmp.set(0, 1, 0), yaw);
    const y = T.heightAt(x, z);
    const w0 = this.spec.wheels[0];
    this.pos.set(x, y + w0.r + this.spec.rest - this.spec.sag - w0.y + 0.05, z);
    this.vel.set(0, 0, 0);
    this.ang.set(0, 0, 0);
    this.prev.fill(0);
    this.asleep = false;
    this.sleepT = 0;
  }

  get mass(): number {
    return this.spec.mass + this.load;
  }
  setLoad(kg: number): void {
    if (Math.abs(kg - this.load) < 1) return;
    this.load = kg;
    this.setInertia();
    this.wake();
  }
  wake(): void {
    this.asleep = false;
    this.sleepT = 0;
  }
  /** de cabeça para baixo? */
  flipped(): boolean {
    return _up.set(0, 1, 0).applyQuaternion(this.q).y < 0.25;
  }
  yaw(): number {
    _fw.set(0, 0, 1).applyQuaternion(this.q);
    return Math.atan2(_fw.x, _fw.z);
  }

  /** ponto local → mundo */
  toWorld(l: THREE.Vector3 | { x: number; y: number; z: number }, out: THREE.Vector3): THREE.Vector3 {
    return out.set(l.x, l.y, l.z).applyQuaternion(this.q).add(this.pos);
  }
  /** velocidade do corpo num ponto do mundo */
  velAt(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    _r.subVectors(p, this.pos);
    return out.crossVectors(this.ang, _r).add(this.vel);
  }
  /** soma uma força (N) num ponto do mundo, para o próximo passo */
  push(p: THREE.Vector3, F: THREE.Vector3): void {
    this.extF.add(F);
    _r.subVectors(p, this.pos);
    this.extT.add(_v.crossVectors(_r, F));
    this.wake();
  }
  /** impulso (N·s) num ponto do mundo, já */
  impulse(p: THREE.Vector3, J: THREE.Vector3, k = 1): void {
    this.vel.addScaledVector(J, k / this.mass);
    _r.subVectors(p, this.pos);
    _v.crossVectors(_r, J).multiplyScalar(k);
    this.spinBy(_v);
  }
  /** momento angular (mundo) → velocidade angular */
  spinBy(L: THREE.Vector3): void {
    _qi.copy(this.q).invert();
    _tmp.copy(L).applyQuaternion(_qi).multiply(this.invI).applyQuaternion(this.q);
    this.ang.add(_tmp);
  }
  /** I⁻¹ · v no mundo */
  invInertia(v: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    _qi.copy(this.q).invert();
    return out.copy(v).applyQuaternion(_qi).multiply(this.invI).applyQuaternion(this.q);
  }

  /** um passo completo do veículo sozinho */
  step(dt: number, T: DriveGround, controlled: boolean): void {
    if (!controlled && this.asleep) return;
    this.forces(dt, T, controlled);
    this.resist(dt);
    this.move(dt, controlled);
  }

  /** fase 1: suspensão, motor, atrito, barriga → velocidades novas (a posição ainda não anda) */
  forces(dt: number, T: DriveGround, controlled: boolean): void {
    void controlled;
    const s = this.spec;
    const inp = this.input;
    const m = this.mass;
    const q = this.q;
    _up.set(0, 1, 0).applyQuaternion(q);
    _fw.set(0, 0, 1).applyQuaternion(q);
    _F.set(0, -G * m, 0).add(this.extF);
    _T.copy(this.extT);
    this.extF.set(0, 0, 0);
    this.extT.set(0, 0, 0);
    T.begin?.(this);
    this.bellyF = 0;
    this.sunk = 0;
    const W = s.wheels;
    const nW = W.length;
    const upY = Math.max(0.15, _up.y);
    let nC = 0;
    // ---------- 1) suspensão ----------
    for (let i = 0; i < nW; i++) {
      const w = W[i];
      _m.set(w.x, w.y, w.z).applyQuaternion(q).add(this.pos);
      let t = (_m.y - T.heightAt(_m.x, _m.z, _m.y)) / upY;
      t = (_m.y - T.heightAt(_m.x - _up.x * t, _m.z - _up.z * t, _m.y)) / upY;
      const L = t - w.r;
      if (L < s.rest && _up.y > 0.2) {
        const c = s.rest - L;
        const cc = Math.min(c, s.travel);
        const bump = Math.max(0, c - s.travel);
        const was = this.contact[i];
        const cv = was ? (c - this.prev[i]) / dt : 0;
        let Fs = this.k * cc + this.c * cv + bump * this.k * 8;
        if (Fs < 0) Fs = 0;
        if (Fs > m * G * 3) Fs = m * G * 3;
        this.prev[i] = c;
        this.contact[i] = 1;
        this.comp[i] = cc;
        this.susp[i] = s.rest - cc;
        this.Fn[i] = Fs * _up.y;
        const px = _m.x - _up.x * (L + w.r);
        const pz = _m.z - _up.z * (L + w.r);
        this.cpx[i] = px;
        this.cpz[i] = pz;
        this.cpy[i] = T.heightAt(px, pz, _m.y);
        T.normalAt(px, pz, _n, _m.y);
        this.nx[i] = _n.x;
        this.ny[i] = _n.y;
        this.nz[i] = _n.z;
        T.touch(this, i, px, pz, HIT, dt);
        this.wetW[i] = HIT.wet;
        this.rs[i] = HIT.sink * this.Fn[i];
        this.avail[i] = HIT.mu * this.Fn[i];
        // suspensão
        _r.set(px - this.pos.x, this.cpy[i] - this.pos.y, pz - this.pos.z);
        _tmp.copy(_up).multiplyScalar(Fs);
        _F.add(_tmp);
        _T.add(_v.crossVectors(_r, _tmp));
        nC++;
      } else {
        this.contact[i] = 0;
        this.comp[i] = 0;
        this.Fn[i] = 0;
        this.rs[i] = 0;
        this.avail[i] = 0;
        this.prev[i] = 0;
        this.susp[i] += (s.rest - this.susp[i]) * Math.min(1, dt * 10);
      }
    }
    // ---------- 2) motor / câmbio ----------
    const vF = this.vel.dot(_fw);
    this.speed = vF;
    this.drive.fill(0);
    let gas = inp.gas;
    let brake = inp.brake;
    if (s.tracked) {
      this.trackDrive(dt, vF);
    } else {
      if (inp.auto) {
        // automático: freio parado vira ré; acelerador parado volta para a 1ª
        if (this.gear > 0 && brake > 0.1 && gas < 0.1 && vF < 0.4) {
          this.revT += dt;
          if (this.revT > 0.25) this.gear = -1;
        } else if (this.gear < 0 && gas > 0.1 && vF > -0.4) {
          this.revT += dt;
          if (this.revT > 0.15) this.gear = 1;
        } else this.revT = 0;
        if (this.gear < 0) {
          const g2 = gas;
          gas = brake;
          brake = g2;
        }
      } else this.gear = inp.gearSel;
      const low = inp.mode4 === 2;
      const g = this.gear;
      const top = (g < 0 ? s.tops[0] : g === 0 ? 1 : s.tops[g]) * (low ? 0.45 : 1);
      const rpmV = Math.abs(vF) / top;
      // giro sobe com a roda patinando
      let spinV = 0;
      for (let i = 0; i < nW; i++) if (this.slip[i] > spinV) spinV = this.slip[i];
      const rpmT = g === 0 ? 0.15 + gas * 0.85 : Math.max(0.14 + gas * 0.08, Math.min(1.08, rpmV + spinV * 0.5 * gas));
      this.rpm += (rpmT - this.rpm) * Math.min(1, dt * 8);
      if (inp.auto && g > 0) {
        this.shiftT -= dt;
        if (this.shiftT <= 0) {
          if (rpmV > 0.93 && g < s.tops.length - 1 && gas > 0.2) {
            this.gear = g + 1;
            this.shiftT = 0.6;
          } else if (rpmV < 0.36 && g > 1) {
            this.gear = g - 1;
            this.shiftT = 0.5;
          }
        }
      }
      if (g !== 0 && gas > 0) {
        const gm = g < 0 ? 1 : Math.pow(s.tops[1] / s.tops[g], 0.8);
        const curve = rpmV < 0.9 ? 1 : Math.max(0, (1.06 - rpmV) / 0.16);
        let Ftot = gas * s.force * gm * curve * (low ? 2.1 : 1) * (g < 0 ? -1 : 1);
        if (s.power) Ftot = Math.sign(Ftot) * Math.min(Math.abs(Ftot), (s.power * gas) / Math.max(1.2, Math.abs(vF)));
        const axles = inp.mode4 === 0 ? s.drive2 : s.drive4;
        const Fax = Ftot / axles.length;
        for (const ax of axles) {
          let a = -1;
          let b = -1;
          for (let i = 0; i < nW; i++)
            if (W[i].axle === ax) {
              if (a < 0) a = i;
              else b = i;
            }
          if (a < 0) continue;
          if (b < 0) {
            this.drive[a] = Fax;
            if (Math.abs(Fax) > this.avail[a] * 1.05) this.slip[a] = Math.max(this.slip[a], Math.min(4, (Math.abs(Fax) - this.avail[a]) / Math.max(400, this.avail[a])));
            continue;
          }
          const half = Fax / 2;
          const A = this.avail[a];
          const B = this.avail[b];
          const sg = Math.sign(half);
          const hm = Math.abs(half);
          if (inp.diff) {
            // bloqueado: o que uma roda não aguenta vai para a outra
            this.drive[a] = sg * Math.min(A, hm + Math.max(0, hm - B));
            this.drive[b] = sg * Math.min(B, hm + Math.max(0, hm - A));
          } else {
            // aberto: a roda mais solta manda (a outra recebe o mesmo torque)
            const lim = Math.min(hm, Math.min(A, B) * 1.05);
            this.drive[a] = sg * lim;
            this.drive[b] = sg * lim;
          }
          // a roda sem aderência gira em falso (efeito visual + sulco)
          if (hm > A * 1.05) this.slip[a] = Math.max(this.slip[a], Math.min(4, (hm - A) / Math.max(400, A)));
          if (hm > B * 1.05) this.slip[b] = Math.max(this.slip[b], Math.min(4, (hm - B) / Math.max(400, B)));
        }
      }
    }
    // segura parado sem pedal (criança não precisa de freio de mão em ladeira)
    const hold = !s.tracked && gas < 0.05 && brake < 0.05 && Math.abs(vF) < 0.5 && this.gear !== 0;
    // ---------- 3) atrito por roda ----------
    const share = m / Math.max(1, nC);
    for (let i = 0; i < nW; i++) {
      if (!this.contact[i]) {
        this.spin[i] += this.drive[i] !== 0 ? Math.sign(this.drive[i]) * 12 * dt : 0;
        continue;
      }
      const w = W[i];
      const px = this.cpx[i];
      const py = this.cpy[i];
      const pz = this.cpz[i];
      _n.set(this.nx[i], this.ny[i], this.nz[i]);
      _r.set(px - this.pos.x, py - this.pos.y, pz - this.pos.z);
      _v.crossVectors(this.ang, _r).add(this.vel);
      const a = -inp.steer * s.steerMax * w.steer;
      _f.set(Math.sin(a), 0, Math.cos(a)).applyQuaternion(q);
      _f.addScaledVector(_n, -_f.dot(_n)).normalize();
      _s.crossVectors(_n, _f);
      const vl = _v.dot(_f);
      const vs = _v.dot(_s);
      const avail = this.avail[i];
      const latK = s.tracked ? 0.35 : 0.75;
      let Flat = (-vs * share * latK) / dt;
      const latMax = avail * (s.tracked ? 0.55 : 1);
      if (Flat > latMax) Flat = latMax;
      else if (Flat < -latMax) Flat = -latMax;
      // freio
      let bk = brake;
      if (inp.hand && (w.axle >= 1 || s.tracked)) bk = 1;
      if (hold) bk = Math.max(bk, 0.7);
      const kill = (vl * share) / dt;
      let Fb = 0;
      if (bk > 0) {
        const bmax = bk * this.Fn[i] * 1.2;
        Fb = -(kill > bmax ? bmax : kill < -bmax ? -bmax : kill);
      }
      // rolagem (mais na lama, mais com pneu murcho em chão duro)
      const wW = this.wetW[i];
      const crr = (0.018 + wW * 0.09 + this.comp[i] * 0) * (inp.pressure === 0 ? (wW > 0.35 ? 1.1 : 1.6) : inp.pressure === 2 ? 0.85 : 1);
      const rrMax = crr * this.Fn[i];
      const Frr = -(kill > rrMax ? rrMax : kill < -rrMax ? -rrMax : kill);
      const Fd = this.drive[i];
      let Fl = Fd + Fb + Frr;
      const tot = Math.hypot(Fl, Flat);
      let sl = 0;
      if (tot > avail && tot > 0) {
        const kk = avail / tot;
        Fl *= kk;
        Flat *= kk;
        if (Math.abs(Fd) > avail * 0.5) sl = Math.min(4, (Math.abs(Fd) - avail * 0.5) / Math.max(300, avail));
      }
      if (sl > this.slip[i]) this.slip[i] = sl;
      this.slip[i] *= 1 - Math.min(1, dt * 6);
      _tmp.copy(_f).multiplyScalar(Fl).addScaledVector(_s, Flat);
      _F.add(_tmp);
      _T.add(_v.crossVectors(_r, _tmp));
      this.spin[i] += (vl / w.r + Math.sign(Fd) * this.slip[i] * 6) * dt;
      T.rolled?.(this, i, px, pz, vl, _s.x, _s.z, dt);
      if (this.slip[i] > 0.25 && this.onSpray && wW > 0.25) this.onSpray(px, py, pz, this.slip[i], -_f.x * Math.sign(Fd), -_f.z * Math.sign(Fd));
    }
    // resistência da ferramenta (lâmina cheia de terra)
    if (this.toolDrag > 0) {
      const vf = this.vel.dot(_fw);
      const kill = Math.abs(vf * m) / dt;
      const Fd = Math.min(this.toolDrag, kill) * Math.sign(vf);
      _F.addScaledVector(_fw, -Fd);
    }
    // ---------- 4) chassi no chão ----------
    for (const b of s.belly) {
      _m.set(b[0], b[1], b[2]).applyQuaternion(q).add(this.pos);
      const g = T.heightAt(_m.x, _m.z, _m.y + 0.35);
      if (_m.y >= g) continue;
      const d = g - _m.y;
      T.normalAt(_m.x, _m.z, _n, _m.y + 0.35);
      _r.subVectors(_m, this.pos);
      _v.crossVectors(this.ang, _r).add(this.vel);
      const vn = _v.dot(_n);
      let Fn = d * m * 60 - vn * m * 4;
      if (Fn < 0) Fn = 0;
      this.bellyF += Fn;
      _tmp.copy(_v).addScaledVector(_n, -vn);
      const vt = _tmp.length();
      _tmp.multiplyScalar(vt > 1e-4 ? -Math.min((Fn * 0.6) / vt, (m * 0.3) / s.belly.length / dt) : 0);
      _tmp.addScaledVector(_n, Fn);
      _F.add(_tmp);
      _T.add(_v.crossVectors(_r, _tmp));
    }
    // ---------- 5) velocidades ----------
    this.vel.addScaledVector(_F, dt / m);
    this.vel.multiplyScalar(1 - 0.02 * dt);
    // torque → aceleração angular (no referencial do corpo)
    _qi.copy(q).invert();
    _tmp.copy(_T).applyQuaternion(_qi).multiply(this.invI).applyQuaternion(q);
    this.ang.addScaledVector(_tmp, dt);
    this.ang.multiplyScalar(1 - Math.min(0.5, 1.4 * dt));
  }

  /**
   * fase 2: o barro segura (impulso limitado contra o rumo da roda). Roda depois das forças e junto
   * com os vínculos: por isso um caminhão atolado fica parado de verdade, sem escorregar aos poucos.
   */
  resist(dt: number, k = 1): void {
    let nC = 0;
    let any = false;
    for (let i = 0; i < this.rs.length; i++) {
      if (this.contact[i]) nC++;
      if (this.rs[i] > 0) any = true;
    }
    if (!any) return;
    const s = this.spec;
    const share = this.mass / nC;
    for (let i = 0; i < this.rs.length; i++) {
      const lim = this.rs[i] * dt * k;
      if (lim <= 0) continue;
      const w = s.wheels[i];
      const a = -this.input.steer * s.steerMax * w.steer;
      _n.set(this.nx[i], this.ny[i], this.nz[i]);
      _f.set(Math.sin(a), 0, Math.cos(a)).applyQuaternion(this.q);
      _f.addScaledVector(_n, -_f.dot(_n)).normalize();
      _m.set(this.cpx[i], this.pos.y, this.cpz[i]);
      this.velAt(_m, _T);
      const J = -_T.dot(_f) * share;
      _F.copy(_f).multiplyScalar(J > lim ? lim : J < -lim ? -lim : J);
      this.impulse(_m, _F);
    }
  }

  /** fase 3: posição */
  move(dt: number, controlled: boolean): void {
    const q = this.q;
    this.pos.addScaledVector(this.vel, dt);
    _dq.set(this.ang.x * dt * 0.5, this.ang.y * dt * 0.5, this.ang.z * dt * 0.5, 0).multiply(q);
    q.set(q.x + _dq.x, q.y + _dq.y, q.z + _dq.z, q.w + _dq.w).normalize();
    // dorme parado (veículos estacionados não custam nada)
    if (!controlled && this.vel.lengthSq() < 0.004 && this.ang.lengthSq() < 0.004) {
      this.sleepT += dt;
      if (this.sleepT > 1.2) {
        this.asleep = true;
        this.vel.set(0, 0, 0);
        this.ang.set(0, 0, 0);
      }
    } else this.sleepT = 0;
  }

  /** esteiras: cada lado persegue uma velocidade (pedal + direção) */
  private trackDrive(dt: number, vF: number): void {
    const s = this.spec;
    const inp = this.input;
    const thr = inp.gas - inp.brake;
    const top = s.tops[1];
    const vT = thr * top;
    const turn = inp.steer * top * 0.75;
    const vL = vT + turn;
    const vR = vT - turn;
    const share = this.mass / s.wheels.length;
    for (let i = 0; i < s.wheels.length; i++) {
      if (!this.contact[i]) continue;
      const w = s.wheels[i];
      // velocidade aproximada daquele lado: vF ± ω·meia-bitola
      const half = Math.abs(w.x);
      const vSide = vF - w.side * this.ang.dot(_up) * half;
      const want = w.side > 0 ? vL : vR;
      let F = ((want - vSide) * share * 0.5) / dt;
      const a = this.avail[i] * 0.9;
      if (F > a) F = a;
      else if (F < -a) F = -a;
      this.drive[i] = F;
    }
    this.gear = thr < -0.05 ? -1 : 1;
    const rpmT = Math.min(1, 0.18 + Math.abs(thr) * 0.5 + Math.abs(vF) / top * 0.4 + Math.abs(inp.steer) * 0.2);
    this.rpm += (rpmT - this.rpm) * Math.min(1, dt * 6);
  }
}
