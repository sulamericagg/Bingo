/* ============================================================
 *  CAMINHÃO POR PEÇAS — monta um chassi com as peças escolhidas e troca ao vivo.
 *   const t = buildKit({ chassis: 'avancado', parts: STOCK }, { mat: pintura.mat, body: PAINT.corpo, trim: PAINT.detalhe });
 *   t.set('antena', { id: 'px', size: 1.2 }) → grupos que mudaram ('cab' | 'chassis' | 'rodas') ou null
 *   t.night(k) acende os halos das luzes (uma chamada de desenho para todas).
 *  Acessório não custa chamada de desenho: tudo entra na malha da cabine ou na do chassi.
 * ============================================================ */
import * as THREE from 'three';
import { newPlate } from '../../model/decals';
import { solidMat } from '../../model/mats';
import { type Mb, part, type P3 } from '../../model/mb';
import { anchor } from '../../model/rig';
import { hotDrum, type NutModel, type RimModel, truckWheel, type TyreModel } from '../custom/tyre';
import { axles, CHASSIS, type Chassis, type Sus, SUS_MAX, SUS_MIN, susGap, susPoint, susPose } from './chassis';
import type { Spot } from '../skin/surf';
import { type Ctx, DRAW, type Lamp, type Socket, WORLD } from './parts';
import { bedMoves } from './bed';
import { hosePanel, Hoses } from './hoses';
import { clean, type KitSpec, ON_CAB, type Pick, type Slot, SLOTS, STOCK } from './spec';

export { CHASSIS, type Sus, SUS_MAX, SUS_MIN, susPitch, susPoint, susPose } from './chassis';
export type { Lamp } from './parts';
export * from './spec';

export type KitGroup = 'cab' | 'chassis' | 'rodas';
export interface KitOpts {
  /** material da lataria (padrão: o das máquinas) e cores ou códigos de cor */
  mat?: THREE.Material;
  body?: number;
  trim?: number;
  /** interior simples (padrão). false = quem monta põe o seu */
  inside?: boolean;
  /** quem monta inclina o quadro por conta própria (hauler) */
  held?: boolean;
}
export type Tag = Mb['plates'][number] & { cab: boolean };
export interface Kit {
  root: THREE.Group;
  cab: THREE.Group;
  chassis: THREE.Group;
  /** eixos, bolsas e cardã: ficam com as rodas */
  axle: THREE.Group;
  /** regula a altura de cada eixo (m) */
  sus(h: Sus): void;
  wheels: { o: THREE.Object3D; steer: boolean }[];
  /** medidas do chassi: olho, volante, interior, pino-rei, ganchos, encaixes */
  def: Chassis;
  /** todas as luzes, no referencial do caminhão */
  lamps: Lamp[];
  /** superfícies que aceitam adesivo */
  skins: Spot[];
  /** onde ficam as placas (texto próprio: custom/plate.ts) */
  plates: Tag[];
  /** mangueiras do reboque (cavalo): recolhidas até alguém puxar */
  hoses: Hoses | null;
  spec: KitSpec;
  set(slot: Slot, p: Pick | null): KitGroup[] | null;
  apply(parts: KitSpec['parts']): KitGroup[] | null;
  /** onde a peça fica (para a câmera da oficina) */
  where(slot: Slot): THREE.Vector3;
  /** freio quente da roda i (0 frio … 1 laranja) e pneu de fora rasgado; a ordem é a de `wheels` */
  heat(i: number, k: number): void;
  burst(i: number, on: boolean): void;
  /** carroceria, se tiver: bascula, abre a tampa ou deita as rampas (0..1) e mostra quanto resta da carga (0..1) */
  tip(k: number): void;
  gate(k: number): void;
  fill(k: number): void;
  night(k: number): void;
  dispose(): void;
}

/* halos: um quadrado por luz, virado para a câmera, forte quando a luz aponta para ela */
const HALO_V = /* glsl */ `
attribute vec3 dir; attribute vec4 tint; attribute vec2 corner; varying vec2 vC; varying vec3 vT; uniform float uK;
void main() {
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  vec3 d = normalize(normalMatrix * dir);
  float f = max(0.0, dot(d, normalize(-p.xyz)));
  float s = tint.a * (1.6 + 5.5 * pow(f, 6.0)) * smoothstep(0.0, 0.25, f);
  p.xyz += normalize(-p.xyz) * tint.a * 0.6;
  p.xy += corner * s;
  vC = corner; vT = tint.rgb * uK * (0.22 + 0.9 * pow(f, 5.0));
  gl_Position = projectionMatrix * p;
}`;
const HALO_F = /* glsl */ `
varying vec2 vC; varying vec3 vT;
void main() {
  float r = length(vC); float a = max(0.0, 1.0 - r);
  gl_FragColor = vec4(vT * (a * a * a + 0.8 * smoothstep(0.22, 0.0, r)), 1.0);
  #include <colorspace_fragment>
}`;
function halos(l: Lamp[]): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  const P: number[] = [];
  const D: number[] = [];
  const T: number[] = [];
  const C: number[] = [];
  const I: number[] = [];
  const c = new THREE.Color();
  l.forEach((q, i) => {
    c.set(q.color);
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      P.push(...q.p);
      D.push(...q.d);
      T.push(c.r, c.g, c.b, q.r * (q.kind === 'marca' || q.kind === 'freio' ? 0.9 : 1.25));
      C.push(x, y);
    }
    I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('dir', new THREE.Float32BufferAttribute(D, 3));
  g.setAttribute('tint', new THREE.Float32BufferAttribute(T, 4));
  g.setAttribute('corner', new THREE.Float32BufferAttribute(C, 2));
  g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 } }, vertexShader: HALO_V, fragmentShader: HALO_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.frustumCulled = false;
  m.renderOrder = 6;
  m.visible = false;
  return m;
}
/** encaixe da carroceria; quem não tem o próprio usa o geral, atrás do escape */
const bedAt = (d: Chassis): Socket | undefined => d.sockets.carroceria ?? (d.king ? { at: [0, d.run.y + 0.32, 1.98], len: 5.18 } : undefined);
const socketOf = (d: Chassis, s: Slot): Socket | undefined => (s === 'carroceria' ? bedAt(d) : d.sockets[s] ?? (s === 'guarda' ? d.sockets.parachoque : undefined));
const same = (a: Pick | null | undefined, c: Pick | null | undefined) => (!a && !c) || (!!a && !!c && a.id === c.id && a.size === c.size && a.finish === c.finish);

/** uma peça sozinha, no referencial do caminhão (miniatura da oficina) */
export function loosePart(ch: KitSpec['chassis'], s: Slot, p: Pick, col: { body: number; trim: number }): THREE.Group | null {
  const def = CHASSIS[ch] ?? CHASSIS.avancado;
  const at = socketOf(def, s);
  const q = clean(s, p);
  const fn = q && DRAW[s]?.[q.id];
  if (!at || !fn) return null;
  return part((b) => b.at(0, 0, 0, () => fn(b, at, q.size, q.finish, { ...col, lamps: null })), 38);
}
export function buildKit(spec: KitSpec, o: KitOpts = {}): Kit {
  const tag = newPlate();
  const def = CHASSIS[spec.chassis] ?? CHASSIS.avancado;
  const mat = o.mat ?? solidMat();
  const col = { body: o.body ?? 0xc2261c, trim: o.trim ?? 0xf3ead6 };
  const root = new THREE.Group();
  const cab = new THREE.Group();
  const chassis = new THREE.Group();
  cab.name = 'cab';
  chassis.name = 'chassis';
  root.add(chassis, cab);
  const cur: Record<string, Required<Pick> | null> = {};
  const own: Record<'cab' | 'chassis' | 'bed', Lamp[]> = { cab: [], chassis: [], bed: [] };
  const area: Record<'cab' | 'chassis' | 'bed', Spot[]> = { cab: [], chassis: [], bed: [] };
  const tags: Record<'cab' | 'chassis', Tag[]> = { cab: [], chassis: [] };
  const mesh: Partial<Record<'cab' | 'chassis', THREE.Group>> = {};
  let halo: THREE.Mesh | null = null;
  let dark = 0;
  let lift = 0;

  const drop = (g?: THREE.Object3D) => {
    if (!g) return;
    g.removeFromParent();
    g.traverse((q) => (q as THREE.Mesh).isMesh && (q as THREE.Mesh).geometry.dispose());
  };
  const bed = new THREE.Group();
  bed.name = 'carroceria';
  chassis.add(bed);
  const now = { tip: 0, gate: 0, fill: 1 };
  const moves = () => {
    const p = cur.carroceria;
    const at = p && bedAt(def);
    if (!at) return;
    const m = bedMoves(p.id, at.len ?? 5.2, at.at[1] / (at.k ?? 1));
    // gira no pino de trás, embaixo do assoalho
    const a = -m.tip * now.tip;
    const k = at.k ?? 1;
    const [y, z] = [-0.24 * k, (-(at.len ?? 5.2) + 0.3) * k];
    bed.scale.setScalar(k);
    bed.rotation.x = a;
    bed.position.set(at.at[0], at.at[1] + y - (y * Math.cos(a) - z * Math.sin(a)), at.at[2] + z - (y * Math.sin(a) + z * Math.cos(a)));
    for (const g of bed.children) {
      if (g.name === 'tampa') {
        g.position.set(...m.hinge);
        // a tampa da caçamba aberta, fica na vertical enquanto o corpo sobe
        g.rotation.x = m.shut + (m.open - m.shut - a) * now.gate;
      } else if (g.name === 'carga') {
        g.visible = now.fill > 0.01;
        g.scale.y = m.tip ? Math.max(0.02, now.fill) : 1;
      }
    }
  };
  const drawBed = () => {
    for (const g of [...bed.children]) drop(g);
    own.bed = [];
    area.bed = [];
    const p = cur.carroceria;
    const at = p && bedAt(def);
    const fn = p && DRAW.carroceria?.[p.id];
    if (!p || !at || !fn) return;
    for (const layer of ['caixa', 'tampa', 'carga'] as const) {
      let first = true;
      const g = part((b: Mb) => {
        fn(b, at, p.size, p.finish, { ...col, lamps: first ? own.bed : null, skins: first ? area.bed : null, bed: true, layer });
        first = false;
      }, 38);
      if (mat !== solidMat()) g.traverse((q) => { const m = q as THREE.Mesh; if (m.isMesh && m.material === solidMat()) m.material = mat; });
      g.name = layer;
      bed.add(g);
    }
    // luz e adesivo contam no referencial do caminhão
    const [x, y, z] = at.at;
    const k = at.k ?? 1;
    const put = (p: P3): P3 => [p[0] * k + x, p[1] * k + y, p[2] * k + z];
    own.bed = own.bed.map((l) => ({ ...l, p: put(l.p), r: l.r * k }));
    for (const q of area.bed) {
      q.cab = false;
      q.p = put(q.p);
      q.w *= k;
      q.h *= k;
      q.deep *= k;
      if (q.grid) q.grid = q.grid.map((c) => c.map(put));
    }
    moves();
  };
  const draw = (k: 'cab' | 'chassis') => {
    const lamps: Lamp[] = [];
    const skins: Spot[] = [];
    newPlate(tag);
    let first = true;
    let got: Mb['plates'] = [];
    const g = part((b: Mb) => {
      if (first) got = b.plates;
      const c: Ctx = { ...col, lamps: first ? lamps : null, skins: first ? skins : null, bed: !!cur.carroceria && !!bedAt(def) };
      first = false;
      def[k === 'cab' ? 'cab' : 'frame'](b, c);
      if (k === 'cab' && def.hose && !c.bed) hosePanel(b, def.hose);
      b.mud = null;
      for (const s of SLOTS) {
        const p = cur[s];
        const at = socketOf(def, s);
        const fn = p && DRAW[s]?.[p.id];
        if (!fn || !at || s === 'carroceria' || (k === 'cab') !== ON_CAB.has(s)) continue;
        const one = () => fn(b, at, p.size, p.finish, c);
        // o para-lama fica no quadro com o vão de que a roda precisa para subir (susGap)
        if (s === 'paralama') b.at(0, lift, 0, one);
        else if (WORLD.has(s)) one();
        else {
          const put = () => b.at(at.at[0], at.at[1], at.at[2], one, at.rx ?? 0, at.ry ?? 0);
          if (at.both) b.both(put);
          else put();
        }
      }
    }, 38);
    if (mat !== solidMat()) g.traverse((q) => { const m = q as THREE.Mesh; if (m.isMesh && m.material === solidMat()) m.material = mat; });
    drop(mesh[k]);
    mesh[k] = g;
    own[k] = lamps;
    for (const q of skins) q.cab = k === 'cab';
    area[k] = skins;
    tags[k] = got.map((q) => ({ ...q, cab: k === 'cab' }));
    kit.plates = [...tags.chassis, ...tags.cab];
    if (k === 'chassis') drawBed();
    if (kit.hoses) kit.hoses.mesh.visible = !cur.carroceria;
    kit.skins = [...area.chassis, ...area.bed, ...area.cab];
    (k === 'cab' ? cab : chassis).add(g);
  };
  const axle = new THREE.Group();
  axle.name = 'axle';
  root.add(axle);
  let sus: Sus = [0, 0];
  const setSus = (h: Sus, force = false) => {
    const q = h.map((v) => Math.max(SUS_MIN, Math.min(SUS_MAX, Number.isFinite(v) ? v : 0))) as Sus;
    if (!force && q[0] === sus[0] && q[1] === sus[1]) return;
    sus = kit.spec.sus = q;
    const low = Math.min(...def.rear.map((z) => susPoint(def, q, [0, 0, z])[1]));
    const up = Math.max(0, susGap(low) - 0.02 - low);
    if (Math.abs(up - lift) > 0.002) {
      lift = up;
      draw('chassis');
      lights();
    }
    for (const c of [...axle.children]) drop(c);
    const g = part((b: Mb) => axles(b, def.run, q), 38);
    if (mat !== solidMat()) g.traverse((k) => { const m = k as THREE.Mesh; if (m.isMesh && m.material === solidMat()) m.material = mat; });
    axle.add(g);
    if (!o.held) for (const c of [chassis, cab, ...(halo ? [halo] : [])]) susPose(c, def, q);
  };
  const lights = () => {
    if (halo) { halo.geometry.dispose(); (halo.material as THREE.Material).dispose(); halo.removeFromParent(); }
    kit.lamps = [...own.chassis, ...own.bed, ...own.cab];
    halo = halos(kit.lamps);
    root.add(halo);
    if (!o.held) susPose(halo, def, sus);
    kit.night(dark);
  };

  const wheels = [def.front, ...def.rear].flatMap((z, i) => [1, -1].map((s) => {
    const w = new THREE.Group();
    w.position.set(s * (i ? def.xr : def.xf), def.r, z);
    w.userData.s = s;
    root.add(w);
    return { o: w as THREE.Object3D, steer: !i };
  }));
  const torn = wheels.map(() => false);
  const hot: (ReturnType<typeof hotDrum> | null)[] = wheels.map(() => null);
  const roll = (only = -1) => {
    for (const [i, w] of wheels.entries()) {
      if (only >= 0 && i !== only) continue;
      w.o.clear();
      const q = truckWheel((cur.pneu?.id ?? 'estrada') as TyreModel, (cur.roda?.id ?? 'aco') as RimModel, !w.steer, mat, def.r, (cur.porca?.id ?? 'sext') as NutModel, torn[i]);
      const d = hot[i];
      if (d) q.add(d.mesh);
      if (w.o.userData.s < 0) q.rotation.y = Math.PI;
      w.o.add(q);
    }
  };
  const kit: Kit = {
    root, cab, chassis, axle, wheels, def, hoses: def.hose ? new Hoses(def.hose) : null, lamps: [], skins: [], plates: [],
    sus: (h) => setSus(h),
    spec: { chassis: spec.chassis, parts: {} },
    set: (s, p) => kit.apply({ [s]: p }),
    apply(parts) {
      const ch = new Set<KitGroup>();
      for (const s of SLOTS) {
        if (!(s in parts)) continue;
        const q = clean(s, parts[s]);
        if (same(q, cur[s])) continue;
        cur[s] = q;
        kit.spec.parts[s] = q;
        ch.add(s === 'roda' || s === 'pneu' || s === 'porca' ? 'rodas' : ON_CAB.has(s) ? 'cab' : 'chassis');
      }
      if (ch.has('cab') || ('carroceria' in parts && ch.has('chassis') && def.hose)) draw('cab');
      if (ch.has('chassis')) draw('chassis');
      if (ch.has('rodas')) roll();
      if (ch.has('cab') || ch.has('chassis')) lights();
      return ch.size ? [...ch] : null;
    },
    where(s) {
      const at = socketOf(def, s);
      if (!at) return new THREE.Vector3(def.xf, def.r, def.front);
      const p: P3 = [at.at[0], at.at[1] + (at.h ?? 0) / 2, at.front && !at.at[2] ? at.front.z : at.at[2]];
      return new THREE.Vector3(...p);
    },
    heat(i, k) {
      const w = wheels[i];
      if (!w || (!hot[i] && k < 0.2)) return;
      if (!hot[i]) w.o.children[0]?.add((hot[i] = hotDrum(!w.steer)).mesh);
      hot[i]!.set(k);
    },
    burst(i, on) {
      if (!wheels[i] || torn[i] === on) return;
      torn[i] = on;
      roll(i);
    },
    tip(k) { now.tip = k; moves(); },
    gate(k) { now.gate = k; moves(); },
    fill(k) { now.fill = k; moves(); },
    night(k) {
      dark = k;
      if (!halo) return;
      halo.visible = k > 0.01;
      (halo.material as THREE.ShaderMaterial).uniforms.uK.value = k;
    },
    dispose() {
      drop(mesh.cab);
      kit.hoses?.dispose();
      drop(mesh.chassis);
      for (const d of hot) d?.dispose();
      for (const g of [...bed.children]) drop(g);
      for (const c of [...axle.children]) drop(c);
      if (halo) { halo.geometry.dispose(); (halo.material as THREE.Material).dispose(); }
    },
  };
  if (kit.hoses) chassis.add(kit.hoses.mesh);
  for (const s of SLOTS) kit.spec.parts[s] = cur[s] = clean(s, (spec.parts ?? STOCK)[s]);
  draw('cab');
  draw('chassis');
  roll();
  lights();
  setSus(spec.sus ?? [0, 0], true);
  if (o.inside !== false) cab.add(part((b) => def.inside(b), 14, 0.3));
  // presos no quadro e na cabine: acompanham a suspensão
  if (def.king) anchor(chassis, 'kingpin', def.king);
  anchor(cab, 'eye', def.eye);
  anchor(cab, 'steer', def.steer);
  def.hooks.front.forEach((p, i) => anchor(chassis, i ? `hook_front_${i + 1}` : 'hook_front', p));
  def.hooks.rear.forEach((p, i) => anchor(chassis, i ? `hook_rear_${i + 1}` : 'hook_rear', p));
  return kit;
}
