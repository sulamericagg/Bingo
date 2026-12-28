/* ============================================================
 *  CAVA & FALA — CÉU E LUZ (ponto único).
 *  Domo em degradê com sol e brilho no horizonte, nuvens fofas,
 *  névoa, luz do sol/ambiente e o azulado de dentro d'água.
 *  Para trocar pelo ambiente de `src/3d/gfx` (createEnvironment)
 *  basta trocar esta classe: o jogo só chama set/update/dispose.
 * ============================================================ */
import * as THREE from 'three';
import { rng } from './noise';

const DIR = new THREE.Vector3(0.48, 0.62, 0.36).normalize();

export class Ceu {
  readonly hemi = new THREE.HemisphereLight('#ffffff', '#8a6a4a', 1.3);
  readonly sun = new THREE.DirectionalLight('#fff3d6', 1.7);
  /** 0..1 — quanto de dia tem (a água usa) */
  luz = 1;
  private fog = new THREE.Fog('#cfefff', 34, 120);
  private fogCol = new THREE.Color('#cfefff');
  private dome: THREE.Mesh;
  private dm: THREE.ShaderMaterial;
  private nuvens: THREE.InstancedMesh | null = null;
  private nm: THREE.MeshBasicMaterial;
  private far = 120;
  private near = 34;
  private dentro = false;

  constructor(
    private scene: THREE.Scene,
    private o: { arena: boolean; cave: boolean; waterY: number; sombra: boolean },
  ) {
    this.sun.position.copy(DIR).multiplyScalar(60);
    if (o.sombra) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(1024, 1024);
      const c = this.sun.shadow.camera;
      c.left = c.bottom = -36;
      c.right = c.top = 36;
      c.near = 1;
      c.far = 140;
    }
    this.dm = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, h: { value: new THREE.Color() }, s: { value: DIR }, k: { value: 1 } },
      vertexShader: 'varying vec3 v; void main(){ v = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 v; uniform vec3 a, b, h, s; uniform float k;
void main(){ vec3 d = normalize(v); float y = d.y;
  vec3 c = mix(b, a, smoothstep(0.0, 0.55, y));
  c = mix(c, h, smoothstep(0.12, -0.02, y));
  float g = max(dot(d, s), 0.0);
  c += k * (vec3(1.0, 0.9, 0.66) * (smoothstep(0.9985, 0.9992, g) * 1.2 + pow(g, 90.0) * 0.35) + vec3(1.0, 0.8, 0.5) * pow(g, 8.0) * 0.12);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14), this.dm);
    this.dome.frustumCulled = false;
    // por último entre os opacos: só pinta onde sobrou céu
    this.dome.renderOrder = 100;
    this.nm = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.94, fog: false });
    if (!o.cave) this.fazNuvens();
    scene.fog = this.fog;
    scene.add(this.hemi, this.sun, this.sun.target, this.dome);
  }

  private fazNuvens(): void {
    // bolinhas achatadas com barriga azulada: luz "assada" por vértice
    const g = new THREE.IcosahedronGeometry(1, 2);
    const p = g.getAttribute('position');
    const c = new Float32Array(p.count * 3);
    const hi = new THREE.Color('#ffffff'),
      lo = new THREE.Color('#b9cdec'),
      t = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      t.copy(lo).lerp(hi, Math.min(1, Math.max(0, p.getY(i) * 0.75 + 0.55)));
      c.set([t.r, t.g, t.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const r = rng(77);
    const N = 13;
    const im = new THREE.InstancedMesh(g, this.nm, N * 6);
    const m = new THREE.Matrix4();
    let q = 0;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + r() * 0.3;
      const R = 88 + r() * 34;
      const y = 34 + r() * 22;
      const k = 3.4 + r() * 3;
      for (let j = 0; j < 6; j++) {
        const s = k * (1.15 - Math.abs(j - 2.5) * 0.26) * (0.85 + r() * 0.3);
        const along = (j - 2.5) * k * 0.95;
        m.makeScale(s * 1.15, s * 0.66, s);
        m.setPosition(Math.cos(a) * R - Math.sin(a) * along, y + s * 0.32, Math.sin(a) * R + Math.cos(a) * along);
        im.setMatrixAt(q++, m);
      }
    }
    im.frustumCulled = false;
    im.renderOrder = 1;
    this.nuvens = im;
    this.scene.add(im);
  }

  /** cores do momento (o modo chama a cada quadro) */
  set(top: string, bottom: string, light: number, fog: string, far: number): void {
    this.luz = light;
    this.far = far;
    this.near = this.o.arena ? 40 : far * 0.42;
    const u = this.dm.uniforms;
    (u.a.value as THREE.Color).set(top);
    (u.b.value as THREE.Color).set(bottom);
    this.fogCol.set(fog);
    (u.h.value as THREE.Color).copy(this.fogCol);
    u.k.value = this.o.cave ? 0 : light;
    this.hemi.color.set(top).lerp(new THREE.Color('#ffffff'), 0.55);
    this.hemi.groundColor.set(bottom).lerp(new THREE.Color('#6a4a3a'), 0.5);
    this.hemi.intensity = 0.55 + 0.95 * light;
    this.sun.intensity = 0.25 + 1.5 * light;
    this.nm.color.setScalar(0.45 + 0.55 * light);
  }

  /** antes de desenhar: segue a câmera e tinge debaixo d'água */
  update(cam: THREE.PerspectiveCamera, dt: number, noAr: boolean): void {
    this.dome.position.copy(cam.position);
    if (this.nuvens) {
      this.nuvens.position.set(cam.position.x * 0.6, 0, cam.position.z * 0.6);
      this.nuvens.rotation.y += dt * 0.004;
    }
    this.sun.position.set(cam.position.x + DIR.x * 60, DIR.y * 60 + 8, cam.position.z + DIR.z * 60);
    this.sun.target.position.set(cam.position.x, 0, cam.position.z);
    this.dentro = cam.position.y < this.o.waterY && noAr;
    if (this.dentro) {
      this.fog.color.set('#1f86c8').multiplyScalar(0.35 + 0.65 * this.luz);
      this.fog.near = 0.5;
      this.fog.far = 24;
    } else {
      this.fog.color.copy(this.fogCol);
      this.fog.near = this.near;
      this.fog.far = this.far;
    }
    this.dome.visible = !this.dentro;
    this.scene.background = this.dentro ? this.fog.color : null;
    if (this.nuvens) this.nuvens.visible = !this.dentro;
  }

  dispose(): void {
    this.dome.geometry.dispose();
    this.dm.dispose();
    this.nm.dispose();
    if (this.nuvens) {
      this.nuvens.geometry.dispose();
      this.nuvens.dispose();
    }
  }
}
