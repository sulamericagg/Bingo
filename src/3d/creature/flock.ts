/* ============================================================
 *  BICHOS EM LOTE — movimento sem esqueleto (pernas, cabeça, pescoço, rabo, asas, nado, sono, bote,
 *  piscar de dano, fantasma) no vertex shader, para as malhas do molde (plan.ts).
 *  O Mundo usa pelo mobs/render.ts; os outros jogos usam `Flock`:
 *     const f = new Flock(cena, plano, { tris: 1800 });
 *     por quadro: f.begin(); f.put(x, y, z, yaw, escala, pose); f.end(tempo);
 * ============================================================ */
import * as THREE from 'three';
import { bakeMold } from './bake';
import { coatOf, type BodyPlan } from './plan';
import { skinChunks, type SkinKind } from './skin';

const _c = new THREE.Color();

/** relógio compartilhado do shader (s) */
export const mobTime = { value: 0 };

const V_COMMON = (soft: boolean) => /* glsl */ `#include <common>
uniform float uTime;
uniform vec4 uNeck;
uniform vec4 uDim;
attribute vec4 aPivot;
${soft ? 'attribute float aWgt;' : 'attribute float aGlow;'}
attribute vec4 iA;
attribute vec4 iB;
attribute vec4 iC;
varying float vGlow;
varying float vFlash;
varying float vGhost;
mat3 mobRX(float a){ float c=cos(a), s=sin(a); return mat3(1.0,0.0,0.0, 0.0,c,s, 0.0,-s,c); }
mat3 mobRY(float a){ float c=cos(a), s=sin(a); return mat3(c,0.0,-s, 0.0,1.0,0.0, s,0.0,c); }
mat3 mobRZ(float a){ float c=cos(a), s=sin(a); return mat3(c,s,0.0, -s,c,0.0, 0.0,0.0,1.0); }
`;

/** pose de um vértice: gira com a parte dele (na medida do peso) e acompanha a normal */
const V_POSE = (soft: boolean) => /* glsl */ `
vec3 mobN = ${soft ? 'normal' : 'vec3(0.0, 1.0, 0.0)'};
vec3 mobP = position;
{
  float part = aPivot.w;
  float wg = ${soft ? 'aWgt' : '1.0'};
  vec3 pv = aPivot.xyz;
  float t = uTime + iC.w * 37.0;
  float cyc = iA.x, gait = iA.y, slp = iA.z;
  float neckA = iB.x, flap = iB.y, swim = iB.z, lunge = iB.w;
  float H = uDim.x;
  mat3 R = mat3(1.0);
  bool isHead = (part > 0.5 && part < 1.5) || (part > 8.5 && part < 9.5);
  // pernas (e braços): balanço em pares diagonais; dobram dormindo
  if (part > 1.5 && part < 5.5) {
    float ph = (part < 2.5 || part > 4.5) ? 0.0 : 3.14159;
    float a = sin(cyc + ph) * 0.7 * gait * (1.0 - slp);
    if (part > 3.5) a -= flap * 2.4 * uDim.z;
    R = mobRX(a * wg);
    mobP = R * (mobP - pv) + pv;
    mobP.y = mix(mobP.y, pv.y + (mobP.y - pv.y) * 0.3, slp * wg);
  }
  // cauda abana
  else if (part > 5.5 && part < 6.5) {
    float a = sin(t * (3.0 + gait * 6.0 + swim * 6.0)) * (0.22 + gait * 0.2 + swim * 0.45);
    R = mobRY(a * wg);
    mobP = R * (mobP - pv) + pv;
  }
  // asas batem
  else if (part > 6.5 && part < 8.5) {
    float s = ${soft ? 'part < 7.5 ? 1.0 : -1.0' : 'part < 7.5 ? -1.0 : 1.0'};
    float a = (sin(t * (11.0 + flap * 6.0)) * 0.95 + 0.2) * flap + sin(t * 2.0) * 0.06;
    // parado no chão a asa de pena recolhe para trás, colada no corpo
    float fold = uDim.w * (1.0 - smoothstep(0.02, 0.3, flap)) * wg;
    R = mobRY(s * 1.18 * fold) * mobRZ(s * a * wg - s * 0.95 * fold);
    vec3 q = mobP - pv;
    q.x *= 1.0 - 0.45 * fold;
    mobP = R * q + pv - vec3(s * uDim.y * 0.06 * fold, 0.0, 0.0);
  }
  else if (isHead) {
    float hp = neckA * (uNeck.w > 0.5 ? 0.35 : 0.75) + sin(t * 1.7) * 0.06 + slp * 0.4 + lunge * 0.35;
    R = mobRY(iC.z * wg) * mobRX(hp * wg);
    if (part > 8.5) R = R * mobRZ(sin(t * 5.0${soft ? ' + sign(position.x) * 0.8' : ' + pv.x * 7.0'}) * ${soft ? '0.05' : '0.1'});
    mobP = R * (mobP - pv) + pv;
  }
  if ((isHead || part > 9.5) && uNeck.w > 0.5) {
    mat3 N = mobRX(neckA * 0.85 * (isHead ? 1.0 : wg));
    mobP = N * (mobP - uNeck.xyz) + uNeck.xyz;
    R = N * R;
  }
  // corpo inteiro: respiração, sacolejo do passo, nado, sono, achatamento, bote
  mobP.y *= 1.0 + sin(t * 2.3) * 0.018;
  mobP.y += abs(sin(cyc)) * 0.06 * H * gait;
  mobP.x += sin(mobP.z * 5.0 / max(H, 0.25) - t * 7.0) * 0.07 * H * swim;
  mobP.y *= 1.0 - 0.2 * slp;
  float sq = iC.y;
  mobP.y *= 1.0 + sq;
  mobP.xz *= 1.0 - sq * 0.45;
  mat3 Lg = mobRX(lunge * 0.22);
  mobP = Lg * mobP;
  mobN = Lg * R * mobN;
  vGlow = ${soft ? '0.0' : 'aGlow'};
  vFlash = iA.w;
  vGhost = iC.x;
}
`;

const F_COMMON = /* glsl */ `#include <common>
varying float vGlow;
varying float vFlash;
varying float vGhost;
`;

export interface BeastMat {
  mat: THREE.Material;
  neck: { value: THREE.Vector4 };
}
/** pele nula = malha simples facetada (enquanto a boa não chega) */
export function beastMat(model: { neck: THREE.Vector4; height: number; halfW: number }, legsSwingUp: number, skin: { kind: SkinKind; scale: number; fold: number } | null): BeastMat {
  const m = skin ? new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 30, specular: 0xffffff }) : new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const uNeck = { value: model.neck };
  const uDim = { value: new THREE.Vector4(model.height, model.halfW, legsSwingUp, skin?.fold ?? 0) };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = mobTime;
    sh.uniforms.uNeck = uNeck;
    sh.uniforms.uDim = uDim;
    const pars = skin ? skinChunks(skin.kind, skin.scale, sh) : '';
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', V_COMMON(!!skin) + pars)
      .replace('#include <beginnormal_vertex>', V_POSE(!!skin) + 'vec3 objectNormal = mobN;')
      .replace('#include <begin_vertex>', 'vec3 transformed = mobP;' + (skin ? '\nvCP = position; vCN = normal; vCF = aF; vCL = aFlow;' : ''));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', F_COMMON)
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if (vGhost > 0.01) { vec2 gf = floor(gl_FragCoord.xy); float gn = fract(52.9829189 * fract(dot(gf, vec2(0.06711056, 0.00583715)))); if (gn < vGhost) discard; }`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * vGlow;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.92, 0.9), vFlash * 0.75);');
  };
  m.customProgramCacheKey = () => 'bloop-mob-v2-' + (skin?.kind ?? 'simples');
  return { mat: m, neck: uNeck };
}

/** um lote de bichos iguais: 1 chamada de desenho */
export class BeastMesh {
  mesh: THREE.InstancedMesh;
  n = 0;
  cap = 0;
  iA!: THREE.InstancedBufferAttribute;
  iB!: THREE.InstancedBufferAttribute;
  iC!: THREE.InstancedBufferAttribute;
  constructor(
    public geo: THREE.BufferGeometry,
    public mat: THREE.Material,
    private scene: THREE.Object3D,
  ) {
    this.mesh = this.make(8);
  }
  private make(cap: number): THREE.InstancedMesh {
    const g = this.geo;
    const old = this.cap ? { a: this.iA, b: this.iB, c: this.iC } : null;
    this.cap = cap;
    this.iA = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.iB = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.iC = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    for (const a of [this.iA, this.iB, this.iC]) a.setUsage(THREE.DynamicDrawUsage);
    if (old) {
      this.iA.array.set(old.a.array as Float32Array);
      this.iB.array.set(old.b.array as Float32Array);
      this.iC.array.set(old.c.array as Float32Array);
    }
    g.setAttribute('iA', this.iA);
    g.setAttribute('iB', this.iB);
    g.setAttribute('iC', this.iC);
    const m = new THREE.InstancedMesh(g, this.mat, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.frustumCulled = false;
    m.setColorAt(0, new THREE.Color(1, 1, 1));
    m.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(m);
    return m;
  }
  get tris(): number {
    return (this.geo.index ? this.geo.index.count : this.geo.getAttribute('position').count) / 3;
  }
  /** troca a malha (a boa chegou) sem perder o que já foi escrito no quadro */
  swap(geo: THREE.BufferGeometry, mat: THREE.Material): void {
    const g = this.geo;
    const old = this.mesh;
    this.geo = geo;
    this.mat = mat;
    const nm = this.make(this.cap);
    (nm.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array as Float32Array);
    (nm.instanceColor!.array as Float32Array).set(old.instanceColor!.array as Float32Array);
    nm.count = old.count;
    nm.visible = old.visible;
    this.scene.remove(old);
    old.dispose();
    g.dispose();
    this.mesh = nm;
  }
  write(i: number, m: THREE.Matrix4, tint: number | THREE.Color, p: Pose | null): void {
    this.mesh.setMatrixAt(i, m);
    this.mesh.setColorAt(i, typeof tint === 'number' ? _c.setRGB(tint, tint, tint) : tint);
    const A = this.iA.array as Float32Array;
    const B = this.iB.array as Float32Array;
    const C = this.iC.array as Float32Array;
    const o = i * 4;
    if (!p) {
      A.fill(0, o, o + 4);
      B.fill(0, o, o + 4);
      C.fill(0, o, o + 4);
      return;
    }
    A[o] = p.cycle;
    A[o + 1] = p.gait;
    A[o + 2] = p.sleep;
    A[o + 3] = p.flash;
    B[o] = p.neck;
    B[o + 1] = p.flap;
    B[o + 2] = p.swim;
    B[o + 3] = p.lunge;
    C[o] = p.ghost;
    C[o + 1] = p.squash;
    C[o + 2] = p.headYaw;
    C[o + 3] = p.seed;
  }
  begin(): void {
    this.n = 0;
  }
  ensure(): void {
    if (this.n < this.cap) return;
    const old = this.mesh;
    const nm = this.make(this.cap * 2);
    (nm.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array as Float32Array);
    (nm.instanceColor!.array as Float32Array).set(old.instanceColor!.array as Float32Array);
    this.scene.remove(old);
    old.dispose();
    this.mesh = nm;
  }
  end(): void {
    const m = this.mesh;
    m.count = this.n;
    m.visible = this.n > 0;
    if (!this.n) return;
    m.instanceMatrix.clearUpdateRanges();
    m.instanceMatrix.addUpdateRange(0, this.n * 16);
    m.instanceMatrix.needsUpdate = true;
    for (const a of [this.iA, this.iB, this.iC, m.instanceColor!]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
  }
  dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.dispose();
  }
}

/** mesma malha, outra casca (sem os números das instâncias) */
export function shareGeo(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const o = new THREE.BufferGeometry();
  o.setIndex(g.index);
  for (const [n, a] of Object.entries(g.attributes)) if (n !== 'iA' && n !== 'iB' && n !== 'iC') o.setAttribute(n, a);
  return o;
}

/** pose de animação de uma instância (12 números: iA, iB, iC) */
export interface Pose {
  cycle: number;
  gait: number;
  sleep: number;
  flash: number;
  neck: number;
  flap: number;
  swim: number;
  lunge: number;
  ghost: number;
  squash: number;
  headYaw: number;
  seed: number;
}


/** desenho do pelo no tamanho do bicho */
export function skinOf(p: BodyPlan): { kind: SkinKind; scale: number; fold: number } {
  const kind = coatOf(p);
  return { kind, scale: (kind === 'fur' ? 1.5 : 1.1) / Math.cbrt(p.body[0] * p.body[1] * p.body[2]), fold: p.form === 'bird' && (p.wings?.kind === 'feather' || p.wings?.kind === 'bat') ? 1 : 0 };
}
export const stand = (o: Partial<Pose> = {}): Pose => ({ cycle: 0, gait: 0, sleep: 0, flash: 0, neck: 0, flap: 0, swim: 0, lunge: 0, ghost: 0, squash: 0, headYaw: 0, seed: 0, ...o });

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
/** bichos de um plano só, em qualquer jogo. Aparece quando a malha chega do worker. */
export class Flock {
  private m: BeastMesh | null = null;
  private mat: THREE.Material | null = null;
  private dead = false;
  readonly ready: Promise<void>;
  constructor(parent: THREE.Object3D, plan: BodyPlan, o: { tris?: number; monster?: boolean; key?: string } = {}) {
    const tri = o.tris ?? 1800;
    this.ready = bakeMold(`lote-${o.key ?? JSON.stringify(plan)}-${tri}`, { plan, tri: [tri], monster: !!o.monster }).then((b) => {
      const g = b.geo[0];
      if (this.dead) return g.dispose();
      const bb = g.boundingBox!;
      const u = g.userData as { neck: number[] };
      this.mat = beastMat({ neck: new THREE.Vector4().fromArray(u.neck), height: bb.max.y, halfW: Math.max(bb.max.x, bb.max.z, -bb.min.z) }, plan.arms && plan.form === 'biped' ? 1 : 0, skinOf(plan)).mat;
      this.m = new BeastMesh(g, this.mat, parent);
    });
  }
  begin(): void {
    this.m?.begin();
  }
  put(x: number, y: number, z: number, yaw: number, scale: number, pose: Pose, tint: number | THREE.Color = 1, pitch = 0, roll = 0): void {
    if (!this.m) return;
    this.m.ensure();
    _q.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ'));
    this.m.write(this.m.n++, _m.compose(_p.set(x, y, z), _q, _s.setScalar(scale)), tint, pose);
  }
  end(time: number): void {
    mobTime.value = time;
    this.m?.end();
  }
  dispose(): void {
    this.dead = true;
    this.m?.dispose();
    this.m?.geo.dispose();
    this.mat?.dispose();
  }
}
