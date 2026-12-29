/* ============================================================
 *  BLOOP PINK — física leve (cannon-es) para objetos SOLTOS:
 *  caixas no chão/no caminhão, produtos que caíram, sacos de lixo, cacos.
 *  Estáticos = caixas (paredes, móveis, carroceria). Tudo dorme quando para.
 * ============================================================ */
import * as CANNON from 'cannon-es';
import * as THREE from 'three';

export type LooseKind = 'box' | 'item' | 'trash' | 'shard' | 'parcel';
export interface Loose {
  id: number;
  kind: LooseKind;
  body: CANNON.Body;
  mesh: THREE.Object3D;
  /** meia-extensão (m) */
  he: THREE.Vector3;
  /** dados do jogo (produto, quantidade...) */
  data: Record<string, unknown>;
  /** tempo de vida (cacos somem) */
  life?: number;
  /** maior impacto recente (m/s) */
  hit: number;
  /** último lugar em que estava livre (não atravessa parede) */
  last?: THREE.Vector3;
  /** há quanto tempo está quase parado (s) */
  calm?: number;
  /** amassado de coisa mole (mola) */
  soft?: { x: number; v: number };
}

let NEXT = 1;
const _v = new THREE.Vector3();

export class Phys {
  readonly world: CANNON.World;
  readonly items: Loose[] = [];
  private statics: CANNON.Body[] = [];
  private matD: CANNON.Material;
  private matS: CANNON.Material;
  onHit: ((l: Loose, v: number) => void) | null = null;
  constructor() {
    const w = new CANNON.World({ gravity: new CANNON.Vec3(0, -12, 0), allowSleep: true });
    w.broadphase = new CANNON.SAPBroadphase(w);
    (w.solver as CANNON.GSSolver).iterations = 8;
    this.matD = new CANNON.Material('d');
    this.matS = new CANNON.Material('s');
    w.addContactMaterial(new CANNON.ContactMaterial(this.matD, this.matS, { friction: 0.45, restitution: 0.18 }));
    w.addContactMaterial(new CANNON.ContactMaterial(this.matD, this.matD, { friction: 0.5, restitution: 0.1 }));
    const ground = new CANNON.Body({ mass: 0, material: this.matS, shape: new CANNON.Plane() });
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    w.addBody(ground);
    this.world = w;
  }
  /** caixa estática (paredes, móveis); devolve para remover depois */
  addStatic(x: number, y: number, z: number, hx: number, hy: number, hz: number, ry = 0): CANNON.Body {
    const b = new CANNON.Body({ mass: 0, material: this.matS, shape: new CANNON.Box(new CANNON.Vec3(hx, hy, hz)) });
    b.position.set(x, y, z);
    if (ry) b.quaternion.setFromEuler(0, ry, 0);
    this.world.addBody(b);
    this.statics.push(b);
    return b;
  }
  removeStatic(b: CANNON.Body): void {
    this.world.removeBody(b);
    const i = this.statics.indexOf(b);
    if (i >= 0) this.statics.splice(i, 1);
  }
  /** objeto solto com caixa de colisão */
  add(kind: LooseKind, mesh: THREE.Object3D, he: THREE.Vector3, pos: THREE.Vector3, o: { mass?: number; vel?: THREE.Vector3; spin?: number; data?: Record<string, unknown>; ry?: number; life?: number; /** corpo de bolas [raio, x, y, z]: rola e assenta */ balls?: [number, number, number, number][] } = {}): Loose {
    const b = new CANNON.Body({ mass: o.mass ?? 1, material: this.matD, shape: o.balls ? undefined : new CANNON.Box(new CANNON.Vec3(he.x, he.y, he.z)), linearDamping: o.balls ? 0.12 : 0.08, angularDamping: o.balls ? 0.72 : 0.25, allowSleep: true, sleepSpeedLimit: 0.12, sleepTimeLimit: 0.6 });
    for (const [r, x, y, z] of o.balls ?? []) b.addShape(new CANNON.Sphere(r), new CANNON.Vec3(x, y, z));
    b.position.set(pos.x, pos.y, pos.z);
    if (o.ry) b.quaternion.setFromEuler(0, o.ry, 0);
    if (o.vel) b.velocity.set(o.vel.x, o.vel.y, o.vel.z);
    if (o.spin) b.angularVelocity.set((Math.random() - 0.5) * o.spin, (Math.random() - 0.5) * o.spin, (Math.random() - 0.5) * o.spin);
    const l: Loose = { id: NEXT++, kind, body: b, mesh, he: he.clone(), data: o.data ?? {}, life: o.life, hit: 0, soft: o.balls ? { x: 0, v: 0 } : undefined };
    b.addEventListener('collide', (e: { contact: CANNON.ContactEquation }) => {
      const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (v > l.hit) l.hit = v;
      if (v > 1.2) this.onHit?.(l, v);
    });
    this.world.addBody(b);
    this.items.push(l);
    this.sync(l);
    return l;
  }
  remove(l: Loose): void {
    this.world.removeBody(l.body);
    const i = this.items.indexOf(l);
    if (i >= 0) this.items.splice(i, 1);
    // quem estava apoiado nela volta a cair
    const p = l.body.position;
    for (const o of this.items) {
      const q = o.body.position;
      if (o.body.sleepState && q.y > p.y - 0.1 && Math.hypot(q.x - p.x, q.z - p.z) < 0.8) {
        o.body.wakeUp();
        o.calm = 0;
      }
    }
  }
  /** quanto dá para andar de `a` até `b` (0..1) com uma folga `r`, sem encostar em parede ou móvel */
  clear(a: THREE.Vector3, b: THREE.Vector3, r: number): number {
    let best = 1;
    for (const s of this.statics) {
      const h = (s.shapes[0] as CANNON.Box).halfExtents;
      const q = s.quaternion;
      const yaw = 2 * Math.atan2(q.y, q.w);
      const c = Math.cos(yaw);
      const n = Math.sin(yaw);
      const L = (p: THREE.Vector3): [number, number, number] => {
        const x = p.x - s.position.x;
        const z = p.z - s.position.z;
        return [x * c - z * n, p.y - s.position.y, x * n + z * c];
      };
      const A = L(a);
      const B = L(b);
      const H = [h.x + r, h.y + r * 0.6, h.z + r];
      // já encostado nela: vale só a caixa sem folga, para não prender quem está rente à parede
      const inside = A.every((v, i) => Math.abs(v) < H[i]);
      if (inside) {
        H[0] = h.x + 0.02;
        H[1] = h.y;
        H[2] = h.z + 0.02;
      }
      let t0 = 0;
      let t1 = 1;
      let hit = true;
      for (let i = 0; i < 3; i++) {
        const d = B[i] - A[i];
        if (Math.abs(d) < 1e-6) {
          if (Math.abs(A[i]) > H[i]) hit = false;
          continue;
        }
        const u = (-H[i] - A[i]) / d;
        const v = (H[i] - A[i]) / d;
        t0 = Math.max(t0, Math.min(u, v));
        t1 = Math.min(t1, Math.max(u, v));
      }
      if (hit && t0 <= t1) best = Math.min(best, inside ? 0 : Math.max(0, t0 - 0.01));
    }
    return best;
  }
  /** centro dentro de uma parede ou móvel? */
  private solidAt(x: number, y: number, z: number): boolean {
    for (const s of this.statics) {
      const h = (s.shapes[0] as CANNON.Box).halfExtents;
      if (Math.abs(y - s.position.y) > h.y || Math.hypot(x - s.position.x, z - s.position.z) > Math.hypot(h.x, h.z)) continue;
      const yaw = 2 * Math.atan2(s.quaternion.y, s.quaternion.w);
      const dx = x - s.position.x;
      const dz = z - s.position.z;
      if (Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) < h.x - 0.03 && Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) < h.z - 0.03) return true;
    }
    return false;
  }
  /** o que fazer com quem caiu no vazio ou foi parar fora do mapa */
  onLost: ((l: Loose) => void) | null = null;
  /** lugar em que nada pode ficar (atrás da loja, fora da rua) */
  outside: ((x: number, y: number, z: number) => boolean) | null = null;
  private turn = 0;
  private a = new THREE.Vector3();
  /** nada atravessa parede: quem passou volta para o último lugar livre */
  private guard(l: Loose, dt: number): void {
    const p = l.body.position;
    if (l.kind === 'shard') return;
    if (l.body.sleepState !== 2) {
      // pilha tremendo de leve: assenta e dorme (senão 200 caixas empilhadas nunca param)
      const v = l.body.velocity;
      const w = l.body.angularVelocity;
      if (v.lengthSquared() < 0.09 && w.lengthSquared() < 0.8) {
        l.calm = (l.calm ?? 0) + dt;
        if (l.calm > 0.2) {
          v.scale(0.8, v);
          w.scale(0.75, w);
        }
        if (l.calm > 0.7) {
          v.setZero();
          w.setZero();
          l.body.sleep();
        }
      } else l.calm = 0;
      this.a.set(p.x, p.y, p.z);
      l.last ??= this.a.clone();
      const moved = l.last.distanceToSquared(this.a) > 1e-6;
      if (moved && (this.solidAt(p.x, p.y, p.z) || this.clear(l.last, this.a, 0) < 1)) {
        p.set(l.last.x, l.last.y, l.last.z);
        l.body.velocity.set(-l.body.velocity.x * 0.15, Math.min(0, l.body.velocity.y), -l.body.velocity.z * 0.15);
      } else l.last.copy(this.a);
    }
    if (p.y < -1 || !Number.isFinite(p.x + p.y + p.z) || ((l.id + this.turn) % 20 === 0 && (this.outside?.(p.x, p.y, p.z) || this.solidAt(p.x, p.y, p.z)))) {
      l.last = undefined;
      if (this.onLost) this.onLost(l);
      else {
        p.set(0, 1, -2);
        l.body.velocity.setZero();
      }
    }
  }
  private sync(l: Loose): void {
    const p = l.body.position;
    const q = l.body.quaternion;
    l.mesh.position.set(p.x, p.y, p.z);
    l.mesh.quaternion.set(q.x, q.y, q.z, q.w);
  }
  step(dt: number): void {
    this.world.step(1 / 60, Math.min(dt, 0.05), 3);
    this.turn++;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const l = this.items[i];
      this.guard(l, dt);
      this.sync(l);
      // saco mole: amassa quando bate e volta
      if (l.soft) {
        const s = l.soft;
        s.v += Math.min(4, l.hit) * 0.5 * (l.hit > 0.5 ? 1 : 0);
        s.v += -s.x * 260 * Math.min(dt, 0.03);
        s.v *= Math.exp(-dt * 13);
        s.x = Math.max(-0.12, Math.min(0.24, s.x + s.v * Math.min(dt, 0.03)));
        l.mesh.scale.set(1 + s.x * 0.5, 1 - s.x, 1 + s.x * 0.5);
      }
      l.hit *= 0.8;
      if (l.life !== undefined) {
        l.life -= dt;
        if (l.life <= 0) {
          this.remove(l);
          l.mesh.removeFromParent();
        }
      }
    }
  }
  /** o mais perto do raio (centro da tela) dentro de `maxD` */
  pick(ray: THREE.Ray, maxD: number, filter?: (l: Loose) => boolean): Loose | null {
    let best: Loose | null = null;
    let bd = maxD;
    for (const l of this.items) {
      if (filter && !filter(l)) continue;
      _v.copy(l.mesh.position).sub(ray.origin);
      const along = _v.dot(ray.direction);
      if (along < 0 || along > bd) continue;
      const perp = Math.sqrt(Math.max(0, _v.lengthSq() - along * along));
      const r = Math.max(l.he.x, l.he.y, l.he.z) + 0.08;
      if (perp < r) {
        bd = along;
        best = l;
      }
    }
    return best;
  }
  dispose(): void {
    for (const l of [...this.items]) this.remove(l);
    for (const b of [...this.statics]) this.removeStatic(b);
  }
}
