/* ============================================================
 *  MONTAR MÁQUINAS — ficha técnica: massa e centro de gravidade por corpo, rodas, juntas, motor,
 *  comandos e avisos. É daqui que a física (machine.ts), a malha (mesh.ts) e a tela tiram tudo.
 *  Metros, no referencial do projeto (x = 0 no meio, y = 0 no piso da grade). Puro, sem three.
 * ============================================================ */
import { apply, DIRS, quat, rotSize, type V3 } from './grid';
import { childOf, def, Grid, innerDir, sizeOf, upDir, type Design, type Part } from './design';
import { HINGE_DEG, isJoint, PARTS, PISTON_EXT, U, type EnergyKind, type PartFn } from './parts';

export interface WheelSpot {
  part: number;
  body: number;
  p: V3;
  r: number;
  grip: number;
  side: 1 | -1;
  /** fator de esterço */
  steer: number;
  driven: boolean;
}
export interface JointSpot {
  part: number;
  type: 'spin' | 'hinge' | 'piston' | 'ball';
  /** corpos: a = onde a base gruda, b = o que se mexe (-1 = ninguém) */
  a: number;
  b: number;
  /** centro do giro / base do pistão */
  at: V3;
  /** eixo do giro (rolamento, dobradiça) ou do curso (pistão) */
  axis: V3;
  /** curso: radianos ou metros */
  range: number;
  mode: number;
  ch: number;
}
export interface BodySpot {
  mass: number;
  cg: V3;
  min: V3;
  max: V3;
  parts: number[];
  /** ligado ao chassi por um engate (reboque: rodas soltas) */
  towed: boolean;
}
/** comando que aparece para quem dirige */
export interface Action {
  /** tecla do comando: canal 1..7, ou 10+ para o automático de cada função */
  id: number;
  fn: PartFn;
  /** segura (buzina, turbo) ou liga/desliga */
  hold: boolean;
  parts: number[];
  color: number;
}
export type Warn = 'seat' | 'engine' | 'wheels' | 'tip' | 'weak' | 'stuck' | 'front';
export interface Spec {
  mass: number;
  bodies: BodySpot[];
  wheels: WheelSpot[];
  joints: JointSpot[];
  /** lugares: piloto primeiro. y = altura do assento */
  seats: { part: number; body: number; p: V3; yaw: number }[];
  force: number;
  power: number;
  top: number;
  energy: EnergyKind;
  fuelCap: number;
  burn: number;
  /** toras que cabem; caixas de carga com o lugar de cada uma */
  cap: number;
  cargo: { part: number; body: number; cap: number; p: V3; size: V3; yaw: number }[];
  lamps: { part: number; body: number; p: V3; dir: V3 }[];
  light: number;
  actions: Action[];
  min: V3;
  max: V3;
  warn: Warn[];
}

/** centro da peça (m) */
export function centre(p: Part): V3 {
  const s = sizeOf(p);
  return [(p.x + s[0] / 2) * U, (p.y + s[1] / 2) * U, (p.z + s[2] / 2) * U];
}
export const qOf = (p: { r: number }): [number, number, number, number] => quat(p.r);
/** ponto da peça (células, a partir do centro dela, sem giro) → projeto (m) */
export function local(p: Part, x: number, y: number, z: number): V3 {
  const c = centre(p);
  const v = apply(p.r, [x, y, z]);
  return [c[0] + v[0] * U, c[1] + v[1] * U, c[2] + v[2] * U];
}
const HOLD = new Set<PartFn>(['horn', 'turbo']);
const AUTO: PartFn[] = ['claw', 'saw', 'turbo', 'piston', 'hinge', 'spin', 'winch', 'horn'];

export function analyze(d: Design): Spec {
  const g = new Grid(d);
  const nb = d.parts.reduce((m, p) => Math.max(m, p.b + 1), 1);
  const bodies: BodySpot[] = [];
  for (let b = 0; b < nb; b++) bodies.push({ mass: 0, cg: [0, 0, 0], min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], parts: [], towed: false });
  const S: Spec = { mass: 0, bodies, wheels: [], joints: [], seats: [], force: 0, power: 0, top: 0, energy: 'none', fuelCap: 0, burn: 0, cap: 0, cargo: [], lamps: [], light: 0, actions: [], min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], warn: [] };
  const eng: Part[] = [];
  let tank = 0;
  d.parts.forEach((p, i) => {
    const pd = def(p);
    const B = bodies[p.b];
    const c = centre(p);
    const s = sizeOf(p);
    B.parts.push(i);
    B.mass += pd.mass;
    S.mass += pd.mass;
    for (let a = 0; a < 3; a++) {
      B.cg[a] += c[a] * pd.mass;
      const lo = c[a] - (s[a] * U) / 2;
      const hi = c[a] + (s[a] * U) / 2;
      if (pd.fn !== 'wheel') {
        B.min[a] = Math.min(B.min[a], lo);
        B.max[a] = Math.max(B.max[a], hi);
      }
      S.min[a] = Math.min(S.min[a], lo);
      S.max[a] = Math.max(S.max[a], hi);
    }
    if (pd.fn === 'wheel') S.wheels.push({ part: i, body: p.b, p: c, r: pd.r!, grip: pd.grip!, side: innerDir(p) === 3 ? 1 : -1, steer: 0, driven: true });
    else if (isJoint(pd.fn)) {
      const up = DIRS[upDir(p)];
      const type = pd.fn as JointSpot['type'];
      const half = rotSize(0, pd.size)[1] / 2;
      // dobradiça gira em torno do "lado" da peça, no topo dela; rolamento e pistão, no "cima"
      const axis = type === 'hinge' ? apply(p.r, [1, 0, 0]) : ([up[0], up[1], up[2]] as V3);
      const at = local(p, 0, type === 'hinge' || type === 'ball' ? 0.5 * half : half, 0);
      S.joints.push({ part: i, type, a: p.b, b: childOf(g, i), at, axis, range: type === 'hinge' ? ((HINGE_DEG[p.m] ?? 60) * Math.PI) / 180 : type === 'piston' ? (PISTON_EXT[p.m] ?? 2) * U : 0, mode: p.m, ch: p.ch });
    } else if (pd.fn === 'seat' || pd.fn === 'rider') {
      const f = apply(p.r, [0, 0, 1]);
      const o = { part: i, body: p.b, p: local(p, 0, -0.35, -0.1), yaw: Math.atan2(f[0], f[2]) };
      if (pd.fn === 'seat') S.seats.unshift(o);
      else S.seats.push(o);
    } else if (pd.fn === 'engine') eng.push(p);
    else if (pd.fn === 'tank') tank += pd.tank!;
    else if (pd.fn === 'cargo') {
      const f = apply(p.r, [0, 0, 1]);
      S.cap += pd.cap!;
      S.cargo.push({ part: i, body: p.b, cap: pd.cap!, p: c, size: [pd.size[0] * U, pd.size[1] * U, pd.size[2] * U], yaw: Math.atan2(f[0], f[2]) });
    } else if (pd.fn === 'lamp') {
      S.light += pd.light! * (S.light ? 0.35 : 1);
      S.lamps.push({ part: i, body: p.b, p: c, dir: apply(p.r, [0, 0, 1]) });
    }
  });
  for (const B of bodies) for (let a = 0; a < 3; a++) {
    B.cg[a] /= B.mass || 1;
    if (B.min[a] > B.max[a]) {
      B.min[a] = B.cg[a] - U / 2;
      B.max[a] = B.cg[a] + U / 2;
    }
  }
  // reboque: tudo o que só se alcança passando por um engate
  const near = new Set([0]);
  for (let n = 0; n < nb; n++) for (const j of S.joints) if (j.type !== 'ball' && j.b >= 0) {
    if (near.has(j.a)) near.add(j.b);
    if (near.has(j.b)) near.add(j.a);
  }
  bodies.forEach((B, i) => (B.towed = !near.has(i)));
  // direção: as rodas da frente do chassi viram; com um eixo só, nenhuma
  const own = S.wheels.filter((w) => !bodies[w.body].towed);
  const z0 = Math.min(...own.map((w) => w.p[2]));
  const z1 = Math.max(...own.map((w) => w.p[2]));
  for (const w of S.wheels) {
    const m = d.parts[w.part].m;
    const tow = bodies[w.body].towed;
    w.driven = !tow;
    const front = own.length > 2 && z1 - z0 > U && w.p[2] > z1 - (z1 - z0) * 0.34;
    w.steer = m === 1 ? 1 : m === 2 ? 0 : m === 3 ? -1 : !tow && front ? 1 : 0;
  }
  // motor: o mais forte manda na energia; os que usam a mesma energia somam
  if (eng.length) {
    const best = eng.map(def).reduce((a, b) => (b.power! > a.power! ? b : a));
    S.energy = best.energy!;
    S.top = best.top!;
    for (const p of eng) {
      const e = def(p);
      if (e.energy !== best.energy && e.energy !== 'none') continue;
      S.force += e.force!;
      S.power += e.power!;
      S.burn += e.burn!;
      S.fuelCap += e.tank!;
    }
    if (S.energy !== 'none') S.fuelCap += tank;
  }
  // comandos: um por botão ligado a algo; o que ficou no automático agrupa por função
  const btn = d.parts.filter((p) => def(p).fn === 'button');
  for (const b of btn) {
    const parts = d.parts.map((p, i) => (p.ch === b.ch && def(p).fn !== 'button' ? i : -1)).filter((i) => i >= 0);
    if (!parts.length || S.actions.some((a) => a.id === b.ch)) continue;
    const fns = parts.map((i) => PARTS[d.parts[i].k].fn!);
    S.actions.push({ id: b.ch, fn: AUTO.find((f) => fns.includes(f)) ?? fns[0], hold: fns.every((f) => HOLD.has(f)), parts, color: b.ch });
  }
  AUTO.forEach((fn, n) => {
    const parts = d.parts
      .map((p, i) => {
        if (def(p).fn !== fn || (p.ch && btn.some((b) => b.ch === p.ch))) return -1;
        if (fn === 'spin' && p.m !== 0) return -1;
        if ((fn === 'spin' || fn === 'hinge' || fn === 'piston') && (S.joints.find((j) => j.part === i)?.b ?? -1) < 0) return -1;
        return i;
      })
      .filter((i) => i >= 0);
    if (parts.length) S.actions.push({ id: 10 + n, fn, hold: HOLD.has(fn), parts, color: 0 });
  });
  // avisos (a tela mostra como desenho, nunca impede de testar — só o banco e as rodas são obrigatórios)
  const W = S.warn;
  if (!S.seats.length || def(d.parts[S.seats[0].part]).fn !== 'seat') W.push('seat');
  if (!eng.length) W.push('engine');
  if (own.length < 3) W.push('wheels');
  else {
    const cg = bodies[0].cg;
    const xs = own.map((w) => w.p[0]);
    const track = Math.max(...xs) - Math.min(...xs);
    const low = Math.min(...own.map((w) => w.p[1] - w.r));
    if (cg[2] < z0 - 0.02 || cg[2] > z1 + 0.02 || cg[0] < Math.min(...xs) || cg[0] > Math.max(...xs) || cg[1] - low > track * 1.05) W.push('tip');
  }
  if (eng.length && S.force < S.mass * 1.6) W.push('weak');
  if (S.joints.some((j) => j.b < 0)) W.push('stuck');
  if (S.seats.length && Math.abs(S.seats[0].yaw) > 0.1) W.push('front');
  return S;
}
export const canDrive = (s: Spec): boolean => !s.warn.includes('seat') && !s.warn.includes('engine') && !s.warn.includes('wheels');
