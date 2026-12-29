/* ============================================================
 *  BICHOS — desenho.
 *  · 1 InstancedMesh por espécie e nível (perto e médio). A malha de pele contínua sai do molde comum
 *    (src/3d/creature/plan.ts) num worker, quando a espécie aparece; até lá vale a malha simples de model.ts
 *  · animação sem esqueleto no vertex shader (pernas, cabeça, pescoço,
 *    cauda, asas, nado, sono, bote, achatamento, piscar de dano, fantasma)
 *  · impostores (atlas renderizado 1× no início) para longe: 1 draw call
 *  · sombras de bolha: 1 draw call
 * ============================================================ */
import * as THREE from 'three';
import { bakeMold } from '../../../../../3d/creature/bake';
import { beastMat, BeastMesh, mobTime, shareGeo, skinOf, type Pose } from '../../../../../3d/creature/flock';
import { buildModel, type MobModel } from './model';
import type { MobDef } from './types';

export { mobTime };
export type { Pose };

const IMP_V = /* glsl */ `
attribute vec4 iImp;
uniform vec2 uGrid;
varying vec2 vUv;
#include <fog_pars_vertex>
void main() {
  vec4 c = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
  vec3 wp = c.xyz + right * (position.x * iImp.y) + vec3(0.0, (position.y - 0.04) * iImp.z, 0.0);
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  float col = mod(iImp.x, uGrid.x);
  float row = floor(iImp.x / uGrid.x);
  vec2 u = vec2(iImp.w > 0.5 ? 1.0 - uv.x : uv.x, uv.y);
  vUv = (vec2(col, row) + u) / uGrid;
  #include <fog_vertex>
}`;
const IMP_F = /* glsl */ `
uniform sampler2D uAtlas;
uniform float uLight;
varying vec2 vUv;
#include <fog_pars_fragment>
void main() {
  vec4 c = texture2D(uAtlas, vUv);
  if (c.a < 0.5) discard;
  gl_FragColor = vec4(c.rgb * uLight, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const TILE = 128;
/** triângulos por nível de qualidade: [perto, médio]. O resto é cartaz (2 triângulos). */
export const MOB_TRIS: [number, number][] = [
  [1300, 600],
  [2000, 800],
  [3200, 1100],
  [5200, 1600],
];
/** até quantas alturas do bicho vale a malha de perto (nunca menos que o mínimo em metros) */
const NEAR_H = 7;
const NEAR_M = 6;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();

export class MobRenderer {
  readonly models: MobModel[] = [];
  private meshes: BeastMesh[] = [];
  /** nível médio, só depois que a malha boa chega */
  private mids: (BeastMesh | null)[] = [];
  private mats: THREE.Material[] = [];
  private asked: Uint8Array;
  private pend = 0;
  private dead = false;
  private cam = new THREE.Vector3();
  private imp: THREE.InstancedMesh;
  private impA: THREE.InstancedBufferAttribute;
  private impN = 0;
  private impCap = 0;
  private impMat: THREE.ShaderMaterial;
  private atlas: THREE.WebGLRenderTarget | null = null;
  /** tamanho (m) do quadro do impostor por espécie */
  private impS: number[] = [];
  private shadow: THREE.InstancedMesh;
  private shN = 0;
  private shCap = 0;
  readonly group = new THREE.Group();
  /** estatísticas do último quadro */
  stats = { near: 0, far: 0, draws: 0, tris: 0 };

  constructor(
    private scene: THREE.Scene,
    private renderer: THREE.WebGLRenderer,
    readonly defs: MobDef[],
    private tier: 0 | 1 | 2 | 3 = 2,
  ) {
    scene.add(this.group);
    this.asked = new Uint8Array(defs.length);
    for (const d of defs) {
      const model = buildModel(d.plan, d.kind === 'monster');
      this.models.push(model);
      const { mat } = beastMat(model, d.plan.arms && d.plan.form === 'biped' ? 1 : 0, null);
      this.mats.push(mat);
      this.meshes.push(new BeastMesh(model.geo, mat, this.group));
      this.mids.push(null);
    }
    // impostores
    const pg = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    this.impMat = new THREE.ShaderMaterial({
      vertexShader: IMP_V,
      fragmentShader: IMP_F,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uAtlas: { value: null }, uGrid: { value: new THREE.Vector2(16, 8) }, uLight: { value: 1 } }]),
      fog: true,
    });
    this.impCap = 64;
    this.impA = new THREE.InstancedBufferAttribute(new Float32Array(this.impCap * 4), 4);
    pg.setAttribute('iImp', this.impA);
    this.imp = new THREE.InstancedMesh(pg, this.impMat, this.impCap);
    this.imp.frustumCulled = false;
    this.imp.count = 0;
    this.group.add(this.imp);
    // sombras de bolha
    const cg = new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2);
    const sm = new THREE.MeshBasicMaterial({ color: 0x1a1030, transparent: true, opacity: 0.22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.shCap = 128;
    this.shadow = new THREE.InstancedMesh(cg, sm, this.shCap);
    this.shadow.frustumCulled = false;
    this.shadow.count = 0;
    this.shadow.renderOrder = 1;
    this.group.add(this.shadow);
    this.buildAtlas();
  }

  /** esculpe a espécie no worker (uma vez) e troca a malha simples pela de pele contínua */
  want(sp: number): Promise<void> {
    if (this.asked[sp]) return Promise.resolve();
    this.asked[sp] = 1;
    this.pend++;
    const d = this.defs[sp];
    const big = d.kind === 'boss' ? 2.4 : 1;
    const tri = MOB_TRIS[this.tier].map((t) => t * big);
    return bakeMold(`mob-${d.id}-${this.tier}`, { plan: d.plan, tri, monster: d.kind !== 'animal' }).then((b) => {
      this.pend--;
      if (this.dead) {
        for (const g of b.geo) g.dispose();
        return;
      }
      const u = b.geo[0].userData as { neck: number[]; headY: number; headZ: number; cell: number };
      const md = this.models[sp];
      md.neck.fromArray(u.neck);
      const { mat } = beastMat(md, d.plan.arms && d.plan.form === 'biped' ? 1 : 0, skinOf(d.plan));
      this.mats[sp].dispose();
      this.mats[sp] = mat;
      this.meshes[sp].swap(b.geo[0], mat);
      this.mids[sp] = new BeastMesh(b.geo[1], mat, this.group);
      const bb = b.geo[0].boundingBox!;
      this.impS[sp] = Math.max(bb.max.y * 1.08, Math.max(-bb.min.x, bb.max.x, -bb.min.z, bb.max.z) * 2.1, 0.3);
      this.drawTiles([sp]);
    });
  }
  /** ainda falta esculpir alguma espécie pedida? */
  get busy(): number {
    return this.pend;
  }
  setTier(t: 0 | 1 | 2 | 3): void {
    this.tier = t;
  }

  /** atlas 16×N de 128 px com todas as espécies (vista 3/4 de lado) */
  private buildAtlas(): void {
    const cols = 16;
    const rows = 1 << Math.ceil(Math.log2(Math.max(1, Math.ceil(this.defs.length / cols))));
    this.atlas = new THREE.WebGLRenderTarget(cols * TILE, rows * TILE, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false });
    this.atlas.texture.colorSpace = THREE.SRGBColorSpace;
    this.impMat.uniforms.uAtlas.value = this.atlas.texture;
    (this.impMat.uniforms.uGrid.value as THREE.Vector2).set(cols, rows);
    for (const md of this.models) this.impS.push(Math.max(md.height * 1.08, md.halfW * 2.1, 0.3));
    this.drawTiles(this.defs.map((_, i) => i));
  }
  private drawTiles(list: number[]): void {
    const rt = this.atlas!;
    const cols = 16;
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight(0xffffff, 0x8a7aa0, 2.2));
    const dl = new THREE.DirectionalLight(0xffffff, 1.6);
    dl.position.set(3, 6, 4);
    sc.add(dl);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    const r = this.renderer;
    const prevRT = r.getRenderTarget();
    const prevClear = r.getClearColor(new THREE.Color());
    const prevAlpha = r.getClearAlpha();
    const prevAuto = r.autoClear;
    rt.scissorTest = true;
    r.setClearColor(0x000000, 0);
    r.autoClear = false;
    for (const i of list) {
      if (this.defs[i].kind === 'boss') continue;
      const S = this.impS[i];
      const src = this.meshes[i];
      // uma cópia só para a foto: a malha do jogo segue com as instâncias do quadro
      const sm = new BeastMesh(shareGeo(src.geo), src.mat, sc);
      sm.write(0, _m.identity(), 1, null);
      sm.n = 1;
      sm.end();
      cam.left = -S / 2;
      cam.right = S / 2;
      cam.bottom = -S / 2;
      cam.top = S / 2;
      cam.updateProjectionMatrix();
      cam.position.set(S * 2.2, S * 0.71, S * 0.9);
      cam.lookAt(0, S * 0.46, 0);
      const x = (i % cols) * TILE;
      const y = Math.floor(i / cols) * TILE;
      rt.viewport.set(x, y, TILE, TILE);
      rt.scissor.set(x, y, TILE, TILE);
      r.setRenderTarget(rt);
      r.clear();
      r.render(sc, cam);
      sm.dispose();
    }
    r.setRenderTarget(prevRT);
    r.setClearColor(prevClear, prevAlpha);
    r.autoClear = prevAuto;
  }

  /** textura do atlas (para depuração) */
  atlasTexture(): THREE.Texture | null {
    return this.atlas?.texture ?? null;
  }

  begin(camera?: THREE.Camera): void {
    if (camera) this.cam.setFromMatrixPosition(camera.matrixWorld);
    for (const m of this.meshes) m.begin();
    for (const m of this.mids) m?.begin();
    this.impN = 0;
    this.shN = 0;
    this.stats.near = 0;
    this.stats.far = 0;
  }

  /** modelo 3D (perto) */
  pushNear(sp: number, x: number, y: number, z: number, yaw: number, scale: number, pose: Pose, tint = 1, pitch = 0, roll = 0): void {
    if (!this.asked[sp]) void this.want(sp);
    const mid = this.mids[sp];
    const far = mid && this.defs[sp].kind !== 'boss' && Math.hypot(x - this.cam.x, y - this.cam.y, z - this.cam.z) > Math.max(NEAR_M, this.models[sp].height * scale * NEAR_H);
    const sm = far ? mid : this.meshes[sp];
    sm.ensure();
    _q.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ'));
    _m.compose(_p.set(x, y, z), _q, _s.set(scale, scale, scale));
    sm.write(sm.n++, _m, tint, pose);
    this.stats.near++;
  }

  /** impostor (longe). flip = true quando o bicho olha para a direita da câmera */
  pushFar(sp: number, x: number, y: number, z: number, scale: number, flip: boolean): void {
    // quem está longe só pede a malha boa quando não há outra na fila
    if (!this.asked[sp] && !this.pend) void this.want(sp);
    if (this.impN >= this.impCap) this.growImp();
    const S = this.impS[sp] * scale;
    _m.makeTranslation(x, y, z);
    this.imp.setMatrixAt(this.impN, _m);
    const a = this.impA.array as Float32Array;
    const o = this.impN * 4;
    a[o] = sp;
    a[o + 1] = S;
    a[o + 2] = S;
    a[o + 3] = flip ? 1 : 0;
    this.impN++;
    this.stats.far++;
  }

  pushShadow(x: number, y: number, z: number, r: number): void {
    if (this.shN >= this.shCap) {
      const old = this.shadow;
      this.shCap *= 2;
      const nm = new THREE.InstancedMesh(old.geometry, old.material, this.shCap);
      (nm.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array as Float32Array);
      nm.frustumCulled = false;
      nm.renderOrder = 1;
      this.group.remove(old);
      this.group.add(nm);
      this.shadow = nm;
    }
    _m.compose(_p.set(x, y + 0.04, z), _q.identity(), _s.set(r, 1, r));
    this.shadow.setMatrixAt(this.shN++, _m);
  }

  private growImp(): void {
    const old = this.imp;
    const cap = this.impCap * 2;
    const na = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    na.array.set(this.impA.array as Float32Array);
    const g = old.geometry;
    g.setAttribute('iImp', na);
    const nm = new THREE.InstancedMesh(g, this.impMat, cap);
    (nm.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array as Float32Array);
    nm.frustumCulled = false;
    this.group.remove(old);
    this.group.add(nm);
    this.imp = nm;
    this.impA = na;
    this.impCap = cap;
  }

  end(): void {
    let draws = 0;
    let tris = 0;
    for (const l of [this.meshes, this.mids])
      for (const m of l) {
        if (!m) continue;
        m.end();
        if (m.n) {
          draws++;
          tris += m.tris * m.n;
        }
      }
    this.imp.count = this.impN;
    this.imp.visible = this.impN > 0;
    if (this.impN) {
      this.imp.instanceMatrix.needsUpdate = true;
      this.impA.needsUpdate = true;
      draws++;
      tris += this.impN * 2;
    }
    this.shadow.count = this.shN;
    this.shadow.visible = this.shN > 0;
    if (this.shN) {
      this.shadow.instanceMatrix.needsUpdate = true;
      draws++;
    }
    this.stats.draws = draws;
    this.stats.tris = Math.round(tris);
  }

  /** luz do dia nos impostores (0.25 noite .. 1 dia) */
  setLight(k: number): void {
    this.impMat.uniforms.uLight.value = k;
  }

  dispose(): void {
    this.dead = true;
    for (const m of [...this.meshes, ...this.mids]) {
      m?.dispose();
      m?.geo.dispose();
    }
    for (const m of this.mats) m.dispose();
    this.imp.geometry.dispose();
    this.impMat.dispose();
    this.shadow.geometry.dispose();
    (this.shadow.material as THREE.Material).dispose();
    this.atlas?.dispose();
    this.scene.remove(this.group);
  }
}
