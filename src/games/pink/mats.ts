/* ============================================================
 *  BLOOP PINK — materiais (PBR) com texturas procedurais e reflexo barato
 *  (RoomEnvironment pré-filtrado = "mapa de ambiente" de estúdio, sem câmera cúbica).
 *  Um Kit por cena: tudo que ele cria é liberado em dispose().
 * ============================================================ */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { themed } from './brand';
import type { Bake } from './shapes';
import { LabelAtlas } from './labels';
import { aoStripCanvas, contactShadowCanvas, labelCanvas, makeTex, stainCanvas, type TexId, type TexSet } from './tex';

/** força geral do reflexo do ambiente (o RoomEnvironment é claro: vira luz de preenchimento) */
const ENVK = 0.55;

export class Kit {
  readonly tier: number;
  private texs = new Map<TexId, TexSet>();
  private mats = new Map<string, THREE.Material>();
  private extra: (THREE.Texture | THREE.Material)[] = [];
  env: THREE.Texture | null = null;
  private atlas = new Map<string, LabelAtlas>();

  constructor(tier: number) {
    this.tier = tier;
  }

  /** mapa de ambiente para reflexos (chame 1× com o renderizador) */
  makeEnv(r: THREE.WebGLRenderer): THREE.Texture {
    if (this.env) return this.env;
    const pm = new THREE.PMREMGenerator(r);
    const room = new RoomEnvironment();
    this.env = pm.fromScene(room, 0.04).texture;
    room.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose?.();
    });
    pm.dispose();
    return this.env;
  }

  tex(id: TexId): TexSet {
    let t = this.texs.get(id);
    if (!t) {
      t = makeTex(id);
      this.texs.set(id, t);
    }
    return t;
  }

  /** material com textura; `rep` = metros por repetição no UV em metros (uv já em metros: 1 = 1 m) */
  surf(key: string, id: TexId, o: { color?: string; rough?: number; metal?: number; envK?: number; normalK?: number; uvMeters?: boolean } = {}): THREE.MeshStandardMaterial {
    const k = 'S:' + key;
    let m = this.mats.get(k) as THREE.MeshStandardMaterial | undefined;
    if (m) return m;
    const ts = this.tex(id);
    // texturas compartilhadas, mas cada material pode ter repetição diferente → clona a referência
    const rep = o.uvMeters === false ? 1 : 1 / ts.meters;
    const cl = (t: THREE.Texture | null) => {
      if (!t) return null;
      const c = t.clone();
      c.repeat.set(rep, rep);
      c.needsUpdate = true;
      this.extra.push(c);
      return c;
    };
    m = new THREE.MeshStandardMaterial({
      map: cl(ts.map),
      normalMap: this.tier >= 1 ? cl(ts.normal) : null,
      roughnessMap: cl(ts.rough),
      roughness: o.rough ?? 1,
      metalness: o.metal ?? 0,
      color: new THREE.Color(themed(o.color ?? '#ffffff')),
      envMap: this.env,
      envMapIntensity: (o.envK ?? 0.6) * ENVK,
    });
    if (m.normalMap) m.normalScale.setScalar(o.normalK ?? 1);
    this.mats.set(k, m);
    return m;
  }

  /** material liso (plástico, laca, metal) */
  plain(key: string, color: string, rough = 0.45, metal = 0, o: { envK?: number; emissive?: string; ei?: number; transparent?: boolean; opacity?: number; side?: THREE.Side } = {}): THREE.MeshStandardMaterial {
    const k = 'P:' + key;
    let m = this.mats.get(k) as THREE.MeshStandardMaterial | undefined;
    if (m) return m;
    m = new THREE.MeshStandardMaterial({
      color: new THREE.Color(themed(color)),
      roughness: rough,
      metalness: metal,
      envMap: this.env,
      envMapIntensity: (o.envK ?? 0.8) * ENVK,
      emissive: new THREE.Color(themed(o.emissive ?? '#000000')),
      emissiveIntensity: o.ei ?? 1,
      transparent: !!o.transparent,
      opacity: o.opacity ?? 1,
      side: o.side ?? THREE.FrontSide,
    });
    if (o.transparent) m.depthWrite = false;
    else if (!o.emissive && (o.side ?? THREE.FrontSide) === THREE.FrontSide) {
      // liso e opaco: o Builder junta tudo numa malha com cor por vértice (uma chamada só)
      m.userData.bake = { color: m.color, rough: rough, metal, env: m.envMapIntensity, mat: () => this.vmat() } satisfies Bake;
    }
    this.mats.set(k, m);
    return m;
  }

  /** material único das peças lisas: cor, brilho, metal e reflexo vêm de cada vértice */
  vmat(): THREE.MeshStandardMaterial {
    let m = this.mats.get('V') as THREE.MeshStandardMaterial | undefined;
    if (m) return m;
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMap: this.env, envMapIntensity: 1 });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aM;\nvarying vec3 vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM = aM;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vM;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vM.x;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vM.y;')
        .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace(/envMapIntensity/g, 'vM.z'));
    };
    m.customProgramCacheKey = () => 'pkV1';
    this.mats.set('V', m);
    return m;
  }

  /** atlas de rótulos do catálogo (criado na primeira vez) */
  labels(kind: 'beauty' | 'grocery'): LabelAtlas {
    let a = this.atlas.get(kind);
    if (!a) this.atlas.set(kind, (a = new LabelAtlas(kind === 'beauty' ? 169 : 121, this.tier)));
    return a;
  }
  /**
   * Material dos produtos (InstancedMesh). Por vértice: cor, brilho, metal (−1 = líquido), quanto
   * recebe da cor do produto/tampa, UV do rótulo. Por item: instanceColor = cor do produto;
   * última linha da matriz = cor da tampa (24 bits) e célula do rótulo.
   */
  product(kind: 'beauty' | 'grocery', glass: boolean): THREE.MeshStandardMaterial {
    const k = 'PR:' + kind + glass;
    let m = this.mats.get(k) as THREE.MeshStandardMaterial | undefined;
    if (m) return m;
    const at = this.labels(kind);
    m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, envMap: this.env, envMapIntensity: (glass ? 1.7 : 1) * ENVK, transparent: glass, depthWrite: !glass });
    if (glass) m.side = THREE.FrontSide;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uAtlas = { value: at.tex };
      sh.uniforms.uCell = { value: new THREE.Vector2(at.n, at.step) };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
attribute vec3 pcol; attribute vec4 pmt; attribute vec2 pluv;
varying vec3 vPc; varying vec2 vPm; varying vec4 vPl; varying float vVar; varying float vDim;`)
        .replace('#include <color_vertex>', `
// abaixo de -2.5: dentro da caixa (as paredes tapam a luz do teto)
vDim = instanceMatrix[2][3] < -2.5 ? .4 : 1.;
vVar = instanceMatrix[2][3] < -2.5 ? instanceMatrix[2][3] + 4. : instanceMatrix[2][3];
{
  float cp = instanceMatrix[0][3];
  vec3 cap = vec3(floor(cp / 65536.), floor(mod(cp, 65536.) / 256.), mod(cp, 256.)) / 255.;
  cap = pow(cap, vec3(2.2));
  vPc = mix(pcol, pcol * instanceColor, pmt.z);
  vPc = mix(vPc, pcol * cap, pmt.w);
  vPm = pmt.xy;
  vPl = vec4(pluv, mod(instanceMatrix[1][3], 32.), floor(instanceMatrix[1][3] / 32.));
}`)
        .replace('#include <project_vertex>', THREE.ShaderChunk.project_vertex.replace('mvPosition = instanceMatrix * mvPosition;', 'mvPosition = instanceMatrix * mvPosition; mvPosition.w = 1.;'))
        .replace('#include <worldpos_vertex>', THREE.ShaderChunk.worldpos_vertex.replace('worldPosition = instanceMatrix * worldPosition;', 'worldPosition = instanceMatrix * worldPosition; worldPosition.w = 1.;'));
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform sampler2D uAtlas; uniform vec2 uCell;
varying vec3 vPc; varying vec2 vPm; varying vec4 vPl; varying float vVar; varying float vDim;`)
        .replace('#include <opaque_fragment>', 'outgoingLight *= vDim;\n#include <opaque_fragment>')
        .replace('#include <color_fragment>', `
vec2 luv = clamp(vPl.xy, 0.012, 0.988);
vec4 lab = texture2D(uAtlas, vec2((floor(vPl.z + .5) + luv.x) * uCell.y, 1. - (floor(vPl.w + .5) + 1. - luv.y) * uCell.y));
float la = lab.a * step(0., vPl.x) * step(vPl.x, 1.) * step(0., vPl.y) * step(vPl.y, 1.);
vec3 lc = pow(min(lab.rgb / max(lab.a, .004), 1.), vec3(2.2));
diffuseColor.rgb = mix(vPc, lc, la) * (1. + vVar * vec3(.13, .2, .1));`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vPm.x, max(vPm.x, .3), la);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = max(vPm.y, 0.) * (1. - la);')
        .replace('#include <emissivemap_fragment>', glass
          ? `
float ndv = saturate(dot(normal, normalize(vViewPosition)));
float fr = pow(1. - ndv, 2.2);
#ifdef ENVMAP_TYPE_CUBE_UV
  vec3 rfr = inverseTransformDirection(refract(-normalize(vViewPosition), normal, .7), viewMatrix);
  totalEmissiveRadiance += textureCubeUV(envMap, rfr, .12).rgb * envMapIntensity * mix(vec3(.05), vPc * .22, fr) * (1. - la);
#endif
diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vPc * vPc, .6) , fr * (1. - la));
diffuseColor.a = max(mix(.13, .74, fr), la);`
          : `
if (vPm.y < -.5) {
  float ndv = saturate(dot(normal, normalize(vViewPosition)));
  totalEmissiveRadiance += diffuseColor.rgb * (.1 + .3 * ndv * ndv);
  diffuseColor.rgb *= .5 + .55 * ndv;
}`);
    };
    m.customProgramCacheKey = () => 'pkP3' + glass;
    this.mats.set(k, m);
    return m;
  }
  /** sombra dos produtos (a última linha da matriz da instância leva dados: precisa zerar) */
  productDepth(): THREE.MeshDepthMaterial {
    let m = this.mats.get('PD') as THREE.MeshDepthMaterial | undefined;
    if (m) return m;
    m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', THREE.ShaderChunk.project_vertex.replace('mvPosition = instanceMatrix * mvPosition;', 'mvPosition = instanceMatrix * mvPosition; mvPosition.w = 1.;'));
    };
    m.customProgramCacheKey = () => 'pkPD1';
    this.mats.set('PD', m as unknown as THREE.Material);
    return m;
  }

  /** vidro de vitrine/frasco: transparente com reflexo forte */
  glass(key = 'glass', tint = '#dff4ff', opacity = 0.22): THREE.MeshStandardMaterial {
    const k = 'G:' + key;
    let m = this.mats.get(k) as THREE.MeshStandardMaterial | undefined;
    if (m) return m;
    m = new THREE.MeshStandardMaterial({ color: new THREE.Color(tint), roughness: 0.03, metalness: 0.1, transparent: true, opacity, envMap: this.env, envMapIntensity: 1.6 * ENVK, depthWrite: false, side: THREE.DoubleSide });
    this.mats.set(k, m);
    return m;
  }

  /** o material de canvas já existe? (evita redesenhar) */
  has(key: string): boolean {
    return this.mats.has('C:' + key);
  }

  /** material de canvas (placas, telas, rótulos) */
  canvasMat(key: string, cv: HTMLCanvasElement, o: { emissive?: number; rough?: number; transparent?: boolean; basic?: boolean } = {}): THREE.Material {
    const k = 'C:' + key;
    let m = this.mats.get(k);
    if (m) return m;
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    this.extra.push(t);
    if (o.basic) m = new THREE.MeshBasicMaterial({ map: t, transparent: !!o.transparent, toneMapped: false });
    else
      m = new THREE.MeshStandardMaterial({
        map: t,
        roughness: o.rough ?? 0.5,
        envMap: this.env,
        envMapIntensity: 0.5 * ENVK,
        emissive: new THREE.Color(o.emissive ? '#ffffff' : '#000000'),
        emissiveMap: o.emissive ? t : null,
        emissiveIntensity: o.emissive ?? 0,
        transparent: !!o.transparent,
      });
    this.mats.set(k, m);
    return m;
  }

  /** sombra de contato (plano preto suave — AO assada sob móveis) */
  shadowMat(): THREE.MeshBasicMaterial {
    return this.canvasMat('contact', contactShadowCanvas(), { basic: true, transparent: true }) as THREE.MeshBasicMaterial;
  }
  aoMat(): THREE.MeshBasicMaterial {
    const m = this.canvasMat('aostrip', aoStripCanvas(), { basic: true, transparent: true }) as THREE.MeshBasicMaterial;
    m.depthWrite = false;
    return m;
  }
  /** mancha macia para baixo dos móveis */
  contactMat(): THREE.MeshBasicMaterial {
    let c: HTMLCanvasElement = null as never;
    if (!this.has('contato')) {
      c = document.createElement('canvas');
      c.width = c.height = 64;
      const x = c.getContext('2d')!;
      const im = x.createImageData(64, 64);
      for (let j = 0; j < 64; j++)
        for (let i = 0; i < 64; i++) {
          const s = (v: number) => {
            const t = Math.max(0, Math.min(1, (1 - Math.abs(v - 31.5) / 32) / 0.3));
            return t * t * (3 - 2 * t);
          };
          const o = (j * 64 + i) * 4;
          im.data[o] = 40;
          im.data[o + 1] = 26;
          im.data[o + 2] = 28;
          im.data[o + 3] = s(i) * s(j) * 128;
        }
      x.putImageData(im, 0, 0);
    }
    const m = this.canvasMat('contato', c, { basic: true, transparent: true }) as THREE.MeshBasicMaterial;
    m.depthWrite = false;
    return m;
  }
  labelMat(): THREE.MeshStandardMaterial {
    return this.canvasMat('label', labelCanvas(), { rough: 0.4 }) as THREE.MeshStandardMaterial;
  }
  stainMat(kind: 'dirt' | 'spill' | 'glass' | 'mud', v: number): THREE.MeshStandardMaterial {
    const key = 'stain' + kind + v;
    const m = this.canvasMat(key, stainCanvas(kind, 100 + v * 17), { rough: kind === 'spill' ? 0.08 : 0.9, transparent: true }) as THREE.MeshStandardMaterial;
    m.depthWrite = false;
    m.polygonOffset = true;
    m.polygonOffsetFactor = -4;
    m.polygonOffsetUnits = -4;
    return m;
  }

  track<T extends THREE.Texture | THREE.Material>(x: T): T {
    this.extra.push(x);
    return x;
  }

  dispose(): void {
    for (const m of this.mats.values()) m.dispose();
    for (const t of this.texs.values()) {
      t.map.dispose();
      t.normal?.dispose();
      t.rough?.dispose();
    }
    for (const e of this.extra) e.dispose();
    this.env?.dispose();
    for (const a of this.atlas.values()) a.dispose();
    this.atlas.clear();
    this.mats.clear();
    this.texs.clear();
    this.extra = [];
  }
}
