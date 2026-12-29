/* ============================================================
 *  MUNDO — pesca com vara: toque mirando a água joga a boia;
 *  ela afunda quando o peixe morde (2,5 a 6 s) e outro toque puxa.
 *  Puxou cedo: recolhe a linha. Demorou: o peixe solta e tenta de novo.
 * ============================================================ */
import * as THREE from 'three';

const REACH = 14;
const WINDOW = 1.8;

export interface FishHost {
  scene: THREE.Scene;
  /** nível da água em (x,z), ou -Infinity sem água funda o bastante */
  surface(x: number, z: number): number;
  /** distância até o terreno no raio, ou -1 */
  ray(o: THREE.Vector3, d: THREE.Vector3, max: number): number;
  splash(x: number, y: number, z: number, n: number): void;
  bite(): void;
}

export class Fishing {
  state: 'off' | 'wait' | 'bite' = 'off';
  private t = 0;
  private time = 0;
  private bob = new THREE.Group();
  private line: THREE.Line;
  private at = new THREE.Vector3();

  constructor(private h: FishHost) {
    const s = new THREE.SphereGeometry(0.11, 14, 10);
    const red = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#ff4a4a' }));
    this.bob.add(new THREE.Mesh(s, new THREE.MeshLambertMaterial({ color: '#ffffff' })), red);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * 3), 3));
    this.line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#f4f4ff', transparent: true, opacity: 0.8 }));
    this.line.frustumCulled = false;
    this.bob.visible = this.line.visible = false;
    h.scene.add(this.bob, this.line);
  }

  /** toque com a vara na mão. 'cast' jogou · 'dry' não é água · 'catch' pegou · 'reel' recolheu */
  tap(o: THREE.Vector3, d: THREE.Vector3): 'cast' | 'dry' | 'catch' | 'reel' {
    if (this.state !== 'off') {
      const got = this.state === 'bite';
      if (got) this.h.splash(this.at.x, this.at.y, this.at.z, 14);
      this.stop();
      return got ? 'catch' : 'reel';
    }
    // mirando a água, a boia cai na mira; mirando reto por cima dela, cai a uns 9 m
    for (const k of [0, 9, 6]) {
      let t = k;
      if (!k) {
        const y = this.h.surface(o.x + d.x * 6, o.z + d.z * 6);
        t = d.y < -0.02 && Number.isFinite(y) ? (y - o.y) / d.y : -1;
        if (t < 0 || t > REACH) continue;
      } else if (d.y < -0.5) continue;
      const x = o.x + d.x * t;
      const z = o.z + d.z * t;
      const y = this.h.surface(x, z);
      if (!Number.isFinite(y)) continue;
      const dir = this.at.set(x - o.x, y - o.y, z - o.z);
      const len = dir.length();
      const hit = this.h.ray(o, dir.divideScalar(len || 1), len);
      if (hit >= 0 && hit < len - 0.4) continue;
      this.at.set(x, y, z);
      this.state = 'wait';
      this.t = 2.5 + Math.random() * 3.5;
      this.bob.visible = this.line.visible = true;
      this.h.splash(x, y, z, 6);
      return 'cast';
    }
    return 'dry';
  }

  stop(): void {
    this.state = 'off';
    this.bob.visible = this.line.visible = false;
  }

  /** `tip` = ponta da vara no mundo; `holding` = a vara segue na mão */
  update(dt: number, tip: THREE.Vector3, holding: boolean): void {
    if (this.state === 'off') return;
    this.time += dt;
    if (!holding || tip.distanceTo(this.at) > REACH + 6) return this.stop();
    this.t -= dt;
    if (this.t <= 0) {
      if (this.state === 'wait') {
        this.state = 'bite';
        this.t = WINDOW;
        this.h.splash(this.at.x, this.at.y, this.at.z, 10);
        this.h.bite();
      } else {
        this.state = 'wait';
        this.t = 2 + Math.random() * 3;
      }
    }
    const dip = this.state === 'bite' ? -0.12 + Math.sin(this.time * 22) * 0.06 : Math.sin(this.time * 2.2) * 0.025;
    this.bob.position.set(this.at.x, this.at.y + 0.03 + dip, this.at.z);
    const P = this.line.geometry.getAttribute('position') as THREE.BufferAttribute;
    const sag = this.state === 'bite' ? 0.05 : 0.6;
    for (let i = 0; i < P.count; i++) {
      const k = i / (P.count - 1);
      P.setXYZ(i, tip.x + (this.at.x - tip.x) * k, tip.y + (this.bob.position.y + 0.1 - tip.y) * k - Math.sin(k * Math.PI) * sag, tip.z + (this.at.z - tip.z) * k);
    }
    P.needsUpdate = true;
  }

  dispose(): void {
    this.h.scene.remove(this.bob, this.line);
    this.bob.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    this.line.geometry.dispose();
    (this.line.material as THREE.Material).dispose();
  }
}
