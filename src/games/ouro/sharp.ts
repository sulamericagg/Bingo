/* CABINE NÍTIDA — na vista de dentro, o mundo é desenhado na resolução do nível e a cabine (painel, volante,
 * instrumentos, navegador, carcaça do retrovisor) por cima, na resolução cheia da tela e com serrilhado tratado.
 * Níveis com pós: o alvo do pós encolhe. Níveis sem pós: o mundo vai para um alvo próprio e é esticado.
 *   sharp.world(...) → desenha o mundo sem a cabine;  sharp.cab(...) → só a cabine, em cima. */
import * as THREE from 'three';
import type { Post } from '../../3d/gfx/post';

const CAB = 1;
/** fica por último na cena: depois que o mundo foi separado da cabine, deixa a cabine voltar só para a sombra
 *  (o three chama update() de quem é LOD ao percorrer a cena, antes de desenhar o mapa de sombra) */
class Gate extends THREE.Object3D {
  readonly isLOD = true;
  autoUpdate = true;
  on = false;
  update(cam: THREE.Camera): void {
    if (this.on) cam.layers.enable(CAB);
  }
}
export class Sharp {
  private gate = new Gate();
  private list: THREE.Object3D[] = [];
  private rt: THREE.WebGLRenderTarget | null = null;
  private quad: { s: THREE.Scene; c: THREE.OrthographicCamera; m: THREE.ShaderMaterial } | null = null;
  constructor(
    private scene: THREE.Scene,
    private root: THREE.Object3D,
    private panes: Set<THREE.Object3D>,
    lights: THREE.Light[],
  ) {
    scene.add(this.gate);
    for (const l of lights) l.layers.enable(CAB);
  }
  /** `draw` desenha a cena; k = resolução do mundo / resolução da tela */
  world(r: THREE.WebGLRenderer, cam: THREE.Camera, post: Post, k: number, draw: () => void): void {
    this.list.length = 0;
    // os vidros continuam no mundo: é através deles que se vê a paisagem
    const add = (o: THREE.Object3D) => {
      if (!o.visible || this.panes.has(o)) return;
      if ((o as THREE.Mesh).isMesh) this.list.push(o);
      for (const c of o.children) add(c);
    };
    add(this.root);
    for (const o of this.list) o.layers.set(CAB);
    this.gate.on = true;
    cam.layers.set(0);
    try {
      if (post.enabled) {
        post.setScale(k);
        draw();
      } else {
        r.setRenderTarget(this.target(r, k));
        draw();
        r.setRenderTarget(null);
        this.blit(r);
      }
    } finally {
      r.setRenderTarget(null);
      this.gate.on = false;
      cam.layers.set(0);
    }
  }
  cab(r: THREE.WebGLRenderer, cam: THREE.Camera): void {
    const { scene } = this;
    const auto = r.autoClear;
    const su = r.shadowMap.autoUpdate;
    r.autoClear = r.shadowMap.autoUpdate = false;
    scene.matrixWorldAutoUpdate = false;
    cam.layers.set(CAB);
    r.setRenderTarget(null);
    r.clearDepth();
    r.render(scene, cam);
    cam.layers.set(0);
    scene.matrixWorldAutoUpdate = true;
    r.shadowMap.autoUpdate = su;
    r.autoClear = auto;
    for (const o of this.list) o.layers.set(0);
  }
  /** fora da cabine tudo volta a uma passada só */
  off(post: Post): void {
    if (post.enabled && post.scale !== 1) post.setScale(1);
    this.rt?.dispose();
    this.rt = null;
  }
  private target(r: THREE.WebGLRenderer, k: number): THREE.WebGLRenderTarget {
    const c = r.domElement;
    const w = Math.max(8, Math.round(c.width * k));
    const h = Math.max(8, Math.round(c.height * k));
    if (!this.rt) {
      this.rt = new THREE.WebGLRenderTarget(w, h, { samples: 4, colorSpace: THREE.SRGBColorSpace });
      // o three trata este alvo como se fosse a tela: tom e cor finais já saem prontos
      // (guardadas cruas, sem conversão na placa: o alvo e a cópia sem serrilhado têm de ter o mesmo formato)
      this.rt.texture.internalFormat = 'RGBA8';
      (this.rt as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
    } else if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    return this.rt;
  }
  private blit(r: THREE.WebGLRenderer): void {
    this.quad ??= (() => {
      const m = new THREE.ShaderMaterial({
        uniforms: { t: { value: null } },
        vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: 'uniform sampler2D t; varying vec2 v; void main(){ gl_FragColor = vec4(texture2D(t, v).rgb, 1.0); }',
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      });
      const s = new THREE.Scene();
      const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
      q.frustumCulled = false;
      s.add(q);
      return { s, c: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), m };
    })();
    this.quad.m.uniforms.t.value = this.rt!.texture;
    r.render(this.quad.s, this.quad.c);
  }
  dispose(): void {
    this.rt?.dispose();
    this.quad?.m.dispose();
    this.gate.removeFromParent();
  }
}
