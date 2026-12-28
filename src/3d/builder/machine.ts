/* ============================================================
 *  MONTAR MÁQUINAS — física: cada corpo do projeto é um `Vehicle` (src/3d/vehicle), com ou sem
 *  rodas, e as peças móveis são vínculos entre eles (ponto + eixo + motor), resolvidos por impulso
 *  no mesmo passo em fases do reboque. Passo fixo, sem sorteio: igual para todos no online.
 *  O chão entra por `DriveGround`; árvores e pedras por `Solids`.
 * ============================================================ */
import * as THREE from 'three';
import { solvePoint, Vehicle, type DriveGround, type VehSpec, type WheelDef } from '../vehicle';
import type { Design } from './design';
import { analyze, type JointSpot, type Spec } from './spec';
import { def } from './design';
import { U } from './parts';

/** coisas paradas perto de um ponto: cilindros (x, z, raio, topo) */
export interface Solids {
  near(x: number, z: number, r: number, each: (x: number, z: number, r: number, top: number, id: number) => void): void;
}
export interface MachineInput {
  steer: number;
  gas: number;
  brake: number;
  hand: boolean;
}
interface Body {
  v: Vehicle;
  /** centro de massa no projeto */
  cg: THREE.Vector3;
  towed: boolean;
  /** caixa em volta do corpo com as rodas (relativa ao cg) */
  min: THREE.Vector3;
  max: THREE.Vector3;
  /** roda do corpo → índice em spec.wheels */
  wheels: number[];
}
interface Joint {
  s: JointSpot;
  A: Body;
  B: Body;
  /** âncoras e eixos nos dois corpos */
  a: THREE.Vector3;
  b: THREE.Vector3;
  ax: THREE.Vector3;
  /** posição atual do curso (rad ou m), alvo e velocidade */
  pos: number;
  goal: number;
  vel: number;
  /** impulso angular acumulado no eixo neste passo */
  acc: number;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _w = new THREE.Vector3();
const _x = new THREE.Vector3();
const _u = new THREE.Vector3();
const _v = new THREE.Vector3();
const _t = new THREE.Vector3();
const _k = new THREE.Vector3();
const _e = new THREE.Vector3();
const _j = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _p = new THREE.Quaternion();

/** compressão parada e curso da mola (m) */
const SAG = 0.09;
const REST = 0.28;
/** altura do meio da roda em relação à peça: parada, a roda fica no lugar em que foi montada */
const HUB = REST - SAG;
const ITER = 8;
const HINGE_V = 1.4;
const PISTON_V = 0.9;
const SPIN_V = 1.8;

export class Machine {
  readonly spec: Spec;
  readonly bodies: Body[] = [];
  readonly joints: Joint[] = [];
  readonly main: Vehicle;
  /** comandos ligados (id da ação) */
  readonly on = new Set<number>();
  readonly input: MachineInput = { steer: 0, gas: 0, brake: 0, hand: false };
  /** força do motor 0..1 (sem combustível = 0) */
  engine = 1;
  /** batida mais forte do último passo (m/s) e onde */
  hit = 0;
  readonly hitAt = new THREE.Vector3();
  hitId = -1;
  private aBy = new Map<number, number>();
  /** quanto do turbo ainda tem (0..1) */
  boost = 1;
  boosting = false;

  constructor(readonly design: Design, spec = analyze(design)) {
    this.spec = spec;
    const totalW = Math.max(1, spec.wheels.filter((w) => w.driven).length);
    spec.bodies.forEach((B, bi) => {
      const cg = new THREE.Vector3(...B.cg);
      const mine = spec.wheels.map((w, i) => ({ w, i })).filter((o) => o.w.body === bi);
      // motor embaixo, peso baixo: criança monta alto e mesmo assim não tomba à toa
      if (mine.length > 2) {
        const low = Math.min(...mine.map((o) => o.w.p[1] - o.w.r));
        cg.y = low + (cg.y - low) * 0.62;
      }
      const ax: { z: number; p: number; n: number; id: number }[] = [];
      const wheels: WheelDef[] = [];
      const back: number[] = [];
      // eixos: pares (esquerda, direita) da mesma linha
      for (const o of mine.sort((a, b) => b.w.p[2] - a.w.p[2] || b.w.p[0] - a.w.p[0])) {
        const [x, y, z] = o.w.p;
        const sd = x - cg.x >= 0 ? 1 : -1;
        let e = ax.find((q) => Math.abs(q.z - z) < U * 0.6 && q.n === 1 && q.p !== sd);
        if (!e) ax.push((e = { z, p: sd, n: 0, id: ax.length }));
        e.n++;
        wheels.push({ x: x - cg.x, y: y - cg.y + HUB, z: z - cg.z, r: o.w.r, steer: o.w.steer, axle: e.id, side: sd as 1 | -1 });
        back.push(o.i);
      }
      const drv = B.towed ? 0 : mine.length / totalW;
      const axles = ax.map((q) => q.id);
      const min = new THREE.Vector3(...B.min).sub(cg);
      const max = new THREE.Vector3(...B.max).sub(cg);
      const belly: [number, number, number][] = [];
      for (const x of [min.x, max.x]) for (const z of [min.z, max.z]) belly.push([x, min.y + 0.03, z], [x * 0.9, max.y, z * 0.9]);
      if (max.z - min.z > 2.4) belly.push([min.x, min.y + 0.03, (min.z + max.z) / 2], [max.x, min.y + 0.03, (min.z + max.z) / 2]);
      // corpo muito leve preso a um pesado treme: a física usa um piso de massa
      const mass = Math.max(B.mass, spec.mass * (bi ? 0.06 : 0.2), 20);
      const top = spec.top;
      const vs: VehSpec = {
        mass,
        dims: [Math.max(0.6, max.x - min.x), Math.max(0.6, max.y - min.y), Math.max(0.6, max.z - min.z)],
        wheels,
        rest: REST,
        travel: 0.26,
        sag: SAG,
        tracked: false,
        steerMax: 0.6,
        force: spec.force * drv,
        power: spec.power * drv,
        tops: [Math.min(5, top * 0.5), top * 0.42, top * 0.7, top],
        drive2: axles,
        drive4: axles,
        grip: 1,
        belly,
        rad: 0.8,
        circles: [0],
        tyre: 0.18,
      };
      const bmin = min.clone();
      const bmax = max.clone();
      for (const o of mine) {
        bmin.x = Math.min(bmin.x, o.w.p[0] - U / 2 - cg.x);
        bmax.x = Math.max(bmax.x, o.w.p[0] + U / 2 - cg.x);
        bmin.z = Math.min(bmin.z, o.w.p[2] - o.w.r - cg.z);
        bmax.z = Math.max(bmax.z, o.w.p[2] + o.w.r - cg.z);
        bmin.y = Math.min(bmin.y, o.w.p[1] - o.w.r - cg.y);
      }
      const v = new Vehicle(vs);
      v.input.diff = true;
      if (B.towed || !wheels.length) {
        v.input.auto = false;
        v.input.gearSel = 0;
      }
      this.bodies.push({ v, cg, towed: B.towed, min: bmin, max: bmax, wheels: back });
    });
    this.main = this.bodies[0].v;
    for (const s of spec.joints) {
      if (s.b < 0) continue;
      const A = this.bodies[s.a];
      const B = this.bodies[s.b];
      const at = new THREE.Vector3(...s.at);
      this.joints.push({ s, A, B, a: at.clone().sub(A.cg), b: at.clone().sub(B.cg), ax: new THREE.Vector3(...s.axis), pos: 0, goal: 0, vel: 0, acc: 0 });
    }
    for (const a of spec.actions) for (const p of a.parts) this.aBy.set(p, a.id);
  }

  /** a peça está ligada pelo comando dela? */
  active(part: number): boolean {
    return this.on.has(this.aBy.get(part) ?? -1);
  }
  /** põe a máquina parada no chão em (x,z), virada para yaw */
  place(x: number, z: number, yaw: number, T: DriveGround): void {
    _q.setFromAxisAngle(_t.set(0, 1, 0), yaw);
    // origem do projeto na altura em que nenhuma roda nem barriga entra no chão
    let oy = -1e9;
    const S = this.spec;
    const low = (px: number, py: number, pz: number) => {
      _a.set(px, 0, pz).applyQuaternion(_q);
      oy = Math.max(oy, T.heightAt(x + _a.x, z + _a.z) - py);
    };
    for (const w of S.wheels) low(w.p[0], w.p[1] - w.r, w.p[2]);
    for (const b of S.bodies) for (const px of [b.min[0], b.max[0]]) for (const pz of [b.min[2], b.max[2]]) low(px, b.min[1], pz);
    this.pose(_a.set(x, oy + 0.04, z), _q);
  }
  /** põe a origem do projeto em p com giro q (juntas no zero) */
  pose(p: THREE.Vector3, q: THREE.Quaternion): void {
    const o = p.clone();
    const r = q.clone();
    for (const b of this.bodies) {
      b.v.q.copy(r);
      b.v.pos.copy(b.cg).applyQuaternion(r).add(o);
      b.v.vel.set(0, 0, 0);
      b.v.ang.set(0, 0, 0);
      b.v.wake();
    }
    for (const j of this.joints) {
      j.pos = j.goal = j.vel = 0;
    }
  }
  /** origem do projeto do corpo i no mundo */
  origin(i: number, out: THREE.Vector3): THREE.Vector3 {
    const b = this.bodies[i];
    return out.copy(b.cg).multiplyScalar(-1).applyQuaternion(b.v.q).add(b.v.pos);
  }
  /** ponto do projeto (no corpo i) → mundo */
  world(i: number, p: readonly number[], out: THREE.Vector3): THREE.Vector3 {
    const b = this.bodies[i];
    return out.set(p[0], p[1], p[2]).sub(b.cg).applyQuaternion(b.v.q).add(b.v.pos);
  }
  get asleep(): boolean {
    return this.bodies.every((b) => b.v.asleep);
  }
  wake(): void {
    for (const b of this.bodies) b.v.wake();
  }
  flipped(): boolean {
    return this.main.flipped();
  }
  /** massa com a carga */
  get mass(): number {
    return this.bodies.reduce((s, b) => s + b.v.mass, 0);
  }
  /** empurra tudo junto (separar de árvore, de outra máquina) */
  shift(x: number, y: number, z: number): void {
    for (const b of this.bodies) {
      b.v.pos.x += x;
      b.v.pos.y += y;
      b.v.pos.z += z;
    }
  }

  /** um passo fixo. driven = tem gente no volante */
  step(dt: number, T: DriveGround, driven: boolean, solids?: Solids): void {
    this.hit = 0;
    this.hitId = -1;
    const moving = this.motors(dt);
    if (!driven && !moving && this.asleep) return;
    const I = this.input;
    const M = this.main;
    const rev = M.gear < 0;
    const k = this.engine;
    for (const b of this.bodies) {
      const i = b.v.input;
      i.steer = I.steer / (1 + Math.max(0, Math.abs(M.speed) - 3) * 0.07);
      i.hand = I.hand;
      if (b.towed || !b.v.spec.wheels.length) {
        i.gas = 0;
        i.brake = rev ? 0 : I.brake * (M.speed > 0.4 ? 1 : 0);
      } else {
        i.gas = rev ? I.gas : I.gas * k;
        i.brake = rev ? I.brake * k : I.brake;
      }
      if (driven || moving) b.v.wake();
      b.v.forces(dt, T, driven);
    }
    // turbo: empurra na direção da peça enquanto o comando está ligado
    this.boosting = false;
    for (const p of this.spec.actions) {
      if (p.fn !== 'turbo' || !this.on.has(p.id) || this.boost <= 0) continue;
      this.boosting = true;
      for (const i of p.parts) {
        if (def(this.design.parts[i]).fn !== 'turbo') continue;
        const b = this.bodies[this.design.parts[i].b];
        _x.set(0, 0, 1).applyQuaternion(b.v.q);
        if (Math.abs(M.speed) < this.spec.top * 1.7) b.v.vel.addScaledVector(_x, (Math.min(5200, this.mass * 7) * dt) / b.v.mass);
      }
    }
    this.boost = Math.max(0, Math.min(1, this.boost + (this.boosting ? -dt / 2.2 : dt / 7)));
    // a batida entra antes dos vínculos: o braço que encosta na árvore freia a máquina inteira
    if (solids) this.bump(solids);
    for (const j of this.joints) j.acc = 0;
    for (let n = 0; n < ITER; n++) {
      for (const b of this.bodies) if (b.v.spec.wheels.length) b.v.resist(dt, 1 / ITER);
      for (const j of this.joints) this.solve(j, dt);
    }
    for (const b of this.bodies) {
      const v = b.v;
      // trava de segurança: nada voa por causa de um vínculo apertado
      const s = v.vel.length();
      if (s > 32) v.vel.multiplyScalar(32 / s);
      const w = v.ang.length();
      if (w > 9) v.ang.multiplyScalar(9 / w);
      // mola no fim do curso não arremessa: sobe no máximo o que o terreno sobe, mais um pulinho
      if (v.vel.y > 1) {
        const h = T.heightAt(v.pos.x, v.pos.z);
        if (v.pos.y + b.min.y - h < 1) {
          T.normalAt(v.pos.x, v.pos.z, _u);
          const up = -(_u.x * v.vel.x + _u.z * v.vel.z) / Math.max(0.3, _u.y);
          v.vel.y = Math.min(v.vel.y, Math.max(0, up) + 1);
        } else v.vel.y -= 14 * dt; // no ar cai mais depressa: salto curto, sem flutuar
      }
      v.move(dt, driven || moving);
    }
    // braço que mergulha num morro: a máquina inteira sobe junto
    let dig = 0;
    for (const b of this.bodies) dig = Math.max(dig, T.heightAt(b.v.pos.x, b.v.pos.z) + 0.12 - b.v.pos.y);
    if (dig > 0) this.shift(0, Math.min(0.04, dig), 0);
  }

  /** alvo de cada junta; devolve se alguma ainda se mexe */
  private motors(dt: number): boolean {
    let mv = false;
    for (const j of this.joints) {
      const s = j.s;
      if (s.type === 'ball') continue;
      const on = this.active(s.part);
      if (s.type === 'spin') {
        if (s.mode === 1) continue;
        if (s.mode === 2) j.goal = -this.input.steer * 0.7;
        else {
          j.vel = s.mode === 3 ? (this.input.gas - this.input.brake) * 6 * this.engine : on ? SPIN_V : 0;
          if (j.vel) mv = true;
          continue;
        }
      } else j.goal = on ? s.range : 0;
      const vmax = s.type === 'piston' ? PISTON_V : HINGE_V;
      const d = j.goal - j.pos;
      j.vel = Math.max(-vmax, Math.min(vmax, d / dt));
      j.pos += j.vel * dt;
      if (Math.abs(d) > 1e-3) mv = true;
    }
    return mv;
  }

  /** velocidade relativa em torno de um eixo do mundo levada a `want` (rad/s) */
  private twist(j: Joint, n: THREE.Vector3, want: number, max = Infinity): void {
    const A = j.A.v;
    const B = j.B.v;
    const w = _w.subVectors(B.ang, A.ang).dot(n);
    const k = A.invInertia(n, _k).dot(n) + B.invInertia(n, _e).dot(n);
    let L = (want - w) / k;
    if (max < Infinity) {
      const o = j.acc;
      j.acc = Math.max(-max, Math.min(max, o + L));
      L = j.acc - o;
    }
    B.spinBy(_j.copy(n).multiplyScalar(L));
    A.spinBy(_j.copy(n).multiplyScalar(-L));
  }

  private solve(j: Joint, dt: number): void {
    const A = j.A.v;
    const B = j.B.v;
    const s = j.s;
    const bias = 0.2 / dt;
    // ponto
    A.toWorld(j.a, _a);
    B.toWorld(j.b, _b);
    if (s.type === 'piston') {
      _x.copy(j.ax).applyQuaternion(A.q);
      _a.addScaledVector(_x, j.pos);
      this.slide(A, B, _a, _b, _x, j.vel, bias);
    } else solvePoint(A, B, _a, _b, bias);
    if (s.type === 'ball') {
      // engate: gira para os lados e para cima, mas o reboque não rola nem dobra demais
      const fa = _x.set(0, 0, 1).applyQuaternion(A.q);
      const up = _u.set(0, 1, 0).applyQuaternion(B.q);
      const side = _v.set(1, 0, 0).applyQuaternion(A.q);
      const roll = up.dot(side);
      const n = _t.copy(fa);
      this.twist(j, n, Math.max(-2, Math.min(2, roll * 5)));
      const fb = _u.set(0, 0, 1).applyQuaternion(B.q);
      const yaw = Math.atan2(fa.z * fb.x - fa.x * fb.z, fa.x * fb.x + fa.z * fb.z);
      if (Math.abs(yaw) > 1.2) {
        const w = _w.subVectors(B.ang, A.ang).y;
        const over = Math.sign(yaw);
        if (w * over > -0.5) this.twist(j, _t.set(0, 1, 0), -over * Math.min(2, (Math.abs(yaw) - 1.2) * 6));
      }
      return;
    }
    // eixos: B deve estar no giro de A vezes o giro da junta
    _q.copy(A.q);
    if (s.type === 'spin' && (s.mode === 0 || s.mode === 1 || s.mode === 3)) {
      const x = _x.copy(j.ax).applyQuaternion(A.q);
      const y = _u.copy(j.ax).applyQuaternion(B.q);
      _w.crossVectors(y, x);
      const ex = _w.x;
      const ey = _w.y;
      const ez = _w.z;
      // dois eixos perpendiculares
      _v.set(Math.abs(x.x) > 0.8 ? 0 : 1, Math.abs(x.x) > 0.8 ? 1 : 0, 0);
      _v.addScaledVector(x, -_v.dot(x)).normalize();
      const n1x = _v.x;
      const n1y = _v.y;
      const n1z = _v.z;
      const n = _t;
      n.set(n1x, n1y, n1z);
      this.twist(j, n, (ex * n1x + ey * n1y + ez * n1z) * bias);
      n.crossVectors(x, _v.set(n1x, n1y, n1z));
      this.twist(j, n, (ex * n.x + ey * n.y + ez * n.z) * bias);
      if (s.mode !== 1) this.twist(j, n.copy(x), j.vel, 45 * dt * Math.min(A.mass, B.mass));
      return;
    }
    // travada (dobradiça, pistão, rolamento da direção): os três giros
    if (s.type !== 'piston') _q.multiply(_p.setFromAxisAngle(j.ax, j.pos));
    _p.copy(B.q).conjugate();
    _q.multiply(_p);
    // _q = giro que falta (mundo)
    const sg = _q.w < 0 ? -2 : 2;
    const ex = _q.x * sg;
    const ey = _q.y * sg;
    const ez = _q.z * sg;
    let vx = 0;
    let vy = 0;
    let vz = 0;
    if (s.type !== 'piston') {
      _x.copy(j.ax).applyQuaternion(A.q);
      vx = _x.x * j.vel;
      vy = _x.y * j.vel;
      vz = _x.z * j.vel;
    }
    this.twist(j, _t.set(1, 0, 0), ex * bias + vx);
    this.twist(j, _t.set(0, 1, 0), ey * bias + vy);
    this.twist(j, _t.set(0, 0, 1), ez * bias + vz);
  }
  /** como solvePoint, com o ponto de A andando a `vel` na direção n */
  private slide(A: Vehicle, B: Vehicle, a: THREE.Vector3, b: THREE.Vector3, n: THREE.Vector3, vel: number, bias: number): void {
    // desloca o alvo do erro pelo que a haste anda: bias·(b − a') = bias·(b − a) − vel·n
    _t.copy(b).addScaledVector(n, -vel / bias);
    const nx = _t.x;
    const ny = _t.y;
    const nz = _t.z;
    solvePoint(A, B, a, _p3.set(nx, ny, nz), bias);
  }

  /** árvores, pedras e outras coisas paradas */
  private bump(W: Solids): void {
    let px = 0;
    let pz = 0;
    for (const b of this.bodies) {
      const v = b.v;
      const rad = Math.hypot(Math.max(-b.min.x, b.max.x), Math.max(-b.min.z, b.max.z)) + 1;
      W.near(v.pos.x, v.pos.z, rad, (x, z, r, top, id) => {
        const hit = this.boxHit(b, x, z, r, _u);
        if (!hit || v.pos.y + b.min.y > top) return;
        _v.set(x - _u.x * r, v.pos.y - 0.1, z - _u.z * r);
        v.velAt(_v, _w);
        const vn = _w.x * _u.x + _w.z * _u.z;
        if (vn > 0) {
          // batida seca, sem ricochete
          _t.set(-_u.x * vn, 0, -_u.z * vn).multiplyScalar(v.mass * 0.75);
          v.impulse(_v, _t);
          if (vn > this.hit) {
            this.hit = vn;
            this.hitAt.copy(_v);
            this.hitId = id;
          }
        }
        px -= _u.x * hit * 0.6;
        pz -= _u.z * hit * 0.6;
      });
    }
    if (px || pz) {
      const l = Math.hypot(px, pz);
      const k = l > 0.12 ? 0.12 / l : 1;
      this.shift(px * k, 0, pz * k);
    }
  }
  /** círculo (x,z,r) contra a caixa do corpo: quanto entrou; out = direção do corpo para o círculo */
  boxHit(b: Body, x: number, z: number, r: number, out: THREE.Vector3): number {
    const y = b.v.yaw();
    const c = Math.cos(y);
    const s = Math.sin(y);
    const dx = x - b.v.pos.x;
    const dz = z - b.v.pos.z;
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const qx = Math.max(b.min.x, Math.min(b.max.x, lx));
    const qz = Math.max(b.min.z, Math.min(b.max.z, lz));
    let ex = lx - qx;
    let ez = lz - qz;
    let d = Math.hypot(ex, ez);
    let pen = r - d;
    if (pen <= 0) return 0;
    if (d < 1e-5) {
      // centro dentro da caixa: sai pelo lado mais perto
      const a = [lx - b.min.x, b.max.x - lx, lz - b.min.z, b.max.z - lz];
      const i = a.indexOf(Math.min(...a));
      ex = i === 0 ? -1 : i === 1 ? 1 : 0;
      ez = i === 2 ? -1 : i === 3 ? 1 : 0;
      pen = r + a[i];
      d = 1;
    }
    out.set((ex * c + ez * s) / d, 0, (-ex * s + ez * c) / d);
    return pen;
  }
}
const _p3 = new THREE.Vector3();
