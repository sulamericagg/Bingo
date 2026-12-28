/* ============================================================
 *  NOITES — coisas soltas no chão (toras, galhos, pedras...).
 *  Instanciadas por tipo (barato), com contorno claro para achar
 *  de longe, pilhas que crescem e o "voo até a mão" ao pegar.
 * ============================================================ */
import * as THREE from 'three';
import { natureMat } from '../../3d/nature';
import type { Loot, Sim } from './sim';
import { itemGeo, itemMat, vcMat, woodLog } from './models';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();

interface Kind {
  body: THREE.InstancedMesh;
  n: number;
}
interface Fly {
  m: THREE.Mesh;
  t: number;
  x: number;
  y: number;
  z: number;
  /** destino (atualizado a cada quadro) */
  to: () => THREE.Vector3;
}

/** posição de cada peça de uma pilha (0..n-1) em volta do centro */
function pileSpot(k: string, i: number, out: THREE.Vector3): number {
  if (k === 'wood') {
    // toras: pirâmide 3-2-1
    const row = i < 3 ? 0 : i < 5 ? 1 : 2;
    const col = i < 3 ? i - 1 : i < 5 ? i - 3.5 : 0;
    out.set(0, row * 0.22, col * 0.27);
    return 0;
  }
  const a = i * 2.4;
  const r = i ? 0.16 + i * 0.03 : 0;
  out.set(Math.cos(a) * r, i > 3 ? 0.12 : 0, Math.sin(a) * r);
  return a;
}

function glintPoints(n: number): THREE.Points {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  // estrelinha de quatro pontas, macia
  for (const [w, h] of [[32, 3], [3, 32], [9, 9]]) {
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.setTransform(w, 0, 0, h, 32, 32);
    x.fillStyle = g;
    x.fillRect(-1, -1, 2, 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.32, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  p.frustumCulled = false;
  return p;
}

export class LootView {
  private kinds = new Map<string, Kind>();
  private bodyMat = vcMat();
  /** casca da mata (o mesmo atlas das árvores) */
  private barkMat = natureMat({ amp: 0, rustle: 0 });
  /** cintilar discreto para achar no mato (no lugar do contorno, que serrilhava) */
  private glint = glintPoints(64);
  private flies: Fly[] = [];
  private time = 0;
  /** brilho extra à noite (contorno mais forte) */
  night = 0;

  constructor(
    private scene: THREE.Scene,
    private sim: Sim,
  ) {
    scene.add(this.glint);
  }

  /** `sp`: árvore de onde a tora saiu */
  private kind(k: string, sp = -1): Kind {
    const key = sp >= 0 ? k + sp : k;
    let o = this.kinds.get(key);
    if (o) return o;
    const g = sp >= 0 ? woodLog(sp) : itemGeo(k);
    const body = new THREE.InstancedMesh(g, sp >= 0 ? this.barkMat : itemMat(g, this.bodyMat), 32);
    body.frustumCulled = false;
    this.scene.add(body);
    o = { body, n: 0 };
    this.kinds.set(key, o);
    return o;
  }
  private grow(o: Kind, need: number): void {
    if (need <= o.body.instanceMatrix.count) return;
    const cap = Math.max(need, o.body.instanceMatrix.count * 2);
    const g = o.body.geometry;
    this.scene.remove(o.body);
    o.body.dispose();
    const mat = o.body.material;
    o.body = new THREE.InstancedMesh(g, mat, cap);
    o.body.frustumCulled = false;
    this.scene.add(o.body);
  }

  /** pega: copia a peça e faz voar até a mão (destino dinâmico) */
  fly(k: string, x: number, y: number, z: number, to: () => THREE.Vector3, sp = -1): void {
    if (this.flies.length > 12) return;
    const m = sp >= 0 ? new THREE.Mesh(woodLog(sp), this.barkMat) : new THREE.Mesh(itemGeo(k), itemMat(itemGeo(k), this.bodyMat));
    m.position.set(x, y, z);
    this.scene.add(m);
    this.flies.push({ m, t: 0, x, y, z, to });
  }

  update(dt: number, camX: number, camZ: number, maxD = 60): void {
    this.time += dt;
    for (const o of this.kinds.values()) o.n = 0;
    const L = this.sim.loot;
    const gp = this.glint.geometry.getAttribute('position') as THREE.BufferAttribute;
    const gc = this.glint.geometry.getAttribute('color') as THREE.BufferAttribute;
    let gn = 0;
    for (const l of L) {
      if (l.d > 0) continue;
      if (Math.abs(l.x - camX) > maxD || Math.abs(l.z - camZ) > maxD) continue;
      const o = this.kind(l.k, l.sp);
      const pieces = Math.min(l.n, l.k === 'wood' ? 6 : 5);
      this.grow(o, o.n + pieces);
      for (let i = 0; i < pieces; i++) this.put(o, l, i);
      if (l.rest && gn < 64) {
        // cada coisa pisca na sua vez, por pouco tempo
        const w = (this.time * 0.45 + l.id * 0.37) % 1;
        const k = w < 0.22 ? Math.sin((w / 0.22) * Math.PI) : 0;
        gp.setXYZ(gn, l.x + 0.12, l.y + 0.14, l.z);
        gc.setXYZ(gn++, k, k * 0.93, k * 0.75);
      }
    }
    for (const o of this.kinds.values()) {
      o.body.count = o.n;
      o.body.instanceMatrix.needsUpdate = true;
    }
    this.glint.geometry.setDrawRange(0, gn);
    gp.needsUpdate = gc.needsUpdate = true;
    // de noite a coisa solta fica um tico mais clara que o chão
    this.bodyMat.emissive.setScalar(0.035 * this.night);
    this.barkMat.emissive.setScalar(0.035 * this.night);
    // voando para a mão
    for (const f of this.flies) {
      f.t += dt;
      const k = Math.min(1, f.t / 0.32);
      const e = k * k * (3 - 2 * k);
      const d = f.to();
      // sobe um pouco (pop) e vai
      const hop = Math.sin(k * Math.PI) * 0.5;
      f.m.position.set(f.x + (d.x - f.x) * e, f.y + (d.y - f.y) * e + hop, f.z + (d.z - f.z) * e);
      f.m.scale.setScalar(k < 0.2 ? 1 + k * 1.5 : 1.3 * (1 - (k - 0.2) / 0.8) + 0.05);
      f.m.rotation.y += dt * 10;
    }
    if (this.flies.some((f) => f.t >= 0.32)) {
      for (const f of this.flies) if (f.t >= 0.32) this.scene.remove(f.m);
      this.flies = this.flies.filter((f) => f.t < 0.32);
    }
  }
  private put(o: Kind, l: Loot, i: number): void {
    const a = pileSpot(l.k, i, _v);
    const rot = (l.id * 1.7) % 6.283;
    const spin = l.rest ? 0 : this.time * 9 + l.id;
    // gira o deslocamento da pilha pela direção da peça
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const px = l.x + _v.x * c - _v.z * s;
    const pz = l.z + _v.x * s + _v.z * c;
    const py = l.y - 0.1 + _v.y;
    _q.setFromEuler(_e.set(l.rest ? 0 : spin * 0.7, rot + a + (l.k === 'wood' ? Math.PI / 2 : 0), l.rest ? 0 : spin));
    o.body.setMatrixAt(o.n, _m.compose(_s.set(px, py, pz), _q, _v.setScalar(1)));
    o.n++;
  }

  dispose(): void {
    for (const o of this.kinds.values()) {
      this.scene.remove(o.body);
      o.body.dispose();
    }
    for (const f of this.flies) this.scene.remove(f.m);
    this.bodyMat.dispose();
    this.barkMat.dispose();
    this.scene.remove(this.glint);
    this.glint.geometry.dispose();
    (this.glint.material as THREE.PointsMaterial).map?.dispose();
    (this.glint.material as THREE.Material).dispose();
  }
}
