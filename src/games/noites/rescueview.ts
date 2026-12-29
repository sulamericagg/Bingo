/* ============================================================
 *  NOITES · RESGATE — o que aparece no mundo: pegadas da trilha,
 *  placa com cesta de carne, baú da chave, jaula na toca e os lobos.
 *  Lê só o estado do sim (babies[].q e rescue.wolves).
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { wolf, type Quad } from '../../3d/creature';
import { ic } from './icons';
import { G, PB, glowMat, iconSprite, vcMat } from './models';
import { WS, type Wolf } from './rescue';
import type { Sim } from './sim';

const TAU = Math.PI * 2;

function cageGeo(open: boolean): THREE.BufferGeometry {
  const b = new PB();
  const iron = '#59606e';
  b.add(G.cyl12, '#6b6f7d', 0, 0.09, 0, 2.5, 0.18, 2.5).add(G.cyl12, iron, 0, 2.02, 0, 2.5, 0.14, 2.5).add(G.cone, '#4a505e', 0, 2.4, 0, 2.3, 0.7, 2.3).add(G.sph, '#ffcf2e', 0, 2.8, 0, 0.26, 0.26, 0.26);
  for (let i = 0; i < 12; i++) {
    if (open && (i === 0 || i === 1 || i === 11)) continue; // porta aberta (lado +z)
    const a = (i / 12) * TAU;
    b.add(G.cyl, iron, Math.sin(a) * 1.15, 1.05, Math.cos(a) * 1.15, 0.09, 1.9, 0.09);
  }
  if (open) {
    // a porta virou para fora
    for (let i = 0; i < 3; i++) b.add(G.cyl, iron, 0.75 + i * 0.3, 1.05, 1.2 + i * 0.22, 0.09, 1.9, 0.09);
    b.add(G.box, iron, 1.05, 1.9, 1.42, 0.9, 0.08, 0.08, 0, -0.63, 0).add(G.box, iron, 1.05, 0.3, 1.42, 0.9, 0.08, 0.08, 0, -0.63, 0);
  } else b.add(G.box, '#ffcf2e', 0, 1.1, 1.22, 0.42, 0.46, 0.16).add(G.torus, '#c8d0e0', 0, 1.42, 1.22, 0.3, 0.3, 0.3).add(G.box, '#2a0b5c', 0, 1.06, 1.31, 0.1, 0.18, 0.04);
  return b.geo();
}
function denGeo(): THREE.BufferGeometry {
  const b = new PB();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.3;
    const r = 3.6 + (i % 3) * 0.5;
    b.add(G.dodec, i % 2 ? '#6e7386' : '#84899c', Math.sin(a) * r, 0.3, Math.cos(a) * r, 1 + (i % 3) * 0.4, 0.8 + (i % 2) * 0.5, 0.9, 0, a, 0, 0.3);
  }
  // ossos (toca de lobo)
  for (const [x, z, r] of [[2.2, 1.6, 0.5], [-2, 2.4, 2], [-2.6, -1.2, 1.1]] as const) b.add(G.cyl, '#f1ead8', x, 0.08, z, 0.09, 0.6, 0.09, Math.PI / 2, r, 0).add(G.sph, '#f1ead8', x + Math.sin(r) * 0.3, 0.08, z + Math.cos(r) * 0.3, 0.2, 0.14, 0.16);
  return b.geo();
}
function signGeo(): THREE.BufferGeometry {
  const b = new PB();
  b.add(G.cyl, '#8a5a30', 0, 0.9, 0, 0.14, 1.8, 0.14).add(G.box, '#d9a866', 0, 1.55, 0.06, 1.15, 0.72, 0.1).add(G.box, '#b07a44', 0, 1.55, 0.03, 1.27, 0.84, 0.06);
  // pata pintada na placa
  b.add(G.sph, '#6a3f22', 0, 1.47, 0.12, 0.3, 0.24, 0.04);
  for (const [x, y] of [[-0.25, 1.67], [-0.09, 1.78], [0.09, 1.78], [0.25, 1.67]]) b.add(G.sph, '#6a3f22', x, y, 0.12, 0.13, 0.13, 0.04);
  return b.geo();
}
function basketGeo(): THREE.BufferGeometry {
  const b = new PB();
  b.add(G.cyl12, '#d9a866', 0, 0.22, 0, 0.8, 0.44, 0.8, 0, 0, 0, 0.3).add(G.torus, '#b07a44', 0, 0.44, 0, 0.8, 0.8, 0.7, Math.PI / 2).add(G.torus, '#b07a44', 0, 0.5, 0, 0.7, 0.9, 0.6);
  b.add(G.box, '#ff5a6a', 0, 0.47, 0, 0.6, 0.06, 0.6, 0, 0.5, 0).add(G.sph, '#e8584a', 0.1, 0.56, 0.05, 0.3, 0.2, 0.26);
  return b.geo();
}
function keyboxGeo(open: boolean): THREE.BufferGeometry {
  const b = new PB();
  b.add(G.cyl12, '#8a5a30', 0, 0.25, 0, 1.3, 0.5, 1.3, 0, 0, 0, 0.3).add(G.cyl12, '#e8c890', 0, 0.51, 0, 1.2, 0.03, 1.2); // toco
  b.add(G.box, '#3a8aff', 0, 0.78, 0, 0.9, 0.5, 0.62).add(G.box, '#ffcf2e', 0, 0.78, 0, 0.94, 0.1, 0.66).add(G.box, '#ffcf2e', -0.3, 0.78, 0, 0.08, 0.52, 0.66).add(G.box, '#ffcf2e', 0.3, 0.78, 0, 0.08, 0.52, 0.66);
  if (open) b.add(G.box, '#2a6ad8', 0, 1.2, -0.38, 0.9, 0.5, 0.1, -0.35, 0, 0).add(G.box, '#120630', 0, 1.02, 0, 0.8, 0.04, 0.52);
  else b.add(G.cyl, '#2a6ad8', 0, 1.03, 0, 0.62, 0.9, 0.62, 0, 0, Math.PI / 2).add(G.box, '#ffcf2e', 0, 0.92, 0.33, 0.2, 0.24, 0.06).add(G.box, '#2a0b5c', 0, 0.9, 0.365, 0.05, 0.1, 0.02);
  return b.geo();
}
function pawTex(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  x.fillStyle = '#3a2412';
  x.beginPath();
  x.ellipse(32, 42, 15, 12, 0, 0, TAU);
  x.fill();
  for (const [px, py] of [[13, 26], [25, 15], [39, 15], [51, 26]]) {
    x.beginPath();
    x.arc(px, py, 6.5, 0, TAU);
    x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface WolfRig {
  q: Quad;
  icon: THREE.Sprite | null;
  iconK: string;
  yaw: number;
  /** segundos fugindo (0 = ainda na toca) e o rumo da fuga */
  out: number;
  away: number;
}

export class RescueView {
  private root = new THREE.Group();
  private dens: { cage: THREE.Mesh; open: boolean; basket: THREE.Mesh; box: THREE.Mesh; boxOpen: boolean; mark: THREE.Sprite[]; glow: THREE.Mesh }[] = [];
  private prints: THREE.InstancedMesh;
  private printKey = '';
  private wolves = new Map<number, WolfRig>();
  private mat = vcMat();
  private time = 0;
  private cageGeos = [cageGeo(false), cageGeo(true)];
  private boxGeos = [keyboxGeo(false), keyboxGeo(true)];

  constructor(
    scene: THREE.Scene,
    private sim: Sim,
    private tier: Tier,
  ) {
    scene.add(this.root);
    const W = sim.w;
    const sg = signGeo();
    const bg = basketGeo();
    const dg = denGeo();
    let n = 0;
    W.dens.forEach((d) => {
      const y = W.height(d.x, d.z);
      const cage = new THREE.Mesh(this.cageGeos[0], this.mat);
      cage.position.set(d.x, y, d.z);
      cage.rotation.y = Math.atan2(-d.x, -d.z); // porta virada para o acampamento
      const den = new THREE.Mesh(dg, this.mat);
      den.position.set(d.x, y, d.z);
      const sign = new THREE.Mesh(sg, this.mat);
      sign.position.set(d.c1.x, W.height(d.c1.x, d.c1.z), d.c1.z);
      sign.rotation.y = Math.atan2(-d.c1.x, -d.c1.z);
      const basket = new THREE.Mesh(bg, this.mat);
      basket.position.set(d.c1.x + 0.9, W.height(d.c1.x + 0.9, d.c1.z + 0.5), d.c1.z + 0.5);
      const box = new THREE.Mesh(this.boxGeos[0], this.mat);
      box.position.set(d.c2.x, W.height(d.c2.x, d.c2.z), d.c2.z);
      box.rotation.y = Math.atan2(-d.c2.x, -d.c2.z);
      const glow = new THREE.Mesh(G.sph, glowMat('#fff3a0', 0.35));
      glow.scale.setScalar(1.5);
      const mk = (name: string, x: number, z: number, h: number) => {
        const s = iconSprite(ic(name, 48));
        s.position.set(x, W.height(x, z) + h, z);
        s.scale.setScalar(1.5);
        this.root.add(s);
        return s;
      };
      const mark = [mk('paw', d.c1.x, d.c1.z, 3), mk('ckey', d.c2.x, d.c2.z, 2.6), mk('cage', d.x, d.z, 4.2)];
      this.root.add(cage, den, sign, basket, box, glow);
      this.dens.push({ cage, open: false, basket, box, boxOpen: false, mark, glow });
      n += d.trail.length / 4;
    });
    const pm = new THREE.MeshBasicMaterial({ map: pawTex(), transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const pg = new THREE.PlaneGeometry(0.8, 0.8).rotateX(-Math.PI / 2);
    this.prints = new THREE.InstancedMesh(pg, pm, Math.max(1, n));
    this.prints.frustumCulled = false;
    this.prints.count = 0;
    this.root.add(this.prints);
  }

  private syncPrints(): void {
    const s = this.sim;
    const key = s.babies.map((b) => (b.st === 0 ? b.q : 9)).join('');
    if (key === this.printKey) return;
    this.printKey = key;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const p = new THREE.Vector3();
    const sc = new THREE.Vector3(1, 1, 1);
    let n = 0;
    s.w.dens.forEach((d, i) => {
      const b = s.babies[i];
      if (b.st !== 0) return;
      for (let k = 0; k < d.trail.length; k += 4) {
        if (d.trail[k + 3] > b.q) continue; // o trecho seguinte só aparece depois da pista
        p.set(d.trail[k], s.w.height(d.trail[k], d.trail[k + 1]) + 0.14, d.trail[k + 1]);
        q.setFromAxisAngle(up, d.trail[k + 2] + Math.PI);
        this.prints.setMatrixAt(n++, m.compose(p, q, sc));
      }
    });
    this.prints.count = n;
    this.prints.instanceMatrix.needsUpdate = true;
  }

  /** cada lobo da matilha tem o seu tamanho e o seu tom */
  private rig(w: Wolf): WolfRig {
    const q = wolf(this.tier, ['#ffffff', '#c9c2bb', '#a8abb6'][w.id % 3]).resize([1.08, 0.98, 1.02][w.id % 3]);
    this.root.add(q.root);
    return { q, icon: null, iconK: '', yaw: w.yaw, out: 0, away: 0 };
  }
  /** bote: a boca chega quando a mordida vale */
  lunge(id: number, len: number): void {
    this.wolves.get(id)?.q.attack(len);
  }
  /** levou uma travesseirada vinda de (x, z) */
  hurt(id: number, x?: number, z?: number): void {
    this.wolves.get(id)?.q.hurt(x, z);
  }

  update(dt: number, cam: THREE.Vector3): void {
    const s = this.sim;
    this.time += dt;
    this.syncPrints();
    // tocas, pistas e marcadores
    s.babies.forEach((b, i) => {
      const v = this.dens[i];
      if (!v) return;
      const live = b.st === 0;
      const open = b.q >= 3 || !live;
      if (open !== v.open) {
        v.open = open;
        v.cage.geometry = this.cageGeos[open ? 1 : 0];
      }
      const bo = b.q >= 2 || !live;
      if (bo !== v.boxOpen) {
        v.boxOpen = bo;
        v.box.geometry = this.boxGeos[bo ? 1 : 0];
      }
      v.basket.visible = live && b.q === 0;
      const step = live ? b.q : -1;
      v.mark.forEach((m, k) => {
        m.visible = step === k;
        if (m.visible) m.position.y += Math.sin(this.time * 3 + k) * 0.004;
      });
      v.glow.visible = live && b.q === 1;
      if (v.glow.visible) {
        v.glow.position.copy(v.box.position).setY(v.box.position.y + 0.9);
        v.glow.scale.setScalar(1.5 + Math.sin(this.time * 4) * 0.2);
      }
    });
    // lobos
    const seen = new Set<number>();
    for (const w of s.rescue.wolves) {
      if (w.st === WS.Gone) continue;
      seen.add(w.id);
      let r = this.wolves.get(w.id);
      if (!r) this.wolves.set(w.id, (r = this.rig(w)));
      if (r.out) {
        // voltou para a toca
        r.out = 0;
        r.q.root.scale.setScalar(r.q.scale);
      }
      const nap = w.st === WS.Nap;
      const eat = w.st === WS.Eat;
      const y = s.w.height(w.x, w.z);
      r.q.act = nap ? 'sleep' : eat ? 'eat' : w.st === WS.Stun ? (r.q.atk >= 0 ? 'guard' : 'stun') : w.st === WS.Chase ? 'guard' : 'live';
      r.yaw += Math.atan2(Math.sin(w.yaw - r.yaw), Math.cos(w.yaw - r.yaw)) * Math.min(1, dt * 12);
      // toca longe: nem desenha nem mexe os ossos
      r.q.root.visible = Math.hypot(cam.x - w.x, cam.z - w.z) < 75;
      if (r.q.root.visible) r.q.place(w.x, y, w.z, r.yaw, dt);
      const ik = nap ? 'sleep' : eat ? 'meat' : w.st === WS.Chase ? 'alert' : w.st === WS.Flee ? 'fire' : '';
      if (ik !== r.iconK) {
        if (r.icon) this.root.remove(r.icon);
        r.icon = null;
        r.iconK = ik;
        if (ik) {
          r.icon = iconSprite(ic(ik, 48), ik === 'alert' ? '#ffd0d8' : '#ffffff');
          r.icon.scale.setScalar(1.1);
          this.root.add(r.icon);
        }
      }
      if (r.icon) r.icon.position.set(w.x, y + 2.3 + Math.sin(this.time * 4) * 0.08, w.z);
    }
    for (const [id, r] of this.wolves) {
      if (seen.has(id)) continue;
      // foi embora: sai correndo de quem está perto do acampamento e some na mata
      if (r.icon) this.root.remove(r.icon);
      r.icon = null;
      r.iconK = '';
      const p = r.q.root.position;
      if (!r.out) {
        const m = s.players.reduce((q, w) => (Math.hypot(w.x - p.x, w.z - p.z) < Math.hypot(q.x - p.x, q.z - p.z) ? w : q), s.players[0]);
        r.away = m ? Math.atan2(p.x - m.x, p.z - m.z) : Math.atan2(p.x, p.z);
      }
      r.out += dt;
      if (r.out > 3) {
        r.q.dispose();
        this.wolves.delete(id);
        continue;
      }
      r.yaw += Math.atan2(Math.sin(r.away - r.yaw), Math.cos(r.away - r.yaw)) * Math.min(1, dt * 7);
      r.q.act = 'live';
      const [x, z] = s.collide(p.x + Math.sin(r.yaw) * 7 * dt, p.z + Math.cos(r.yaw) * 7 * dt, 0.45);
      r.q.place(x, s.w.height(x, z), z, r.yaw, dt);
      if (r.out > 2.5) r.q.root.scale.setScalar(r.q.scale * Math.max(0.01, (3 - r.out) * 2));
    }
  }

  dispose(): void {
    for (const r of this.wolves.values()) r.q.dispose();
    this.wolves.clear();
    this.root.parent?.remove(this.root);
  }
}
