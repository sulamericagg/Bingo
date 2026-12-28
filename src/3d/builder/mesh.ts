/* ============================================================
 *  MONTAR MÁQUINAS — a máquina na tela: cada corpo vira UMA malha sólida (+ vidro), rodas iguais
 *  viram um lote só, e só o que gira à parte (haste do pistão, serra, dedos da garra) é separado.
 *  60 peças = 3 a 8 chamadas de desenho. Três níveis de detalhe pela distância.
 * ============================================================ */
import * as THREE from 'three';
import { lod } from '../model/level';
import { Mb } from '../model/mb';
import { S, solidMat } from '../model/mats';
import { K, wheelMesh } from '../model/parts';
import { drawPart } from './draw';
import { def, type Design, type Part } from './design';
import type { Machine } from './machine';
import { PAINT, PARTS, U } from './parts';
import { analyze, centre, qOf, type Spec } from './spec';

export type Lvl = 0 | 1 | 2;
const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _r = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);

/** desenha a peça no lugar dela no projeto */
function put(b: Mb, p: Part, half: 'all' | 'base' | 'top'): void {
  const c = centre(p);
  _e.setFromQuaternion(_q.set(...qOf(p)));
  b.at(c[0], c[1], c[2], () => drawPart(b, p.k, p.c, p.ch, half), _e.x, _e.y, _e.z);
}

/* ---------------- geometrias comuns ---------------- */
const WG = new Map<string, THREE.BufferGeometry>();
/** pneu + aro no nível pedido (largura de uma célula) */
export function wheelGeom(k: number, c: number, lvl: Lvl): THREE.BufferGeometry {
  const l = Math.max(lvl, lod()) as Lvl;
  const key = k + '/' + c + '/' + l;
  let g = WG.get(key);
  if (!g) {
    const d = PARTS[k];
    const grp = wheelMesh(d.r!, U * 0.92, PAINT[c] || (d.id === 'rodag' ? 0xf0b429 : 0xd6dade), d.id === 'roda' ? 'steel' : d.id === 'rodag' ? 'truck' : 'alloy');
    const L = grp.children[0] as THREE.LOD;
    const lv = L.levels[Math.min(L.levels.length - 1, l - lod())];
    g = (lv.object.children[0] as THREE.Mesh).geometry;
    WG.set(key, g);
  }
  return g;
}
const EX = new Map<string, THREE.BufferGeometry>();
function extra(id: 'rod' | 'blade' | 'open' | 'shut'): THREE.BufferGeometry {
  let g = EX.get(id);
  if (g) return g;
  const b = new Mb(lod() === 1 ? 1 : 0);
  if (id === 'rod') b.use(S.chrome, K.chrome).cyl(0.075, 1, 'y', 0, 0.5, 0, 14, 0);
  else if (id === 'blade') {
    const n = 20;
    const pts: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      pts.push([Math.cos(a) * 0.4, Math.sin(a) * 0.4], [Math.cos(a + 0.2) * 0.34, Math.sin(a + 0.2) * 0.34]);
    }
    b.use(S.worn, 0xd4d9de).plan(pts, 0.02, 0, 0, 0, 0.004);
    b.use(S.paint, K.red).cyl(0.13, 0.05, 'y', 0, 0, 0, 16, 0.01);
    for (let i = 0; i < 4; i++) b.use(S.iron, K.charD).cyl(0.035, 0.026, 'y', Math.cos(i * 1.57) * 0.23, 0, Math.sin(i * 1.57) * 0.23, 10, 0);
  } else {
    const o = id === 'open' ? 1 : 0;
    for (let i = 0; i < 3; i++)
      b.at(0, 0, 0, () => {
        b.use(S.steel, K.steel).tube([[0, -0.02, 0.08], [0, 0.08, 0.17 + o * 0.12], [0, 0.24, 0.17 + o * 0.16], [0, 0.36, 0.03 + o * 0.17]], 0.034, 8, 4);
        b.use(S.iron, K.charD).cyl(0.045, 0.1, 'x', 0, 0, 0.085, 10, 0.008);
      }, 0, (i / 3) * Math.PI * 2, 0);
  }
  g = b.geometry();
  EX.set(id, g);
  return g;
}

/* ---------------- peça solta (editor, bandeja, sombra) ---------------- */
const PG = new Map<string, { solid: THREE.BufferGeometry; rest: THREE.Object3D[] }>();
/** objeto de uma peça inteira, centrado em 0 e sem giro; geometria dividida entre peças iguais */
export function partObject(k: number, c: number, ch = 0): THREE.Group {
  const key = [k, c, PARTS[k].fn === 'button' ? ch : 0, lod()].join();
  let g = PG.get(key);
  if (!g) {
    const b = new Mb(lod());
    drawPart(b, k, c, ch, 'all');
    const o = b.build();
    const s = o.find((q) => (q as THREE.Mesh).material === solidMat()) as THREE.Mesh | undefined;
    PG.set(key, (g = { solid: s ? s.geometry : new THREE.BufferGeometry(), rest: o.filter((q) => q !== s) }));
  }
  const out = new THREE.Group();
  const add = (geo: THREE.BufferGeometry) => {
    const m = new THREE.Mesh(geo, solidMat());
    m.castShadow = m.receiveShadow = true;
    out.add(m);
    return m;
  };
  if (g.solid.getAttribute('position')) add(g.solid);
  for (const o of g.rest) {
    const m = o as THREE.Mesh;
    const n = new THREE.Mesh(m.geometry, m.material);
    n.renderOrder = m.renderOrder;
    out.add(n);
  }
  const fn = PARTS[k].fn;
  if (fn === 'wheel') add(wheelGeom(k, c, 0));
  else if (fn === 'saw') add(extra('blade')).position.set(0, -0.05, 0.08);
  else if (fn === 'claw') add(extra('open')).position.y = -0.02;
  return out;
}

/* ---------------- máquina montada ---------------- */
interface Set1 {
  solid: THREE.BufferGeometry | null;
  rest: THREE.Object3D[];
}
export interface BodyPose {
  p: THREE.Vector3;
  q: THREE.Quaternion;
}
export class MachineView {
  readonly group = new THREE.Group();
  /** um nó por corpo, na origem do projeto */
  readonly nodes: THREE.Group[] = [];
  readonly spec: Spec;
  private lv: (Set1[] | null)[] = [null, null, null];
  private cur: Lvl | -1 = -1;
  private solids: THREE.Mesh[] = [];
  private wheels: { mesh: THREE.InstancedMesh; ids: number[]; k: number; c: number }[] = [];
  private rods: { mesh: THREE.Mesh; j: number }[] = [];
  private blades: THREE.Mesh[] = [];
  private claws: { mesh: THREE.Mesh; part: number }[] = [];
  /** giro de cada roda (rad), curso da mola (m) e volante -1..1: quem chama preenche */
  readonly spin: Float32Array;
  readonly susp: Float32Array;
  steer = 0;
  /** altura do chão da máquina no projeto (para sombra e poeira) */
  readonly low: number;

  constructor(readonly design: Design, spec = analyze(design)) {
    this.spec = spec;
    this.low = spec.min[1];
    for (let i = 0; i < spec.bodies.length; i++) {
      const n = new THREE.Group();
      this.nodes.push(n);
      this.group.add(n);
      const m = new THREE.Mesh(new THREE.BufferGeometry(), solidMat());
      m.castShadow = m.receiveShadow = true;
      n.add(m);
      this.solids.push(m);
    }
    const by = new Map<string, number[]>();
    spec.wheels.forEach((w, i) => {
      const p = design.parts[w.part];
      const key = p.k + ',' + p.c;
      by.set(key, [...(by.get(key) ?? []), i]);
    });
    for (const [key, ids] of by) {
      const [k, c] = key.split(',').map(Number);
      const mesh = new THREE.InstancedMesh(wheelGeom(k, c, 0), solidMat(), ids.length);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.wheels.push({ mesh, ids, k, c });
    }
    this.spin = new Float32Array(spec.wheels.length);
    this.susp = new Float32Array(spec.wheels.length);
    const one = (g: THREE.BufferGeometry, parent: THREE.Object3D) => {
      const m = new THREE.Mesh(g, solidMat());
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    spec.joints.forEach((j, i) => j.type === 'piston' && this.rods.push({ mesh: one(extra('rod'), this.nodes[j.a]), j: i }));
    design.parts.forEach((p, i) => {
      const fn = def(p).fn;
      if (fn !== 'saw' && fn !== 'claw') return;
      const m = one(extra(fn === 'saw' ? 'blade' : 'open'), this.nodes[p.b]);
      const c = centre(p);
      m.quaternion.set(...qOf(p));
      m.position.set(c[0], c[1], c[2]).add(_p.set(0, fn === 'saw' ? -0.05 : -0.02, fn === 'saw' ? 0.08 : 0).applyQuaternion(m.quaternion));
      if (fn === 'saw') this.blades.push(m);
      else this.claws.push({ mesh: m, part: i });
    });
    this.level(0);
    this.rest();
  }

  private build(lvl: Lvl): Set1[] {
    const { design: d, spec } = this;
    const out: Set1[] = [];
    spec.bodies.forEach((_, bi) => {
      const b = new Mb(lvl, 0.16);
      b.mud = { y0: this.low + 0.1, y1: this.low + 1.1, k: 0.62 };
      d.parts.forEach((p, i) => {
        const j = spec.joints.find((q) => q.part === i);
        if (p.b === bi) put(b, p, j && j.b >= 0 ? 'base' : 'all');
        else if (j && j.b === bi) put(b, p, 'top');
      });
      const o = b.build();
      const s = o.find((q) => (q as THREE.Mesh).material === solidMat()) as THREE.Mesh | undefined;
      out.push({ solid: s?.geometry ?? null, rest: o.filter((q) => q !== s) });
    });
    return out;
  }
  /** nível de detalhe: 0 perto, 1 médio, 2 silhueta */
  level(l: Lvl): void {
    l = Math.max(l, lod()) as Lvl;
    if (l === this.cur) return;
    const L = (this.lv[l] ??= this.build(l));
    if (this.cur >= 0) this.lv[this.cur]!.forEach((s, i) => s.rest.forEach((o) => this.nodes[i].remove(o)));
    this.cur = l;
    L.forEach((s, i) => {
      this.solids[i].visible = !!s.solid;
      if (s.solid) this.solids[i].geometry = s.solid;
      s.rest.forEach((o) => this.nodes[i].add(o));
    });
    for (const w of this.wheels) w.mesh.geometry = wheelGeom(w.k, w.c, l);
  }
  /** nível pela distância da câmera (m) */
  byDist(d: number): void {
    const c = this.cur;
    const a = 16 + (c === 0 ? 2 : 0);
    const b = 48 + (c >= 0 && c < 2 ? 4 : 0);
    this.level(d < a ? 0 : d < b ? 1 : 2);
  }
  shadows(on: boolean): void {
    this.group.traverse((o) => ((o as THREE.Mesh).castShadow = on));
  }
  /** todas as juntas no zero: a máquina como foi montada */
  rest(): void {
    for (const n of this.nodes) {
      n.position.set(0, 0, 0);
      n.quaternion.identity();
    }
    this.susp.fill(0);
    this.pose();
  }
  /** copia a posição da física */
  follow(m: Machine): void {
    m.bodies.forEach((b, i) => {
      m.origin(i, this.nodes[i].position);
      this.nodes[i].quaternion.copy(b.v.q);
      b.wheels.forEach((w, k) => {
        this.spin[w] = b.v.spin[k];
        this.susp[w] = b.v.spec.rest - b.v.spec.sag - b.v.susp[k];
      });
    });
    this.steer = m.input.steer / (1 + Math.max(0, Math.abs(m.main.speed) - 3) * 0.07);
    this.pose();
  }
  /** rodas, hastes, serra e garra a partir dos nós (chamar depois de mexer neles) */
  pose(): void {
    const { spec, design: d } = this;
    for (const w of this.wheels) {
      w.ids.forEach((id, n) => {
        const s = spec.wheels[id];
        const node = this.nodes[s.body];
        _q.setFromAxisAngle(UP, -this.steer * 0.6 * s.steer + (s.side < 0 ? Math.PI : 0));
        _r.setFromAxisAngle(_a.set(1, 0, 0), s.side < 0 ? -this.spin[id] : this.spin[id]);
        _q.premultiply(node.quaternion).multiply(_r);
        _p.set(s.p[0], s.p[1] + this.susp[id], s.p[2]).applyQuaternion(node.quaternion).add(node.position);
        w.mesh.setMatrixAt(n, _m.compose(_p, _q, _s));
      });
      w.mesh.instanceMatrix.needsUpdate = true;
    }
    for (const r of this.rods) {
      const j = spec.joints[r.j];
      const A = this.nodes[j.a];
      _a.set(j.at[0], j.at[1], j.at[2]);
      let ext = 0;
      if (j.b >= 0) {
        const B = this.nodes[j.b];
        _b.copy(_a).applyQuaternion(B.quaternion).add(B.position).sub(A.position).applyQuaternion(_q.copy(A.quaternion).conjugate());
        ext = Math.max(0, _b.sub(_a).dot(_p.set(j.axis[0], j.axis[1], j.axis[2])));
      }
      // a haste nasce no fundo da camisa
      r.mesh.quaternion.set(...qOf(d.parts[j.part]));
      r.mesh.position.set(j.at[0] - j.axis[0] * 0.5, j.at[1] - j.axis[1] * 0.5, j.at[2] - j.axis[2] * 0.5);
      r.mesh.scale.set(1, 0.46 + ext, 1);
    }
  }
  /** peças ligadas: serra girando, garra fechada */
  run(dt: number, active: (part: number) => boolean): void {
    const d = this.design;
    let n = 0;
    d.parts.forEach((p, i) => {
      if (def(p).fn === 'saw') {
        const b = this.blades[n++];
        if (active(i)) b.rotateY(dt * 22);
      }
    });
    for (const c of this.claws) c.mesh.geometry = extra(active(c.part) ? 'shut' : 'open');
  }
  /** chamadas de desenho desta máquina agora */
  calls(): number {
    let n = 0;
    this.group.traverse((o) => (o as THREE.Mesh).isMesh && o.visible && n++);
    return n;
  }
  dispose(): void {
    this.group.removeFromParent();
    for (const L of this.lv) if (L) for (const s of L) {
      s.solid?.dispose();
      for (const o of s.rest) (o as THREE.Mesh).geometry.dispose();
    }
    for (const w of this.wheels) w.mesh.dispose();
  }
}
