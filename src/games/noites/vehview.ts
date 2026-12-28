/* ============================================================
 *  NOITES — vista das máquinas (a partir do espelho leve do Sim: igual no host e no convidado):
 *  uma MachineView por máquina, toras na carga e no chão, facho dos faróis, cabo do guincho,
 *  fumaça, poeira e serragem.
 * ============================================================ */
import * as THREE from 'three';
import type { Particles } from '../../3d/common/particles';
import { PARTS } from '../../3d/builder';
import { centre } from '../../3d/builder/spec';
import { MachineView } from '../../3d/builder/mesh';
import { G, PB, vcMat } from './models';
import type { Sim, VehView } from './sim';
import { info, vPoint, vYaw } from './vehicles';

const TAU = Math.PI * 2;
interface VM {
  m: MachineView;
  dk: string;
  /** posição já suavizada: 7 números por corpo */
  b: number[];
  beams: THREE.Mesh[];
  spin: number;
  smoke: number;
}
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _a = new THREE.Quaternion();
const _b = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3();
const FWD = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);

/** facho: cone que some para a ponta e para as bordas */
function beamGeo(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1.7, 0.1, 7, 18, 6, true);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, 3.5);
  const p = g.getAttribute('position');
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const k = Math.pow(1 - Math.min(1, p.getZ(i) / 7), 1.6);
    c.set([k, k * 0.92, k * 0.7], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

export class VehiclesView {
  private ms = new Map<number, VM>();
  private logs: THREE.InstancedMesh;
  private loose: THREE.InstancedMesh;
  private ropes: THREE.InstancedMesh;
  private beam = beamGeo();
  private beamMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  private t = 0;

  constructor(
    private scene: THREE.Scene,
    private sim: Sim,
    private parts: Particles,
  ) {
    const geo = new PB().add(G.cyl12, '#8a5228', 0, 0, 0, 0.32, 1.35, 0.32).add(G.cyl12, '#f3d9a8', 0, 0.68, 0, 0.28, 0.01, 0.28).add(G.cyl12, '#f3d9a8', 0, -0.68, 0, 0.28, 0.01, 0.28).geo();
    const mk = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => {
      const o = new THREE.InstancedMesh(g, m, n);
      o.count = 0;
      o.frustumCulled = false;
      scene.add(o);
      return o;
    };
    this.logs = mk(geo, vcMat(), 96);
    this.logs.castShadow = true;
    this.loose = mk(geo, vcMat(), 60);
    this.ropes = mk(new THREE.CylinderGeometry(0.035, 0.035, 1, 6), new THREE.MeshLambertMaterial({ color: 0x2b2a28 }), 6);
  }

  /** posição suavizada de uma máquina (câmera e bonecos usam a mesma) */
  smooth(id: number): number[] | null {
    return this.ms.get(id)?.b ?? null;
  }

  update(dt: number, dark: number, cam: THREE.Vector3): void {
    this.t += dt;
    const s = this.sim;
    const seen = new Set<number>();
    let li = 0;
    let ri = 0;
    for (const v of s.vehView) {
      const d = s.designs.get(v.dk);
      if (!d) continue;
      seen.add(v.id);
      let q = this.ms.get(v.id);
      if (!q || q.dk !== v.dk) {
        if (q) this.drop(q);
        const m = new MachineView(d, info(d).spec);
        this.scene.add(m.group);
        q = { m, dk: v.dk, b: [...v.b], beams: [], spin: 0, smoke: 0 };
        for (const l of m.spec.lamps.slice(0, 2)) {
          const c = new THREE.Mesh(this.beam, this.beamMat);
          c.position.set(l.p[0], l.p[1] + 0.05, l.p[2]);
          c.quaternion.setFromUnitVectors(FWD, _v.set(l.dir[0], l.dir[1] - 0.09, l.dir[2]).normalize());
          m.nodes[l.body].add(c);
          q.beams.push(c);
        }
        this.ms.set(v.id, q);
      }
      this.follow(q, v, dt);
      const M = q.m;
      const dist = cam.distanceTo(_v.set(v.x, v.y, v.z));
      M.group.visible = dist < 130;
      if (!M.group.visible) continue;
      M.byDist(dist);
      q.spin += v.speed * dt;
      M.spec.wheels.forEach((w, i) => (M.spin[i] = (q!.spin / w.r) % TAU));
      M.steer = v.steer;
      M.pose();
      const on = (i: number) => this.isOn(v, M, i);
      M.run(dt, on);
      for (const c of q.beams) c.visible = dark > 0.3 && !!v.driver && dist < 60;
      this.fx(q, v, dt, dist, on);
      // toras: 4 por camada, atravessadas na caçamba
      let left = v.logs;
      for (const c of M.spec.cargo) {
        const n = Math.min(left, c.cap);
        left -= n;
        const row = Math.max(2, Math.floor((c.size[2] - 0.15) / 0.33));
        const k = c.body * 7;
        _a.set(q.b[k + 3], q.b[k + 4], q.b[k + 5], q.b[k + 6]);
        _b.setFromAxisAngle(UP, c.yaw);
        for (let i = 0; i < n && li < 96; i++) {
          const y = Math.floor(i / row);
          const z = (i % row) - (row - 1) / 2 + (y % 2) * 0.25;
          _w.set((((i * 7) % 5) - 2) * 0.02, -c.size[1] / 2 + 0.26 + y * 0.28, z * 0.33).applyQuaternion(_b);
          vPoint(q.b, c.body, [c.p[0] + _w.x, c.p[1] + _w.y, c.p[2] + _w.z], _v);
          _s.set(1, Math.min(1, (c.size[0] - 0.2) / 1.36), 1);
          this.logs.setMatrixAt(li++, _m.compose(_v, _LQ.copy(_a).multiply(_b).multiply(SIDE), _s));
        }
      }
      // cabo do guincho
      if (v.rope && ri < 6) {
        const i = d.parts.findIndex((p) => PARTS[p.k].fn === 'winch');
        if (i >= 0) {
          vPoint(q.b, d.parts[i].b, centre(d.parts[i]), _v);
          _w.set(v.rope[0], v.rope[1], v.rope[2]).sub(_v);
          const L = _w.length();
          _LQ.setFromUnitVectors(UP, _w.multiplyScalar(1 / (L || 1)));
          this.ropes.setMatrixAt(ri++, _m.compose(_v.addScaledVector(_w, L / 2), _LQ, _s.set(1, L, 1)));
        }
      }
    }
    for (const [o, n] of [[this.logs, li], [this.ropes, ri]] as const) {
      o.count = n;
      o.instanceMatrix.needsUpdate = true;
    }
    for (const [id, q] of this.ms)
      if (!seen.has(id)) {
        this.drop(q);
        this.ms.delete(id);
      }
    let lo = 0;
    for (const l of s.looseView) {
      if (lo >= 60) break;
      this.loose.setMatrixAt(lo++, _m.compose(_v.set(l.x, s.w.height(l.x, l.z) + 0.16, l.z), _LQ.setFromAxisAngle(UP, l.id).multiply(SIDE), _s.set(1, 1, 1)));
    }
    this.loose.count = lo;
    this.loose.instanceMatrix.needsUpdate = true;
  }
  private isOn(v: VehView, M: MachineView, part: number): boolean {
    return M.spec.actions.some((a) => v.on.includes(a.id) && a.parts.includes(part));
  }
  /** instantâneos chegam ~12/s no convidado: suaviza cada corpo */
  private follow(q: VM, v: VehView, dt: number): void {
    const jump = Math.hypot(q.b[0] - v.b[0], q.b[2] - v.b[2]) > 6;
    const k = jump ? 1 : 1 - Math.exp(-dt * 18);
    for (let i = 0; i < q.m.nodes.length; i++) {
      const o = i * 7;
      for (let a = 0; a < 3; a++) q.b[o + a] += (v.b[o + a] - q.b[o + a]) * k;
      _a.set(q.b[o + 3], q.b[o + 4], q.b[o + 5], q.b[o + 6]).slerp(_b.set(v.b[o + 3], v.b[o + 4], v.b[o + 5], v.b[o + 6]), k).normalize();
      q.b[o + 3] = _a.x;
      q.b[o + 4] = _a.y;
      q.b[o + 5] = _a.z;
      q.b[o + 6] = _a.w;
      q.m.nodes[i].position.set(q.b[o], q.b[o + 1], q.b[o + 2]);
      q.m.nodes[i].quaternion.copy(_a);
    }
  }
  private fx(q: VM, v: VehView, dt: number, dist: number, on: (i: number) => boolean): void {
    if (dist > 45) return;
    q.smoke -= dt;
    const P = this.parts;
    const r = Math.random;
    const d = q.m.design;
    if (q.smoke <= 0) {
      q.smoke = 0.11;
      if (v.driver && q.m.spec.energy !== 'none' && q.m.spec.energy !== 'battery') {
        const i = d.parts.findIndex((p) => PARTS[p.k].fn === 'engine');
        if (i >= 0) {
          vPoint(q.b, d.parts[i].b, centre(d.parts[i]), _v);
          const coal = q.m.spec.energy === 'coal';
          P.emit(_v.x, _v.y + (coal ? 0.8 : 0.35), _v.z, (r() - 0.5) * 0.3, 0.7 + r() * 0.5, (r() - 0.5) * 0.3, { tile: 2, color: coal ? '#55525c' : '#b8b8c0', life: coal ? 1.4 : 0.7, size: coal ? 0.22 : 0.12, grow: 0.35 });
        }
      }
      // poeira atrás das rodas
      if (Math.abs(v.speed) > 3) {
        const w = q.m.spec.wheels[(r() * q.m.spec.wheels.length) | 0];
        vPoint(q.b, w.body, [w.p[0], w.p[1] - w.r, w.p[2]], _v);
        P.emit(_v.x, _v.y + 0.12, _v.z, (r() - 0.5) * 0.8, 0.5 + r() * 0.5, (r() - 0.5) * 0.8, { tile: 2, color: '#a08a68', life: 0.8, size: 0.2, grow: 0.6 });
      }
    }
    d.parts.forEach((p, i) => {
      const fn = PARTS[p.k].fn;
      if (fn === 'turbo' && on(i)) {
        vPoint(q.b, p.b, centre(p), _v);
        const y = vYaw(q.b, p.b);
        P.emit(_v.x - Math.sin(y) * 0.5, _v.y, _v.z - Math.cos(y) * 0.5, -Math.sin(y) * 5 + (r() - 0.5), (r() - 0.5) * 0.6, -Math.cos(y) * 5 + (r() - 0.5), { tile: 2, color: r() < 0.5 ? '#ffd24a' : '#ff7a2a', life: 0.35, size: 0.3, grow: 0.3 });
      }
    });
  }
  private drop(q: VM): void {
    q.m.dispose();
  }
  /** chamadas de desenho e máquinas na tela (medição) */
  stats(): { n: number; calls: number } {
    let calls = 0;
    for (const q of this.ms.values()) if (q.m.group.visible) calls += q.m.calls();
    return { n: this.ms.size, calls };
  }
}
const SIDE = new THREE.Quaternion().setFromAxisAngle(FWD, Math.PI / 2);
const _LQ = new THREE.Quaternion();
