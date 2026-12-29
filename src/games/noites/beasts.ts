/* ============================================================
 *  NOITES · BICHOS — corpo dos inimigos da noite (sim.creatures) e dos lobos da toca (rescue.wolves),
 *  com os bichos de osso de src/3d/creature. Só desenha: posição, vida e bote vêm do sim.
 *   Sombrinha = lobo novo de sombra · Pula-Pula = coelhão · Sombrona = lobo grande
 *   Neblina = cervo de névoa · Rei Sombrão = cervo gigante de coroa de galhos
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { deer, rabbit, wolf, type Quad } from '../../3d/creature';
import { CDEFS, CK } from './data';
import { glowMat } from './models';
import type { Sim } from './sim';

/** espécie, cor da sombra, tamanho sobre o `size` do sim e raio do olho aceso */
const BODY: Record<number, { mk: (t: Tier, look?: string) => Quad; look: string; k: number; r: number }> = {
  [CK.Small]: { mk: wolf, look: '#6a5a92', k: 0.92, r: 0.017 },
  [CK.Hopper]: { mk: rabbit, look: '#5c4a8c', k: 2.6, r: 0.013 },
  [CK.Big]: { mk: wolf, look: '#54467e', k: 0.92, r: 0.018 },
  [CK.Mist]: { mk: deer, look: '#a8a4d8', k: 0.86, r: 0.02 },
  [CK.King]: { mk: deer, look: '#4a3a78', k: 0.62, r: 0.026 },
};

interface Beast {
  q: Quad;
  k: CK;
  yaw: number;
  px: number;
  pz: number;
  base: number;
  seen: boolean;
  /** segundos desde que caiu (−1 = viva) */
  die: number;
  hitT: number;
}
const turn = (from: number, to: number, k: number): number => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

/** bicho de sombra: a pele da espécie tingida e os olhos acesos presos na cabeça */
export function shadowBeast(k: CK, tier: Tier): Quad {
  const D = BODY[k];
  // sem as camadas de pelo: são muitas ao mesmo tempo, à noite
  const q = D.mk(Math.min(tier, 1) as Tier, D.look);
  const mat = q.skin.mat as THREE.MeshPhongMaterial;
  if (k === CK.Mist) {
    mat.transparent = true;
    mat.opacity = 0.62;
  }
  mat.emissive?.set(k === CK.King ? '#22103c' : k === CK.Mist ? '#3a3c66' : '#150c26');
  const head = q.rig.b('head');
  const rest = q.rig.rest[q.rig.i('head')];
  const em = glowMat(k === CK.King ? '#ff7aff' : '#ffe45c');
  const eg = new THREE.SphereGeometry(D.r * 1.35, 10, 8);
  for (const n of ['L', 'R']) {
    const e = new THREE.Mesh(eg, em);
    e.position.subVectors(q.rig.rest[q.rig.i('lid' + n)], rest);
    head.add(e);
  }
  return q;
}

export class Beasts {
  private all = new Map<number, Beast>();
  /** prontos para usar de novo: esqueleto não se monta no meio da noite */
  private pool = new Map<CK, Quad[]>();

  constructor(
    private scene: THREE.Scene,
    private sim: Sim,
    private tier: Tier,
  ) {}

  /** monta antes da noite o corpo de cada espécie que vem (a malha é esculpida fora do quadro) */
  warm(k: CK): void {
    if (this.pool.get(k)?.length) return;
    for (const b of this.all.values()) if (b.k === k) return;
    this.free(k, shadowBeast(k, this.tier));
  }
  private free(k: CK, q: Quad): void {
    q.root.removeFromParent();
    const l = this.pool.get(k) ?? [];
    if (l.length >= 8) return q.dispose();
    l.push(q);
    this.pool.set(k, l);
  }
  /** bote começou (o sim avisa antes de o toque valer) */
  lunge(id: number, len: number): void {
    this.all.get(id)?.q.attack(len);
  }

  update(dt: number, cam: THREE.Vector3): void {
    const s = this.sim;
    this.frame++;
    for (const b of this.all.values()) b.seen = false;
    for (const c of s.creatures) {
      let b = this.all.get(c.id);
      const D = CDEFS[c.k];
      if (!b) {
        const q = this.pool.get(c.k)?.pop() ?? shadowBeast(c.k, this.tier);
        q.act = 'live';
        b = { q, k: c.k, yaw: Math.atan2(-c.x, -c.z), px: c.x, pz: c.z, base: q.scale, seen: true, die: -1, hitT: 0 };
        this.all.set(c.id, b);
        this.scene.add(q.root);
      }
      b.seen = true;
      const dx = c.x - b.px;
      const dz = c.z - b.pz;
      b.px = c.x;
      b.pz = c.z;
      const v = Math.hypot(dx, dz) / Math.max(dt, 1e-3);
      // empurrada pela luz anda de costas: continua encarando; sugando a fogueira, olha para ela
      if (c.drain > 0) b.yaw = turn(b.yaw, Math.atan2(-c.x, -c.z), Math.min(1, dt * 5));
      else if (v > 0.25 && c.lit <= 0) b.yaw = turn(b.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8));
      if (c.lit > 0) {
        b.hitT -= dt;
        if (b.hitT <= 0) {
          b.hitT = 0.55;
          b.q.hurt(c.x + Math.sin(b.yaw), c.z + Math.cos(b.yaw));
        }
      } else b.hitT = 0;
      b.q.act = c.drain > 0 || c.lit > 0 ? 'guard' : 'live';
      const want = b.base * BODY[c.k].k * D.size * (c.sz || 1) * (0.75 + 0.25 * Math.max(0, c.hp / c.max));
      b.q.scale = want;
      b.q.root.scale.setScalar(want);
      this.pose(b, c.id, c.x, s.w.height(c.x, c.z), c.z, dt, cam);
    }
    for (const [id, b] of this.all) {
      if (b.seen) continue;
      // virou brilhinhos: tomba, encolhe e some
      if (b.die < 0) {
        b.die = 0;
        b.q.act = 'dead';
      }
      b.die += dt;
      const k = b.die < 0.55 ? 1 : Math.max(0, 1 - (b.die - 0.55) / 0.35);
      if (k <= 0) {
        this.all.delete(id);
        b.q.scale = b.base;
        b.q.root.scale.setScalar(b.base);
        this.free(b.k, b.q);
        continue;
      }
      b.q.root.scale.setScalar(b.q.scale * k);
      b.q.place(b.px, s.w.height(b.px, b.pz), b.pz, b.yaw, dt);
    }
  }
  private frame = 0;
  private pose(b: Beast, id: number, x: number, y: number, z: number, dt: number, cam: THREE.Vector3): void {
    // de longe (e no escuro) basta mexer os ossos um quadro sim, outro não
    const far = Math.hypot(cam.x - x, cam.z - z) > 26;
    if (far && (this.frame + id) % 2) {
      b.q.root.position.set(x, y, z);
      b.q.root.rotation.y = b.yaw;
      return;
    }
    b.q.place(x, y, z, b.yaw, far ? dt * 2 : dt);
  }

  dispose(): void {
    for (const b of this.all.values()) b.q.dispose();
    for (const l of this.pool.values()) for (const q of l) q.dispose();
    this.all.clear();
    this.pool.clear();
  }
}
