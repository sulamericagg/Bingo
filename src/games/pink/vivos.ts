/* ============================================================
 *  BLOOP PINK — o que se mexe na loja por causa de alguém:
 *  · porta da geladeira, tampa do freezer e gaveta do caixa abrem quando usam;
 *  · compras do cliente andam na esteira, passam no leitor e vão para a sacola;
 *  · cliente leva cestinha (com o que já pegou) e sai com a sacola na mão;
 *  · névoa do borrifo (uma nuvem de gotinhas por vez, uma chamada só).
 *  Só desenho: nada aqui muda estoque, preço ou regra. Quem está longe não é montado.
 * ============================================================ */
import * as THREE from 'three';
import { isGrocery } from './brand';
import { artePlane, arteMat } from './arte';
import type { Product } from './catalog';
import { SHAPE_DIM } from './data';
import type { FurnModel } from './furniture';
import type { Kit } from './mats';
import { buildBasket } from './moveis';
import type { Walker } from './npc';
import { productMesh } from './products';
import { Builder, rbox } from './shapes';

interface FurnLike {
  sv: { k: string; x: number; z: number; r: number };
  model: FurnModel;
  g: THREE.Group;
}
interface Door {
  k: number;
  hold: number;
}
interface Belt {
  who: unknown;
  items: { o: THREE.Group; x: number; hw: number; out: number }[];
  done: number;
  run: number;
}
interface Hand {
  o: THREE.Object3D;
  n: number;
  kind: 'basket' | 'bag';
  fill: THREE.Group;
}
interface Puff {
  p: THREE.Points;
  v: Float32Array;
  t: number;
  life: number;
}
/** leitor do caixa (x local) e ponta da esteira */
const SCAN = -0.17;
const BELT0 = 0.09;

export class Vivos {
  private doors = new Map<FurnLike, Door>();
  private belts = new Map<FurnLike, Belt>();
  private hands = new Map<Walker, Hand>();
  private puffs: Puff[] = [];
  private held: { o: THREE.Group; w: Walker; t: number }[] = [];
  private proto = new Map<string, THREE.Group>();
  private mist: THREE.CanvasTexture | null = null;
  constructor(
    private kit: Kit,
    private scene: THREE.Object3D,
    private onOpen: (f: FurnLike) => void = () => {},
  ) {}

  /** alguém está usando: abre e segura por `s` segundos */
  use(f: FurnLike, s = 0.7): void {
    if (!f.model.open) return;
    let d = this.doors.get(f);
    if (!d) this.doors.set(f, (d = { k: 0, hold: 0 }));
    if (d.k < 0.02 && d.hold <= 0) this.onOpen(f);
    d.hold = Math.max(d.hold, s);
  }

  private lasers: { m: THREE.Mesh; t: number }[] = [];
  /** o leitor acende vermelho quando o produto cruza o vidro */
  scan(f: FurnLike): void {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff3a2a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.set(SCAN, 0.9795, 0.02);
    f.g.add(m);
    this.lasers.push({ m, t: 0 });
  }

  /** compras na esteira: `done` = quantas já passaram no leitor (null = ninguém) */
  belt(f: FurnLike, who: unknown, basket: Product[], done: number): void {
    if (!f.model.belt) return;
    let b = this.belts.get(f);
    if (b && b.who !== who) {
      for (const i of b.items) i.o.removeFromParent();
      this.belts.delete(f);
      b = undefined;
    }
    if (!who) return;
    if (!b) {
      b = { who, items: [], done: 0, run: 0 };
      let x = BELT0;
      // fila em cima da lona; o que não cabe entra depois (fica no fim, escondido)
      for (const p of basket.slice(0, 14)) {
        const [w, , d] = SHAPE_DIM[p.shape];
        const o = productMesh(this.kit, p, { q: this.kit.tier >= 2 ? 1 : 0 });
        const hw = Math.min(0.12, Math.max(w, 0.05) / 2);
        x += hw;
        o.position.set(x, 0.986, 0.02 + (d < 0.16 ? Math.sin(x * 40) * 0.05 : 0));
        o.rotation.y = Math.sin(x * 23) * 0.5;
        f.g.add(o);
        b.items.push({ o, x, hw, out: -1 });
        x += hw + 0.025;
      }
      this.belts.set(f, b);
    }
    while (b.done < done && b.done < b.items.length) b.items[b.done++].out = 0;
  }

  /** névoa saindo de um ponto do mundo na direção `dir` */
  spray(at: THREE.Vector3, dir: THREE.Vector3, color: string): void {
    const n = [24, 40, 64, 90][Math.min(3, this.kit.tier)];
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3);
    const v = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos.set([at.x, at.y, at.z], i * 3);
      const s = 0.5 + Math.random() * 1.1;
      v[i * 3] = (dir.x + (Math.random() - 0.5) * 0.7) * s;
      v[i * 3 + 1] = (dir.y + (Math.random() - 0.4) * 0.6) * s;
      v[i * 3 + 2] = (dir.z + (Math.random() - 0.5) * 0.7) * s;
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.mist ??= this.kit.track(mistTex());
    const m = new THREE.PointsMaterial({ map: this.mist, color: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.35), size: 0.05, transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true });
    const p = new THREE.Points(g, m);
    p.frustumCulled = false;
    p.renderOrder = 5;
    this.scene.add(p);
    this.puffs.push({ p, v, t: 0, life: 1.5 });
  }

  /** o cliente segura um produto na mão (provador) */
  hold(w: Walker, p: Product, s = 1.4): void {
    for (const h of this.held) if (h.w === w) h.t = 0;
    const o = productMesh(this.kit, p, { q: 1 });
    this.scene.add(o);
    this.held.push({ o, w, t: s });
  }

  /** o que o cliente leva: cestinha com as compras, ou a sacola na saída */
  carry(w: Walker, kind: 'basket' | 'bag' | null, basket: Product[], near: boolean): void {
    let h = this.hands.get(w);
    if (!kind || !near || (h && h.kind !== kind)) {
      if (h) {
        h.o.removeFromParent();
        this.hands.delete(w);
        h = undefined;
      }
      if (!kind || !near) return;
    }
    if (!h) {
      const o = this.model(kind);
      const fill = new THREE.Group();
      o.add(fill);
      this.scene.add(o);
      this.hands.set(w, (h = { o, n: -1, kind, fill }));
    }
    if (kind === 'basket' && h.n !== basket.length && this.kit.tier >= 1) {
      h.n = basket.length;
      h.fill.clear();
      basket.slice(-5).forEach((p, i) => {
        const [a, b, d] = SHAPE_DIM[p.shape];
        const m = productMesh(this.kit, p, { q: 0 });
        const s = Math.min(1, 0.2 / Math.max(a, d));
        m.scale.setScalar(s);
        m.position.set(((i % 3) - 1) * 0.115, 0.016, i < 3 ? 0.05 : -0.06);
        if (b * s > 0.24) m.rotation.x = -0.5;
        m.rotation.y = i * 1.3;
        h!.fill.add(m);
      });
    }
    // na mão direita, balançando com o passo
    const s = Math.sin(w.yaw);
    const c = Math.cos(w.yaw);
    const step = Math.sin(performance.now() * 0.009) * Math.min(1, w.vel) * 0.05;
    h.o.position.set(w.x - c * 0.44 + s * 0.12, (kind === 'bag' ? 0.13 : 0.2) + Math.abs(step) * 0.3, w.z + s * 0.44 + c * 0.12);
    h.o.rotation.set(step * 1.4, w.yaw + Math.PI / 2, 0, 'YXZ');
  }
  private model(kind: 'basket' | 'bag'): THREE.Group {
    const key = kind + isGrocery();
    let g = this.proto.get(key);
    if (!g) {
      g = kind === 'basket' ? buildBasket(this.kit, 'a', true) : bagModel(this.kit);
      this.proto.set(key, g);
    }
    return g.clone();
  }
  forget(w: Walker): void {
    this.hands.get(w)?.o.removeFromParent();
    this.hands.delete(w);
  }

  update(dt: number, furn: readonly unknown[]): void {
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const l = this.lasers[i];
      l.t += dt;
      (l.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, Math.sin(Math.min(1, l.t / 0.36) * Math.PI)) * 0.9;
      if (l.t < 0.36) continue;
      l.m.removeFromParent();
      l.m.geometry.dispose();
      (l.m.material as THREE.Material).dispose();
      this.lasers.splice(i, 1);
    }
    for (const [f, d] of this.doors) {
      const want = d.hold > 0 ? 1 : 0;
      d.hold -= dt;
      const old = d.k;
      d.k += (want - d.k) * Math.min(1, dt * (want ? 7 : 4.5));
      if (Math.abs(want - d.k) < 0.004) d.k = want;
      if (d.k !== old) f.model.open!(d.k);
      if (!furn.includes(f)) this.doors.delete(f);
    }
    for (const [f, b] of this.belts) {
      if (!furn.includes(f)) {
        this.belts.delete(f);
        continue;
      }
      // fila anda até o próximo encostar no leitor
      const next = b.items.find((i) => i.out < 0);
      const gap = next ? Math.max(0, next.x - next.hw - BELT0) : 0;
      const mv = Math.min(gap, dt * 0.55);
      if (mv > 0) {
        b.run += mv;
        f.model.belt!(b.run);
      }
      for (const i of b.items) {
        if (i.out < 0) {
          i.x -= mv;
          i.o.position.x = i.x;
          i.o.visible = i.x < 0.33 + 0.36;
          continue;
        }
        // passa no leitor e pula para a sacola
        i.out += dt / 0.55;
        const k = Math.min(1, i.out);
        i.o.visible = k < 1;
        const a = Math.min(1, k * 1.7);
        const c = Math.max(0, k - 0.58) / 0.42;
        i.o.position.x = i.x + (SCAN - i.x) * a * a * (3 - 2 * a) - c * 0.24;
        i.o.position.y = 0.986 + Math.sin(a * Math.PI) * 0.05 + Math.sin(c * Math.PI) * 0.12;
        i.o.scale.setScalar(1 - c * c * 0.85);
      }
    }
    for (let i = this.held.length - 1; i >= 0; i--) {
      const h = this.held[i];
      h.t -= dt;
      const s = Math.sin(h.w.yaw);
      const c = Math.cos(h.w.yaw);
      h.o.position.set(h.w.x + s * 0.4 - c * 0.16, 0.5 + Math.min(1, h.t * 5) * 0.12, h.w.z + c * 0.4 + s * 0.16);
      h.o.rotation.y = h.w.yaw;
      if (h.t <= 0) {
        h.o.removeFromParent();
        this.held.splice(i, 1);
      }
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const f = this.puffs[i];
      f.t += dt;
      const k = f.t / f.life;
      const m = f.p.material as THREE.PointsMaterial;
      if (k >= 1) {
        f.p.removeFromParent();
        f.p.geometry.dispose();
        m.dispose();
        this.puffs.splice(i, 1);
        continue;
      }
      const a = f.p.geometry.getAttribute('position') as THREE.BufferAttribute;
      const p = a.array as Float32Array;
      const drag = Math.max(0, 1 - dt * 3.2);
      for (let q = 0; q < p.length; q++) {
        p[q] += f.v[q] * dt;
        f.v[q] *= drag;
        if (q % 3 === 1) f.v[q] -= dt * 0.12;
      }
      a.needsUpdate = true;
      m.size = 0.05 + k * 0.14;
      m.opacity = 0.55 * (1 - k) * (1 - k);
    }
  }
  dispose(): void {
    for (const f of this.puffs) {
      f.p.geometry.dispose();
      (f.p.material as THREE.Material).dispose();
    }
    for (const h of this.hands.values()) h.o.removeFromParent();
    this.hands.clear();
    this.puffs = [];
  }
}

function mistTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

/** sacola da loja: papel com dobra, marca e alças de cordão (origem na base) */
export function bagModel(kit: Kit): THREE.Group {
  const b = new Builder();
  const gro = isGrocery();
  const paper = gro ? kit.plain('bagKraft', '#d9b07a', 0.85, 0, { envK: 0.3 }) : kit.plain('bagPink', '#ffd9e8', 0.55, 0, { envK: 0.5 });
  const dk = gro ? kit.plain('bagKraftD', '#b98d58', 0.9, 0, { envK: 0.3 }) : kit.plain('bagPinkD', '#f29ac0', 0.6, 0, { envK: 0.4 });
  const w = 0.27;
  const h = 0.3;
  const d = 0.13;
  // quatro lados, com o fole lateral vincado para dentro
  for (const s of [-1, 1]) {
    b.add(rbox(w, h, 0.006, 0.002, 1), paper, 0, h / 2, (s * d) / 2);
    for (const k of [-1, 1]) b.add(rbox(0.004, h, d / 2 + 0.004, 0.001, 1), dk, s * (w / 2 - 0.007), h / 2, (k * d) / 4, 0, s * k * 0.2, 0);
    b.add(rbox(w + 0.002, 0.03, 0.008, 0.002, 1), dk, 0, h - 0.015, (s * d) / 2);
  }
  b.add(rbox(w - 0.01, 0.006, d - 0.01, 0.002, 1), dk, 0, 0.004, 0);
  const rope = gro ? dk : kit.plain('gold', '#d6ad6a', 0.26, 1, { envK: 1.2 });
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([-0.06, -0.055, -0.03, 0.03, 0.055, 0.06].map((x, i) => new THREE.Vector3(x, h - 0.02 + [0, 0.06, 0.105, 0.105, 0.06, 0][i], (s * d) / 2 - s * Math.min(i, 5 - i) * 0.018)));
    b.add(new THREE.TubeGeometry(c, 14, 0.004, 5), rope);
    b.add(artePlane('front', 0.2, 0.0503), arteMat(kit), 0, h * 0.5, s * (d / 2 + 0.0042), 0, s > 0 ? 0 : Math.PI, 0);
  }
  return b.build({ shadow: kit.tier >= 3 });
}
