/* ============================================================
 *  NATUREZA — DERRUBADA: o corte de árvore inteiro em cima de uma `Forest`.
 *
 *    const F = new Felling(scene, forest, { height });
 *    F.cut(id, bites, side, k);      // árvore em pé sendo cortada (k = 0..1 do serviço): amassa no ponto e vai pendendo
 *    F.fell(id, key, bites, a, on);  // parte no corte: toco fica, copa cai para `a` (mundo). on = false: já nasce deitada
 *    F.biteLog(key, along, d);       // machadada no tronco caído
 *    F.clear(key);                   // virou toras
 *    F.stumps(ids);                  // tocos do mapa (os antigos são instanciados por modelo)
 *    F.update(dt);
 *
 *  Ângulos de golpe e de queda são do MUNDO (atan2(x, z)); alturas em metros acima do pé da árvore.
 *  Cuida só do desenho: quem decide golpe, queda e toras é a regra de cada jogo.
 * ============================================================ */
import * as THREE from 'three';
import { bendMat, ChopTree, fallAngle, groundPlane, treeStump, trunkAxis, type BendMat, type Bite } from './chop';
import type { Forest } from './forest';
import type { WindOpts } from './wind';

export interface FellingO {
  height: (x: number, z: number) => number;
  /** o mesmo vento da mata */
  wind?: WindOpts;
  shadow?: boolean;
  /** tocos com o corte exato (os outros usam o toco padrão do modelo) */
  keep?: number;
  /** altura do corte padrão (malha, escala 1) */
  cutY?: number;
  /** bateu no chão: ponto e tamanho */
  onLand?: (x: number, y: number, z: number, len: number, key: number) => void;
}
interface Cut {
  c: ChopTree;
  m: THREE.Group;
  b: BendMat;
  /** já inclinada, alvo e velocidade */
  lean: number;
  to: number;
  v: number;
  side: number;
  sig: string;
}
export interface LogRest {
  id: number;
  m: THREE.Group;
  /** pé do corte (mundo), direção e tamanho */
  x: number;
  y: number;
  z: number;
  dx: number;
  dz: number;
  len: number;
  r: number;
  s: number;
  a: number;
}
interface Fallen extends LogRest {
  b: BendMat;
  q0: THREE.Quaternion;
  rot: number;
  ang: number;
  end: number;
  w: number;
  wait: number;
  moving: boolean;
  shake: number;
  /** escorregou do toco para o chão: 0..1 */
  slip: number;
  /** quanto anda para a frente ao escorregar */
  run: number;
  /** altura do pé do tronco no chão */
  y1: number;
  end1: number;
  /** altura do corte na malha */
  y0: number;
  c: ChopTree;
}
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _a = new THREE.Vector3();
const _c = new THREE.Color();

export class Felling {
  private cuts = new Map<number, Cut>();
  readonly logs = new Map<number, Fallen>();
  /** tocos com o corte de verdade: árvore → malha */
  private own = new Map<number, THREE.Mesh>();
  private inst = new Map<number, THREE.InstancedMesh>();
  private pool: BendMat[] = [];
  private cutY: number;

  constructor(private sc: THREE.Object3D, private f: Forest, private o: FellingO) {
    this.cutY = o.cutY ?? 0.8;
  }
  /** compila o material da queda antes da primeira árvore (sem engasgo) */
  warm(r: THREE.WebGLRenderer, cam: THREE.Camera, scene: THREE.Scene): void {
    const c = new ChopTree(this.f.geometryOf(0));
    c.bite({ a: 0, y: this.cutY, d: 0.2 });
    const b = this.mat();
    const g = this.pair(c, b, 0);
    r.compile(g, cam, scene);
    this.unpair(g);
    this.pool.push(b);
    c.dispose();
  }
  private stumpGeo = new Map<number, THREE.BufferGeometry>();
  /** toco padrão do modelo desta árvore, feito uma vez (chamar aos poucos no começo) */
  stumpOf(id: number): THREE.BufferGeometry {
    const k = this.f.field.modelOf(id);
    let g = this.stumpGeo.get(k);
    if (!g) this.stumpGeo.set(k, (g = treeStump(this.f.geometryOf(id), this.cutY)));
    return g;
  }
  private mat(): BendMat {
    const b = this.pool.pop() ?? bendMat(this.o.wind);
    b.ground.value.set(0, 0, -1e3);
    return b;
  }
  /** copa + trecho cortado, com a cor da árvore plantada */
  private pair(c: ChopTree, b: BendMat, id: number): THREE.Group {
    const g = new THREE.Group();
    for (const q of [c.crown, c.geo]) {
      const m = new THREE.InstancedMesh(q, b.mat, 1);
      m.setMatrixAt(0, _m.identity());
      m.setColorAt(0, this.f.field.colorOf(id, _c));
      m.frustumCulled = false;
      m.castShadow = m.receiveShadow = !!this.o.shadow;
      g.add(m);
    }
    this.sc.add(g);
    return g;
  }
  private unpair(g: THREE.Group): void {
    this.sc.remove(g);
    for (const m of g.children) (m as THREE.InstancedMesh).dispose();
  }
  private body(g: THREE.Group, c: ChopTree): void {
    (g.children[1] as THREE.InstancedMesh).geometry = c.geo;
  }
  private pose(id: number): number {
    this.f.field.matrixOf(id, _m).decompose(_p, _q, _s);
    return 2 * Math.atan2(_q.y, _q.w);
  }
  private local(b: Bite, rot: number, s: number): Bite {
    return { a: b.a - rot, y: Math.max(0.16, b.y / s), d: b.d };
  }
  private mesh(g: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = !!this.o.shadow;
    this.sc.add(m);
    return m;
  }

  private ready: { id: number; c: ChopTree; at: string; step: number } | null = null;
  /**
   * A pessoa mirou nesta árvore: monta a malha de corte aos poucos (um pedaço por chamada), para a machadada não travar.
   * `b` = onde o golpe cairia agora. Serve também entre um golpe e outro: adianta o próximo.
   */
  prep(id: number, b: Bite): void {
    const rot = this.pose(id);
    const q = this.cuts.get(id);
    const l = this.local(b, rot, _s.y);
    if (q) {
      const near = q.c.bites.find((v) => Math.abs(v.y - l.y) < 0.14);
      return q.c.prep(near ? { ...near, d: Math.min(0.95, near.d + b.d) } : l);
    }
    const r = this.ready;
    if (!r || r.id !== id) {
      r?.c.dispose();
      this.ready = { id, c: new ChopTree(this.f.geometryOf(id)), at: '', step: 0 };
      return;
    }
    // refaz só quando a mira andou de verdade
    const at = Math.round(l.a / 0.35) + ',' + Math.round(l.y / 0.12);
    if (r.at === at || r.step++ > 40) return;
    r.at = at;
    r.c.prep(l);
  }
  /** idem para o tronco caído */
  prepLog(key: number, along: number, d: number): void {
    const L = this.logs.get(key);
    if (L && !L.moving) L.c.prep(this.logBite(L, along, d));
  }
  /** golpe perto de outro afunda o mesmo corte; o lado de cima do tronco é o oposto da queda */
  private logBite(L: Fallen, along: number, d: number): Bite {
    const y = L.y0 + Math.max(0.35, Math.min((L.len / L.s) * 0.7, (along - L.run) / L.s));
    const near = L.c.bites.find((b) => Math.abs(b.y - y) < 0.22);
    return near ? { ...near, d: Math.min(0.85, Math.max(near.d + 0.12, d)) } : { a: L.a + Math.PI - L.rot, y, d };
  }
  private newChop(id: number): ChopTree {
    const r = this.ready;
    this.ready = null;
    if (r?.id === id) return r.c;
    r?.c.dispose();
    return new ChopTree(this.f.geometryOf(id));
  }
  private peek = { id: -1, w: 0, x: 0, y: 0, z: 0, on: false };
  /**
   * Quem está com o machado na mão mirando a árvore: a folhagem entre a câmera e o ponto do golpe abre.
   * Chamar todo quadro com o ponto (mundo), ou `id` = -1 quando não mira nada.
   */
  look(id: number, x = 0, y = 0, z = 0): void {
    const P = this.peek;
    if (id >= 0 && id !== P.id) {
      this.drop();
      P.id = id;
      P.w = 0;
      if (!this.cuts.has(id)) this.cut(id, [], 0, 0);
    }
    P.on = id >= 0;
    if (P.on) [P.x, P.y, P.z] = [x, y, z];
  }
  /** árvore só mirada, sem golpe nenhum: volta para a floresta */
  private drop(): void {
    const id = this.peek.id;
    this.peek.id = -1;
    const q = id >= 0 ? this.cuts.get(id) : undefined;
    if (!q) return;
    q.b.see.value.w = 0;
    if (q.c.bites.length) return;
    this.uncut(id);
    this.f.setVisible(id, true);
  }
  private updLook(dt: number): void {
    const P = this.peek;
    if (P.id < 0) return;
    P.w += ((P.on ? 0.62 : 0) - P.w) * Math.min(1, dt * 7);
    this.cuts.get(P.id)?.b.see.value.set(P.x, P.y, P.z, P.w);
    if (!P.on && P.w < 0.03) this.drop();
  }
  /** é a árvore que está sendo só olhada (ainda sem golpe)? */
  isLooked(id: number): boolean {
    return id === this.peek.id;
  }
  private trunkLine(b: BendMat, id: number): void {
    this.pose(id);
    const k = _s.y;
    b.trunk.value.forEach((v, i) => {
      const t = this.trunkAt(id, Math.max(0.12, i * 0.5) * k);
      v.set(t.lx, t.lz, t.lr);
    });
    this.pose(id);
  }
  /** árvore em pé levando machadada */
  cut(id: number, bites: Bite[], side: number, k: number): void {
    let q = this.cuts.get(id);
    const sig = bites.map((b) => b.a.toFixed(2) + b.y.toFixed(2) + b.d.toFixed(2)).join();
    if (q && q.sig === sig) return;
    const rot = this.pose(id);
    if (!q) {
      const c = this.newChop(id);
      const b = this.mat();
      const m = this.pair(c, b, id);
      this.pose(id);
      m.position.copy(_p);
      m.quaternion.copy(_q);
      m.scale.copy(_s);
      this.cuts.set(id, (q = { c, m, b, lean: 0, to: 0, v: 0, side, sig }));
      const t = this.trunkAt(id, this.cutY * _s.y);
      this.pose(id);
      b.axis.value.set(t.lx, t.lz, t.lr);
      this.trunkLine(b, id);
      b.clear.value = 1.75;
      b.see.value.w = 0;
      this.f.setVisible(id, false);
    }
    for (const b of bites) q.c.bite(this.local(b, rot, _s.y));
    this.body(q.m, q.c);
    q.sig = sig;
    q.side = side;
    // começa a ceder só depois da metade do corte
    q.to = 0.075 * Math.max(0, k - 0.25) * Math.max(0, k - 0.25) * 1.78;
    q.v += 0.1 + k * 0.16;
  }
  /** árvore que não está mais em corte (rebrotou, saiu do jogo) */
  uncut(id: number): void {
    const q = this.cuts.get(id);
    if (!q) return;
    this.unpair(q.m);
    this.pool.push(q.b);
    q.c.dispose();
    this.cuts.delete(id);
  }
  isCut(id: number): boolean {
    return this.cuts.has(id);
  }
  cutIds(): IterableIterator<number> {
    return this.cuts.keys();
  }

  /** parte no corte mais fundo */
  fell(id: number, key: number, bites: Bite[], a: number, moving: boolean): void {
    if (this.logs.has(key)) return;
    const rot = this.pose(id);
    const q0 = _q.clone();
    const s = _s.y;
    const p0 = _p.clone();
    const had = this.cuts.get(id);
    const c = had?.c ?? this.newChop(id);
    for (const b of bites) c.bite(this.local(b, rot, s));
    const D = c.deepest;
    if (!D) c.bite({ a: a - rot, y: this.cutY, d: 0.9 });
    else if (D.d < 0.9) c.bite({ ...D, d: 0.9 });
    const sp = c.split();
    const lean = had?.lean ?? 0;
    this.f.setVisible(id, false);
    if (had) this.cuts.delete(id);
    if (!sp) {
      if (had) this.unpair(had.m), this.pool.push(had.b);
      return c.dispose();
    }
    this.setOwn(id, sp.stump, p0, q0, s);
    const b = had?.b ?? this.mat();
    b.axis.value.set(sp.pivot.x, sp.pivot.z, sp.r);
    this.trunkLine(b, id);
    b.clear.value = 1.3;
    b.see.value.w = 0;
    const m = had?.m ?? this.pair(c, b, id);
    this.body(m, c);
    m.scale.setScalar(s);
    // gira no corte: as malhas ficam deslocadas dentro do grupo
    for (const k of m.children) k.position.copy(sp.pivot).negate();
    m.position.copy(sp.pivot).multiplyScalar(s).applyQuaternion(q0).add(p0);
    const src = this.f.geometryOf(id);
    if (!src.boundingBox) src.computeBoundingBox();
    const len = (src.boundingBox!.max.y - sp.pivot.y) * s;
    const dx = Math.sin(a);
    const dz = Math.cos(a);
    const { x, y, z } = m.position;
    const end = fallAngle(this.o.height, x, y, z, dx, dz, len, sp.r * s);
    // bate e escorrega do toco: o pé do tronco vai parar no chão, logo adiante
    const run = sp.r * s * 2.3 + 0.12;
    const y1 = this.o.height(x + dx * run, z + dz * run) + sp.r * s * 0.85;
    const end1 = fallAngle(this.o.height, x + dx * run, y1, z + dz * run, dx, dz, len, sp.r * s);
    groundPlane(b.ground.value, this.o.height, x + dx * run, z + dz * run, dx, dz, len);
    const L: Fallen = { id, m, b, x, y, z, dx, dz, a, len, r: sp.r * s, s, q0, rot, ang: moving ? lean : end1, end, w: 0, wait: 0.3, moving, shake: 0, slip: moving ? 0 : 1, run, y1, end1, y0: sp.pivot.y, c };
    this.logs.set(key, L);
    this.slide(L);
    this.aim(L, 0);
  }
  private slide(L: Fallen): void {
    const k = L.slip * L.slip;
    L.m.position.set(L.x + L.dx * L.run * L.slip, L.y + (L.y1 - L.y) * k, L.z + L.dz * L.run * L.slip);
  }
  private aim(L: Fallen, sh: number): void {
    L.m.quaternion.setFromAxisAngle(_a.set(L.dz, 0, -L.dx), L.ang + sh).multiply(L.q0);
  }
  private setOwn(id: number, g: THREE.BufferGeometry, p: THREE.Vector3, q: THREE.Quaternion, s: number): void {
    this.dropOwn(id);
    const m = this.mesh(g, this.f.mat);
    m.position.copy(p);
    m.quaternion.copy(q);
    m.scale.setScalar(s);
    this.own.set(id, m);
    if (this.own.size > (this.o.keep ?? 10)) this.dropOwn(this.own.keys().next().value!);
  }
  private dropOwn(id: number): void {
    const m = this.own.get(id);
    if (!m) return;
    this.sc.remove(m);
    if (!this.keepGeo) {
      m.geometry.dispose();
      this.low.get(id)?.dispose();
      this.low.delete(id);
      this.lowDone.delete(id);
    }
    this.own.delete(id);
  }

  private low = new Map<number, ChopTree>();
  private lowDone = new Set<number>();
  /** machadada no toco; `off` = saiu o pedaço de cima, fica rente ao chão */
  stumpCut(id: number, bites: Bite[], off: boolean): void {
    if (this.lowDone.has(id) || (!bites.length && !off)) return;
    const rot = this.pose(id);
    let c = this.low.get(id);
    if (!c) {
      const m = this.own.get(id);
      this.low.set(id, (c = new ChopTree(m ? m.geometry : this.stumpOf(id), { band: 0.16 })));
    }
    for (const b of bites.length ? bites : [{ a: 0, y: 0.35, d: 0.6 }]) c.bite({ ...this.local(b, rot, _s.y), d: b.d });
    const p = _p.clone();
    const q = _q.clone();
    const s = _s.y;
    let g = c.geo;
    if (off) {
      const sp = c.split();
      if (sp) g = sp.stump;
      this.lowDone.add(id);
      this.low.delete(id);
    }
    this.keepGeo = true;
    this.setOwn(id, g, p, q, s);
    this.keepGeo = false;
    if (off) c.dispose();
  }
  private keepGeo = false;
  /** faz o toco padrão deste modelo se faltar; true = fez agora */
  needStump(id: number): boolean {
    if (this.stumpGeo.has(this.f.field.modelOf(id))) return false;
    this.stumpOf(id);
    return true;
  }
  /** machadada no tronco caído, a `along` metros do corte; d = fundura 0..1 */
  biteLog(key: number, along: number, d: number): void {
    const L = this.logs.get(key);
    if (!L) return;
    L.shake = 0.25;
    L.c.bite(this.logBite(L, along, d));
    this.body(L.m, L.c);
  }
  /** o tronco virou toras */
  clear(key: number): void {
    const L = this.logs.get(key);
    if (!L) return;
    this.unpair(L.m);
    L.c.dispose();
    this.pool.push(L.b);
    this.logs.delete(key);
  }

  private axes = new Map<number, { x: number; z: number; r: number }[]>();
  /** meio e raio do tronco (mundo) a `y` metros do pé da árvore */
  trunkAt(id: number, y: number): { x: number; z: number; r: number; lx: number; lz: number; lr: number } {
    const k = this.f.field.modelOf(id);
    let A = this.axes.get(k);
    if (!A) this.axes.set(k, (A = trunkAxis(this.f.geometryOf(id), 1.8, 0.15)));
    const rot = this.pose(id);
    const t = Math.max(0, Math.min(A.length - 1.001, y / _s.y / 0.15 - 1));
    const i = Math.floor(t);
    const f = t - i;
    const b = A[Math.min(A.length - 1, i + 1)];
    const lx = A[i].x + (b.x - A[i].x) * f;
    const lz = A[i].z + (b.z - A[i].z) * f;
    const lr = A[i].r + (b.r - A[i].r) * f;
    const x = lx * _s.x;
    const z = lz * _s.x;
    return { lx, lz, lr, x: _p.x + x * Math.cos(rot) + z * Math.sin(rot), z: _p.z - x * Math.sin(rot) + z * Math.cos(rot), r: lr * _s.x };
  }

  /** todos os tocos do mapa (chamar quando mudar) */
  stumps(ids: number[]): void {
    const on = new Set(ids);
    for (const id of [...this.own.keys()]) if (!on.has(id)) this.dropOwn(id);
    const by = new Map<number, number[]>();
    for (const id of ids) {
      if (this.own.has(id)) continue;
      const k = this.f.field.modelOf(id);
      const l = by.get(k);
      if (l) l.push(id);
      else by.set(k, [id]);
    }
    for (const [k, im] of this.inst) if (!by.has(k)) im.count = 0;
    for (const [k, l] of by) {
      let im = this.inst.get(k);
      if (!im || im.instanceMatrix.count < l.length) {
        const g = this.stumpOf(l[0]);
        if (im) this.sc.remove(im), im.dispose();
        im = new THREE.InstancedMesh(g, this.f.mat, l.length + 8);
        im.castShadow = im.receiveShadow = !!this.o.shadow;
        im.frustumCulled = false;
        this.inst.set(k, im);
        this.sc.add(im);
      }
      l.forEach((id, i) => im!.setMatrixAt(i, this.f.field.matrixOf(id, _m)));
      im.count = l.length;
      im.instanceMatrix.needsUpdate = true;
    }
  }

  update(dt: number): void {
    this.updLook(dt);
    for (const [id, q] of this.cuts) {
      if (Math.abs(q.v) < 1e-4 && Math.abs(q.lean - q.to) < 1e-4) continue;
      q.v += ((q.to - q.lean) * 160 - q.v * 7) * Math.min(dt, 0.033);
      q.lean += q.v * Math.min(dt, 0.033);
      this.pose(id);
      q.m.quaternion.setFromAxisAngle(_a.set(Math.cos(q.side), 0, -Math.sin(q.side)), q.lean).multiply(_q);
    }
    for (const [key, L] of this.logs) {
      if (L.shake > 0) {
        L.shake = Math.max(0, L.shake - dt);
        this.aim(L, L.shake > 0 ? Math.sin(L.shake * 70) * 0.012 : 0);
      }
      if (!L.moving) continue;
      if (L.wait > 0) {
        // range e cede devagar antes de soltar
        L.wait -= dt;
        L.ang += dt * 0.12;
        this.aim(L, Math.sin(L.wait * 60) * 0.006);
        continue;
      }
      const h = Math.min(dt, 0.05);
      if (L.slip > 0) {
        L.slip = Math.min(1, L.slip + h * 3.2);
        L.ang = L.end + (L.end1 - L.end) * L.slip * L.slip;
        this.slide(L);
        this.aim(L, Math.sin(L.slip * Math.PI) * 0.02);
        if (L.slip >= 1) L.moving = false;
        continue;
      }
      L.w += (Math.sin(L.ang) * 7.4 * Math.min(1.4, 4.2 / L.len) + 0.35) * h;
      L.ang += L.w * h;
      if (L.ang >= L.end) {
        L.ang = L.end;
        if (L.w > 0.6) {
          if (L.w > 1.2) this.o.onLand?.(L.x + L.dx * L.len * 0.6, L.y, L.z + L.dz * L.len * 0.6, L.len, key);
          // os galhos amortecem: quica pouco
          L.w *= -0.2;
        } else L.slip = 1e-3;
      }
      this.aim(L, 0);
    }
  }
  dispose(): void {
    this.ready?.c.dispose();
    for (const k of [...this.logs.keys()]) this.clear(k);
    for (const k of [...this.cuts.keys()]) this.uncut(k);
    for (const k of [...this.own.keys()]) this.dropOwn(k);
    for (const im of this.inst.values()) this.sc.remove(im), im.dispose();
    for (const g of this.stumpGeo.values()) g.dispose();
    for (const b of this.pool) b.mat.dispose();
  }
}
