/* ============================================================
 *  A GRANDE VIAGEM — o que se mexe, desenhado: cavalo, prancha com rampas que desdobram, escavadeira,
 *  picape do companheiro, gente a pé, cabo do guincho com gancho e âncora, ponte de toras (cada tora balança,
 *  racha e cai), guindaste com cintas. Só lê a simulação (sim.ts); modelos em ../models e src/3d/model/rig.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../../core/quality';
import { BlobShadows, windTime } from '../../../3d/nature';
import { Cable, type Vehicle } from '../../../3d/vehicle';
import { geom } from '../../../3d/model/mb';
import { solidMat } from '../../../3d/model/mats';
import { buildHook, buildLog, buildStake, Chain, point, Rope } from '../../../3d/model/rig';
import { buildExcavator, buildPickup, buildWorker, EXC, linkBucket, PICK, wheelMesh, type Ram, type WorkerParts } from '../models';
import { buildSemi } from '../models/semi';
import { buildLowboy } from '../models/trailers';
import { buildCraneTruck, CRANE, type CraneParts, type CraneState } from '../models/crane';
import { beam } from '../rp/sky';
import { type Journey, PARK_Z, RAMP } from './sim';
import { LOW_COM, LOW_LEN, PICK_SPEC, SEMI_COM } from './specs';

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _u = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _s = new THREE.Vector3(1, 1, 1);
const _e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);

/** 1ª malha (a mais completa) de um grupo de peças com nível de detalhe */
function firstGeo(o: THREE.Object3D): THREE.BufferGeometry {
  let g: THREE.BufferGeometry | null = null;
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!g && m.isMesh) g = m.geometry;
  });
  return g!;
}

export class Rigs {
  readonly semi = buildSemi(0xc2261c);
  readonly low = buildLowboy(LOW_LEN);
  readonly exc = buildExcavator();
  readonly pick: ReturnType<typeof buildPickup> | null = null;
  private pw: THREE.Mesh[] = [];
  readonly man: WorkerParts;
  private walk = 0;
  private fold: THREE.Object3D[] = [];
  // guincho
  private cable = new Cable(22);
  private rope = new Rope(22, 0.018, 6);
  private rp: THREE.Vector3[] = Array.from({ length: 22 }, () => new THREE.Vector3());
  private hook = buildHook(1.15);
  private stake = buildStake();
  private strap: THREE.Mesh;
  private onRope = false;
  private snap = 0;
  // correntes da carga
  private chains: Chain[] = [];
  // ponte
  private logs: THREE.InstancedMesh[] = [];
  private frame = new THREE.Group();
  // guindaste
  crane: CraneParts | null = null;
  private cs: CraneState = { swing: 0, luff: 0.9, ext: 0.3, rope: 4, out: [0, 0, 0, 0], down: [0, 0, 0, 0] };
  /** caminhão do Tio Guincho parado à vista (0 = longe) */
  private uncleAt = false;
  // medidor do barro
  private dots: THREE.InstancedMesh;
  private dotC = new THREE.Color();
  private mark: THREE.Mesh;
  readonly beams = new THREE.Group();
  private shade: BlobShadows;

  constructor(
    private J: Journey,
    private scene: THREE.Scene,
    readonly tier: Tier,
    shirt: number,
  ) {
    scene.add(this.semi.root, this.low.root, this.exc.body);
    for (const g of [this.semi.root, this.low.root, this.exc.body]) g.rotation.order = 'YXZ';
    for (const sx of [1, -1]) {
      const b = beam(11, 2.4);
      b.position.set(sx * 0.95, 1, 5.95);
      this.beams.add(b);
    }
    this.semi.root.add(this.beams);
    this.low.legs.position.y = 0.42;
    // rampa em dois lances: a metade de baixo vem dobrada atrás da de cima
    this.low.ramps.forEach((r, i) => {
      r.position.x = i ? -RAMP.x : RAMP.x;
      const h = r.clone(true);
      h.position.set(0, 1.5, 0.07);
      h.rotation.set(0, 0, 0);
      r.add(h);
      this.fold.push(h);
    });
    if (J.pick) {
      const p = (this.pick = buildPickup());
      p.heap.visible = false;
      scene.add(p.body);
      for (const w of PICK_SPEC.wheels) {
        const m = wheelMesh(w.r, PICK.look.w, PICK.look.rim, PICK.look.style);
        m.position.set(Math.sign(w.x) * PICK.look.x, w.y, w.z);
        p.body.add(m);
        this.pw.push(m as unknown as THREE.Mesh);
      }
    }
    this.man = buildWorker(shirt);
    this.man.barrow.visible = this.man.shovel.visible = this.man.bucket.visible = false;
    scene.add(this.man.root);
    // cinta de proteção da árvore
    this.strap = new THREE.Mesh(geom((b) => b.use([0.9, 0, 0, 0.05], 0xf07a1c).lathe([[1.0, -0.07], [1.06, -0.07], [1.06, 0.07], [1.0, 0.07]], 'y', 0, 0, 0, 18), 0), solidMat());
    this.rope.visible = this.hook.visible = this.stake.root.visible = this.strap.visible = false;
    scene.add(this.rope, this.hook, this.stake.root, this.strap);
    for (let i = 0; i < 4; i++) {
      const c = new Chain(60, 2.3);
      this.low.root.add(c);
      this.chains.push(c);
    }
    this.bridge();
    const dg = new THREE.RingGeometry(0.16, 0.36, 20).rotateX(-Math.PI / 2);
    this.dots = new THREE.InstancedMesh(dg, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false, depthTest: false }), J.spots.length);
    this.dots.renderOrder = 6;
    this.dots.frustumCulled = false;
    this.dots.visible = false;
    for (let i = 0; i < J.spots.length; i++) this.dots.setColorAt(i, this.dotC.set(0xff4030));
    this.mark = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.85, 20).rotateX(Math.PI), new THREE.MeshLambertMaterial({ color: 0xffc21a, emissive: 0xb07000 }));
    this.mark.visible = false;
    scene.add(this.dots, this.mark);
    this.shade = new BlobShadows(scene, 24, 0.8);
  }

  /* ------------------------------ ponte ------------------------------ */
  private bridge(): void {
    const B = this.J.bridge;
    const len = B.hw * 2 + 0.5;
    const n = B.n;
    for (let k = 0; k < 3; k++) {
      const g = firstGeo(buildLog(len, B.r * 1.04, k + 3));
      const im = new THREE.InstancedMesh(g, solidMat(), Math.ceil(n / 3) + 1);
      im.frustumCulled = false;
      im.castShadow = im.receiveShadow = this.tier >= 3;
      this.logs.push(im);
      this.scene.add(im);
    }
    // longarinas, cavaletes, corrimão de corda: referencial no meio da ponte, z ao longo
    const L = B.L;
    const y = (t: number) => B.base(t) - (B.y0 + B.y1) / 2 - ((t - 0.5) * (B.y1 - B.y0));
    const mesh = new THREE.Mesh(
      geom((b) => {
        const W: [number, number, number, number] = [0.95, 0, 0.12, 0.12];
        for (const x of [-1.5, 0, 1.5]) {
          b.use(W, 0x6e4e34);
          for (let i = 0; i < 8; i++) {
            const a = i / 8;
            const c = (i + 1) / 8;
            b.bar([x, y(a) - 0.23, (a - 0.5) * (L + 1.4)], [x, y(c) - 0.23, (c - 0.5) * (L + 1.4)], 0.2, 11);
          }
        }
        // encontros: pilha de toras deitadas em cada barranco
        for (const s of [1, -1])
          for (let r = 0; r < 4; r++) b.use(W, r & 1 ? 0x7a583a : 0x65472f).bar([-2.9 + r * 0.12, -0.62 - r * 0.36, s * (L / 2 + 0.1 + r * 0.14)], [2.9 - r * 0.1, -0.62 - r * 0.36, s * (L / 2 + 0.1 + r * 0.14)], 0.2, 11);
        // moirões e cordas
        for (const x of [-1, 1]) {
          const X = x * (B.hw + 0.42);
          const N = 6;
          for (let i = 0; i <= N; i++) {
            const t = i / N;
            const z = (t - 0.5) * L;
            b.use(W, 0x7d5a3c).bar([X, y(t) - 0.5, z], [X + x * 0.05, y(t) + 1.12, z], 0.075, 9);
            if (i === N) continue;
            for (const h of [1.0, 0.56])
              for (let k = 0; k < 5; k++) {
                const f = (q: number): [number, number, number] => {
                  const u = t + q / N;
                  return [X + x * 0.03, y(u) + h - 0.16 * 4 * q * (1 - q), (u - 0.5) * L];
                };
                b.use([0.95, 0, 0.05, 0.05], 0xb79a62).bar(f(k / 5), f((k + 1) / 5), 0.022, 6);
              }
          }
          // amarração de corda nas pontas das toras
          b.use([0.95, 0, 0.05, 0.05], 0xa98c58);
          for (let i = 0; i < 24; i++) {
            const t = (i + 0.5) / 24;
            b.bar([x * (B.hw - 0.15), y(t) + 0.44, (t - 0.5) * L], [x * (B.hw - 0.02), y(t) + 0.44, (t + 0.03 - 0.5) * L], 0.024, 6);
          }
        }
      }, 0),
      solidMat(),
    );
    mesh.receiveShadow = this.tier >= 3;
    this.frame.add(mesh);
    this.frame.position.set((B.ax + B.bx) / 2, (B.y0 + B.y1) / 2, (B.az + B.bz) / 2);
    this.frame.rotation.set(-Math.atan2(B.y1 - B.y0, L), Math.atan2(B.ux, B.uz), 0, 'YXZ');
    this.scene.add(this.frame);
  }
  private bridgeSync(): void {
    const B = this.J.bridge;
    const yaw = Math.atan2(B.ux, B.uz) + Math.PI / 2;
    const at = [0, 0, 0];
    for (let i = 0; i < B.n; i++) {
      const g = B.logs[i];
      const im = this.logs[i % 3];
      const t = (i + 0.5) / B.n;
      const a = (i + 0.5) * B.pitch;
      const m = 4 * t * (1 - t);
      let y = B.logTop(i, 0) - B.r;
      let tl = -(B.sway * m + g.tilt);
      let gone = false;
      if (g.hp <= 0) {
        y += g.fall;
        tl += g.fall * 0.22;
        gone = g.fall < -2.6 && !(y > 9.35);
      }
      // cor da tora: racha → escurece
      _q.setFromAxisAngle(UP, yaw);
      _q2.setFromEuler(_e.set(-tl, 0, g.roll + i * 1.7, 'XYZ'));
      _q.multiply(_q2);
      _m.compose(_v.set(B.ax + B.ux * a, gone ? 9.12 : y, B.az + B.uz * a), _q, _s.set(1, 1, 1));
      im.setMatrixAt(at[i % 3]++, _m);
    }
    this.logs.forEach((im, k) => {
      im.count = at[k];
      im.instanceMatrix.needsUpdate = true;
    });
    this.frame.rotation.z = -B.sway * 0.7;
  }

  /* ------------------------------ veículos ------------------------------ */
  private put(o: THREE.Object3D, v: Vehicle, cy = 0, cz = 0): void {
    o.quaternion.copy(v.q);
    o.position.set(0, -cy, -cz).applyQuaternion(v.q).add(v.pos);
  }
  private wheels(v: Vehicle, list: THREE.Object3D[], n: number, com: { y: number }): void {
    // modelo: lado esquerdo inteiro, depois o direito · física: eixo por eixo
    for (let i = 0; i < list.length; i++) {
      const side = i < n ? 0 : 1;
      const k = (i % n) * 2 + side;
      const w = v.spec.wheels[k];
      const o = list[i];
      o.position.y = w.y - v.susp[k] + com.y;
      o.rotation.set(v.spin[k], w.steer ? -v.input.steer * v.spec.steerMax * w.steer : 0, 0, 'YXZ');
    }
  }
  poseArm(): void {
    const D = this.J.dig;
    const p = this.exc;
    p.house.rotation.y = D.swing;
    p.boom.rotation.x = -D.boomA;
    p.arm.rotation.x = D.armA;
    p.bucket.rotation.x = D.bucketA;
    p.body.updateMatrixWorld(true);
    const pin = (cyl: Ram, par: THREE.Object3D, ax: number, ay: number, az: number, other: THREE.Object3D, bx: number, by: number, bz: number) => {
      _v.set(bx, by, bz);
      other.localToWorld(_v);
      par.worldToLocal(_v);
      cyl.set(ax, ay, az, _v.x, _v.y, _v.z);
    };
    const [[hy, hz], [by, bz]] = EXC.boomPin;
    const [[ay, az], [ry, rz]] = EXC.armPin;
    pin(p.cylBoom, p.house, 0, hy, hz, p.boom, 0, by, bz);
    pin(p.cylArm, p.boom, 0, ay, az, p.arm, 0, ry, rz);
    const [qy, qz] = linkBucket(p, D.bucketA);
    p.cylBucket.set(0, EXC.bucketPin[0], EXC.bucketPin[1], 0, qy, qz);
    const sp = this.J.exc.spin;
    p.track.set((sp[0] + sp[1] + sp[2]) / 3, (sp[3] + sp[4] + sp[5]) / 3);
    p.heap.visible = D.vol > 0.03;
    p.heap.scale.setScalar(0.5 + Math.min(1, D.vol / D.cap) * 0.6);
  }
  /** prancha: modelo e física na mesma ordem (eixo por eixo) */
  private lowWheels(): void {
    const v = this.J.low;
    this.low.wheels.forEach((o, i) => {
      o.position.y = v.spec.wheels[i].y - v.susp[i] + LOW_COM.y;
      o.rotation.x = v.spin[i];
    });
  }
  private lowSync(): void {
    const J = this.J;
    this.put(this.low.root, J.low, LOW_COM.y, LOW_COM.z);
    this.lowWheels();
    const k = J.rampK * J.rampK * (3 - 2 * J.rampK);
    this.low.ramps.forEach((r, i) => {
      r.rotation.x = -Math.PI / 2 - J.rampA;
      this.fold[i].rotation.x = Math.PI * (1 - k) * 0.985;
    });
    this.low.load.visible = false;
    // correntes: dos cantos da esteira até as argolas da borda
    const on = J.loaded;
    this.chains.forEach((c, i) => {
      if (c.visible !== on || !c.userData.ok) {
        c.visible = on;
        c.userData.ok = true;
        const sx = i & 1 ? -1 : 1;
        const sz = i & 2 ? -1 : 1;
        c.lay([_v.set(sx * 0.78, 1.3, PARK_Z + sz * 1.95).clone(), _w.set(sx * 1.32, 0.86, PARK_Z + sz * 3.1).clone()]);
      }
    });
  }

  /* ------------------------------ guincho ------------------------------ */
  private winch(dt: number): void {
    const J = this.J;
    const w = J.winch;
    const on = !!w.end;
    if (on !== this.onRope) {
      this.onRope = on;
      this.rope.visible = this.hook.visible = on;
      const e = w.end;
      this.strap.visible = on && e!.kind === 'tree';
      this.stake.root.visible = on && e!.kind === 'stake';
      if (on) {
        this.semi.root.updateMatrixWorld(true);
        (point(this.semi.root, 'hook_front') ?? this.semi.root).getWorldPosition(_v);
        this.cable.reset(_v, e!.pos);
        this.snap = 0;
        const yaw = Math.atan2(J.semi.pos.x - e!.pos.x, J.semi.pos.z - e!.pos.z);
        if (e!.kind === 'stake') {
          this.stake.root.position.copy(e!.pos).setY(J.g.heightAt(e!.pos.x, e!.pos.z));
          this.stake.root.rotation.set(0, yaw, 0);
        } else {
          const p = J.map.props.find((q) => q.id === e!.ref);
          const r = p ? p.r + 0.02 : 0.3;
          this.strap.scale.set(r, 1, r);
          this.strap.position.copy(e!.pos);
          this.strap.userData.r = r;
        }
      }
    }
    if (!on) return;
    const e = w.end!;
    (point(this.semi.root, 'hook_front') ?? this.semi.root).getWorldPosition(_v);
    this.snap = Math.min(1, this.snap + dt / 0.5);
    _w.copy(e.pos);
    _u.subVectors(_v, _w).normalize();
    if (e.kind === 'stake') {
      this.stake.pose(this.snap);
      (point(this.stake.root, 'eye') ?? this.stake.root).getWorldPosition(_w);
    } else _w.addScaledVector(_u, (this.strap.userData.r as number) + 0.1);
    this.cable.step(Math.min(dt, 1 / 30), _v, _w, w.tension > 3000 ? 0 : _v.distanceTo(_w) * 1.012, (x, z) => J.g.heightAt(x, z));
    // cabo esticado treme com a força
    const sh = w.tension > 40000 ? Math.sin(performance.now() * 0.06) * 0.012 * Math.min(1, w.stress) : 0;
    for (let i = 0; i < 22; i++) this.rp[i].set(this.cable.p[i * 3], this.cable.p[i * 3 + 1] + sh * Math.sin((i / 21) * Math.PI), this.cable.p[i * 3 + 2]);
    this.rope.lay(this.rp);
    this.hook.position.copy(_w);
    this.hook.quaternion.setFromUnitVectors(_v.set(0, 1, 0), _u);
  }

  /* ------------------------------ guindaste ------------------------------ */
  private craneSync(): void {
    const J = this.J;
    const on = J.craneOn || this.uncleAt;
    if (!on) {
      if (this.crane) this.crane.root.visible = false;
      return;
    }
    const P = (this.crane ??= this.newCrane());
    P.root.visible = true;
    if (!J.craneOn) return;
    const C = J.crane;
    const tz = CRANE.turret[2];
    P.root.position.set(C.pos.x - Math.sin(C.yaw) * tz, C.pos.y, C.pos.z - Math.cos(C.yaw) * tz);
    P.root.rotation.set(0, C.yaw, 0);
    P.root.updateMatrixWorld(true);
    const s = this.cs;
    s.swing = C.swing;
    s.luff = C.luff;
    s.ext = (C.ext - CRANE.reach0) / (CRANE.ext * 3);
    s.rope = C.rope;
    const o = Math.min(1, C.legs * 2);
    const d = Math.max(0, C.legs * 2 - 1);
    for (let i = 0; i < 4; i++) {
      s.out[i] = o;
      s.down[i] = d + C.sink[i] * 2;
    }
    _m.copy(P.root.matrixWorld).invert();
    P.pose(s, _v.copy(C.hook).setY(C.hook.y + 0.6).applyMatrix4(_m));
    P.sling(C.slings.map((q) => q.v.toWorld(q.at, new THREE.Vector3()).applyMatrix4(_m)));
  }
  private newCrane(): CraneParts {
    const c = buildCraneTruck(0xe0701c);
    this.scene.add(c.root);
    return c;
  }
  /** Tio Guincho encosta ao lado do caminhão enquanto a tela escurece */
  uncle(on: boolean): void {
    this.uncleAt = on;
    if (!on) return;
    const J = this.J;
    const P = (this.crane ??= this.newCrane());
    const p = J.map.road.at(J.s + 15, [0, 0, 0, 0]);
    P.root.position.set(p[0], J.g.heightAt(p[0], p[2]), p[2]);
    P.root.rotation.set(0, p[3], 0);
    P.root.updateMatrixWorld(true);
    for (let i = 0; i < 4; i++) this.cs.out[i] = this.cs.down[i] = 0;
    this.cs.swing = Math.PI;
    this.cs.luff = 0;
    this.cs.ext = 0;
    this.cs.rope = CRANE.ropeMin;
    P.pose(this.cs);
    P.sling([]);
  }

  /* ------------------------------ por quadro ------------------------------ */
  sync(dt: number, inCab: boolean): void {
    const J = this.J;
    this.put(this.semi.root, J.semi, SEMI_COM.y, SEMI_COM.z);
    this.wheels(J.semi, this.semi.wheels.map((w) => w.o), 3, SEMI_COM);
    this.lowSync();
    this.put(this.exc.body, J.exc);
    this.poseArm();
    if (this.pick && J.pick) {
      this.put(this.pick.body, J.pick);
      this.pw.forEach((m, i) => {
        const w = PICK_SPEC.wheels[i];
        m.position.y = w.y - J.pick!.susp[i];
        m.rotation.set(J.pick!.spin[i], -J.pick!.input.steer * PICK_SPEC.steerMax * w.steer, 0, 'YXZ');
      });
    }
    this.semi.root.updateMatrixWorld(true);
    this.winch(dt);
    this.craneSync();
    this.bridgeSync();
    // a pé
    const f = J.foot;
    const foot = J.seat === 'foot';
    this.man.root.visible = foot && !inCab;
    if (foot) {
      this.man.root.position.set(f.x, f.y, f.z);
      this.man.root.rotation.y = f.yaw;
      this.walk += f.v * dt * 2.6;
      const sw = Math.sin(this.walk) * Math.min(1, f.v * 0.5) * 0.7;
      this.man.legL.rotation.x = sw;
      this.man.legR.rotation.x = -sw;
      this.man.armL.rotation.x = -sw * 0.8;
      this.man.armR.rotation.x = sw * 0.8;
    }
    // medidor do barro
    const show = J.seat === 'exc' && !J.mudOk && J.nearMud;
    this.dots.visible = show;
    if (show) {
      J.spots.forEach((p, i) => {
        const y = J.g.heightAt(p.x, p.z) + J.g.waterAt(p.x, p.z) + 0.1;
        const k = i === J.spot ? 1.25 + Math.sin(windTime.value * 7) * 0.22 : 0.85;
        _m.compose(_v.set(p.x, y, p.z), _q.identity(), _s.set(k, 1, k));
        this.dots.setMatrixAt(i, _m);
        this.dots.setColorAt(i, this.dotC.set(p.k > 0.5 ? 0x4be04a : p.k > 0.25 ? 0xffc21a : 0xff4030));
      });
      this.dots.instanceMatrix.needsUpdate = true;
      if (this.dots.instanceColor) this.dots.instanceColor.needsUpdate = true;
    }
    _s.set(1, 1, 1);
    // seta que pula em cima do alvo (porta do veículo, prancha)
    const g = J.goal;
    const mk = !inCab && (g.kind === 'exc' || g.kind === 'semi' || g.kind === 'load' || g.kind === 'rescue') && !J.uncleT;
    this.mark.visible = mk;
    if (mk) {
      const hy = g.kind === 'load' || g.kind === 'semi' || g.kind === 'rescue' ? 4.6 : 3.2;
      this.mark.position.set(g.x, J.g.heightAt(g.x, g.z) + hy + Math.abs(Math.sin(performance.now() * 0.004)) * 0.5, g.z);
      this.mark.rotation.y += dt * 2;
    }
    this.shades();
  }
  private shades(): void {
    const im = this.shade.mesh;
    let n = 0;
    const J = this.J;
    const put = (v: Vehicle, w: number, l: number, dz: number, dy: number) => {
      const h = v.pos.y - dy - J.g.heightAt(v.pos.x, v.pos.z);
      if (h > 2.4 || n >= im.instanceMatrix.count) return;
      _u.set(0, -dy + 0.1, dz).applyQuaternion(v.q).add(v.pos);
      im.setMatrixAt(n++, _m.compose(_u, v.q, _s.set(w, 1, l)));
    };
    put(J.semi, 4.4, 9.6, -0.4, SEMI_COM.y);
    put(J.semi, 3.4, 8, -0.4, SEMI_COM.y);
    put(J.low, 4.2, LOW_LEN + 5, 1.4, LOW_COM.y);
    put(J.low, 3.2, LOW_LEN + 3, 1.4, LOW_COM.y);
    if (!J.loaded) {
      put(J.exc, 4.4, 6.2, 0, 1.02);
      put(J.exc, 3.4, 5, 0, 1.02);
    }
    if (J.pick) put(J.pick, 2.7, 6, 0, 0.72);
    if (J.seat === 'foot') {
      const f = J.foot;
      im.setMatrixAt(n++, _m.compose(_u.set(f.x, f.y + 0.05, f.z), _q.identity(), _s.set(1.2, 1, 1.2)));
    }
    _s.set(1, 1, 1);
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
  }
  dispose(): void {
    this.shade.dispose();
  }
}
